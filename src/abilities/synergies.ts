// The effects of the mastery tree's combination nodes (synergies). Owner: the synergy agent.
//
// How it is built
//  - One SPEC per node id: the numbers it reads (`keys`), a fingerprint of the rule text it was written against
//    (`rule`) and `make`, which returns the node's SynergyImpls (one per module it changes). Nothing here knows
//    which lanes are neighbours or how many nodes there are: an effect is found by its node id, and a node of
//    the data without a spec simply has no effect (synergyCoverage() lists it).
//  - Every number is read from the node's `numbers` in src/mastery/data/synergies.ts when a hook runs (the
//    closure keeps the data object, never a copy). A spec whose keys are missing from the data, or whose node
//    is gone, is NOT registered: it is harmless and shows up in synergyCoverage().
//  - registry.buildHooks merges a machine's owned nodes into the module the impl names (`on`), after that
//    module's own tiers, so every hook below runs only for owners, and a refund (the game rebuilds the two
//    hook tables and recomputes) ends the effect at once. The partner module is sibling(t, mastery): a node
//    needs both lanes' core nodes, so it exists while the node is owned.
//  - The ability rules bind (concept/docs/ABILITY_AGENT.md): no allocation per call (module-level scratch,
//    per-game state allocated once in famState), damage only through ctx.hurt / ctx.pctHurt, statuses only
//    through statuses.ts, secondary damage with F_NOHOOK behind ctx.canHit(), counters and timers in the
//    module's `ab` slots 16..23 (free in every family but the Treasury, which holds none of ours).
//  - What the framework gained for them (all additive, free for a tower without such a node):
//      api.ts      TierHooks.lateStats (a second stats pass that may read sibling modules), TierHooks.claim (the
//                  killer's Rally is asked before the kill gold is counted), SynergyImpl.flags / TowerHooks.flags
//                  (SYN_*), sibling(), AbilityCtx.zones, SimEnemy.rangedUntil / doseA / doseB.
//      storm.ts    the chain loop's free jumps (SYN_ARC_FREE_JUMP), stormFreeChain(), stormFiring().
//      rally.ts    queueFreeShot(), spotterMark().
import { FREEZE_TIME } from '../config';
import type { TowerId } from '../types';
import type { SoundName } from '../audio';
import { fireSound, procSound } from '../audio-map';
import { AGE_IDS } from '../data/ages';
import { TIERS } from '../data/abilities';
import type { SynergyDef } from '../mastery/contract';
import { SYNERGIES } from '../mastery/data/synergies';
import {
  F_DOT, F_NOHOOK, F_PIERCE, F_QUIET, SYN_ARC_FREE_JUMP, SYN_CHARGES, SYN_FIRE, sibling,
  type AbilityCtx, type SimEnemy, type SimTower, type SimZone, type SynergyImpl,
} from './api';
import { registerSynergies } from './registry';
import { queueFreeShot, spotterMark } from './rally';
import { BURN_TIME, POISON_LINGER, burn, charge, expose, freeze, gild, isCharged, isPoisoned, isSlowed, poison, slow } from './statuses';
import { stormFiring, stormFreeChain, stormSynergy } from './storm';

// ---------------------------------------------------------------------------------------------------- slots
// t.ab slots of the module the impl is `on` (0 at build; a counter may start with what another node left).
const R_SO_FX = 17;      // Salvage Orders: next time its coin effect may show
const R_TAG_LIVE = 18;   // Claim Tag: game time its last tag ends (nothing to watch after it)
const R_TAG_T = 20;      // Claim Tag: timer, s
const R_PAY_NEXT = 21;   // Claim Tag: earliest time of its next payout
const R_WF_T = 22;       // Windfall: timer, s
const R_WF_UNTIL = 23;   // Windfall: game time the running Windfall ends (0 = none)
const G_FO_N = 20;       // Fire Order: shots counted
const G_FO_NEXT = 21;    // Fire Order: earliest time of the next volley
const G_DY_N = 22;       // Dynamo Barrel: shots counted
const G_DY_NEXT = 23;    // Dynamo Barrel: earliest time of the next free chain
const A_FEED = 20;       // Charge Feed: the store (0..max), on the Arc
const A_SNAP = 21;       // Cold Snap: shot mark of the last shot it looked at
const C_DOSE_FX = 20;    // Shock Dose: shot mark of the last pulse that showed its effect
const P_ICE_T = 20;      // Black Ice: timer, s
const L_BAR_N = 20;      // Line Barrage: lance shots counted
const L_RS_FX = 21;      // Ranging Shot: shot mark of the last shot that showed its effect

// ---------------------------------------------------------------------------------------------------- engine constants
// (not balance: the numbers of every node are in its data)
const TICK = 0.25;            // zones tick 4 times a second (the core's zoneStep)
const ZONE_HOLD = TICK + 0.1; // a slow set by a zone tick lasts until just after the next one
const GILD_HOLD = 0.5;        // a claimed kill is Gilded for this long: only the gold of that kill reads it
const RATE_CAP = 2;           // the usual cap on a boost's fire-rate part: +200% (rally.ts)
const RETRY = 0.25;           // a timer that found nothing to act on tries again this much later
const FX_GAP = 0.25;          // effects that could show many times a step: at most this often per module
const EPS = 1e-9;
const TAGS = 32;              // Claim Tag: tags watched board-wide
const FLASHES = 64;           // Flashpoint: pools whose last flash is remembered
const BURSTS = 64;            // Toxic Cascade: victims waiting to burst
const BUDGETS = 32;           // Toxic Cascade: shells whose burst count is remembered
const BURST_WAIT = 1;         // Toxic Cascade: a waiting victim is forgotten after this long (its Mortar is gone)
const BAR_MAX = 8;            // Line Barrage: most enemies of one lance shot remembered
const PROC: SoundName = procSound(false), PROC_BIG: SoundName = procSound(true);
const MORTAR_SND: readonly SoundName[] = AGE_IDS.map((a) => fireSound('bombard', a));
const SPOTTER = TIERS['rally.banner.3'];
const LONG_WATCH = TIERS['marksman.painter.2'];

// ---------------------------------------------------------------------------------------------------- scratch
const QB: SimEnemy[] = [];                                  // queries
const STACK: SimEnemy[] = new Array<SimEnemy>(BURSTS);      // Toxic Cascade: the chain being worked off
const BAR = { t: null as SimTower | null, mark: -1, n: 0, e: new Array<SimEnemy>(BAR_MAX) }; // hits of the lance shot in progress
let inBurst = false;                                        // Toxic Cascade bursts are being dealt

// ---------------------------------------------------------------------------------------------------- per-game state
interface SynState {
  tagT: (SimTower | null)[]; tagE: (SimEnemy | null)[]; tagUntil: Float64Array;                   // Claim Tag
  flZ: (SimZone | null)[]; flBorn: Float64Array; flAt: Float64Array; flHead: number;             // Flashpoint
  buT: (SimTower | null)[]; buE: (SimEnemy | null)[]; buMark: Float64Array; buAt: Float64Array; buN: number; // Toxic Cascade
  bdT: (SimTower | null)[]; bdMark: Float64Array; bdN: Int32Array; bdHead: number;                // ... bursts per shell
}
function initState(): SynState {
  return {
    tagT: new Array<SimTower | null>(TAGS).fill(null), tagE: new Array<SimEnemy | null>(TAGS).fill(null), tagUntil: new Float64Array(TAGS),
    flZ: new Array<SimZone | null>(FLASHES).fill(null), flBorn: new Float64Array(FLASHES), flAt: new Float64Array(FLASHES), flHead: 0,
    buT: new Array<SimTower | null>(BURSTS).fill(null), buE: new Array<SimEnemy | null>(BURSTS).fill(null),
    buMark: new Float64Array(BURSTS), buAt: new Float64Array(BURSTS), buN: 0,
    bdT: new Array<SimTower | null>(BUDGETS).fill(null), bdMark: new Float64Array(BUDGETS), bdN: new Int32Array(BUDGETS), bdHead: 0,
  };
}
const SYN_KEY = 'synergy' as unknown as TowerId; // one more key beside the eight families' own states
const st = (ctx: AbilityCtx): SynState => ctx.famState(SYN_KEY, initState);

// ---------------------------------------------------------------------------------------------------- helpers
const dot = (ctx: AbilityCtx): boolean => (ctx.hitFlags & F_DOT) !== 0;
/** A pool or cloud of a Chem (its pools, carrier clouds and Miasma). */
const chemZone = (z: SimZone): boolean => z.kind === 'pool' || z.kind === 'cloud' || z.kind === 'miasma';
const weapon = (X: SimTower): boolean => X.type !== 'rally' && X.type !== 'treasury';
const enemiesOut = (ctx: AbilityCtx): boolean => ctx.waveActive || ctx.enemies.length > 0;

// ====================================================================================================
// Salvage + Command (treasury + rally)
// ====================================================================================================

/** Salvage Orders: an enemy killed by a weapon that carries this Command's boost counts as Gilded when it dies. */
function salvageOrders(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'rally', hooks: {
      claim: (R, e, _killer, ctx) => {
        gild(e, N.gilded, GILD_HOLD, ctx);
        if (ctx.time >= R.ab[R_SO_FX]) { R.ab[R_SO_FX] = ctx.time + FX_GAP; ctx.fx.ability(d.id, e.x, e.y, R.x, R.y, 0, R); }
      },
    },
  }];
}

/** Claim Tag: tags the toughest enemy in reach; if it dies tagged the rig pays out at once. */
function claimTag(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const drop = (S: SynState, R: SimTower): void => {
    for (let i = 0; i < TAGS; i++) if (S.tagT[i] === R) { S.tagT[i] = null; S.tagE[i] = null; }
  };
  return [{
    id: d.id, on: 'rally', hooks: {
      step: (R, dt, ctx) => {
        const time = ctx.time, ab = R.ab;
        if (ab[R_TAG_LIVE] > 0) {
          // its tags: one that died (hp <= 0, not leaked) while tagged makes the rig pay, an old one is forgotten
          const S = st(ctx);
          let live = 0;
          for (let i = 0; i < TAGS; i++) {
            if (S.tagT[i] !== R) continue;
            const e = S.tagE[i] as SimEnemy;
            if (e.alive && time < S.tagUntil[i]) { live++; continue; }
            S.tagT[i] = null; S.tagE[i] = null;
            if (e.alive || e.hp > 0 || time < ab[R_PAY_NEXT]) continue;
            const rig = sibling(R, 'treasury');
            if (!rig) continue;
            ab[R_PAY_NEXT] = time + N.payout_gap;
            ctx.payout(rig, rig.s.income);
            ctx.fx.ability(d.id, e.x, e.y, rig.x, rig.y, 1, R);
          }
          if (live === 0) ab[R_TAG_LIVE] = 0;
        }
        if (!enemiesOut(ctx)) return;
        const v = ab[R_TAG_T] + dt;
        if (v < N.every - EPS) { ab[R_TAG_T] = v; return; }
        // due: the Spotter's mark if it has one (the tag rides on it), else the most health and shield in reach
        let pick: SimEnemy | null = R.paths[SPOTTER.path] >= SPOTTER.tier ? spotterMark(R, ctx) : null;
        if (!pick) {
          const n = ctx.query(R.x, R.y, R.s.range + N.extra_reach, true, QB);
          for (let i = 0; i < n; i++) { const e = QB[i]; if (!pick || e.hp + e.shield > pick.hp + pick.shield) pick = e; }
        }
        if (!pick) { ab[R_TAG_T] = N.every - RETRY; return; }
        ab[R_TAG_T] = 0;
        expose(pick, N.exposed, N.duration, ctx);
        gild(pick, N.gilded, N.duration, ctx);
        const S = st(ctx);
        let slot = -1, free = -1, soonest = 0;
        for (let i = 0; i < TAGS; i++) {
          if (S.tagT[i] === R && S.tagE[i] === pick) { slot = i; break; }
          if (free < 0 && (!S.tagT[i] || time >= S.tagUntil[i])) free = i;
          if (S.tagUntil[i] < S.tagUntil[soonest]) soonest = i;
        }
        if (slot < 0) slot = free >= 0 ? free : soonest;
        S.tagT[slot] = R; S.tagE[slot] = pick; S.tagUntil[slot] = time + N.duration;
        ab[R_TAG_LIVE] = time + N.duration;
        ctx.fx.ability(d.id, R.x, R.y, pick.x, pick.y, 0, R);
        ctx.towerSound(R, PROC);
      },
      sold: (R, ctx) => { drop(st(ctx), R); R.ab[R_TAG_LIVE] = 0; },
    },
  }];
}

/** Windfall: on a timer, for a few seconds, its boost makes weapons fire faster and their kills pay more. */
function windfall(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'rally', hooks: {
      step: (R, dt, ctx) => {
        const ab = R.ab;
        // over: the boost goes back to what it was (the stats are recomputed at the end of this step)
        if (ab[R_WF_UNTIL] > 0 && ctx.time >= ab[R_WF_UNTIL]) { ab[R_WF_UNTIL] = 0; ctx.markDirty(); }
        if (!enemiesOut(ctx)) return;
        const v = ab[R_WF_T] + dt;
        if (v < N.every - EPS) { ab[R_WF_T] = v; return; }
        ab[R_WF_T] = 0;
        ab[R_WF_UNTIL] = ctx.time + N.duration;
        ctx.markDirty();
        ctx.fx.ability(d.id, R.x, R.y, R.x, R.y, R.s.range, R);
        ctx.towerSound(R, PROC_BIG);
      },
      // while it runs, what this Command gives a weapon fires rate_mul as fast in all, inside the +200% cap
      boost: (R, _X, out, _inR, ctx) => {
        if (!(ctx.time < R.ab[R_WF_UNTIL]) || !(out.dmg > 0 || out.rate > 0)) return;
        const r = (1 + out.rate) * N.rate_mul - 1, cap = out.rate > RATE_CAP ? out.rate : RATE_CAP;
        if (r > out.rate) out.rate = r < cap ? r : cap;
      },
      claim: (R, e, _killer, ctx) => { if (ctx.time < R.ab[R_WF_UNTIL]) gild(e, N.gilded, GILD_HOLD, ctx); },
      sold: (R) => { R.ab[R_WF_UNTIL] = 0; },
    },
  }];
}

// ====================================================================================================
// Command + Gun (rally + shooter)
// ====================================================================================================

/** Tracer Rounds: the gun's hits on its main target set Exposed. */
function tracerRounds(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      hit: (t, e, _taken, _crit, ctx) => { if (e === t.aim && e.alive && !dot(ctx)) expose(e, N.exposed, N.duration, ctx); },
    },
  }];
}

/** Line of Sight: the Command's reach is at least the gun's own range (both with their own tiers). */
function lineOfSight(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'rally', hooks: {
      lateStats: (t, s) => {
        const gun = sibling(t, 'shooter');
        if (!gun) return;
        const r = gun.s.range * N.reach_from_gun;
        if (r > s.range) s.range = r;
      },
    },
  }];
}

/** Fire Order: every Nth shot of the gun exposes its target and calls a free shot from every weapon the Command boosts. */
function fireOrder(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      shot: (t, _free, ctx) => {
        const ab = t.ab;
        const c = ab[G_FO_N] + 1;
        if (c < N.every) { ab[G_FO_N] = c; return; }
        if (ctx.time < ab[G_FO_NEXT]) { ab[G_FO_N] = N.every; return; } // ready: the first shot after the gap calls it
        const cmd = sibling(t, 'rally');
        ab[G_FO_N] = 0;
        if (!cmd) return;
        ab[G_FO_NEXT] = ctx.time + N.min_gap;
        const e = t.aim;
        if (e && e.alive) expose(e, N.exposed, N.duration, ctx);
        // the Sync Fire rule: through the Command family's free-shot queue (20 a step over the board)
        const towers = ctx.towers, id = cmd.id;
        for (let i = 0; i < towers.length; i++) {
          const X = towers[i];
          if (X.boostSrc !== id || !weapon(X)) continue;
          for (let k = 0; k < N.free_shots; k++) queueFreeShot(X, ctx);
        }
        ctx.fx.ability(d.id, cmd.x, cmd.y, e ? e.x : cmd.x, e ? e.y : cmd.y, cmd.s.range, cmd);
        ctx.towerSound(cmd, PROC);
      },
    },
  }];
}

// ====================================================================================================
// Gun + Arc (shooter + storm)
// ====================================================================================================

/** Live Rounds: every hit of the gun sets Charged (timer only: the arcs of a Static Charge Arc stay its own). */
function liveRounds(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', flags: SYN_CHARGES, hooks: {
      hit: (_t, e, _taken, _crit, ctx) => { if (e.alive && !dot(ctx)) charge(e, N.charged, null, ctx); },
    },
  }];
}

/** Charge Feed: gun hits on Charged enemies fill a store on the Arc; the Arc's next shot spends it on every hit. */
function chargeFeed(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (dot(ctx) || !isCharged(e, ctx.time)) return;
        const arc = sibling(t, 'storm');
        if (!arc) return;
        const v = arc.ab[A_FEED] + N.per_hit;
        arc.ab[A_FEED] = v < N.max ? v : N.max;
      },
    },
  }, {
    // SYN_FIRE: the Arc's own shots must be told from sky strikes, Overload and free chains (stormFiring)
    id: d.id, on: 'storm', flags: SYN_FIRE, hooks: {
      preHit: (t, _e, h) => { if (t.ab[A_FEED] > 0 && !(h.flags & F_DOT) && stormFiring(t)) h.dmg *= 1 + t.ab[A_FEED]; },
      shot: (t, _free, ctx) => {
        const v = t.ab[A_FEED];
        if (!(v > 0)) return;
        t.ab[A_FEED] = 0;
        const e = t.aim;
        if (e) ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, v, t);
      },
      sold: (t) => { t.ab[A_FEED] = 0; },
    },
  }];
}

/** Dynamo Barrel: every Nth shot of the gun, the Arc throws a free chain from the enemy that shot hit. */
function dynamoBarrel(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      shot: (t, _free, ctx) => {
        const ab = t.ab;
        const c = ab[G_DY_N] + 1;
        if (c < N.every) { ab[G_DY_N] = c; return; }
        if (ctx.time < ab[G_DY_NEXT]) { ab[G_DY_N] = N.every; return; } // held: at most max_per_s chains a second
        ab[G_DY_N] = 0;
        const arc = sibling(t, 'storm');
        let e = t.aim;
        if (!arc || !e) return;
        if (!e.alive) {
          // the shot killed it: the chain starts on the enemy nearest to where it fell, within the Arc's jump
          const n = ctx.query(e.x, e.y, arc.s.jump ?? 1.6, false, QB);
          let best: SimEnemy | null = null, bd = Infinity;
          for (let i = 0; i < n; i++) {
            const o = QB[i], dx = o.x - e.x, dy = o.y - e.y, d2 = dx * dx + dy * dy;
            if (d2 < bd) { bd = d2; best = o; }
          }
          if (!best) return;
          e = best;
        }
        ab[G_DY_NEXT] = ctx.time + 1 / N.max_per_s;
        const hits = stormFreeChain(arc, e, t.x, t.y, ctx);
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, hits, arc);
      },
    },
  }];
}

// ====================================================================================================
// Arc + Cryo (storm + snare)
// ====================================================================================================

/** Rime Charge: enemies a cold pulse hits while they are Slowed are Charged. */
function rimeCharge(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'snare', flags: SYN_CHARGES, hooks: {
      hit: (_t, e, _taken, _crit, ctx) => { if (e.alive && !dot(ctx) && isSlowed(e, ctx.time)) charge(e, N.charged, null, ctx); },
    },
  }];
}

/** Cold Snap: the first enemy each shot of the Arc strikes is Frozen if it is Slowed (the shared freeze gate). */
function coldSnap(d: SynergyDef): SynergyImpl[] {
  return [{
    id: d.id, on: 'storm', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        // the first hooked hit of a shot is its first strike; Overload's quiet arcs are not a shot
        if (t.ab[A_SNAP] === ctx.shotMark || ctx.hitFlags & (F_DOT | F_QUIET)) return;
        t.ab[A_SNAP] = ctx.shotMark;
        if (e.alive && isSlowed(e, ctx.time) && freeze(e, ctx)) ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, e.r, t);
      },
      built: (t) => { t.ab[A_SNAP] = -1; }, // shot marks start again in a restored game
    },
  }];
}

/** Superconductor: jumps onto Slowed or Frozen enemies are free (storm.ts strike() reads the flag and the limit). */
function superconductor(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  stormSynergy.freeJumpHits = () => N.max_hits;
  return [{ id: d.id, on: 'storm', flags: SYN_FIRE | SYN_ARC_FREE_JUMP, hooks: {} }];
}

// ====================================================================================================
// Cryo + Chem (snare + plague)
// ====================================================================================================

/** Slush: enemies in a pool or cloud of the Chem are Slowed by a share of the Cryo's slow while they stand in it. */
function slush(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'plague', hooks: {
      zoneTick: (t, z, hits, n, ctx) => {
        if (n === 0 || ctx.full || !chemZone(z)) return;
        const cryo = sibling(t, 'snare');
        if (!cryo) return;
        const v = cryo.s.slow * N.slow_share;
        if (!(v > 0)) return;
        for (let k = 0; k < n; k++) { const e = hits[k]; if (e.alive) slow(e, v, ZONE_HOLD, t, ctx); }
      },
    },
  }];
}

/** Shock Dose: a Poisoned enemy hit by a cold pulse takes `seconds` of its poison at once, max_per_s times a second. */
function shockDose(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'snare', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        const time = ctx.time;
        if (!e.alive || dot(ctx) || !isPoisoned(e, time) || !ctx.canHit()) return;
        // at most max_per_s doses in any second: the older of its last two doses must be 2 / max_per_s back
        // (below two a second: the last one 1 / max_per_s back)
        const a = e.doseA ?? -99, b = e.doseB ?? -99, m = N.max_per_s;
        if (m >= 2 ? time - a < 2 / m - EPS : time - b < 1 / m - EPS) return;
        e.doseA = b; e.doseB = time;
        ctx.hurt(e, e.poison * N.seconds, t, F_PIERCE | F_NOHOOK | F_QUIET);
        if (t.ab[C_DOSE_FX] !== ctx.shotMark) { t.ab[C_DOSE_FX] = ctx.shotMark; ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, e.r, t); }
      },
      built: (t) => { t.ab[C_DOSE_FX] = -1; },
    },
  }];
}

/** Black Ice: on a timer every pool and cloud of the Chem freezes what stands in it (bosses: the Cryo's full slow). */
function blackIce(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'plague', hooks: {
      step: (t, dt, ctx) => {
        const v = t.ab[P_ICE_T] + dt;
        if (v < N.every - EPS) { t.ab[P_ICE_T] = v; return; }
        const zones = ctx.zones;
        const cryo = sibling(t, 'snare');
        let done = false;
        if (zones && !ctx.full) {
          const time = ctx.time;
          for (let i = 0; i < zones.length; i++) {
            const z = zones[i];
            if (z.src !== t || !(z.inside > 0) || !chemZone(z) || time >= z.until) continue;
            const n = ctx.query(z.x, z.y, z.r, true, QB);
            let hit = false;
            for (let k = 0; k < n; k++) {
              const e = QB[k];
              if (e.boss) { if (cryo) { slow(e, cryo.s.slow, N.freeze_time, t, ctx, 1); hit = true; } } else if (freeze(e, ctx)) hit = true;
            }
            if (hit) { done = true; ctx.fx.ability(d.id, z.x, z.y, z.x, z.y, z.r, t); }
          }
        }
        // nothing stood in a pool: it stays ready and looks again shortly
        t.ab[P_ICE_T] = done ? 0 : N.every - RETRY;
        if (done) ctx.towerSound(t, PROC);
      },
    },
  }];
}

// ====================================================================================================
// Chem + Mortar (plague + bombard)
// ====================================================================================================

/** Dirty Shells: every enemy a blast of the Mortar hits is Poisoned at a share of the Chem's poison. */
function dirtyShells(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(e.hp > 0) || dot(ctx)) return; // not what this very hit kills: a kill of a Poisoned enemy means poisoned before
        const chem = sibling(t, 'plague');
        if (chem) poison(e, chem.s.dmg * N.poison_share, N.duration, chem, ctx);
      },
    },
  }];
}

/** Flashpoint: a shell (not a bomblet) landing in a pool or cloud of the Chem sets it off. */
function flashpoint(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      land: (t, sh, _hits, _n, ctx) => {
        const zones = ctx.zones;
        if (sh.gen !== 0 || !zones) return;
        const chem = sibling(t, 'plague');
        if (!chem) return;
        const time = ctx.time, x = sh.x1, y = sh.y1;
        let S: SynState | null = null;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z.src !== chem || !chemZone(z) || time >= z.until) continue;
          const dx = z.x - x, dy = z.y - y;
          if (dx * dx + dy * dy > z.r * z.r) continue;
          // at most once per pool every pool_gap seconds
          if (!S) S = st(ctx);
          let slot = -1;
          for (let k = 0; k < FLASHES; k++) if (S.flZ[k] === z && S.flBorn[k] === z.born) { slot = k; break; }
          if (slot >= 0 && time - S.flAt[slot] < N.pool_gap - EPS) continue;
          if (slot < 0) { slot = S.flHead; S.flHead = (slot + 1) % FLASHES; S.flZ[slot] = z; S.flBorn[slot] = z.born; }
          S.flAt[slot] = time;
          const n = ctx.query(z.x, z.y, z.r, true, QB);
          const lg = chem.s.linger ?? POISON_LINGER;
          for (let k = 0; k < n; k++) {
            const e = QB[k];
            if (!e.alive) continue;
            if (!isPoisoned(e, time)) poison(e, z.base > 0 ? z.base : chem.s.dmg, lg, chem, ctx); // just walked in
            if (ctx.canHit()) ctx.hurt(e, e.poison * N.seconds, t, F_PIERCE | F_NOHOOK | (k < 4 ? 0 : F_QUIET));
            if (e.alive) burn(e, sh.dmg * N.burn_share, t.s.dmg, t, ctx);
          }
          ctx.fx.ability(d.id, z.x, z.y, x, y, z.r, t);
        }
      },
    },
  }];
}

/** Toxic Cascade: Poisoned enemies the Mortar kills burst; what a burst kills bursts too, max_bursts per shell. */
function toxicCascade(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  /** One burst where v died. Enemies it kills are added to STACK[sn..]; returns the new stack size. */
  const burst = (t: SimTower, v: SimEnemy, chem: SimTower | null, sn: number, ctx: AbilityCtx): number => {
    ctx.beginShot(t);
    const n = ctx.query(v.x, v.y, N.radius, true, QB);
    const dmg = v.maxHp * N.max_hp_share;
    for (let k = 0; k < n; k++) {
      const o = QB[k];
      if (o === v || !o.alive) continue;
      if (chem) poison(o, chem.s.dmg, N.poison_time, chem, ctx);
      if (!ctx.canHit()) continue;
      // a share of the VICTIM's health, at most PCT_HIT_MUL x the Mortar's own hit (pctHurt)
      ctx.pctHurt(o, dmg / o.maxHp, t, F_NOHOOK | (k < 4 ? 0 : F_QUIET));
      if (!o.alive && sn < BURSTS) STACK[sn++] = o;
    }
    ctx.fx.ability(d.id, v.x, v.y, v.x, v.y, N.radius, t);
    return sn;
  };
  return [{
    id: d.id, on: 'bombard', hooks: {
      // a kill may not hurt or query: the victim waits for the Mortar's next step (one frame)
      kill: (t, e, ctx) => {
        if (inBurst || !isPoisoned(e, ctx.time)) return;
        const S = st(ctx);
        let slot = -1, oldest = 0;
        for (let i = 0; i < BURSTS; i++) {
          if (!S.buT[i]) { slot = i; break; }
          if (S.buAt[i] < S.buAt[oldest]) oldest = i;
        }
        if (slot < 0) slot = oldest; else S.buN++;
        S.buT[slot] = t; S.buE[slot] = e; S.buMark[slot] = ctx.shotMark; S.buAt[slot] = ctx.time;
      },
      step: (t, _dt, ctx) => {
        const S = st(ctx);
        if (S.buN === 0) return;
        const chem = sibling(t, 'plague');
        const time = ctx.time;
        for (let i = 0; i < BURSTS; i++) {
          const owner = S.buT[i];
          if (!owner) continue;
          if (owner !== t) { if (time - S.buAt[i] > BURST_WAIT) { S.buT[i] = null; S.buE[i] = null; S.buN--; } continue; }
          const root = S.buE[i] as SimEnemy, mark = S.buMark[i];
          S.buT[i] = null; S.buE[i] = null; S.buN--;
          // the bursts of one shell (shot mark) are counted together, whichever of its kills started them
          let b = -1;
          for (let k = 0; k < BUDGETS; k++) if (S.bdT[k] === t && S.bdMark[k] === mark) { b = k; break; }
          if (b < 0) { b = S.bdHead; S.bdHead = (b + 1) % BUDGETS; S.bdT[b] = t; S.bdMark[b] = mark; S.bdN[b] = 0; }
          inBurst = true;
          STACK[0] = root;
          let sn = 1;
          for (let h = 0; h < sn && S.bdN[b] < N.max_bursts; h++) { S.bdN[b]++; sn = burst(t, STACK[h], chem, sn, ctx); }
          inBurst = false;
        }
      },
    },
  }];
}

// ====================================================================================================
// Mortar + Lance (bombard + marksman)
// ====================================================================================================

/** Ranging Shot: enemies the Lance hits are ranged; blasts of a Mortar that owns the node deal more to them. */
function rangingShot(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!e.alive || dot(ctx)) return;
        const until = ctx.time + N.duration;
        if (!(e.rangedUntil! >= until)) e.rangedUntil = until;
        if (t.ab[L_RS_FX] !== ctx.shotMark) { t.ab[L_RS_FX] = ctx.shotMark; ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, e.r, t); }
      },
      built: (t) => { t.ab[L_RS_FX] = -1; },
    },
  }, {
    id: d.id, on: 'bombard', hooks: {
      preHit: (_t, e, h, ctx) => { if (ctx.time < e.rangedUntil! && !(h.flags & F_DOT)) h.dmg *= 1 + N.damage_bonus; },
    },
  }];
}

/** Fire Mission: the Mortar's range is at least the Lance's own range (Long Watch does not count). */
function fireMission(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      lateStats: (t, s, ctx) => {
        const lance = sibling(t, 'marksman');
        if (!lance) return;
        const own = lance.paths[LONG_WATCH.path] >= LONG_WATCH.tier ? lance.def.base.range * ctx.mods.range : lance.s.range;
        const r = own * N.range_from_lance;
        if (r > s.range) s.range = r;
      },
    },
  }];
}

/** Line Barrage: after every Nth lance shot a Mortar shell lands on each of the first enemies that shot hit. */
function lineBarrage(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      // the hits of the shot in progress, in the order the beam dealt them
      hit: (t, e, _taken, _crit, ctx) => {
        if (dot(ctx)) return;
        if (BAR.t !== t || BAR.mark !== ctx.shotMark) { BAR.t = t; BAR.mark = ctx.shotMark; BAR.n = 0; }
        if (BAR.n < BAR_MAX) BAR.e[BAR.n++] = e;
      },
      shot: (t, _free, ctx) => {
        const c = t.ab[L_BAR_N] + 1;
        if (c < N.every) { t.ab[L_BAR_N] = c; return; }
        t.ab[L_BAR_N] = 0;
        const mortar = sibling(t, 'bombard');
        if (!mortar || BAR.t !== t || BAR.mark !== ctx.shotMark || BAR.n === 0) return;
        const shells = N.shells < BAR_MAX ? N.shells : BAR_MAX;
        const dmg = mortar.s.dmg * N.damage, r = mortar.s.radius;
        for (let i = 0; i < shells; i++) {
          const e = i < BAR.n ? BAR.e[i] : BAR.e[0]; // spare shells land on the first one
          const sh = ctx.lob(mortar, e.x, e.y, dmg, r, N.delay);
          if (!sh) break;
          sh.gen = 0; sh.tag = 0; sh.aim = e; // a shell of the Mortar with all it does on landing, homing on its enemy
        }
        BAR.t = null;
        mortar.recoil = 1;
        ctx.fx.towerEvent(mortar, 'fire');
        ctx.fx.ability(d.id, t.x, t.y, BAR.e[0].x, BAR.e[0].y, r, mortar);
        ctx.towerSound(mortar, MORTAR_SND[mortar.age]);
      },
    },
  }];
}

// ====================================================================================================
// The catalogue of effects, by node id
// ====================================================================================================

interface Spec {
  /** Numbers of the node this effect reads: all must be in the data, or the effect stays off. */
  keys: readonly string[];
  /** Fingerprint (ruleMark) of the rule text the effect was written against. */
  rule: string;
  make: (d: SynergyDef) => SynergyImpl[];
}

const SPECS: Readonly<Record<string, Spec>> = {
  'syn:treasury+rally:1': { keys: ['gilded'], rule: '0b955a93', make: salvageOrders },
  'syn:treasury+rally:2': { keys: ['every', 'duration', 'exposed', 'gilded', 'extra_reach', 'payout_gap'], rule: '78b7e7c7', make: claimTag },
  'syn:treasury+rally:3': { keys: ['every', 'duration', 'rate_mul', 'gilded'], rule: 'dcdc4fab', make: windfall },
  'syn:rally+shooter:1': { keys: ['exposed', 'duration'], rule: '8a1c0da0', make: tracerRounds },
  'syn:rally+shooter:2': { keys: ['reach_from_gun'], rule: '15d50c8b', make: lineOfSight },
  'syn:rally+shooter:3': { keys: ['every', 'min_gap', 'exposed', 'duration', 'free_shots'], rule: 'da616c75', make: fireOrder },
  'syn:shooter+storm:1': { keys: ['charged'], rule: '948d8607', make: liveRounds },
  'syn:shooter+storm:2': { keys: ['per_hit', 'max'], rule: '2c3022ac', make: chargeFeed },
  'syn:shooter+storm:3': { keys: ['every', 'max_per_s'], rule: 'ac95870d', make: dynamoBarrel },
  'syn:storm+snare:1': { keys: ['charged'], rule: 'bf33397c', make: rimeCharge },
  'syn:storm+snare:2': { keys: ['freeze_time'], rule: '63962993', make: coldSnap },
  'syn:storm+snare:3': { keys: ['max_hits'], rule: 'e271a63e', make: superconductor },
  'syn:snare+plague:1': { keys: ['slow_share'], rule: '3a91c279', make: slush },
  'syn:snare+plague:2': { keys: ['seconds', 'max_per_s'], rule: '5a08c13e', make: shockDose },
  'syn:snare+plague:3': { keys: ['every', 'freeze_time'], rule: 'c13707d5', make: blackIce },
  'syn:plague+bombard:1': { keys: ['poison_share', 'duration'], rule: '91b41046', make: dirtyShells },
  'syn:plague+bombard:2': { keys: ['seconds', 'burn_share', 'burn_time', 'pool_gap'], rule: '32b1c9ae', make: flashpoint },
  'syn:plague+bombard:3': { keys: ['radius', 'max_hp_share', 'poison_time', 'max_bursts'], rule: '79f86df4', make: toxicCascade },
  'syn:bombard+marksman:1': { keys: ['damage_bonus', 'duration'], rule: '05740823', make: rangingShot },
  'syn:bombard+marksman:2': { keys: ['range_from_lance'], rule: 'e790d822', make: fireMission },
  'syn:bombard+marksman:3': { keys: ['every', 'shells', 'damage', 'delay'], rule: '500a6f3b', make: lineBarrage },
};

/** A short mark of a rule's wording with its digits taken out, so tuning a number does not change it and a
 *  rewritten mechanic does (FNV-1a over the letters). */
export function ruleMark(rule: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < rule.length; i++) {
    const c = rule.charCodeAt(i) | 32; // letters only, case ignored
    if (c < 97 || c > 122) continue;
    h ^= c; h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface SynergyCoverage {
  /** Nodes of the data whose effect is built and running. */
  built: string[];
  /** Nodes of the data without an effect yet: owning one does nothing. */
  missing: string[];
  /** Effects whose node is gone from the data (nothing can own them; they should be removed or renamed). */
  gone: string[];
  /** Effects kept off because the data no longer has a number they read: [node id, the missing keys]. */
  off: [string, string[]][];
  /** Built nodes whose rule text was reworded since the effect was written (numbers apart): to be re-read. */
  changed: string[];
}

const COVER: SynergyCoverage = { built: [], missing: [], gone: [], off: [], changed: [] };
const ACTIVE: SynergyImpl[] = [];
{
  const byId = new Map<string, SynergyDef>();
  for (const d of SYNERGIES) byId.set(d.id, d);
  for (const d of SYNERGIES) if (!SPECS[d.id]) COVER.missing.push(d.id);
  for (const id of Object.keys(SPECS)) {
    const spec = SPECS[id], d = byId.get(id);
    if (!d) { COVER.gone.push(id); continue; }
    const lost = spec.keys.filter((k) => !Number.isFinite(d.numbers[k]));
    if (lost.length) { COVER.off.push([id, lost]); continue; }
    for (const impl of spec.make(d)) ACTIVE.push(impl);
    COVER.built.push(id);
    if (spec.rule && spec.rule !== ruleMark(d.rule)) COVER.changed.push(id);
  }
  registerSynergies(ACTIVE);
}

/** Which nodes of the data have an effect, and which effects no longer fit the data. */
export function synergyCoverage(): Readonly<SynergyCoverage> { return COVER; }

// engine facts two nodes rely on (their data repeats them): the one freeze length and the one burn length
export const SYNERGY_FREEZE_TIME = FREEZE_TIME;
export const SYNERGY_BURN_TIME = BURN_TIME;

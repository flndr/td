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
//                  killer, and the Rally whose boost it carries, are asked before the kill gold is counted),
//                  SynergyImpl.flags / TowerHooks.flags (SYN_*), TowerHooks.watchers, sibling(), the optional
//                  AbilityCtx.zones / shells, SimEnemy.rangedUntil / doseA / doseB / leached / weighed.
//      registry.ts synergyIds(), synergyImpls(); the game calls a node's `picked` on its purchase and `sold` on
//                  its refund (`built` / `sold` also run on a restore, a move and a tier refund, as for tiers).
//      storm.ts    strike(): free jumps (SYN_ARC_FREE_JUMP) and the gold reach (SYN_ARC_GOLD); stormFreeChain(),
//                  stormFiring(), stormSynergy.         bombard.ts  SHELL (roles, two free tag bits).
//      shooter.ts  gunSynergy (bounces and fragments).  marksman.ts lanceBeamLength().
//      rally.ts    queueFreeShot(), spotterMark(), BORROW_PAIR + rallySynergy (the hits of boosted weapons).
//  - To add a node: write its `make` function, enter it in SPECS with the numbers it reads, run the fingerprint
//    (ruleMark of its rule text) into `rule`, and give it a behaviour test in tests/synergies.test.ts.
import { FREEZE_TIME, SHELL_FLIGHT } from '../config';
import type { PathPoint, TowerId } from '../types';
import type { SoundName } from '../audio';
import { fireSound, procSound } from '../audio-map';
import { AGE_IDS } from '../data/ages';
import { TIERS } from '../data/abilities';
import type { SynergyDef } from '../mastery/contract';
import { SYNERGIES } from '../mastery/data/synergies';
import {
  BEAM_CROSSING, F_AREA, F_CRIT, F_DOT, F_NOHOOK, F_PIERCE, F_QUIET, SYN_ARC_FREE_JUMP, SYN_ARC_GOLD, SYN_CHARGES, SYN_FIRE,
  SYN_GUN_FEED, SYN_PAYOUT_WATCH, sibling,
  type AbilityCtx, type SimEnemy, type SimShell, type SimTower, type SimZone, type SynergyImpl,
} from './api';
import { SHELL } from './bombard';
import { registerSynergies } from './registry';
import { gunSynergy } from './shooter';
import { lanceBeamLength } from './marksman';
import { BORROW_PAIR, queueFreeShot, rallySynergy, spotterMark } from './rally';
import {
  BURN_TIME, CHARGE_JUMP_CAP, CHARGE_JUMP_MUL, POISON_LINGER, burn, charge, expose, freeze, gild, isCharged, isPoisoned, isSlowed, poison, slow,
} from './statuses';
import { stormFiring, stormFreeChain, stormSynergy } from './storm';

// ---------------------------------------------------------------------------------------------------- slots
// t.ab slots of the module the impl is `on` (0 at build; a counter may start with what another node left).
const R_SO_FX = 17;      // Salvage Orders: next time its coin effect may show
const R_TAG_LIVE = 18;   // Claim Tag: game time its last tag ends (nothing to watch after it)
const R_TAG_T = 20;      // Claim Tag: timer, s
const R_PAY_NEXT = 21;   // Claim Tag: earliest time of its next payout
const R_WF_T = 22;       // Windfall: timer, s
const R_WF_UNTIL = 23;   // Windfall: game time the running Windfall ends (0 = none)
const R_FU_NEXT = 13;    // Follow-Up: earliest time of the next follow-up shell
const R_FU_LAND = 14;    // Follow-Up: game time its last follow-up shell lands
const G_TA_N = 13;       // Running Tally: the tally
const G_TA_AT = 14;      // Running Tally: time of the gun's last kill
const G_ICE_N = 15;      // Ice Rounds: shots counted
const A_LINK_T = 22;     // Live Links: tick timer
const C_KEPT = 21;       // Frozen Asset: freezes kept
const C_REL_NEXT = 22;   // Frozen Asset: earliest time of the next one
const C_TRAP_NEXT = 23;  // Sprung Trap: earliest time of the next trap
const P_DRIP = 21;       // Leaching: gold dripped and not yet paid
const P_DRIP_T = 22;     // Leaching: time since the last payment
const M_KILLS = 20;      // Pressed Scrap: kills of the mortar since its last scrap shell
const M_KEPT = 21;       // Pressed Scrap: scrap shells kept
const M_REL_NEXT = 22;   // Pressed Scrap: earliest time of the next one
const L_SS_X = 13;       // Slipstream: end of the lance's last beam, x
const L_SS_Y = 14;       //   y
const L_SS_UNTIL = 15;   // Slipstream: open until this game time
const L_CB_MARK = 16;    // Cold Bore: shot mark of the last shot whose first hit it froze
const L_CV_AT = 17;      // Converge: game time of the pending beam of a lone lance (0 = none)
const L_CV_X = 18;       // Converge: its target point, x
const L_CV_Y = 19;       //   y
const A_CELL_T = 23;     // Storm Cells: timer, s
const C_LIQ_N = 18;      // Liquidation: payouts counted
const C_LIQ_KEPT = 19;   // Liquidation: liquidations kept
const M_HEAP_AT = 3;     // By the Heap: time of the heap's first kill
const M_HEAP_N = 23;     // By the Heap: kills in the heap
const G_GB_N = 11;       // Grenade Belt: shots counted
const G_GB_NEXT = 12;    // Grenade Belt: earliest time of the next grenade
const G_LR_TOK = 18;     // Live Rounds: arc tokens
const G_LR_AT = 19;      // Live Rounds: time of the last refill
const M_FROST_N = 2;     // Frost Shells: mortar shots counted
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
const ARC_BUCKET = 0.2;       // Live Rounds: its token bucket holds this many seconds of arcs
const FROSTS = 32;            // Frost Shells: frost shells in flight board-wide
const T_FROST = SHELL.SYN_A;  // shell tag: a frost shell (Frost Shells)
const SHOT_LIST = 8;          // per-shot lists (pools set off, arc targets): most entries
const T_SCRAP = SHELL.SYN_B;  // shell tag: a scrap shell (Pressed Scrap)
const T_GRENADE = SHELL.SYN_B; // shell tag: a grenade (Grenade Belt; another pair than Pressed Scrap's)
const STEP = 1 / 60;          // one simulation step (a poison tick is one step of poison)
const LONE_DELAY = 0.3;       // Converge: a lone lance fires its own extra beam this long after the shot (rule text)
const LINKS = 8;              // Live Links / Converge: most machines looked at
const CLAP = TIERS['storm.thunder.1'], WELD = TIERS['storm.static.1'];
const PT: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
const LINK = { n: 0, x: new Float64Array(LINKS), y: new Float64Array(LINKS), d: new Float64Array(LINKS) }; // machines in reach
let cleanE: SimEnemy | null = null; // Clean Kill: the enemy of the hit in progress, if it had enough health before it
const PROC: SoundName = procSound(false), PROC_BIG: SoundName = procSound(true);
const MORTAR_SND: readonly SoundName[] = AGE_IDS.map((a) => fireSound('bombard', a));
const SPOTTER = TIERS['rally.banner.3'];
const LONG_WATCH = TIERS['marksman.painter.2'];

// ---------------------------------------------------------------------------------------------------- scratch
const QB: SimEnemy[] = [];                                  // queries
const STACK: SimEnemy[] = new Array<SimEnemy>(BURSTS);      // Toxic Cascade: the chain being worked off
const BAR = { t: null as SimTower | null, mark: -1, n: 0, e: new Array<SimEnemy>(BAR_MAX) }; // hits of the lance shot in progress
let inBurst = false;                                        // Toxic Cascade bursts are being dealt
const QA: SimEnemy[] = [];                                  // queries made inside a hit hook (QB may be in use)
const BOLT: number[] = [0, 0, 0, 0];                        // one arc for fx.bolt
/** Things one shot may do only once or a few times (Live Pools: pools set off; Live Rail: arc targets). */
const PER_SHOT = { t: null as SimTower | null, mark: -1, n: 0, list: new Array<unknown>(SHOT_LIST) };
function perShot(t: SimTower, ctx: AbilityCtx): typeof PER_SHOT {
  if (PER_SHOT.t !== t || PER_SHOT.mark !== ctx.shotMark) { PER_SHOT.t = t; PER_SHOT.mark = ctx.shotMark; PER_SHOT.n = 0; }
  return PER_SHOT;
}
let snapT: SimTower | null = null, snapE: SimEnemy | null = null; // Cold Snap: the first strike of the hit in progress
/** Charge Feed's count of a secondary gun hit (a Live Rounds arc), set while Charge Feed is built. */
let feedSecondary: ((gun: SimTower, e: SimEnemy, ctx: AbilityCtx) => void) | null = null;

// ---------------------------------------------------------------------------------------------------- per-game state
interface SynState {
  tagT: (SimTower | null)[]; tagE: (SimEnemy | null)[]; tagUntil: Float64Array;                   // Claim Tag
  flZ: (SimZone | null)[]; flBorn: Float64Array; flAt: Float64Array; flHead: number;             // Flashpoint
  buT: (SimTower | null)[]; buE: (SimEnemy | null)[]; buMark: Float64Array; buAt: Float64Array; buN: number; // Toxic Cascade
  bdT: (SimTower | null)[]; bdMark: Float64Array; bdN: Int32Array; bdHead: number;                // ... bursts per shell
  frS: (SimShell | null)[]; frT: (SimTower | null)[]; frAt: Float64Array; frN: number;            // Frost Shells in flight
}
function initState(): SynState {
  return {
    tagT: new Array<SimTower | null>(TAGS).fill(null), tagE: new Array<SimEnemy | null>(TAGS).fill(null), tagUntil: new Float64Array(TAGS),
    flZ: new Array<SimZone | null>(FLASHES).fill(null), flBorn: new Float64Array(FLASHES), flAt: new Float64Array(FLASHES), flHead: 0,
    buT: new Array<SimTower | null>(BURSTS).fill(null), buE: new Array<SimEnemy | null>(BURSTS).fill(null),
    buMark: new Float64Array(BURSTS), buAt: new Float64Array(BURSTS), buN: 0,
    bdT: new Array<SimTower | null>(BUDGETS).fill(null), bdMark: new Float64Array(BUDGETS), bdN: new Int32Array(BUDGETS), bdHead: 0,
    frS: new Array<SimShell | null>(FROSTS).fill(null), frT: new Array<SimTower | null>(FROSTS).fill(null), frAt: new Float64Array(FROSTS), frN: 0,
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
/** The alive enemy nearest (x, y) within r that is not `not` (QA is the buffer), or null. */
function nearest(x: number, y: number, r: number, not: SimEnemy | null, ctx: AbilityCtx): SimEnemy | null {
  const n = ctx.query(x, y, r, false, QA);
  let best: SimEnemy | null = null, bd = Infinity;
  for (let i = 0; i < n; i++) {
    const o = QA[i];
    if (o === not) continue;
    const dx = o.x - x, dy = o.y - y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; best = o; }
  }
  return best;
}
function drawArc(a: SimEnemy, b: SimEnemy, color: string, ctx: AbilityCtx): void {
  BOLT[0] = a.x; BOLT[1] = a.y; BOLT[2] = b.x; BOLT[3] = b.y;
  ctx.fx.bolt(BOLT, color);
}
/** The Arc's plain strike: its damage without Thunderclap's and Arc Welder's damage multipliers. */
function plainArc(arc: SimTower): number {
  let v = arc.s.dmg;
  const c = (CLAP.numbers as unknown as Record<string, number>).damage_mul, w = (WELD.numbers as unknown as Record<string, number>).damage_mul;
  if (arc.paths[CLAP.path] >= CLAP.tier && c > 0) v /= c;
  if (arc.paths[WELD.path] >= WELD.tier && w > 0) v /= w;
  return v;
}
/** One free shot (n of them) from every weapon that carries cmd's boost, but `skip`, through the Command
 *  family's free-shot queue (the Sync Fire rule: 20 a step over the board). */
function volley(cmd: SimTower, n: number, skip: SimTower | null, ctx: AbilityCtx): void {
  const towers = ctx.towers, id = cmd.id;
  for (let i = 0; i < towers.length; i++) {
    const X = towers[i];
    if (X.boostSrc !== id || X === skip || !weapon(X)) continue;
    for (let k = 0; k < n; k++) queueFreeShot(X, ctx);
  }
}
/** The other machines inside cmd's reach into LINK (one entry per machine, the nearest `max` of them). */
function machinesInReach(cmd: SimTower, max: number, ctx: AbilityCtx): number {
  const towers = ctx.towers, r2 = cmd.s.range * cmd.s.range + 1e-6, own = cmd.host;
  if (max > LINKS) max = LINKS;
  let n = 0;
  for (let i = 0; i < towers.length; i++) {
    const X = towers[i], h = X.host;
    if (!h || h === own || h.main !== X) continue; // one entry per machine: its main module
    const dx = X.x - cmd.x, dy = X.y - cmd.y, d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    let j: number;
    if (n < max) j = n++; else if (d2 >= LINK.d[max - 1]) continue; else j = max - 1;
    while (j > 0 && LINK.d[j - 1] > d2) { LINK.x[j] = LINK.x[j - 1]; LINK.y[j] = LINK.y[j - 1]; LINK.d[j] = LINK.d[j - 1]; j--; }
    LINK.x[j] = X.x; LINK.y[j] = X.y; LINK.d[j] = d2;
  }
  LINK.n = n;
  return n;
}
/** A secondary shell of the Mortar that lands at (x, y) in this step: its blast with the Mortar's on-hit
 *  abilities, never bomblets, none of its counters (tagged like a bomblet that cannot split). */
function burstShell(mortar: SimTower, x: number, y: number, dmg: number, r: number, ctx: AbilityCtx): SimShell | null {
  const sh = ctx.lob(mortar, x, y, dmg, r, 0);
  if (!sh) return null;
  sh.x0 = x; sh.y0 = y; sh.gen = 2; sh.tag = SHELL.INERT; sh.sub = 0; sh.aim = null; sh.size = 0.6; sh.high = 0;
  return sh;
}

// ====================================================================================================
// Salvage + Command (treasury + rally)
// ====================================================================================================

/** Salvage Orders: an enemy killed by a weapon that carries this Command's boost counts as Gilded when it dies. */
function salvageOrders(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'rally', hooks: {
      claim: (R, e, killer, ctx) => {
        if (killer === R) return; // its own ring is no boosted weapon
        // half (boost_share) of the damage boost the weapon carries from it, at least `gilded`, at most `max`
        let v = killer.bd * N.boost_share;
        if (!(v > N.gilded)) v = N.gilded; else if (v > N.max) v = N.max;
        gild(e, v, GILD_HOLD, ctx);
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
      claim: (R, e, killer, ctx) => { if (killer !== R && ctx.time < R.ab[R_WF_UNTIL]) gild(e, N.gilded, GILD_HOLD, ctx); },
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
      hit: (t, e, _taken, _crit, ctx) => {
        if (e !== t.aim || !e.alive || dot(ctx)) return;
        // the gun carries the boost onto the enemy: boost_share of its Command's damage boost, at least `exposed`
        const cmd = sibling(t, 'rally');
        const v = cmd ? cmd.s.buffDmg * N.boost_share : 0;
        expose(e, v > N.exposed ? v : N.exposed, N.duration, ctx);
      },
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
        volley(cmd, N.free_shots, null, ctx);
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
      hit: (t, e, taken, _crit, ctx) => {
        if (dot(ctx)) return;
        if (e.alive) charge(e, N.charged, null, ctx);
        // one arc to the nearest other enemy within the Arc's jump, for arc_share of this hit: max_per_s a second
        const arc = sibling(t, 'storm');
        if (!arc || !(taken > 0) || !ctx.canHit()) return;
        const ab = t.ab, cap = Math.max(1, N.max_per_s * ARC_BUCKET);
        let tok = ab[G_LR_TOK] + (ctx.time - ab[G_LR_AT]) * N.max_per_s;
        if (!(tok < cap)) tok = cap;
        ab[G_LR_AT] = ctx.time;
        if (tok < 1) { ab[G_LR_TOK] = tok; return; }
        const o = nearest(e.x, e.y, arc.s.jump ?? 1.6, e, ctx);
        if (!o) { ab[G_LR_TOK] = tok; return; }
        ab[G_LR_TOK] = tok - 1;
        ctx.hurt(o, taken * N.arc_share, t, F_NOHOOK | F_QUIET);
        if (o.alive) charge(o, N.charged, null, ctx);
        if (feedSecondary && t.hk.flags & SYN_GUN_FEED) feedSecondary(t, o, ctx);
        drawArc(e, o, arc.def.color, ctx);
      },
      picked: (t) => { t.ab[G_LR_TOK] = 0; t.ab[G_LR_AT] = 0; },
    },
  }];
}

/** Charge Feed: gun hits on Charged enemies fill a store on the Arc; the Arc's next shot spends it on every hit. */
function chargeFeed(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const feed = (gun: SimTower, e: SimEnemy, add: number, ctx: AbilityCtx): void => {
    if (!isCharged(e, ctx.time)) return;
    const arc = sibling(gun, 'storm');
    if (!arc) return;
    const v = arc.ab[A_FEED] + add;
    arc.ab[A_FEED] = v < N.max ? v : N.max;
  };
  // bounces, fragments (shooter.ts tells them) and Live Rounds arcs count per_secondary_hit
  const secondary = (gun: SimTower, e: SimEnemy, ctx: AbilityCtx): void => { if (N.per_secondary_hit > 0) feed(gun, e, N.per_secondary_hit, ctx); };
  gunSynergy.secondary = secondary;
  feedSecondary = secondary;
  return [{
    id: d.id, on: 'shooter', flags: SYN_GUN_FEED, hooks: {
      hit: (t, e, _taken, _crit, ctx) => { if (!dot(ctx)) feed(t, e, N.per_hit, ctx); },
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
      picked: (t) => { t.ab[A_FEED] = 0; },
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
  }, {
    // cold lightning: every enemy the Arc strikes (jumps included) is Slowed by the Cryo's slow
    id: d.id, on: 'storm', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(e.hp > 0) || dot(ctx)) return;
        const cryo = sibling(t, 'snare');
        if (cryo) slow(e, cryo.s.slow * N.slow_share, N.slow_time, t, ctx);
      },
    },
  }];
}

/** Cold Snap: the first enemy each shot of the Arc strikes is Frozen if it is Slowed (the shared freeze gate). */
function coldSnap(d: SynergyDef): SynergyImpl[] {
  return [{
    id: d.id, on: 'storm', hooks: {
      // the first hooked hit of a shot is its first strike (Overload's quiet arcs are not a shot). Whether it is
      // Slowed is read before the hit lands: the cold of this very strike (Rime Charge) does not count
      preHit: (t, e, h, ctx) => {
        if (t.ab[A_SNAP] === ctx.shotMark || h.flags & (F_DOT | F_QUIET)) return;
        t.ab[A_SNAP] = ctx.shotMark;
        snapT = t; snapE = isSlowed(e, ctx.time) ? e : null;
      },
      hit: (t, e, _taken, _crit, ctx) => {
        if (snapT !== t) return;
        snapT = null;
        if (snapE === e && e.alive && freeze(e, ctx)) ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, e.r, t);
        snapE = null;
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
        const v = cryo.s.slow * (z.kind === 'pool' ? N.slow_share : N.cloud_share);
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
          if (!zoneDue(S, z, N.pool_gap, time)) continue;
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
        if (dot(ctx)) return;
        if (e.alive) {
          const until = ctx.time + N.duration;
          if (!(e.rangedUntil! >= until)) e.rangedUntil = until;
        }
        // the first beam hit of a shot (not a held Sweep's later beams, not a Kill Shot): the shot bursts there
        // like a shell of the Mortar
        const f = ctx.hitFlags;
        if (t.ab[L_RS_FX] === ctx.shotMark || !(f & F_AREA) || f & F_QUIET) return;
        t.ab[L_RS_FX] = ctx.shotMark;
        const mortar = sibling(t, 'bombard');
        if (mortar) burstShell(mortar, e.x, e.y, mortar.s.dmg * N.burst_damage, mortar.s.radius, ctx);
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, mortar ? mortar.s.radius : e.r, t);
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
// Cryo + Mortar (snare + bombard)
// ====================================================================================================

/** Frost Shells: every blast of the Mortar Slows; every Nth shot fires frost shells, whose blasts Freeze what
 *  they hit before they deal their damage. */
function frostShells(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const track = (S: SynState, t: SimTower, sh: SimShell): void => {
    if (sh.tag & T_FROST) return;
    let slot = -1;
    for (let i = 0; i < FROSTS; i++) if (!S.frS[i]) { slot = i; break; }
    if (slot < 0) return; // more frost shells in flight than the board keeps: this one is a plain shell
    sh.tag |= T_FROST;
    S.frS[slot] = sh; S.frT[slot] = t; S.frAt[slot] = -1; S.frN++;
  };
  /** The shells t launched in this step that `want` accepts (the newest shells are the last of the list). */
  const tagNew = (t: SimTower, after: boolean, ctx: AbilityCtx): void => {
    const shells = ctx.shells;
    if (!shells) return;
    const S = st(ctx);
    for (let i = shells.length - 1; i >= 0 && shells[i].t0 === ctx.time; i--) {
      const sh = shells[i];
      if (sh.src !== t) continue;
      const role = sh.tag & SHELL.ROLE;
      if (after ? role === SHELL.AFTER || role === SHELL.CARPET : role === SHELL.ROOT && sh.gen === 0) track(S, t, sh);
    }
  };
  return [{
    id: d.id, on: 'bombard', hooks: {
      // every Nth shot (free shots count): its shells are frost shells
      shot: (t, _free, ctx) => {
        const c = t.ab[M_FROST_N] + 1;
        if (c < N.every) { t.ab[M_FROST_N] = c; return; }
        t.ab[M_FROST_N] = 0;
        tagNew(t, false, ctx);
      },
      // a frost shell about to land (the shells land later in this step): what stands in its blast freezes first
      step: (t, _dt, ctx) => {
        const S = st(ctx);
        if (S.frN === 0) return;
        const time = ctx.time;
        for (let i = 0; i < FROSTS; i++) {
          const sh = S.frS[i];
          if (!sh || S.frT[i] !== t) continue;
          const lands = sh.t0 + sh.dur;
          if (sh.src !== t || !(sh.tag & T_FROST) || time > lands + 0.05) { S.frS[i] = null; S.frT[i] = null; S.frN--; continue; } // landed
          if (time < lands - EPS || S.frAt[i] === sh.t0) continue;
          S.frAt[i] = sh.t0;
          const aim = sh.aim;
          const x = aim && aim.alive ? aim.x : sh.x1, y = aim && aim.alive ? aim.y : sh.y1;
          const cryo = sibling(t, 'snare');
          const n = ctx.query(x, y, sh.radius, true, QB);
          for (let k = 0; k < n; k++) {
            const e = QB[k];
            if (!e.boss) freeze(e, ctx);
            else if (cryo) slow(e, cryo.s.slow * N.slow_share, N.slow_time, t, ctx, 1); // bosses: the full slow instead
          }
          ctx.fx.ability(d.id, x, y, x, y, sh.radius, t);
        }
      },
      land: (t, sh, hits, n, ctx) => {
        const frost = (sh.tag & T_FROST) !== 0;
        const cryo = sibling(t, 'snare');
        const v = cryo ? cryo.s.slow * N.slow_share : 0;
        if (v > 0) for (let k = 0; k < n; k++) { const e = hits[k]; if (e.alive) slow(e, v, N.slow_time, t, ctx, frost ? 1 : 0.5); }
        // the Aftershock and the Carpet blasts of a frost shell are frost too (its bomblets are not)
        if (frost && (sh.tag & SHELL.ROLE) === SHELL.ROOT) tagNew(t, true, ctx);
      },
      picked: (t) => { t.ab[M_FROST_N] = 0; },
      sold: (t, ctx) => {
        const S = st(ctx);
        for (let i = 0; i < FROSTS; i++) if (S.frT[i] === t) { const sh = S.frS[i]; if (sh && sh.src === t) sh.tag &= ~T_FROST; S.frS[i] = null; S.frT[i] = null; S.frN--; }
      },
    },
  }];
}

// ====================================================================================================
// Gun + Mortar (shooter + bombard)
// ====================================================================================================

/** Grenade Belt: every Nth shot of the gun also lands a small shell of the Mortar on its main target. */
function grenadeBelt(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      shot: (t, _free, ctx) => {
        const ab = t.ab;
        const c = ab[G_GB_N] + 1;
        if (c < N.every) { ab[G_GB_N] = c; return; }
        if (ctx.time < ab[G_GB_NEXT]) { ab[G_GB_N] = N.every; return; } // held: at most max_per_s grenades a second
        ab[G_GB_N] = 0;
        const mortar = sibling(t, 'bombard'), e = t.aim;
        if (!mortar || !e) return;
        const sh = burstShell(mortar, e.x, e.y, mortar.s.dmg * N.damage, mortar.s.radius * N.radius, ctx);
        if (!sh) return;
        sh.tag |= T_GRENADE;
        ab[G_GB_NEXT] = ctx.time + 1 / N.max_per_s;
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, mortar.s.radius * N.radius, mortar);
      },
      picked: (t) => { t.ab[G_GB_N] = 0; t.ab[G_GB_NEXT] = 0; },
    },
  }];
}

// ====================================================================================================
// Arc + Chem (storm + plague)
// ====================================================================================================

/** Live Pools: enemies in a pool or cloud of the Chem are Charged; an Arc hit on one of them shares itself
 *  with everything else in that pool, once per pool per shot. */
function livePools(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'plague', flags: SYN_CHARGES, hooks: {
      zoneTick: (_t, z, hits, n, ctx) => {
        if (!chemZone(z)) return;
        for (let k = 0; k < n; k++) { const e = hits[k]; if (e.alive) charge(e, N.charged, null, ctx); }
      },
    },
  }, {
    id: d.id, on: 'storm', hooks: {
      hit: (t, e, taken, _crit, ctx) => {
        const zones = ctx.zones;
        if (!zones || dot(ctx) || !(taken > 0)) return;
        const chem = sibling(t, 'plague');
        if (!chem) return;
        const time = ctx.time;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z.src !== chem || !chemZone(z) || time >= z.until) continue;
          const dx = z.x - e.x, dy = z.y - e.y, rr = z.r + e.r;
          if (dx * dx + dy * dy > rr * rr) continue;
          const P = perShot(t, ctx);
          let used = false;
          for (let k = 0; k < P.n; k++) if (P.list[k] === z) { used = true; break; }
          if (used) continue;
          if (P.n >= SHOT_LIST) return;
          P.list[P.n++] = z;
          const n = ctx.query(z.x, z.y, z.r, true, QA);
          const dmg = taken * N.pool_share;
          for (let k = 0; k < n && ctx.canHit(); k++) { const o = QA[k]; if (o !== e && o.alive) ctx.hurt(o, dmg, t, F_NOHOOK | F_QUIET); }
          ctx.fx.ability(d.id, e.x, e.y, z.x, z.y, z.r, t);
          return; // one pool per hit
        }
      },
    },
  }];
}

// ====================================================================================================
// Arc + Lance (storm + marksman)
// ====================================================================================================

/** Live Rail: the first enemies a lance shot hits each throw one arc of the Arc's damage to the nearest enemy
 *  the shot has not hit; everything the shot pierces and every arc's target is Charged. */
function liveRail(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', flags: SYN_CHARGES, hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(ctx.hitFlags & F_AREA) || dot(ctx)) return; // the beam's own hits
        if (e.alive) charge(e, N.charged, null, ctx);
        e.mark = ctx.shotMark; // hit by this shot (a tier-less lance does not mark its hits itself)
        const arc = sibling(t, 'storm');
        const P = perShot(t, ctx);
        const max = N.max_arcs < SHOT_LIST ? N.max_arcs : SHOT_LIST;
        if (!arc || P.n >= max || !ctx.canHit()) return;
        // the nearest enemy within the Arc's jump that this shot has neither hit nor arced to
        const jump = arc.s.jump ?? 1.6, mark = ctx.shotMark;
        const n = ctx.query(e.x, e.y, jump, false, QA);
        let best: SimEnemy | null = null, bd = Infinity;
        for (let i = 0; i < n; i++) {
          const o = QA[i];
          if (o === e || o.mark === mark) continue;
          let had = false;
          for (let k = 0; k < P.n; k++) if (P.list[k] === o) { had = true; break; }
          if (had) continue;
          const dx = o.x - e.x, dy = o.y - e.y, d2 = dx * dx + dy * dy;
          if (d2 < bd) { bd = d2; best = o; }
        }
        if (!best) return;
        P.list[P.n++] = best;
        ctx.hurt(best, arc.s.dmg * N.arc_damage, arc, F_NOHOOK | F_QUIET);
        if (best.alive) charge(best, N.charged, null, ctx);
        drawArc(e, best, arc.def.color, ctx);
      },
    },
  }];
}

// ====================================================================================================
// Salvage + a weapon (treasury + shooter / storm / snare / plague / bombard / marksman), rank 1
// ====================================================================================================

/** Running Tally: kills of the gun in quick succession raise a tally; every kill pays more for each step of it. */
function runningTally(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const free = (t: SimTower): boolean => t.paths[0] < 5 && t.paths[2] < 5; // no Barrage or Golden Shot counter on its ring
  const show = (t: SimTower, n: number): void => { if (free(t)) { t.pips = n; t.pipsMax = N.max_steps; } };
  return [{
    id: d.id, on: 'shooter', hooks: {
      // before the kill's gold: it pays for the tally as it stands, then the tally goes up
      claim: (t, e, killer, ctx) => {
        if (killer !== t) return;
        const ab = t.ab;
        let n = ctx.time - ab[G_TA_AT] <= N.window ? ab[G_TA_N] : 0;
        const v = n * N.per_step * (e.boss ? N.boss_share : 1);
        if (v > 0) gild(e, v, GILD_HOLD, ctx);
        if (n < N.max_steps) n++;
        ab[G_TA_N] = n; ab[G_TA_AT] = ctx.time;
        show(t, n);
      },
      step: (t, _dt, ctx) => { if (t.ab[G_TA_N] > 0 && ctx.time - t.ab[G_TA_AT] > N.window) { t.ab[G_TA_N] = 0; show(t, 0); } },
      picked: (t) => { t.ab[G_TA_N] = 0; t.ab[G_TA_AT] = -99; show(t, 0); },
      sold: (t) => { t.ab[G_TA_N] = 0; if (free(t)) { t.pips = 0; t.pipsMax = 0; } },
    },
  }];
}

/** Electroplate: what the Arc strikes is Gilded, and its jumps reach a Gilded enemy as far as a Charged one. */
function electroplate(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'storm', flags: SYN_FIRE | SYN_ARC_GOLD, hooks: {
      hit: (_t, e, _taken, _crit, ctx) => { if (e.alive && !dot(ctx)) gild(e, e.boss ? N.boss_gilded : N.gilded, N.duration, ctx); },
    },
  }];
}

/** Frozen Asset: on every payout the Cryo puts the enemy worth the most gold in its field on ice and gilds it. */
function frozenAsset(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount) => {
        const cryo = sibling(t, 'snare');
        if (cryo && cryo.ab[C_KEPT] < N.kept) cryo.ab[C_KEPT]++;
        return amount;
      },
    },
  }, {
    id: d.id, on: 'snare', hooks: {
      // a kept freeze goes out as soon as an enemy stands in the field, release_gap apart
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (!(ab[C_KEPT] > 0) || ctx.time < ab[C_REL_NEXT]) return;
        const n = ctx.inRange(t, QB);
        let pick: SimEnemy | null = null;
        for (let i = 0; i < n; i++) { const e = QB[i]; if (!pick || e.gold > pick.gold) pick = e; }
        if (!pick) { ab[C_REL_NEXT] = ctx.time + RETRY; return; }
        ab[C_KEPT]--;
        ab[C_REL_NEXT] = ctx.time + N.release_gap;
        if (pick.boss || !freeze(pick, ctx)) slow(pick, t.s.slow, N.freeze_time, t, ctx, 1); // cannot freeze: the full slow
        gild(pick, pick.boss ? N.boss_gilded : N.gilded, N.freeze_time, ctx);
        ctx.fx.ability(d.id, t.x, t.y, pick.x, pick.y, pick.r, t);
      },
      picked: (t) => { t.ab[C_KEPT] = 0; t.ab[C_REL_NEXT] = 0; },
      sold: (t) => { t.ab[C_KEPT] = 0; },
    },
  }];
}

/** Leaching: an enemy Poisoned by the Chem drips a share of its kill gold a second, up to a share in its life. */
function leaching(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'plague', hooks: {
      // its own poison ticks (one a step): the drip is added up and counts toward the enemy's x4 (shakePaid)
      hit: (t, e, _taken, _crit, ctx) => {
        if (!dot(ctx)) return;
        const had = e.leached ?? 0;
        let add = (e.boss ? N.boss_max_share : N.max_share) - had;
        if (!(add > 0)) return;
        if (add > N.per_second * STEP) add = N.per_second * STEP;
        e.leached = had + add;
        e.shakePaid += add;
        t.ab[P_DRIP] += add * e.gold * ctx.mods.gold;
      },
      // paid once a second
      step: (t, dt, ctx) => {
        const v = t.ab[P_DRIP_T] + dt;
        if (v < 1 - EPS) { t.ab[P_DRIP_T] = v; return; }
        t.ab[P_DRIP_T] = 0;
        if (t.ab[P_DRIP] > 0) { ctx.addGold(t.ab[P_DRIP], t.x, t.y - 0.4); t.ab[P_DRIP] = 0; ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, 0, t); }
      },
      picked: (t) => { t.ab[P_DRIP] = 0; t.ab[P_DRIP_T] = 0; },
      sold: (t, ctx) => { if (t.ab[P_DRIP] > 0) { ctx.addGold(t.ab[P_DRIP], t.x, t.y - 0.4); t.ab[P_DRIP] = 0; } },
    },
  }];
}

/** Pressed Scrap: on every payout the Mortar fires a free scrap shell, stronger for each of its kills since the last. */
function pressedScrap(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount) => {
        const mortar = sibling(t, 'bombard');
        if (mortar && mortar.ab[M_KEPT] < N.kept) mortar.ab[M_KEPT]++;
        return amount;
      },
    },
  }, {
    id: d.id, on: 'bombard', hooks: {
      kill: (t) => { if (t.ab[M_KILLS] * N.per_kill < N.max_bonus) t.ab[M_KILLS]++; },
      // a kept scrap shell goes out as soon as the Mortar has a target (a free shot: its counters count it)
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (!(ab[M_KEPT] > 0) || ctx.time < ab[M_REL_NEXT]) return;
        if (!ctx.freeShot(t)) { ab[M_REL_NEXT] = ctx.time + RETRY; return; }
        ab[M_KEPT]--;
        ab[M_REL_NEXT] = ctx.time + N.release_gap;
        let bonus = ab[M_KILLS] * N.per_kill;
        if (bonus > N.max_bonus) bonus = N.max_bonus;
        ab[M_KILLS] = 0;
        // the shells that shot launched (the newest of the list) carry the bonus and the scrap mark
        const shells = ctx.shells;
        if (shells) for (let i = shells.length - 1; i >= 0 && shells[i].t0 === ctx.time; i--) {
          const sh = shells[i];
          if (sh.src !== t || sh.gen !== 0 || sh.tag & T_SCRAP) continue;
          sh.dmg *= 1 + bonus; sh.tag |= T_SCRAP;
        }
        ctx.fx.ability(d.id, t.x, t.y, t.aim ? t.aim.x : t.x, t.aim ? t.aim.y : t.y, bonus, t);
      },
      picked: (t) => { t.ab[M_KILLS] = 0; t.ab[M_KEPT] = 0; t.ab[M_REL_NEXT] = 0; },
      sold: (t) => { t.ab[M_KEPT] = 0; },
    },
  }];
}

/** Clean Kill: a lance hit that kills an enemy which had more than a share of its health before it pays more. */
function cleanKill(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      preHit: (_t, e, h) => { cleanE = !e.boss && !(h.flags & F_DOT) && e.hp > e.maxHp * N.health_above ? e : null; },
      // the killing hit, before its gold is counted
      hit: (t, e, _taken, _crit, ctx) => {
        if (cleanE !== e) return;
        cleanE = null;
        if (e.hp <= 0) { gild(e, N.gold_bonus, GILD_HOLD, ctx); ctx.fx.ability(d.id, e.x, e.y, t.x, t.y, 0, t); }
      },
    },
  }];
}

// ====================================================================================================
// Command + a weapon (rally + storm / snare / plague / bombard / marksman), rank 1
// ====================================================================================================

/** Live Links: standing arcs from the machine to the nearest machines in its Command's reach hurt and Charge
 *  what stands under them. */
function liveLinks(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'storm', flags: SYN_CHARGES, hooks: {
      step: (t, dt, ctx) => {
        if (!enemiesOut(ctx)) return;
        const v = t.ab[A_LINK_T] + dt;
        if (v < TICK - EPS) { t.ab[A_LINK_T] = v; return; }
        t.ab[A_LINK_T] = 0;
        const cmd = sibling(t, 'rally');
        if (!cmd) return;
        let n = machinesInReach(cmd, N.links, ctx);
        if (n === 0) { // alone: one arc to the nearest point of the lane
          const p = ctx.path.at(ctx.nearestLane(t.x, t.y), 0, PT);
          LINK.x[0] = p.x; LINK.y[0] = p.y; n = 1;
        }
        const mark = ctx.beginShot(t), dmg = plainArc(t) * N.damage_per_s * TICK;
        for (let i = 0; i < n; i++) {
          const m = ctx.line(t.x, t.y, LINK.x[i], LINK.y[i], N.half_width, QB);
          for (let k = 0; k < m; k++) {
            const e = QB[k];
            if (e.mark === mark) continue; // under several arcs: hurt by one
            e.mark = mark;
            ctx.hurt(e, dmg, t, F_AREA | F_NOHOOK | F_QUIET);
            if (e.alive) charge(e, N.charged, null, ctx);
          }
          ctx.fx.ability(d.id, t.x, t.y, LINK.x[i], LINK.y[i], N.half_width, t);
        }
      },
    },
  }];
}

/** Sprung Trap: a pulse of the Cryo that catches enough enemies calls a free shot from every weapon the Command
 *  boosts and one more pulse. */
function sprungTrap(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'snare', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (dot(ctx) || ctx.time < t.ab[C_TRAP_NEXT]) return;
        const P = perShot(t, ctx);
        P.n += e.boss ? N.boss_counts : 1; // (the per-shot list is used as a plain count here)
        if (P.n < N.enemies) return;
        const cmd = sibling(t, 'rally');
        if (!cmd) return;
        t.ab[C_TRAP_NEXT] = ctx.time + N.min_gap;
        volley(cmd, N.free_shots, t, ctx);
        queueFreeShot(t, ctx); // its own Cryo pulses again at once
        ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, t.s.range, cmd);
        ctx.towerSound(cmd, PROC);
      },
      picked: (t) => { t.ab[C_TRAP_NEXT] = 0; },
    },
  }];
}

/** Accelerant: hits of weapons the Command boosts set enemies Poisoned by its Chem Burning; its own pools smoulder. */
function accelerant(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  // the hit of a weapon that carries the pair mark (rally.ts borrowHit): Burning if this Chem's poison is on the enemy
  rallySynergy.hit = (X, e, taken, ctx) => {
    if (!e.alive || !(taken > 0) || !isPoisoned(e, ctx.time)) return;
    const src = e.poisonSrc;
    if (!src || !src.host || src.type !== 'plague') return;
    const cmd = sibling(src, 'rally');
    if (cmd && cmd.id === X.boostSrc) burn(e, taken * N.burn_share, X.s.dmg, X, ctx);
  };
  return [{
    id: d.id, on: 'rally', hooks: {
      // recompute: the weapons that carry its boost carry the pair mark
      aura: (R, ctx) => {
        const towers = ctx.towers;
        for (let i = 0; i < towers.length; i++) { const X = towers[i]; if (X.boostSrc === R.id && weapon(X)) X.borrow |= BORROW_PAIR; }
      },
    },
  }, {
    id: d.id, on: 'plague', hooks: {
      zoneTick: (t, z, hits, n, ctx) => {
        if (z.kind !== 'pool') return;
        const v = t.s.dmg * N.own_pool_burn;
        for (let k = 0; k < n; k++) { const e = hits[k]; if (e.alive) burn(e, v, t.s.dmg, t, ctx); }
      },
    },
  }];
}

/** Follow-Up: a kill by a weapon that carries the Command's boost, inside the Mortar's range, calls a shell onto the spot. */
function followUp(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'rally', hooks: {
      claim: (R, e, killer, ctx) => {
        const ab = R.ab, time = ctx.time;
        if (killer === R || time < ab[R_FU_NEXT]) return;
        const mortar = sibling(R, 'bombard');
        if (!mortar) return;
        if (killer === mortar && Math.abs(time - ab[R_FU_LAND]) < 1e-6) return; // a kill of the follow-up shell itself
        const dx = e.x - mortar.x, dy = e.y - mortar.y, d2 = dx * dx + dy * dy, mr = mortar.s.minRange ?? 0;
        if (d2 > mortar.s.range * mortar.s.range || d2 < mr * mr) return;
        const sh = ctx.lob(mortar, e.x, e.y, mortar.s.dmg * N.damage, mortar.s.radius, SHELL_FLIGHT);
        if (!sh) return;
        ab[R_FU_NEXT] = time + 1 / N.max_per_s;
        ab[R_FU_LAND] = sh.t0 + sh.dur;
        mortar.recoil = 1;
        ctx.fx.ability(d.id, mortar.x, mortar.y, e.x, e.y, mortar.s.radius, mortar);
      },
      picked: (R) => { R.ab[R_FU_NEXT] = 0; R.ab[R_FU_LAND] = -99; },
    },
  }];
}

/** Converge: with every lance shot each other machine in the Command's reach fires a thin beam through its target. */
function converge(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  /** One beam of the lance's own hits from (x0, y0) through (tx, ty); enemies the shot has hit are passed over. */
  const beam = (t: SimTower, x0: number, y0: number, tx: number, ty: number, ctx: AbilityCtx): void => {
    let ux = tx - x0, uy = ty - y0;
    const l = Math.hypot(ux, uy);
    if (!(l > 1e-6)) return;
    ux /= l; uy /= l;
    const x1 = x0 + ux * N.length, y1 = y0 + uy * N.length, mark = ctx.shotMark, dmg = t.s.dmg * N.damage;
    const n = ctx.line(x0, y0, x1, y1, t.s.width * N.width / 2, QB);
    for (let k = 0; k < n && ctx.canHit(); k++) {
      const e = QB[k];
      if (e.mark === mark || !e.alive) continue;
      e.mark = mark;
      ctx.hurt(e, dmg, t, F_CRIT | F_QUIET);
    }
    ctx.fx.ability(d.id, x0, y0, x1, y1, t.s.width * N.width, t);
  };
  return [{
    id: d.id, on: 'marksman', hooks: {
      // what the lance's own beam hits is marked for this shot (a tier-less lance does not mark its hits itself)
      hit: (_t, e, _taken, _crit, ctx) => { if (ctx.hitFlags & F_AREA) e.mark = ctx.shotMark; },
      shot: (t, _free, ctx) => {
        const cmd = sibling(t, 'rally'), e = t.aim;
        if (!cmd || !e) return;
        const n = machinesInReach(cmd, N.machines, ctx);
        if (n === 0) { t.ab[L_CV_AT] = ctx.time + LONE_DELAY; t.ab[L_CV_X] = e.x; t.ab[L_CV_Y] = e.y; return; } // alone: its own beam, later
        const tx = e.x, ty = e.y;
        for (let i = 0; i < n; i++) beam(t, LINK.x[i], LINK.y[i], tx, ty, ctx);
      },
      step: (t, _dt, ctx) => {
        if (!(t.ab[L_CV_AT] > 0) || ctx.time < t.ab[L_CV_AT]) return;
        t.ab[L_CV_AT] = 0;
        ctx.beginShot(t);
        beam(t, t.x, t.y, t.ab[L_CV_X], t.ab[L_CV_Y], ctx);
      },
      picked: (t) => { t.ab[L_CV_AT] = 0; },
      sold: (t) => { t.ab[L_CV_AT] = 0; },
    },
  }];
}

// ====================================================================================================
// The other weapon pairs, rank 1
// ====================================================================================================

/** Ice Rounds: every Nth shot of the gun Freezes what it hits directly and Slows everything round it. */
function iceRounds(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      // the shot in progress is the Nth while the counter stands one short (the shot hook counts it afterwards)
      hit: (t, e, _taken, _crit, ctx) => {
        if (t.ab[G_ICE_N] + 1 < N.every || dot(ctx)) return;
        const cryo = sibling(t, 'snare');
        const v = cryo ? cryo.s.slow : 0;
        if (e.alive) { if (e.boss) slow(e, v, N.slow_time, t, ctx); else freeze(e, ctx); }
        const n = ctx.query(e.x, e.y, N.chill_radius, true, QA);
        for (let k = 0; k < n; k++) { const o = QA[k]; if (o !== e) slow(o, v, N.slow_time, t, ctx); }
        ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, N.chill_radius, t);
      },
      shot: (t) => { const c = t.ab[G_ICE_N] + 1; t.ab[G_ICE_N] = c < N.every ? c : 0; },
      picked: (t) => { t.ab[G_ICE_N] = 0; },
    },
  }];
}

/** Dosed Rounds: every direct hit of the gun adds a dose of the Chem's poison, up to its full strength. */
function dosedRounds(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(e.hp > 0) || dot(ctx)) return;
        const chem = sibling(t, 'plague');
        if (!chem) return;
        const full = chem.s.dmg * N.max, had = isPoisoned(e, ctx.time) && e.poisonSrc === chem ? e.poison : 0;
        let v = had + chem.s.dmg * N.dose;
        if (v > full) v = full;
        const lg = chem.s.linger ?? POISON_LINGER;
        poison(e, v, lg > N.duration ? lg : N.duration, chem, ctx);
      },
    },
  }];
}

/** Slipstream: for a moment after each lance shot, every shot of the gun also sends a round down that beam. */
function slipstream(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      shot: (t, _free, ctx) => {
        const e = t.aim;
        if (!e) return;
        let ux = e.x - t.x, uy = e.y - t.y;
        const dist = Math.hypot(ux, uy);
        if (!(dist > 1e-6)) return;
        ux /= dist; uy /= dist;
        const L = t.hk.fire ? lanceBeamLength(t, ux, uy, dist) : t.s.range; // a tier-less lance: its range
        t.ab[L_SS_X] = t.x + ux * L; t.ab[L_SS_Y] = t.y + uy * L; t.ab[L_SS_UNTIL] = ctx.time + N.duration;
      },
      picked: (t) => { t.ab[L_SS_UNTIL] = 0; },
      sold: (t) => { t.ab[L_SS_UNTIL] = 0; },
    },
  }, {
    id: d.id, on: 'shooter', hooks: {
      shot: (t, _free, ctx) => {
        const lance = sibling(t, 'marksman');
        if (!lance || !(ctx.time < lance.ab[L_SS_UNTIL])) return;
        // one round down the beam: the gun's own hits (they can crit and carry its on-hit abilities), with the
        // beam's crowd falloff per lane crossing, inside the 48 hits of this shot
        const x1 = lance.ab[L_SS_X], y1 = lance.ab[L_SS_Y];
        const n = ctx.line(lance.x, lance.y, x1, y1, lance.s.width / 2, QB);
        const soft = lance.s.falloff ?? 8, dmg = t.s.dmg * N.damage;
        let i = 0, quiet = 0;
        while (i < n) {
          let j = i + 1;
          while (j < n && Math.abs(QB[j].d - QB[j - 1].d) <= BEAM_CROSSING) j++;
          const f = j - i <= soft ? 1 : Math.sqrt(soft / (j - i));
          for (let k = i; k < j && ctx.canHit(); k++) if (QB[k].alive) ctx.hurt(QB[k], dmg * f, t, F_CRIT | (quiet++ < 2 ? 0 : F_QUIET));
          i = j;
        }
        ctx.tracer(t, 8, x1, y1);
      },
    },
  }];
}

/** Thunder Shells: what a blast of the Mortar hits is Charged; a blast that is no bomblet throws arcs of the
 *  Arc's damage to the nearest enemies outside it, one for every jump the Arc has. */
function thunderShells(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', flags: SYN_CHARGES, hooks: {
      land: (t, sh, hits, n, ctx) => {
        for (let k = 0; k < n; k++) { const e = hits[k]; if (e.alive) charge(e, N.charged, null, ctx); }
        const role = sh.tag & SHELL.ROLE;
        const arc = sibling(t, 'storm');
        if (!arc || role === SHELL.BOMBLET || role === SHELL.MINI || role === SHELL.INERT) return;
        let arcs = arc.s.chain < N.max_arcs ? arc.s.chain : N.max_arcs;
        if (!(arcs > 0)) return;
        // the nearest enemies outside the blast, within the Arc's jump of its edge
        const x = sh.x1, y = sh.y1, mark = ctx.shotMark, dmg = plainArc(arc) * N.arc_damage;
        const m = ctx.query(x, y, sh.radius + (arc.s.jump ?? 1.6), false, QA);
        for (let k = 0; k < n; k++) hits[k].mark = mark; // in the blast
        for (; arcs > 0 && ctx.canHit(); arcs--) {
          let best: SimEnemy | null = null, bd = Infinity;
          for (let i = 0; i < m; i++) {
            const o = QA[i];
            if (o.mark === mark || !o.alive) continue;
            const dx = o.x - x, dy = o.y - y, d2 = dx * dx + dy * dy;
            if (d2 < bd) { bd = d2; best = o; }
          }
          if (!best) break;
          best.mark = mark;
          ctx.hurt(best, dmg, arc, F_NOHOOK | F_QUIET);
          if (best.alive) charge(best, N.charged, null, ctx);
          BOLT[0] = x; BOLT[1] = y; BOLT[2] = best.x; BOLT[3] = best.y;
          ctx.fx.bolt(BOLT, arc.def.color);
        }
      },
    },
  }];
}

/** Cold Bore: every lance shot Freezes the first enemy it hits and Slows the others by the Cryo's slow. */
function coldBore(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        const f = ctx.hitFlags;
        if (!e.alive || f & F_DOT) return;
        const cryo = sibling(t, 'snare');
        // the first beam hit of a shot (not a held Sweep's later beams, not a Kill Shot) freezes; a boss, an
        // enemy that cannot freeze and every other enemy is Slowed
        if (t.ab[L_CB_MARK] !== ctx.shotMark && f & F_AREA && !(f & F_QUIET)) {
          t.ab[L_CB_MARK] = ctx.shotMark;
          if (!e.boss && freeze(e, ctx)) { ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, e.r, t); return; }
        }
        if (cryo) slow(e, cryo.s.slow * N.slow_share, N.slow_time, t, ctx);
      },
      built: (t) => { t.ab[L_CB_MARK] = -1; },
    },
  }];
}

/** Venom Slug: every enemy the Lance hits is Poisoned with the Chem's poison. */
function venomSlug(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(e.hp > 0) || dot(ctx)) return;
        const chem = sibling(t, 'plague');
        if (chem) poison(e, chem.s.dmg * N.poison_share, N.duration, chem, ctx);
      },
    },
  }];
}

/** The first time this is asked of a pool (or after `gap` seconds): true, and the time is remembered. */
function zoneDue(S: SynState, z: SimZone, gap: number, time: number): boolean {
  let slot = -1;
  for (let k = 0; k < FLASHES; k++) if (S.flZ[k] === z && S.flBorn[k] === z.born) { slot = k; break; }
  if (slot >= 0 && time - S.flAt[slot] < gap - EPS) return false;
  if (slot < 0) { slot = S.flHead; S.flHead = (slot + 1) % FLASHES; S.flZ[slot] = z; S.flBorn[slot] = z.born; }
  S.flAt[slot] = time;
  return true;
}
const isBomblet = (sh: SimShell): boolean => { const r = sh.tag & SHELL.ROLE; return r === SHELL.BOMBLET || r === SHELL.MINI || r === SHELL.INERT; };

// ====================================================================================================
// Ranks 2 and 3 of the catalogue's pairs
// ====================================================================================================

/** Icebreaker (Cryo + Mortar): blasts hit Slowed enemies harder and Frozen ones harder still. */
function icebreaker(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      preHit: (_t, e, h, ctx) => {
        if (h.flags & F_DOT) return;
        if (ctx.time < e.frozenUntil) h.dmg *= N.frozen_mul; else if (ctx.time < e.slowUntil) h.dmg *= N.slowed_mul;
      },
    },
  }];
}

/** Icefall (Cryo + Mortar): Frozen enemies a blast (no bomblet) hits burst into shards that hurt what stands round them. */
function icefall(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      land: (t, sh, hits, n, ctx) => {
        if (isBomblet(sh)) return;
        const time = ctx.time, dmg = sh.dmg * N.burst_share;
        let bursts = 0;
        for (let k = 0; k < n && bursts < N.max_bursts && ctx.canHit(); k++) {
          const e = hits[k];
          if (!(time < e.frozenUntil)) continue; // Frozen when the blast hit it (it may have died of it)
          bursts++;
          const m = ctx.query(e.x, e.y, N.burst_radius, true, QA);
          for (let i = 0; i < m && ctx.canHit(); i++) { const o = QA[i]; if (o !== e && o.alive) ctx.hurt(o, dmg, t, F_NOHOOK | F_QUIET); }
          ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, N.burst_radius, t);
        }
      },
    },
  }];
}

/** Canister Shells (Gun + Mortar): every enemy a blast or a grenade hits also takes one hit of the gun. */
function canisterShells(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      land: (t, sh, hits, n, ctx) => {
        if (isBomblet(sh) && !(sh.tag & T_GRENADE)) return;
        const gun = sibling(t, 'shooter');
        if (!gun) return;
        // gun hits in every way (crit, its on-hit abilities) but no shot: no counter moves
        const dmg = gun.s.dmg * N.damage;
        let k = 0;
        for (let i = 0; i < n && k < N.max_hits && ctx.canHit(); i++) { const e = hits[i]; if (e.alive) { ctx.hurt(e, dmg, gun, F_CRIT | F_QUIET); k++; } }
        if (k > 0) ctx.fx.ability(d.id, sh.x1, sh.y1, sh.x1, sh.y1, sh.radius, gun);
      },
    },
  }];
}

/** Boil-Off (Arc + Chem): the first Arc strike on an enemy in a pool turns that pool into a wider, longer cloud. */
function boilOff(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'storm', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        const zones = ctx.zones;
        if (!zones || dot(ctx)) return;
        const chem = sibling(t, 'plague');
        if (!chem) return;
        const time = ctx.time;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z.src !== chem || z.kind !== 'pool' || time >= z.until) continue;
          const dx = z.x - e.x, dy = z.y - e.y, rr = z.r + e.r;
          if (dx * dx + dy * dy > rr * rr || !zoneDue(st(ctx), z, Infinity, time)) continue; // once per pool
          const r = z.r * N.radius_mul;
          if (r > z.r) z.r = r < N.max_radius ? r : z.r > N.max_radius ? z.r : N.max_radius;
          if (z.until < time + N.life) z.until = time + N.life;
          ctx.fx.ability(d.id, z.x, z.y, z.x, z.y, z.r, t);
        }
      },
    },
  }];
}

/** Storm Cells (Arc + Chem): on a timer every pool and cloud of the Chem strikes the toughest enemy inside it
 *  with a share of the Arc's plain damage; the strike jumps on to the nearest other enemy. */
function stormCells(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'storm', hooks: {
      step: (t, dt, ctx) => {
        const v = t.ab[A_CELL_T] + dt;
        if (v < 1 / N.per_s - EPS) { t.ab[A_CELL_T] = v; return; }
        t.ab[A_CELL_T] = 0;
        const zones = ctx.zones, chem = sibling(t, 'plague');
        if (!zones || !chem) return;
        const time = ctx.time, dmg = plainArc(t) * N.damage, jump = t.s.jump ?? 1.6;
        let left = N.max_per_s / N.per_s, begun = false;
        for (let i = 0; i < zones.length && left > 0; i++) {
          const z = zones[i];
          if (z.src !== chem || !(z.inside > 0) || !chemZone(z) || time >= z.until) continue;
          const n = ctx.query(z.x, z.y, z.r, true, QB);
          let top: SimEnemy | null = null;
          for (let k = 0; k < n; k++) { const e = QB[k]; if (!top || e.hp + e.shield > top.hp + top.shield) top = e; }
          if (!top) continue;
          if (!begun) { ctx.beginShot(t); begun = true; }
          if (!ctx.canHit()) break;
          left--;
          ctx.hurt(top, dmg, t, F_NOHOOK | F_QUIET);
          BOLT[0] = z.x; BOLT[1] = z.y - z.r; BOLT[2] = top.x; BOLT[3] = top.y;
          ctx.fx.bolt(BOLT, t.def.color);
          let cur = top;
          for (let j = 0; j < N.jumps && ctx.canHit(); j++) {
            const o = nearest(cur.x, cur.y, jump, cur, ctx);
            if (!o || o === top) break;
            ctx.hurt(o, dmg, t, F_NOHOOK | F_QUIET);
            drawArc(cur, o, t.def.color, ctx);
            cur = o;
          }
        }
      },
      picked: (t) => { t.ab[A_CELL_T] = 0; },
    },
  }];
}

/** Weigh Station (Salvage + Cryo): the first cold pulse that touches an enemy takes a toll of its kill gold. */
function weighStation(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'snare', hooks: {
      hit: (_t, e, _taken, _crit, ctx) => {
        if (e.weighed || dot(ctx)) return;
        e.weighed = 1; // once in its life, whichever machine takes it
        const share = e.boss ? N.boss_toll : N.toll;
        e.shakePaid += share; // it counts toward the x4 on its kill gold
        ctx.addGold(share * e.gold * ctx.mods.gold, e.x, e.y - e.r);
      },
    },
  }];
}

/** Liquidation (Salvage + Cryo): every Nth payout freezes and gilds everything in the cold field instead. */
function liquidation(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'treasury', flags: SYN_PAYOUT_WATCH, hooks: {
      payout: (t, amount) => {
        const cryo = sibling(t, 'snare');
        if (!cryo) return amount;
        const c = cryo.ab[C_LIQ_N] + 1;
        if (c < N.every_payouts) { cryo.ab[C_LIQ_N] = c; return amount; }
        cryo.ab[C_LIQ_N] = 0;
        if (cryo.ab[C_KEPT] > 0) cryo.ab[C_KEPT]--; // this payout's Frozen Asset becomes the Liquidation
        if (cryo.ab[C_LIQ_KEPT] < N.kept) cryo.ab[C_LIQ_KEPT]++;
        return amount;
      },
    },
  }, {
    id: d.id, on: 'snare', hooks: {
      step: (t, _dt, ctx) => {
        if (!(t.ab[C_LIQ_KEPT] > 0) || ctx.full) return;
        const n = ctx.inRange(t, QB);
        if (n === 0) return;
        t.ab[C_LIQ_KEPT]--;
        for (let i = 0; i < n; i++) {
          const e = QB[i];
          if (e.boss) slow(e, t.s.slow, N.freeze_time, t, ctx, 1); else freeze(e, ctx);
          gild(e, e.boss ? N.boss_gilded : N.gilded, N.duration, ctx);
        }
        ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, t.s.range, t);
        ctx.towerSound(t, PROC_BIG);
      },
      picked: (t) => { t.ab[C_LIQ_N] = 0; t.ab[C_LIQ_KEPT] = 0; },
      sold: (t) => { t.ab[C_LIQ_KEPT] = 0; },
    },
  }];
}

/** By the Heap (Salvage + Mortar): kills of the mortar close together are one heap; each further kill of it pays more. */
function byTheHeap(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      claim: (t, e, killer, ctx) => {
        if (killer !== t) return;
        const ab = t.ab;
        if (ctx.time - ab[M_HEAP_AT] > N.window) { ab[M_HEAP_AT] = ctx.time; ab[M_HEAP_N] = 0; } // the first kill of a new heap
        let v = ab[M_HEAP_N] * N.per_kill;
        if (v > N.max) v = N.max;
        if (e.boss) v *= N.boss_share;
        if (v > 0) gild(e, v, GILD_HOLD, ctx);
        ab[M_HEAP_N]++;
      },
      picked: (t) => { t.ab[M_HEAP_AT] = -99; t.ab[M_HEAP_N] = 0; },
    },
  }];
}

/** Slag Pour (Salvage + Mortar): a scrap shell leaves a slag pool where it lands: Burning and Gilded while they stand in it. */
function slagPour(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const slag = (z: SimZone, t: SimTower): boolean => z.src === t && z.kind === 'scar';
  return [{
    id: d.id, on: 'bombard', hooks: {
      land: (t, sh, _hits, _n, ctx) => {
        if (!(sh.tag & T_SCRAP)) return;
        sh.tag &= ~T_SCRAP; // one pool per scrap shell, where it lands first
        const zones = ctx.zones;
        if (zones) { // at most max_pools of its own: the oldest goes
          let n = 0, old: SimZone | null = null;
          for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (slag(z, t) && ctx.time < z.until) { n++; if (!old || z.born < old.born) old = z; } }
          if (n >= N.max_pools && old) ctx.removeZone(old);
        }
        const z = ctx.zone(t, 'scar');
        z.x = sh.x1; z.y = sh.y1; z.x1 = sh.x1; z.y1 = sh.y1; z.r = sh.radius; z.r0 = sh.radius;
        z.born = ctx.time; z.until = ctx.time + N.duration; z.dps = 0; z.base = 0; z.tick = 0; z.d = -1; z.follow = null; z.inside = 0; z.fam = 'bombard';
        ctx.fx.ability(d.id, z.x, z.y, z.x, z.y, z.r, t);
      },
      zoneTick: (t, z, hits, n, ctx) => {
        if (z.kind !== 'scar') return;
        const v = t.s.dmg * N.burn_share;
        for (let k = 0; k < n; k++) {
          const e = hits[k];
          if (!e.alive) continue;
          burn(e, v, t.s.dmg, t, ctx);
          gild(e, e.boss ? N.boss_gilded : N.gilded, TICK + N.linger, ctx);
        }
      },
      sold: (t, ctx) => { const zones = ctx.zones; if (zones) for (let i = 0; i < zones.length; i++) if (slag(zones[i], t)) ctx.removeZone(zones[i]); },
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
  'syn:treasury+rally:1': { keys: ['gilded', 'boost_share', 'max'], rule: '3382c38c', make: salvageOrders },
  'syn:treasury+rally:2': { keys: ['every', 'duration', 'exposed', 'gilded', 'extra_reach', 'payout_gap'], rule: '78b7e7c7', make: claimTag },
  'syn:treasury+rally:3': { keys: ['every', 'duration', 'rate_mul', 'gilded'], rule: 'dcdc4fab', make: windfall },
  'syn:rally+shooter:1': { keys: ['exposed', 'duration', 'boost_share'], rule: 'bdf95116', make: tracerRounds },
  'syn:rally+shooter:2': { keys: ['reach_from_gun'], rule: '15d50c8b', make: lineOfSight },
  'syn:rally+shooter:3': { keys: ['every', 'min_gap', 'exposed', 'duration', 'free_shots'], rule: 'da616c75', make: fireOrder },
  'syn:shooter+storm:1': { keys: ['charged', 'arc_share', 'max_per_s'], rule: 'cb21c0e9', make: liveRounds },
  'syn:shooter+storm:2': { keys: ['per_hit', 'per_secondary_hit', 'max'], rule: '2c3022ac', make: chargeFeed },
  'syn:shooter+storm:3': { keys: ['every', 'max_per_s'], rule: 'ac95870d', make: dynamoBarrel },
  'syn:storm+snare:1': { keys: ['charged', 'slow_share', 'slow_time'], rule: '56397666', make: rimeCharge },
  'syn:storm+snare:2': { keys: ['freeze_time'], rule: '63962993', make: coldSnap },
  'syn:storm+snare:3': { keys: ['max_hits'], rule: 'e271a63e', make: superconductor },
  'syn:snare+plague:1': { keys: ['slow_share', 'cloud_share'], rule: '06080613', make: slush },
  'syn:snare+plague:2': { keys: ['seconds', 'max_per_s'], rule: '5a08c13e', make: shockDose },
  'syn:snare+plague:3': { keys: ['every', 'freeze_time'], rule: 'c13707d5', make: blackIce },
  'syn:plague+bombard:1': { keys: ['poison_share', 'duration'], rule: '91b41046', make: dirtyShells },
  'syn:plague+bombard:2': { keys: ['seconds', 'burn_share', 'burn_time', 'pool_gap'], rule: '32b1c9ae', make: flashpoint },
  'syn:plague+bombard:3': { keys: ['radius', 'max_hp_share', 'poison_time', 'max_bursts'], rule: '79f86df4', make: toxicCascade },
  'syn:bombard+marksman:1': { keys: ['damage_bonus', 'duration', 'burst_damage'], rule: '4fa11a8b', make: rangingShot },
  'syn:bombard+marksman:2': { keys: ['range_from_lance'], rule: 'e790d822', make: fireMission },
  'syn:bombard+marksman:3': { keys: ['every', 'shells', 'damage', 'delay'], rule: '500a6f3b', make: lineBarrage },
  'syn:snare+bombard:2': { keys: ['slowed_mul', 'frozen_mul'], rule: '6e649694', make: icebreaker },
  'syn:snare+bombard:3': { keys: ['burst_share', 'burst_radius', 'max_bursts'], rule: 'f1bc0d19', make: icefall },
  'syn:shooter+bombard:2': { keys: ['damage', 'max_hits'], rule: '3b353cb5', make: canisterShells },
  'syn:storm+plague:2': { keys: ['radius_mul', 'life', 'max_radius'], rule: 'd39f4068', make: boilOff },
  'syn:storm+plague:3': { keys: ['per_s', 'damage', 'jumps', 'max_per_s'], rule: '07c5fa50', make: stormCells },
  'syn:treasury+snare:2': { keys: ['toll', 'boss_toll'], rule: 'c067a7f9', make: weighStation },
  'syn:treasury+snare:3': { keys: ['every_payouts', 'gilded', 'boss_gilded', 'duration', 'freeze_time', 'kept'], rule: 'b2b1b7a8', make: liquidation },
  'syn:treasury+bombard:2': { keys: ['window', 'per_kill', 'max', 'boss_share'], rule: '1eed16b0', make: byTheHeap },
  'syn:treasury+bombard:3': { keys: ['duration', 'burn_share', 'gilded', 'boss_gilded', 'linger', 'max_pools'], rule: '7e41eb7d', make: slagPour },
  'syn:snare+bombard:1': { keys: ['slow_share', 'slow_time', 'every', 'freeze_time'], rule: 'cbed7b4b', make: frostShells },
  'syn:shooter+bombard:1': { keys: ['every', 'damage', 'radius', 'max_per_s'], rule: '7b7779f2', make: grenadeBelt },
  'syn:storm+plague:1': { keys: ['pool_share', 'charged'], rule: '4e5a37e1', make: livePools },
  'syn:treasury+shooter:1': { keys: ['window', 'per_step', 'max_steps', 'boss_share'], rule: '133a014b', make: runningTally },
  'syn:treasury+storm:1': { keys: ['gilded', 'boss_gilded', 'duration', 'jump_mul', 'jump_cap'], rule: '7150b3ac', make: electroplate },
  'syn:treasury+snare:1': { keys: ['gilded', 'boss_gilded', 'freeze_time', 'kept', 'release_gap'], rule: '6fc15fe3', make: frozenAsset },
  'syn:treasury+plague:1': { keys: ['per_second', 'max_share', 'boss_max_share'], rule: '34d8c818', make: leaching },
  'syn:treasury+bombard:1': { keys: ['per_kill', 'max_bonus', 'kept', 'release_gap'], rule: '7d7997de', make: pressedScrap },
  'syn:treasury+marksman:1': { keys: ['health_above', 'gold_bonus'], rule: '249cdb79', make: cleanKill },
  'syn:rally+storm:1': { keys: ['links', 'half_width', 'damage_per_s', 'charged'], rule: 'e75bbb68', make: liveLinks },
  'syn:rally+snare:1': { keys: ['enemies', 'boss_counts', 'free_shots', 'min_gap'], rule: '74f0493c', make: sprungTrap },
  'syn:rally+plague:1': { keys: ['burn_share', 'burn_time', 'own_pool_burn'], rule: '334c25df', make: accelerant },
  'syn:rally+bombard:1': { keys: ['damage', 'max_per_s'], rule: 'ee31184c', make: followUp },
  'syn:rally+marksman:1': { keys: ['machines', 'damage', 'width', 'length'], rule: '63cda39a', make: converge },
  'syn:shooter+snare:1': { keys: ['every', 'chill_radius', 'slow_time', 'freeze_time'], rule: 'd0de0623', make: iceRounds },
  'syn:shooter+plague:1': { keys: ['dose', 'max', 'duration'], rule: '0e543015', make: dosedRounds },
  'syn:shooter+marksman:1': { keys: ['duration', 'damage'], rule: 'f43aca13', make: slipstream },
  'syn:storm+bombard:1': { keys: ['arc_damage', 'max_arcs', 'charged'], rule: '9466c1c3', make: thunderShells },
  'syn:snare+marksman:1': { keys: ['slow_share', 'slow_time', 'freeze_time'], rule: '404da89d', make: coldBore },
  'syn:plague+marksman:1': { keys: ['poison_share', 'duration'], rule: 'cdaf8d83', make: venomSlug },
  'syn:storm+marksman:1': { keys: ['arc_damage', 'max_arcs', 'charged'], rule: 'b59a40f4', make: liveRail },
};
import { WEAPON_SPECS } from './synergies.weapons'; Object.assign(SPECS, WEAPON_SPECS); // the weapon pairs' other ranks (their own file)
import { SPECS_SUPPORT } from './synergies.support'; Object.assign(SPECS, SPECS_SUPPORT); // ranks 2 and 3 of the Salvage and Command pairs (their own file)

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
export const SYNERGY_GOLD_REACH = { mul: CHARGE_JUMP_MUL, cap: CHARGE_JUMP_CAP }; // Electroplate's reach is Charged's

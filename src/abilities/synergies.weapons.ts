// Combination nodes of the weapon pairs that src/abilities/synergies.ts does not hold: ranks 2 and 3 of
// Gun + Cryo, Gun + Chem, Gun + Lance, Arc + Mortar, Arc + Lance, Cryo + Lance and Chem + Lance, and rank 3 of
// Gun + Mortar. Owner: the weapon-pairs synergy agent.
//
// Built exactly like the nodes of synergies.ts and registered through it (WEAPON_SPECS is merged into its
// catalogue, so synergyCoverage() counts these nodes and their rule fingerprints): one spec per node id, every
// number read from the node's data when a hook runs, hooks merged into the module the impl names for machines
// that own the node, a refund ends the effect at once. The ability rules bind as there: no allocation per call
// (module-level scratch; per-game state once in famState), damage only through ctx.hurt, statuses only through
// statuses.ts, secondary damage with F_NOHOOK behind ctx.canHit(), counters and timers in `ab` slots.
//
// A machine runs two masteries, so the nodes on one module all belong to ONE pair: slots are chosen per pair,
// clear of the family's own (the Mortar's reach to 19) and of the pair's rank 1 in synergies.ts. Two nodes
// continue a rank 1 of that file through its slots (named below with their node): Glass Targets and Mad Minute
// make the next shot the Nth of Ice Rounds' and of Grenade Belt's counter.
//
// What the framework gained for them (additive; a module without such a node pays one flag or null check):
//   api.ts       SYN_ARC_FAR, SYN_LANCE_BEND; SimZone.extra (a pool outside the board's pool cap).
//   game.ts      landPool passes over `extra` pools (it neither counts, tops up nor recycles them).
//   storm.ts     stormFar.target: the shot may start on an enemy the synergy names (Far Strike).
//   marksman.ts  lanceBend.turn (the centre line's last hit, before the prongs), lanceExtend() (one more segment
//                of the shot with everything a lance segment does), lanceSweeping() (a held Sweep).
//   plague.ts    plagueInfect() / plagueRelease(): a carrier without the Patient Zero tier (Outbreak Shot).
import { COLS, FREEZE_IMMUNE, FREEZE_TIME, ROWS, SPLASH_SOFTCAP } from '../config';
import type { TowerId } from '../types';
import type { SoundName } from '../audio';
import { fireSound, procSound } from '../audio-map';
import { AGE_IDS } from '../data/ages';
import { TIERS } from '../data/abilities';
import type { SynergyDef } from '../mastery/contract';
import { SYNERGIES } from '../mastery/data/synergies';
import {
  F_AREA, F_DOT, F_NOHOOK, F_QUIET, SYN_ARC_FAR, SYN_FIRE, SYN_LANCE_BEND, sibling,
  type AbilityCtx, type SimEnemy, type SimShell, type SimTower, type SimZone, type SynergyImpl,
} from './api';
import { SHELL } from './bombard';
import { SCARS_BOARD, lanceBeamLength, lanceBend, lanceExtend, lanceSweeping } from './marksman';
import { plagueInfect, plagueRelease } from './plague';
import { freeze, isPoisoned, slow } from './statuses';
import { stormFar } from './storm';

// ---------------------------------------------------------------------------------------------------- slots
// t.ab slots of the module the impl is `on` (0 at build), per pair.
const ICE_N = 15;        // Gun + Cryo, synergies.ts: Ice Rounds' shot counter (the shot in progress is an ice round at every - 1)
const G_GT_LOAD = 16;    // Glass Targets: shot mark + 1 of the kill that loaded an ice round (0 = none loaded)
const G_GT_NEXT = 17;    // Glass Targets: earliest time of the next load
const G_CF_TOK = 18;     // Creeping Frost: tokens
const G_CF_AT = 19;      // Creeping Frost: time of the last refill
const G_SP_NEXT = 16;    // Spill: earliest time of the next spill
const G_FF_T = 17;       // Feeding Frenzy: time since the last count
const G_FF_BONUS = 18;   // Feeding Frenzy: its bonus as counted last (0..max)
const G_FF_OUT = 19;     // Feeding Frenzy: the dynRate it wrote last
const G_FF_BASE = 20;    // Feeding Frenzy: the dynRate the gun's own tiers wrote last (Wind-Up), which it multiplies
const GB_N = 11;         // Gun + Mortar, synergies.ts: Grenade Belt's shot counter
const GB_NEXT = 12;      // Gun + Mortar, synergies.ts: earliest time of its next grenade
const G_MM_T = 16;       // Mad Minute: timer, s
const G_MM_UNTIL = 17;   // Mad Minute: game time the running one ends (0 = none)
const G_HR_TOK = 16;     // Hot Reload: tokens
const G_HR_AT = 17;      // Hot Reload: time of the last refill
const L_BF_N = 16;       // Belt-Fed Lance: lance shots counted
const L_BF_LEFT = 17;    // Belt-Fed Lance: burst shots still to fire
const L_BF_NEXT = 18;    // Belt-Fed Lance: time of the next burst shot
const L_BF_GAP = 19;     // Belt-Fed Lance: time between two burst shots
const L_BF_UNTIL = 20;   // Belt-Fed Lance: game time the burst ends
const L_BF_HELD = 21;    // Belt-Fed Lance: the lance's dynDmg to put back when the fan of a burst shot is swept out (0 = none held)
const A_AC_NEXT = 16;    // Afterclap: earliest time of the next shell
const M_SEED_N = 20;     // Storm Seed: mortar shots counted
const L_FG_N = 17;       // Frost Gate: lance shots counted
const L_FG_ARM = 18;     // Frost Gate: shot mark + 1 of a gate whose line was not laid yet
const L_VR_MARK = 16;    // Vial Round: shot mark of the last shot that broke its vial
const L_OB_N = 17;       // Outbreak Shot: lance shots counted

// ---------------------------------------------------------------------------------------------------- engine constants
// (not balance: the numbers of every node are in its data)
const TICK = 0.25;            // zones tick 4 times a second (the core's zoneStep)
const EPS = 1e-9;
const BUCKET = 0.2;           // a token bucket holds this many seconds of its rate (at least one token)
const RATE_CAP = 2;           // the usual cap on boosted fire rate: +200% (rally.ts)
const BURST_SLACK = 0.05;     // Belt-Fed Lance: the last burst shot is due at the end of the burst: it may be this late
const STEP_SLACK = 1e-6;      // a time limit that whole steps should meet exactly is set this much early
const GATE = 1;               // a frost line's zone.base: it is a frost gate
const T_SEED = SHELL.SYN_A;   // shell tag: it plants a storm where it lands (Storm Seed; Frost Shells' bit is another pair's)
const FAR_MAX = 8;            // Far Strike: most enemies of one lance shot kept
const RUNS = 8;               // Frost Line: most lane crossings of one beam
const PROC: SoundName = procSound(false), PROC_BIG: SoundName = procSound(true);
const MORTAR_SND: readonly SoundName[] = AGE_IDS.map((a) => fireSound('bombard', a));
const HEAVY_PAYLOAD = TIERS['bombard.heavy.1'], HEAVY_SLUG = TIERS['marksman.executioner.1'], DELUGE = TIERS['plague.flood.1'];
const CLAP = TIERS['storm.thunder.1'], WELD = TIERS['storm.static.1'];

// ---------------------------------------------------------------------------------------------------- scratch
const QB: SimEnemy[] = [];                                  // queries of step, shot and kill hooks
const QA: SimEnemy[] = [];                                  // queries made inside a hit hook or a zone tick
const BOLT: number[] = [0, 0, 0, 0];                        // one arc for fx.bolt
const RUN0 = new Float64Array(RUNS), RUN1 = new Float64Array(RUNS); // lane runs along a beam: start and end
const BORN = new Float64Array(8);                           // Frost Line: the birth times of a machine's lines
/** Belt-Fed Lance: the lance whose burst shot is being fired. */
let beltShot: SimTower | null = null;
/** Crooked Lance on a lance without tiers (the core fires it): the last enemy the shot in progress hit. */
const CROOK = { t: null as SimTower | null, mark: -1, last: null as SimEnemy | null };
/** Outbreak Shot: carriers made by the shot in progress. */
const OUTBREAK = { t: null as SimTower | null, mark: -1, n: 0 };
/** Frost Gate (set while it is built): turns the frost line this shot of `lance` laid into the gate; false if no
 *  line of this step lies there yet. */
let gateNow: ((cryo: SimTower, lance: SimTower, ctx: AbilityCtx) => boolean) | null = null;

// ---------------------------------------------------------------------------------------------------- per-game state
/** Far Strike: the first enemies of a lance's last shot. */
interface FarList { e: (SimEnemy | null)[]; n: number; until: number; mark: number }
interface WeaponState { far: Map<SimTower, FarList> }
const KEY = 'synergy.weapons' as unknown as TowerId; // one more key beside the eight families' own states
const st = (ctx: AbilityCtx): WeaponState => ctx.famState(KEY, () => ({ far: new Map<SimTower, FarList>() }));

// ---------------------------------------------------------------------------------------------------- helpers
const dot = (ctx: AbilityCtx): boolean => (ctx.hitFlags & F_DOT) !== 0;
const enemiesOut = (ctx: AbilityCtx): boolean => ctx.waveActive || ctx.enemies.length > 0;
/** The numbers of rank `rank` of d's pair (a node that continues a lower rank reads them), or null. */
function below(d: SynergyDef, rank: number): Readonly<Record<string, number>> | null {
  for (const o of SYNERGIES) if (o.a === d.a && o.b === d.b && o.rank === rank) return o.numbers;
  return null;
}
/** What t's stat is divided by to take a tier's multiplier `key` out of it (1 if t does not own the tier): the
 *  catalogue's rule that a shell, strike or shot fired on the partner's clock deals the weapon's NORMAL damage. */
function without(t: SimTower, T: { path: number; tier: number; numbers: unknown }, key: string): number {
  if (t.paths[T.path] < T.tier) return 1;
  const v = (T.numbers as Record<string, unknown>)[key];
  return typeof v === 'number' && v > 0 ? v : 1;
}
/** The Arc's plain strike: its damage without Thunderclap's and Arc Welder's damage multipliers. */
const plainArc = (arc: SimTower): number => arc.s.dmg / (without(arc, CLAP, 'damage_mul') * without(arc, WELD, 'damage_mul'));
/** A shell of the Mortar at its normal damage: without Heavy Payload's multiplier (its bigger blast stays). */
const plainShell = (mortar: SimTower): number => mortar.s.dmg / without(mortar, HEAVY_PAYLOAD, 'damage_mul');
/** A node's fire-rate multiplier held inside the usual cap on boosted fire rate: with the boost t carries the
 *  product is at most +200% (or what the boost alone gives). */
function capRate(t: SimTower, mul: number): number {
  const got = (1 + t.br) * (t.dynRateIn ?? 1);
  const room = (got > 1 + RATE_CAP ? got : 1 + RATE_CAP) / got;
  return mul < room ? mul : room;
}
/** Refills the token bucket kept in slots iTok / iAt of ab (`rate` tokens a second, BUCKET seconds of them, one
 *  at least) and returns the tokens it holds; the caller takes one with ab[iTok] -= 1. */
function refill(ab: Float64Array, iTok: number, iAt: number, rate: number, time: number): number {
  const cap = rate * BUCKET > 1 ? rate * BUCKET : 1;
  let v = ab[iTok] + (time - ab[iAt]) * rate;
  if (!(v < cap)) v = cap;
  ab[iTok] = v; ab[iAt] = time;
  return v;
}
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
function bolt(x0: number, y0: number, x1: number, y1: number, color: string, ctx: AbilityCtx): void {
  BOLT[0] = x0; BOLT[1] = y0; BOLT[2] = x1; BOLT[3] = y1;
  ctx.fx.bolt(BOLT, color);
}
/** The lane runs a beam from (x0, y0) along (ux, uy) crosses within len, into RUN0 / RUN1 (distances along it);
 *  returns their count (the sampling of the Lance's Afterglow scars, marksman.ts laneRuns). */
function laneRuns(x0: number, y0: number, ux: number, uy: number, len: number, ctx: AbilityCtx): number {
  const blocked = ctx.path.blocked, step = 0.25;
  let nr = 0, inRun = false;
  for (let s = step / 2; s < len; s += step) {
    const c = Math.floor(x0 + ux * s), r = Math.floor(y0 + uy * s);
    if (c >= 0 && c < COLS && r >= 0 && r < ROWS && blocked[r * COLS + c] === 1) {
      if (!inRun) { if (nr >= RUNS) break; RUN0[nr] = s - step / 2; inRun = true; nr++; }
      RUN1[nr - 1] = s + step / 2 < len ? s + step / 2 : len;
    } else inRun = false;
  }
  return nr;
}
/** The first beam hit of a shot of the lance (not a held Sweep's later beams, not a Kill Shot), once per shot:
 *  the shot mark is kept in slot `slot` of the lance. */
function firstOfShot(t: SimTower, slot: number, ctx: AbilityCtx): boolean {
  const f = ctx.hitFlags;
  if (t.ab[slot] === ctx.shotMark || !(f & F_AREA) || f & (F_QUIET | F_DOT)) return false;
  t.ab[slot] = ctx.shotMark;
  return true;
}

// ====================================================================================================
// Gun + Cryo (shooter + snare)
// ====================================================================================================

/** Glass Targets: the gun's direct hits deal more to Frozen and to Slowed enemies; a Frozen enemy it kills makes
 *  its next shot an ice round (Ice Rounds' counter decides which shot is one). */
function glassTargets(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, ICE = below(d, 1);
  if (!ICE || !(ICE.every >= 1)) return [];
  return [{
    id: d.id, on: 'shooter', hooks: {
      preHit: (t, e, h, ctx) => {
        if (h.flags & F_DOT) return;
        const ab = t.ab, time = ctx.time;
        // a loaded ice round: the first hit of the NEXT shot (another shot mark than the kill's) makes that shot
        // the counter's Nth, whatever it stood at
        if (ab[G_GT_LOAD] > 0 && ab[G_GT_LOAD] !== ctx.shotMark + 1) {
          ab[G_GT_LOAD] = 0;
          if (ab[ICE_N] < ICE.every - 1) ab[ICE_N] = ICE.every - 1;
        }
        if (time < e.frozenUntil) h.dmg *= N.frozen_mul; else if (time < e.slowUntil) h.dmg *= N.slowed_mul;
      },
      kill: (t, e, ctx) => {
        const ab = t.ab, time = ctx.time;
        if (!(time < e.frozenUntil) || time < ab[G_GT_NEXT]) return;
        ab[G_GT_NEXT] = time + N.reload_gap;
        ab[G_GT_LOAD] = ctx.shotMark + 1;
        ctx.fx.ability(d.id, e.x, e.y, t.x, t.y, 0, t);
      },
      picked: (t) => { t.ab[G_GT_LOAD] = 0; t.ab[G_GT_NEXT] = 0; },
    },
  }];
}

/** Creeping Frost: a direct hit of the gun on a Frozen enemy freezes the nearest enemy that can be frozen. */
function creepingFrost(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        const time = ctx.time;
        // Frozen before this hit: a freeze that began in this step (an ice round's own) is not passed on yet
        if (!(time < e.frozenUntil) || Math.abs(e.frozenUntil - time - FREEZE_TIME) < EPS || ctx.full || dot(ctx)) return;
        const ab = t.ab;
        if (refill(ab, G_CF_TOK, G_CF_AT, N.max_per_s, time) < 1) return;
        // the nearest enemy that passes the freeze gate (no boss, not Frozen, not immune after a thaw)
        const n = ctx.query(e.x, e.y, N.reach, false, QA);
        let best: SimEnemy | null = null, bd = Infinity;
        for (let i = 0; i < n; i++) {
          const o = QA[i];
          if (o === e || o.boss || (o.frozenUntil > 0 && time < o.frozenUntil + FREEZE_IMMUNE)) continue;
          const dx = o.x - e.x, dy = o.y - e.y, d2 = dx * dx + dy * dy;
          if (d2 < bd) { bd = d2; best = o; }
        }
        if (!best || !freeze(best, ctx)) return;
        ab[G_CF_TOK] -= 1;
        ctx.fx.ability(d.id, e.x, e.y, best.x, best.y, best.r, t);
      },
      picked: (t) => { t.ab[G_CF_TOK] = 1; t.ab[G_CF_AT] = 0; }, // (a token to start with)
    },
  }];
}

// ====================================================================================================
// Gun + Chem (shooter + plague)
// ====================================================================================================

/** Spill: a Poisoned enemy the gun kills leaves a small pool of the Chem where it died, outside the pool cap. */
function spill(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      // (a kill may neither hurt nor query: it only lays the pool)
      kill: (t, e, ctx) => {
        const time = ctx.time, ab = t.ab;
        if (time < ab[G_SP_NEXT] || !isPoisoned(e, time)) return;
        const chem = sibling(t, 'plague'), zones = ctx.zones;
        if (!chem || !zones) return;
        ab[G_SP_NEXT] = time + 1 / N.max_per_s;
        // at most max_pools of its own: the oldest becomes the new one
        let n = 0, old: SimZone | null = null;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (!z.extra || z.src !== chem || z.kind !== 'pool' || time >= z.until) continue;
          n++;
          if (!old || z.born < old.born) old = z;
        }
        let z: SimZone;
        if (n >= N.max_pools && old) z = old;
        else { z = ctx.zone(chem, 'cloud'); z.kind = 'pool'; z.extra = true; }
        // the Chem's pool without Deluge's size, full poison, every pool ability of the Chem (it is a pool)
        const r = chem.s.radius / without(chem, DELUGE, 'radius_mul') * N.radius;
        z.x = e.x; z.y = e.y; z.x1 = e.x; z.y1 = e.y; z.r = r; z.r0 = r; z.born = time; z.until = time + N.life;
        z.src = chem; z.dps = chem.s.dmg; z.base = chem.s.dmg; z.tick = 0; z.d = -1; z.follow = null; z.inside = 0; z.fam = 'plague';
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, r, chem);
      },
      picked: (t) => { t.ab[G_SP_NEXT] = 0; },
    },
  }];
}

/** Feeding Frenzy: the gun fires faster for every Poisoned enemy in its range, counted 4 times a second. */
function feedingFrenzy(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      step: (t, dt, ctx) => {
        const ab = t.ab;
        const v = ab[G_FF_T] + dt;
        if (v < TICK - EPS) ab[G_FF_T] = v;
        else {
          ab[G_FF_T] = 0;
          let c = 0;
          if (ctx.enemies.length > 0) {
            const n = ctx.inRange(t, QB), time = ctx.time;
            for (let i = 0; i < n; i++) { const e = QB[i]; if (isPoisoned(e, time)) c += e.boss ? N.boss_counts : 1; }
          }
          let b = c * N.per_enemy;
          if (b > N.max) b = N.max;
          if (b !== ab[G_FF_BONUS]) { ab[G_FF_BONUS] = b; ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, b, t); }
        }
        // the bonus multiplies what the gun's own tiers last wrote to its dynamic fire rate (Wind-Up): a value
        // that is not the one written here last is theirs
        if (t.dynRate !== ab[G_FF_OUT]) ab[G_FF_BASE] = t.dynRate;
        const want = ab[G_FF_BASE] * capRate(t, 1 + ab[G_FF_BONUS]);
        if (t.dynRate !== want) t.dynRate = want;
        ab[G_FF_OUT] = want;
      },
      picked: (t) => { const ab = t.ab; ab[G_FF_T] = 0; ab[G_FF_BONUS] = 0; ab[G_FF_OUT] = 0; ab[G_FF_BASE] = 0; },
      sold: (t) => {
        const ab = t.ab;
        if (ab[G_FF_BASE] > 0 && t.dynRate === ab[G_FF_OUT]) t.dynRate = ab[G_FF_BASE]; // its part comes out
        ab[G_FF_BONUS] = 0; ab[G_FF_OUT] = 0; ab[G_FF_BASE] = 0;
      },
    },
  }];
}

// ====================================================================================================
// Gun + Mortar (shooter + bombard)
// ====================================================================================================

/** Mad Minute: on a timer, for a few seconds, every shot of the gun is a grenade of its Grenade Belt (at the
 *  Mad Minute's own limit a second) and the Mortar fires faster. */
function madMinute(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers, BELT = below(d, 1);
  if (!BELT || !(BELT.every >= 1) || !(BELT.max_per_s > 0)) return [];
  /** While it runs: the belt's next shot is its Nth, and its gap between two grenades is the Mad Minute's. */
  const prime = (ab: Float64Array, time: number): void => {
    if (ab[GB_N] < BELT.every - 1) ab[GB_N] = BELT.every - 1;
    // (the belt set its next grenade `gap` after the last one; a step's width of slack, so that 1/60 s steps
    // add up to the faster gap exactly)
    const gap = 1 / BELT.max_per_s, fast = 1 / N.max_per_s;
    if (fast < gap && ab[GB_NEXT] > time + fast) ab[GB_NEXT] += fast - gap - STEP_SLACK;
  };
  return [{
    id: d.id, on: 'shooter', hooks: {
      step: (t, dt, ctx) => {
        const ab = t.ab, time = ctx.time;
        if (ab[G_MM_UNTIL] > 0) {
          if (time >= ab[G_MM_UNTIL]) { ab[G_MM_UNTIL] = 0; ab[GB_N] = 0; } // over: the belt counts its shots again
          else prime(ab, time);
        }
        if (!enemiesOut(ctx)) return;
        const v = ab[G_MM_T] + dt;
        if (v < N.every - EPS) { ab[G_MM_T] = v; return; }
        ab[G_MM_T] = 0;
        ab[G_MM_UNTIL] = time + N.duration;
        prime(ab, time);
        ctx.fx.ability(d.id, t.x, t.y, t.x, t.y, N.duration, t);
        ctx.towerSound(t, PROC_BIG);
      },
      // (several shots in one step: each is a grenade while the limit allows)
      shot: (t, _free, ctx) => { if (ctx.time < t.ab[G_MM_UNTIL]) prime(t.ab, ctx.time); },
      picked: (t) => { t.ab[G_MM_T] = 0; t.ab[G_MM_UNTIL] = 0; },
      sold: (t) => { t.ab[G_MM_UNTIL] = 0; },
    },
  }, {
    id: d.id, on: 'bombard', hooks: {
      // the Mortar's own dynamic fire rate (no tier of its family writes it); the reload in progress is sped up
      // and slowed down with it, so the seconds of a Mad Minute count rate_mul times
      step: (t, _dt, ctx) => {
        const gun = sibling(t, 'shooter');
        const want = gun && ctx.time < gun.ab[G_MM_UNTIL] ? capRate(t, N.rate_mul) : 1;
        const was = t.dynRate;
        if (was === want) return;
        if (t.cd > 0 && want > 0 && was > 0) t.cd *= was / want;
        t.dynRate = want;
      },
      sold: (t) => { if (t.dynRate !== 1 && t.dynRate > 0) { if (t.cd > 0) t.cd *= t.dynRate; t.dynRate = 1; } },
    },
  }];
}

// ====================================================================================================
// Gun + Lance (shooter + marksman)
// ====================================================================================================

/** Hot Reload: a critical hit of the gun takes time off the lance's reload, a few crits a second at most. */
function hotReload(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'shooter', hooks: {
      hit: (t, e, _taken, crit, ctx) => {
        if (!crit || dot(ctx)) return;
        const lance = sibling(t, 'marksman');
        if (!lance || !(lance.cd > 0)) return;
        const ab = t.ab;
        if (refill(ab, G_HR_TOK, G_HR_AT, N.max_per_s, ctx.time) < 1) return;
        ab[G_HR_TOK] -= 1;
        const cd = lance.cd - N.per_crit;
        lance.cd = cd > 0 ? cd : 0;
        ctx.fx.ability(d.id, e.x, e.y, lance.x, lance.y, N.per_crit, lance);
      },
      picked: (t) => { t.ab[G_HR_TOK] = 1; t.ab[G_HR_AT] = 0; }, // (a token to start with)
    },
  }];
}

/** Belt-Fed Lance: after every Nth lance shot the lance fires on for a moment at the gun's fire rate, each of
 *  these shots a free shot of its own along a freshly aimed line at a share of its normal damage. */
function beltFedLance(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      shot: (t, _free, ctx) => {
        if (beltShot === t) return; // burst shots do not count toward the next burst
        const ab = t.ab;
        const c = ab[L_BF_N] + 1;
        if (c < N.every) { ab[L_BF_N] = c; return; }
        ab[L_BF_N] = 0;
        const gun = sibling(t, 'shooter');
        if (!gun) return;
        // `duration` seconds of shots at the gun's fire rate as it stands, max_shots at most, evenly spaced
        let n = Math.floor(gun.s.rate * gun.dynRate * (gun.dynRateIn ?? 1) * N.duration + EPS);
        if (n > N.max_shots) n = N.max_shots;
        if (!(n >= 1)) return;
        ab[L_BF_LEFT] = n; ab[L_BF_GAP] = N.duration / n;
        ab[L_BF_NEXT] = ctx.time + ab[L_BF_GAP]; ab[L_BF_UNTIL] = ctx.time + N.duration + BURST_SLACK;
        const e = t.aim;
        ctx.fx.ability(d.id, t.x, t.y, e ? e.x : t.x, e ? e.y : t.y, n, t);
        ctx.towerSound(t, PROC_BIG);
      },
      step: (t, _dt, ctx) => {
        const ab = t.ab;
        if (ab[L_BF_HELD] > 0) {
          // a burst shot with Sweep: the later beams of its fan are that shot's too; the lance fires nothing else
          // until the fan is swept out
          if (lanceSweeping(t)) return;
          t.dynDmg = ab[L_BF_HELD]; ab[L_BF_HELD] = 0;
        }
        if (!(ab[L_BF_LEFT] > 0)) return;
        const time = ctx.time;
        if (time < ab[L_BF_NEXT] - EPS) return;
        if (time > ab[L_BF_UNTIL]) { ab[L_BF_LEFT] = 0; return; } // the burst is over
        // (nothing to shoot at, or its last shot is still being swept: it tries again next step, without taking
        // one of the board's free shots)
        if (lanceSweeping(t) || ctx.targets(t, 1, QB) === 0) return;
        // one burst shot: the lance's own shot with all its abilities, at `damage` of its NORMAL damage (Heavy
        // Slug's multiplier comes out); only this shot is scaled
        const was = t.dynDmg;
        t.dynDmg = was * N.damage / without(t, HEAVY_SLUG, 'damage_mul');
        beltShot = t;
        const ok = ctx.freeShot(t);
        beltShot = null;
        if (ok && was > 0 && lanceSweeping(t)) ab[L_BF_HELD] = was; else t.dynDmg = was;
        if (!ok) return; // the board's free shots of this step are spent: it tries again next step
        ab[L_BF_LEFT]--;
        ab[L_BF_NEXT] += ab[L_BF_GAP];
      },
      picked: (t) => { t.ab[L_BF_N] = 0; t.ab[L_BF_LEFT] = 0; t.ab[L_BF_HELD] = 0; },
      sold: (t) => { const ab = t.ab; ab[L_BF_LEFT] = 0; if (ab[L_BF_HELD] > 0) { t.dynDmg = ab[L_BF_HELD]; ab[L_BF_HELD] = 0; } },
    },
  }];
}

// ====================================================================================================
// Arc + Mortar (storm + bombard)
// ====================================================================================================

/** Afterclap: a moment after a shot of the Arc a shell of the Mortar lands on the enemy it struck first. */
function afterclap(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'storm', hooks: {
      shot: (t, _free, ctx) => {
        const ab = t.ab, time = ctx.time;
        if (time < ab[A_AC_NEXT]) return;
        const e = t.aim, mortar = sibling(t, 'bombard');
        if (!e || !mortar) return;
        // a blast with the Mortar's on-hit abilities that is no bomblet (Thunder Shells arcs leap from it) and
        // has no follow-up of its own: the role of an Aftershock. It homes on the enemy, or lands where it stood
        const sh = ctx.lob(mortar, e.x, e.y, plainShell(mortar) * N.damage, mortar.s.radius, N.delay);
        if (!sh) return;
        sh.gen = 1; sh.tag = SHELL.AFTER; sh.sub = 0; sh.aim = e;
        ab[A_AC_NEXT] = time + N.min_gap;
        mortar.recoil = 1;
        ctx.fx.towerEvent(mortar, 'fire');
        ctx.fx.ability(d.id, mortar.x, mortar.y, e.x, e.y, mortar.s.radius, mortar);
        ctx.towerSound(mortar, MORTAR_SND[mortar.age]);
      },
      picked: (t) => { t.ab[A_AC_NEXT] = 0; },
    },
  }];
}

/** Storm Seed: every Nth shot of the Mortar one shell plants a storm where it lands: a zone of the Arc that
 *  strikes the nearest enemy inside it with a share of the Arc's plain damage; each strike jumps once. */
function stormSeed(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'bombard', hooks: {
      shot: (t, _free, ctx) => {
        const c = t.ab[M_SEED_N] + 1;
        if (c < N.every) { t.ab[M_SEED_N] = c; return; }
        t.ab[M_SEED_N] = 0;
        // the first shell this shot launched carries the seed (the shells of a shot are the newest of the list)
        const shells = ctx.shells;
        if (!shells) return;
        let seed: SimShell | null = null;
        for (let i = shells.length - 1; i >= 0 && shells[i].t0 === ctx.time; i--) {
          const sh = shells[i];
          if (sh.src === t && sh.gen === 0 && (sh.tag & SHELL.ROLE) === SHELL.ROOT) seed = sh;
        }
        if (seed) seed.tag |= T_SEED;
      },
      land: (t, sh, _hits, _n, ctx) => {
        if (!(sh.tag & T_SEED)) return;
        sh.tag &= ~T_SEED; // one storm per seed shell, where it lands first
        const arc = sibling(t, 'storm'), zones = ctx.zones;
        if (!arc || !zones) return;
        const time = ctx.time;
        // (a Skip Shot shell is already on its hop when this runs: it landed where the hop starts)
        const hop = sh.t0 === time && sh.dur > 0, x = hop ? sh.x0 : sh.x1, y = hop ? sh.y0 : sh.y1;
        // at most max_storms at a time: the oldest moves here
        let n = 0, old: SimZone | null = null;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z.src !== arc || z.kind !== 'strike' || time >= z.until) continue;
          n++;
          if (!old || z.born < old.born) old = z;
        }
        const z = n >= N.max_storms && old ? old : ctx.zone(arc, 'strike');
        z.x = x; z.y = y; z.x1 = x; z.y1 = y; z.r = N.radius; z.r0 = 0; z.born = time; z.until = time + N.duration;
        z.dps = 0; z.base = 0; z.tick = 0; z.d = -1; z.follow = null; z.inside = 0; z.fam = 'storm';
        ctx.fx.ability(d.id, x, y, x, y, N.radius, arc);
        ctx.towerSound(arc, PROC);
      },
      picked: (t) => { t.ab[M_SEED_N] = 0; },
    },
  }, {
    id: d.id, on: 'storm', hooks: {
      // the storm's tick (4 a second): strikes_per_s strikes a second (their fraction is kept in the zone's r0)
      zoneTick: (t, z, hits, n, ctx) => {
        if (z.kind !== 'strike' || n === 0) return;
        let due = z.r0 + N.strikes_per_s * TICK;
        if (due >= 1 - EPS) {
          const dmg = plainArc(t) * N.damage, jump = t.s.jump ?? 1.6;
          ctx.beginShot(t);
          for (; due >= 1 - EPS && ctx.canHit(); due -= 1) {
            // the nearest enemy to the knot
            let top: SimEnemy | null = null, bd = Infinity;
            for (let k = 0; k < n; k++) {
              const e = hits[k];
              if (!e.alive) continue;
              const dx = e.x - z.x, dy = e.y - z.y, d2 = dx * dx + dy * dy;
              if (d2 < bd) { bd = d2; top = e; }
            }
            if (!top) break;
            const tx = top.x, ty = top.y;
            ctx.hurt(top, dmg, t, F_NOHOOK | F_QUIET);
            bolt(z.x, z.y, tx, ty, t.def.color, ctx);
            // ... and it jumps once, to the nearest other enemy within the Arc's jump
            const o = ctx.canHit() ? nearest(tx, ty, jump, top, ctx) : null;
            if (o) { bolt(tx, ty, o.x, o.y, t.def.color, ctx); ctx.hurt(o, dmg, t, F_NOHOOK | F_QUIET); }
          }
          if (due < 0) due = 0;
        }
        z.r0 = due < 1 ? due : 0;
      },
      sold: (t, ctx) => {
        const zones = ctx.zones;
        if (zones) for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (z.src === t && z.kind === 'strike') ctx.removeZone(z); }
      },
    },
  }];
}

// ====================================================================================================
// Arc + Lance (storm + marksman)
// ====================================================================================================

/** Far Strike: the Lance remembers the first enemies of its last shot; the Arc's targeting may start a strike on
 *  any of them that is alive, at any distance (storm.ts fire asks stormFar.target). */
function farStrike(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  /** o is a better start than b for an Arc in this targeting mode (the core's order of targets). */
  const better = (o: SimEnemy, b: SimEnemy, mode: string, ctx: AbilityCtx): boolean => {
    if (mode === 'strong') return o.hp + o.shield > b.hp + b.shield;
    if (mode === 'last') return o.d < b.d;
    if (mode === 'thickest') { const co = ctx.tileCount(o.ti), cb = ctx.tileCount(b.ti); if (co !== cb) return co > cb; }
    return o.d > b.d;
  };
  stormFar.target = (arc, pick, ctx) => {
    const lance = sibling(arc, 'marksman');
    const M = lance ? st(ctx).far.get(lance) : undefined;
    if (!M || !(ctx.time < M.until)) return pick;
    let best = pick;
    for (let i = 0; i < M.n; i++) {
      const o = M.e[i];
      if (o && o.alive && o !== best && (!best || better(o, best, arc.mode, ctx))) best = o;
    }
    if (best && best !== pick) ctx.fx.ability(d.id, arc.x, arc.y, best.x, best.y, 0, arc);
    return best;
  };
  return [{
    id: d.id, on: 'marksman', hooks: {
      // the first enemies the beam of a shot hits, in the order it hits them
      hit: (t, e, _taken, _crit, ctx) => {
        const f = ctx.hitFlags;
        if (!(f & F_AREA) || f & F_DOT) return;
        const S = st(ctx);
        let M = S.far.get(t);
        if (!M) { M = { e: new Array<SimEnemy | null>(FAR_MAX).fill(null), n: 0, until: 0, mark: -1 }; S.far.set(t, M); } // once per lance
        if (M.mark !== ctx.shotMark) {
          M.mark = ctx.shotMark;
          // a new shot (the later beams of a held Sweep are quiet from their first hit: the same shot goes on)
          if (!(f & F_QUIET) || ctx.time >= M.until) { M.n = 0; M.until = ctx.time + N.memory; }
        }
        if (M.n < N.remembered && M.n < FAR_MAX) M.e[M.n++] = e;
      },
      sold: (t, ctx) => { st(ctx).far.delete(t); },
    },
  }, {
    // SYN_FIRE: the Arc's own fire function picks the target (a tier-less Arc fires through it too)
    id: d.id, on: 'storm', flags: SYN_FIRE | SYN_ARC_FAR, hooks: {},
  }];
}

/** Crooked Lance: at the last enemy its centre line hit the shot turns toward the nearest enemy it has not hit
 *  and flies on, once for every few jumps the Arc has, each turn weaker than the one before. */
function crookedLance(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const crook = (t: SimTower, last: SimEnemy, ctx: AbilityCtx): void => {
    const arc = sibling(t, 'storm');
    if (!arc) return;
    let turns = Math.floor(arc.s.chain / N.jumps_per_turn + EPS);
    if (turns > N.max_turns) turns = N.max_turns;
    const mark = ctx.shotMark;
    let cur = last, mul = 1;
    for (; turns > 0; turns--) {
      // the nearest enemy within turn_reach that this shot has not hit
      const x0 = cur.x, y0 = cur.y;
      const n = ctx.query(x0, y0, N.turn_reach, false, QB);
      let best: SimEnemy | null = null, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const o = QB[i];
        if (o === cur || o.mark === mark) continue;
        const dx = o.x - x0, dy = o.y - y0, d2 = dx * dx + dy * dy;
        if (d2 < bd) { bd = d2; best = o; }
      }
      const dist = Math.sqrt(bd);
      if (!best || !(dist > 1e-6)) return;
      mul *= N.falloff;
      const ux = (best.x - x0) / dist, uy = (best.y - y0) / dist;
      // one more segment of the lance's own shot: its hits, its abilities, Live Rail's arcs (marksman.ts)
      const end = lanceExtend(t, x0, y0, ux, uy, N.segment_length, mul, ctx);
      ctx.fx.ability(d.id, x0, y0, x0 + ux * N.segment_length, y0 + uy * N.segment_length, t.s.width, t);
      if (!end) return;
      cur = end;
    }
  };
  lanceBend.turn = crook;
  return [{
    // SYN_LANCE_BEND: a lance with tiers bends inside its own fire function, before its prongs (lanceBend.turn)
    id: d.id, on: 'marksman', flags: SYN_LANCE_BEND, hooks: {
      // what the beam hits is marked for this shot (a tier-less lance does not mark its hits itself); for a lance
      // the core fires, the last hit of its one line is where it turns
      hit: (t, e, _taken, _crit, ctx) => {
        if (!(ctx.hitFlags & F_AREA) || dot(ctx)) return;
        e.mark = ctx.shotMark;
        if (t.hk.fire) return;
        CROOK.t = t; CROOK.mark = ctx.shotMark; CROOK.last = e;
      },
      shot: (t, _free, ctx) => {
        if (t.hk.fire || CROOK.t !== t || CROOK.mark !== ctx.shotMark || !CROOK.last) return;
        const last = CROOK.last;
        CROOK.t = null; CROOK.last = null;
        crook(t, last, ctx);
        CROOK.t = null; CROOK.last = null;
      },
    },
  }];
}

// ====================================================================================================
// Cryo + Lance (snare + marksman)
// ====================================================================================================

/** Frost Line: the lane part of each shot's centre beam stays as a frost line (zones of the Cryo, of the scar
 *  kind): enemies on it are Slowed by the Cryo's slow and take its pulse damage at every tick. */
function frostLine(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  const mine = (z: SimZone, cryo: SimTower, time: number): boolean => z.src === cryo && z.kind === 'scar' && time < z.until;
  return [{
    id: d.id, on: 'marksman', hooks: {
      shot: (t, _free, ctx) => {
        const cryo = sibling(t, 'snare'), e = t.aim, zones = ctx.zones;
        if (!cryo || !e || !zones) return;
        let ux = e.x - t.x, uy = e.y - t.y;
        const dist = Math.hypot(ux, uy);
        if (!(dist > 1e-6)) return;
        ux /= dist; uy /= dist;
        const L = t.hk.fire ? lanceBeamLength(t, ux, uy, dist) : t.s.range; // a tier-less lance: its range
        let nr = laneRuns(t.x, t.y, ux, uy, L, ctx);
        if (nr === 0) return;
        // its lines (the zones of one line share their time of birth) and the scars on the board
        const time = ctx.time;
        let lines = 0, oldest = Infinity, board = 0;
        for (let i = 0; i < zones.length; i++) {
          const z = zones[i];
          if (z.kind !== 'scar' || time >= z.until) continue;
          board++;
          if (z.src !== cryo || z.born === time) continue;
          if (z.born < oldest) oldest = z.born;
          let k = 0;
          while (k < lines && BORN[k] !== z.born) k++;
          if (k === lines && lines < BORN.length) BORN[lines++] = z.born;
        }
        if (lines >= N.max_lines) {
          // at most max_lines per machine: the oldest goes
          for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (mine(z, cryo, time) && z.born === oldest) { ctx.removeZone(z); board--; } }
        }
        // (they share the board's limit of scars with the Lance's Afterglow)
        if (nr > SCARS_BOARD - board) nr = SCARS_BOARD - board;
        const w = N.width / 2;
        for (let i = 0; i < nr; i++) {
          const z = ctx.zone(cryo, 'scar');
          z.x = t.x + ux * RUN0[i]; z.y = t.y + uy * RUN0[i]; z.x1 = t.x + ux * RUN1[i]; z.y1 = t.y + uy * RUN1[i];
          z.r = w; z.r0 = w; z.born = time; z.until = time + N.duration;
          z.dps = 0; z.base = 0; z.tick = 0; z.d = -1; z.follow = null; z.inside = 0; z.fam = 'snare';
          ctx.fx.ability(d.id, z.x, z.y, z.x1, z.y1, N.width, t);
        }
        // a Frost Gate that was due before its line lay
        if (t.ab[L_FG_ARM] === ctx.shotMark + 1) { t.ab[L_FG_ARM] = 0; if (gateNow) gateNow(cryo, t, ctx); }
      },
    },
  }, {
    id: d.id, on: 'snare', hooks: {
      zoneTick: (t, z, hits, n, ctx) => {
        if (z.kind !== 'scar' || n === 0) return;
        // Slowed while they stand on it and `linger` after; the Cryo's pulse damage, an area like its pulse
        const v = t.s.slow, hold = TICK + N.linger, soft = t.s.falloff ?? SPLASH_SOFTCAP;
        const dmg = t.s.dmg * (n <= soft ? 1 : Math.sqrt(soft / n));
        for (let k = 0; k < n; k++) {
          const e = hits[k];
          if (!e.alive) continue;
          slow(e, v, hold, t, ctx);
          ctx.hurt(e, dmg, t, F_AREA | F_NOHOOK | F_QUIET);
        }
      },
      sold: (t, ctx) => {
        const zones = ctx.zones;
        if (zones) for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (z.src === t && z.kind === 'scar') ctx.removeZone(z); }
      },
    },
  }];
}

/** Frost Gate: the frost line of every Nth shot is a gate: it Freezes each enemy that reaches it (bosses take
 *  the Cryo's full slow instead). One gate at a time; it lasts no longer than one freeze and its immunity. */
function frostGate(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  gateNow = (cryo, lance, ctx) => {
    const zones = ctx.zones, time = ctx.time;
    if (!zones) return false;
    const life = N.duration < FREEZE_TIME + FREEZE_IMMUNE ? N.duration : FREEZE_TIME + FREEZE_IMMUNE;
    let found = false;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.src !== cryo || z.kind !== 'scar' || time >= z.until || z.born !== time) continue;
      z.base = GATE; z.until = time + life;
      found = true;
      ctx.fx.ability(d.id, z.x, z.y, z.x1, z.y1, 2 * z.r, lance);
    }
    if (!found) return false;
    // one gate at a time: an older one is a frost line again
    for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (z.src === cryo && z.kind === 'scar' && z.born !== time && z.base === GATE) z.base = 0; }
    ctx.towerSound(cryo, PROC);
    return true;
  };
  return [{
    id: d.id, on: 'marksman', hooks: {
      shot: (t, _free, ctx) => {
        t.ab[L_FG_ARM] = 0;
        const c = t.ab[L_FG_N] + 1;
        if (c < N.every) { t.ab[L_FG_N] = c; return; }
        t.ab[L_FG_N] = 0;
        const cryo = sibling(t, 'snare');
        // (Frost Line's hook lays the line of this shot; if it runs after this one, it makes the gate)
        if (cryo && gateNow && !gateNow(cryo, t, ctx)) t.ab[L_FG_ARM] = ctx.shotMark + 1;
      },
      picked: (t) => { t.ab[L_FG_N] = 0; t.ab[L_FG_ARM] = 0; },
    },
  }, {
    id: d.id, on: 'snare', hooks: {
      zoneTick: (t, z, hits, n, ctx) => {
        if (z.kind !== 'scar' || z.base !== GATE) return;
        for (let k = 0; k < n; k++) {
          const e = hits[k];
          if (!e.alive) continue;
          if (e.boss) slow(e, t.s.slow, N.freeze_time, t, ctx, 1);
          else if (freeze(e, ctx)) ctx.fx.ability(d.id, e.x, e.y, e.x, e.y, e.r, t);
        }
      },
      // refunded: its gate is a frost line again
      sold: (t, ctx) => {
        const zones = ctx.zones;
        if (zones) for (let i = 0; i < zones.length; i++) { const z = zones[i]; if (z.src === t && z.kind === 'scar') z.base = 0; }
      },
    },
  }];
}

// ====================================================================================================
// Chem + Lance (plague + marksman)
// ====================================================================================================

/** Vial Round: every lance shot lands a pool of the Chem under the first enemy it hits (a normal pool of the
 *  board's, with the size and life of the Chem's pools without Deluge). */
function vialRound(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!firstOfShot(t, L_VR_MARK, ctx)) return;
        const chem = sibling(t, 'plague');
        if (!chem) return;
        const r = chem.s.radius / without(chem, DELUGE, 'radius_mul');
        for (let k = 0; k < N.pools_per_shot; k++) {
          const sh = ctx.lob(chem, e.x, e.y, chem.s.dmg, r, 0); // no flight: it lands in this step
          if (!sh) break;
          sh.x0 = e.x; sh.y0 = e.y; sh.size = 0.6; sh.high = 0;
          sh.dur2 = chem.s.dur / without(chem, DELUGE, 'life_mul');
        }
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, r, chem);
      },
      built: (t) => { t.ab[L_VR_MARK] = -1; }, // shot marks start again in a restored game
    },
  }];
}

/** Outbreak Shot: the first enemies every Nth lance shot hits become carriers of the Chem (its carrier list and
 *  limits; with Patient Zero and Pandemic owned, their clouds, poison and jump). */
function outbreakShot(d: SynergyDef): SynergyImpl[] {
  const N = d.numbers;
  return [{
    id: d.id, on: 'marksman', hooks: {
      // the shot in progress is the Nth while the counter stands one short (the shot hook counts it afterwards)
      hit: (t, e, _taken, _crit, ctx) => {
        if (t.ab[L_OB_N] + 1 < N.every || !(ctx.hitFlags & F_AREA) || dot(ctx) || !e.alive) return;
        if (OUTBREAK.t !== t || OUTBREAK.mark !== ctx.shotMark) { OUTBREAK.t = t; OUTBREAK.mark = ctx.shotMark; OUTBREAK.n = 0; }
        if (OUTBREAK.n >= N.carriers) return;
        const chem = sibling(t, 'plague');
        if (!chem || !plagueInfect(chem, e, N.duration, N.radius, ctx)) return;
        OUTBREAK.n++;
        ctx.fx.ability(d.id, t.x, t.y, e.x, e.y, N.radius, chem);
      },
      shot: (t) => { const c = t.ab[L_OB_N] + 1; t.ab[L_OB_N] = c < N.every ? c : 0; },
      picked: (t) => { t.ab[L_OB_N] = 0; },
    },
  }, {
    // its carriers end with the node (refund) and with the Chem's place (sale, move)
    id: d.id, on: 'plague', hooks: { sold: (t, ctx) => { plagueRelease(t, ctx); } },
  }];
}

// ====================================================================================================
// The catalogue of these effects, by node id (merged into the SPECS of synergies.ts)
// ====================================================================================================

/** As the Spec of synergies.ts: the numbers the effect reads, the fingerprint (ruleMark) of the rule text it was
 *  written against, and what builds it. */
export interface WeaponSpec {
  keys: readonly string[];
  rule: string;
  make: (d: SynergyDef) => SynergyImpl[];
}

export const WEAPON_SPECS: Readonly<Record<string, WeaponSpec>> = {
  'syn:shooter+snare:2': { keys: ['frozen_mul', 'slowed_mul', 'reload_gap'], rule: '036c3928', make: glassTargets },
  'syn:shooter+snare:3': { keys: ['reach', 'max_per_s'], rule: '6dccf3ed', make: creepingFrost },
  'syn:shooter+plague:2': { keys: ['radius', 'life', 'max_per_s', 'max_pools'], rule: 'e41772f2', make: spill },
  'syn:shooter+plague:3': { keys: ['per_enemy', 'max', 'boss_counts'], rule: '6b5f680a', make: feedingFrenzy },
  'syn:shooter+bombard:3': { keys: ['every', 'duration', 'rate_mul', 'max_per_s'], rule: '8d2a4f19', make: madMinute },
  'syn:shooter+marksman:2': { keys: ['per_crit', 'max_per_s'], rule: '3eef919d', make: hotReload },
  'syn:shooter+marksman:3': { keys: ['every', 'duration', 'damage', 'max_shots'], rule: 'fbb0c31d', make: beltFedLance },
  'syn:storm+bombard:2': { keys: ['damage', 'delay', 'min_gap'], rule: '741cf606', make: afterclap },
  'syn:storm+bombard:3': { keys: ['every', 'duration', 'strikes_per_s', 'damage', 'radius', 'max_storms'], rule: '7a258361', make: stormSeed },
  'syn:storm+marksman:2': { keys: ['memory', 'remembered'], rule: '0044e7a5', make: farStrike },
  'syn:storm+marksman:3': { keys: ['jumps_per_turn', 'max_turns', 'turn_reach', 'segment_length', 'falloff'], rule: '1cff9714', make: crookedLance },
  'syn:snare+marksman:2': { keys: ['duration', 'width', 'linger', 'max_lines'], rule: 'a169f906', make: frostLine },
  'syn:snare+marksman:3': { keys: ['every', 'duration', 'freeze_time'], rule: 'c1819c8b', make: frostGate },
  'syn:plague+marksman:2': { keys: ['pools_per_shot'], rule: '66465a64', make: vialRound },
  'syn:plague+marksman:3': { keys: ['every', 'carriers', 'duration', 'radius'], rule: '70a6d3b4', make: outbreakShot },
};

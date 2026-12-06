// Marksman abilities: three paths, 5 tiers each. Owner: the marksman ability agent.
//
// Everything a Marksman with at least one tier fires goes through `fireMarksman` (the family fire hook), which
// starts as a copy of game.ts fireLance and extends it with the line geometry of the Lance path (Horizon,
// Trident, Momentum, Line Up, Starburst), the Executioner's targeting and extra terms (Heartseeker, Needle
// Point's first-hit crit) and the Painter's Long Watch length, Afterglow scars, Catalyst bursts and Sweep.
// Per-hit effects that only touch the enemy hit are tier hooks (Paint, Pin Down, Needle Point, Catalyst's
// frozen x2); stats are stats hooks (Heavy Draw, Heartseeker's big-first, Long Watch); Kill Shot and Sweep's
// later sub-beams are step hooks; Afterglow scars tick in stepFamily.
//
// Shared limits kept here:
//  - beam hits carry F_AREA and, like the core's beam, are exempt from the 48-hit cap (crowd falloff bounds
//    them); the hits added on top (Catalyst bursts, %-of-health hits) stay capped at HIT_CAP per shot, counted
//    across Sweep's sub-beams; every enemy is hit once per shot;
//  - at most 10 beam segments per shot (Starburst's max_segments, applied to every shot);
//  - crowd falloff counted per lane crossing of each segment (FINAL 3 "Beam falloff per lane crossing"; Horizon
//    "8 per crossing"), grouped as the core's fireLance does (a lane-distance jump > 1.5 between neighbours along
//    the segment starts a new crossing); each group gets sqrt falloff past s.falloff (SPLASH_SOFTCAP 8);
//    prongs and reflections are separate segments with their own crossings;
//  - pushes only through statuses.shove (Shoved budget, PUSH_GAP, nothing at the live cap);
//  - %-of-max-health hits: never more than 6% of max health and never more than PCT_HIT_MUL x the tower's own
//    hit (ownHit) in one hit, landed exactly (not raised by Exposed);
//  - Exposed only through statuses.expose (strongest wins, cap 50%).
import { COLS, ROWS, SPLASH_SOFTCAP } from '../config';
import type { PathPoint } from '../types';
import { SHOT_LOOK } from '../data/ages';
import { TM_CHARGING } from '../data/marks';
import { TIERS, type TierId } from '../data/abilities';
import { AGES, fireSound } from '../audio-map';
import type { SoundName } from '../audio';
import { defineFamily, num, tier } from './define';
import {
  BEAM_CROSSING, F_AREA, F_CRIT, F_FORCECRIT, F_NOHOOK, F_PIERCE, F_QUIET, HIT_CAP, PCT_HIT_MUL, ownHit,
  type AbilityCtx, type SimEnemy, type SimTower, type SimZone,
} from './api';
import {
  BIG_R, burn, burnLeft, expose, exposedMul, isFrozen, poisonLeft, shove,
} from './statuses';
import { SYN_LANCE_BEND } from './api';

// ---------------------------------------------------------------- numbers (from the generated data)
const DEG = Math.PI / 180;
const TRI_PRONGS = num('marksman.lance.2', 'prongs');
const TRI_ANGLE = num('marksman.lance.2', 'angle') * DEG;
const TRI_DMG = num('marksman.lance.2', 'damage');
const MOM_PER_KILL = num('marksman.lance.3', 'per_kill');
const MOM_MAX = num('marksman.lance.3', 'max');
// Momentum also gains on every enemy hit (third balance pass); `per_hit` comes from the data once it carries it
const MOM_PER_HIT = numOr('marksman.lance.3', 'per_hit', 0.03);
const LU_CANDS = num('marksman.lance.4', 'candidates');
// Lines a machine's Lance tries before it fires: the core's own rule for a Lance without a tier (game.ts
// LANCE_CANDIDATES). On a machine the family's fire function must not aim worse than the core does, or the first
// tier of any path is a loss (it was: Horizon x0.87, Paint x0.81). Line Up raises it to its `candidates`. (An old
// Marksman tower with a tier keeps aiming at its favourite alone, as its tests have it.)
const BASE_CANDS = 3;
const LU_BOSS_W = num('marksman.lance.4', 'boss_weight');
const SB_PRONGS = num('marksman.lance.5', 'prongs');
const SB_DMG = num('marksman.lance.5', 'damage');
const SB_REFLECT = num('marksman.lance.5', 'reflections');
const MAX_SEG = num('marksman.lance.5', 'max_segments');
// The rule text gives Starburst's angles (+-15 and +-30 degrees) but the data has no number for them: the
// outermost prong is at 30 degrees and the prongs are spread evenly inside it.
const SB_OUTER = 30 * DEG;

const HD_RATE = num('marksman.executioner.1', 'rate_mul');
const HD_DMG = num('marksman.executioner.1', 'damage_mul');
const HD_WIDTH = num('marksman.executioner.1', 'width_mul');
const HS_SHARE = num('marksman.executioner.2', 'max_hp_share');
const PD_LARGE = num('marksman.executioner.3', 'push_large');
const PD_BOSS = num('marksman.executioner.3', 'push_boss');
const PD_CD = num('marksman.executioner.3', 'cooldown');
const KS_CHARGE = num('marksman.executioner.5', 'charge');
const KS_DMG = num('marksman.executioner.5', 'damage_mul');
const KS_SHARE = num('marksman.executioner.5', 'max_hp_share');
const KS_PUSH = num('marksman.executioner.5', 'push');

const PT_EXPOSED = num('marksman.painter.1', 'exposed');
const PT_DUR = num('marksman.painter.1', 'duration');
const LW_PAST = num('marksman.painter.2', 'beam_past_target');
const AG_DUR = num('marksman.painter.3', 'duration');
const AG_SHARE = num('marksman.painter.3', 'burn_share');
const AG_PER_TOWER = num('marksman.painter.3', 'max_per_tower');
const CA_DOT = num('marksman.painter.4', 'dot_burst_mul');
const CA_FROZEN = num('marksman.painter.4', 'frozen_mul');
const SW_DEG = num('marksman.painter.5', 'sweep_deg') * DEG;
const SW_SUBS = num('marksman.painter.5', 'sub_beams');
const SW_EXPOSED = num('marksman.painter.5', 'exposed');
const SW_DUR = num('marksman.painter.5', 'duration');

// ---------------------------------------------------------------- shared limits (FINAL.md section 3)
export const SHOT_HITS = HIT_CAP;     // capped hits per shot (Catalyst bursts, %-health hits); beam hits are F_AREA, exempt
export const MAX_PCT_HIT = 0.06;      // a %-of-max-health hit never takes more than 6% of max health
export const SCARS_BOARD = 24;        // Afterglow scars on the board
const SWEEP_HOLD = 0.5;               // Sweep: "each shot is held 0.5 s" (rule text; not a data number)
const SCAR_TICK = 0.25;               // Afterglow "ticks 4 times a second"
const BOARD_DIAG = Math.hypot(COLS, ROWS);
const FIRE_SND: readonly SoundName[] = AGES.map((a) => fireSound('marksman', a));

// ---------------------------------------------------------------- tower ab slots (marksman only)
// slot 0: unused (was the sound gate; the core's ctx.towerSound does that now)
const AB_KS_T = 1;       // Kill Shot charge, seconds
const AB_KS_BOSS = 2;    // id of the boss being charged at
const AB_KS_ON = 3;      // 1 while a boss is in range (charging; normal shots go on)
const AB_SW_LEFT = 4;    // Sweep sub-beams still to fire
const AB_SW_NEXT = 5;    // time of the next sub-beam
const AB_SW_ANG = 6;     // angle of the next sub-beam
const AB_SW_STEP = 7;    // signed angle step between sub-beams
const AB_SW_LEN = 8;     // sub-beam length
const AB_SW_HITS = 9;    // hits dealt so far by this sweep (shared 48 cap)
const AB_SW_N = 10;      // enemies in this tower's sweep list
/** Long Watch: the range each Lance had before Long Watch made it the whole board: the least length of its beam.
 *  Written by the tier's stats hook at every recompute (not in t.ab: synergy nodes keep their own slots there). */
const lwRange = new WeakMap<SimTower, number>();
const normalRange = (t: SimTower): number => lwRange.get(t) ?? 0;

// ---------------------------------------------------------------- tier ids
const HORIZON = 'marksman.lance.1';
const TRIDENT = 'marksman.lance.2';
const MOMENTUM = 'marksman.lance.3';
const LINEUP = 'marksman.lance.4';
const STARBURST = 'marksman.lance.5';
const HEAVY = 'marksman.executioner.1';
const HEART = 'marksman.executioner.2';
const NEEDLE = 'marksman.executioner.4';
const KILLSHOT = 'marksman.executioner.5';
const PAINT = 'marksman.painter.1';
const LONGWATCH = 'marksman.painter.2';
const AFTERGLOW = 'marksman.painter.3';
const CATALYST = 'marksman.painter.4';
const SWEEP = 'marksman.painter.5';

// ---------------------------------------------------------------- module scratch (allocated once)
const LB: SimEnemy[] = [];                 // ctx.line output
const CAND: SimEnemy[] = [];               // candidates (Line Up) / targets
const HB: SimEnemy[] = [];                 // hits of the current segment, filtered
const HA = new Float64Array(1024);         // their 'along' values
const HG = new Int32Array(1024);           // their lane-crossing group
const RA0 = new Float64Array(64);          // lane runs along the current segment: start ...
const RA1 = new Float64Array(64);          // ... and end (distance along the segment)
const GN = new Int32Array(1024);           // hits per lane crossing
const PT: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
const HS_TEXT = Math.round(HS_SHARE * 100) + '%';
const KS_TEXT = Math.round(KS_SHARE * 100) + '%';

/** State of the shot being fired (one at a time: fire and step hooks never nest). */
const S = {
  t: null as SimTower | null,
  mark: 0, hits: 0, n: 0, first: false, dmg: 0,   // hits: capped (non-beam) hits of the shot; n: beam hits
  momentum: false, catalyst: false, sweep: null as SimEnemy[] | null, sweepN: 0,
  split: false, splitX: 0, splitY: 0, splitAlong: 0, splitMom: 0,
  edgeWall: 0,                             // wall the last edgeDist() ran into: 1 = left/right, 2 = top/bottom, 3 = corner
  segs: 0,                                 // beam segments drawn by this shot
  lastE: null as SimEnemy | null, endMom: 0, // the last enemy a segment of this shot hit; momentum where its line ended (lanceExtend)
};

interface Scar {
  live: boolean; x: number; y: number; x1: number; y1: number; w: number;
  born: number; until: number; next: number; dps: number; perHit: number;
  src: SimTower | null; z: SimZone | null;
}
interface FamState { scars: Scar[]; sweepLists: Map<number, SimEnemy[]> }
function fam(ctx: AbilityCtx): FamState {
  return ctx.famState('marksman', () => {
    const scars: Scar[] = [];
    for (let i = 0; i < SCARS_BOARD; i++) {
      scars.push({ live: false, x: 0, y: 0, x1: 0, y1: 0, w: 0, born: 0, until: 0, next: 0, dps: 0, perHit: 0, src: null, z: null });
    }
    return { scars, sweepLists: new Map<number, SimEnemy[]>() };
  });
}

// ---------------------------------------------------------------- small helpers
/** Whether t owns tier `id` (same as registry.hasTier; local so this module does not import the registry,
 *  which imports this module). */
/** A tier number from the generated data, or `def` while the data does not carry it yet. */
function numOr(id: TierId, key: string, def: number): number {
  const v = TIERS[id].numbers[key];
  return typeof v === 'number' ? v : def;
}
function hasTier(t: SimTower, id: TierId): boolean {
  const d = TIERS[id];
  return t.paths[d.path] >= d.tier;
}
/** The fire sound of the tower's form (as the core's fireLance), at most one per tower per 60 ms (core gate). */
function sound(t: SimTower, ctx: AbilityCtx): void {
  ctx.towerSound(t, FIRE_SND[t.age]);
}

function aimAt(t: SimTower, e: SimEnemy, ctx: AbilityCtx): void {
  t.aim = e;
  t.angle = Math.atan2(e.y - t.y, e.x - t.x);
  t.recoil = 1;
  ctx.fx.towerEvent(t, 'fire');
}

function drawBeam(t: SimTower, x0: number, y0: number, x1: number, y1: number, ctx: AbilityCtx): void {
  ctx.fx.beam(x0, y0, x1, y1, t.s.width, t.def.color, SHOT_LOOK.marksman[t.age], t.age);
}

/** Distance from (x, y) along (ux, uy) to the board edge; sets S.edgeWall. */
function edgeDist(x: number, y: number, ux: number, uy: number): number {
  const tx = ux > 1e-9 ? (COLS - x) / ux : ux < -1e-9 ? -x / ux : Infinity;
  const ty = uy > 1e-9 ? (ROWS - y) / uy : uy < -1e-9 ? -y / uy : Infinity;
  S.edgeWall = Math.abs(tx - ty) < 1e-6 ? 3 : tx < ty ? 1 : 2;
  const d = tx < ty ? tx : ty;
  return d > 0 ? d : 0;
}

/** Length of the beam from the tower along (ux, uy) aimed at a target `dist` away. */
function beamLen(t: SimTower, ux: number, uy: number, dist: number, horizon: boolean, longWatch: boolean): number {
  const edge = edgeDist(t.x, t.y, ux, uy);
  if (horizon) return edge;
  // Long Watch: at least its normal length, and at least LW_PAST beyond a far target (never shorter than before it)
  const L = longWatch ? Math.max(normalRange(t), dist + LW_PAST) : t.s.range;
  return L < edge ? L : edge;
}

/** For synergy nodes (Slipstream): how long t's beam is along (ux, uy) at a target `dist` away, with its tiers. */
export function lanceBeamLength(t: SimTower, ux: number, uy: number, dist: number): number {
  return beamLen(t, ux, uy, dist, hasTier(t, HORIZON), hasTier(t, LONGWATCH));
}

/** For synergy nodes (Belt-Fed Lance): t's last shot is still being held and swept (Sweep's later beams follow). */
export function lanceSweeping(t: SimTower): boolean { return t.ab[AB_SW_LEFT] > 0 && hasTier(t, SWEEP); }

/** Crooked Lance (src/abilities/synergies.weapons.ts sets it; only for a module that carries SYN_LANCE_BEND): called
 *  from the fire function when the centre line of a shot has hit an enemy, with the last one it hit, before any
 *  prong is fired. It may add segments to the shot with lanceExtend(). */
export const lanceBend = { turn: null as ((t: SimTower, last: SimEnemy, ctx: AbilityCtx) => void) | null };
/** After the centre line of a shot (momentum `mom` at its end): the synergy may bend it on. */
function bendShot(t: SimTower, mom: number, ctx: AbilityCtx): void {
  if (!(t.hk.flags & SYN_LANCE_BEND) || !lanceBend.turn || !S.lastE) return;
  S.endMom = mom;
  lanceBend.turn(t, S.lastE, ctx);
}
/**
 * For synergy nodes (Crooked Lance): one more segment of the shot t is firing or has just fired, from (x0, y0)
 * along the unit vector (ux, uy) for `len` tiles (cut at the board edge) at `mul` x the shot's damage. It is a
 * segment like any other of the lance: its own hits in order along it, each enemy once per shot (the shot mark),
 * crowd falloff per lane crossing, the Momentum the shot has built, Catalyst, an Afterglow scar, the beam drawn,
 * inside the limit of segments per shot. Called from lanceBend.turn the shot's state stands; after a shot of the
 * core's fire function (a lance without tiers, whose hits the caller has marked) it is a plain segment.
 * Returns the last enemy it hit, or null (nothing hit, or no segment left).
 */
export function lanceExtend(t: SimTower, x0: number, y0: number, ux: number, uy: number, len: number, mul: number, ctx: AbilityCtx): SimEnemy | null {
  const own = S.t === t;
  if (!own) {
    S.t = t; S.mark = ctx.shotMark; S.hits = 0; S.n = 0; S.dmg = t.s.dmg; S.segs = 1; S.first = false;
    S.momentum = false; S.catalyst = false; S.sweep = null; S.sweepN = 0; S.split = true; S.endMom = 0;
  }
  let last: SimEnemy | null = null;
  const edge = edgeDist(x0, y0, ux, uy);
  if (len > edge) len = edge;
  if (S.segs < MAX_SEG && len > 0.01) {
    S.segs++;
    S.lastE = null;
    S.endMom = segment(t, x0, y0, ux, uy, len, mul, S.endMom, ctx);
    drawBeam(t, x0, y0, x0 + ux * len, y0 + uy * len, ctx);
    if (hasTier(t, AFTERGLOW)) scarSegment(t, x0, y0, ux, uy, len, ctx);
    last = S.lastE;
  }
  if (!own) S.t = null;
  return last;
}

/** A hit of a share of e's max health, through armour, no hooks, never more than MAX_PCT_HIT of max health
 *  in this hit and landed at exactly that share (Exposed and dynamic boosts do not raise it). */
function pctHit(t: SimTower, e: SimEnemy, share: number, ctx: AbilityCtx): void {
  if (!e.alive || S.hits >= SHOT_HITS) return;
  if (share > MAX_PCT_HIT) share = MAX_PCT_HIT;
  // percent-of-health ruling: never more than PCT_HIT_MUL x the tower's own hit (bosses included)
  const own = ownHit(t);
  const dyn = t.s.dmg > 0 ? own / t.s.dmg : 1;   // the dynamic multipliers hurt() applies again
  const amp = exposedMul(e, ctx.time) * (dyn > 0 ? dyn : 1);
  ctx.hurt(e, Math.min(share * e.maxHp, PCT_HIT_MUL * own) / amp, t, F_NOHOOK | F_PIERCE);
  S.hits++;
}

/** Lane runs crossed by the segment: fills RA0/RA1 with [start, end] distances along it; returns the count. */
function laneRuns(x0: number, y0: number, ux: number, uy: number, len: number, ctx: AbilityCtx): number {
  const blocked = ctx.path.blocked;
  const step = 0.25;
  let nr = 0, inRun = false;
  for (let s = step / 2; s < len; s += step) {
    const c = Math.floor(x0 + ux * s), r = Math.floor(y0 + uy * s);
    const lane = c >= 0 && c < COLS && r >= 0 && r < ROWS && blocked[r * COLS + c] === 1;
    if (lane) {
      if (!inRun) { if (nr >= RA0.length) break; RA0[nr] = Math.max(0, s - step / 2); inRun = true; nr++; }
      RA1[nr - 1] = Math.min(len, s + step / 2);
    } else inRun = false;
  }
  return nr;
}

/**
 * Applies one beam segment from (x0, y0) along (ux, uy) for `len` tiles at `mul` x the shot damage, in order
 * along the segment, with per-crossing falloff and Momentum. Returns the momentum bonus at the end.
 * Records the first hit of the shot as the split point (Trident) when S.split is false.
 */
function segment(t: SimTower, x0: number, y0: number, ux: number, uy: number, len: number, mul: number, mom: number, ctx: AbilityCtx): number {
  if (!(len > 0.01)) return mom;
  const half = t.s.width / 2;
  const n = ctx.line(x0, y0, x0 + ux * len, y0 + uy * len, half, LB);
  // filter: alive, not hit by this shot yet
  let m = 0;
  for (let k = 0; k < n && m < HA.length; k++) {
    const e = LB[k];
    if (!e.alive || e.mark === S.mark) continue;
    if (S.sweep && inSweep(e)) continue;
    HB[m] = e;
    HA[m] = (e.x - x0) * ux + (e.y - y0) * uy;
    m++;
  }
  // group by lane crossing, the core's rule (fireLance): hits sorted along the segment, a jump of more than
  // BEAM_CROSSING in lane distance between neighbours starts a new crossing
  let g = 0;
  GN[0] = 0;
  for (let k = 0; k < m; k++) {
    if (k > 0 && Math.abs(HB[k].d - HB[k - 1].d) > BEAM_CROSSING && g + 1 < GN.length) { g++; GN[g] = 0; }
    HG[k] = g; GN[g]++;
  }
  // Sweep: one shot, one fan. A crossing's crowd counts the enemies earlier sub-beams of this shot already hit
  // there, so splitting the shot into sub-beams does not dodge the falloff.
  if (S.sweep && S.sweepN > 0 && m > 0) {
    let k0 = 0;
    for (let gi = 0; gi <= g; gi++) {
      let lo = Infinity, hi = -Infinity, k = k0;
      for (; k < m && HG[k] === gi; k++) { const d = HB[k].d; if (d < lo) lo = d; if (d > hi) hi = d; }
      k0 = k;
      lo -= BEAM_CROSSING; hi += BEAM_CROSSING;
      const l = S.sweep;
      let extra = 0;
      for (let i = 0; i < S.sweepN; i++) { const d = l[i].d; if (d >= lo && d <= hi) extra++; }
      GN[gi] += extra;
    }
  }
  const cap = t.s.falloff ?? SPLASH_SOFTCAP;
  const base = S.dmg * mul;
  for (let k = 0; k < m; k++) {
    const e = HB[k];   // beam hits are F_AREA: exempt from the hit cap, like the core's beam
    if (!e.alive || e.mark === S.mark) continue;
    const cn = GN[HG[k]];
    const f = cn <= cap ? 1 : Math.sqrt(cap / cn);
    const killed = hitOne(t, e, base * f * (1 + mom), ctx);
    S.lastE = e;
    if (S.momentum && mom < MOM_MAX) {
      // every hit adds per_hit, a kill adds per_kill on top; the beam is drawn thicker at each kill
      mom = Math.min(MOM_MAX, mom + MOM_PER_HIT + (killed ? MOM_PER_KILL : 0));
      if (killed) ctx.fx.ability(MOMENTUM, e.x, e.y, x0 + ux * len, y0 + uy * len, mom, t);
    }
    // the first hit of the shot is where Trident splits; the prongs carry the momentum it had there
    if (!S.split) { S.split = true; S.splitX = x0 + ux * HA[k]; S.splitY = y0 + uy * HA[k]; S.splitAlong = HA[k]; S.splitMom = mom; }
  }
  return mom;
}

/** One hit of the shot on e (marks it, Needle's first crit, Catalyst's burst). Returns true if it killed e. */
function hitOne(t: SimTower, e: SimEnemy, dmg: number, ctx: AbilityCtx): boolean {
  let flags = F_AREA | F_CRIT | (S.n < 4 ? 0 : F_QUIET);
  if (S.first) { flags |= F_FORCECRIT; S.first = false; }
  e.mark = S.mark;
  if (S.sweep) addSweep(e);
  ctx.hurt(e, dmg, t, flags);
  S.n++;
  if (!e.alive) return true;
  if (S.catalyst && S.hits < SHOT_HITS) {
    const left = poisonLeft(e, ctx.time) + burnLeft(e, ctx.time);
    if (left > 0) {
      ctx.hurt(e, left * CA_DOT, t, F_NOHOOK | F_PIERCE);
      S.hits++;
      ctx.fx.ability(CATALYST, e.x, e.y, e.x, e.y, e.r, t);
      if (!e.alive) return true;
    }
  }
  return false;
}

function inSweep(e: SimEnemy): boolean {
  const l = S.sweep!;
  for (let i = 0; i < S.sweepN; i++) if (l[i] === e) return true;
  return false;
}
function addSweep(e: SimEnemy): void {
  S.sweep![S.sweepN++] = e;   // grows to the most enemies one sweep has hit, then stays (no per-shot allocation)
}

/**
 * A full line: a segment from (x0, y0), then up to `reflect` reflections off the board edge (Starburst).
 * Draws each segment, leaves Afterglow scars, respects the segment limit. Returns the momentum at its end.
 */
function line(t: SimTower, x0: number, y0: number, ux: number, uy: number, len: number, toEdge: boolean,
  reflect: number, mul: number, mom: number, afterglow: boolean, ctx: AbilityCtx): number {
  for (;;) {
    if (S.segs >= MAX_SEG || !(len > 0.01)) return mom;
    S.segs++;
    mom = segment(t, x0, y0, ux, uy, len, mul, mom, ctx);
    const x1 = x0 + ux * len, y1 = y0 + uy * len;
    drawBeam(t, x0, y0, x1, y1, ctx);
    if (afterglow) scarSegment(t, x0, y0, ux, uy, len, ctx);
    if (!toEdge || reflect <= 0) return mom;
    // reflect off the wall it reached
    edgeDist(x0, y0, ux, uy);
    const wall = S.edgeWall;
    if (wall & 1) ux = -ux;
    if (wall & 2) uy = -uy;
    x0 = x1; y0 = y1;
    len = edgeDist(x0, y0, ux, uy);
    reflect--;
  }
}

// ---------------------------------------------------------------- Afterglow scars
function scarSegment(t: SimTower, x0: number, y0: number, ux: number, uy: number, len: number, ctx: AbilityCtx): void {
  const nr = laneRuns(x0, y0, ux, uy, len, ctx);
  for (let i = 0; i < nr; i++) {
    addScar(t, x0 + ux * RA0[i], y0 + uy * RA0[i], x0 + ux * RA1[i], y0 + uy * RA1[i], ctx);
  }
}

function addScar(t: SimTower, x: number, y: number, x1: number, y1: number, ctx: AbilityCtx): void {
  const st = fam(ctx), list = st.scars, now = ctx.time;
  let mine = 0, oldestMine = -1, oldest = -1, free = -1;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    if (s.live && now >= s.until) { s.live = false; s.src = null; s.z = null; }
    if (!s.live) { if (free < 0) free = i; continue; }
    if (oldest < 0 || s.born < list[oldest].born) oldest = i;
    if (s.src === t) { mine++; if (oldestMine < 0 || s.born < list[oldestMine].born) oldestMine = i; }
  }
  const slot = mine >= AG_PER_TOWER ? oldestMine : free >= 0 ? free : oldest;
  if (slot < 0) return;
  const s = list[slot];
  if (s.live) dropScar(s, ctx);
  const z = ctx.zone(t, 'scar');
  const w = t.s.width / 2;
  z.x = x; z.y = y; z.x1 = x1; z.y1 = y1; z.r = w; z.born = now; z.until = now + AG_DUR;
  z.fam = 'marksman'; z.dps = 0; z.base = 0; z.d = -1; z.r0 = w; z.follow = null; z.inside = 0;
  s.live = true; s.x = x; s.y = y; s.x1 = x1; s.y1 = y1; s.w = w; s.born = now; s.until = now + AG_DUR;
  s.next = now; s.dps = S.dmg * AG_SHARE; s.perHit = S.dmg; s.src = t; s.z = z;
}

function dropScar(s: Scar, ctx: AbilityCtx): void {
  // only remove a zone that is still ours: once its time is up the core may already have recycled it
  if (s.z && ctx.time < s.until) ctx.removeZone(s.z);
  s.live = false; s.src = null; s.z = null;
}

function tickScars(ctx: AbilityCtx): void {
  const st = fam(ctx), now = ctx.time;
  for (const s of st.scars) {
    if (!s.live) continue;
    if (now >= s.until) { s.live = false; s.src = null; s.z = null; continue; }
    if (now < s.next) continue;
    s.next += SCAR_TICK;
    if (s.next < now) s.next = now + SCAR_TICK;
    const n = ctx.line(s.x, s.y, s.x1, s.y1, s.w, LB);
    // a scar is an area: crowd falloff as for the beam and pools (full burn on up to SPLASH_SOFTCAP enemies)
    const soft = s.src ? s.src.s.falloff ?? SPLASH_SOFTCAP : SPLASH_SOFTCAP;
    const f = n <= soft ? 1 : Math.sqrt(soft / n);
    for (let k = 0; k < n; k++) burn(LB[k], s.dps * f, s.perHit, s.src, ctx);
  }
}

/** Live Afterglow scars (all towers, or one tower's). For tests and the panel. */
export function scarCount(ctx: AbilityCtx, t?: SimTower): number {
  let n = 0;
  for (const s of fam(ctx).scars) if (s.live && ctx.time < s.until && (!t || s.src === t)) n++;
  return n;
}

// ---------------------------------------------------------------- the family fire
function fireMarksman(t: SimTower, ctx: AbilityCtx): boolean {
  const killShot = hasTier(t, KILLSHOT);
  // Kill Shot charges in its step hook and fires on top: normal shots never pause (lead's ruling: a pick must
  // never make the tower worse in its own situation)
  if (!killShot && t.marks & TM_CHARGING) { t.marks &= ~TM_CHARGING; t.meter = -1; t.ab[AB_KS_ON] = 0; }
  const sweep = hasTier(t, SWEEP);
  if (sweep && t.ab[AB_SW_LEFT] > 0) return false; // the shot is still being held and swept

  const horizon = hasTier(t, HORIZON), longWatch = hasTier(t, LONGWATCH), lineUp = hasTier(t, LINEUP);
  const n = ctx.targets(t, lineUp ? LU_CANDS : t.host && !t.host.legacy ? BASE_CANDS : 1, CAND);
  if (n === 0) return false;

  // ---- choose the line
  let e = CAND[0];
  if (n > 1) e = lineUpPick(t, n, horizon, longWatch, ctx);
  let ux = e.x - t.x, uy = e.y - t.y;
  const dist = Math.hypot(ux, uy);
  if (dist > 1e-6) { ux /= dist; uy /= dist; } else { ux = 1; uy = 0; }
  let L = beamLen(t, ux, uy, dist, horizon, longWatch);
  if (L < dist && t.borrow !== 0) L = dist; // a target beyond its beam (a spotted enemy, Indirect Fire): the beam reaches it

  // ---- the shot
  aimAt(t, e, ctx);
  S.t = t; S.mark = ctx.beginShot(t); S.hits = 0; S.n = 0; S.dmg = t.s.dmg; S.segs = 0;
  S.first = hasTier(t, NEEDLE);
  S.momentum = hasTier(t, MOMENTUM);
  S.catalyst = hasTier(t, CATALYST);
  S.sweep = null; S.sweepN = 0;
  S.split = false; S.lastE = null;
  const afterglow = hasTier(t, AFTERGLOW);
  if (lineUp && n > 1) ctx.fx.ability(LINEUP, t.x, t.y, t.x + ux * L, t.y + uy * L, 0, t);

  // Sweep: a shot that splits (Trident, Starburst) is its own fan and is not swept; it keeps Sweep's stronger paint
  if (sweep && !hasTier(t, TRIDENT) && !hasTier(t, STARBURST)) {
    startSweep(t, e, ux, uy, L, afterglow, ctx);
  } else {
    const starburst = hasTier(t, STARBURST), trident = starburst || hasTier(t, TRIDENT);
    const reflect = starburst ? SB_REFLECT : 0;
    bendShot(t, line(t, t.x, t.y, ux, uy, L, horizon, reflect, 1, 0, afterglow, ctx), ctx);
    if (trident && S.split) {
      const prongs = starburst ? SB_PRONGS : TRI_PRONGS;
      const stepA = starburst ? SB_OUTER / (prongs / 2) : TRI_ANGLE;
      const mul = starburst ? SB_DMG : TRI_DMG;
      const sx = S.splitX, sy = S.splitY, mom0 = S.splitMom;
      const rest = L - S.splitAlong;
      const a0 = Math.atan2(uy, ux);
      ctx.fx.ability(starburst ? STARBURST : TRIDENT, sx, sy, sx, sy, prongs + 1, t);
      for (let i = 0; i < prongs; i++) {
        const a = a0 + ((i & 1) ? -1 : 1) * ((i >> 1) + 1) * stepA;
        const px = Math.cos(a), py = Math.sin(a);
        const edge = edgeDist(sx, sy, px, py);
        const len = horizon ? edge : Math.min(rest, edge);
        line(t, sx, sy, px, py, len, horizon, reflect, mul, mom0, afterglow, ctx);
      }
    }
    // Heartseeker: the main target takes a share of its max health on top
    if (hasTier(t, HEART) && e.alive && e.mark === S.mark) {
      pctHit(t, e, HS_SHARE, ctx);
      ctx.fx.ability(HEART, e.x, e.y, e.x, e.y, e.r, t);
      ctx.fx.text(e.x, e.y - 0.3, HS_TEXT, 'crit');
    }
    if (hasTier(t, HEAVY)) {
      ctx.fx.ability(HEAVY, t.x, t.y, t.x + ux * L, t.y + uy * L, t.s.width, t);
      ctx.fx.shake(0.1);
    }
  }
  sound(t, ctx);
  S.t = null;
  return true;
}

/** For synergy nodes (Scrap Slug): true while a Sweep shot of t is still being held: the sub-beams fired now
 *  belong to the shot that was fired when the hold began. */
export function lanceShotHeld(t: SimTower): boolean { return hasTier(t, SWEEP) && t.ab[AB_SW_LEFT] > 0; }

/**
 * For synergy nodes (Full Battery): the shot of t fired once more from (ox, oy) through the point (tx, ty), as
 * the fire function fires it from the tower: the line with t's own length rules from there (its range, Horizon,
 * Long Watch), Trident's and Starburst's prongs, Momentum, Needle Point's first crit, Catalyst, Afterglow, and
 * through the hit hooks everything t's hits do, at `mul` x its damage. It begins its own shot (its own mark and
 * 48 hits). It is no shot of the tower: no counter, no shot hook, no cooldown, the tower does not turn, it is
 * never held as a Sweep, and neither Heartseeker's share (the main target's own) nor a Kill Shot comes with it.
 */
export function lanceCopy(t: SimTower, ox: number, oy: number, tx: number, ty: number, mul: number, ctx: AbilityCtx): void {
  let ux = tx - ox, uy = ty - oy;
  const dist = Math.hypot(ux, uy);
  if (!(dist > 1e-6)) return;
  ux /= dist; uy /= dist;
  const horizon = hasTier(t, HORIZON);
  const edge = edgeDist(ox, oy, ux, uy);
  const own = hasTier(t, LONGWATCH) ? Math.max(normalRange(t), dist + LW_PAST) : t.s.range;
  const L = horizon || own > edge ? edge : own;
  S.t = t; S.mark = ctx.beginShot(t); S.hits = 0; S.n = 4; S.dmg = t.s.dmg * mul; S.segs = 0; // (n = 4: drawn quietly)
  S.first = hasTier(t, NEEDLE);
  S.momentum = hasTier(t, MOMENTUM);
  S.catalyst = hasTier(t, CATALYST);
  S.sweep = null; S.sweepN = 0;
  S.split = false; S.lastE = null;
  const afterglow = hasTier(t, AFTERGLOW);
  const starburst = hasTier(t, STARBURST), trident = starburst || hasTier(t, TRIDENT);
  const reflect = starburst ? SB_REFLECT : 0;
  line(t, ox, oy, ux, uy, L, horizon, reflect, 1, 0, afterglow, ctx);
  if (trident && S.split) { // the prongs, as the fire function splits them
    const prongs = starburst ? SB_PRONGS : TRI_PRONGS;
    const stepA = starburst ? SB_OUTER / (prongs / 2) : TRI_ANGLE;
    const pm = starburst ? SB_DMG : TRI_DMG;
    const sx = S.splitX, sy = S.splitY, mom0 = S.splitMom;
    const rest = L - S.splitAlong;
    const a0 = Math.atan2(uy, ux);
    for (let i = 0; i < prongs; i++) {
      const a = a0 + ((i & 1) ? -1 : 1) * ((i >> 1) + 1) * stepA;
      const px = Math.cos(a), py = Math.sin(a);
      const pe = edgeDist(sx, sy, px, py);
      line(t, sx, sy, px, py, horizon ? pe : Math.min(rest, pe), horizon, reflect, pm, mom0, afterglow, ctx);
    }
  }
  S.t = null;
}

/** Line Up: of up to 8 candidates from the targeting mode, the line whose hits are worth the most, that is the
 *  damage the shot would really deal there: each lane crossing's worth is scaled by the crowd falloff the
 *  shot will get, so a line crossing the lane twice beats one that only stacks into one dense pack. Ties go
 *  to the mode's favourite. A hit's worth depends on the mode (a boss counts boss_weight times in every mode):
 *   - First: leaders count more: x0.75 at the entrance to x1.25 at the exit;
 *   - Strong: the health it has left, relative to the favourite's (capped at x10);
 *   - Last: stragglers count more: x1.25 at the entrance to x0.75 at the exit.
 *  (Measured at wave 100, 8 seeds: this cut leaks behind a board by a quarter; a bonus for enemies near death,
 *  or a strong lead weight, did worse than plain counting: those enemies die anyway.)
 *  With Heartseeker's boss-first targeting only boss candidates count while a boss is the favourite. Cost: at most `candidates` line queries per shot, O(hits) each; no allocation. */
function lineUpPick(t: SimTower, n: number, horizon: boolean, longWatch: boolean, ctx: AbilityCtx): SimEnemy {
  const fav = CAND[0];
  const bigOnly = (t.s.bigFirst ?? 0) > 0 && fav.boss;   // Heartseeker prefers bosses only (core bigFirst)
  const half = t.s.width / 2;
  const cap = t.s.falloff ?? SPLASH_SOFTCAP;
  const plen = ctx.path.len > 0 ? ctx.path.len : 1;
  const mode = t.mode;
  const favHp = Math.max(1e-9, fav.hp + fav.shield);
  let best = fav, bestW = -1;
  for (let i = 0; i < n; i++) {
    const c = CAND[i];
    if (bigOnly && !c.boss) continue;
    let ux = c.x - t.x, uy = c.y - t.y;
    const d = Math.hypot(ux, uy);
    if (d > 1e-6) { ux /= d; uy /= d; } else { ux = 1; uy = 0; }
    const L = beamLen(t, ux, uy, d, horizon, longWatch);
    const m = ctx.line(t.x, t.y, t.x + ux * L, t.y + uy * L, half, LB);
    let w = 0, gw = 0, gn = 0;
    for (let k = 0; k < m; k++) {
      const e = LB[k];
      if (k > 0 && Math.abs(e.d - LB[k - 1].d) > BEAM_CROSSING) { w += gw * (gn <= cap ? 1 : Math.sqrt(cap / gn)); gw = 0; gn = 0; }
      gw += hitWorth(e, mode, plen, favHp);
      gn++;
    }
    w += gw * (gn <= cap ? 1 : Math.sqrt(cap / gn));
    if (w > bestW) { bestW = w; best = c; }
  }
  return best;
}

function hitWorth(e: SimEnemy, mode: string, plen: number, favHp: number): number {
  let p = e.d / plen;
  p = p < 0 ? 0 : p > 1 ? 1 : p;
  let w: number;
  if (mode === 'strong') {
    w = (e.hp + e.shield) / favHp;
    if (w > 10) w = 10;
  } else if (mode === 'last') w = 1.25 - 0.5 * p;
  else w = 0.75 + 0.5 * p;
  return e.boss ? w * LU_BOSS_W : w;
}

// ---------------------------------------------------------------- Sweep
function sweepList(t: SimTower, ctx: AbilityCtx): SimEnemy[] {
  const m = fam(ctx).sweepLists;
  let l = m.get(t.id);
  if (!l) { l = []; m.set(t.id, l); } // once per tower
  return l;
}

function startSweep(t: SimTower, e: SimEnemy, ux: number, uy: number, L: number, afterglow: boolean, ctx: AbilityCtx): void {
  // turn toward the enemies behind the target (lower lane distance)
  const p = ctx.path.at(Math.max(0, e.d - 1), e.off, PT);
  const cross = ux * (p.y - t.y) - uy * (p.x - t.x);
  const sign = cross >= 0 ? 1 : -1;
  const a0 = Math.atan2(uy, ux);
  const step = SW_SUBS > 1 ? (sign * SW_DEG) / (SW_SUBS - 1) : 0;
  S.sweep = sweepList(t, ctx); S.sweepN = 0;
  bendShot(t, line(t, t.x, t.y, ux, uy, L, false, 0, 1, 0, afterglow, ctx), ctx);
  t.ab[AB_SW_LEFT] = SW_SUBS - 1;
  t.ab[AB_SW_NEXT] = ctx.time + (SW_SUBS > 1 ? SWEEP_HOLD / (SW_SUBS - 1) : 0);
  t.ab[AB_SW_ANG] = a0 + step;
  t.ab[AB_SW_STEP] = step;
  t.ab[AB_SW_LEN] = L;
  t.ab[AB_SW_HITS] = S.hits;
  t.ab[AB_SW_N] = S.sweepN;
  // one fan on screen: from the first sub-beam's end, r = the signed sweep angle in radians
  ctx.fx.ability(SWEEP, t.x, t.y, t.x + ux * L, t.y + uy * L, sign * SW_DEG, t);
  S.sweep = null;
}

function sweepStep(t: SimTower, _dt: number, ctx: AbilityCtx): void {
  if (!(t.ab[AB_SW_LEFT] > 0) || ctx.time < t.ab[AB_SW_NEXT]) return;
  const a = t.ab[AB_SW_ANG], L = t.ab[AB_SW_LEN];
  S.t = t; S.mark = ctx.beginShot(t); S.hits = t.ab[AB_SW_HITS]; S.dmg = t.s.dmg; S.segs = 0;
  S.first = false; S.momentum = false; S.catalyst = hasTier(t, CATALYST); S.split = true;
  S.sweep = sweepList(t, ctx); S.sweepN = t.ab[AB_SW_N];
  const ux = Math.cos(a), uy = Math.sin(a);
  S.n = 4; // later sub-beams draw quietly
  segmentOnly(t, ux, uy, L, false, ctx); // one scar set per shot: the aimed sub-beam's (Afterglow)
  t.ab[AB_SW_HITS] = S.hits;
  t.ab[AB_SW_N] = S.sweepN;
  t.ab[AB_SW_ANG] = a + t.ab[AB_SW_STEP];
  t.ab[AB_SW_LEFT]--;
  t.ab[AB_SW_NEXT] += SWEEP_HOLD / (SW_SUBS - 1);
  t.angle = a;
  S.sweep = null; S.t = null;
}

/** A Sweep sub-beam: hits and scars, no separate beam drawn (the fan is one shape on screen). */
function segmentOnly(t: SimTower, ux: number, uy: number, L: number, afterglow: boolean, ctx: AbilityCtx): void {
  segment(t, t.x, t.y, ux, uy, L, 1, 0, ctx);
  if (afterglow) scarSegment(t, t.x, t.y, ux, uy, L, ctx);
}

// ---------------------------------------------------------------- Kill Shot
function killShotStep(t: SimTower, dt: number, ctx: AbilityCtx): void {
  const r2 = t.s.range * t.s.range, mr = t.s.minRange ?? 0, m2 = mr * mr;
  const want = t.ab[AB_KS_BOSS];
  let boss: SimEnemy | null = null;
  const list = ctx.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.boss || !e.alive) continue;
    const dx = e.x - t.x, dy = e.y - t.y, d2 = dx * dx + dy * dy;
    if (d2 > r2 || d2 < m2) continue;
    if (e.id === want) { boss = e; break; }
    if (!boss) boss = e;
  }
  if (!boss) {
    t.ab[AB_KS_ON] = 0; t.ab[AB_KS_T] = 0;
    if (t.marks & TM_CHARGING) { t.marks &= ~TM_CHARGING; t.meter = -1; }
    return;
  }
  t.ab[AB_KS_ON] = 1;
  t.ab[AB_KS_BOSS] = boss.id;
  t.marks |= TM_CHARGING;
  t.aim = boss;
  t.angle = Math.atan2(boss.y - t.y, boss.x - t.x);
  const c = t.ab[AB_KS_T] + dt;
  if (c < KS_CHARGE) { t.ab[AB_KS_T] = c; t.meter = c / KS_CHARGE; return; }
  t.ab[AB_KS_T] = 0; t.meter = 0;
  // the Kill Shot: shove first (a Pin Down shove in the same instant would otherwise eat the 0.25 s gap)
  S.t = t; S.mark = ctx.beginShot(t); S.hits = 0; S.dmg = t.s.dmg; S.first = false; S.sweep = null;
  t.recoil = 1;
  ctx.fx.towerEvent(t, 'fire');
  shove(boss, KS_PUSH, ctx);
  boss.mark = S.mark;
  ctx.hurt(boss, t.s.dmg * KS_DMG, t, F_CRIT | F_FORCECRIT);
  S.hits++;
  pctHit(t, boss, KS_SHARE, ctx);
  drawBeam(t, t.x, t.y, boss.x, boss.y, ctx);
  ctx.fx.ability(KILLSHOT, t.x, t.y, boss.x, boss.y, boss.r, t);
  ctx.fx.text(boss.x, boss.y - 0.5, KS_TEXT, 'crit');
  ctx.fx.shake(0.4);
  sound(t, ctx);
  S.t = null;
}

// ---------------------------------------------------------------- the family
export const marksman = defineFamily('marksman', {
  // A. Lance: The line itself: longer, split, growing, aimed through the most enemies.
  A: [
    // Horizon: beams go on to the board edge (beamLen, fire). Its "8 per crossing" falloff is segment()'s
    // per-lane-crossing grouping with the tower's s.falloff (SPLASH_SOFTCAP = 8), used for every Marksman beam.
    tier(HORIZON, {}),
    tier(TRIDENT, {}),   // Trident: split at the first hit into three (fire)
    tier(MOMENTUM, {}),  // Momentum: +15% per kill along each line (segment())
    tier(LINEUP, {}),    // Line Up: densest of 8 candidate lines (lineUpPick)
    tier(STARBURST, {}), // Starburst: five lines, one reflection each, 10 segments (fire, line())
  ],
  // B. Executioner: Boss killer: slow, enormous hits that push big enemies back.
  B: [
    tier(HEAVY, {
      stats: (_t, s) => { s.rate *= HD_RATE; s.dmg *= HD_DMG; s.width *= HD_WIDTH; },
    }),
    tier(HEART, {
      stats: (_t, s) => { s.bigFirst = 1; },
    }),
    tier('marksman.executioner.3', {
      // Pin Down: large enemies and bosses hit are shoved back (shared budget), once per 1.5 s per enemy
      hit: (t, e, _taken, _crit, ctx) => {
        if (!e.alive || !(e.boss || e.r >= BIG_R)) return;
        if (ctx.time - e.pinAt < PD_CD) return;
        const x = e.x, y = e.y;
        const m = shove(e, e.boss ? PD_BOSS : PD_LARGE, ctx);
        if (m > 0) {
          e.pinAt = ctx.time;
          ctx.fx.ability('marksman.executioner.3', x, y, e.x, e.y, e.r, t);
        }
      },
    }),
    tier(NEEDLE, {
      // Needle Point: every hit ignores armour (the first enemy's forced crit is set by the fire function)
      preHit: (_t, _e, h) => { h.flags |= F_PIERCE; },
    }),
    tier(KILLSHOT, {
      step: killShotStep,
      picked: (t) => { t.ab[AB_KS_T] = 0; t.ab[AB_KS_ON] = 0; },
      // the card's "{10*dmg}" is a guaranteed crit: show the hit it really lands (a Kill Shot tower has no other
      // path to offer, so no other card is evaluated with this hook in place)
      cardVars: (_t, vars) => { if (vars.critMul > 0) vars.dmg *= vars.critMul; },
    }),
  ],
  // C. Painter: Support sniper: paints enemies for every tower, from anywhere on the map.
  C: [
    tier(PAINT, {
      hit: (t, e, _taken, _crit, ctx) => {
        if (!e.alive) return;
        if (hasTier(t, SWEEP)) expose(e, SW_EXPOSED, SW_DUR, ctx);
        else expose(e, PT_EXPOSED, PT_DUR, ctx);
      },
    }),
    tier(LONGWATCH, {
      stats: (t, s) => { lwRange.set(t, s.range); if (s.range < BOARD_DIAG) s.range = BOARD_DIAG; },
    }),
    tier(AFTERGLOW, {
      // scars are laid by the fire function and ticked in stepFamily; a sold tower takes its scars with it
      sold: (t, ctx) => { for (const s of fam(ctx).scars) if (s.live && s.src === t) dropScar(s, ctx); },
    }),
    tier(CATALYST, {
      // frozen enemies take x2 from this shot (the poison/burn burst is in hitOne)
      preHit: (_t, e, h, ctx) => { if (isFrozen(e, ctx.time)) h.dmg *= CA_FROZEN; },
    }),
    tier(SWEEP, { step: sweepStep, picked: (t) => { t.ab[AB_SW_LEFT] = 0; } }),
  ],
}, {
  fire: fireMarksman,
  stepFamily: (_dt, ctx) => tickScars(ctx),
});

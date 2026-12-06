// Plague abilities: three paths, 4 tiers each. Owner: the plague ability agent.
// Numbers come from the generated data (num()); the only literals here are tick lengths and buffer sizes.
//
// How the family is built (see FINAL.md "Plague" and BUILD_PLAN.md section 2):
//  - Throwing is the core fire (fireLob 'plague'); no tier changes the throw itself, so there is no family
//    `fire` hook and every Plague tower keeps lobbing globs whatever it owns (Miasma included: FINAL.md says
//    "as well as throwing", and section 7 records why the replacement-attack version was dropped).
//  - Pools stay the core's (landPool / zoneStep, MAX_ZONES 32 with same-tower recycling). Tiers make pools
//    bigger (Flood, Corpse Bloom), longer-lived (Flood, Corpse Bloom, Bog) or smarter (Creeping Slick, Bog);
//    none adds pools. Creeping Slick even merges a tower's pools, so the Flood path lowers the pool count.
//  - Everything that is not a pool lives in small capped lists in famState: carriers (5 per tower, 24 on the
//    board, each with one 'cloud' zone) and Miasma clouds (one 'miasma' zone per tower). Both are outside the
//    pool cap and are ticked here at 4 Hz on their own phase, so no step does all the queries at once.
//  - Statuses carried by the poison (Acid Bath -> Cracked, Build-up -> stronger Poisoned, Wither -> max health,
//    Delirium -> stumbleUntil) are applied by one 4 Hz sweep over the enemies, keyed on e.poisonSrc: "poisoned
//    by this tower" = this tower holds the enemy's (strongest) poison. One pass for the whole family.
//  - Spreading is bounded: carrier clouds poison at most 24 x 4 times a second board-wide, and Pandemic jumps
//    at most PANDEMIC_JUMPS_PER_STEP times per step (a jump needs a carrier death anyway).
import { MASTERY_GRADES, TRACK_STEP } from '../config';
import { EF_CARRIER } from '../data/marks';
import type { PathPoint, TowerId } from '../types';
import { F_DOT, PCT_HIT_MUL, ownHit, type AbilityCtx, type SimEnemy, type SimTower, type SimZone } from './api';
import { defineFamily, num, tier } from './define';
import { TIERS, type TierId } from '../data/abilities';
import { POISON_LINGER, crack, expose, isPoisoned, poison, pushLeft, slow } from './statuses';

const FAM: TowerId = 'plague';

/** Owns tier k (1-based) of path p (0..2). Local so this module does not import the registry (it imports us). */
const owns = (t: SimTower, p: 0 | 1 | 2, k: number): boolean => t.type === FAM && t.paths[p] >= k;

// ---------------------------------------------------------------- tier numbers (generated data)
const A1 = 'plague.carrier.1', A2 = 'plague.carrier.2', A3 = 'plague.carrier.3', A4 = 'plague.carrier.4';
const B1 = 'plague.flood.1', B2 = 'plague.flood.2', B3 = 'plague.flood.3', B4 = 'plague.flood.4';
const C1 = 'plague.corrosion.1', C2 = 'plague.corrosion.2', C3 = 'plague.corrosion.3', C4 = 'plague.corrosion.4';

/** A tier number that may not be in the data yet: its value there, else `dflt`. */
function numOr(id: TierId, key: string, dflt: number): number { const v = TIERS[id].numbers[key]; return typeof v === 'number' ? v : dflt; }

const PZ_EVERY = num(A1, 'every');
const PZ_DUR = num(A1, 'duration');
const PZ_R = num(A1, 'radius');
const PZ_MAX = num(A1, 'max_per_tower');
// carrier clouds poison at this multiple of the tower's poison (data key `poison_mul`, third balance pass)
const PZ_POISON = numOr(A1, 'poison_mul', 2);
const ROT_LINGER = num(A2, 'linger');
const DEL_CHANCE = num(A3, 'chance_per_s');
const DEL_DUR = num(A3, 'duration');
const DEL_IMMUNE = num(A3, 'immunity');
const PAN_RANGE = num(A4, 'jump_range');
const PAN_EXTRA = num(A4, 'extra_time');
const PAN_MAX = num(A4, 'max_per_tower');
const PAN_R = num(A4, 'radius');
// Pandemic: its carriers' clouds poison at this multiple (data key `poison_mul`; missing = Patient Zero's)
const PAN_POISON = numOr(A4, 'poison_mul', PZ_POISON);
// Patient Zero looks this far down its target list for a non-carrier (one more than its largest carrier cap)
const PZ_CANDIDATES = Math.max(PZ_MAX, PAN_MAX) + 1;
const FL_RATE = num(B1, 'rate_mul');
const FL_RADIUS = num(B1, 'radius_mul');
const FL_LIFE = num(B1, 'life_mul');
const FL_POISON = num(B1, 'poison_mul');
const CREEP_SPEED = num(B2, 'speed');
const BLOOM_R = num(B3, 'radius_per_kill');
const BLOOM_R_CAP = num(B3, 'radius_cap');
const BLOOM_LIFE = num(B3, 'life_per_kill');
const BLOOM_LIFE_CAP = num(B3, 'life_cap');
const BOG_SLOW = num(B4, 'slow');
const BOG_LIFE_CAP = num(B4, 'life_cap');
const ACID_CRACK = num(C1, 'cracked');
const ACID_SHIELD = num(C1, 'shield_mul');
// Acid Bath also Exposes (shared status, total cap +50%) while it holds; data key `exposed` (lead-approved proposal)
const ACID_EXPOSED = numOr(C1, 'exposed', 0.15);
const BUILD_PER_S = num(C2, 'per_second');
const BUILD_MAX = num(C2, 'max_mul');
const WITHER_PER_S = num(C3, 'per_second');
const WITHER_FLOOR = num(C3, 'floor');
const WITHER_FLOOR_BOSS = num(C3, 'floor_boss');
const MIASMA_R = num(C4, 'radius');
const MIASMA_POISON = num(C4, 'poison_mul');

// ---------------------------------------------------------------- engineering constants (not balance)
const TICK = 0.25;                 // status / cloud tick, as pools
const BOARD_CARRIERS = 24;         // FINAL.md limits: carriers 24 on the board
const PANDEMIC_JUMPS_PER_STEP = 8; // spreading budget per step (bounded work even if many carriers die at once)
const MAX_TRACKED_POOLS = 64;      // creeping/blooming pools remembered (MAX_ZONES is 32)
const LANE_SNAP = 0.75;            // a pool whose centre is this close to the lane crawls along it
const BOG_HOLD = 0.5;              // Bog keeps a busy pool alive this far ahead of now
const STATUS_HOLD = 0.5;           // Cracked from Acid Bath is refreshed for this long at every 4 Hz tick

const RETRY = 0.25;                // Patient Zero retries this often when it had no target or the board was full
// Delirium rolls at 4 Hz with the per-tick chance equivalent to 15% per second.
const DEL_TICK_CHANCE = 1 - Math.pow(1 - DEL_CHANCE, TICK);

// ---------------------------------------------------------------- per-tower ab slots
const AB_PZ_T = 0;                 // Patient Zero timer (s since the last infection)

// ---------------------------------------------------------------- per-game state
interface PlagueState {
  // carriers (parallel arrays, n used; swap-remove)
  n: number;
  cE: (SimEnemy | null)[]; cT: (SimTower | null)[]; cZ: (SimZone | null)[];
  cUntil: Float64Array; cNext: Float64Array;
  cR: Float64Array;                // cloud radius a synergy node gave the carrier (plagueInfect), 0 = the tier's carrier
  // Miasma clouds, one per tower
  mT: SimTower[]; mZ: SimZone[]; mNext: number[];
  // pools of Flood-2+ towers (registered at their first tick)
  pn: number; pZ: (SimZone | null)[]; pT: (SimTower | null)[]; pBorn: Float64Array;
  sweepT: number;                  // time of the next 4 Hz enemy sweep
  jumps: number; jumpsAt: number;  // Pandemic jumps this step
}
function mkState(): PlagueState {
  return {
    n: 0, cE: new Array(BOARD_CARRIERS).fill(null), cT: new Array(BOARD_CARRIERS).fill(null),
    cZ: new Array(BOARD_CARRIERS).fill(null), cUntil: new Float64Array(BOARD_CARRIERS), cNext: new Float64Array(BOARD_CARRIERS),
    cR: new Float64Array(BOARD_CARRIERS),
    mT: [], mZ: [], mNext: [],
    pn: 0, pZ: new Array(MAX_TRACKED_POOLS).fill(null), pT: new Array(MAX_TRACKED_POOLS).fill(null),
    pBorn: new Float64Array(MAX_TRACKED_POOLS),
    sweepT: 0, jumps: 0, jumpsAt: -1,
  };
}
const st = (ctx: AbilityCtx): PlagueState => ctx.famState(FAM, mkState);

/** Read-only view for tests and debugging (not used by the simulation). */
export function plagueState(ctx: AbilityCtx): Readonly<PlagueState> { return st(ctx); }

// module scratch (no allocation in hooks)
const qbuf: SimEnemy[] = [];
const tbuf: SimEnemy[] = [];
const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };

const lingerOf = (t: SimTower): number => t.s.linger ?? POISON_LINGER;

// ---------------------------------------------------------------- carriers (Patient Zero, Pandemic)
function carrierCount(S: PlagueState, t: SimTower): number {
  let k = 0;
  for (let i = 0; i < S.n; i++) if (S.cT[i] === t) k++;
  return k;
}
function carrierIndex(S: PlagueState, e: SimEnemy): number {
  for (let i = 0; i < S.n; i++) if (S.cE[i] === e) return i;
  return -1;
}
function removeCarrier(S: PlagueState, i: number, ctx: AbilityCtx): void {
  const e = S.cE[i];
  if (e) e.eflags &= ~EF_CARRIER;
  const z = S.cZ[i];
  if (z) ctx.removeZone(z);
  const j = --S.n;
  S.cE[i] = S.cE[j]; S.cT[i] = S.cT[j]; S.cZ[i] = S.cZ[j]; S.cUntil[i] = S.cUntil[j]; S.cNext[i] = S.cNext[j]; S.cR[i] = S.cR[j];
  S.cE[j] = null; S.cT[j] = null; S.cZ[j] = null; S.cR[j] = 0;
}
function cloudR(t: SimTower): number { return owns(t, 0, 4) ? PAN_R : PZ_R; }
/** Cloud radius of carrier i: the tier's, or for a Chem without Patient Zero the one its synergy node gave it. */
function carrierR(S: PlagueState, i: number): number { const t = S.cT[i]!; return S.cR[i] > 0 && !owns(t, 0, 1) ? S.cR[i] : cloudR(t); }
function placeCloud(z: SimZone, e: SimEnemy, t: SimTower): void {
  z.x = e.x; z.y = e.y; z.x1 = e.x; z.y1 = e.y; z.r = cloudR(t); z.r0 = z.r; z.follow = e;
}
/** Makes e a carrier of t (new entry, or reuses t's carrier with the least time left at its cap). `dur` and `r`:
 *  a synergy node's carrier (plagueInfect), which lasts `dur` and, on a Chem without the tier, has a cloud of r. */
function infect(S: PlagueState, t: SimTower, e: SimEnemy, ctx: AbilityCtx, dur = PZ_DUR, r = 0): boolean {
  const max = owns(t, 0, 4) ? PAN_MAX : PZ_MAX;
  let i = -1;
  if (carrierCount(S, t) >= max) {
    let best = Infinity;
    for (let k = 0; k < S.n; k++) if (S.cT[k] === t && S.cUntil[k] < best) { best = S.cUntil[k]; i = k; }
    const old = S.cE[i];
    if (old) old.eflags &= ~EF_CARRIER;
  } else {
    if (S.n >= BOARD_CARRIERS) return false;
    i = S.n++;
    const z = ctx.zone(t, 'cloud');
    z.born = ctx.time; z.until = Infinity; z.dps = 0; z.base = 0; z.tick = 0; z.d = -1; z.inside = 0; z.fam = FAM;
    S.cZ[i] = z; S.cT[i] = t;
  }
  S.cE[i] = e; S.cUntil[i] = ctx.time + dur; S.cNext[i] = ctx.time; S.cR[i] = r;
  e.eflags |= EF_CARRIER;
  placeCloud(S.cZ[i]!, e, t);
  if (r > 0) { const z = S.cZ[i]!; z.r = carrierR(S, i); z.r0 = z.r; }
  ctx.fx.ability(A1, t.x, t.y, e.x, e.y, S.cZ[i]!.r, t);
  ctx.towerSound(t, 'venom');
  return true;
}
/** Pandemic: the disease leaves the corpse of carrier i for the enemy furthest down the lane (highest d) within
 *  jump range, so chains move with the stream through the tower's range instead of drifting to the entrance. */
function jump(S: PlagueState, i: number, ctx: AbilityCtx): boolean {
  const e = S.cE[i]!, t = S.cT[i]!;
  const n = ctx.query(e.x, e.y, PAN_RANGE, true, qbuf);
  let best: SimEnemy | null = null, bd = -Infinity;
  for (let k = 0; k < n; k++) {
    const o = qbuf[k];
    if (o === e || !o.alive || o.eflags & EF_CARRIER) continue;
    if (o.d > bd) { bd = o.d; best = o; }
  }
  if (!best) return false;
  const left = Math.max(0, S.cUntil[i] - ctx.time);
  e.eflags &= ~EF_CARRIER;
  best.eflags |= EF_CARRIER;
  // time left + 3 s, but never more than a fresh carrier's 6 s + 3 s: a chain through a dense stream would
  // otherwise grow without end (each death adds 3 s) and one carrier would live for the whole wave
  S.cE[i] = best; S.cUntil[i] = ctx.time + Math.min(left + PAN_EXTRA, PZ_DUR + PAN_EXTRA);
  placeCloud(S.cZ[i]!, best, t);
  ctx.fx.ability(A4, e.x, e.y, best.x, best.y, PAN_R, t);
  return true;
}
function stepCarriers(S: PlagueState, ctx: AbilityCtx): void {
  const time = ctx.time;
  if (S.jumpsAt !== time) { S.jumpsAt = time; S.jumps = 0; }
  let i = 0;
  while (i < S.n) {
    const e = S.cE[i]!, t = S.cT[i]!;
    if (!owns(t, 0, 1) && !(S.cR[i] > 0)) { removeCarrier(S, i, ctx); continue; } // (a synergy node's carrier needs no tier)
    if (!e.alive) {
      // died (hp <= 0), not leaked: Pandemic passes it on, within the per-step budget
      if (e.hp <= 0 && owns(t, 0, 4) && S.jumps < PANDEMIC_JUMPS_PER_STEP && time < S.cUntil[i]) {
        S.jumps++;
        if (jump(S, i, ctx)) { i++; continue; }
      }
      removeCarrier(S, i, ctx); continue;
    }
    if (time >= S.cUntil[i]) { removeCarrier(S, i, ctx); continue; }
    const z = S.cZ[i]!;
    z.x = e.x; z.y = e.y; z.x1 = e.x; z.y1 = e.y;
    if (time >= S.cNext[i]) {
      S.cNext[i] = time + TICK;
      z.r = carrierR(S, i);
      const n = ctx.query(e.x, e.y, z.r, true, qbuf);
      const dps = owns(t, 0, 4) ? t.s.dmg * PAN_POISON : owns(t, 0, 1) ? t.s.dmg * PZ_POISON : t.s.dmg, lg = lingerOf(t);
      for (let k = 0; k < n; k++) poison(qbuf[k], dps, lg, t, ctx);
      z.inside = n;
    }
    i++;
  }
}
function dropCarriersOf(S: PlagueState, t: SimTower, ctx: AbilityCtx): void {
  let i = 0;
  while (i < S.n) { if (S.cT[i] === t) removeCarrier(S, i, ctx); else i++; }
}
/**
 * For synergy nodes (Outbreak Shot): makes e a carrier of the Chem t for `dur` seconds whether or not t owns
 * Patient Zero, inside the same limits (carriers per Chem with the one that ends first replaced, 24 on the board).
 * On a Chem without the tier the cloud has radius r and gives the Chem's own poison; with the tier its cloud, its
 * stronger poison and Pandemic's jump apply. An enemy that already carries for t carries on for at least `dur`.
 * False if e could not be infected (dead, another Chem's carrier, the board is full).
 */
export function plagueInfect(t: SimTower, e: SimEnemy, dur: number, r: number, ctx: AbilityCtx): boolean {
  if (!e.alive || t.type !== FAM) return false;
  const S = st(ctx);
  if (e.eflags & EF_CARRIER) {
    const i = carrierIndex(S, e);
    if (i < 0 || S.cT[i] !== t) return false;
    if (S.cUntil[i] < ctx.time + dur) S.cUntil[i] = ctx.time + dur;
    return true;
  }
  return infect(S, t, e, ctx, dur, r > 0 ? r : PZ_R);
}
/** The carriers a synergy node made for t end (its node was refunded, the machine sold or moved); on a Chem with
 *  Patient Zero they stay as the tier's own. */
export function plagueRelease(t: SimTower, ctx: AbilityCtx): void {
  const S = st(ctx), keep = owns(t, 0, 1);
  let i = 0;
  while (i < S.n) {
    if (S.cT[i] !== t || !(S.cR[i] > 0)) { i++; continue; }
    if (keep) { S.cR[i] = 0; i++; } else removeCarrier(S, i, ctx);
  }
}

// ---------------------------------------------------------------- Miasma
function trackRadiusMul(t: SimTower): number {
  // a machine's module has no Pool track: its core grades widen its pools (MASTERY_GRADES), and the cloud with them
  if (t.grade !== undefined && t.host && !t.host.legacy) { const g = MASTERY_GRADES.plague.radius; return g ? g[t.grade] ?? 1 : 1; }
  const s = TRACK_STEP.plague[2];
  return s.mode === 'mul' ? Math.pow(1 + s.step, t.lv[2]) : 1 + s.step * t.lv[2];
}
function miasmaIndex(S: PlagueState, t: SimTower): number {
  for (let i = 0; i < S.mT.length; i++) if (S.mT[i] === t) return i;
  return -1;
}
function ensureMiasma(S: PlagueState, t: SimTower, ctx: AbilityCtx): void {
  if (miasmaIndex(S, t) >= 0) return;
  const z = ctx.zone(t, 'miasma');
  z.x = t.x; z.y = t.y; z.x1 = t.x; z.y1 = t.y; z.r = MIASMA_R * trackRadiusMul(t); z.r0 = z.r;
  z.born = ctx.time; z.until = Infinity; z.dps = 0; z.base = 0; z.tick = 0; z.d = -1; z.follow = null; z.inside = 0; z.fam = FAM;
  S.mT.push(t); S.mZ.push(z); S.mNext.push(ctx.time);
  ctx.fx.ability(C4, t.x, t.y, t.x, t.y, z.r, t);
}
function removeMiasma(S: PlagueState, i: number, ctx: AbilityCtx): void {
  ctx.removeZone(S.mZ[i]);
  const j = S.mT.length - 1;
  S.mT[i] = S.mT[j]; S.mZ[i] = S.mZ[j]; S.mNext[i] = S.mNext[j];
  S.mT.pop(); S.mZ.pop(); S.mNext.pop();
}
function stepMiasma(S: PlagueState, ctx: AbilityCtx): void {
  const time = ctx.time;
  for (let i = 0; i < S.mT.length; i++) {
    if (time < S.mNext[i]) continue;
    S.mNext[i] = time + TICK;
    const t = S.mT[i], z = S.mZ[i];
    z.x = t.x; z.y = t.y; z.x1 = t.x; z.y1 = t.y;
    z.r = MIASMA_R * trackRadiusMul(t);
    const n = ctx.query(t.x, t.y, z.r, true, qbuf);
    const dps = t.s.dmg * MIASMA_POISON, lg = lingerOf(t);
    for (let k = 0; k < n; k++) poison(qbuf[k], dps, lg, t, ctx);
    z.inside = n;
  }
}
/** 4 Hz: create missing clouds, drop clouds of towers that are gone or lost the tier. */
function auditMiasma(S: PlagueState, ctx: AbilityCtx): void {
  let i = 0;
  while (i < S.mT.length) {
    const t = S.mT[i];
    if (!owns(t, 2, 4) || ctx.towers.indexOf(t) < 0) removeMiasma(S, i, ctx);
    else i++;
  }
  const towers = ctx.towers;
  for (let k = 0; k < towers.length; k++) {
    const t = towers[k];
    if (owns(t, 2, 4)) ensureMiasma(S, t, ctx);
  }
}

// ---------------------------------------------------------------- pools (Creeping Slick, Corpse Bloom)
function poolValid(S: PlagueState, i: number, time: number): boolean {
  const z = S.pZ[i];
  return !!z && z.kind === 'pool' && z.src === S.pT[i] && z.born === S.pBorn[i] && time < z.until;
}
function dropPool(S: PlagueState, i: number): void {
  const j = --S.pn;
  S.pZ[i] = S.pZ[j]; S.pT[i] = S.pT[j]; S.pBorn[i] = S.pBorn[j];
  S.pZ[j] = null; S.pT[j] = null;
}
/** Remembers a pool of a Flood-2+ tower at its first tick (core sets d = -1 on every new pool). */
function registerPool(S: PlagueState, t: SimTower, z: SimZone, ctx: AbilityCtx): void {
  if (z.d >= 0) {
    // already ours unless the core recycled it under us (then born differs: re-register below)
    for (let i = 0; i < S.pn; i++) if (S.pZ[i] === z) { if (S.pT[i] === t && S.pBorn[i] === z.born) return; dropPool(S, i); break; }
  }
  const d = ctx.nearestLane(z.x, z.y);
  if (ctx.near.dist > LANE_SNAP) return; // off the lane: stays put (re-checked next tick, rare)
  if (S.pn >= MAX_TRACKED_POOLS) return;
  z.d = d;
  const i = S.pn++;
  S.pZ[i] = z; S.pT[i] = t; S.pBorn[i] = z.born;
}
function stepPools(S: PlagueState, dt: number, ctx: AbilityCtx, merge: boolean): void {
  const time = ctx.time;
  let i = 0;
  while (i < S.pn) {
    if (!poolValid(S, i, time) || !owns(S.pT[i]!, 1, 2)) { dropPool(S, i); continue; }
    const z = S.pZ[i]!;
    if (z.d > 0) {
      z.d = Math.max(0, z.d - CREEP_SPEED * dt);
      const p = ctx.path.at(z.d, 0, pt);
      z.x = p.x; z.y = p.y; z.x1 = p.x; z.y1 = p.y;
    }
    i++;
  }
  if (!merge) return;
  // merge pools of the same tower that meet (one covers the other's centre): fewer, bigger pools
  for (let a = 0; a < S.pn; a++) {
    let za = S.pZ[a]!;
    for (let b = a + 1; b < S.pn; b++) {
      const zb = S.pZ[b]!;
      if (S.pT[a] !== S.pT[b]) continue;
      const dx = za.x - zb.x, dy = za.y - zb.y, rr = Math.max(za.r, zb.r);
      if (dx * dx + dy * dy > rr * rr) continue;
      const keep = za.r >= zb.r ? za : zb, gone = keep === za ? zb : za;
      if (gone.until > keep.until) keep.until = gone.until;
      if (gone.dps > keep.dps) keep.dps = gone.dps;
      if (gone.base > keep.base) keep.base = gone.base;
      if (gone.r0 > keep.r0) keep.r0 = gone.r0;
      gone.until = time; // the core removes it at its next zoneStep
      if (gone === za) { S.pZ[a] = zb; S.pBorn[a] = S.pBorn[b]; za = zb; }
      dropPool(S, b);
      b = a; // rescan the survivor against the rest
    }
  }
}

// ---------------------------------------------------------------- the 4 Hz status sweep over enemies
function sweep(ctx: AbilityCtx): void {
  const time = ctx.time;
  const list = ctx.enemies;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e.alive) continue;
    const t = e.poisonSrc;
    if (!t || t.type !== FAM || !isPoisoned(e, time)) continue;
    const p0 = t.paths[0], p2 = t.paths[2];
    if (p2 >= 1) {
      // Acid Bath: Cracked and Exposed while poisoned by it; shields take x2 from its poison (preHit)
      crack(e, ACID_CRACK, STATUS_HOLD, ctx);
      if (ACID_EXPOSED > 0) expose(e, ACID_EXPOSED, STATUS_HOLD, ctx);
      if (p2 >= 2) {
        // Build-up: +50% of the base per second poisoned, up to x4
        const mul = Math.min(BUILD_MAX, 1 + BUILD_PER_S * (time - e.poisonSince));
        poison(e, t.s.dmg * mul, 0, t, ctx);
      }
      if (p2 >= 3) {
        // Wither: max health shrinks by a share of its spawn value per second to a floor; health clamped
        const floor = e.maxHp0 * (e.boss ? WITHER_FLOOR_BOSS : WITHER_FLOOR);
        if (e.maxHp > floor) {
          // a percent-of-health effect: each tick's loss is at most PCT_HIT_MUL x the tower's own hit per tick
          const loss = Math.min(e.maxHp0 * WITHER_PER_S * TICK, PCT_HIT_MUL * ownHit(t) * TICK);
          const was = e.maxHp;
          e.maxHp = Math.max(floor, was - loss);
          // the enemy shrivels: its health goes down with its maximum, in proportion (clamping alone did nothing
          // to an enemy that was already hurt, which is every enemy a poison has touched)
          if (was > 0 && e.hp > 0) e.hp = Math.max(Math.min(e.hp, 1e-9), e.hp * (e.maxHp / was));
          if (e.hp > e.maxHp) e.hp = e.maxHp;
        }
      }
    }
    if (p0 >= 3 && !e.boss && !ctx.full) {
      // Delirium: sets stumbleUntil; the core walks it backwards (Shoved budget) while time < stumbleUntil
      const ready = e.stumbleUntil === 0 || time >= e.stumbleUntil + DEL_IMMUNE;
      if (ready && pushLeft(e) > 0 && ctx.rnd() < DEL_TICK_CHANCE) e.stumbleUntil = time + DEL_DUR;
    }
  }
}

// ---------------------------------------------------------------- family step
function stepFamily(dt: number, ctx: AbilityCtx): void {
  const S = st(ctx);
  if (S.n > 0) stepCarriers(S, ctx);
  const tick = ctx.time >= S.sweepT;
  if (tick) {
    S.sweepT = ctx.time + TICK;
    auditMiasma(S, ctx);
    sweep(ctx);
  }
  if (S.mT.length > 0) stepMiasma(S, ctx);
  if (S.pn > 0) stepPools(S, dt, ctx, tick);
}

// ---------------------------------------------------------------- tiers
export const plague = defineFamily('plague', {
  // A. Carrier: The disease: sick enemies carry the poison into the swarm.
  A: [
    // Patient Zero: The enemy it aims at becomes a carrier, poisoning everyone near it.
    tier(A1, {
      step(t, dt, ctx) {
        if (!ctx.waveActive) return;
        const v = t.ab[AB_PZ_T] + dt;
        t.ab[AB_PZ_T] = v;
        t.meter = v >= PZ_EVERY ? 1 : v / PZ_EVERY;
        if (v < PZ_EVERY) return;
        const S = st(ctx);
        // Carriers are chosen with 'last' targeting whatever the tower's mode: the most recently entered enemy in
        // range walks the whole range carrying its cloud. The first such enemy that is not a carrier yet; if every
        // candidate already carries, the best one that is ours is refreshed instead.
        const k = ctx.targets(t, PZ_CANDIDATES, tbuf, 'last');
        let done = false, own = -1;
        for (let j = 0; j < k; j++) {
          const e = tbuf[j];
          if (e.eflags & EF_CARRIER) {
            if (own < 0) { const ci = carrierIndex(S, e); if (ci >= 0 && S.cT[ci] === t) own = ci; }
            continue;
          }
          done = infect(S, t, e, ctx);
          break; // infected, or the board cap is reached
        }
        if (!done && own >= 0 && k > 0) { S.cUntil[own] = Math.max(S.cUntil[own], ctx.time + PZ_DUR); done = true; }
        t.ab[AB_PZ_T] = done ? 0 : PZ_EVERY - RETRY;
        if (done) t.meter = 0;
      },
      sold(t, ctx) { dropCarriersOf(st(ctx), t, ctx); },
    }),
    // Long Rot: Poison clings: enemies stay poisoned 8 s after leaving, not 2.
    tier(A2, {
      stats(_t, s) { s.linger = Math.max(s.linger ?? POISON_LINGER, ROT_LINGER); },
    }),
    // Delirium: Poisoned enemies stumble back up the lane now and then. (family sweep, keyed on poisonSrc)
    tier(A3, {}),
    // Pandemic (showpiece): Carriers that die pass the disease on; 5 carriers with bigger clouds. (stepCarriers)
    tier(A4, {}),
  ],
  // B. Flood: The ground: fewer, huge pools that crawl, grow and never dry.
  B: [
    // Flood: Throws 65% slower, but pools are twice as wide and last 3x longer.
    tier(B1, {
      stats(_t, s) { s.rate *= FL_RATE; s.radius *= FL_RADIUS; s.dur *= FL_LIFE; s.dmg *= FL_POISON; },
    }),
    // Creeping Slick: Pools crawl up the lane toward the oncoming swarm.
    tier(B2, {
      zoneTick(t, z, _hits, _n, ctx) { if (z.kind === 'pool') registerPool(st(ctx), t, z, ctx); },
    }),
    // Corpse Bloom: Each enemy that dies in its pools makes the pool grow and last longer. (family onDeath)
    tier(B3, {}, { listensDeaths: true }),
    // Bog (showpiece): Pools slow 35% and never dry up while an enemy stands in them.
    tier(B4, {
      zoneTick(t, z, hits, n, ctx) {
        if (z.kind !== 'pool') return;
        let inside = 0;
        for (let k = 0; k < n; k++) {
          const e = hits[k];
          if (!e.alive) continue;
          inside++;
          if (!ctx.full) slow(e, BOG_SLOW, TICK + 0.1, t, ctx);
        }
        z.inside = inside;
        if (inside > 0) {
          const u = Math.min(ctx.time + BOG_HOLD, z.born + BOG_LIFE_CAP);
          if (u > z.until) z.until = u;
        }
      },
    }),
  ],
  // C. Corrosion: The melt: strips armour, grows on bosses, and wraps the tower in fog.
  C: [
    // Acid Bath: Poisoned enemies lose all armour and their shields stop recharging. Cracked: family sweep.
    // Shields take x2 from its poison: its poison ticks (F_DOT) eat shield at double rate, health as normal.
    tier(C1, {
      preHit(_t, e, h) {
        if (!(h.flags & F_DOT) || !(e.shield > 0)) return;
        const half = e.shield / ACID_SHIELD; // poison that strips the whole shield at x2
        h.dmg = h.dmg <= half ? h.dmg * ACID_SHIELD : h.dmg + e.shield - half;
      },
    }),
    // Build-up: Poison grows the longer an enemy stays poisoned: up to 4x after 6 s. (family sweep)
    tier(C2, {}),
    // Wither: Poisoned enemies shrivel: max health drops to 60% (bosses 80%). (family sweep)
    tier(C3, {}),
    // Miasma (showpiece): It also wraps itself in a permanent toxic cloud that never dries.
    tier(C4, {
      built(t, ctx) { ensureMiasma(st(ctx), t, ctx); },
      picked(t, ctx) { ensureMiasma(st(ctx), t, ctx); },
      advanced(t, _from, ctx) { ensureMiasma(st(ctx), t, ctx); },
      sold(t, ctx) { const S = st(ctx); const i = miasmaIndex(S, t); if (i >= 0) removeMiasma(S, i, ctx); },
    }),
  ],
}, {
  stepFamily,
  // Corpse Bloom: every death inside a pool of a Corpse Bloom tower grows that pool.
  onDeath(e, _killer, ctx) {
    if (e.hp > 0) return; // leaked, not died
    const S = st(ctx);
    const time = ctx.time;
    for (let i = 0; i < S.pn; i++) {
      if (!poolValid(S, i, time)) continue;
      const t = S.pT[i]!;
      if (!owns(t, 1, 3)) continue;
      const z = S.pZ[i]!;
      const dx = e.x - z.x, dy = e.y - z.y, rr = z.r + e.r;
      if (dx * dx + dy * dy > rr * rr) continue;
      z.r = Math.min(z.r + BLOOM_R * z.r0, BLOOM_R_CAP * z.r0);
      const u = Math.min(z.until + BLOOM_LIFE, Math.max(z.until, time + BLOOM_LIFE_CAP));
      if (u > z.until) z.until = u;
      ctx.fx.ability(B3, e.x, e.y, e.x, e.y, z.r, t);
    }
  },
});

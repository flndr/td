// The nine shared statuses (FINAL.md section 3). The ONLY write path for status fields on enemies: families
// call these; nobody writes e.slow, e.exposed, ... directly. Reading the fields is fine anywhere.
// Owner: simulation core (bodies are a first implementation by the architect, written to the rules below and
// covered by tests/statuses.test.ts; the simulation-core agent owns and may refine them, keeping the signatures).
//
// Common rules
//  - Every status is a value plus an "until" game time; active while ctx.time < until.
//  - "Strongest wins": a stronger application replaces the value and its timer; an equal one extends the timer;
//    a weaker one is ignored while the stronger one lasts ("waits for the stronger to end").
//  - Live cap (ctx.full, 450 enemies alive): Slowed, Frozen and Shoved do nothing (slows are still recorded but
//    speedOf ignores them, as today); damage statuses keep working.
//  - Bosses: Slowed at half value unless the caller passes another boss factor (Anchor 0.75, Flash Freeze and
//    Standstill pulses 1.0), always under MAX_SLOW; never Frozen; Shoved budget 0.6 tiles; others full.
//  - No allocation; O(1) per call.
import { FREEZE_IMMUNE, FREEZE_TIME, MAX_SLOW } from '../config';
import type { PathPoint } from '../types';
import type { AbilityCtx, SimEnemy, SimTower } from './api';
import {
  SM_BURNING, SM_CHARGED, SM_CRACKED, SM_EXPOSED, SM_FROZEN, SM_GILDED, SM_POISONED, SM_SLIPPED, SM_SLOWED,
  SM_WITHERED, SM_CARRIER, EF_CARRIER, SM_SHOVED, SM_MARKED, EF_MARKED,
} from '../data/marks';

export const BIG_R = 0.2;             // "large" enemies (r >= 0.2)
export const EXPOSED_CAP = 0.5;
export const CRACKED_CAP = 1;
export const SHRED_CAP = 0.5;
export const BURN_TIME = 2;
export const BURN_CAP_PER_HIT = 3;    // a source's burn per second <= 3x its per-hit damage
export const PUSH_BUDGET_SMALL = 2.0;
export const PUSH_BUDGET_LARGE = 1.2;
export const PUSH_BUDGET_BOSS = 0.6;
export const PUSH_MAX = 1.0;          // one push moves at most this far
export const PUSH_GAP = 0.25;         // the same enemy is moved at most once per 0.25 s
export const GILD_CAP = 4;            // all Treasury kill-gold bonuses on one enemy together at most x4
export const CHARGE_JUMP_MUL = 1.5;
export const CHARGE_JUMP_CAP = 3.5;
export const POISON_LINGER = 2;
export const SHOVE_MARK = 0.15;       // SM_SHOVED shows this long after a push

const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };

// ---------------------------------------------------------------- Slowed
/** Slows e by `value` (0..1) for `dur` s. bossFactor scales the value on bosses (default 0.5). The result is
 *  capped at MAX_SLOW (0.85). src: the tower credited (Spreading Chill), or null. Strongest wins; equal extends. */
export function slow(e: SimEnemy, value: number, dur: number, src: SimTower | null, ctx: AbilityCtx, bossFactor = 0.5): void {
  if (e.boss) value *= bossFactor;
  if (value > MAX_SLOW) value = MAX_SLOW;
  if (!(value > 0)) return;
  const t = ctx.time;
  if (t >= e.slowUntil || value > e.slow) { e.slow = value; e.slowUntil = t + dur; e.slowSrc = src ? src.id : 0; }
  else if (value === e.slow && t + dur > e.slowUntil) e.slowUntil = t + dur;
}
/** Slowed or Frozen (every "slowed" check counts frozen enemies too). */
export function isSlowed(e: SimEnemy, time: number): boolean { return time < e.slowUntil || time < e.frozenUntil; }

// ---------------------------------------------------------------- Frozen
/** The one freeze gate: not a boss, not frozen, not within FREEZE_IMMUNE after the last thaw, not at the live
 *  cap. Freezes for FREEZE_TIME (1.5 s) and returns true, or returns false and changes nothing. */
export function freeze(e: SimEnemy, ctx: AbilityCtx): boolean {
  if (e.boss || ctx.full || !e.alive) return false;
  const t = ctx.time;
  if (e.frozenUntil > 0 && t < e.frozenUntil + FREEZE_IMMUNE) return false; // 0 = never frozen
  e.frozenUntil = t + FREEZE_TIME;
  return true;
}
export function isFrozen(e: SimEnemy, time: number): boolean { return time < e.frozenUntil; }
/** Ends a freeze now (Thermal Shock); the immunity starts now. */
export function thaw(e: SimEnemy, time: number): void { if (time < e.frozenUntil) e.frozenUntil = time > 0 ? time : 1e-9; } // 0 would read as never frozen

// ---------------------------------------------------------------- Poisoned
/** Poison `dps` per second through armour, lasting `linger` s after this call (refresh every touch: pools and
 *  clouds call it every tick). Strongest dps wins (and takes the credit); the timer takes the longest.
 *  poisonSince is set when a new poisoning starts (Build-up). */
export function poison(e: SimEnemy, dps: number, linger: number, src: SimTower | null, ctx: AbilityCtx): void {
  const t = ctx.time;
  const active = e.poison > 0 && t < e.poisonUntil;
  if (!active) { e.poisonSince = t; e.poison = 0; }
  if (dps >= e.poison) { e.poison = dps; e.poisonSrc = src; }
  if (e.poisonUntil < t + linger) e.poisonUntil = t + linger;
}
export function isPoisoned(e: SimEnemy, time: number): boolean { return e.poison > 0 && time < e.poisonUntil; }
/** Poison still to come: dps x seconds left (Incendiary, Catalyst detonate it x1.5). */
export function poisonLeft(e: SimEnemy, time: number): number { return isPoisoned(e, time) ? e.poison * (e.poisonUntil - time) : 0; }

// ---------------------------------------------------------------- Burning
/** Burning: `dps` per second through armour for BURN_TIME (2 s), refreshed by every application. A source's
 *  dps is capped at 3x `perHit` (that tower's per-hit damage). Strongest wins. Ticked by the core next to poison. */
export function burn(e: SimEnemy, dps: number, perHit: number, src: SimTower | null, ctx: AbilityCtx): void {
  const cap = BURN_CAP_PER_HIT * perHit;
  if (dps > cap) dps = cap;
  if (!(dps > 0)) return;
  const t = ctx.time;
  if (t >= e.burnUntil || dps >= e.burn) { e.burn = dps; e.burnSrc = src; }
  e.burnUntil = t + BURN_TIME;
}
export function isBurning(e: SimEnemy, time: number): boolean { return e.burn > 0 && time < e.burnUntil; }
export function burnLeft(e: SimEnemy, time: number): number { return isBurning(e, time) ? e.burn * (e.burnUntil - time) : 0; }

// ---------------------------------------------------------------- Exposed
/** Exposed: takes x(1 + value) from everything (applied in hurt() after crit, before armour). Cap +50%.
 *  Strongest wins, never adds; equal extends; weaker waits. Full value on bosses. */
export function expose(e: SimEnemy, value: number, dur: number, ctx: AbilityCtx): void {
  if (value > EXPOSED_CAP) value = EXPOSED_CAP;
  const t = ctx.time;
  if (t >= e.exposedUntil || value > e.exposed) { e.exposed = value; e.exposedUntil = t + dur; }
  else if (value === e.exposed && t + dur > e.exposedUntil) e.exposedUntil = t + dur;
}
/** Damage multiplier from Exposed right now. */
export function exposedMul(e: SimEnemy, time: number): number { return time < e.exposedUntil ? 1 + e.exposed : 1; }

// ---------------------------------------------------------------- Cracked
/** Cracked: armour counts x(1 - value); shields do not regenerate while cracked. Strongest wins (highest
 *  value); equal extends. Cap 100%. */
export function crack(e: SimEnemy, value: number, dur: number, ctx: AbilityCtx): void {
  if (value > CRACKED_CAP) value = CRACKED_CAP;
  const t = ctx.time;
  if (t >= e.crackedUntil || value > e.cracked) { e.cracked = value; e.crackedUntil = t + dur; }
  else if (value === e.cracked && t + dur > e.crackedUntil) e.crackedUntil = t + dur;
}
/** Shred: adds `step` to the current Cracked up to `cap` (50%), lasting `dur` after this hit. Never lowers a
 *  stronger crack from another source. */
export function shred(e: SimEnemy, step: number, cap: number, dur: number, ctx: AbilityCtx): void {
  const t = ctx.time;
  const cur = t < e.crackedUntil ? e.cracked : 0;
  if (cur >= cap) { if (cur === cap && e.crackedUntil < t + dur) e.crackedUntil = t + dur; return; }
  e.cracked = Math.min(cap, cur + step);
  e.crackedUntil = t + dur;
}
/** Armour that still counts right now. */
export function armorNow(e: SimEnemy, time: number): number { return time < e.crackedUntil ? e.armor * (1 - e.cracked) : e.armor; }
export function isCracked(e: SimEnemy, time: number): boolean { return time < e.crackedUntil && e.cracked > 0; }

// ---------------------------------------------------------------- Shoved
export function pushBudget(e: SimEnemy): number {
  return e.boss ? PUSH_BUDGET_BOSS : e.r >= BIG_R ? PUSH_BUDGET_LARGE : PUSH_BUDGET_SMALL;
}
/** Pushes e back up the lane by `dist` tiles (positive = toward the entrance; negative values do nothing: no
 *  ability moves an enemy toward the exit). Clamped to PUSH_MAX, the remaining lifetime budget and the lane
 *  start; at most one push per PUSH_GAP s per enemy (later pushes in that window are dropped); nothing at the
 *  live cap. Updates d and position. Returns the distance actually moved. Callers pass the per-ability boss
 *  values themselves (e.g. Shockwave bosses 0.05). Delirium's walking backwards also draws from this budget. */
export function shove(e: SimEnemy, dist: number, ctx: AbilityCtx): number {
  if (!(dist > 0) || ctx.full || !e.alive) return 0;
  const t = ctx.time;
  if (t - e.pushAt < PUSH_GAP) return 0;
  const m = Math.min(dist, PUSH_MAX, pushBudget(e) - e.pushed, e.d);
  if (!(m > 0)) return 0;
  e.d -= m;
  e.pushed += m;
  e.pushAt = t;
  const p = ctx.path.at(e.d, e.off, pt);
  e.x = p.x; e.y = p.y; e.hx = p.hx; e.hy = p.hy;
  return m;
}
export function pushLeft(e: SimEnemy): number { return Math.max(0, pushBudget(e) - e.pushed); }

// ---------------------------------------------------------------- Gilded
/** Gilded: kill gold x(1 + value). Strongest wins between gild sources; equal extends. */
export function gild(e: SimEnemy, value: number, dur: number, ctx: AbilityCtx): void {
  const t = ctx.time;
  if (t >= e.gildedUntil || value > e.gilded) { e.gilded = value; e.gildedUntil = t + dur; }
  else if (value === e.gilded && t + dur > e.gildedUntil) e.gildedUntil = t + dur;
}
/** Treasury-ability kill-gold multiplier for e: (1 + gilded) x toll, capped at GILD_CAP (x4). `toll` is the
 *  Toll Booth multiplier where it died (1 = none). The run perk Bounty and the Treasury Bounty track apply
 *  outside this cap (the core multiplies them separately). */
export function killGoldMul(e: SimEnemy, toll: number, time: number): number {
  const g = time < e.gildedUntil ? 1 + e.gilded : 1;
  const m = g * toll;
  const cap = GILD_CAP - e.shakePaid; // Shakedown's share already paid counts toward the x4
  return m > cap ? (cap > 1 ? cap : 1) : m;
}

// ---------------------------------------------------------------- Charged
/** Charged for `dur` s (timer refresh only). src: the Static Charge storm (its arcs are credited to it). */
export function charge(e: SimEnemy, dur: number, src: SimTower | null, ctx: AbilityCtx): void {
  const until = ctx.time + dur;
  if (until > e.chargedUntil) e.chargedUntil = until;
  if (src) e.chargeSrc = src.id;
}
export function isCharged(e: SimEnemy, time: number): boolean { return time < e.chargedUntil; }
/** A storm's jump reach to e: jump x1.5 (cap 3.5) if Charged. */
export function jumpTo(e: SimEnemy, jump: number, time: number): number {
  return time < e.chargedUntil ? Math.min(CHARGE_JUMP_CAP, Math.max(jump, jump * CHARGE_JUMP_MUL)) : jump;
}

// ---------------------------------------------------------------- spawn defaults and drawing
/** Neutral values for every status/ability field of a new enemy (the core calls this in spawnEnemy). */
export function resetStatuses(e: SimEnemy): void {
  e.slowSrc = 0; e.poisonSince = -1; e.burn = 0; e.burnUntil = 0; e.burnSrc = null;
  e.exposed = 0; e.exposedUntil = 0; e.cracked = 0; e.crackedUntil = 0; e.pushed = 0; e.pushAt = -99;
  e.gilded = 0; e.gildedUntil = 0; e.chargedUntil = 0; e.chargeSrc = 0;
  e.maxHp0 = e.maxHp; e.stumbleUntil = 0; e.shakePaid = 0; e.pinAt = -99; e.eflags = 0; e.marks = 0;
}

/** SM_* bits for drawing; the core calls this once per step per enemy (cheap). */
export function statusMarks(e: SimEnemy, t: number): number {
  let m = 0;
  if (t < e.slowUntil) m |= SM_SLOWED;
  if (t < e.frozenUntil) m |= SM_FROZEN;
  if (e.poison > 0 && t < e.poisonUntil) m |= SM_POISONED;
  if (e.burn > 0 && t < e.burnUntil) m |= SM_BURNING;
  if (t < e.exposedUntil) m |= SM_EXPOSED;
  if (t < e.crackedUntil && e.cracked > 0) m |= SM_CRACKED;
  if (t - e.pushAt < SHOVE_MARK) m |= SM_SHOVED;
  if (e.pushed >= pushBudget(e) - 1e-6) m |= SM_SLIPPED;
  if (t < e.gildedUntil) m |= SM_GILDED;
  if (t < e.chargedUntil) m |= SM_CHARGED;
  if (e.eflags & EF_CARRIER) m |= SM_CARRIER;
  if (e.maxHp < e.maxHp0) m |= SM_WITHERED;
  if (e.eflags & EF_MARKED) m |= SM_MARKED;
  return m;
}

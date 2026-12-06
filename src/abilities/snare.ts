// Snare abilities: three paths, 5 tiers each. Owner: the snare ability agent.
//
// How it is built
//  - The family `fire` hook replaces the core fireCryo for a Snare owning >= 1 tier. It is fireCryo extended:
//    one pulse hits every enemy in the field with slow + damage (crowd falloff from s.falloff), then the tiers
//    add to that same loop (freeze pulses, heat pulse, Exposed, Anchor, Undertow / Gather shoves, Long Throw
//    centre, Riptide launch). No per-tier `pulse` hooks: the whole pulse is one loop over one query.
//  - Every slow, freeze, thaw, expose and shove goes through statuses.ts, so the shared guarantees hold by
//    construction: Frozen 1.5 s then 1.5 s immune and never bosses (freeze()), slows capped at MAX_SLOW and
//    halved on bosses unless a tier names another factor (slow()), lifetime push budget, one push per 0.25 s,
//    never toward the exit (shove()), and nothing of the three while ctx.full (the live cap).
//  - Damage: only ctx.hurt. Pulse hits are area hits (F_AREA, as the core pulse): every enemy in the field,
//    limited by crowd falloff, not by the 48-hit cap. Death-queue effects (Shatter burst, Spreading Chill)
//    begin a shot of their own, use F_NOHOOK and stop at 48 hits (ctx.canHit()).
//  - No allocation per call: module-level buffers; per-game state (Riptide waves, Shatter refresh) in
//    ctx.famState('snare').
//
// Things the simulation core must do for two tiers (see the report / exports below):
//  - Shatter (snare.frost.3): hurt() doubles damage on Frozen enemies flagged EF_IN_SHATTER. This module keeps
//    the flag (set at freeze, refreshed at 4 Hz in stepFamily, cleared when not frozen inside a Shatter field).
//  - Shared Chill (snare.brittle.5): the aura sets `chillSrc` on carriers; hurt() must call
//    `sharedChillHit(src, e, ctx)` (exported here) after a hit by a carrier.
import { FREEZE_TIME, SPLASH_SOFTCAP } from '../config';
import { EF_FAMILY, EF_IN_SHATTER, TM_CHILLED, TM_COOLED } from '../data/marks';
import type { PathPoint } from '../types';
import type { SoundName } from '../audio';
import { fireSound, procSound } from '../audio-map';
import { AGE_IDS } from '../data/ages';
import { F_AREA, F_CRIT, F_NOHOOK, PCT_HIT_MUL, ownHit, F_QUIET, type AbilityCtx, type SimEnemy, type SimTower, type SimZone } from './api';
import { defineFamily, num, tier } from './define';
import { TIERS } from '../data/abilities';
import {
  BIG_R, PUSH_GAP, expose, freeze, isFrozen, isSlowed, pushLeft, shove, slow, thaw,
} from './statuses';

// ---------------------------------------------------------------- numbers (generated data)
const FF_EVERY = num('snare.frost.1', 'every');
const RP_RANGE = num('snare.frost.2', 'range_mul');
const RP_RATE = num('snare.frost.2', 'rate_mul');
const RP_DMG = num('snare.frost.2', 'damage_mul');
const SH_MUL = num('snare.frost.3', 'damage_mul');
/** Shatter on enemies slowed by this Snare inside its field (third balance pass). Read from the data when it has
 *  the key; the default is the value the balance report names. */
const SH_SLOWED_RAW = TIERS['snare.frost.3'].numbers.slowed_mul;
const SH_SLOWED = typeof SH_SLOWED_RAW === 'number' ? SH_SLOWED_RAW : 1.25;
const SH_BURST = num('snare.frost.3', 'burst');
const SH_R = num('snare.frost.3', 'burst_radius');
const TS_EVERY = num('snare.frost.4', 'every');
const TS_MUL = num('snare.frost.4', 'damage_mul');
const SS_EVERY = num('snare.frost.5', 'every');
const SS_RANGE = num('snare.frost.5', 'range_mul');
const BR_EXPOSED = num('snare.brittle.1', 'exposed');
const WF_RANGE = num('snare.brittle.2', 'range_mul');
const WF_DMG = num('snare.brittle.2', 'damage_mul');
const CH_REACH = num('snare.brittle.3', 'reach');
const CH_RATE = num('snare.brittle.3', 'rate_mul');
const AN_BOSS = num('snare.brittle.4', 'boss_slow_share');
const AN_MUL = num('snare.brittle.4', 'damage_mul_large');
const SC_REACH = num('snare.brittle.5', 'reach');
const SC_TIME = num('snare.brittle.5', 'slow_time');
const UT_PUSH = num('snare.tide.1', 'push');
const LT_REACH = num('snare.tide.2', 'reach_mul');
const LT_FIELD = num('snare.tide.2', 'field_mul');
const GA_PULL = num('snare.tide.3', 'pull');
const GA_OFF = num('snare.tide.3', 'offset_mul');
const SP_R = num('snare.tide.4', 'radius');
const SP_DMG = num('snare.tide.4', 'damage_share');
const RT_EVERY = num('snare.tide.5', 'every');
const RT_LEN = num('snare.tide.5', 'length');
const RT_PUSH = num('snare.tide.5', 'push');
const RT_PUSH_BOSS = num('snare.tide.5', 'push_boss');
const RT_SLOW = num('snare.tide.5', 'slow');
const RT_SLOW_TIME = num('snare.tide.5', 'slow_time');
/** Riptide wave speed, tiles/s. In the rule text ("at 6 tiles/s") but not in the tier's numbers; see report. */
export const RT_SPEED = 6;

// ---------------------------------------------------------------- engine constants (not balance)
const BOSS_SLOW = 0.5;          // the shared default boss share of a slow (statuses.slow)
const SHATTER_TICK = 0.25;      // EF_IN_SHATTER refresh interval
const MAX_WAVES = 6;            // Riptide waves alive board-wide at once (later launches wait for the next pulse)
const TIMER_EPS = 1e-6;         // float slack for timers
const LOUD_HITS = 4;            // hits after the 4th of one pulse are quiet (as the core pulse)
const ANCHOR_FX = 3;            // Anchor chain effects per pulse
// Riptide marks which wave already passed an enemy in the family's three reserved eflags bits (gen 1..7).
const GEN_SHIFT = Math.round(Math.log2(EF_FAMILY.snare));
const GEN_MASK = 7 << GEN_SHIFT;

/** Pulse sound per form age, built once (fireSound builds a string per call). */
const PULSE_SND: SoundName[] = AGE_IDS.map((a) => fireSound('snare', a));
/** In-combat ability sounds (ability / ability_big are for taking a pick, never for combat). */
const PROC: SoundName = procSound(false), PROC_BIG: SoundName = procSound(true);

// ---------------------------------------------------------------- t.ab slots
const S_FF = 0;      // Flash Freeze timer (s, while a wave is on the board)
const S_SS = 1;      // Standstill timer
const S_RIP = 2;     // Riptide timer
const S_PULSES = 3;  // pulses fired (Thermal Shock counter; survives age steps)
// slot 4 is unused (was the sound gate, now ctx.towerSound)
const S_DC = 5;      // lane distance nearest the tower + 1 (0 = not computed yet)
const S_FX = 6;      // centre of the last field (Long Throw), x
const S_FY = 7;      //   y
const S_FSET = 8;    // 1 once S_FX/S_FY hold a thrown field

// ---------------------------------------------------------------- scratch (module level, allocated once)
const pb: SimEnemy[] = new Array<SimEnemy>(1024);   // the pulse
const tb: SimEnemy[] = new Array<SimEnemy>(4);      // Long Throw target
const db: SimEnemy[] = new Array<SimEnemy>(1024);   // death queue effects
const sb: SimEnemy[] = new Array<SimEnemy>(1024);   // stepFamily (Shatter refresh)
const pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
const pt2: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };

// ---------------------------------------------------------------- per-game state
interface Wave { t: SimTower | null; front: number; start: number; end: number; gen: number; z: SimZone | null }
interface SnareState { waves: Wave[]; active: number; acc: number; flagged: boolean }
function initState(): SnareState {
  const waves: Wave[] = [];
  for (let i = 0; i < MAX_WAVES; i++) waves.push({ t: null, front: 0, start: 0, end: 0, gen: 0, z: null });
  return { waves, active: 0, acc: 0, flagged: false };
}
function state(ctx: AbilityCtx): SnareState { return ctx.famState('snare', initState); }

// ---------------------------------------------------------------- helpers
/** The pulse sound of the tower's form (as the core pulse), or an ability sound; ctx.towerSound keeps one per
 *  tower per 60 ms. */
function sound(t: SimTower, ctx: AbilityCtx, name: SoundName | null): void {
  ctx.towerSound(t, name ?? PULSE_SND[t.age]);
}

/** Lane distance nearest the tower (cached: towers do not move). */
function laneD(t: SimTower, ctx: AbilityCtx): number {
  const c = t.ab[S_DC];
  if (c > 0) return c - 1;
  const d = ctx.nearestLane(t.x, t.y);
  t.ab[S_DC] = d + 1;
  return d;
}

/** Radius of the tower's normal field (Long Throw: range x0.65 of the range before its x2 reach). */
function fieldR(t: SimTower): number {
  return t.paths[2] >= 2 ? t.s.range * LT_FIELD / LT_REACH : t.s.range;
}
function fieldX(t: SimTower): number { return t.paths[2] >= 2 && t.ab[S_FSET] === 1 ? t.ab[S_FX] : t.x; }
function fieldY(t: SimTower): number { return t.paths[2] >= 2 && t.ab[S_FSET] === 1 ? t.ab[S_FY] : t.y; }

/** Counts an "every N s" timer while a wave is on the board; shows it on the base arc. */
function timer(t: SimTower, slot: number, every: number, dt: number, ctx: AbilityCtx): void {
  const ab = t.ab;
  if (ctx.waveActive && ab[slot] < every) {
    const v = ab[slot] + dt;
    ab[slot] = v >= every - TIMER_EPS ? every : v;  // 1/60 steps do not add up to 6 exactly
  }
  t.meter = ab[slot] / every;
}

/** Base arc after a timer was spent in a pulse (the step hooks keep it up to date otherwise). */
function showMeter(t: SimTower): void {
  const p = t.paths, ab = t.ab;
  if (p[0] >= 5) t.meter = ab[S_SS] / SS_EVERY;
  else if (p[0] >= 1) t.meter = ab[S_FF] / FF_EVERY;
}

function markShatter(e: SimEnemy, ctx: AbilityCtx): void {
  e.eflags |= EF_IN_SHATTER;
  state(ctx).flagged = true;
}

// ---------------------------------------------------------------- the pulse (family fire)
function fire(t: SimTower, ctx: AbilityCtx): boolean {
  ctx.beginShot(t);
  const s = t.s, ab = t.ab, time = ctx.time, p = t.paths;
  const lt = p[2] >= 2;
  const pulses = ab[S_PULSES] + 1;
  const heat = p[0] >= 4 && pulses % TS_EVERY === 0;
  const still = !heat && p[0] >= 5 && ab[S_SS] >= SS_EVERY;
  const flash = !heat && !still && p[0] >= 1 && ab[S_FF] >= FF_EVERY;

  // the field: around the tower, or thrown onto a target (Long Throw)
  let cx = t.x, cy = t.y, r = s.range, dc: number;
  let aim: SimEnemy | null = null;
  if (lt) {
    if (ctx.targets(t, 1, tb) === 0) return false;
    aim = tb[0];
    cx = aim.x; cy = aim.y; r = fieldR(t); dc = aim.d;
  } else dc = -1;
  let n: number;
  if (still) { r *= SS_RANGE; n = ctx.query(cx, cy, r, true, pb); }
  else if (lt) n = ctx.query(cx, cy, r, true, pb);
  else n = ctx.inRange(t, pb);
  if (n === 0) return false;
  if (!lt && p[2] >= 3) dc = laneD(t, ctx);

  ab[S_PULSES] = pulses;
  if (still) ab[S_SS] = 0;
  if (flash) ab[S_FF] = 0;
  if (lt) { ab[S_FX] = cx; ab[S_FY] = cy; ab[S_FSET] = 1; }

  const freezeAll = still || flash;
  const deep = ctx.mods.t.snare.freeze;
  const brittle = p[1] >= 1, anchor = p[1] >= 4, shatter = p[0] >= 3;
  const push = p[2] >= 1 ? UT_PUSH : 0, gather = p[2] >= 3;
  const soft = s.falloff ?? SPLASH_SOFTCAP;
  const f = n <= soft ? 1 : Math.sqrt(soft / n);
  // bosses: Flash Freeze and Standstill pulses give the full slow, Anchor 75%, otherwise the shared half
  const bossF = freezeAll ? 1 : anchor ? AN_BOSS : BOSS_SLOW;
  let chains = 0;

  for (let k = 0; k < n; k++) {
    const e = pb[k];
    if (!e.alive) continue;
    const big = e.boss || e.r >= BIG_R;
    let dmg = s.dmg * (anchor && big ? AN_MUL : f);
    if (heat) {
      // Thermal Shock: no slow, no freeze; x5 to Slowed or Frozen and their freeze ends (immunity starts)
      if (isSlowed(e, time)) { dmg *= TS_MUL; thaw(e, time); }
    } else {
      const dur = still && e.boss ? FREEZE_TIME : s.dur;
      slow(e, s.slow, dur, t, ctx, bossF);
      if (shatter && e.slowSrc === t.id && time < e.slowUntil && !(e.eflags & EF_IN_SHATTER)) markShatter(e, ctx);
      if (brittle) expose(e, BR_EXPOSED, dur, ctx);
      if (freezeAll) { if (freeze(e, ctx) && shatter) markShatter(e, ctx); }
      else if (deep > 0 && !e.boss && ctx.rnd() < deep && freeze(e, ctx) && shatter) markShatter(e, ctx);
    }
    // Undertow / Gather: one shove per enemy per pulse (shoves within 0.25 s would be dropped anyway)
    if (!e.boss && (push > 0 || gather)) {
      let dist = push;
      const ahead = gather && e.d > dc;
      if (ahead) { const g = Math.min(GA_PULL, e.d - dc); if (g > dist) dist = g; }
      if (ahead) {
        const off = e.off;
        e.off = off * GA_OFF;          // knot: halve the lateral offset, only if the pull actually moved it
        if (shove(e, dist, ctx) === 0) e.off = off;
      } else shove(e, dist, ctx);
    }
    if (anchor && big && chains < ANCHOR_FX) { chains++; ctx.fx.ability('snare.brittle.4', t.x, t.y, e.x, e.y, 0, t); }
    // a pulse is an area hit like the core's (F_AREA): crowd falloff limits it, not the 48-hit cap
    ctx.hurt(e, dmg, t, F_CRIT | F_AREA | (k < LOUD_HITS ? 0 : F_QUIET));
  }

  // tower visuals
  const a = aim ?? pb[0];
  t.aim = a;
  t.angle = Math.atan2(a.y - t.y, a.x - t.x);
  t.recoil = 1;
  ctx.fx.towerEvent(t, 'fire');
  ctx.fx.ring(cx, cy, r, t.def.color);
  if (lt) ctx.fx.ability('snare.tide.2', t.x, t.y, cx, cy, r, t);
  if (still) ctx.fx.ability('snare.frost.5', cx, cy, cx, cy, r, t);
  else if (flash) ctx.fx.ability('snare.frost.1', cx, cy, cx, cy, r, t);
  else if (heat) ctx.fx.ability('snare.frost.4', cx, cy, cx, cy, r, t);
  if (gather) ctx.fx.ability('snare.tide.3', cx, cy, cx, cy, r, t);
  else if (push > 0) ctx.fx.ability('snare.tide.1', cx, cy, cx, cy, r, t);
  if (still || flash) showMeter(t);
  if (p[0] >= 4) { t.pipsMax = TS_EVERY; t.pips = pulses % TS_EVERY; }
  sound(t, ctx, still ? PROC_BIG : flash || heat ? PROC : null);

  // Riptide: launched by the first pulse after its timer is ready, from the downstream edge of the field
  if (p[2] >= 5 && ab[S_RIP] >= RT_EVERY) {
    const d0 = dc >= 0 ? dc : laneD(t, ctx);
    if (launchWave(t, Math.min(ctx.path.len, d0 + fieldR(t)), ctx)) { ab[S_RIP] = 0; t.meter = 0; }
  }
  return true;
}

// ---------------------------------------------------------------- Riptide waves
function launchWave(t: SimTower, start: number, ctx: AbilityCtx): boolean {
  const st = state(ctx);
  if (st.active >= MAX_WAVES) return false;
  let used = 0;
  let w: Wave | null = null;
  for (let i = 0; i < st.waves.length; i++) { const x = st.waves[i]; if (x.t) used |= 1 << x.gen; else if (!w) w = x; }
  if (!w) return false;
  let gen = 1;
  while (used & (1 << gen)) gen++;     // <= MAX_WAVES active, so a free gen in 1..7 exists
  // forget which enemies an earlier wave with this gen passed
  const g = gen << GEN_SHIFT;
  const list = ctx.enemies;
  for (let i = 0; i < list.length; i++) if ((list[i].eflags & GEN_MASK) === g) list[i].eflags &= ~GEN_MASK;
  w.t = t; w.gen = gen; w.start = start; w.front = start; w.end = Math.max(0, start - RT_LEN);
  const z = ctx.zone(t, 'wave');
  ctx.path.at(start, 0, pt);
  ctx.path.at(w.end, 0, pt2);
  z.x = pt.x; z.y = pt.y; z.x1 = pt.x; z.y1 = pt.y; z.r = 0.5; z.d = start; z.r0 = 0.5;
  z.born = ctx.time; z.until = ctx.time + (start - w.end) / RT_SPEED;
  w.z = z;
  st.active++;
  ctx.fx.ability('snare.tide.5', pt.x, pt.y, pt2.x, pt2.y, start - w.end, t);
  sound(t, ctx, PROC_BIG);
  return true;
}

function endWave(st: SnareState, w: Wave, ctx: AbilityCtx): void {
  if (w.z) ctx.removeZone(w.z);
  w.z = null; w.t = null; st.active--;
}

function stepWaves(st: SnareState, dt: number, ctx: AbilityCtx): void {
  const list = ctx.enemies, time = ctx.time;
  for (let wi = 0; wi < st.waves.length; wi++) {
    const w = st.waves[wi];
    const t = w.t;
    if (!t) continue;
    const nf = Math.max(w.end, w.front - RT_SPEED * dt);
    w.front = nf;
    const g = w.gen << GEN_SHIFT;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.d < nf || e.d > w.start || (e.eflags & GEN_MASK) === g) continue;
      slow(e, RT_SLOW, RT_SLOW_TIME, t, ctx);
      const m = shove(e, e.boss ? RT_PUSH_BOSS : RT_PUSH, ctx);
      // passed once: retry next step only when the shove was dropped by the 0.25 s gap of another push
      const gapped = m === 0 && !ctx.full && pushLeft(e) > 0 && e.d > 0 && time - e.pushAt < PUSH_GAP;
      if (!gapped) e.eflags = (e.eflags & ~GEN_MASK) | g;
    }
    if (w.z) {
      ctx.path.at(nf, 0, pt);
      w.z.x = pt.x; w.z.y = pt.y; w.z.d = nf;
    }
    if (nf <= w.end) endWave(st, w, ctx);
  }
}

// ---------------------------------------------------------------- Shatter
/** Re-marks EF_IN_SHATTER: Frozen enemies inside the field of a Snare with Shatter. */
function refreshShatter(st: SnareState, ctx: AbilityCtx): void {
  const list = ctx.enemies, time = ctx.time;
  if (st.flagged) {
    for (let i = 0; i < list.length; i++) list[i].eflags &= ~EF_IN_SHATTER;
    st.flagged = false;
  }
  const towers = ctx.towers;
  for (let i = 0; i < towers.length; i++) {
    const t = towers[i];
    if (t.type !== 'snare' || t.paths[0] < 3) continue;
    const n = ctx.query(fieldX(t), fieldY(t), fieldR(t), true, sb);
    for (let k = 0; k < n; k++) {
      const e = sb[k];
      // frozen by anything, or slowed by this Snare (Shatter's slowed multiplier)
      if (isFrozen(e, time) || (e.slowSrc === t.id && time < e.slowUntil)) { e.eflags |= EF_IN_SHATTER; st.flagged = true; }
    }
  }
}

/** The Shatter Snare whose field holds e (the killer first), or null. */
function shatterOf(e: SimEnemy, killer: SimTower | null, ctx: AbilityCtx): SimTower | null {
  if (killer && inShatterField(killer, e)) return killer;
  const towers = ctx.towers;
  for (let i = 0; i < towers.length; i++) if (towers[i] !== killer && inShatterField(towers[i], e)) return towers[i];
  return null;
}
function inShatterField(t: SimTower, e: SimEnemy): boolean {
  if (t.type !== 'snare' || t.paths[0] < 3) return false;
  const dx = e.x - fieldX(t), dy = e.y - fieldY(t), r = fieldR(t) + e.r;
  return dx * dx + dy * dy <= r * r;
}

// ---------------------------------------------------------------- family hooks
function stepFamily(dt: number, ctx: AbilityCtx): void {
  const st = state(ctx);
  if (st.active > 0) stepWaves(st, dt, ctx);
  st.acc += dt;
  if (st.acc >= SHATTER_TICK) { st.acc = 0; refreshShatter(st, ctx); }
}

function onDeath(e: SimEnemy, killer: SimTower | null, ctx: AbilityCtx): void {
  const time = ctx.time;
  // Shatter: died Frozen inside a Shatter field -> burst for 10% of its max health (bosses are never frozen)
  if (!e.boss && isFrozen(e, time)) {
    const src = shatterOf(e, killer, ctx);
    if (src) {
      ctx.beginShot(src);
      // percent-of-health ruling: never more than PCT_HIT_MUL x the Snare's own hit
      const dmg = Math.min(e.maxHp * SH_BURST, PCT_HIT_MUL * ownHit(src));
      const n = ctx.query(e.x, e.y, SH_R, true, db);
      for (let k = 0; k < n && ctx.canHit(); k++) {
        const o = db[k];
        if (o !== e && o.alive) ctx.hurt(o, dmg, src, F_NOHOOK | (k < LOUD_HITS ? 0 : F_QUIET));
      }
      ctx.fx.ability('snare.frost.3', e.x, e.y, e.x, e.y, SH_R, src);
    }
  }
  // Spreading Chill: died Slowed by a Spreading Chill Snare -> its slow (full duration) and 50% pulse damage
  // to everyone within 1 tile. Only the slow spreads (freezes never do).
  if (e.slowSrc !== 0 && time < e.slowUntil) {
    const src = ctx.towerById(e.slowSrc);
    if (src && src.type === 'snare' && src.paths[2] >= 4) {
      ctx.beginShot(src);
      const n = ctx.query(e.x, e.y, SP_R, true, db);
      const dmg = src.s.dmg * SP_DMG;
      for (let k = 0; k < n; k++) {
        const o = db[k];
        if (o === e || !o.alive) continue;
        slow(o, src.s.slow, src.s.dur, src, ctx);
        if (ctx.canHit()) ctx.hurt(o, dmg, src, F_NOHOOK | (k < LOUD_HITS ? 0 : F_QUIET));
      }
      ctx.fx.ability('snare.tide.4', e.x, e.y, e.x, e.y, SP_R, src);
    }
  }
}

/**
 * Shared Chill (snare.brittle.5), for the simulation core: call from hurt() after a hit landed whose source
 * `carrier` has `carrier.chillSrc` set (every hit of the carrier, wherever it lands; not for poison/burn ticks).
 * Applies the Snare's current slow for 1.0 s (shared Slowed rules: bosses half, 85% cap, ignored at the live
 * cap) and its Brittle Exposed for as long. O(1), no allocation.
 */
export function sharedChillHit(carrier: SimTower, e: SimEnemy, ctx: AbilityCtx): void {
  const c = carrier.chillSrc;
  if (!c || !e.alive || c.paths[1] < 5) return;
  slow(e, c.s.slow, SC_TIME, c, ctx);
  expose(e, BR_EXPOSED, SC_TIME, ctx);
}

/**
 * Shatter (snare.frost.3), for the simulation core: the damage multiplier of an enemy in hurt() and dot(),
 * replacing `if (e.eflags & EF_SHATTER && time < e.frozenUntil) dmg *= SHATTER_MUL`. EF_IN_SHATTER marks an
 * enemy inside a Shatter field that is Frozen (by anything) or Slowed by that Snare; frozen takes damage_mul,
 * slowed slowed_mul. O(1).
 */
export function shatterMul(e: SimEnemy, time: number): number {
  if (!(e.eflags & EF_IN_SHATTER)) return 1;
  if (time < e.frozenUntil) return SH_MUL;
  return time < e.slowUntil ? SH_SLOWED : 1;
}

function dist2(a: SimTower, b: SimTower): number { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }

// ---------------------------------------------------------------- the family
export const snare = defineFamily('snare', {
  // A. Frost: Freeze and shatter: stops crowds dead, then breaks them.
  A: [
    // Flash Freeze: Every 6 s its pulse freezes everything it touches. (pulse branch in fire)
    // cardVars: `field` = the radius it really freezes in (with Long Throw the thrown field, not the reach).
    tier('snare.frost.1', {
      step: (t, dt, ctx) => timer(t, S_FF, FF_EVERY, dt, ctx),
      cardVars: (t, vars) => { const r = vars.range; if (typeof r === 'number') vars.field = t.paths[2] >= 2 ? r * LT_FIELD / LT_REACH : r; },
    }),
    // Rapid Pulse: Range x0.6, pulse rate x3: a small, frantic field.
    tier('snare.frost.2', { stats: (_t, s) => { s.range *= RP_RANGE; s.rate *= RP_RATE; s.dmg *= RP_DMG; } }),
    // Shatter: Frozen enemies in its field take double damage and burst on death. (flag + death queue)
    tier('snare.frost.3', {}, { listensDeaths: true }),
    // Thermal Shock: Every 4th pulse is a heat flash: 5x damage to slowed and frozen foes. (pulse branch)
    tier('snare.frost.4', {}),
    // Standstill (showpiece): Every 12 s a huge pulse freezes everything within 2.5x its range.
    tier('snare.frost.5', { step: (t, dt, ctx) => timer(t, S_SS, SS_EVERY, dt, ctx) }),
  ],
  // B. Brittle: Support: enemies take more damage, neighbours fire faster.
  B: [
    // Brittle: Enemies it slows are Exposed: +20% damage from everything. (pulse branch)
    tier('snare.brittle.1', {}),
    // Wide Field: Range x1.7, pulse damage x0.5. Slows and marks a whole bend.
    tier('snare.brittle.2', { stats: (_t, s) => { s.range *= WF_RANGE; s.dmg *= WF_DMG; } }),
    // Cool Heads: Towers next to it fire 20% faster. Adds on top of Rally boosts.
    tier('snare.brittle.3', {
      aura: (t, ctx) => {
        const r2 = CH_REACH * CH_REACH;
        for (const o of ctx.towers) {
          if (o === t || o.type === 'snare' || dist2(t, o) > r2) continue;
          if (CH_RATE > o.coolRate) o.coolRate = CH_RATE;
          o.marks |= TM_COOLED;
        }
      },
    }),
    // Anchor: Big enemies and bosses feel its slow and take 3x pulse damage. (pulse branch)
    tier('snare.brittle.4', {}),
    // Shared Chill (showpiece): Towers within 2.5 tiles carry its cold: their hits slow and expose.
    tier('snare.brittle.5', {
      aura: (t, ctx) => {
        const r2 = SC_REACH * SC_REACH;
        for (const o of ctx.towers) {
          if (o === t || o.type === 'rally' || o.type === 'treasury' || dist2(t, o) > r2) continue;
          if (!o.chillSrc || t.s.slow > o.chillSrc.s.slow) o.chillSrc = t;
          o.marks |= TM_CHILLED;
        }
      },
      cardVars: (t, vars, ctx) => {
        if (!ctx) return;
        const r2 = SC_REACH * SC_REACH;
        let n = 0;
        for (const o of ctx.towers) if (o !== t && o.type !== 'rally' && o.type !== 'treasury' && dist2(t, o) <= r2) n++;
        vars.n_near = n;
      },
    }),
  ],
  // C. Tide: Reach and shove: drags the swarm back and throws its field far away.
  C: [
    // Undertow: Pulses shove enemies back along the lane a little. (pulse branch)
    tier('snare.tide.1', {}),
    // Long Throw: Throws its field onto the lane up to twice its range away. (reach here, field in fire)
    tier('snare.tide.2', { stats: (_t, s) => { s.range *= LT_REACH; } }),
    // Gather: Pulses pull enemies ahead of the field back into one tight knot. (pulse branch)
    tier('snare.tide.3', {}),
    // Spreading Chill: Slowed enemies that die pass their slow to everyone around them. (death queue)
    tier('snare.tide.4', {}, { listensDeaths: true }),
    // Riptide (showpiece): Every 10 s a wave rolls up the lane, dragging everyone back 1 tile.
    tier('snare.tide.5', {
      step: (t, dt, ctx) => timer(t, S_RIP, RT_EVERY, dt, ctx),
      sold: (t, ctx) => {
        const st = state(ctx);
        for (const w of st.waves) if (w.t === t) endWave(st, w, ctx);
      },
    }),
  ],
}, { fire, onDeath, stepFamily });

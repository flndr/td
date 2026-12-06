// Snare abilities (src/abilities/snare.ts): one behaviour test per tier through the harness, pure and mixed
// builds, the limits (freeze guarantees, the slow cap, push budgets, the hit cap, the live cap), then the same
// through the real Game with real waves, and the pick cards. Every tier number is read from the generated data
// (num()), and enemies are placed relative to the tower's real range, so a balance pass cannot break the tests.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { FREEZE_IMMUNE, FREEZE_TIME, MAX_SLOW, SPLASH_SOFTCAP } from '../src/config';
import { TIERS, type TierId } from '../src/data/abilities';
import { EF_IN_SHATTER, TM_CHILLED, TM_COOLED } from '../src/data/marks';
import { PCT_HIT_MUL, ownHit, type AbilityCtx, type SimEnemy, type SimTower } from '../src/abilities/api';
import { num } from '../src/abilities/define';
import * as St from '../src/abilities/statuses';
import { RT_SPEED, sharedChillHit, shatterMul } from '../src/abilities/snare';
import type { Game } from '../src/game';
import type { EnemyId, PathIx, PathPoint, StatView, Tower } from '../src/types';
import { fmtNum } from '../src/abilities/cards';
import { advanceTo, dummy, givePerk, recorder, rich, type Rec } from './helpers';

const DT = 1 / 60;
const AT: [number, number] = [5, 3]; // beside a straight run of the lane (y = 2.5)
const SPARE: [number, number] = [2, 10]; // a tile for towers that only lend their stats
const EPS = 1e-9;

// tier numbers
const FF_EVERY = num('snare.frost.1', 'every');
const RP_RANGE = num('snare.frost.2', 'range_mul'), RP_RATE = num('snare.frost.2', 'rate_mul'), RP_DMG = num('snare.frost.2', 'damage_mul');
const SH_SLOWED_RAW = TIERS['snare.frost.3'].numbers.slowed_mul;
const SH_SLOWED = typeof SH_SLOWED_RAW === 'number' ? SH_SLOWED_RAW : 1.25; // the module's default until the data has it
const SH_MUL = num('snare.frost.3', 'damage_mul'), SH_BURST = num('snare.frost.3', 'burst'), SH_R = num('snare.frost.3', 'burst_radius');
const TS_EVERY = num('snare.frost.4', 'every'), TS_MUL = num('snare.frost.4', 'damage_mul');
const SS_EVERY = num('snare.frost.5', 'every'), SS_RANGE = num('snare.frost.5', 'range_mul');
const BR_EXPOSED = Math.min(St.EXPOSED_CAP, num('snare.brittle.1', 'exposed'));
const WF_RANGE = num('snare.brittle.2', 'range_mul'), WF_DMG = num('snare.brittle.2', 'damage_mul');
const CH_REACH = num('snare.brittle.3', 'reach'), CH_RATE = num('snare.brittle.3', 'rate_mul');
const AN_BOSS = num('snare.brittle.4', 'boss_slow_share'), AN_MUL = num('snare.brittle.4', 'damage_mul_large');
const SC_REACH = num('snare.brittle.5', 'reach'), SC_TIME = num('snare.brittle.5', 'slow_time');
const UT_PUSH = num('snare.tide.1', 'push');
const LT_REACH = num('snare.tide.2', 'reach_mul'), LT_FIELD = num('snare.tide.2', 'field_mul');
const GA_PULL = num('snare.tide.3', 'pull'), GA_OFF = num('snare.tide.3', 'offset_mul');
const SP_R = num('snare.tide.4', 'radius'), SP_DMG = num('snare.tide.4', 'damage_share');
const RT_EVERY = num('snare.tide.5', 'every'), RT_LEN = num('snare.tide.5', 'length');
const RT_PUSH = num('snare.tide.5', 'push'), RT_PUSH_BOSS = num('snare.tide.5', 'push_boss');
const RT_SLOW = num('snare.tide.5', 'slow'), RT_SLOW_TIME = num('snare.tide.5', 'slow_time');
/** A Shatter burst from victim v credited to t: its share of v's max health, capped by t's own hit. */
const burstOf = (v: SimEnemy, t: SimTower) => Math.min(v.maxHp * SH_BURST, PCT_HIT_MUL * ownHit(t));
const BOSS_SHARE = 0.5; // the shared default boss share of a slow (statuses.slow)
/** Thrown field radius of a Long Throw Snare with stats range (reach) r. */
const fieldOf = (t: SimTower) => t.s.range * LT_FIELD / LT_REACH;

/** Fires towers on their cooldown for `seconds` (the core's towerStep loop), running step hooks, stepFamily
 *  and the death queue every step. `each` runs after every step. */
function run(h: Harness, ts: SimTower[], seconds: number, each?: () => void): void {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    h.step(DT);
    for (const t of ts) {
      t.cd -= DT;
      let shots = 0;
      while (t.cd <= 0 && shots < 4) {
        if (!h.fire(t)) { t.cd = 0; break; }
        t.cd += 1 / t.s.rate;
        shots++;
      }
    }
    h.flushDeaths();
    each?.();
  }
}
const lost = (e: SimEnemy) => e.maxHp - e.hp;
function plain(h: Harness): SimTower { return h.tower('snare', { at: SPARE }); }

/** Lane distance and offset of a point `dist` tiles from tower t along the straight lane beside it, upstream
 *  (side -1) or downstream (+1), sitting 0.1 tile off the tower's own lane position. */
const pa: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 }, pb: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
function spot(h: Harness, t: SimTower, dist: number, side = 1): { d: number; off: number } {
  const p = h.ctx.path;
  const d0 = h.ctx.nearestLane(t.x, t.y);
  p.at(d0, 0, pa); p.at(d0, 1, pb);
  const nx = pb.x - pa.x, ny = pb.y - pa.y;               // the lane normal (off = 1)
  const ax = pa.hx, ay = pa.hy;
  const along0 = (t.x - pa.x) * ax + (t.y - pa.y) * ay;    // the tower's own projection error
  const perp = (t.x - pa.x) * nx + (t.y - pa.y) * ny;
  const P = Math.min(0.1, dist);
  const off = perp - Math.sign(perp) * P;
  return { d: d0 + along0 + side * Math.sqrt(Math.max(0, dist * dist - P * P)), off };
}
/** An enemy `frac` x radius from tower t (negative = upstream); radius defaults to the tower's range. */
function near(h: Harness, t: SimTower, type: EnemyId, frac: number, o: { hp?: number; armor?: number; r?: number } = {}): SimEnemy {
  const sp = spot(h, t, Math.abs(frac) * (o.r ?? t.s.range), frac < 0 ? -1 : 1);
  return h.enemy(type, { d: sp.d, off: sp.off, hp: o.hp ?? 1e6, armor: o.armor });
}
const dist = (e: SimEnemy, t: SimTower) => Math.hypot(e.x - t.x, e.y - t.y);

// =====================================================================================================
describe('A. Frost', () => {
  test('frost.1 Flash Freeze: the first pulse after its timer freezes everyone; bosses get the full slow', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [1, 0, 0], at: AT });
    const a = near(h, t, 'mite', 0.3);
    const b = near(h, t, 'boss', -0.3);
    h.fire(t);
    expect(St.isFrozen(a, h.ctx.time)).toBe(false);
    expect(b.slow).toBeCloseTo(t.s.slow * BOSS_SHARE);
    h.ctx.waveActive = false;
    h.step(FF_EVERY + 1);
    expect(t.meter).toBe(0); // the timer runs only while a wave is on the board
    h.ctx.waveActive = true;
    h.step(FF_EVERY - 0.5);
    expect(t.meter).toBeLessThan(1);
    h.fire(t);
    expect(St.isFrozen(a, h.ctx.time)).toBe(false);
    h.step(0.6);
    expect(t.meter).toBe(1);
    h.fire(t);
    expect(St.isFrozen(a, h.ctx.time)).toBe(true);
    expect(a.frozenUntil).toBeCloseTo(h.ctx.time + FREEZE_TIME);
    expect(St.isFrozen(b, h.ctx.time)).toBe(false); // bosses are never frozen
    expect(b.slow).toBeCloseTo(Math.min(MAX_SLOW, t.s.slow)); // ... but feel the full slow
    expect(h.fx.count('ability_snare.frost.1')).toBe(1);
    expect(t.meter).toBe(0);
    const c = near(h, t, 'mite', 0.1);
    h.fire(t); // the timer was spent: a normal pulse
    expect(St.isFrozen(c, h.ctx.time)).toBe(false);
  });

  test('frost.2 Rapid Pulse: range, rate and damage scaled as its numbers say; the small field is the field', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [2, 0, 0], at: AT });
    expect(t.s.range).toBeCloseTo(base.s.range * RP_RANGE);
    expect(t.s.rate).toBeCloseTo(base.s.rate * RP_RATE);
    expect(t.s.dmg).toBeCloseTo(base.s.dmg * RP_DMG);
    const inside = near(h, t, 'mite', 0.5);
    const outside = near(h, t, 'mite', 1.3);
    h.fire(t);
    expect(lost(inside)).toBeGreaterThan(0);
    expect(lost(outside)).toBe(0);
  });

  test('frost.3 Shatter: frozen enemies in the field are flagged and burst on death; the flag clears on thaw', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 0], at: AT });
    const v = near(h, t, 'mite', 0.1, { hp: 100 });
    const n1 = h.enemy('mite', { d: v.d + SH_R * 0.5, off: v.off, hp: 100 });
    const boss = h.enemy('boss', { d: v.d - SH_R * 0.3, off: v.off, hp: 1e6, armor: 0 });
    const far = h.enemy('mite', { d: v.d - SH_R - 0.4, off: v.off, hp: 100 });
    h.step(FF_EVERY);
    h.fire(t);
    expect(St.isFrozen(v, h.ctx.time)).toBe(true);
    expect(v.eflags & EF_IN_SHATTER).toBeTruthy();
    expect(shatterMul(v, h.ctx.time)).toBe(SH_MUL);
    // bosses are never frozen, but one slowed by this Snare in its field takes the slowed multiplier
    expect(St.isFrozen(boss, h.ctx.time)).toBe(false);
    expect(shatterMul(boss, h.ctx.time)).toBe(SH_SLOWED);
    expect(shatterMul(far, h.ctx.time)).toBe(1);
    const before = n1.hp, farBefore = far.hp, bossBefore = boss.hp;
    h.hit(t, v, 1e9);
    h.flushDeaths();
    expect(before - n1.hp).toBeCloseTo(burstOf(v, t));
    expect(far.hp).toBe(farBefore);
    expect(bossBefore - boss.hp).toBeCloseTo(burstOf(v, t));
    expect(h.fx.count('ability_snare.frost.3')).toBe(1);
    h.step(Math.max(FREEZE_TIME, t.s.dur) + 0.3); // thawed and the slow worn off: no flag, no burst
    expect(n1.eflags & EF_IN_SHATTER).toBe(0);
    expect(shatterMul(n1, h.ctx.time)).toBe(1);
    const hp = far.hp;
    h.hit(t, n1, 1e9);
    h.flushDeaths();
    expect(far.hp).toBe(hp);
    expect(h.fx.count('ability_snare.frost.3')).toBe(1);
  });

  test('frost.3 Shatter burst: a share of max health, never more than PCT_HIT_MUL x the Snare\'s own hit', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 0], at: AT });
    const cap = PCT_HIT_MUL * ownHit(t);
    const big = near(h, t, 'mite', 0.1, { hp: (cap / SH_BURST) * 50 });   // its share is far past the cap
    const nb = h.enemy('mite', { d: big.d + SH_R * 0.5, off: big.off, hp: 1e9 });
    h.step(FF_EVERY);
    h.fire(t);
    expect(St.isFrozen(big, h.ctx.time)).toBe(true);
    const before = nb.hp;
    h.hit(t, big, 1e15);
    h.flushDeaths();
    expect(before - nb.hp).toBeCloseTo(cap, 6);
    expect(before - nb.hp).toBeLessThan(big.maxHp * SH_BURST);
  });

  test('frost.3 Shatter flags enemies frozen by anything inside the field (4 Hz refresh)', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 0], at: AT });
    const e = near(h, t, 'mite', 0.3);
    const out = h.enemy('mite', { d: 30 });
    St.freeze(e, h.ctx); St.freeze(out, h.ctx);
    h.step(0.3);
    expect(e.eflags & EF_IN_SHATTER).toBeTruthy();
    expect(out.eflags & EF_IN_SHATTER).toBe(0);
  });

  test('frost.4 Thermal Shock: every Nth pulse multiplies damage on slowed/frozen, does not slow, ends the freeze', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [4, 0, 0], at: AT });
    const a = near(h, t, 'mite', 0.2);
    h.ctx.waveActive = false; // keep Flash Freeze out of it
    h.step(1);
    for (let i = 0; i < TS_EVERY - 1; i++) h.fire(t);
    expect(t.pips).toBe(TS_EVERY - 1);
    expect(t.pipsMax).toBe(TS_EVERY);
    const b = near(h, t, 'mite', -0.2);
    expect(St.freeze(a, h.ctx)).toBe(true);
    const la = lost(a);
    h.fire(t);
    expect(h.fx.count('ability_snare.frost.4')).toBe(1);
    expect(lost(a) - la).toBeCloseTo(lost(b) * TS_MUL);
    expect(St.isFrozen(a, h.ctx.time)).toBe(false);
    expect(St.freeze(a, h.ctx)).toBe(false); // immunity starts at the thaw
    expect(b.slowUntil).toBe(0);             // the heat pulse does not slow
    h.fire(t);
    expect(b.slowUntil).toBeGreaterThan(h.ctx.time);
  });

  test('frost.5 Standstill: its timer brings a pulse of the larger range that freezes all non-bosses', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [5, 0, 0], at: AT });
    const big = t.s.range * SS_RANGE;
    const out = near(h, t, 'mite', (1 + SS_RANGE) / 2); // outside the normal field, inside the big one
    const b = near(h, t, 'boss', -(1 + SS_RANGE) / 2);
    near(h, t, 'mite', 0.2);
    expect(dist(out, t)).toBeGreaterThan(t.s.range);
    expect(dist(out, t)).toBeLessThan(big);
    h.step(SS_EVERY);
    expect(t.meter).toBe(1);
    h.fire(t);
    expect(h.fx.count('ability_snare.frost.5')).toBe(1);
    expect(St.isFrozen(out, h.ctx.time)).toBe(true);
    expect(St.isFrozen(b, h.ctx.time)).toBe(false);
    expect(b.slow).toBeCloseTo(Math.min(MAX_SLOW, t.s.slow));
    expect(b.slowUntil).toBeCloseTo(h.ctx.time + FREEZE_TIME);
    expect(t.meter).toBe(0);
  });
});

// =====================================================================================================
describe('B. Brittle', () => {
  test('brittle.1 Brittle: enemies it slows are Exposed for as long as the slow', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 1, 0], at: AT });
    const e = near(h, t, 'mite', 0.3);
    h.fire(t);
    expect(e.exposed).toBeCloseTo(BR_EXPOSED);
    expect(e.exposedUntil).toBeCloseTo(e.slowUntil);
    const h2 = harness(); // a Snare without it does not expose
    const p = h2.tower('snare', { at: AT });
    const u = near(h2, p, 'mite', 0.3);
    h2.fire(p);
    expect(u.exposedUntil).toBe(0);
  });

  test('brittle.2 Wide Field: range and damage scaled as its numbers say; with Rapid Pulse they multiply', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [0, 2, 0], at: AT });
    expect(t.s.range).toBeCloseTo(base.s.range * WF_RANGE);
    expect(t.s.dmg).toBeCloseTo(base.s.dmg * WF_DMG);
    const both = h.tower('snare', { paths: [2, 2, 0], at: SPARE });
    expect(both.s.range).toBeCloseTo(base.s.range * RP_RANGE * WF_RANGE);
    expect(both.s.rate).toBeCloseTo(base.s.rate * RP_RATE);
    expect(both.s.dmg).toBeCloseTo(base.s.dmg * RP_DMG * WF_DMG);
    const far = near(h, t, 'mite', 0.9);
    h.fire(t);
    expect(lost(far)).toBeGreaterThan(0);
  });

  test('brittle.3 Cool Heads: non-Snare towers within its reach fire faster, strongest wins', () => {
    const h = harness();
    h.tower('snare', { paths: [0, 3, 0], at: AT });
    h.tower('snare', { paths: [0, 3, 0], at: [5, 4] });
    const n1 = h.tower('shooter', { at: [6, 3] });          // 1 tile
    const diag = h.tower('shooter', { at: [6, 4] });        // 1 and 1.41 tiles: two Cool Heads
    const far = h.tower('shooter', { at: [5 + Math.ceil(CH_REACH + 0.5), 3] });
    const sn = h.tower('snare', { at: [4, 3] });
    h.recompute();
    expect(n1.coolRate).toBeCloseTo(CH_RATE);
    expect(diag.coolRate).toBeCloseTo(CH_RATE); // strongest wins, never multiplied
    expect(n1.marks & TM_COOLED).toBeTruthy();
    expect(far.coolRate).toBe(1);
    expect(sn.coolRate).toBe(1);
  });

  test('brittle.4 Anchor: big enemies take its multiplier without crowd falloff; bosses its share of the slow', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 4, 0], at: AT });
    const mites: SimEnemy[] = [];
    for (let i = 0; i < 12; i++) mites.push(near(h, t, 'mite', -0.8 + i * 0.12));
    const brute = near(h, t, 'brute', 0.1, { armor: 0 });
    const boss = near(h, t, 'boss', 0.25, { armor: 0 });
    h.fire(t);
    const n = 14, soft = t.s.falloff ?? SPLASH_SOFTCAP, f = n <= soft ? 1 : Math.sqrt(soft / n);
    expect(lost(brute) / lost(mites[0])).toBeCloseTo(AN_MUL / f, 3);
    expect(lost(boss)).toBeCloseTo(lost(brute));
    expect(boss.slow).toBeCloseTo(Math.min(MAX_SLOW, t.s.slow * AN_BOSS));
    expect(h.fx.count('ability_snare.brittle.4')).toBe(2);
  });

  test('brittle.5 Shared Chill: towers within its reach carry the strongest chill; their hits slow and expose', () => {
    const h = harness();
    const weak = h.tower('snare', { paths: [0, 5, 0], at: AT });
    const strong = h.tower('snare', { paths: [0, 5, 0], at: [6, 4], lv: [0, 0, 5] });
    const sh = h.tower('shooter', { at: [6, 5] });  // 2.2 from weak, 1 from strong
    const far = h.tower('shooter', { at: [5, 3 + Math.ceil(SC_REACH + 1)] });
    const rally = h.tower('rally', { at: [5, 4] });
    h.recompute();
    expect(Math.hypot(sh.x - weak.x, sh.y - weak.y)).toBeLessThanOrEqual(SC_REACH);
    expect(sh.chillSrc).toBe(strong);
    expect(sh.marks & TM_CHILLED).toBeTruthy();
    expect(far.chillSrc).toBe(null);
    expect(rally.chillSrc).toBe(null);
    expect(weak.chillSrc).toBe(strong); // other Snares carry it too
    const e = h.enemy('mite', { d: 30, hp: 1e6 }); // anywhere on the board
    sharedChillHit(sh, e, h.ctx);
    expect(e.slow).toBeCloseTo(Math.min(MAX_SLOW, strong.s.slow));
    expect(e.slowUntil).toBeCloseTo(h.ctx.time + SC_TIME);
    expect(e.exposed).toBeCloseTo(BR_EXPOSED);
    const b = h.enemy('boss', { d: 30 });
    sharedChillHit(sh, b, h.ctx);
    expect(b.slow).toBeCloseTo(Math.min(MAX_SLOW, strong.s.slow * BOSS_SHARE));
    const vars: Record<string, number> = {};
    for (const f of weak.hk.cardVars ?? []) f(weak, vars, h.ctx);
    expect(vars.n_near).toBeGreaterThanOrEqual(2);
    const z = h.enemy('mite', { d: 31 }); // not a carrier: nothing
    sharedChillHit(far, z, h.ctx);
    expect(z.slowUntil).toBe(0);
  });
});

// =====================================================================================================
describe('C. Tide', () => {
  test('tide.1 Undertow: each pulse shoves non-bosses back; one push per gap; bosses stay', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 1], at: AT });
    const e = near(h, t, 'mite', 0.3);
    const b = near(h, t, 'boss', -0.3);
    const d0 = e.d, bd = b.d, step = Math.min(UT_PUSH, St.PUSH_MAX);
    h.fire(t);
    expect(e.d).toBeCloseTo(d0 - step);
    expect(e.pushed).toBeCloseTo(step);
    h.fire(t);
    expect(e.d).toBeCloseTo(d0 - step); // within the shared 0.25 s gap
    h.step(St.PUSH_GAP + 0.05);
    h.fire(t);
    expect(e.d).toBeCloseTo(d0 - Math.min(2 * step, St.pushBudget(e)));
    expect(b.d).toBe(bd);
  });

  test('tide.2 Long Throw: aims up to its reach by targeting mode; the field is smaller and lands there', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [0, 0, 2], at: AT, mode: 'first' });
    expect(t.s.range).toBeCloseTo(base.s.range * LT_REACH);
    const fr = fieldOf(t);
    const target = near(h, t, 'mite', 0.9);
    const nearIt = h.enemy('mite', { d: target.d - fr * 0.5, off: target.off, hp: 1e6 });
    const home = near(h, t, 'mite', -0.3);
    expect(Math.hypot(home.x - target.x, home.y - target.y)).toBeGreaterThan(fr + 0.3);
    expect(dist(target, t)).toBeGreaterThan(base.s.range); // beyond a plain Snare's field
    h.fire(t);
    expect(lost(target)).toBeGreaterThan(0);
    expect(lost(nearIt)).toBeGreaterThan(0);
    expect(lost(home)).toBe(0);
    expect(h.fx.count('ability_snare.tide.2')).toBe(1);
    t.mode = 'last'; // 'last' aims at the rearmost
    h.fire(t);
    expect(lost(home)).toBeGreaterThan(0);
  });

  test('tide.3 Gather: enemies ahead of the centre are pulled back toward it, offset scaled; bosses stay', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 3], at: AT, mode: 'last' });
    const fr = fieldOf(t);
    const c = near(h, t, 'mite', -0.5, { r: t.s.range });         // rearmost: the field centre
    const off = 0.3;
    const gaps = [Math.min(fr * 0.8, GA_PULL * 2), Math.min(UT_PUSH, GA_PULL) * 0.5];
    const ahead = gaps.map((g) => h.enemy('mite', { d: c.d + g, off: c.off + off, hp: 1e6 }));
    const boss = h.enemy('boss', { d: c.d + fr * 0.5, off: c.off, hp: 1e6 });
    const d0 = ahead.map((e) => e.d), cd = c.d, bd = boss.d, coff = c.off;
    h.fire(t);
    gaps.forEach((g, i) => {
      const move = Math.min(St.PUSH_MAX, Math.max(UT_PUSH, Math.min(GA_PULL, g)));
      expect(d0[i] - ahead[i].d).toBeCloseTo(move);
      expect(ahead[i].d).toBeLessThan(d0[i]); // never toward the exit
    });
    expect(ahead[0].off).toBeCloseTo((c.off + off) * GA_OFF);
    expect(cd - c.d).toBeCloseTo(Math.min(UT_PUSH, St.PUSH_MAX)); // the centre itself: only Undertow
    expect(c.off).toBe(coff);
    expect(boss.d).toBe(bd);
  });

  test('tide.4 Spreading Chill: a slowed enemy dying passes its slow and part of the pulse damage around it', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 4], at: AT });
    const other = h.tower('snare', { at: SPARE });
    const D = 16; // a straight run of the lane
    const v = h.enemy('mite', { d: D, hp: 10 });
    const n1 = h.enemy('mite', { d: D + SP_R * 0.5, hp: 1e6 });
    const n2 = h.enemy('mite', { d: D + SP_R + 0.5, hp: 1e6 });
    St.slow(v, t.s.slow, t.s.dur, t, h.ctx);
    h.hit(t, v, 1e9);
    h.flushDeaths();
    expect(n1.slow).toBeCloseTo(Math.min(MAX_SLOW, t.s.slow));
    expect(n1.slowSrc).toBe(t.id);
    expect(n1.slowUntil).toBeCloseTo(h.ctx.time + t.s.dur);
    expect(lost(n1)).toBeCloseTo(t.s.dmg * SP_DMG);
    expect(n2.slowUntil).toBe(0);
    expect(h.fx.count('ability_snare.tide.4')).toBe(1);
    // slowed by another tower, or only frozen: nothing spreads
    const w = h.enemy('mite', { d: D - 5, hp: 10 });
    const m = h.enemy('mite', { d: D - 5 + SP_R * 0.3, hp: 1e6 });
    St.slow(w, t.s.slow, 2, other, h.ctx);
    h.hit(t, w, 1e9);
    const f = h.enemy('mite', { d: D - 9, hp: 10 });
    const m2 = h.enemy('mite', { d: D - 9 + SP_R * 0.3, hp: 1e6 });
    St.freeze(f, h.ctx);
    h.hit(t, f, 1e9);
    h.flushDeaths();
    expect(m.slowUntil).toBe(0);
    expect(m2.slowUntil).toBe(0);
    expect(St.isFrozen(m2, h.ctx.time)).toBe(false);
  });

  test('tide.5 Riptide: its timer sends a wave up the lane; everyone it passes is shoved and slowed once', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 5], at: AT, mode: 'first' });
    const fr = fieldOf(t);
    const head = near(h, t, 'mite', 0.3);                     // first: the field lands here
    const start = head.d + fr, end = start - RT_LEN;
    const mid = h.enemy('mite', { d: head.d - fr * 0.5, off: head.off, hp: 1e6 });
    const back = h.enemy('mite', { d: end + RT_LEN * 0.1, off: head.off, hp: 1e6 });
    const boss = h.enemy('boss', { d: head.d - fr * 0.3, off: head.off, hp: 1e6 });
    const beyond = h.enemy('mite', { d: end - 0.5, off: head.off, hp: 1e6 }); // the wave stops before it
    h.step(RT_EVERY);
    expect(t.meter).toBe(1);
    h.fire(t);
    expect(h.fx.count('ability_snare.tide.5')).toBe(1);
    expect(h.zones.filter((z) => z.kind === 'wave').length).toBe(1);
    const es = [head, mid, back, boss];
    const d0 = es.map((e) => e.d), left = es.map((e) => St.pushLeft(e)), bd = beyond.d;
    h.step(RT_LEN / RT_SPEED + 0.1);
    expect(h.zones.filter((z) => z.kind === 'wave').length).toBe(0);
    es.forEach((e, i) => {
      const want = Math.min(e.boss ? RT_PUSH_BOSS : RT_PUSH, St.PUSH_MAX, left[i], d0[i]);
      expect(d0[i] - e.d).toBeCloseTo(want);
    });
    expect(beyond.d).toBe(bd);
    expect(back.slow).toBeCloseTo(Math.min(MAX_SLOW, RT_SLOW));
    expect(back.slowUntil).toBeGreaterThan(h.ctx.time + RT_SLOW_TIME - (RT_LEN / RT_SPEED + 0.2));
    expect(boss.slow).toBeCloseTo(Math.min(MAX_SLOW, Math.max(RT_SLOW * BOSS_SHARE, t.s.slow * BOSS_SHARE)));
    expect(t.meter).toBeLessThan(1);
    h.fire(t); // no second wave before the timer is ready again
    expect(h.fx.count('ability_snare.tide.5')).toBe(1);
  });

  test('tide.5 Riptide: selling the tower ends its wave', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 5], at: AT });
    near(h, t, 'mite', 0.3);
    h.step(RT_EVERY);
    h.fire(t);
    expect(h.zones.length).toBe(1);
    for (const f of t.hk.sold ?? []) f(t, h.ctx);
    expect(h.zones.length).toBe(0);
    h.step(1);
  });
});

// =====================================================================================================
describe('builds', () => {
  test('every split of five picks fires, deals damage and keeps positions finite', () => {
    for (let a = 0; a <= 5; a++) for (let b = 0; a + b <= 5; b++) for (let c = 0; a + b + c <= 5; c++) {
      const h = harness(a * 36 + b * 6 + c);
      const t = h.tower('snare', { paths: [a, b, c], at: AT });
      const es = [near(h, t, 'mite', 0.2), near(h, t, 'brute', 0.4), near(h, t, 'boss', -0.2)];
      run(h, [t], 15);
      for (const e of es) { expect(Number.isFinite(e.d)).toBe(true); expect(e.d).toBeGreaterThanOrEqual(0); }
      expect(es.some((e) => lost(e) > 0)).toBe(true);
    }
  });

  test('pure Frost (5-0-0): freezes, thermal shocks and standstills over a minute', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [5, 0, 0], at: AT });
    near(h, t, 'mite', 0.2, { hp: 1e9 });
    const secs = Math.max(60, SS_EVERY * 4 + 5);
    run(h, [t], secs);
    expect(h.fx.count('ability_snare.frost.1')).toBeGreaterThan(0);
    expect(h.fx.count('ability_snare.frost.4')).toBeGreaterThan(0);
    expect(h.fx.count('ability_snare.frost.5')).toBeGreaterThanOrEqual(Math.floor(secs / SS_EVERY) - 1);
  });

  test('pure Brittle (0-5-0): wide exposed field; Cool Heads and Shared Chill on neighbours', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 5, 0], at: AT });
    const sh = h.tower('shooter', { at: [6, 3] });
    h.recompute();
    expect(sh.coolRate).toBeGreaterThan(1);
    expect(sh.chillSrc).toBe(t);
    const e = near(h, t, 'mite', 0.9, { hp: 1e9 });
    run(h, [t], 2);
    expect(e.exposed).toBeGreaterThan(0);
  });

  test('pure Tide (0-0-5): thrown field, knots and waves, all inside the push budget', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 5], at: AT });
    const es = [-0.3, 0, 0.3, 0.6].map((f) => near(h, t, 'mite', f, { hp: 1e9 }));
    const secs = RT_EVERY * 4;
    run(h, [t], secs);
    expect(h.fx.count('ability_snare.tide.5')).toBeGreaterThanOrEqual(3);
    for (const e of es) expect(e.pushed).toBeLessThanOrEqual(St.pushBudget(e) + EPS);
  });

  test('Shatterstorm (Frost 3 + Brittle 2): a tiny furious field that freezes, exposes and shatters', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [3, 2, 0], at: AT });
    expect(t.s.range).toBeCloseTo(base.s.range * RP_RANGE * WF_RANGE);
    const es = [-0.4, 0, 0.4].map((f) => near(h, t, 'mite', f, { hp: 1e9 }));
    h.step(FF_EVERY);
    h.fire(t);
    for (const e of es) {
      expect(St.isFrozen(e, h.ctx.time)).toBe(true);
      expect(e.eflags & EF_IN_SHATTER).toBeTruthy();
      expect(e.exposed).toBeCloseTo(BR_EXPOSED);
    }
  });

  test('Tide 2 + Frost 3: a thrown field that freezes and shatters far away', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 2], at: AT, mode: 'first' });
    const fr = fieldOf(t);
    const n1 = near(h, t, 'mite', 0.9, { hp: 100 });             // 'first': the field lands on it
    const far = h.enemy('mite', { d: n1.d - Math.min(fr, SH_R) * 0.5, off: n1.off, hp: 100 });
    expect(dist(far, t)).toBeGreaterThan(fr);                    // outside a field round the tower itself
    h.step(FF_EVERY);
    h.fire(t);
    expect(St.isFrozen(far, h.ctx.time)).toBe(true);
    h.step(0.3); // the 4 Hz refresh keeps the thrown field's flag
    expect(far.eflags & EF_IN_SHATTER).toBeTruthy();
    const hp = n1.hp;
    h.hit(t, far, 1e9);
    h.flushDeaths();
    expect(hp - n1.hp).toBeCloseTo(burstOf(far, t));
  });

  test('Brittle 3 + Tide 2: exposes a far field and cools neighbours', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 3, 2], at: AT, mode: 'first' });
    const sh = h.tower('shooter', { at: [6, 3] });
    h.recompute();
    expect(sh.coolRate).toBeCloseTo(CH_RATE);
    const e = near(h, t, 'mite', 0.9, { hp: 1e9 });
    h.fire(t);
    expect(e.exposed).toBeCloseTo(BR_EXPOSED);
  });
});

// =====================================================================================================
describe('limits: the snare can never lock the game', () => {
  /** The strongest freezing board, all on one tile (the harness allows it): two Frost 5, a Shatterstorm and a
   *  Flash / Wide Field / Long Throw Snare, plus the Deep Freeze perk at its cap (50% per pulse). */
  function freezeBoard(h: Harness): SimTower[] {
    h.ctx.mods.t.snare.freeze = 0.5;
    return [
      h.tower('snare', { paths: [5, 0, 0], at: AT }),
      h.tower('snare', { paths: [5, 0, 0], at: AT }),
      h.tower('snare', { paths: [3, 2, 0], at: AT }),
      h.tower('snare', { paths: [1, 2, 2], at: AT, lv: [0, 12, 10] }),
    ];
  }

  test('freeze: never longer than FREEZE_TIME, always FREEZE_IMMUNE after, at most half the time, never bosses', () => {
    const h = harness(3);
    const ts = freezeBoard(h);
    for (const t of ts) t.s.slow = 0.99; // a slow far past the cap, as if every bonus stacked
    const m = near(h, ts[0], 'mite', 0.1, { hp: 1e12 });
    const r = near(h, ts[0], 'runner', -0.1, { hp: 1e12 });
    const b = near(h, ts[0], 'boss', 0.05, { hp: 1e12 });
    const watch = [m, r];
    const state = watch.map(() => ({ frozen: false, since: 0, thaw: -99, frozenSteps: 0, freezes: 0, maxRun: 0, minGap: Infinity }));
    let steps = 0;
    run(h, ts, 90, () => {
      steps++;
      const time = h.ctx.time;
      watch.forEach((e, i) => {
        const s = state[i];
        const fz = St.isFrozen(e, time);
        if (fz && !s.frozen) { s.freezes++; s.since = time; s.minGap = Math.min(s.minGap, time - s.thaw); }
        if (!fz && s.frozen) { s.thaw = time; s.maxRun = Math.max(s.maxRun, time - s.since); }
        if (fz) s.frozenSteps++;
        s.frozen = fz;
        expect(e.slow).toBeLessThanOrEqual(MAX_SLOW);
        expect(e.frozenUntil - time).toBeLessThanOrEqual(FREEZE_TIME + EPS);
      });
      expect(St.isFrozen(b, time)).toBe(false);
      expect(b.slow).toBeLessThanOrEqual(MAX_SLOW);
    });
    for (const s of state) {
      expect(s.freezes).toBeGreaterThan(5); // the board really tried
      expect(s.maxRun).toBeLessThanOrEqual(FREEZE_TIME + DT + EPS);
      expect(s.minGap).toBeGreaterThanOrEqual(FREEZE_IMMUNE - DT - EPS);
      expect(s.frozenSteps / steps).toBeLessThanOrEqual(FREEZE_TIME / (FREEZE_TIME + FREEZE_IMMUNE) + 0.02);
    }
  });

  test('slow cap: Flash Freeze, Standstill, Anchor and Shared Chill never take a boss past MAX_SLOW', () => {
    const h = harness();
    const ts = [h.tower('snare', { paths: [5, 0, 0], at: AT }), h.tower('snare', { paths: [0, 4, 1], at: AT })];
    for (const t of ts) t.s.slow = 5;
    const b = near(h, ts[0], 'boss', 0.1, { hp: 1e12 });
    const e = near(h, ts[0], 'mite', -0.1, { hp: 1e12 });
    run(h, ts, Math.max(30, SS_EVERY + 5), () => {
      expect(b.slow).toBeLessThanOrEqual(MAX_SLOW);
      expect(e.slow).toBeLessThanOrEqual(MAX_SLOW);
    });
    expect(b.slow).toBeGreaterThan(BOSS_SHARE); // the full-strength pulses really reached it
    const sh = h.tower('shooter', { at: SPARE });
    const chill = h.tower('snare', { paths: [0, 5, 0], at: SPARE });
    h.recompute();
    chill.s.slow = 5;
    sharedChillHit(sh, b, h.ctx);
    expect(b.slow).toBeLessThanOrEqual(MAX_SLOW);
  });

  test('push budget: the strongest shoving board never moves anyone toward the exit or past its lifetime budget', () => {
    const h = harness(5);
    const ts = [
      h.tower('snare', { paths: [0, 0, 5], at: AT }),
      h.tower('snare', { paths: [0, 0, 5], at: AT, mode: 'first' }),
      h.tower('snare', { paths: [2, 0, 3], at: AT, mode: 'last' }),
      h.tower('snare', { paths: [0, 2, 3], at: AT, mode: 'thickest' }),
    ];
    const es = [
      near(h, ts[0], 'mite', 0.2, { hp: 1e12 }), near(h, ts[0], 'mite', 0.5, { hp: 1e12 }),
      near(h, ts[0], 'brute', 0.35, { hp: 1e12 }), near(h, ts[0], 'boss', -0.1, { hp: 1e12 }),
      near(h, ts[0], 'runner', -0.4, { hp: 1e12 }),
    ];
    const start = es.map((e) => e.d);
    let last = es.map((e) => e.d);
    run(h, ts, 120, () => {
      es.forEach((e, i) => {
        expect(e.d).toBeLessThanOrEqual(last[i] + EPS);                 // never toward the exit
        expect(last[i] - e.d).toBeLessThanOrEqual(St.PUSH_MAX + EPS);   // one push at most PUSH_MAX
        expect(e.pushed).toBeLessThanOrEqual(St.pushBudget(e) + EPS);
        expect(start[i] - e.d).toBeLessThanOrEqual(St.pushBudget(e) + EPS);
      });
      last = es.map((e) => e.d);
    });
    // the board did spend the budgets: the limit, not a lack of pushes, is what held them
    expect(es.filter((e) => e.pushed > St.pushBudget(e) - 1e-6).length).toBeGreaterThanOrEqual(2);
    expect(es[3].pushed).toBeLessThanOrEqual(St.PUSH_BUDGET_BOSS + EPS);
  });

  test('live cap: while crowd control is suspended no freeze, no shove, no knot, but damage still lands', () => {
    const h = harness();
    h.ctx.mods.t.snare.freeze = 0.5;
    const ts = [
      h.tower('snare', { paths: [5, 0, 0], at: AT }),
      h.tower('snare', { paths: [0, 0, 5], at: AT }),
      h.tower('snare', { paths: [2, 0, 3], at: AT, mode: 'last' }),
    ];
    const es = [near(h, ts[0], 'mite', 0.2, { hp: 1e12 }), near(h, ts[0], 'mite', -0.3, { hp: 1e12 }), near(h, ts[0], 'boss', 0.05, { hp: 1e12 })];
    const d0 = es.map((e) => e.d), off0 = es.map((e) => e.off);
    h.ctx.full = true;
    run(h, ts, Math.max(40, SS_EVERY + 5, RT_EVERY + 5), () => {
      es.forEach((e, i) => {
        expect(St.isFrozen(e, h.ctx.time)).toBe(false);
        expect(e.pushed).toBe(0);
        expect(e.off).toBe(off0[i]);
        expect(e.d).toBe(d0[i]);
      });
    });
    expect(h.fx.count('ability_snare.frost.5')).toBeGreaterThan(0);
    expect(h.fx.count('ability_snare.tide.5')).toBeGreaterThan(0);
    for (const e of es) expect(lost(e)).toBeGreaterThan(0);
  });

  test('area pulse: every enemy in the field is hit (crowd falloff, not the hit cap) and slowed', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 2, 0], at: AT });
    const es: SimEnemy[] = [];
    for (let i = 0; i < 120; i++) es.push(near(h, t, 'mite', -0.8 + (i % 40) * 0.04, { hp: 1e6 }));
    h.fire(t);
    const n = es.length, soft = t.s.falloff ?? SPLASH_SOFTCAP;
    for (const e of es) expect(lost(e)).toBeCloseTo(t.s.dmg * Math.sqrt(soft / n) * (1 + BR_EXPOSED), 6);
    expect(es.filter((e) => e.slowUntil > h.ctx.time).length).toBe(n);
  });

  test('death-queue effects respect the 48-hit cap and do not recurse through hooks', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 0], at: AT });
    const es: SimEnemy[] = [];
    for (let i = 0; i < 80; i++) { const e = near(h, t, 'mite', 0.1, { hp: 100 }); es.push(e); }
    h.step(FF_EVERY);
    h.fire(t);
    const v = es[0];
    expect(St.isFrozen(v, h.ctx.time)).toBe(true);
    const before = es.map((e) => e.hp);
    h.hit(t, v, 1e9);
    h.flushDeaths();
    const burst = es.filter((e, i) => e !== v && e.hp < before[i]).length;
    expect(burst).toBeLessThanOrEqual(48);
    expect(burst).toBeGreaterThan(0);
  });
});

// =====================================================================================================
// The real game (src/game.ts): towers advanced with real picks, real waves, the real hurt() and statuses.
// Assertions are about behaviour and the hard limits, never about balance numbers.
// =====================================================================================================
interface GameIn { ctx: AbilityCtx; lives: number; wave: number; full: boolean; zones: { kind: string }[] }
const gi = (g: Game) => g as unknown as GameIn;

function realGame(seed = 42): { g: Game; r: Rec } {
  const r = recorder();
  const g = rich({ seed, fx: r.fx, sfx: r.sfx });
  gi(g).lives = 1e9;
  return { g, r };
}
/** A Snare advanced age by age with the given picks (path per age step). */
function snareOf(g: Game, c: number, row: number, picks: PathIx[]): SimTower {
  const t = g.build('snare', c, row);
  if (!t) throw new Error('cannot build at ' + c + ',' + row);
  advanceTo(g, t, picks.length, (_t, i) => picks[i]);
  return t as SimTower;
}
const P = (s: string) => [...s].map((ch) => Number(ch) as PathIx); // '00011' -> Frost, Frost, Frost, Brittle, Brittle
/** Steps the game, calling waves whenever allowed (crowded lane), with an optional check after every step. */
function play(g: Game, seconds: number, each?: () => void, callWaves = true): void {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    if (callWaves && g.canCall) g.callWave();
    g.step(DT);
    each?.();
  }
}
/** Towers keep their effects but deal (almost) no damage, so the crowd lives on and the limits are tested
 *  against enemies that stay in the fields (stats are recomputed only on build/pick/upgrade). */
function blunt(ts: Tower[]): void { for (const t of ts) t.s.dmg = 1e-6; }

/** Watches every live enemy every step for the freeze / slow / push guarantees. */
function guard(g: Game) {
  const rec = new Map<number, { fz: boolean; since: number; thaw: number; d: number; frozenSteps: number; steps: number }>();
  const out = { freezes: 0, maxRun: 0, minGap: Infinity, worstShare: 0, bossFrozen: 0, maxSlow: 0, overBudget: 0, towardExit: 0, bigJump: 0, spent: 0, enemies: 0 };
  const check = () => {
    const time = g.time;
    for (const e of g.enemies as SimEnemy[]) {
      if (!e.alive) continue;
      let r = rec.get(e.id);
      if (!r) { r = { fz: false, since: 0, thaw: -99, d: e.d, frozenSteps: 0, steps: 0 }; rec.set(e.id, r); out.enemies++; }
      const fz = St.isFrozen(e, time);
      if (fz && !r.fz) { out.freezes++; r.since = time; out.minGap = Math.min(out.minGap, time - r.thaw); }
      if (!fz && r.fz) { r.thaw = time; out.maxRun = Math.max(out.maxRun, time - r.since); }
      if (fz) { r.frozenSteps++; out.maxRun = Math.max(out.maxRun, time - r.since); }
      r.fz = fz; r.steps++;
      if (r.steps >= 600) out.worstShare = Math.max(out.worstShare, r.frozenSteps / r.steps);
      if (fz && e.boss) out.bossFrozen++;
      if (time < e.slowUntil) out.maxSlow = Math.max(out.maxSlow, e.slow);
      if (e.pushed > St.pushBudget(e) + 1e-9) out.overBudget++;
      if (e.d > r.d + e.speed * DT + 1e-9) out.towardExit++;       // faster than walking = moved toward the exit
      if (r.d - e.d > St.PUSH_MAX + 1e-9) out.bigJump++;          // more than one push in one step
      r.d = e.d;
    }
    out.spent = 0;
    for (const e of g.enemies) if (e.alive && e.pushed >= St.pushBudget(e as SimEnemy) - 1e-6) out.spent++;
  };
  return { check, out };
}

describe('real game: each path to its showpiece in real waves', () => {
  test('Frost 5: Flash Freeze, Thermal Shock and Standstill fire in play; frozen enemies in the field are flagged', () => {
    const { g, r } = realGame(1);
    const t = snareOf(g, 5, 3, P('00000'));
    expect([...t.paths]).toEqual([5, 0, 0]);
    blunt([t]);
    gi(g).wave = 20;
    g.start();
    let frozenSeen = 0, flagged = 0;
    play(g, 40, () => {
      for (const e of g.enemies as SimEnemy[]) {
        if (e.alive && St.isFrozen(e, g.time)) { frozenSeen++; if (e.eflags & EF_IN_SHATTER) flagged++; }
      }
    });
    expect(r.calls['ability_snare.frost.1'] ?? 0).toBeGreaterThan(0);
    expect(r.calls['ability_snare.frost.4'] ?? 0).toBeGreaterThan(0);
    expect(r.calls['ability_snare.frost.5'] ?? 0).toBeGreaterThan(0);
    expect(frozenSeen).toBeGreaterThan(0);
    expect(flagged).toBeGreaterThan(0);
  });

  test('Shatter in the core: hurt() multiplies damage on frozen enemies inside a Shatter field, only there', () => {
    const { g } = realGame(13);
    snareOf(g, 5, 3, P('000'));
    const ctx = gi(g).ctx;
    const a = dummy(g, 'mite', 5.4, 2.5, 0.8) as SimEnemy;   // in the field (lateral offset toward the tower)
    const b = dummy(g, 'mite', 2.5, 8.5) as SimEnemy;        // far from it
    const c = dummy(g, 'mite', 5.6, 2.5, 0.8) as SimEnemy;   // in the field, slowed by the Snare, not frozen
    for (const e of [a, b, c]) { e.hp = e.maxHp = 1e6; e.armor = 0; e.shield = e.maxShield = 0; }
    g.step(DT);
    St.freeze(a, ctx); St.freeze(b, ctx);
    for (let i = 0; i < 20; i++) g.step(DT); // the 4 Hz refresh
    expect(St.isFrozen(a, g.time) && St.isFrozen(b, g.time)).toBe(true);
    expect(a.eflags & EF_IN_SHATTER).toBeTruthy();
    expect(b.eflags & EF_IN_SHATTER).toBe(0);
    expect(St.isFrozen(c, g.time)).toBe(false);
    expect(shatterMul(a, g.time)).toBe(SH_MUL);
    expect(shatterMul(b, g.time)).toBe(1);
    expect(shatterMul(c, g.time)).toBe(c.slowUntil > g.time ? SH_SLOWED : 1);
    const ha = ctx.hurt(a, 10, null, 0), hb = ctx.hurt(b, 10, null, 0);
    expect(ha / hb).toBeCloseTo(SH_MUL, 5); // the core's multiplier is the tier's number
    // after the thaw the flag goes and the bonus with it
    for (let i = 0; i < Math.ceil((FREEZE_TIME + 0.5) * 60); i++) g.step(DT);
    expect(St.isFrozen(a, g.time)).toBe(false);
    expect(ctx.hurt(a, 10, null, 0) / hb).toBeLessThan(SH_MUL - 0.01); // the frozen bonus is gone
  });

  test('Shatter in the core: enemies slowed by the Snare in its field take slowed_mul from every source', () => {
    const { g } = realGame(15);
    snareOf(g, 5, 3, P('000'));
    const ctx = gi(g).ctx;
    const c = dummy(g, 'mite', 5.6, 2.5, 0.8) as SimEnemy;
    const b = dummy(g, 'mite', 2.5, 8.5) as SimEnemy;
    for (const e of [b, c]) { e.hp = e.maxHp = 1e9; e.armor = 0; e.shield = e.maxShield = 0; }
    for (let i = 0; i < 20; i++) g.step(DT);
    expect(c.slowUntil).toBeGreaterThan(g.time);
    expect(ctx.hurt(c, 10, null, 0) / ctx.hurt(b, 10, null, 0)).toBeCloseTo(SH_SLOWED, 5);
  });

  test('Brittle 5 (Glacier Heart): neighbours fire faster, carry the chill, and their hits slow + expose far away', () => {
    const { g } = realGame(2);
    const t = snareOf(g, 5, 3, P('11111'));
    const sh = g.build('shooter', 6, 3) as SimTower;
    const far = g.build('shooter', 2, 10) as SimTower;
    expect(sh.coolRate).toBeGreaterThan(1);
    expect(sh.chillSrc).toBe(t);
    expect(sh.marks & TM_COOLED).toBeTruthy();
    expect(sh.marks & TM_CHILLED).toBeTruthy();
    expect(far.chillSrc).toBe(null);
    expect(far.coolRate).toBe(1);
    // the shooter's real shots (through the core's hurt) slow and expose, wherever they land
    const e = dummy(g, 'brute', 7.4, 2.5) as SimEnemy;   // out of the Snare's own field? no matter: check slowSrc
    e.hp = e.maxHp = 1e9;
    let slowedByChill = 0;
    g.start();
    play(g, 10, () => { if (e.slowSrc === t.id && e.exposedUntil > g.time) slowedByChill++; }, false);
    expect(slowedByChill).toBeGreaterThan(0);
    // selling the Snare clears the marks on its neighbours
    g.sell(t);
    expect(sh.chillSrc).toBe(null);
    expect(sh.coolRate).toBe(1);
    expect(sh.marks & (TM_COOLED | TM_CHILLED)).toBe(0);
  });

  test('Tide 5 (The Riptide): thrown field, knots and waves rolling the crowd back, in real waves', () => {
    const { g, r } = realGame(3);
    const t = snareOf(g, 5, 3, P('22222'));
    expect(g.modes(t)).toEqual(['first', 'strong', 'last', 'thickest']);
    g.setMode(t, 'thickest');
    blunt([t]);
    gi(g).wave = 20;
    g.start();
    const { check, out } = guard(g);
    let waveZone = 0;
    play(g, 45, () => { check(); if (gi(g).zones.some((z) => z.kind === 'wave')) waveZone++; });
    expect(r.calls['ability_snare.tide.2'] ?? 0).toBeGreaterThan(0);
    expect(r.calls['ability_snare.tide.3'] ?? 0).toBeGreaterThan(0);
    expect(r.calls['ability_snare.tide.5'] ?? 0).toBeGreaterThanOrEqual(3);
    expect(waveZone).toBeGreaterThan(0);
    expect(out.overBudget).toBe(0);
    expect(out.towardExit).toBe(0);
    expect(out.bigJump).toBe(0);
    expect(gi(g).zones.filter((z) => z.kind === 'wave').length).toBeLessThanOrEqual(1);
  });

  test('Spreading Chill and Shatter bursts run from the real death queue', () => {
    // every enemy is made fragile, so kills happen whatever the waves' toughness
    const fragile = (g: Game) => () => { for (const e of g.enemies) if (e.alive && e.hp > 1) { e.hp = 1; e.shield = 0; } };
    const a = realGame(4);
    snareOf(a.g, 5, 3, P('2222'));
    a.g.start();
    play(a.g, 40, fragile(a.g));
    expect(a.r.calls['ability_snare.tide.4'] ?? 0).toBeGreaterThan(0);
    const b = realGame(4);
    snareOf(b.g, 5, 3, P('000'));
    b.g.start();
    play(b.g, 40, fragile(b.g));
    expect(b.r.calls['ability_snare.frost.3'] ?? 0).toBeGreaterThan(0);
  });
});

describe('real game: dream and mixed builds', () => {
  test('Shatterstorm (Frost 3 + Brittle 2): tiny field, freezes, exposes and shatters', () => {
    const { g, r } = realGame(5);
    const t = snareOf(g, 5, 3, P('00011'));
    expect([...t.paths]).toEqual([3, 2, 0]);
    const plain = g.build('snare', 9, 6)!;
    expect(t.s.range / plain.s.range).toBeCloseTo(RP_RANGE * WF_RANGE, 5);
    blunt([t]);
    let exposedFrozen = 0;
    g.start();
    play(g, 40, () => {
      for (const e of g.enemies as SimEnemy[]) if (e.alive && St.isFrozen(e, g.time) && e.exposedUntil > g.time) exposedFrozen++;
    });
    expect(exposedFrozen).toBeGreaterThan(0);
    expect(r.calls['ability_snare.frost.1'] ?? 0).toBeGreaterThan(0);
  });

  test('Tide 2 + Frost 3: a thrown field that freezes far from the tower', () => {
    const { g } = realGame(6);
    const t = snareOf(g, 3, 1, P('22000'));
    expect([...t.paths]).toEqual([3, 0, 2]);
    blunt([t]);
    gi(g).wave = 20;
    g.start();
    let farFrozen = 0;
    play(g, 40, () => {
      for (const e of g.enemies as SimEnemy[]) {
        if (!e.alive || !St.isFrozen(e, g.time)) continue;
        const d = Math.hypot(e.x - t.x, e.y - t.y);
        if (d > t.s.range / 2 + 0.3) farFrozen++; // beyond the field it would have round itself
      }
    });
    expect(farFrozen).toBeGreaterThan(0);
  });

  test('mixed Brittle 3 + Tide 2: exposes a far field and cools neighbours', () => {
    const { g } = realGame(7);
    const t = snareOf(g, 5, 3, P('11122'));
    expect([...t.paths]).toEqual([0, 3, 2]);
    const sh = g.build('shooter', 6, 3) as SimTower;
    expect(sh.coolRate).toBeGreaterThan(1);
    blunt([t]);
    g.start();
    let exposedFar = 0;
    play(g, 30, () => {
      for (const e of g.enemies as SimEnemy[]) if (e.alive && e.exposedUntil > g.time && Math.hypot(e.x - t.x, e.y - t.y) > 2) exposedFar++;
    });
    expect(exposedFar).toBeGreaterThan(0);
  });
});

describe('real game: limits under real crowds', () => {
  /** The strongest freezing board, Deep Freeze at its cap, slows pushed past the cap, no damage. */
  function freezeBoard(g: Game): SimTower[] {
    const ts = [
      snareOf(g, 5, 3, P('00000')), snareOf(g, 5, 1, P('00000')), snareOf(g, 6, 3, P('00011')),
      snareOf(g, 4, 1, P('02211')), snareOf(g, 9, 4, P('11110')),
    ];
    givePerk(g, 'snare', 20); // Deep Freeze: 50% freeze chance per pulse (its cap)
    for (const t of ts) { t.s.dmg = 1e-6; t.s.slow = 0.99; }
    return ts;
  }

  test('freeze and slow: FREEZE_TIME at most, FREEZE_IMMUNE after, never bosses, never past MAX_SLOW', () => {
    const { g } = realGame(8);
    freezeBoard(g);
    gi(g).wave = 28; // the age boss of wave 30 comes through
    g.start();
    const { check, out } = guard(g);
    play(g, 120, check);
    expect(out.freezes).toBeGreaterThan(50);          // the board really froze a crowd
    expect(out.maxRun).toBeLessThanOrEqual(FREEZE_TIME + DT + 1e-9);
    expect(out.minGap).toBeGreaterThanOrEqual(FREEZE_IMMUNE - DT - 1e-9);
    expect(out.worstShare).toBeLessThanOrEqual(FREEZE_TIME / (FREEZE_TIME + FREEZE_IMMUNE) + 0.03);
    expect(out.bossFrozen).toBe(0);
    expect(out.maxSlow).toBeLessThanOrEqual(MAX_SLOW);
    expect(g.enemies.some((e) => e.boss) || out.enemies > 0).toBe(true);
  });

  test('push budgets: the strongest shoving board never moves anyone toward the exit or past its budget', () => {
    const { g } = realGame(9);
    const ts = [
      snareOf(g, 5, 3, P('22222')), snareOf(g, 6, 1, P('22222')), snareOf(g, 4, 3, P('02022')),
      snareOf(g, 7, 3, P('12122')), snareOf(g, 9, 4, P('22222')),
    ];
    g.setMode(ts[2], 'last'); g.setMode(ts[3], 'thickest');
    blunt(ts);
    gi(g).wave = 28;
    g.start();
    const { check, out } = guard(g);
    let spentMax = 0;
    play(g, 120, () => { check(); spentMax = Math.max(spentMax, out.spent); });
    expect(out.enemies).toBeGreaterThan(50);
    expect(out.overBudget).toBe(0);
    expect(out.towardExit).toBe(0);
    expect(out.bigJump).toBe(0);
    expect(spentMax).toBeGreaterThan(0); // budgets were really spent: the limit is what held them
  });

  test('live cap: at HARD_CAP nothing is frozen, shoved or knotted, slows count at half strength, damage still lands', () => {
    const { g } = realGame(10);
    const ts = [...freezeBoard(g), snareOf(g, 8, 1, P('22222')), snareOf(g, 3, 3, P('02022'))];
    g.setMode(ts[6], 'last');
    for (const t of ts) t.s.dmg = 1e-6;
    gi(g).wave = 28;
    g.start();
    // top the real waves up past the live cap with stationary-free walkers along the lane
    for (let i = 0; i < 470; i++) g.spawnAt(i % 3 ? 'mite' : 'runner', 2 + (i % 60) * 0.1, ((i % 5) - 2) * 0.1, 28);
    let fullSteps = 0, dealtWhileFull = 0, slowedAtCap = 0;
    const snap = new Map<number, { fu: number; pushed: number; off: number; d: number; slow: number; until: number }>();
    for (let i = 0; i < 60 * 30; i++) {
      snap.clear();
      for (const e of g.enemies as SimEnemy[]) snap.set(e.id, { fu: e.frozenUntil, pushed: e.pushed, off: e.off, d: e.d, slow: e.slow, until: e.slowUntil });
      const dealt0 = g.stats.dealt;
      if (g.canCall) g.callWave();
      g.step(DT);
      if (!gi(g).full) continue;
      fullSteps++;
      dealtWhileFull += g.stats.dealt - dealt0;
      for (const e of g.enemies as SimEnemy[]) {
        const s = snap.get(e.id);
        if (!s || !e.alive) continue;
        expect(e.frozenUntil).toBe(s.fu);
        expect(e.pushed).toBe(s.pushed);
        expect(e.off).toBe(s.off);
        // at the cap a slow counts at half strength; freezes are ignored and nothing is pushed
        const slowed = g.time < s.until;
        if (slowed && s.slow > 0) slowedAtCap++;
        const want = e.speed * (slowed ? 1 - 0.5 * Math.min(s.slow, MAX_SLOW) : 1) * DT;
        expect(e.d - s.d).toBeCloseTo(want, 9);
      }
    }
    expect(fullSteps).toBeGreaterThan(60);
    expect(slowedAtCap).toBeGreaterThan(100); // slowed walkers were really checked at the cap
    expect(dealtWhileFull).toBeGreaterThan(0);
  });

  test('area pulse in a real crowd: one pulse hits and slows every enemy in the field, past the 48-hit cap', () => {
    const { g } = realGame(11);
    const t = snareOf(g, 5, 3, P('11'));
    const es: SimEnemy[] = [];
    for (let i = 0; i < 120; i++) {
      const e = dummy(g, 'mite', t.x + ((i % 40) / 40 - 0.5) * t.s.range, 2.5, 0.8 + ((i % 3) - 1) * 0.1) as SimEnemy;
      e.hp = e.maxHp = 1e9; e.armor = 0; e.shield = e.maxShield = 0;
      es.push(e);
    }
    t.cd = 0;
    const hp0 = es.map((e) => e.hp);
    g.step(DT); // one pulse
    const inField = es.filter((e) => Math.hypot(e.x - t.x, e.y - t.y) <= t.s.range);
    const hit = es.filter((e, i) => e.hp < hp0[i]).length;
    expect(inField.length).toBeGreaterThan(48);
    expect(hit).toBeGreaterThanOrEqual(inField.length);
    expect(es.filter((e) => e.slowUntil > g.time).length).toBeGreaterThanOrEqual(inField.length);
  });
});

describe('real game: the 48-hit cap on hits made through hooks', () => {
  test('a Shatter burst into a frozen pack of 80 stops at 48 hits (pulse area hits are exempt, bursts are not)', () => {
    const { g } = realGame(14);
    const t = snareOf(g, 5, 3, P('000'));
    const ctx = gi(g).ctx;
    const es: SimEnemy[] = [];
    for (let i = 0; i < 81; i++) {
      const e = dummy(g, 'mite', t.x, 2.5, 0.8) as SimEnemy; // one spot inside the field
      e.hp = e.maxHp = 1e9; e.armor = 0; e.shield = e.maxShield = 0;
      es.push(e);
    }
    t.cd = 1e9; // the tower itself stays quiet: only the burst hits
    g.step(DT);
    for (const e of es) St.freeze(e, ctx);
    for (let i = 0; i < 20; i++) g.step(DT); // Shatter flags refresh
    const v = es[0];
    v.hp = 1;
    const hp0 = es.map((e) => e.hp);
    ctx.hurt(v, 10, t, 0);   // v dies frozen in the field; its burst runs from the death queue
    g.step(DT);
    const burst = es.filter((e, i) => e !== v && e.hp < hp0[i]).length;
    expect(burst).toBeGreaterThan(0);
    expect(burst).toBeLessThanOrEqual(48);
  });
});

describe('real game: pick cards tell the truth', () => {
  const numsOf = (line: string) => (line.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => Number(x.replace(/,/g, '')));
  const shown = (v: number) => Number(fmtNum(v).replace(/,/g, ''));
  /** The card for the next tier of `path` on a Snare owning `owned` tiers of it (and nothing else). */
  function offer(path: PathIx, owned: number, others: (g: Game) => void = () => {}) {
    const { g } = realGame(20 + path * 6 + owned);
    others(g);
    const t = snareOf(g, 5, 3, Array(owned).fill(path) as PathIx[]);
    const card = g.pickOffer(t, false)[path];
    return { g, t, card, s: card.before };
  }
  const expected: Partial<Record<TierId, (s: StatView, g: Game, t: SimTower) => number[]>> = {
    'snare.frost.1': (s) => [s.range, FF_EVERY],
    'snare.frost.2': (s) => [s.range, s.range * RP_RANGE, s.rate, s.rate * RP_RATE],
    'snare.frost.3': () => [SH_MUL, SH_SLOWED],
    'snare.frost.4': (s) => [TS_EVERY, s.dmg * TS_MUL],
    'snare.frost.5': (s) => [SS_EVERY, s.range * SS_RANGE],
    'snare.brittle.1': () => [num('snare.brittle.1', 'exposed') * 100],
    'snare.brittle.2': (s) => [s.range, s.range * WF_RANGE, s.dmg, s.dmg * WF_DMG],
    'snare.brittle.3': () => [CH_RATE],
    'snare.brittle.4': (s) => [s.slow * BOSS_SHARE, s.slow * AN_BOSS, AN_MUL],
    'snare.brittle.5': (s, g, t) => [
      g.towers.filter((o) => o !== t && o.type !== 'rally' && o.type !== 'treasury' && Math.hypot(o.x - t.x, o.y - t.y) <= SC_REACH).length,
      s.slow,
    ],
    'snare.tide.1': () => [UT_PUSH],
    'snare.tide.2': (s) => [s.range, s.range * LT_REACH, s.range * LT_FIELD],
    'snare.tide.3': () => [GA_PULL],
    'snare.tide.4': () => [SP_R],
    'snare.tide.5': () => [RT_EVERY, RT_LEN, RT_PUSH],
  };

  for (let path = 0 as PathIx; path < 3; path = (path + 1) as PathIx) {
    for (let owned = 0; owned < 5; owned++) {
      const id = ['snare.frost', 'snare.brittle', 'snare.tide'][path] + '.' + (owned + 1) as TierId;
      test(`${id} (${TIERS[id].name}): every number on the card is the tier's real number`, () => {
        const { g, t, card, s } = offer(path, owned, id === 'snare.brittle.5' ? (gg) => { gg.build('shooter', 6, 3); gg.build('bombard', 4, 4); gg.build('rally', 6, 4); } : undefined);
        expect(card.tierId).toBe(id);
        const got = numsOf(card.numbers);
        const want = expected[id]!(s, g, t).map(shown);
        expect(got.length).toBe(want.length);
        got.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
      });
    }
  }

  test('stat-changing tiers: the card\'s after-values are the tower\'s stats with the tier', () => {
    const rp = offer(0, 1).card, wf = offer(1, 1).card, lt = offer(2, 1).card;
    expect(rp.after.range).toBeCloseTo(rp.before.range * RP_RANGE, 6);
    expect(rp.after.rate).toBeCloseTo(rp.before.rate * RP_RATE, 6);
    expect(rp.after.dmg).toBeCloseTo(rp.before.dmg * RP_DMG, 6);
    expect(wf.after.range).toBeCloseTo(wf.before.range * WF_RANGE, 6);
    expect(wf.after.dmg).toBeCloseTo(wf.before.dmg * WF_DMG, 6);
    expect(lt.after.range).toBeCloseTo(lt.before.range * LT_REACH, 6);
  });

  test('Flash Freeze on a Long Throw Snare names the thrown field, not the reach', () => {
    const { g } = realGame(40);
    const t = snareOf(g, 5, 3, P('22'));
    const card = g.pickOffer(t, false)[0];
    expect(card.tierId).toBe('snare.frost.1');
    expect(numsOf(card.numbers)[0]).toBeCloseTo(shown(fieldOf(t)), 6);
    expect(fieldOf(t)).toBeLessThan(t.s.range);
  });
});

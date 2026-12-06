// Snare abilities (src/abilities/snare.ts) through the harness: one behaviour test per tier, pure and mixed
// builds, and the limits (freeze guarantees, 85% slow cap, push budgets, 48 hits per pulse, live cap).
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { FREEZE_IMMUNE, FREEZE_TIME, MAX_SLOW } from '../src/config';
import { TIERS, type TierId } from '../src/data/abilities';
import { EF_IN_SHATTER, TM_CHILLED, TM_COOLED } from '../src/data/marks';
import type { SimEnemy, SimTower } from '../src/abilities/api';
import * as St from '../src/abilities/statuses';
import { sharedChillHit } from '../src/abilities/snare';

const N = (id: TierId, k: string) => TIERS[id].numbers[k] as number;
const DT = 1 / 60;
const AT: [number, number] = [5, 3]; // tower centre (5.5, 3.5); the lane runs along y = 2.5 for d in 4..10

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
function plain(h: Harness): SimTower { return h.tower('snare', { at: [0, 12] }); }

// =====================================================================================================
describe('A. Frost', () => {
  test('frost.1 Flash Freeze: the first pulse after 6 s freezes everyone; bosses get the full slow', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [1, 0, 0], at: AT });
    const a = h.enemy('mite', { d: 7, hp: 1e6 });
    const b = h.enemy('boss', { d: 7.5, hp: 1e6 });
    h.fire(t);
    expect(St.isFrozen(a, h.ctx.time)).toBe(false);
    expect(b.slow).toBeCloseTo(t.s.slow * 0.5);
    h.ctx.waveActive = false;
    h.step(10);
    expect(t.meter).toBe(0); // timer runs only while a wave is on the board
    h.ctx.waveActive = true;
    h.step(N('snare.frost.1', 'every') - 0.5);
    expect(t.meter).toBeLessThan(1);
    h.fire(t);
    expect(St.isFrozen(a, h.ctx.time)).toBe(false);
    h.step(0.6);
    expect(t.meter).toBe(1);
    h.fire(t);
    expect(St.isFrozen(a, h.ctx.time)).toBe(true);
    expect(a.frozenUntil).toBeCloseTo(h.ctx.time + FREEZE_TIME);
    expect(St.isFrozen(b, h.ctx.time)).toBe(false); // bosses are never frozen
    expect(b.slow).toBeCloseTo(t.s.slow);           // ... but feel the full slow
    expect(h.fx.count('ability_snare.frost.1')).toBe(1);
    expect(t.meter).toBe(0);
    // the timer was consumed: the next pulse is a normal one
    const c = h.enemy('mite', { d: 7.2, hp: 1e6 });
    h.fire(t);
    expect(St.isFrozen(c, h.ctx.time)).toBe(false);
  });

  test('frost.2 Rapid Pulse: range x0.6, rate x3, damage x0.8', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [2, 0, 0], at: AT });
    expect(t.s.range).toBeCloseTo(base.s.range * N('snare.frost.2', 'range_mul'));
    expect(t.s.rate).toBeCloseTo(base.s.rate * N('snare.frost.2', 'rate_mul'));
    expect(t.s.dmg).toBeCloseTo(base.s.dmg * N('snare.frost.2', 'damage_mul'));
    const near = h.enemy('mite', { d: 7.2, hp: 1e6 });
    const was = h.enemy('mite', { d: 8.3, hp: 1e6 }); // in the base range, outside the small one
    h.fire(t);
    expect(lost(near)).toBeGreaterThan(0);
    expect(lost(was)).toBe(0);
  });

  test('frost.3 Shatter: frozen enemies in the field are flagged and burst on death; the flag clears on thaw', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 0], at: AT });
    const v = h.enemy('mite', { d: 7.2, hp: 100 });
    const n1 = h.enemy('mite', { d: 7.5, hp: 100 });
    const far = h.enemy('mite', { d: 6.1, hp: 100 });
    const boss = h.enemy('boss', { d: 7.3, hp: 1e6, armor: 0 });
    h.step(N('snare.frost.1', 'every'));
    h.fire(t);
    expect(St.isFrozen(v, h.ctx.time)).toBe(true);
    expect(v.eflags & EF_IN_SHATTER).toBeTruthy();
    expect(boss.eflags & EF_IN_SHATTER).toBe(0);
    const before = n1.hp, farBefore = far.hp, bossBefore = boss.hp;
    h.hit(t, v, 1e9);
    h.flushDeaths();
    expect(before - n1.hp).toBeCloseTo(v.maxHp * N('snare.frost.3', 'burst'));
    expect(far.hp).toBe(farBefore); // > 0.9 tiles away
    expect(bossBefore - boss.hp).toBeCloseTo(v.maxHp * N('snare.frost.3', 'burst'));
    expect(h.fx.count('ability_snare.frost.3')).toBe(1);
    // not frozen any more -> no burst
    h.step(FREEZE_TIME + 0.3);
    expect(n1.eflags & EF_IN_SHATTER).toBe(0);
    const hp = far.hp;
    h.hit(t, n1, 1e9);
    h.flushDeaths();
    expect(far.hp).toBe(hp);
    expect(h.fx.count('ability_snare.frost.3')).toBe(1);
  });

  test('frost.3 Shatter flags enemies frozen by anything inside the field (4 Hz refresh)', () => {
    const h = harness();
    h.tower('snare', { paths: [3, 0, 0], at: AT });
    const e = h.enemy('mite', { d: 7.2, hp: 100 });
    const out = h.enemy('mite', { d: 12, hp: 100 });
    St.freeze(e, h.ctx); St.freeze(out, h.ctx);
    h.step(0.3);
    expect(e.eflags & EF_IN_SHATTER).toBeTruthy();
    expect(out.eflags & EF_IN_SHATTER).toBe(0);
  });

  test('frost.4 Thermal Shock: every 4th pulse x5 to slowed/frozen, no slow, ends the freeze', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [4, 0, 0], at: AT });
    const a = h.enemy('mite', { d: 7.2, hp: 1e6 });
    h.ctx.waveActive = false; // keep Flash Freeze out of it
    h.step(1);
    for (let i = 0; i < 3; i++) h.fire(t);
    expect(t.pips).toBe(3);
    expect(t.pipsMax).toBe(N('snare.frost.4', 'every'));
    const b = h.enemy('mite', { d: 7.3, hp: 1e6 });
    expect(St.freeze(a, h.ctx)).toBe(true);
    const la = lost(a);
    h.fire(t);
    expect(h.fx.count('ability_snare.frost.4')).toBe(1);
    expect(lost(a) - la).toBeCloseTo(lost(b) * N('snare.frost.4', 'damage_mul'));
    expect(St.isFrozen(a, h.ctx.time)).toBe(false);
    expect(St.freeze(a, h.ctx)).toBe(false); // immunity starts at the thaw
    expect(b.slowUntil).toBe(0);             // the heat pulse does not slow
    h.fire(t);
    expect(b.slowUntil).toBeGreaterThan(h.ctx.time);
  });

  test('frost.5 Standstill: every 12 s a pulse of 2.5x range freezes all non-bosses; bosses full slow 1.5 s', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [5, 0, 0], at: AT });
    const out = h.enemy('mite', { d: 9, hp: 1e6 });   // 2.1 tiles: outside 1.08, inside 2.7
    const b = h.enemy('boss', { d: 8.7, hp: 1e6 });
    h.enemy('mite', { d: 7.2, hp: 1e6 });
    h.step(N('snare.frost.5', 'every'));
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
  test('brittle.1 Brittle: enemies it slows are Exposed +20% for as long as the slow', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 1, 0], at: AT });
    const e = h.enemy('mite', { d: 7, hp: 1e6 });
    h.fire(t);
    expect(e.exposed).toBeCloseTo(N('snare.brittle.1', 'exposed'));
    expect(e.exposedUntil).toBeCloseTo(e.slowUntil);
    // a Snare without it slows but does not expose
    const h2 = harness();
    const p = h2.tower('snare', { at: AT });
    const u = h2.enemy('mite', { d: 7, hp: 1e6 });
    h2.fire(p);
    expect(u.slowUntil).toBeGreaterThan(0);
    expect(u.exposedUntil).toBe(0);
  });

  test('brittle.2 Wide Field: range x1.7, damage x0.5; with Rapid Pulse they multiply', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [0, 2, 0], at: AT });
    expect(t.s.range).toBeCloseTo(base.s.range * N('snare.brittle.2', 'range_mul'));
    expect(t.s.dmg).toBeCloseTo(base.s.dmg * N('snare.brittle.2', 'damage_mul'));
    const both = h.tower('snare', { paths: [2, 2, 0], at: [8, 7] });
    expect(both.s.range).toBeCloseTo(base.s.range * 0.6 * 1.7);
    expect(both.s.rate).toBeCloseTo(base.s.rate * 3);
    expect(both.s.dmg).toBeCloseTo(base.s.dmg * 0.8 * 0.5);
    const far = h.enemy('mite', { d: 9.5, hp: 1e6 }); // 2.4 tiles
    h.fire(t);
    expect(lost(far)).toBeGreaterThan(0);
  });

  test('brittle.3 Cool Heads: non-Snare towers within 1.5 tiles x1.2 rate, strongest wins', () => {
    const h = harness();
    h.tower('snare', { paths: [0, 3, 0], at: AT });
    h.tower('snare', { paths: [0, 3, 0], at: [5, 4] });
    const n1 = h.tower('shooter', { at: [6, 3] });
    const diag = h.tower('shooter', { at: [6, 4] });
    const far = h.tower('shooter', { at: [8, 3] });
    const sn = h.tower('snare', { at: [4, 3] });
    h.recompute();
    expect(n1.coolRate).toBeCloseTo(N('snare.brittle.3', 'rate_mul'));
    expect(diag.coolRate).toBeCloseTo(N('snare.brittle.3', 'rate_mul')); // two Cool Heads: not 1.44
    expect(n1.marks & TM_COOLED).toBeTruthy();
    expect(far.coolRate).toBe(1);
    expect(sn.coolRate).toBe(1);
  });

  test('brittle.4 Anchor: big enemies take x3 without crowd falloff; bosses 75% of the slow', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 4, 0], at: AT });
    const mites: SimEnemy[] = [];
    for (let i = 0; i < 12; i++) mites.push(h.enemy('mite', { d: 5.5 + i * 0.2, hp: 1e6 }));
    const brute = h.enemy('brute', { d: 7, hp: 1e6, armor: 0 });
    const boss = h.enemy('boss', { d: 7.4, hp: 1e6, armor: 0 });
    h.fire(t);
    const n = 14, f = Math.sqrt(8 / n);
    expect(lost(brute) / lost(mites[0])).toBeCloseTo(N('snare.brittle.4', 'damage_mul_large') / f, 3);
    expect(lost(boss)).toBeCloseTo(lost(brute));
    expect(boss.slow).toBeCloseTo(t.s.slow * N('snare.brittle.4', 'boss_slow_share'));
    expect(h.fx.count('ability_snare.brittle.4')).toBe(2);
  });

  test('brittle.5 Shared Chill: towers within 2.5 tiles carry the strongest chill; hits slow 1 s and expose', () => {
    const h = harness();
    const weak = h.tower('snare', { paths: [0, 5, 0], at: AT });
    const strong = h.tower('snare', { paths: [0, 5, 0], at: [7, 4], lv: [0, 0, 5] });
    const sh = h.tower('shooter', { at: [6, 5] });  // 2.2 from weak, 1.4 from strong
    const far = h.tower('shooter', { at: [11, 3] });
    const rally = h.tower('rally', { at: [6, 4] });
    h.recompute();
    expect(sh.chillSrc).toBe(strong);
    expect(sh.marks & TM_CHILLED).toBeTruthy();
    expect(far.chillSrc).toBe(null);
    expect(rally.chillSrc).toBe(null);
    expect(weak.chillSrc).toBe(strong); // other Snares carry it too
    const e = h.enemy('mite', { d: 30, hp: 1e6 }); // anywhere on the board
    sharedChillHit(sh, e, h.ctx);
    expect(e.slow).toBeCloseTo(strong.s.slow);
    expect(e.slowUntil).toBeCloseTo(h.ctx.time + N('snare.brittle.5', 'slow_time'));
    expect(e.exposed).toBeCloseTo(N('snare.brittle.1', 'exposed'));
    const b = h.enemy('boss', { d: 30 });
    sharedChillHit(sh, b, h.ctx);
    expect(b.slow).toBeCloseTo(strong.s.slow * 0.5);
    const vars: Record<string, number> = {};
    for (const f of weak.hk.cardVars ?? []) f(weak, vars, h.ctx);
    expect(vars.n_near).toBeGreaterThanOrEqual(2);
    // not a carrier: nothing
    const z = h.enemy('mite', { d: 31 });
    sharedChillHit(far, z, h.ctx);
    expect(z.slowUntil).toBe(0);
  });
});

// =====================================================================================================
describe('C. Tide', () => {
  test('tide.1 Undertow: each pulse shoves non-bosses back 0.12; one push per 0.25 s; bosses stay', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 1], at: AT });
    const e = h.enemy('mite', { d: 7, hp: 1e6 });
    const b = h.enemy('boss', { d: 7.5, hp: 1e6 });
    h.fire(t);
    expect(e.d).toBeCloseTo(7 - N('snare.tide.1', 'push'));
    expect(e.pushed).toBeCloseTo(N('snare.tide.1', 'push'));
    h.fire(t);
    expect(e.d).toBeCloseTo(7 - N('snare.tide.1', 'push'));
    h.step(0.3);
    h.fire(t);
    expect(e.d).toBeCloseTo(7 - 2 * N('snare.tide.1', 'push'));
    expect(b.d).toBe(7.5);
  });

  test('tide.2 Long Throw: aims up to 2x range by targeting mode; field range x0.65 there', () => {
    const h = harness();
    const base = plain(h);
    const t = h.tower('snare', { paths: [0, 0, 2], at: AT });
    expect(t.s.range).toBeCloseTo(base.s.range * N('snare.tide.2', 'reach_mul'));
    const target = h.enemy('mite', { d: 10, hp: 1e6 });   // 3 tiles from the tower
    const nearIt = h.enemy('mite', { d: 10.8, hp: 1e6 }); // next to the target
    const home = h.enemy('mite', { d: 6, hp: 1e6 });      // near the tower, far from the target
    h.fire(t);
    expect(lost(target)).toBeGreaterThan(0);
    expect(lost(nearIt)).toBeGreaterThan(0);
    expect(lost(home)).toBe(0);
    expect(h.fx.count('ability_snare.tide.2')).toBe(1);
    // 'last' aims at the rearmost
    t.mode = 'last';
    h.fire(t);
    expect(lost(home)).toBeGreaterThan(0);
  });

  test('tide.3 Gather: enemies ahead of the centre are pulled back up to 0.2, offset halved; bosses stay', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 3], at: AT, mode: 'last' });
    const c = h.enemy('mite', { d: 6.6, hp: 1e6, off: 0.3 });   // rearmost: the field centre
    const a1 = h.enemy('mite', { d: 7.0, hp: 1e6, off: 0.3 });
    const a2 = h.enemy('mite', { d: 6.65, hp: 1e6, off: 0.3 });
    const boss = h.enemy('boss', { d: 7.2, hp: 1e6 });
    h.fire(t);
    expect(a1.d).toBeCloseTo(7.0 - N('snare.tide.3', 'pull'));
    expect(a1.off).toBeCloseTo(0.3 * N('snare.tide.3', 'offset_mul'));
    expect(a2.d).toBeCloseTo(6.65 - N('snare.tide.1', 'push')); // Undertow is the stronger shove here
    expect(c.d).toBeCloseTo(6.6 - N('snare.tide.1', 'push'));
    expect(c.off).toBe(0.3);
    expect(boss.d).toBe(7.2);
  });

  test('tide.4 Spreading Chill: a slowed enemy dying passes its slow and 50% pulse damage within 1 tile', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 4], at: AT });
    const other = h.tower('snare', { at: [9, 1] });
    const v = h.enemy('mite', { d: 20, hp: 10 });
    const n1 = h.enemy('mite', { d: 20.5, hp: 1e6 });
    const n2 = h.enemy('mite', { d: 22, hp: 1e6 });
    St.slow(v, t.s.slow, t.s.dur, t, h.ctx);
    h.hit(t, v, 1e9);
    h.flushDeaths();
    expect(n1.slow).toBeCloseTo(t.s.slow);
    expect(n1.slowSrc).toBe(t.id);
    expect(n1.slowUntil).toBeCloseTo(h.ctx.time + t.s.dur);
    expect(lost(n1)).toBeCloseTo(t.s.dmg * N('snare.tide.4', 'damage_share'));
    expect(n2.slowUntil).toBe(0);
    expect(h.fx.count('ability_snare.tide.4')).toBe(1);
    // slowed by another tower, or only frozen: nothing spreads
    const w = h.enemy('mite', { d: 25, hp: 10 });
    const m = h.enemy('mite', { d: 25.3, hp: 1e6 });
    St.slow(w, 0.5, 2, other, h.ctx);
    h.hit(t, w, 1e9);
    const f = h.enemy('mite', { d: 27, hp: 10 });
    const m2 = h.enemy('mite', { d: 27.3, hp: 1e6 });
    St.freeze(f, h.ctx);
    h.hit(t, f, 1e9);
    h.flushDeaths();
    expect(m.slowUntil).toBe(0);
    expect(m2.slowUntil).toBe(0);
    expect(St.isFrozen(m2, h.ctx.time)).toBe(false);
  });

  test('tide.5 Riptide: every 10 s a wave rolls 3 tiles up the lane; everyone passed shoved 1 (bosses 0.3) once', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 5], at: AT });
    const head = h.enemy('mite', { d: 7, hp: 1e6 });
    const mid = h.enemy('mite', { d: 6.5, hp: 1e6 });
    const back = h.enemy('mite', { d: 5.5, hp: 1e6 });
    const boss = h.enemy('boss', { d: 6.2, hp: 1e6 });
    h.step(N('snare.tide.5', 'every'));
    expect(t.meter).toBe(1);
    h.fire(t);
    expect(h.fx.count('ability_snare.tide.5')).toBe(1);
    expect(h.zones.filter((z) => z.kind === 'wave').length).toBe(1);
    const d0 = [head.d, mid.d, back.d, boss.d];
    h.step(1);
    expect(h.zones.filter((z) => z.kind === 'wave').length).toBe(0);
    expect(d0[0] - head.d).toBeCloseTo(N('snare.tide.5', 'push'));
    expect(d0[1] - mid.d).toBeCloseTo(N('snare.tide.5', 'push'));
    expect(d0[2] - back.d).toBeCloseTo(N('snare.tide.5', 'push'));
    expect(d0[3] - boss.d).toBeCloseTo(N('snare.tide.5', 'push_boss'));
    expect(back.slow).toBeCloseTo(N('snare.tide.5', 'slow'));
    expect(boss.slow).toBeCloseTo(N('snare.tide.5', 'slow') * 0.5);
    expect(t.meter).toBeLessThan(1);
    // no second wave before the timer is ready again
    h.fire(t);
    expect(h.fx.count('ability_snare.tide.5')).toBe(1);
  });

  test('tide.5 Riptide: selling the tower ends its wave', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 5], at: AT });
    h.enemy('mite', { d: 7, hp: 1e6 });
    h.step(N('snare.tide.5', 'every'));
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
      const es = [h.enemy('mite', { d: 7.1, hp: 1e6 }), h.enemy('brute', { d: 7.3, hp: 1e6 }), h.enemy('boss', { d: 6.9, hp: 1e6 })];
      run(h, [t], 15);
      for (const e of es) { expect(Number.isFinite(e.d)).toBe(true); expect(e.d).toBeGreaterThanOrEqual(0); }
      expect(es.some((e) => lost(e) > 0)).toBe(true);
    }
  });

  test('pure Frost (5-0-0): freezes, thermal shocks and standstills over a minute', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [5, 0, 0], at: AT });
    h.enemy('mite', { d: 7.2, hp: 1e9 });
    run(h, [t], 60);
    expect(h.fx.count('ability_snare.frost.1')).toBeGreaterThan(0);
    expect(h.fx.count('ability_snare.frost.4')).toBeGreaterThan(0);
    expect(h.fx.count('ability_snare.frost.5')).toBeGreaterThanOrEqual(4);
  });

  test('pure Brittle (0-5-0): wide exposed field; Cool Heads and Shared Chill on neighbours', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 5, 0], at: AT });
    const sh = h.tower('shooter', { at: [6, 3] });
    h.recompute();
    expect(sh.coolRate).toBeGreaterThan(1);
    expect(sh.chillSrc).toBe(t);
    const e = h.enemy('mite', { d: 9.4, hp: 1e9 });
    run(h, [t], 2);
    expect(e.exposed).toBeGreaterThan(0);
  });

  test('pure Tide (0-0-5): thrown field, knots and waves, all inside the push budget', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 0, 5], at: AT });
    const es = [6.5, 7, 7.5, 8].map((d) => h.enemy('mite', { d, hp: 1e9 }));
    run(h, [t], 40);
    expect(h.fx.count('ability_snare.tide.5')).toBeGreaterThanOrEqual(3);
    for (const e of es) expect(e.pushed).toBeLessThanOrEqual(St.PUSH_BUDGET_SMALL + 1e-9);
  });

  test('Shatterstorm (3-2-0): a tiny furious field that freezes, exposes and shatters', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 2, 0], at: AT });
    expect(t.s.range).toBeCloseTo(1.8 * 0.6 * 1.7);
    const es = [7, 7.3, 7.6].map((d) => h.enemy('mite', { d, hp: 1e9 }));
    h.step(N('snare.frost.1', 'every'));
    h.fire(t);
    for (const e of es) {
      expect(St.isFrozen(e, h.ctx.time)).toBe(true);
      expect(e.eflags & EF_IN_SHATTER).toBeTruthy();
      expect(e.exposed).toBeCloseTo(0.2);
    }
  });

  test('Tide 2 + Frost 3 (3-0-2): a thrown field that freezes and shatters far away', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 2], at: AT });
    // reach 1.8 x0.6 x2 = 2.16, thrown field 0.7: both ~1.8-2 tiles away, outside the field round the tower
    const far = h.enemy('mite', { d: 8.6, hp: 100 });
    const n1 = h.enemy('mite', { d: 8.9, hp: 100 });   // 'first': the field lands on it
    h.step(N('snare.frost.1', 'every'));
    h.fire(t);
    expect(St.isFrozen(far, h.ctx.time)).toBe(true);
    h.step(0.3); // the 4 Hz refresh keeps the thrown field's flag
    expect(far.eflags & EF_IN_SHATTER).toBeTruthy();
    const hp = n1.hp;
    h.hit(t, far, 1e9);
    h.flushDeaths();
    expect(hp - n1.hp).toBeCloseTo(10);
  });

  test('Brittle 3 + Tide 2 (0-3-2): exposes a far field and cools neighbours', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 3, 2], at: AT });
    const sh = h.tower('shooter', { at: [6, 3] });
    h.recompute();
    expect(sh.coolRate).toBeCloseTo(1.2);
    const e = h.enemy('mite', { d: 10.5, hp: 1e9 });
    h.fire(t);
    expect(e.exposed).toBeCloseTo(0.2);
    void t;
  });
});

// =====================================================================================================
describe('limits: the snare can never lock the game', () => {
  /** The strongest freezing board: two Frost 5, a Shatterstorm and a Flash/Wide/Long Throw Snare round one
   *  spot, plus the Deep Freeze perk at its cap (50% per pulse). */
  function freezeBoard(h: Harness): SimTower[] {
    h.ctx.mods.t.snare.freeze = 0.5;
    const ts = [
      h.tower('snare', { paths: [5, 0, 0], at: [5, 3] }),
      h.tower('snare', { paths: [5, 0, 0], at: [5, 1] }),
      h.tower('snare', { paths: [3, 2, 0], at: [6, 3] }),
      h.tower('snare', { paths: [1, 2, 2], at: [4, 1], lv: [0, 12, 10] }),
    ];
    return ts;
  }

  test('freeze: never longer than 1.5 s, always 1.5 s immunity after, at most half the time, never bosses', () => {
    const h = harness(3);
    const ts = freezeBoard(h);
    for (const t of ts) t.s.slow = 0.99; // a slow far past the cap, as if every bonus stacked
    const m = h.enemy('mite', { d: 7, hp: 1e12 });
    const r = h.enemy('runner', { d: 7.4, hp: 1e12 });
    const b = h.enemy('boss', { d: 7.2, hp: 1e12 });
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
        expect(e.frozenUntil - time).toBeLessThanOrEqual(FREEZE_TIME + 1e-9);
      });
      expect(St.isFrozen(b, time)).toBe(false);
      expect(b.slow).toBeLessThanOrEqual(MAX_SLOW);
    });
    for (const s of state) {
      expect(s.freezes).toBeGreaterThan(5);                     // the board really tried
      expect(s.maxRun).toBeLessThanOrEqual(FREEZE_TIME + DT + 1e-9);
      expect(s.minGap).toBeGreaterThanOrEqual(FREEZE_IMMUNE - DT - 1e-9);
      expect(s.frozenSteps / steps).toBeLessThanOrEqual(0.5 + 0.02);
    }
  });

  test('slow cap: Flash Freeze, Standstill and Anchor bosses never pass 85%', () => {
    const h = harness();
    const ts = [
      h.tower('snare', { paths: [5, 0, 0], at: [5, 3] }),
      h.tower('snare', { paths: [0, 4, 1], at: [6, 3] }),
    ];
    for (const t of ts) t.s.slow = 5;
    const b = h.enemy('boss', { d: 7.2, hp: 1e12 });
    const e = h.enemy('mite', { d: 7, hp: 1e12 });
    run(h, ts, 30, () => {
      expect(b.slow).toBeLessThanOrEqual(MAX_SLOW);
      expect(e.slow).toBeLessThanOrEqual(MAX_SLOW);
    });
    expect(b.slow).toBeGreaterThan(0.5);
    const sh = h.tower('shooter', { at: [11, 3] });
    const chill = h.tower('snare', { paths: [0, 5, 0], at: [11, 4] });
    h.recompute();
    chill.s.slow = 5;
    sharedChillHit(sh, b, h.ctx);
    expect(b.slow).toBeLessThanOrEqual(MAX_SLOW);
  });

  test('push budget: the strongest shoving board never moves anyone toward the exit or past its lifetime budget', () => {
    const h = harness(5);
    const ts = [
      h.tower('snare', { paths: [0, 0, 5], at: [5, 3] }),
      h.tower('snare', { paths: [0, 0, 5], at: [6, 1] }),
      h.tower('snare', { paths: [2, 0, 3], at: [4, 3], mode: 'last' }),
      h.tower('snare', { paths: [0, 2, 3], at: [7, 3], mode: 'thickest' }),
    ];
    const es = [
      h.enemy('mite', { d: 7, hp: 1e12 }), h.enemy('mite', { d: 8, hp: 1e12, off: 0.3 }),
      h.enemy('brute', { d: 7.5, hp: 1e12 }), h.enemy('boss', { d: 6.5, hp: 1e12 }),
      h.enemy('runner', { d: 5, hp: 1e12 }),
    ];
    const start = es.map((e) => e.d);
    let last = es.map((e) => e.d);
    run(h, ts, 120, () => {
      es.forEach((e, i) => {
        expect(e.d).toBeLessThanOrEqual(last[i] + 1e-9);                 // never toward the exit
        expect(last[i] - e.d).toBeLessThanOrEqual(St.PUSH_MAX + 1e-9);  // one push at most 1 tile
        expect(e.pushed).toBeLessThanOrEqual(St.pushBudget(e) + 1e-9);
        expect(start[i] - e.d).toBeLessThanOrEqual(St.pushBudget(e) + 1e-9);
      });
      last = es.map((e) => e.d);
    });
    // the board did spend the budgets: the limit, not a lack of pushes, is what held them
    expect(es.filter((e) => e.pushed > St.pushBudget(e) - 1e-6).length).toBeGreaterThanOrEqual(2);
    expect(es[3].pushed).toBeLessThanOrEqual(St.PUSH_BUDGET_BOSS + 1e-9);
  });

  test('live cap: while crowd control is suspended no freeze, no shove, no knot, but damage still lands', () => {
    const h = harness();
    h.ctx.mods.t.snare.freeze = 0.5;
    const ts = [
      h.tower('snare', { paths: [5, 0, 0], at: [5, 3] }),
      h.tower('snare', { paths: [0, 0, 5], at: [5, 1] }),
      h.tower('snare', { paths: [2, 0, 3], at: [6, 3], mode: 'last' }),
    ];
    const es = [h.enemy('mite', { d: 7, hp: 1e12, off: 0.3 }), h.enemy('mite', { d: 7.6, hp: 1e12, off: 0.3 }), h.enemy('boss', { d: 7.3, hp: 1e12 })];
    h.ctx.full = true;
    run(h, ts, 40, () => {
      for (const e of es) {
        expect(St.isFrozen(e, h.ctx.time)).toBe(false);
        expect(e.pushed).toBe(0);
        expect(e.off === 0.3 || e.boss).toBe(true);
      }
    });
    expect(es[0].d).toBe(7);
    expect(es[1].d).toBe(7.6);
    expect(h.fx.count('ability_snare.frost.5')).toBeGreaterThan(0);
    expect(h.fx.count('ability_snare.tide.5')).toBeGreaterThan(0);
    for (const e of es) expect(lost(e)).toBeGreaterThan(0);
  });

  test('hits per pulse: at most 48 damage hits, but every enemy in the field is slowed', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [0, 2, 0], at: AT });
    const es: SimEnemy[] = [];
    for (let i = 0; i < 120; i++) es.push(h.enemy('mite', { d: 5 + (i % 40) * 0.1, off: ((i % 3) - 1) * 0.2, hp: 1e6 }));
    h.fire(t);
    expect(es.filter((e) => lost(e) > 0).length).toBe(48);
    expect(es.filter((e) => e.slowUntil > h.ctx.time).length).toBe(120);
  });

  test('death-queue effects respect the hit cap and do not recurse through hooks', () => {
    const h = harness();
    const t = h.tower('snare', { paths: [3, 0, 0], at: AT });
    const es: SimEnemy[] = [];
    for (let i = 0; i < 80; i++) es.push(h.enemy('mite', { d: 7.2, off: (i % 5) * 0.04, hp: 100 }));
    h.step(N('snare.frost.1', 'every'));
    h.fire(t);
    const v = es[0];
    const before = es.map((e) => e.hp);
    h.hit(t, v, 1e9);
    h.flushDeaths();
    const burst = es.filter((e, i) => e !== v && e.hp < before[i]).length;
    expect(burst).toBeLessThanOrEqual(48);
    expect(burst).toBeGreaterThan(0);
  });
});

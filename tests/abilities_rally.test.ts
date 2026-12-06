// Rally abilities through the harness. The harness has no Rally boost pass, so `full()` below reproduces the
// core's recompute order for boosts (BUILD_PLAN section 2, item 2): stats hooks, Rally pass with `boost` hooks
// and strongest wins, `aura` hooks, finish (dmg x(1+bd) x ascend, rate x(1+br), range + rangeAdd).
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import type { AbilityCtx, BoostOut, SimEnemy, SimTower } from '../src/abilities/api';
import type { Game } from '../src/game';
import { advanceTo, dummy, recorder, rich } from './helpers';
import { FAMILY_IDS } from '../src/data/ages';
import { EF_MARKED, SM_MARKED, TM_ASCENDED, TM_CHAMPION, TM_LOOKOUT } from '../src/data/marks';
import { num } from '../src/abilities/define';
import { borrowHit, borrowPreHit, makeChampion, rallyLiveMul } from '../src/abilities/rally';
import { FAMILY_MODULES } from '../src/abilities/registry';
import { pushBudget } from '../src/abilities/statuses';
import type { TowerId } from '../src/types';

const BIT = (f: TowerId) => 1 << FAMILY_IDS.indexOf(f);

function full(h: Harness): void {
  h.recompute(); // stats hooks, reset of received fields, aura hooks
  const out: BoostOut = { dmg: 0, rate: 0, rangeAdd: 0 };
  for (const X of h.towers) {
    X.bd = 0; X.br = 0; X.boostSrc = 0;
    if (X.type === 'rally' || X.type === 'treasury') { X.buffed = false; continue; }
    for (const R of h.towers) {
      if (R.type !== 'rally' || R === X) continue;
      const dx = R.x - X.x, dy = R.y - X.y;
      const inR = dx * dx + dy * dy <= R.s.range * R.s.range + 1e-6;
      out.dmg = inR ? R.s.buffDmg : 0; out.rate = inR ? R.s.buffRate : 0; out.rangeAdd = 0;
      if (R.hk.boost) for (const f of R.hk.boost) f(R, X, out, inR, h.ctx);
      if (out.dmg > X.bd) { X.bd = out.dmg; X.boostSrc = R.id; }
      if (out.rate > X.br) X.br = out.rate;
      if (out.rangeAdd > X.rangeAdd) X.rangeAdd = out.rangeAdd;
    }
    X.buffed = X.bd > 0 || X.br > 0;
  }
  for (const R of h.towers) if (R.hk.aura) for (const f of R.hk.aura) f(R, h.ctx); // aura again, after the pass
  for (const X of h.towers) {
    X.s.dmg *= (1 + X.bd) * X.ascend;
    X.s.rate *= (1 + X.br) * X.coolRate * X.payRate;
    X.s.range += X.rangeAdd;
  }
}

/** Counts ctx.freeShot calls per tower id (and the most in one step). */
function spyFree(h: Harness) {
  const counts = new Map<number, number>();
  const orig = h.ctx.freeShot.bind(h.ctx);
  let perStep = 0, maxPerStep = 0, lastT = -1;
  (h.ctx as { freeShot: (t: SimTower) => boolean }).freeShot = (t: SimTower) => {
    if (h.ctx.time !== lastT) { lastT = h.ctx.time; perStep = 0; }
    perStep++; if (perStep > maxPerStep) maxPerStep = perStep;
    counts.set(t.id, (counts.get(t.id) ?? 0) + 1);
    return orig(t);
  };
  return { n: (t: SimTower) => counts.get(t.id) ?? 0, max: () => maxPerStep, total: () => [...counts.values()].reduce((a, b) => a + b, 0) };
}

const big = (h: Harness, x = 4.5, y = 2.5, type: 'mite' | 'brute' | 'boss' = 'mite', hp = 1e7): SimEnemy =>
  h.enemy(type, { x, y, hp, armor: 0 });

// Layout: lane row 2 (y 2.5) runs past the Rally at tile (3,3); neighbours at (2,3) (4,3) (2,4) (3,4) (4,4);
// (6,3) is outside its 1.8-tile range.
function setup(paths: [number, number, number], o: { age?: number; lv?: [number, number, number] } = {}) {
  const h = harness();
  const R = h.tower('rally', { paths, at: [3, 3], age: (o.age ?? 1) as 1, lv: o.lv });
  return { h, R };
}

describe('rally.drums (A)', () => {
  test('Volley Call: every boosted tower with a target fires a free shot on the beat; nothing out of range or between waves', () => {
    const { h, R } = setup([1, 0, 0]);
    const s1 = h.tower('shooter', { at: [4, 3] });
    const far = h.tower('shooter', { at: [6, 3] });
    full(h);
    big(h, 4.5, 2.5); big(h, 6.5, 2.5);
    const spy = spyFree(h);
    const interval = num('rally.drums.1', 'beat') / (1 + R.s.buffRate);
    h.step(interval - 0.1);
    expect(spy.n(s1)).toBe(0);
    h.step(0.2);
    expect(spy.n(s1)).toBe(1);
    expect(spy.n(far)).toBe(0);
    expect(h.fx.count('ability_rally.drums.1')).toBe(1);
    expect(R.meter).toBeGreaterThanOrEqual(0);
    h.ctx.waveActive = false;
    h.step(interval * 3);
    expect(spy.n(s1)).toBe(1); // timers run only while a wave is on the board
  });

  test('Volley Call from two overlapping Rallies applies once: the tower follows the faster beat', () => {
    const h = harness();
    const fast = h.tower('rally', { paths: [1, 0, 0], at: [3, 3], age: 1, lv: [0, 12, 0] });
    h.tower('rally', { paths: [1, 0, 0], at: [5, 3], age: 1 });
    const s = h.tower('shooter', { at: [4, 3] });
    full(h); big(h);
    const spy = spyFree(h);
    h.step(30);
    const beats = Math.floor(30 / (num('rally.drums.1', 'beat') / (1 + fast.s.buffRate)));
    expect(spy.n(s)).toBe(beats);
  });

  test('Volley Call: a faster rate boost (Tempo) speeds up the beat', () => {
    const count = (lv: [number, number, number]) => {
      const { h } = setup([1, 0, 0], { lv });
      const s = h.tower('shooter', { at: [4, 3] });
      full(h); big(h);
      const spy = spyFree(h);
      h.step(20);
      return spy.n(s);
    };
    expect(count([0, 12, 0])).toBeGreaterThan(count([0, 0, 0]));
  });

  test('Shock Ring: hits for half the average boosted hit, crowd falloff, at most 48 hits', () => {
    const { h, R } = setup([2, 0, 0]);
    const s = h.tower('shooter', { at: [4, 3] });
    full(h);
    const e = big(h, 4.5, 2.5);
    h.step(3.05);
    const ring = 1e7 - e.hp - (s.dealt); // the shooter's own free shot is credited to it
    expect(R.dealt).toBeCloseTo(num('rally.drums.2', 'share_of_avg_hit') * s.s.dmg, 5);
    expect(ring).toBeCloseTo(R.dealt, 5);
    expect(h.fx.count('ability_rally.drums.2')).toBe(1);

    // a crowd: 60 enemies in reach -> at most 48 hit, each for less
    const h2 = setup([2, 0, 0]);
    h2.h.tower('shooter', { at: [4, 3] });
    full(h2.h);
    (h2.h.ctx as { freeShot: (t: SimTower) => boolean }).freeShot = () => false; // only the ring hits
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < 60; i++) crowd.push(big(h2.h, 2.6 + (i % 30) * 0.08, 2.5));
    h2.h.step(3.05);
    const hit = crowd.filter((x) => x.hp < 1e7);
    expect(hit.length).toBe(48);
    const ringHits = crowd.filter((x) => x.lastSrc === h2.R);
    expect(ringHits.length).toBe(48);
    expect(1e7 - ringHits[ringHits.length - 1].hp).toBeLessThan(R.dealt);
  });

  test('Crescendo: ramps to double while its towers keep firing, falls when idle; rate part capped at +200%', () => {
    const { h, R } = setup([3, 0, 0], { lv: [0, 12, 0] });
    const s = h.tower('shooter', { at: [4, 3] });
    full(h);
    const e = big(h, 6.5, 6.5); // off the rally's ring reach: only manual hits
    expect((s.dynDmgIn ?? 1)).toBe(1);
    for (let i = 0; i < 40; i++) { h.hit(s, e, 1); h.step(0.25); } // 10 s of firing
    expect(R.ab[5]).toBeCloseTo(1, 5);
    expect(rallyLiveMul(R)).toBeCloseTo(2, 5);
    expect((s.dynDmgIn ?? 1)).toBeCloseTo((1 + 2 * s.bd) / (1 + s.bd), 5);
    expect((s.dynRateIn ?? 1)).toBeCloseTo((1 + 2 * s.br) / (1 + s.br), 5);
    h.step(4); // idle: falls 1/3 per second
    expect(R.ab[5]).toBeLessThan(0.1);
    h.step(1);
    expect((s.dynDmgIn ?? 1)).toBeCloseTo(1, 5);
  });

  test('Crescendo with Champion: the rate part never passes +200%', () => {
    const { h, R } = setup([3, 2, 0], { lv: [0, 12, 0], age: 5 });
    const s = h.tower('shooter', { at: [4, 3], age: 0 });
    full(h);
    expect(s.br).toBeLessThanOrEqual(2 + 1e-9);
    const e = big(h, 6.5, 6.5);
    for (let i = 0; i < 40; i++) { h.hit(s, e, 1); h.step(0.25); }
    expect(R.ab[5]).toBeCloseTo(1, 5);
    expect((1 + s.br) * (s.dynRateIn ?? 1)).toBeLessThanOrEqual(3 + 1e-9);
    expect((s.dynDmgIn ?? 1)).toBeGreaterThan(1.5);
  });

  test('Rout: the ring shoves non-bosses within the budget and slows; bosses are only slowed; nothing at the live cap', () => {
    const { h, R } = setup([4, 0, 0]);
    h.tower('shooter', { at: [4, 3] });
    full(h);
    const m = big(h, 3.5, 2.5);
    const b = big(h, 2.5, 2.5, 'boss');
    const d0 = m.d, bd0 = b.d;
    const interval = num('rally.drums.1', 'beat') / (1 + R.s.buffRate);
    h.step(interval + 0.02);
    expect(m.d).toBeCloseTo(d0 - num('rally.drums.4', 'push'), 5);
    expect(m.slow).toBeCloseTo(num('rally.drums.4', 'slow'), 5);
    expect(b.d).toBe(bd0);
    expect(b.slow).toBeGreaterThan(0);
    expect(h.fx.count('ability_rally.drums.4')).toBe(1);
    // many beats: the push budget holds
    h.step(interval * 30);
    expect(m.pushed).toBeLessThanOrEqual(pushBudget(m) + 1e-9);
    expect(m.pushed).toBeGreaterThan(0.5);
    // live cap
    const h2 = setup([4, 0, 0]);
    h2.h.tower('shooter', { at: [4, 3] });
    full(h2.h);
    const m2 = big(h2.h, 3.5, 2.5);
    h2.h.ctx.full = true;
    h2.h.step(interval + 0.02);
    expect(m2.pushed).toBe(0);
    expect(m2.hp).toBeLessThan(1e7); // damage still works
  });

  test('Grand Volley: every 4th beat each boosted tower fires 5 free shots over 1 s; at most 20 free shots per step', () => {
    const { h, R } = setup([5, 0, 0]);
    const s = h.tower('shooter', { at: [4, 3] });
    full(h);
    big(h, 4.5, 2.5);
    const spy = spyFree(h);
    const interval = num('rally.drums.1', 'beat') / (1 + R.s.buffRate);
    h.step(interval * 3 + 0.05);
    expect(spy.n(s)).toBe(3);
    expect(R.pips).toBe(3);
    h.step(interval);
    const at4 = spy.n(s);
    expect(at4).toBeLessThan(3 + 1 + 5); // spread: not all at once
    h.step(1.05);
    expect(spy.n(s)).toBe(3 + 1 + 5);
    expect(h.fx.count('ability_rally.drums.5')).toBe(1);

    // 5 Grand Volley Rallies around 8 towers each... the per-step budget holds
    const h2 = harness();
    for (let i = 0; i < 4; i++) h2.tower('rally', { paths: [5, 0, 0], at: [3 + (i % 2) * 2, 3 + Math.floor(i / 2) * 3], age: 1 });
    for (const [c, r] of [[2, 3], [4, 3], [6, 3], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [2, 6], [3, 6], [4, 6], [5, 7]] as const) h2.tower('shooter', { at: [c, r] });
    full(h2);
    for (let i = 0; i < 30; i++) big(h2, 1.5 + (i % 8) * 0.9, i < 15 ? 2.5 : 5.5);
    const spy2 = spyFree(h2);
    h2.step(20);
    expect(spy2.total()).toBeGreaterThan(40);
    expect(spy2.max()).toBeLessThanOrEqual(20);
  });
});

describe('rally.banner (B)', () => {
  test('Champion: x3 boost to the tower with most damage dealt, nothing to the rest; tether and pennant; Make champion', () => {
    const h = harness();
    const a = h.tower('shooter', { at: [4, 3] });
    const b = h.tower('shooter', { at: [2, 4] });
    a.dealt = 10; b.dealt = 500;
    const R = h.tower('rally', { paths: [0, 1, 0], at: [3, 3], age: 1 });
    full(h);
    expect(b.bd).toBeCloseTo(3 * R.s.buffDmg, 9);
    expect(a.bd).toBe(0);
    expect(R.link).toBe(b.id);
    expect(b.marks & TM_CHAMPION).toBeTruthy();
    expect(a.marks & TM_CHAMPION).toBeFalsy();
    // sticky while valid; the player can choose
    a.dealt = 1e6; full(h);
    expect(R.link).toBe(b.id);
    expect(makeChampion(R, a.id, h.ctx)).toBe(true);
    full(h);
    expect(a.bd).toBeCloseTo(3 * R.s.buffDmg, 9);
    expect(b.bd).toBe(0);
    expect(b.marks & TM_CHAMPION).toBeFalsy();
    // a far tower cannot be champion
    const far = h.tower('shooter', { at: [7, 3] });
    expect(makeChampion(R, far.id, h.ctx)).toBe(false);
    // the champion's boost still loses to a stronger Rally (strongest wins), the other tower gets that Rally's
    const R2 = h.tower('rally', { at: [3, 4], age: 1, lv: [20, 0, 0] });
    full(h);
    expect(b.bd).toBeCloseTo(R2.s.buffDmg, 9);
  });

  test('Mentor: older towers get +50% boost per age they lag (champion included); same age unchanged', () => {
    const { h, R } = setup([0, 2, 0], { age: 4 });
    const old = h.tower('shooter', { at: [4, 3], age: 0 });
    old.dealt = 100;
    h.tower('shooter', { at: [2, 4], age: 4 });
    full(h);
    expect(old.bd).toBeCloseTo(R.s.buffDmg * 3 * (1 + num('rally.banner.2', 'per_age_gap') * 4), 9);
    expect(old.br).toBeLessThanOrEqual(Math.max(2, R.s.buffRate) + 1e-9);
    const h2 = setup([0, 2, 0], { age: 4 });
    const same = h2.h.tower('shooter', { at: [4, 3], age: 4 });
    full(h2.h);
    expect(same.bd).toBeCloseTo(h2.R.s.buffDmg * 3, 9);
  });

  test('Spotter: every 2 s the toughest enemy within 3 tiles is Exposed +30% and marked; the mark ends', () => {
    const { h, R } = setup([0, 3, 0]);
    h.tower('shooter', { at: [4, 3] });
    full(h);
    const weak = h.enemy('mite', { x: 4.5, y: 2.5, hp: 50 });
    const tough = h.enemy('brute', { x: 2.5, y: 2.5, hp: 5000 });
    const farTough = h.enemy('brute', { x: 4.5, y: 8.5, hp: 1e6 });
    h.step(1.9);
    expect(tough.exposedUntil).toBe(0);
    h.step(0.2);
    expect(tough.exposed).toBeCloseTo(num('rally.banner.3', 'exposed'), 9);
    expect(tough.eflags & EF_MARKED).toBeTruthy();
    expect(weak.exposedUntil).toBe(0);
    expect(farTough.exposedUntil).toBe(0);
    expect(h.fx.count('ability_rally.banner.3')).toBe(1);
    expect(R.meter).toBeGreaterThanOrEqual(0);
    h.ctx.waveActive = false; // no new marks: the old one expires
    h.step(num('rally.banner.3', 'duration') + 0.1);
    expect(tough.eflags & EF_MARKED).toBeFalsy();
  });

  test('Spotter: two Spotters mark two different enemies; Exposed never adds up', () => {
    const h = harness();
    h.tower('rally', { paths: [0, 3, 0], at: [3, 3], age: 1 });
    h.tower('rally', { paths: [0, 3, 0], at: [4, 3], age: 1 });
    full(h);
    const a = h.enemy('brute', { x: 3.5, y: 2.5, hp: 5000 });
    const b = h.enemy('brute', { x: 4.5, y: 2.5, hp: 4000 });
    h.step(2.05);
    expect(a.eflags & EF_MARKED).toBeTruthy();
    expect(b.eflags & EF_MARKED).toBeTruthy();
    expect(a.exposed).toBeCloseTo(0.3, 9);
    expect(b.exposed).toBeCloseTo(0.3, 9);
  });

  test('Hold the Line: a boss near doubles the boost (4 Hz) and is marked at once; nothing between bosses', () => {
    const { h, R } = setup([0, 4, 0]);
    const s = h.tower('shooter', { at: [4, 3] });
    full(h);
    h.step(1);
    expect((s.dynDmgIn ?? 1)).toBe(1);
    const boss = big(h, 6.5, 2.5, 'boss'); // range 1.8 + 2.5
    h.step(0.55);
    expect(R.ab[4]).toBe(1);
    expect((s.dynDmgIn ?? 1)).toBeCloseTo((1 + 2 * s.bd) / (1 + s.bd), 9);
    expect(boss.eflags & EF_MARKED).toBeTruthy();
    expect(boss.exposed).toBeCloseTo(0.3, 9);
    expect(h.fx.count('ability_rally.banner.4')).toBe(1);
    boss.alive = false;
    h.step(0.55);
    expect(R.ab[4]).toBe(0);
    expect((s.dynDmgIn ?? 1)).toBe(1);
  });

  test('Ascend: the champion gets an extra age power step (x2 damage) and the halo mark', () => {
    const run = (paths: [number, number, number]) => {
      const { h } = setup(paths);
      const s = h.tower('shooter', { at: [4, 3] });
      full(h);
      return s;
    };
    const four = run([0, 4, 0]);
    const five = run([0, 5, 0]);
    expect(five.ascend).toBe(num('rally.banner.5', 'power_mul'));
    expect(five.marks & TM_ASCENDED).toBeTruthy();
    expect(five.s.dmg).toBeCloseTo(four.s.dmg * 2, 9);
    expect(four.ascend).toBe(1);
  });
});

describe('rally.signal (C)', () => {
  test('Broadcast: range x2 and boost x0.6; reaches a tower 3 tiles away', () => {
    const base = setup([0, 0, 0]);
    const { h, R } = setup([0, 0, 1]);
    expect(R.s.range).toBeCloseTo(base.R.s.range * 2, 9);
    expect(R.s.buffDmg).toBeCloseTo(base.R.s.buffDmg * 0.6, 9);
    const far = h.tower('shooter', { at: [6, 3] });
    full(h);
    expect(far.bd).toBeCloseTo(R.s.buffDmg, 9);
  });

  test('Lookout: towers it boosts see 0.8 tiles farther (strongest wins), with the band mark', () => {
    const { h } = setup([0, 0, 2]);
    const s = h.tower('snare', { at: [4, 3] });
    const out = h.tower('snare', { at: [9, 9] });
    full(h);
    expect(s.rangeAdd).toBeCloseTo(num('rally.signal.2', 'range_add'), 9);
    expect(s.s.range).toBeCloseTo(1.8 + 0.8, 9);
    expect(s.marks & TM_LOOKOUT).toBeTruthy();
    expect(out.rangeAdd).toBe(0);
    expect(out.marks & TM_LOOKOUT).toBeFalsy();
    // two Lookouts: still +0.8
    h.tower('rally', { paths: [0, 0, 2], at: [4, 4], age: 1 });
    full(h);
    expect(s.rangeAdd).toBeCloseTo(0.8, 9);
  });

  test('Relay: towers of any network member get the network\'s best boost; rallies beyond 3 tiles stay out', () => {
    const h = harness();
    const relay = h.tower('rally', { paths: [0, 0, 3], at: [1, 3], age: 1 });
    const strong = h.tower('rally', { at: [4, 3], age: 1, lv: [20, 0, 0] }); // no tiers, 3 tiles away
    const loner = h.tower('rally', { at: [8, 9], age: 1, lv: [40, 0, 0] });
    const nearRelay = h.tower('shooter', { at: [0, 4] });
    const nearLoner = h.tower('shooter', { at: [7, 9] });
    full(h);
    expect(nearRelay.bd).toBeCloseTo(strong.s.buffDmg, 9);
    expect(nearLoner.bd).toBeCloseTo(loner.s.buffDmg, 9);
    expect(relay.s.buffDmg).toBeLessThan(strong.s.buffDmg);
    const h2 = harness(); // out of link range: no help
    h2.tower('rally', { paths: [0, 0, 3], at: [1, 3], age: 1 });
    const s2 = h2.tower('rally', { at: [5, 3], age: 1, lv: [20, 0, 0] });
    const t2 = h2.tower('shooter', { at: [0, 4] });
    full(h2);
    expect(t2.bd).toBeLessThan(s2.s.buffDmg);
  });

  test('Relay shares one beat: towers of a Relay member fire on a Volley Call member\'s beat', () => {
    const h = harness();
    h.tower('rally', { paths: [0, 0, 3], at: [1, 3], age: 1 });
    const drums = h.tower('rally', { paths: [1, 0, 0], at: [4, 3], age: 1 });
    const nearRelay = h.tower('shooter', { at: [0, 4] });
    const nearDrums = h.tower('shooter', { at: [5, 4] });
    full(h);
    big(h, 0.5 + 1, 2.5); big(h, 5.5, 2.5);
    const spy = spyFree(h);
    h.step(num('rally.drums.1', 'beat') / (1 + drums.s.buffRate) + 0.05);
    expect(spy.n(nearRelay)).toBe(1);
    expect(spy.n(nearDrums)).toBe(1);
    expect(h.fx.count('ability_rally.signal.3')).toBe(1);
  });

  test('Combined Arms: boosted towers borrow every other family\'s trick (never their own), Treasury in range included', () => {
    const h = harness();
    const R = h.tower('rally', { paths: [0, 0, 4], at: [3, 3], age: 1 });
    // Broadcast doubles the range to 3.6: room for a mixed cluster
    const sh = h.tower('shooter', { at: [4, 3] });
    const sn = h.tower('snare', { at: [2, 3] });
    h.tower('plague', { at: [3, 4] });
    const mk = h.tower('marksman', { at: [4, 4] });
    h.tower('bombard', { at: [2, 4] });
    const st = h.tower('storm', { at: [5, 4] });
    h.tower('treasury', { at: [1, 4] });
    const out = h.tower('snare', { at: [9, 12] });
    full(h);
    const all = BIT('shooter') | BIT('snare') | BIT('plague') | BIT('marksman') | BIT('bombard') | BIT('storm') | BIT('treasury');
    expect(sh.borrow).toBe(all & ~BIT('shooter'));
    expect(sn.borrow).toBe(all & ~BIT('snare'));
    expect(st.borrow).toBe(all & ~BIT('storm'));
    expect(out.borrow).toBe(0);
    expect(R.borrow).toBe(0);

    // the hit effects (the core calls these from hurt())
    const e = h.enemy('brute', { x: 4.5, y: 2.5, hp: 1e6, armor: 3 });
    h.ctx.beginShot(sh);
    borrowHit(sh, e, 10, 0, h.ctx);
    expect(e.slow).toBeCloseTo(num('rally.signal.4', 'slow'), 9);
    expect(e.poison).toBeCloseTo(num('rally.signal.4', 'poison_share') * 10, 9);
    expect(e.cracked).toBeCloseTo(num('rally.signal.4', 'cracked'), 9);
    expect(e.chargedUntil).toBeGreaterThan(h.ctx.time);
    // secondary damage never borrows
    const f = h.enemy('brute', { x: 3.5, y: 2.5, hp: 1e6 });
    borrowHit(sh, f, 10, 8 /* F_NOHOOK */, h.ctx);
    expect(f.slowUntil).toBe(0);
    // the snare does not slow with its own borrowed trick
    const g = h.enemy('mite', { x: 2.5, y: 2.5, hp: 1e6 });
    borrowHit(sn, g, 10, 0, h.ctx);
    expect(g.slowUntil).toBe(0);
    expect(g.poison).toBeGreaterThan(0);
    // marksman trick: about 25% of hits ignore armour
    let pierced = 0;
    const hm = { dmg: 10, critAdd: 0, flags: 0 };
    for (let i = 0; i < 2000; i++) { hm.flags = 0; borrowPreHit(sn, e, hm, h.ctx); if (hm.flags & 2) pierced++; }
    expect(pierced / 2000).toBeGreaterThan(0.2);
    expect(pierced / 2000).toBeLessThan(0.3);
    hm.flags = 0;
    for (let i = 0; i < 50; i++) borrowPreHit(mk, e, hm, h.ctx);
    expect(hm.flags & 2).toBe(0);
    // treasury trick: the killing hit gilds
    const k = h.enemy('mite', { x: 3.5, y: 2.5, hp: 1 });
    k.hp = -1;
    borrowHit(sn, k, 1, 0, h.ctx);
    expect(k.gilded).toBeCloseTo(num('rally.signal.4', 'gilded'), 9);
    // shooter trick: every 4th shot of another tower hits one extra target
    const h2 = harness();
    h2.tower('rally', { paths: [0, 0, 4], at: [3, 3], age: 1 });
    h2.tower('shooter', { at: [2, 3] });
    const m2 = h2.tower('marksman', { at: [4, 3] });
    full(h2);
    const a = h2.enemy('mite', { x: 4.5, y: 2.5, hp: 1e6 });
    const b = h2.enemy('mite', { x: 3.5, y: 2.5, hp: 1e6 });
    for (let i = 0; i < 8; i++) { h2.ctx.beginShot(m2); borrowHit(m2, a, 5, 0, h2.ctx); borrowHit(m2, a, 5, 0, h2.ctx); }
    expect(1e6 - b.hp).toBeCloseTo(2 * m2.s.dmg, 6); // 2 of 8 shots, counted once per shot
  });

  test('Call to Arms: every tower on the board gets half its boost; towers in range the full boost', () => {
    const { h, R } = setup([0, 0, 5]);
    const near = h.tower('shooter', { at: [4, 3] });
    const far = h.tower('shooter', { at: [9, 13] });
    const other = h.tower('rally', { at: [8, 12], age: 1 }); // a weaker plain Rally next to `far`
    full(h);
    expect(near.bd).toBeCloseTo(R.s.buffDmg, 9);
    expect(far.bd).toBeCloseTo(Math.max(0.5 * R.s.buffDmg, other.s.buffDmg), 9);
    expect(h.fx.count('ability_rally.signal.5')).toBeGreaterThan(0);
  });
});

describe('builds and limits', () => {
  const pureRun = (paths: [number, number, number]) => {
    const { h, R } = setup(paths, { age: 5 });
    const towers = [h.tower('shooter', { at: [4, 3], age: 2 }), h.tower('bombard', { at: [2, 4], age: 5 }), h.tower('marksman', { at: [3, 4], age: 3 })];
    full(h);
    for (let i = 0; i < 20; i++) big(h, 1.5 + i * 0.35, 2.5, i === 10 ? 'boss' : 'mite', 1e6);
    const spy = spyFree(h);
    for (let i = 0; i < 60; i++) { for (const t of towers) h.fire(t); h.step(0.25); } // the towers fire on their own too
    return { h, R, towers, spy };
  };

  test('pure Drums (5-0-0): beats, rings, Crescendo, Grand Volley together', () => {
    const { R, towers, spy } = pureRun([5, 0, 0]);
    expect(spy.total()).toBeGreaterThan(10);
    expect(R.dealt).toBeGreaterThan(0);
    expect(R.ab[5]).toBeGreaterThan(0.5);
    expect((towers[0].dynDmgIn ?? 1)).toBeGreaterThan(1);
    expect(spy.max()).toBeLessThanOrEqual(20);
  });

  test('pure Banner (0-5-0): one champion, ascended, boss marked and Hold the Line on', () => {
    const { h, R, towers } = pureRun([0, 5, 0]);
    const champs = towers.filter((t) => t.marks & TM_CHAMPION);
    expect(champs.length).toBe(1);
    expect(champs[0].ascend).toBe(2);
    expect(towers.filter((t) => t.bd > 0).length).toBe(1);
    expect(R.ab[4]).toBe(1);
    expect(h.enemies.some((e) => e.boss && e.eflags & EF_MARKED)).toBe(true);
  });

  test('pure Signal (0-0-5): wide, extended range, tricks, board-wide share', () => {
    const { h, towers } = pureRun([0, 0, 5]);
    for (const t of towers) { expect(t.bd).toBeGreaterThan(0); expect(t.rangeAdd).toBeGreaterThan(0); expect(t.borrow).not.toBe(0); }
    const far = h.tower('shooter', { at: [9, 13] });
    full(h);
    expect(far.bd).toBeGreaterThan(0);
  });

  test('mixed: Drums 3 + Banner 2 (a mentored champion that fires on every beat)', () => {
    const { h, R } = setup([3, 2, 0], { age: 4 });
    const old = h.tower('shooter', { at: [4, 3], age: 1 });
    old.dealt = 1000;
    const other = h.tower('shooter', { at: [2, 3], age: 1 });
    full(h);
    big(h, 4.5, 2.5); big(h, 2.5, 2.5);
    const spy = spyFree(h);
    h.step(num('rally.drums.1', 'beat') / (1 + R.s.buffRate) + 0.05);
    expect(spy.n(old)).toBe(1);
    expect(spy.n(other)).toBe(0); // the beat follows the boost: only the champion is boosted
    expect(old.bd).toBeCloseTo(R.s.buffDmg * 3 * (1 + 0.5 * 3), 9);
    expect(R.dealt).toBeGreaterThan(0); // Shock Ring with the champion's average
  });

  test('mixed: Drums 2 + Signal 3 (The Conductor: linked Rallies, one beat, every member rings)', () => {
    const h = harness();
    const a = h.tower('rally', { paths: [2, 0, 3], at: [1, 3], age: 1 });
    const b = h.tower('rally', { paths: [2, 0, 0], at: [4, 4], age: 1 });
    const c = h.tower('rally', { paths: [0, 0, 0], at: [7, 3], age: 1 }); // 3.2 from b, 6 from a: not linked
    h.tower('shooter', { at: [0, 4] });
    h.tower('shooter', { at: [5, 4] });
    full(h);
    big(h, 1.5, 2.5); big(h, 5.5, 5.5); big(h, 4.5, 5.5);
    h.step(num('rally.drums.1', 'beat') / (1 + a.s.buffRate * 0.6) + 0.1);
    expect(h.fx.count('ability_rally.drums.2')).toBe(2); // both members rang on one beat
    expect(a.dealt + b.dealt).toBeGreaterThan(0);
    expect(c.meter).toBe(-1);
  });

  test('mixed: Banner 1 + Signal 4 (the champion of a Combined Arms Rally borrows nothing from itself)', () => {
    const h = harness();
    h.tower('rally', { paths: [0, 1, 4], at: [3, 3], age: 1 });
    const s = h.tower('storm', { at: [4, 3] });
    s.dealt = 10;
    h.tower('treasury', { at: [2, 3] });
    full(h);
    expect(s.marks & TM_CHAMPION).toBeTruthy();
    expect(s.borrow).toBe(BIT('treasury'));
  });

  test('a changed pick leaves no stale champion; selling drops dynamic boosts', () => {
    const { h, R } = setup([0, 4, 0]);
    const s = h.tower('shooter', { at: [4, 3] });
    full(h);
    big(h, 6.5, 2.5, 'boss');
    h.step(0.6);
    expect((s.dynDmgIn ?? 1)).toBeGreaterThan(1);
    // free change of the last pick: Hold the Line -> Broadcast (the tier's slots stay stale)
    R.paths = [0, 3, 1];
    full(h);
    h.step(0.6);
    expect((s.dynDmgIn ?? 1)).toBe(1);
    expect(s.marks & TM_CHAMPION).toBeTruthy();
    R.paths = [0, 0, 1];
    full(h);
    expect(s.marks & TM_CHAMPION).toBeFalsy();
    expect(R.link).toBe(-1);
    expect(s.bd).toBeCloseTo(R.s.buffDmg, 9);
    // sold
    const h2 = setup([0, 4, 0]);
    const s2 = h2.h.tower('shooter', { at: [4, 3] });
    full(h2.h);
    big(h2.h, 6.5, 2.5, 'boss');
    h2.h.step(0.6);
    for (const f of h2.R.hk.sold ?? []) f(h2.R, h2.h.ctx);
    h2.h.towers.splice(h2.h.towers.indexOf(h2.R), 1);
    expect((s2.dynDmgIn ?? 1)).toBe(1);
  });

  test('wave clear re-checks the default champion; a chosen one stays', () => {
    const { h, R } = setup([0, 1, 0]);
    const a = h.tower('shooter', { at: [4, 3] });
    const b = h.tower('shooter', { at: [2, 4] });
    a.dealt = 10; full(h);
    expect(R.link).toBe(a.id);
    b.dealt = 100;
    for (const f of R.hk.waveClear ?? []) f(R, 1, h.ctx);
    full(h);
    expect(R.link).toBe(b.id);
    makeChampion(R, a.id, h.ctx);
    b.dealt = 1e9;
    for (const f of R.hk.waveClear ?? []) f(R, 2, h.ctx);
    full(h);
    expect(R.link).toBe(a.id);
  });

  test('card variables', () => {
    const { h, R } = setup([0, 0, 4]);
    h.tower('shooter', { at: [4, 3] });
    h.tower('snare', { at: [2, 3] });
    h.tower('treasury', { at: [3, 4] });
    full(h);
    const vars: Record<string, number> = {};
    for (const f of R.hk.cardVars ?? []) f(R, vars, h.ctx);
    expect(vars.n_in_range).toBe(2);
    expect(vars.families_in_range).toBe(3);
    expect(vars.n_towers).toBe(2);
    expect(vars.avg_hit).toBeGreaterThan(0);
  });

  test('only the first tier of each path carries hooks, and only one set runs per tower', () => {
    const m = FAMILY_MODULES.rally;
    for (let p = 0; p < 3; p++) {
      expect(Object.keys(m.paths[p][0].hooks).length).toBeGreaterThan(0);
      for (let k = 1; k < 5; k++) expect(Object.keys(m.paths[p][k].hooks).length).toBe(0);
    }
    // 2-2-1: three boost wrappers, but the boost is computed once (Champion x3 not applied three times)
    const { h, R } = setup([2, 2, 1]);
    const s = h.tower('shooter', { at: [4, 3], age: 1 });
    full(h);
    expect(R.hk.boost?.length).toBe(3);
    expect(s.bd).toBeCloseTo(R.s.buffDmg * 3, 9);
  });
});

// ================================================================================================
// The real Game: real picks (build pick + one per age step), real waves, the core's own boost pass,
// step hooks, free shots and hurt(). Assertions are about behaviour, not balance numbers.
// ================================================================================================
type G = InstanceType<typeof Game>;
type Plan = (0 | 1 | 2)[];
interface RealRig { g: G; ctx: AbilityCtx; rec: ReturnType<typeof recorder> }

function realGame(): RealRig {
  const rec = recorder();
  const g = rich({ fx: rec.fx, sfx: rec.sfx }, 1e15);
  (g as unknown as { lives: number }).lives = 1e9;
  return { g, ctx: (g as unknown as { ctx: AbilityCtx }).ctx, rec };
}
/** A Rally built at (c, r), its build pick and four age-step picks following `plan`, Future at the end. */
function realRally(g: G, c: number, r: number, plan: Plan): SimTower {
  const R = g.build('rally', c, r)!;
  expect(R).toBeTruthy();
  expect(g.pick(R, plan[0])).toBe(true);
  advanceTo(g, R, 5, (_t, i) => plan[i + 1]);
  expect(R.paths[0] + R.paths[1] + R.paths[2]).toBe(5);
  return R as SimTower;
}
/** A tower of `type` at (c, r), advanced to `age` (picks on path p). */
function realTower(g: G, type: TowerId, c: number, r: number, age = 5, p: 0 | 1 | 2 = 0): SimTower {
  const t = g.build(type, c, r)!;
  expect(t).toBeTruthy();
  while (t.pendingPicks > 0) g.pick(t, p);
  if (age > t.age) advanceTo(g, t, age, () => p);
  return t as SimTower;
}
/** Starts real waves at `wave` and keeps a few on the board. */
function waves(g: G, wave: number): void {
  (g as unknown as { wave: number }).wave = wave - 1;
  g.start();
}
function play(g: G, seconds: number, keep = 25, each?: () => void): void {
  for (let i = 0, n = Math.round(seconds * 60); i < n; i++) {
    if (g.canCall && g.enemies.length < keep) g.callWave();
    g.step(1 / 60);
    each?.();
  }
}
/** Counts ctx.freeShot calls (per tower id, and the most in one step) in the real game. */
function realSpy(rig: RealRig) {
  const counts = new Map<number, number>();
  const ctx = rig.ctx as { freeShot: (t: SimTower) => boolean };
  const orig = ctx.freeShot;
  let perStep = 0, maxPerStep = 0, lastT = -1;
  ctx.freeShot = (t: SimTower) => {
    if (rig.g.time !== lastT) { lastT = rig.g.time; perStep = 0; }
    perStep++; if (perStep > maxPerStep) maxPerStep = perStep;
    counts.set(t.id, (counts.get(t.id) ?? 0) + 1);
    return orig(t);
  };
  return { n: (t: SimTower) => counts.get(t.id) ?? 0, max: () => maxPerStep, total: () => [...counts.values()].reduce((a, b) => a + b, 0) };
}
// Layout: the Rally at (3,4) sits between the lane rows 2 and 5; neighbours (2,3) (4,3) (2,4) (4,4) (3,3).

describe('real game: pure paths with real picks', () => {
  test('Drums 5: beats fire free shots for its towers, Shock Ring hurts, Crescendo ramps, Grand Volley comes', () => {
    const rig = realGame();
    const { g, rec } = rig;
    const sh = realTower(g, 'shooter', 2, 3);
    const mk = realTower(g, 'marksman', 4, 3);
    const R = realRally(g, 3, 4, [0, 0, 0, 0, 0]);
    expect(R.paths).toEqual([5, 0, 0]);
    expect(sh.bd).toBeGreaterThan(0);
    const spy = realSpy(rig);
    waves(g, 35);
    const tough = dummy(g, 'brute', 3.5, 5.5, 0, 35) as SimEnemy; // stays by the Rally for the ring
    tough.hp = tough.maxHp = 1e15;
    play(g, 40);
    expect(rec.calls['ability_rally.drums.1'] ?? 0).toBeGreaterThan(5);
    expect(rec.calls['ability_rally.drums.2'] ?? 0).toBeGreaterThan(5);
    expect(rec.calls['ability_rally.drums.5'] ?? 0).toBeGreaterThan(0);
    expect(spy.n(sh)).toBeGreaterThan(10);
    expect(spy.n(mk)).toBeGreaterThan(10);
    expect(spy.max()).toBeLessThanOrEqual(20);
    expect(R.dealt).toBeGreaterThan(0);
    expect(R.ab[5]).toBeGreaterThan(0); // Crescendo ramp
    expect(R.pipsMax).toBe(4);
    expect(R.meter).toBeGreaterThanOrEqual(0);
  });

  test('Banner 5: one ascended champion, the rest of its range unboosted; Hold the Line and the boss mark', () => {
    const rig = realGame();
    const { g } = rig;
    const a = realTower(g, 'marksman', 4, 3);
    const b = realTower(g, 'shooter', 2, 3);
    a.dealt = 1e6; // make the default champion certain
    const R = realRally(g, 3, 4, [1, 1, 1, 1, 1]);
    expect(R.link).toBe(a.id);
    expect(a.marks & TM_CHAMPION).toBeTruthy();
    expect(a.marks & TM_ASCENDED).toBeTruthy();
    expect(a.ascend).toBe(2);
    expect(b.bd).toBe(0);
    expect(a.bd).toBeGreaterThan(0);
    expect(g.boostInfo(a).rallyId).toBe(R.id);
    waves(g, 35);
    const boss = dummy(g, 'boss', 6.5, 2.5, 0, 35) as SimEnemy;
    boss.hp = boss.maxHp = 1e15;
    play(g, 3);
    expect(R.ab[4]).toBe(1); // Hold the Line on
    expect((a.dynDmgIn ?? 1)).toBeGreaterThan(1.5);
    expect(boss.eflags & EF_MARKED).toBeTruthy();
    expect(boss.marks & SM_MARKED).toBeTruthy(); // the core draws the reticle
    expect(boss.exposed).toBeCloseTo(num('rally.banner.3', 'exposed'), 9);
    boss.alive = false; boss.hp = 0;
    play(g, 1);
    expect(R.ab[4]).toBe(0);
    expect((a.dynDmgIn ?? 1)).toBe(1);
  });

  test('Signal 5: doubled range, Lookout band, borrowed tricks, half the boost to towers anywhere', () => {
    const rig = realGame();
    const { g } = rig;
    const near = realTower(g, 'snare', 4, 3);
    const sh = realTower(g, 'shooter', 2, 3);
    const far = realTower(g, 'shooter', 9, 13);
    const plain = g.build('rally', 0, 0)!; // a plain Rally to compare the base range with
    const R = realRally(g, 3, 4, [2, 2, 2, 2, 2]);
    expect(R.s.range).toBeCloseTo(plain.s.range * 2, 6);
    expect(near.rangeAdd).toBeCloseTo(num('rally.signal.2', 'range_add'), 9);
    expect(near.marks & TM_LOOKOUT).toBeTruthy();
    expect(near.borrow & BIT('shooter')).toBeTruthy();
    expect(sh.borrow & BIT('snare')).toBeTruthy();
    expect(sh.borrow & BIT('shooter')).toBe(0);
    expect(far.bd).toBeCloseTo(num('rally.signal.5', 'board_share') * R.s.buffDmg, 9);
    expect(sh.bd).toBeCloseTo(R.s.buffDmg, 9);
  });

  test('Signal 4 in play: a boosted Shooter hits with the borrowed Snare, Bombard and Plague tricks', () => {
    const rig = realGame();
    const { g } = rig;
    const sh = realTower(g, 'shooter', 4, 3, 1);
    realTower(g, 'snare', 0, 3, 0);   // in the Rally's doubled range, far from the target
    realTower(g, 'bombard', 0, 4, 0);
    realTower(g, 'plague', 2, 4, 2);
    realRally(g, 3, 4, [2, 2, 2, 2, 2]);
    expect(sh.borrow & (BIT('snare') | BIT('bombard') | BIT('plague'))).toBe(BIT('snare') | BIT('bombard') | BIT('plague'));
    waves(g, 2);
    const e = dummy(g, 'brute', 5.5, 2.5, 0, 2) as SimEnemy;
    e.hp = e.maxHp = 1e12;
    play(g, 1, 0);
    expect(e.lastSrc).toBe(sh);
    expect(e.slowUntil).toBeGreaterThan(g.time);
    expect(e.cracked).toBeCloseTo(num('rally.signal.4', 'cracked'), 9);
    expect(e.poisonUntil).toBeGreaterThan(g.time);
  });
});

describe('real game: dream builds, a mixed build, limits, cards', () => {
  test('The Conductor (Drums 2 + Signal 3): linked Rallies share one beat and each rings', () => {
    const rig = realGame();
    const { g, rec } = rig;
    const t1 = realTower(g, 'shooter', 0, 3);
    const t2 = realTower(g, 'shooter', 5, 4);
    const plan: Plan = [0, 2, 0, 2, 2];
    realRally(g, 1, 4, plan);
    realRally(g, 4, 4, plan);
    const spy = realSpy(rig);
    waves(g, 35);
    play(g, 20);
    const beats = rec.calls['ability_rally.drums.1'] ?? 0;
    const rings = rec.calls['ability_rally.drums.2'] ?? 0;
    expect(beats).toBeGreaterThan(4);
    expect(beats % 2).toBe(0); // every beat shows at both members
    expect(rings).toBe(beats);
    expect(rec.calls['ability_rally.signal.3'] ?? 0).toBe(beats / 2);
    expect(Math.abs(spy.n(t1) - spy.n(t2))).toBeLessThanOrEqual(1); // one shared beat for both clusters
  });

  test('The Kingmaker (Banner 5): a Stone Age champion beside a Future Rally, Mentor x3.5 and Ascend', () => {
    const rig = realGame();
    const { g } = rig;
    const old = realTower(g, 'shooter', 4, 3, 0); // stays in the Stone Age
    const R = realRally(g, 3, 4, [1, 1, 1, 1, 1]);
    expect(R.link).toBe(old.id);
    const per = num('rally.banner.2', 'per_age_gap');
    expect(old.bd).toBeCloseTo(R.s.buffDmg * num('rally.banner.1', 'boost_mul') * (1 + per * 5), 6);
    expect(old.br).toBeLessThanOrEqual(Math.max(2, R.s.buffRate) + 1e-9);
    expect(old.ascend).toBe(2);
  });

  test('Command Post (Signal 3 + Banner 2): the network carries the mentored champion boost, only to the champion', () => {
    // Banner 2 includes Champion, so what the network spreads is "everything to one tower": a tower near a
    // plain member is not lifted by the Command Post (see the report: the dream build reads wider than it is).
    const rig = realGame();
    const { g } = rig;
    const champ = realTower(g, 'marksman', 5, 4, 1);
    champ.dealt = 1e6;
    const old = realTower(g, 'shooter', 0, 3, 1); // near the plain member only
    const cp = realRally(g, 4, 4, [2, 1, 2, 1, 2]); // Broadcast, Champion, Lookout, Mentor, Relay
    expect(cp.paths).toEqual([0, 2, 3]);
    const member = g.build('rally', 1, 4)!; // a plain Rally within 3 tiles: linked through the Relay
    expect(cp.link).toBe(champ.id);
    const per = num('rally.banner.2', 'per_age_gap');
    expect(champ.bd).toBeCloseTo(cp.s.buffDmg * num('rally.banner.1', 'boost_mul') * (1 + per * 4), 6);
    expect(champ.rangeAdd).toBeCloseTo(num('rally.signal.2', 'range_add'), 9);
    expect(old.bd).toBeCloseTo(member.s.buffDmg, 9);
    expect(old.rangeAdd).toBe(0);
  });

  test('mixed Drums 3 + Banner 2: the mentored champion fires on every beat, the other tower does not', () => {
    const rig = realGame();
    const { g } = rig;
    const champ = realTower(g, 'marksman', 4, 3, 1);
    champ.dealt = 1e6;
    const other = realTower(g, 'shooter', 2, 3, 1);
    realRally(g, 3, 4, [0, 1, 0, 1, 0]);
    const spy = realSpy(rig);
    waves(g, 35);
    play(g, 15);
    expect(spy.n(champ)).toBeGreaterThan(2);
    expect(spy.n(other)).toBe(0);
    expect(other.bd).toBe(0);
  });

  test('limits in a real crowd: 48 hits per ring, push budgets, Exposed cap, nothing moves at the live cap', () => {
    const rig = realGame();
    const { g, ctx } = rig;
    realTower(g, 'shooter', 2, 3);
    realTower(g, 'marksman', 4, 3);
    const R = realRally(g, 3, 4, [0, 0, 0, 0, 0]);
    // count the ring's hits per step through the real hurt()
    const c = ctx as { hurt: AbilityCtx['hurt'] };
    const hurt = c.hurt;
    let ringHits = 0, worst = 0, lastT = -1;
    c.hurt = (e, dmg, src, flags) => {
      if (src === R) { if (g.time !== lastT) { lastT = g.time; ringHits = 0; } if (++ringHits > worst) worst = ringHits; }
      return hurt(e, dmg, src, flags);
    };
    waves(g, 35);
    const crowd: SimEnemy[] = [];
    for (let i = 0; i < 120; i++) { const e = dummy(g, i % 9 === 0 ? 'brute' : 'mite', 1.6 + (i % 40) * 0.17, i < 60 ? 2.5 : 5.5, 0, 35) as SimEnemy; e.hp = e.maxHp = 1e12; crowd.push(e); }
    play(g, 30, 0);
    expect(worst).toBe(48);
    for (const e of crowd) {
      expect(e.pushed).toBeLessThanOrEqual(pushBudget(e) + 1e-9);
      expect(e.exposed).toBeLessThanOrEqual(0.5);
    }
    expect(crowd.some((e) => e.pushed > 0)).toBe(true);
    // the live cap: fill the board, then nothing is shoved by Rout
    const rig2 = realGame();
    const g2 = rig2.g;
    realTower(g2, 'shooter', 2, 3);
    realRally(g2, 3, 4, [0, 0, 0, 0, 0]);
    waves(g2, 35);
    const fill: SimEnemy[] = [];
    for (let i = 0; i < 460; i++) { const e = dummy(g2, 'mite', 1.6 + (i % 40) * 0.17, i % 2 ? 2.5 : 5.5, 0, 35) as SimEnemy; e.hp = e.maxHp = 1e12; fill.push(e); }
    play(g2, 1, 0);
    expect(rig2.ctx.full).toBe(true);
    const d0 = fill.map((e) => e.pushed);
    play(g2, 10, 0);
    expect(fill.every((e, i) => e.pushed === d0[i])).toBe(true);
  });

  test('panel actions through GameApi: Make champion and the live Crescendo multiplier', () => {
    const rig = realGame();
    const { g } = rig;
    const a = realTower(g, 'shooter', 4, 3);
    const b = realTower(g, 'marksman', 2, 3);
    a.dealt = 1e6;
    const R = realRally(g, 3, 4, [1, 0, 0, 0, 0]); // Champion + Drums 4 (Crescendo)
    expect(R.link).toBe(a.id);
    expect(g.makeChampion!(R, b.id)).toBe(true);
    g.step(1 / 60); // the core recomputes at the end of the step
    expect(R.link).toBe(b.id);
    expect(b.bd).toBeGreaterThan(0);
    expect(a.bd).toBe(0);
    expect(g.makeChampion!(R, R.id)).toBe(false);
    expect(g.familyView!(R).liveMul).toBe(1);
    waves(g, 35);
    const e = dummy(g, 'brute', 2.5, 2.5, 0, 35) as SimEnemy;
    e.hp = e.maxHp = 1e15;
    play(g, 6, 0);
    expect(g.familyView!(R).liveMul).toBeGreaterThan(1.3);
  });

  test('pick sheet: every Rally card line renders with real numbers and says what the tier does', () => {
    const rig = realGame();
    const { g } = rig;
    realTower(g, 'shooter', 2, 3);
    realTower(g, 'snare', 4, 3);
    const R = g.build('rally', 3, 4)!;
    const cards = g.pickOffer(R, false);
    expect(cards.map((c) => c.tierId)).toEqual(['rally.drums.1', 'rally.banner.1', 'rally.signal.1']);
    for (const c of cards) expect(c.numbers).not.toContain('?');
    // Volley Call: "+1 free shot per X s" with X = the real beat
    const beat = num('rally.drums.1', 'beat') / (1 + R.s.buffRate);
    expect(cards[0].numbers).toContain(String(Math.round(beat * 100) / 100));
    // Broadcast: "Range r -> 2r"
    expect(cards[2].numbers).toContain(String(Math.round(R.s.range * 100) / 100));
    expect(cards[2].after.range).toBeCloseTo(R.s.range * 2, 6);
    g.pick(R, 2);
    // the next sheet (on the advance): Lookout, Relay need no extra variables; Relay counts the network
    const next = g.pickOffer(R, true);
    for (const c of next) expect(c.numbers).not.toContain('?');
    const r2 = realRally(g, 0, 4, [2, 2, 0, 0, 0]);
    expect(r2.paths).toEqual([3, 0, 2]);
    const third = g.pickOffer(r2, true);
    for (const c of third) expect(c.numbers).not.toContain('?');
  });
});

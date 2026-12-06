// Treasury abilities (src/abilities/treasury.ts) through the harness. The harness has no economy, so mk() adds the
// two pieces of the core's AbilityCtx this family uses (ctx.toll, reset before the aura hooks at every recompute,
// and ctx.payout, which chains the payout hooks and pays what comes out), and the helpers below stand in for
// treasuryStep (timer), kill() (core kill gold = killGoldMul(e, toll of its tile)) and runDone()/callWave().
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { COLS, ROWS } from '../src/config';
import { num } from '../src/abilities/define';
import * as St from '../src/abilities/statuses';
import type { SimEnemy, SimTower } from '../src/abilities/api';
import {
  AB_BANK, AB_LAST_DMG, AB_LAST_KIND, AB_LAST_MUL, AB_WONDERS, AB_WONDER_COST, PK_BANKED, PK_GOLD, PK_VOLLEY, PK_XP,
  PK_WONDER, payoutSplit, payoutTimerStopped, treasuryView,
} from '../src/abilities/treasury';

type P = [number, number, number];

function mk(seed = 7): Harness {
  const h = harness(seed);
  const toll = new Float32Array(COLS * ROWS).fill(1);
  const c = h.ctx as unknown as { toll: Float32Array; payout: (t: SimTower, amount: number) => number };
  c.toll = toll;
  c.payout = (t, amount) => pay(h, t, amount);
  const rec = h.recompute;
  h.recompute = () => { toll.fill(1); rec(); };
  h.recompute();
  return h;
}
/** The core's payout(): each hook gets what the previous one returned; the result is paid. */
function pay(h: Harness, t: SimTower, amount: number): number {
  let g = amount;
  if (t.hk.payout) for (const f of t.hk.payout) g = f(t, g, h.ctx);
  if (g > 0) h.gold += g;
  return g > 0 ? g : 0;
}
/** The core's treasuryStep timer firing once (it skips towers whose rate is 0: Harvest). */
function timer(h: Harness, t: SimTower): number { return t.s.rate > 0 ? pay(h, t, t.s.income) : 0; }
function tollOf(h: Harness, e: SimEnemy): number {
  const m = h.ctx.toll;
  return e.x >= 0 && e.y >= 0 && e.x < COLS && e.y < ROWS ? m[(e.y | 0) * COLS + (e.x | 0)] : 1;
}
/** The Treasury multiplier the core's kill() pays for e right now. */
function killMul(h: Harness, e: SimEnemy): number { return St.killGoldMul(e, tollOf(h, e), h.ctx.time); }
/** Kills e with src's credit as the core would; returns the Treasury multiplier of everything paid for it (core
 *  kill gold + Bounty Hunters / Lucky Strike top-ups), in units of its base kill gold. */
function killFor(h: Harness, e: SimEnemy, src: SimTower): number {
  const core = killMul(h, e);
  const g0 = h.gold;
  h.hit(src, e, 1e15);
  h.flushDeaths();
  return core + (h.gold - g0) / e.gold;
}
function clear(h: Harness, t: SimTower, wave: number): void { if (t.hk.waveClear) for (const f of t.hk.waveClear) f(t, wave, h.ctx); }
function call(h: Harness, t: SimTower, wave: number): void { if (t.hk.waveCall) for (const f of t.hk.waveCall) f(t, wave, h.ctx); }

/** A buildable tile whose nearest lane point is within `max` tiles (and further than `min`). */
function tileAt(h: Harness, min: number, max: number): [number, number] {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (h.ctx.path.blocked[r * COLS + c]) continue;
    h.ctx.nearestLane(c + 0.5, r + 0.5);
    if (h.ctx.near.dist <= max && h.ctx.near.dist > min) return [c, r];
  }
  throw new Error('no tile');
}
/** A tower at a tile by the lane, and the lane distance nearest to it. */
function byLane(h: Harness, paths: P): { t: SimTower; d: number } {
  const at = tileAt(h, 0, 1.01);
  const t = h.tower('treasury', { paths, at });
  return { t, d: h.ctx.nearestLane(t.x, t.y) };
}
/** A mite on the lane more than 2.5 tiles from t. */
function farFrom(h: Harness, t: SimTower): SimEnemy {
  for (let d = 0.5; d < h.ctx.path.len; d += 0.5) {
    const p = h.ctx.path.at(d, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    if (Math.hypot(p.x - t.x, p.y - t.y) > 2.5) return h.enemy('mite', { d });
  }
  throw new Error('no far lane point');
}
/** The harness ctx with its economy numbers writable (the core derives them from the wave). */
function econ(h: Harness): { hpPerGold: number; xpPerGold: number; waveGold: number } {
  return h.ctx as unknown as { hpPerGold: number; xpPerGold: number; waveGold: number };
}
function brute(h: Harness, d: number, hp = 1000): SimEnemy { return h.enemy('brute', { d, hp, armor: 0 }); }

describe('Toll path', () => {
  test('Toll Booth: kills within 2 tiles pay x2, outside x1, two booths do not stack', () => {
    const h = mk();
    const { t, d } = byLane(h, [1, 0, 0]);
    const e = h.enemy('mite', { d });
    expect(killMul(h, e)).toBe(num('treasury.toll.1', 'gold_mul'));
    const far = farFrom(h, t);
    expect(killMul(h, far)).toBe(1);
    h.tower('treasury', { paths: [1, 0, 0], at: [t.c, t.r] });
    expect(killMul(h, e)).toBe(2);
    // no tiers: nothing
    const h2 = mk();
    const b = byLane(h2, [0, 0, 0]);
    expect(killMul(h2, h2.enemy('mite', { d: b.d }))).toBe(1);
  });

  test('Toll Booth x Gilded caps at x4', () => {
    const h = mk();
    const { d } = byLane(h, [1, 0, 0]);
    const e = h.enemy('mite', { d });
    St.gild(e, 1, 5, h.ctx);
    expect(killMul(h, e)).toBe(4);
    St.gild(e, 3, 5, h.ctx); // even an absurd gild from elsewhere stays at the cap
    expect(killMul(h, e)).toBe(St.GILD_CAP);
  });

  test('Gold Dust: each payout lays one patch on the nearest lane (gold still paid); it slows and gilds; it ends', () => {
    const h = mk();
    const { t, d } = byLane(h, [2, 0, 0]);
    expect(timer(h, t)).toBeCloseTo(t.s.income); // gold still paid
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(1);
    timer(h, t); timer(h, t);
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(1); // one per Treasury
    const e = h.enemy('mite', { d });
    h.step(0.3);
    expect(e.slow).toBeCloseTo(num('treasury.toll.2', 'slow'));
    expect(e.gilded).toBeCloseTo(num('treasury.toll.2', 'gilded'));
    expect(killMul(h, e)).toBe(3); // (1 + 0.5) x 2 toll
    // after the patch ends nothing new is applied
    h.step(num('treasury.toll.2', 'duration') + 0.1);
    const late = h.enemy('mite', { d });
    h.step(0.5);
    expect(late.gilded).toBe(0);
    expect(late.slow).toBe(0);
  });

  test('Gold Dust: no patch when the lane is more than 3 tiles away; at the live cap it gilds but does not slow', () => {
    const h = mk();
    const t = h.tower('treasury', { paths: [2, 0, 0], at: tileAt(h, 3, 99) });
    timer(h, t);
    expect(h.zones.length).toBe(0);
    const h2 = mk();
    const b = byLane(h2, [2, 0, 0]);
    timer(h2, b.t);
    h2.ctx.full = true;
    const e = h2.enemy('mite', { d: b.d });
    h2.step(0.3);
    expect(e.slow).toBe(0);
    expect(e.gilded).toBeGreaterThan(0);
  });

  test('Shakedown: big enemies pay 10% per 10% health lost near it, up to +100%; small ones and losses elsewhere do not', () => {
    const h = mk();
    const { t, d } = byLane(h, [3, 0, 0]);
    const e = brute(h, d, 1000);
    const m = h.enemy('mite', { d, hp: 1000 });
    h.step(0.3); // first sight
    e.hp -= 350; m.hp -= 900;
    h.step(0.3);
    expect(e.shakePaid).toBeCloseTo(0.3);
    expect(h.gold).toBeCloseTo(0.3 * e.gold);
    expect(m.shakePaid).toBe(0);
    for (let i = 0; i < 10; i++) { e.hp -= 100; h.step(0.3); }
    expect(e.shakePaid).toBeCloseTo(num('treasury.toll.3', 'max_extra'));
    expect(h.gold).toBeCloseTo(e.gold * num('treasury.toll.3', 'max_extra'));
    // loss taken away from it is not paid when it walks in
    const o = brute(h, d + 15, 1000);
    expect(Math.hypot(o.x - t.x, o.y - t.y)).toBeGreaterThan(2.5);
    h.step(0.3);
    o.hp -= 600;
    h.step(0.3);
    const p = h.ctx.path.at(d, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    o.x = p.x; o.y = p.y; o.d = d;
    h.step(0.6);
    expect(o.shakePaid).toBe(0);
  });

  test('Shakedown: two overlapping Treasuries pay once; it only pays what fits under the x4 cap with its kill gold', () => {
    const h = mk();
    const { t, d } = byLane(h, [4, 0, 0]);
    h.tower('treasury', { paths: [3, 0, 0], at: [t.c, t.r] });
    const e = brute(h, d, 1000);
    h.step(0.3);
    e.hp -= 500;
    h.step(0.3);
    expect(e.shakePaid).toBeCloseTo(0.5);
    expect(h.gold).toBeCloseTo(0.5 * e.gold);
    for (let i = 0; i < 12; i++) { e.hp -= 50; h.step(0.3); }
    expect(e.shakePaid).toBeLessThanOrEqual(1 + 1e-9);
    expect(killMul(h, e) + e.shakePaid).toBeLessThanOrEqual(St.GILD_CAP + 1e-9);
    // a gilded enemy in the toll zone already pays x4 on its kill: nothing is shaken out of it
    const g = brute(h, d, 1000);
    St.gild(g, 1, 99, h.ctx);
    h.step(0.3);
    g.hp -= 900;
    h.step(0.6);
    expect(g.shakePaid).toBe(0);
  });
  test('Lucky Strike: about 1 in 8 kills in its zone pay the x4 cap and gild the enemies around', () => {
    const h = mk(11);
    const { t, d } = byLane(h, [4, 0, 0]);
    const gun = h.tower('shooter', { at: [t.c, t.r] });
    const by = h.enemy('mite', { d, hp: 1e18 });
    let lucky = 0;
    const N = 800;
    for (let i = 0; i < N; i++) {
      const m = killFor(h, h.enemy('mite', { d }), gun);
      if (m > 2 + 1e-9) { lucky++; expect(m).toBeCloseTo(num('treasury.toll.4', 'gold_mul')); } else expect(m).toBeCloseTo(2);
      h.sweep();
    }
    expect(lucky / N).toBeGreaterThan(0.08);
    expect(lucky / N).toBeLessThan(0.17);
    expect(by.gilded).toBeCloseTo(num('treasury.toll.2', 'gilded')); // the coin spray gilds what stands around
    expect(h.fx.count('ability_treasury.toll.4')).toBe(lucky);
    // outside every toll zone there is no luck
    for (let i = 0; i < 100; i++) expect(killFor(h, farFrom(h, t), gun)).toBe(1);
    // a gilded enemy in the zone still never pays more than x4
    for (let i = 0; i < 200; i++) {
      const e = h.enemy('mite', { d });
      St.gild(e, 1, 99, h.ctx);
      expect(killFor(h, e, gun)).toBeLessThanOrEqual(St.GILD_CAP + 1e-9);
    }
  });
  test('Golden Road: a permanent 3-tile road replaces the dust: slow 35%, gild 75%, payouts do not move it; gone when sold', () => {
    const h = mk();
    const { t } = byLane(h, [5, 0, 0]);
    h.step(0.3);
    const roads = h.zones.filter((z) => z.kind === 'road');
    expect(roads.length).toBe(1);
    expect(roads[0].until).toBe(Infinity);
    const r0 = { x: roads[0].x, y: roads[0].y };
    timer(h, t); timer(h, t);
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(0);
    expect(h.zones.filter((z) => z.kind === 'road').length).toBe(1);
    expect(roads[0].x).toBe(r0.x); expect(roads[0].y).toBe(r0.y);
    const on = h.enemy('mite', { d: roads[0].d });
    const off = h.enemy('mite', { d: roads[0].d + 3 });
    h.step(0.3);
    expect(on.slow).toBeCloseTo(num('treasury.toll.5', 'slow'));
    expect(on.gilded).toBeCloseTo(num('treasury.toll.5', 'gilded'));
    expect(off.gilded).toBe(0);
    for (const f of t.hk.sold ?? []) f(t, h.ctx);
    expect(h.zones.length).toBe(0);
  });

  test('Golden Road: at the live cap it gilds but does not slow; never more than one road per Treasury', () => {
    const h = mk();
    const { d } = byLane(h, [5, 0, 0]);
    h.ctx.full = true;
    const e = h.enemy('mite', { d });
    h.step(2);
    expect(e.slow).toBe(0);
    expect(e.gilded).toBeCloseTo(0.75);
    expect(h.zones.filter((z) => z.kind === 'road').length).toBe(1);
  });
});

describe('Mercenaries path', () => {
  test('Mercenaries: half the payout is gold, the other half a volley of 6 shots at the front worth 2 x G x hp/gold', () => {
    const h = mk();
    const { t } = byLane(h, [0, 1, 0]);
    econ(h).hpPerGold = 3;
    const es = [] as SimEnemy[];
    for (let i = 0; i < 8; i++) es.push(h.enemy('mite', { d: 2 + i * 2, hp: 1e6, armor: 0 }));
    const g = timer(h, t);
    expect(g).toBeCloseTo(t.s.income / 2);
    const total = num('treasury.mercenaries.1', 'ratio') * (t.s.income / 2) * 3;
    const dealt = es.reduce((s, e) => s + (1e6 - e.hp), 0);
    expect(dealt).toBeCloseTo(total);
    expect(t.ab[AB_LAST_DMG]).toBeCloseTo(total);
    // the 6 furthest along were hit, the 2 at the back were not
    expect(es[0].hp).toBe(1e6); expect(es[1].hp).toBe(1e6);
    for (let i = 2; i < 8; i++) expect(es[i].hp).toBeCloseTo(1e6 - total / 6);
    expect(t.ab[AB_LAST_KIND] & PK_VOLLEY).toBeTruthy();
    expect(t.ab[AB_LAST_KIND] & PK_GOLD).toBeTruthy();
  });

  test('Mercenaries: armour applies, no crits; fewer enemies than shots take all the shots', () => {
    const h = mk();
    const { t } = byLane(h, [0, 1, 0]);
    t.s.crit = 1;
    const e = h.enemy('mite', { d: 5, hp: 1e6, armor: 0 });
    timer(h, t);
    expect(1e6 - e.hp).toBeCloseTo(num('treasury.mercenaries.1', 'ratio') * t.s.income / 2);
    const a = h.enemy('brute', { d: 6, hp: 1e6, armor: 1e9 });
    e.alive = false;
    timer(h, t);
    expect(1e6 - a.hp).toBeCloseTo(0.3 * num('treasury.mercenaries.1', 'ratio') * t.s.income / 2); // 30% armour floor
  });

  test('Mercenaries: with nobody on the board the hire waits (bounded) and fires as one volley when enemies appear', () => {
    const h = mk();
    const { t } = byLane(h, [0, 1, 0]);
    for (let i = 0; i < 100; i++) timer(h, t);
    expect(t.ab[AB_LAST_KIND] & PK_BANKED).toBeTruthy();
    const cap = (num('treasury.patron.2', 'per_clear') + num('treasury.patron.2', 'per_early_call')) * t.s.income;
    expect(t.ab[AB_BANK]).toBeCloseTo(cap);
    expect(treasuryView(t).banked).toBeCloseTo(cap);
    const e = h.enemy('mite', { d: 5, hp: 1e9, armor: 0 });
    h.step(0.3);
    expect(t.ab[AB_BANK]).toBe(0);
    expect(1e9 - e.hp).toBeCloseTo(2 * cap);
  });

  test('Bounty Hunters: 3 shots go to the toughest; volley kills count as Gilded x2 within the cap', () => {
    const h = mk();
    const { t } = byLane(h, [0, 2, 0]);
    const tank = h.enemy('brute', { d: 0.5, hp: 1e7, armor: 0 }); // at the back: only the hunters reach it
    for (let i = 0; i < 8; i++) h.enemy('mite', { d: 5 + i, hp: 1e5, armor: 0 });
    timer(h, t);
    expect(tank.hp).toBeLessThan(1e7);
    expect(h.fx.count('ability_treasury.mercenaries.2')).toBe(num('treasury.mercenaries.2', 'hunted'));
    // volley kills away from any toll: the core pays x1, Bounty Hunters adds the second x1
    const h2 = mk();
    const b = byLane(h2, [0, 2, 0]);
    const weak: SimEnemy[] = [];
    for (let i = 0; i < 6; i++) weak.push(h2.enemy('mite', { d: 30 + i, hp: 0.001, armor: 0 }));
    const g0 = h2.gold;
    const g = timer(h2, b.t);
    const killed = weak.filter((e) => !e.alive);
    expect(killed.length).toBeGreaterThan(0);
    const base = weak[0].gold;
    expect(h2.gold - g0 - g).toBeCloseTo(killed.length * (num('treasury.mercenaries.2', 'gold_mul') - 1) * base);
    expect(treasuryView(b.t).total.killBonus).toBeCloseTo(killed.length * base);
    // in a toll zone with a gild the top-up stops at x4
    const h3 = mk();
    const c = byLane(h3, [1, 2, 0]);
    const z = h3.enemy('mite', { d: c.d, hp: 0.001, armor: 0 });
    St.gild(z, 1, 99, h3.ctx);
    const core = killMul(h3, z);
    expect(core).toBe(4);
    const g1 = h3.gold;
    const paid = timer(h3, c.t);
    expect(z.alive).toBe(false);
    expect(h3.gold - g1 - paid).toBeCloseTo(0);
  });
  test('Siege Crew: each shot blasts radius 0.5; a blast never exceeds 48 hits', () => {
    const h = mk();
    const { t } = byLane(h, [0, 3, 0]);
    const front = h.enemy('mite', { d: 20, hp: 1e6, armor: 0 });
    const side = h.enemy('mite', { d: 20.2, hp: 1e6, armor: 0 });
    for (let i = 0; i < 4; i++) h.enemy('mite', { d: 2 + i, hp: 1e6, armor: 0 });
    timer(h, t);
    expect(side.hp).toBeLessThan(1e6);
    expect(front.hp).toBeLessThan(1e6);
    expect(h.fx.count('ability_treasury.mercenaries.3')).toBe(num('treasury.mercenaries.1', 'shots'));
    // a knot of 200 enemies: each shot stops at the per-shot hit cap
    const h2 = mk();
    const b = byLane(h2, [0, 3, 0]);
    const knot: SimEnemy[] = [];
    for (let i = 0; i < 200; i++) knot.push(h2.enemy('mite', { d: 10, hp: 1e6, armor: 0 }));
    timer(h2, b.t);
    const hitN = knot.filter((e) => e.hp < 1e6).length;
    expect(hitN).toBeLessThanOrEqual(48);
    // crowd falloff: per-enemy damage is below the single-target shot
    const per = 2 * (b.t.s.income / 2) / 6;
    for (const e of knot) expect(1e6 - e.hp).toBeLessThan(per * 6 + 1e-6);
  });

  test('Paymaster: towers within 1.8 tiles fire x1.2 (strongest wins); not the Treasury itself, not other Treasuries', () => {
    const h = mk();
    const t = h.tower('treasury', { paths: [0, 4, 0], at: [4, 4] });
    const near = h.tower('shooter', { at: [5, 4] });
    const diag = h.tower('shooter', { at: [5, 5] });
    const far = h.tower('shooter', { at: [7, 4] });
    const bank = h.tower('treasury', { at: [3, 4] });
    h.tower('treasury', { paths: [0, 4, 0], at: [5, 3] });
    expect(near.payRate).toBeCloseTo(num('treasury.mercenaries.4', 'rate_mul'));
    expect(diag.payRate).toBeCloseTo(1.2);
    expect(far.payRate).toBe(1);
    expect(bank.payRate).toBe(1);
    expect(t.payRate).toBe(1);
    econ(h).hpPerGold = 1;
    h.enemy('mite', { d: 5 });
    timer(h, t);
    expect(h.fx.count('ability_treasury.mercenaries.4')).toBeGreaterThan(0);
  });

  test('Private Army: no gold, the whole payout at ratio 3 (3x the tier-1 volley)', () => {
    const one = mk();
    const a = byLane(one, [0, 1, 0]);
    const e1 = one.enemy('mite', { d: 5, hp: 1e9, armor: 0 });
    timer(one, a.t);
    const h = mk();
    const b = byLane(h, [0, 5, 0]);
    const e5 = h.enemy('mite', { d: 5, hp: 1e9, armor: 0 });
    expect(timer(h, b.t)).toBe(0);
    expect((1e9 - e5.hp) / (1e9 - e1.hp)).toBeCloseTo(3);
    expect(payoutSplit(b.t)).toMatchObject({ gold: 0, mercenaries: 1, xp: 0, wonder: 0 });
  });
});

describe('Patron path', () => {
  test('Patron: neighbours within 1.8 tiles pay x0.75 for age steps; not itself; two Patrons do not stack', () => {
    const h = mk();
    const t = h.tower('treasury', { paths: [0, 0, 1], at: [4, 4] });
    const n = h.tower('bombard', { at: [4, 5] });
    const other = h.tower('treasury', { at: [3, 5] });
    const far = h.tower('bombard', { at: [8, 8] });
    h.tower('treasury', { paths: [0, 0, 1], at: [5, 5] });
    expect(n.patron).toBeCloseTo(num('treasury.patron.1', 'price_mul'));
    expect(other.patron).toBeCloseTo(0.75);
    expect(far.patron).toBe(1);
    expect(t.patron).toBeCloseTo(0.75); // from the second Patron only, never from itself
    const alone = mk();
    const s = alone.tower('treasury', { paths: [0, 0, 1] });
    expect(s.patron).toBe(1);
  });

  test('Harvest: the timer stops; a cleared wave pays 6 payouts, an early call 1, each once per wave', () => {
    const h = mk();
    const { t } = byLane(h, [0, 0, 2]);
    expect(payoutTimerStopped(t)).toBe(true);
    expect(timer(h, t)).toBe(0);
    expect(h.gold).toBe(0);
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(num('treasury.patron.2', 'per_clear') * t.s.income);
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(6 * t.s.income);
    call(h, t, 2); call(h, t, 2);
    expect(h.gold).toBeCloseTo(7 * t.s.income);
    clear(h, t, 2);
    expect(h.gold).toBeCloseTo(13 * t.s.income);
  });

  test('Tuition: half of each payout becomes XP at double value', () => {
    const h = mk();
    const { t } = byLane(h, [0, 0, 3]);
    econ(h).xpPerGold = 0.5;
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(6 * t.s.income / 2);
    expect(h.xp).toBeCloseTo(6 * num('treasury.patron.3', 'ratio') * (t.s.income / 2) * 0.5);
    expect(t.ab[AB_LAST_KIND] & PK_XP).toBeTruthy();
  });

  test('Jackpot: x0.45 or x8, about one in ten, average about x1.2', () => {
    let hi = 0, sum = 0;
    const h2 = mk(5);
    const b = byLane(h2, [0, 0, 4]);
    for (let w = 1; w <= 3000; w++) {
      call(h2, b.t, w);
      const m = b.t.ab[AB_LAST_MUL];
      expect([num('treasury.patron.4', 'low'), num('treasury.patron.4', 'high')]).toContain(m);
      if (m > 1) hi++;
      sum += m;
    }
    expect(hi / 3000).toBeGreaterThan(0.07);
    expect(hi / 3000).toBeLessThan(0.13);
    expect(sum / 3000).toBeGreaterThan(1.0);
    expect(sum / 3000).toBeLessThan(1.45);
  });

  test('Wonder: no gold; payouts fill a Wonder priced at 8x wave gold, each next one 50% dearer; each gives an epic', () => {
    const h = mk(9);
    const { t } = byLane(h, [0, 0, 5]);
    econ(h).waveGold = 20;
    let w = 0;
    while (h.epics === 0 && w < 2000) clear(h, t, ++w);
    expect(h.gold).toBe(0);
    expect(h.epics).toBe(1);
    expect(t.ab[AB_WONDERS]).toBe(1);
    expect(t.ab[AB_WONDER_COST]).toBeCloseTo(num('treasury.patron.5', 'cost_wave_gold') * 20 * num('treasury.patron.5', 'growth'));
    expect(t.ab[AB_LAST_KIND] & PK_WONDER).toBeTruthy();
    expect(t.meter).toBeGreaterThanOrEqual(0);
    expect(t.meter).toBeLessThanOrEqual(1);
    const v = treasuryView(t);
    expect(v.wonder?.built).toBe(1);
    expect(v.split).toMatchObject({ gold: 0, xp: 0.5, wonder: 0.5 });
  });

  test('Wonder: with no wave gold known a Wonder is never priced, so no free perks; at most one Wonder per payout', () => {
    const h = mk();
    const { t } = byLane(h, [0, 0, 5]);
    econ(h).waveGold = 0;
    for (let w = 1; w <= 200; w++) clear(h, t, w);
    expect(h.epics).toBe(0);
    econ(h).waveGold = 1e-6; // a tiny price with a huge pile of progress: still one per payout
    const before = h.epics;
    call(h, t, 999);
    expect(h.epics - before).toBeLessThanOrEqual(1);
  });
});

describe('builds', () => {
  test('pure Toll 5: toll, road, shakedown, lucky; payouts are plain gold', () => {
    const h = mk();
    const { t, d } = byLane(h, [5, 0, 0]);
    expect(timer(h, t)).toBeCloseTo(t.s.income);
    expect(payoutSplit(t)).toMatchObject({ gold: 1, mercenaries: 0, xp: 0, wonder: 0 });
    const e = h.enemy('mite', { d });
    h.step(0.3);
    expect(killMul(h, e)).toBeLessThanOrEqual(4);
    expect(killMul(h, e)).toBeGreaterThanOrEqual(3.5 - 1e-9); // 1.75 x 2 (or the x4 cap)
  });

  test('pure Mercenaries 5 and pure Patron 5', () => {
    const h = mk();
    const { t } = byLane(h, [0, 5, 0]);
    h.enemy('mite', { d: 4, hp: 1e9 });
    expect(timer(h, t)).toBe(0);
    expect(t.ab[AB_LAST_DMG]).toBeCloseTo(3 * t.s.income);
    const h2 = mk();
    const p = byLane(h2, [0, 0, 5]);
    expect(timer(h2, p.t)).toBe(0);
    clear(h2, p.t, 1);
    expect(h2.gold).toBe(0);
    expect(h2.xp).toBeGreaterThan(0);
  });

  test('Mercenary Company (Toll 2 + Mercenaries 3): half gold, an exploding hunting volley, dust on the lane', () => {
    const h = mk();
    const { t, d } = byLane(h, [2, 3, 0]);
    for (let i = 0; i < 6; i++) h.enemy('mite', { d: d + i * 0.1, hp: 1e6, armor: 0 });
    expect(timer(h, t)).toBeCloseTo(t.s.income / 2);
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(1);
    expect(h.fx.count('ability_treasury.mercenaries.3')).toBe(6);
    expect(treasuryView(t).split).toMatchObject({ gold: 0.5, mercenaries: 0.5 });
  });

  test('Patron 3 + Mercenaries 2 (both converters): thirds of gold, volley and XP, all on the harvest', () => {
    const h = mk();
    const { t } = byLane(h, [0, 2, 3]);
    h.enemy('mite', { d: 4, hp: 1e9, armor: 0 });
    expect(timer(h, t)).toBe(0); // Harvest: no timer
    clear(h, t, 1);
    const third = t.s.income / 3;
    expect(h.gold).toBeCloseTo(6 * third);
    expect(h.xp).toBeCloseTo(6 * 2 * third * h.ctx.xpPerGold);
    const v = treasuryView(t);
    expect(v.split.gold).toBeCloseTo(1 / 3);
    expect(v.split.mercenaries).toBeCloseTo(1 / 3);
    expect(v.split.xp).toBeCloseTo(1 / 3);
    expect(v.last.kind & (PK_GOLD | PK_VOLLEY | PK_XP)).toBe(PK_GOLD | PK_VOLLEY | PK_XP);
    expect(v.total.payouts).toBe(6);
  });

  test('Toll 3 + Patron 2: tolls and shakedown on kills, gold on the harvest only', () => {
    const h = mk();
    const { t, d } = byLane(h, [3, 0, 2]);
    expect(timer(h, t)).toBe(0);
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(6 * t.s.income);
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(1); // harvest payouts dust too
    expect(killMul(h, h.enemy('mite', { d }))).toBeGreaterThanOrEqual(2);
  });
});

describe('limits: nothing can run away', () => {
  const splits: P[] = [];
  for (let a = 0; a <= 5; a++) for (let b = 0; a + b <= 5; b++) for (let c = 0; a + b + c <= 5; c++) splits.push([a, b, c]);

  test('every split of picks: each payout turns at most x8 its amount into gold + troops + XP + Wonder, XP stays pegged, income never grows', () => {
    for (const p of splits) {
      const h = mk(13);
      const { t, d } = byLane(h, p);
      econ(h).waveGold = 50; econ(h).xpPerGold = 0.7; econ(h).hpPerGold = 2;
      for (let i = 0; i < 6; i++) h.enemy('brute', { d: d + i * 0.3, hp: 1e12, armor: 0 });
      const income = t.s.income;
      let maxGold = 0, maxXp = 0;
      for (let w = 1; w <= 120; w++) {
        const g0 = h.gold, x0 = h.xp;
        const g = timer(h, t);
        clear(h, t, w); call(h, t, w + 1);
        h.step(0.25);
        const payouts = (payoutTimerStopped(t) ? 0 : 1) + (p[2] >= 2 ? 7 : 0);
        const v = treasuryView(t);
        // conservation: one payout's parts add up to its amount
        expect(v.last.gold + v.last.hired + v.last.tuition + v.last.wonder).toBeCloseTo(v.last.amount || 0, 6);
        expect(v.last.amount).toBeLessThanOrEqual(income * 8 + 1e-9);
        maxGold = Math.max(maxGold, (h.gold - g0) / Math.max(1, payouts));
        maxXp = Math.max(maxXp, (h.xp - x0) / Math.max(1, payouts));
        expect(g).toBeLessThanOrEqual(income * 8 + 1e-9);
      }
      expect(maxGold).toBeLessThanOrEqual(income * 8 + 1e-6);
      expect(maxXp).toBeLessThanOrEqual(2 * income * 8 * 0.7 + 1e-6);
      h.recompute();
      expect(t.s.income).toBe(income); // nothing a payout made fed back into the payout
      expect(h.epics).toBeLessThanOrEqual(120 * 8); // at most one Wonder per payout
    }
  });

  test('every split: kill gold from Treasury abilities never exceeds x4 per enemy (Shakedown, gild, volley, luck)', () => {
    for (const p of splits) {
      const h = mk(17);
      const { t, d } = byLane(h, p);
      h.tower('treasury', { paths: p, at: [t.c, t.r] });
      const gun = h.tower('shooter', { at: [t.c, t.r] });
      for (let i = 0; i < 40; i++) {
        const e = brute(h, d, 1000);
        if (i % 2) St.gild(e, 1, 99, h.ctx);
        h.step(0.3);
        for (let k = 0; k < 12; k++) { e.hp -= 90; h.step(0.25); }
        expect(e.shakePaid).toBeLessThanOrEqual(1 + 1e-9);
        let m: number;
        if (p[1] >= 1 && i % 3 === 0) {
          // killed by a volley
          const core = killMul(h, e);
          const g0 = h.gold;
          const paid = timer(h, t);
          h.flushDeaths();
          m = e.alive ? 0 : core + (h.gold - g0 - paid) / e.gold;
        } else m = killFor(h, e, gun);
        expect(m + e.shakePaid).toBeLessThanOrEqual(St.GILD_CAP + 1e-9);
        h.sweep();
      }
    }
  });
  test('Wonder prices grow geometrically, so epics per gold paid fall off', () => {
    const h = mk();
    const { t } = byLane(h, [0, 0, 5]);
    econ(h).waveGold = 10;
    const costs: number[] = [];
    for (let w = 1; w <= 3000 && costs.length < 4; w++) {
      const before = t.ab[AB_WONDERS];
      clear(h, t, w);
      if (t.ab[AB_WONDERS] > before) costs.push(t.ab[AB_WONDER_COST]);
    }
    expect(costs.length).toBe(4);
    for (let i = 1; i < costs.length; i++) expect(costs[i] / costs[i - 1]).toBeCloseTo(1.5);
  });

  test('a sold Treasury leaves nothing behind; a changed pick drops its zones', () => {
    const h = mk();
    const { t } = byLane(h, [2, 0, 0]);
    timer(h, t);
    expect(h.zones.length).toBe(1);
    for (const f of t.hk.sold ?? []) f(t, h.ctx);
    expect(h.zones.length).toBe(0);
    const h2 = mk();
    const b = byLane(h2, [5, 0, 0]);
    h2.step(0.3);
    expect(h2.zones.length).toBe(1);
    b.t.paths = [4, 1, 0]; // free change of the last pick
    h2.recompute();
    h2.step(0.3);
    expect(h2.zones.filter((z) => z.kind === 'road').length).toBe(0);
  });

  test('the panel can say what the last payout became', () => {
    const h = mk();
    const { t } = byLane(h, [0, 1, 0]);
    timer(h, t);
    let v = treasuryView(t);
    expect(v.last.kind & PK_BANKED).toBeTruthy(); // nobody to hire against yet
    expect(v.last.gold).toBeCloseTo(t.s.income / 2);
    expect(v.last.hired).toBeCloseTo(t.s.income / 2);
    h.enemy('mite', { d: 4, hp: 1e9 });
    timer(h, t);
    v = treasuryView(t);
    expect(v.last.kind & PK_VOLLEY).toBeTruthy();
    expect(v.last.volleyDmg).toBeGreaterThan(0);
    expect(v.banked).toBe(0);
  });
});

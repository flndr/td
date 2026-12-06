// Treasury abilities (src/abilities/treasury.ts): first through the harness (ctx.toll, ctx.payout as in the core;
// the helpers below stand in for treasuryStep's timer, kill()'s kill gold = killGoldMul(e, toll of its tile), and
// runDone()/callWave()), then through the real Game (describe 'real game').
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { COLS, ROWS, SCENERY_TILES } from '../src/config';
import { num } from '../src/abilities/define';
import * as St from '../src/abilities/statuses';
import { HIT_CAP, type AbilityCtx, type SimEnemy, type SimTower } from '../src/abilities/api';
import { Game } from '../src/game';
import { fmtNum } from '../src/abilities/cards';
import { advanceTo, dAt, rich, run } from './helpers';
import {
  AB_BANK, AB_LAST_DMG, AB_LAST_KIND, AB_LAST_MUL, AB_WONDERS, AB_WONDER_COST, PK_BANKED, PK_GOLD, PK_VOLLEY, PK_XP,
  PK_WONDER, payoutSplit, payoutTimerStopped, treasuryView,
} from '../src/abilities/treasury';

type P = [number, number, number];

function mk(seed = 7): Harness { return harness(seed); }
/** The core's payout(): each hook gets what the previous one returned; the result is paid. */
function pay(h: Harness, t: SimTower, amount: number): number { return h.ctx.payout(t, amount); }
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
    if (h.ctx.path.blocked[r * COLS + c] || SCENERY_TILES.some(([x, y]) => x === c && y === r)) continue;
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
/** An enemy on the lane out of reach of every Toll and Shakedown zone of t. */
function farFrom(h: Harness, t: SimTower, type: 'mite' | 'brute' = 'mite'): SimEnemy {
  const reach = Math.max(num('treasury.toll.1', 'radius'), num('treasury.toll.3', 'radius')) + 0.5;
  for (let d = 0.5; d < h.ctx.path.len; d += 0.5) {
    const p = h.ctx.path.at(d, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    if (Math.hypot(p.x - t.x, p.y - t.y) > reach) return type === 'brute' ? h.enemy('brute', { d, hp: 1000, armor: 0 }) : h.enemy('mite', { d });
  }
  throw new Error('no far lane point');
}
/** The harness ctx with its economy numbers writable (the core derives them from the wave). */
function econ(h: Harness): { hpPerGold: number; xpPerGold: number; waveGold: number } {
  return h.ctx as unknown as { hpPerGold: number; xpPerGold: number; waveGold: number };
}
function brute(h: Harness, d: number, hp = 1000): SimEnemy { return h.enemy('brute', { d, hp, armor: 0 }); }

// ---- numbers from the generated data (the balance pass changes them; nothing below is typed in) ----
const TOLL = num('treasury.toll.1', 'gold_mul');
const DUST_SLOW = num('treasury.toll.2', 'slow');
const DUST_GILD = num('treasury.toll.2', 'gilded');
const DUST_DUR = num('treasury.toll.2', 'duration');
const SHAKE_R = num('treasury.toll.3', 'radius');
const SHAKE_MAX = num('treasury.toll.3', 'max_extra');
const LUCKY_CH = num('treasury.toll.4', 'chance');
const LUCKY_MUL = num('treasury.toll.4', 'gold_mul');
const ROAD_LEN = num('treasury.toll.5', 'length');
const ROAD_SLOW = num('treasury.toll.5', 'slow');
const ROAD_GILD = num('treasury.toll.5', 'gilded');
const MERC_RATIO = num('treasury.mercenaries.1', 'ratio');
const SHOTS = num('treasury.mercenaries.1', 'shots');
const HUNTED = num('treasury.mercenaries.2', 'hunted');
const HUNT_MUL = num('treasury.mercenaries.2', 'gold_mul');
const PAY_REACH = num('treasury.mercenaries.4', 'reach');
const PAY_MUL = num('treasury.mercenaries.4', 'rate_mul');
const ARMY_RATIO = num('treasury.mercenaries.5', 'ratio');
const PATRON_REACH = num('treasury.patron.1', 'reach');
const PATRON_MUL = num('treasury.patron.1', 'price_mul');
const HARVEST_N = num('treasury.patron.2', 'per_clear');
const HARVEST_CALL = num('treasury.patron.2', 'per_early_call');
const TUI_RATIO = num('treasury.patron.3', 'ratio');
const JP_LOW = num('treasury.patron.4', 'low');
const JP_HIGH = num('treasury.patron.4', 'high');
const JP_CH = num('treasury.patron.4', 'chance');
const W_COST = num('treasury.patron.5', 'cost_wave_gold');
const W_GROWTH = num('treasury.patron.5', 'growth');
const CAP = St.GILD_CAP;
const MAX_MUL = Math.max(1, JP_HIGH, JP_LOW);   // the most one payout can be multiplied by
const SHAKE_STEP = 0.1;                         // rule text of Shakedown ("10% ... for each 10%"), not a data number
const ARMOUR_FLOOR = 0.3;                       // the core's (and harness's) armour floor: a hit keeps 30%
const BANK = HARVEST_N + HARVEST_CALL;          // payouts' worth of hired troops that may wait for enemies

/** Payout fractions for a split of picks, from the data's shares (FINAL.md: one share for gold and one per
 *  converter, each converter alone taking exactly its `share`; Private Army its own share; Wonder takes gold's). */
function frac(p: P): { gold: number; hire: number; xp: number; wonder: number } {
  const w = (s: number) => (s >= 1 ? Infinity : s / (1 - s));
  const wm = p[1] >= 5 ? w(num('treasury.mercenaries.5', 'share')) : p[1] >= 1 ? w(num('treasury.mercenaries.1', 'share')) : 0;
  const wt = p[2] >= 3 ? w(num('treasury.patron.3', 'share')) : 0;
  let gold: number, hire: number, xp: number;
  if (wm === Infinity || wt === Infinity) {
    const n = (wm === Infinity ? 1 : 0) + (wt === Infinity ? 1 : 0);
    gold = 0; hire = wm === Infinity ? 1 / n : 0; xp = wt === Infinity ? 1 / n : 0;
  } else { const s = 1 + wm + wt; gold = 1 / s; hire = wm / s; xp = wt / s; }
  let wonder = 0;
  if (p[2] >= 5) { wonder = gold; gold = 0; }
  return { gold, hire, xp, wonder };
}
/** Within n standard deviations of a binomial share. */
function nearShare(hits: number, n: number, p: number, sd = 5): void {
  const s = Math.sqrt(p * (1 - p) / n);
  expect(hits / n).toBeGreaterThan(p - sd * s);
  expect(hits / n).toBeLessThan(p + sd * s);
}

describe('Toll path', () => {
  test('Toll Booth: kills near it pay its toll, kills away from it do not, two booths do not stack', () => {
    const h = mk();
    const { t, d } = byLane(h, [1, 0, 0]);
    const e = h.enemy('mite', { d });
    expect(killMul(h, e)).toBe(Math.min(CAP, TOLL));
    expect(killMul(h, farFrom(h, t))).toBe(1);
    h.tower('treasury', { paths: [1, 0, 0], at: [t.c, t.r] });
    expect(killMul(h, e)).toBe(Math.min(CAP, TOLL));
    const h2 = mk();
    const b = byLane(h2, [0, 0, 0]);
    expect(killMul(h2, h2.enemy('mite', { d: b.d }))).toBe(1); // no tiers: nothing
  });

  test('Toll Booth x Gilded stays within the gild cap', () => {
    const h = mk();
    const { d } = byLane(h, [1, 0, 0]);
    const e = h.enemy('mite', { d });
    St.gild(e, 1, 5, h.ctx);
    expect(killMul(h, e)).toBe(Math.min(CAP, 2 * TOLL));
    St.gild(e, 3, 5, h.ctx); // even an absurd gild from elsewhere stays at the cap
    expect(killMul(h, e)).toBe(CAP);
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
    expect(e.slow).toBeCloseTo(DUST_SLOW);
    expect(e.gilded).toBeCloseTo(DUST_GILD);
    expect(killMul(h, e)).toBeCloseTo(Math.min(CAP, (1 + DUST_GILD) * TOLL));
    h.step(DUST_DUR + 0.1); // after the patch ends nothing new is applied
    const late = h.enemy('mite', { d });
    h.step(0.5);
    expect(late.gilded).toBe(0);
    expect(late.slow).toBe(0);
  });

  test('Gold Dust: no patch when the lane is out of reach; at the live cap it gilds but does not slow', () => {
    const h = mk();
    const t = h.tower('treasury', { paths: [2, 0, 0], at: tileAt(h, 3, 99) }); // reach "within 3 tiles": rule text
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

  test('Shakedown: big enemies pay a share of kill gold per share of health lost near it, up to its maximum; small ones and losses elsewhere do not', () => {
    const h = mk();
    const { t, d } = byLane(h, [3, 0, 0]);
    const room = Math.min(SHAKE_MAX, CAP - TOLL); // what fits beside the toll this enemy would pay on its kill
    const e = brute(h, d, 1000);
    const m = h.enemy('mite', { d, hp: 1000 });
    h.step(0.3); // first sight
    e.hp -= 1000 * SHAKE_STEP * 3.5; m.hp -= 900;
    h.step(0.3);
    const first = Math.min(3 * SHAKE_STEP, Math.floor(room / SHAKE_STEP + 1e-9) * SHAKE_STEP);
    expect(e.shakePaid).toBeCloseTo(first);
    expect(h.gold).toBeCloseTo(first * e.gold);
    expect(m.shakePaid).toBe(0);
    for (let i = 0; i < 12; i++) { e.hp -= 100; h.step(0.3); }
    const all = Math.floor(room / SHAKE_STEP + 1e-9) * SHAKE_STEP;
    expect(e.shakePaid).toBeCloseTo(all);
    expect(e.shakePaid).toBeLessThanOrEqual(SHAKE_MAX + 1e-9);
    expect(h.gold).toBeCloseTo(e.gold * all);
    // health lost away from it is not paid when it walks in
    const o = farFrom(h, t, 'brute');
    expect(Math.hypot(o.x - t.x, o.y - t.y)).toBeGreaterThan(SHAKE_R);
    h.step(0.3);
    o.hp -= o.maxHp * 0.6;
    h.step(0.3);
    const p = h.ctx.path.at(d, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    o.x = p.x; o.y = p.y; o.d = d;
    h.step(0.6);
    expect(o.shakePaid).toBe(0);
  });

  test('Shakedown: two overlapping Treasuries pay once; it only pays what fits under the gild cap with its kill gold', () => {
    const h = mk();
    const { t, d } = byLane(h, [4, 0, 0]);
    h.tower('treasury', { paths: [3, 0, 0], at: [t.c, t.r] });
    const room = Math.floor(Math.min(SHAKE_MAX, CAP - TOLL) / SHAKE_STEP + 1e-9) * SHAKE_STEP;
    const e = brute(h, d, 1000);
    h.step(0.3);
    e.hp -= 1000 * SHAKE_STEP * 2;
    h.step(0.3);
    expect(e.shakePaid).toBeCloseTo(Math.min(2 * SHAKE_STEP, room)); // not twice
    expect(h.gold).toBeCloseTo(Math.min(2 * SHAKE_STEP, room) * e.gold);
    for (let i = 0; i < 12; i++) { e.hp -= 90; h.step(0.3); }
    expect(e.shakePaid).toBeLessThanOrEqual(SHAKE_MAX + 1e-9);
    expect(killMul(h, e) + e.shakePaid).toBeLessThanOrEqual(CAP + 1e-9);
    // an enemy whose kill already pays the cap: nothing is shaken out of it
    const g = brute(h, d, 1000);
    St.gild(g, CAP / TOLL - 1 + 1e-6, 99, h.ctx);
    h.step(0.3);
    g.hp -= 900;
    h.step(0.6);
    expect(g.shakePaid).toBe(0);
  });

  test('Lucky Strike: its share of kills in its zone pay its multiplier (within the cap) and gild the enemies around', () => {
    const h = mk(11);
    const { t, d } = byLane(h, [4, 0, 0]);
    const gun = h.tower('shooter', { at: [t.c, t.r] });
    const by = h.enemy('mite', { d, hp: 1e18 });
    let lucky = 0;
    const N = 1200;
    for (let i = 0; i < N; i++) {
      const before = h.fx.count('ability_treasury.toll.4');
      const m = killFor(h, h.enemy('mite', { d }), gun);
      if (h.fx.count('ability_treasury.toll.4') > before) { lucky++; expect(m).toBeCloseTo(Math.min(CAP, Math.max(LUCKY_MUL, TOLL))); }
      else expect(m).toBeCloseTo(Math.min(CAP, TOLL));
      h.sweep();
    }
    nearShare(lucky, N, LUCKY_CH);
    expect(by.gilded).toBeCloseTo(DUST_GILD); // the coin spray gilds what stands around (Gold Dust's gild)
    // outside every toll zone there is no luck
    for (let i = 0; i < 100; i++) expect(killFor(h, farFrom(h, t), gun)).toBe(1);
    // a gilded enemy in the zone still never pays more than the cap
    for (let i = 0; i < 200; i++) {
      const e = h.enemy('mite', { d });
      St.gild(e, 1, 99, h.ctx);
      expect(killFor(h, e, gun)).toBeLessThanOrEqual(CAP + 1e-9);
    }
  });

  test('Golden Road: a permanent road along the lane replaces the dust: it slows and gilds, payouts do not move it; gone when sold', () => {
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
    const off = h.enemy('mite', { d: roads[0].d + ROAD_LEN / 2 + 1 });
    h.step(0.3);
    expect(on.slow).toBeCloseTo(ROAD_SLOW);
    expect(on.gilded).toBeCloseTo(ROAD_GILD);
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
    expect(e.gilded).toBeCloseTo(ROAD_GILD);
    expect(h.zones.filter((z) => z.kind === 'road').length).toBe(1);
  });
});

describe('Mercenaries path', () => {
  test('Mercenaries: the hired share becomes a volley at the front, worth ratio x G x health per gold, split over its shots', () => {
    const h = mk();
    const p: P = [0, 1, 0];
    const { t } = byLane(h, p);
    econ(h).hpPerGold = 3;
    const es = [] as SimEnemy[];
    for (let i = 0; i < SHOTS + 2; i++) es.push(h.enemy('mite', { d: 2 + i * 2, hp: 1e9, armor: 0 }));
    const g = timer(h, t);
    const f = frac(p);
    expect(g).toBeCloseTo(f.gold * t.s.income);
    const total = MERC_RATIO * f.hire * t.s.income * 3;
    const dealt = es.reduce((s, e) => s + (1e9 - e.hp), 0);
    expect(dealt).toBeCloseTo(total);
    expect(t.ab[AB_LAST_DMG]).toBeCloseTo(total);
    // the furthest along were hit, the two at the back were not
    expect(es[0].hp).toBe(1e9); expect(es[1].hp).toBe(1e9);
    for (let i = 2; i < es.length; i++) expect(es[i].hp).toBeCloseTo(1e9 - total / SHOTS);
    expect(t.ab[AB_LAST_KIND] & PK_VOLLEY).toBeTruthy();
    expect(t.ab[AB_LAST_KIND] & PK_GOLD).toBeTruthy();
  });

  test('Mercenaries: armour applies, no crits; fewer enemies than shots take all the shots', () => {
    const h = mk();
    const p: P = [0, 1, 0];
    const { t } = byLane(h, p);
    t.s.crit = 1;
    const total = MERC_RATIO * frac(p).hire * t.s.income;
    const e = h.enemy('mite', { d: 5, hp: 1e9, armor: 0 });
    timer(h, t);
    expect(1e9 - e.hp).toBeCloseTo(total);
    const a = h.enemy('brute', { d: 6, hp: 1e9, armor: 1e9 });
    e.alive = false;
    timer(h, t);
    expect(1e9 - a.hp).toBeCloseTo(ARMOUR_FLOOR * total);
  });

  test('Mercenaries: with nobody on the board the hire waits (bounded) and fires as one volley when enemies appear', () => {
    const h = mk();
    const p: P = [0, 1, 0];
    const { t } = byLane(h, p);
    for (let i = 0; i < 100; i++) timer(h, t);
    expect(t.ab[AB_LAST_KIND] & PK_BANKED).toBeTruthy();
    const cap = BANK * t.s.income;
    expect(t.ab[AB_BANK]).toBeCloseTo(cap);
    expect(treasuryView(t).banked).toBeCloseTo(cap);
    const e = h.enemy('mite', { d: 5, hp: 1e12, armor: 0 });
    h.step(0.3);
    expect(t.ab[AB_BANK]).toBe(0);
    expect(1e12 - e.hp).toBeCloseTo(MERC_RATIO * cap * h.ctx.hpPerGold);
  });

  test('Bounty Hunters: some shots go to the toughest; volley kills pay its multiplier within the cap', () => {
    const h = mk();
    const { t } = byLane(h, [0, 2, 0]);
    const tank = h.enemy('brute', { d: 0.5, hp: 1e7, armor: 0 }); // at the back: only the hunters reach it
    for (let i = 0; i < SHOTS + 2; i++) h.enemy('mite', { d: 5 + i, hp: 1e5, armor: 0 });
    timer(h, t);
    expect(tank.hp).toBeLessThan(1e7);
    expect(h.fx.count('ability_treasury.mercenaries.2')).toBe(Math.min(HUNTED, SHOTS));
    // volley kills away from any toll: the core pays x1, Bounty Hunters tops up to its multiplier
    const h2 = mk();
    const b = byLane(h2, [0, 2, 0]);
    const weak: SimEnemy[] = [];
    for (let i = 0; i < SHOTS; i++) weak.push(h2.enemy('mite', { d: 30 + i, hp: 0.001, armor: 0 }));
    const g0 = h2.gold;
    const g = timer(h2, b.t);
    const killed = weak.filter((e) => !e.alive);
    expect(killed.length).toBeGreaterThan(0);
    const base = weak[0].gold;
    const top = Math.max(0, Math.min(CAP, HUNT_MUL) - 1);
    expect(h2.gold - g0 - g).toBeCloseTo(killed.length * top * base);
    expect(treasuryView(b.t).total.killBonus).toBeCloseTo(killed.length * top * base);
    // an enemy whose kill already pays the cap gets no top-up
    const h3 = mk();
    const c = byLane(h3, [1, 2, 0]);
    const z = h3.enemy('mite', { d: c.d, hp: 0.001, armor: 0 });
    St.gild(z, CAP / TOLL - 1 + 1e-6, 99, h3.ctx);
    expect(killMul(h3, z)).toBe(CAP);
    const g1 = h3.gold;
    const paid = timer(h3, c.t);
    expect(z.alive).toBe(false);
    expect(h3.gold - g1 - paid).toBeCloseTo(0);
  });

  test('a volley kill that finishes a wave runs Harvest payouts safely (no nested volley over the same targets)', () => {
    const h = mk();
    const { t } = byLane(h, [0, 2, 2]);
    const es: SimEnemy[] = [];
    for (let i = 0; i < Math.max(1, SHOTS - 2); i++) es.push(h.enemy('mite', { d: 5 + i, hp: 0.001, armor: 0 }));
    let nested = 0;
    // the last kill "clears the wave": the core's runDone runs waveClear from inside kill()
    const kill = (t.hk.kill ?? [])[0];
    (t.hk as { kill: unknown }).kill = [(x: SimTower, e: SimEnemy, ctx: typeof h.ctx) => {
      kill?.(x, e, ctx);
      if (es.every((q) => !q.alive)) { nested++; clear(h, x, 1); }
    }];
    expect(() => h.ctx.payout(t, t.s.income)).not.toThrow();
    expect(nested).toBe(1);
    expect(t.ab[AB_BANK]).toBeGreaterThan(0); // the harvest's hires wait for the next enemies
    h.enemy('mite', { d: 3, hp: 1e12, armor: 0 });
    h.step(0.3);
    expect(t.ab[AB_BANK]).toBe(0);
  });

  test('Siege Crew: the target takes the full shot, the others in the blast share a fixed part of it; the hit cap holds', () => {
    const SHARE = num('treasury.mercenaries.3', 'blast_share');
    const R = num('treasury.mercenaries.3', 'radius');
    const p: P = [0, 3, 0];
    // one target at the very front, two neighbours inside its blast, nothing else on the board
    const h = mk();
    const { t } = byLane(h, p);
    const front = h.enemy('mite', { d: 30, hp: 1e12, armor: 0 });
    const n1 = h.enemy('mite', { d: 30 - R * 0.3, hp: 1e12, armor: 0 });
    const n2 = h.enemy('mite', { d: 30 - R * 0.6, hp: 1e12, armor: 0 });
    timer(h, t);
    const total = MERC_RATIO * frac(p).hire * t.s.income * h.ctx.hpPerGold;
    const per = total / SHOTS;
    // every shot goes to one of the three (they are the front); each shot: its target per, the other two per*SHARE/2
    const sum = [front, n1, n2].reduce((s, e) => s + (1e12 - e.hp), 0);
    expect(sum).toBeCloseTo(SHOTS * per * (1 + SHARE), 3);
    expect(h.fx.count('ability_treasury.mercenaries.3')).toBe(SHOTS);
    // a lone target takes exactly the volley: no blast share is created from nothing
    const h1 = mk();
    const b1 = byLane(h1, p);
    const lone = h1.enemy('mite', { d: 30, hp: 1e12, armor: 0 });
    timer(h1, b1.t);
    expect(1e12 - lone.hp).toBeCloseTo(MERC_RATIO * frac(p).hire * b1.t.s.income * h1.ctx.hpPerGold, 3);
    // a knot of 200: the bystanders share the blast part (it does not grow with the crowd); the hit cap holds
    const h2 = mk();
    const b = byLane(h2, p);
    const knot: SimEnemy[] = [];
    for (let i = 0; i < 200; i++) knot.push(h2.enemy('mite', { d: 10, hp: 1e12, armor: 0 }));
    let shot = 0, worst = 0;
    const begin = h2.ctx.beginShot, hurt = h2.ctx.hurt;
    const c = h2.ctx as unknown as { beginShot: typeof begin; hurt: typeof hurt };
    c.beginShot = (x) => { shot = 0; return begin(x); };
    c.hurt = (e, dmg, src, fl) => { if (h2.ctx.canHit()) { shot++; worst = Math.max(worst, shot); } return hurt(e, dmg, src, fl); };
    timer(h2, b.t);
    expect(worst).toBeGreaterThan(1);
    expect(worst).toBeLessThanOrEqual(HIT_CAP);
    const all = knot.reduce((s, e) => s + (1e12 - e.hp), 0);
    const total2 = MERC_RATIO * frac(p).hire * b.t.s.income * h2.ctx.hpPerGold;
    expect(all).toBeLessThanOrEqual(total2 * (1 + SHARE) + 1e-6);
  });

  test('Paymaster: towers within its reach fire faster (strongest wins); not the Treasury itself, not other Treasuries', () => {
    const h = mk();
    const t = h.tower('treasury', { paths: [0, 4, 0], at: [4, 4] });
    const others = [h.tower('shooter', { at: [5, 4] }), h.tower('shooter', { at: [5, 5] }), h.tower('shooter', { at: [7, 4] }), h.tower('bombard', { at: [4, 7] })];
    const bank = h.tower('treasury', { at: [3, 4] });
    h.tower('treasury', { paths: [0, 4, 0], at: [4, 3] });
    const pays = [t, ...h.towers.filter((x) => x.type === 'treasury' && x.paths[1] >= 4)];
    for (const o of others) {
      const near = pays.some((p) => Math.hypot(o.x - p.x, o.y - p.y) <= PAY_REACH + 1e-6);
      expect(o.payRate).toBeCloseTo(near ? PAY_MUL : 1);
    }
    expect(others.some((o) => o.payRate !== 1)).toBe(true);
    expect(bank.payRate).toBe(1);
    expect(t.payRate).toBe(1);
    h.enemy('mite', { d: 5 });
    timer(h, t);
    expect(h.fx.count('ability_treasury.mercenaries.4')).toBeGreaterThan(0);
  });

  test('Private Army: its share of the payout (the whole of it by default) at its own ratio, against tier 1', () => {
    const one = mk();
    const a = byLane(one, [0, 1, 0]);
    const e1 = one.enemy('mite', { d: 5, hp: 1e12, armor: 0 });
    const g1 = timer(one, a.t);
    const h = mk();
    const b = byLane(h, [0, 5, 0]);
    const e5 = h.enemy('mite', { d: 5, hp: 1e12, armor: 0 });
    const f1 = frac([0, 1, 0]), f5 = frac([0, 5, 0]);
    expect(timer(h, b.t)).toBeCloseTo(f5.gold * b.t.s.income);
    expect(g1).toBeCloseTo(f1.gold * a.t.s.income);
    expect((1e12 - e5.hp) / (1e12 - e1.hp)).toBeCloseTo((ARMY_RATIO * f5.hire) / (MERC_RATIO * f1.hire));
    const sp = payoutSplit(b.t);
    expect(sp.gold).toBeCloseTo(f5.gold);
    expect(sp.mercenaries).toBeCloseTo(f5.hire);
  });
});

describe('Patron path', () => {
  test('Patron: neighbours within its reach pay less for age steps; not itself; two Patrons do not stack', () => {
    const h = mk();
    const t = h.tower('treasury', { paths: [0, 0, 1], at: [4, 4] });
    const others = [h.tower('bombard', { at: [4, 5] }), h.tower('treasury', { at: [3, 5] }), h.tower('bombard', { at: [8, 8] })];
    const t2 = h.tower('treasury', { paths: [0, 0, 1], at: [5, 5] });
    for (const o of others) {
      const near = [t, t2].some((p) => Math.hypot(o.x - p.x, o.y - p.y) <= PATRON_REACH + 1e-6);
      expect(o.patron).toBeCloseTo(near ? PATRON_MUL : 1); // never PATRON_MUL squared
    }
    const by2 = Math.hypot(t.x - t2.x, t.y - t2.y) <= PATRON_REACH + 1e-6;
    expect(t.patron).toBeCloseTo(by2 ? PATRON_MUL : 1); // only from the other Patron, never from itself
    const alone = mk();
    expect(alone.tower('treasury', { paths: [0, 0, 1] }).patron).toBe(1);
  });

  test('Harvest: the timer stops; a cleared wave and an early call pay their numbers of payouts, each once per wave', () => {
    const h = mk();
    const { t } = byLane(h, [0, 0, 2]);
    expect(payoutTimerStopped(t)).toBe(true);
    expect(timer(h, t)).toBe(0);
    expect(h.gold).toBe(0);
    const inc = t.s.income;
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(HARVEST_N * inc);
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(HARVEST_N * inc);
    call(h, t, 2); call(h, t, 2);
    expect(h.gold).toBeCloseTo((HARVEST_N + HARVEST_CALL) * inc);
    clear(h, t, 2);
    expect(h.gold).toBeCloseTo((2 * HARVEST_N + HARVEST_CALL) * inc);
  });

  test('Tuition: its share of each payout becomes XP at its ratio, pegged to XP per gold', () => {
    const h = mk();
    const p: P = [0, 0, 3];
    const { t } = byLane(h, p);
    econ(h).xpPerGold = 0.5;
    clear(h, t, 1);
    const f = frac(p);
    expect(h.gold).toBeCloseTo(HARVEST_N * f.gold * t.s.income);
    expect(h.xp).toBeCloseTo(HARVEST_N * TUI_RATIO * f.xp * t.s.income * 0.5);
    expect(t.ab[AB_LAST_KIND] & PK_XP).toBeTruthy();
  });

  test('Jackpot: each payout is multiplied by its low or high value, the high one at its chance', () => {
    let hi = 0, sum = 0;
    const h2 = mk(5);
    const b = byLane(h2, [0, 0, 4]);
    const N = 3000;
    for (let w = 1; w <= N; w++) {
      call(h2, b.t, w);
      const m = b.t.ab[AB_LAST_MUL];
      expect([JP_LOW, JP_HIGH]).toContain(m);
      if (m === JP_HIGH) hi++;
      sum += m;
    }
    nearShare(hi, N, JP_CH);
    const mean = JP_LOW * (1 - JP_CH) + JP_HIGH * JP_CH;
    const sd = Math.abs(JP_HIGH - JP_LOW) * Math.sqrt(JP_CH * (1 - JP_CH) / N);
    expect(Math.abs(sum / N - mean)).toBeLessThan(5 * sd + 1e-9);
  });

  test('Wonder: no gold; payouts fill a Wonder priced from wave gold, each next one dearer by its growth; each gives an epic', () => {
    const h = mk(9);
    const p: P = [0, 0, 5];
    const { t } = byLane(h, p);
    econ(h).waveGold = 20;
    let w = 0;
    while (h.epics === 0 && w < 5000) clear(h, t, ++w);
    expect(h.gold).toBe(0);
    expect(h.epics).toBe(1);
    expect(t.ab[AB_WONDERS]).toBe(1);
    expect(t.ab[AB_WONDER_COST]).toBeCloseTo(W_COST * 20 * W_GROWTH);
    expect(t.ab[AB_LAST_KIND] & PK_WONDER).toBeTruthy();
    expect(t.meter).toBeGreaterThanOrEqual(0);
    expect(t.meter).toBeLessThanOrEqual(1);
    const v = treasuryView(t);
    expect(v.wonder?.built).toBe(1);
    const f = frac(p);
    expect(v.split.gold).toBe(0);
    expect(v.split.xp).toBeCloseTo(f.xp);
    expect(v.split.wonder).toBeCloseTo(f.wonder);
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
    expect(h.epics - before).toBeLessThanOrEqual(HARVEST_CALL);
  });
});

describe('builds', () => {
  test('pure Toll: toll, road, shakedown, lucky; payouts are plain gold', () => {
    const h = mk();
    const p: P = [5, 0, 0];
    const { t, d } = byLane(h, p);
    expect(timer(h, t)).toBeCloseTo(t.s.income);
    expect(payoutSplit(t)).toMatchObject({ gold: 1, mercenaries: 0, xp: 0, wonder: 0 });
    const e = h.enemy('mite', { d });
    h.step(0.3);
    expect(killMul(h, e)).toBeLessThanOrEqual(CAP);
    expect(killMul(h, e)).toBeCloseTo(Math.min(CAP, (1 + ROAD_GILD) * TOLL));
  });

  test('pure Mercenaries and pure Patron', () => {
    const h = mk();
    const p: P = [0, 5, 0];
    const { t } = byLane(h, p);
    h.enemy('mite', { d: 4, hp: 1e12 });
    expect(timer(h, t)).toBeCloseTo(frac(p).gold * t.s.income);
    expect(t.ab[AB_LAST_DMG]).toBeCloseTo(ARMY_RATIO * frac(p).hire * t.s.income * h.ctx.hpPerGold);
    const h2 = mk();
    const q = byLane(h2, [0, 0, 5]);
    expect(timer(h2, q.t)).toBe(0);
    clear(h2, q.t, 1);
    expect(h2.gold).toBe(0);
    expect(h2.xp).toBeGreaterThan(0);
  });

  test('Mercenary Company (Toll 2 + Mercenaries 3): gold share, an exploding hunting volley, dust on the lane', () => {
    const h = mk();
    const p: P = [2, 3, 0];
    const { t, d } = byLane(h, p);
    for (let i = 0; i < SHOTS; i++) h.enemy('mite', { d: d + i * 0.1, hp: 1e9, armor: 0 });
    expect(timer(h, t)).toBeCloseTo(frac(p).gold * t.s.income);
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(1);
    expect(h.fx.count('ability_treasury.mercenaries.3')).toBe(SHOTS);
    const v = treasuryView(t);
    expect(v.split.gold).toBeCloseTo(frac(p).gold);
    expect(v.split.mercenaries).toBeCloseTo(frac(p).hire);
  });

  test('Patron 3 + Mercenaries 2 (both converters): gold, volley and XP shares, all on the harvest', () => {
    const h = mk();
    const p: P = [0, 2, 3];
    const { t } = byLane(h, p);
    h.enemy('mite', { d: 4, hp: 1e12, armor: 0 });
    expect(timer(h, t)).toBe(0); // Harvest: no timer
    clear(h, t, 1);
    const f = frac(p);
    expect(h.gold).toBeCloseTo(HARVEST_N * f.gold * t.s.income);
    expect(h.xp).toBeCloseTo(HARVEST_N * TUI_RATIO * f.xp * t.s.income * h.ctx.xpPerGold);
    const v = treasuryView(t);
    expect(v.split.gold).toBeCloseTo(f.gold);
    expect(v.split.mercenaries).toBeCloseTo(f.hire);
    expect(v.split.xp).toBeCloseTo(f.xp);
    expect(v.last.kind & (PK_GOLD | PK_VOLLEY | PK_XP)).toBe(PK_GOLD | PK_VOLLEY | PK_XP);
    expect(v.total.payouts).toBe(HARVEST_N);
  });

  test('Toll 3 + Patron 2: tolls and shakedown on kills, gold on the harvest only', () => {
    const h = mk();
    const { t, d } = byLane(h, [3, 0, 2]);
    expect(timer(h, t)).toBe(0);
    clear(h, t, 1);
    expect(h.gold).toBeCloseTo(HARVEST_N * t.s.income);
    expect(h.zones.filter((z) => z.kind === 'dust').length).toBe(1); // harvest payouts dust too
    expect(killMul(h, h.enemy('mite', { d }))).toBeGreaterThanOrEqual(Math.min(CAP, TOLL));
  });
});

describe('limits: nothing can run away', () => {
  const splits: P[] = [];
  for (let a = 0; a <= 5; a++) for (let b = 0; a + b <= 5; b++) for (let c = 0; a + b + c <= 5; c++) splits.push([a, b, c]);

  test('every split of picks: one payout never becomes more than its Jackpot-multiplied amount, XP stays pegged, income never grows', () => {
    for (const p of splits) {
      const h = mk(13);
      const { t, d } = byLane(h, p);
      econ(h).waveGold = 50; econ(h).xpPerGold = 0.7; econ(h).hpPerGold = 2;
      for (let i = 0; i < SHOTS; i++) h.enemy('brute', { d: d + i * 0.3, hp: 1e15, armor: 0 });
      const income = t.s.income;
      let maxGold = 0, maxXp = 0;
      for (let w = 1; w <= 120; w++) {
        const g0 = h.gold, x0 = h.xp;
        const g = timer(h, t);
        clear(h, t, w); call(h, t, w + 1);
        h.step(0.25);
        const payouts = (payoutTimerStopped(t) ? 0 : 1) + (p[2] >= 2 ? HARVEST_N + HARVEST_CALL : 0);
        const v = treasuryView(t);
        // conservation: one payout's parts add up to its amount
        expect(v.last.gold + v.last.hired + v.last.tuition + v.last.wonder).toBeCloseTo(v.last.amount || 0, 6);
        expect(v.last.amount).toBeLessThanOrEqual(income * MAX_MUL + 1e-9);
        maxGold = Math.max(maxGold, (h.gold - g0) / Math.max(1, payouts));
        maxXp = Math.max(maxXp, (h.xp - x0) / Math.max(1, payouts));
        expect(g).toBeLessThanOrEqual(income * MAX_MUL + 1e-9);
      }
      expect(maxGold).toBeLessThanOrEqual(income * MAX_MUL + 1e-6);
      expect(maxXp).toBeLessThanOrEqual(TUI_RATIO * income * MAX_MUL * 0.7 + 1e-6);
      h.recompute();
      expect(t.s.income).toBe(income); // nothing a payout made fed back into the payout
      expect(h.epics).toBeLessThanOrEqual(120 * (1 + HARVEST_N + HARVEST_CALL)); // at most one Wonder per payout
    }
  });

  test('every split: kill gold from Treasury abilities never exceeds the gild cap per enemy (Shakedown, gild, volley, luck)', () => {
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
        expect(e.shakePaid).toBeLessThanOrEqual(SHAKE_MAX + 1e-9);
        let m: number;
        if (p[1] >= 1 && i % 3 === 0) {
          // killed by a volley
          const core = killMul(h, e);
          const g0 = h.gold;
          const paid = timer(h, t);
          h.flushDeaths();
          m = e.alive ? 0 : core + (h.gold - g0 - paid) / e.gold;
        } else m = killFor(h, e, gun);
        expect(m + e.shakePaid).toBeLessThanOrEqual(CAP + 1e-9);
        h.sweep();
      }
    }
  });

  test('Wonder prices grow geometrically, so epics per gold paid fall off', () => {
    const h = mk();
    const { t } = byLane(h, [0, 0, 5]);
    econ(h).waveGold = 10;
    const costs: number[] = [];
    for (let w = 1; w <= 20000 && costs.length < 4; w++) {
      const before = t.ab[AB_WONDERS];
      clear(h, t, w);
      if (t.ab[AB_WONDERS] > before) costs.push(t.ab[AB_WONDER_COST]);
    }
    expect(costs.length).toBe(4);
    for (let i = 1; i < costs.length; i++) expect(costs[i] / costs[i - 1]).toBeCloseTo(W_GROWTH);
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
    const p: P = [0, 1, 0];
    const { t } = byLane(h, p);
    timer(h, t);
    let v = treasuryView(t);
    expect(v.last.kind & PK_BANKED).toBeTruthy(); // nobody to hire against yet
    expect(v.last.gold).toBeCloseTo(frac(p).gold * t.s.income);
    expect(v.last.hired).toBeCloseTo(frac(p).hire * t.s.income);
    h.enemy('mite', { d: 4, hp: 1e12 });
    timer(h, t);
    v = treasuryView(t);
    expect(v.last.kind & PK_VOLLEY).toBeTruthy();
    expect(v.last.volleyDmg).toBeGreaterThan(0);
    expect(v.banked).toBe(0);
  });
});

// =====================================================================================================
// Real game: towers advanced with real picks, real waves, the core's own call sites.
// =====================================================================================================
type G = InstanceType<typeof Game>;
interface Inner { ctx: AbilityCtx; toll: Float32Array; lives: number; wave: number; kill(e: SimEnemy, src: SimTower | null): void }
const inner = (g: G) => g as unknown as Inner;

/** A buildable tile whose nearest lane point is within 1 tile, and the next free one after it. */
function laneSpots(g: G, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < ROWS && out.length < n; r++) for (let c = 0; c < COLS && out.length < n; c++) {
    if (!g.canBuild(c, r)) continue;
    const d = dAt(g, c + 0.5, r + 0.5);
    const p = g.path.at(d, 0, { x: 0, y: 0, hx: 0, hy: 1 });
    if (Math.hypot(p.x - c - 0.5, p.y - r - 0.5) <= 1.01) out.push([c, r]);
  }
  return out;
}
/** A Treasury at a lane spot, advanced to Future with the given picks (one path letter per pick). */
function realTreasury(g: G, picks: (0 | 1 | 2)[], at?: [number, number]): SimTower {
  const [c, r] = at ?? laneSpots(g, 1)[0];
  const t = g.build('treasury', c, r)!;
  expect(t).not.toBeNull();
  advanceTo(g, t, picks.length, (_t, i) => picks[i]);
  return t as SimTower;
}
/** A free tile within Patron/Paymaster reach (1.8) of t. */
function neighbour(g: G, t: SimTower): [number, number] {
  for (let r = t.r - 1; r <= t.r + 1; r++) for (let c = t.c - 1; c <= t.c + 1; c++) if (g.canBuild(c, r)) return [c, r];
  throw new Error('no free neighbour');
}
function counts(picks: (0 | 1 | 2)[]): P { const p: P = [0, 0, 0]; for (const x of picks) p[x]++; return p; }
function stationary(g: G, type: Parameters<G['spawnAt']>[0], d: number, wave = 1): SimEnemy {
  const e = g.spawnAt(type, d, 0, wave) as SimEnemy;
  e.speed = 0;
  return e;
}

describe('real game', () => {
  test('Toll 5 (The Gold Rush): a permanent road slows and gilds; kills on it pay road gild x toll, up to the cap', () => {
    const g = rich();
    const t = realTreasury(g, [0, 0, 0, 0, 0]);
    expect(t.paths).toEqual([5, 0, 0]);
    run(g, 0.3);
    const road = g.zones.find((z) => z.kind === 'road');
    expect(road).toBeDefined();
    expect(road!.until).toBe(Infinity);
    const d = dAt(g, t.x, t.y);
    const e = stationary(g, 'mite', d);
    run(g, 0.5);
    expect(e.slow).toBeCloseTo(ROAD_SLOW);
    expect(e.gilded).toBeCloseTo(ROAD_GILD);
    // kill it with a shooter next door; the gold it pays against its base kill gold
    const spot = laneSpots(g, 3).find(([c, r]) => c !== t.c || r !== t.r)!;
    const base = e.gold * g.mods.gold * (1 + g.bounty);
    const g0 = g.gold;
    g.build('shooter', spot[0], spot[1]);
    const spent = g0 - g.gold;
    let guard = 0;
    while (e.alive && guard++ < 600) g.step(1 / 60);
    expect(e.alive).toBe(false);
    const ratio = (g.gold - g0 + spent) / base;
    expect(ratio).toBeGreaterThanOrEqual(Math.min(CAP, (1 + ROAD_GILD) * TOLL) - 1e-6);
    expect(ratio).toBeLessThanOrEqual(CAP + 1e-6); // Lucky Strike may raise it to the cap
  });

  test('Mercenaries 5 (Private Army): no payout gold, real volleys kill in real waves', () => {
    const g = rich();
    inner(g).lives = 1e9;
    const t = realTreasury(g, [1, 1, 1, 1, 1]);
    expect(t.paths).toEqual([0, 5, 0]);
    g.start();
    run(g, 40);
    const v = treasuryView(t);
    expect(v.total.payouts).toBeGreaterThan(3);
    expect(v.total.gold).toBe(0);
    expect(v.total.hired).toBeGreaterThan(0);
    expect(t.dealt).toBeGreaterThan(0);
    expect(t.kills).toBeGreaterThan(0);
  });

  test('Patron 5 (Wonder of the World): cheaper neighbour ages, no timer, harvests build Wonders that queue epics, XP flows', () => {
    const g = rich();
    inner(g).lives = 1e9;
    const t = realTreasury(g, [2, 2, 2, 2, 2]);
    expect(t.paths).toEqual([0, 0, 5]);
    expect(t.s.rate).toBe(0);
    expect(g.familyView(t).timerStopped).toBe(true);
    const ns = neighbour(g, t);
    const n = g.build('shooter', ns[0], ns[1])!;
    g.upgrade(n, 0, 5);
    const q = g.advanceQuote(n);
    expect(q.ready).toBe(true);
    expect(q.cost).toBeCloseTo(q.fullCost * PATRON_MUL, 0);
    const tq = g.advanceQuote(t);
    expect(tq.cost).toBe(tq.fullCost); // never its own
    const xp0 = g.xp + g.level * 1e9;
    const epic0 = g.pendingEpic;
    g.start();
    for (let i = 0; i < 60 * 300 && t.ab[AB_WONDERS] < 1; i++) { g.step(1 / 60); if (g.canCall) g.callWave(); }
    expect(t.ab[AB_WONDERS]).toBeGreaterThanOrEqual(1);
    expect(g.pendingEpic).toBeGreaterThan(epic0);
    expect(treasuryView(t).total.gold).toBe(0);
    expect(g.xp + g.level * 1e9).toBeGreaterThan(xp0);
  });

  test('The Mercenary Company (Mercenaries 3 + Toll 2): gold and hire shares, exploding hunting volleys, dust on the lane', () => {
    const g = rich();
    inner(g).lives = 1e9;
    const picks: (0 | 1 | 2)[] = [1, 1, 1, 0, 0];
    const t = realTreasury(g, picks);
    expect(t.paths).toEqual(counts(picks));
    g.start();
    run(g, 30);
    const v = treasuryView(t);
    expect(v.split.gold).toBeCloseTo(frac(t.paths as P).gold);
    expect(v.split.mercenaries).toBeCloseTo(frac(t.paths as P).hire);
    expect(g.familyView(t).payout).toEqual(payoutSplit(t)); // the panel shows what the module does
    expect(v.total.gold).toBeGreaterThan(0);
    expect(v.total.volleyDmg).toBeGreaterThan(0);
    expect(t.dealt).toBeGreaterThan(0);
    expect(g.zones.some((z) => z.kind === 'dust') || v.last.kind !== 0).toBe(true);
  });

  test('mixed build (Toll 1, Mercenaries 2, Patron 2): Harvest pays volleys and gold on clears, tolls on kills', () => {
    const g = rich();
    inner(g).lives = 1e9;
    const picks: (0 | 1 | 2)[] = [2, 1, 2, 1, 0];
    const t = realTreasury(g, picks);
    expect(t.paths).toEqual([1, 2, 2]);
    expect(t.s.rate).toBe(0);
    g.start();
    for (let i = 0; i < 60 * 120; i++) { g.step(1 / 60); if (g.canCall) g.callWave(); }
    const v = treasuryView(t);
    expect(v.total.payouts % 1).toBe(0);
    expect(v.total.payouts).toBeGreaterThanOrEqual(HARVEST_N);
    expect(v.total.gold).toBeGreaterThan(0);
    expect(v.total.hired).toBeGreaterThan(0);
    expect(inner(g).toll.some((x) => x > 1)).toBe(true);
  });

  test('limits under a real crowd: volley shots stay under the per-shot hit cap; at the live cap the road gilds but does not slow', () => {
    const g = rich();
    const t = realTreasury(g, [0, 0, 0, 0, 0]);
    run(g, 0.3);
    const d = dAt(g, t.x, t.y);
    for (let i = 0; i < 460; i++) stationary(g, 'mite', d + (i % 10) * 0.05, 1);
    run(g, 0.6);
    const near = g.enemies.filter((e) => Math.abs(e.d - d) < 0.5);
    expect(near.length).toBeGreaterThan(0);
    for (const e of near) { expect(e.slow).toBe(0); expect(e.gilded).toBeGreaterThan(0); }
    // hits per volley shot, counted at the core's hurt
    const h = rich();
    const m = realTreasury(h, [1, 1, 1, 1, 1]);
    const c = inner(h).ctx as unknown as { hurt: AbilityCtx['hurt']; beginShot: AbilityCtx['beginShot'] };
    let shot = 0, maxHits = 0;
    const hurt = c.hurt, begin = c.beginShot;
    c.beginShot = (x) => { if (x === m) shot = 0; return begin(x); };
    c.hurt = (e, dmg, src, flags) => { if (src === m) { shot++; maxHits = Math.max(maxHits, shot); } return hurt(e, dmg, src, flags); };
    for (let i = 0; i < 300; i++) h.spawnAt('brute', 12, 0, 120).speed = 0;
    h.start();
    run(h, 12);
    expect(treasuryView(m).total.payouts).toBeGreaterThan(0);
    expect(maxHits).toBeGreaterThan(1);
    expect(maxHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('pick sheet: the converter cards say what a payout then becomes (alone and with the other converter)', () => {
    for (const plan of [[] as (0 | 1 | 2)[], [2, 2, 2] as (0 | 1 | 2)[], [1, 2, 2] as (0 | 1 | 2)[]]) {
      const g = rich();
      const t = g.build('treasury', ...laneSpots(g, 1)[0])! as SimTower;
      advanceTo(g, t, plan.length, (_t, i) => plan[i]);
      g.upgrade(t, 0, 5 - t.ageUps);
      const cards = g.pickOffer(t, true);
      for (const c of cards) expect(c.numbers).not.toContain('?');
      // the Mercenaries card when it is offered, else the Tuition card
      const k = cards[1].tierId === 'treasury.mercenaries.1' ? 1 : cards[2].tierId === 'treasury.patron.3' ? 2 : -1;
      expect(k).toBeGreaterThan(0);
      const card = cards[k];
      g.advance(t, k as 1 | 2);
      const inc = t.s.income;
      const f = frac(t.paths as P);
      expect(card.numbers).toContain(fmtNum(inc));
      expect(card.numbers).toContain(fmtNum(f.gold * inc));
      expect(inner(g).ctx.payout(t, inc)).toBeCloseTo(f.gold * inc);
      expect(g.familyView(t).payout).toEqual(payoutSplit(t));
    }
  });

  test('pick sheet: every Treasury card renders, and the cards that quote numbers quote the current data', () => {
    const lines: Partial<Record<string, string>> = {};
    for (const p of [0, 1, 2] as const) {
      const g = rich();
      const t = g.build('treasury', ...laneSpots(g, 1)[0])! as SimTower;
      for (let k = 0; k < 5; k++) {
        g.upgrade(t, 0, 5 - t.ageUps);
        const c = g.pickOffer(t, true)[p];
        expect(c.numbers).not.toContain('?');
        lines[c.tierId!] = c.numbers;
        g.advance(t, p);
      }
    }
    const pct = (v: number) => `${Math.round(v * 100)}%`;
    const has = (id: string, ...parts: string[]) => { for (const x of parts) expect(lines[id]).toContain(x); };
    has('treasury.toll.1', fmtNum(num('treasury.toll.1', 'radius')) + ' tiles', 'x' + fmtNum(TOLL));
    has('treasury.toll.2', pct(DUST_SLOW), pct(DUST_GILD));
    has('treasury.toll.3', 'x' + fmtNum(1 + SHAKE_MAX));
    has('treasury.toll.4', `1 in ${Math.round(1 / LUCKY_CH)}`, 'x' + fmtNum(Math.min(CAP, LUCKY_MUL)));
    has('treasury.toll.5', pct(ROAD_SLOW), pct(ROAD_GILD));
    has('treasury.mercenaries.2', `${HUNTED} shots`);
    has('treasury.mercenaries.3', fmtNum(num('treasury.mercenaries.3', 'radius')), pct(num('treasury.mercenaries.3', 'blast_share')));
    has('treasury.mercenaries.4', 'x' + fmtNum(PAY_MUL));
    const f1 = frac([0, 1, 0]), f5 = frac([0, 5, 0]);
    has('treasury.mercenaries.5', 'x' + fmtNum((ARMY_RATIO * f5.hire) / (MERC_RATIO * f1.hire)), '→ ' + fmtNum(f5.gold));
    has('treasury.patron.1', pct(1 - PATRON_MUL));
    has('treasury.patron.2', `${HARVEST_N} payouts`, `+${HARVEST_CALL}`);
    has('treasury.patron.4', 'x' + String(Math.round((JP_LOW * (1 - JP_CH) + JP_HIGH * JP_CH) * 10) / 10)); // the card rounds
  });
});

describe('real game: nothing runs away over long runs', () => {
  const builds: [string, (0 | 1 | 2)[]][] = [
    ['Toll 5', [0, 0, 0, 0, 0]], ['Mercenaries 5', [1, 1, 1, 1, 1]], ['Patron 5', [2, 2, 2, 2, 2]],
    ['Mercenary Company', [1, 1, 1, 0, 0]], ['Toll 3 + Patron 2', [0, 0, 0, 2, 2]], ['Patron 3 + Mercenaries 2', [2, 2, 2, 1, 1]],
    ['Jackpot + Mercenaries', [2, 2, 2, 2, 1]], ['Toll 4 + Mercenaries 1', [0, 0, 0, 0, 1]],
  ];
  for (const [name, picks] of builds) {
    test(`${name}: payouts stay within the Jackpot maximum of income, XP pegged, kill gold within the gild cap, income unchanged`, () => {
      const g = rich({ seed: 5 });
      const I = inner(g);
      I.lives = 1e9;
      const spots = laneSpots(g, 4);
      const t = realTreasury(g, picks, spots[0]);
      realTreasury(g, picks, spots[1]); // a second one overlapping (strongest wins, no stacking)
      for (const s of spots.slice(2)) { const x = g.build('shooter', s[0], s[1])!; advanceTo(g, x, 5, () => 0); }
      const income = t.s.income;
      I.wave = 120; // high world age, tanky crowded lane
      let sumBase = 0, sumCore = 0, maxXpPG = 0, over = 0;
      const kill = I.kill.bind(g);
      I.kill = (e, src) => {
        const base = e.gold * g.mods.gold * (1 + g.bounty);
        const toll = e.x >= 0 && e.y >= 0 && e.x < COLS && e.y < ROWS ? I.toll[(e.y | 0) * COLS + (e.x | 0)] : 1;
        const m = St.killGoldMul(e, toll, g.time);
        sumBase += base; sumCore += base * m;
        if (m + e.shakePaid > CAP + 1e-9) over++;
        kill(e, src);
      };
      g.start();
      for (let i = 0; i < 60 * 240; i++) {
        g.step(1 / 60);
        if (g.canCall && g.enemies.length < 400) g.callWave();
        maxXpPG = Math.max(maxXpPG, I.ctx.xpPerGold);
        if (i % 60 === 0) for (const e of g.enemies) expect((e as SimEnemy).shakePaid).toBeLessThanOrEqual(SHAKE_MAX + 1e-9);
      }
      const v = treasuryView(t);
      expect(v.total.payouts).toBeGreaterThan(0);
      const parts = v.total.gold + v.total.hired + v.total.wonder;
      expect(parts).toBeLessThanOrEqual(v.total.payouts * income * MAX_MUL + 1e-6);
      expect(v.total.xp).toBeLessThanOrEqual(v.total.payouts * TUI_RATIO * income * MAX_MUL * maxXpPG + 1e-6);
      let bonus = 0;
      for (const x of g.towers) if (x.type === 'treasury') bonus += treasuryView(x).total.killBonus;
      expect(sumCore + bonus).toBeLessThanOrEqual(CAP * sumBase + 1e-6);
      expect(over).toBe(0);
      (g as unknown as { recompute(): void }).recompute();
      expect(t.s.income).toBe(income);
      expect(g.wave).toBeGreaterThan(125);
    }, 60000);
  }
});

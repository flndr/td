// Shooter abilities (src/abilities/shooter.ts): behaviour tests per tier through the harness, then the real Game.
// Every tier number comes from the generated data through num(), and enemy positions are derived from those
// numbers, so the tests hold through balance passes. Shared limits come from statuses.ts / api.ts.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { num } from '../src/abilities/define';
import { shooter } from '../src/abilities/shooter';
import { F_CRIT, F_DOT, MAX_MULTI, PCT_HIT_MUL, type SimEnemy, type SimTower } from '../src/abilities/api';
import * as St from '../src/abilities/statuses';
import { BURN_CAP_PER_HIT } from '../src/abilities/statuses';
import { TM_SPUN } from '../src/data/marks';
import { MAX_SLOW, SCENERY_TILES } from '../src/config';
import type { Game } from '../src/game';
import type { PathIx, Tower } from '../src/types';
import { fireSound, recorder, rich, run, type Rec } from './helpers';
import { spots } from '../scripts/bots';
import { AGES } from '../src/audio-map';
import { fmtNum } from '../src/abilities/cards';
import { TIERS, type TierId } from '../src/data/abilities';

const N = {
  v1: num('shooter.volley.1', 'extra_targets'), v2: num('shooter.volley.2', 'extra_targets'),
  ricoR: num('shooter.volley.3', 'bounce_range'), ricoMax: num('shooter.volley.3', 'max_bounces'),
  fragN: num('shooter.volley.4', 'fragments'), fragR: num('shooter.volley.4', 'radius'), fragShare: num('shooter.volley.4', 'damage_share'),
  barEvery: num('shooter.volley.5', 'every'), barMax: num('shooter.volley.5', 'max_targets'),
  hailRange: num('shooter.hailstorm.1', 'range_mul'), hailRate: num('shooter.hailstorm.1', 'rate_mul'),
  wuPer: num('shooter.hailstorm.2', 'per_second'), wuMax: num('shooter.hailstorm.2', 'max'), wuReset: num('shooter.hailstorm.2', 'reset_after'),
  shStep: num('shooter.hailstorm.3', 'cracked_per_hit'), shCap: num('shooter.hailstorm.3', 'cracked_cap'),
  shTime: num('shooter.hailstorm.3', 'duration'), shShield: num('shooter.hailstorm.3', 'shield_mul'),
  shExp: (TIERS['shooter.hailstorm.3'].numbers as Record<string, unknown>).exposed as number ?? 0.1, // module default until in the data
  ffStep: num('shooter.hailstorm.4', 'per_hit'), ffMax: num('shooter.hailstorm.4', 'max'),
  fsMax: num('shooter.hailstorm.5', 'windup_max'), fsBurn: num('shooter.hailstorm.5', 'burn_share'),
  eagleRange: num('shooter.longshot.1', 'range_mul'), eagleRate: num('shooter.longshot.1', 'rate_mul'),
  pN: num('shooter.longshot.2', 'pierce'), pL: num('shooter.longshot.2', 'length'), pD: num('shooter.longshot.2', 'damage'),
  pinSlow: num('shooter.longshot.3', 'slow'), pinTime: num('shooter.longshot.3', 'slow_time'), pinCrit: num('shooter.longshot.3', 'crit_bonus'),
  dN: num('shooter.longshot.4', 'pierce'), dL: num('shooter.longshot.4', 'length'), dD: num('shooter.longshot.4', 'damage'),
  gEvery: num('shooter.longshot.5', 'every'), gMul: num('shooter.longshot.5', 'damage_mul'), gFall: num('shooter.longshot.5', 'falloff_from'),
};
const FOCUS_N = Math.ceil(N.ffMax / N.ffStep - 1e-9);   // hits in a row to the Focus Fire cap
const HIT_CAP = 48;                              // hits per shot (api.ts canHit)
const BOSS_SLOW = 0.5;                           // statuses.slow default boss factor
const T1 = 1 + N.v1, T2 = 1 + N.v2;              // targets per shot with Double / Triple Shot
/** Side shots: the share of a shot the targets added by the Volley tiers take (the main target takes it all). */
const SIDE_SHOT = (TIERS['shooter.volley.1'].numbers as Record<string, unknown>).side_damage as number ?? 1;

// Geometry (src/path.ts): the lane runs straight along y = 2.5 from x = 2.39 (d = 4) to x = 7.89 (d = 9.5).
// A tower at tile [5, 1] stands one tile above that run (base range covers about d 4.9 .. 9.3); a tower at
// [0, 2] looks straight down it. None of the tiles used is scenery.
const ABOVE: [number, number] = [5, 1];
const END: [number, number] = [0, 2];
const SIDE: [number, number] = [1, 1];
const SIDE2: [number, number] = [1, 2];

function damaged(es: SimEnemy[]): number { return es.filter((e) => e.hp < e.maxHp).length; }
function mites(h: Harness, ds: number[], hp = 1000): SimEnemy[] { return ds.map((d) => h.enemy('mite', { d, hp })); }
function lost(e: SimEnemy): number { return e.maxHp - e.hp; }
function range(n: number, from: number, step: number): number[] { return Array.from({ length: n }, (_, i) => from + i * step); }
/** Fire every step for `seconds`, running step hooks (a tower firing as fast as the harness allows). */
function spin(h: Harness, t: SimTower, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) { h.step(1 / 60); h.fire(t); }
}

test('no fixed tile used by these tests is scenery', () => {
  for (const [c, r] of [ABOVE, END, SIDE, SIDE2, [4, 3]]) expect(SCENERY_TILES.some(([a, b]) => a === c && b === r)).toBe(false);
});

describe('A. Volley', () => {
  test('Double Shot: extra targets, each a side shot at the data\'s share', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [1, 0, 0], at: ABOVE });
    expect(t.s.multi).toBe(N.v1);
    const es = mites(h, range(T1 + 1, 6, 0.4));
    h.fire(t);
    expect(damaged(es)).toBe(T1);
    const hit = es.filter((e) => e.hp < e.maxHp).map(lost).sort((x, y) => y - x);
    expect(hit[0]).toBeCloseTo(t.s.dmg); // the main target: a full shot
    for (const v of hit.slice(1)) expect(v).toBeCloseTo(t.s.dmg * SIDE_SHOT);
  });

  test('Triple Shot: more targets; spare shots go into a lone target', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [2, 0, 0], at: ABOVE });
    expect(t.s.multi).toBe(N.v2);
    const [e] = mites(h, [7]);
    h.fire(t);
    expect(lost(e)).toBeCloseTo((1 + N.v2 * SIDE_SHOT) * t.s.dmg); // a full shot and the spare side shots
    const h2 = harness();
    const t2 = h2.tower('shooter', { paths: [2, 0, 0], at: ABOVE });
    const es = mites(h2, [6, 7]);
    h2.fire(t2);
    expect(lost(es[1])).toBeCloseTo((1 + (N.v2 - 1) * SIDE_SHOT) * t2.s.dmg); // main target: its full shot and the spare side shot
    expect(lost(es[0])).toBeCloseTo(SIDE_SHOT * t2.s.dmg); // the second enemy: a side shot
  });

  test('Double/Triple Shot respect MAX_MULTI', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [2, 0, 0], at: ABOVE });
    const s = { ...t.s, multi: MAX_MULTI - 1 };
    shooter.paths[0][0].hooks.stats!(t, s, h.ctx);
    shooter.paths[0][1].hooks.stats!(t, s, h.ctx);
    expect(s.multi).toBe(MAX_MULTI);
  });

  // a packed row inside the bounce range, starting at the front of the tower's range
  const gap = () => Math.min(0.4, N.ricoR * 0.3);
  test('Ricochet: crits bounce up to the per-shot limit, never onto an enemy already hit, not without crits', () => {
    const n = T2 + N.ricoMax + 2;
    const ds = range(n, 9.2 - (n - 1) * gap(), gap());
    const h = harness();
    const t = h.tower('shooter', { paths: [3, 0, 0], at: ABOVE });
    t.s.crit = 1;
    const es = mites(h, ds);
    h.fire(t);
    expect(damaged(es)).toBe(T2 + N.ricoMax);
    expect(h.fx.count('ability_shooter.volley.3')).toBeGreaterThan(0);
    // no crits: no bounces
    const h2 = harness();
    const t2 = h2.tower('shooter', { paths: [3, 0, 0], at: ABOVE });
    const es2 = mites(h2, ds);
    h2.fire(t2);
    expect(damaged(es2)).toBe(T2);
    // nothing within the bounce range: no bounce
    const h3 = harness();
    const t3 = h3.tower('shooter', { paths: [3, 0, 0], at: ABOVE });
    t3.s.crit = 1;
    const lone = mites(h3, [9]);
    const far = mites(h3, [9 - N.ricoR - 0.3]);
    h3.fire(t3);
    expect(lost(lone[0])).toBeGreaterThan(0);
    expect(lost(far[0])).toBeGreaterThan(0); // hit as another main target, not as a bounce
    expect(h3.fx.count('ability_shooter.volley.3')).toBe(0);
  });

  test('Ricochet: bounces are secondary hits (F_NOHOOK): per-hit tiers do not run on them', () => {
    const h = harness();
    // more than five picks, only to put a per-hit tier (Shred) next to Ricochet
    const t = h.tower('shooter', { paths: [3, 3, 0], at: ABOVE });
    t.s.crit = 1;
    const n = T2 + N.ricoMax;
    const es = mites(h, range(n, 9.2 - (n - 1) * gap(), gap()));
    h.fire(t);
    const hit = es.filter((e) => e.hp < e.maxHp);
    expect(hit.length).toBe(n);
    expect(hit.filter((e) => St.isCracked(e, h.ctx.time)).length).toBe(T2);
  });

  test('Lawnmower (Volley 3 + Hailstorm 2): more targets, bouncing crits, rate climbing to its cap', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [3, 2, 0], at: ABOVE });
    t.s.crit = 0.5;
    mites(h, range(7, 5.5, 0.5), 1e9);
    spin(h, t, N.wuMax / N.wuPer + 1);
    expect(t.dynRate).toBeCloseTo(1 + N.wuMax);
    expect(h.fx.count('ability_shooter.volley.3')).toBeGreaterThan(0);
  });

  test('Shrapnel: a kill bursts into fragments on the nearest enemies within its radius: a share of the victim\'s max health, capped', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [4, 0, 0], at: ABOVE });
    expect(t.hk.listensDeaths).toBe(true);
    const cap = PCT_HIT_MUL * t.s.dmg;
    // a small victim: share x its max health, under the cap
    const smallHp = (cap / N.fragShare) * 0.5;
    const [victim] = mites(h, [6], smallHp);
    const near = mites(h, range(N.fragN, 6 + N.fragR / (N.fragN + 1), N.fragR / (N.fragN + 1)), 1e9);
    const extra = mites(h, [6 + N.fragR * 0.99], 1e9); // inside the radius, but not among the nearest
    const outside = mites(h, [6 - N.fragR - 0.2], 1e9);
    h.hit(t, victim, smallHp * 2, 0);
    expect(victim.alive).toBe(false);
    h.flushDeaths();
    for (const e of near) expect(lost(e)).toBeCloseTo(N.fragShare * smallHp);
    expect(lost(extra[0])).toBe(0);
    expect(lost(outside[0])).toBe(0);
    expect(h.fx.count('ability_shooter.volley.4')).toBe(1);
    h.flushDeaths(); // a second delivery of the same death pays nothing
    for (const e of near) expect(lost(e)).toBeCloseTo(N.fragShare * smallHp);
    // a big victim: the fragments stop at PCT_HIT_MUL x the tower's own hit, however big it was
    const g0 = harness();
    const t0 = g0.tower('shooter', { paths: [4, 0, 0], at: ABOVE });
    const [big] = mites(g0, [6], (cap / N.fragShare) * 50);
    const by = mites(g0, [6 + N.fragR * 0.5], 1e12);
    g0.hit(t0, big, big.maxHp * 2, 0);
    g0.flushDeaths();
    expect(lost(by[0])).toBeCloseTo(PCT_HIT_MUL * t0.s.dmg);

    // fragment kills make no more fragments
    const g = harness();
    const t2 = g.tower('shooter', { paths: [4, 0, 0], at: ABOVE });
    const [v2] = mites(g, [6], 1);
    const weak = mites(g, [6 + N.fragR * 0.5], N.fragShare * 1e-3);
    const beyond = mites(g, [6 + N.fragR * 1.3], 1000); // within reach of the weak one, not of the victim
    g.hit(t2, v2, 10, 0);
    g.flushDeaths();
    expect(weak[0].alive).toBe(false);
    g.flushDeaths();
    g.flushDeaths();
    expect(lost(beyond[0])).toBe(0);
  });

  test('Barrage: every Nth shot hits every enemy in range up to its cap; pips count the shots', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [5, 0, 0], at: ABOVE });
    const n = N.barMax + 6;
    const es = mites(h, range(n, 5.0, 4.2 / n), 1e6);
    for (let i = 0; i < N.barEvery - 1; i++) h.fire(t);
    expect(t.pips).toBe(N.barEvery - 1);
    expect(t.pipsMax).toBe(N.barEvery);
    expect(h.fx.count('ability_shooter.volley.5')).toBe(0);
    const before = es.map((e) => e.hp);
    h.fire(t);
    const hitNow = es.filter((e, i) => e.hp < before[i]).length;
    expect(hitNow).toBe(Math.min(N.barMax, HIT_CAP));
    expect(h.fx.count('ability_shooter.volley.5')).toBe(1);
    expect(t.pips).toBe(0);
  });

  test('Barrage: free shots count toward the counter', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [5, 0, 0], at: ABOVE });
    mites(h, [6, 7]);
    h.fire(t);
    for (const f of t.hk.shot!) f(t, true, h.ctx); // a free shot's shot hooks (the core calls them with free = true)
    expect(t.pips).toBe(2 % N.barEvery);
  });
});

describe('B. Hailstorm', () => {
  test('Hailstorm: range and fire rate multipliers from the data, damage unchanged', () => {
    const h = harness();
    const base = h.tower('shooter', { at: SIDE });
    const t = h.tower('shooter', { paths: [0, 1, 0], at: ABOVE });
    expect(t.s.range / base.s.range).toBeCloseTo(N.hailRange);
    expect(t.s.rate / base.s.rate).toBeCloseTo(N.hailRate);
    expect(t.s.dmg).toBeCloseTo(base.s.dmg);
  });

  test('Wind-Up: rate climbs while firing up to its cap, resets after the idle time; dynRate written <= 4 Hz', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 2, 0], at: ABOVE });
    const [e] = mites(h, [7], 1e9);
    spin(h, t, 1);
    expect(t.dynRate).toBeGreaterThan(1);
    expect(t.dynRate).toBeLessThanOrEqual(1 + Math.min(N.wuMax, N.wuPer) + 1e-9);
    let changes = 0, last = t.dynRate;
    for (let i = 0; i < 60; i++) { h.step(1 / 60); h.fire(t); if (t.dynRate !== last) { changes++; last = t.dynRate; } }
    expect(changes).toBeLessThanOrEqual(5);
    spin(h, t, N.wuMax / N.wuPer + 1);
    expect(t.dynRate).toBeCloseTo(1 + N.wuMax);
    expect(t.meter).toBeCloseTo(1);
    // no target: keeps spinning until the idle time has passed, then resets
    e.alive = false;
    h.step(N.wuReset * 0.6);
    expect(t.dynRate).toBeCloseTo(1 + N.wuMax);
    h.step(N.wuReset * 0.5);
    expect(t.dynRate).toBe(1);
    expect(t.meter).toBe(0);
  });

  test('Shred: Cracked rises per hit up to its cap, ends after its time; shield damage multiplied', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 3, 0], at: ABOVE });
    const e = h.enemy('brute', { d: 7, hp: 1e6, armor: 2 });
    h.hit(t, e, 3);
    expect(e.cracked).toBeCloseTo(N.shStep);
    expect(St.exposedMul(e, h.ctx.time)).toBe(1);           // not Exposed below the cap
    for (let i = 0; i < Math.ceil(N.shCap / N.shStep) + 5; i++) h.hit(t, e, 3);
    expect(e.cracked).toBeCloseTo(Math.min(N.shCap, St.CRACKED_CAP));
    expect(St.exposedMul(e, h.ctx.time)).toBeCloseTo(1 + N.shExp); // at the cap: Exposed too
    h.ctx.time += N.shTime * 0.5;
    expect(St.exposedMul(e, h.ctx.time)).toBeCloseTo(1 + N.shExp);
    expect(St.armorNow(e, h.ctx.time)).toBeCloseTo(2 * (1 - N.shCap));
    h.ctx.time += N.shTime + 0.1;
    expect(St.isCracked(e, h.ctx.time)).toBe(false);
    // shields: a small hit on a big shield
    const s0 = h.tower('shooter', { paths: [0, 2, 0], at: SIDE });
    const w1 = h.enemy('shield', { d: 7, hp: 1000 });
    const w2 = h.enemy('shield', { d: 7, hp: 1000 });
    h.hit(s0, w1, 5);
    h.hit(t, w2, 5);
    expect(w1.maxShield - w1.shield).toBeCloseTo(5);
    expect(w2.maxShield - w2.shield).toBeCloseTo(5 * N.shShield);
    // a hit bigger than the shield can take: the shield takes all of it, the rest goes on at x1
    const w3 = h.enemy('shield', { d: 7, hp: 10 });
    const sh = w3.shield;
    h.hit(t, w3, sh / N.shShield + 2);
    expect(w3.shield).toBeCloseTo(0);
    expect(lost(w3)).toBeCloseTo(2);
  });

  test('Focus Fire: more damage per hit in a row on the same main target up to its cap; resets on a switch; extras get half', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 4, 0], at: ABOVE });
    const [e] = mites(h, [7], 1e12);
    let prev = e.hp;
    const per: number[] = [];
    // per-shot damage with the Exposed that Shred (owned on this path) adds at its cap divided out
    for (let i = 0; i < FOCUS_N + 20; i++) { const x = St.exposedMul(e, h.ctx.time); h.fire(t); per.push((prev - e.hp) / x); prev = e.hp; }
    expect(per[0]).toBeCloseTo(t.s.dmg);
    expect(per[1]).toBeCloseTo(t.s.dmg * (1 + N.ffStep));
    expect(per[per.length - 1]).toBeCloseTo(t.s.dmg * (1 + N.ffMax));
    expect(per[per.length - 2]).toBeCloseTo(t.s.dmg * (1 + N.ffMax));
    expect(h.fx.count('ability_shooter.hailstorm.4')).toBeGreaterThan(0);
    // a new main target (further along) resets it
    const [f] = mites(h, [8], 1e9);
    h.fire(t);
    expect(lost(f)).toBeCloseTo(t.s.dmg);
    // extra targets: half the bonus
    const g = harness();
    const t2 = g.tower('shooter', { paths: [1, 4, 0], at: ABOVE });
    const [a, b] = mites(g, [8, 7], 1e12);
    const k = Math.floor(FOCUS_N / 2);
    for (let i = 0; i < k; i++) g.fire(t2);
    const ha = a.hp, hb = b.hp, xa = St.exposedMul(a, g.ctx.time), xb = St.exposedMul(b, g.ctx.time);
    g.fire(t2); // k in a row before this shot
    expect((ha - a.hp) / xa).toBeCloseTo(t2.s.dmg * (1 + N.ffStep * k));
    expect((hb - b.hp) / xb).toBeCloseTo(t2.s.dmg * SIDE_SHOT * (1 + N.ffStep * k / 2)); // (b is Double Shot's side target)
  });

  test('Firestorm: Wind-Up to its higher cap; Burning only at full spin, a share of the hit per second', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 5, 0], at: ABOVE });
    const [e] = mites(h, [7], 1e15);
    spin(h, t, (N.fsMax / N.wuPer) * 0.5);
    expect(St.isBurning(e, h.ctx.time)).toBe(false);
    expect(t.marks & TM_SPUN).toBe(0);
    spin(h, t, N.fsMax / N.wuPer + 1);
    expect(t.dynRate).toBeCloseTo(1 + N.fsMax);
    expect(t.marks & TM_SPUN).toBeTruthy();
    expect(St.isBurning(e, h.ctx.time)).toBe(true);
    expect(e.burnSrc).toBe(t);
    // the last hit was at the Focus Fire cap; burn = share of it, within the per-source cap
    const hit = t.s.dmg * (1 + N.ffMax) * St.exposedMul(e, h.ctx.time); // taken, with Shred's Exposed at its cap
    expect(e.burn).toBeCloseTo(Math.min(N.fsBurn, BURN_CAP_PER_HIT) * hit);
  });
});

describe('C. Longshot', () => {
  test('Eagle Eye: range and rate multipliers from the data', () => {
    const h = harness();
    const base = h.tower('shooter', { at: SIDE });
    const t = h.tower('shooter', { paths: [0, 0, 1], at: ABOVE });
    expect(t.s.range / base.s.range).toBeCloseTo(N.eagleRange);
    expect(t.s.rate / base.s.rate).toBeCloseTo(N.eagleRate);
  });

  test('Hailstorm + Eagle Eye together multiply', () => {
    const h = harness();
    const base = h.tower('shooter', { at: SIDE });
    const t = h.tower('shooter', { paths: [0, 1, 1], at: ABOVE });
    expect(t.s.range / base.s.range).toBeCloseTo(N.hailRange * N.eagleRange);
    expect(t.s.rate / base.s.rate).toBeCloseTo(N.hailRate * N.eagleRate);
    const u = h.tower('shooter', { paths: [0, 2, 3], at: SIDE2 }); // and with Wind-Up and Pinning on top
    expect(u.s.range / base.s.range).toBeCloseTo(N.hailRange * N.eagleRange);
  });

  /** Main target at d 4.5 (the only one in reach from END with 'last'), `n` enemies spread behind it within
   *  `len`, then one more inside `len` past the count, and one beyond `len`. */
  function pierceRow(h: Harness, n: number, len: number) {
    const main = h.enemy('brute', { d: 4.5, hp: 1000, armor: 3 });
    const behind = mites(h, range(n, 4.5 + len / (n + 2), len / (n + 2)));
    const spare = mites(h, [4.5 + len * 0.97]);
    const far = mites(h, [4.5 + len + 0.4]);
    return { main, behind, spare: spare[0], far: far[0] };
  }

  test('Piercing: the enemies right behind the target, within its length, take its share', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 2], at: END, mode: 'last' });
    const r = pierceRow(h, N.pN, N.pL);
    const off = mites(h, [4.5 + N.pL / 2], 1000);
    off[0].y += 0.6; // off the line
    h.fire(t);
    expect(lost(r.main)).toBeGreaterThan(0);
    for (const e of r.behind) expect(lost(e)).toBeCloseTo(N.pD * t.s.dmg);
    expect(lost(r.spare)).toBe(0);
    expect(lost(r.far)).toBe(0);
    expect(lost(off[0])).toBe(0);
  });

  test('Pinning Fire: hits slow (bosses less); extra crit on Slowed; nothing at the live cap', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 3], at: ABOVE });
    const e = h.enemy('mite', { d: 7, hp: 1e6 });
    h.hit(t, e, 3);
    expect(e.slow).toBeCloseTo(N.pinSlow);
    expect(e.slowUntil).toBeCloseTo(h.ctx.time + N.pinTime);
    const b = h.enemy('boss', { d: 7, hp: 1e6 });
    h.hit(t, b, 3);
    expect(b.slow).toBeCloseTo(N.pinSlow * BOSS_SLOW);
    // crit chance + the bonus on slowed >= 100%: always crits; the same hits on an unslowed enemy do not
    t.s.crit = Math.max(0, 1 - N.pinCrit);
    const s = h.enemy('mite', { d: 7, hp: 1e6 });
    St.slow(s, 0.5, 100, null, h.ctx);
    for (let i = 0; i < 30; i++) h.hit(t, s, 3, F_CRIT);
    expect(lost(s)).toBeCloseTo(30 * 3 * h.ctx.mods.critMul);
    // live cap: no slow
    h.ctx.full = true;
    const c = h.enemy('mite', { d: 7, hp: 1e6 });
    h.hit(t, c, 3);
    expect(St.isSlowed(c, h.ctx.time)).toBe(false);
  });

  test('Deep Pierce: armour ignored; more enemies, deeper, at its share', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 4], at: END, mode: 'last' });
    const r = pierceRow(h, N.dN, N.dL);
    h.fire(t);
    expect(lost(r.main)).toBeCloseTo(t.s.dmg); // armour 3 would otherwise take its part
    for (const e of r.behind) expect(lost(e)).toBeCloseTo(N.dD * t.s.dmg);
    expect(lost(r.spare)).toBe(0);
    expect(lost(r.far)).toBe(0);
    // bounces and fragments ignore armour too: any hit of this tower does
    const g = harness();
    const t2 = g.tower('shooter', { paths: [1, 0, 4], at: END, mode: 'last' });
    const br = g.enemy('brute', { d: 4.5, hp: 1000, armor: 50 });
    g.hit(t2, br, 3);
    expect(lost(br)).toBeCloseTo(3);
  });

  test('Golden Shot: every Nth shot multiplies, crits, hits all on the line (hit cap, crowd falloff)', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 5], at: END });
    const n = HIT_CAP + 12;
    const span = Math.min(2.4, t.s.range - 2); // lane starts 1.9 tiles from the tower: stay inside its range
    const es = mites(h, range(n, 4.0, span / n), 1e12);
    for (let i = 0; i < N.gEvery - 1; i++) h.fire(t);
    expect(t.pips).toBe(N.gEvery - 1);
    expect(t.pipsMax).toBe(N.gEvery);
    const before = es.map((e) => e.hp);
    h.fire(t);
    const deltas = es.map((e, i) => before[i] - e.hp).filter((x) => x > 0);
    expect(deltas.length).toBe(HIT_CAP);
    const fall = HIT_CAP <= N.gFall ? 1 : Math.sqrt(N.gFall / HIT_CAP);
    expect(Math.min(...deltas)).toBeCloseTo(t.s.dmg * N.gMul * fall * h.ctx.mods.critMul);
    expect(h.fx.count('ability_shooter.longshot.5')).toBe(1);
    expect(t.pips).toBe(0);
    // few enemies: no falloff
    const g = harness();
    const t2 = g.tower('shooter', { paths: [0, 0, 5], at: END });
    const two = mites(g, [5, 5.5], 1e12);
    for (let i = 0; i < N.gEvery - 1; i++) g.fire(t2);
    const b2 = two.map((e) => e.hp);
    g.fire(t2);
    expect(b2[0] - two[0].hp).toBeCloseTo(t2.s.dmg * N.gMul * g.ctx.mods.critMul);
  });
});

describe('builds and limits', () => {
  function crowd(h: Harness, n: number): SimEnemy[] {
    const out: SimEnemy[] = [];
    for (let i = 0; i < n; i++) out.push(h.enemy(i % 7 === 0 ? 'brute' : i % 5 === 0 ? 'shield' : 'mite', { d: 3 + (i % 80) * 0.12, off: ((i % 5) - 2) * 0.08, hp: 40 }));
    return out;
  }
  for (const paths of [[5, 0, 0], [0, 5, 0], [0, 0, 5], [3, 0, 2], [2, 0, 3], [0, 2, 3], [1, 4, 0], [2, 1, 2]] as [number, number, number][]) {
    test(`build ${paths.join('-')}: fires through a crowd within the hit cap`, () => {
      const h = harness(3);
      const t = h.tower('shooter', { paths, at: ABOVE });
      t.s.crit = 0.5;
      const es = crowd(h, 200);
      let maxPerShot = 0;
      for (let i = 0; i < 600; i++) {
        h.step(1 / 60);
        const before = es.map((e) => e.hp);
        h.fire(t);
        const n = es.filter((e, k) => e.hp < before[k]).length;
        if (n > maxPerShot) maxPerShot = n;
        h.flushDeaths();
      }
      expect(maxPerShot).toBeGreaterThan(0);
      expect(maxPerShot).toBeLessThanOrEqual(HIT_CAP);
      expect(t.dealt).toBeGreaterThan(0);
    });
  }

  test('mixed Volley 3 + Longshot 2: every target pierces', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [3, 0, 2], at: END, mode: 'last' });
    expect(t.s.multi).toBe(N.v2);
    // T2 main targets packed at the front of the range, then N.pN enemies behind the last of them
    const mains = range(T2, 4.5 - (T2 - 1) * 0.05, 0.05);
    const behind = range(N.pN, 4.5 + N.pL / (N.pN + 1), N.pL / (N.pN + 1));
    const es = mites(h, [...mains, ...behind], 1000);
    h.fire(t);
    expect(damaged(es)).toBe(T2 + N.pN);
  });

  test('mixed Longshot 3 + Volley 2: crit on slowed on every target', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [2, 0, 3], at: ABOVE });
    t.s.crit = Math.max(0, 1 - N.pinCrit);
    const es = mites(h, range(T2, 6, 0.6), 1e6);
    for (const e of es) St.slow(e, 0.5, 100, null, h.ctx);
    h.fire(t);
    const got = es.map(lost).sort((x, y) => y - x);
    expect(got[0]).toBeCloseTo(t.s.dmg * h.ctx.mods.critMul);
    for (const v of got.slice(1)) expect(v).toBeCloseTo(t.s.dmg * SIDE_SHOT * h.ctx.mods.critMul); // side shots crit too
  });

  test('a changed pick that removes Wind-Up gives back the normal fire rate', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 2, 0], at: ABOVE });
    mites(h, [7], 1e9);
    spin(h, t, 3);
    expect(t.dynRate).toBeGreaterThan(1);
    t.paths = [1, 1, 0];
    h.recompute();
    h.fire(t);
    expect(t.dynRate).toBe(1);
    expect(t.meter).toBe(-1);
  });

  test('no tiers: the core fire is used (no family fire)', () => {
    const h = harness();
    const t = h.tower('shooter', { at: ABOVE });
    expect(t.hk.fire).toBeNull();
  });
});

// =====================================================================================================
// Through the real Game: real picks, real waves, the core's hurt()/kill()/death queue/tracers/sounds.
// Balance-independent: assertions are about what happens, not how much.
// =====================================================================================================

type Inner = { hurt(e: SimEnemy, d: number, s: SimTower | null, f: number): number; shotMark: number; lives: number; gold: number; wave: number; full: boolean };
const inner = (g: Game) => g as unknown as Inner;

/** A Future shooter grown with real picks; its 25 upgrades go into Speed and Crit (no Damage), so wave
 *  enemies survive several hits and statuses can be seen. */
function grow(g: Game, t: Tower, plan: PathIx[]): void {
  for (const p of plan) {
    while (t.ageUps < 5) {
      if (g.upgrade(t, 1, 5 - t.ageUps) === 0 && g.upgrade(t, 2, 5 - t.ageUps) === 0 && g.upgrade(t, 0, 5 - t.ageUps) === 0) throw new Error('cannot upgrade');
    }
    if (!g.advance(t, p)) throw new Error('advance refused');
  }
}

interface Play { g: Game; r: Rec; t: SimTower }
function setup(plan: PathIx[], range = 1.5): Play {
  const r = recorder();
  const g = rich({ fx: r.fx, sfx: r.sfx });
  inner(g).lives = 1e9;
  const sp = spots(g, range)[0];
  const t = g.build('shooter', sp.c, sp.r)! as SimTower;
  grow(g, t, plan);
  expect([...t.paths].reduce((a, b) => a + b, 0)).toBe(plan.length);
  return { g, r, t };
}

interface Watch { maxHits: number; shots: number; dmgArgs: number[]; cracked: number; burn: number; burnOverPerHit: number; slow: number; burnSeen: number; crackSeen: number; slowSeen: number }
/** Counts hits per shot of t (inside its family fire) and samples statuses on the board. */
function watch(p: Play): Watch {
  const w: Watch = { maxHits: 0, shots: 0, dmgArgs: [], cracked: 0, burn: 0, burnOverPerHit: 0, slow: 0, burnSeen: 0, crackSeen: 0, slowSeen: 0 };
  const { g, t } = p;
  const fire = t.hk.fire!;
  let inFire = false, hits = 0;
  t.hk.fire = (x, ctx) => {
    inFire = true; hits = 0;
    const ok = fire(x, ctx);
    inFire = false;
    if (ok) { w.shots++; if (hits > w.maxHits) w.maxHits = hits; }
    return ok;
  };
  const inn = inner(g);
  const hurt = inn.hurt.bind(g);
  inn.hurt = (e, d, s, f) => {
    if (s === t && inFire && !(f & F_DOT) && e.alive) { hits++; if (w.dmgArgs.length < 5000) w.dmgArgs.push(d); }
    return hurt(e, d, s, f);
  };
  return w;
}
function sample(p: Play, w: Watch): void {
  const time = p.g.time;
  for (const e of p.g.enemies as SimEnemy[]) {
    if (time < e.crackedUntil) { w.crackSeen++; if (e.cracked > w.cracked) w.cracked = e.cracked; }
    if (e.burn > 0 && time < e.burnUntil && e.burnSrc === p.t) { w.burnSeen++; if (e.burn > w.burn) w.burn = e.burn; }
    if (time < e.slowUntil) { w.slowSeen++; if (e.slow > w.slow) w.slow = e.slow; }
  }
}
/** Lane distances (lane points) within `frac` of t's range, nearest the entrance first. */
function laneInRange(g: Game, t: Tower, frac = 0.9): number[] {
  const out: number[] = [], p = g.path, r = t.s.range * frac;
  for (let i = 0; i < p.n; i++) if ((p.px[i] - t.x) ** 2 + (p.py[i] - t.y) ** 2 <= r * r) out.push(i * 0.05);
  return out;
}
const TOUGH = 1e15;
/** A stationary enemy at lane distance d with health hp (no shield), independent of wave toughness. */
function still(g: Game, type: 'mite' | 'brute' | 'boss', d: number, off: number, hp: number): SimEnemy {
  const e = g.spawnAt(type, d, off, 1) as SimEnemy;
  e.speed = 0; e.hp = e.maxHp = e.maxHp0 = hp; e.shield = e.maxShield = 0;
  return e;
}
/**
 * The situation the tiers need, set up directly instead of through waves (whose toughness keeps being tuned):
 * `spread` tough enemies along the lane in range, a `cluster` of tough ones at the farthest lane point in range
 * (so lines, pierces and bounces have company), and `weak` enemies kept topped up that die in a hit or two
 * (kills for Shrapnel). Runs `seconds` without sending waves; towers fire anyway.
 */
function field(p: Play, w: Watch | null, seconds: number, o: { spread?: number; cluster?: number; weak?: number } = {}): void {
  const { g, t } = p;
  const ds = laneInRange(g, t);
  expect(ds.length).toBeGreaterThan(0);
  const spread = o.spread ?? 10, cluster = o.cluster ?? 0, weakN = o.weak ?? 0;
  for (let i = 0; i < spread; i++) still(g, i % 4 === 0 ? 'brute' : 'mite', ds[Math.floor((i + 0.5) * ds.length / spread)], ((i % 3) - 1) * 0.1, TOUGH);
  const far = ds[ds.length - 1];
  for (let i = 0; i < cluster; i++) still(g, 'mite', far - i * 0.03, ((i % 3) - 1) * 0.04, TOUGH);
  const weak: SimEnemy[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (weakN > 0 && i % 15 === 0) {
      for (let k = weak.length - 1; k >= 0; k--) if (!weak[k].alive) weak.splice(k, 1);
      while (weak.length < weakN) weak.push(still(g, 'mite', ds[(i / 15 + weak.length * 7) % ds.length], 0, t.s.dmg * 1.5));
    }
    g.step(1 / 60);
    if (w && i % 6 === 0) sample(p, w);
  }
}
const A: PathIx = 0, B: PathIx = 1, C: PathIx = 2;

describe('real game: each path to its showpiece', () => {
  test('Volley 5: several targets, bounces, fragments and Barrage bursts in the real game', () => {
    const p = setup([A, A, A, A, A]);
    const w = watch(p);
    expect(p.t.s.multi).toBe(N.v2);
    expect(p.t.hk.listensDeaths).toBe(true);
    field(p, w, 20, { spread: 12, cluster: 6, weak: 6 });
    expect(w.shots).toBeGreaterThan(50);
    expect(p.t.kills).toBeGreaterThan(0);
    expect(p.r.calls['ability_shooter.volley.3'] ?? 0).toBeGreaterThan(0);
    expect(p.r.calls['ability_shooter.volley.4'] ?? 0).toBeGreaterThan(0);
    const bursts = p.r.calls['ability_shooter.volley.5'] ?? 0;
    expect(bursts).toBeGreaterThan(0);
    expect(bursts).toBeLessThanOrEqual(Math.ceil(w.shots / N.barEvery) + 1);
    expect(p.t.pipsMax).toBe(N.barEvery);
    expect(w.maxHits).toBeGreaterThan(T2);   // a barrage hits more than the normal targets
    expect(w.maxHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('Hailstorm 5: spins up to full speed, white-hot, sets Burning; Shred cracks up to its cap', () => {
    const p = setup([B, B, B, B, B]);
    const w = watch(p);
    // keeps firing at tough targets: the spin-up rule alone decides when the cap is reached
    const full = N.fsMax / N.wuPer;
    field(p, w, full * 0.5, { spread: 6, cluster: 4 });
    expect(p.t.dynRate).toBeGreaterThan(1);
    expect(p.t.dynRate).toBeLessThan(1 + N.fsMax);
    expect(p.t.marks & TM_SPUN).toBe(0);
    field(p, w, full * 0.5 + 3, { spread: 0, cluster: 0 });
    expect(p.t.dynRate).toBeCloseTo(1 + N.fsMax);
    expect(p.t.marks & TM_SPUN).toBeTruthy();
    expect(w.burnSeen).toBeGreaterThan(0);
    expect(w.burn).toBeLessThanOrEqual(BURN_CAP_PER_HIT * Math.max(...w.dmgArgs) + 1e-6); // per-source burn cap
    expect(w.crackSeen).toBeGreaterThan(0);
    expect(w.cracked).toBeCloseTo(N.shCap);       // reaches its cap and never passes it
    expect(w.maxHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('Longshot 5 (the Lighthouse): pinning slows, piercing lines, golden shots, armour ignored', () => {
    const p = setup([C, C, C, C, C], 4);
    const w = watch(p);
    field(p, w, 20, { spread: 8, cluster: 1 + N.dN + 4 });
    expect(w.slowSeen).toBeGreaterThan(0);
    expect(w.slow).toBeLessThanOrEqual(N.pinSlow + 1e-9);
    expect(p.r.calls['ability_shooter.longshot.5'] ?? 0).toBeGreaterThan(0);
    expect(p.t.pipsMax).toBe(N.gEvery);
    expect(w.maxHits).toBeGreaterThan(1 + N.dN);  // a golden line goes through more than main + the pierced
    expect(w.maxHits).toBeLessThanOrEqual(HIT_CAP);
    // armour: a heavily armoured stationary brute takes the full shot, not the 30% floor
    const q = setup([C, C, C, C, C], 4);
    const br = still(q.g, 'brute', laneInRange(q.g, q.t)[0], 0, TOUGH);
    br.armor = q.t.s.dmg * 20;
    for (let i = 0; i < 120 && br.hp === br.maxHp; i++) q.g.step(1 / 60);
    expect(br.maxHp - br.hp).toBeGreaterThanOrEqual(q.t.s.dmg * 0.99);
  });
});

describe('real game: dream builds and a mix', () => {
  test('The Lawnmower (Hailstorm 2 + Volley 3): several targets at a bend, rate climbing to its cap, crits bouncing', () => {
    const p = setup([B, B, A, A, A]);
    expect([...p.t.paths]).toEqual([3, 2, 0]);
    const w = watch(p);
    field(p, w, N.wuMax / N.wuPer + 4, { spread: 6, cluster: 6 });
    expect(p.t.s.multi).toBe(N.v2);
    expect(p.t.dynRate).toBeCloseTo(1 + N.wuMax);
    expect(p.r.calls['ability_shooter.volley.3'] ?? 0).toBeGreaterThan(0);
    expect(w.maxHits).toBeGreaterThanOrEqual(T2 + 1);  // the targets + a bounce
  });

  test('The Can Opener (Hailstorm 4 + Volley 1): a stream that cracks armour and climbs to the Focus Fire cap on a lone boss', () => {
    const p = setup([B, A, B, B, B]);
    expect([...p.t.paths]).toEqual([1, 4, 0]);
    const w = watch(p);
    const boss = still(p.g, 'boss', laneInRange(p.g, p.t)[0], 0, TOUGH);
    run(p.g, FOCUS_N / p.t.s.rate + 5);
    expect(boss.alive).toBe(true);
    // Focus Fire: the per-shot damage passed to hurt() climbs to its cap (spare shots are Triple Shot only)
    const first = w.dmgArgs[0], last = w.dmgArgs[w.dmgArgs.length - 1];
    expect(last / first).toBeCloseTo(1 + N.ffMax);
    expect(boss.cracked).toBeCloseTo(N.shCap);
    expect(p.r.calls['ability_shooter.hailstorm.4'] ?? 0).toBeGreaterThan(0);
  });

  test('mixed Volley 2 + Hailstorm 1 + Longshot 2: piercing shots on every target from a short-range fast gun', () => {
    const p = setup([A, B, C, A, C]);
    expect([...p.t.paths]).toEqual([2, 1, 2]);
    const w = watch(p);
    // the lane point in range with the most lane behind it on the shot's line (geometry, not wave toughness)
    const { g, t } = p;
    let best = { d: -1, behind: [] as number[] };
    for (const d of laneInRange(g, t)) {
      const i = Math.round(d / 0.05), px = g.path.px[i], py = g.path.py[i];
      const l = Math.hypot(px - t.x, py - t.y) || 1, ux = (px - t.x) / l, uy = (py - t.y) / l;
      const behind: number[] = [];
      for (let j = 0; j < g.path.n; j++) {
        const ox = g.path.px[j] - px, oy = g.path.py[j] - py, a = ox * ux + oy * uy;
        if (a > 0.2 && a < N.pL * 0.9 && Math.abs(ox * uy - oy * ux) < 0.25) behind.push(j * 0.05);
      }
      if (behind.length > best.behind.length) best = { d, behind };
    }
    expect(best.behind.length).toBeGreaterThan(0);
    g.setMode(t, 'strong'); // the main targets are the toughest: T2 of them at that point
    for (let i = 0; i < T2; i++) still(g, 'mite', best.d, 0, TOUGH * 2);
    for (let i = 0; i < N.pN; i++) still(g, 'mite', best.behind[Math.floor((i + 0.5) * best.behind.length / N.pN)], 0, TOUGH);
    field(p, w, 5, { spread: 0 });
    expect(p.t.s.multi).toBe(N.v2);
    expect(w.maxHits).toBeGreaterThan(T2);        // pierce hits on top of the targets
    expect(w.maxHits).toBeLessThanOrEqual(T2 * (1 + N.pN));
  });

  test('Hailstorm + Eagle Eye picked on one tower multiply in the real stats', () => {
    const g = rich();
    const plain = g.build('shooter', 4, 3)!;
    const both = g.build('shooter', 5, 1)!;
    grow(g, plain, [A, A, A, A, A]);
    grow(g, both, [B, C, A, A, A]);
    expect(both.s.range / plain.s.range).toBeCloseTo(N.hailRange * N.eagleRange);
    expect(both.s.rate / plain.s.rate).toBeCloseTo(N.hailRate * N.eagleRate);
  });
});

describe('real game: limits', () => {
  test('at the live-enemy cap Pinning Fire slows nothing; damage keeps working', () => {
    const p = setup([C, C, C, A, A], 4);
    const { g, t } = p;
    const ds = laneInRange(g, t);
    for (let i = 0; i < 450; i++) still(g, 'mite', i < 60 ? ds[i % ds.length] : 1 + (i % 300) * 0.1, 0, TOUGH);
    run(g, 3);
    expect(inner(g).full).toBe(true);
    expect(t.dealt).toBeGreaterThan(0);
    expect((g.enemies as SimEnemy[]).filter((e) => e.slowUntil > 0).length).toBe(0);
  });

  test('tracers: coalesced per target slot, thinned to a stream at high fire rates', () => {
    const p = setup([B, B, B, B, B]);
    const { g, r, t } = p;
    still(g, 'mite', laneInRange(g, t)[0], 0, TOUGH);
    run(g, N.fsMax / N.wuPer + 2); // spin up
    expect(t.s.rate * t.dynRate).toBeGreaterThan(15);
    const lines = () => (r.calls.tracer ?? 0) + (r.calls.beam ?? 0);
    const before = lines(), shots = t.dealt;
    run(g, 1);
    expect(t.dealt).toBeGreaterThan(shots);
    expect(lines() - before).toBeLessThanOrEqual(14);
    expect(lines() - before).toBeGreaterThanOrEqual(8);
  });

  test('sound: the fire sound at most once per tower per 60 ms', () => {
    const p = setup([B, B, B, B, B]);
    const { g, r, t } = p;
    still(g, 'mite', laneInRange(g, t)[0], 0, TOUGH);
    run(g, N.fsMax / N.wuPer + 2);
    const name = fireSound('shooter', AGES[t.age]);
    const n0 = r.sounds.filter((x) => x === name).length;
    run(g, 1);
    const n = r.sounds.filter((x) => x === name).length - n0;
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThanOrEqual(17);
  });

  test('Volley 5 at the live cap: never more than the hit cap per shot, slows within the cap', () => {
    const p = setup([A, A, A, A, A]);
    const w = watch(p);
    const ds = laneInRange(p.g, p.t);
    for (let i = 0; i < 450; i++) still(p.g, 'mite', i < 120 ? ds[i % ds.length] : 1 + (i % 300) * 0.1, ((i % 5) - 2) * 0.06, TOUGH);
    field(p, w, 5, { spread: 0 });
    expect(inner(p.g).full).toBe(true);
    expect(w.maxHits).toBeLessThanOrEqual(HIT_CAP);
    expect(w.slow).toBeLessThanOrEqual(MAX_SLOW);
  });
});

describe('real game: pick cards tell the truth', () => {
  test('every shooter card renders without unknown variables along a whole ladder', () => {
    for (const plan of [[A, A, A, A], [B, B, B, B], [C, C, C, C], [A, B, C, A]] as PathIx[][]) {
      const g = rich();
      const t = g.build('shooter', 5, 1)!;
      for (let i = 0; i <= plan.length; i++) {
        while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
        for (const c of g.pickOffer(t, true)) if (c.tierId) expect(c.numbers).not.toContain('?');
        if (i < plan.length) g.advance(t, plan[i]);
      }
    }
  });

  test('every Shooter card line and number line agrees with the tier data and with the tower', () => {
    const f = fmtNum, pct = (v: number) => f(v * 100);
    const words: Record<number, string> = { 2: 'second', 3: 'third', 4: 'fourth' };
    const times = (v: number): string => ({ 2: 'double', 3: 'triple', 4: 'quadruple' } as Record<number, string>)[v] ?? `x${+v.toFixed(2)}`;
    // what each card's number line must say, from the data and the tower the card is for
    const want = (id: TierId, c: ReturnType<Game['pickOffer']>[number], base: { range: number; rate: number }): string => {
      const a = c.after, crit = c.before.crit;
      switch (id) {
        case 'shooter.volley.1': return `Targets 1 → ${T1}`;
        case 'shooter.volley.2': return `Targets ${T1} → ${T2}; lone target hit x${T2}`;
        case 'shooter.volley.3': return `Each crit: up to ${N.ricoMax} bounces`;
        // the share is of the victim's max health (capped by pct_cap); the old template quoted share x dmg
        case 'shooter.volley.4': return (TIERS[id].cardNumbers ?? '').includes('max health')
          ? `Kill → ${N.fragN} x ${pct(N.fragShare)}% of its max health (max ${f(PCT_HIT_MUL)}x hit)`
          : `Kill → ${N.fragN} x ${f(N.fragShare * a.dmg)}`;
        case 'shooter.volley.5': return `Every ${N.barEvery}th shot: up to ${N.barMax} enemies in range`;
        case 'shooter.hailstorm.1': return `Range ${f(base.range)} → ${f(base.range * N.hailRange)}; Rate ${f(base.rate)}/s → ${f(base.rate * N.hailRate)}/s`;
        case 'shooter.hailstorm.2': return `Rate ${f(a.rate)}/s → up to ${f(a.rate * (1 + N.wuMax))}/s`;
        case 'shooter.hailstorm.3': return (TIERS[id].cardNumbers ?? '').includes('Exposed')
          ? `Armour -${pct(N.shStep)}% per hit to -${pct(N.shCap)}%, then Exposed +${pct(N.shExp)}%`
          : `Armour on target: -${pct(N.shStep)}% per hit, to -${pct(N.shCap)}%`;
        case 'shooter.hailstorm.4': return `Damage ${f(a.dmg)} → up to ${f(a.dmg * (1 + N.ffMax))} on one target`;
        case 'shooter.hailstorm.5': return `Rate up to ${f(a.rate * (1 + N.fsMax))}/s; burn ${f(N.fsBurn * a.dmg)}/s`;
        case 'shooter.longshot.1': return `Range ${f(base.range)} → ${f(base.range * N.eagleRange)}; Rate ${f(base.rate)}/s → ${f(base.rate * N.eagleRate)}/s`;
        case 'shooter.longshot.2': return `Hits per target 1 → ${1 + N.pN}`;
        case 'shooter.longshot.3': return `Crit vs slowed ${pct(crit)} → ${pct(crit + N.pinCrit)}`;
        case 'shooter.longshot.4': return `Hits per target ${1 + N.pN} → ${1 + N.dN}; armour ignored`;
        case 'shooter.longshot.5': return `Every ${N.gEvery}th: ${f(N.gMul * a.dmg)} x crit, whole line`;
      }
      return '';
    };
    // the player-facing line: the numbers it names
    const lineHas: Record<string, string[]> = {
      'shooter.volley.1': [words[T1]], 'shooter.volley.2': [words[T2]], 'shooter.volley.4': [`${N.fragN} fragments`],
      'shooter.volley.5': [`${N.barEvery}th`], 'shooter.hailstorm.1': [`x${N.hailRange}`, `x${N.hailRate}`],
      'shooter.hailstorm.2': [times(1 + N.wuMax)], 'shooter.hailstorm.3': [N.shCap === 0.5 ? 'half' : `${pct(N.shCap)}%`],
      'shooter.hailstorm.4': [`${pct(N.ffStep)}%`, times(1 + N.ffMax)],
      // 'shooter.hailstorm.5' (Firestorm's speed): see the separate test below
      'shooter.longshot.1': [`x${N.eagleRange}`, `x${N.eagleRate}`], 'shooter.longshot.2': [`${N.pN} enemies`],
      'shooter.longshot.3': [`${pct(N.pinSlow)}%`, `${pct(N.pinCrit)}%`], 'shooter.longshot.4': [`${N.dN} enemies`, `${N.dL} tiles`],
      'shooter.longshot.5': [`${N.gEvery}th`, `${N.gMul}x`],
    };
    for (const p of [A, B, C]) {
      const g = rich();
      const t = g.build('shooter', 5, 1)!;
      g.upgrade(t, 2, 3); // some crit, so the crit cards show a value
      for (let i = 0; i < 5; i++) {
        while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
        const cards = g.pickOffer(t, true);
        const c = cards[p];
        const id = c.tierId! as TierId;
        const base = { range: cards[0].after.range, rate: cards[0].after.rate }; // Volley tiers change neither
        expect(`${id}: ${c.numbers}`).toBe(`${id}: ${want(id, c, base)}`);
        for (const x of lineHas[id] ?? []) expect(`${id}: ${TIERS[id].line}`).toContain(x ?? '(no word for this number: update the line)');
        g.advance(t, p);
      }
    }
  });

  // Firestorm's full spin is x(1 + windup_max); its line must say so (it once said "triple" after a retune).
  test('Firestorm card line names its real full-spin speed', () => {
    const line = TIERS['shooter.hailstorm.5'].line;
    const v = 1 + N.fsMax;
    const word = ({ 2: 'double', 3: 'triple' } as Record<number, string>)[v];
    expect(line.includes(`x${+v.toFixed(2)}`) || line.includes(`${+v.toFixed(2)}x`) || (!!word && line.includes(word))).toBe(true);
  });

  test('Double and Triple Shot cards count the targets the tower really gets', () => {
    const g = rich();
    const t = g.build('shooter', 5, 1)! as SimTower;
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    const c1 = g.pickOffer(t, true)[0];
    expect(c1.numbers).toContain(`1 → ${T1}`);
    g.advance(t, A);
    expect(1 + t.s.multi).toBe(T1);
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    const c2 = g.pickOffer(t, true)[0];
    expect(c2.tierId).toBe('shooter.volley.2');
    expect(c2.numbers).toContain(`${T1} → ${T2}`);
    g.advance(t, A);
    expect(1 + t.s.multi).toBe(T2);
  });

  test('Hailstorm and Eagle Eye cards: the after-stats match the printed multipliers', () => {
    const g = rich();
    const t = g.build('shooter', 5, 1)!;
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    const [v, h, e] = g.pickOffer(t, true);
    expect(h.after.range / v.after.range).toBeCloseTo(N.hailRange);
    expect(h.after.rate / v.after.rate).toBeCloseTo(N.hailRate);
    expect(e.after.range / v.after.range).toBeCloseTo(N.eagleRange);
    expect(e.after.rate / v.after.rate).toBeCloseTo(N.eagleRate);
  });
});

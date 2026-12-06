// Shooter abilities (src/abilities/shooter.ts) through the harness: one or more behaviour tests per tier,
// pure and mixed builds, and the limits. Behaviour and ratios, not exact balance numbers.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { num } from '../src/abilities/define';
import { shooter } from '../src/abilities/shooter';
import { F_CRIT, type SimEnemy, type SimTower } from '../src/abilities/api';
import * as St from '../src/abilities/statuses';
import { TM_SPUN } from '../src/data/marks';
import { F_DOT } from '../src/abilities/api';
import type { Game } from '../src/game';
import type { PathIx, Tower } from '../src/types';
import { dummy, fireSound, recorder, rich, run, type Rec } from './helpers';
import { spots } from '../scripts/bots';
import { AGES } from '../src/audio-map';

// Geometry (src/path.ts): the lane runs straight along y = 2.5 from x = 2.39 (d = 4) to x = 7.89 (d = 9.5).
// A tower at tile [5, 1] stands one tile above that run; a tower at [0, 2] looks straight down it.
const ABOVE: [number, number] = [5, 1];
const END: [number, number] = [0, 2];

function damaged(es: SimEnemy[]): number { return es.filter((e) => e.hp < e.maxHp).length; }
function mites(h: Harness, ds: number[], hp = 1000): SimEnemy[] { return ds.map((d) => h.enemy('mite', { d, hp })); }
function lost(e: SimEnemy): number { return e.maxHp - e.hp; }
/** Fire every step for `seconds`, running step hooks (a tower firing as fast as the harness allows). */
function spin(h: Harness, t: SimTower, seconds: number): void {
  for (let i = 0; i < Math.round(seconds * 60); i++) { h.step(1 / 60); h.fire(t); }
}

describe('A. Volley', () => {
  test('Double Shot: +1 target, full damage each', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [1, 0, 0], at: ABOVE });
    expect(t.s.multi).toBe(1);
    const es = mites(h, [6, 7, 8]);
    h.fire(t);
    expect(damaged(es)).toBe(2);
    expect(lost(es[2])).toBeCloseTo(t.s.dmg);
    expect(lost(es[1])).toBeCloseTo(t.s.dmg);
  });

  test('Triple Shot: three targets; spare shots go into a lone target', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [2, 0, 0], at: ABOVE });
    expect(t.s.multi).toBe(2);
    const [e] = mites(h, [7]);
    h.fire(t);
    expect(lost(e)).toBeCloseTo(3 * t.s.dmg);
    const h2 = harness();
    const t2 = h2.tower('shooter', { paths: [2, 0, 0], at: ABOVE });
    const es = mites(h2, [6, 7]);
    h2.fire(t2);
    expect(lost(es[1])).toBeCloseTo(2 * t2.s.dmg); // main target takes the spare shot
    expect(lost(es[0])).toBeCloseTo(t2.s.dmg);
  });

  test('Double/Triple Shot respect MAX_MULTI 8', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [2, 0, 0], at: ABOVE });
    const s = { ...t.s, multi: 7 };
    shooter.paths[0][0].hooks.stats!(t, s, h.ctx);
    shooter.paths[0][1].hooks.stats!(t, s, h.ctx);
    expect(s.multi).toBe(8);
  });

  test('Ricochet: crits bounce up to 3 times per shot, never onto an enemy already hit, not without crits', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [3, 0, 0], at: ABOVE });
    t.s.crit = 1;
    const es = mites(h, [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5]);
    h.fire(t);
    expect(damaged(es)).toBe(3 + num('shooter.volley.3', 'max_bounces'));
    expect(h.fx.count('ability_shooter.volley.3')).toBeGreaterThan(0);
    // no crits: no bounces
    const h2 = harness();
    const t2 = h2.tower('shooter', { paths: [3, 0, 0], at: ABOVE });
    const es2 = mites(h2, [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5]);
    h2.fire(t2);
    expect(damaged(es2)).toBe(3);
    // nothing within 1.6 tiles: no bounce
    const h3 = harness();
    const t3 = h3.tower('shooter', { paths: [3, 0, 0], at: ABOVE });
    t3.s.crit = 1;
    const lone = mites(h3, [8]);
    const far = mites(h3, [5.5]); // 2.5 tiles from the other main target: out of bounce range
    h3.fire(t3);
    expect(lost(lone[0])).toBeGreaterThan(0);
    expect(lost(far[0])).toBeGreaterThan(0); // hit as the second target, not as a bounce
    expect(h3.fx.count('ability_shooter.volley.3')).toBe(0);
  });

  test('Ricochet: bounces are secondary hits (F_NOHOOK): per-hit tiers do not run on them', () => {
    const h = harness();
    // more than five picks, only to put a per-hit tier (Shred) next to Ricochet
    const t = h.tower('shooter', { paths: [3, 3, 0], at: ABOVE });
    t.s.crit = 1;
    const es = mites(h, [6, 6.4, 6.8, 7.2, 7.6, 8.0]);
    h.fire(t);
    const hit = es.filter((e) => e.hp < e.maxHp);
    expect(hit.length).toBe(6); // 3 targets + 3 bounces
    expect(hit.filter((e) => St.isCracked(e, h.ctx.time)).length).toBe(3);
  });

  test('Lawnmower (Volley 3 + Hailstorm 2): three targets, bouncing crits, rate climbing', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [3, 2, 0], at: ABOVE });
    t.s.crit = 0.5;
    mites(h, [5, 5.5, 6, 6.5, 7, 7.5, 8], 1e9);
    spin(h, t, 6);
    expect(t.dynRate).toBeCloseTo(2);
    expect(h.fx.count('ability_shooter.volley.3')).toBeGreaterThan(0);
  });

  test('Shrapnel: a kill bursts into 3 fragments on the 3 nearest within 1 tile, 50% of the hit; fragment kills do not chain', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [4, 0, 0], at: ABOVE });
    expect(t.hk.listensDeaths).toBe(true);
    const [victim] = mites(h, [6], 1);
    const near = mites(h, [6.3, 6.6, 6.9], 1000);
    const fourth = mites(h, [6.95], 1000);
    h.hit(t, victim, 10, 0);
    expect(victim.alive).toBe(false);
    h.flushDeaths();
    for (const e of near) expect(lost(e)).toBeCloseTo(0.5 * t.s.dmg);
    expect(lost(fourth[0])).toBe(0);
    expect(h.fx.count('ability_shooter.volley.4')).toBe(1);
    h.flushDeaths(); // a second delivery of the same death pays nothing
    for (const e of near) expect(lost(e)).toBeCloseTo(0.5 * t.s.dmg);

    // fragment kills make no more fragments
    const g = harness();
    const t2 = g.tower('shooter', { paths: [4, 0, 0], at: ABOVE });
    const [v2] = mites(g, [6], 1);
    const weak = mites(g, [6.5], 0.1);
    const beyond = mites(g, [7.3], 1000); // within 1 tile of the weak one, not of the victim
    g.hit(t2, v2, 10, 0);
    g.flushDeaths();
    expect(weak[0].alive).toBe(false);
    g.flushDeaths();
    g.flushDeaths();
    expect(lost(beyond[0])).toBe(0);
  });

  test('Barrage: every 8th shot hits every enemy in range (up to 24); pips count the shots', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [5, 0, 0], at: ABOVE });
    const ds: number[] = [];
    for (let i = 0; i < 30; i++) ds.push(5.0 + i * 0.14);
    const es = mites(h, ds, 1e6);
    const every = num('shooter.volley.5', 'every');
    for (let i = 0; i < every - 1; i++) h.fire(t);
    expect(t.pips).toBe(every - 1);
    expect(t.pipsMax).toBe(every);
    expect(h.fx.count('ability_shooter.volley.5')).toBe(0);
    const before = es.map((e) => e.hp);
    h.fire(t);
    const hitNow = es.filter((e, i) => e.hp < before[i]).length;
    expect(hitNow).toBe(num('shooter.volley.5', 'max_targets'));
    expect(h.fx.count('ability_shooter.volley.5')).toBe(1);
    expect(t.pips).toBe(0);
  });

  test('Barrage: free shots count toward the counter', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [5, 0, 0], at: ABOVE });
    mites(h, [6, 7]);
    h.fire(t);
    for (const f of t.hk.shot!) f(t, true, h.ctx); // a free shot's shot hooks (the core calls them with free = true)
    expect(t.pips).toBe(2);
  });
});

describe('B. Hailstorm', () => {
  test('Hailstorm: range x0.6, fire rate x2.5, damage unchanged', () => {
    const h = harness();
    const base = h.tower('shooter', { at: [1, 1] });
    const t = h.tower('shooter', { paths: [0, 1, 0], at: ABOVE });
    expect(t.s.range / base.s.range).toBeCloseTo(num('shooter.hailstorm.1', 'range_mul'));
    expect(t.s.rate / base.s.rate).toBeCloseTo(num('shooter.hailstorm.1', 'rate_mul'));
    expect(t.s.dmg).toBeCloseTo(base.s.dmg);
  });

  test('Wind-Up: rate climbs to x2 while firing, resets after 1.5 s without a target; dynRate written <= 4 Hz', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 2, 0], at: ABOVE });
    const [e] = mites(h, [7], 1e9);
    spin(h, t, 1);
    expect(t.dynRate).toBeGreaterThan(1.05);
    expect(t.dynRate).toBeLessThan(1.4);
    let changes = 0, last = t.dynRate;
    for (let i = 0; i < 60; i++) { h.step(1 / 60); h.fire(t); if (t.dynRate !== last) { changes++; last = t.dynRate; } }
    expect(changes).toBeLessThanOrEqual(5);
    spin(h, t, 6);
    expect(t.dynRate).toBeCloseTo(1 + num('shooter.hailstorm.2', 'max'));
    expect(t.meter).toBeCloseTo(1);
    // no target: keeps spinning for 1.5 s, then resets
    e.alive = false;
    h.step(1.0);
    expect(t.dynRate).toBeGreaterThan(1.5);
    h.step(0.6);
    expect(t.dynRate).toBe(1);
    expect(t.meter).toBe(0);
  });

  test('Shred: +5% Cracked per hit up to 50%, 3 s after the last hit; shield damage x2', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 3, 0], at: ABOVE });
    const e = h.enemy('brute', { d: 7, hp: 1e6, armor: 2 });
    h.hit(t, e, 3);
    expect(e.cracked).toBeCloseTo(0.05);
    for (let i = 0; i < 30; i++) h.hit(t, e, 3);
    expect(e.cracked).toBeCloseTo(num('shooter.hailstorm.3', 'cracked_cap'));
    expect(St.armorNow(e, h.ctx.time)).toBeCloseTo(1);
    h.ctx.time += 3.1;
    expect(St.isCracked(e, h.ctx.time)).toBe(false);
    // shields
    const s0 = h.tower('shooter', { paths: [0, 2, 0], at: [1, 1] });
    const w1 = h.enemy('shield', { d: 7, hp: 100 });
    const w2 = h.enemy('shield', { d: 7, hp: 100 });
    h.hit(s0, w1, 5);
    h.hit(t, w2, 5);
    expect(w1.maxShield - w1.shield).toBeCloseTo(5);
    expect(w2.maxShield - w2.shield).toBeCloseTo(10);
    // a hit bigger than half the shield: the shield takes all of it, the rest goes on at x1
    const w3 = h.enemy('shield', { d: 7, hp: 10 }); // shield 8
    h.hit(t, w3, 6); // 4 of the 6 break the 8 shield, 2 go through
    expect(w3.shield).toBeCloseTo(0);
    expect(lost(w3)).toBeCloseTo(2);
  });

  test('Focus Fire: +4% per hit in a row on the same main target, up to triple; resets on a switch; extras get half', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 4, 0], at: ABOVE });
    const [e] = mites(h, [7], 1e9);
    let prev = e.hp;
    const per: number[] = [];
    for (let i = 0; i < 70; i++) { h.fire(t); per.push(prev - e.hp); prev = e.hp; }
    expect(per[0]).toBeCloseTo(t.s.dmg);
    expect(per[1]).toBeCloseTo(t.s.dmg * 1.04);
    expect(per[69]).toBeCloseTo(t.s.dmg * (1 + num('shooter.hailstorm.4', 'max')));
    expect(h.fx.count('ability_shooter.hailstorm.4')).toBeGreaterThan(0);
    // a new main target (further along) resets it
    const [f] = mites(h, [8], 1e9);
    h.fire(t);
    expect(lost(f)).toBeCloseTo(t.s.dmg);
    // extra targets: half the bonus
    const g = harness();
    const t2 = g.tower('shooter', { paths: [1, 4, 0], at: ABOVE });
    const [a, b] = mites(g, [8, 7], 1e9);
    for (let i = 0; i < 26; i++) g.fire(t2);
    const ha = a.hp, hb = b.hp;
    g.fire(t2); // 26 in a row: +104% on the main, +52% on the extra
    expect(ha - a.hp).toBeCloseTo(t2.s.dmg * 2.04);
    expect(hb - b.hp).toBeCloseTo(t2.s.dmg * 1.52);
  });

  test('Firestorm: Wind-Up to x3; Burning only at full spin, 40% of the hit per second', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 5, 0], at: ABOVE });
    const [e] = mites(h, [7], 1e12);
    spin(h, t, 2);
    expect(St.isBurning(e, h.ctx.time)).toBe(false);
    expect(t.marks & TM_SPUN).toBe(0);
    spin(h, t, 10);
    expect(t.dynRate).toBeCloseTo(1 + num('shooter.hailstorm.5', 'windup_max'));
    expect(t.marks & TM_SPUN).toBeTruthy();
    expect(St.isBurning(e, h.ctx.time)).toBe(true);
    expect(e.burnSrc).toBe(t);
    // last hit was capped Focus Fire (x3) damage; burn = 0.4 of it (within the 3x per-hit cap)
    expect(e.burn).toBeCloseTo(num('shooter.hailstorm.5', 'burn_share') * t.s.dmg * 3);
  });
});

describe('C. Longshot', () => {
  test('Eagle Eye: range x1.8, rate x0.8', () => {
    const h = harness();
    const base = h.tower('shooter', { at: [1, 1] });
    const t = h.tower('shooter', { paths: [0, 0, 1], at: ABOVE });
    expect(t.s.range / base.s.range).toBeCloseTo(num('shooter.longshot.1', 'range_mul'));
    expect(t.s.rate / base.s.rate).toBeCloseTo(num('shooter.longshot.1', 'rate_mul'));
  });

  test('Hailstorm + Eagle Eye together multiply: range x1.08, rate x2', () => {
    const h = harness();
    const base = h.tower('shooter', { at: [1, 1] });
    const t = h.tower('shooter', { paths: [0, 1, 1], at: ABOVE });
    expect(t.s.range / base.s.range).toBeCloseTo(0.6 * 1.8);
    expect(t.s.rate / base.s.rate).toBeCloseTo(2.5 * 0.8);
    const u = h.tower('shooter', { paths: [0, 2, 3], at: [1, 2] }); // and with Wind-Up running on top
    expect(u.s.range / base.s.range).toBeCloseTo(0.6 * 1.8);
  });

  test('Piercing: the 2 enemies behind the target within 1.5 tiles take 75%', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 2], at: END, mode: 'last' });
    const [main, b1, b2, b3] = mites(h, [4.5, 5.0, 5.5, 5.7]);
    const outOfLine = mites(h, [5.2], 1000);
    outOfLine[0].y += 0.6; outOfLine[0].x += 0; // off the line
    h.fire(t);
    expect(lost(main)).toBeCloseTo(t.s.dmg);
    expect(lost(b1)).toBeCloseTo(0.75 * t.s.dmg);
    expect(lost(b2)).toBeCloseTo(0.75 * t.s.dmg);
    expect(lost(b3)).toBe(0);
    expect(lost(outOfLine[0])).toBe(0);
    // nothing beyond 1.5 tiles
    const g = harness();
    const t2 = g.tower('shooter', { paths: [0, 0, 2], at: END, mode: 'last' });
    const [m2, far] = mites(g, [4.5, 6.2]);
    g.fire(t2);
    expect(lost(m2)).toBeGreaterThan(0);
    expect(lost(far)).toBe(0);
  });

  test('Pinning Fire: hits slow 20% for 0.6 s (bosses half); +40% crit on Slowed/Frozen; nothing at the live cap', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 3], at: ABOVE });
    const e = h.enemy('mite', { d: 7, hp: 1e6 });
    h.hit(t, e, 3);
    expect(e.slow).toBeCloseTo(0.2);
    expect(e.slowUntil).toBeCloseTo(h.ctx.time + 0.6);
    const b = h.enemy('boss', { d: 7, hp: 1e6 });
    h.hit(t, b, 3);
    expect(b.slow).toBeCloseTo(0.1);
    // crit 60% + 40% on slowed = always crits
    t.s.crit = 0.6;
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

  test('Deep Pierce: armour ignored; 4 enemies over 2.5 tiles at 90%', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 4], at: END, mode: 'last' });
    const main = h.enemy('brute', { d: 4.5, hp: 1000, armor: 3 });
    const behind = mites(h, [5.0, 5.5, 6.0, 6.8, 6.9]);
    h.fire(t);
    expect(lost(main)).toBeCloseTo(t.s.dmg); // armour 3 would otherwise leave 30%
    for (let i = 0; i < 4; i++) expect(lost(behind[i])).toBeCloseTo(0.9 * t.s.dmg);
    expect(lost(behind[4])).toBe(0);
    // bounces and fragments ignore armour too
    const g = harness();
    const t2 = g.tower('shooter', { paths: [1, 0, 4], at: END, mode: 'last' });
    const br = g.enemy('brute', { d: 4.5, hp: 1000, armor: 50 });
    g.hit(t2, br, 3);
    expect(lost(br)).toBeCloseTo(3);
  });

  test('Golden Shot: the 12th shot is x15, crits, hits all on the line (48 hit cap, falloff from 16)', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 0, 5], at: END });
    const ds: number[] = [];
    for (let i = 0; i < 60; i++) ds.push(4.0 + i * 0.04);
    const es = mites(h, ds, 1e9);
    const every = num('shooter.longshot.5', 'every');
    for (let i = 0; i < every - 1; i++) h.fire(t);
    expect(t.pips).toBe(every - 1);
    expect(t.pipsMax).toBe(every);
    const before = es.map((e) => e.hp);
    h.fire(t);
    const deltas = es.map((e, i) => before[i] - e.hp).filter((x) => x > 0);
    expect(deltas.length).toBe(48);
    const want = t.s.dmg * num('shooter.longshot.5', 'damage_mul') * Math.sqrt(16 / 48) * h.ctx.mods.critMul;
    expect(Math.min(...deltas)).toBeCloseTo(want);
    expect(h.fx.count('ability_shooter.longshot.5')).toBe(1);
    expect(t.pips).toBe(0);
    // few enemies: no falloff
    const g = harness();
    const t2 = g.tower('shooter', { paths: [0, 0, 5], at: END });
    const two = mites(g, [5, 5.5], 1e9);
    for (let i = 0; i < every - 1; i++) g.fire(t2);
    const b2 = two.map((e) => e.hp);
    g.fire(t2);
    expect(b2[0] - two[0].hp).toBeCloseTo(t2.s.dmg * 15 * g.ctx.mods.critMul);
  });
});

describe('builds and limits', () => {
  function crowd(h: Harness, n: number): SimEnemy[] {
    const out: SimEnemy[] = [];
    for (let i = 0; i < n; i++) out.push(h.enemy(i % 7 === 0 ? 'brute' : i % 5 === 0 ? 'shield' : 'mite', { d: 3 + (i % 80) * 0.12, off: ((i % 5) - 2) * 0.08, hp: 40 }));
    return out;
  }
  for (const paths of [[5, 0, 0], [0, 5, 0], [0, 0, 5], [3, 0, 2], [2, 0, 3], [0, 2, 3], [1, 4, 0], [2, 1, 2]] as [number, number, number][]) {
    test(`build ${paths.join('-')}: fires through a crowd within the 48-hit cap`, () => {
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
      expect(maxPerShot).toBeLessThanOrEqual(48);
      expect(t.dealt).toBeGreaterThan(0);
    });
  }

  test('mixed Volley 3 + Longshot 2: three piercing shots', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [3, 0, 2], at: END, mode: 'last' });
    expect(t.s.multi).toBe(2);
    const es = mites(h, [4.2, 4.3, 4.4, 4.9, 5.4], 1000);
    h.fire(t);
    expect(damaged(es)).toBe(5); // 3 main targets + pierces behind them
  });

  test('mixed Longshot 3 + Volley 2: crit on slowed plus three targets', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [2, 0, 3], at: ABOVE });
    t.s.crit = 0.6;
    const es = mites(h, [6, 7, 8], 1e6);
    for (const e of es) St.slow(e, 0.5, 100, null, h.ctx);
    h.fire(t);
    for (const e of es) expect(lost(e)).toBeCloseTo(t.s.dmg * h.ctx.mods.critMul);
  });

  test('a changed pick that removes Wind-Up gives back the normal fire rate', () => {
    const h = harness();
    const t = h.tower('shooter', { paths: [0, 2, 0], at: ABOVE });
    mites(h, [7], 1e9);
    spin(h, t, 3);
    expect(t.dynRate).toBeGreaterThan(1.4);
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
/** Real waves from `wave`, calling the next one whenever fewer than `keep` enemies are alive. */
function play(p: Play, w: Watch | null, seconds: number, wave: number, keep = 200): void {
  const { g } = p;
  inner(g).gold = 0;
  inner(g).wave = wave;
  g.start();
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    if (g.canCall && g.enemies.length < keep) g.callWave();
    g.step(1 / 60);
    if (w && i % 6 === 0) sample(p, w);
  }
}
const A: PathIx = 0, B: PathIx = 1, C: PathIx = 2;

describe('real game: each path to its showpiece', () => {
  test('Volley 5: three targets, bounces, fragments and Barrage bursts in real waves', () => {
    const p = setup([A, A, A, A, A]);
    const w = watch(p);
    expect(p.t.s.multi).toBe(2);
    expect(p.t.hk.listensDeaths).toBe(true);
    play(p, w, 40, 20);
    expect(w.shots).toBeGreaterThan(50);
    expect(p.t.kills).toBeGreaterThan(0);
    expect(p.r.calls['ability_shooter.volley.3'] ?? 0).toBeGreaterThan(0);
    expect(p.r.calls['ability_shooter.volley.4'] ?? 0).toBeGreaterThan(0);
    const bursts = p.r.calls['ability_shooter.volley.5'] ?? 0;
    expect(bursts).toBeGreaterThan(0);
    expect(bursts).toBeLessThanOrEqual(Math.ceil(w.shots / 8) + 1);
    expect(p.t.pipsMax).toBe(8);
    expect(w.maxHits).toBeGreaterThan(3);   // a barrage hits more than the three targets
    expect(w.maxHits).toBeLessThanOrEqual(48);
  });

  test('Hailstorm 5: spins up to triple speed, white-hot, sets Burning; Shred cracks up to 50%', () => {
    const p = setup([B, B, B, B, B]);
    const w = watch(p);
    play(p, w, 40, 40);
    expect(p.t.dynRate).toBeCloseTo(3);
    expect(p.t.marks & TM_SPUN).toBeTruthy();
    expect(w.burnSeen).toBeGreaterThan(0);
    expect(w.burn).toBeLessThanOrEqual(3 * Math.max(...w.dmgArgs) + 1e-6); // per-source burn cap
    expect(w.crackSeen).toBeGreaterThan(0);
    expect(w.cracked).toBeCloseTo(0.5);           // reaches its cap and never passes it
    expect(w.maxHits).toBeLessThanOrEqual(48);
  });

  test('Longshot 5 (the Lighthouse): pinning slows, piercing lines, golden shots, armour ignored', () => {
    const p = setup([C, C, C, C, C], 4);
    const w = watch(p);
    play(p, w, 40, 40);
    expect(w.slowSeen).toBeGreaterThan(0);
    expect(w.slow).toBeLessThanOrEqual(0.2 + 1e-9);
    expect(p.r.calls['ability_shooter.longshot.5'] ?? 0).toBeGreaterThan(0);
    expect(p.t.pipsMax).toBe(12);
    expect(w.maxHits).toBeGreaterThan(5);         // a golden line goes through more than main + 4 pierced
    expect(w.maxHits).toBeLessThanOrEqual(48);
    // armour: a heavily armoured stationary brute takes the full shot, not the 30% floor
    const q = setup([C, C, C, C, C], 4);
    const br = dummy(q.g, 'brute', q.t.x + 1, q.t.y + 1, 0, 120) as SimEnemy;
    expect(br.armor).toBeGreaterThan(q.t.s.dmg * 10);
    q.g.start();
    for (let i = 0; i < 120 && br.hp === br.maxHp; i++) q.g.step(1 / 60);
    expect(br.maxHp - br.hp).toBeGreaterThanOrEqual(q.t.s.dmg * 0.99);
  });
});

describe('real game: dream builds and a mix', () => {
  test('The Lawnmower (Hailstorm 2 + Volley 3): three targets at a bend, rate climbing to x2, crits bouncing', () => {
    const p = setup([B, B, A, A, A]);
    expect([...p.t.paths]).toEqual([3, 2, 0]);
    const w = watch(p);
    play(p, w, 30, 40);
    expect(p.t.s.multi).toBe(2);
    expect(p.t.dynRate).toBeCloseTo(2);
    expect(p.r.calls['ability_shooter.volley.3'] ?? 0).toBeGreaterThan(0);
    expect(w.maxHits).toBeGreaterThanOrEqual(4);  // 3 targets + a bounce
  });

  test('The Can Opener (Hailstorm 4 + Volley 1): a double stream that cracks to half and triples on a lone boss', () => {
    const p = setup([B, A, B, B, B]);
    expect([...p.t.paths]).toEqual([1, 4, 0]);
    const w = watch(p);
    const boss = dummy(p.g, 'boss', p.t.x + 0.6, p.t.y + 0.6, 0, 150) as SimEnemy;
    boss.hp = boss.maxHp = 1e15;
    p.g.start();
    run(p.g, 20);
    expect(boss.alive).toBe(true);
    // Focus Fire: the per-shot damage passed to hurt() climbs from x1 to x3 (spare shots are Triple Shot only)
    const first = w.dmgArgs[0], last = w.dmgArgs[w.dmgArgs.length - 1];
    expect(last / first).toBeCloseTo(3);
    expect(boss.cracked).toBeCloseTo(0.5);
    expect(p.r.calls['ability_shooter.hailstorm.4'] ?? 0).toBeGreaterThan(0);
  });

  test('mixed Volley 2 + Hailstorm 1 + Longshot 2: three piercing shots from a short-range fast gun', () => {
    const p = setup([A, B, C, A, C]);
    expect([...p.t.paths]).toEqual([2, 1, 2]);
    const w = watch(p);
    play(p, w, 30, 30);
    expect(p.t.s.multi).toBe(2);
    expect(w.maxHits).toBeGreaterThan(3);         // pierce hits on top of the three targets
    expect(w.maxHits).toBeLessThanOrEqual(3 * 3);
  });

  test('Hailstorm + Eagle Eye picked on one tower multiply (range x1.08, rate x2) in the real stats', () => {
    const g = rich();
    const plain = g.build('shooter', 4, 3)!;
    const both = g.build('shooter', 5, 1)!;
    grow(g, plain, [A, A, A, A, A]);
    grow(g, both, [B, C, A, A, A]);
    expect(both.s.range / plain.s.range).toBeCloseTo(0.6 * 1.8);
    expect(both.s.rate / plain.s.rate).toBeCloseTo(2.5 * 0.8);
  });
});

describe('real game: limits', () => {
  test('at the live-enemy cap Pinning Fire slows nothing; damage keeps working', () => {
    const p = setup([C, C, C, A, A], 4);
    const { g, t } = p;
    for (let i = 0; i < 450; i++) dummy(g, 'mite', 1 + (i % 30) * 0.3, 2.5, 0, 200);
    for (const e of g.enemies as SimEnemy[]) e.speed = 0;
    g.start();
    run(g, 3);
    expect(inner(g).full).toBe(true);
    expect(t.dealt).toBeGreaterThan(0);
    expect((g.enemies as SimEnemy[]).filter((e) => e.slowUntil > 0).length).toBe(0);
  });

  test('tracers: at most one per target slot per 1/30 s, thinned to a stream above 15 shots a second', () => {
    const p = setup([B, B, B, B, B]);
    const { g, r, t } = p;
    const e = dummy(g, 'mite', t.x + 0.5, t.y + 1, 0, 150) as SimEnemy;
    e.hp = e.maxHp = 1e15;
    g.start();
    run(g, 8); // spin up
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
    const e = dummy(g, 'mite', t.x + 0.5, t.y + 1, 0, 150) as SimEnemy;
    e.hp = e.maxHp = 1e15;
    g.start();
    run(g, 8);
    const name = fireSound('shooter', AGES[t.age]);
    const n0 = r.sounds.filter((x) => x === name).length;
    run(g, 1);
    const n = r.sounds.filter((x) => x === name).length - n0;
    expect(n).toBeGreaterThan(5);
    expect(n).toBeLessThanOrEqual(17);
  });

  test('a lone boss under Barrage + Triple Shot: never more than 48 hits per shot, statuses within caps', () => {
    const p = setup([A, A, A, A, A]);
    const w = watch(p);
    play(p, w, 30, 60, 450);
    expect(w.maxHits).toBeLessThanOrEqual(48);
    expect(w.slow).toBeLessThanOrEqual(0.85);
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

  test('Double and Triple Shot cards count the targets the tower really gets', () => {
    const g = rich();
    const t = g.build('shooter', 5, 1)! as SimTower;
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    const c1 = g.pickOffer(t, true)[0];
    expect(c1.numbers).toContain('1 → 2');
    g.advance(t, A);
    expect(1 + t.s.multi).toBe(2);
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    const c2 = g.pickOffer(t, true)[0];
    expect(c2.tierId).toBe('shooter.volley.2');
    expect(c2.numbers).toContain('2 → 3');
    g.advance(t, A);
    expect(1 + t.s.multi).toBe(3);
  });

  test('Hailstorm and Eagle Eye cards: the after-stats match the printed multipliers', () => {
    const g = rich();
    const t = g.build('shooter', 5, 1)!;
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    const [v, h, e] = g.pickOffer(t, true);
    expect(h.after.range / v.after.range).toBeCloseTo(0.6);
    expect(h.after.rate / v.after.rate).toBeCloseTo(2.5);
    expect(e.after.range / v.after.range).toBeCloseTo(1.8);
    expect(e.after.rate / v.after.rate).toBeCloseTo(0.8);
    expect(h.numbers).toContain(`${+(v.after.range * 0.6).toFixed(2)}`.slice(0, 3));
  });
});

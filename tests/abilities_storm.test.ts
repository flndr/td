// Storm abilities (src/abilities/storm.ts) through the harness: one behaviour test per tier, pure and mixed
// builds, and the limits (48 hits per shot, one query per struck enemy, 64 bolt segments, 10 arcs/s per Storm,
// no recursion). Behaviour and ratios, not balance numbers.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { FAMILY_MODULES } from '../src/abilities/registry';
import { stormChargeArc, shotCap, overload } from '../src/abilities/storm';
import { num } from '../src/abilities/define';
import { type SimEnemy, type SimTower } from '../src/abilities/api';
import * as St from '../src/abilities/statuses';
import { TM_CHARGING, EF_FAMILY } from '../src/data/marks';

const AT: [number, number] = [4, 3]; // tower at (4.5, 3.5): lane row y = 2.5 above (d = x + 1.61), row y = 5.5 below
const dRow1 = (x: number) => x + 1.61;
const dRow2 = (x: number) => 21.23 - x;

/** Instruments a harness: hurt calls, queries and bolt segments, per shot (reset with reset()). */
function probe(h: Harness) {
  const p = { hurts: 0, queries: 0, segs: 0, maxPts: 0, bolts: 0, reset() { p.hurts = 0; p.queries = 0; p.segs = 0; p.maxPts = 0; p.bolts = 0; } };
  const ctx = h.ctx as unknown as Record<string, unknown>;
  const hurt = h.ctx.hurt.bind(h.ctx), query = h.ctx.query.bind(h.ctx);
  ctx.hurt = (e: SimEnemy, d: number, s: SimTower | null, f: number) => { p.hurts++; return hurt(e, d, s, f); };
  ctx.query = (x: number, y: number, r: number, pad: boolean, out: SimEnemy[]) => { p.queries++; return query(x, y, r, pad, out); };
  const bolt = h.fx.bolt.bind(h.fx);
  h.fx.bolt = (pts: number[], c: string) => { p.bolts++; p.segs += (pts.length >> 1) - 1; p.maxPts = Math.max(p.maxPts, pts.length >> 1); bolt(pts, c); };
  return p;
}

/** A dense crowd on the lane row above the tower: n enemies over x 2.6..7.4 with small lane offsets. */
function crowd(h: Harness, n: number, hp = 1e9): SimEnemy[] {
  const out: SimEnemy[] = [];
  for (let i = 0; i < n; i++) {
    const x = 2.6 + (4.8 * i) / n;
    out.push(h.enemy('mite', { d: dRow1(x), off: ((i % 5) - 2) * 0.12, hp, armor: 0 }));
  }
  return out;
}
const hitCount = (es: SimEnemy[]) => es.filter((e) => e.hp < e.maxHp).length;
const baseFire = (t: SimTower, h: Harness) => FAMILY_MODULES.storm.fire!(t, h.ctx); // the family fire, any paths

describe('storm: Fork path', () => {
  test('no tiers: the family fire is the core chain (1 + chain hits, falloff per hit)', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT });
    const es = crowd(h, 30);
    expect(baseFire(t, h)).toBe(true);
    expect(hitCount(es)).toBe(1 + t.s.chain);
    const dmg = es.filter((e) => e.hp < e.maxHp).map((e) => e.maxHp - e.hp).sort((a, b) => b - a);
    expect(dmg[0]).toBeCloseTo(t.s.dmg);
    expect(dmg[1]).toBeCloseTo(t.s.dmg * 0.85);
  });

  test('fork.1 Fork: a tree, 2 per jump, falloff per generation, capped at 1 + 2 x chain', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [1, 0, 0] });
    const es = crowd(h, 60);
    const p = probe(h);
    h.fire(t);
    const n = hitCount(es);
    expect(n).toBeGreaterThan(1 + t.s.chain);
    expect(n).toBeLessThanOrEqual(1 + 2 * t.s.chain);
    expect(shotCap(t)).toBe(1 + 2 * t.s.chain);
    expect(p.queries).toBeLessThanOrEqual(n); // one query per struck enemy at most
    // generation 1 = exactly two hits at 85%
    const g1 = es.filter((e) => Math.abs(e.maxHp - e.hp - t.s.dmg * 0.85) < 1e-6).length;
    expect(g1).toBe(num('storm.fork.1', 'split'));
  });

  test('fork.2 Leaping Arc: jump 3, range x1.2, crosses to the other lane row; Fork alone cannot', () => {
    for (const leap of [false, true]) {
      const h = harness();
      const t = h.tower('storm', { at: AT, paths: [leap ? 2 : 1, 0, 0], mode: 'last' });
      const a = h.enemy('mite', { d: dRow1(4.5), hp: 1e6, armor: 0 });
      const b = h.enemy('mite', { d: dRow1(5.3), hp: 1e6, armor: 0 });
      // on the row below, a little under 3 tiles from a (try lane offsets until it is)
      let c = h.enemy('mite', { d: dRow2(4.5), hp: 1e6, armor: 0 });
      for (const off of [0.15, -0.15]) {
        if (Math.hypot(c.x - a.x, c.y - a.y) < 2.95) break;
        c.alive = false;
        c = h.enemy('mite', { d: dRow2(4.5), off, hp: 1e6, armor: 0 });
      }
      expect(Math.hypot(c.x - a.x, c.y - a.y)).toBeLessThan(2.95);
      h.fire(t);
      expect(a.hp).toBeLessThan(a.maxHp);
      expect(b.hp).toBeLessThan(b.maxHp);
      expect(c.hp < c.maxHp).toBe(leap);
      if (leap) { expect(t.s.jump).toBe(3); }
    }
    const h = harness();
    const t1 = h.tower('storm', { at: AT, paths: [1, 0, 0] });
    const t2 = h.tower('storm', { at: [4, 4], paths: [2, 0, 0] });
    expect(t2.s.range / t1.s.range).toBeCloseTo(num('storm.fork.2', 'range_mul'));
  });

  test('fork.2 sparks: kills spark a 2-jump mini chain at 40%, at most 3 per shot, never from spark kills', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [2, 0, 0] });
    const weak = crowd(h, 12, 1); // all die to the shot
    const strong: SimEnemy[] = [];
    for (let i = 0; i < 12; i++) strong.push(h.enemy('mite', { d: dRow1(2.7 + i * 0.4), off: 0.3, hp: 1e6, armor: 0 }));
    h.fire(t);
    const flagged = weak.filter((e) => e.eflags & EF_FAMILY.storm).length;
    expect(weak.filter((e) => !e.alive).length).toBeGreaterThan(3);
    expect(flagged).toBe(num('storm.fork.2', 'max_sparks'));
    const before = strong.map((e) => e.hp);
    const p = probe(h);
    h.flushDeaths();
    expect(h.fx.count('ability_storm.fork.2')).toBe(3);
    expect(p.hurts).toBeLessThanOrEqual(3 * num('storm.fork.2', 'spark_jumps'));
    const took = strong.map((e, i) => before[i] - e.hp).filter((x) => x > 0);
    expect(took.length).toBeGreaterThan(0);
    const unit = t.s.dmg * num('storm.fork.2', 'spark_damage');
    for (const x of took) expect(Math.abs(x / unit - Math.round(x / unit))).toBeLessThan(1e-6); // whole sparks at 40%
    // enemies the sparks killed were queued too, but carry no spark flag: flushing them throws nothing
    expect(h.enemies.some((e) => e.eflags & EF_FAMILY.storm)).toBe(false);
    h.flushDeaths();
    expect(h.fx.count('ability_storm.fork.2')).toBe(3);
  });

  test('fork.3 Storm Tree: first split 3, no falloff, never more than 48 hits on a huge crowd', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [3, 0, 0], lv: [0, 0, 12] });
    const es = crowd(h, 200);
    const p = probe(h);
    h.fire(t);
    const n = hitCount(es);
    expect(n).toBe(num('storm.fork.3', 'max_hits'));
    expect(p.hurts).toBeLessThanOrEqual(48);
    expect(p.queries).toBeLessThanOrEqual(48);
    expect(p.segs).toBeLessThanOrEqual(64);
    expect(p.maxPts).toBeLessThanOrEqual(16);
    const dmg = new Set(es.filter((e) => e.hp < e.maxHp).map((e) => Math.round((e.maxHp - e.hp) * 1e6)));
    expect(dmg.size).toBe(1); // no falloff
  });

  test('fork.3 first generation: 3 children of the first strike', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [3, 0, 0] });
    // a star: the target and 4 neighbours around it within 1.6, nothing else
    const a = h.enemy('mite', { d: dRow1(4.5), hp: 1e6, armor: 0 });
    const ns = [-1.2, -0.6, 0.6, 1.2].map((dx) => h.enemy('mite', { d: dRow1(4.5 + dx), hp: 1e6, armor: 0 }));
    const p = probe(h);
    h.fire(t);
    expect(a.hp).toBeLessThan(a.maxHp);
    expect(ns.filter((e) => e.hp < e.maxHp).length).toBe(4);
    expect(p.queries).toBeGreaterThan(0);
  });
});

describe('storm: Thunder path', () => {
  test('thunder.1 Thunderclap: rate x0.33, damage x4, +4 jumps, no falloff, charging mark, shake', () => {
    const h = harness();
    const t0 = h.tower('storm', { at: AT });
    const t = h.tower('storm', { at: [4, 4], paths: [0, 1, 0] });
    expect(t.s.rate / t0.s.rate).toBeCloseTo(0.33);
    expect(t.s.dmg / t0.s.dmg).toBeCloseTo(4);
    expect(t.s.chain - t0.s.chain).toBe(4);
    h.step(1 / 60);
    expect(t.marks & TM_CHARGING).toBeTruthy();
    const es = crowd(h, 40);
    h.fire(t);
    const hit = es.filter((e) => e.hp < e.maxHp);
    expect(hit.length).toBe(1 + t.s.chain);
    for (const e of hit) expect(e.maxHp - e.hp).toBeCloseTo(t.s.dmg);
    expect(h.fx.count('shake')).toBe(1);
    expect(h.fx.count('ability_storm.thunder.1')).toBe(1);
  });

  test('thunder.2 Rebound: a lone target takes 1 + chain strikes; stack +10% per shot to +100%, resets', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 2, 0] });
    const boss = h.enemy('boss', { d: dRow1(4.5), hp: 1e9, armor: 0 });
    const p = probe(h);
    h.fire(t);
    expect(p.hurts).toBe(1 + t.s.chain);
    const first = boss.maxHp - boss.hp;
    expect(first).toBeCloseTo(t.s.dmg * (1 + t.s.chain * num('storm.thunder.2', 'rebound_damage')));
    let last = first;
    for (let i = 1; i <= 14; i++) {
      const hp0 = boss.hp;
      h.fire(t);
      last = hp0 - boss.hp;
    }
    expect(last / first).toBeCloseTo(1 + num('storm.thunder.2', 'max')); // capped at +100%
    // new main target resets the stack
    const lead = h.enemy('mite', { d: dRow1(4.6), hp: 1e9, armor: 0 });
    h.fire(t);
    expect(t.aim).toBe(lead);
    expect(t.ab[1]).toBe(0);
    // in a crowd, no spare jumps: no rebound
    const h2 = harness();
    const t2 = h2.tower('storm', { at: AT, paths: [0, 2, 0] });
    const es = crowd(h2, 40);
    h2.fire(t2);
    expect(hitCount(es)).toBe(1 + t2.s.chain);
    expect(h2.fx.count('ability_storm.thunder.2')).toBe(0);
  });

  test('thunder.3 Thunderhead: every 5 s (only while a wave is on), marker then a x3 chain anywhere, boss/tile alternate', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 3, 0] });
    // a knot far out of range (row y = 8.5) and a boss elsewhere (row y = 11.5)
    const knot: SimEnemy[] = [];
    for (let i = 0; i < 6; i++) knot.push(h.enemy('mite', { d: 26 + i * 0.05, hp: 1e9, armor: 0 }));
    const boss = h.enemy('boss', { d: 35, hp: 1e9, armor: 0 });
    h.ctx.waveActive = false;
    h.step(6);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(0);
    h.ctx.waveActive = true;
    h.step(5);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(1); // marker
    expect(knot.every((e) => e.hp === e.maxHp)).toBe(true);
    h.step(0.7);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(2); // strike
    const struck = knot.filter((e) => e.hp < e.maxHp);
    expect(struck.length).toBeGreaterThan(1);
    // no falloff (Thunderclap): every struck enemy takes x3; the main one also takes Rebound's spare jumps
    const low = Math.min(...struck.map((e) => e.maxHp - e.hp));
    expect(low).toBeCloseTo(t.s.dmg * num('storm.thunder.3', 'damage_mul'));
    expect(boss.hp).toBe(boss.maxHp);
    h.step(5.6); // next marker after 5 s, strike 0.6 s later
    expect(boss.hp).toBeLessThan(boss.maxHp); // alternates to the boss
    expect(t.meter).toBeGreaterThanOrEqual(0);
  });
});

describe('storm: Static path', () => {
  test('static.1 Arc Welder: range x0.6, rate x4, damage x0.3, chain -1 (>= 2), half armour ignored', () => {
    const h = harness();
    const t0 = h.tower('storm', { at: AT });
    const t = h.tower('storm', { at: [4, 4], paths: [0, 0, 1] });
    expect(t.s.range / t0.s.range).toBeCloseTo(0.6);
    expect(t.s.rate / t0.s.rate).toBeCloseTo(4);
    expect(t.s.dmg / t0.s.dmg).toBeCloseTo(0.3);
    expect(t.s.chain).toBe(Math.max(2, t0.s.chain - 1));
    const e = h.enemy('brute', { hp: 1e6, armor: 8 });
    const taken = h.hit(t, e, 20);
    expect(taken).toBeCloseTo(20 - 4); // armour 8 counts as 4
  });

  test('static.2 Static Charge: Charges on hit; +40% Slowed, x2 Frozen', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const a = h.enemy('mite', { d: 3, hp: 1e6, armor: 0 });
    const b = h.enemy('mite', { d: 3, hp: 1e6, armor: 0 });
    const c = h.enemy('mite', { d: 3, hp: 1e6, armor: 0 });
    St.slow(b, 0.3, 5, null, h.ctx);
    St.freeze(c, h.ctx);
    expect(h.hit(t, a, 10)).toBeCloseTo(10);
    expect(St.isCharged(a, h.ctx.time)).toBe(true);
    expect(a.chargeSrc).toBe(t.id);
    expect(h.hit(t, b, 10)).toBeCloseTo(14);
    expect(h.hit(t, c, 10)).toBeCloseTo(20);
  });

  test('static.2 arcs: other towers\' hits on Charged enemies arc 30% to a neighbour, credited to the Storm; own hits and arcs never arc', () => {
    const h = harness();
    const s = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const gun = h.tower('shooter', { at: [6, 3] });
    const a = h.enemy('mite', { d: dRow1(4.5), hp: 1e6, armor: 0 });
    const n = h.enemy('mite', { d: dRow1(5.0), hp: 1e6, armor: 0 });
    h.hit(s, a, 1); // charges a
    const nHp = n.hp;
    h.ctx.time = 1;
    h.ctx.beginShot(gun);
    const taken = h.ctx.hurt(a, 100, gun, 0);
    stormChargeArc(a, gun, taken, h.ctx);
    expect(nHp - n.hp).toBeCloseTo(30);
    const dealt = s.dealt;
    // own hits do not arc
    stormChargeArc(a, s, 100, h.ctx);
    expect(s.dealt).toBe(dealt);
    // not charged any more -> nothing
    h.ctx.time = 10;
    const hp2 = n.hp;
    stormChargeArc(a, gun, 100, h.ctx);
    expect(n.hp).toBe(hp2);
  });

  test('static.2 arcs through a core-like hurt(): one arc per hit, never an arc from an arc', () => {
    const h = harness();
    const s = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const s2 = h.tower('storm', { at: [5, 3], paths: [0, 0, 2] });
    const gun = h.tower('shooter', { at: [6, 3] });
    const es = crowd(h, 20);
    for (const e of es) St.charge(e, 100, s, h.ctx);
    let arcs = 0;
    const ctx = h.ctx as unknown as Record<string, unknown>;
    const hurt = h.ctx.hurt.bind(h.ctx);
    // the call site the core is asked to add (see stormChargeArc)
    ctx.hurt = (e: SimEnemy, d: number, src: SimTower | null, f: number) => {
      const taken = hurt(e, d, src, f);
      if (e.chargeSrc !== 0 && h.ctx.time < e.chargedUntil && src && src.id !== e.chargeSrc && !(f & 8)) {
        arcs++;
        stormChargeArc(e, src, taken, h.ctx);
      }
      return taken;
    };
    h.ctx.time = 2;
    const dealt = s.dealt;
    h.ctx.beginShot(gun);
    h.ctx.hurt(es[5], 50, gun, 0);
    expect(arcs).toBe(1);               // the arc's own hit (F_NOHOOK, credited to s) did not arc again
    expect(s.dealt - dealt).toBeCloseTo(15);
    // another Storm's lightning on enemies s charged also sparks (it is "another tower")
    h.ctx.time = 3;
    s2.paths = [0, 0, 0]; h.recompute();
    h.ctx.beginShot(s2);
    h.ctx.hurt(es[6], 50, s2, 0);
    expect(arcs).toBe(2);
  });

  test('static.2 arcs are rate-limited to 10 per second per Storm', () => {
    const h = harness();
    const s = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const gun = h.tower('shooter', { at: [6, 3] });
    const es = crowd(h, 10);
    for (const e of es) St.charge(e, 100, s, h.ctx);
    let arcs = 0;
    const bolt = h.fx.bolt.bind(h.fx);
    h.fx.bolt = (p: number[], c: string) => { arcs++; bolt(p, c); };
    h.ctx.time = 5;
    // 120 hits per second for 3 s
    for (let k = 0; k < 360; k++) {
      h.ctx.time += 1 / 120;
      h.ctx.beginShot(gun);
      stormChargeArc(es[k % 10], gun, 10, h.ctx);
    }
    const per = num('storm.static.2', 'arcs_per_s');
    expect(arcs).toBeGreaterThan(per * 3 - 2);
    expect(arcs).toBeLessThanOrEqual(per * 3 + 3);
    // a Storm that no longer owns Static Charge throws none
    s.paths = [0, 0, 1]; h.recompute();
    const before = arcs;
    h.ctx.time += 1;
    stormChargeArc(es[0], gun, 10, h.ctx);
    expect(arcs).toBe(before);
  });

  test('static.3 Overload: every 0.25 s every enemy in range (<= 16) takes 25%, each arc jumping once more', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 0, 3] });
    const es = crowd(h, 60);
    const p = probe(h);
    const hits = overload(t, h.ctx);
    const inRange = es.filter((e) => (e.x - t.x) ** 2 + (e.y - t.y) ** 2 <= t.s.range ** 2).length;
    expect(hits).toBeGreaterThan(Math.min(16, inRange));
    expect(hits).toBeLessThanOrEqual(2 * num('storm.static.3', 'max_targets'));
    for (const e of es.filter((x) => x.hp < x.maxHp)) expect(e.maxHp - e.hp).toBeCloseTo(t.s.dmg * 0.25);
    expect(p.queries).toBeLessThanOrEqual(16);
    // the step hook ticks it 4 times a second
    const before = h.fx.count('ability_storm.static.3');
    h.step(1);
    expect(h.fx.count('ability_storm.static.3') - before).toBe(4);
  });
});

describe('storm: builds and limits', () => {
  const worst = (paths: [number, number, number], n = 250) => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths, lv: [0, 0, 12] });
    const es = crowd(h, n);
    // charge everything so every jump reaches its farthest
    for (const e of es) St.charge(e, 100, t, h.ctx);
    const p = probe(h);
    return { h, t, es, p };
  };

  test('pure builds 3-0-0, 0-3-0, 0-0-3 fire and stay inside the limits', () => {
    for (const paths of [[3, 0, 0], [0, 3, 0], [0, 0, 3]] as [number, number, number][]) {
      const { h, t, p } = worst(paths);
      for (let i = 0; i < 5; i++) {
        p.reset();
        expect(h.fire(t)).toBe(true);
        expect(p.hurts).toBeLessThanOrEqual(48);
        expect(p.queries).toBeLessThanOrEqual(48);
        expect(p.segs).toBeLessThanOrEqual(64);
      }
      p.reset();
      h.step(6); // timers: Thunderhead, Overload
      expect(p.hurts).toBeLessThanOrEqual(48 * 30);
    }
  });

  test('worst mix 1-1-1 (Fork + Thunderclap + Arc Welder, chain track maxed, all Charged): <= min(48, 1 + 2 x chain)', () => {
    const { h, t, es, p } = worst([1, 1, 1]);
    expect(t.s.rate).toBeCloseTo(t.def.base.rate * 0.33 * 4); // Thunderclap x Arc Welder = x1.32
    const cap = Math.min(48, 1 + 2 * t.s.chain);
    expect(shotCap(t)).toBe(cap);
    for (let i = 0; i < 20; i++) {
      p.reset();
      h.fire(t);
      expect(p.hurts).toBeLessThanOrEqual(cap);
      expect(p.queries).toBeLessThanOrEqual(cap);
      expect(p.segs).toBeLessThanOrEqual(64);
      expect(p.maxPts).toBeLessThanOrEqual(16);
    }
    expect(hitCount(es)).toBeGreaterThan(1 + t.s.chain);
  });

  test('mix 2-1-0 (Leaping Arc + Thunderclap: giant trees) and 0-2-1 (Rebound + Arc Welder: a Charged boss)', () => {
    {
      const { h, t, p } = worst([2, 1, 0]);
      p.reset();
      h.fire(t);
      expect(p.hurts).toBe(Math.min(48, 1 + 2 * t.s.chain));
      // kills spark through the death queue, still bounded
      const h2 = harness();
      const t2 = h2.tower('storm', { at: AT, paths: [2, 1, 0] });
      crowd(h2, 80, 1);
      const p2 = probe(h2);
      h2.fire(t2);
      p2.reset();
      h2.flushDeaths();
      expect(p2.hurts).toBeLessThanOrEqual(3 * 2);
    }
    {
      const h = harness();
      const t = h.tower('storm', { at: AT, paths: [0, 2, 1] });
      const boss = h.enemy('boss', { d: dRow1(4.5), hp: 1e9, armor: 4 });
      const p = probe(h);
      h.fire(t);
      expect(p.hurts).toBe(1 + t.s.chain);
      expect(boss.hp).toBeLessThan(boss.maxHp);
    }
  });

  test('a changed pick (Thunderclap -> Fork) tolerates stale slots and clears the charging mark', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 1, 0] });
    h.step(1 / 60);
    expect(t.marks & TM_CHARGING).toBeTruthy();
    t.paths = [1, 0, 0]; h.recompute();
    crowd(h, 10);
    h.fire(t);
    expect(t.marks & TM_CHARGING).toBe(0);
    expect(t.meter).toBe(-1);
  });

  test('live cap: Storm abilities are damage and Charged only, so nothing changes at the cap', () => {
    const run = (full: boolean) => {
      const h = harness();
      h.ctx.full = full;
      const t = h.tower('storm', { at: AT, paths: [1, 0, 1] });
      const es = crowd(h, 40);
      h.fire(t);
      return { hp: es.map((e) => e.hp), charged: es.filter((e) => St.isCharged(e, h.ctx.time)).length };
    };
    const a = run(false), b = run(true);
    expect(b.hp).toEqual(a.hp);
    expect(b.charged).toBe(a.charged);
  });

  test('no allocation-sensitive state leaks between shots: marks are per shot', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [1, 0, 0] });
    const es = crowd(h, 30);
    h.fire(t);
    const n1 = hitCount(es);
    for (const e of es) e.hp = e.maxHp;
    h.fire(t);
    expect(hitCount(es)).toBe(n1);
  });
});

describe('storm: bolts', () => {
  test('a long chain is drawn whole in polylines of <= 16 points; every struck enemy is a bolt point', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, lv: [0, 0, 12], paths: [0, 1, 0], mode: 'last' }); // chain 4 + 12 + 4 = 20
    const es: SimEnemy[] = [];
    for (let i = 0; i < 30; i++) es.push(h.enemy('mite', { d: 5 + i * 0.25, hp: 1e9, armor: 0 }));
    const p = probe(h);
    h.fire(t);
    const n = hitCount(es);
    expect(n).toBe(1 + t.s.chain);
    expect(p.segs).toBe(n); // tower -> first, then one segment per jump
    expect(p.maxPts).toBeLessThanOrEqual(16);
  });
});

// Storm abilities (src/abilities/storm.ts) through the harness: one behaviour test per tier, pure and mixed
// builds, and the limits (hits per shot, one query per struck enemy, bolt segments, the arc rate per Storm,
// no recursion). Every tier number is read from the generated data (num), so these tests hold through balance
// passes; the few typed numbers are shared rules from rule text, each with its source.
import { describe, expect, test } from 'bun:test';
import { harness, type Harness } from './harness';
import { FAMILY_MODULES } from '../src/abilities/registry';
import { stormChargeArc, shotCap, overload } from '../src/abilities/storm';
import { num } from '../src/abilities/define';
import { fmtNum } from '../src/abilities/cards';
import { procSound } from '../src/audio-map';
import { F_NOHOOK, type SimEnemy, type SimTower } from '../src/abilities/api';
import * as St from '../src/abilities/statuses';
import { TM_CHARGING, EF_FAMILY } from '../src/data/marks';
import { ENEMIES, SCENERY_TILES } from '../src/config';

// ---- tier numbers, all from the data
const N = {
  split: num('storm.fork.1', 'split'),
  jump: num('storm.fork.2', 'jump'), leapRange: num('storm.fork.2', 'range_mul'),
  sparkJumps: num('storm.fork.2', 'spark_jumps'), sparkDmg: num('storm.fork.2', 'spark_damage'),
  maxSparks: num('storm.fork.2', 'max_sparks'),
  treeFirst: num('storm.fork.3', 'first_split'), treeMax: num('storm.fork.3', 'max_hits'),
  clapRate: num('storm.thunder.1', 'rate_mul'), clapDmg: num('storm.thunder.1', 'damage_mul'),
  clapChain: num('storm.thunder.1', 'chain_add'),
  rebDmg: num('storm.thunder.2', 'rebound_damage'), rebPer: num('storm.thunder.2', 'per_shot'),
  rebMax: num('storm.thunder.2', 'max'),
  headEvery: num('storm.thunder.3', 'every'), headDmg: num('storm.thunder.3', 'damage_mul'),
  weldRange: num('storm.static.1', 'range_mul'), weldRate: num('storm.static.1', 'rate_mul'),
  weldDmg: num('storm.static.1', 'damage_mul'), weldChain: num('storm.static.1', 'chain_add'),
  weldArmour: num('storm.static.1', 'armour_ignore'),
  chargeDur: num('storm.static.2', 'duration'), arcShare: num('storm.static.2', 'arc_share'),
  arcsPerS: num('storm.static.2', 'arcs_per_s'), slowedMul: num('storm.static.2', 'slowed_mul'),
  frozenMul: num('storm.static.2', 'frozen_mul'),
  treeFalloff: num('storm.fork.3', 'falloff'), clapFalloff: num('storm.thunder.1', 'falloff'),
  ovTick: num('storm.static.3', 'tick'), ovMax: num('storm.static.3', 'max_targets'),
  ovDmg: num('storm.static.3', 'damage'), ovJumps: num('storm.static.3', 'extra_jump'),
};
/** Shots on one target until Rebound's stack is full, and the bonus it then gives. */
const REB_STACKS = Math.ceil(N.rebMax / N.rebPer - 1e-9);
const REB_FULL = Math.min(N.rebMax, REB_STACKS * N.rebPer);

// ---- shared rules (rule text, not tier data)
const HIT_CAP = 48;          // FINAL.md limits: hits per shot (game.ts HIT_CAP is private)
/** Storm Tree's hits per shot with `chain` jumps: 1 + hits_per_jump x chain, max_hits at most, never under Split
 *  Bolt's 1 + split x chain, and inside the 48 hits of a shot (the data's rule). */
const treeCap = (chain: number): number => {
  const split = num('storm.fork.1', 'split'), most = num('storm.fork.3', 'max_hits'), per = num('storm.fork.3', 'hits_per_jump');
  return Math.min(HIT_CAP, Math.max(1 + split * chain, Math.min(most, 1 + per * chain)));
};
const MAX_SEGS = 64;         // FINAL.md limits: bolt segments per shot
const BOLT_PTS = 16;         // points per bolt polyline the renderers keep (fx.ts BOLT_PTS)
const FALLOFF = 0.85;        // the core chain's falloff per jump / generation (game.ts fireTesla)
const FALLOFF_MIN = 0.3;     // ... never below 30% (game.ts fireTesla)
/** Damage a hit `g` generations from the first one takes when each generation loses `loss` of it. */
const fall = (dmg: number, loss: number, g: number) => dmg * Math.max(FALLOFF_MIN, Math.pow(1 - loss, g));
/** Whether every damage in `ds` is one of the falloff steps of `dmg` with `loss` per generation. */
const onSteps = (ds: number[], dmg: number, loss: number) =>
  ds.every((d) => { for (let g = 0; g <= HIT_CAP; g++) if (Math.abs(d - fall(dmg, loss, g)) < 1e-6 * dmg) return true; return false; });
const BASE_JUMP = 1.6;       // the core chain's jump range (game.ts TESLA_JUMP)
const WELD_MIN_CHAIN = 2;    // Arc Welder rule text: "chain -1 (at least 2)"
const SKY_WARN = 0.6;        // Skystrike rule text: the marker shows 0.6 s before the strike lands
const ARC_BUCKET = 0.2;      // storm.ts token bucket depth in seconds of arcs (at least one arc)
const ARC_SLACK = Math.max(1, N.arcsPerS * ARC_BUCKET) + 1;

// ---- tiles towers are built on: never scenery (SCENERY_TILES can never be built on), never the lane
const AT: [number, number] = [4, 3]; // tower at (4.5, 3.5): lane row y = 2.5 above (d = x + 1.61), row y = 5.5 below
const AT2: [number, number] = [4, 4];
const GUN_E: [number, number] = [5, 3], GUN_W: [number, number] = [3, 3], GUN_FAR: [number, number] = [6, 3];
const TILES = [AT, AT2, GUN_E, GUN_W, GUN_FAR];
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

test('every fixed tile a test builds on is buildable ground, never a scenery tile', () => {
  for (const [c, r] of TILES) expect(SCENERY_TILES.some(([sc, sr]) => sc === c && sr === r)).toBe(false);
  const g = rich();
  for (const [c, r] of TILES) expect(g.canBuild(c, r)).toBe(true);
});

describe('storm: Fork path', () => {
  test('no tiers: the family fire is the core chain (1 + chain hits, falloff per hit)', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT });
    const es = crowd(h, 30);
    expect(baseFire(t, h)).toBe(true);
    expect(hitCount(es)).toBe(1 + t.s.chain);
    const dmg = es.filter((e) => e.hp < e.maxHp).map((e) => e.maxHp - e.hp).sort((a, b) => b - a);
    expect(dmg[0]).toBeCloseTo(t.s.dmg);
    expect(dmg[1]).toBeCloseTo(t.s.dmg * FALLOFF);
  });

  test('fork.1 Fork: a tree, split per jump, falloff per generation, capped at 1 + split x chain', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [1, 0, 0] });
    const es = crowd(h, 60);
    const p = probe(h);
    h.fire(t);
    const n = hitCount(es);
    if (N.split > 1) expect(n).toBeGreaterThan(1 + t.s.chain);
    expect(shotCap(t)).toBe(Math.min(HIT_CAP, 1 + N.split * t.s.chain));
    expect(n).toBe(shotCap(t)); // a dense crowd fills the tree to its cap
    expect(p.queries).toBeLessThanOrEqual(n); // one query per struck enemy at most
    // generation 1 = exactly `split` hits, each at one step of falloff
    const g1 = es.filter((e) => Math.abs(e.maxHp - e.hp - t.s.dmg * FALLOFF) < 1e-6).length;
    expect(g1).toBe(N.split);
  });

  test('fork.2 Leaping Arc: longer jumps, more range, crosses to the other lane row; Fork alone cannot', () => {
    // a spot on the row below that the Leaping Arc jump reaches from a (searched, so it follows the data):
    // farther than the core jump, inside the tier's jump, with any lane offset an enemy may have
    const lane = 0.4 - ENEMIES.mite.r; // game.ts spawnEnemy: |off| <= 0.4 - r
    const spot = (h: Harness, a: SimEnemy) => {
      const probeE = h.enemy('mite', { d: 0, hp: 1e6, armor: 0 });
      let best: { d: number; off: number; dist: number } | null = null;
      for (let x = 1.6; x <= 8.4; x += 0.05) for (let off = -lane; off <= lane + 1e-9; off += lane / 4) {
        h.ctx.path.at(dRow2(x), off, probeE);
        const dist = Math.hypot(probeE.x - a.x, probeE.y - a.y);
        if (dist > BASE_JUMP + 0.05 && dist < N.jump - 0.05 && (!best || dist < best.dist)) best = { d: dRow2(x), off, dist };
      }
      probeE.alive = false;
      return best;
    };
    for (const leap of [false, true]) {
      const h = harness();
      const t = h.tower('storm', { at: AT, paths: [leap ? 2 : 1, 0, 0], mode: 'last' });
      const a = h.enemy('mite', { d: dRow1(4.5), hp: 1e6, armor: 0 });
      const b = h.enemy('mite', { d: dRow1(5.3), hp: 1e6, armor: 0 });
      const at = spot(h, a);
      // no such spot means the tier's jump can no longer reach the next lane row at all (its card line says it does)
      expect(at).not.toBeNull();
      const c = h.enemy('mite', { d: at!.d, off: at!.off, hp: 1e6, armor: 0 });
      h.fire(t);
      expect(a.hp).toBeLessThan(a.maxHp);
      expect(b.hp).toBeLessThan(b.maxHp);
      expect(c.hp < c.maxHp).toBe(leap);
      if (leap) { expect(t.s.jump).toBe(N.jump); }
    }
    const h = harness();
    const t1 = h.tower('storm', { at: AT, paths: [1, 0, 0] });
    const t2 = h.tower('storm', { at: AT2, paths: [2, 0, 0] });
    expect(t1.s.jump).toBe(BASE_JUMP);
    expect(t2.s.range / t1.s.range).toBeCloseTo(N.leapRange);
  });

  test('fork.2 sparks: kills spark a mini chain, capped per shot, never from spark kills', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [2, 0, 0] });
    const weak = crowd(h, 12, 1); // all die to the shot
    const strong: SimEnemy[] = [];
    for (let i = 0; i < 12; i++) strong.push(h.enemy('mite', { d: dRow1(2.7 + i * 0.4), off: 0.3, hp: 1e6, armor: 0 }));
    h.fire(t);
    const flagged = weak.filter((e) => e.eflags & EF_FAMILY.storm).length;
    const SPARKS = Math.min(weak.filter((e) => !e.alive).length, N.maxSparks);
    expect(SPARKS).toBeGreaterThan(0);
    expect(flagged).toBe(SPARKS);
    const before = strong.map((e) => e.hp);
    const p = probe(h);
    h.flushDeaths();
    expect(h.fx.count('ability_storm.fork.2')).toBe(SPARKS);
    expect(p.hurts).toBeLessThanOrEqual(SPARKS * N.sparkJumps);
    const took = strong.map((e, i) => before[i] - e.hp).filter((x) => x > 0);
    expect(took.length).toBeGreaterThan(0);
    const unit = t.s.dmg * N.sparkDmg;
    for (const x of took) expect(Math.abs(x / unit - Math.round(x / unit))).toBeLessThan(1e-6); // whole sparks
    // enemies the sparks killed were queued too, but carry no spark flag: flushing them throws nothing
    expect(h.enemies.some((e) => e.eflags & EF_FAMILY.storm)).toBe(false);
    h.flushDeaths();
    expect(h.fx.count('ability_storm.fork.2')).toBe(SPARKS);
  });

  test('fork.3 Storm Tree: wider first split, its own falloff (data), never past the hit cap on a huge crowd', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [3, 0, 0], lv: [0, 0, 12] });
    const es = crowd(h, 200);
    const p = probe(h);
    h.fire(t);
    const n = hitCount(es);
    expect(n).toBe(treeCap(t.s.chain));
    expect(p.hurts).toBeLessThanOrEqual(HIT_CAP);
    expect(p.queries).toBeLessThanOrEqual(HIT_CAP);
    expect(p.segs).toBeLessThanOrEqual(MAX_SEGS);
    expect(p.maxPts).toBeLessThanOrEqual(BOLT_PTS);
    const ds = es.filter((e) => e.hp < e.maxHp).map((e) => e.maxHp - e.hp);
    const loss = Math.min(1 - FALLOFF, N.treeFalloff);
    expect(onSteps(ds, t.s.dmg, loss)).toBe(true);
    if (loss === 0) expect(new Set(ds.map((d) => Math.round(d * 1e6))).size).toBe(1); // no falloff at all
    // without Storm Tree (Leaping Arc alone) the same crowd shows the core's falloff
    const h2 = harness();
    const t2 = h2.tower('storm', { at: AT, paths: [2, 0, 0], lv: [0, 0, 12] });
    const es2 = crowd(h2, 200);
    h2.fire(t2);
    const ds2 = es2.filter((e) => e.hp < e.maxHp).map((e) => e.maxHp - e.hp);
    expect(onSteps(ds2, t2.s.dmg, 1 - FALLOFF)).toBe(true);
    expect(Math.min(...ds2)).toBeLessThan(t2.s.dmg * FALLOFF + 1e-6);
  });

  test('fork.3 first generation: the first strike splits wider than Fork does', () => {
    // a star: the target and n neighbours on a circle inside the jump range, each farther than a jump from every
    // other neighbour (possible for n <= 5), so only the first strike's own split decides how many are hit
    const n = Math.min(N.treeFirst + 1, 5);
    const star = (paths: [number, number, number]) => {
      const h = harness();
      const t = h.tower('storm', { at: AT, paths });
      const a = h.enemy('mite', { d: dRow1(4.5), hp: 1e6, armor: 0 });
      a.d = 100; // the main target by any mode
      const r = 0.95 * t.s.jump!;
      const ns: SimEnemy[] = [];
      for (let i = 0; i < n; i++) {
        const e = h.enemy('mite', { d: 0, hp: 1e6, armor: 0 });
        e.x = a.x + r * Math.cos((2 * Math.PI * i) / n); e.y = a.y + r * Math.sin((2 * Math.PI * i) / n);
        ns.push(e);
      }
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(Math.hypot(ns[i].x - ns[j].x, ns[i].y - ns[j].y)).toBeGreaterThan(t.s.jump!);
      h.fire(t);
      expect(a.hp).toBeLessThan(a.maxHp);
      return hitCount(ns);
    };
    expect(star([3, 0, 0])).toBe(Math.min(n, N.treeFirst));
    expect(star([2, 0, 0])).toBe(Math.min(n, N.split)); // the same jump range without Storm Tree
  });
});

describe('storm: Thunder path', () => {
  test('thunder.1 Thunderclap: slower, harder, more jumps, its own falloff (data), charging mark, shake', () => {
    const h = harness();
    const t0 = h.tower('storm', { at: AT });
    const t = h.tower('storm', { at: AT2, paths: [0, 1, 0] });
    expect(t.s.rate / t0.s.rate).toBeCloseTo(N.clapRate);
    expect(t.s.dmg / t0.s.dmg).toBeCloseTo(N.clapDmg);
    expect(t.s.chain - t0.s.chain).toBe(N.clapChain);
    h.step(1 / 60);
    expect(t.marks & TM_CHARGING).toBeTruthy();
    const es = crowd(h, 1 + t.s.chain + 20);
    h.fire(t);
    const hit = es.filter((e) => e.hp < e.maxHp);
    expect(hit.length).toBe(Math.min(HIT_CAP, 1 + t.s.chain));
    // a linear chain: the i-th strongest hit is i generations out
    const ds = hit.map((e) => e.maxHp - e.hp).sort((x, y) => y - x);
    const loss = Math.min(1 - FALLOFF, N.clapFalloff);
    ds.forEach((d, i) => expect(d).toBeCloseTo(fall(t.s.dmg, loss, i)));
    expect(h.fx.count('shake')).toBe(1);
    expect(h.fx.count('ability_storm.thunder.1')).toBe(1);
    // a combat proc sound, never the pick fanfare
    expect(h.sounds).toContain(procSound(true));
    expect(h.sounds.some((n) => n === 'ability' || n === 'ability_big')).toBe(false);
  });

  test('thunder.2 Rebound: a lone target takes 1 + chain strikes; the stack grows per shot to its cap, resets', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 2, 0] });
    const boss = h.enemy('boss', { d: dRow1(4.5), hp: 1e9, armor: 0 });
    const p = probe(h);
    h.fire(t);
    expect(p.hurts).toBe(1 + t.s.chain);
    const first = boss.maxHp - boss.hp;
    expect(first).toBeCloseTo(t.s.dmg * (1 + t.s.chain * N.rebDmg));
    // the stack: +per_shot per consecutive shot on the same target, then it stays at its cap
    let last = first;
    for (let i = 1; i <= REB_STACKS + 3; i++) {
      const hp0 = boss.hp;
      h.fire(t);
      last = hp0 - boss.hp;
      if (i === 1) expect(last / first).toBeCloseTo(1 + Math.min(N.rebMax, N.rebPer));
    }
    expect(last / first).toBeCloseTo(1 + REB_FULL); // capped at +max
    expect(REB_FULL).toBeCloseTo(N.rebMax);
    // new main target resets the stack
    const lead = h.enemy('mite', { d: dRow1(4.6), hp: 1e9, armor: 0 });
    h.fire(t);
    expect(t.aim).toBe(lead);
    expect(t.ab[1]).toBe(0);
    // in a crowd, no spare jumps: no rebound
    const h2 = harness();
    const t2 = h2.tower('storm', { at: AT, paths: [0, 2, 0] });
    const es = crowd(h2, 1 + t2.s.chain + 20);
    h2.fire(t2);
    expect(hitCount(es)).toBe(1 + t2.s.chain);
    expect(h2.fx.count('ability_storm.thunder.2')).toBe(0);
  });

  test('thunder.3 Thunderhead: on its timer (only while a wave is on), marker then a multiplied chain anywhere, boss/tile alternate', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 3, 0] });
    // a knot far out of range (row y = 8.5) and a boss elsewhere (row y = 11.5)
    const knot: SimEnemy[] = [];
    for (let i = 0; i < 6; i++) knot.push(h.enemy('mite', { d: 26 + i * 0.05, hp: 1e9, armor: 0 }));
    const boss = h.enemy('boss', { d: 35, hp: 1e9, armor: 0 });
    h.ctx.waveActive = false;
    const EVERY = N.headEvery;
    h.step(EVERY + 1);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(0);
    h.ctx.waveActive = true;
    h.step(EVERY - 2 / 60);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(0); // not yet: two steps short of `every` (wave time only)
    h.step(2 / 60);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(1); // marker
    expect(knot.every((e) => e.hp === e.maxHp)).toBe(true);
    h.step(SKY_WARN - 2 / 60);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(1); // the strike waits for its warning
    h.step(4 / 60);
    expect(h.fx.count('ability_storm.thunder.3')).toBe(2); // strike
    const struck = knot.filter((e) => e.hp < e.maxHp);
    expect(struck.length).toBeGreaterThan(1);
    // Thunderclap's falloff (data) on a x damage_mul strike; the main one also takes Rebound's spare jumps
    const low = Math.min(...struck.map((e) => e.maxHp - e.hp));
    const clapLoss = Math.min(1 - FALLOFF, N.clapFalloff);
    if (clapLoss === 0) expect(low).toBeCloseTo(t.s.dmg * N.headDmg);
    else expect(low).toBeGreaterThanOrEqual(t.s.dmg * N.headDmg * FALLOFF_MIN - 1e-6);
    expect(boss.hp).toBe(boss.maxHp);
    h.step(EVERY + SKY_WARN); // next marker one period after the strike, its strike SKY_WARN later
    expect(boss.hp).toBeLessThan(boss.maxHp); // alternates to the boss
    expect(h.sounds).toContain(procSound(true));
    expect(h.sounds.some((n) => n === 'ability' || n === 'ability_big')).toBe(false);
    expect(t.meter).toBeGreaterThanOrEqual(0);
  });
});

describe('storm: Fork + Thunderclap', () => {
  test('with Fork, Thunderclap multiplies only the first strike; the tree\'s jumps deal normal damage per second; a linear chain keeps it', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [1, 1, 0], lv: [0, 0, 4] });
    const es = crowd(h, 120);
    h.fire(t);
    const ds = es.filter((e) => e.hp < e.maxHp).map((e) => e.maxHp - e.hp).sort((x, y) => y - x);
    expect(ds.length).toBe(shotCap(t));
    expect(ds[0]).toBeCloseTo(t.s.dmg);                          // the first strike: x damage_mul (in t.s.dmg)
    const loss = Math.min(1 - FALLOFF, N.clapFalloff);
    // every later strike: divided by damage_mul x rate_mul (normal damage per second at the slow beat), with falloff
    const tree = t.s.dmg / (N.clapDmg * N.clapRate);
    expect(onSteps(ds.slice(1), tree, loss)).toBe(true);
    expect(ds[1]).toBeCloseTo(fall(tree, loss, 1));
    // per second, a later strike equals what the same tower without Thunderclap deals per hit per second
    const h0 = harness();
    const t0 = h0.tower('storm', { at: AT, paths: [1, 0, 0], lv: [0, 0, 4] });
    expect(tree * t.s.rate).toBeCloseTo(t0.s.dmg * t0.s.rate);
    // Thunderclap alone (linear chain): every hit keeps the multiplier (falloff aside)
    const h2 = harness();
    const t2 = h2.tower('storm', { at: AT, paths: [0, 1, 0], lv: [0, 0, 4] });
    const es2 = crowd(h2, 120);
    h2.fire(t2);
    const ds2 = es2.filter((e) => e.hp < e.maxHp).map((e) => e.maxHp - e.hp).sort((x, y) => y - x);
    ds2.forEach((d, i) => expect(d).toBeCloseTo(fall(t2.s.dmg, loss, i)));
  });
});

describe('storm: Static path', () => {
  test('static.2 Static Charge: an enemy this Storm Charged jumps once more; Charged by another Storm or without the tier, no', () => {
    const shot = (paths: [number, number, number], chargedBy: 'self' | 'other' | 'none') => {
      const h = harness();
      const t = h.tower('storm', { at: AT, paths, lv: [0, 0, 4] });
      const other = h.tower('storm', { at: AT2 });
      const es = crowd(h, 150);
      if (chargedBy !== 'none') for (const e of es) St.charge(e, 100, chargedBy === 'self' ? t : other, h.ctx);
      h.fire(t);
      return { n: hitCount(es), chain: t.s.chain };
    };
    const plain = shot([0, 0, 2], 'none');
    expect(plain.n).toBe(1 + plain.chain);                        // a linear chain
    expect(shot([0, 0, 2], 'other').n).toBe(1 + plain.chain);     // Charged by someone else: nothing extra
    expect(shot([0, 0, 1], 'self').n).toBe(1 + plain.chain);      // Arc Welder alone: no Static Charge, nothing extra
    const self = shot([0, 0, 2], 'self');
    expect(self.n).toBeGreaterThan(1 + plain.chain);              // every Charged node branches once more
    expect(self.n).toBeLessThanOrEqual(Math.min(HIT_CAP, 1 + 2 * plain.chain));
  });


  test('static.1 Arc Welder: shorter, faster, lighter, one jump fewer (at least 2), part of armour ignored', () => {
    const h = harness();
    const t0 = h.tower('storm', { at: AT });
    const t = h.tower('storm', { at: AT2, paths: [0, 0, 1] });
    expect(t.s.range / t0.s.range).toBeCloseTo(N.weldRange);
    expect(t.s.rate / t0.s.rate).toBeCloseTo(N.weldRate);
    expect(t.s.dmg / t0.s.dmg).toBeCloseTo(N.weldDmg);
    expect(t.s.chain).toBe(Math.max(WELD_MIN_CHAIN, t0.s.chain + N.weldChain));
    const e = h.enemy('brute', { hp: 1e6, armor: 8 });
    const taken = h.hit(t, e, 20);
    expect(h.hit(t0, e, 20)).toBeCloseTo(20 - 8);                 // without the tier: all of the armour
    expect(taken).toBeCloseTo(20 - 8 * (1 - N.weldArmour));        // with it: part of the armour ignored
    // NOTE: the core's F_HALFARMOR is the only armour control a hook has, so armour_ignore must stay 0.5;
    // if this fails, the data was changed to a share the module cannot deliver (see storm.ts halfArmour).
  });

  test('static.2 Static Charge: Charges on hit; bonus on Slowed, more on Frozen', () => {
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
    expect(h.hit(t, b, 10)).toBeCloseTo(10 * N.slowedMul);
    expect(h.hit(t, c, 10)).toBeCloseTo(10 * N.frozenMul);
    // Charged lasts `duration`
    h.ctx.time += N.chargeDur - 0.05;
    expect(St.isCharged(a, h.ctx.time)).toBe(true);
    h.ctx.time += 0.1;
    expect(St.isCharged(a, h.ctx.time)).toBe(false);
    // without the tier: no charge, no cold bonus
    const t1 = h.tower('storm', { at: AT2, paths: [0, 0, 1] });
    const d = h.enemy('mite', { d: 3, hp: 1e6, armor: 0 });
    St.freeze(d, h.ctx);
    expect(h.hit(t1, d, 10)).toBeCloseTo(10);
    expect(St.isCharged(d, h.ctx.time)).toBe(false);
  });

  test('static.2 arcs: other towers\' hits on Charged enemies arc a share to a neighbour, credited to the Storm; own hits and arcs never arc', () => {
    const h = harness();
    const s = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const gun = h.tower('shooter', { at: GUN_FAR });
    const a = h.enemy('mite', { d: dRow1(4.5), hp: 1e6, armor: 0 });
    const n = h.enemy('mite', { d: dRow1(5.0), hp: 1e6, armor: 0 });
    h.hit(s, a, 1); // charges a
    const nHp = n.hp;
    h.ctx.time = N.chargeDur / 2; // still Charged
    h.ctx.beginShot(gun);
    const taken = h.ctx.hurt(a, 100, gun, 0);
    stormChargeArc(a, gun, taken, h.ctx);
    expect(nHp - n.hp).toBeCloseTo(100 * N.arcShare);
    const dealt = s.dealt;
    // own hits do not arc
    stormChargeArc(a, s, 100, h.ctx);
    expect(s.dealt).toBe(dealt);
    // not charged any more -> nothing
    h.ctx.time = N.chargeDur + 1;
    const hp2 = n.hp;
    stormChargeArc(a, gun, 100, h.ctx);
    expect(n.hp).toBe(hp2);
  });

  test('static.2 arcs through a core-like hurt(): one arc per hit, never an arc from an arc', () => {
    const h = harness();
    const s = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const s2 = h.tower('storm', { at: GUN_E, paths: [0, 0, 2] });
    const gun = h.tower('shooter', { at: GUN_FAR });
    const es = crowd(h, 20);
    for (const e of es) St.charge(e, 100, s, h.ctx);
    let arcs = 0;
    const ctx = h.ctx as unknown as Record<string, unknown>;
    const hurt = h.ctx.hurt.bind(h.ctx);
    // the call site the core is asked to add (see stormChargeArc)
    ctx.hurt = (e: SimEnemy, d: number, src: SimTower | null, f: number) => {
      const taken = hurt(e, d, src, f);
      if (e.chargeSrc !== 0 && h.ctx.time < e.chargedUntil && src && src.id !== e.chargeSrc && !(f & F_NOHOOK)) {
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
    expect(s.dealt - dealt).toBeCloseTo(50 * N.arcShare);
    // another Storm's lightning on enemies s charged also sparks (it is "another tower")
    h.ctx.time = 3;
    s2.paths = [0, 0, 0]; h.recompute();
    h.ctx.beginShot(s2);
    h.ctx.hurt(es[6], 50, s2, 0);
    expect(arcs).toBe(2);
  });

  test('static.2 arcs are rate-limited per second per Storm', () => {
    const h = harness();
    const s = h.tower('storm', { at: AT, paths: [0, 0, 2] });
    const gun = h.tower('shooter', { at: GUN_FAR });
    const es = crowd(h, 10);
    for (const e of es) St.charge(e, 100, s, h.ctx);
    let arcs = 0;
    const bolt = h.fx.bolt.bind(h.fx);
    h.fx.bolt = (p: number[], c: string) => { arcs++; bolt(p, c); };
    h.ctx.time = 5;
    // far more hits per second than the arc rate, for 3 s
    const per = N.arcsPerS;
    const hps = Math.max(120, Math.ceil(12 * per));
    for (let k = 0; k < 3 * hps; k++) {
      h.ctx.time += 1 / hps;
      h.ctx.beginShot(gun);
      stormChargeArc(es[k % 10], gun, 10, h.ctx);
    }
    expect(arcs).toBeGreaterThan(per * 3 - 2);
    expect(arcs).toBeLessThanOrEqual(per * 3 + ARC_SLACK); // + the full bucket at the start
    // a Storm that no longer owns Static Charge throws none
    s.paths = [0, 0, 1]; h.recompute();
    const before = arcs;
    h.ctx.time += 1;
    stormChargeArc(es[0], gun, 10, h.ctx);
    expect(arcs).toBe(before);
  });

  test('static.3 Overload: each tick every enemy in range (up to the cap) takes a share, each arc jumping on', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, paths: [0, 0, 3] });
    const es = crowd(h, 150);
    const p = probe(h);
    const hits = overload(t, h.ctx);
    const inRange = es.filter((e) => (e.x - t.x) ** 2 + (e.y - t.y) ** 2 <= t.s.range ** 2).length;
    const OV = N.ovMax;
    expect(inRange).toBeGreaterThan(OV); // more in range than the cap, so the cap shows
    if (N.ovJumps > 0) expect(hits).toBeGreaterThan(Math.min(OV, inRange));
    else expect(hits).toBe(Math.min(OV, inRange));
    expect(hits).toBeLessThanOrEqual(Math.min(HIT_CAP, (1 + N.ovJumps) * OV));
    for (const e of es.filter((x) => x.hp < x.maxHp)) expect(e.maxHp - e.hp).toBeCloseTo(t.s.dmg * N.ovDmg);
    expect(p.queries).toBeLessThanOrEqual(OV * N.ovJumps);
    // the step hook ticks it once per `tick`
    const before = h.fx.count('ability_storm.static.3');
    h.step(1);
    const ticks = h.fx.count('ability_storm.static.3') - before;
    expect(ticks).toBeGreaterThanOrEqual(Math.floor(1 / N.ovTick - 1e-6));
    expect(ticks).toBeLessThanOrEqual(Math.ceil(1 / N.ovTick + 1e-6));
    // without the tier: no ring
    const h2 = harness();
    h2.tower('storm', { at: AT, paths: [0, 0, 2] });
    crowd(h2, 60);
    h2.step(1);
    expect(h2.fx.count('ability_storm.static.3')).toBe(0);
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
        expect(p.hurts).toBeLessThanOrEqual(HIT_CAP);
        expect(p.queries).toBeLessThanOrEqual(HIT_CAP);
        expect(p.segs).toBeLessThanOrEqual(MAX_SEGS);
      }
      p.reset();
      const T = 6;
      h.step(T); // timers: Thunderhead, Overload; each strike or tick is one shot of at most HIT_CAP hits
      const shots = (paths[1] >= 3 ? Math.ceil(T / N.headEvery) + 1 : 0) + (paths[2] >= 3 ? Math.ceil(T / N.ovTick) + 1 : 0);
      expect(p.hurts).toBeLessThanOrEqual(HIT_CAP * shots);
    }
  });

  test('worst mix 1-1-1 (Fork + Thunderclap + Arc Welder, chain track maxed, all Charged): <= min(hit cap, 1 + split x chain)', () => {
    const { h, t, es, p } = worst([1, 1, 1]);
    expect(t.s.rate).toBeCloseTo(t.def.base.rate * N.clapRate * N.weldRate); // both multiply
    const cap = Math.min(HIT_CAP, 1 + N.split * t.s.chain);
    expect(shotCap(t)).toBe(cap);
    for (let i = 0; i < 20; i++) {
      p.reset();
      h.fire(t);
      expect(p.hurts).toBeLessThanOrEqual(cap);
      expect(p.queries).toBeLessThanOrEqual(cap);
      expect(p.segs).toBeLessThanOrEqual(MAX_SEGS);
      expect(p.maxPts).toBeLessThanOrEqual(BOLT_PTS);
    }
    if (N.split > 1) expect(hitCount(es)).toBeGreaterThan(1 + t.s.chain);
  });

  test('mix 2-1-0 (Leaping Arc + Thunderclap: giant trees) and 0-2-1 (Rebound + Arc Welder: a Charged boss)', () => {
    {
      const { h, t, p } = worst([2, 1, 0]);
      p.reset();
      h.fire(t);
      expect(p.hurts).toBe(Math.min(HIT_CAP, 1 + N.split * t.s.chain));
      // kills spark through the death queue, still bounded
      const h2 = harness();
      const t2 = h2.tower('storm', { at: AT, paths: [2, 1, 0] });
      crowd(h2, 80, 1);
      const p2 = probe(h2);
      h2.fire(t2);
      p2.reset();
      h2.flushDeaths();
      expect(p2.hurts).toBeLessThanOrEqual(N.maxSparks * N.sparkJumps);
    }
    {
      const h = harness();
      const t = h.tower('storm', { at: AT, paths: [0, 2, 1] });
      const boss = h.enemy('boss', { d: dRow1(4.5), hp: 1e9, armor: 4 });
      const p = probe(h);
      h.fire(t);
      expect(p.hurts).toBe(Math.min(HIT_CAP, 1 + t.s.chain));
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
  test('a long chain is drawn whole in short polylines; every struck enemy is a bolt point', () => {
    const h = harness();
    const t = h.tower('storm', { at: AT, lv: [0, 0, 12], paths: [0, 1, 0], mode: 'last' }); // chain track + Thunderclap
    expect(1 + t.s.chain).toBeGreaterThan(BOLT_PTS); // long enough to need more than one polyline
    const es: SimEnemy[] = [];
    for (let i = 0; i < t.s.chain + 11; i++) es.push(h.enemy('mite', { d: 5 + i * 0.25, hp: 1e9, armor: 0 }));
    const p = probe(h);
    h.fire(t);
    const n = hitCount(es);
    expect(n).toBe(Math.min(HIT_CAP, 1 + t.s.chain));
    expect(p.segs).toBe(Math.min(MAX_SEGS, n)); // tower -> first, then one segment per jump
    expect(p.maxPts).toBeLessThanOrEqual(BOLT_PTS);
  });
});

// =====================================================================================================
// Second pass: the real Game (src/game.ts) with real picks, real waves and the core's own call sites.
// =====================================================================================================
import type { Game } from '../src/game';
import type { Enemy, Tower } from '../src/types';
import { rich, advanceTo, dummy, run, recorder } from './helpers';

type Spy = {
  maxShotHits: number;              // most hits any shot reached (the core's own counter)
  stormShot: Map<number, number>;   // storm shot mark -> its lightning hits (no F_NOHOOK)
  arcs: number;                     // storm hits flagged F_NOHOOK (Static Charge arcs, kill sparks)
  far: number;                      // storm hits on enemies farther than range + 4 tiles from the tower
  struck: Set<Enemy>;
};
/** Wraps the real game's hurt() (core fire functions, ctx.hurt and the Static Charge call site all go through it). */
function spy(g: Game): Spy {
  const G = g as unknown as { hurt(e: Enemy, d: number, s: SimTower | null, f: number): number; shotHits: number; shotMark: number };
  const s: Spy = { maxShotHits: 0, stormShot: new Map(), arcs: 0, far: 0, struck: new Set() };
  const hurt = G.hurt.bind(g);
  G.hurt = (e, d, src, f) => {
    const alive = e.alive;
    const r = hurt(e, d, src, f);
    if (G.shotHits > s.maxShotHits) s.maxShotHits = G.shotHits;
    if (src && src.type === 'storm' && alive) {
      s.struck.add(e);
      if (f & F_NOHOOK) s.arcs++;
      else s.stormShot.set(G.shotMark, (s.stormShot.get(G.shotMark) ?? 0) + 1);
      if (Math.hypot(e.x - src.x, e.y - src.y) > src.s.range + 4) s.far++;
    }
    return r;
  };
  return s;
}
const maxOf = (m: Map<number, number>) => Math.max(0, ...m.values());

/** A Storm built at AT with picks: the build pick, then one per advance to Future. */
function stormWith(g: Game, picks: [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2], at: [number, number] = AT): Tower {
  const t = g.build('storm', at[0], at[1])!;
  expect(t).toBeTruthy();
  expect(t.pendingPicks).toBe(1);
  expect(g.pick(t, picks[0])).toBe(true);
  advanceTo(g, t, 5, (_t, i) => picks[i + 1]);
  expect(t.age).toBe(5);
  return t;
}
/** Stationary enemies along the lane row above the tower (x 2.6 .. 7.4). */
function wall(g: Game, n: number, type: 'mite' | 'brute' = 'mite'): Enemy[] {
  const out: Enemy[] = [];
  for (let i = 0; i < n; i++) out.push(dummy(g, type, 2.6 + (4.8 * i) / n, 2.5, ((i % 5) - 2) * 0.12, 60));
  return out;
}
/** Real waves from `wave` on, calling the next one whenever allowed, for `seconds`. */
function waves(g: Game, wave: number, seconds: number): void {
  const w = g as unknown as { wave: number; lives: number };
  w.lives = 1e9;
  w.wave = wave;
  g.start();
  for (let i = 0; i < seconds * 60; i++) { g.step(1 / 60); if (g.canCall && g.enemies.length < 300) g.callWave(); }
}

describe('storm in the real game: paths to the top, dream builds, limits', () => {
  test('The Web (Fork 3): trees of more than 1 + chain hits, never past the hit cap; sparks from kills; in real waves', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = stormWith(g, [0, 0, 0]);
    expect(t.paths).toEqual([3, 0, 0]);
    g.upgrade(t, 2, 12); // chain track up: Storm Tree still stops at its cap
    expect((t as SimTower).s.jump).toBe(N.jump);
    const sp = spy(g);
    wall(g, 120);
    run(g, 2);
    expect(maxOf(sp.stormShot)).toBe(treeCap((t as SimTower).s.chain));
    expect(sp.maxShotHits).toBeLessThanOrEqual(HIT_CAP);
    // real waves at a high world age: kills throw sparks (death queue), still inside the cap
    const g2 = rich({ fx: r.fx, sfx: r.sfx });
    const t2 = stormWith(g2, [0, 0, 0]);
    const sp2 = spy(g2);
    waves(g2, 40, 40);
    expect(t2.dealt).toBeGreaterThan(0);
    expect(maxOf(sp2.stormShot)).toBeGreaterThan(1 + t2.s.chain);
    expect(sp2.maxShotHits).toBeLessThanOrEqual(HIT_CAP);
    expect(r.calls['ability_storm.fork.2'] ?? 0).toBeGreaterThan(0);
    expect(sp2.arcs).toBeGreaterThan(0); // spark hits
  });

  test('Hammer of the Sky (Thunder 3): slow giant beats, a lone boss hit 1 + chain times, sky bolts far out of range', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = stormWith(g, [1, 1, 1]);
    expect(t.paths).toEqual([0, 3, 0]);
    const sp = spy(g);
    const boss = dummy(g, 'boss', 4.5, 2.5, 0, 60);
    run(g, 0.05);
    expect(maxOf(sp.stormShot)).toBe(Math.min(HIT_CAP, 1 + t.s.chain)); // first shot: main hit + spare jumps rebounding
    expect(r.calls.shake ?? 0).toBeGreaterThan(0);
    void boss;
    // Thunderhead: a knot far down the lane and a real wave on the board; the knot is struck from the sky
    const g2 = rich({ fx: r.fx, sfx: r.sfx });
    stormWith(g2, [1, 1, 1]);
    const knot: Enemy[] = [];
    for (let i = 0; i < 30; i++) knot.push(dummy(g2, 'mite', 6.05 + (i % 10) * 0.09, 11.5, ((i % 3) - 1) * 0.2, 60));
    const sp2 = spy(g2);
    const before = r.calls['ability_storm.thunder.3'] ?? 0;
    waves(g2, 1, Math.max(12, 2 * (N.headEvery + SKY_WARN) + 2)); // at least two Thunderhead periods
    expect((r.calls['ability_storm.thunder.3'] ?? 0) - before).toBeGreaterThanOrEqual(2);
    expect(knot.some((e) => sp2.struck.has(e))).toBe(true);
    expect(sp2.far).toBeGreaterThan(0);
    expect(sp2.maxShotHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('Overload (Static 3): rings every tick, everything near Charged, other towers\' hits spark within the arc rate', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = stormWith(g, [2, 2, 2]);
    expect(t.paths).toEqual([0, 0, 3]);
    expect(g.build('shooter', GUN_E[0], GUN_E[1])).toBeTruthy();
    expect(g.build('shooter', GUN_W[0], GUN_W[1])).toBeTruthy();
    const es = wall(g, 40, 'brute');
    for (const e of es) { e.hp = e.maxHp = 1e12; }
    const sp = spy(g);
    const ring0 = r.calls['ability_storm.static.3'] ?? 0;
    run(g, 4);
    const rings = (r.calls['ability_storm.static.3'] ?? 0) - ring0;
    const per = 4 / N.ovTick;
    expect(rings).toBeGreaterThanOrEqual(per - 1);
    expect(rings).toBeLessThanOrEqual(per + 1);
    expect(es.filter((e) => St.isCharged(e as SimEnemy, (g as unknown as { time: number }).time)).length).toBeGreaterThan(0);
    const aps = N.arcsPerS;
    expect(sp.arcs).toBeGreaterThan(0);
    expect(sp.arcs).toBeLessThanOrEqual(4 * aps + ARC_SLACK); // + the bucket (ARC_BUCKET s of arcs)
    expect(sp.maxShotHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('The Grid (Static 2 + Fork 1) next to two Shooters in real waves: forked, Charged, sparking', () => {
    const g = rich();
    const t = g.build('storm', AT[0], AT[1])!;
    g.pick(t, 2);
    advanceTo(g, t, 4, () => 2);
    expect(t.paths).toEqual([0, 0, 2]);
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    g.advance(t, 0);
    expect(t.paths).toEqual([1, 0, 2]);
    expect(g.build('shooter', GUN_E[0], GUN_E[1])).toBeTruthy();
    expect(g.build('shooter', GUN_W[0], GUN_W[1])).toBeTruthy();
    const sp = spy(g);
    waves(g, 60, 40);
    expect(t.dealt).toBeGreaterThan(0);
    expect(sp.arcs).toBeGreaterThan(0);
    // Static Charge's extra jumps (Charged enemies) may grow a shot past 1 + split x chain, never past the hit cap
    expect(maxOf(sp.stormShot)).toBeLessThanOrEqual(HIT_CAP);
    expect(sp.maxShotHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('worst mix 1-1-1 with the chain track maxed on a 250-enemy wall: every shot <= min(hit cap, 1 + split x chain)', () => {
    const g = rich();
    const t = stormWith(g, [0, 1, 2]);
    expect(t.paths).toEqual([1, 1, 1]);
    g.upgrade(t, 2, 12);
    const cap = Math.min(HIT_CAP, 1 + N.split * t.s.chain);
    const es = wall(g, 250);
    for (const e of es) St.charge(e as SimEnemy, 100, t as SimTower, (g as unknown as { ctx: never }).ctx);
    const sp = spy(g);
    run(g, 3);
    expect(sp.stormShot.size).toBeGreaterThanOrEqual(4);
    expect(maxOf(sp.stormShot)).toBeLessThanOrEqual(cap);
    expect(maxOf(sp.stormShot)).toBeGreaterThan(1 + t.s.chain);
    expect(sp.maxShotHits).toBeLessThanOrEqual(HIT_CAP);
  });

  test('live cap (450 alive): the Storm keeps striking, nothing it does moves an enemy', () => {
    const g = rich();
    const t = stormWith(g, [0, 1, 2]);
    const es: Enemy[] = [];
    for (let i = 0; i < 460; i++) es.push(dummy(g, 'brute', 1 + (i % 9), [2.5, 5.5, 8.5][i % 3], 0, 60));
    for (const e of es) { e.hp = e.maxHp = 1e12; }
    const d0 = es.map((e) => e.d);
    run(g, 1);
    expect((g as unknown as { full: boolean }).full).toBe(true);
    expect(t.dealt).toBeGreaterThan(0);
    expect(es.map((e) => e.d)).toEqual(d0);
    expect(es.every((e) => e.pushed === 0)).toBe(true);
  });
});

describe('storm pick cards in the real game', () => {
  /** The numbers a card line shows, in order, rounded the way the card rounds them ("2,587", "3.0" -> "3"). */
  const shown = (line: string) => (line.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => fmtNum(parseFloat(x.replace(/,/g, ''))));
  const want = (xs: number[]) => xs.map(fmtNum);
  type S = { rate: number; dmg: number; range: number; chain: number; jump: number };
  const stats = (t: Tower): S => { const s = (t as SimTower).s; return { rate: s.rate, dmg: s.dmg, range: s.range, chain: s.chain, jump: s.jump ?? BASE_JUMP }; };
  /** What the card of `id` should show: before = the tower as the card sees it (after the age step, before the
   *  tier), after = the tower once the tier is taken (stats and the module's own shot cap). */
  const expected = (id: string, b: S, a: S, cap: number): number[] => {
    switch (id) {
      case 'storm.fork.1': return [1 + b.chain, cap];                       // Hits per shot before -> after
      case 'storm.fork.2': return [b.jump, a.jump];                         // Jump before -> after tiles
      case 'storm.fork.3': return [cap];                                    // No falloff; up to <cap> hits
      case 'storm.thunder.1': return [b.rate, a.rate, b.dmg, a.dmg, a.chain - b.chain];
      case 'storm.thunder.2': return [Math.min(HIT_CAP, 1 + a.chain)];       // Lone target: strikes
      case 'storm.thunder.3': return [N.headEvery, N.headDmg * a.dmg];      // Every <every> s: <x dmg> chain
      case 'storm.static.1': return [b.rate, a.rate, b.range, a.range];
      case 'storm.static.2': return [N.arcShare * 100];                     // Others' hits spark <share>%
      case 'storm.static.3': return [N.ovTick, N.ovMax, N.ovDmg * a.dmg];   // Every <tick> s: up to <max> in range for
    }
    throw new Error(id);
  };
  /** Reads the card for path p from the game's pickOffer (the pick banked at the age step, so the card's "before"
   *  is the tower as it stands), takes the pick and checks the line against what the tower now has. */
  const checkCard = (g: Game, t: Tower, p: 0 | 1 | 2, wrong: string[]) => {
    const card = g.pickOffer(t, false)[p];
    expect(card.tierId).not.toBeNull();
    const b = stats(t);
    expect(g.pick(t, p)).toBe(true);
    const a = stats(t);
    const id = card.tierId!;
    const ok = JSON.stringify(shown(card.numbers)) === JSON.stringify(want(expected(id, b, a, shotCap(t as SimTower))));
    if (!ok) wrong.push(`${id}: "${card.numbers}" but the tier gives ${want(expected(id, b, a, shotCap(t as SimTower))).join(', ')}`);
    // the stats the card's "after" column shows are the ones the tower really gets
    expect(card.after.rate).toBeCloseTo(a.rate);
    expect(card.after.dmg).toBeCloseTo(a.dmg);
    expect(card.after.range).toBeCloseTo(a.range);
    expect(card.after.chain).toBe(a.chain);
    return id;
  };
  const toNextAge = (g: Game, t: Tower) => {
    while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
    expect(g.advance(t, null)).toBe(true);
    expect(t.pendingPicks).toBe(1);
  };

  test('every card line shows what the tier then does, with the current numbers', () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const p of [0, 1, 2] as const) {
      const g = rich();
      const t = g.build('storm', AT[0], AT[1])!;
      seen.add(checkCard(g, t, p, wrong));      // tier 1 at build
      toNextAge(g, t);
      seen.add(checkCard(g, t, p, wrong));      // tier 2 at Modern
      toNextAge(g, t);
      seen.add(checkCard(g, t, p, wrong));      // tier 3 at Future
    }
    // tier-1 cards offered late, on a tower with the chain track maxed and other tiers owned
    for (const [first, second, late] of [[1, 2, 0], [2, 0, 1], [0, 1, 2]] as [0 | 1 | 2, 0 | 1 | 2, 0 | 1 | 2][]) {
      const g = rich();
      const t = g.build('storm', AT[0], AT[1])!;
      g.pick(t, first);
      toNextAge(g, t);
      g.pick(t, second);
      toNextAge(g, t);
      g.upgrade(t, 2, 12);
      seen.add(checkCard(g, t, late, wrong));
    }
    expect(seen.size).toBe(9);
    expect(wrong).toEqual([]);
  });

  test('the cards\' promises in play: Fork reaches its shown cap on a crowd, Rebound strikes a lone boss the shown number of times', () => {
    const g = rich();
    const t = g.build('storm', AT[0], AT[1])! as SimTower;
    g.pick(t, 0);                              // Fork at build
    toNextAge(g, t);
    g.pick(t, 1);                              // Thunderclap at Modern
    toNextAge(g, t);                           // Rebound offered at Future
    const card = g.pickOffer(t, false)[1];
    expect(card.tierId).toBe('storm.thunder.2');
    g.pick(t, 1);
    expect(shown(card.numbers)).toEqual(want([Math.min(HIT_CAP, 1 + t.s.chain)]));
    // a lone boss: main hit + every jump rebounding
    const sp = spy(g);
    dummy(g, 'boss', 4.5, 2.5, 0, 60).speed = 0;
    run(g, 0.05);
    expect(maxOf(sp.stormShot)).toBe(Math.min(HIT_CAP, 1 + t.s.chain));
    // a crowd: Fork's tree fills the cap its card showed (shotCap)
    const g2 = rich();
    const t2 = g2.build('storm', AT[0], AT[1])! as SimTower;
    const fork = g2.pickOffer(t2, false)[0];
    g2.pick(t2, 0);
    expect(shown(fork.numbers)[1]).toBe(fmtNum(shotCap(t2)));
    const sp2 = spy(g2);
    wall(g2, 120);
    run(g2, 1);
    expect(maxOf(sp2.stormShot)).toBe(shotCap(t2));
  });
});

// The element layer after the review (third pass, CORE): pulls along a winding lane, the spreadShare rule, the
// fight's status classes, the new enemies (Resistant, Revenant, Medic, Phantom) and the section-28 tests the review
// found missing (gravity and an area weapon, a reduced frame rate, Frost with persistent zones, chain reactions
// under load with the real elements, gravity on a bending lane).
import { describe, expect, test } from 'bun:test';
import { ELEMENT_IDS, type ElementId, type NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import { createTestFight, type EnemyView, type FightTest, type TowerView } from '../src/rpg/sim';
import { defineElement, type ElementImpl } from '../src/rpg/sim/elements/core';
import type { CoreEnemy } from '../src/rpg/sim/elements/core/engine';
import {
  ALL_ELEMENTS, ALL_MECHANICS, addTower, coreOf, elementBench, foe, kOf, meterOf, probe, skip, stateOf,
} from '../src/rpg/sim/elements/core/testkit';
import { ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';

const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as unknown as { pausedUntil: number }).pausedUntil = 1e9; };
const STATUS_TICKS = Math.round(LIM.tick * 60);
const set = (e: EnemyView, o: Record<string, number>) => Object.assign(e as object, o);
/** Every node of these branches of an element, every rank, in order. */
function branches(el: ElementId, ...ids: string[]): [NodeId, number][] {
  return ELEMENTS[el].nodes.filter((n) => ids.includes(n.branch ?? '')).map((n) => [n.id, n.ranks.length] as [NodeId, number]);
}

/* ================================================================== pulls along the lane (review finding 10) */

describe('gravity on a bending lane (review finding 10, section 28)', () => {
  // a hairpin: down x=3, across, up x=5; the two stretches are 2 tiles apart in a straight line, far along the lane
  const HAIRPIN: [number, number][] = [[3, -1], [3, 9], [5, 9], [5, -1]];
  function scene() {
    const b = elementBench({ element: 'gravity', waypoints: HAIRPIN, tile: [7, 4] });
    hold(b.f, b.t);
    const a = foe(b.f, 6, { hp: 1e9, speed: 0 });            // the anchor, on the first stretch
    const ahead = foe(b.f, 7, { hp: 1e9, speed: 0 });         // one tile further along the lane
    const behind = foe(b.f, 5.2, { hp: 1e9, speed: 0 });
    const across = foe(b.f, 15, { hp: 1e9, speed: 0 });       // the other stretch: near in a line, 9 along the lane
    return { ...b, a, ahead, behind, across };
  }

  test('the scene: the enemy across the hairpin is near in a straight line and far along the lane', () => {
    const { a, across } = scene();
    expect(Math.hypot(a.x - across.x, a.y - across.y)).toBeLessThan(2.5);
    expect(across.d - a.d).toBeGreaterThan(8);
  });

  test('ctx.pull: only enemies ahead of the anchor within the radius ALONG THE LANE, back to it, never past it', () => {
    const { f, t, a, ahead, behind, across } = scene();
    let n = 0;
    probe(f, t, (ctx) => { n = ctx.pull(a, 2.5, 3); });
    expect(n).toBe(1);
    expect(stateOf(ahead)!.pullLeft).toBeGreaterThan(0);
    expect(stateOf(across)?.pullLeft ?? 0).toBe(0);
    expect(stateOf(behind)?.pullLeft ?? 0).toBe(0);
    const d0 = across.d;
    for (let k = 0; k < 120; k++) { f.step(); f.drainEvents(); expect(ahead.d).toBeGreaterThanOrEqual(a.d - 1e-9); }
    expect(ahead.d).toBeCloseTo(a.d, 6);                     // drawn in to the anchor, not past it
    expect(across.d).toBe(d0);
  });

  test('a pulling zone does the same: the enemy across the hairpin is left alone', () => {
    const { f, t, a, ahead, across } = scene();
    probe(f, t, (ctx) => { ctx.zone({ x: a.x, y: a.y, r: 2.5, seconds: 2, pull: 2, every: 0.1, merge: false }); });
    const d0 = across.d, e0 = ahead.d;
    skip(f, 60);
    expect(across.d).toBe(d0);
    expect(ahead.d).toBeLessThan(e0);
    expect(ahead.d).toBeGreaterThanOrEqual(a.d - 1e-9);
  });

  test('the real Gravity tree on the hairpin: no enemy is ever moved forward, off the lane or across the bend', () => {
    const f = createTestFight({ seed: 3, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS, waypoints: HAIRPIN });
    f.addGold(1e13);
    for (const [tile, w] of [[[4, 4], 'cannon'], [[4, 6], 'railgun'], [[6, 4], 'missile']] as const) {
      addTower(f, { weapon: w, tile: [tile[0], tile[1]], element: 'gravity', nodes: branches('gravity', ['attraction', 'compression', 'displacement'][tile[0] % 3]) });
    }
    const es: EnemyView[] = [];
    for (let k = 0; k < 40; k++) es.push(f.spawn('grunt', { d: 0.5 + k * 0.4, hp: 5e4, speed: 0.6, wave: 30 }));
    const last = new Map<number, number>();
    let forward = 0, jump = 0, pulled = 0;
    for (let k = 0; k < 1500; k++) {
      f.step(); f.drainEvents();
      for (const e of es) {
        if (!e.alive) continue;
        const d0 = last.get(e.id);
        if (d0 !== undefined) {
          const step = e.d - d0;
          if (step > (e as unknown as { speed: number }).speed / 60 + 1e-9) forward++;
          if (-step > LIM.pull.perTick + 1e-9) jump++;
          if (step < 0) pulled++;
        }
        last.set(e.id, e.d);
      }
    }
    expect(pulled).toBeGreaterThan(0);
    expect(forward).toBe(0);
    expect(jump).toBe(0);
  });
});

describe('Gravitational Collapse (section 10: Critical Density at the threshold; the keystone adds a collapse at maximum)', () => {
  const COMPRESSION = branches('gravity', 'compression');
  const DENSITY = COMPRESSION.filter(([id]) => id !== 'e:gravity/gravitational-collapse');
  function bench(collapse: boolean) {
    const b = elementBench({ element: 'gravity', nodes: collapse ? COMPRESSION : DENSITY });
    hold(b.f, b.t);
    const S = (id: string) => b.f.tower(b.t.id)!.sheet.stats[id];
    return { ...b, S };
  }
  test('with the keystone an enemy still implodes at the threshold, exactly as without it', () => {
    const run = (collapse: boolean) => {
      const { f, t, S } = bench(collapse);
      const e = foe(f, 7, { hp: 1e9, speed: 0 }), n = foe(f, 7.3, { hp: 1e9, speed: 0 });
      expect(S('gravity.max')).toBeGreaterThan(S('gravity.implodeAt') + 10);
      const h = n.hp;
      probe(f, t, (ctx) => ctx.apply(e, S('gravity.implodeAt') + 5));
      skip(f, 2);
      return { n: coreOf(f).counts.explosions, meter: meterOf(e, 'gravity'), dmg: h - n.hp, d: n.d };
    };
    const plain = run(false), full = run(true);
    expect(plain.n).toBe(1);
    expect(full).toEqual(plain);
  });
  test('reaching maximum Pressure: exactly one collapse, all the Pressure, the bonus damage and a pull back to the enemy, never past it', () => {
    const { f, t, S } = bench(true);
    const e = foe(f, 4, { hp: 1e9, speed: 0 }), ahead = foe(f, 4.8, { hp: 1e9, speed: 0 }), behind = foe(f, 3.5, { hp: 1e9, speed: 0 });
    const max = S('gravity.max');
    const h = ahead.hp;
    probe(f, t, (ctx) => ctx.apply(e, max));
    skip(f, 1);
    expect(coreOf(f).counts.explosions).toBe(1);
    expect(meterOf(e, 'gravity')).toBe(0);
    const dmg = S('dps') * S('gravity.implodeDamage') / 100 * S('gravity.collapseBonus') * max / S('gravity.implodeAt');
    expect(h - ahead.hp).toBeCloseTo(dmg, 3);
    const b0 = behind.d;
    for (let k = 0; k < 90; k++) { f.step(); f.drainEvents(); expect(ahead.d).toBeGreaterThanOrEqual(e.d - 1e-9); expect(behind.d).toBeLessThanOrEqual(b0 + 1e-9); }
    expect(ahead.d).toBeLessThan(4.8);
    expect(coreOf(f).counts.explosions).toBe(1);
    // its own guard: at maximum again at once, no second collapse until it has passed
    probe(f, t, (ctx) => ctx.apply(e, max));
    skip(f, 30);
    expect(coreOf(f).counts.explosions).toBe(1);
  });
  test('a crowd under a Compression tower implodes at least as often with the keystone as without it', () => {
    const run = (collapse: boolean) => {
      const f = createTestFight({ seed: 6, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS, waypoints: [[4, -1], [4, 13]] });
      f.addGold(1e13);
      addTower(f, { weapon: 'cannon', tile: [5, 6], element: 'gravity', nodes: collapse ? COMPRESSION : DENSITY });
      for (let k = 0; k < 40; k++) f.spawn('grunt', { d: 0.5 + k * 0.25, off: ((k % 5) - 2) * 0.08, hp: 1e6, speed: 0.5, wave: 30 });
      skip(f, 1200);
      return coreOf(f).counts.explosions;
    };
    const plain = run(false), full = run(true);
    expect(plain).toBeGreaterThan(0);
    expect(full).toBeGreaterThanOrEqual(plain);
  });
});

/* ================================================================== the spreadShare rule (review finding 6) */

describe('a spread never passes on more than spreadShare of its source (review finding 6)', () => {
  let got = 0;
  const SPREAD: ElementImpl = defineElement({ id: 'poison', potency: () => 1, abilities: [{ mechanic: 'poison.toxicity', on: 'tick', run() {} }] });
  function scene(amount: number, targets: number, burst = false) {
    const { f, t } = elementBench({ elements: [SPREAD], element: 'poison' });
    hold(f, t);
    const src = foe(f, 6, { hp: 1e9, speed: 0 });
    const others = [6.2, 6.4, 6.6, 5.8, 5.6, 5.4].map((d) => foe(f, d, { hp: 1e9, speed: 0 }));
    probe(f, t, (ctx) => ctx.apply(src, 50));
    probe(f, t, (ctx) => { got = ctx.spread(src.x, src.y, 2, amount, { targets, exclude: src, burst }); });
    return others.map((e) => meterOf(e, 'poison'));
  }
  test('"X% to each of N": X each while N x X stays within spreadShare of the meter; shared beyond it', () => {
    const small = scene(10, 3);                                // 3 x 10 = 30 <= 0.8 x 50
    expect(got).toBe(3);
    expect(small.filter((m) => m > 0)).toEqual([10, 10, 10]);
    const big = scene(30, 6);                                  // 6 x 30 = 180 > 40: 40 / 6 each
    expect(big.filter((m) => m > 0).length).toBe(6);
    for (const m of big) expect(m).toBeCloseTo(LIM.spreadShare * 50 / 6, 9);
    expect(big.reduce((a, b) => a + b, 0)).toBeCloseTo(LIM.spreadShare * 50, 9);
  });
  test('a burst of the tower\'s own (Frost\'s nova) is not a share of the source and is not capped', () => {
    const b = scene(30, 6, true);
    for (const m of b) expect(m).toBe(30);
  });
});

/* ================================================================== the fight's status classes */

describe('the fight\'s status classes (Elite is a tier, not a class)', () => {
  test('build-up by class: normal, large, champion and boss as before; an elite resists like its class', () => {
    const { f, t } = elementBench({ element: 'poison' });
    hold(f, t);
    const es: EnemyView[] = [
      f.spawn('grunt', { d: 5, speed: 0, hp: 1e6 }),
      f.spawn('grunt', { d: 5.5, speed: 0, hp: 1e6, tier: 'elite' }),
      f.spawn('juggernaut', { d: 6, speed: 0, hp: 1e6 }),
      f.spawn('juggernaut', { d: 6.5, speed: 0, hp: 1e6, tier: 'elite' }),
      f.spawn('grunt', { d: 7, speed: 0, hp: 1e6, tier: 'champion' }),
      f.spawn('colossus', { d: 8, speed: 0, hp: 1e8 }),
    ];
    const cls = es.map((e) => (e as unknown as CoreEnemy).statusClass());
    expect(cls).toEqual(['normal', 'normal', 'large', 'large', 'champion', 'boss']);
    probe(f, t, (ctx) => { for (const e of es) ctx.apply(e, 50); });
    const R = LIM.resist as Record<string, number>;
    es.forEach((e, i) => expect(meterOf(e, 'poison')).toBeCloseTo(50 * R[cls[i]], 9));
    expect(R.normal).toBe(1); expect(R.large).toBe(1); expect(R.champion).toBe(0.6); expect(R.boss).toBe(0.4);
  });

  test('pull budgets and resistances by class: a boss is moved less than a normal enemy', () => {
    const { f, t } = elementBench({ element: 'gravity' });
    hold(f, t);
    const a = foe(f, 4, { hp: 1e9, speed: 0 });
    const n = f.spawn('grunt', { d: 5, speed: 0, hp: 1e9 });
    const b = f.spawn('colossus', { d: 5, off: 0.3, speed: 0, hp: 1e9 });
    probe(f, t, (ctx) => ctx.pull(a, 3, 0.5));
    expect(stateOf(n)!.pullLeft).toBeCloseTo(0.5 * LIM.pull.resist.normal, 9);
    expect(stateOf(b)!.pullLeft).toBeCloseTo(0.5 * LIM.pull.resist.boss, 9);
    expect(LIM.pull.resist.boss).toBeLessThan(LIM.pull.resist.normal);
  });
});

/* ================================================================== the new enemies */

describe('the new enemies', () => {
  test('Resistant: an element status lasts half as long (EnemyView.statusTime), and so do the cuts', () => {
    const { f, t } = elementBench({ element: 'radiation' });
    hold(f, t);
    const plain = f.spawn('grunt', { d: 6, speed: 0, hp: 1e6 });
    const tough = f.spawn('grunt', { d: 7, speed: 0, hp: 1e6, mods: ['resistant'] });
    expect(tough.statusTime).toBe(0.5);
    probe(f, t, (ctx) => { ctx.apply(plain, 50); ctx.apply(tough, 50); });
    skip(f, STATUS_TICKS + 1);
    const k = kOf('radiation');
    const left = (e: EnemyView) => stateOf(e)!.until[k] - f.time;
    expect(left(tough) / left(plain)).toBeLessThan(0.55);
    const cut = (e: EnemyView) => stateOf(e)!.regenCutUntil - f.time;
    expect(cut(tough)).toBeLessThan(cut(plain));
    // the plain enemy keeps its Contamination after the Resistant one has lost it
    skip(f, Math.ceil(left(tough) * 60) + 2 * STATUS_TICKS);
    expect(meterOf(tough, 'radiation')).toBe(0);
    expect(meterOf(plain, 'radiation')).toBeGreaterThan(0);
  });

  test('a real Revenant repairs itself less under Radiation (its own repair reads the regeneration cut)', () => {
    const run = (dirty: boolean) => {
      const { f, t } = elementBench({ element: 'radiation' });
      hold(f, t);
      const e = f.spawn('revenant', { d: 7, speed: 0, hp: 1e4 });
      set(e, { hp: 4e3 });
      if (dirty) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, STATUS_TICKS + 1); }
      const mul = coreOf(f).regenMul(e as unknown as CoreEnemy);
      const hp = e.hp;
      for (let i = 0; i < 4; i++) { if (dirty) probe(f, t, (ctx) => ctx.apply(e, 1)); skip(f, 15); }
      return { gain: e.hp - hp, mul };
    };
    const clean = run(false), dirty = run(true);
    expect(clean.gain).toBeGreaterThan(0);
    expect(dirty.mul).toBeLessThan(1);
    expect(dirty.gain / clean.gain).toBeCloseTo(dirty.mul, 1);
  });

  test('a real Medic heals a contaminated enemy less (healing by another reads the heal cut)', () => {
    const run = (dirty: boolean) => {
      const { f, t } = elementBench({ element: 'radiation' });
      hold(f, t);
      const e = f.spawn('grunt', { d: 7, speed: 0, hp: 1e4 });
      f.spawn('medic', { d: 7.3, speed: 0, hp: 1e6 });
      set(e, { hp: 4e3 });
      if (dirty) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, STATUS_TICKS + 1); }
      const mul = coreOf(f).healMul(e as unknown as CoreEnemy);
      const hp = e.hp;
      for (let i = 0; i < 8; i++) { if (dirty) probe(f, t, (ctx) => ctx.apply(e, 1)); skip(f, 30); }
      return { gain: e.hp - hp, mul };
    };
    const clean = run(false), dirty = run(true);
    expect(clean.gain).toBeGreaterThan(0);
    expect(dirty.mul).toBeLessThan(1);
    expect(dirty.gain / clean.gain).toBeCloseTo(dirty.mul, 1);
  });

  test('a hidden enemy (a Phantom\'s cloak): no chain jumps to it, no spread picks it; zones and its own status still hurt it', () => {
    const { f, t } = elementBench({ element: 'poison' });
    hold(f, t);
    const a = foe(f, 6, { hp: 1e9, speed: 0 });
    const hid = foe(f, 6.2, { hp: 1e9, speed: 0 });
    const seen = foe(f, 6.6, { hp: 1e9, speed: 0 });
    probe(f, t, (ctx) => ctx.apply(hid, 60));                // poisoned before it hid
    set(hid, { hidden: 1 });
    let reached: number[] = [];
    probe(f, t, (ctx) => { ctx.chain(a, { jumps: 2, range: 1.5, amount: 10 }); reached = ctx.reached.map((e) => e.id); });
    expect(reached).toEqual([seen.id]);
    probe(f, t, (ctx) => ctx.apply(a, 80));
    const m0 = meterOf(hid, 'poison');
    probe(f, t, (ctx) => ctx.spread(a.x, a.y, 2, 10, { targets: 8, exclude: a }));
    expect(meterOf(hid, 'poison')).toBe(m0);
    expect(meterOf(seen, 'poison')).toBeGreaterThan(0);
    const hp = hid.hp;
    probe(f, t, (ctx) => { ctx.zone({ x: hid.x, y: hid.y, r: 0.5, seconds: 2, dps: 100, merge: false }); });
    skip(f, 30);
    set(hid, { hidden: 1 });
    expect(hid.hp).toBeLessThan(hp);
  });
});

/* ================================================================== section 28: the tests the review found missing */

describe('section 28 (the review\'s missing tests)', () => {
  test('gravity makes crowds denser for an area weapon: a Cannon hits more enemies per shell with a Gravity tower', () => {
    const run = (gravity: boolean) => {
      const f = createTestFight({ seed: 5, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS });
      f.addGold(1e13);
      const can = addTower(f, { weapon: 'cannon', tile: [5, 6] });
      if (gravity) addTower(f, { weapon: 'railgun', tile: [3, 6], element: 'gravity', nodes: branches('gravity', 'attraction') });
      for (let k = 0; k < 40; k++) f.spawn('grunt', { d: 0.5 + k * 0.5, hp: 1e9, speed: 0.5, wave: 30 });
      let hits = 0, shots = 0;
      for (let k = 0; k < 900; k++) {
        f.step();
        for (const ev of f.drainEvents()) {
          if (ev.tower !== can.id) continue;
          if (ev.type === 'fire') shots++;
          if ((ev.type === 'hit' || ev.type === 'crit') && ev.cause !== 'element') hits++;
        }
      }
      return hits / Math.max(1, shots);
    };
    const plain = run(false), dense = run(true);
    expect(plain).toBeGreaterThan(0);
    expect(dense).toBeGreaterThan(plain * 1.1);
  });

  test('a reduced frame rate (20 frames a second) runs the same fight as 60 frames a second, every element on', () => {
    const run = (fps: number) => {
      const f = createTestFight({ seed: 9, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS });
      f.addGold(1e13);
      const tiles: [number, number][] = [];
      for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) tiles.push([c, r]);
      ELEMENT_IDS.forEach((el, i) => addTower(f, { weapon: (['gunner', 'cannon', 'arc', 'missile'] as const)[i % 4], tile: tiles[i * 3], element: el, nodes: branches(el, ELEMENTS[el].branches[i % 3].id) }));
      for (let k = 0; k < 80; k++) f.spawn('grunt', { d: 0.5 + k * 0.2, hp: 4000, speed: 0.6, wave: 30 });
      const frames = 10 * fps;
      let ticks = 0;
      for (let k = 0; k < frames; k++) { ticks += f.frame(1 / fps); f.drainEvents(); }
      return { ticks, hp: f.enemies.reduce((a, e) => a + (e.alive ? Math.round(e.hp) : 0), 0), kills: f.stats.kills, counts: { ...coreOf(f).counts } };
    };
    const a = run(60), b = run(20);
    expect(b.ticks).toBe(a.ticks);
    expect(b).toEqual(a);
  });

  test('Frost with persistent zones: chilled enemies stay longer in a pool and take more of it', () => {
    const run = (frost: boolean) => {
      const f = createTestFight({ seed: 4, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS, waypoints: [[4, -1], [4, 13]] });
      f.addGold(1e13);
      const pool = addTower(f, { weapon: 'gunner', tile: [3, 3], element: 'poison' });
      hold(f, pool);
      if (frost) addTower(f, { weapon: 'gunner', tile: [5, 6], element: 'frost', nodes: branches('frost', 'permafrost') });
      const es: EnemyView[] = [];
      for (let k = 0; k < 12; k++) es.push(f.spawn('grunt', { d: 0.5 + k * 0.3, hp: 1e9, speed: 0.6, wave: 30 }));
      let made = false, zone = 0;
      for (let k = 0; k < 900; k++) {
        // a lasting pool on the lane by the Frost tower, from the start (it lasts its longest, zones.maxSeconds)
        if (!made) { probe(f, f.tower(pool.id)!, (ctx) => { ctx.zone({ x: 4.5, y: 6.5, r: 1.2, seconds: 30, dps: 100, merge: false }); }, 0, 'poison.residue'); made = true; }
        f.step();
        for (const ev of f.drainEvents()) if (ev.tower === pool.id && (ev.type === 'hit' || ev.type === 'crit') && ev.cause === 'element') zone += ev.amount;
      }
      return zone;
    };
    const plain = run(false), chilled = run(true);
    expect(plain).toBeGreaterThan(0);
    expect(chilled).toBeGreaterThan(plain * 1.05);
  });

  test('chain reactions under load with the real elements: 24 towers, 300 enemies, deterministic, nothing stuck, every queue drained', () => {
    const run = () => {
      const f = createTestFight({ seed: 13, mechanics: ALL_MECHANICS, elements: ALL_ELEMENTS });
      f.addGold(1e13);
      const tiles: [number, number][] = [];
      for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) tiles.push([c, r]);
      const W = ['gunner', 'cannon', 'railgun', 'missile', 'arc', 'beam'] as const;
      for (let i = 0; i < 24 && i < tiles.length; i++) {
        const el = ELEMENT_IDS[i % 8];
        addTower(f, { weapon: W[i % 6], tile: tiles[i], element: el, nodes: branches(el, ELEMENTS[el].branches[i % 3].id) });
      }
      const len = f.lane.len;
      for (let k = 0; k < 300; k++) f.spawn((['grunt', 'runner', 'juggernaut', 'revenant', 'medic', 'phantom'] as const)[k % 6], { d: 0.5 + (k / 300) * len * 0.7, off: ((k % 7) - 3) * 0.08, hp: 6000, speed: 0.3, wave: 40 });
      let stuck = 0, worst = 0;
      const c = coreOf(f);
      for (let k = 0; k < 1500 && f.enemies.some((e) => e.alive); k++) {
        const a = performance.now(); f.step(); worst = Math.max(worst, performance.now() - a); f.drainEvents();
        for (const e of f.enemies) { const st = stateOf(e); if (e.alive && st && st.pending) { const q = c as unknown as { etrigs: { e: unknown }[]; etrigHead: number }; if (!q.etrigs.slice(q.etrigHead).some((x) => x.e === e)) stuck++; } }
      }
      skip(f, 30);
      return { kills: f.stats.kills, counts: { ...c.counts }, waiting: c.waiting, stuck, worst, dropped: f.stats.droppedBy ?? {} };
    };
    const a = run(), b = run();
    expect(a.counts).toEqual(b.counts);
    expect(a.kills).toBe(b.kills);
    expect(a.kills).toBeGreaterThan(100);
    expect(a.counts.thresholds).toBeGreaterThan(0);
    expect(a.counts.spreads).toBeGreaterThan(0);
    expect(a.stuck).toBe(0);
    expect(a.waiting).toEqual({ enemy: 0, tower: 0, deaths: 0 });
    console.log(`element load: ${a.kills} kills, ${a.counts.thresholds} thresholds, ${a.counts.spreads} spreads, ${a.counts.carried} carried, dropped ${JSON.stringify(a.dropped)}, worst tick ${a.worst.toFixed(1)} ms`);
  });
});

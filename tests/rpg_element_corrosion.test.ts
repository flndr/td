// Corrosion: its tree's mechanics in the fight, with the numbers read from the data (src/rpg/data/elements/corrosion.ts)
// so that a balance pass never has to touch a test. Owner: the Corrosion owner.
//
// How armour and extra damage taken are read: an elemental hit of 100000 with no armour ignored (armorIgnore 0) and
// the same with all armour ignored (armorIgnore 1); their difference is the armour left, their size the extra damage
// taken (the game's pipeline: extra damage taken, then armour with its shred).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as CORROSION } from '../src/rpg/sim/elements/corrosion';
import { CAPS, ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';
import { addTower, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip, stateOf } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.corrosion;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
const pct = (v: number) => v / 100;
/** One status tick and a frame (ELEMENT_LIMITS.tick). */
const TICK = Math.round(LIM.tick * 60) + 1;
const stacksOf = (e: EnemyView) => stateOf(e)?.stacks[3] ?? 0;   // corrosion is ELEMENT_IDS[3]

const ARMOUR = 1000;
const PROBE = 1e5;
/** The share of e's armour taken away now and the extra damage it takes (see the top). */
function read(f: FightTest, t: TowerView, e: EnemyView, armour = ARMOUR): { shred: number; amp: number } {
  const h0 = e.hp;
  probe(f, t, (ctx) => ctx.damage(e, PROBE, { armorIgnore: 1 }));
  const full = h0 - e.hp;
  const h1 = e.hp;
  probe(f, t, (ctx) => ctx.damage(e, PROBE, { armorIgnore: 0 }));
  const cut = h1 - e.hp;
  return { shred: armour > 0 ? 1 - (full - cut) / armour : 0, amp: full / PROBE - 1 };
}

const A_PEN: [NodeId, number][] = [['e:corrosion/corrosive-potency', 3], ['e:corrosion/material-penetration', 3]];
const A_EXPOSED: [NodeId, number][] = [['e:corrosion/corrosive-potency', 1], ['e:corrosion/material-penetration', 1], ['e:corrosion/persistent-erosion', 1], ['e:corrosion/exposed-structure', 1]];
const A_FULL: [NodeId, number][] = [...A_PEN, ['e:corrosion/persistent-erosion', 3], ['e:corrosion/exposed-structure', 1], ['e:corrosion/armour-dissolution', 1]];
const RESIDUE: [NodeId, number][] = [['e:corrosion/acid-potency', 1], ['e:corrosion/corrosive-residue', 1]];
const WASTELAND: [NodeId, number][] = [...RESIDUE, ['e:corrosion/pool-expansion', 1], ['e:corrosion/persistent-acid', 1], ['e:corrosion/acid-wasteland', 1]];
const FATIGUE: [NodeId, number][] = [['e:corrosion/structural-weakness', 1], ['e:corrosion/material-fatigue', 1]];
const RUPTURE: [NodeId, number][] = [...FATIGUE, ['e:corrosion/critical-degradation', 1]];
const COLLAPSE: [NodeId, number][] = [...RUPTURE, ['e:corrosion/fragmentation', 1], ['e:corrosion/structural-collapse', 1]];

describe('coverage', () => {
  test('every corrosion mechanic has an ability and every corrosion stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/corrosion.ts'), 'utf8');
    expect(elementCoverage(DEF, CORROSION, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('the element can be chosen (no stub left)', () => {
    expect(DEF.stub).toBeUndefined();
    expect(CORROSION).not.toBeNull();
  });
});

describe('Corrosion (the root)', () => {
  test('it takes away strip % of the armour per 10 Corrosion, at most `most`, and no extra damage', () => {
    const { f, t } = elementBench({ element: 'corrosion' });
    hold(f, t);
    const e = foe(f, 7, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 30));
    skip(f, TICK);
    let r = read(f, t, e);
    expect(r.shred).toBeCloseTo(3 * pct(base('corrosion.strip')), 6);
    expect(r.amp).toBeCloseTo(0, 9);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICK);
    r = read(f, t, e);
    expect(r.shred).toBeCloseTo(pct(base('corrosion.most')), 6);
    expect(meterOf(e, 'corrosion')).toBe(base('corrosion.max'));
  });

  test('it is a share: light armour and a wall of armour lose the same part', () => {
    const { f, t } = elementBench({ element: 'corrosion' });
    hold(f, t);
    const light = foe(f, 7, { armor: 100 }), wall = foe(f, 6, { armor: 8000 });
    for (const e of [light, wall]) probe(f, t, (ctx) => ctx.apply(e, 50));
    skip(f, TICK);
    const a = read(f, t, light, 100).shred, b = read(f, t, wall, 8000).shred;
    expect(a).toBeCloseTo(5 * pct(base('corrosion.strip')), 6);
    expect(b).toBeCloseTo(a, 6);
  });

  test('it does nothing to an enemy without armour', () => {
    const { f, t } = elementBench({ element: 'corrosion' });
    hold(f, t);
    const e = foe(f, 7, { armor: 0 });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICK);
    const h = e.hp;
    probe(f, t, (ctx) => ctx.damage(e, PROBE, { armorIgnore: 0 }));
    expect(h - e.hp).toBeCloseTo(PROBE, 6);
  });

  test('it shares the game\'s one shred cap with every other shred', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: A_PEN });
    hold(f, t);
    const other = addTower(f, { tile: [3, 6], element: 'poison' });
    hold(f, other);
    const e = foe(f, 7, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    probe(f, f.tower(other.id)!, (ctx) => ctx.shred(e, 0.5, 5));   // another tower's shred of 50%
    skip(f, TICK);
    expect(pct(S(f, t, 'corrosion.most')) + 0.5).toBeGreaterThan(CAPS.shred);
    expect(read(f, t, e).shred).toBeCloseTo(CAPS.shred, 6);
  });

  test('its effect stops: the armour is back once the Corrosion has faded and its linger is over', () => {
    const { f, t } = elementBench({ element: 'corrosion' });
    hold(f, t);
    const e = foe(f, 7, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICK);
    expect(read(f, t, e).shred).toBeGreaterThan(0);
    skip(f, Math.ceil((base('corrosion.seconds') + base('corrosion.linger')) * 60) + 2 * TICK);
    expect(meterOf(e, 'corrosion')).toBe(0);
    expect(read(f, t, e).shred).toBeCloseTo(0, 9);
  });

  test('Corrosive Potency, Material Penetration, Persistent Erosion, Acid Potency and Structural Weakness change their numbers', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: [...A_PEN, ['e:corrosion/persistent-erosion', 3]] });
    expect(S(f, t, 'corrosion.strip')).toBe(base('corrosion.strip') + modOf('e:corrosion/corrosive-potency', 'corrosion.strip'));
    expect(S(f, t, 'corrosion.most')).toBe(base('corrosion.most') + modOf('e:corrosion/material-penetration', 'corrosion.most'));
    expect(S(f, t, 'corrosion.seconds')).toBe(base('corrosion.seconds') + modOf('e:corrosion/persistent-erosion', 'corrosion.seconds'));
    const b = elementBench({ element: 'corrosion', nodes: [['e:corrosion/acid-potency', 3]] });
    expect(S(b.f, b.t, 'corrosion.most')).toBe(base('corrosion.most') + modOf('e:corrosion/acid-potency', 'corrosion.most'));
    const c = elementBench({ element: 'corrosion', nodes: [['e:corrosion/structural-weakness', 3]] });
    expect(S(c.f, c.t, 'corrosion.buildup')).toBeCloseTo(base('corrosion.buildup') * (1 + modOf('e:corrosion/structural-weakness', 'corrosion.buildup', 'pct') / 100), 9);
    // the higher most is reached: 100 Corrosion at strip 9 is 90%, cut to the most of 64%
    const e = foe(f, 7, { armor: ARMOUR });
    hold(f, t);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICK);
    expect(read(f, t, e).shred).toBeCloseTo(pct(S(f, t, 'corrosion.most')), 6);
  });

  test('Corrosion works on every weapon: Gatling, Cannon, Railgun and Beam fill a meter and take armour away', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam'] as const) {
      const { f, t } = elementBench({ weapon: w, element: 'corrosion' });
      const e = foe(f, 7, { armor: ARMOUR });
      skip(f, 240);
      hold(f, t);
      expect([w, meterOf(e, 'corrosion') > 0]).toEqual([w, true]);
      expect([w, read(f, t, e).shred > 0]).toEqual([w, true]);
    }
  });

  test('a partner tower without an element hits an armoured enemy harder beside a Corrosion tower', () => {
    const dealt = (withEl: boolean) => {
      const { f, t } = elementBench({ element: withEl ? 'corrosion' : null, nodes: withEl ? A_FULL : [] });
      const p = addTower(f, { tile: [3, 6], weapon: 'arc' });
      // armour about one Arc hit: small hits lose most of their damage to it
      foe(f, 7, { armor: S(f, f.tower(p.id)!, 'damage') * 0.8 });
      skip(f, 60 * 8);
      void t;
      return f.tower(p.id)!.dealt;
    };
    expect(dealt(true) / dealt(false)).toBeGreaterThan(1.3);
  });
});

describe('Armour Dissolution', () => {
  test('Exposed Structure: from exposedAt Corrosion the enemy takes `exposed` % more damage, armour or not', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: A_EXPOSED });
    hold(f, t);
    const at = base('corrosion.exposedAt');
    const below = foe(f, 7, { armor: 0 }), above = foe(f, 6, { armor: 0 });
    probe(f, t, (ctx) => { ctx.apply(below, at - 1); ctx.apply(above, at); });
    skip(f, TICK);
    expect(read(f, t, below, 0).amp).toBeCloseTo(0, 9);
    expect(read(f, t, above, 0).amp).toBeCloseTo(pct(base('corrosion.exposed')), 6);
  });

  test('Armour Dissolution: at full Corrosion more armour goes and more damage is taken, under the caps; not before', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: A_FULL });
    hold(f, t);
    const full = foe(f, 7, { armor: ARMOUR }), most = foe(f, 6, { armor: ARMOUR });
    probe(f, t, (ctx) => { ctx.apply(full, 100); ctx.apply(most, 99); });
    skip(f, TICK);
    const a = read(f, t, full), b = read(f, t, most);
    const most0 = pct(S(f, t, 'corrosion.most'));
    expect(b.shred).toBeCloseTo(most0, 6);
    expect(b.amp).toBeCloseTo(pct(base('corrosion.exposed')), 6);
    expect(a.shred).toBeCloseTo(Math.min(CAPS.shred, most0 + pct(base('corrosion.dissolveShred'))), 6);
    expect(a.amp).toBeCloseTo(pct(base('corrosion.exposed') + base('corrosion.dissolveDamage')), 6);
    // the vulnerability is gone when the Corrosion has faded
    skip(f, Math.ceil((S(f, t, 'corrosion.seconds') + base('corrosion.linger')) * 60) + 2 * TICK);
    expect(read(f, t, full).amp).toBeCloseTo(0, 9);
  });
});

describe('Acid Pools', () => {
  test('Corrosive Residue: a corroded enemy leaves an acid pool that corrodes and hurts the enemies in it, and the pool ends', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: RESIDUE });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    expect(f.elementZones!.length).toBe(1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('corrosion.poolRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('corrosion.poolTime'), 9);
    const hp = walker.hp;
    skip(f, 60);
    expect(near(meterOf(walker, 'corrosion'), base('corrosion.poolCorrosion'), 0.3)).toBe(true);
    const perSec = S(f, t, 'dps') * pct(base('corrosion.poolDamage'));
    expect(near(hp - walker.hp, perSec, 0.3)).toBe(true);
    // a plain pool corrodes through the meter only: a part of the most, not all of it
    expect(read(f, t, walker).shred).toBeLessThan(pct(S(f, t, 'corrosion.most')));
    skip(f, Math.ceil(base('corrosion.poolTime') * 60));
    expect(f.elementZones!.length).toBe(0);
  });

  test('Acid Wasteland: pools strip the most at once and hurt twice as much', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: WASTELAND });
    hold(f, t);
    expect(S(f, t, 'corrosion.poolRadius')).toBe(base('corrosion.poolRadius') + modOf('e:corrosion/pool-expansion', 'corrosion.poolRadius', 'add', 1));
    expect(S(f, t, 'corrosion.poolTime')).toBe(base('corrosion.poolTime') + modOf('e:corrosion/persistent-acid', 'corrosion.poolTime', 'add', 1));
    expect(S(f, t, 'corrosion.poolDamage')).toBeCloseTo(base('corrosion.poolDamage') * (1 + modOf('e:corrosion/acid-wasteland', 'corrosion.poolDamage', 'pct') / 100), 9);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, TICK);
    expect(meterOf(walker, 'corrosion')).toBeLessThan(base('corrosion.max') / 4);
    expect(read(f, t, walker).shred).toBeCloseTo(pct(S(f, t, 'corrosion.most')), 6);
  });

  test('pools are bounded: overlapping pools do not all count, a tower keeps a few, and they end', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: WASTELAND });
    hold(f, t);
    const walker = foe(f, 7.2);
    for (let i = 0; i < 10; i++) {
      const e = foe(f, 7 + i * 0.05, { hp: 1, off: (i % 4 - 1.5) * 0.3 });
      probe(f, t, (ctx) => ctx.apply(e, 10));
      probe(f, t, (ctx) => ctx.damage(e, 10));
      skip(f, 1);
    }
    expect(f.elementZones!.length).toBeLessThanOrEqual(LIM.zones.perTower);
    const hp = walker.hp;
    skip(f, 60);
    const perSec = S(f, t, 'dps') * pct(S(f, t, 'corrosion.poolDamage'));
    expect(hp - walker.hp).toBeLessThanOrEqual(perSec * LIM.zones.overlap * 1.15);
    skip(f, Math.ceil(S(f, t, 'corrosion.poolTime') * 60) + 60);
    expect(f.elementZones!.length).toBe(0);
  });
});

describe('Structural Failure', () => {
  test('Material Fatigue: corroded enemies build fatigue and take structural damage in proportion to their Corrosion', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: FATIGUE });
    hold(f, t);
    const e = foe(f, 7, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 50));
    const hp = e.hp;
    skip(f, 60);
    const fill = 0.5;
    expect(near(stacksOf(e), base('corrosion.fatigueRate') * fill, 0.3)).toBe(true);
    expect(near(hp - e.hp, S(f, t, 'dps') * pct(base('corrosion.fatigue')) * fill, 0.3)).toBe(true);
    expect(f.tower(t.id)!.dealtBy!['corrosion.fatigue']).toBeGreaterThan(0);
    // ranks 2 and 3 raise both
    const g = elementBench({ element: 'corrosion', nodes: [['e:corrosion/structural-weakness', 1], ['e:corrosion/material-fatigue', 3]] });
    expect(S(g.f, g.t, 'corrosion.fatigue')).toBeCloseTo(base('corrosion.fatigue') + modOf('e:corrosion/material-fatigue', 'corrosion.fatigue'), 9);
    expect(S(g.f, g.t, 'corrosion.fatigueRate')).toBeCloseTo(base('corrosion.fatigueRate') + modOf('e:corrosion/material-fatigue', 'corrosion.fatigueRate'), 9);
  });

  test('fatigue never passes the rupture threshold without Critical Degradation', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: FATIGUE });
    hold(f, t);
    const e = foe(f, 7);
    for (let i = 0; i < 12; i++) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, 60); }
    expect(stacksOf(e)).toBeCloseTo(base('corrosion.ruptureAt'), 9);
  });

  test('Critical Degradation: at ruptureAt fatigue the enemy ruptures, its fatigue is used and the damage is shared', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: RUPTURE });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.3), far = foe(f, 9.5);
    const at = base('corrosion.ruptureAt');
    probe(f, t, (ctx) => { ctx.apply(e, 100); ctx.addStacks(e, at, at); });
    const h = [n.hp, far.hp];
    skip(f, TICK);
    expect(stacksOf(e)).toBeLessThan(at);
    const total = S(f, t, 'dps') * pct(base('corrosion.ruptureDamage'));
    expect(h[0] - n.hp).toBeCloseTo(total / 2, 3);   // e and n share it
    expect(h[1] - far.hp).toBe(0);
    expect(coreOf(f).counts.explosions).toBe(1);
    // within its guard it does not rupture again
    probe(f, t, (ctx) => ctx.addStacks(e, at, at));
    skip(f, TICK);
    expect(h[0] - n.hp).toBeCloseTo(total / 2, 3);
    skip(f, Math.ceil(base('corrosion.ruptureGuard') * 60));
    expect(h[0] - n.hp).toBeGreaterThan(total / 2 * 1.5);
    expect(meterOf(n, 'corrosion')).toBe(0);   // a plain rupture corrodes nobody
  });

  test('Structural Collapse: a rupture hits harder and shares collapseCorrosion among those it hits, one depth deeper', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: COLLAPSE });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.3);
    const at = base('corrosion.ruptureAt');
    probe(f, t, (ctx) => { ctx.apply(e, 100); ctx.addStacks(e, at, at); });
    const h = n.hp;
    skip(f, TICK);
    const total = S(f, t, 'dps') * pct(S(f, t, 'corrosion.ruptureDamage')) * base('corrosion.collapseBonus');
    // (n's own fatigue from the Corrosion it was given adds a little in the same status tick)
    expect(near(h - n.hp, total / 2, 0.02)).toBe(true);
    expect(meterOf(n, 'corrosion')).toBeCloseTo(base('corrosion.collapseCorrosion') / 2, 6);
    expect(contributionsOf(n, 'corrosion')[0].depth).toBe(1);
  });

  test('collapses die out: what a collapse passes on is split and too little to start the next one', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: COLLAPSE });
    hold(f, t);
    const es: EnemyView[] = [];
    for (let i = 0; i < 4; i++) es.push(foe(f, 5 + i * 0.3));
    const at = base('corrosion.ruptureAt');
    probe(f, t, (ctx) => { ctx.apply(es[0], 100); ctx.addStacks(es[0], at, at); });
    skip(f, TICK);
    expect(coreOf(f).counts.explosions).toBe(1);
    const passed = es.slice(1).reduce((a, e) => a + meterOf(e, 'corrosion'), 0);
    expect(passed).toBeLessThanOrEqual(base('corrosion.collapseCorrosion') + 1e-9);
    for (const e of es.slice(1)) for (const c of contributionsOf(e, 'corrosion')) expect(c.depth).toBe(1);
    // nobody applies any more: no second collapse, every meter fades, and the fatigue goes with it
    skip(f, Math.ceil((S(f, t, 'corrosion.seconds') + 2) * 60));
    expect(coreOf(f).counts.explosions).toBe(1);
    for (const e of es) { expect(meterOf(e, 'corrosion')).toBe(0); expect(stacksOf(e)).toBe(0); }
  });
});

describe('two Corrosion towers and ownership (specification section 19)', () => {
  test('two towers fill one meter faster but never stack two shreds: the strongest tower\'s share counts', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: A_PEN });      // most 64, strip 9
    const B = addTower(f, { tile: [3, 6], element: 'corrosion' });           // plain: most 40
    hold(f, t); hold(f, B);
    const e = foe(f, 7, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 30));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 30));
    expect(meterOf(e, 'corrosion')).toBe(60);
    expect(contributionsOf(e, 'corrosion').map((c) => c.tower).sort()).toEqual([t.id, B.id].sort());
    skip(f, TICK);
    // one shred, the strongest tower's (strip x 6), not the two added
    expect(read(f, t, e).shred).toBeCloseTo(6 * pct(S(f, t, 'corrosion.strip')), 6);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICK);
    expect(read(f, t, e).shred).toBeCloseTo(pct(S(f, t, 'corrosion.most')), 6);
    // the plain tower alone on another enemy: its own most
    const g = foe(f, 6, { armor: ARMOUR });
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(g, 100));
    skip(f, TICK);
    expect(read(f, t, g).shred).toBeCloseTo(pct(base('corrosion.most')), 6);
  });

  test('a plain tower\'s Corrosion does not gain another tower\'s pools; the pool belongs to the tower that has Residue', () => {
    const { f, t } = elementBench({ element: 'corrosion' });                       // A: plain
    const B = addTower(f, { tile: [3, 6], element: 'corrosion', nodes: RESIDUE });  // B: Corrosive Residue
    hold(f, t); hold(f, B);
    const e = foe(f, 7, { hp: 1 });
    probe(f, t, (ctx) => ctx.apply(e, 50));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));   // the plain tower kills it
    skip(f, 1);
    expect(f.elementZones!.map((z) => [z.tower, z.mechanic])).toEqual([[B.id, 'corrosion.residue']]);
    const g = elementBench({ element: 'corrosion' });
    hold(g.f, g.t);
    const x = foe(g.f, 7, { hp: 1 });
    probe(g.f, g.t, (ctx) => ctx.apply(x, 50));
    probe(g.f, g.t, (ctx) => ctx.damage(x, 10));
    skip(g.f, 1);
    expect(g.f.elementZones!.length).toBe(0);
  });

  test('a sold Corrosion tower\'s effects end', () => {
    const { f, t } = elementBench({ element: 'corrosion', nodes: A_FULL });
    hold(f, t);
    const e = foe(f, 7, { armor: ARMOUR });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICK);
    expect(read(f, t, e).shred).toBeGreaterThan(0);
    const sold = f.sell(t.id);
    expect(sold.ok).toBe(true);
    skip(f, Math.ceil(base('corrosion.linger') * 60) + 2 * TICK);
    expect(meterOf(e, 'corrosion')).toBe(0);
  });
});

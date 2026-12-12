// Poison (the pilot element): its tree's mechanics in the fight, with the numbers read from the data
// (src/rpg/data/elements/poison.ts) so that a balance pass never has to touch a test. Owner: CORE (the pilot).
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as POISON } from '../src/rpg/sim/elements/poison';
import { ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';
import { addTower, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.poison;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];

const INFECTION: [NodeId, number][] = [['e:poison/infectious-toxicity', 1], ['e:poison/death-transmission', 1]];
const PANDEMIC: [NodeId, number][] = [...INFECTION, ['e:poison/transmission-radius', 1], ['e:poison/potent-infection', 1], ['e:poison/pandemic', 1]];
const RUPTURE: [NodeId, number][] = [['e:poison/toxic-potency', 1], ['e:poison/toxic-capacity', 1], ['e:poison/chemical-instability', 1]];
const TOXIC_RUPTURE: [NodeId, number][] = [...RUPTURE, ['e:poison/rupture-damage', 1], ['e:poison/toxic-rupture', 1]];
const RESIDUE: [NodeId, number][] = [['e:poison/toxic-persistence', 1], ['e:poison/death-residue', 1]];
const WASTELAND: [NodeId, number][] = [...RESIDUE, ['e:poison/wider-pools', 1], ['e:poison/lasting-pools', 1], ['e:poison/toxic-wasteland', 1]];

describe('coverage', () => {
  test('every poison mechanic has an ability and every poison stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/poison.ts'), 'utf8');
    expect(elementCoverage(DEF, POISON, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
});

describe('Toxicity (the root)', () => {
  test('each point deals poison.damage % of the tower\'s direct DPS a second, through armour, credited to the tower', () => {
    const { f, t } = elementBench({ element: 'poison' });
    hold(f, t);
    const e = foe(f, 7, { armor: 1e5 });
    probe(f, t, (ctx) => ctx.apply(e, 60));
    const hp = e.hp;
    skip(f, 120);
    const dps = S(f, t, 'dps');
    expect(near(hp - e.hp, 60 * dps * base('poison.damage') / 100 * 2, 0.02)).toBe(true);
    expect(near(f.tower(t.id)!.dealtBy!['poison.toxicity'], hp - e.hp, 1e-6)).toBe(true);
    expect(f.tower(t.id)!.meter!.total.element).toBeGreaterThan(0);
  });

  test('Toxic Persistence lengthens it; Toxic Capacity raises its most; Toxic Potency its damage', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: [['e:poison/toxic-persistence', 3], ['e:poison/toxic-potency', 3], ['e:poison/toxic-capacity', 3]] });
    expect(S(f, t, 'poison.seconds')).toBe(base('poison.seconds') + modOf('e:poison/toxic-persistence', 'poison.seconds'));
    expect(S(f, t, 'poison.max')).toBe(base('poison.max') + modOf('e:poison/toxic-capacity', 'poison.max'));
    expect(S(f, t, 'poison.damage')).toBeCloseTo(base('poison.damage') * (1 + modOf('e:poison/toxic-potency', 'poison.damage', 'pct') / 100), 9);
    const e = foe(f, 7);
    skip(f, 60 * 12);
    expect(meterOf(e, 'poison')).toBe(S(f, t, 'poison.max'));
  });

  test('Poison works on every weapon: Gatling, Cannon, Railgun and Beam all fill a meter and deal damage', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam'] as const) {
      const { f, t } = elementBench({ weapon: w, element: 'poison' });
      const e = foe(f, 7);
      skip(f, 240);
      expect([w, meterOf(e, 'poison') > 0]).toEqual([w, true]);
      expect([w, (f.tower(t.id)!.dealtBy!['poison.toxicity'] ?? 0) > 0]).toEqual([w, true]);
    }
  });
});

describe('Infection', () => {
  test('Death Transmission: a poisoned enemy that dies passes spreadShare of its Toxicity to the nearest enemies', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: INFECTION });
    hold(f, t);
    const src = foe(f, 7, { hp: 1 });
    const others = [0.2, 0.4, 0.6, 0.8, 1.0].map((k) => foe(f, 7 + k));
    probe(f, t, (ctx) => ctx.apply(src, 80));
    probe(f, t, (ctx) => ctx.damage(src, 10));
    skip(f, 1);
    // each X%, while the receivers together stay within ELEMENT_LIMITS.spreadShare of the source (review finding 6)
    const want = Math.min(80 * base('poison.spreadShare') / 100, 80 * LIM.spreadShare / base('poison.spreadTargets'));
    const got = others.map((e) => meterOf(e, 'poison'));
    expect(got.filter((m) => m > 0).length).toBe(base('poison.spreadTargets'));
    for (const m of got.filter((x) => x > 0)) expect(m).toBeCloseTo(want, 9);
    expect(got[got.length - 1]).toBe(0);   // the furthest is the fifth
  });

  test('without Pandemic a spread does not spread again; with Pandemic it does, to its generation limit', () => {
    for (const [nodes, deep] of [[INFECTION, false], [PANDEMIC, true]] as const) {
      const { f, t } = elementBench({ element: 'poison', nodes: [...nodes] });
      hold(f, t);
      // 1.2 tiles apart: a spread (radius 1.5 tiles, 2 with Transmission Radius) reaches the next enemy only
      const a = foe(f, 2, { hp: 1 }), b = foe(f, 3.2, { hp: 1 }), c = foe(f, 4.4, { hp: 1 });
      probe(f, t, (ctx) => ctx.apply(a, 100));
      for (const e of [a, b]) { probe(f, t, (ctx) => { if (e.alive) ctx.damage(e, 10); }); skip(f, 1); }
      expect(meterOf(b, 'poison')).toBe(0);           // dead
      expect([deep, meterOf(c, 'poison') > 0]).toEqual([deep, deep]);
      if (deep) expect(contributionsOf(c, 'poison')[0].depth).toBe(2);
    }
  });

  test('Pandemic stops at its generations (and never past the core\'s depth)', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: PANDEMIC });
    hold(f, t);
    const es: EnemyView[] = [];
    for (let i = 0; i < 7; i++) es.push(foe(f, 0.6 + i * 1.2, { hp: 1 }));
    probe(f, t, (ctx) => ctx.apply(es[0], 100));
    // kill each poisoned enemy in turn: its death spreads to the next one
    for (const e of es) { probe(f, t, (ctx) => { if (e.alive && ctx.meter(e) > 0) ctx.damage(e, 10); }); skip(f, 1); }
    const gens = Math.min(S(f, t, 'poison.generations'), LIM.depth);
    // enemies 1..gens were infected (depth 1..gens); enemy gens + 1 was not (its predecessor sat at the limit)
    expect(es.slice(0, gens + 1).every((e) => !e.alive)).toBe(true);
    expect(es.slice(gens + 1).every((e) => e.alive && meterOf(e, 'poison') === 0)).toBe(true);
  });

  test('section 19: ordinary poison does not gain another tower\'s mechanics; each mechanic triggers for its own tower', () => {
    const { f, t } = elementBench({ element: 'poison' });                        // A: ordinary
    const B = addTower(f, { tile: [3, 6], element: 'poison', nodes: PANDEMIC });   // B: Pandemic
    const C = addTower(f, { tile: [3, 7], element: 'poison', nodes: RESIDUE });    // C: Toxic Wasteland's pools
    for (const x of [t, B, C]) hold(f, x);
    const e = foe(f, 7, { hp: 1 }), n1 = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(e, 50));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 30));
    probe(f, f.tower(C.id)!, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));    // ordinary tower A kills it
    skip(f, 1);
    // Pandemic (B's) spread: n1 got B's contribution with B's mechanics; C's pool is on the ground
    const cs = contributionsOf(n1, 'poison');
    expect(cs.map((c) => c.tower)).toEqual([B.id]);
    expect(f.elementZones!.map((z) => [z.tower, z.mechanic])).toEqual([[C.id, 'poison.residue']]);
    // only ordinary poison: nothing happens on death
    const g = elementBench({ element: 'poison' });
    hold(g.f, g.t);
    const x = foe(g.f, 7, { hp: 1 }), y = foe(g.f, 7.3);
    probe(g.f, g.t, (ctx) => ctx.apply(x, 50));
    probe(g.f, g.t, (ctx) => ctx.damage(x, 10));
    skip(g.f, 1);
    expect(meterOf(y, 'poison')).toBe(0);
    expect(g.f.elementZones!.length).toBe(0);
  });

  test('poison spreads when another tower causes the death (cross-element: a tower with no element kills)', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: INFECTION });
    const plain = addTower(f, { tile: [3, 6], weapon: 'gunner' });
    void plain;
    const e = foe(f, 7.3, { hp: 1e12 }), next = foe(f, 7);   // both towers aim at e (the one further on)
    skip(f, 60);
    hold(f, t);
    const m = meterOf(e, 'poison');
    (e as { hp: number }).hp = 1;
    skip(f, 20);
    expect(e.alive).toBe(false);
    expect(meterOf(next, 'poison')).toBeGreaterThan(0);
    expect(m).toBeGreaterThan(0);
  });
});

describe('Toxic Rupture', () => {
  test('Chemical Instability: at ruptureAt the enemy bursts, losing ruptureCost of its Toxicity and hurting those around', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: RUPTURE });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.5), far = foe(f, 9.5);
    probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'poison.ruptureAt')));
    const h = [e.hp, n.hp, far.hp];
    skip(f, 1);
    expect(meterOf(e, 'poison')).toBeCloseTo(S(f, t, 'poison.ruptureAt') * (1 - base('poison.ruptureCost') / 100), 9);
    const burst = S(f, t, 'dps') * base('poison.ruptureDamage') / 100;
    expect(h[1] - n.hp).toBeCloseTo(burst, 3);
    expect(h[2] - far.hp).toBe(0);
    // within its guard it does not burst again
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, 1);
    expect(h[1] - n.hp).toBeCloseTo(burst, 3);
    skip(f, Math.ceil(base('poison.ruptureGuard') * 60));
    probe(f, t, (ctx) => ctx.apply(e, 1));
    skip(f, 1);
    expect(h[1] - n.hp).toBeGreaterThan(burst * 1.5);
  });

  test('Toxic Rupture: a burst uses all the Toxicity, scales with it and poisons those it hits', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: TOXIC_RUPTURE });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.5);
    const at = S(f, t, 'poison.ruptureAt');
    probe(f, t, (ctx) => ctx.apply(e, at));
    const h = n.hp;
    skip(f, 1);
    expect(meterOf(e, 'poison')).toBeLessThan(at * 0.5);   // all used (it may take back some of its own burst)
    const dmg = S(f, t, 'dps') * S(f, t, 'poison.ruptureDamage') / 100 * S(f, t, 'poison.ruptureBonus');
    expect(h - n.hp).toBeCloseTo(dmg, 3);
    // the share passed on is split among the enemies hit: the bursting enemy and n
    expect(meterOf(n, 'poison')).toBeCloseTo(at * base('poison.ruptureSpread') / 100 / 2, 6);
    expect(contributionsOf(n, 'poison')[0].depth).toBe(1);
  });
});

describe('Toxic Wasteland', () => {
  test('Death Residue: a poisoned enemy leaves a pool that damages the enemies in it, and the pool ends', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: RESIDUE });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('poison.poolRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('poison.poolTime'), 9);
    const hp = walker.hp;
    skip(f, 60);
    const perSec = S(f, t, 'dps') * base('poison.poolDamage') / 100;
    expect(near(hp - walker.hp, perSec, 0.3)).toBe(true);
    expect(meterOf(walker, 'poison')).toBe(0);    // plain pools do not poison
    skip(f, Math.ceil(base('poison.poolTime') * 60));
    expect(f.elementZones!.length).toBe(0);
  });

  test('Toxic Wasteland: pools poison the enemies in them; overlapping pools do not all count', () => {
    const { f, t } = elementBench({ element: 'poison', nodes: WASTELAND });
    hold(f, t);
    const walker = foe(f, 7.2);
    const dead: EnemyView[] = [];
    for (let i = 0; i < 4; i++) dead.push(foe(f, 7 + i * 0.05, { hp: 1, off: (i - 1.5) * 0.3 }));
    for (const e of dead) { probe(f, t, (ctx) => ctx.apply(e, 10)); probe(f, t, (ctx) => ctx.damage(e, 10)); }
    skip(f, 1);
    expect(f.elementZones!.length).toBeGreaterThanOrEqual(1);
    const hp = walker.hp;
    skip(f, 60);
    expect(meterOf(walker, 'poison')).toBeGreaterThan(0);
    const perSec = S(f, t, 'dps') * S(f, t, 'poison.poolDamage') / 100;
    // four pools on it, at most `overlap` of them count; its own poison adds the rest (Toxicity x potency)
    const own = (f.tower(t.id)!.dealtBy!['poison.toxicity'] ?? 0);
    expect(hp - walker.hp - own).toBeLessThanOrEqual(perSec * LIM.zones.overlap * 1.15);
    expect(coreOf(f).counts.zones).toBeGreaterThanOrEqual(1);
  });
});

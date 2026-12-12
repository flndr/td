// Frost: its tree's mechanics in the fight, with the numbers read from the data (src/rpg/data/elements/frost.ts) so
// that a balance pass never has to touch a test. Owner: the Frost owner.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import { ST_EXPOSED, ST_FROZEN, type EnemyView, type FightTest, type TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as FROST } from '../src/rpg/sim/elements/frost';
import { CAPS, ELEMENT_LIMITS as LIM, STATUS_RULE } from '../src/rpg/sim/rules';
import { addTower, collect, contributionsOf, elementBench, foe, meterOf, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.frost;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
/** The enemy's current slow share (the fight's own field: the strongest slow, capped). */
const slowOf = (e: EnemyView) => (e as unknown as { slow: number; slowUntil: number }).slow;
const isFrozen = (e: EnemyView) => (e.status & ST_FROZEN) !== 0;
const TICK = 1 / 60;
const T = (s: number) => Math.ceil(s * 60);

const SHATTER: [NodeId, number][] = [['e:frost/brittle-ice', 1], ['e:frost/ice-fracture', 1], ['e:frost/death-shatter', 1]];
const RUPTURE: [NodeId, number][] = [...SHATTER, ['e:frost/shard-expansion', 1], ['e:frost/crystalline-rupture', 1]];
const RESIDUE: [NodeId, number][] = [['e:frost/persistent-chill', 1], ['e:frost/frozen-residue', 1]];
const PERMAFROST: [NodeId, number][] = [...RESIDUE, ['e:frost/frost-coverage', 1], ['e:frost/glacial-persistence', 1], ['e:frost/permafrost', 1]];
const DEEP: [NodeId, number][] = [['e:frost/cooling-efficiency', 3], ['e:frost/deep-chill', 3], ['e:frost/cryogenic-threshold', 1], ['e:frost/frozen-duration', 3]];
const ZERO: [NodeId, number][] = [['e:frost/cooling-efficiency', 1], ['e:frost/deep-chill', 1], ['e:frost/cryogenic-threshold', 1], ['e:frost/frozen-duration', 1], ['e:frost/absolute-zero', 1]];

/** Freezes e now with tower t's numbers (the threshold runs at the next step; the status bit shows a tick later). */
function freezeNow(f: FightTest, t: TowerView, e: EnemyView): void {
  probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'frost.freezeAt')));
  skip(f, 2);
}

describe('coverage', () => {
  test('every frost mechanic has an ability and every frost stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/frost.ts'), 'utf8');
    expect(elementCoverage(DEF, FROST, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('Frost can be chosen (no stub left)', () => {
    expect(DEF.stub).toBeUndefined();
    expect(FROST).not.toBeNull();
  });
});

describe('Chill (the root)', () => {
  test('the slow is in proportion to the meter, up to frost.slow at full Chill, and eases off as Chill falls', () => {
    const { f, t } = elementBench({ element: 'frost' });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 40));
    skip(f, T(LIM.tick) + 1);
    expect(slowOf(e)).toBeCloseTo(base('frost.slow') / 100 * 40 / base('frost.max'), 6);
    // more Chill, more slow (below the freeze)
    probe(f, t, (ctx) => ctx.apply(e, 40));
    skip(f, T(LIM.tick) + 1);
    expect(slowOf(e)).toBeCloseTo(base('frost.slow') / 100 * 80 / base('frost.max'), 6);
    // the status ends after frost.seconds without build-up: the slow ends with it
    skip(f, T(base('frost.seconds') + 1));
    expect(meterOf(e, 'frost')).toBe(0);
    expect(f.time).toBeGreaterThanOrEqual((e as unknown as { slowUntil: number }).slowUntil);
  });

  test('a chilled enemy walks slower; the slow obeys the slow cap and the boss rule', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: [['e:frost/cooling-efficiency', 1], ['e:frost/deep-chill', 3]] });
    hold(f, t);
    const a = foe(f, 2, { speed: 1 }), b = foe(f, 2, { speed: 1, off: 0.3 }), boss = foe(f, 2, { kind: 'boss', speed: 1, off: -0.3 });
    probe(f, t, (ctx) => { ctx.apply(a, 99); ctx.apply(boss, 99 / LIM.resist.boss); });
    skip(f, 30);
    const d0 = [a.d, b.d, boss.d];
    skip(f, 60);
    const want = Math.min(CAPS.slow, S(f, t, 'frost.slow') / 100 * 0.99);
    expect(slowOf(a)).toBeCloseTo(want, 6);
    expect(slowOf(boss)).toBeCloseTo(want * STATUS_RULE.boss.slow, 6);
    expect(a.d - d0[0]).toBeLessThan((b.d - d0[1]) * (1 - want * 0.8));
    expect(boss.d - d0[2]).toBeGreaterThan(a.d - d0[0]);
  });

  test('Frost works on every weapon: Gatling, Cannon, Railgun and Beam all fill a meter, slow and freeze', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam'] as const) {
      const { f } = elementBench({ weapon: w, element: 'frost' });
      const e = foe(f, 7);
      const evs = collect(f, T(6));
      expect([w, meterOf(e, 'frost') > 0, slowOf(e) > 0]).toEqual([w, true, true]);
      expect([w, evs.some((x) => x.type === 'elementFreeze' && x.enemy === e.id)]).toEqual([w, true]);
    }
  });
});

describe('Freeze (the root)', () => {
  test('at frost.freezeAt Chill the enemy freezes for frost.freezeTime and uses frost.freezeCost of its Chill', () => {
    const { f, t } = elementBench({ element: 'frost' });
    hold(f, t);
    const e = foe(f, 3, { speed: 1 });
    probe(f, t, (ctx) => ctx.apply(e, base('frost.freezeAt')));
    const evs = collect(f, 2);
    const fr = evs.find((x) => x.type === 'elementFreeze')!;
    expect(fr.enemy).toBe(e.id);
    expect(fr.amount).toBeCloseTo(base('frost.freezeTime'), 9);
    expect(meterOf(e, 'frost')).toBeCloseTo(base('frost.freezeAt') * (1 - base('frost.freezeCost') / 100), 6);
    expect(isFrozen(e)).toBe(true);
    const d = e.d;
    skip(f, T(base('frost.freezeTime')) - 4);
    expect(e.d).toBe(d);                 // frozen: it does not walk
    expect(isFrozen(e)).toBe(true);
    skip(f, 8);
    expect(isFrozen(e)).toBe(false);
    skip(f, 10);
    expect(e.d).toBeGreaterThan(d);      // thawed: it walks again (slowed)
  });

  test('never frozen back to back: after a thaw it cannot freeze again for the core\'s immunity', () => {
    const { f, t } = elementBench({ element: 'frost' });
    hold(f, t);
    const e = foe(f, 7);
    const times: number[] = [];
    for (let i = 0; i < 60 * 16; i++) {
      if (i % 6 === 0) probe(f, t, (ctx) => ctx.apply(e, 50));        // far more Chill than any tower gives
      f.step();
      for (const ev of f.drainEvents()) if (ev.type === 'elementFreeze' && ev.enemy === e.id) times.push(f.time);
    }
    expect(times.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < times.length; i++) expect(times[i] - times[i - 1]).toBeGreaterThanOrEqual(base('frost.freezeTime') + Math.max(LIM.freeze.immune, STATUS_RULE.normal.immune) - TICK * 2);
  });

  test('a boss is hardly held: a quarter of the freeze, a longer immunity, frozen well under a tenth of the time', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: DEEP });
    hold(f, t);
    const boss = foe(f, 7, { kind: 'boss' });
    let frozenTicks = 0, n = 0;
    const secs = 30;
    for (let i = 0; i < 60 * secs; i++) {
      if (i % 6 === 0) probe(f, t, (ctx) => ctx.apply(boss, 100));
      f.step();
      for (const ev of f.drainEvents()) if (ev.type === 'elementFreeze' && ev.enemy === boss.id) { n++; expect(ev.amount).toBeCloseTo(S(f, t, 'frost.freezeTime') * STATUS_RULE.boss.stun, 9); }
      if (isFrozen(boss)) frozenTicks++;
    }
    expect(n).toBeGreaterThan(0);
    expect(frozenTicks / (60 * secs)).toBeLessThan(0.1);
  });

  test('this tower\'s hits on a frozen enemy deal frost.brittle extra (Brittle Ice raises it); not when it is not frozen', () => {
    for (const nodes of [[], [['e:frost/brittle-ice', 3]]] as [NodeId, number][][]) {
      const { f, t } = elementBench({ element: 'frost', nodes });
      const e = foe(f, 7);
      // first: fire at an unfrozen enemy (immune to freezing: freeze it once, wait for the thaw)
      hold(f, t);
      freezeNow(f, t, e);
      skip(f, T(base('frost.freezeTime')) + 2);
      expect(isFrozen(e)).toBe(false);
      (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 0;
      skip(f, 60);
      expect(f.tower(t.id)!.dealtBy!['frost.freeze'] ?? 0).toBe(0);
      // then: frozen (after the immunity); hits now add brittle damage
      skip(f, T(LIM.freeze.immune));
      hold(f, t);
      const direct0 = f.tower(t.id)!.dealtBy!.direct;
      freezeNow(f, t, e);
      (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 0;
      skip(f, T(base('frost.freezeTime')) - 4);
      const extra = f.tower(t.id)!.dealtBy!['frost.freeze'] ?? 0;
      const direct = f.tower(t.id)!.dealtBy!.direct - direct0;
      expect(extra).toBeGreaterThan(0);
      // the brittle share of the direct damage (crits make direct a little larger than the hits' base amount)
      const want = S(f, t, 'frost.brittle') / 100;
      expect(extra / direct).toBeGreaterThan(want * 0.6);
      expect(extra / direct).toBeLessThan(want * 1.15);
    }
    const g = elementBench({ element: 'frost', nodes: [['e:frost/brittle-ice', 3]] });
    expect(S(g.f, g.t, 'frost.brittle')).toBe(base('frost.brittle') + modOf('e:frost/brittle-ice', 'frost.brittle'));
  });
  test('the hit that freezes an enemy is already brittle: a slow Cannon gets its extra damage too', () => {
    const { f, t } = elementBench({ weapon: 'cannon', element: 'frost' });
    const e = foe(f, 7);
    let freezes = 0;
    for (let i = 0; i < 60 * 12; i++) { f.step(); for (const ev of f.drainEvents()) if (ev.type === 'elementFreeze') freezes++; }
    expect(freezes).toBeGreaterThan(0);
    expect(f.tower(t.id)!.dealtBy!['frost.freeze'] ?? 0).toBeGreaterThan(0);
    void e;
  });
});

describe('Shatter', () => {
  test('Ice Fracture: a frozen enemy takes frost.fracture more damage from every tower, only while frozen', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: SHATTER });
    hold(f, t);
    const plain = addTower(f, { tile: [3, 6], weapon: 'gunner' });
    hold(f, plain);
    const e = foe(f, 7);
    freezeNow(f, t, e);
    skip(f, T(LIM.tick) + 1);
    expect(isFrozen(e)).toBe(true);
    expect(e.status & ST_EXPOSED).toBeTruthy();
    // a plain tower's hit (the probe deals elemental damage of the Frost tower: compare against the same call later)
    let hp = e.hp;
    probe(f, t, (ctx) => ctx.damage(e, 100));
    const frozenHit = hp - e.hp;
    expect(frozenHit).toBeCloseTo(100 * (1 + S(f, t, 'frost.fracture') / 100), 6);
    skip(f, T(base('frost.freezeTime')) + T(LIM.tick) * 3);
    expect(isFrozen(e)).toBe(false);
    expect(e.status & ST_EXPOSED).toBeFalsy();
    hp = e.hp;
    probe(f, t, (ctx) => ctx.damage(e, 100));
    expect(hp - e.hp).toBeCloseTo(100, 6);
    // ranks raise it
    const g = elementBench({ element: 'frost', nodes: [['e:frost/brittle-ice', 1], ['e:frost/ice-fracture', 3]] });
    expect(S(g.f, g.t, 'frost.fracture')).toBe(base('frost.fracture') + modOf('e:frost/ice-fracture', 'frost.fracture'));
  });

  test('Death Shatter: an enemy that dies frozen hurts the nearest enemies with shards; one that dies thawed does not', () => {
    for (const frozenAtDeath of [true, false]) {
      const { f, t } = elementBench({ element: 'frost', nodes: SHATTER });
      hold(f, t);
      const e = foe(f, 7, { hp: 1e6 }), n = foe(f, 7.4), far = foe(f, 7 + units(base('frost.shatterRadius')) + 1);
      if (frozenAtDeath) freezeNow(f, t, e);
      else { probe(f, t, (ctx) => ctx.apply(e, 10)); skip(f, 2); }
      expect(isFrozen(e)).toBe(frozenAtDeath);
      const h = [n.hp, far.hp];
      probe(f, t, (ctx) => ctx.damage(e, 1e9));
      skip(f, 1);
      expect(e.alive).toBe(false);
      const shard = S(f, t, 'dps') * base('frost.shatterDamage') / 100;
      expect([frozenAtDeath, h[0] - n.hp]).toEqual([frozenAtDeath, frozenAtDeath ? expect.closeTo(shard, 3) : 0]);
      expect(h[1] - far.hp).toBe(0);
      expect(meterOf(n, 'frost')).toBe(0);        // without the keystone the shards do not chill
    }
  });

  test('Shard Expansion: shard damage and radius grow; the shards hit at most frost.shatterTargets enemies', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: [...SHATTER, ['e:frost/shard-expansion', 3]] });
    hold(f, t);
    expect(S(f, t, 'frost.shatterDamage')).toBe(base('frost.shatterDamage') + modOf('e:frost/shard-expansion', 'frost.shatterDamage'));
    expect(S(f, t, 'frost.shatterRadius')).toBe(base('frost.shatterRadius') + modOf('e:frost/shard-expansion', 'frost.shatterRadius'));
    const e = foe(f, 7);
    const ring = [0.3, 0.5, 0.7, 0.9, 1.1, 1.3].map((k) => foe(f, 7 + k));
    freezeNow(f, t, e);
    const h = ring.map((x) => x.hp);
    probe(f, t, (ctx) => ctx.damage(e, 1e13));
    skip(f, 1);
    expect(e.alive).toBe(false);
    expect(ring.filter((x, i) => h[i] > x.hp).length).toBe(base('frost.shatterTargets'));
  });

  test('Crystalline Rupture: the shards chill; a frozen group breaks apart one after another, and it ends', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: RUPTURE });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.4);
    freezeNow(f, t, e);
    probe(f, t, (ctx) => ctx.damage(e, 1e13));
    skip(f, 1);
    expect(meterOf(n, 'frost')).toBeCloseTo(base('frost.shardChill'), 6);
    expect(contributionsOf(n, 'frost')[0].depth).toBe(1);
    // a row of enemies close together, each a little short of freezing, all weak: the first frozen one dies, its
    // shards freeze and kill the next ... the chain is bounded by deaths, the freeze threshold and the depth
    const g = elementBench({ element: 'frost', nodes: RUPTURE });
    hold(g.f, g.t);
    const row = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => foe(g.f, 2 + i * 0.9, { hp: 1 }));
    for (const x of row.slice(1)) probe(g.f, g.t, (ctx) => ctx.apply(x, S(g.f, g.t, 'frost.freezeAt') - S(g.f, g.t, 'frost.shardChill') / 2));
    freezeNow(g.f, g.t, row[0]);
    probe(g.f, g.t, (ctx) => ctx.damage(row[0], 10));
    skip(g.f, 60 * 3);
    // shards damage kills an hp-1 enemy whether frozen or not; only frozen deaths shatter again; never deeper than the core's depth
    const dead = row.filter((x) => !x.alive).length;
    expect(dead).toBeGreaterThan(1);
    for (const x of row) for (const c of contributionsOf(x, 'frost')) expect(c.depth).toBeLessThanOrEqual(LIM.depth);
  });
});

describe('Permafrost', () => {
  test('Frozen Residue: a chilled enemy leaves frozen ground that slows the enemies on it, and the ground ends', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: RESIDUE });
    hold(f, t);
    expect(S(f, t, 'frost.seconds')).toBe(base('frost.seconds') + modOf('e:frost/persistent-chill', 'frost.seconds', 'add', 1));
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    expect(f.elementZones!.length).toBe(1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('frost.groundRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('frost.groundTime'), 9);
    skip(f, 40);
    expect(slowOf(walker)).toBeCloseTo(base('frost.groundSlow') / 100, 6);
    expect(meterOf(walker, 'frost')).toBe(0);      // plain frozen ground does not chill
    skip(f, T(base('frost.groundTime')));
    expect(f.elementZones!.length).toBe(0);
    // an enemy that was never chilled leaves nothing
    const n = foe(f, 5, { hp: 1 });
    probe(f, t, (ctx) => ctx.damage(n, 10));
    skip(f, 1);
    expect(f.elementZones!.length).toBe(0);
  });

  test('Frost Coverage and Glacial Persistence widen and lengthen the ground', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: [...RESIDUE, ['e:frost/frost-coverage', 3], ['e:frost/glacial-persistence', 3]] });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 });
    probe(f, t, (ctx) => { ctx.apply(e, 10); ctx.damage(e, 10); });
    skip(f, 1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('frost.groundRadius') + modOf('e:frost/frost-coverage', 'frost.groundRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('frost.groundTime') + modOf('e:frost/glacial-persistence', 'frost.groundTime'), 9);
  });

  test('Permafrost: the ground lasts longer and chills the enemies on it, until they freeze', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: PERMAFROST });
    hold(f, t);
    expect(S(f, t, 'frost.groundTime')).toBe(base('frost.groundTime') + modOf('e:frost/glacial-persistence', 'frost.groundTime', 'add', 1) + modOf('e:frost/permafrost', 'frost.groundTime'));
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => { ctx.apply(e, 10); ctx.damage(e, 10); });
    const evs = collect(f, T(S(f, t, 'frost.freezeAt') / base('frost.groundChill') + 1.5));
    expect(meterOf(walker, 'frost')).toBeGreaterThan(0);
    expect(contributionsOf(walker, 'frost')[0].depth).toBe(1);
    expect(evs.some((x) => x.type === 'elementFreeze' && x.enemy === walker.id)).toBe(true);
    skip(f, T(S(f, t, 'frost.groundTime')));
    expect(f.elementZones!.length).toBe(0);
  });

  test('frozen ground is bounded: at most the core\'s zones per tower, however many chilled enemies die', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: RESIDUE });
    hold(f, t);
    for (let i = 0; i < 20; i++) {
      const e = foe(f, 0.5 + i * 0.5, { hp: 1 });
      probe(f, t, (ctx) => { ctx.apply(e, 10); ctx.damage(e, 10); });
    }
    skip(f, 1);
    expect(f.elementZones!.length).toBeLessThanOrEqual(LIM.zones.perTower);
    expect(f.elementZones!.length).toBeGreaterThan(1);
  });
});

describe('Deep Freeze', () => {
  test('Cooling Efficiency, Deep Chill, Cryogenic Threshold and Frozen Duration change their numbers', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: DEEP });
    expect(S(f, t, 'frost.buildup')).toBeCloseTo(base('frost.buildup') * (1 + modOf('e:frost/cooling-efficiency', 'frost.buildup', 'pct') / 100), 9);
    expect(S(f, t, 'frost.slow')).toBe(base('frost.slow') + modOf('e:frost/deep-chill', 'frost.slow'));
    expect(S(f, t, 'frost.freezeAt')).toBe(base('frost.freezeAt') + modOf('e:frost/cryogenic-threshold', 'frost.freezeAt'));
    expect(S(f, t, 'frost.freezeTime')).toBeCloseTo(base('frost.freezeTime') + modOf('e:frost/frozen-duration', 'frost.freezeTime'), 9);
  });

  test('Cryogenic Threshold: an enemy freezes at the lower Chill; without it the same Chill does not freeze', () => {
    const low = base('frost.freezeAt') + modOf('e:frost/cryogenic-threshold', 'frost.freezeAt');
    for (const [nodes, freezes] of [[[], false], [[['e:frost/cooling-efficiency', 1], ['e:frost/deep-chill', 1], ['e:frost/cryogenic-threshold', 1]], true]] as [[NodeId, number][], boolean][]) {
      const { f, t } = elementBench({ element: 'frost', nodes });
      hold(f, t);
      const e = foe(f, 7);
      probe(f, t, (ctx) => ctx.apply(e, low));
      const evs = collect(f, 2);
      expect(evs.some((x) => x.type === 'elementFreeze')).toBe(freezes);
    }
  });

  test('Frozen Duration: the freeze lasts longer', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: DEEP });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'frost.freezeAt')));
    const evs = collect(f, 2);
    expect(evs.find((x) => x.type === 'elementFreeze')!.amount).toBeCloseTo(S(f, t, 'frost.freezeTime'), 9);
    expect(S(f, t, 'frost.freezeTime')).toBeGreaterThan(base('frost.freezeTime'));
  });

  test('Absolute Zero: a freeze releases a frost nova that chills the nearest enemies around it, bounded', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: ZERO });
    hold(f, t);
    const e = foe(f, 7);
    const ring: EnemyView[] = [];
    for (let i = 0; i < 9; i++) ring.push(foe(f, 7 + (i - 4) * 0.15, { off: i % 2 ? 0.3 : -0.3 }));
    const far = foe(f, 7 + units(base('frost.novaRadius')) + 1);
    probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'frost.freezeAt')));
    skip(f, 2);
    const got = ring.map((x) => meterOf(x, 'frost'));
    expect(got.filter((m) => m > 0).length).toBe(base('frost.novaTargets'));
    for (const m of got.filter((x) => x > 0)) expect(m).toBeCloseTo(base('frost.novaChill'), 6);
    expect(meterOf(far, 'frost')).toBe(0);
    // without the keystone a freeze chills nobody else
    const g = elementBench({ element: 'frost', nodes: DEEP });
    hold(g.f, g.t);
    const a = foe(g.f, 7), b = foe(g.f, 7.2);
    probe(g.f, g.t, (ctx) => ctx.apply(a, S(g.f, g.t, 'frost.freezeAt')));
    skip(g.f, 2);
    expect(meterOf(b, 'frost')).toBe(0);
  });

  test('Absolute Zero chains through a packed group but ends: each enemy freezes once, no deeper than the core allows', () => {
    const { f, t } = elementBench({ element: 'frost', nodes: ZERO });
    hold(f, t);
    const pack: EnemyView[] = [];
    for (let i = 0; i < 24; i++) pack.push(foe(f, 1 + i * 0.35, { off: i % 2 ? 0.25 : -0.25 }));
    for (const x of pack) probe(f, t, (ctx) => ctx.apply(x, S(f, t, 'frost.freezeAt') - base('frost.novaChill') / 2));
    probe(f, t, (ctx) => ctx.apply(pack[0], 100));
    const evs = collect(f, 60 * 2);
    const per = new Map<number, number>();
    for (const ev of evs) if (ev.type === 'elementFreeze') per.set(ev.enemy!, (per.get(ev.enemy!) ?? 0) + 1);
    expect(per.size).toBeGreaterThan(1);
    for (const [, n] of per) expect(n).toBe(1);
    for (const x of pack) for (const c of contributionsOf(x, 'frost')) expect(c.depth).toBeLessThanOrEqual(LIM.depth);
  });
});

describe('two Frost towers, and partners', () => {
  test('two Frost towers share one meter; the stronger slow decides; ordinary Frost does not gain the other\'s nova', () => {
    const { f, t } = elementBench({ element: 'frost' });                              // A: ordinary
    const B = addTower(f, { tile: [3, 6], element: 'frost', nodes: ZERO });           // B: Deep Freeze with Absolute Zero
    hold(f, t); hold(f, B);
    const e = foe(f, 7), n = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(e, 30));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 30));
    skip(f, T(LIM.tick) + 1);
    expect(meterOf(e, 'frost')).toBeCloseTo(60, 6);
    expect(contributionsOf(e, 'frost').map((c) => c.tower).sort()).toEqual([t.id, B.id].sort());
    // B's slow at full Chill is higher: its share of the meter decides the slow
    expect(slowOf(e)).toBeCloseTo(S(f, B, 'frost.slow') / 100 * 60 / base('frost.max'), 6);
    // A alone freezes an enemy: no nova (A has no Absolute Zero)
    const g = elementBench({ element: 'frost' });
    const B2 = addTower(g.f, { tile: [3, 6], element: 'frost', nodes: ZERO });
    hold(g.f, g.t); hold(g.f, B2);
    const x = foe(g.f, 7), y = foe(g.f, 7.3);
    probe(g.f, g.t, (ctx) => ctx.apply(x, 100));
    skip(g.f, 2);
    expect(isFrozen(x)).toBe(true);
    expect(meterOf(y, 'frost')).toBe(0);
    // B's contribution reaching the threshold (its own, lower) freezes with the nova
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 40));
    skip(f, 2);
    expect(meterOf(n, 'frost')).toBeGreaterThan(0);
  });

  test('two Frost Gatlings on the same walking enemies: each enemy is frozen in short spells, never held', () => {
    const { f } = elementBench({ element: 'frost', nodes: DEEP });
    addTower(f, { tile: [3, 4], element: 'frost', nodes: DEEP });
    const es = [0, 1, 2].map((i) => foe(f, 0.5 + i * 0.4, { speed: 0.4 }));
    const last = new Map<number, number>();
    for (let i = 0; i < 60 * 20; i++) {
      f.step();
      for (const ev of f.drainEvents()) if (ev.type === 'elementFreeze') {
        const prev = last.get(ev.enemy!);
        if (prev !== undefined) expect(f.time - prev).toBeGreaterThanOrEqual(ev.amount! + LIM.freeze.immune - TICK * 2);
        last.set(ev.enemy!, f.time);
      }
    }
    // they kept walking: frozen, slowed, but they moved
    for (const e of es) expect(e.d).toBeGreaterThan(0.5 + 0.4 * 20 * 0.3);
  });

  test('a partner tower deals more to a walking enemy with a Frost tower beside it (time in range)', () => {
    const run = (frost: boolean) => {
      const { f } = elementBench({ weapon: 'gunner', element: frost ? 'frost' : null, tile: [5, 2] });
      const p = addTower(f, { weapon: 'gunner', tile: [3, 7] });
      const e = foe(f, 0.2, { speed: 1.2 });
      let t = 0;
      while (e.d < 10.9 && t < 60 * 30) { f.step(); f.drainEvents(); t++; }
      return { dealt: f.tower(p.id)!.dealtBy!.direct ?? 0, seconds: t / 60 };
    };
    const off = run(false), on = run(true);
    expect(on.seconds).toBeGreaterThan(off.seconds * 1.15);
    expect(on.dealt).toBeGreaterThan(off.dealt * 1.15);
  });
});

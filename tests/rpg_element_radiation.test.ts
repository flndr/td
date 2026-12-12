// Radiation: its tree's mechanics in the fight, with the numbers read from the data
// (src/rpg/data/elements/radiation.ts) so that a balance pass never has to touch a test. Owner: the Radiation owner.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import type { CoreEnemy } from '../src/rpg/sim/elements/core/engine';
import { ELEMENT as RADIATION } from '../src/rpg/sim/elements/radiation';
import { CAPS, ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';
import { addTower, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.radiation;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
const STATUS_TICKS = Math.round(LIM.tick * 60);
/** The damage a probe hit of `amount` from tower `by` deals to e now (no armour): amount x (1 + extra damage taken). */
function hitTaken(f: FightTest, by: TowerView, e: EnemyView, amount = 1000): number {
  const hp = e.hp;
  probe(f, f.tower(by.id)!, (ctx) => ctx.damage(e, amount));
  return hp - e.hp;
}
const healMul = (f: FightTest, e: EnemyView) => coreOf(f).healMul(e as unknown as CoreEnemy);
const regenMul = (f: FightTest, e: EnemyView) => coreOf(f).regenMul(e as unknown as CoreEnemy);

const TRANSFER: [NodeId, number][] = [['e:radiation/radiation-exposure', 1], ['e:radiation/contamination-transfer', 1]];
const DEATH: [NodeId, number][] = [...TRANSFER, ['e:radiation/death-contamination', 1]];
const CONTAGION: [NodeId, number][] = [...DEATH, ['e:radiation/exposure-radius', 1], ['e:radiation/contagion', 1]];
const CRITICAL: [NodeId, number][] = [['e:radiation/radiation-intensity', 1], ['e:radiation/exposure-capacity', 1], ['e:radiation/critical-exposure', 1]];
const MASS: [NodeId, number][] = [...CRITICAL, ['e:radiation/radioactive-blast', 1], ['e:radiation/critical-mass', 1]];
const RESIDUE: [NodeId, number][] = [['e:radiation/persistent-radiation', 1], ['e:radiation/radioactive-residue', 1]];
const NUCLEAR: [NodeId, number][] = [...RESIDUE, ['e:radiation/fallout-expansion', 1], ['e:radiation/persistent-fallout', 1], ['e:radiation/nuclear-fallout', 1]];

/** A bench with a radiation tower (held) and a second, plain-element "probe" tower that only deals probe hits: a
 *  radiation tower without nodes, also held, so that its hits are measured with the first tower's exposure. */
function bench(nodes: [NodeId, number][] = [], o: { weapon?: 'gunner' | 'cannon' | 'railgun' | 'beam' } = {}) {
  const b = elementBench({ element: 'radiation', nodes, weapon: o.weapon });
  hold(b.f, b.t);
  const hitter = addTower(b.f, { tile: [3, 3], element: 'radiation' });
  hold(b.f, hitter);
  return { ...b, hitter };
}

describe('coverage', () => {
  test('every radiation mechanic has an ability and every radiation stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/radiation.ts'), 'utf8');
    expect(elementCoverage(DEF, RADIATION, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('the element can be chosen: no stub left', () => {
    expect(DEF.stub).toBeFalsy();
    expect(RADIATION).not.toBeNull();
  });
});

describe('Contamination (the root)', () => {
  test('each point adds radiation.vulnerability % damage taken from EVERY tower; Radiation deals no damage of its own', () => {
    const { f, t, hitter } = bench();
    const e = foe(f, 7);
    const plain = hitTaken(f, hitter, e);
    expect(plain).toBeCloseTo(1000, 6);
    probe(f, t, (ctx) => ctx.apply(e, 60));
    const hp = e.hp;
    skip(f, STATUS_TICKS + 1);
    expect(e.hp).toBe(hp);                                          // no damage over time
    expect(hitTaken(f, hitter, e)).toBeCloseTo(1000 * (1 + 60 * base('radiation.vulnerability') / 100), 6);
    expect(f.tower(t.id)!.dealtBy?.['radiation.contamination'] ?? 0).toBe(0);
  });

  test('it cuts healing and regeneration by radiation.cut % a point; the effects end with the status', () => {
    const { f, t, hitter } = bench();
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 80));
    skip(f, STATUS_TICKS + 1);
    const cut = 80 * base('radiation.cut') / 100;
    expect(healMul(f, e)).toBeCloseTo(1 - cut, 9);
    expect(regenMul(f, e)).toBeCloseTo(1 - cut, 9);
    skip(f, Math.ceil((base('radiation.seconds') + 3 * LIM.tick) * 60));
    expect(meterOf(e, 'radiation')).toBe(0);
    expect(healMul(f, e)).toBe(1);
    expect(regenMul(f, e)).toBe(1);
    expect(hitTaken(f, hitter, e)).toBeCloseTo(1000, 6);
  });

  test('a healer heals a contaminated enemy less (the game\'s healers, through the core\'s cut)', () => {
    const run = (contaminate: boolean) => {
      const { f, t } = bench();
      const e = foe(f, 7, { hp: 1e6 });
      foe(f, 7.3, { kind: 'healer' });
      (e as { hp: number }).hp = 5e5;
      if (contaminate) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, STATUS_TICKS + 1); }
      const hp = e.hp;
      // keep it contaminated while the healer works (the held tower does not fire)
      for (let i = 0; i < 4; i++) { if (contaminate) probe(f, t, (ctx) => ctx.apply(e, 1)); skip(f, 30); }
      return e.hp - hp;
    };
    const clean = run(false), dirty = run(true);
    expect(clean).toBeGreaterThan(0);
    expect(dirty / clean).toBeCloseTo(1 - 100 * base('radiation.cut') / 100, 2);
  });

  test('shields recharge slower while contaminated', () => {
    const run = (contaminate: boolean) => {
      const { f, t } = bench();
      const e = foe(f, 7, { kind: 'shield', shield: 1000 });
      (e as { shield: number }).shield = 0;
      (e as unknown as { shieldAt: number }).shieldAt = -100;
      if (contaminate) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, STATUS_TICKS + 1); }
      const s0 = e.shield;
      for (let i = 0; i < 4; i++) { if (contaminate) probe(f, t, (ctx) => ctx.apply(e, 1)); skip(f, 15); }
      return e.shield - s0;
    };
    const clean = run(false), dirty = run(true);
    expect(clean).toBeGreaterThan(0);
    expect(dirty / clean).toBeLessThan(0.6);
  });

  test('the caps: extra damage taken shares CAPS.damageTaken with every other exposure; the cut is at most ELEMENT_LIMITS.healCut', () => {
    const { f, t, hitter } = bench([['e:radiation/radiation-intensity', 3], ['e:radiation/exposure-capacity', 3]]);
    const e = foe(f, 7);
    const max = S(f, t, 'radiation.max');
    expect(max).toBe(base('radiation.max') + modOf('e:radiation/exposure-capacity', 'radiation.max'));
    probe(f, t, (ctx) => ctx.apply(e, max));
    skip(f, STATUS_TICKS + 1);
    expect(meterOf(e, 'radiation')).toBe(max);
    const vuln = max * S(f, t, 'radiation.vulnerability') / 100;
    expect(hitTaken(f, hitter, e)).toBeCloseTo(1000 * (1 + vuln), 3);
    expect(healMul(f, e)).toBeCloseTo(1 - Math.min(LIM.healCut, max * base('radiation.cut') / 100), 9);
    // another tower exposes it too (a weapon's mark or Corrosion would do the same): one cap for all
    probe(f, f.tower(hitter.id)!, (ctx) => ctx.expose(e, 0.95, 5));
    expect(hitTaken(f, hitter, e)).toBeCloseTo(1000 * (1 + CAPS.damageTaken), 6);
  });

  test('Radiation works on every weapon: Gatling, Cannon, Railgun and Beam all contaminate, and the enemy takes more', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam'] as const) {
      const { f } = elementBench({ weapon: w, element: 'radiation' });
      const hitter = addTower(f, { tile: [3, 3], element: 'radiation' });
      hold(f, hitter);
      const e = foe(f, 7);
      skip(f, 240);
      expect([w, meterOf(e, 'radiation') > 0]).toEqual([w, true]);
      expect([w, hitTaken(f, hitter, e) > 1000]).toEqual([w, true]);
    }
  });

  test('Persistent Radiation lengthens it; Radiation Exposure speeds it; Radiation Intensity raises the extra damage', () => {
    const { f, t } = elementBench({ element: 'radiation', nodes: [['e:radiation/persistent-radiation', 3], ['e:radiation/radiation-exposure', 3], ['e:radiation/radiation-intensity', 3]] });
    expect(S(f, t, 'radiation.seconds')).toBe(base('radiation.seconds') + modOf('e:radiation/persistent-radiation', 'radiation.seconds'));
    expect(S(f, t, 'radiation.buildup')).toBeCloseTo(base('radiation.buildup') * (1 + modOf('e:radiation/radiation-exposure', 'radiation.buildup', 'pct') / 100), 9);
    expect(S(f, t, 'radiation.vulnerability')).toBeCloseTo(base('radiation.vulnerability') * (1 + modOf('e:radiation/radiation-intensity', 'radiation.vulnerability', 'pct') / 100), 9);
  });
});

describe('two radiation towers on the same enemies', () => {
  test('they fill one meter; the extra damage is the strongest tower\'s, never the sum', () => {
    const { f, t, hitter } = bench();
    const B = addTower(f, { tile: [3, 7], element: 'radiation', nodes: [['e:radiation/radiation-intensity', 3]] });
    hold(f, B);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 50));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 50));
    expect(meterOf(e, 'radiation')).toBe(100);
    expect(contributionsOf(e, 'radiation').map((c) => c.tower).sort()).toEqual([t.id, B.id].sort());
    skip(f, STATUS_TICKS * 3);
    const strong = 100 * S(f, B, 'radiation.vulnerability') / 100;
    expect(hitTaken(f, hitter, e)).toBeCloseTo(1000 * (1 + strong), 6);
  });

  test('section 19: ordinary Contamination does not gain another tower\'s mechanics', () => {
    const { f, t } = bench();                                                     // A: ordinary
    const B = addTower(f, { tile: [3, 7], element: 'radiation', nodes: DEATH });     // B: Death Contamination
    const C = addTower(f, { tile: [3, 8], element: 'radiation', nodes: RESIDUE });   // C: Radioactive Residue
    for (const x of [B, C]) hold(f, x);
    const e = foe(f, 7, { hp: 1 }), n1 = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(e, 50));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 30));
    probe(f, f.tower(C.id)!, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    expect(contributionsOf(n1, 'radiation').map((c) => c.tower)).toEqual([B.id]);
    expect(f.elementZones!.map((z) => [z.tower, z.mechanic])).toEqual([[C.id, 'radiation.residue']]);
    const g = bench();
    const x = foe(g.f, 7, { hp: 1 }), y = foe(g.f, 7.3);
    probe(g.f, g.t, (ctx) => ctx.apply(x, 50));
    probe(g.f, g.t, (ctx) => ctx.damage(x, 10));
    skip(g.f, 1);
    expect(meterOf(y, 'radiation')).toBe(0);
    expect(g.f.elementZones!.length).toBe(0);
  });
});

describe('Contagion', () => {
  test('Contamination Transfer: an enemy at transferAt passes transferShare to the nearest CLEAN enemies, once per transferEvery', () => {
    const { f, t } = bench(TRANSFER);
    const e = foe(f, 7);
    const dirty = foe(f, 7.15);
    const clean = [0.3, 0.5, 0.7].map((k) => foe(f, 7 + k));
    probe(f, t, (ctx) => ctx.apply(dirty, 5));
    probe(f, t, (ctx) => ctx.apply(e, 80));
    skip(f, STATUS_TICKS + 1);
    const want = 80 * base('radiation.transferShare') / 100;
    expect(meterOf(dirty, 'radiation')).toBe(5);
    expect(clean.map((x) => meterOf(x, 'radiation'))).toEqual([want, want, 0].map((v, i) => (i < base('radiation.transferTargets') ? want : v)));
    expect(contributionsOf(clean[0], 'radiation')[0].depth).toBe(1);
    // its cooldown: the third clean enemy is still clean a tick later
    skip(f, STATUS_TICKS);
    expect(meterOf(clean[2], 'radiation')).toBe(0);
    skip(f, Math.ceil(base('radiation.transferEvery') * 60));
    expect(meterOf(clean[2], 'radiation')).toBeGreaterThan(0);
  });

  test('below transferAt, or second-hand without Contagion, nothing passes', () => {
    const { f, t } = bench(TRANSFER);
    const low = foe(f, 3), n1 = foe(f, 3.3);
    const hand = foe(f, 7), n2 = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(low, base('radiation.transferAt') - 1));
    probe(f, t, (ctx) => ctx.apply(hand, 90), 1);
    skip(f, STATUS_TICKS * 6);
    expect(meterOf(n1, 'radiation')).toBe(0);
    expect(meterOf(n2, 'radiation')).toBe(0);
  });

  test('Death Contamination: a contaminated enemy that dies passes deathShare to the nearest enemies (ranks raise it)', () => {
    for (const rank of [1, 3]) {
      const { f, t } = bench([...TRANSFER, ['e:radiation/death-contamination', rank]]);
      const src = foe(f, 7, { hp: 1 });
      const others = [0.2, 0.4, 0.6, 0.8, 1.0].map((k) => foe(f, 7 + k));
      probe(f, t, (ctx) => ctx.apply(src, 40));   // below transferAt: only the death passes it on
      probe(f, t, (ctx) => ctx.damage(src, 10));
      skip(f, 1);
      const share = S(f, t, 'radiation.deathShare');
      expect(share).toBe(base('radiation.deathShare') + (rank > 1 ? modOf('e:radiation/death-contamination', 'radiation.deathShare', 'add', rank) : 0));
      const got = others.map((e) => meterOf(e, 'radiation'));
      expect(got.filter((m) => m > 0).length).toBe(base('radiation.deathTargets'));
      // each X%, while the receivers together stay within ELEMENT_LIMITS.spreadShare of the source (review finding 6)
      for (const m of got.filter((x) => x > 0)) expect(m).toBeCloseTo(Math.min(40 * share / 100, 40 * LIM.spreadShare / base('radiation.deathTargets')), 9);
    }
  });

  test('Exposure Radius widens the spread and passes on more', () => {
    const { f, t } = bench([...DEATH, ['e:radiation/exposure-radius', 3]]);
    expect(S(f, t, 'radiation.spreadRadius')).toBe(base('radiation.spreadRadius') + modOf('e:radiation/exposure-radius', 'radiation.spreadRadius'));
    expect(S(f, t, 'radiation.transferShare')).toBe(base('radiation.transferShare') + modOf('e:radiation/exposure-radius', 'radiation.transferShare'));
  });

  test('Contagion: second-hand Contamination passes on too, down to its generations, then it ends', () => {
    for (const [nodes, deep] of [[DEATH, false], [CONTAGION, true]] as const) {
      const { f, t } = bench([...nodes]);
      const b = foe(f, 3), c = foe(f, 3.4);
      probe(f, t, (ctx) => ctx.apply(b, 90), 1);   // b is contaminated second-hand
      skip(f, STATUS_TICKS + 1);
      expect([deep, meterOf(c, 'radiation') > 0]).toEqual([deep, deep]);
      if (deep) expect(contributionsOf(c, 'radiation')[0].depth).toBe(2);
    }
    // at the last generation it does not pass on
    const { f, t } = bench(CONTAGION);
    const g = S(f, t, 'radiation.generations');
    const b = foe(f, 3), c = foe(f, 3.4);
    probe(f, t, (ctx) => ctx.apply(b, 90), g);
    skip(f, STATUS_TICKS * 6);
    expect(meterOf(c, 'radiation')).toBe(0);
    expect(S(f, t, 'radiation.transferTargets')).toBe(base('radiation.transferTargets') + modOf('e:radiation/contagion', 'radiation.transferTargets'));
  });

  test('Contagion through deaths stops at its generations (and never past the core\'s depth)', () => {
    const { f, t } = bench(CONTAGION);
    const es: EnemyView[] = [];
    for (let i = 0; i < 7; i++) es.push(foe(f, 0.6 + i * 1.3, { hp: 1 }));
    probe(f, t, (ctx) => ctx.apply(es[0], 100));
    for (const e of es) { probe(f, t, (ctx) => { if (e.alive && ctx.meter(e) > 0) ctx.damage(e, 10); }); skip(f, 1); }
    const gens = Math.min(S(f, t, 'radiation.generations'), LIM.depth);
    expect(es.slice(0, gens + 1).every((e) => !e.alive)).toBe(true);
    expect(es.slice(gens + 1).every((e) => e.alive && meterOf(e, 'radiation') === 0)).toBe(true);
  });

  test('Contagion dies out in a group once the tower is quiet: no two enemies keep each other contaminated', () => {
    const { f, t, hitter } = bench(CONTAGION);
    const group: EnemyView[] = [];
    for (let i = 0; i < 12; i++) group.push(foe(f, 6 + (i % 4) * 0.25, { off: (Math.floor(i / 4) - 1) * 0.25 }));
    group.forEach((e, i) => { if (i % 3 === 0) probe(f, t, (ctx) => ctx.apply(e, 100)); });
    skip(f, 60 * 2);
    expect(group.filter((e) => meterOf(e, 'radiation') > 0).length).toBeGreaterThan(4);   // it passed on
    skip(f, Math.ceil((S(f, t, 'radiation.seconds') * (LIM.depth + 2) + 2) * 60));
    expect(group.every((e) => meterOf(e, 'radiation') === 0)).toBe(true);
    expect(hitTaken(f, hitter, group[0])).toBeCloseTo(1000, 6);
  });
});

describe('Critical Mass', () => {
  test('Critical Exposure: at criticalAt an enemy detonates, losing criticalCost of its Contamination and hurting those around', () => {
    const { f, t } = bench(CRITICAL);
    const e = foe(f, 7), n = foe(f, 7.5), far = foe(f, 9.5);
    const at = S(f, t, 'radiation.criticalAt');
    probe(f, t, (ctx) => ctx.apply(e, at));
    const h = [n.hp, far.hp];
    skip(f, 1);
    expect(meterOf(e, 'radiation')).toBeCloseTo(at * (1 - base('radiation.criticalCost') / 100), 9);
    const blast = S(f, t, 'dps') * base('radiation.blastDamage') / 100;
    expect(h[0] - n.hp).toBeCloseTo(blast, 3);
    expect(h[1] - far.hp).toBe(0);
    expect(meterOf(n, 'radiation')).toBe(0);     // a plain blast does not contaminate
    // within its guard it does not detonate again
    probe(f, t, (ctx) => ctx.apply(e, at));
    skip(f, 1);
    expect(h[0] - n.hp).toBeCloseTo(blast, 3);
    skip(f, Math.ceil(base('radiation.blastGuard') * 60));
    probe(f, t, (ctx) => ctx.apply(e, 1));
    skip(f, 1);
    expect(h[0] - n.hp).toBeGreaterThan(blast * 1.5);
  });

  test('Radioactive Blast raises its damage and radius', () => {
    const { f, t } = bench([...CRITICAL, ['e:radiation/radioactive-blast', 3]]);
    expect(S(f, t, 'radiation.blastDamage')).toBe(base('radiation.blastDamage') + modOf('e:radiation/radioactive-blast', 'radiation.blastDamage'));
    expect(S(f, t, 'radiation.blastRadius')).toBe(base('radiation.blastRadius') + modOf('e:radiation/radioactive-blast', 'radiation.blastRadius'));
  });

  test('Critical Mass: blasts hit harder and more enemies, and share massShare of the Contamination used among them', () => {
    const { f, t } = bench(MASS);
    const e = foe(f, 7), n = foe(f, 7.5);
    const at = S(f, t, 'radiation.criticalAt');
    probe(f, t, (ctx) => ctx.apply(e, at));
    const h = n.hp;
    skip(f, 1);
    const dmg = S(f, t, 'dps') * S(f, t, 'radiation.blastDamage') / 100 * S(f, t, 'radiation.massBonus');
    expect(h - n.hp).toBeCloseTo(dmg, 3);
    const used = at * base('radiation.criticalCost') / 100;
    expect(meterOf(n, 'radiation')).toBeCloseTo(used * base('radiation.massShare') / 100 / 2, 6);
    expect(contributionsOf(n, 'radiation')[0].depth).toBe(1);
    expect(S(f, t, 'radiation.blastTargets')).toBe(base('radiation.blastTargets') + modOf('e:radiation/critical-mass', 'radiation.blastTargets'));
  });

  test('a chain of Critical Mass blasts through a packed group fades out', () => {
    const { f, t } = bench(MASS);
    const group: EnemyView[] = [];
    for (let i = 0; i < 16; i++) group.push(foe(f, 6 + (i % 4) * 0.2, { off: (Math.floor(i / 4) - 1.5) * 0.2 }));
    for (const e of group) probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'radiation.criticalAt') - 1));
    probe(f, t, (ctx) => ctx.apply(group[0], 5));
    skip(f, 60 * 2);
    const n = coreOf(f).counts.explosions;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThanOrEqual(group.length);   // each enemy at most once within its guard
    skip(f, 60 * 10);
    expect(coreOf(f).counts.explosions).toBe(n);   // and nothing more after that
  });
});

describe('Fallout', () => {
  test('Radioactive Residue: a contaminated enemy leaves fallout that contaminates the enemies in it, and it ends', () => {
    const { f, t } = bench(RESIDUE);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('radiation.zoneRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('radiation.zoneTime'), 9);
    skip(f, 60);
    expect(meterOf(walker, 'radiation')).toBeCloseTo(base('radiation.zoneApply'), 0);
    expect(contributionsOf(walker, 'radiation')[0].depth).toBe(1);
    skip(f, Math.ceil(base('radiation.zoneTime') * 60));
    expect(f.elementZones!.length).toBe(0);
  });

  test('Nuclear Fallout: enemies in fallout take falloutVuln more and heal falloutCut less, whatever their meter; it ends', () => {
    const { f, t, hitter } = bench(NUCLEAR);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    expect(S(f, t, 'radiation.zoneApply')).toBeCloseTo(base('radiation.zoneApply') * (1 + modOf('e:radiation/nuclear-fallout', 'radiation.zoneApply', 'pct') / 100), 9);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 2);
    const vuln = base('radiation.falloutVuln') / 100;
    const own = meterOf(walker, 'radiation') * S(f, t, 'radiation.vulnerability') / 100;
    expect(own).toBeLessThan(vuln);
    expect(hitTaken(f, hitter, walker)).toBeCloseTo(1000 * (1 + vuln), 6);
    expect(healMul(f, walker)).toBeCloseTo(1 - base('radiation.falloutCut') / 100, 9);
    // the zone ends, then the status: everything ends
    skip(f, Math.ceil((S(f, t, 'radiation.zoneTime') + S(f, t, 'radiation.seconds') + 1) * 60));
    expect(f.elementZones!.length).toBe(0);
    expect(meterOf(walker, 'radiation')).toBe(0);
    expect(hitTaken(f, hitter, walker)).toBeCloseTo(1000, 6);
    expect(healMul(f, walker)).toBe(1);
  });

  test('fallout from many deaths stays within the zone limits', () => {
    const { f, t } = bench(NUCLEAR);
    for (let i = 0; i < 20; i++) { const e = foe(f, 1 + i * 0.45, { hp: 1 }); probe(f, t, (ctx) => ctx.apply(e, 10)); probe(f, t, (ctx) => ctx.damage(e, 10)); }
    skip(f, 2);
    expect(f.elementZones!.filter((z) => z.tower === t.id).length).toBeLessThanOrEqual(LIM.zones.perTower);
  });
});

describe('a partner tower gains', () => {
  test('a plain Gatling beside a Radiation Railgun deals more to a boss than beside a Railgun without an element', () => {
    const run = (withElement: boolean) => {
      const b = elementBench({ weapon: 'railgun', element: withElement ? 'radiation' : null, nodes: [] });
      const g = addTower(b.f, { weapon: 'gunner', tile: [3, 6] });
      const boss = b.f.spawn('boss', { d: 7, speed: 0, hp: 1e13, armor: 0 });
      void boss;
      skip(b.f, 60 * 20);
      return b.f.tower(g.id)!.dealt;
    };
    const plain = run(false), dirty = run(true);
    expect(dirty / plain).toBeGreaterThan(1.05);
    expect(dirty / plain).toBeLessThan(1 + CAPS.damageTaken);
  });
});

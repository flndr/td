// Fire: its tree's mechanics in the fight, with the numbers read from the data (src/rpg/data/elements/fire.ts) so
// that a balance pass never has to touch a test. Owner: the Fire owner.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as FIRE } from '../src/rpg/sim/elements/fire';
import { ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';
import { addTower, collect, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.fire;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
/** Heat one status tick of decay takes at most (the meter's most x the share a second x the tick). */
const decayStep = (f: FightTest, t: TowerView) => S(f, t, 'fire.max') * S(f, t, 'fire.decay') / 100 * LIM.tick;
const kill = (f: FightTest, t: TowerView, e: EnemyView) => probe(f, t, (ctx) => { if (e.alive) ctx.damage(e, 1e3); });

const COMBUSTION: [NodeId, number][] = [['e:fire/thermal-potency', 1], ['e:fire/critical-temperature', 1]];
const CHAIN: [NodeId, number][] = [...COMBUSTION, ['e:fire/searing-blasts', 1], ['e:fire/blast-expansion', 1], ['e:fire/chain-combustion', 1]];
const RESIDUE: [NodeId, number][] = [['e:fire/persistent-flame', 1], ['e:fire/burning-residue', 1]];
const SCORCHED: [NodeId, number][] = [...RESIDUE, ['e:fire/expanding-flames', 1], ['e:fire/sustained-inferno', 1], ['e:fire/scorched-earth', 1]];
const TRANSMISSION: [NodeId, number][] = [['e:fire/flame-intensity', 1], ['e:fire/flame-transmission', 1]];
const IGNITION: [NodeId, number][] = [...TRANSMISSION, ['e:fire/death-ignition', 1]];
const FIRESTORM: [NodeId, number][] = [...IGNITION, ['e:fire/expanding-wildfire', 1], ['e:fire/firestorm', 1]];

describe('coverage', () => {
  test('every fire mechanic has an ability and every fire stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/fire.ts'), 'utf8');
    expect(elementCoverage(DEF, FIRE, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('Fire can be chosen (no stub left) and its status names Heat, a threshold and a decay', () => {
    expect(DEF.stub).toBeUndefined();
    expect(FIRE).not.toBeNull();
    expect(DEF.meter).toBe('Heat');
    expect(DEF.status.threshold).toBe('fire.blastAt');
    expect(DEF.status.decay).toBe('fire.decay');
  });
});

describe('Heat and burning (the root)', () => {
  test('below fire.igniteAt nothing burns; from it each point deals fire.burn % of the DPS a second, credited to the tower', () => {
    const { f, t } = elementBench({ element: 'fire' });
    hold(f, t);
    const cold = foe(f, 7), hot = foe(f, 8, { armor: 1e5 });
    const ign = S(f, t, 'fire.igniteAt');
    probe(f, t, (ctx) => { ctx.apply(cold, ign * 0.5); ctx.apply(hot, 100); });
    const h0 = [cold.hp, hot.hp];
    skip(f, 15);   // one status tick: Heat 100 minus at most one step of decay, through armour
    expect(cold.hp).toBe(h0[0]);
    const dps = S(f, t, 'dps');
    const per = (m: number) => m * dps * base('fire.burn') / 100 * LIM.tick;
    const took = h0[1] - hot.hp;
    expect(took).toBeLessThanOrEqual(per(100) * 1.001);
    expect(took).toBeGreaterThanOrEqual(per(100 - decayStep(f, t)) * 0.999);
    expect(near(f.tower(t.id)!.dealtBy!['fire.burning'], took, 1e-6)).toBe(true);
    expect(f.tower(t.id)!.meter!.total.element).toBeGreaterThan(0);
  });

  test('Heat flares and fades: it falls by fire.decay of its most a second, ends fire.seconds after the last build-up, and the burning stops', () => {
    const { f, t } = elementBench({ element: 'fire' });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, 60);
    const fall = 100 - meterOf(e, 'fire');
    expect(near(fall, S(f, t, 'fire.max') * base('fire.decay') / 100, 0.3)).toBe(true);
    skip(f, Math.ceil(base('fire.seconds') * 60));
    expect(meterOf(e, 'fire')).toBe(0);
    const hp = e.hp;
    skip(f, 120);
    expect(e.hp).toBe(hp);
  });

  test('a tower that keeps firing holds Heat near its most; when it stops the Heat is gone within seconds (Poison would stay)', () => {
    const { f, t } = elementBench({ element: 'fire' });
    const e = foe(f, 7);
    skip(f, 60 * 6);
    expect(meterOf(e, 'fire')).toBeGreaterThan(S(f, t, 'fire.max') * 0.9);
    expect(f.tower(t.id)!.dealtBy!['fire.burning']).toBeGreaterThan(0);
    hold(f, t);
    skip(f, Math.ceil((S(f, t, 'fire.seconds') + LIM.tick) * 60) + 1);
    expect(meterOf(e, 'fire')).toBe(0);
  });

  test('Thermal Potency raises build-up, Persistent Flame slows the fall and lengthens Heat, Flame Intensity raises burning', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: [['e:fire/thermal-potency', 3], ['e:fire/persistent-flame', 3], ['e:fire/flame-intensity', 3]] });
    expect(S(f, t, 'fire.buildup')).toBeCloseTo(base('fire.buildup') * (1 + modOf('e:fire/thermal-potency', 'fire.buildup', 'pct') / 100), 9);
    expect(S(f, t, 'fire.decay')).toBeCloseTo(base('fire.decay') * (1 + modOf('e:fire/persistent-flame', 'fire.decay', 'pct') / 100), 9);
    expect(S(f, t, 'fire.decay')).toBeLessThan(base('fire.decay'));
    expect(S(f, t, 'fire.seconds')).toBeCloseTo(base('fire.seconds') + modOf('e:fire/persistent-flame', 'fire.seconds'), 9);
    expect(S(f, t, 'fire.burn')).toBeCloseTo(base('fire.burn') * (1 + modOf('e:fire/flame-intensity', 'fire.burn', 'pct') / 100), 9);
  });

  test('Fire works on every weapon: Gatling, Cannon, Railgun and Beam all build Heat and burn', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam'] as const) {
      const { f, t } = elementBench({ weapon: w, element: 'fire' });
      const e = foe(f, 7);
      skip(f, 240);
      expect([w, meterOf(e, 'fire') >= S(f, t, 'fire.igniteAt')]).toEqual([w, true]);
      expect([w, (f.tower(t.id)!.dealtBy!['fire.burning'] ?? 0) > 0]).toEqual([w, true]);
    }
  });
});

describe('two Fire towers on the same enemies', () => {
  test('concentrated fire: two towers heat an enemy more than twice as fast as one (the fall is the same), and both burn it', () => {
    const rise = (two: boolean) => {
      const { f, t } = elementBench({ element: 'fire' });
      const B = two ? addTower(f, { tile: [3, 6], element: 'fire' }) : null;
      const e = foe(f, 7);
      skip(f, 60);
      return { m: meterOf(e, 'fire'), f, t, B, e };
    };
    const one = rise(false), two = rise(true);
    expect(one.m).toBeGreaterThan(0);
    expect(two.m).toBeGreaterThan(2 * one.m);
    skip(two.f, 240);
    expect(contributionsOf(two.e, 'fire').map((c) => c.tower).sort()).toEqual([two.t.id, two.B!.id].sort());
    expect(two.f.tower(two.t.id)!.dealtBy!['fire.burning']).toBeGreaterThan(0);
    expect(two.f.tower(two.B!.id)!.dealtBy!['fire.burning']).toBeGreaterThan(0);
  });

  test('section 19: ordinary Fire does not gain another tower\'s mechanics; each mechanic triggers for its own tower', () => {
    const { f, t } = elementBench({ element: 'fire' });                          // A: ordinary
    const B = addTower(f, { tile: [3, 6], element: 'fire', nodes: RESIDUE });     // B: Burning Residue
    for (const x of [t, B]) hold(f, x);
    const e = foe(f, 7, { hp: 1 });
    probe(f, t, (ctx) => ctx.apply(e, 60));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 30));
    kill(f, t, e);                                                                 // ordinary tower A kills it
    skip(f, 1);
    expect(f.elementZones!.map((z) => [z.tower, z.mechanic])).toEqual([[B.id, 'fire.residue']]);
    // only ordinary Fire: nothing happens on death
    const g = elementBench({ element: 'fire' });
    hold(g.f, g.t);
    const x = foe(g.f, 7, { hp: 1 }), y = foe(g.f, 7.3);
    probe(g.f, g.t, (ctx) => ctx.apply(x, 100));
    kill(g.f, g.t, x);
    skip(g.f, 1);
    expect(meterOf(y, 'fire')).toBe(0);
    expect(g.f.elementZones!.length).toBe(0);
  });

  test('a tower sold: the Heat it owned ends at the next status tick, without explosions', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: COMBUSTION });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 90));
    expect(f.sell(t.id).ok).toBe(true);
    skip(f, 20);
    expect(meterOf(e, 'fire')).toBe(0);
    expect(coreOf(f).counts.explosions).toBe(0);
  });
});

describe('Combustion', () => {
  test('Critical Temperature: at fire.blastAt the enemy explodes, losing fire.blastCost of its Heat and hurting the nearest around it', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: COMBUSTION });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.5), far = foe(f, 9.5);
    const at = S(f, t, 'fire.blastAt');
    probe(f, t, (ctx) => ctx.apply(e, at));
    const h = [e.hp, n.hp, far.hp];
    skip(f, 1);
    expect(meterOf(e, 'fire')).toBeCloseTo(at * (1 - base('fire.blastCost') / 100), 6);
    const blast = S(f, t, 'dps') * base('fire.blastDamage') / 100;
    expect(h[0] - e.hp).toBeCloseTo(blast, 3);
    expect(h[1] - n.hp).toBeCloseTo(blast, 3);
    expect(h[2] - far.hp).toBe(0);
    expect(meterOf(n, 'fire')).toBe(0);              // without Chain Combustion an explosion passes no Heat
    // within its guard it does not explode again
    probe(f, t, (ctx) => ctx.apply(e, at));
    skip(f, 1);
    expect(h[1] - n.hp).toBeCloseTo(blast, 3);
    skip(f, Math.ceil(base('fire.blastGuard') * 60));
    probe(f, t, (ctx) => ctx.apply(e, at));
    skip(f, 1);
    expect(h[1] - n.hp).toBeGreaterThan(blast * 1.5);
  });

  test('an explosion hits at most fire.blastTargets enemies, itself included; Searing Blasts and Blast Expansion grow it', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: [...COMBUSTION, ['e:fire/searing-blasts', 3], ['e:fire/blast-expansion', 3]] });
    hold(f, t);
    expect(S(f, t, 'fire.blastDamage')).toBeCloseTo(base('fire.blastDamage') * (1 + modOf('e:fire/searing-blasts', 'fire.blastDamage', 'pct') / 100), 9);
    expect(S(f, t, 'fire.blastRadius')).toBe(base('fire.blastRadius') + modOf('e:fire/blast-expansion', 'fire.blastRadius'));
    const e = foe(f, 7);
    const ring: EnemyView[] = [];
    for (let i = 0; i < 9; i++) ring.push(foe(f, 7 + (i - 4) * 0.08, { off: ((i % 3) - 1) * 0.2 }));
    const hp = [e, ...ring].map((x) => x.hp);
    probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'fire.blastAt')));
    skip(f, 1);
    const hit = [e, ...ring].filter((x, i) => x.hp < hp[i]).length;
    expect(hit).toBe(S(f, t, 'fire.blastTargets'));
  });

  test('Chain Combustion: an explosion uses all the Heat and shares fire.chainHeat of it among the enemies hit, so a hot neighbour explodes in turn', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: CHAIN });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(n, 80), 1);
    const at = S(f, t, 'fire.blastAt');
    probe(f, t, (ctx) => ctx.apply(e, at));
    const before = coreOf(f).counts.explosions;
    skip(f, 1);
    // e used all; n got chainHeat of it (the only other enemy hit), reached the threshold and exploded in turn
    expect(coreOf(f).counts.explosions - before).toBe(2);
    expect(meterOf(n, 'fire')).toBeLessThan(1);
    // e took back part of n's explosion's Heat (n's blast hit e)
    expect(meterOf(e, 'fire')).toBeLessThanOrEqual(at * base('fire.chainHeat') / 100 + 1e-6);
  });

  test('Chain Combustion dies out: at most fire.chainDepth explosions in a row along a line of hot enemies', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: CHAIN });
    hold(f, t);
    const r = units(S(f, t, 'fire.blastRadius'));
    const line: EnemyView[] = [];
    for (let i = 0; i < 8; i++) line.push(foe(f, 1 + i * r * 0.9));
    // the line is hot (90) from build-up that is not first-hand (depth 3): only the explosions' Heat counts in depth
    for (const x of line.slice(1)) probe(f, t, (ctx) => ctx.apply(x, 90), LIM.depth);
    probe(f, t, (ctx) => ctx.apply(line[0], S(f, t, 'fire.blastAt')));
    const before = coreOf(f).counts.explosions;
    skip(f, 2);
    const blasts = coreOf(f).counts.explosions - before;
    expect(blasts).toBe(Math.min(S(f, t, 'fire.chainDepth'), LIM.depth));
    // the rest of the line kept its Heat (less one decay step)
    expect(meterOf(line[line.length - 1], 'fire')).toBeGreaterThan(90 - decayStep(f, t) * 2 - 1e-6);
  });

  test('without Chain Combustion a hot neighbour does not explode', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: COMBUSTION });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(n, 90), 1);
    probe(f, t, (ctx) => ctx.apply(e, S(f, t, 'fire.blastAt')));
    const before = coreOf(f).counts.explosions;
    skip(f, 2);
    expect(coreOf(f).counts.explosions - before).toBe(1);
    expect(meterOf(n, 'fire')).toBeGreaterThan(80);
  });
});

describe('Scorched Earth', () => {
  test('Burning Residue: a burning enemy leaves ground fire that hurts the enemies in it and ends; a cold one leaves nothing', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: RESIDUE });
    hold(f, t);
    const cold = foe(f, 3, { hp: 1 });
    probe(f, t, (ctx) => ctx.apply(cold, S(f, t, 'fire.igniteAt') * 0.5));
    kill(f, t, cold);
    skip(f, 1);
    expect(f.elementZones!.length).toBe(0);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    kill(f, t, e);
    skip(f, 1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('fire.groundRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('fire.groundTime'), 9);
    const hp = walker.hp;
    skip(f, 60);
    const perSec = S(f, t, 'dps') * base('fire.groundDamage') / 100;
    expect(near(hp - walker.hp, perSec, 0.3)).toBe(true);
    expect(meterOf(walker, 'fire')).toBe(0);         // plain ground fire builds no Heat
    skip(f, Math.ceil(base('fire.groundTime') * 60));
    expect(f.elementZones!.length).toBe(0);
  });

  test('Expanding Flames and Sustained Inferno grow the ground fire', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: [...RESIDUE, ['e:fire/expanding-flames', 3], ['e:fire/sustained-inferno', 3]] });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    kill(f, t, e);
    skip(f, 1);
    const z = f.elementZones![0];
    expect(z.r).toBeCloseTo(units(base('fire.groundRadius') + modOf('e:fire/expanding-flames', 'fire.groundRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('fire.groundTime') + modOf('e:fire/sustained-inferno', 'fire.groundTime'), 9);
    expect(S(f, t, 'fire.groundDamage')).toBeCloseTo(base('fire.groundDamage') * (1 + modOf('e:fire/sustained-inferno', 'fire.groundDamage', 'pct') / 100), 9);
  });

  test('Scorched Earth: ground fire lasts longer and heats the enemies in it, but never above fire.groundHeatMax', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: SCORCHED });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2), hot = foe(f, 6.9);
    probe(f, t, (ctx) => ctx.apply(hot, 95));
    probe(f, t, (ctx) => ctx.apply(e, 100));
    kill(f, t, e);
    skip(f, 1);
    const z = f.elementZones![0];
    expect(z.until - z.born).toBeCloseTo(S(f, t, 'fire.groundTime'), 9);
    skip(f, 30);
    expect(meterOf(walker, 'fire')).toBeGreaterThan(0);
    skip(f, 150);
    const cap = S(f, t, 'fire.groundHeatMax');
    expect(meterOf(walker, 'fire')).toBeLessThanOrEqual(cap + 1e-6);
    expect(meterOf(walker, 'fire')).toBeGreaterThan(cap - S(f, t, 'fire.groundHeat') * LIM.zones.every - decayStep(f, t) * 3);
    expect(meterOf(walker, 'fire')).toBeGreaterThanOrEqual(S(f, t, 'fire.igniteAt'));   // it burns
    // an enemy already hotter than the cap gets nothing from the ground: it only cools
    expect(meterOf(hot, 'fire')).toBeLessThan(95);
  });

  test('overlapping ground fires do not all count', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: [...RESIDUE, ['e:fire/expanding-flames', 3]] });
    hold(f, t);
    const walker = foe(f, 7.2);
    for (let i = 0; i < 4; i++) {
      const d = foe(f, 7 + i * 0.05, { hp: 1, off: (i - 1.5) * 0.3 });
      probe(f, t, (ctx) => { ctx.apply(d, 100); ctx.damage(d, 1e3); });
    }
    skip(f, 1);
    const hp = walker.hp;
    skip(f, 60);
    const perSec = S(f, t, 'dps') * S(f, t, 'fire.groundDamage') / 100;
    expect(hp - walker.hp).toBeLessThanOrEqual(perSec * LIM.zones.overlap * 1.15);
  });
});

describe('Wildfire', () => {
  test('Flame Transmission: from fire.spreadAt Heat an enemy passes fire.spreadShare of it to the nearest enemies that are not burning, once per fire.spreadEvery', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: TRANSMISSION });
    hold(f, t);
    const src = foe(f, 7), burning = foe(f, 7.1);
    const cold = [0.3, 0.5, 0.7, 0.9].map((k) => foe(f, 7 + k));
    probe(f, t, (ctx) => { ctx.apply(src, 100); ctx.apply(burning, 60); });
    skip(f, 15);
    const got = cold.map((e) => meterOf(e, 'fire'));
    const n = S(f, t, 'fire.spreadTargets');
    expect(got.filter((m) => m > 0).length).toBe(n);
    expect(got.slice(n).every((m) => m === 0)).toBe(true);   // the nearest first
    // each X%, while the receivers together stay within ELEMENT_LIMITS.spreadShare of the source (review finding 6)
    const share = Math.min(S(f, t, 'fire.spreadShare') / 100, LIM.spreadShare / n);
    for (const m of got.slice(0, n)) { expect(m).toBeLessThanOrEqual(100 * share + 1e-6); expect(m).toBeGreaterThan((100 - decayStep(f, t)) * share - decayStep(f, t) - 1e-6); }
    // the burning neighbour got nothing (it only cooled)
    expect(meterOf(burning, 'fire')).toBeLessThan(60);
    expect(contributionsOf(cold[0], 'fire')[0].depth).toBe(1);
    // within fire.spreadEvery it does not pass again; the cold ones now burn, so the third and fourth stay cold
    const third = meterOf(cold[n], 'fire');
    skip(f, 15);
    expect(meterOf(cold[n], 'fire')).toBe(third);
  });

  test('below fire.spreadAt nothing spreads', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: TRANSMISSION });
    hold(f, t);
    const src = foe(f, 7), n = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(src, S(f, t, 'fire.spreadAt') - 5));
    skip(f, 60);
    expect(meterOf(n, 'fire')).toBe(0);
  });

  test('Death Ignition: a burning enemy that dies passes fire.deathShare of its Heat to the nearest cold enemies; its ranks raise the share', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: [...TRANSMISSION, ['e:fire/death-ignition', 3]] });
    hold(f, t);
    expect(S(f, t, 'fire.deathShare')).toBe(base('fire.deathShare') + modOf('e:fire/death-ignition', 'fire.deathShare'));
    const e = foe(f, 7, { hp: 1 });
    const others = [0.2, 0.4, 0.6, 0.8].map((k) => foe(f, 7 + k));
    probe(f, t, (ctx) => ctx.apply(e, 70));    // under spreadAt: only the death passes Heat
    kill(f, t, e);
    skip(f, 1);
    const got = others.map((x) => meterOf(x, 'fire'));
    const n = S(f, t, 'fire.deathTargets');
    expect(got.filter((m) => m > 0).length).toBe(n);
    for (const m of got.slice(0, n)) expect(m).toBeCloseTo(70 * Math.min(S(f, t, 'fire.deathShare') / 100, LIM.spreadShare / n), 6);
  });

  test('without Firestorm Heat passed on does not pass on again; with Firestorm it does, to its generations', () => {
    for (const [nodes, deep] of [[IGNITION, false], [FIRESTORM, true]] as const) {
      const { f, t } = elementBench({ element: 'fire', nodes: [...nodes] });
      hold(f, t);
      // 1.2 tiles apart: a spread (radius 1.25 tiles, 2 with Expanding Wildfire) reaches the next enemy only
      const a = foe(f, 2, { hp: 1 }), b = foe(f, 3.2, { hp: 1 }), c = foe(f, 4.4, { hp: 1 });
      probe(f, t, (ctx) => ctx.apply(a, 100));
      for (const e of [a, b]) { probe(f, t, (ctx) => { if (e.alive) ctx.damage(e, 1e3); }); skip(f, 1); }
      expect(b.alive).toBe(false);
      expect([deep, meterOf(c, 'fire') > 0]).toEqual([deep, deep]);
      if (deep) expect(contributionsOf(c, 'fire')[0].depth).toBe(2);
    }
  });

  test('Firestorm stops at its generations (and never past the core\'s depth)', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: FIRESTORM });
    hold(f, t);
    const es: EnemyView[] = [];
    for (let i = 0; i < 7; i++) es.push(foe(f, 0.6 + i * 1.2, { hp: 1 }));
    probe(f, t, (ctx) => ctx.apply(es[0], 100));
    // kill each enemy that carries Heat in turn, topped up to full at the depth it has (so that only the
    // generations, not the Heat passed on, decide where it stops): its death passes Heat to the next one
    for (const e of es) {
      probe(f, t, (ctx) => {
        if (!e.alive || !(ctx.meter(e) > 0)) return;
        ctx.apply(e, 100, { depth: contributionsOf(e, 'fire')[0].depth });
        ctx.damage(e, 1e3);
      });
      skip(f, 1);
    }
    const gens = Math.min(S(f, t, 'fire.generations'), LIM.depth);
    expect(es.slice(0, gens + 1).every((e) => !e.alive)).toBe(true);
    expect(es.slice(gens + 1).every((e) => e.alive && meterOf(e, 'fire') === 0)).toBe(true);
  });

  test('a crowd under Firestorm does not heat itself: with the tower held, every meter ends', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: FIRESTORM });
    hold(f, t);
    const crowd: EnemyView[] = [];
    for (let i = 0; i < 20; i++) crowd.push(foe(f, 5 + (i % 5) * 0.3, { off: (Math.floor(i / 5) - 1.5) * 0.25 }));
    for (const e of crowd) probe(f, t, (ctx) => ctx.apply(e, 100));
    const evs = collect(f, 60 * 8);
    expect(crowd.every((e) => meterOf(e, 'fire') === 0)).toBe(true);
    expect(evs.filter((e) => e.type === 'hit' && e.cause === 'element').length).toBeGreaterThan(0);
  });
});

describe('beside other towers', () => {
  test('Fire and Poison on one enemy: both statuses stay, each burns or poisons for its own tower', () => {
    const { f, t } = elementBench({ element: 'fire' });
    const P = addTower(f, { tile: [3, 6], element: 'poison' });
    const e = foe(f, 7);
    skip(f, 60 * 5);
    expect(meterOf(e, 'fire')).toBeGreaterThan(0);
    expect(meterOf(e, 'poison')).toBeGreaterThan(0);
    expect(f.tower(t.id)!.dealtBy!['fire.burning']).toBeGreaterThan(0);
    expect(f.tower(P.id)!.dealtBy!['poison.toxicity']).toBeGreaterThan(0);
    expect(f.tower(P.id)!.dealtBy!['fire.burning'] ?? 0).toBe(0);
  });

  test('a tower without an element that kills a burning enemy still sets off Fire\'s death mechanics', () => {
    const { f, t } = elementBench({ element: 'fire', nodes: RESIDUE });
    addTower(f, { tile: [3, 6], weapon: 'gunner' });
    const e = foe(f, 7.3);
    skip(f, 60 * 3);
    hold(f, t);
    expect(meterOf(e, 'fire')).toBeGreaterThanOrEqual(S(f, t, 'fire.igniteAt'));
    (e as { hp: number }).hp = 1;
    skip(f, 20);
    expect(e.alive).toBe(false);
    expect(f.elementZones!.some((z) => z.tower === t.id && z.mechanic === 'fire.residue')).toBe(true);
  });
});

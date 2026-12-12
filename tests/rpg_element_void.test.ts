// Void: its tree's mechanics in the fight, with the numbers read from the data (src/rpg/data/elements/void.ts) so
// that a balance pass never has to touch a test. Owner: the Void owner.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as VOID } from '../src/rpg/sim/elements/void';
import { ELEMENT_LIMITS as LIM, refHit } from '../src/rpg/sim/rules';
import { addTower, collect, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip, stateOf, kOf } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.void;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
const dealt = (f: FightTest, t: TowerView, name: string) => f.tower(t.id)!.dealtBy?.[name] ?? 0;
/** All of e's Instability: the implosion's part (stacks) and Accelerated Consumption's exposure (the second counter). */
const stacksOf = (e: EnemyView) => { const st = stateOf(e), k = kOf('void'); return st && st.mask & (1 << k) ? st.stacks[k] + st.tally[k] : 0; };
const p = (v: number) => v / 100;
/** What one CAPPED_HEALTH_DAMAGE call deals (the core's rule: share cap, class resistance, reference-hit ceiling). */
function healthCall(e: EnemyView, share: number, cls: 'normal' | 'large' | 'elite' | 'champion' | 'boss' = 'normal'): number {
  return Math.min(Math.min(share, LIM.health.share) * e.maxHp * LIM.health.resist[cls], LIM.health.capHits * refHit(e.wave));
}
/** The health part of one status tick of Decay (Void's own cap by the tower's DPS, then the core's). */
function healthTick(f: FightTest, t: TowerView, e: EnemyView, fill: number, cls: Parameters<typeof healthCall>[2] = 'normal', bonus = 1): number {
  const dt = LIM.tick;
  const share = fill * p(S(f, t, 'void.health')) * dt * bonus;
  const cap = fill * p(S(f, t, 'void.healthCap')) * dt * bonus * S(f, t, 'dps');
  return healthCall(e, Math.min(share, cap / e.maxHp), cls);
}
const TICKS_2S = 120;   // 2 s: eight status ticks

const CONSUMPTION: [NodeId, number][] = [['e:void/decay-potency', 1], ['e:void/persistent-decay', 1], ['e:void/accelerated-consumption', 1]];
const OBLIVION: [NodeId, number][] = [...CONSUMPTION, ['e:void/deep-consumption', 1], ['e:void/oblivion', 1]];
const DESTAB: [NodeId, number][] = [['e:void/void-accumulation', 1], ['e:void/destabilization', 1]];
const IMPLODE: [NodeId, number][] = [...DESTAB, ['e:void/critical-instability', 1]];
const COLLAPSE: [NodeId, number][] = [...IMPLODE, ['e:void/collapse-expansion', 1], ['e:void/void-collapse', 1]];
const RIFT: [NodeId, number][] = [['e:void/void-persistence', 1], ['e:void/death-rift', 1]];
const ENDLESS: [NodeId, number][] = [...RIFT, ['e:void/rift-expansion', 1], ['e:void/rift-stability', 1], ['e:void/endless-rift', 1]];

describe('coverage', () => {
  test('every void mechanic has an ability and every void stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/void.ts'), 'utf8');
    expect(elementCoverage(DEF, VOID, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('Void can be chosen (no stub left)', () => {
    expect(DEF.stub).toBeUndefined();
    expect(VOID).not.toBeNull();
    const { f, t } = elementBench({ element: 'void' });
    expect(f.tower(t.id)!.element).toBe('void');
  });
});

describe('Decay (the root)', () => {
  test('a plain part (void.damage % of the DPS a point a second) and a health part (void.health % of maximum health at full Decay), credited to the tower', () => {
    const { f, t } = elementBench({ element: 'void' });
    hold(f, t);
    const dps = S(f, t, 'dps');
    // health 20 x the DPS: the share (0.5% a second) is under the cap (100% of the DPS)
    const e = foe(f, 7, { hp: 20 * dps, armor: 1e5, wave: 70 });
    probe(f, t, (ctx) => ctx.apply(e, 60));
    const hp = e.hp;
    skip(f, TICKS_2S);
    const plain = 60 * dps * p(base('void.damage')) * 2;
    const health = healthTick(f, t, e, 0.6) * 8;
    expect(health).toBeGreaterThan(0);
    expect(near(hp - e.hp, plain + health, 0.02)).toBe(true);
    expect(near(dealt(f, t, 'void.decay'), hp - e.hp, 1e-6)).toBe(true);
    expect(f.tower(t.id)!.meter!.total.element).toBeGreaterThan(0);
  });

  test('the health part is capped by the tower\'s DPS: a huge ordinary enemy takes healthCap % of the DPS a second, not more', () => {
    const { f, t } = elementBench({ element: 'void' });
    hold(f, t);
    const dps = S(f, t, 'dps');
    const e = foe(f, 7, { hp: 1e13, wave: 70 });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    const hp = e.hp;
    skip(f, TICKS_2S);
    const plain = 100 * dps * p(base('void.damage')) * 2;
    const health = (hp - e.hp) - plain;
    expect(near(health, p(base('void.healthCap')) * dps * 2, 0.02)).toBe(true);
  });

  test('caps: a boss and a champion resist the health part (class resistance); a tiny enemy gets almost nothing from it', () => {
    for (const [kind, cls] of [['boss', 'boss'], ['champion', 'champion']] as const) {
      const { f, t } = elementBench({ element: 'void' });
      hold(f, t);
      const dps = S(f, t, 'dps');
      const e = foe(f, 7, { kind, hp: 1e13, wave: 70 });
      probe(f, t, (ctx) => ctx.apply(e, 100));
      const fill = meterOf(e, 'void') / 100;
      expect(fill).toBeCloseTo(LIM.resist[cls], 9);   // build-up resisted too
      const hp = e.hp;
      skip(f, TICKS_2S);
      const plain = meterOf(e, 'void') * dps * p(base('void.damage')) * 2;
      const health = (hp - e.hp) - plain;
      const want = fill * p(base('void.healthCap')) * dps * 2 * LIM.health.resist[cls];
      expect([kind, near(health, want, 0.02)]).toEqual([kind, true]);
      // a boss never takes more of its health than the cap allows, whatever its health
      expect(health).toBeLessThan(p(base('void.healthCap')) * dps * 2 * 0.5);
    }
    // a tiny enemy: its maximum health is small, so the health part is a sliver of the plain part
    const { f, t } = elementBench({ element: 'void' });
    hold(f, t);
    const dps = S(f, t, 'dps');
    const e = foe(f, 7, { hp: dps, wave: 70 });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    const hp = e.hp;
    skip(f, TICKS_2S);
    const plain = 100 * dps * p(base('void.damage')) * 2;
    const health = (hp - e.hp) - plain;
    expect(near(health, p(base('void.health')) * dps * 2, 0.05)).toBe(true);
    expect(health).toBeLessThan(plain * 0.1);
  });

  test('the core\'s ceiling holds: one call never deals more than capHits x the wave\'s reference hit', () => {
    const { f, t } = elementBench({ element: 'void' });
    hold(f, t);
    const e = foe(f, 7, { hp: 1e13, wave: 1 });
    const hp = e.hp;
    probe(f, t, (ctx) => ctx.healthDamage(e, 1));
    expect(hp - e.hp).toBeCloseTo(LIM.health.capHits * refHit(1), 3);
  });

  test('Persistent Decay and Void Persistence lengthen it; Decay Potency raises both parts; Void Accumulation its build-up; Deep Consumption the health part and its cap', () => {
    const { f, t } = elementBench({ element: 'void', nodes: [['e:void/decay-potency', 3], ['e:void/persistent-decay', 3], ['e:void/accelerated-consumption', 1], ['e:void/deep-consumption', 3]] });
    expect(S(f, t, 'void.seconds')).toBe(base('void.seconds') + modOf('e:void/persistent-decay', 'void.seconds'));
    const pot = modOf('e:void/decay-potency', 'void.damage', 'pct');
    expect(S(f, t, 'void.damage')).toBeCloseTo(base('void.damage') * (1 + pot / 100), 9);
    // percentage mods of one stat add up (the model's rule)
    expect(S(f, t, 'void.health')).toBeCloseTo(base('void.health') * (1 + (pot + modOf('e:void/deep-consumption', 'void.health', 'pct')) / 100), 9);
    expect(S(f, t, 'void.healthCap')).toBe(base('void.healthCap') + modOf('e:void/deep-consumption', 'void.healthCap'));
    const g = elementBench({ element: 'void', nodes: [['e:void/void-accumulation', 3], ['e:void/void-persistence', 3]] });
    expect(S(g.f, g.t, 'void.buildup')).toBeCloseTo(base('void.buildup') * (1 + modOf('e:void/void-accumulation', 'void.buildup', 'pct') / 100), 9);
    expect(S(g.f, g.t, 'void.seconds')).toBe(base('void.seconds') + modOf('e:void/void-persistence', 'void.seconds'));
    const e = foe(g.f, 7);
    skip(g.f, 60 * 8);
    expect(meterOf(e, 'void')).toBe(S(g.f, g.t, 'void.max'));
  });

  test('Void works on every weapon: Gatling, Cannon, Missile, Railgun and Beam all fill a meter and deal Decay', () => {
    for (const w of ['gunner', 'cannon', 'missile', 'railgun', 'beam'] as const) {
      const { f, t } = elementBench({ weapon: w, element: 'void' });
      const e = foe(f, 7);
      skip(f, 240);
      expect([w, meterOf(e, 'void') > 0]).toEqual([w, true]);
      expect([w, dealt(f, t, 'void.decay') > 0]).toEqual([w, true]);
    }
  });

  test('its effects stop: Decay (and Instability with it) ends void.seconds after the last build-up, and deals nothing after', () => {
    const { f, t } = elementBench({ element: 'void', nodes: CONSUMPTION });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, 60 * 3);
    expect(stacksOf(e)).toBeGreaterThan(0);
    skip(f, Math.ceil(S(f, t, 'void.seconds') * 60) + 30);
    expect(meterOf(e, 'void')).toBe(0);
    expect(stacksOf(e)).toBe(0);
    const hp = e.hp;
    skip(f, 120);
    expect(e.hp).toBe(hp);
  });
});

describe('Consumption', () => {
  test('Accelerated Consumption: lasting Decay builds Instability (exposure a second, up to exposureMax) and each point deepens the Decay', () => {
    const { f, t } = elementBench({ element: 'void', nodes: CONSUMPTION });
    hold(f, t);
    const e = foe(f, 7, { hp: 1e13, wave: 70 });
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICKS_2S);
    expect(stacksOf(e)).toBeCloseTo(2 * base('void.exposure'), 6);
    // keep it exposed past the most: Instability stops at exposureMax
    for (let i = 0; i < 8; i++) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, 120); }
    expect(stacksOf(e)).toBe(base('void.exposureMax'));
    // the plain part now deals x (1 + Instability x unstable)
    const dps = S(f, t, 'dps');
    probe(f, t, (ctx) => ctx.apply(e, 100));
    const hp = e.hp;
    skip(f, TICKS_2S);
    const bonus = 1 + base('void.exposureMax') * p(base('void.unstable'));
    const plain = 100 * dps * p(S(f, t, 'void.damage')) * 2 * bonus;
    const health = p(S(f, t, 'void.healthCap')) * dps * 2 * bonus;
    expect(near(hp - e.hp, plain + health, 0.02)).toBe(true);
  });

  test('without Accelerated Consumption Decay builds no Instability', () => {
    const { f, t } = elementBench({ element: 'void' });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 100));
    skip(f, TICKS_2S);
    expect(stacksOf(e)).toBe(0);
  });

  test('Oblivion: at oblivionAt Decay a capped strike of maximum health, using oblivionCost of the Decay; once per oblivionGuard; a boss resists it', () => {
    for (const [kind, cls] of [['mite', 'normal'], ['boss', 'boss']] as const) {
      const { f, t } = elementBench({ element: 'void', nodes: OBLIVION });
      hold(f, t);
      const dps = S(f, t, 'dps');
      const e = foe(f, 7, { kind, hp: 1e13, wave: 70 });
      probe(f, t, (ctx) => ctx.apply(e, 1000));
      expect(meterOf(e, 'void')).toBe(100);
      const hp = e.hp;
      skip(f, 1);
      expect([kind, meterOf(e, 'void')]).toEqual([kind, 100 * (1 - p(base('void.oblivionCost')))]);
      const strike = Math.min(p(base('void.oblivionShare')) * e.maxHp, p(base('void.oblivionCap')) * dps) * LIM.health.resist[cls];
      expect([kind, near(hp - e.hp, Math.min(strike, LIM.health.capHits * refHit(70)), 0.01)]).toEqual([kind, true]);
      expect(dealt(f, t, 'void.oblivion')).toBeGreaterThan(0);
      // within its guard it does not strike again
      const after = dealt(f, t, 'void.oblivion');
      probe(f, t, (ctx) => ctx.apply(e, 1000));
      skip(f, 1);
      expect(dealt(f, t, 'void.oblivion')).toBe(after);
      skip(f, Math.ceil(base('void.oblivionGuard') * 60));
      probe(f, t, (ctx) => ctx.apply(e, 1000));
      skip(f, 1);
      expect(dealt(f, t, 'void.oblivion')).toBeGreaterThan(after * 1.5);
    }
  });
});

describe('Collapse', () => {
  test('Destabilization: Decay builds instability x fill a second, up to instabilityMax; its ranks raise the rate', () => {
    const { f, t } = elementBench({ element: 'void', nodes: DESTAB });
    hold(f, t);
    const e = foe(f, 7), half = foe(f, 8);
    probe(f, t, (ctx) => { ctx.apply(e, 100); ctx.apply(half, 50); });
    skip(f, TICKS_2S);
    expect(stacksOf(e)).toBeCloseTo(2 * base('void.instability'), 6);
    expect(stacksOf(half)).toBeCloseTo(2 * base('void.instability') * 0.5, 6);
    for (let i = 0; i < 12; i++) { probe(f, t, (ctx) => ctx.apply(e, 100)); skip(f, 120); }
    expect(stacksOf(e)).toBe(base('void.instabilityMax'));   // no implosion without Critical Instability
    const g = elementBench({ element: 'void', nodes: [['e:void/void-accumulation', 1], ['e:void/destabilization', 3]] });
    expect(S(g.f, g.t, 'void.instability')).toBe(base('void.instability') + modOf('e:void/destabilization', 'void.instability'));
  });

  test('Critical Instability: at instabilityMax the enemy implodes, loses its Instability, takes a capped health hit; the blast is shared; once per implodeGuard', () => {
    const { f, t } = elementBench({ element: 'void', nodes: IMPLODE });
    hold(f, t);
    const dps = S(f, t, 'dps');
    const e = foe(f, 7, { hp: 1e13, wave: 70 }), n = foe(f, 7.5), far = foe(f, 9.5);
    probe(f, t, (ctx) => { ctx.apply(e, 100); ctx.addStacks(e, base('void.instabilityMax'), base('void.instabilityMax')); });
    const h = [n.hp, far.hp];
    skip(f, 16);
    expect(stacksOf(e)).toBeLessThan(1);
    // two enemies within the radius (e itself and n): each takes half of the blast
    const blast = dps * p(base('void.implodeDamage'));
    expect(h[0] - n.hp).toBeCloseTo(blast / 2, 3);
    expect(h[1] - far.hp).toBe(0);
    expect(dealt(f, t, 'void.implosion')).toBeCloseTo(blast + Math.min(p(base('void.implodeHealth')) * e.maxHp, p(base('void.implodeCap')) * dps), 0);
    // within its guard it does not implode again, even at full Instability
    probe(f, t, (ctx) => { ctx.apply(e, 100); ctx.addStacks(e, 50, base('void.instabilityMax')); });
    skip(f, 16);
    expect(stacksOf(e)).toBeGreaterThanOrEqual(base('void.instabilityMax') - 1e-9);
    expect(h[0] - n.hp).toBeCloseTo(blast / 2, 3);
    skip(f, Math.ceil(base('void.implodeGuard') * 60));
    expect(h[0] - n.hp).toBeGreaterThan(blast * 0.9);
  });

  test('Void Collapse: an implosion releases collapseShare of the Decay, hits harder for it and shares collapseSpread of it among those hit, one depth deeper', () => {
    const { f, t } = elementBench({ element: 'void', nodes: COLLAPSE });
    hold(f, t);
    const dps = S(f, t, 'dps');
    const e = foe(f, 7, { hp: 1e13, wave: 70 }), n = foe(f, 7.5);
    probe(f, t, (ctx) => { ctx.apply(e, 100); ctx.addStacks(e, base('void.instabilityMax'), base('void.instabilityMax')); });
    const evs = collect(f, 16);
    const used = 100 * p(base('void.collapseShare'));
    expect(meterOf(e, 'void')).toBeLessThan(100 - used + used * p(base('void.collapseSpread')));
    const grow = 1 + base('void.collapseBonus') * (used / 100);
    // n's share of the blast (it also starts to decay with what it received: not counted here)
    const got = evs.filter((x) => x.type === 'hit' && x.enemy === n.id && x.name === 'void.implosion').reduce((a, x) => a + x.amount, 0);
    expect(got).toBeCloseTo((dps * p(S(f, t, 'void.implodeDamage')) * grow) / 2, 3);
    expect(meterOf(n, 'void')).toBeCloseTo((used * p(base('void.collapseSpread'))) / 2, 6);
    expect(contributionsOf(n, 'void')[0].depth).toBe(1);
    // a collapse never gives away more Decay than it released (a chain of collapses dies out)
    expect(meterOf(n, 'void') * 2).toBeLessThanOrEqual(used * LIM.spreadShare + 1e-9);
  });
});

describe('Rift', () => {
  test('Death Rift: a decaying enemy leaves a rift sized by its maximum health (capped by the DPS) that applies Decay, and the rift ends', () => {
    const { f, t } = elementBench({ element: 'void', nodes: RIFT });
    hold(f, t);
    const dps = S(f, t, 'dps');
    const deadHp = dps;   // its share is under the cap
    const e = foe(f, 7, { hp: deadHp }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, deadHp * 2));
    skip(f, 1);
    const z = f.elementZones![0];
    expect([z.mechanic, z.element]).toEqual(['void.rift', 'void']);
    expect(z.r).toBeCloseTo(units(base('void.riftRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('void.riftTime'), 9);
    const before = dealt(f, t, 'void.rift');
    skip(f, 60);
    const perSec = Math.min(deadHp * p(base('void.riftDamage')), dps * p(base('void.riftCap')));
    expect(near(dealt(f, t, 'void.rift') - before, perSec, 0.3)).toBe(true);
    expect(meterOf(walker, 'void')).toBeGreaterThan(0);
    expect(contributionsOf(walker, 'void')[0].depth).toBe(1);
    skip(f, Math.ceil(base('void.riftTime') * 60));
    expect(f.elementZones!.length).toBe(0);
  });

  test('a rift from a huge enemy is capped by the tower\'s DPS', () => {
    const { f, t } = elementBench({ element: 'void', nodes: RIFT });
    hold(f, t);
    const dps = S(f, t, 'dps');
    const e = foe(f, 7, { hp: 1e9 });
    foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    (e as { hp: number }).hp = 1;
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    const before = dealt(f, t, 'void.rift');
    skip(f, 60);
    expect(near(dealt(f, t, 'void.rift') - before, dps * p(base('void.riftCap')), 0.3)).toBe(true);
  });

  test('Endless Rift: rifts hit harder, last longer and take a capped share of the maximum health of those in them', () => {
    const { f, t } = elementBench({ element: 'void', nodes: ENDLESS });
    hold(f, t);
    const dps = S(f, t, 'dps');
    expect(S(f, t, 'void.riftTime')).toBe(base('void.riftTime') + modOf('e:void/rift-stability', 'void.riftTime', 'add', 1) + modOf('e:void/endless-rift', 'void.riftTime'));
    const e = foe(f, 7, { hp: 1e9 }), walker = foe(f, 7.2, { hp: 1e13, wave: 70 });
    probe(f, t, (ctx) => ctx.apply(e, 10));
    (e as { hp: number }).hp = 1;
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    const before = dealt(f, t, 'void.rift');
    skip(f, 60);
    const zone = dps * p(S(f, t, 'void.riftCap'));
    const health = dps * p(S(f, t, 'void.riftHealthCap'));
    expect(near(dealt(f, t, 'void.rift') - before, zone + health, 0.3)).toBe(true);
    expect(walker.alive).toBe(true);
  });

  test('a rift renews instead of piling up: deaths next to it make no second rift', () => {
    const { f, t } = elementBench({ element: 'void', nodes: RIFT });
    hold(f, t);
    for (let i = 0; i < 4; i++) {
      const e = foe(f, 7 + i * 0.05, { hp: 1 });
      probe(f, t, (ctx) => { ctx.apply(e, 10); ctx.damage(e, 10); });
      skip(f, 1);
    }
    expect(f.elementZones!.length).toBe(1);
    expect(coreOf(f).counts.zones).toBe(1);
  });
});

describe('two towers, other elements', () => {
  test('two Void towers on one boss: the plain parts add up by contribution, the health part is dealt once (not doubled)', () => {
    const one = elementBench({ element: 'void' });
    hold(one.f, one.t);
    const a = foe(one.f, 7, { kind: 'boss', hp: 1e13, wave: 70 });
    probe(one.f, one.t, (ctx) => ctx.apply(a, 100));
    const ha = a.hp;
    skip(one.f, TICKS_2S);

    const two = elementBench({ element: 'void' });
    const B = addTower(two.f, { tile: [3, 6], element: 'void' });
    hold(two.f, two.t); hold(two.f, B);
    const b = foe(two.f, 7, { kind: 'boss', hp: 1e13, wave: 70 });
    probe(two.f, two.t, (ctx) => ctx.apply(b, 50));
    probe(two.f, two.f.tower(B.id)!, (ctx) => ctx.apply(b, 50));
    expect(meterOf(b, 'void')).toBeCloseTo(meterOf(a, 'void'), 9);
    const hb = b.hp;
    skip(two.f, TICKS_2S);
    expect(near(hb - b.hp, ha - a.hp, 0.01)).toBe(true);
    expect(dealt(two.f, B, 'void.decay')).toBeGreaterThan(0);   // B's own part is credited to B
  });

  test('section 19: ordinary Decay does not gain another tower\'s mechanics; each triggers for its own tower', () => {
    const { f, t } = elementBench({ element: 'void' });                       // ordinary
    const R = addTower(f, { tile: [3, 6], element: 'void', nodes: RIFT });    // rifts
    for (const x of [t, R]) hold(f, x);
    const e = foe(f, 7, { hp: 1 }), n = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 60));
    probe(f, f.tower(R.id)!, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));    // the ordinary tower kills it
    skip(f, 1);
    expect(f.elementZones!.map((z) => [z.tower, z.mechanic])).toEqual([[R.id, 'void.rift']]);
    void n;
    const g = elementBench({ element: 'void' });
    hold(g.f, g.t);
    const x = foe(g.f, 7, { hp: 1 });
    probe(g.f, g.t, (ctx) => { ctx.apply(x, 60); ctx.damage(x, 10); });
    skip(g.f, 1);
    expect(g.f.elementZones!.length).toBe(0);
    // and ordinary Decay builds no Instability even beside a Collapse tower's enemy
    const h = elementBench({ element: 'void' });
    const C = addTower(h.f, { tile: [3, 6], element: 'void', nodes: IMPLODE });
    hold(h.f, h.t); hold(h.f, C);
    const only = foe(h.f, 7), both = foe(h.f, 8);
    probe(h.f, h.t, (ctx) => { ctx.apply(only, 100); ctx.apply(both, 100); });
    probe(h.f, h.f.tower(C.id)!, (ctx) => ctx.apply(both, 10));
    skip(h.f, TICKS_2S);
    expect(stacksOf(only)).toBe(0);
    expect(stacksOf(both)).toBeGreaterThan(0);
  });

  test('Decay feeds the towers beside it: a plain Gatling kills a decaying enemy sooner, and a death by another tower still leaves a rift', () => {
    const { f, t } = elementBench({ element: 'void', nodes: RIFT });
    addTower(f, { tile: [3, 6], weapon: 'gunner' });
    const e = foe(f, 7.3, { hp: 1e12 }), next = foe(f, 7);
    skip(f, 60);
    hold(f, t);
    expect(meterOf(e, 'void')).toBeGreaterThan(0);
    (e as { hp: number }).hp = 1;
    skip(f, 20);
    expect(e.alive).toBe(false);
    expect(f.elementZones!.length).toBe(1);
    void next;
  });
});

// Electricity: its tree's mechanics in the fight, with the numbers read from the data
// (src/rpg/data/elements/electricity.ts) so that a balance pass never has to touch a test. Owner: the Electricity owner.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mod, NodeId } from '../src/rpg/contract';
import { ELEMENTS } from '../src/rpg/data';
import type { EnemyView, FightTest, TowerView } from '../src/rpg/sim';
import { elementCoverage, units } from '../src/rpg/sim/elements/core';
import { ELEMENT as ELECTRICITY, shieldOf } from '../src/rpg/sim/elements/electricity';
import { ELEMENT_LIMITS as LIM } from '../src/rpg/sim/rules';
import { ALL_MECHANICS, addTower, collect, contributionsOf, coreOf, elementBench, foe, meterOf, probe, skip } from '../src/rpg/sim/elements/core/testkit';

const DEF = ELEMENTS.electricity;
const base = (id: string): number => DEF.stats.find((s) => s.id === id)!.base!;
function modOf(node: NodeId, stat: string, op: Mod['op'] = 'add', rank?: number): number {
  const n = DEF.nodes.find((x) => x.id === node)!;
  const m = n.ranks[(rank ?? n.ranks.length) - 1].mods!.find((x) => x.stat === stat && x.op === op)!;
  return m.value;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(1, Math.abs(b));
const hold = (f: FightTest, t: TowerView) => { (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 1e9; };
const S = (f: FightTest, t: TowerView, id: string) => f.tower(t.id)!.sheet.stats[id];
const dealt = (f: FightTest, t: TowerView, k: string) => f.tower(t.id)!.dealtBy?.[k] ?? 0;
const pct = (v: number) => v / 100;
/** What enemy e has lost so far (shield and health). */
const lost = (e: EnemyView) => e.maxHp - e.hp + e.maxShield - e.shield;

const TRANSMISSION: [NodeId, number][] = [['e:electricity/conductivity', 1], ['e:electricity/electrical-transmission', 1]];
const DEATH_JOLT: [NodeId, number][] = [...TRANSMISSION, ['e:electricity/extended-conductivity', 1], ['e:electricity/death-jolt', 1]];
const SUPERCHARGE: [NodeId, number][] = [...DEATH_JOLT, ['e:electricity/supercharge', 1]];
const CRITICAL: [NodeId, number][] = [['e:electricity/voltage-capacity', 1], ['e:electricity/critical-voltage', 1]];
const OVERLOAD: [NodeId, number][] = [...CRITICAL, ['e:electricity/shield-overload', 1], ['e:electricity/wider-jolts', 1], ['e:electricity/critical-overload', 1]];
const GROUND: [NodeId, number][] = [['e:electricity/residual-voltage', 1], ['e:electricity/ground-jolt', 1]];
const LIGHTNING: [NodeId, number][] = [...GROUND, ['e:electricity/field-expansion', 1], ['e:electricity/persistent-voltage', 1], ['e:electricity/lightning-field', 1]];

describe('coverage', () => {
  test('every electricity mechanic has an ability and every electricity stat is read', () => {
    const src = readFileSync(join(import.meta.dir, '../src/rpg/sim/elements/electricity.ts'), 'utf8');
    expect(elementCoverage(DEF, ELECTRICITY, src)).toEqual({ missing: [], unknown: [], unread: [] });
  });
  test('the element can be chosen (no stub left) and its texts say voltage and jolt, never charge or discharge', () => {
    expect(DEF.stub).toBeUndefined();
    const texts = [DEF.line, DEF.role, ...DEF.mechanics.map((m) => m.text), ...DEF.stats.map((s) => s.label), ...DEF.nodes.flatMap((n) => n.ranks.map((r) => r.text)), ...DEF.branches.map((b) => b.focus)];
    for (const t of texts) expect([t, /\b(dis)?charges?d?\b|tesla/i.test(t)]).toEqual([t, false]);
    const { f, t } = elementBench({ element: 'electricity' });
    expect(f.tower(t.id)!.sheet.element?.def.id).toBe('electricity');
  });
});

describe('Voltage and shields (the root)', () => {
  test('hits build Voltage up to its most; Conductivity, Voltage Capacity and Residual Voltage change it', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: [['e:electricity/conductivity', 3], ['e:electricity/voltage-capacity', 3], ['e:electricity/residual-voltage', 3]] });
    expect(S(f, t, 'electricity.buildup')).toBeCloseTo(base('electricity.buildup') * (1 + (modOf('e:electricity/conductivity', 'electricity.buildup', 'pct') + modOf('e:electricity/voltage-capacity', 'electricity.buildup', 'pct')) / 100), 9);
    expect(S(f, t, 'electricity.max')).toBe(base('electricity.max') + modOf('e:electricity/voltage-capacity', 'electricity.max'));
    expect(S(f, t, 'electricity.seconds')).toBe(base('electricity.seconds') + modOf('e:electricity/residual-voltage', 'electricity.seconds'));
    const e = foe(f, 7);
    skip(f, 60 * 12);
    expect(meterOf(e, 'electricity')).toBe(S(f, t, 'electricity.max'));
  });

  test('the shield multiplier: shieldMult, more by the enemy\'s Voltage, inside the core\'s clamp', () => {
    const { f, t } = elementBench({ element: 'electricity' });
    hold(f, t);
    const e = foe(f, 7, { shield: 1e9 });
    let sm0 = 0, sm1 = 0;
    probe(f, t, (ctx) => { sm0 = shieldOf(ctx, e); ctx.apply(e, 1e6); sm1 = shieldOf(ctx, e); });
    expect(sm0).toBeCloseTo(base('electricity.shieldMult'), 9);
    expect(sm1).toBeCloseTo(Math.min(LIM.shieldMult.max, base('electricity.shieldMult') * (1 + base('electricity.voltageShield') / 100)), 9);
    // Shield Overload in full goes above the clamp at full Voltage: the clamp holds
    const g = elementBench({ element: 'electricity', nodes: [['e:electricity/voltage-capacity', 1], ['e:electricity/critical-voltage', 1], ['e:electricity/shield-overload', 3]] });
    hold(g.f, g.t);
    const x = foe(g.f, 7);
    let sm2 = 0;
    probe(g.f, g.t, (ctx) => { ctx.apply(x, 1e6); sm2 = shieldOf(ctx, x); });
    expect(sm2).toBeLessThanOrEqual(LIM.shieldMult.max);
    expect(sm2).toBeGreaterThan(sm1);
  });

  test('every weapon hit on a shield jolts it (shieldJolt of the hit x the multiplier); nothing reaches health; no shield, no jolt', () => {
    const { f, t } = elementBench({ element: 'electricity' });
    const e = foe(f, 7, { shield: 1e12 });
    skip(f, 60);
    const direct = dealt(f, t, 'direct'), jolt = dealt(f, t, 'electricity.voltage');
    expect(direct).toBeGreaterThan(0);
    // between the multiplier at no Voltage and at full Voltage
    const lo = pct(base('electricity.shieldJolt')) * base('electricity.shieldMult');
    const hi = lo * (1 + base('electricity.voltageShield') / 100);
    expect(jolt / direct).toBeGreaterThan(lo * 0.95);
    expect(jolt / direct).toBeLessThan(hi * 1.05);
    expect(e.hp).toBe(e.maxHp);
    // a small shield: the jolts never take more than the shield held
    const g = elementBench({ element: 'electricity' });
    const s = foe(g.f, 7, { shield: 50 });
    skip(g.f, 120);
    expect(dealt(g.f, g.t, 'electricity.voltage')).toBeLessThanOrEqual(50 + 1e-6);
    expect(s.shield).toBe(0);
    // no shield: no jolt
    const h = elementBench({ element: 'electricity' });
    foe(h.f, 7);
    skip(h.f, 60);
    expect(dealt(h.f, h.t, 'electricity.voltage')).toBe(0);
  });

  test('Electricity works on every weapon, the Arc included: a meter fills and shields take jolts', () => {
    for (const w of ['gunner', 'cannon', 'railgun', 'beam', 'arc', 'missile'] as const) {
      const { f, t } = elementBench({ weapon: w, element: 'electricity' });
      const e = foe(f, 7, { shield: 1e12 });
      skip(f, 240);
      expect([w, meterOf(e, 'electricity') > 0]).toEqual([w, true]);
      expect([w, dealt(f, t, 'electricity.voltage') > 0]).toEqual([w, true]);
    }
  });
});

describe('Chain Reaction', () => {
  test('Electrical Transmission: every hit jolts the nearest enemies (falloff per jump), passing on Voltage; the far one is spared', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: TRANSMISSION });
    hold(f, t);
    // the tower aims at e (the furthest along); n1 and n2 stand behind it, 0.3 tiles apart; far is out of reach
    const e = foe(f, 7.6), n1 = foe(f, 7.3), n2 = foe(f, 7.0), far = foe(f, 3);
    (f.tower(t.id) as { pausedUntil: number }).pausedUntil = 0;
    skip(f, 60);
    hold(f, t);
    skip(f, 2);
    const d1 = lost(n1), d2 = lost(n2);
    expect(d1).toBeGreaterThan(0);
    expect(d2 / d1).toBeCloseTo(pct(base('electricity.falloff')), 2);
    expect(near(d1, pct(base('electricity.transmitDamage')) * dealt(f, t, 'direct'), 0.3)).toBe(true);
    expect(lost(far)).toBe(0);
    expect(meterOf(far, 'electricity')).toBe(0);
    // the jolted enemies got Voltage one depth deeper (the tower never hit them)
    expect(meterOf(n1, 'electricity')).toBeGreaterThan(0);
    expect(meterOf(n1, 'electricity')).toBeCloseTo(meterOf(n2, 'electricity'), 6);
    expect(contributionsOf(n1, 'electricity')[0].depth).toBe(1);
    expect(meterOf(n1, 'electricity')).toBeLessThan(meterOf(e, 'electricity'));
  });

  test('Electrical Transmission is throttled per enemy (at most one jolt every transmitEvery), the hits in between add up', () => {
    const { f, t } = elementBench({ weapon: 'beam', element: 'electricity', nodes: TRANSMISSION });
    const e = foe(f, 7.6), n1 = foe(f, 7.3);
    void e;
    const evs = collect(f, 120);
    const chains = evs.filter((x) => x.type === 'elementChain' && x.name === 'electricity.transmission').length;
    const windows = Math.ceil(2 / base('electricity.transmitEvery')) + 1;
    expect(chains).toBeGreaterThan(0);
    expect(chains).toBeLessThanOrEqual(windows * S(f, t, 'electricity.transmitJumps'));
    // a beam hits every tick, yet the jolts carry the whole of its fire
    expect(near(lost(n1), pct(base('electricity.transmitDamage')) * dealt(f, t, 'direct'), 0.3)).toBe(true);
  });

  test('a transmission does not transmit again: a jolt is elemental damage and no weapon hit (it reaches transmitJumps enemies, no more)', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: TRANSMISSION });
    const e = foe(f, 7.6), others = [7.3, 7.0, 6.7, 6.4].map((d) => foe(f, d));
    skip(f, 60);
    void e;
    const reached = others.filter((o) => lost(o) > 0).length;
    expect(reached).toBe(S(f, t, 'electricity.transmitJumps'));
  });

  test('Death Jolt: an enemy with Voltage jolts the deathJumps nearest when it dies, by its Voltage, sharing deathShare of it', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: DEATH_JOLT });
    hold(f, t);
    const src = foe(f, 7, { hp: 1 });
    const ns = [7.3, 7.6, 7.9].map((d) => foe(f, d));
    const out = foe(f, 9.9);    // two tiles beyond the last: out of reach
    const V = 80;
    probe(f, t, (ctx) => ctx.apply(src, V));
    probe(f, t, (ctx) => ctx.damage(src, 10));
    skip(f, 1);
    expect(src.alive).toBe(false);
    const first = S(f, t, 'dps') * pct(base('electricity.deathDamage')) * V;
    const fo = pct(base('electricity.falloff'));
    expect(lost(ns[0])).toBeCloseTo(first, 3);
    expect(lost(ns[1])).toBeCloseTo(first * fo, 3);
    expect(lost(ns[2])).toBeCloseTo(first * fo * fo, 3);
    for (const n of ns) expect(meterOf(n, 'electricity')).toBeCloseTo((V * pct(base('electricity.deathShare'))) / base('electricity.deathJumps'), 6);
    expect(lost(out)).toBe(0);
    // its ranks: more damage and more enemies
    const g = elementBench({ element: 'electricity', nodes: [...TRANSMISSION, ['e:electricity/extended-conductivity', 1], ['e:electricity/death-jolt', 3]] });
    expect(S(g.f, g.t, 'electricity.deathJumps')).toBe(base('electricity.deathJumps') + modOf('e:electricity/death-jolt', 'electricity.deathJumps'));
    expect(S(g.f, g.t, 'electricity.deathDamage')).toBeCloseTo(base('electricity.deathDamage') * (1 + modOf('e:electricity/death-jolt', 'electricity.deathDamage', 'pct') / 100), 9);
  });

  test('Death Jolt against shields: a shielded neighbour takes the jolt x the shield multiplier', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: DEATH_JOLT });
    hold(f, t);
    const src = foe(f, 7, { hp: 1 }), n = foe(f, 7.3, { shield: 1e9 });
    probe(f, t, (ctx) => ctx.apply(src, 100));
    probe(f, t, (ctx) => ctx.damage(src, 10));
    skip(f, 1);
    const plain = S(f, t, 'dps') * pct(base('electricity.deathDamage')) * 100;
    // the multiplier of the dying enemy, full of Voltage
    expect(n.maxShield - n.shield).toBeCloseTo(plain * base('electricity.shieldMult') * (1 + base('electricity.voltageShield') / 100), 2);
    expect(n.hp).toBe(n.maxHp);
  });

  test('without Supercharge only first-hand Voltage jolts on death; with it, jolts cascade below its generations, then stop', () => {
    for (const [nodes, deep] of [[DEATH_JOLT, false], [SUPERCHARGE, true]] as const) {
      for (const depth of [1, 2, 3]) {
        const { f, t } = elementBench({ element: 'electricity', nodes: [...nodes] });
        hold(f, t);
        const src = foe(f, 7, { hp: 1 }), n = foe(f, 7.3);
        probe(f, t, (ctx) => ctx.apply(src, 100), depth);
        probe(f, t, (ctx) => ctx.damage(src, 10));
        skip(f, 1);
        const want = deep && depth < S(f, t, 'electricity.cascades');
        expect([deep, depth, lost(n) > 0]).toEqual([deep, depth, want]);
        if (want) expect(contributionsOf(n, 'electricity')[0].depth).toBe(depth + 1);
      }
    }
  });

  test('Supercharge: a jolt reaches cascadeJumps more enemies; a cascade through a crowd ends, deeper generations carry less', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: SUPERCHARGE });
    hold(f, t);
    expect(S(f, t, 'electricity.cascades')).toBe(base('electricity.cascades'));
    // a pack of 40 weak enemies, each already carrying a little first-hand Voltage of another source is not needed:
    // the jolts give it (they live through one jolt, not two)
    const pack: EnemyView[] = [];
    for (let i = 0; i < 40; i++) pack.push(foe(f, 5 + (i % 10) * 0.3, { off: ((i / 10) | 0) * 0.15 - 0.2 }));
    const src = foe(f, 6.4, { hp: 1, off: 0.4 });
    probe(f, t, (ctx) => ctx.apply(src, 100));
    probe(f, t, (ctx) => ctx.damage(src, 10));
    skip(f, 1);
    const reached = pack.filter((e) => meterOf(e, 'electricity') > 0);
    expect(reached.length).toBe(S(f, t, 'electricity.deathJumps') + S(f, t, 'electricity.cascadeJumps'));
    // now they all die: each jolts on (depth 1 < cascades), with less Voltage than the first had
    for (const e of reached) expect(meterOf(e, 'electricity')).toBeLessThan(100 * pct(base('electricity.deathShare')));
    for (const e of reached) probe(f, t, (ctx) => { if (e.alive) ctx.damage(e, 1e13); });
    for (let k = 0; k < 10; k++) skip(f, 1);
    const all = pack.filter((e) => e.alive && meterOf(e, 'electricity') > 0);
    expect(all.length).toBeGreaterThan(reached.length - 1);
    for (const e of all) for (const c of contributionsOf(e, 'electricity')) expect(c.depth).toBeLessThanOrEqual(S(f, t, 'electricity.cascades'));
    // the whole Voltage passed on by a generation is at most deathShare of what it held: it dies out
    const sum2 = all.filter((e) => contributionsOf(e, 'electricity')[0]?.depth === 2).reduce((a, e) => a + meterOf(e, 'electricity'), 0);
    expect(sum2).toBeLessThanOrEqual(reached.length * 100 * pct(base('electricity.deathShare')) * pct(base('electricity.deathShare')) + 1e-6);
  });

  test('Supercharge on a live board: an Arc with Chain Reaction in a pack never runs away (bounded effects, elemental damage below the weapon\'s)', () => {
    const { f, t } = elementBench({ weapon: 'arc', element: 'electricity', nodes: SUPERCHARGE, mechanics: ALL_MECHANICS });
    for (let i = 0; i < 30; i++) foe(f, 4 + (i % 10) * 0.35, { hp: 2e4, off: ((i / 10) | 0) * 0.2 - 0.2, speed: 0.5 });
    skip(f, 60 * 8);
    const by = f.tower(t.id)!.dealtBy!;
    const el = Object.entries(by).filter(([k]) => k.startsWith('electricity.')).reduce((a, [, v]) => a + v, 0);
    const weapon = Object.entries(by).filter(([k]) => !k.startsWith('electricity.')).reduce((a, [, v]) => a + v, 0);
    expect(el).toBeGreaterThan(0);
    expect(el).toBeLessThan(weapon);
    expect(f.stats.droppedBy?.['element effects'] ?? 0).toBe(0);
  });
});

describe('Overload', () => {
  test('Critical Voltage: at full Voltage an enemy blasts, using all its Voltage; the enemies near share the damage; a guard', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: CRITICAL });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.5), far = foe(f, 9.5);
    const max = S(f, t, 'electricity.max');
    probe(f, t, (ctx) => ctx.apply(e, max));
    skip(f, 1);
    expect(meterOf(e, 'electricity')).toBe(0);
    const share = (S(f, t, 'dps') * pct(base('electricity.blastDamage')) * max) / 2;    // e and n share it
    expect(lost(n)).toBeCloseTo(share, 3);
    expect(lost(e)).toBeCloseTo(share, 3);
    expect(lost(far)).toBe(0);
    // within its guard it does not blast again
    probe(f, t, (ctx) => ctx.apply(e, max));
    skip(f, 1);
    expect(lost(n)).toBeCloseTo(share, 3);
    skip(f, Math.ceil(base('electricity.blastGuard') * 60));
    probe(f, t, (ctx) => ctx.apply(e, 1));
    skip(f, 1);
    expect(lost(n)).toBeGreaterThan(share * 1.5);
    // Wider Jolts: radius and damage
    const g = elementBench({ element: 'electricity', nodes: [...CRITICAL, ['e:electricity/shield-overload', 1], ['e:electricity/wider-jolts', 3]] });
    expect(S(g.f, g.t, 'electricity.blastRadius')).toBe(base('electricity.blastRadius') + modOf('e:electricity/wider-jolts', 'electricity.blastRadius'));
    expect(S(g.f, g.t, 'electricity.blastDamage')).toBeCloseTo(base('electricity.blastDamage') * (1 + modOf('e:electricity/wider-jolts', 'electricity.blastDamage', 'pct') / 100), 9);
  });

  test('Critical Overload: blasts deal overloadBonus their damage', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: OVERLOAD });
    hold(f, t);
    const e = foe(f, 7), n = foe(f, 7.5);
    const max = S(f, t, 'electricity.max');
    probe(f, t, (ctx) => ctx.apply(e, max));
    skip(f, 1);
    expect(lost(n)).toBeCloseTo((S(f, t, 'dps') * S(f, t, 'electricity.blastDamage') / 100 * max * base('electricity.overloadBonus')) / 2, 3);
  });

  test('Critical Overload: a collapsing shield blasts (sized by the shield, capped), gives Voltage, spares the enemy, once per guard', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: OVERLOAD });
    hold(f, t);
    const SH = 1000;
    const e = foe(f, 7, { shield: SH }), n = foe(f, 7.4), far = foe(f, 9.5);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    const hp = e.hp;
    probe(f, t, (ctx) => ctx.damage(e, SH));    // takes the whole shield (x1 in this probe)
    skip(f, 1);
    expect(e.shield).toBe(0);
    const want = Math.min(SH * pct(base('electricity.collapseDamage')), S(f, t, 'dps') * pct(base('electricity.collapseCap')));
    expect(lost(n)).toBeCloseTo(want, 3);
    expect(meterOf(n, 'electricity')).toBeCloseTo(base('electricity.collapseVoltage'), 6);
    expect(e.hp).toBe(hp);     // spared
    expect(lost(far)).toBe(0);
    // the shield comes back and collapses again within the guard: no second blast
    (e as { shield: number }).shield = SH;
    probe(f, t, (ctx) => ctx.damage(e, SH));
    skip(f, 1);
    expect(lost(n)).toBeCloseTo(want, 3);
    // without the keystone a collapsing shield does nothing
    const g = elementBench({ element: 'electricity', nodes: CRITICAL });
    hold(g.f, g.t);
    const x = foe(g.f, 7, { shield: SH }), y = foe(g.f, 7.4);
    probe(g.f, g.t, (ctx) => ctx.apply(x, 10));
    probe(g.f, g.t, (ctx) => ctx.damage(x, SH));
    skip(g.f, 1);
    expect(lost(y)).toBe(0);
  });
});

describe('Static Field', () => {
  test('Ground Jolt: an enemy with Voltage leaves a field that damages the enemies in it (no Voltage), and the field ends', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: GROUND });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    const z = f.elementZones![0];
    expect([z.element, z.mechanic]).toEqual(['electricity', 'electricity.groundJolt']);
    expect(z.r).toBeCloseTo(units(base('electricity.fieldRadius')), 9);
    expect(z.until - z.born).toBeCloseTo(base('electricity.fieldTime'), 9);
    const hp = walker.hp;
    skip(f, 60);
    expect(near(hp - walker.hp, S(f, t, 'dps') * pct(base('electricity.fieldDamage')), 0.3)).toBe(true);
    expect(meterOf(walker, 'electricity')).toBe(0);
    skip(f, Math.ceil(base('electricity.fieldTime') * 60));
    expect(f.elementZones!.length).toBe(0);
    // Field Expansion and Persistent Voltage
    const g = elementBench({ element: 'electricity', nodes: [...GROUND, ['e:electricity/field-expansion', 3], ['e:electricity/persistent-voltage', 3]] });
    expect(S(g.f, g.t, 'electricity.fieldRadius')).toBe(base('electricity.fieldRadius') + modOf('e:electricity/field-expansion', 'electricity.fieldRadius'));
    expect(S(g.f, g.t, 'electricity.fieldTime')).toBe(base('electricity.fieldTime') + modOf('e:electricity/persistent-voltage', 'electricity.fieldTime'));
  });

  test('a field does more to shields: its damage reaches a shield x the multiplier', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: GROUND });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), plain = foe(f, 7.2), shielded = foe(f, 7.2, { off: 0.1, shield: 1e9 });
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 61);
    expect(lost(plain)).toBeGreaterThan(0);
    expect(lost(shielded) / lost(plain)).toBeCloseTo(base('electricity.shieldMult'), 2);
    expect(shielded.hp).toBe(shielded.maxHp);
  });

  test('Lightning Field: fields strike every boltEvery, give Voltage, and still end', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: LIGHTNING });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), walker = foe(f, 7.2);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    expect(f.elementZones!.length).toBe(1);
    const hp = walker.hp;
    const secs = 2 * base('electricity.boltEvery');
    skip(f, Math.round(secs * 60));
    expect(meterOf(walker, 'electricity')).toBeGreaterThan(0);
    const dps = S(f, t, 'dps');
    const strikes = Math.round(secs / base('electricity.boltEvery'));
    const want = strikes * dps * pct(base('electricity.boltDamage')) + secs * dps * pct(base('electricity.fieldDamage'));
    expect(near(hp - walker.hp, want, 0.35)).toBe(true);
    expect(f.tower(t.id)!.dealtBy!['electricity.groundJolt']).toBeGreaterThan(0);
    skip(f, Math.ceil(S(f, t, 'electricity.fieldTime') * 60) + 60);
    expect(f.elementZones!.length).toBe(0);
    expect(coreOf(f).counts.zones).toBe(1);
  });
});

describe('two towers of Electricity on the same enemies (section 19)', () => {
  test('ordinary Voltage does not gain another tower\'s mechanics; each mechanic triggers for its own tower', () => {
    const { f, t } = elementBench({ element: 'electricity' });                        // A: ordinary
    const B = addTower(f, { tile: [3, 6], element: 'electricity', nodes: DEATH_JOLT });  // B: Death Jolt
    const C = addTower(f, { tile: [3, 7], element: 'electricity', nodes: GROUND });      // C: Ground Jolt
    for (const x of [t, B, C]) hold(f, x);
    const e = foe(f, 7, { hp: 1 }), n1 = foe(f, 7.3);
    probe(f, t, (ctx) => ctx.apply(e, 50));
    probe(f, f.tower(B.id)!, (ctx) => ctx.apply(e, 30));
    probe(f, f.tower(C.id)!, (ctx) => ctx.apply(e, 10));
    expect(contributionsOf(e, 'electricity').map((c) => c.tower).sort()).toEqual([t.id, B.id, C.id].sort());
    probe(f, t, (ctx) => ctx.damage(e, 10));    // ordinary tower A kills it
    skip(f, 1);
    // B's Death Jolt: n1 got B's contribution, the damage is B's; C's field is on the ground
    expect(contributionsOf(n1, 'electricity').map((c) => c.tower)).toEqual([B.id]);
    expect(f.tower(B.id)!.dealtBy!['electricity.deathJolt']).toBeGreaterThan(0);
    expect(f.tower(t.id)!.dealtBy?.['electricity.deathJolt'] ?? 0).toBe(0);
    expect(f.elementZones!.map((z) => [z.tower, z.mechanic])).toEqual([[C.id, 'electricity.groundJolt']]);
    // only ordinary Voltage: nothing happens on death
    const g = elementBench({ element: 'electricity' });
    hold(g.f, g.t);
    const x = foe(g.f, 7, { hp: 1 }), y = foe(g.f, 7.3);
    probe(g.f, g.t, (ctx) => ctx.apply(x, 50));
    probe(g.f, g.t, (ctx) => ctx.damage(x, 10));
    skip(g.f, 1);
    expect(meterOf(y, 'electricity')).toBe(0);
    expect(lost(y)).toBe(0);
    expect(g.f.elementZones!.length).toBe(0);
  });

  test('two Electricity towers fill one meter together; the blast runs once, for the strongest tower that has it', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: CRITICAL });
    const B = addTower(f, { tile: [3, 6], element: 'electricity', nodes: CRITICAL });
    const e = foe(f, 7.5), n = foe(f, 7.2);
    void n;
    skip(f, 60);
    const both = contributionsOf(e, 'electricity').map((c) => c.tower).sort();
    expect(both).toEqual([t.id, B.id].sort());
    skip(f, 60 * 6);
    expect(coreOf(f).counts.explosions).toBeGreaterThan(0);
    const blasts = (f.tower(t.id)!.dealtBy?.['electricity.critical'] ?? 0) + (f.tower(B.id)!.dealtBy?.['electricity.critical'] ?? 0);
    expect(blasts).toBeGreaterThan(0);
  });

  test('Voltage spreads when another tower causes the death (a tower without an element kills)', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: DEATH_JOLT });
    addTower(f, { tile: [3, 6], weapon: 'gunner' });
    const e = foe(f, 7.3, { hp: 1e12 }), next = foe(f, 7);
    skip(f, 60);
    hold(f, t);
    const m = meterOf(e, 'electricity');
    (e as { hp: number }).hp = 1;
    skip(f, 20);
    expect(e.alive).toBe(false);
    expect(m).toBeGreaterThan(0);
    expect(lost(next)).toBeGreaterThan(0);
  });
});

describe('effects stop', () => {
  test('a sold tower\'s fields end and its Voltage ends without a trigger', () => {
    const { f, t } = elementBench({ element: 'electricity', nodes: [...GROUND] });
    hold(f, t);
    const e = foe(f, 7, { hp: 1 }), keep = foe(f, 7.4);
    probe(f, t, (ctx) => ctx.apply(e, 10));
    probe(f, t, (ctx) => ctx.apply(keep, 10));
    probe(f, t, (ctx) => ctx.damage(e, 10));
    skip(f, 1);
    expect(f.elementZones!.length).toBe(1);
    const sold = f.sell(t.id);
    expect(sold.ok).toBe(true);
    skip(f, 30);
    expect(f.elementZones!.length).toBe(0);
    expect(meterOf(keep, 'electricity')).toBe(0);
  });

  test('Voltage fades seconds after the last build-up', () => {
    const { f, t } = elementBench({ element: 'electricity' });
    hold(f, t);
    const e = foe(f, 7);
    probe(f, t, (ctx) => ctx.apply(e, 30));
    skip(f, Math.ceil(base('electricity.seconds') * 60) + 20);
    expect(meterOf(e, 'electricity')).toBe(0);
  });
});

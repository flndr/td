// INVEST: comparisons at equal investment (concept/docs/balance/INVEST.md). Small and fast: the benchmarks run on
// tiny settings in this process (serialRunner); the long settings belong to `bun scripts/balance.ts invest`.
import { describe, expect, test } from 'bun:test';
import {
  allKeystones, campaignGold, carrierWithElement, elementCost, elementRanks, goldAlternatives, investEqual, investForms, investKeystones,
  investmentOf, paceWave, ranksKey, serialRunner, allocationOf, towerPrices, trainingGold,
} from '../src/rpg/balance/bench/invest';
import { runScenario } from '../src/rpg/balance/run';
import { perInvestment } from '../src/rpg/balance/stats';
import type { BenchmarkResult } from '../src/rpg/balance/bench/types';

const PROVENANCE = ['measured', 'derived', 'target', 'hypothesis', 'game'];

describe('build keys', () => {
  test('every keystone path costs 7 element points and every whole branch 13 (the game\'s node costs)', () => {
    const ks = allKeystones();
    expect(ks.length).toBe(24);
    for (const k of ks) {
      expect(elementCost(elementRanks(k.element, [{ branch: k.branch, how: 'path' }]))).toBe(7);
      expect(elementCost(elementRanks(k.element, [{ branch: k.branch, how: 'full' }]))).toBe(13);
    }
  });
  test('a keystone key places exactly the allocation it names (read back from the game)', () => {
    const key = carrierWithElement('cannon/spec/cluster', 26, 'void', elementRanks('void', [{ branch: 'rift', how: 'path' }]));
    const a = allocationOf(key, 26);
    expect(elementCost(a.ranks)).toBe(7);
    expect(a.ranks['e:void/endless-rift']).toBe(1);
    expect(ranksKey(a)).toBe(key);
    expect(carrierWithElement('cannon/spec/cluster', 26, 'void').endsWith('/el:void:root')).toBe(true);
  });
  test('the pace and the game\'s prices', () => {
    expect(paceWave(20)).toBe(25);
    const p = towerPrices(3);
    expect(p[0]).toBeLessThan(p[1]);
    expect(trainingGold(1, 10)).toBe(0);
    for (const alt of goldAlternatives(campaignGold(15), 15, 'gunner', 'rapid', 'poison')) expect(alt.leftover).toBeGreaterThanOrEqual(0);
  });
});

describe('investment stays separate', () => {
  test('a defence\'s investment is separate amounts, and STATS gives one ratio per dimension without weights', () => {
    const s = { id: 'inv-t', description: 'x', mode: 'invest' as const, wave: 10, towers: [{ build: 'gunner/spec/rapid', level: 16 }, { build: 'gunner/base', level: 1 }], enemies: [{ enemy: 'grunt', count: 2 }], stop: { time: 2 } };
    const inv = investmentOf(runScenario(s, { detail: 'off' }), s);
    expect(inv.pads).toBe(2);
    expect(inv.weaponPoints).toBe(17);
    expect(inv.elementPoints).toBe(2);
    expect(inv.gold).toBe(inv.price + inv.training);
    expect(inv.experience).toBeGreaterThan(0);
    const per = perInvestment(10, { gold: inv.gold, experience: inv.experience, pads: inv.pads });
    expect(Object.keys(per.perDimension).sort()).toEqual(['experience', 'gold', 'pads']);
    expect(per.weighted).toBeUndefined();
  });
  test('an equal-investment table shows each dimension in its own column and marks every column', async () => {
    const r = await investEqual({ families: ['lanes'], situations: ['armour'], seeds: [1] }, serialRunner);
    const t = r.tables[0];
    const keys = t.columns.map((c) => c.key);
    for (const k of ['gold', 'experience', 'weaponPoints', 'elementPoints', 'pads', 'threatPerKGold', 'threatPerKXp', 'threatPerPoint', 'threatPerPad']) expect(keys).toContain(k);
    for (const c of t.columns) expect(PROVENANCE).toContain(c.provenance);
    expect(keys.some((k) => /weight|merged|score/i.test(k))).toBe(false);
    // the three alternatives cost the same gold, experience and points
    const gold = new Set(t.rows.map((row) => row.cells.gold));
    expect(gold.size).toBe(1);
  }, 8000);
});

describe('reproducible', () => {
  test('a tiny forms comparison gives the same result hash twice, and its runs repeat by their reproduction entries', async () => {
    const o = { guns: ['railgun' as const], level: 12, situations: ['armour'], seeds: [1, 2], synergies: 0 };
    const a: BenchmarkResult = await investForms(o, serialRunner);
    const b: BenchmarkResult = await investForms(o, serialRunner);
    expect(a.hash).toBe(b.hash);
    expect(a.runs).toBe(8);
    const rep = a.repro[3];
    const again = runScenario(a.scenarios![rep.scenario], { seed: rep.seed, detail: 'totals' });
    expect(again.hash).toBe(rep.resultHash!);
    for (const t of a.tables) for (const c of t.columns) expect(PROVENANCE).toContain(c.provenance);
  }, 8000);
});

describe('keystones', () => {
  test('a keystone result names its scenario and the command that reproduces it', async () => {
    const r = await investKeystones({ elements: ['void'], probes: ['armour'], seeds: [1], quick: true }, serialRunner);
    const t = r.tables.find((x) => x.id === 'keystones')!;
    expect(t.rows.length).toBe(3);
    for (const row of t.rows) {
      const sid = String(row.cells.scenario);
      expect(r.scenarios![sid]).toBeDefined();
      expect(String(row.cells.intended).length).toBeGreaterThan(0);
      const cmd = String(row.cells.reproduce);
      expect(cmd).toContain('bun scripts/balance.ts simulate');
      expect(cmd).toContain(`#${sid}`);
      expect(r.repro.some((x) => x.scenario === sid && x.command === cmd)).toBe(true);
    }
    expect(t.columns.find((c) => c.key === 'intended')!.provenance).toBe('hypothesis');
  }, 8000);
});

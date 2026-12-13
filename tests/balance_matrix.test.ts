// MATRIX: the scenario generators, the three matrices on tiny settings, the grades beside the targets, and the
// honest refusal of ratios over a zero reference (concept/docs/balance/MATRIX.md). Every run goes through RUNNER's
// runScenario in this process; the settings are tiny so the file stays well under ten seconds.
import { describe, expect, test } from 'bun:test';
import {
  MIN_REFERENCE, assembleTowerEnemy, gradeDistance, cellFigures, elementEnemyMatrix, formationBodies, formationMatrix, planTowerEnemy, plainKey, relative,
  runPlan, streamCount, streamScenario, unitThreat, verdict, waveForLevel, type RunSample,
} from '../src/rpg/balance/bench/matrix';
import { gunTable } from '../src/rpg/balance/targets';
import { validateScenario } from '../src/rpg/balance/scenario/validate';
import type { BenchCell, BenchmarkResult } from '../src/rpg/balance/bench/types';

const tiny = { levels: [20], kinds: ['plain' as const], enemies: ['swarm', 'bulwark'], lanes: ['straight' as const], densities: [4], seeds: [1, 2, 3] };
const cell = (b: BenchmarkResult, row: string, col: string): BenchCell => {
  const r = b.tables.find((t) => t.id === 'grades')!.rows.find((x) => x.key === row)!;
  return r.cells[col] as BenchCell;
};

describe('generators', () => {
  test('the pace read backwards, the stream sizes and valid scenarios', () => {
    expect(waveForLevel(1)).toBe(1);
    expect(waveForLevel(20)).toBe(25);
    expect(waveForLevel(40)).toBe(70);
    expect(plainKey('gunner', 1)).toBe('gunner/ranks/root');
    expect(plainKey('railgun', 20)).toBe('railgun/ranks/root+speed@5+power@5+reach@5+spread@4');
    // equal threat: a Juggernaut stream has fewer bodies than a Swarm stream of the same budget
    const j = streamCount('juggernaut', 25, 4).count, s = streamCount('swarm', 25, 4).count;
    expect(j * unitThreat('juggernaut')).toBeCloseTo(s * unitThreat('swarm'), -1);
    expect(s).toBeGreaterThan(j);
    // offspring carry no threat by hand: sized by health
    expect(streamCount('drone', 25, 4).sizedBy).toBe('health');
    for (const lane of ['game', 'straight', 'short', 'bends', 'long'] as const) {
      const sc = streamScenario({ id: `t-${lane}`, towers: [{ build: 'cannon/spec/heavy', level: 20 }], enemy: 'swarm', variation: { lane, density: 1, spacing: 'packs', placement: 'half', speed: 1.5 } });
      expect(validateScenario(sc)).toEqual([]);
      expect(sc.towers![0].at).toBeDefined();
      expect(sc.enemies![0].speed).toBeGreaterThan(0);
    }
    // a formation: more density, more bodies in the same time (the generator's layout rule)
    const a = formationBodies('siege', 25, 4), b = formationBodies('siege', 25, 16);
    expect(b.length).toBeGreaterThan(a.length);
    expect(b[b.length - 1].t).toBeLessThanOrEqual(a[a.length - 1].t + 1);
    expect(new Set(formationBodies('tanks-medics', 45, 4).map((x) => x.enemy))).toEqual(new Set(['juggernaut', 'medic']));
  });
});

describe('matrix.tower-enemy', () => {
  const plan = planTowerEnemy(tiny);
  const first = assembleTowerEnemy(plan, runPlan(plan));

  test('a tiny matrix is reproducible: same seeds, same hash', () => {
    expect(plan.runs.length).toBe(42);
    const again = assembleTowerEnemy(plan, runPlan(plan));
    expect(again.hash).toBe(first.hash);
    expect(again.repro[0].resultHash).toBe(first.repro[0].resultHash);
    expect(first.kind).toBe('matrix.tower-enemy');
    expect(first.runs).toBe(42);
  });

  test('a known strong pair beats a known weak pair in the game as it is', () => {
    // the plain Railgun against Bulwarks (armour) against the plain Gunner against Bulwarks
    const rows = first.tables.find((t) => t.id === 'cells')!.rows;
    const share = (w: string, e = 'bulwark') => (rows.find((r) => r.key === `${plainKey(w as 'gunner', 20)}@20|${e}`)!.cells.share as BenchCell).value as number;
    expect(share('railgun')).toBeGreaterThan(share('gunner') + 0.3);
    // the plain Cannon against Swarm (area damage on a crowd) above the plain Railgun against Swarm, in its grade too
    expect(share('cannon', 'swarm')).toBeGreaterThan(share('railgun', 'swarm'));
    const g = ['<-', '-', '~', '+', '++', '>++'];
    const band = (w: string) => g.indexOf(cell(first, `${plainKey(w as 'gunner', 20)}@20`, 'swarm').band!);
    expect(band('cannon')).toBeGreaterThan(band('railgun'));
    expect(band('railgun')).toBeGreaterThanOrEqual(0);
  });

  test('the targets column is there, marked target, with meets', () => {
    const cols = first.tables.find((t) => t.id === 'cells')!.columns;
    expect(cols.find((c) => c.key === 'target')!.provenance).toBe('target');
    expect(cols.find((c) => c.key === 'brief')!.provenance).toBe('hypothesis');
    expect(cols.find((c) => c.key === 'share')!.provenance).toBe('derived');
    expect(cols.find((c) => c.key === 'effective')!.provenance).toBe('measured');
    const owner = gunTable().rows.find((r) => r.enemy === 'bulwark')!.grades;
    const c = cell(first, `${plainKey('railgun', 20)}@20`, 'bulwark');
    expect(c.target).toBe(owner.railgun);
    expect(typeof c.meets === 'boolean' || c.meets === null).toBe(true);
    expect(cell(first, `${plainKey('beam', 20)}@20`, 'bulwark').target).toBe(owner['arc/beam']);
    // Plasma has its own column again (the owner's decision of 13 December 2026)
    expect(cell(first, `${plainKey('plasma', 20)}@20`, 'bulwark').target).toBe(owner.plasma);
    expect(owner.plasma).toBe('~');
    const v = first.tables.find((t) => t.id === 'verdicts')!.rows[0].cells;
    expect(Number(v.meets) + Number(v.misses) + Number(v.noVerdict)).toBe(Number(v.cells));
    expect(JSON.stringify(first)).not.toMatch(/Infinity|NaN/);
    expect(cols.find((c) => c.key === 'lastingShare')!.provenance).toBe('derived');
    expect(cols.find((c) => c.key === 'sheetDps')!.provenance).toBe('game');
  });

  test('the owner-table: the seven guns, judged only there', () => {
    const o = first.tables.find((t) => t.id === 'owner-table')!;
    expect(o.rows.map((r) => r.key)).toEqual(['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'].map((w) => `plain@20|${w}`));
    expect(o.rows.every((r) => Object.keys(r.cells).length === 2)).toBe(true);
    const grades = first.tables.find((t) => t.id === 'grades')!;
    expect(grades.rows.every((r) => Object.values(r.cells).every((c) => (c as BenchCell).meets === null))).toBe(true);
    const v = first.tables.find((t) => t.id === 'verdicts')!.rows[0].cells;
    expect(Number(v.cells)).toBe(14);
    expect(Number(v.missByOne) + Number(v.missByTwo)).toBe(Number(v.misses));
    expect(gradeDistance('>++', '+')).toBe(1);
    expect(gradeDistance('<-', '++')).toBe(3);
    expect(first.tables.find((t) => t.id === 'saturation')!.rows[0].cells.cells).toBe(14);
  });

  test('every measured or derived figure carries its spread over the seeds (STATS)', () => {
    const t = first.tables.find((x) => x.id === 'cells')!;
    for (const key of ['share', 'effective', 'overkill', 'efficiency', 'escaped', 'effectiveDps', 'lastingShare', 'relative']) {
      for (const r of t.rows) {
        const c = r.cells[key] as BenchCell;
        expect(c && typeof c === 'object').toBe(true);
        for (const k of ['n', 'low', 'high', 'sd']) expect(k in c).toBe(true);
      }
    }
    const s = t.rows.map((r) => r.cells.share as BenchCell).find((c) => c.sd !== 0)!;
    expect(s.n).toBe(3);
  });
});

describe('zero references are refused', () => {
  const sample = (eliminated: number): RunSample => ({
    resultHash: 'x', scenarioHash: 'y', seed: 1, stoppedBy: 'cleared', time: 10,
    threat: { introduced: 10, eliminated, escaped: 10 - eliminated, remaining: 0 }, bodies: { introduced: 10, eliminated, escaped: 10 - eliminated, remaining: 0 }, gateLost: 0,
    tower: { raw: 0, effective: 0, health: 0, shield: 0, overkill: 0, armour: 0, protected: 0, kills: 0, attacks: 0, successful: 0, acquired: 0, switched: 0, firing: 10, charging: 0, noTarget: 0, seconds: 10, missedDamage: 0, sheetDps: 0, threatEliminated: eliminated, elementEffective: 0 },
    categories: { direct: 0, overTime: 0, area: 0, chain: 0, triggered: 0, percentHealth: 0, secondary: 0, lasting: 0 },
    element: null, enemies: { slowTiles: 0, stunTiles: 0, healed: 0, regen: 0, shieldRegained: 0 }, grouping: null,
  });
  test('a median of comparables at zero or below the minimum gives no ratio, no grade and no verdict', () => {
    const f = cellFigures([sample(3)], [1], 'threat');
    expect(f.share.mean).toBeCloseTo(0.3);
    expect(f.stat.rate.value).toBeCloseTo(0.3);   // 3 threat in 10 seconds with a target
    expect(f.efficiency).toBeNull();   // nothing attempted: STATS refuses the ratio
    for (const comps of [[0, 0, 0], [0, 0.01, MIN_REFERENCE]]) {
      const rel = relative(f, comps, false);
      expect(rel.ratio.ok).toBe(false);
      expect(rel.ratio.value).toBeNull();
      if (!rel.ratio.ok) expect(rel.ratio.reason).toBe('zero-reference');
      const v = verdict(rel, '+');
      expect(v.grade).toBeNull();
      expect(v.meets).toBeNull();
      expect(v.note).toMatch(/no ratio/);
    }
    const ok = relative(f, [0.2, 0.3, 0.4], false);
    expect(ok.ratio.ok).toBe(true);
    expect(ok.ratio.value).toBeCloseTo(1);
  });
});

describe('matrix.element-enemy and matrix.formation', () => {
  test('an element row beside its carrier alone, with the tactical figures', () => {
    const b = elementEnemyMatrix({ carriers: ['cannon/spec/heavy'], elements: ['corrosion'], variants: ['root'], enemies: ['bulwark'], lanes: ['straight'], densities: [4], seeds: [1] });
    expect(b.runs).toBe(2);
    const rows = b.tables.find((t) => t.id === 'effects')!.rows;
    expect(rows.map((r) => r.cells.variant)).toEqual(['none', 'root']);
    const el = rows[1].cells;
    expect(el.element).toBe('corrosion');
    expect(typeof (el.statusSeconds as BenchCell).value).toBe('number');
    expect((el.lastingShare as BenchCell).n).toBe(1);
    expect((el.shareAdded as BenchCell).verdict).toBe('too-few-samples');
    expect(b.tables.find((t) => t.id === 'effects')!.columns.find((c) => c.key === 'expected')!.provenance).toBe('hypothesis');
  });

  test('a form against a formation', () => {
    const b = formationMatrix({ guns: ['cannon'], levels: [20], formations: ['dense-swarm'], rows: ['forms'], lanes: ['straight'], densities: [1], seeds: [1] });
    expect(b.runs).toBe(3);
    const rows = b.tables.find((t) => t.id === 'cells')!.rows;
    for (const r of rows) {
      const area = r.cells.areaShare as BenchCell;
      expect(typeof area.value === 'number' || area.value === null).toBe(true);
      expect((r.cells.grouping as BenchCell).value).not.toBeNull();   // full detail: the telemetry samples grouping
    }
    expect(b.repro[0].command).toContain('simulate balance/out/bench/matrix.formation/');
    const sp = b.tables.find((t) => t.id === 'spacing')!;
    expect(sp.columns.map((c) => c.key)).toEqual(['dense', 'realistic']);
  });
});

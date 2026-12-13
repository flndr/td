// REGRESS: the regression suite and its baselines (concept/docs/balance/REGRESS.md). A small slice of the suite runs
// here (four scenarios against their committed baselines); the whole suite is `bun scripts/balance.ts regress`.
import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseConfig } from '../src/rpg/balance/config/apply';
import { DIRS } from '../src/rpg/balance/io/paths';
import { runScenario } from '../src/rpg/balance/run/run';
import type { RunResult } from '../src/rpg/balance/run/types';
import {
  RELATIONS, STRESS, STRESS_CALIBRATION, SUITE, compareRelations, stressEntry, compareScenario, compareStress, invariants, makeBaseline, perfOf, readFigure, regressBenchmark, summarise,
  type Baseline, type MachineNote,
} from '../src/rpg/balance/regress';
import { command, loadBaseline, pickEntries, runSuite, saveBaseline, scenarioIndex } from '../src/rpg/balance/commands/regress';

const QUICK = pickEntries({ quick: true });
const ONE = SUITE.find((e) => e.scenario === 'rg-base-direct')!;
const tmp = () => mkdtempSync(join(tmpdir(), 'bfg-regress-'));
const quiet = { jobs: 1, cache: false, twice: false, quiet: true, tolerances: null } as const;

describe('the suite', () => {
  test('every entry names a stored scenario of its folder, ids are unique, the quick slice is small', () => {
    const scen = scenarioIndex();
    const ids = [...SUITE, ...STRESS].map((e) => e.scenario);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [...ids, STRESS_CALIBRATION]) expect(scen.has(id)).toBe(true);
    for (const r of RELATIONS) { expect(ids).toContain(r.a); expect(ids).toContain(r.b); }
    expect(QUICK.length).toBeGreaterThanOrEqual(3);
    expect(QUICK.length).toBeLessThanOrEqual(4);
    // section 23's lists are all there
    const sections = new Set(SUITE.map((e) => e.section));
    for (const s of ['base', 'forms', 'elements', 'enemies', 'balance']) expect(sections.has(s as never)).toBe(true);
  });

  test('the quick slice passes against its committed baselines (balance/baselines)', async () => {
    for (const e of QUICK) expect(existsSync(join(DIRS.baselines, `${e.scenario}.json`))).toBe(true);
    const res = await runSuite(QUICK, { ...quiet, dir: DIRS.baselines, config: null, update: false, tolerances: undefined });
    const bad = res.compares.flatMap((c) => c.rows).filter((r) => r.verdict === 'fail' || r.verdict === 'warn');
    expect(bad.map((r) => `${r.scenario} ${r.label}: ${r.note}`)).toEqual([]);
    expect(res.summary.status).toBe('pass');
    // the exact class covered every seed's end state and the invariants
    expect(res.compares.every((c) => c.rows.some((r) => r.figure.startsWith('stateHash@') && r.verdict === 'pass'))).toBe(true);
    expect(res.compares.every((c) => c.rows.some((r) => r.figure.startsWith('threatAddsUp@')))).toBe(true);
  });
});

describe('baselines: explicit updates only', () => {
  test('an update round trip in a temporary folder records the reason, the hashes and the history', async () => {
    const dir = tmp();
    try {
      const a = await runSuite([ONE], { ...quiet, dir, config: null, update: true });
      expect(a.results.length).toBe(3);
      expect(() => makeBaseline(ONE, a.results, { at: '2026-01-01T00:00:00Z', reason: '  ' })).toThrow(/reason/);
      const b1 = makeBaseline(ONE, a.results, { at: '2026-01-01T00:00:00Z', reason: 'first', previous: null });
      saveBaseline(dir, b1);
      const read = loadBaseline(dir, 'regress', ONE.scenario)!;
      expect(read.made.reason).toBe('first');
      expect(read.history.length).toBe(1);
      expect(read.history[0].engine.from).toBeNull();
      expect(read.seeds.map((s) => s.seed)).toEqual([1, 2, 3]);
      // a normal run against it passes and writes nothing
      const run = await runSuite([ONE], { ...quiet, dir, config: null, update: false });
      expect(run.summary.status).toBe('pass');
      expect(loadBaseline(dir, 'regress', ONE.scenario)).toEqual(read);
      // a second update with the same outcome: a new history entry, no figure changed, the same end states
      const b2 = makeBaseline(ONE, run.results, { at: '2026-01-02T00:00:00Z', reason: 'second', previous: read });
      expect(b2.history.map((h) => h.reason)).toEqual(['first', 'second']);
      expect(b2.history[1].changes).toEqual([]);
      expect(b2.history[1].stateHashes.from).toEqual(b2.history[1].stateHashes.to);
      // a changed figure is recorded with its old and new value
      const moved = { ...read, figures: { ...read.figures, dealt: (read.figures.dealt as number) + 1 } };
      const b3 = makeBaseline(ONE, run.results, { at: '2026-01-03T00:00:00Z', reason: 'third', previous: moved });
      expect(b3.history[b3.history.length - 1].changes).toEqual([{ figure: 'dealt', from: (read.figures.dealt as number) + 1, to: read.figures.dealt }]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('the command refuses an update without a reason and never updates on a normal run', async () => {
    await expect(Promise.resolve().then(() => command.run(['--update', '--only=rg-base-direct']))).rejects.toThrow(/reason/);
    await expect(Promise.resolve().then(() => command.run(['--reason=x']))).rejects.toThrow(/--update/);
  });
});

describe('verdicts', () => {
  let results: RunResult[] = [];
  let base: Baseline;
  const at = '2026-01-01T00:00:00Z';
  test('setup: one scenario, three seeds', async () => {
    const d = tmp();
    const r = await runSuite([ONE], { ...quiet, dir: d, config: null, update: true });
    rmSync(d, { recursive: true, force: true });
    results = r.results;
    base = makeBaseline(ONE, results, { at, reason: 'test' });
    expect(compareScenario(ONE, base, results).status).toBe('pass');
  });

  test('a wrong end-state hash FAILS at once: a determinism failure with the same engine, an outcome change with another', () => {
    const wrong = { ...base, seeds: base.seeds.map((s, i) => (i === 0 ? { ...s, stateHash: '0000000000000000' } : s)) };
    const c = compareScenario(ONE, wrong, results);
    expect(c.status).toBe('fail');
    const row = c.rows.find((r) => r.figure === 'stateHash@1')!;
    expect(row.verdict).toBe('fail');
    expect(row.note).toMatch(/DETERMINISM FAILURE/);
    const c2 = compareScenario(ONE, { ...wrong, engine: 'ffffffffffffffff' }, results);
    expect(c2.rows.find((r) => r.figure === 'stateHash@1')!.note).toMatch(/engine/);
    expect(c2.rows.find((r) => r.figure === 'stateHash@1')!.note).not.toMatch(/DETERMINISM/);
    expect(c2.notes.join(' ')).toMatch(/engine changed/);
  });

  test('a deliberately changed configuration is caught: end states "changed", figures warn or fail', async () => {
    const cfg = parseConfig({ schema: 1, id: 'test-stronger-gunner', version: 1, description: 'test only: the Gunner hits 10% harder', set: [{ path: 'weapon.gunner.base.damage', value: 44 }] });
    const dir = tmp();
    try {
      saveBaseline(dir, base);
      const res = await runSuite([ONE], { ...quiet, dir, config: cfg, update: false });
      const c = res.compares[0];
      expect(['warn', 'fail']).toContain(c.status);
      expect(c.rows.filter((r) => r.figure.startsWith('stateHash@')).every((r) => r.verdict === 'changed')).toBe(true);
      expect(c.rows.some((r) => r.class === 'tolerance' && (r.verdict === 'warn' || r.verdict === 'fail'))).toBe(true);
      expect(c.notes.join(' ')).toMatch(/test-stronger-gunner/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('a figure beyond its tolerance: warn past the warn limit, fail past the fail limit', () => {
    const t = base.figures.time as number;
    const warnB = { ...base, figures: { ...base.figures, time: t * 1.05 } };
    const failB = { ...base, figures: { ...base.figures, time: t * 1.5 } };
    expect(compareScenario(ONE, warnB, results).rows.find((r) => r.figure === 'time')!.verdict).toBe('warn');
    expect(compareScenario(ONE, failB, results).rows.find((r) => r.figure === 'time')!.verdict).toBe('fail');
  });

  test('invariants fail on a result whose threat does not add up; a missing baseline fails', () => {
    const r = structuredClone(results[0]);
    r.outcome.threat.escaped += 1;
    expect(invariants(r, { noDrops: true }).find((x) => x.figure.startsWith('threatAddsUp'))!.verdict).toBe('fail');
    expect(() => makeBaseline(ONE, [r], { at, reason: 'x' })).toThrow(/invariant/);
    expect(compareScenario(ONE, null, results).status).toBe('fail');
  });

  test('relations: a flip of the better side warns', () => {
    const mk = (id: string, time: number) => ({ ...base, scenario: id, figures: { ...base.figures, time } }) as Baseline;
    const rel = [RELATIONS[1]];
    const bl = new Map([[rel[0].a, mk(rel[0].a, 10)], [rel[0].b, mk(rel[0].b, 20)]]);
    const same = compareRelations(rel, bl, new Map([[rel[0].a, { time: 10 }], [rel[0].b, { time: 20 }]]));
    expect(same[0].verdict).toBe('pass');
    const flip = compareRelations(rel, bl, new Map([[rel[0].a, { time: 21 }], [rel[0].b, { time: 20 }]]));
    expect(flip[0].verdict).not.toBe('pass');
    expect(flip[0].note).toMatch(/flipped/);
  });

  test('figures: a kind that did nothing reads 0, an unknown path null; the benchmark result hashes stably', () => {
    expect(readFigure(results[0], 'telemetry.elements.fire.explosions.count')).toBe(0);
    expect(readFigure(results[0], 'outcome.nothing')).toBeNull();
    expect(readFigure(results[0], 'towers.@0.dealt')).toBe(results[0].towers[0].dealt);
    const c = [compareScenario(ONE, base, results)];
    const s = summarise('regress.balance', c, [], { engine: results[0].engine, baselineEngines: [base.engine], config: results[0].config, runs: 3 });
    const o = { id: 't', command: 'x', engine: results[0].engine, config: results[0].config, seeds: [1, 2, 3] };
    const b1 = regressBenchmark(c, [], s, results, { ...o, ms: 1 });
    const b2 = regressBenchmark(c, [], s, results, { ...o, ms: 999 });
    expect(b1.kind).toBe('regress.balance');
    expect(b1.hash).toBe(b2.hash);
  });

  test('stress: timings are ratios to the calibration; a slowdown beyond the limits fails, raw milliseconds never do', () => {
    const machine: MachineNote = { cpus: 4, model: 'test', platform: 'test', runtime: 'test', loadPerCore: 0.5, note: '' };
    const r = runScenario({ id: 'st-test', description: 'x', mode: 'stress', board: { lane: 'straight' }, wave: 5, towers: [{ build: 'gunner/base', level: 5 }], enemies: [{ enemy: 'grunt', count: 3 }], stop: { time: 5, defeat: false } }, { detail: 'full' });
    const timed = (ms: number) => ({ result: { ...r, telemetry: { ...r.telemetry!, performance: { ...r.telemetry!.performance, msPerTick: ms, maxTickMs: ms * 10 } } }, heapPeakMb: 10, heapGrowthMb: 1 });
    const cal = { scenario: STRESS_CALIBRATION, msPerTick: 0.01, repeats: 3 };
    const p0 = perfOf([timed(0.02)], cal, machine);
    expect(p0.ratio).toBe(2);
    const entry = { scenario: 'st-test', section: 'stress' as const, covers: 'test' };
    const b = makeBaseline(stressEntry(entry, [r], null), [timed(0.02).result], { at, reason: 'x', kind: 'stress', perf: p0, perfFigures: [{ 'perf.ratio': p0.ratio }] });
    expect(compareStress(entry, b, [timed(0.021)], perfOf([timed(0.021)], cal, machine)).status).toBe('pass');
    const slow = compareStress(entry, b, [timed(0.1)], perfOf([timed(0.1)], cal, machine));
    expect(slow.rows.find((x) => x.figure === 'perf.ratio')!.verdict).toBe('fail');
    expect(slow.rows.find((x) => x.figure === 'perf.msPerTick')!.verdict).toBe('info');
    // the same raw milliseconds on a machine twice as fast (calibration halved) are a slowdown; on one twice as slow, not
    const fast = { ...cal, msPerTick: 0.02 };
    expect(compareStress(entry, b, [timed(0.04)], perfOf([timed(0.04)], fast, machine)).status).toBe('pass');
  });
});

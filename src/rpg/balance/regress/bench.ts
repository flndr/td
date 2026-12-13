// The regression and stress runs as BenchmarkResults (kinds 'regress.balance' and 'regress.stress'), the one shape
// every benchmark hands on (src/rpg/balance/bench/types.ts). Pure.
//
// Browser-safe.
import { BENCH_SCHEMA, type BenchColumn, type BenchRow, type BenchTable, type BenchmarkResult, type Repro } from '../bench/types';
import { canonicalJson, stableHash } from '../run/hash';
import type { RunResult } from '../run/types';
import type { CompareRow, RegressSummary, ScenarioCompare, StressPerf } from './types';

const COLS_FIG: BenchColumn[] = [
  { key: 'scenario', label: 'scenario', provenance: 'measured', description: 'The stored scenario (balance/scenarios/regress or stress).' },
  { key: 'figure', label: 'figure', provenance: 'measured', description: 'What is compared (a mean over the seeds; exact checks per seed).' },
  { key: 'baseline', label: 'baseline', provenance: 'measured', description: 'The stored baseline (balance/baselines), measured when it was made.' },
  { key: 'now', label: 'now', provenance: 'measured', description: 'Measured in this run.' },
  { key: 'change', label: 'change', provenance: 'derived', description: 'now minus baseline, and as a share of the baseline.' },
  { key: 'verdict', label: 'verdict', provenance: 'derived', description: 'pass, warn or fail by the tolerances (STATS checkTolerance) or the exact check; changed: a hash differs because another configuration was asked for; info: shown, not judged.' },
  { key: 'note', label: 'why', provenance: 'derived' },
];

const pct = (x: number | null) => (x === null ? '' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)}%`);
export function changeText(r: Pick<CompareRow, 'change' | 'relChange'>): string {
  if (r.change === null) return '';
  const c = Math.abs(r.change) >= 100 ? r.change.toFixed(0) : Number(r.change.toPrecision(4)).toString();
  return `${r.change > 0 ? '+' : ''}${c}${r.relChange !== null ? ` (${pct(r.relChange)})` : ''}`;
}

function figRows(rows: readonly CompareRow[]): BenchRow[] {
  return rows.map((r, i) => ({
    key: `${r.scenario}:${r.figure}:${i}`, label: r.label, group: r.scenario,
    cells: { scenario: r.scenario, figure: r.label, baseline: r.baseline, now: r.now, change: changeText(r), verdict: r.verdict, note: r.note },
  }));
}

function finish(b: Omit<BenchmarkResult, 'hash'>, exclude: (t: BenchTable, c: BenchColumn) => boolean = () => false, wallTables: readonly string[] = []): BenchmarkResult {
  // wall-clock tables and columns are left out of the hash (a result must hash the same on every machine)
  const tables = b.tables.filter((t) => !wallTables.includes(t.id)).map((t) => {
    const drop = t.columns.filter((c) => exclude(t, c)).map((c) => c.key);
    return drop.length ? { ...t, rows: t.rows.map((r) => ({ ...r, cells: Object.fromEntries(Object.entries(r.cells).filter(([k]) => !drop.includes(k))) })) } : t;
  });
  const { meta: _m, ...rest } = { ...b, tables };
  return { ...b, hash: stableHash(canonicalJson(rest)) };
}

function repros(results: readonly RunResult[], kind: 'regress' | 'stress'): Repro[] {
  return results.map((r) => ({
    scenario: r.scenario.id, scenarioHash: r.scenario.hash, seed: r.seed, config: r.config.id,
    command: `bun scripts/balance.ts simulate ${r.scenario.id} --seed=${r.seed}${r.config.id === 'production' ? '' : ` --config=${r.config.id}`}${kind === 'stress' ? ' --detail=full' : ''} --fresh`,
    resultHash: r.hash,
  }));
}

export interface BenchOptions { id: string; command: string; engine: string; config: { id: string; hash: string }; seeds: number[]; ms?: number; jobs?: number }

/** The regression run as a BenchmarkResult (kind 'regress.balance'). Exact checks that passed are counted in the
 *  scenarios table, not listed one by one. */
export function regressBenchmark(compares: readonly ScenarioCompare[], relations: readonly CompareRow[], summary: RegressSummary, results: readonly RunResult[], o: BenchOptions): BenchmarkResult {
  const scenRows: BenchRow[] = compares.map((c) => {
    const ex = c.rows.filter((r) => r.class === 'exact');
    return {
      key: c.scenario, label: c.scenario, group: c.section ?? undefined,
      cells: {
        section: c.section, status: c.status,
        exact: `${ex.filter((r) => r.verdict === 'pass').length} of ${ex.length} pass`,
        warn: c.rows.filter((r) => r.verdict === 'warn').length, fail: c.rows.filter((r) => r.verdict === 'fail').length,
        engine: c.context ? (c.context.engineChanged ? 'changed' : 'same') : 'no baseline',
      },
    };
  });
  const shown = compares.flatMap((c) => c.rows.filter((r) => r.class !== 'exact' || r.verdict !== 'pass'));
  const tables: BenchTable[] = [
    {
      id: 'scenarios', title: 'Scenarios of the suite', rowLabel: 'scenario',
      description: 'Each stored scenario of the regression suite, run on its baseline\'s seeds, and its verdict: fail if any exact check failed or a figure moved beyond its fail limit, warn if a figure moved beyond its warn limit.',
      columns: [
        { key: 'section', label: 'section', provenance: 'measured' }, { key: 'status', label: 'status', provenance: 'derived' },
        { key: 'exact', label: 'exact checks', provenance: 'derived', description: 'End-state hashes and functional invariants (threat, damage and gold add up; nothing dropped where nothing should be).' },
        { key: 'warn', label: 'warnings', provenance: 'derived' }, { key: 'fail', label: 'failures', provenance: 'derived' },
        { key: 'engine', label: 'engine since the baseline', provenance: 'derived' },
      ],
      rows: scenRows,
    },
    { id: 'figures', title: 'Figures against their baselines', rowLabel: 'figure', description: 'Every compared figure (means over the seeds) and every exact check that did not pass. A change of a deterministic run is real, not noise: a warning says something moved.', columns: COLS_FIG, rows: figRows(shown) },
    { id: 'relations', title: 'Relations: counters and equal investment', rowLabel: 'relation', description: 'The ratio of one scenario\'s figure to another\'s (a / b), against the same ratio of their baselines. A flip of which side is better warns at least.', columns: COLS_FIG, rows: figRows(relations) },
  ];
  return finish({
    schema: BENCH_SCHEMA, kind: 'regress.balance', id: o.id, title: 'Regression suite against stored baselines',
    summary: `${summary.counts.scenarios} stored scenarios of the owner's brief section 23 (base combat, forms and synergies, elemental mechanics, enemy mechanics, natural counters, equal investment, wave difficulty, gold over a short game) were run and compared with their baselines: ${summary.counts.pass} pass, ${summary.counts.warn} warn, ${summary.counts.fail} fail. ${summary.engine.changed ? 'The engine changed since at least one baseline was made, so differences need a look.' : 'The engine is the one the baselines were made with, so any difference of an end state is a determinism failure.'} Every figure is measured in the game's own fight; the verdicts are derived with the tolerances of balance/baselines.`,
    command: o.command, engine: o.engine, config: o.config, seeds: o.seeds, runs: results.length, tables,
    notes: [
      'Exact checks (end-state hashes and invariants) fail at once; figures warn or fail by their tolerances (balance/baselines/tolerances.json overrides the built-in ones).',
      'A baseline changes only with `regress --update --reason="..."`, which records the reason and the old and new figures in the file\'s history.',
      'Runs are deterministic: a change is never seed luck. Several seeds guard against a change that one seed hides.',
    ],
    repro: repros(results, 'regress'),
    meta: { ms: o.ms, jobs: o.jobs, cached: 0 },
  });
}

/** The stress run as a BenchmarkResult (kind 'regress.stress'). Wall-clock columns are not hashed. */
export function stressBenchmark(compares: readonly ScenarioCompare[], perfs: ReadonlyMap<string, StressPerf>, summary: RegressSummary, results: readonly RunResult[], o: BenchOptions & { machine: string }): BenchmarkResult {
  const wall = new Set(['msPerTick', 'maxTickMs', 'ratio', 'worstRatio', 'heap']);
  const rows: BenchRow[] = compares.map((c) => {
    const r = results.find((x) => x.scenario.id === c.scenario);
    const p = r?.telemetry?.performance;
    const perf = perfs.get(c.scenario);
    const drops = Object.entries(r?.telemetry?.damage.lost.dropped ?? {}).map(([k, v]) => `${k} ${v}`).join(', ');
    return {
      key: c.scenario, label: c.scenario, group: 'stress',
      cells: {
        status: c.status, ticks: p?.ticks ?? null, peakEnemies: p?.peakEnemies ?? null, peakProjectiles: p?.peakProjectiles ?? null,
        peakZones: p?.peakElementZones ?? null, peakStatuses: p?.peakStatuses ?? null, peakQueue: p?.peakQueue ?? null,
        dropped: r?.outcome.dropped ?? null, droppedBy: drops || 'none',
        msPerTick: perf?.msPerTick ?? null, maxTickMs: perf?.maxTickMs ?? null, ratio: perf?.ratio ?? null, worstRatio: perf?.worstRatio ?? null, heap: perf?.heapPeakMb ?? null,
      },
    };
  });
  const cols: BenchColumn[] = [
    { key: 'status', label: 'status', provenance: 'derived' },
    { key: 'ticks', label: 'ticks', provenance: 'measured' },
    { key: 'peakEnemies', label: 'peak enemies', provenance: 'measured' },
    { key: 'peakProjectiles', label: 'peak projectiles', provenance: 'measured' },
    { key: 'peakZones', label: 'peak element zones', provenance: 'measured' },
    { key: 'peakStatuses', label: 'peak statuses', provenance: 'measured' },
    { key: 'peakQueue', label: 'peak actions a tick', provenance: 'measured' },
    { key: 'dropped', label: 'dropped', provenance: 'measured', higherIsBetter: false },
    { key: 'droppedBy', label: 'dropped by reason', provenance: 'measured' },
    { key: 'msPerTick', label: 'ms a tick', unit: 'ms', provenance: 'measured', description: 'Median over the repeats, wall clock of this machine (not hashed).' },
    { key: 'maxTickMs', label: 'worst tick ms', unit: 'ms', provenance: 'measured', description: 'Median over the repeats of the slowest tick (not hashed).' },
    { key: 'ratio', label: 'x calibration', unit: 'x', provenance: 'derived', description: 'ms a tick over the calibration scenario\'s ms a tick in the same process (not hashed).' },
    { key: 'worstRatio', label: 'worst x calibration', unit: 'x', provenance: 'derived', description: 'The worst tick over the calibration\'s ms a tick (not hashed).' },
    { key: 'heap', label: 'heap peak MB', unit: 'MB', provenance: 'measured', description: 'The process\'s largest heap in use during the run, sampled every second of fight time (not hashed).' },
  ];
  const tables: BenchTable[] = [
    { id: 'stress', title: 'Stress scenarios: work, peaks, dropped effects and timings', rowLabel: 'scenario', description: 'Each extreme scenario of the owner\'s brief 6.2 and 23, run on the game\'s fight with full telemetry. Ticks, peaks and dropped effects are counted (deterministic); timings are wall clock, compared as ratios to the calibration scenario run in the same process.', columns: cols, rows },
    { id: 'figures', title: 'Stress figures against their baselines', rowLabel: 'figure', description: 'Every counted figure (peaks, ticks, dropped effects by reason, the outcome) and every exact check that did not pass.', columns: COLS_FIG, rows: figRows(compares.flatMap((c) => c.rows.filter((r) => r.class !== 'stress' && (r.class !== 'exact' || r.verdict !== 'pass')))) },
    { id: 'timings', title: 'Timings against their baselines (wall clock, not hashed)', rowLabel: 'figure', description: 'The timing ratios (judged, only a slowdown counts), the raw milliseconds and the heap (shown).', columns: COLS_FIG, rows: figRows(compares.flatMap((c) => c.rows.filter((r) => r.class === 'stress'))) },
  ];
  return finish({
    schema: BENCH_SCHEMA, kind: 'regress.stress', id: o.id, title: 'Stress and performance against stored baselines',
    summary: `${summary.counts.scenarios} extreme scenarios (a swarm at the cap, late waves filling the board, overlapping zones, chain reactions, many deaths at once, support enemies, overlapping Gravity fields, elite formations, late bosses, a long full game) were run and compared with their baselines: ${summary.counts.pass} pass, ${summary.counts.warn} warn, ${summary.counts.fail} fail. Peaks and dropped effects are counted by the engine; timings are ratios to a calibration scenario run in the same process. Machine: ${o.machine}.`,
    command: o.command, engine: o.engine, config: o.config, seeds: o.seeds, runs: results.length, tables,
    notes: [
      'Timings on a shared machine are noisy: the ratio tolerances are generous, only a slowdown counts, and the raw milliseconds are shown but never judged.',
      'Memory is the process\'s heap (it includes the runner itself), sampled once a second of fight time; it warns at most.',
      'Hand-made enemies are not held by the enemy cap (450): the swarm scenario lets out exactly 450; the late-waves scenario fills the board through the campaign\'s own cap.',
    ],
    repro: repros(results, 'stress'),
    meta: { ms: o.ms, jobs: 1, cached: 0 },
  }, (t, c) => t.id === 'stress' && wall.has(c.key), ['timings']);
}

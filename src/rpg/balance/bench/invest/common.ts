// What the five INVEST benchmarks share (owner: INVEST): the runner they are handed, the arms of a comparison and
// their samples over seeds, cells with STATS' summaries, reproduction entries, and the BenchmarkResult itself.
//
// Browser-safe: a benchmark is a pure function of its options and of the results the runner hands back. The command
// passes RUNNER's runBatch (worker processes, cache); a test or the Balance Lab passes serialRunner (runScenario in
// this process). The same seeds give the same results, so the same BenchmarkResult and the same hash.
import type { BalanceConfig } from '../../config/types';
import { planBatch, type BatchJob } from '../../run/batch';
import { hashOf } from '../../run/hash';
import { runScenario } from '../../run/run';
import type { RunResult, TelemetryDetail } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import { scenarioHash } from '../../scenario/validate';
import { summarise, tInterval } from '../../stats';
import { BENCH_SCHEMA, type BenchCell, type BenchmarkResult, type BenchTable, type Repro } from '../types';
import { metricsOf, type RunMetrics } from './measure';

/** Runs a list of jobs and gives back one result per job, in the same order; throws when any run failed. */
export type Runner = (jobs: readonly BatchJob[], detail: TelemetryDetail) => Promise<RunResult[]>;

/** Runs every job here, one after the other (tests, the Balance Lab). */
export const serialRunner: Runner = async (jobs, detail) =>
  jobs.map((j) => runScenario(j.scenario, { seed: j.seed, config: j.config, detail }));

/** Options every INVEST benchmark takes. */
export interface CommonOptions {
  /** Seeds of every arm (the same seeds on every arm: comparisons are paired). Default 1, 2, 3. */
  seeds?: number[];
  /** A configuration (CONFIG's) to run under; null or absent: production. */
  config?: BalanceConfig | null;
  /** The small setting (a sample of the space, fewer situations). */
  quick?: boolean;
  /** The command line that made the result (written into it). */
  command?: string;
}

/** One arm of a comparison: a scenario (one defence in one situation) and what the row and column are. */
export interface Arm {
  /** Row and column (situation) it belongs to. */
  row: string;
  situation: string;
  scenario: BalanceScenario;
  /** Element points the key spends (the runner's own count includes the free root node). */
  elementPointsSpent?: number;
}

/** An arm with its runs, one per seed, in seed order. */
export interface Measured {
  arm: Arm;
  results: RunResult[];
  metrics: RunMetrics[];
  /** Indices into the benchmark's repro list (one per seed). */
  repro: number[];
}

/** Kind and id of a benchmark: where its files go (balance/out/bench/<kind>/<id>.json and <id>.scenarios.json). */
export function scenariosFile(kind: string, id: string): string {
  return `balance/out/bench/${kind}/${id}.scenarios.json`;
}

/** Lower-case letters, digits and '-' (a scenario id). */
export const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/** Runs every arm on every seed through the runner (one batch) and books the reproduction of each run. */
export async function measureArms(arms: readonly Arm[], o: CommonOptions, runner: Runner, detail: TelemetryDetail, book: ReproBook): Promise<Measured[]> {
  const seeds = o.seeds ?? [1, 2, 3];
  // one scenario object per distinct id (arms may share a scenario)
  const byId = new Map<string, BalanceScenario>();
  for (const a of arms) {
    const had = byId.get(a.scenario.id);
    if (had && scenarioHash(had) !== scenarioHash(a.scenario)) throw new Error(`two different scenarios share the id ${a.scenario.id}`);
    byId.set(a.scenario.id, a.scenario);
  }
  const unique = [...byId.values()];
  const jobs = planBatch(unique, seeds, [o.config ?? null]);
  const results = await runner(jobs, detail);
  if (results.length !== jobs.length) throw new Error(`the runner gave ${results.length} results for ${jobs.length} runs`);
  const at = new Map<string, RunResult[]>();
  jobs.forEach((j, i) => {
    const list = at.get(j.scenario.id) ?? [];
    list.push(results[i]);
    at.set(j.scenario.id, list);
  });
  return arms.map((arm) => {
    const rs = at.get(arm.scenario.id)!;
    return { arm, results: rs, metrics: rs.map(metricsOf), repro: rs.map((r) => book.add(arm.scenario, r)) };
  });
}

/** The reproduction list of a benchmark and the scenarios behind it. */
export class ReproBook {
  readonly list: Repro[] = [];
  readonly scenarios: Record<string, BalanceScenario> = {};
  private readonly index = new Map<string, number>();
  constructor(private readonly kind: string, private readonly id: string, private readonly configId: string) {}
  add(s: BalanceScenario, r: RunResult): number {
    const k = `${s.id}#${r.seed}`;
    const had = this.index.get(k);
    if (had !== undefined) return had;
    this.scenarios[s.id] = s;
    const cfg = this.configId === 'production' ? '' : ` --config=${this.configId}`;
    this.list.push({
      scenario: s.id, scenarioHash: r.scenario.hash, seed: r.seed, config: this.configId,
      command: `bun scripts/balance.ts simulate ${scenariosFile(this.kind, this.id)}#${s.id} --seed=${r.seed}${cfg}`,
      resultHash: r.hash,
    });
    this.index.set(k, this.list.length - 1);
    return this.list.length - 1;
  }
}

/** A cell of a sample: the mean, the sample size, a t interval (null below two values) and the spread. */
export function sampleCell(values: readonly number[], repro?: number[], digits = 4): BenchCell {
  const s = summarise(values, { percentiles: [] });
  const iv = values.length >= 2 && !s.constant ? tInterval(values, 0.95) : null;
  const r = (x: number | null | undefined) => (x === null || x === undefined ? null : round(x, digits));
  return {
    value: r(s.mean),
    n: s.n,
    low: iv ? r(iv.low) : s.constant ? r(s.mean) : null,
    high: iv ? r(iv.high) : s.constant ? r(s.mean) : null,
    sd: r(s.sd),
    ...(repro && repro.length ? { repro } : {}),
  };
}

/** Rounds to `digits` significant decimals (results stay short and stable). */
export function round(x: number, digits = 4): number {
  if (!Number.isFinite(x) || x === 0) return x;
  const p = Math.pow(10, Math.max(0, digits - Math.ceil(Math.log10(Math.abs(x)))));
  return Math.round(x * p) / p;
}

/** The mean of a metric over an arm's runs. */
export function meanOf(m: Measured, key: keyof RunMetrics): number {
  const v = m.metrics.map((x) => x[key] as number | null).filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}

/** A metric's values over an arm's runs (seed order). */
export function valuesOf(m: Measured, key: keyof RunMetrics): number[] {
  return m.metrics.map((x) => (x[key] as number | null) ?? 0);
}

/** Assembles the BenchmarkResult and its hash (everything but `hash` and `meta`). */
export function finish(parts: {
  kind: string; id: string; title: string; summary: string; command: string;
  measured: readonly Measured[]; seeds: number[]; tables: BenchTable[]; notes: string[]; book: ReproBook;
  configId: string;
}): BenchmarkResult {
  const first = parts.measured[0]?.results[0];
  const body: Omit<BenchmarkResult, 'hash'> = {
    schema: BENCH_SCHEMA,
    kind: parts.kind,
    id: parts.id,
    title: parts.title,
    summary: parts.summary,
    command: parts.command,
    engine: first?.engine ?? '',
    config: { id: parts.configId, hash: first?.config.hash ?? '' },
    seeds: parts.seeds,
    runs: parts.measured.reduce((a, m) => a + m.results.length, 0),
    tables: parts.tables,
    notes: parts.notes,
    scenarios: parts.book.scenarios,
    repro: parts.book.list,
  };
  return { ...body, hash: hashOf(body) };
}

/** A benchmark id from its kind's options (safe as a file name). */
export function benchId(parts: readonly (string | number | undefined | null | false)[]): string {
  return slug(parts.filter((x) => x !== undefined && x !== null && x !== false && x !== '').join('-')) || 'all';
}

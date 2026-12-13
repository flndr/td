// Small helpers PROGRESS's four benchmarks share to fill the one shape (../bench/types.ts): columns with their
// provenance, cells from STATS' summaries and comparisons, the result's hash. No arithmetic of means, intervals or
// verdicts of our own: those are STATS' (summarise, tInterval, comparePaired).
//
// Browser-safe.
import { BENCH_SCHEMA, type BenchCell, type BenchColumn, type BenchmarkResult, type Provenance, type Repro } from '../bench/types';
import { hashOf } from '../run/hash';
import type { RunResult } from '../run/types';
import type { BalanceScenario } from '../scenario/types';
import { comparePaired, summarise, tInterval } from '../stats';

export const col = (key: string, label: string, provenance: Provenance, unit = '', description?: string, higherIsBetter?: boolean): BenchColumn =>
  ({ key, label, unit, provenance, ...(description ? { description } : {}), ...(higherIsBetter === undefined ? {} : { higherIsBetter }) });

/** Two decimals, for sentences a person reads. */
export const r2 = (x: number): number => Math.round(x * 100) / 100;

/** Rounds for storage (six significant decimals, as the telemetry does): equal runs give equal text. */
export const r6 = (x: number): number => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : x);

/** A cell from a sample: the mean (or `stat`), n, the t interval of the mean and the spread (STATS). */
export function sampleCell(values: readonly number[], o: { stat?: 'mean' | 'median' | 'min' | 'max'; repro?: number[]; note?: string } = {}): BenchCell {
  if (!values.length) return { value: null, n: 0, note: o.note ?? 'no runs' };
  const s = summarise(values);
  const stat = o.stat ?? 'mean';
  const v = s[stat];
  // the mean: STATS' t interval; a median, lowest or highest: the range of the sample (lowest to highest)
  const iv = stat === 'mean' && values.length >= 2 ? tInterval(values) : null;
  const lh = iv ? { low: iv.low === null ? null : r6(iv.low), high: iv.high === null ? null : r6(iv.high) }
    : values.length >= 2 ? { low: r6(s.min!), high: r6(s.max!) } : {};
  return {
    value: v === null ? null : r6(v), n: s.n,
    ...lh,
    sd: s.sd === null ? null : r6(s.sd),
    ...(o.repro?.length ? { repro: o.repro } : {}),
    ...(o.note ? { note: o.note } : {}),
  };
}

/** A paired comparison A - B over the same seeds (STATS comparePaired) as a cell: the mean difference, its interval
 *  and the verdict word. One pair gives the difference with 'too-few-samples'. */
export function pairedCell(a: readonly number[], b: readonly number[], o: { repro?: number[]; minDifference?: number } = {}): BenchCell {
  if (!a.length || a.length !== b.length) return { value: null, n: 0, note: 'no paired runs' };
  const c = comparePaired(a, b, { minDifference: o.minDifference ?? 0 });
  return {
    value: c.difference === null ? null : r6(c.difference), n: a.length,
    low: c.interval.low === null ? null : r6(c.interval.low), high: c.interval.high === null ? null : r6(c.interval.high),
    sd: c.differences?.sd === null || c.differences?.sd === undefined ? null : r6(c.differences.sd),
    verdict: c.verdict,
    ...(o.repro?.length ? { repro: o.repro } : {}),
  };
}

/** Collects reproduction lines; returns the index of each (one per run). */
export class ReproList {
  readonly list: Repro[] = [];
  private readonly index = new Map<string, number>();
  constructor(private readonly configId: string, private readonly commandOf: (scenarioKey: string, seed: number) => string) {}
  add(scenarioKey: string, r: RunResult): number {
    const k = `${scenarioKey}|${r.seed}`;
    const i = this.index.get(k);
    if (i !== undefined) return i;
    this.list.push({ scenario: scenarioKey, scenarioHash: r.scenario.hash, seed: r.seed, config: this.configId, command: this.commandOf(scenarioKey, r.seed), resultHash: r.hash });
    this.index.set(k, this.list.length - 1);
    return this.list.length - 1;
  }
}

/** The command that repeats one inline scenario: the benchmark writes its scenarios into the result, and
 *  `balance simulate <file>#<key>` runs one of them (the file is the benchmark's JSON, rewritten as a scenario list
 *  by `--scenarios`; see PROGRESS.md). */
export const simulateCommand = (benchFile: string, key: string, seed: number, config: string): string =>
  `bun scripts/balance.ts simulate ${benchFile.replace(/\.json$/, '.scenarios.json')}#${key} --seed=${seed}${config !== 'production' ? ` --config=${config}` : ''}`;

/** Fills the hash (everything but `hash` and `meta`, canonical JSON). */
export function finish(body: Omit<BenchmarkResult, 'hash' | 'schema'>, meta?: BenchmarkResult['meta']): BenchmarkResult {
  const full = { schema: BENCH_SCHEMA, ...body } as Omit<BenchmarkResult, 'hash'>;
  const hash = hashOf(full);
  return { ...full, hash, ...(meta ? { meta } : {}) };
}

/** Scenarios by key, for BenchmarkResult.scenarios. */
export type ScenarioMap = Record<string, BalanceScenario>;

/** Threat share eliminated (0..1) of a run; 1 when nothing came. */
export const shareEliminated = (r: RunResult): number => (r.outcome.threat.introduced > 0 ? r.outcome.threat.eliminated / r.outcome.threat.introduced : 1);

/** The mean share of the lane an enemy walked before it died or escaped (0..1), weighted by bodies, from the
 *  telemetry's per enemy kind averages (ENGINE: tiles walked, pushes and pulls not counted). null without telemetry. */
export function laneWalked(r: RunResult, laneTiles: number): number | null {
  const en = r.telemetry?.enemies;
  if (!en) return null;
  let bodies = 0, tiles = 0;
  for (const k of Object.values(en)) { bodies += k.spawned; tiles += k.distance * k.spawned; }
  return bodies > 0 ? Math.min(1, tiles / bodies / laneTiles) : 0;
}

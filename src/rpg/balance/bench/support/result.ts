// Helpers that turn runs and STATS' comparisons into the one benchmark shape (src/rpg/balance/bench/types.ts).
// Owner: SUPPORT. Browser-safe. No arithmetic of means, intervals or verdicts here: those come from STATS.
import { hashOf } from '../../run/hash';
import type { RunResult } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import { scenarioHash } from '../../scenario/validate';
import { summarise } from '../../stats';
import type { Comparison, Interaction } from '../../stats/types';
import { BENCH_SCHEMA, type BenchCell, type BenchmarkResult, type Repro } from '../types';

/** Rounds for storage (six significant decimals are more than any run gives; keeps the JSON short and stable). */
export const r4 = (x: number | null | undefined): number | null => (x === null || x === undefined || !Number.isFinite(x) ? null : Math.round(x * 1e4) / 1e4);

/** A cell of a measured sample (its mean, with its t interval and spread from STATS). */
export function sampleCell(values: readonly number[], repro?: number[]): BenchCell {
  const s = summarise(values, { percentiles: [] });
  return { value: r4(s.mean), n: s.n, sd: r4(s.sd), ...(repro ? { repro } : {}) };
}

/** A cell of a paired comparison (A minus B): the difference, its interval, the verdict word. */
export function comparisonCell(c: Comparison, repro?: number[]): BenchCell {
  return {
    value: r4(c.difference), n: c.differences?.n ?? c.a.n, low: r4(c.interval.low), high: r4(c.interval.high), sd: r4(c.differences?.sd ?? null),
    verdict: c.verdict, ...(c.verdict === 'too-few-samples' ? { note: c.reason } : {}), ...(repro ? { repro } : {}),
  };
}

/** A cell of an interaction (11.5): the value, its interval, the verdict word. */
export function interactionCell(i: Interaction, repro?: number[]): BenchCell {
  return { value: r4(i.value), low: r4(i.interval.low), high: r4(i.interval.high), sd: null, verdict: i.verdict, note: i.reason, ...(repro ? { repro } : {}) };
}

/** Collects the scenarios and reproduction lines of a benchmark. */
export class ReproBook {
  readonly repro: Repro[] = [];
  readonly scenarios: Record<string, BalanceScenario> = {};
  private readonly at = new Map<string, number>();
  constructor(private readonly file: string, private readonly config: string) {}

  /** The index of the repro line of this run (added the first time). */
  add(s: BalanceScenario, r: RunResult): number {
    const key = `${s.id}#${r.seed}`;
    const have = this.at.get(key);
    if (have !== undefined) return have;
    this.scenarios[s.id] = s;
    const i = this.repro.length;
    this.repro.push({
      scenario: s.id, scenarioHash: scenarioHash(s), seed: r.seed, config: this.config, resultHash: r.hash,
      command: `bun scripts/balance.ts simulate ${this.file}#${s.id} --seed=${r.seed}${this.config !== 'production' ? ` --config=${this.config}` : ''} --detail=full`,
    });
    this.at.set(key, i);
    return i;
  }
}

/** Where a benchmark's scenarios are written beside it, so that `simulate <file>#<id>` repeats any run. */
export const scenariosFile = (kind: string, id: string): string => `balance/out/bench/${kind}/${id}.scenarios.json`;

/** Finishes a result: schema, engine and configuration from the runs, and the hash of everything but meta. */
export function finishResult(r: Omit<BenchmarkResult, 'schema' | 'hash' | 'engine' | 'config'>, runs: readonly RunResult[]): BenchmarkResult {
  const first = runs[0];
  const engine = first?.engine ?? '';
  const config = first ? { id: first.config.id, hash: first.config.hash } : { id: 'production', hash: '' };
  const body = { schema: BENCH_SCHEMA, ...r, engine, config };
  return { ...body, hash: hashOf(body) } as BenchmarkResult;
}

/** The plain words of a verdict for a summary line. */
export function verdictWords(v: string | undefined): string {
  switch (v) {
    case 'clearly-higher': return 'clearly higher';
    case 'clearly-lower': return 'clearly lower';
    case 'no-clear-difference': return 'no clear difference';
    case 'too-few-samples': return 'too few samples';
    case 'synergy': return 'synergy';
    case 'interference': return 'interference';
    case 'no-clear-interaction': return 'no clear interaction';
    default: return v ?? '';
  }
}

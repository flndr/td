// Production against a candidate over the same seeds (owner: LAB). The figures are SUPPORT's performance figures of
// one run (bench/support/metrics.ts METRICS, metricOf: read from the result, never computed by the lab) and the
// comparison is STATS' paired comparison (comparePaired). The lab adds no arithmetic of its own.
// Browser-safe.
import { METRICS, METRIC_IDS, metricOf } from '../../bench/support/metrics';
import type { MetricDef, MetricId } from '../../bench/support/types';
import type { RunResult } from '../../run/types';
import { comparePaired } from '../../stats/compare';
import type { Comparison } from '../../stats/types';

export interface PairedFigure {
  metric: MetricDef;
  /** Per seed: candidate and production. */
  seeds: number[];
  candidate: number[];
  production: number[];
  /** STATS' paired comparison, candidate (A) against production (B). */
  comparison: Comparison;
}

/** Every SUPPORT figure that the runs carry, compared seed by seed. Seeds present on one side only are left out. */
export function pairedFigures(production: readonly RunResult[], candidate: readonly RunResult[]): PairedFigure[] {
  const bySeed = new Map(production.map((r) => [r.seed, r]));
  const pairs = candidate.filter((r) => bySeed.has(r.seed)).map((r) => ({ seed: r.seed, a: r, b: bySeed.get(r.seed)! }));
  const out: PairedFigure[] = [];
  for (const id of METRIC_IDS as MetricId[]) {
    if (id === 'walked' && pairs.some((p) => !p.a.telemetry || !p.b.telemetry)) continue;
    const a = pairs.map((p) => metricOf(p.a, id));
    const b = pairs.map((p) => metricOf(p.b, id));
    out.push({ metric: METRICS[id], seeds: pairs.map((p) => p.seed), candidate: a, production: b, comparison: comparePaired(a, b) });
  }
  return out;
}

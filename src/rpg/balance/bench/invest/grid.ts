// Rows of builds against columns of situations (owner: INVEST): the arms of such a grid, per-seed averages over a set
// of situations (so comparisons stay paired by seed), and the cells of the situation columns.
//
// Browser-safe.
import type { BenchCell, BenchColumn, BenchValue } from '../types';
import { comparePaired, relativeEffectiveness } from '../../stats';
import type { Comparison } from '../../stats/types';
import { round, sampleCell, slug, type Arm, type Measured } from './common';
import type { RunMetrics } from './measure';
import { situation, situationScenario } from './palette';

/** One row of a grid: a build at a level, with the situations it is meant for. */
export interface GridRow {
  row: string;
  label: string;
  group: string;
  key: string;
  level: number;
  /** Situations the build is meant for (our reading of the game's chips: a hypothesis). */
  intended: string[];
  elementPointsSpent?: number;
  /** Extra cells (text or numbers) shown before the measured ones. */
  extra?: Record<string, BenchValue>;
}

/** The arms of a grid: every row in every situation, one tower at the row's level, enemies of `wave`. */
export function gridArms(prefix: string, rows: readonly GridRow[], situations: readonly string[], wave: number): Arm[] {
  const arms: Arm[] = [];
  for (const r of rows) for (const sid of situations) {
    const sit = situation(sid);
    const id = slug(`${prefix}-${r.row}-${sid}`);
    arms.push({
      row: r.row, situation: sid, elementPointsSpent: r.elementPointsSpent,
      scenario: situationScenario(id, sit, wave, [{ build: r.key, level: r.level }], `INVEST: ${r.label} (${r.key}) at level ${r.level} against ${sit.label} of wave ${wave}.`),
    });
  }
  return arms;
}

/** Measured arms by row and situation. */
export class Grid {
  private readonly at = new Map<string, Measured>();
  constructor(readonly measured: readonly Measured[]) {
    for (const m of measured) this.at.set(`${m.arm.row}|${m.arm.situation}`, m);
  }
  get(row: string, sit: string): Measured | undefined { return this.at.get(`${row}|${sit}`); }
  /** One value per seed: the mean of `metric` over the given situations (missing ones left out). */
  perSeed(row: string, sits: readonly string[], metric: keyof RunMetrics): number[] {
    const ms = sits.map((s) => this.get(row, s)).filter((m): m is Measured => !!m);
    if (!ms.length) return [];
    const n = Math.min(...ms.map((m) => m.metrics.length));
    return Array.from({ length: n }, (_, i) => ms.reduce((a, m) => a + ((m.metrics[i][metric] as number | null) ?? 0), 0) / ms.length);
  }
  /** Repro indices of a row over situations. */
  repro(row: string, sits: readonly string[]): number[] {
    return sits.flatMap((s) => this.get(row, s)?.repro ?? []);
  }
  /** A cell of the mean of a metric over situations, per seed. */
  cell(row: string, sits: readonly string[], metric: keyof RunMetrics, digits = 4): BenchCell {
    const v = this.perSeed(row, sits, metric);
    if (!v.length) return { value: null, note: 'not run in this setting' };
    return sampleCell(v, this.repro(row, sits), digits);
  }
  /** Paired comparison of two rows over situations (per-seed means), A minus B. */
  compare(a: string, b: string, sits: readonly string[], metric: keyof RunMetrics, minDifference = 0): Comparison | null {
    const x = this.perSeed(a, sits, metric), y = this.perSeed(b, sits, metric);
    if (!x.length || !y.length) return null;
    return comparePaired(x, y, { minDifference });
  }
}

/** A comparison as a cell: the difference, its interval, the verdict word. */
export function comparisonCell(c: Comparison | null, repro?: number[]): BenchCell {
  if (!c) return { value: null, note: 'nothing to compare in this setting' };
  return {
    value: c.difference === null ? null : round(c.difference),
    n: c.a.n,
    low: c.interval.low === null ? null : round(c.interval.low),
    high: c.interval.high === null ? null : round(c.interval.high),
    verdict: c.verdict,
    note: c.reason,
    ...(repro && repro.length ? { repro } : {}),
  };
}

/** One column per situation of a metric. */
export function situationColumns(sits: readonly string[], metric: string, unit: string, provenance: BenchColumn['provenance'], what: string): BenchColumn[] {
  return sits.map((s) => ({ key: `${metric}:${s}`, label: `${s}`, unit, provenance, higherIsBetter: metric !== 'escaped', description: `${what} against ${situation(s).label}.` }));
}

/** Intended and unrelated situations of a row within the situations that were run. */
export function splitSituations(row: GridRow, sits: readonly string[]): { intended: string[]; unrelated: string[] } {
  const intended = row.intended.filter((s) => sits.includes(s));
  return { intended, unrelated: sits.filter((s) => !row.intended.includes(s)) };
}

/** Relative effectiveness of a row against the median of comparable rows (STATS relativeEffectiveness), seed by seed
 *  over the mean threat share of `sits`, as a sample cell (unit x: 1 is the median). Seeds where the median is zero
 *  give no ratio and are left out (the note says how many). */
export function relativeCell(grid: Grid, row: string, comparables: readonly string[], sits: readonly string[]): BenchCell {
  const own = grid.perSeed(row, sits, 'threatShare');
  if (!own.length) return { value: null, note: 'not run in this setting' };
  const others = comparables.map((c) => grid.perSeed(c, sits, 'threatShare')).filter((v) => v.length);
  const vals: number[] = [];
  let refused = '';
  own.forEach((v, i) => {
    const re = relativeEffectiveness(v, others.map((o) => o[i]).filter((x) => x !== undefined));
    if (re.ratio.ok) vals.push(re.ratio.value); else refused = re.ratio.message;
  });
  if (!vals.length) return { value: null, note: refused || 'no ratio' };
  const c = sampleCell(vals, grid.repro(row, sits));
  if (vals.length < own.length) c.note = `${own.length - vals.length} seed(s) without a ratio: ${refused}`;
  return c;
}

/** One relative column per situation (unit x), with the reading in its description. */
export function relativeColumns(sits: readonly string[], what: string): BenchColumn[] {
  return sits.map((s) => ({ key: `rel:${s}`, label: `rel ${s}`, unit: 'x', provenance: 'derived', higherIsBetter: true, description: `Threat share against ${situation(s).label} over the median share of ${what} in the same situation (STATS relativeEffectiveness, seed by seed; 1 is the median). Whether this situation is the row's intended one or an unrelated one is in its relIntended and relUnrelated columns.` }));
}

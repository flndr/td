// Reading benchmark cells for the rules (FINDINGS): a cell in its full form, its number, its interval at the level
// a rule asks for, its grade, the columns a rule wants by meaning. No arithmetic of means or intervals of our own:
// the intervals are the benchmarks' (STATS'), only widened to a stricter level when a rule makes many comparisons.
// Browser-safe.
import type { BenchCell, BenchColumn, BenchRow, BenchTable, BenchValue, BenchmarkResult } from '../bench/types';
import { normalQuantile, studentTQuantile } from '../stats';
import type { Grade } from '../targets/types';
import type { FindingConfidence } from './types';

/** Any cell in its full form. */
export function full(v: BenchValue | undefined): BenchCell {
  if (v === null || v === undefined) return { value: null };
  if (typeof v === 'object') return v;
  return { value: v };
}

/** A cell's number, or null (text, null, not finite). */
export function num(v: BenchValue | undefined): number | null {
  const c = full(v);
  return typeof c.value === 'number' && Number.isFinite(c.value) ? c.value : null;
}

const norm = (s: string): string => s.toLowerCase().replace(/[-_\s]/g, '');

/** Does the column's key mean one of `aliases`? (No case, '-', '_' or spaces.) */
export function isCol(col: BenchColumn, aliases: readonly string[]): boolean {
  const k = norm(col.key);
  return aliases.some((a) => norm(a) === k);
}

/** The first column of the table with one of these meanings. */
export function findCol(table: BenchTable, aliases: readonly string[]): BenchColumn | undefined {
  for (const a of aliases) {
    const c = table.columns.find((col) => norm(col.key) === norm(a));
    if (c) return c;
  }
  return undefined;
}

/** A share or a ratio in plain units: '%' columns are divided by 100. */
export function scaleOf(col: BenchColumn): number {
  return col.unit === '%' ? 0.01 : 1;
}

/** Results of one kind or of a kind prefix ('matrix.' for all of MATRIX's). */
export function ofKind(results: readonly BenchmarkResult[], kinds: readonly string[]): BenchmarkResult[] {
  return results.filter((r) => kinds.some((k) => (k.endsWith('.') ? r.kind.startsWith(k) : r.kind === k)));
}

/** Grades from the owner's legend or the bands' names; null when the text is no grade. */
export function gradeOf(v: unknown): Grade | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase();
  if (t === '++' || t === '+' || t === '~' || t === '-') return t as Grade;
  // MATRIX's open ends: above the strong band, under the weak band
  if (t === '>++') return '++';
  if (t === '<-') return '-';
  if (/concern/.test(t)) return null;
  if (/strong/.test(t)) return '++';
  if (/effective/.test(t)) return '+';
  if (/situational/.test(t)) return '~';
  if (/weak/.test(t)) return '-';
  return null;
}
/** Rank of a grade, higher is stronger: ++ 3, + 2, ~ 1, - 0. */
export const gradeRank = (g: Grade): number => ['-', '~', '+', '++'].indexOf(g);

/** The grade of a relative effectiveness by the section 13 bands (below the weak band also '-'; the gap between
 *  180 and 200% counts as '++'). */
export function gradeOfRatio(x: number, bands: { strong: number; effective: number; situational: number }): Grade {
  return x >= bands.strong ? '++' : x >= bands.effective ? '+' : x >= bands.situational ? '~' : '-';
}

/** A figure with its interval at a level, and what the interval rests on. */
export interface Judged {
  value: number;
  low: number;
  high: number;
  n: number | null;
  basis: FindingConfidence['basis'];
  level: number | null;
}

/** STATS' verdicts that mean "the runs cannot tell": such a cell is never the ground of a finding. */
export const isNoise = (c: BenchCell): boolean => c.verdict === 'no-clear-difference' || c.verdict === 'too-few-samples';

/**
 * A cell's value with its interval at `level`, scaled by `scale` (for '%' columns). The cell's own interval is taken
 * as given at `base` level (the benchmarks' 0.95) and widened to `level` when that is stricter: by the ratio of
 * Student's t quantiles when n is known, of normal quantiles otherwise. From sd and n alone, the t interval. An
 * interval of zero width, or a spread of zero over several runs, is 'exact' (every seed gave the same). A figure with
 * no interval and no spread (one run included: the fight has randomness) is 'no-spread'. Null: no number, or too
 * few runs (the cell's verdict says so, or n below `minSamples` with an interval).
 */
export function judge(v: BenchValue | undefined, opts: { level: number; base: number; minSamples: number; scale?: number }): Judged | null {
  const c = full(v);
  const x = num(c);
  if (x === null) return null;
  if (c.verdict === 'too-few-samples') return null;
  const s = opts.scale ?? 1;
  const n = typeof c.n === 'number' ? c.n : null;
  const q = (level: number) => (n !== null && n >= 2 ? studentTQuantile((1 + level) / 2, n - 1) : normalQuantile((1 + level) / 2));
  if (typeof c.low === 'number' && typeof c.high === 'number' && Number.isFinite(c.low) && Number.isFinite(c.high)) {
    if (n !== null && n > 1 && n < opts.minSamples) return null;
    const widen = opts.level > opts.base ? q(opts.level) / q(opts.base) : 1;
    const lo = x - (x - c.low) * widen, hi = x + (c.high - x) * widen;
    const exact = c.low === c.high;
    return { value: x * s, low: lo * s, high: hi * s, n, basis: exact ? 'exact' : 'interval', level: exact ? null : opts.level };
  }
  if (typeof c.sd === 'number' && n !== null && n >= 2) {
    if (n < opts.minSamples) return null;
    const h = q(opts.level) * c.sd / Math.sqrt(n);
    return { value: x * s, low: (x - h) * s, high: (x + h) * s, n, basis: c.sd === 0 ? 'exact' : 'interval', level: c.sd === 0 ? null : opts.level };
  }
  // one run of a fight with randomness (crits, spreads) says nothing about the noise: 'no-spread', never 'exact'
  return { value: x * s, low: x * s, high: x * s, n, basis: 'no-spread', level: null };
}

/** The confidence of a finding from the figures it rests on (the weakest decides). */
export function confidenceOf(js: readonly (Judged | null | undefined)[], extra?: string): FindingConfidence {
  const list = js.filter((j): j is Judged => !!j);
  const order: FindingConfidence['basis'][] = ['no-spread', 'interval', 'verdict', 'exact', 'source'];
  const basis = list.length ? list.map((j) => j.basis).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0] : 'source';
  const ns = list.map((j) => j.n).filter((n): n is number => n !== null);
  const n = ns.length ? Math.min(...ns) : null;
  const level = list.find((j) => j.level !== null)?.level ?? null;
  const pct = level === null ? '' : `${Math.round(level * 1000) / 10}%`;
  const text = basis === 'interval' ? `The ${pct} intervals of the figures clear the threshold${n === null ? '' : ` (${n} runs at the fewest)`}.`
    : basis === 'exact' ? 'One exact run, or every seed gave the same figure: no noise to allow for.'
    : basis === 'no-spread' ? `The benchmark gave no interval or spread for this figure${n === 1 ? ' (one run)' : ''}, so the noise is unknown: run more seeds.`
    : basis === 'verdict' ? 'The benchmark\'s own comparison is clear.'
    : 'Read from the data and the documents, not measured.';
  return { basis, level, n, text: extra ? `${text} ${extra}` : text };
}

/** A build key or a row with a form, a second weapon or an element: a specialised build. */
export function isSpecialised(row: BenchRow): boolean {
  // MATRIX writes its plain rows as ranks keys too (`gunner/ranks/root@20`, group 'level 20 plain'): a ranks key
  // alone says nothing, the group does
  return /\/(spec|hyb)\//.test(row.key) || /\bel:/.test(row.key) || /\b(form|hybrid|keystone)\b/.test(row.group ?? '');
}

/** The wave number of a row (the last number in its key, then its label), or null. */
export function waveOf(row: BenchRow): number | null {
  const m = /(\d+)(?!.*\d)/.exec(row.key) ?? /(\d+)(?!.*\d)/.exec(row.label);
  return m ? Number(m[1]) : null;
}

/** Is the row a boss wave (by its key, label or group)? */
export const isBoss = (row: BenchRow): boolean =>
  /boss/i.test(`${row.key} ${row.label} ${row.group ?? ''}`) || ['kind', 'gameKind'].some((k) => full(row.cells[k]).value === 'boss');

/** Rounding for the plain sentences. */
export function show(x: number | null | undefined, unit = ''): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return 'no value';
  const a = Math.abs(x);
  const t = Number.isInteger(x) ? String(x) : a >= 100 ? x.toFixed(0) : a >= 10 ? x.toFixed(1) : a >= 1 ? x.toFixed(2) : x.toPrecision(2);
  return unit === '%' ? `${t}%` : unit ? `${t} ${unit}` : t;
}
/** A ratio as a percentage for the sentences ("142%"). */
export const pct = (x: number): string => `${Math.round(x * 100)}%`;

/**
 * Summaries of one sample and confidence intervals of its mean.
 *
 * Assumptions: values are finite numbers (NaN and infinity throw a RangeError naming the function, because
 * they are a bug upstream, not a measurement). The order of values does not matter. Percentiles use one
 * definition only, `linear` (see `PercentileMethod`).
 */
import { normalQuantile, studentTQuantile } from './numeric';
import { createRng } from './random';
import type { Interval, IntervalOptions, Rng, Summary, SummaryOptions } from './types';

export const DEFAULT_PERCENTILES: readonly number[] = [5, 25, 75, 95];
export const DEFAULT_LEVEL = 0.95;
export const DEFAULT_RESAMPLES = 2000;
export const DEFAULT_SEED = 1;

/** Throws a RangeError if a value is NaN or infinite. */
export function assertFinite(values: readonly number[], where: string): void {
  for (let i = 0; i < values.length; i++) {
    if (!Number.isFinite(values[i])) throw new RangeError(`${where}: value ${i} is ${values[i]}, not a finite number`);
  }
}

export function checkLevel(level: number, where: string): void {
  if (!(level > 0 && level < 1)) throw new RangeError(`${where}: level must be between 0 and 1, got ${level}`);
}

/** Arithmetic mean; `null` for an empty sample. */
export function mean(values: readonly number[]): number | null {
  assertFinite(values, 'mean');
  if (values.length === 0) return null;
  let s = 0;
  for (const v of values) s += v;
  return s / values.length;
}

/** Sample variance (divisor n - 1, two-pass); `null` when n < 2. */
export function variance(values: readonly number[]): number | null {
  const m = mean(values);
  if (m === null || values.length < 2) return null;
  let ss = 0;
  for (const v of values) ss += (v - m) * (v - m);
  return ss / (values.length - 1);
}

/** Sample standard deviation (divisor n - 1); `null` when n < 2. */
export function standardDeviation(values: readonly number[]): number | null {
  const v = variance(values);
  return v === null ? null : Math.sqrt(v);
}

/** Percentile of an already sorted sample, `p` from 0 to 100, linear definition. Assumes a non-empty sorted array. */
export function percentileSorted(sorted: readonly number[], p: number): number {
  if (!(p >= 0 && p <= 100)) throw new RangeError(`percentile: p must be between 0 and 100, got ${p}`);
  const n = sorted.length;
  if (n === 1) return sorted[0];
  const h = ((n - 1) * p) / 100;
  const lo = Math.floor(h);
  const hi = Math.min(lo + 1, n - 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

function sortedCopy(values: readonly number[]): number[] {
  return values.slice().sort((x, y) => x - y);
}

/** Percentile, `p` from 0 to 100 (50 is the median), linear definition; `null` for an empty sample. */
export function percentile(values: readonly number[], p: number): number | null {
  assertFinite(values, 'percentile');
  if (values.length === 0) return null;
  return percentileSorted(sortedCopy(values), p);
}

/** Median (the 50th percentile; the mean of the two middle values when n is even); `null` when empty. */
export function median(values: readonly number[]): number | null {
  return percentile(values, 50);
}

/** The key under which a percentile appears in `Summary.percentiles`: `p5`, `p97.5` ... */
export function percentileKey(p: number): string {
  return `p${p}`;
}

/** Build a Summary from a sorted copy and exact moments (shared with the streaming accumulator). */
export function summaryFrom(
  sorted: readonly number[],
  n: number,
  m: number | null,
  varianceValue: number | null,
  min: number | null,
  max: number | null,
  sum: number,
  options: SummaryOptions | undefined,
): Summary {
  const ps = options?.percentiles ?? DEFAULT_PERCENTILES;
  const percentiles: Record<string, number> = {};
  if (sorted.length > 0) for (const p of ps) percentiles[percentileKey(p)] = percentileSorted(sorted, p);
  const sd = varianceValue === null ? null : Math.sqrt(varianceValue);
  return {
    n,
    mean: m,
    median: sorted.length > 0 ? percentileSorted(sorted, 50) : null,
    min,
    max,
    sum,
    sd,
    variance: varianceValue,
    standardError: sd === null ? null : sd / Math.sqrt(n),
    cv: sd === null || m === null || m === 0 ? null : sd / Math.abs(m),
    percentiles,
    percentileMethod: 'linear',
    constant: n > 0 && min === max,
  };
}

/** Mean, median, minimum, maximum, standard deviation, standard error, percentiles and sample size. */
export function summarise(values: readonly number[], options?: SummaryOptions): Summary {
  assertFinite(values, 'summarise');
  const sorted = sortedCopy(values);
  const n = values.length;
  let sum = 0;
  for (const v of values) sum += v;
  const m = n > 0 ? sum / n : null;
  return summaryFrom(sorted, n, m, variance(values), n > 0 ? sorted[0] : null, n > 0 ? sorted[n - 1] : null, sum, options);
}

/** An interval with no ends, and the reason in plain words. */
export function noInterval(level: number, estimate: number | null, reason: string): Interval {
  return { method: 'none', level, low: null, high: null, estimate, reason };
}

/**
 * Student's t interval of the mean: mean plus or minus t(level, n - 1) * sd / sqrt(n). Assumes the runs are
 * independent and the mean is roughly normal (true for a dozen seeds unless the figure has rare huge values).
 */
export function tInterval(values: readonly number[], level = DEFAULT_LEVEL): Interval {
  checkLevel(level, 'tInterval');
  const s = summarise(values, { percentiles: [] });
  if (s.n < 2 || s.standardError === null)
    return noInterval(level, s.mean, `${s.n} value${s.n === 1 ? '' : 's'}: an interval needs at least 2`);
  const t = studentTQuantile(1 - (1 - level) / 2, s.n - 1);
  const half = t * s.standardError;
  return { method: 't', level, low: s.mean! - half, high: s.mean! + half, estimate: s.mean, df: s.n - 1, reason: 'Student t interval of the mean; assumes independent runs and a roughly normal mean' };
}

/** Normal approximation of the mean's interval: mean plus or minus z(level) * sd / sqrt(n). For large samples (n of 30 or more). */
export function normalInterval(values: readonly number[], level = DEFAULT_LEVEL): Interval {
  checkLevel(level, 'normalInterval');
  const s = summarise(values, { percentiles: [] });
  if (s.n < 2 || s.standardError === null)
    return noInterval(level, s.mean, `${s.n} value${s.n === 1 ? '' : 's'}: an interval needs at least 2`);
  const half = normalQuantile(1 - (1 - level) / 2) * s.standardError;
  return { method: 'normal', level, low: s.mean! - half, high: s.mean! + half, estimate: s.mean, reason: 'normal approximation of the mean; fine from about 30 runs' };
}

/** Run `resamples` bootstrap draws of a statistic and return the percentile interval (internal helper). */
export function bootstrapFromDraws(
  estimate: number,
  level: number,
  resamples: number,
  seed: number,
  draw: (rng: Rng) => number,
  reason: string,
): Interval {
  if (!(Number.isInteger(resamples) && resamples >= 100)) throw new RangeError(`bootstrap: resamples must be a whole number of at least 100, got ${resamples}`);
  const rng = createRng(seed);
  const stats: number[] = [];
  for (let r = 0; r < resamples; r++) {
    const v = draw(rng);
    if (Number.isFinite(v)) stats.push(v);
  }
  if (stats.length < resamples / 2) return noInterval(level, estimate, 'bootstrap: the statistic was undefined in most resamples');
  stats.sort((x, y) => x - y);
  const tail = ((1 - level) / 2) * 100;
  return {
    method: 'bootstrap-percentile',
    level,
    low: percentileSorted(stats, tail),
    high: percentileSorted(stats, 100 - tail),
    estimate,
    resamples,
    seed,
    reason,
  };
}

/**
 * Seeded bootstrap interval (percentile method) of any statistic of one sample, the mean by default. Makes no
 * assumption of normality, but needs some values to resample (fewer than about 8 gives intervals that are too
 * narrow). The same seed gives the same interval.
 */
export function bootstrapInterval(
  values: readonly number[],
  options: { level?: number; resamples?: number; seed?: number; statistic?: (sample: readonly number[]) => number } = {},
): Interval {
  const level = options.level ?? DEFAULT_LEVEL;
  checkLevel(level, 'bootstrapInterval');
  assertFinite(values, 'bootstrapInterval');
  const statistic = options.statistic ?? ((xs: readonly number[]) => mean(xs) ?? NaN);
  const n = values.length;
  const estimate = n > 0 ? statistic(values) : null;
  if (n < 2 || estimate === null) return noInterval(level, estimate, `${n} value${n === 1 ? '' : 's'}: a bootstrap needs at least 2`);
  const buf = new Array<number>(n);
  return bootstrapFromDraws(
    estimate,
    level,
    options.resamples ?? DEFAULT_RESAMPLES,
    options.seed ?? DEFAULT_SEED,
    (rng) => {
      for (let i = 0; i < n; i++) buf[i] = values[rng.int(n)];
      return statistic(buf);
    },
    'bootstrap percentile interval; no assumption of normality, too narrow below about 8 runs',
  );
}

/** Confidence interval of the mean by the chosen method (`t` by default, `normal` or `bootstrap`). The method is named in the result. */
export function confidenceInterval(values: readonly number[], options: IntervalOptions = {}): Interval {
  const level = options.level ?? DEFAULT_LEVEL;
  switch (options.method ?? 't') {
    case 't':
      return tInterval(values, level);
    case 'normal':
      return normalInterval(values, level);
    case 'bootstrap':
      return bootstrapInterval(values, { level, resamples: options.resamples, seed: options.seed });
  }
}

/**
 * Ratios that refuse a zero or insignificant reference (owner's brief section 13: "avoid using ratios where the
 * reference performance is zero or statistically insignificant"), relative effectiveness against the median of
 * comparable builds, and classification into bands passed in as data.
 *
 * A refused ratio is `{ ok: false, value: null, reason, message }`, never Infinity or a wild number.
 */
import { checkLevel, DEFAULT_LEVEL, DEFAULT_RESAMPLES, DEFAULT_SEED, bootstrapFromDraws, median, noInterval, summarise, tInterval } from './summary';
import type { Band, BandClassification, Interval, NoRatioReason, RatioOptions, RatioResult, RelativeEffectiveness, SampleRatioOptions } from './types';

/** A refused ratio with its reason. */
export function noRatio(reason: NoRatioReason, message: string, numerator: number | null, reference: number | null): RatioResult {
  return { ok: false, value: null, reason, message, numerator, reference };
}

/**
 * numerator / reference for two plain numbers. Refuses a non-finite input, a negative reference (unless
 * `allowNegative`) and a reference whose size is at or below `minReference` (default 0, so only exactly 0).
 * Assumes both numbers are exact (one deterministic run, or already averaged and judged by the caller).
 */
export function ratio(numerator: number, reference: number, options: RatioOptions = {}): RatioResult {
  const minReference = options.minReference ?? 0;
  if (!Number.isFinite(numerator) || !Number.isFinite(reference))
    return noRatio('not-finite', `no ratio: ${numerator} over ${reference} is not a pair of finite numbers`, Number.isFinite(numerator) ? numerator : null, Number.isFinite(reference) ? reference : null);
  if (reference < 0 && !options.allowNegative)
    return noRatio('negative-reference', `no ratio: the reference ${reference} is negative`, numerator, reference);
  if (Math.abs(reference) <= minReference)
    return noRatio('zero-reference', `no ratio: the reference ${reference} is ${minReference > 0 ? `at or below ${minReference}` : 'zero'}`, numerator, reference);
  return { ok: true, value: numerator / reference, numerator, reference };
}

/**
 * mean(numerator) / mean(reference) for two samples, with a bootstrap interval of the ratio. Refuses the
 * ratio when the reference is not clearly above `minReference`: its t interval (at `level`) must lie wholly
 * above it. With `paired`, the samples share seeds (same index, same seed) and are resampled together.
 * With `deterministic`, one run each is accepted as exact and no interval is made.
 */
export function sampleRatio(numerator: readonly number[], reference: readonly number[], options: SampleRatioOptions = {}): RatioResult {
  const level = options.level ?? DEFAULT_LEVEL;
  checkLevel(level, 'sampleRatio');
  const minReference = options.minReference ?? 0;
  const num = summarise(numerator, { percentiles: [] });
  const ref = summarise(reference, { percentiles: [] });
  if (num.mean === null || ref.mean === null)
    return noRatio('not-finite', 'no ratio: a sample is empty', num.mean, ref.mean);
  if (options.paired && numerator.length !== reference.length)
    throw new RangeError(`sampleRatio: paired samples must have the same length (${numerator.length} and ${reference.length})`);
  const base = ratio(num.mean, ref.mean, options);
  if (!base.ok) return base;
  if (options.deterministic) {
    return { ...base, interval: noInterval(level, base.value, 'deterministic scenario: exact values, no interval') };
  }
  const minSamples = options.minSamples ?? 3;
  if (ref.n < minSamples)
    return noRatio('too-few-samples', `no ratio: the reference has ${ref.n} value${ref.n === 1 ? '' : 's'}, at least ${minSamples} are needed (or declare the scenario deterministic)`, num.mean, ref.mean);
  const refInterval = tInterval(reference, level);
  const low = refInterval.low ?? ref.mean;
  const high = refInterval.high ?? ref.mean;
  const reachesZero = options.allowNegative ? low <= minReference && high >= -minReference : low <= minReference;
  if (reachesZero)
    return noRatio('reference-not-significant', `no ratio: the reference mean ${fmt(ref.mean)} is not clearly ${minReference > 0 ? `above ${minReference}` : 'different from zero'} (its ${Math.round(level * 100)}% interval is ${fmt(low)} to ${fmt(high)})`, num.mean, ref.mean);
  let interval: Interval;
  if (num.n < 2) interval = noInterval(level, base.value, 'the numerator has one value: no interval');
  else {
    const na = numerator.length;
    const nb = reference.length;
    interval = bootstrapFromDraws(
      base.value,
      level,
      options.resamples ?? DEFAULT_RESAMPLES,
      options.seed ?? DEFAULT_SEED,
      (rng) => {
        let sa = 0;
        let sb = 0;
        if (options.paired) {
          for (let i = 0; i < na; i++) {
            const j = rng.int(na);
            sa += numerator[j];
            sb += reference[j];
          }
        } else {
          for (let i = 0; i < na; i++) sa += numerator[rng.int(na)];
          for (let i = 0; i < nb; i++) sb += reference[rng.int(nb)];
        }
        return sb === 0 ? NaN : sa / na / (sb / nb);
      },
      `bootstrap percentile interval of the ratio of means${options.paired ? ', seeds resampled in pairs' : ''}`,
    );
  }
  return { ...base, interval };
}

function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toPrecision(4);
}

/** Bands written in percent (130 for 130%) converted to the ratio units `classifyBand` uses (1.3). */
export function bandsFromPercent(bands: readonly Band[]): Band[] {
  return bands.map((b) => ({ ...b, low: b.low === null ? null : b.low / 100, high: b.high === null ? null : b.high / 100 }));
}

function inBand(x: number, band: Band, neutral: boolean): boolean {
  if (band.neutralOnly && !neutral) return false;
  return (band.low === null || x >= band.low) && (band.high === null || x < band.high);
}

function overlaps(lo: number, hi: number, band: Band, neutral: boolean): boolean {
  if (band.neutralOnly && !neutral) return false;
  return (band.low === null || hi >= band.low) && (band.high === null || lo < band.high);
}

/**
 * Which bands a relative effectiveness falls in. Bands come from the caller (the owner's section 13 bands are
 * hypotheses kept in CONFIG's targets). `low` inclusive, `high` exclusive, in ratio units. Bands marked
 * `neutralOnly` count only when `neutral` is true. With an interval, `certain` says whether the whole interval
 * stays in the same bands.
 */
export function classifyBand(
  relative: number | null,
  bands: readonly Band[],
  options: { neutral?: boolean; interval?: { low: number | null; high: number | null } } = {},
): BandClassification {
  const neutral = options.neutral ?? false;
  if (relative === null || !Number.isFinite(relative))
    return { relative: null, bands: [], band: null, certain: false, note: 'no ratio, so no band' };
  const ids = bands.filter((b) => inBand(relative, b, neutral)).map((b) => b.id);
  const lo = options.interval?.low ?? null;
  const hi = options.interval?.high ?? null;
  let certain = true;
  let bandsAcross: string[] | undefined;
  let note = ids.length === 0 ? `${pct(relative)} falls in no band (a gap between bands, or outside them)` : `${pct(relative)} is ${ids.join(' and ')}`;
  if (lo !== null && hi !== null) {
    bandsAcross = bands.filter((b) => overlaps(lo, hi, b, neutral)).map((b) => b.id);
    const same = (x: number) => sameSet(bands.filter((b) => inBand(x, b, neutral)).map((b) => b.id), ids);
    certain = same(lo) && same(hi) && sameSet(bandsAcross, ids);
    if (!certain) note += `; uncertain: the interval ${pct(lo)} to ${pct(hi)} touches ${bandsAcross.length ? bandsAcross.join(', ') : 'no band'}`;
  } else if (options.interval) {
    note += '; no interval, band taken from the value alone';
  }
  return { relative, bands: ids, band: ids[0] ?? null, certain, ...(bandsAcross ? { bandsAcross } : {}), note };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function pct(x: number): string {
  return `${Math.round(x * 1000) / 10}%`;
}

/**
 * A build's value relative to the median of comparable builds (same investment, same scenario), optionally
 * classified into bands. The caller chooses the comparables (whether the build itself is among them is the
 * caller's choice; the owner's brief compares against "comparable-investment builds"). The median must be
 * above `minReference`, otherwise there is no ratio. An optional `interval` of the build's value (same units
 * as the value) is turned into an interval of the ratio for the band's certainty.
 */
export function relativeEffectiveness(
  value: number,
  comparables: readonly number[],
  options: RatioOptions & { bands?: readonly Band[]; neutral?: boolean; interval?: { low: number | null; high: number | null } } = {},
): RelativeEffectiveness {
  const med = comparables.length ? median(comparables) : null;
  const r = med === null ? noRatio('not-finite', 'no ratio: no comparable builds were given', value, null) : ratio(value, med, options);
  const out: RelativeEffectiveness = { ratio: r, median: med, comparables: comparables.length };
  if (options.bands) {
    let interval: { low: number | null; high: number | null } | undefined;
    if (options.interval && r.ok) {
      interval = {
        low: options.interval.low === null ? null : options.interval.low / r.reference,
        high: options.interval.high === null ? null : options.interval.high / r.reference,
      };
    }
    out.classification = classifyBand(r.value, options.bands, { neutral: options.neutral, interval });
  }
  return out;
}

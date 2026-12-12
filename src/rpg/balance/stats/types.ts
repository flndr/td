/**
 * STATS: the shapes of the arithmetic of comparing runs.
 *
 * Pure data, no file access, no fight, no `node:` or `Bun` imports (the Balance Lab runs this in a browser).
 * Every shape here is plain JSON: numbers, strings, booleans, arrays, `null`. A figure that cannot be computed
 * (the mean of nothing, the spread of one value, a ratio over zero) is `null` together with a reason, never NaN
 * or Infinity.
 *
 * Words used in the comments:
 * - sample: the values of one figure over several runs (one value per seed).
 * - paired: two samples measured on the same seeds, compared seed by seed.
 * - interval: a confidence interval, a range that holds the true mean in about `level` of repeated experiments.
 */

// ---------------------------------------------------------------------------------------------------------------
// Summaries and intervals
// ---------------------------------------------------------------------------------------------------------------

/**
 * How percentiles are computed. Only one definition is used: `linear`, the linear interpolation between the
 * two nearest ranks of the sorted sample (Hyndman and Fan type 7; the default of R, NumPy and the spreadsheet
 * function PERCENTILE.INC). Position h = (n - 1) * p / 100 counted from 0, value = x[floor h] + (h - floor h) *
 * (x[floor h + 1] - x[floor h]).
 */
export type PercentileMethod = 'linear';

/** How a confidence interval was made. `none` means no interval could be made (see `reason`). */
export type IntervalMethod =
  /** Student's t: mean plus or minus t(level, n - 1) times the standard error. Assumes roughly normal means. */
  | 't'
  /** Normal approximation: mean plus or minus z(level) times the standard error. Fine for large samples. */
  | 'normal'
  /** Seeded bootstrap, percentile method: resample with replacement, take the middle `level` of the statistic. */
  | 'bootstrap-percentile'
  /** For differences of two independent samples: Welch's t with Satterthwaite's degrees of freedom. */
  | 'welch-t'
  /** No interval: too few values, or a deterministic scenario run once. */
  | 'none';

export interface Interval {
  method: IntervalMethod;
  /** The confidence level, for example 0.95. */
  level: number;
  /** Lower and upper ends, or `null` when `method` is `none`. */
  low: number | null;
  high: number | null;
  /** The point estimate the interval is around (the mean, the difference ...), `null` if there is none. */
  estimate: number | null;
  /** Bootstrap only: how many resamples, and the seed used. */
  resamples?: number;
  seed?: number;
  /** Degrees of freedom of a t interval. */
  df?: number;
  /** Plain words: why there is no interval, or what the interval assumes. */
  reason?: string;
}

export interface Summary {
  /** Sample size (number of values). */
  n: number;
  /** `null` for an empty sample. */
  mean: number | null;
  median: number | null;
  min: number | null;
  max: number | null;
  sum: number;
  /** Sample standard deviation (divisor n - 1). `null` when n < 2. */
  sd: number | null;
  /** Sample variance (divisor n - 1). `null` when n < 2. */
  variance: number | null;
  /** Standard error of the mean, sd / sqrt(n). `null` when n < 2. */
  standardError: number | null;
  /** Coefficient of variation sd / |mean|; `null` when n < 2 or the mean is 0. */
  cv: number | null;
  /** Requested percentiles, keyed `p5`, `p25`, `p50` ... (`p` and the number as written). Empty when n = 0. */
  percentiles: Record<string, number>;
  percentileMethod: PercentileMethod;
  /** True when every value is the same (including n = 1): the figure did not vary between runs. */
  constant: boolean;
  /** True when the percentiles come from a fixed-size reservoir (streaming accumulator) and are estimates. */
  approximate?: boolean;
}

export interface SummaryOptions {
  /** Percentiles to report, each between 0 and 100. Default [5, 25, 75, 95]. */
  percentiles?: readonly number[];
}

export interface IntervalOptions {
  /** `t` (default), `normal` or `bootstrap`. */
  method?: 't' | 'normal' | 'bootstrap';
  /** Confidence level, default 0.95. */
  level?: number;
  /** Bootstrap: number of resamples (default 2000) and seed (default 1). */
  resamples?: number;
  seed?: number;
}

// ---------------------------------------------------------------------------------------------------------------
// Comparisons
// ---------------------------------------------------------------------------------------------------------------

/**
 * The answer to "is this difference more than noise?". The difference is always A minus B.
 * - `clearly-higher`: A is higher than B by more than the practical threshold, and noise cannot explain it.
 * - `clearly-lower`: A is lower than B by more than the practical threshold, and noise cannot explain it.
 * - `no-clear-difference`: the difference is small, or the runs vary too much to tell.
 * - `too-few-samples`: not enough runs to judge at all (and the scenario was not declared deterministic).
 */
export type Verdict = 'clearly-higher' | 'clearly-lower' | 'no-clear-difference' | 'too-few-samples';

/**
 * What the verdict rests on.
 * - `statistical`: an interval (or the sign test) over several seeds.
 * - `constant`: several seeds, and every seed gave the same difference (no noise at all); decided by the
 *   difference against the threshold.
 * - `deterministic`: the caller declared the scenario has no randomness and one run each was compared; decided
 *   by the difference against the threshold, with no interval.
 * - `insufficient`: too few values; no decision.
 */
export type VerdictBasis = 'statistical' | 'constant' | 'deterministic' | 'insufficient';

export interface SignTest {
  /** Seeds where A was higher, lower, or equal (within `tieTolerance`). */
  wins: number;
  losses: number;
  ties: number;
  /** Exact two-sided binomial p-value over wins + losses (ties left out). 1 when wins + losses = 0. */
  pValue: number;
}

export interface TestStatistic {
  name: 'paired-t' | 'welch-t';
  /** `null` when the spread is zero (then see `VerdictBasis` `constant`) or n is too small. */
  statistic: number | null;
  df: number | null;
  /** Two-sided p-value. `null` when the statistic is `null`. */
  pValue: number | null;
}

export interface EffectSize {
  /**
   * `cohen-dz`: paired; mean difference divided by the standard deviation of the differences.
   * `hedges-g`: unpaired; difference of means over the pooled standard deviation, with the small sample
   * correction. Rough reading: 0.2 small, 0.5 medium, 0.8 large.
   */
  name: 'cohen-dz' | 'hedges-g';
  value: number | null;
}

export interface Comparison {
  kind: 'paired' | 'unpaired';
  verdict: Verdict;
  basis: VerdictBasis;
  /** Summaries of A and B. */
  a: Summary;
  b: Summary;
  /** Paired: the summary of the per-seed differences A - B. Absent for unpaired comparisons. */
  differences?: Summary;
  /** Mean of A minus mean of B (equal to the mean of the differences when paired). `null` if either is empty. */
  difference: number | null;
  /** The difference relative to B's mean (a ratio such as 0.12 for 12% higher), or no ratio with the reason. */
  relativeDifference: RatioResult;
  /** Confidence interval of the difference. */
  interval: Interval;
  test: TestStatistic;
  /** Paired comparisons only. */
  signTest?: SignTest;
  effectSize: EffectSize;
  /** The smallest difference counted as real: max(minDifference, minRelativeDifference * |mean of B|). */
  threshold: number;
  /** How the verdict was reached: `interval` or `sign-test`. */
  decidedBy: 'interval' | 'sign-test' | 'difference';
  /** One plain sentence that explains the verdict. */
  reason: string;
}

export interface CompareOptions {
  /** Confidence level of the interval used for the verdict, default 0.95. */
  level?: number;
  /** Interval for the verdict: `t` (default; Welch's t when unpaired) or `bootstrap`. */
  intervalMethod?: 't' | 'bootstrap';
  /** Paired only: decide by the interval (default) or by the sign test (robust to a few extreme seeds). */
  decideBy?: 'interval' | 'sign-test';
  /** Smallest absolute difference that counts (default 0). */
  minDifference?: number;
  /** Smallest difference relative to |mean of B| that counts, for example 0.02 for 2% (default 0). */
  minRelativeDifference?: number;
  /** Fewest values per side for a statistical verdict (default 3). */
  minSamples?: number;
  /** The scenario has no randomness: one run per side is exact. Allows n = 1 (verdict basis `deterministic`). */
  deterministic?: boolean;
  /** Paired: differences with |d| <= tieTolerance count as ties in the sign test (default 0). */
  tieTolerance?: number;
  /** Bootstrap resamples (default 2000) and seed (default 1). */
  resamples?: number;
  seed?: number;
}

/** A value measured on one seed. */
export interface SeededValue {
  seed: number;
  value: number;
}

export interface PairedBySeed {
  /** Seeds present on both sides, in ascending order. */
  seeds: number[];
  a: number[];
  b: number[];
  /** Seeds present on one side only (left out of the pairs). */
  onlyA: number[];
  onlyB: number[];
}

// ---------------------------------------------------------------------------------------------------------------
// Ratios and bands
// ---------------------------------------------------------------------------------------------------------------

/** Why a ratio was refused. */
export type NoRatioReason =
  /** The reference is zero, or at or below `minReference`. */
  | 'zero-reference'
  /** The reference is negative (refused unless `allowNegative`). */
  | 'negative-reference'
  /** The reference sample's interval reaches zero (or `minReference`): it is not clearly above it. */
  | 'reference-not-significant'
  /** Too few values to judge the reference. */
  | 'too-few-samples'
  /** A value is NaN or infinite, or a sample is empty. */
  | 'not-finite'
  /** Marginal figures: this investment dimension did not change. */
  | 'no-added-investment';

export type RatioResult =
  | {
      ok: true;
      value: number;
      numerator: number;
      reference: number;
      /** Present when the inputs were samples. */
      interval?: Interval;
    }
  | {
      ok: false;
      /** Always `null`: there is no ratio. */
      value: null;
      reason: NoRatioReason;
      /** Plain words. */
      message: string;
      numerator: number | null;
      reference: number | null;
    };

export interface RatioOptions {
  /** A reference at or below this (in absolute value) is refused as zero. Default 0. */
  minReference?: number;
  /** Allow a negative reference (default false: performance figures are not negative). */
  allowNegative?: boolean;
}

export interface SampleRatioOptions extends RatioOptions {
  /** The two samples are on the same seeds (resampled together in the bootstrap). Default false. */
  paired?: boolean;
  /** Level of the reference check and of the ratio's bootstrap interval, default 0.95. */
  level?: number;
  /** Fewest reference values to judge it (default 3) unless `deterministic`. */
  minSamples?: number;
  /** One exact run per side is enough; no interval. */
  deterministic?: boolean;
  resamples?: number;
  seed?: number;
}

/**
 * One performance band, in ratio units (1.3 means 130% of the reference). `low` is inclusive, `high` is
 * exclusive; `null` means open-ended. The owner's bands of section 13 are hypotheses kept by CONFIG in
 * `src/rpg/balance/targets/`; STATS never holds band limits of its own.
 */
export interface Band {
  id: string;
  label?: string;
  low: number | null;
  high: number | null;
  /** The band only applies in neutral scenarios (the owner's "possible concern above 200% in neutral"). */
  neutralOnly?: boolean;
}

export interface BandClassification {
  /** The relative effectiveness classified (`null` when there was no ratio). */
  relative: number | null;
  /** Every band the value falls in (bands may overlap or leave gaps). */
  bands: string[];
  /** The first matching band in the order given, or `null` (no band: a gap, or no ratio). */
  band: string | null;
  /**
   * When an interval was given: true if both ends fall in the same bands as the value. False means the
   * band is uncertain; `bandsAcross` then lists every band the interval touches.
   */
  certain: boolean;
  bandsAcross?: string[];
  /** Plain words. */
  note: string;
}

export interface RelativeEffectiveness {
  /** value / median of the comparable builds, or no ratio. */
  ratio: RatioResult;
  /** The median of the comparable builds. `null` if there were none. */
  median: number | null;
  /** How many comparable builds were given. */
  comparables: number;
  /** Present when bands were given. */
  classification?: BandClassification;
}

// ---------------------------------------------------------------------------------------------------------------
// Investment and the owner's formulas
// ---------------------------------------------------------------------------------------------------------------

/**
 * Investment kept as separate amounts. Conventional keys are `InvestmentDimension`; others are allowed. Never
 * merged into one number unless the caller passes explicit weights.
 */
export type InvestmentDimension = 'gold' | 'weaponPoints' | 'elementPoints' | 'levels' | 'experience' | 'pads';
export type Investment = Readonly<Partial<Record<InvestmentDimension, number>> & Record<string, number | undefined>>;
/** Explicit weights to merge dimensions into one denominator (for example { gold: 1, weaponPoints: 40 }). */
export type InvestmentWeights = Readonly<Record<string, number>>;

export interface PerInvestment {
  /** The figure divided by each dimension of the investment, one ratio per dimension (no ratio where 0). */
  perDimension: Record<string, RatioResult>;
  /** Only when weights were passed: the figure over the weighted sum, with the weights echoed. */
  weighted?: { ratio: RatioResult; weights: Record<string, number>; denominator: number };
}

export interface MarginalEfficiency {
  /** Performance after minus before (a mean difference when samples were given). */
  gain: number | null;
  /** When samples were given: the comparison of after against before. */
  gainComparison?: Comparison;
  /** False when samples were given and the gain is not clearly different from zero. */
  gainClear: boolean;
  /** Investment added per dimension (after minus before). */
  added: Record<string, number>;
  /** Gain per unit of added investment, per dimension. */
  perDimension: Record<string, RatioResult>;
  weighted?: { ratio: RatioResult; weights: Record<string, number>; denominator: number };
}

/**
 * Interaction (section 11.5): P(B+A+C) - P(B+A) - P(B+C) + P(B).
 * - `synergy`: clearly positive, the pair adds more than the sum of its parts.
 * - `interference`: clearly negative, redundancy or diminishing returns.
 * - `no-clear-interaction`: within noise of additive.
 * - `too-few-samples`: cannot judge.
 */
export type InteractionVerdict = 'synergy' | 'interference' | 'no-clear-interaction' | 'too-few-samples';

export interface InteractionSamples {
  /** Performance of the baseline defence B alone. */
  base: readonly number[];
  /** B + A. */
  withA: readonly number[];
  /** B + C. */
  withC: readonly number[];
  /** B + A + C. */
  withBoth: readonly number[];
}

export interface Interaction {
  value: number | null;
  /** Marginal contribution of A alone (P(B+A) - P(B)) and of C alone (P(B+C) - P(B)). */
  marginalA: number | null;
  marginalC: number | null;
  /** Interaction relative to the larger of |marginalA| and |marginalC|, or no ratio. */
  relative: RatioResult;
  interval: Interval;
  standardError: number | null;
  verdict: InteractionVerdict;
  basis: VerdictBasis;
  paired: boolean;
  reason: string;
}

export interface InteractionOptions {
  /** The four samples share their seeds (the same index is the same seed). Default true. */
  paired?: boolean;
  level?: number;
  /** Smallest |interaction| that counts (default 0). */
  minInteraction?: number;
  minSamples?: number;
  deterministic?: boolean;
}

export interface MarginalContribution {
  /** Mean of `with` minus mean of `without`. */
  contribution: number | null;
  /** The contribution relative to the `without` mean. */
  relative: RatioResult;
  comparison: Comparison;
}

// ---------------------------------------------------------------------------------------------------------------
// Dominance
// ---------------------------------------------------------------------------------------------------------------

/** A build (or a branch) with one score per scenario; the scenarios are the same for every build. */
export interface Scored {
  id: string;
  scores: readonly number[];
  /** Branches only: compare only within the same group (for example the same tower at the same cost). */
  group?: string;
}

export interface DominanceOptions {
  /** Differences up to max(tolerance, relativeTolerance * max(|a|, |b|)) count as equal. Defaults 0 and 0. */
  tolerance?: number;
  relativeTolerance?: number;
  /** Per scenario: true if higher is better (default true everywhere). One boolean applies to all. */
  higherIsBetter?: boolean | readonly boolean[];
}

/** `a`: A dominates B. `b`: B dominates A. `equal`: equal everywhere within tolerance. `neither`: a trade-off. */
export type DominanceResult = 'a' | 'b' | 'equal' | 'neither';

export interface DominanceFront {
  /** Builds no other build dominates, in input order. */
  front: string[];
  /** For each dominated build, the builds that dominate it. */
  dominatedBy: Record<string, string[]>;
}

export interface DominatedBranch {
  id: string;
  group: string | null;
  /** Branches that dominate it (at least as good in every scenario, better in one). */
  dominatedBy: string[];
  /** Per dominating branch: the smallest and largest margin by which it is better (in score units). */
  margins: Record<string, { min: number; max: number }>;
}

// ---------------------------------------------------------------------------------------------------------------
// Randomness, sampling, streaming, tolerance
// ---------------------------------------------------------------------------------------------------------------

/** A seeded random generator (mulberry32). Same seed, same sequence, on every machine and in the browser. */
export interface Rng {
  /** A number in [0, 1). */
  next(): number;
  /** A whole number in [0, n). */
  int(n: number): number;
  /** A standard normal value (mean 0, sd 1), Box and Muller. */
  normal(): number;
  /** The current state (one 32-bit number); `createRng(state)` continues the same sequence. */
  state(): number;
}

export interface AccumulatorOptions {
  /** Values kept for percentiles (default 1024). Below this count, percentiles are exact. */
  reservoirSize?: number;
  /** Seed of the reservoir's random choices (default 1). */
  seed?: number;
}

/** The serialisable state of a streaming accumulator (for merging results of parallel workers). */
export interface AccumulatorState {
  count: number;
  mean: number;
  /** Sum of squared deviations from the mean (Welford's M2). */
  m2: number;
  min: number | null;
  max: number | null;
  sum: number;
  reservoirSize: number;
  reservoir: number[];
  rngState: number;
}

export interface Accumulator {
  /** Add one finite value (throws on NaN or infinity). */
  add(x: number): void;
  addAll(xs: Iterable<number>): void;
  /** Fold another accumulator (or its state) into this one. */
  merge(other: Accumulator | AccumulatorState): void;
  readonly count: number;
  /** Mean, variance, min, max exact; median and percentiles from the reservoir (exact while count <= size). */
  summary(options?: SummaryOptions): Summary;
  state(): AccumulatorState;
}

export interface Tolerance {
  absolute?: number;
  relative?: number;
}

export interface ToleranceOptions {
  /** Beyond this the result is `warn` (default: absolute 0, relative 0, so any change warns). */
  warn?: Tolerance;
  /** Beyond this the result is `fail` (default: none, so a change never fails). */
  fail?: Tolerance;
  /** Which way is a problem: `both` (default), `increase` (only a rise is bad) or `decrease`. */
  direction?: 'both' | 'increase' | 'decrease';
}

export type ToleranceStatus = 'pass' | 'warn' | 'fail';

export interface ToleranceCheck {
  status: ToleranceStatus;
  value: number;
  baseline: number;
  /** value - baseline. */
  difference: number;
  /** difference / |baseline|, `null` when the baseline is 0. */
  relativeDifference: number | null;
  /** The allowed differences that applied (max of absolute and relative * |baseline|). */
  warnLimit: number;
  failLimit: number | null;
  reason: string;
}

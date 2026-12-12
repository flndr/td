/**
 * The owner's formulas over plain numbers or samples: damage efficiency (10.3), figures per investment (10.5),
 * marginal upgrade efficiency (16.2), the interaction value (11.5) and marginal contribution (section 11).
 *
 * Investment stays a set of separate amounts (gold, weapon points, element points, levels ...). A figure is
 * given per dimension; dimensions are merged only when the caller passes explicit weights, and the weights are
 * echoed in the result.
 */
import { compare } from './compare';
import { studentTQuantile, studentTTwoSided } from './numeric';
import { noRatio, ratio } from './ratio';
import { checkLevel, DEFAULT_LEVEL, mean, noInterval, summarise, tInterval } from './summary';
import type {
  CompareOptions,
  Interaction,
  InteractionOptions,
  InteractionSamples,
  InteractionVerdict,
  Interval,
  Investment,
  InvestmentWeights,
  MarginalContribution,
  MarginalEfficiency,
  PerInvestment,
  RatioResult,
} from './types';

/**
 * Damage efficiency (10.3) = effective damage / raw damage attempted, given as three ratios: health, shield
 * and both together. Assumed treatment (the caller's figures must follow it): effective damage is damage that
 * removed health or shield, without overkill; healing received does not reduce it; every hit of repeated
 * damage (damage over time, chains, explosions) counts in both effective and attempted.
 */
export function damageEfficiency(parts: { toHealth: number; toShield: number; attempted: number }): {
  total: RatioResult;
  health: RatioResult;
  shield: RatioResult;
} {
  return {
    total: ratio(parts.toHealth + parts.toShield, parts.attempted),
    health: ratio(parts.toHealth, parts.attempted),
    shield: ratio(parts.toShield, parts.attempted),
  };
}

function checkInvestment(inv: Investment, where: string): [string, number][] {
  const out: [string, number][] = [];
  for (const [k, v] of Object.entries(inv)) {
    if (v === undefined) continue;
    if (!Number.isFinite(v) || v < 0) throw new RangeError(`${where}: investment ${k} must be a finite amount of 0 or more, got ${v}`);
    out.push([k, v]);
  }
  return out;
}

function weightedRatio(value: number, amounts: Record<string, number>, weights: InvestmentWeights, where: string): NonNullable<PerInvestment['weighted']> {
  let denominator = 0;
  const echo: Record<string, number> = {};
  for (const [k, w] of Object.entries(weights)) {
    if (!Number.isFinite(w) || w < 0) throw new RangeError(`${where}: weight ${k} must be a finite number of 0 or more, got ${w}`);
    echo[k] = w;
    denominator += w * (amounts[k] ?? 0);
  }
  return { ratio: ratio(value, denominator), weights: echo, denominator };
}

/**
 * A figure (threat eliminated, effective damage, kills ...) divided by each investment dimension separately
 * (10.5): `perDimension.gold` is the figure per gold, `perDimension.weaponPoints` per weapon point, and so on.
 * A dimension of 0 gives no ratio. With `weights`, also the figure over the weighted sum of the dimensions.
 * Throws on a negative or non-finite investment.
 */
export function perInvestment(value: number, investment: Investment, weights?: InvestmentWeights): PerInvestment {
  const amounts = checkInvestment(investment, 'perInvestment');
  const perDimension: Record<string, RatioResult> = {};
  for (const [k, v] of amounts) perDimension[k] = ratio(value, v);
  const out: PerInvestment = { perDimension };
  if (weights) out.weighted = weightedRatio(value, Object.fromEntries(amounts), weights, 'perInvestment');
  return out;
}

/** Threat efficiency (10.5) = threat eliminated / investment, per dimension (and weighted only if weights are given). */
export function threatEfficiency(threatEliminated: number, investment: Investment, weights?: InvestmentWeights): PerInvestment {
  return perInvestment(threatEliminated, investment, weights);
}

/**
 * Marginal upgrade efficiency (16.2) = additional contribution / additional investment, per dimension.
 * `performance` is a number (one exact run) or a sample over seeds; with samples the gain is judged with
 * `compare` (paired by default: the same seeds before and after) and `gainClear` says whether it is more than
 * noise. Dimensions whose investment did not change give no ratio (`no-added-investment`). A dimension that
 * went down gives a ratio over a negative amount (a refund), refused as a negative reference.
 */
export function marginalUpgradeEfficiency(
  before: { performance: number | readonly number[]; investment: Investment },
  after: { performance: number | readonly number[]; investment: Investment },
  options: CompareOptions & { paired?: boolean; weights?: InvestmentWeights } = {},
): MarginalEfficiency {
  const ib = Object.fromEntries(checkInvestment(before.investment, 'marginalUpgradeEfficiency'));
  const ia = Object.fromEntries(checkInvestment(after.investment, 'marginalUpgradeEfficiency'));
  const added: Record<string, number> = {};
  for (const k of new Set([...Object.keys(ib), ...Object.keys(ia)])) added[k] = (ia[k] ?? 0) - (ib[k] ?? 0);

  let gain: number | null;
  let gainClear = true;
  let gainComparison;
  if (typeof before.performance === 'number' && typeof after.performance === 'number') {
    gain = after.performance - before.performance;
    if (!Number.isFinite(gain)) gain = null;
  } else {
    const pb = typeof before.performance === 'number' ? [before.performance] : before.performance;
    const pa = typeof after.performance === 'number' ? [after.performance] : after.performance;
    gainComparison = compare(pa, pb, { ...options, paired: options.paired ?? pa.length === pb.length });
    gain = gainComparison.difference;
    gainClear = gainComparison.verdict === 'clearly-higher' || gainComparison.verdict === 'clearly-lower';
  }
  const perDimension: Record<string, RatioResult> = {};
  for (const [k, v] of Object.entries(added)) {
    perDimension[k] =
      gain === null
        ? noRatio('not-finite', 'no ratio: no gain could be computed', null, v)
        : v === 0
          ? noRatio('no-added-investment', `no ratio: no ${k} was added`, gain, 0)
          : ratio(gain, v);
  }
  const out: MarginalEfficiency = { gain, gainClear, added, perDimension };
  if (gainComparison) out.gainComparison = gainComparison;
  if (options.weights && gain !== null) out.weighted = weightedRatio(gain, added, options.weights, 'marginalUpgradeEfficiency');
  return out;
}

/** The interaction value of 11.5 over four exact numbers: P(B+A+C) - P(B+A) - P(B+C) + P(B). */
export function interactionValue(base: number, withA: number, withC: number, withBoth: number): number {
  return withBoth - withA - withC + base;
}

function interactionVerdict(low: number | null, high: number | null, minInteraction: number): InteractionVerdict {
  if (low === null || high === null) return 'no-clear-interaction';
  if (low > minInteraction) return 'synergy';
  if (high < -minInteraction) return 'interference';
  return 'no-clear-interaction';
}

function fmt(x: number | null): string {
  return x === null ? 'none' : Number.isInteger(x) ? String(x) : x.toPrecision(4);
}

/**
 * The interaction value of 11.5 with its noise. Paired (default): the four samples share seeds index by index,
 * the interaction is computed per seed and a t interval is put around its mean. Unpaired: the four means are
 * combined and the standard error adds the four variances (Welch and Satterthwaite degrees of freedom).
 * Verdict: `synergy` if the interval lies above `minInteraction`, `interference` if below its negative.
 * Assumes the performance figure is the same metric, scenario and conditions in all four arms.
 */
export function interaction(samples: InteractionSamples, options: InteractionOptions = {}): Interaction {
  const level = options.level ?? DEFAULT_LEVEL;
  checkLevel(level, 'interaction');
  const paired = options.paired ?? true;
  const minSamples = options.minSamples ?? 3;
  const minInteraction = options.minInteraction ?? 0;
  const arms = [samples.base, samples.withA, samples.withC, samples.withBoth];
  const means = arms.map((x) => mean(x));
  const [mb, ma, mc, mbc] = means;
  const value = means.some((m) => m === null) ? null : interactionValue(mb!, ma!, mc!, mbc!);
  const marginalA = ma === null || mb === null ? null : ma - mb;
  const marginalC = mc === null || mb === null ? null : mc - mb;
  const relative =
    value === null || marginalA === null || marginalC === null
      ? noRatio('not-finite', 'no ratio: an arm is empty', value, null)
      : ratio(value, Math.max(Math.abs(marginalA), Math.abs(marginalC)));
  const base = { value, marginalA, marginalC, relative, paired };
  const minN = Math.min(...arms.map((x) => x.length));
  if (value === null)
    return { ...base, interval: noInterval(level, null, 'an arm is empty'), standardError: null, verdict: 'too-few-samples', basis: 'insufficient', reason: 'an arm has no values' };

  let perSeed: number[] | null = null;
  if (paired) {
    if (!arms.every((x) => x.length === arms[0].length)) throw new RangeError('interaction: paired arms must have the same number of values (one per seed)');
    perSeed = arms[0].map((_, i) => interactionValue(samples.base[i], samples.withA[i], samples.withC[i], samples.withBoth[i]));
  }
  const constant = paired ? summarise(perSeed!, { percentiles: [] }).constant : arms.every((x) => summarise(x, { percentiles: [] }).constant);
  if (constant && (options.deterministic || minN >= minSamples)) {
    const verdict = interactionVerdict(value, value, minInteraction);
    const why = options.deterministic ? 'deterministic scenario: exact runs, no interval' : 'no variation between seeds: no noise';
    return { ...base, interval: noInterval(level, value, why), standardError: 0, verdict, basis: options.deterministic ? 'deterministic' : 'constant', reason: `interaction ${fmt(value)} against ${fmt(minInteraction)}; ${why}` };
  }
  if (minN < minSamples)
    return { ...base, interval: noInterval(level, value, `the smallest arm has ${minN} values, ${minSamples} needed`), standardError: null, verdict: 'too-few-samples', basis: 'insufficient', reason: `the smallest arm has ${minN} runs: at least ${minSamples} are needed` };

  let interval: Interval;
  let se: number;
  if (paired) {
    interval = tInterval(perSeed!, level);
    se = summarise(perSeed!, { percentiles: [] }).standardError!;
  } else {
    const vs = arms.map((x) => {
      const s = summarise(x, { percentiles: [] });
      return { v: s.variance! / s.n, n: s.n };
    });
    const total = vs.reduce((s, x) => s + x.v, 0);
    se = Math.sqrt(total);
    const denom = vs.reduce((s, x) => s + (x.v * x.v) / (x.n - 1), 0);
    const df = denom > 0 ? (total * total) / denom : Infinity;
    const half = studentTQuantile(1 - (1 - level) / 2, Number.isFinite(df) ? df : 1e9) * se;
    interval = { method: 'welch-t', level, low: value - half, high: value + half, estimate: value, df, reason: 'four independent arms: variances added, Welch and Satterthwaite degrees of freedom' };
  }
  const verdict = interactionVerdict(interval.low, interval.high, minInteraction);
  const p = se > 0 && interval.df !== undefined ? studentTTwoSided(value / se, interval.df) : null;
  return {
    ...base,
    interval,
    standardError: se,
    verdict,
    basis: 'statistical',
    reason: `interaction ${fmt(value)}, ${Math.round(level * 100)}% interval ${fmt(interval.low)} to ${fmt(interval.high)}${p === null ? '' : ` (p = ${fmt(p)})`} against ${fmt(minInteraction)}`,
  };
}

/**
 * Marginal contribution of one tower or effect (section 11): performance with it minus performance without it
 * (the counterfactual: the same scenario with the effect switched off, or the tower removed). Paired by default
 * (the same seeds in both arms). The comparison carries the verdict; `relative` is the contribution over the
 * mean without it.
 */
export function marginalContribution(
  withIt: readonly number[],
  withoutIt: readonly number[],
  options: CompareOptions & { paired?: boolean } = {},
): MarginalContribution {
  const comparison = compare(withIt, withoutIt, { ...options, paired: options.paired ?? true });
  const relative = comparison.difference === null || comparison.b.mean === null ? noRatio('not-finite', 'no ratio: a sample is empty', comparison.difference, null) : ratio(comparison.difference, comparison.b.mean);
  return { contribution: comparison.difference, relative, comparison };
}

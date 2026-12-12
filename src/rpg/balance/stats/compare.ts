/**
 * "Is this difference more than noise?" Comparisons of two samples, A against B, the difference always A - B.
 *
 * Prefer paired comparisons (the same seeds on both sides): the seed's own luck cancels out and far fewer runs
 * are needed. Unpaired comparisons are for samples on different seeds.
 */
import { signTestPValue, studentTQuantile, studentTTwoSided } from './numeric';
import { ratio } from './ratio';
import { bootstrapFromDraws, checkLevel, DEFAULT_LEVEL, DEFAULT_RESAMPLES, DEFAULT_SEED, bootstrapInterval, median, noInterval, summarise, tInterval } from './summary';
import type { CompareOptions, Comparison, EffectSize, Interval, PairedBySeed, SeededValue, SignTest, Summary, TestStatistic, Verdict } from './types';

/**
 * Line up two lists of per-seed values by seed. Seeds on one side only are listed and left out. Throws if a
 * seed appears twice on the same side.
 */
export function pairBySeed(a: readonly SeededValue[], b: readonly SeededValue[]): PairedBySeed {
  const index = (xs: readonly SeededValue[], side: string) => {
    const m = new Map<number, number>();
    for (const x of xs) {
      if (m.has(x.seed)) throw new RangeError(`pairBySeed: seed ${x.seed} appears twice in ${side}`);
      m.set(x.seed, x.value);
    }
    return m;
  };
  const ma = index(a, 'A');
  const mb = index(b, 'B');
  const seeds = [...ma.keys()].filter((s) => mb.has(s)).sort((x, y) => x - y);
  return {
    seeds,
    a: seeds.map((s) => ma.get(s)!),
    b: seeds.map((s) => mb.get(s)!),
    onlyA: [...ma.keys()].filter((s) => !mb.has(s)).sort((x, y) => x - y),
    onlyB: [...mb.keys()].filter((s) => !ma.has(s)).sort((x, y) => x - y),
  };
}

function fmt(x: number | null): string {
  if (x === null) return 'none';
  if (Number.isInteger(x)) return String(x);
  return Math.abs(x) >= 1000 || Math.abs(x) < 0.001 ? x.toPrecision(4) : String(Math.round(x * 1000) / 1000);
}

function byDifference(diff: number, threshold: number): Verdict {
  if (diff > threshold) return 'clearly-higher';
  if (diff < -threshold) return 'clearly-lower';
  return 'no-clear-difference';
}

function byInterval(iv: Interval, threshold: number): Verdict {
  if (iv.low === null || iv.high === null) return 'no-clear-difference';
  if (iv.low > threshold) return 'clearly-higher';
  if (iv.high < -threshold) return 'clearly-lower';
  return 'no-clear-difference';
}

function words(v: Verdict): string {
  return v === 'clearly-higher' ? 'A is clearly higher' : v === 'clearly-lower' ? 'A is clearly lower' : v === 'too-few-samples' ? 'too few runs to judge' : 'no clear difference';
}

interface Resolved {
  level: number;
  minSamples: number;
  minDifference: number;
  minRelativeDifference: number;
  resamples: number;
  seed: number;
}

function resolve(options: CompareOptions, where: string): Resolved {
  const level = options.level ?? DEFAULT_LEVEL;
  checkLevel(level, where);
  const minSamples = options.minSamples ?? 3;
  if (!(Number.isInteger(minSamples) && minSamples >= 2)) throw new RangeError(`${where}: minSamples must be a whole number of at least 2`);
  return {
    level,
    minSamples,
    minDifference: options.minDifference ?? 0,
    minRelativeDifference: options.minRelativeDifference ?? 0,
    resamples: options.resamples ?? DEFAULT_RESAMPLES,
    seed: options.seed ?? DEFAULT_SEED,
  };
}

function thresholdOf(r: Resolved, sb: Summary): number {
  return Math.max(r.minDifference, r.minRelativeDifference * Math.abs(sb.mean ?? 0));
}

const NO_TEST = (name: TestStatistic['name']): TestStatistic => ({ name, statistic: null, df: null, pValue: null });

/**
 * Paired comparison over the same seeds (a[i] and b[i] come from the same seed). Gives the per-seed
 * differences and their summary, a t interval (or bootstrap) of the mean difference, the paired t statistic,
 * the sign test, Cohen's dz and the verdict. Throws if the lengths differ (use `pairBySeed` first).
 * Assumes the seeds are independent of each other.
 */
export function comparePaired(a: readonly number[], b: readonly number[], options: CompareOptions = {}): Comparison {
  if (a.length !== b.length) throw new RangeError(`comparePaired: A has ${a.length} values and B ${b.length}; pair them by seed first`);
  const r = resolve(options, 'comparePaired');
  const sa = summarise(a);
  const sb = summarise(b);
  const d = a.map((x, i) => x - b[i]);
  const sd = summarise(d);
  const n = d.length;
  const diff = sd.mean;
  const threshold = thresholdOf(r, sb);
  const relativeDifference = diff === null || sb.mean === null ? ratio(NaN, NaN) : ratio(diff, sb.mean);
  const tie = options.tieTolerance ?? 0;
  const signTest: SignTest = { wins: 0, losses: 0, ties: 0, pValue: 1 };
  for (const x of d) {
    if (x > tie) signTest.wins++;
    else if (x < -tie) signTest.losses++;
    else signTest.ties++;
  }
  signTest.pValue = signTestPValue(signTest.wins, signTest.losses);
  const base = { kind: 'paired' as const, a: sa, b: sb, differences: sd, difference: diff, relativeDifference, signTest, threshold };
  const effect: EffectSize = { name: 'cohen-dz', value: sd.sd && diff !== null ? diff / sd.sd : null };

  if (n === 0 || diff === null)
    return { ...base, verdict: 'too-few-samples', basis: 'insufficient', interval: noInterval(r.level, null, 'no values'), test: NO_TEST('paired-t'), effectSize: effect, decidedBy: 'difference', reason: 'no paired values to compare' };
  if (sd.constant && (options.deterministic || n >= r.minSamples)) {
    const verdict = byDifference(diff, threshold);
    const basis = options.deterministic ? 'deterministic' : 'constant';
    const why = options.deterministic
      ? `deterministic scenario, ${n} exact run${n === 1 ? '' : 's'}: no interval`
      : `every one of ${n} seeds gave the same difference: there is no noise`;
    return { ...base, verdict, basis, interval: noInterval(r.level, diff, why), test: NO_TEST('paired-t'), effectSize: effect, decidedBy: 'difference', reason: `${words(verdict)}: difference ${fmt(diff)} against threshold ${fmt(threshold)}; ${why}` };
  }
  if (n < r.minSamples)
    return { ...base, verdict: 'too-few-samples', basis: 'insufficient', interval: noInterval(r.level, diff, `${n} pair${n === 1 ? '' : 's'}, at least ${r.minSamples} needed`), test: NO_TEST('paired-t'), effectSize: effect, decidedBy: 'difference', reason: `${n} paired seed${n === 1 ? '' : 's'}: at least ${r.minSamples} are needed (or declare the scenario deterministic)` };

  const interval = options.intervalMethod === 'bootstrap' ? bootstrapInterval(d, { level: r.level, resamples: r.resamples, seed: r.seed }) : tInterval(d, r.level);
  const se = sd.standardError!;
  const t = se > 0 ? diff / se : null;
  const test: TestStatistic = { name: 'paired-t', statistic: t, df: n - 1, pValue: t === null ? null : studentTTwoSided(t, n - 1) };
  let verdict: Verdict;
  let decidedBy: Comparison['decidedBy'];
  let reason: string;
  if (options.decideBy === 'sign-test') {
    decidedBy = 'sign-test';
    const md = median(d)!;
    const significant = signTest.pValue < 1 - r.level;
    verdict = significant && signTest.wins > signTest.losses && md > threshold ? 'clearly-higher' : significant && signTest.losses > signTest.wins && md < -threshold ? 'clearly-lower' : 'no-clear-difference';
    reason = `${words(verdict)}: A higher on ${signTest.wins} seeds, lower on ${signTest.losses}, tied on ${signTest.ties} (sign test p = ${fmt(signTest.pValue)}), median difference ${fmt(md)} against threshold ${fmt(threshold)}`;
  } else {
    decidedBy = 'interval';
    verdict = byInterval(interval, threshold);
    reason = `${words(verdict)}: mean difference ${fmt(diff)}, ${Math.round(r.level * 100)}% interval ${fmt(interval.low)} to ${fmt(interval.high)} (${interval.method}) against threshold ${fmt(threshold)}, ${n} paired seeds`;
  }
  return { ...base, verdict, basis: 'statistical', interval, test, effectSize: effect, decidedBy, reason };
}

/**
 * Unpaired comparison of two independent samples (different seeds, or different numbers of runs). Welch's t
 * interval of the difference of means (or a bootstrap resampling each side), Welch's t statistic, Hedges' g
 * and the verdict. Assumes the runs are independent. Needs more runs than a paired comparison for the same
 * certainty.
 */
export function compareUnpaired(a: readonly number[], b: readonly number[], options: CompareOptions = {}): Comparison {
  const r = resolve(options, 'compareUnpaired');
  const sa = summarise(a);
  const sb = summarise(b);
  const diff = sa.mean === null || sb.mean === null ? null : sa.mean - sb.mean;
  const threshold = thresholdOf(r, sb);
  const relativeDifference = diff === null || sb.mean === null ? ratio(NaN, NaN) : ratio(diff, sb.mean);
  let effect: EffectSize = { name: 'hedges-g', value: null };
  if (diff !== null && sa.variance !== null && sb.variance !== null) {
    const pooled = Math.sqrt(((sa.n - 1) * sa.variance + (sb.n - 1) * sb.variance) / (sa.n + sb.n - 2));
    if (pooled > 0) effect = { name: 'hedges-g', value: (diff / pooled) * (1 - 3 / (4 * (sa.n + sb.n) - 9)) };
  }
  const base = { kind: 'unpaired' as const, a: sa, b: sb, difference: diff, relativeDifference, threshold, effectSize: effect };
  if (diff === null)
    return { ...base, verdict: 'too-few-samples', basis: 'insufficient', interval: noInterval(r.level, null, 'a sample is empty'), test: NO_TEST('welch-t'), decidedBy: 'difference', reason: 'a sample is empty' };
  const enough = sa.n >= r.minSamples && sb.n >= r.minSamples;
  if (sa.constant && sb.constant && (options.deterministic || enough)) {
    const verdict = byDifference(diff, threshold);
    const basis = options.deterministic ? 'deterministic' : 'constant';
    const why = options.deterministic ? 'deterministic scenario, exact runs: no interval' : 'every run on each side gave the same value: there is no noise';
    return { ...base, verdict, basis, interval: noInterval(r.level, diff, why), test: NO_TEST('welch-t'), decidedBy: 'difference', reason: `${words(verdict)}: difference ${fmt(diff)} against threshold ${fmt(threshold)}; ${why}` };
  }
  if (!enough)
    return { ...base, verdict: 'too-few-samples', basis: 'insufficient', interval: noInterval(r.level, diff, `A has ${sa.n} and B ${sb.n} values, at least ${r.minSamples} each needed`), test: NO_TEST('welch-t'), decidedBy: 'difference', reason: `A has ${sa.n} and B ${sb.n} runs: at least ${r.minSamples} each are needed (or declare the scenario deterministic)` };

  const va = sa.variance! / sa.n;
  const vb = sb.variance! / sb.n;
  const se = Math.sqrt(va + vb);
  const df = (va + vb) ** 2 / ((va * va) / (sa.n - 1) + (vb * vb) / (sb.n - 1));
  let interval: Interval;
  if (options.intervalMethod === 'bootstrap') {
    interval = bootstrapFromDraws(diff, r.level, r.resamples, r.seed, (rng) => {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < sa.n; i++) s1 += a[rng.int(sa.n)];
      for (let i = 0; i < sb.n; i++) s2 += b[rng.int(sb.n)];
      return s1 / sa.n - s2 / sb.n;
    }, 'bootstrap percentile interval of the difference of means, each side resampled on its own');
  } else {
    const half = studentTQuantile(1 - (1 - r.level) / 2, df) * se;
    interval = { method: 'welch-t', level: r.level, low: diff - half, high: diff + half, estimate: diff, df, reason: "Welch's t interval of the difference of means; assumes independent runs and roughly normal means" };
  }
  const t = diff / se;
  const test: TestStatistic = { name: 'welch-t', statistic: t, df, pValue: studentTTwoSided(t, df) };
  const verdict = byInterval(interval, threshold);
  return { ...base, verdict, basis: 'statistical', interval, test, decidedBy: 'interval', reason: `${words(verdict)}: difference of means ${fmt(diff)}, ${Math.round(r.level * 100)}% interval ${fmt(interval.low)} to ${fmt(interval.high)} (${interval.method}) against threshold ${fmt(threshold)}, ${sa.n} and ${sb.n} runs` };
}

/**
 * The one question "is A different from B by more than noise?". `paired: true` when both samples come from the
 * same seeds in the same order (use `pairBySeed` to line them up), `false` otherwise. See `Verdict` for the words.
 */
export function compare(a: readonly number[], b: readonly number[], options: CompareOptions & { paired: boolean }): Comparison {
  return options.paired ? comparePaired(a, b, options) : compareUnpaired(a, b, options);
}

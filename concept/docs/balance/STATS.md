# STATS: the arithmetic of comparing runs

`src/rpg/balance/stats/` is a small library of pure functions: no files, no fight, no `node:` or `Bun` imports, so
the Balance Lab page can run it in a browser. Import everything from `src/rpg/balance/stats` (the `index.ts`). The
shapes are in `types.ts`. Tests: `bun test tests/balance_stats.test.ts`.

Everything here works on plain numbers that other parts measured (one value per run, usually one run per seed). The
library never says whether a number is good for the game: it says whether a difference is real, how big it is, and
how sure we can be.

## Rules the whole library follows

- A figure that cannot be computed is `null` with a reason in plain words, never NaN or Infinity. The mean of
  nothing is `null`; the spread of one value is `null`; a ratio over zero is "no ratio".
- NaN or infinity given as a measurement throws an error naming the function: that is a bug upstream.
- Everything random is seeded. The same inputs and seed give the same answer, here and in a browser.
- Band limits, tolerances and thresholds are passed in by the caller. The owner's numbers (section 13 bands and so
  on) are hypotheses kept by CONFIG in `src/rpg/balance/targets/`, not constants of this library.
- Investment stays separate amounts (gold, weapon points, element points, levels, experience, pads). A figure is
  given per amount. Amounts are merged only if you pass weights, and the weights are repeated in the result.

## Which comparison to use

| Situation | Use |
| --- | --- |
| The same scenario on the same seeds, two builds or configurations | `comparePaired` (or `compare` with `paired: true`). Line the runs up with `pairBySeed` first. This is the normal case and needs the fewest runs. |
| Different seeds, or a different number of runs on each side | `compareUnpaired` (or `compare` with `paired: false`). Needs more runs for the same certainty. |
| A scenario with no randomness at all, run once each | any comparison with `deterministic: true`. The verdict is then the plain difference against your threshold, and there is no interval (the result says so). |
| A few seeds give extreme values | `comparePaired` with `decideBy: 'sign-test'`: it only counts which side won on each seed. |
| What one tower or effect adds (with it and without it) | `marginalContribution` |
| Whether two additions work together (section 11.5) | `interaction` (samples) or `interactionValue` (four exact numbers) |
| How a build compares with others of the same investment | `relativeEffectiveness` with the bands |
| One stored value against a new one, for regression | `checkTolerance` |

Why paired: the seed decides much of a run (which enemy is hit first, which crit lands). On the same seed both
builds have the same luck, so the difference per seed has far less noise than either side. In the tests, a two point
effect that is hidden in seed luck of ten points is found in more than 95 of 100 tries with 12 paired seeds.

How many seeds: 3 is the least the library will judge (`minSamples`, change it if you like). With fewer than about
10 the intervals are wide, so small differences come out as "no clear difference". That is honest, not a fault:
run more seeds.

## What the verdict words mean

The difference is always A minus B.

- **clearly higher**: A is higher than B, by more than the threshold you gave (default 0), and the noise between
  seeds cannot explain it. Precisely: the whole confidence interval of the difference lies above the threshold.
- **clearly lower**: the same the other way round.
- **no clear difference**: either the difference is small, or the runs vary so much that it might be luck. It does
  not prove the two are equal; it says we cannot tell them apart with these runs.
- **too few samples**: not enough runs to judge at all. Run more seeds, or, if the scenario has no randomness,
  say so with `deterministic: true`.

The `basis` says what the verdict rests on: `statistical` (an interval over seeds), `constant` (every seed gave the
same difference, so there is no noise to allow for), `deterministic` (one exact run each, as you declared), or
`insufficient`.

The threshold: `minDifference` (an amount) and `minRelativeDifference` (a share of B, for example 0.02 for 2%). A
difference smaller than the threshold is never "clear", however certain. Use it so that tiny but certain differences
are not reported as findings.

For synergy the words are **synergy** (clearly positive: the two together add more than each alone),
**interference** (clearly negative: redundancy or diminishing returns), **no clear interaction** and
**too few samples**.

## The figures in a comparison

- **difference**: mean of A minus mean of B (paired: the mean of the per-seed differences).
- **interval**: a confidence interval of the difference. At level 0.95: if we repeated the whole experiment many
  times, about 95 of 100 such intervals would hold the true difference. Its `method` is named: `t` (Student's t),
  `welch-t` (two independent samples), `normal`, `bootstrap-percentile` (seeded resampling, with `seed` and
  `resamples`), or `none` with the reason.
- **p-value** (`test.pValue`): the chance of a difference at least this large if there were really none. Small
  means unlikely to be luck. The verdict uses the interval, not the p-value.
- **sign test** (paired): on how many seeds A won, lost or tied, and the chance of so uneven a split by luck.
- **effect size**: the difference measured in units of the spread (Cohen's dz when paired, Hedges' g when not).
  Roughly 0.2 small, 0.5 medium, 0.8 large. It says how big, where the verdict says how sure.
- **relativeDifference**: the difference as a share of B's mean, or "no ratio" when B's mean is zero or negative.

## Ratios that refuse

`ratio(a, b)` gives `{ ok: true, value }` or `{ ok: false, value: null, reason, message }`. Reasons:
`zero-reference` (the reference is 0, or at or below `minReference`), `negative-reference`, `reference-not-significant`
(samples: the reference's interval reaches zero, so it is not clearly above it), `too-few-samples`, `not-finite`,
`no-added-investment` (marginal figures). Always check `ok` (or `value !== null`) before using a ratio. A report
should print the message, not a number, when there is no ratio.

## Bands (section 13)

`classifyBand(relative, bands, { neutral, interval })` puts a relative effectiveness (1.3 means 130%) into the bands
you pass. A band has `id`, `low` (inclusive), `high` (exclusive), either may be `null` for open-ended, and
`neutralOnly` for "possible concern above 200% in neutral scenarios" (counted only when `neutral: true`). Write bands
in percent and convert with `bandsFromPercent`. Values in a gap between bands (180 to 200% in the owner's table) get
no band, and the note says so. With an interval, `certain: false` means the interval reaches into another band, and
`bandsAcross` lists every band it touches. Do not call a build overpowered only because it is strong in its intended
scenario: that is what `neutralOnly` is for.

## Every function

Summaries and intervals (`summary.ts`)
- `summarise(values, { percentiles })`: sample size, mean, median, minimum, maximum, sum, standard deviation and
  variance (divisor n minus 1), standard error, coefficient of variation, percentiles (`p5`, `p25` ...), and
  whether every value is the same.
- `mean`, `median`, `variance`, `standardDeviation`, `percentile(values, p)` with p from 0 to 100: each alone.
  Percentiles use one definition, linear interpolation between the two nearest ranks (the default of R, NumPy and
  the spreadsheet function PERCENTILE.INC).
- `tInterval(values, level)`: interval of the mean by Student's t. Assumes independent runs and a roughly normal mean.
- `normalInterval(values, level)`: the same with the normal distribution; for 30 runs or more.
- `bootstrapInterval(values, { seed, resamples, level, statistic })`: seeded resampling interval of any statistic
  (the mean by default). No normality assumed; too narrow below about 8 runs.
- `confidenceInterval(values, { method })`: one of the three by name.

Comparisons (`compare.ts`)
- `pairBySeed(a, b)`: line up `{ seed, value }` lists by seed; seeds on one side only are listed apart.
- `comparePaired(a, b, options)`: per-seed differences, their summary and interval, paired t, sign test, Cohen's dz,
  verdict.
- `compareUnpaired(a, b, options)`: Welch's interval and t, Hedges' g, verdict.
- `compare(a, b, { paired, ... })`: the one question "is this more than noise?".

Ratios and bands (`ratio.ts`)
- `ratio(a, b, options)`: a ratio of two exact numbers, or no ratio with the reason.
- `sampleRatio(a, b, options)`: ratio of two sample means with a bootstrap interval; refuses a reference not clearly
  above zero.
- `relativeEffectiveness(value, comparables, { bands, neutral, interval })`: value over the median of comparable
  builds, with the band.
- `classifyBand`, `bandsFromPercent`, `noRatio`: as above.

The owner's formulas (`formulas.ts`)
- `damageEfficiency({ toHealth, toShield, attempted })`: section 10.3, three ratios (health, shield, both). Assumes
  effective damage has no overkill, healing does not reduce it, and every repeated hit counts on both sides.
- `perInvestment(value, investment, weights?)`: section 10.5, a figure per gold, per weapon point and so on.
- `threatEfficiency(threat, investment, weights?)`: threat eliminated per investment, the same way.
- `marginalUpgradeEfficiency(before, after, options)`: section 16.2, added performance over added investment per
  dimension; with samples, says whether the gain is clear.
- `interactionValue(b, bA, bC, bAC)`: section 11.5 over four exact numbers.
- `interaction({ base, withA, withC, withBoth }, options)`: the same with its noise and a verdict; paired (same
  seeds in all four arms) by default.
- `marginalContribution(withIt, withoutIt, options)`: what an effect or tower adds (counterfactual pair).

Dominance (`dominance.ts`)
- `dominance(a, b, options)`: `a`, `b`, `equal` or `neither` over the scenarios, with a tolerance; per scenario
  higher or lower can be better.
- `dominates(a, b, options)`: true when A is at least as good everywhere and better somewhere.
- `nonDominated(builds, options)`: the builds nobody beats everywhere, and who beats the others.
- `strictlyDominatedBranches(branches, options)`: section 18.2, branches another branch of the same group beats
  everywhere, with the margins. Set the tolerance to about the size of the noise.

Seeded helpers (`random.ts`, `sampling.ts`)
- `createRng(seed)`: mulberry32, the same generator as the game; `next`, `int`, `normal`, `state`.
- `hashSeed(...parts)`: a stable seed from names and numbers, so each part of a batch gets its own seed.
- `shuffle(items, seed)`, `sampleWithoutReplacement(items, k, seed)`.
- `combinationCount(sizes)`, `allCombinations(sizes, max)`: the full space, refused above `max` (default 10000).
- `pairwiseCoverage(sizes, { seed })`: a short list of builds in which every pair of options of two choices appears
  at least once (section 8.5). `uncoveredPairs(sizes, rows)` checks any list.
- `latinSample(sizes, count, seed)`: a seeded sample of the space that uses each option as evenly as possible.
- `rowsToValues(factors, rows)`: turn option numbers back into the options.

Big batches (`stream.ts`)
- `createAccumulator({ reservoirSize, seed })`: add values one by one; mean, spread, minimum, maximum and sum exact,
  median and percentiles from a fixed-size reservoir (exact until it fills, then marked `approximate`).
- `accumulatorFromState(state)` and `merge`: continue or combine accumulators from parallel workers.

Regression (`tolerance.ts`)
- `checkTolerance(value, baseline, { warn, fail, direction })`: `pass`, `warn` or `fail` with the reason; each limit
  is the larger of an absolute amount and a share of the baseline. For noisy samples, compare first.

Distributions (`numeric.ts`): `normalCdf`, `normalQuantile`, `studentTCdf`, `studentTQuantile`, `studentTTwoSided`,
`signTestPValue`, `incompleteBeta`, `logGamma`. Needed inside; exported for anyone who wants them.

## An example that runs

```ts
import { comparePaired, relativeEffectiveness, bandsFromPercent, interaction } from './src/rpg/balance/stats';
const withGravity = [412, 398, 430, 405, 421, 399, 417, 410];
const without = [380, 371, 402, 377, 390, 368, 385, 379];
comparePaired(withGravity, without).reason;
// A is clearly higher: mean difference 30, 95% interval 28.328 to 31.672 (t) against threshold 0, 8 paired seeds
const bands = bandsFromPercent([{ id: 'strong counter', low: 130, high: 180 }, { id: 'generally effective', low: 90, high: 130 }]);
relativeEffectiveness(150, [80, 100, 120], { bands }).classification?.band; // 'strong counter' (ratio 1.5)
relativeEffectiveness(10, [0, 0, 5]).ratio.message; // no ratio: the reference 0 is zero
```

## What it does not do

- No multiple-comparison correction: when a matrix makes hundreds of comparisons at 95%, about 5 in 100 "clear"
  verdicts on equal builds are luck. Use a higher `level` (0.99) or a practical threshold for big matrices, and
  re-run a finding on fresh seeds before reporting it.
- No test of rank (Mann and Whitney) for unpaired samples, no regression models, no power calculation.
- Reservoir percentiles after merging are estimates; moments are exact.
- It does not decide which figure to compare or which builds are comparable: the benchmarks do.

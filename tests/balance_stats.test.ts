import { describe, expect, test } from 'bun:test';
import { Rng as GameRng } from '../src/rpg/sim/board';
import {
  type Band,
  accumulatorFromState,
  allCombinations,
  bandsFromPercent,
  bootstrapInterval,
  classifyBand,
  combinationCount,
  compare,
  comparePaired,
  compareUnpaired,
  confidenceInterval,
  createAccumulator,
  createRng,
  checkTolerance,
  damageEfficiency,
  dominance,
  dominates,
  hashSeed,
  interaction,
  interactionValue,
  latinSample,
  marginalContribution,
  marginalUpgradeEfficiency,
  mean,
  median,
  nonDominated,
  normalCdf,
  normalInterval,
  normalQuantile,
  pairBySeed,
  pairwiseCoverage,
  percentile,
  perInvestment,
  ratio,
  relativeEffectiveness,
  rowsToValues,
  sampleRatio,
  sampleWithoutReplacement,
  shuffle,
  signTestPValue,
  standardDeviation,
  strictlyDominatedBranches,
  studentTCdf,
  studentTQuantile,
  studentTTwoSided,
  summarise,
  tInterval,
  threatEfficiency,
  uncoveredPairs,
} from '../src/rpg/balance/stats';

/** The owner's section 13 bands, written here only as test data (the real ones live in CONFIG's targets). */
const OWNER_BANDS: Band[] = bandsFromPercent([
  { id: 'strong-counter', low: 130, high: 180 },
  { id: 'generally-effective', low: 90, high: 130 },
  { id: 'situational', low: 65, high: 90 },
  { id: 'natural-weakness', low: 30, high: 65 },
  { id: 'possible-concern', low: 200, high: null, neutralOnly: true },
]);

function normals(rng: ReturnType<typeof createRng>, n: number, mu = 0, sd = 1): number[] {
  return Array.from({ length: n }, () => mu + sd * rng.normal());
}

describe('summaries', () => {
  test('hand-computed sample', () => {
    const s = summarise([2, 4, 4, 4, 5, 5, 7, 9], { percentiles: [25, 75, 10] });
    expect(s.n).toBe(8);
    expect(s.mean).toBe(5);
    expect(s.median).toBe(4.5);
    expect(s.min).toBe(2);
    expect(s.max).toBe(9);
    expect(s.sum).toBe(40);
    expect(s.variance!).toBeCloseTo(32 / 7, 12);
    expect(s.sd!).toBeCloseTo(Math.sqrt(32 / 7), 12);
    expect(s.standardError!).toBeCloseTo(Math.sqrt(32 / 7) / Math.sqrt(8), 12);
    expect(s.percentiles.p25).toBe(4);
    expect(s.percentiles.p75).toBe(5.5);
    expect(s.percentiles.p10).toBeCloseTo(2 + 0.7 * 2, 12);
    expect(s.percentileMethod).toBe('linear');
    expect(s.constant).toBe(false);
  });
  test('percentile is linear (type 7)', () => {
    expect(percentile([4, 1, 3, 2], 10)).toBeCloseTo(1.3, 12);
    expect(percentile([4, 1, 3, 2], 0)).toBe(1);
    expect(percentile([4, 1, 3, 2], 100)).toBe(4);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([])).toBeNull();
    expect(() => percentile([1], 101)).toThrow();
  });
  test('empty and single samples are honest', () => {
    const e = summarise([]);
    expect(e.n).toBe(0);
    expect(e.mean).toBeNull();
    expect(e.percentiles).toEqual({});
    const one = summarise([7]);
    expect(one.mean).toBe(7);
    expect(one.sd).toBeNull();
    expect(one.constant).toBe(true);
    expect(mean([])).toBeNull();
    expect(standardDeviation([1])).toBeNull();
    expect(tInterval([7]).method).toBe('none');
    expect(tInterval([7]).reason).toContain('at least 2');
  });
  test('non-finite values throw', () => {
    expect(() => summarise([1, NaN])).toThrow(RangeError);
    expect(() => mean([Infinity])).toThrow(RangeError);
  });
});

describe('distributions', () => {
  test('known quantiles and probabilities', () => {
    expect(studentTQuantile(0.975, 10)).toBeCloseTo(2.228138852, 7);
    expect(studentTQuantile(0.975, 1)).toBeCloseTo(12.70620474, 6);
    expect(studentTQuantile(0.975, 4)).toBeCloseTo(2.776445105, 7);
    expect(studentTQuantile(0.025, 4)).toBeCloseTo(-2.776445105, 7);
    expect(studentTCdf(0, 5)).toBeCloseTo(0.5, 12);
    expect(studentTTwoSided(2.228138852, 10)).toBeCloseTo(0.05, 6);
    expect(normalQuantile(0.975)).toBeCloseTo(1.959963985, 7);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232306, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.9750021, 6);
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
  });
  test('sign test is the exact binomial', () => {
    expect(signTestPValue(9, 1)).toBeCloseTo(22 / 1024, 12);
    expect(signTestPValue(5, 0)).toBeCloseTo(2 / 32, 12);
    expect(signTestPValue(5, 5)).toBe(1);
    expect(signTestPValue(0, 0)).toBe(1);
  });
});

describe('intervals', () => {
  test('t interval by hand', () => {
    const iv = tInterval([1, 2, 3, 4, 5]);
    const half = 2.776445105 * Math.sqrt(2.5) / Math.sqrt(5);
    expect(iv.method).toBe('t');
    expect(iv.df).toBe(4);
    expect(iv.low!).toBeCloseTo(3 - half, 6);
    expect(iv.high!).toBeCloseTo(3 + half, 6);
  });
  test('normal interval by hand', () => {
    const iv = normalInterval([1, 2, 3, 4, 5], 0.95);
    expect(iv.method).toBe('normal');
    expect(iv.high! - 3).toBeCloseTo(1.959963985 * Math.sqrt(0.5), 6);
  });
  test('bootstrap is seeded and named', () => {
    const xs = [3, 7, 1, 9, 4, 6, 2, 8, 5, 5];
    const a = bootstrapInterval(xs, { seed: 7 });
    const b = bootstrapInterval(xs, { seed: 7 });
    const c = bootstrapInterval(xs, { seed: 8 });
    expect(a).toEqual(b);
    expect(c).not.toEqual(a);
    expect(a.method).toBe('bootstrap-percentile');
    expect(a.seed).toBe(7);
    expect(a.low!).toBeLessThan(5);
    expect(a.high!).toBeGreaterThan(5);
    const med = bootstrapInterval(xs, { statistic: (s) => median(s)! });
    expect(med.estimate).toBe(5);
    expect(confidenceInterval(xs, { method: 'bootstrap', seed: 7 })).toEqual(a);
    expect(confidenceInterval(xs).method).toBe('t');
  });
  test('t interval covers the true mean about 95% of the time', () => {
    const rng = createRng(123);
    let hit = 0;
    const trials = 400;
    for (let t = 0; t < trials; t++) {
      const iv = tInterval(normals(rng, 10, 50, 8));
      if (iv.low! <= 50 && 50 <= iv.high!) hit++;
    }
    expect(hit / trials).toBeGreaterThan(0.92);
    expect(hit / trials).toBeLessThan(0.98);
  });
  test('bootstrap covers the true mean of a skewed distribution roughly 95% of the time', () => {
    const rng = createRng(9);
    let hit = 0;
    const trials = 150;
    for (let t = 0; t < trials; t++) {
      const xs = Array.from({ length: 40 }, () => -Math.log(1 - rng.next())); // exponential, mean 1
      const iv = bootstrapInterval(xs, { seed: t, resamples: 500 });
      if (iv.low! <= 1 && 1 <= iv.high!) hit++;
    }
    expect(hit / trials).toBeGreaterThan(0.86);
    expect(hit / trials).toBeLessThan(0.99);
  });
});

describe('paired and unpaired comparisons', () => {
  test('paired by hand', () => {
    const c = comparePaired([10, 12, 11, 13, 12], [9, 10, 10, 11, 10]);
    expect(c.kind).toBe('paired');
    expect(c.difference).toBeCloseTo(1.6, 12);
    expect(c.differences!.sd!).toBeCloseTo(Math.sqrt(0.3), 12);
    const se = Math.sqrt(0.3) / Math.sqrt(5);
    expect(c.test.statistic!).toBeCloseTo(1.6 / se, 9);
    expect(c.interval.low!).toBeCloseTo(1.6 - 2.776445105 * se, 6);
    expect(c.signTest!.wins).toBe(5);
    expect(c.signTest!.losses + c.signTest!.ties).toBe(0);
    expect(c.signTest!.pValue).toBeCloseTo(2 / 32, 12);
    expect(c.effectSize.value!).toBeCloseTo(1.6 / Math.sqrt(0.3), 9);
    expect(c.verdict).toBe('clearly-higher');
    expect(c.basis).toBe('statistical');
    expect(c.relativeDifference.value!).toBeCloseTo(1.6 / 10, 12);
    expect(c.reason).toContain('clearly higher');
    // the same data by sign test: 5 of 5 is p = 0.0625, not enough at 95%
    expect(comparePaired([10, 12, 11, 13, 12], [9, 10, 10, 11, 10], { decideBy: 'sign-test' }).verdict).toBe('no-clear-difference');
    // a practical threshold larger than the effect
    expect(comparePaired([10, 12, 11, 13, 12], [9, 10, 10, 11, 10], { minDifference: 1 }).verdict).toBe('no-clear-difference');
    expect(comparePaired([9, 10, 10, 11, 10], [10, 12, 11, 13, 12]).verdict).toBe('clearly-lower');
  });
  test('unpaired by hand (Welch, Hedges)', () => {
    const c = compareUnpaired([1, 2, 3, 4, 5], [3, 4, 5, 6, 7]);
    expect(c.difference).toBe(-2);
    expect(c.interval.method).toBe('welch-t');
    expect(c.interval.df!).toBeCloseTo(8, 9);
    expect(c.test.statistic!).toBeCloseTo(-2, 12);
    expect(c.interval.low!).toBeCloseTo(-2 - 2.306004135, 6);
    expect(c.verdict).toBe('no-clear-difference');
    expect(c.effectSize.value!).toBeCloseTo((-2 / Math.sqrt(2.5)) * (1 - 3 / 31), 9);
    expect(compareUnpaired([1, 2, 3, 4, 5], [13, 14, 15, 16, 17]).verdict).toBe('clearly-lower');
  });
  test('too few samples, constant and deterministic cases', () => {
    expect(comparePaired([1, 2], [0, 0]).verdict).toBe('too-few-samples');
    expect(comparePaired([], []).verdict).toBe('too-few-samples');
    const det = comparePaired([5], [4], { deterministic: true });
    expect(det.verdict).toBe('clearly-higher');
    expect(det.basis).toBe('deterministic');
    expect(det.interval.method).toBe('none');
    expect(det.interval.reason).toContain('deterministic');
    expect(comparePaired([5], [4]).verdict).toBe('too-few-samples');
    expect(compareUnpaired([5], [5], { deterministic: true }).verdict).toBe('no-clear-difference');
    const same = comparePaired([3, 4, 5], [3, 4, 5]);
    expect(same.basis).toBe('constant');
    expect(same.verdict).toBe('no-clear-difference');
    const shift = comparePaired([4, 5, 6], [3, 4, 5]);
    expect(shift.basis).toBe('constant');
    expect(shift.verdict).toBe('clearly-higher');
    expect(() => comparePaired([1, 2, 3], [1, 2])).toThrow();
  });
  test('false alarms stay near 5% and a real effect is found', () => {
    const rng = createRng(77);
    let alarms = 0;
    let found = 0;
    let unpairedAlarms = 0;
    for (let t = 0; t < 300; t++) {
      const seedLuck = normals(rng, 12, 0, 10);
      const a = seedLuck.map((l) => 100 + l + rng.normal());
      const b = seedLuck.map((l) => 100 + l + rng.normal());
      if (compare(a, b, { paired: true }).verdict !== 'no-clear-difference') alarms++;
      if (compare(a, normals(rng, 12, 100, 10), { paired: false }).verdict !== 'no-clear-difference') unpairedAlarms++;
      const c = seedLuck.map((l) => 102 + l + rng.normal());
      if (comparePaired(c, b).verdict === 'clearly-higher') found++;
    }
    expect(alarms / 300).toBeLessThan(0.1);
    expect(unpairedAlarms / 300).toBeLessThan(0.1);
    // pairing removes the seed's luck (sd 10): a 2 point effect with noise 1.4 per pair is found almost always
    expect(found / 300).toBeGreaterThan(0.95);
  });
  test('bootstrap interval as the verdict basis is seeded', () => {
    const a = [10, 12, 11, 13, 12, 11, 12, 13];
    const b = [9, 10, 10, 11, 10, 10, 11, 11];
    const x = comparePaired(a, b, { intervalMethod: 'bootstrap', seed: 3 });
    expect(x).toEqual(comparePaired(a, b, { intervalMethod: 'bootstrap', seed: 3 }));
    expect(x.interval.method).toBe('bootstrap-percentile');
    expect(x.verdict).toBe('clearly-higher');
  });
  test('pairBySeed lines up seeds', () => {
    const p = pairBySeed(
      [{ seed: 3, value: 30 }, { seed: 1, value: 10 }, { seed: 9, value: 90 }],
      [{ seed: 1, value: 1 }, { seed: 3, value: 3 }, { seed: 4, value: 4 }],
    );
    expect(p).toEqual({ seeds: [1, 3], a: [10, 30], b: [1, 3], onlyA: [9], onlyB: [4] });
    expect(() => pairBySeed([{ seed: 1, value: 1 }, { seed: 1, value: 2 }], [])).toThrow();
  });
});

describe('ratios and bands', () => {
  test('plain ratios refuse zero and negative references', () => {
    expect(ratio(6, 3)).toEqual({ ok: true, value: 2, numerator: 6, reference: 3 });
    const z = ratio(5, 0);
    expect(z.ok).toBe(false);
    expect(z.value).toBeNull();
    if (!z.ok) expect(z.reason).toBe('zero-reference');
    const n = ratio(5, -1);
    if (!n.ok) expect(n.reason).toBe('negative-reference');
    expect(ratio(5, -1, { allowNegative: true }).value).toBe(-5);
    const small = ratio(5, 0.5, { minReference: 1 });
    if (!small.ok) expect(small.reason).toBe('zero-reference');
    const nf = ratio(NaN, 1);
    if (!nf.ok) expect(nf.reason).toBe('not-finite');
  });
  test('sample ratios refuse an insignificant reference', () => {
    const r = sampleRatio([5, 6, 5, 6, 5], [0.1, -0.1, 0.2, 0, -0.05], { allowNegative: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('reference-not-significant');
    const r2 = sampleRatio([5, 6, 5], [0.2, 0.01, 0.3]);
    if (!r2.ok) expect(r2.reason).toBe('reference-not-significant');
    const few = sampleRatio([5, 6], [3, 4]);
    if (!few.ok) expect(few.reason).toBe('too-few-samples');
    const exact = sampleRatio([6], [3], { deterministic: true });
    expect(exact.value).toBe(2);
    expect(exact.ok && exact.interval?.method).toBe('none');
    const ok = sampleRatio([20, 22, 18, 20, 20], [10, 11, 9, 10, 10], { paired: true });
    expect(ok.value).toBeCloseTo(2, 12);
    expect(ok.ok && ok.interval!.low!).toBeCloseTo(2, 9);
    expect(ok.ok && ok.interval!.high!).toBeCloseTo(2, 9);
    const unpaired = sampleRatio([20, 22, 18, 20, 20], [10, 11, 9, 10, 10]);
    expect(unpaired.ok && unpaired.interval!.low!).toBeLessThan(2);
  });
  test('bands of section 13 as data', () => {
    expect(classifyBand(1.5, OWNER_BANDS).band).toBe('strong-counter');
    expect(classifyBand(1.3, OWNER_BANDS).band).toBe('strong-counter');
    expect(classifyBand(1.0, OWNER_BANDS).band).toBe('generally-effective');
    expect(classifyBand(0.7, OWNER_BANDS).band).toBe('situational');
    expect(classifyBand(0.4, OWNER_BANDS).band).toBe('natural-weakness');
    expect(classifyBand(0.2, OWNER_BANDS).band).toBeNull();
    expect(classifyBand(1.9, OWNER_BANDS).band).toBeNull();
    expect(classifyBand(1.9, OWNER_BANDS).note).toContain('no band');
    expect(classifyBand(2.5, OWNER_BANDS).band).toBeNull();
    expect(classifyBand(2.5, OWNER_BANDS, { neutral: true }).band).toBe('possible-concern');
    expect(classifyBand(null, OWNER_BANDS).band).toBeNull();
    const unsure = classifyBand(1.4, OWNER_BANDS, { interval: { low: 1.2, high: 1.6 } });
    expect(unsure.certain).toBe(false);
    expect(unsure.bandsAcross).toEqual(['strong-counter', 'generally-effective']);
    expect(classifyBand(1.4, OWNER_BANDS, { interval: { low: 1.35, high: 1.6 } }).certain).toBe(true);
  });
  test('relative effectiveness against the median of comparables', () => {
    const r = relativeEffectiveness(150, [80, 100, 120], { bands: OWNER_BANDS });
    expect(r.median).toBe(100);
    expect(r.ratio.value).toBe(1.5);
    expect(r.classification!.band).toBe('strong-counter');
    const u = relativeEffectiveness(150, [80, 100, 120], { bands: OWNER_BANDS, interval: { low: 120, high: 170 } });
    expect(u.classification!.certain).toBe(false);
    const zero = relativeEffectiveness(10, [0, 0, 5], { bands: OWNER_BANDS });
    expect(zero.ratio.ok).toBe(false);
    expect(zero.classification!.band).toBeNull();
    expect(relativeEffectiveness(10, []).ratio.ok).toBe(false);
  });
});

describe("the owner's formulas", () => {
  test('damage efficiency: the railgun example of 10.2', () => {
    const e = damageEfficiency({ toHealth: 10, toShield: 0, attempted: 140 });
    expect(e.total.value!).toBeCloseTo(10 / 140, 12);
    expect(e.shield.value).toBe(0);
    expect(damageEfficiency({ toHealth: 0, toShield: 0, attempted: 0 }).total.ok).toBe(false);
  });
  test('per investment stays per dimension unless weights are given', () => {
    const p = perInvestment(100, { gold: 50, weaponPoints: 2, elementPoints: 0 });
    expect(p.perDimension.gold.value).toBe(2);
    expect(p.perDimension.weaponPoints.value).toBe(50);
    expect(p.perDimension.elementPoints.ok).toBe(false);
    expect(p.weighted).toBeUndefined();
    const w = threatEfficiency(100, { gold: 50, weaponPoints: 2 }, { gold: 1, weaponPoints: 25 });
    expect(w.weighted!.denominator).toBe(100);
    expect(w.weighted!.ratio.value).toBe(1);
    expect(w.weighted!.weights).toEqual({ gold: 1, weaponPoints: 25 });
    expect(() => perInvestment(1, { gold: -1 })).toThrow();
  });
  test('marginal upgrade efficiency, exact and over samples', () => {
    const m = marginalUpgradeEfficiency({ performance: 100, investment: { gold: 100, weaponPoints: 0, levels: 3 } }, { performance: 150, investment: { gold: 150, weaponPoints: 1, levels: 3 } });
    expect(m.gain).toBe(50);
    expect(m.added).toEqual({ gold: 50, weaponPoints: 1, levels: 0 });
    expect(m.perDimension.gold.value).toBe(1);
    expect(m.perDimension.weaponPoints.value).toBe(50);
    expect(m.perDimension.levels.ok).toBe(false);
    if (!m.perDimension.levels.ok) expect(m.perDimension.levels.reason).toBe('no-added-investment');
    const s = marginalUpgradeEfficiency({ performance: [100, 104, 98, 101, 97], investment: { gold: 100 } }, { performance: [101, 103, 99, 100, 98], investment: { gold: 120 } });
    expect(s.gainComparison!.kind).toBe('paired');
    expect(s.gainClear).toBe(false);
    expect(s.perDimension.gold.value!).toBeCloseTo(0.2 / 20, 12);
  });
  test('interaction value of 11.5', () => {
    expect(interactionValue(10, 15, 14, 25)).toBe(6);
    const exact = interaction({ base: [10, 11, 9, 10], withA: [15, 16, 14, 15], withC: [14, 15, 13, 14], withBoth: [25, 26, 24, 25] });
    expect(exact.value).toBe(6);
    expect(exact.marginalA).toBe(5);
    expect(exact.marginalC).toBe(4);
    expect(exact.relative.value).toBeCloseTo(6 / 5, 12);
    expect(exact.basis).toBe('constant');
    expect(exact.verdict).toBe('synergy');
    const det = interaction({ base: [10], withA: [15], withC: [14], withBoth: [17] }, { deterministic: true });
    expect(det.value).toBe(-2);
    expect(det.verdict).toBe('interference');
    expect(det.interval.method).toBe('none');
    expect(interaction({ base: [10], withA: [15], withC: [14], withBoth: [17] }).verdict).toBe('too-few-samples');
  });
  test('interaction with noise: paired and unpaired', () => {
    const rng = createRng(5);
    let wrong = 0;
    let found = 0;
    for (let t = 0; t < 100; t++) {
      const luck = normals(rng, 15, 0, 5);
      const arm = (shift: number) => luck.map((l) => 100 + shift + l + rng.normal());
      const none = interaction({ base: arm(0), withA: arm(10), withC: arm(8), withBoth: arm(18) });
      if (none.verdict !== 'no-clear-interaction') wrong++;
      const syn = interaction({ base: arm(0), withA: arm(10), withC: arm(8), withBoth: arm(23) });
      if (syn.verdict === 'synergy') found++;
    }
    expect(wrong).toBeLessThan(12);
    expect(found).toBeGreaterThan(90);
    // unpaired by hand: four arms with variance 1 each and n = 4: se = sqrt(4 * 1 / 4) = 1
    const u = interaction({ base: [9, 10, 11, 10].map((x) => x - 0), withA: [14, 15, 16, 15], withC: [13, 14, 15, 14], withBoth: [24, 25, 26, 25] }, { paired: false });
    const v = summarise([9, 10, 11, 10]).variance!;
    expect(u.standardError!).toBeCloseTo(Math.sqrt((4 * v) / 4), 12);
    expect(u.value).toBe(6);
    expect(u.interval.df!).toBeCloseTo(12, 9);
    expect(u.verdict).toBe('synergy');
  });
  test('marginal contribution of a counterfactual pair', () => {
    const m = marginalContribution([12, 14, 13, 15, 14], [10, 12, 11, 13, 12]);
    expect(m.contribution).toBe(2);
    expect(m.relative.value!).toBeCloseTo(2 / 11.6, 12);
    expect(m.comparison.basis).toBe('constant');
    expect(m.comparison.verdict).toBe('clearly-higher');
  });
});

describe('dominance', () => {
  test('pairs of builds', () => {
    expect(dominance([3, 3, 3], [2, 3, 3])).toBe('a');
    expect(dominance([2, 3, 3], [3, 3, 3])).toBe('b');
    expect(dominance([3, 3, 3], [2, 3, 3], { tolerance: 1 })).toBe('equal');
    expect(dominance([3, 1], [1, 3])).toBe('neither');
    expect(dominance([100, 50], [95, 50], { relativeTolerance: 0.1 })).toBe('equal');
    expect(dominance([1, 5], [2, 5], { higherIsBetter: false })).toBe('a');
    expect(dominance([1, 5], [2, 4], { higherIsBetter: [false, true] })).toBe('a');
    expect(dominates([3, 3], [3, 3])).toBe(false);
    expect(() => dominance([1], [1, 2])).toThrow();
  });
  test('the front and dominated branches', () => {
    const builds = [
      { id: 'X', scores: [3, 3] },
      { id: 'Y', scores: [2, 2] },
      { id: 'Z', scores: [4, 1] },
    ];
    expect(nonDominated(builds)).toEqual({ front: ['X', 'Z'], dominatedBy: { Y: ['X'] } });
    const branches = [
      { id: 'gunner.a', group: 'gunner', scores: [5, 5, 5] },
      { id: 'gunner.b', group: 'gunner', scores: [4, 5, 3] },
      { id: 'gunner.c', group: 'gunner', scores: [6, 1, 9] },
      { id: 'cannon.a', group: 'cannon', scores: [1, 1, 1] },
    ];
    const d = strictlyDominatedBranches(branches);
    expect(d).toEqual([{ id: 'gunner.b', group: 'gunner', dominatedBy: ['gunner.a'], margins: { 'gunner.a': { min: 0, max: 2 } } }]);
    expect(strictlyDominatedBranches(branches, { tolerance: 2 })).toEqual([]);
  });
});

describe('seeded helpers', () => {
  test('the generator matches the game (mulberry32) and is reproducible', () => {
    const ours = createRng(42);
    const game = new GameRng(42);
    for (let i = 0; i < 20; i++) expect(ours.next()).toBe(game.next());
    const a = createRng(7);
    const xs = [a.next(), a.next()];
    const b = createRng(7);
    expect([b.next(), b.next()]).toEqual(xs);
    const c = createRng(a.state());
    expect(c.next()).toBe(a.next());
    expect(() => a.int(0)).toThrow();
    const r = createRng(1);
    const ns = Array.from({ length: 20000 }, () => r.normal());
    expect(Math.abs(mean(ns)!)).toBeLessThan(0.03);
    expect(Math.abs(standardDeviation(ns)! - 1)).toBeLessThan(0.03);
  });
  test('hashSeed is FNV-1a and stable', () => {
    expect(hashSeed('a')).toBe(0xe40c292c);
    expect(hashSeed('matrix', 'cannon', 3)).toBe(hashSeed('matrix', 'cannon', 3));
    expect(hashSeed('ab', 'c')).not.toBe(hashSeed('a', 'bc'));
  });
  test('shuffle and sampling without replacement', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8];
    expect(shuffle(items, 3).sort()).toEqual(items);
    expect(shuffle(items, 3)).toEqual(shuffle(items, 3));
    const s = sampleWithoutReplacement(items, 5, 11);
    expect(new Set(s).size).toBe(5);
    expect(() => sampleWithoutReplacement(items, 9, 1)).toThrow();
    const counts = [0, 0, 0, 0];
    for (let seed = 0; seed < 4000; seed++) counts[sampleWithoutReplacement([0, 1, 2, 3], 1, seed)[0]]++;
    for (const c of counts) expect(Math.abs(c - 1000)).toBeLessThan(120);
  });
});

describe('sampling a build space', () => {
  test('exhaustive for small spaces', () => {
    expect(combinationCount([2, 3])).toBe(6);
    expect(allCombinations([2, 3])).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
    expect(() => allCombinations([10, 10, 10], 999)).toThrow();
    expect(rowsToValues<string | number>([['a', 'b'], [1, 2, 3]], [[1, 2]])).toEqual([['b', 3]]);
  });
  test('pairwise coverage covers every pair with few rows', () => {
    for (const sizes of [[3, 3, 3, 3], [5, 4, 3, 2, 6], [2, 2, 2, 2, 2, 2, 2, 2, 2, 2], [4, 1, 3]]) {
      const rows = pairwiseCoverage(sizes, { seed: 2 });
      expect(uncoveredPairs(sizes, rows)).toEqual([]);
      const sorted = sizes.slice().sort((a, b) => b - a);
      expect(rows.length).toBeGreaterThanOrEqual(sorted[0] * sorted[1]);
      expect(rows.length).toBeLessThanOrEqual(combinationCount(sizes));
    }
    expect(pairwiseCoverage([3, 3, 3, 3], { seed: 2 }).length).toBeLessThanOrEqual(12);
    expect(pairwiseCoverage([2, 2, 2, 2, 2, 2, 2, 2, 2, 2]).length).toBeLessThanOrEqual(10);
    expect(pairwiseCoverage([5, 4, 3], { seed: 4 })).toEqual(pairwiseCoverage([5, 4, 3], { seed: 4 }));
    expect(pairwiseCoverage([3])).toEqual([[0], [1], [2]]);
    expect(pairwiseCoverage([])).toEqual([]);
    expect(uncoveredPairs([2, 2], [[0, 0]]).length).toBe(3);
  });
  test('Latin sampling uses options evenly', () => {
    const rows = latinSample([4, 10, 3], 20, 9);
    expect(rows.length).toBe(20);
    const count = (f: number, size: number) => Array.from({ length: size }, (_, v) => rows.filter((r) => r[f] === v).length);
    expect(count(0, 4)).toEqual([5, 5, 5, 5]);
    expect(count(1, 10)).toEqual(Array(10).fill(2));
    for (const c of count(2, 3)) expect([6, 7]).toContain(c);
    expect(latinSample([4, 10, 3], 20, 9)).toEqual(rows);
    const few = latinSample([100], 4, 1).map((r) => r[0]).sort((a, b) => a - b);
    for (let i = 0; i < 4; i++) expect(Math.floor(few[i] / 25)).toBe(i);
  });
});

describe('streaming accumulator', () => {
  test('exact while the reservoir holds everything', () => {
    const xs = Array.from({ length: 500 }, (_, i) => (i * 37) % 101);
    const acc = createAccumulator({ reservoirSize: 1000 });
    acc.addAll(xs);
    const s = acc.summary();
    const ref = summarise(xs);
    expect(s.approximate).toBe(false);
    expect(s.n).toBe(500);
    expect(s.mean!).toBeCloseTo(ref.mean!, 10);
    expect(s.sd!).toBeCloseTo(ref.sd!, 10);
    expect(s.median).toBe(ref.median);
    expect(s.percentiles).toEqual(ref.percentiles);
    expect(s.min).toBe(ref.min);
    expect(s.max).toBe(ref.max);
    expect(() => acc.add(NaN)).toThrow();
  });
  test('moments exact and percentiles close with a small reservoir; merging and state', () => {
    const rng = createRng(3);
    const xs = normals(rng, 20000, 10, 2);
    const ref = summarise(xs);
    const acc = createAccumulator({ reservoirSize: 400, seed: 5 });
    acc.addAll(xs);
    const s = acc.summary();
    expect(s.approximate).toBe(true);
    expect(s.mean!).toBeCloseTo(ref.mean!, 9);
    expect(s.sd!).toBeCloseTo(ref.sd!, 9);
    expect(Math.abs(s.median! - ref.median!)).toBeLessThan(0.3);
    expect(Math.abs(s.percentiles.p95 - ref.percentiles.p95)).toBeLessThan(0.5);
    const left = createAccumulator({ reservoirSize: 400, seed: 1 });
    const right = createAccumulator({ reservoirSize: 400, seed: 2 });
    left.addAll(xs.slice(0, 7000));
    right.addAll(xs.slice(7000));
    left.merge(right.state());
    const m = left.summary();
    expect(m.n).toBe(20000);
    expect(m.mean!).toBeCloseTo(ref.mean!, 9);
    expect(m.sd!).toBeCloseTo(ref.sd!, 9);
    expect(m.sum).toBeCloseTo(ref.sum, 6);
    expect(Math.abs(m.median! - ref.median!)).toBeLessThan(0.3);
    // state round trip continues identically
    const a = createAccumulator({ reservoirSize: 10, seed: 8 });
    a.addAll([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const b = accumulatorFromState(JSON.parse(JSON.stringify(a.state())));
    a.addAll([13, 14, 15, 16, 17]);
    b.addAll([13, 14, 15, 16, 17]);
    expect(b.state()).toEqual(a.state());
    // small merges stay exact
    const p = createAccumulator();
    const q = createAccumulator();
    p.addAll([1, 2, 3]);
    q.addAll([4, 5]);
    p.merge(q);
    expect(p.summary()).toEqual({ ...summarise([1, 2, 3, 4, 5]), approximate: false });
  });
});

describe('tolerance', () => {
  const opts = { warn: { relative: 0.02 }, fail: { relative: 0.1, absolute: 1 } };
  test('pass, warn, fail with reasons', () => {
    expect(checkTolerance(101, 100, opts).status).toBe('pass');
    const w = checkTolerance(105, 100, opts);
    expect(w.status).toBe('warn');
    expect(w.relativeDifference).toBeCloseTo(0.05, 12);
    expect(w.reason).toContain('warn limit 2');
    expect(checkTolerance(115, 100, opts).status).toBe('fail');
    expect(checkTolerance(115, 100, { ...opts, direction: 'decrease' }).status).toBe('pass');
    expect(checkTolerance(85, 100, { ...opts, direction: 'decrease' }).status).toBe('fail');
    expect(checkTolerance(0.5, 0, opts).status).toBe('warn');
    expect(checkTolerance(0.5, 0, opts).relativeDifference).toBeNull();
    expect(checkTolerance(NaN, 1).status).toBe('fail');
    expect(checkTolerance(1, 1).status).toBe('pass');
    expect(checkTolerance(1.0001, 1).status).toBe('warn');
    expect(checkTolerance(500, 100, { warn: { relative: 0.5 } }).status).toBe('warn');
  });
});

/** STATS: the arithmetic of comparing runs. Pure functions; see concept/docs/balance/STATS.md. */
export * from './types';
export { logGamma, incompleteBeta, studentTCdf, studentTTwoSided, studentTQuantile, normalCdf, normalQuantile, signTestPValue } from './numeric';
export { createRng, hashSeed, shuffle, sampleWithoutReplacement } from './random';
export {
  DEFAULT_PERCENTILES,
  DEFAULT_LEVEL,
  DEFAULT_RESAMPLES,
  DEFAULT_SEED,
  mean,
  variance,
  standardDeviation,
  percentile,
  median,
  percentileKey,
  summarise,
  tInterval,
  normalInterval,
  bootstrapInterval,
  confidenceInterval,
} from './summary';
export { pairBySeed, comparePaired, compareUnpaired, compare } from './compare';
export { ratio, sampleRatio, noRatio, bandsFromPercent, classifyBand, relativeEffectiveness } from './ratio';
export { damageEfficiency, perInvestment, threatEfficiency, marginalUpgradeEfficiency, interactionValue, interaction, marginalContribution } from './formulas';
export { dominance, dominates, nonDominated, strictlyDominatedBranches } from './dominance';
export { combinationCount, allCombinations, rowsToValues, uncoveredPairs, pairwiseCoverage, latinSample } from './sampling';
export { createAccumulator, accumulatorFromState } from './stream';
export { checkTolerance } from './tolerance';

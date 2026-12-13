// INVEST: comparisons at equal investment (owner: INVEST; concept/docs/balance/INVEST.md). Five benchmarks, each a
// pure function of its options and a runner, returning one BenchmarkResult (../types.ts):
//   investEqual      invest.equal      alternative defences under the same budget, per dimension
//   investForms      invest.forms      the 18 forms and the plain guns at equal level; second weapons and synergies
//   investKeystones  invest.keystones  the 24 element keystones at equal element points
//   investMarginal   invest.marginal   what each step adds for what it costs
//   investSearch     invest.search     sampling and a seeded search of the build space
// Browser-safe: pass serialRunner (runScenario here) or any Runner; the command passes RUNNER's runBatch.
export { serialRunner, sampleCell, ReproBook, scenariosFile, type Runner, type CommonOptions, type Arm, type Measured } from './common';
export { SITUATIONS, SITUATION_IDS, situation, situationScenario, paceWave, densityAt, intendedOfBest, REFERENCE_WAVE, type Situation } from './palette';
export { metricsOf, investmentOf, asStats, INVESTMENT_DIMENSIONS, METRIC_KEYS, type RunMetrics, type DefenceInvestment } from './measure';
export { allocationOf, ranksKey, formKey, plainKey, lateFormKey, allForms, allKeystones, allSynergies, elementRanks, elementCost, carrierWithElement, branchNodes } from './keys';
export { investEqual, campaignGold, towerPrices, trainingGold, levelFor, goldAlternatives, experienceAlternatives, laneAlternatives, timingAlternatives, EQUAL_KIND, FAMILIES, type EqualOptions } from './equal';
export { investForms, synergySample, FORMS_KIND, type FormsOptions } from './forms';
export { investKeystones, KEYSTONE_INTENDED, KEYSTONE_LEVEL, KEYSTONES_KIND, FULL_CARRIERS, type KeystoneOptions } from './keystones';
export { investMarginal, laneSteps, formSteps, elementSteps, MARGINAL_KIND, type MarginalOptions, type Step } from './marginal';
export { investSearch, keyOfRow, factorSizes, neighboursOf, SEARCH_KIND, type SearchOptions } from './search';

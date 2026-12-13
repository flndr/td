// Regression and stress (owner: REGRESS; concept/docs/balance/REGRESS.md). Browser-safe: the suite, the figures,
// the comparisons and the baselines' shape. Files and processes: src/rpg/balance/commands/regress.ts and stress.ts.
export * from './types';
export { SUITE, PLASMA_PENDING, RELATIONS, STRESS, STRESS_CALIBRATION, seedsOfEntry } from './suite';
export { STANDARD_FIGURES, DEFAULT_TOLERANCES, DEFAULT_TOLERANCE, DEFAULT_RELATION_TOLERANCE, toleranceFor, figureDefs, readFigure, readFigures, meanFigures, invariants, round } from './figures';
export { hashContext, contextNote, toleranceRow, compareScenario, currentMeans, compareRelations, makeBaseline, parseBaseline, summarise, updateCommand, type CompareOptions } from './compare';
export { DEFAULT_STRESS_TOLERANCES, PEAK_FIGURES, droppedFigures, stressEntry, median, perfOf, perfFigures, compareStress, machineSentence, type TimedRun } from './stress';
export { regressBenchmark, stressBenchmark, changeText, type BenchOptions } from './bench';

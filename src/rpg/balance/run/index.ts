// The runner's public entry (RUNNER), browser-safe: scenarios, build keys, running one scenario, batches' plans,
// hashes, recording and replaying. Files and processes: ../io/index.ts.
export * from './types';
export * from '../scenario/types';
export { runScenario, expandSchedule, resultHash, productionHash, DEFAULT_TIME, MAX_TICKS, type ScheduledSpawn } from './run';
export { planBatch, InOrder, type BatchJob, type BatchSummary } from './batch';
export { canonicalJson, hashOf, fightHash, viewHash, stableHash } from './hash';
export { recordFight, replaySession, RECORDED_COMMANDS, type Recorder, type RecordedCommand, type SessionLog } from './record';
export { threatOfEnemy } from './tally';
export { validateScenario, parseScenario, serialiseScenario, scenarioHash, scenarioCanonical, ScenarioError } from '../scenario/validate';
export {
  parseBuildKey, parseBuild, wishFor, allBuilds, placeBuild, spendKey, pointsSpent, bestTile, laneCoverage,
  type BuildKey, type RankItem, type PlaceSpec, type Placed, type BuildSpec, type Wish,
} from '../scenario/build';
export { LANES, boardWaypoints } from '../scenario/lanes';

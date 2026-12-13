// PROGRESS: whole waves, whole games, threat calibration and the economy (concept/docs/balance/PROGRESS.md).
// Browser-safe: every benchmark is a function of its options, a GamePlayer and a JobRunner.
export * from './types';
export { playRecorded, gameScenario, readBoard, policySlug, type PlayOptions } from './record';
export { orderedItems, towerKey, towerSpec, boardTowers, nextElement, VARIANTS, VARIANT_TEXT, type Variant } from './board';
export { waveFacts, BRIEF_KINDS, type BriefKind, type WaveFacts } from './kinds';
export { progressWaves, waveScenario, waveScenarioId, type WavesOptions } from './waves';
export { progressGame, assembleGame, topShare, gini, type GameOptions } from './game';
export { progressEconomy, buyScenario, trainedTower, affordableWave, trainGold, UNLOCKS, OPTIONS, type EconomyOptions, type BuyOption } from './economy';
export {
  progressThreat, capacities, threatKinds, threatScenario, kindGroups, held, PORTFOLIO, FIXED_FORMATIONS, SPAWN_DEBUTS, THREAT_QUICK, THREAT_FULL,
  type Defence, type ThreatKind, type ThreatSetting, type ThreatOptions, type KindGroup,
} from './threat';
export { col, sampleCell, pairedCell, finish, laneWalked, shareEliminated } from './bench';

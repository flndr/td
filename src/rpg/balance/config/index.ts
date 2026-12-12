// The balancing configuration (CONFIG; concept/docs/balance/CONFIG.md): every number of the game reachable by a
// path, snapshots with a stable hash, differences, validation, and applying a configuration with an exact restore.
// Plain TypeScript: no `node:` or `Bun` imports (the Balance Lab runs it in a browser). Files: commands/config.ts.
export * from './types';
export { stableHash, canonicalValues } from './hash';
export { registry, findTunable, tunables, liveValue, LEFT_OUT, type Tunable } from './registry';
export {
  snapshot, productionSnapshot, productionConfig, configHash, configSnapshot, diffSnapshots, diffConfigs,
  parseConfig, validateConfig, checkValue, applyConfig, withConfig, refreshCaches, activeConfig,
} from './apply';
export { referenceGrunt, referenceGunner, referenceEntities } from './reference';

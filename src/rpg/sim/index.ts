// The fight's public entry. The renderer and the interface import from here; implementers import from
// ./registry (defineMechanic, defineTag, shotFlag, units) and ./contract (types).
export * from './contract';
export { createFight, createTestFight, loadFight } from './fight';
export { createTelemetry, TelemetryRecorder, type RawTelemetry, type TelemetryDetail } from './telemetry';
export { coverage, dataMechanics, dataStats, defineMechanic, defineTag, shotFlag, units } from './registry';
export { BOARD_COLS, BOARD_ROWS, SCENERY_TILES, WAYPOINTS } from './board';
export { makeWave } from './waves';
export * as FIGHT_RULES from './rules';
export { ALL_ELEMENTS } from './elements';
export {
  defineElement, elementCoverage, type ElementAbility, type ElementCtx, type ElementImpl, type ElementTrigger, type ElementZone,
  type ElementZoneSpec,
} from './elements/core';

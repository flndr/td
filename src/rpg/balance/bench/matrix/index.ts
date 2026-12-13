// The matrices of towers and elements against enemies (owner: MATRIX; concept/docs/balance/MATRIX.md).
// Browser-safe: plans, generators, assembly and the in-process runner. The command (src/rpg/balance/commands/
// matrix.ts) runs the same plans through io's runBatch.
export * from './types';
export * from './generate';
export { sampleOf } from './measure';
export { MATRIX_BANDS, gradeMeets, verdict, ownerTarget, briefTarget, gunColumn, type MeasuredGrade } from './grade';
export { cellFigures, relative, runShare, perSeed, pairedAgainst, seal, scenarioFileOf, type CellFigures, type ShareBasis } from './cells';
export { runPlan, panelOf } from './run';
export { TOWER_ENEMY_KIND, OWNER_LEVELS, gradeDistance, planTowerEnemy, assembleTowerEnemy, towerEnemyMatrix, TOWER_ENEMY_QUICK, TOWER_ENEMY_FULL, TOWER_ENEMY_LEVELS, type TowerEnemyOptions, type TowerEnemyCell } from './tower-enemy';
export { ELEMENT_ENEMY_KIND, planElementEnemy, assembleElementEnemy, elementEnemyMatrix, CARRIERS, ELEMENT_LEVEL, COUNTER_ARCHETYPES, expectedArchetypes, type ElementEnemyOptions, type ElementEnemyCell } from './element-enemy';
export { FORMATION_KIND, DENSE_FORMATIONS, spacingOf, planFormation, assembleFormation, formationMatrix, type FormationOptions, type FormationCell } from './formation';
export { towerEnemyText, gradeText, addedText, grid } from './render';

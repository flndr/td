// Hatchling: a STUB (ENEMIES_BUILD.md). Listed, typed and safe: it walks as a Grunt with its own name until its owner
// writes it (see "How to build an enemy" and the worked examples grunt.ts, bulwark.ts, sentinel.ts, splitter.ts).
import type { EnemyDef } from '../../contract';
import { stubEnemy } from './kit';

export const ENEMY: EnemyDef = stubEnemy('hatchling', 'offspring', 'Hatchling', 'Hatchlings', 'swarmling', 'CROWD', { radius: 0.085, gate: 0.2 });

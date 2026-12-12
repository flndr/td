// Guardian: a STUB (ENEMIES_BUILD.md). Listed, typed and safe: it walks as a Grunt with its own name until its owner
// writes it (see "How to build an enemy" and the worked examples grunt.ts, bulwark.ts, sentinel.ts, splitter.ts).
import type { EnemyDef } from '../../contract';
import { stubEnemy } from './kit';

export const ENEMY: EnemyDef = stubEnemy('guardian', 'support', 'Guardian', 'Guardians', 'shield', 'SUPPORT', { radius: 0.2, gate: 3, pack: 2, support: true });

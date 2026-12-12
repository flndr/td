// The Leviathan: a STUB boss (ENEMIES_BUILD.md, "How to build a boss"; the worked example is harvester.ts). Listed,
// typed and safe: one phase, walks as the Harvester walks, until its owner writes it.
import type { BossDef } from '../../contract';
import { stubBoss } from './kit';

export const BOSS: BossDef = stubBoss('leviathan', 'Leviathan');

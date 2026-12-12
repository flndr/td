// The Grunt (today's mite): the yardstick every other enemy is measured against. Worked example 1 of
// ENEMIES_BUILD.md: an enemy with no ability at all is data only.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'grunt', family: 'standard', name: 'Grunt', plural: 'Grunts',
  line: 'A plain walker: average health, average speed.',
  rule: 'No defence of its own.',
  word: 'HEALTH',
  hp: 1, speed: 1, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 1, gold: 1, gate: 1, radius: 0.13, pack: 6, art: 'mite',
});

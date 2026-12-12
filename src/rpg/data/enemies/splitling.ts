// The Splitter's offspring. Offspring pay no gold (their parent pays for all) and never spawn anything.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'splitling', family: 'offspring', name: 'Splitling', plural: 'Splitlings',
  line: 'A piece of a Splitter.',
  rule: "30% of a Grunt's health, walks at 80% of a Grunt's speed.",
  word: 'CROWD',
  hp: 0.3, speed: 0.8, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 0.3, radius: 0.1, art: 'mite',
});

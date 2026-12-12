// The Hatchling: laid by the Broodmother and by the Hive boss. Owner: the owner of Carrier and Broodmother
// (ENEMIES_BUILD.md). Nothing in it belongs to one parent: the parent's 'lay' sets how many and how often, the
// Hatchling is only the young. 10% of a Grunt's health (the parent's `hp` parameter sizes it), 80% of a Grunt's speed,
// no defence, no ability. Like every offspring it pays no gold, never carries a modifier and never spawns anything.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'hatchling', family: 'offspring', name: 'Hatchling', plural: 'Hatchlings',
  line: 'A small shelled crawler, fresh from its egg.',
  rule: "10% of a Grunt's health, walks at 80% of a Grunt's speed.",
  word: 'CROWD',
  hp: 0.1, speed: 0.8, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 0.2, radius: 0.1, art: 'mite',
});

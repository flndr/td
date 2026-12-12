// The Spark: the offspring of the Volatile modifier (ENEMIES_BUILD.md, row "Offspring"). Owner: the modifier owner.
// A Volatile enemy releases 3 when it dies, at and behind the place it died (the core's onDeath, through x.release:
// easing in from the parent's speed over 1 s, targetable at once, never hit by the blast that killed the parent).
// Like all offspring it never spawns anything, pays no gold (its parent pays), and carries no modifier.
import { MODIFIER_IDS, type EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'spark', family: 'offspring', name: 'Spark', plural: 'Sparks',
  line: 'A burning scrap thrown out by a Volatile enemy as it dies.',
  rule: "20% of a Grunt's health, walks at 80% of a Grunt's speed; it never splits again.",
  word: 'CROWD',
  hp: 0.2, speed: 0.8, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 0.3, radius: 0.09, art: 'swarmling',
  noModifiers: MODIFIER_IDS,
});

// The Drone: the Carrier's offspring. Owner: the owner of Carrier and Broodmother (ENEMIES_BUILD.md).
// 10% of a Grunt's health, 80% of a Grunt's speed, no defence, no ability. Like every offspring it pays no gold (the
// Carrier pays for all), never carries a modifier and never spawns anything (the core refuses both).
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'drone', family: 'offspring', name: 'Drone', plural: 'Drones',
  line: 'A small walking pod from a Carrier\'s hold.',
  rule: "10% of a Grunt's health, walks at 80% of a Grunt's speed.",
  word: 'CROWD',
  hp: 0.1, speed: 0.8, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 0, gold: 0, gate: 0.2, radius: 0.085, art: 'swarmling',
});

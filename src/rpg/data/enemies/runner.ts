// The Runner. Written by ENGINE with the brief's numbers (no ability: data only) so that today's enemy keeps its
// speed; its family owner (standard) owns this file from here.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'runner', family: 'standard', name: 'Runner', plural: 'Runners',
  line: 'Fast and fragile.',
  rule: "Half a Grunt's health, runs at 2.5 times a Grunt's speed.",
  word: 'SPEED',
  hp: 0.5, speed: 2.5, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 2, gold: 1, gate: 0.7, radius: 0.12, pack: 6, art: 'runner',
});

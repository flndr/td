// The Swarm (today's swarmling). Written by ENGINE with the brief's numbers (no ability: data only) so that today's
// enemy keeps its speed; its family owner (standard) owns this file from here.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'swarm', family: 'standard', name: 'Swarm', plural: 'Swarms',
  line: 'Tiny and many, shoulder to shoulder.',
  rule: "10% of a Grunt's health, a little faster; comes in big packs.",
  word: 'CROWD',
  hp: 0.1, speed: 1.2, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 0.3, gold: 0.4, gate: 0.4, radius: 0.085, pack: 10, art: 'swarmling',
});

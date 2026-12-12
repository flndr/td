// The Carrier, spawner family. Owner: the owner of Carrier and Broodmother (ENEMIES_BUILD.md).
// Numbers (the brief's settled table, row "Offspring"; plan-overrides.json; COMBAT.md section 3): three Grunts of
// health, 70% of a Grunt's speed, Low armour (1 reference hit), no shield, no repair. When it dies it releases exactly
// 10 Drones (10% of a Grunt's health each) through the core 'onDeath' ability, which keeps the spawning rules: at and
// behind the place it died, easing in from its speed over 1 s, released after the tick's actions (the blast that
// killed it never hits them), never from an offspring, no gold for them (the Carrier pays for all), experience 2/3
// the Carrier's and 1/3 shared by its 10 Drones.
// `spacing` 0.1 tile: the 10 Drones stand in a short file of 0.9 tile behind the wreck (ART_B: "a cluster at or
// behind the Carrier's path position"; not written in the brief, so this is the one layout choice made here).
// Threat 5 is COMBAT's and WAVES' (offspring included, as rule 8 of the specification asks); gold, gate, radius and
// pack as ENGINE's stub set them (gold: the weight that pays for the Carrier and its Drones). Volatile and Accelerated
// never go on a spawner (the specification's section 9; WAVES' `notOn` says the same).
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const CARRIER_DRONES = 10;

export const ENEMY: EnemyDef = defineEnemy({
  id: 'carrier', family: 'spawner', name: 'Carrier', plural: 'Carriers',
  line: 'A slow armoured transport with a hold full of Drones.',
  rule: "Releases 10 Drones (10% of a Grunt's health each, slow) at and behind the place it dies.",
  word: 'SPAWN',
  hp: 3, speed: 0.7, armour: ARMOUR.low, shield: 0, repair: 0,
  abilities: [{ id: 'onDeath', of: 'drone', count: CARRIER_DRONES, hp: 0.1, spacing: 0.1, back: 0 }],
  noModifiers: ['volatile', 'accelerated'],
  threat: 5, gold: 5, gate: 3, radius: 0.24, pack: 2, art: 'splitter',
});

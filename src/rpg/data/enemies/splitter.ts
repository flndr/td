// The Splitter on the new spawning rules. Worked example 4: an ability with parameters. 'onDeath' (a core ability,
// src/rpg/sim/enemies/core/abilities.ts) releases offspring through the core, which enforces the rules: at or behind
// the place it died, easing in from its speed, released after the blast that killed it, never from an offspring.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'splitter', family: 'spawner', name: 'Splitter', plural: 'Splitters',
  line: 'Breaks apart when it dies.',
  rule: "Breaks into 3 Splitlings (30% of a Grunt's health each, slower than a Grunt) at and behind the place it dies.",
  word: 'SPAWN',
  hp: 1.5, speed: 0.8, armour: ARMOUR.none, shield: 0, repair: 0,
  abilities: [{ id: 'onDeath', of: 'splitling', count: 3, hp: 0.3, spacing: 0.17 }],
  threat: 2.5, gold: 3, gate: 2, radius: 0.22, pack: 3, art: 'splitter',
});

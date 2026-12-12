// The Bulwark (today's brute) on the new armour. Worked example 2: armour is a number, the core applies it (every hit
// loses 8 reference hits, keeps at least a quarter of itself; burning, zones and element damage ignore it).
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'bulwark', family: 'heavy', name: 'Bulwark', plural: 'Bulwarks',
  line: 'A slow walker under heavy plating.',
  rule: "Every hit loses 8 standard bullets' worth of damage, but always keeps at least a quarter of itself.",
  word: 'ARMOUR',
  hp: 2.5, speed: 0.6, armour: ARMOUR.high, shield: 0, repair: 0, abilities: [],
  threat: 3.5, gold: 6, gate: 3, radius: 0.24, pack: 3, art: 'brute',
});

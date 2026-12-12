// The Sentinel (today's shield enemy) on the new shield rule. Worked example 3: a shield is a number, the core runs
// it (it absorbs damage first, comes back 1 s after the last hit at 50% a second; damage over time hurts it without
// resetting that clock; Arc and Beam hit it twice as hard, the Railgun half).
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'sentinel', family: 'energy', name: 'Sentinel', plural: 'Sentinels',
  line: 'Carries an energy shield as big as its health.',
  rule: 'Its shield comes back 1 s after the last hit, half of it a second: keep the pressure on.',
  word: 'SHIELD',
  hp: 1.5, speed: 0.8, armour: ARMOUR.none, shield: 1, repair: 0, abilities: [],
  threat: 3, gold: 3.5, gate: 2, radius: 0.18, pack: 3, art: 'shield',
});

// The Phantom (energy family): a hooded wraith that fades in a rhythm you can learn. Its cloak is the core ability
// 'cloak' (src/rpg/sim/enemies/core/abilities.ts): visible 3 s (the last 0.6 s is the warning), hidden 2 s, counted
// from its wave's start, so the whole group hides and shows together. The core's cloak rule decides what may still hit
// it: nothing aims at a hidden enemy (no pick, no re-target, no chain jump); blasts, zones, lines, burns and shots
// already flying still hit, so it is never immune.
// Numbers: the brief's settled table (Cloak), COMBAT.md section 3 (health 1, speed 1.3), WAVES' threat 2.5.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'phantom', family: 'energy', name: 'Phantom', plural: 'Phantoms',
  line: 'A quick wraith that fades from sight in a rhythm you can learn.',
  rule: 'Visible 3 s (it flickers for the last 0.6 s), then hidden 2 s: nothing can aim at it hidden, but blasts, fire and shots already flying still hit.',
  word: 'HIDDEN',
  hp: 1, speed: 1.3, armour: ARMOUR.none, shield: 0, repair: 0,
  abilities: [{ id: 'cloak', visible: 3, hidden: 2, warn: 0.6 }],
  threat: 2.5, gold: 3, gate: 1.5, radius: 0.13, pack: 4, art: 'runner',
});

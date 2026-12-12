// The Medic (today's healer). Written by ENGINE with the brief's numbers on the core 'heal' ability so that the
// game's healing keeps working; its family owner (support) owns this file from here.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'medic', family: 'support', name: 'Medic', plural: 'Medics',
  line: 'Repairs the enemies around it.',
  rule: 'Every second repairs the 4 most hurt enemies within 1.5 tiles by 10% of their health; never itself, never a boss.',
  word: 'SUPPORT',
  hp: 0.8, speed: 1, armour: ARMOUR.none, shield: 0, repair: 0,
  abilities: [{ id: 'heal', radius: 1.5, every: 1, share: 0.1, targets: 4 }],
  threat: 4, gold: 5, gate: 2, radius: 0.17, pack: 2, support: true, art: 'healer',
});

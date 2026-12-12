// The Medic (support family; today's healer). It carries no defence of its own: what it does is the core 'heal'
// ability (src/rpg/sim/enemies/core/abilities.ts), run by the enemy runtime:
// - every 1 s it repairs the 4 most hurt enemies (by the share of health they miss) within 1.5 tiles by 10% of THEIR
//   health;
// - never itself, never a boss; a dead or stunned Medic repairs nothing (the pulse pauses while stunned);
// - every repair goes through the one cap on all repair an enemy receives (rules.ts REPAIR_CAP: 10% of its health a
//   second, its own regeneration included), so several Medics on one enemy never give more than one cap; the
//   elements' heal cut (Radiation) reaches it there too.
// Numbers: the brief's settled table (row "Repair"), plan-overrides.json (medic), COMBAT.md section 3 (health 0.8,
// speed 1); threat 4 as WAVES' generator prices it (src/rpg/data/waves/index.ts), gold the same weight (the
// generator pays a wave's gold by threat). First wave 37 (WAVES). Owner: the support family.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'medic', family: 'support', name: 'Medic', plural: 'Medics',
  line: 'A field medic that patches up the enemies walking around it.',
  rule: 'Every second repairs the 4 most hurt enemies within 1.5 tiles by 10% of their health; never itself, never a boss.',
  word: 'SUPPORT',
  hp: 0.8, speed: 1, armour: ARMOUR.none, shield: 0, repair: 0,
  abilities: [{ id: 'heal', radius: 1.5, every: 1, share: 0.1, targets: 4 }],
  threat: 4, gold: 4, gate: 2, radius: 0.17, pack: 2, support: true, art: 'healer',
});

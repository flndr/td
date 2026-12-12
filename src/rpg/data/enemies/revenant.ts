// The Revenant (energy family): an android that welds itself back together as it walks. Repair is a number, the core
// runs it (src/rpg/sim/enemies/core/runtime.ts): 8% of its health a second, 4 times a second, never above full, and
// through the one cap on all repair an enemy receives (rules.ts REPAIR_CAP, 10% of its health a second: its own repair
// and every Medic's healing together). The elements' heal cut (Radiation) cuts it; burning does not stop it.
// Numbers: the brief's settled table (Repair), COMBAT.md section 3 (health 2, speed 0.8), WAVES' threat 2.3.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'revenant', family: 'energy', name: 'Revenant', plural: 'Revenants',
  line: 'A patched android that welds itself back together as it walks.',
  rule: 'Repairs 8% of its health every second, never above full: finish it, do not just wound it.',
  word: 'REPAIR',
  hp: 2, speed: 0.8, armour: ARMOUR.none, shield: 0, repair: 0.08, abilities: [],
  threat: 2.3, gold: 3, gate: 2, radius: 0.16, pack: 3, art: 'mite',
});

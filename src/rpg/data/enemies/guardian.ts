// The Guardian (support family; new). A slow, plated and shielded escort that throws a protective field over its
// neighbours. Health, speed, armour and shield are numbers the core runs; the field is the core 'protect' ability
// (src/rpg/sim/enemies/core/abilities.ts), refreshed 4 times a second, also while the Guardian is stunned:
// - enemies within 1.5 tiles take 30% less damage; never the Guardian itself;
// - protection never adds up: the strongest on an enemy counts (two Guardians, or a Guardian and the Overlord, give
//   30%, not 60%), and the core caps all protection at 50% (rules.ts PROTECT_CAP), so with armour's quarter a hit
//   always keeps at least 12.5%;
// - it ends with the Guardian (and for an enemy that walks out of the field) at the next refresh (at most 0.3 s).
// Numbers: the brief's settled table (rows "Armour", "Shields", "Protection"), plan-overrides.json (guardian),
// COMBAT.md section 3 (health 2, speed 0.7, Medium armour 4, shield half its health); threat 7.5 as WAVES'
// generator prices it (src/rpg/data/waves/index.ts), gold the same weight. First wave 43 (WAVES). Owner: the
// support family.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'guardian', family: 'support', name: 'Guardian', plural: 'Guardians',
  line: 'A plated, shielded escort that throws a protective field over the enemies around it.',
  rule: 'Enemies within 1.5 tiles take 30% less damage (never the Guardian itself; two Guardians do not add up). Medium plating, a shield of half its health.',
  word: 'SUPPORT',
  hp: 2, speed: 0.7, armour: ARMOUR.medium, shield: 0.5, repair: 0,
  abilities: [{ id: 'protect', radius: 1.5, share: 0.3 }],
  threat: 7.5, gold: 7.5, gate: 3, radius: 0.2, pack: 2, support: true, art: 'shield',
});

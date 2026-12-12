// The Juggernaut (new), heavy family. Owner: the owner of Swarm, Runner and Juggernaut (ENEMIES_BUILD.md).
// Numbers: eight Grunts of health, 40% of a Grunt's speed, NO armour at all, no shield, no repair (the owner's table in
// BFG_ENEMY_SYSTEM_OWNER_SPEC.md section 4, "no inherent heavy armor"; the brief's settled table "Juggernaut none";
// plan-overrides.json: "Eight Grunts of health and no armour at all; slow. A wall of plain health."). COMBAT.md's
// "Low 1" is overruled. No ability: data only, the core runs it.
// Threat 3.5 is COMBAT's first proposal that the review settled and WAVES' generator reads (the specification's 10 was
// illustrative; plan-overrides lists the Juggernaut for a recompute without the plating, which is WAVES' to do). Gold
// is the threat (WAVES splits a wave's gold by threat; this weight is for test spawns and tools); gate 4, a little
// above the Bulwark's 3. Packs of 2, as WAVES' Siege sends heavies.
// Size: radius 0.26 (above 0.2), so the fight classes it 'large' for the status rule, as the Bulwark (0.24): stuns
// and slows take on it in full and last as long; push-back has a smaller lifetime budget (1.2 tiles, not 2) and the
// elements' pulls are shorter (budget 2.5 tiles, not 4, at 0.6 strength). Shorter, never immune (the owner's rule);
// no hidden resistance beyond that (the brief: "no hidden resistance on heavies").
// Art: today's brute sprite until ART bakes its own (16 facings).
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'juggernaut', family: 'heavy', name: 'Juggernaut', plural: 'Juggernauts',
  line: 'A huge, slow walker: a wall of plain health.',
  rule: "Eight Grunts of health and no armour at all, at 40% of a Grunt's speed: every hit counts in full, it just takes a lot of them.",
  word: 'HEALTH',
  hp: 8, speed: 0.4, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 3.5, gold: 3.5, gate: 4, radius: 0.26, pack: 2, art: 'brute',
});

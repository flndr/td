// The Runner, standard family. Owner: the owner of Swarm, Runner and Juggernaut (ENEMIES_BUILD.md).
// Numbers (the brief, COMBAT.md section 3, the owner's table in BFG_ENEMY_SYSTEM_OWNER_SPEC.md section 4): half a
// Grunt's health, 2.5 times its speed (2 tiles a second before the wave's speed growth), no armour, no shield, no
// repair, no ability: data only, the core runs it. Threat 2 is COMBAT's first proposal that the review settled and
// WAVES' generator reads (the specification's 1.5 was illustrative). Gold, gate and pack are today's runner's (WAVES'
// Blitz sends them in groups of 6, one behind the other). A Runner is only ever placed by a wave at the entrance:
// nothing releases one (the core refuses any id but an offspring's), so nothing fast appears near the base.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'runner', family: 'standard', name: 'Runner', plural: 'Runners',
  line: 'Fast and fragile: runs the lane in single file.',
  rule: "Half a Grunt's health at two and a half times its speed: kill it before it passes.",
  word: 'SPEED',
  hp: 0.5, speed: 2.5, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 2, gold: 1, gate: 0.7, radius: 0.12, pack: 6, art: 'runner',
});

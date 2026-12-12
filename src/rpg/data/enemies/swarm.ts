// The Swarm (today's swarmling), standard family. Owner: the owner of Swarm, Runner and Juggernaut (ENEMIES_BUILD.md).
// Numbers (the brief, COMBAT.md section 3, the owner's table in BFG_ENEMY_SYSTEM_OWNER_SPEC.md section 4): a tenth of a
// Grunt's health, 1.2 times its speed, no armour, no shield, no repair, no ability: data only, the core runs it.
// Threat 0.3 is COMBAT's first proposal that the review settled and WAVES' generator reads (the specification's 0.1 was
// illustrative: every Swarm unit still costs a whole shot). Gold and gate are today's swarmling's. `pack` is the low
// end of the specification's "packs of 30 to 60" (WAVES' generator places the real packs; nothing in the fight reads
// it). Plural "Swarm", as WAVES' preview text writes it ("~40 Swarm"), so the card and the wave panel agree.
import type { EnemyDef } from '../../contract';
import { ARMOUR, defineEnemy } from './kit';

export const ENEMY: EnemyDef = defineEnemy({
  id: 'swarm', family: 'standard', name: 'Swarm', plural: 'Swarm',
  line: 'Tiny and many: packs of 30 to 60 walk shoulder to shoulder.',
  rule: "A tenth of a Grunt's health at 1.2 times its speed, in packs of 30 to 60: hit many at once.",
  word: 'CROWD',
  hp: 0.1, speed: 1.2, armour: ARMOUR.none, shield: 0, repair: 0, abilities: [],
  threat: 0.3, gold: 0.4, gate: 0.4, radius: 0.085, pack: 30, art: 'swarmling',
});

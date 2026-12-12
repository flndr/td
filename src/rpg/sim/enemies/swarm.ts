// The abilities of 'swarm' (ENEMIES_BUILD.md, "How to build an enemy"). None, on purpose: the specification gives the Swarm no ability: its threat is its numbers (a tenth of a Grunt, 1.2 times its speed, packs of 30 to 60).
// The core runs health and speed from the data (src/rpg/data/enemies/swarm.ts); tests/rpg_enemy_swarm.test.ts proves it.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

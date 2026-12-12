// The abilities of 'juggernaut' (ENEMIES_BUILD.md, "How to build an enemy"). None, on purpose: the specification gives the Juggernaut no ability: it is a wall of plain health (8 Grunts, 40% speed, no armour).
// The core runs health and speed from the data (src/rpg/data/enemies/juggernaut.ts); tests/rpg_enemy_juggernaut.test.ts proves it.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

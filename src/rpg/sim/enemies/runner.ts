// The abilities of 'runner' (ENEMIES_BUILD.md, "How to build an enemy"). None, on purpose: the specification gives the Runner no ability: its threat is its speed (2.5 times a Grunt's); nothing may release a Runner.
// The core runs health and speed from the data (src/rpg/data/enemies/runner.ts); tests/rpg_enemy_runner.test.ts proves it.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

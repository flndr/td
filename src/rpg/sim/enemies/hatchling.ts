// The abilities of 'hatchling' (ENEMIES_BUILD.md). None: a Hatchling only walks, whether a Broodmother or the Hive
// laid it. An offspring may never spawn (the core refuses 'onDeath' and 'lay' on it), so nothing may ever be added
// here that releases enemies.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

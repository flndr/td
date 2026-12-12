// The abilities of 'boss-harvester' (ENEMIES_BUILD.md, "How to build an enemy"): its owner adds ability modules here with
// defineAbility (src/rpg/sim/enemies/core/abilities.ts) and lists them in ABILITIES. Empty until then: the core
// abilities (heal, protect, cloak, onDeath, lay) need no module of their own, only data.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

// The abilities of 'guardian'. The Guardian needs no module of its own: its field is the core 'protect' ability
// (src/rpg/sim/enemies/core/abilities.ts), named with its numbers in src/rpg/data/enemies/guardian.ts. The core
// protects every enemy within the radius but the giver, keeps the strongest protection (never a sum), caps it at 50%,
// and lets it lapse at the next refresh once the giver is dead or the enemy is out of reach. Its plating and shield
// are numbers the core runs. Owner: the support family.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

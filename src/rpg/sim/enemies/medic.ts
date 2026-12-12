// The abilities of 'medic'. The Medic needs no module of its own: its repair is the core 'heal' ability
// (src/rpg/sim/enemies/core/abilities.ts), named with its numbers in src/rpg/data/enemies/medic.ts. The core picks the
// 4 most hurt within the radius, skips the Medic itself and every boss, and repairs through ctx.repair (the one cap,
// the elements' heal cut, the 'heal' event the board draws as a beam from the Medic). Owner: the support family.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

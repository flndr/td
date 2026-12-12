// The abilities of the modifiers: none of their own. Every modifier is numbers the core composes
// (src/rpg/data/enemies/modifiers.ts; src/rpg/sim/enemies/core/compose.ts): health, armour, shield, repair, speed and
// the two status multipliers need no code, and Volatile's Sparks use the core 'onDeath' ability, so its spawning goes
// through x.release and obeys every spawning rule (at or behind the parent, easing in, never from an offspring,
// released after the blast that killed the parent, no gold). Kept empty on purpose: a module here could only add
// behaviour the brief does not ask for.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

// The abilities of 'carrier' (ENEMIES_BUILD.md, "How to build an enemy"). None of its own: its 10 Drones on death are
// the core 'onDeath' ability (./core/abilities.ts), named with its numbers in src/rpg/data/enemies/carrier.ts. The
// core keeps every spawning rule (at and behind, eased in, after the killing blast, never from an offspring).
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

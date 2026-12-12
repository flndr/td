// The abilities of 'broodmother' (ENEMIES_BUILD.md, "How to build an enemy"). None of its own: laying 2 Hatchlings
// every 4 s, 12 at most, is the core 'lay' ability (./core/abilities.ts), named with its numbers in
// src/rpg/data/enemies/broodmother.ts. It pauses while stunned or frozen and stops when the Broodmother dies (a dead
// enemy's abilities never run again); its `left` reader gives EnemyView.offspringLeft.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

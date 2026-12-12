// The abilities of the Aegis (src/rpg/data/enemies/boss-aegis.ts). None: its cycle by time is data the core runs
// (BossDef.cycle: the steps Shielded 14 s and Exposed 6 s from its spawn, each step's shield, shield rule and extra
// damage taken, the warning bit 2 s before each change, a 'phase' event with r = 1 at each step, and the seconds to
// the next change on EnemyView.changeIn and BossBarView.changeIn).
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

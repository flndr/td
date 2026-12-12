// The abilities of the Colossus (ENEMIES_BUILD.md, "How to build a boss"). None of its own: everything it does is
// phase data (src/rpg/data/enemies/boss-colossus.ts) that the core runs:
//   - the phases by health, one 'phase' event each, never back above a line it passed (runtime.phases, the
//     phase line as the ceiling of every repair);
//   - High armour, the shield refilled at the change, the repair of 2% a second through the repair cap
//     (fight.applyPhase, runtime.step and runtime.repair);
//   - the 2 s stagger at each change (fight.onPhase: ST_STAGGERED, ST_WARN, bossBar.staggered).
//   - its own shield timing (BossPhase.shieldDelay, shieldRegen: 2 s, 20% a second) and the stand-still of the
//     stagger (BossDef.staggerSpeed 0), read by fight.applyPhase and the walk.
// An ability may not write speed or shield, so those are framework fields, not code here.
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

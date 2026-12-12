// The abilities of 'spark': none. A Spark is numbers only (src/rpg/data/enemies/spark.ts); the core runs its walk,
// and as an offspring it may never hold a spawning ability (defineEnemy and the runtime refuse one).
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

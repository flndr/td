// The abilities of the Leviathan (src/rpg/data/enemies/boss-leviathan.ts). None: everything it does is data the core
// runs. Its plates are boss phases by health (armour 8, 4, 1, 0 reference hits at 100%, 88%, 76%, 64%), a plate that
// breaks is the core's phase change (the 'phase' event, amount = plates broken, name = the new phase's name) with its
// stagger (`stagger` 1 s, ST_STAGGERED; never invulnerable), and phases never come back (the core's phase floor).
import type { EnemyAbilityImpl } from '../contract';

export const ABILITIES: readonly EnemyAbilityImpl<any>[] = [];

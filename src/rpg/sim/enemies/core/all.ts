// Every enemy ability module of the game (ENEMIES_BUILD.md). Owner: ENGINE. Each enemy, boss and the modifiers have a
// file src/rpg/sim/enemies/<id>.ts (bosses boss-<id>.ts) exporting ABILITIES; this list only collects them.
import type { EnemyAbilityImpl } from '../../contract';
import { ABILITIES as a0 } from '../grunt';
import { ABILITIES as a1 } from '../swarm';
import { ABILITIES as a2 } from '../runner';
import { ABILITIES as a3 } from '../juggernaut';
import { ABILITIES as a4 } from '../bulwark';
import { ABILITIES as a5 } from '../sentinel';
import { ABILITIES as a6 } from '../revenant';
import { ABILITIES as a7 } from '../phantom';
import { ABILITIES as a8 } from '../splitter';
import { ABILITIES as a9 } from '../carrier';
import { ABILITIES as a10 } from '../broodmother';
import { ABILITIES as a11 } from '../medic';
import { ABILITIES as a12 } from '../guardian';
import { ABILITIES as a13 } from '../splitling';
import { ABILITIES as a14 } from '../drone';
import { ABILITIES as a15 } from '../hatchling';
import { ABILITIES as a16 } from '../spark';
import { ABILITIES as a17 } from '../boss-harvester';
import { ABILITIES as a18 } from '../boss-leviathan';
import { ABILITIES as a19 } from '../boss-aegis';
import { ABILITIES as a20 } from '../boss-hive';
import { ABILITIES as a21 } from '../boss-overlord';
import { ABILITIES as a22 } from '../boss-colossus';
import { ABILITIES as a23 } from '../modifiers';

export const ALL_ABILITIES: readonly EnemyAbilityImpl<any>[] = [...a0, ...a1, ...a2, ...a3, ...a4, ...a5, ...a6, ...a7, ...a8, ...a9, ...a10, ...a11, ...a12, ...a13, ...a14, ...a15, ...a16, ...a17, ...a18, ...a19, ...a20, ...a21, ...a22, ...a23];

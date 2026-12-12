// Every enemy, modifier and tier as data, in one place (ENEMIES_BUILD.md). Owner: ENGINE. Each enemy lives in its own
// file (src/rpg/data/enemies/<id>.ts, bosses in boss-<id>.ts) and is owned by its family or boss owner; this index
// only collects them. Adding an enemy needs no change here: every id of the contract already has its file.
import { ARCHETYPE_IDS, BOSS_IDS, type BossDef, type BossId, type EnemyDef, type EnemyId } from '../../contract';
import { ENEMY as grunt } from './grunt';
import { ENEMY as swarm } from './swarm';
import { ENEMY as runner } from './runner';
import { ENEMY as juggernaut } from './juggernaut';
import { ENEMY as bulwark } from './bulwark';
import { ENEMY as sentinel } from './sentinel';
import { ENEMY as revenant } from './revenant';
import { ENEMY as phantom } from './phantom';
import { ENEMY as splitter } from './splitter';
import { ENEMY as carrier } from './carrier';
import { ENEMY as broodmother } from './broodmother';
import { ENEMY as medic } from './medic';
import { ENEMY as guardian } from './guardian';
import { ENEMY as splitling } from './splitling';
import { ENEMY as drone } from './drone';
import { ENEMY as hatchling } from './hatchling';
import { ENEMY as spark } from './spark';
import { BOSS as harvester } from './boss-harvester';
import { BOSS as leviathan } from './boss-leviathan';
import { BOSS as aegis } from './boss-aegis';
import { BOSS as hive } from './boss-hive';
import { BOSS as overlord } from './boss-overlord';
import { BOSS as colossus } from './boss-colossus';
export { MODIFIERS, TIERS } from './modifiers';
export { ARMOUR, ARMOUR_CAP } from './kit';

export const BOSSES: Readonly<Record<BossId, BossDef>> = { harvester, leviathan, aegis, hive, overlord, colossus };

export const ENEMIES: Readonly<Record<EnemyId, EnemyDef>> = {
  grunt, swarm, runner, juggernaut, bulwark, sentinel, revenant, phantom, splitter, carrier, broodmother, medic, guardian,
  splitling, drone, hatchling, spark,
  ...BOSSES,
};

for (const [id, d] of Object.entries(ENEMIES)) if (d.id !== id) throw new Error(`enemy file '${id}' declares '${d.id}'`);

/** The enemies the waves may place (not offspring, not bosses). */
export const ARCHETYPES: readonly EnemyDef[] = ARCHETYPE_IDS.map((id) => ENEMIES[id]);
export const isBoss = (id: EnemyId): id is BossId => (BOSS_IDS as readonly string[]).includes(id);

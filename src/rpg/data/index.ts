// All weapon and pairing data in one place. Owner: the lead.
import { WEAPON_IDS, type PairDef, type PairId, type WeaponDef, type WeaponId } from '../contract';
import * as gunner from './weapons/gunner';
import * as cannon from './weapons/cannon';
import * as missile from './weapons/missile';
import * as railgun from './weapons/railgun';
import * as arc from './weapons/arc';
import * as beam from './weapons/beam';
import * as plasma from './weapons/plasma';
export { RULES } from './rules';
export { ELEMENTS } from './elements';

const files = { gunner, cannon, missile, railgun, arc, beam, plasma };

export const WEAPONS: Record<WeaponId, WeaponDef> = Object.fromEntries(WEAPON_IDS.map((id) => [id, files[id].WEAPON])) as Record<WeaponId, WeaponDef>;

/** Every designed pairing by id ('gunner+arc'). A pairing that is not designed yet is absent. */
export const PAIRS: Partial<Record<PairId, PairDef>> = Object.fromEntries(WEAPON_IDS.flatMap((id) => files[id].PAIRS.map((p) => [p.id, p])));

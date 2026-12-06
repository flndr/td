// Missile Launcher: primary tree, secondary tree and the five pairings in which it is the PRIMARY weapon.
// Placeholder: the weapon's designer replaces this whole file.
import type { PairDef, WeaponDef } from '../../contract';
import { stubWeapon, NO_PAIRS } from '../stub';

export const WEAPON: WeaponDef = stubWeapon('missile', 'Missile Launcher');
export const PAIRS: PairDef[] = NO_PAIRS;

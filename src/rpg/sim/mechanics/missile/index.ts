// Mechanics of src/rpg/data/weapons/missile.ts: every 'missile.*' id (primary and secondary tree) and every 'missile+*' id
// (the five pairings with the Missile as primary). Owner: the Missile mechanic implementer.
// primary.ts: p:missile (15); secondary.ts: s:missile, on any of the six attacks (6); pairs.ts: missile+gunner (2),
// missile+cannon (3), missile+railgun (2), missile+arc (2), missile+beam (3); plasma.ts: missile+plasma (3); shared.ts: tags, flags, helpers.
// Tests: tests/rpg_sim_missile.test.ts.
import type { MechanicImpl } from '../../contract';
import { PAIRS } from './pairs';
import { PLASMA } from './plasma';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';

export { MARK, TAG } from './shared';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...PAIRS, ...PLASMA];

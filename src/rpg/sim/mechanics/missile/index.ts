// Mechanics of src/rpg/data/weapons/missile.ts: every 'missile.*' id (primary and secondary tree) and every 'missile+*' id
// (the five pairings with the Missile as primary). Owner: the Missile mechanic implementer.
// primary.ts: p:missile (15); secondary.ts: s:missile, on any of the six attacks (6); pairs.ts: missile+gunner (1),
// missile+cannon (4), missile+railgun (3), missile+arc (2), missile+beam (6); shared.ts: tags, flags, helpers.
// Tests: tests/rpg_sim_missile.test.ts.
import type { MechanicImpl } from '../../contract';
import { PAIRS } from './pairs';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';

export { MARK, TAG } from './shared';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...PAIRS];

// Mechanics of src/rpg/data/weapons/cannon.ts: every 'cannon.*' id (primary and secondary tree) and every 'cannon+*' id
// (the five pairings with the Cannon as primary). Owner: the Cannon mechanic implementer.
// primary.ts: p:cannon (15); secondary.ts: s:cannon (6), lent to every other primary; pairs.ts: cannon+beam (5),
// cannon+arc (5), cannon+gunner (3), cannon+missile (4), cannon+railgun (5); plasma.ts: cannon+plasma (2). shared.ts: the blast, flags, tags, and
// the public helpers for the X+cannon pairings (cannonExplosion, EXPLOSIVE, fused). Tests: tests/rpg_sim_cannon.test.ts.
import type { MechanicImpl } from '../../contract';
import { PAIRS } from './pairs';
import { PLASMA } from './plasma';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...PAIRS, ...PLASMA];

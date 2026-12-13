// Mechanics of src/rpg/data/weapons/railgun.ts: every 'railgun.*' id (primary and secondary tree) and every 'railgun+*' id
// (the six pairings with the Railgun as primary). Owner: the Railgun mechanic implementer.
// Files: shared.ts (readings, flags, tags, the geometry of a shot's rails), primary.ts (p:railgun, 10),
// secondary.ts (s:railgun, the lent piercing, 8), arc.ts, missile.ts, gunner.ts, cannon.ts, beam.ts, plasma.ts (the
// pairings, 3 each). Tests: tests/rpg_sim_railgun.test.ts.
import type { MechanicImpl } from '../../contract';
import { ARC } from './arc';
import { BEAM } from './beam';
import { CANNON } from './cannon';
import { GUNNER } from './gunner';
import { MISSILE } from './missile';
import { PLASMA } from './plasma';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...ARC, ...MISSILE, ...GUNNER, ...CANNON, ...BEAM, ...PLASMA];

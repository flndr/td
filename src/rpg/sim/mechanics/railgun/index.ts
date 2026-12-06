// Mechanics of src/rpg/data/weapons/railgun.ts: every 'railgun.*' id (primary and secondary tree) and every 'railgun+*' id
// (the five pairings with the Railgun as primary). Owner: the Railgun mechanic implementer.
// Files: shared.ts (readings, flags, tags, the geometry of a shot's rails), primary.ts (p:railgun, 12),
// secondary.ts (s:railgun, the lent piercing, 7), arc.ts, missile.ts, gunner.ts, cannon.ts, beam.ts (the pairings,
// 5 + 5 + 5 + 3 + 5). Tests: tests/rpg_sim_railgun.test.ts.
import type { MechanicImpl } from '../../contract';
import { ARC } from './arc';
import { BEAM } from './beam';
import { CANNON } from './cannon';
import { GUNNER } from './gunner';
import { MISSILE } from './missile';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...ARC, ...MISSILE, ...GUNNER, ...CANNON, ...BEAM];

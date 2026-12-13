// Mechanics of src/rpg/data/weapons/gunner.ts: every 'gunner.*' id (primary and secondary tree) and every 'gunner+*' id
// (the five pairings with the Gunner as primary). Owner: the Gunner mechanic implementer.
// Read src/rpg/sim/contract.ts section 4 (the mechanic API) and concept/docs/TOWER_RPG_FIGHT.md first.
// Files: primary.ts (p:gunner), secondary.ts (s:gunner, lent to other primaries), arc.ts, beam.ts, cannon.ts,
// missile.ts, plasma.ts, railgun.ts (the pairings gunner+<secondary>), shared.ts (tags, flags, helpers).
// Tests: tests/rpg_sim_gunner.test.ts.
import type { MechanicImpl } from '../../contract';
import { ARC } from './arc';
import { BEAM } from './beam';
import { CANNON } from './cannon';
import { MISSILE } from './missile';
import { PLASMA } from './plasma';
import { PRIMARY } from './primary';
import { RAILGUN } from './railgun';
import { SECONDARY } from './secondary';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...ARC, ...BEAM, ...CANNON, ...MISSILE, ...RAILGUN, ...PLASMA];

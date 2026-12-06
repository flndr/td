// Mechanics of src/rpg/data/weapons/beam.ts: every 'beam.*' id (primary and secondary tree) and every 'beam+*' id
// (the five pairings with the Beam as primary). Owner: the Beam mechanic implementer.
// Read src/rpg/sim/contract.ts section 4 (the mechanic API) and concept/docs/TOWER_RPG_FIGHT.md first.
// One file per group is fine (primary.ts, secondary.ts, pairs.ts, tags.ts for tags other folders import);
// list every mechanic here. Tests: tests/rpg_sim_beam.test.ts.
import type { MechanicImpl } from '../../contract';

export const MECHANICS: readonly MechanicImpl<any>[] = [];

// Mechanics of src/rpg/data/weapons/arc.ts: every 'arc.*' id (primary and secondary tree) and every 'arc+*' id
// (the five pairings with the Arc as primary). Owner: the Arc mechanic implementer.
// Read src/rpg/sim/contract.ts section 4 (the mechanic API) and concept/docs/TOWER_RPG_FIGHT.md first.
// One file per group is fine (primary.ts, secondary.ts, pairs.ts, tags.ts for tags other folders import);
// list every mechanic here. Tests: tests/rpg_sim_arc.test.ts.
import type { MechanicImpl } from '../../contract';

export const MECHANICS: readonly MechanicImpl<any>[] = [];

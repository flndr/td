// Mechanics of src/rpg/data/weapons/arc.ts: every 'arc.*' id (primary and secondary tree) and every 'arc+*' id
// (the five pairings with the Arc as primary). Owner: the Arc mechanic implementer. Tests: tests/rpg_sim_arc.test.ts.
// The shared Arc mastery API (charge, discharge, jumps) for other folders: ./SHARED.md, ./tags.ts, ./shared.ts.
import type { MechanicImpl } from '../../contract';
import { PAIRS } from './pairs';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...PAIRS];

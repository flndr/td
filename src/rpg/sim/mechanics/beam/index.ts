// Mechanics of src/rpg/data/weapons/beam.ts: every 'beam.*' id (primary and secondary tree) and every 'beam+*' id
// (the five pairings with the Beam as primary). Owner: the Beam mechanic implementer.
// The Beam mastery's shared Lock (read by every <weapon>+beam pairing): ./lock.ts, described in ./SHARED.md.
import type { MechanicImpl } from '../../contract';
import { LOCK_MECHANICS } from './lock';

export const MECHANICS: readonly MechanicImpl<any>[] = [...LOCK_MECHANICS];

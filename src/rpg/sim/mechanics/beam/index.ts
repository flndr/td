// Mechanics of src/rpg/data/weapons/beam.ts: every 'beam.*' id (primary and secondary tree) and every 'beam+*' id
// (the six pairings with the Beam as primary). Owner: the Beam mechanic implementer.
// primary.ts: p:beam (12); lock.ts: s:beam, the shared Lock on any of the six attacks (6; see ./SHARED.md);
// pairs.ts: beam+gunner (2), beam+cannon (3), beam+missile (3), beam+railgun (2), beam+arc (3); plasma.ts: beam+plasma (3).
// Tests: tests/rpg_sim_beam.test.ts.
import type { MechanicImpl } from '../../contract';
import { LOCK_MECHANICS } from './lock';
import { PAIR_MECHANICS } from './pairs';
import { PLASMA } from './plasma';
import { PRIMARY_MECHANICS } from './primary';

export { LOCK, LOCK_ID, isLock, lockBefore, lockFill, lockFull, lockOn, lockPower, lockRate, lockTime, pushLock, setLock } from './lock';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY_MECHANICS, ...LOCK_MECHANICS, ...PAIR_MECHANICS, ...PLASMA];

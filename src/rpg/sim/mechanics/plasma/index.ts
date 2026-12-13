// Mechanics of src/rpg/data/weapons/plasma.ts: every 'plasma.*' id (primary and secondary tree) and every 'plasma+*'
// id (the six pairings with Plasma as primary). Owner: GUN (concept/docs/next/PLASMA_BUILD.md).
import type { MechanicImpl } from '../../contract';
import { PRIMARY } from './primary';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY];

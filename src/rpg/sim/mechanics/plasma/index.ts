// Mechanics of src/rpg/data/weapons/plasma.ts: every 'plasma.*' id (primary and secondary tree) and every 'plasma+*'
// id (the six pairings with Plasma as primary). Owner: GUN (concept/docs/next/PLASMA_BUILD.md).
// primary.ts: p:plasma; secondary.ts: s:plasma (plasma.lend, the payer of lent fields); pairs.ts: plasma+gunner,
// plasma+cannon, plasma+missile, plasma+railgun, plasma+arc, plasma+beam. shared.ts: fields (layField, lendField,
// payFields: the stacking rule), Disrupted (disruptSeconds), flags and tags. Tests: tests/rpg_sim_plasma.test.ts.
import type { MechanicImpl } from '../../contract';
import { PRIMARY } from './primary';
import { SECONDARY } from './secondary';
import { PAIRS } from './pairs';

export const MECHANICS: readonly MechanicImpl<any>[] = [...PRIMARY, ...SECONDARY, ...PAIRS];

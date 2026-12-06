// Combination catalogue, part "weapons": the 15 pairs among Gun, Arc, Cryo, Chem, Mortar and Lance.
// Owner: the combination designer for this part. Three ranks per pair to start with; ids are
// `syn:<a>+<b>:<rank>` with a before b in MASTERY_RULES.laneOrder (treasury, rally, shooter, storm, snare,
// plague, bombard, marksman = Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance).
import type { PairDef, SynergyDef } from '../contract';

export const PAIRS_WEAPONS: readonly PairDef[] = [];

export const SYNERGIES_WEAPONS: readonly SynergyDef[] = [];

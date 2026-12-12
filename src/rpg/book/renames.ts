// The renames of 12 December 2026 (concept/docs/next/RENAMES.md): one word, one thing. The owner was promised that
// every renamed upgrade is listed in the book; this is that list as the book's own small data file, with the "where"
// and "why" said in a few words. tests/rpg_book.test.ts checks it against RENAMES.md (every old name is here) and
// against the game's data (every new name is in the game, no old name is left).
import type { WeaponId } from '../contract';

export const RENAMED_ON = '12 December 2026';

export interface Rename {
  /** The weapons whose chapter gets the note (a pairing names both). */
  weapons: WeaponId[];
  /** Where a player meets it, in a few words. */
  where: string;
  /** Old and new name; several names of one family are separated by "; " in the same order. */
  old: string;
  now: string;
  /** Why, in a few words. */
  why: string;
}

export const RENAMES: Rename[] = [
  { weapons: ['arc'], where: 'Arc, form', old: 'High Voltage', now: 'Heavy Arc', why: 'Voltage is Electricity\'s meter now' },
  { weapons: ['arc'], where: 'Arc, the path to that form', old: 'Voltage', now: 'Heavy Current', why: 'Voltage is Electricity\'s meter now' },
  { weapons: ['arc'], where: 'Arc, upgrade of the Heavy Arc', old: 'Overload', now: 'Boosted Bolt', why: 'Overload is an Electricity branch' },
  { weapons: ['arc'], where: 'Arc, its numbers', old: 'Bolts per overload; Overload damage', now: 'Bolts per boost; Boost damage', why: 'the numbers of the Boosted Bolt' },
  { weapons: ['gunner', 'arc'], where: 'Gunner with Arc (Charged Rounds), synergy', old: 'Overload Rounds', now: 'Boosted Rounds', why: 'Overload is an Electricity branch' },
  { weapons: ['gunner', 'arc'], where: 'Gunner with Arc, its bar', old: 'Overload Power', now: 'Boost Power', why: 'the bar of the Boosted Rounds' },
  { weapons: ['gunner', 'arc'], where: 'Gunner with Arc, its numbers', old: 'Shots per overload round; Overload round damage; Overload jumps', now: 'Shots per boosted round; Boosted round damage; Boosted round jumps', why: 'the numbers of the Boosted Rounds' },
  { weapons: ['beam', 'arc'], where: 'Beam with Arc (Charged Beam), synergy', old: 'Overload Discharge', now: 'Boosted Discharge', why: 'Overload is an Electricity branch' },
  { weapons: ['arc'], where: 'Arc Network, its links', old: 'Static Link', now: 'Arc Link', why: 'Static is Electricity\'s Static Field' },
  { weapons: ['missile', 'arc'], where: 'Missile Launcher with Arc (Charged Missiles), bar', old: 'Static Charge', now: 'Quick Sparks', why: 'Static is Electricity\'s Static Field' },
  { weapons: ['cannon'], where: 'Cannon, an old mechanic nothing grants now', old: 'Volatile', now: 'Death Explosion', why: 'Volatile will be an enemy modifier' },
  { weapons: ['cannon'], where: 'Cannon, an old mechanic nothing grants now', old: 'Chain Reaction', now: 'Domino Blasts', why: 'Chain Reaction is an Electricity branch' },
  { weapons: ['cannon'], where: 'Cannon, its number', old: 'Chain reaction links', now: 'Domino blasts per attack', why: 'the number of the Domino Blasts' },
  { weapons: ['beam'], where: 'Beam, its damage that grows on one enemy', old: 'Heat', now: 'Focus', why: 'Heat is Fire\'s meter' },
  { weapons: ['beam'], where: 'Beam, its numbers', old: 'Heat build; Heat cap; Heat kept on a new target; Crit at full heat', now: 'Focus build; Focus cap; Focus kept on a new target; Crit at full focus', why: 'the numbers of the Focus' },
  { weapons: ['beam', 'missile'], where: 'Beam with Missile Launcher (Homing Beam), bar and its number', old: 'Kept Heat; Heat kept on a kill', now: 'Kept Focus; Focus kept on a kill', why: 'the Beam\'s word is focus' },
  { weapons: ['beam', 'arc'], where: 'Beam with Arc, its number', old: 'Heat left after a discharge', now: 'Focus left after a discharge', why: 'the Beam\'s word is focus' },
  { weapons: ['cannon', 'beam'], where: 'Cannon with Beam (Lock-on Shells), bar', old: 'Lance Heat', now: 'Lance Burn', why: 'Heat is Fire\'s meter' },
  { weapons: ['beam'], where: 'Beam, an old mechanic nothing grants now', old: 'Lock Heat', now: 'Lock Burn', why: 'Heat is Fire\'s meter' },
  { weapons: ['beam'], where: 'Beam, an old mechanic nothing grants now', old: 'Split Focus', now: 'Split Lock', why: 'focus is the Beam\'s growing damage' },
  { weapons: ['beam'], where: 'Beam, an old mechanic nothing grants now', old: 'Overfocus', now: 'Hard Lock', why: 'focus is the Beam\'s growing damage' },
  { weapons: ['beam', 'cannon'], where: 'Beam with Cannon (Explosive Beam), synergy', old: 'Critical Pressure', now: 'Critical Strain', why: 'Pressure is Gravity\'s meter' },
  { weapons: ['beam', 'cannon'], where: 'Beam with Cannon, synergy', old: 'Pressure Cascade', now: 'Strain Cascade', why: 'Pressure is Gravity\'s meter' },
  { weapons: ['beam', 'cannon'], where: 'Beam with Cannon, bar', old: 'Rising Pressure', now: 'Rising Strain', why: 'Pressure is Gravity\'s meter' },
  { weapons: ['beam', 'cannon'], where: 'Beam with Cannon, bar', old: 'Chain Pressure', now: 'Spreading Strain', why: 'Pressure is Gravity\'s; chain is the Arc\'s word' },
  { weapons: ['beam', 'cannon'], where: 'Beam with Cannon, its numbers', old: 'Pressure passed on; Pressure kept', now: 'Strain passed on; Strain kept', why: 'the numbers of the strain' },
];

/** Taken out of the game on the same day. */
export const REMOVED: { weapons: WeaponId[]; name: string; why: string }[] = [
  { weapons: ['beam'], name: 'Singularity Lens', why: 'an old Beam mechanic nothing granted any more; Singularity is Gravity\'s keystone now' },
];

/** Old name to new name, one entry per name (the families split at "; "). */
export const RENAME_MAP: Map<string, string> = new Map(RENAMES.flatMap((r) => {
  const a = r.old.split('; '), b = r.now.split('; ');
  return a.map((o, i) => [o, b[i] ?? r.now] as [string, string]);
}));

export const renamesFor = (w: WeaponId): Rename[] => RENAMES.filter((r) => r.weapons.includes(w));

/** A name as the game calls it today (for texts written before the renames, like the plan's data). */
export const currentName = (name: string): string => RENAME_MAP.get(name) ?? name;

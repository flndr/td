// The owner's table of guns against enemies, read from the lead's plan data (concept/docs/next/data/plan.json,
// `target`): the design target the guns are meant to reach. It has not been measured (the owner ordered no balance
// passes), and the book says so wherever it shows it.
import { target } from '../../../concept/docs/next/data/plan.json';

/** Per archetype: Gunner, Cannon, Missile Launcher, Railgun, Arc and Beam together, and which of Arc and Beam the
 *  owner's footnote means ('' when not said). */
export const TARGET = target as unknown as Record<string, string[]>;

/** The columns in the order of `target`; the fifth is the owner's one "Arc / Beam" column for two guns. */
export const TABLE_COLS: { id: string; weapons: ('gunner' | 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam')[] }[] = [
  { id: 'gunner', weapons: ['gunner'] }, { id: 'cannon', weapons: ['cannon'] }, { id: 'missile', weapons: ['missile'] },
  { id: 'railgun', weapons: ['railgun'] }, { id: 'ab', weapons: ['arc', 'beam'] },
];
export const SIGNS: Record<string, { cls: string; word: string; show: string }> = {
  '++': { cls: 'pp', word: 'strong answer', show: '++' },
  '+': { cls: 'p', word: 'works', show: '+' },
  '~': { cls: 't', word: 'depends on the build', show: '~' },
  '-': { cls: 'm', word: 'weak', show: '−' },
};

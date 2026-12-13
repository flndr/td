// The owner's table of guns against enemies: the design target the guns are meant to reach. It has not been measured
// (the owner ordered no balance passes), and the book says so wherever it shows it. The first five columns are read
// from the lead's plan data (concept/docs/next/data/plan.json, `target`); the Plasma column, back since the owner added
// the gun on 13 December 2026, is read from the owner's own table (concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md,
// section 6.1, the column headed "Plasma").
import { target } from '../../../concept/docs/next/data/plan.json';

/** Per archetype: Gunner, Cannon, Missile Launcher, Railgun, Arc and Beam together, and which of Arc and Beam the
 *  owner's footnote means ('' when not said). */
export const TARGET = target as unknown as Record<string, string[]>;

/** The owner's table of section 6.1 as it is written (tab-separated rows under "Enemy ... Plasma"): per enemy name
 *  in lower case, per column heading, the grade with its footnote marks taken off. */
export function specTable(md: string): { cols: string[]; rows: Record<string, Record<string, string>> } {
  const lines = md.split('\n');
  const from = lines.findIndex((l) => /^\s*6\.1\b/.test(l));
  const head = lines.findIndex((l, i) => i > from && /^Enemy\t/.test(l));
  const cols = head < 0 ? [] : lines[head].split('\t').map((c) => c.trim());
  const rows: Record<string, Record<string, string>> = {};
  for (let i = head + 1; head >= 0 && i < lines.length && lines[i].includes('\t'); i++) {
    const cells = lines[i].split('\t').map((c) => c.trim().replace(/[¹²³⁴⁵⁶⁷⁸⁹⁰]+$/u, ''));
    rows[cells[0].toLowerCase()] = Object.fromEntries(cols.map((c, k) => [c, cells[k] ?? '']));
  }
  return { cols, rows };
}
/** The Plasma column of the owner's table, per enemy name in lower case. */
export const plasmaColumn = (t: ReturnType<typeof specTable>): Record<string, string> => Object.fromEntries(Object.entries(t.rows).map(([k, r]) => [k, r.Plasma ?? '']));

export type TableWeapon = 'gunner' | 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam' | 'plasma';
/** The columns: the first five in the order of `target` (the fifth is the owner's one "Arc / Beam" column for two
 *  guns), then the Plasma (its column given as read by plasmaColumn). `grade` reads a column's cell for an archetype
 *  id and its name. The book's own columns are TABLE_COLS in ./spec (which reads the specification at build time). */
export interface TableCol { id: string; weapons: TableWeapon[]; grade: (id: string, name: string) => string }
export const tableCols = (plasma: Record<string, string>): TableCol[] => [
  { id: 'gunner', weapons: ['gunner'], grade: (id) => TARGET[id]?.[0] ?? '' },
  { id: 'cannon', weapons: ['cannon'], grade: (id) => TARGET[id]?.[1] ?? '' },
  { id: 'missile', weapons: ['missile'], grade: (id) => TARGET[id]?.[2] ?? '' },
  { id: 'railgun', weapons: ['railgun'], grade: (id) => TARGET[id]?.[3] ?? '' },
  { id: 'ab', weapons: ['arc', 'beam'], grade: (id) => TARGET[id]?.[4] ?? '' },
  { id: 'plasma', weapons: ['plasma'], grade: (_, name) => plasma[name.toLowerCase()] ?? '' },
];
export const SIGNS: Record<string, { cls: string; word: string; show: string }> = {
  '++': { cls: 'pp', word: 'strong answer', show: '++' },
  '+': { cls: 'p', word: 'works', show: '+' },
  '~': { cls: 't', word: 'depends on the build', show: '~' },
  '-': { cls: 'm', word: 'weak', show: '−' },
};

// Grades against the targets (owner: MATRIX). A measured relative effectiveness (STATS relativeEffectiveness against
// the median of comparable builds) is put into the bands of the owner's brief section 13 (BRIEF_BANDS, a
// HYPOTHESIS kept by CONFIG in src/rpg/balance/targets), and the band's grade is set beside the owner's table of
// guns against enemies (gunTable(), the TARGET) and the brief's own table (BRIEF_WEAPON_TABLE, a HYPOTHESIS).
// Nothing here is measured; everything is derived from measured figures or read from the targets.
//
// Browser-safe.
import type { ArchetypeId, WeaponId } from '../../../contract';
import { bandsFromPercent, classifyBand } from '../../stats';
import type { Band, RelativeEffectiveness } from '../../stats/types';
import { BRIEF_BANDS, BRIEF_COLUMN_ENEMY, BRIEF_CONCERN, BRIEF_WEAPON_COLUMNS, BRIEF_WEAPON_TABLE, gunTable, type Grade, type GunColumn } from '../../targets';

/** A measured grade: the brief's four grades, and the two open ends outside its bands (above 180%, under 30%). */
export type MeasuredGrade = '>++' | Grade | '<-';

/** The bands in percent: above the strong band, the brief's four, under the weak band, and the brief's "potential
 *  concern" above 200% (counted only in a neutral column). Band ids are the grades. */
export const MATRIX_BANDS: readonly Band[] = bandsFromPercent([
  { id: '>++', label: `above the strong band (180% and more)`, low: BRIEF_BANDS[0].max, high: null },
  ...BRIEF_BANDS.map((b) => ({ id: b.grade, label: `${b.name} (${b.min} to ${b.max}%)`, low: b.min, high: b.max })),
  { id: '<-', label: `under the weak band (less than ${BRIEF_BANDS[BRIEF_BANDS.length - 1].min}%)`, low: null, high: BRIEF_BANDS[BRIEF_BANDS.length - 1].min },
  { id: 'concern', label: `potential balance concern (above ${BRIEF_CONCERN}% in a neutral scenario)`, low: BRIEF_CONCERN, high: null, neutralOnly: true },
]);

/** Does a measured grade meet a target grade? The middle grades exactly; the end grades with what lies beyond them
 *  ('++' is met at 130% and above, '-' under 65%). */
export function gradeMeets(measured: MeasuredGrade, target: Grade): boolean {
  if (target === '++') return measured === '++' || measured === '>++';
  if (target === '-') return measured === '-' || measured === '<-';
  return measured === target;
}

/** The verdict of one cell against a target: meets, misses, or null (no verdict) when there is no ratio or when
 *  the interval of the relative effectiveness reaches bands that meet and bands that miss. */
export function verdict(rel: RelativeEffectiveness, target: Grade | null): { grade: MeasuredGrade | null; meets: boolean | null; note: string } {
  const cls = rel.classification;
  if (!rel.ratio.ok || !cls || cls.band === null) {
    return { grade: null, meets: null, note: rel.ratio.ok ? (cls?.note ?? 'no band') : rel.ratio.message };
  }
  const grade = cls.band as MeasuredGrade;
  if (!target) return { grade, meets: null, note: cls.note };
  if (cls.certain) return { grade, meets: gradeMeets(grade, target), note: cls.note };
  const across = (cls.bandsAcross ?? []).filter((b) => b !== 'concern') as MeasuredGrade[];
  const all = across.map((g) => gradeMeets(g, target));
  if (all.length && all.every((x) => x === all[0])) return { grade, meets: all[0], note: cls.note };
  return { grade, meets: null, note: `no verdict: ${cls.note}` };
}

/** Reclassify a ratio as neutral or not (the brief's concern band counts only in a neutral column). */
export function classify(relative: number | null, neutral: boolean, interval?: { low: number | null; high: number | null }) {
  return classifyBand(relative, MATRIX_BANDS, { neutral, interval });
}

/** The owner's table column of a gun (Arc and Beam share 'arc/beam'). */
export const gunColumn = (w: WeaponId): GunColumn => (w === 'arc' || w === 'beam' ? 'arc/beam'
  : w === 'plasma' ? 'arc/beam'   // provisional (Plasma skeleton): BALANCE replaces this (the owner's Plasma column)
  : w);

/** The owner's target grade of a gun against an archetype (TARGET), or null for an enemy outside the table. */
export function ownerTarget(w: WeaponId, enemy: string): { grade: Grade; note: string | null } | null {
  const row = gunTable().rows.find((r) => r.enemy === enemy);
  if (!row) return null;
  const col = gunColumn(w);
  return { grade: row.grades[col], note: col === 'arc/beam' ? `Arc and Beam cover this column together${row.arcBeamNote ? ` (${row.arcBeamNote})` : ''}` : null };
}

/** The brief's section 13 grade (HYPOTHESIS) of a gun against an archetype, for the five archetypes its columns
 *  stand for (Swarm, Runner, Tank = Juggernaut, Armour = Bulwark, Shield = Sentinel); null elsewhere. */
export function briefTarget(w: WeaponId, enemy: string): Grade | null {
  const i = BRIEF_WEAPON_COLUMNS.findIndex((c) => BRIEF_COLUMN_ENEMY[c] === (enemy as ArchetypeId));
  return i < 0 ? null : BRIEF_WEAPON_TABLE[w][i];
}

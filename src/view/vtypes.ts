// Internal types and small accessors of the sprite renderer (src/view/). Everything the renderer reads
// from the simulation goes through the accessors here, so a contract change touches one file.
// Fields are read defensively (old fixtures without age fields still draw).
import type { AgeIx, Enemy, EnemyId, RenderState, Shell, ShotLook, Tower, TowerId } from '../types';
import type { AgeId, Family, UnitKindId } from '../art/manifest';
import {
  SM_SLOWED, SM_FROZEN, SM_POISONED, SM_BURNING, SM_EXPOSED, SM_CRACKED, SM_GILDED, SM_CHARGED,
} from '../data/marks';

export const COLS = 10;
export const ROWS = 14;
/** Rows of the canvas: the 10 x 14 grid plus half a tile of margin above and below. */
export const VIEW_ROWS = ROWS + 1;
/** Pixels per tile of every art image. */
export const PPT = 78;
export const TAU = Math.PI * 2;

export type { AgeIx };
export const AGES: readonly AgeId[] = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'];
export const NAGES = 6;
export const WAVES_PER_AGE = 30;

/** First age of each family (BUILD.md ruling 2). */
export const FIRST_AGE: Record<Family, AgeIx> = {
  shooter: 0, bombard: 0, snare: 0, treasury: 0, marksman: 1, rally: 1, plague: 2, storm: 3,
};

/** How a flying thing is drawn (age-appropriate; derived from the simulation's ShotLook and the age). */
export type ProjKind =
  | 'pebble' | 'arrow' | 'bolt' | 'bullet' | 'laser'       // direct shots (Shooter, Marksman)
  | 'boulder' | 'stone' | 'cannonball' | 'shell' | 'plasma' // lobbed (Bombard)
  | 'gourd' | 'flask' | 'vial' | 'canister' | 'nanite';     // lobbed (Plague)

// ---------- accessors ----------

export function clampAge(a: number): AgeIx {
  return (a > 0 ? (a >= 5 ? 5 : a | 0) : 0) as AgeIx;
}
export function towerFamily(t: Tower): Family { return t.type as Family; }
export function towerAge(t: Tower): AgeIx {
  const a = t.age as number | undefined;
  return a === undefined ? FIRST_AGE[towerFamily(t)] : clampAge(a);
}
/** game.time of the last age step (morph animation); -1 if never. */
export function towerAdvancedAt(t: Tower): number { return (t.advancedAt as number | undefined) ?? -1; }

export function worldAgeOf(st: RenderState): AgeIx {
  const w = st.worldAge as number | undefined;
  if (w !== undefined) return clampAge(w);
  return clampAge(Math.floor(Math.max(0, st.wave - 1) / WAVES_PER_AGE));
}

export function enemyAge(e: Enemy, world: AgeIx): AgeIx {
  const a = e.age as number | undefined;
  return a === undefined ? world : clampAge(a);
}
/** Distance walked, for the walk cycle. */
export function enemyWalk(e: Enemy): number { return (e.walk as number | undefined) ?? e.d; }

/**
 * Art kind of an enemy. The sim type 'boss' is both the 10-wave champion and the age boss; the age boss
 * comes on the last wave of each age (30, 60, ...), so the wave number tells them apart.
 */
export function enemyUnit(e: Enemy): UnitKindId | 'boss' {
  if (e.type === 'boss') {
    const ab = e.ageBoss as boolean | undefined;
    if (ab !== undefined) return ab ? 'boss' : 'champion';
    return e.wave % WAVES_PER_AGE === 0 ? 'boss' : 'champion';
  }
  return e.type as UnitKindId;
}

/** SM_* status bits: the simulation's Enemy.marks, or derived from the status fields when absent. */
export function enemyStatus(e: Enemy, time: number): number {
  const m = e.marks as number | undefined;
  if (m !== undefined) return m;
  let s = 0;
  if (e.frozenUntil > time) s |= SM_FROZEN;
  else if (e.slowUntil > time && e.slow > 0) s |= SM_SLOWED;
  if (e.poisonUntil > time && e.poison > 0) s |= SM_POISONED;
  if (e.burnUntil > time) s |= SM_BURNING;
  if (e.exposedUntil > time) s |= SM_EXPOSED;
  if (e.crackedUntil > time) s |= SM_CRACKED;
  if (e.gildedUntil > time) s |= SM_GILDED;
  if (e.chargedUntil > time) s |= SM_CHARGED;
  return s;
}
export { SM_SLOWED, SM_FROZEN, SM_POISONED, SM_BURNING, SM_EXPOSED, SM_CRACKED, SM_GILDED, SM_CHARGED };

/** Direct shot look -> projectile drawn. */
export function shotProj(look: ShotLook | undefined, age: AgeIx, fam: Family): ProjKind {
  switch (look) {
    case 'stone': return 'pebble';
    case 'arrow': return 'arrow';
    case 'bolt': return 'bolt';
    case 'tracer': return 'bullet';
    case 'beam': return 'laser';
    default: return projFor(fam, age);
  }
}

/** Lobbed shell -> body drawn. */
export function shellProj(s: Shell): ProjKind {
  const age = clampAge((s.age as number | undefined) ?? 0);
  const look = s.look as ShotLook | undefined;
  if (s.kind === 'plague' || look === 'glob') return (['gourd', 'gourd', 'flask', 'vial', 'canister', 'nanite'] as const)[age];
  if (look === 'beam') return 'plasma';
  if (look === 'shell') return age >= 4 ? 'shell' : 'cannonball';
  if (look === 'stone') return age === 0 ? 'boulder' : 'stone';
  return (['boulder', 'stone', 'stone', 'cannonball', 'shell', 'plasma'] as const)[age];
}

/** Age-appropriate projectile of a family's shot when the simulation gives no look. */
export function projFor(family: Family, age: AgeIx): ProjKind {
  switch (family) {
    case 'shooter': return age === 0 ? 'pebble' : age === 1 ? 'arrow' : age === 2 ? 'bolt' : age <= 4 ? 'bullet' : 'laser';
    case 'marksman': return age <= 2 ? 'bolt' : age <= 4 ? 'bullet' : 'laser';
    case 'bombard': return (['boulder', 'stone', 'stone', 'cannonball', 'shell', 'plasma'] as const)[age];
    case 'plague': return (['gourd', 'gourd', 'flask', 'vial', 'canister', 'nanite'] as const)[age];
    default: return age <= 1 ? 'arrow' : age === 2 ? 'bolt' : age <= 4 ? 'bullet' : 'laser';
  }
}

// ---------- daylight palette and tables ----------

/** Role colours tuned for bright ground (the neon config colours wash out in daylight). */
export const ROLE: Record<Family, string> = {
  shooter: '#19A7E0', bombard: '#3A63D8', snare: '#8EDCF5', treasury: '#F2B705',
  marksman: '#12B892', rally: '#F4F4F4', plague: '#9BD62A', storm: '#9A66FF',
};
export const FAMILY_IX: Record<Family, number> = {
  shooter: 0, bombard: 1, snare: 2, treasury: 3, marksman: 4, rally: 5, plague: 6, storm: 7,
};
export const FAMILY_LIST: readonly Family[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
export const UNIT_IX: Record<UnitKindId | 'boss', number> = {
  mite: 0, runner: 1, swarmling: 2, brute: 3, shield: 4, splitter: 5, healer: 6, champion: 7, boss: 8,
};
/** Units big enough to carry a health bar. */
export const BIG_UNIT: Record<UnitKindId | 'boss', boolean> = {
  mite: false, runner: false, swarmling: false, brute: true, shield: true, splitter: true, healer: false, champion: true, boss: true,
};
/** Stand-in marker size class per unit kind (0 small .. 3 boss). */
export const UNIT_CLASS: Record<UnitKindId | 'boss', number> = {
  mite: 0, runner: 0, swarmling: 0, brute: 2, shield: 1, splitter: 2, healer: 1, champion: 2, boss: 3,
};
export function familyOfTowerId(id: TowerId): Family { return id as Family; }
export function unitOfEnemyId(id: EnemyId, wave = 1): UnitKindId | 'boss' {
  if (id === 'boss') return wave % WAVES_PER_AGE === 0 ? 'boss' : 'champion';
  return id as UnitKindId;
}

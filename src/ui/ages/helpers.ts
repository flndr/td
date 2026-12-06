// Pure helpers for the ages interface: age names, role colours, readable tints, tier lookups.
import type { AbilityData, AgeIndex, FamilyDef, FamilyId, PathDef, PathSlot, Split, StatusDef, TierDef } from './types';

export const AGE_IDS = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'] as const;
export const AGE_NAMES = ['Stone', 'Bronze', 'Medieval', 'Industrial', 'Modern', 'Future'] as const;
export const ageName = (a: number): string => AGE_NAMES[clampAge(a)];
export const clampAge = (a: number): AgeIndex => Math.max(0, Math.min(5, Math.floor(a))) as AgeIndex;
export const ageIndexOf = (name: string): AgeIndex => {
  const i = AGE_NAMES.findIndex((n) => name.toLowerCase().startsWith(n.toLowerCase()));
  return clampAge(i < 0 ? 0 : i);
};

/** Role colours (AGES.md). They never change between ages. */
export const ROLE_COLOURS: Record<FamilyId, string> = {
  shooter: '#29E0FF',
  bombard: '#5B8CFF',
  snare: '#A8E6FF',
  storm: '#B38CFF',
  marksman: '#3DFFC8',
  plague: '#9BFF3D',
  rally: '#E8F0FF',
  treasury: '#FFD23F',
};
export const roleColour = (f: FamilyId | FamilyDef): string =>
  typeof f === 'string' ? ROLE_COLOURS[f] : f.role_colour || ROLE_COLOURS[f.id];

/** Plural used in interface text ("Remember for Shooters", "Marksmen start in the Bronze Age"). */
const PLURAL: Record<FamilyId, string> = {
  shooter: 'Shooters', bombard: 'Bombards', snare: 'Snares', treasury: 'Treasuries',
  marksman: 'Marksmen', rally: 'Rallies', plague: 'Plagues', storm: 'Storms',
};
export const plural = (f: FamilyDef): string => PLURAL[f.id] ?? f.name + 's';

export const NUMERALS = ['I', 'II', 'III', 'IV', 'V'] as const;
export const numeral = (tier: number): string => NUMERALS[tier - 1] ?? String(tier);
export const SLOTS: readonly PathSlot[] = ['A', 'B', 'C'];
export const slotIndex = (s: PathSlot): 0 | 1 | 2 => (s === 'A' ? 0 : s === 'B' ? 1 : 2);

/* ---------- family / form ---------- */

export const firstAge = (f: FamilyDef): AgeIndex => ageIndexOf(f.starts);
/** Form name of a family at an age (clamped to the family's first and last form). */
export function formName(f: FamilyDef, age: number): string {
  const i = Math.max(0, Math.min(f.forms.length - 1, age - firstAge(f)));
  return f.forms[i];
}
/** True when the family picks once at build time (Marksman, Rally, Plague, Storm). */
export const picksAtBuild = (f: FamilyDef): boolean => f.pick_points[0]?.toLowerCase().startsWith('build') ?? false;
/** "5 picks: Bronze → Future" / "4 picks: at build → Future" */
export function picksLine(f: FamilyDef): string {
  const first = picksAtBuild(f) ? 'at build' : f.pick_points[0];
  return `${f.picks} picks: ${first} → ${f.pick_points[f.pick_points.length - 1]}`;
}

/* ---------- tiers ---------- */

/** Next tier of a path given the owned count, or null when the path is complete. */
export const nextTier = (p: PathDef, owned: number): TierDef | null => p.tiers[owned] ?? null;
export const tierById = (data: AbilityData, id: string): { family: FamilyDef; path: PathDef; tier: TierDef } | null => {
  const [fid, pid] = id.split('.');
  const family = data.families.find((f) => f.id === fid);
  const path = family?.paths.find((p) => p.id === `${fid}.${pid}`);
  const tier = path?.tiers.find((t) => t.id === id);
  return family && path && tier ? { family, path, tier } : null;
};
export const findTier = (f: FamilyDef, id: string): { path: PathDef; tier: TierDef } | null => {
  for (const path of f.paths) for (const tier of path.tiers) if (tier.id === id) return { path, tier };
  return null;
};
export const splitTotal = (s: Split): number => s[0] + s[1] + s[2];
export const addToSplit = (s: Split, slot: PathSlot): Split => {
  const n = [s[0], s[1], s[2]] as [number, number, number];
  n[slotIndex(slot)]++;
  return n;
};

/** Statuses a tier sets, from the statuses' `sources` lists. */
export function statusesOf(data: AbilityData, tierId: string): StatusDef[] {
  return data.statuses.filter((s) => s.sources.some((src) => src === tierId));
}

/** A piece of a tier's "works with" text, resolved to something tappable when possible. */
export type WorksWithChip =
  | { kind: 'tier'; label: string; tierId: string }
  | { kind: 'family'; label: string; family: FamilyId }
  | { kind: 'text'; label: string };

/** Splits "Plague, Snare, Bombard Incendiary, its own Afterglow" into chips that jump to tiers or families. */
export function worksWithChips(data: AbilityData, text: string | null): WorksWithChip[] {
  if (!text) return [];
  const parts = text.replace(/\([^)]*\)/g, '').split(/,|;|\band\b/).map((s) => s.trim()).filter(Boolean);
  const out: WorksWithChip[] = [];
  for (const label of parts) {
    let hit: WorksWithChip | null = null;
    const low = label.toLowerCase();
    for (const f of data.families) {
      for (const p of f.paths) for (const t of p.tiers) {
        if (!hit && low.includes(t.name.toLowerCase()) && t.name.length > 3) hit = { kind: 'tier', label, tierId: t.id };
      }
    }
    if (!hit) {
      const f = data.families.find((f) => low === f.name.toLowerCase() || low === plural(f).toLowerCase() || low.startsWith(f.name.toLowerCase() + ' '));
      if (f) hit = { kind: 'family', label, family: f.id };
    }
    out.push(hit ?? { kind: 'text', label });
  }
  return out;
}

/* ---------- colour ---------- */

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}
const toHex = (c: number[]): string => '#' + c.map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, '0')).join('');
function lum(c: [number, number, number]): number {
  const f = (x: number) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function contrast(a: string, b: string): number {
  const la = lum(rgb(a)); const lb = lum(rgb(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const readableCache = new Map<string, string>();
/**
 * The colour itself when it reads on `bg` at 4.5:1, otherwise mixed toward white until it does.
 * Used for text in a path tint (deep tints such as Siege #4469BF are too dark for text).
 */
export function readable(hex: string, bg = '#161E2C', min = 4.5): string {
  const key = hex + bg + min;
  const hit = readableCache.get(key);
  if (hit) return hit;
  const c = rgb(hex);
  let out = hex;
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const m = toHex(c.map((x) => x + (255 - x) * t));
    if (contrast(m, bg) >= min) { out = m; break; }
  }
  readableCache.set(key, out);
  return out;
}
/** Dark or light text for a filled surface of this colour. */
export const onColour = (hex: string): string => (contrast(hex, '#061018') >= contrast(hex, '#ffffff') ? '#061018' : '#ffffff');

/* ---------- numbers ---------- */

/** 1240 -> "1,240"; 1.24e6 -> "1.24M". */
export function fmt(n: number): string {
  if (!isFinite(n)) return '∞';
  const a = Math.abs(n);
  if (a < 1e6) return Math.round(n).toLocaleString('en-US');
  const units = ['M', 'B', 'T', 'Qa', 'Qi'];
  let v = n / 1e6; let i = 0;
  while (Math.abs(v) >= 1000 && i < units.length - 1) { v /= 1000; i++; }
  return (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)) + units[i];
}

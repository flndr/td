// The book's view of the enemies, the campaign and the guns' rhythm, read from the game's data at build time:
// src/rpg/data/enemies (ENEMIES, BOSSES, MODIFIERS, TIERS, ARMOUR), src/rpg/data/waves (formations, phases, the
// campaign's length and its endless bosses), src/rpg/sim/waves (campaignWaves: the 100 waves everyone plays),
// src/rpg/sim/rules.ts (the armour floor, shields, the repair cap, protection, limits) and src/rpg/sim/contract.ts
// (targeting). Nothing about an enemy is written in this file; the components print these values.
import {
  ARCHETYPE_IDS, BOSS_IDS, MODIFIER_IDS, OFFSPRING_IDS, PIPELINE_STATS, RANGE_UNITS_PER_TILE, TIER_IDS, WEAPON_IDS,
  type ArchetypeId, type BossDef, type BossId, type EnemyDef, type EnemyId, type FamilyId, type OffspringId, type WeaponId,
} from '../contract';
import { ARMOUR, BOSSES, ENEMIES, MODIFIERS, TIERS } from '../data/enemies';
import { CAMPAIGN_WAVES, ENDLESS_BOSSES, FORMATION_IDS, FORMATIONS, PHASES, SPEED_SCALE } from '../data/waves';
import { WORLD_ART } from '../art/world';
import { AREA_WEAPONS, ARMOR_FLOOR, BEAM_PACKET, HARD_CAP, OFFSPRING, PROTECT_CAP, REPAIR_CAP, SHIELD, SHIELD_MULT, STATUS_FLOOR, TOUGH, WINDUP_PAUSE } from '../sim/rules';
import { DEFAULT_TARGETING, TARGET_LABELS, TARGET_MODES, type TargetMode } from '../sim/contract';
import { campaignWaves, type WaveSpec } from '../sim/waves';

export { ARCHETYPE_IDS, BOSS_IDS, MODIFIER_IDS, OFFSPRING_IDS, TIER_IDS, ENEMIES, BOSSES, MODIFIERS, TIERS, FORMATION_IDS, FORMATIONS, PHASES, CAMPAIGN_WAVES, ENDLESS_BOSSES };
export { ARMOR_FLOOR, BEAM_PACKET, HARD_CAP, OFFSPRING, PROTECT_CAP, REPAIR_CAP, SHIELD, SHIELD_MULT, STATUS_FLOOR, TOUGH, WINDUP_PAUSE, AREA_WEAPONS };
export { DEFAULT_TARGETING, TARGET_LABELS, TARGET_MODES, type TargetMode };

/* ---------- words for numbers ---------- */

export const pct = (x: number): string => `${Math.round(x * 1000) / 10}%`;
export const num = (x: number): string => (Number.isInteger(x) ? x.toLocaleString('en-GB') : String(Math.round(x * 100) / 100));
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen'];
export const words = (n: number, cap = false): string => { const t = WORDS[n] ?? String(n); return cap ? t.charAt(0).toUpperCase() + t.slice(1) : t; };
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Armour in reference hits as the player reads it: the data's word for it (None, Low, Medium, High), else a number. */
export function armourWord(hits: number): string {
  const k = (Object.keys(ARMOUR) as (keyof typeof ARMOUR)[]).find((x) => ARMOUR[x] === hits);
  return k ? cap(k) : `${num(hits)} hits`;
}
export const ARMOUR_STEPS: { word: string; hits: number }[] = (Object.keys(ARMOUR) as (keyof typeof ARMOUR)[]).map((k) => ({ word: cap(k), hits: ARMOUR[k] }));

/* ---------- families ---------- */

/** The five families of the waves' enemies. The family ids are the data's; their names and what they do are the
 *  owner's specification's words (section 2), the only enemy text the book writes itself. */
export const FAMILY_WORDS: Record<Exclude<FamilyId, 'offspring' | 'boss'>, { name: string; does: string }> = {
  standard: { name: 'Standard', does: 'the basic tests of a defence' },
  heavy: { name: 'Heavy', does: 'take a lot of damage, or shrug small hits off' },
  energy: { name: 'Energy', does: 'defend themselves in other ways: shield, repair, cloak' },
  spawner: { name: 'Spawner', does: 'become more enemies' },
  support: { name: 'Support', does: 'make the enemies around them stronger' },
};
export const FAMILIES = (Object.keys(FAMILY_WORDS) as (keyof typeof FAMILY_WORDS)[]).map((id) => ({ id, ...FAMILY_WORDS[id], list: ARCHETYPE_IDS.filter((a) => ENEMIES[a].family === id) }));

/* ---------- offspring and who releases them ---------- */

/** The parents of each kind of offspring, read from the abilities that spawn it ('onDeath', 'lay', a boss's own lay)
 *  of the archetypes, the bosses and the modifiers. */
export function parentsOf(o: OffspringId): string[] {
  const of = (abs: readonly { id: string; of?: unknown }[] | undefined): boolean => !!abs?.some((a) => a.of === o);
  return [
    ...ARCHETYPE_IDS.filter((a) => of(ENEMIES[a].abilities)).map((a) => ENEMIES[a].name),
    ...BOSS_IDS.filter((b) => of(BOSSES[b].abilities)).map((b) => `the ${BOSSES[b].name}`),
    ...MODIFIER_IDS.filter((m) => of(MODIFIERS[m].abilities)).map((m) => `${MODIFIERS[m].name} enemies`),
  ];
}
/** The offspring an archetype releases (from its abilities). */
export const offspringOf = (a: EnemyId): OffspringId[] =>
  OFFSPRING_IDS.filter((o) => ENEMIES[a].abilities.some((x) => x.of === o));

/* ---------- pictures ---------- */

/** The concept models beside the book (src/rpg/book/public/img/<id>.webp): every archetype and boss, three of the
 *  four offspring (the Spark has no model: its mark stands in). The test checks each file. */
export const PORTRAITS: ReadonlySet<EnemyId> = new Set<EnemyId>([...ARCHETYPE_IDS, ...BOSS_IDS, 'splitling', 'drone', 'hatchling']);
export const portrait = (id: EnemyId): string | null => (PORTRAITS.has(id) ? `img/${id}.webp` : null);
/** The bosses' state pictures (concept models): boss-<id>-<state>.webp. */
export const BOSS_STATE_PICS: Record<BossId, { file: string; means: string }[]> = {
  harvester: [],
  leviathan: [{ file: 'full', means: 'three plates' }, { file: 'two', means: 'two plates' }, { file: 'last', means: 'one plate' }, { file: 'core', means: 'bare hull' }],
  aegis: [{ file: 'shielded', means: 'shielded' }, { file: 'warning', means: 'about to change' }, { file: 'exposed', means: 'exposed' }],
  hive: [{ file: 'full', means: 'full' }, { file: 'half', means: 'below half' }, { file: 'spent', means: 'spent' }],
  overlord: [{ file: 'aura', means: 'its aura' }],
  colossus: [{ file: 'armoured', means: 'plated' }, { file: 'shielded', means: 'shielded' }, { file: 'regenerating', means: 'regenerating' }],
};

/** Whether the board already draws it with its own art (the baked atlases, src/rpg/art/world.ts), or with a
 *  stand-in sprite until the bake reaches it. */
export function ownArt(id: EnemyId): boolean {
  const w = WORLD_ART as { units?: Record<string, unknown>; bosses?: Record<string, unknown> } | null;
  if (!w) return false;
  return (BOSS_IDS as readonly string[]).includes(id) ? !!w.bosses?.[id] : !!w.units?.[id];
}

/* ---------- the campaign ---------- */

let cached: readonly WaveSpec[] | null = null;
/** The campaign's waves, made once (the same generator and seed the fight uses: the same waves for everyone). */
export function campaign(): readonly WaveSpec[] {
  if (!cached) cached = campaignWaves(CAMPAIGN_WAVES);
  return cached;
}
/** The first campaign wave an archetype walks in. */
export function firstWave(a: ArchetypeId): number | null {
  return campaign().find((w) => w.groups.some((g) => g.archetype === a) || w.boss?.guards.some((g) => g.archetype === a))?.wave ?? null;
}
/** The campaign waves a boss leads. */
export const bossWaves = (b: BossId): number[] => campaign().filter((w) => w.boss?.id === b).map((w) => w.wave);
/** The first wave a formation is used in the campaign. */
export const formationFirst = (f: string): number | null => campaign().find((w) => w.formation === f)?.wave ?? null;
/** The first wave a modifier or tier is carried. */
export const modifierFirst = (m: string): number | null => campaign().find((w) => w.groups.some((g) => g.modifiers.includes(m as never)) || w.boss?.modifiers.includes(m as never))?.wave ?? null;
export const tierFirst = (t: string): number | null => campaign().find((w) => w.groups.some((g) => g.tier === t) || w.boss?.tier === t)?.wave ?? null;
/** Everyone's walking speed by the last campaign wave (the data's knots). */
export const SPEED_AT_END = SPEED_SCALE[SPEED_SCALE.length - 1][1];

/* ---------- abilities as numbers (for the defence chapter) ---------- */

export const abilityOf = (id: EnemyId, ability: string): Record<string, unknown> | undefined => ENEMIES[id].abilities.find((a) => a.id === ability) as Record<string, unknown> | undefined;
export const n = (x: unknown): number => (typeof x === 'number' ? x : NaN);
/** Who has a shield, who repairs, who protects: the archetypes by their numbers. */
export const shielded = (): EnemyDef[] => ARCHETYPE_IDS.map((a) => ENEMIES[a]).filter((e) => e.shield > 0);
export const repairing = (): EnemyDef[] => ARCHETYPE_IDS.map((a) => ENEMIES[a]).filter((e) => e.repair > 0);
export const armoured = (): EnemyDef[] => ARCHETYPE_IDS.map((a) => ENEMIES[a]).filter((e) => e.armour > 0);

export const bossOf = (id: BossId): BossDef => BOSSES[id];

/* ---------- the guns' rhythm ---------- */

export const tiles = (rangeUnits: number): number => rangeUnits / RANGE_UNITS_PER_TILE;
export const pipeline = (id: string): number => PIPELINE_STATS.find((s) => s.id === id)?.base ?? 0;
export const defaultMode = (w: WeaponId): string => TARGET_LABELS[DEFAULT_TARGETING[w]];
export const modesFor = (w: WeaponId): TargetMode[] => TARGET_MODES.filter((m) => m !== 'thickest' || AREA_WEAPONS.includes(w));
export { WEAPON_IDS };

// Static age data: ages, each family's forms and unlocks, how shots look per form, and small pure helpers a
// sprite renderer can use without knowing the rules. Source: concept/docs/AGES.md and BUILD.md rulings 2-8.
// Owner after the architect: simulation core (numbers marked TUNE may be balanced; ids and names are contract).
import type { AgeDef, AgeId, AgeIx, FamilyAgeDef, FormDef, FormId, ShotLook, TowerId } from '../types';

export const AGE_IDS: readonly AgeId[] = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'];
export const FUTURE: AgeIx = 5;

/** Waves per world age: the world advances after wave 30, 60, ... (bronze from 31). TUNE. */
export const WORLD_AGE_WAVES = 30;
/** Upgrades a tower takes in every age before Future before its only purchase is the age step. */
export const UPGRADES_PER_AGE = 5;
/** Power step per advance (BUILD.md ruling 4). TUNE. Applied once per age above the family's first age. */
export const AGE_STEP = { dmg: 2, treasuryIncome: 1.6, rallyBoost: 1.0 };
/** Families whose damage steps by more than AGE_STEP.dmg per age (second balance pass): the Shooter hits one enemy
 *  per target while area families gain with crowd size, which grows with the ages; without this it falls to a
 *  tenth of par by the Industrial Age. TUNE. */
export const AGE_STEP_DMG: Partial<Record<TowerId, number>> = { shooter: 2.15, marksman: 2.3 };
/** Damage multiplier per age step of a family. */
export function ageDmgStep(family: TowerId): number { return AGE_STEP_DMG[family] ?? AGE_STEP.dmg; }
/**
 * Price of the age step (advance) of a tower now in absolute age `age`: ADVANCE_BASE[family] x ADVANCE_GROWTH^age,
 * then x Fire Sale (mods.cost) x Patron. TUNE (balance pass in scripts/sim.ts).
 */
export const ADVANCE_BASE: Record<TowerId, number> = {
  shooter: 400, bombard: 600, snare: 480, treasury: 640, marksman: 600, rally: 1100, plague: 600, storm: 640,
};
export const ADVANCE_GROWTH = 5;
/** An age step that would put a tower more than one age ahead of the world costs this much more per age beyond
 *  one (third pass, the first real player advanced so fast that regular waves were no fight). TUNE. */
export const AHEAD_PRICE = 4;
/** "Ahead" is measured against the world age of this many waves from now. TUNE. */
export const AHEAD_LEAD = 10;
/**
 * Power bands by age (lead's ruling after the second pass): a form's strength depends on its age, not on how many
 * steps its family has had. A family that starts in a later age is built with the track levels of the ages it
 * skipped (SKIPPED_LEVELS per skipped age, shown as levels it already has) and the power step of every age
 * below its first (game.ts computeStats uses the absolute age); its build price includes what those levels and
 * age steps would have cost an early family (game.ts cost()).
 */
export const SKIPPED_LEVELS: readonly [number, number, number] = [3, 1, 1];
/** Toughness step: enemy health and armour x TOUGH_STEP per world age of their wave, on top of hpScale. TUNE. */
export const TOUGH_STEP = 1.5;
/** Age boss (BUILD.md ruling 8): a 'boss' with x hp, x gold and x lives of a champion. TUNE. */
export const AGE_BOSS = { hp: 1.5, gold: 3, lives: 2 };
/** Seconds between the end of an age-boss wave and the first wave of the new world age (board sweep). */
export const WORLD_ADVANCE_GAP = 6;

export const AGES: readonly AgeDef[] = [
  { id: 'stone', ix: 0, name: 'Stone Age', firstWave: 1, boss: 'War Mammoth' },
  { id: 'bronze', ix: 1, name: 'Bronze Age', firstWave: 31, boss: 'War Elephant' },
  { id: 'medieval', ix: 2, name: 'Medieval Age', firstWave: 61, boss: 'Siege Tower' },
  { id: 'industrial', ix: 3, name: 'Industrial Age', firstWave: 91, boss: 'Ironclad Locomotive' },
  { id: 'modern', ix: 4, name: 'Modern Age', firstWave: 121, boss: 'Tank' },
  { id: 'future', ix: 5, name: 'Future Age', firstWave: 151, boss: 'Harvester' },
];

const FORM_NAMES: Record<TowerId, readonly string[]> = {
  shooter: ['Sling Thrower', 'Archer Tower', 'Repeating Crossbow', 'Gatling Gun', 'Machine-Gun Nest', 'Pulse Laser'],
  bombard: ['Rock Thrower', 'Catapult', 'Trebuchet', 'Field Cannon', 'Howitzer', 'Nova Cannon'],
  snare: ['Tar Pit', 'Net Thrower', 'Caltrop Scatterer', 'Barbed-Wire Post', 'Cryo Sprayer', 'Stasis Emitter'],
  treasury: ["Forager's Hut", 'Trading Post', 'Mint', 'Factory', 'Bank Tower', 'Matter Forge'],
  marksman: ['Ballista', 'Arbalest Tower', 'Sharpshooter', 'Sniper Nest', 'Rail Lance'],
  rally: ['War Drums', 'Bell Tower', 'Signal Tower', 'Radar Tower', 'Uplink Spire'],
  plague: ["Alchemist's Cauldron", 'Chem Works', 'Toxin Sprayer', 'Nanite Hive'],
  storm: ['Lightning Cage', 'Arc Projector', 'Storm Lattice'],
};

const FIRST_AGE: Record<TowerId, AgeIx> = {
  shooter: 0, bombard: 0, snare: 0, treasury: 0, marksman: 1, rally: 1, plague: 2, storm: 3,
};

export const FAMILY_IDS: readonly TowerId[] = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];

export const FAMILIES = {} as Record<TowerId, FamilyAgeDef>;
export const FORMS = {} as Record<FormId, FormDef>;
for (const id of FAMILY_IDS) {
  const first = FIRST_AGE[id];
  const forms: FormDef[] = FORM_NAMES[id].map((name, i) => {
    const age = (first + i) as AgeIx;
    const f: FormDef = { id: formId(id, age), family: id, age, name };
    FORMS[f.id] = f;
    return f;
  });
  FAMILIES[id] = { id, firstAge: first, unlockTech: first, forms, picks: 6 - first - (first > 0 ? 0 : 1), buildPick: first > 0 };
}
// picks: families from Stone pick at each of 5 advances (5); later families pick when built plus at each
// advance: marksman/rally 1 + 4 = 5, plague 1 + 3 = 4, storm 1 + 2 = 3 (FINAL.md section 1).

/** Shot look per family, indexed by absolute age (entries before the family's first age are unused). */
export const SHOT_LOOK: Record<TowerId, readonly ShotLook[]> = {
  shooter: ['stone', 'arrow', 'bolt', 'tracer', 'tracer', 'beam'],
  bombard: ['stone', 'stone', 'stone', 'shell', 'shell', 'beam'],
  snare: ['glob', 'stone', 'stone', 'stone', 'shell', 'beam'],      // Long Throw: tar, net, caltrops, bola, canister, seed
  treasury: ['stone', 'arrow', 'bolt', 'tracer', 'tracer', 'beam'], // Mercenaries volleys
  marksman: ['bolt', 'bolt', 'bolt', 'tracer', 'tracer', 'beam'],
  rally: ['tracer', 'tracer', 'tracer', 'tracer', 'tracer', 'beam'],
  plague: ['glob', 'glob', 'glob', 'glob', 'glob', 'glob'],
  storm: ['arc', 'arc', 'arc', 'arc', 'arc', 'arc'],
};

// ---------- pure helpers ----------

export function formId(family: TowerId, age: AgeIx): FormId { return `${family}.${AGE_IDS[age]}` as FormId; }
export function formName(family: TowerId, age: AgeIx): string {
  return FAMILIES[family].forms[age - FAMILIES[family].firstAge]?.name ?? FAMILIES[family].forms[0].name;
}
/** World age during wave w (1-based): 0 for waves 1-30, 1 for 31-60, ..., 5 from 151. */
export function worldAgeOfWave(w: number): AgeIx {
  return Math.max(0, Math.min(FUTURE, Math.floor((Math.max(1, w) - 1) / WORLD_AGE_WAVES))) as AgeIx;
}
/** True for the last wave of an age before Future (30, 60, 90, 120, 150): it carries the age boss. */
export function isAgeBossWave(w: number): boolean { return w > 0 && w % WORLD_AGE_WAVES === 0 && w <= WORLD_AGE_WAVES * FUTURE; }
/** True for every wave that carries an age boss: the five world-advancing ones and the Harvester every 30 waves after 150. */
export function hasAgeBoss(w: number): boolean { return w > 0 && w % WORLD_AGE_WAVES === 0; }
/** Sprite facing 0..7 for an angle in radians (0 = east, 2 = south, 4 = west, 6 = north; screen y down). */
export function facing8(angle: number): number { return (((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8); }
/** Walk-cycle frame for an enemy: frames per tile of walking `perTile`, `frames` frames in the cycle. */
export function walkFrame(walk: number, frames: number, perTile = 6): number { return (Math.floor(walk * perTile) % frames + frames) % frames; }
/** Unit sprite key: `${age}.${type}`, e.g. 'bronze.brute'. */
export function unitKey(age: AgeIx, type: string): string { return AGE_IDS[age] + '.' + type; }

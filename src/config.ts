// All tunable game data lives here: map, towers, enemies, perks, waves, meta upgrades.
// Distances are in tiles, times in seconds.
import { AGE_BOSS, CLOCK_MASTERY, TOUGH_ERA_WAVES, TOUGH_STEP, WORLD_CLOCK, clockHasAgeBoss, toughEra } from './data/ages';
import type {
  EnemyDef, EnemyId, MetaDef, MetaLevels, Mods, PerkDef, TowerBase, TowerDef, TowerId, TowerMods,
  TrackDef, WaveDef, WaveSpawn, WorldClock,
} from './types';
import type { ItemDef, MasteryGrades } from './mastery/contract';
import { MASTERY_RULES } from './mastery/data/rules';

export type { MasteryGrades };

export const COLS = 10;
export const ROWS = 14;

// Lane the enemies follow, as tile coordinates (tile centres). Enters top-left, exits at the bottom.
export const WAYPOINTS: [number, number][] = [
  [1, -1.3], [1, 2], [8, 2], [8, 5], [1, 5], [1, 8], [8, 8], [8, 11], [4, 11], [4, 14.3],
];

// Scenery plots of the Greenwood map (the same in every age): never buildable. The art kit carries the same
// list; they must match exactly. [column, row], 0-based.
export const SCENERY_TILES: readonly (readonly [number, number])[] = [
  [5, 0], [6, 0], [7, 0], [8, 0], [9, 0], [9, 1],   // north-east plot
  [0, 12], [1, 12], [0, 13], [1, 13],               // south-west plot
  [9, 12], [8, 13], [9, 13],                        // south-east plot
];

export const START_GOLD = 320;
/** Gate strength at the start of a run (third pass: 100 instead of 20 lives, so a few dozen leaks of a crowded
 *  run are normal). A leak costs its kind's `lives` (swarm kinds 1, ordinary 2, big 3, champion 15, age boss x2). */
export const START_LIVES = 100;
/** Gate strength per level of the permanent Hull Plating upgrade, and what Reinforce grants. */
export const LIVES_PER_META = 10;
export const REINFORCE_LIVES = 25;
export const SELL_REFUND = 0.7;
/** Moving a tower costs this share of the gold spent on it (a swap: of the cheaper tower's); fourth pass. TUNE. */
export const MOVE_PRICE = 0.1;
/** Overtime (fourth pass): past the fifth upgrade of an age, each further level costs this many times the one
 *  before it relative to the normal price curve (x2, x4, x8 ...); resets with each age step. TUNE. */
export const OVERTIME_MUL = 2;
/** A Splitter's riders share this much of its own health (fourth pass; each used to have a full mite's). TUNE. */
export const SPLIT_SHARE = 0.5;
/** Seconds a moved tower does not fire. */
export const MOVE_PAUSE = 2;
// ---- machines (mastery rework, stage 1; concept/docs/MASTERY.md 7.2 and 7.6). TUNE. ----
/** Placing a machine costs the price of level 1 times this for every machine already on the board. */
export const MACHINE_PRICE_GROWTH = 1.5;
/** Safety ceiling: machines (legacy towers not counted) one board holds. */
export const MAX_MACHINES = 32;
/** Seconds a machine's weapons stand still per refunded node, and at most. */
export const REFUND_PAUSE = 2;
export const REFUND_PAUSE_MAX = 10;
/** A node bought within the last this many seconds is refunded without the pause ("undo"). */
export const UNDO_WINDOW = 5;
export const COPY_COST_GROWTH = 1.2; // each extra tower of the same type costs 20% more
/** @deprecated Mk tiers are gone (BUILD.md ruling 4: a tower's rank is its age). Kept only until the UI stops importing it. */
export const TIER_NAMES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
export const WAVE_GAP = 4; // seconds between the last spawn of a wave and the next wave
export const CALL_BONUS = 0.35;  // early call pays this share of the next wave's kill gold (full countdown skipped)
export const CLEAR_BONUS = 0.12; // share of a wave's kill gold paid when all of it is dead or leaked
export const MAX_SPAWNING = 2;   // waves still spawning at once before calling early is refused
export const MAX_LIVE = 300;     // calling early is refused while this many enemies are alive
export const SPLASH_SOFTCAP = 8;  // area hits do full damage to this many enemies, then sqrt falloff (see game.ts)
export const HARD_CAP = 450;      // spawning and the wave timer hold while this many enemies are alive (performance)
export const MAX_SLOW = 0.85;     // no stack of slows takes more than 85% of an enemy's speed
export const FREEZE_TIME = 1.5;     // Deep Freeze holds an enemy still this long...
export const FREEZE_IMMUNE = 1.5;   // ...then it cannot be frozen again for this long after thawing
/** Shell flight time in seconds (core lob; Bombard and Plague modules mirror it). */
export const SHELL_FLIGHT = 0.45;
export const MAX_ZONES = 32;      // live Plague pools; a glob landing on an existing pool refreshes it instead

export const TOWER_ORDER: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'];

// ---- Towers ----
// A track either multiplies its stat by (1 + step) per level ('mul', compounding) or adds `step`
// per level ('add'). The tip shown in the UI is generated from the same numbers, so it stays true.
export type TrackMode = 'mul' | 'add';
type TrackSpec = [name: string, mode: TrackMode, step: number, tip: string, max: number, cost: number, growth: number];

interface TowerSpec {
  name: string; role: string; color: string; cost: number; blurb: string;
  base: Partial<TowerBase>;
  tracks: [TrackSpec, TrackSpec, TrackSpec];
}

const SPEC: Record<TowerId, TowerSpec> = {
  shooter: {
    name: 'Shooter', role: 'Rapid fire', color: '#29E0FF', cost: 50,
    blurb: 'Fast gun. Shreds single targets and crits often.',
    // round 3 of the mastery numbers: 28 x 4 a second became 32 x 8. One enemy per shot stops little of a crowd,
    // so the bare gun stood at a third of the Lance; hits a second count for it more than damage a hit does.
    base: { dmg: 32, rate: 8, range: 2.4 },
    tracks: [
      ['Damage', 'mul', 0.22, '+{}% damage', 999, 30, 1.3],
      ['Speed', 'mul', 0.09, '+{}% fire rate', 12, 40, 1.36],
      ['Crit', 'add', 0.04, '+{}% crit chance', 15, 50, 1.4],
    ],
  },
  bombard: {
    name: 'Bombard', role: 'Splash', color: '#5B8CFF', cost: 110,
    blurb: 'Lobs shells that blast everything in an area.',
    // dmg 24 -> 27 (round 3: the lowest bare weapon on the small first waves of a 30-wave age)
    base: { dmg: 27, rate: 0.8, range: 3.0, radius: 0.95 },
    tracks: [
      ['Damage', 'mul', 0.22, '+{}% damage', 999, 60, 1.3],
      ['Speed', 'mul', 0.09, '+{}% fire rate', 12, 70, 1.36],
      ['Blast', 'mul', 0.07, '+{}% blast radius', 10, 80, 1.42],
    ],
  },
  snare: {
    name: 'Snare', role: 'Slow', color: '#A8E6FF', cost: 90,
    blurb: 'Pulses frost that slows and chips every enemy nearby.',
    // dmg 5 -> 9 (round 3: as a second mastery the Cryo added half of what any weapon adds; `slow` is the old
    // tower's, a module's slow comes from MASTERY_RULES.grades)
    base: { dmg: 9, rate: 0.85, range: 1.8, slow: 0.35, dur: 1.6 },
    tracks: [
      ['Damage', 'mul', 0.22, '+{}% damage', 999, 45, 1.3],
      ['Speed', 'mul', 0.09, '+{}% pulse rate', 12, 55, 1.36],
      ['Chill', 'add', 0.04, '+{}% slow', 10, 70, 1.42],
    ],
  },
  storm: {
    name: 'Storm', role: 'Chain', color: '#B38CFF', cost: 160,
    blurb: 'Lightning jumps from enemy to enemy.',
    // rate 1.2 -> 1.7 (round 3: the bare Arc stood at a third to a half of the Lance and the Mortar)
    base: { dmg: 120, rate: 1.7, range: 2.3, chain: 1 },
    tracks: [
      ['Damage', 'mul', 0.22, '+{}% damage', 999, 85, 1.3],
      ['Speed', 'mul', 0.09, '+{}% fire rate', 12, 95, 1.36],
      ['Chain', 'add', 1, '+{} jump', 12, 110, 1.4],
    ],
  },
  marksman: {
    name: 'Marksman', role: 'Pierce', color: '#3DFFC8', cost: 220,
    blurb: 'Long-range beam that punches through the whole lane.',
    base: { dmg: 70, rate: 0.4, range: 5.0, width: 0.4 },
    tracks: [
      ['Damage', 'mul', 0.22, '+{}% damage', 999, 40, 1.3],
      ['Speed', 'mul', 0.09, '+{}% fire rate', 12, 50, 1.36],
      ['Bore', 'mul', 0.1, '+{}% beam width', 8, 55, 1.42],
    ],
  },
  plague: {
    name: 'Plague', role: 'Poison', color: '#9BFF3D', cost: 130,
    blurb: 'Leaves toxic pools that melt whatever walks through.',
    // dmg: poison per second of a grade-I module, 80 -> 4. 80 was set for a tower that began in the third age; a
    // module starts at grade I in the first (MASTERY_NUMBERS.md round 3: its bare spine was 18 to 30 times the others').
    base: { dmg: 4, rate: 0.7, range: 2.6, radius: 0.8, dur: 2.5 },
    tracks: [
      ['Toxin', 'mul', 0.25, '+{}% poison', 999, 70, 1.3],
      ['Speed', 'mul', 0.09, '+{}% fire rate', 12, 80, 1.36],
      ['Pool', 'mul', 0.08, '+{}% pool size', 10, 90, 1.42],
    ],
  },
  rally: {
    name: 'Rally', role: 'Boost', color: '#E8F0FF', cost: 250,
    blurb: 'Makes every tower in range hit harder and faster.',
    base: { range: 1.8, buffDmg: 0.5, buffRate: 0.1 },
    tracks: [
      ['Power', 'add', 0.02, '+{}% damage boost', 999, 120, 1.34],
      ['Tempo', 'add', 0.03, '+{}% speed boost', 12, 140, 1.4],
      ['Reach', 'mul', 0.08, '+{}% range', 8, 150, 1.42],
    ],
  },
  treasury: {
    name: 'Treasury', role: 'Gold', color: '#FFD23F', cost: 180,
    blurb: 'Prints gold on a timer. Pays for everything else.',
    base: { income: 12.5, rate: 0.2, range: 0 },
    tracks: [
      ['Yield', 'mul', 0.2, '+{}% gold', 999, 110, 1.34],
      ['Speed', 'mul', 0.08, '+{}% faster', 10, 130, 1.4],
      ['Bounty', 'add', 0.02, '+{}% kill gold', 15, 150, 1.42],
    ],
  },
};

// ---- Mastery modules: what a core grade is (stage 1 of the mastery rework) ----
// A module (a mastery installed on a machine) is the family's tower without tracks. Its power comes from
//  - its core grade g (0..5): the family's base stats x the old age step ^ (g x MASTERY_RULES.gradeStepExp)
//    (damage: ageDmgStep(family); Salvage income: AGE_STEP.treasuryIncome; Command boost: AGE_STEP.rallyBoost),
//    read from the rules at stats time (game.ts computeStats), and
//  - its machine's level: x (1 + MASTERY_RULES.perLevel.damagePct / 100) ^ level on weapon damage and Salvage
//    payouts (never on a Command's boost or a Cryo's slow).
// Grade 0 of EVERY family is the family's base stats with no age step and no track level: the power band of
// the old absolute age 0. For the old late families (Lance, Command, Chem, Arc) that is a tower the old game
// never had: there they were built with the steps and SKIPPED_LEVELS of the ages they skipped; a module gets
// neither, because in the new game every lane starts at grade 0 in the first age.
// What the three tracks used to give besides damage is folded into the grades as the table below, and the two
// systems and the Cryo have their own grade-I numbers. Source: concept/docs/MASTERY.md 4.4 and 3.6 (the design
// owns these numbers; they are here only because MASTERY_RULES has them as card text, not as numbers). TUNE.
// Every list is indexed by grade 0..5 and holds the value AT that grade (multipliers and additions cumulative).
// The shape (MasteryGrades) lives in src/mastery/contract.ts since the design ships its own table as
// MASTERY_RULES.grades: MASTERY_GRADES below reads that table whenever it is there (per lane, at the moment it
// is read, so a tool that changes the rules between runs is seen at once) and falls back to this one.
const cumMul = (steps: readonly number[]): number[] => { let v = 1; return steps.map((x) => (v *= x)); };
const cumAdd = (steps: readonly number[]): number[] => { let v = 0; return steps.map((x) => (v += x)); };
const OWN_GRADES: Record<TowerId, MasteryGrades> = {
  // Gun: II, IV, VI fire 15% faster; III, V, VI crit 10% more often
  shooter: { rate: cumMul([1, 1.15, 1, 1.15, 1, 1.15]), crit: cumAdd([0, 0, 0.1, 0, 0.1, 0.1]) },
  // Mortar: II, V blast 10% wider, VI 15%; III, IV fire 15% faster
  bombard: { radius: cumMul([1, 1.1, 1, 1, 1.1, 1.15]), rate: cumMul([1, 1, 1.15, 1.15, 1, 1]) },
  // Cryo: slows by 30%, +6 points a grade (60% at VI)
  snare: { slow: [0.30, 0.36, 0.42, 0.48, 0.54, 0.60] },
  // Arc: one more jump a grade, two at VI (7 in all)
  storm: { chain: cumAdd([0, 1, 1, 1, 1, 2]) },
  // Lance: II, V shot 10% wider; III, IV, VI fire 15% faster
  marksman: { width: cumMul([1, 1.1, 1, 1, 1.1, 1]), rate: cumMul([1, 1, 1.15, 1.15, 1, 1.15]) },
  // Chem: II, IV pools 10% wider, VI 15%; III, V throw 15% faster
  plague: { radius: cumMul([1, 1.1, 1, 1.1, 1, 1.15]), rate: cumMul([1, 1, 1.15, 1, 1.15, 1]) },
  // Command: 10% damage a grade, 4% fire rate a grade from II; reach 1.8, then 2 / 2.2 / 2.4 at III / V / VI
  rally: { buffDmg: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6], buffRate: [0, 0.04, 0.08, 0.12, 0.16, 0.2], range: [1.8, 1.8, 2, 2, 2.2, 2.4] },
  // Salvage: 4 gold every 5 s; kills pay 5% more at III and 10% at V; payouts 10% sooner at IV and 20% at VI
  treasury: { income: 4, period: [1, 1, 1, 0.9, 0.9, 0.8], bounty: [0, 0, 0.05, 0.05, 0.1, 0.1] },
};
/** What a lane's core grades give besides the power step, read at stats time: the design's table
 *  (MASTERY_RULES.grades) for every lane it lists, else the simulation's own. A live view, not a copy. */
export const MASTERY_GRADES = {} as Record<TowerId, MasteryGrades>;
for (const id of TOWER_ORDER) {
  Object.defineProperty(MASTERY_GRADES, id, { enumerable: true, get: (): MasteryGrades => MASTERY_RULES.grades?.[id] ?? OWN_GRADES[id] });
}

function fullBase(b: Partial<TowerBase>): TowerBase {
  return {
    dmg: 0, rate: 0, range: 0, radius: 0, slow: 0, dur: 0, chain: 0, width: 0,
    buffDmg: 0, buffRate: 0, income: 0, ...b,
  };
}

function trackTip(mode: TrackMode, step: number, tpl: string): string {
  const v = mode === 'add' && step >= 1 ? String(step) : String(Math.round(step * 1000) / 10);
  return tpl.replace('{}', v);
}

/** How each track level changes its stat: mode and step, indexed [tower][track]. */
export const TRACK_STEP = {} as Record<TowerId, [{ mode: TrackMode; step: number }, { mode: TrackMode; step: number }, { mode: TrackMode; step: number }]>;

export const TOWERS = {} as Record<TowerId, TowerDef>;
for (const id of TOWER_ORDER) {
  const s = SPEC[id];
  const tracks = s.tracks.map(([name, mode, step, tpl, max, cost, growth]): TrackDef => ({
    name, tip: trackTip(mode, step, tpl), max, cost, growth,
  })) as [TrackDef, TrackDef, TrackDef];
  TOWERS[id] = { id, name: s.name, role: s.role, color: s.color, cost: s.cost, blurb: s.blurb, base: fullBase(s.base), tracks };
  TRACK_STEP[id] = s.tracks.map(([, mode, step]) => ({ mode, step })) as (typeof TRACK_STEP)[TowerId];
}

// ---- Enemies ----
// Enemies are warm-coloured; towers are cool. hp/gold are wave-1 values and scale with the wave.
type EnemySpec = Pick<EnemyDef, 'name' | 'hp' | 'speed' | 'r' | 'gold' | 'xp' | 'color' | 'w'> & Partial<EnemyDef>;
// Swarm density: every regular enemy comes DENSITY times as often with 1/DENSITY of the hp, armour,
// gold, xp and wave-budget weight written below. Bosses are not affected.
export const DENSITY = 5;
// Regular enemies move at this share of the speeds written below: a slower, denser stream.
export const SWARM_SPEED = 0.8;
function enemy(id: EnemyId, s: EnemySpec): EnemyDef {
  const d = { id, armor: 0, shield: 0, split: 0, heal: 0, lives: 1, boss: false, ...s };
  if (!d.boss) { d.hp /= DENSITY; d.armor /= DENSITY; d.gold /= DENSITY; d.xp /= DENSITY; d.w /= DENSITY; d.speed *= SWARM_SPEED; }
  return d;
}
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  mite:      enemy('mite',      { name: 'Mite',      hp: 10,  speed: 1.0,  r: 0.13,  gold: 1,   xp: 1,   color: '#FF7A1A', w: 1 }),
  runner:    enemy('runner',    { name: 'Runner',    hp: 6,   speed: 3.0,  r: 0.12,  gold: 1,   xp: 1,   color: '#FFC233', w: 1.4 }),
  swarmling: enemy('swarmling', { name: 'Swarmling', hp: 3.2, speed: 1.25, r: 0.085, gold: 0.4, xp: 0.4, color: '#FF9A5C', w: 0.36 }),
  brute:     enemy('brute',     { name: 'Brute',     hp: 60,  speed: 0.6,  r: 0.24,  gold: 6,   xp: 5,   color: '#FF4D4D', w: 4.5, armor: 3, lives: 3 }),
  shield:    enemy('shield',    { name: 'Warden',    hp: 22,  speed: 0.9,  r: 0.18,  gold: 3.5, xp: 3,   color: '#FF8A3D', w: 3.2, shield: 0.5, lives: 2 }),
  splitter:  enemy('splitter',  { name: 'Splitter',  hp: 38,  speed: 0.8,  r: 0.22,  gold: 3,   xp: 3,   color: '#FF5E9E', w: 5.5, split: 4, lives: 2 }),
  healer:    enemy('healer',    { name: 'Mender',    hp: 30,  speed: 0.85, r: 0.17,  gold: 5,   xp: 4,   color: '#FFE08A', w: 3.5, heal: 0.015, lives: 2 }),
  boss:      enemy('boss',      { name: 'Titan',     hp: 3000, speed: 0.42, r: 0.42,  gold: 120, xp: 50,  color: '#FF2E63', w: 0, armor: 0.6, lives: 15, boss: true }),
};
export const UNLOCK_AT: Partial<Record<EnemyId, number>> = { mite: 1, runner: 3, swarmling: 5, brute: 7, shield: 11, splitter: 14, healer: 17 };

// Gentle for the first waves, then steeper: the late game is where runs end.
// Toughness step: x TOUGH_STEP per toughness era of the wave (every 30 waves: toughEra in data/ages.ts; it was
// the world age of the wave until the world clock became data, stage 0c), so it is exact in the preview.
export function hpScale(w: number): number {
  return Math.pow(1.095, w - 1) * (1 + 0.04 * (w - 1)) * Math.pow(HP_LATE, Math.max(0, w - HP_KNEE)) * Math.pow(TOUGH_STEP, toughEra(w))
    * Math.pow(AGE_GROWTH, w - 1) * earlyHp(w);
}
/** Early waves are a fight (third pass, the first real player: "regular enemies way too weak, bosses too
 *  strong"): regular health x EARLY_HP.mul and bosses x EARLY_HP.boss from wave 1 to wave EARLY_HP.peak, then
 *  falling linearly to x1 at wave EARLY_HP.until, so the late game is unchanged. Kill gold x EARLY_HP.gold on the
 *  same curve, so a player who spends everything keeps up while one who stands still falls behind. hpScale carries the regular factor;
 *  bossHpMul() turns it into the boss factor. TUNE. */
export const EARLY_HP = { boss: 1.6, gold: 1.8, peak: 45, until: 90 };
/** Regular health factor per band of ten waves (at the band's middle wave: 5, 15, 25, ...; linear between them,
 *  x1 from wave 100 on), fitted to the mixed bot so that the gate loses a little more strength in every band
 *  (third pass, "no cliffs"). TUNE. */
export const HP_BANDS: readonly number[] = [5.3, 6.4, 6.6, 8.8, 9.4, 8, 4.7, 2.2, 1.3, 1];
/** The factor m at wave w for bosses and gold: m from wave 1 to the peak, then falling linearly to x1 at `until`. */
function fade(m: number, w: number): number {
  const { peak, until } = EARLY_HP;
  if (w >= until) return 1;
  if (w <= peak) return m;
  return 1 + (m - 1) * (until - w) / (until - peak);
}
export function earlyHp(w: number): number {
  const x = (Math.max(1, w) - 5) / 10;
  if (x <= 0) return HP_BANDS[0];
  const i = Math.floor(x);
  if (i >= HP_BANDS.length - 1) return 1;
  return HP_BANDS[i] + (HP_BANDS[i + 1] - HP_BANDS[i]) * (x - i);
}
export function bossHpMul(w: number): number { return fade(EARLY_HP.boss, w) / earlyHp(w); }
/** Armour (fourth pass): a flat cut per hit that tells the armoured kinds apart. It used to grow with enemy health
 *  (about x80 per world age) while tower hits grow about x12 per age, so from the Bronze Age on every hit of every
 *  family fell to the armour floor against Brutes and bosses. It now follows enemy health up to ARMOR_KNEE and then
 *  grows ARMOR_GROWTH per toughness era (30 waves), about as fast as a standard tower's hit of the wave's age. TUNE. */
export const ARMOR_KNEE = 15;
export const ARMOR_GROWTH = 12;
export function armorScale(w: number): number {
  const k = Math.min(Math.max(1, w), ARMOR_KNEE);
  return hpScale(k) / earlyHp(k) * Math.pow(ARMOR_GROWTH, Math.max(0, w - ARMOR_KNEE) / TOUGH_ERA_WAVES);
}
export const HP_KNEE = 10;
export const HP_LATE = 1.04;
/** Third pass: part of the old step between world ages moved into the waves of an age, so the world age is felt
 *  as a step but not as a cliff: AGE_GROWTH^30 x TOUGH_STEP equals the old step of 2.4 per age. */
export const AGE_GROWTH = Math.pow(2.4 / TOUGH_STEP, 1 / TOUGH_ERA_WAVES);
export function goldScale(w: number): number { return 1.55 * Math.pow(1.045, w - 1) * fade(EARLY_HP.gold, w); }
export function xpScale(w: number): number { return 1 + 0.01 * (w - 1); }
export function speedScale(w: number): number { return 1 + Math.min(0.4, 0.004 * (w - 1)); }
export function xpNeed(level: number): number { return Math.round(2 + 5 * level + 0.6 * level * level); }

export function mulberry32(a: number): () => number {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MAX_PER_WAVE = 650;
/** Spread inside a wave (third pass, "no cliffs"): each regular enemy's health x (1 - hp/2 .. 1 + hp/2), one in
 *  1/elite chance of an elite with x eliteHp health, speed x (1 - speed/2 .. 1 + speed/2). A board that falls
 *  behind first lets the tail of a wave through, not all of it at once. TUNE. */
export const ENEMY_SPREAD = { hp: 0.6, elite: 0.08, eliteHp: 3, speed: 0.4 };
/** Regular enemies arrive in packs of this many (by kind), not as an even stream. TUNE. */
export const PACK: Partial<Record<EnemyId, number>> = { mite: 6, runner: 6, swarmling: 10, brute: 3, shield: 3, splitter: 3, healer: 3 };
/** Seconds over which a wave's enemies spawn: base + perWave x w, at most max. Shorter = denser crowds that fill
 *  the lane instead of a stream the front towers delete one by one (third pass). TUNE. */
export const WAVE_DUR = { base: 10, perWave: 0.12, max: 18 };

// =====================================================================================================
// MACHINE MODE (the game on the mastery clock): its own start, first waves, enemy health and kill gold.
// Owner: machine balance. scripts/mbots.ts measures them with bots; concept/docs/MACHINE_BALANCE.md says what
// every number is aimed at. The tower game reads none of this: every use is behind machineClock(clock). TUNE.
// =====================================================================================================
/** A curve as knots [wave, value], in rising wave order. */
export type Knots = readonly (readonly [number, number])[];
/** The curve at wave w: straight between knots (`geo`: straight in the logarithm, so a constant growth per wave);
 *  the first value before the first knot; past the last knot the last segment goes on (`geo`) or its value holds. */
export function knotAt(k: Knots, w: number, geo: boolean): number {
  const n = k.length;
  if (w <= k[0][0] || n === 1) return k[0][1];
  let i = 1;
  while (i < n - 1 && w > k[i][0]) i++;
  const a = k[i - 1], b = k[i];
  if (w >= b[0] && !geo) return b[1];
  const f = (w - a[0]) / (b[0] - a[0]);
  return geo ? a[1] * Math.pow(b[1] / a[1], f) : a[1] + (b[1] - a[1]) * f;
}
export const MACHINE = {
  /** Gold at the start of a run (the tower game: START_GOLD). */
  startGold: 1000,
  /** Wave size: the wave's budget x this (linear between knots, x1 from the last on). The first waves are small. */
  size: [[1, 0.19], [5, 0.18], [10, 0.4], [20, 1]] as Knots,
  /** Most enemies in one wave (linear between knots; the tower game: MAX_PER_WAVE). Past it a wave's enemies are
   *  tougher instead of more, as in the tower game: the first hordes are packs, not floods. */
  maxCount: [[1, 40], [10, 110], [15, 180], [20, 260], [30, 400], [45, 550], [60, 650]] as Knots,
  /** Regular health: x a kind's base health (geometric between knots; the tower game: hpScale). */
  hp: [[1, 14], [5, 20], [10, 32], [15, 45], [20, 120], [25, 300], [30, 900], [35, 1800], [40, 3500], [45, 6000], [50, 10000], [55, 16000], [60, 26000], [150, 5000000]] as Knots,
  /** Champion and age-boss health: x the Titan's base health (the tower game: hpScale x bossHpMul). */
  boss: [[10, 1.2], [20, 10], [30, 150], [40, 300], [50, 1500], [60, 6000], [70, 15000], [80, 10000], [90, 15000], [100, 30000], [110, 60000], [120, 60000], [150, 200000]] as Knots,
  /** Kill gold of the regular kinds: x a kind's base gold (geometric; the tower game: goldScale). */
  gold: [[1, 70], [4, 50], [8, 20], [12, 9.5], [20, 13.4], [30, 37], [45, 104], [60, 328], [75, 710], [95, 2113], [120, 6574], [150, 27200]] as Knots,
  /** Kill gold of champions and age bosses: x the Titan's base gold. */
  bossGold: [[10, 6.2], [20, 8], [30, 22], [45, 62], [60, 197], [75, 426], [95, 1268], [120, 3944], [150, 16320]] as Knots,
  /** Experience per kill: x a kind's base experience (linear between knots). The player's levels are the item
   *  picks: the first comes in wave 3, then one about every three waves, so that a pick is an event and the
   *  stash does not outgrow the slots (the tower game's pace gave two picks in three waves). */
  xp: [[1, 1], [3, 1], [6, 0.5], [10, 0.25], [15, 0.17]] as Knots,
  /** Spread inside a wave (the tower game: ENEMY_SPREAD). */
  spread: { hp: 0.6, elite: 0.08, eliteHp: 3, speed: 0.4 },
  /** The road: the next wave is not sent by the timer while more enemies are alive than `share` of that wave
   *  (at least `min`). A board that clears the road gets its waves on the timer as before, a board that falls
   *  behind is not buried under two or three waves at once; "send now" still sends at once. */
  road: { share: 0.25, min: 20 },
};
/** True for the clock the machine game runs on: MACHINE's numbers apply. */
export function machineClock(clock: WorldClock): boolean {
  return clock.firstAge === CLOCK_MASTERY.firstAge && clock.ageWaves === CLOCK_MASTERY.ageWaves;
}
export function machineSize(w: number): number { return knotAt(MACHINE.size, w, false); }
/** Health factor of wave w in machine mode: regular kinds, or (boss) champions and age bosses. */
export function machineHp(w: number, boss = false): number { return knotAt(boss ? MACHINE.boss : MACHINE.hp, w, true); }
/** Kill-gold factor of wave w in machine mode. */
export function machineGold(w: number, boss = false): number { return knotAt(boss ? MACHINE.bossGold : MACHINE.gold, w, true); }
/** Experience factor of wave w in machine mode (on top of xpScale). */
export function machineXp(w: number): number { return knotAt(MACHINE.xp, w, false); }
/** Enemies alive above which the timer does not send a wave of `count` enemies in machine mode (MACHINE.road). */
export function machineRoad(count: number): number { return Math.max(MACHINE.road.min, MACHINE.road.share * count); }
/** Armour factor of wave w in machine mode: the tower game's up to ARMOR_KNEE, then x ARMOR_GROWTH per world age
 *  of the machine game (60 waves, not 30): a machine's hit grows about that fast (x3.5 per 30 waves, measured). */
export function machineArmor(w: number): number {
  const k = Math.min(Math.max(1, w), ARMOR_KNEE);
  return hpScale(k) / earlyHp(k) * Math.pow(ARMOR_GROWTH, Math.max(0, w - ARMOR_KNEE) / CLOCK_MASTERY.ageWaves);
}

// Deterministic wave recipe so the "next wave" preview always matches what arrives.
export function makeWave(w: number): WaveDef { return makeWaveFor(w, WORLD_CLOCK); }

/** The wave recipe on a given world clock: the clock decides which waves carry an age boss (the last wave
 *  of each of its ages, then every ageWaves). On the machine game's clock (machineClock) the wave also has
 *  machine mode's own size and kill gold (MACHINE); its theme, kinds, timing and champions are the same. */
export function makeWaveFor(w: number, clock: WorldClock): WaveDef {
  const rnd = mulberry32(w * 7919 + 13);
  const open = (Object.keys(UNLOCK_AT) as EnemyId[]).filter((k) => (UNLOCK_AT[k] ?? Infinity) <= w);
  const boss = w % 10 === 0;
  const machine = machineClock(clock); // MACHINE MODE: smaller first waves, its own kill gold
  let budget = 8 + 4.6 * w + 0.03 * w * w;
  if (machine) budget *= machineSize(w);
  const parts: Partial<Record<EnemyId, number>> = {}; // type -> share of budget
  let theme: WaveDef['theme'] = 'mixed';
  if (boss) {
    theme = 'boss';
    const pick = open[Math.floor(rnd() * open.length)];
    parts.mite = 0.3; parts[pick] = (parts[pick] || 0) + 0.3;
    budget *= 0.6;
  } else if (w <= 2) {
    parts.mite = 1;
  } else if (w % 5 === 0 && w >= 15) {
    theme = 'horde'; parts.swarmling = 0.85; parts.mite = 0.15;
  } else {
    const roll = rnd();
    if (roll < 0.2 && w >= 18) { theme = 'rush'; parts.runner = 0.7; parts.mite = 0.3; }
    else if (roll < 0.4 && open.includes('brute')) {
      theme = 'heavy'; parts.brute = 0.45; parts.mite = 0.3;
      if (open.includes('shield')) parts.shield = 0.25; else parts.mite += 0.25;
    } else {
      const extra = open.filter((k) => k !== 'mite');
      parts.mite = 0.5;
      if (extra.length) {
        const a = extra[Math.floor(rnd() * extra.length)];
        const b = extra[Math.floor(rnd() * extra.length)];
        parts[a] = (parts[a] || 0) + 0.3;
        parts[b] = (parts[b] || 0) + 0.2;
      } else parts.mite = 1;
    }
  }
  let groups: { type: EnemyId; count: number }[] = [];
  let total = 0;
  for (const type of Object.keys(parts) as EnemyId[]) {
    const count = Math.max(1, Math.round((budget * (parts[type] ?? 0)) / ENEMIES[type].w));
    groups.push({ type, count });
    total += count;
  }
  // Past the on-screen cap, extra difficulty turns into tougher enemies instead of more of them.
  let hpMul = 1;
  const cap = machine ? Math.round(knotAt(MACHINE.maxCount, w, false)) : MAX_PER_WAVE; // MACHINE MODE: its own cap
  if (total > cap) {
    const k = cap / total;
    hpMul = 1 / k;
    groups = groups.map((g) => ({ type: g.type, count: Math.max(1, Math.round(g.count * k)) }));
  }
  const dur = Math.min(WAVE_DUR.max, WAVE_DUR.base + w * WAVE_DUR.perWave);
  const spawns: WaveSpawn[] = [];
  for (const g of groups) {
    const burst = Math.min(g.count, PACK[g.type] ?? 1);
    const steps = Math.ceil(g.count / burst);
    const phase = rnd() * (dur / steps);
    let left = g.count;
    for (let i = 0; i < steps; i++) {
      const t = phase + (i * dur) / steps;
      for (let j = 0; j < burst && left > 0; j++, left--) spawns.push({ t: t + j * 0.04, type: g.type });
    }
  }
  const ageBoss = clockHasAgeBoss(clock, w);
  if (boss) {
    // champions every 10 waves; on the last wave of an age the age boss walks in behind them
    const n = 1 + Math.floor(w / 40);
    for (let i = 0; i < n; i++) spawns.push({ t: dur * 0.35 + i * 2.5, type: 'boss' });
    if (ageBoss) spawns.push({ t: dur * 0.35 + n * 2.5 + 1.5, type: 'boss', ageBoss: true });
    groups.unshift({ type: 'boss', count: n + (ageBoss ? 1 : 0) });
  }
  spawns.sort((a, b) => a.t - b.t);
  let gold = 0;
  // Kill gold of the whole wave, including the mites that splitters release.
  for (const s of spawns) gold += (ENEMIES[s.type].gold + ENEMIES[s.type].split * ENEMIES.mite.gold) * (s.ageBoss ? AGE_BOSS.gold : 1);
  if (machine) { // MACHINE MODE: regular kinds and bosses have their own gold curves
    gold = 0;
    for (const s of spawns) gold += (ENEMIES[s.type].gold + ENEMIES[s.type].split * ENEMIES.mite.gold) * (s.ageBoss ? AGE_BOSS.gold : 1) * machineGold(w, ENEMIES[s.type].boss);
    gold *= hpMul; // a capped wave's enemies are tougher and pay as much more: the wave's gold does not fall with the cap
  } else gold *= goldScale(w);
  return { w, theme, boss, groups, spawns, dur, hpMul, gold, ageBoss };
}

// ---- Perks: picked one of three at each level-up; all stack without limit unless max is set. ----
export function baseMods(): Mods {
  const t = {} as Record<TowerId, TowerMods>;
  for (const k of TOWER_ORDER) {
    t[k] = { dmg: 1, multi: 0, radius: 1, chain: 0, width: 1, slow: 0, freeze: 0, spread: 0, power: 1, income: 1 };
  }
  return {
    dmg: 1, rate: 1, range: 1, gold: 1, xp: 1, crit: 0, critMul: 2.5, cost: 1,
    execute: 0, boom: 0, echo: 0, interest: 0, t, dividend: 0,
  };
}
/** Makes dst a copy of src (every field, the per-family sets included) and returns it. Allocates nothing. */
export function copyMods(dst: Mods, src: Mods): Mods {
  dst.dmg = src.dmg; dst.rate = src.rate; dst.range = src.range; dst.gold = src.gold; dst.xp = src.xp;
  dst.crit = src.crit; dst.critMul = src.critMul; dst.cost = src.cost;
  dst.execute = src.execute; dst.boom = src.boom; dst.echo = src.echo; dst.interest = src.interest;
  dst.dividend = src.dividend ?? 0;
  for (const k of TOWER_ORDER) {
    const a = dst.t[k], b = src.t[k];
    a.dmg = b.dmg; a.multi = b.multi; a.radius = b.radius; a.chain = b.chain; a.width = b.width;
    a.slow = b.slow; a.freeze = b.freeze; a.spread = b.spread; a.power = b.power; a.income = b.income;
  }
  return dst;
}

// ---- Items (vision pillar 9): what the perk picks became. The catalogue is the design's
// (src/mastery/data/items.ts); here is only HOW each effect changes a machine's own modifier set. ----
// An item names the old perk whose KIND of effect it carries (ItemDef.perk) and brings its own numbers
// (ItemDef.numbers: an item works for one machine, so they are larger than the old perk's). The simulation
// builds every machine's own Mods from the board's set (permanent upgrades, and the old game's perks) and
// applies its fitted items on top, n = how many copies the machine carries. Everything adds or multiplies,
// so an item composes with whatever the set already holds. A missing number leaves the set unchanged.
/** v[key] if it is a number, else the neutral value d. */
const nv = (v: Readonly<Record<string, number>>, key: string, d: number): number => {
  const x = v[key];
  return typeof x === 'number' && isFinite(x) ? x : d;
};
export type ItemEffect = (m: Mods, v: Readonly<Record<string, number>>, n: number) => void;
/** Effects by the old perk an item carries. Keys of `v` are the item's `numbers` (data/items.ts). */
export const ITEM_EFFECTS: Readonly<Record<string, ItemEffect>> = {
  dmg: (m, v, n) => { m.dmg *= Math.pow(nv(v, 'damage_mul', 1), n); },
  rate: (m, v, n) => { m.rate *= Math.pow(nv(v, 'rate_mul', 1), n); },
  range: (m, v, n) => { m.range *= Math.pow(nv(v, 'range_mul', 1), n); },
  gold: (m, v, n) => { m.gold *= Math.pow(nv(v, 'gold_mul', 1), n); },
  xp: (m, v, n) => { m.xp *= Math.pow(nv(v, 'xp_mul', 1), n); },
  crit: (m, v, n) => { m.crit += nv(v, 'crit_add', 0) * n; },
  critmul: (m, v, n) => { m.critMul += nv(v, 'crit_mul_add', 0) * n; },
  shooter: (m, v, n) => { m.t.shooter.multi += nv(v, 'extra_targets', 0) * n; m.t.shooter.dmg *= Math.pow(nv(v, 'damage_mul', 1), n); },
  bombard: (m, v, n) => { m.t.bombard.dmg *= Math.pow(nv(v, 'damage_mul', 1), n); m.t.bombard.radius *= Math.pow(nv(v, 'radius_mul', 1), Math.min(n, 6)); },
  snare: (m, v, n) => { m.t.snare.dmg *= Math.pow(nv(v, 'damage_mul', 1), n); m.t.snare.freeze = Math.min(0.5, m.t.snare.freeze + nv(v, 'freeze_chance', 0) * n); },
  storm: (m, v, n) => { m.t.storm.chain += nv(v, 'extra_jumps', 0) * n; m.t.storm.dmg *= Math.pow(nv(v, 'damage_mul', 1), n); },
  marksman: (m, v, n) => { m.t.marksman.dmg *= Math.pow(nv(v, 'damage_mul', 1), n); m.t.marksman.width *= Math.pow(nv(v, 'width_mul', 1), Math.min(n, 6)); },
  plague: (m, v, n) => { m.t.plague.dmg *= Math.pow(nv(v, 'poison_mul', 1), n); m.t.plague.spread += nv(v, 'spread', 0) * n; },
  rally: (m, v, n) => { m.t.rally.power *= Math.pow(nv(v, 'boost_mul', 1), n); },
  treasury: (m, v, n) => { m.t.treasury.income *= Math.pow(nv(v, 'payout_mul', 1), n); },
  boom: (m, v, n) => { m.boom += nv(v, 'max_hp_share', 0) * n; },
  execute: (m, v, n) => { m.execute += nv(v, 'health_share', 0) * n; },
  echo: (m, v, n) => { m.echo += nv(v, 'chance', 0) * n; },
  cost: (m, v, n) => { m.cost *= Math.pow(nv(v, 'level_price_mul', 1), n); },
};
/** Effects of items that carry no old perk, by item id. */
export const ITEM_OWN_EFFECTS: Readonly<Record<string, ItemEffect>> = {
  // Dividend Unit: after each cleared wave the machine pays this share of the gold spent on it
  'dividend-unit': (m, v, n) => { m.dividend = (m.dividend ?? 0) + nv(v, 'share_of_spent', 0) * n; },
};
/** How a fitted item changes its machine's modifier set; null for an item that is not fitted ('use') or that
 *  the simulation does not know. */
export function itemEffect(it: ItemDef): ItemEffect | null {
  if (it.kind !== 'fit') return null;
  return (it.perk !== undefined ? ITEM_EFFECTS[it.perk] : ITEM_OWN_EFFECTS[it.id]) ?? null;
}
/** Gate strength a 'use' item adds at once (the old Reinforce perk), 0 for any other item. */
export function itemGate(it: ItemDef): number {
  return it.kind === 'use' && it.perk === 'lives' ? nv(it.numbers, 'gate_strength', REINFORCE_LIVES) : 0;
}
/** Machine levels at which the run gets an epic item pick, the first time ANY machine reaches them (the
 *  design's ruling: what replaces the old tech level; six picks in a run). TUNE. */
export const EPIC_ITEM_LEVELS: readonly number[] = [10, 20, 30, 40, 50, 60];

export const PERKS: PerkDef[] = [
  { id: 'dmg', name: 'Hollow Points', desc: 'All towers +15% damage', rarity: 0, apply: (m, n) => { m.dmg *= Math.pow(1.15, n); } },
  { id: 'rate', name: 'Overclock', desc: 'All towers +10% fire rate', rarity: 0, apply: (m, n) => { m.rate *= Math.pow(1.1, n); } },
  { id: 'range', name: 'Long Sight', desc: 'All towers +6% range', rarity: 0, max: 8, apply: (m, n) => { m.range *= Math.pow(1.06, n); } },
  { id: 'gold', name: 'Bounty', desc: '+15% gold from kills', rarity: 0, apply: (m, n) => { m.gold *= Math.pow(1.15, n); } },
  { id: 'xp', name: 'Scholar', desc: '+15% XP', rarity: 0, max: 10, apply: (m, n) => { m.xp *= Math.pow(1.15, n); } },
  { id: 'crit', name: 'Sharp Eyes', desc: 'All towers +5% crit chance', rarity: 0, max: 12, apply: (m, n) => { m.crit += 0.05 * n; } },
  { id: 'critmul', name: 'Lethality', desc: 'Crits deal +50% more', rarity: 0, apply: (m, n) => { m.critMul += 0.5 * n; } },
  { id: 'shooter', name: 'Twin-Link', desc: 'Shooters hit +1 extra target, +15% damage', rarity: 1, needs: 'shooter', max: 2, apply: (m, n) => { m.t.shooter.multi += n; m.t.shooter.dmg *= Math.pow(1.15, n); } },
  { id: 'bombard', name: 'Blast Powder', desc: 'Bombards +25% damage, +10% blast radius', rarity: 1, needs: 'bombard', apply: (m, n) => { m.t.bombard.dmg *= Math.pow(1.25, n); m.t.bombard.radius *= Math.pow(1.1, Math.min(n, 6)); } },
  { id: 'snare', name: 'Deep Freeze', desc: 'Snares +40% damage, 6% chance to freeze (Frozen)', rarity: 1, needs: 'snare', apply: (m, n) => { m.t.snare.dmg *= Math.pow(1.4, n); m.t.snare.freeze = Math.min(0.5, 0.06 * n); } },
  { id: 'storm', name: 'Arc Storm', desc: 'Storms +2 jumps, +15% damage', rarity: 1, needs: 'storm', apply: (m, n) => { m.t.storm.chain += 2 * n; m.t.storm.dmg *= Math.pow(1.15, n); } },
  { id: 'marksman', name: 'Deadeye', desc: 'Marksmen +35% damage, wider shots', rarity: 1, needs: 'marksman', apply: (m, n) => { m.t.marksman.dmg *= Math.pow(1.35, n); m.t.marksman.width *= Math.pow(1.12, Math.min(n, 6)); } },
  { id: 'plague', name: 'Contagion', desc: 'Plagues +30% poison; poisoned kills spread it', rarity: 1, needs: 'plague', apply: (m, n) => { m.t.plague.dmg *= Math.pow(1.3, n); m.t.plague.spread = n; } },
  { id: 'rally', name: 'Resonance', desc: 'Rally boosts are 25% stronger', rarity: 1, needs: 'rally', apply: (m, n) => { m.t.rally.power *= Math.pow(1.25, n); } },
  { id: 'treasury', name: 'Compound', desc: 'Treasuries print +35% gold', rarity: 1, needs: 'treasury', apply: (m, n) => { m.t.treasury.income *= Math.pow(1.35, n); } },
  { id: 'boom', name: 'Chain Reaction', desc: 'Dying enemies explode for 8% of their health', rarity: 2, max: 3, apply: (m, n) => { m.boom = 0.08 * n; } },
  { id: 'execute', name: 'Culling', desc: 'Enemies below 6% health die instantly', rarity: 2, max: 5, apply: (m, n) => { m.execute = 0.06 * n; } },
  { id: 'echo', name: 'Echo', desc: '12% chance every shot fires twice', rarity: 2, max: 8, apply: (m, n) => { m.echo = 0.12 * n; } },
  { id: 'interest', name: 'Interest', desc: 'Each cleared wave pays 3% of your gold (capped)', rarity: 2, max: 5, apply: (m, n) => { m.interest = 0.03 * n; } },
  { id: 'cost', name: 'Fire Sale', desc: 'Everything costs 7% less', rarity: 2, max: 8, apply: (m, n) => { m.cost *= Math.pow(0.93, n); } },
  { id: 'lives', name: 'Reinforce', desc: `+${REINFORCE_LIVES} gate strength right now`, rarity: 1, instant: 'lives', apply: () => {} },
];
export const RARITY = [
  { name: 'Common', color: '#29E0FF', weight: 10 },
  { name: 'Rare', color: '#B38CFF', weight: 6 },
  { name: 'Epic', color: '#FFD23F', weight: 2.5 },
];

// ---- Permanent upgrades bought with shards between runs. ----
// Each level multiplies (compounds), so permanent upgrades are worth ages, not a few waves (lead's ruling).
/** What one level of each permanent upgrade does (multipliers compound per level). TUNE (pacing). */
export const META_STEP = { dmg: 1.08, gold: 1.06, xp: 1.08, crit: 0.02, heirloom: 0.96 };
const pct = (v: number) => Math.round(Math.abs(v) * 1000) / 10;
export const META: MetaDef[] = [
  { id: 'dmg', name: 'Overdrive', desc: `x${META_STEP.dmg} tower damage per level`, max: 30 },
  { id: 'heirloom', name: 'Heirloom', desc: `Every age step costs ${pct(1 - META_STEP.heirloom)}% less per level`, max: 12 },
  { id: 'gold', name: 'Salvage', desc: `x${META_STEP.gold} gold from kills per level`, max: 20 },
  { id: 'start', name: 'Head Start', desc: '+60 starting gold', max: 20 },
  { id: 'xp', name: 'Fast Learner', desc: `x${META_STEP.xp} XP per level`, max: 15 },
  { id: 'lives', name: 'Hull Plating', desc: `+${LIVES_PER_META} gate strength`, max: 10 },
  { id: 'crit', name: 'Precision', desc: `+${pct(META_STEP.crit)}% crit chance`, max: 10 },
];
/** Age-step price multiplier from Heirloom levels. */
export function heirloomMul(meta: MetaLevels): number { return Math.pow(META_STEP.heirloom, meta.heirloom || 0); }
export function metaCost(n: number): number { return Math.round(8 * Math.pow(1.24, n)); }
export function shardsFor(wave: number): number { return Math.floor(Math.pow(Math.max(0, wave - 1), 1.6) / 10); }
export function applyMeta(m: Mods, meta: MetaLevels): Mods {
  m.dmg *= Math.pow(META_STEP.dmg, meta.dmg || 0);
  m.gold *= Math.pow(META_STEP.gold, meta.gold || 0);
  m.xp *= Math.pow(META_STEP.xp, meta.xp || 0);
  m.crit += META_STEP.crit * (meta.crit || 0);
  return m;
}

function compactSci(n: number): string {
  const [m, e] = n.toExponential(2).split('e');
  return m + 'e' + e.replace('+', '');
}

export function fmt(n: number): string {
  n = Math.floor(n);
  if (!isFinite(n)) return n < 0 ? '-∞' : '∞';
  if (n < 0) return '-' + fmt(-n);
  if (n < 1000) return String(n);
  if (n < 10000) { const h = n % 1000; return ((n - h) / 1000) + ',' + (h < 10 ? '00' : h < 100 ? '0' : '') + h; } // no Intl: hot (damage texts)
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let u = -1;
  let v = n;
  while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
  if (v >= 1000) return compactSci(n); // past the last suffix: "5.77e29"
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + units[u];
}

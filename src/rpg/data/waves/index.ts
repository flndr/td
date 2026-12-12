// The campaign's wave data: threat costs, offspring, modifiers, tiers, formations, the debut schedule, curves,
// limits and bosses. Owner: WAVES. Read by the generator (src/rpg/sim/waves/generate.ts). Design and numbers:
// concept/docs/next/WAVES.md and the build brief concept/docs/next/ENEMIES_BUILD.md (settled numbers win).
// No balance pass: these are the written numbers.
import { ARCHETYPE_IDS as ARCHETYPES_ALL, MODIFIER_IDS as MODIFIERS_ALL, type ArchetypeId, type BossId, type ModifierId, type OffspringId, type TierId } from '../../contract';
import type { FormationId, KeyDefence } from '../../sim/waves/spec';
import { ENEMIES, MODIFIERS as MOD_DATA } from '../enemies';

/** Where a modifier never goes, from ONE source: the modifiers' data (src/rpg/data/enemies/modifiers.ts notEnemies and
 *  notFamilies). The generator obeys it and the fight refuses the same combinations. */
const notOnOf = (m: ModifierId): ArchetypeId[] => {
  const d = MOD_DATA[m];
  return ARCHETYPES_ALL.filter((a) => d.notEnemies?.includes(a) || d.notFamilies?.includes(ENEMIES[a].family));
};

export type Knots = readonly (readonly [number, number])[];

/** CONFIG (src/rpg/balance/config): the plain numbers of this file the balancing framework may change, moved here WITH
 *  THE SAME VALUES. The old exports (SPEED_EXP, VOLATILE_SPARKS, REINFORCED_HP, MODIFIER_DEBUT_SHARE, ELITE_FOLD,
 *  BOSS_GOLD, BOSS_AT) keep their names and values: copies of this object, refreshed by syncWaveNumbers(). */
export const WAVE_NUMBERS = { speedExp: 0.7, volatileSparks: 3, reinforcedHp: 1.6, modifierDebutShare: 0.3, eliteFold: 1.12, bossGold: 0.3, bossAt: 0.35 };
/** Copies WAVE_NUMBERS into the old exports (CONFIG calls it after changing one). */
export function syncWaveNumbers(): void {
  SPEED_EXP = WAVE_NUMBERS.speedExp; VOLATILE_SPARKS = WAVE_NUMBERS.volatileSparks; REINFORCED_HP = WAVE_NUMBERS.reinforcedHp;
  MODIFIER_DEBUT_SHARE = WAVE_NUMBERS.modifierDebutShare; ELITE_FOLD = WAVE_NUMBERS.eliteFold; BOSS_GOLD = WAVE_NUMBERS.bossGold;
  BOSS_AT = WAVE_NUMBERS.bossAt;
}

export interface WaveArchetype {
  readonly name: string;
  readonly plural: string;
  readonly family: 'standard' | 'heavy' | 'energy' | 'spawner' | 'support';
  /** Health and speed as multiples of a Grunt's. */
  readonly hp: number;
  readonly speed: number;
  /** Threat cost, offspring included (COMBAT's computed costs, the brief's settlement). */
  readonly threat: number;
  readonly offspring: { readonly id: OffspringId; readonly max: number; readonly when: 'death' | 'laid'; readonly every?: number; readonly per?: number } | null;
  readonly key: KeyDefence;
  /** The one-line rule a player reads on its debut. */
  readonly rule: string;
}

export const ARCHETYPE_IDS: readonly ArchetypeId[] = ARCHETYPES_ALL;

export const ARCHETYPES: Readonly<Record<ArchetypeId, WaveArchetype>> = {
  grunt:       { name: 'Grunt', plural: 'Grunts', family: 'standard', hp: 1, speed: 1, threat: 1, offspring: null, key: 'HEALTH', rule: 'The yardstick: plain health at a normal pace.' },
  swarm:       { name: 'Swarm', plural: 'Swarm', family: 'standard', hp: 0.1, speed: 1.2, threat: 0.3, offspring: null, key: 'CROWD', rule: 'A tenth of a Grunt each, but they come by the hundred.' },
  runner:      { name: 'Runner', plural: 'Runners', family: 'standard', hp: 0.5, speed: 2.5, threat: 2, offspring: null, key: 'SPEED', rule: "Half a Grunt's health at two and a half times its speed." },
  juggernaut:  { name: 'Juggernaut', plural: 'Juggernauts', family: 'heavy', hp: 8, speed: 0.4, threat: 3.5, offspring: null, key: 'HEALTH', rule: 'Eight Grunts of health and no armour at all; slow.' },
  bulwark:     { name: 'Bulwark', plural: 'Bulwarks', family: 'heavy', hp: 2.5, speed: 0.6, threat: 3.5, offspring: null, key: 'ARMOUR', rule: 'Heavy armour: every hit loses 8 bullets of damage, but keeps a quarter.' },
  sentinel:    { name: 'Sentinel', plural: 'Sentinels', family: 'energy', hp: 1.5, speed: 0.8, threat: 3, offspring: null, key: 'SHIELD', rule: 'A shield as big as its health; back 1 s after the last hit.' },
  revenant:    { name: 'Revenant', plural: 'Revenants', family: 'energy', hp: 2, speed: 0.8, threat: 2.3, offspring: null, key: 'REPAIR', rule: 'Repairs 8% of its health every second, never above full.' },
  phantom:     { name: 'Phantom', plural: 'Phantoms', family: 'energy', hp: 1, speed: 1.3, threat: 2.5, offspring: null, key: 'HIDDEN', rule: 'Visible 3 s, hidden 2 s: nothing aims at it hidden; blasts still hit.' },
  splitter:    { name: 'Splitter', plural: 'Splitters', family: 'spawner', hp: 1.5, speed: 0.8, threat: 2.5, offspring: { id: 'splitling', max: 3, when: 'death' }, key: 'SPAWN', rule: 'Breaks into 3 Splitlings at and behind the place it dies.' },
  carrier:     { name: 'Carrier', plural: 'Carriers', family: 'spawner', hp: 3, speed: 0.7, threat: 5, offspring: { id: 'drone', max: 10, when: 'death' }, key: 'SPAWN', rule: 'Releases 10 slow Drones at and behind the place it dies.' },
  broodmother: { name: 'Broodmother', plural: 'Broodmothers', family: 'spawner', hp: 4, speed: 0.5, threat: 5, offspring: { id: 'hatchling', max: 12, when: 'laid', every: 4, per: 2 }, key: 'SPAWN', rule: 'Lays 2 Hatchlings behind itself every 4 s, 12 at most.' },
  medic:       { name: 'Medic', plural: 'Medics', family: 'support', hp: 0.8, speed: 1, threat: 4, offspring: null, key: 'SUPPORT', rule: 'Repairs the 4 most hurt enemies near it by 10% a second; never itself.' },
  guardian:    { name: 'Guardian', plural: 'Guardians', family: 'support', hp: 2, speed: 0.7, threat: 7.5, offspring: null, key: 'SUPPORT', rule: 'Enemies near it take 30% less damage; it is armoured and shielded.' },
};

/** Offspring (the brief's table): health as a share of a Grunt's, speed 80% of a Grunt's. Never spawn, never modified. */
export const OFFSPRING: Readonly<Record<OffspringId, { readonly name: string; readonly plural: string; readonly hp: number; readonly speed: number }>> = {
  splitling: { name: 'Splitling', plural: 'Splitlings', hp: 0.3, speed: 0.8 },
  drone: { name: 'Drone', plural: 'Drones', hp: 0.1, speed: 0.8 },
  hatchling: { name: 'Hatchling', plural: 'Hatchlings', hp: 0.1, speed: 0.8 },
  spark: { name: 'Spark', plural: 'Sparks', hp: 0.2, speed: 0.8 },
};
/** WAVES' formula, kept for offspring only: threat of one young = health x speed^0.7. */
export let SPEED_EXP = WAVE_NUMBERS.speedExp;

export interface WaveModifier {
  readonly id: ModifierId;
  readonly name: string;
  readonly group: 'durability' | 'mobility' | 'control' | 'spawn';
  readonly effect: string;
  /** Multiplies the body's part of the threat (offspring excluded); `add` adds (Volatile's Sparks). */
  readonly threatMult: number;
  readonly add: number;
  /** Archetypes that never carry it. */
  readonly notOn: readonly ArchetypeId[];
  /** Its debut wave (alone, on Grunts). */
  readonly debut: number;
  readonly key: KeyDefence | null;
}

export const MODIFIER_IDS: readonly ModifierId[] = MODIFIERS_ALL;
export const MODIFIERS: Readonly<Record<ModifierId, WaveModifier>> = {
  reinforced:   { id: 'reinforced', name: 'Reinforced', group: 'durability', effect: 'Health +60%.', threatMult: 1.5, add: 0, notOn: notOnOf('reinforced'), debut: 19, key: 'HEALTH' },
  hardened:     { id: 'hardened', name: 'Hardened', group: 'durability', effect: "Armour one step up: every hit loses 2 bullets' worth more, but keeps a quarter.", threatMult: 1.5, add: 0, notOn: notOnOf('hardened'), debut: 52, key: 'ARMOUR' },
  energized:    { id: 'energized', name: 'Energized', group: 'durability', effect: 'A shield of 50% of its health, back 1 s after the last hit.', threatMult: 1.5, add: 0, notOn: notOnOf('energized'), debut: 54, key: 'SHIELD' },
  regenerative: { id: 'regenerative', name: 'Regenerative', group: 'durability', effect: 'Repairs 1.5% of its health a second, never above full.', threatMult: 1.35, add: 0, notOn: notOnOf('regenerative'), debut: 56, key: 'REPAIR' },
  accelerated:  { id: 'accelerated', name: 'Accelerated', group: 'mobility', effect: 'Speed +30%.', threatMult: 1.2, add: 0, notOn: notOnOf('accelerated'), debut: 58, key: 'SPEED' },
  resistant:    { id: 'resistant', name: 'Resistant', group: 'control', effect: 'Status effects on it last half as long.', threatMult: 1.15, add: 0, notOn: notOnOf('resistant'), debut: 62, key: null },
  unstoppable:  { id: 'unstoppable', name: 'Unstoppable', group: 'control', effect: 'Slows on it are half as strong.', threatMult: 1.15, add: 0, notOn: notOnOf('unstoppable'), debut: 64, key: null },
  volatile:     { id: 'volatile', name: 'Volatile', group: 'spawn', effect: 'On death releases 3 slow Sparks at or behind it.', threatMult: 1, add: 0, notOn: notOnOf('volatile'), debut: 66, key: 'SPAWN' },
};
/** Accelerated with at most this many durability modifiers (no fast and doubly tough). */
export const ACCELERATED_MAX_DURABILITY = 1;
/** Volatile's Sparks per carrier. */
export let VOLATILE_SPARKS = WAVE_NUMBERS.volatileSparks;
export let REINFORCED_HP = WAVE_NUMBERS.reinforcedHp;

export const TIERS: Readonly<Record<TierId, { readonly name: string; readonly modifiers: number; readonly from: number; readonly hpMult: number; readonly threatMult: number; readonly rule: string }>> = {
  normal:   { name: 'Normal', modifiers: 0, from: 1, hpMult: 1, threatMult: 1, rule: '' },
  enhanced: { name: 'Enhanced', modifiers: 1, from: 19, hpMult: 1, threatMult: 1, rule: "One modifier: a thin light outline and the modifier's mark." },
  elite:    { name: 'Elite', modifiers: 2, from: 71, hpMult: 1, threatMult: 1, rule: 'Two modifiers: 20% larger, a bright double outline.' },
  champion: { name: 'Champion', modifiers: 3, from: 90, hpMult: 1.5, threatMult: 1.5, rule: 'Three modifiers and half as much health again: 35% larger, a crown mark.' },
};

/** Share of bodies (in parts that can carry modifiers) by tier, champions a wave, modifier kinds a wave. */
export const TIER_SHARES: readonly { readonly from: number; readonly to: number; readonly enhanced: number; readonly elite: number; readonly champions: boolean; readonly kinds: number }[] = [
  { from: 1, to: 18, enhanced: 0, elite: 0, champions: false, kinds: 0 },
  { from: 19, to: 50, enhanced: 0.06, elite: 0, champions: false, kinds: 1 },
  { from: 51, to: 60, enhanced: 0.15, elite: 0, champions: false, kinds: 2 },
  { from: 61, to: 70, enhanced: 0.25, elite: 0, champions: false, kinds: 2 },
  { from: 71, to: 80, enhanced: 0.25, elite: 0.08, champions: false, kinds: 3 },
  { from: 81, to: 90, enhanced: 0.25, elite: 0.14, champions: false, kinds: 3 },
  { from: 91, to: Infinity, enhanced: 0.25, elite: 0.16, champions: true, kinds: 3 },
];
/** Champions in an ordinary wave from 91: 1, one more every 5 waves, at most 4; 2 on their debut wave. */
export const CHAMPIONS = { from: 91, every: 5, max: 4, debut: 2 };

export interface WaveFormation {
  readonly id: FormationId;
  readonly name: string;
  readonly question: string;
  /** '*' is a wildcard: any usable archetype except those in WILDCARD_EXCLUDE. */
  readonly parts: readonly { readonly archetype: ArchetypeId | '*'; readonly share: number }[];
  readonly order: 'mixed' | 'lead' | 'interleave' | 'escort';
  /** Seconds added before the first body of an archetype that follows another (Breakthrough's runners). */
  readonly gapBefore?: Partial<Record<ArchetypeId, number>>;
  /** Earliest wave the generator may pick it at random (debuts and scripted waves may use it earlier). */
  readonly from: number;
  readonly groupSize: number;
  readonly interval: number;
  readonly pause: number;
  /** Spawn time as a share of the wave duration (today's WAVE_DUR). */
  readonly length: number;
  readonly modifiers: readonly ModifierId[] | 'any';
  /** Budget premium: parts that help each other buy fewer bodies. */
  readonly synergy: number;
  readonly weight: Knots;
  /** Invasion: every body Enhanced or better, elite share x this. */
  readonly eliteBoost?: number;
}

export const FORMATION_IDS: readonly FormationId[] = ['assault', 'flood', 'blitz', 'column', 'siege', 'energy', 'infestation', 'breakthrough', 'convoy', 'brood', 'phalanx', 'ghost', 'invasion'];
export const FORMATIONS: Readonly<Record<FormationId, WaveFormation>> = {
  assault: { id: 'assault', name: 'Assault', question: 'Is your damage enough?', parts: [{ archetype: 'grunt', share: 1 }], order: 'mixed', from: 1, groupSize: 6, interval: 0.25, pause: 1.5, length: 1, modifiers: 'any', synergy: 1, weight: [[1, 1], [40, 0.6], [80, 0.4]] },
  flood: { id: 'flood', name: 'Flood', question: 'Can you hit many at once?', parts: [{ archetype: 'swarm', share: 1 }], order: 'mixed', from: 7, groupSize: 20, interval: 0.04, pause: 0.8, length: 0.35, modifiers: ['reinforced', 'energized', 'resistant'], synergy: 1, weight: [[1, 1]] },
  blitz: { id: 'blitz', name: 'Blitz', question: 'Can you kill them before they pass?', parts: [{ archetype: 'runner', share: 0.8 }, { archetype: 'grunt', share: 0.2 }], order: 'lead', from: 8, groupSize: 6, interval: 0.15, pause: 3.5, length: 0.8, modifiers: ['reinforced', 'hardened', 'energized', 'resistant', 'volatile'], synergy: 1, weight: [[1, 1]] },
  column: { id: 'column', name: 'Column', question: 'Does your board cover two things at once?', parts: [{ archetype: 'grunt', share: 0.5 }, { archetype: '*', share: 0.5 }], order: 'interleave', from: 5, groupSize: 5, interval: 0.4, pause: 2, length: 1, modifiers: 'any', synergy: 1, weight: [[1, 0.8], [36, 1]] },
  siege: { id: 'siege', name: 'Siege', question: 'Can you punch through armour and bulk?', parts: [{ archetype: 'bulwark', share: 0.55 }, { archetype: 'juggernaut', share: 0.45 }], order: 'lead', from: 16, groupSize: 2, interval: 1.5, pause: 4, length: 1.5, modifiers: ['reinforced', 'hardened', 'energized', 'regenerative', 'resistant', 'unstoppable', 'volatile'], synergy: 1, weight: [[1, 1]] },
  energy: { id: 'energy', name: 'Energy Assault', question: 'Can you keep up pressure, without pauses?', parts: [{ archetype: 'sentinel', share: 0.55 }, { archetype: 'revenant', share: 0.45 }], order: 'interleave', from: 27, groupSize: 4, interval: 0.8, pause: 2.5, length: 1.1, modifiers: 'any', synergy: 1.05, weight: [[1, 1]] },
  infestation: { id: 'infestation', name: 'Infestation', question: 'Can you handle a crowd that grows when you kill?', parts: [{ archetype: 'swarm', share: 0.25 }, { archetype: 'carrier', share: 0.4 }, { archetype: 'splitter', share: 0.35 }], order: 'lead', from: 31, groupSize: 4, interval: 0.6, pause: 3, length: 1, modifiers: ['reinforced', 'hardened', 'energized', 'resistant'], synergy: 1, weight: [[1, 1]] },
  breakthrough: { id: 'breakthrough', name: 'Breakthrough', question: 'Will you switch to the Runners in time?', parts: [{ archetype: 'bulwark', share: 0.3 }, { archetype: 'juggernaut', share: 0.25 }, { archetype: 'runner', share: 0.45 }], order: 'lead', gapBefore: { runner: 6 }, from: 33, groupSize: 4, interval: 0.5, pause: 2, length: 1.2, modifiers: ['reinforced', 'hardened', 'energized', 'resistant', 'regenerative'], synergy: 1.1, weight: [[1, 1]] },
  convoy: { id: 'convoy', name: 'Convoy', question: 'Can you pick the Medics out of the column?', parts: [{ archetype: 'juggernaut', share: 0.7 }, { archetype: 'medic', share: 0.3 }], order: 'escort', from: 41, groupSize: 3, interval: 1, pause: 5, length: 1.3, modifiers: ['reinforced', 'hardened', 'energized', 'regenerative', 'resistant', 'unstoppable'], synergy: 1.15, weight: [[1, 1]] },
  brood: { id: 'brood', name: 'Brood', question: 'Kill the mother fast, or drown in her young?', parts: [{ archetype: 'broodmother', share: 0.55 }, { archetype: 'grunt', share: 0.3 }, { archetype: 'swarm', share: 0.15 }], order: 'escort', from: 42, groupSize: 5, interval: 0.5, pause: 7, length: 1.4, modifiers: ['reinforced', 'hardened', 'energized', 'regenerative', 'resistant', 'unstoppable'], synergy: 1, weight: [[1, 1]] },
  phalanx: { id: 'phalanx', name: 'Phalanx', question: 'Can you break a shield wall?', parts: [{ archetype: 'bulwark', share: 0.6 }, { archetype: 'guardian', share: 0.4 }], order: 'escort', from: 45, groupSize: 5, interval: 0.4, pause: 6, length: 1.3, modifiers: ['reinforced', 'hardened', 'energized', 'regenerative', 'unstoppable', 'resistant'], synergy: 1.15, weight: [[1, 1]] },
  ghost: { id: 'ghost', name: 'Ghost Wave', question: 'Can you hit what you cannot target?', parts: [{ archetype: 'phantom', share: 0.5 }, { archetype: 'grunt', share: 0.5 }], order: 'interleave', from: 48, groupSize: 5, interval: 0.5, pause: 2.5, length: 1, modifiers: ['reinforced', 'hardened', 'energized', 'resistant', 'volatile'], synergy: 1.05, weight: [[1, 1]] },
  invasion: { id: 'invasion', name: 'Invasion', question: 'Does your whole board hold?', parts: [{ archetype: '*', share: 0.25 }, { archetype: '*', share: 0.25 }, { archetype: '*', share: 0.25 }, { archetype: '*', share: 0.25 }], order: 'interleave', from: 75, groupSize: 4, interval: 0.6, pause: 3, length: 1.3, modifiers: 'any', synergy: 1.1, weight: [[75, 1.2]], eliteBoost: 2 },
};
export const WILDCARD_EXCLUDE: readonly ArchetypeId[] = ['swarm'];
/** A Swarm body weighs this fraction of a place in a pack (Swarm packs are 4 times larger). */
export const SWARM_PACK = 4;

/** Where each archetype debuts (alone) and its home formation. */
export const FIRST_SEEN: Readonly<Record<ArchetypeId, number>> = {
  grunt: 1, swarm: 2, runner: 5, bulwark: 12, juggernaut: 14, sentinel: 17, splitter: 22, revenant: 25, carrier: 28,
  medic: 37, broodmother: 39, guardian: 43, phantom: 46,
};
export const HOME: Readonly<Record<ArchetypeId, FormationId>> = {
  grunt: 'assault', swarm: 'flood', runner: 'blitz', juggernaut: 'siege', bulwark: 'siege', sentinel: 'energy', revenant: 'energy',
  phantom: 'ghost', splitter: 'infestation', carrier: 'infestation', broodmother: 'brood', medic: 'convoy', guardian: 'phalanx',
};
/** Waves written by hand (the rest is generated). `with`: archetypes beside the Grunts of a Column. */
export const SCRIPT: Readonly<Record<number, { readonly formation: FormationId; readonly with?: readonly ArchetypeId[]; readonly tierDebut?: TierId }>> = {
  1: { formation: 'assault' }, 4: { formation: 'assault' }, 7: { formation: 'flood' }, 8: { formation: 'blitz' },
  9: { formation: 'column', with: ['swarm', 'runner'] }, 11: { formation: 'assault' }, 16: { formation: 'siege' },
  71: { formation: 'column', with: ['bulwark'], tierDebut: 'elite' }, 75: { formation: 'invasion' },
  91: { formation: 'assault', tierDebut: 'champion' },
};
/** Budget multipliers: a newcomer's wave, a modifier's first wave, the wave after a boss. */
export const WAVE_MULT = { debut: 0.8, modifierDebut: 0.85, afterBoss: 0.85 };
/** Share of a modifier's debut wave that carries it. */
export let MODIFIER_DEBUT_SHARE = WAVE_NUMBERS.modifierDebutShare;

/** The threat budget: today's waveBudget to wave 20, then these knots, then +1% a wave past 100. */
export const BUDGET = { todayUntil: 20, knots: [[20, 112], [30, 150], [40, 185], [50, 215], [60, 240], [70, 265], [80, 290], [90, 315], [100, 340]] as Knots, endless: 1.01 };
/** Grunt health = shift x ELITE_FOLD x today's waveHp / budget. ELITE_FOLD folds today's random x3 elites in. */
export let ELITE_FOLD = WAVE_NUMBERS.eliteFold;
export const SHIFT: Knots = [[1, 1], [30, 1], [42, 0.92], [58, 0.92], [72, 1], [90, 1.06], [100, 1.1]];
export const SPEED_SCALE: Knots = [[1, 1], [10, 1.04], [50, 1.16], [100, 1.2]];
/** Bodies a wave may hold counting every possible offspring; above it a wave is fewer and tougher. */
export const MAX_BODIES: Knots = [[1, 60], [10, 160], [20, 240], [30, 300], [50, 380], [80, 420]];
/** 450 alive at most, 30 of it kept for offspring: one wave's worst-case peak stays at or under 420. */
export const LIMITS = { alive: 450, offspringReserve: 30, peak: 420, spawnsPerSecond: 40, minPause: 0.3, maxStretch: 1.5 };
/** Grunt speed in tiles a second (today's mite) and the lane's length when the board is not at hand. */
export const GRUNT_TILES = 0.8;

export interface WaveBossDef {
  readonly id: BossId;
  readonly name: string;
  /** Campaign waves and, per wave, its threat as a share of the wave's budget (guard and young included). */
  readonly waves: Readonly<Record<number, number>>;
  readonly escort: Readonly<Record<number, FormationId>> | FormationId;
  readonly escortShare: Readonly<Record<number, number>> | number;
  /** Health = threat / defence (bosses use no speed factor). */
  readonly defence: number;
  readonly speed: number;
  readonly modifiers?: Readonly<Record<number, readonly ModifierId[]>>;
  readonly guard?: { readonly guardian: number; readonly medic: number; readonly share: number };
  readonly maxOffspring?: number;
  readonly key: KeyDefence;
  readonly tag: string;
  readonly rule: string;
}

export const BOSSES: Readonly<Record<BossId, WaveBossDef>> = {
  harvester: { id: 'harvester', name: 'The Harvester', waves: { 10: 0.65, 30: 1.6, 50: 2.4, 70: 3, 90: 3.5 }, escort: { 10: 'assault', 30: 'column', 50: 'column', 70: 'siege', 90: 'invasion' }, escortShare: { 10: 1, 30: 0.7, 50: 0.7, 70: 0.7, 90: 0.7 }, defence: 1, speed: 0.45, modifiers: { 50: ['reinforced'], 70: ['hardened', 'regenerative'], 90: ['energized', 'hardened', 'unstoppable'] }, key: 'ARMOUR', tag: 'armoured giant', rule: 'One slow giant under light armour.' },
  leviathan: { id: 'leviathan', name: 'The Leviathan', waves: { 20: 1.18 }, escort: 'siege', escortShare: 1, defence: 1.3, speed: 0.45, key: 'ARMOUR', tag: '3 armour plates', rule: 'Three armour plates, heavy to light; then a bare hull.' },
  aegis: { id: 'aegis', name: 'The Aegis', waves: { 40: 3.3 }, escort: 'energy', escortShare: 0.6, defence: 1.5, speed: 0.45, key: 'SHIELD', tag: 'shield up 14 s, down 6 s', rule: 'Shielded 14 s, exposed 6 s, on a ring you can see.' },
  hive: { id: 'hive', name: 'The Hive', waves: { 60: 4 }, escort: 'assault', escortShare: 0.4, defence: 1.4, speed: 0.4, maxOffspring: 80, key: 'SPAWN', tag: 'up to 80 Hatchlings', rule: 'Lays 4 Hatchlings every 3 s, 6 below half health, 80 at most.' },
  overlord: { id: 'overlord', name: 'The Overlord', waves: { 80: 5 }, escort: 'convoy', escortShare: 0.5, defence: 1.5, speed: 0.45, guard: { guardian: 4, medic: 4, share: 1.4 }, key: 'SUPPORT', tag: 'guarded: kill the guard', rule: 'Takes half damage while 3 or more of its guard live.' },
  colossus: { id: 'colossus', name: 'The Colossus', waves: { 100: 5.5 }, escort: 'invasion', escortShare: 0.6, defence: 1.6, speed: 0.4, key: 'ARMOUR', tag: '3 phases', rule: 'Plated, then shielded, then repairing: three phases.' },
};
/** Endless: a boss every tenth wave past 100 in this order, one rank more per round. */
export const ENDLESS_BOSSES: readonly BossId[] = ['leviathan', 'aegis', 'hive', 'overlord', 'colossus'];
export const ENDLESS = { bossShare: 5.5, escortShare: 0.6 };
/** Share of a boss wave's gold the boss (and its guard) pays. */
export let BOSS_GOLD = WAVE_NUMBERS.bossGold;
/** The boss spawns at this share of its escort's spawn time. */
export let BOSS_AT = WAVE_NUMBERS.bossAt;
/** Hive: Hatchlings laid at once and how often (the fight's numbers; for the worst-case peak only). */
export const HIVE_LAY = { every: 3, per: 6 };

export const PHASES: readonly { readonly from: number; readonly to: number; readonly name: string }[] = [
  { from: 1, to: 10, name: 'Introduction' },
  { from: 11, to: 20, name: 'Heavy defences' },
  { from: 21, to: 35, name: 'Special mechanics' },
  { from: 36, to: 50, name: 'Advanced mechanics' },
  { from: 51, to: 70, name: 'Elite enemies' },
  { from: 71, to: 90, name: 'Combined threats' },
  { from: 91, to: 100, name: 'Endgame' },
  { from: 101, to: Infinity, name: 'Endless' },
];
/** The campaign's length (a win screen at its end, endless after). */
export const CAMPAIGN_WAVES = 100;
/** The campaign's seed: the same 100 waves for everyone. */
export const CAMPAIGN_SEED = 20261212;

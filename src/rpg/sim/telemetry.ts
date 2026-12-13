// Telemetry inside the game's fight (the balancing framework, concept/docs/balance/TELEMETRY.md). Owner: ENGINE.
//
// A TelemetryRecorder is the sink the fight writes into: pass one as FightOptions.telemetry and the fight, the element
// core and the enemy runtime count what happens into it (raw numbers in typed arrays, nothing per hit allocated).
// Without one (or with detail 'off') the fight does nothing more than before: every hook is one `if (tm)` on a null.
// With one, no outcome changes: the recorder only reads, never draws a random number, never writes to the fight.
//
//   const tm = createTelemetry('full');
//   const f = createTestFight({ seed: 1, telemetry: tm });
//   ... play ...
//   tm.close(f);                    // the end state (towers' builds and levels, enemies still alive, zones)
//   const raw = tm.raw();           // RawTelemetry: plain JSON, the counts below
//   collectTelemetry(raw)           // src/rpg/balance/telemetry: the structured, named result (sections 9.1 to 9.6)
//
// Detail levels: 'off' (no recorder: the fight's own counters only), 'totals' (every count below except the ones
// marked FULL), 'full' (also damage by tower and enemy kind, by mechanic name, and the sampled measures: time in a
// tower's range, enemy grouping, statuses alive).
//
// Browser-safe: no `node:` or `Bun` imports. Wall-clock time comes from globalThis.performance when it exists.
import { ENEMY_IDS, ELEMENT_IDS, MODIFIER_IDS, type ArchetypeId, type BossId, type ElementId, type EnemyId, type ModifierId, type TierId, type TowerBuild } from '../contract';
import { CAUSES, type BuildSource, type Cause, type FightView, type TowerView } from './contract';
import { ARCHETYPES, BOSSES, ENDLESS, OFFSPRING, SPEED_EXP, VOLATILE_SPARKS } from '../data/waves';
import { budget, offspringThreat, unitThreat } from './waves/generate';
import type { WaveSpec } from './waves/spec';

export type TelemetryDetail = 'off' | 'totals' | 'full';
/** The raw format's version (RawTelemetry.v). */
export const TELEMETRY_VERSION = 1;

/* ====================================================================================================== */
/* index spaces (the raw arrays are indexed by these lists; the lists travel in RawTelemetry.index)        */
/* ====================================================================================================== */

/** One damage row: what a set of hits did, in the order of the damage pipeline (src/rpg/sim/fight.ts resolve).
 *  The identity that always holds (up to rounding): raw + critExtra + vulnExtra - protected
 *  = shieldRaw + armour + health + overkill. Effective damage = shield + health (= TowerView.dealt).
 *  - hits: hits that reached a live enemy with damage above 0 (after the preHit hooks).
 *  - raw: the damage the hits carried in (after preHit hooks, before crit and anything of the enemy).
 *  - critExtra: what critical hits added (raw x (critMult - 1) on crits). crits: how many hits were critical.
 *  - vulnExtra: what extra damage taken added (marks, exposed, a hit's own amp, a boss's phase; one cap).
 *  - protected: what protection took away (a Guardian's aura, a boss's phase, the Overlord's guard).
 *  - shield: shield points removed. shieldRaw: the damage that went into them (shield / the shield multiplier).
 *  - armour: damage armour took away (after shred and armour ignored). Damage over time ignores armour.
 *  - health: health removed, overkill not counted. overkill: damage beyond the health that was left.
 *  - kills: hits that killed.
 *  - shredGain: damage the hits kept because armour was shredded (what armour would have taken without any shred,
 *    minus what it took). elementShred: the part of it from elements' shred. elementVuln: the part of vulnExtra
 *    from elements' exposed (MODIFY_VULNERABILITY), shared out in proportion to the summed extra damage taken. */
export const DAMAGE_FIELDS = ['hits', 'raw', 'critExtra', 'vulnExtra', 'protected', 'shield', 'shieldRaw', 'armour', 'health', 'overkill', 'kills', 'crits', 'shredGain', 'elementShred', 'elementVuln'] as const;
export type DamageField = (typeof DAMAGE_FIELDS)[number];
export const NF = DAMAGE_FIELDS.length;
export const DF = Object.fromEntries(DAMAGE_FIELDS.map((k, i) => [k, i])) as Record<DamageField, number>;

export const TM_CAUSES: readonly Cause[] = CAUSES;
const NCAUSE = CAUSES.length;
const CAUSE_INDEX = Object.fromEntries(CAUSES.map((c, i) => [c, i])) as Record<Cause, number>;
export const TM_SOURCES: readonly BuildSource[] = ['primary', 'secondary', 'keystone', 'element'];
const SRC_INDEX: Readonly<Record<BuildSource, number>> = { primary: 0, secondary: 1, keystone: 2, element: 3 };
/** Every enemy id (archetypes, offspring, bosses): RawEnemyKind rows in this order. */
export const TM_ENEMIES: readonly EnemyId[] = ENEMY_IDS;
const NA = ENEMY_IDS.length;
const ARCH_INDEX = Object.fromEntries(ENEMY_IDS.map((id, i) => [id, i])) as Record<string, number>;
export const archIndex = (id: string): number => ARCH_INDEX[id] ?? 0;
export const TM_ELEMENTS: readonly ElementId[] = ELEMENT_IDS;
const NE = ELEMENT_IDS.length;
/** How elemental damage was dealt (the element core's primitives): ctx.dot, ctx.damage, ctx.explode, ctx.chain,
 *  ctx.healthDamage (damage by maximum health), a ground zone's tick. */
export const ELEMENT_DAMAGE_KINDS = ['dot', 'direct', 'explosion', 'chain', 'health', 'zone'] as const;
export type ElementDamageKind = (typeof ELEMENT_DAMAGE_KINDS)[number];
export const EK = { dot: 0, direct: 1, explosion: 2, chain: 3, health: 4, zone: 5 } as const;
const NK = ELEMENT_DAMAGE_KINDS.length;
/** Statuses put on enemies (counted when they take: a stun refused by immunity is not counted; a slow renewed at the
 *  same strength by an element is not counted again). 'element': an element's status came on (from off). */
export const STATUS_KINDS = ['stun', 'slow', 'push', 'burn', 'mark', 'element', 'freeze'] as const;
export type StatusKind = (typeof STATUS_KINDS)[number];
export const SK = { stun: 0, slow: 1, push: 2, burn: 3, mark: 4, element: 5, freeze: 6 } as const;
const NS = STATUS_KINDS.length;
export const GOLD_SOURCES = ['kill', 'call', 'sell', 'test'] as const;
export const GOLD_SPENDS = ['tower', 'training', 'move', 'respec'] as const;
/** Experience a tower gained by where it came from, BEFORE the catch-up multiplier (training is never multiplied);
 *  RawTower.xpSettled is what it really got. */
export const XP_SOURCES = ['damage', 'kill', 'assist', 'pool', 'training'] as const;
export const XS = { damage: 0, kill: 1, assist: 2, pool: 3, training: 4 } as const;

/** Per wave (indexed by the enemy's wave number). */
export const WAVE_FIELDS = ['sentAt', 'clearedAt', 'spawned', 'offspring', 'killed', 'leaked', 'threatIn', 'threatKilled', 'threatUnborn', 'threatDropped', 'threatEscaped', 'gateLost', 'killGold'] as const;
const WF = Object.fromEntries(WAVE_FIELDS.map((k, i) => [k, i])) as Record<(typeof WAVE_FIELDS)[number], number>;

/* ====================================================================================================== */
/* the raw result (plain JSON)                                                                             */
/* ====================================================================================================== */

/** Damage rows are flat number arrays: row r field f at r * NF + f (fields DAMAGE_FIELDS). */
export type DamageRows = number[];

export interface RawTower {
  id: number;
  weapon: string;
  c: number;
  r: number;
  /** Fight time and wave it was placed (or loaded), and sold (null while it stands). */
  born: number;
  bornWave: number;
  sold: { time: number; wave: number; refund: number } | null;
  /** Gold: placing price, training bought, moving fees. */
  price: number;
  training: number;
  moves: number;
  /** At the end (close) or at its sale: level, experience into it, the build. */
  level: number;
  xp: number;
  secondary: string | null;
  element: string | null;
  ranks: Record<string, number>;
  /** Weapon points and element points spent (Sheet.pointsSpent, Sheet.element.pointsSpent). */
  points: number;
  elementPoints: number;
  /** The sheet's direct DPS (Sheet.stats.dps: theoretical, from the game's model) and damage per hit. */
  sheetDps: number;
  sheetDamage: number;
  /** Experience: settled (after catch-up) and by source before it (XP_SOURCES). */
  xpSettled: number;
  xpBy: number[];
  /** Levels reached (level, fight time, wave) and build steps bought (node id at its first rank, 'secondary:<w>',
   *  'element:<e>'), in order. */
  levels: [number, number, number][];
  unlocks: [string, number, number][];
  /** Attacks by cause (TM_CAUSES): attacks launched ('attack' the tower's own, 'repeat' its copies, 'projectile' and
   *  others: shots a mechanic launched) and how many hit at least one enemy (a flying shot: its first hit; an instant
   *  line, bolt or beam tick: any enemy on it). fireCancelled: attacks a fire hook cancelled (a capacitor storing). */
  shots: number[];
  shotsHit: number[];
  fireCancelled: number;
  /** Shots that ended without hitting any enemy, and the damage they carried (a missed bullet, a shell that landed
   *  where its target no longer was, a missile whose target died first). What such a shot set off where it ended
   *  (an explosion) is counted as that explosion's hits. */
  missed: number;
  missedDamage: number;
  /** Targets: acquired (from none, or a new one), switched (from one to another), lost (to none: died, left range). */
  acquired: number;
  switched: number;
  lost: number;
  /** Ticks (1/60 s) with a target and firing, with a target but charging (wind-up, a held shot), without a target,
   *  standing still after a move. */
  ticksFiring: number;
  ticksCharging: number;
  ticksNoTarget: number;
  ticksPaused: number;
  /** Kills (its own killing hits; damage it caused through an element counts as its own) and threat. */
  kills: number;
  threatKilled: number;
  /** Threat of offspring never born because it killed their parent first (counted in threat eliminated). */
  threatUnborn: number;
  /** Statuses it put on (STATUS_KINDS). */
  statuses: number[];
  /** Weapon explosions it set off (ctx.explode that went off; element explosions not counted) and the enemies they
   *  hit together; weapon fields it made (ctx.zone, refused ones not counted) and enemy-ticks inside them (enemies
   *  inside at each field pulse, after the area cap); tiles its weapon pushes moved enemies back. */
  blasts: number;
  blastHits: number;
  fields: number;
  fieldEnemyTicks: number;
  pushTiles: number;
  /** FULL, sampled every SAMPLE_TICKS ticks: seconds with at least one enemy inside its live range, and enemy-seconds
   *  inside it (0 at 'totals'). */
  inRangeSeconds: number;
  enemySecondsInRange: number;
  /** Damage by cause (TM_CAUSES rows) and by build source (TM_SOURCES rows). */
  damage: DamageRows;
  bySource: DamageRows;
  /** FULL: damage by enemy kind (TM_ENEMIES rows) and by mechanic name ('direct' for the plain attack). */
  byEnemy?: DamageRows;
  byName?: Record<string, number[]>;
}

export interface RawEnemyKind {
  id: EnemyId;
  /** Bodies spawned (offspring included), of which offspring; killed; reached the gate. */
  spawned: number;
  offspring: number;
  killed: number;
  leaked: number;
  /** At the gate: health and shield they still had, gate strength lost. */
  leakHp: number;
  leakShield: number;
  leakGate: number;
  /** Seconds alive and tiles walked (along the lane, pushes and pulls not counted), summed over the enemies that
   *  ended (killed or leaked) plus, at close, those still alive. */
  aliveSeconds: number;
  distance: number;
  /** FULL, sampled every SAMPLE_TICKS ticks: seconds inside at least one tower's range (live range). */
  inRange: number;
  /** Repair: healing by others received and prevented (the elements' healing cut), own regeneration received and
   *  prevented, shield regained and prevented (the regeneration cut). */
  healed: number;
  healPrevented: number;
  regen: number;
  regenPrevented: number;
  shieldRegen: number;
  shieldRegenPrevented: number;
  /** Statuses put on them (STATUS_KINDS). */
  statuses: number[];
  /** Offspring they released as parents. */
  released: number;
  /** Tiles of walking lost to slows and to stuns (freezes are stuns), against their own speed. */
  slowLoss: number;
  stunLoss: number;
  /** Threat: brought in (spawns; offspring bring none of their own: they carry their parent's share), killed,
   *  escaped. */
  threatIn: number;
  threatKilled: number;
  threatEscaped: number;
  /** Damage they took (one row). */
  damage: number[];
}

export interface RawElement {
  id: ElementId;
  /** Applications of build-up (hits of a tower with the element, spreads, zones, explosions and chains that apply),
   *  build-up asked for (before class resistance), added to meters, lost to class resistance, lost at a full meter. */
  applications: number;
  buildupAsked: number;
  buildup: number;
  resisted: number;
  overflow: number;
  /** Times its status came on (from off) and enemy-seconds under its status (counted at every status tick). */
  statusOn: number;
  statusSeconds: number;
  /** The fullest meter and the most stacks seen on one enemy. */
  maxMeter: number;
  maxStacks: number;
  thresholds: number;
  deaths: number;
  explosions: number;
  explosionTargets: number;
  spreads: number;
  spreadTargets: number;
  /** Spreads by the depth they applied at (index = depth, 0..ELEMENT_LIMITS.depth). */
  spreadDepth: number[];
  chains: number;
  chainJumps: number;
  /** Ground zones: made, renewed by a merge, zone-seconds alive, enemy-ticks inside (one per enemy per zone tick),
   *  distinct enemies they touched (at most 256 a zone). */
  zones: number;
  zoneMerges: number;
  zoneSeconds: number;
  zoneHits: number;
  zoneEnemies: number;
  freezes: number;
  freezeSeconds: number;
  /** Pull orders given and tiles enemies were moved back by its pulls. */
  pulls: number;
  pulledTiles: number;
  /** Damage regained through its shred and its exposed (see DAMAGE_FIELDS), healing and regeneration prevented. */
  shredGain: number;
  vulnGain: number;
  healPrevented: number;
  regenPrevented: number;
  /** Its damage by how it was dealt (ELEMENT_DAMAGE_KINDS rows). */
  damage: DamageRows;
}

export interface RawThreat {
  /** introduced = killed + unborn + dropped + escaped + remaining, always (the test proves it).
   *  - introduced: threat of every enemy spawned from a wave or a test spawn (bosses and their guard each carry
   *    their part; offspring bring none: their parent carries them).
   *  - killed: threat of the bodies killed (an offspring's body carries its share of its parent's offspring part).
   *  - unborn: offspring part of parents killed before they released it all (credited to the parent's killer).
   *  - dropped: offspring the engine dropped (no room on the board for OFFSPRING.wait seconds).
   *  - escaped: threat of the bodies that reached the gate (with what they could still release).
   *  - remaining: enemies alive at close with what they can still release, and offspring still waiting. */
  introduced: number;
  killed: number;
  unborn: number;
  dropped: number;
  escaped: number;
  remaining: number;
  /** Offspring released beyond what their parent was counted for (should stay 0: they carry no threat). */
  extraOffspring: number;
}

export interface RawPerf {
  ticks: number;
  simSeconds: number;
  /** Wall clock of the ticks (performance.now around step(); 0 where there is no clock), the slowest tick. */
  wallMs: number;
  maxTickMs: number;
  peakEnemies: number;
  peakProjectiles: number;
  /** Weapon fields and links alive, element ground zones alive. */
  peakFields: number;
  peakElementZones: number;
  /** FULL: statuses alive at once (stunned, slowed, burning, marked, exposed, shredded, frozen bits plus element
   *  statuses, summed over enemies). */
  peakStatuses: number;
  /** Actions run in one tick (the queue of effects), delayed actions waiting, element triggers and deaths waiting,
   *  offspring waiting for room. */
  peakQueue: number;
  peakDelayed: number;
  peakElementQueue: number;
  peakOffspringWaiting: number;
}

export interface RawTelemetry {
  v: typeof TELEMETRY_VERSION;
  detail: Exclude<TelemetryDetail, 'off'>;
  /** The lists the arrays are indexed by. */
  index: {
    damage: readonly string[]; causes: readonly string[]; sources: readonly string[]; enemies: readonly string[];
    elements: readonly string[]; elementDamage: readonly string[]; statuses: readonly string[];
    goldSources: readonly string[]; goldSpends: readonly string[]; xpSources: readonly string[]; waves: readonly string[];
  };
  /** Fight time when the recorder began and at close. */
  start: number;
  end: number;
  /** The whole fight's damage by cause (TM_CAUSES rows). */
  damage: DamageRows;
  /** Effects whose target was dead when they ran (their damage is in no row): count and damage. */
  deadTarget: { count: number; damage: number };
  /** Loop guards and budgets (FightStats.droppedBy at close; counts, never damage: an effect is dropped before its
   *  damage is known). */
  dropped: Record<string, number>;
  towers: RawTower[];
  enemies: RawEnemyKind[];
  elements: RawElement[];
  threat: RawThreat;
  economy: { startGold: number; endGold: number; earned: number[]; spent: number[] };
  perf: RawPerf;
  /** Per wave: [wave, ...WAVE_FIELDS]. */
  waves: number[][];
  /** FULL: enemy grouping, sampled every GROUP_TICKS ticks: samples, mean and largest number of other enemies within
   *  GROUP_RADIUS tiles of an enemy. */
  grouping: { samples: number; mean: number; max: number } | null;
  /** The fight at close: wave, gate, gold, kills, leaked, dealt, over. */
  fight: { wave: number; gate: number; gold: number; kills: number; leaked: number; dealt: number; over: boolean };
}

/** Sampling of the FULL measures. */
export const SAMPLE_TICKS = 6;
export const GROUP_TICKS = 30;
export const GROUP_RADIUS = 1;

/* ====================================================================================================== */
/* threat of a spawn (what the fight hands the recorder; from the wave generator's own numbers)            */
/* ====================================================================================================== */

const SPARK = VOLATILE_SPARKS * OFFSPRING.spark.hp * Math.pow(OFFSPRING.spark.speed, SPEED_EXP);
const YOUNG = OFFSPRING.hatchling.hp * Math.pow(OFFSPRING.hatchling.speed, SPEED_EXP);
/** The offspring part of one enemy's threat (offspring and Volatile's Sparks), `threat` being its whole threat and
 *  `unit` the generator's unscaled unitThreat (the ratio carries the wave's pack scale). */
export function offspringPart(a: ArchetypeId, mods: readonly ModifierId[], tier: TierId, threat: number): number {
  if (!ARCHETYPES[a]) return 0;
  const raw = offspringThreat(a) + (mods.includes('volatile') ? SPARK : 0);
  if (!(raw > 0)) return 0;
  const unit = unitThreat(a, mods, tier);
  return unit > 0 ? raw * (threat / unit) : 0;
}
/** A boss wave's threat as the generator spent it: the boss's (guard and young included), the guard's and the
 *  young's parts. Zero for a wave without a boss. */
export function bossThreat(spec: WaveSpec): { all: number; guard: number; young: number } {
  const b = spec.boss;
  if (!b) return { all: 0, guard: 0, young: 0 };
  const def = BOSSES[b.id as BossId];
  const w = spec.wave;
  const share = w <= 100 ? (def.waves[w] ?? ENDLESS.bossShare) : ENDLESS.bossShare;
  const all = share * budget(w);
  const guard = def.guard ? def.guard.share * budget(w) : 0;
  const young = (def.maxOffspring ?? 0) * YOUNG;
  return { all, guard, young };
}
/** Threat of an enemy spawned by hand (FightTest.spawn without its own `threat`): an archetype's unitThreat; a boss
 *  its first campaign wave's share of that wave's budget (an approximation: a test boss has no wave of its own);
 *  offspring 0. */
export function testThreat(id: EnemyId, mods: readonly ModifierId[], tier: TierId): number {
  if ((ARCHETYPES as Record<string, unknown>)[id]) return unitThreat(id as ArchetypeId, mods.filter((m) => (MODIFIER_IDS as readonly string[]).includes(m)), tier);
  const def = (BOSSES as Record<string, (typeof BOSSES)[BossId]>)[id];
  if (def) { const w = Number(Object.keys(def.waves)[0] ?? 100); return (def.waves[w] ?? ENDLESS.bossShare) * budget(w); }
  return 0;
}

/* ====================================================================================================== */
/* the recorder (the fight writes into it; internal method names are part of the engine, not of the API)   */
/* ====================================================================================================== */

/** What the fight's tower object keeps for the recorder (one per tower; TowerView fields read at close). */
export class TowerRec {
  readonly raw: RawTower;
  readonly dmg = new Float64Array(NCAUSE * NF);
  readonly src = new Float64Array(4 * NF);
  readonly byEnemy: Float64Array | null;
  readonly byName: Map<string, Float64Array> | null;
  readonly shots = new Float64Array(NCAUSE);
  readonly shotsHit = new Float64Array(NCAUSE);
  readonly statuses = new Float64Array(NS);
  readonly xpBy = new Float64Array(XP_SOURCES.length);
  constructor(id: number, weapon: string, c: number, r: number, born: number, wave: number, full: boolean) {
    this.raw = {
      id, weapon, c, r, born, bornWave: wave, sold: null, price: 0, training: 0, moves: 0, level: 1, xp: 0, secondary: null, element: null,
      ranks: {}, points: 0, elementPoints: 0, sheetDps: 0, sheetDamage: 0, xpSettled: 0, xpBy: [], levels: [], unlocks: [], shots: [], shotsHit: [],
      fireCancelled: 0, missed: 0, missedDamage: 0, acquired: 0, switched: 0, lost: 0, ticksFiring: 0, ticksCharging: 0, ticksNoTarget: 0, ticksPaused: 0,
      kills: 0, threatKilled: 0, threatUnborn: 0, statuses: [], blasts: 0, blastHits: 0, fields: 0, fieldEnemyTicks: 0, pushTiles: 0,
      inRangeSeconds: 0, enemySecondsInRange: 0, damage: [], bySource: [],
    };
    this.byEnemy = full ? new Float64Array(NA * NF) : null;
    this.byName = full ? new Map() : null;
  }
}

class KindRec {
  readonly dmg = new Float64Array(NF);
  readonly statuses = new Float64Array(NS);
  spawned = 0; offspring = 0; killed = 0; leaked = 0; leakHp = 0; leakShield = 0; leakGate = 0; aliveSeconds = 0; distance = 0; inRange = 0;
  healed = 0; healPrevented = 0; regen = 0; regenPrevented = 0; shieldRegen = 0; shieldRegenPrevented = 0; released = 0; slowLoss = 0; stunLoss = 0;
  threatIn = 0; threatKilled = 0; threatEscaped = 0;
}

class ElRec {
  readonly dmg = new Float64Array(NK * NF);
  readonly spreadDepth: number[] = [];
  applications = 0; buildupAsked = 0; buildup = 0; resisted = 0; overflow = 0; statusOn = 0; statusSeconds = 0; maxMeter = 0; maxStacks = 0;
  thresholds = 0; deaths = 0; explosions = 0; explosionTargets = 0; spreads = 0; spreadTargets = 0; chains = 0; chainJumps = 0;
  zones = 0; zoneMerges = 0; zoneSeconds = 0; zoneHits = 0; zoneEnemies = 0; freezes = 0; freezeSeconds = 0; pulls = 0; pulledTiles = 0;
  shredGain = 0; vulnGain = 0; healPrevented = 0; regenPrevented = 0;
}

/** One enemy's threat while it can still matter: its body's threat, its offspring part (per child x children it may
 *  still release), children queued and not yet out. */
class EnemyThreat {
  id = 0; arch = 0; wave = 0; body = 0; per = 0; left = 0; pending = 0; ended = false;
}

/** The values of one hit, set by the fight before TelemetryRecorder.hit(). */
export class HitValues {
  raw = 0; critExtra = 0; vulnExtra = 0; protected = 0; shield = 0; shieldRaw = 0; armour = 0; health = 0; overkill = 0;
  killed = false; crit = false; shredGain = 0; elementShred = 0; elementVuln = 0;
  /** Elements whose shred and exposed were on the enemy (index, share of the element part), for per-element gains. */
  readonly shredEl = new Float64Array(NE);
  readonly vulnEl = new Float64Array(NE);
}

const clock: () => number = typeof globalThis.performance?.now === 'function' ? () => globalThis.performance.now() : () => 0;

export class TelemetryRecorder {
  readonly detail: TelemetryDetail;
  readonly full: boolean;
  /** The values of the hit being recorded (the fight fills them, then calls hit()). */
  readonly h = new HitValues();
  private start = -1;
  private endTime = 0;
  private readonly all = new Float64Array(NCAUSE * NF);
  private readonly towers: TowerRec[] = [];
  private readonly kinds: KindRec[] = Array.from({ length: NA }, () => new KindRec());
  private readonly els: ElRec[] = Array.from({ length: NE }, () => new ElRec());
  private readonly live = new Map<number, EnemyThreat>();
  private readonly waves = new Map<number, Float64Array>();
  private readonly th = { introduced: 0, killed: 0, unborn: 0, dropped: 0, escaped: 0, remaining: 0, extraOffspring: 0 };
  private readonly dead = { count: 0, damage: 0 };
  private readonly earned = new Float64Array(GOLD_SOURCES.length);
  private readonly spent = new Float64Array(GOLD_SPENDS.length);
  private startGold = 0;
  private readonly perf: RawPerf = { ticks: 0, simSeconds: 0, wallMs: 0, maxTickMs: 0, peakEnemies: 0, peakProjectiles: 0, peakFields: 0, peakElementZones: 0, peakStatuses: 0, peakQueue: 0, peakDelayed: 0, peakElementQueue: 0, peakOffspringWaiting: 0 };
  private group = { samples: 0, sum: 0, n: 0, max: 0 };
  private closed: RawTelemetry | null = null;
  private tickStart = 0;
  private owner: object | null = null;

  constructor(detail: TelemetryDetail) {
    this.detail = detail;
    this.full = detail === 'full';
  }

  /* ---------------------------------------------------------------- lifecycle (the fight calls these) */

  /** The fight took this recorder (its constructor). */
  begin(fight: object, time: number, gold: number): void {
    if (this.owner && this.owner !== fight) throw new Error('rpg telemetry: a recorder serves one fight');
    if (this.perf.ticks > 0) throw new Error('rpg telemetry: begin() after the first tick');
    this.owner = fight; this.start = time; this.startGold = gold;
  }
  tickBegin(): void { this.tickStart = clock(); }
  tickEnd(dt: number, enemies: number, projectiles: number, fields: number, zones: number, delayed: number, elQueue: number, kids: number): void {
    const P = this.perf;
    const ms = clock() - this.tickStart;
    P.ticks++; P.simSeconds += dt; P.wallMs += ms; if (ms > P.maxTickMs) P.maxTickMs = ms;
    if (enemies > P.peakEnemies) P.peakEnemies = enemies;
    if (projectiles > P.peakProjectiles) P.peakProjectiles = projectiles;
    if (fields > P.peakFields) P.peakFields = fields;
    if (zones > P.peakElementZones) P.peakElementZones = zones;
    if (delayed > P.peakDelayed) P.peakDelayed = delayed;
    if (elQueue > P.peakElementQueue) P.peakElementQueue = elQueue;
    if (kids > P.peakOffspringWaiting) P.peakOffspringWaiting = kids;
  }
  queue(ran: number): void { if (ran > this.perf.peakQueue) this.perf.peakQueue = ran; }
  statusesAlive(n: number): void { if (n > this.perf.peakStatuses) this.perf.peakStatuses = n; }
  grouping(n: number, sum: number, max: number): void { const g = this.group; g.samples++; g.sum += sum; g.n += n; if (max > g.max) g.max = max; }

  /* ---------------------------------------------------------------- towers */

  tower(id: number, weapon: string, c: number, r: number, time: number, wave: number, price: number): TowerRec {
    const t = new TowerRec(id, weapon, c, r, time, wave, this.full);
    t.raw.price = price;
    this.towers.push(t);
    return t;
  }
  sold(t: TowerRec, view: TowerView, refund: number, time: number, wave: number): void {
    t.raw.sold = { time, wave, refund };
    this.snapshotTower(t, view);
    this.earned[2] += refund;
  }
  built(t: TowerRec, before: TowerBuild, after: TowerBuild, time: number, wave: number): void {
    const u = t.raw.unlocks;
    if (after.secondary && after.secondary !== before.secondary) u.push([`secondary:${after.secondary}`, time, wave]);
    if (after.element && after.element !== before.element) u.push([`element:${after.element}`, time, wave]);
    for (const id of Object.keys(after.ranks)) if ((after.ranks[id] ?? 0) > 0 && !((before.ranks[id] ?? 0) > 0)) u.push([id, time, wave]);
  }
  level(t: TowerRec, level: number, time: number, wave: number): void { t.raw.levels.push([level, time, wave]); }
  xp(t: TowerRec, source: number, amount: number): void { t.xpBy[source] += amount; }
  xpSettled(t: TowerRec, amount: number): void { t.raw.xpSettled += amount; }
  spend(kind: number, gold: number, t: TowerRec | null): void {
    this.spent[kind] += gold;
    if (t) { if (kind === 1) t.raw.training += gold; else if (kind === 2) t.raw.moves += gold; }
  }
  earn(source: number, gold: number): void { this.earned[source] += gold; }
  fired(t: TowerRec, cause: Cause): void { t.shots[CAUSE_INDEX[cause]]++; }
  landed(t: TowerRec, cause: Cause): void { t.shotsHit[CAUSE_INDEX[cause]]++; }
  cancelled(t: TowerRec): void { t.raw.fireCancelled++; }
  missed(t: TowerRec, damage: number): void { t.raw.missed++; t.raw.missedDamage += damage; }
  /** A tower's target changed: from `had` (a target before) to `has`. */
  target(t: TowerRec, had: boolean, has: boolean): void {
    if (has) { t.raw.acquired++; if (had) t.raw.switched++; } else if (had) t.raw.lost++;
  }
  /** One tick of a tower: 0 firing, 1 charging, 2 no target, 3 paused. */
  towerTick(t: TowerRec, what: number): void {
    const r = t.raw;
    if (what === 0) r.ticksFiring++; else if (what === 1) r.ticksCharging++; else if (what === 2) r.ticksNoTarget++; else r.ticksPaused++;
  }

  /* ---------------------------------------------------------------- damage */

  /** One hit (values in this.h). `name`: the mechanic or burn name ('' the plain attack); `element` the element of
   *  elemental damage (-1 none) and `ek` how it was dealt. */
  hit(t: TowerRec | null, arch: string, cause: Cause, src: BuildSource, name: string, element: number, ek: number): void {
    const h = this.h;
    const ci = CAUSE_INDEX[cause], ai = archIndex(arch);
    add(this.all, ci * NF, h);
    add(this.kinds[ai].dmg, 0, h);
    if (t) {
      add(t.dmg, ci * NF, h);
      add(t.src, SRC_INDEX[src] * NF, h);
      if (t.byEnemy) add(t.byEnemy, ai * NF, h);
      if (t.byName) {
        const key = name || 'direct';
        let row = t.byName.get(key);
        if (!row) { row = new Float64Array(NF); t.byName.set(key, row); }
        add(row, 0, h);
      }
    }
    if (element >= 0) add(this.els[element].dmg, ek * NF, h);
    if (h.elementShred > 0 || h.elementVuln > 0) {
      // shredEl and vulnEl hold each element's share of the elements' part (they sum to 1 over the elements)
      for (let k = 0; k < NE; k++) {
        if (h.shredEl[k] > 0) this.els[k].shredGain += h.elementShred * h.shredEl[k];
        if (h.vulnEl[k] > 0) this.els[k].vulnGain += h.elementVuln * h.vulnEl[k];
      }
    }
  }
  deadTarget(amount: number): void { this.dead.count++; this.dead.damage += amount; }

  /* ---------------------------------------------------------------- enemies and threat */

  private wave(w: number): Float64Array {
    let r = this.waves.get(w);
    if (!r) { r = new Float64Array(WAVE_FIELDS.length).fill(0); r[WF.sentAt] = -1; r[WF.clearedAt] = -1; this.waves.set(w, r); }
    return r;
  }
  waveSent(w: number, time: number): void { this.wave(w)[WF.sentAt] = time; }
  waveCleared(w: number, time: number): void { this.wave(w)[WF.clearedAt] = time; }

  /** An enemy came on the board: `threat` its whole threat, `reserve` the part that is its offspring, `kids` the
   *  offspring it can release (the runtime's count). Offspring are spawned with 0 and then given their share
   *  (offspring()). */
  spawn(id: number, arch: string, wave: number, threat: number, reserve: number, kids: number, child: boolean): void {
    const ai = archIndex(arch);
    const K = this.kinds[ai];
    K.spawned++;
    const W = this.wave(wave);
    W[WF.spawned]++;
    if (child) { K.offspring++; W[WF.offspring]++; }
    const r = new EnemyThreat();
    r.id = id; r.arch = ai; r.wave = wave;
    const res = kids > 0 ? Math.max(0, Math.min(threat, reserve)) : 0;
    r.body = threat - res; r.per = kids > 0 ? res / kids : 0; r.left = kids > 0 ? kids : 0;
    this.live.set(id, r);
    if (threat > 0) { this.th.introduced += threat; K.threatIn += threat; W[WF.threatIn] += threat; }
  }
  /** Offspring were queued by `parent` (the runtime's queue). */
  queued(parent: number, n: number): void { const r = this.live.get(parent); if (r) r.pending += n; }
  /** One offspring of `parent` came out: it carries one child's share of the parent's offspring part. */
  offspring(child: number, parent: number): void {
    const c = this.live.get(child), p = this.live.get(parent);
    if (p) this.kinds[p.arch].released++;
    if (!c) return;
    if (p && p.left > 0) {
      c.body += p.per; p.left--; if (p.pending > 0) p.pending--;
      this.settle(p);
    } else { this.th.extraOffspring++; if (p && p.pending > 0) { p.pending--; this.settle(p); } }
  }
  /** One queued offspring of `parent` was dropped (no room): its share is lost to the limit. */
  offspringDropped(parent: number): void {
    const p = this.live.get(parent);
    if (!p) return;
    if (p.pending > 0) p.pending--;
    if (p.left > 0) { p.left--; this.th.dropped += p.per; this.wave(p.wave)[WF.threatDropped] += p.per; }
    this.settle(p);
  }
  private settle(r: EnemyThreat): void { if (r.ended && r.left <= 0 && r.pending <= 0) this.live.delete(r.id); }

  /** An enemy was killed (after its death hooks queued its offspring). */
  kill(id: number, arch: string, wave: number, t: TowerRec | null, gold: number, alive: number, walked: number): void {
    const K = this.kinds[archIndex(arch)];
    K.killed++; K.aliveSeconds += alive; K.distance += walked;
    const W = this.wave(wave);
    W[WF.killed]++; W[WF.killGold] += gold;
    this.earned[0] += gold;
    if (t) t.raw.kills++;
    const r = this.live.get(id);
    if (!r) return;
    r.ended = true;
    const body = r.body;
    r.body = 0;
    this.th.killed += body; K.threatKilled += body; W[WF.threatKilled] += body;
    if (t) t.raw.threatKilled += body;
    const unborn = Math.max(0, r.left - r.pending);
    if (unborn > 0) {
      const v = unborn * r.per;
      this.th.unborn += v; W[WF.threatUnborn] += v;
      if (t) t.raw.threatUnborn += v;
      r.left -= unborn;
    }
    this.settle(r);
  }
  leak(id: number, arch: string, wave: number, hp: number, shield: number, gate: number, alive: number, walked: number): void {
    const K = this.kinds[archIndex(arch)];
    K.leaked++; K.leakHp += hp; K.leakShield += shield; K.leakGate += gate; K.aliveSeconds += alive; K.distance += walked;
    const W = this.wave(wave);
    W[WF.leaked]++; W[WF.gateLost] += gate;
    const r = this.live.get(id);
    if (!r) return;
    r.ended = true;
    const unborn = Math.max(0, r.left - r.pending);
    const v = r.body + unborn * r.per;
    r.body = 0; r.left -= unborn;
    this.th.escaped += v; K.threatEscaped += v; W[WF.threatEscaped] += v;
    this.settle(r);
  }
  status(kind: number, arch: string, t: TowerRec | null): void {
    this.kinds[archIndex(arch)].statuses[kind]++;
    if (t) t.statuses[kind]++;
  }
  repair(arch: string, give: number, healed: boolean, prevented: number, element: number): void {
    const K = this.kinds[archIndex(arch)];
    if (healed) { K.healed += give; K.healPrevented += prevented; } else { K.regen += give; K.regenPrevented += prevented; }
    if (prevented > 0 && element >= 0) { if (healed) this.els[element].healPrevented += prevented; else this.els[element].regenPrevented += prevented; }
  }
  shieldRegen(arch: string, got: number, prevented: number, element: number): void {
    const K = this.kinds[archIndex(arch)];
    K.shieldRegen += got; K.shieldRegenPrevented += prevented;
    if (prevented > 0 && element >= 0) this.els[element].regenPrevented += prevented;
  }
  movement(arch: string, slowLoss: number, stunLoss: number): void {
    const K = this.kinds[archIndex(arch)];
    K.slowLoss += slowLoss; K.stunLoss += stunLoss;
  }
  inRange(arch: string, seconds: number): void { this.kinds[archIndex(arch)].inRange += seconds; }
  /** FULL: one sample of a tower's range: `n` enemies inside it, worth `seconds`. */
  towerInRange(t: TowerRec, n: number, seconds: number): void { if (n > 0) { t.raw.inRangeSeconds += seconds; t.raw.enemySecondsInRange += n * seconds; } }
  blast(t: TowerRec, hits: number): void { t.raw.blasts++; t.raw.blastHits += hits; }
  field(t: TowerRec): void { t.raw.fields++; }
  fieldTick(t: TowerRec, enemies: number): void { t.raw.fieldEnemyTicks += enemies; }
  pushed(t: TowerRec, tiles: number): void { t.raw.pushTiles += tiles; }

  /* ---------------------------------------------------------------- elements (the element core calls these) */

  elApply(k: number, asked: number, resisted: number, added: number, meter: number, on: boolean): void {
    const E = this.els[k];
    E.applications++; E.buildupAsked += asked; E.resisted += resisted; E.buildup += added;
    E.overflow += Math.max(0, asked - resisted - added);
    if (meter > E.maxMeter) E.maxMeter = meter;
    if (on) E.statusOn++;
  }
  elStacks(k: number, stacks: number): void { if (stacks > this.els[k].maxStacks) this.els[k].maxStacks = stacks; }
  elUptime(k: number, seconds: number): void { this.els[k].statusSeconds += seconds; }
  elThreshold(k: number): void { this.els[k].thresholds++; }
  elDeath(k: number): void { this.els[k].deaths++; }
  elExplode(k: number, targets: number): void { const E = this.els[k]; E.explosions++; E.explosionTargets += targets; }
  elSpread(k: number, targets: number, depth: number): void {
    const E = this.els[k];
    E.spreads++; E.spreadTargets += targets;
    while (E.spreadDepth.length <= depth) E.spreadDepth.push(0);
    E.spreadDepth[depth]++;
  }
  elChain(k: number, jumps: number): void { const E = this.els[k]; E.chains++; E.chainJumps += jumps; }
  elZone(k: number, merged: boolean): void { const E = this.els[k]; if (merged) E.zoneMerges++; else E.zones++; }
  elZoneHit(k: number): void { this.els[k].zoneHits++; }
  elZoneEnd(k: number, seconds: number, enemies: number): void { const E = this.els[k]; E.zoneSeconds += Math.max(0, seconds); E.zoneEnemies += enemies; }
  elFreeze(k: number, seconds: number, arch: string, t: TowerRec | null): void {
    const E = this.els[k]; E.freezes++; E.freezeSeconds += seconds;
    this.status(SK.freeze, arch, t);
  }
  elPullOrder(k: number): void { this.els[k].pulls++; }
  elPulled(k: number, tiles: number): void { if (k >= 0) this.els[k].pulledTiles += tiles; }

  /* ---------------------------------------------------------------- the end */

  private snapshotTower(t: TowerRec, v: TowerView): void {
    const r = t.raw, b = v.build;
    r.level = v.level; r.xp = v.xp; r.secondary = b.secondary ?? null; r.element = b.element ?? null; r.ranks = { ...b.ranks };
    r.points = v.sheet.pointsSpent ?? 0; r.elementPoints = v.sheet.element?.pointsSpent ?? 0;
    r.sheetDps = v.sheet.stats.dps ?? 0; r.sheetDamage = v.sheet.stats.damage ?? 0;
  }

  /** The end of the measured stretch: the towers still standing, the enemies still alive (their time and walk so
   *  far, their threat as remaining), the zones still alive. Call once, after the last step. */
  close(f: FightView): RawTelemetry {
    if (this.closed) return this.closed;
    this.endTime = f.time;
    for (const t of this.towers) if (!t.raw.sold) { const v = f.tower(t.raw.id); if (v) this.snapshotTower(t, v); }
    for (const e of f.enemies) {
      if (!e.alive) continue;
      const K = this.kinds[archIndex(e.arch ?? 'grunt')];
      K.aliveSeconds += Math.max(0, f.time - ((e as { bornAt?: number }).bornAt ?? f.time));
      K.distance += e.walk;
    }
    let remaining = 0;
    for (const r of this.live.values()) remaining += r.body + r.per * Math.max(0, r.left);
    this.th.remaining = remaining;
    for (const z of f.elementZones ?? []) this.els[ELEMENT_IDS.indexOf(z.element)].zoneSeconds += Math.max(0, f.time - z.born);
    const st = f.stats;
    this.closed = {
      v: TELEMETRY_VERSION,
      detail: this.full ? 'full' : 'totals',
      index: {
        damage: DAMAGE_FIELDS, causes: CAUSES, sources: TM_SOURCES, enemies: ENEMY_IDS, elements: ELEMENT_IDS, elementDamage: ELEMENT_DAMAGE_KINDS,
        statuses: STATUS_KINDS, goldSources: GOLD_SOURCES, goldSpends: GOLD_SPENDS, xpSources: XP_SOURCES, waves: WAVE_FIELDS,
      },
      start: Math.max(0, this.start), end: this.endTime,
      damage: arr(this.all),
      deadTarget: { ...this.dead },
      dropped: { ...(st.droppedBy ?? {}) },
      towers: this.towers.map((t) => {
        const r = t.raw;
        r.damage = arr(t.dmg); r.bySource = arr(t.src); r.shots = arr(t.shots); r.shotsHit = arr(t.shotsHit); r.statuses = arr(t.statuses); r.xpBy = arr(t.xpBy);
        if (t.byEnemy) r.byEnemy = arr(t.byEnemy);
        if (t.byName) { const o: Record<string, number[]> = {}; for (const k of [...t.byName.keys()].sort()) o[k] = arr(t.byName.get(k)!); r.byName = o; }
        return r;
      }),
      enemies: this.kinds.map((K, i) => ({
        id: ENEMY_IDS[i], spawned: K.spawned, offspring: K.offspring, killed: K.killed, leaked: K.leaked, leakHp: K.leakHp, leakShield: K.leakShield,
        leakGate: K.leakGate, aliveSeconds: K.aliveSeconds, distance: K.distance, inRange: K.inRange, healed: K.healed, healPrevented: K.healPrevented,
        regen: K.regen, regenPrevented: K.regenPrevented, shieldRegen: K.shieldRegen, shieldRegenPrevented: K.shieldRegenPrevented,
        statuses: arr(K.statuses), released: K.released, slowLoss: K.slowLoss, stunLoss: K.stunLoss, threatIn: K.threatIn, threatKilled: K.threatKilled,
        threatEscaped: K.threatEscaped, damage: arr(K.dmg),
      })),
      elements: this.els.map((E, i) => ({
        id: ELEMENT_IDS[i], applications: E.applications, buildupAsked: E.buildupAsked, buildup: E.buildup, resisted: E.resisted, overflow: E.overflow,
        statusOn: E.statusOn, statusSeconds: E.statusSeconds, maxMeter: E.maxMeter, maxStacks: E.maxStacks, thresholds: E.thresholds, deaths: E.deaths,
        explosions: E.explosions, explosionTargets: E.explosionTargets, spreads: E.spreads, spreadTargets: E.spreadTargets, spreadDepth: [...E.spreadDepth],
        chains: E.chains, chainJumps: E.chainJumps, zones: E.zones, zoneMerges: E.zoneMerges, zoneSeconds: E.zoneSeconds, zoneHits: E.zoneHits,
        zoneEnemies: E.zoneEnemies, freezes: E.freezes, freezeSeconds: E.freezeSeconds, pulls: E.pulls, pulledTiles: E.pulledTiles,
        shredGain: E.shredGain, vulnGain: E.vulnGain, healPrevented: E.healPrevented, regenPrevented: E.regenPrevented, damage: arr(E.dmg),
      })),
      threat: { ...this.th },
      economy: { startGold: this.startGold, endGold: f.gold, earned: arr(this.earned), spent: arr(this.spent) },
      perf: { ...this.perf },
      waves: [...this.waves.keys()].sort((a, b) => a - b).map((w) => [w, ...arr(this.waves.get(w)!)]),
      grouping: this.full ? { samples: this.group.samples, mean: this.group.n > 0 ? this.group.sum / this.group.n : 0, max: this.group.max } : null,
      fight: { wave: f.wave, gate: f.gate, gold: f.gold, kills: st.kills, leaked: st.leaked, dealt: st.dealt, over: f.over },
    };
    return this.closed;
  }
  /** The raw counts (after close()). */
  raw(): RawTelemetry {
    if (!this.closed) throw new Error('rpg telemetry: close(fight) first');
    return this.closed;
  }
}

function add(a: Float64Array, o: number, h: HitValues): void {
  a[o] += 1; a[o + 1] += h.raw; a[o + 2] += h.critExtra; a[o + 3] += h.vulnExtra; a[o + 4] += h.protected;
  a[o + 5] += h.shield; a[o + 6] += h.shieldRaw; a[o + 7] += h.armour; a[o + 8] += h.health; a[o + 9] += h.overkill;
  if (h.killed) a[o + 10] += 1;
  if (h.crit) a[o + 11] += 1;
  a[o + 12] += h.shredGain; a[o + 13] += h.elementShred; a[o + 14] += h.elementVuln;
}
const arr = (a: Float64Array): number[] => Array.from(a);

/** A recorder for one fight (FightOptions.telemetry). 'off' gives null: pass nothing. */
export function createTelemetry(detail: 'totals' | 'full'): TelemetryRecorder;
export function createTelemetry(detail: TelemetryDetail): TelemetryRecorder | null;
export function createTelemetry(detail: TelemetryDetail): TelemetryRecorder | null {
  return detail === 'off' ? null : new TelemetryRecorder(detail);
}

/* ====================================================================================================== */
/* the state hash (FightTest.stateHash): two 32-bit lanes over the bits of every number                    */
/* ====================================================================================================== */

/** Hashes numbers by their exact IEEE-754 bits (so 0.1 + 0.2 and 0.3 differ), strings by their code units. Stable
 *  across runs and machines (every engine this game runs on is little-endian and IEEE-754). */
export class StateHasher {
  private a = 0x811c9dc5 | 0;
  private b = 0x9747b28c | 0;
  private readonly f = new Float64Array(1);
  private readonly u = new Uint32Array(this.f.buffer);
  private word(w: number): void {
    this.a = Math.imul(this.a ^ w, 0x01000193);
    let b = Math.imul(this.b ^ w, 0x5bd1e995);
    b ^= b >>> 15;
    this.b = b;
  }
  num(x: number): this { this.f[0] = x; this.word(this.u[0]); this.word(this.u[1]); return this; }
  int(x: number): this { this.word(x | 0); return this; }
  bool(x: boolean): this { this.word(x ? 1 : 0); return this; }
  str(s: string): this { this.word(s.length); for (let i = 0; i < s.length; i++) this.word(s.charCodeAt(i)); return this; }
  nums(a: ArrayLike<number>): this { this.word(a.length); for (let i = 0; i < a.length; i++) this.num(a[i]); return this; }
  hex(): string { return (this.a >>> 0).toString(16).padStart(8, '0') + (this.b >>> 0).toString(16).padStart(8, '0'); }
}

/* ====================================================================================================== */
/* muting (FightTest.mute)                                                                                 */
/* ====================================================================================================== */

/** What FightTest.mute switches off on one tower: 'element' (every effect of its element: build-up, statuses,
 *  triggers, zones, elemental damage), or mechanic ids (a weapon mechanic such as 'cannon.blast', or an element
 *  mechanic such as 'poison.rupture'). The build, the sheet, the cost and the plain attack stay as they are. */
export const MUTE_ELEMENT = 'element';

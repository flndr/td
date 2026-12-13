// The structured telemetry of one run (owner: ENGINE): what collectTelemetry (./collect.ts) makes of the fight's raw
// counts (src/rpg/sim/telemetry.ts RawTelemetry). Plain JSON, keys in a fixed order. Every field is MEASURED in the
// game's fight; concept/docs/balance/TELEMETRY.md says exactly what each one counts.
//
// Browser-safe: types only.
import type { Cause } from '../../sim/contract';
import type { TelemetryDetail } from '../../sim/telemetry';

export const TELEMETRY_SCHEMA = 'bfg.telemetry';
export const TELEMETRY_SCHEMA_VERSION = 1;

/** One damage row with names (DAMAGE_FIELDS of src/rpg/sim/telemetry.ts) and the figures made from it.
 *  raw + critExtra + vulnExtra - protected = shieldRaw + armour + health + overkill (up to rounding). */
export interface DamageSummary {
  hits: number;
  /** Damage the hits carried in (after the preHit hooks, before crits and before anything of the enemy). */
  raw: number;
  critExtra: number;
  crits: number;
  vulnExtra: number;
  protected: number;
  /** Shield points removed and the damage that went into them. */
  shield: number;
  shieldRaw: number;
  armour: number;
  /** Health removed, overkill not counted. */
  health: number;
  overkill: number;
  kills: number;
  /** shield + health: what the enemies lost (TowerView.dealt counts the same). */
  effective: number;
  /** effective / raw (null when raw is 0). Above 1 is possible: crits, extra damage taken and shield multipliers add. */
  efficiency: number | null;
  shredGain: number;
  elementShred: number;
  elementVuln: number;
}

export interface TowerTelemetry {
  id: number;
  weapon: string;
  tile: [number, number];
  /** Fight time and wave it was placed; null sold or its sale. */
  born: number;
  bornWave: number;
  sold: { time: number; wave: number; refund: number } | null;
  /** Seconds it stood in the measured stretch. */
  seconds: number;
  attacks: {
    /** The tower's own attacks and its repeats (cause attack + repeat), and how many of them hit an enemy. */
    performed: number;
    successful: number;
    /** By cause: shots launched and shots that hit at least one enemy (secondary projectiles, lines, bolts ...). */
    byCause: Partial<Record<Cause, { shots: number; hit: number }>>;
    cancelled: number;
    missed: number;
    missedDamage: number;
  };
  targets: { acquired: number; switched: number; lost: number };
  /** Seconds firing, charging (with a target, not shooting yet), without a target, standing still after a move. */
  time: { firing: number; charging: number; noTarget: number; paused: number };
  damage: DamageSummary;
  byCause: Partial<Record<Cause, DamageSummary>>;
  bySource: { primary: DamageSummary; secondary: DamageSummary; keystone: DamageSummary; element: DamageSummary };
  /** FULL detail only. */
  byEnemy: Record<string, DamageSummary> | null;
  byMechanic: Record<string, DamageSummary> | null;
  /** effective damage / seconds it stood. */
  effectiveDps: number;
  /** Sheet.stats.dps (theoretical, the game's model) and Sheet.stats.damage. */
  sheetDps: number;
  sheetDamage: number;
  kills: number;
  /** Threat of what it killed plus offspring never born because it killed their parent. */
  threatEliminated: number;
  threatUnborn: number;
  investment: {
    /** Gold: price + training (moving fees apart). */
    gold: number;
    price: number;
    training: number;
    moves: number;
    level: number;
    /** Weapon points by tree and in all, element points. */
    points: { primary: number; secondary: number; pairing: number; keystones: number; weapon: number; element: number };
    xp: { settled: number; damage: number; kill: number; assist: number; pool: number; training: number };
  };
  /** Per gold and per point (null where the investment is 0). */
  efficiency: { damagePerGold: number | null; threatPerGold: number | null; threatPerPoint: number | null };
  statuses: Record<string, number>;
  /** Weapon explosions (count, enemies hit in all, enemies per explosion), weapon fields (count, enemy-ticks inside),
   *  tiles its pushes moved enemies back. */
  blasts: { count: number; enemies: number; perBlast: number | null };
  fields: { count: number; enemyTicks: number };
  pushTiles: number;
  /** FULL (null at 'totals'), sampled: seconds with an enemy inside its live range, enemy-seconds inside it. */
  coverage: { seconds: number; enemySeconds: number } | null;
  progress: { levels: { level: number; time: number; wave: number }[]; unlocks: { what: string; kind: string; time: number; wave: number }[] };
}

export interface EnemyKindTelemetry {
  spawned: number;
  offspring: number;
  killed: number;
  escaped: number;
  atGate: { health: number; shield: number; gateLost: number };
  /** Averages over the enemies that ended (and those alive at the end, so far). */
  secondsAlive: number;
  distance: number;
  /** FULL: seconds inside some tower's range, sampled. Null otherwise. */
  inRange: number | null;
  received: DamageSummary;
  repair: { healed: number; healPrevented: number; regen: number; regenPrevented: number; shield: number; shieldPrevented: number };
  statuses: Record<string, number>;
  released: number;
  /** Tiles of walking lost to slows and to stuns. */
  movementLost: { slow: number; stun: number };
  threat: { introduced: number; killed: number; escaped: number };
}

export interface ElementTelemetry {
  applications: number;
  buildup: { asked: number; added: number; resisted: number; overflow: number };
  status: { on: number; enemySeconds: number; maxMeter: number; maxStacks: number };
  thresholds: number;
  deaths: number;
  explosions: { count: number; targets: number };
  spreads: { count: number; targets: number; byDepth: number[]; maxDepth: number };
  chains: { count: number; jumps: number };
  zones: { made: number; renewed: number; seconds: number; enemyTicks: number; enemies: number; damage: DamageSummary };
  freeze: { count: number; seconds: number };
  pull: { orders: number; tiles: number };
  armourRemoved: number;
  vulnerability: number;
  healingPrevented: number;
  regenerationPrevented: number;
  damage: DamageSummary;
  damageBy: { dot: DamageSummary; direct: DamageSummary; explosion: DamageSummary; chain: DamageSummary; health: DamageSummary; zone: DamageSummary };
}

export interface FightTelemetry {
  schema: typeof TELEMETRY_SCHEMA;
  version: typeof TELEMETRY_SCHEMA_VERSION;
  detail: Exclude<TelemetryDetail, 'off'>;
  span: { start: number; end: number; seconds: number };
  /** 9.1 */
  damage: {
    total: DamageSummary;
    byCause: Record<Cause, DamageSummary>;
    /** The owner's brief's categories, each made of causes (TELEMETRY.md lists which). */
    categories: {
      direct: DamageSummary; overTime: DamageSummary; area: DamageSummary; chain: DamageSummary;
      triggeredElemental: DamageSummary; percentHealth: DamageSummary; secondary: DamageSummary; other: DamageSummary;
    };
    critical: { hits: number; extra: number };
    prevented: { armour: number; protection: number; shieldRaw: number };
    lost: { missedShots: number; missedDamage: number; deadTargetEffects: number; deadTargetDamage: number; dropped: Record<string, number> };
  };
  /** 9.2 */
  towers: TowerTelemetry[];
  /** 9.3, by enemy id (only kinds that appeared or were hit). */
  enemies: Record<string, EnemyKindTelemetry>;
  /** 9.4, by element id (only elements that did something). */
  elements: Record<string, ElementTelemetry>;
  /** 10.4: introduced = eliminated + escaped + remaining. */
  threat: { introduced: number; eliminated: number; killed: number; unborn: number; dropped: number; escaped: number; remaining: number; imbalance: number; extraOffspring: number };
  /** 9.5 */
  economy: {
    initial: number;
    earned: { total: number; kill: number; call: number; sell: number; test: number };
    spent: { total: number; towers: number; training: number; moves: number; respec: number };
    remaining: number;
    points: { primary: number; secondary: number; pairing: number; keystones: number; weapon: number; element: number };
    experience: { total: number; byTower: Record<string, number> };
    /** First fight time and wave any tower reached: levels, a second weapon, a form (keystone), an element, a synergy. */
    unlocks: { what: string; time: number; wave: number; tower: number }[];
  };
  /** 9.6 */
  performance: {
    ticks: number; simSeconds: number; wallMs: number; msPerTick: number; maxTickMs: number;
    peakEnemies: number; peakProjectiles: number; peakFields: number; peakElementZones: number; peakStatuses: number | null;
    peakQueue: number; peakDelayed: number; peakElementQueue: number; peakOffspringWaiting: number;
    /** Not measurable inside the engine (a browser has no portable figure); the runner may add its own. */
    memory: null;
  };
  waves: { wave: number; sentAt: number | null; clearedAt: number | null; spawned: number; offspring: number; killed: number; escaped: number; threatIn: number; threatEliminated: number; threatEscaped: number; gateLost: number; killGold: number }[];
  grouping: { samples: number; mean: number; max: number } | null;
  fight: { wave: number; gate: number; gold: number; kills: number; leaked: number; dealt: number; over: boolean };
}

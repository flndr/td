// The simulation. Pure logic: no DOM, no canvas, no timers, no Math.random.
// Everything visible or audible goes out through opts.fx and opts.sfx.
//
// Ages and abilities (concept/docs/BUILD.md, BUILD_PLAN.md): every tower has its own age (five upgrades per
// age, then an age step that doubles its power and grants an ability pick); the world advances every
// WORLD_AGE_WAVES waves after its age boss (the game's world clock: `clock`); ability tiers plug in through the hook tables built by
// src/abilities/registry.ts and the one AbilityCtx this class hands them (makeCtx()).
//
// Machines (mastery rework; concept/docs/MASTERY_BUILD_PLAN.md 2.0, 2.1, MASTERY.md): what stands on a tile is a
// machine (SimMachine) and its modules are the SimTowers. `grid` holds machines, `machines` lists them, `towers`
// stays the flat list of modules, so everything that works per tower is unchanged. Every tower the old API
// builds is a legacy machine with exactly one module; sell, move and swap act on the machine.
// Stage 1: buildMachine() places a machine with a mastery tree: levels bought with gold, points spent on nodes
// (legality and prices from src/mastery/model.ts), one module per installed mastery, each with a core grade
// and its tier nodes as `paths`. Module stats: moduleStats(); the old game runs beside it untouched.
import {
  MACHINE_PRICE_GROWTH, MASTERY_GRADES, MAX_MACHINES, REFUND_PAUSE, REFUND_PAUSE_MAX, UNDO_WINDOW,
  EPIC_ITEM_LEVELS, copyMods, itemEffect, itemGate,
  COLS, ROWS, COPY_COST_GROWTH, HARD_CAP, SPLASH_SOFTCAP, MAX_SLOW, MAX_ZONES, ENEMIES, MAX_LIVE, PERKS, RARITY,
  SELL_REFUND, SPLIT_SHARE, OVERTIME_MUL, MOVE_PRICE, MOVE_PAUSE, START_GOLD, START_LIVES, LIVES_PER_META, REINFORCE_LIVES, TOWERS, TOWER_ORDER, TRACK_STEP, WAVE_GAP, CALL_BONUS, CLEAR_BONUS,
  MAX_SPAWNING, ENEMY_SPREAD, SCENERY_TILES, SHELL_FLIGHT, applyMeta, armorScale, heirloomMul, baseMods, fmt, bossHpMul, goldScale, hpScale, makeWaveFor, mulberry32, speedScale, xpNeed, xpScale,
} from './config';
import { MACHINE, machineArmor, machineClock, machineGold, machineHp, machineRoad, machineXp } from './config'; // MACHINE MODE (machine balance)
import { buildPath } from './path';
import type {
  AdvanceQuote, AgeId, AgeIx, BoostInfo, FamilyView, FitQuote, TakeOffQuote, TreasuryPanelView, Enemy, EnemyId, FxSink, GameApi, GameEvent, GameOptions, LevelQuote, Machine, MachineQuote, MachineSave,
  MachineView, MetaLevels, Mods, MoveQuote, NodeOffer, NodeQuote, Path,
  PathIx, PathPoint, PerkDef, PickCard, RunSave, RunStats, SfxSink, StatView, TargetMode, Tower, TowerId, TowerStats, Track,
  TowerSave, UpgradeQuote, WaveDef, WorldClock, Zone,
} from './types';
import type { ItemDef, ItemId, MachineSheet, NodeId, SheetEffect, SheetOffer, SheetSection, StatLine } from './mastery/contract';
import { MASTERY_RULES } from './mastery/data/rules';
import { ITEMS, ITEM_RULES } from './mastery/data/items';
import { PAIRS } from './mastery/data/synergies';
import {
  TREE, buyable, canRefund, cost as nodeCost, itemSlots as slotsAt, levelCap, levelGold, numeral, overdriveAt, pointsAt, pointsSpent,
  routeTo, validate,
} from './mastery/model';
import type { PlayOptions, SoundName } from './audio';
import {
  AB_SLOTS, BEAM_CROSSING, BOOST_CAP, BOOST_CAP_CHAMPION, HIT_CAP, EMPTY_HOOKS, MAX_MULTI, PCT_HIT_MUL, SYN_CHARGES, ownHit, F_AREA, F_CRIT, F_DOT, F_FORCECRIT, F_HALFARMOR, F_NOHOOK, F_PIERCE, F_QUIET,
  type AbilityCtx, type BoostOut, type FamilyModule, type HitMod, type SimEnemy, type SimMachine, type SimShell, type SimTower,
  type SimWaveRun, type SimZone, type TowerHooks,
} from './abilities/api';
import * as St from './abilities/statuses';
import { cardLine, fmtNum } from './abilities/cards';
import { FAMILY_MODULES, buildHooks, hasTier, synergyImpls, tierImpl } from './abilities/registry';
import './abilities/synergies'; // registers the effects of the tree's combination nodes (registerSynergies)
import { shotCap, stormChargeArc } from './abilities/storm';
import { sharedChillHit, shatterMul } from './abilities/snare';
import { BORROW_FAR, borrowFar, borrowHit, borrowPreHit, makeChampion, rallyLiveMul, rallyPair } from './abilities/rally';
import { payoutSplit, payoutTimerStopped, treasuryView } from './abilities/treasury';
import {
  ADVANCE_BASE, ADVANCE_GROWTH, AHEAD_LEAD, AHEAD_PRICE, AGE_BOSS, SKIPPED_LEVELS, AGE_IDS, AGE_STEP, FAMILIES, FAMILY_IDS, FUTURE, SHOT_LOOK,
  UPGRADES_PER_AGE, WORLD_ADVANCE_GAP, WORLD_CLOCK, ageDmgStep, clockAgeOfWave, clockFirstWave, clockIsAgeBossWave, clockLastWave, formId,
} from './data/ages';
import { TIERS, tierAt, type TierId } from './data/abilities';
import {
  EF_CARRIER as EF_CARRIER_, EF_MARKED as EF_MARKED_, SM_BURNING as SM_BURNING_, SM_CARRIER as SM_CARRIER_,
  SM_CHARGED as SM_CHARGED_, SM_CRACKED as SM_CRACKED_, SM_EXPOSED as SM_EXPOSED_, SM_FROZEN as SM_FROZEN_,
  SM_GILDED as SM_GILDED_, SM_MARKED as SM_MARKED_, SM_POISONED as SM_POISONED_, SM_SHOVED as SM_SHOVED_,
  SM_SLIPPED as SM_SLIPPED_, SM_SLOWED as SM_SLOWED_, SM_WITHERED as SM_WITHERED_,
} from './data/marks';
import { TM_ASCENDED, TM_CHAMPION, TM_CHILLED, TM_COOLED, TM_LOOKOUT, TM_PAID, TM_PATRON, TM_PICK, TM_SHOWPIECE } from './data/marks';
import {
  MASS_KILL_MIN, ageBossDeathSound, bossSpawnSound, deathSound, epicQueuedSound, fireSound, impactSound, massKillSound,
  payoutSound, techLevelSound, worldAgeSound,
} from './audio-map';

// ---------- internal entity shapes: defined in src/abilities/api.ts so ability modules share them ----------
type TowerX = SimTower;
type MachineX = SimMachine;
type EnemyX = SimEnemy;
type ShellX = SimShell;
type ZoneX = SimZone;
type WaveRun = SimWaveRun;

const NOOP_FX: FxSink = {
  tracer() {}, beam() {}, bolt() {}, ring() {}, blast() {}, hit() {}, death() {}, spawn() {}, leak() {},
  text() {}, shake() {}, towerEvent() {}, worldAge() {}, ability() {},
};
const NOOP_SFX: SfxSink = () => {};

const NT = COLS * ROWS;
const SCENERY = new Uint8Array(NT); // scenery plots: never buildable
for (const [c, r] of SCENERY_TILES) SCENERY[r * COLS + c] = 1;
const TESLA_JUMP = 1.6;
const BOOM_R = 0.9;
/** Mender heal radius in tiles (exported for the site's pages). */
export const HEAL_R = 1.3;
const HEAL_GAP = 0.49;      // one Mender heal per enemy per this many seconds (heals do not stack)
/** Seconds without a hit before a Warden's shield starts to recharge (exported for the site's pages). */
export const SHIELD_DELAY = 3;
const SHIELD_REGEN = 0.25;   // fraction of max shield per second once regenerating
/** A hit always does at least this share of its damage, whatever the armour (exported for the site's pages). */
export const ARMOR_FLOOR = 0.3;
const POISON_LINGER = 2;
const QUEUE_CAP = 120;       // death effects (explosions, splits, contagion, family onDeath) processed per step
const BIG_R = 0.2;           // enemies at least this large count as "large" (gold texts, kill_big)
const TINY_R = 0.1;          // no damage numbers on enemies smaller than this
const MAX_SHELLS = 400;      // live shells (ctx.lob returns null past it)
const FREE_SHOTS = 20;       // free shots per step over the board (Volley Call, Grand Volley)
const STRIKES_PER_SEC = 6;   // Skystrike budget over the board
const STRIKE_LOCK = 0.5;     // a struck tile is locked this long against other strikes
const TRACER_GAP = 1 / 30;   // tracer coalescing: one tracer per target slot per 1/30 s
const TRACER_SLOTS = 9;
const SOUND_GAP = 0.06;      // one sound per tower per 60 ms
const PICK_EPIC_RARITY = 2;
/** ctx.hpPerGold = HIRE_VALUE x (health per kill gold of the wave). TUNE (Treasury no-snowball guarantee). */
const HIRE_VALUE = 0.5;
/** ctx.xpPerGold = TUITION_VALUE x (xp per kill gold of the wave). TUNE. */
const TUITION_VALUE = 0.5;
/** Treasury converters (Mercenaries) earn this many times par damage per gold: hired damage per gold is at most
 *  what the board's combat towers deal per gold invested per second x CONVERT_PAR x the Treasuries' gold per
 *  gold of income a second (so a Mercenaries Treasury's damage per gold it cost is CONVERT_PAR x the board's).
 *  TUNE (lead's target: about 1.3). */
const CONVERT_PAR = 1.3;
/** Fallback before any Treasury income exists: hired damage per gold = board damage per gold in this many s. */
const HIRE_SECONDS = 15;
// Tower marks written by other towers' aura hooks: cleared at the start of every recompute().
const RECV_MARKS = TM_CHAMPION | TM_ASCENDED | TM_COOLED | TM_PATRON | TM_CHILLED | TM_PAID | TM_LOOKOUT;
const BOG: TierId = 'plague.flood.4';
const LONG_THROW: TierId = 'snare.tide.2';
const STATIC_CHARGE: TierId = 'storm.static.2';
const STORM_BIT = 1 << FAMILY_IDS.indexOf('storm'); // SimTower.borrow bit of Combined Arms borrowing a Storm trick

// Sound names by family/age, built once (the audio-map functions build strings on every call).
const FIRE_SND = {} as Record<TowerId, SoundName[]>;
const PAY_SND: SoundName[] = AGE_IDS.map((a) => payoutSound(a));
const DEATH_SND: SoundName[][] = AGE_IDS.map((a) => [deathSound(a, false), deathSound(a, true)]);
const IMPACT_SND = {} as Record<TowerId, (SoundName | null)[]>;
for (const f of FAMILY_IDS) {
  FIRE_SND[f] = AGE_IDS.map((a) => fireSound(f, a));
  IMPACT_SND[f] = AGE_IDS.map((a) => impactSound(f, a));
}

/** Hooks that cannot change damage beyond the tower's stats (dpsKnown). */
const DPS_SAFE = new Set(['stats', 'cardVars', 'picked', 'built', 'advanced', 'sold', 'aura', 'boost']);

/** The first world age of the mastery tree (Industrial) as an AgeIx: the tree's world age is counted from it. */
const MASTERY_FIRST_AGE = Math.max(0, AGE_IDS.indexOf(MASTERY_RULES.worldAges[0].id as AgeId));
/** The tree's world age (index into MASTERY_RULES.worldAges) for a game world age. */
function masteryAgeOf(worldAge: number): number {
  return Math.max(0, Math.min(MASTERY_RULES.worldAges.length - 1, worldAge - MASTERY_FIRST_AGE));
}
/** How a module of `type` looks on a machine in frame `frame`: the family's form of that age (its first form
 *  while the frame is older than the family: only on the classic clock). */
function lookAge(type: TowerId, frame: AgeIx): AgeIx { return Math.max(frame, FAMILIES[type].firstAge) as AgeIx; }
/** Most levels one buyLevel call buys ("max" with a great deal of gold). */
const LEVELS_PER_CALL = 1000;
const ALL_MODES: readonly TargetMode[] = ['first', 'strong', 'last', 'thickest'];

const FAMILY_LIST: readonly FamilyModule[] = FAMILY_IDS.map((f) => FAMILY_MODULES[f]);
/** The item catalogue by id (src/mastery/data/items.ts). */
const ITEM_BY_ID: ReadonlyMap<string, ItemDef> = new Map(ITEMS.map((it): [string, ItemDef] => [it.id, it]));
/** RARITY index of an item's rarity (the pick weights are the old perks'). */
const RARITY_IX = { common: 0, rare: 1, epic: 2 } as const;

// ---- character sheet helpers (screens only) ----
const sl = (key: string, label: string, value: number, text: string, better: StatLine['better'], note?: string): StatLine =>
  (note ? { key, label, value, text, better, note } : { key, label, value, text, better });
/** A sheet number: as on the cards (fmtNum), compact from a million up (fmt). */
const big = (v: number): string => (Math.abs(v) >= 1e6 ? fmt(v) : fmtNum(v));
const pc = (v: number): string => fmtNum(v * 100) + '%';
const tiles = (v: number): string => fmtNum(v) + (fmtNum(v) === '1' ? ' tile' : ' tiles');
const secs = (v: number): string => fmtNum(v) + ' s';
/** A value as a card line shows it ("4/s", "+15%", "x3", "4-5"), or a bare unit after one ("2 s"). */
const VALUE_RE = /^[+\-x]?\d/;
const UNIT_RE = /^(s|tiles?|%)$/;
/**
 * A tier's card number line as a standing statement. The lines are written for the moment of buying
 * ("Range 2.4 → 4.3; Rate 4/s → 4/s"); on a sheet the tier is owned, so every "label old → new" part keeps
 * only the new value ("Range 4.3; Rate 4/s"). Parts whose arrow means "leads to" ("Kill → 3 fragments") stay.
 */
function standing(line: string): string {
  return line.split(';').map((part) => {
    const i = part.indexOf(' → ');
    if (i < 0) return part;
    const left = part.slice(0, i).split(' ');
    let cut = left.length, value = false;
    while (cut > 0) {
      const w = left[cut - 1];
      if (VALUE_RE.test(w)) { value = true; cut--; } else if (!value && UNIT_RE.test(w)) cut--; else break;
    }
    if (!value) return part;
    const label = left.slice(0, cut).join(' ');
    return (label ? label + ' ' : '') + part.slice(i + 3);
  }).join(';');
}
const STEP_FAMILIES: readonly FamilyModule[] = FAMILY_LIST.filter((m) => !!m.stepFamily);

export class Game implements GameApi {
  // ---- RenderState ----
  time = 0;
  /** The modules of all machines, flat (a machine's modules are towers). */
  towers: TowerX[] = [];
  /** The machines on the board in build order: one per occupied tile. */
  machines: MachineX[] = [];
  enemies: EnemyX[] = [];
  shells: ShellX[] = [];
  zones: ZoneX[] = [];
  readonly path: Path;
  lives: number;
  maxLives: number;
  wave = 0;
  over = false;
  worldAge: AgeIx;
  worldAgeAt = -1;

  // ---- GameApi ----
  gold: number;
  level = 1;
  xp = 0;
  xpNext = xpNeed(1);
  pendingPerks = 0;
  started = false;
  nextWaveIn = Infinity;
  mods: Mods;
  perks = new Map<string, number>();
  stats: RunStats;
  /** Extra: false while too many waves are still spawning, the board is overfull, or the world is about to advance. */
  canCall = false;
  /** Extra: Treasury bounty (fraction of kill gold added): the strongest Treasury's, not the sum (fourth pass). */
  bounty = 0;
  techLevel: AgeIx = 0;
  pendingEpic = 0;

  private events: GameEvent[] = [];
  private fx: FxSink;
  private sfx: SfxSink;
  private meta: MetaLevels;
  private seed: number;
  /** mulberry32 state (kept in the game so a RunSave can carry it). */
  private rs = 0;
  private readonly rnd = (): number => {
    let a = (this.rs = (this.rs + 0x6D2B79F5) | 0);
    a = Math.imul(a ^ (a >>> 15), 1 | a);
    a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  };
  /** The run at the start of the current wave (snapshot()). */
  private save: RunSave | null = null;
  private grid: (MachineX | null)[] = new Array(NT).fill(null);
  private runs: WaveRun[] = [];
  private waveCache = new Map<number, WaveDef>();
  private countdownFull = 1;
  private nextId = 1;
  private choices: PerkDef[] | null = null;
  private picks = 0;
  private epicChoiceList: PerkDef[] | null = null;
  private epicPicks = 0;
  // ---- items (vision pillar 9) ----
  /** The run's inventory: items picked and not fitted or used, oldest first. */
  stash: ItemId[] = [];
  private itemChoiceList: ItemDef[] | null = null;
  private itemChoiceEpic = false;
  /** Epic picks already given for machine levels (EPIC_ITEM_LEVELS). */
  private epicLevels = 0;
  /** The board's modifier set while a module's own fire function runs: its machine's (ctx.mods). */
  private fireMods: Mods | null = null;
  // ---- snapshot(true): what the run still owes of a wave it was paid for before a reload, and the counters
  //      the ledger of every sent wave is cut from ----
  private goldDebt = 0;
  private xpDebt = 0;
  private xpTotal = 0;        // xp received this run (never falls)
  private livesLost = 0;      // gate strength lost to leaks this run (never falls)
  // ---- sheets and offers: for screens, cached until the board changes ----
  /** Bumped by every recompute, sync and sent wave: everything a sheet shows changes only there. */
  private rev = 0;
  private sheetCache = new WeakMap<Machine, { rev: number; sheet: MachineSheet }>();
  private offerCache = new Map<string, SheetOffer | null>();
  private offerRev = -1;
  private readonly waypoints: GameOptions['waypoints'];
  /** A lane lent to the next game built: a hidden copy runs on its original's lane (a lane never changes once
   *  built, and building one costs more than the rest of the copy). */
  private static lent: Path | null = null;
  private shotMark = 0;
  private shotHits = 0;
  private curFlags = 0;
  private full = false;
  private textTokens = 4;
  private hitTokens = 10;
  private owned: Record<TowerId, number>;
  /** Wave number of an age-boss wave that is out and not yet resolved: the next wave is held (BUILD_PLAN 4.4). */
  private worldPending = 0;
  private dirty = false;
  private stepNo = 0;
  private stepKills = 0;      // enemy deaths this step (mass-kill sound)
  private freeShots = 0;
  private strikeTokens = STRIKES_PER_SEC;
  private strikeLock = new Float64Array(NT);
  private toll = new Float32Array(NT).fill(1);
  private famStates = new Map<TowerId, unknown>();
  private deathFams: FamilyModule[] = [];
  private anyCharge = false;
  /** Some Rally module owns a `claim` hook (recompute): kill() then asks the killer's Rally before the gold. */
  private anyClaim = false;
  /** Indirect Fire (fireFar): the weapon whose own shot is being fired and may go to a spotted enemy out of its
   *  range, and whether this shot did (its damage is then lowered until the shot is over). */
  private farT: TowerX | null = null;
  private farOn = false;
  private wHpPerGold = 1;
  private effT = 0;           // board efficiency sampling (ctx.hpPerGold)
  private effLast = 0;
  private effRate = 0;        // moving average of combat damage dealt per second while waves are out
  /** The Rally modules of the board in tower order (rebuilt by every recompute for its Rally pass). */
  private rallies: TowerX[] = [];
  private combatSpent = 0;    // gold in non-Treasury towers (recompute)
  private treSecs = 0;        // gold in Treasuries per gold of their income a second (recompute; 0 = none)
  private wXpPerGold = 1;
  private wGold = 0;
  private readonly ctx: AbilityCtx;
  private readonly hm: HitMod = { dmg: 0, critAdd: 0, flags: 0 };
  private readonly bo: BoostOut = { dmg: 0, rate: 0, rangeAdd: 0 };

  // spatial buckets
  private bStart = new Int32Array(NT + 1);
  private bPos = new Int32Array(NT);
  private bItems: EnemyX[] = [];
  private qb: EnemyX[] = [];
  private candE: EnemyX[] = [];
  private candA = new Float64Array(MAX_MULTI + 1);
  private candB = new Float64Array(MAX_MULTI + 1);
  private xA = new Float64Array(64);   // ctx.targets scratch (grows)
  private xB = new Float64Array(64);
  private lineA = new Float64Array(64); // line() scratch (grows)
  private laneTiles: Int32Array;
  private dq: EnemyX[] = [];
  private dqHead = 0;
  private shellPool: ShellX[] = [];
  private zonePool: ZoneX[] = [];
  private pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 1 };
  private readonly scenery: Uint8Array;
  /** The world clock of this game: the first world age and the waves per age (stage 0c). Enemy toughness does
   *  not read it (hpScale and armorScale follow the 30-wave toughness era). */
  private readonly clock: WorldClock;
  /** MACHINE MODE: this game runs on the machine game's clock, so config MACHINE's start gold, enemy health and
   *  kill gold apply (machine balance; the tower game is untouched). */
  private readonly mm: boolean;

  constructor(opts: GameOptions = {}) {
    this.clock = opts.clock ?? WORLD_CLOCK;
    this.mm = machineClock(this.clock);
    this.worldAge = this.clock.firstAge;
    this.fx = opts.fx ?? NOOP_FX;
    this.sfx = opts.sfx ?? NOOP_SFX;
    this.meta = opts.meta ?? {};
    this.seed = (opts.seed ?? 1337) >>> 0;
    this.rs = this.seed | 0;
    this.waypoints = opts.waypoints;
    this.path = Game.lent ?? buildPath(opts.waypoints);
    Game.lent = null;
    this.scenery = opts.waypoints ? new Uint8Array(NT) : SCENERY; // a custom lane (Tower Lab) has no scenery plots
    const lane: number[] = [];
    for (let i = 0; i < NT; i++) if (this.path.blocked[i]) lane.push(i);
    this.laneTiles = Int32Array.from(lane);
    this.gold = (this.mm ? MACHINE.startGold : START_GOLD) + 60 * (this.meta.start || 0);
    this.lives = this.maxLives = START_LIVES + LIVES_PER_META * (this.meta.lives || 0);
    this.mods = baseMods();
    const byTower = {} as RunStats['byTower'];
    const owned = {} as Record<TowerId, number>;
    for (const id of TOWER_ORDER) { byTower[id] = { dealt: 0, kills: 0, built: 0 }; owned[id] = 0; }
    this.owned = owned;
    this.stats = { kills: 0, leaked: 0, goldEarned: 0, dealt: 0, bestHit: 0, byTower };
    this.ctx = this.makeCtx();
    this.measureWave(this.waveDef(1));
    this.recompute();
  }

  // =====================================================================================
  // Derived readouts
  // =====================================================================================

  /** Waves still to send before the world advances (BUILD_PLAN 4.4); Infinity in Future. */
  get wavesToAdvance(): number {
    if (this.worldAge >= FUTURE) return Infinity;
    if (this.worldPending) return 0;
    return Math.max(0, clockLastWave(this.clock, this.worldAge) - this.wave);
  }

  get picksWaiting(): number {
    let n = 0;
    for (const t of this.towers) n += t.pendingPicks;
    return n;
  }

  /** No wave spawning and no enemy alive (the gap where waiting level-up perks open). */
  get inGap(): boolean { return this.runs.length === 0 && this.enemies.length === 0; }

  // =====================================================================================
  // Economy and building
  // =====================================================================================

  canBuild(c: number, r: number): boolean {
    if (this.over || c < 0 || r < 0 || c >= COLS || r >= ROWS || (c | 0) !== c || (r | 0) !== r) return false;
    const i = r * COLS + c;
    return !this.path.blocked[i] && !this.grid[i] && !this.scenery[i];
  }

  /** The tower on a tile: the main module of the machine there. */
  towerAt(c: number, r: number): Tower | null {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    return this.grid[(r | 0) * COLS + (c | 0)]?.main ?? null;
  }

  machineAt(c: number, r: number): Machine | null {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    return this.grid[(r | 0) * COLS + (c | 0)] ?? null;
  }

  /** Whether m is a machine of this board (its tile holds it). */
  private onBoard(m: Machine): boolean {
    return m.c >= 0 && m.r >= 0 && m.c < COLS && m.r < ROWS && this.grid[m.r * COLS + m.c] === m;
  }

  /** The machine a tower of this board is a module of; null for any other tower. */
  private hostOf(t: Tower): MachineX | null {
    const m = (t as TowerX).host;
    return m && this.onBoard(m) && m.modules.indexOf(t as TowerX) >= 0 ? m : null;
  }

  /** A new machine without modules on a free tile (caller checked). A legacy machine takes its module's id. */
  private placeMachine(id: number, c: number, r: number): MachineX {
    const m: MachineX = {
      id, c, r, x: c + 0.5, y: r + 0.5, legacy: true, level: 0, worldAge: this.masteryAge, points: 0, pointsLeft: 0,
      overdrive: 0, spent: 0, nodes: [], modules: [], main: null, frame: this.worldAge, mode: 'first', nodeAt: [],
      items: [], itemSlots: 0, itemAt: [], mods: null,
    };
    this.machines.push(m);
    this.grid[r * COLS + c] = m;
    return m;
  }

  // =====================================================================================
  // Machines with a mastery tree (stage 1; MASTERY.md, src/mastery/contract.ts rules 1-6).
  // Every question of legality and of prices in points goes to the one tree model (src/mastery/model.ts):
  // a machine is passed to it as a MachineBuild ({ level, worldAge, nodes }).
  // =====================================================================================

  /** World age the tree sees: the game's world age counted from the Industrial Age (earlier ages count as 0). */
  get masteryAge(): number { return masteryAgeOf(this.worldAge); }

  /** True for a module of a buildMachine machine (false for a legacy tower and a tower on no machine). */
  private isModule(t: Tower): boolean {
    const h = (t as TowerX).host;
    return !!h && !h.legacy;
  }

  /** m as a machine of this board that has a tree, in step with the world age; null for a legacy or foreign one. */
  private treeMachine(m: Machine): MachineX | null {
    const x = m as MachineX;
    if (x.legacy || !this.onBoard(x)) return null;
    if (x.worldAge !== this.masteryAge) {
      const left = x.pointsLeft;
      this.sync(x);
      if (x.pointsLeft !== left) this.recompute(); // Focus counts the spare points
    }
    return x;
  }

  /** Brings up to date what follows from a machine's level, its nodes and the world age: its points, its main
   *  module (the lane with the most points; the first installed when equal) and each module's share of the
   *  machine's gold (by the points in its lane: what the Treasury and Mercenaries pegs and the tools read). */
  private sync(m: MachineX): void {
    m.worldAge = this.masteryAge;
    this.rev++;
    if (m.legacy) return;
    m.itemSlots = slotsAt(m.level);
    while (m.items.length < m.itemSlots) { m.items.push(null); m.itemAt.push(-Infinity); }
    m.points = pointsAt(m.level, m.worldAge);
    m.overdrive = overdriveAt(m.level, m.worldAge);
    const ps = pointsSpent(m);
    m.pointsLeft = m.points - ps.total;
    let main: TowerX | null = null, best = -1, sum = 0;
    for (let i = 0; i < m.modules.length; i++) {
      const t = m.modules[i];
      const p = ps.lanes[t.type];
      sum += p;
      if (p > best) { best = p; main = t; }
    }
    m.main = main;
    for (let i = 0; i < m.modules.length; i++) {
      const t = m.modules[i];
      t.spent = sum > 0 ? m.spent * ps.lanes[t.type] / sum : 0;
    }
  }

  machineQuote(): MachineQuote {
    let n = 0;
    for (let i = 0; i < this.machines.length; i++) if (!this.machines[i].legacy) n++;
    const ok = !this.over && n < MAX_MACHINES;
    const cost = Math.round(levelGold(1) * Math.pow(MACHINE_PRICE_GROWTH, n) * this.mods.cost);
    return { ok, cost, afford: ok && this.gold >= cost, machines: n };
  }

  buildMachine(c: number, r: number): Machine | null {
    if (!this.canBuild(c, r)) return null;
    const q = this.machineQuote();
    if (!q.afford) return null;
    this.gold -= q.cost;
    const m = this.placeMachine(this.nextId++, c, r);
    m.legacy = false;
    m.level = 1;
    m.spent = q.cost;
    this.sync(m);
    this.fx.machineEvent?.(m, 'place');
    return m;
  }

  /** Level-price multiplier of a Parts Depot near the machine (the best any of its modules carries; 1 = none). */
  private patronOf(m: MachineX): number {
    let p = 1;
    for (let i = 0; i < m.modules.length; i++) if (m.modules[i].patron < p) p = m.modules[i].patron;
    return p;
  }

  /** Gold for level n of machine m before a Parts Depot: the rules' price x Fire Sale x Heirloom, and the
   *  machine's own price items (Supply Contract). */
  private levelPrice(m: MachineX, n: number): number {
    return Math.round(levelGold(n) * (m.mods ?? this.mods).cost * heirloomMul(this.meta));
  }

  /** Damage and payout multiplier of a machine's levels, overdrive levels included (rules.perLevel, compounding). */
  private levelMul(m: Machine): number {
    return Math.pow(1 + MASTERY_RULES.perLevel.damagePct / 100, m.level);
  }

  /** Focus (rules.focus): a machine that runs ONE mastery gets +pctPerPoint % for every mastery point it has
   *  not spent, on what the level bonus applies to. 1 = none (no rule, no module, or a second mastery). */
  private focusMul(m: Machine): number {
    const fr = MASTERY_RULES.focus;
    return fr && m.modules.length === 1 && m.pointsLeft > 0 ? 1 + fr.pctPerPoint / 100 * m.pointsLeft : 1;
  }

  levelQuote(m: Machine, count: number): LevelQuote {
    const x = this.treeMachine(m);
    if (!x || this.over) return { levels: 0, cost: 0, fullCost: 0, toLevel: m.level, points: 0, overdrive: 0 };
    const patron = this.patronOf(x);
    const want = count >= 1 ? Math.min(Math.floor(count), LEVELS_PER_CALL) : 0; // 0 levels asked: only the price of the next
    let levels = 0, cost = 0, full = 0;
    for (; levels < want; levels++) {
      const f = this.levelPrice(x, x.level + levels + 1);
      const c = Math.round(f * patron);
      if (cost + c > this.gold) break;
      cost += c;
      full += f;
    }
    if (levels === 0) {
      full = this.levelPrice(x, x.level + 1);
      cost = Math.round(full * patron);
    }
    const to = x.level + levels;
    return {
      levels, cost, fullCost: full, toLevel: to,
      points: pointsAt(to, x.worldAge) - x.points, overdrive: overdriveAt(to, x.worldAge) - x.overdrive,
    };
  }

  buyLevel(m: Machine, count: number): number {
    const x = this.treeMachine(m);
    if (!x || this.over) return 0;
    const q = this.levelQuote(x, count);
    if (q.levels === 0) return 0;
    this.gold -= q.cost;
    x.spent += q.cost;
    x.level = q.toLevel;
    this.sync(x);
    this.recompute(); // the level bonus is in every module's stats
    // an epic item pick the first time any machine of the run reaches level 10, 20 ... (EPIC_ITEM_LEVELS)
    while (this.epicLevels < EPIC_ITEM_LEVELS.length && x.level >= EPIC_ITEM_LEVELS[this.epicLevels]) {
      this.epicLevels++;
      this.pendingEpic++;
      this.events.push({ kind: 'epic', source: 'level' });
      this.sfx(epicQueuedSound());
    }
    this.fx.machineEvent?.(x, 'level');
    return q.levels;
  }

  nodeQuote(m: Machine, node: NodeId): NodeQuote {
    const n = TREE.nodes[node];
    const x = this.treeMachine(m);
    if (!n || !x) return { known: !!n, owned: false, ok: false, cost: n ? n.baseCost : 0, pointsLeft: m.pointsLeft, refundable: false, refundPause: 0 };
    const i = x.nodes.indexOf(node);
    const owned = i >= 0;
    const refundable = owned && !this.over && canRefund(x, node).ok;
    return {
      known: true, owned, ok: !owned && !this.over && buyable(x, node), cost: nodeCost(x, node), pointsLeft: x.pointsLeft,
      refundable, refundPause: refundable && this.time - x.nodeAt[i] > UNDO_WINDOW ? REFUND_PAUSE : 0,
    };
  }

  buyNode(m: Machine, node: NodeId): boolean {
    const x = this.treeMachine(m);
    if (!x || this.over || !buyable(x, node)) return false;
    this.grant(x, node);
    this.fx.machineEvent?.(x, 'node', node);
    return true;
  }

  /** Gives machine x a node and everything it does (the caller checked that it may have it; the hidden copies
   *  that offers are read from give nodes without asking for points). */
  private grant(x: MachineX, node: NodeId): void {
    const n = TREE.nodes[node];
    x.nodes.push(node);
    x.nodeAt.push(this.time);
    if (n.kind === 'core') {
      if (n.install) this.install(x, n.lane);
      else {
        const t = this.moduleOf(x, n.lane) as TowerX;
        t.grade = n.grade;
        t.tier = n.grade;
        this.sync(x);
        this.recompute();
        this.gradeChanged(t);
        this.fx.towerEvent(t, 'upgrade');
      }
    } else if (n.kind === 'tier') {
      const t = this.moduleOf(x, n.lane) as TowerX;
      t.paths[n.path]++; // now n.tier: the model made sure the tier before it is owned
      this.sync(x);
      this.tierGained(t, n.path); // hooks, recompute, the tier's `picked`, the pick event
    } else {
      this.sync(x);
      this.rehook(x, n.lane, n.laneB);
      this.recompute();
      this.synergyLife(x, node, true); // the node's `picked` hooks: its state starts clean
    }
  }

  refundNode(m: Machine, node: NodeId): boolean {
    const x = this.treeMachine(m);
    if (!x || this.over) return false;
    const i = x.nodes.indexOf(node);
    if (i < 0 || !canRefund(x, node).ok) return false;
    const undo = this.time - x.nodeAt[i] <= UNDO_WINDOW;
    this.revoke(x, i);
    if (!undo) {
      // the machine's weapons stand still: REFUND_PAUSE per refunded node, REFUND_PAUSE_MAX at most
      for (let k = 0; k < x.modules.length; k++) {
        const w = x.modules[k];
        if (w.type === 'treasury' || w.type === 'rally') continue;
        w.cd = Math.max(w.cd, Math.min(REFUND_PAUSE_MAX, Math.max(0, w.cd) + REFUND_PAUSE));
        w.aim = null;
      }
    }
    this.fx.machineEvent?.(x, 'refund', node);
    return true;
  }

  /** Takes the node at position i of x.nodes off the machine with everything it did (the caller checked that
   *  nothing owned depends on it). */
  private revoke(x: MachineX, i: number): void {
    const node = x.nodes[i];
    const n = TREE.nodes[node];
    x.nodes.splice(i, 1);
    x.nodeAt.splice(i, 1);
    const t = this.moduleOf(x, n.lane) as TowerX;
    if (n.kind === 'tier') {
      // as on a move: every tier's `sold` hook and the module's ability zones go (the refunded tier's among
      // them), then the tiers it keeps set themselves up again as after a restore
      this.unplace(t);
      t.paths[n.path]--;
      t.hk = buildHooks(t);
      if (this.modes(t).indexOf(t.mode) < 0) t.mode = 'first';
      this.sync(x);
      this.recompute();
      this.rearm(t);
      this.recompute();
    } else if (n.kind === 'core' && n.install) {
      // the mastery comes off the machine: its module goes like a sold tower, for no gold
      this.unplace(t);
      this.detach(x, t);
      this.sync(x);
      this.recompute();
      this.fx.towerEvent(t, 'sell');
    } else if (n.kind === 'core') {
      t.grade = n.grade - 1;
      t.tier = t.grade;
      this.sync(x);
      this.recompute();
      this.gradeChanged(t);
    } else {
      this.synergyLife(x, node, false); // the node's `sold` hooks: what it placed or held goes with it
      this.sync(x);
      this.rehook(x, n.lane, n.laneB);
      this.recompute();
    }
  }

  moduleOf(m: Machine, mastery: TowerId): Tower | null {
    for (let i = 0; i < m.modules.length; i++) if (m.modules[i].type === mastery) return m.modules[i];
    return null;
  }

  setMachineMode(m: Machine, mode: TargetMode): void {
    const x = this.treeMachine(m);
    if (!x || ALL_MODES.indexOf(mode) < 0) return;
    x.mode = mode;
    for (let i = 0; i < x.modules.length; i++) if (this.modes(x.modules[i]).indexOf(mode) >= 0) x.modules[i].mode = mode;
  }

  machineModes(m: Machine): TargetMode[] {
    const have = new Set<TargetMode>();
    for (let i = 0; i < m.modules.length; i++) for (const k of this.modes(m.modules[i])) have.add(k);
    return ALL_MODES.filter((k) => have.has(k));
  }

  machineView(m: Machine): MachineView {
    const gold = this.machineGold(m), sellValue = this.machineSellValue(m);
    const x = this.treeMachine(m);
    if (!x) {
      return {
        level: m.level, levelCap: 0, pointCap: MASTERY_RULES.pointCap, points: 0, pointsSpent: 0, pointsLeft: 0, overdrive: 0,
        levelMul: 1, gold, sellValue, patron: 1, nextLevel: 0, lanes: [], synergies: [],
      };
    }
    const ps = pointsSpent(x);
    const patron = this.patronOf(x);
    return {
      level: x.level, levelCap: levelCap(x.worldAge), pointCap: MASTERY_RULES.pointCap, points: x.points, pointsSpent: ps.total,
      pointsLeft: x.pointsLeft, overdrive: x.overdrive, levelMul: this.levelMul(x), gold, sellValue, patron,
      nextLevel: Math.round(this.levelPrice(x, x.level + 1) * patron),
      lanes: x.modules.map((t) => ({ mastery: t.type, module: t, grade: t.grade ?? 0, points: ps.lanes[t.type], main: t === x.main })),
      synergies: x.nodes.filter((id) => TREE.nodes[id].kind === 'synergy'),
    };
  }

  nodeOffer(m: Machine, node: NodeId): NodeOffer | null {
    const n = TREE.nodes[node];
    if (!n) return null;
    const x = this.treeMachine(m);
    const t = x ? (this.moduleOf(x, n.lane) as TowerX | null) : null;
    const out: NodeOffer = {
      node, kind: n.kind, mastery: n.lane, module: t, tierId: n.kind === 'tier' ? n.tierId : null, numbers: '', before: null, after: null,
    };
    if (!x || n.kind === 'synergy') return out;
    const view = (y: TowerX): StatView => ({ ...cloneStats(y.s), dps: this.dps(y), dpsKnown: this.dpsKnown(y), hits: this.hitsPerShot(y) });
    if (!t) {
      // not installed: a core node shows the module the lane would be at that grade (nothing boosts it yet)
      if (n.kind === 'core') {
        const y = this.blankModule(0, x, n.lane);
        y.grade = n.grade;
        // as it would stand on the machine: Focus counts the points left after the install, a second lane ends it
        const left = x.pointsLeft;
        x.modules.push(y);
        x.pointsLeft = left - routeTo(x, node).cost;
        this.restat(y);
        x.modules.pop();
        x.pointsLeft = left;
        out.after = view(y);
      }
      return out;
    }
    // before and after through a temporary change of the module itself, as pickOffer does
    out.before = view(t);
    const save = { grade: t.grade, paths: [t.paths[0], t.paths[1], t.paths[2]] as [number, number, number], hk: t.hk, s: cloneStats(t.s), left: x.pointsLeft };
    if (x.nodes.indexOf(node) < 0) x.pointsLeft -= nodeCost(x, node); // Focus: the node's points are no longer spare
    if (n.kind === 'core') {
      t.grade = Math.max(t.grade ?? 0, n.grade);
      this.restat(t);
      out.after = view(t);
    } else {
      const p = n.path;
      // the module with the tiers before this one: the card templates compute their own "after"
      t.paths[p] = Math.max(0, n.tier - 1);
      t.hk = buildHooks(t);
      this.restat(t);
      const vars: Record<string, number> = {
        ...(cloneStats(t.s) as unknown as Record<string, number>), dps: this.dps(t), critMul: this.modsOf(t).critMul, wave: this.wave,
        wave_gold: this.wGold, n_towers: this.towers.length,
      };
      t.paths[p] = Math.max(save.paths[p], n.tier);
      t.hk = buildHooks(t);
      this.restat(t);
      out.after = view(t);
      const cv = t.hk.cardVars;
      if (cv) for (let k = 0; k < cv.length; k++) cv[k](t, vars, this.ctx);
      out.numbers = cardLine(n.tierId, vars, MASTERY_RULES.text[n.tierId]?.card);
    }
    t.grade = save.grade;
    t.paths = save.paths;
    t.hk = save.hk;
    x.pointsLeft = save.left;
    Object.assign(t.s, save.s);
    return out;
  }

  /** A new module of `type` for machine m, not yet on the board: grade 0, no tiers, the machine's tile and frame. */
  private blankModule(id: number, m: MachineX, type: TowerId): TowerX {
    const age = lookAge(type, m.frame);
    const t: TowerX = {
      id, type, def: TOWERS[type], c: m.c, r: m.r, x: m.x, y: m.y, lv: [0, 0, 0], tier: 0, spent: 0,
      mode: 'first', s: emptyStats(), angle: -Math.PI / 2, cd: 0, charge: 1, recoil: 0, buffed: false,
      kills: 0, dealt: 0, born: this.time, tierAt: -1, tiles: new Int32Array(0), aim: null, bd: 0, br: 0,
      age, form: formId(type, age), ageUps: 0, paths: [0, 0, 0], pendingPicks: 0, lastPick: -1,
      lastPickWave: -1, advancedAt: -1, meter: -1, pips: 0, pipsMax: 0, marks: 0, link: -1,
      boostSrc: 0, coolRate: 1, payRate: 1, rangeAdd: 0, ascend: 1, patron: 1, chillSrc: null, borrow: 0,
      dynDmg: 1, dynRate: 1, dynDmgIn: 1, dynRateIn: 1, ab: new Float64Array(AB_SLOTS), hk: EMPTY_HOOKS as TowerHooks,
      trAt: new Float64Array(TRACER_SLOTS).fill(-1), sndAt: -1, host: m, grade: 0,
    };
    if (this.modes(t).indexOf(m.mode) >= 0) t.mode = m.mode;
    return t;
  }

  /** A lane's first core node was bought: its mastery goes on the machine as a new module. */
  private install(m: MachineX, type: TowerId): TowerX {
    const t = this.blankModule(this.nextId++, m, type);
    this.attach(m, t);
    this.stats.byTower[type].built++;
    this.sync(m);
    this.recompute();
    if (type === 'treasury' && t.s.rate > 0) { t.cd = 1 / t.s.rate; t.charge = 0; } // first payout after one full period
    this.fx.towerEvent(t, 'place');
    return t;
  }

  /** Takes module t off machine m and off the board lists (its hooks and zones are the caller's: unplace). */
  private detach(m: MachineX, t: TowerX): void {
    let k = m.modules.indexOf(t);
    if (k >= 0) m.modules.splice(k, 1);
    if (m.main === t) m.main = m.modules.length ? m.modules[0] : null;
    k = this.towers.indexOf(t);
    if (k >= 0) this.towers.splice(k, 1);
    this.byId.delete(t.id);
    this.owned[t.type]--;
  }

  /** A module's core grade changed: tiers that size things by the tower's power set them again (`advanced`). */
  private gradeChanged(t: TowerX): void {
    const ah = t.hk.advanced;
    if (ah) for (let k = 0; k < ah.length; k++) ah[k](t, t.age, this.ctx);
  }

  /** The machine's synergy nodes changed: the hook tables of the two modules they name are built again. */
  /** A synergy node was bought (its effects' `picked` hooks) or is being refunded (their `sold` hooks). */
  private synergyLife(m: MachineX, node: NodeId, gained: boolean): void {
    const impls = synergyImpls(node);
    for (let i = 0; i < impls.length; i++) {
      const fn = gained ? impls[i].hooks.picked : impls[i].hooks.sold;
      if (!fn) continue;
      for (let k = 0; k < m.modules.length; k++) if (m.modules[k].type === impls[i].on) fn(m.modules[k], this.ctx);
    }
  }

  private rehook(m: MachineX, a: TowerId, b: TowerId): void {
    for (let i = 0; i < m.modules.length; i++) {
      const t = m.modules[i];
      if (t.type === a || t.type === b) t.hk = buildHooks(t);
    }
  }

  /** Installs module t on machine m and enters it in the flat tower list, the id map and the family count. */
  private attach(m: MachineX, t: TowerX): void {
    t.host = m;
    m.modules.push(t);
    if (!m.main) m.main = t;
    this.towers.push(t);
    this.byId.set(t.id, t);
    this.owned[t.type]++;
  }

  // =====================================================================================
  // Items (vision pillar 9; rules: src/mastery/contract.ts, catalogue: src/mastery/data/items.ts).
  // A picked item goes into the stash. Fitted to a machine it works for that machine only: recompute() builds
  // the machine's own modifier set from the board's set and its items (machineMods), module stats read that
  // set, and what happens at hit or kill time (crit damage, culling, the explosion on death, kill gold and xp,
  // the double shot, poison that spreads, the level price) reads the set of the machine whose module did it
  // (modsOf). The board's own set keeps what is truly global: permanent upgrades and the old tower game's perks.
  // =====================================================================================

  /** Picks waiting: epic picks and level-up picks together. */
  get itemPicks(): number { return this.pendingEpic + this.pendingPerks; }

  itemChoices(): ItemDef[] {
    const epic = this.pendingEpic > 0;
    if (!epic && this.pendingPerks <= 0) return [];
    if (this.itemChoiceList && this.itemChoiceEpic === epic) return this.itemChoiceList;
    const rnd = mulberry32((this.seed ^ (epic ? 0x1f83d9ab : 0x3c6ef372)) + 7919 * ((epic ? this.epicPicks : this.picks) + 1));
    // a lane's item is offered only while some machine runs that lane
    const avail = ITEMS.filter((it) => !it.mastery || this.owned[it.mastery] > 0);
    const out: ItemDef[] = [];
    if (epic) {
      const pool = avail.filter((it) => it.rarity === 'epic');
      while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
      // fewer than three epic items: rare ones fill the pick, so it is never short
      const rare = avail.filter((it) => it.rarity === 'rare');
      while (out.length < 3 && rare.length) out.push(rare.splice(Math.floor(rnd() * rare.length), 1)[0]);
    } else {
      const pool = avail.slice();
      while (out.length < 3 && pool.length) {
        let sum = 0;
        for (const it of pool) sum += RARITY[RARITY_IX[it.rarity]].weight;
        let x = rnd() * sum;
        let k = 0;
        for (; k < pool.length - 1; k++) { x -= RARITY[RARITY_IX[pool[k].rarity]].weight; if (x < 0) break; }
        out.push(pool[k]);
        pool.splice(k, 1);
      }
    }
    this.itemChoiceList = out;
    this.itemChoiceEpic = epic;
    return out;
  }

  takeItem(id: ItemId): boolean {
    const it = this.itemChoices().find((c) => c.id === id);
    if (!it) return false;
    this.stash.push(it.id);
    if (this.pendingEpic > 0) { this.pendingEpic--; this.epicPicks++; } else { this.pendingPerks--; this.picks++; }
    // the pick is used up for the old perk lists too (both flows count the same picks)
    this.itemChoiceList = null; this.choices = null; this.epicChoiceList = null;
    return true;
  }

  /**
   * Tool helper (not part of GameApi; the sandbox, tests): makes this a game for LOOKING at machines, not for
   * playing: plenty of gold, and the world in tree age `age` (index into MASTERY_RULES.worldAges), as if its
   * first wave were about to be sent. Call it on a new game, before anything is built.
   */
  stage(age: number, gold = 1e15): void {
    this.gold = gold;
    const wa = Math.max(this.clock.firstAge, Math.min(FUTURE, MASTERY_FIRST_AGE + (Math.floor(age) || 0))) as AgeIx;
    this.worldAge = wa;
    this.wave = clockFirstWave(this.clock, wa) - 1;
    this.measureWave(this.waveDef(this.wave + 1));
    this.reframe();
  }

  /** Tool helper (not part of GameApi; the sandbox, the lab, tests): puts an item into the stash without a pick. */
  giveItem(id: ItemId): boolean {
    if (!ITEM_BY_ID.has(id)) return false;
    this.stash.push(id);
    return true;
  }

  fitQuote(m: Machine, item: ItemId, slot?: number): FitQuote {
    const out: FitQuote = { ok: false, reason: null, slot: -1, idle: false };
    const def = ITEM_BY_ID.get(item);
    if (!def) { out.reason = 'unknown'; return out; }
    if (def.kind !== 'fit') { out.reason = 'use'; return out; }
    const x = this.treeMachine(m);
    if (!x || this.over) { out.reason = 'machine'; return out; }
    out.idle = def.mastery !== undefined && !this.moduleOf(x, def.mastery);
    if (slot === undefined) out.slot = x.items.indexOf(null);
    else if (Number.isInteger(slot) && slot >= 0 && slot < x.itemSlots && x.items[slot] === null) out.slot = slot;
    if (this.stash.indexOf(item) < 0) out.reason = 'stash';
    else if (!ITEM_RULES.stackOnOneMachine && x.items.indexOf(item) >= 0) out.reason = 'duplicate';
    else if (out.slot < 0) out.reason = slot === undefined ? 'full' : 'slot';
    out.ok = out.reason === null;
    return out;
  }

  fitItem(m: Machine, item: ItemId, slot?: number): boolean {
    const q = this.fitQuote(m, item, slot);
    if (!q.ok) return false;
    const x = m as MachineX;
    this.stash.splice(this.stash.indexOf(item), 1);
    x.items[q.slot] = item;
    x.itemAt[q.slot] = this.time;
    this.recompute(); // its own modifier set, and every stat that reads it
    this.fx.machineEvent?.(x, 'item');
    return true;
  }

  takeOffQuote(m: Machine, slot: number): TakeOffQuote {
    const x = this.treeMachine(m);
    const item = x && Number.isInteger(slot) && slot >= 0 && slot < x.items.length ? x.items[slot] : null;
    const ok = !!x && !this.over && item !== null;
    return { ok, item, pause: ok && this.time - (x as MachineX).itemAt[slot] > UNDO_WINDOW ? ITEM_RULES.unfitPause : 0 };
  }

  takeOffItem(m: Machine, slot: number): boolean {
    const q = this.takeOffQuote(m, slot);
    if (!q.ok || q.item === null) return false;
    const x = m as MachineX;
    x.items[slot] = null;
    x.itemAt[slot] = -Infinity;
    this.stash.push(q.item);
    if (q.pause > 0) {
      // the machine's weapons stand still (ITEM_RULES.unfitPause), as after a refund
      for (let k = 0; k < x.modules.length; k++) {
        const w = x.modules[k];
        if (w.type === 'treasury' || w.type === 'rally') continue;
        w.cd = Math.max(w.cd, q.pause);
        w.aim = null;
      }
    }
    this.recompute();
    this.fx.machineEvent?.(x, 'item');
    return true;
  }

  useItem(item: ItemId): boolean {
    const def = ITEM_BY_ID.get(item);
    const i = this.stash.indexOf(item);
    if (!def || def.kind !== 'use' || i < 0 || this.over) return false;
    const gate = itemGate(def);
    if (!(gate > 0)) return false; // an effect this version does not know: the item stays in the stash
    this.lives += gate;
    this.maxLives += gate;
    this.stash.splice(i, 1);
    return true;
  }

  // =====================================================================================
  // The machine as a character: the sheet and the offers (vision pillar 8; src/mastery/contract.ts).
  // For screens: they allocate, and they are cached until the board changes (`rev`). A sheet holds the machine's
  // STANDING numbers, read from its modules' real stats and the family views; what builds up while it fights
  // (dynDmg, dynRate: Wind-Up, Crescendo, Hold the Line) is left out, so a sheet does not flicker during a wave
  // and the sheet of the live machine and of its hidden copy agree.
  // An offer makes the purchase for real on a hidden copy of the whole board (scratch) and reads the sheets
  // there: nothing is worked out by formula, so an offer cannot say something the purchase then does not do.
  // =====================================================================================

  machineSheet(m: Machine): MachineSheet {
    this.treeMachine(m); // in step with the world age
    const hit = this.sheetCache.get(m);
    if (hit && hit.rev === this.rev) return hit.sheet;
    const sheet = this.buildSheet(m as MachineX);
    this.sheetCache.set(m, { rev: this.rev, sheet });
    return sheet;
  }

  nodeSheetOffer(m: Machine, node: NodeId): SheetOffer | null {
    const x = this.treeMachine(m);
    if (!x || !TREE.nodes[node]) return null;
    return this.offer(x, 'n:' + node, (g, y) => {
      const at = y.nodes.indexOf(node);
      if (at >= 0) {
        // owned: first without it and without what depends on it (later purchases first), then with it again
        const gone = new Set<NodeId>([node]);
        for (let i = at + 1; i < y.nodes.length; i++) if (TREE.nodes[y.nodes[i]].requires.some((r) => gone.has(r))) gone.add(y.nodes[i]);
        for (let i = y.nodes.length - 1; i >= at; i--) if (gone.has(y.nodes[i])) g.revoke(y, i);
        return () => g.grant(y, node);
      }
      // not owned: the nodes it still needs first (points and world age are the quote's business, not the offer's)
      const route = routeTo(y, node).nodes;
      for (let i = 0; i < route.length - 1; i++) g.grant(y, route[i]);
      return () => g.grant(y, node);
    }, x.nodes.indexOf(node) < 0 && routeTo(x, node).nodes.length === 1);
  }

  refundSheetOffer(m: Machine, node: NodeId): SheetOffer | null {
    const x = this.treeMachine(m);
    if (!x || !canRefund(x, node).ok) return null;
    return this.offer(x, 'r:' + node, (g, y) => () => g.revoke(y, y.nodes.indexOf(node)), true);
  }

  levelSheetOffer(m: Machine, count: number): SheetOffer | null {
    const x = this.treeMachine(m);
    if (!x) return null;
    const n = Math.max(1, this.levelQuote(x, count).levels); // gold buys none: what the next level gives
    return this.offer(x, 'l:' + n, (g, y) => () => { g.gold = 1e300; g.buyLevel(y, n); }, true);
  }

  itemSheetOffer(m: Machine, item: ItemId, slot?: number): SheetOffer | null {
    const x = this.treeMachine(m);
    const def = ITEM_BY_ID.get(item);
    if (!x || !def) return null;
    if (def.kind === 'use') return this.offer(x, 'u:' + item, (g) => () => { g.stash.push(item); g.useItem(item); }, true);
    const at = slot === undefined ? x.items.indexOf(null) : slot;
    if (!Number.isInteger(at) || at < 0 || at >= x.itemSlots) return null;
    // a duplicate the rules forbid (naming the slot that holds the same item is no swap either)
    if (!ITEM_RULES.stackOnOneMachine && x.items.indexOf(item) >= 0) return null;
    return this.offer(x, 'i:' + item + ':' + at, (g, y) => () => {
      if (y.items[at] !== null) g.takeOffItem(y, at); // a taken slot was named: the swap
      g.stash.push(item);
      g.fitItem(y, item, at);
    }, true);
  }

  takeOffSheetOffer(m: Machine, slot: number): SheetOffer | null {
    const x = this.treeMachine(m);
    if (!x || !this.takeOffQuote(x, slot).ok) return null;
    return this.offer(x, 't:' + slot, (g, y) => () => { g.takeOffItem(y, slot); }, true);
  }

  /**
   * One offer for machine x: `prepare` runs on a hidden copy of the board (g, with y = the copy of x), may set
   * the copy up, and returns the change itself. With `asIs` the sheet before is the live machine's own
   * (machineSheet(x)); otherwise it is read from the copy after the set-up. Cached per board state.
   */
  private offer(x: MachineX, key: string, prepare: (g: Game, y: MachineX) => () => void, asIs: boolean): SheetOffer | null {
    if (this.offerRev !== this.rev) { this.offerCache.clear(); this.offerRev = this.rev; }
    const k = x.id + '|' + key;
    const hit = this.offerCache.get(k);
    if (hit !== undefined) return hit;
    let out: SheetOffer | null = null;
    try {
      const g = this.scratch();
      const y = g.machines[this.machines.indexOf(x)];
      const change = prepare(g, y);
      const before = asIs ? this.machineSheet(x) : g.machineSheet(y);
      change();
      out = { before, after: g.machineSheet(y) };
    } catch {
      out = null; // a screen asks: it gets no offer rather than an exception (the copy is thrown away either way)
    }
    this.offerCache.set(k, out);
    return out;
  }

  private buildSheet(x: MachineX): MachineSheet {
    const tree = !x.legacy;
    const mods = x.mods ?? this.mods;
    const gold = this.machineGold(x);
    const sections: SheetSection[] = [];

    // ---- the machine itself
    const ml: StatLine[] = [];
    let used = 0;
    for (let i = 0; i < x.items.length; i++) if (x.items[i] !== null) used++;
    if (tree) {
      const lm = this.levelMul(x);
      ml.push(
        sl('level', 'Level', x.level, String(x.level), 'higher'),
        sl('points', 'Mastery points', x.points, String(x.points), 'higher', `One for every level up to level ${levelCap(x.worldAge)} in this age.`),
        sl('pointsLeft', 'Points free', x.pointsLeft, String(x.pointsLeft), 'none'),
        sl('overdrive', 'Overdrive levels', x.overdrive, String(x.overdrive), 'higher', 'Levels past the cap of the age: power now, their points when the next age begins.'),
        sl('levelMul', 'Level bonus', lm, 'x' + big(lm), 'higher', 'On the damage of every weapon and on salvage payouts.'),
      );
      const fr = MASTERY_RULES.focus;
      if (fr && x.modules.length === 1) {
        const spare = Math.max(0, x.pointsLeft);
        const v = fr.pctPerPoint / 100 * spare;
        ml.push(sl('focus', 'Focus', v, `+${fmtNum(v * 100)}% (${spare} spare point${spare === 1 ? '' : 's'})`, 'higher',
          `One mastery only: +${fmtNum(fr.pctPerPoint)}% for every point not spent, where the level bonus counts. A second mastery ends it.`));
      }
    }
    ml.push(sl('gold', 'Gold invested', gold, big(gold), 'none'));
    if (tree) {
      ml.push(
        sl('slots', 'Item slots', x.itemSlots, String(x.itemSlots), 'higher'),
        sl('slotsFree', 'Free item slots', x.itemSlots - used, String(x.itemSlots - used), 'none'),
      );
    }
    // what its items (and the board's modifiers) do for the whole machine: shown when there is something to show
    if (mods.gold !== 1) ml.push(sl('killGold', 'Gold from its kills', mods.gold, 'x' + fmtNum(mods.gold), 'higher'));
    if (mods.xp !== 1) ml.push(sl('killXp', 'Experience from its kills', mods.xp, 'x' + fmtNum(mods.xp), 'higher'));
    if (tree) {
      const price = mods.cost * heirloomMul(this.meta);
      if (price !== 1) ml.push(sl('levelCost', 'Level price', price, 'x' + fmtNum(price), 'lower'));
    }
    if (mods.execute > 0) ml.push(sl('execute', 'Finishes enemies below', mods.execute, pc(mods.execute) + ' health', 'higher', 'Never bosses.'));
    if (mods.boom > 0) ml.push(sl('boom', 'Its kills explode for', mods.boom, pc(mods.boom) + ' of their health', 'higher'));
    if (mods.echo > 0) ml.push(sl('echo', 'Chance to fire twice', mods.echo, pc(mods.echo), 'higher'));
    const div = mods.dividend ?? 0;
    if (div > 0) {
      const pay = Math.round(x.spent * div);
      ml.push(sl('dividend', 'Pays after each wave', pay, big(pay) + ' gold', 'higher', `${pc(div)} of the gold spent on it.`));
    }
    sections.push({ id: 'machine', title: MASTERY_RULES.machine.name, lines: ml, effects: [] });

    // ---- one section per installed mastery, in install order
    for (let i = 0; i < x.modules.length; i++) sections.push(this.laneSection(x, x.modules[i], mods));

    if (tree) {
      // ---- items, slot by slot
      const ie: SheetEffect[] = [];
      for (let i = 0; i < x.items.length; i++) {
        const id = x.items[i];
        const def = id !== null ? ITEM_BY_ID.get(id) : undefined;
        if (!def) continue;
        let copy = 1;
        for (let k = 0; k < i; k++) if (x.items[k] === id) copy++;
        const idle = def.mastery !== undefined && !this.moduleOf(x, def.mastery);
        ie.push({
          id: 'item:' + def.id + (copy > 1 ? '#' + copy : ''), name: def.name, source: 'item',
          text: idle ? `${def.line} Does nothing yet: this machine has no ${TREE.lane[def.mastery as TowerId].title}.` : def.line,
        });
      }
      sections.push({ id: 'items', title: 'Items', lines: [], effects: ie });

      // ---- the combination nodes it owns; the section carries the pair's name when the machine runs a pair
      const se: SheetEffect[] = [];
      for (const id of x.nodes) {
        const n = TREE.nodes[id];
        if (n.kind === 'synergy') se.push({ id, name: n.name, text: n.line, source: 'synergy' });
      }
      let title = 'Couplings';
      if (x.modules.length === 2) {
        const a = x.modules[0].type, b = x.modules[1].type;
        const pair = PAIRS.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));
        if (pair) title = pair.name;
      }
      sections.push({ id: 'synergies', title, lines: [], effects: se });
    }

    // ---- the headline: three to five figures
    const head: StatLine[] = [];
    let sum = 0, weapons = 0, reach = 0, hits = 0, field = false;
    let rig: TowerX | null = null, cmd: TowerX | null = null;
    for (let i = 0; i < x.modules.length; i++) {
      const t = x.modules[i];
      if (t.type === 'treasury') { rig = rig ?? t; continue; }
      if (t.type === 'rally') { cmd = cmd ?? t; continue; }
      weapons++;
      sum += this.standingDps(t);
      if (t.s.range > reach) reach = t.s.range;
      const h = this.hitsPerShot(t);
      if (h === Infinity) field = true; else if (h > hits) hits = h;
    }
    if (weapons > 0) {
      head.push(
        sl('dps', 'Damage per second', sum, big(sum), 'higher', weapons > 1 ? 'All its weapons on one enemy.' : 'On one enemy.'),
        sl('targets', 'Enemies at once', field ? 1e9 : hits, field ? 'a whole field' : 'up to ' + hits, 'higher', 'The most one shot, blast or pulse of it can hurt at full strength.'),
        sl('range', 'Reach', reach, tiles(reach), 'higher'),
      );
    }
    if (rig) {
      const gpm = this.goldPerMinute(rig);
      if (gpm > 0) head.push(sl('gold', 'Gold per minute', gpm, big(gpm), 'higher'));
    }
    if (cmd) head.push(sl('boost', 'Boost given', cmd.s.buffDmg, '+' + pc(cmd.s.buffDmg) + ' damage', 'higher'));
    if (tree) {
      head.unshift(sl('level', 'Level', x.level, String(x.level), 'higher'));
      if (head.length < 3) head.push(sl('pointsLeft', 'Points free', x.pointsLeft, String(x.pointsLeft), 'none'));
      if (head.length < 3) head.push(sl('slots', 'Item slots', x.itemSlots, String(x.itemSlots), 'higher'));
    } else if (head.length < 3) head.push(sl('gold', 'Gold invested', gold, big(gold), 'none'));
    return { headline: head, sections, items: x.items.slice() };
  }

  /** Gold a salvage rig pays per minute by its timer: payouts x the share paid as gold. 0 without a timer (Harvest). */
  private goldPerMinute(t: TowerX): number {
    return t.s.rate > 0 ? t.s.income * t.s.rate * 60 * payoutSplit(t).gold : 0;
  }

  /** The sheet section of one module: its real numbers, then what it does (core grades, tiers). */
  private laneSection(x: MachineX, t: TowerX, mods: Mods): SheetSection {
    const s = t.s;
    const L: StatLine[] = [];
    const dps = this.standingDps(t);
    const add = this.dpsKnown(t) ? '' : ' Its abilities add to this.';
    const crit = (): void => {
      L.push(sl('crit', 'Crit chance', s.crit, pc(s.crit), 'higher'), sl('critMul', 'Crit damage', mods.critMul, 'x' + fmtNum(mods.critMul), 'higher'));
    };
    const soft = s.falloff ?? SPLASH_SOFTCAP;
    switch (t.type) {
      case 'shooter':
        L.push(
          sl('dps', 'Damage per second', dps, big(dps), 'higher', 'On one enemy.' + add),
          sl('damage', 'Damage per shot', s.dmg, big(s.dmg), 'higher'),
          sl('rate', 'Shots per second', s.rate, fmtNum(s.rate) + '/s', 'higher'),
          sl('range', 'Range', s.range, tiles(s.range), 'higher'),
          sl('targets', 'Enemies per shot', 1 + s.multi, String(1 + s.multi), 'higher'),
        );
        crit();
        break;
      case 'bombard':
        L.push(
          sl('dps', 'Damage per second', dps, big(dps), 'higher', 'On one enemy in the blast.' + add),
          sl('damage', 'Damage per blast', s.dmg, big(s.dmg), 'higher'),
          sl('rate', 'Shells per second', s.rate, fmtNum(s.rate) + '/s', 'higher'),
          sl('range', 'Range', s.range, tiles(s.range), 'higher'),
          sl('radius', 'Blast radius', s.radius, tiles(s.radius), 'higher'),
          sl('targets', 'Full damage to', soft, `up to ${soft} per blast`, 'higher', 'A bigger crowd shares the blast out.'),
        );
        if ((s.minRange ?? 0) > 0) L.push(sl('minRange', 'Dead zone', s.minRange as number, tiles(s.minRange as number), 'lower', 'It cannot hit closer than this.'));
        crit();
        break;
      case 'marksman':
        L.push(
          sl('dps', 'Damage per second', dps, big(dps), 'higher', 'On one enemy in the line.' + add),
          sl('damage', 'Damage per shot', s.dmg, big(s.dmg), 'higher'),
          sl('rate', 'Shots per second', s.rate, fmtNum(s.rate) + '/s', 'higher'),
          sl('range', 'Range', s.range, tiles(s.range), 'higher'),
          sl('width', 'Shot width', s.width, tiles(s.width), 'higher'),
          sl('targets', 'Full damage to', soft, `up to ${soft} per lane crossing`, 'higher', 'The shot goes through everything in its line; a bigger crowd shares it out.'),
        );
        crit();
        break;
      case 'storm': {
        const cap = shotCap(t);
        L.push(
          sl('dps', 'Damage per second', dps, big(dps), 'higher', 'On one enemy: the first strike.' + add),
          sl('damage', 'Damage per strike', s.dmg, big(s.dmg), 'higher'),
          sl('rate', 'Strikes per second', s.rate, fmtNum(s.rate) + '/s', 'higher'),
          sl('range', 'Range', s.range, tiles(s.range), 'higher'),
          sl('jumps', 'Jumps', s.chain, String(s.chain), 'higher'),
          sl('jump', 'Jump reach', s.jump ?? TESLA_JUMP, tiles(s.jump ?? TESLA_JUMP), 'higher'),
          sl('targets', 'Enemies per strike', cap, 'up to ' + cap, 'higher'),
        );
        crit();
        break;
      }
      case 'snare':
        L.push(
          sl('dps', 'Damage per second', dps, big(dps), 'higher', 'On one enemy in the field.' + add),
          sl('damage', 'Damage per pulse', s.dmg, big(s.dmg), 'higher'),
          sl('rate', 'Pulses per second', s.rate, fmtNum(s.rate) + '/s', 'higher'),
          sl('slow', 'Slow', s.slow, pc(s.slow), 'higher', 'Every enemy a pulse touches. Bosses feel half of it.'),
          sl('slowTime', 'Slow lasts', s.dur, secs(s.dur), 'higher'),
          sl('range', 'Field radius', s.range, tiles(s.range), 'higher'),
        );
        if (mods.t.snare.freeze > 0) L.push(sl('freeze', 'Freeze chance per enemy hit', mods.t.snare.freeze, pc(mods.t.snare.freeze), 'higher', 'Never bosses.'));
        crit();
        break;
      case 'plague':
        L.push(
          sl('dps', 'Damage per second', dps, big(dps), 'higher', 'What one enemy standing in its pools takes: the pool and the poison that clings.' + add),
          sl('damage', 'Poison per second', s.dmg, big(s.dmg), 'higher', 'Through armour.'),
          sl('rate', 'Pools per second', s.rate, fmtNum(s.rate) + '/s', 'higher'),
          sl('range', 'Range', s.range, tiles(s.range), 'higher'),
          sl('radius', 'Pool radius', s.radius, tiles(s.radius), 'higher'),
          sl('poolTime', 'Pool lasts', s.dur, secs(s.dur), 'higher'),
          sl('linger', 'Poison clings for', s.linger ?? POISON_LINGER, secs(s.linger ?? POISON_LINGER), 'higher'),
        );
        if (mods.t.plague.spread > 0) L.push(sl('spread', 'Poison spreads on death', mods.t.plague.spread, 'yes', 'higher'));
        break;
      case 'rally': {
        let boosted = 0;
        for (let i = 0; i < this.towers.length; i++) if (this.towers[i].boostSrc === t.id) boosted++;
        L.push(
          sl('boostDmg', 'Damage boost given', s.buffDmg, '+' + pc(s.buffDmg), 'higher'),
          sl('boostRate', 'Fire-rate boost given', s.buffRate, '+' + pc(s.buffRate), 'higher'),
          sl('range', 'Reach', s.range, tiles(s.range), 'higher'),
          sl('boosted', 'Weapons it boosts now', boosted, String(boosted), 'higher', 'Only the strongest boost counts on a weapon.'),
        );
        break;
      }
      case 'treasury': {
        const split = payoutSplit(t);
        L.push(sl('income', 'Payout', s.income, big(s.income) + ' gold', 'higher'));
        if (s.rate > 0) {
          const gpm = this.goldPerMinute(t);
          L.push(
            sl('period', 'Pays every', 1 / s.rate, secs(1 / s.rate), 'lower'),
            sl('gpm', 'Gold per minute', gpm, big(gpm), 'higher'),
          );
        }
        if (split.gold < 1) L.push(sl('toGold', 'Of a payout: paid as gold', split.gold, pc(split.gold), 'none'));
        if (split.mercenaries > 0) L.push(sl('toVolley', 'Of a payout: fired as a volley', split.mercenaries, pc(split.mercenaries), 'none'));
        if (split.xp > 0) L.push(sl('toXp', 'Of a payout: turned into experience', split.xp, pc(split.xp), 'none'));
        if (split.wonder > 0) L.push(sl('toPrototype', 'Of a payout: into the Prototype', split.wonder, pc(split.wonder), 'none'));
        L.push(sl('bounty', 'Kill gold on the whole board', s.bounty, '+' + pc(s.bounty), 'higher', 'The strongest rig on the board counts.'));
        break;
      }
    }

    // what it does that is not a number: its core grades, then its tiers path by path
    const effects: SheetEffect[] = [];
    if (!x.legacy) {
      for (const id of x.nodes) {
        const n = TREE.nodes[id];
        if (n.kind === 'core' && n.lane === t.type) effects.push({ id, name: n.name, text: n.line, source: 'core' });
      }
    }
    for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
      for (let k = 1; k <= t.paths[p]; k++) {
        const tid = tierAt(t.type, p, k);
        if (!tid) continue;
        const node = x.legacy ? undefined : TREE.nodes['tier:' + tid];
        const name = node ? node.name : TIERS[tid].name, line = node ? node.line : TIERS[tid].line;
        const nums = this.standingNumbers(t, p, k, tid);
        effects.push({ id: 'tier:' + tid, name, text: nums ? `${line} (${nums})` : line, source: 'tier' });
        // where the tier has a number (bounces 3, pierces 2, every 8th shot ...), it is a line of the sheet too
        const first = nums ? /\d[\d,]*(?:\.\d+)?/.exec(nums) : null;
        if (first) L.push(sl('tier:' + tid, name, parseFloat(first[0].replace(/,/g, '')), nums, 'none'));
      }
    }
    const lane = TREE.lane[t.type];
    return {
      id: t.type, mastery: t.type, lines: L, effects,
      title: x.legacy || !lane ? t.def.name : `${lane.title} ${numeral(t.grade ?? 0)}`,
    };
  }

  /**
   * The card numbers of tier k of path p as they stand on module t, in its real values: the template is filled
   * the way a card fills it (the module without the tier and the later tiers of its path, then the module's
   * cardVars), and every "old → new" part keeps only the new value. '' when the tier has no number line or a
   * placeholder cannot be filled. Changes the module for a moment and puts it back (as pickOffer does).
   */
  private standingNumbers(t: TowerX, p: PathIx, k: number, tid: TierId): string {
    const tpl = MASTERY_RULES.text[tid]?.card ?? TIERS[tid].cardNumbers;
    if (!tpl) return '';
    const own = t.paths[p], hk = t.hk, st = cloneStats(t.s);
    t.paths[p] = k - 1;
    t.hk = buildHooks(t);
    this.restat(t);
    const vars: Record<string, number> = {
      ...(cloneStats(t.s) as unknown as Record<string, number>), dps: this.standingDps(t), critMul: this.modsOf(t).critMul, wave: this.wave,
      wave_gold: this.wGold, n_towers: this.towers.length,
    };
    t.paths[p] = own;
    t.hk = hk;
    Object.assign(t.s, st);
    const cv = t.hk.cardVars;
    if (cv) for (let i = 0; i < cv.length; i++) cv[i](t, vars, this.ctx);
    const line = cardLine(tid, vars, tpl);
    return line.indexOf('?') >= 0 ? '' : standing(line);
  }

  cost(type: TowerId): number {
    return Math.round((TOWERS[type].cost * Math.pow(COPY_COST_GROWTH, this.owned[type]) + SKIP_PRICE[type]) * this.mods.cost);
  }

  isUnlocked(type: TowerId): boolean { return this.techLevel >= FAMILIES[type].unlockTech; }

  build(type: TowerId, c: number, r: number): Tower | null {
    if (!this.canBuild(c, r) || !this.isUnlocked(type)) return null;
    const price = this.cost(type);
    if (this.gold < price) return null;
    this.gold -= price;
    const def = TOWERS[type];
    const fam = FAMILIES[type];
    const age = fam.firstAge;
    const t: TowerX = {
      id: this.nextId++, type, def, c, r, x: c + 0.5, y: r + 0.5, lv: skippedLevels(type), tier: age, spent: price,
      mode: 'first', s: emptyStats(), angle: -Math.PI / 2, cd: 0, charge: 1, recoil: 0, buffed: false,
      kills: 0, dealt: 0, born: this.time, tierAt: -1, tiles: new Int32Array(0), aim: null, bd: 0, br: 0,
      age, form: formId(type, age), ageUps: 0, paths: [0, 0, 0], pendingPicks: fam.buildPick ? 1 : 0, lastPick: -1,
      lastPickWave: -1, advancedAt: -1, meter: -1, pips: 0, pipsMax: 0, marks: 0, link: -1,
      boostSrc: 0, coolRate: 1, payRate: 1, rangeAdd: 0, ascend: 1, patron: 1, chillSrc: null, borrow: 0,
      dynDmg: 1, dynRate: 1, dynDmgIn: 1, dynRateIn: 1, ab: new Float64Array(AB_SLOTS), hk: EMPTY_HOOKS as TowerHooks,
      trAt: new Float64Array(TRACER_SLOTS).fill(-1), sndAt: -1,
    };
    this.attach(this.placeMachine(t.id, c, r), t); // a legacy machine: this one module, bought with tracks
    this.stats.byTower[type].built++;
    this.recompute();
    if (type === 'treasury' && t.s.rate > 0) { t.cd = 1 / t.s.rate; t.charge = 0; } // first payout after one full period
    const bh = t.hk.built;
    if (bh) for (let k = 0; k < bh.length; k++) bh[k](t, this.ctx);
    this.fx.towerEvent(t, 'place');
    if (fam.buildPick) this.events.push({ kind: 'pick', towerId: t.id, reason: 'build' });
    return t;
  }

  private levelCost(t: Tower, track: Track, lv: number): number {
    const tr = t.def.tracks[track];
    return Math.round(tr.cost * Math.pow(tr.growth, lv) * this.mods.cost);
  }

  upgradeQuote(t: Tower, track: Track, count: number): UpgradeQuote {
    // a machine's module has no tracks: its power is its grade and the machine's level
    if (this.isModule(t)) return { levels: 0, cost: 0, maxed: true, needAdvance: false, leftInAge: 0 };
    const tr = t.def.tracks[track];
    const lv = t.lv[track];
    // Five-per-age rule (BUILD_PLAN 4.1, 4.2): before Future, count is clamped to the upgrades left in the age.
    const left = t.age < FUTURE ? Math.max(0, UPGRADES_PER_AGE - t.ageUps) : Infinity;
    if (lv >= tr.max) return { levels: 0, cost: 0, maxed: true, needAdvance: left === 0, leftInAge: left };
    if (left === 0) {
      // Overtime (fourth pass, lead's ruling): past the fifth upgrade of an age a tower may still buy single
      // levels, each at OVERTIME_MUL times the one before it relative to the normal price; x10 and Max stop here.
      if (count !== 1) return { levels: 0, cost: 0, maxed: false, needAdvance: true, leftInAge: 0 };
      const surcharge = Math.pow(OVERTIME_MUL, t.ageUps - UPGRADES_PER_AGE + 1);
      const c = Math.round(this.levelCost(t, track, lv) * surcharge);
      return { levels: c <= this.gold ? 1 : 0, cost: c, maxed: false, needAdvance: true, leftInAge: 0, overtime: true, surcharge };
    }
    const n = Math.min(Math.max(1, count), tr.max - lv, left);
    let levels = 0;
    let total = 0;
    for (let i = 0; i < n; i++) {
      const c = this.levelCost(t, track, lv + i);
      if (total + c > this.gold) break;
      total += c;
      levels++;
    }
    if (levels === 0) return { levels: 0, cost: this.levelCost(t, track, lv), maxed: false, needAdvance: false, leftInAge: left };
    return { levels, cost: total, maxed: false, needAdvance: false, leftInAge: left };
  }

  upgrade(t: Tower, track: Track, count: number): number {
    if (this.over || this.towers.indexOf(t as TowerX) < 0) return 0;
    const q = this.upgradeQuote(t, track, count);
    if (q.levels === 0) return 0;
    this.gold -= q.cost;
    t.spent += q.cost;
    t.lv[track] += q.levels;
    t.ageUps += q.levels;
    this.recompute();
    this.fx.towerEvent(t, 'upgrade');
    return q.levels;
  }

  /** Gold in a machine: its own plus its modules' (sale and move prices are taken from it). */
  machineGold(m: Machine): number {
    if (!m.legacy) return m.spent; // its modules' `spent` are shares of it (sync)
    let v = m.spent;
    for (let i = 0; i < m.modules.length; i++) v += m.modules[i].spent;
    return v;
  }

  machineSellValue(m: Machine): number { return Math.floor(this.machineGold(m) * SELL_REFUND); }

  /** What selling t pays: the sale is its whole machine's (one module today, so the tower's own gold). */
  sellValue(t: Tower): number {
    const m = this.hostOf(t);
    return m ? this.machineSellValue(m) : Math.floor(t.spent * SELL_REFUND);
  }

  sell(t: Tower): number {
    const m = this.hostOf(t);
    return m ? this.sellMachine(m) : 0;
  }

  sellMachine(m: Machine): number {
    const x = m as MachineX;
    if (this.over || !this.onBoard(x)) return 0;
    const mods = x.modules;
    // every module's sold hooks; its ability zones go with it (pools stay and dry up as before)
    for (let i = 0; i < mods.length; i++) this.unplace(mods[i]);
    const v = this.machineSellValue(x);
    this.gold += v;
    for (let i = 0; i < x.items.length; i++) { const it = x.items[i]; if (it !== null) this.stash.push(it); } // its items come off
    for (let i = 0; i < mods.length; i++) {
      const t = mods[i];
      const k = this.towers.indexOf(t);
      if (k >= 0) this.towers.splice(k, 1);
      this.byId.delete(t.id);
      this.owned[t.type]--;
    }
    const k = this.machines.indexOf(x);
    if (k >= 0) this.machines.splice(k, 1);
    this.grid[x.r * COLS + x.c] = null;
    this.recompute();
    for (let i = 0; i < mods.length; i++) this.fx.towerEvent(mods[i], 'sell');
    if (!x.legacy) this.fx.machineEvent?.(x, 'sell');
    return v;
  }

  moveQuote(t: Tower, c: number, r: number): MoveQuote {
    const m = this.hostOf(t);
    if (m) return this.machineMoveQuote(m, c, r);
    const cost = Math.ceil(t.spent * MOVE_PRICE);
    return { ok: false, cost, afford: this.gold >= cost };
  }

  machineMoveQuote(m: Machine, c: number, r: number): MoveQuote {
    const ok = !this.over && this.onBoard(m) && (c !== m.c || r !== m.r) && this.canBuild(c, r);
    const cost = Math.ceil(this.machineGold(m) * MOVE_PRICE);
    return { ok, cost, afford: this.gold >= cost };
  }

  moveTower(t: Tower, c: number, r: number): boolean {
    const m = this.hostOf(t);
    return m ? this.moveMachine(m, c, r) : false;
  }

  moveMachine(m: Machine, c: number, r: number): boolean {
    const q = this.machineMoveQuote(m, c, r);
    if (!q.ok || !q.afford) return false;
    this.gold -= q.cost;
    const x = m as MachineX;
    for (let i = 0; i < x.modules.length; i++) this.unplace(x.modules[i]);
    this.grid[x.r * COLS + x.c] = null;
    this.setTile(x, c, r);
    this.replace([x]);
    if (!x.legacy) this.fx.machineEvent?.(x, 'move');
    return true;
  }

  swapQuote(a: Tower, b: Tower): MoveQuote {
    const ma = this.hostOf(a), mb = this.hostOf(b);
    if (ma && mb) return this.machineSwapQuote(ma, mb);
    const cost = Math.ceil(Math.min(a.spent, b.spent) * MOVE_PRICE);
    return { ok: false, cost, afford: this.gold >= cost };
  }

  machineSwapQuote(a: Machine, b: Machine): MoveQuote {
    const ok = !this.over && a !== b && this.onBoard(a) && this.onBoard(b);
    const cost = Math.ceil(Math.min(this.machineGold(a), this.machineGold(b)) * MOVE_PRICE);
    return { ok, cost, afford: this.gold >= cost };
  }

  swapTowers(a: Tower, b: Tower): boolean {
    const ma = this.hostOf(a), mb = this.hostOf(b);
    return ma && mb ? this.swapMachines(ma, mb) : false;
  }

  swapMachines(a: Machine, b: Machine): boolean {
    const q = this.machineSwapQuote(a, b);
    if (!q.ok || !q.afford) return false;
    this.gold -= q.cost;
    const x = a as MachineX, y = b as MachineX;
    for (let i = 0; i < x.modules.length; i++) this.unplace(x.modules[i]);
    for (let i = 0; i < y.modules.length; i++) this.unplace(y.modules[i]);
    const { c, r } = x;
    this.setTile(x, y.c, y.r);
    this.setTile(y, c, r);
    this.replace([x, y]);
    if (!x.legacy) this.fx.machineEvent?.(x, 'move');
    if (!y.legacy) this.fx.machineEvent?.(y, 'move');
    return true;
  }

  /** Puts machine m and all its modules on tile (c, r) and enters it in the grid (the old tile is the caller's). */
  private setTile(m: MachineX, c: number, r: number): void {
    m.c = c; m.r = r; m.x = c + 0.5; m.y = r + 0.5;
    for (let i = 0; i < m.modules.length; i++) {
      const t = m.modules[i];
      t.c = c; t.r = r; t.x = m.x; t.y = m.y;
    }
    this.grid[r * COLS + c] = m;
  }

  /** Before a move or a sale: what a module's tiers keep at its spot goes (pools stay and dry up). */
  private unplace(x: TowerX): void {
    const sh = x.hk.sold;
    if (sh) for (let k = 0; k < sh.length; k++) sh[k](x, this.ctx);
    for (const z of this.zones) if (z.src === x && z.kind !== 'pool') z.until = this.time;
  }

  /** After a move: stats and links again, the tiers' built hooks at the new spot, a short pause in firing. */
  private replace(list: MachineX[]): void {
    this.recompute();
    for (const m of list) {
      for (let i = 0; i < m.modules.length; i++) {
        const x = m.modules[i];
        const bh = x.hk.built;
        if (bh) for (let k = 0; k < bh.length; k++) bh[k](x, this.ctx);
        if (x.type !== 'treasury' && x.type !== 'rally') x.cd = Math.max(x.cd, MOVE_PAUSE);
        x.aim = null;
        this.fx.towerEvent(x, 'place');
      }
    }
  }

  modes(t: Tower): TargetMode[] {
    switch (t.type) {
      case 'shooter': case 'marksman': return ['first', 'strong', 'last'];
      case 'bombard': case 'plague': case 'storm': return ['first', 'strong', 'last', 'thickest'];
      case 'snare': return hasTier(t, LONG_THROW) ? ['first', 'strong', 'last', 'thickest'] : [];
      default: return [];
    }
  }

  setMode(t: Tower, mode: TargetMode): void { t.mode = mode; }

  dps(t: Tower): number {
    const x = t as TowerX;
    const dyn = (x.dynDmg ?? 1) * (x.dynRate ?? 1) * (x.dynDmgIn ?? 1) * (x.dynRateIn ?? 1);
    return this.standingDps(t) * dyn;
  }

  /** dps(t) without what builds up while it fights (Wind-Up, Crescendo ...): the figure of the character sheet. */
  private standingDps(t: Tower): number {
    const s = t.s;
    const m = this.modsOf(t as TowerX);
    const critF = 1 + Math.min(1, s.crit) * (m.critMul - 1);
    const echo = 1 + m.echo;
    switch (t.type) {
      case 'shooter': case 'bombard': case 'snare': case 'marksman': return s.dmg * s.rate * critF * echo;
      case 'storm': {
        // a lone target: the first strike, plus Rebound's spare jumps at 80% (storm.thunder.2)
        const rebound = hasTier(t, 'storm.thunder.2') ? 1 + 0.8 * Math.max(0, s.chain) : 1;
        return s.dmg * s.rate * critF * echo * rebound;
      }
      case 'plague': return s.dmg * 2;
      default: return 0;
    }
  }

  /** The modifier set that applies to tower t: its machine's own (its fitted items) or the board's. */
  private modsOf(t: TowerX | null): Mods {
    const h = t !== null ? t.host : undefined;
    return h && h.mods ? h.mods : this.mods;
  }

  hitsPerShot(t: Tower): number {
    const s = t.s;
    switch (t.type) {
      case 'shooter': return 1 + s.multi;
      case 'bombard': case 'marksman': return s.falloff ?? SPLASH_SOFTCAP;
      case 'storm': return shotCap(t as TowerX);
      case 'snare': case 'plague': return Infinity;
      default: return 0;
    }
  }

  /** dps(t) counts what the stats say; tiers whose hooks change a shot beyond them make it a guess. */
  dpsKnown(t: Tower): boolean {
    const m = FAMILY_MODULES[t.type];
    for (let p = 0; p < 3; p++) {
      for (let k = 0; k < t.paths[p] && k < m.paths[p].length; k++) {
        const impl = m.paths[p][k];
        if (t.type === 'storm' && (impl.id === 'storm.fork.1' || impl.id === 'storm.fork.3' || impl.id === 'storm.thunder.1')) continue;
        for (const key in impl.hooks) if (!DPS_SAFE.has(key)) return false;
      }
    }
    return true;
  }

  // =====================================================================================
  // Ages: the age step, picks, tech level, epic perks
  // =====================================================================================

  advanceQuote(t: Tower): AdvanceQuote {
    if (t.age >= FUTURE || this.isModule(t)) return { ready: false, toAge: -1, toForm: null, cost: 0, fullCost: 0, afford: false };
    const toAge = (t.age + 1) as AgeIx;
    const ready = t.ageUps >= UPGRADES_PER_AGE;
    // one age ahead of the world is the normal strong state; each age beyond that costs AHEAD_PRICE times more
    // (counted against the world of AHEAD_LEAD waves from now, so towers can step up before the world does)
    const ahead = Math.max(0, toAge - Math.max(this.worldAge, clockAgeOfWave(this.clock, this.wave + AHEAD_LEAD)) - 1);
    const fullCost = Math.round(ADVANCE_BASE[t.type] * Math.pow(ADVANCE_GROWTH, t.age) * Math.pow(AHEAD_PRICE, ahead) * this.mods.cost * heirloomMul(this.meta));
    const cost = Math.round(fullCost * ((t as TowerX).patron ?? 1));
    return { ready, toAge, toForm: formId(t.type, toAge), cost: ready ? cost : 0, fullCost: ready ? fullCost : 0, afford: ready && this.gold >= cost };
  }

  advance(t: Tower, path: PathIx | null): boolean {
    const x = t as TowerX;
    if (this.over || this.towers.indexOf(x) < 0) return false;
    const q = this.advanceQuote(t);
    if (!q.ready || !q.afford) return false;
    if (path !== null && !(path >= 0 && path <= 2 && t.paths[path] < FAMILIES[t.type].picks)) return false;
    this.gold -= q.cost;
    t.spent += q.cost;
    const from = t.age;
    t.age = q.toAge as AgeIx;
    t.form = formId(t.type, t.age);
    t.ageUps = 0;
    t.advancedAt = this.time;
    t.tier = t.age; t.tierAt = this.time; // deprecated mirrors
    t.lastPick = -1;
    t.pendingPicks++;
    this.recompute();
    const ah = x.hk.advanced;
    if (ah) for (let k = 0; k < ah.length; k++) ah[k](x, from, this.ctx);
    this.fx.towerEvent(t, 'advance'); // the advance sound is the shell's (a tap)
    if (path !== null) this.applyPick(x, path);
    else this.events.push({ kind: 'pick', towerId: t.id, reason: 'advance' });
    if (t.age > this.techLevel) this.raiseTech(t.age);
    return true;
  }

  pick(t: Tower, path: PathIx): boolean {
    const x = t as TowerX;
    if (this.over || this.towers.indexOf(x) < 0 || t.pendingPicks <= 0) return false;
    if (!(path >= 0 && path <= 2) || t.paths[path] >= FAMILIES[t.type].picks) return false;
    this.applyPick(x, path);
    return true;
  }

  canChangePick(t: Tower): boolean { return t.lastPick >= 0 && this.wave === t.lastPickWave; }

  changePick(t: Tower, path: PathIx): boolean {
    const x = t as TowerX;
    if (this.over || this.towers.indexOf(x) < 0 || !this.canChangePick(t)) return false;
    const from = t.lastPick as PathIx;
    if (path === from || !(path >= 0 && path <= 2) || t.paths[path] >= FAMILIES[t.type].picks) return false;
    t.paths[from]--;
    t.paths[path]++;
    t.lastPick = path;
    this.tierGained(x, path);
    return true;
  }

  /** Spends one banked pick on `path` (caller checked). */
  private applyPick(t: TowerX, path: PathIx): void {
    t.pendingPicks--;
    t.paths[path]++;
    t.lastPick = path;
    t.lastPickWave = this.wave;
    this.tierGained(t, path);
  }

  /** t just gained the next tier of `path` (pick or change): rebuild hooks, recompute, that tier's `picked`. */
  private tierGained(t: TowerX, path: PathIx): void {
    t.hk = buildHooks(t);
    this.recompute();
    const id = tierAt(t.type, path, t.paths[path]);
    if (id === LONG_THROW && t.mode === 'first') t.mode = 'thickest'; // Gather on "first" would do almost nothing
    if (id) {
      const ph = tierImpl(id).hooks.picked;
      if (ph) ph(t, this.ctx);
    }
    this.fx.towerEvent(t, 'pick'); // the pick sound is the shell's (a tap)
  }

  private raiseTech(age: AgeIx): void {
    while (this.techLevel < age) {
      this.techLevel = (this.techLevel + 1) as AgeIx;
      const unlocked = FAMILY_IDS.filter((f) => FAMILIES[f].unlockTech === this.techLevel);
      this.pendingEpic++;
      this.events.push({ kind: 'tech', age: this.techLevel, unlocked });
      this.events.push({ kind: 'epic', source: 'tech' });
      this.sfx(techLevelSound());
    }
  }

  /** The cards for t's next pick, with before/after numbers through a temporary change of the tower itself. */
  pickOffer(t: Tower, forAdvance: boolean): PickCard[] {
    const x = t as TowerX;
    const out: PickCard[] = [];
    const before: StatView = { ...cloneStats(x.s), dps: this.dps(x), dpsKnown: this.dpsKnown(x), hits: this.hitsPerShot(x) };
    const save = { age: x.age, paths: [x.paths[0], x.paths[1], x.paths[2]] as [number, number, number], hk: x.hk, s: cloneStats(x.s) };
    const advance = forAdvance && x.age < FUTURE;
    if (advance) x.age = (x.age + 1) as AgeIx;
    // the tower after the age step, before the tier: the card templates compute their own "after"
    this.restat(x);
    const base: StatView = { ...cloneStats(x.s), dps: this.dps(x) };
    for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
      const owned = save.paths[p];
      const id = owned < FAMILIES[x.type].picks ? tierAt(x.type, p, owned + 1) : null;
      let after: StatView = { ...base };
      let numbers = '';
      if (id) {
        x.paths[p] = owned + 1;
        x.hk = buildHooks(x);
        this.restat(x);
        after = { ...cloneStats(x.s), dps: this.dps(x), dpsKnown: this.dpsKnown(x), hits: this.hitsPerShot(x) };
        const vars: Record<string, number> = {
          ...(base as unknown as Record<string, number>), critMul: this.mods.critMul, wave: this.wave,
          wave_gold: this.wGold, n_towers: this.towers.length,
        };
        const cv = x.hk.cardVars;
        if (cv) for (let k = 0; k < cv.length; k++) cv[k](x, vars, this.ctx);
        numbers = cardLine(id, vars);
        x.paths[p] = owned;
      }
      out.push({ path: p, owned, tierId: id, numbers, before, after });
    }
    x.age = save.age;
    x.paths = save.paths;
    x.hk = save.hk;
    Object.assign(x.s, save.s);
    return out;
  }

  changeOffer(t: Tower): (PickCard & { kept: boolean })[] {
    const x = t as TowerX;
    if (!this.canChangePick(t)) return [];
    const last = t.lastPick as PathIx;
    const before: StatView = { ...cloneStats(x.s), dps: this.dps(x), dpsKnown: this.dpsKnown(x), hits: this.hitsPerShot(x) };
    const save = { paths: [x.paths[0], x.paths[1], x.paths[2]] as [number, number, number], hk: x.hk, s: cloneStats(x.s) };
    const out: (PickCard & { kept: boolean })[] = [];
    const picks = FAMILIES[x.type].picks;
    for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
      const owned = save.paths[p] - (p === last ? 1 : 0); // tiers on p once the last pick is taken back
      const id = owned < picks ? tierAt(x.type, p, owned + 1) : null;
      let after: StatView = { ...before };
      let numbers = '';
      if (id) {
        x.paths[0] = save.paths[0]; x.paths[1] = save.paths[1]; x.paths[2] = save.paths[2];
        x.paths[last]--;
        const vars: Record<string, number> = {};
        // card variables of the tower without the last pick, then the tower with p's tier
        x.hk = buildHooks(x);
        this.restat(x);
        Object.assign(vars, cloneStats(x.s) as unknown as Record<string, number>, {
          dps: this.dps(x), critMul: this.mods.critMul, wave: this.wave, wave_gold: this.wGold, n_towers: this.towers.length,
        });
        x.paths[p]++;
        x.hk = buildHooks(x);
        this.restat(x);
        after = { ...cloneStats(x.s), dps: this.dps(x), dpsKnown: this.dpsKnown(x), hits: this.hitsPerShot(x) };
        const cv = x.hk.cardVars;
        if (cv) for (let k = 0; k < cv.length; k++) cv[k](x, vars, this.ctx);
        numbers = cardLine(id, vars);
      }
      out.push({ path: p, owned, tierId: id, numbers, before, after: p === last ? { ...before } : after, kept: p === last });
    }
    x.paths = save.paths;
    x.hk = save.hk;
    Object.assign(x.s, save.s);
    return out;
  }

  boostInfo(t: Tower): BoostInfo {
    const x = t as TowerX;
    const notes: string[] = [];
    if (x.ascend > 1) notes.push('Ascend x' + (Math.round(x.ascend * 100) / 100));
    if (x.patron < 1) notes.push((this.isModule(t) ? 'Parts Depot: levels x' : 'Patron: age step x') + (Math.round(x.patron * 100) / 100));
    if (x.chillSrc) notes.push('Shared Chill');
    return { rallyId: x.boostSrc, dmg: x.bd, rate: x.br, rangeAdd: x.rangeAdd, cool: x.coolRate, pay: x.payRate, notes };
  }

  makeChampion(rally: Tower, towerId: number): boolean {
    const x = rally as TowerX;
    if (this.over || this.towers.indexOf(x) < 0 || x.type !== 'rally') return false;
    // a Command's Prime Unit is never its own machine (the design's ruling; rally.ts refuses it too)
    const named = this.byId.get(towerId);
    if (x.host && !x.host.legacy && (towerId === x.host.id || (named !== undefined && named.host === x.host))) return false;
    return makeChampion(x, towerId, this.ctx);
  }

  familyView(t: Tower): FamilyView {
    const tre = t.type === 'treasury';
    return {
      liveMul: t.type === 'rally' ? rallyLiveMul(t as TowerX) : 1,
      timerStopped: tre && payoutTimerStopped(t),
      payout: tre ? payoutSplit(t) : null,
      treasury: tre ? this.plainTreasury(t, treasuryView(t)) : null,
    };
  }

  /** A Treasury without payout tiers: its whole payout is gold, recorded by the core. */
  private plainTreasury(t: Tower, v: TreasuryPanelView): TreasuryPanelView {
    const ph = (t as TowerX).hk.payout;
    if (ph && ph.length !== (t as TowerX).hk.watchers) return v;
    const r = this.plainPay.get(t.id);
    if (!r) return v;
    v.last.amount = r.last; v.last.gold = r.last; v.last.jackpot = 1; v.last.kind = 1; // PK_GOLD
    v.total.gold = r.sum; v.total.payouts = r.n;
    return v;
  }

  epicChoices(): PerkDef[] {
    if (this.pendingEpic <= 0) return [];
    if (this.epicChoiceList) return this.epicChoiceList;
    const rnd = mulberry32((this.seed ^ 0x2545f491) + 104729 * (this.epicPicks + 1));
    const avail = (p: PerkDef) => !(p.needs && this.owned[p.needs] <= 0) && !(p.max !== undefined && (this.perks.get(p.id) ?? 0) >= p.max);
    const pool = PERKS.filter((p) => p.rarity === PICK_EPIC_RARITY && avail(p));
    const out: PerkDef[] = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    // every epic at its max: fill with rare perks so the pick is never empty
    if (out.length < 3) {
      const rare = PERKS.filter((p) => p.rarity === 1 && avail(p));
      while (out.length < 3 && rare.length) out.push(rare.splice(Math.floor(rnd() * rare.length), 1)[0]);
    }
    this.epicChoiceList = out;
    return out;
  }

  pickEpic(id: string): void {
    if (this.pendingEpic <= 0) return;
    const p = this.epicChoices().find((c) => c.id === id);
    if (!p) return;
    this.perks.set(id, (this.perks.get(id) ?? 0) + 1);
    if (p.instant === 'lives') { this.lives += REINFORCE_LIVES; this.maxLives += REINFORCE_LIVES; }
    this.pendingEpic--;
    this.epicPicks++;
    this.epicChoiceList = null;
    this.itemChoiceList = null;
    this.recompute();
  }

  takeEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // =====================================================================================
  // Run save and restore (a snapshot at the start of a wave; no enemies)
  // =====================================================================================

  /**
   * snapshot(): the run as it stood at the start of the current wave; null before the first wave. Plain JSON.
   * snapshot(true): the run as it stands NOW; null only when the run is over. The exact rule:
   *  - No wave on the board (before the first wave, or between waves): the save is this moment, nothing else.
   *  - A wave on the board: the save starts again with the OLDEST wave that is not resolved yet (Continue sends
   *    it again from its start, the later ones follow by the timer). Everything the run received since that wave
   *    was sent is taken back: gold (kill gold, bonuses, payouts, early-call bonuses) and the xp bar fall back by
   *    what they gained, never below zero; the run's statistics go back to that moment (builds counted stay);
   *    the gate gets back what it lost to leaks since then (strength added by an item stays).
   *    What cannot be taken back because it is no longer held (gold spent on machines, xp that became a level of
   *    the player and its pick) is saved as `owed`: after Continue, earnings pay it off before the run sees any
   *    of them. So a reload never pays a wave twice, however often it is repeated, and never costs a purchase,
   *    a level, an item or a pick.
   *  - Everything else is this moment: machines, levels, nodes, items, the stash, picks waiting, time, rng.
   */
  snapshot(now?: boolean): RunSave | null {
    if (!now) return this.save;
    if (this.over) return null;
    const sv = this.makeSave();
    const run = this.runs.length ? this.runs[0] : null;
    const led = run ? run.led : undefined;
    if (!run || !led) return sv;
    sv.wave = run.def.w;
    // of what was earned since, part went into an older debt: that debt stands again; the rest was credited
    const gCred = (this.stats.goldEarned - led.stats.goldEarned) - (led.goldDebt - this.goldDebt);
    const xCred = (this.xpTotal - led.xpTotal) - (led.xpDebt - this.xpDebt);
    sv.gold = Math.max(0, this.gold - gCred);
    sv.xp = Math.max(0, this.xp - xCred);
    const gOwed = led.goldDebt + Math.max(0, gCred - this.gold);
    const xOwed = led.xpDebt + Math.max(0, xCred - this.xp);
    if (gOwed > 0 || xOwed > 0) sv.owed = { gold: gOwed, xp: xOwed };
    sv.lives = this.lives + (this.livesLost - led.livesLost);
    const st = JSON.parse(JSON.stringify(led.stats)) as RunStats;
    for (const id of TOWER_ORDER) st.byTower[id].built = this.stats.byTower[id].built;
    sv.stats = st;
    return sv;
  }

  private makeSave(): RunSave {
    const towers: TowerSave[] = this.towers.map((t) => {
      const ts: TowerSave = {
        id: t.id, type: t.type, c: t.c, r: t.r, lv: [t.lv[0], t.lv[1], t.lv[2]], spent: t.spent, mode: t.mode,
        age: t.age, ageUps: t.ageUps, paths: [t.paths[0], t.paths[1], t.paths[2]], pendingPicks: t.pendingPicks,
        lastPick: t.lastPick, lastPickWave: t.lastPickWave, kills: t.kills, dealt: t.dealt, born: t.born,
        advancedAt: t.advancedAt, cd: t.cd, charge: t.charge, angle: t.angle, ab: Array.from(t.ab),
      };
      if (t.grade !== undefined) ts.grade = t.grade; // a machine's module
      return ts;
    });
    const machines: MachineSave[] = this.machines.map((m) => {
      const ms: MachineSave = {
        id: m.id, c: m.c, r: m.r, level: m.level, spent: m.spent, frame: m.frame, nodes: [...m.nodes],
        modules: m.modules.map((t) => t.id), main: m.main ? m.main.id : 0,
      };
      if (!m.legacy) { ms.legacy = false; ms.mode = m.mode; } // a legacy machine is saved as it was in stage 0
      if (m.items.some((it) => it !== null)) ms.items = m.items.slice();
      return ms;
    });
    const sv: RunSave = {
      v: RUN_SAVE_VERSION, seed: this.seed, rng: this.rs, meta: { ...this.meta }, wave: this.wave + 1,
      time: this.time, worldAge: this.worldAge, worldAgeAt: this.worldAgeAt, techLevel: this.techLevel,
      gold: this.gold, lives: this.lives, maxLives: this.maxLives,
      level: this.level, xp: this.xp, xpNext: this.xpNext, pendingPerks: this.pendingPerks, perkPicks: this.picks,
      perks: [...this.perks.entries()], pendingEpic: this.pendingEpic, epicPicks: this.epicPicks,
      nextId: this.nextId, effRate: this.effRate, stats: JSON.parse(JSON.stringify(this.stats)) as RunStats, towers,
      machines,
    };
    if (this.stash.length) sv.stash = this.stash.slice();
    if (this.epicLevels > 0) sv.epicLevels = this.epicLevels;
    if (this.goldDebt > 0 || this.xpDebt > 0) sv.owed = { gold: this.goldDebt, xp: this.xpDebt };
    return sv;
  }

  /**
   * A game from a RunSave: every tower back on its tile as it was, no enemies, not started, `wave` one below the
   * saved wave (start() sends it again). Null for anything that is not a valid save of this version (or of
   * version 1, the saves from before machines): the caller then starts a new run. The save's own
   * permanent-upgrade levels are used (opts.meta is ignored).
   */
  static fromSave(save: unknown, opts: GameOptions = {}): Game | null {
    try {
      if (!validSave(save)) return null;
      return Game.restore(save, opts, false);
    } catch {
      return null;
    }
  }

  /** fromSave without the checks: the caller vouches for the save (a checked one, or this game's own makeSave).
   *  `copy`: a hidden copy for offers; it takes over the wave figures from its original instead of measuring. */
  private static restore(sv: RunSave, opts: GameOptions, copy: boolean): Game {
    {
      const g = new Game({ ...opts, seed: sv.seed, meta: sv.meta });
      g.rs = sv.rng | 0;
      g.time = sv.time; g.wave = sv.wave - 1; g.worldAge = sv.worldAge as AgeIx; g.worldAgeAt = sv.worldAgeAt;
      g.techLevel = sv.techLevel as AgeIx; g.gold = sv.gold; g.lives = sv.lives; g.maxLives = sv.maxLives;
      g.level = sv.level; g.xp = sv.xp; g.xpNext = sv.xpNext; g.pendingPerks = sv.pendingPerks; g.picks = sv.perkPicks;
      g.perks = new Map(sv.perks); g.pendingEpic = sv.pendingEpic; g.epicPicks = sv.epicPicks;
      g.effRate = sv.effRate; g.stats = JSON.parse(JSON.stringify(sv.stats)) as RunStats; // its own: the save stays as it was
      g.nextId = sv.nextId;
      g.stash = (sv.stash ?? []).filter((id) => ITEM_BY_ID.has(id)); // an item this version does not know is dropped
      g.epicLevels = Math.min(EPIC_ITEM_LEVELS.length, sv.epicLevels ?? 0);
      g.goldDebt = sv.owed ? sv.owed.gold : 0;
      g.xpDebt = sv.owed ? sv.owed.xp : 0;
      for (const ts of sv.towers) {
        const t: TowerX = {
          id: ts.id, type: ts.type, def: TOWERS[ts.type], c: ts.c, r: ts.r, x: ts.c + 0.5, y: ts.r + 0.5,
          lv: [ts.lv[0], ts.lv[1], ts.lv[2]], tier: ts.age, spent: ts.spent, mode: ts.mode, s: emptyStats(), angle: ts.angle,
          cd: ts.cd, charge: ts.charge, recoil: 0, buffed: false, kills: ts.kills, dealt: ts.dealt, born: ts.born, tierAt: -1,
          tiles: new Int32Array(0), aim: null, bd: 0, br: 0, age: ts.age as AgeIx, form: formId(ts.type, ts.age as AgeIx),
          ageUps: ts.ageUps, paths: [ts.paths[0], ts.paths[1], ts.paths[2]], pendingPicks: ts.pendingPicks,
          lastPick: ts.lastPick as PathIx | -1, lastPickWave: ts.lastPickWave, advancedAt: ts.advancedAt, meter: -1, pips: 0, pipsMax: 0,
          marks: 0, link: -1, boostSrc: 0, coolRate: 1, payRate: 1, rangeAdd: 0, ascend: 1, patron: 1, chillSrc: null,
          borrow: 0, dynDmg: 1, dynRate: 1, dynDmgIn: 1, dynRateIn: 1, ab: Float64Array.from(ts.ab),
          hk: EMPTY_HOOKS as TowerHooks, trAt: new Float64Array(TRACER_SLOTS).fill(-1), sndAt: -1,
        };
        if (ts.grade !== undefined) t.grade = ts.grade;
        t.hk = buildHooks(t);
        g.towers.push(t);
        g.byId.set(t.id, t);
        g.owned[t.type]++;
      }
      // the machine layer: a version 2 save names it; in a version 1 save every tower is a legacy machine
      if (sv.v >= 2 && sv.machines) {
        for (const ms of sv.machines) {
          const m = g.placeMachine(ms.id, ms.c, ms.r);
          m.level = ms.level; m.spent = ms.spent; m.frame = ms.frame as AgeIx; m.nodes = ms.nodes.slice() as NodeId[];
          m.nodeAt = m.nodes.map(() => -Infinity); // bought before the save: outside the undo window
          if (ms.legacy === false) { m.legacy = false; m.mode = ms.mode ?? 'first'; }
          for (const id of ms.modules) {
            const t = g.byId.get(id) as TowerX;
            t.host = m;
            m.modules.push(t);
          }
          m.main = ms.main ? g.byId.get(ms.main) ?? null : null;
          // a tree machine: validSave replayed its nodes through the model and checked every module against
          // them; points, the main module and the gold shares follow from level, nodes and the world age
          g.sync(m);
          if (!m.legacy && ms.items) {
            // its items: unknown ones are dropped, and what no longer has a slot goes back into the stash
            for (let k = 0; k < ms.items.length; k++) {
              const id = ms.items[k];
              const def = id !== null ? ITEM_BY_ID.get(id) : undefined;
              if (!def || def.kind !== 'fit') continue;
              if (k < m.itemSlots) m.items[k] = def.id; else g.stash.push(def.id);
            }
          }
          if (!m.legacy) for (const t of m.modules) t.hk = buildHooks(t); // with the machine's synergy nodes
        }
      } else {
        for (const t of g.towers) {
          const m = g.placeMachine(t.id, t.c, t.r);
          t.host = m;
          m.modules.push(t);
          m.main = t;
        }
      }
      g.recompute();
      for (const t of g.towers) g.rearm(t);
      g.recompute();
      if (!copy) g.measureWave(g.waveDef(sv.wave));
      return g;
    }
  }

  /** A hidden copy of the whole board as it stands, for offers: the purchase is made on it for real. */
  private scratch(): Game {
    const sv = this.makeSave();
    Game.lent = this.path; // taken by the constructor that restore() calls first
    const g = Game.restore(sv, { clock: this.clock, waypoints: this.waypoints }, true);
    g.wHpPerGold = this.wHpPerGold; g.wXpPerGold = this.wXpPerGold; g.wGold = this.wGold;
    return g;
  }

  /** What a tower's tiers set up when they were gained (zones, meters) is set up again, in path order. */
  private rearm(t: TowerX): void {
    const bh = t.hk.built;
    if (bh) for (let k = 0; k < bh.length; k++) bh[k](t, this.ctx);
    for (let p = 0 as PathIx; p < 3; p = (p + 1) as PathIx) {
      for (let k = 1; k <= t.paths[p]; k++) {
        const id = tierAt(t.type, p, k);
        const ph = id ? tierImpl(id).hooks.picked : undefined;
        if (ph) ph(t, this.ctx);
      }
    }
  }

  /**
   * Test / bench helper (not part of GameApi; stage 1 installs modules through the tree): makes `t`, a tower
   * built by ANOTHER game, one more module of machine m, the way a second mastery will sit on a machine. It gets
   * a new id and the machine's tile, its tiers set up their state on this board as after a restore, and its
   * gold counts for the machine (machineGold). False if m is not on this board or t already is.
   */
  stackModule(m: Machine, t: Tower): boolean {
    const x = m as MachineX, y = t as TowerX;
    if (this.over || !this.onBoard(x) || this.towers.indexOf(y) >= 0) return false;
    y.id = this.nextId++;
    y.c = x.c; y.r = x.r; y.x = x.x; y.y = x.y;
    y.aim = null;
    this.attach(x, y);
    this.recompute();
    this.rearm(y);
    this.recompute();
    return true;
  }

  // =====================================================================================
  // Mods, derived stats, Rally boosts, auras
  // =====================================================================================

  private recompute(): void {
    this.dirty = false;
    const m = applyMeta(baseMods(), this.meta);
    for (const p of PERKS) {
      const n = this.perks.get(p.id);
      if (n && !p.instant) p.apply(m, n);
    }
    this.mods = m;
    this.rev++;
    // every machine's own set: the board's with its fitted items on top (none fitted: the board's itself)
    for (let i = 0; i < this.machines.length; i++) { const mc = this.machines[i]; if (!mc.legacy) this.machineMods(mc); }
    const ctx = this.ctx;
    const towers = this.towers;
    let bounty = 0, combat = 0, treSpent = 0, treInc = 0;
    for (const t of towers) {
      this.computeStats(t);
      if (t.type === 'treasury') { if (t.s.bounty > bounty) bounty = t.s.bounty; treSpent += t.spent; treInc += t.s.income * t.s.rate; } else combat += t.spent;
    }
    this.combatSpent = combat;
    this.treSecs = treInc > 0 ? treSpent / treInc : 0;
    this.bounty = bounty;
    // synergy nodes whose module follows a sibling's finished stats (a reach), before the Rally pass reads reaches
    for (const t of towers) if (t.hk.lateStats) this.lateStats(t);
    for (const t of towers) {
      t.bd = 0; t.br = 0; t.boostSrc = 0; t.coolRate = 1; t.payRate = 1; t.rangeAdd = 0; t.ascend = 1; t.patron = 1;
      t.chillSrc = null; t.borrow = 0; t.link = -1; t.marks &= ~RECV_MARKS;
    }
    this.toll.fill(1);
    // Rally boosts: strongest wins, they do not add up. Boost hooks may reshape what a Rally gives.
    // Only the Rally modules give: the pass walks receivers x Rallies (in board order, so ties fall as they
    // always did), not towers x towers (stage 0d; MASTERY_BUILD_PLAN 2.3).
    const bo = this.bo;
    const rallies = this.rallies;
    rallies.length = 0;
    for (let i = 0; i < towers.length; i++) if (towers[i].type === 'rally') rallies.push(towers[i]);
    const nr = rallies.length;
    for (let i = 0; nr > 0 && i < towers.length; i++) {
      const t = towers[i];
      const combat = t.type !== 'rally' && t.type !== 'treasury';
      for (let j = 0; j < nr; j++) {
        const b = rallies[j];
        if (b === t) continue;
        const dx = b.x - t.x, dy = b.y - t.y;
        const inRange = dx * dx + dy * dy <= b.s.range * b.s.range + 1e-6;
        const hooks = b.hk.boost;
        if (!hooks && !(inRange && combat)) continue;
        bo.dmg = inRange && combat ? b.s.buffDmg : 0;
        bo.rate = inRange && combat ? b.s.buffRate : 0;
        bo.rangeAdd = 0;
        if (hooks) for (let k = 0; k < hooks.length; k++) hooks[k](b, t, bo, inRange, ctx);
        if (bo.dmg > t.bd) { t.bd = bo.dmg; t.boostSrc = b.id; }
        if (bo.rate > t.br) { t.br = bo.rate; if (!t.boostSrc) t.boostSrc = b.id; }
        if (bo.rangeAdd > t.rangeAdd) t.rangeAdd = bo.rangeAdd;
      }
    }
    for (const t of towers) {
      const ah = t.hk.aura;
      if (ah) for (let k = 0; k < ah.length; k++) ah[k](t, ctx);
    }
    let anyCharge = false, anyClaim = false;
    const deathFams: FamilyModule[] = [];
    for (const t of towers) {
      this.finishStats(t);
      this.computeTiles(t);
      this.towerMarks(t);
      if (t.hk.listensDeaths) {
        const fm = FAMILY_MODULES[t.type];
        if (fm.onDeath && deathFams.indexOf(fm) < 0) deathFams.push(fm);
      }
      if (t.paths[2] >= 2 && hasTier(t, STATIC_CHARGE)) anyCharge = true;
      if (t.hk.flags & SYN_CHARGES) anyCharge = true;
      if (t.hk.claim) anyClaim = true;
    }
    this.anyClaim = anyClaim;
    this.deathFams = deathFams;
    this.anyCharge = anyCharge || towers.some((t) => (t.borrow & STORM_BIT) !== 0);
  }

  /** A machine's own modifier set from the board's and its fitted items (config.ts ITEM_EFFECTS); null when it
   *  carries none. Reuses the machine's object. */
  private machineMods(mc: MachineX): void {
    const items = mc.items;
    let any = false;
    for (let i = 0; i < items.length; i++) if (items[i] !== null) { any = true; break; }
    if (!any) { mc.mods = null; return; }
    const mm = copyMods(mc.mods ?? baseMods(), this.mods);
    for (let i = 0; i < items.length; i++) {
      const id = items[i];
      if (id === null || items.indexOf(id) !== i) continue; // every item once, with its count
      let n = 0;
      for (let k = i; k < items.length; k++) if (items[k] === id) n++;
      const def = ITEM_BY_ID.get(id);
      const fx = def ? itemEffect(def) : null;
      if (def && fx) fx(mm, def.numbers, n);
    }
    mc.mods = mm;
  }

  /** Stats of one tower from scratch: base and levels, age step, perks and meta, then its stats hooks. */
  private computeStats(t: TowerX): void {
    if (t.grade !== undefined && t.host && !t.host.legacy) { this.moduleStats(t); this.statsHooks(t); return; }
    const b = t.def.base;
    const st = TRACK_STEP[t.type];
    const m = this.mods;
    const tm = m.t[t.type];
    const v = (i: 0 | 1 | 2) => (st[i].mode === 'mul' ? Math.pow(1 + st[i].step, t.lv[i]) : st[i].step * t.lv[i]);
    const steps = t.age; // power step per age from Stone, whatever the family's first age (power bands)
    const ageDmg = steps > 0 ? Math.pow(ageDmgStep(t.type), steps) : 1;
    const s = t.s;
    s.dmg = b.dmg * ageDmg * m.dmg * tm.dmg;
    s.rate = b.rate * m.rate;
    s.range = b.range * m.range;
    s.crit = m.crit;
    s.radius = b.radius * tm.radius;
    s.slow = b.slow + tm.slow;
    s.dur = b.dur;
    s.chain = b.chain + tm.chain;
    s.width = b.width * tm.width;
    s.multi = 0;
    s.buffDmg = 0; s.buffRate = 0; s.income = 0; s.bounty = 0;
    s.minRange = 0; s.bigFirst = 0; s.falloff = SPLASH_SOFTCAP; s.linger = POISON_LINGER; s.jump = TESLA_JUMP;
    switch (t.type) {
      case 'shooter': s.dmg *= v(0); s.rate *= v(1); s.crit += v(2); s.multi = tm.multi; break;
      case 'bombard': s.dmg *= v(0); s.rate *= v(1); s.radius *= v(2); break;
      case 'snare': s.dmg *= v(0); s.rate *= v(1); s.slow += v(2); break;
      case 'storm': s.dmg *= v(0); s.rate *= v(1); s.chain += v(2); break;
      case 'marksman': s.dmg *= v(0); s.rate *= v(1); s.width *= v(2); break;
      case 'plague': s.dmg *= v(0); s.rate *= v(1); s.radius *= v(2); break;
      case 'rally': {
        const p = steps > 0 ? Math.pow(AGE_STEP.rallyBoost, steps) : 1;
        s.dmg = 0; s.rate = 0; s.crit = 0;
        s.buffDmg = (b.buffDmg + v(0)) * p * tm.power;
        s.buffRate = (b.buffRate + v(1)) * p * tm.power;
        s.range *= v(2);
        break;
      }
      case 'treasury': {
        const p = steps > 0 ? Math.pow(AGE_STEP.treasuryIncome, steps) : 1;
        s.dmg = 0; s.crit = 0; s.range = 0;
        s.income = b.income * v(0) * p * tm.income;
        s.rate = b.rate * v(1);
        s.bounty = v(2);
        break;
      }
    }
    this.statsHooks(t);
  }

  /** The tower's own stats hooks, then the clamps (the end of computeStats for towers and modules alike). */
  private statsHooks(t: TowerX): void {
    const s = t.s;
    const sh = t.hk.stats;
    if (sh) for (let k = 0; k < sh.length; k++) sh[k](t, s, this.ctx);
    s.crit = Math.min(1, s.crit);
    s.slow = Math.min(MAX_SLOW, s.slow);
    s.chain = Math.round(s.chain);
    if (s.multi > MAX_MULTI) s.multi = MAX_MULTI;
  }

  /**
   * Base stats of a machine's module (stage 1): the family's tower without tracks. Every power knob is read
   * from the rules here, at stats time (the balance tools change them between runs):
   *  - core grade g: the old age step of the family ^ (g x rules.gradeStepExp; missing = 1) on what age steps
   *    multiply (weapon damage; Salvage income; Command boost), so grade g is the power band of the old age g;
   *    grade 0 is the family's plain base for every family (see MASTERY_GRADES in config.ts for the late ones);
   *  - the machine's level: x (1 + rules.perLevel.damagePct / 100) ^ level, overdrive levels included, on weapon
   *    damage and Salvage payouts; never on a Command's boost or a Cryo's slow;
   *  - what the tracks used to give besides damage: the per-grade table MASTERY_GRADES (MASTERY.md 4.4).
   * Perks and permanent upgrades apply as to a tower.
   */
  private moduleStats(t: TowerX): void {
    const b = t.def.base;
    const host = t.host as MachineX;
    const m = host.mods ?? this.mods; // its fitted items work for this machine only
    const tm = m.t[t.type];
    const G = MASTERY_GRADES[t.type];
    const g = t.grade as number;
    const e = g * (MASTERY_RULES.gradeStepExp ?? 1);
    const lvl = this.levelMul(host) * this.focusMul(host);
    const s = t.s;
    s.dmg = b.dmg * (e > 0 ? Math.pow(ageDmgStep(t.type), e) : 1) * lvl * m.dmg * tm.dmg;
    s.rate = b.rate * m.rate * (G.rate ? G.rate[g] : 1);
    s.range = b.range * m.range;
    s.crit = m.crit + (G.crit ? G.crit[g] : 0);
    s.radius = b.radius * tm.radius * (G.radius ? G.radius[g] : 1);
    s.slow = (G.slow ? G.slow[g] : b.slow) + tm.slow;
    s.dur = b.dur;
    s.chain = b.chain + tm.chain + (G.chain ? G.chain[g] : 0);
    s.width = b.width * tm.width * (G.width ? G.width[g] : 1);
    s.multi = t.type === 'shooter' ? tm.multi : 0;
    s.buffDmg = 0; s.buffRate = 0; s.income = 0; s.bounty = 0;
    s.minRange = 0; s.bigFirst = 0; s.falloff = SPLASH_SOFTCAP; s.linger = POISON_LINGER; s.jump = TESLA_JUMP;
    if (t.type === 'rally') {
      const p = e > 0 ? Math.pow(AGE_STEP.rallyBoost, e) : 1;
      s.dmg = 0; s.rate = 0; s.crit = 0;
      s.buffDmg = (G.buffDmg ? G.buffDmg[g] : b.buffDmg) * p * tm.power;
      s.buffRate = (G.buffRate ? G.buffRate[g] : b.buffRate) * p * tm.power;
      s.range = (G.range ? G.range[g] : b.range) * m.range;
    } else if (t.type === 'treasury') {
      const p = e > 0 ? Math.pow(AGE_STEP.treasuryIncome, e) : 1;
      s.dmg = 0; s.crit = 0; s.range = 0;
      s.income = (G.income ?? b.income) * p * lvl * tm.income;
      s.rate = b.rate / (G.period ? G.period[g] : 1);
      s.bounty = G.bounty ? G.bounty[g] : 0;
    }
  }

  /** Received effects multiplied in: Rally boost, Ascend, Cool Heads, Paymaster, Lookout. */
  private finishStats(t: TowerX): void {
    const s = t.s;
    t.buffed = t.bd > 0 || t.br > 0;
    // no stack of received boosts multiplies a tower's damage by more than BOOST_CAP (lead's ruling): the
    // static part here, the received dynamic part (dynDmgIn, written at 4 Hz) limited per hit through inCap
    const cap = t.marks & TM_CHAMPION ? BOOST_CAP_CHAMPION : BOOST_CAP;
    const recv = Math.min(cap, (1 + t.bd) * t.ascend);
    s.dmg *= recv;
    t.inCap = cap / recv;
    s.rate *= (1 + t.br) * t.coolRate * t.payRate;
    s.range += t.rangeAdd;
  }

  /** One tower's stats again with the received effects of the last recompute (pickOffer). */
  private restat(t: TowerX): void {
    this.computeStats(t);
    if (t.hk.lateStats) this.lateStats(t);
    this.finishStats(t);
  }

  /** The lateStats hooks of t (synergy nodes): its stats may follow those of its machine's other modules. */
  private lateStats(t: TowerX): void {
    const lh = t.hk.lateStats;
    if (lh) for (let k = 0; k < lh.length; k++) lh[k](t, t.s, this.ctx);
  }

  private towerMarks(t: TowerX): void {
    let m = t.marks & ~(TM_PICK | TM_SHOWPIECE);
    if (t.pendingPicks > 0) m |= TM_PICK;
    const full = FAMILIES[t.type].picks;
    if (t.paths[0] >= full || t.paths[1] >= full || t.paths[2] >= full) m |= TM_SHOWPIECE;
    t.marks = m;
  }

  /** Lane tiles that touch t's range (allocation-free once the tower has its buffer). */
  private computeTiles(t: TowerX): void {
    const r = t.s.range;
    const lane = this.laneTiles;
    let buf = t.tiles;
    if (buf.buffer.byteLength < lane.length * 4) buf = new Int32Array(lane.length);
    const full = new Int32Array(buf.buffer, 0, lane.length);
    let n = 0;
    if (r > 0) {
      for (let k = 0; k < lane.length; k++) {
        const i = lane[k];
        const c = i % COLS, rr = (i / COLS) | 0;
        const nx = Math.max(c, Math.min(t.x, c + 1)) - t.x;
        const ny = Math.max(rr, Math.min(t.y, rr + 1)) - t.y;
        if (nx * nx + ny * ny <= r * r) full[n++] = i;
      }
    }
    t.tiles = n === t.tiles.length && t.tiles.buffer === full.buffer ? t.tiles : full.subarray(0, n);
  }

  // =====================================================================================
  // Waves and the world clock
  // =====================================================================================

  private waveDef(w: number): WaveDef {
    let d = this.waveCache.get(w);
    if (!d) {
      d = makeWaveFor(w, this.clock);
      this.waveCache.set(w, d);
      if (this.waveCache.size > 8) this.waveCache.delete(this.waveCache.keys().next().value as number);
    }
    return d;
  }

  nextWave(): WaveDef { return this.waveDef(this.wave + 1); }

  start(): void {
    if (this.started || this.over) return;
    this.started = true;
    this.sendWave();
  }

  callBonus(): number {
    if (!this.started || this.over || !this.canCall) return 0;
    const frac = Math.max(0, Math.min(1, this.nextWaveIn / this.countdownFull));
    return Math.round(this.nextWave().gold * this.mods.gold * CALL_BONUS * frac);
  }

  callWave(): number {
    if (this.over) return 0;
    if (!this.started) { this.start(); return 0; }
    if (!this.canCall) return 0;
    const bonus = this.callBonus();
    if (bonus > 0) {
      this.addGold(bonus);
      this.sfx('bonus');
      this.fx.text(COLS / 2, 0.8, '+' + fmt(bonus) + ' early', 'gold');
    }
    this.sendWave();
    for (const t of this.towers) {
      const wh = t.hk.waveCall;
      if (wh) for (let k = 0; k < wh.length; k++) wh[k](t, this.wave, this.ctx);
    }
    return bonus;
  }

  private sendWave(): void {
    this.save = this.makeSave();
    this.wave++;
    const def = this.waveDef(this.wave);
    // keeps worldAge in step when a test or tool sets `wave` directly
    const wa = clockAgeOfWave(this.clock, this.wave);
    if (wa > this.worldAge) { this.worldAge = wa; this.worldAgeAt = this.time; this.reframe(); }
    this.runs.push({
      def, i: 0, t: 0, left: def.spawns.length, cleared: false,
      led: { stats: this.save.stats, xpTotal: this.xpTotal, livesLost: this.livesLost, goldDebt: this.goldDebt, xpDebt: this.xpDebt },
    });
    this.rev++; // the wave's gold is in some card lines
    const last = def.spawns.length ? def.spawns[def.spawns.length - 1].t : 0;
    this.nextWaveIn = this.countdownFull = last + WAVE_GAP;
    this.measureWave(def);
    if (def.ageBoss) {
      this.events.push({ kind: 'ageBoss', age: wa, wave: this.wave });
      if (clockIsAgeBossWave(this.clock, this.wave) && wa === this.worldAge && wa < FUTURE) this.worldPending = this.wave;
    }
    this.sfx('wave');
    this.updateCanCall();
  }

  /** Health and xp per gold of the wave just sent (Mercenaries, Tuition), and its kill gold (Wonder). */
  private measureWave(def: WaveDef): void {
    let hp = 0, xp = 0;
    for (const s of def.spawns) {
      const d = ENEMIES[s.type];
      hp += d.hp * (s.ageBoss ? AGE_BOSS.hp : 1) * (d.boss ? (this.mm ? machineHp(def.w, true) / machineHp(def.w) : bossHpMul(def.w)) : 1) + (d.split > 0 ? d.hp * SPLIT_SHARE : 0);
      xp += d.xp + d.split * ENEMIES.mite.xp;
    }
    hp *= (this.mm ? machineHp(def.w) : hpScale(def.w)) * def.hpMul;
    xp *= xpScale(def.w);
    const g = Math.max(1e-9, def.gold);
    // Hired hp is worth at most HIRE_VALUE x ratio of the gold that hired it in kill gold (Mercenaries 1.0, Private
    // Army 1.5, and only for kills the other towers would not have made: a wave never pays more than its gold).
    // The binding limit is normally the board peg in hpPerGold() (CONVERT_PAR), which follows what towers deal.
    this.wHpPerGold = (hp / g) * HIRE_VALUE;
    this.wXpPerGold = (xp / g) * TUITION_VALUE;
    this.wGold = def.gold * this.mods.gold;
  }

  private updateCanCall(): void {
    let spawning = 0;
    for (const r of this.runs) if (r.i < r.def.spawns.length) spawning++;
    this.canCall = this.started && !this.over && !this.worldPending && spawning < MAX_SPAWNING && this.enemies.length < MAX_LIVE;
  }

  private runDone(run: WaveRun): void {
    if (run.cleared || run.left > 0 || run.i < run.def.spawns.length) return;
    run.cleared = true;
    const base = run.def.gold * this.mods.gold * CLEAR_BONUS;
    // Interest on gold held, capped at twice the wave's kill gold (at least 100) so hoarding cannot snowball.
    const interest = Math.min(this.gold * this.mods.interest, Math.max(100, 2 * run.def.gold * this.mods.gold));
    const bonus = Math.round(base + interest);
    if (bonus > 0) {
      this.addGold(bonus);
      this.fx.text(COLS / 2, 1.4, 'WAVE ' + run.def.w + ' CLEAR +' + fmt(bonus), 'gold');
    }
    // Dividend Unit (item): a machine that carries one pays its share of the gold spent on it
    for (let i = 0; i < this.machines.length; i++) {
      const mc = this.machines[i];
      const share = mc.mods !== null ? mc.mods.dividend ?? 0 : 0;
      if (!(share > 0)) continue;
      const pay = Math.round(mc.spent * share);
      if (pay > 0) { this.addGold(pay); this.fx.text(mc.x, mc.y - 0.4, '+' + fmt(pay), 'gold'); }
    }
    for (const t of this.towers) {
      const wh = t.hk.waveClear;
      if (wh) for (let k = 0; k < wh.length; k++) wh[k](t, run.def.w, this.ctx);
    }
    if (this.worldPending && run.def.w === this.worldPending) this.advanceWorld();
  }

  /** Every machine's frame follows the world age. */
  private reframe(): void {
    let points = false;
    for (let i = 0; i < this.machines.length; i++) {
      const m = this.machines[i];
      const left = m.pointsLeft;
      m.frame = this.worldAge;
      if (!m.legacy) {
        // a machine's modules look like the frame; a higher level cap turns overdrive levels into points
        for (let k = 0; k < m.modules.length; k++) {
          const t = m.modules[k];
          t.age = lookAge(t.type, m.frame);
          t.form = formId(t.type, t.age);
        }
      }
      this.sync(m);
      if (m.pointsLeft !== left) points = true;
    }
    if (points) this.recompute(); // only machines with a tree gain points: the old game recomputes as it did
  }

  /** The age-boss wave is resolved: the board and the swarm move up one age (BUILD_PLAN 4.4). */
  private advanceWorld(): void {
    this.worldPending = 0;
    if (this.worldAge >= FUTURE) return;
    this.worldAge = (this.worldAge + 1) as AgeIx;
    this.worldAgeAt = this.time;
    this.reframe();
    this.fx.worldAge(this.worldAge, this.wave);
    this.events.push({ kind: 'worldAge', age: this.worldAge, wave: this.wave });
    this.sfx(worldAgeSound());
    if (this.nextWaveIn < WORLD_ADVANCE_GAP) this.nextWaveIn = this.countdownFull = WORLD_ADVANCE_GAP;
    this.updateCanCall();
  }

  // =====================================================================================
  // Perks and levels
  // =====================================================================================

  perkChoices(): PerkDef[] {
    if (this.pendingPerks <= 0) return [];
    if (this.choices) return this.choices;
    const rnd = mulberry32((this.seed ^ 0x5bd1e995) + 7919 * (this.picks + 1));
    const pool = PERKS.filter((p) => {
      if (p.needs && this.owned[p.needs] <= 0) return false;
      if (p.max !== undefined && (this.perks.get(p.id) ?? 0) >= p.max) return false;
      return true;
    });
    const out: PerkDef[] = [];
    while (out.length < 3 && pool.length) {
      let sum = 0;
      for (const p of pool) sum += RARITY[p.rarity].weight;
      let x = rnd() * sum;
      let k = 0;
      for (; k < pool.length - 1; k++) { x -= RARITY[pool[k].rarity].weight; if (x < 0) break; }
      out.push(pool[k]);
      pool.splice(k, 1);
    }
    this.choices = out;
    return out;
  }

  pickPerk(id: string): void {
    if (this.pendingPerks <= 0) return;
    const choices = this.perkChoices();
    const p = choices.find((c) => c.id === id);
    if (!p) return;
    this.perks.set(id, (this.perks.get(id) ?? 0) + 1);
    if (p.instant === 'lives') { this.lives += REINFORCE_LIVES; this.maxLives += REINFORCE_LIVES; }
    this.pendingPerks--;
    this.picks++;
    this.choices = null;
    this.itemChoiceList = null;
    this.recompute();
  }

  private addXp(v: number): void {
    this.xpTotal += v;
    if (this.xpDebt > 0) { const p = v < this.xpDebt ? v : this.xpDebt; this.xpDebt -= p; v -= p; } // snapshot(true): owed first
    this.xp += v;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = xpNeed(this.level);
      this.pendingPerks++;
      this.sfx('levelup');
    }
  }

  private addGold(v: number): void {
    this.stats.goldEarned += v;
    if (this.goldDebt > 0) { const p = v < this.goldDebt ? v : this.goldDebt; this.goldDebt -= p; v -= p; } // snapshot(true): owed first
    this.gold += v;
  }

  /**
   * Test / sandbox helper (not part of GameApi): puts one enemy of `type` on the lane at distance d with
   * lateral offset off, scaled as if it belonged to `wave`. It does not count towards any wave's clear bonus.
   */
  spawnAt(type: EnemyId, d: number, off = 0, wave = 1): Enemy {
    const def: WaveDef = { w: wave, theme: 'mixed', boss: false, groups: [], spawns: [], dur: 0, hpMul: 1, gold: 0 };
    const run: WaveRun = { def, i: 0, t: 0, left: 1, cleared: true };
    return this.spawnEnemy(type, run, d, off, false);
  }

  // =====================================================================================
  // Simulation step
  // =====================================================================================

  step(dt: number): void {
    if (this.over || !(dt > 0)) return;
    this.time += dt;
    this.stepNo++;
    this.textTokens = Math.min(4, this.textTokens + 12 * dt);
    this.hitTokens = Math.min(10, this.hitTokens + 40 * dt);
    this.strikeTokens = Math.min(STRIKES_PER_SEC, this.strikeTokens + STRIKES_PER_SEC * dt);
    this.effT += dt;
    if (this.effT >= 1) {
      const d = this.stats.dealt - this.stats.byTower.treasury.dealt;
      if (this.runs.length > 0) this.effRate += ((d - this.effLast) / this.effT - this.effRate) * 0.1;
      this.effLast = d;
      this.effT = 0;
    }
    this.freeShots = 0;

    // Performance safety: with HARD_CAP enemies alive, spawning and the wave timer hold until some die.
    // While it holds, the swarm shrugs off slows, freezes and pushes (see speedOf, statuses.ts), so the pile
    // either dies or walks to the exit and costs lives: the run always moves towards an end.
    const full = this.enemies.length >= HARD_CAP;
    this.full = full;
    if (this.started && !full) {
      if (this.worldPending) {
        // the wave after an age boss waits until the boss wave is resolved
        this.nextWaveIn = Math.max(0, this.nextWaveIn - dt);
      } else {
        this.nextWaveIn -= dt;
        // MACHINE MODE: the timer does not send the next wave while the road is crowded (config MACHINE.road);
        // the countdown then stands at 0 and callWave() still sends at once
        if (this.nextWaveIn <= 0) { if (this.mm && this.enemies.length > machineRoad(this.nextWave().spawns.length)) this.nextWaveIn = 0; else this.sendWave(); }
      }
    }
    if (!full) this.spawnStep(dt);
    this.moveEnemies(dt);
    if (this.over) return;
    this.bucket();
    this.healers(dt);
    this.towerStep(dt);
    for (let k = 0; k < STEP_FAMILIES.length; k++) {
      const m = STEP_FAMILIES[k];
      if (this.owned[m.family] > 0) m.stepFamily!(dt, this.ctx);
    }
    this.shellStep();
    this.zoneStep();
    this.processQueue();
    this.sweep();
    this.updateCanCall();
    if (this.dirty) this.recompute();
    if (this.stepKills >= MASS_KILL_MIN) {
      const snd = massKillSound(this.stepKills, AGE_IDS[this.worldAge]);
      if (snd) this.sfx(snd);
    }
    this.stepKills = 0;
  }

  private spawnStep(dt: number): void {
    for (let k = 0; k < this.runs.length; k++) {
      const run = this.runs[k];
      const sp = run.def.spawns;
      if (run.i >= sp.length) continue;
      run.t += dt;
      while (run.i < sp.length && sp[run.i].t <= run.t && this.enemies.length < HARD_CAP) {
        this.spawnEnemy(sp[run.i].type, run, 0, NaN, !!sp[run.i].ageBoss);
        run.i++;
      }
    }
  }

  private spawnEnemy(type: EnemyId, run: WaveRun, d: number, off: number, ageBoss: boolean): EnemyX {
    const def = ENEMIES[type];
    const w = run.def.w;
    let hp = this.mm
      ? def.hp * machineHp(w, def.boss) * run.def.hpMul * (ageBoss ? AGE_BOSS.hp : 1) // MACHINE MODE: its own health curves
      : def.hp * hpScale(w) * run.def.hpMul * (ageBoss ? AGE_BOSS.hp : 1) * (def.boss ? bossHpMul(w) : 1);
    let spd = 1, elite = false;
    if (!def.boss && off !== off && d === 0) { // spread inside a wave (wave spawns only: random offset, at the entrance)
      const sp = ENEMY_SPREAD;
      hp *= 1 - sp.hp / 2 + sp.hp * this.rnd();
      if (this.rnd() < sp.elite) { hp *= sp.eliteHp; elite = true; }
      spd = 1 - sp.speed / 2 + sp.speed * this.rnd();
    }
    const lane = Math.max(0, 0.4 - def.r);
    if (off !== off) off = (this.rnd() * 2 - 1) * lane;
    else off = Math.max(-lane, Math.min(lane, off));
    const age = clockAgeOfWave(this.clock, w);
    const e: EnemyX = {
      id: this.nextId++, type, def, wave: w, d, off, x: 0, y: 0, hx: 0, hy: 1, r: def.r,
      hp, maxHp: hp, shield: def.shield * hp, maxShield: def.shield * hp,
      armor: def.armor * (this.mm ? machineArmor(w) : armorScale(w)), // armour follows tower hits, not enemy health (config armorScale)
      speed: def.speed * speedScale(w) * spd, slow: 0, slowUntil: 0, frozenUntil: 0, poison: 0, poisonUntil: 0,
      flash: 0, alive: true, boss: def.boss, gold: def.gold * (this.mm ? machineGold(w, def.boss) * run.def.hpMul : goldScale(w)) * (ageBoss ? AGE_BOSS.gold : 1), xp: def.xp * xpScale(w) * (this.mm ? run.def.hpMul * machineXp(w) : 1),
      run, shieldAt: -99, healT: this.rnd() * 0.5, healN: 0, poisonSrc: null, lastSrc: null, mark: 0, ti: -1,
      age, walk: d, ageBoss, elite,
      // status and ability fields: set by resetStatuses() below
      slowSrc: 0, poisonSince: -1, burn: 0, burnUntil: 0, exposed: 0, exposedUntil: 0, cracked: 0, crackedUntil: 0,
      pushed: 0, pushAt: -99, gilded: 0, gildedUntil: 0, chargedUntil: 0, chargeSrc: 0, maxHp0: hp, stumbleUntil: 0,
      shakePaid: 0, pinAt: -99, eflags: 0, marks: 0, burnSrc: null,
      rangedUntil: 0, doseA: -99, doseB: -99, leached: 0, weighed: 0, // private marks of synergy nodes (src/abilities/synergies.ts)
    };
    St.resetStatuses(e);
    const p = this.path.at(d, off, this.pt);
    e.x = p.x; e.y = p.y; e.hx = p.hx; e.hy = p.hy;
    this.enemies.push(e);
    if (e.boss) {
      this.fx.spawn(e);
      this.sfx(ageBoss ? bossSpawnSound(AGE_IDS[age]) : 'boss_spawn');
      this.fx.shake(ageBoss ? 0.6 : 0.4);
    }
    return e;
  }

  private speedOf(e: EnemyX): number {
    // the capped swarm pushes through crowd control: slows count at half strength, freezes not at all (fourth pass)
    if (this.full) return e.speed * (this.time < e.slowUntil ? 1 - 0.5 * Math.min(e.slow, MAX_SLOW) : 1);
    if (this.time < e.frozenUntil) return 0;
    return e.speed * (this.time < e.slowUntil ? 1 - Math.min(e.slow, MAX_SLOW) : 1);
  }

  private moveEnemies(dt: number): void {
    const path = this.path;
    const pt = this.pt;
    const time = this.time;
    const list = this.enemies;
    const full = this.full;
    const fdec = dt / 0.12;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - fdec);
      // shields recharge 3 s after the last hit, never while Cracked
      if (e.maxShield > 0 && e.shield < e.maxShield && time - e.shieldAt > SHIELD_DELAY && !(time < e.crackedUntil && e.cracked > 0)) {
        e.shield = Math.min(e.maxShield, e.shield + e.maxShield * SHIELD_REGEN * dt);
      }
      if (e.poison > 0) {
        if (time < e.poisonUntil) {
          const ps = e.poisonSrc;
          if (ps && (ps.hk.preHit || ps.hk.hit || ps.borrow !== 0)) this.hurt(e, e.poison * dt, ps, F_PIERCE | F_QUIET | F_DOT);
          else this.dot(e, e.poison * dt, ps);
          if (!e.alive) continue;
        } else e.poison = 0;
      }
      if (e.burn > 0) {
        if (time < e.burnUntil) {
          this.dot(e, e.burn * dt, e.burnSrc);
          if (!e.alive) continue;
        } else e.burn = 0;
      }
      let step: number;
      if (time < e.stumbleUntil && !full && !e.boss) {
        // Delirium: walks backwards at its own speed, paid from the Shoved budget; stops when it is spent
        const m = Math.min(e.speed * dt, St.pushLeft(e), e.d);
        if (m > 0) { e.pushed += m; step = -m; } else { e.stumbleUntil = 0; step = this.speedOf(e) * dt; }
        e.walk += Math.abs(step);
      } else {
        step = this.speedOf(e) * dt;
        e.walk += step;
      }
      e.d += step;
      if (e.d >= path.len) { this.leak(e); if (this.over) return; continue; }
      path.at(e.d, e.off, pt);
      e.x = pt.x; e.y = pt.y; e.hx = pt.hx; e.hy = pt.hy;
      // status marks for drawing (same bits as statuses.statusMarks, inlined: this loop is the hottest); each
      // enemy is refreshed every other step, alternating halves of the list (at most one frame late)
      if (((i ^ this.stepNo) & 1) !== 0) continue;
      let mk = e.eflags & (EF_CARRIER_ | EF_MARKED_) ? (e.eflags & EF_CARRIER_ ? SM_CARRIER_ : 0) | (e.eflags & EF_MARKED_ ? SM_MARKED_ : 0) : 0;
      if (time < e.slowUntil) mk |= SM_SLOWED_;
      if (time < e.frozenUntil) mk |= SM_FROZEN_;
      if (e.poison > 0) mk |= SM_POISONED_;
      if (e.burn > 0) mk |= SM_BURNING_;
      if (time < e.exposedUntil) mk |= SM_EXPOSED_;
      if (time < e.crackedUntil && e.cracked > 0) mk |= SM_CRACKED_;
      if (e.pushed > 0) {
        if (time - e.pushAt < St.SHOVE_MARK) mk |= SM_SHOVED_;
        if (e.pushed >= St.pushBudget(e) - 1e-6) mk |= SM_SLIPPED_;
      }
      if (time < e.gildedUntil) mk |= SM_GILDED_;
      if (time < e.chargedUntil) mk |= SM_CHARGED_;
      if (e.maxHp < e.maxHp0) mk |= SM_WITHERED_;
      e.marks = mk;
    }
  }

  private leak(e: EnemyX): void {
    e.alive = false;
    e.run.left--;
    this.stats.leaked++;
    const lost = Math.min(this.lives, e.def.lives * (e.ageBoss ? AGE_BOSS.lives : 1));
    this.livesLost += lost;
    this.lives = Math.max(0, this.lives - e.def.lives * (e.ageBoss ? AGE_BOSS.lives : 1));
    this.fx.leak(e);
    this.sfx('leak');
    this.fx.shake(e.boss ? 0.6 : 0.15);
    this.runDone(e.run);
    if (this.lives <= 0) {
      this.over = true;
      this.canCall = false;
      this.nextWaveIn = Infinity;
      this.sfx('gameover');
    }
  }

  private bucket(): void {
    const start = this.bStart;
    const pos = this.bPos;
    start.fill(0);
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      let ti = -1;
      if (e.alive && e.x >= 0 && e.y >= 0 && e.x < COLS && e.y < ROWS) {
        ti = ((e.y | 0) * COLS + (e.x | 0));
        start[ti + 1]++;
      }
      e.ti = ti;
    }
    for (let i = 0; i < NT; i++) { start[i + 1] += start[i]; pos[i] = start[i]; }
    const items = this.bItems;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.ti >= 0) items[pos[e.ti]++] = e;
    }
  }

  /** Fills `out` with alive enemies within r of (x, y) (plus their radius if pad); returns the count. */
  private queryInto(x: number, y: number, r: number, pad: boolean, out: EnemyX[]): number {
    const ext = r + (pad ? 0.45 : 0);
    let c0 = Math.floor(x - ext), c1 = Math.floor(x + ext);
    let r0 = Math.floor(y - ext), r1 = Math.floor(y + ext);
    if (c0 < 0) c0 = 0; if (r0 < 0) r0 = 0;
    if (c1 >= COLS) c1 = COLS - 1; if (r1 >= ROWS) r1 = ROWS - 1;
    const start = this.bStart, items = this.bItems, blocked = this.path.blocked;
    let n = 0;
    for (let rr = r0; rr <= r1; rr++) {
      for (let c = c0; c <= c1; c++) {
        const ti = rr * COLS + c;
        if (!blocked[ti]) continue;
        for (let k = start[ti], end = start[ti + 1]; k < end; k++) {
          const e = items[k];
          if (!e.alive) continue;
          const dx = e.x - x, dy = e.y - y;
          const rad = pad ? r + e.r : r;
          if (dx * dx + dy * dy <= rad * rad) out[n++] = e;
        }
      }
    }
    return n;
  }

  /** Fills `out` with alive enemies within r (+ their radius) of the segment (x0,y0)-(x1,y1). */
  private capsuleInto(x0: number, y0: number, x1: number, y1: number, r: number, out: EnemyX[]): number {
    const ext = r + 0.45;
    let c0 = Math.floor(Math.min(x0, x1) - ext), c1 = Math.floor(Math.max(x0, x1) + ext);
    let r0 = Math.floor(Math.min(y0, y1) - ext), r1 = Math.floor(Math.max(y0, y1) + ext);
    if (c0 < 0) c0 = 0; if (r0 < 0) r0 = 0;
    if (c1 >= COLS) c1 = COLS - 1; if (r1 >= ROWS) r1 = ROWS - 1;
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
    const start = this.bStart, items = this.bItems, blocked = this.path.blocked;
    let n = 0;
    for (let rr = r0; rr <= r1; rr++) {
      for (let c = c0; c <= c1; c++) {
        const ti = rr * COLS + c;
        if (!blocked[ti]) continue;
        for (let k = start[ti], end = start[ti + 1]; k < end; k++) {
          const e = items[k];
          if (!e.alive) continue;
          let u = ((e.x - x0) * dx + (e.y - y0) * dy) / L2;
          u = u < 0 ? 0 : u > 1 ? 1 : u;
          const ex = e.x - (x0 + u * dx), ey = e.y - (y0 + u * dy);
          const rad = r + e.r;
          if (ex * ex + ey * ey <= rad * rad) out[n++] = e;
        }
      }
    }
    return n;
  }

  /** Enemies on the segment within half-width w (+ radius), sorted by distance along it, into `out`. */
  private lineInto(x0: number, y0: number, x1: number, y1: number, w: number, out: EnemyX[]): number {
    const dx = x1 - x0, dy = y1 - y0;
    const L = Math.sqrt(dx * dx + dy * dy) || 1e-9;
    const ux = dx / L, uy = dy / L;
    const ext = w + 0.45;
    let c0 = Math.floor(Math.min(x0, x1) - ext), c1 = Math.floor(Math.max(x0, x1) + ext);
    let r0 = Math.floor(Math.min(y0, y1) - ext), r1 = Math.floor(Math.max(y0, y1) + ext);
    if (c0 < 0) c0 = 0; if (r0 < 0) r0 = 0;
    if (c1 >= COLS) c1 = COLS - 1; if (r1 >= ROWS) r1 = ROWS - 1;
    const start = this.bStart, items = this.bItems, blocked = this.path.blocked;
    let A = this.lineA;
    let n = 0;
    for (let rr = r0; rr <= r1; rr++) {
      for (let c = c0; c <= c1; c++) {
        const ti = rr * COLS + c;
        if (!blocked[ti]) continue;
        for (let k = start[ti], end = start[ti + 1]; k < end; k++) {
          const e = items[k];
          if (!e.alive) continue;
          const ox = e.x - x0, oy = e.y - y0;
          const a = ox * ux + oy * uy;
          if (a < 0 || a > L + e.r) continue;
          const perp = ox * uy - oy * ux;
          if ((perp < 0 ? -perp : perp) > w + e.r) continue;
          if (n >= A.length) { const B = new Float64Array(A.length * 2); B.set(A); A = this.lineA = B; }
          let j = n++;
          while (j > 0 && A[j - 1] > a) { A[j] = A[j - 1]; out[j] = out[j - 1]; j--; }
          A[j] = a; out[j] = e;
        }
      }
    }
    return n;
  }

  private healers(dt: number): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.def.heal <= 0) continue;
      e.healT -= dt;
      if (e.healT > 0) continue;
      e.healT += 0.5;
      const n = this.queryInto(e.x, e.y, HEAL_R, false, this.qb);
      let healed = false;
      for (let k = 0; k < n; k++) {
        const o = this.qb[k];
        if (o === e || o.hp >= o.maxHp) continue;
        // Menders do not stack: an enemy takes one heal per HEAL_GAP however many Menders stand around it
        if (o.healedAt !== undefined && this.time - o.healedAt < HEAL_GAP) continue;
        o.healedAt = this.time;
        o.hp = Math.min(o.maxHp, o.hp + o.maxHp * e.def.heal * 0.5);
        healed = true;
      }
      if (healed && (e.healN++ & 1) === 0 && this.hitTokens >= 1) {
        this.hitTokens--;
        this.fx.ring(e.x, e.y, HEAL_R, e.def.color);
      }
    }
  }

  // =====================================================================================
  // Damage
  // =====================================================================================

  /**
   * Applies one hit. Returns the damage actually taken (shield + hp). Order (BUILD_PLAN section 2, item 4):
   * preHit hooks, x dynDmg, crit, Exposed, Shatter, armour (Cracked, half, pierce), shield, hit hooks,
   * Static Charge arcs, kill.
   */
  private hurt(e: EnemyX, dmg: number, src: TowerX | null, flags: number): number {
    if (!e.alive || !(dmg > 0)) return 0;
    if (!(flags & (F_DOT | F_AREA))) this.shotHits++;
    const time = this.time;
    let critAdd = 0;
    if (src) {
      const pre = src.hk.preHit;
      const borrow = src.borrow !== 0 && !(flags & (F_NOHOOK | F_DOT));
      if ((pre || borrow) && !(flags & F_NOHOOK)) {
        const h = this.hm;
        h.dmg = dmg; h.critAdd = 0; h.flags = flags;
        this.curFlags = flags;
        if (pre) for (let k = 0; k < pre.length; k++) pre[k](src, e, h, this.ctx);
        if (borrow) borrowPreHit(src, e, h, this.ctx); // Combined Arms (rally.signal.4)
        dmg = h.dmg; flags = h.flags; critAdd = h.critAdd;
        if (!(dmg > 0) || !e.alive) return 0;
      }
      dmg *= src.dynDmg * dynIn(src);
    }
    let crit = false;
    if (flags & F_FORCECRIT) crit = true;
    else if (flags & F_CRIT && src) {
      const c = src.s.crit + critAdd;
      if (c > 0 && this.rnd() < c) crit = true;
    }
    if (crit) dmg *= this.modsOf(src).critMul;
    if (time < e.exposedUntil) dmg *= 1 + e.exposed;
    if (e.eflags & EF_SHATTER) dmg *= shatterMul(e, time);
    if (!(flags & F_PIERCE)) {
      let a = time < e.crackedUntil ? e.armor * (1 - e.cracked) : e.armor;
      if (flags & F_HALFARMOR) a *= 0.5;
      if (a > 0) dmg = Math.max(dmg - a, dmg * ARMOR_FLOOR);
    }
    let taken = 0;
    if (e.shield > 0) {
      const a = Math.min(e.shield, dmg);
      e.shield -= a; dmg -= a; taken += a;
    }
    e.shieldAt = time;
    const h = Math.min(e.hp, dmg);
    e.hp -= dmg;
    taken += h;
    if (!(flags & F_QUIET)) e.flash = 1;
    if (src) {
      src.dealt += taken;
      this.stats.byTower[src.type].dealt += taken;
      e.lastSrc = src;
    }
    this.stats.dealt += taken;
    if (taken > this.stats.bestHit) this.stats.bestHit = taken;
    const cull = this.modsOf(src).execute;
    if (e.hp > 0 && !e.boss && cull > 0 && e.hp < e.maxHp * cull && this.cullOk(e, src)) e.hp = 0;
    if (!(flags & F_QUIET)) {
      if (crit && this.textTokens >= 1) {
        this.textTokens--;
        this.fx.text(e.x, e.y - e.r, fmt(taken) + '!', 'crit');
        this.sfx('crit');
      } else if (e.r >= TINY_R && taken >= 0.15 * (e.maxHp + e.maxShield) && this.textTokens >= 2) {
        this.textTokens--;
        this.fx.text(e.x, e.y - e.r, fmt(taken), 'dmg');
      }
      if (this.hitTokens >= 1) { this.hitTokens--; this.fx.hit(e.x, e.y, src ? src.def.color : '#ffffff'); }
    }
    if (src && !(flags & F_NOHOOK)) {
      const hh = src.hk.hit;
      if (hh) {
        this.curFlags = flags;
        for (let k = 0; k < hh.length; k++) hh[k](src, e, taken, crit, this.ctx);
      }
      // Static Charge: other towers' hits on a Charged enemy spark arcs (storm.static.2)
      if (e.chargeSrc !== 0 && time < e.chargedUntil && e.chargeSrc !== src.id && !(flags & F_DOT)) stormChargeArc(e, src, taken, this.ctx);
      // Shared Chill: towers carrying a Snare's chill slow what they hit (snare.brittle.5)
      if (src.chillSrc && !(flags & F_DOT)) sharedChillHit(src, e, this.ctx);
      // Combined Arms: tricks borrowed from other families (rally.signal.4)
      if (src.borrow !== 0 && !(flags & F_DOT)) borrowHit(src, e, taken, flags, this.ctx);
    }
    if (e.hp <= 0 && e.alive) this.kill(e, src);
    return taken;
  }

  /**
   * Damage over time without hooks (poison of a source with no preHit/hit hooks, every burn tick): the same
   * result as hurt(e, dmg, src, F_PIERCE | F_QUIET | F_DOT | F_NOHOOK), without its branches. Hot path.
   */
  private dot(e: EnemyX, dmg: number, src: TowerX | null): void {
    if (!(dmg > 0)) return;
    const time = this.time;
    if (src) dmg *= src.dynDmg * dynIn(src);
    if (time < e.exposedUntil) dmg *= 1 + e.exposed;
    if (e.eflags & EF_SHATTER) dmg *= shatterMul(e, time);
    let taken = 0;
    if (e.shield > 0) {
      const a = e.shield < dmg ? e.shield : dmg;
      e.shield -= a; dmg -= a; taken += a;
    }
    e.shieldAt = time;
    taken += e.hp < dmg ? e.hp : dmg;
    e.hp -= dmg;
    if (src) {
      src.dealt += taken;
      this.stats.byTower[src.type].dealt += taken;
      e.lastSrc = src;
    }
    this.stats.dealt += taken;
    const cull = this.modsOf(src).execute;
    if (e.hp > 0 && !e.boss && cull > 0 && e.hp < e.maxHp * cull && this.cullOk(e, src)) e.hp = 0;
    if (e.hp <= 0 && e.alive) this.kill(e, src);
  }

  /** Culling (a percent-of-health effect) takes at most PCT_HIT_MUL x the hitting tower's own hit. */
  private cullOk(e: EnemyX, src: TowerX | null): boolean {
    return !src || e.hp <= PCT_HIT_MUL * ownHit(src);
  }

  private kill(e: EnemyX, src: TowerX | null): void {
    e.alive = false;
    e.hp = 0;
    e.run.left--;
    if (this.anyClaim && src) {
      // the killer, and the Rally whose boost it carries, claim the kill before its gold is counted (synergy nodes)
      const own = src.hk.claim;
      if (own) for (let k = 0; k < own.length; k++) own[k](src, e, src, this.ctx);
      const b = src.boostSrc !== 0 ? this.byId.get(src.boostSrc) : undefined;
      const ch = b && b !== src ? b.hk.claim : null;
      if (ch) for (let k = 0; k < ch.length; k++) ch[k](b as TowerX, e, src, this.ctx);
    }
    let toll = 1;
    if (e.x >= 0 && e.y >= 0 && e.x < COLS && e.y < ROWS) toll = this.toll[(e.y | 0) * COLS + (e.x | 0)];
    const km = this.modsOf(src); // kill gold and xp items count for the machine whose weapon made the kill
    const g = e.gold * km.gold * (1 + this.bounty) * St.killGoldMul(e, toll, this.time);
    this.addGold(g);
    this.addXp(e.xp * km.xp);
    this.stats.kills++;
    this.stepKills++;
    if (src) {
      src.kills++;
      this.stats.byTower[src.type].kills++;
      const kh = src.hk.kill;
      if (kh) for (let k = 0; k < kh.length; k++) kh[k](src, e, this.ctx);
    }
    this.fx.death(e);
    const big = e.r >= BIG_R;
    if (e.boss) {
      this.fx.blast(e.x, e.y, 2.2, e.def.color);
      this.fx.shake(e.ageBoss ? 1 : 0.8);
      this.sfx(e.ageBoss ? ageBossDeathSound(AGE_IDS[e.age]) : 'boss_die');
    } else this.sfx(DEATH_SND[e.age][big ? 1 : 0]);
    if (big) this.fx.text(e.x, e.y - e.r - 0.2, '+' + fmt(g), 'gold');
    if (e.def.split > 0 || this.modsOf(e.lastSrc).boom > 0 || this.deathFams.length > 0 || (e.poison > 0 && this.time < e.poisonUntil && this.modsOf(e.poisonSrc).t.plague.spread > 0)) {
      this.dq.push(e);
    }
    this.runDone(e.run);
  }

  private processQueue(): void {
    const q = this.dq;
    let n = 0;
    while (this.dqHead < q.length && n < QUEUE_CAP) {
      const e = q[this.dqHead++];
      n++;
      if (e.def.split > 0 && e.hp <= 0) {
        // at the hard cap the extra mites are simply not released (performance guard)
        for (let k = 0; k < e.def.split && this.enemies.length < HARD_CAP; k++) {
          e.run.left++;
          const m = this.spawnEnemy('mite', e.run, Math.max(0.01, e.d + (this.rnd() - 0.5) * 0.4), NaN, false);
          m.pushed = e.pushed; // released mites inherit the splitter's spent push budget
          // the riders share SPLIT_SHARE of the splitter's own health (fourth pass: they had a full mite's each)
          m.hp = m.maxHp = m.maxHp0 = e.maxHp0 * SPLIT_SHARE / e.def.split;
        }
      }
      if (e.poison > 0 && this.time < e.poisonUntil && this.modsOf(e.poisonSrc).t.plague.spread > 0) {
        const m = this.queryInto(e.x, e.y, BOOM_R, true, this.qb);
        for (let k = 0; k < m; k++) {
          const o = this.qb[k];
          if (o.poison < e.poison) { o.poison = e.poison; o.poisonSrc = e.poisonSrc; }
          o.poisonUntil = Math.max(o.poisonUntil, this.time + POISON_LINGER);
        }
      }
      const boom = this.modsOf(e.lastSrc).boom; // the explosion belongs to the machine that made the kill
      if (boom > 0 && e.hp <= 0) {
        // Chain Reaction (a percent-of-health effect): at most PCT_HIT_MUL x the killer's own hit per enemy hit
        const ks = e.lastSrc;
        let dmg = e.maxHp * boom;
        if (ks) dmg = Math.min(dmg, PCT_HIT_MUL * ownHit(ks)) / (ks.dynDmg * dynIn(ks));
        if (this.hitTokens >= 2) { this.hitTokens -= 2; this.fx.blast(e.x, e.y, BOOM_R, '#FF7A1A'); }
        const m = this.queryInto(e.x, e.y, BOOM_R, true, this.qb);
        const f = splashScale(m, SPLASH_SOFTCAP);
        for (let k = 0; k < m; k++) this.hurt(this.qb[k], dmg * f, e.lastSrc, F_QUIET | F_NOHOOK);
      }
      const fams = this.deathFams;
      for (let k = 0; k < fams.length; k++) fams[k].onDeath!(e, e.lastSrc, this.ctx);
    }
    if (this.dqHead >= q.length) { q.length = 0; this.dqHead = 0; }
    else if (this.dqHead > 512) { q.splice(0, this.dqHead); this.dqHead = 0; }
  }

  private sweep(): void {
    const list = this.enemies;
    let i = 0;
    while (i < list.length) {
      if (list[i].alive) { i++; continue; }
      list[i] = list[list.length - 1];
      list.pop();
    }
    for (let k = this.runs.length - 1; k >= 0; k--) {
      const r = this.runs[k];
      if (r.i >= r.def.spawns.length && r.left <= 0) { this.runDone(r); this.runs.splice(k, 1); }
    }
  }

  /** Kept for tests: Slowed through the shared status (no source). */
  /** @internal */
  slowE(e: EnemyX, slow: number, dur: number): void { St.slow(e, slow, dur, null, this.ctx); }

  // =====================================================================================
  // Towers
  // =====================================================================================

  private towerStep(dt: number): void {
    const rdec = dt / 0.15;
    const ctx = this.ctx;
    const boardEcho = this.mods.echo;
    for (let i = 0; i < this.towers.length; i++) {
      const t = this.towers[i];
      const tm = t.host !== undefined ? t.host.mods : null;
      const echo = tm !== null && tm !== undefined ? tm.echo : boardEcho; // a machine's own double-shot chance
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - rdec);
      const sh = t.hk.step;
      if (sh) for (let k = 0; k < sh.length; k++) sh[k](t, dt, ctx);
      if (t.type === 'rally') continue;
      if (t.type === 'treasury') { this.treasuryStep(t, dt); continue; }
      // turn the head toward the current target
      const a = t.aim;
      if (a && a.alive) {
        const want = Math.atan2(a.y - t.y, a.x - t.x);
        let d = want - t.angle;
        while (d > Math.PI) d -= 2 * Math.PI;
        while (d < -Math.PI) d += 2 * Math.PI;
        const turn = 14 * dt;
        t.angle += d > turn ? turn : d < -turn ? -turn : d;
      }
      const rate = t.s.rate * t.dynRate * (t.dynRateIn ?? 1);
      if (!(rate > 0)) { t.charge = 0; continue; }
      t.cd -= dt;
      let shots = 0;
      while (t.cd <= 0 && shots < 4) {
        if (!this.fire(t)) { t.cd = 0; break; }
        this.shotHooks(t, false);
        if (echo > 0 && this.rnd() < echo && this.fire(t)) this.shotHooks(t, false);
        t.cd += 1 / rate;
        shots++;
      }
      if (t.cd < 0) t.cd = 0;
      t.charge = Math.max(0, Math.min(1, 1 - t.cd * rate));
    }
  }

  private shotHooks(t: TowerX, free: boolean): void {
    const h = t.hk.shot;
    if (h) for (let k = 0; k < h.length; k++) h[k](t, free, this.ctx);
  }

  private treasuryStep(t: TowerX, dt: number): void {
    if (!this.started) return;
    const rate = t.s.rate * t.dynRate * (t.dynRateIn ?? 1);
    if (!(rate > 0)) { t.charge = 0; return; } // Harvest: no timer
    t.cd -= dt;
    if (t.cd <= 0) {
      t.cd += 1 / rate;
      if (t.cd < 0) t.cd = 1 / rate;
      this.payout(t, t.s.income);
    }
    t.charge = Math.max(0, Math.min(1, 1 - t.cd * rate));
  }

  /** One Treasury payout through its payout hooks (each gets what the previous one returned). */
  private payout(t: TowerX, amount: number): number {
    let g = amount;
    const ph = t.hk.payout;
    if (ph) for (let k = 0; k < ph.length; k++) g = ph[k](t, g, this.ctx);
    if (!ph || ph.length === t.hk.watchers) {
      // a Treasury without payout tiers (synergy nodes that only watch its payouts apart): the core keeps its
      // panel numbers (tier hooks keep their own)
      const r = this.plainPay.get(t.id) ?? { last: 0, sum: 0, n: 0 };
      r.last = g; r.sum += g; r.n++;
      this.plainPay.set(t.id, r);
    }
    if (g > 0) {
      this.addGold(g);
      this.fx.text(t.x, t.y - 0.4, '+' + fmt(g), 'gold');
    }
    this.fx.towerEvent(t, 'fire');
    this.towerSound(t, PAY_SND[t.age]);
    t.recoil = 1;
    return g > 0 ? g : 0;
  }

  /** Picks up to k targets in range by `mode` into out (best first); k1/k2 are sort-key scratch of length >= k. */
  private pickTargets(t: TowerX, k: number, out: EnemyX[], k1: Float64Array, k2: Float64Array, mode: TargetMode): number {
    const tiles = t.tiles, start = this.bStart, items = this.bItems;
    const s = t.s;
    const r2 = s.range * s.range;
    const mr = s.minRange ?? 0;
    const mr2 = mr * mr;
    const big = (s.bigFirst ?? 0) > 0;
    const thick = mode === 'thickest';
    const first = mode === 'first' || thick;
    const last = mode === 'last';
    const tx = t.x, ty = t.y;
    let n = 0;
    for (let ii = 0; ii < tiles.length; ii++) {
      const ti = tiles[ii];
      const p0 = start[ti], p1 = start[ti + 1];
      if (p0 === p1) continue;
      const cnt = thick ? p1 - p0 : 0;
      for (let p = p0; p < p1; p++) {
        const e = items[p];
        if (!e.alive) continue;
        const dx = e.x - tx, dy = e.y - ty;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2 || d2 < mr2) continue;
        let a = big && e.boss ? 1 : 0; // bigFirst (Heartseeker): bosses first, then the mode (third pass)
        if (thick) a = a * 1e6 + cnt;
        const b = first ? e.d : last ? -e.d : e.hp + e.shield;
        if (n < k) {
          let j = n++;
          while (j > 0 && (k1[j - 1] < a || (k1[j - 1] === a && k2[j - 1] < b))) { k1[j] = k1[j - 1]; k2[j] = k2[j - 1]; out[j] = out[j - 1]; j--; }
          k1[j] = a; k2[j] = b; out[j] = e;
        } else if (a > k1[n - 1] || (a === k1[n - 1] && b > k2[n - 1])) {
          let j = n - 1;
          while (j > 0 && (k1[j - 1] < a || (k1[j - 1] === a && k2[j - 1] < b))) { k1[j] = k1[j - 1]; k2[j] = k2[j - 1]; out[j] = out[j - 1]; j--; }
          k1[j] = a; k2[j] = b; out[j] = e;
        }
      }
    }
    // Spotting Net: the enemies its machines spot beyond its own range (a synergy node's aura lists their tiles)
    if (t.spot) n = this.spotTargets(t, k, out, k1, k2, mode, n);
    // Indirect Fire: its own shot with nothing in range may go to what its Command's lance has spotted (fireFar)
    if (n === 0 && this.farT === t) {
      n = borrowFar(t, k, out, mode, this.ctx);
      if (n > 0 && !this.farOn) { this.farOn = true; t.dynDmg *= rallyPair.farMul; }
    }
    return n;
  }

  /** Spotting Net: the enemies on t.spot (lane tiles its machines spot) that stand beyond t's own range join the
   *  n picked so far, sorted in as pickTargets sorts (whoever stands inside its range came from its own tiles). */
  private spotTargets(t: TowerX, k: number, out: EnemyX[], k1: Float64Array, k2: Float64Array, mode: TargetMode, n: number): number {
    const tiles = t.spot as Int32Array, start = this.bStart, items = this.bItems;
    const r2 = t.s.range * t.s.range, mr = t.s.minRange ?? 0, mr2 = mr * mr;
    const big = (t.s.bigFirst ?? 0) > 0, thick = mode === 'thickest', first = mode === 'first' || thick, last = mode === 'last';
    for (let ii = 0; ii < tiles.length; ii++) {
      const ti = tiles[ii];
      const p0 = start[ti], p1 = start[ti + 1];
      const cnt = thick ? p1 - p0 : 0;
      for (let p = p0; p < p1; p++) {
        const e = items[p];
        if (!e.alive) continue;
        const dx = e.x - t.x, dy = e.y - t.y, d2 = dx * dx + dy * dy;
        if (d2 <= r2 || d2 < mr2) continue;
        let a = big && e.boss ? 1 : 0;
        if (thick) a = a * 1e6 + cnt;
        const b = first ? e.d : last ? -e.d : e.hp + e.shield;
        let j: number;
        if (n < k) j = n++;
        else if (a > k1[n - 1] || (a === k1[n - 1] && b > k2[n - 1])) j = n - 1;
        else continue;
        while (j > 0 && (k1[j - 1] < a || (k1[j - 1] === a && k2[j - 1] < b))) { k1[j] = k1[j - 1]; k2[j] = k2[j - 1]; out[j] = out[j - 1]; j--; }
        k1[j] = a; k2[j] = b; out[j] = e;
      }
    }
    return n;
  }

  /** Up to k targets of t (core fire functions) into candE. */
  private targets(t: TowerX, k: number): number {
    return this.pickTargets(t, k, this.candE, this.candA, this.candB, t.mode);
  }

  /** All alive enemies in a tower's range (and outside its minRange) into out. */
  private inRangeInto(t: TowerX, out: EnemyX[]): number {
    const tiles = t.tiles, start = this.bStart, items = this.bItems;
    const r2 = t.s.range * t.s.range;
    const mr = t.s.minRange ?? 0;
    const mr2 = mr * mr;
    let n = 0;
    for (let ii = 0; ii < tiles.length; ii++) {
      const ti = tiles[ii];
      for (let p = start[ti], end = start[ti + 1]; p < end; p++) {
        const e = items[p];
        if (!e.alive) continue;
        const dx = e.x - t.x, dy = e.y - t.y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r2 && d2 >= mr2) out[n++] = e;
      }
    }
    return n;
  }

  /** Fires once if there is a target (family fire for towers that own a tier). False when nothing is in range. */
  private fire(t: TowerX): boolean {
    if (t.borrow & BORROW_FAR && this.farT !== t) return this.fireFar(t); // Indirect Fire (a synergy node's mark)
    const f = t.hk.fire;
    if (!f) return this.coreFire(t);
    const own = t.host !== undefined ? t.host.mods : null;
    if (own === null || own === undefined) return f(t, this.ctx);
    // a family's own fire function reads ctx.mods: while it runs, that is its machine's set (fitted items)
    const prev = this.fireMods;
    this.fireMods = own;
    const ok = f(t, this.ctx);
    this.fireMods = prev;
    return ok;
  }

  /** Indirect Fire: t fires as it always does, but when nothing stands in its range its targeting falls back to
   *  the enemies its Command's lance has spotted (pickTargets asks rally.ts borrowFar). Such a shot deals
   *  rallyPair.farMul: its direct hits through dynDmg while it is fired, the shells it launches through their damage. */
  private fireFar(t: TowerX): boolean {
    const prevT = this.farT, prevOn = this.farOn;
    const dyn = t.dynDmg, s0 = this.shells.length;
    this.farT = t; this.farOn = false;
    const ok = this.fire(t);
    if (this.farOn) {
      t.dynDmg = dyn;
      for (let i = s0; i < this.shells.length; i++) if (this.shells[i].src === t) this.shells[i].dmg *= rallyPair.farMul;
    }
    this.farT = prevT; this.farOn = prevOn;
    return ok;
  }

  private coreFire(t: TowerX): boolean {
    switch (t.type) {
      case 'shooter': return this.firePulse(t);
      case 'bombard': return this.fireLob(t);
      case 'plague': return this.fireLob(t);
      case 'snare': return this.fireCryo(t);
      case 'storm': return this.fireTesla(t);
      case 'marksman': return this.fireLance(t);
      default: return false;
    }
  }

  private beginShot(): number {
    this.shotHits = 0;
    return ++this.shotMark;
  }

  private fired(t: TowerX, e: EnemyX): void {
    t.aim = e;
    t.angle = Math.atan2(e.y - t.y, e.x - t.x);
    t.recoil = 1;
    this.fx.towerEvent(t, 'fire');
  }

  private towerSound(t: TowerX, name: SoundName, opts?: PlayOptions): void {
    const at = t.sndAt ?? -1;
    if (at >= 0 && this.time - at < SOUND_GAP) return;
    t.sndAt = this.time;
    if (opts) this.sfx(name, opts); else this.sfx(name);
  }

  /** The shot look of t's form toward (x1, y1), coalesced per target slot. */
  private tracerFx(t: TowerX, slot: number, x1: number, y1: number): void {
    const tr = t.trAt;
    const i = slot < 0 ? 0 : slot >= TRACER_SLOTS ? TRACER_SLOTS - 1 : slot;
    if (tr) {
      if (tr[i] >= 0 && this.time - tr[i] < TRACER_GAP) return;
      tr[i] = this.time;
    }
    const look = SHOT_LOOK[t.type][t.age];
    if (t.type === 'marksman' || look === 'beam') this.fx.beam(t.x, t.y, x1, y1, t.s.width || 0.2, t.def.color, look, t.age);
    else this.fx.tracer(t.x, t.y, x1, y1, t.def.color, look, t.age);
  }

  private firePulse(t: TowerX): boolean {
    const n = this.targets(t, 1 + t.s.multi);
    if (n === 0) return false;
    this.beginShot();
    this.fired(t, this.candE[0]);
    for (let k = 0; k < n; k++) {
      const e = this.candE[k];
      this.tracerFx(t, k, e.x, e.y);
      this.hurt(e, t.s.dmg, t, F_CRIT);
    }
    this.towerSound(t, FIRE_SND[t.type][t.age]);
    return true;
  }

  /** Launches a shell from t (pooled); null at the live-shell cap. */
  private lob(t: TowerX, x1: number, y1: number, dmg: number, radius: number, flight: number): ShellX | null {
    if (this.shells.length >= MAX_SHELLS) return null;
    const s = this.shellPool.pop() ?? ({} as ShellX);
    s.kind = t.type === 'plague' ? 'plague' : 'bombard';
    s.x0 = t.x; s.y0 = t.y; s.x1 = x1; s.y1 = y1;
    s.t0 = this.time; s.dur = flight; s.radius = radius;
    s.src = t; s.dmg = dmg; s.dur2 = t.s.dur;
    s.look = SHOT_LOOK[t.type][t.age]; s.age = t.age; s.size = 1; s.high = 1;
    s.gen = 0; s.aim = null; s.tag = 0; s.sub = 12; s.falloff = t.s.falloff ?? SPLASH_SOFTCAP;
    this.shells.push(s);
    return s;
  }

  private fireLob(t: TowerX): boolean {
    const n = this.targets(t, 1);
    if (n === 0) return false;
    const e = this.candE[0];
    this.beginShot();
    this.fired(t, e);
    // lead the target so the shell lands where it will be
    const p = this.path.at(Math.min(this.path.len, e.d + this.speedOf(e) * SHELL_FLIGHT), e.off, this.pt);
    this.lob(t, p.x, p.y, t.s.dmg, t.s.radius, SHELL_FLIGHT);
    this.towerSound(t, FIRE_SND[t.type][t.age]);
    return true;
  }

  private shellStep(): void {
    const list = this.shells;
    const ctx = this.ctx;
    let i = 0;
    while (i < list.length) {
      const s = list[i];
      const aim = s.aim;
      if (aim && aim.alive) { s.x1 = aim.x; s.y1 = aim.y; } // homing (Direct Hit)
      if (this.time < s.t0 + s.dur) { i++; continue; }
      const src = s.src;
      this.beginShot();
      let n = 0;
      if (s.kind === 'plague') {
        this.landPool(s);
        if (s.gen === 0) { const snd = IMPACT_SND.plague[s.age]; if (snd) this.towerSound(src, snd); }
      } else {
        n = this.queryInto(s.x1, s.y1, s.radius, true, this.qb);
        if (src.type === 'bombard') {
          const f = splashScale(n, s.falloff);
          for (let k = 0; k < n; k++) this.hurt(this.qb[k], s.dmg * f, src, F_CRIT | F_AREA);
          this.fx.blast(s.x1, s.y1, s.radius, src.def.color);
          if (s.gen === 0) { const snd = IMPACT_SND.bombard[s.age]; if (snd) this.towerSound(src, snd); }
        }
      }
      let keep = false;
      const lh = src.hk.land;
      if (lh) for (let k = 0; k < lh.length; k++) if (lh[k](src, s, this.qb, n, ctx)) keep = true;
      if (keep && list[i] === s) { i++; continue; } // re-armed for another flight (Skip Shot)
      const j = list.indexOf(s, i);
      if (j < 0) continue;
      list[j] = list[list.length - 1];
      list.pop();
      this.shellPool.push(s);
    }
  }

  /**
   * A Plague glob landing on (most of) an existing pool refreshes and tops up that pool instead of adding
   * another. Past MAX_ZONES pools: the oldest pool of the same tower is recycled first, Bog pools last.
   */
  private landPool(s: ShellX): void {
    const until = this.time + s.dur2;
    let pools = 0;
    let same: ZoneX | null = null, soonest: ZoneX | null = null, any: ZoneX | null = null;
    for (const o of this.zones) {
      if (o.kind !== 'pool' || o.extra || this.time >= o.until) continue; // (extra: a synergy node's pool outside the cap)
      pools++;
      const dx = o.x - s.x1, dy = o.y - s.y1;
      const near = Math.min(o.r, s.radius) * 0.6;
      if (dx * dx + dy * dy <= near * near) {
        // stack like separate overlapping pools would: the old pool's share decays with its remaining time
        const left = Math.max(0, o.until - this.time) / Math.max(0.01, s.dur2);
        o.dps = s.dmg + o.dps * Math.min(1, left);
        if (s.dmg >= o.base) { o.base = s.dmg; o.src = s.src; }
        if (s.radius > o.r) o.r = s.radius;
        if (until > o.until) o.until = until;
        return;
      }
      if (o.src === s.src && (!same || o.born < same.born)) same = o;
      if ((!soonest || o.until < soonest.until) && !hasTier(o.src, BOG)) soonest = o;
      if (!any || o.until < any.until) any = o;
    }
    let z: ZoneX;
    const recycle = pools >= MAX_ZONES ? same ?? soonest ?? any : null;
    if (recycle) z = recycle;
    else { z = this.zonePool.pop() ?? ({} as ZoneX); this.zones.push(z); }
    z.x = s.x1; z.y = s.y1; z.r = s.radius; z.born = this.time; z.until = until;
    z.src = s.src; z.dps = s.dmg; z.base = s.dmg; z.tick = 0;
    z.kind = 'pool'; z.x1 = s.x1; z.y1 = s.y1; z.fam = s.src.type; z.d = -1; z.r0 = s.radius; z.follow = null; z.inside = 0; z.extra = false;
  }

  /** An ability zone (outside the pool cap). */
  private newZone(t: TowerX, kind: Exclude<Zone['kind'], 'pool'>): ZoneX {
    const z: ZoneX = {
      x: t.x, y: t.y, r: 1, born: this.time, until: Infinity, kind, x1: t.x, y1: t.y, fam: t.type,
      src: t, dps: 0, base: 0, tick: 0, d: -1, r0: 1, follow: null, inside: 0,
    };
    this.zones.push(z);
    return z;
  }

  private zoneStep(): void {
    const list = this.zones;
    const ctx = this.ctx;
    let i = 0;
    while (i < list.length) {
      const z = list[i];
      if (this.time >= z.until) {
        list[i] = list[list.length - 1];
        list.pop();
        if (z.kind === 'pool' && !z.extra) this.zonePool.push(z); // (an extra pool was made by ability code, not taken from the pool)
        continue;
      }
      i++;
      if (this.time < z.born + z.tick * 0.25) continue;
      z.tick++;
      const src = z.src;
      const hooks = src.hk.zoneTick;
      if (!(z.dps > 0) && !hooks) continue;
      const n = z.x1 !== z.x || z.y1 !== z.y
        ? this.capsuleInto(z.x, z.y, z.x1, z.y1, z.r, this.qb)
        : this.queryInto(z.x, z.y, z.r, true, this.qb);
      z.inside = n;
      if (z.dps > 0 && n > 0) {
        this.beginShot();
        const linger = src.s.linger ?? POISON_LINGER;
        const f = splashScale(n, src.s.falloff ?? SPLASH_SOFTCAP);
        for (let k = 0; k < n; k++) {
          const e = this.qb[k];
          St.poison(e, z.base, linger, src, ctx);
          this.hurt(e, z.dps * 0.25 * f, src, F_PIERCE | F_AREA | (k < 3 ? 0 : F_QUIET));
        }
      }
      if (hooks) for (let k = 0; k < hooks.length; k++) hooks[k](src, z, this.qb, n, ctx);
    }
  }

  private fireCryo(t: TowerX): boolean {
    const n = this.inRangeInto(t, this.qb);
    if (n === 0) return false;
    const s = t.s;
    const freeze = this.modsOf(t).t.snare.freeze;
    const f = splashScale(n, s.falloff ?? SPLASH_SOFTCAP);
    const ctx = this.ctx;
    this.beginShot();
    this.fired(t, this.qb[0]);
    // hurt never queries, so qb stays valid while we walk it
    for (let k = 0; k < n; k++) {
      const e = this.qb[k];
      St.slow(e, s.slow, s.dur, t, ctx);
      // the shared freeze gate: no bosses, 1.5 s immunity after a thaw, nothing at the live cap
      if (freeze > 0 && !e.boss && this.rnd() < freeze) St.freeze(e, ctx);
      this.hurt(e, s.dmg * f, t, F_CRIT | F_AREA | (k < 4 ? 0 : F_QUIET));
    }
    this.fx.ring(t.x, t.y, s.range, t.def.color);
    this.towerSound(t, FIRE_SND[t.type][t.age]);
    const ph = t.hk.pulse;
    if (ph) for (let k = 0; k < ph.length; k++) ph[k](t, t.x, t.y, s.range, this.qb, n, ctx);
    return true;
  }

  private fireTesla(t: TowerX): boolean {
    const n = this.targets(t, 1);
    if (n === 0) return false;
    let cur = this.candE[0];
    this.fired(t, cur);
    const mark = this.beginShot();
    const pts: number[] = [t.x, t.y, cur.x, cur.y];
    const dmg = t.s.dmg;
    const jump = t.s.jump ?? TESLA_JUMP;
    const reach = this.anyCharge ? Math.min(St.CHARGE_JUMP_CAP, Math.max(jump, jump * St.CHARGE_JUMP_MUL)) : jump;
    const time = this.time;
    let f = 1;
    cur.mark = mark;
    // collect the chain first (queries), then apply damage
    const chain = this.candE;
    chain[0] = cur;
    let len = 1;
    const maxLen = Math.min(t.s.chain + 1, HIT_CAP);
    for (let j = 1; j < maxLen; j++) {
      const m = this.queryInto(cur.x, cur.y, reach, false, this.qb);
      let best: EnemyX | null = null;
      let bd = Infinity;
      for (let k = 0; k < m; k++) {
        const o = this.qb[k];
        if (o.mark === mark) continue;
        const dx = o.x - cur.x, dy = o.y - cur.y;
        const d2 = dx * dx + dy * dy;
        if (reach > jump) { const rr = St.jumpTo(o, jump, time); if (d2 > rr * rr) continue; }
        if (d2 < bd) { bd = d2; best = o; }
      }
      if (!best) break;
      best.mark = mark;
      chain[len++] = best;
      pts.push(best.x, best.y);
      cur = best;
    }
    for (let k = 0; k < len; k++) {
      this.hurt(chain[k], dmg * f, t, F_CRIT);
      f = Math.max(0.3, f * 0.85);
    }
    this.fx.bolt(pts, t.def.color);
    this.towerSound(t, FIRE_SND[t.type][t.age]);
    return true;
  }

  private fireLance(t: TowerX): boolean {
    const n = this.targets(t, LANCE_CANDIDATES);
    if (n === 0) return false;
    // the line through the mode's favourite or one of the next candidates, whichever the beam would deal the
    // most along (hits per lane crossing scaled by crowd falloff), like Line Up does for a tiered Marksman
    let e = this.candE[0];
    if (n > 1) {
      let best = -1;
      const soft = t.s.falloff ?? SPLASH_SOFTCAP, half = t.s.width / 2, qb = this.qb;
      for (let c = 0; c < n; c++) {
        const o = this.candE[c];
        let ux = o.x - t.x, uy = o.y - t.y;
        const ol = Math.hypot(ux, uy) || 1;
        ux /= ol; uy /= ol;
        const m = this.lineInto(t.x, t.y, t.x + ux * t.s.range, t.y + uy * t.s.range, half, qb);
        let score = 0, i = 0;
        while (i < m) {
          let j = i + 1;
          while (j < m && Math.abs(qb[j].d - qb[j - 1].d) <= BEAM_CROSSING) j++;
          const k = j - i;
          score += k <= soft ? k : Math.sqrt(soft * k);
          i = j;
        }
        if (c === 0) score *= 1.0001; // ties keep the favourite
        if (score > best) { best = score; e = o; }
      }
    }
    this.beginShot();
    this.fired(t, e);
    let dx = e.x - t.x, dy = e.y - t.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const range = l > t.s.range && t.borrow !== 0 ? l : t.s.range; // (a spotted enemy beyond its range, Indirect Fire: the beam reaches it)
    const x1 = t.x + dx * range, y1 = t.y + dy * range;
    const half = t.s.width / 2;
    const qb = this.qb;
    const m = this.lineInto(t.x, t.y, x1, y1, half, qb);
    // crowd falloff counted per lane crossing of the beam, so a long beam is not weaker per enemy
    const soft = t.s.falloff ?? SPLASH_SOFTCAP;
    let i = 0;
    let quiet = 0;
    while (i < m) {
      let j = i + 1;
      while (j < m && Math.abs(qb[j].d - qb[j - 1].d) <= BEAM_CROSSING) j++;
      const f = splashScale(j - i, soft);
      for (let k = i; k < j; k++) this.hurt(qb[k], t.s.dmg * f, t, F_CRIT | F_AREA | (quiet++ < 4 ? 0 : F_QUIET));
      i = j;
    }
    this.fx.beam(t.x, t.y, x1, y1, t.s.width, t.def.color, SHOT_LOOK.marksman[t.age], t.age);
    this.towerSound(t, FIRE_SND[t.type][t.age]);
    return true;
  }

  // =====================================================================================
  // Helpers for the ability context
  // =====================================================================================

  /** See AbilityCtx.hpPerGold. */
  private hpPerGold(): number {
    const secs = this.treSecs > 0 ? CONVERT_PAR * this.treSecs : HIRE_SECONDS;
    const board = this.effRate > 0 && this.combatSpent > 0 ? (this.effRate / this.combatSpent) * secs : Infinity;
    return Math.min(this.wHpPerGold, board);
  }

  private byId = new Map<number, TowerX>();
  /** Payouts of Treasuries without payout tiers, for familyView (last, total, count). */
  private plainPay = new Map<number, { last: number; sum: number; n: number }>();
  private towerById(id: number): TowerX | null { return this.byId.get(id) ?? null; }

  private claimStrike(): number {
    if (this.strikeTokens < 1) return -1;
    const lane = this.laneTiles, start = this.bStart, lock = this.strikeLock;
    let best = -1, bn = 0;
    for (let k = 0; k < lane.length; k++) {
      const i = lane[k];
      if (lock[i] > this.time) continue;
      const n = start[i + 1] - start[i];
      if (n > bn) { bn = n; best = i; }
    }
    if (best < 0) return -1;
    lock[best] = this.time + STRIKE_LOCK;
    this.strikeTokens--;
    return best;
  }

  private nearD = { d: 0, dist: 0 };
  private nearestLane(x: number, y: number): number {
    const p = this.path;
    // coarse pass every 8 samples (0.4 tiles), then the samples around the best two coarse hits
    let best = 0, bd = Infinity, second = 0, sd = Infinity;
    for (let i = 0; i < p.n; i += 8) {
      const dx = p.px[i] - x, dy = p.py[i] - y;
      const d = dx * dx + dy * dy;
      if (d < bd) { second = best; sd = bd; bd = d; best = i; } else if (d < sd) { sd = d; second = i; }
    }
    const c0 = best, c1 = second;
    for (let pass = 0; pass < 2; pass++) {
      const c = pass === 0 ? c0 : c1;
      const lo = Math.max(0, c - 8), hi = Math.min(p.n - 1, c + 8);
      for (let i = lo; i <= hi; i++) {
        const dx = p.px[i] - x, dy = p.py[i] - y;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      }
    }
    this.nearD.d = best * (p.len / Math.max(1, p.n - 1));
    this.nearD.dist = Math.sqrt(bd);
    return this.nearD.d;
  }

  private makeCtx(): AbilityCtx {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const g = this;
    const ctx: AbilityCtx = {
      get time() { return g.time; },
      get wave() { return g.wave; },
      get worldAge() { return g.worldAge; },
      get waveActive() { return g.runs.length > 0; },
      get full() { return g.full; },
      get mods() { return g.fireMods ?? g.mods; },
      path: g.path,
      get towers() { return g.towers; },
      get enemies() { return g.enemies; },
      get fx() { return g.fx; },
      get sfx() { return g.sfx; },
      rnd: () => g.rnd(),
      query: (x, y, r, pad, out) => g.queryInto(x, y, r, pad, out),
      inRange: (t, out) => g.inRangeInto(t, out),
      targets: (t, k, out, mode) => {
        if (k <= 0) return 0;
        if (g.xA.length < k) { g.xA = new Float64Array(k * 2); g.xB = new Float64Array(k * 2); }
        return g.pickTargets(t, k, out, g.xA, g.xB, mode ?? t.mode);
      },
      line: (x0, y0, x1, y1, w, out) => g.lineInto(x0, y0, x1, y1, w, out),
      tileCount: (ti) => (ti >= 0 && ti < NT ? g.bStart[ti + 1] - g.bStart[ti] : 0),
      claimStrike: () => g.claimStrike(),
      nearestLane: (x, y) => g.nearestLane(x, y),
      get near() { return g.nearD; },
      hurt: (e, dmg, src, flags) => g.hurt(e, dmg, src, flags),
      pctHurt: (e, share, src, flags) => {
        const dmg = Math.min(share * e.maxHp, PCT_HIT_MUL * ownHit(src));
        return g.hurt(e, dmg / (src.dynDmg * dynIn(src)), src, flags);
      },
      beginShot: () => g.beginShot(),
      get shotMark() { return g.shotMark; },
      canHit: () => g.shotHits < HIT_CAP,
      get hitFlags() { return g.curFlags; },
      defer: (e) => { g.dq.push(e); },
      baseFire: (t) => g.coreFire(t),
      freeShot: (t) => {
        if (g.freeShots >= FREE_SHOTS) return false;
        g.freeShots++;
        const ok = g.fire(t);
        if (ok) g.shotHooks(t, true);
        return ok;
      },
      tracer: (t, slot, x1, y1) => g.tracerFx(t, slot, x1, y1),
      towerSound: (t, name, opts) => g.towerSound(t, name, opts),
      lob: (t, x1, y1, dmg, radius, flight) => g.lob(t, x1, y1, dmg, radius, flight),
      zone: (t, kind) => g.newZone(t, kind),
      removeZone: (z) => { z.until = -1; },
      get zones() { return g.zones; },
      get shells() { return g.shells; },
      addGold: (v, x, y) => {
        if (!(v > 0)) return;
        g.addGold(v);
        if (g.textTokens >= 1) { g.textTokens--; g.fx.text(x, y, '+' + fmt(v), 'gold'); }
      },
      addXp: (v) => { if (v > 0) g.addXp(v); },
      // epics queued by a rising tech level are marked by the tech-level sound; others (Wonder) get their own
      queueEpic: (source) => { g.pendingEpic++; g.events.push({ kind: 'epic', source }); g.sfx(epicQueuedSound()); },
      get hpPerGold() { return g.hpPerGold(); },
      get xpPerGold() { return g.wXpPerGold; },
      get waveGold() { return g.wGold; },
      get waveProgress() {
        const r = g.runs.length ? g.runs[g.runs.length - 1] : null;
        if (!r) return 1;
        const n = r.def.spawns.length;
        return n > 0 ? Math.max(0, Math.min(1, (n - r.left) / n)) : 1;
      },
      payout: (t, amount) => g.payout(t, amount),
      get toll() { return g.toll; },
      markDirty: () => { g.dirty = true; },
      famState: <T>(family: TowerId, init: () => T): T => {
        let s = g.famStates.get(family) as T | undefined;
        if (s === undefined) { s = init(); g.famStates.set(family, s); }
        return s;
      },
      towerById: (id) => g.towerById(id),
    };
    return ctx;
  }
}

/** Version of RunSave this game writes: 2 = towers plus the machine layer over them (stage 0b). */
export const RUN_SAVE_VERSION = 2;
/** The version before machines, still accepted: each of its towers is restored as a legacy machine. A save of
 *  any other version starts a new run. */
export const RUN_SAVE_V1 = 1;

/** Shape and range checks of a RunSave (anything else is refused, never half-loaded). */
function validSave(x: unknown): x is RunSave {
  if (!x || typeof x !== 'object') return false;
  const s = x as RunSave;
  const num = (v: unknown, lo = -Infinity): boolean => typeof v === 'number' && Number.isFinite(v) && v >= lo;
  const int = (v: unknown, lo = 0, hi = Infinity): boolean => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
  if (s.v !== RUN_SAVE_VERSION && s.v !== RUN_SAVE_V1) return false;
  if (!int(s.seed, 0, 0xffffffff) || !num(s.rng) || !int(s.wave, 1) || !num(s.time, 0) || !int(s.worldAge, 0, FUTURE)
    || !num(s.worldAgeAt) || !int(s.techLevel, 0, FUTURE) || !num(s.gold, 0) || !num(s.lives, 0) || !num(s.maxLives, 1)
    || !int(s.level, 1) || !num(s.xp, 0) || !num(s.xpNext, 1) || !int(s.pendingPerks) || !int(s.perkPicks)
    || !int(s.pendingEpic) || !int(s.epicPicks) || !int(s.nextId, 1) || !num(s.effRate, 0)) return false;
  if (!s.meta || typeof s.meta !== 'object') return false;
  for (const [k, v] of Object.entries(s.meta)) if (!META_IDS.has(k) || !int(v, 0, 1000)) return false;
  if (!Array.isArray(s.perks) || !s.perks.every((p) => Array.isArray(p) && PERKS.some((d) => d.id === p[0]) && int(p[1], 1))) return false;
  const st = s.stats;
  if (!st || typeof st !== 'object' || !num(st.kills, 0) || !num(st.dealt, 0) || !num(st.goldEarned, 0) || !st.byTower) return false;
  for (const id of TOWER_ORDER) { const b = st.byTower[id]; if (!b || !num(b.dealt, 0) || !num(b.kills, 0) || !num(b.built, 0)) return false; }
  if (!Array.isArray(s.towers)) return false;
  const tiles = new Set<number>(), ids = new Set<number>();
  const blocked = buildPath().blocked;
  for (const t of s.towers) {
    if (!t || typeof t !== 'object' || !FAMILIES[t.type]) return false;
    const fam = FAMILIES[t.type];
    if (!int(t.id, 1, s.nextId - 1) || ids.has(t.id)) return false;
    if (!int(t.c, 0, COLS - 1) || !int(t.r, 0, ROWS - 1)) return false;
    const ti = t.r * COLS + t.c;
    if (blocked[ti] || SCENERY[ti]) return false;
    if (s.v === RUN_SAVE_V1 && tiles.has(ti)) return false; // one tower per tile; from version 2 on, one machine per tile (below)
    if (!int(t.age, fam.firstAge, FUTURE) || !int(t.ageUps, 0) || !int(t.pendingPicks, 0, 10) || !num(t.spent, 0)) return false;
    if (!Array.isArray(t.lv) || t.lv.length !== 3 || !t.lv.every((v, k) => int(v, 0, TOWERS[t.type].tracks[k].max))) return false;
    if (!Array.isArray(t.paths) || t.paths.length !== 3 || !t.paths.every((v) => int(v, 0, fam.picks))) return false;
    if (!['first', 'strong', 'last', 'thickest'].includes(t.mode)) return false;
    if (!int(t.lastPick, -1, 2) || !num(t.lastPickWave, -1) || !num(t.kills, 0) || !num(t.dealt, 0) || !num(t.born)
      || !num(t.advancedAt, -1) || !num(t.cd) || !num(t.charge) || !num(t.angle)) return false;
    if (!Array.isArray(t.ab) || t.ab.length !== AB_SLOTS || !t.ab.every((v) => num(v))) return false;
    if (t.grade !== undefined && (s.v === RUN_SAVE_V1 || !int(t.grade, 0, 5))) return false;
    tiles.add(ti); ids.add(t.id);
  }
  if (s.v === RUN_SAVE_V1) return true; // no machine layer: fromSave makes one legacy machine per tower
  // the machine layer: every tower is a module of exactly one machine and stands on its machine's tile
  if (!Array.isArray(s.machines)) return false;
  const byId = new Map<number, TowerSave>();
  for (const t of s.towers) byId.set(t.id, t);
  const mIds = new Set<number>(), mTiles = new Set<number>(), used = new Set<number>();
  for (const m of s.machines) {
    if (!m || typeof m !== 'object') return false;
    if (!int(m.id, 1, s.nextId - 1) || mIds.has(m.id)) return false;
    if (!int(m.c, 0, COLS - 1) || !int(m.r, 0, ROWS - 1)) return false;
    const ti = m.r * COLS + m.c;
    if (mTiles.has(ti) || blocked[ti] || SCENERY[ti]) return false;
    if (!int(m.level, 0, 100000) || !num(m.spent, 0) || !int(m.frame, 0, FUTURE)) return false;
    if (!Array.isArray(m.nodes) || m.nodes.length > 1024 || !m.nodes.every((n) => typeof n === 'string' && n.length <= 64)) return false;
    if (!Array.isArray(m.modules)) return false;
    for (const id of m.modules) {
      const t = byId.get(id);
      if (!t || used.has(id) || t.c !== m.c || t.r !== m.r) return false;
      used.add(id);
    }
    // the main module is one of its modules; only a machine without modules has none
    if (m.modules.length === 0 ? m.main !== 0 : !m.modules.includes(m.main)) return false;
    if (m.legacy !== undefined && typeof m.legacy !== 'boolean') return false;
    if (m.mode !== undefined && !ALL_MODES.includes(m.mode)) return false;
    if (m.items !== undefined && (!Array.isArray(m.items) || m.items.length > 64 || !m.items.every((it) => it === null || (typeof it === 'string' && it.length <= 64)))) return false;
    if (m.legacy === false) {
      if (!validTreeMachine(m, byId, masteryAgeOf(s.worldAge))) return false;
    } else {
      // a legacy machine has none of the tree: no level, no nodes, no items, towers with tracks
      if (m.level !== 0 || m.nodes.length !== 0 || (m.items !== undefined && m.items.some((it) => it !== null))) return false;
      for (const id of m.modules) if ((byId.get(id) as TowerSave).grade !== undefined) return false;
    }
    mIds.add(m.id); mTiles.add(ti);
  }
  if (s.stash !== undefined && (!Array.isArray(s.stash) || s.stash.length > 4096 || !s.stash.every((it) => typeof it === 'string' && it.length <= 64))) return false;
  if (s.epicLevels !== undefined && !int(s.epicLevels, 0, 1000)) return false;
  if (s.owed !== undefined && (!s.owed || typeof s.owed !== 'object' || !num(s.owed.gold, 0) || !num(s.owed.xp, 0))) return false;
  return used.size === s.towers.length;
}

/**
 * A saved buildMachine machine: its node list must be a legal build at its level in the save's world age (the
 * tree model replays it: order, requirements, columns open, points), and its modules must be exactly what
 * those nodes make: one per installed lane in install order, each at the grade of its core nodes, with the
 * tiers of its tier nodes and nothing of the old ladder (no track level, no banked pick).
 */
function validTreeMachine(m: MachineSave, towers: Map<number, TowerSave>, worldAge: number): boolean {
  if (!Number.isInteger(m.level) || m.level < 1) return false;
  const nodes = m.nodes as NodeId[];
  for (const id of nodes) if (!TREE.nodes[id]) return false;
  if (!validate({ level: m.level, worldAge, nodes }).ok) return false;
  const lanes: TowerId[] = [];
  const grade = {} as Record<TowerId, number>;
  const paths = {} as Record<TowerId, [number, number, number]>;
  for (const id of nodes) {
    const n = TREE.nodes[id];
    if (n.kind === 'core') {
      if (n.install) { lanes.push(n.lane); paths[n.lane] = [0, 0, 0]; }
      grade[n.lane] = n.grade;
    } else if (n.kind === 'tier') paths[n.lane][n.path]++;
  }
  if (m.modules.length !== lanes.length) return false;
  for (let i = 0; i < lanes.length; i++) {
    const t = towers.get(m.modules[i]) as TowerSave;
    const f = lanes[i];
    if (t.type !== f || t.grade !== grade[f]) return false;
    if (t.paths[0] !== paths[f][0] || t.paths[1] !== paths[f][1] || t.paths[2] !== paths[f][2]) return false;
    if (t.lv[0] !== 0 || t.lv[1] !== 0 || t.lv[2] !== 0 || t.ageUps !== 0 || t.pendingPicks !== 0) return false;
  }
  return true;
}
const META_IDS = new Set<string>(['dmg', 'heirloom', 'gold', 'start', 'xp', 'lives', 'crit']);
const EF_SHATTER = 1 << 1; // EF_IN_SHATTER (src/data/marks.ts)
/** Candidate lines a tier-less Marksman compares per shot (fireLance). */
const LANCE_CANDIDATES = 3;

/**
 * Area hits (Bombard, Snare, Marksman, Plague pools, Chain Reaction) do full damage to up to `soft` enemies
 * (SPLASH_SOFTCAP 8 unless the tower's falloff stat raises it); past that each target takes sqrt(soft / n) of
 * it, so the total keeps growing (with sqrt n) but a dense swarm does not multiply area damage without limit.
 */
function splashScale(n: number, soft: number): number { return n <= soft ? 1 : Math.sqrt(soft / n); }

/** The received dynamic multiplier of a tower, limited so that everything it receives stays within BOOST_CAP. */
function dynIn(t: TowerX): number {
  const d = t.dynDmgIn ?? 1;
  const c = t.inCap;
  return c !== undefined && d > c ? c : d;
}

/** Track levels a newly built tower of `type` already has: those of the ages its family skipped. */
function skippedLevels(type: TowerId): [number, number, number] {
  const n = FAMILIES[type].firstAge;
  const tr = TOWERS[type].tracks;
  return [0, 1, 2].map((k) => Math.min(tr[k].max, SKIPPED_LEVELS[k] * n)) as [number, number, number];
}

/** Gold an early family would have spent on the skipped levels and age steps (part of the build price). */
const SKIP_PRICE = {} as Record<TowerId, number>;
for (const f of FAMILY_IDS) {
  const lv = skippedLevels(f);
  let p = 0;
  for (let k = 0; k < 3; k++) { const tr = TOWERS[f].tracks[k]; for (let L = 0; L < lv[k]; L++) p += tr.cost * Math.pow(tr.growth, L); }
  for (let a = 0; a < FAMILIES[f].firstAge; a++) p += ADVANCE_BASE[f] * Math.pow(ADVANCE_GROWTH, a);
  SKIP_PRICE[f] = p;
}

function emptyStats(): TowerStats {
  return {
    dmg: 0, rate: 0, range: 0, crit: 0, radius: 0, slow: 0, dur: 0, chain: 0, width: 0, multi: 0,
    buffDmg: 0, buffRate: 0, income: 0, bounty: 0,
    minRange: 0, bigFirst: 0, falloff: SPLASH_SOFTCAP, linger: POISON_LINGER, jump: TESLA_JUMP,
  };
}

function cloneStats(s: TowerStats): TowerStats {
  return {
    dmg: s.dmg, rate: s.rate, range: s.range, crit: s.crit, radius: s.radius, slow: s.slow, dur: s.dur, chain: s.chain,
    width: s.width, multi: s.multi, buffDmg: s.buffDmg, buffRate: s.buffRate, income: s.income, bounty: s.bounty,
    minRange: s.minRange, bigFirst: s.bigFirst, falloff: s.falloff, linger: s.linger, jump: s.jump,
  };
}

// Shared contract between the simulation (game.ts), the visuals (fx.ts, render.ts, sprites.ts)
// and the app shell + UI (main.ts, ui/). Units: distances in tiles, time in seconds, angles in radians.
// Add fields if you need them; do not rename or remove existing ones without telling the lead.
import type { SoundName, PlayOptions } from './audio';
import type { ItemDef, ItemId, MachineSheet, NodeId, SheetOffer } from './mastery/contract';

export type TowerId = 'shooter' | 'bombard' | 'snare' | 'storm' | 'marksman' | 'plague' | 'rally' | 'treasury';
export type EnemyId = 'mite' | 'runner' | 'swarmling' | 'brute' | 'shield' | 'splitter' | 'healer' | 'boss';
// 'thickest' (FINAL.md section 3, free improvements): aim at the lane tile in range with the most enemies
// (bucket counts). Offered for bombard, plague, storm, and a snare with Long Throw (see GameApi.modes).
export type TargetMode = 'first' | 'strong' | 'last' | 'thickest';
export type Quality = 'high' | 'low';
export type Track = 0 | 1 | 2;

// ---------- ages (BUILD.md rulings 2-8; static data in src/data/ages.ts) ----------

export type AgeId = 'stone' | 'bronze' | 'medieval' | 'industrial' | 'modern' | 'future';
/** Index of an age: stone 0, bronze 1, medieval 2, industrial 3, modern 4, future 5. Always use AGE_IDS[i] to name it. */
export type AgeIx = 0 | 1 | 2 | 3 | 4 | 5;
/** Ability path of a family: 0 = A (top card), 1 = B (middle), 2 = C (bottom). */
export type PathIx = 0 | 1 | 2;
/** `${TowerId}.${AgeId}`, e.g. 'shooter.bronze' (Archer Tower). The key a sprite renderer uses for a tower form. */
export type FormId = `${TowerId}.${AgeId}`;
/** Ability tier id, `family.path.tier` as in abilities.json, e.g. 'shooter.volley.2'. Typed list: src/data/abilities.ts. */
export type TierIdString = string;

/** The world clock (stage 0c; constants and helpers in src/data/ages.ts): the age a run starts in and how many
 *  waves a world age lasts. Enemy toughness does not read it (it follows its own 30-wave era, toughEra). */
export interface WorldClock {
  readonly firstAge: AgeIx;                  // world age of wave 1 (today 0 = Stone; the rework: 3 = Industrial)
  readonly ageWaves: number;                 // waves per world age (the tower game: 30; the machine game: 30 too, 60 before its first playtest)
}

export interface AgeDef {
  id: AgeId; ix: AgeIx; name: string;        // name: 'Stone Age'
  firstWave: number;                         // first wave whose swarm/board is in this age (1, 31, 61, ...); from the
                                             // world clock: 0 for an age before the clock's first age (never reached)
  boss: string;                              // age boss name (Mammoth ... Tank; Harvester for future, endless)
}

export interface FormDef { id: FormId; family: TowerId; age: AgeIx; name: string } // name: 'Archer Tower'

/** Per-family age data (src/data/ages.ts FAMILIES). */
export interface FamilyAgeDef {
  id: TowerId;
  firstAge: AgeIx;                           // shooter, bombard, snare, treasury 0; marksman, rally 1; plague 2; storm 3
  unlockTech: AgeIx;                         // tech level that unlocks it in the build tray (== firstAge)
  forms: FormDef[];                          // forms[i] is the form of age firstAge + i; forms.length = 6 - firstAge
  picks: number;                             // ability picks a tower collects from first form to Future (5, 5, ..., plague 4, storm 3)
  buildPick: boolean;                        // true when firstAge > 0: one pick when built (ruling 5)
}

/**
 * How a projectile or shot is drawn, chosen by the simulation from the source form (src/data/ages.ts SHOT_LOOK).
 * 'bolt' is a crossbow/ballista bolt; lightning is 'arc' (FxSink.bolt draws lightning). 'beam' is a laser/energy line.
 */
export type ShotLook = 'arrow' | 'stone' | 'shell' | 'bolt' | 'tracer' | 'beam' | 'glob' | 'arc';

// ---------- static data (config.ts) ----------

export interface TrackDef { name: string; tip: string; max: number; cost: number; growth: number }

export interface TowerBase {
  dmg: number; rate: number; range: number;
  radius: number; slow: number; dur: number; chain: number; width: number;
  buffDmg: number; buffRate: number; income: number;
}

export interface TowerDef {
  id: TowerId; name: string; role: string; color: string; cost: number; blurb: string;
  base: TowerBase;
  tracks: [TrackDef, TrackDef, TrackDef]; // track 0 is the unlimited one
}

export interface EnemyDef {
  id: EnemyId; name: string; color: string;
  hp: number; speed: number; r: number; gold: number; xp: number;
  w: number;      // wave-budget weight
  armor: number;  // flat damage reduction per hit at wave 1 (scales with the wave); 0 = none
  shield: number; // regenerating shield as a fraction of max hp; 0 = none
  split: number;  // mites spawned on death; 0 = none
  heal: number;   // fraction of max hp healed per second to nearby enemies; 0 = none
  lives: number;  // lives lost when it leaks
  boss: boolean;
}

export interface TowerMods {
  dmg: number; multi: number; radius: number; chain: number; width: number;
  slow: number; freeze: number; spread: number; power: number; income: number;
}

// Global multipliers built from permanent upgrades + picked perks.
export interface Mods {
  dmg: number; rate: number; range: number; gold: number; xp: number;
  crit: number; critMul: number; cost: number;
  execute: number; boom: number; echo: number; interest: number;
  t: Record<TowerId, TowerMods>;
  /** Items only (a machine's own set): share of the gold spent on the machine that it pays after each cleared
   *  wave (Dividend Unit). Absent or 0 = none. */
  dividend?: number;
}

export interface PerkDef {
  id: string; name: string; desc: string;
  rarity: 0 | 1 | 2;   // common, rare, epic
  needs?: TowerId;      // only offered once the player owns this tower type
  max?: number;         // stack limit; unlimited if absent
  instant?: 'lives';    // applied once when picked instead of through Mods
  apply(m: Mods, n: number): void; // n = how many times this perk was picked
}

export interface WaveSpawn { t: number; type: EnemyId; ageBoss?: boolean } // ageBoss: this boss is the age boss (Mammoth ... Harvester)
export interface WaveDef {
  w: number;
  theme: 'mixed' | 'rush' | 'horde' | 'heavy' | 'boss';
  boss: boolean;
  groups: { type: EnemyId; count: number }[]; // for the "next wave" preview
  spawns: WaveSpawn[];                         // sorted by t (seconds from wave start)
  dur: number; hpMul: number; gold: number;
  /** Added for ages: the wave carries its age's boss (waves 30, 60, ..., 150; Harvester every 30 after). */
  ageBoss?: boolean;
}

export type MetaId = 'dmg' | 'gold' | 'start' | 'xp' | 'lives' | 'crit' | 'heirloom'; // heirloom: added with ages (cheaper age steps)
export type MetaLevels = Partial<Record<MetaId, number>>;
export interface MetaDef { id: MetaId; name: string; desc: string; max: number }

// ---------- lane (path.ts) ----------

export interface PathPoint { x: number; y: number; hx: number; hy: number }
export interface Path {
  len: number; n: number;
  px: Float32Array; py: Float32Array; tx: Float32Array; ty: Float32Array; // samples every 0.05 tiles
  blocked: Uint8Array;          // COLS*ROWS, 1 where the lane runs (not buildable)
  pts: [number, number][];      // corner points (tile centres)
  at(d: number, off: number, out: PathPoint): PathPoint;
}

// ---------- live entities (owned and mutated by the simulation, read by the renderer) ----------

// Derived stats after levels, tier, perks, meta and Rally boosts.
export interface TowerStats {
  dmg: number; rate: number; range: number; crit: number;
  radius: number; slow: number; dur: number; chain: number; width: number; multi: number;
  buffDmg: number; buffRate: number; income: number; bounty: number;
  // ---- added for abilities (set by ability `stats` hooks; read by the core's targeting and fire code) ----
  // These are optional so that old object literals still compile; the simulation always fills them
  // (emptyStats() in game.ts). Treat undefined as the default given.
  minRange?: number;   // tiles; enemies closer than this cannot be targeted (Artillery). default 0
  bigFirst?: number;   // 1 = target bosses, then large (r >= 0.2), then by mode (Heartseeker). default 0
  falloff?: number;    // crowd-falloff start for this tower's area hits (SPLASH_SOFTCAP 8 by default; Heavy Payload 16)
  linger?: number;     // poison linger after leaving a pool/cloud, seconds (default 2; Long Rot 8)
  jump?: number;       // storm jump range in tiles (default 1.6; Leaping Arc 3.0)
}

export interface Tower {
  id: number; type: TowerId; def: TowerDef;
  c: number; r: number;          // tile column / row
  x: number; y: number;          // centre in tiles (c + 0.5, r + 0.5)
  lv: [number, number, number];  // levels of the three tracks
  /** @deprecated Mk tier. Still computed by game.ts so the current renderer and UI keep working; the
   * simulation-core agent removes Mk tiers (BUILD.md ruling 4: a tower's rank is its age) and the renderer/UI
   * agents switch to `age`. Do not write new code against it. */
  tier: number;                  // 0 = Mk I, 1 = Mk II, ...
  spent: number;                 // total gold put in (purchase + upgrades)
  mode: TargetMode;
  s: TowerStats;
  angle: number;                 // where the head points
  cd: number;                    // seconds until it can fire again
  charge: number;                // 0..1 progress towards the next shot (for charge-up visuals)
  recoil: number;                // set to 1 on firing, decays to 0 (the simulation decays it)
  buffed: boolean;               // currently boosted by a Rally
  kills: number; dealt: number;
  born: number;                  // game.time when built
  /** @deprecated see `tier`; use `advancedAt`. */
  tierAt: number;                // game.time of the last tier-up (-1 if never)

  // ---- ages and abilities (BUILD.md rulings 3-6, FINAL.md section 4) ----
  age: AgeIx;                    // the tower's own age; built in its family's first age, +1 per advance. Rank = age.
  form: FormId;                  // `${type}.${AGE_IDS[age]}`; kept in step with age by the simulation (for the renderer)
  ageUps: number;                // track levels bought in the current age. Before Future: 0..UPGRADES_PER_AGE (5);
                                 // at 5 the only purchase is advance(). Reset to 0 by advance(). In Future: counts, no limit.
  paths: [number, number, number]; // ability tiers owned on paths A, B, C (0..family picks). Sum <= picks taken.
  pendingPicks: number;          // banked picks ("Later", or a build pick not yet taken); never expire; lost on sell
  lastPick: -1 | PathIx;         // path of the most recent pick taken on this tower (-1: none or no longer changeable)
  lastPickWave: number;          // game.wave when lastPick was taken; changePick() is allowed while game.wave === lastPickWave
  advancedAt: number;            // game.time of the last advance (-1 if never): morph animation
  // ---- ability marks for drawing (written by ability code / the simulation, read-only for the renderer) ----
  meter: number;                 // 0..1 arc on the base (Wind-Up, timers like Flash Freeze, Kill Shot charge); -1 = none
  pips: number; pipsMax: number; // counter ring: pips filled of pipsMax (Barrage 8, Golden Shot 12, ...); pipsMax 0 = none
  marks: number;                 // TowerMark bits (TM_* in src/data/marks.ts): showpiece ring, pick waiting, champion, ...
  link: number;                  // id of a tower this one draws a tether to (Rally Champion), -1 = none
  // ---- the machine container (mastery rework, stage 0b; concept/docs/MASTERY_BUILD_PLAN.md 2.0, 2.1) ----
  /** The machine this tower is a module of. The simulation sets it on every tower it builds or restores;
   *  optional so fixtures and fakes need not. A legacy machine (old API) has exactly one module. */
  host?: Machine;
  /** Stage 1: core grade 0..5 (shown I..VI) of a machine's module = core nodes its machine owns in this lane
   *  minus 1; its power step, as `age` is a legacy tower's. Undefined for a legacy tower. For a module `age` and
   *  `form` only say how it LOOKS (they follow the machine's frame) and `lv`, `ageUps`, `pendingPicks` stay 0. */
  grade?: number;
}

/** Mastery node id (`spine:...`, `tier:...`, `syn:...`): the typed NodeId lives in src/mastery/contract.ts. */
export type NodeIdString = string;

/**
 * A machine: the one thing that stands on a tile (mastery rework; MASTERY_BUILD_PLAN.md 2.0, MASTERY.md).
 * Its modules are Towers, one per installed mastery, all on the machine's tile; each fires by itself.
 * Two kinds:
 *  - a machine built with buildMachine(): it has a level (bought with gold: buyLevel), mastery points
 *    (min(level, the level cap of the world age)) and the nodes it bought with them (buyNode). A lane's first
 *    core node installs that mastery as a module; further core nodes raise the module's `grade`; tier nodes are
 *    the module's ability tiers (`paths`); synergy nodes are owned (their effects come in stage 3).
 *  - a legacy machine (`legacy` true): what the old API's build() makes. Exactly one module, upgraded through
 *    tracks, age steps and picks as before; level 0, no points, no nodes.
 * A Machine IS a MachineBuild of src/mastery/model.ts ({ level, worldAge, nodes }): pass it to canBuy, cost,
 * pointsLeft, routeTo, nextNode, canRefund ... of the model for every legality, price and "why not" question.
 * Owned and mutated by the simulation; read-only for everyone else.
 */
export interface Machine {
  id: number;                    // its own id (a legacy machine has its module's id)
  c: number; r: number;          // tile column / row
  x: number; y: number;          // centre in tiles (c + 0.5, r + 0.5)
  legacy: boolean;               // built by the old API: one module with tracks; none of the tree applies
  level: number;                 // levels bought, overdrive levels included (a new machine has 1; legacy: 0)
  /** World age the tree sees: index into MASTERY_RULES.worldAges (0 Industrial, 1 Modern, 2 Future), from the
   *  game's world age (GameApi.masteryAge). Gates the grade columns and sets the level cap. */
  worldAge: number;
  points: number;                // mastery points it has now: min(level, level cap of worldAge, pointCap)
  pointsLeft: number;            // points not spent on nodes
  overdrive: number;             // levels above the level cap of worldAge: power, no point until the cap rises
  /** Gold put into the machine. buildMachine machines: everything (placing and levels); each module's
   *  Tower.spent is then its share of it (by points in its lane). Legacy: 0, the gold is in the module's
   *  Tower.spent. Either way GameApi.machineGold(m) is the machine's whole gold. */
  spent: number;
  nodes: readonly NodeId[];      // mastery nodes owned, in the order they were bought (empty for legacy)
  modules: readonly Tower[];     // installed modules in install order; every one has host === this machine
  /** The main module: the lane with the most points spent in it (the first installed when equal); null for a
   *  machine without modules. towerAt() returns it. */
  main: Tower | null;
  frame: AgeIx;                  // the machine's frame (looks): the world age, kept in step by the simulation
  mode: TargetMode;              // the machine's targeting control (setMachineMode); a new weapon takes it
  /** Its item slots in order: the id of the item fitted in each (src/mastery/data/items.ts ITEMS), null for a
   *  free slot; the same list as MachineSheet.items and MachineBuild.items. items.length === itemSlots, so a
   *  free slot is a null entry. A legacy machine has none ([]). */
  items: readonly (ItemId | null)[];
  /** Item slots the machine has now: the model's itemSlots(level) (ITEM_RULES.slotsAtLevel). Legacy: 0. */
  itemSlots: number;
}

/** What a machine did, for visuals and sound (FxSink.machineEvent). */
export type MachineEvent = 'place' | 'level' | 'node' | 'refund' | 'sell' | 'move' | 'item'; // 'item': one was fitted or taken off

/** Whether an item can be fitted to a machine now, and why not (GameApi.fitQuote). */
export interface FitQuote {
  ok: boolean;                   // fitItem(m, item, slot) would do it now
  /** Why not; null when ok. 'unknown': no such item. 'use': the item is used from the stash, not fitted.
   *  'stash': the stash holds no such item. 'machine': a legacy machine, or one not on the board.
   *  'slot': the slot asked for does not exist or is taken. 'full': no slot is free.
   *  'duplicate': the machine already carries this item (ITEM_RULES.stackOnOneMachine is false). */
  reason: null | 'unknown' | 'use' | 'stash' | 'machine' | 'slot' | 'full' | 'duplicate';
  slot: number;                  // the slot it would go into: the one asked for, else the first free one; -1 = none
  /** True when the item only works on a mastery (ItemDef.mastery) this machine does not run: it can be fitted
   *  and does nothing until that lane is installed. Say so on the card. */
  idle: boolean;
}

/** What taking an item off a machine would do (GameApi.takeOffQuote). */
export interface TakeOffQuote {
  ok: boolean;                   // the slot holds an item and the machine is on the board
  item: ItemId | null;           // the item in the slot
  pause: number;                 // seconds the machine's weapons would stand still (0 inside the undo window)
}

/** Price of placing one more machine (GameApi.machineQuote). */
export interface MachineQuote {
  ok: boolean;                   // false when the game is over or the board holds MAX_MACHINES machines
  cost: number;                  // gold: the price of level 1 x MACHINE_PRICE_GROWTH per machine on the board
  afford: boolean;               // ok && gold >= cost
  machines: number;              // machines that count for the price (legacy machines do not)
}

/** Quote for machine levels (GameApi.levelQuote). count is 1, 5, 10 or Infinity ("max"). */
export interface LevelQuote {
  levels: number;                // levels current gold buys of `count` (0 if none)
  cost: number;                  // their price together; the price of ONE level when levels is 0
  fullCost: number;              // the same before a Parts Depot's discount (the panel strikes it through)
  toLevel: number;               // the machine's level after buying them
  points: number;                // mastery points those levels give at once
  overdrive: number;             // how many of them are overdrive levels (their points come when the cap rises)
}

/** Quote for one mastery node on one machine (GameApi.nodeQuote). The reasons a node cannot be bought, in
 *  words, come from the model: canBuy(machine, node).reasons and reasonText (src/mastery/model.ts). */
export interface NodeQuote {
  known: boolean;                // the node exists in the tree
  owned: boolean;
  ok: boolean;                   // can be bought now (requirements, world age and points)
  cost: number;                  // points it costs this machine (an install's price depends on lanes run); owned: what a refund returns
  pointsLeft: number;            // the machine's unspent points
  refundable: boolean;           // owned and nothing owned depends on it
  refundPause: number;           // seconds the machine's weapons would stand still after refunding it (0 inside the undo window)
}

/** What a node would change, for its card (GameApi.nodeOffer). */
export interface NodeOffer {
  node: NodeId;
  kind: 'core' | 'tier' | 'synergy';
  mastery: TowerId;              // its lane (a synergy: its first lane)
  /** The module it changes; null when it would install one (grade-I core node) or the lane is not installed. */
  module: Tower | null;
  tierId: TierIdString | null;   // tier nodes
  numbers: string;               // tier nodes: the card's number line in this machine's real values ('' otherwise)
  before: StatView | null;       // the module as it is (null when it is not installed)
  after: StatView | null;        // the module with this node (a new module's stats for an install); null for synergies
}

/** Panel readout of a machine (GameApi.machineView; allocates: UI only). */
export interface MachineView {
  level: number;
  levelCap: number;              // level cap of the world age: levels past it are overdrive
  pointCap: number;
  points: number; pointsSpent: number; pointsLeft: number; overdrive: number;
  levelMul: number;              // damage and payout multiplier of its levels: (1 + perLevel.damagePct / 100) ^ level
  gold: number;                  // gold in the machine (machineGold)
  sellValue: number;
  patron: number;                // level-price multiplier from a Parts Depot nearby (1 = none)
  nextLevel: number;             // gold for the next level (after discounts)
  /** One entry per installed mastery, in install order. */
  lanes: { mastery: TowerId; module: Tower; grade: number; points: number; main: boolean }[];
  synergies: NodeId[];           // synergy nodes owned
}

export interface Enemy {
  id: number; type: EnemyId; def: EnemyDef; wave: number;
  d: number; off: number;                         // distance along the lane, lateral offset
  x: number; y: number; hx: number; hy: number;   // position and unit heading
  r: number;
  hp: number; maxHp: number; shield: number; maxShield: number; armor: number;
  speed: number;                                  // current base speed (before slows)
  slow: number; slowUntil: number; frozenUntil: number;
  poison: number; poisonUntil: number;            // lingering poison damage per second
  flash: number;                                  // set to 1 when hit, decays to 0
  alive: boolean; boss: boolean;
  gold: number; xp: number;

  // ---- ages: drawing only (BUILD.md ruling 9) ----
  age: AgeIx;                    // world age when it spawned; picks the unit sprite (`${AGE_IDS[age]}.${type}`)
  walk: number;                  // distance walked in tiles, for the walk cycle (frame = floor(walk * k) % frames); == d unless shoved
  ageBoss: boolean;              // the age boss of its world age (Mammoth, War Elephant, Siege Tower, Ironclad Locomotive, Tank,
                                 // Harvester): type 'boss' with boss = true, drawn as AGES[age].boss, tougher (AGE_BOSS in data/ages.ts)
  elite: boolean;                // an elite of its wave (ENEMY_SPREAD.elite chance, x eliteHp health), set at spawn

  // ---- the nine shared statuses (FINAL.md section 3; rules and the only write path: src/abilities/statuses.ts) ----
  // Every status is a plain value plus an "until" game time; a status is active while game.time < until.
  // Never write these directly from ability code: call the functions in statuses.ts (they enforce stacking,
  // caps, boss rules and the live-cap rule). Reading is fine anywhere.
  // Slowed: slow, slowUntil (above). slowSrc = id of the tower whose slow is current (Spreading Chill), 0 = none.
  slowSrc: number;
  // Frozen: frozenUntil (above). Immune until frozenUntil + FREEZE_IMMUNE.
  // Poisoned: poison, poisonUntil (above). poisonSince = game.time the current poisoning began (Build-up), -1 = none.
  poisonSince: number;
  // Burning: burn per second, through armour.
  burn: number; burnUntil: number;
  // Exposed: takes x(1 + exposed) damage from everything; cap 0.5.
  exposed: number; exposedUntil: number;
  // Cracked: armour counts x(1 - cracked); shields do not regenerate while cracked; cap 1.
  cracked: number; crackedUntil: number;
  // Shoved: lifetime push budget spent (tiles) and the time of the last accepted push (one per 0.25 s).
  pushed: number; pushAt: number;
  // Gilded: kill gold x(1 + gilded) (Treasury kill-gold bonuses together capped at x4).
  gilded: number; gildedUntil: number;
  // Charged: storms jump to it from 1.5x their jump range (cap 3.5 tiles). chargeSrc = id of the Static Charge storm, 0 = none.
  chargedUntil: number; chargeSrc: number;
  // ---- per-enemy ability fields (owned by the ability modules named) ----
  maxHp0: number;                // max health at spawn; Wither shrinks maxHp down from this (plague.corrosion.3)
  stumbleUntil: number;          // Delirium: walks backwards while time < stumbleUntil (plague.carrier.3); next stumble >= stumbleUntil + 2
  shakePaid: number;             // Shakedown: share of kill gold already paid out (treasury.toll.3), 0..1
  pinAt: number;                 // Pin Down: time of the last Pin Down shove (marksman.executioner.3)
  eflags: number;                // EF_* bits in src/data/marks.ts (carrier, shatter field, ...)
  // ---- for drawing ----
  marks: number;                 // SM_* status bits (src/data/marks.ts), refreshed by the simulation once per step; renderer reads only
}

// Lobbed projectile in flight: a Bombard shell or a Plague glob.
export interface Shell {
  kind: 'bombard' | 'plague';
  x0: number; y0: number; x1: number; y1: number;
  t0: number; dur: number; // launched at game.time t0, lands at t0 + dur
  radius: number;
  look: ShotLook;          // 'stone' | 'shell' | 'glob' | 'beam' (Nova Cannon) ... from the source form
  age: AgeIx;              // source tower's age (sprite variant)
  size: number;            // draw scale, 1 = normal (The Big One 2, bomblets 0.5)
  high: number;            // arc height factor, 1 = normal (Artillery / Skyfall higher)
}

/** What a zone is, for drawing and for the pool cap (only 'pool' counts against MAX_ZONES). */
export type ZoneKind = 'pool' | 'miasma' | 'cloud' | 'scar' | 'dust' | 'road' | 'field' | 'wave' | 'strike';
// pool: Plague pool. miasma: permanent cloud round a Plague (corrosion.4). cloud: carrier cloud (follows an enemy).
// scar: Afterglow line (x,y)-(x1,y1). dust: Gold Dust patch. road: Golden Road strip (x,y)-(x1,y1), radius r.
// field: Long Throw field marker. wave: Riptide wave front. strike: Skystrike target marker (lands at `until`).

// Something lying on the board.
export interface Zone {
  x: number; y: number; r: number; born: number; until: number; // until = Infinity for permanent zones
  kind: ZoneKind;
  x1: number; y1: number;  // second end point for line kinds (scar, road); equal to x, y otherwise
  fam: TowerId;            // family that made it (colour)
}

export interface RunStats {
  kills: number; leaked: number; goldEarned: number; dealt: number; bestHit: number;
  byTower: Record<TowerId, { dealt: number; kills: number; built: number }>;
}

// ---------- simulation -> visuals / sound ----------

export type TextKind = 'dmg' | 'crit' | 'gold' | 'info';
// 'tier' is the deprecated Mk tier-up. 'advance' = age step (morph), 'pick' = an ability tier was taken.
export type TowerEvent = 'fire' | 'place' | 'upgrade' | 'tier' | 'sell' | 'advance' | 'pick';

// The simulation only calls these; it never touches the canvas. All coordinates in tiles.
export interface FxSink {
  // `look` (optional, added for ages): how to draw the shot; absent = the old neon look. The simulation passes
  // SHOT_LOOK[family][age]. `age` is the source tower's age.
  tracer(x0: number, y0: number, x1: number, y1: number, color: string, look?: ShotLook, age?: AgeIx): void; // Shooter shot
  beam(x0: number, y0: number, x1: number, y1: number, width: number, color: string, look?: ShotLook, age?: AgeIx): void; // Marksman
  bolt(points: number[], color: string): void; // Storm lightning, flat [x0, y0, x1, y1, ...] (always look 'arc')
  ring(x: number, y: number, r: number, color: string): void;  // Snare pulse, shock rings
  blast(x: number, y: number, r: number, color: string): void; // Bombard impact, chain-reaction pops
  hit(x: number, y: number, color: string): void;              // small impact spark
  death(e: Enemy): void;
  spawn(e: Enemy): void;   // called for bosses only
  leak(e: Enemy): void;    // an enemy reached the exit
  text(x: number, y: number, str: string, kind: TextKind, color?: string): void; // color: optional tint for info texts (e.g. the tower colour)
  shake(amount: number): void; // 0..1
  towerEvent(t: Tower, kind: TowerEvent): void;
  // ---- added for ages and abilities ----
  /** The world advanced to `age` after wave `wave` (the board sweep from top to bottom starts now). */
  worldAge(age: AgeIx, wave: number): void;
  /**
   * One-shot visual of an ability: `tier` is the tier id ('shooter.volley.5' = Barrage burst), drawn at (x, y),
   * or along (x, y)-(x1, y1) for line effects (pass x1 = x, y1 = y otherwise), with radius r. src may be null.
   * The renderer maps tier ids to visuals and draws a generic ring in the family colour for ids it does not know.
   */
  ability(tier: TierIdString, x: number, y: number, x1: number, y1: number, r: number, src: Tower | null): void;
  /** Added in stage 1 (optional: old sinks need not have it): a machine was placed, levelled, bought or
   *  refunded `node`, was sold or moved. Module events still come through towerEvent: 'place' when a mastery is
   *  installed, 'upgrade' when its grade rises, 'pick' when it gains a tier, 'sell' when it goes. */
  machineEvent?(m: Machine, kind: MachineEvent, node?: NodeId): void;
}

export type SfxSink = (name: SoundName, opts?: PlayOptions) => void;

// What the renderer reads every frame.
export interface RenderState {
  readonly time: number;
  readonly towers: readonly Tower[];
  readonly enemies: readonly Enemy[];
  readonly shells: readonly Shell[];
  readonly zones: readonly Zone[];
  readonly path: Path;
  readonly lives: number;
  readonly maxLives: number;
  readonly wave: number;
  readonly over: boolean;
  readonly worldAge: AgeIx;      // board and swarm age (BUILD.md ruling 8)
  readonly worldAgeAt: number;   // game.time of the last world advance (-1 before the first): board sweep animation
  /** Added for the mastery rework (stage 0b): the machines on the board, one per occupied tile, in build order.
   *  `towers` stays the flat list of their modules. Optional: fakes and old states need not have it. */
  readonly machines?: readonly Machine[];
}

/** Result of upgradeQuote (fields beyond the first three added for ages). */
export interface UpgradeQuote {
  levels: number; cost: number; maxed: boolean;
  /** true when this tower has taken its 5 upgrades in an age before Future: the Advance is the efficient buy;
   * with count 1 an overtime level at a surcharge can still be bought (see overtime below). */
  needAdvance: boolean;
  /** upgrades left in this age before the age step (5 - ageUps), Infinity in Future. */
  leftInAge: number;
  /** Overtime (fourth pass): at 5/5 before Future, a single level (count 1) can still be bought: overtime = true,
   *  cost = its price including the surcharge, levels = 1 when affordable (else 0), surcharge = the factor over
   *  the normal price (OVERTIME_MUL ^ overtime levels taken this age + 1). needAdvance stays true (Advance is
   *  offered as before). Absent / false otherwise; with count > 1 at 5/5 nothing is bought. */
  overtime?: boolean;
  surcharge?: number;
}

/** Quote for the age step of one tower. */
export interface AdvanceQuote {
  ready: boolean;          // ageUps === 5 and age < future
  toAge: AgeIx | -1;       // -1 in Future
  toForm: FormId | null;   // form after the step
  cost: number;            // price after discounts (Patron, Fire Sale); 0 when not ready
  fullCost: number;        // price before Patron (UI strikes it through when different)
  afford: boolean;         // ready && gold >= cost
}

/** Numbers shown on a pick card: a tower's stats plus its dps, as they would be. */
export interface StatView extends TowerStats {
  dps: number;
  /** Added by the simulation core: false when the tower's tiers change what a shot does in ways dps cannot
   *  count (bomblets, pierces, bounces, volleys ...): show the stat lines without a DPS figure. Absent = true. */
  dpsKnown?: boolean;
  /** hitsPerShot() of the tower as it would be (fourth pass): "up to N targets" before and after a pick. */
  hits?: number;
}

/** One card of the pick sheet (FINAL.md 5.1). */
export interface PickCard {
  path: PathIx;
  owned: number;           // tiers owned on this path before the pick
  tierId: TierIdString | null; // the offered tier (`family.path.${owned + 1}`); null if the path is complete
  numbers: string;         // the card's number line in this tower's real values, e.g. "Targets 2 → 3 · DPS 96 → 144"
  before: StatView;        // the tower as it is (for an advance sheet: as it is now, before the age step)
  after: StatView;         // with this tier (for an advance sheet: after the age step AND this tier)
}

/** "Boosted by" readout for the tower panel (FINAL.md section 3, free improvements). */
export interface BoostInfo {
  rallyId: number;         // id of the Rally whose boost won, 0 = none
  dmg: number; rate: number; // boost fractions applied (0.34 = +34%)
  rangeAdd: number;        // Lookout, tiles
  cool: number; pay: number; // Cool Heads / Paymaster rate multipliers (1 = none)
  notes: string[];         // short extra lines ('Mentor x2', 'Champion'); may be empty
}

/** Events for the shell; collected by the simulation and handed out by takeEvents(). */
export type GameEvent =
  | { kind: 'worldAge'; age: AgeIx; wave: number }                // the world advanced (after the age-boss wave)
  | { kind: 'tech'; age: AgeIx; unlocked: TowerId[] }             // tech level raised; one epic perk pick queued
  | { kind: 'pick'; towerId: number; reason: 'build' | 'advance' } // a tower gained a banked pick (UI may open the sheet)
  | { kind: 'ageBoss'; age: AgeIx; wave: number }                 // an age-boss wave was sent
  // an epic pick was queued. 'level' (machines): the first machine of the run reached level 10, 20 ... 60
  | { kind: 'epic'; source: 'tech' | 'wonder' | 'level' };

export interface MoveQuote { ok: boolean; cost: number; afford: boolean }

export interface GameOptions {
  fx?: FxSink; sfx?: SfxSink; meta?: MetaLevels; seed?: number;
  /** Added for the Tower Lab (src/lab): a custom lane as tile-centre waypoints (default WAYPOINTS). With a custom
   *  lane the Greenwood scenery plots are not blocked. Not saved in a RunSave. */
  waypoints?: readonly (readonly [number, number])[];
  /** Added in stage 0c: the world clock of this game (default WORLD_CLOCK of src/data/ages.ts, today's game).
   *  For tests and tools that run the rework's clock before the game is switched. Not saved in a RunSave. */
  clock?: WorldClock;
}

// Implemented by `class Game` in game.ts: `new Game(opts: GameOptions)`.
export interface GameApi extends RenderState {
  readonly gold: number;
  readonly level: number; readonly xp: number; readonly xpNext: number;
  readonly pendingPerks: number;       // level-ups waiting for a pick; the shell pauses while > 0
  readonly started: boolean;           // false until start() sends wave 1
  readonly nextWaveIn: number;         // seconds until the next wave goes out by itself (Infinity before start)
  readonly mods: Mods;
  readonly perks: ReadonlyMap<string, number>;
  readonly stats: RunStats;

  step(dt: number): void;              // advance the simulation; the shell calls it with a fixed 1/60

  canBuild(c: number, r: number): boolean;
  towerAt(c: number, r: number): Tower | null;
  cost(type: TowerId): number;         // current price of one more tower of this type
  build(type: TowerId, c: number, r: number): Tower | null; // null if blocked or too expensive
  // count is 1, 10 or Infinity ("max"). levels = how many levels current gold buys (0 if none);
  // cost = total price of those levels, or the price of ONE level when levels is 0.
  // Five-per-age rule (BUILD_PLAN.md "Semantics"): before Future, count is clamped to 5 - ageUps, so x10/Max
  // stop at the age step; at 5/5 needAdvance is true and only single overtime levels can be bought (see UpgradeQuote).
  upgradeQuote(t: Tower, track: Track, count: number): UpgradeQuote;
  upgrade(t: Tower, track: Track, count: number): number; // returns levels bought
  sellValue(t: Tower): number;
  sell(t: Tower): number;
  // Move (fourth pass, lead's ruling): a tower moves to any free buildable tile for MOVE_PRICE (10%) of the gold
  // spent on it; two towers swap places for 10% of the cheaper one's gold spent. A moved tower does not fire for
  // MOVE_PAUSE (2) seconds (optional members: the dev fake lacks them). ok = false when the move is not allowed (tile not free, same tile, game over);
  // afford = enough gold. moveTower / swapTowers return true when done.
  moveQuote?(t: Tower, c: number, r: number): MoveQuote;
  moveTower?(t: Tower, c: number, r: number): boolean;
  swapQuote?(a: Tower, b: Tower): MoveQuote;
  swapTowers?(a: Tower, b: Tower): boolean;
  setMode(t: Tower, mode: TargetMode): void;
  // Damage per second against ONE enemy (fourth pass: the same meaning for every family; 0 for Rally and Treasury).
  // Shooter: its shots on one target (Twin-Link's extra targets not counted); Bombard, Snare, Marksman: one enemy
  // in the blast, pulse or beam; Storm: the first strike (plus Rebound's strikes on a lone target); Plague: what one
  // enemy standing in its pools takes (pool plus lingering poison).
  dps(t: Tower): number;
  /** How many enemies one shot can hurt at full strength (up to): Twin-Link targets, the blast's crowd falloff,
   *  the beam's crowd per crossing, the chain or tree, Infinity for pools and pulses (every enemy inside). With
   *  dps(t) the panel can say "X per second, up to N targets"; never multiply the two. 0 for Rally and Treasury. */
  hitsPerShot?(t: Tower): number;

  start(): void;                       // sends wave 1
  nextWave(): WaveDef;                 // recipe of the wave that goes out next
  callBonus(): number;                 // gold paid if the next wave is called right now
  callWave(): number;                  // send the next wave now; returns the bonus paid
  // Added by sim: false while 2 waves are still spawning or 300+ enemies are alive; callWave()
  // then does nothing and callBonus() is 0 (keeps spam-calling from flooding a phone). Grey out the button.
  readonly canCall?: boolean;
  perkChoices(): PerkDef[];            // three options while pendingPerks > 0 (stable until picked)
  pickPerk(id: string): void;

  // ---------- ages and abilities (added by the architect; semantics in concept/docs/BUILD_PLAN.md) ----------
  readonly wavesToAdvance: number;     // waves still to be SENT before the world advances: 30 - (wave % 30) style count;
                                       // 0 while the age-boss wave is out and the world has not advanced yet; Infinity in Future
  readonly techLevel: AgeIx;           // highest age any tower reached this run; never goes down (selling does not lower it)
  readonly pendingEpic: number;        // epic perk picks queued (tech level, Wonder); offered before level-up perks
  readonly picksWaiting: number;       // sum of pendingPicks over all towers (HUD "2 picks waiting")
  isUnlocked(type: TowerId): boolean;  // techLevel >= FAMILIES[type].unlockTech
  modes(t: Tower): TargetMode[];       // targeting modes offered for this tower now ([] = no targeting control)
  advanceQuote(t: Tower): AdvanceQuote;
  /** Pays the age step, morphs the tower, then takes the pick on `path`, or banks it when path is null ("Later").
   * Returns false (and changes nothing) when not ready, not affordable, or the path is complete. */
  advance(t: Tower, path: PathIx | null): boolean;
  /** Spends one banked pick on `path`. False if none banked or the path is complete. */
  pick(t: Tower, path: PathIx): boolean;
  canChangePick(t: Tower): boolean;    // lastPick >= 0 && wave === lastPickWave
  /** Moves the most recent pick to another path for free (removes that tier, adds the other path's next tier). */
  changePick(t: Tower, path: PathIx): boolean;
  /** The three cards for this tower's next pick. forAdvance: numbers include the age step (Advance sheet). */
  pickOffer(t: Tower, forAdvance: boolean): PickCard[];
  boostInfo(t: Tower): BoostInfo;
  epicChoices(): PerkDef[];            // three epic perks while pendingEpic > 0 (stable until picked)
  pickEpic(id: string): void;
  /** Events since the last call, oldest first; the list is handed over (the simulation starts a new one). */
  takeEvents(): GameEvent[];
  /** Added by the UI: true while no wave is spawning and no enemy is alive (the gap between waves, where
   *  waiting level-up perks open by themselves). Optional; without it the shell waits for an empty board. */
  readonly inGap?: boolean;
  // ---- added by the simulation core for the tower panel (family views; optional so fakes need not have them) ----
  /** Rally Champion: make `towerId` this Rally's champion (rally.banner.2). False if not allowed. */
  makeChampion?(rally: Tower, towerId: number): boolean;
  /** Family-specific panel numbers for a tower (allocates: UI only). */
  familyView?(t: Tower): FamilyView;
  /** Whether dps(t) is an honest figure for this tower's build (see StatView.dpsKnown). */
  dpsKnown?(t: Tower): boolean;
  /** The run as it stood at the start of the current wave (taken by the game each time a wave is sent), for
   *  saving; null before the first wave. Plain JSON: store it with JSON.stringify. Restore: Game.fromSave.
   *  snapshot(true): a RunSave of THIS moment instead (valid before the first wave too; null only when the
   *  run is over): the board as it stands now (machines, levels, nodes, items, stash, picks waiting, rng).
   *  A wave in progress is not saved: Continue sends the oldest wave still on the board again from its start,
   *  on an empty board, and what the run received since that wave was sent is taken back, so that reloading
   *  cannot farm it: gold and the xp bar fall back by what they gained (never below zero), the run's
   *  statistics go back to that moment, and the gate gets back what it lost to that wave. What cannot be
   *  taken back because it is spent (gold put into machines, xp that became a level of the player) is carried
   *  as RunSave.owed and paid back first by what the run earns after Continue: a wave never pays twice, and
   *  purchases, levels and items stay. With no wave on the board nothing is taken back. */
  snapshot?(now?: boolean): RunSave | null;
  /** Exact cards for changing the last pick (canChangePick true; [] otherwise). `before` is the tower as it is;
   *  for path p, `after` is the tower with its last pick removed and p's next tier taken instead; the card of the
   *  current path offers the tier it already has (`kept` true, after = before). */
  changeOffer?(t: Tower): (PickCard & { kept: boolean })[];

  // ---------- the machine container (mastery rework, stage 0b; optional so fakes need not have them) ----------
  // towerAt() keeps returning the tower (the machine's main module); sell / moveTower / swapTowers of a tower act
  // on its whole machine through the members below, with the same prices and results as before for a machine
  // with one module.
  /** The machine on a tile, or null. */
  machineAt?(c: number, r: number): Machine | null;
  /** Gold in a machine: its own `spent` plus every module's `spent` (what sale and move prices are taken from). */
  machineGold?(m: Machine): number;
  machineSellValue?(m: Machine): number;
  /** Sells the machine with all its modules; returns the gold refunded (0 if it is not on the board). */
  sellMachine?(m: Machine): number;
  machineMoveQuote?(m: Machine, c: number, r: number): MoveQuote;
  moveMachine?(m: Machine, c: number, r: number): boolean;
  machineSwapQuote?(a: Machine, b: Machine): MoveQuote;
  swapMachines?(a: Machine, b: Machine): boolean;

  // ---------- machines with a mastery tree (stage 1; MASTERY.md, src/mastery/contract.ts rules 1-6) ----------
  // Legality and prices in points come from the one tree model (src/mastery/model.ts); a Machine can be passed
  // to its functions as a MachineBuild. Everything below refuses a legacy machine (false / 0 / a quote that
  // buys nothing), and the old upgrade / advance / pick refuse a module of a buildMachine machine.
  /** World age the tree sees now: index into MASTERY_RULES.worldAges (0 Industrial, 1 Modern, 2 Future), i.e.
   *  the game's world age counted from the Industrial Age (earlier ages count as 0). */
  readonly masteryAge?: number;
  /** Price of one more machine. */
  machineQuote?(): MachineQuote;
  /** Places an empty machine on a free building tile: level 1, one point, no module yet. Null if the tile is
   *  not free, the gold is short, or the board is full of machines. */
  buildMachine?(c: number, r: number): Machine | null;
  levelQuote?(m: Machine, count: number): LevelQuote;
  /** Buys up to `count` levels (as many as the gold allows); returns the levels bought. Levels have no end:
   *  past the level cap they are overdrive levels. */
  buyLevel?(m: Machine, count: number): number;
  nodeQuote?(m: Machine, node: NodeId): NodeQuote;
  /** Spends points on a node. A lane's grade-I core node installs the mastery as a new module; a further core
   *  node raises that module's grade; a tier node gives the module its next tier; a synergy node is owned.
   *  False (nothing changes) when the model refuses it. */
  buyNode?(m: Machine, node: NodeId): boolean;
  /** Takes a node back (rule 5: nothing owned may depend on it); its points return at once. Refunding a lane's
   *  grade-I core node removes the module. The machine's weapons then stand still for REFUND_PAUSE seconds per
   *  refunded node (REFUND_PAUSE_MAX at most), unless the node was bought within the last UNDO_WINDOW seconds. */
  refundNode?(m: Machine, node: NodeId): boolean;
  /** Card numbers for a node on this machine: the module it changes, before and after. Null for an unknown node. */
  nodeOffer?(m: Machine, node: NodeId): NodeOffer | null;
  /** The module of a mastery on a machine, or null. */
  moduleOf?(m: Machine, mastery: TowerId): Tower | null;
  /** Targeting for the whole machine: sets m.mode and the mode of every weapon module that offers it
   *  (modes(module)); one weapon's own mode is still set with setMode(module, mode). */
  setMachineMode?(m: Machine, mode: TargetMode): void;
  /** Modes the machine's control offers: every mode any of its weapons offers ([] = no weapon to aim). */
  machineModes?(m: Machine): TargetMode[];
  machineView?(m: Machine): MachineView;

  // ---------- the machine as a character (vision pillar 8; types in src/mastery/contract.ts) ----------
  // Sheets and offers are for screens: they allocate and are cached until the board changes (asking again for
  // the same thing returns the same object). All numbers are read from the machine's real modules. They are
  // its STANDING numbers: what builds up while it fights (Wind-Up, Crescendo, Hold the Line) is not counted,
  // so a sheet does not flicker during a wave; dps(module) keeps giving the live figure.
  // Every offer makes the purchase for real on a hidden copy of the whole board and reads both sheets there,
  // so an offer cannot disagree with what the purchase then does. Compare with src/mastery/sheet.ts diffSheets.
  /** The machine's character sheet: headline figures, then the sections 'machine', one per installed mastery
   *  (id = the mastery id, title = lane name and grade: 'Gun III'), 'items', 'synergies' (titled by the pair's
   *  name when the machine runs a pair). A legacy machine gets a sheet of its one tower. */
  machineSheet?(m: Machine): MachineSheet;
  /** What a node does to this machine. Never null for a node of the tree on a buildMachine machine:
   *  - a node it can buy now, or lacks only points or the world age for: `before` is the machine as it is
   *    (equal to machineSheet(m)), `after` the machine with the node;
   *  - a node that still needs other nodes: both sheets are of the machine once those are bought (the model's
   *    routeTo; points and world age not checked), so the change shown is this node's own;
   *  - a node it owns: `before` is the machine without the node and without the owned nodes that depend on
   *    it, `after` with the node: what the node gave.
   *  Whether it can be bought is nodeQuote's and the model's canBuy's answer, not this one's. */
  nodeSheetOffer?(m: Machine, node: NodeId): SheetOffer | null;
  /** What refunding an owned node would take away: before = as it is, after = without it. Null when the node
   *  is not owned or something owned depends on it. */
  refundSheetOffer?(m: Machine, node: NodeId): SheetOffer | null;
  /** What levels would change: after = the machine with the levels buyLevel(m, count) would buy now; when
   *  the gold buys none, with ONE more level (what the next level gives). count as for levelQuote. */
  levelSheetOffer?(m: Machine, count: number): SheetOffer | null;
  /** What fitting an item to this machine would change: after = the machine with the item in `slot` (default:
   *  its first free slot; naming a taken slot shows the swap). The stash is not checked, so the three items of
   *  a pick can be previewed on any machine. For a 'use' item: after = this machine once the item is used.
   *  Null: unknown item, legacy machine, no free slot and none named, or a duplicate the rules forbid. */
  itemSheetOffer?(m: Machine, item: ItemId, slot?: number): SheetOffer | null;
  /** What taking the item in `slot` off would change. Null for an empty slot. */
  takeOffSheetOffer?(m: Machine, slot: number): SheetOffer | null;

  // ---------- items (vision pillar 9; rules and data: src/mastery/contract.ts, src/mastery/data/items.ts) ----------
  // The new game spends its picks on items: itemChoices / takeItem instead of perkChoices / pickPerk and
  // epicChoices / pickEpic (the old tower game keeps those; both spend the same pendingEpic and pendingPerks).
  /** The run's inventory: items picked and not fitted or used, oldest first (the same id can be in it twice). */
  readonly stash?: readonly ItemId[];
  /** Picks waiting: pendingEpic + pendingPerks. */
  readonly itemPicks?: number;
  /** The three items of the pick that is waiting (stable until one is taken); [] when none waits. Epic picks
   *  come first and offer epic items (pendingEpic > 0), then level-up picks (pendingPerks > 0) by rarity. A
   *  lane's item is only offered while some machine runs that lane. */
  itemChoices?(): ItemDef[];
  /** Takes one of the current choices into the stash and uses up the pick. False if it is not among them. */
  takeItem?(id: ItemId): boolean;
  fitQuote?(m: Machine, item: ItemId, slot?: number): FitQuote;
  /** Fits an item from the stash into a free slot of the machine (`slot`, default the first free one). It then
   *  works for that machine only. Free and at once. False (nothing changes) when fitQuote says no. */
  fitItem?(m: Machine, item: ItemId, slot?: number): boolean;
  takeOffQuote?(m: Machine, slot: number): TakeOffQuote;
  /** Takes the item in `slot` off the machine and back into the stash. The machine's weapons then stand still
   *  for ITEM_RULES.unfitPause seconds, unless the item was fitted within the last UNDO_WINDOW seconds. */
  takeOffItem?(m: Machine, slot: number): boolean;
  /** Uses a 'use' item from the stash: its effect happens at once and the item is gone. False for an item
   *  that is not in the stash or is not of kind 'use'. */
  useItem?(item: ItemId): boolean;
}

/** One tower in a RunSave. */
export interface TowerSave {
  /** Stage 1: core grade 0..5 of a buildMachine machine's module; absent for a legacy tower. */
  grade?: number;
  id: number; type: TowerId; c: number; r: number; lv: [number, number, number]; spent: number; mode: TargetMode;
  age: number; ageUps: number; paths: [number, number, number]; pendingPicks: number; lastPick: number; lastPickWave: number;
  kills: number; dealt: number; born: number; advancedAt: number; cd: number; charge: number; angle: number;
  /** Family ability slots (counters, Treasury bank, Wonder progress, Rally champion id, ...). */
  ab: number[];
}
/** One machine in a RunSave (version 2 on). Its modules are entries of RunSave.towers, named by id. */
export interface MachineSave {
  /** Stage 1: false for a buildMachine machine (restored by replaying `nodes` through the tree model); absent
   *  or true for a legacy machine. */
  legacy?: boolean;
  mode?: TargetMode;
  id: number; c: number; r: number; level: number; spent: number; frame: number;
  nodes: NodeIdString[];
  /** Ids of its modules in RunSave.towers, in install order. */
  modules: number[];
  /** Id of the main module, 0 = none. */
  main: number;
  /** Its item slots in order (Machine.items); absent = none fitted. */
  items?: (string | null)[];
}
/** A run at the start of a wave (GameApi.snapshot; Game.fromSave). No enemies: a restored run sends that wave
 *  again on an empty board. Versioned; a save of another version is refused. Version 2 (stage 0b) adds
 *  `machines`; a version 1 save (no machines) still loads: every tower becomes a legacy machine of its own. */
export interface RunSave {
  v: number;
  seed: number; rng: number; meta: MetaLevels;
  /** The wave that was about to be sent (the restored game starts with wave = this - 1). */
  wave: number;
  time: number; worldAge: number; worldAgeAt: number; techLevel: number;
  gold: number; lives: number; maxLives: number;
  level: number; xp: number; xpNext: number; pendingPerks: number; perkPicks: number;
  perks: [string, number][];
  pendingEpic: number; epicPicks: number;
  nextId: number; effRate: number;
  stats: RunStats;
  towers: TowerSave[];
  /** Version 2 on: the machine layer over `towers` (every tower is a module of exactly one machine). */
  machines?: MachineSave[];
  /** Items picked and not fitted or used (GameApi.stash); absent = none. */
  stash?: string[];
  /** Epic picks already given for machine levels (the first machine to reach level 10, 20 ... 60); absent = 0. */
  epicLevels?: number;
  /** snapshot(true) only: gold and xp the run already received from the wave it will play again and no longer
   *  holds (spent, or turned into levels of the player). What the run earns after Continue pays this back
   *  first, so a wave never pays twice. Absent = nothing owed. */
  owed?: { gold: number; xp: number };
}

/** How one Treasury payout is split (fractions adding to 1). Panel line "Payout: 1/3 gold, 1/3 Mercenaries, 1/3 XP". */
export interface PayoutSplitView { gold: number; mercenaries: number; xp: number; wonder: number; harvest: boolean; jackpot: boolean }
/** What a Treasury's payouts became (last payout and totals since built). */
export interface TreasuryPanelView {
  split: PayoutSplitView;
  last: { amount: number; gold: number; hired: number; tuition: number; xp: number; wonder: number; jackpot: number; volleyDmg: number; kind: number };
  total: { gold: number; hired: number; xp: number; volleyDmg: number; shakedown: number; killBonus: number; wonder: number; payouts: number };
  banked: number;
  wonder: { progress: number; cost: number; built: number } | null;
}
/** GameApi.familyView: fields of other families are neutral. */
export interface FamilyView {
  liveMul: number;                     // Rally: live Crescendo / Hold the Line multiplier on its boost (1 = none)
  timerStopped: boolean;               // Treasury: Harvest stopped the payout timer
  payout: PayoutSplitView | null;      // Treasury only
  treasury: TreasuryPanelView | null;  // Treasury only
}

// ---------- visuals ----------

// Owned by the app shell, read by the renderer each frame.
export interface ViewState {
  selected: Tower | null;
  /** The tower being placed or moved. `machine` true: a new, empty machine is being placed (a bare pad, no
   *  range ring yet; `type` is then only a filler). */
  ghost: { type: TowerId; c: number; r: number; ok: boolean; machine?: boolean } | null;
  quality: Quality;
  /** The machine the shell selected: set for every selected machine, also one without modules (then
   *  `selected` is null: there is no tower to name). Absent or null = none. */
  selectedMachine?: Machine | null;
  /** Set by the shell: the stash holds at least one item that can be fitted (the renderer then marks free slots). */
  stashHasItem?: boolean;
}

// Implemented by `class Fx` in fx.ts: `new Fx()`.
export interface FxApi extends FxSink {
  update(dt: number): void; // once per frame with game-time seconds (0 while paused)
  clear(): void;
}

// Implemented by `class Renderer` in render.ts: `new Renderer(canvas, fx, view)`.
export interface RendererApi {
  readonly tile: number;                     // CSS px per tile after the last resize
  /** CSS px from the top of the canvas to the top of row 0 (BUILD.md ruling 13: half a tile of scenery margin
   *  above and below the grid). Absent or 0 = no margin. The shell maps taps with it: r = floor((y - top) / tile). */
  readonly top?: number;
  /** Added by the UI: images the current view still waits for (board, units, towers on the board; icons
   *  not counted). Absent or 0 = everything wanted is drawn with its real art. The shell shows a small
   *  "Loading art" note while it is above 0 and redraws build-tray icons when it drops to 0. */
  readonly loading?: number;
  setState(state: RenderState): void;        // call at the start of every run
  resize(cssW: number, cssH: number, dpr: number): void; // field size in CSS px, always COLS:ROWS
  draw(nowMs: number): void;
  towerIcon(type: TowerId, cssSize: number, tier?: number): HTMLCanvasElement; // for build buttons
  /** Added by the UI (implemented by SpriteRenderer): keep the atlas of `type` in age `age` loaded while this is
   *  called about once a second (the shell asks for a tower's next form ahead of its Advance). */
  prefetchTower?(type: TowerId, age: AgeIx): void;
  enemyIcon(type: EnemyId, cssSize: number): HTMLCanvasElement;                // for the wave preview
}

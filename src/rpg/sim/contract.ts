// The fight's public contract: what the renderer and the interface READ, the EVENTS of a tick, the COMMANDS of
// the interface, and THE MECHANIC API the six mechanic implementers write against. Owner: the combat architect.
// Types only (plus the bit constants and name lists that are part of the interface). Read
// concept/docs/TOWER_RPG_FIGHT.md first; the numbers live in ./rules.ts, the core in ./fight.ts.
//
// Units, everywhere in the fight:
// - Board space in TILES: x to the right, y down; tile (c, r) has its centre at (c + 0.5, r + 0.5). The board is
//   BOARD_COLS x BOARD_ROWS (./board.ts), the same space as the art (src/art/manifest.ts).
// - The sheet's distances (range, jump range, reach, radius ...) are RANGE UNITS, 4 to a tile
//   (RANGE_UNITS_PER_TILE). Mechanics convert with `units()` from ./registry.ts; everything a mechanic passes to
//   ctx is in tiles.
// - Time in seconds of fight time. One tick is TICK (1/60 s), always. Angles in radians, 0 = east, clockwise on
//   screen (y down), the same as the art's facings.
// - Shares: the sheet writes percentages (arc.jumpShare 50 = 50%). Everything a mechanic passes to ctx is a
//   FRACTION (0.5) or an absolute amount. Convert once, at the call.
import type { AbilitySpec, BossId, DefenceWord, ElementId, EnemyId, FamilyId, ModifierId, NodeId, Sheet, StatId, TierId, TowerBuild, WeaponId } from '../contract';

export const TICK = 1 / 60;

/* ======================================================================================================
 * 1. THE WORLD, READ EACH FRAME (renderer, interface)
 *    Live objects owned by the fight. Read them, never write them, never keep them across a wave (an enemy
 *    object is reused once it is gone: check `alive` and `id`). No allocation per frame on the read side.
 * ====================================================================================================== */

/** The SPRITE an enemy is drawn with (today's art kinds). Since the enemy framework (ENEMIES_BUILD.md) what an enemy
 *  IS lives in EnemyView.arch (an EnemyId of src/rpg/contract.ts); `kind` stays the art key until every archetype
 *  has its own art (EnemyDef.art). Tests may still spawn by these names: they map to archetypes (KIND_TO_ENEMY). */
export type EnemyKind = 'mite' | 'runner' | 'swarmling' | 'brute' | 'shield' | 'splitter' | 'healer' | 'champion' | 'boss';
/** Today's kinds as the archetypes they became ('champion' is a tier now: a Grunt-shaped champion is a Bulwark
 *  champion; the old 'boss' is the Harvester). Also used to load anything saved with the old names. */
export const KIND_TO_ENEMY: Readonly<Record<EnemyKind, EnemyId>> = {
  mite: 'grunt', runner: 'runner', swarmling: 'swarm', brute: 'bulwark', shield: 'sentinel', splitter: 'splitter',
  healer: 'medic', champion: 'bulwark', boss: 'harvester',
};
/** How the status rules treat it (stuns, slows and push-back are weakened on champions and bosses). */
export type EnemyRank = 'normal' | 'elite' | 'champion' | 'boss';

/** EnemyView.status bits. Several at once. */
export const ST_STUNNED = 1;
export const ST_SLOWED = 2;
export const ST_BURNING = 4;       // any damage over time from a tower (burn, emitters, scorch, Lock heat)
export const ST_MARKED = 8;        // takes more damage from one tower (mark)
export const ST_EXPOSED = 16;      // takes more damage from every tower (exposed)
export const ST_SHREDDED = 32;     // armour reduced (shred, crack, sunder, armour burn)
export const ST_CHARGED = 64;      // carries a per-enemy meter shown as charge (EnemyView.charge > 0)
export const ST_LOCKED = 128;      // carries Lock from some tower (EnemyView.lock > 0)
export const ST_PUSHED = 256;      // pushed back in the last 0.15 s
export const ST_SHIELDED = 512;    // shield up (EnemyView.shield > 0)
export const ST_LINKED = 1024;     // an end of a standing link (tether, static link)
export const ST_RESISTING = 2048;  // inside its stun immunity after a stun (draw a faint ring: "can't be stunned")
export const ST_ELEMENT = 4096;    // carries at least one elemental status (EnemyView.elements says which)
export const ST_FROZEN = 8192;     // frozen by an element (a stun under the boss rule; ST_STUNNED is set too)
export const ST_PULLED = 16384;    // moved back along the lane by an element's pull in the last 0.3 s (EnemyView.pullX/Y)
// ---- the enemy framework (ENEMIES_BUILD.md, "What the screens and the renderer read") ----
export const ST_HIDDEN = 32768;    // cloaked: nothing aims at it (draw it faint); blasts, zones, lines, burns still hit
export const ST_WARN = 65536;      // about to hide (the last 0.6 s of its visible time) or to change boss phase
export const ST_PROTECTED = 131072; // inside a protection aura (EnemyView.protectGets says how much)
export const ST_REPAIRING = 262144; // repaired (regeneration or healing) in the last 0.5 s
export const ST_STAGGERED = 524288; // a boss between two phases (walks slower; never invulnerable)
export const ST_DISRUPTED = 1048576; // its shield cannot regrow for a while (Plasma's Disrupted; EnemyView.disrupted says how long)

export interface EnemyView {
  /** Unique for the whole fight (never reused, even when the object is). */
  readonly id: number;
  readonly alive: boolean;
  readonly kind: EnemyKind;
  readonly rank: EnemyRank;
  /** The wave it walks in. */
  readonly wave: number;
  /** Position and unit heading (along the lane, or backwards while pushed). */
  readonly x: number;
  readonly y: number;
  readonly hx: number;
  readonly hy: number;
  /** Body radius in tiles (hit tests and drawing size). */
  readonly r: number;
  /** Distance walked along the lane (tiles) and distance for the walk cycle (grows also while pushed). */
  readonly d: number;
  readonly walk: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  /** Flat armour per hit, before any shred. */
  readonly armor: number;
  /** ST_* bits, refreshed every tick. */
  readonly status: number;
  /** 0..1: the fullest per-enemy meter shown as charge (Arc charge, pressure, limpet charges ...). */
  readonly charge: number;
  /** 0..1: the highest Lock any tower holds on it. */
  readonly lock: number;
  /** 1 when hit, decays to 0 over 0.12 s. */
  readonly flash: number;
  /** Disrupted (Plasma): seconds left during which its shield cannot regrow, 0 when not (ST_DISRUPTED is set while
   *  it is above 0). Set by Ctx.disrupt; refreshed every tick. Optional so that hand-made views need not carry it. */
  readonly disrupted?: number;
  /** Walking speed in tiles/s before slows and stuns. */
  readonly speed?: number;
  // ---- the element layer (ELEMENTS_BUILD.md; read each frame, no allocation) ----
  /** Elemental statuses on it: bit i = ELEMENT_IDS[i] (src/rpg/contract.ts). 0 = none. */
  readonly elements?: number;
  /** How full each element's meter is, 0..1, indexed like ELEMENT_IDS; null for an enemy no element ever touched.
   *  A live array of the fight: read it, never keep it past the frame. */
  readonly elementFill?: ArrayLike<number> | null;
  /** Its FULLEST elemental meter: the element's index in ELEMENT_IDS (-1 none) and how full, 0..1 (a thin line under
   *  the health bar and a colour at its feet). Computed on read from eight numbers: cheap for 450 enemies. */
  readonly elementTop?: number;
  readonly elementTopFill?: number;
  /** Stacks of each element (indexed like ELEMENT_IDS; what an element counts: "14 of 20") and the fight time each
   *  status ends (seconds left = until - FightView.time, while its bit is set). Live arrays; null when untouched. */
  readonly elementStacks?: ArrayLike<number> | null;
  readonly elementUntil?: ArrayLike<number> | null;
  /** The point it was last pulled towards (for a sideways lean in the picture) while ST_PULLED is set. */
  readonly pullX?: number;
  readonly pullY?: number;
  // ---- the enemy framework (ENEMIES_BUILD.md; plain numbers, read each frame, no allocation) ----
  /** What it is (src/rpg/contract.ts EnemyId; data in src/rpg/data/enemies) and its family. */
  readonly arch?: EnemyId;
  readonly family?: FamilyId;
  /** Its tier and its modifiers: bit i = MODIFIER_IDS[i]. */
  readonly tier?: TierId;
  readonly mods?: number;
  /** Released by a parent (offspring never release anything). */
  readonly child?: boolean;
  /** Armour in reference hits as it stands (after shred), and the plain number in damage (`armor`, above). */
  readonly armourHits?: number;
  /** Repair it gets now, a share of its health a second (regeneration and healing, after the cap). */
  readonly repair?: number;
  /** Cloak: 1 hidden, 0 seen; seconds until it hides or shows again (Infinity for an enemy that never hides). */
  readonly hidden?: number;
  readonly cloakIn?: number;
  /** Offspring it can still release (a Broodmother's eggs left, a Splitter's 3 until it dies), -1 none. */
  readonly offspringLeft?: number;
  /** Protection it gives to others around it (share, 0.3) with its radius in tiles, and the protection it gets now. */
  readonly protectGives?: number;
  readonly protectRadius?: number;
  readonly protectGets?: number;
  /** Status resistance: durations of its statuses x statusTime (Resistant 0.5: stuns, slows, burns, marks; the
   *  element core reads it for the element statuses), slow strength x slowPower (Unstoppable 0.5). Never below 0.5. */
  readonly statusTime?: number;
  readonly slowPower?: number;
  /** The enemy whose protection it gets now (-1 none): draw who protects whom. */
  readonly protectFrom?: number;
  /** The boss it is tied to as one of its guard (the Overlord's), -1 none: draw the guard lines from it. A guard walks
   *  in a formation around its boss while the boss lives. */
  readonly guardOf?: number;
  /** A boss's damage-taken multiplier set by its module (the Overlord: 0.5 while 3 or more of its guard live; 1 none).
   *  While below 1 the protected bit is set: "Guarded: half damage". */
  readonly takenMult?: number;
  /** Boss phase: its index (0 first) and the health share at which the next begins (0 for the last). */
  readonly phase?: number;
  readonly nextPhaseAt?: number;
  /** A boss, or at least TOUGH (rules.ts, 4) times its wave's Grunt health: what bonuses "against enemies with a lot
   *  of health" test (the old "against champions and bosses"). */
  readonly tough?: boolean;
  /** A boss's step of its cycle by time (BossDef.cycle), -1 none. */
  readonly cycle?: number;
  /** Seconds until its next change by time (its cloak, its boss cycle; Infinity for none): for the ring around it. */
  readonly changeIn?: number;
  /** Extra damage it takes now from its boss phase or cycle step (0.25 = +25%), and its damage-taken multiplier set
   *  by its boss module (1 = none; 0.5 = half damage). */
  readonly takes?: number;
}

/** A boss's bar (FightView.bossBar): one live object, null while no boss walks. */
export interface BossBarView {
  readonly enemy: number;
  readonly id: BossId;
  readonly name: string;
  readonly tier: TierId;
  readonly hp: number;
  readonly maxHp: number;
  readonly shield: number;
  readonly maxShield: number;
  /** The current phase and its player-facing name and line; the thresholds (health shares, first 1) for the marks. */
  readonly phase: number;
  readonly phaseName: string;
  readonly phaseLine: string;
  readonly thresholds: readonly number[];
  /** Guards still alive (the Overlord's), 0 for a boss without. */
  readonly guards: number;
  readonly staggered: boolean;
  /** Seconds to its next change by time (its cycle), Infinity for a boss without one. */
  readonly changeIn: number;
  /** The step of its cycle (-1 none). phaseName and phaseLine are the step's while it has a cycle. */
  readonly cycle: number;
}

/** The campaign (decision: 100 designed waves, a win screen, endless after it for whoever wants). */
export interface CampaignView {
  /** The last wave of the campaign (100). */
  readonly last: number;
  /** Wave `last` was cleared. The fight then waits (no next wave) until continueEndless(). */
  readonly won: boolean;
  /** The player chose to go on after the win. */
  readonly endless: boolean;
}

/** The nine targeting modes (decision 12 December). Saved ids kept where they map: 'first', 'last', 'strong'
 *  (Strongest), 'thickest' (Crowd, offered to area weapons only). New: 'weak' (Weakest), 'fast' (Fastest),
 *  'support' (Medic, Guardian and other supports), 'shielded' (most shield), 'armoured' (most armour). The specialised
 *  ones fall back to First when no matching enemy is in range. 'near' is gone: a saved tower that had it, and
 *  setTargeting('near'), get 'first'; it stays in the type only so that old code and saves still compile. */
export type TargetMode = 'first' | 'last' | 'strong' | 'weak' | 'fast' | 'support' | 'shielded' | 'armoured' | 'thickest' | 'near';
/** The nine, in the picker's order. */
export const TARGET_MODES: readonly TargetMode[] = ['first', 'last', 'strong', 'weak', 'fast', 'support', 'shielded', 'armoured', 'thickest'];
/** Player-facing names. */
export const TARGET_LABELS: Readonly<Record<TargetMode, string>> = {
  first: 'First', last: 'Last', strong: 'Strongest', weak: 'Weakest', fast: 'Fastest', support: 'Support',
  shielded: 'Shielded', armoured: 'Armoured', thickest: 'Crowd', near: 'First',
};
/** The mode a new tower starts on. */
export const DEFAULT_TARGETING: Readonly<Record<WeaponId, TargetMode>> = {
  gunner: 'first', cannon: 'thickest', missile: 'thickest', railgun: 'strong', arc: 'first', beam: 'strong',
  // Plasma: Shielded (the most shield; else First). Its job is to open a shield and keep it down: a broken shield is
  // Disrupted for the towers behind it, and the gun turns to the next shield, which First would only meet by chance.
  plasma: 'shielded',
};

/** What a tower is doing, for drawing (muzzle, spin, glow). */
export type TowerActivity = 'idle' | 'firing' | 'charging';

export interface TowerView {
  /** Unique for the whole fight. */
  readonly id: number;
  readonly c: number;
  readonly r: number;
  /** Centre in tiles (c + 0.5, r + 0.5). */
  readonly x: number;
  readonly y: number;
  readonly weapon: WeaponId;
  /** The tower's build as the model sees it. Its `level` is live; its `xp` is brought up to date at every level
   *  and every command, so read TowerView.xp for the bar. Pass it to model.buy / pickSecondary, then setBuild. */
  readonly build: TowerBuild;
  /** model.sheet(build): every number the fight uses and the screens show. Replaced (new object) when the build
   *  or the level changes; compare by identity to know when to redraw a panel. */
  readonly sheet: Sheet;
  readonly level: number;
  /** Experience into the current level, and what the next level needs (0 at the level cap). */
  readonly xp: number;
  readonly xpNext: number;
  readonly pointsFree: number;
  readonly targeting: TargetMode;
  /** Where the weapon head points (radians). The renderer may smooth it. */
  readonly angle: number;
  readonly activity: TowerActivity;
  /** Id of the enemy it is attacking, -1 = none. */
  readonly target: number;
  /** 1 on each shot, decays to 0 over 0.15 s. Shots fired since placed (alternate barrels with it). */
  readonly recoil: number;
  readonly shots: number;
  // ---- meters for drawing, 0..1 (0 when the mechanic is off). Written by mechanics through ctx.meter. ----
  /** Spin-up (Gunner) or wind-up (Gunner mastery): share of the full fire-rate climb. */
  readonly spin: number;
  /** The Beam's own focus ramp. */
  readonly focus: number;
  /** The Beam mastery's Lock on the current target (also read by pairings: see the mechanic API, "shared meters"). */
  readonly lock: number;
  /** Progress to a stored shot: a pulse, an overload, a capacitor, a charging slug. */
  readonly charge: number;
  /** Hit counter ring: pips filled of pipsMax (pipsMax 0 = none). */
  readonly pips: number;
  readonly pipsMax: number;
  // ---- totals ----
  readonly dealt: number;
  readonly kills: number;
  /** Gold put into it: placing price plus training. Sale refunds part of it. */
  readonly spent: number;
  /** Fight time when placed. */
  readonly born: number;
  /** Damage dealt by source: 'direct' for the plain attack, else the mechanic (or burn) name. Live object; for
   *  the tower page and the bots. */
  readonly dealtBy?: Readonly<Record<string, number>>;
  /** Fight time until which it stands still after a move (0 = not moving). */
  readonly pausedUntil?: number;
  /** What this tower's damage is made of, by build source and by mechanic, since it was placed and over the last
   *  METER_WINDOW seconds (phase 4; see DamageMeter). Live object, same identity for the tower's life. */
  readonly meter?: DamageMeter;
  /** Its element (sheet.element.def.id) and the element mechanics it has unlocked (ids, the base effect first). */
  readonly element?: ElementId | null;
  readonly elementMechanics?: readonly string[];
}

/** The damage meter's rolling window in seconds of fight time, kept in METER_STEP steps (phase 4). */
export const METER_WINDOW = 10;
export const METER_STEP = 0.5;
/** Most entries in DamageMeter.names (the biggest by total); the fight tracks up to METER_SLOTS names per tower and
 *  sums any further ones under 'other'. */
export const METER_NAMES = 6;
export const METER_SLOTS = 12;

/** Damage split by where in the build it comes from (BuildSource). */
export interface MeterSplit {
  readonly primary: number;
  readonly secondary: number;
  readonly keystone: number;
  /** The tower's element (its statuses, explosions, zones). */
  readonly element: number;
  /** All four together. */
  readonly all: number;
}

/** One line of the meter: a mechanic (or the plain attack) of this tower. */
export interface MeterEntry {
  /** 'direct' for the plain attack and its plain repeats' damage that no mechanic claims, else the mechanic id that
   *  dealt it (a launched projectile, a repeat, a burn: the mechanic that made it; a named burn or effect: its
   *  name), or 'other' for everything beyond METER_SLOTS names. */
  readonly name: string;
  /** Its build source (the latest seen: a pairing mechanic becomes 'keystone' once the keystone is bought). */
  readonly source: BuildSource;
  /** Damage taken by enemies (shield and health, no overkill), since placed and in the window. */
  readonly total: number;
  readonly recent: number;
}

/**
 * A tower's damage meter (TowerView.meter, FightView.meter(id); phase 4): the playtest found that a player cannot
 * see what a secondary mastery or a keystone adds. Every hit of the tower is counted by its BuildSource (as on
 * the hit event) and by the mechanic that dealt it. Damage is what enemies took (shield and health together,
 * overkill not counted), the same as TowerView.dealt: `total.all === dealt` up to rounding.
 *
 * Cheap: fixed-size tables per tower, nothing allocated per hit or per read (the objects are live and reused;
 * read them each frame, do not keep the arrays). Saved and loaded with the fight (FightSave towers' `meter`).
 *
 * For the screens: "DPS now" = recent.all / window; the share of the secondary mastery = recent.secondary /
 * recent.all (or total.* for the whole life); names lists the biggest contributors with their sources.
 */
export interface DamageMeter {
  readonly total: MeterSplit;
  /** About the last METER_WINDOW seconds of fight time (whole METER_STEP steps: the current, partial step and the
   *  steps before it, METER_WINDOW in all). Falls to 0 while the tower does nothing. */
  readonly recent: MeterSplit;
  /** Seconds the recent figures cover: METER_WINDOW, or the time since the tower was placed if shorter (never
   *  below one tick). */
  readonly window: number;
  /** recent.all / window. */
  readonly dps: number;
  /** The biggest contributors by total, at most METER_NAMES, largest first. */
  readonly names: readonly MeterEntry[];
}

/** A meter in a save (FightSave towers' `meter`): totals by source, the names, and the window's steps. */
export interface MeterSave {
  /** Totals: primary, secondary, keystone, and element (absent in saves made before the elements). */
  src: [number, number, number, number?];
  /** The element's part of each `win` row, in the same order (absent before the elements). */
  ew?: number[];
  /** [name, source, total] per tracked name. */
  names: [string, BuildSource, number][];
  /** The window: for each step still inside it, [step number, primary, secondary, keystone, ...per name]. */
  win: number[][];
}

/** Where in the tower's build a projectile, line, area or effect comes from, so the renderer never guesses from a
 *  name (phase 3). Derived once per mechanic when it switches on for a tower, from its id and the data:
 *  - 'primary':   the weapon's own attack and the mechanics of its primary tree ('cannon.blast' on a Cannon);
 *  - 'secondary': a mechanic of the lent mastery ('arc.charge' on a Gunner) or of the pairing ('gunner+arc.*');
 *  - 'keystone':  the effect of a hybrid keystone the tower owns (a pairing mechanic that a node of kind
 *                 'hybridKeystone' of this tower grants). */
export type BuildSource = 'primary' | 'secondary' | 'keystone' | 'element';

/** Things that fly. `look` is a mechanic's name for a special round ('gunner+arc.overload', 'gunner+missile.rocket'),
 *  '' for the weapon's plain shot: the renderer maps known looks and draws the plain kind for others. */
export type ProjectileKind =
  | 'bullet' | 'shell' | 'missile' | 'slug' | 'rocket' | 'fragment' | 'bomblet' | 'spark';

export interface ProjectileView {
  readonly id: number;
  readonly kind: ProjectileKind;
  readonly look: string;
  /** Tower that fired it (-1 if the tower is gone) and its weapon. */
  readonly tower: number;
  readonly weapon: WeaponId;
  readonly x: number;
  readonly y: number;
  /** Height above the ground in tiles (lobbed shells and bomblets), 0 for flat flight. */
  readonly z: number;
  /** Heading of flight (radians). */
  readonly angle: number;
  /** Where it was launched and where it is going (shells: the landing point), for trails and landing markers. */
  readonly x0: number;
  readonly y0: number;
  readonly tx: number;
  readonly ty: number;
  /** 0..1 of its flight (shells), or of its lifetime. */
  readonly t: number;
  /** Draw scale, 1 = normal. */
  readonly size: number;
  /** The live damage it carries (what a hit would deal before the pipeline). */
  readonly damage?: number;
  /** Where in the build it comes from (the plain attack and its repeats by the primary tree: 'primary'). */
  readonly source?: BuildSource;
}

/** A standing line: a beam from a tower to its target, a tether or static link between two enemies, a tracer
 *  beam, a held rail beam, a missile's flight beam. Lives over several ticks; for one-tick lines see events. */
export type LinkKind = 'beam' | 'tether' | 'link' | 'tracer' | 'held';

export interface LinkView {
  readonly id: number;
  readonly kind: LinkKind;
  readonly look: string;
  readonly tower: number;
  /** End points in tiles (kept on the ends while they move). */
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  /** Enemy ids at the ends, -1 for a tower or a point. */
  readonly a: number;
  readonly b: number;
  /** 0..1 intensity: Lock or focus on it, charge ... */
  readonly power: number;
  /** Width in tiles. */
  readonly width: number;
  /** Where in the build it comes from (the Beam's own beam: 'primary'). */
  readonly source?: BuildSource;
}

/** A standing area: the field around a Gunner, a beam column from above, an electrified line, a burning patch. */
export type FieldKind = 'field' | 'strike' | 'live' | 'scorch';

export interface FieldView {
  readonly id: number;
  readonly kind: FieldKind;
  readonly look: string;
  readonly tower: number;
  /** A circle at (x, y) with radius r, or a line (x, y)-(x1, y1) with half-width r. */
  readonly line: boolean;
  readonly x: number;
  readonly y: number;
  readonly x1: number;
  readonly y1: number;
  readonly r: number;
  readonly born: number;
  /** Fight time it ends (Infinity while it lasts by a condition). */
  readonly until: number;
  readonly power: number;
  /** Where in the build it comes from. */
  readonly source?: BuildSource;
}

/** A ground zone of an element (a toxic pool, frozen ground, a gravity well ...), for drawing and for the screens.
 *  Live objects of the fight, reused: read them each frame (FightView.elementZones). */
export interface ElementZoneView {
  readonly id: number;
  readonly element: ElementId;
  /** The tower that made it and the element mechanic it belongs to ('poison.residue'). */
  readonly tower: number;
  readonly mechanic: string;
  readonly x: number;
  readonly y: number;
  /** Radius in tiles. */
  readonly r: number;
  readonly born: number;
  /** Fight time it ends. */
  readonly until: number;
  /** 0..1, for drawing strength (a keystone's zone is 1, a plain one less; the element decides). */
  readonly power: number;
  /** It pulls enemies (a gravity well): draw inward motion. */
  readonly pulls: boolean;
}

/** The lane, for drawing and for placing (same samples as src/path.ts of the old game). */
export interface LaneView {
  readonly len: number;
  /** Samples every 0.05 tiles: position and unit tangent. */
  readonly px: Float32Array;
  readonly py: Float32Array;
  readonly tx: Float32Array;
  readonly ty: Float32Array;
  /** Corner points (tile centres) of the lane. */
  readonly pts: readonly (readonly [number, number])[];
}

export interface WavePreview {
  readonly wave: number;
  /** 'champion' every 10th wave, 'boss' every 30th (the boss wave also has champions). */
  readonly kind: 'normal' | 'champion' | 'boss';
  readonly theme: 'mixed' | 'rush' | 'horde' | 'heavy' | 'boss';
  readonly groups: readonly { kind: EnemyKind; count: number }[];
  /** Kill gold of the whole wave. */
  readonly gold: number;
  // ---- the enemy framework (ENEMIES_BUILD.md; filled from the wave generator's preview) ----
  /** The one defence that matters this wave, for the wave bar (ARMOUR, SHIELD, CROWD ...). */
  readonly word?: DefenceWord;
  /** One line per archetype: how many, of which tier, with which modifiers, and its own defence word. */
  readonly lines?: readonly WaveLine[];
  /** The boss of this wave, if any. */
  readonly boss?: BossId | null;
  /** An enemy the player meets for the first time this wave, and its one-line rule ("Every hit loses ..."). */
  readonly isNew?: EnemyId | null;
  readonly newRule?: string;
  /** The formation's name and question (for the wave panel). */
  readonly formation?: string;
  readonly question?: string;
}

/** One line of the wave preview. */
export interface WaveLine {
  readonly id: EnemyId;
  readonly count: number;
  /** How many of them are enhanced, elite, champion (the rest normal). */
  readonly enhanced: number;
  readonly elite: number;
  readonly champion: number;
  /** Modifiers carried by any of them. */
  readonly mods: readonly ModifierId[];
  readonly word: DefenceWord;
}

/** Everything the renderer and the interface read. Implemented by the Fight (./fight.ts). */
export interface FightView {
  readonly time: number;
  /** Ticks since the start. */
  readonly tick: number;
  readonly cols: number;
  readonly rows: number;
  readonly lane: LaneView;
  /** True for a tile a tower may stand on (not lane, not scenery); see also towerAt. */
  buildable(c: number, r: number): boolean;
  /** The last wave sent (0 before the first). */
  readonly wave: number;
  readonly started: boolean;
  /** Seconds until the next wave goes out by itself (Infinity before start). */
  readonly nextWaveIn: number;
  /** Whether callWave() would send a wave now (refused while two waves still spawn or too many enemies live). */
  readonly canCall: boolean;
  readonly gold: number;
  /** The gate: 100 at the start; the run ends at 0. */
  readonly gate: number;
  readonly gateMax: number;
  readonly over: boolean;
  readonly paused: boolean;
  readonly speed: 1 | 2 | 3;
  readonly enemies: readonly EnemyView[];
  readonly towers: readonly TowerView[];
  readonly projectiles: readonly ProjectileView[];
  readonly links: readonly LinkView[];
  readonly fields: readonly FieldView[];
  towerAt(c: number, r: number): TowerView | null;
  tower(id: number): TowerView | null;
  enemy(id: number): EnemyView | null;
  nextWave(): WavePreview;
  readonly stats: FightStats;
  /** Targeting modes offered for a tower ('thickest' only for area weapons). */
  modes(tower: number): readonly TargetMode[];
  /** The tower's damage meter (the same live object as TowerView.meter), null for no such tower (phase 4). */
  meter?(tower: number): DamageMeter | null;
  /** True while a wave is on the board (spawning or enemies alive): an element can then be chosen for a tower that has
   *  none and its points spent, but not changed, removed or emptied (the owner: between waves only). */
  readonly waveRunning?: boolean;
  /** The elements' ground zones alive now (live list, reused objects). */
  readonly elementZones?: readonly ElementZoneView[];
  /** The bonus for calling the next wave now (phase 3): a live object, refreshed every tick and at every
   *  command; read it each frame (no allocation). */
  readonly callBonus: CallBonus;
  /** The boss on the lane (the boss bar), a live object; null while none walks. */
  readonly bossBar?: BossBarView | null;
  /** The campaign: the last wave, won, endless (a live object). */
  readonly campaign?: CampaignView;
  /** The enemy whose body is at (x, y) in tiles (the nearest within its radius + 0.2), for tapping; null none. */
  enemyAt?(x: number, y: number): EnemyView | null;
}

/** What callWave() would pay now (FightView.callBonus). The bonus is a share of the next wave's gold, by the
 *  share of the countdown still to run; it falls linearly to 0 as the wave's timer runs out. */
export interface CallBonus {
  /** Gold callWave() pays if called now (0 before the first wave or while a call would be refused). */
  readonly gold: number;
  /** The most it can be: what calling at the very start of the countdown pays (the next wave's gold x CALL_BONUS). */
  readonly max: number;
  /** Gold it loses per second of fight time while the countdown runs (0 when it does not run). */
  readonly perSecond: number;
  /** Whether a call would be taken now (FightView.canCall, and the run has started). */
  readonly ok: boolean;
}

export interface FightStats {
  readonly kills: number;
  readonly leaked: number;
  readonly goldEarned: number;
  readonly dealt: number;
  /** Effects the loop guards dropped (budgets, depth). For balancing tools; should stay small. */
  readonly dropped: number;
  /** The same by reason ('depth/actions', 'tick budget', 'area targets', 'launches', 'links' ...). */
  readonly droppedBy?: Readonly<Record<string, number>>;
}

/* ======================================================================================================
 * 2. EVENTS OF A TICK (drawing and sound)
 *    One flat shape for every type, so the fight reuses the objects (no allocation per event). drainEvents()
 *    hands over the list of everything since the last drain; it is valid until the next step(). Fields that a
 *    type does not use are 0, -1, '' or null. Cosmetic types (hit, crit, xp) are thinned out under load.
 * ====================================================================================================== */

export type FightEventType =
  // ---- attacks ----
  | 'fire'        // a tower attacked. tower, weapon, x,y = muzzle, x1,y1 = aim point; name = look ('' plain);
                  //   instant weapons (arc bolt, railgun line, beam start) draw their line from this. An instant
                  //   LINE (delivery 'line': the railgun, a shell turned flat, a side rail) carries the real end
                  //   of the line in x1,y1 (its full reach), and r = 1. A line launched by a mechanic from a point
                  //   (ctx.launch with delivery 'line') is a 'fire' too: x,y = its start, cause = its cause
                  //   ('projectile' ...), so the tower's muzzle is not where it starts.
                  //   amount (phase 4) = the damage this one shot carries as it leaves (after the fire hooks and the
                  //   live multipliers, before crit, marks, armour and shield; a beam: one tick's damage), so one
                  //   heavy shot can be drawn and heard heavier than the tower's average (compare with
                  //   TowerView.sheet.stats.damage, or with the tower's recent fire amounts)
  | 'hit'         // damage landed. enemy, x,y, amount (damage taken), cause, name = mechanic or look,
                  //   source (phase 4) = where in the build the damage comes from (as on 'fire')
  | 'crit'        // the same, as a critical hit (instead of 'hit'); source as on 'hit'
  | 'kill'        // enemy died. enemy, tower (killer, -1 none), x,y, amount = gold paid, cause
  | 'explosion'   // x,y, r = radius (tiles), amount = damage per enemy, tower, name = mechanic ('cannon.blast' ...)
  | 'chain'       // ONE jump segment x,y -> x1,y1, from enemy to enemy (enemy = the one reached), tower, name
  | 'discharge'   // an enemy released stored charge: enemy, x,y, amount, tower, name ('arc.charge', rupture ...)
  | 'pierce'      // a shot went through an enemy: enemy, x,y, tower (for spark effects; hits come as 'hit')
  | 'land'        // a shell or missile ended its flight without hitting any enemy itself: x,y, tower, weapon,
                  //   name = look. What it sets off there (an explosion) comes as its own event.
  | 'effect'      // a mechanic's own visual: name = mechanic id, x,y (and x1,y1 for lines), r, tower, enemy
  // ---- statuses ----
  | 'stun'        // enemy, amount = seconds (after the boss rule)
  | 'slow'        // enemy, amount = share 0..1
  | 'push'        // enemy, amount = tiles pushed
  | 'mark'        // a mark, exposed or shred was put on: enemy, name = the tag id, amount = its value
  // ---- elements (ELEMENTS_BUILD.md, "What the screens and the renderer read"). `element` is set on all of them,
  //      `name` is the element mechanic that made it ('poison.rupture'), tower the tower it counts for. Elemental
  //      damage itself comes as 'hit' with cause 'element' and source 'element'. Thinned under load. ----
  | 'elementExplosion' // x,y, r = radius (tiles), amount = damage per enemy, enemy = the enemy it came from (-1 none)
  | 'elementSpread'    // a status passed on: x,y = from, x1,y1 = to, enemy = the one that received it, amount = build-up
  | 'elementChain'     // one jump of an elemental chain: x,y -> x1,y1, enemy = the one reached, amount = damage
  | 'elementPull'      // a pull: x,y = the anchor, r = radius, amount = enemies moved
  | 'elementFreeze'    // enemy frozen: x,y, enemy, amount = seconds (after the boss rule)
  | 'elementZone'      // a ground zone was born (or grown by a merge): x,y, r, amount = seconds it lasts
  | 'elementTrigger'   // an element mechanic fired on an enemy (a threshold reached, a death effect): enemy, x,y
  // ---- towers ----
  | 'place' | 'sell' | 'build'   // tower; 'build': its build changed (node, secondary, reset). 'sell' with name
                                 //   'takeBack': a placing taken back (takeBack), amount = the whole price refunded
  | 'move'        // tower moved: x,y = from, x1,y1 = to, amount = fee; name 'takeBack': a move taken back (to its
                  //   old pad x1,y1), amount = the fee refunded
  | 'levelUp'     // tower, amount = new level; name = 'elementPoint' when this level brings an element point
  | 'xp'          // tower, amount = experience gained since the last 'xp' of that tower (at most 4 a second)
  | 'train'       // tower, amount = levels gained by training (0 if only experience)
  // ---- the run ----
  | 'gold'        // amount = gold gained (kill gold comes with 'kill'; this is for wave bonus and call bonus), x,y
  | 'waveStart'   // amount = wave number; name = 'normal' | 'champion' | 'boss'
  | 'waveClear'   // amount = wave number; r = gate strength won back (a wave cleared without a leak of its own)
  | 'bossSpawn'   // enemy (champion or boss), amount = wave
  | 'leak'        // enemy reached the gate: enemy, amount = gate strength lost (by the health it still had: may
                  //   be fractional, in tenths)
  | 'gameOver'    // amount = last wave reached
  | 'campaignWon' // wave FightView.campaign.last was cleared: amount = that wave. The fight waits for continueEndless()
  // ---- enemies (ENEMIES_BUILD.md). enemy = the enemy concerned; name = its archetype id unless said ----
  | 'offspring'   // released: enemy = the offspring, x1,y1 = its parent's place, amount = the parent's id
  | 'heal'        // repaired by another: enemy = the one healed, x1,y1 = the healer's place, amount = health given,
                  //   name = the ability ('heal'); regeneration is not an event (ST_REPAIRING shows it)
  | 'shieldDown'  // its shield broke (fell to 0)
  | 'shieldUp'    // its shield started to come back (1 s after the last hit)
  | 'cloakIn'     // it hid (amount = seconds hidden)
  | 'cloakOut'    // it showed again (amount = seconds until it hides again)
  | 'phase';      // a boss changed phase: amount = the new phase's index, name = the phase's name

export interface FightEvent {
  type: FightEventType;
  time: number;
  tower: number;
  enemy: number;
  weapon: WeaponId | null;
  x: number;
  y: number;
  x1: number;
  y1: number;
  r: number;
  amount: number;
  cause: Cause | null;
  name: string;
  /** Where in the build the thing comes from: set on fire, land, effect, explosion, chain, discharge, hit and crit
   *  events (hit and crit since phase 4: the source of the shot, effect, burn, zone or link that dealt it); null
   *  (or absent) on others. */
  source?: BuildSource | null;
  /** The element of an element event or of elemental damage, null on others. */
  element?: ElementId | null;
}

/** How many of the newest events the fight keeps for its readers (phase 4). The events live in one ring of this
 *  many reused objects; a reader more than this many events behind has lost its oldest ones (EventReader.lost). */
export const EVENT_RING = 16384;

/** One reader of the fight's events (FightApi.subscribe, FightApi.events). Every reader sees every event once, in
 *  order. Phase 4: readers are independent. A reader that drains late, or never, holds nothing back and costs
 *  nothing: it only loses its OWN oldest events once it is more than EVENT_RING events behind (counted in `lost`);
 *  every other reader still gets all of them. */
export interface EventReader {
  /** Events since this reader's last drain (oldest first; at most the newest EVENT_RING); valid until the next
   *  step. No allocation per event. */
  drain(): readonly FightEvent[];
  /** Stops reading. (Optional since phase 4: an open reader that is never drained costs nothing.) */
  close(): void;
  /** Events this reader lost since it was opened because it fell more than EVENT_RING events behind (phase 4).
   *  0 for a reader drained every frame. */
  readonly lost?: number;
}

/* ======================================================================================================
 * 3. COMMANDS (the interface). Each returns what happened, or why not in plain words. Commands are taken
 *    between ticks; a refused command changes nothing.
 * ====================================================================================================== */

export type RefuseCode =
  | 'over'      // the run is over
  | 'tile'      // not a free buildable tile
  | 'gold'      // not enough gold
  | 'tower'     // no such tower
  | 'build'     // the build is not legal for this tower (wrong weapon, too many points, requirement missing ...)
  | 'level'     // level cap reached
  | 'wave'      // a wave cannot be called now
  | 'limit'     // a board limit (most towers on the board)
  | 'undo';     // nothing to take back (FightCommands.takeBack): none recorded, no longer the last thing bought, or too late

export type Result<T extends object = object> =
  | ({ ok: true } & T)
  | { ok: false; code: RefuseCode; reason: string };

/** Price of placing one more tower (the price rises with every tower on the board; the weapon does not matter). */
export interface PlaceQuote {
  cost: number;
  afford: boolean;
  /** false when the board is full or the run is over. */
  ok: boolean;
  /** Towers on the board that count for the price. */
  towers: number;
  reason: string;
}

/** Buying experience for gold. `levels` 1 = to the next level, 'max' = as many levels as the gold buys. */
export interface TrainQuote {
  /** Whole levels the gold buys now (0 if not even one); with 0, `cost` is the price of ONE level. */
  levels: number;
  xp: number;
  cost: number;
  afford: boolean;
  toLevel: number;
  /** Gold per point of experience at this wave. */
  rate: number;
  reason: string;
}

/** What taking back would do now (FightCommands.takeBackQuote). Reads only. */
export interface TakeBackQuote {
  /** takeBack() would succeed now. */
  ok: boolean;
  /** What is recorded to take back: the last placing or the last move; null when nothing is. */
  kind: 'place' | 'move' | null;
  /** Its tower, -1 with kind null. */
  tower: number;
  /** Gold that comes back: the whole price paid (a placing) or the whole fee (a move). */
  refund: number;
  /** Seconds of FIGHT time left (TAKE_BACK.seconds after the command); 0 when ok is false. */
  left: number;
  /** A move: the pad the tower goes back to; a placing: null. */
  from: { c: number; r: number } | null;
  /** Where the tower stands now (a placing: its pad); null with kind null. */
  to: { c: number; r: number } | null;
  /** '' when ok; else why not, in plain words. */
  reason: string;
}

/** Training every tower (FightCommands.trainAll). Each step is exactly train(id, 1).
 *  'each': "One level each": the towers under the level cap, lowest level first (ties: the older tower, the lower id),
 *          each buys one level; it stops at the first tower whose level the gold cannot pay (no skipping).
 *  'gold': "As far as the gold goes": again and again the lowest tower under the cap (ties: the older) buys one level,
 *          until that next level cannot be paid or every tower is at the cap. */
export type TrainAllWay = 'each' | 'gold';

/** One tower's part of training every tower. */
export interface TrainAllStep { tower: number; levels: number; cost: number }

/** What trainAll(way) would do now. With no command in between, trainAll does exactly this. */
export interface TrainAllQuote {
  way: TrainAllWay;
  /** Towers that would gain at least one level. */
  towers: number;
  /** Levels in all (= points in all: each level is one point on its tower). */
  levels: number;
  /** The gold sum. */
  cost: number;
  /** levels > 0. */
  afford: boolean;
  /** Per tower, in the order first trained. */
  steps: readonly TrainAllStep[];
  /** The price of the step that could not be paid and stopped it (0 when it stopped at the cap or had no towers). */
  next: number;
  /** '' when afford; else why not. */
  reason: string;
}

export interface FightCommands {
  /** What takeBack() would do now (reads only). */
  takeBackQuote(): TakeBackQuote;
  /** Takes back the last placing or move while it is still the last thing bought (no tower placed, moved, sold or
   *  trained since, no build change of that tower) and at most TAKE_BACK.seconds of fight time ago. A placing: the
   *  tower goes, its whole price comes back (the next tower's price steps back with it); gold its kills earned
   *  stays; event 'sell' with name 'takeBack', amount = refund. A move: the tower returns to its old pad, the fee
   *  comes back, its stand-still time is what it was before the move; event 'move' with name 'takeBack', x,y = where
   *  it stood, x1,y1 = the old pad, amount = the fee. One step only. A loaded fight has nothing to take back. */
  takeBack(): Result<{ kind: 'place' | 'move'; tower: number; refund: number }>;
  /** What trainAll(way) would do now (reads only): towers, levels and the gold sum before anything is spent. */
  trainAllQuote(way: TrainAllWay): TrainAllQuote;
  /** Trains every tower the given way (TrainAllWay), step by step through train(id, 1). */
  trainAll(way: TrainAllWay): Result<{ towers: number; levels: number; cost: number; steps: readonly TrainAllStep[] }>;
  placeQuote(): PlaceQuote;
  place(weapon: WeaponId, c: number, r: number): Result<{ tower: TowerView; cost: number }>;
  /** Gold a sale returns now. */
  sellValue(tower: number): number;
  sell(tower: number): Result<{ refund: number }>;
  /** Give the fight the build the player made with the model (model.buy, pickSecondary, reset on
   *  TowerView.build). The fight keeps its own level and experience, checks the ranks against them, and takes
   *  the new sheet at once (mechanics switch on and off; their meters keep what still applies). */
  setBuild(tower: number, build: TowerBuild): Result<{ tower: TowerView }>;
  /** The same through the model inside the fight: buy the next rank of a node, pick the secondary, reset. */
  buy(tower: number, node: NodeId): Result<{ tower: TowerView }>;
  pickSecondary(tower: number, secondary: WeaponId): Result<{ tower: TowerView }>;
  respec(tower: number): Result<{ tower: TowerView }>;
  trainQuote(tower: number, levels: number | 'max'): TrainQuote;
  train(tower: number, levels: number | 'max'): Result<{ levels: number; cost: number }>;
  setTargeting(tower: number, mode: TargetMode): Result;
  /** Sends wave 1 (first call) or the next wave early; pays the early-call bonus. */
  callWave(): Result<{ wave: number; bonus: number }>;
  /** After the campaign is won (FightView.campaign.won): go on into endless play. */
  continueEndless?(): Result;
  setPaused(paused: boolean): void;
  setSpeed(speed: 1 | 2 | 3): void;
  /** Moving a tower to a free tile: a fee of MOVE.fee of its PURCHASE price (training not counted; phase 3);
   *  build and experience are kept; it does not fire for MOVE.pause seconds. */
  moveQuote?(tower: number, c: number, r: number): { ok: boolean; cost: number; afford: boolean; reason: string };
  move?(tower: number, c: number, r: number): Result<{ cost: number }>;
  /** Chooses, changes (free: the old element's points come back) or removes (null) the tower's element: needs a form
   *  and level 14 (model.pickElement says why not). Changing or removing is refused while a wave runs (code 'wave',
   *  reason "Change between waves."); choosing the first element is not. */
  pickElement?(tower: number, element: ElementId | null): Result<{ tower: TowerView }>;
  /** Empties the element's tree (its points come back), keeping the element. Between waves only. */
  resetElement?(tower: number): Result<{ tower: TowerView }>;
}

/** The whole fight: read side, commands, and the loop. */
export interface FightApi extends FightView, FightCommands {
  /** Advances real time: runs as many fixed ticks as the time and the speed ask for (at most 8 a call; the rest
   *  is dropped, so a slow phone runs slower instead of spiralling). Nothing while paused or over. */
  frame(realSeconds: number): number;
  /** Exactly one tick of TICK seconds, paused or not (tests, bots). */
  step(): void;
  /** Events since the last drain (oldest first); valid until the next step. This is the DEFAULT reader
   *  (FightApi.events): a reader like those of subscribe(), always there. Phase 4: if nobody drains it, it costs
   *  nothing and holds nothing back; drained late, it returns the newest EVENT_RING events and counts the rest in
   *  `events.lost`. */
  drainEvents(): readonly FightEvent[];
  /** The default reader as an object (phase 4): `events.drain()` is drainEvents(), `events.lost` what it lost,
   *  `events.close()` does nothing. The game shell can use it where it wants an EventReader. */
  readonly events?: EventReader;
  /** A new reader of the events from now on, with its own drain() (phase 3): the renderer, the interface and the
   *  sound each read every event once, without handing batches to each other. Phase 4: readers are independent;
   *  one that falls behind loses only its own oldest events (EventReader.lost), never another reader's. close()
   *  a reader you drop (good manners; an undrained open reader costs nothing). */
  subscribe(): EventReader;
  /** The run as a plain JSON object (versioned) for Continue; load it with loadFight (./fight.ts). Between waves
   *  it is the board as it stands; while a wave is on the board it is the board as it was when the oldest wave
   *  still on it was sent (that wave comes again, and what came after it is not kept). Mechanic meters start
   *  fresh. A loaded fight is deterministic from the save and the commands after it. */
  save?(): FightSave;
  /** What loading a save could not keep (loadFight; empty for a new fight): towers whose element (with its points) no
   *  longer fits and was dropped, the weapon build kept ("This tower's element no longer fits; its points are back"),
   *  and towers whose build lost steps that no longer exist or replay (the rest kept). */
  readonly restored?: RestoreReport;
}

export interface RestoreReport {
  readonly elementDropped: readonly { tower: number; element: ElementId }[];
  readonly stepsDropped: readonly { tower: number; steps: readonly string[] }[];
}

/** FightTest.spawn's options. hp, armor and shield are absolute (damage units); armour in reference hits is
 *  `armourHits`. Abilities run as in a wave (tests of one ability pass `noAbilities` to switch the others off). */
export interface SpawnOpts {
  d?: number; off?: number; hp?: number; speed?: number; wave?: number; armor?: number; shield?: number;
  armourHits?: number; tier?: TierId; mods?: readonly ModifierId[]; noAbilities?: boolean;
  /** Its threat for the telemetry's accounting (default: the archetype's threat with these modifiers and tier,
   *  src/rpg/sim/telemetry.ts testThreat). Changes nothing in the fight. */
  threat?: number;
}

/** For tests and bots only (createTestFight in ./fight.ts): set up a situation without playing to it. */
export interface FightTest extends FightApi {
  /** An enemy of `kind` at `d` tiles along the lane (default 10), with this health (default: the kind's at wave
   *  `wave`, default 1), standing still if speed is 0. */
  spawn(kind: EnemyKind | EnemyId, opts?: SpawnOpts): EnemyView;
  addGold(gold: number): void;
  /** Raises (never lowers) a tower's level, keeping its ranks. */
  setLevel(tower: number, level: number): Result<{ tower: TowerView }>;
  /** Runs n ticks. */
  run(ticks: number): void;
  /** One hit on an enemy outside any tower's attack (tests of the damage pipeline): from `tower` (-1 none), of
   *  `cause` (default 'attack'), with the hit's own armour ignored and shield multiplier; `beamTicks` makes it a beam
   *  tick of a beam ticking that many times a second. Returns what it dealt. Offspring of a kill appear at the end of
   *  the next step. */
  strike?(enemy: EnemyView, amount: number, o?: { tower?: number; cause?: Cause; armorIgnore?: number; shieldMult?: number; beamTicks?: number }): { dealt: number; killed: boolean };
  /** Gives an enemy these abilities instead of its own (tests of one ability). */
  giveAbilities?(enemy: EnemyView, abilities: readonly AbilitySpec[]): void;
  // ---- the balancing framework (ENGINE; concept/docs/balance/TELEMETRY.md) ----
  /** A hash of the whole state of the fight (towers, enemies with health, shields, positions, statuses and element
   *  meters, projectiles, zones, the random generator, gold, gate, wave, time): equal states, equal hashes; 16 hex
   *  digits. Reads only. */
  stateHash?(): string;
  /** Switches off, for one tower, its element's effects ('element') and/or mechanics by id (a weapon mechanic such as
   *  'cannon.blast' or an element mechanic such as 'poison.rupture'), without changing its build, sheet, cost or
   *  plain attack: "what does this add" comparisons. An empty list switches everything back on. Refused for an
   *  unknown id. Test fights only. */
  mute?(tower: number, what: readonly string[]): Result;
  /** Between waves: the next wave sent (callWave, or the timer) is wave `wave` (the campaign's own wave of that
   *  number). Refused while a wave is on the board. */
  setWave?(wave: number): Result;
}

export interface FightSave {
  v: 1;
  seed: number;
  rng: number;
  time: number;
  tick: number;
  /** The last wave sent before this state; the next wave is wave + 1. */
  wave: number;
  started: boolean;
  gold: number;
  gate: number;
  nextId: number;
  stats: { kills: number; leaked: number; goldEarned: number; dealt: number; dropped: number };
  towers: {
    id: number; c: number; r: number; weapon: WeaponId; level: number; xp: number;
    ranks: Record<NodeId, number>; secondary: WeaponId | null; targeting: TargetMode;
    price: number; training: number; dealt: number; kills: number; born: number;
    /** The damage meter (phase 4; absent in older saves: the meter then starts empty). */
    meter?: MeterSave;
    /** Its element (absent in saves made before the elements, and for a tower without one). */
    element?: ElementId | null;
  }[];
  /** The campaign was won, and the player chose endless play (absent in older saves: neither). */
  won?: boolean;
  endless?: boolean;
}

export interface FightOptions {
  seed?: number;
  /** The mechanics to run (default: the registry of ./mechanics). Tests pass their own. */
  mechanics?: readonly MechanicImpl<any>[];
  /** The elements to run (default: every element of ./elements). Tests pass their own. Typed loosely here; the
   *  shape is ElementImpl in ./elements/core/types.ts. */
  elements?: readonly unknown[];
  /** The enemy ability modules to run besides the core ones (default: every module of ./enemies). Tests pass their
   *  own to try one ability alone. */
  abilities?: readonly EnemyAbilityImpl<any>[];
  startGold?: number;
  /** Enemy health x this (default 1): an easy mode, and bots that measure the pace (experience is a share of a
   *  wave's health, so the pace does not depend on it). */
  difficulty?: number;
  /** New towers start on their weapon's default mode (DEFAULT_TARGETING); false: on First (createTestFight's
   *  default, so hand-made test situations stay as they were). */
  defaultTargeting?: boolean;
  /** Custom lane as tile-centre waypoints (tests). */
  waypoints?: readonly (readonly [number, number])[];
  /** A telemetry recorder the fight writes into (./telemetry.ts createTelemetry). Absent or null: no telemetry and
   *  no work for it. It never changes an outcome. One recorder per fight. */
  telemetry?: import('./telemetry').TelemetryRecorder | null;
  /** Balancing scenarios: after wave `lastWave` has been sent, no further wave goes out by itself (callWave still
   *  sends one). Default 0: no last wave. */
  lastWave?: number;
  /** Balancing scenarios: the gate cannot end the run. A leak still costs its whole gate value (FightStats, the
   *  'leak' event, telemetry); the gate stays at 0 at worst and wins back as usual. Default false. */
  noDefeat?: boolean;
}

/* ======================================================================================================
 * 4. THE MECHANIC API
 *
 * A mechanic is one MechanicDef.id of the data (Sheet.has[id] says whether a tower has it; its numbers are in
 * Sheet.stats). An implementer writes ONE object per id with defineMechanic() (./registry.ts), puts it in the
 * `MECHANICS` list of src/rpg/sim/mechanics/<weapon>/index.ts (the weapon whose data file declares the id:
 * 'gunner.*' and 'gunner+*' in gunner/, 'arc.*' and 'arc+*' in arc/ ...), and never touches the core.
 *
 * DELIVERY is the core's: each weapon's plain attack (WeaponDef.delivery) is fired by the core with damage,
 * rate, range, crit and critMult from the sheet. A mechanic changes what an attack does through TRIGGERS (the
 * hooks below), CONDITIONS (plain code over ctx, the hit, its tags and meters) and EFFECTS (the ctx methods),
 * and every effect it makes gets the PROPAGATION rules for free:
 *
 *  1. Eligibility. hit, crit and kill hooks only see hits whose cause is in `listens` (default: the tower's own
 *     attacks, ['attack', 'repeat']). An explosion's hits never reach an on-hit mechanic that did not ask.
 *  2. No self-trigger. A mechanic that `makes` effects of kind X never fires on a hit whose lineage (the kinds
 *     of every effect that led to it) already holds X: an explosion never sets off an explosion, a repeat never
 *     repeats, a discharge never discharges. `again` lets it through up to a depth (Runaway Current, Chain
 *     Reaction, Detonation Loop take theirs from a stat).
 *  3. Depth. Every effect is one deeper than what caused it; nothing runs deeper than MAX_DEPTH (rules.ts).
 *  4. Effects are queued, never recursive: ctx.damage / explode / chain / launch / repeat take effect after the
 *     current hook returns, in order, within the same tick (or after `delay`). Hooks never see a half-done hit.
 *  5. Proc coefficient. ctx.chance(p) is scaled by the proc coefficient of the triggering hit's cause (attack
 *     1, explosion 0.25 ...: rules.ts PROC); `exact: true` for chances that are not procs.
 *  6. Internal cooldowns. ctx.ready(seconds) per tower, ctx.readyOn(enemy, tag, seconds) per enemy.
 *  7. Budgets. Targets per area, jumps per chain, pierces and turns per shot, secondary projectiles and effect
 *     hits per tower per tick, and in all are capped (rules.ts LIMITS). Over a budget an effect is dropped and
 *     counted in FightStats.dropped; nothing throws.
 *  8. Caps of the data. Fire rate at most 40/s, crit chance at most 100%, armour ignored at most 100%, ONE cap
 *     on all extra damage taken (marks plus exposed), the stun rule on champions and bosses: applied by the
 *     core after every mechanic has spoken. A mechanic never clamps them itself.
 *
 * Shared meters live on the tower (or, per enemy, in a tag) so that pairings can read them and push them:
 * the Beam mastery's Lock -> ctx.tower.lock (owner beam.lock); spin-up and wind-up -> ctx.tower.spin (owners
 * gunner.spinUp, gunner.windUp); the Beam's focus -> ctx.tower.focus (owner beam.focus); Arc charge -> tag
 * 'arc.charge' (owner arc.charge, in mechanics/arc/tags.ts). The OWNER keeps the meter on the tower, not in its
 * private state: each tick it reads ctx.tower.<meter>, grows it, and writes it back with ctx.meter, and it resets
 * it on a target change. A pairing that needs to push it (Rolling Lock: +20% Lock per kill; Lock Relay) writes
 * ctx.meter('lock', ctx.tower.lock + 0.2) and the owner carries on from there. What a full meter GIVES on this
 * primary belongs to the pairing.
 *
 * Rules for hooks: no allocation in hit and fire hooks where avoidable (state objects are made once); never keep
 * ctx, hit, shot or a query's array beyond the call; read stats with ctx.stat(id) or ctx.s[id] (both fine); all
 * randomness through ctx.random / ctx.chance (seeded); time only from ctx.time.
 * ====================================================================================================== */

/** The kind of an effect, and the cause of every hit. */
export type Cause =
  | 'attack'      // the tower's own primary attack: a bullet, shell, missile, slug (every enemy it pierces), the
                  //   bolt's first target, a beam tick
  | 'repeat'      // an extra copy of the attack made by a mechanic (hit counter, twin feed, volley, burst)
  | 'projectile'  // a secondary projectile: fragment, spark, pod, micro-rocket, bomblet, ricochet
  | 'chain'       // a jump of lightning (the Arc's jumps, discharge jumps, arcs, lances)
  | 'discharge'   // stored energy released on one enemy (Arc charge, rupture, limpets, snap)
  | 'explosion'   // area damage around a point (blasts, Cannon mastery explosions, death explosions)
  | 'dot'         // damage over time on one enemy (burn, emitters, scorch)
  | 'zone'        // damage from standing in a field or line (Conductive Field, orbital strike, live line)
  | 'link'        // damage along a standing link (tether, static link, tracer beam, held beam)
  | 'effect'      // anything else a mechanic deals
  | 'element';    // damage of the tower's element (its statuses, explosions, zones: src/rpg/sim/elements). The
                  //   tower's weapon mechanics never see these hits (no preHit, hit, crit or kill hook runs for them)

export const CAUSES: readonly Cause[] = ['attack', 'repeat', 'projectile', 'chain', 'discharge', 'explosion', 'dot', 'zone', 'link', 'effect', 'element'];

/** A read-only enemy as mechanics see it. */
export type Foe = EnemyView;

/** Stat values: (base + adds) x (1 + pcts) x muls, with the StatDef limits (the model's evaluation). */
export type Stats = Readonly<Record<StatId, number>>;

/** A per-enemy value a mechanic keeps: charge, pressure, hits on the same enemy, limpets, marks, cooldowns.
 *  Made with defineTag() at module level; stored on the enemy by the core (a few slots per enemy, oldest-ending
 *  evicted first). */
export interface TagDef {
  /** A unique name; use the mechanic's id or '<mechanic>.<what>' ('arc.charge', 'gunner.stagger.hits'). */
  id: string;
  /** true: each tower keeps its own value on an enemy (charge, counters); false: one value for all towers. */
  perTower: boolean;
  /** Threshold: a stat id (read on the tower that adds) or a number. Every add that leaves the value at or
   *  above it makes the core call the `full` hook of every mechanic of that tower that has one, with this tag
   *  (so a full hook that declines, e.g. on a cooldown, gets its turn at a later add). The full hook resets the
   *  value itself. Absent = no threshold. */
  max?: StatId | number;
  /** Seconds after the last add or set before the value is forgotten (default 4; Infinity = never). */
  keep?: number;
  /** What the core does with the value by itself:
   *  'mark'    : +value (a fraction) damage taken from THIS tower    } summed with every other mark and exposed
   *  'exposed' : +value (a fraction) damage taken from EVERY tower   } on the enemy, then ONE cap (rules.ts)
   *  'shred'   : armour x (1 - value), summed over shreds, capped (rules.ts)
   *  'none'    : nothing (default): a counter for the mechanic's own use. */
  role?: 'mark' | 'exposed' | 'shred' | 'none';
  /** Shown on the enemy: 'charge' feeds EnemyView.charge (value / max), 'lock' feeds EnemyView.lock. */
  view?: 'charge' | 'lock';
}
/** Opaque handle of a TagDef. */
export interface Tag { readonly id: string; readonly key: number }

/** Opaque handle of a shot flag (shotFlag()): marks a shot as a special round so that later hooks know it. */
export interface ShotFlag { readonly id: string; readonly bit: number; readonly word: 0 | 1 }

/** How an attack reaches its target. The core runs each; mechanics change the Shot. */
export type Delivery =
  | 'projectile'  // a bullet flying straight and fast at the target; hits it on arrival (Gunner)
  | 'shell'       // lobbed to where the target will be; lands at a point; the target may have slipped out (Cannon)
  | 'homing'      // a missile that steers after its target and cannot miss (Missile)
  | 'line'        // instant: a straight line through the target to the end of range, hitting up to 1 + pierce
                  //   enemies in order (Railgun)
  | 'bolt'        // instant: strikes the target at once (Arc; jumps are a mechanic's ctx.chain)
  | 'beam';       // continuous: a tick of damage / rate on the target `rate` times a second (Beam)

/** The attack being made. `fire` hooks may change every writable field before the core launches it; a shot
 *  made by ctx.repeat or ctx.launch is one too. While it flies (and along an instant line), hit and crit hooks may
 *  change what is read at its NEXT enemy: damage, pierce, pierceLoss, pierceGain, carry, carryShare, carryReach,
 *  carryOnHit, retargets, reach, retargetBonus, the flags. Changing delivery, target or aim point after launch
 *  does nothing. */
export interface Shot {
  readonly tower: number;
  /** A fire hook may change it (Penetrator Shells fly flat: 'shell' -> 'line'; Rail Launch; Overshoot). */
  delivery: Delivery;
  kind: ProjectileKind | 'none';
  look: string;
  cause: Cause;
  target: Foe | null;
  /** Aim point in tiles (the target's position, or a point for shells and lines). */
  tx: number;
  ty: number;
  /** Damage of one hit (for a beam: of one tick). */
  damage: number;
  /** Crit chance 0..1 and crit multiplier (x2 = 2); forceCrit makes it a crit whatever the roll. */
  crit: number;
  critMult: number;
  forceCrit: boolean;
  /** Share of armour not counted, 0..1 (summed with the hit's own, capped at 1 by the core). */
  armorIgnore: number;
  /** Damage x this against shields. */
  shieldMult: number;
  /** Further enemies it goes through after the first, the share of damage it loses at each, and the share it
   *  GAINS at each (momentum). Every delivery honours pierce: lines and bullets along their path, bolts and beam
   *  ticks behind their target, lobbed shells on through their landing point. Note: railgun.passThrough adds
   *  railgun.passes on every attack (order -8); a pairing that delivers pierce its own way sets pierce in its own
   *  later fire hook. */
  pierce: number;
  pierceLoss: number;
  pierceGain: number;
  /** When its target dies first: turns to another enemy within `reach` tiles of where the target stood (flying
   *  shots and lobbed shells alike), up to `retargets` times, with damage x (1 + retargetBonus) after a turn. */
  retargets: number;
  reach: number;
  retargetBonus: number;
  /** Pursuit: after EVERY hit (not only kills) it flies on to a new enemy within `reach`, while `carry` lasts. */
  carryOnHit: boolean;
  /** Reach for carrying on (after a kill or a hit), when it differs from the re-target reach; 0 = `reach`. */
  carryReach: number;
  /** A flying shot that hits whatever its straight path crosses, not only its target (Rail Launch). */
  sweep: boolean;
  /** Which enemy a turn (re-target or carry on) picks within reach: the nearest new one, or the strongest. */
  pick: 'near' | 'strong';
  /** After it KILLS its target: flies on to the next enemy within `reach`, up to `carry` times, with
   *  carryShare of its damage. */
  carry: number;
  carryShare: number;
  /** Flight speed in tiles/s (0 = instant); homing steers. */
  speed: number;
  homing: boolean;
  /** Draw scale. */
  size: number;
  /** Shot number of the tower (1, 2, 3 ...): "every Nth shot" reads it. */
  readonly index: number;
  /** Special-round flags (shotFlag); use ctx.flag / ctx.flagged. */
  flags0: number;
  flags1: number;
  /** A fire hook may cancel the attack (a capacitor storing its energy, a salvo waiting for its next shell). */
  cancel: boolean;
}

/** One hit on one enemy. preHit hooks may change the writable part before the damage; hit, crit and kill
 *  hooks read the result. Never keep it. */
export interface Hit {
  readonly tower: number;
  readonly enemy: Foe;
  readonly cause: Cause;
  /** Bits of every Cause on the way to this hit (1 << CAUSES.indexOf(c)), its own included. */
  readonly lineage: number;
  readonly depth: number;
  /** Proc coefficient of this hit's cause (rules.ts PROC). */
  readonly proc: number;
  /** The shot, for attacks, repeats and projectiles; null for explosions, chains, dots, zones, links. */
  readonly shot: Shot | null;
  /** 0 for the first enemy a shot hits, 1 for the first it pierces, 2 ... */
  readonly pierced: number;
  /** The mechanic that made it ('' for the plain attack). */
  readonly name: string;
  /** The root: the attack (or tick, zone pulse) this hit comes from, for per-attack budgets (Ctx.perRoot). */
  readonly root?: number;
  readonly x: number;
  readonly y: number;
  /** Hits of one explosion, chain or zone tick share a group id (0 for a single hit) and know how many enemies
   *  the group hits (Fire Discipline: "an explosion that hits 3 or more"). */
  readonly group: number;
  readonly groupSize: number;
  // ---- preHit may change ----
  amount: number;
  critChance: number;
  critMult: number;
  forceCrit: boolean;
  armorIgnore: number;
  shieldMult: number;
  /** Extra damage taken from this hit's tower beyond marks (a fraction, e.g. Kill Order 0.15). Counts under the
   *  one cap on extra damage taken. */
  amp: number;
  /** A pierced enemy that costs the shot no pierce and no damage loss (Burn-Through at full Lock). */
  free: boolean;
  // ---- the result (hit, crit, kill hooks) ----
  readonly crit: boolean;
  /** Damage taken by shield and health together (overkill not counted). */
  readonly dealt: number;
  readonly killed: boolean;
  /** Damage beyond what killed it. */
  readonly overkill: number;
}

/** The end of a shot's flight: a shell landed, a missile reached its target or ground, a line or bullet ran out. */
export interface Landing {
  readonly shot: Shot;
  readonly x: number;
  readonly y: number;
  /** The enemy it ended in (shell: the target if still within its hit radius), or null on empty ground. */
  readonly enemy: Foe | null;
  /** Enemies it went through, killed on the way. */
  readonly pierced: number;
  readonly kills: number;
  /** Every enemy it hit, in order (valid during the hook). */
  readonly hits: readonly Foe[];
}

/** A chain of jumps (ctx.chain). `chain` hooks of the tower's mechanics may change it before it runs. */
export interface ChainSpec {
  /** The mechanic that started it: hooks filter by it ('arc.chain' the bolt's jumps, 'arc.charge' a discharge). */
  name: string;
  /** The enemy it starts from (set by the core) and the shot whose hit started it, if the starter passes it
   *  (Spark Spray forks the chains of counted bolts). */
  origin: Foe | null;
  shot: Shot | null;
  /** Damage the shares apply to. */
  amount: number;
  jumps: number;
  /** Tiles one jump reaches. */
  range: number;
  /** Share of `amount` each jump deals, and the share added at every further jump (Chain Lightning). */
  share: number;
  growth: number;
  /** Next enemy: the nearest not yet hit, or the strongest in reach. */
  pick: 'near' | 'strong';
  /** Chance at each jump to fork into a second jump (forks do not fork again). */
  fork: number;
  /** With no new enemy in reach: jump back to one already hit with this share of the jump (0 = stop). The core
   *  applies the share (Jump.rebound marks such a jump). */
  rebound: number;
  cause: Cause;
  crit: 'never' | 'roll';
  /** Pierce along each jump's line: further enemies on the segment, each taking the jump less pierceLoss. */
  pierce: number;
  pierceLoss: number;
  /** Seconds each jump waits (a slow, hunting chain); 0 = all jumps at once. The chain hooks run once. */
  delay?: number;
  /** Enemy ids the chain never jumps to (the enemies of a spine already struck). */
  skip?: readonly number[];
}
/** One jump, for `jump` hooks. */
export interface Jump {
  readonly name: string;
  readonly from: Foe;
  readonly to: Foe;
  /** 1 for the first jump. */
  readonly index: number;
  readonly amount: number;
  readonly fork: boolean;
  /** A jump back to an enemy already hit (its amount already carries ChainSpec.rebound). */
  readonly rebound?: boolean;
  /** Where the jump left from (the origin's place when it had died). */
  readonly x0?: number;
  readonly y0?: number;
}
/** A finished chain, for `chainEnd` hooks. */
export interface ChainEnd {
  readonly name: string;
  readonly first: Foe;
  /** The last enemy reached (first if no jump was made). */
  readonly last: Foe;
  readonly jumps: number;
  /** Jumps that found no enemy (Seeker Sparks, Pursuit Lock spend them). */
  readonly left: number;
  readonly amount: number;
  /** Where the chain ended (the last enemy's place). */
  readonly x?: number;
  readonly y?: number;
}

/** An explosion about to go off (explode hooks). */
export interface Explosion {
  x: number;
  y: number;
  r: number;
  amount: number;
  stun: number;
  push: number;
  slow: number;
  slowTime: number;
  exclude: Foe | null;
  cancel: boolean;
  /** The name it carries and the mechanic that made it; its group id; its cause. */
  readonly name: string;
  readonly origin: string;
  readonly group: number;
  readonly cause: Cause;
}

export interface DamageOpts {
  /** Default: the mechanic's `makes`, else 'effect'. */
  cause?: Cause;
  /** Crit roll with the tower's crit chance and multiplier (default 'never' for effects). */
  crit?: 'never' | 'roll' | 'always';
  /** Share of armour not counted, 0..1. Damage over time ('dot', 'zone', 'link') ignores armour anyway. */
  armorIgnore?: number;
  shieldMult?: number;
  /** For events and for hooks that filter by name; default the mechanic's id. */
  name?: string;
  /** Seconds to wait first (fuses, aftershocks). */
  delay?: number;
  /** Beam damage: this many hits a second of it (the beam's tick rate). Armour then meets it once per quarter
   *  second on that quarter second's damage, like the beam's own ticks (a fan, a spill). Absent: a plain hit. */
  beamTicks?: number;
}

export interface ExplodeOpts extends DamageOpts {
  /** Not hit by it (the target of a shot whose own hit already counted). */
  exclude?: Foe | null;
  /** Statuses on every enemy hit (after the boss rule). */
  stun?: number;
  push?: number;
  slow?: number;
  slowTime?: number;
}

export interface LaunchSpec {
  kind: ProjectileKind;
  /** Default: 'shell' with `flight`, 'homing' with `homing`, else 'projectile'. 'line' is an instant line from
   *  (x, y) through the target or (tx, ty) to `reach` tiles (default the tower's range), honouring pierce (a
   *  slug that turns, a side rail); 'bolt' strikes the target at once. */
  delivery?: Delivery;
  /** Seconds before it leaves (the shells of a barrage, the slugs of a stitch). */
  delay?: number;
  look?: string;
  /** Default 'projectile'. */
  cause?: Cause;
  /** Start point (default the tower). */
  x?: number;
  y?: number;
  /** At an enemy (homing or straight), or at a point (shells, bomblets). */
  target?: Foe | null;
  tx?: number;
  ty?: number;
  damage: number;
  speed?: number;
  homing?: boolean;
  /** Lobbed: lands at (tx, ty) after `flight` seconds. */
  flight?: number;
  pierce?: number;
  pierceLoss?: number;
  retargets?: number;
  reach?: number;
  carry?: number;
  carryOnHit?: boolean;
  carryShare?: number;
  carryReach?: number;
  retargetBonus?: number;
  pierceGain?: number;
  pick?: 'near' | 'strong';
  sweep?: boolean;
  /** Copies this shot's special-round flags onto the launched one (side rails carry the main shot's flags). */
  flagsFrom?: Shot | null;
  armorIgnore?: number;
  crit?: 'never' | 'roll';
  size?: number;
  flags?: readonly ShotFlag[];
}

export interface RepeatOpts {
  /** Damage x this (Heavy Repeats 1.15, a hammer 4). Default 1. */
  damage?: number;
  /** At this enemy instead of the tower's target. */
  target?: Foe | null;
  flags?: readonly ShotFlag[];
  look?: string;
  /** Seconds to wait (the shells of a salvo, the slugs of a burst). */
  delay?: number;
  /** Counts as one of the tower's own attacks (cause 'attack'): hit counters and on-hit mechanics take it as a
   *  shot of its own (the slugs of a burst). The mechanic that made it still never sees it (rule 2). */
  asAttack?: boolean;
}

export interface ZoneSpec {
  kind: FieldKind;
  look?: string;
  /** Circle at (x, y) radius r, or line (x, y)-(x1, y1) half-width r; tiles. */
  x: number;
  y: number;
  x1?: number;
  y1?: number;
  r: number;
  seconds: number;
  /** Follows the tower, an enemy (the zone ends when it dies) or one of this tower's projectiles (ends when it lands). */
  follow?: 'tower' | Foe | ProjectileView;
  /** Damage per second to every enemy inside (cause 'zone'), applied every `every` seconds (default 0.25). */
  dps?: number;
  every?: number;
  /** Each enemy takes the zone's damage only once (an electrified line crossed). */
  once?: boolean;
}
export interface Zone {
  readonly id: number;
  /** Writable while it lives: move it (a line moves both ends), grow it, change its damage. */
  x: number;
  y: number;
  x1: number;
  y1: number;
  r: number;
  dps: number;
  power: number;
  until: number;
  readonly mechanic: string;
  end(): void;
}

export interface LinkSpec {
  kind: LinkKind;
  look?: string;
  /** Ends: an enemy, or the tower (null). */
  a: Foe | null;
  /** Instead of a: the end rides on one of this tower's projectiles in flight (a missile's beam) and the link
   *  ends when it lands. */
  from?: ProjectileView;
  b: Foe;
  seconds: number;
  /** Damage per second to each end (cause 'link'); `toA` false spares end a. */
  dps?: number;
  toA?: boolean;
  width?: number;
}
export interface Link {
  readonly id: number;
  readonly a: Foe | null;
  readonly b: Foe;
  /** Seconds it has held. */
  readonly age: number;
  dps: number;
  power: number;
  until: number;
  readonly mechanic: string;
  end(): void;
}

/** Live modifiers for this tick, gathered from every mechanic's `modify` hook (spin-up, Lock, focus, wind-up).
 *  Start at 1 (multipliers) and 0 (adds) every tick; the core applies them to the sheet's numbers, then the caps. */
export interface Live {
  damage: number;      // x
  rate: number;        // x
  range: number;       // x
  crit: number;        // + chance, fraction (0.10 = +10 points)
  critMult: number;    // + multiplier (0.5 = +0.5x)
  armorIgnore: number; // + fraction
}

export type Meter = 'spin' | 'focus' | 'lock' | 'charge';
export type RetargetReason = 'died' | 'left' | 'switched';

/** What a hook gets. One object reused for every call: never keep it. */
export interface Ctx<S> {
  readonly time: number;
  readonly dt: number;
  /** The tower whose mechanic runs (its live view: target, meters, level ...). */
  readonly tower: TowerView;
  /** The tower's sheet stats; ctx.stat(id) is the same with 0 for an unknown id. */
  readonly s: Stats;
  stat(id: StatId): number;
  /** Whether the tower has a mechanic switched on (Sheet.has). */
  has(mechanic: string): boolean;
  /** This mechanic's state on this tower (from `state()`), kept while the mechanic stays on. */
  readonly state: S;
  /** The tower's current target, or null. */
  readonly target: Foe | null;
  /** The tower's live range in tiles (the sheet's range with this tick's live modifiers, capped). */
  readonly range?: number;
  /** Lineage (Cause bits), depth and root of what this hook is handling: the triggering hit, or for `full` what
   *  added the tag. Effects made now get this lineage plus their own kind, depth + 1 and the same root. */
  readonly lineage?: number;
  readonly depth?: number;
  readonly root?: number;
  /** A per-attack budget: true (and counted) while this mechanic has used `key` fewer than `max` times for the
   *  current root (one bolt and everything it set off). For cascades whose limit is per bolt, not per depth. */
  perRoot?(key: string, max: number): boolean;
  /** The 'discharge' event (drawing only; deal its damage with ctx.damage). */
  discharge?(e: Foe, amount: number): void;

  // ---- randomness (seeded) ----
  random(): number;
  /** True with probability p (0..1) x the proc coefficient of the hit being handled; exact: no proc scaling. */
  chance(p: number, exact?: boolean): boolean;

  // ---- cooldowns ----
  /** Per tower: true if `slot` (0..3) is ready, and starts it for `seconds`. */
  ready(seconds: number, slot?: number): boolean;
  /** Per enemy: true if `tag` is not running on `e`, and starts it for `seconds` (a perTower 'none' tag). */
  readyOn(e: Foe, tag: Tag, seconds: number): boolean;

  // ---- effects (queued; see the propagation rules) ----
  damage(e: Foe, amount: number, opts?: DamageOpts): void;
  /** Returns the explosion's group id (Hit.group of its hits, Explosion.group in explode hooks), known at once. */
  explode(x: number, y: number, radius: number, amount: number, opts?: ExplodeOpts): number;
  /** A chain from `from`; if `from` is dead when it runs (killed by the very hit), it starts where it stood.
   *  `spec.shot` is copied: the chain's hooks see a stable shot however late it runs. */
  chain(from: Foe, spec: Partial<ChainSpec> & Pick<ChainSpec, 'amount' | 'jumps' | 'range' | 'share'>, delay?: number): void;
  launch(spec: LaunchSpec): void;
  /** Fires the tower's attack again at once (cause 'repeat'), outside its fire rate. */
  repeat(opts?: RepeatOpts): void;
  stun(e: Foe, seconds: number): void;
  /** Disrupted: e's shield cannot regrow for `seconds` from now (the longer of this and any Disrupted it already has;
   *  the core's shield rule waits for it on top of the shield's own delay, bosses included). Not a stun: no boss share
   *  and no immunity. Plasma's shots call it on the hit that breaks a shield. */
  disrupt?(e: Foe, seconds: number): void;
  slow(e: Foe, share: number, seconds: number): void;
  push(e: Foe, tiles: number): void;
  /** Damage over time: `dps` for `seconds` (cause 'dot'); one per mechanic per tower per enemy, renewed by a new
   *  call (the stronger dps and the longer time win). */
  burn(e: Foe, dps: number, seconds: number, name?: string): void;
  /** Stacking damage over time (cause 'dot', sets the burning status): every call adds a stack with its own dps
   *  and timer, at most `stacks` (default 1) per name per tower; at the cap the stack ending soonest is renewed. */
  dot?(e: Foe, dps: number, seconds: number, opts?: { name?: string; stacks?: number }): void;
  /** One lightning strike from a point to an enemy (a 'chain' event and damage, cause 'chain' by default):
   *  arcs from a blast, a missile in flight, a beam's target. */
  zap(x: number, y: number, e: Foe, amount: number, opts?: DamageOpts): void;
  zone(spec: ZoneSpec): Zone;
  link(spec: LinkSpec): Link;
  /** Zones and links this mechanic made on this tower that still live. */
  zones(): readonly Zone[];
  links(): readonly Link[];
  /** This tower's projectiles in flight (Storm Carrier, Solar Pursuit). */
  projectiles(): readonly ProjectileView[];

  // ---- per-enemy tags ----
  tag(e: Foe, tag: Tag): number;
  /** Adds and returns the new value; at or above the tag's max the `full` hooks run (after this hook returns). */
  addTag(e: Foe, tag: Tag, amount: number, seconds?: number): number;
  setTag(e: Foe, tag: Tag, value: number, seconds?: number): void;
  clearTag(e: Foe, tag: Tag): void;
  /** Alive enemies that carry `tag` from this tower (from anyone for a shared tag). A few times a second, not
   *  per hit. */
  tagged(tag: Tag): readonly Foe[];

  // ---- the shot being fired or handled ----
  flag(shot: Shot, f: ShotFlag): void;
  flagged(shot: Shot | null, f: ShotFlag): boolean;

  // ---- the tower ----
  /** Holds the current target (true) until it dies or leaves range, whatever the targeting mode says: Fixation,
   *  Lock On, Focal Point. To choose a target, use the aim hook. */
  hold(on: boolean): void;
  meter(m: Meter, value: number): void;
  pips(filled: number, max: number): void;
  /** A visual of this mechanic (event 'effect' with its name). */
  show(x: number, y: number, r?: number, x1?: number, y1?: number, e?: Foe | null): void;

  // ---- queries (alive enemies; each returns a buffer valid until 8 more queries) ----
  /** Enemies within r of (x, y): GEOMETRY (area effects): hidden enemies included. Pass `seen` true when choosing a
   *  target among them (a jump, a seek, a launch): hidden enemies are then left out (nothing aims at one). */
  near(x: number, y: number, r: number, exclude?: Foe | null, seen?: boolean): readonly Foe[];
  /** Enemies on the segment within half-width w, in order along it. */
  line(x0: number, y0: number, x1: number, y1: number, w: number): readonly Foe[];
  nearest(x: number, y: number, r: number, exclude?: Foe | null): Foe | null;
  strongest(x: number, y: number, r: number, exclude?: Foe | null): Foe | null;
  /** In the tower's (live) range. */
  inRange(): readonly Foe[];
  /** The point within the tower's range with the most enemies within r of it, and how many. */
  densest(r: number): { x: number; y: number; n: number };
  /** Damage of this tower's shots in flight at e (overkill guards, spreading a stream over a group). */
  incoming(e: Foe): number;
}

/** The triggers. Every hook is optional. */
export interface Hooks<S> {
  /** The mechanic switched on for a tower (placed, node bought). */
  on?(ctx: Ctx<S>): void;
  /** It switched off (revoked, reset, sold). Its zones and links end by themselves. */
  off?(ctx: Ctx<S>): void;
  /** Every tick, first. Meters, ramps, fields. */
  tick?(ctx: Ctx<S>): void;
  /** Every tick, after the target is chosen (so a new target's bonuses count from its first shot): add to the
   *  live modifiers. */
  modify?(ctx: Ctx<S>, live: Live): void;
  /** Choose the target: return an enemy to attack it, undefined for no opinion (the tower's targeting decides).
   *  The first mechanic (in sheet order) with an opinion wins. */
  aim?(ctx: Ctx<S>, current: Foe | null): Foe | null | undefined;
  /** The target changed (from may be null at the first target; to may be null when it lost every target). */
  retarget?(ctx: Ctx<S>, from: Foe | null, to: Foe | null, why: RetargetReason): void;
  /** An attack is about to launch: change the shot, flag it, cancel it, count it. */
  fire?(ctx: Ctx<S>, shot: Shot): void;
  preHit?(ctx: Ctx<S>, hit: Hit): void;
  hit?(ctx: Ctx<S>, hit: Hit): void;
  crit?(ctx: Ctx<S>, hit: Hit): void;
  /** The hit killed (any eligible cause of this tower). Runs after hit and crit. A killed enemy is already dead
   *  (alive false, hit.killed true) in preHit's successors: hit, crit and kill hooks all see it dead. */
  kill?(ctx: Ctx<S>, hit: Hit): void;
  /** An enemy that carries a per-tower tag of this tower died, whoever killed it (Limpet Rounds, Meltdown). */
  death?(ctx: Ctx<S>, e: Foe): void;
  /** An explosion of this tower (any mechanic's) is about to go off: change it or cancel it. The mechanic that
   *  made it sees it too. Hookless switches that change another mechanic's blast belong here. */
  explode?(ctx: Ctx<S>, x: Explosion): void;
  /** A shot of this tower ended its flight. The mechanic that launched a projectile (ctx.launch) always sees its
   *  landing, whatever it makes: what it does there is one deeper, so MAX_DEPTH still ends a loop. */
  land?(ctx: Ctx<S>, landing: Landing): void;
  /** chain, jump, chainEnd: the tower's chains. The mechanic that started a chain always sees its own chain's
   *  hooks, whatever it makes (as with the landing of its own projectiles). */
  chain?(ctx: Ctx<S>, spec: ChainSpec): void;
  jump?(ctx: Ctx<S>, jump: Jump): void;
  chainEnd?(ctx: Ctx<S>, end: ChainEnd): void;
  /** Threshold: a tag with `max` reached it on enemy e (added by any mechanic of this tower). */
  full?(ctx: Ctx<S>, e: Foe, tag: Tag): void;
  /** Each enemy inside one of this mechanic's zones, every zone tick (dt = the zone's tick). */
  inZone?(ctx: Ctx<S>, zone: Zone, e: Foe, dt: number): void;
  /** Each of this mechanic's links, every tick. */
  linkTick?(ctx: Ctx<S>, link: Link): void;
  /** One of this mechanic's zones or links ended: by time, by an end dying ('died'), or by end(). */
  expire?(ctx: Ctx<S>, thing: Zone | Link, why: 'time' | 'died' | 'ended'): void;
}

export interface MechanicImpl<S = undefined> {
  /** The MechanicDef.id it implements. */
  id: string;
  /** Per-tower state, made when the mechanic switches on for a tower. */
  state?: () => S;
  /** Causes whose hits reach hit, crit and kill (default ['attack', 'repeat']). preHit sees the same. */
  listens?: readonly Cause[];
  /** The kind of effect it makes: its damage defaults to this cause, and it never fires on a hit whose lineage
   *  holds this kind (rule 2). Leave it out for a mechanic that only changes numbers or shots. */
  makes?: Cause;
  /** Lets it fire on its own kind again while the hit's depth is at most this (a stat id or a number). */
  again?: StatId | number;
  /** Hooks of mechanics run in sheet order (primary, secondary, pairing); a lower `order` runs first. Default 0. */
  order?: number;
  /** Order for single hooks where it must differ from `order` (win the aim early, act late in fire). */
  orders?: Partial<Record<keyof Hooks<S>, number>>;
  hooks: Hooks<S>;
}

/** What coverage() reports (./registry.ts): every mechanic id in the data and every stat id no code reads. */
export interface Coverage {
  mechanics: { id: string; owner: string; implemented: boolean }[];
  implemented: number;
  total: number;
  /** Registered ids that no data declares (typos). */
  unknown: string[];
  /** Stat ids declared in the data that neither the core nor any mechanic source reads. */
  unreadStats: string[];
}

/* ------------------------------------------------------------------------------------------------------
 * Three worked examples (compiled and tested in src/rpg/sim/mechanics/examples.ts; ids there are prefixed
 * 'example.' so they never clash with the real ones the implementers write).
 *
 * (1) A hit counter: "Every {gunner.nth} hits, the next attack repeats at once with {gunner.countPower} damage."
 *
 *   export const count = defineMechanic<{ hits: number }>({
 *     id: 'gunner.count',
 *     state: () => ({ hits: 0 }),
 *     makes: 'repeat',                       // rule 2: the repeat's own hit never counts, so no loop
 *     hooks: {
 *       hit(ctx, hit) {
 *         if (hit.pierced > 0) return;       // one count per attack, not per enemy it pierces
 *         const st = ctx.state;
 *         st.hits += hit.crit && ctx.has('gunner.critCount') ? 2 : 1;
 *         const nth = ctx.stat('gunner.nth');
 *         if (st.hits >= nth) { st.hits -= nth; ctx.repeat({ damage: ctx.stat('gunner.countPower') / 100 }); }
 *         ctx.pips(st.hits, nth);
 *       },
 *     },
 *   });
 *
 * (2) Charge and discharge with jumps (the Arc mastery on any primary):
 *
 *   const CHARGE = defineTag({ id: 'arc.charge', perTower: true, max: 'arc.chargeMax', view: 'charge' });
 *   const SPENT = defineTag({ id: 'arc.charge.spent', perTower: true });   // the once-a-second guard
 *   export const charge = defineMechanic({
 *     id: 'arc.charge',
 *     makes: 'discharge',
 *     again: 'arc.cascadeDepth',             // Runaway Current lets discharges set off discharges, this deep
 *     hooks: {
 *       hit(ctx, hit) { ctx.addTag(hit.enemy, CHARGE, ctx.stat('arc.chargePerHit')); },
 *       full(ctx, e) {                       // the threshold: whoever filled it (Thunderstrike, a field ...)
 *         if (!ctx.readyOn(e, SPENT, 1)) return;
 *         ctx.setTag(e, CHARGE, 0);
 *         const amount = ctx.s.damage * ctx.stat('arc.discharge') / 100;
 *         ctx.damage(e, amount);             // cause 'discharge' (makes)
 *         if (ctx.has('arc.shock')) ctx.stun(e, ctx.stat('arc.shockTime'));
 *         ctx.chain(e, { name: 'arc.charge', amount, jumps: ctx.stat('arc.jumps'),
 *           range: units(ctx.stat('arc.jumpRange')), share: ctx.stat('arc.jumpShare') / 100 });
 *       },
 *     },
 *   });
 *   // Conduction is another mechanic: a `jump` hook that adds conductShare of the charge to `jump.to`; the add
 *   // may fill it, and `full` then runs with the jump's lineage (which holds 'discharge'): blocked unless the
 *   // depth is within arc.cascadeDepth. That is the whole loop guard.
 *
 * (3) A ramp that resets on target change (the Beam's focus):
 *
 *   export const focus = defineMechanic<{ f: number }>({
 *     id: 'beam.focus',
 *     state: () => ({ f: 0 }),               // focus bonus in % of damage
 *     hooks: {
 *       tick(ctx) {
 *         const max = ctx.stat('beam.focusMax');
 *         if (ctx.tower.activity === 'firing') ctx.state.f = Math.min(max, ctx.state.f + ctx.stat('beam.focusRate') * ctx.dt);
 *         ctx.meter('focus', max > 0 ? ctx.state.f / max : 0);
 *       },
 *       modify(ctx, live) { live.damage *= 1 + ctx.state.f / 100; },
 *       retarget(ctx, _from, _to, why) {
 *         const keep = why !== 'switched' && ctx.has('beam.afterglow') ? ctx.stat('beam.focusKeep') / 100 : 0;
 *         ctx.state.f *= keep;
 *       },
 *     },
 *   });
 * ------------------------------------------------------------------------------------------------------ */


/* ======================================================================================================
 * 5. THE ENEMY ABILITY API (ENEMIES_BUILD.md, "How to build an enemy")
 *
 * An enemy is data (src/rpg/contract.ts EnemyDef in src/rpg/data/enemies/<id>.ts); what it DOES beyond health,
 * speed, armour, shield and repair is a list of AbilitySpec, each run by one ability module registered with
 * defineAbility() (src/rpg/sim/enemies/core/abilities.ts). The core calls the hooks; a hook never touches a tower.
 * Rules the core enforces whatever a module does: repair through ctx.repair only (the 10% a second cap);
 * protection through ctx.protect only (the strongest counts, at most 50%, never on the giver); offspring through
 * ctx.release only (at or behind the parent, easing in, never from an offspring, stated maxima, released after
 * the tick's actions); no invulnerability, no immunity, nothing aimed at towers.
 * ====================================================================================================== */

/** What an ability hook gets. One object reused for every call: never keep it. */
export interface EnemyCtx {
  readonly time: number;
  /** Seconds since this ability's last call (a pulse: its `every`; a tick: 1/60). */
  readonly dt: number;
  /** Alive enemies within r tiles of (x, y), hidden ones included (a buffer valid until 8 more queries). */
  near(x: number, y: number, r: number): readonly Foe[];
  /** Repairs e by `amount` of health (never above its maximum, never above its boss phase's threshold, and all
   *  repair e receives is capped at REPAIR_CAP of its health a second). `from` the healer (-1 own regeneration).
   *  Returns the health given. */
  repair(e: Foe, amount: number, from: Foe | null): number;
  /** Protection: e takes `share` less damage for `seconds` (the strongest protection on e counts, at most 50%;
   *  never on the giver itself). */
  protect(giver: Foe, e: Foe, share: number, seconds: number): void;
  /** Releases n offspring of `id` from `parent` (queued; they appear after the tick's actions, at or behind the
   *  parent, `spacing` tiles apart, easing in from its speed). `hp` is each one's health against a Grunt of the
   *  wave. Refused (0) for a parent that is itself an offspring. Returns how many were queued. */
  release(parent: Foe, id: EnemyId, n: number, o: { hp: number; spacing?: number; back?: number }): number;
  /** Hides or shows e (events cloakIn / cloakOut); `next` = seconds until the next change (for EnemyView.cloakIn). */
  cloak(e: Foe, hidden: boolean, next: number): void;
  /** Sets the warning bit for the next `seconds` (a cloak or a phase change coming). */
  warn(e: Foe, seconds: number): void;
  /** A boss only (ignored on any other enemy): its damage-taken multiplier, from its module (the Overlord: 0.5 while
   *  3 or more of its guard live). Kept between 0.5 (the protection cap: nothing is immune) and 2; below 1 it counts
   *  as protection (the strongest counts), above 1 as extra damage taken (under the one cap). */
  takes(e: Foe, mult: number): void;
  /** Enemies tied to a boss (its guard) that are alive. */
  guards(boss: Foe): number;
  /** A visual of this ability: an 'effect' event with name '<ability id>', x1,y1 = (x1, y1). */
  show(e: Foe, x1?: number, y1?: number, r?: number): void;
  /** Health of a Grunt of e's wave (offspring and phases size themselves by it). */
  grunt(e: Foe): number;
  /** The wave's start time (rhythms shared by a whole group: a Phantom group hides together). */
  waveStart(e: Foe): number;
  /** Seeded randomness. */
  random(): number;
}

/** One ability module. `S` is a Float64Array of 4 numbers per enemy and ability (timers, counters), zeroed at spawn. */
export interface EnemyAbilityImpl<P extends AbilitySpec = AbilitySpec> {
  id: string;
  /** Seconds between pulses (per enemy; the first after `first` seconds, default `every`); absent = no pulse. */
  every?(p: P): number;
  first?(p: P): number;
  /** Runs while stunned or frozen (regeneration, auras, cloak rhythm); default false (healing, laying pause). */
  passive?: boolean;
  /** At spawn (also for offspring). */
  spawn?(x: EnemyCtx, e: Foe, p: P, s: Float64Array): void;
  /** Every tick (keep it cheap: a timer, no queries). */
  tick?(x: EnemyCtx, e: Foe, p: P, s: Float64Array): void;
  /** At its cadence. */
  pulse?(x: EnemyCtx, e: Foe, p: P, s: Float64Array): void;
  /** After a hit landed on it (`dealt` = shield and health taken). */
  hurt?(x: EnemyCtx, e: Foe, p: P, s: Float64Array, dealt: number): void;
  /** It died (killer tower id or -1). Release offspring here. */
  death?(x: EnemyCtx, e: Foe, p: P, s: Float64Array, killer: number): void;
  /** How many offspring it can still release (EnemyView.offspringLeft); absent = none. */
  left?(e: Foe, p: P, s: Float64Array): number;
  /** Protection it gives (EnemyView.protectGives, protectRadius); absent = none. */
  gives?(p: P): { share: number; radius: number };
  /** Seconds until its cloak changes (EnemyView.cloakIn); absent = it never hides. */
  cloakIn?(x: EnemyCtx, e: Foe, p: P, s: Float64Array): number;
}

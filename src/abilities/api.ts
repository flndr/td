// The ability framework: simulation-internal entity shapes, the context the simulation hands to ability code,
// and the hook signatures. Every family module (src/abilities/<family>.ts) is written against this file only;
// it never imports game.ts. The simulation core (game.ts) implements AbilityCtx and calls the hooks at the call
// sites listed in concept/docs/BUILD_PLAN.md ("Hook call sites").
//
// COST RULES (all hooks):
//  - Hooks run only for towers that own a tier using them: the simulation keeps, per tower, a TowerHooks table of
//    plain arrays built by buildHooks() (registry.ts) when the tower's tiers change. An empty hook list is null and
//    costs one null check at the call site.
//  - No allocation per call: no closures, arrays, objects or strings inside hooks that run per step, shot or hit.
//    Keep scratch buffers at module level (allocated once) and per-game state in ctx.famState() (allocated once).
//  - Never use ctx.query()/inRange()/targets() with the core's buffers: always pass your own module-level `out`
//    array. Hooks can run while the core is iterating its own buffer.
//  - Damage and enemy movement from hooks always go through ctx.hurt() and the status functions in statuses.ts.
//  - Use ctx.rnd() (seeded), never Math.random(). No DOM, no timers.
import type {
  AgeIx, Enemy, FxSink, Machine, Mods, Path, PathIx, RunStats, SfxSink, Shell, TargetMode, Tower, TowerId, TowerStats, WaveDef, Zone,
} from '../types';
import type { TierId } from '../data/abilities';
import type { ItemId, MasteryId, NodeId, SynergyNodeId } from '../mastery/contract';

// ---------------------------------------------------------------------------------------------------------
// Simulation-internal entities (game.ts uses these as its TowerX / EnemyX / ShellX / ZoneX).
// Fields here are owned by the simulation core; ability modules may read all of them and write only the
// fields marked "ability-writable".
// ---------------------------------------------------------------------------------------------------------

export interface SimWaveRun {
  def: WaveDef; i: number; t: number; left: number; cleared: boolean;
  /** Core-owned: what the run had when this wave was sent (GameApi.snapshot(true) takes back what came since). */
  led?: { stats: RunStats; xpTotal: number; livesLost: number; goldDebt: number; xpDebt: number };
}

/**
 * The machine as the simulation holds it (mastery rework; concept/docs/MASTERY_BUILD_PLAN.md 2.0, 2.1): the
 * container on one tile. Game.grid holds machines and Game.machines lists them; its modules are SimTowers, so
 * Game.towers stays the flat list of modules and every family's code runs unchanged per module.
 * A legacy machine (old API) has one module with tracks; a buildMachine machine has a level, nodes and one
 * module per installed mastery (types.ts Machine). Core-owned: ability code may read it (t.host) and must not
 * write it.
 */
export interface SimMachine extends Machine {
  nodes: NodeId[];             // owned mastery nodes in buy order
  modules: SimTower[];         // install order; modules[i].host === this
  main: SimTower | null;
  /** Game time each node of `nodes` was bought (same index): the undo window of refundNode. Not saved. */
  nodeAt: number[];
  // ---- items (vision pillar 9): fitted items work for this machine only ----
  items: (ItemId | null)[];    // its slots in order (length itemSlots), null = free
  /** Game time the item in each slot was fitted (same index): the undo window of takeOffItem. Not saved. */
  itemAt: number[];
  /** The machine's own modifier set: the board's (permanent upgrades, the old game's perks) with its fitted
   *  items applied on top (config.ts ITEM_EFFECTS). Null while it carries no item and for a legacy machine:
   *  the board's set then applies. Rebuilt by every recompute. Ability code reads modifiers through ctx.mods,
   *  which is this set while the module's own fire function runs. */
  mods: Mods | null;
}

/**
 * A synergy node's effect (stage 3 fills src/abilities/synergies.ts with them; registerSynergies in
 * registry.ts): hooks merged into the hook table of the module of mastery `on` on every machine that owns the
 * node, after that module's own tiers. A synergy that changes both modules has one impl per module. Inside a
 * hook the partner module is t.host.modules (both lanes are installed whenever the node is owned).
 */
export interface SynergyImpl {
  id: SynergyNodeId;
  on: MasteryId;
  hooks: TierHooks;
  /** true if it needs the family's onDeath listener of `on` to run (as TierImpl.listensDeaths). */
  listensDeaths?: boolean;
  /** SYN_* bits this effect switches on for the module (TowerHooks.flags): what the core or the module's family
   *  code must do differently while the node is owned. */
  flags?: number;
}
/** SynergyImpl.flags / TowerHooks.flags. Append only. */
export const SYN_FIRE = 1;           // the module uses its family's own fire function even without a tier
export const SYN_CHARGES = 2;        // it sets Charged: tier-less Arcs then look for Charged enemies (the core's anyCharge)
export const SYN_ARC_FREE_JUMP = 4;  // storm.ts strike(): jumps onto Slowed or Frozen enemies are free (Superconductor)
export const SYN_GUN_FEED = 8;       // shooter.ts: bounces and fragments are told to the gun's synergy (Charge Feed)
export const SYN_ARC_GOLD = 32;      // storm.ts strike(): its jumps reach a Gilded enemy as far as a Charged one (Electroplate)
export const SYN_PAYOUT_WATCH = 16;  // its payout hook only watches (returns the amount as it got it): TowerHooks.watchers
// (the bits of src/abilities/synergies.weapons.ts start high, so that two authors appending at once cannot meet)
export const SYN_ARC_FAR = 1 << 12;    // storm.ts fire(): a strike may start on an enemy its machine's Lance has just hit (Far Strike)
export const SYN_LANCE_BEND = 1 << 13; // marksman.ts fire: the centre line of a shot hands its last hit on to be bent (Crooked Lance)
export const SYN_SUPPORT = 0xff << 20; // bits 20..27 belong to src/abilities/synergies.support.ts: which of its nodes a module carries

/** The module of mastery `type` on t's machine (t itself if it is that mastery), or null. No allocation. */
export function sibling(t: SimTower, type: MasteryId): SimTower | null {
  const m = t.host;
  if (!m) return null;
  const mods = m.modules;
  for (let i = 0; i < mods.length; i++) if (mods[i].type === type) return mods[i];
  return null;
}

export interface SimTower extends Tower {
  /** The machine this tower is a module of (set by the core on build and restore; fixtures may leave it out). */
  host?: SimMachine;
  /** Power rank for comparing two towers (Mentor / Jump Start): a module's core grade, a legacy tower's age. */
  tiles: Int32Array;           // lane tiles within range (computeTiles)
  aim: SimEnemy | null;        // last main target, for turning the head
  bd: number; br: number;      // Rally boost received (damage / rate fractions), strongest wins
  // ---- received effects, reset to neutral at the start of every recompute() and written by `aura` and
  //      `boost` hooks (strongest of each kind wins; the core multiplies them in when it finishes stats) ----
  boostSrc: number;            // id of the Rally whose boost won (BoostInfo), 0 = none
  coolRate: number;            // Cool Heads fire-rate multiplier, 1 = none (snare.brittle.3)
  payRate: number;             // Paymaster fire-rate multiplier, 1 = none (treasury.mercenaries.4)
  rangeAdd: number;            // Lookout flat range, tiles, 0 = none (rally.signal.2)
  ascend: number;              // extra damage multiplier from Ascend, 1 = none (rally.banner.5)
  patron: number;              // age-step price multiplier from Patron, 1 = none (treasury.patron.1)
  chillSrc: SimTower | null;   // Snare whose Shared Chill this tower carries, null = none (snare.brittle.5)
  borrow: number;              // Combined Arms: bit (1 << family index in FAMILY_IDS) per borrowed trick (rally.signal.4)
  // ---- dynamic multipliers (ability-writable by `step` hooks, at most 4 Hz; 1 = none). The core multiplies
  //      dynRate into the cooldown and dynDmg into every hit this tower deals (Crescendo, Hold the Line). ----
  dynDmg: number; dynRate: number;
  /** Dynamic multipliers RECEIVED from other towers (Rally tiers), written by those towers' step hooks at most
   *  4 Hz; 1 = none. Kept apart from dynDmg/dynRate (the tower's own, e.g. Wind-Up) so writers never overwrite
   *  each other: the core uses dynDmg x dynDmgIn and dynRate x dynRateIn. Several Rallies: strongest wins
   *  (only raise it, and let your own tier reset it to 1 when it stops). Optional: undefined = 1. */
  dynDmgIn?: number; dynRateIn?: number;
  // ---- per-tower ability scratch (ability-writable). Each family module names its own slot indices
  //      (constants at the top of its file); slots are 0 at build and survive advances (counters do). ----
  ab: Float64Array;            // AB_SLOTS numbers
  hk: TowerHooks;              // hook table for this tower (buildHooks); EMPTY_HOOKS when it owns no tiers
  // ---- core-owned bookkeeping (read-only for ability code; optional so test fixtures need not set them) ----
  trAt?: Float64Array;         // last tracer time per target slot (tracer coalescing, ctx.tracer)
  sndAt?: number;              // game time of the last sound of this tower (one per 60 ms, ctx.towerSound)
  /** Most the received dynamic multiplier (dynDmgIn) may still multiply this tower's damage by, so that the
   *  received static boost x Ascend x dynDmgIn never passes BOOST_CAP (finishStats sets it; undefined = no limit). */
  inCap?: number;
  /** Spotting Net (a synergy node's aura writes it, its `sold` clears it): lane tiles outside the tower's own
   *  range whose enemies its targeting may also pick (the core's pickTargets). Null or missing = none. */
  spot?: Int32Array | null;
}
/** No stack of received boosts (Rally boost incl. Champion and Mentor, Ascend, Crescendo / Hold the Line) may
 *  multiply a tower's damage by more than this (lead's ruling). The core applies it. */
export const BOOST_CAP = 10;
/** The same cap for a Rally's champion (TM_CHAMPION; third pass, lead's ruling that no pick may be worth nothing):
 *  Mentor, Hold the Line and Ascend still add on a champion that Champion alone already brings near x10. */
export const BOOST_CAP_CHAMPION = 25;
/** A tower's own hit as the core sees it: s.dmg x its own and received dynamic multipliers (received capped). */
export function ownHit(t: SimTower): number {
  const din = t.dynDmgIn ?? 1;
  return t.s.dmg * t.dynDmg * (t.inCap !== undefined && din > t.inCap ? t.inCap : din);
}
export const AB_SLOTS = 24;
/** Percent-of-max-health hits (Heartseeker, Kill Shot, Shatter bursts, Chain Reaction, Culling, ...) never exceed
 *  this many of the source tower's own hit (ownHit) per hit, bosses included (lead's ruling): a tower's worth
 *  never becomes independent of what was invested in it. Use ctx.pctHurt, which applies it. */
export const PCT_HIT_MUL = 3;
/** Enemy hits per shot through ability hooks (ctx.canHit); the core's own blast, pulse, pool tick and beam
 *  hits (F_AREA) and damage over time (F_DOT) are exempt (lead's ruling). */
export const HIT_CAP = 48;
/** Most extra targets per shot (s.multi is clamped to this after the stats hooks). */
export const MAX_MULTI = 8;

export interface SimEnemy extends Enemy {
  run: SimWaveRun;
  shieldAt: number;            // game time of the last hit (shield regen starts 3 s later)
  healT: number; healN: number; // Mender heal timer / counter
  healedAt?: number;           // game time of the last heal received (one Mender heal per 0.5 s, third pass)
  poisonSrc: SimTower | null;  // tower credited with poison damage
  burnSrc: SimTower | null;    // tower credited with burn damage
  lastSrc: SimTower | null;    // last tower that hit it
  mark: number;                // per-shot "already hit" marker: ability-writable (family fire functions set e.mark = ctx.shotMark)
  ti: number;                  // bucket tile index or -1
  // ---- private marks of synergy nodes (src/abilities/synergies.ts writes them; fixtures may leave them out) ----
  rangedUntil?: number;        // Ranging Shot: ranged by a Lance until this game time
  doseA?: number; doseB?: number; // Shock Dose: game times of its last two doses (older, newer)
  leached?: number;            // Leaching: share of its kill gold it has dripped so far
  weighed?: number;            // Weigh Station: 1 once it has paid its toll
}

export interface SimShell extends Shell {
  src: SimTower; dmg: number; dur2: number;
  // ---- ability-writable ----
  gen: number;                 // 0 = shell, 1 = bomblet, 2 = mini-bomblet; bomblets never spawn Echo
  aim: SimEnemy | null;        // homing target (Direct Hit), null = lands at x1, y1
  tag: number;                 // free for the owning family (e.g. which counter shot this is)
  sub: number;                 // sub-blasts left for the root shell family (cap 12 per shell)
  falloff: number;             // crowd-falloff start of this shell's blast; lob() sets src.s.falloff (The Big One 32, Skyfall 16)
}

export interface SimZone extends Zone {
  src: SimTower; dps: number; base: number; tick: number;
  // ---- ability-writable ----
  d: number;                   // lane distance of the centre (creeping pools, roads), -1 if not on the lane
  r0: number;                  // starting radius (Corpse Bloom cap 2.5x)
  follow: SimEnemy | null;     // carrier the cloud follows (kind 'cloud')
  inside: number;              // enemies inside at the last tick (Bog never dries while > 0)
  /** A pool outside the board's pool cap (Spill, a synergy node): the core's landPool neither counts it, tops it
   *  up nor recycles it; everything else about it is a pool's. Unset on every pool the core lands itself. */
  extra?: boolean;
}

// ---------------------------------------------------------------------------------------------------------
// Hurt flags for ctx.hurt()
// ---------------------------------------------------------------------------------------------------------
export const F_CRIT = 1;       // may crit
export const F_PIERCE = 2;     // ignores armour (poison, burn, Deep Pierce, Needle Point)
export const F_QUIET = 4;      // no damage number / spark
export const F_NOHOOK = 8;     // do not run the source's preHit/hit hooks (secondary damage: arcs, fragments, bursts)
export const F_FORCECRIT = 16; // always crits (Golden Shot, Needle Point first enemy, Kill Shot)
export const F_HALFARMOR = 32; // armour counts half (Arc Welder)
export const F_FREE = 64;      // a free shot (Volley Call, Grand Volley): counts for counters, no Echo roll
/** Damage over time (poison and burn ticks, set by the core). Does not count against the 48-hit cap. Poison
 *  ticks run the poison source's preHit/hit hooks (check ctx.hitFlags & F_DOT in a hit hook to skip them);
 *  burn ticks never run hooks. */
export const F_DOT = 128;
/** The core's own area hits: a bombard blast, a snare pulse, a pool tick, a marksman beam. They do NOT count
 *  against the 48-hit cap (crowd falloff limits them); a landing / pulse / tick begins a new shot, so the hits
 *  that ability hooks add on top (bomblets, bursts, arcs, ...) have the full 48 to themselves. Set by the core. */
export const F_AREA = 256;
/** Lane-distance jump between two hits of a beam that starts a new lane crossing (crowd falloff per crossing). */
export const BEAM_CROSSING = 1.5;

/** Scratch passed to preHit hooks; one shared instance, valid only during the call. */
export interface HitMod {
  dmg: number;                 // damage before crit, exposed and armour; hooks multiply it
  critAdd: number;             // added crit chance for this hit (Pinning Fire +0.4)
  flags: number;               // F_* flags; hooks may add F_PIERCE, F_FORCECRIT, F_HALFARMOR
}

/** Scratch passed to Rally `boost` hooks: what `rally` gives `recv`. One shared instance per call. */
export interface BoostOut {
  dmg: number; rate: number;   // boost fractions; start at the rally's buffDmg/buffRate if in range, else 0
  rangeAdd: number;            // Lookout, tiles
}

// ---------------------------------------------------------------------------------------------------------
// The context: everything ability code may use. One instance per Game, created once.
// ---------------------------------------------------------------------------------------------------------
export interface AbilityCtx {
  readonly time: number;
  readonly wave: number;
  readonly worldAge: AgeIx;
  readonly waveActive: boolean;  // enemies of a sent wave are on the board or still spawning ("every N s" timers run only then)
  readonly full: boolean;        // live cap (HARD_CAP 450) reached: Slowed, Frozen, Shoved, Delirium do nothing (statuses.ts checks it)
  /** The modifier set: the board's (permanent upgrades, the old game's perks). While a module's own fire function
   *  runs it is that module's machine's set (the board's plus the items fitted to the machine). */
  readonly mods: Mods;
  readonly path: Path;
  readonly towers: readonly SimTower[];
  readonly enemies: readonly SimEnemy[]; // may contain dead entries until the end of the step: check e.alive
  readonly fx: FxSink;
  readonly sfx: SfxSink;
  rnd(): number;

  // ---- spatial queries (fill the caller's `out`, return the count; only alive enemies) ----
  query(x: number, y: number, r: number, pad: boolean, out: SimEnemy[]): number; // pad: count enemy radius
  inRange(t: SimTower, out: SimEnemy[]): number;                                 // within t.s.range (and minRange)
  /** Up to k targets by `mode` (default t.mode), best first; honours s.minRange and s.bigFirst. */
  targets(t: SimTower, k: number, out: SimEnemy[], mode?: TargetMode): number;
  /** Enemies on the segment (x0,y0)-(x1,y1) within half-width w (+ enemy radius), sorted by distance along it. */
  line(x0: number, y0: number, x1: number, y1: number, w: number, out: SimEnemy[]): number;
  tileCount(ti: number): number;   // enemies in bucket tile ti this step
  /** Skystrike (FINAL.md shared rules): densest lane tile not locked by another strike, or -1. Locks it 0.5 s
   *  and consumes one of 6 strikes per second; returns -1 when the budget is spent (try again next step). */
  claimStrike(): number;
  /** Lane distance of the lane point nearest (x, y) and its distance from (x, y) into ctx.near. */
  nearestLane(x: number, y: number): number;
  readonly near: { d: number; dist: number };

  // ---- damage ----
  /** Applies one hit (see hurt() in game.ts): crit, Exposed, Shatter, Cracked armour, shield, kill. Runs the
   *  source's preHit/hit hooks unless F_NOHOOK. Returns damage taken. Counts against the per-shot hit cap. */
  hurt(e: SimEnemy, dmg: number, src: SimTower | null, flags: number): number;
  /** A hit of `share` of e's max health, capped at PCT_HIT_MUL x src's own hit (ownHit), then like
   *  hurt(e, dmg, src, flags). The amount passed to hurt is divided by src's dynamic multipliers first, since
   *  hurt multiplies them in again, so the hit lands at min(share x maxHp, cap) before crit, Exposed and armour. */
  pctHurt(e: SimEnemy, share: number, src: SimTower, flags: number): number;
  /** Starts a new shot of t: new shot mark (e.mark === mark means already hit) and resets the 48-hit cap. */
  beginShot(t: SimTower): number;
  readonly shotMark: number;
  canHit(): boolean;               // false once 48 hits were dealt by the current shot
  /** Flags of the hurt() call currently running (valid inside preHit/hit hooks; read h.flags in preHit). */
  readonly hitFlags: number;
  /** Queues e for deferred death processing (family onDeath listeners run from the death queue). */
  defer(e: SimEnemy): void;
  /** Runs the core fire function of the tower's family (what the tower did before abilities). */
  baseFire(t: SimTower): boolean;
  /** Fire t once more right now as a free shot (Volley Call, Grand Volley); false if no target. Max 20 per step board-wide. */
  freeShot(t: SimTower): boolean;
  /** Draws t's shot look (SHOT_LOOK by family and age) from t to (x1, y1) with tracer coalescing: at most one
   *  tracer per target slot (0..8) per 1/30 s. Marksman/rally forms draw a beam look the same way. */
  tracer(t: SimTower, slot: number, x1: number, y1: number): void;
  /** Plays a sound for tower t, at most one per tower per 60 ms (later calls in that window are dropped). */
  towerSound(t: SimTower, name: Parameters<SfxSink>[0], opts?: Parameters<SfxSink>[1]): void; // opts: pitch, vol

  // ---- things on the board ----
  /** Launches a shell from t (pooled). Returns null at the live-shell cap (400). Caller sets gen/aim/tag. */
  lob(t: SimTower, x1: number, y1: number, dmg: number, radius: number, flight: number): SimShell | null;
  /** Adds a zone outside the pool cap (miasma, cloud, scar, dust, road, field, wave, strike); pooled. */
  zone(t: SimTower, kind: Exclude<Zone['kind'], 'pool'>): SimZone;
  removeZone(z: SimZone): void;
  /** Every live zone of the board (pools, clouds, ...; an entry may be past its `until` until the core's next
   *  zone step: check it). Read-only: add with zone(), take away with removeZone(). The game's context always
   *  has it; a fixture may leave it out. */
  readonly zones?: readonly SimZone[];
  /** Every shell in flight, the newest at the end (the shells a shot launched are the last ones, with t0 equal
   *  to the time, until the step's shells land). Read-only list; ability-writable shell fields may be set. The
   *  game's context always has it; a fixture may leave it out. */
  readonly shells?: readonly SimShell[];

  // ---- economy ----
  addGold(v: number, x: number, y: number): void; // pays and shows "+v" at (x, y)
  addXp(v: number): void;
  queueEpic(source: 'wonder'): void;              // Wonder
  /** Health per gold and xp per gold for converting gold (Mercenaries, Tuition pegging). hpPerGold is the lower
   *  of (a) the current wave's health per kill gold x 0.2, so hired damage never pays itself back through kill
   *  gold, and (b) what the board's combat towers deal per gold invested over HIRE_SECONDS (measured, a moving
   *  average while waves are out), so a converter Treasury does damage like a good combat tower of the board,
   *  never more. xpPerGold is the wave's xp per kill gold x 0.5. */
  readonly hpPerGold: number;
  readonly xpPerGold: number;
  readonly waveGold: number;                      // kill gold of the current wave (Wonder price)
  /** Progress of the newest wave on the board, 0..1 (enemies spawned and resolved / its size); 1 with none out. */
  readonly waveProgress: number;
  /** A Treasury payout through t's payout hooks (Harvest calls it from waveClear/waveCall): runs the hooks on
   *  `amount`, pays what they return with the usual text and sound, returns the gold paid. */
  payout(t: SimTower, amount: number): number;
  /** Toll Booth map, one entry per board tile (row * COLS + col): kill-gold multiplier where an enemy dies
   *  (1 = none). Reset to 1 at every recompute() before the aura hooks; Toll aura hooks raise entries
   *  (strongest wins: only write a larger value). kill() reads it into killGoldMul (cap x4 with Gilded). */
  readonly toll: Float32Array;

  // ---- bookkeeping ----
  markDirty(): void;               // recompute stats at the end of this step (rare: champion changed, ...)
  /** Per-game state of a family module, created on first use by init() and dropped with the Game. */
  famState<T>(family: TowerId, init: () => T): T;
  towerById(id: number): SimTower | null;
}

// ---------------------------------------------------------------------------------------------------------
// Hooks. A tier implements any subset (TierHooks). A family module may also implement FamilyHooks once.
// "When" = the call site in game.ts; "may" = what the hook may read/mutate.
// ---------------------------------------------------------------------------------------------------------

/** recompute(): after base stats (levels, age step, perks, meta), before boosts and computeTiles.
 *  May: multiply/set fields of `s` (and the optional ability fields). Must not read other towers' stats. */
export type StatsHook = (t: SimTower, s: TowerStats, ctx: AbilityCtx) => void;
/** recompute(): once per tower that has it, after every tower's stats hooks and the core Rally pass.
 *  May: write the received-effect fields (coolRate, payRate, patron, chillSrc, borrow, ascend, link, marks) of
 *  OTHER towers with strongest-wins (only raise toward stronger). Not hot (runs on build/upgrade/pick/sell). */
export type AuraHook = (t: SimTower, ctx: AbilityCtx) => void;
/** recompute(), Rally family only: for every (rally, receiver) pair, receiver !== rally, rally owns the tier.
 *  `out` starts at the rally's buffDmg/buffRate when recv is within range, else 0. May scale `out` (Champion,
 *  Mentor, Call to Arms, Lookout). The core then applies strongest-wins over all rallies. */
export type BoostHook = (rally: SimTower, recv: SimTower, out: BoostOut, inRange: boolean, ctx: AbilityCtx) => void;
/** step(): every simulation step, for every tower with the hook, before towers fire. dt = 1/60.
 *  May: update t.ab slots, t.meter/pips/marks, dynDmg/dynRate (<= 4 Hz), fire extra effects via ctx. */
export type StepHook = (t: SimTower, dt: number, ctx: AbilityCtx) => void;
/** hurt(), before crit/exposed/armour, when src owns the hook and flags lack F_NOHOOK. May: change `h`. */
export type PreHitHook = (t: SimTower, e: SimEnemy, h: HitMod, ctx: AbilityCtx) => void;
/** hurt(), after the damage landed (also when it killed: check e.alive). taken = shield + hp removed.
 *  May: apply statuses to e, call ctx.hurt on OTHER enemies with F_NOHOOK (bounces respect ctx.canHit()). */
export type HitHook = (t: SimTower, e: SimEnemy, taken: number, crit: boolean, ctx: AbilityCtx) => void;
/** kill(): immediately when an enemy dies from t's damage (after gold). May: counters, ctx.defer(e) for
 *  effects that hurt or query (Shrapnel), statuses on nothing. Must not call hurt/query here. */
export type KillHook = (t: SimTower, e: SimEnemy, ctx: AbilityCtx) => void;
/** After each shot t fires (core or family fire; Echo repeats and free shots included). Counters, Wind-Up. */
export type ShotHook = (t: SimTower, free: boolean, ctx: AbilityCtx) => void;
/** Snare pulse, after the core applied slow + damage to hits[0..n). centre (x, y) may differ (Long Throw). */
export type PulseHook = (t: SimTower, x: number, y: number, r: number, hits: readonly SimEnemy[], n: number, ctx: AbilityCtx) => void;
/** shellStep(), when a shell of t lands, after the core blast (bombard) or pool landing (plague).
 *  hits[0..n) = enemies in the blast (empty for plague). May: lob bomblets, re-arm the shell (return true to
 *  keep it alive for another flight: Skip Shot), statuses on hits. */
export type LandHook = (t: SimTower, sh: SimShell, hits: readonly SimEnemy[], n: number, ctx: AbilityCtx) => boolean | void;
/** zoneStep(), every tick (0.25 s) of a pool or ability zone owned by t, after the core's poison/damage.
 *  May: statuses on hits, change z (r, until, d). */
export type ZoneTickHook = (t: SimTower, z: SimZone, hits: readonly SimEnemy[], n: number, ctx: AbilityCtx) => void;
/** Treasury payout (timer, Harvest, ...). `amount` = the payout before conversion. Returns the gold the core
 *  pays out (converters keep part of it: Mercenaries, Tuition, Private Army, Wonder, Jackpot). */
export type PayoutHook = (t: SimTower, amount: number, ctx: AbilityCtx) => number;
/** runDone(): a wave was cleared. / callWave(): the next wave was called early. */
export type WaveHook = (t: SimTower, wave: number, ctx: AbilityCtx) => void;
/** Lifecycle: built (after placing), advanced (after the age step, fromAge = previous age), picked (the tier
 *  was just gained: init its state), sold (before removal). */
export type LifeHook = (t: SimTower, ctx: AbilityCtx) => void;
export type AdvanceHook = (t: SimTower, fromAge: AgeIx, ctx: AbilityCtx) => void;
/** Card number variables (UI, not hot): add tier-specific values to `vars` for the card_numbers template
 *  (n_in_range, n_linked, avg_hit, ...). Stats fields are already in vars. */
export type CardVarsHook = (t: SimTower, vars: Record<string, number>, ctx: AbilityCtx | null) => void;
/** kill(), BEFORE the kill gold is counted: for the killer itself (t === killer) and for the Rally whose boost
 *  the killer carries (t = that Rally, killer.boostSrc), when t owns the hook. May: gild(e) so that this kill
 *  pays it, counters. Must not hurt or query. */
export type ClaimHook = (t: SimTower, e: SimEnemy, killer: SimTower, ctx: AbilityCtx) => void;

export interface TierHooks {
  stats?: StatsHook; aura?: AuraHook; boost?: BoostHook; step?: StepHook;
  preHit?: PreHitHook; hit?: HitHook; kill?: KillHook; shot?: ShotHook;
  pulse?: PulseHook; land?: LandHook; zoneTick?: ZoneTickHook; payout?: PayoutHook;
  waveClear?: WaveHook; waveCall?: WaveHook;
  built?: LifeHook; advanced?: AdvanceHook; picked?: LifeHook; sold?: LifeHook;
  cardVars?: CardVarsHook;
  /** recompute(): a second stats pass after EVERY tower's stats hooks and before the Rally pass (also after a
   *  single tower's restat). May read the finished own stats of the sibling modules of t's machine and change
   *  t's `s` (a reach that follows a sibling's). Synergy nodes only. */
  lateStats?: StatsHook;
  claim?: ClaimHook;
}

/** Family-level hooks (one per family module). */
export interface FamilyHooks {
  /** Replaces the core fire function for towers of this family that own at least one tier (towers with no
   *  tiers always use the core). Must fire at most once; return false when nothing was in range. Call
   *  ctx.baseFire(t) to fall back to the core behaviour. Call ctx.beginShot(t) at the start of every shot. */
  fire?: (t: SimTower, ctx: AbilityCtx) => boolean;
  /** Deferred death listener, run from the death queue for every queued death while any tower of this family
   *  owns a tier with `listensDeaths`. killer = tower credited (may be null). May hurt/query (own buffers). */
  onDeath?: (e: SimEnemy, killer: SimTower | null, ctx: AbilityCtx) => void;
  /** Once per step while any tower of this family is on the board (carrier lists, scars, Riptide waves). */
  stepFamily?: (dt: number, ctx: AbilityCtx) => void;
}

export interface TierImpl {
  id: TierId;
  hooks: TierHooks;
  /** true if this tier needs FamilyHooks.onDeath to run (the core then queues every death). */
  listensDeaths?: boolean;
}

export interface FamilyModule extends FamilyHooks {
  family: TowerId;
  /** paths[p][k] = tier k + 1 of path p; lengths = family picks (5, plague 4, storm 3). */
  paths: readonly [readonly TierImpl[], readonly TierImpl[], readonly TierImpl[]];
}

/** Per-tower hook table: for each hook, the owned tiers' functions in path order (A1..An, B1.., C1..), or null. */
export interface TowerHooks {
  stats: StatsHook[] | null; aura: AuraHook[] | null; boost: BoostHook[] | null; step: StepHook[] | null;
  preHit: PreHitHook[] | null; hit: HitHook[] | null; kill: KillHook[] | null; shot: ShotHook[] | null;
  pulse: PulseHook[] | null; land: LandHook[] | null; zoneTick: ZoneTickHook[] | null; payout: PayoutHook[] | null;
  waveClear: WaveHook[] | null; waveCall: WaveHook[] | null;
  built: LifeHook[] | null; advanced: AdvanceHook[] | null; picked: LifeHook[] | null; sold: LifeHook[] | null;
  cardVars: CardVarsHook[] | null;
  lateStats: StatsHook[] | null; claim: ClaimHook[] | null;
  /** SYN_* bits of the machine's synergy nodes that name this module (0 for a tower without any). */
  flags: number;
  /** How many of its payout hooks only watch (SYN_PAYOUT_WATCH): a Treasury whose payout hooks are all of that
   *  kind is still a plain rig, and the core keeps its panel numbers. */
  watchers: number;
  fire: ((t: SimTower, ctx: AbilityCtx) => boolean) | null;
  listensDeaths: boolean;
}

export const HOOK_NAMES = [
  'stats', 'aura', 'boost', 'step', 'preHit', 'hit', 'kill', 'shot', 'pulse', 'land', 'zoneTick', 'payout',
  'waveClear', 'waveCall', 'built', 'advanced', 'picked', 'sold', 'cardVars', 'lateStats', 'claim',
] as const satisfies readonly (keyof TierHooks)[];

export const EMPTY_HOOKS: Readonly<TowerHooks> = Object.freeze({
  stats: null, aura: null, boost: null, step: null, preHit: null, hit: null, kill: null, shot: null,
  pulse: null, land: null, zoneTick: null, payout: null, waveClear: null, waveCall: null,
  built: null, advanced: null, picked: null, sold: null, cardVars: null, fire: null, listensDeaths: false,
  lateStats: null, claim: null, flags: 0, watchers: 0,
});

export type { PathIx };

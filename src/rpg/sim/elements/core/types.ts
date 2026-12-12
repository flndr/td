// The element API: what an element owner writes (ElementImpl, its abilities) and what an ability can do (ElementCtx,
// the primitives of the specification's section 17). Owner: CORE. Element owners write against this file and never
// edit it; read concept/docs/next/ELEMENTS_BUILD.md, "How to build an element", first.
//
// Units as everywhere in the fight: tiles, seconds of fight time, fractions (0.5) for shares. Sheet stats in range
// units are converted with units() from ../../registry. Every limit is ELEMENT_LIMITS in ../../rules.ts.
import type { ElementDef, ElementId, Sheet, StatId } from '../../../contract';
import type { Cause, Foe, Live, Stats, TowerView } from '../../contract';

/* ====================================================================================================== */
/* what an element owner writes                                                                            */
/* ====================================================================================================== */

/** The triggers (specification section 18) an ability can listen to.
 *  Tower triggers: ctx is the tower that acted, `has` asks the tower's unlocked mechanics.
 *  - 'apply'   this tower's attack applied build-up to e (after the hit): (ctx, e, amount)
 *  - 'hit'     a hit of this tower's weapon landed (ON_HIT, ON_CRITICAL_HIT, ON_DAMAGE_DEALT): (ctx, hit)
 *  - 'attack'  this tower attacked (ON_ATTACK): (ctx, attack)
 *  - 'impact'  a shot of this tower ended its flight (a shell landed, a missile hit, a line ran out): (ctx, x, y, e)
 *  Enemy triggers: run ONCE per mechanic, for the strongest contribution on the enemy that has the mechanic (decision
 *  7); ctx is that contribution's tower, `has` asks the mechanics it had unlocked when it applied, `depth` is its
 *  propagation depth.
 *  - 'statusApplied' the element's status came on (ON_STATUS_APPLIED): (ctx, e)
 *  - 'threshold'     the meter reached a contribution's threshold (ON_THRESHOLD_REACHED): (ctx, e)
 *  - 'tick'          every ELEMENT_LIMITS.tick seconds while the status is on (ON_STATUS_TICK): (ctx, e, dt)
 *  - 'expire'        the status ended (ON_STATUS_EXPIRED): (ctx, e)
 *  - 'shieldBroken'  a hit (anyone's) took the enemy's last shield (ON_SHIELD_BROKEN): (ctx, e)
 *  - 'death'         the enemy died carrying the status (ON_ENEMY_DEATH), whoever killed it, after the attack that
 *                    killed it; e is the dead enemy, still readable (meter, position) during the call: (ctx, e)
 *  Zone triggers: ctx is the zone's tower with the mechanics it had when the zone was made.
 *  - 'zoneEnter' (ON_AREA_ENTER), 'zoneTick' (ON_AREA_TICK): (ctx, zone, e); 'zoneExpire' (ON_AREA_EXPIRED): (ctx, zone)
 *  ON_AREA_CREATED is the 'elementZone' event; ON_AREA_EXIT is not tracked (nothing needs it yet). */
export type ElementTrigger =
  | 'apply' | 'hit' | 'attack' | 'impact'
  | 'statusApplied' | 'threshold' | 'tick' | 'expire' | 'shieldBroken' | 'death'
  | 'zoneEnter' | 'zoneTick' | 'zoneExpire';

/** A hit of the tower's weapon, as 'hit' abilities see it (a copy: valid during the call). */
export interface ElementHit {
  readonly enemy: Foe;
  readonly x: number;
  readonly y: number;
  readonly cause: Cause;
  /** Damage before crit and armour, and what the enemy took. */
  readonly amount: number;
  readonly dealt: number;
  readonly crit: boolean;
  readonly killed: boolean;
  /** 0 for the first enemy a shot hits, 1 for the first it pierced ... */
  readonly pierced: number;
  /** The hit's application share (ELEMENT_LIMITS.apply: the main target 1, an enemy pierced 0.6, a jump 0.5 ...) and
   *  the build-up it added to this element's meter on the enemy (0 when the meter was full or nothing applied). */
  readonly share: number;
  readonly applied: number;
}
/** An attack of the tower, as 'attack' abilities see it. */
export interface ElementAttack { readonly x: number; readonly y: number; readonly target: Foe | null }

interface AbilityBase {
  /** The element mechanic (MechanicDef id of the data) this ability belongs to: it runs only for a tower or a
   *  contribution that has it unlocked. */
  mechanic: string;
  /** Enemy and zone triggers: seconds before this ability runs again on the same enemy (per enemy, per ability). */
  cooldown?: number;
}
export type ElementAbility =
  | AbilityBase & { on: 'apply'; run(ctx: ElementCtx, e: Foe, amount: number): void }
  | AbilityBase & { on: 'hit'; run(ctx: ElementCtx, hit: ElementHit): void }
  | AbilityBase & { on: 'attack'; run(ctx: ElementCtx, attack: ElementAttack): void }
  | AbilityBase & { on: 'impact'; run(ctx: ElementCtx, x: number, y: number, e: Foe | null): void }
  | AbilityBase & { on: 'statusApplied' | 'threshold' | 'expire' | 'shieldBroken' | 'death'; run(ctx: ElementCtx, e: Foe): void }
  | AbilityBase & { on: 'tick'; run(ctx: ElementCtx, e: Foe, dt: number): void }
  | AbilityBase & { on: 'zoneEnter' | 'zoneTick'; run(ctx: ElementCtx, zone: ElementZone, e: Foe): void }
  | AbilityBase & { on: 'zoneExpire'; run(ctx: ElementCtx, zone: ElementZone): void };

/** One element's mechanics (src/rpg/sim/elements/<element>.ts exports `ELEMENT: ElementImpl | null`). */
export interface ElementImpl {
  id: ElementId;
  /** A tower's application strength, from its sheet: stored with each contribution, it decides which contribution
   *  is the strongest and what ctx.dot deals. Usually the damage one point of the meter deals per second. */
  potency(s: Stats): number;
  /** The abilities, in the order they run within one trigger. */
  abilities: readonly ElementAbility[];
  /** Mechanics of the data that have no ability of their own because another ability reads them (ctx.has): the
   *  coverage check counts them as implemented. */
  passive?: readonly string[];
}

/** Declares an element (the type check is the point). */
export function defineElement(impl: ElementImpl): ElementImpl { return impl; }

/* ====================================================================================================== */
/* ground zones                                                                                             */
/* ====================================================================================================== */

/** CREATE_GROUND_ZONE: a circle on the ground that lasts. The core deals its `dps`, applies its `apply`, `slow`s and
 *  `pull`s every `every` seconds to the enemies inside (at most ELEMENT_LIMITS.zones.targets, at most
 *  zones.overlap zones of one element on one enemy per tick), and runs the mechanic's zone abilities. */
export interface ElementZoneSpec {
  x: number;
  y: number;
  /** Radius in tiles (at most ELEMENT_LIMITS.zones.maxR). */
  r: number;
  /** Seconds it lasts (at most zones.maxSeconds). */
  seconds: number;
  /** Elemental damage per second to each enemy inside (through armour like every damage over time). */
  dps?: number;
  /** Build-up per second to each enemy inside (at the zone's depth: the depth of what made it + 1). */
  apply?: number;
  /** A slow share while inside (under the slow cap and the boss rule). */
  slow?: number;
  /** Tiles per second it pulls enemies inside back along the lane towards its centre (gravity; decision 8). */
  pull?: number;
  /** Seconds between its ticks (default zones.every; at least zones.minEvery). */
  every?: number;
  /** 0..1 for drawing (default 1). */
  power?: number;
  /** Renew an older zone of the same tower and mechanic nearby instead of making a new one (default true). */
  merge?: boolean;
  /** Its `apply` builds an enemy's meter up to this at most (default no ceiling): a zone that keeps enemies low. */
  applyMax?: number;
  /** Its `dps` against shields: x this (MODIFY_SHIELD_DAMAGE; default 1, clamped as everywhere). */
  shieldMult?: number;
}
/** A live zone (ctx.zone returns it; zone abilities get it). Writable while it lives: move it, grow it, end it. */
export interface ElementZone {
  readonly id: number;
  readonly element: ElementId;
  readonly tower: number;
  readonly mechanic: string;
  x: number;
  y: number;
  r: number;
  until: number;
  dps: number;
  apply: number;
  slow: number;
  pull: number;
  power: number;
  readonly depth: number;
  /** Seconds between its ticks. */
  readonly every: number;
  end(): void;
}

/* ====================================================================================================== */
/* what an ability can do: the primitives (specification section 17)                                       */
/* ====================================================================================================== */

export interface ApplyOpts {
  /** Propagation depth of this build-up (default: the depth of what is handled now, +1 for spreads and bursts
   *  made by an enemy or a zone, 0 for a tower's own attack). Nothing applies deeper than ELEMENT_LIMITS.depth. */
  depth?: number;
}
export interface ElementDamageOpts {
  /** Against shields: x this (MODIFY_SHIELD_DAMAGE), clamped to ELEMENT_LIMITS.shieldMult. Default 1. */
  shieldMult?: number;
  /** Share of armour not counted, 0..1. Default 1: elemental damage is already sized by what its applying hits
   *  landed through armour (rule B), so it is not cut again. */
  armorIgnore?: number;
  /** Name for the meter and events (default the ability's mechanic). */
  name?: string;
}
export interface ExplodeOpts extends ElementDamageOpts {
  /** Build-up given to each enemy hit (at the next depth). */
  apply?: number;
  /** Enemies at most (and never more than ELEMENT_LIMITS.explosionTargets). */
  targets?: number;
  /** Spared (the enemy it comes from). */
  exclude?: Foe | null;
}
export interface SpreadOpts {
  /** Enemies at most, the nearest first (never more than ELEMENT_LIMITS.spreadTargets), chosen among those the options
   *  below allow (the nearest ALLOWED enemies, not the nearest enemies filtered afterwards). */
  targets?: number;
  exclude?: Foe | null;
  /** Only enemies without this element's status (Radiation's transfer). */
  clean?: boolean;
  /** Only enemies whose meter of this element is below this (Fire: not burning yet). */
  below?: number;
  /** Any other condition (called for every candidate: keep it cheap; no queries inside). */
  filter?: (e: Foe) => boolean;
  /** Show an 'elementSpread' event per enemy reached (default true). */
  show?: boolean;
  /** A burst of the tower's own (Frost's nova: a fixed chill), not a share of the source's meter: the spreadShare
   *  cap below does not apply. Default false. */
  burst?: boolean;
}
// The spreadShare rule (review finding 6): a spread passes on a share of the SOURCE's meter (the source is
// `exclude`: the enemy it spreads from). However many it reaches, the receivers together get at most
// ELEMENT_LIMITS.spreadShare of that meter: "X% to each of N" is X% each while N x X% stays within spreadShare, and
// spreadShare / N each beyond it. So one generation never creates more than it took, and every generation passes on
// at most spreadShare of the one before (attenuation).
/** For shred, expose, healCut, regenCut: `set` gives the acting tower's value exactly, so it may go DOWN while renewed
 *  ("in proportion to the meter"); without it the largest value of the tower holds until it runs out. Other towers'
 *  values are untouched (shred and expose are per tower and summed under the game's caps; a cut is the strongest one
 *  of any tower, and only its own tower may set it lower). */
export interface SetOpts { set?: boolean }
export interface ChainOpts extends ElementDamageOpts {
  jumps: number;
  /** Tiles one jump reaches. */
  range: number;
  /** Damage of each jump (and x `falloff` per further jump). */
  amount: number;
  falloff?: number;
  /** Build-up given to each enemy reached. */
  apply?: number;
}

/** What an ability is handed. One object reused for every call: never keep it. */
export interface ElementCtx {
  readonly time: number;
  readonly element: ElementId;
  /** The tower the ability acts for (whose damage and kills these are). */
  readonly tower: TowerView;
  /** The tower's sheet stats now (the element's stats included); stat(id) is the same with 0 for an unknown id. */
  readonly s: Stats;
  stat(id: StatId): number;
  /** Whether the mechanic is unlocked: for enemy triggers, in the contribution that is acting (what its tower had
   *  when it applied); for tower triggers, on the tower now; for zones, when the zone was made. */
  has(mechanic: string): boolean;
  /** Propagation depth of what is handled (0 = the tower's own attack). */
  readonly depth: number;
  /** The acting contribution's potency (ElementImpl.potency of its tower when it applied). */
  readonly potency: number;
  /** The share of the applying hits' damage that landed (after armour and the shield multiplier, 0..1). Every
   *  elemental damage the ctx deals is multiplied by it by the core (rule B): do not apply it yourself. */
  readonly landed: number;
  /** For 'death': the tower that killed the enemy (-1 none). */
  readonly killer: number;
  random(): number;

  // ---- reading an enemy's state of this element ----
  meter(e: Foe): number;
  /** The meter's most on this enemy (the highest `max` of the towers that applied it). */
  cap(e: Foe): number;
  stacks(e: Foe): number;
  /** Whether e carries this element's status (or `el`'s). */
  on(e: Foe, el?: ElementId): boolean;
  /** The fight's status class the limits use: 'normal' | 'large' | 'champion' (the Champion tier) | 'boss'. */
  classOf(e: Foe): 'normal' | 'large' | 'champion' | 'boss';

  // ---- status (immediate; never damage) ----
  /** APPLY_STATUS + ACCUMULATE_BUILDUP: adds build-up (the class resistance applies), refreshes the status, records
   *  this tower's contribution. Returns what was added. */
  apply(e: Foe, amount: number, o?: ApplyOpts): number;
  /** Adds stacks (at most `max`, never more than ELEMENT_LIMITS.stacksMax). Returns the stacks now. */
  addStacks(e: Foe, n: number, max: number): number;
  /** CONSUME_STACKS: takes up to `amount` from the meter (contributions lose their share). Returns what it took. */
  consume(e: Foe, amount: number): number;
  consumeStacks(e: Foe, n: number): number;
  /** A second counter per element and enemy, beside the stacks (Void: exposure apart from Instability). */
  tally(e: Foe): number;
  addTally(e: Foe, n: number, max: number): number;
  consumeTally(e: Foe, n: number): number;
  /** A value the ACTING tower keeps on e for itself (its own contribution's; 0 and nothing stored without one):
   *  Electricity adds up each tower's hit worth between its jolts, so two towers never spend each other's. */
  own(e: Foe): number;
  addOwn(e: Foe, n: number, max?: number): number;
  takeOwn(e: Foe): number;
  /** Seconds the status of this element (or `el`) has left on e (0 when off). */
  left(e: Foe, el?: ElementId): number;
  /** Whether e is frozen now (by any element's freeze). */
  frozen(e: Foe): boolean;
  /** The acting tower's live Focus on e: 1 + its Focus bonus while it is a Beam holding e, else 1. The core's `dot`
   *  already grows by it; an element that sizes other damage on the held enemy from the tower's DPS may use it. */
  focus(e: Foe): number;
  /** The largest value of `stat` among the towers whose live contributions are on e (this element): "the strongest
   *  applies, never the sum" for a shared meter's effect (Frost's and Gravity's slow). */
  best(e: Foe, stat: StatId): number;
  /** Per enemy cooldown for this element: true if `slot` (0..7) is ready on e, and starts it for `seconds`. */
  readyOn(e: Foe, slot: number, seconds: number): boolean;
  /** Per TOWER cooldown (8 slots per tower): true if ready, and starts it (a field made at most every n seconds). */
  ready(slot: number, seconds: number): boolean;

  // ---- damage (only inside abilities: the core runs them outside any hit) ----
  /** DAMAGE_OVER_TIME: the status's damage for `seconds`: meter x each contribution's share x its potency x
   *  factor, each part credited to its own tower. Through armour; `shieldMult` against shields. Never budgeted. */
  dot(e: Foe, seconds: number, factor?: number, o?: { shieldMult?: number }): void;
  /** Elemental damage to one enemy, credited to ctx.tower. */
  damage(e: Foe, amount: number, o?: ElementDamageOpts): void;
  /** AREA_DAMAGE: damage (and build-up) to the enemies within r tiles of (x, y), nearest first, bounded. Returns
   *  the number hit. */
  explode(x: number, y: number, r: number, amount: number, o?: ExplodeOpts): number;
  /** SPREAD_STATUS: gives `amount` build-up of this element to the nearest enemies within r tiles of (x, y), one
   *  depth deeper, with the acting contribution's mechanics (a Pandemic tower's spread spreads again; an ordinary
   *  tower's does not). Returns the number reached. */
  spread(x: number, y: number, r: number, amount: number, o?: SpreadOpts): number;
  /** CHAIN_EFFECT: jumps from `from` to the nearest enemy not yet reached, bounded. Each enemy reached takes its
   *  build-up BEFORE its damage (one the jolt kills carries it into its death effects). Returns the jumps made;
   *  `reached` lists the enemies (valid until the next chain). */
  chain(from: Foe, o: ChainOpts): number;
  readonly reached: readonly Foe[];
  /** CAPPED_HEALTH_DAMAGE: `share` of e's maximum health (class resistance, share and absolute caps applied). In a
   *  status tick (and `damage` too) it spends none of the per-tower effect budget: once per enemy and tick is bounded. */
  healthDamage(e: Foe, share: number, o?: ElementDamageOpts): void;

  // ---- the ground ----
  /** CREATE_GROUND_ZONE (bounded per tower and in all; see ElementZoneSpec). null when refused. */
  zone(spec: ElementZoneSpec): ElementZone | null;
  /** Zones of this element alive at (x, y), or all of this element (cheap: zones are few). */
  zonesAt(x: number, y: number): readonly ElementZone[];
  /** Enemies inside a zone now (a query: a few times a second, not per hit). */
  inside(zone: ElementZone): readonly Foe[];

  // ---- movement (decision 8) ----
  /** ATTRACT_ENEMIES: every enemy within r tiles of the anchor that is further along the lane than it is moved back
   *  towards it by up to `tiles` (less for heavy enemies, never past it, within the per-tick and life budgets);
   *  enemies within r not yet at the anchor are slowed instead. The anchor is an enemy (its place on the lane) or a
   *  point (the nearest place on the lane). Returns the number moved. */
  pull(anchor: Foe | { x: number; y: number }, r: number, tiles: number): number;
  /** DISPLACE_ENEMY: moves e back along the lane by up to `tiles` (budgets and class resistance apply). Returns the
   *  tiles moved. Never forward. */
  displace(e: Foe, tiles: number): number;
  /** MODIFY_MOVEMENT: a slow (the strongest slow wins; under the slow cap and the boss rule). */
  slow(e: Foe, share: number, seconds: number): void;
  /** FREEZE_ENEMY: a stun under the boss rule, then an immunity to freezing. Returns the seconds it really holds
   *  (after the boss rule; 0 when refused). */
  freeze(e: Foe, seconds: number): number;

  // ---- defences ----
  /** MODIFY_ARMOR: armour x (1 - share) for `seconds` (this tower's value; summed with every shred under CAPS.shred). */
  shred(e: Foe, share: number, seconds: number, o?: SetOpts): void;
  /** MODIFY_VULNERABILITY: +share damage taken from every tower (summed with marks and exposed under CAPS.damageTaken). */
  expose(e: Foe, share: number, seconds: number, o?: SetOpts): void;
  /** MODIFY_HEALING / MODIFY_REGENERATION: heals (healers) and regeneration (shield recharge) on e x (1 - share)
   *  for `seconds` (the strongest cut wins, at most ELEMENT_LIMITS.healCut / regenCut). */
  healCut(e: Foe, share: number, seconds: number, o?: SetOpts): void;
  regenCut(e: Foe, share: number, seconds: number, o?: SetOpts): void;
  // MODIFY_SHIELD_DAMAGE: the `shieldMult` option of damage, explode, chain and healthDamage.

  // ---- queries and pictures ----
  near(x: number, y: number, r: number, exclude?: Foe | null): readonly Foe[];
  /** An 'elementTrigger' event at e (a mechanic fired there), for the renderer. */
  show(e: Foe | null, x: number, y: number, r?: number): void;
}

/* ====================================================================================================== */
/* what the core keeps per tower (internal, read by tests)                                                  */
/* ====================================================================================================== */

/** A tower as the element core sees it (the fight's tower object satisfies it). */
export interface CoreTower extends TowerView {
  readonly sheet: Sheet;
  readonly live: Live;
  alive: boolean;
  elem: TowerElement | null;
  /** The fight's telemetry record of this tower (null without a recorder). */
  readonly tm?: import('../../telemetry').TowerRec | null;
}
/** The element of one tower, taken with its sheet. */
export interface TowerElement {
  readonly id: ElementId;
  readonly k: number;
  readonly def: ElementDef;
  readonly impl: ElementImpl | null;
  /** Unlocked mechanics as bits (bit i = def.mechanics[i]). */
  readonly mask: number;
  /** Triggers its unlocked abilities use, as bits (TRIGGER_BITS). */
  readonly triggers: number;
  readonly buildup: number;
  readonly max: number;
  readonly seconds: number;
  /** Its threshold if a 'threshold' ability of it is unlocked, else 0. */
  readonly threshold: number;
  readonly potency: number;
  readonly mechanics: readonly string[];
}

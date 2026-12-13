// The fight's core: the loop, the deliveries, the damage pipeline, the action queue with its loop guards, the
// commands. Owner: the combat architect. Implementers never edit this file; they write mechanics against
// ./contract.ts section 4. No DOM, seeded randomness, fixed time step.
//
// PHASE 1 (this file now): a working skeleton. Every command and every ctx method exists and does the plain
// thing; the deliveries are simple (straight or tracking flight, lobbed shells, instant lines and bolts, beam
// ticks). PHASE 2 deepens them where marked "phase 2:" (flight physics, splitters and healers, pierce in
// flight, saves, per-tick budgets per tower, performance passes).
import { RULES } from '../data/rules';
import { liveRhythm } from '../model/band';
import { newBuild, pickSecondary as modelPick, reset as modelReset, buy as modelBuy, offer as modelOffer, pointsFree, secondaryOptions, sheet as modelSheet,
  pickElement as modelPickElement, clearElement as modelClearElement, resetElement as modelResetElement, elementOptions } from '../model';
import type { AbilitySpec, ArchetypeId, BossCycleStep, BossDef, BossId, BossPhase, ElementId, EnemyDef, EnemyId, FamilyId, NodeId, Sheet, TierId, TowerBuild, WeaponId } from '../contract';
import { ELEMENT_IDS, WEAPON_IDS, elementPointsAt } from '../contract';
import { ARMOUR_CAP, ENEMIES, TIERS } from '../data/enemies';
import type { RestoreReport } from './contract';
import { AB_STATE, EnemyRuntime, MAX_ABILITIES, REP_SLOTS, type ChildSpec, type EnemyHost, type REnemy } from './enemies/core/runtime';
import { compose, modMask } from './enemies/core/compose';
import { ALL_ABILITIES } from './enemies/core/all';
import { scoreFor } from './enemies/core/targeting';
import { campaignWave, type WaveSpec } from './waves/index';
import { ELEMENTS, PAIRS, WEAPONS } from '../data';
import {
  CAUSES, TICK,
  ST_CHARGED, ST_EXPOSED, ST_LINKED, ST_LOCKED, ST_MARKED, ST_PUSHED, ST_RESISTING, ST_SHIELDED, ST_SHREDDED, ST_SLOWED, ST_STUNNED, ST_BURNING,
  ST_ELEMENT, ST_FROZEN, ST_PULLED, type ElementZoneView,
  ST_HIDDEN, ST_WARN, ST_PROTECTED, ST_REPAIRING, ST_STAGGERED, ST_DISRUPTED, KIND_TO_ENEMY, DEFAULT_TARGETING, TARGET_MODES,
  type BossBarView, type SpawnOpts, type EnemyAbilityImpl,
  type Cause, type ChainEnd, type ChainSpec, type Ctx, type DamageOpts, type Delivery, type EnemyKind, type EnemyRank, type EnemyView,
  type ExplodeOpts, type FieldKind, type FieldView, type FightApi, type FightEvent, type FightEventType, type FightOptions, type FightStats, type FightTest,
  type Foe, type Hit, type Jump, type Landing, type LaneView, type Link, type LinkKind, type LinkSpec, type LinkView, type LaunchSpec,
  type Live, type MechanicImpl, type Meter, type PlaceQuote, type ProjectileKind, type ProjectileView, type RepeatOpts, type Result,
  type RetargetReason, type Shot, type ShotFlag, type Tag, type TargetMode, type TowerActivity, type TowerView, type TrainQuote,
  type TakeBackQuote, type TrainAllQuote, type TrainAllStep, type TrainAllWay,
  type WavePreview, type Zone, type ZoneSpec, type FightSave, type Explosion, type BuildSource, type CallBonus, type EventReader,
  type DamageMeter, type MeterEntry, type MeterSave, type MeterSplit,
  EVENT_RING, METER_NAMES, METER_SLOTS, METER_STEP, METER_WINDOW,
} from './contract';
import { BOARD_COLS, BOARD_ROWS, Rng, buildLane, unbuildable, type Lane } from './board';
import { buildRegistry, tagDefByKey, units } from './registry';
import { ALL_MECHANICS } from './mechanics';
import {
  AREA_WEAPONS, ARMOR_FLOOR, ASSIST, BEAM_PACKET, CAMPAIGN, GRUNT_SPEED, OFFSPRING, REJUDGE, SHIELD_MULT, WINDUP_PAUSE, gruntHp, PROTECT_CAP, TOUGH, GATE_REGEN, LEAK, CALL_BONUS, CAPS, GATE, HARD_CAP, KILL_XP, LIMITS, MAX_LIVE_CALL, MAX_SPAWNING, SHARED, catchUp,
  MAX_TOWERS, MOVE, PRICE, PROC, PROJECTILES, RESPEC_COST, ROAD, SELL, SHIELD, SPREAD, START_GOLD, STATUS_RULE, TAKE_BACK, WAVE_GAP, refHit, speedScale, trainRate,
  xpBetween,
} from './rules';
import { ElementCore, type ElementHost, type ElementImpl, type ElemState, type TowerElement } from './elements/core';
import { ALL_ELEMENTS } from './elements';
import { GROUP_RADIUS, GROUP_TICKS, MUTE_ELEMENT, SAMPLE_TICKS, SK, StateHasher, XS, bossThreat, offspringPart, testThreat, type TelemetryRecorder, type TowerRec } from './telemetry';
import { ARCHETYPES as WAVE_ARCHETYPES } from '../data/waves';

const NT = BOARD_COLS * BOARD_ROWS;
/** The largest enemy body radius (the queries pad by it). */
const MAX_RADIUS = Math.max(...Object.values(ENEMIES).map((k) => k.radius)) * 1.35;
/** A push of m tiles along the lane moves an enemy at most m plus its lane offset times the turn it rounds (at
 *  most 0.4 x pi): the queries' margin for pushed enemies (generous). */
const PUSH_SLACK = 1.5;
const bit = (c: Cause) => 1 << CAUSES.indexOf(c);
const ATTACK_BIT = bit('attack');
const DEFAULT_LISTENS = bit('attack') | bit('repeat');
const DOT_LIKE = bit('dot') | bit('zone') | bit('link');
/** Places of a boss's guard in its formation: tiles ahead (+) or behind (-) of the boss, in spawn order. */
const GUARD_SLOTS = [0.7, -0.5, 0.35, -0.9, 1, -0.2, 0.5, -0.7];
const SHELL_FLIGHT = 0.6;
const SHELL_HEIGHT = 1.2;
const PJ_RADIUS = 0.06;
const HIT_EVENTS_PER_TICK = 64;
const EVENT_MASK = EVENT_RING - 1;   // EVENT_RING is a power of two
const MAX_TAGS = LIMITS.tagsPerEnemy;
const ASSIST_SLOTS = 6;
const MAX_BURNS = 16;
const DOT_TICKS = 15;         // damage over time ticks every 15 ticks (0.25 s)
/** The nine modes (Crowd = 'thickest' for area weapons only); the eight for the others. */
const ALL_MODES: readonly TargetMode[] = TARGET_MODES;
const PLAIN_MODES: readonly TargetMode[] = TARGET_MODES.filter((m) => m !== 'thickest');
/** A saved or asked mode as the fight takes it ('near' is gone: First), or the weapon's default if not offered. */
function modeFor(weapon: WeaponId, mode: string | undefined): TargetMode {
  const m = (mode === 'near' ? 'first' : mode) as TargetMode;
  const offered = AREA_WEAPONS.includes(weapon) ? ALL_MODES : PLAIN_MODES;
  return offered.includes(m) ? m : (offered.includes(DEFAULT_TARGETING[weapon]) ? DEFAULT_TARGETING[weapon] : 'first');
}

const DELIVERY: Record<WeaponId, Delivery> = {
  gunner: 'projectile', cannon: 'shell', missile: 'homing', railgun: 'line', arc: 'bolt', beam: 'beam',
  plasma: 'projectile',   // straight shots that lead their target (plasma.shot sets the speed)
};
const SHOT_KIND: Record<Delivery, ProjectileKind | 'none'> = {
  projectile: 'bullet', shell: 'shell', homing: 'missile', line: 'none', bolt: 'none', beam: 'none',
};

/** Pairing mechanics a hybrid keystone grants: mechanic id -> the hybridKeystone nodes that grant it. Read once
 *  per mechanic when it switches on for a tower (BuildSource), never per event. */
const KEYSTONE_GRANTS = new Map<string, string[]>();
for (const p of Object.values(PAIRS)) if (p) for (const n of p.nodes) if (n.kind === 'hybridKeystone') {
  for (const g of n.grants ?? []) { const a = KEYSTONE_GRANTS.get(g) ?? []; a.push(n.id); KEYSTONE_GRANTS.set(g, a); }
}
/** Where a mechanic sits in a tower's build: its own weapon's mechanics are 'primary', another weapon's (the lent
 *  mastery) and a pairing's are 'secondary', a pairing's that a hybrid keystone of this tower grants 'keystone'. */
const ELEMENT_HEADS = new Set<string>(ELEMENT_IDS);
export function buildSource(id: string, build: TowerBuild): BuildSource {
  const dot = id.indexOf('.');
  const head = dot > 0 ? id.slice(0, dot) : id;
  if (ELEMENT_HEADS.has(head)) return 'element';
  if (head.includes('+')) {
    const by = KEYSTONE_GRANTS.get(id);
    if (by) for (const n of by) if ((build.ranks[n] ?? 0) > 0) return 'keystone';
    return 'secondary';
  }
  return head === build.weapon ? 'primary' : 'secondary';
}

/* ====================================================================================================== */
/* entities                                                                                                 */
/* ====================================================================================================== */

interface Burn { tower: number; name: string; dps: number; until: number; src: BuildSource }

class En implements EnemyView {
  id = 0; alive = false; kind: EnemyKind = 'mite'; rank: EnemyRank = 'normal'; wave = 0;
  x = 0; y = 0; hx = 0; hy = 1; r = 0.13; d = 0; walk = 0;
  hp = 0; maxHp = 0; shield = 0; maxShield = 0; armor = 0;
  status = 0; charge = 0; lock = 0; flash = 0;
  /** Disrupted (Plasma, Ctx.disrupt): its shield cannot regrow before this fight time (-1: never disrupted); the
   *  seconds left, for the screens. */
  disruptUntil = -1; disrupted = 0;
  // internal
  off = 0; speed = 0; gold = 0; xpWorth = 0; xpPerHp = 0;
  stunUntil = 0; immuneUntil = 0; slow = 0; slowUntil = 0; pushed = 0; pushAt = -99;
  shieldAt = -99; healT = 0; healedAt = -99; ti = -1; lastTower = -1;
  /** Lane distance it was pushed in tick pushTick (the spatial queries' margin for enemies moved since bucketing). */
  pushTick = -1; pushSum = 0;
  /** In the fight's enemies list (from spawn until sweep). */
  listed = false;
  run: WaveRun | null = null;
  readonly tKey = new Int16Array(MAX_TAGS).fill(-1);
  readonly tSrc = new Int32Array(MAX_TAGS);
  readonly tVal = new Float64Array(MAX_TAGS);
  readonly tUntil = new Float64Array(MAX_TAGS);
  readonly burns: Burn[] = [];
  // assists: towers that touched it (status, mark, tag) or hurt it, when, and how much they dealt
  readonly aTw = new Int32Array(ASSIST_SLOTS).fill(-1);
  readonly aAt = new Float64Array(ASSIST_SLOTS);
  readonly aDealt = new Float64Array(ASSIST_SLOTS);
  // ---- the enemy framework (src/rpg/sim/enemies/core; REnemy) ----
  arch: EnemyId = 'grunt'; family: FamilyId = 'standard'; tier: TierId = 'normal'; mods = 0; child = false;
  edef: EnemyDef = ENEMIES.grunt;
  hidden = 0; cloakNext = Infinity; warnUntil = -1;
  protGets = 0; protUntil = -1; protGive = 0; protRadius = 0;
  readonly repT = new Float64Array(REP_SLOTS).fill(-99); readonly repA = new Float64Array(REP_SLOTS); readonly repH = new Uint8Array(REP_SLOTS); repairedAt = -99; repairRate = 0; ownRepair = 0; repTick = 0;
  phase = 0; phaseFloor = 1; staggerUntil = -1; armourHits = 0; armorUnit = 0;
  statusTime = 1; slowPower = 1;
  abN = 0;
  readonly abSpec: (AbilitySpec | null)[] = new Array(MAX_ABILITIES).fill(null);
  readonly abImpl: (EnemyAbilityImpl<any> | null)[] = new Array(MAX_ABILITIES).fill(null);
  readonly abS = new Float64Array(MAX_ABILITIES * AB_STATE);
  readonly abNext = new Float64Array(MAX_ABILITIES);
  childXp = 0; vNow = 0; bornAt = 0; easeFrom = -1; guardOf = -1; guardBoss: En | null = null; guardSlot = 0; shieldDown = false; bossProtect = 0;
  /** The boss module's damage-taken multiplier (EnemyView.takenMult; ctx.takes). */
  get takenMult(): number { return this.bossMul; }
  /** Boss rules: speed share in a stagger, its own shield rule, extra damage taken (phase or cycle step), the module's
   *  damage-taken multiplier, its cycle step and the time of its next change. */
  staggerMul = 0.5; shieldDelay = SHIELD.delay; shieldRegen = SHIELD.regen; takes = 0; bossMul = 1; cycle = -1; cycleNext = Infinity;
  changeIn = Infinity; baseSpeed = 0;
  /** Read by the screens (EnemyView): offspring left, seconds to the cloak's change, repair now, next phase. */
  offspringLeft = -1; cloakIn = Infinity; repair = 0; nextPhaseAt = 0;
  get protectGives(): number { return this.protGive; }
  get protectRadius(): number { return this.protRadius; }
  get protectGets(): number { return this.protGets; }
  /** The enemy whose protection it gets now (-1 none). */
  protectFrom = -1;
  riderXp = 0;
  /** The element layer's state (src/rpg/sim/elements/core/state.ts), made the first time an element touches it. */
  el: ElemState | null = null;
  get elements(): number { return this.el ? this.el.mask : 0; }
  get elementFill(): ArrayLike<number> | null { return this.el ? this.el.fill : null; }
  get elementTop(): number {
    const st = this.el;
    if (!st || !st.mask) return -1;
    let k = -1, f = -1;
    for (let i = 0; i < 8; i++) if (st.mask & (1 << i) && st.fill[i] > f) { f = st.fill[i]; k = i; }
    return k;
  }
  get elementTopFill(): number { const k = this.elementTop; return k < 0 ? 0 : this.el!.fill[k]; }
  get elementStacks(): ArrayLike<number> | null { return this.el ? this.el.stacks : null; }
  get elementUntil(): ArrayLike<number> | null { return this.el ? this.el.until : null; }
  get pullX(): number { return this.el ? this.el.pullX : this.x; }
  get pullY(): number { return this.el ? this.el.pullY : this.y; }
  /** Large for the status rule: its archetype's body (not the tier's drawn size) is 0.2 tiles or more. */
  get big(): boolean { return this.edef.radius >= 0.2; }
  /** Tough (the one meaning of "a big enemy" for the guns): a boss, or at least TOUGH x its wave's Grunt health. */
  tough = false;
  statusClass(): 'normal' | 'large' | 'champion' | 'boss' {
    return this.rank === 'boss' ? 'boss' : this.rank === 'champion' ? 'champion' : this.big ? 'large' : 'normal';
  }
}

class ShotImpl implements Shot {
  tower = 0; delivery: Delivery = 'projectile'; kind: ProjectileKind | 'none' = 'bullet'; look = ''; cause: Cause = 'attack';
  target: Foe | null = null; tx = 0; ty = 0; damage = 0; crit = 0; critMult = 2; forceCrit = false; armorIgnore = 0; shieldMult = 1;
  pierce = 0; pierceLoss = 0; pierceGain = 0; retargets = 0; reach = 0; retargetBonus = 0; carry = 0; carryShare = 1; carryOnHit = false; carryReach = 0; sweep = false; pick: 'near' | 'strong' = 'near';
  speed = 0; homing = false; size = 1; index = 0; flags0 = 0; flags1 = 0; cancel = false;
  // internal: lineage and depth of the shot, where in the build it comes from, the mechanic that made it ('' for
  // the tower's own attack; the damage meter's name for its hits)
  lineage = ATTACK_BIT; depth = 0; root = 0; src: BuildSource = 'primary'; mech = '';
  /** A beam's ticks per quarter-second packet (armour meets the packet), at least 1. */
  packets = 1;
  reset(): this {
    this.kind = 'bullet'; this.look = ''; this.cause = 'attack'; this.target = null; this.tx = 0; this.ty = 0; this.damage = 0;
    this.crit = 0; this.critMult = 2; this.forceCrit = false; this.armorIgnore = 0; this.shieldMult = 1; this.pierce = 0;
    this.pierceLoss = 0; this.pierceGain = 0; this.retargets = 0; this.reach = 0; this.retargetBonus = 0; this.carry = 0;
    this.carryShare = 1; this.carryOnHit = false; this.carryReach = 0; this.sweep = false; this.pick = 'near'; this.speed = 0; this.homing = false; this.size = 1; this.flags0 = 0; this.flags1 = 0; this.cancel = false;
    this.lineage = ATTACK_BIT; this.depth = 0; this.root = 0; this.src = 'primary'; this.mech = ''; this.packets = 1;
    return this;
  }
  copy(o: ShotImpl): this {
    Object.assign(this, o);
    return this;
  }
  /** copy() of a real shot, field by field (the same result: these are all of a shot's fields). */
  copyShot(o: ShotImpl): this {
    this.tower = o.tower; this.delivery = o.delivery; this.kind = o.kind; this.look = o.look; this.cause = o.cause; this.target = o.target;
    this.tx = o.tx; this.ty = o.ty; this.damage = o.damage; this.crit = o.crit; this.critMult = o.critMult; this.forceCrit = o.forceCrit;
    this.armorIgnore = o.armorIgnore; this.shieldMult = o.shieldMult; this.pierce = o.pierce; this.pierceLoss = o.pierceLoss; this.pierceGain = o.pierceGain;
    this.retargets = o.retargets; this.reach = o.reach; this.retargetBonus = o.retargetBonus; this.carry = o.carry; this.carryShare = o.carryShare;
    this.carryOnHit = o.carryOnHit; this.carryReach = o.carryReach; this.sweep = o.sweep; this.pick = o.pick; this.speed = o.speed; this.homing = o.homing;
    this.size = o.size; this.index = o.index; this.flags0 = o.flags0; this.flags1 = o.flags1; this.cancel = o.cancel;
    this.lineage = o.lineage; this.depth = o.depth; this.root = o.root; this.src = o.src; this.mech = o.mech; this.packets = o.packets;
    return this;
  }
}

class Pj implements ProjectileView {
  id = 0; kind: ProjectileKind = 'bullet'; look = ''; tower = -1; weapon: WeaponId = 'gunner';
  x = 0; y = 0; z = 0; angle = 0; x0 = 0; y0 = 0; tx = 0; ty = 0; t = 0; size = 1;
  alive = false; lob = false; flight = 0; age = 0; targetId = -1; target: En | null = null;
  pierced = 0; kills = 0; owner: Tw | null = null; launcher: Inst | null = null; dist = 0; maxDist = 8; toPoint = false; chase = false;
  readonly shot = new ShotImpl();
  readonly hits: En[] = [];
  /** Where its target last stood (re-targets search from there). */
  lx = 0; ly = 0;
  get damage(): number { return this.shot.damage; }
  get source(): BuildSource { return this.shot.src; }
}

interface Inst {
  impl: MechanicImpl<any>;
  state: any;
  order: number;
  seq: number;
  listens: number;
  makes: number;
  cd: Float64Array;
  /** Where in the tower's build it sits (set when the sheet is taken). */
  src: BuildSource;
}

type HookName = 'tick' | 'modify' | 'aim' | 'retarget' | 'fire' | 'preHit' | 'hit' | 'crit' | 'kill' | 'death' | 'land' | 'explode' | 'chain' | 'jump' | 'chainEnd' | 'full' | 'inZone' | 'linkTick' | 'expire';
const HOOK_NAMES: readonly HookName[] = ['tick', 'modify', 'aim', 'retarget', 'fire', 'preHit', 'hit', 'crit', 'kill', 'death', 'land', 'explode', 'chain', 'jump', 'chainEnd', 'full', 'inZone', 'linkTick', 'expire'];

class Tw implements TowerView {
  id = 0; c = 0; r = 0; x = 0; y = 0; weapon: WeaponId = 'gunner';
  build: TowerBuild; sheet: Sheet;
  level = 1; xp = 0; xpNext = 0; pointsFree = 0; targeting: TargetMode = 'first'; angle = -Math.PI / 2;
  activity: TowerActivity = 'idle'; target = -1; recoil = 0; shots = 0;
  spin = 0; focus = 0; lock = 0; charge = 0; pips = 0; pipsMax = 0;
  dealt = 0; kills = 0; spent = 0; born = 0;
  readonly dealtBy: Record<string, number> = {};
  pausedUntil = 0;
  // internal
  readonly meterBy: Record<Meter | 'pips', string> = { spin: '', focus: '', lock: '', charge: '', pips: '' };
  alive = true; idleAt = 0; windUntil = 0; dmgXpWave = 0; assistWave = 0; pickAt = 0; foughtRun: WaveRun | null = null;
  price = 0; training = 0; cd = 0; tgt: En | null = null; hold = false; xpGain = 0; xpShown = 0; xpEvtAt = 0;
  live: Live = { damage: 1, rate: 1, range: 1, crit: 0, critMult: 0, armorIgnore: 0 };
  insts: Inst[] = [];
  hooks: Record<HookName, Inst[]> = emptyHooks();
  actionsThisTick = 0; launchesThisTick = 0;
  beamLink: LinkImpl | null = null;
  /** Its element, taken with the sheet (null without one). */
  elem: TowerElement | null = null;
  /** The balancing framework: its telemetry record (null without a recorder) and what is muted on it (FightTest.mute:
   *  its element's effects, mechanic ids). */
  tm: TowerRec | null = null;
  mutedEl = false;
  muted: Set<string> | null = null;
  get element(): ElementId | null { return this.elem ? this.elem.id : null; }
  get elementMechanics(): readonly string[] { return this.elem ? this.elem.mechanics : NO_MECHANICS; }
  readonly meter: TowerMeter;
  constructor(build: TowerBuild, clock: { readonly time: number }) { this.build = build; this.sheet = modelSheet(build); this.meter = new TowerMeter(clock, this); }
  get rangeTiles(): number { return units(Math.min(CAPS.range, (this.sheet.stats.range ?? 0) * this.live.range)); }
}
const NO_MECHANICS: readonly string[] = [];
/* ---------------------------------------------------------------- the damage meter (contract: DamageMeter) */

const SRC_INDEX: Readonly<Record<BuildSource, number>> = { primary: 0, secondary: 1, keystone: 2, element: 3 };
const NSRC = 4;
const METER_STEPS = Math.round(METER_WINDOW / METER_STEP);
/** One step of the window: primary, secondary, keystone, element, then one value per name slot. */
const METER_ROW = NSRC + METER_SLOTS;
const OTHER = 'other';

class Split implements MeterSplit { primary = 0; secondary = 0; keystone = 0; element = 0; all = 0; }
class Entry implements MeterEntry { name = ''; source: BuildSource = 'primary'; total = 0; recent = 0; }
const byTotal = (a: Entry, b: Entry): number => b.total - a.total;

/** Fixed-size tables per tower: totals by source and by name slot, and a ring of METER_STEPS steps of the window,
 *  each step stamped with its step number (a step not stamped with one of the last METER_STEPS numbers counts as
 *  empty, so nothing has to run while the tower is idle). add() allocates nothing; the read side fills reused
 *  objects when it is read. */
class TowerMeter implements DamageMeter {
  private readonly src = new Float64Array(NSRC);
  private readonly slots: string[] = [];
  private readonly nameSrc: BuildSource[] = [];
  private readonly nameTot = new Float64Array(METER_SLOTS);
  private readonly win = new Float64Array(METER_STEPS * METER_ROW);
  private readonly stamp = new Float64Array(METER_STEPS).fill(-Infinity);
  private lastName = '';
  private lastSlot = -1;
  private readonly tot = new Split();
  private readonly rec = new Split();
  private readonly pool: Entry[] = Array.from({ length: METER_SLOTS }, () => new Entry());
  private readonly sorted: Entry[] = [];
  private readonly top: Entry[] = [];
  constructor(private readonly clock: { readonly time: number }, private readonly tw: { readonly born: number }) {}

  private slot(name: string): number {
    if (name === this.lastName && this.lastSlot >= 0) return this.lastSlot;
    const names = this.slots;
    let k = names.indexOf(name);
    if (k < 0) {
      if (names.length < METER_SLOTS - 1) { k = names.length; names.push(name); this.nameSrc.push('primary'); }
      else {
        k = names.indexOf(OTHER, METER_SLOTS - 1);
        if (k < 0) { k = names.length; names.push(OTHER); this.nameSrc.push('primary'); }
      }
    }
    this.lastName = name; this.lastSlot = k;
    return k;
  }
  private step(time: number): number { return Math.floor(time / METER_STEP + 1e-9); }
  /** A hit of the tower: `amount` taken by the enemy, from build source `src`, by mechanic `name`. */
  add(src: BuildSource, name: string, amount: number, time: number): void {
    const s = SRC_INDEX[src];
    this.src[s] += amount;
    const k = this.slot(name);
    this.nameTot[k] += amount;
    this.nameSrc[k] = src;
    const st = this.step(time), b = st % METER_STEPS, o = b * METER_ROW;
    if (this.stamp[b] !== st) { this.stamp[b] = st; this.win.fill(0, o, o + METER_ROW); }
    this.win[o + s] += amount;
    this.win[o + NSRC + k] += amount;
  }
  /** Whether step b of the ring is inside the window that ends with the step of `now`. */
  private inWindow(b: number, now: number): boolean { const st = this.stamp[b]; return st <= now && st > now - METER_STEPS; }

  get total(): MeterSplit {
    const T = this.tot, v = this.src;
    T.primary = v[0]; T.secondary = v[1]; T.keystone = v[2]; T.element = v[3]; T.all = v[0] + v[1] + v[2] + v[3];
    return T;
  }
  get recent(): MeterSplit {
    const R = this.rec, now = this.step(this.clock.time);
    let p = 0, q = 0, k = 0, x = 0;
    for (let b = 0; b < METER_STEPS; b++) {
      if (!this.inWindow(b, now)) continue;
      const o = b * METER_ROW;
      p += this.win[o]; q += this.win[o + 1]; k += this.win[o + 2]; x += this.win[o + 3];
    }
    R.primary = p; R.secondary = q; R.keystone = k; R.element = x; R.all = p + q + k + x;
    return R;
  }
  get window(): number { return Math.max(TICK, Math.min(METER_WINDOW, this.clock.time - this.tw.born)); }
  get dps(): number { return this.recent.all / this.window; }
  get names(): readonly MeterEntry[] {
    const now = this.step(this.clock.time), n = this.slots.length, list = this.sorted;
    list.length = 0;
    for (let k = 0; k < n; k++) {
      const E = this.pool[k];
      E.name = this.slots[k]; E.source = this.nameSrc[k]; E.total = this.nameTot[k];
      let r = 0;
      for (let b = 0; b < METER_STEPS; b++) if (this.inWindow(b, now)) r += this.win[b * METER_ROW + NSRC + k];
      E.recent = r;
      list.push(E);
    }
    list.sort(byTotal);
    const top = this.top;
    top.length = 0;
    for (let k = 0; k < list.length && k < METER_NAMES; k++) top.push(list[k]);
    return top;
  }

  /** Saved as before the elements (rows: step, primary, secondary, keystone, then the names), the element's part
   *  apart (src[3] and `ew`, one number per row), so that older saves load unchanged. */
  save(): MeterSave {
    const now = this.step(this.clock.time), win: number[][] = [], ew: number[] = [];
    for (let b = 0; b < METER_STEPS; b++) {
      if (!this.inWindow(b, now)) continue;
      const o = b * METER_ROW, row = [this.stamp[b]];
      for (let j = 0; j < 3; j++) row.push(this.win[o + j]);
      for (let j = 0; j < this.slots.length; j++) row.push(this.win[o + NSRC + j]);
      win.push(row);
      ew.push(this.win[o + 3]);
    }
    const out: MeterSave = {
      src: [this.src[0], this.src[1], this.src[2]],
      names: this.slots.map((n, k) => [n, this.nameSrc[k], this.nameTot[k]] as [string, BuildSource, number]),
      win,
    };
    if (this.src[3] > 0) { out.src = [this.src[0], this.src[1], this.src[2], this.src[3]]; out.ew = ew; }
    return out;
  }
  load(sv: MeterSave): void {
    for (let j = 0; j < NSRC; j++) this.src[j] = sv.src[j] ?? 0;
    const n = Math.min(METER_SLOTS, sv.names.length);
    for (let k = 0; k < n; k++) { const [name, src, tot] = sv.names[k]; this.slots.push(name); this.nameSrc.push(src); this.nameTot[k] = tot; }
    sv.win.forEach((row, i) => {
      const st = row[0], b = ((st % METER_STEPS) + METER_STEPS) % METER_STEPS, o = b * METER_ROW;
      this.stamp[b] = st;
      for (let j = 0; j < 3 && j + 1 < row.length; j++) this.win[o + j] = row[j + 1];
      for (let j = 0; j < n && j + 4 < row.length; j++) this.win[o + NSRC + j] = row[j + 4];
      this.win[o + 3] = sv.ew?.[i] ?? 0;
    });
  }
}

function emptyHooks(): Record<HookName, Inst[]> {
  const h = {} as Record<HookName, Inst[]>;
  for (const n of HOOK_NAMES) h[n] = [];
  return h;
}

class ZoneImpl implements Zone, FieldView {
  id = 0; kind: FieldKind = 'field'; look = ''; tower = -1; line = false;
  x = 0; y = 0; x1 = 0; y1 = 0; r = 0; born = 0; until = 0; power = 1; dps = 0; mechanic = '';
  every = 0.25; next = 0; once = false; hitIds: number[] = []; followTower = false; followId = -1; alive = true;
  followEn: En | null = null; followPj: Pj | null = null;
  owner: Tw | null = null; inst: Inst | null = null; source: BuildSource = 'primary';
  end(): void { this.until = -1; }
}

class LinkImpl implements LinkView {
  id = 0; kind: LinkKind = 'tether'; look = ''; tower = -1; x0 = 0; y0 = 0; x1 = 0; y1 = 0; a = -1; b = -1; power = 0; width = 0.08;
  aEn: En | null = null; pj: Pj | null = null; pjId = -1; bEn!: En; age = 0; dps = 0; toA = true; until = 0; mechanic = ''; next = 0; alive = true;
  owner: Tw | null = null; inst: Inst | null = null; source: BuildSource = 'primary';
}
// LinkView carries the ends as ids (a, b); mechanics get a facade (linkFacade) whose a and b are Foes.

interface WaveRun {
  def: WaveDef; i: number; t: number; left: number; cleared: boolean; save?: FightSave;
  /** Fight time it was sent (rhythms shared by a wave: a Phantom group hides together); its boss's id. */
  start: number; boss?: number; bossEn?: En; guards?: number;
  /** The wave's shared experience (SHARED of each killed enemy's worth) and the towers that fought in it. */
  pool?: number; fought?: number[];
  /** One of its enemies reached the gate (then the gate does not recover when it is cleared). */
  leaked?: boolean;
}

/** One enemy of a wave's schedule (made from the generator's WaveSpec, ./waves/spec.ts). */
interface Spawn {
  t: number; id: EnemyId; tier: TierId; mods: number;
  /** Health, gold and experience of one, before the spread and the difficulty setting. */
  hp: number; gold: number; xp: number;
  boss?: boolean;
  /** One of the boss's guard (tied to the boss spawned with it). */
  guard?: boolean;
  /** Telemetry only (changes nothing): the threat it was bought for, and the part of it that is its offspring. */
  threat?: number;
  reserve?: number;
}
interface WaveDef extends WavePreview {
  readonly spawns: readonly Spawn[];
  readonly dur: number;
  readonly gruntHp: number;
  readonly speedScale: number;
  readonly spec: WaveSpec | null;
}
/** A WaveSpec as the fight's schedule and preview (the preview passes through). */
function fromSpec(spec: WaveSpec): WaveDef {
  const spawns: Spawn[] = [];
  for (const sp of spec.spawns) {
    const g = spec.groups[sp.group];
    if (!g) continue;
    spawns.push({ t: sp.t, id: g.archetype, tier: g.tier, mods: modMask(g.modifiers), hp: g.hp, gold: g.gold, xp: g.xp,
      threat: g.threat, reserve: offspringPart(g.archetype, g.modifiers, g.tier, g.threat) });
  }
  const b = spec.boss;
  if (b) {
    // telemetry: the boss carries its threat less its guard's (each guard carries an equal part); its young are its reserve
    const bt = bossThreat(spec);
    let nGuards = 0;
    for (const g of b.guards) nGuards += g.count;
    spawns.push({ t: b.at, id: b.id, tier: b.tier === 'boss' ? 'normal' : b.tier, mods: modMask(b.modifiers), hp: b.hp, gold: b.gold, xp: b.xp, boss: true,
      threat: bt.all - (nGuards > 0 ? bt.guard : 0), reserve: bt.young });
    for (const g of b.guards) for (let k = 0; k < g.count; k++) {
      spawns.push({ t: b.at + 0.05 * (k + 1), id: g.archetype, tier: g.tier, mods: modMask(g.modifiers), hp: g.hp, gold: 0, xp: 0, guard: true, threat: bt.guard / nGuards, reserve: 0 });
    }
  }
  spawns.sort((x, y) => x.t - y.t);
  const groups: { kind: EnemyKind; count: number }[] = [];
  for (const l of spec.preview.lines) groups.push({ kind: (ENEMIES[l.id]?.art ?? 'mite') as EnemyKind, count: l.count });
  if (b) groups.unshift({ kind: 'boss', count: 1 });
  const P = spec.preview;
  return {
    wave: spec.wave, kind: b ? 'boss' : 'normal', theme: b ? 'boss' : 'mixed', groups, gold: spec.gold,
    word: P.word, lines: P.lines, boss: P.boss, isNew: P.isNew, newRule: P.newRule, formation: P.formation, question: P.question,
    ...({ formationId: P.formationId, newKind: P.newKind, marks: P.marks, tiers: P.tiers, modifiers: P.modifiers, text: P.text } as object),
    spawns, dur: spec.duration, gruntHp: spec.gruntHp, speedScale: spec.speedScale, spec,
  } as WaveDef;
}

type ActionType = 'damage' | 'explode' | 'chain' | 'launch' | 'repeat' | 'full';
class Action {
  type: ActionType = 'damage'; at = 0; tower: Tw | null = null; inst: Inst | null = null;
  lineage = 0; depth = 0; cause: Cause = 'effect'; name = '';
  e: En | null = null; eId = -1; x = 0; y = 0; r = 0; amount = 0;
  crit: 'never' | 'roll' | 'always' = 'never'; armorIgnore = 0; shieldMult = 1; packets = 1;
  exclude = -1; excludeEn: En | null = null; stun = 0; push = 0; slow = 0; slowTime = 0;
  tagKey = -1; root = 0; group = 0;
  /** A launch's flagsFrom, copied when ctx.launch was called (the shot it names may be reused before it runs). */
  ff0 = 0; ff1 = 0;
  // a chain's progress (continuations of a chain with a per-jump delay)
  cont = false; index = 0; made = 0; first: En | null = null; firstId = -1; last: En | null = null; lastId = -1;
  readonly visited: number[] = [];
  readonly chain: ChainSpec = blankChain();
  readonly launch: LaunchSpec = { kind: 'bullet', damage: 0 };
  readonly shot = new ShotImpl();
}
function blankChain(): ChainSpec {
  return { name: '', origin: null, shot: null, amount: 0, jumps: 0, range: 0, share: 0, growth: 0, pick: 'near', fork: 0, rebound: 0, cause: 'chain', crit: 'never', pierce: 0, pierceLoss: 0 };
}

/* ====================================================================================================== */
/* the fight                                                                                                */
/* ====================================================================================================== */

/** One reader of the events (subscribe, and the default reader): the sequence number of the next event it has
 *  not read, what it lost by falling behind, and its own output array. It holds nothing back: the fight writes
 *  into a ring of EVENT_RING reused events whatever its readers do. */
class Reader implements EventReader {
  cursor = 0; open = true; lost = 0;
  readonly out: FightEvent[] = [];
  constructor(private readonly f: Fight) {}
  drain(): readonly FightEvent[] { return this.f.readFor(this); }
  close(): void { this.f.unsubscribe(this); }
}

export function createFight(opts: FightOptions = {}): FightApi { return new Fight(opts); }
/** The same fight with the test controls (FightTest). Tests and bots only. */
/** Test fights place towers on First (a situation set up by hand); a test of the defaults passes
 *  `defaultTargeting: true`. The game (createFight) and loads use each weapon's default. */
export function createTestFight(opts: FightOptions = {}): FightTest { return new Fight({ defaultTargeting: false, ...opts }); }
/** A fight from a save (FightApi.save): the same seed and state; mechanics and options as given. */
export function loadFight(save: FightSave, opts: FightOptions = {}): FightApi {
  const f = new Fight({ ...opts, seed: save.seed });
  f.restore(save);
  return f;
}

class Fight implements FightTest {
  // ---- read side ----
  time = 0; tick = 0; readonly cols = BOARD_COLS; readonly rows = BOARD_ROWS; readonly lane: LaneView;
  wave = 0; started = false; nextWaveIn = Infinity; canCall = true; gold: number; gate = GATE; readonly gateMax = GATE;
  over = false; paused = false; speed: 1 | 2 | 3 = 1;
  readonly enemies: En[] = [];
  readonly towers: Tw[] = [];
  readonly projectiles: Pj[] = [];
  readonly links: LinkImpl[] = [];
  readonly fields: ZoneImpl[] = [];
  readonly stats: { kills: number; leaked: number; goldEarned: number; dealt: number; dropped: number; droppedBy: Record<string, number> } & FightStats =
    { kills: 0, leaked: 0, goldEarned: 0, dealt: 0, dropped: 0, droppedBy: {} };

  // ---- internal ----
  private readonly ln: Lane;
  private readonly noBuild: Uint8Array;
  private readonly rng: Rng;
  private readonly reg: ReturnType<typeof buildRegistry>;
  private nextId = 1;
  private readonly byId = new Map<number, Tw>();
  private seed = 1;
  private difficulty = 1;
  private defaultTargeting = true;
  /** FightOptions.lastWave (0 none) and noDefeat. */
  private lastWave = 0;
  private noDefeat = false;
  /** The enemy framework's runtime (src/rpg/sim/enemies/core/runtime.ts). */
  private readonly rt: EnemyRuntime;
  /** Ticks per quarter-second packet of the damage being resolved when it is beam damage from ctx.damage (beamTicks). */
  private curPackets = 1;
  /** The runs of test spawns, by wave (FightTest.spawn). */
  private readonly testRuns = new Map<number, WaveRun>();
  /** The campaign (CampaignView). */
  readonly campaign = { last: CAMPAIGN.last, won: false, endless: false };
  /** The boss bar (BossBarView), refreshed every tick; null while no boss walks. */
  private readonly bar = { enemy: -1, id: 'harvester' as BossId, name: '', tier: 'normal' as TierId, hp: 0, maxHp: 0, shield: 0, maxShield: 0,
    phase: 0, phaseName: '', phaseLine: '', thresholds: [] as number[], guards: 0, staggered: false, changeIn: Infinity, cycle: -1 };
  private barOn = false;
  private acc = 0;
  private runs: WaveRun[] = [];
  private readonly waveCache = new Map<number, WaveDef>();
  private readonly enPool: En[] = [];
  private readonly pjPool: Pj[] = [];
  /** The events: a ring of EVENT_RING reused objects; event number n (counted from the start) is ev[n & mask]. */
  private readonly ev: FightEvent[] = [];
  private evSeq = 0;
  /** drainEvents()'s reader (FightApi.events). */
  private readonly main: Reader;
  readonly callBonus: CallBonus & { gold: number; max: number; perSecond: number; ok: boolean } = { gold: 0, max: 0, perSecond: 0, ok: false };
  private hitEvents = 0;
  private readonly pt = { x: 0, y: 0, hx: 0, hy: 1 };
  // spatial buckets (old game's bucket(), copied)
  private readonly bStart = new Int32Array(NT + 1);
  private readonly bPos = new Int32Array(NT);
  private bItems: En[] = [];
  // queries: a ring of buffers
  private readonly qRing: En[][] = Array.from({ length: 8 }, () => []);
  private qi = 0;
  // actions
  private readonly queue: Action[] = [];
  private qHead = 0;
  private readonly delayed: Action[] = [];
  private readonly actPool: Action[] = [];
  private actionsThisTick = 0;
  // the one hit object (effects are queued, so resolve() is never re-entered from a hook)
  private readonly hit = new HitImpl();
  private readonly ctx: CtxImpl;
  private readonly scratchShot = new ShotImpl();
  /** The group (explosion, chain, zone tick) resolve() is inside, 0 for single hits. */
  private group = 0;
  private groupSize = 1;
  private groupSeq = 0;
  private readonly landHits: En[] = [];
  /** The element layer (src/rpg/sim/elements/core). */
  private readonly el: ElementCore;
  /** The element of the elemental damage being resolved (for its events). */
  private curElement: ElementId | null = null;
  /** The telemetry recorder (FightOptions.telemetry), null without one: every hook is `if (this.tm)`. */
  private readonly tm: TelemetryRecorder | null;
  /** The last placing or move, while it may still be taken back (takeBack); null when nothing may. Bookkeeping of the
   *  interface's Undo: not in the state hash, not in saves (a loaded fight has nothing to take back), and nothing in
   *  the fight reads it but takeBack and its quote. */
  private undo: { kind: 'place' | 'move'; tower: number; at: number; refund: number; c: number; r: number; pausedUntil: number } | null = null;
  /** A loop guard or budget refused something: counted in stats.dropped and stats.droppedBy[why]. */
  drop(why: string, n = 1): void { this.stats.dropped += n; this.stats.droppedBy[why] = (this.stats.droppedBy[why] ?? 0) + n; }
  /** The root (the attack, tick or zone pulse an effect comes from) of what is being handled now. */
  curRoot = 0;
  /** The enemy killed by the hit whose hit and crit hooks are running: it may still be tagged. */
  dying: En | null = null;
  private rootSeq = 0;
  newRoot(): number { return (this.curRoot = ++this.rootSeq); }
  /** Per-root counters of ctx.perRoot: `${root}|${tower}|${mechanic}|${key}`. Cleared when it grows large (a root
   *  lives a few seconds at most). */
  readonly rootCounts = new Map<string, number>();
  nextGroup(): number { return ++this.groupSeq; }
  private endGroup(): void { this.group = 0; this.groupSize = 1; }

  constructor(opts: FightOptions) {
    this.seed = (opts.seed ?? 1) | 0;
    this.rng = new Rng(this.seed);
    this.ln = buildLane(opts.waypoints);
    this.lane = this.ln;
    this.noBuild = unbuildable(this.ln, !opts.waypoints);
    this.gold = opts.startGold ?? START_GOLD;
    this.difficulty = opts.difficulty ?? 1;
    this.defaultTargeting = opts.defaultTargeting ?? true;
    this.lastWave = Math.max(0, Math.floor(opts.lastWave ?? 0));
    this.noDefeat = !!opts.noDefeat;
    this.reg = buildRegistry(opts.mechanics ?? ALL_MECHANICS);
    this.ctx = new CtxImpl(this);
    this.main = new Reader(this);
    this.el = new ElementCore(this.elementHost(), (opts.elements as readonly ElementImpl[] | undefined) ?? ALL_ELEMENTS);
    this.rt = new EnemyRuntime(this.enemyHost(), opts.abilities ?? ALL_ABILITIES);
    const tm = opts.telemetry ?? null;
    this.tm = tm && tm.detail !== 'off' ? tm : null;
    if (this.tm) { this.tm.begin(this, this.time, this.gold); this.el.tm = this.tm; this.rt.tm = this.tm; }
  }

  /** What the element core may do in the fight (ElementHost). */
  private elementHost(): ElementHost {
    const f = this;
    const elBit = bit('element');
    return {
      get time() { return f.time; },
      get tick() { return f.tick; },
      get enemies() { return f.enemies; },
      random: () => f.rng.next(),
      tower: (id) => f.byId.get(id) ?? null,
      query: (x, y, r, exclude) => f.query(x, y, r, true, exclude as En | null),
      damage: (t, e, amount, name, armorIgnore, shieldMult, el) => {
        f.curElement = el;
        f.resolve(t as Tw, e as En, amount, 'element', elBit, 1, null, 0, name, 0, 1, false, armorIgnore, shieldMult, 'element', f.newRoot());
        f.curElement = null;
      },
      slow: (e, share, seconds, t, quiet) => f.slowE(e as En, share, seconds, t as Tw | null, quiet),
      stun: (e, seconds, t) => f.stunE(e as En, seconds, t as Tw | null),
      tag: (e, key, tower) => { const k = f.tagSlot(e as En, key, tower); return k < 0 ? 0 : (e as En).tVal[k]; },
      tagSet: (e, key, tower, value, seconds, quiet) => { f.tagSet(e as En, key, tower, value, seconds, quiet); f.assistNote(e as En, f.byId.get(tower)!, 0, true); },
      laneBack: (e, tiles) => {
        const en = e as En;
        en.d = Math.max(0, en.d - tiles);
        f.ln.at(en.d, en.off, f.pt);
        en.x = f.pt.x; en.y = f.pt.y;
      },
      laneD: (x, y) => {
        const L = f.ln;
        let best = 0, bd = Infinity;
        for (let i = 0; i < L.n; i += 4) { const dx = L.px[i] - x, dy = L.py[i] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
        for (let i = Math.max(0, best - 4); i <= Math.min(L.n - 1, best + 4); i++) { const dx = L.px[i] - x, dy = L.py[i] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
        return Math.min(L.len, best * (L.len / Math.max(1, L.n - 1)));
      },
      emit: (type, x, y) => f.emit(type, x, y),
      drop: (why, n) => f.drop(why, n),
      assist: (e, t) => f.assistNote(e as En, t as Tw, 0, true),
    };
  }

  /** What the enemy runtime may do in the fight (EnemyHost). */
  private enemyHost(): EnemyHost {
    const f = this;
    return {
      get time() { return f.time; },
      random: () => f.rng.next(),
      query: (x, y, r) => f.query(x, y, r, true, null),
      emit: (type, x, y) => f.emit(type, x, y),
      drop: (why, n) => f.drop(why, n),
      waveStart: (e) => { const r = (e as En).run; return r ? r.start : 0; },
      gruntHp: (w) => f.gruntOf(w),
      room: () => f.enemies.length < HARD_CAP,
      create: (p) => f.spawnChild(p as unknown as ChildSpec),
      stunned: (e) => f.time < (e as En).stunUntil,
      healMul: (e) => ((e as En).el ? f.el.healMul(e as En) : 1),
      regenMul: (e) => ((e as En).el ? f.el.regenMul(e as En) : 1),
      guards: (b) => { let n = 0; for (const o of f.enemies) if (o.alive && o.guardOf === b.id) n++; return n; },
      cutElement: (e, heal) => f.cutElement(e as En, heal),
    };
  }
  /** Telemetry: the element (index in ELEMENT_IDS) whose healing (heal) or regeneration cut is on e, -1 none. */
  cutElement(e: En, heal: boolean): number {
    const st = e.el;
    if (!st) return -1;
    const by = heal ? st.healCutBy : st.regenCutBy;
    const t = by >= 0 ? this.byId.get(by) : undefined;
    return t && t.elem ? t.elem.k : -1;
  }
  /** Health of a Grunt of wave w (with the difficulty setting). */
  gruntOf(w: number): number { return (w >= 1 ? this.waveDef(w).gruntHp : gruntHp(1)) * this.difficulty; }

  /* ---------------------------------------------------------------- read helpers */

  buildable(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < BOARD_COLS && r < BOARD_ROWS && !this.noBuild[r * BOARD_COLS + c];
  }
  towerAt(c: number, r: number): TowerView | null { return this.towers.find((t) => t.c === c && t.r === r) ?? null; }
  tower(id: number): TowerView | null { return this.byId.get(id) ?? null; }
  meter(id: number): DamageMeter | null { return this.byId.get(id)?.meter ?? null; }
  modes(id: number): readonly TargetMode[] {
    const t = this.byId.get(id);
    return t && AREA_WEAPONS.includes(t.weapon) ? ALL_MODES : PLAIN_MODES;
  }
  enemy(id: number): EnemyView | null {
    for (const e of this.enemies) if (e.id === id && e.alive) return e;
    return null;
  }
  private tw(id: number): Tw | null { return this.byId.get(id) ?? null; }
  private waveDef(w: number): WaveDef {
    let d = this.waveCache.get(w);
    if (!d) {
      d = fromSpec(campaignWave(w));
      this.waveCache.set(w, d);
      if (this.waveCache.size > 8) this.waveCache.delete(this.waveCache.keys().next().value as number);
    }
    return d;
  }
  nextWave(): WavePreview { return this.waveDef(this.wave + 1); }

  /* ---------------------------------------------------------------- events */

  /** The next event object (never refused: the ring overwrites the oldest event; a reader that had not read it
   *  counts it as lost when it drains). */
  emit(type: FightEventType, x: number, y: number): FightEvent | null {
    const k = this.evSeq & EVENT_MASK;
    let ev = this.ev[k];
    if (!ev) { ev = { type, time: 0, tower: -1, enemy: -1, weapon: null, x: 0, y: 0, x1: 0, y1: 0, r: 0, amount: 0, cause: null, name: '', source: null, element: null }; this.ev[k] = ev; }
    this.evSeq++;
    ev.type = type; ev.time = this.time; ev.tower = -1; ev.enemy = -1; ev.weapon = null; ev.x = x; ev.y = y; ev.x1 = x; ev.y1 = y;
    ev.r = 0; ev.amount = 0; ev.cause = null; ev.name = ''; ev.source = null; ev.element = null;
    return ev;
  }
  drainEvents(): readonly FightEvent[] { return this.readFor(this.main); }
  get events(): EventReader { return this.main; }
  /** A wave is on the board: something still to spawn, or enemies alive (FightView.waveRunning). */
  get waveRunning(): boolean { return this.runs.length > 0 || this.enemies.length > 0; }
  /** The elements' ground zones (FightView.elementZones). */
  get elementZones(): readonly ElementZoneView[] { return this.el.zones; }
  /** The element core, for tests and tools (counters, limits). */
  get elementCore(): ElementCore { return this.el; }
  subscribe(): EventReader {
    const r = new Reader(this);
    r.cursor = this.evSeq;
    return r;
  }
  readFor(r: Reader): readonly FightEvent[] {
    const out = r.out;
    if (!r.open) { out.length = 0; return out; }
    let from = r.cursor;
    const to = this.evSeq;
    if (to - from > EVENT_RING) { r.lost += to - EVENT_RING - from; from = to - EVENT_RING; }
    const n = to - from;
    out.length = n;
    const ev = this.ev;
    for (let i = 0; i < n; i++) out[i] = ev[(from + i) & EVENT_MASK];
    r.cursor = to;
    return out;
  }
  unsubscribe(r: Reader): void {
    if (!r.open || r === this.main) return;
    r.open = false;
    r.out.length = 0;
  }

  /* ---------------------------------------------------------------- commands */

  private refuse(code: Extract<Result, { ok: false }>['code'], reason: string): { ok: false; code: typeof code; reason: string } {
    return { ok: false, code, reason };
  }

  placeQuote(): PlaceQuote {
    const towers = this.towers.length;
    const cost = Math.round(PRICE.base * Math.pow(PRICE.growth, towers));
    const ok = !this.over && towers < MAX_TOWERS;
    const afford = ok && this.gold >= cost;
    const reason = this.over ? 'The run is over.' : !ok ? `The board holds at most ${MAX_TOWERS} towers.` : !afford ? `Needs ${cost} gold (you have ${Math.floor(this.gold)}).` : '';
    return { cost, afford, ok, towers, reason };
  }

  place(weapon: WeaponId, c: number, r: number): Result<{ tower: TowerView; cost: number }> {
    if (!WEAPON_IDS.includes(weapon)) return this.refuse('build', `There is no weapon '${weapon}'.`);
    const q = this.placeQuote();
    if (!q.ok) return this.refuse(this.over ? 'over' : 'limit', q.reason);
    if (!this.buildable(c, r)) return this.refuse('tile', 'Towers cannot stand on the lane or the scenery.');
    if (this.towerAt(c, r)) return this.refuse('tile', 'A tower already stands there.');
    if (!q.afford) return this.refuse('gold', q.reason);
    this.gold -= q.cost;
    const t = new Tw(newBuild(weapon, 1), this);
    t.id = this.nextId++; t.c = c; t.r = r; t.x = c + 0.5; t.y = r + 0.5; t.weapon = weapon;
    t.price = q.cost; t.spent = q.cost; t.born = this.time; t.targeting = this.defaultTargeting ? modeFor(weapon, undefined) : 'first';
    this.towers.push(t);
    this.byId.set(t.id, t);
    this.takeSheet(t, t.build);
    if (this.tm) { t.tm = this.tm.tower(t.id, weapon, c, r, this.time, this.wave, q.cost); this.tm.spend(0, q.cost, null); }
    const ev = this.emit('place', t.x, t.y);
    if (ev) { ev.tower = t.id; ev.weapon = weapon; ev.amount = q.cost; }
    this.undo = { kind: 'place', tower: t.id, at: this.time, refund: q.cost, c, r, pausedUntil: 0 };
    return { ok: true, tower: t, cost: q.cost };
  }

  sellValue(id: number): number {
    const t = this.tw(id);
    return t ? Math.floor(t.price * SELL.price + t.training * SELL.training) : 0;
  }

  sell(id: number): Result<{ refund: number }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    if (this.over) return this.refuse('over', 'The run is over.');
    const refund = this.sellValue(id);
    this.undo = null;
    this.removeTower(t, refund, '');
    return { ok: true, refund };
  }

  /** A tower leaves the board (a sale, or a placing taken back: name 'takeBack'), `refund` gold comes back. */
  private removeTower(t: Tw, refund: number, name: string): void {
    this.gold += refund;
    if (this.tm && t.tm) this.tm.sold(t.tm, t, refund, this.time, this.wave);
    for (const i of t.insts) this.callOff(t, i);
    this.el.towerGone(t.id);
    for (const z of this.fields) if (z.owner === t) z.until = -1;
    for (const l of this.links) if (l.owner === t) l.until = -1;
    for (const p of this.projectiles) if (p.owner === t) { p.owner = null; p.tower = -1; }
    this.towers.splice(this.towers.indexOf(t), 1);
    this.byId.delete(t.id);
    t.alive = false;
    const ev = this.emit('sell', t.x, t.y);
    if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.amount = refund; ev.name = name; }
  }

  setBuild(id: number, build: TowerBuild): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    if (build.weapon !== t.weapon) return this.refuse('build', 'A tower keeps its weapon for life.');
    const legal = replay(t.weapon, t.level, build);
    if (!legal.ok) return this.refuse('build', legal.reason);
    // the owner's rule: an element is changed, removed or emptied between waves only
    const had = t.build.element ?? null;
    if (had && this.waveRunning) {
      const now = legal.build.element ?? null;
      const lost = now !== had || Object.entries(t.build.ranks).some(([id, r]) => id.startsWith('e:') && (legal.build.ranks[id] ?? 0) < r);
      if (lost) return this.refuse('wave', 'Change between waves.');
    }
    const before = t.build;
    if (this.undo && this.undo.tower === t.id) this.undo = null;   // a point or element spent on it: no taking back
    this.takeSheet(t, { ...legal.build, xp: t.xp });
    if (this.tm && t.tm) this.tm.built(t.tm, before, t.build, this.time, this.wave);
    const ev = this.emit('build', t.x, t.y);
    if (ev) { ev.tower = t.id; ev.weapon = t.weapon; }
    return { ok: true, tower: t };
  }

  buy(id: number, node: NodeId): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    const b = { ...t.build, level: t.level, xp: t.xp };
    const next = modelBuy(b, node);
    if (!next) {
      const o = modelOffer(b, node);
      return this.refuse('build', o.blockers[0] ?? 'This node cannot be bought now.');
    }
    return this.setBuild(id, next);
  }

  pickSecondary(id: number, secondary: WeaponId): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    const b = { ...t.build, level: t.level, xp: t.xp };
    const next = modelPick(b, secondary);
    if (!next) {
      const opt = secondaryOptions(b).find((o) => o.weapon === secondary);
      return this.refuse('build', opt?.blockers[0] ?? 'This mastery cannot be chosen now.');
    }
    return this.setBuild(id, next);
  }

  respec(id: number): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    if (this.gold < RESPEC_COST) return this.refuse('gold', `Resetting the points costs ${RESPEC_COST} gold.`);
    const r = this.setBuild(id, modelReset({ ...t.build, level: t.level, xp: t.xp }));
    if (r.ok) { this.gold -= RESPEC_COST; if (this.tm) this.tm.spend(3, RESPEC_COST, this.tw(id)?.tm ?? null); }
    return r;
  }

  pickElement(id: number, element: ElementId | null): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    const b = { ...t.build, level: t.level, xp: t.xp };
    const busy = { waveRunning: this.waveRunning };
    if (element === null) return b.element && busy.waveRunning ? this.refuse('wave', 'Change between waves.') : this.setBuild(id, modelClearElement(b));
    const next = modelPickElement(b, element, busy);
    if (!next) {
      const why = elementOptions(b, busy).find((o) => o.element === element)?.blockers[0] ?? 'This element cannot be chosen now.';
      return this.refuse(why === 'Change between waves.' ? 'wave' : 'build', why);
    }
    return this.setBuild(id, next);
  }

  resetElement(id: number): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    return this.setBuild(id, modelResetElement({ ...t.build, level: t.level, xp: t.xp }));
  }

  trainQuote(id: number, levels: number | 'max'): TrainQuote {
    const t = this.tw(id);
    const rate = trainRate(this.wave);
    const none = (reason: string): TrainQuote => ({ levels: 0, xp: 0, cost: 0, afford: false, toLevel: t?.level ?? 0, rate, reason });
    if (!t) return none('There is no such tower.');
    if (t.level >= RULES.levelCap) return none(`Level ${RULES.levelCap} is the highest.`);
    const price = (n: number) => { const xp = xpBetween(t.level, t.xp, t.level + n); return { xp, cost: Math.ceil(xp * rate) }; };
    const maxN = RULES.levelCap - t.level;
    let n = levels === 'max' ? maxN : Math.max(1, Math.min(maxN, Math.floor(levels)));
    if (levels === 'max') while (n > 0 && price(n).cost > this.gold) n--;
    else if (price(n).cost > this.gold) n = 0;
    if (n === 0) {
      const one = price(1);
      return { levels: 0, xp: one.xp, cost: one.cost, afford: false, toLevel: t.level + 1, rate, reason: `Needs ${one.cost} gold for one level (you have ${Math.floor(this.gold)}).` };
    }
    const p = price(n);
    return { levels: n, xp: p.xp, cost: p.cost, afford: true, toLevel: t.level + n, rate, reason: '' };
  }

  train(id: number, levels: number | 'max'): Result<{ levels: number; cost: number }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    if (this.over) return this.refuse('over', 'The run is over.');
    const q = this.trainQuote(id, levels);
    if (t.level >= RULES.levelCap) return this.refuse('level', q.reason);
    if (!q.afford) return this.refuse('gold', q.reason);
    this.undo = null;
    this.gold -= q.cost;
    t.training += q.cost; t.spent += q.cost;
    if (this.tm && t.tm) { this.tm.spend(1, q.cost, t.tm); this.tm.xp(t.tm, XS.training, q.xp); }
    const pending = t.xpGain;   // training is never multiplied by the catch-up
    t.xpGain = q.xp + 1e-6;
    const before = t.level;
    this.settleXp(t, 1);
    t.xpGain = pending;
    const ev = this.emit('train', t.x, t.y);
    if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.amount = t.level - before; }
    return { ok: true, levels: t.level - before, cost: q.cost };
  }

  setTargeting(id: number, mode: TargetMode): Result {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    const m = mode === 'near' ? 'first' : mode;
    if (!this.modes(id).includes(m)) return this.refuse('build', `${WEAPONS[t.weapon].name} towers cannot aim at the thickest crowd.`);
    t.targeting = m;
    return { ok: true };
  }

  moveQuote(id: number, c: number, r: number): { ok: boolean; cost: number; afford: boolean; reason: string } {
    const t = this.tw(id);
    if (!t) return { ok: false, cost: 0, afford: false, reason: 'There is no such tower.' };
    const cost = Math.ceil(t.price * MOVE.fee);   // phase 3: the purchase price only, training not counted
    const reason = this.over ? 'The run is over.' : !this.buildable(c, r) ? 'Towers cannot stand on the lane or the scenery.'
      : this.towerAt(c, r) ? 'A tower already stands there.' : '';
    const ok = reason === '';
    const afford = ok && this.gold >= cost;
    return { ok, cost, afford, reason: ok && !afford ? `Moving costs ${cost} gold (you have ${Math.floor(this.gold)}).` : reason };
  }

  move(id: number, c: number, r: number): Result<{ cost: number }> {
    const q = this.moveQuote(id, c, r);
    const t = this.tw(id);
    if (!t) return this.refuse('tower', q.reason);
    if (!q.ok) return this.refuse(this.over ? 'over' : 'tile', q.reason);
    if (!q.afford) return this.refuse('gold', q.reason);
    this.gold -= q.cost;
    if (this.tm) this.tm.spend(2, q.cost, t.tm);
    this.undo = { kind: 'move', tower: t.id, at: this.time, refund: q.cost, c: t.c, r: t.r, pausedUntil: t.pausedUntil };
    const ev = this.emit('move', t.x, t.y);
    t.c = c; t.r = r; t.x = c + 0.5; t.y = r + 0.5;
    t.pausedUntil = this.time + MOVE.pause;
    if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.x1 = t.x; ev.y1 = t.y; ev.amount = q.cost; }
    return { ok: true, cost: q.cost };
  }

  takeBackQuote(): TakeBackQuote {
    const u = this.undo;
    const t = u ? this.tw(u.tower) : null;
    if (!u || !t) return { ok: false, kind: null, tower: -1, refund: 0, left: 0, from: null, to: null, reason: 'Nothing to take back.' };
    const left = TAKE_BACK.seconds - (this.time - u.at);
    const from = u.kind === 'move' ? { c: u.c, r: u.r } : null;
    const to = { c: t.c, r: t.r };
    const reason = this.over ? 'The run is over.' : left < -1e-9 ? `Too late: only within ${TAKE_BACK.seconds} seconds of fight time.`
      : u.kind === 'move' && this.towerAt(u.c, u.r) ? 'A tower stands on its old pad.' : '';
    const ok = reason === '';
    return { ok, kind: u.kind, tower: u.tower, refund: u.refund, left: ok ? Math.max(0, left) : 0, from, to, reason };
  }

  takeBack(): Result<{ kind: 'place' | 'move'; tower: number; refund: number }> {
    const q = this.takeBackQuote();
    const u = this.undo;
    const t = u ? this.tw(u.tower) : null;
    if (!q.ok || !u || !t) return this.refuse(this.over ? 'over' : 'undo', q.reason);
    this.undo = null;
    if (u.kind === 'place') {
      this.removeTower(t, u.refund, 'takeBack');
    } else {
      this.gold += u.refund;
      if (this.tm) this.tm.spend(2, -u.refund, t.tm);
      const ev = this.emit('move', t.x, t.y);
      t.c = u.c; t.r = u.r; t.x = u.c + 0.5; t.y = u.r + 0.5;
      t.pausedUntil = u.pausedUntil;
      if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.x1 = t.x; ev.y1 = t.y; ev.amount = u.refund; ev.name = 'takeBack'; }
    }
    return { ok: true, kind: u.kind, tower: u.tower, refund: u.refund };
  }

  /** The towers trainAll(way) trains, in order, with what each step costs: the same arithmetic as train(id, 1)
   *  (trainQuote's price, settleXp's levels), on copies, so the quote is what then happens. */
  private trainPlan(way: TrainAllWay): { order: number[]; costs: number[]; next: number } {
    const rate = trainRate(this.wave);
    const cap = RULES.levelCap;
    const sim = this.towers.filter((t) => t.level < cap).map((t) => ({ id: t.id, level: t.level, xp: t.xp }));
    const lower = (a: { id: number; level: number }, b: { id: number; level: number }) => a.level - b.level || a.id - b.id;
    sim.sort(lower);
    const order: number[] = [], costs: number[] = [];
    let gold = this.gold, next = 0;
    const step = (s: { level: number; xp: number }): boolean => {
      const cost = Math.ceil(xpBetween(s.level, s.xp, s.level + 1) * rate);
      if (cost > gold) { next = cost; return false; }
      gold -= cost;
      // train(): xpGain = xp + 1e-6, settled with mult 1 (settleXp)
      const xp = xpBetween(s.level, s.xp, s.level + 1);
      s.xp += (xp + 1e-6) * 1;
      let lv = s.level;
      while (lv < cap && s.xp >= RULES.xpToNext(lv)) s.xp -= RULES.xpToNext(lv++);
      if (lv >= cap) s.xp = 0;
      s.level = lv;
      costs.push(cost);
      return true;
    };
    if (way === 'each') {
      for (const s of sim) { if (!step(s)) break; order.push(s.id); }
    } else {
      for (;;) {
        let best: (typeof sim)[number] | null = null;
        for (const s of sim) if (s.level < cap && (!best || lower(s, best) < 0)) best = s;
        if (!best || !step(best)) break;
        order.push(best.id);
      }
    }
    return { order, costs, next };
  }

  trainAllQuote(way: TrainAllWay): TrainAllQuote {
    const plan = this.trainPlan(way);
    const steps = new Map<number, TrainAllStep>();
    let cost = 0;
    plan.order.forEach((id, i) => {
      const s = steps.get(id) ?? { tower: id, levels: 0, cost: 0 };
      s.levels++; s.cost += plan.costs[i]; cost += plan.costs[i];
      steps.set(id, s);
    });
    const levels = plan.order.length;
    const cap = RULES.levelCap;
    const reason = levels > 0 ? '' : this.over ? 'The run is over.' : this.towers.length === 0 ? 'There are no towers.'
      : !this.towers.some((t) => t.level < cap) ? `Every tower is at level ${cap}.`
      : `Needs ${plan.next} gold for the next level (you have ${Math.floor(this.gold)}).`;
    return { way, towers: steps.size, levels, cost, afford: levels > 0 && !this.over, steps: [...steps.values()], next: plan.next, reason };
  }

  trainAll(way: TrainAllWay): Result<{ towers: number; levels: number; cost: number; steps: readonly TrainAllStep[] }> {
    if (this.over) return this.refuse('over', 'The run is over.');
    if (way !== 'each' && way !== 'gold') return this.refuse('build', `There is no way '${String(way)}' to train every tower.`);
    const q = this.trainAllQuote(way);
    if (!q.afford) {
      const code = this.towers.length === 0 ? 'tower' : !this.towers.some((t) => t.level < RULES.levelCap) ? 'level' : 'gold';
      return this.refuse(code, q.reason);
    }
    const plan = this.trainPlan(way);
    const steps = new Map<number, TrainAllStep>();
    let cost = 0, levels = 0;
    for (const id of plan.order) {
      const r = this.train(id, 1);
      if (!r.ok) break;   // never: the plan is the same arithmetic as train()
      const s = steps.get(id) ?? { tower: id, levels: 0, cost: 0 };
      s.levels += r.levels; s.cost += r.cost; cost += r.cost; levels += r.levels;
      steps.set(id, s);
    }
    return { ok: true, towers: steps.size, levels, cost, steps: [...steps.values()] };
  }

  callWave(): Result<{ wave: number; bonus: number }> {
    if (this.over) return this.refuse('over', 'The run is over.');
    if (!this.started) { this.started = true; this.sendWave(); return { ok: true, wave: this.wave, bonus: 0 }; }
    this.updateCanCall();
    if (this.holding()) return this.refuse('wave', this.campaign.won ? 'The campaign is won: choose endless play to go on.' : 'This was the last wave of the campaign.');
    if (!this.canCall) return this.refuse('wave', 'Too many enemies are still on the lane.');
    const bonus = this.callBonus.gold;
    if (bonus > 0) {
      this.gold += bonus; this.stats.goldEarned += bonus;
      if (this.tm) this.tm.earn(1, bonus);
      const ev = this.emit('gold', BOARD_COLS / 2, 0.8);
      if (ev) ev.amount = bonus;
    }
    this.sendWave();
    return { ok: true, wave: this.wave, bonus };
  }

  setPaused(p: boolean): void { this.paused = p; }
  setSpeed(s: 1 | 2 | 3): void { this.speed = s; }

  /* ---------------------------------------------------------------- towers: sheet and mechanics */

  /** Takes a new build: sheet, mechanic instances (state kept for mechanics that stay on), hook lists. */
  private takeSheet(t: Tw, build: TowerBuild): void {
    t.build = build;
    t.level = build.level;
    t.sheet = modelSheet(build);
    t.xpNext = t.level >= RULES.levelCap ? 0 : RULES.xpToNext(t.level);
    t.pointsFree = pointsFree(build);
    const hadEl = t.elem ? t.elem.id : null;
    t.elem = t.mutedEl ? null : this.el.towerOf(t, t.muted);
    if (hadEl && hadEl !== (t.elem ? t.elem.id : null)) this.el.towerGone(t.id);   // its old element's zones end
    const order: string[] = [];
    for (const m of t.sheet.mechanics) order.push(m.def.id);
    for (const id of Object.keys(t.sheet.has)) if (!order.includes(id)) order.push(id);
    const old = new Map(t.insts.map((i) => [i.impl.id, i]));
    const next: Inst[] = [];
    let seq = 0;
    for (const id of order) {
      if (!t.sheet.has[id] || (t.muted !== null && t.muted.has(id))) continue;
      const impl = this.reg.byId.get(id);
      if (!impl) continue;
      let inst = old.get(id);
      if (inst) old.delete(id);
      else {
        inst = {
          impl, state: impl.state ? impl.state() : undefined, order: impl.order ?? 0, seq: 0,
          listens: impl.listens ? impl.listens.reduce((s, c) => s | bit(c), 0) : DEFAULT_LISTENS,
          makes: impl.makes ? bit(impl.makes) : 0, cd: new Float64Array(4), src: buildSource(id, build),
        };
        next.push(inst);
        inst.seq = seq++;
        this.callOn(t, inst);
        continue;
      }
      inst.seq = seq++;
      inst.src = buildSource(id, build);   // a keystone bought later turns a pairing's mechanic into its effect
      next.push(inst);
    }
    for (const gone of old.values()) this.callOff(t, gone);
    next.sort((a, b) => a.order - b.order || a.seq - b.seq);
    t.insts = next;
    t.hooks = emptyHooks();
    for (const i of next) for (const h of HOOK_NAMES) if (i.impl.hooks[h]) t.hooks[h].push(i);
    for (const h of HOOK_NAMES) {
      const by = (i: Inst) => i.impl.orders?.[h] ?? i.order;
      if (t.hooks[h].length > 1) t.hooks[h].sort((a, b) => by(a) - by(b) || a.seq - b.seq);
    }
    // a meter keeps its value across a new sheet unless the mechanic that last wrote it went off
    const on = new Set(next.map((i) => i.impl.id));
    if (!on.has(t.meterBy.spin)) t.spin = 0;
    if (!on.has(t.meterBy.focus)) t.focus = 0;
    if (!on.has(t.meterBy.lock)) t.lock = 0;
    if (!on.has(t.meterBy.charge)) t.charge = 0;
    if (!on.has(t.meterBy.pips)) { t.pips = 0; t.pipsMax = 0; }
  }
  private callOn(t: Tw, i: Inst): void { const f = i.impl.hooks.on; if (f) { this.ctx.bind(t, i, 0, 0, 1); f(this.ctx); } }
  private callOff(t: Tw, i: Inst): void {
    for (const z of this.fields) if (z.owner === t && z.inst === i) z.until = -1;
    for (const l of this.links) if (l.owner === t && l.inst === i) l.until = -1;
    const f = i.impl.hooks.off; if (f) { this.ctx.bind(t, i, 0, 0, 1); f(this.ctx); }
  }

  /** Experience gained this tick becomes levels (the build is replaced only when the level changes). */
  private settleXp(t: Tw, mult: number): void {
    if (t.xpGain <= 0) return;
    const gain = t.xpGain * mult;
    t.xpGain = 0;
    if (t.level >= RULES.levelCap) return;
    if (this.tm && t.tm) this.tm.xpSettled(t.tm, gain);
    t.xp += gain;
    t.xpShown += gain;
    let lv = t.level;
    while (lv < RULES.levelCap && t.xp >= RULES.xpToNext(lv)) t.xp -= RULES.xpToNext(lv++);
    if (lv >= RULES.levelCap) t.xp = 0;
    if (this.time - t.xpEvtAt >= 0.25 && t.xpShown > 0) {
      const ev = this.emit('xp', t.x, t.y);
      if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.amount = t.xpShown; }
      t.xpShown = 0; t.xpEvtAt = this.time;
    }
    if (lv !== t.level) {
      const from = t.level;
      this.takeSheet(t, { ...t.build, level: lv, xp: t.xp });
      for (let l = from + 1; l <= lv; l++) {
        const ev = this.emit('levelUp', t.x, t.y);
        if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.amount = l; if (elementPointsAt(l) > elementPointsAt(l - 1)) ev.name = 'elementPoint'; }
        if (this.tm && t.tm) this.tm.level(t.tm, l, this.time, this.wave);
      }
    } else t.build = { ...t.build, xp: t.xp }; // phase 2: only at commands and levels (allocation)
  }

  /** Every tower's experience of this tick, with the catch-up for towers far below the highest other tower. */
  private settleAll(): void {
    let top = 0, second = 0, nTop = 0;
    for (const t of this.towers) {
      if (t.level > top) { second = top; top = t.level; nTop = 1; }
      else if (t.level === top) nTop++;
      else if (t.level > second) second = t.level;
    }
    for (const t of this.towers) {
      if (t.xpGain <= 0) continue;
      const ref = t.level === top && nTop === 1 ? second : top;
      this.settleXp(t, catchUp(ref - t.level));
    }
  }

  /** A wave was cleared: its shared experience goes in equal parts to the towers that fought in it. */
  private payPool(r: WaveRun): void {
    const pool = r.pool ?? 0, ids = r.fought;
    if (!(pool > 0) || !ids || ids.length === 0) return;
    let n = 0;
    for (const id of ids) if (this.byId.has(id)) n++;
    if (n === 0) return;
    for (const id of ids) { const t = this.byId.get(id); if (t) { t.xpGain += pool / n; if (this.tm && t.tm) this.tm.xp(t.tm, XS.pool, pool / n); } }
    r.pool = 0;
  }

  /* ---------------------------------------------------------------- waves */

  private countdownFull = 1;

  private sendWave(): void {
    const save = this.snapshot();
    this.wave++;
    const def = this.waveDef(this.wave);
    this.runs.push({ def, i: 0, t: 0, left: def.spawns.length, cleared: false, save, start: this.time });
    if (this.tm) this.tm.waveSent(this.wave, this.time);
    for (const t of this.towers) { t.dmgXpWave = 0; t.assistWave = 0; }
    const last = def.spawns.length ? def.spawns[def.spawns.length - 1].t : 0;
    this.nextWaveIn = this.countdownFull = last + WAVE_GAP;
    const ev = this.emit('waveStart', BOARD_COLS / 2, 0);
    if (ev) { ev.amount = this.wave; ev.name = def.kind; }
    this.updateCanCall();
  }

  private updateCanCall(): void {
    let spawning = 0;
    for (const r of this.runs) if (r.i < r.def.spawns.length) spawning++;
    this.canCall = !this.over && !this.holding() && (!this.started || (spawning < MAX_SPAWNING && this.enemies.length < MAX_LIVE_CALL));
    // the early-call bonus as callWave() would pay it now: the next wave's gold x CALL_BONUS x the share of the
    // countdown still to run
    const cb = this.callBonus;
    const live = this.started && !this.over;
    const max = live ? this.nextWave().gold * CALL_BONUS : 0;
    const full = Math.max(1e-9, this.countdownFull);
    const frac = Math.max(0, Math.min(1, this.nextWaveIn / full));
    cb.ok = this.canCall;
    cb.max = Math.round(max);
    cb.gold = live && this.canCall ? Math.round(max * frac) : 0;
    cb.perSecond = live && this.canCall && frac > 0 ? max / full : 0;
  }

  private spawnStep(dt: number): void {
    // OFFSPRING.reserve places of HARD_CAP are kept free for offspring
    const cap = HARD_CAP - OFFSPRING.reserve;
    for (const run of this.runs) {
      const sp = run.def.spawns;
      run.t += dt;
      while (run.i < sp.length && sp[run.i].t <= run.t && this.enemies.length < cap) {
        const s = sp[run.i];
        const e = this.spawnEnemy(run, s, false, run.def.wave);
        if (s.boss) { run.boss = e.id; run.bossEn = e; run.guards = 0; }
        else if (s.guard && run.bossEn) {
          // the boss's guard: tied to it, walking in a formation around it (GUARD_SLOTS tiles ahead or behind)
          e.guardOf = run.boss!; e.guardBoss = run.bossEn; e.guardSlot = GUARD_SLOTS[(run.guards ?? 0) % GUARD_SLOTS.length];
          run.guards = (run.guards ?? 0) + 1;
        }
        run.i++;
      }
    }
  }

  /** One enemy from a schedule entry: data, tier and modifiers composed, abilities set (runtime). */
  private spawnEnemy(run: WaveRun | null, s: Spawn, plain: boolean, wave: number): En {
    const def = ENEMIES[s.id] ?? ENEMIES.grunt;
    const c = compose(def, s.tier, s.mods);
    const e = this.enPool.pop() ?? new En();
    const boss = def.family === 'boss';
    e.id = this.nextId++; e.alive = true; e.wave = wave; e.run = run;
    e.arch = def.id; e.family = def.family; e.edef = def; e.tier = s.tier; e.mods = c.mods; e.child = def.family === 'offspring';
    e.kind = (def.art in KIND_TO_ENEMY ? def.art : 'mite') as EnemyKind;
    e.rank = boss ? 'boss' : e.tier === 'champion' ? 'champion' : e.tier === 'elite' ? 'elite' : 'normal';
    let hp = s.hp * this.difficulty, gold = s.gold, xp = s.xp, spd = 1;
    if (e.tier === 'normal' && !boss && !plain) {
      hp *= 1 - SPREAD.hp / 2 + SPREAD.hp * this.rng.next();
      spd = 1 - SPREAD.speed / 2 + SPREAD.speed * this.rng.next();
    }
    e.hp = e.maxHp = hp; e.gold = gold; e.xpWorth = xp;
    e.tough = boss || hp >= TOUGH * this.gruntOf(wave);
    e.armourHits = c.armour; e.armorUnit = refHit(wave); e.armor = c.armour * e.armorUnit;
    e.maxShield = e.shield = c.shield * hp; e.shieldDown = false;
    e.ownRepair = c.repair; e.statusTime = c.statusTime; e.slowPower = c.slowPower;
    e.r = def.radius * (TIERS[e.tier]?.size ?? 1);
    const ws = run ? run.def.speedScale : speedScale(wave);
    e.speed = e.baseSpeed = c.speed * GRUNT_SPEED * ws * spd;
    const laneW = Math.max(0, 0.4 - e.r);
    e.off = (this.rng.next() * 2 - 1) * laneW;
    e.d = 0; e.walk = 0; e.status = 0; e.charge = 0; e.lock = 0; e.flash = 0; e.disruptUntil = -1; e.disrupted = 0;
    e.stunUntil = 0; e.immuneUntil = 0; e.slow = 0; e.slowUntil = 0; e.pushed = 0; e.pushAt = -99; e.shieldAt = -99;
    e.healT = 0; e.healedAt = -99; e.lastTower = -1;
    e.hidden = 0; e.cloakNext = Infinity; e.cloakIn = Infinity; e.warnUntil = -1; e.protGets = 0; e.protUntil = -1; e.protectFrom = -1;
    e.repT.fill(-99); e.repA.fill(0); e.repH.fill(0); e.repairedAt = -99; e.repairRate = 0; e.repair = 0; e.repTick = 0;
    e.phase = 0; e.phaseFloor = 1; e.staggerUntil = -1; e.nextPhaseAt = 0;
    e.staggerMul = 0.5; e.shieldDelay = SHIELD.delay; e.shieldRegen = SHIELD.regen; e.takes = 0; e.bossMul = 1; e.cycle = -1; e.cycleNext = Infinity; e.changeIn = Infinity;
    e.bornAt = this.time; e.easeFrom = -1; e.guardOf = -1; e.guardBoss = null; e.guardSlot = 0; e.vNow = e.speed; e.childXp = 0; e.riderXp = 0;
    e.tKey.fill(-1); e.burns.length = 0; e.aTw.fill(-1);
    if (e.el) e.el.clear();
    this.ln.at(0, e.off, this.pt);
    e.x = this.pt.x; e.y = this.pt.y; e.hx = this.pt.hx; e.hy = this.pt.hy;
    this.enemies.push(e);
    e.listed = true;
    // abilities (archetype and modifiers; a boss: its first phase's too)
    const list: AbilitySpec[] = [...c.abilities];
    if (boss) {
      const bd = def as BossDef;
      const ph = bd.phases[0];
      e.staggerMul = Math.max(0, Math.min(1, bd.staggerSpeed ?? 0.5));
      if (bd.cycle && bd.cycle.steps.length) { e.cycle = 0; e.cycleNext = this.time + Math.max(0.1, bd.cycle.steps[0].seconds); }
      this.applyPhase(e, ph, true);
      if (ph.abilities && !def.stub) list.push(...ph.abilities);
      e.nextPhaseAt = (def as BossDef).phases[1]?.at ?? 0;
    }
    this.rt.setAbilities(e, list, true);
    // a parent's experience: it keeps 2/3, its offspring (all it can release) share 1/3 (the brief)
    const kids = this.rt.left(e);
    e.offspringLeft = kids;
    if (kids > 0) { e.childXp = (xp * OFFSPRING.xpShare) / kids; e.xpWorth = xp * (1 - OFFSPRING.xpShare); }
    e.xpPerHp = (e.xpWorth * (1 - KILL_XP) * (1 - SHARED)) / Math.max(1e-9, hp + e.maxShield);
    if (e.rank === 'champion' || e.rank === 'boss') {
      const ev = this.emit('bossSpawn', e.x, e.y);
      if (ev) { ev.enemy = e.id; ev.amount = wave; ev.name = e.rank; }
    }
    if (this.tm) this.tm.spawn(e.id, e.arch, wave, s.threat ?? 0, s.reserve ?? 0, kids, e.child);
    return e;
  }

  /** An offspring from the runtime's queue: at or behind its parent, easing in from the parent's speed. */
  private spawnChild(p: ChildSpec): En {
    const e = this.spawnEnemy(p.run as WaveRun | null, { t: 0, id: p.id, tier: 'normal', mods: 0, hp: p.hp / this.difficulty, gold: 0, xp: p.xp }, true, p.wave);
    e.d = p.d; e.off = p.off; e.pushed = p.pushed;
    e.easeFrom = Math.max(0, Math.min(p.v, e.speed * 3));
    e.vNow = e.easeFrom;
    this.ln.at(e.d, e.off, this.pt);
    e.x = this.pt.x; e.y = this.pt.y; e.hx = this.pt.hx; e.hy = this.pt.hy;
    if (e.run) e.run.left++;
    if (this.tm) this.tm.offspring(e.id, p.parent);
    const ev = this.emit('offspring', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.x1 = p.px; ev.y1 = p.py; ev.amount = p.parent; ev.name = e.arch; }
    return e;
  }

  /** A boss's numbers: its own, then its health phase's, then its cycle step's (each field, where given, wins). */
  private applyPhase(e: En, ph: BossPhase, change: boolean): void {
    const def = e.edef as BossDef;
    const c = compose(def, e.tier, e.mods);
    const st: Partial<BossCycleStep> = e.cycle >= 0 && def.cycle ? def.cycle.steps[e.cycle] : {};
    const pick = <K extends keyof BossCycleStep>(k: K): BossCycleStep[K] | undefined => (st[k] !== undefined ? st[k] : (ph as unknown as Partial<BossCycleStep>)[k]);
    e.armourHits = Math.min(ARMOUR_CAP, pick('armour') ?? c.armour); e.armor = e.armourHits * e.armorUnit;
    const sh = pick('shield') ?? c.shield;
    const max = sh * e.maxHp;
    if (change || max < e.maxShield) e.shield = max;
    e.maxShield = max; e.shieldDown = false;
    e.shieldDelay = pick('shieldDelay') ?? SHIELD.delay; e.shieldRegen = pick('shieldRegen') ?? SHIELD.regen;
    e.ownRepair = pick('repair') ?? c.repair;
    e.bossProtect = Math.min(PROTECT_CAP, pick('protect') ?? 0);
    e.takes = Math.max(0, pick('takes') ?? 0);
    const sp = pick('speed');
    e.speed = sp !== undefined ? sp * GRUNT_SPEED * (e.run ? e.run.def.speedScale : speedScale(e.wave)) : e.baseSpeed;
  }

  /** Bosses with a cycle by time: the next step when its time has come (an event 'phase' with the step's name). */
  private cycleStep(): void {
    for (const e of this.enemies) {
      if (!e.alive || e.cycle < 0) continue;
      const cy = (e.edef as BossDef).cycle!;
      if (this.time >= e.cycleNext - cy.warn) e.warnUntil = Math.max(e.warnUntil, e.cycleNext);
      if (this.time < e.cycleNext) continue;
      e.cycle = (e.cycle + 1) % cy.steps.length;
      e.cycleNext += Math.max(0.1, cy.steps[e.cycle].seconds);
      this.applyPhase(e, (e.edef as BossDef).phases[e.phase], true);
      const st = cy.steps[e.cycle];
      const ev = this.emit('phase', e.x, e.y);
      if (ev) { ev.enemy = e.id; ev.amount = e.cycle; ev.name = st.name; ev.r = 1; }
    }
  }

  /** A boss crossed into phase k (runtime.phases): new numbers and abilities, the stagger, the 'phase' event. */
  private onPhase(e: En, k: number): void {
    const def = e.edef as BossDef;
    const ph = def.phases[k];
    this.applyPhase(e, ph, true);
    if (!def.stub) this.rt.setAbilities(e, [...compose(def, e.tier, e.mods).abilities, ...(ph.abilities ?? [])], true, true);
    e.staggerUntil = this.time + def.stagger;
    e.nextPhaseAt = def.phases[k + 1]?.at ?? 0;
    const ev = this.emit('phase', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.amount = k; ev.name = ph.name; }
  }

  /* ---------------------------------------------------------------- the loop */

  frame(realSeconds: number): number {
    if (this.paused || this.over || !(realSeconds > 0)) return 0;
    this.acc += realSeconds * this.speed;
    let n = Math.floor(this.acc / TICK);
    if (n > LIMITS.ticksPerFrame) { n = LIMITS.ticksPerFrame; this.acc = 0; } else this.acc -= n * TICK;
    for (let i = 0; i < n && !this.over; i++) this.step();
    return n;
  }

  step(): void {
    const tm = this.tm;
    if (!tm) { this.tickOnce(); return; }
    if (this.over) return;
    tm.tickBegin();
    this.tickOnce();
    if (tm.full) this.tmSample(tm);
    let fields = 0;
    for (const z of this.fields) if (z.alive) fields++;
    for (const l of this.links) if (l.alive) fields++;
    const w = this.el.waiting;
    tm.tickEnd(TICK, this.enemies.length, this.projectiles.length, fields, this.el.zones.length, this.delayed.length, w.enemy + w.tower + w.deaths, this.rt.waiting);
  }

  private readonly tmRange: number[] = [];
  /** FULL telemetry, after a tick: statuses alive; every SAMPLE_TICKS ticks the enemies inside some tower's range;
   *  every GROUP_TICKS ticks the enemies within GROUP_RADIUS of each enemy. Reads only. */
  private tmSample(tm: TelemetryRecorder): void {
    let statuses = 0;
    const SM = ST_STUNNED | ST_SLOWED | ST_BURNING | ST_MARKED | ST_EXPOSED | ST_SHREDDED | ST_FROZEN;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      let s = e.status & SM, m = e.el ? e.el.mask : 0;
      while (s) { s &= s - 1; statuses++; }
      while (m) { m &= m - 1; statuses++; }
    }
    tm.statusesAlive(statuses);
    if (this.tick % SAMPLE_TICKS === 0) {
      const dt = SAMPLE_TICKS * TICK;
      const T = this.towers, n = this.tmRange;
      n.length = T.length; n.fill(0);
      for (const e of this.enemies) {
        if (!e.alive) continue;
        let any = false;
        for (let i = 0; i < T.length; i++) if (this.inReach(T[i], e, T[i].rangeTiles)) { any = true; n[i]++; }
        if (any) tm.inRange(e.arch, dt);
      }
      for (let i = 0; i < T.length; i++) { const r = T[i].tm; if (r) tm.towerInRange(r, n[i], dt); }
    }
    if (this.tick % GROUP_TICKS === 0) {
      let n = 0, sum = 0, max = 0;
      const r2 = GROUP_RADIUS * GROUP_RADIUS;
      for (const e of this.enemies) {
        if (!e.alive) continue;
        n++;
        let k = 0;
        for (const o of this.enemies) if (o !== e && o.alive) { const dx = o.x - e.x, dy = o.y - e.y; if (dx * dx + dy * dy <= r2) k++; }
        sum += k; if (k > max) max = k;
      }
      if (n > 0) tm.grouping(n, sum, max);
    }
  }

  /** One tick (step() without the telemetry around it). */
  private tickOnce(): void {
    if (this.over) return;
    const dt = TICK;
    this.time += dt;
    this.tick++;
    this.hitEvents = 0;
    this.actionsThisTick = 0;
    if (this.started && !this.holding() && !(this.lastWave > 0 && this.wave >= this.lastWave)) {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) {
        const nextCount = this.waveDef(this.wave + 1).spawns.length;
        if (this.enemies.length > Math.max(ROAD.min, ROAD.share * nextCount)) this.nextWaveIn = 0;
        else this.sendWave();
      }
    }
    this.spawnStep(dt);
    this.cycleStep();   // boss cycles by time first, so EnemyView.changeIn and the warning read the new step this tick
    this.moveEnemies(dt);
    if (this.over) return;
    this.el.moveStep();
    this.bucket();
    this.rt.step(this.enemies, dt);
    this.dotStep();
    this.el.statusStep();
    for (const t of this.towers) this.towerStep(t, dt);
    this.projectileStep(dt);
    this.zoneStep(dt);
    this.linkStep(dt);
    this.runActions();
    this.el.step();
    this.rt.release();   // offspring appear after the tick's actions: the blast that killed a parent never hits them
    this.sweep();
    this.refreshBar();
    this.settleAll();
    this.updateCanCall();
  }

  private moveEnemies(dt: number): void {
    const time = this.time;
    const fdec = dt / 0.12;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - fdec);
      if (e.maxShield > 0 && e.shield < e.maxShield && time - e.shieldAt > e.shieldDelay && time >= e.disruptUntil) {
        if (e.shieldDown || e.shield <= 0) {
          e.shieldDown = false;
          const ev = this.emit('shieldUp', e.x, e.y);
          if (ev) { ev.enemy = e.id; ev.name = e.arch; }
        }
        const sh0 = e.shield;
        e.shield = Math.min(e.maxShield, e.shield + e.maxShield * e.shieldRegen * dt * (e.el ? this.el.regenMul(e) : 1));
        if (this.tm) this.tmShield(this.tm, e, sh0, dt);
      }
      // its own speed: an offspring eases in from its parent's speed; a staggered boss walks at half speed
      let own = e.speed;
      if (e.easeFrom >= 0) {
        const f = (time - e.bornAt) / OFFSPRING.ease;
        if (f >= 1) e.easeFrom = -1; else own = e.easeFrom + (e.speed - e.easeFrom) * f;
      }
      if (time < e.staggerUntil) own *= e.staggerMul;
      let v = 0;
      if (time >= e.stunUntil) v = own * (time < e.slowUntil ? 1 - e.slow : 1);
      // a boss's guard walks at the boss's pace while it lives: never past its place in the formation (it catches
      // up at no more than its own speed, slows and stuns included); after the boss dies it goes its own way
      const gb = e.guardBoss;
      if (gb) {
        if (gb.alive && gb.id === e.guardOf) v = Math.min(v, Math.max(0, (gb.d + e.guardSlot - e.d) / dt));
        else e.guardBoss = null;
      }
      if (this.tm) this.tm.movement(e.arch, time >= e.stunUntil && time < e.slowUntil ? own * e.slow * dt : 0, time < e.stunUntil ? own * dt : 0);
      e.vNow = v;
      e.d += v * dt;
      e.walk += v * dt;
      if (e.d >= this.ln.len) { this.leak(e); if (this.over) return; continue; }
      this.ln.at(e.d, e.off, this.pt);
      e.x = this.pt.x; e.y = this.pt.y; e.hx = this.pt.hx; e.hy = this.pt.hy;
      this.refreshStatus(e);
    }
  }

  private refreshStatus(e: En): void {
    const time = this.time;
    let s = 0;
    if (time < e.stunUntil) s |= ST_STUNNED;
    else if (time < e.immuneUntil) s |= ST_RESISTING;
    if (time < e.slowUntil) s |= ST_SLOWED;
    if (e.burns.length > 0) s |= ST_BURNING;
    if (time - e.pushAt < 0.15) s |= ST_PUSHED;
    if (e.shield > 0) s |= ST_SHIELDED;
    let charge = 0, lock = 0;
    for (let k = 0; k < MAX_TAGS; k++) {
      const key = e.tKey[k];
      if (key < 0) continue;
      if (time >= e.tUntil[k]) { e.tKey[k] = -1; continue; }
      const d = tagDefByKey(key);
      const role = d.role ?? 'none';
      if (role === 'mark') s |= ST_MARKED; else if (role === 'exposed') s |= ST_EXPOSED; else if (role === 'shred') s |= ST_SHREDDED;
      if (d.view) {
        const max = typeof d.max === 'number' ? d.max : d.max ? (this.tw(e.tSrc[k])?.sheet.stats[d.max] ?? 0) : 1;
        const f = max > 0 ? Math.min(1, e.tVal[k] / max) : 0;
        if (d.view === 'charge') charge = Math.max(charge, f); else lock = Math.max(lock, f);
      }
    }
    if (charge > 0) s |= ST_CHARGED;
    if (lock > 0) s |= ST_LOCKED;
    e.charge = charge; e.lock = lock;
    if (e.el) s |= this.el.bits(e, ST_ELEMENT, ST_FROZEN, ST_PULLED);
    if (e.hidden) s |= ST_HIDDEN;
    if (time < e.warnUntil) s |= ST_WARN;
    if (e.protGets > 0 && time < e.protUntil) s |= ST_PROTECTED; else e.protectFrom = -1;
    if (e.bossMul < 1) s |= ST_PROTECTED;   // a boss guarded by its module (the Overlord: half damage)
    if (time - e.repairedAt < 0.5) s |= ST_REPAIRING; else e.repairRate = 0;
    if (time < e.staggerUntil) s |= ST_STAGGERED | ST_WARN;
    if (time < e.disruptUntil) { s |= ST_DISRUPTED; e.disrupted = e.disruptUntil - time; } else e.disrupted = 0;
    // the screens' numbers (EnemyView): repair a second, cloak, offspring left
    e.repair = this.rt.repairNow(e);
    if (e.abN) { e.cloakIn = this.rt.cloakIn(e); e.offspringLeft = this.rt.left(e); }
    e.changeIn = Math.min(e.cloakIn, e.cycleNext - time);
    e.status = s | (e.status & ST_LINKED);
  }

  private leak(e: En): void {
    e.alive = false;
    if (e.run) e.run.left--;
    this.stats.leaked++;
    // the share of health it still has decides how much of its gate value it costs (LEAK)
    if (e.run) e.run.leaked = true;
    const left = Math.max(0, Math.min(1, (e.hp + e.shield) / Math.max(1e-9, e.maxHp + e.maxShield)));
    const cost = Math.max(0.1, Math.round(e.edef.gate * (LEAK.floor + (1 - LEAK.floor) * left) * 10) / 10);
    // FightOptions.noDefeat: the whole cost counts (the gate stays at 0 at worst) and the run goes on
    const lost = this.noDefeat ? cost : Math.min(this.gate, cost);
    if (this.tm) this.tm.leak(e.id, e.arch, e.wave, Math.max(0, e.hp), e.shield, lost, this.time - e.bornAt, e.walk);
    this.gate = Math.max(0, Math.round((this.gate - lost) * 10) / 10);
    const ev = this.emit('leak', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.amount = lost; }
    if (this.gate <= 0 && !this.noDefeat) {
      this.over = true; this.canCall = false; this.nextWaveIn = Infinity;
      const g = this.emit('gameOver', BOARD_COLS / 2, BOARD_ROWS / 2);
      if (g) g.amount = this.wave;
    }
  }

  /** The campaign holds after its last wave until the player chooses endless play. */
  private holding(): boolean { return this.wave >= this.campaign.last && !this.campaign.endless; }

  continueEndless(): Result {
    if (!this.campaign.won) return this.refuse('wave', 'Win the campaign first.');
    this.campaign.endless = true;
    if (this.runs.length === 0) this.nextWaveIn = Math.min(this.nextWaveIn, WAVE_GAP);
    this.updateCanCall();
    return { ok: true };
  }

  /** The boss bar: the boss on the lane (the strongest if more than one), refreshed every tick. */
  private refreshBar(): void {
    let best: En | null = null;
    for (const e of this.enemies) if (e.alive && e.family === 'boss' && (!best || e.hp > best.hp)) best = e;
    this.barOn = !!best;
    if (!best) return;
    const B = this.bar, def = best.edef as BossDef;
    if (B.enemy !== best.id) { B.thresholds = def.phases.map((p) => p.at); B.id = def.id as BossId; B.name = def.name; }
    B.enemy = best.id; B.tier = best.tier; B.hp = best.hp; B.maxHp = best.maxHp; B.shield = best.shield; B.maxShield = best.maxShield;
    B.phase = best.phase; B.phaseName = def.phases[best.phase]?.name ?? def.name; B.phaseLine = def.phases[best.phase]?.line ?? '';
    B.cycle = best.cycle; B.changeIn = best.cycleNext - this.time;
    if (best.cycle >= 0 && def.cycle) { B.phaseName = def.cycle.steps[best.cycle].name; B.phaseLine = def.cycle.steps[best.cycle].line; }
    B.staggered = this.time < best.staggerUntil;
    let g = 0;
    for (const e of this.enemies) if (e.alive && e.guardOf === best.id) g++;
    B.guards = g;
  }
  get bossBar(): BossBarView | null { return this.barOn ? this.bar : null; }

  enemyAt(x: number, y: number): EnemyView | null {
    let best: En | null = null, bd = Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.y - y);
      if (d <= e.r + 0.2 && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  private sweep(): void {
    const list = this.enemies;
    let i = 0;
    while (i < list.length) {
      const e = list[i];
      if (e.alive) { i++; continue; }
      list[i] = list[list.length - 1];
      list.pop();
      e.listed = false;
      this.enPool.push(e);
    }
    for (let k = this.runs.length - 1; k >= 0; k--) {
      const r = this.runs[k];
      if (r.i >= r.def.spawns.length && r.left <= 0) {
        if (!r.cleared) {
          r.cleared = true;
          this.payPool(r);
          const back = !r.leaked && !this.over ? Math.min(GATE - this.gate, GATE_REGEN) : 0;
          if (back > 0) this.gate += back;
          const ev = this.emit('waveClear', BOARD_COLS / 2, 1.4);
          if (ev) { ev.amount = r.def.wave; ev.r = back; }
          if (this.tm) this.tm.waveCleared(r.def.wave, this.time);
          if (r.def.wave === this.campaign.last && !this.campaign.won && !this.over) {
            this.campaign.won = true;
            const w = this.emit('campaignWon', BOARD_COLS / 2, BOARD_ROWS / 2);
            if (w) w.amount = r.def.wave;
          }
        }
        this.runs.splice(k, 1);
      }
    }
    for (let k = this.projectiles.length - 1; k >= 0; k--) {
      const p = this.projectiles[k];
      if (p.alive) continue;
      this.projectiles[k] = this.projectiles[this.projectiles.length - 1];
      this.projectiles.pop();
      this.pjPool.push(p);
    }
    for (let k = this.fields.length - 1; k >= 0; k--) if (!this.fields[k].alive) this.fields.splice(k, 1);
    for (let k = this.links.length - 1; k >= 0; k--) if (!this.links[k].alive) this.links.splice(k, 1);
  }

  /* ---------------------------------------------------------------- spatial queries (old game's buckets) */

  private bucket(): void {
    const start = this.bStart, pos = this.bPos;
    start.fill(0);
    this.moved = 0;
    const list = this.enemies;
    for (const e of list) {
      let ti = -1;
      if (e.alive && e.x >= 0 && e.y >= 0 && e.x < BOARD_COLS && e.y < BOARD_ROWS) { ti = (e.y | 0) * BOARD_COLS + (e.x | 0); start[ti + 1]++; }
      e.ti = ti;
    }
    this.offBoard.length = 0;
    for (const e of list) if (e.ti < 0 && e.alive) this.offBoard.push(e);
    for (let i = 0; i < NT; i++) { start[i + 1] += start[i]; pos[i] = start[i]; }
    if (this.bItems.length < list.length) this.bItems = new Array(list.length * 2);
    for (const e of list) if (e.ti >= 0) this.bItems[pos[e.ti]++] = e;
  }

  /** Alive enemies within r of (x, y) (plus their radius if pad), into the next ring buffer. Enemies outside
   *  the board (the lane's entry above row 0) are tested directly. */
  query(x: number, y: number, r: number, pad: boolean, exclude: En | null): En[] {
    const out = this.qRing[this.qi = (this.qi + 1) & 7];
    out.length = 0;
    const ext = r + (pad ? 0.45 : 0);
    const c0 = Math.max(0, Math.floor(x - ext)), c1 = Math.min(BOARD_COLS - 1, Math.floor(x + ext));
    const r0 = Math.max(0, Math.floor(y - ext)), r1 = Math.min(BOARD_ROWS - 1, Math.floor(y + ext));
    if (c0 <= c1) {
      const start = this.bStart, items = this.bItems;
      // the tiles of one row are contiguous in the buckets: one run per row, in the same order as tile by tile
      for (let rr = r0; rr <= r1; rr++) {
        for (let k = start[rr * BOARD_COLS + c0], end = start[rr * BOARD_COLS + c1 + 1]; k < end; k++) {
          const e = items[k];
          if (!e.alive || e === exclude) continue;
          const dx = e.x - x, dy = e.y - y, rad = pad ? r + e.r : r;
          if (dx * dx + dy * dy <= rad * rad) out.push(e);
        }
      }
    }
    if (y - ext < 0 || y + ext > BOARD_ROWS) {
      const off = this.offBoard;
      for (let k = 0; k < off.length; k++) {
        const e = off[k];
        if (!e.alive || e === exclude) continue;
        const dx = e.x - x, dy = e.y - y, rad = pad ? r + e.r : r;
        if (dx * dx + dy * dy <= rad * rad) out.push(e);
      }
    }
    return out;
  }

  /** Enemies within w (+ radius) of the segment, sorted along it. */
queryLine(x0: number, y0: number, x1: number, y1: number, w: number): En[] { return this.segment(x0, y0, x1, y1, w, false); }
  /** Enemies whose body the segment of a flying shot crosses (radius r), in order along it. */
  capsule(x0: number, y0: number, x1: number, y1: number, r: number): En[] { return this.segment(x0, y0, x1, y1, r, true); }

  /** Alive enemies within w (+ their radius) of the segment, sorted along it, from the buckets of its box.
   *  cap: the ends are round (a shot's path); otherwise the segment is cut square at both ends (a line). */
  private segment(x0: number, y0: number, x1: number, y1: number, w: number, cap: boolean): En[] {
    const out = this.qRing[this.qi = (this.qi + 1) & 7];
    out.length = 0;
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-9, ux = dx / L, uy = dy / L;
    const ext = w + 0.45;
    const c0 = Math.max(0, Math.floor(Math.min(x0, x1) - ext)), c1 = Math.min(BOARD_COLS - 1, Math.floor(Math.max(x0, x1) + ext));
    const r0 = Math.max(0, Math.floor(Math.min(y0, y1) - ext)), r1 = Math.min(BOARD_ROWS - 1, Math.floor(Math.max(y0, y1) + ext));
    if (c0 <= c1) {
      const start = this.bStart, items = this.bItems;
      // Only the tiles of the box that the band around the segment can reach are scanned (an enemy that passes the
      // test lies within w + 2 radii of it now, and its bucket position within `moved` of where it is now), in the
      // same row-major order: the result is the same as scanning the whole box, for less.
      const H = w + 2 * MAX_RADIUS + (this.moved > 0 ? this.moved + PUSH_SLACK : 0) + 1e-6;
      const ylo = Math.min(y0, y1), yhi = Math.max(y0, y1);
      for (let rr = r0; rr <= r1; rr++) {
        let a = c0, b = c1;
        const lo = rr - H, hi = rr + 1 + H;
        if (yhi < lo || ylo > hi) continue;
        if (dy !== 0) {
          // the part of the segment whose y is within [lo, hi], and its x range
          let t0 = (lo - y0) / dy, t1 = (hi - y0) / dy;
          if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
          t0 = Math.max(0, t0); t1 = Math.min(1, t1);
          const xa = x0 + dx * t0, xb = x0 + dx * t1;
          a = Math.max(c0, Math.floor(Math.min(xa, xb) - H)); b = Math.min(c1, Math.floor(Math.max(xa, xb) + H));
          if (a > b) continue;
        }
        for (let k = start[rr * BOARD_COLS + a], end = start[rr * BOARD_COLS + b + 1]; k < end; k++) this.segTest(out, items[k], x0, y0, x1, y1, ux, uy, L, w, cap);
      }
    }
    if (Math.min(y0, y1) - ext < 0 || Math.max(y0, y1) + ext > BOARD_ROWS) {
      const off = this.offBoard;
      for (let k = 0; k < off.length; k++) this.segTest(out, off[k], x0, y0, x1, y1, ux, uy, L, w, cap);
    }
    return out;
  }
  /** capsule() for one enemy: [e] if capsule(x0, y0, x1, y1, r) would contain it, else []. It stands where the
   *  capsule query would look for it (its bucket in the query's box, or off the board when the query looks
   *  there) and passes the same test. */
  private capsuleOne(e: En | null, x0: number, y0: number, x1: number, y1: number, r: number): En[] {
    const out = this.oneBuf;
    out.length = 0;
    if (!e || !e.alive) return out;
    const ext = r + 0.45;
    let looked: boolean;
    if (e.ti >= 0) {
      const c = e.ti % BOARD_COLS, rr = (e.ti - c) / BOARD_COLS;
      const c0 = Math.max(0, Math.floor(Math.min(x0, x1) - ext)), c1 = Math.min(BOARD_COLS - 1, Math.floor(Math.max(x0, x1) + ext));
      const r0 = Math.max(0, Math.floor(Math.min(y0, y1) - ext)), r1 = Math.min(BOARD_ROWS - 1, Math.floor(Math.max(y0, y1) + ext));
      looked = c >= c0 && c <= c1 && rr >= r0 && rr <= r1;
    } else looked = Math.min(y0, y1) - ext < 0 || Math.max(y0, y1) + ext > BOARD_ROWS;
    if (!looked) return out;
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1e-9;
    this.segTest(out, e, x0, y0, x1, y1, dx / L, dy / L, L, r, true);
    return out;
  }
  private readonly oneBuf: En[] = [];
  /** One enemy against a segment (see segment): kept in order along it by insertion. */
  private segTest(out: En[], e: En, x0: number, y0: number, x1: number, y1: number, ux: number, uy: number, L: number, w: number, cap: boolean): void {
    if (!e.alive) return;
    const ox = e.x - x0, oy = e.y - y0, a = ox * ux + oy * uy, rr = w + e.r;
    if (cap ? a < -rr || a > L + rr : a < 0 || a > L + e.r) return;
    const perp = ox * uy - oy * ux;
    if (Math.abs(perp) > rr) return;
    if (cap && (a < 0 || a > L)) { const ex = a < 0 ? ox : e.x - x1, ey = a < 0 ? oy : e.y - y1; if (ex * ex + ey * ey > rr * rr) return; }
    const A = this.segA;
    let j = out.length;
    out.push(e);
    while (j > 0 && A[j - 1] > a) { A[j] = A[j - 1]; out[j] = out[j - 1]; j--; }
    A[j] = a; out[j] = e;
  }
  private readonly segA = new Float64Array(2048);
  /** The furthest any enemy was pushed since the buckets were made (its bucket is where it stood then). */
  private moved = 0;
  /** Scratch copies of a query's result for loops whose hits may run further queries (none of these nest). */
  private readonly lobLine: En[] = [];
  private readonly blastHits: En[] = [];
  private readonly chainLine: En[] = [];
  private readonly zoneHits: En[] = [];
  private readonly offBoard: En[] = [];

  /* ---------------------------------------------------------------- towers */

  /** The tower's current target if it still exists (enemy objects are reused: the id must match). */
  private cur(t: Tw): En | null { const g = t.tgt; return g && g.alive && g.id === t.target ? g : null; }
  private inReach(t: Tw, e: En | null, range: number): boolean {
    if (!e) return false;
    const dx = e.x - t.x, dy = e.y - t.y, r = range + e.r;
    return dx * dx + dy * dy <= r * r;
  }

  private towerStep(t: Tw, dt: number): void {
    t.actionsThisTick = 0; t.launchesThisTick = 0;
    this.newRoot();
    if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt / 0.15);
    // 1. tick hooks; 2. target (its range is last tick's live range); 3. live modifiers, gathered AFTER the
    // target is known so the first shot at a new target carries that target's bonuses; 4. fire
    for (const i of t.hooks.tick) { this.ctx.bind(t, i, 0, 0, 1); i.impl.hooks.tick!(this.ctx); }
    const live = t.live;
    const prev = this.cur(t);
    if (this.time < t.pausedUntil) { this.setTarget(t, prev, null, 'switched'); this.idle(t, dt); if (this.tm && t.tm) this.tm.towerTick(t.tm, 3); return; }
    // 3. target: aim hooks, else hold, else the targeting mode (thickest is re-judged 4 times a second)
    const range = t.rangeTiles;
    let next: En | null = null;
    let opinion = false;
    for (const i of t.hooks.aim) {
      this.ctx.bind(t, i, 0, 0, 1);
      const r = i.impl.hooks.aim!(this.ctx, prev);
      // an aim hook's choice that is hidden is ignored: nothing aims at a hidden enemy (the mode decides)
      if (r !== undefined && !(r && (r as En).hidden)) { next = r && r.alive ? r as En : null; opinion = true; break; }
    }
    if (!opinion) {
      // a valid target is kept between re-judgements (4 a second); hold keeps it until it dies, leaves or hides
      // (First is judged every tick: it is stable, cheap and the default)
      const valid = this.inReach(t, prev, range) && !prev!.hidden;
      const keep = valid && (t.hold || (t.targeting !== 'first' && this.time < t.pickAt));
      next = keep ? prev : this.pick(t, range);
      // sustained focus (the owner's enemy specification, section 7: "Target switching should account for attack
      // charge-up, projectile travel time and sustained-focus mechanics"): a tower that builds focus or Lock is not
      // driven off a valid target by its OWN damage. On Strongest the target is judged by its full strength, so only
      // an enemy stronger than that takes over; on Shielded it is kept while its shield is up, unless a shield larger
      // than its full shield arrives. (Before, a Beam on Strongest left its target 4 times a second for the equal
      // enemy beside it, and never built focus.)
      if (!keep && valid && next && next !== prev && (t.focus > 0 || t.lock > 0)) {
        const m = t.targeting;
        if (m === 'strong' ? next.hp + next.shield <= prev!.maxHp + prev!.maxShield
          : m === 'shielded' && prev!.shield > 0 && next.shield <= prev!.maxShield) next = prev;
      }
      if (!keep) t.pickAt = this.time + REJUDGE;
    }
    if (next !== prev || (t.tgt !== null && !prev)) {
      const why: RetargetReason = t.tgt && !prev ? 'died' : prev && !this.inReach(t, prev, range) ? 'left' : 'switched';
      this.setTarget(t, prev, next, why);
    }
    live.damage = 1; live.rate = 1; live.range = 1; live.crit = 0; live.critMult = 0; live.armorIgnore = 0;
    for (const i of t.hooks.modify) { this.ctx.bind(t, i, 0, 0, 1); i.impl.hooks.modify!(this.ctx, live); }
    if (!next) { this.idle(t, dt); if (this.tm && t.tm) this.tm.towerTick(t.tm, 2); return; }
    const run = next.run;
    if (run && t.foughtRun !== run) {
      t.foughtRun = run;
      const ids = run.fought ?? (run.fought = []);
      if (!ids.includes(t.id)) ids.push(t.id);
    }
    // wind-up: after a pause (no target for WINDUP_PAUSE s) the first shot waits windUp seconds
    if (t.idleAt >= 0) {
      const wu = t.sheet.stats.windUp ?? 0;
      if (wu > 0 && this.time - t.idleAt >= WINDUP_PAUSE) { t.windUntil = this.time + wu; t.cd = Math.max(t.cd, wu); }
      t.idleAt = -1;
    }
    t.activity = this.time < t.windUntil ? 'charging' : 'firing';
    t.angle = Math.atan2(next.y - t.y, next.x - t.x);
    // 4. fire at the live rate (capped)
    const s = t.sheet.stats;
    // the gun's rhythm band (src/rpg/model/band.ts, GUNS): the live rate is clamped to it, the rest becomes damage
    const rhythm = liveRhythm(s, live.rate);
    live.damage *= rhythm.damage;
    const rate = Math.min(CAPS.rate, Math.max(0.1, rhythm.rate));
    t.cd -= dt;
    let shots = 0;
    while (t.cd <= 0 && shots < 2) {
      t.cd += 1 / rate;
      shots++;
      this.fire(t, next, 'attack', 1, ATTACK_BIT, 0, null);
    }
    if (t.cd < -1) t.cd = 0;
    if (this.tm && t.tm) this.tm.towerTick(t.tm, t.activity === 'charging' ? 1 : 0);
  }

  private setTarget(t: Tw, prev: En | null, next: En | null, why: RetargetReason): void {
    const had = t.tgt !== null;
    if (this.tm && t.tm && t.tgt !== next) this.tm.target(t.tm, had, next !== null);
    t.tgt = next;
    t.target = next ? next.id : -1;
    if ((had || next) && prev !== next) for (const i of t.hooks.retarget) { this.ctx.bind(t, i, 0, 0, 1); i.impl.hooks.retarget!(this.ctx, prev, next, why); }
  }
  private idle(t: Tw, dt: number): void {
    t.activity = 'idle';
    if (t.idleAt < 0) t.idleAt = this.time;
    t.cd = Math.max(0, t.cd - dt);
    if (t.beamLink) { t.beamLink.until = -1; t.beamLink = null; }
  }

  /** Default targeting: the tower's mode among enemies in range (never a hidden one). */
  private pick(t: Tw, range: number): En | null {
    const mode = t.targeting;
    if (mode !== 'thickest') return this.pickPlain(t, range, mode);
    const list = this.query(t.x, t.y, range, true, null);
    let best: En | null = null, score = -Infinity;
    const m = Math.min(48, list.length);
    for (let i = 0; i < m; i++) {
      const e = list[i];
      if (e.hidden) continue;
      let n = 0;
      for (let j = 0; j < m; j++) { const o = list[j], dx = o.x - e.x, dy = o.y - e.y; if (dx * dx + dy * dy <= 1) n++; }
      const v = n + e.d * 1e-3;
      if (v > score) { score = v; best = e; }
    }
    return best;
  }
  /** pick() for the plain modes without building the query's list: the candidates in the query's order, the first
   *  best wins (enemies/core/targeting.ts scoreFor). */
  private pickPlain(t: Tw, range: number, mode: TargetMode): En | null {
    let best: En | null = null, score = -Infinity;
    const x = t.x, y = t.y, ext = range + 0.45;
    const c0 = Math.max(0, Math.floor(x - ext)), c1 = Math.min(BOARD_COLS - 1, Math.floor(x + ext));
    const r0 = Math.max(0, Math.floor(y - ext)), r1 = Math.min(BOARD_ROWS - 1, Math.floor(y + ext));
    const start = this.bStart, items = this.bItems, off = this.offBoard;
    const offToo = y - ext < 0 || y + ext > BOARD_ROWS;
    for (let rr = c0 <= c1 ? r0 : r1 + 1; rr <= r1 + (offToo ? 1 : 0); rr++) {
      const fromOff = rr > r1;
      const k0 = fromOff ? 0 : start[rr * BOARD_COLS + c0], k1 = fromOff ? off.length : start[rr * BOARD_COLS + c1 + 1];
      for (let k = k0; k < k1; k++) {
        const e = fromOff ? off[k] : items[k];
        if (!e.alive || e.hidden) continue;
        const dx = e.x - x, dy = e.y - y, rad = range + e.r;
        if (dx * dx + dy * dy > rad * rad) continue;
        const v = mode === 'first' ? e.d : scoreFor(mode, e, t);
        if (v > score) { score = v; best = e; }
      }
    }
    return best;
  }

  /** Builds and launches one attack (the tower's own, or a repeat). */
  private fire(t: Tw, target: En, cause: Cause, damageMul: number, lineage: number, depth: number, from: Action | null, atPlace = false): void {
    const s = t.sheet.stats, live = t.live;
    const delivery = DELIVERY[t.weapon];
    const shot = this.scratchShot.reset();
    shot.tower = t.id; shot.delivery = delivery; shot.kind = SHOT_KIND[delivery]; shot.cause = cause;
    shot.target = atPlace ? null : target; shot.tx = target.x; shot.ty = target.y;
    // a continuous weapon: damage is per second, the (live, capped) fire rate is only the tick rate
    const perTick = delivery === 'beam' ? Math.min(CAPS.rate, Math.max(0.1, (s.rate ?? 10) * live.rate)) : 1;
    shot.damage = ((s.damage ?? 0) * live.damage * damageMul) / perTick;
    shot.packets = Math.max(1, perTick * BEAM_PACKET);
    shot.crit = Math.min(CAPS.crit, (s.crit ?? 0) / 100 + live.crit);
    shot.critMult = (s.critMult ?? 2) + live.critMult;
    shot.armorIgnore = live.armorIgnore;
    shot.speed = delivery === 'projectile' ? PROJECTILES.bulletSpeed : delivery === 'homing' ? units(s['missile.speed'] ?? 16) : 0;
    shot.homing = delivery === 'homing';
    shot.lineage = lineage; shot.depth = depth;
    if (from) {
      shot.flags0 |= from.shot.flags0; shot.flags1 |= from.shot.flags1;
      if (from.shot.look) shot.look = from.shot.look;
      if (from.inst) { shot.src = from.inst.src; shot.mech = from.inst.impl.id; }
    }
    t.shots++;
    shot.index = t.shots;
    shot.root = this.newRoot();
    for (const i of t.hooks.fire) {
      if (!this.eligible(i, cause, lineage, depth, t)) continue;
      this.ctx.bind(t, i, lineage, depth, PROC[cause]);
      i.impl.hooks.fire!(this.ctx, shot);
      if (shot.cancel) { t.activity = 'charging'; if (this.tm && t.tm) this.tm.cancelled(t.tm); return; }
    }
    t.recoil = 1;
    if (this.tm && t.tm) this.tm.fired(t.tm, cause);
    if (t.elem) this.el.attack(t, shot.tx, shot.ty, target);
    const ev = this.emit('fire', t.x, t.y);
    if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.x1 = shot.tx; ev.y1 = shot.ty; ev.name = shot.look; ev.cause = cause; ev.source = shot.src; ev.amount = shot.damage; }
    this.deliver(t, shot, t.x, t.y, -1);
    // an instant line: the event carries where the line really ends (the event object stays valid this tick)
    if (ev && shot.delivery === 'line') { ev.x1 = this.lineEnd.x; ev.y1 = this.lineEnd.y; ev.r = 1; }
  }
  /** Where the last instant line (lineHits) ended: the end of its reach. */
  private readonly lineEnd = { x: 0, y: 0 };

  /** Runs a shot by its delivery from (ox, oy). Instant ones resolve now; flying ones become projectiles.
   *  reach: a line's length or a flight's (default from the tower's range). */
  private deliver(t: Tw | null, shot: ShotImpl, ox: number, oy: number, reach: number): Pj | null {
    const target = shot.target as En | null;
    switch (shot.delivery) {
      case 'bolt':
        this.lineHits(t, shot, target, true, ox, oy, reach);
        return null;
      case 'beam':
        if (t && target && shot.cause !== 'projectile') {
          if (!t.beamLink || !t.beamLink.alive || t.beamLink.until < 0) t.beamLink = this.newLink(t, null, 'beam', '', null, target, Infinity, 0, 0.12, null);
          t.beamLink.bEn = target; t.beamLink.b = target.id; t.beamLink.until = this.time + 0.2;
        }
        this.lineHits(t, shot, target, true, ox, oy, reach);
        return null;
      case 'line':
        this.lineHits(t, shot, target, false, ox, oy, reach);
        return null;
      default: return this.launchShot(t, shot, ox, oy, reach);
    }
  }

  private hitShot(t: Tw | null, e: En, dmg: number, shot: ShotImpl, pierced: number): HitImpl {
    return this.resolve(t, e, dmg, shot.cause, shot.lineage, shot.depth, shot, pierced, '', shot.crit, shot.critMult, shot.forceCrit, shot.armorIgnore, shot.shieldMult, shot.src);
  }

  /** Instant. targetFirst (bolt, beam tick): the target, then up to `pierce` enemies BEHIND it on the line from
   *  (ox, oy) through it. Otherwise (line): every enemy on the line in order, up to 1 + pierce. Loses pierceLoss
   *  and gains pierceGain at each enemy pierced; a free hit costs nothing. */
  private lineHits(t: Tw | null, shot: ShotImpl, target: En | null, targetFirst: boolean, ox: number, oy: number, reach: number): void {
    const hits = this.landHits;
    hits.length = 0;
    let dmg = shot.damage;
    let n = 0, kills = 0;
    const tx = target ? target.x : shot.tx, ty = target ? target.y : shot.ty;
    let behind = 0;
    if (targetFirst) {
      if (target && target.alive) {
        hits.push(target);
        const h = this.hitShot(t, target, dmg, shot, 0);
        if (h.killed) kills++;
        n = 1;
        behind = Math.hypot(tx - ox, ty - oy);
      }
      if (shot.pierce <= 0 || n === 0) { if (this.tm && t && t.tm && n > 0) this.tm.landed(t.tm, shot.cause); if (t) this.landing(t, shot, tx, ty, target, 0, kills, hits); return; }
      dmg *= Math.max(0, 1 - shot.pierceLoss) * (1 + shot.pierceGain);
    }
    const range = reach > 0 ? reach : t ? t.rangeTiles : 4;
    const len = Math.max(range, behind + 0.5);
    const ang = Math.atan2(ty - oy, tx - ox);
    const ex = ox + Math.cos(ang) * len, ey = oy + Math.sin(ang) * len;
    this.lineEnd.x = ex; this.lineEnd.y = ey;
    const onLine = this.queryLine(ox, oy, ex, ey, 0.15);
    const ux = Math.cos(ang), uy = Math.sin(ang);
    let last: En | null = n > 0 ? target : null;
    // the shot's pierce, loss and gain are read at every enemy: a hit or crit hook may change them
    for (let k = 0; k < onLine.length && n < 1 + Math.min(LIMITS.pierce, Math.floor(shot.pierce)); k++) {
      const e = onLine[k];
      if (e === target && targetFirst) continue;
      if (targetFirst && (e.x - ox) * ux + (e.y - oy) * uy <= behind) continue;
      if (!e.alive) continue;
      const h = this.hitShot(t, e, dmg, shot, n);
      hits.push(e);
      if (h.killed) kills++;
      if (n > 0) { const ev = this.emit('pierce', e.x, e.y); if (ev) { ev.enemy = e.id; ev.tower = shot.tower; } }
      last = e;
      if (h.free) continue;
      n++;
      dmg *= Math.max(0, 1 - shot.pierceLoss) * (1 + shot.pierceGain);
    }
    if (this.tm && t && t.tm && hits.length > 0) this.tm.landed(t.tm, shot.cause);
    if (t) this.landing(t, shot, last ? last.x : ex, last ? last.y : ey, last, Math.max(0, hits.length - 1), kills, hits);
  }

  /** Where e will be after `s` seconds, along the lane (stuns and slows as they stand now). */
  private lead(e: En, s: number, out: { x: number; y: number }): void {
    const v = this.time < e.stunUntil ? 0 : e.speed * (this.time < e.slowUntil ? 1 - e.slow : 1);
    const stun = Math.max(0, e.stunUntil - this.time);
    this.ln.at(Math.min(this.ln.len, e.d + v * Math.max(0, s - stun)), e.off, this.pt);
    out.x = this.pt.x; out.y = this.pt.y;
  }
  private readonly aimPt = { x: 0, y: 0 };

  private launchShot(t: Tw | null, shot: ShotImpl, ox: number, oy: number, reach: number): Pj | null {
    if (this.projectiles.length >= LIMITS.projectiles) { this.drop('projectiles'); return null; }
    const p = this.pjPool.pop() ?? new Pj();
    p.id = this.nextId++; p.alive = true; p.owner = t; p.tower = t ? t.id : -1; p.weapon = t ? t.weapon : 'gunner';
    p.shot.copyShot(shot);
    p.kind = shot.kind === 'none' ? 'bullet' : shot.kind; p.look = shot.look; p.size = shot.size;
    p.x0 = p.x = ox; p.y0 = p.y = oy;
    p.z = 0; p.age = 0; p.t = 0; p.pierced = 0; p.kills = 0; p.hits.length = 0; p.dist = 0; p.chase = false; p.toPoint = false; p.launcher = null;
    const target = shot.target && shot.target.alive ? shot.target as En : null;
    p.target = target; p.targetId = target ? target.id : -1;
    p.lx = target ? target.x : shot.tx; p.ly = target ? target.y : shot.ty;
    p.lob = shot.delivery === 'shell';
    const A = this.aimPt;
    if (p.lob) {
      // lobbed: lead the target along the lane by the flight time (which depends on the distance)
      A.x = target ? target.x : shot.tx; A.y = target ? target.y : shot.ty;
      let flight = SHELL_FLIGHT;
      for (let k = 0; k < 2; k++) {
        flight = PROJECTILES.shellBase + Math.hypot(A.x - ox, A.y - oy) / PROJECTILES.shellSpeed;
        if (target && !shot.homing) this.lead(target, flight, A);
      }
      p.flight = flight;
      p.tx = A.x; p.ty = A.y;
    } else {
      if (target && !shot.homing) {
        // straight: aim where the target will be when the shot arrives (it can still miss if the target turns)
        A.x = target.x; A.y = target.y;
        for (let k = 0; k < 2; k++) this.lead(target, Math.hypot(A.x - ox, A.y - oy) / Math.max(1, shot.speed), A);
        p.tx = A.x; p.ty = A.y;
      } else { p.tx = target ? target.x : shot.tx; p.ty = target ? target.y : shot.ty; }
      p.toPoint = !target;
      p.maxDist = shot.homing ? 40 : reach > 0 ? reach : t ? t.rangeTiles * 1.25 + 1 : 8;
    }
    p.angle = Math.atan2(p.ty - p.y, p.tx - p.x);
    this.projectiles.push(p);
    return p;
  }

  private projectileStep(dt: number): void {
    const n = this.projectiles.length;
    for (let k = 0; k < n; k++) {
      const p = this.projectiles[k];
      if (!p.alive) continue;
      p.age += dt;
      this.curRoot = p.shot.root;
      if (p.lob) this.lobStep(p); else this.flyStep(p, dt);
    }
  }

  private liveTarget(p: Pj): En | null { const g = p.target; return g && g.alive && g.id === p.targetId ? g : null; }

  private lobStep(p: Pj): void {
    const shot = p.shot;
    let tg0 = this.liveTarget(p);
    if (tg0) { p.lx = tg0.x; p.ly = tg0.y; }
    else if (p.targetId >= 0 && shot.retargets > 0) {
      // its target died in flight: it turns to the nearest enemy around where the target stood
      tg0 = this.nearestFresh(p.lx, p.ly, shot.reach || 2, p.hits, shot.pick);
      if (tg0) {
        shot.retargets--; shot.damage *= 1 + shot.retargetBonus; p.target = tg0; p.targetId = tg0.id;
        const A = this.aimPt;
        this.lead(tg0, Math.max(0, p.flight - p.age), A);
        p.tx = A.x; p.ty = A.y;
      }
    }
    if (shot.homing && tg0) { p.tx = tg0.x; p.ty = tg0.y; }    // a guided shell follows its target in flight
    p.t = Math.min(1, p.age / p.flight);
    p.x = p.x0 + (p.tx - p.x0) * p.t; p.y = p.y0 + (p.ty - p.y0) * p.t;
    p.z = SHELL_HEIGHT * 4 * p.t * (1 - p.t) * Math.min(1.5, 0.5 + p.flight);
    if (p.t < 1) return;
    p.alive = false;
    const h0 = p.hits.length;
    const tg = this.liveTarget(p);
    let hitE: En | null = null;
    let killed = false;
    if (tg && Math.hypot(tg.x - p.tx, tg.y - p.ty) <= tg.r + 0.3) {
      hitE = tg;
      p.hits.push(tg);
      killed = this.hitShot(p.owner, tg, shot.damage, shot, 0).killed;
      if (killed) p.kills++;
    }
    // a piercing shell goes on through: enemies on its line beyond the landing point, within 1.5 tiles
    let pierced = 0;
    if (shot.pierce > 0) {
      const ang = Math.atan2(p.ty - p.y0, p.tx - p.x0);
      let dmg = shot.damage * Math.max(0, 1 - shot.pierceLoss) * (1 + shot.pierceGain);
      const line = copyInto(this.lobLine, this.queryLine(p.tx, p.ty, p.tx + Math.cos(ang) * 1.5, p.ty + Math.sin(ang) * 1.5, 0.15));
      for (const o of line) {
        if (o === hitE || !o.alive || pierced >= Math.min(LIMITS.pierce, Math.floor(shot.pierce))) continue;
        pierced++;
        p.hits.push(o);
        const h = this.hitShot(p.owner, o, dmg, shot, pierced);
        if (h.killed) p.kills++;
        if (!h.free) dmg *= Math.max(0, 1 - shot.pierceLoss) * (1 + shot.pierceGain); else pierced--;
      }
    }
    if (p.hits.length === 0) this.landEvent(p, p.tx, p.ty);
    if (this.tm && h0 === 0 && p.owner && p.owner.tm) { if (p.hits.length > 0) this.tm.landed(p.owner.tm, shot.cause); else this.tm.missed(p.owner.tm, shot.damage); }
    if (p.owner) this.landing(p.owner, shot, p.tx, p.ty, hitE, pierced, p.kills, p.hits, p.launcher);
    // fly on: a shell that killed (or any, with carryOnHit) is thrown on to the next enemy and lands again
    if (shot.carry > 0 && hitE && (killed || shot.carryOnHit) && p.hits.length <= LIMITS.retargets) {
      const nt = this.nearestFresh(p.tx, p.ty, shot.carryReach || shot.reach || 2, p.hits, shot.pick);
      if (nt) {
        shot.carry--; shot.damage *= shot.carryShare;
        p.alive = true; p.x0 = p.x = p.tx; p.y0 = p.y = p.ty; p.age = 0; p.t = 0; p.target = nt; p.targetId = nt.id;
        const A = this.aimPt;
        A.x = nt.x; A.y = nt.y;
        for (let k = 0; k < 2; k++) { p.flight = PROJECTILES.shellBase + Math.hypot(A.x - p.x0, A.y - p.y0) / PROJECTILES.shellSpeed; if (!shot.homing) this.lead(nt, p.flight, A); }
        p.tx = A.x; p.ty = A.y; p.lx = nt.x; p.ly = nt.y;
      }
    }
  }

  /** Flat flight: steer (homing), move, and hit whatever the path crosses, piercing, pursuing or stopping. */
  private flyStep(p: Pj, dt: number): void {
    const shot = p.shot;
    let tg = this.liveTarget(p);
    if (tg) { p.lx = tg.x; p.ly = tg.y; }
    else if (p.targetId >= 0 && shot.retargets > 0) {
      tg = this.nearestFresh(p.lx, p.ly, shot.reach || 2, p.hits, shot.pick);
      if (tg) { shot.retargets--; shot.damage *= 1 + shot.retargetBonus; p.target = tg; p.targetId = tg.id; p.chase = true; }
    }
    if (!tg && shot.homing && p.targetId >= 0 && !p.toPoint) { this.endFlight(p); return; }   // explodes where it is
    if (tg && p.chase && !shot.homing) { p.tx = tg.x; p.ty = tg.y; p.angle = Math.atan2(tg.y - p.y, tg.x - p.x); }
    else if (tg && shot.homing) {
      p.tx = tg.x; p.ty = tg.y;
      let diff = Math.atan2(tg.y - p.y, tg.x - p.x) - p.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      const turn = (PROJECTILES.missileTurn + p.age * PROJECTILES.missileTurnGrowth) * dt;
      p.angle += Math.max(-turn, Math.min(turn, diff));
    }
    // Before its first hit a shot aimed at an enemy can only hit that enemy. If it died, the shot flies on to
    // where it was aiming (turning if it can) and is wasted there.
    const aimed = p.targetId >= 0 && p.hits.length === 0 && !p.toPoint && !shot.sweep;
    const step = Math.max(1, shot.speed) * dt;
    const nx = p.x + Math.cos(p.angle) * step, ny = p.y + Math.sin(p.angle) * step;
    // aimed: only its target can be hit, so only its target is tested (the same answer the capsule query gives)
    const crossed = aimed ? this.capsuleOne(tg, p.x, p.y, nx, ny, PJ_RADIUS) : this.capsule(p.x, p.y, nx, ny, PJ_RADIUS);
    for (let c = 0; c < crossed.length && p.alive; c++) {
      const e = crossed[c];
      if (!e.alive || p.hits.includes(e)) continue;
      if (aimed && e !== tg) continue;
      const h = this.hitShot(p.owner, e, shot.damage, shot, p.pierced);
      p.hits.push(e);
      if (this.tm && p.hits.length === 1 && p.owner && p.owner.tm) this.tm.landed(p.owner.tm, shot.cause);
      if (h.killed) p.kills++;
      p.x = e.x; p.y = e.y;
      // it reached the enemy it turned to: from here it flies on along its heading (a pierced, still living chase
      // target must not pull it back: the angle to a point it stands on is meaningless)
      if (e === tg) p.chase = false;
      if (shot.carry > 0 && (h.killed || shot.carryOnHit) && p.hits.length <= LIMITS.retargets) {
        const nt = this.nearestFresh(e.x, e.y, shot.carryReach || shot.reach || 2, p.hits, shot.pick);
        if (nt) {
          shot.carry--; shot.damage *= shot.carryShare; p.target = nt; p.targetId = nt.id; p.chase = true; p.dist = 0;
          if (!h.killed) p.pierced++;
          return;
        }
      }
      if (h.free) continue;
      if (p.pierced < Math.min(LIMITS.pierce, Math.floor(shot.pierce))) {
        p.pierced++;
        shot.damage *= Math.max(0, 1 - shot.pierceLoss) * (1 + shot.pierceGain);
        const ev = this.emit('pierce', e.x, e.y);
        if (ev) { ev.enemy = e.id; ev.tower = p.tower; }
        continue;
      }
      p.alive = false;
      if (p.owner) this.landing(p.owner, shot, e.x, e.y, e, p.pierced, p.kills, p.hits, p.launcher);
      return;
    }
    if (!p.alive) return;
    p.x = nx; p.y = ny;
    p.dist += step;
    p.t = Math.min(1, p.dist / Math.max(1e-6, p.maxDist));
    const atPoint = (p.toPoint || (!tg && p.targetId >= 0)) && Math.hypot(p.tx - p.x, p.ty - p.y) <= step;
    // a straight shot that passes its aim point without touching its target has missed
    const missed = aimed && tg !== null && !shot.homing && !p.chase && Math.hypot(p.x - p.x0, p.y - p.y0) > Math.hypot(p.tx - p.x0, p.ty - p.y0) + tg.r + 0.3;
    if (atPoint || missed || p.dist >= p.maxDist || p.x < -2 || p.y < -3 || p.x > BOARD_COLS + 2 || p.y > BOARD_ROWS + 2) this.endFlight(p);
  }

  private endFlight(p: Pj): void {
    p.alive = false;
    if (this.tm && p.hits.length === 0 && p.owner && p.owner.tm) this.tm.missed(p.owner.tm, p.shot.damage);
    const last = p.hits.length ? p.hits[p.hits.length - 1] : null;
    if (!last && (p.shot.homing || p.kind === 'missile' || p.kind === 'rocket' || p.kind === 'shell' || p.kind === 'bomblet')) this.landEvent(p, p.x, p.y);
    if (p.owner) this.landing(p.owner, p.shot, p.x, p.y, last && last.alive ? last : null, p.pierced, p.kills, p.hits, p.launcher);
  }

  /** A shell or missile ended its flight without hitting an enemy itself. */
  private landEvent(p: Pj, x: number, y: number): void {
    const ev = this.emit('land', x, y);
    if (ev) { ev.tower = p.tower; ev.weapon = p.weapon; ev.name = p.look; ev.cause = p.shot.cause; ev.source = p.shot.src; }
  }

  /** The nearest alive enemy within r that is not in `skip`. */
  private nearestFresh(x: number, y: number, r: number, skip: readonly En[], pick: 'near' | 'strong' = 'near'): En | null {
    let best: En | null = null, bd = Infinity;
    for (const o of this.query(x, y, r, true, null)) {
      if (o.hidden || skip.includes(o)) continue;   // nothing re-targets onto a hidden enemy
      const d = pick === 'strong' ? -(o.hp + o.shield) : Math.hypot(o.x - x, o.y - y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  private readonly land = { shot: null as unknown as Shot, x: 0, y: 0, enemy: null as Foe | null, pierced: 0, kills: 0, hits: [] as readonly Foe[] };
  /** A shot ended: land hooks. The mechanic that launched a projectile always sees its landing (rules 1 and 2
   *  are not applied to that one call; what it makes there is one deeper, so MAX_DEPTH still ends a loop). */
  private landing(t: Tw, shot: ShotImpl, x: number, y: number, e: En | null, pierced: number, kills: number, hits: readonly En[], launcher: Inst | null = null): void {
    if (t.elem && t.alive) this.el.impact(t, x, y, e);
    if (t.hooks.land.length === 0 || !t.alive) return;
    const L = this.land;
    L.shot = shot; L.x = x; L.y = y; L.enemy = e; L.pierced = pierced; L.kills = kills; L.hits = hits;
    for (const i of t.hooks.land) {
      if (i !== launcher && !this.eligible(i, shot.cause, shot.lineage, shot.depth, t)) continue;
      this.ctx.bind(t, i, shot.lineage, shot.depth, PROC[shot.cause]);
      i.impl.hooks.land!(this.ctx, L as Landing);
    }
  }

  /** Damage of a tower's shots in flight at e. */
  incomingAt(t: Tw, e: En): number {
    let sum = 0;
    for (const p of this.projectiles) if (p.alive && p.owner === t && p.target === e && p.targetId === e.id) sum += p.shot.damage;
    return sum;
  }

  /* ---------------------------------------------------------------- the damage pipeline */

  /**
   * One hit: preHit hooks, crit, extra damage taken (marks + exposed + amp, ONE cap), armour (shred, ignored,
   * floor; damage over time ignores armour), shield, health, experience credit, events, hit / crit hooks, and
   * the kill with its hooks, gold and experience.
   */
  resolve(t: Tw | null, e: En, amount: number, cause: Cause, lineage: number, depth: number, shot: ShotImpl | null, pierced: number,
    name: string, critChance: number, critMult: number, forceCrit: boolean, armorIgnore: number, shieldMult: number, src: BuildSource, root = -1): HitImpl {
    const h = this.hit;
    if (shot && shot.root) this.curRoot = shot.root; else if (root >= 0) this.curRoot = root;
    h.set(t ? t.id : -1, e, cause, lineage | bit(cause), depth, shot, pierced, name, amount, critChance, critMult, forceCrit, armorIgnore, shieldMult);
    h.group = this.group; h.groupSize = this.groupSize; h.root = this.curRoot;
    if (!e.alive || !(amount > 0)) return h;
    const own = cause !== 'element';   // elemental damage never runs the tower's weapon mechanics
    if (t && own) for (const i of t.hooks.preHit) {
      if (!this.eligible(i, cause, h.lineage, depth, t)) continue;
      this.ctx.bind(t, i, h.lineage, depth, h.proc);
      i.impl.hooks.preHit!(this.ctx, h);
    }
    let dmg = h.amount;
    if (!(dmg > 0)) return h;
    const crit = h.forceCrit || (h.critChance > 0 && this.rng.next() < Math.min(CAPS.crit, h.critChance));
    if (crit) dmg *= h.critMult;
    // extra damage taken: marks of this tower, exposed from all, the hit's own amp; one cap
    let amp = h.amp, shred = 0;
    const time = this.time, tid = t ? t.id : -1;
    for (let k = 0; k < MAX_TAGS; k++) {
      const key = e.tKey[k];
      if (key < 0 || time >= e.tUntil[k]) continue;
      const role = tagDefByKey(key).role;
      if (role === 'exposed') amp += e.tVal[k];
      else if (role === 'mark' && e.tSrc[k] === tid) amp += e.tVal[k];
      else if (role === 'shred') shred += e.tVal[k];
    }
    // a boss's phase or cycle step and its module's multiplier above 1 count as extra damage taken (the one cap)
    amp += e.takes + (e.bossMul > 1 ? e.bossMul - 1 : 0);
    if (amp > 0) dmg *= 1 + Math.min(CAPS.damageTaken, amp);
    // protection: the strongest aura on it, or its boss phase's; at most PROTECT_CAP (never on the giver itself)
    const prot = Math.min(PROTECT_CAP, Math.max(time < e.protUntil ? e.protGets : 0, e.bossProtect, 1 - Math.min(1, e.bossMul)));
    if (prot > 0) dmg *= 1 - prot;
    const preArmour = dmg;   // the element's landed share: (after the shield multiplier and armour) / this
    // lasting damage (burning, zones, links, elements) ignores armour and does not reset a shield's clock
    // (an element's damage meets armour through its own armorIgnore: the elements pass 1, sized from what landed)
    const lasting = (bit(cause) & DOT_LIKE) !== 0;
    let taken = 0, shRaw = 0;
    const sh0 = e.shield;
    if (e.shield > 0) {
      // the shield first, with the tower's total shield multiplier (its weapon's shieldMult x the hit's), kept in band
      const wm = t ? (t.sheet.stats.shieldMult ?? 1) : 1;
      const sm = Math.max(SHIELD_MULT.min, Math.min(SHIELD_MULT.max, Math.max(0.01, h.shieldMult) * wm));
      const absorbed = Math.min(e.shield, dmg * sm);
      const used = absorbed / sm;
      e.shield -= absorbed; dmg -= used; taken += absorbed;
      shRaw = used;
    }
    // armour on what reaches health: a hit loses the armour (after shred and penetration), keeps at least a quarter;
    // a beam meets it once per quarter second on that quarter second's damage
    if (dmg > 0 && e.armor > 0 && !lasting) {
      const pen = Math.min(CAPS.armorIgnore, Math.max(0, h.armorIgnore) + (t ? (t.sheet.stats.armourPen ?? 0) : 0));
      const a = e.armor * (1 - Math.min(CAPS.shred, shred)) * (1 - pen);
      if (a > 0) {
        const packs = shot && shot.delivery === 'beam' ? shot.packets : this.curPackets;
        const packet = dmg * packs;
        dmg = packet > dmg ? dmg * Math.max(ARMOR_FLOOR, 1 - a / packet) : Math.max(dmg - a, dmg * ARMOR_FLOOR);
      }
    }
    const landed = taken + dmg;
    if (!lasting) e.shieldAt = time;
    if (sh0 > 0 && e.shield <= 0 && !e.shieldDown) {
      e.shieldDown = true;
      const ev = this.emit('shieldDown', e.x, e.y);
      if (ev) { ev.enemy = e.id; ev.name = e.arch; }
    }
    const hpTaken = Math.min(e.hp, dmg);
    e.hp -= dmg;
    taken += hpTaken;
    if (this.tm) this.tmHit(this.tm, t, e, h, cause, src, name || (shot ? shot.mech : ''), shot, crit, amp, shred, prot, preArmour, taken - hpTaken, shRaw, dmg, hpTaken, lasting);
    if (e.abN && taken > 0) this.rt.hurt(e, taken);
    if (e.family === 'boss' && e.hp > 0) this.rt.phases(e, this.phaseCb);
    h.crit = crit; h.dealt = taken; h.killed = e.hp <= 0; h.overkill = h.killed ? -e.hp : 0;
    e.flash = 1;
    this.stats.dealt += taken;
    if (t) {
      t.dealt += taken;
      const k = name || 'direct';
      t.dealtBy[k] = (t.dealtBy[k] ?? 0) + taken;
      if (taken > 0) t.meter.add(src, name || (shot ? shot.mech : '') || 'direct', taken, time);
      const xp = e.xpPerHp * taken;
      t.xpGain += xp;
      t.dmgXpWave += xp;
      if (this.tm && t.tm) this.tm.xp(t.tm, XS.damage, xp);
      e.lastTower = t.id;
      this.assistNote(e, t, taken, false);
    }
    if (this.hitEvents < HIT_EVENTS_PER_TICK) {
      this.hitEvents++;
      const ev = this.emit(crit ? 'crit' : 'hit', e.x, e.y);
      if (ev) { ev.enemy = e.id; ev.tower = tid; ev.amount = taken; ev.cause = cause; ev.name = name; ev.weapon = t ? t.weapon : null; ev.source = src; ev.element = own ? null : this.curElement; }
    }
    // the element of the tower: build-up from this hit, BEFORE its kill is processed (a lethal hit still qualifies the
    // enemy for on-death effects); nothing else of an element runs inside a hit
    if (t && t.elem && own) this.el.applyHit(t, e, cause, pierced, shot ? shot.damage : 0, h.amount, this.curRoot, taken, crit, h.killed,
      preArmour > 0 ? Math.max(0, Math.min(1, landed / preArmour)) : 1);
    if (sh0 > 0 && e.shield <= 0 && e.el) this.el.shieldBroken(e);   // ON_SHIELD_BROKEN (after the hit's own build-up)
    // a killed enemy is dead (alive false) before any hook sees the hit; hit and crit hooks may still tag it
    // (the killing hit's own charge counts), then its death hooks run, then the kill hooks
    const died = h.killed && e.alive;
    if (died) { this.kill(e, t); this.dying = e; }
    if (t && own) {
      for (const i of t.hooks.hit) {
        if (!this.eligible(i, cause, h.lineage, depth, t)) continue;
        this.ctx.bind(t, i, h.lineage, depth, h.proc);
        i.impl.hooks.hit!(this.ctx, h);
      }
      if (crit) for (const i of t.hooks.crit) {
        if (!this.eligible(i, cause, h.lineage, depth, t)) continue;
        this.ctx.bind(t, i, h.lineage, depth, h.proc);
        i.impl.hooks.crit!(this.ctx, h);
      }
    }
    if (died) {
      this.dying = null;
      this.deathHooks(e);
      if (t && own) for (const i of t.hooks.kill) {
        if (!this.eligible(i, cause, h.lineage, depth, t)) continue;
        this.ctx.bind(t, i, h.lineage, depth, h.proc);
        i.impl.hooks.kill!(this.ctx, h);
      }
    }
    return h;
  }

  private kill(e: En, t: Tw | null): void {
    e.alive = false;
    e.hp = 0;
    if (e.el) this.el.onDeath(e, t ? t.id : -1);
    if (e.run) e.run.left--;
    this.gold += e.gold;
    this.stats.goldEarned += e.gold;
    this.stats.kills++;
    if (t) { t.kills++; t.xpGain += e.xpWorth * KILL_XP * (1 - SHARED); if (this.tm && t.tm) this.tm.xp(t.tm, XS.kill, e.xpWorth * KILL_XP * (1 - SHARED)); }
    if (e.run) e.run.pool = (e.run.pool ?? 0) + e.xpWorth * SHARED;
    // assists: towers that touched it in the last ASSIST.window seconds count as if they had dealt ASSIST.share
    for (let k = 0; k < ASSIST_SLOTS; k++) {
      const id = e.aTw[k];
      if (id < 0 || !(e.aAt[k] > 0) || this.time - e.aAt[k] > ASSIST.window) continue;
      const o = this.byId.get(id);
      if (!o) continue;
      let credit = Math.max(0, ASSIST.share * (e.maxHp + e.maxShield) - e.aDealt[k]) * e.xpPerHp;
      credit = Math.min(credit, Math.max(0, ASSIST.cap * o.dmgXpWave - o.assistWave));
      if (credit > 0) { o.xpGain += credit; o.assistWave += credit; if (this.tm && o.tm) this.tm.xp(o.tm, XS.assist, credit); }
    }
    if (e.abN) this.rt.died(e, t ? t.id : -1);   // offspring are queued, released after the tick's actions
    if (this.tm) this.tm.kill(e.id, e.arch, e.wave, t ? t.tm : null, e.gold, this.time - e.bornAt, e.walk);
    for (const l of this.links) if (l.alive && (l.bEn === e || l.aEn === e)) l.until = -2;
    const ev = this.emit('kill', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.tower = t ? t.id : -1; ev.amount = e.gold; ev.weapon = t ? t.weapon : null; }
  }

  /* ---------------------------------------------------------------- telemetry (./telemetry.ts; reads only) */

  /** One hit for the recorder: resolve() after the health is taken, before the enemy's hurt hooks. The pipeline's
   *  steps are recomputed from what resolve() kept (DAMAGE_FIELDS says what each means); nothing is written. */
  private tmHit(tm: TelemetryRecorder, t: Tw | null, e: En, h: HitImpl, cause: Cause, src: BuildSource, name: string, shot: ShotImpl | null,
    crit: boolean, amp: number, shred: number, prot: number, preArmour: number, shield: number, shRaw: number, dmg: number, hpTaken: number, lasting: boolean): void {
    const V = tm.h;
    const raw = h.amount;
    const a1 = crit ? raw * h.critMult : raw;
    const ampC = amp > 0 ? Math.min(CAPS.damageTaken, amp) : 0;
    const vuln = a1 * ampC;
    const reach = preArmour - shRaw;   // what met armour (after the shield)
    V.raw = raw; V.critExtra = a1 - raw; V.vulnExtra = vuln; V.protected = prot > 0 ? (a1 + vuln) * prot : 0;
    V.shield = shield; V.shieldRaw = shRaw;
    V.armour = reach > 0 ? reach - dmg : 0;
    V.killed = e.hp <= 0; V.crit = crit;
    V.health = hpTaken; V.overkill = V.killed ? Math.max(0, dmg - hpTaken) : 0;
    V.shredGain = 0; V.elementShred = 0; V.elementVuln = 0;
    const armoured = shred > 0 && reach > 0 && e.armor > 0 && !lasting;
    if (ampC > 0 || armoured) {
      V.shredEl.fill(0); V.vulnEl.fill(0);
      // the elements' part: their shred and exposed are tags of the element core, one per tower (its tower's element)
      const time = this.time, sk = this.el.shredTag.key, xk = this.el.exposedTag.key;
      let elShred = 0, elAmp = 0;
      for (let k = 0; k < MAX_TAGS; k++) {
        const key = e.tKey[k];
        if (key < 0 || time >= e.tUntil[k] || (key !== sk && key !== xk)) continue;
        const o = this.byId.get(e.tSrc[k]);
        const ek = o && o.elem ? o.elem.k : -1;
        if (key === sk) { elShred += e.tVal[k]; if (ek >= 0) V.shredEl[ek] += e.tVal[k]; }
        else { elAmp += e.tVal[k]; if (ek >= 0) V.vulnEl[ek] += e.tVal[k]; }
      }
      if (ampC > 0 && elAmp > 0) { V.elementVuln = vuln * Math.min(1, elAmp / amp); for (let k = 0; k < V.vulnEl.length; k++) V.vulnEl[k] /= elAmp; }
      if (armoured) {
        // what armour would have taken without any shred (the same formula as resolve's)
        const pen = Math.min(CAPS.armorIgnore, Math.max(0, h.armorIgnore) + (t ? (t.sheet.stats.armourPen ?? 0) : 0));
        const a0 = e.armor * (1 - pen);
        let d0 = reach;
        if (a0 > 0) {
          const packs = shot && shot.delivery === 'beam' ? shot.packets : this.curPackets;
          const packet = reach * packs;
          d0 = packet > reach ? reach * Math.max(ARMOR_FLOOR, 1 - a0 / packet) : Math.max(reach - a0, reach * ARMOR_FLOOR);
        }
        V.shredGain = Math.max(0, dmg - d0);
        if (elShred > 0) { V.elementShred = V.shredGain * Math.min(1, elShred / shred); for (let k = 0; k < V.shredEl.length; k++) V.shredEl[k] /= elShred; }
      }
    }
    const el = cause === 'element' && this.curElement ? ELEMENT_IDS.indexOf(this.curElement) : -1;
    tm.hit(t ? t.tm : null, e.arch, cause, src, name, el, this.el.dmgKind);
  }
  /** Shield regained this tick, and what the elements' regeneration cut held back. */
  private tmShield(tm: TelemetryRecorder, e: En, sh0: number, dt: number): void {
    const got = e.shield - sh0;
    let prevented = 0, el = -1;
    if (e.el && this.el.regenMul(e) < 1) {
      prevented = Math.max(0, Math.min(e.maxShield, sh0 + e.maxShield * e.shieldRegen * dt) - sh0 - got);
      el = this.cutElement(e, false);
    }
    tm.shieldRegen(e.arch, got, prevented, el);
  }

  /** Death hooks of every tower that has a per-tower tag on the enemy that died. */
  private deathHooks(e: En): void {
    for (let k = 0; k < MAX_TAGS; k++) {
      const key = e.tKey[k];
      if (key < 0 || this.time >= e.tUntil[k] || !tagDefByKey(key).perTower) continue;
      const src = e.tSrc[k];
      let dup = false;
      for (let j = 0; j < k; j++) if (e.tKey[j] >= 0 && e.tSrc[j] === src && this.time < e.tUntil[j] && tagDefByKey(e.tKey[j]).perTower) dup = true;
      if (dup) continue;
      const o = this.tw(src);
      if (o) for (const i of o.hooks.death) { this.ctx.bind(o, i, 0, 1, 1); i.impl.hooks.death!(this.ctx, e); }
    }
  }

  /** A tower touched (status, mark, tag: mark = true) or hurt an enemy: the assist slots. */
  assistNote(e: En, t: Tw, dealt: number, mark: boolean): void {
    let k = -1, old = 0, oldAt = Infinity;
    for (let j = 0; j < ASSIST_SLOTS; j++) {
      if (e.aTw[j] === t.id) { k = j; break; }
      const at = e.aTw[j] < 0 ? -Infinity : e.aAt[j];
      if (at < oldAt) { oldAt = at; old = j; }
    }
    if (k < 0) { k = old; e.aTw[k] = t.id; e.aAt[k] = 0; e.aDealt[k] = 0; }
    e.aDealt[k] += dealt;
    if (mark) e.aAt[k] = this.time;
  }

  private readonly phaseCb = (e: REnemy, k: number): void => this.onPhase(e as En, k);

  /** Rules 1 and 2: the hook listens to this cause, and does not make a kind already in the lineage (unless
   *  `again` allows this depth). */
  eligible(i: Inst, cause: Cause, lineage: number, depth: number, t: Tw): boolean {
    if (!(i.listens & bit(cause))) return false;
    return this.selfOk(i, lineage, depth, t);
  }
  selfOk(i: Inst, lineage: number, depth: number, t: Tw): boolean {
    if (!i.makes || !(lineage & i.makes)) return true;
    const again = i.impl.again;
    if (again === undefined) return false;
    const lim = typeof again === 'number' ? again : (t.sheet.stats[again] ?? 0);
    return depth <= lim;
  }

  /* ---------------------------------------------------------------- statuses */

  /** Returns the seconds the stun took (0 when refused). */
  /** Disrupted (Ctx.disrupt): the shield cannot regrow before now + seconds (the longer wins). */
  disruptE(e: En, seconds: number, t: Tw | null): void {
    if (!e.alive || !(seconds > 0)) return;
    e.disruptUntil = Math.max(e.disruptUntil, this.time + seconds);
    if (t) this.assistNote(e, t, 0, true);
  }
  stunE(e: En, seconds: number, t: Tw | null): number {
    if (!e.alive || !(seconds > 0) || this.time < e.immuneUntil) return 0;
    const rule = STATUS_RULE[e.statusClass()];
    const s = seconds * rule.stun * e.statusTime;   // Resistant: status effects last half as long
    if (s <= 0) return 0;
    e.stunUntil = Math.max(e.stunUntil, this.time + s);
    e.immuneUntil = e.stunUntil + rule.immune;
    if (t) this.assistNote(e, t, 0, true);
    if (this.tm) this.tm.status(SK.stun, e.arch, t ? t.tm : null);
    const ev = this.emit('stun', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.amount = s; ev.tower = t ? t.id : -1; }
    return s;
  }
  /** `quiet` (the elements' renewals): the 'slow' event only when the slow starts or its share changes by 1 point. */
  slowE(e: En, share: number, seconds: number, t: Tw | null, quiet = false): void {
    if (!e.alive || !(share > 0) || !(seconds > 0)) return;
    // Unstoppable: slows half as strong; Resistant: they last half as long (both never below STATUS_FLOOR)
    const v = Math.min(CAPS.slow, share * STATUS_RULE[e.statusClass()].slow * e.slowPower);
    seconds *= e.statusTime;
    const was = this.time < e.slowUntil, old = e.slow;
    if (this.time >= e.slowUntil || v > e.slow) { e.slow = v; e.slowUntil = this.time + seconds; }
    else if (v === e.slow) e.slowUntil = Math.max(e.slowUntil, this.time + seconds);
    if (t) this.assistNote(e, t, 0, true);
    if (quiet && was && Math.abs(e.slow - old) < 0.01) return;
    if (this.tm) this.tm.status(SK.slow, e.arch, t ? t.tm : null);
    const ev = this.emit('slow', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.amount = v; ev.tower = t ? t.id : -1; }
  }
  pushE(e: En, tiles: number, t: Tw | null): void {
    if (!e.alive || !(tiles > 0)) return;
    const left = STATUS_RULE[e.statusClass()].push - e.pushed;
    const m = Math.min(tiles, Math.max(0, left), e.d);
    if (m <= 0) return;
    e.pushed += m; e.d -= m; e.pushAt = this.time;
    if (this.tm) { this.tm.status(SK.push, e.arch, t ? t.tm : null); if (t && t.tm) this.tm.pushed(t.tm, m); }
    if (e.pushTick !== this.tick) { e.pushTick = this.tick; e.pushSum = 0; }
    e.pushSum += m;
    if (e.pushSum > this.moved) this.moved = e.pushSum;
    if (t) this.assistNote(e, t, 0, true);
    this.ln.at(e.d, e.off, this.pt);
    e.x = this.pt.x; e.y = this.pt.y;
    const ev = this.emit('push', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.amount = m; ev.tower = t ? t.id : -1; }
  }
  burnE(e: En, t: Tw, name: string, dps: number, seconds: number, src: BuildSource): void {
    if (!e.alive || !(dps > 0) || !(seconds > 0)) return;
    seconds *= e.statusTime;
    this.assistNote(e, t, 0, true);
    for (const b of e.burns) if (b.tower === t.id && b.name === name) {
      b.dps = Math.max(b.dps, dps); b.until = Math.max(b.until, this.time + seconds); return;
    }
    if (e.burns.length >= MAX_BURNS) { this.drop('burns'); return; }
    e.burns.push({ tower: t.id, name, dps, until: this.time + seconds, src });
    if (this.tm) this.tm.status(SK.burn, e.arch, t.tm);
  }
  /** Stacking damage over time: each call is a stack (its own dps and timer), at most `stacks` per name per
   *  tower; at the cap the stack ending soonest is replaced. Sets the burning status like burn. */
  dotE(e: En, t: Tw, name: string, dps: number, seconds: number, stacks: number, src: BuildSource): void {
    if (!e.alive || !(dps > 0) || !(seconds > 0)) return;
    seconds *= e.statusTime;
    this.assistNote(e, t, 0, true);
    let n = 0, soon: Burn | null = null;
    for (const b of e.burns) if (b.tower === t.id && b.name === name) { n++; if (!soon || b.until < soon.until) soon = b; }
    if (n >= stacks && soon) { soon.dps = dps; soon.until = this.time + seconds; soon.src = src; return; }
    if (e.burns.length >= MAX_BURNS) { this.drop('burns'); return; }
    e.burns.push({ tower: t.id, name, dps, until: this.time + seconds, src });
    if (this.tm) this.tm.status(SK.burn, e.arch, t.tm);
  }
  private dotT = 0;
  private dotStep(): void {
    if (++this.dotT < DOT_TICKS) return;
    const dt = this.dotT * TICK;
    this.dotT = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.burns.length === 0) continue;
      for (let k = e.burns.length - 1; k >= 0; k--) {
        const b = e.burns[k];
        const t = this.tw(b.tower);
        const left = Math.min(dt, b.until - this.time + dt);
        if (left > 0 && t) this.resolve(t, e, b.dps * left, 'dot', bit('dot'), 1, null, 0, b.name, 0, 1, false, 0, 1, b.src, this.newRoot());
        if (this.time >= b.until || !t) e.burns.splice(k, 1);
        if (!e.alive) break;
      }
    }
  }

  /* ---------------------------------------------------------------- tags */

  tagSlot(e: En, key: number, src: number): number {
    for (let k = 0; k < MAX_TAGS; k++) if (e.tKey[k] === key && e.tSrc[k] === src && this.time < e.tUntil[k]) return k;
    return -1;
  }
  tagSet(e: En, key: number, src: number, value: number, seconds: number | undefined, quiet = false): number {
    let k = this.tagSlot(e, key, src);
    if (k < 0) {
      let best = 0, end = Infinity;
      for (let j = 0; j < MAX_TAGS; j++) {
        if (e.tKey[j] < 0 || this.time >= e.tUntil[j]) { best = j; end = -1; break; }
        if (e.tUntil[j] < end) { end = e.tUntil[j]; best = j; }
      }
      if (end !== -1) this.drop('tags');
      k = best;
      e.tKey[k] = key; e.tSrc[k] = src;
    }
    const def = tagDefByKey(key);
    e.tVal[k] = value;
    // marks, exposed and shred are statuses: Resistant shortens them (counters a mechanic keeps are not)
    const sec = seconds ?? def.keep ?? 4;
    e.tUntil[k] = this.time + ((def.role ?? 'none') !== 'none' && Number.isFinite(sec) ? sec * e.statusTime : sec);
    if ((def.role ?? 'none') !== 'none' && value > 0 && !quiet) {
      if (this.tm) this.tm.status(SK.mark, e.arch, this.byId.get(src)?.tm ?? null);
      const ev = this.emit('mark', e.x, e.y);
      if (ev) { ev.enemy = e.id; ev.name = def.id; ev.amount = value; ev.tower = src; }
    }
    return k;
  }

  /* ---------------------------------------------------------------- actions (the queue) */

  newAction(t: Tw, i: Inst | null, type: ActionType, cause: Cause, lineage: number, depth: number, delay: number): Action | null {
    if (depth > LIMITS.maxDepth || t.actionsThisTick >= LIMITS.actionsPerTower || this.actionsThisTick >= LIMITS.actionsPerTick) {
      this.drop('depth/actions');
      return null;
    }
    t.actionsThisTick++;
    this.actionsThisTick++;
    const a = this.actPool.pop() ?? new Action();
    a.type = type; a.tower = t; a.inst = i; a.cause = cause; a.lineage = lineage | bit(cause) | (i ? i.makes : 0); a.depth = depth;
    a.at = this.time + Math.max(0, delay); a.name = i ? i.impl.id : ''; a.e = null; a.eId = -1; a.amount = 0;
    a.crit = 'never'; a.armorIgnore = 0; a.shieldMult = 1; a.packets = 1; a.exclude = -1; a.excludeEn = null; a.stun = 0; a.push = 0; a.slow = 0; a.slowTime = 0; a.tagKey = -1;
    a.root = this.curRoot; a.cont = false;
    if (delay > 0) this.delayed.push(a); else this.queue.push(a);
    return a;
  }

  private runActions(): void {
    const dl = this.delayed;
    if (dl.length) {
      // the actions due now join the queue newest first (as they always have); the rest keep their order
      let due = 0;
      for (let k = dl.length - 1; k >= 0; k--) if (dl[k].at <= this.time) { this.queue.push(dl[k]); due++; }
      if (due) {
        let w = 0;
        for (let k = 0; k < dl.length; k++) if (!(dl[k].at <= this.time)) dl[w++] = dl[k];
        dl.length = w;
      }
    }
    let budget = LIMITS.actionsPerTick * 2;
    while (this.qHead < this.queue.length) {
      const a = this.queue[this.qHead++];
      if (budget-- <= 0) { this.drop('tick budget'); this.actPool.push(a); continue; }
      const t = a.tower;
      if (t && t.alive) this.runAction(a, t);
      this.actPool.push(a);
    }
    if (this.tm) this.tm.queue(this.queue.length);
    this.queue.length = 0;
    this.qHead = 0;
  }

  private runAction(a: Action, t: Tw): void {
    this.curRoot = a.root;
    const e = a.e && a.e.alive && a.e.id === a.eId ? a.e : null;
    switch (a.type) {
      case 'damage':
        this.curPackets = a.packets;
        if (e) this.resolve(t, e, a.amount, a.cause, a.lineage, a.depth, null, 0, a.name, a.crit === 'never' ? 0 : critOf(t), (t.sheet.stats.critMult ?? 2), a.crit === 'always', a.armorIgnore, a.shieldMult, a.inst ? a.inst.src : 'primary');
        else if (this.tm) this.tm.deadTarget(a.amount);
        this.curPackets = 1;
        return;
      case 'explode': {
        const X = this.blastObj;
        X.x = a.x; X.y = a.y; X.r = a.r; X.amount = a.amount; X.name = a.name; X.cause = a.cause; X.stun = a.stun; X.push = a.push;
        X.slow = a.slow; X.slowTime = a.slowTime; X.group = a.group; X.cancel = false; X.origin = a.inst ? a.inst.impl.id : '';
        // the excluded enemy if it is still on the board's list (its object is reused only after it leaves it)
        const xe = a.excludeEn;
        X.exclude = a.exclude < 0 ? null : xe instanceof En ? (xe.listed && xe.id === a.exclude ? xe : null) : this.enemies.find((o) => o.id === a.exclude) ?? null;
        for (const i of t.hooks.explode) {
          if (i !== a.inst && !this.selfOk(i, a.lineage, a.depth, t)) continue;
          this.ctx.bind(t, i, a.lineage, a.depth, 1, a.root);
          i.impl.hooks.explode!(this.ctx, X as Explosion);
        }
        if (X.cancel) return;
        a.x = X.x; a.y = X.y; a.r = X.r; a.amount = X.amount; a.stun = X.stun; a.push = X.push; a.slow = X.slow; a.slowTime = X.slowTime;
        a.exclude = X.exclude ? X.exclude.id : -1;
        const ev = this.emit('explosion', a.x, a.y);
        if (ev) { ev.r = a.r; ev.amount = a.amount; ev.tower = t.id; ev.name = a.name; ev.weapon = t.weapon; ev.source = a.inst ? a.inst.src : 'primary'; }
        const list = this.query(a.x, a.y, a.r, true, null);
        if (list.length > LIMITS.areaTargets) {
          list.sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y));
          this.drop('area targets', list.length - LIMITS.areaTargets);
          list.length = LIMITS.areaTargets;
        }
        const hits = copyInto(this.blastHits, list);   // resolve may run queries through hooks (runAction never nests)
        let hitN = 0;
        for (const o of hits) if (o.id !== a.exclude && o.alive) hitN++;
        if (this.tm && t.tm) this.tm.blast(t.tm, hitN);
        this.group = a.group; this.groupSize = hitN;
        for (const o of hits) {
          if (o.id === a.exclude || !o.alive) continue;
          this.resolve(t, o, a.amount, a.cause, a.lineage, a.depth, null, 0, a.name, a.crit === 'never' ? 0 : critOf(t), (t.sheet.stats.critMult ?? 2), a.crit === 'always', a.armorIgnore, a.shieldMult, a.inst ? a.inst.src : 'primary');
          if (a.stun > 0) this.stunE(o, a.stun, t);
          if (a.slow > 0) this.slowE(o, a.slow, a.slowTime || 1, t);
          if (a.push > 0) this.pushE(o, a.push, t);
        }
        this.endGroup();
        return;
      }
      case 'chain':
        this.runChain(t, a, e);
        return;
      case 'launch': {
        const L = a.launch;
        const shot = a.shot.reset();
        shot.tower = t.id;
        shot.delivery = L.delivery ?? (L.flight ? 'shell' : L.homing ? 'homing' : 'projectile');
        shot.kind = L.kind; shot.look = L.look ?? ''; shot.cause = a.cause;
        // a launch at a hidden enemy becomes a shot at the place where it stands (nothing aims at a hidden enemy)
        const lt = L.target && L.target.alive ? L.target : null;
        shot.target = lt && !(lt as En).hidden ? lt : null;
        const ox = L.x ?? t.x, oy = L.y ?? t.y;
        shot.tx = L.tx ?? (lt ? lt.x : ox); shot.ty = L.ty ?? (lt ? lt.y : oy);
        shot.damage = L.damage; shot.speed = L.speed ?? PROJECTILES.bulletSpeed; shot.homing = !!L.homing;
        shot.pierce = L.pierce ?? 0; shot.pierceLoss = L.pierceLoss ?? 0; shot.retargets = L.retargets ?? 0; shot.reach = L.reach ?? 0;
        shot.carry = L.carry ?? 0; shot.carryOnHit = !!L.carryOnHit; shot.armorIgnore = L.armorIgnore ?? 0;
        shot.carryShare = L.carryShare ?? 1; shot.retargetBonus = L.retargetBonus ?? 0; shot.sweep = !!L.sweep;
        shot.pierceGain = L.pierceGain ?? 0; shot.pick = L.pick ?? 'near'; shot.carryReach = L.carryReach ?? 0;
        shot.flags0 |= a.ff0; shot.flags1 |= a.ff1;
        shot.crit = L.crit === 'roll' ? critOf(t) : 0; shot.critMult = t.sheet.stats.critMult ?? 2; shot.size = L.size ?? 0.6;
        shot.lineage = a.lineage; shot.depth = a.depth; shot.root = a.root; shot.src = a.inst ? a.inst.src : 'primary'; shot.mech = a.inst ? a.inst.impl.id : '';
        for (const f of L.flags ?? []) if (f.word === 0) shot.flags0 |= f.bit; else shot.flags1 |= f.bit;
        if (shot.delivery === 'line' || shot.delivery === 'bolt' || shot.delivery === 'beam') {
          // an instant line or bolt from a point: a 'fire' event from where it starts (cause: its own)
          const ev = shot.delivery === 'beam' ? null : this.emit('fire', ox, oy);
          if (ev) { ev.tower = t.id; ev.weapon = t.weapon; ev.x1 = shot.tx; ev.y1 = shot.ty; ev.name = shot.look; ev.cause = shot.cause; ev.source = shot.src; ev.amount = shot.damage; }
          if (this.tm && t.tm) this.tm.fired(t.tm, shot.cause);
          this.deliver(t, shot, ox, oy, L.reach ?? -1);
          if (ev && shot.delivery === 'line') { ev.x1 = this.lineEnd.x; ev.y1 = this.lineEnd.y; ev.r = 1; }
          return;
        }
        const p = this.deliver(t, shot, ox, oy, -1);
        if (p) { p.launcher = a.inst; if (L.flight) p.flight = L.flight; if (this.tm && t.tm) this.tm.fired(t.tm, shot.cause); }
        return;
      }
      case 'repeat': {
        // nothing is launched AT a hidden enemy: a repeat due at one turns to the tower's own (seen) target, else it
        // goes at the place where the hidden one stands
        const cur = t.tgt && t.tgt.alive && !t.tgt.hidden ? t.tgt : null;
        let target = e ?? cur, place = false;
        if (target && target.hidden) { if (cur) target = cur; else place = true; }
        if (target) this.fire(t, target, a.cause === 'attack' ? 'attack' : 'repeat', a.amount || 1, a.lineage, a.depth, a, place);
        return;
      }
      case 'full': {
        if (!e) return;
        const tag = { id: tagDefByKey(a.tagKey).id, key: a.tagKey };
        for (const i of t.hooks.full) {
          if (!this.selfOk(i, a.lineage, a.depth, t)) continue;
          this.ctx.bind(t, i, a.lineage, a.depth, 1);
          i.impl.hooks.full!(this.ctx, e, tag);
        }
        return;
      }
    }
  }

  private readonly blastObj = { x: 0, y: 0, r: 0, amount: 0, name: '', cause: 'explosion' as Cause, stun: 0, push: 0, slow: 0, slowTime: 0, group: 0, cancel: false, origin: '', exclude: null as Foe | null };
  private readonly jumpObj = { name: '', from: null as unknown as Foe, to: null as unknown as Foe, index: 0, amount: 0, fork: false, rebound: false, x0: 0, y0: 0 };
  private readonly endObj = { name: '', first: null as unknown as Foe, last: null as unknown as Foe, jumps: 0, left: 0, amount: 0, x: 0, y: 0 };

  /**
   * A chain of jumps. It starts from its origin enemy, or from where the origin stood if it died (a bolt that
   * kills its target still jumps). With spec.delay > 0 each jump waits that long: the rest of the chain is queued
   * again from the enemy reached (chain hooks run once, at the start).
   */
  private runChain(t: Tw, a: Action, origin: En | null): void {
    const spec = a.chain;
    if (!a.cont) {
      const o0 = origin ?? (a.e && a.e.id === a.eId ? a.e : null);   // a dead origin: its object, not yet reused
      spec.origin = o0;
      a.visited.length = 0;
      a.visited.push(a.eId);
      if (spec.skip) for (const id of spec.skip) a.visited.push(id);
      a.made = 0; a.index = 0; a.first = o0; a.firstId = a.eId;
      for (const i of t.hooks.chain) {
        if (i !== a.inst && !this.selfOk(i, a.lineage, a.depth, t)) continue;
        this.ctx.bind(t, i, a.lineage, a.depth, 1, a.root);
        i.impl.hooks.chain!(this.ctx, spec);
      }
    }
    const jumps = Math.min(LIMITS.chainJumps, Math.max(0, Math.floor(spec.jumps)));
    const visited = a.visited;
    let from: En | null = origin;
    let fx = origin ? origin.x : a.x, fy = origin ? origin.y : a.y;
    const crit = spec.crit === 'roll' ? critOf(t) : 0, cm = t.sheet.stats.critMult ?? 2;
    const csrc: BuildSource = a.inst ? a.inst.src : 'primary';
    const doJump = (sx: number, sy: number, src: En | null, to: En, index: number, fork: boolean, rebound: boolean): void => {
      let amount = spec.amount * Math.max(0, spec.share + spec.growth * (index - 1));
      if (rebound) amount *= spec.rebound;
      const ev = this.emit('chain', sx, sy);
      if (ev) { ev.x1 = to.x; ev.y1 = to.y; ev.enemy = to.id; ev.tower = t.id; ev.name = spec.name; ev.amount = amount; ev.weapon = t.weapon; ev.source = a.inst ? a.inst.src : 'primary'; }
      if (spec.pierce > 0) {
        let d = amount * (1 - spec.pierceLoss), n = 0;
        const line = copyInto(this.chainLine, this.queryLine(sx, sy, to.x, to.y, 0.15));
        for (const o of line) {
          if (o === src || o === to || !o.alive || n >= Math.min(LIMITS.pierce, spec.pierce)) continue;
          n++;
          this.resolve(t, o, d, spec.cause, a.lineage, a.depth, null, n, spec.name, crit, cm, false, 0, 1, csrc, a.root);
          d *= 1 - spec.pierceLoss;
        }
      }
      if (to.alive) this.resolve(t, to, amount, spec.cause, a.lineage, a.depth, null, 0, spec.name, crit, cm, false, 0, 1, csrc, a.root);
      const J = this.jumpObj;
      J.name = spec.name; J.from = src ?? (a.first as Foe); J.to = to; J.index = index; J.amount = amount; J.fork = fork; J.rebound = rebound;
      J.x0 = sx; J.y0 = sy;
      for (const i of t.hooks.jump) {
        if (i !== a.inst && !this.selfOk(i, a.lineage, a.depth, t)) continue;
        this.ctx.bind(t, i, a.lineage | bit(spec.cause), a.depth, PROC[spec.cause], a.root);
        i.impl.hooks.jump!(this.ctx, J as Jump);
      }
    };
    const nextOf = (x: number, y: number, src: En | null): En | null => {
      const list = this.query(x, y, spec.range, true, src);
      let best: En | null = null, score = -Infinity;
      for (const o of list) {
        if (o.hidden || visited.includes(o.id)) continue;   // a chain never jumps to a hidden enemy
        const v = spec.pick === 'strong' ? o.hp + o.shield : -Math.hypot(o.x - x, o.y - y);
        if (v > score) { score = v; best = o; }
      }
      return best;
    };
    while (a.index < jumps) {
      const j = ++a.index;
      let to = nextOf(fx, fy, from);
      let rebound = false;
      if (!to && spec.rebound > 0) {
        const back = this.nearestEn(fx, fy, spec.range, from);
        if (back) { to = back; rebound = true; }
      }
      if (!to) { a.index--; break; }
      visited.push(to.id);
      doJump(fx, fy, from, to, j, false, rebound);
      a.made++;
      if (spec.fork > 0 && this.rng.next() < spec.fork) {
        const f = nextOf(fx, fy, from);
        if (f) { visited.push(f.id); doJump(fx, fy, from, f, j, true, false); }
      }
      from = to; fx = to.x; fy = to.y;
      a.last = to; a.lastId = to.id;
      if ((spec.delay ?? 0) > 0 && a.index < jumps) {
        // the rest waits: a continuation of this chain from the enemy reached
        const c = this.newAction(t, a.inst, 'chain', a.cause, a.lineage, a.depth, spec.delay!);
        if (!c) break;
        c.lineage = a.lineage; c.root = a.root; c.cont = true;
        Object.assign(c.chain, spec);
        c.visited.length = 0; for (const v of visited) c.visited.push(v);
        c.made = a.made; c.index = a.index; c.first = a.first; c.firstId = a.firstId; c.last = a.last; c.lastId = a.lastId;
        c.e = to; c.eId = to.id; c.x = to.x; c.y = to.y;
        return;
      }
    }
    const E = this.endObj;
    const first = a.first ?? from;
    E.name = spec.name; E.first = first as Foe; E.last = (a.last ?? first) as Foe; E.jumps = a.made; E.left = jumps - a.made; E.amount = spec.amount;
    E.x = fx; E.y = fy;
    if (!E.first) return;
    for (const i of t.hooks.chainEnd) {
      if (i !== a.inst && !this.selfOk(i, a.lineage, a.depth, t)) continue;
      this.ctx.bind(t, i, a.lineage, a.depth, 1, a.root);
      i.impl.hooks.chainEnd!(this.ctx, E as ChainEnd);
    }
  }

  nearestEn(x: number, y: number, r: number, exclude: En | null): En | null {
    let best: En | null = null, bd = Infinity;
    for (const o of this.query(x, y, r, true, exclude)) {
      if (o.hidden) continue;   // selection: never a hidden enemy
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  strongestEn(x: number, y: number, r: number, exclude: En | null): En | null {
    let best: En | null = null, bh = -1;
    for (const o of this.query(x, y, r, true, exclude)) if (!o.hidden && o.hp + o.shield > bh) { bh = o.hp + o.shield; best = o; }
    return best;
  }

  /* ---------------------------------------------------------------- zones and links */

  newZone(t: Tw, i: Inst, spec: ZoneSpec): ZoneImpl {
    const z = new ZoneImpl(); // phase 2: pooled
    z.id = this.nextId++; z.kind = spec.kind; z.look = spec.look ?? ''; z.tower = t.id; z.owner = t; z.inst = i; z.mechanic = i.impl.id; z.source = i.src;
    z.line = spec.x1 !== undefined; z.x = spec.x; z.y = spec.y; z.x1 = spec.x1 ?? spec.x; z.y1 = spec.y1 ?? spec.y; z.r = spec.r;
    z.born = this.time; z.until = this.time + spec.seconds; z.dps = spec.dps ?? 0; z.every = spec.every ?? 0.25; z.next = this.time;
    z.once = !!spec.once; z.followTower = spec.follow === 'tower';
    const fo = spec.follow;
    if (fo instanceof Pj) { z.followPj = fo; z.followId = fo.id; }
    else if (fo && fo !== 'tower') { z.followEn = fo as En; z.followId = fo.id; }
    let mine = 0;
    for (const o of this.fields) if (o.owner === t && o.alive) mine++;
    if (mine >= LIMITS.zonesPerTower) { this.drop('zones'); z.until = -1; z.alive = false; return z; }
    this.fields.push(z);
    if (this.tm && t.tm) this.tm.field(t.tm);
    return z;
  }

  newLink(t: Tw, i: Inst | null, kind: LinkKind, look: string, a: En | null, b: En, seconds: number, dps: number, width: number, pj: Pj | null): LinkImpl {
    const l = new LinkImpl();
    l.id = this.nextId++; l.kind = kind; l.look = look; l.tower = t.id; l.owner = t; l.inst = i; l.mechanic = i ? i.impl.id : ''; l.source = i ? i.src : 'primary';
    l.aEn = pj ? null : a; l.pj = pj; l.pjId = pj ? pj.id : -1; l.bEn = b; l.a = l.aEn ? l.aEn.id : -1; l.b = b.id; l.until = this.time + seconds; l.dps = dps; l.width = width; l.next = this.time;
    let mine = 0;
    for (const o of this.links) if (o.owner === t && o.alive) mine++;
    if (mine >= LIMITS.linksPerTower) { this.drop('links'); l.alive = false; return l; }
    this.links.push(l);
    return l;
  }

  private zoneStep(dt: number): void {
    for (const z of this.fields) {
      if (!z.alive) continue;
      const t = z.owner;
      const fe = z.followEn, fp = z.followPj;
      const died = !!fe && !(fe.alive && fe.id === z.followId);
      const landed = !!fp && !(fp.alive && fp.id === z.followId);
      if (!t || !t.alive || this.time >= z.until || died || landed) { this.endZone(z, died ? 'died' : z.until < 0 || landed ? 'ended' : 'time'); continue; }
      if (z.followTower) { z.x = t.x; z.y = t.y; }
      else if (fe) { z.x = fe.x; z.y = fe.y; }
      else if (fp) { z.x = fp.x; z.y = fp.y; }
      if (this.time < z.next) continue;
      z.next = this.time + z.every;
      this.newRoot();
      const inside = z.line ? this.queryLine(z.x, z.y, z.x1, z.y1, z.r) : this.query(z.x, z.y, z.r, true, null);
      const list = copyInto(this.zoneHits, inside, LIMITS.areaTargets);
      if (this.tm && t.tm) this.tm.fieldTick(t.tm, list.length);
      for (const e of list) {
        if (z.once) { if (z.hitIds.includes(e.id)) continue; z.hitIds.push(e.id); }
        if (z.dps > 0) this.resolve(t, e, z.dps * (z.once ? 1 : z.every), 'zone', bit('zone') | (z.inst ? z.inst.makes : 0), 1, null, 0, z.mechanic, 0, 1, false, 0, 1, z.source);
        const zi = z.inst;
        if (zi && zi.impl.hooks.inZone && e.alive) { this.ctx.bind(t, zi, bit('zone'), 1, PROC.zone); zi.impl.hooks.inZone(this.ctx, z, e, z.every); }
      }
    }
    void dt;
  }
  private endZone(z: ZoneImpl, why: 'time' | 'died' | 'ended'): void {
    z.alive = false;
    const t = z.owner, i = z.inst;
    if (t && i && i.impl.hooks.expire && t.alive) { this.ctx.bind(t, i, 0, 0, 1); i.impl.hooks.expire(this.ctx, z, why); }
  }

  private linkStep(dt: number): void {
    for (const l of this.links) {
      if (!l.alive) continue;
      const t = l.owner;
      const aOk = (!l.aEn || (l.aEn.alive && l.aEn.id === l.a)) && (!l.pj || (l.pj.alive && l.pj.id === l.pjId));
      const bOk = l.bEn.alive && l.bEn.id === l.b;
      if (!t || !t.alive || this.time >= l.until || !aOk || !bOk) {
        l.alive = false;
        const why = l.pj && !(l.pj.alive && l.pj.id === l.pjId) ? 'ended' : !aOk || !bOk || l.until === -2 ? 'died' : l.until < 0 ? 'ended' : 'time';
        const i = l.inst;
        if (t && i && i.impl.hooks.expire && t.alive) { this.ctx.bind(t, i, 0, 0, 1); i.impl.hooks.expire(this.ctx, linkFacade(l), why); }
        continue;
      }
      l.age += dt;
      this.newRoot();
      if (l.aEn) { l.x0 = l.aEn.x; l.y0 = l.aEn.y; l.aEn.status |= ST_LINKED; } else if (l.pj) { l.x0 = l.pj.x; l.y0 = l.pj.y; } else { l.x0 = t.x; l.y0 = t.y; }
      l.x1 = l.bEn.x; l.y1 = l.bEn.y; if (l.kind !== 'beam') l.bEn.status |= ST_LINKED;
      const i = l.inst;
      if (i && i.impl.hooks.linkTick) { this.ctx.bind(t, i, bit('link'), 1, PROC.link); i.impl.hooks.linkTick(this.ctx, linkFacade(l)); }
      if (l.dps > 0 && this.time >= l.next) {
        l.next = this.time + 0.25;
        const lin = bit('link') | (i ? i.makes : 0);
        this.resolve(t, l.bEn, l.dps * 0.25, 'link', lin, 1, null, 0, l.mechanic, 0, 1, false, 0, 1, l.source);
        if (l.aEn && l.toA && l.aEn.alive) this.resolve(t, l.aEn, l.dps * 0.25, 'link', lin, 1, null, 0, l.mechanic, 0, 1, false, 0, 1, l.source);
      }
    }
  }

  /* ---------------------------------------------------------------- test controls (FightTest) */

  spawn(kind: EnemyKind | EnemyId, o: SpawnOpts = {}): EnemyView {
    const w = o.wave ?? 1;
    const def = this.waveDef(w);
    const id: EnemyId = (kind in KIND_TO_ENEMY ? KIND_TO_ENEMY[kind as EnemyKind] : kind) as EnemyId;
    const ed = ENEMIES[id] ?? ENEMIES.grunt;
    const tier: TierId = o.tier ?? (kind === 'champion' ? 'champion' : 'normal');
    const mods = modMask(o.mods);
    // health: its share of a Grunt with its tier's and modifiers' health (bosses x10), unless the test gives its own
    const hp = o.hp ?? ed.hp * def.gruntHp * (ed.family === 'boss' ? 10 : 1) * compose(ed, tier, mods).hp;
    // test spawns of one wave share one run (one rhythm, like a real wave's: a Phantom group hides together)
    let run = this.testRuns.get(w);
    if (!run) { run = { def, i: 0, t: 0, left: 0, cleared: true, start: this.time }; this.testRuns.set(w, run); }
    run.left++;
    const save = this.rng.state;
    let threat = 0, reserve = 0;
    if (this.tm) {
      const ml = o.mods ?? [];
      threat = o.threat ?? testThreat(id, ml, tier);
      reserve = id in WAVE_ARCHETYPES ? offspringPart(id as ArchetypeId, ml, tier, threat) : 0;
    }
    const e = this.spawnEnemy(run, { t: 0, id, tier, mods, hp: hp / this.difficulty, gold: 1, xp: 1, threat, reserve }, true, w);
    this.rng.state = save;
    if (kind in KIND_TO_ENEMY) e.kind = kind as EnemyKind;
    e.hp = e.maxHp = hp;
    e.tough = e.family === 'boss' || hp >= TOUGH * this.gruntOf(w);
    if (o.shield !== undefined) e.maxShield = e.shield = o.shield; else e.maxShield = e.shield = compose(ed, e.tier, e.mods).shield * hp;
    e.xpPerHp = (e.xpWorth * (1 - KILL_XP) * (1 - SHARED)) / Math.max(1e-9, hp + e.maxShield);
    if (o.armourHits !== undefined) { e.armourHits = o.armourHits; e.armor = o.armourHits * e.armorUnit; }
    if (o.armor !== undefined) { e.armor = o.armor; e.armourHits = e.armorUnit > 0 ? o.armor / e.armorUnit : 0; }
    if (o.speed !== undefined) { e.speed = e.baseSpeed = o.speed; e.vNow = o.speed; }
    if (o.noAbilities) this.rt.setAbilities(e, [], false);
    e.off = o.off ?? 0;
    e.d = o.d ?? 10;
    this.ln.at(e.d, e.off, this.pt);
    e.x = this.pt.x; e.y = this.pt.y; e.hx = this.pt.hx; e.hy = this.pt.hy;
    this.bucket();
    return e;
  }
  strike(e: EnemyView, amount: number, o: { tower?: number; cause?: Cause; armorIgnore?: number; shieldMult?: number; beamTicks?: number } = {}): { dealt: number; killed: boolean } {
    const t = o.tower !== undefined && o.tower >= 0 ? this.tw(o.tower) : null;
    const cause = o.cause ?? 'attack';
    let shot: ShotImpl | null = null;
    if (o.beamTicks) {
      shot = this.scratchShot.reset();
      shot.delivery = 'beam'; shot.cause = cause; shot.packets = Math.max(1, o.beamTicks * BEAM_PACKET); shot.shieldMult = o.shieldMult ?? 1; shot.armorIgnore = o.armorIgnore ?? 0;
    }
    const h = this.resolve(t, e as En, amount, cause, bit(cause), 0, shot, 0, 'test', 0, 1, false, o.armorIgnore ?? 0, o.shieldMult ?? 1, 'primary', this.newRoot());
    this.runActions();
    return { dealt: h.dealt, killed: h.killed };
  }
  giveAbilities(e: EnemyView, abilities: readonly AbilitySpec[]): void {
    const en = e as En;
    this.rt.setAbilities(en, abilities, true);
    const kids = this.rt.left(en);
    en.offspringLeft = kids;
    if (kids > 0) { en.childXp = (en.xpWorth * OFFSPRING.xpShare) / kids; }
  }
  /** The enemy runtime (tests and tools: counters). */
  get enemyRuntime(): EnemyRuntime { return this.rt; }

  /** FightTest.stateHash: everything that decides what happens next, by exact bits. Reads only. */
  stateHash(): string {
    const H = new StateHasher();
    const S = this.stats;
    H.num(this.time).int(this.tick).int(this.wave).num(this.gold).num(this.gate).num(this.rng.state).int(this.nextId).int(this.seed)
      .bool(this.over).bool(this.started).num(this.nextWaveIn).num(this.countdownFull).bool(this.canCall).num(this.difficulty)
      .num(S.kills).num(S.leaked).num(S.goldEarned).num(S.dealt).num(S.dropped).bool(this.campaign.won).bool(this.campaign.endless)
      .int(this.dotT).int(this.rootSeq).int(this.groupSeq).int(this.evSeq);
    for (const k of Object.keys(S.droppedBy).sort()) H.str(k).num(S.droppedBy[k]);
    H.int(this.runs.length);
    for (const r of this.runs) H.int(r.def.wave).int(r.i).num(r.t).int(r.left).bool(r.cleared).num(r.start).num(r.pool ?? 0).bool(!!r.leaked).int(r.boss ?? -1).int(r.fought ? r.fought.length : 0);
    H.int(this.towers.length);
    for (const t of this.towers) {
      H.int(t.id).int(t.c).int(t.r).str(t.weapon).int(t.level).num(t.xp).num(t.xpGain).str(t.targeting).int(t.target).num(t.cd).num(t.windUntil)
        .num(t.idleAt).num(t.pickAt).num(t.pausedUntil).bool(t.hold).num(t.angle).str(t.activity).num(t.spin).num(t.focus).num(t.lock).num(t.charge)
        .num(t.pips).num(t.pipsMax).int(t.shots).num(t.dealt).int(t.kills).num(t.spent).num(t.price).num(t.training).num(t.recoil)
        .num(t.dmgXpWave).num(t.assistWave).str(t.build.secondary ?? '').str(t.build.element ?? '').bool(t.mutedEl);
      for (const k of Object.keys(t.build.ranks).sort()) H.str(k).int(t.build.ranks[k]);
      if (t.muted) for (const k of [...t.muted].sort()) H.str(k);
      for (const i of t.insts) { H.str(i.impl.id).nums(i.cd); hashValue(H, i.state, 0); }
    }
    H.int(this.enemies.length);
    for (const e of this.enemies) {
      H.int(e.id).bool(e.alive).str(e.arch).str(e.tier).int(e.mods).int(e.wave).num(e.hp).num(e.maxHp).num(e.shield).num(e.maxShield).num(e.armor)
        .num(e.x).num(e.y).num(e.d).num(e.off).num(e.walk).num(e.speed).num(e.baseSpeed).int(e.status).num(e.stunUntil).num(e.immuneUntil).num(e.slow)
        .num(e.slowUntil).num(e.pushed).num(e.pushAt).num(e.shieldAt).bool(e.shieldDown).int(e.hidden).num(e.cloakNext).num(e.warnUntil)
        .num(e.protGets).num(e.protUntil).int(e.protectFrom).int(e.phase).num(e.phaseFloor).num(e.staggerUntil).int(e.cycle).num(e.cycleNext)
        .num(e.bossMul).num(e.takes).int(e.guardOf).num(e.vNow).num(e.easeFrom).num(e.bornAt).num(e.repairedAt).int(e.repTick).num(e.gold).num(e.xpWorth)
        .num(e.childXp).int(e.lastTower).num(e.flash).int(e.abN)
        .nums(e.aTw).nums(e.aAt).nums(e.aDealt).nums(e.repT).nums(e.repA).nums(e.abS).nums(e.abNext);
      // tags by their id, not by their key (keys are numbered in the order modules load, which says nothing about the
      // state), in an order that does not depend on the slots either
      hashTags(H, e);
      if (e.disruptUntil >= 0) H.str('disrupted').num(e.disruptUntil);   // only an enemy Plasma touched: no other hash moves
      H.int(e.burns.length);
      for (const b of e.burns) H.int(b.tower).str(b.name).num(b.dps).num(b.until);
      const st = e.el;
      if (st) {
        H.int(st.mask).int(st.pending).nums(st.meter).nums(st.stacks).nums(st.cap).nums(st.until).nums(st.thrAt).nums(st.tally).nums(st.cTower).nums(st.cPot)
          .nums(st.cMask).nums(st.cDepth).nums(st.cUntil).nums(st.cAmt).nums(st.cLand).nums(st.cVal).nums(st.cd).nums(st.spreadAt).nums(st.lastRoot).nums(st.lastAmt)
          .num(st.frozenUntil).num(st.freezeImmune).num(st.pullSpent).num(st.pullTo).num(st.pullLeft).num(st.healCut).num(st.healCutUntil).num(st.regenCut).num(st.regenCutUntil);
      } else H.int(-1);
    }
    H.int(this.projectiles.length);
    for (const p of this.projectiles) {
      H.int(p.id).bool(p.alive).num(p.x).num(p.y).num(p.z).num(p.angle).num(p.t).num(p.age).num(p.flight).num(p.dist).int(p.targetId).int(p.tower)
        .num(p.shot.damage).int(p.pierced).int(p.kills).int(p.hits.length).num(p.shot.carry).num(p.shot.retargets);
    }
    H.int(this.fields.length);
    for (const z of this.fields) H.int(z.id).bool(z.alive).num(z.x).num(z.y).num(z.x1).num(z.y1).num(z.r).num(z.until).num(z.dps).num(z.next).int(z.hitIds.length);
    H.int(this.links.length);
    for (const l of this.links) H.int(l.id).bool(l.alive).int(l.a).int(l.b).num(l.until).num(l.dps).num(l.age).num(l.next);
    H.int(this.delayed.length);
    for (const a of this.delayed) H.str(a.type).num(a.at).int(a.tower ? a.tower.id : -1).int(a.eId).num(a.amount).int(a.depth).str(a.name);
    for (const z of this.el.zones) H.int(z.id).num(z.x).num(z.y).num(z.r).num(z.until).num(z.dps).num(z.apply).num(z.slow).num(z.pull);
    const w = this.el.waiting;
    H.int(w.enemy).int(w.tower).int(w.deaths).int(this.rt.waiting);
    return H.hex();
  }

  /** FightTest.mute: switches off a tower's element effects and/or mechanics (by id); its build, sheet and cost stay. */
  mute(id: number, what: readonly string[]): Result {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    const ids = new Set<string>();
    let el = false;
    for (const w of what) {
      if (w === MUTE_ELEMENT) { el = true; continue; }
      if (!this.reg.byId.has(w) && !ELEMENT_MECHANICS.has(w)) return this.refuse('build', `There is no mechanic '${w}' to mute.`);
      ids.add(w);
    }
    t.mutedEl = el;
    t.muted = ids.size ? ids : null;
    this.takeSheet(t, t.build);
    return { ok: true };
  }

  /** FightTest.setWave: the next wave sent is wave n (between waves only). */
  setWave(n: number): Result {
    if (this.waveRunning) return this.refuse('wave', 'A wave is on the board.');
    if (!(n >= 1)) return this.refuse('wave', 'Waves start at 1.');
    this.wave = Math.floor(n) - 1;
    this.updateCanCall();
    return { ok: true };
  }
  addGold(gold: number): void { this.gold += gold; if (this.tm) this.tm.earn(3, gold); }
  setLevel(id: number, level: number): Result<{ tower: TowerView }> {
    const t = this.tw(id);
    if (!t) return this.refuse('tower', 'There is no such tower.');
    const lv = Math.max(t.level, Math.min(RULES.levelCap, Math.floor(level)));
    if (lv !== t.level) { this.takeSheet(t, { ...t.build, level: lv, xp: 0 }); if (this.tm && t.tm) this.tm.level(t.tm, lv, this.time, this.wave); }
    t.xp = 0;
    return { ok: true, tower: t };
  }
  run(ticks: number): void { for (let i = 0; i < ticks && !this.over; i++) this.step(); }

  /* ---------------------------------------------------------------- saves */

  /** The board as it stands now, without enemies, projectiles, zones, links or mechanic meters. */
  private snapshot(): FightSave {
    return {
      v: 1, seed: this.seed, rng: this.rng.state, time: this.time, tick: this.tick, wave: this.wave, started: this.started,
      gold: this.gold, gate: this.gate, nextId: this.nextId, stats: { kills: this.stats.kills, leaked: this.stats.leaked, goldEarned: this.stats.goldEarned, dealt: this.stats.dealt, dropped: this.stats.dropped },
      towers: this.towers.map((t) => ({
        id: t.id, c: t.c, r: t.r, weapon: t.weapon, level: t.level, xp: t.xp, ranks: { ...t.build.ranks }, secondary: t.build.secondary,
        targeting: t.targeting, price: t.price, training: t.training, dealt: t.dealt, kills: t.kills, born: t.born,
        meter: t.meter.save(),
        ...(t.build.element ? { element: t.build.element } : {}),
      })),
      ...(this.campaign.won ? { won: true } : {}), ...(this.campaign.endless ? { endless: true } : {}),
    };
  }

  save(): FightSave {
    const oldest = this.runs.find((r) => r.save);
    const busy = this.runs.length > 0 || this.enemies.some((e) => e.alive);
    return JSON.parse(JSON.stringify(busy && oldest ? oldest.save! : this.snapshot())) as FightSave;
  }

  /** Sets this (new) fight to a save. */
  restore(sv: FightSave): void {
    if (sv.v !== 1) throw new Error(`rpg fight: save version ${String(sv.v)} is not known`);
    this.seed = sv.seed; this.rng.state = sv.rng; this.time = sv.time; this.tick = sv.tick; this.wave = sv.wave;
    this.started = sv.started; this.gold = sv.gold; this.gate = sv.gate; this.nextId = sv.nextId;
    Object.assign(this.stats, sv.stats);
    this.nextWaveIn = this.started ? WAVE_GAP : Infinity;
    this.countdownFull = WAVE_GAP;
    for (const ts of sv.towers) {
      const legal = safeReplay(ts.weapon, ts.level, { weapon: ts.weapon, level: ts.level, xp: ts.xp, ranks: ts.ranks, secondary: ts.secondary, ...(ts.element ? { element: ts.element } : {}) });
      let build: TowerBuild;
      if (legal.ok) build = { ...legal.build, xp: ts.xp };
      else {
        // an element (or its steps) that no longer replays: keep the weapon build, drop the element and its points
        let want: TowerBuild = { weapon: ts.weapon, level: ts.level, xp: ts.xp, ranks: ts.ranks, secondary: ts.secondary, ...(ts.element ? { element: ts.element } : {}) };
        if (ts.element) {
          const plain: Record<NodeId, number> = {};
          for (const [k, v] of Object.entries(ts.ranks)) if (!k.startsWith('e:')) plain[k] = v;
          const bare = { weapon: ts.weapon, level: ts.level, xp: ts.xp, ranks: plain, secondary: ts.secondary };
          const ok = safeReplay(ts.weapon, ts.level, bare);
          const withEl = salvage(ts.weapon, ts.level, want);
          // the element is dropped when it cannot be chosen, or when its own steps no longer replay
          const elementFits = withEl.element === ts.element && Object.entries(ts.ranks).every(([k, v]) => !k.startsWith('e:') || (withEl.ranks[k] ?? 0) === v);
          if (!elementFits) { this.report.elementDropped.push({ tower: ts.id, element: ts.element }); want = bare; if (ok.ok) { build = { ...ok.build, xp: ts.xp }; this.restoreTower(ts, build); continue; } }
        }
        build = { ...salvage(ts.weapon, ts.level, want), xp: ts.xp };
        const lost = Object.keys(want.ranks).filter((k) => (build.ranks[k] ?? 0) < (want.ranks[k] ?? 0) && !isRoot(k));
        if (lost.length) this.report.stepsDropped.push({ tower: ts.id, steps: lost });
      }
      this.restoreTower(ts, build);
    }
    this.campaign.won = !!sv.won; this.campaign.endless = !!sv.endless;
    if (this.tm) this.tm.begin(this, this.time, this.gold);
    this.updateCanCall();
  }

  /** What loading could not keep (FightApi.restored). */
  private readonly report: { elementDropped: { tower: number; element: ElementId }[]; stepsDropped: { tower: number; steps: string[] }[] } = { elementDropped: [], stepsDropped: [] };
  get restored(): RestoreReport { return this.report; }

  private restoreTower(ts: FightSave['towers'][number], build: TowerBuild): void {
    {
      const t = new Tw(build, this);
      t.id = ts.id; t.c = ts.c; t.r = ts.r; t.x = ts.c + 0.5; t.y = ts.r + 0.5; t.weapon = ts.weapon; t.targeting = modeFor(ts.weapon, ts.targeting);
      t.price = ts.price; t.training = ts.training; t.spent = ts.price + ts.training; t.dealt = ts.dealt; t.kills = ts.kills; t.born = ts.born;
      t.xp = ts.xp;
      if (ts.meter) t.meter.load(ts.meter);
      this.towers.push(t);
      this.byId.set(t.id, t);
      this.takeSheet(t, build);
      if (this.tm) { t.tm = this.tm.tower(t.id, t.weapon, t.c, t.r, this.time, this.wave, ts.price); t.tm.raw.training = ts.training; }
    }
  }

  random(): number { return this.rng.next(); }
}

/** Every element mechanic id of the data (FightTest.mute). */
const ELEMENT_MECHANICS = new Set<string>();
for (const d of Object.values(ELEMENTS)) if (d) for (const m of d.mechanics) ELEMENT_MECHANICS.add(m.id);

/** A mechanic's state into the hash: numbers, booleans, strings, arrays and plain objects (an enemy or tower it keeps
 *  by its id), a few levels deep. */
/** An enemy's tags for the state hash: each live slot as (tag id, tower, value, until), sorted, so that neither the
 *  tag's registration key (module load order) nor the slot it sits in changes the hash. */
const TAG_ROWS: [string, number, number, number][] = [];
function hashTags(H: StateHasher, e: En): void {
  TAG_ROWS.length = 0;
  for (let k = 0; k < MAX_TAGS; k++) {
    const key = e.tKey[k];
    if (key < 0) continue;
    TAG_ROWS.push([tagDefByKey(key).id, e.tSrc[k], e.tVal[k], e.tUntil[k]]);
  }
  TAG_ROWS.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1] || a[3] - b[3] || a[2] - b[2]));
  H.int(TAG_ROWS.length);
  for (const r of TAG_ROWS) H.str(r[0]).int(r[1]).num(r[2]).num(r[3]);
}

function hashValue(H: StateHasher, v: unknown, depth: number): void {
  if (v === null || v === undefined) { H.int(-7); return; }
  switch (typeof v) {
    case 'number': H.num(v); return;
    case 'boolean': H.bool(v); return;
    case 'string': H.str(v); return;
    case 'object': break;
    default: H.int(-9); return;
  }
  if (depth > 3) { H.int(-8); return; }
  if (ArrayBuffer.isView(v)) { H.nums(v as unknown as ArrayLike<number>); return; }
  if (Array.isArray(v)) { H.int(v.length); for (const x of v) hashValue(H, x, depth + 1); return; }
  if (v instanceof Map) { H.int(v.size); for (const [k, x] of v) { hashValue(H, k, depth + 1); hashValue(H, x, depth + 1); } return; }
  if (v instanceof Set) { H.int(v.size); for (const x of v) hashValue(H, x, depth + 1); return; }
  const o = v as Record<string, unknown>;
  if (typeof o.id === 'number' && ('alive' in o || 'weapon' in o)) { H.int(o.id as number); return; }
  // a tag or shot-flag handle kept in a mechanic's state: its id, never its registration key or bit (load order)
  if (typeof o.id === 'string' && ('key' in o || 'bit' in o)) { H.str(o.id); return; }
  for (const k of Object.keys(o)) { H.str(k); hashValue(H, o[k], depth + 1); }
}

/** Copies src (at most `max`) into the reused array dst. */
function copyInto(dst: En[], src: readonly En[], max = Infinity): En[] {
  const n = Math.min(src.length, max);
  dst.length = n;
  for (let i = 0; i < n; i++) dst[i] = src[i];
  return dst;
}

function critOf(t: Tw): number { return Math.min(CAPS.crit, (t.sheet.stats.crit ?? 0) / 100 + t.live.crit); }

/** A mechanic's view of a link (Foes at the ends). One facade object per link (phase 2: cached on the link). */
const facades = new WeakMap<LinkImpl, Link>();
function linkFacade(l: LinkImpl): Link {
  let f = facades.get(l);
  if (!f) {
    f = {
      get id() { return l.id; }, get a() { return l.aEn; }, get b() { return l.bEn; }, get age() { return l.age; },
      get dps() { return l.dps; }, set dps(v: number) { l.dps = v; }, get power() { return l.power; }, set power(v: number) { l.power = v; },
      get until() { return l.until; }, set until(v: number) { l.until = v; }, get mechanic() { return l.mechanic; }, end() { l.until = -1; },
    };
    facades.set(l, f);
  }
  return f;
}

/** A build is legal for a tower of `weapon` at `level` if the model can buy it from scratch in some order. */
function replay(weapon: WeaponId, level: number, want: TowerBuild): { ok: true; build: TowerBuild } | { ok: false; reason: string } {
  let b = newBuild(weapon, level);
  if (want.secondary) {
    const s = modelPick(b, want.secondary);
    if (!s) return { ok: false, reason: `${WEAPONS[want.secondary].name} mastery cannot be chosen at level ${level}.` };
    b = s;
  }
  const target = want.ranks;
  for (let pass = 0; pass < 64; pass++) {
    let progress = false, missing = false;
    // the element needs the form: chosen as soon as the build allows it
    if (want.element && b.element !== want.element) {
      const p = modelPickElement(b, want.element);
      if (p) { b = p; progress = true; } else missing = true;
    }
    for (const [id, r] of Object.entries(target)) {
      while ((b.ranks[id] ?? 0) < r) {
        const n = modelBuy(b, id);
        if (!n) { missing = true; break; }
        b = n; progress = true;
      }
    }
    if (!missing) break;
    if (!progress) {
      if (want.element && b.element !== want.element) return { ok: false, reason: elementOptions(b).find((o) => o.element === want.element)?.blockers[0] ?? 'The element cannot be chosen.' };
      const id = Object.keys(target).find((k) => (b.ranks[k] ?? 0) < (target[k] ?? 0))!;
      const o = modelOffer(b, id);
      return { ok: false, reason: o.blockers[0] ?? `'${id}' cannot be owned by this tower now.` };
    }
  }
  if ((want.element ?? null) !== (b.element ?? null)) return { ok: false, reason: 'The element does not match this tower.' };
  for (const id of new Set([...Object.keys(b.ranks), ...Object.keys(target)])) {
    if (isRoot(id)) continue;
    if ((b.ranks[id] ?? 0) !== (target[id] ?? 0)) return { ok: false, reason: `The build does not match this tower (${id}).` };
  }
  return { ok: true, build: b };
}
/** replay() that never throws (a step id the data no longer has makes it a failure, then salvage() keeps the rest). */
function safeReplay(weapon: WeaponId, level: number, want: TowerBuild): { ok: true; build: TowerBuild } | { ok: false; reason: string } {
  try { return replay(weapon, level, want); } catch (err) { return { ok: false, reason: String(err) }; }
}
/** A build that no longer replays whole (a step renamed or gone, a rule changed): everything that still replays is
 *  kept, in the saved order, and only the steps that cannot be owned are dropped. */
function salvage(weapon: WeaponId, level: number, want: TowerBuild): TowerBuild {
  let b = newBuild(weapon, level);
  if (want.secondary) { const s = modelPick(b, want.secondary); if (s) b = s; }
  for (let pass = 0; pass < 64; pass++) {
    let progress = false;
    if (want.element && b.element !== want.element) { const p = modelPickElement(b, want.element); if (p) { b = p; progress = true; } }
    for (const [id, r] of Object.entries(want.ranks)) {
      while ((b.ranks[id] ?? 0) < r) {
        let n: TowerBuild | null = null;
        try { n = modelBuy(b, id); } catch { n = null; }
        if (!n) break;
        b = n; progress = true;
      }
    }
    if (!progress) break;
  }
  return b;
}
function isRoot(id: string): boolean { return /^[pe]:[a-z]+\/root$/.test(id); }

/* ====================================================================================================== */
/* the hit object and the ctx                                                                               */
/* ====================================================================================================== */

class HitImpl implements Hit {
  tower = -1; enemy!: Foe; cause: Cause = 'attack'; lineage = 0; depth = 0; proc = 1; shot: Shot | null = null; pierced = 0; name = '';
  x = 0; y = 0; group = 0; groupSize = 1; root = 0; amount = 0; critChance = 0; critMult = 2; forceCrit = false; armorIgnore = 0; shieldMult = 1; amp = 0; free = false;
  crit = false; dealt = 0; killed = false; overkill = 0;
  set(tower: number, e: En, cause: Cause, lineage: number, depth: number, shot: Shot | null, pierced: number, name: string,
    amount: number, critChance: number, critMult: number, forceCrit: boolean, armorIgnore: number, shieldMult: number): void {
    this.tower = tower; this.enemy = e; this.cause = cause; this.lineage = lineage; this.depth = depth; this.proc = PROC[cause];
    this.shot = shot; this.pierced = pierced; this.name = name; this.x = e.x; this.y = e.y;
    this.amount = amount; this.critChance = critChance; this.critMult = critMult; this.forceCrit = forceCrit;
    this.armorIgnore = armorIgnore; this.shieldMult = shieldMult; this.amp = 0; this.free = false;
    this.crit = false; this.dealt = 0; this.killed = false; this.overkill = 0;
  }
}

class CtxImpl implements Ctx<any> {
  private t!: Tw;
  private i!: Inst;
  private lin = 0;
  private dep = 0;
  private pr = 1;
  constructor(private readonly f: Fight) {}
  private rt = 0;
  bind(t: Tw, i: Inst, lineage: number, depth: number, proc: number, root = this.f.curRoot): void { this.t = t; this.i = i; this.lin = lineage; this.dep = depth; this.pr = proc; this.rt = root; }
  get lineage(): number { return this.lin; }
  get depth(): number { return this.dep; }
  get root(): number { return this.rt; }
  perRoot(key: string, max: number): boolean {
    const m = this.f.rootCounts;
    if (m.size > 20000) m.clear();
    const k = `${this.rt}|${this.t.id}|${this.i.impl.id}|${key}`;
    const n = m.get(k) ?? 0;
    if (n >= max) return false;
    m.set(k, n + 1);
    return true;
  }
  discharge(e: Foe, amount: number): void {
    const ev = this.f.emit('discharge', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.tower = this.t.id; ev.amount = amount; ev.name = this.i.impl.id; ev.weapon = this.t.weapon; ev.source = this.i.src; }
  }

  get time(): number { return this.f.time; }
  get dt(): number { return TICK; }
  get tower(): TowerView { return this.t; }
  get s() { return this.t.sheet.stats; }
  stat(id: string): number { return this.t.sheet.stats[id] ?? 0; }
  has(m: string): boolean { return !!this.t.sheet.has[m]; }
  get state(): any { return this.i.state; }
  get target(): Foe | null { const g = this.t.tgt; return g && g.alive ? g : null; }

  random(): number { return this.f.random(); }
  chance(p: number, exact?: boolean): boolean { return this.f.random() < p * (exact ? 1 : this.pr); }

  ready(seconds: number, slot = 0): boolean {
    const cd = this.i.cd, k = slot & 3;
    if (this.f.time < cd[k]) return false;
    cd[k] = this.f.time + seconds;
    return true;
  }
  readyOn(e: Foe, tag: Tag, seconds: number): boolean {
    const en = e as En;
    if (this.f.tagSlot(en, tag.key, this.t.id) >= 0) return false;
    this.f.tagSet(en, tag.key, this.t.id, 1, seconds);
    return true;
  }

  private cause(c: Cause | undefined): Cause { return c ?? (this.i.impl.makes ?? 'effect'); }
  damage(e: Foe, amount: number, o?: DamageOpts): void {
    const a = this.f.newAction(this.t, this.i, 'damage', this.cause(o?.cause), this.lin, this.dep + 1, o?.delay ?? 0);
    if (!a) return;
    a.e = e as En; a.eId = e.id; a.amount = amount; a.crit = o?.crit ?? 'never'; a.armorIgnore = o?.armorIgnore ?? 0; a.shieldMult = o?.shieldMult ?? 1;
    a.packets = o?.beamTicks ? Math.max(1, o.beamTicks * BEAM_PACKET) : 1;
    if (o?.name) a.name = o.name;
  }
  explode(x: number, y: number, radius: number, amount: number, o?: ExplodeOpts): number {
    const a = this.f.newAction(this.t, this.i, 'explode', this.cause(o?.cause ?? 'explosion'), this.lin, this.dep + 1, o?.delay ?? 0);
    if (!a) return 0;
    a.group = this.f.nextGroup();
    a.x = x; a.y = y; a.r = radius; a.amount = amount; a.crit = o?.crit ?? 'never'; a.armorIgnore = o?.armorIgnore ?? 0; a.shieldMult = o?.shieldMult ?? 1;
    a.exclude = o?.exclude ? o.exclude.id : -1; a.excludeEn = (o?.exclude ?? null) as En | null; a.stun = o?.stun ?? 0; a.push = o?.push ?? 0; a.slow = o?.slow ?? 0; a.slowTime = o?.slowTime ?? 0;
    if (o?.name) a.name = o.name;
    return a.group;
  }
  chain(from: Foe, spec: Partial<ChainSpec> & Pick<ChainSpec, 'amount' | 'jumps' | 'range' | 'share'>, delay = 0): void {
    const a = this.f.newAction(this.t, this.i, 'chain', spec.cause ?? 'chain', this.lin, this.dep + 1, delay);
    if (!a) return;
    a.e = from as En; a.eId = from.id; a.x = from.x; a.y = from.y; a.cont = false;
    Object.assign(a.chain, blankChain(), { name: this.i.impl.id }, spec);
    // a stable copy of the shot, valid in the chain's hooks however late it runs
    if (spec.shot) { a.shot.copy(spec.shot as ShotImpl); a.chain.shot = a.shot; } else a.chain.shot = null;
  }
  launch(spec: LaunchSpec): void {
    if (this.t.launchesThisTick >= LIMITS.launchesPerTower) { this.f.drop('launches'); return; }
    const a = this.f.newAction(this.t, this.i, 'launch', spec.cause ?? 'projectile', this.lin, this.dep + 1, spec.delay ?? 0);
    if (!a) return;
    this.t.launchesThisTick++;
    const L = a.launch as LaunchSpec & Record<string, unknown>;
    for (const k of Object.keys(L)) if (k !== 'kind' && k !== 'damage') L[k] = undefined;
    Object.assign(L, spec);
    // the flags of flagsFrom are copied now: from a fire hook it is the core's scratch shot, which the next attack
    // of any tower overwrites before this launch runs
    a.ff0 = spec.flagsFrom ? spec.flagsFrom.flags0 : 0; a.ff1 = spec.flagsFrom ? spec.flagsFrom.flags1 : 0;
    L.flagsFrom = undefined;
  }
  repeat(o?: RepeatOpts): void {
    const a = this.f.newAction(this.t, this.i, 'repeat', o?.asAttack ? 'attack' : 'repeat', this.lin, this.dep + 1, o?.delay ?? 0);
    if (!a) return;
    a.amount = o?.damage ?? 1;
    if (o?.target) { a.e = o.target as En; a.eId = o.target.id; }
    a.shot.reset();
    for (const f of o?.flags ?? []) if (f.word === 0) a.shot.flags0 |= f.bit; else a.shot.flags1 |= f.bit;
    a.shot.look = o?.look ?? '';
  }
  zap(x: number, y: number, e: Foe, amount: number, o?: DamageOpts): void {
    const ev = this.f.emit('chain', x, y);
    if (ev) { ev.x1 = e.x; ev.y1 = e.y; ev.enemy = e.id; ev.tower = this.t.id; ev.name = o?.name ?? this.i.impl.id; ev.amount = amount; ev.weapon = this.t.weapon; ev.source = this.i.src; }
    this.damage(e, amount, { ...o, cause: o?.cause ?? 'chain' });
  }
  stun(e: Foe, seconds: number): void { this.f.stunE(e as En, seconds, this.t); }
  disrupt(e: Foe, seconds: number): void { this.f.disruptE(e as En, seconds, this.t); }
  slow(e: Foe, share: number, seconds: number): void { this.f.slowE(e as En, share, seconds, this.t); }
  push(e: Foe, tiles: number): void { this.f.pushE(e as En, tiles, this.t); }
  burn(e: Foe, dps: number, seconds: number, name?: string): void { this.f.burnE(e as En, this.t, name ?? this.i.impl.id, dps, seconds, this.i.src); }
  zone(spec: ZoneSpec): Zone { return this.f.newZone(this.t, this.i, spec); }
  link(spec: LinkSpec): Link {
    const pj = spec.from instanceof Pj ? spec.from : null;
    const l = this.f.newLink(this.t, this.i, spec.kind, spec.look ?? '', spec.a as En | null, spec.b as En, spec.seconds, spec.dps ?? 0, spec.width ?? 0.08, pj);
    l.toA = spec.toA ?? true;
    return linkFacade(l);
  }
  projectiles(): readonly ProjectileView[] { return this.f.projectiles.filter((p) => p.alive && p.owner === this.t); }
  tagged(tag: Tag): readonly Foe[] {
    const src = this.src(tag);
    return this.f.enemies.filter((e) => e.alive && this.f.tagSlot(e, tag.key, src) >= 0);
  }
  incoming(e: Foe): number { return this.f.incomingAt(this.t, e as En); }
  zones(): readonly Zone[] { return this.f.fields.filter((z) => z.alive && z.owner === this.t && z.inst === this.i); }
  links(): readonly Link[] { return this.f.links.filter((l) => l.alive && l.owner === this.t && l.inst === this.i).map(linkFacade); }

  tag(e: Foe, tag: Tag): number {
    const k = this.f.tagSlot(e as En, tag.key, this.src(tag));
    return k < 0 ? 0 : (e as En).tVal[k];
  }
  private src(tag: Tag): number { return tagDefByKey(tag.key).perTower ? this.t.id : 0; }
  addTag(e: Foe, tag: Tag, amount: number, seconds?: number): number {
    const en = e as En;
    if (!en.alive && en !== this.f.dying) return 0;
    const v = this.tag(e, tag) + amount;
    this.f.tagSet(en, tag.key, this.src(tag), v, seconds);
    const def = tagDefByKey(tag.key);
    if (def.max !== undefined) {
      const max = typeof def.max === 'number' ? def.max : this.stat(def.max);
      if (max > 0 && v >= max) {   // every add at or above max: a full hook that waits (a cooldown) gets its turn later
        const a = this.f.newAction(this.t, null, 'full', 'effect', this.lin, this.dep, 0);
        if (a) { a.lineage = this.lin; a.e = en; a.eId = en.id; a.tagKey = tag.key; }
      }
    }
    return v;
  }
  setTag(e: Foe, tag: Tag, value: number, seconds?: number): void { if ((e as En).alive || e === this.f.dying) this.f.tagSet(e as En, tag.key, this.src(tag), value, seconds); }
  clearTag(e: Foe, tag: Tag): void {
    const en = e as En;
    const k = this.f.tagSlot(en, tag.key, this.src(tag));
    if (k >= 0) en.tKey[k] = -1;
  }

  flag(shot: Shot, f: ShotFlag): void { if (f.word === 0) shot.flags0 |= f.bit; else shot.flags1 |= f.bit; }
  flagged(shot: Shot | null, f: ShotFlag): boolean { return !!shot && ((f.word === 0 ? shot.flags0 : shot.flags1) & f.bit) !== 0; }

  hold(on: boolean): void { this.t.hold = on; }
  meter(m: Meter, value: number): void {
    const v = Math.max(0, Math.min(1, value));
    if (m === 'spin') this.t.spin = v; else if (m === 'focus') this.t.focus = v; else if (m === 'lock') this.t.lock = v; else this.t.charge = v;
    this.t.meterBy[m] = this.i.impl.id;
  }
  pips(filled: number, max: number): void { this.t.pips = filled; this.t.pipsMax = max; this.t.meterBy.pips = this.i.impl.id; }
  get range(): number { return this.t.rangeTiles; }
  dot(e: Foe, dps: number, seconds: number, o?: { name?: string; stacks?: number }): void {
    this.f.dotE(e as En, this.t, o?.name ?? this.i.impl.id, dps, seconds, Math.max(1, Math.floor(o?.stacks ?? 1)), this.i.src);
  }
  show(x: number, y: number, r = 0, x1 = x, y1 = y, e: Foe | null = null): void {
    const ev = this.f.emit('effect', x, y);
    if (ev) { ev.x1 = x1; ev.y1 = y1; ev.r = r; ev.tower = this.t.id; ev.enemy = e ? e.id : -1; ev.name = this.i.impl.id; ev.weapon = this.t.weapon; ev.source = this.i.src; }
  }

  near(x: number, y: number, r: number, exclude?: Foe | null, seen?: boolean): readonly Foe[] {
    const q = this.f.query(x, y, r, true, (exclude ?? null) as En | null);
    if (!seen) return q;
    let w = 0;
    for (let k = 0; k < q.length; k++) if (!q[k].hidden) q[w++] = q[k];
    q.length = w;
    return q;
  }
  line(x0: number, y0: number, x1: number, y1: number, w: number): readonly Foe[] { return this.f.queryLine(x0, y0, x1, y1, w); }
  nearest(x: number, y: number, r: number, exclude?: Foe | null): Foe | null { return this.f.nearestEn(x, y, r, (exclude ?? null) as En | null); }
  strongest(x: number, y: number, r: number, exclude?: Foe | null): Foe | null { return this.f.strongestEn(x, y, r, (exclude ?? null) as En | null); }
  /** Selection: hidden enemies are left out (ctx.near and ctx.line are geometry and keep them). */
  inRange(): readonly Foe[] {
    const q = this.f.query(this.t.x, this.t.y, this.t.rangeTiles, true, null);
    let w = 0;
    for (let k = 0; k < q.length; k++) if (!q[k].hidden) q[w++] = q[k];
    q.length = w;
    return q;
  }
  densest(r: number): { x: number; y: number; n: number } {
    const list = this.inRange();
    let bx = this.t.x, by = this.t.y, bn = 0;
    for (const e of list) {
      let n = 0;
      for (const o of list) if (Math.hypot(o.x - e.x, o.y - e.y) <= r) n++;
      if (n > bn) { bn = n; bx = e.x; by = e.y; }
    }
    return { x: bx, y: by, n: bn };
  }
}

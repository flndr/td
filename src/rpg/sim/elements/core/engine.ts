// The element core: the application resolver, the status lifecycle, the triggers and their deterministic order, the
// primitives (ElementCtx), ground zones, gravity, deaths. Owner: CORE. The fight (../../fight.ts) calls it through a
// few small hooks and gives it an ElementHost; element owners never edit this file.
//
// THE ORDER OF A TICK (fight.step), as far as elements go:
//   moveEnemies -> moveStep (pull orders carried out, before the spatial buckets are made) -> bucket ->
//   statusStep (every ELEMENT_LIMITS.tick s: damage over time, decay, expiry; 'tick' and 'expire' abilities) ->
//   towers fire, projectiles fly, the weapons' zones and links (every hit of a tower with an element applies
//   build-up in the damage pipeline: applyHit, BEFORE the hit's kill is processed, so a lethal hit still qualifies
//   its enemy for on-death effects; nothing else of an element runs inside a hit: thresholds and tower triggers
//   are queued) -> the weapons' action queue -> step(): the element zones tick, then the queued triggers, then
//   the deaths of the tick (each enemy's death once, in the order they died; deaths caused by these effects join
//   the end of the list and are processed in the same pass), repeated until nothing is left (bounded) ->
//   splitters' riders -> sweep.
import { ELEMENT_IDS, type ElementDef, type ElementId } from '../../../contract';
import { ELEMENTS } from '../../../data';
import type { FightEvent, FightEventType, Foe, Stats } from '../../contract';
import { defineTag } from '../../registry';
import { CAPS, ELEMENT_LIMITS as LIM, STATUS_RULE, refHit } from '../../rules';
import { liveRhythm } from '../../../model/band';
import { CD_SLOTS, ElemState, NC, NE } from './state';
import { EK, SK, type TelemetryRecorder } from '../../telemetry';
import type {
  ChainOpts, CoreTower, ElementAbility, ElementCtx, ElementDamageOpts, ElementHit, ElementImpl, ElementTrigger,
  ElementZone, ElementZoneSpec, ExplodeOpts, SetOpts, SpreadOpts, TowerElement,
} from './types';

/* ---------------------------------------------------------------- the fight as the core sees it */

/** The fight's own status class (one classification for the whole game: STATUS_RULE's). */
export type EnemyClass = 'normal' | 'large' | 'champion' | 'boss';
export interface CoreEnemy extends Foe {
  el: ElemState | null;
  statusClass(): 'normal' | 'large' | 'champion' | 'boss';
}
/** What the fight gives the element core (fight.ts builds it once). */
export interface ElementHost {
  readonly time: number;
  readonly tick: number;
  readonly enemies: readonly CoreEnemy[];
  random(): number;
  tower(id: number): CoreTower | null;
  /** Alive enemies within r of (x, y) (their radius counts): a ring buffer, valid until 8 more queries. */
  query(x: number, y: number, r: number, exclude: CoreEnemy | null): readonly CoreEnemy[];
  /** Elemental damage through the whole damage pipeline (cause 'element', source 'element'), credited to t. */
  damage(t: CoreTower, e: CoreEnemy, amount: number, name: string, armorIgnore: number, shieldMult: number, el: ElementId): void;
  /** `quiet`: a renewal; the 'slow' event is emitted only when the slow starts or its share changes. */
  slow(e: CoreEnemy, share: number, seconds: number, t: CoreTower | null, quiet?: boolean): void;
  /** A stun under the boss rule; returns the seconds it took (0 if refused). */
  stun(e: CoreEnemy, seconds: number, t: CoreTower | null): number;
  tag(e: CoreEnemy, key: number, tower: number): number;
  /** `quiet`: no 'mark' event (a renewal at the same value). */
  tagSet(e: CoreEnemy, key: number, tower: number, value: number, seconds: number, quiet?: boolean): void;
  /** Moves e back along the lane by `tiles` (never below 0) and puts it there. */
  laneBack(e: CoreEnemy, tiles: number): void;
  /** The lane distance of the lane's point nearest (x, y). */
  laneD(x: number, y: number): number;
  emit(type: FightEventType, x: number, y: number): FightEvent | null;
  drop(why: string, n?: number): void;
  assist(e: CoreEnemy, t: CoreTower): void;
}

/* ---------------------------------------------------------------- constants */

const TRIGGERS: readonly ElementTrigger[] = ['apply', 'hit', 'attack', 'impact', 'statusApplied', 'threshold', 'tick', 'expire', 'shieldBroken', 'death', 'zoneEnter', 'zoneTick', 'zoneExpire'];
const T = Object.fromEntries(TRIGGERS.map((t, i) => [t, i])) as Record<ElementTrigger, number>;
/** The Beam (the BALANCE pass): its sheet's direct DPS leaves out Focus, which multiplies its damage while it holds
 *  one target (about x8 on a boss at level 40). Elemental damage sized from the sheet would be worth almost nothing
 *  on the boss gun, so the damage over time on the enemy a tower is holding grows with that tower's live Focus:
 *  x (1 + Focus bonus). Only that enemy: spreads, explosions and zones stay sized from the sheet (a Beam's area
 *  effects in a crowd do not grow). 1 for every other weapon (their towers have no Focus). */
export function heldFocus(t: CoreTower, e: Foe): number {
  const f = t.focus;
  if (!(f > 0) || t.target !== e.id) return 1;
  return 1 + f * Math.max(0, t.sheet.stats['beam.focusMax'] ?? 0) / 100;
}
/** The enemy's status-time multiplier (Resistant 0.5; the fight's EnemyView.statusTime). Slows, stuns (a freeze) and
 *  tags (shred, expose) go through the fight, which applies it itself; the core applies it to its own durations: the
 *  element meters and the healing and regeneration cuts. */
/** A hidden enemy (a Phantom's cloak): nothing aims at it, area effects still reach it (the fight's rule). */
const hidden = (e: Foe): boolean => !!(e as { hidden?: number }).hidden;
const timeOf = (e: Foe): number => (e as { statusTime?: number }).statusTime ?? 1;
export const TRIGGER_BITS = Object.fromEntries(TRIGGERS.map((t, i) => [t, 1 << i])) as Record<ElementTrigger, number>;
const TICKS_PER_STATUS = Math.max(1, Math.round(LIM.tick * 60));
const K_OF = Object.fromEntries(ELEMENT_IDS.map((id, k) => [id, k])) as Record<ElementId, number>;
/** The element step's work a tick and its queues (finding 5 of the review). TO MOVE into ELEMENT_LIMITS in rules.ts
 *  (ENGINE owns rules.ts in this round): `work: { units: 300, spare: 0.25 }, queue: { enemy: 4000, deaths: 2000 }`. A unit is
 *  one enemy trigger or death run, plus one per enemy its effects reach (an explosion's targets, a spread's, a chain's
 *  jumps, a pull's), plus one per zone or single damage: deterministic, and close to the time it costs.
 *  Read from there as soon as it exists. */
const LIMX = LIM as unknown as { work?: { units: number; spare?: number }; queue?: { enemy: number; deaths: number } };
/** `spare`: once a tower has used all but this share of its effects a tick (actionsPerTower), or the tick all but
 *  this share of actionsPerTick, no more queued work starts in this tick: it waits instead of being dropped. */
const WORK = LIMX.work ?? { units: 300, spare: 0.25 };
const QUEUE = LIMX.queue ?? { enemy: 4000, deaths: 2000 };
/** The two, for the tests (they may lower them for a case and put them back). */
export const ELEMENT_WORK = { work: WORK, queue: QUEUE };

/** A dead enemy kept for a death effect that waits past its tick (the fight reuses the enemy object itself). */
class DeadEnemy {
  id = 0; alive = false; kind: Foe['kind'] = 'mite'; rank: Foe['rank'] = 'normal'; wave = 0;
  x = 0; y = 0; hx = 0; hy = 1; r = 0; d = 0; walk = 0; hp = 0; maxHp = 0; shield = 0; maxShield = 0; armor = 0;
  status = 0; charge = 0; lock = 0; flash = 0;
  el: ElemState | null = null;
  private cls: 'normal' | 'large' | 'champion' | 'boss' = 'normal';
  statusClass(): 'normal' | 'large' | 'champion' | 'boss' { return this.cls; }
  copy(e: CoreEnemy): void {
    this.id = e.id; this.kind = e.kind; this.rank = e.rank; this.wave = e.wave; this.x = e.x; this.y = e.y; this.hx = e.hx; this.hy = e.hy;
    this.r = e.r; this.d = e.d; this.walk = e.walk; this.hp = e.hp; this.maxHp = e.maxHp; this.shield = e.shield; this.maxShield = e.maxShield;
    this.armor = e.armor; this.status = e.status; this.cls = e.statusClass();
    (this.el ??= new ElemState()).copyFrom(e.el!);
  }
}

/** The core's own tags (MODIFY_ARMOR, MODIFY_VULNERABILITY): per tower, summed under the game's caps. */
const SHRED = defineTag({ id: 'element.shred', perTower: true, role: 'shred', keep: 4 });
const EXPOSED = defineTag({ id: 'element.exposed', perTower: true, role: 'exposed', keep: 4 });

interface Entry { ab: ElementAbility; bit: number; slot: number }
interface ElementTable {
  def: ElementDef;
  impl: ElementImpl | null;
  /** mechanic id -> bit */
  bits: Map<string, number>;
  /** abilities by trigger */
  by: Entry[][];
  /** bits of the mechanics that have a threshold ability */
  thrMask: number;
}

/** A queued trigger (tower triggers, thresholds, status applied, shield broken). Pooled. */
class Trig {
  kind = 0; k = 0; tower = -1; e: CoreEnemy | null = null; eId = -1; x = 0; y = 0; amount = 0; land = 1; share = 0; applied = 0; tick = 0;
  cause: ElementHit['cause'] = 'attack'; dealt = 0; crit = false; killed = false; pierced = 0;
}

class ZoneImpl implements ElementZone {
  id = 0; element: ElementId = 'poison'; k = 0; tower = -1; mechanic = ''; x = 0; y = 0; r = 0; born = 0; until = 0;
  dps = 0; apply = 0; slow = 0; pull = 0; power = 1; depth = 0; every = 0.5; next = 0; mask = 0; pot = 0; alive = true; land = 1;
  applyMax = Infinity; shieldMult = 1;
  anchorD = 0;
  readonly seen: number[] = [];
  get pulls(): boolean { return this.pull > 0; }
  end(): void { this.until = -1; }
}

/* ====================================================================================================== */

export class ElementCore {
  private readonly tables: (ElementTable | null)[] = [];
  readonly zones: ZoneImpl[] = [];
  private zoneSeq = 0;
  private readonly trigs: Trig[] = [];
  private trigHead = 0;
  private readonly etrigs: Trig[] = [];
  private etrigHead = 0;
  private readonly trigPool: Trig[] = [];
  private readonly deaths: CoreEnemy[] = [];
  private readonly deathBy: number[] = [];
  private deathHead = 0;
  private readonly pulled: CoreEnemy[] = [];
  private statusT = 0;
  private lastTick = -1;
  private actions = 0;
  private triggers = 0;
  private events = 0;
  private readonly actsBy = new Map<number, number>();
  private readonly ctx: Ctx;
  private readonly buf2: CoreEnemy[] = [];
  private readonly zoneBuf: ElementZone[] = [];
  /** Tests and tools: counters of what ran. */
  readonly counts = { deaths: 0, thresholds: 0, explosions: 0, spreads: 0, zones: 0, pulls: 0, carried: 0 };
  /** The fight's telemetry recorder (null without one; ../../telemetry.ts), and how the elemental damage being dealt
   *  now is dealt (EK: dot, direct, explosion, chain, health, zone), for it. Neither changes anything. */
  tm: TelemetryRecorder | null = null;
  dmgKind = 0;
  /** Enemy triggers and deaths waiting for a later tick (tests, tools). */
  get waiting(): { enemy: number; tower: number; deaths: number } { return { enemy: this.etrigs.length - this.etrigHead, tower: this.trigs.length - this.trigHead, deaths: this.deaths.length - this.deathHead }; }

  constructor(private readonly host: ElementHost, impls: readonly ElementImpl[], defs: Partial<Record<ElementId, ElementDef>> = ELEMENTS) {
    const byId = new Map(impls.map((i) => [i.id, i]));
    for (const id of ELEMENT_IDS) {
      const def = defs[id];
      if (!def) { this.tables.push(null); continue; }
      const impl = byId.get(id) ?? null;
      const bits = new Map<string, number>();
      def.mechanics.forEach((m, i) => bits.set(m.id, 1 << i));
      const by: Entry[][] = TRIGGERS.map(() => []);
      let thrMask = 0;
      impl?.abilities.forEach((ab, i) => {
        const bit = bits.get(ab.mechanic);
        if (!bit) return;   // a mechanic the data does not declare: the coverage test reports it
        by[T[ab.on]].push({ ab, bit, slot: 8 + (i % 8) });
        if (ab.on === 'threshold') thrMask |= bit;
      });
      this.tables.push({ def, impl, bits, by, thrMask });
    }
    this.ctx = new Ctx(this, host);
  }

  /* ---------------------------------------------------------------- towers */

  /** The element part of a tower, taken with its sheet (null without an element). */
  towerOf(t: CoreTower, skip: ReadonlySet<string> | null = null): TowerElement | null {
    const sh = t.sheet.element;
    if (!sh) return null;
    const k = K_OF[sh.def.id];
    const tb = this.tables[k];
    if (!tb) return null;
    const s = t.sheet.stats, st = tb.def.status;
    let mask = 0;
    const mechanics: string[] = [];
    // `skip`: mechanics muted on this tower (FightTest.mute): they stay on the sheet but are not run
    for (const m of tb.def.mechanics) if (t.sheet.has[m.id] && !(skip && skip.has(m.id))) { mask |= tb.bits.get(m.id)!; mechanics.push(m.id); }
    let triggers = 0;
    for (let i = 0; i < TRIGGERS.length; i++) for (const en of tb.by[i]) if (mask & en.bit) triggers |= 1 << i;
    return {
      id: tb.def.id, k, def: tb.def, impl: tb.impl, mask, triggers,
      buildup: Math.max(0, s[st.buildup] ?? 0),
      max: Math.max(1, Math.min(LIM.meterMax, s[st.max] ?? 100)),
      seconds: Math.max(0.1, Math.min(LIM.secondsMax, s[st.seconds] ?? 4)),
      threshold: st.threshold && (mask & tb.thrMask) ? Math.max(0, s[st.threshold] ?? 0) : 0,
      potency: tb.impl ? Math.max(0, tb.impl.potency(s)) : 0,
      mechanics,
    };
  }

  /** A tower was sold: its zones end (its contributions are skipped from now on). */
  towerGone(id: number): void { for (const z of this.zones) if (z.tower === id) z.until = -1; }

  /* ---------------------------------------------------------------- the application resolver (decision 5) */

  /**
   * A hit of tower t's weapon on e (called by the damage pipeline before the hit's kill): build-up by the share of
   * the tower's fire the hit is worth. `shotDamage`: the shot's damage (attacks, repeats, projectiles), else the
   * hit's amount is used.
   */
  applyHit(t: CoreTower, e: CoreEnemy, cause: ElementHit['cause'], pierced: number, shotDamage: number, amount: number, root: number,
    dealt: number, crit: boolean, killed: boolean, land = 1): void {
    const info = t.elem;
    if (!info || !e.alive) return;
    let share = LIM.apply.share[cause] ?? 0;
    if ((cause === 'attack' || cause === 'repeat') && pierced > 0) share = Math.min(share, LIM.apply.pierce);
    let applied = 0;
    if (share > 0 && info.buildup > 0) {
      const s = t.sheet.stats, live = t.live;
      // the rate the tower really fires at: its gun's rhythm band clamps the live rate (what the band cut became
      // damage per shot, which live.damage already carries). Dividing by the rate BOUGHT made a gun above its band
      // (a Gatling: 30 shots a second fired, 63 bought) build 30 a second where every text says 40.
      const rate = Math.min(CAPS.rate, Math.max(0.1, liveRhythm(s, live.rate).rate));
      const continuous = t.sheet.weapon.directDps?.formula === 'continuous';
      const perAttack = Math.max(1e-9, ((s.damage ?? 0) * live.damage) / (continuous ? rate : 1));
      const worth = (shotDamage > 0 ? shotDamage : amount) / perAttack;
      const secs = Math.min(LIM.apply.maxSeconds, Math.max(0, worth) / rate);
      let amt = info.buildup * secs * share;
      // one attack, one application per enemy: the largest of its shares
      const st = this.state(e);
      const k = info.k;
      if (root > 0 && st.lastRoot[k] === root) { const more = Math.max(0, amt - st.lastAmt[k]); st.lastAmt[k] = Math.max(st.lastAmt[k], amt); amt = more; }
      else if (root > 0) { st.lastRoot[k] = root; st.lastAmt[k] = amt; }
      if (amt > 0) {
        const added = this.applyCore(e, k, t, amt, 0, info.mask, info.potency, true, land);
        applied = added;
        if (added > 0 && (info.triggers & TRIGGER_BITS.apply)) { const q = this.queue(T.apply, k, t.id, e, e.x, e.y, added); if (q) q.land = land; }
      }
    }
    if (info.triggers & TRIGGER_BITS.hit) {
      const q = this.queue(T.hit, info.k, t.id, e, e.x, e.y, amount);
      if (q) { q.cause = cause; q.dealt = dealt; q.crit = crit; q.killed = killed; q.pierced = pierced; q.land = land; q.share = share; q.applied = applied; }
    }
  }

  /** ON_ATTACK and the impact of a shot (queued; run after the tick's actions). */
  attack(t: CoreTower, x: number, y: number, target: CoreEnemy | null): void {
    const info = t.elem;
    if (info && (info.triggers & TRIGGER_BITS.attack)) this.queue(T.attack, info.k, t.id, target, x, y, 0);
  }
  impact(t: CoreTower, x: number, y: number, e: CoreEnemy | null): void {
    const info = t.elem;
    if (info && (info.triggers & TRIGGER_BITS.impact)) this.queue(T.impact, info.k, t.id, e, x, y, 0);
  }

  /** ON_SHIELD_BROKEN: a hit took e's last shield. */
  shieldBroken(e: CoreEnemy): void {
    const st = e.el;
    if (!st || !st.mask) return;
    for (let k = 0; k < NE; k++) if ((st.mask & (1 << k)) && this.tables[k]?.by[T.shieldBroken].length) this.queue(T.shieldBroken, k, -1, e, e.x, e.y, 0);
  }

  /** An enemy died (fight.kill). Its effects run in step(), after the attack that killed it. */
  onDeath(e: CoreEnemy, killer: number): void {
    if (!e.el) return;
    this.keepWaiting(e);
    if (!e.el.mask) return;
    if (this.deaths.length - this.deathHead >= QUEUE.deaths) { this.host.drop('element deaths'); return; }
    this.deaths.push(e);
    this.deathBy.push(killer);
  }

  /* ---------------------------------------------------------------- the state */

  state(e: CoreEnemy): ElemState { return e.el ?? (e.el = new ElemState()); }
  /** The fight's status class: 'boss', 'champion' (the Champion tier), 'large' (an archetype of radius 0.2 or more),
   *  'normal'. Since the enemy framework, Elite is a tier with no class of its own: an elite enemy resists elements
   *  like its class (the old 'elite' rows of ELEMENT_LIMITS are no longer read). */
  static classOf(e: CoreEnemy): EnemyClass { return e.statusClass(); }

  /**
   * APPLY_STATUS + ACCUMULATE_BUILDUP for tower t on e: the rules of state.ts. Returns the build-up added.
   * `resist`: apply the class resistance (every application does; false only where the caller already did).
   */
  applyCore(e: CoreEnemy, k: number, t: CoreTower, amount: number, depth: number, mask: number, pot: number, resist = true, land = 1): number {
    if (!e.alive || !(amount > 0) || depth > LIM.depth) return 0;
    const info = t.elem;
    const tb = this.tables[k];
    if (!tb) return 0;
    const st = this.state(e);
    const now = this.host.time;
    const bit = 1 << k;
    const was = (st.mask & bit) !== 0;
    if (!was) st.end(k);
    const tMax = info && info.k === k ? info.max : 100;
    // Resistant ('status effects last half as long'): the element statuses last statusTime as long, too
    const secs = (info && info.k === k ? info.seconds : 4) * timeOf(e);
    st.cap[k] = Math.min(LIM.meterMax, Math.max(was ? st.cap[k] : 0, tMax));
    const add = Math.min(Math.max(0, st.cap[k] - st.meter[k]), amount * (resist ? LIM.resist[ElementCore.classOf(e)] : 1));
    st.meter[k] += add;
    if (this.tm) {
      this.tm.elApply(k, amount, resist ? amount * (1 - LIM.resist[ElementCore.classOf(e)]) : 0, add, st.meter[k], !was);
      if (!was) this.tm.status(SK.element, (e as { arch?: string }).arch ?? 'grunt', t.tm ?? null);
    }
    st.until[k] = Math.max(st.until[k], now + secs);
    st.mask |= bit;
    // the contribution
    const thr = tb.def.status.threshold && (mask & tb.thrMask) ? Math.max(0, t.sheet.stats[tb.def.status.threshold] ?? 0) : 0;
    const base = k * NC;
    let slot = -1, free = -1, weak = -1;
    for (let i = base; i < base + NC; i++) {
      const tw = st.cTower[i];
      if (tw === t.id) { slot = i; break; }
      if (tw < 0 || st.cUntil[i] <= now) { if (free < 0) free = i; continue; }
      if (weak < 0 || st.cPot[i] < st.cPot[weak]) weak = i;
    }
    if (slot >= 0) {
      if (add > 0) st.cLand[slot] = (st.cLand[slot] * st.cAmt[slot] + land * add) / (st.cAmt[slot] + add);
      st.cAmt[slot] += add; st.cPot[slot] = pot; st.cMask[slot] = mask; st.cThr[slot] = thr;
      st.cDepth[slot] = Math.min(st.cDepth[slot], depth); st.cUntil[slot] = Math.max(st.cUntil[slot], now + secs);
    } else {
      const i = free >= 0 ? free : weak >= 0 && pot > st.cPot[weak] ? weak : -1;
      if (i >= 0) { st.cTower[i] = t.id; st.cAmt[i] = add; st.cLand[i] = land; st.cPot[i] = pot; st.cMask[i] = mask; st.cThr[i] = thr; st.cDepth[i] = depth; st.cUntil[i] = now + secs; }
    }
    st.thr[k] = st.lowestThr(k);
    st.fill[k] = st.meter[k] / st.cap[k];
    this.host.assist(e, t);
    if (!was && tb.by[T.statusApplied].length) this.queue(T.statusApplied, k, -1, e, e.x, e.y, 0);
    if (st.thr[k] > 0 && st.meter[k] >= st.thr[k] && !(st.pending & bit) && now - st.thrAt[k] >= LIM.thresholdGuard) {
      // pending only once it is really queued: a refused trigger leaves the threshold free to fire later
      // (the meter it reached travels with it: a decay before it runs, or a wait for a later tick, does not cancel it)
      if (this.queue(T.threshold, k, -1, e, e.x, e.y, st.meter[k])) st.pending |= bit;
    }
    return add;
  }

  consumeCore(e: CoreEnemy, k: number, amount: number): number {
    const st = e.el;
    if (!st || !(st.mask & (1 << k)) || !(amount > 0)) return 0;
    const before = st.meter[k];
    const took = Math.min(before, amount);
    st.meter[k] = before - took;
    st.scale(k, before > 0 ? st.meter[k] / before : 0);
    st.fill[k] = st.cap[k] > 0 ? st.meter[k] / st.cap[k] : 0;
    return took;
  }

  /** The strongest contribution of element k on e that has mechanic `bit` and whose tower still carries element k
   *  (index into the contribution arrays), or -1. `thresholdOnly`: only contributions whose threshold is reached. */
  strongest(st: ElemState, k: number, bit: number, thresholdOnly = false, anyTime = false, reached = 0): number {
    let best = -1;
    const now = this.host.time;
    for (let i = k * NC, n = i + NC; i < n; i++) {
      const id = st.cTower[i];
      if (id < 0 || !(st.cMask[i] & bit)) continue;
      if (!anyTime && st.cUntil[i] <= now && st.mask & (1 << k)) continue;
      if (thresholdOnly && !(st.cThr[i] > 0 && Math.max(st.meter[k], reached) >= st.cThr[i])) continue;
      const t = this.host.tower(id);
      if (!t || !t.alive || !t.elem || t.elem.k !== k) continue;
      if (best < 0 || st.cPot[i] > st.cPot[best]) best = i;
    }
    return best;
  }

  /* ---------------------------------------------------------------- the tick */

  private beginTick(): void {
    if (this.lastTick === this.host.tick) return;
    this.lastTick = this.host.tick;
    this.actions = 0; this.triggers = 0; this.events = 0; this.full = false;
    this.actsBy.clear();
  }

  /** Pull orders carried out (fight.step: after the enemies walk, before the buckets are made). */
  moveStep(): void {
    this.beginTick();
    const list = this.pulled;
    if (!list.length) return;
    const dt = 1 / 60;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i], st = e.el;
      if (!e.alive || !st || !(st.pullLeft > 0)) { if (st) st.pullLeft = 0; continue; }
      const cls = ElementCore.classOf(e);
      const budget = LIM.pull.budget[cls] - st.pullSpent;
      // never past the anchor (enemies walk on meanwhile: the anchor is a place on the lane)
      const m = Math.min(st.pullLeft, st.pullSpeed * dt, LIM.pull.perTick, Math.max(0, budget), Math.max(0, e.d - st.pullTo), e.d);
      if (m > 1e-9) { this.host.laneBack(e, m); st.pullSpent += m; st.pullLeft -= m; st.pullAt = this.host.time; if (this.tm) this.tm.elPulled(st.pullK, m); }
      else st.pullLeft = 0;
      // a pull that ends on a rounding remainder must end at exactly 0: `order()` only lists an enemy again from 0
      if (st.pullLeft > 1e-9) list[w++] = e; else st.pullLeft = 0;
    }
    list.length = w;
  }

  /** Statuses: every ELEMENT_LIMITS.tick seconds, damage over time ('tick' abilities), decay, expiry. */
  /** Every tick, one slice of the enemies (by id, TICKS_PER_STATUS slices): each enemy's statuses tick once every
   *  ELEMENT_LIMITS.tick seconds as before, but the work is spread over the ticks instead of falling on one. */
  statusStep(): void {
    this.beginTick();
    const phase = this.statusT;
    this.statusT = (this.statusT + 1) % TICKS_PER_STATUS;
    this.inStatus = true;
    try { this.statusTicks(TICKS_PER_STATUS / 60, phase); } finally { this.inStatus = false; }
  }
  /** True while the status ticks run: damage and health damage made there do not spend the per-tower effect budget
   *  (they are bounded by the enemies x their statuses x the abilities, once per status tick each), like `dot`. */
  inStatus = false;
  private statusTicks(dt: number, phase: number): void {
    const now = this.host.time;
    const list = this.host.enemies;
    for (let n = 0; n < list.length; n++) {
      const e = list[n], st = e.el;
      if (!e.alive || !st || !st.mask || e.id % TICKS_PER_STATUS !== phase) continue;
      for (let k = 0; k < NE && e.alive; k++) {
        const bit = 1 << k;
        if (!(st.mask & bit)) continue;
        const tb = this.tables[k]!;
        // the status's time is over (or its meter empty): 'expire' runs for the contributions it had, then it ends
        if (now >= st.until[k] || !(st.meter[k] > 0 || st.stacks[k] > 0)) {
          this.runEnemy(T.expire, k, e, 0);
          st.end(k);
          continue;
        }
        // contributions whose time ran out or whose tower is gone (or carries another element now) leave
        let live = 0;
        for (let i = k * NC, m = i + NC; i < m; i++) {
          const id = st.cTower[i];
          if (id < 0) continue;
          const t = this.host.tower(id);
          if (st.cUntil[i] <= now || !t || !t.alive || !t.elem || t.elem.k !== k) { st.cTower[i] = -1; st.cAmt[i] = 0; st.cThr[i] = 0; }
          else live++;
        }
        // nobody owns it any more (every tower that applied it is gone): it ends without a trigger
        if (!live) { st.end(k); continue; }
        st.thr[k] = st.lowestThr(k);
        // decay
        if (tb.def.status.decay) {
          const i = this.strongest(st, k, -1);
          // the decay stat is a share of the meter's most lost a second, in % (as the sheet shows it: "10%")
          const share = i >= 0 ? Math.max(0, this.host.tower(st.cTower[i])!.sheet.stats[tb.def.status.decay] ?? 0) / 100 : 0;
          if (share > 0) { const before = st.meter[k]; st.meter[k] = Math.max(0, before - st.cap[k] * share * dt); st.scale(k, before > 0 ? st.meter[k] / before : 0); }
        }
        st.fill[k] = st.cap[k] > 0 ? st.meter[k] / st.cap[k] : 0;
        if (this.tm) this.tm.elUptime(k, dt);
        this.runEnemy(T.tick, k, e, dt);
      }
    }
  }

  /** After the tick's actions: zones, queued triggers, deaths (see the order at the top). */
  /**
   * After the tick's actions: zones, then the queued triggers and deaths, in order. Enemy triggers (threshold, status
   * applied, shield broken), tower triggers (hit, apply, attack, impact) and deaths run while the tick's work units
   * last (WORK; at least one of each a tick); a mass of thresholds reached at one instant must not make one long tick.
   * The rest wait, in order, for the next ticks: deterministic, nothing lost, nothing starved (first in, first out).
   * A death that waits past this tick is kept as a snapshot (the enemy object itself is reused after the sweep).
   * The queues are bounded (QUEUE): past it a trigger or a death is dropped and counted in FightStats.droppedBy.
   */
  step(): void {
    this.beginTick();
    this.zoneStep();
    // the work of this tick so far (units, see WORK): zones are not deferred (their ticks keep time)
    this.units = 0;
    let first = true;
    for (;;) {
      // enemy triggers first (a hit's threshold runs before that hit's own 'hit' and 'apply' triggers: the hit that
      // freezes an enemy is already brittle), then every tower trigger (they never queue tower triggers), then deaths.
      // At least one enemy trigger and one death run every tick (nothing is starved); the rest while units remain.
      const ran = this.runEnemyTriggers(first);
      const tw = this.runTriggers(first);
      const died = this.runDeaths(first);
      first = false;
      if (ran === 0 && died === 0 && tw === 0) break;   // each round spends units, so this ends
    }
    this.compact(this.trigs, this.trigHead); this.trigHead = 0;
    this.compact(this.etrigs, this.etrigHead); this.etrigHead = 0;
    // deaths that wait: keep them as snapshots, in order
    const rest = this.deaths.length - this.deathHead;
    for (let i = 0; i < rest; i++) {
      const e = this.deaths[this.deathHead + i];
      this.deaths[i] = e instanceof DeadEnemy ? e : this.snapshot(e);
      this.deathBy[i] = this.deathBy[this.deathHead + i];
    }
    this.deaths.length = rest; this.deathBy.length = rest; this.deathHead = 0;
    if (rest > 0) this.counts.carried += rest;
    for (let k = this.zones.length - 1; k >= 0; k--) if (!this.zones[k].alive) this.zones.splice(k, 1);
  }

  /** A trigger carried past its tick (WORK) whose enemy dies while it waits still runs, on a snapshot of the enemy
   *  as it died: a mass of thresholds reached at one instant all happen, only later (nothing is lost). Triggers of the
   *  current tick keep the rule of an unlimited tick: a killed enemy's threshold does not run. Carried triggers are at
   *  the front of each queue (first in, first out), so this looks at those only. */
  private keepWaiting(e: CoreEnemy): void {
    const now = this.host.tick;
    let snap: CoreEnemy | null = null;
    for (const [list, head] of [[this.etrigs, this.etrigHead], [this.trigs, this.trigHead]] as const) {
      for (let i = head; i < list.length; i++) {
        const q = list[i];
        if (q.tick >= now) break;
        if (q.e === e && q.eId === e.id) { if (!snap) { const d = new DeadEnemy(); d.copy(e); snap = d as unknown as CoreEnemy; } q.e = snap; }
      }
    }
  }
  private static dead(e: CoreEnemy | null): boolean { return e instanceof DeadEnemy; }

  private compact(list: Trig[], head: number): void {
    let w = 0;
    for (let i = head; i < list.length; i++) list[w++] = list[i];
    list.length = w;
  }
  private readonly deadPool: DeadEnemy[] = [];
  private snapshot(e: CoreEnemy): DeadEnemy {
    const d = this.deadPool.pop() ?? new DeadEnemy();
    d.copy(e);
    return d;
  }

  /** Queues a trigger. Enemy triggers (threshold, status applied, shield broken) go to their own queue, run at most
   *  WORK.enemy a tick. Null when a queue is full (counted as dropped). */
  private queue(kind: number, k: number, tower: number, e: CoreEnemy | null, x: number, y: number, amount: number): Trig | null {
    this.beginTick();
    const enemy = kind === T.threshold || kind === T.statusApplied || kind === T.shieldBroken;
    const list = enemy ? this.etrigs : this.trigs;
    const waiting = list.length - (enemy ? this.etrigHead : this.trigHead);
    if (waiting >= (enemy ? QUEUE.enemy : LIM.triggersPerTick)) { this.host.drop(enemy ? 'element enemy triggers' : 'element triggers'); return null; }
    this.triggers++;
    const q = this.trigPool.pop() ?? new Trig();
    q.kind = kind; q.k = k; q.tower = tower; q.e = e; q.eId = e ? e.id : -1; q.x = x; q.y = y; q.amount = amount; q.land = 1; q.share = 0; q.applied = 0; q.tick = this.host.tick;
    list.push(q);
    return q;
  }

  /** Work units spent in this tick's element step. */
  units = 0;
  /** A tower (or the tick) is near its effect budget: queued work waits for the next tick (see WORK.spare). */
  private full = false;
  /** Enemy triggers while units remain (at least one if `one`); returns how many ran. */
  private runEnemyTriggers(one: boolean): number {
    let n = 0;
    while (((this.units < WORK.units && !this.full) || (one && n === 0)) && this.etrigHead < this.etrigs.length) {
      const q = this.etrigs[this.etrigHead++];
      n++;
      this.units++;
      const e = q.e && (q.e.alive || ElementCore.dead(q.e)) && q.e.id === q.eId ? q.e : null;
      if (e && e.el && this.tables[q.k]) {
        if (q.kind === T.threshold) { e.el.pending &= ~(1 << q.k); e.el.thrAt[q.k] = this.host.time; this.counts.thresholds++; if (this.tm) this.tm.elThreshold(q.k); }
        this.runEnemy(q.kind, q.k, e, 0, -1, q.amount);
      }
      q.e = null;
      this.trigPool.push(q);
    }
    return n;
  }

  /** Tower triggers while units remain (at least one if `one`); returns how many ran. */
  private runTriggers(one: boolean): number {
    let n = 0;
    while (((this.units < WORK.units && !this.full) || (one && n === 0)) && this.trigHead < this.trigs.length) {
      const q = this.trigs[this.trigHead++];
      n++;
      this.units++;
      const e = q.e && (q.e.alive || ElementCore.dead(q.e)) && q.e.id === q.eId ? q.e : null;
      const tb = this.tables[q.k];
      if (tb) {
        if (q.kind === T.threshold || q.kind === T.statusApplied || q.kind === T.shieldBroken) {
          if (e && e.el) {
            if (q.kind === T.threshold) { e.el.pending &= ~(1 << q.k); e.el.thrAt[q.k] = this.host.time; this.counts.thresholds++; if (this.tm) this.tm.elThreshold(q.k); }
            this.runEnemy(q.kind, q.k, e, 0);
          }
        } else {
          const t = this.host.tower(q.tower);
          if (t && t.alive && t.elem && t.elem.k === q.k) this.runTower(q, t, e, tb);
        }
      }
      q.e = null;
      this.trigPool.push(q);
    }
    return n;
  }

  private readonly hitObj = { enemy: null as unknown as Foe, x: 0, y: 0, cause: 'attack' as ElementHit['cause'], amount: 0, dealt: 0, crit: false, killed: false, pierced: 0, share: 0, applied: 0 };
  private readonly atkObj = { x: 0, y: 0, target: null as Foe | null };
  private runTower(q: Trig, t: CoreTower, e: CoreEnemy | null, tb: ElementTable): void {
    const info = t.elem!;
    for (const en of tb.by[q.kind]) {
      if (!(info.mask & en.bit)) continue;
      this.ctx.bind(t, q.k, info.mask, info.potency, 0, -1, en.ab.mechanic, q.kind === T.hit || q.kind === T.apply ? q.land : 1);
      const ab = en.ab;
      switch (ab.on) {
        case 'apply': if (e) ab.run(this.ctx, e, q.amount); break;
        case 'hit': {
          // a killing hit's enemy is dead but readable in its own tick; once it waited past it, the object is reused
          if (!e && (!q.killed || q.tick !== this.host.tick)) break;
          const H = this.hitObj;
          H.enemy = q.e!; H.x = q.x; H.y = q.y; H.cause = q.cause; H.amount = q.amount; H.dealt = q.dealt; H.crit = q.crit; H.killed = q.killed; H.pierced = q.pierced; H.share = q.share; H.applied = q.applied;
          ab.run(this.ctx, H);
          break;
        }
        case 'attack': { const A = this.atkObj; A.x = q.x; A.y = q.y; A.target = e; ab.run(this.ctx, A); break; }
        case 'impact': ab.run(this.ctx, q.x, q.y, e); break;
        default: break;
      }
    }
  }

  /** Runs the enemy trigger `kind` of element k on e: once per mechanic, for the strongest contribution with it. */
  private runEnemy(kind: number, k: number, e: CoreEnemy, dt: number, killer = -1, reached = 0): void {
    const tb = this.tables[k];
    const st = e.el;
    if (!tb || !st) return;
    const list = tb.by[kind];
    for (let a = 0; a < list.length; a++) {
      const en = list[a];
      const i = this.strongest(st, k, en.bit, kind === T.threshold, kind === T.expire || kind === T.death, reached);
      if (i < 0) continue;
      const cd = en.ab.cooldown;
      if (cd && kind !== T.death) {
        const c = k * CD_SLOTS + en.slot;
        if (this.host.time < st.cd[c]) continue;
        st.cd[c] = this.host.time + cd;
      }
      const t = this.host.tower(st.cTower[i])!;
      this.ctx.bind(t, k, st.cMask[i], st.cPot[i], st.cDepth[i], killer, en.ab.mechanic, st.cLand[i]);
      const ab = en.ab;
      if (ab.on === 'tick') ab.run(this.ctx, e, dt);
      else if (ab.on === 'statusApplied' || ab.on === 'threshold' || ab.on === 'expire' || ab.on === 'shieldBroken' || ab.on === 'death') ab.run(this.ctx, e);
      if (kind !== T.death && kind !== T.expire && !e.alive && !ElementCore.dead(e)) return;
    }
  }

  /** Deaths while units remain (at least one if `one`); returns how many ran. */
  private runDeaths(one: boolean): number {
    let done = 0;
    while (((this.units < WORK.units && !this.full) || (one && done === 0)) && this.deathHead < this.deaths.length) {
      done++;
      this.units++;
      const e = this.deaths[this.deathHead];
      const killer = this.deathBy[this.deathHead];
      this.deathHead++;
      const st = e.el;
      if (!st) continue;
      this.counts.deaths++;
      const mask = st.mask;
      for (let k = 0; k < NE; k++) {
        if (!(mask & (1 << k))) continue;
        if (this.tm) this.tm.elDeath(k);
        if (this.tables[k]?.by[T.death].length) this.runEnemy(T.death, k, e, 0, killer);
      }
      st.mask = 0;   // processed once: its statuses go with it
      if (e instanceof DeadEnemy) { e.el!.clear(); this.deadPool.push(e); }
    }
    return done;
  }

  /* ---------------------------------------------------------------- budgets and events */

  spend(t: CoreTower): boolean {
    this.beginTick();
    const n = this.actsBy.get(t.id) ?? 0;
    if (this.actions >= LIM.actionsPerTick || n >= LIM.actionsPerTower) { this.host.drop('element effects'); return false; }
    this.actions++;
    this.actsBy.set(t.id, n + 1);
    const spare = WORK.spare ?? 0.25;
    if (n + 1 >= LIM.actionsPerTower * (1 - spare) || this.actions >= LIM.actionsPerTick * (1 - spare)) this.full = true;
    return true;
  }
  event(type: FightEventType, x: number, y: number, k: number, t: CoreTower | null, name: string): FightEvent | null {
    if (this.events >= LIM.eventsPerTick) return null;
    this.events++;
    const ev = this.host.emit(type, x, y);
    if (ev) { ev.element = ELEMENT_IDS[k]; ev.tower = t ? t.id : -1; ev.name = name; ev.source = 'element'; ev.weapon = t ? t.weapon : null; }
    return ev;
  }

  /* ---------------------------------------------------------------- zones */

  makeZone(t: CoreTower, k: number, mech: string, mask: number, pot: number, depth: number, spec: ElementZoneSpec, land = 1): ZoneImpl | null {
    const Z = LIM.zones;
    const now = this.host.time;
    const r = Math.max(0.05, Math.min(Z.maxR, spec.r));
    const seconds = Math.max(0, Math.min(Z.maxSeconds, spec.seconds));
    if (!(seconds > 0)) return null;
    // merge with an older zone of the same tower and mechanic nearby
    if (spec.merge !== false) for (const z of this.zones) {
      if (!z.alive || z.tower !== t.id || z.mechanic !== mech || z.until <= now) continue;
      if (Math.hypot(z.x - spec.x, z.y - spec.y) <= Z.merge * Math.max(z.r, r)) {
        z.until = Math.max(z.until, now + seconds); z.r = Math.max(z.r, r);
        z.dps = Math.max(z.dps, spec.dps ?? 0); z.apply = Math.max(z.apply, spec.apply ?? 0); z.slow = Math.max(z.slow, spec.slow ?? 0); z.pull = Math.max(z.pull, spec.pull ?? 0);
        if (this.tm) this.tm.elZone(k, true);
        const ev = this.event('elementZone', z.x, z.y, k, t, mech);
        if (ev) { ev.r = z.r; ev.amount = z.until - now; }
        return z;
      }
    }
    // allowances: the oldest gives way
    let mine = 0, oldest: ZoneImpl | null = null, oldestAll: ZoneImpl | null = null, all = 0;
    for (const z of this.zones) {
      if (!z.alive || z.until <= now) continue;
      all++;
      if (!oldestAll || z.born < oldestAll.born) oldestAll = z;
      if (z.tower === t.id) { mine++; if (!oldest || z.born < oldest.born) oldest = z; }
    }
    if (mine >= Z.perTower && oldest) { this.expireZone(oldest); this.host.drop('element zones (oldest gave way)'); }
    else if (all >= Z.total && oldestAll) { this.expireZone(oldestAll); this.host.drop('element zones (oldest gave way)'); }
    const z = new ZoneImpl();
    z.id = ++this.zoneSeq; z.element = ELEMENT_IDS[k]; z.k = k; z.tower = t.id; z.mechanic = mech;
    z.x = spec.x; z.y = spec.y; z.r = r; z.born = now; z.until = now + seconds;
    z.dps = Math.max(0, spec.dps ?? 0); z.apply = Math.max(0, spec.apply ?? 0); z.slow = Math.max(0, spec.slow ?? 0); z.pull = Math.max(0, spec.pull ?? 0);
    z.power = Math.max(0, Math.min(1, spec.power ?? 1)); z.every = Math.max(Z.minEvery, spec.every ?? Z.every); z.next = now + 1 / 60;
    z.mask = mask; z.pot = pot; z.depth = Math.min(LIM.depth, depth); z.land = land;
    z.applyMax = spec.applyMax ?? Infinity;
    z.shieldMult = Math.max(LIM.shieldMult.min, Math.min(LIM.shieldMult.max, spec.shieldMult ?? 1));
    z.anchorD = z.pull > 0 ? this.host.laneD(z.x, z.y) : 0;
    this.zones.push(z);
    this.counts.zones++;
    if (this.tm) this.tm.elZone(k, false);
    const ev = this.event('elementZone', z.x, z.y, k, t, mech);
    if (ev) { ev.r = r; ev.amount = seconds; }
    return z;
  }

  private expireZone(z: ZoneImpl): void {
    if (!z.alive) return;
    z.alive = false;
    if (this.tm) this.tm.elZoneEnd(z.k, this.host.time - z.born, z.seen.length);
    const t = this.host.tower(z.tower);
    const tb = this.tables[z.k];
    if (!t || !t.alive || !tb) return;
    for (const en of tb.by[T.zoneExpire]) {
      if (en.ab.mechanic !== z.mechanic || !(z.mask & en.bit) || en.ab.on !== 'zoneExpire') continue;
      this.ctx.bind(t, z.k, z.mask, z.pot, z.depth, -1, z.mechanic, z.land);
      en.ab.run(this.ctx, z);
    }
  }

  private zoneStep(): void {
    const now = this.host.time;
    const Z = LIM.zones;
    for (let zi = 0; zi < this.zones.length; zi++) {
      const z = this.zones[zi];
      if (!z.alive) continue;
      const t = this.host.tower(z.tower);
      if (!t || !t.alive || now >= z.until) { this.expireZone(z); z.alive = false; continue; }
      if (now < z.next) continue;
      z.next += z.every;
      if (z.next < now) z.next = now + z.every;
      const tb = this.tables[z.k]!;
      const list = this.copy(this.buf2, this.host.query(z.x, z.y, z.r, null), Z.targets);
      let pulled = 0;
      for (const e of list) {
        if (!e.alive) continue;
        const st = this.state(e);
        // capped overlap: at most Z.overlap zones of this element count on one enemy per window
        if (now - st.zoneWin[z.k] >= Z.every - 1e-9) { st.zoneWin[z.k] = now; st.zoneCnt[z.k] = 0; }
        if (st.zoneCnt[z.k] >= Z.overlap) continue;
        st.zoneCnt[z.k]++;
        const first = z.seen.length < 256 && !z.seen.includes(e.id);
        if (first) z.seen.push(e.id);
        if (this.tm) this.tm.elZoneHit(z.k);
        this.dmgKind = EK.zone;
        if (z.dps > 0) this.host.damage(t, e, z.dps * z.every * z.land, z.mechanic, 1, z.shieldMult, z.element);
        if (!e.alive) continue;
        if (z.apply > 0) {
          // at most up to applyMax on this enemy (Fire's Scorched Earth keeps passing enemies burning low)
          const room = z.applyMax - (st.mask & (1 << z.k) ? st.meter[z.k] : 0);
          if (room > 0) this.applyCore(e, z.k, t, Math.min(room, z.apply * z.every), z.depth, z.mask, z.pot, true, z.land);
        }
        if (z.slow > 0) this.host.slow(e, z.slow, z.every + 0.1, t, true);
        // pulled only from ahead of the anchor and within the radius ALONG THE LANE (review finding 10: on a winding
        // lane an enemy near in a straight line can be far along the lane, and the pull would carry it away)
        if (z.pull > 0 && e.d - z.anchorD <= z.r && this.order(e, z.anchorD, z.pull * z.every, z.x, z.y, z.k)) pulled++;
        for (const en of tb.by[first ? T.zoneEnter : T.zoneTick]) {
          if (en.ab.mechanic !== z.mechanic || !(z.mask & en.bit)) continue;
          this.ctx.bind(t, z.k, z.mask, z.pot, z.depth, -1, z.mechanic, z.land);
          const ab = en.ab;
          if ((ab.on === 'zoneEnter' || ab.on === 'zoneTick') && e.alive) ab.run(this.ctx, z, e);
        }
        if (first) for (const en of tb.by[T.zoneTick]) {
          if (en.ab.mechanic !== z.mechanic || !(z.mask & en.bit)) continue;
          this.ctx.bind(t, z.k, z.mask, z.pot, z.depth, -1, z.mechanic, z.land);
          const ab = en.ab;
          if (ab.on === 'zoneTick' && e.alive) ab.run(this.ctx, z, e);
        }
      }
      if (pulled > 0) { this.counts.pulls++; const ev = this.event('elementPull', z.x, z.y, z.k, t, z.mechanic); if (ev) { ev.r = z.r; ev.amount = pulled; } }
    }
  }

  zonesAt(k: number, x: number, y: number, all: boolean): readonly ElementZone[] {
    const out = this.zoneBuf;
    out.length = 0;
    for (const z of this.zones) if (z.alive && z.k === k && (all || Math.hypot(z.x - x, z.y - y) <= z.r)) out.push(z);
    return out;
  }

  /* ---------------------------------------------------------------- gravity */

  /** A pull order on e: back along the lane towards lane distance `to`, `tiles` more (class resistance), never
   *  past it; overlapping orders keep the larger, never a sum. Carried out by moveStep. */
  order(e: CoreEnemy, to: number, tiles: number, ax: number, ay: number, k = -1): boolean {
    if (!e.alive || e.d <= to + 1e-6 || !(tiles > 0)) return false;
    const st = this.state(e);
    const cls = ElementCore.classOf(e);
    const res = LIM.pull.resist[cls];
    const left = Math.min(tiles * res, e.d - to);
    if (left <= 1e-6) return false;
    if (st.pullLeft > 0 && st.pullLeft >= left) return false;
    if (!(st.pullLeft > 0)) this.pulled.push(e);
    st.pullTo = Math.max(0, to); st.pullLeft = left; st.pullSpeed = Math.max(left / 0.4, 1);
    st.pullX = ax; st.pullY = ay; st.pullAt = this.host.time;
    st.pullK = k;
    if (this.tm && k >= 0) this.tm.elPullOrder(k);
    return true;
  }

  /* ---------------------------------------------------------------- reading for the fight and the views */

  copy(out: CoreEnemy[], src: readonly CoreEnemy[], max = Infinity): CoreEnemy[] {
    const n = Math.min(src.length, max);
    out.length = n;
    for (let i = 0; i < n; i++) out[i] = src[i];
    return out;
  }
  /** Heals on e x this (healers). */
  healMul(e: CoreEnemy): number { const st = e.el; return st && this.host.time < st.healCutUntil ? 1 - st.healCut : 1; }
  /** Regeneration (shield recharge) on e x this. */
  regenMul(e: CoreEnemy): number { const st = e.el; return st && this.host.time < st.regenCutUntil ? 1 - st.regenCut : 1; }
  /** Status bits of the element layer (ST_ELEMENT, ST_FROZEN, ST_PULLED). */
  bits(e: CoreEnemy, ELEMENT: number, FROZEN: number, PULLED: number): number {
    const st = e.el;
    if (!st) return 0;
    const now = this.host.time;
    let s = 0;
    if (st.mask) s |= ELEMENT;
    if (now < st.frozenUntil) s |= FROZEN;
    if (now - st.pullAt < LIM.pull.show) s |= PULLED;
    return s;
  }
  table(k: number): ElementDef | null { return this.tables[k]?.def ?? null; }
  private readonly towerCd = new Map<number, Float64Array>();
  /** Per-tower cooldowns of an element (ctx.ready): 8 slots per tower. */
  towerReady(tower: number, k: number, slot: number, seconds: number): boolean {
    let cd = this.towerCd.get(tower);
    if (!cd) { cd = new Float64Array(8).fill(-99); this.towerCd.set(tower, cd); }
    const i = slot & 7;
    void k;
    if (this.host.time < cd[i]) return false;
    cd[i] = this.host.time + seconds;
    return true;
  }
  /** Tests and tools: runs fn with the ctx bound to tower t as its own attack would (its element, its unlocked
   *  mechanics, its potency, depth `depth`). Damage dealt here is real; deaths it causes run at the next step(). */
  probe(t: CoreTower, fn: (ctx: ElementCtx) => void, depth = 0, mechanic = ''): void {
    const info = t.elem;
    if (!info) throw new Error('rpg elements: probe on a tower without an element');
    this.beginTick();
    this.ctx.bind(t, info.k, info.mask, info.potency, depth, -1, mechanic || info.def.mechanics[0]?.id || '', 1);
    fn(this.ctx);
  }
  hasImpl(k: number): boolean { return !!this.tables[k]?.impl; }
  readonly shredTag = SHRED;
  readonly exposedTag = EXPOSED;
  refHit(wave: number): number { return refHit(wave); }
  statusRule(e: CoreEnemy) { return STATUS_RULE[e.statusClass()]; }
}

/* ====================================================================================================== */
/* the ctx: the primitives                                                                                  */
/* ====================================================================================================== */

class Ctx implements ElementCtx {
  private t!: CoreTower;
  private k = 0;
  private mask = 0;
  private pot = 0;
  private dep = 0;
  private kill = -1;
  private mech = '';
  private lnd = 1;
  constructor(private readonly c: ElementCore, private readonly h: ElementHost) {}
  bind(t: CoreTower, k: number, mask: number, pot: number, depth: number, killer: number, mech: string, land: number): void {
    this.t = t; this.k = k; this.mask = mask; this.pot = pot; this.dep = depth; this.kill = killer; this.mech = mech; this.lnd = land;
  }
  get landed(): number { return this.lnd; }
  get time(): number { return this.h.time; }
  get element(): ElementId { return ELEMENT_IDS[this.k]; }
  get tower(): CoreTower { return this.t; }
  get s(): Stats { return this.t.sheet.stats; }
  stat(id: string): number { return this.t.sheet.stats[id] ?? 0; }
  has(m: string): boolean {
    const def = this.c.table(this.k);
    const i = def ? def.mechanics.findIndex((x) => x.id === m) : -1;
    return i >= 0 && (this.mask & (1 << i)) !== 0;
  }
  get depth(): number { return this.dep; }
  get potency(): number { return this.pot; }
  get killer(): number { return this.kill; }
  random(): number { return this.h.random(); }

  meter(e: Foe): number { const st = (e as CoreEnemy).el; return st && st.mask & (1 << this.k) ? st.meter[this.k] : 0; }
  cap(e: Foe): number { const st = (e as CoreEnemy).el; return st && st.mask & (1 << this.k) ? st.cap[this.k] : 0; }
  stacks(e: Foe): number { const st = (e as CoreEnemy).el; return st && st.mask & (1 << this.k) ? st.stacks[this.k] : 0; }
  on(e: Foe, el?: ElementId): boolean { const st = (e as CoreEnemy).el; return !!st && (st.mask & (1 << (el ? K_OF[el] : this.k))) !== 0; }
  classOf(e: Foe): EnemyClass { return ElementCore.classOf(e as CoreEnemy); }

  apply(e: Foe, amount: number, o?: { depth?: number }): number {
    return this.c.applyCore(e as CoreEnemy, this.k, this.t, amount, o?.depth ?? this.dep, this.mask, this.pot, true, this.lnd);
  }
  addStacks(e: Foe, n: number, max: number): number {
    const st = (e as CoreEnemy).el;
    if (!st || !(st.mask & (1 << this.k)) || !e.alive) return 0;
    st.stacks[this.k] = Math.max(0, Math.min(Math.min(max, LIM.stacksMax), st.stacks[this.k] + n));
    if (this.c.tm) this.c.tm.elStacks(this.k, st.stacks[this.k]);
    return st.stacks[this.k];
  }
  consume(e: Foe, amount: number): number { return this.c.consumeCore(e as CoreEnemy, this.k, amount); }
  consumeStacks(e: Foe, n: number): number {
    const st = (e as CoreEnemy).el;
    if (!st) return 0;
    const took = Math.min(st.stacks[this.k], Math.max(0, n));
    st.stacks[this.k] -= took;
    return took;
  }
  tally(e: Foe): number { const st = (e as CoreEnemy).el; return st && st.mask & (1 << this.k) ? st.tally[this.k] : 0; }
  addTally(e: Foe, n: number, max: number): number {
    const st = (e as CoreEnemy).el;
    if (!st || !(st.mask & (1 << this.k)) || !e.alive) return 0;
    st.tally[this.k] = Math.max(0, Math.min(Math.min(max, LIM.stacksMax), st.tally[this.k] + n));
    return st.tally[this.k];
  }
  consumeTally(e: Foe, n: number): number {
    const st = (e as CoreEnemy).el;
    if (!st) return 0;
    const took = Math.min(st.tally[this.k], Math.max(0, n));
    st.tally[this.k] -= took;
    return took;
  }
  left(e: Foe, el?: ElementId): number {
    const st = (e as CoreEnemy).el, k = el ? K_OF[el] : this.k;
    return st && st.mask & (1 << k) ? Math.max(0, st.until[k] - this.h.time) : 0;
  }
  /** The acting tower's own contribution on e (-1 when it has none). */
  private mine(e: Foe): number {
    const st = (e as CoreEnemy).el;
    if (!st || !(st.mask & (1 << this.k))) return -1;
    for (let i = this.k * NC, n = i + NC; i < n; i++) if (st.cTower[i] === this.t.id) return i;
    return -1;
  }
  own(e: Foe): number { const i = this.mine(e); return i < 0 ? 0 : (e as CoreEnemy).el!.cVal[i]; }
  addOwn(e: Foe, n: number, max = LIM.stacksMax): number {
    const i = this.mine(e);
    if (i < 0 || !e.alive) return 0;   // as addStacks: nothing is added to a dead enemy
    const st = (e as CoreEnemy).el!;
    st.cVal[i] = Math.max(0, Math.min(Math.min(max, LIM.stacksMax), st.cVal[i] + n));
    return st.cVal[i];
  }
  takeOwn(e: Foe): number {
    const i = this.mine(e);
    if (i < 0) return 0;
    const st = (e as CoreEnemy).el!, v = st.cVal[i];
    st.cVal[i] = 0;
    return v;
  }
  ready(slot: number, seconds: number): boolean { return this.c.towerReady(this.t.id, this.k, slot, seconds); }
  frozen(e: Foe): boolean { const st = (e as CoreEnemy).el; return !!st && this.h.time < st.frozenUntil; }
  focus(e: Foe): number { return heldFocus(this.t, e); }
  best(e: Foe, stat: string): number {
    const st = (e as CoreEnemy).el;
    let v = 0;
    if (!st || !(st.mask & (1 << this.k))) return v;
    for (let i = this.k * NC, n = i + NC; i < n; i++) {
      const id = st.cTower[i];
      if (id < 0 || st.cUntil[i] <= this.h.time) continue;
      const t = this.h.tower(id);
      if (t && t.alive && t.elem && t.elem.k === this.k) v = Math.max(v, t.sheet.stats[stat] ?? 0);
    }
    return v;
  }
  readyOn(e: Foe, slot: number, seconds: number): boolean {
    const st = this.c.state(e as CoreEnemy);
    const i = this.k * CD_SLOTS + (slot & 7);
    if (this.h.time < st.cd[i]) return false;
    st.cd[i] = this.h.time + seconds;
    return true;
  }

  private shieldOf(o?: ElementDamageOpts): number { return Math.max(LIM.shieldMult.min, Math.min(LIM.shieldMult.max, o?.shieldMult ?? 1)); }
  dot(e: Foe, seconds: number, factor = 1, o?: { shieldMult?: number }): void {
    const sm = this.shieldOf(o);
    const en = e as CoreEnemy, st = en.el, k = this.k;
    if (!st || !e.alive || !(st.mask & (1 << k)) || !(seconds > 0)) return;
    const meter = st.meter[k];
    let sum = 0;
    for (let i = k * NC, n = i + NC; i < n; i++) if (st.cTower[i] >= 0) sum += st.cAmt[i];
    for (let i = k * NC, n = i + NC; i < n && e.alive; i++) {
      const id = st.cTower[i];
      if (id < 0) continue;
      const t = this.h.tower(id);
      if (!t || !t.alive) continue;
      const part = sum > 0 ? st.cAmt[i] / sum : 1 / NC;
      const amount = meter * part * st.cPot[i] * st.cLand[i] * seconds * factor * heldFocus(t, en);
      this.c.dmgKind = EK.dot;
      if (amount > 0) this.h.damage(t, en, amount, this.mech, 1, sm, ELEMENT_IDS[k]);
    }
  }
  damage(e: Foe, amount: number, o?: ElementDamageOpts): void { this.deal(e, amount, o, EK.direct); }
  /** ctx.damage, and ctx.healthDamage through it (`kind` only tells the telemetry which). */
  private deal(e: Foe, amount: number, o: ElementDamageOpts | undefined, kind: number): void {
    if (!e.alive || !(amount > 0) || (!this.c.inStatus && !this.c.spend(this.t))) return;
    this.c.dmgKind = kind;
    this.h.damage(this.t, e as CoreEnemy, amount * this.lnd, o?.name ?? this.mech, o?.armorIgnore ?? 1, this.shieldOf(o), this.element);
  }
  explode(x: number, y: number, r: number, amount: number, o?: ExplodeOpts): number {
    if (!this.c.spend(this.t)) return 0;
    this.c.counts.explosions++;
    const max = Math.min(LIM.explosionTargets, Math.max(0, Math.floor(o?.targets ?? LIM.explosionTargets)));
    const ev = this.c.event('elementExplosion', x, y, this.k, this.t, o?.name ?? this.mech);
    if (ev) { ev.r = r; ev.amount = amount; ev.enemy = o?.exclude ? o.exclude.id : -1; }
    const list = this.pick(this.bufX, x, y, r, o?.exclude ?? null, max);
    let n = 0;
    const sm = this.shieldOf(o), ai = o?.armorIgnore ?? 1, name = o?.name ?? this.mech;
    this.c.units += list.length;
    for (const e of list) {
      if (!e.alive) continue;
      n++;
      this.c.dmgKind = EK.explosion;
      if (amount > 0) this.h.damage(this.t, e, amount * this.lnd, name, ai, sm, this.element);
      if (e.alive && (o?.apply ?? 0) > 0) this.c.applyCore(e, this.k, this.t, o!.apply!, this.dep + 1, this.mask, this.pot, true, this.lnd);
    }
    if (this.c.tm) this.c.tm.elExplode(this.k, n);
    return n;
  }
  spread(x: number, y: number, r: number, amount: number, o?: SpreadOpts): number {
    if (!(amount > 0) || this.dep + 1 > LIM.depth || !this.c.spend(this.t)) return 0;
    this.c.counts.spreads++;
    const max = Math.min(LIM.spreadTargets, Math.max(0, Math.floor(o?.targets ?? LIM.spreadTargets)));
    const k = this.k, below = o?.below, clean = !!o?.clean, filter = o?.filter;
    // the options choose WHO may receive before the nearest are taken (Fire: not burning yet; Radiation: clean only)
    // a spread chooses its receivers: never a hidden enemy (a Phantom keeps what it has, and takes zones and blasts)
    const pred = (e: CoreEnemy): boolean => {
      if (hidden(e)) return false;
      const st = e.el, on = !!st && (st.mask & (1 << k)) !== 0;
      if (clean && on) return false;
      if (below !== undefined && on && st!.meter[k] >= below) return false;
      return !filter || filter(e);
    };
    const list = this.pick(this.bufS, x, y, r, o?.exclude ?? null, max, pred);
    this.c.units += list.length;
    const now = this.h.time;
    // the receivers (alive, past their spread guard), then the spreadShare cap on what they get together (types.ts)
    let w = 0;
    for (let i = 0; i < list.length; i++) { const e = list[i]; if (e.alive && !(now - this.c.state(e).spreadAt[k] < LIM.spreadGuard)) list[w++] = e; }
    list.length = w;
    if (!w) return 0;
    const src = o?.exclude ? (o.exclude as CoreEnemy).el : null;
    if (!o?.burst && src && (src.mask & (1 << k))) amount = Math.min(amount, LIM.spreadShare * src.meter[k] / w);
    if (!(amount > 0)) return 0;
    let n = 0;
    for (const e of list) {
      if (!e.alive) continue;
      const st = this.c.state(e);
      const got = this.c.applyCore(e, this.k, this.t, amount, this.dep + 1, this.mask, this.pot, true, this.lnd);
      if (got <= 0 && !(st.mask & (1 << this.k))) continue;
      st.spreadAt[this.k] = now;
      n++;
      if (o?.show !== false) { const ev = this.c.event('elementSpread', x, y, this.k, this.t, this.mech); if (ev) { ev.x1 = e.x; ev.y1 = e.y; ev.enemy = e.id; ev.amount = got; } }
    }
    if (this.c.tm && n > 0) this.c.tm.elSpread(this.k, n, this.dep + 1);
    return n;
  }
  chain(from: Foe, o: ChainOpts): number {
    if (!this.c.spend(this.t)) return 0;
    const jumps = Math.min(LIM.chainJumps, Math.max(0, Math.floor(o.jumps)));
    const seen = this.seen;
    seen.length = 0; seen.push(from.id);
    this.chained.length = 0;
    let x = from.x, y = from.y, amount = o.amount, made = 0;
    const sm = this.shieldOf(o), ai = o.armorIgnore ?? 1, name = o.name ?? this.mech;
    for (let j = 0; j < jumps; j++) {
      let best: CoreEnemy | null = null, bd = Infinity;
      for (const e of this.h.query(x, y, o.range, null)) {
        if (seen.includes(e.id) || hidden(e)) continue;   // a jump is aimed: never at a hidden enemy (a Phantom)
        const d = Math.hypot(e.x - x, e.y - y);
        if (d < bd) { bd = d; best = e; }
      }
      if (!best) break;
      seen.push(best.id);
      this.c.units++;
      const ev = this.c.event('elementChain', x, y, this.k, this.t, name);
      if (ev) { ev.x1 = best.x; ev.y1 = best.y; ev.enemy = best.id; ev.amount = amount; }
      x = best.x; y = best.y;
      this.chained.push(best);
      // the build-up first: an enemy the jolt kills carries what it was given into its death effects (they run after)
      if ((o.apply ?? 0) > 0) this.c.applyCore(best, this.k, this.t, o.apply!, this.dep + 1, this.mask, this.pot, true, this.lnd);
      this.c.dmgKind = EK.chain;
      if (amount > 0) this.h.damage(this.t, best, amount * this.lnd, name, ai, sm, this.element);
      amount *= o.falloff ?? 1;
      made++;
    }
    if (this.c.tm) this.c.tm.elChain(this.k, made);
    return made;
  }
  private readonly seen: number[] = [];
  private readonly chained: CoreEnemy[] = [];
  /** The enemies the last chain reached, in order (valid until the next chain). */
  get reached(): readonly Foe[] { return this.chained; }
  healthDamage(e: Foe, share: number, o?: ElementDamageOpts): void {
    const en = e as CoreEnemy;
    if (!e.alive || !(share > 0)) return;
    const H = LIM.health;
    const amount = Math.min(Math.min(share, H.share) * e.maxHp * H.resist[ElementCore.classOf(en)], H.capHits * this.c.refHit(e.wave));
    this.deal(e, amount, o, EK.health);   // in a status tick it spends no effect budget (see ElementCore.inStatus)
  }

  zone(spec: ElementZoneSpec): ElementZone | null {
    if (!this.c.spend(this.t)) return null;
    this.c.units++;
    return this.c.makeZone(this.t, this.k, this.mech, this.mask, this.pot, this.dep + 1, spec, this.lnd);
  }
  zonesAt(x: number, y: number): readonly ElementZone[] { return this.c.zonesAt(this.k, x, y, false); }
  inside(zone: ElementZone): readonly Foe[] { return this.h.query(zone.x, zone.y, zone.r, null); }

  pull(anchor: Foe | { x: number; y: number }, r: number, tiles: number): number {
    const isFoe = 'alive' in anchor;
    const ax = anchor.x, ay = anchor.y;
    const to = isFoe ? (anchor as Foe).d : this.h.laneD(ax, ay);
    const list = this.pick(this.bufP, ax, ay, r, isFoe ? (anchor as Foe) : null, LIM.explosionTargets, (e) => Math.abs(e.d - to) <= r);
    this.c.units += list.length;
    let n = 0;
    for (const e of list) {
      if (!e.alive) continue;
      // along the lane (review finding 10): only enemies at most r ahead of the anchor are pulled, back to it and
      // never past it; those at most r behind it are held (the behind slow); the rest are near only in a straight
      // line (another stretch of a winding lane) and are left alone
      const ahead = e.d - to;
      if (ahead > 1e-6) { if (ahead <= r && this.c.order(e, to, tiles, ax, ay, this.k)) n++; }
      else if (ahead < -0.05 && -ahead <= r) this.h.slow(e, LIM.pull.behindSlow, 0.5, this.t, true);
    }
    this.c.counts.pulls++;
    const ev = this.c.event('elementPull', ax, ay, this.k, this.t, this.mech);
    if (ev) { ev.r = r; ev.amount = n; }
    return n;
  }
  displace(e: Foe, tiles: number): number {
    const en = e as CoreEnemy;
    const before = en.el?.pullLeft ?? 0;
    return this.c.order(en, Math.max(0, e.d - tiles), tiles, e.x, e.y, this.k) ? (en.el!.pullLeft - before) : 0;
  }
  slow(e: Foe, share: number, seconds: number): void { this.h.slow(e as CoreEnemy, share, seconds, this.t, true); }
  freeze(e: Foe, seconds: number): number {
    const en = e as CoreEnemy;
    if (!e.alive || !(seconds > 0)) return 0;
    const st = this.c.state(en);
    const now = this.h.time;
    if (now < st.freezeImmune) return 0;
    const took = this.h.stun(en, seconds, this.t);
    if (!(took > 0)) return 0;
    st.frozenUntil = now + took;
    st.freezeImmune = st.frozenUntil + Math.max(LIM.freeze.immune, this.c.statusRule(en).immune);
    if (this.c.tm) this.c.tm.elFreeze(this.k, took, (e as { arch?: string }).arch ?? 'grunt', this.t.tm ?? null);
    const ev = this.c.event('elementFreeze', e.x, e.y, this.k, this.t, this.mech);
    if (ev) { ev.enemy = e.id; ev.amount = took; }
    return took;
  }
  /** One tower's tag value (shred, expose): the largest while renewed, or with `set` exactly this (it may go down).
   *  A renewal at (about) the same value makes no 'mark' event. */
  private tagValue(e: Foe, key: number, share: number, seconds: number, cap: number, set: boolean): void {
    const en = e as CoreEnemy;
    if (!e.alive || !(share >= 0) || (!set && !(share > 0))) return;
    const old = this.h.tag(en, key, this.t.id);
    const v = Math.min(cap, set ? share : Math.max(share, old));
    if (!(v > 0) && !(old > 0)) return;
    this.h.tagSet(en, key, this.t.id, v, seconds, old > 0 && Math.abs(v - old) < 0.01);
  }
  shred(e: Foe, share: number, seconds: number, o?: SetOpts): void { this.tagValue(e, this.c.shredTag.key, share, seconds, CAPS.shred, !!o?.set); }
  expose(e: Foe, share: number, seconds: number, o?: SetOpts): void { this.tagValue(e, this.c.exposedTag.key, share, seconds, CAPS.damageTaken, !!o?.set); }
  /** One cut per enemy (healing, or regeneration): the strongest wins; its own tower may SET it lower (`set`). */
  healCut(e: Foe, share: number, seconds: number, o?: SetOpts): void {
    const st = this.c.state(e as CoreEnemy), now = this.h.time;
    const v = Math.min(LIM.healCut, Math.max(0, share));
    const mine = st.healCutBy === this.t.id;
    if (now >= st.healCutUntil || v >= st.healCut || (o?.set && mine)) {
      st.healCutUntil = Math.max(now >= st.healCutUntil || (o?.set && mine) ? 0 : st.healCutUntil, now + seconds * timeOf(e));
      st.healCut = v; st.healCutBy = this.t.id;
    }
  }
  regenCut(e: Foe, share: number, seconds: number, o?: SetOpts): void {
    const st = this.c.state(e as CoreEnemy), now = this.h.time;
    const v = Math.min(LIM.regenCut, Math.max(0, share));
    const mine = st.regenCutBy === this.t.id;
    if (now >= st.regenCutUntil || v >= st.regenCut || (o?.set && mine)) {
      st.regenCutUntil = Math.max(now >= st.regenCutUntil || (o?.set && mine) ? 0 : st.regenCutUntil, now + seconds * timeOf(e));
      st.regenCut = v; st.regenCutBy = this.t.id;
    }
  }

  /** Alive enemies within r (their radius counts): the fight's query buffer, valid until 8 more queries. */
  near(x: number, y: number, r: number, exclude?: Foe | null): readonly Foe[] { return this.h.query(x, y, r, (exclude ?? null) as CoreEnemy | null); }
  private readonly bufX: CoreEnemy[] = [];
  private readonly bufS: CoreEnemy[] = [];
  private readonly bufP: CoreEnemy[] = [];
  /** The nearest `max` alive enemies within r, copied into `out` (safe while damage runs further queries). */
  private pick(out: CoreEnemy[], x: number, y: number, r: number, exclude: Foe | null, max: number, pred: ((e: CoreEnemy) => boolean) | null = null): CoreEnemy[] {
    this.c.copy(out, this.h.query(x, y, r, exclude as CoreEnemy | null));
    if (pred) { let w = 0; for (let i = 0; i < out.length; i++) if (pred(out[i])) out[w++] = out[i]; out.length = w; }
    if (out.length > max) {
      out.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y) || a.id - b.id);
      out.length = max;
    }
    return out;
  }
  show(e: Foe | null, x: number, y: number, r = 0): void {
    const ev = this.c.event('elementTrigger', x, y, this.k, this.t, this.mech);
    if (ev) { ev.enemy = e ? e.id : -1; ev.r = r; }
  }
}

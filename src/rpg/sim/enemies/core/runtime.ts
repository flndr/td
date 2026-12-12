// The enemy runtime (ENEMIES_BUILD.md): ability state and cadence, repair through its cap, protection, offspring and
// their queue, boss phases. Owner: ENGINE. The fight (../../fight.ts) owns the enemies and calls in at fixed points of
// its tick: spawned(), step() after the enemies moved and were bucketed, hurt() and phases() inside a hit, died() at a
// death, release() after the tick's actions (so the blast that killed a parent never hits its offspring).
// Everything runs on the fight's fixed tick, in fight seconds: nothing depends on the frame rate.
import type { AbilitySpec, BossDef, EnemyId } from '../../../contract';
import { ST_HIDDEN, type EnemyAbilityImpl, type EnemyCtx, type FightEvent, type FightEventType, type Foe } from '../../contract';
import { ENEMIES } from '../../../data/enemies';
import { OFFSPRING, PROTECT_CAP, REPAIR_CAP, STATUS_FLOOR } from '../../rules';
import { CORE_ABILITIES } from './abilities';
import type { TelemetryRecorder } from '../../telemetry';

/** Ability slots per enemy (archetype, modifiers and boss phase together) and numbers per slot. */
export const MAX_ABILITIES = 6;
/** Repairs remembered per enemy for the one cap (the last second's). */
export const REP_SLOTS = 16;
export const AB_STATE = 4;
// scratch of setAbilities (keep): the old slots' ids, rhythms and state
const OLD_ID: string[] = [];
const OLD_NEXT = new Float64Array(8);
const OLD_S = new Float64Array(8 * 4);
const OLD_USED = new Uint8Array(8);
const KEPT = new Uint8Array(8);

/** What the runtime needs of an enemy (the fight's En implements it). */
export interface REnemy extends Foe {
  id: number; alive: boolean; x: number; y: number; d: number; hp: number; maxHp: number; shield: number; maxShield: number;
  armor: number; wave: number; off: number; pushed: number; speed: number; r: number;
  // the framework's own fields (EnemyView's optional ones, written here)
  arch: EnemyId; child: boolean; hidden: number; cloakNext: number; warnUntil: number;
  protGets: number; protUntil: number; protGive: number; protRadius: number; protectFrom: number;
  readonly repT: Float64Array; readonly repA: Float64Array; readonly repH: Uint8Array; repairedAt: number; repairRate: number; ownRepair: number; repTick: number;
  phase: number; phaseFloor: number; staggerUntil: number; armourHits: number; armorUnit: number;
  abN: number; readonly abSpec: (AbilitySpec | null)[]; readonly abImpl: (EnemyAbilityImpl<any> | null)[];
  readonly abS: Float64Array; readonly abNext: Float64Array;
  status: number; childXp: number; vNow: number; stunUntil: number; bossMul: number; family?: import('../../../contract').FamilyId;
  /** The wave run it belongs to (opaque here). */
  run: unknown;
}

/** One offspring waiting to appear (a death or a lay queued it). */
export interface ChildSpec {
  id: EnemyId; hp: number; xp: number; d: number; off: number; pushed: number; v: number; wave: number; run: unknown;
  parent: number; px: number; py: number; at: number;
}

export interface EnemyHost {
  readonly time: number;
  random(): number;
  query(x: number, y: number, r: number): readonly REnemy[];
  emit(type: FightEventType, x: number, y: number): FightEvent | null;
  drop(why: string, n?: number): void;
  /** Fight time the enemy's wave was sent. */
  waveStart(e: REnemy): number;
  /** Health of a Grunt of wave w (rules.ts gruntHp x the fight's difficulty). */
  gruntHp(w: number): number;
  /** A free place for one more enemy (HARD_CAP; offspring may use the reserve). */
  room(): boolean;
  /** Creates an offspring now (the fight spawns it, lists it, emits 'offspring'). */
  create(p: ChildSpec): REnemy;
  /** True while stunned or frozen (active abilities pause). */
  stunned(e: REnemy): boolean;
  /** The elements' cut on healing (Burn stops repair): x this. */
  healMul(e: REnemy): number;
  /** The elements' cut on its own regeneration: x this. */
  regenMul(e: REnemy): number;
  /** Alive enemies tied to boss b (its guard). */
  guards(b: REnemy): number;
  /** Telemetry only: the element (index) whose healing (heal) or regeneration cut is on e, -1 none. */
  cutElement?(e: REnemy, heal: boolean): number;
}

export class EnemyRuntime {
  private readonly impls = new Map<string, EnemyAbilityImpl<any>>();
  private readonly pending: ChildSpec[] = [];
  /** Enemies that gave protection, by id (to end it when the giver dies or the enemy walks out of its reach). */
  private readonly givers = new Map<number, REnemy>();
  private readonly ctx: Ctx;
  /** Counters for tests and tools. */
  readonly counts = { released: 0, dropped: 0, repaired: 0, refused: 0 };
  /** The fight's telemetry recorder (null without one; ../../telemetry.ts). Reads only. */
  tm: TelemetryRecorder | null = null;

  constructor(private readonly host: EnemyHost, abilities: readonly EnemyAbilityImpl<any>[]) {
    for (const a of [...CORE_ABILITIES, ...abilities]) {
      if (this.impls.has(a.id) && !CORE_ABILITIES.includes(a)) throw new Error(`rpg enemies: ability '${a.id}' registered twice`);
      this.impls.set(a.id, a);
    }
    this.ctx = new Ctx(host, this);
  }

  impl(id: string): EnemyAbilityImpl<any> | null { return this.impls.get(id) ?? null; }

  /** Sets e's ability slots from a list (archetype, modifiers, boss phase) and runs their spawn hooks. */
  setAbilities(e: REnemy, list: readonly AbilitySpec[], fresh: boolean, keep = false): void {
    // keep (a boss's phase change): an ability present before and after keeps its state and its rhythm
    const oldN = keep ? e.abN : 0;
    for (let k = 0; k < oldN; k++) {
      OLD_ID[k] = e.abSpec[k]!.id; OLD_NEXT[k] = e.abNext[k];
      for (let j = 0; j < AB_STATE; j++) OLD_S[k * AB_STATE + j] = e.abS[k * AB_STATE + j];
      OLD_USED[k] = 0;
    }
    let n = 0;
    for (const p of list) {
      const impl = this.impls.get(p.id);
      if (!impl) { this.host.drop(`ability '${p.id}' unknown`); continue; }
      if (n >= MAX_ABILITIES) { this.host.drop('abilities'); break; }
      if (e.child && (p.id === 'onDeath' || p.id === 'lay')) { this.counts.refused++; continue; }   // never from an offspring
      e.abSpec[n] = p; e.abImpl[n] = impl;
      let was = -1;
      for (let k = 0; k < oldN; k++) if (!OLD_USED[k] && OLD_ID[k] === p.id) { was = k; OLD_USED[k] = 1; break; }
      KEPT[n] = was >= 0 ? 1 : 0;
      if (was >= 0) {
        for (let k = 0; k < AB_STATE; k++) e.abS[n * AB_STATE + k] = OLD_S[was * AB_STATE + k];
        e.abNext[n] = OLD_NEXT[was];
      } else {
        for (let k = 0; k < AB_STATE; k++) e.abS[n * AB_STATE + k] = 0;
        const every = impl.every ? impl.every(p) : 0;
        const first = impl.first ? impl.first(p) : every * (0.5 + 0.5 * this.host.random());
        e.abNext[n] = every > 0 ? this.host.time + first : Infinity;
      }
      n++;
    }
    for (let k = n; k < e.abN; k++) { e.abSpec[k] = null; e.abImpl[k] = null; }
    e.abN = n;
    let give = 0, rad = 0;
    for (let k = 0; k < n; k++) { const g = e.abImpl[k]!.gives?.(e.abSpec[k]!); if (g && g.share > give) { give = g.share; rad = g.radius; } }
    e.protGive = give; e.protRadius = rad;
    if (fresh) for (let k = 0; k < n; k++) { const f = e.abImpl[k]!.spawn; if (f && !KEPT[k]) { this.ctx.dt = 0; f(this.ctx, e, e.abSpec[k]!, this.slot(e, k)); } }
  }

  private slot(e: REnemy, k: number): Float64Array { return e.abS.subarray(k * AB_STATE, k * AB_STATE + AB_STATE); }

  /** Offspring e can still release (EnemyView.offspringLeft); -1 for an enemy without a spawning ability. */
  left(e: REnemy): number {
    let n = -1;
    for (let k = 0; k < e.abN; k++) { const f = e.abImpl[k]!.left; if (f) n = Math.max(0, n) + f(e, e.abSpec[k]!, this.slot(e, k)); }
    return n;
  }
  /** Seconds until e's cloak changes, Infinity for an enemy that never hides. */
  cloakIn(e: REnemy): number {
    for (let k = 0; k < e.abN; k++) { const f = e.abImpl[k]!.cloakIn; if (f) return f(this.ctx, e, e.abSpec[k]!, this.slot(e, k)); }
    return Infinity;
  }

  /** Every tick, after the enemies moved and the grid was rebuilt. */
  step(enemies: readonly REnemy[], dt: number): void {
    const time = this.host.time;
    const ctx = this.ctx;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive) continue;
      if (e.protUntil <= time) e.protGets = 0;
      else if (e.protectFrom >= 0 && !this.giverHolds(e)) { e.protGets = 0; e.protUntil = time; e.protectFrom = -1; }
      // its own regeneration, 4 times a second, through the cap
      if (e.ownRepair > 0 && ++e.repTick >= 15) {
        e.repTick = 0;
        if (e.hp < e.maxHp) this.repair(e, e.ownRepair * e.maxHp * 0.25, null);
      }
      if (e.abN === 0) continue;
      const stunned = this.host.stunned(e);
      for (let k = 0; k < e.abN; k++) {
        const impl = e.abImpl[k]!, p = e.abSpec[k]!;
        if (stunned && !impl.passive) { if (e.abNext[k] < Infinity) e.abNext[k] += dt; continue; }
        if (impl.tick) { ctx.dt = dt; impl.tick(ctx, e, p, this.slot(e, k)); }
        if (impl.pulse && time >= e.abNext[k]) {
          const every = impl.every ? impl.every(p) : 0;
          ctx.dt = every;
          e.abNext[k] = every > 0 ? e.abNext[k] + every : Infinity;
          impl.pulse(ctx, e, p, this.slot(e, k));
        }
        if (!e.alive) break;
      }
    }
  }

  /** A hit landed on e (`dealt` shield and health taken). */
  hurt(e: REnemy, dealt: number): void {
    for (let k = 0; k < e.abN; k++) { const f = e.abImpl[k]!.hurt; if (f) { this.ctx.dt = 0; f(this.ctx, e, e.abSpec[k]!, this.slot(e, k), dealt); } }
  }

  /** e died (killer tower id or -1): death hooks (offspring are queued, released after the tick's actions). */
  died(e: REnemy, killer: number): void {
    for (let k = 0; k < e.abN; k++) { const f = e.abImpl[k]!.death; if (f) { this.ctx.dt = 0; f(this.ctx, e, e.abSpec[k]!, this.slot(e, k), killer); } }
  }

  /** Whether e's protection still holds: its giver alive (the same enemy) and e within its radius. */
  private giverHolds(e: REnemy): boolean {
    const g = this.givers.get(e.protectFrom);
    if (!g || !g.alive || g.id !== e.protectFrom) { this.givers.delete(e.protectFrom); return false; }
    if (g.protRadius > 0) { const r = g.protRadius + e.r; if ((g.x - e.x) ** 2 + (g.y - e.y) ** 2 > r * r) return false; }
    return true;
  }

  /** What e really receives a second now (EnemyView.repair): its own regeneration (after the elements' cut, while
   *  hurt) plus the healing it got in the last second, never above the cap. */
  repairNow(e: REnemy): number {
    const time = this.host.time;
    let healed = 0;   // healing by others in the last second
    for (let k = 0; k < REP_SLOTS; k++) if (e.repH[k] && e.repT[k] > time - 1 + 1e-6) healed += e.repA[k];
    const heal = healed / Math.max(1e-9, e.maxHp);
    if (!e.alive || e.hp >= e.maxHp * Math.min(1, e.phaseFloor)) return Math.min(REPAIR_CAP, heal);
    const own = e.ownRepair > 0 ? e.ownRepair * this.host.regenMul(e) : 0;
    return Math.min(REPAIR_CAP, own + heal);
  }

  /** Repair through the one cap: all repair an enemy receives in any one second (the last second, sliding) is at most
   *  REPAIR_CAP of its health, so over T seconds at most REPAIR_CAP x ceil(T); never above its maximum or its boss
   *  phase's line. */
  repair(e: REnemy, amount: number, from: REnemy | null): number {
    if (!e.alive || !(amount > 0)) return 0;
    const time = this.host.time;
    const cap = REPAIR_CAP * e.maxHp;
    let used = 0;
    for (let k = 0; k < REP_SLOTS; k++) if (e.repT[k] > time - 1 + 1e-6) used += e.repA[k];
    const room = Math.max(0, cap - used);
    const top = e.maxHp * Math.min(1, e.phaseFloor);
    // own regeneration reads the elements' regeneration cut, healing by another the healing cut
    const give = Math.max(0, Math.min(amount * (from ? this.host.healMul(e) : this.host.regenMul(e)), room, top - e.hp));
    if (this.tm) {
      // what the elements' cut held back: what it would have given without the cut, less what it gave
      const would = Math.max(0, Math.min(amount, room, top - e.hp));
      const prevented = Math.max(0, would - give);
      this.tm.repair(e.arch, give, from !== null, prevented, prevented > 0 && this.host.cutElement ? this.host.cutElement(e, from !== null) : -1);
    }
    if (!(give > 0)) return 0;
    // the slot of the oldest repair (one in the last second is never overwritten while 16 suffice: 8 a second at most)
    let o = 0;
    for (let k = 1; k < REP_SLOTS; k++) if (e.repT[k] < e.repT[o]) o = k;
    e.repT[o] = time; e.repA[o] = give; e.repH[o] = from ? 1 : 0;
    e.hp += give;
    e.repairedAt = time;
    this.counts.repaired += give;
    if (from) {
      const ev = this.host.emit('heal', e.x, e.y);
      if (ev) { ev.enemy = e.id; ev.x1 = from.x; ev.y1 = from.y; ev.amount = give; ev.name = 'heal'; }
    }
    return give;
  }

  /** Protection: the strongest counts, at most PROTECT_CAP, never on the giver itself. */
  protect(giver: REnemy, e: REnemy, share: number, seconds: number): void {
    // never on the giver itself, and never on a boss (a boss's damage taken is its own: phases, takes)
    if (giver === e || !e.alive || !(share > 0) || e.family === 'boss') return;
    const s = Math.min(PROTECT_CAP, share);
    const time = this.host.time;
    if (e.protUntil <= time || s >= e.protGets) {
      e.protGets = s; e.protUntil = Math.max(e.protUntil, time + seconds);
      e.protectFrom = giver.id; this.givers.set(giver.id, giver);
    } else if (giver.id === e.protectFrom) e.protUntil = Math.max(e.protUntil, time + seconds);
  }

  /** Queues n offspring of `id` from `parent` (refused for an offspring parent and for an unknown id). */
  queue(parent: REnemy, id: EnemyId, n: number, o: { hp: number; spacing?: number; back?: number }): number {
    if (parent.child) { this.counts.refused++; return 0; }
    const def = ENEMIES[id];
    if (!def || def.family !== 'offspring') { this.host.drop(`offspring '${id}' is not an offspring`); return 0; }
    const sp = o.spacing ?? 0.17, back = o.back ?? 0;
    const hp = Math.max(1e-6, o.hp) * this.host.gruntHp(parent.wave);
    for (let k = 0; k < n; k++) {
      this.pending.push({
        id, hp, xp: parent.childXp, d: Math.min(parent.d, Math.max(0.01, parent.d - back - k * sp)),
        off: parent.off, pushed: parent.pushed,
        v: parent.vNow, wave: parent.wave, run: parent.run, parent: parent.id, px: parent.x, py: parent.y, at: this.host.time,
      });
    }
    if (this.tm && n > 0) this.tm.queued(parent.id, n);
    return n;
  }

  /** After the tick's actions: offspring appear (while there is room; one waits at most OFFSPRING.wait seconds). */
  release(): void {
    if (!this.pending.length) return;
    const time = this.host.time;
    let w = 0;
    for (let i = 0; i < this.pending.length; i++) {
      const p = this.pending[i];
      if (this.host.room()) { this.host.create(p); this.counts.released++; continue; }
      if (time - p.at >= OFFSPRING.wait) { this.counts.dropped++; this.host.drop('offspring'); if (this.tm) this.tm.offspringDropped(p.parent); continue; }
      this.pending[w++] = p;
    }
    this.pending.length = w;
  }
  get waiting(): number { return this.pending.length; }
  clear(): void { this.pending.length = 0; }

  /* ------------------------------------------------------------ bosses */

  /** After a hit on a boss: phases by health, in order (a big hit may cross two: one event each), never back. */
  phases(e: REnemy, onPhase: (e: REnemy, k: number) => void): void {
    const def = ENEMIES[e.arch] as BossDef;
    const ph = def.phases;
    if (!ph || e.phase >= ph.length - 1) return;
    while (e.phase < ph.length - 1 && e.hp <= ph[e.phase + 1].at * e.maxHp && e.hp > 0) {
      e.phase++;
      e.phaseFloor = ph[e.phase].at;
      onPhase(e, e.phase);
    }
  }
}

/** Status resistance multipliers, never below STATUS_FLOOR. */
export const statusMul = (v: number): number => Math.max(STATUS_FLOOR, Math.min(1, v));

class Ctx implements EnemyCtx {
  dt = 0;
  constructor(private readonly h: EnemyHost, private readonly rt: EnemyRuntime) {}
  get time(): number { return this.h.time; }
  near(x: number, y: number, r: number): readonly Foe[] { return this.h.query(x, y, r); }
  repair(e: Foe, amount: number, from: Foe | null): number { return this.rt.repair(e as REnemy, amount, from as REnemy | null); }
  protect(giver: Foe, e: Foe, share: number, seconds: number): void { this.rt.protect(giver as REnemy, e as REnemy, share, seconds); }
  release(parent: Foe, id: EnemyId, n: number, o: { hp: number; spacing?: number; back?: number }): number { return this.rt.queue(parent as REnemy, id, Math.max(0, Math.floor(n)), o); }
  cloak(e: Foe, hidden: boolean, next: number): void {
    const en = e as REnemy;
    en.hidden = hidden ? 1 : 0;
    // the bit at once, so mechanics and views agree on the tick it changes
    en.status = hidden ? en.status | ST_HIDDEN : en.status & ~ST_HIDDEN;
    en.cloakNext = this.h.time + next;
    const ev = this.h.emit(hidden ? 'cloakIn' : 'cloakOut', en.x, en.y);
    if (ev) { ev.enemy = en.id; ev.amount = next; ev.name = en.arch; }
  }
  warn(e: Foe, seconds: number): void { const en = e as REnemy; en.warnUntil = Math.max(en.warnUntil, this.h.time + seconds); }
  show(e: Foe, x1 = e.x, y1 = e.y, r = 0): void {
    const ev = this.h.emit('effect', e.x, e.y);
    if (ev) { ev.enemy = e.id; ev.x1 = x1; ev.y1 = y1; ev.r = r; ev.name = (e as REnemy).arch; }
  }
  grunt(e: Foe): number { return this.h.gruntHp(e.wave); }
  takes(e: Foe, mult: number): void {
    const en = e as REnemy;
    if (en.family !== 'boss' || !(mult > 0)) return;
    en.bossMul = Math.max(0.5, Math.min(2, mult));
  }
  guards(boss: Foe): number { return this.h.guards(boss as REnemy); }
  waveStart(e: Foe): number { return this.h.waveStart(e as REnemy); }
  random(): number { return this.h.random(); }
}

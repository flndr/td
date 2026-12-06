// The Beam mastery (tree s:beam): Focus Lock and what its own nodes add. Works on any of the six attacks.
// THE SHARED API for the other implementers is the export list below; SHARED.md says the same in words. Keep the
// ids stable.
//
// The Lock: while a tower stays on one target its Lock fills over beam.lockTime seconds (0 -> 1). A target switch
// keeps beam.lockKeep % of it (Residual Lock; Singularity Lens keeps none). The fill lives on the tower
// (TowerView.lock, ctx.tower.lock) and on the enemy it belongs to (the tag 'beam.lock', which also feeds
// EnemyView.lock). When it fills, the core's `full` hook runs ONCE per fill for every mechanic of the tower, with the
// tag 'beam.lock' and the target. What a full Lock gives is the pairing's, scaled by beam.lockPower / 100.
import type { Ctx, Foe, Tag } from '../../contract';
import { defineMechanic, defineTag } from '../../registry';
import { leaving, live, ref, registry, type Ref } from './shared';

/** The id of the Lock tag: filter `full` hooks with `tag.id === LOCK_ID`. */
export const LOCK_ID = 'beam.lock';
/** A tower's Lock on an enemy, 0..1 (per tower). Written by beam.lock only: read it, do not add to it (use your
 *  own tag for a Lock of your own, e.g. per emitter or per pierce). */
export const LOCK: Tag = defineTag({ id: LOCK_ID, perTower: true, max: 1, view: 'lock' });
/** Lock Mark's exposed (shared by all towers: the strongest wins, so two Lock Marks do not stack). */
const LOCK_MARK = defineTag({ id: 'beam.lockMark', perTower: false, role: 'exposed', keep: 0.25 });
/** Implementation: how long a tag that is rewritten every tick lingers once it stops being rewritten (the Lock on
 *  an enemy shown after the tower turned away; Lock Mark after the Lock stops being full). Not a design number. */
const LINGER = 0.5;

interface Mem { r: Ref; v: number }
interface LockSt {
  /** The fill, 0..1 (mirrored on ctx.tower.lock, which is read back each tick to take pushes). */
  v: number;
  /** The fill just before the last target switch (for pairings that pass a Lock on: Lock Relay). */
  before: number;
  /** Split Focus: the Lock left on enemies the tower turned away from (newest last). */
  mem: Mem[];
  full: boolean;
}
const LOCKS = registry<LockSt>();
const FULL = 1 - 1e-9;

/* ---------------------------------------------------------------- the shared read and write side */

/** Lock fill on the tower's current target, 0..1 (0 without the Beam mastery). */
export function lockFill(ctx: Ctx<any>): number { return ctx.tower.lock; }
/** True at full Lock. */
export function lockFull(ctx: Ctx<any>): boolean { return ctx.tower.lock >= FULL; }
/** Lock strength as a factor (beam.lockPower 100% -> 1). Scale what a full Lock gives with it. */
export function lockPower(ctx: Ctx<any>): number { return ctx.stat('beam.lockPower') / 100; }
/** Seconds to fill a Lock (beam.lockTime, at least 1 by the stat's limit). */
export function lockTime(ctx: Ctx<any>): number { return Math.max(0.05, ctx.stat('beam.lockTime')); }
/** Share of a Lock gained per second of holding (1 / lockTime): for a Lock of your own (per emitter, per pierce,
 *  per tether), add lockRate x seconds and treat 1 as full. */
export function lockRate(ctx: Ctx<any>): number { return 1 / lockTime(ctx); }
/** The Lock this tower holds on enemy e: the current target's fill, or (Split Focus) what it kept on e. */
export function lockOn(ctx: Ctx<any>, e: Foe): number {
  const st = LOCKS.get(ctx.tower);
  if (!st) return 0;
  if (ctx.target === e) return st.v;
  for (const m of st.mem) if (live(m.r) === e) return m.v;
  return 0;
}
/** The fill the tower had just before its last target switch (before lockKeep was applied). */
export function lockBefore(ctx: Ctx<any>): number { return LOCKS.get(ctx.tower)?.before ?? 0; }
/** Adds to the current Lock (Rolling Lock +0.2 a kill). After a kill, push in a `retarget` hook (why 'died'): it
 *  runs after beam.lock's own switch rule; a push in a kill hook comes before the switch and is cut by lockKeep. */
export function pushLock(ctx: Ctx<any>, share: number): void { ctx.meter('lock', ctx.tower.lock + share); }
/** Sets the current Lock (Lock Relay: setLock(ctx, lockBefore(ctx)) in a retarget hook on 'died'). */
export function setLock(ctx: Ctx<any>, fill: number): void { ctx.meter('lock', fill); }
/** True when a `full` hook is the Lock filling. */
export function isLock(tag: Tag): boolean { return tag.id === LOCK_ID; }

/* ---------------------------------------------------------------- beam.lock */

export const lock = defineMechanic<LockSt>({
  id: 'beam.lock',
  order: -20,                              // before every pairing: they read a Lock already brought up to date
  state: () => ({ v: 0, before: 0, mem: [], full: false }),
  hooks: {
    on(ctx) { LOCKS.set(ctx.tower, ctx.state); },
    off(ctx) { LOCKS.drop(ctx.tower); },
    tick(ctx) {
      const st = ctx.state;
      st.v = ctx.tower.lock;               // the meter is the truth: it carries a pairing's push (Rolling Lock)
      const t = ctx.target;
      if (t) st.v = Math.min(1, st.v + ctx.dt / lockTime(ctx));
      if (st.v >= FULL) st.v = 1;          // exactly 1, so the tag reaches its max
      ctx.meter('lock', st.v);
      if (t) {
        ctx.setTag(t, LOCK, st.v, LINGER);
        if (st.v >= FULL && !st.full) ctx.addTag(t, LOCK, 0, LINGER);   // at max: the `full` hooks run once
      }
      st.full = st.v >= FULL;
      for (const m of st.mem) { const e = live(m.r); if (e) ctx.setTag(e, LOCK, m.v, LINGER); }
    },
    retarget(ctx, from, to, why) {
      const st = ctx.state;
      st.before = st.v;
      // Leaving a target (it died: the core then passes from = null) keeps lockKeep; coming from no target
      // (idle) keeps what was kept when it left.
      if (leaving(from, why)) {
        st.v *= Math.max(0, Math.min(1, ctx.stat('beam.lockKeep') / 100));
        if (from) ctx.clearTag(from, LOCK);
      }
      st.full = st.v >= FULL;              // a switch that keeps a full Lock does not count as a new fill
      ctx.meter('lock', st.v);
      if (to) ctx.setTag(to, LOCK, st.v, LINGER);
    },
  },
});

/* ---------------------------------------------------------------- Split Focus and Singularity Lens */

/** "Lock is held on up to {beam.lockTargets} enemies at once: coming back to one resumes its Lock." The current
 *  target is one of them; the others keep the Lock they had when the tower turned away (it does not grow there). */
export const splitFocus = defineMechanic({
  id: 'beam.splitFocus',
  order: -19,
  hooks: {
    retarget(ctx, from, to) {
      const st = LOCKS.get(ctx.tower);
      if (!st) return;
      const held = Math.max(1, Math.round(ctx.stat('beam.lockTargets')));
      let back = 0;
      if (to) for (const m of st.mem) if (live(m.r) === to) back = m.v;
      st.mem = st.mem.filter((m) => live(m.r) && live(m.r) !== from && live(m.r) !== to);
      if (from && from.alive && st.before > 0) st.mem.push({ r: ref(from), v: st.before });
      if (back > st.v) st.v = back;
      while (st.mem.length > held - 1) {
        const old = st.mem.shift()!;
        const e = live(old.r);
        if (e) ctx.clearTag(e, LOCK);
      }
      st.full = st.v >= FULL;
      ctx.meter('lock', st.v);
      if (to) ctx.setTag(to, LOCK, st.v, LINGER);
    },
  },
});

/** "Lock strength {beam.lockPower}, but a new target always starts from an empty Lock." The strength is the node's
 *  stat change; here: every switch empties the Lock, whatever beam.lockKeep says. */
export const singularity = defineMechanic({
  id: 'beam.singularity',
  order: -19,
  // Its retarget runs after every pairing's: "a switch keeps nothing and nothing gives the Lock back" (the data
  // fix: Singularity beats Lock Relay, Rolling Lock and any push in a retarget hook).
  orders: { retarget: 1000 },
  hooks: {
    retarget(ctx, from, _to, why) {
      const st = LOCKS.get(ctx.tower);
      if (!st || !leaving(from, why)) return;
      st.v = 0; st.full = false;
      ctx.meter('lock', 0);
      if (ctx.target) ctx.setTag(ctx.target, LOCK, 0, LINGER);
    },
  },
});

/* ---------------------------------------------------------------- what the mastery's own nodes give */

/** Overfocus: "At full Lock, hits deal +{beam.overfocus} damage." The attack's damage (every hit it makes). Not
 *  scaled by lockPower: the text does not say so; lockPower scales what the PAIRING gives. */
export const overfocus = defineMechanic({
  id: 'beam.overfocus',
  order: -18,
  hooks: {
    modify(ctx, live) { if (lockFull(ctx)) live.damage *= 1 + ctx.stat('beam.overfocus') / 100; },
  },
});

/** Lock Mark: "At full Lock the target takes +{beam.markAmp} damage from every tower." Exposed on the target while
 *  the Lock stays full (refreshed every tick, gone 0.25 s after). */
export const lockMark = defineMechanic({
  id: 'beam.lockMark',
  order: -18,
  hooks: {
    tick(ctx) {
      const t = ctx.target;
      if (!t || !lockFull(ctx)) return;
      const amp = ctx.stat('beam.markAmp') / 100;
      if (amp > 0) ctx.setTag(t, LOCK_MARK, Math.max(amp, ctx.tag(t, LOCK_MARK)));   // the tag's keep: 0.25 s
    },
  },
});

/** Lock Heat: "At full Lock, hits set the target burning for {beam.lockBurn} of the hit's damage over
 *  {beam.lockBurnTime}." Each hit's burn stacks (ctx.dot). Hits are pooled per enemy and released as one stack every
 *  HEAT_BUCKET seconds, so a Gatling's 40 hits a second do not need 80 stacks: the total and the duration are the
 *  text's, only the start of each burn is rounded to the bucket. */
const HEAT_BUCKET = 0.5;   // implementation: stacks per enemy are limited (16 burns in all); not a design number
interface Heat { r: Ref; pool: number }
export const lockHeat = defineMechanic<{ list: Heat[]; next: number }>({
  id: 'beam.lockHeat',
  order: -18,
  makes: 'dot',
  state: () => ({ list: [], next: 0 }),
  hooks: {
    hit(ctx, hit) {
      if (!lockFull(ctx) || hit.enemy !== ctx.target || hit.dealt <= 0) return;
      const amount = hit.dealt * ctx.stat('beam.lockBurn') / 100;
      if (amount <= 0) return;
      let h = ctx.state.list.find((x) => live(x.r) === hit.enemy);
      if (!h) { h = { r: ref(hit.enemy), pool: 0 }; ctx.state.list.push(h); }
      h.pool += amount;
    },
    tick(ctx) {
      const st = ctx.state;
      if (st.list.length === 0 || ctx.time < st.next) return;
      st.next = ctx.time + HEAT_BUCKET;
      const time = Math.max(0.05, ctx.stat('beam.lockBurnTime'));
      const stacks = Math.ceil(time / HEAT_BUCKET) + 1;
      for (const h of st.list) {
        const e = live(h.r);
        if (e && h.pool > 0) ctx.dot!(e, h.pool / time, time, { name: 'beam.lockHeat', stacks });
      }
      st.list.length = 0;
    },
  },
});

export const LOCK_MECHANICS = [lock, splitFocus, singularity, overfocus, lockMark, lockHeat];

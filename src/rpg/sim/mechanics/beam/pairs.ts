// The five pairings with the Beam as PRIMARY: beam+gunner (Rotary Lens), beam+cannon (Thermal Rupture),
// beam+missile (Hunter Beam), beam+railgun (Lancing Beam), beam+arc (Ion Channel). Each builds on its secondary
// tree's shared stats (gunner.windUp, cannon.payload, missile.seekReach, railgun.passes, arc.jumps ...) and, where
// the other implementer publishes one, its shared meter or helper (the spin meter, the Cannon's explosion).
import { CAUSES, type Ctx, type Foe, type Tag } from '../../contract';
import { defineMechanic, defineTag, shotFlag, units } from '../../registry';
import { LIMITS } from '../../rules';
import { cannonExplosion, fused } from '../cannon/shared';
import {
  focusBefore, focusFull, focusPct, holdReach, isContact, isMainTick, isPulse, nearestN, setFocusPct, within,
} from './primary';
import { BASE_TICKS, LATE, beamDps, beamRate, leaving, live, noteLive, rangeTiles, ref, type Ref } from './shared';

const bit = (c: (typeof CAUSES)[number]) => 1 << CAUSES.indexOf(c);
const FULL = 1 - 1e-9;
/** The tick's damage without the focus bonus (the base the pairings' "of the beam's damage" means where the text
 *  gives focus separately: Carried Heat, Carried Focus). */
function unfocused(ctx: Ctx<any>, dmg: number): number { return dmg / (1 + focusPct(ctx) / 100); }

/* ====================================================================================================== */
/* beam+gunner: Rotary Lens                                                                                */
/* ====================================================================================================== */

/** The wind-up: the Gunner mastery's shared meter ctx.tower.spin. Its owner is gunner.windUp (s:gunner/wind-up);
 *  when the tower does not have it, Rotary Lens runs the same meter itself (the same rule: it climbs over
 *  gunner.windTime while the tower attacks, a pause without a target longer than gunner.windHold resets it). */
export const spin = defineMechanic<{ v: number; pause: number; wrote: number }>({
  id: 'beam+gunner.spin',
  state: () => ({ v: 0, pause: 0, wrote: 0 }),
  hooks: {
    tick(ctx) {
      if (ctx.has('gunner.windUp')) return;         // the owner runs the meter
      const st = ctx.state;
      if (Math.abs(ctx.tower.spin - st.wrote) > 1e-9 && ctx.tower.spin > 0) st.v = ctx.tower.spin;  // a push
      if (ctx.tower.activity !== 'idle') {
        st.pause = 0;
        st.v = Math.min(1, st.v + ctx.dt / Math.max(ctx.dt, ctx.stat('gunner.windTime')));
      } else {
        st.pause += ctx.dt;
        if (st.pause > ctx.stat('gunner.windHold')) st.v = 0;
      }
      ctx.meter('spin', st.v);
      st.wrote = ctx.tower.spin;
    },
    /** "its damage rises ... to +{gunner.windUp}": damage, not fire rate (a beam's rate is its tick rate). */
    modify(ctx, live) { live.damage *= 1 + (ctx.stat('gunner.windUp') / 100) * ctx.tower.spin; },
    off(ctx) { if (!ctx.has('gunner.windUp')) ctx.meter('spin', 0); },
  },
});

/** Strobe Edge: "At full wind-up, crit chance +{beam+gunner.spinCrit}." */
export const strobeEdge = defineMechanic({
  id: 'beam+gunner.strobeEdge',
  hooks: {
    modify(ctx, live) { if (ctx.tower.spin >= FULL) live.crit += ctx.stat('beam+gunner.spinCrit') / 100; },
  },
});

/** Stray Bolts: "At full wind-up, every {gunner.nth}th tick a bolt flies at another enemy in range for
 *  {beam+gunner.boltShare} of the beam's damage per second." Ticks are counted only at full wind-up (the hit
 *  counter's number, gunner.nth, not its count: the Gunner mastery's own counter repeats ticks, if bought). A
 *  Pulsed Laser pulse counts as the ticks it replaces (BASE_TICKS / its rate), so bolts come as often per second
 *  on a Pulsed Laser as on a steady beam. The enemy is a random other one in range; the bolt is a bullet (cause
 *  'projectile'); a pulse may throw several at once. Bolt Storm: the keystone's stat changes (nth x0.4, +30 points). */
const BOLT = shotFlag('beam+gunner.bolt');
export const bolts = defineMechanic<{ n: number }>({
  id: 'beam+gunner.bolts',
  makes: 'projectile',
  orders: { modify: LATE },
  state: () => ({ n: 0 }),
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    fire(ctx, shot) {
      if (shot.cause !== 'attack' || ctx.tower.spin < FULL) return;
      const st = ctx.state;
      st.n += ctx.has('beam.pulsedLaser') ? Math.max(1, Math.round(BASE_TICKS / beamRate(ctx))) : 1;
      const nth = Math.max(1, Math.round(ctx.stat('gunner.nth')));
      if (st.n < nth) { ctx.pips(st.n, nth); return; }
      const k = Math.floor(st.n / nth);        // 1 for a steady tick; a pulse may throw several
      st.n -= k * nth;
      ctx.pips(st.n, nth);
      const others = ctx.inRange().filter((e) => e !== shot.target);
      if (others.length === 0) return;
      const damage = beamDps(ctx) * ctx.stat('beam+gunner.boltShare') / 100;
      for (let i = 0; i < k; i++) {
        const to = others[Math.floor(ctx.random() * others.length)];
        ctx.launch({ kind: 'bullet', look: 'beam+gunner.bolts', target: to, damage, flags: [BOLT] });
      }
    },
  },
});

/* ====================================================================================================== */
/* beam+cannon: Thermal Rupture                                                                            */
/* ====================================================================================================== */

/** Pressure of one enemy from this tower, 0..1 (1 = it ruptures); shown as EnemyView.charge. */
export const PRESSURE: Tag = defineTag({ id: 'beam+cannon.pressure', perTower: true, max: 1, view: 'charge' });
/** The data's loop guard: "an enemy ruptures at most once every 0.5 s". */
const RUPTURE_GUARD = defineTag({ id: 'beam+cannon.guard', perTower: true });
const GUARD_SECONDS = 0.5;   // the data's CAP comment on beam+cannon (a loop guard, deliberately not a stat)
/** Implementation: how long pressure and the rupture count stay on an enemy no beam touches (frees its tag slot;
 *  the text has no decay, so this is long). */
const PRESSURE_KEEP = 30;
/** Ruptures this enemy has had from this tower (Critical Pressure's growth). */
const RUPTURES = defineTag({ id: 'beam+cannon.ruptures', perTower: true, keep: PRESSURE_KEEP });
/** Enemies that ruptured this tick (so Critical Pressure knows the rupture went off, not the guard). */
const JUST = new WeakMap<object, Set<number>>();

/** Pressure gained by `seconds` of beam contact: full in ruptureTime x fuse. */
function contactPressure(ctx: Ctx<any>, seconds: number): number {
  const time = fused(ctx, ctx.stat('beam+cannon.ruptureTime'));    // ruptureTime x cannon.fuse (the Cannon's)
  return time > 0 ? seconds / time : 1;
}

/** Thermal Rupture: "A beam on an enemy (the target, an enemy it pierces, a Sweeping Laser beam; not Spill) fills its
 *  pressure in {beam+cannon.ruptureTime}, times the fuse ({cannon.fuse}). Then it ruptures: an explosion of
 *  {cannon.payload} of the beam's damage per second, focus included, to it and every enemy within {cannon.radius}."
 *  Contact: each beam tick is 1 / rate seconds of contact on every enemy a beam line touches; a Pulsed Laser tick is
 *  a whole second. Spill builds no pressure (ruling 5: an explosion at every enemy a share of the beam touches would
 *  multiply with the crowd; the beams themselves are capped by sweepTargets and railgun.passes). The explosion is the
 *  Cannon mastery's (cannonExplosion from ../cannon/shared: payload, radius, Shaped Charge), named
 *  'beam+cannon.rupture', so Concussion, Volatile and Chain Reaction work on it.
 *  Ruptures may set off ruptures (Chain Rupture): allowed to depth 5 by `again`, each enemy at most once per 0.5 s. */
export const rupture = defineMechanic({
  id: 'beam+cannon.rupture',
  orders: { modify: LATE },
  makes: 'explosion',
  again: LIMITS.maxDepth - 1,
  listens: ['attack', 'effect'],
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    hit(ctx, hit) {
      if (!isContact(hit) || hit.name === 'beam.spill') return;
      ctx.addTag(hit.enemy, PRESSURE, contactPressure(ctx, 1 / beamRate(ctx)), PRESSURE_KEEP);
    },
    full(ctx, e, tag) {
      if (tag.key !== PRESSURE.key) return;
      if (!ctx.readyOn(e, RUPTURE_GUARD, GUARD_SECONDS)) return;   // stays full: ruptures at the next add after it
      ctx.setTag(e, PRESSURE, 0, PRESSURE_KEEP);
      const n = ctx.tag(e, RUPTURES);
      const growth = ctx.has('beam+cannon.criticalPressure') ? 1 + (ctx.stat('beam+cannon.ruptureGrowth') / 100) * Math.min(n, Math.max(0, ctx.stat('beam+cannon.growthSteps'))) : 1;
      // A Cannon mastery explosion (cannon.payload % of the beam's damage per second within cannon.radius): it
      // hits the ruptured enemy too ("to it and every enemy"), so no setter is spared.
      cannonExplosion(ctx, e.x, e.y, beamDps(ctx), null, { name: 'beam+cannon.rupture', mult: growth });
      let s = JUST.get(ctx.tower);
      if (!s) { s = new Set(); JUST.set(ctx.tower, s); }
      s.add(e.id);
    },
    tick(ctx) { JUST.get(ctx.tower)?.clear(); },
  },
});

/** Chain Rupture (and Pressure Cascade, which grants it): "Enemies caught in a rupture gain
 *  {beam+cannon.spreadPressure} pressure." Every enemy a rupture's explosion hits, the ruptured one included (it
 *  cannot rupture again within 0.5 s). A fill sets off its rupture through the full hook (depth-limited). */
export const chainRupture = defineMechanic({
  id: 'beam+cannon.chainRupture',
  listens: ['explosion'],
  hooks: {
    hit(ctx, hit) {
      if (hit.name !== 'beam+cannon.rupture') return;
      ctx.addTag(hit.enemy, PRESSURE, ctx.stat('beam+cannon.spreadPressure') / 100, PRESSURE_KEEP);
    },
  },
});

/** Charged Pulses: "Each pulse adds {beam+cannon.pulsePressure} pressure to its target at once." */
export const chargedPulses = defineMechanic({
  id: 'beam+cannon.chargedPulses',
  listens: ['attack', 'discharge'],
  hooks: {
    hit(ctx, hit) {
      if (!isPulse(ctx, hit) || hit.pierced > 0 || !hit.enemy.alive) return;
      ctx.addTag(hit.enemy, PRESSURE, ctx.stat('beam+cannon.pulsePressure') / 100, PRESSURE_KEEP);
    },
  },
});

/** Critical Pressure: "After a rupture the enemy keeps {beam+cannon.residualPressure} pressure, and each rupture on
 *  it is {beam+cannon.ruptureGrowth} stronger than the last, up to six times." Runs after the rupture's own full
 *  hook: counts the rupture (the rupture scales by the count: +growth x min(count, growthSteps): six steps of 25% make +150%) and
 *  leaves the residual pressure. */
export const criticalPressure = defineMechanic({
  id: 'beam+cannon.criticalPressure',
  order: 1,
  hooks: {
    full(ctx, e, tag) {
      if (tag.key !== PRESSURE.key || !JUST.get(ctx.tower)?.has(e.id)) return;
      ctx.setTag(e, RUPTURES, ctx.tag(e, RUPTURES) + 1, PRESSURE_KEEP);
      ctx.setTag(e, PRESSURE, ctx.stat('beam+cannon.residualPressure') / 100, PRESSURE_KEEP);
    },
  },
});

/* ====================================================================================================== */
/* beam+missile: Hunter Beam                                                                               */
/* ====================================================================================================== */

/** Hunter Beam: "The beam holds its target up to {missile.seekReach} beyond its own range, focus intact" (the
 *  gateway: "until it dies"). The targeting mode never takes it off a living target within range + seekReach. */
export const pursuit = defineMechanic({
  id: 'beam+missile.pursuit',
  hooks: {
    aim(ctx, current) {
      if (current && current.alive && within(ctx, current, holdReach(ctx))) return current;
      return undefined;
    },
  },
});

/** Where the beam's target was (to send sparks from where it died), and the focus it had. */
interface HuntSt { last: Ref | null; x: number; y: number; focus: number }
const SPARK = shotFlag('beam+missile.spark');

/** Homing Spark: "When the beam's target dies, {beam+missile.sparkCount} homing spark(s) fly to the nearest
 *  enemies for {missile.carryDamage} of the beam's damage per second, focus included." From where it died, to the
 *  nearest enemies within the Missile mastery's re-target reach (missile.seekReach), one spark each. */
export const spark = defineMechanic<HuntSt>({
  id: 'beam+missile.spark',
  orders: { modify: LATE },
  makes: 'projectile',
  state: () => ({ last: null, x: 0, y: 0, focus: 0 }),
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    tick(ctx) {
      const st = ctx.state;
      const t = ctx.target;
      if (t) { if (!st.last || live(st.last) !== t) st.last = ref(t); st.x = t.x; st.y = t.y; }
    },
    retarget(ctx, from, _to, why) {
      const st = ctx.state;
      if (from || why !== 'died' || !st.last) return;
      st.last = null;
      HUNT.set(ctx.tower, { x: st.x, y: st.y, focus: focusBefore(ctx) });
      const near = nearestN(ctx.near(st.x, st.y, units(ctx.stat('missile.seekReach'))), st.x, st.y, Math.max(1, Math.round(ctx.stat('beam+missile.sparkCount'))));
      const dmg = beamDps(ctx) * ctx.stat('missile.carryDamage') / 100;
      for (const e of near) ctx.launch({ kind: 'spark', look: 'beam+missile.spark', x: st.x, y: st.y, target: e, homing: true, damage: dmg, flags: [SPARK], ...turns(ctx) });
    },
  },
});
const HUNT = new WeakMap<object, { x: number; y: number; focus: number }>();
/** "A spark whose enemy dies first turns to another, up to {missile.redirects} times (+{missile.redirectBonus} damage
 *  after a turn)": the Missile mastery's Pursuit on the Beam's own homing projectiles (sparks and seekers), so
 *  Redirect and Second Wind do something on a Beam. */
function turns(ctx: Ctx<any>): { retargets: number; reach: number; retargetBonus: number } {
  return { retargets: Math.max(0, Math.floor(ctx.stat('missile.redirects'))), reach: units(ctx.stat('missile.seekReach')), retargetBonus: ctx.stat('missile.redirectBonus') / 100 };
}

/** Focus Relay: "The enemy a spark hits becomes the next target and starts with {beam+missile.relayFocus} of the
 *  focus." The focus the beam had when its prey died. Its aim runs before every other (orders.aim) while the enemy
 *  is in range; its retarget runs after beam.focus's reset, so the focus is given at the switch. Focused Laser
 *  ("always starts from zero") still wins over the focus it brings. */
export const relay = defineMechanic<{ next: Ref | null; focus: number }>({
  id: 'beam+missile.relay',
  orders: { aim: -30 },
  listens: ['projectile'],
  state: () => ({ next: null, focus: 0 }),
  hooks: {
    hit(ctx, hit) {
      if (!ctx.flagged(hit.shot, SPARK) || !hit.enemy.alive) return;
      const focus = (HUNT.get(ctx.tower)?.focus ?? 0) * ctx.stat('beam+missile.relayFocus') / 100;
      if (hit.enemy === ctx.target) { give(ctx, focus); return; }   // already on it
      ctx.state.next = ref(hit.enemy);
      ctx.state.focus = focus;
    },
    aim(ctx, current) {
      const e = live(ctx.state.next);
      if (!e || e === current) return undefined;
      if (!within(ctx, e, holdReach(ctx))) { ctx.state.next = null; return undefined; }
      return e;
    },
    retarget(ctx, _from, to) {
      const e = live(ctx.state.next);
      if (!e || to !== e) return;
      ctx.state.next = null;
      give(ctx, ctx.state.focus);
    },
  },
});
function give(ctx: Ctx<any>, focus: number): void {
  if (!ctx.has('beam.focusedLaser')) setFocusPct(ctx, Math.max(focusPct(ctx), focus));
}

/** Tireless Chase: "When the beam's prey dies, the beam swings to the next enemy with {beam+missile.chaseFocus} of
 *  the focus it had, even on a Focused Laser." On a death only (not when the prey escapes or on a plain switch); it
 *  runs after every other retarget rule of the Beam (Focused Laser's reset, order 50; Afterglow), and gives the larger
 *  of what they left and its share. */
export const chase = defineMechanic({
  id: 'beam+missile.chase',
  order: 60,
  hooks: {
    retarget(ctx, from, _to, why) {
      if (from || why !== 'died') return;
      const keep = focusBefore(ctx) * ctx.stat('beam+missile.chaseFocus') / 100;
      if (keep > focusPct(ctx)) setFocusPct(ctx, keep);
    },
  },
});

/** Seeker Swarm: "While firing, the beam sheds {beam+missile.shedRate} homing seekers at other enemies within
 *  {beam+missile.shedReach} its range, each for {beam+missile.shedShare} of its damage per second." Shed evenly while
 *  it has a target, each at a random other enemy within shedReach x the live range. */
export const seekers = defineMechanic<{ acc: number }>({
  id: 'beam+missile.seekers',
  orders: { modify: LATE },
  makes: 'projectile',
  state: () => ({ acc: 0 }),
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    tick(ctx) {
      const t = ctx.target;
      if (!t) return;
      const st = ctx.state;
      st.acc += ctx.stat('beam+missile.shedRate') * ctx.dt;
      while (st.acc >= 1) {
        st.acc -= 1;
        const list = ctx.near(ctx.tower.x, ctx.tower.y, rangeTiles(ctx) * ctx.stat('beam+missile.shedReach'), t);
        if (list.length === 0) continue;
        const e = list[Math.floor(ctx.random() * list.length)];
        ctx.launch({ kind: 'spark', look: 'beam+missile.seekers', target: e, homing: true, damage: beamDps(ctx) * ctx.stat('beam+missile.shedShare') / 100, ...turns(ctx) });
      }
    },
  },
});

/* ====================================================================================================== */
/* beam+railgun: Lancing Beam                                                                              */
/* ====================================================================================================== */

/** Through-Beam: "The beam also pierces the next {railgun.passes} enemies behind its target on the same line, each
 *  taking its damage less {railgun.passLoss}." Each tick pierces (the core: enemies behind the target on the line
 *  from the tower). Reading: EACH pierced enemy takes (1 - passLoss) of the beam's damage (the gateway: "the next 2
 *  ... for 40%"), not a loss that compounds; the focus bonus stays with the target (Carried Heat passes it on). */
export const pierce = defineMechanic({
  id: 'beam+railgun.pierce',
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      shot.pierce = Math.max(0, Math.floor(ctx.stat('railgun.passes')));
      shot.pierceLoss = 0;
      shot.pierceGain = 0;
    },
    preHit(ctx, hit) {
      if (hit.cause !== 'attack' || hit.pierced === 0 || !hit.shot) return;
      hit.amount = unfocused(ctx, hit.shot.damage) * Math.max(0, 1 - ctx.stat('railgun.passLoss') / 100);
    },
  },
});

/** Carried Heat: "Pierced enemies get {beam+railgun.carryFocus} of the target's focus bonus." */
export const carriedHeat = defineMechanic({
  id: 'beam+railgun.carriedHeat',
  order: 1,
  hooks: {
    preHit(ctx, hit) {
      if (hit.cause !== 'attack' || hit.pierced === 0) return;
      hit.amount *= 1 + (focusPct(ctx) / 100) * ctx.stat('beam+railgun.carryFocus') / 100;
    },
  },
});

/** Penetrator Pulse: "Pulses pierce every enemy on the line for {beam+railgun.pulsePierce} of their damage." Every
 *  enemy on the line from the tower through the pulse's target to the end of range (in front of and behind it);
 *  a Pulsed Laser tick does not also pierce the plain way. Cause 'effect'. */
export const penetratorPulse = defineMechanic({
  id: 'beam+railgun.penetratorPulse',
  makes: 'effect',
  order: 2,
  listens: ['attack', 'discharge'],
  hooks: {
    fire(ctx, shot) { if (shot.cause === 'attack' && ctx.has('beam.pulsedLaser')) shot.pierce = 0; },
    hit(ctx, hit) {
      if (!isPulse(ctx, hit) || hit.pierced > 0) return;
      const tx = ctx.tower.x, ty = ctx.tower.y;
      const ang = Math.atan2(hit.y - ty, hit.x - tx);
      const len = Math.max(rangeTiles(ctx), Math.hypot(hit.x - tx, hit.y - ty));
      const amount = hit.amount * (hit.crit ? hit.critMult : 1) * ctx.stat('beam+railgun.pulsePierce') / 100;
      const on = ctx.line(tx, ty, tx + Math.cos(ang) * len, ty + Math.sin(ang) * len, 0.15);
      let n = 0;
      for (const o of on) {
        if (o === hit.enemy) continue;
        if (n++ >= LIMITS.pierce) break;
        ctx.damage(o, amount, { name: 'beam+railgun.penetratorPulse' });
      }
      ctx.show(tx, ty, 0, tx + Math.cos(ang) * len, ty + Math.sin(ang) * len, hit.enemy);
    },
  },
});

/** Core Drill: "Each second at full focus breaches the target: it takes +{beam+railgun.breachPerSec} damage from
 *  every source, up to +{beam+railgun.breachMax}, while the beam stays on it." An exposed tag on the target that
 *  grows while focus is full and goes when the beam leaves it. */
const BREACH: Tag = defineTag({ id: 'beam+railgun.breach', perTower: true, role: 'exposed', keep: 0.25 });   // refreshed each tick; 0.25 s = how long it lingers (implementation)
export const breach = defineMechanic<{ v: number }>({
  id: 'beam+railgun.breach',
  state: () => ({ v: 0 }),
  hooks: {
    tick(ctx) {
      const t = ctx.target;
      if (!t) return;
      const st = ctx.state;
      if (focusFull(ctx)) st.v = Math.min(ctx.stat('beam+railgun.breachMax'), st.v + ctx.stat('beam+railgun.breachPerSec') * ctx.dt);
      if (st.v > 0) ctx.setTag(t, BREACH, st.v / 100);
    },
    retarget(ctx, from, _to, why) {
      if (!leaving(from, why)) return;
      ctx.state.v = 0;
      if (from) ctx.clearTag(from, BREACH);
    },
  },
});

/* ====================================================================================================== */
/* beam+arc: Ion Channel                                                                                   */
/* ====================================================================================================== */

const ION = 'beam+arc.ion', WEB = 'beam+arc.web', PULSE_ARCS = 'beam+arc.pulseArcs', OVERLOAD = 'beam+arc.discharge';
const CHAIN_BIT = bit('chain');
/** One arc chain from `from` with the Arc mastery's jumps and range; share of `amount` each jump. */
function arcs(ctx: Ctx<any>, from: Foe, name: string, amount: number, share: number): void {
  ctx.chain(from, {     // the core starts a chain from where a just-killed origin stood
    name, cause: 'chain', amount, share,
    jumps: Math.floor(ctx.stat('arc.jumps')), range: units(ctx.stat('arc.jumpRange')),
  });
}

/** Ion Channel: "The beam's target arcs to {arc.jumps} nearby enemies within {arc.jumpRange}, each taking
 *  {arc.jumpShare} of the beam's damage." Every tick on the target starts a chain of arc.jumps jumps (the Arc's
 *  chain: each jump to the nearest enemy not yet hit), each jump jumpShare of the tick without the focus bonus
 *  (Carried Focus adds it). The data's CAP: arcs never start new arcs (hits whose lineage holds a chain are
 *  ignored: arcs are 'chain' hits and this hook only takes attacks), and an enemy is hit by at most one arc per
 *  tick (the preHit below cancels a second arc on the same enemy in the same tick: Ion Web and Pulse Arcs).
 *  `makes` is left out on purpose: its preHit must see the chain hits it caps (rule 2 would hide them). */
export const ion = defineMechanic<{ at: number; hit: Set<number> }>({
  id: 'beam+arc.ion',
  listens: ['attack', 'chain'],
  state: () => ({ at: -1, hit: new Set() }),
  hooks: {
    preHit(ctx, hit) {
      if (hit.cause !== 'chain' || !isArc(hit.name)) return;
      const st = ctx.state;
      if (st.at !== ctx.time) { st.at = ctx.time; st.hit.clear(); }
      if (st.hit.has(hit.enemy.id)) hit.amount = 0;
      else st.hit.add(hit.enemy.id);
    },
    hit(ctx, hit) {
      if (!isMainTick(ctx, hit) || (hit.lineage & CHAIN_BIT)) return;
      arcs(ctx, hit.enemy, ION, unfocused(ctx, hit.shot!.damage), ctx.stat('arc.jumpShare') / 100);
    },
  },
});
function isArc(name: string): boolean { return name === ION || name === WEB || name === PULSE_ARCS || name === OVERLOAD; }

/** Ion Web: "Every enemy the beam touches (spill and sweep included) starts its own arcs." Ion Channel starts the
 *  target's; this starts them from every other enemy the beam touches (pierced, spill, sweep), same jumps and
 *  share, of the damage that touched it. */
export const web = defineMechanic({
  id: 'beam+arc.web',
  makes: 'chain',
  listens: ['attack', 'effect'],
  hooks: {
    hit(ctx, hit) {
      if (!isContact(hit) || isMainTick(ctx, hit)) return;
      const base = hit.cause === 'attack' && hit.shot ? unfocused(ctx, hit.shot.damage) : unfocused(ctx, hit.amount);
      arcs(ctx, hit.enemy, WEB, base, ctx.stat('arc.jumpShare') / 100);
    },
  },
});

/** Carried Focus: "Arcs carry {beam+arc.carryFocus} of the focus bonus." Ion Channel's and Ion Web's arcs (a
 *  pulse's arcs carry the pulse, and Overload Discharge's the beam's damage, which already hold the focus). */
export const carriedFocus = defineMechanic({
  id: 'beam+arc.carriedFocus',
  hooks: {
    chain(ctx, spec) {
      if (spec.name !== ION && spec.name !== WEB) return;
      spec.amount *= 1 + (focusPct(ctx) / 100) * ctx.stat('beam+arc.carryFocus') / 100;
    },
  },
});

/** Pulse Arcs: "Each pulse also arcs down the chain for {beam+arc.pulseArc} of its damage." The Arc's jumps from
 *  the pulse's target, each jump pulseArc of the pulse. */
export const pulseArcs = defineMechanic({
  id: 'beam+arc.pulseArcs',
  makes: 'chain',
  listens: ['attack', 'discharge'],
  hooks: {
    hit(ctx, hit) {
      if (!isPulse(ctx, hit) || hit.pierced > 0) return;
      arcs(ctx, hit.enemy, PULSE_ARCS, hit.amount * (hit.crit ? hit.critMult : 1), ctx.stat('beam+arc.pulseArc') / 100);
    },
  },
});

/** Overload Discharge: "When focus fills, the target discharges: it takes {arc.discharge} of the beam's damage per
 *  second (focus included), and {arc.jumps} jumps to the enemies around it each carry {arc.jumpShare} of that. Focus
 *  then falls to {beam+arc.dischargeFocus} of its cap." The jumps are shared like the Arc's own discharge, so Hot
 *  Current and Strong Current count. The hit on the target is cause 'chain' too (named like the jumps), so mechanics
 *  that listen for the Arc's own discharge (name 'arc.charge') never mistake it. */
export const overload = defineMechanic({
  id: 'beam+arc.discharge',
  orders: { modify: LATE },
  makes: 'chain',
  hooks: {
    modify(ctx, l) { noteLive(ctx, l); },
    tick(ctx) {
      const t = ctx.target;
      if (!t || !focusFull(ctx)) return;
      const amount = beamDps(ctx) * ctx.stat('arc.discharge') / 100;
      ctx.damage(t, amount, { cause: 'chain', name: OVERLOAD });
      arcs(ctx, t, OVERLOAD, amount, ctx.stat('arc.jumpShare') / 100);
      ctx.discharge?.(t, amount);
      setFocusPct(ctx, ctx.stat('beam.focusMax') * ctx.stat('beam+arc.dischargeFocus') / 100);
    },
  },
});

export const PAIR_MECHANICS = [
  spin, strobeEdge, bolts,
  rupture, chainRupture, chargedPulses, criticalPressure,
  pursuit, spark, relay, chase, seekers,
  pierce, carriedHeat, penetratorPulse, breach,
  ion, web, carriedFocus, pulseArcs, overload,
];

// The five pairings with the Missile Launcher as PRIMARY: 16 mechanics. Each builds on its secondary mastery's
// shared mechanic and numbers (owned by that weapon's implementer) through stats, tags and meters:
// - missile+gunner: the Gunner mastery's wind-up (gunner.windUp, its meter TowerView.spin).
// - missile+cannon: the Cannon mastery's explosion numbers (cannon.payload, cannon.radius, cannon.concussion).
// - missile+railgun: the Railgun mastery's pierce numbers (railgun.passes, railgun.passLoss).
// - missile+arc: the Arc mastery's jumps (arc.jumps, arc.jumpRange, arc.jumpShare) through the core's chains.
// - missile+beam: the Beam mastery's Focus Lock (beam.lock: TowerView.lock, beam.lockPower; ../beam/lock.ts).
import type { Foe, Link, ProjectileView } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { lockBefore, lockFull, lockPower, setLock } from '../beam/lock';
import {
  ARMOR_BURN, POD, RAIL_NAME, RIPPLE, STUN_GAP, STUN_GUARD, capTurns, flyingDamage, impactDamage, isMissileHit, isMissileShot, isPod,
  railPierce,
} from './shared';

const MISSILE_HITS = ['attack', 'repeat', 'projectile'] as const;

/* ======================================================================================================
 * missile+gunner: Belt-Fed Launcher. The gateway grants gunner.windUp itself (the Gunner implementer's); the
 * hybrid nodes are stats of it. Only Reload Surge is the pairing's.
 * ====================================================================================================== */

/** Reload Surge: "When a target dies, the next {missile+gunner.surge} missiles launch at once, with no reload, and
 *  the wind-up ({gunner.windUp}) is kept." When the tower's target dies (whoever killed it) and it has a new one,
 *  that many missiles leave at once as repeats of the attack (outside the fire rate; pods and ripples count them
 *  as launches). The wind-up meter (TowerView.spin, owner gunner.windUp) is put back to what it was before the
 *  death if anything lowered it; pairings run after the mastery, so this write comes last. */
export const surge = defineMechanic<{ spin: number; pending: number }>({
  id: 'missile+gunner.surge',
  makes: 'repeat',
  state: () => ({ spin: 0, pending: 0 }),
  hooks: {
    tick(ctx) { ctx.state.spin = ctx.tower.spin; },
    retarget(ctx, _from, to, why) {
      const st = ctx.state;
      if (why === 'died') st.pending = Math.floor(ctx.stat('missile+gunner.surge'));
      if (st.pending > 0 && to) {
        for (let i = 0; i < st.pending; i++) ctx.repeat({ target: to, look: 'missile+gunner.surge' });
        st.pending = 0;
        if (ctx.has('gunner.windUp') && ctx.tower.spin < st.spin) ctx.meter('spin', st.spin);
      }
      if (!to && why !== 'died') st.pending = 0;
    },
  },
});

/* ======================================================================================================
 * missile+cannon: Double Detonation. The gateway grants cannon.concussion (the Cannon implementer's) and this.
 * ====================================================================================================== */

interface Pending { x: number; y: number; amount: number; at: number }

/** Double Detonation: "Every impact sets off a second explosion {missile+cannon.delay} later: {cannon.payload} of
 *  the hit to every enemy within {cannon.radius}." The impact of the main missile (Bursting Pods: pods and ripples
 *  too), wherever it lands, also with no blast of its own (the Seeker keeps the second detonation, as the data
 *  says). "The hit" as for the warhead: the missile's damage at impact. The pair's text: "the second explosion
 *  stuns enemies" for cannon.concussion seconds (with the Cannon mastery's Concussion switched on), and Shockwave
 *  Warhead pushes them back {missile+cannon.push} (range units). The same enemy is not stunned again by it within
 *  1 s of a stun ending (the data's note; STUN_GUARD). Delayed by the tick (a pending list), so the stun and push
 *  come with the damage. */
export const double = defineMechanic<{ list: Pending[] }>({
  id: 'missile+cannon.double',
  listens: MISSILE_HITS,
  makes: 'explosion',
  state: () => ({ list: [] }),
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot)) return;
      if (isPod(ctx, L.shot) && !ctx.has('missile+cannon.burstingPods')) return;
      const amount = impactDamage(ctx, L.shot, L.x, L.y) * ctx.stat('cannon.payload') / 100;
      ctx.state.list.push({ x: L.x, y: L.y, amount, at: ctx.time + Math.max(0, ctx.stat('missile+cannon.delay')) });
    },
    tick(ctx) {
      const st = ctx.state;
      if (st.list.length === 0) return;
      const r = units(ctx.stat('cannon.radius'));
      const stun = ctx.has('cannon.concussion') ? ctx.stat('cannon.concussion') : 0;
      const push = ctx.has('missile+cannon.shockwave') ? units(ctx.stat('missile+cannon.push')) : 0;
      let keep = 0;
      for (const p of st.list) {
        if (p.at > ctx.time + 1e-9) { st.list[keep++] = p; continue; }
        if (!(r > 0)) continue;
        ctx.explode(p.x, p.y, r, p.amount, { name: 'missile+cannon.double' });
        if (stun > 0 || push > 0) {
          for (const e of ctx.near(p.x, p.y, r)) {
            if (stun > 0 && ctx.readyOn(e, STUN_GUARD, stun + STUN_GAP)) ctx.stun(e, stun);
            if (push > 0) ctx.push(e, push);
          }
        }
      }
      st.list.length = keep;
    },
  },
});

/** Bursting Pods: "Pod missiles and ripple missiles also set off the second explosion." Read by Double Detonation
 *  (its land hook lets pods and ripples through when this is on). */
export const burstingPods = defineMechanic({ id: 'missile+cannon.burstingPods', hooks: {} });

/** Overhead Detonation: "Missiles explode above the target: everyone in the missile's blast takes the same damage
 *  as the target." Read by the warhead: its share becomes 100% of the hit (before crit, so a crit on the target is
 *  not copied to the crowd). With no blast (Seeker Battery) there is nothing to spread. */
export const airburst = defineMechanic({ id: 'missile+cannon.airburst', hooks: {} });

/** Shockwave Warhead: "The second explosion pushes enemies back {missile+cannon.push}, away from the exit." Read by
 *  Double Detonation (a range-unit distance like every distance of the sheet: 2 = half a tile; the core's push
 *  budget per enemy applies). */
export const shockwave = defineMechanic({ id: 'missile+cannon.shockwave', hooks: {} });

/* ======================================================================================================
 * missile+railgun: Piercing Pursuit. The Railgun mastery's gateway also grants railgun.passThrough and
 * railgun.breach (the Railgun implementer's): breach's armour ignored works on the missile as on any attack; the
 * straight pierce of passThrough is REPLACED on the missile by pursuit (shot.pierce back to 0 here: the pairing
 * runs after the mastery).
 * ====================================================================================================== */

/** Piercing Pursuit: "A missile pierces up to {railgun.passes} enemies without exploding, each time pursuing a new
 *  enemy within {missile+railgun.reach}, and loses {railgun.passLoss} damage per enemy pierced. The last one gets
 *  the blast." The core's carry on every hit (carryOnHit) with carryShare = 1 - passLoss; the landing (and so the
 *  warhead) comes only at the last enemy. With the Seeker's fly-ons the counts add up and every hop loses
 *  passLoss (one carryShare per shot). Rail Launch replaces it ("no pursuit past the target"). */
export const pursuit = defineMechanic({
  id: 'missile+railgun.pursuit',
  hooks: {
    fire(ctx, shot) {
      if (!isMissileShot(shot) || ctx.has('missile+railgun.railLaunch')) return;
      shot.pierce = 0;
      shot.carry = capTurns(shot.carry + ctx.stat('railgun.passes'));
      shot.carryOnHit = true;
      shot.carryShare = Math.max(0, 1 - ctx.stat('railgun.passLoss') / 100);
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile+railgun.reach')));
    },
  },
});

/** Needle Pods: "Pod missiles and ripple missiles pierce and pursue like the main missile." Their launch carries
 *  the pursuit (launchMissile in ./shared.ts); their loss per enemy pierced is applied here, from Hit.pierced
 *  (LaunchSpec has no carryShare: API gap). */
export const needlePods = defineMechanic({
  id: 'missile+railgun.needlePods',
  listens: ['projectile'],
  hooks: {
    preHit(ctx, hit) {
      if (!isPod(ctx, hit.shot) || hit.pierced <= 0 || ctx.has('missile+railgun.railLaunch')) return;
      hit.amount *= Math.pow(Math.max(0, 1 - ctx.stat('railgun.passLoss') / 100), hit.pierced);
    },
  },
});

/** Rail Launch: "Missiles leave the tube on rails and pierce every enemy on the straight line to their target with
 *  no damage lost, then explode on it. They do not pursue past the target." The speed (x3) and the passLoss x0 are
 *  the keystone's stats; the pierces on the way are railPierce (PHASE2: see ./shared.ts), the missile itself flies
 *  on to its target and explodes there. Pursuit stands aside (its fire hook checks this); the Seeker's fly-ons
 *  after a kill are another mechanic and stay. */
export const railLaunch = defineMechanic({
  id: 'missile+railgun.railLaunch',
  hooks: {
    fire(ctx, shot) {
      if (!isMissileShot(shot) || !shot.target) return;
      shot.pierce = 0;
      shot.carryOnHit = false;
      const keep = Math.max(0, 1 - ctx.stat('railgun.passLoss') / 100);   // 1 with the keystone's x0
      railPierce(ctx, ctx.tower.x, ctx.tower.y, shot.target, shot.damage * keep, shot.speed, shot.armorIgnore);
      shot.look = RAIL_NAME;
    },
  },
});

/* ======================================================================================================
 * missile+arc: Storm Carrier. The Arc mastery's gateway grants nothing by itself on the launcher; the sparks jump
 * with s:arc's numbers through the core's chains (so Forked Sparks and Thunderhead, which add arc.jumps, work).
 * ====================================================================================================== */

/** Storm Carrier: "Every {missile+arc.sparkEvery} in flight a missile throws a spark at the nearest enemy within
 *  {arc.jumpRange} for {missile+arc.sparkDamage} of its damage; the spark jumps {arc.jumps} times, each jump with
 *  {arc.jumpShare} of the spark." Every missile of the tower in the air (main, pods, ripples) has its own clock
 *  from its launch. The spark is a zap from the missile's position (cause 'chain'), then a chain from the enemy it
 *  struck. The missile's damage is rebuilt from the sheet (flyingDamage: API gap). */
export const storm = defineMechanic<{ next: Map<number, number>; sweep: number }>({
  id: 'missile+arc.storm',
  makes: 'chain',
  state: () => ({ next: new Map(), sweep: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      const every = Math.max(0.05, ctx.stat('missile+arc.sparkEvery'));
      const reach = units(ctx.stat('arc.jumpRange'));
      const list = ctx.projectiles();
      for (const p of list) {
        if (p.kind !== 'missile') continue;
        const at = st.next.get(p.id);
        if (at === undefined) { st.next.set(p.id, ctx.time + every); continue; }
        if (ctx.time < at) continue;
        st.next.set(p.id, at + every);
        const e = ctx.nearest(p.x, p.y, reach);
        if (!e) continue;
        const amount = flyingDamage(ctx, p) * ctx.stat('missile+arc.sparkDamage') / 100;
        ctx.zap(p.x, p.y, e, amount);
        ctx.chain(e, { amount, jumps: ctx.stat('arc.jumps'), range: reach, share: ctx.stat('arc.jumpShare') / 100 });
      }
      if (ctx.time >= st.sweep) {          // forget missiles that landed
        st.sweep = ctx.time + 1;
        const alive = new Set(list.map((p) => p.id));
        for (const id of st.next.keys()) if (!alive.has(id)) st.next.delete(id);
      }
    },
  },
});

/** Relay Warhead: "On impact the blast jumps as lightning from the target to up to {missile+arc.relayJumps}
 *  enemies within {arc.jumpRange}, each taking {missile+arc.relayDamage} of the damage." Reading: a chain (the
 *  data: "Relay Warhead turns each impact into a chain"): each jump goes from the last enemy reached to the next
 *  within jump range, each taking relayDamage of the missile's damage at impact. Every missile that would have
 *  exploded relays (pods and ripples too). A missile that lands on empty ground has no target to jump from. */
export const relay = defineMechanic({
  id: 'missile+arc.relay',
  listens: MISSILE_HITS,
  makes: 'chain',
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot) || !L.enemy) return;
      ctx.chain(L.enemy, {
        amount: impactDamage(ctx, L.shot, L.x, L.y), jumps: ctx.stat('missile+arc.relayJumps'),
        range: units(ctx.stat('arc.jumpRange')), share: ctx.stat('missile+arc.relayDamage') / 100,
      });
    },
  },
});

/* ======================================================================================================
 * missile+beam: Focused Warheads. The gateway grants beam.lock (the Beam implementer's, ../beam/lock.ts): the
 * Lock fills on the tower's target; what a full Lock gives on the launcher is here, scaled by beam.lockPower.
 * ====================================================================================================== */

/** Focused Warheads: "At full Focus Lock, missiles deal +{missile+beam.lockDamage} damage, times the Lock strength
 *  ({beam.lockPower})." Reading (the pair's text: "the harder every missile hits IT"): the missiles' hits on the
 *  locked target, while the Lock is full. */
export const lens = defineMechanic({
  id: 'missile+beam.lens',
  listens: MISSILE_HITS,
  hooks: {
    preHit(ctx, hit) {
      if (!isMissileHit(hit) || hit.enemy !== ctx.target || !lockFull(ctx)) return;
      hit.amount *= 1 + (ctx.stat('missile+beam.lockDamage') / 100) * lockPower(ctx);
    },
  },
});

/** Lock Relay: "When the locked target dies, the Lock passes in full to the next target; on a switch away from a
 *  living enemy it keeps {beam.lockKeep}." The switch rule is beam.lock's own (it keeps beam.lockKeep on every
 *  switch); on a death this puts back the whole Lock it had before (beam.lock runs first, order -20). When the
 *  death leaves no target, the Lock waits for the next one. With Singularity Lens ("a new target always starts from
 *  an empty Lock") the Lens wins, as the Beam implementer proposes (SHARED.md). */
export const lockRelay = defineMechanic<{ pending: number }>({
  id: 'missile+beam.lockRelay',
  state: () => ({ pending: 0 }),
  hooks: {
    retarget(ctx, _from, to, why) {
      const st = ctx.state;
      if (ctx.has('beam.singularity')) { st.pending = 0; return; }   // "a new target always starts from an empty Lock"
      if (why === 'died') st.pending = Math.max(st.pending, lockBefore(ctx));
      if (to && st.pending > 0) { setLock(ctx, Math.max(ctx.tower.lock, st.pending)); st.pending = 0; }
      else if (to && why !== 'died') st.pending = 0;
    },
  },
});

/** Superheated Warheads: "At full Lock, the blast deals +{missile+beam.lockBlast} damage to others, scaled by Lock
 *  strength ({beam.lockPower})." Read by the warhead: a missile that hits the locked target at full Lock adds it to
 *  the blast's share (at most 100% in all). */
export const superheated = defineMechanic({ id: 'missile+beam.superheated', hooks: {} });

interface Beam { link: Link; to: Foe; toId: number }

/** Solar Pursuit: "While it flies, each missile beams the nearest enemy within {missile+beam.flightReach} for
 *  {missile+beam.flightBeam} of its damage per second." Each of the tower's missiles in the air holds a standing
 *  link (kind 'beam', cause 'link': like any beam it ignores armour) to the nearest enemy within reach of the
 *  missile, re-chosen every 0.1 s; it ends when the missile lands. The link rides on the missile (LinkSpec.from).
 *  PHASE2: until the core moves a link's end with its projectile, the beam is drawn from the tower; the damage is
 *  the same. The missile's damage is rebuilt from the sheet (flyingDamage: API gap). */
export const solarPursuit = defineMechanic<{ beams: Map<number, Beam>; next: number }>({
  id: 'missile+beam.solarPursuit',
  makes: 'link',
  state: () => ({ beams: new Map(), next: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      if (ctx.time < st.next) return;
      st.next = ctx.time + 0.1;
      const reach = units(ctx.stat('missile+beam.flightReach'));
      const share = ctx.stat('missile+beam.flightBeam') / 100;
      const seen = new Set<number>();
      for (const p of ctx.projectiles()) {
        if (p.kind !== 'missile') continue;
        seen.add(p.id);
        const e = ctx.nearest(p.x, p.y, reach);
        const b = st.beams.get(p.id);
        if (b && b.to === e && e && e.id === b.toId && b.link.until > ctx.time) continue;
        if (b) { b.link.end(); st.beams.delete(p.id); }
        if (!e) continue;
        const link = ctx.link({ kind: 'beam', look: 'missile+beam.solarPursuit', a: null, from: p as ProjectileView, b: e, seconds: 60, dps: flyingDamage(ctx, p) * share, width: 0.05 });
        st.beams.set(p.id, { link, to: e, toId: e.id });
      }
      for (const [id, b] of st.beams) if (!seen.has(id)) { b.link.end(); st.beams.delete(id); }
    },
    off(ctx) { for (const b of ctx.state.beams.values()) b.link.end(); ctx.state.beams.clear(); },
  },
});

interface Burning { e: Foe; id: number; parts: { dps: number; from: number; until: number }[] }

/** Thermal Execution: "Missiles attach instead of exploding and burn for {missile+beam.burn} of their damage per
 *  second for {missile+beam.burnTime}. Each attached missile burns away {missile+beam.armorBurn} of the armour, up to
 *  {missile+beam.armorBurnMax}." (The keystone revokes the warhead.) Every missile hit attaches: the impact (x0.6
 *  by the sheet) is the hit itself, then its own burn of burn% of that hit's damage per second; burns of several
 *  attached missiles add up (the core's burn keeps one per mechanic, so the burn is dealt here as damage over time,
 *  cause 'dot', every 0.25 s: no armour, as any burn). The armour burn is a shred tag that each missile raises by
 *  armorBurn up to armorBurnMax and that lasts while missiles burn (renewed for burnTime by each). */
export const thermalExecution = defineMechanic<{ list: Burning[]; next: number }>({
  id: 'missile+beam.thermalExecution',
  listens: MISSILE_HITS,
  makes: 'dot',
  state: () => ({ list: [], next: 0 }),
  hooks: {
    hit(ctx, hit) {
      if (!isMissileHit(hit) || hit.amount <= 0) return;
      const e = hit.enemy, time = ctx.stat('missile+beam.burnTime');
      if (!(time > 0)) return;
      const st = ctx.state;
      if (e.alive) {
        let b = st.list.find((x) => x.e === e && x.id === e.id);
        if (!b) { b = { e, id: e.id, parts: [] }; st.list.push(b); }
        b.parts.push({ dps: hit.amount * ctx.stat('missile+beam.burn') / 100, from: ctx.time, until: ctx.time + time });
        const max = ctx.stat('missile+beam.armorBurnMax') / 100;
        const now = ctx.tag(e, ARMOR_BURN);
        ctx.setTag(e, ARMOR_BURN, Math.min(max, now + ctx.stat('missile+beam.armorBurn') / 100), time);
      }
      if (st.next === 0) st.next = ctx.time + 0.25;
    },
    tick(ctx) {
      const st = ctx.state;
      if (st.list.length === 0 || ctx.time < st.next) return;
      const from = st.next - 0.25;
      st.next = ctx.time + 0.25;
      let keep = 0;
      for (const b of st.list) {
        if (!b.e.alive || b.e.id !== b.id) continue;
        let dmg = 0, k = 0;
        for (const p of b.parts) {
          dmg += p.dps * Math.max(0, Math.min(ctx.time, p.until) - Math.max(from, p.from));
          if (p.until > ctx.time) b.parts[k++] = p;
        }
        b.parts.length = k;
        if (dmg > 0) ctx.damage(b.e, dmg, { cause: 'dot', name: 'missile+beam.thermalExecution' });
        if (k > 0) st.list[keep++] = b;
      }
      st.list.length = keep;
      if (keep === 0) st.next = 0;
    },
  },
});

/** Orbital Strike: "Every {missile+beam.strikeEvery}th impact calls a beam down on the impact point: it stands
 *  {missile+beam.strikeTime} and deals {missile+beam.strikeDamage} of the missile damage per second to every enemy
 *  within {missile+beam.strikeRadius}." Impacts of the tower's own missiles (attack and repeats; pods and ripples
 *  would make it a carpet the keystone does not describe), on an enemy or on the ground. A standing zone of kind
 *  'strike' (cause 'zone': no armour, like every beam). The missile damage is the impact's (Long Flight included). */
export const orbitalStrike = defineMechanic<{ n: number }>({
  id: 'missile+beam.orbitalStrike',
  makes: 'zone',
  state: () => ({ n: 0 }),
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot) || ctx.flagged(L.shot, POD) || ctx.flagged(L.shot, RIPPLE)) return;
      const every = Math.max(1, Math.floor(ctx.stat('missile+beam.strikeEvery')));
      const st = ctx.state;
      st.n++;
      if (st.n >= every) {
        st.n -= every;
        ctx.zone({
          kind: 'strike', look: 'missile+beam.orbitalStrike', x: L.x, y: L.y, r: units(ctx.stat('missile+beam.strikeRadius')),
          seconds: ctx.stat('missile+beam.strikeTime'), dps: impactDamage(ctx, L.shot, L.x, L.y) * ctx.stat('missile+beam.strikeDamage') / 100,
        });
      }
      ctx.pips(st.n, every);
    },
  },
});

export const PAIRS = [
  surge,
  double, burstingPods, airburst, shockwave,
  pursuit, needlePods, railLaunch,
  storm, relay,
  lens, lockRelay, superheated, solarPursuit, thermalExecution, orbitalStrike,
];

// The five pairings with the Missile Launcher as PRIMARY: 16 mechanics. Each builds on its secondary mastery's
// shared mechanic and numbers (owned by that weapon's implementer) through stats, tags and meters:
// - missile+gunner: the Gunner mastery's wind-up (gunner.windUp, granted by the gateway); Reload Surge is a kill counter.
// - missile+cannon: the Cannon mastery's explosion (cannonExplosion: cannon.payload, cannon.radius; Concussion).
// - missile+railgun: the Railgun mastery's pierce numbers (railgun.passes, railgun.passLoss).
// - missile+arc: the Arc mastery's jumps (arc.jumps, arc.jumpRange, arc.jumpShare) through the core's chains.
// - missile+beam: the Beam mastery's Focus Lock (beam.lock: TowerView.lock, beam.lockPower; ../beam/lock.ts).
import type { Foe, Link, ProjectileView } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { lockBefore, lockFull, lockPower, setLock } from '../beam/lock';
import { cannonExplosion } from '../cannon/shared';
import {
  ARMOR_BURN, POD, RAIL_NAME, RIPPLE, capTurns, flyingDamage, impactDamage, isMissileHit, isMissileShot, isPod,
  railPierces,
} from './shared';

const MISSILE_HITS = ['attack', 'repeat', 'projectile'] as const;

/* ======================================================================================================
 * missile+gunner: Belt-Fed Launcher. The gateway grants gunner.windUp itself (the Gunner implementer's); the
 * hybrid nodes are stats of it. Only Reload Surge is the pairing's.
 * ====================================================================================================== */

/** Reload Surge: "Every kill by this tower loads one missile, up to {missile+gunner.surge}: its next launch fires
 *  all the loaded missiles with it at once, with no reload." Kills by any of the tower's hits (missiles, blasts,
 *  sparks, the second explosion ...) load; the loaded missiles leave with the tower's next own attack as repeats of
 *  it at the same target (outside the fire rate; pods and ripples count them as launches). Kills made by the
 *  surge's own missiles (lineage 'repeat') never load (rule 2), so the surge cannot feed itself. */
export const surge = defineMechanic<{ loaded: number }>({
  id: 'missile+gunner.surge',
  listens: ['attack', 'repeat', 'projectile', 'chain', 'discharge', 'explosion', 'dot', 'zone', 'link', 'effect'],
  makes: 'repeat',
  state: () => ({ loaded: 0 }),
  hooks: {
    kill(ctx) {
      const st = ctx.state, max = Math.max(0, Math.floor(ctx.stat('missile+gunner.surge')));
      st.loaded = Math.min(max, st.loaded + 1);
      ctx.pips(st.loaded, max);
    },
    fire(ctx, shot) {
      const st = ctx.state;
      if (shot.cause !== 'attack' || st.loaded <= 0 || !shot.target) return;
      for (let i = 0; i < st.loaded; i++) ctx.repeat({ target: shot.target, look: 'missile+gunner.surge' });
      st.loaded = 0;
      ctx.pips(0, Math.max(0, Math.floor(ctx.stat('missile+gunner.surge'))));
    },
  },
});

/* ======================================================================================================
 * missile+cannon: Double Detonation. The gateway grants cannon.concussion (the Cannon implementer's) and this;
 * the Cannon mastery's gateway grants cannon.explosion, which only answers shots flagged EXPLOSIVE (none here).
 * ====================================================================================================== */

interface Pending { x: number; y: number; hit: number; at: number }

/** Double Detonation: "Every impact sets off a second explosion {missile+cannon.delay} later: {cannon.payload} of
 *  the hit to every enemy within {cannon.radius}." The second explosion IS a Cannon mastery explosion: it is made
 *  with the Cannon implementer's cannonExplosion() (../cannon/shared.ts: payload, radius, Shaped Charge), so the
 *  mastery's Concussion (the pair's "stuns enemies for 0.2 s", cannon.concussion), Volatile and Chain Reaction
 *  answer it by themselves. Readings: the impact of the main missile (Bursting Pods: pods and ripples too),
 *  wherever it lands, also with no blast of its own (the Seeker keeps the second detonation, as the data says);
 *  "the hit" as for the warhead (the missile's damage at impact); "every enemy" includes the one the missile hit.
 *  Shockwave Warhead's push comes with it. Delayed by a pending list in the tick, so the push comes with the
 *  damage. */
export const double = defineMechanic<{ list: Pending[] }>({
  id: 'missile+cannon.double',
  listens: MISSILE_HITS,
  makes: 'explosion',
  state: () => ({ list: [] }),
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot)) return;
      if (isPod(ctx, L.shot) && !ctx.has('missile+cannon.burstingPods')) return;
      ctx.state.list.push({ x: L.x, y: L.y, hit: impactDamage(ctx, L.shot, L.x, L.y), at: ctx.time + Math.max(0, ctx.stat('missile+cannon.delay')) });
    },
    tick(ctx) {
      const st = ctx.state;
      if (st.list.length === 0) return;
      const push = ctx.has('missile+cannon.shockwave') ? units(ctx.stat('missile+cannon.push')) : 0;
      let keep = 0;
      for (const p of st.list) {
        if (p.at > ctx.time + 1e-9) { st.list[keep++] = p; continue; }
        cannonExplosion(ctx, p.x, p.y, p.hit, null, { name: 'missile+cannon.double' });
        if (push > 0) for (const e of ctx.near(p.x, p.y, units(ctx.stat('cannon.radius')))) ctx.push(e, push);
      }
      st.list.length = keep;
    },
  },
});

/** Bursting Pods: "Pod missiles and ripple missiles also set off the second explosion." Read by Double Detonation
 *  (its land hook lets pods and ripples through when this is on). */
export const burstingPods = defineMechanic({ id: 'missile+cannon.burstingPods', hooks: {} });

/** Overhead Detonation: "Missiles explode above the target: everyone in the missile's blast takes the same damage
 *  as the target (a missile with no blast spreads only its second explosion)." Read by the warhead: its share
 *  becomes 100% of the hit (before crit, so a crit on the target is not copied to the crowd). The keystone's wider
 *  second explosion is its mod on cannon.radius, so a Seeker (no blast) still gains from it. */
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
      shot.carryReach = Math.max(shot.carryReach, units(ctx.stat('missile+railgun.reach')));
    },
  },
});

/** Needle Pods: "Pod missiles and ripple missiles pierce and pursue like the main missile." Read by launchMissile
 *  (./shared.ts): with this on, pods and ripples carry Piercing Pursuit (carry on every hit, carryShare = 1 -
 *  railgun.passLoss, carryReach = missile+railgun.reach) or, with Rail Launch, its sweep. */
export const needlePods = defineMechanic({ id: 'missile+railgun.needlePods', hooks: {} });

/** Rail Launch: "Missiles leave the tube on rails and pierce every enemy on the straight line to their target,
 *  losing {railgun.passLoss} damage per enemy pierced, then explode on it. They do not pursue past the target." The
 *  speed (x3) and the halved passLoss are the keystone's stats (Sabot Casing lowers it further); the missile sweeps
 *  (Shot.sweep: it hits whatever its path crosses) with as many pierces as enemies stand on the line to its target
 *  (railPierces), so it stops and explodes on the target. The keystone revokes Piercing Pursuit (its fire hook
 *  also checks this); the Seeker's fly-ons after a kill are another mechanic and stay. */
export const railLaunch = defineMechanic({
  id: 'missile+railgun.railLaunch',
  hooks: {
    fire(ctx, shot) {
      if (!isMissileShot(shot) || !shot.target) return;
      shot.carryOnHit = false;
      shot.sweep = true;
      shot.pierce = railPierces(ctx, ctx.tower.x, ctx.tower.y, shot.target);
      shot.pierceLoss = Math.max(0, Math.min(1, ctx.stat('railgun.passLoss') / 100));
      shot.look = RAIL_NAME;
    },
  },
});

/* ======================================================================================================
 * missile+arc: Storm Carrier. The pairing's gateway also grants arc.charge (the Arc implementer's, x3 charge per
 * hit): the missiles' own hits charge enemies and the Arc's code discharges them; nothing of it is copied here. The
 * sparks jump with s:arc's numbers through the core's chains (so Forked Sparks and Thunderhead, which add
 * arc.jumps, work).
 * ====================================================================================================== */

/** Storm Carrier: "Every {missile+arc.sparkEvery} in flight a missile throws a spark at the nearest enemy within
 *  {arc.jumpRange} for {missile+arc.sparkDamage} of its damage; the spark jumps {arc.jumps} times, each jump with
 *  {arc.jumpShare} of the spark." Every missile of the tower in the air (main, pods, ripples) has its own clock
 *  from its launch. The spark is a zap from the missile's position (cause 'chain'), then a chain from the enemy it
 *  struck. The missile's damage is its live damage in flight (ProjectileView.damage). Interval floor: see
 *  SPARK_FLOOR. */
/** The shortest spark interval the tick loop is asked for (the stat's own minimum is 0.1 s; this only guards a
 *  zero from a future modifier, an implementation limit, not a design number). */
const SPARK_FLOOR = 1 / 60;

export const storm = defineMechanic<{ next: Map<number, number>; sweep: number }>({
  id: 'missile+arc.storm',
  makes: 'chain',
  state: () => ({ next: new Map(), sweep: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      const every = Math.max(SPARK_FLOOR, ctx.stat('missile+arc.sparkEvery'));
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
        const amount = flyingDamage(p) * ctx.stat('missile+arc.sparkDamage') / 100;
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

/** Relay Warhead: "No sparks in flight: on impact lightning jumps from the target to up to {missile+arc.relayJumps}
 *  enemies within {arc.jumpRange}, each jump dealing {missile+arc.relayDamage} of the missile's damage. The blast
 *  stays." (The keystone revokes the sparks, missile+arc.storm; the warhead keeps exploding.) Reading: a chain (the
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
 *  strength ({beam.lockPower}). A missile with no blast (Seeker Battery, Thermal Execution) deals that much more
 *  damage to the locked target instead." The blast part is read by the warhead: a missile that hits the locked
 *  target at full Lock adds it to the blast's share (at most 100% in all). Without missile.warhead, this preHit
 *  raises the missile's own hit on the locked target at full Lock (Thermal Execution's burn follows the hit). */
export const superheated = defineMechanic({
  id: 'missile+beam.superheated',
  listens: MISSILE_HITS,
  hooks: {
    preHit(ctx, hit) {
      if (ctx.has('missile.warhead') || !isMissileHit(hit) || hit.enemy !== ctx.target || !lockFull(ctx)) return;
      hit.amount *= 1 + (ctx.stat('missile+beam.lockBlast') / 100) * lockPower(ctx);
    },
  },
});

interface Beam { link: Link; to: Foe; toId: number }
/** How often a flight beam looks again for the nearest enemy, and its drawn width in tiles (implementation and
 *  look, not design numbers). The link's own life is unbounded: the core ends it when the missile lands. */
const RECHOOSE = 0.1;
const BEAM_WIDTH = 0.05;

/** Solar Pursuit: "While it flies, each missile beams the nearest enemy within {missile+beam.flightReach} for
 *  {missile+beam.flightBeam} of its damage per second." Each of the tower's missiles in the air holds a standing
 *  link (kind 'beam', cause 'link': like any beam it ignores armour) to the nearest enemy within reach of the
 *  missile, re-chosen every RECHOOSE seconds; the link rides on the missile (LinkSpec.from) and the core ends it
 *  when the missile lands. Its damage follows the missile's live damage (ProjectileView.damage). */
export const solarPursuit = defineMechanic<{ beams: Map<number, Beam>; next: number }>({
  id: 'missile+beam.solarPursuit',
  makes: 'link',
  state: () => ({ beams: new Map(), next: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      if (ctx.time < st.next) return;
      st.next = ctx.time + RECHOOSE;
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
        const link = ctx.link({ kind: 'beam', look: 'missile+beam.solarPursuit', a: null, from: p as ProjectileView, b: e, seconds: Infinity, dps: flyingDamage(p) * share, width: BEAM_WIDTH });
        st.beams.set(p.id, { link, to: e, toId: e.id });
      }
      for (const [id, b] of st.beams) if (!seen.has(id)) { b.link.end(); st.beams.delete(id); }
    },
    off(ctx) { for (const b of ctx.state.beams.values()) b.link.end(); ctx.state.beams.clear(); },
  },
});

/** At most this many burns of attached missiles on one enemy at once: the core's limit of burns per enemy (16),
 *  less room for other mechanics' burns. With more missiles attached, the burn ending soonest is renewed. */
const ATTACHED_MAX = 12;

/** Thermal Execution: "Missiles attach instead of exploding and burn for {missile+beam.burn} of their damage per
 *  second for {missile+beam.burnTime}. Each attached missile burns away {missile+beam.armorBurn} of the armour, up to
 *  {missile+beam.armorBurnMax}." (The keystone revokes the warhead.) Every missile hit attaches: the impact (x0.6
 *  by the sheet) is the hit itself, then its own burn of burn% of that hit's damage per second, as one stack of the
 *  core's stacking damage over time (ctx.dot: no armour, sets the burning status), so the burns of several
 *  attached missiles add up. The armour burn is a shred tag that each missile raises by armorBurn up to
 *  armorBurnMax and that lasts while missiles burn (renewed for burnTime by each). */
export const thermalExecution = defineMechanic({
  id: 'missile+beam.thermalExecution',
  listens: MISSILE_HITS,
  makes: 'dot',
  hooks: {
    hit(ctx, hit) {
      if (!isMissileHit(hit) || hit.amount <= 0 || !hit.enemy.alive) return;
      const e = hit.enemy, time = ctx.stat('missile+beam.burnTime');
      if (!(time > 0)) return;
      ctx.dot!(e, hit.amount * ctx.stat('missile+beam.burn') / 100, time, { name: 'missile+beam.thermalExecution', stacks: ATTACHED_MAX });
      const max = ctx.stat('missile+beam.armorBurnMax') / 100;
      ctx.setTag(e, ARMOR_BURN, Math.min(max, ctx.tag(e, ARMOR_BURN) + ctx.stat('missile+beam.armorBurn') / 100), time);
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

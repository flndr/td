// The six pairings with Plasma as PRIMARY (x:plasma+<s>): Rapid Plasma (gunner), Explosive Plasma (cannon), Homing
// Plasma (missile), Piercing Plasma (railgun), Charged Plasma (arc), Lock-on Plasma (beam), each with its two
// synergies. The second weapon's own lent mechanics run beside them where its gateway grants one (the Cannon's
// cannon.explosion caps, the Missile's missile.redirect turns, the Railgun's railgun.passThrough pierce, the Arc's
// arc.charge, the Beam's beam.lock): these only add what the pairing says on a Plasma gun.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { cannonExplosion, cappedRadius, hitDamage } from '../cannon/shared';
import { CHAIN_DISCHARGE } from '../arc/tags';
import {
  LINE_FIELD_W, marks, LOCK_FULL, PASS_WINDOW, SALVO_GAP,
  dist, fieldsOf, inside, isAttack, layField, pct, ref, live, type Ref,
} from './shared';

const BUF: Foe[] = [];

/* ====================================================================================================== */
/* plasma+gunner: Rapid Plasma                                                                             */
/* ====================================================================================================== */

/** plasma+gunner.salvos (Rapid Plasma, the gateway): "Every attack is a salvo of {plasma+gunner.salvo} shots, each
 *  with {plasma+gunner.salvoDamage} of the damage. While the gun keeps firing, its shots grow over
 *  {gunner.windTime} by up to +{gunner.windUp}; a pause longer than {gunner.windHold} resets it."
 *  As the Cannon's Rapid Shells: the attack leaves at the gun's own rate (inside its band) and brings salvo - 1 more
 *  shots as repeats SALVO_GAP s apart; the wind-up is the Gunner's meter (ctx.tower.spin) and grows the damage
 *  (live.damage), never the fire rate. With Split Salvo the repeats go to other enemies in range. */
export const salvos = defineMechanic<{ pause: number }>({
  id: 'plasma+gunner.salvos',
  order: -20,
  makes: 'repeat',
  state: () => ({ pause: 0 }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      let v = ctx.tower.spin;
      if (ctx.tower.activity !== 'idle') {
        st.pause = 0;
        v = Math.min(1, v + ctx.dt / Math.max(ctx.dt, ctx.stat('gunner.windTime')));
      } else {
        st.pause += ctx.dt;
        if (st.pause > ctx.stat('gunner.windHold')) v = 0;
      }
      ctx.meter('spin', v);
    },
    modify(ctx, lv) { lv.damage *= 1 + pct(ctx.stat('gunner.windUp')) * ctx.tower.spin; },
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const share = pct(ctx.stat('plasma+gunner.salvoDamage'));
      shot.damage *= share;
      const n = Math.floor(ctx.stat('plasma+gunner.salvo'));
      if (n <= 1) return;
      const tg = shot.target;
      let others: Foe[] = [];
      if (tg && ctx.has('plasma+gunner.split')) {
        others = BUF;
        others.length = 0;
        for (const e of ctx.inRange()) if (e !== tg && e.alive && !e.hidden) others.push(e);
        others.sort((a, b) => b.d - a.d);   // the furthest along first, as First targets
      }
      for (let j = 1; j < n; j++) ctx.repeat({ target: others[j - 1] ?? tg, delay: j * SALVO_GAP, damage: share, look: 'plasma+gunner.salvos' });
    },
    off(ctx) { ctx.meter('spin', 0); },
  },
});

/** plasma+gunner.hammer (Hammer Shot): "Every {plasma+gunner.hammerEvery}th shot in a row on the same enemy is a
 *  hammer: {plasma+gunner.hammerMult} damage, and a shield it breaks stays down {plasma+gunner.hammerDisrupt}
 *  longer." Every shot that leaves at the tower's target counts (salvo shots too); a new target or a pause starts the
 *  row again. The longer Disrupted is read by disruptSeconds (./shared.ts) from the HAMMER flag. */
export const hammer = defineMechanic<{ n: number; on: number }>({
  id: 'plasma+gunner.hammer',
  state: () => ({ n: 0, on: -1 }),
  hooks: {
    tick(ctx) { if (!ctx.target) ctx.state.n = 0; },
    fire(ctx, shot) {
      if (!isAttack(shot)) return;
      const st = ctx.state;
      const id = shot.target ? shot.target.id : -1;
      if (id !== st.on) { st.on = id; st.n = 0; }
      const every = Math.max(1, Math.floor(ctx.stat('plasma+gunner.hammerEvery')));
      st.n++;
      if (st.n >= every) {
        st.n = 0;
        shot.damage *= ctx.stat('plasma+gunner.hammerMult');
        ctx.flag(shot, marks().HAMMER);
        shot.look = 'plasma+gunner.hammer';
        shot.size = Math.max(shot.size, 1.4);
      }
      ctx.pips(st.n, every);
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/** plasma+gunner.split (Split Salvo): "The shots of a salvo go to different enemies in range, the target first;
 *  with fewer enemies the rest go to the target." Done by the salvo (above), which asks whether this is on; the +1
 *  shot is data. */
export const split = defineMechanic({ id: 'plasma+gunner.split', hooks: {} });

/* ====================================================================================================== */
/* plasma+cannon: Explosive Plasma                                                                         */
/* ====================================================================================================== */

/** plasma+cannon.explode (Explosive Plasma, the gateway): "Every hit of a shot explodes: the
 *  {plasma+cannon.targets} nearest other enemies within {cannon.radius} take {cannon.payload} of the hit. Every field
 *  of the tower ends in one last explosion as it fades: {plasma+cannon.fade} of its damage a second to the
 *  {plasma+cannon.fadeTargets} nearest enemies in it."
 *  The hit's explosion is a Cannon mastery explosion (cannonExplosion: Concussion and Death Explosion work on it),
 *  capped to the nearest targets here (explode hook); Shaped Plasma halves its reach and adds the target's share.
 *  The fading field's explosion is made where the field ends (./shared.ts payFields), capped to fadeTargets here. */
export const explode = defineMechanic({
  id: 'plasma+cannon.explode',
  makes: 'explosion',
  hooks: {
    hit(ctx, hit) {
      if (!isAttack(hit.shot)) return;
      const hd = hitDamage(hit);
      const shaped = ctx.has('plasma+cannon.shaped');
      cannonExplosion(ctx, hit.x, hit.y, hd, hit.enemy, { name: 'plasma+cannon.explode', radiusMul: shaped ? 0.5 : 1 });
      if (shaped && hit.enemy.alive) {
        const extra = hd * pct(ctx.stat('plasma+cannon.shaped'));
        if (extra > 0) ctx.damage(hit.enemy, extra, { cause: 'explosion', name: 'plasma+cannon.shaped' });
      }
    },
    explode(ctx, x) {
      if (x.name === 'plasma+cannon.explode') x.r = cappedRadius(ctx, x.x, x.y, x.r, Math.floor(ctx.stat('plasma+cannon.targets')), x.exclude);
      else if (x.name === 'plasma+cannon.fade') x.r = cappedRadius(ctx, x.x, x.y, x.r, Math.floor(ctx.stat('plasma+cannon.fadeTargets')), x.exclude);
    },
  },
});

/** plasma+cannon.detonation (Field Detonation): "A fading field explodes for {plasma+cannon.fade} of its damage a
 *  second on up to {plasma+cannon.fadeTargets} enemies in it." The gateway's fading explosion with the synergy's
 *  numbers (data). */
export const detonation = defineMechanic({ id: 'plasma+cannon.detonation', hooks: {} });
/** plasma+cannon.shaped (Shaped Plasma): "Explosions reach half as far, and the shot's own target also takes
 *  {plasma+cannon.shaped} of the hit." Done by the gateway's hit hook (above). */
export const shaped = defineMechanic({ id: 'plasma+cannon.shaped', hooks: {} });

/* ====================================================================================================== */
/* plasma+missile: Homing Plasma                                                                           */
/* ====================================================================================================== */

/** plasma+missile.guided (Homing Plasma, the gateway): "Shots and orbs steer after their target and land on it even
 *  when it turns or speeds up. A shot whose target dies or hides turns to another enemy within {missile.seekReach},
 *  up to {missile.redirects} times." The shots steer (the core's homing flight); the turns are the Missile mastery's
 *  own missile.redirect (its gateway), which gives every shot its re-targets and reach. */
export const guided = defineMechanic({
  id: 'plasma+missile.guided',
  hooks: { fire(ctx, s) { if (isAttack(s)) s.homing = true; } },
});

/** plasma+missile.creep (Creeping Field): "The tower's fields drift toward the nearest enemy at
 *  {plasma+missile.creep}." Moved in ./shared.ts payFields, toward the nearest enemy within the turn reach. */
export const creep = defineMechanic({ id: 'plasma+missile.creep', hooks: {} });

/** plasma+missile.pursuit (Pursuit Shot): "A shot that kills flies on to the toughest enemy within
 *  {plasma+missile.pursuitReach} with {missile.carryDamage} of its damage, up to {missile.carryOn} times." The core's
 *  carry after a kill, picking the strongest. */
export const pursuit = defineMechanic({
  id: 'plasma+missile.pursuit',
  hooks: {
    fire(ctx, s) {
      if (!isAttack(s)) return;
      s.carry = Math.max(s.carry, Math.floor(ctx.stat('missile.carryOn')));
      s.carryShare = pct(ctx.stat('missile.carryDamage'));
      s.carryReach = units(ctx.stat('plasma+missile.pursuitReach'));
      s.pick = 'strong';
    },
  },
});

/* ====================================================================================================== */
/* plasma+railgun: Piercing Plasma                                                                         */
/* ====================================================================================================== */

/** plasma+railgun.pierce (Piercing Plasma, the gateway): "Shots pierce up to {railgun.passes} more enemies, each
 *  after the first taking {railgun.passLoss} less. The line from the first enemy to the last holds a thin field for
 *  {plasma+railgun.lineTime}: {plasma+railgun.lineShare} of the shot a second." The pierce is the Railgun mastery's
 *  own railgun.passThrough (its gateway); where a shot that pierced ends, a line field from the first enemy it hit
 *  to the last (the Railgun's line width). */
export const pierce = defineMechanic({
  id: 'plasma+railgun.pierce',
  hooks: {
    land(ctx, l) {
      if (!isAttack(l.shot) || l.hits.length < 2) return;
      const a = l.hits[0], b = l.hits[l.hits.length - 1];
      layField(ctx, {
        x: a.x, y: a.y, x1: b.x, y1: b.y, r: LINE_FIELD_W, seconds: ctx.stat('plasma+railgun.lineTime'),
        dps: l.shot.damage * pct(ctx.stat('plasma+railgun.lineShare')), name: 'plasma+railgun.pierce',
      });
    },
  },
});

/** plasma+railgun.line (Plasma Line): "The line stays lit for {plasma+railgun.lineTime}, and the shot pierces with
 *  no loss." The numbers are data (4 more pierced, no loss, 2 s); the gateway's line does the rest. */
export const line = defineMechanic({ id: 'plasma+railgun.line', hooks: {} });

/** plasma+railgun.breach (Breach Shot): "The shot stays inside its target: +{plasma+railgun.breach} damage, and a
 *  field rides on the target for {plasma+railgun.rideTime}, hurting it and the enemies beside it." No pierce (the
 *  synergy revokes the pierce); the riding field has the gun's field radius and the line's share of the shot. One
 *  riding field per enemy: a new shot lays a new one (the strongest counts). */
export const breach = defineMechanic({
  id: 'plasma+railgun.breach',
  hooks: {
    preHit(ctx, hit) { if (isAttack(hit.shot) && hit.pierced === 0) hit.amount *= 1 + pct(ctx.stat('plasma+railgun.breach')); },
    hit(ctx, hit) {
      if (!isAttack(hit.shot) || hit.pierced > 0 || !hit.enemy.alive) return;
      layField(ctx, {
        x: hit.enemy.x, y: hit.enemy.y, r: units(ctx.stat('plasma.fieldRadius')), seconds: ctx.stat('plasma+railgun.rideTime'),
        dps: hitDamage(hit) * pct(ctx.stat('plasma+railgun.lineShare')), follow: hit.enemy, name: 'plasma+railgun.breach',
      });
    },
  },
});

/* ====================================================================================================== */
/* plasma+arc: Charged Plasma                                                                              */
/* ====================================================================================================== */

/** plasma+arc.field (Charged Plasma, the gateway): "The tower's fields add {plasma+arc.fieldCharge} charge a second
 *  to every enemy in them; hits add {arc.chargePerHit}. A full enemy ({arc.chargeMax}) discharges {arc.discharge}
 *  and jumps {arc.jumps} times." The hits' charge and the discharge are the Arc mastery's own arc.charge (granted with
 *  it); the fields' charge is added in ./shared.ts payFields, once a field tick for each enemy in any of the tower's
 *  fields. */
export const chargedField = defineMechanic({ id: 'plasma+arc.field', hooks: {} });

/** plasma+arc.live (Live Field): "A discharge of an enemy inside one of the tower's fields jumps
 *  {plasma+arc.liveJumps} more times, only to enemies in that field." Its chain hook: a discharge chain whose
 *  origin stands in a field of the tower gets the extra jumps and skips every enemy outside that field. */
export const liveField = defineMechanic({
  id: 'plasma+arc.live',
  hooks: {
    chain(ctx, spec) {
      if (spec.name !== CHAIN_DISCHARGE || !spec.origin) return;
      const o = spec.origin;
      const f = fieldsOf(ctx).find((z) => inside(z, z.line, o.x, o.y, o.r));
      if (!f) return;
      spec.jumps += Math.floor(ctx.stat('plasma+arc.liveJumps'));
      const skip: number[] = [...(spec.skip ?? [])];
      for (const e of ctx.near(o.x, o.y, spec.range + 1, o)) if (!inside(f, f.line, e.x, e.y, e.r)) skip.push(e.id);
      spec.skip = skip;
    },
  },
});

/** plasma+arc.capacitor (Capacitor Shot): "Every {plasma+arc.capEvery}th shot fills its target's charge at once; the
 *  discharges it sets off stun for {plasma+arc.capStun}." The shot is flagged; its hit fills the Arc charge to its
 *  max (the Arc's own discharge then runs) and marks the enemy; the discharge hit on a marked enemy stuns it (the
 *  core's stun rule on champions and bosses). */
export const capacitor = defineMechanic<{ n: number }>({
  id: 'plasma+arc.capacitor',
  listens: ['attack', 'repeat', 'discharge'],
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, s) {
      if (s.cause !== 'attack') return;
      const every = Math.max(1, Math.floor(ctx.stat('plasma+arc.capEvery')));
      ctx.state.n++;
      if (ctx.state.n >= every) { ctx.state.n = 0; ctx.flag(s, marks().CAPACITOR); s.look = 'plasma+arc.capacitor'; }
      ctx.pips(ctx.state.n, every);
    },
    hit(ctx, hit) {
      const e = hit.enemy;
      if (hit.cause === 'discharge') {
        if (hit.name === CHAIN_DISCHARGE && ctx.tag(e, marks().CAP_MARK) > 0) { ctx.clearTag(e, marks().CAP_MARK); ctx.stun(e, ctx.stat('plasma+arc.capStun')); }
        return;
      }
      if (!ctx.flagged(hit.shot, marks().CAPACITOR) || !e.alive || hit.pierced > 0) return;
      ctx.setTag(e, marks().CAP_MARK, 1, 1);
      ctx.addTag(e, marks().CHARGE, Math.max(0, ctx.stat('arc.chargeMax') - ctx.tag(e, marks().CHARGE)));
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/* ====================================================================================================== */
/* plasma+beam: Lock-on Plasma                                                                             */
/* ====================================================================================================== */

/** plasma+beam.lock (Lock-on Plasma, the gateway): "At full Lock ({beam.lockTime} on one target) shots deal
 *  +{plasma+beam.lockDamage}, scaled by Lock strength ({beam.lockPower}), and a shield they break stays down
 *  {plasma+beam.lockDisrupt} longer." The Lock is the Beam mastery's own beam.lock (granted with it, the tower's
 *  `lock` meter); the longer Disrupted is read by disruptSeconds (./shared.ts). */
export const lockOn = defineMechanic({
  id: 'plasma+beam.lock',
  hooks: {
    preHit(ctx, hit) {
      if (!isAttack(hit.shot) || ctx.tower.lock < LOCK_FULL || hit.enemy !== ctx.target) return;
      hit.amount *= 1 + pct(ctx.stat('plasma+beam.lockDamage')) * pct(ctx.stat('beam.lockPower'));
    },
  },
});

/** plasma+beam.deep (Deep Plasma Lock): "While the Lock is full, the Locked enemy's shield cannot come back." Every
 *  tick at full Lock the target is Disrupted for a quarter second more (ctx.disrupt), so it ends as soon as the Lock
 *  does. */
export const deepLock = defineMechanic({
  id: 'plasma+beam.deep',
  hooks: {
    tick(ctx) { if (ctx.target && ctx.tower.lock >= LOCK_FULL) ctx.disrupt!(ctx.target, 0.25); },
  },
});

/** plasma+beam.passed (Passed Lock): "A kill passes {plasma+beam.pass} of the Lock to the nearest enemy and leaves a
 *  field where it fell." The kill keeps pass % of the Lock it had; the tower turns to the enemy nearest the kill
 *  (aim) and the Lock it gets there is that share (after the Beam's own reset: retarget late). The field is the gun's
 *  own (Spread's share and radius): without a Spread lane there is no field. */
export const passedLock = defineMechanic<{ keep: number; at: number; x: number; y: number; to: Ref | null }>({
  id: 'plasma+beam.passed',
  orders: { retarget: 50, aim: -50 },
  state: () => ({ keep: 0, at: -99, x: 0, y: 0, to: null }),
  hooks: {
    kill(ctx, hit) {
      if (!isAttack(hit.shot)) return;
      const st = ctx.state;
      st.keep = ctx.tower.lock * pct(ctx.stat('plasma+beam.pass'));
      st.at = ctx.time; st.x = hit.x; st.y = hit.y;
      const n = ctx.nearest(hit.x, hit.y, 1e3, hit.enemy);
      st.to = n && !n.hidden ? ref(n) : null;
      const share = pct(ctx.stat('plasma.fieldDamage'));
      if (share > 0) layField(ctx, { x: hit.x, y: hit.y, r: units(ctx.stat('plasma.fieldRadius')), seconds: ctx.stat('plasma.fieldTime'), dps: hit.shot!.damage * share, name: 'plasma+beam.passed' });
    },
    aim(ctx) {
      const st = ctx.state;
      if (ctx.time - st.at > PASS_WINDOW) return undefined;
      const e = live(st.to);
      if (!e || e.hidden) return undefined;
      const t = ctx.tower;
      return dist(e.x, e.y, t.x, t.y) <= (ctx.range ?? units(ctx.stat('range'))) + e.r ? e : undefined;
    },
    retarget(ctx, _from, to) {
      const st = ctx.state;
      if (!to || ctx.time - st.at > PASS_WINDOW || !(st.keep > 0)) return;
      ctx.meter('lock', Math.max(ctx.tower.lock, st.keep));
      st.keep = 0;
    },
  },
});

export const PAIRS = [salvos, hammer, split, explode, detonation, shaped, guided, creep, pursuit, pierce, line, breach, chargedField, liveField, capacitor, lockOn, deepLock, passedLock];

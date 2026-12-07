// The five pairings with the Cannon as PRIMARY: Thermal Lance (cannon+beam), Conductive Shrapnel (cannon+arc),
// Autoloader (cannon+gunner), Guided Shells (cannon+missile), Penetrator Shells (cannon+railgun).
// Each builds on its secondary mastery's shared numbers and mechanics: the Beam's Lock rate and strength
// (../beam/lock.ts), the Arc's jumps and their stun (arc.jumps, arc.jumpRange, arc.jumpShare, arc.shockTime; the
// Arc's own arc.charge charges every enemy a blast hits), the Gunner's hit counter numbers (gunner.nth,
// gunner.countPower; its wind-up and counter are the Gunner implementer's mechanics), the Missile's re-targets
// (missile.redirects, missile.seekReach; Relentless Pursuit is the Missile's), the Railgun's pierce (railgun.passes,
// railgun.passLoss; its Breach is the Railgun's).
import type { Ctx, Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { addCharge, chargePerHit } from '../arc/shared';
import { lockPower, lockRate } from '../beam/lock';
import { blastHooks, throwBomblets } from './primary';
import {
  CAPACITOR, EMITTER_LOCK, FRAGMENT_SPEED, HAMMER, LANCE_TICK, RATTLE_COUNT, SALVO_GAP,
  blastAmount, blastRadius, caught, copyInto, dist, isShell, live,
  outsideList, ownCause, pct, perTower, ref, type Blast, type Ref,
} from './shared';

const BUF: Foe[] = [];

/* ====================================================================================================== */
/* cannon+beam: Thermal Lance                                                                               */
/* ====================================================================================================== */

/** One embedded emitter: it burns its enemy and holds its own Lock on it. */
interface Emitter {
  at: Ref;
  /** Which of the enemy's emitters it is (1 .. {cannon+beam.emitters}): its burn has its own name. */
  core: number;
  /** Burn per second before the Lock bonus. */
  base: number;
  until: number;
  /** Its Lock, 0..1. */
  lock: number;
}
interface Lance { list: Emitter[]; lanceAt: number }
const EMITTERS = perTower<Lance>(() => ({ list: [], lanceAt: 0 }));
const BURN_NAMES = ['cannon+beam.emitter', 'cannon+beam.emitter.2', 'cannon+beam.emitter.3', 'cannon+beam.emitter.4', 'cannon+beam.emitter.5'];
const LANCE_NAMES = ['cannon+beam.lance', 'cannon+beam.lance.2', 'cannon+beam.lance.3', 'cannon+beam.lance.4', 'cannon+beam.lance.5'];

/** Burn per second of an emitter now: +{cannon+beam.lockBurn} % at full Lock, scaled by the Lock strength. */
function emitterDps(ctx: Ctx<any>, m: Emitter): number {
  return m.base * (m.lock >= 1 - 1e-9 ? 1 + pct(ctx.stat('cannon+beam.lockBurn')) * lockPower(ctx) : 1);
}

/** Embeds an emitter of `base` burn per second in e, or renews one: an enemy carries at most 1 emitter, or
 *  {cannon+beam.emitters} with Stacked Cores. A new shell renews (time and strength, the stronger stays) the
 *  emitter closest to running out once the enemy carries the most it can; its Lock goes on. */
function plant(ctx: Ctx<any>, e: Foe, base: number): void {
  if (!(base > 0) || !e.alive) return;
  const st = EMITTERS.get(ctx.tower);
  const most = ctx.has('cannon+beam.cores') ? Math.max(1, Math.floor(ctx.stat('cannon+beam.emitters'))) : 1;
  const time = ctx.stat('cannon+beam.emitterTime');
  if (!(time > 0)) return;
  let mine = 0, oldest: Emitter | null = null;
  const used = [false, false, false, false, false];
  for (const m of st.list) {
    if (live(m.at) !== e) continue;
    mine++;
    used[m.core - 1] = true;
    if (!oldest || m.until < oldest.until) oldest = m;
  }
  if (mine >= most && oldest) {
    // Meltdown: the emitter a new shell replaces explodes for its burn left first (its Lock goes on)
    if (ctx.has('cannon+beam.meltdown')) meltdownBurst(ctx, e, emitterDps(ctx, oldest) * Math.max(0, oldest.until - ctx.time), null);
    oldest.until = ctx.time + time;
    oldest.base = Math.max(oldest.base, base);
    return;
  }
  const core = Math.min(BURN_NAMES.length, used.indexOf(false) + 1 || BURN_NAMES.length);
  st.list.push({ at: ref(e), core, base, until: ctx.time + time, lock: 0 });
}

/** cannon+beam.emitter (gateway): "Each shell leaves an emitter in the enemy it hits: it burns for
 *  {cannon+beam.emitter} of the shell's damage per second for {cannon+beam.emitterTime}. It fills Lock over
 *  {beam.lockTime}; at full Lock it burns +{cannon+beam.lockBurn} more, scaled by Lock strength ({beam.lockPower}).
 *  A new shell renews it."
 *  The emitter's Lock is its own (the Beam mastery's Lock on the tower follows the tower's target, see
 *  ../beam/SHARED.md); it fills at the mastery's rate (lockRate: 1 / beam.lockTime) and keeps filling when a new
 *  shell renews the emitter. The burn is a core burn (cause 'dot', no armour) re-stated each tick with the current
 *  strength. */
export const emitter = defineMechanic({
  id: 'cannon+beam.emitter',
  hooks: {
    hit(ctx, hit) {
      if (!isShell(hit.shot)) return;
      plant(ctx, hit.enemy, hit.shot.damage * pct(ctx.stat('cannon+beam.emitter')));
    },
    tick(ctx) {
      const st = EMITTERS.get(ctx.tower);
      const list = st.list;
      let k = 0;
      const rate = lockRate(ctx);
      for (const m of list) {
        const e = live(m.at);
        if (!e || ctx.time >= m.until) continue;
        list[k++] = m;
        m.lock = Math.min(1, m.lock + rate * ctx.dt);
        ctx.burn(e, emitterDps(ctx, m), m.until - ctx.time, BURN_NAMES[m.core - 1]);
      }
      list.length = k;
      // the Lock drawn on each enemy (its fullest emitter's), kept as long as its last emitter: one tag per enemy
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        let first = true;
        for (let j = 0; j < i && first; j++) if (list[j].at.id === m.at.id) first = false;
        if (!first) continue;
        let best = 0, end = 0;
        for (const o of list) if (o.at.id === m.at.id) { best = Math.max(best, o.lock); end = Math.max(end, o.until); }
        ctx.setTag(m.at.e, EMITTER_LOCK, best, end - ctx.time);
      }
    },
    off(ctx) { EMITTERS.drop(ctx.tower); },
  },
});

/** cannon+beam.cores (Stacked Cores): "An enemy can carry {cannon+beam.emitters} emitters at once; each burns and
 *  fills its own Lock over {beam.lockTime}." The emitters are cannon+beam.emitter's; plant() lets an enemy carry
 *  this many while this mechanic is on, each with its own burn (named per core) and its own Lock. No hook of its own. */
export const cores = defineMechanic({ id: 'cannon+beam.cores', hooks: {} });

/** cannon+beam.seeding (Seeded Blast): "Enemies caught in the blast also get an emitter at {cannon+beam.seed}
 *  strength." Every enemy the shell's blast catches besides its target gets (or renews) an emitter of that share. */
export const seeding = defineMechanic({
  id: 'cannon+beam.seeding',
  hooks: blastHooks((ctx, b) => {
    if (b.tunnel) return;
    const base = b.shell * pct(ctx.stat('cannon+beam.emitter')) * pct(ctx.stat('cannon+beam.seed'));
    if (!(base > 0)) return;
    for (const e of caught(ctx, b, BUF)) plant(ctx, e, base);
  }),
});

/** cannon+beam.lance (Lance Emitters): "Each emitter also burns the nearest other enemy within
 *  {cannon+beam.lanceReach} at the same rate, full-Lock bonus ({beam.lockPower} strength) included." Re-judged
 *  every LANCE_TICK s: the nearest other enemy gets a burn of the emitter's current rate for that long (one burn per
 *  emitter core, so two cores lancing the same enemy both burn). */
export const lance = defineMechanic({
  id: 'cannon+beam.lance',
  hooks: {
    tick(ctx) {
      const st = EMITTERS.get(ctx.tower);
      if (ctx.time < st.lanceAt) return;
      st.lanceAt = ctx.time + LANCE_TICK;
      const reach = units(ctx.stat('cannon+beam.lanceReach'));
      if (!(reach > 0)) return;
      for (const m of st.list) {
        const e = live(m.at);
        if (!e || ctx.time >= m.until) continue;
        const o = ctx.nearest(e.x, e.y, reach, e);
        if (!o) continue;
        ctx.burn(o, emitterDps(ctx, m), LANCE_TICK + ctx.dt, LANCE_NAMES[m.core - 1]);
        ctx.show(e.x, e.y, 0, o.x, o.y, o);
      }
    },
  },
});

/** One Meltdown explosion at e: {cannon+beam.meltdown} % of `left` (burn left) on e and every enemy within the blast
 *  radius ({cannon.blastRadius}). Named 'cannon+beam.meltdown'; `dying` is spared (it is dead anyway). */
function meltdownBurst(ctx: Ctx<any>, e: Foe, left: number, dying: Foe | null): void {
  const amount = left * pct(ctx.stat('cannon+beam.meltdown'));
  if (amount > 0) ctx.explode(e.x, e.y, units(ctx.stat('cannon.blastRadius')), amount, { name: 'cannon+beam.meltdown', cause: 'explosion', exclude: dying });
}

/** cannon+beam.meltdown (Meltdown): "When an enemy with emitters dies, or a new shell replaces one of its emitters,
 *  the emitter explodes: {cannon+beam.meltdown} of the burn it had left hits its enemy and every enemy within the
 *  blast radius ({cannon.blastRadius})." The burn left is the emitter's current rate times its time left (summed
 *  over the enemy's emitters on a death). The replacement burst is in plant(); the death burst here, whoever kills
 *  the enemy (the emitters' Lock tag is this tower's, so the core calls this death hook). One explosion per death
 *  or per renewed emitter: it never multiplies with the crowd. */
export const meltdown = defineMechanic({
  id: 'cannon+beam.meltdown',
  makes: 'explosion',
  hooks: {
    death(ctx, e) {
      const st = EMITTERS.get(ctx.tower);
      let left = 0;
      for (const m of st.list) if (m.at.e === e && m.at.id === e.id) left += emitterDps(ctx, m) * Math.max(0, m.until - ctx.time);
      meltdownBurst(ctx, e, left, e);
    },
  },
});

/* ====================================================================================================== */
/* cannon+arc: Conductive Shrapnel                                                                          */
/* ====================================================================================================== */

/** The shell's damage of each attack whose blast threw arcs, by its root (the attack and everything it set off share
 *  it): Relay Explosion and Storm Front read "of the shell's damage" / the arc's damage from an arc's hit. */
const SHELL_BY_ROOT = perTower<Map<number, number>>(() => new Map());
function noteShell(ctx: Ctx<any>, shell: number): void {
  const m = SHELL_BY_ROOT.get(ctx.tower);
  if (m.size >= 64) m.delete(m.keys().next().value as number);   // a root lives a few seconds; keep the last 64
  m.set(ctx.root ?? 0, shell);
}
const shellOf = (ctx: Ctx<any>): number => SHELL_BY_ROOT.get(ctx.tower).get(ctx.root ?? 0) ?? 0;
const ARC_NAMES = ['cannon+arc.shrapnel', 'cannon+arc.stormFront'];

/** cannon+arc.shrapnel (gateway): "Every blast throws arcs at {arc.jumps} enemies outside it, up to
 *  {arc.jumpRange} away; each takes {arc.jumpShare} of the shell's damage. The shell's target and the
 *  {cannon+arc.chargeTargets} nearest enemies in the blast gain {arc.chargePerHit} charge; the other enemies in it
 *  gain none." From the blast's centre to the nearest enemies the blast does not reach, within the jump range of the
 *  centre, one arc each (cause 'chain'). With Capacitor Shell only the capacitor shells throw arcs.
 *  The charge (ruling 5): the target gains it from its shell hit (the Arc's arc.charge); this mechanic gives one
 *  hit's worth (addCharge, the Arc's public API) to the nearest few the blast catches. The Cannon's own explosions
 *  on this tower carry cause 'effect' (ownCause in ./shared.ts), so arc.charge, which charges every explosion hit,
 *  no longer charges every enemy in a blast. A charge filled here discharges through arc.charge's full hook. */
export const shrapnel = defineMechanic({
  id: 'cannon+arc.shrapnel',
  makes: 'chain',
  hooks: blastHooks((ctx, b) => {
    noteShell(ctx, b.shell);
    // the charge: the target has its own (its shell hit, through arc.charge); the nearest few in the blast get one
    // hit's worth here (the blast's explosions carry cause 'effect' on this tower, so arc.charge skips them: ownCause)
    if (!b.tunnel) {
      const most = Math.floor(ctx.stat('cannon+arc.chargeTargets'));
      const per = chargePerHit(ctx);
      if (most > 0 && per > 0) {
        const inBlast = caught(ctx, b, BUF);
        for (let k = 0; k < Math.min(most, inBlast.length); k++) addCharge(ctx, inBlast[k], per);
      }
    }
    if (ctx.has('cannon+arc.capacitor') && !ctx.flagged(b.shot, CAPACITOR)) return;
    const n = Math.floor(ctx.stat('arc.jumps'));
    const amount = b.shell * pct(ctx.stat('arc.jumpShare'));
    if (n <= 0 || !(amount > 0)) return;
    const list = outsideList(ctx, b.x, b.y, b.r, units(ctx.stat('arc.jumpRange')), BUF);
    for (let k = 0; k < Math.min(n, list.length); k++) ctx.zap(b.x, b.y, list[k], amount, { name: 'cannon+arc.shrapnel' });
  }),
});

/** cannon+arc.stormFront (Storm Front): "Each arc jumps on {cannon+arc.stormJumps} more times to new enemies within
 *  {arc.jumpRange}; each jump deals {cannon+arc.stormLoss} of the arc's damage less than the one before." Linear:
 *  the k-th jump deals (1 - k x loss) of the arc. From every enemy an arc strikes (even one the arc killed: the
 *  chain starts where it stood), as the Arc's kind of chain (its jump hooks, Conduction, see it). Loop guard: only
 *  hits named 'cannon+arc.shrapnel' start one, and the chain's own hits carry its name; no `makes` (a chain
 *  listener that made 'chain' would never see an arc). */
export const stormFront = defineMechanic({
  id: 'cannon+arc.stormFront',
  listens: ['chain'],
  hooks: {
    hit(ctx, hit) {
      if (hit.name !== 'cannon+arc.shrapnel') return;
      const jumps = Math.floor(ctx.stat('cannon+arc.stormJumps'));
      const amount = shellOf(ctx) * pct(ctx.stat('arc.jumpShare'));
      const loss = pct(ctx.stat('cannon+arc.stormLoss'));
      if (jumps <= 0 || !(amount > 0)) return;
      ctx.chain(hit.enemy, {
        name: 'cannon+arc.stormFront', cause: 'chain', amount, jumps, range: units(ctx.stat('arc.jumpRange')),
        share: 1 - loss, growth: -loss,
      });
    },
  },
});

/** cannon+arc.relay (Relay Explosion): "An enemy struck by an arc explodes for {cannon+arc.relay} of the shell's
 *  damage within {cannon+arc.relayRadius}." Arcs and Storm Front jumps; the shell is the one of the arc's root. The struck enemy is the bomb: the explosion hits the others. */
export const relay = defineMechanic({
  id: 'cannon+arc.relay',
  makes: 'explosion',
  listens: ['chain'],
  hooks: {
    hit(ctx, hit) {
      if (!ARC_NAMES.includes(hit.name)) return;
      const amount = shellOf(ctx) * pct(ctx.stat('cannon+arc.relay'));
      // cause 'effect' (ownCause): an arc's explosion charges nobody; the charge is the blast's (shrapnel)
      if (amount > 0) ctx.explode(hit.x, hit.y, units(ctx.stat('cannon+arc.relayRadius')), amount, { exclude: hit.enemy, name: 'cannon+arc.relay', cause: ownCause(ctx) });
    },
  },
});

/** cannon+arc.grounding (Grounding): "Arcs stun the enemies they strike for {arc.shockTime}, as discharges do."
 *  Arcs and Storm Front jumps (the discharges' stun is the Arc's arc.shock, granted by the same node). */
export const grounding = defineMechanic({
  id: 'cannon+arc.grounding',
  listens: ['chain'],
  hooks: {
    hit(ctx, hit) { if (ARC_NAMES.includes(hit.name)) ctx.stun(hit.enemy, ctx.stat('arc.shockTime')); },
  },
});

/** cannon+arc.capacitor (Capacitor Shell): "Every {cannon+arc.capEvery}th shell throws its arcs; the other shells
 *  throw none." Counts every shell the tower fires (repeats included) and flags each Nth; shrapnel throws arcs only
 *  for flagged shells. */
export const capacitor = defineMechanic<{ n: number }>({
  id: 'cannon+arc.capacitor',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      if (!isShell(shot)) return;
      const every = Math.max(1, Math.floor(ctx.stat('cannon+arc.capEvery')));
      ctx.state.n++;
      if (ctx.state.n >= every) { ctx.state.n = 0; ctx.flag(shot, CAPACITOR); shot.look = 'cannon+arc.capacitor'; }
      ctx.meter('charge', ctx.state.n / every);
    },
  },
});

/* ====================================================================================================== */
/* cannon+gunner: Autoloader                                                                                */
/* ====================================================================================================== */

/** cannon+gunner.rattle (Rattle): "Every {gunner.nth}th blast on the same enemy stuns it for
 *  {cannon+gunner.rattle}." Each blast counts once on every enemy it catches, the shell's target included; the
 *  count is kept per enemy (forgotten RATTLE_KEEP s after its last blast). */
export const rattle = defineMechanic({
  id: 'cannon+gunner.rattle',
  hooks: blastHooks((ctx, b) => {
    const nth = Math.max(1, Math.floor(ctx.stat('gunner.nth')));
    const one = (e: Foe) => {
      if (ctx.addTag(e, RATTLE_COUNT, 1) >= nth) { ctx.setTag(e, RATTLE_COUNT, 0); ctx.stun(e, ctx.stat('cannon+gunner.rattle')); }
    };
    if (b.enemy) one(b.enemy);
    for (const e of caught(ctx, b, BUF)) one(e);
  }),
});

/** cannon+gunner.barrage (Rolling Barrage): "The cannon fires its shells in salvos of {cannon+gunner.salvo} that roll
 *  back along the path: the first lands on the target, each next one on the next enemy behind it within twice the
 *  blast radius ({cannon.blastRadius}), or on the target again if there is none." Reading: the fire rate still
 *  counts shells; they leave in salvos. The first shot of each cycle of `salvo` fires and brings the rest as repeats
 *  SALVO_GAP s apart; the other shots of the cycle are cancelled (the salvo is waiting for them). The repeats go to
 *  the enemies behind the target (smaller lane distance), nearest along the path first, each a different one.
 *  Runs before every other fire hook, so counters (Breaching Round, Hammer Cycle, Capacitor Shell) count only
 *  shells that leave. The repeats never make salvos (makes 'repeat'). */
export const barrage = defineMechanic<{ n: number }>({
  id: 'cannon+gunner.barrage',
  order: -20,
  makes: 'repeat',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      const salvo = Math.floor(ctx.stat('cannon+gunner.salvo'));
      if (salvo <= 1 || shot.cause !== 'attack') return;
      const k = ctx.state.n++ % salvo;
      if (k !== 0) { shot.cancel = true; return; }
      const tg = shot.target;
      let behind: Foe[] = [];
      if (tg) {
        const reach = 2 * blastRadius(ctx, shot);
        behind = copyInto(BUF, ctx.near(tg.x, tg.y, reach, tg));
        let m = 0;
        for (const e of behind) if (e.d < tg.d) behind[m++] = e;
        behind.length = m;
        behind.sort((a, b) => b.d - a.d);
      }
      for (let j = 1; j < salvo; j++) {
        ctx.repeat({ target: behind[j - 1] ?? tg, delay: j * SALVO_GAP, look: 'cannon+gunner.barrage' });
      }
    },
  },
});

/** cannon+gunner.hammer (Hammer Cycle): "Every {gunner.nth}th shell in a row is a hammer shell:
 *  {cannon+gunner.hammerMult} damage, scaled by the repeat damage ({gunner.countPower}), and {cannon+gunner.hammerRadius} the blast
 *  radius." Every shell that leaves counts (repeats too); a pause (no target) breaks the row. The hammer's damage
 *  is the shell's x hammerMult x countPower / 100; the HAMMER flag scales its blast radius by
 *  {cannon+gunner.hammerRadius} (blastRadius in ./shared.ts). */
export const hammer = defineMechanic<{ n: number }>({
  id: 'cannon+gunner.hammer',
  state: () => ({ n: 0 }),
  hooks: {
    tick(ctx) { if (!ctx.target) ctx.state.n = 0; },
    fire(ctx, shot) {
      if (!isShell(shot)) return;
      const nth = Math.max(1, Math.floor(ctx.stat('gunner.nth')));
      ctx.state.n++;
      if (ctx.state.n >= nth) {
        ctx.state.n = 0;
        shot.damage *= ctx.stat('cannon+gunner.hammerMult') * pct(ctx.stat('gunner.countPower'));
        ctx.flag(shot, HAMMER);
        shot.look = 'cannon+gunner.hammer';
        shot.size = Math.max(shot.size, 1.4);
      }
      ctx.pips(ctx.state.n, nth);
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/* ====================================================================================================== */
/* cannon+missile: Guided Shells                                                                            */
/* ====================================================================================================== */

/** cannon+missile.guided (gateway): "Shells steer after their target in flight and always land on it, even when it
 *  turns or speeds up. A shell whose target dies first turns to another enemy within {missile.seekReach}, up to
 *  {missile.redirects} times." The core's lobbed delivery does all of it for a homing shell: it follows its target,
 *  turns to the nearest enemy around where a dead target stood, and (with Relentless Pursuit's carries) is thrown on
 *  after a kill, landing and blasting at each enemy. */
export const guided = defineMechanic({
  id: 'cannon+missile.guided',
  hooks: {
    fire(ctx, shot) {
      if (!isShell(shot)) return;
      shot.homing = true;
      shot.retargets = Math.max(shot.retargets, Math.floor(ctx.stat('missile.redirects')));
      shot.reach = Math.max(shot.reach, units(ctx.stat('missile.seekReach')));
      if (!shot.look) shot.look = 'cannon+missile.guided';
    },
  },
});

/** cannon+missile.fragments (Seeking Fragments): "Every blast throws {cannon+missile.fragments} fragments that home
 *  on enemies outside it, within {missile.seekReach}, each for {cannon+missile.fragmentDamage} of the shell's
 *  damage." One fragment to each enemy outside the blast, nearest first; round again when there are more fragments
 *  than enemies. */
export const fragments = defineMechanic({
  id: 'cannon+missile.fragments',
  makes: 'projectile',
  hooks: blastHooks((ctx, b) => {
    const n = Math.floor(ctx.stat('cannon+missile.fragments'));
    const damage = b.shell * pct(ctx.stat('cannon+missile.fragmentDamage'));
    if (n <= 0 || !(damage > 0)) return;
    const list = outsideList(ctx, b.x, b.y, b.r, units(ctx.stat('missile.seekReach')), BUF);
    if (!list.length) return;
    for (let k = 0; k < n; k++) {
      ctx.launch({ kind: 'fragment', look: 'cannon+missile.fragments', x: b.x, y: b.y, target: list[k % list.length], homing: true, speed: FRAGMENT_SPEED, damage });
    }
  }),
});

/** cannon+missile.hunterBomblets (Hunter Bomblets): "Bomblets home on separate enemies instead of scattering, with
 *  +{cannon+missile.hunterBomblets} points of damage." It throws the shell's bomblets (cannon.bomblets then leaves
 *  them to it), each homing on a separate enemy around the impact within the scatter; cannon.bomblets explodes
 *  them where they hit. */
export const hunterBomblets = defineMechanic({
  id: 'cannon+missile.hunterBomblets',
  makes: 'projectile',
  hooks: blastHooks((ctx, b) => throwBomblets(ctx, b, 'hunt')),
});

/** cannon+missile.stalker (Stalker Shell): "Every shell that lands on its target bounces on to the nearest enemy it
 *  has not hit within {missile.seekReach} and lands again, blast and all, with {missile.carryDamage} of its damage,
 *  up to {missile.carryOn} times." The core's fly-on for lobbed shells with carryOnHit (not only after a kill): each
 *  landing is a landing of the shell, so the blast and everything blast-driven happen at every enemy it reaches.
 *  Runs late in fire so nothing else's carry overrides it. */
export const stalker = defineMechanic({
  id: 'cannon+missile.stalker',
  orders: { fire: 20 },
  hooks: {
    fire(ctx, shot) {
      if (!isShell(shot)) return;
      shot.carry = Math.max(shot.carry, Math.floor(ctx.stat('missile.carryOn')));
      shot.carryShare = pct(ctx.stat('missile.carryDamage'));
      shot.carryOnHit = true;
      shot.carryReach = Math.max(shot.carryReach, units(ctx.stat('missile.seekReach')));
    },
  },
});

/** cannon+missile.swarm (Shell Swarm): "Each shell splits in flight into {cannon+missile.split} guided shells that
 *  seek different enemies, each with {cannon+missile.swarmDamage} of the damage." The shell keeps its target (its
 *  damage x that share); the others are repeats of the attack (guided like it, same
 *  damage) at the next enemies in range by the tower's targeting order (round again if there are fewer; at the
 *  target itself if it is alone). */
export const swarm = defineMechanic({
  id: 'cannon+missile.swarm',
  makes: 'repeat',
  hooks: {
    fire(ctx, shot) {
      const n = Math.floor(ctx.stat('cannon+missile.split'));
      const tg = shot.target;
      if (n <= 1 || !tg || shot.cause !== 'attack') return;
      const others = copyInto(BUF, ctx.inRange());
      let k = 0;
      for (const e of others) if (e !== tg) others[k++] = e;
      others.length = k;
      const mode = ctx.tower.targeting;
      const t = ctx.tower;
      others.sort((a, b) => mode === 'last' ? a.d - b.d : mode === 'strong' ? (b.hp + b.shield) - (a.hp + a.shield)
        : mode === 'near' ? dist(a.x, a.y, t.x, t.y) - dist(b.x, b.y, t.x, t.y) : b.d - a.d);
      const share = pct(ctx.stat('cannon+missile.swarmDamage'));
      shot.damage *= share;
      for (let j = 1; j < n; j++) ctx.repeat({ target: others.length ? others[(j - 1) % others.length] : tg, look: 'cannon+missile.swarm', damage: share });
    },
  },
});

/* ====================================================================================================== */
/* cannon+railgun: Penetrator Shells                                                                        */
/* ====================================================================================================== */

/** cannon+railgun.pierce (gateway): "Shells pierce up to {railgun.passes} enemies: the first takes full damage, each
 *  after it {railgun.passLoss} less. The shell explodes at the last enemy it reaches." The shell flies flat (the
 *  core's line delivery, as the contract's Penetrator example: through the target to the end of range, hitting
 *  1 + passes enemies in order) and its blast is where it stops. */
export const pierce = defineMechanic({
  id: 'cannon+railgun.pierce',
  hooks: {
    fire(ctx, shot) {
      if (!isShell(shot)) return;
      shot.delivery = 'line';
      shot.pierce = Math.max(shot.pierce, Math.floor(ctx.stat('railgun.passes')));
      shot.pierceLoss = pct(ctx.stat('railgun.passLoss'));
      if (!shot.look) shot.look = 'cannon+railgun.pierce';
    },
  },
});

/** cannon+railgun.channel (Blast Channel): "Every enemy the shell pierces explodes for {cannon+railgun.channel} of
 *  the shell's damage within {cannon+railgun.channelRadius}." Every enemy the shell went through (not the last, where it explodes anyway); the
 *  enemy is the bomb, the explosion hits the others. */
export const channel = defineMechanic({
  id: 'cannon+railgun.channel',
  makes: 'explosion',
  hooks: {
    land(ctx, l) {
      if (!isShell(l.shot)) return;
      const amount = l.shot.damage * pct(ctx.stat('cannon+railgun.channel'));
      if (!(amount > 0)) return;
      for (let k = 0; k < l.hits.length - 1; k++) {
        const e = l.hits[k];
        ctx.explode(e.x, e.y, units(ctx.stat('cannon+railgun.channelRadius')), amount, { exclude: e, name: 'cannon+railgun.channel' });
      }
    },
  },
});

/** cannon+railgun.kinetic (Kinetic Core): "The final blast gains {cannon+railgun.kinetic} damage for every enemy the
 *  shell pierced." It notes how many enemies each shell pierced (by its root) when it lands, and its explode hook
 *  strengthens that shell's blast and aftershock as they go off. */
export const kinetic = defineMechanic<{ pierced: Map<number, number> }>({
  id: 'cannon+railgun.kinetic',
  state: () => ({ pierced: new Map() }),
  hooks: {
    land(ctx, l) {
      if (!isShell(l.shot)) return;
      const m = ctx.state.pierced;
      if (m.size >= 64) m.delete(m.keys().next().value as number);
      m.set(ctx.root ?? 0, l.pierced);
    },
    explode(ctx, x) {
      if (x.name !== 'cannon.blast' && x.name !== 'cannon.aftershock') return;
      const n = ctx.state.pierced.get(ctx.root ?? 0) ?? 0;
      x.amount *= 1 + pct(ctx.stat('cannon+railgun.kinetic')) * n;
    },
  },
});

interface Pending { at: Ref; due: number; amount: number; r: number; x: number; y: number }

/** cannon+railgun.tunnel (Tunnel Shell): "Shells fly the whole range and pierce everything; each enemy they pierced
 *  explodes {cannon+railgun.tunnelDelay} later with the full blast." The flight and the pierce are the keystone's
 *  mods on the line (passes +10, no loss). Every enemy the shell went through explodes that much later where it then is (or where it
 *  died), with the shell's full blast in the blast radius, sparing itself; the shell makes no other blast (the
 *  explosions of the line are its blast). Shockwave and Knockback treat these as the blast. */
export const tunnel = defineMechanic<{ list: Pending[] }>({
  id: 'cannon+railgun.tunnel',
  makes: 'explosion',
  state: () => ({ list: [] }),
  hooks: {
    hit(ctx, hit) {
      const shot = hit.shot;
      if (!isShell(shot)) return;
      const amount = blastAmount(ctx, shot.damage);
      if (!(amount > 0)) return;
      ctx.state.list.push({ at: ref(hit.enemy), due: ctx.time + ctx.stat('cannon+railgun.tunnelDelay'), amount, r: blastRadius(ctx, shot), x: hit.x, y: hit.y });
    },
    tick(ctx) {
      const list = ctx.state.list;
      let k = 0;
      for (const p of list) {
        const e = live(p.at);
        if (e) { p.x = e.x; p.y = e.y; }
        if (ctx.time < p.due) { list[k++] = p; continue; }
        ctx.explode(p.x, p.y, p.r, p.amount, { exclude: e, name: 'cannon+railgun.tunnel' });
      }
      list.length = k;
    },
  },
});

/** cannon+railgun.breach (Breaching Charge): "Shells bury into the target and explode inside it: the target also
 *  takes {cannon+railgun.innerBlast} of the blast, and the blast is thrown forward behind it." The target takes that
 *  share of the blast's damage (cause 'explosion'); the forward throw of the blast is in its centre (see
 *  ./shared.ts). Pierce is revoked by the node. */
export const breach = defineMechanic({
  id: 'cannon+railgun.breach',
  makes: 'explosion',
  hooks: blastHooks((ctx, b: Blast) => {
    const amount = b.amount * pct(ctx.stat('cannon+railgun.innerBlast'));
    if (b.enemy && amount > 0) ctx.damage(b.enemy, amount, { cause: 'explosion', name: 'cannon+railgun.breach' });
  }),
});

export const PAIRS = [
  emitter, cores, seeding, lance, meltdown,
  shrapnel, stormFront, relay, grounding, capacitor,
  rattle, barrage, hammer,
  guided, fragments, hunterBomblets, stalker, swarm,
  pierce, channel, kinetic, tunnel, breach,
];

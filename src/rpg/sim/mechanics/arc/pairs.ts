// The five pairings with the Arc as primary: arc+cannon (Explosive Bolts), arc+beam (Lock-on Bolts), arc+gunner
// (Rapid Bolts: salvos of bolts that grow with the Gunner mastery's wind-up numbers), arc+missile (Homing Bolts), arc+railgun
// (Piercing Bolts). Each builds on its secondary mastery's shared stats (cannon.payload / cannon.radius,
// beam.lockTime / beam.lockPower, gunner.windUp / gunner.windTime / gunner.windHold, gunner.nth / gunner.countPower, missile.seekReach / missile.carryDamage,
// railgun.passes / railgun.passLoss) and on the other mastery's own mechanics through the tower (the Cannon
// mastery's explosion rules see these explosions). Nothing of another weapon's logic is copied here.
import type { Ctx, Foe, Link } from '../../contract';
import { defineMechanic, shotFlag, units } from '../../registry';
import { lastBolt } from './links';
import { HAMMER } from './primary';
import { hitDamage, live, perTower, ref, type Ref } from './shared';
import { CHAIN_BOLT } from './tags';

/* ================================ arc+cannon: Explosive Bolts ================================ */

/** The Cannon mastery explosion at the end of a chain: {cannon.payload}% of the hit plus {arc+cannon.perJump}% per
 *  jump made, within {cannon.radius}. It is a mastery explosion (its name starts with 'arc+cannon.'), so the Cannon
 *  mastery's own mechanics see it: the target cap (cannon.explosion's explode hook: the {cannon.targets} nearest
 *  enemies, the lead's ruling 5) and whatever else of the Cannon mastery is on the tower. Named
 *  'arc+cannon.cascade' whoever makes it. */
function cascadeBlast(ctx: Ctx<any>, x: number, y: number, amount: number, jumps: number): void {
  const share = (ctx.stat('cannon.payload') + ctx.stat('arc+cannon.perJump') * jumps) / 100;
  if (!(share > 0) || !(amount > 0)) return;
  ctx.explode(x, y, units(ctx.stat('cannon.radius')), amount * share, { cause: 'explosion', name: CASCADE });
}

const CASCADE = 'arc+cannon.cascade';

/** arc+cannon.cascade: "The last enemy of a chain explodes for {cannon.payload} of the hit's damage plus
 *  {arc+cannon.perJump} per jump made, to every enemy within {cannon.radius}." The bolt's chains (a bolt that
 *  killed its target and found nobody to jump to: the target is the last enemy, 0 jumps). */
export const cascade = defineMechanic({
  id: 'arc+cannon.cascade',
  makes: 'explosion',
  hooks: {
    chainEnd(ctx, end) {
      if (end.name === CHAIN_BOLT) cascadeBlast(ctx, end.x ?? end.last.x, end.y ?? end.last.y, end.amount, end.jumps);
    },
  },
});

/** arc+cannon.demolition: "Every enemy on the chain explodes as the bolt leaves it, not only the last one." The
 *  enemy a jump leaves explodes with the jumps made up to it (the last one is Cascade's); forks leave from an enemy
 *  that already exploded. Its halved numbers are the keystone's mods. */
export const demolition = defineMechanic<{ amount: number }>({
  id: 'arc+cannon.demolition',
  makes: 'explosion',
  state: () => ({ amount: 0 }),
  hooks: {
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT) ctx.state.amount = spec.amount; },
    jump(ctx, j) {
      if (j.name !== CHAIN_BOLT || j.fork) return;
      cascadeBlast(ctx, j.x0 ?? j.from.x, j.y0 ?? j.from.y, ctx.state.amount, j.index - 1);
    },
  },
});

/** arc+cannon.finalCharge: "Jumps deal {arc.chainShare} of the hit; the final explosion carries {arc+cannon.perJump}
 *  per jump." The numbers are the keystone's mods (perJump x3, radius +50%, jump damage x0.5), read by the bolt's
 *  chain and the Cascade; this mechanic shows the stored charge gathering at the chain's end (an 'effect' at the
 *  last enemy, r = {cannon.radius}). */
export const finalCharge = defineMechanic({
  id: 'arc+cannon.finalCharge',
  hooks: {
    chainEnd(ctx, end) {
      if (end.name === CHAIN_BOLT) ctx.show(end.x ?? end.last.x, end.y ?? end.last.y, units(ctx.stat('cannon.radius')), end.first.x, end.first.y, end.last);
    },
  },
});

/* ================================ arc+beam: Lock-on Bolts ================================ */

interface Tether { link: Link; a: Ref; b: Ref; base: number; now: number; focal: Ref | null }
const tetherBook = perTower(() => [] as Tether[]);
function tethers(ctx: Ctx<any>): Tether[] {
  const list = tetherBook(ctx.tower);
  for (let k = list.length - 1; k >= 0; k--) {
    const r = list[k];
    if (!(r.link.until > ctx.time) || !live(r.a) || !live(r.b)) list.splice(k, 1);
  }
  return list;
}
/** Lock of a standing link: it fills over {beam.lockTime} of holding (0..1). */
function lockOf(ctx: Ctx<any>, link: Link): number {
  const t = ctx.stat('beam.lockTime');
  return t > 0 ? Math.min(1, link.age / t) : 1;
}
/** Damage per second of a link with this Lock: +{arc+beam.lockDamage}% at full Lock, scaled by {beam.lockPower}.
 *  Reading: the bonus grows with the Lock ("grows stronger the longer it holds") and reaches the full bonus at
 *  full Lock. */
function lockedDps(ctx: Ctx<any>, base: number, lock: number): number {
  return base * (1 + ctx.stat('arc+beam.lockDamage') / 100 * ctx.stat('beam.lockPower') / 100 * lock);
}

/** arc+beam.tether: "Enemies joined by a jump stay tethered for {arc+beam.tetherTime}. A tether deals
 *  {arc+beam.tetherDamage} of the tower's damage per second to both ends; it fills Lock over {beam.lockTime} and at
 *  full Lock deals +{arc+beam.lockDamage} more, scaled by Lock strength ({beam.lockPower})." Every jump of the
 *  tower; a pair already tethered is refreshed. The Lock is the tether's own (its holding time against the Beam
 *  mastery's beam.lockTime, which the gateway halves). */
export const tether = defineMechanic({
  id: 'arc+beam.tether',
  makes: 'link',
  hooks: {
    jump(ctx, j) {
      const secs = ctx.stat('arc+beam.tetherTime');
      if (!(secs > 0) || !j.from.alive || !j.to.alive) return;
      const list = tethers(ctx);
      for (const r of list) {
        if ((r.a.id === j.from.id && r.b.id === j.to.id) || (r.a.id === j.to.id && r.b.id === j.from.id)) { r.link.until = Math.max(r.link.until, ctx.time + secs); return; }
      }
      const base = ctx.s.damage * ctx.stat('arc+beam.tetherDamage') / 100;
      const focal = ctx.has('arc+beam.focal');
      const link = ctx.link({ kind: 'tether', look: 'arc+beam.tether', a: j.from, b: j.to, seconds: secs, dps: focal ? 0 : base });
      if (!ctx.links().includes(link)) return;
      const first = lastBolt(ctx.tower).first;
      list.push({ link, a: ref(j.from), b: ref(j.to), base, now: base, focal: first ? { e: first.e, id: first.id } : null });
    },
    linkTick(ctx, link) {
      const r = tetherBook(ctx.tower).find((x) => x.link === link);
      if (!r) return;
      const lock = lockOf(ctx, link);
      r.now = lockedDps(ctx, r.base, lock);
      link.power = lock;
      link.dps = ctx.has('arc+beam.focal') ? 0 : r.now;
    },
  },
});

/** arc+beam.web: "Tethers no longer fade while both ends are in the tower's range." (Its tether damage is the
 *  synergy's mod on {arc+beam.tetherDamage}.) The tether's clock stops while both ends are in range. */
export const web = defineMechanic<{ t: number }>({
  id: 'arc+beam.web',
  state: () => ({ t: 0 }),
  hooks: {
    tick(ctx) {
      if ((ctx.state.t += ctx.dt) < 0.1) return;
      const dt = ctx.state.t;
      ctx.state.t = 0;
      const list = tethers(ctx);
      if (list.length === 0 || !(ctx.stat('arc+beam.tetherDamage') > 0)) return;
      const inside = ctx.inRange();
      for (const r of list) if (inside.includes(r.a.e) && inside.includes(r.b.e)) r.link.until += dt;
    },
  },
});

/** arc+beam.focal: "Every tether pours its damage into the bolt's first target instead of its two ends, full-Lock
 *  bonus ({beam.lockPower} strength) included." The first target of the bolt that made the tether; if it has died,
 *  the tower's current target. Dealt every 0.25 s as link damage ({arc+beam.tetherDamage} with the Lock bonus
 *  {arc+beam.lockDamage}, computed by the tether). */
export const focal = defineMechanic<{ t: number }>({
  id: 'arc+beam.focal',
  makes: 'link',
  state: () => ({ t: 0 }),
  hooks: {
    tick(ctx) {
      if ((ctx.state.t += ctx.dt) < 0.25) return;
      const dt = ctx.state.t;
      ctx.state.t = 0;
      for (const r of tethers(ctx)) {
        const to = live(r.focal) ?? ctx.target;
        if (to && r.now > 0) ctx.damage(to, r.now * dt, { cause: 'link' });
      }
    },
  },
});

/* ================================ arc+gunner: Rapid Bolts ================================ */
// The Gunner on a slow gun adds salvos, not a faster stream (ENEMIES_BUILD.md "The six guns"): the gateway grants
// arc+gunner.salvo (below), which reads the Gunner mastery's wind-up numbers and grows the bolts with them.

/** Seconds between the bolts of one salvo (they read as one crackle, not a stream). */
export const SALVO_GAP = 0.08;

/** arc+gunner.salvo (Rapid Bolts, the gateway): "Every attack is a salvo of {arc+gunner.salvo} bolts at the target,
 *  each with {arc+gunner.salvoDamage} of the damage and its own jumps, then the Arc's normal pause. While the Arc
 *  keeps firing, its bolts grow over {gunner.windTime} by up to +{gunner.windUp}; a pause longer than
 *  {gunner.windHold} resets it." The attack (cause 'attack') leaves at the Arc's own rate, inside its band, and
 *  brings salvo - 1 more bolts as repeats SALVO_GAP s apart at the tower's target (no target by then: the bolt is
 *  not fired). Each bolt hits and jumps (arc.chain sees repeats). The
 *  wind-up is the Gunner's meter (ctx.tower.spin), grown here: a pause is time without a target. It multiplies the
 *  damage of every bolt (live.damage), never the fire rate. Runs before every other fire hook, so counters (Hammer
 *  Bolt, Boosted Bolt) see the salvo's bolts; the repeats never make salvos (makes 'repeat'). */
export const salvo = defineMechanic<{ pause: number }>({
  id: 'arc+gunner.salvo',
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
    modify(ctx, lv) { lv.damage *= 1 + ctx.stat('gunner.windUp') / 100 * ctx.tower.spin; },
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      const share = ctx.stat('arc+gunner.salvoDamage') / 100;
      shot.damage *= share;
      const n = Math.floor(ctx.stat('arc+gunner.salvo'));
      // no target given: each bolt goes at the tower's target of the moment, which the core never lets be a hidden
      // enemy (a Phantom that cloaks between two bolts of a salvo is not aimed at)
      for (let j = 1; j < n; j++) ctx.repeat({ delay: j * SALVO_GAP, look: 'arc+gunner.salvo', damage: share });
    },
    off(ctx) { ctx.meter('spin', 0); },
  },
});

/** arc+gunner.hammer (Hammer Bolt): "Every {gunner.nth}th bolt is a hammer: {arc+gunner.hammerMult} damage, scaled
 *  by the repeat damage ({gunner.countPower}), and {arc+gunner.hammerJumps} more jumps." */
export const hammer = defineMechanic<{ n: number }>({
  id: 'arc+gunner.hammer',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      const nth = ctx.stat('gunner.nth');
      if (!(nth >= 1) || ++ctx.state.n < nth) return;
      ctx.state.n = 0;
      shot.damage *= ctx.stat('arc+gunner.hammerMult') * ctx.stat('gunner.countPower') / 100;
      shot.look = 'arc+gunner.hammer';
      ctx.flag(shot, HAMMER);
    },
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT && ctx.flagged(spec.shot, HAMMER)) spec.jumps += ctx.stat('arc+gunner.hammerJumps'); },
  },
});

/** arc+gunner.scatter (Scatter Volley): "Each shot is a volley: besides the bolt at the target, {arc+gunner.scatter}
 *  more bolts strike other enemies in range, each with {arc+gunner.scatterShare} of the damage and its own
 *  chain." The extra bolts are repeats of the attack (cause 'repeat': they chain; by rule 2 they never scatter
 *  again) at the enemies in range the tower's targeting mode ranks next after its target. With fewer enemies in
 *  range, fewer extra bolts. */
export const scatter = defineMechanic({
  id: 'arc+gunner.scatter',
  makes: 'repeat',
  hooks: {
    fire(ctx, shot) {
      const n = Math.floor(ctx.stat('arc+gunner.scatter'));
      const tgt = shot.target;
      if (!(n >= 1) || !tgt) return;
      const mode = ctx.tower.targeting;
      const score = (e: Foe) => mode === 'first' ? e.d : mode === 'last' ? -e.d : mode === 'strong' ? e.hp + e.shield : -Math.hypot(e.x - ctx.tower.x, e.y - ctx.tower.y);
      const list = ctx.inRange().filter((e) => e.id !== tgt.id).sort((p, q) => score(q) - score(p));
      const share = ctx.stat('arc+gunner.scatterShare') / 100;
      for (let k = 0; k < Math.min(n, list.length); k++) ctx.repeat({ target: list[k], damage: share, look: 'arc+gunner.scatter' });
    },
  },
});

/* ================================ arc+missile: Homing Bolts ================================ */

const SEEKER = shotFlag('arc+missile.seek');
const HUNTER = shotFlag('arc+missile.hunterSwarm');

/** Up to n enemies within `reach` of (x, y), not in `skip`: the nearest first. Never a hidden enemy (a Phantom's
 *  cloak): ctx.near is geometry and keeps them, and nothing aims at a hidden enemy (ENEMIES_BUILD.md, Cloak). */
function pickTargets(ctx: Ctx<any>, x: number, y: number, reach: number, n: number, skip: readonly number[]): Foe[] {
  const list = ctx.near(x, y, reach).filter((e) => !e.hidden && !skip.includes(e.id));
  list.sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y));
  return list.slice(0, Math.max(0, n));
}

/** arc+missile.seek: "Jumps that find no enemy within jump range become homing sparks that reach
 *  {missile.seekReach}, each with {missile.carryDamage} of a jump's damage." The bolt's leftover jumps
 *  (ChainEnd.left) fly from the chain's last enemy at distinct enemies within reach that the chain did not hit;
 *  a jump's damage = the share the next jump would have had. With Pursuit Lock the leftovers turn back instead. */
export const seek = defineMechanic<{ seen: number[]; share: number; growth: number }>({
  id: 'arc+missile.seek',
  makes: 'projectile',
  state: () => ({ seen: [], share: 0, growth: 0 }),
  hooks: {
    chain(ctx, spec) {
      if (spec.name !== CHAIN_BOLT) return;
      const st = ctx.state;
      st.seen.length = 0;
      if (spec.origin) st.seen.push(spec.origin.id);
      st.share = spec.share; st.growth = spec.growth;
    },
    jump(ctx, j) { if (j.name === CHAIN_BOLT) ctx.state.seen.push(j.to.id); },
    chainEnd(ctx, end) {
      if (end.name !== CHAIN_BOLT || end.left < 1 || ctx.has('arc+missile.lock')) return;
      const st = ctx.state;
      const dmg = end.amount * Math.max(0, st.share + st.growth * end.jumps) * ctx.stat('missile.carryDamage') / 100;
      const from = end.last;
      for (const e of pickTargets(ctx, from.x, from.y, units(ctx.stat('missile.seekReach')), end.left, st.seen)) {
        // sparks fly for real (they hit what they cross): they leave from the edge of the enemy they spring from
        const d = Math.max(1e-6, Math.hypot(e.x - from.x, e.y - from.y)), off = Math.min(d / 2, from.r + 0.25);
        const x = from.x + (e.x - from.x) / d * off, y = from.y + (e.y - from.y) / d * off;
        ctx.launch({ kind: 'spark', look: 'arc+missile.seek', x, y, target: e, damage: dmg, homing: true, flags: [SEEKER] });
      }
    },
  },
});

/** arc+missile.hunterSwarm: "Every bolt also launches {arc+missile.swarm} homing sparks at other enemies within
 *  {missile.seekReach}, each with {missile.carryDamage} of the hit; each starts its own chain of
 *  {arc+missile.swarmJumps} jump(s)." Sparks fly from the tower at other enemies within reach of the bolt's target;
 *  where one lands, a chain (the bolt's jump range and share) leaves its enemy. It sees its own sparks land whatever
 *  it makes (the launcher always does); rule 2 keeps spark hits from launching more sparks. */
export const hunterSwarm = defineMechanic({
  id: 'arc+missile.hunterSwarm',
  makes: 'projectile',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced !== 0) return;
      const dmg = hitDamage(hit) * ctx.stat('missile.carryDamage') / 100;
      const e = hit.enemy;
      for (const o of pickTargets(ctx, e.x, e.y, units(ctx.stat('missile.seekReach')), ctx.stat('arc+missile.swarm'), [e.id])) {
        ctx.launch({ kind: 'spark', look: 'arc+missile.hunterSwarm', target: o, damage: dmg, homing: true, flags: [HUNTER] });
      }
    },
    land(ctx, l) {
      if (!ctx.flagged(l.shot, HUNTER) || !l.enemy) return;
      ctx.chain(l.enemy, {
        name: 'arc+missile.hunterSwarm', cause: 'chain', amount: l.shot.damage, jumps: ctx.stat('arc+missile.swarmJumps'),
        range: units(ctx.stat('arc.chainRange')), share: ctx.stat('arc.chainShare') / 100,
        pick: 'near',
      });
    },
  },
});

/** arc+missile.lock (Pursuit Lock): "Jumps with no new enemy to reach turn back and strike the bolt's first target
 *  with {arc+missile.lockShare} of the jump damage." Each leftover jump of a bolt chain: a strike from the last enemy
 *  to the first, with the jump share ({arc.chainShare}) of the hit times {arc+missile.lockShare}. */
export const pursuitLock = defineMechanic({
  id: 'arc+missile.lock',
  makes: 'chain',
  again: 1,                                    // the bolt's own chain runs at depth 1; chains made by effects do not turn back
  hooks: {
    chainEnd(ctx, end) {
      // the first target cloaked meanwhile: a turned-back jump never aims at a hidden enemy
      if (end.name !== CHAIN_BOLT || end.left < 1 || !end.first.alive || end.first.hidden) return;
      const dmg = end.amount * ctx.stat('arc.chainShare') / 100 * ctx.stat('arc+missile.lockShare') / 100;
      for (let k = 0; k < end.left; k++) ctx.zap(end.x ?? end.last.x, end.y ?? end.last.y, end.first, dmg);
    },
  },
});

/* ================================ arc+railgun: Piercing Bolts ================================ */

/** arc+railgun.lance: "Every jump pierces up to {railgun.passes} enemies on its line, each taking the jump's damage
 *  less {railgun.passLoss}." Every chain of the tower (the core's ChainSpec pierce along each jump's segment). */
export const lance = defineMechanic({
  id: 'arc+railgun.lance',
  hooks: {
    chain(ctx, spec) {
      spec.pierce = Math.max(spec.pierce, ctx.stat('railgun.passes'));
      spec.pierceLoss = ctx.stat('railgun.passLoss') / 100;
    },
  },
});

/** arc+railgun.lanceChain (Lance Chain): "Jumps reach twice as far, and lances lose no damage." Both are the
 *  keystone's mods (arc.chainRange x2, railgun.passLoss x0); this mechanic makes sure no lance loses damage
 *  whatever else changed the chain. */
export const lanceChain = defineMechanic({
  id: 'arc+railgun.lanceChain',
  order: 1,
  hooks: {
    chain(_ctx, spec) { spec.pierceLoss = 0; },
  },
});

/** arc+railgun.breachBolt: "The bolt pierces every enemy in a line up to the tower's range; the chain starts from
 *  the last enemy pierced." An instant line with no pierce limit of its own (the core's cap holds) and, reading
 *  the text, no loss along the line; arc.chain starts the chain from the landing. */
export const breachBolt = defineMechanic({
  id: 'arc+railgun.breachBolt',
  order: 1,
  hooks: {
    fire(_ctx, shot) {
      shot.delivery = 'line';
      shot.pierce = Infinity;
      shot.pierceLoss = 0;
    },
  },
});

export const PAIRS = [
  cascade, demolition, finalCharge,
  tether, web, focal,
  salvo, hammer, scatter,
  seek, hunterSwarm, pursuitLock,
  lance, lanceChain, breachBolt,
];

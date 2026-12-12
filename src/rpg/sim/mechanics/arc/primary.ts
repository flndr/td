// The Arc's own tree p:arc: the jumping bolt (arc.chain) and what changes it (forks, rebound, Chain Lightning),
// stuns and Boosted Bolt, Ionize, Heavy Arc, and the Arc Network's standing links (arc.link, Death Spark,
// arc.teslaNetwork). Every number from the sheet.
import { ST_STUNNED, type ChainSpec, type Ctx, type Foe, type Shot } from '../../contract';
import { defineMechanic, defineTag, shotFlag, units } from '../../registry';
import { arcLinks, lastBolt, makeLink, markEnds, takeLinksOf } from './links';
import { hitDamage, ref } from './shared';
import { CHAIN_BOLT } from './tags';

/* ---------- shot flags the pairings set on a bolt and arc.chain reads when the bolt's chain starts ---------- */
/** Hammer Bolt (arc+gunner.hammer): this bolt has 2 more jumps. */
export const HAMMER = shotFlag('arc+gunner.hammer');
/** Boosted Bolt (arc.overload): a boosted bolt. */
export const OVERLOADED = shotFlag('arc.overload');
/** The spec of the bolt's chain: {arc.chainJumps} jumps within {arc.chainRange}, each {arc.chainShare}% of the hit,
 *  growing by {arc.chainGrowth} with Chain Lightning. Pairings change it further in their `chain` hooks. */
export function boltSpec(ctx: Ctx<any>, amount: number): Partial<ChainSpec> & Pick<ChainSpec, 'amount' | 'jumps' | 'range' | 'share'> {
  return {
    name: CHAIN_BOLT, cause: 'chain', amount,
    jumps: ctx.stat('arc.chainJumps'),
    range: units(ctx.stat('arc.chainRange')),
    share: ctx.stat('arc.chainShare') / 100,
    growth: ctx.has('arc.chainLightning') ? ctx.stat('arc.chainGrowth') / 100 : 0,
    pick: 'near',
  };
}

/** Starts the chain of one bolt from `from` with `amount` (the hit's damage). The shot goes with the chain (the
 *  core keeps a stable copy), so `chain` hooks can read its flags (Hammer Bolt). A dead `from` (the
 *  bolt killed it) is fine: the core starts the chain where it stood. */
export function boltChain(ctx: Ctx<any>, from: Foe, amount: number, shot: Shot | null): void {
  const spec = boltSpec(ctx, amount);
  spec.shot = shot;
  const rec = lastBolt(ctx.tower);
  rec.amount = amount;
  rec.first = ref(from);
  ctx.chain(from, spec);
}

/** arc.chain (Jumping Bolt, the root): "Each bolt strikes its target, then jumps up to {arc.chainJumps} times to
 *  the nearest enemy not yet hit within {arc.chainRange}. Each jump deals {arc.chainShare}% of the hit."
 *  "The hit" = the bolt's damage on its target before armour, crit included. One chain per bolt: from the first
 *  enemy it hits, or from the last one (Breach Bolt, in `land`). A bolt that kills its target
 *  still jumps (from where it stood). Jumps never start jumps (makes 'chain'). */
export const chain = defineMechanic({
  id: 'arc.chain',
  makes: 'chain',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced !== 0 || ctx.has('arc+railgun.breachBolt')) return;
      boltChain(ctx, hit.enemy, hitDamage(hit), hit.shot);
    },
    land(ctx, l) {
      if (!ctx.has('arc+railgun.breachBolt') || !l.enemy) return;
      boltChain(ctx, l.enemy, l.shot.damage, l.shot);
    },
  },
});

/** arc.fork: "At each jump the bolt has a {arc.forkChance}% chance to fork: a second jump leaves the same enemy for
 *  another one. Forks do not fork again." (The core's fork.) */
export const fork = defineMechanic({
  id: 'arc.fork',
  hooks: {
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT) spec.fork = Math.max(spec.fork, ctx.stat('arc.forkChance') / 100); },
  },
});

/** arc.rebound: "When no new enemy is within jump range, the jump returns to an enemy already hit, with
 *  {arc.reboundShare}% of its damage; an enemy standing alone takes the jumps itself." With other enemies already
 *  hit in reach the core makes the return jump and applies the share (ChainSpec.rebound). The core never jumps
 *  back to the enemy a jump leaves, so on an enemy alone in reach (a boss, a straggler) the bolt's leftover jumps
 *  (ChainEnd.left) strike the enemy the chain ended on, here: each with the share of the jump it would have been
 *  (growth included), times {arc.reboundShare}. With Homing Bolts (arc+missile.seek) every enemy further away
 *  than jump range takes one leftover as a spark and the rest come back; Pursuit Lock revokes Rebound. Its strikes are jumps
 *  ('chain', ctx.zap), they start nothing (makes 'chain'). */
export const rebound = defineMechanic({
  id: 'arc.rebound',
  makes: 'chain',
  again: 1,                                    // the bolt's own chain runs at depth 1
  hooks: {
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT) spec.rebound = ctx.stat('arc.reboundShare') / 100; },
    chainEnd(ctx, end) {
      if (end.name !== CHAIN_BOLT || end.left < 1 || !end.last.alive) return;
      const x = end.x ?? end.last.x, y = end.y ?? end.last.y;
      let left = end.left;
      if (ctx.has('arc+missile.seek')) {
        // every enemy further away than a jump gets a spark; only the jumps left over after them come back
        const jr = units(ctx.stat('arc.chainRange'));
        let far = 0;
        for (const o of ctx.near(x, y, units(ctx.stat('missile.seekReach')), end.last)) if (!o.hidden && Math.hypot(o.x - x, o.y - y) > jr) far++;
        left -= Math.min(left, far);
      }
      const share = ctx.stat('arc.chainShare') / 100, growth = ctx.has('arc.chainLightning') ? ctx.stat('arc.chainGrowth') / 100 : 0;
      const back = ctx.stat('arc.reboundShare') / 100;
      for (let k = 0; k < left; k++) {
        // a jump that comes back did not travel on: it grows a third as fast as one that reaches a new enemy
        // (with full growth the crowd form was also the Arc's best against a boss standing alone)
        const amount = end.amount * Math.max(0, share + growth * (end.jumps + k / 3)) * back;
        if (amount > 0) ctx.zap(x, y - 0.6, end.last, amount, { name: CHAIN_BOLT });
      }
    },
  },
});

/** arc.chainLightning: "Jumps grow along the chain: each jump deals {arc.chainGrowth}% of the hit more than the jump
 *  before it." (ChainSpec.growth; its +3 jumps, +25% range and -25% damage are mods.) */
export const chainLightning = defineMechanic({
  id: 'arc.chainLightning',
  hooks: {
    chain(ctx, spec) { if (spec.name === CHAIN_BOLT) spec.growth = ctx.stat('arc.chainGrowth') / 100; },
  },
});

/** arc.stun (Stunning Shock): "A hit has a {arc.stunChance}% chance to stun its enemy for {arc.stunTime}s." Hits of
 *  the bolt and of its jumps; a proc (a jump rolls at the chain proc coefficient). */
export const stun = defineMechanic({
  id: 'arc.stun',
  listens: ['attack', 'repeat', 'chain'],
  hooks: {
    hit(ctx, hit) {
      if (ctx.flagged(hit.shot, OVERLOADED)) return;          // stunned by Boosted Bolt anyway
      if (ctx.chance(ctx.stat('arc.stunChance') / 100)) ctx.stun(hit.enemy, ctx.stat('arc.stunTime'));
    },
  },
});

/** arc.overload: "Every {arc.overloadEvery}th bolt is overloaded: x{arc.overloadMult} damage on its target and its
 *  jumps, and it always stuns." Counts every bolt the tower fires (attacks and repeats); the jumps take their share
 *  of the overloaded hit; "it always stuns" = its target, for {arc.stunTime}. The tower's charge meter shows the
 *  count. */
export const overload = defineMechanic<{ n: number }>({
  id: 'arc.overload',
  state: () => ({ n: 0 }),
  hooks: {
    fire(ctx, shot) {
      const every = ctx.stat('arc.overloadEvery');
      if (!(every >= 1)) return;
      if (++ctx.state.n >= every) {
        ctx.state.n = 0;
        shot.damage *= ctx.stat('arc.overloadMult');
        ctx.flag(shot, OVERLOADED);
        shot.look = 'arc.overload';
      }
      ctx.meter('charge', ctx.state.n / every);
    },
    hit(ctx, hit) {
      if (hit.pierced === 0 && ctx.flagged(hit.shot, OVERLOADED)) ctx.stun(hit.enemy, ctx.stat('arc.stunTime'));
    },
  },
});

/** Ionize's mark; each set lasts {arc.ionizeTime} (passed with every set). */
export const IONIZED = defineTag({ id: 'arc.ionizeMark', perTower: true, role: 'mark' });

/** arc.ionizeMark (Ionize): "A bolt's first target takes +{arc.ionize}% damage from this tower for {arc.ionizeTime}." A mark of
 *  this tower (the core sums it under the one cap on extra damage taken); renewed by every bolt. */
export const ionizeMark = defineMechanic({
  id: 'arc.ionizeMark',
  hooks: {
    hit(ctx, hit) { if (hit.pierced === 0) ctx.setTag(hit.enemy, IONIZED, ctx.stat('arc.ionize') / 100, ctx.stat('arc.ionizeTime')); },
  },
});

/** arc.highVoltage: "Fewer, heavier bolts. Hits on a stunned enemy deal +{arc.hvStunned}% damage." The bolt's and
 *  its jumps' hits on an enemy that is stunned now (its numbers and the stun chance are the keystone's mods). */
export const highVoltage = defineMechanic({
  id: 'arc.highVoltage',
  listens: ['attack', 'repeat', 'chain'],
  hooks: {
    preHit(ctx, hit) { if (hit.enemy.status & ST_STUNNED) hit.amount *= 1 + ctx.stat('arc.hvStunned') / 100; },
  },
});

/** arc.link (Arc Link): "Enemies joined by a jump stay linked for {arc.linkTime}s. A link deals {arc.linkDamage}%
 *  of the tower's damage per second to the enemy at each end. At most {arc.linkMax} links at once." Every jump of
 *  the tower (forks and rebounds included) links its two ends; a pair already linked is refreshed; at the most
 *  links the oldest gives way to the new one. */
export const link = defineMechanic<{ t: number }>({
  id: 'arc.link',
  makes: 'link',
  state: () => ({ t: 0 }),
  hooks: {
    jump(ctx, j) {
      makeLink(ctx, j.from, j.to, ctx.stat('arc.linkTime'), ctx.s.damage * ctx.stat('arc.linkDamage') / 100);
    },
    tick(ctx) {
      if ((ctx.state.t += ctx.dt) < 0.25) return;
      ctx.state.t = 0;
      markEnds(ctx);
    },
  },
});

/** arc.deathSpark: "When a linked enemy dies, its links pass to the nearest enemy within jump range, and a spark of
 *  {arc.sparkShare}% of the tower's damage strikes it." Jump range = {arc.chainRange}; the new enemy is the
 *  nearest other than the link's far end; each passed link starts a fresh {arc.linkTime} (the core has already
 *  ended the old one when the hook runs); one spark per death. */
export const deathSpark = defineMechanic({
  id: 'arc.deathSpark',
  makes: 'chain',
  hooks: {
    death(ctx, e) {
      const recs = takeLinksOf(ctx.tower, e.id);
      if (recs.length === 0) return;
      const range = units(ctx.stat('arc.chainRange'));
      const others = recs.map((r) => (r.a.id === e.id ? r.b : r.a));
      let to: Foe | null = null, bd = Infinity;
      for (const o of ctx.near(e.x, e.y, range, e)) {
        // never a hidden enemy (ctx.near keeps them): a spark is a jump, and no jump lands on a cloaked Phantom
        if (o.hidden || others.some((r) => r.id === o.id)) continue;
        const d = Math.hypot(o.x - e.x, o.y - e.y);
        if (d < bd) { bd = d; to = o; }
      }
      if (!to) return;
      ctx.zap(e.x, e.y, to, ctx.s.damage * ctx.stat('arc.sparkShare') / 100);
      for (let k = 0; k < recs.length; k++) {
        const o = others[k];
        if (o.e.alive && o.e.id === o.id) makeLink(ctx, o.e, to, ctx.stat('arc.linkTime'), recs[k].base);
      }
    },
  },
});

/** arc.teslaNetwork: "Links no longer fade while both ends are in the tower's range. Each bolt joins its targets to
 *  the network, up to {arc.linkMax} links." The link's clock stops while both ends are in the tower's (live) range
 *  and runs on when one leaves; the joining is arc.link's (the form grants both, with its links and
 *  {arc.linkDamage} as mods). */
export const teslaNetwork = defineMechanic<{ t: number }>({
  id: 'arc.teslaNetwork',
  state: () => ({ t: 0 }),
  hooks: {
    tick(ctx) {
      if ((ctx.state.t += ctx.dt) < 0.1) return;
      const dt = ctx.state.t;
      ctx.state.t = 0;
      const recs = arcLinks(ctx);
      if (recs.length === 0 || !(ctx.stat('arc.linkMax') > 0)) return;
      const inside = ctx.inRange();
      for (const r of recs) if (inside.includes(r.a.e) && inside.includes(r.b.e)) r.link.until += dt;
    },
  },
});

export const PRIMARY = [chain, fork, rebound, chainLightning, stun, overload, ionizeMark, highVoltage, link, deathSpark, teslaNetwork];

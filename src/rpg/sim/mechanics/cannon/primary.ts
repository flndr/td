// The Cannon's own tree (p:cannon): the blast of every shell and the mechanics of the Heavy Shells, Cluster and
// Siege paths. Numbers only from the sheet (ctx.stat); distances are range units converted with units().
import type { Ctx, Foe, Landing, Shot } from '../../contract';
import { CAUSES } from '../../contract';
import { defineMechanic, units } from '../../registry';
import {
  BLAST_NAMES, BOMBLET, BOMBLET_SPEED, BREACH, BREACH_COUNT, CRACK,
  SPLIT, blastRadius, cannonAim, copyInto, dist, isShell, landBlast, nearList, ownCause, pct, shellHit,
  type Blast,
} from './shared';

/** Runs `on` for every blast of the tower's shells: wherever a shell lands (a guided or flying-on shell lands at
 *  every enemy it reaches). */
function blastHooks<S>(on: (ctx: Ctx<S>, b: Blast) => void): { land(ctx: Ctx<S>, l: Landing): void } {
  return { land(ctx, l) { const b = landBlast(ctx, l); if (b) on(ctx, b); } };
}
export { blastHooks };

const BUF: Foe[] = [];
const BUF2: Foe[] = [];
const BOMBLET_FLAGS = [BOMBLET];
const SPLIT_FLAGS = [BOMBLET, SPLIT];

/* ====================================================================================================== */

/** cannon.blast (the root): "Shells fly in an arc to where the target will be and explode on impact: every other
 *  enemy within {cannon.blastRadius} takes {cannon.blast} of the shell's damage. A target that turns or speeds up
 *  can slip out of the blast."
 *  The arc and the lead are the core's shell delivery; this mechanic is the explosion where the shell comes down
 *  (the target it hit is spared: it took the shell). The blast does not crit (it is a share of the shell's damage
 *  before the shell's own crit roll).
 *  It also carries GIANT KILLER, whose stat {cannon.giant} ("Damage to elites and bosses", an attribute with no
 *  mechanic of its own) needs a mechanic that is always on: every hit of the tower on an elite, a champion or a
 *  boss deals + that %, whatever its cause. For that preHit to see explosions too, the blast declares no `makes`;
 *  it is still loop-safe: it answers only the landings of the tower's own shells, never a hit. */
export const blast = defineMechanic({
  id: 'cannon.blast',
  listens: CAUSES,
  hooks: {
    preHit(ctx, hit) {
      const g = ctx.stat('cannon.giant');
      if (g > 0 && hit.enemy.rank !== 'normal') hit.amount *= 1 + pct(g);
      // the impact on the enemy a shell lands on: {cannon.shellHit} of its damage (Heavy Artillery, Cluster Cannon);
      // the first enemy only (a piercing shell's later enemies take the shell as it is)
      if ((hit.cause === 'attack' || hit.cause === 'repeat') && hit.pierced === 0 && isShell(hit.shot)) hit.amount *= shellHit(ctx);
    },
    ...blastHooks((ctx, b) => {
      if (b.tunnel || !(b.amount > 0)) return;
      ctx.explode(b.x, b.y, b.r, b.amount, { exclude: b.enemy, name: 'cannon.blast', cause: ownCause(ctx) });
    }),
  },
});

/** cannon.shockwave: "Enemies caught in a blast are stunned for {cannon.stagger}." Every enemy a blast hits (the
 *  shell's blast, its aftershock, a Tunnel Shell's explosions: "every blast stuns" in Heavy Artillery's words), and
 *  the target the shell hit, which stands in the middle of it. The core's stun rule (champions, bosses, immunity
 *  after a stun) turns repeated stuns into a rhythm. */
export const shockwave = defineMechanic({
  id: 'cannon.shockwave',
  // attack: its land hook answers the shells; explosion (or 'effect' with the Arc mastery, see ownCause): the blasts' hits
  listens: ['attack', 'repeat', 'explosion', 'effect'],
  hooks: {
    land(ctx, l) { const b = landBlast(ctx, l); if (b?.enemy) ctx.stun(b.enemy, ctx.stat('cannon.stagger')); },
    hit(ctx, hit) { if (hit.shot === null && BLAST_NAMES.includes(hit.name)) ctx.stun(hit.enemy, ctx.stat('cannon.stagger')); },
  },
});

/** cannon.knockback: "The blast pushes enemies {cannon.knock} back along their path." Every enemy the shell's blast
 *  hits and the target in its middle (the aftershock does not push: "the blast", the shell's own). The push budget
 *  per enemy is the core's. */
export const knockback = defineMechanic({
  id: 'cannon.knockback',
  listens: ['attack', 'repeat', 'explosion', 'effect'],
  hooks: {
    land(ctx, l) { const b = landBlast(ctx, l); if (b?.enemy) ctx.push(b.enemy, units(ctx.stat('cannon.knock'))); },
    hit(ctx, hit) {
      if (hit.shot === null && (hit.name === 'cannon.blast' || hit.name === 'cannon+railgun.tunnel')) ctx.push(hit.enemy, units(ctx.stat('cannon.knock')));
    },
  },
});

/** cannon.aftershock: "{cannon.aftershockDelay} after impact the ground blasts again, with the same radius, for
 *  {cannon.aftershock} of the blast." A second explosion on the same spot; the ground blasts, so it spares nobody
 *  (the shell's target too, if it still stands there). */
export const aftershock = defineMechanic({
  id: 'cannon.aftershock',
  makes: 'explosion',
  hooks: blastHooks((ctx, b) => {
    const amount = b.amount * pct(ctx.stat('cannon.aftershock'));
    if (amount > 0) ctx.explode(b.x, b.y, b.r, amount, { delay: ctx.stat('cannon.aftershockDelay'), name: 'cannon.aftershock', cause: ownCause(ctx) });
  }),
});

/** cannon.deadZone (Heavy Artillery): "The barrel cannot drop low enough to fire at enemies closer than
 *  {cannon.minRange}." The tower never targets them (its targeting mode chooses among the others). */
export const deadZone = defineMechanic({
  id: 'cannon.deadZone',
  hooks: { aim(ctx) { return cannonAim(ctx); } },
});

/* ---------- bomblets ---------- */

/**
 * Throws the bomblets of one blast. 'scatter' (Bomblets): to random spots up to {cannon.scatter} around the impact.
 * 'group' (Cluster Cannon, "one on each enemy within {cannon.scatter}, the rest on the ground around them"): one at
 * each enemy around the impact within the scatter, nearest first, led by the bomblet's flight; AT MOST ONE PER
 * ENEMY (round 2 of the lead: a lone boss no longer takes every bomblet), the rest to random spots within the
 * scatter. 'hunt' (Hunter Bomblets, "home on separate enemies"): each homes on a separate enemy within the scatter
 * and hits it, one per enemy; the rest scatter.
 * Each bomblet deals {cannon.bombletDamage} % of the shell's damage (+{cannon+missile.hunterBomblets} points with
 * Hunter Bomblets) within {cannon.bombletRadius} where it lands; with Second Breakup, {cannon.resplit} % of them
 * split before landing into two of half damage.
 */
export function throwBomblets(ctx: Ctx<any>, b: Blast, mode: 'scatter' | 'group' | 'hunt'): void {
  if (!ctx.has('cannon.bomblets')) return;            // revoked (Siege Cannon: dense shells throw none)
  const n = Math.floor(ctx.stat('cannon.bomblets'));
  if (n <= 0) return;
  const share = ctx.stat('cannon.bombletDamage') + (ctx.has('cannon+missile.hunterBomblets') ? ctx.stat('cannon+missile.hunterBomblets') : 0);
  const damage = b.shell * pct(share);
  if (!(damage > 0)) return;
  const scatter = units(ctx.stat('cannon.scatter'));
  const split = ctx.has('cannon.resplit') ? pct(ctx.stat('cannon.resplit')) : 0;
  let around = BUF2;
  if (mode === 'scatter') around.length = 0; else around = nearList(ctx, b.x, b.y, scatter, BUF2);
  for (let k = 0; k < n; k++) {
    const splits = split > 0 && ctx.chance(split, true);
    const flags = splits ? SPLIT_FLAGS : BOMBLET_FLAGS;
    const e = k < around.length ? around[k] : null;
    if (e && mode === 'hunt') {
      ctx.launch({ kind: 'bomblet', look: 'cannon+missile.hunterBomblets', x: b.x, y: b.y, target: e, homing: true, speed: BOMBLET_SPEED, damage, flags });
      continue;
    }
    if (e) {
      // lobbed at the enemy: the core leads it along the lane like a shell; if it still stands there it takes the
      // bomblet and the bomblet's explosion spares it
      ctx.launch({ kind: 'bomblet', look: 'cannon.clusterCannon', delivery: 'shell', x: b.x, y: b.y, target: e, damage, flags });
      continue;
    }
    const a = ctx.random() * Math.PI * 2, d = Math.sqrt(ctx.random()) * scatter;
    ctx.launch({ kind: 'bomblet', look: 'cannon.bomblets', delivery: 'shell', x: b.x, y: b.y, tx: b.x + Math.cos(a) * d, ty: b.y + Math.sin(a) * d, damage, flags });
  }
}

/** cannon.bomblets: "On impact the shell throws {cannon.bomblets} bomblets up to {cannon.scatter} around it. Each
 *  explodes for {cannon.bombletDamage} of the shell's damage within {cannon.bombletRadius}." It throws them (unless
 *  Cluster Cannon or Hunter Bomblets throws them their way) and explodes every bomblet that comes down: on empty
 *  ground all its damage goes into the explosion; a homing one that hit its enemy spares it in the explosion.
 *  Loop guard: bomblets are projectiles of this mechanic (makes 'projectile'); `again` lets its land hook see its
 *  own bomblets and Second Breakup's halves (a shell's depth is 0, or 1 for a repeat; bomblets 1-2; halves 2-3), and
 *  a bomblet never throws bomblets (only a shell does). */
export const bomblets = defineMechanic({
  id: 'cannon.bomblets',
  makes: 'projectile',
  again: 3,
  listens: ['attack', 'repeat', 'projectile'],
  hooks: {
    land(ctx, l) {
      if (ctx.flagged(l.shot, BOMBLET)) {
        if (ctx.flagged(l.shot, SPLIT)) return;            // cannon.resplit splits it
        const r = units(ctx.stat('cannon.bombletRadius'));
        if (l.shot.damage > 0) ctx.explode(l.x, l.y, r, l.shot.damage, { cause: ownCause(ctx), exclude: l.enemy, name: 'cannon.bomblets' });
        return;
      }
      const b = landBlast(ctx, l);
      if (b && !ctx.has('cannon.clusterCannon') && !ctx.has('cannon+missile.hunterBomblets')) throwBomblets(ctx, b, 'scatter');
    },
  },
});

/** cannon.resplit (Second Breakup): "{cannon.resplit} of bomblets split again into two bomblets of half damage
 *  before they land." The roll is made when a bomblet is thrown (throwBomblets); a bomblet that splits ends its
 *  flight here and two halves fly on to spots within its blast radius around it. The halves never split again. */
export const resplit = defineMechanic({
  id: 'cannon.resplit',
  makes: 'projectile',
  again: 3,
  listens: ['projectile'],
  hooks: {
    land(ctx, l) {
      if (!ctx.flagged(l.shot, SPLIT)) return;
      const r = units(ctx.stat('cannon.bombletRadius'));
      // "two bomblets of half damage" is the mechanic itself (a split in two), not a tunable number; the halves land
      // between half and one bomblet radius from the split point (spread for drawing, so they do not land as one)
      const half = l.shot.damage / 2;
      for (let k = 0; k < 2; k++) {
        const a = ctx.random() * Math.PI * 2, d = (0.5 + 0.5 * ctx.random()) * r;
        ctx.launch({ kind: 'bomblet', look: 'cannon.resplit', delivery: 'shell', x: l.x, y: l.y, tx: l.x + Math.cos(a) * d, ty: l.y + Math.sin(a) * d, damage: half, flags: BOMBLET_FLAGS, size: 0.45 });
      }
    },
  },
});

/** cannon.airburst: "The shell explodes over the thickest part of the group near its target, up to
 *  {cannon.airburstReach} away from it." Reading: the shell is aimed at the enemy at the heart of the thickest part
 *  (the one with the most enemies within the blast radius) among the enemies within the reach of the tower's
 *  target; that enemy takes the shell and the blast covers the group. Ties keep the target. */
export const airburst = defineMechanic({
  id: 'cannon.airburst',
  order: -10,
  hooks: {
    fire(ctx, shot) {
      const tg = shot.target;
      if (!tg || !isShell(shot)) return;
      const reach = units(ctx.stat('cannon.airburstReach'));
      const r = blastRadius(ctx, shot);
      const list = copyInto(BUF, ctx.near(tg.x, tg.y, reach + r + 0.5));   // + 0.5: room for the enemies' radii
      let best = tg, bestN = -1;
      for (const c of list) {
        if (dist(c.x, c.y, tg.x, tg.y) > reach + c.r) continue;
        let n = 0;
        for (const o of list) if (dist(o.x, o.y, c.x, c.y) <= r + o.r) n++;
        if (n > bestN || (n === bestN && c === tg)) { bestN = n; best = c; }
      }
      if (best !== tg) { shot.target = best; shot.tx = best.x; shot.ty = best.y; }
      if (!shot.look) shot.look = 'cannon.airburst';
    },
  },
});

/** cannon.crack: "Each shell cracks its target: it takes {cannon.crack} more damage from every tower per stack, up
 *  to {cannon.crackStacks} stacks. Stacks fade {cannon.crackTime} after the last hit." Every enemy a shell hits directly (a
 *  piercing shell cracks each); the crack is an 'exposed' tag, so every tower's hits count it, under the core's
 *  one cap on extra damage taken. */
export const crack = defineMechanic({
  id: 'cannon.crack',
  hooks: {
    hit(ctx, hit) {
      if (!isShell(hit.shot)) return;
      const per = pct(ctx.stat('cannon.crack'));
      const most = Math.floor(ctx.stat('cannon.crackStacks'));
      if (!(per > 0) || most <= 0) return;
      const stacks = Math.min(most, Math.round(ctx.tag(hit.enemy, CRACK) / per) + 1);
      ctx.setTag(hit.enemy, CRACK, stacks * per, ctx.stat('cannon.crackTime'));
    },
  },
});

/** cannon.plunge: "Shells gain {cannon.plunge} damage for every range unit they fly beyond {cannon.plungeFree}."
 *  The distance from the tower to the target when the shell is fired. */
export const plunge = defineMechanic({
  id: 'cannon.plunge',
  hooks: {
    fire(ctx, shot) {
      const tg = shot.target;
      if (!tg || !isShell(shot)) return;
      const flown = dist(tg.x, tg.y, ctx.tower.x, ctx.tower.y) / units(1);   // tiles -> range units
      const extra = Math.max(0, flown - ctx.stat('cannon.plungeFree'));
      shot.damage *= 1 + pct(ctx.stat('cannon.plunge')) * extra;
    },
  },
});

/** cannon.spotter: "Targets the enemy with the most health in range instead of the one furthest along the path."
 *  Health plus shield; it overrides the tower's targeting mode (Dead Zone still applies). */
export const spotter = defineMechanic({
  id: 'cannon.spotter',
  hooks: { aim(ctx) { return cannonAim(ctx); } },
});

/** cannon.breach: "Every {cannon.breachEvery}th shell at the same target deals {cannon.breachMult} damage."
 *  Counted per enemy (shells fired at it by this tower, a repeat included), so switching away and back does not
 *  lose the count. Reading: the breaching round's DIRECT hit deals the multiple (it is a penetrator: the path's
 *  single-target breaker), its blast stays the plain shell's. */
export const breach = defineMechanic({
  id: 'cannon.breach',
  hooks: {
    fire(ctx, shot) {
      const tg = shot.target;
      if (!tg || !isShell(shot)) return;
      const every = Math.max(1, Math.floor(ctx.stat('cannon.breachEvery')));
      const n = ctx.addTag(tg, BREACH_COUNT, 1);
      if (n >= every) {
        ctx.setTag(tg, BREACH_COUNT, 0);
        ctx.flag(shot, BREACH);
        shot.look = 'cannon.breach';
      }
    },
    preHit(ctx, hit) {
      if (ctx.flagged(hit.shot, BREACH) && isShell(hit.shot)) hit.amount *= ctx.stat('cannon.breachMult');
    },
  },
});

/* ---------- the three specializations ---------- */

/** cannon.heavyArtillery: "One huge shell at a time: a crater-wide blast that stuns everything it hits for
 *  {cannon.stagger}. Its shells and their blasts ignore armour." Its numbers are the keystone's mods, its stun is
 *  Shockwave's and its minimum range Dead Zone's (both granted with it). This mechanic marks the shell as the huge
 *  one for drawing and makes its hits ignore armour (Hit.armorIgnore 1, under the core's cap). */
export const heavyArtillery = defineMechanic({
  id: 'cannon.heavyArtillery',
  listens: ['attack', 'repeat', 'explosion', 'effect'],
  hooks: {
    fire(_ctx, shot) { if (isShell(shot)) { shot.size = Math.max(shot.size, 1.6); if (!shot.look) shot.look = 'cannon.heavyArtillery'; } },
    // "Its shells and their blasts ignore armour": the shell's hits and every blast of it (blast, aftershock)
    preHit(_ctx, hit) {
      if ((hit.shot === null && BLAST_NAMES.includes(hit.name)) || ((hit.cause === 'attack' || hit.cause === 'repeat') && isShell(hit.shot))) hit.armorIgnore = 1;
    },
  },
});

/** cannon.clusterCannon: "The shell breaks apart above its target and rains its {cannon.bomblets} bomblets on the
 *  group: one on each enemy within {cannon.scatter}, the rest on the ground around them. The shell itself hits for
 *  {cannon.shellHit} of the damage." Its bomblets go one to each enemy around the impact (throwBomblets 'group'),
 *  the rest to random spots; the shell's share is cannon.blast's preHit and blastAmount(); the numbers are the
 *  keystone's mods. Hunter Bomblets, when also owned, sends them homing instead. */
export const clusterCannon = defineMechanic({
  id: 'cannon.clusterCannon',
  makes: 'projectile',
  hooks: blastHooks((ctx, b) => {
    // the airburst: an 'effect' event named cannon.clusterCannon where the shell breaks apart (r = the scatter,
    // in tiles), for the renderer to draw and sound it
    if (Math.floor(ctx.stat('cannon.bomblets')) > 0) ctx.show(b.x, b.y, units(ctx.stat('cannon.scatter')), b.x, b.y, b.enemy);
    if (!ctx.has('cannon+missile.hunterBomblets')) throwBomblets(ctx, b, 'group');
  }),
});

/** cannon.siegeCannon: "A long siege barrel: shells reach far and hit harder the further they fly, {cannon.plunge}
 *  damage for every range unit beyond {cannon.plungeFree}. Its dense shells throw no bomblets." All of it is the
 *  keystone's mods (damage, range, plunge, slower, smaller blast), Plunging Fire (granted with it) and the revoked
 *  Bomblets and Second Breakup (throwBomblets checks the mechanic, so Hunter Bomblets throws none either); this
 *  mechanic marks the dense shell for drawing. */
export const siegeCannon = defineMechanic({
  id: 'cannon.siegeCannon',
  hooks: { fire(_ctx, shot: Shot) { if (isShell(shot)) { shot.size = Math.max(shot.size, 0.8); if (!shot.look) shot.look = 'cannon.siegeCannon'; } } },
});

export const PRIMARY = [blast, shockwave, knockback, aftershock, deadZone, bomblets, airburst, resplit, crack, plunge, spotter, breach, heavyArtillery, clusterCannon, siegeCannon];

// The Cannon mastery (tree s:cannon) on any other primary: IMPACT AND DETONATION. What sets an explosion off is the
// pairing's (X+cannon: Detonator Rounds, Double Detonation, Detonator Slug, Cascade Detonation, Explosive Beam);
// they call cannonExplosion() from ./shared.ts or flag a shot EXPLOSIVE. What an explosion IS, and what follows from
// explosions and kills, is here, and works on every primary by itself.
import { CAUSES, type TowerView } from '../../contract';
const EXPLOSION_BIT = 1 << CAUSES.indexOf('explosion');
import { defineMechanic, units } from '../../registry';
import { LIMITS } from '../../rules';
import { EXPLOSIVE, cannonExplosion, cappedRadius, hitDamage, isMasteryExplosion, pct } from './shared';

/** cannon.explosion (the gateway): "Explosions this mastery adds deal {cannon.payload} of the hit that set them off to
 *  every enemy within {cannon.radius}. One attack sets off at most {cannon.perAttack} of them." The numbers are
 *  cannonExplosion()'s; this mechanic sets off the explosion of every hit of an explosive round (a shot a pairing
 *  flagged EXPLOSIVE: its attack, a repeat or a secondary projectile). "Of the hit": the hit's damage before armour,
 *  its crit included.
 *  RULING 5, in its explode hook (it sees every explosion of the tower, whoever made it, when it goes off):
 *  - an added explosion (a pairing's detonation, an explosive round's: isMasteryExplosion, not a death explosion)
 *    beyond the {cannon.perAttack}-th of one attack (ctx.perRoot: the attack and everything it set off) is
 *    cancelled: an area or piercing primary sets one off per enemy it hits;
 *  - a death explosion (Death Explosion, Domino Blasts) shrinks to the {cannon.targets} nearest enemies it would hit.
 *  It runs late (after Shaped Charge un-spares the setter). `again` lets the explode hook see explosions at every
 *  depth (rule 2 would hide them from a mechanic that makes explosions); the hit hook keeps the old guard itself: a
 *  hit that already comes from an explosion never sets one off. */
export const explosion = defineMechanic({
  id: 'cannon.explosion',
  makes: 'explosion',
  again: LIMITS.maxDepth,
  orders: { explode: 50 },
  listens: ['attack', 'repeat', 'projectile'],
  hooks: {
    hit(ctx, hit) {
      if ((hit.lineage & EXPLOSION_BIT) !== 0) return;
      if (ctx.flagged(hit.shot, EXPLOSIVE)) cannonExplosion(ctx, hit.x, hit.y, hitDamage(hit), hit.enemy);
    },
    explode(ctx, x) {
      if (!isMasteryExplosion(x.name)) return;
      if (DEATH_NAMES.includes(x.name)) x.r = cappedRadius(ctx, x.x, x.y, x.r, Math.floor(ctx.stat('cannon.targets')), x.exclude);
      else if (!ctx.perRoot!('added', Math.max(1, Math.floor(ctx.stat('cannon.perAttack'))))) x.cancel = true;
    },
  },
});
/** The enemy Domino Blasts last blew up, per tower: Death Explosion's kill hook (run after it) leaves that one alone. */
const LINKED = new WeakMap<TowerView, number>();
/** The death explosions: one per kill (Death Explosion) or per link (Domino Blasts). */
const DEATH_NAMES: readonly string[] = ['cannon.volatile', 'cannon.chainReaction'];

/** cannon.concussion: "Explosions stun the enemies they hit for {cannon.concussion}." Explosions ADDED by the Cannon
 *  mastery only (isMasteryExplosion: cannonExplosion(), the pairing's detonations, Death Explosion, Domino Blasts), never
 *  the primary's own blast (a missile's warhead): the lead's ruling on the design's glossary. The core's stun rule
 *  (champions, bosses, immunity after a stun) keeps explosions in a row from holding a crowd forever. */
export const concussion = defineMechanic({
  id: 'cannon.concussion',
  listens: ['explosion'],
  hooks: {
    hit(ctx, hit) { if (isMasteryExplosion(hit.name)) ctx.stun(hit.enemy, ctx.stat('cannon.concussion')); },
  },
});

/** cannon.volatile: "Every enemy this tower kills, by any of its attacks or explosions, explodes for
 *  {cannon.deathBlast} of the killing hit on the {cannon.targets} nearest enemies within {cannon.radius}."
 *  Round 2: a share of the KILLING HIT (its damage before armour, crit included: hitDamage), no longer of the dead
 *  enemy's max health, which grew with the waves by itself; the target cap is cannon.explosion's explode hook (a
 *  Death Explosion is a mastery explosion). Kills by any cause of this tower. Loop guard: it makes explosions,
 *  so by rule 2 a kill by an explosion would never count; `again: 2` lets the kills of explosions at depth 1 and 2
 *  count (the primary's own warheads and blasts, the pairing's detonations: a Railgun's side rails and a Missile's
 *  pods are launched, so their detonations sit at depth 2), and a death explosion's own kills a level deeper.
 *  Each link is a share of a share, so the chain dies out by itself. An enemy that Domino Blasts blows up is left to
 *  it (one enemy never explodes twice); once Domino Blasts' links of an attack are spent, Death Explosion takes the
 *  kills again (before round 2 it skipped every kill by an explosion when Domino Blasts was owned, so it did
 *  nothing on a Railgun + Cannon, whose kills are its detonations). */
export const volatile = defineMechanic({
  id: 'cannon.volatile',
  makes: 'explosion',
  again: 2,
  listens: CAUSES,
  orders: { kill: 10 },          // after Domino Blasts, which marks the enemies it blows up
  hooks: {
    kill(ctx, hit) {
      const e = hit.enemy;
      if (LINKED.get(ctx.tower) === e.id) return;
      const amount = hitDamage(hit) * pct(ctx.stat('cannon.deathBlast'));
      const r = units(ctx.stat('cannon.radius'));
      if (amount > 0 && r > 0) ctx.explode(e.x, e.y, r, amount, { name: 'cannon.volatile' });
    },
  },
});

/** cannon.shortFuse: "Build-ups that end in a detonation need {cannon.fuse} of their normal amount." The build-ups
 *  are the pairings' (Detonator Rounds' count, Limpet charges, Explosive Beam's strain ...); they read the fuse
 *  through fused() in ./shared.ts (or the stat itself). The mastery has no build-up of its own, so this mechanic has
 *  no hook: it is the switch that the node turns on. */
export const shortFuse = defineMechanic({ id: 'cannon.shortFuse', hooks: {} });

/** cannon.shapedCharge: "Explosions this mastery adds are smaller and harder, and also hit the enemy that set them
 *  off." Smaller and harder are the keystone's mods (payload x2, radius x0.5); its explode hook stops sparing the
 *  setter in every explosion the mastery adds (isMasteryExplosion), whoever made it. */
export const shapedCharge = defineMechanic({
  id: 'cannon.shapedCharge',
  hooks: { explode(_ctx, x) { if (isMasteryExplosion(x.name)) x.exclude = null; } },
});

/** cannon.chainReaction: "An enemy killed by one of this mastery's explosions (an added explosion, a death explosion
 *  or a link) explodes too, like the explosion that killed it, on the {cannon.targets} nearest enemies; up to
 *  {cannon.chainLinks} links per attack." The target cap is cannon.explosion's explode hook. Explosions added by the Cannon mastery
 *  (isMasteryExplosion), never the primary's own blast. It explodes like the explosion that killed it (the same
 *  damage per enemy) within {cannon.radius}. The links are a budget per attack (ctx.perRoot: one attack and
 *  everything it set off makes at most chainLinks links, however deep it started). It makes explosions and listens
 *  to explosion kills, so `again` lets rule 2 through at every depth; the budget ends it (and MAX_DEPTH behind it). */
export const chainReaction = defineMechanic({
  id: 'cannon.chainReaction',
  makes: 'explosion',
  again: LIMITS.maxDepth,
  listens: ['explosion'],
  hooks: {
    kill(ctx, hit) {
      if (!isMasteryExplosion(hit.name)) return;   // a kill by the primary's own blast is not "killed by an explosion"
      const e = hit.enemy;
      const r = units(ctx.stat('cannon.radius'));
      if (!(hit.amount > 0) || !(r > 0) || !ctx.perRoot!('link', Math.floor(ctx.stat('cannon.chainLinks')))) return;
      LINKED.set(ctx.tower, e.id);
      ctx.explode(e.x, e.y, r, hit.amount, { name: 'cannon.chainReaction' });
    },
  },
});

export const SECONDARY = [explosion, concussion, volatile, shortFuse, shapedCharge, chainReaction];

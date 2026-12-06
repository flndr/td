// The Cannon mastery (tree s:cannon) on any other primary: IMPACT AND DETONATION. What sets an explosion off is the
// pairing's (X+cannon: Detonator Rounds, Double Detonation, Detonator Slug, Cascade Detonation, Thermal Rupture);
// they call cannonExplosion() from ./shared.ts or flag a shot EXPLOSIVE. What an explosion IS, and what follows from
// explosions and kills, is here, and works on every primary by itself.
import { CAUSES } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { LIMITS } from '../../rules';
import { EXPLOSIVE, cannonExplosion, hitDamage, isMasteryExplosion, pct } from './shared';

/** cannon.explosion (the gateway): "Explosions set off by this tower deal {cannon.payload} of the hit that set them
 *  off to every enemy within {cannon.radius}." The numbers are cannonExplosion()'s; this mechanic sets off the
 *  explosion of every hit of an explosive round (a shot a pairing flagged EXPLOSIVE: its attack, a repeat or a
 *  secondary projectile). "Of the hit": the hit's damage before armour, its crit included. */
export const explosion = defineMechanic({
  id: 'cannon.explosion',
  makes: 'explosion',
  listens: ['attack', 'repeat', 'projectile'],
  hooks: {
    hit(ctx, hit) {
      if (ctx.flagged(hit.shot, EXPLOSIVE)) cannonExplosion(ctx, hit.x, hit.y, hitDamage(hit), hit.enemy);
    },
  },
});

/** cannon.concussion: "Explosions stun the enemies they hit for {cannon.concussion}." Explosions ADDED by the Cannon
 *  mastery only (isMasteryExplosion: cannonExplosion(), the pairing's detonations, Volatile, Chain Reaction), never
 *  the primary's own blast (a missile's warhead): the lead's ruling on the design's glossary. The core's stun rule
 *  (champions, bosses, immunity after a stun) keeps explosions in a row from holding a crowd forever. */
export const concussion = defineMechanic({
  id: 'cannon.concussion',
  listens: ['explosion'],
  hooks: {
    hit(ctx, hit) { if (isMasteryExplosion(hit.name)) ctx.stun(hit.enemy, ctx.stat('cannon.concussion')); },
  },
});

/** cannon.volatile: "Enemies this tower kills explode for {cannon.deathBlast} of their max health within
 *  {cannon.radius}." Kills by any cause of this tower. Loop guard: it makes explosions, so by rule 2 a kill by an
 *  explosion would never count; `again: 1` lets the kills of FIRST-level explosions count (the primary's own
 *  warheads and blasts, the pairing's detonations: depth 1), while kills by its own death explosions (depth 2)
 *  never set off another. An enemy that Chain Reaction will blow up (a kill by an explosion, with Chain Reaction
 *  on) is left to it, so one enemy never explodes twice. */
export const volatile = defineMechanic({
  id: 'cannon.volatile',
  makes: 'explosion',
  again: 1,
  listens: CAUSES,
  hooks: {
    kill(ctx, hit) {
      if (hit.cause === 'explosion' && isMasteryExplosion(hit.name) && ctx.has('cannon.chainReaction')) return;
      const e = hit.enemy;
      const amount = e.maxHp * pct(ctx.stat('cannon.deathBlast'));
      const r = units(ctx.stat('cannon.radius'));
      if (amount > 0 && r > 0) ctx.explode(e.x, e.y, r, amount, { name: 'cannon.volatile' });
    },
  },
});

/** cannon.shortFuse: "Build-ups that end in a detonation need {cannon.fuse} of their normal amount." The build-ups
 *  are the pairings' (Detonator Rounds' count, Limpet charges, Thermal Rupture's pressure ...); they read the fuse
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
 *  or a link) explodes too, up to {cannon.chainLinks} links." Explosions added by the Cannon mastery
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
      ctx.explode(e.x, e.y, r, hit.amount, { name: 'cannon.chainReaction' });
    },
  },
});

export const SECONDARY = [explosion, concussion, volatile, shortFuse, shapedCharge, chainReaction];

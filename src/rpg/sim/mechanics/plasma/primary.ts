// Plasma's own tree (p:plasma): the plain shot. (Skeleton; the forms follow.)
import { defineMechanic, units } from '../../registry';

/** plasma.shot (the root): "Shots fly at {plasma.speed} to where the target will be and strike only it; shields
 *  take {shieldMult} damage from them. A shot that breaks a shield leaves the enemy Disrupted ..."
 *  The flight and the lead are the core's 'projectile' delivery (aimed: it can only hit its target, and misses a
 *  target that turns or speeds up); this sets the shot's speed and look. The shield multiplier is the sheet's
 *  (the core applies the tower's shieldMult to every hit). */
export const shot = defineMechanic({
  id: 'plasma.shot',
  hooks: {
    fire(ctx, s) {
      if (s.cause !== 'attack' && s.cause !== 'repeat') return;
      s.speed = units(ctx.stat('plasma.speed'));
      if (!s.look) s.look = 'plasma.shot';
    },
  },
});

export const PRIMARY = [shot];

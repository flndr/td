// The Gunner as a second weapon (s:gunner, only its gateway since the lanes redesign): it adds "Rapid", the
// Wind-Up, which a pairing x:<other>+gunner switches on in its gateway. The Hit Counter stays for the pairings that
// still grant it. Both work on any weapon's attack (bullet, shell, missile, rail line, arc bolt, beam tick).
// Owner: the Gunner mechanic implementer.
//
// "Hit" (the data file's definition): one application of the primary's damage: a shell, a missile, a rail shot,
// a chain jump's first target, a beam tick. Here: a hit of the tower's attack or repeat on the first enemy it
// reaches (Hit.pierced 0). A shell that lands beside its target did not hit; its blast is the Cannon's explosion
// (cause 'explosion') and does not count; the Arc's jumps (cause 'chain') do not count.
import { defineMechanic } from '../../registry';
import { pct } from './shared';

/**
 * Wind-Up: "While the tower attacks without a pause, its fire rate climbs over {gunner.windTime} to +{gunner.windUp}.
 * A pause longer than {gunner.windHold} resets it."
 * A pause is time without a target (a tower holding a stored shot, activity 'charging', still attacks). The climb
 * is linear; the reset is to zero. The meter is ctx.tower.spin (shared, see contract.ts): read, grown and written
 * back each tick (the core keeps it over a new sheet while this mechanic stays on).
 */
export const windUp = defineMechanic<{ pause: number }>({
  id: 'gunner.windUp',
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
    modify(ctx, live) { live.rate *= 1 + pct(ctx.stat('gunner.windUp')) * ctx.tower.spin; },
    off(ctx) { ctx.meter('spin', 0); },
  },
});

/**
 * Hit Counter (adopted from the worked example): "Every {gunner.nth} hits, the next attack repeats at once with
 * {gunner.countPower} damage." The repeat is the primary's attack again at the tower's target; as a repeat it
 * never counts (makes 'repeat'). The count is shown as the tower's pips.
 */
export const count = defineMechanic<{ hits: number }>({
  id: 'gunner.count',
  state: () => ({ hits: 0 }),
  makes: 'repeat',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced > 0) return;          // one count per attack, not per enemy it pierces
      const st = ctx.state;
      st.hits += 1;
      const nth = ctx.stat('gunner.nth');
      if (st.hits >= nth) { st.hits -= nth; ctx.repeat({ damage: pct(ctx.stat('gunner.countPower')) }); }
      ctx.pips(st.hits, nth);
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

export const SECONDARY = [windUp, count];

// The Gunner mastery s:gunner, lent to the other five primaries: REPETITION. Wind-Up, the Hit Counter, Fast Count
// and Twin Trigger work on any weapon's attack (bullet, shell, missile, rail line, arc bolt, beam tick).
// Owner: the Gunner mechanic implementer.
//
// "Hit" (the data file's definition): one application of the primary's damage: a shell, a missile, a rail shot,
// a chain jump's first target, a beam tick. Here: a hit of the tower's attack or repeat on the first enemy it
// reaches (Hit.pierced 0). A shell that lands beside its target did not hit; its blast is the Cannon's explosion
// (cause 'explosion') and does not count; the Arc's jumps (cause 'chain') do not count.
import type { Sheet } from '../../../contract';
import { defineMechanic } from '../../registry';
import { pct } from './shared';

/**
 * Wind-Up: "While the tower attacks without a pause, its fire rate climbs over {gunner.windTime} to +{gunner.windUp}.
 * A pause longer than {gunner.windHold} resets it."
 * A pause is time without a target (a tower holding a stored shot, activity 'charging', still attacks). The climb
 * is linear; the reset is to zero. The meter is ctx.tower.spin (shared, see contract.ts): a value a pairing wrote
 * since this mechanic's last tick is taken over; the core zeroing it on a new sheet is not.
 */
export const windUp = defineMechanic<{ v: number; pause: number; wrote: number; sheet: Sheet | null }>({
  id: 'gunner.windUp',
  state: () => ({ v: 0, pause: 0, wrote: 0, sheet: null }),
  hooks: {
    tick(ctx) {
      const st = ctx.state;
      if (ctx.tower.sheet === st.sheet && Math.abs(ctx.tower.spin - st.wrote) > 1e-9) st.v = ctx.tower.spin;
      st.sheet = ctx.tower.sheet;
      if (ctx.tower.activity !== 'idle') {
        st.pause = 0;
        st.v = Math.min(1, st.v + ctx.dt / Math.max(ctx.dt, ctx.stat('gunner.windTime')));
      } else {
        st.pause += ctx.dt;
        if (st.pause > ctx.stat('gunner.windHold')) st.v = 0;
      }
      ctx.meter('spin', st.v);
      st.wrote = st.v;
    },
    modify(ctx, live) { live.rate *= 1 + pct(ctx.stat('gunner.windUp')) * ctx.state.v; },
    off(ctx) { ctx.meter('spin', 0); },
  },
});

/**
 * Hit Counter (adopted from the worked example): "Every {gunner.nth} hits, the next attack repeats at once with
 * {gunner.countPower} damage." The repeat is the primary's attack again at the tower's target; as a repeat it
 * never counts (makes 'repeat'). Fast Count (gunner.critCount) makes a critical hit count twice. The count is
 * shown as the tower's pips.
 */
export const count = defineMechanic<{ hits: number }>({
  id: 'gunner.count',
  state: () => ({ hits: 0 }),
  makes: 'repeat',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced > 0) return;          // one count per attack, not per enemy it pierces
      const st = ctx.state;
      st.hits += hit.crit && ctx.has('gunner.critCount') ? 2 : 1;
      const nth = ctx.stat('gunner.nth');
      if (st.hits >= nth) { st.hits -= nth; ctx.repeat({ damage: pct(ctx.stat('gunner.countPower')) }); }
      ctx.pips(st.hits, nth);
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/** Fast Count: "Critical hits count twice toward the hit counter." The counting is gunner.count's (above); this
 *  mechanic only has to be switched on. */
export const critCount = defineMechanic({ id: 'gunner.critCount', hooks: {} });

/** Twin Trigger: "Each attack has a {gunner.repeat} chance to repeat at once at full damage." Rolled once per attack
 *  of the tower's own fire (a beam: per tick); the repeat never rolls again (makes 'repeat'). */
export const twinTrigger = defineMechanic({
  id: 'gunner.repeat',
  makes: 'repeat',
  hooks: {
    fire(ctx, shot) {
      if (shot.cause !== 'attack') return;
      if (ctx.chance(pct(ctx.stat('gunner.repeat')))) ctx.repeat({ target: shot.target });
    },
  },
});

export const SECONDARY = [windUp, count, critCount, twinTrigger];

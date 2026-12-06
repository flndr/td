// The three worked examples of the mechanic API (contract.ts section 4), compiled and tested
// (tests/rpg_sim.test.ts). They implement real ids of the data, but they are NOT in the registry: the owners of
// gunner.count (Gunner implementer), arc.charge (Arc implementer) and beam.focus (Beam implementer) may move
// them into their folder as their implementation, or write their own. Tests pass them in FightOptions.mechanics.
import { defineMechanic, defineTag, units } from '../registry';

/** (1) A hit counter: "Every {gunner.nth} hits, the next attack repeats at once with {gunner.countPower} damage."
 *  Fast Count (gunner.critCount) makes crits count twice. */
export const exampleCount = defineMechanic<{ hits: number }>({
  id: 'gunner.count',
  state: () => ({ hits: 0 }),
  makes: 'repeat',                         // rule 2: the repeat's own hit never counts, so no loop
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced > 0) return;         // one count per attack, not per enemy it pierces
      const st = ctx.state;
      st.hits += hit.crit && ctx.has('gunner.critCount') ? 2 : 1;
      const nth = ctx.stat('gunner.nth');
      if (st.hits >= nth) { st.hits -= nth; ctx.repeat({ damage: ctx.stat('gunner.countPower') / 100 }); }
      ctx.pips(st.hits, nth);
    },
  },
});

/** (2) Charge and discharge with jumps: the Arc mastery on any primary. */
export const CHARGE = defineTag({ id: 'arc.charge', perTower: true, max: 'arc.chargeMax', view: 'charge' });
const SPENT = defineTag({ id: 'arc.charge.spent', perTower: true });   // the once-a-second guard (gunner+arc)

export const exampleCharge = defineMechanic({
  id: 'arc.charge',
  makes: 'discharge',
  again: 'arc.cascadeDepth',               // Runaway Current lets discharges set off discharges, this deep
  hooks: {
    hit(ctx, hit) { ctx.addTag(hit.enemy, CHARGE, ctx.stat('arc.chargePerHit')); },
    full(ctx, e) {                         // the threshold, whoever filled it (Thunderstrike, a field, a jump ...)
      if (!ctx.readyOn(e, SPENT, 1)) return;
      ctx.setTag(e, CHARGE, 0);
      const amount = ctx.s.damage * ctx.stat('arc.discharge') / 100;
      ctx.damage(e, amount);               // cause 'discharge' (makes)
      if (ctx.has('arc.shock')) ctx.stun(e, ctx.stat('arc.shockTime'));
      ctx.show(e.x, e.y, 0.4, e.x, e.y, e);
      ctx.chain(e, {
        name: 'arc.charge', amount, jumps: ctx.stat('arc.jumps'),
        range: units(ctx.stat('arc.jumpRange')), share: ctx.stat('arc.jumpShare') / 100,
      });
    },
  },
});

/** (3) A ramp that resets on target change: the Beam's focus (Afterglow keeps a share when the target died or
 *  left range, never on a plain switch). */
export const exampleFocus = defineMechanic<{ f: number }>({
  id: 'beam.focus',
  state: () => ({ f: 0 }),                 // focus bonus in % of damage
  hooks: {
    tick(ctx) {
      const max = ctx.stat('beam.focusMax');
      if (ctx.tower.activity === 'firing') ctx.state.f = Math.min(max, ctx.state.f + ctx.stat('beam.focusRate') * ctx.dt);
      ctx.meter('focus', max > 0 ? ctx.state.f / max : 0);
    },
    modify(ctx, live) { live.damage *= 1 + ctx.state.f / 100; },
    retarget(ctx, _from, _to, why) {
      const keep = why !== 'switched' && ctx.has('beam.afterglow') ? ctx.stat('beam.focusKeep') / 100 : 0;
      ctx.state.f *= keep;
    },
  },
});

export const EXAMPLES = [exampleCount, exampleCharge, exampleFocus];

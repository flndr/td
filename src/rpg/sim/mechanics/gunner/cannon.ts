// gunner+cannon, Detonator Rounds. Builds on the Cannon mastery's explosion: an explosion deals cannon.payload %
// of the hit that set it off to every enemy within cannon.radius; build-ups that end in a detonation need
// cannon.fuse % of their normal amount. The Cannon's own mechanics (cannon.explosion, Concussion, Shaped Charge,
// Chain Reaction ...) belong to the Cannon implementer; the explosions made here are ordinary explosions of this
// tower (cause 'explosion'), so the Cannon mastery's hooks that listen to explosions apply to them.
// Owner: the Gunner mechanic implementer.
import type { Ctx, Hit } from '../../contract';
import { defineMechanic, defineTag, units } from '../../registry';
import { F_BARRAGE, hitPower, pct, perTower } from './shared';

/** Fire Discipline's text: "An explosion that hits 3 or more enemies counts as 3 hits". */
const DISCIPLINE_HITS = 3;
/** Saturation Barrage's text: "shells land over 1.5 s", "At most one barrage every 2 s". */
const BARRAGE_SPAN = 1.5;
const BARRAGE_GUARD = 2;

/** The belt: the count toward the next explosive round, shared by Detonator Rounds and Fire Discipline. */
const belt = perTower(() => ({ n: 0, armed: -1 }));

/** Hits per explosive round: blastEvery shortened by the Cannon mastery's fuse (the data's formula: rounded, at
 *  least 3, the stat's own minimum). */
const roundEvery = (ctx: Ctx<unknown>): number =>
  Math.max(3, Math.round(ctx.stat('gunner+cannon.blastEvery') * pct(ctx.stat('cannon.fuse'))));

/** The explosion of one hit: payload % of the hit within the radius. Without the Cannon's Shaped Charge the enemy
 *  that set it off is not caught by its own blast (Shaped Charge: "also hit the enemy that set them off"). */
function blastOf(ctx: Ctx<unknown>, hit: Hit, name: string): void {
  ctx.explode(hit.x, hit.y, units(ctx.stat('cannon.radius')), pct(ctx.stat('cannon.payload')) * hitPower(hit), {
    exclude: ctx.has('cannon.shapedCharge') ? null : hit.enemy, name,
  });
}

/**
 * Detonator Rounds (gateway): "Every {gunner+cannon.blastEvery}th hit is an explosive round: it deals
 * {gunner+cannon.blastMult} damage and explodes for {cannon.payload} of that hit on every enemy within
 * {cannon.radius}. The Cannon mastery's fuse ({cannon.fuse}) shortens the count."
 * The count runs over hits of the tower's attacks and repeats on the first enemy they reach. The Nth hit is made
 * the explosive round before its damage (x blastMult), and explodes after it.
 * This mechanic also makes the explosions of Shell Rounds (every hit) and Primed Crits (every crit), so that one
 * hit never explodes twice: the explosive round's blast stands for all three.
 */
export const blast = defineMechanic({
  id: 'gunner+cannon.blast',
  makes: 'explosion',
  hooks: {
    preHit(ctx, hit) {
      const b = belt(ctx);
      b.armed = -1;
      if (hit.pierced > 0) return;
      const need = roundEvery(ctx);
      b.n++;
      if (b.n >= need) {
        b.n = Math.min(b.n - need, need - 1);
        b.armed = hit.enemy.id;
        hit.amount *= ctx.stat('gunner+cannon.blastMult');
      }
      ctx.pips(b.n, need);
    },
    hit(ctx, hit) {
      if (hit.pierced > 0) return;
      const b = belt(ctx);
      const round = b.armed === hit.enemy.id;
      b.armed = -1;
      if (round) blastOf(ctx, hit, 'gunner+cannon.blast');
      else if (ctx.has('gunner+cannon.shellRounds')) blastOf(ctx, hit, 'gunner+cannon.shellRounds');
      else if (hit.crit && ctx.has('gunner+cannon.primedCrits')) blastOf(ctx, hit, 'gunner+cannon.primedCrits');
    },
    off(ctx) { ctx.pips(0, 0); },
  },
});

/** Primed Crits: "Every critical hit is an explosive round too, exploding for {cannon.payload} of the hit within
 *  {cannon.radius}." The explosion is made by gunner+cannon.blast (above), so a crit that is also the counted round
 *  explodes once. Reading: the crit explodes; it does not take the explosive round's x blastMult as well (the
 *  mechanic's text names only the explosion). */
export const primedCrits = defineMechanic({ id: 'gunner+cannon.primedCrits', hooks: {} });

/** Shell Rounds: "Every hit sets off an explosion of {cannon.payload} of the hit within {cannon.radius}, not only
 *  explosive rounds." The explosion is made by gunner+cannon.blast (above): one per hit, the counted rounds keep
 *  their x blastMult. */
export const shellRounds = defineMechanic({ id: 'gunner+cannon.shellRounds', hooks: {} });

/**
 * Fire Discipline: "An explosion that hits 3 or more enemies counts as 3 hits toward the next explosive round."
 * Any explosion of this tower (explosive rounds, shell rounds, barrage shells, limpets, the Cannon mastery's),
 * once per explosion. Its hits share a group id; they are counted here as they land (Hit.groupSize also counts an
 * enemy the explosion spares, the round's own target), and the third one adds 3 to the belt. It only feeds the
 * count; the round itself comes with the next hit.
 */
export const feedback = defineMechanic<{ group: number; n: number }>({
  id: 'gunner+cannon.feedback',
  state: () => ({ group: 0, n: 0 }),
  listens: ['explosion'],
  hooks: {
    hit(ctx, hit) {
      const st = ctx.state;
      if (hit.group === 0) return;
      if (hit.group !== st.group) { st.group = hit.group; st.n = 0; }
      if (++st.n === DISCIPLINE_HITS) belt(ctx).n += DISCIPLINE_HITS;
    },
  },
});

/**
 * Saturation Barrage: "Every {gunner+cannon.barrageEvery} hits call a barrage: {gunner+cannon.barrageShells} shells
 * land over 1.5 s on the most crowded spot in range, each an explosion of {gunner+cannon.barrageDamage} of the
 * tower's damage within {cannon.radius}. At most one barrage every 2 s."
 * Hits as for the explosive round. The spot is chosen when the barrage is called (the point in range with the
 * most enemies within the radius); the shells are lobbed (the core's shell flight) and land one after another,
 * the first at once after its flight, the last 1.5 s later. A count reached during the 2 s guard waits for it.
 * Its own hits are explosions, so they never count toward another barrage.
 */
export const barrage = defineMechanic<{ n: number }>({
  id: 'gunner+cannon.barrage',
  state: () => ({ n: 0 }),
  listens: ['attack', 'repeat', 'projectile'],
  hooks: {
    hit(ctx, hit) {
      if (hit.cause === 'projectile' || hit.pierced > 0) return;
      const st = ctx.state;
      if (++st.n < ctx.stat('gunner+cannon.barrageEvery') || !ctx.ready(BARRAGE_GUARD)) return;
      st.n = 0;
      const shells = ctx.stat('gunner+cannon.barrageShells');
      const spot = ctx.densest(units(ctx.stat('cannon.radius')));
      if (spot.n === 0) return;
      for (let k = 0; k < shells; k++) {
        ctx.launch({
          kind: 'shell', delivery: 'shell', look: 'gunner+cannon.barrage', tx: spot.x, ty: spot.y, damage: 0,
          delay: shells > 1 ? (k * BARRAGE_SPAN) / (shells - 1) : 0, flags: [F_BARRAGE],
        });
      }
    },
    land(ctx, l) {
      if (!ctx.flagged(l.shot, F_BARRAGE)) return;
      ctx.explode(l.x, l.y, units(ctx.stat('cannon.radius')), pct(ctx.stat('gunner+cannon.barrageDamage')) * ctx.stat('damage'), {
        name: 'gunner+cannon.barrage',
      });
    },
  },
});

/** Limpet charges stuck on an enemy by this tower (kept until they go off). */
const LIMPETS = defineTag({ id: 'gunner+cannon.limpet', perTower: true, keep: Infinity });

/**
 * Limpet Rounds: "Hits stick charges on the target. At {gunner+cannon.limpetMax} charges, or when it dies, they all
 * go off as one explosion within {cannon.radius}: {gunner+cannon.limpetDamage} of the tower's damage per charge."
 * One charge per hit of the tower's attacks and repeats on the first enemy they reach. Reading: limpets are a
 * build-up that ends in a detonation, so the Cannon mastery's fuse shortens it like the explosive round
 * (limpetMax x fuse %, rounded, at least 2, the stat's minimum). The explosion is centred on the enemy and hits it
 * too (the charges are on it); on its death, whoever killed it, it goes off where it died.
 */
export const limpet = defineMechanic({
  id: 'gunner+cannon.limpet',
  makes: 'explosion',
  hooks: {
    hit(ctx, hit) {
      if (hit.pierced > 0) return;
      const n = ctx.addTag(hit.enemy, LIMPETS, 1);     // a killing hit sticks its charge too: it goes off at death
      const need = Math.max(2, Math.round(ctx.stat('gunner+cannon.limpetMax') * pct(ctx.stat('cannon.fuse'))));
      if (n < need) return;
      ctx.clearTag(hit.enemy, LIMPETS);
      ctx.explode(hit.enemy.x, hit.enemy.y, units(ctx.stat('cannon.radius')), n * pct(ctx.stat('gunner+cannon.limpetDamage')) * ctx.stat('damage'));
    },
    death(ctx, e) {
      const n = ctx.tag(e, LIMPETS);
      if (n <= 0) return;
      ctx.clearTag(e, LIMPETS);
      ctx.explode(e.x, e.y, units(ctx.stat('cannon.radius')), n * pct(ctx.stat('gunner+cannon.limpetDamage')) * ctx.stat('damage'));
    },
  },
});

export const CANNON = [blast, primedCrits, feedback, barrage, shellRounds, limpet];

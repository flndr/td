// missile+plasma, Plasma Missiles; synergies Plasma Carpet and Disruptor Warhead. Builds on the Plasma mastery's lent
// field (owned by the Plasma implementer: mechanics/plasma/shared.ts lendField: {plasma.lendShare} of the hit a second
// for {plasma.lendTime}, x{plasma.lendShield} against shields, the stacking rule, paid by plasma.lend as the second
// weapon's damage), on the core's Disrupted (ctx.disrupt, EnemyView.disrupted) and on this folder's missiles
// (shared.ts: isMissileShot, impactDamage). Nothing of the field is written here: this pairing decides which hits
// leave one (every missile's impact), how wide, and when a salvo's fields join. Owner: PAIRS-A.
import type { Zone } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { lendField } from '../plasma/shared';
import { impactDamage, isMissileHit, isMissileShot } from './shared';

const pct = (v: number): number => v / 100;

/** The strip Plasma Carpet is laying: its zone (a line field) and when it was last stretched. */
interface Strip { z: Zone | null; at: number }

/** The window in which missiles count as one salvo: the time the launcher's salvo code packs a salvo into
 *  (missile/primary.ts: SALVO_SHARE of the shortest pause the band allows), so the next salvo never joins it. An
 *  implementation reading of "a salvo", not a design number. */
const SALVO_SHARE = 0.8;
function salvoWindow(rate: number, fastest: number): number { return SALVO_SHARE / Math.max(rate, fastest, 1e-3); }

/**
 * Plasma Missiles (gateway): "Every missile leaves a plasma field where it strikes, as wide as its blast
 * ({missile.blast}; {plasma.lendRadius} for a missile with no blast), for {plasma.lendTime}: every enemy in it takes
 * {plasma.lendShare} of the missile a second, {plasma.lendShield} against shields."
 * Every missile of the launcher (the salvo's, pods and ripples: they are missiles, as for the warhead), wherever it
 * lands. "The missile" is its damage at impact (impactDamage, as the warhead reads it). "No blast": the Seeker
 * Battery (no missile.warhead), or a blast of 0. Every impact leaves a field, so the lent field's "one every
 * {plasma.lendGuard}" guard does not apply (lendField free).
 * Plasma Carpet (missile+plasma.carpet, read here): "The missiles of one salvo lay one strip of plasma instead of
 * separate fields: each missile that strikes within {missile+plasma.carpetReach} of the strip's end stretches it to
 * where it struck, and the strip lies {missile+plasma.carpetTime} from the last of them." The strip is a line field
 * (half-width as the field's radius above), laid by the first missile as a line of no length; a missile that strikes
 * within the salvo's window (salvoWindow) and within carpetReach of either end moves that end to its impact and
 * renews the strip's time; any other missile starts a new strip (the old one lies out its time). The strip's damage
 * is its first missile's (a lent field's damage is fixed when it is laid; a salvo's missiles are alike).
 */
export const impact = defineMechanic<Strip>({
  id: 'missile+plasma.impact',
  state: () => ({ z: null, at: -1 }),
  hooks: {
    land(ctx, L) {
      if (!isMissileShot(L.shot)) return;
      const hit = impactDamage(ctx, L.shot, L.x, L.y);
      if (!(hit > 0)) return;
      const blast = ctx.has('missile.warhead') ? units(ctx.stat('missile.blast')) : 0;
      const r = blast > 0 ? blast : units(ctx.stat('plasma.lendRadius'));
      if (!ctx.has('missile+plasma.carpet')) { lendField(ctx, L.x, L.y, hit, { r, free: true, name: 'missile+plasma.impact' }); return; }
      const st = ctx.state;
      const time = ctx.stat('missile+plasma.carpetTime');
      const z = st.z;
      if (z && z.until > ctx.time && ctx.time - st.at <= salvoWindow(ctx.stat('rate'), ctx.stat('rate.max'))) {
        const reach = units(ctx.stat('missile+plasma.carpetReach'));
        const d0 = Math.hypot(L.x - z.x, L.y - z.y), d1 = Math.hypot(L.x - z.x1, L.y - z.y1);
        if (Math.min(d0, d1) <= reach) {
          if (d1 <= d0) { z.x1 = L.x; z.y1 = L.y; } else { z.x = L.x; z.y = L.y; }
          z.until = ctx.time + time;
          st.at = ctx.time;
          return;
        }
      }
      st.z = lendField(ctx, L.x, L.y, hit, { x1: L.x, y1: L.y, r, seconds: time, free: true, name: 'missile+plasma.carpet' });
      st.at = ctx.time;
    },
    off(ctx) { ctx.state.z = null; },
  },
});

/** Plasma Carpet: the switch Plasma Missiles above reads (it lays the strip); no hook of its own. */
export const carpet = defineMechanic({ id: 'missile+plasma.carpet', hooks: {} });

/** Every cause of this tower's damage: "takes +X damage from this tower" means all of it (the elements' own hits
 *  never reach a weapon mechanic). */
const ALL = ['attack', 'repeat', 'projectile', 'chain', 'discharge', 'explosion', 'dot', 'zone', 'link', 'effect'] as const;

/**
 * Disruptor Warhead: "A shield a missile breaks cannot regrow for {missile+plasma.disrupt}: the enemy stays
 * Disrupted, whoever hits it next. A Disrupted enemy, whoever disrupted it, takes +{missile+plasma.disruptedDamage}
 * damage from this tower."
 * A missile's own hit (the salvo's, a pod's, a ripple's: isMissileHit; not its blast) that finds a shield up and
 * leaves it gone Disrupts the enemy. Every hit of this tower on an enemy that is Disrupted when the hit lands
 * (EnemyView.disrupted, from any tower) carries +disruptedDamage as extra damage taken from this tower (Hit.amp:
 * under the core's one cap on extra damage taken).
 */
export const disruptor = defineMechanic<{ id: number; shield: number }>({
  id: 'missile+plasma.disruptor',
  listens: ALL,
  state: () => ({ id: -1, shield: 0 }),
  hooks: {
    preHit(ctx, hit) {
      const e = hit.enemy;
      if ((e.disrupted ?? 0) > 0) hit.amp += pct(ctx.stat('missile+plasma.disruptedDamage'));
      if (isMissileHit(hit)) { ctx.state.id = e.id; ctx.state.shield = e.shield; }
    },
    hit(ctx, hit) {
      const st = ctx.state;
      if (!isMissileHit(hit) || st.id !== hit.enemy.id) return;
      st.id = -1;
      if (st.shield > 0 && hit.enemy.shield <= 0) ctx.disrupt?.(hit.enemy, ctx.stat('missile+plasma.disrupt'));
    },
  },
});

export const PLASMA = [impact, carpet, disruptor];

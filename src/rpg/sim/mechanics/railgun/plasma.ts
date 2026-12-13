// railgun+plasma, Plasma Slugs: "The slug is sheathed in plasma: it hits shields at full damage instead of half, and
// every enemy it pierces is left standing in a small field." 3 mechanics (the gateway, Plasma Wake, Disruptor Slug).
// The shield multiplier is the sheet's (the gateway's +0.5 and Disruptor Slug's x2 on shieldMult: the core applies
// the tower's shieldMult to every hit). The fields are Plasma's LENT fields, laid with lendField() of
// mechanics/plasma/shared.ts (its owner's): x{plasma.lendShield} against shields whatever the tower's own, the
// stacking rule (a tower's strongest field counts on an enemy, from at most two towers), paid by plasma.lend (the
// second weapon's damage). This pairing's own rule says which hits leave one (every enemy a slug pierces, and the
// whole line with Plasma Wake), so its fields pass `free` (the lead's ruling: no "one every 0.5 s" guard for a line
// of fields along a slug's path).
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { lendField } from '../plasma/shared';
import { LINE_W, railOf } from './shared';

const SHEATH = 'railgun+plasma.sheath';
const WAKE = 'railgun+plasma.wake';

/** Where this slug's fields already lie (tiles): a pierced enemy standing within a field's radius of one is already
 *  "left standing in a field" (a second field there would add nothing under the stacking rule and only spend one of
 *  the tower's zones). */
const LAID: { x: number; y: number }[] = [];

/** Plasma Slugs (the gateway): "Slugs deal {shieldMult} damage to shields. Every enemy a slug pierces is left
 *  standing in a plasma field of radius {plasma.lendRadius} for {plasma.lendTime}: every enemy in it takes
 *  {plasma.lendShare} of the slug a second ..." Every rail of every slug (side rails and the way back included):
 *  a lent field at each enemy it hit, of that rail's Shot.damage. With Plasma Wake (a switch read here) the rail's
 *  whole line, from where it starts to the end of range, also holds a line field for {railgun+plasma.wakeTime} at
 *  {railgun+plasma.wake} of the slug a second, laid first. Fields beyond the core's zones per tower are dropped (and
 *  counted) by the core, as every zone is. */
export const sheath = defineMechanic({
  id: SHEATH,
  hooks: {
    land(ctx, L) {
      const s = L.shot;
      if (s.delivery !== 'line' || !(s.damage > 0)) return;
      if (ctx.has(WAKE)) {
        const share = ctx.stat('plasma.lendShare');
        const wake = ctx.stat('railgun+plasma.wake');
        if (wake > 0 && share > 0) {
          const r = railOf(ctx, s);
          lendField(ctx, r.x0, r.y0, s.damage, { x1: r.x1, y1: r.y1, r: LINE_W, seconds: ctx.stat('railgun+plasma.wakeTime'), share: wake / share, free: true, name: WAKE });
        }
      }
      const rad = units(ctx.stat('plasma.lendRadius'));
      LAID.length = 0;
      for (const e of L.hits) {
        if (LAID.some((p) => Math.hypot(p.x - e.x, p.y - e.y) <= rad)) continue;
        if (lendField(ctx, e.x, e.y, s.damage, { free: true, name: SHEATH })) LAID.push({ x: e.x, y: e.y });
      }
    },
  },
});

/** Plasma Wake: "The slug's whole line, from the tower to the end of its range, stays filled with plasma for
 *  {railgun+plasma.wakeTime}: every enemy on it takes {railgun+plasma.wake} of the slug a second ..." A switch: the
 *  gateway's land hook lays the line (above). Its trade-off (damage x0.7) is the synergy's mod. */
export const wake = defineMechanic({ id: WAKE, hooks: {} });

/** Disruptor Slug: "Slugs deal {shieldMult} damage to shields, and a shield a slug breaks stays down
 *  {railgun+plasma.disrupt}: it is Disrupted ..." The shield multiplier is the synergy's mod. A slug's hit that takes
 *  an enemy's shield from above 0 to 0 Disrupts it for {railgun+plasma.disrupt} (ctx.disrupt: the longer wins). */
export const disruptor = defineMechanic<{ at: number; before: Map<number, number> }>({
  id: 'railgun+plasma.disruptor',
  state: () => ({ at: -1, before: new Map() }),
  hooks: {
    preHit(ctx, hit) {
      if (!hit.shot) return;
      const st = ctx.state;
      if (st.at !== ctx.time) { st.at = ctx.time; st.before.clear(); }
      st.before.set(hit.enemy.id, hit.enemy.shield);
    },
    hit(ctx, hit) {
      if (!hit.shot) return;
      const before = ctx.state.at === ctx.time ? ctx.state.before.get(hit.enemy.id) ?? 0 : 0;
      if (before > 0 && broken(hit.enemy)) ctx.disrupt?.(hit.enemy, ctx.stat('railgun+plasma.disrupt'));
    },
  },
});
const broken = (e: Foe): boolean => e.shield <= 0;

export const PLASMA = [sheath, wake, disruptor];

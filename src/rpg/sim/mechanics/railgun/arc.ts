// railgun+arc, Conductive Spine (the owner's name and effect): "Lightning travels between the enemies pierced by the
// same shot: every slug leaves a live spine along its line." 5 mechanics. The spine is the Arc mastery's lightning:
// its share is arc.jumpShare (set to 25% by the gateway), it jumps on with arc.jumps within arc.jumpRange through the
// core's chain (so the Arc's own jump hooks, Conduction and the like, see it), and the charge every pierced enemy
// gains is the Arc mastery's arc.charge (its own hit hook; the gateway triples arc.chargePerHit), not this file's.
import type { Zone } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { LINE_W, count, pct, railOf, roomForZone } from './shared';

/** Seconds between two strokes of the spine (Return Stroke's way back). Not a design number: drawing only, the
 *  damage is the same. */
const STROKE_GAP = 0.08;

/** Conductive Spine (the gateway): "When a shot has pierced two or more enemies, lightning runs between them: each
 *  takes {arc.jumpShare} of the shot's damage again, {railgun+arc.strokes} time(s). From the last enemy it jumps on
 *  {arc.jumps} times to enemies within {arc.jumpRange}."
 *  At the landing of every rail (the main one and each side line: "each line forms its own spine") that hit two or
 *  more enemies: a lightning stroke runs along them in order (a zap from each to the next, the first from the second),
 *  each enemy taking arc.jumpShare % of the shot's damage (Shot.damage, before the loss along the line) per stroke;
 *  Closed Circuit multiplies it. Then a chain named 'railgun+arc.spine' leaves the last enemy (also when that one
 *  died: the core starts it from where it stood) and jumps on to enemies outside the spine (ChainSpec.skip).
 *  makes 'chain': no spine from lightning. */
export const spine = defineMechanic({
  id: 'railgun+arc.spine',
  makes: 'chain',
  hooks: {
    land(ctx, L) {
      const n = L.hits.length;
      if (n < 2 || L.shot.delivery !== 'line') return;
      const share = pct(ctx.stat('arc.jumpShare'));
      const circuit = ctx.has('railgun+arc.circuit') ? 1 + pct(ctx.stat('railgun+arc.linkBonus')) * n : 1;
      const amount = L.shot.damage * share * circuit;
      const strokes = Math.max(1, count(ctx.stat('railgun+arc.strokes')));
      const back = ctx.has('railgun+arc.returnStroke');
      for (let s = 0; s < strokes; s++) {
        const rev = back && s % 2 === 1;                 // Return Stroke: out, back, out ...
        for (let i = 0; i < n; i++) {
          const k = rev ? n - 1 - i : i;
          const from = L.hits[i === 0 ? (rev ? n - 2 : 1) : (rev ? k + 1 : k - 1)];
          ctx.zap(from.x, from.y, L.hits[k], amount, s > 0 ? { delay: s * STROKE_GAP } : undefined);
        }
      }
      const skip: number[] = [];
      for (const e of L.hits) skip.push(e.id);
      ctx.chain(L.hits[n - 1], {
        name: 'railgun+arc.spine', amount: L.shot.damage * circuit, jumps: count(ctx.stat('arc.jumps')),
        range: units(ctx.stat('arc.jumpRange')), share, skip,
      });
    },
  },
});

/** Closed Circuit: "The spine deals {railgun+arc.linkBonus} more for each enemy in it." Switched on here; the spine
 *  reads it: its strokes and its jumps on x (1 + linkBonus x enemies in the spine). */
export const circuit = defineMechanic({ id: 'railgun+arc.circuit', hooks: {} });

/** Return Stroke: "The lightning runs the spine out and back: each enemy in it takes the spine damage
 *  {railgun+arc.strokes} times." The keystone adds a stroke (the sheet); the spine runs every second stroke
 *  backwards when this is on. */
export const returnStroke = defineMechanic({ id: 'railgun+arc.returnStroke', hooks: {} });

/** Ground Fault: "The spine discharges into the ground at the last enemy pierced: {railgun+arc.groundBurst} of the
 *  shot's damage per linked enemy, to every enemy within {arc.jumpRange}." On every spine (two or more enemies on
 *  one rail): an explosion at the last of them (cause 'explosion', the area effect of the core; it never sets off
 *  another), groundBurst % of the shot's damage times the enemies in the spine. */
export const groundFault = defineMechanic({
  id: 'railgun+arc.groundFault',
  makes: 'explosion',
  hooks: {
    land(ctx, L) {
      const n = L.hits.length;
      if (n < 2 || L.shot.delivery !== 'line') return;
      const last = L.hits[n - 1];
      ctx.explode(last.x, last.y, units(ctx.stat('arc.jumpRange')), L.shot.damage * pct(ctx.stat('railgun+arc.groundBurst')) * n);
    },
  },
});

interface LiveSt { lines: Map<number, { amount: number; ids: Set<number> }> }

/** Live Line: "The line stays electrified for {railgun+arc.liveTime}: an enemy that crosses it takes {arc.jumpShare}
 *  of the shot's damage once." Every rail of every shot leaves a line zone along it (from where the rail starts to
 *  the end of range, the rail's own width) for liveTime; an enemy inside it takes arc.jumpShare % of that shot's
 *  damage once per line (cause 'zone': no armour). The enemies the shot itself hit already took the spine and do not
 *  take the line. */
export const liveLine = defineMechanic<LiveSt>({
  id: 'railgun+arc.liveLine',
  makes: 'zone',
  state: () => ({ lines: new Map() }),
  hooks: {
    land(ctx, L) {
      if (L.shot.delivery !== 'line') return;
      const seconds = ctx.stat('railgun+arc.liveTime');
      if (!(seconds > 0)) return;
      const r = railOf(ctx, L.shot);
      roomForZone(ctx);
      const z = ctx.zone({ kind: 'live', look: 'railgun+arc.liveLine', x: r.x0, y: r.y0, x1: r.x1, y1: r.y1, r: LINE_W, seconds, every: 0.1 });
      const ids = new Set<number>();
      for (const e of L.hits) ids.add(e.id);
      ctx.state.lines.set(z.id, { amount: L.shot.damage * pct(ctx.stat('arc.jumpShare')), ids });
    },
    inZone(ctx, z: Zone, e) {
      const line = ctx.state.lines.get(z.id);
      if (!line || line.ids.has(e.id)) return;
      line.ids.add(e.id);
      ctx.damage(e, line.amount);
    },
    expire(ctx, thing) { ctx.state.lines.delete(thing.id); },
  },
});

export const ARC = [spine, circuit, liveLine, returnStroke, groundFault];

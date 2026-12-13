// arc+plasma, Plasma Bolts: "The last enemy of each chain is left standing in a field of plasma; longer chains, wider
// fields." 3 mechanics (the gateway, Field Chain, Disruptor Bolt). The fields are Plasma's LENT fields, laid with
// lendField() of mechanics/plasma/shared.ts (its owner's): {plasma.lendShare} of the hit a second for
// {plasma.lendTime}, x{plasma.lendShield} against shields whatever the tower's own (the Arc's x2), the stacking rule,
// paid by plasma.lend (the second weapon's damage), and at most one every {plasma.lendGuard} per tower (the guard
// stays: the end field is one field per bolt, as the general lent field). Only the bolt's own chain (arc.chain)
// leaves fields; discharges, arcs and sparks do not.
import type { Foe } from '../../contract';
import { defineMechanic, units } from '../../registry';
import { lendField } from '../plasma/shared';
import { CHAIN_BOLT } from './tags';

const END = 'arc+plasma.end';
const FIELD_CHAIN = 'arc+plasma.fieldChain';

/** An enemy the chain reached and where it stood when the jump reached it (an enemy the chain killed is gone by the
 *  chain's end: its field lies where it fell). */
interface OnChain { e: Foe; id: number; x: number; y: number }

/** Plasma Bolts (the gateway): "The last enemy of each chain is left standing in a plasma field of radius
 *  {arc+plasma.radius}, {arc+plasma.radiusPerJump} wider per jump made, for {plasma.lendTime} ..." At the end of each
 *  bolt's chain (ChainEnd: its last enemy, or the target itself when no jump was made), a lent field of the hit the
 *  chain carries (ChainEnd.amount), radius radius + radiusPerJump x jumps made. With Field Chain (a switch read here)
 *  the same bolt also leaves a field under every other enemy of the chain (its first target, every enemy a jump or a
 *  fork reached), radius {arc+plasma.radius}, at {arc+plasma.chainShare} of the end field's strength: laid with the
 *  end field (`free`: they are that bolt's one set of fields under the guard). Laid by this one mechanic so that
 *  the fields of a bolt are one set; fields beyond the core's zones per tower are dropped (and counted) by the core. */
export const end = defineMechanic<{ chain: OnChain[]; n: number }>({
  id: END,
  state: () => ({ chain: [], n: 0 }),
  hooks: {
    chain(ctx, spec) {
      if (spec.name !== CHAIN_BOLT) return;
      ctx.state.n = 0;
      if (spec.origin) note(ctx.state, spec.origin);
    },
    jump(ctx, j) { if (j.name === CHAIN_BOLT) note(ctx.state, j.to); },
    chainEnd(ctx, e) {
      if (e.name !== CHAIN_BOLT || !(e.amount > 0)) return;
      const x = e.x ?? e.last.x, y = e.y ?? e.last.y;
      const r = units(ctx.stat('arc+plasma.radius') + ctx.stat('arc+plasma.radiusPerJump') * e.jumps);
      const z = lendField(ctx, x, y, e.amount, { r, name: END });
      if (!z || !ctx.has(FIELD_CHAIN)) return;
      const share = ctx.stat('arc+plasma.chainShare') / 100;
      if (!(share > 0)) return;
      const st = ctx.state, small = units(ctx.stat('arc+plasma.radius'));
      if (st.n === 0 || st.chain[0].id !== e.first.id) { st.n = 0; note(st, e.first); }   // a chain this hook did not see begin
      for (let k = 0; k < st.n; k++) {
        const p = st.chain[k];
        if (p.id === e.last.id) continue;
        const alive = p.e.alive && p.e.id === p.id;
        lendField(ctx, alive ? p.e.x : p.x, alive ? p.e.y : p.y, e.amount, { r: small, share, free: true, name: FIELD_CHAIN });
      }
    },
  },
});
function note(st: { chain: OnChain[]; n: number }, e: Foe): void {
  for (let k = 0; k < st.n; k++) if (st.chain[k].id === e.id) return;
  const p = st.chain[st.n] ?? (st.chain[st.n] = { e, id: e.id, x: e.x, y: e.y });
  p.e = e; p.id = e.id; p.x = e.x; p.y = e.y;
  st.n++;
}

/** Field Chain: "With each end field, every other enemy on the chain is left standing in a field of radius
 *  {arc+plasma.radius} at {arc+plasma.chainShare} of its strength." A switch: the gateway lays them (above). */
export const fieldChain = defineMechanic({ id: FIELD_CHAIN, hooks: {} });

/** Disruptor Bolt: "Jumps with no new enemy to reach return to the bolt's first target with {arc.chainShare} of the
 *  hit each, and each keeps its shield down {arc+plasma.returnDisrupt} longer ..." The bolt's spare jumps
 *  (ChainEnd.left) strike its first target from the chain's end (a zap each: cause 'chain'), and the first target is
 *  Disrupted for spare jumps x {arc+plasma.returnDisrupt} (ctx.disrupt: the longer wins). The synergy revokes Rebound,
 *  which spends the same spare jumps. Never at a hidden first target (nothing aims at one). */
export const disruptor = defineMechanic({
  id: 'arc+plasma.disruptor',
  makes: 'chain',
  again: 1,                                    // the bolt's own chain runs at depth 1; chains made by effects return nothing
  hooks: {
    chainEnd(ctx, e) {
      if (e.name !== CHAIN_BOLT || e.left < 1 || !e.first.alive || e.first.hidden) return;
      const dmg = e.amount * ctx.stat('arc.chainShare') / 100;
      const x = e.x ?? e.last.x, y = e.y ?? e.last.y;
      for (let k = 0; k < e.left; k++) ctx.zap(x, y, e.first, dmg);
      ctx.disrupt?.(e.first, e.left * ctx.stat('arc+plasma.returnDisrupt'));
    },
  },
});

export const PLASMA = [end, fieldChain, disruptor];

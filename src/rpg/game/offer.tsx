// A node's offer as the model gives it: what the next rank does, the tower's numbers before and after, what it
// switches on and off, what is in the way. Used by the quick-buy sheet (and the stand-in screens).
import type { JSX } from 'preact';
import type { NodeId, TowerBuild } from '../contract';
import { offer, treeOf } from '../model';
import { IcStar, pathNameOf } from './common';

export function OfferView({ b, id }: { b: TowerBuild; id: NodeId }): JSX.Element {
  const o = offer(b, id);
  const n = o.node;
  const path = n.path ? pathNameOf(treeOf(id), n.path) : null;
  // dps first and every line that changes; the unchanged core lines are left out to keep the sheet short
  const lines = o.lines.filter((l) => l.id === 'dps' || l.delta !== '');
  return (
    <div class="rg-offer">
      <div class="rg-offer-h">
        <b>{n.name}</b>
        <span>{path ? `${path} · ` : ''}rank {o.rankNow} → {Math.min(o.rankMax, o.rankNow + 1)} of {o.rankMax}</span>
      </div>
      <p class="rg-offer-t">{o.text}</p>
      {o.tradeoff && <p class="rg-offer-trade">Trade-off: {o.tradeoff}</p>}
      {o.gains.map((m) => <p key={m.id} class="rg-offer-gain">New: <b>{m.name}</b></p>)}
      {(o.loses ?? []).map((m) => <p key={m.id} class="rg-offer-lose">Loses: <b>{m.name}</b></p>)}
      <table class="rg-cmp">
        <tbody>
          {lines.map((l) => (
            <tr key={l.id} class={`is-${l.dir}`}>
              <th>{l.label}{l.conditional ? ' *' : ''}</th>
              <td>{l.before}</td>
              <td>{l.after}</td>
              <td class="rg-cmp-d">{l.delta ? <>{l.dir === 'up' ? '▲' : l.dir === 'down' ? '▼' : ''} {l.delta}</> : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {lines.some((l) => l.conditional) && <p class="rg-fine">* conditional: not on every attack, not in DPS</p>}
      {o.blockers.map((x) => <p key={x} class="rg-warn">{x}</p>)}
      <p class="rg-offer-pts"><IcStar size={13} /> Costs {o.cost} · {o.pointsFree} → {o.pointsAfter} points</p>
    </div>
  );
}

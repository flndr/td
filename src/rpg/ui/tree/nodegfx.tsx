// A node's drawing: frame (round, hexagon for keystones, diamond for gateways), glyph, rank and state badge.
// Used by the tree view and, larger, by the node sheet. State is shown by ring style and badge, not colour alone:
// maxed = double ring + check, owned = solid ring + tinted body, available = bright ring + cost,
// unaffordable = thin grey ring + hollow cost, locked = dashed ring + lock, excluded = dotted ring + slash + cross.
import type { JSX } from 'preact';
import type { NodeDef, NodeState } from '../../contract';
import { Glyph } from './glyph';
import type { Shape as ShapeId } from './layout';

export function NodeGfx(p: { def: NodeDef; shape: ShapeId; state: NodeState; rank: number; cost: number; showCost: boolean; selected?: boolean }): JSX.Element {
  const { def, shape, state } = p;
  const max = def.ranks.length;
  return (
    <span class="rt-gfx">
      <svg class="rt-ring" viewBox="-50 -50 100 100" aria-hidden="true">
        <Shape shape={shape} r={shape === 'hex' ? 47 : 45} cls="rt-halo" />
        {p.selected && <Shape shape={shape} r={shape === 'hex' ? 57 : 54} cls="rt-selring" />}
        <Shape shape={shape} r={shape === 'hex' ? 44 : 42} cls="rt-body" />
        {state === 'maxed' && <Shape shape={shape} r={shape === 'hex' ? 34 : 32} cls="rt-inner" />}
        {state === 'excluded' && <path class="rt-slash" d="M-32 32L32 -32" />}
      </svg>
      <span class="rt-ico"><Glyph id={def.glyph} /></span>
      {max > 1 && <span class="rt-rank">{p.rank}/{max}</span>}
      <Badge state={state} cost={p.cost} show={p.showCost} />
    </span>
  );
}

function Shape(p: { shape: ShapeId; r: number; cls: string }): JSX.Element {
  if (p.shape === 'round') return <circle class={p.cls} r={p.r} />;
  if (p.shape === 'hex') {
    const pts = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      return `${(Math.cos(a) * p.r).toFixed(1)},${(Math.sin(a) * p.r).toFixed(1)}`;
    }).join(' ');
    return <polygon class={p.cls} points={pts} />;
  }
  // gateway: a rounded square turned 45 degrees
  const h = p.r * 0.74;
  return <rect class={p.cls} x={-h} y={-h} width={h * 2} height={h * 2} rx={p.r * 0.2} transform="rotate(45)" />;
}

function Badge(p: { state: NodeState; cost: number; show: boolean }): JSX.Element | null {
  if (p.show) return <span class="rt-badge rt-b-cost"><StarIcon />{p.cost}</span>;
  if (p.state === 'maxed') return <span class="rt-badge rt-b-max" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>;
  if (p.state === 'locked') return <span class="rt-badge rt-b-lock" aria-hidden="true"><Glyph id="lock" /></span>;
  if (p.state === 'excluded') return <span class="rt-badge rt-b-ex" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" /></svg></span>;
  return null;
}

export function StarIcon(): JSX.Element {
  return <svg class="rt-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.6 6.4 19.8l1.3-6.2L3 9.3l6.3-.7z" /></svg>;
}

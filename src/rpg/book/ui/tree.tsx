// A tree drawn from its nodes' grid (col, row) and their `node` requirements as links. Static: tapping a node
// jumps to its entry in the list. The kind of a node shows in its shape, not only in colour.
import type { JSX } from 'preact';
import type { NodeDef, NodeKind, Req } from '../../contract';
import { anchor, codes, type TreeView } from '../derive';
import { jump } from '../state';

const PX = 62;
const PY = 84;
const PAD = 12;

export function shapePath(kind: NodeKind, x: number, y: number, s = 1): string {
  const poly = (n: number, r: number, rot: number): string => {
    const pts: string[] = [];
    for (let i = 0; i < n; i++) {
      const a = rot + (i * 2 * Math.PI) / n;
      pts.push(`${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`);
    }
    return `M${pts.join('L')}Z`;
  };
  switch (kind) {
    case 'attribute': { const r = 16 * s; return `M${x - r},${y}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`; }
    case 'mechanic': return poly(4, 21 * s, 0);
    case 'gateway': return poly(8, 21 * s, Math.PI / 8);
    case 'hybrid': { const r = 17 * s; const c = 6 * s; return `M${x - r + c},${y - r}H${x + r - c}Q${x + r},${y - r} ${x + r},${y - r + c}V${y + r - c}Q${x + r},${y + r} ${x + r - c},${y + r}H${x - r + c}Q${x - r},${y + r} ${x - r},${y + r - c}V${y - r + c}Q${x - r},${y - r} ${x - r + c},${y - r}Z`; }
    case 'keystone':
    case 'hybridKeystone': return poly(6, 29 * s, Math.PI / 6);
  }
}

/** A small icon of a node kind, for lists and legends. */
export function KindIcon({ kind, tone, size = 22 }: { kind: NodeKind; tone: 'p' | 's' | 'x'; size?: number }): JSX.Element {
  const big = kind === 'keystone' || kind === 'hybridKeystone';
  return (
    <svg class={`bk-kind t-${tone} k-${kind}`} width={size} height={size} viewBox="-32 -32 64 64" aria-hidden="true">
      <path d={shapePath(kind, 0, 0, big ? 0.95 : 1.25)} />
    </svg>
  );
}

const splitName = (s: string): string[] => {
  if (s.length <= 13) return [s];
  const words = s.split(' ');
  let best = [s];
  let diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const d = Math.abs(a.length - b.length);
    if (d < diff) { diff = d; best = [a, b]; }
  }
  return best;
};

const gateText = (n: NodeDef): string => {
  const bits: string[] = [];
  for (const r of n.requires ?? []) {
    if ('tree' in r && r.path) bits.push(`${r.points} pts`);
    else if ('level' in r) bits.push(`Lv ${r.level}`);
  }
  return bits.join(' · ');
};

export function TreeDiagram({ tree, tone, label }: { tree: TreeView; tone: 'p' | 's' | 'x'; label: string }): JSX.Element {
  const nodes = tree.nodes.filter((n) => Number.isFinite(n.col) && Number.isFinite(n.row));
  if (!nodes.length) return <div class="bk-pending">Nothing to draw yet.</div>;
  const code = codes(nodes);
  const cols = nodes.map((n) => n.col);
  const minC = tree.kind === 'p' ? 0 : Math.min(0, ...cols);
  const maxC = tree.kind === 'p' ? 5 : Math.max(Math.min(...cols) + 2, ...cols);
  const head = tree.paths.length ? 40 : 6;
  const maxR = Math.max(...nodes.map((n) => n.row));
  const cx = (n: NodeDef): number => PAD + PX / 2 + (n.col - minC) * PX;
  const cy = (n: NodeDef): number => head + 36 + n.row * PY;
  const width = PAD * 2 + (maxC - minC + 1) * PX;
  const lastBig = nodes.some((n) => n.row === maxR && (n.kind === 'keystone' || n.kind === 'hybridKeystone'));
  const height = head + 36 + maxR * PY + (lastBig ? 78 : 40);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links: JSX.Element[] = [];
  for (const n of nodes) for (const r of (n.requires ?? []) as Req[]) {
    if (!('node' in r)) continue;
    const f = byId.get(r.node);
    if (!f) continue;
    const x1 = cx(f), y1 = cy(f), x2 = cx(n), y2 = cy(n);
    const mid = y2 - PY / 2;
    const d = Math.abs(x1 - x2) < 1 ? `M${x1},${y1}V${y2}` : y2 > y1 ? `M${x1},${y1}V${Math.max(mid, y1)}H${x2}V${y2}` : `M${x1},${y1}H${x2}V${y2}`;
    links.push(<path key={`${f.id}>${n.id}`} d={d} class="bk-link" />);
  }
  const heads = tree.paths.map((p) => {
    const own = nodes.filter((n) => n.path === p.id);
    if (!own.length) return null;
    const x = own.reduce((a, n) => a + cx(n), 0) / own.length;
    const w = Math.min(PX * 2 - 8, 14 + p.name.length * 7.4);
    return (
      <g key={p.id} class="bk-phead">
        <rect x={x - w / 2} y={8} width={w} height={24} rx={5} />
        <text x={x} y={24.5} text-anchor="middle">{p.name}</text>
      </g>
    );
  });
  return (
    <div class={`bk-treebox t-${tone}`}>
      <svg class="bk-tree" viewBox={`0 0 ${width} ${height}`} style={{ maxWidth: `${Math.round(width * 1.18)}px` }} role="group" aria-label={label}>
        <g>{heads}</g>
        <g>{links}</g>
        {nodes.map((n) => {
          const x = cx(n), y = cy(n);
          const big = n.kind === 'keystone' || n.kind === 'hybridKeystone';
          const ranks = n.ranks?.length ?? 1;
          const name = big || n.kind === 'gateway' ? splitName(n.name) : [];
          const gate = big ? gateText(n) : '';
          return (
            <g key={n.id} class={`bk-tn k-${n.kind}`} role="button" tabIndex={0} aria-label={`${code.get(n.id)}: ${n.name}`}
              onClick={() => jump(anchor(n.id))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); jump(anchor(n.id)); } }}>
              <rect class="bk-thit" x={x - PX / 2 + 1} y={y - 34} width={PX - 2} height={big ? 70 : 66} />
              <path class="bk-shape" d={shapePath(n.kind, x, y)} />
              <text class="bk-code" x={x} y={y + 5} text-anchor="middle">{code.get(n.id)}</text>
              {ranks > 1 && !big ? Array.from({ length: ranks }, (_, i) => (
                <circle key={i} class="bk-pip" cx={x - (ranks - 1) * 4.5 + i * 9} cy={y + 29} r={2.8} />
              )) : null}
              {name.map((line, i) => (
                <text key={i} class="bk-kname" x={x} y={y + (big ? 46 : 38) + i * 14} text-anchor="middle">{line}</text>
              ))}
              {gate ? <text class="bk-kgate" x={x} y={y + 46 + name.length * 14} text-anchor="middle">{gate}</text> : null}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

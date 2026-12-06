// Small stand-ins for the tree agent's TreeView, NodeSheet and Glyph, used only until src/rpg/ui/tree/ exists
// (bridge.tsx). Same props; plain, but every state readable and every target 44 px.
import type { JSX } from 'preact';
import type { GlyphId, NodeState } from '../contract';
import { links, nodeState, offer, treeNodes } from '../model';
import { IcCheck, IcCross, IcLock, IcStar } from './icons';
import type { GlyphProps, NodeSheetProps, TreeViewProps } from './bridge';

const STATE_MARK: Record<NodeState, (() => JSX.Element) | null> = { maxed: () => <IcCheck size={12} />, owned: () => <IcCheck size={12} />, available: null, unaffordable: () => <IcStar size={11} />, locked: () => <IcLock size={12} />, excluded: () => <IcCross size={12} /> };
export const STATE_WORD: Record<NodeState, string> = {
  maxed: 'Maxed', owned: 'Owned', available: 'Available', unaffordable: 'Not enough points', locked: 'Locked', excluded: 'Excluded',
};

export function StandInGlyph({ id, size = 22 }: GlyphProps): JSX.Element {
  const letters = glyphLetters(id);
  return (
    <svg class="rp-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2L21 7V17L12 22L3 17V7Z" fill="none" stroke="currentColor" stroke-width="1.6" />
      <text x="12" y="15.5" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor">{letters}</text>
    </svg>
  );
}
function glyphLetters(id: GlyphId): string {
  return id.replace(/[^a-zA-Z]/g, '').slice(0, 2).replace(/^./, (c) => c.toUpperCase());
}

const COL_W = 58, ROW_H = 74, PAD = 30;

export function StandInTreeView({ build, tree, selected, onInspect }: TreeViewProps): JSX.Element {
  const nodes = treeNodes(tree);
  const pos = new Map(nodes.map((n) => [n.id, { x: PAD + n.col * COL_W, y: PAD + n.row * ROW_H }]));
  const w = PAD * 2 + 5 * COL_W;
  const h = PAD * 2 + Math.max(0, ...nodes.map((n) => n.row)) * ROW_H + 20;
  return (
    <div class="rp-sti" data-standin="TreeView">
      <div class="rp-sti-in" style={{ width: w + 'px', height: h + 'px' }}>
        <svg class="rp-sti-links" width={w} height={h} aria-hidden="true">
          {links(tree).map((l) => {
            const a = pos.get(l.from), b = pos.get(l.to);
            return a && b ? <line key={l.from + l.to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : null;
          })}
        </svg>
        {nodes.map((n) => {
          const p = pos.get(n.id)!;
          const st = nodeState(build, n.id);
          const r = build.ranks[n.id] ?? 0;
          return (
            <button key={n.id} type="button" class={`rp-sti-n is-${st}${selected === n.id ? ' is-sel' : ''}${n.kind.includes('eystone') ? ' is-key' : ''}`}
              style={{ left: p.x - 22 + 'px', top: p.y - 22 + 'px' }} onClick={() => onInspect(n.id)}
              aria-label={`${n.name}, ${STATE_WORD[st]}, rank ${r} of ${n.ranks.length}`}>
              <StandInGlyph id={n.glyph} size={20} />
              <span class="rp-sti-r">{r}/{n.ranks.length}</span>
              {STATE_MARK[st] && <span class="rp-sti-m">{STATE_MARK[st]!()}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function StandInNodeSheet({ build, nodeId, onBuy, onClose }: NodeSheetProps): JSX.Element {
  const o = offer(build, nodeId);
  return (
    <div class="rp-sheetwrap" data-standin="NodeSheet">
      <button type="button" class="rp-sheet-bg" aria-label="Close" onClick={onClose} />
      <section class="rp-sheet" role="dialog" aria-label={o.node.name}>
        <header class="rp-sheet-h">
          <StandInGlyph id={o.node.glyph} size={34} />
          <div class="rp-sheet-t"><b>{o.node.name}</b><span>{STATE_WORD[o.state]} · rank {o.rankNow}/{o.rankMax}</span></div>
          <button type="button" class="rp-icon" aria-label="Close" onClick={onClose}><IcCross size={20} /></button>
        </header>
        <div class="rp-sheet-body">
          <p>{o.text}</p>
          {o.tradeoff && <p class="rp-trade"><b>Trade-off:</b> {o.tradeoff}</p>}
          <table class="rp-cmp">
            <tbody>
              {o.lines.map((l) => (
                <tr key={l.id} class={`is-${l.dir}`}><th>{l.label}{l.conditional ? ' *' : ''}</th><td>{l.before}</td><td>→ {l.after}</td><td>{l.delta || '—'}</td></tr>
              ))}
              <tr><th>Points</th><td>{o.pointsFree}</td><td>→ {o.pointsAfter}</td><td /></tr>
            </tbody>
          </table>
          {o.blockers.map((b) => <p key={b} class="rp-block"><IcLock size={14} /> {b}</p>)}
        </div>
        <footer class="rp-sheet-f">
          <button type="button" class="rp-btn rp-btn-gold rp-wide" disabled={!o.can} onClick={() => onBuy(nodeId)}>
            {o.state === 'maxed' ? 'Maxed' : <>Upgrade <span class="rp-cost">★ {o.cost}</span></>}
          </button>
        </footer>
      </section>
    </div>
  );
}

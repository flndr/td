// Pieces used in several chapters: a node as a book entry, a tree's node list by path, totals, chips.
import type { ComponentChildren, JSX } from 'preact';
import type { Mod, NodeDef, Req, WeaponId } from '../../contract';
import { KIND_LABEL, MECHS, RULES, anchor, codes, costText, mechText, modText, nodeCost, ordered, pathName, reqText, totals, treeOfId, wname, type TreeView } from '../derive';
import { KindIcon, TreeDiagram } from './tree';
import { jump } from '../state';

export const Chip = ({ tone, children }: { tone: 'p' | 's' | 'x' | 'muted' | 'warn' | 'ok' | 'owner' | 'new'; children: ComponentChildren }): JSX.Element => (
  <span class={`bk-chip c-${tone}`}>{children}</span>
);

export const Weapon = ({ id, tone }: { id: WeaponId; tone: 'p' | 's' }): JSX.Element => <span class={`bk-wn t-${tone}`}>{wname(id)}</span>;

export function Pending({ children }: { children: ComponentChildren }): JSX.Element {
  return <div class="bk-pending" role="note"><span class="bk-pending-dot" aria-hidden="true" />{children}</div>;
}

/** Requirements of a node, grouped by the tree they speak of, in plain words. */
export function Requirements({ n }: { n: NodeDef }): JSX.Element | null {
  const reqs = (n.requires ?? []) as Req[];
  if (!reqs.length) return null;
  const own = treeOfId(n.id);
  const groups = new Map<string, string[]>();
  for (const r of reqs) {
    const key = 'level' in r ? 'Level' : 'tree' in r ? (r.tree === own ? 'This tree' : r.tree) : (treeOfId(r.node) === own ? 'This tree' : treeOfId(r.node));
    groups.set(key, [...(groups.get(key) ?? []), reqText(r)]);
  }
  const tone = (k: string): string => (k.startsWith('p:') ? 'p' : k.startsWith('s:') ? 's' : k.startsWith('x:') ? 'x' : 'muted');
  return (
    <div class="bk-reqs">
      <span class="bk-lbl">Needs</span>
      <ul>
        {[...groups.entries()].flatMap(([k, list]) => list.map((t, i) => <li key={k + i} class={`r-${tone(k)}`}>{t}</li>))}
      </ul>
    </div>
  );
}

export function Mechanics({ ids, title = 'Switches on', mods }: { ids: string[] | undefined; title?: string; mods?: Mod[] }): JSX.Element | null {
  if (!ids?.length) return null;
  return (
    <div class="bk-mechs">
      <span class="bk-lbl">{title}</span>
      {ids.map((id) => {
        const m = MECHS.get(id);
        return (
          <p key={id} class="bk-mech">
            <b>{m?.name ?? id}</b>{m ? <> — {mechText(m, mods)}</> : <em class="bk-bad"> (not declared in the data)</em>}
          </p>
        );
      })}
    </div>
  );
}

export function NodeCard({ n, code, tone }: { n: NodeDef; code?: string; tone: 'p' | 's' | 'x' }): JSX.Element {
  const big = n.kind === 'keystone' || n.kind === 'hybridKeystone';
  const ranks = n.ranks ?? [];
  const cost = n.cost ?? [];
  return (
    <article id={anchor(n.id)} class={`bk-node t-${tone} k-${n.kind}${big ? ' is-big' : ''}`}>
      <header class="bk-node-h">
        <span class="bk-node-ic"><KindIcon kind={n.kind} tone={tone} size={big ? 34 : 26} />{code ? <i>{code}</i> : null}</span>
        <div class="bk-node-t">
          <h4>{n.name}</h4>
          <p class="bk-node-meta">
            <span>{KIND_LABEL[n.kind] ?? n.kind}</span>
            <span>{ranks.length} {ranks.length === 1 ? 'rank' : 'ranks'}</span>
            <span>{costText(cost)}</span>
            {ranks.length > 1 ? <span>{nodeCost(n)} in all</span> : null}
          </p>
        </div>
      </header>
      {ranks.length === 1 ? (
        <p class="bk-rank1">{ranks[0]?.text}</p>
      ) : (
        <ol class="bk-ranks">
          {ranks.map((r, i) => (
            <li key={i}><span class="bk-rk">Rank {i + 1}</span><span>{r?.text}</span></li>
          ))}
        </ol>
      )}
      <Requirements n={n} />
      <Mechanics ids={n.grants} mods={n.ranks?.[0]?.mods} />
      {n.tradeoff ? <div class="bk-trade"><span class="bk-lbl">Trade-off</span><p>{n.tradeoff}</p></div> : big ? <div class="bk-trade is-missing"><span class="bk-lbl">Trade-off</span><p>None written.</p></div> : null}
      {n.exclusive ? <p class="bk-excl">Excludes every other node of its group ({n.exclusive.split('/').pop()}).</p> : null}
      <NumbersLine n={n} />
    </article>
  );
}

/** The modifiers as data, in small type, so text and numbers can be compared. */
function NumbersLine({ n }: { n: NodeDef }): JSX.Element | null {
  const ranks = n.ranks ?? [];
  const last = ranks[ranks.length - 1];
  if (!last?.mods?.length) return null;
  return <p class="bk-nums"><span class="bk-lbl">Numbers{ranks.length > 1 ? ' at last rank' : ''}</span>{last.mods.map(modText).join(' · ')}</p>;
}

export function TotalsBox({ tree, tone }: { tree: TreeView; tone: 'p' | 's' | 'x' }): JSX.Element {
  const t = totals(tree);
  const cap = RULES.levelCap * RULES.pointsPerLevel;
  return (
    <div class={`bk-totals t-${tone}`}>
      <table>
        <tbody>
          {t.byPath.map((p) => (
            <tr key={p.id}><th>{p.name}</th><td>{p.nodes} nodes</td><td class="n">{p.points}</td><td class="n">{p.keystone ? `+${p.keystone}` : ''}</td></tr>
          ))}
          {t.shared ? <tr><th>Shared</th><td /><td class="n">{t.shared}</td><td /></tr> : null}
          <tr class="is-sum"><th>Whole tree</th><td>{t.keystones.length ? `${t.keystones.length} keystone${t.keystones.length > 1 ? 's' : ''}` : ''}</td><td class="n" colSpan={2}>{t.all}</td></tr>
          <tr class="is-sum"><th>One tower can own</th><td>one keystone</td><td class="n" colSpan={2}>{t.reachable}</td></tr>
        </tbody>
      </table>
      <p class="bk-small">Points per path: ordinary nodes, then <b>+</b> its keystone. A tower has {cap} points at level {RULES.levelCap}{tree.kind === 'p' ? ` (the root is free)` : ''}. {tree.kind === 'p' ? (t.reachable > cap ? `Even a pure specialist can buy ${Math.round((cap / t.reachable) * 100)}% of what this tree offers one tower.` : `A specialist could buy everything one tower can own here: the tree does not force a choice.`) : ''}</p>
    </div>
  );
}

/** A tree's nodes by path: root and shared nodes first, then each path, keystones last in their path. */
export function NodeList({ tree, tone, treeAnchor }: { tree: TreeView; tone: 'p' | 's' | 'x'; treeAnchor?: string }): JSX.Element {
  const code = codes(tree.nodes);
  const all = ordered(tree.nodes);
  const ids = new Set(tree.paths.map((p) => p.id));
  const loose = all.filter((n) => !n.path || !ids.has(n.path));
  return (
    <div class="bk-nodelist">
      {loose.length ? (
        <section class="bk-pathsec">
          <h4 class="bk-pathh">{tree.kind === 'p' ? 'Root' : tree.kind === 's' ? 'Gateway and shared' : 'Nodes'}</h4>
          {loose.map((n) => <NodeCard key={n.id} n={n} code={code.get(n.id)} tone={tone} />)}
        </section>
      ) : null}
      {tree.paths.map((p) => {
        const own = all.filter((n) => n.path === p.id);
        const pts = own.filter((n) => n.kind !== 'keystone').reduce((a, n) => a + nodeCost(n), 0);
        return (
          <section key={p.id} class="bk-pathsec">
            <h4 class="bk-pathh"><span class="bk-pathh-t">{pathName(tree.id, p.id)} <span>{own.length} nodes · {pts} points{own.some((n) => n.kind === 'keystone') ? ' + keystone' : ''}</span></span>{treeAnchor ? <button class="bk-up" onClick={() => jump(treeAnchor)} aria-label="Back to the drawn tree">Tree ↑</button> : null}</h4>
            {own.length ? own.map((n) => <NodeCard key={n.id} n={n} code={code.get(n.id)} tone={tone} />) : <Pending>No nodes in this path yet.</Pending>}
          </section>
        );
      })}
    </div>
  );
}

/** Tree drawn and listed: side by side on a wide screen, one after the other on a phone. */
export function TreeAndList({ tree, tone, label }: { tree: TreeView; tone: 'p' | 's' | 'x'; label: string }): JSX.Element {
  return (
    <div class="bk-tl">
      <div class="bk-tl-tree" id={`draw-${tree.id.replace(/[^a-z0-9]+/gi, '-')}`}>
        <TreeDiagram tree={tree} tone={tone} label={label} />
        <Legend tone={tone} />
        <TotalsBox tree={tree} tone={tone} />
      </div>
      <div class="bk-tl-list"><NodeList tree={tree} tone={tone} treeAnchor={`draw-${tree.id.replace(/[^a-z0-9]+/gi, '-')}`} /></div>
    </div>
  );
}

export function Legend({ tone }: { tone: 'p' | 's' | 'x' }): JSX.Element {
  const kinds = tone === 'p' ? (['attribute', 'mechanic', 'keystone'] as const) : tone === 's' ? (['gateway', 'attribute', 'mechanic', 'keystone'] as const) : (['hybrid', 'hybridKeystone'] as const);
  return (
    <p class="bk-legend">
      {kinds.map((k) => <span key={k}><KindIcon kind={k} tone={tone} size={18} />{KIND_LABEL[k]}</span>)}
      <span><svg width="22" height="10" aria-hidden="true"><circle cx="4" cy="5" r="2.6" class="bk-pip-l" /><circle cx="11" cy="5" r="2.6" class="bk-pip-l" /><circle cx="18" cy="5" r="2.6" class="bk-pip-l" /></svg>ranks</span>
      <span class="bk-legend-tip">Tap a node to read it.</span>
    </p>
  );
}

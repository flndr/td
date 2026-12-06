// The mastery tree as one SVG, driven by props only: lanes as conduits, core nodes as big sockets on the spine, tier
// nodes on three branches, synergies as hexagonal couplings on the seam between two lanes. Geometry comes from
// layout.ts (two arrangements of the same graph); what a node's state is comes from the model through
// nodeStatuses(). No store: the host says which machine, which node is selected and what a tap does.
import type { JSX } from 'preact';
import { useRef, useState } from 'preact/hooks';
import type { NodeId } from './contract';
import { MASTERY_RULES } from './data/rules';
import { LaneGlyph, LockI, PathGlyph } from './glyphs';
import { NAME_LINE, NAME_SIZE, TAB, layoutTree, railPath, type LayoutOptions, type Mode, type NodeGeo, type TreeLayout } from './layout';
import { TREE, canBuy, coreCount, cost, nodeLabel, numeral, pointsSpent, reasonText, type BuyCheck, type MachineBuild, type TreeNode } from './model';

export const pts = (n: number): string => (n === 1 ? '1 point' : `${n} points`);

// ---------- node states ----------
export type NodeState = 'owned' | 'buy' | 'locked';
export interface NodeStatus {
  state: NodeState;
  /** Locked only for lack of points: everything it needs is there. */
  near: boolean;
  /** Its column belongs to a world age that is not reached. */
  aged: boolean;
  check: BuyCheck;
}
/** The state of every node of the tree for one machine. */
export function nodeStatuses(b: MachineBuild): Map<string, NodeStatus> {
  const out = new Map<string, NodeStatus>();
  for (const n of TREE.list) {
    const check = canBuy(b, n.id);
    const isOwned = b.nodes.includes(n.id);
    const state: NodeState = isOwned ? 'owned' : check.ok ? 'buy' : 'locked';
    const near = state === 'locked' && check.reasons.every((r) => r.kind === 'points');
    out.set(n.id, { state, near, aged: n.age > b.worldAge, check });
  }
  return out;
}

// ---------- layouts ----------
const layouts = new Map<string, TreeLayout>();
/** The tree's geometry, cached: 'bands' for a machine's own tree and the phone, 'columns' for the wall chart. */
export function getLayout(mode: Mode, opts: LayoutOptions = {}): TreeLayout {
  const key = `${mode}:${opts.machine ? 'm' : ''}${opts.names ? 'n' : ''}:${(opts.lanes ?? []).join(',')}`;
  let L = layouts.get(key);
  if (!L) { L = layoutTree(TREE, mode, opts); layouts.set(key, L); }
  return L;
}

const AGE_OF_GRADE = MASTERY_RULES.gradeAge;
/** Runs of neighbouring grades that open in the same world age. */
export const AGE_GROUPS: { age: number; from: number; to: number }[] = (() => {
  const out: { age: number; from: number; to: number }[] = [];
  AGE_OF_GRADE.forEach((a, g) => {
    const last = out[out.length - 1];
    if (last && last.age === a) last.to = g; else out.push({ age: a, from: g, to: g });
  });
  return out;
})();

function hexHalves(r: number, flat: boolean): [string, string] {
  const h = r * 0.866, q = r / 2;
  const f = (n: number): string => String(Math.round(n * 10) / 10);
  return flat
    ? [`M${f(-r)} 0L${f(-q)} ${f(-h)}L${f(q)} ${f(-h)}L${f(r)} 0Z`, `M${f(r)} 0L${f(q)} ${f(h)}L${f(-q)} ${f(h)}L${f(-r)} 0Z`]
    : [`M0 ${f(-r)}L${f(-h)} ${f(-q)}L${f(-h)} ${f(q)}L0 ${f(r)}Z`, `M0 ${f(-r)}L${f(h)} ${f(-q)}L${f(h)} ${f(q)}L0 ${f(r)}Z`];
}

function stateWords(n: TreeNode, st: NodeStatus, b: MachineBuild): string {
  if (st.state === 'owned') return 'Installed';
  if (st.state === 'buy') return `Can be bought for ${pts(cost(b, n.id))}`;
  return 'Locked: ' + st.check.reasons.map((r) => reasonText(r)).join('. ');
}

/** Approximate width of a label in Chakra Petch 600 at `size` px (the font may not be loaded when this runs). */
const textWidth = (s: string, size: number): number => s.length * size * 0.56;

/** A name on at most two lines, broken at the space that keeps the longer line shortest. */
export function nameLines(name: string, oneLine = 10): string[] {
  const words = name.trim().split(/\s+/);
  if (words.length < 2 || name.length <= oneLine) return [name];
  let best = [name], bestLen = name.length;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const len = Math.max(a.length, b.length);
    if (len < bestLen) { best = [a, b]; bestLen = len; }
  }
  return best;
}

function NodeView({ n, g, st, mode, hit, sel, onRoute, isFresh, isNext, price, b, swap, onTap, onHover }: {
  n: TreeNode; g: NodeGeo; st: NodeStatus; mode: Mode; hit: number; sel: boolean; onRoute: boolean; isFresh: boolean; isNext: boolean; price: number;
  b: MachineBuild; /** A combination node whose second lane is drawn above it. */ swap: boolean;
  onTap: (id: NodeId) => void; onHover: ((id: NodeId | null) => void) | null;
}): JSX.Element {
  const lane = TREE.lane[n.lane];
  const r = g.r;
  const big = mode === 'bands';
  const cls = `mt-nd mt-nd-${n.kind} is-${st.state}` + (st.near ? ' is-near' : '') + (sel ? ' is-sel' : '') + (onRoute ? ' is-route' : '') + (isFresh ? ' is-fresh' : '')
    + (isNext ? ' is-next' : '') + (n.kind === 'tier' && n.last ? ' is-cap' : '');
  const style: Record<string, string> = { '--c': lane.colour };
  if (n.kind === 'synergy') {
    style['--c'] = swap ? TREE.lane[n.laneB].colour : lane.colour;
    style['--c2'] = swap ? lane.colour : TREE.lane[n.laneB].colour;
  }
  const half = Math.max(hit, r * 2 + 6) / 2;
  let inner: JSX.Element;
  if (n.kind === 'core') {
    inner = (
      <>
        <circle class="mt-nd-body" r={r} />
        <circle class="mt-nd-in" r={r - (big ? 5 : 4)} />
        <text class="mt-nd-num" y={big ? 5.2 : 4.6} font-size={big ? 15 : 13}>{numeral(n.grade)}</text>
      </>
    );
  } else if (n.kind === 'tier') {
    const s = big ? 19 : 16;
    inner = (
      <>
        {n.last && <circle class="mt-nd-capring" r={r + (big ? 3.4 : 3)} />}
        <circle class="mt-nd-body" r={r} />
        <g class="mt-nd-glyph" transform={`translate(${-s / 2} ${-s / 2})`}><PathGlyph id={n.pathId} size={s} /></g>
      </>
    );
  } else {
    const [a, z] = hexHalves(r, big);
    inner = (
      <>
        <path class="mt-nd-body mt-nd-ha" d={a} />
        <path class="mt-nd-body mt-nd-hb" d={z} />
        <text class="mt-nd-num" y={big ? 3.8 : 3.5} font-size={big ? 10.5 : 10}>{numeral(n.rank - 1)}</text>
      </>
    );
  }
  const br = big ? 7.5 : 6.4;
  const bo = r * 0.74 + (n.kind === 'core' ? 1 : 0);
  const lines = g.name ? nameLines(n.name, g.name.max > 60 ? 13 : 10) : null;
  return (
    <g class={cls} style={style} transform={`translate(${g.x} ${g.y})`} role="button" tabIndex={0} data-id={n.id}
      aria-label={`${nodeLabel(n.id)}${n.kind === 'core' ? ', ' + n.name : ''}, ${lane.title}. ${stateWords(n, st, b)}`}
      onClick={(e) => { e.stopPropagation(); onTap(n.id); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(n.id); } }}
      onMouseEnter={onHover ? () => onHover(n.id) : undefined}
      onMouseLeave={onHover ? () => onHover(null) : undefined}>
      <rect class="mt-nd-hit" x={-half} y={-half} width={half * 2} height={half * 2} />
      <circle class="mt-nd-halo" r={r + (big ? 5 : 4)} />
      {onRoute && <circle class="mt-nd-routering" r={r + (big ? 5 : 4.5)} />}
      {isNext && <circle class="mt-nd-nextring" r={r + (big ? 6.5 : 5.5)} />}
      {inner}
      {/* the frame of the selected node, under the name so the name stays readable */}
      {sel && (() => {
        const k = r + (big ? 8 : 7), t = big ? 7 : 6;
        return <path class="mt-nd-sel" d={`M${-k} ${-k + t}V${-k}H${-k + t}M${k - t} ${-k}H${k}V${-k + t}M${k} ${k - t}V${k}H${k - t}M${-k + t} ${k}H${-k}V${k - t}`} />;
      })()}
      {lines && g.name && lines.map((t, i) => (
        <text key={i} class="mt-nm" x={g.name!.dx} text-anchor={g.name!.anchor}
          y={g.name!.dy + (g.name!.up ? -(lines.length - 1 - i) * NAME_LINE : i * NAME_LINE)}
          textLength={textWidth(t, n.kind === 'synergy' ? NAME_SIZE + 0.5 : NAME_SIZE) > g.name!.max ? g.name!.max : undefined} lengthAdjust="spacingAndGlyphs">{t}</text>
      ))}
      {st.state === 'buy' && (
        <g class="mt-nd-badge" transform={`translate(${bo} ${-bo})`}>
          <circle r={br} />
          <text y={big ? 3.3 : 2.9} font-size={big ? 9.5 : 8.4}>{price}</text>
        </g>
      )}
    </g>
  );
}

export interface TreeViewProps {
  build: MachineBuild;
  statuses: ReadonlyMap<string, NodeStatus>;
  /** What to draw and where: getLayout('bands', { lanes, machine: true, names: true }) for a machine's own tree,
   *  getLayout('bands') or getLayout('columns') for all eight lanes. */
  layout: TreeLayout;
  selected: NodeId | null;
  /** Nodes on the way to the selected locked node. */
  route: ReadonlySet<string>;
  /** Nodes bought a moment ago: their socket and links play their short motion. */
  fresh: ReadonlySet<string>;
  /** The followed build's next node, marked in the tree. */
  next?: NodeId | null;
  onTap: (id: NodeId) => void;
  /** A tap on the drawing where no node is. */
  onBackground?: () => void;
}

export function TreeView({ build: b, statuses: st, layout: L, selected: sel, route, fresh: fr, next, onTap, onBackground }: TreeViewProps): JSX.Element {
  const mode = L.mode;
  const bands = mode === 'bands';
  const own = (id: string): boolean => st.get(id)?.state === 'owned';
  const F = L.fusion;
  const fusedOn = !!F && own(TREE.lane[F.first].core[0].id) && own(TREE.lane[F.second].core[0].id);
  const spentLanes = pointsSpent(b).lanes;
  const svgRef = useRef<SVGSVGElement>(null);
  const [hovered, setHovered] = useState<NodeId | null>(null);
  const hover = bands ? null : (id: NodeId | null): void => { setHovered(id && id !== sel ? id : null); };

  const lit: JSX.Element[] = [];
  const dim: JSX.Element[] = [];
  const hot: JSX.Element[] = [];
  for (const k of L.links) {
    const a = own(k.from), z = own(k.to);
    const colour = TREE.lane[k.lane].colour;
    const isRoute = route.has(k.to) && (route.has(k.from) || a);
    if (a && z) {
      const isFresh = fr.has(k.to) || fr.has(k.from);
      const d = k.kind === 'rail' ? railPath(L, k, own) : k.d;
      lit.push(<path key={k.key + 'g'} class={`mt-lk-glow mt-lk-${k.kind}`} d={d} style={{ '--c': colour }} />);
      lit.push(<path key={k.key} class={`mt-lk mt-lk-${k.kind} is-lit` + (isFresh ? ' is-fresh' : '')} d={d} style={{ '--c': colour }} pathLength={isFresh ? 1 : undefined} />);
    } else if (isRoute) {
      hot.push(<path key={k.key} class={`mt-lk mt-lk-${k.kind} is-route`} d={k.kind === 'rail' ? railPath(L, k, (id) => own(id) || route.has(id)) : k.d} />);
    } else if (a && st.get(k.to)?.state === 'buy') {
      dim.push(<path key={k.key} class={`mt-lk mt-lk-${k.kind} is-next`} d={k.kind === 'rail' ? railPath(L, k, own) : k.d} style={{ '--c': colour }} />);
    } else {
      dim.push(<path key={k.key} class={`mt-lk mt-lk-${k.kind}`} d={k.d} />);
    }
  }
  const ca = F ? TREE.lane[F.first].colour : '', cb = F ? TREE.lane[F.second].colour : '';
  const pairLines = F?.name ? nameLines(F.pair.name, 11) : [];

  return (
    <div class={`mt-tr mt-tr-${mode}`} style={{ '--tr-w': String(L.w), '--tr-h': String(L.h) }}>
      <svg ref={svgRef} class="mt-tr-svg" viewBox={`0 0 ${L.w} ${L.h}`} role="group" aria-label="Mastery tree" onClick={() => { setHovered(null); onBackground?.(); }}>
        <defs>
          <pattern id="mt-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="rgba(4,7,13,0.42)" />
            <path d="M0 0V7" stroke="rgba(170,185,220,0.09)" stroke-width="1.4" />
          </pattern>
          {F && (
            <linearGradient id="mt-fuse" gradientUnits="userSpaceOnUse" x1="0" y1={F.conduit.y1 - 7} x2="0" y2={F.conduit.y1 + 7}>
              <stop offset="0" stop-color={ca} /><stop offset="0.42" stop-color={ca} /><stop offset="0.58" stop-color={cb} /><stop offset="1" stop-color={cb} />
            </linearGradient>
          )}
          {F && (
            <linearGradient id="mt-fuse-plate" gradientUnits="userSpaceOnUse" x1="0" y1={F.y} x2="0" y2={F.y + F.h}>
              <stop offset="0" stop-color={ca} /><stop offset="1" stop-color={cb} />
            </linearGradient>
          )}
        </defs>

        {L.lanes.map((lg) => {
          const lane = TREE.lane[lg.id];
          const on = own(lane.core[0].id);
          return (
            <g key={lg.id} data-lane={lg.id} class={'mt-ln' + (on ? ' is-on' : '')} style={{ '--c': lane.colour }}>
              <rect class="mt-ln-plate" x={lg.x} y={lg.y} width={lg.w} height={lg.h} rx={bands ? 9 : 10} />
              {bands
                ? <path class="mt-ln-tab" d={`M${lg.x + TAB} ${lg.y}H${lg.x + 9}A9 9 0 0 0 ${lg.x} ${lg.y + 9}V${lg.y + lg.h - 9}A9 9 0 0 0 ${lg.x + 9} ${lg.y + lg.h}H${lg.x + TAB}Z`} />
                : <rect class="mt-ln-edge" x={lg.x + 10} y={lg.y} width={lg.w - 20} height="3" rx="1.5" />}
              <path class="mt-sp-case" d={`M${lg.spine.x1} ${lg.spine.y1}L${lg.spine.x2} ${lg.spine.y2}`} />
              <path class="mt-sp-bore" d={`M${lg.spine.x1} ${lg.spine.y1}L${lg.spine.x2} ${lg.spine.y2}`} />
            </g>
          );
        })}

        {/* the combination lane: the two conduits fused into one, the pair's nodes on it */}
        {F && (
          <g data-lane="fusion" class={'mt-fu' + (fusedOn ? ' is-on' : '')} style={{ '--c': ca, '--c2': cb }}>
            <rect class="mt-fu-plate" x={F.x} y={F.y} width={F.w} height={F.h} rx="9" />
            <path class="mt-fu-tab-a" d={`M${F.x + TAB} ${F.y}H${F.x + 9}A9 9 0 0 0 ${F.x} ${F.y + 9}V${F.y + F.h / 2}H${F.x + TAB}Z`} />
            <path class="mt-fu-tab-b" d={`M${F.x + TAB} ${F.y + F.h}H${F.x + 9}A9 9 0 0 1 ${F.x} ${F.y + F.h - 9}V${F.y + F.h / 2}H${F.x + TAB}Z`} />
            <path class="mt-fu-case" d={`M${F.conduit.x1} ${F.conduit.y1}L${F.conduit.x2} ${F.conduit.y2}`} />
            <path class="mt-fu-bore" d={`M${F.conduit.x1} ${F.conduit.y1}L${F.conduit.x2} ${F.conduit.y2}`} />
            {fusedOn && <path class="mt-fu-flow" d={`M${F.conduit.x1} ${F.conduit.y1}L${F.conduit.x2} ${F.conduit.y2}`} />}
          </g>
        )}

        {dim}
        {lit}
        {hot}

        {/* columns of a world age the world has not reached */}
        {L.grades.filter((g) => AGE_OF_GRADE[g.grade] > b.worldAge).map((g) => (
          bands
            ? <rect key={g.grade} class="mt-tr-aged" x={Math.max(g.a, TAB)} y={0} width={g.b - Math.max(g.a, TAB)} height={L.h} />
            : <rect key={g.grade} class="mt-tr-aged" x={L.across.a} y={g.a} width={L.w - L.across.a} height={g.b - g.a} />
        ))}

        {/* the wall chart: the grade numerals and the ages down the left edge */}
        {!bands && AGE_GROUPS.map((grp) => {
          const a = L.grades[grp.from].a, z = L.grades[grp.to].b;
          const locked = grp.age > b.worldAge;
          const name = (MASTERY_RULES.worldAges[grp.age]?.name ?? '').toUpperCase();
          return (
            <g key={grp.from} class={'mt-ax' + (locked ? ' is-locked' : '')}>
              <path class="mt-ax-brace" d={`M40 ${a + 6}H36V${z - 6}H40`} />
              <text class="mt-ax-age" transform={`translate(12 ${(a + z) / 2}) rotate(-90)`}
                textLength={textWidth(name, 10.5) * 1.3 > z - a - 16 ? z - a - 16 : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
              {L.grades.slice(grp.from, grp.to + 1).map((g) => <text key={g.grade} class="mt-ax-num" x={27} y={g.c + 4}>{numeral(g.grade)}</text>)}
            </g>
          );
        })}

        {L.lanes.map((lg) => {
          const lane = TREE.lane[lg.id];
          const grade = coreCount(b, lg.id);
          const title = lane.title.toUpperCase();
          return (
            <g key={lg.id} class={'mt-lh' + (grade ? ' is-on' : '')} style={{ '--c': lane.colour }}>
              {lg.title.rotate ? (
                <text class="mt-lh-tabtitle" transform={`translate(${lg.title.x + 3.6} ${lg.title.y}) rotate(-90)`}
                  textLength={textWidth(title, 10.5) * 1.2 > lg.h - 20 ? lg.h - 20 : undefined} lengthAdjust="spacingAndGlyphs">{title}</text>
              ) : (
                <>
                  <g class="mt-lh-glyph" transform={`translate(${lg.title.x - 24} ${lg.title.y - 15})`}><LaneGlyph id={lg.id} size={19} /></g>
                  <text class="mt-lh-title" x={lg.title.x} y={lg.title.y}>{title}</text>
                  {lg.note && <text class="mt-lh-note" x={lg.note.x} y={lg.note.y}>{grade ? `Core ${numeral(grade - 1)} · ${pts(spentLanes[lg.id])}` : `Install: ${pts(cost(b, lane.core[0].id))}`}</text>}
                </>
              )}
              {lg.paths.map((pl) => {
                const p = lane.paths.find((q) => q.id === pl.id)!;
                const has = p.tiers.some((t) => own(t.id));
                const size = bands ? 10 : 10.5;
                const squeeze = textWidth(p.name, size) > pl.max ? pl.max : undefined;
                return pl.rotate
                  ? <text key={pl.id} class={'mt-pl' + (has ? ' is-on' : '')} transform={`translate(${pl.x + 3.6} ${pl.y}) rotate(-90)`} textLength={squeeze} lengthAdjust="spacingAndGlyphs">{p.name}</text>
                  : <text key={pl.id} class={'mt-pl' + (has ? ' is-on' : '')} x={pl.x} y={pl.y + 3.5} textLength={squeeze} lengthAdjust="spacingAndGlyphs">{p.name}</text>;
              })}
            </g>
          );
        })}

        {F && (
          <g class={'mt-fu-text' + (fusedOn ? ' is-on' : '')}>
            <g class="mt-fu-glyph" transform={`translate(${F.x + 2} ${F.y + F.h / 2 - 14})`} style={{ color: ca }}><LaneGlyph id={F.first} size={11} /></g>
            <g class="mt-fu-glyph" transform={`translate(${F.x + 2} ${F.y + F.h / 2 + 3})`} style={{ color: cb }}><LaneGlyph id={F.second} size={11} /></g>
            {F.name && pairLines.map((t, i) => (
              <text key={i} class="mt-fu-name" x={F.name!.x} y={F.name!.y + i * 11}
                textLength={textWidth(t, 10.5) > F.name!.max ? F.name!.max : undefined} lengthAdjust="spacingAndGlyphs">{t}</text>
            ))}
          </g>
        )}

        {TREE.list.map((n) => {
          const s = st.get(n.id);
          const g = L.nodes[n.id];
          if (!s || !g) return null; // not part of this drawing (another lane, another pair)
          return (
            <NodeView key={n.id} n={n} g={g} st={s} mode={mode} hit={L.hit} sel={sel === n.id} b={b} swap={n.kind === 'synergy' && !!F && F.first === n.laneB}
              onTap={(id) => { setHovered(null); onTap(id); }} onHover={hover}
              onRoute={route.has(n.id) && sel !== n.id} isFresh={fr.has(n.id)} isNext={next === n.id && sel !== n.id} price={s.state === 'buy' ? cost(b, n.id) : 0} />
          );
        })}
      </svg>
      {!bands && hovered && <Tip id={hovered} svg={svgRef.current} layout={L} st={st.get(hovered)} b={b} />}
    </div>
  );
}

/** The short tooltip under the mouse (wide screens). */
function Tip({ id, svg, layout, st, b }: { id: NodeId; svg: SVGSVGElement | null; layout: TreeLayout; st: NodeStatus | undefined; b: MachineBuild }): JSX.Element | null {
  const n = TREE.nodes[id];
  const g = layout.nodes[id];
  if (!svg || !n || !g || !st) return null;
  const box = svg.getBoundingClientRect();
  const host = svg.parentElement?.getBoundingClientRect() ?? box;
  const k = box.width / layout.w;
  const x = box.left - host.left + g.x * k, y = box.top - host.top + g.y * k;
  const flip = x > box.width - 250;
  const below = y < 120;
  const lane = TREE.lane[n.lane];
  return (
    <div class={'mt-tip' + (flip ? ' is-flip' : '') + (below ? ' is-below' : '')} style={{ left: `${x}px`, top: `${y + (below ? g.r * k + 12 : -g.r * k - 12)}px`, '--c': lane.colour }}>
      <b>{n.name}</b>
      <span class="mt-tip-where">{nodeWhere(n)}</span>
      <span class="mt-tip-line">{n.line}</span>
      <span class={`mt-tip-state is-${st.state}`}>
        {st.state === 'owned' ? 'Installed' : st.state === 'buy' ? `Buy for ${pts(cost(b, id))}` : <><LockI size={12} /> {reasonText(st.check.reasons[0])}</>}
      </span>
    </div>
  );
}

/** Where a node sits, in words: "Gun · Core II", "Gun · Volley III", "Synergy I · Gun + Arc". */
export function nodeWhere(n: TreeNode): string {
  const lane = TREE.lane[n.lane];
  return n.kind === 'core' ? `${lane.title} · Core ${numeral(n.grade)}`
    : n.kind === 'tier' ? `${lane.title} · ${lane.paths[n.path].name} ${numeral(n.tier - 1)}`
      : `Synergy ${numeral(n.rank - 1)} · ${lane.title} + ${TREE.lane[n.laneB].title}`;
}

/** The whole tree as a thumbnail: one mark per node, lit where the build owns it. The shape of a build at a glance,
 *  and everything it leaves dark. */
export function MiniTree({ nodes, label }: { nodes: ReadonlySet<string>; label?: string }): JSX.Element {
  const dx = 5, dy = 5.6, laneW = dx * 4 + 5.5;
  const w = TREE.lanes.length * laneW - 2.5, h = dy * 6 + 0.4;
  return (
    <svg class="mt-mini" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label ?? 'The shape of this build in the tree'}>
      {TREE.lanes.map((l, i) => {
        const x0 = i * laneW;
        return (
          <g key={l.id} style={{ '--c': l.colour }}>
            {l.core.map((c) => <rect key={c.id} class={nodes.has(c.id) ? 'is-on' : ''} x={x0} y={c.column * dy} width={dx - 0.6} height={dy - 0.6} rx="1.3" />)}
            {l.paths.map((p) => p.tiers.map((t) => (
              <rect key={t.id} class={nodes.has(t.id) ? 'is-on' : ''} x={x0 + (p.ix + 1) * dx + 0.5} y={t.column * dy + 0.6} width={dx - 1.8} height={dy - 1.8} rx="1" />
            )))}
            {TREE.synergies.filter((s) => s.lane === l.id).map((s) => (
              <circle key={s.id} class={'mt-mini-syn' + (nodes.has(s.id) ? ' is-on' : '')} cx={x0 + 4 * dx + 2} cy={s.column * dy + 2.5} r="1.5" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}

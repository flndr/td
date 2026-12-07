// One skill tree, drawn from its nodes' col/row grid: pan by drag, zoom by pinch, wheel and buttons, "fit".
// (Round 4, by the app's author: the layout is made for the box so the tree opens whole with every node's name;
// zoom and fit sit in a strip under the tree; the last view per tree is kept by the caller; double tap fits.)
// A tap on a node only inspects it (onInspect); buying happens in the node sheet.
//
// Camera: the scale and offset live in three CSS custom properties on the root (--s, --tx, --ty), written in a
// requestAnimationFrame, so panning re-renders nothing. The link layer is one scaled SVG; nodes, tags and labels
// are positioned from the same variables but keep readable text and a touch area of at least 44 px at any zoom.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { NodeId, NodeState, TowerBuild, TreeId } from '../../contract';
import { links, nodeState, offer, pointsIn, treeNodes } from '../../model';
import { NodeGfx } from './nodegfx';
import { NAME_PX, NAME_PX_SMALL, layoutTree, reqHints, treeKind, type LNode, type Measure } from './layout';
import { safe, STATE_LABEL } from './util';
import './tree.css';

export interface TreeViewProps {
  build: TowerBuild;
  tree: TreeId;
  selected?: NodeId | null;
  onInspect: (id: NodeId) => void;
  /** Optional (added by the app's author): the last view of each tree, kept by the caller while its screen is
   *  open. The view is restored when the same tree is shown again in a box of the same size. */
  views?: Map<string, SavedView>;
  /** Optional: shown at the start of the control strip under the tree (for example the points left). */
  strip?: ComponentChildren;
}
export interface SavedView { s: number; tx: number; ty: number; w: number; h: number }

const MIN_S = 0.3;
const MAX_S = 2.6;
const DRAG_PX = 8;
const DOUBLE_MS = 320;

interface Cam { s: number; tx: number; ty: number }

export function TreeView(props: TreeViewProps): JSX.Element {
  const { build, tree, selected, onInspect, views, strip } = props;
  const defs = useMemo(() => safe(() => treeNodes(tree), []), [tree]);
  const vpRef = useRef<HTMLDivElement>(null);
  // the layout is made for the box: at zoom 1 the whole tree fills it (the fit view)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  // names are measured in the font they are drawn in; once the web font has loaded, the layout is made again
  const [fontsOk, setFontsOk] = useState(0);
  useEffect(() => {
    let live = true;
    document.fonts?.ready.then(() => { if (live) setFontsOk((n) => n + 1); }).catch(() => {});
    return () => { live = false; };
  }, []);
  const measure = useMemo(() => nameMeasure(vpRef.current), [fontsOk, box?.w]);
  const lay = useMemo(() => layoutTree(tree, defs, box ?? undefined, measure), [tree, defs, box?.w, box?.h, measure]);
  const edges = useMemo(() => safe(() => links(tree), []), [tree]);

  const rootRef = useRef<HTMLDivElement>(null);
  const cam = useRef<Cam>({ s: 1, tx: 0, ty: 0 });
  const dragged = useRef(false); // the current gesture is a drag, not a tap
  const raf = useRef(0);
  const anim = useRef(0);
  const layRef = useRef(lay);
  layRef.current = lay;
  const viewsRef = useRef(views);
  viewsRef.current = views;

  const size = (): { w: number; h: number } => {
    const vp = vpRef.current;
    return vp ? { w: vp.clientWidth, h: vp.clientHeight } : { w: 1, h: 1 };
  };
  const remember = (): void => {
    const { w, h } = size();
    viewsRef.current?.set(tree, { ...cam.current, w, h });
  };
  const write = (): void => {
    raf.current = 0;
    const el = rootRef.current;
    if (!el) return;
    const c = cam.current;
    el.style.setProperty('--s', c.s.toFixed(4));
    el.style.setProperty('--tx', c.tx.toFixed(2));
    el.style.setProperty('--ty', c.ty.toFixed(2));
  };
  const schedule = (): void => { if (!raf.current) raf.current = requestAnimationFrame(write); };

  /** The whole tree in the box (about zoom 1, since the layout is made for this box). */
  const wholeCam = (): Cam => {
    const { w, h } = size();
    const L = layRef.current;
    const bw = L.maxX - L.minX, bh = L.maxY - L.minY;
    const s = Math.max(MIN_S, Math.min(1, w / bw, h / bh));
    return { s, tx: (w - bw * s) / 2 - L.minX * s, ty: (h - bh * s) / 2 - L.minY * s };
  };
  const minScale = (): number => Math.min(MIN_S * 2, wholeCam().s * 0.8);

  /** Keep part of the tree on screen. */
  const clamp = (c: Cam): Cam => {
    const { w, h } = size();
    const L = layRef.current;
    const keep = 80;
    const s = Math.min(MAX_S, Math.max(minScale(), c.s));
    const left = L.minX * s, right = L.maxX * s, top = L.minY * s, bottom = L.maxY * s;
    const tx = Math.min(w - keep - left, Math.max(keep - right, c.tx));
    const ty = Math.min(h - keep - top, Math.max(keep - bottom, c.ty));
    return { s, tx, ty };
  };
  const set = (c: Cam): void => { cam.current = clamp(c); schedule(); remember(); };

  const tween = (to: Cam): void => {
    cancelAnimationFrame(anim.current);
    const from = { ...cam.current };
    const t0 = performance.now();
    const step = (t: number): void => {
      const k = Math.min(1, (t - t0) / 180);
      const e = 1 - Math.pow(1 - k, 3);
      cam.current = { s: from.s + (to.s - from.s) * e, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e };
      write();
      if (k < 1) anim.current = requestAnimationFrame(step); else remember();
    };
    anim.current = requestAnimationFrame(step);
  };

  const zoomAt = (factor: number, px: number, py: number, smooth = false): void => {
    const c = cam.current;
    const s = Math.min(MAX_S, Math.max(minScale(), c.s * factor));
    const wx = (px - c.tx) / c.s, wy = (py - c.ty) / c.s;
    const next = clamp({ s, tx: px - wx * s, ty: py - wy * s });
    if (smooth) tween(next); else set(next);
  };

  /** Back to the fit view: the whole tree. */
  const fit = (smooth: boolean): void => {
    const c = clamp(wholeCam());
    if (smooth) tween(c); else { cam.current = c; write(); remember(); }
  };

  // Measure the box; the layout follows its size.
  useLayoutEffect(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const measure = (): void => {
      const w = vp.clientWidth, h = vp.clientHeight;
      if (w > 0 && h > 0) setBox((b) => (b && Math.abs(b.w - w) < 1 && Math.abs(b.h - h) < 1 ? b : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  // Open on the player's last view of this tree (same box), else on the fit view.
  useLayoutEffect(() => {
    if (!box) return;
    const v = views?.get(tree);
    if (v && Math.abs(v.w - box.w) < 1 && Math.abs(v.h - box.h) < 1) { cam.current = { s: v.s, tx: v.tx, ty: v.ty }; write(); }
    else fit(false);
  }, [tree, lay]);

  // Pointer gestures: one finger or the mouse pans, two fingers pinch; the wheel zooms at the cursor; a double
  // tap on the background returns to the fit view.
  useEffect(() => {
    const vp = vpRef.current;
    if (!vp) return;
    const pts = new Map<number, { x: number; y: number }>();
    let start: { x: number; y: number; cam: Cam; dist: number; mx: number; my: number } | null = null;
    let moved = 0;
    let lastTap = 0;
    const local = (e: PointerEvent): { x: number; y: number } => {
      const r = vp.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const begin = (): void => {
      const list = [...pts.values()];
      const mx = list.reduce((a, p) => a + p.x, 0) / list.length;
      const my = list.reduce((a, p) => a + p.y, 0) / list.length;
      const dist = list.length > 1 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0;
      start = { x: mx, y: my, cam: { ...cam.current }, dist, mx, my };
    };
    const down = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      cancelAnimationFrame(anim.current);
      if (pts.size === 0) { dragged.current = false; moved = 0; }
      pts.set(e.pointerId, local(e));
      if (pts.size > 2) return;
      if (pts.size === 2) { dragged.current = true; capture(); }
      begin();
    };
    const capture = (): void => {
      for (const id of pts.keys()) { try { vp.setPointerCapture(id); } catch { /* already released */ } }
    };
    const move = (e: PointerEvent): void => {
      if (!pts.has(e.pointerId) || !start) return;
      const p = local(e);
      const prev = pts.get(e.pointerId)!;
      moved += Math.hypot(p.x - prev.x, p.y - prev.y);
      pts.set(e.pointerId, p);
      if (!dragged.current && moved < DRAG_PX) return;
      if (!dragged.current) { dragged.current = true; capture(); }
      e.preventDefault();
      const list = [...pts.values()].slice(0, 2);
      const mx = list.reduce((a, q) => a + q.x, 0) / list.length;
      const my = list.reduce((a, q) => a + q.y, 0) / list.length;
      const c0 = start.cam;
      let s = c0.s;
      if (list.length === 2 && start.dist > 0) {
        const dist = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
        s = Math.min(MAX_S, Math.max(minScale(), c0.s * (dist / start.dist)));
      }
      const wx = (start.mx - c0.tx) / c0.s, wy = (start.my - c0.ty) / c0.s;
      set({ s, tx: mx - wx * s, ty: my - wy * s });
    };
    const up = (e: PointerEvent): void => {
      if (!pts.delete(e.pointerId)) return;
      if (pts.size > 0) { begin(); return; }
      start = null;
      if (e.type !== 'pointerup' || dragged.current) return;
      const onNode = (e.target as Element | null)?.closest?.('.rt-node');
      const now = performance.now();
      if (!onNode && now - lastTap < DOUBLE_MS) { lastTap = 0; fit(true); } else lastTap = onNode ? 0 : now;
    };
    const wheel = (e: WheelEvent): void => {
      e.preventDefault();
      const r = vp.getBoundingClientRect();
      const dd = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(Math.exp(-dd * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
    };
    const stop = (e: Event): void => e.preventDefault();
    vp.addEventListener('pointerdown', down);
    vp.addEventListener('pointermove', move);
    vp.addEventListener('pointerup', up);
    vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', wheel, { passive: false });
    vp.addEventListener('touchmove', stop, { passive: false });
    vp.addEventListener('gesturestart', stop);
    vp.addEventListener('dragstart', stop);
    return () => {
      vp.removeEventListener('pointerdown', down);
      vp.removeEventListener('pointermove', move);
      vp.removeEventListener('pointerup', up);
      vp.removeEventListener('pointercancel', up);
      vp.removeEventListener('wheel', wheel);
      vp.removeEventListener('touchmove', stop);
      vp.removeEventListener('gesturestart', stop);
      vp.removeEventListener('dragstart', stop);
      cancelAnimationFrame(raf.current);
      cancelAnimationFrame(anim.current);
    };
  }, [tree]);

  const states = new Map<NodeId, NodeState>(lay.nodes.map((n) => [n.def.id, safe<NodeState>(() => nodeState(build, n.def.id), 'locked')]));
  const owned = (id: NodeId): boolean => (build.ranks[id] ?? 0) > 0;
  const kind = treeKind(tree);
  const have = (t: TreeId, p?: string): number => safe(() => pointsIn(build, t, p), 0);

  const center = (): { x: number; y: number } => { const { w, h } = size(); return { x: w / 2, y: h / 2 }; };

  return (
    <div ref={rootRef} class={`rt-tree rt-t-${kind}`} data-tree={tree}>
      <div ref={vpRef} class="rt-vp">
        {box && <>
        <svg class="rt-links" aria-hidden="true" width={1} height={1} overflow="visible">
          {edges.map((e) => {
            const a = lay.byId.get(e.from), b = lay.byId.get(e.to);
            if (!a || !b) return null;
            const lit = owned(e.from) && owned(e.to);
            const next = !lit && owned(e.from) && ['available', 'unaffordable'].includes(states.get(e.to) ?? '');
            const y2 = b.y - b.r;
            // from under the name of the node above when there is room, else from its rim
            const under = a.y + a.r + a.base + (lay.small && !owned(a.def.id) ? Math.min(2, reqHints(a.def.requires, have, build.level).filter((h) => !h.met).length) * 13 : 0);
            const y1 = under < y2 - 10 ? under : a.y + a.r;
            const my = (y1 + y2) / 2;
            const d = `M${a.x} ${y1}C${a.x} ${my} ${b.x} ${my} ${b.x} ${y2}`;
            return (
              <g key={`${e.from}>${e.to}`} class={lit ? 'rt-l-lit' : next ? 'rt-l-next' : 'rt-l-off'}>
                {lit && <path class="rt-l-glow" d={d} />}
                <path class="rt-l" d={d} />
              </g>
            );
          })}
        </svg>
        {lay.tags.map((t) => (
          <div key={t.path} class="rt-tag rt-pos" style={{ '--x': t.x, '--y': t.y }}>
            <span class="rt-tag-name">{t.name}</span>
            <span class="rt-tag-pts" aria-label={`${have(tree, t.path)} points spent`}>{have(tree, t.path)}</span>
          </div>
        ))}
        {lay.ors.map((o, i) => <div key={i} class="rt-or rt-pos" style={{ '--x': o.x, '--y': o.y }}>or</div>)}
        {lay.nodes.map((n) => (
          <div key={`l-${n.def.id}`} class={`rt-label rt-pos rt-lb-${states.get(n.def.id)} rt-l${n.lines}${n.smallType ? ' rt-ls' : ''}`} style={{ '--x': n.x + n.dx, '--y': n.y + n.r, '--w': n.lw }}>
            <span class="rt-label-name">{n.def.name}</span>
            {lay.small && !owned(n.def.id) && reqHints(n.def.requires, have, build.level).filter((h) => !h.met).slice(0, 2).map((h, i) => (
              <span key={i} class={`rt-hint${h.met ? ' rt-met' : ''}`}>{h.met ? '✓ ' : ''}{h.text}</span>
            ))}
          </div>
        ))}
        {lay.nodes.map((n) => (
          <NodeButton key={n.def.id} n={n} state={states.get(n.def.id) ?? 'locked'} build={build}
            selected={selected === n.def.id}
            onTap={() => { if (!dragged.current) onInspect(n.def.id); }} />
        ))}
        {!lay.nodes.length && <div class="rt-empty">No nodes in this tree yet.</div>}
        </>}
      </div>
      <div class="rt-strip">
        <div class="rt-strip-start">{strip}</div>
        <button type="button" class="rt-zbtn" aria-label="Zoom out" onClick={() => { const c = center(); zoomAt(1 / 1.35, c.x, c.y, true); }}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14" /></svg>
        </button>
        <button type="button" class="rt-zbtn" aria-label="Zoom in" onClick={() => { const c = center(); zoomAt(1.35, c.x, c.y, true); }}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h14M12 5v14" /></svg>
        </button>
        <button type="button" class="rt-zbtn" aria-label="Show the whole tree" onClick={() => fit(true)}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
        </button>
      </div>
    </div>
  );
}

function NodeButton(p: { n: LNode; state: NodeState; build: TowerBuild; selected: boolean; onTap: () => void }): JSX.Element {
  const { n, state, build, selected } = p;
  const def = n.def;
  const rank = build.ranks[def.id] ?? 0;
  const max = def.ranks.length;
  const nextCost = rank < max ? def.cost[rank] ?? 0 : 0;
  const canUp = state === 'owned' && safe(() => offer(build, def.id).can, false);
  const showCost = state === 'available' || state === 'unaffordable' || canUp;
  const label = `${def.name}. ${STATE_LABEL[state]}${max > 1 ? `, rank ${rank} of ${max}` : ''}${showCost ? `, costs ${nextCost} point${nextCost === 1 ? '' : 's'}` : ''}`;
  return (
    <button type="button" class={`rt-node rt-pos rt-s-${state} rt-sh-${n.shape}${selected ? ' rt-sel' : ''}${canUp ? ' rt-can' : ''}`}
      style={{ '--x': n.x, '--y': n.y, '--r': n.r }} data-node={def.id} data-state={state} aria-label={label}
      aria-pressed={selected} onClick={p.onTap}>
      <NodeGfx def={def} shape={n.shape} state={state} rank={rank} cost={nextCost} showCost={showCost} selected={selected} />
    </button>
  );
}

/** Width of a node name in the font the labels use (canvas; the label's weight and the two type sizes). */
function nameMeasure(el: HTMLElement | null): Measure | undefined {
  if (typeof document === 'undefined') return undefined;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return undefined;
  const family = el ? getComputedStyle(el).fontFamily : 'system-ui, sans-serif';
  const cache = new Map<string, number>();
  return (t, small) => {
    const k = (small ? 's' : 'b') + t;
    let w = cache.get(k);
    if (w === undefined) { ctx.font = `650 ${small ? NAME_PX_SMALL : NAME_PX}px ${family}`; w = ctx.measureText(t).width; cache.set(k, w); }
    return w;
  };
}

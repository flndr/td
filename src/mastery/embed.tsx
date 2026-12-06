// The machine screen as one component, driven entirely by props: no store, no URL, no timers of its own beyond
// its short motions. The game mounts it over the board for one machine; the preview page (preview.tsx) is a thin
// host around the same component with its own store.
//
//   <MachineScreen build={machine} version={tick} sheet={api.machineSheet(machine)} offer={(n) => api.nodeSheetOffer(machine, n)}
//                  onBuy={(n) => api.buyNode(machine, n)} onRefund={(n) => api.refundNode(machine, n)} onClose={close} ... />
//
// It asks one thing of its host: a container with a height (it fills it and scrolls inside itself). At phone
// width it is one column with four views of the one machine (Tree, Machine, Items, Combos, and All lanes as an
// overview); from 1280 px of its own width the tree stands on the left and the other views beside it.
// The tree of a machine is three lanes: its first mastery, its second mastery, and between their spines the
// combination lane of that pair. While it runs fewer than two masteries, the picker stands where the lane would.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import './mastery.css';
import type { ItemDef, ItemId, MachineSheet, NodeId, SheetOffer } from './contract';
import { ITEMS, ITEM_RULES } from './data/items';
import { MASTERY_RULES } from './data/rules';
import { BoltI, CloseI, CopyI, GoldI, LaneGlyph, MinusI, NextI, PlusI, UndoI } from './glyphs';
import {
  TREE, buy, cost, lanesOf, levelCap, machineName, machinePair, nextNode, nodeLabel, numeral, overdriveAt, pointsLeft as modelPointsLeft, pointsAt, pointsSpent, reasonText, routeTo,
  type MachineBuild, type PairInfo,
} from './model';
import { Portrait } from './portrait';
import { sheetKey } from './sheet';
import { AGE_GROUPS, TreeView, getLayout, nodeStatuses, pts } from './tree';
import { CombosView, ItemsView, MachineSheetView, MasteryPicker, focusPct, lanesWords, numberWord, slotsOf } from './views';
import { Hex, ItemWindow, LevelWindow, NodeWindow, PairWindow, fmt, type LevelQuoteLike } from './windows';

export { MachineSheetView, type MachineSheetViewProps } from './views';
export { TreeView, type TreeViewProps, getLayout, nodeStatuses } from './tree';
export { Portrait, type PortraitProps } from './portrait';
export type { LevelQuoteLike } from './windows';

export type ScreenView = 'tree' | 'machine' | 'items' | 'combos' | 'lanes';
export interface ScreenMessage {
  /** A new key shows the message again. */
  key: string | number;
  text: string;
  action?: { label: string; run: () => void };
}
/** What the host knows about fitting an item (the game's fitQuote). */
export interface FitQuoteLike { ok: boolean; reason?: string | null; slot?: number; /** Fitted here it would do nothing (a lane item on a machine without that lane). */ idle?: boolean }

export interface MachineScreenProps {
  // ---- the machine ----
  /** Its build: level (overdrive levels included), world age (index into MASTERY_RULES.worldAges), nodes in buying
   *  order, and optionally its item slots. A live game Machine can be passed: it is read on every render. */
  build: MachineBuild;
  /** Bump it whenever `build` was changed in place: the screen re-reads the machine when it changes. */
  version?: number;
  /** Unspent mastery points. Default: by the model, from the build. */
  pointsLeft?: number;
  /** The portrait's frame: an index into the world ages (0 = Industrial), or a frame id of MACHINE_ART.frames. Default: build.worldAge. */
  frame?: number | string;
  /** The machine's name. Default: by its build (its pair's name, its lane's name). */
  name?: string;
  /** Where the portrait's layered pictures are, relative to the page (Portrait's `base`). Default: MACHINE_ART.base
   *  ('./art/machine'); a site page without the pictures beside it can say '../play/art/machine'. */
  artBase?: string;
  /** The player's gold, written beside the level prices. */
  gold?: number;

  // ---- real numbers from the host (each optional: without them the windows explain in words only) ----
  /** The machine's character sheet (GameApi.machineSheet / Sandbox.sheet). */
  sheet?: MachineSheet | null;
  /** The sheet before and after a node (nodeSheetOffer / Sandbox.nodeOffer). */
  offer?: (node: NodeId) => SheetOffer | null;
  /** What the host knows about a node beyond the model (NodeQuote): only refundPause is read. */
  quote?: (node: NodeId) => { refundPause?: number } | null;
  /** Price of `count` levels: 1, 5, 10 or Infinity for "max" (GameApi.levelQuote). */
  levelQuote?: (count: number) => LevelQuoteLike | null;
  /** The sheet before and after `count` levels (levelSheetOffer / Sandbox.levelOffer). */
  levelOffer?: (count: number) => SheetOffer | null;
  /** Level steps offered in the level window. Default [1, 5, Infinity]. */
  levelCounts?: readonly number[];

  // ---- items ----
  /** Every item that exists. Default: ITEMS. */
  catalogue?: readonly ItemDef[];
  /** The items the player holds and can fit (the game's stash). Absent or null: every item of the catalogue. */
  stash?: readonly ItemId[] | null;
  /** The machine's item slots in order, null = empty. Default: sheet.items, else build.items, else empty slots by level. */
  fitted?: readonly (ItemId | null)[];
  /** The sheet before and after fitting an item (itemSheetOffer / Sandbox.itemOffer). */
  itemOffer?: (item: ItemId, slot?: number) => SheetOffer | null;
  /** The sheet before and after taking the item of a slot off (takeOffSheetOffer / Sandbox.takeOffOffer). */
  takeOffOffer?: (slot: number) => SheetOffer | null;
  /** May this item be fitted (GameApi.fitQuote). Default: by ITEM_RULES and the free slots. */
  fitQuote?: (item: ItemId, slot?: number) => FitQuoteLike | null;
  /** What taking the item of a slot off costs (GameApi.takeOffQuote): only `pause` (seconds) is read. Default: ITEM_RULES.unfitPause. */
  takeOffQuote?: (slot: number) => { pause?: number } | null;
  onFit?: (item: ItemId, slot?: number) => unknown;
  onTakeOff?: (slot: number) => unknown;

  // ---- actions ----
  onBuy: (node: NodeId) => unknown;
  onRefund: (node: NodeId) => unknown;
  /** Buy `count` levels (1, 5, 10, Infinity). Absent: the level cannot be changed here. */
  onBuyLevel?: (count: number) => unknown;
  /** The preview only: one level down. */
  onLevelDown?: () => void;
  onClose?: () => void;
  /** The followed build: its next node gets a "Next" button (model.nextNode). */
  plan?: readonly NodeId[] | null;
  planName?: string;
  /** Follow a plan (the way to a locked node), or stop following (null). */
  onFollow?: (plan: readonly NodeId[] | null, name?: string) => void;
  /** Copy this machine's build; may return a sentence for the player. */
  onCopy?: () => unknown;
  /** A pasted build code; may return a sentence for the player. */
  onPaste?: (code: string) => unknown;
  /** The catalogue's "Try it": load a machine with this pair (the preview). Absent: the button is not shown. */
  onTryPair?: (pair: PairInfo) => void;
  /** The preview only: makes the world ages of the grade strip a selector. */
  onWorldAge?: (age: number) => void;

  // ---- what is shown ----
  /** The views offered, in tab order. Default: all five. */
  views?: readonly ScreenView[];
  /** The view shown. Uncontrolled when absent (starts on 'tree'). */
  view?: ScreenView;
  onView?: (view: ScreenView) => void;
  /** Quick buy: a tap on a node that can be bought buys it at once. Uncontrolled when absent. */
  quickBuy?: boolean;
  onQuickBuy?: (on: boolean) => void;
  /** 'auto': side by side from 1280 px of the component's own width. */
  layout?: 'auto' | 'phone' | 'wide';
  /** Taps do nothing (the preview while a preset builds itself). */
  busy?: boolean;
  /** Bring this node into view when it changes. */
  reveal?: NodeId | null;
  /** A message of the host, shown where the screen shows its own. */
  message?: ScreenMessage | null;

  // ---- room for the host (the preview page fills these; the game needs none) ----
  /** Buttons of a bottom bar. */
  dock?: ComponentChildren;
  /** Under the character sheet. */
  sheetExtra?: ComponentChildren;
  /** Host controls in the head, under the tabs (phone) or beside them (wide): always in reach without scrolling
   *  (the Machine Lab: aim per weapon). */
  headExtra?: ComponentChildren;
  /** Seconds the weapons pause when an item is taken off, for the Items view's note. Default: the host's
   *  takeOffQuote(0)?.pause when it reports one, else ITEM_RULES.unfitPause; 0 leaves the sentence out. */
  takeOffPause?: number;
  /** A hint for a first visit (the preview): on the phone it stands in the dock's place (covering nothing), on wide
   *  screens above the tree; a tap calls onDismiss. */
  hint?: { text: string; onDismiss: () => void } | null;
  /** Under the head of the Combos view (the preview: a first-draft note, a link to the full catalogue). */
  combosNote?: ComponentChildren;
  /** Over everything: the host's own sheets and cards. */
  overlay?: ComponentChildren;
}

const RULES = MASTERY_RULES;
/** The component's own height (px) up to which the phone layout is the compact one. */
const SHORT_H = 640;
const VIEWS: readonly ScreenView[] = ['tree', 'machine', 'items', 'combos', 'lanes'];
const VIEW_NAME: Record<ScreenView, string> = { tree: 'Tree', machine: 'Machine', items: 'Items', combos: 'Combos', lanes: 'All lanes' };
const reducedMotion = (): boolean => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

type Win =
  | { kind: 'node'; id: NodeId }
  | { kind: 'level' }
  | { kind: 'item'; id: ItemId; slot: number | null }
  | { kind: 'pair'; key: string }
  | { kind: 'paste' }
  | null;

/** A button that repeats while held (the level steps). */
function HoldButton({ onStep, disabled, label, cls, children }: { onStep: () => void; disabled?: boolean; label: string; cls?: string; children: ComponentChildren }): JSX.Element {
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const fn = useRef(onStep);
  fn.current = onStep;
  const stop = (): void => { clearTimeout(t.current); };
  const start = (e: PointerEvent): void => {
    if (disabled) return;
    e.preventDefault();
    fn.current();
    let wait = 130;
    const tick = (): void => { fn.current(); wait = Math.max(22, wait * 0.8); t.current = setTimeout(tick, wait); };
    t.current = setTimeout(tick, 320);
  };
  useEffect(() => stop, []);
  if (disabled) stop();
  return (
    <button class={'mt-sq' + (cls ? ' ' + cls : '')} aria-label={label} disabled={disabled} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onStep(); } }}>{children}</button>
  );
}

/** The handle on top of a bottom sheet: drag it down (or tap it) to close the sheet. */
function Grab({ onClose }: { onClose: () => void }): JSX.Element {
  const y0 = useRef<number | null>(null);
  const move = (e: PointerEvent): void => {
    if (y0.current === null) return;
    const el = (e.currentTarget as HTMLElement).parentElement;
    if (el) el.style.transform = `translateY(${Math.max(0, e.clientY - y0.current)}px)`;
  };
  const end = (e: PointerEvent): void => {
    if (y0.current === null) return;
    const dy = e.clientY - y0.current;
    y0.current = null;
    const el = (e.currentTarget as HTMLElement).parentElement;
    if (el) el.style.transform = '';
    if (dy > 56) onClose();
  };
  return (
    <button class="mt-grab" aria-label="Close" onPointerDown={(e) => { y0.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={() => { y0.current = null; }}
      // a tap closes on click, not on pointerup: closing on pointerup let the tap's click fall through to the node
      // under the vanished window, which opened it again
      onClick={onClose}><i /></button>
  );
}

/** How to read the sockets, in the tree's own drawing. */
function Legend(): JSX.Element {
  const c = TREE.lanes[2]?.colour ?? '#29e0ff';
  const c2 = TREE.lanes[3]?.colour ?? '#b38cff';
  return (
    <ul class="mt-legend" aria-label="How to read the tree" style={{ '--c': c, '--c2': c2 }}>
      <li><svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true"><circle class="mt-lg-own" r="8.5" /></svg>Installed</li>
      <li>
        <svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true">
          <circle class="mt-lg-halo" r="10.6" /><circle class="mt-lg-buy" r="7.6" /><circle class="mt-lg-tag" cx="7" cy="-7" r="4.6" /><text class="mt-lg-tagt" x="7" y="-4.6">2</text>
        </svg>Can buy, with its price
      </li>
      <li><svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true"><circle class="mt-lg-lock" r="8.5" /></svg>Locked</li>
      <li><svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true"><circle class="mt-lg-lock" r="6.6" /><circle class="mt-lg-ring" r="10" /></svg>End of a branch</li>
      <li><Hex a={c} b={c2} state="buy" size={20} />Combination</li>
    </ul>
  );
}

export function MachineScreen(props: MachineScreenProps): JSX.Element {
  const { build: live, version = 0, catalogue = ITEMS } = props;
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const topBar = useRef<HTMLDivElement>(null);
  const winSheet = useRef<HTMLElement>(null);

  // the machine as it is now: the host may change `build` in place, so its contents are the key, not its identity
  const key = `${version}|${live.level}|${live.worldAge}|${live.nodes.join(',')}|${(live.items ?? []).join(',')}`;
  const b = useMemo<MachineBuild>(() => ({ level: live.level, worldAge: live.worldAge, nodes: [...live.nodes], ...(live.items ? { items: [...live.items] } : {}) }), [key]);
  const statuses = useMemo(() => nodeStatuses(b), [b]);
  const left = props.pointsLeft ?? modelPointsLeft(b);
  const run = useMemo(() => lanesOf(b), [b]);
  const pair = machinePair(b);
  const title = props.name ?? machineName(b);
  const slots = slotsOf(b, props.fitted ?? props.sheet?.items ?? b.items);

  // ---- layout: one column, or tree and views side by side. Everything follows the component's OWN size (its
  // host gives it a height: the game's page, a page viewer's area), never the screen's: no viewport units.
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    // the head's height places the toast under it while a window is open (it never covers level and points)
    const read = (): void => { setWidth(el.clientWidth); setHeight(el.clientHeight); if (topBar.current) el.style.setProperty('--mt-toph', topBar.current.offsetHeight + 'px'); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    if (topBar.current) ro.observe(topBar.current);
    return () => ro.disconnect();
  }, []);
  const wide = props.layout === 'wide' || (props.layout !== 'phone' && width >= 1280);
  /** A short phone area (the page viewer inside a phone browser is about 590 px tall): the head keeps only the
   *  machine's line and the tabs; the lane rail scrolls with the tree, the grade strip sticks to its top. */
  const short = !wide && height > 0 && height <= SHORT_H;

  // ---- view state
  const views = (props.views ?? VIEWS).filter((v) => !wide || v !== 'tree');
  const [ownView, setOwnView] = useState<ScreenView>('tree');
  let view = props.view ?? ownView;
  if (wide && view === 'tree') view = 'machine';
  if (!views.includes(view) && !(view === 'tree' && !wide)) view = views[0] ?? 'tree';
  const setView = (v: ScreenView): void => { setOwnView(v); props.onView?.(v); };
  const [ownQuick, setOwnQuick] = useState(false);
  const quick = props.quickBuy ?? ownQuick;
  const [win, setWin] = useState<Win>(null);
  const [toast, setToast] = useState<ScreenMessage | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = (text: string, action?: ScreenMessage['action'], ms = 4200): void => {
    clearTimeout(toastTimer.current);
    setToast({ key: Date.now() + Math.random(), text, action });
    toastTimer.current = setTimeout(() => setToast(null), ms);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);
  useEffect(() => {
    if (!props.message) return;
    clearTimeout(toastTimer.current);
    setToast(props.message);
    toastTimer.current = setTimeout(() => setToast(null), 5600);
  }, [props.message?.key]);

  // ---- an open window over the tree: the scrolling area gets as much room at its end as the window covers
  // (--mt-winh), so every node can be scrolled clear of it
  useEffect(() => {
    const host = root.current, el = winSheet.current;
    if (!host) return;
    if (!el) { host.style.removeProperty('--mt-winh'); return; }
    const set = (): void => {
      const sc = scroller.current;
      const covered = sc ? Math.max(0, sc.getBoundingClientRect().bottom - el.getBoundingClientRect().top) : el.offsetHeight;
      host.style.setProperty('--mt-winh', Math.ceil(covered) + 'px');
    };
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, [win === null, wide]);

  // ---- what was bought a moment ago: for the motion, and for the sheet's highlights
  const prevNodes = useRef<readonly NodeId[]>(b.nodes);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const added = b.nodes.filter((id) => !prevNodes.current.includes(id));
    prevNodes.current = b.nodes;
    if (!added.length) return;
    setFresh(new Set(added));
    const t = setTimeout(() => setFresh(new Set()), 900);
    return () => clearTimeout(t);
  }, [b]);
  const sk = sheetKey(props.sheet);
  const lastSheet = useRef<{ key: string; sheet: MachineSheet | null }>({ key: sk, sheet: props.sheet ?? null });
  const [changedFrom, setChangedFrom] = useState<MachineSheet | null>(null);
  useEffect(() => {
    if (lastSheet.current.key === sk) return;
    setChangedFrom(lastSheet.current.sheet);
    lastSheet.current = { key: sk, sheet: props.sheet ?? null };
  }, [sk]);
  useEffect(() => { if (view !== 'machine' && !wide) setChangedFrom(null); }, [view === 'machine']);
  // each view starts at its top
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [view]);

  // ---- the selected node and the way to it
  const selId = win?.kind === 'node' && TREE.nodes[win.id] ? win.id : null;
  const route = useMemo(() => (selId && !b.nodes.includes(selId) ? routeTo(b, selId) : null), [b, selId]);
  const routeSet = useMemo(() => new Set<string>(route && route.nodes.length > 1 ? route.nodes : []), [route]);
  /** The way there can be bought now: every step in turn is allowed (points, world age, the two-lane limit). */
  const routeOk = useMemo(() => {
    if (!route || route.nodes.length < 2) return false;
    let cur: MachineBuild | null = b;
    for (const id of route.nodes) { cur = cur && buy(cur, id); if (!cur) return false; }
    return true;
  }, [b, route]);
  const next = props.plan ? nextNode(props.plan, b) : null;
  const nextLater = props.plan && !next ? nextNode(props.plan, b, true) : null;
  const planLeft = props.plan ? props.plan.filter((id) => !b.nodes.includes(id)).length : 0;

  // ---- scrolling inside the screen
  const ensureVisible = (id: NodeId): void => {
    const sc = scroller.current, host = root.current;
    const el = host?.querySelector(`.mt-tr [data-id="${id}"]`);
    if (!sc || !host || !el) return;
    const r = el.getBoundingClientRect();
    const box = sc.getBoundingClientRect();
    const sheetTop = host.querySelector('.mt-sheet.is-win')?.getBoundingClientRect().top ?? Infinity;
    const stuck = host.querySelector('.mt-instrip')?.getBoundingClientRect().height ?? 0; // the grade strip stuck to the scroller's top
    const top = box.top + stuck + 10, bottom = Math.min(box.bottom, sheetTop) - 10;
    let dy = 0;
    if (r.top < top) dy = r.top - top; else if (r.bottom > bottom) dy = Math.min(r.bottom - bottom, r.top - top);
    if (Math.abs(dy) > 2) sc.scrollBy({ top: dy, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  const scrollToLane = (lane: string): void => {
    const sc = scroller.current;
    const el = root.current?.querySelector(`[data-lane="${lane}"]`);
    if (!sc || !el) return;
    const stuck = root.current?.querySelector('.mt-instrip')?.getBoundingClientRect().height ?? 0;
    sc.scrollBy({ top: el.getBoundingClientRect().top - sc.getBoundingClientRect().top - stuck - 4, behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  useEffect(() => {
    if (!selId || wide) return;
    const t = setTimeout(() => ensureVisible(selId), 250);
    return () => clearTimeout(t);
  }, [selId, wide]);
  useEffect(() => { if (props.reveal && !wide) ensureVisible(props.reveal); }, [props.reveal]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') setWin(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- actions
  const buyNodes = (ids: readonly NodeId[], announce: boolean): void => {
    const price = ids.reduce((sum, id, i) => sum + cost({ ...b, nodes: [...b.nodes, ...ids.slice(0, i)] }, id), 0);
    for (const id of ids) props.onBuy(id);
    if (announce) {
      say(ids.length === 1 ? `Bought ${nodeLabel(ids[0])}: ${pts(price)}` : `Bought ${ids.length} nodes: ${pts(price)}`,
        { label: 'Undo', run: () => { for (const id of [...ids].reverse()) props.onRefund(id); setToast(null); } }, 3600);
    }
  };
  const tapNode = (id: NodeId): void => {
    if (props.busy) return;
    if (quick && statuses.get(id)?.state === 'buy') { setWin(null); buyNodes([id], true); return; }
    setToast(null);
    setWin(win?.kind === 'node' && win.id === id ? null : { kind: 'node', id });
  };
  const fitCheck = (item: ItemId): FitQuoteLike => {
    const q = props.fitQuote?.(item);
    if (q) return q;
    const def = catalogue.find((it) => it.id === item);
    const free = slots.indexOf(null);
    if (!def || def.kind !== 'fit') return { ok: false, reason: 'use' };
    if (props.stash && !props.stash.includes(item)) return { ok: false, reason: 'stash' };
    if (!ITEM_RULES.stackOnOneMachine && slots.includes(item)) return { ok: false, reason: 'duplicate' };
    if (free < 0) return { ok: false, reason: 'full' };
    return { ok: true, slot: free, idle: !!def.mastery && !run.includes(def.mastery) };
  };

  // ---- pieces
  const od = overdriveAt(b.level, b.worldAge);
  const capNow = levelCap(b.worldAge);
  const q1 = props.levelQuote?.(1) ?? null;
  const focus = focusPct(b, left);
  const treeNodes = run.length ? TREE.list.filter((n) => (n.kind === 'synergy' ? !!pair && pair.nodes.some((s) => s.id === n.id) : run.includes(n.lane))) : TREE.list.filter((n) => n.kind === 'core' && n.install);
  const canSpend = treeNodes.some((n) => statuses.get(n.id)?.state === 'buy');
  const sp = pointsSpent(b);
  const treeLayout = run.length ? getLayout('bands', { lanes: run.slice(0, 2), machine: true, names: true }) : null;

  const head = (
    <header class="mt-hd">
      <button class="mt-pc mt-pc-sm" onClick={() => setView('machine')} aria-label={`${title}: open its sheet`}>
        <Portrait build={b} frame={props.frame} fresh={fresh} base={props.artBase} />
      </button>
      {wide && (
        <div class="mt-hd-name">
          <span class="mt-kick">{run.length >= 2 ? `${TREE.lane[run[0]].title} + ${TREE.lane[run[1]].title}` : RULES.machine.name}</span>
          <b>{title}</b>
        </div>
      )}
      <div class={'mt-lv' + (od > 0 ? ' is-over' : b.level === capNow ? ' is-max' : '')} role="group" aria-label="Machine level">
        {props.onLevelDown && <HoldButton label="One level down" disabled={b.level <= Math.max(1, sp.total)} onStep={props.onLevelDown}><MinusI size={18} /></HoldButton>}
        <button class="mt-lv-mid" onClick={() => setWin({ kind: 'level' })} aria-label={`Level ${b.level}: what a level gives`}>
          <span class="mt-lbl">Level</span>
          <b class="mt-num">{b.level}</b>
          <span class="mt-lv-note">{od > 0 ? `+${od} overdrive` : b.level === capNow ? 'max for this age' : `max ${capNow} this age`}</span>
        </button>
        {props.onBuyLevel && (
          <HoldButton cls={q1 ? 'mt-lv-buy' : ''} label={q1 ? `One level for ${fmt(q1.cost)} gold` : 'One level up'} disabled={!!q1 && q1.levels === 0} onStep={() => props.onBuyLevel!(1)}>
            <PlusI size={18} />{q1 && <span class="mt-lv-cost"><GoldI size={9} />{fmt(q1.cost)}</span>}
          </HoldButton>
        )}
      </div>
      <button class={'mt-pl-box' + (left === 0 ? ' is-zero' : canSpend ? ' is-nag' : ' is-spare')} onClick={() => setView(wide ? 'machine' : 'tree')}
        aria-label={`${left} ${focus > 0 ? 'spare points' : 'points left'} of ${pointsAt(b.level, b.worldAge)}`}>
        <b class="mt-num" key={left}>{left}</b>
        <span class="mt-lbl">{focus > 0 ? (left === 1 ? 'spare point' : 'spare points') : left === 1 ? 'point left' : 'points left'}</span>
      </button>
      {wide && (
        <nav class="mt-tabs" role="tablist">
          {views.map((v) => <button key={v} class={'mt-tab' + (view === v ? ' is-on' : '')} role="tab" aria-selected={view === v} onClick={() => setView(v)}>{VIEW_NAME[v]}</button>)}
        </nav>
      )}
      {wide && props.dock && <div class="mt-hd-acts">{props.dock}</div>}
      {props.onClose && <button class="mt-sq mt-hd-x" aria-label="Close" onClick={props.onClose}><CloseI size={20} /></button>}
    </header>
  );

  const quickButton = (
    <button class={'mt-quick' + (quick ? ' is-on' : '')} role="switch" aria-checked={quick} aria-label="Quick buy"
      onClick={() => { const on = !quick; setOwnQuick(on); props.onQuickBuy?.(on); say(on ? 'Quick buy is on: a tap on a node you can afford buys it at once' : 'Quick buy is off: a tap opens the node first'); }}>
      <BoltI size={17} /><span>Quick</span><i class="mt-sw" aria-hidden="true" />
    </button>
  );

  const rail = (
    <nav class="mt-rail" aria-label="The lanes of this machine">
      {run.slice(0, 2).map((m, i) => {
        const l = TREE.lane[m];
        return (
          <>
            {i === 1 && pair && (
              <button key="fusion" class={'mt-rl is-fuse' + (sp.synergies ? ' is-on' : '')} style={{ '--c': TREE.lane[run[0]].colour, '--c2': l.colour }} onClick={() => scrollToLane('fusion')} aria-label={`${pair.name}: ${pts(sp.synergies)}`}>
                <Hex a={TREE.lane[run[0]].colour} b={l.colour} state={sp.synergies ? 'owned' : 'buy'} size={20} />
                <span class="mt-rl-name">{pair.name}</span><span class="mt-num">{sp.synergies}</span>
              </button>
            )}
            <button key={m} class="mt-rl is-on" style={{ '--c': l.colour }} onClick={() => scrollToLane(m)} aria-label={`${l.title}: ${pts(sp.lanes[m])}`}>
              <LaneGlyph id={m} size={17} /><span class="mt-rl-name">{l.title}</span><span class="mt-num">{sp.lanes[m]}</span>
            </button>
          </>
        );
      })}
      {run.length === 1 && (
        <button class={'mt-rl is-add' + (focus > 0 ? ' is-focus' : '')} onClick={() => scrollToLane('picker')}>
          {focus > 0 ? <><b>Focus +{focus}%</b><span class="mt-rl-name">or a second mastery</span></> : <><PlusI size={15} /><span class="mt-rl-name">Second mastery</span></>}
        </button>
      )}
      {run.length === 0 && <span class="mt-rl is-add is-static"><span class="mt-rl-name">No mastery yet: choose one below</span></span>}
      {quickButton}
    </nav>
  );

  const strip = (() => {
    const L = getLayout('bands', { lanes: run.slice(0, 2), machine: true, names: true });
    const pick = props.onWorldAge;
    return (
      <svg class={'mt-gs' + (pick ? ' is-pick' : '')} viewBox={`0 0 ${L.w} ${pick ? 50 : 27}`} role={pick ? 'radiogroup' : 'img'} aria-label={pick ? 'World age' : 'Grades one to six under their world ages'}>
        {AGE_GROUPS.map((grp) => {
          const a = Math.max(L.grades[grp.from].a, 15) + 2, z = L.grades[grp.to].b - 2;
          const locked = grp.age > b.worldAge;
          const name = (RULES.worldAges[grp.age]?.name ?? '').toUpperCase();
          const room = z - a - (locked ? 22 : 10);
          const est = name.length * 6.5;
          const h = pick ? 48 : 25; // a picker is a row of buttons: 44 px tall and more at phone width
          return (
            <g key={grp.from} class={'mt-gs-g' + (locked ? ' is-locked' : '') + (grp.age === b.worldAge ? ' is-now' : '')}
              role={pick ? 'radio' : undefined} aria-checked={pick ? grp.age === b.worldAge : undefined} tabIndex={pick ? 0 : undefined}
              onClick={pick ? () => pick(grp.age) : undefined}>
              <rect x={a} y={1} width={z - a} height={h} rx={6} />
              {locked && <path class="mt-gs-lock" transform={`translate(${(a + z) / 2 - Math.min(est, room) / 2 - 11} ${pick ? 10 : 2.6}) scale(0.5)`} d="M4.5 9H15.5V17.5H4.5ZM7 9V6.4A3 3 0 0 1 13 6.4V9" />}
              <text class="mt-gs-age" x={(a + z) / 2 + (locked ? 5 : 0)} y={pick ? 18 : 10.5} textLength={est > room ? room : undefined} lengthAdjust="spacingAndGlyphs">{name}</text>
              {L.grades.slice(grp.from, grp.to + 1).map((g) => <text key={g.grade} class="mt-gs-num" x={g.c} y={pick ? 38 : 22.5}>{numeral(g.grade)}</text>)}
            </g>
          );
        })}
      </svg>
    );
  })();

  const treeBody = (
    <>
      {treeLayout && (
        <TreeView build={b} statuses={statuses} layout={treeLayout} selected={selId} route={routeSet} fresh={fresh} next={next ?? nextLater}
          onTap={tapNode} onBackground={() => setWin(null)} />
      )}
      {run.length === 1 && focus > 0 && <p class="mt-focus mt-focus-tree"><b>Focus +{focus}%</b> on its damage and payouts: {left} spare {left === 1 ? 'point' : 'points'} on a one-mastery machine.</p>}
      <MasteryPicker build={b} statuses={statuses} left={left} onPick={(id) => setWin({ kind: 'node', id })} />
      <Legend />
    </>
  );

  const buildTools = (props.onCopy || props.onPaste) && (
    <div class="mt-card mt-tools">
      <div class="mt-sh-sechead"><h3>This build</h3></div>
      <p>A build is its nodes in the order they were bought. Copy it to give another machine the same plan, or paste one to follow it here.</p>
      <div class="mt-tools-act">
        {props.onCopy && <button class="mt-btn" onClick={() => { const r = props.onCopy!(); Promise.resolve(r).then((t) => say(typeof t === 'string' && t ? t : 'Build copied'), () => say('Copying is blocked here')); }}><CopyI size={16} /> Copy build</button>}
        {props.onPaste && <button class="mt-btn" onClick={() => setWin({ kind: 'paste' })}><NextI size={16} /> Paste a build</button>}
        {props.plan && props.onFollow && <button class="mt-btn" onClick={() => props.onFollow!(null)}><CloseI size={15} /> Stop following{props.planName ? ` ${props.planName}` : ''}</button>}
      </div>
    </div>
  );

  const sheetBody = (
    <MachineSheetView build={b} frame={props.frame} artBase={props.artBase} name={title} pointsLeft={left} sheet={props.sheet ?? null} changedFrom={changedFrom} catalogue={catalogue} fitted={slots} fresh={fresh}
      onNode={(id) => setWin({ kind: 'node', id })} onLevel={() => setWin({ kind: 'level' })}
      onSlot={(slot, item) => { if (item) setWin({ kind: 'item', id: item, slot }); else setView('items'); }}>
      {buildTools}
      {props.sheetExtra}
    </MachineSheetView>
  );

  const body = view === 'machine' ? sheetBody
    : view === 'items' ? <ItemsView build={b} catalogue={catalogue} fitted={slots} stash={props.stash ?? null}
      takeOffPause={props.takeOffPause ?? props.takeOffQuote?.(0)?.pause ?? undefined} onItem={(id, slot) => setWin({ kind: 'item', id, slot })} />
      : view === 'combos' ? <CombosView build={b} wide={wide} note={props.combosNote} onPair={(p) => setWin({ kind: 'pair', key: p.key })} />
        : view === 'lanes' ? (
          <div class="mt-all">
            <p class="mt-all-note">All {numberWord(TREE.lanes.length)} masteries, lane by lane. A machine runs {lanesWords()} of them; tap any node to read it.</p>
            <TreeView build={b} statuses={statuses} layout={getLayout(wide ? 'columns' : 'bands')} selected={selId} route={routeSet} fresh={fresh} onTap={tapNode} onBackground={() => setWin(null)} />
          </div>
        ) : treeBody;

  // ---- the open window
  let window_: JSX.Element | null = null;
  if (win?.kind === 'node' && selId) {
    const st = statuses.get(selId)!;
    window_ = (
      <NodeWindow id={selId} build={b} status={st} left={left} route={route} routeOk={routeOk} offer={props.offer?.(selId) ?? null} refundPause={props.quote?.(selId)?.refundPause ?? 0}
        onClose={() => setWin(null)}
        onBuy={() => buyNodes([selId], false)}
        onRefund={() => { props.onRefund(selId); if (!wide) setWin(null); }}
        onBuyRoute={() => route && buyNodes(route.nodes, true)}
        onFollowRoute={props.onFollow && route ? () => { props.onFollow!(route.nodes, nodeLabel(selId)); setWin(null); say(`Following the way to ${nodeLabel(selId)}: Next buys it step by step`); } : undefined} />
    );
  } else if (win?.kind === 'level') {
    window_ = (
      <LevelWindow build={b} counts={props.levelCounts ?? [1, 5, Infinity]} quote={props.levelQuote} offer={props.levelOffer?.(1) ?? null} gold={props.gold}
        onClose={() => setWin(null)} onBuyLevel={props.onBuyLevel ? (c) => props.onBuyLevel!(c) : undefined} />
    );
  } else if (win?.kind === 'item') {
    const item = catalogue.find((it) => it.id === win.id);
    if (item) {
      const slot = win.slot !== null && slots[win.slot] === item.id ? win.slot : null;
      const check = fitCheck(item.id);
      window_ = (
        <ItemWindow item={item} build={b} slot={slot} check={check} catalogue={catalogue} pause={slot !== null ? props.takeOffQuote?.(slot)?.pause : undefined}
          offer={slot !== null ? props.takeOffOffer?.(slot) ?? null : props.itemOffer?.(item.id, check.slot) ?? null}
          onClose={() => setWin(null)}
          onFit={props.onFit ? () => { props.onFit!(item.id, check.slot); setWin(null); say(`Fitted ${item.name}`); } : undefined}
          onTakeOff={props.onTakeOff && slot !== null ? () => { props.onTakeOff!(slot); setWin(null); say(`Took ${item.name} off`); } : undefined} />
      );
    }
  } else if (win?.kind === 'pair') {
    const p = TREE.pair[win.key];
    if (p) {
      window_ = (
        <PairWindow pair={p} build={b} onClose={() => setWin(null)} onTry={props.onTryPair ? () => { props.onTryPair!(p); setWin(null); setView(wide ? 'machine' : 'tree'); } : undefined}
          onNode={(id) => { setView(wide ? view : 'tree'); setWin({ kind: 'node', id }); }} />
      );
    }
  } else if (win?.kind === 'paste') {
    window_ = <PasteBox onClose={() => setWin(null)} onPaste={(code) => { const r = props.onPaste?.(code); Promise.resolve(r).then((t) => { say(typeof t === 'string' && t ? t : 'Build loaded'); }); setWin(null); }} />;
  }

  const showNext = !!props.plan && planLeft > 0 && !win && !props.busy;
  const nextId = next ?? nextLater;
  const nextReason = nextId && !next ? statuses.get(nextId)?.check.reasons[0] : undefined;
  const nextWhy = nextReason ? reasonText(nextReason) : '';

  return (
    <div ref={root} class={'mt-root mt-vars ' + (wide ? 'mt-wide' : 'mt-phone') + (short ? ' mt-short' : '') + (props.busy ? ' is-playing' : '') + (win ? ' mt-has-win' : '') + (props.dock && !wide ? ' mt-has-dock' : '') + (showNext && !toast ? ' mt-has-follow' : '')}
      style={height > 0 ? { '--mt-h': `${height}px` } : undefined}>
      <div class="mt-top" ref={topBar}>
        {head}
        {od > 0 && <p class="mt-od-note"><BoltI size={13} /> {od} overdrive {od === 1 ? 'level' : 'levels'} above the cap of {capNow}: power only, no point.</p>}
        {!wide && (
          <nav class="mt-tabs" role="tablist">
            {views.map((v) => <button key={v} class={'mt-tab' + (view === v ? ' is-on' : '')} role="tab" aria-selected={view === v} onClick={() => { setView(v); setWin(null); }}>{VIEW_NAME[v]}</button>)}
          </nav>
        )}
        {props.headExtra && <div class="mt-hd-extra">{props.headExtra}</div>}
        {!wide && !short && view === 'tree' && rail}
        {!wide && !short && (view === 'tree' || view === 'lanes') && strip}
      </div>
      {wide ? (
        <div class="mt-panes">
          {view !== 'lanes' && (
            <div class="mt-pane mt-pane-tree">
              <div class="mt-pane-head">
                {props.hint && <button class="mt-hint is-wide" onClick={props.hint.onDismiss} aria-label={`${props.hint.text} Tap to close.`}><span>{props.hint.text}</span><CloseI size={16} /></button>}
                {rail}{strip}
              </div>
              <div class="mt-scroll" ref={scroller}>{treeBody}</div>
            </div>
          )}
          <div class="mt-pane mt-pane-view">
            <div class="mt-scroll" ref={view === 'lanes' ? scroller : undefined}>{body}</div>
            {window_ && <aside class="mt-side is-win" aria-label="Details">{window_}</aside>}
          </div>
        </div>
      ) : (
        <div class="mt-scroll" ref={scroller}>
          {/* a short phone area: the lane rail waits under the tree (once the machine runs a mastery), so the tree
              starts right under the grade strip */}
          {short && view === 'tree' && run.length === 0 && <div class="mt-inhead">{rail}</div>}
          {short && (view === 'tree' || view === 'lanes') && <div class="mt-instrip">{strip}</div>}
          {body}
          {short && view === 'tree' && run.length > 0 && <div class="mt-inhead mt-inhead-end">{rail}</div>}
        </div>
      )}
      {!wide && props.hint && (
        <button class="mt-hint" onClick={props.hint.onDismiss} aria-label={`${props.hint.text} Tap to close.`}>
          <span>{props.hint.text}</span><CloseI size={16} />
        </button>
      )}
      {!wide && props.dock && !props.hint && <div class="mt-dock" role="toolbar">{props.dock}</div>}

      {window_ && !wide && <aside ref={winSheet} class={'mt-sheet is-win' + (win?.kind === 'node' ? ' is-node' : '')} aria-label="Details"><Grab onClose={() => setWin(null)} />{window_}</aside>}

      {showNext && !toast && (
        <div class="mt-float mt-follow" style={nextId ? { '--c': TREE.lane[TREE.nodes[nextId].lane].colour } : undefined}>
          <div class="mt-follow-txt">
            <span class="mt-kick">Following {props.planName ?? 'a build'} · {planLeft} to go</span>
            <b>{nextId ? nodeLabel(nextId) : 'Nothing of it can be bought now'}</b>
            {nextWhy && <span class="mt-follow-why">{nextWhy}</span>}
          </div>
          <button class="mt-btn mt-btn-main" disabled={!next} onClick={() => { if (next) { props.onBuy(next); if (!wide) setTimeout(() => ensureVisible(next), 60); } }}><NextI size={15} /> Next{next ? ` · ${cost(b, next)}` : ''}</button>
          {props.onFollow && <button class="mt-sq" aria-label="Stop following" onClick={() => props.onFollow!(null)}><CloseI size={16} /></button>}
        </div>
      )}
      {toast && !props.busy && (
        <div class="mt-float mt-toast" role="status" key={toast.key}>
          <span>{toast.text}</span>
          {toast.action && <button class="mt-btn" onClick={toast.action.run}>{toast.action.label === 'Undo' && <UndoI size={15} />} {toast.action.label}</button>}
        </div>
      )}
      {props.overlay}
    </div>
  );
}

function PasteBox({ onClose, onPaste }: { onClose: () => void; onPaste: (code: string) => void }): JSX.Element {
  const [text, setText] = useState('');
  return (
    <div class="mt-dt">
      <div class="mt-dt-head">
        <div class="mt-dt-title"><h2>Paste a build</h2><span class="mt-dt-where">A code, a link or a copied text</span></div>
        <button class="mt-sq mt-dt-x" aria-label="Close" onClick={onClose}><CloseI size={18} /></button>
      </div>
      <div class="mt-sh-load">
        <input type="text" value={text} placeholder="AOM1..." autocomplete="off" autocapitalize="off" spellcheck={false} aria-label="Build code"
          onInput={(e) => setText((e.currentTarget as HTMLInputElement).value)} />
      </div>
      <div class="mt-dt-act"><button class="mt-big mt-big-buy" disabled={!text.trim()} onClick={() => onPaste(text)}>Load<small>this machine follows it</small></button></div>
    </div>
  );
}

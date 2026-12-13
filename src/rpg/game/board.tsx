// The board screen: the renderer's canvas filling what the HUD and the dock leave, the frame loop, touch input,
// and the fight's events turned into what a player feels (level-ups, leaks, champions, the fallen gate).
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { FightApi, FightEvent, Result } from '../sim';
import type { WeaponId } from '../contract';
import { ELEMENT_RULES, RANGE_UNITS_PER_TILE, elementPointsAt } from '../contract';
import { EnemyDetails, dropEnemy } from './enemy';
import { newBuild, sheet } from '../model';
import { Dock } from './dock';
import { Hud, setUserPause } from './hud';
import { Overlays } from './overlays';
import { FIGHT_RULES } from '../sim';
import { atLeast1, gold, wline, wname, wshort } from './common';
import { soundFrame, ui } from './sound';
import {
  banner, boardFull, bump, cancelPlacing, clearUndo, done, drag, finishRun, hintOnce, gateHit, ghostTile, mode, moveCommand, moveQuote, offerUndo,
  pruneToasts, result, rev, run, saveRun, say, screensOpen, selectTower, selected, settings, settingsOpen, toasts, userPaused, enemyDetails, selectedEnemy,
} from './store';
import { sayAction } from './msg';
import { Portrait } from '../ui/portrait';
import { createView, towerIdOf, type BoardView } from './view';

const baseRange = new Map<WeaponId, number>();
function rangeOf(w: WeaponId): number {
  let r = baseRange.get(w);
  if (r === undefined) { r = sheet(newBuild(w, 1)).stats.range ?? 0; baseRange.set(w, r); }
  return r;
}

/** The renderer while the board is on screen (for the dock's ghost and the QA hooks). */
export let boardView: BoardView | null = null;

/* ---------------------------------------------------------------- zoom
 * The board's picture zooms from the whole board (1x) to 2x through the renderer's camera (src/rpg/view): a pinch
 * zooms about the point between the fingers and pans with them; while zoomed a one-finger (or mouse) drag that
 * starts on the board pans when no tower is being placed or moved; a double-tap on empty ground jumps to 1.6x there,
 * or back to the whole board; the mouse wheel zooms at the pointer; a 1x button in the stage's bottom-left corner
 * resets. While a tower is dragged from the tray or slid on the board near the stage's edge, the view scrolls that
 * way. Only the picture zooms: the HUD, the dock and the overlays stay. The zoom lasts the run; it is not saved. */

/** True while the board is zoomed in (the reset button shows). */
export const zoomedIn = signal(false);
/** Zoom of a double-tap in. */
const TAP_ZOOM = 1.6;

/** No gestures on the board while a sheet, the settings, the pause card or the result is up. */
function zoomBlocked(): boolean {
  return !!screensOpen.value || settingsOpen.value || userPaused.value || !!result.value;
}

let edgeArmed = 0;

/** While a tower is dragged near the stage's edge with more board beyond, the view scrolls that way (gently: up to
 *  about 9 px a frame, faster the nearer the edge). Returns true when it moved. */
function edgeScroll(v: BoardView, stage: HTMLElement, dt: number): boolean {
  const d = drag.value;
  if (!d) { edgeArmed = 0; return false; }
  if (d.y >= d.home) return false;
  const x = d.x, y = d.y - d.lift;
  if (!v.panBy || !v.zoom || v.zoom() <= 1.001) return false;
  const r = stage.getBoundingClientRect(), M = 44, k = 9 * Math.min(2, dt * 60);
  // armed once the tower has been over the board for 0.3 s (lifting it out of the tray crosses the bottom edge
  // quickly: that must not scroll; holding it at an edge does)
  if (edgeArmed < 0.3) { if (x > r.left && x < r.right && y > r.top && y < r.bottom) edgeArmed += dt; return false; }
  const sp = (inside: number) => inside >= M ? 0 : k * Math.min(1, (M - inside) / M + 0.15);
  const dx = sp(x - r.left) - sp(r.right - x), dy = sp(y - r.top) - sp(r.bottom - y);
  if (!dx && !dy) return false;
  v.panBy(dx, dy);
  return true;
}

/* ---------------------------------------------------------------- placing and moving (TOWER_UI.md 2.6, decision 4)
 * By tap: a tap on a weapon puts it "in the hand" (its tray button gold, the free pads lit, no ghost anywhere); a
 * tap on a lit pad places at once, and the message line carries Undo for 5 seconds of real time (the fight takes
 * the tower back with all its gold while its own rule allows). The weapon stays in the hand while the gold lasts.
 * A tap on a tower while a weapon is in the hand selects that tower and ends placing. Moving by tap is the same:
 * the pads lit, a tap on one moves the tower at once, with Undo.
 * By drag: see "dragging" below. */

type Tile = { c: number; r: number };

/** The fight's take back (SIM's command and its quote), when the fight has it. */
function takeBack(f: FightApi): { ok: () => boolean; run: () => Result } | null {
  const x = f as FightApi & { takeBackQuote?: () => { ok: boolean }; takeBack?: () => Result };
  if (!x.takeBack || !x.takeBackQuote) return null;
  return { ok: () => !!x.takeBackQuote?.().ok, run: () => x.takeBack!() };
}

/** Offers Undo for what was just done (the store's slot is the record, the message line shows it). */
function offerTakeBack(kind: 'place' | 'move', tower: number, text: string): void {
  const r = run;
  const tb = r ? takeBack(r.fight) : null;
  offerUndo(kind, tower, text);
  if (!r || !tb) { say(text, 'gold'); return; }
  const f = r.fight;
  sayAction({
    text, label: 'Undo',
    valid: () => run?.fight === f && tb.ok(),
    act: () => {
      clearUndo();
      if (run?.fight !== f) return;
      const res = tb.run();
      if (!done(res)) return;
      if (selected.value === tower && kind === 'place') selected.value = null;
      ui('deny');
      say(kind === 'place' ? 'Taken back: all its gold is yours again.' : 'Moved back: the fee is yours again.', 'info');
      bump();
    },
  });
}

/** The nearest free pad to a point on the board (tiles), within `max` tiles of its centre; null for none. */
function freePadNear(p: { x: number; y: number }, max: number): Tile | null {
  const r = run;
  if (!r) return null;
  const f = r.fight;
  const c0 = Math.floor(p.x), r0 = Math.floor(p.y);
  let best: Tile | null = null, bd = max * max;
  const reach = Math.ceil(max) + 1;
  for (let rr = r0 - reach; rr <= r0 + reach; rr++) for (let c = c0 - reach; c <= c0 + reach; c++) {
    if (c < 0 || rr < 0 || c >= f.cols || rr >= f.rows || !f.buildable(c, rr) || f.towerAt(c, rr)) continue;
    const d = (c + 0.5 - p.x) ** 2 + (rr + 0.5 - p.y) ** 2;
    if (d < bd) { bd = d; best = { c, r: rr }; }
  }
  return best;
}

/** Puts a weapon in the hand (or, with the same weapon again, puts it down). */
export function chooseWeapon(w: WeaponId): void {
  const r = run;
  if (!r || r.fight.over) return;
  const m = mode.value;
  if (m.kind === 'place' && m.weapon === w) { cancelPlacing(); bump(); return; }
  if (m.kind === 'move') { say('Finish moving first: tap a lit pad, or Cancel.', 'info'); return; }
  const q = r.fight.placeQuote();
  if (!q.ok || !q.afford) { ui('deny'); say(q.reason, 'bad'); return; }
  selectTower(null);
  selectedEnemy.value = null;
  mode.value = { kind: 'place', weapon: w };
  ghostTile.value = null;
  // what the weapon does, in the data's words, on the message line for a moment (the bar keeps the price)
  say(`${wshort(w)}: ${wline(w)}`, 'weapon', undefined, 3.5);
  bump();
}

/** Places a tower at once. `keep`: the weapon stays in the hand while the gold lasts (a tap); a drop empties it. */
function placeAt(w: WeaponId, c: number, rr: number, keep: boolean): boolean {
  const r = run;
  if (!r) return false;
  const f = r.fight;
  const res = f.place(w, c, rr);
  if (!done(res) || !res.ok) return false;
  ui('place');
  // the first tower sends wave 1 at once: the run starts with something to watch
  if (!f.started) done(f.callWave());
  const q = f.placeQuote();
  if (keep && q.ok && q.afford) ghostTile.value = null;
  else cancelPlacing();
  offerTakeBack('place', res.tower.id, `${wshort(w)} placed for ${gold(res.cost)} gold.`);
  // the first tower: why the next one costs more (it waits under the Undo line, then has the line to itself)
  if (f.towers.length === 1) {
    const pct = Math.round((FIGHT_RULES.PRICE.growth - 1) * 100);
    hintOnce('price', `Next tower: ${gold(f.placeQuote().cost)} gold. Each tower costs ${pct}% more, whatever the weapon.`, 'info', undefined, 10);
  }
  bump();
  return true;
}

/** Moves a tower at once to a free pad; the tower stays selected. */
function moveTo(id: number, c: number, rr: number): boolean {
  const r = run;
  if (!r) return false;
  const f = r.fight, mv = moveCommand(f), t = f.tower(id);
  if (!mv || !t) { cancelPlacing(); bump(); return false; }
  const fee = moveQuote(f, id, c, rr)?.cost ?? 0;
  const res = mv(id, c, rr);
  if (!done(res) || !res.ok) return false;
  ui('place');
  cancelPlacing();
  selected.value = id;
  offerTakeBack('move', id, `${wshort(t.weapon)} moved for ${gold(fee)} gold.`);
  bump();
  return true;
}

/** Starts moving the selected tower: the free pads light, the bar says the fee. */
export function beginMove(id: number): void {
  const r = run;
  if (!r || !moveCommand(r.fight) || !r.fight.tower(id)) return;
  mode.value = { kind: 'move', tower: id };
  ghostTile.value = null;
  bump();
}

/* ---------------------------------------------------------------- dragging a tower onto the board
 * A weapon is dragged from the tray (tray.tsx): the tower follows the finger and stands where the finger lets go.
 * A finger hides what is under it, so the tower is shown DRAG_LIFT pixels above the finger; a mouse pointer hides
 * nothing. A point that is not on a free pad (the lane, a taken pad, just beside the board) takes the nearest free
 * pad within SNAP tiles, so a drop does not need to be exact on a small screen. At the pad the renderer shows the
 * tower, its ring and the lane inside the ring lit; a label above it says the weapon, the price and how many lane
 * tiles it reaches. Off a pad: "Not here: use a lit pad". Over the tray: the zone "Bring it back here to cancel".
 * Nothing is spent unless the finger lets go on a pad. */

/** Pixels the dragged tower stands above a finger. */
export const DRAG_LIFT = 52;
/** A point this far (in tiles) from a free pad's centre takes that pad. */
const SNAP = 1.3;
/** A tap this far (in tiles) from a free pad's centre takes that pad (a finger is not exact). */
const TAP_SNAP = 0.75;

/** Where a dragged tower is over the board but not near a free pad (client px, at the tower), else null: the
 *  words "Not here: use a lit pad" stand there. */
export const dragOff = signal<{ x: number; y: number } | null>(null);

/** The pad a dragged tower would stand on with the pointer at (x, y): `over` is false when the pointer is off the
 *  board (or still over the tray: at or below `home`). */
function dragPad(x: number, y: number, lift: number, home = Infinity): { pad: Tile | null; over: boolean } {
  const v = boardView, r = run;
  if (!v || !r || y >= home) return { pad: null, over: false };
  const f = r.fight;
  const p = v.pointAt(x, y - lift);
  // off the board (the dock, the top bar): no pad. Half a tile of margin, so that the edge rows are easy to reach.
  if (p.x < -0.5 || p.y < -0.5 || p.x > f.cols + 0.5 || p.y > f.rows + 0.5) return { pad: null, over: false };
  return { pad: freePadNear(p, SNAP), over: true };
}

function sameTile(a: Tile | null, b: Tile | null): boolean {
  return a === b || (!!a && !!b && a.c === b.c && a.r === b.r);
}

/** Starts dragging a weapon from the tray. False (with the reason said) when a tower cannot be placed now. */
export function beginDrag(w: WeaponId, x: number, y: number, touch: boolean): boolean {
  const r = run;
  if (!r || r.fight.over || screensOpen.value) return false;
  if (mode.value.kind === 'move') { say('Finish moving first: tap a lit pad, or Cancel.', 'info'); return false; }
  const q = r.fight.placeQuote();
  if (!q.ok || !q.afford) { say(q.reason, 'bad'); ui('deny'); return false; }
  const lift = touch ? DRAG_LIFT : 0;
  // the board's bottom pads lie within the lift above the tray: while the finger is over the tray the tower is
  // still "in the hand", not on those pads
  const home = document.querySelector('.rg-tray')?.getBoundingClientRect().top ?? Infinity;
  selected.value = null;
  // the weapon's line from a tap before goes: the label at the tower says what matters now
  if (toasts.value.some((t) => t.kind === 'weapon')) toasts.value = toasts.value.filter((t) => t.kind !== 'weapon');
  mode.value = { kind: 'place', weapon: w };
  drag.value = { weapon: w, x, y, lift, home };
  const d = dragPad(x, y, lift, home);
  ghostTile.value = d.pad;
  dragOff.value = d.over && !d.pad ? { x, y: y - lift } : null;
  bump();
  return true;
}

/** The dragged tower follows the pointer. */
export function moveDrag(x: number, y: number): void {
  const d = drag.value;
  if (!d) return;
  drag.value = { ...d, x, y };
  const t = dragPad(x, y, d.lift, d.home);
  const off = t.over && !t.pad ? { x, y: y - d.lift } : null;
  if (!!off !== !!dragOff.value || off) dragOff.value = off;
  if (!sameTile(t.pad, ghostTile.value)) { ghostTile.value = t.pad; bump(); }
}

/** The pointer lets go: on a free pad the tower is placed (with Undo); anywhere else nothing is spent. */
export function dropDrag(x: number, y: number): void {
  const d = drag.value, r = run;
  if (!d) return;
  const t = r ? dragPad(x, y, d.lift, d.home) : { pad: null, over: false };
  drag.value = null;
  dragOff.value = null;
  if (r && t.pad && placeAt(d.weapon, t.pad.c, t.pad.r, false)) return;
  cancelPlacing();
  say(y >= d.home ? 'Put back. Nothing spent.' : 'Not placed. Nothing spent.', 'info', undefined, 1.8);
  bump();
}

/** The drag ended without a drop (the browser took the touch away). */
export function abortDrag(): void {
  if (!drag.value) return;
  dragOff.value = null;
  cancelPlacing();
  bump();
}

/** The dragged tower's picture at the finger while it is not over a pad (at a pad the renderer draws it). */
function DragChip(): JSX.Element | null {
  const d = drag.value;
  if (!d || ghostTile.value) return null;
  const home = d.y >= d.home;
  return (
    <div class="rg-drag" style={{ left: `${d.x}px`, top: `${d.y - (home ? 26 : d.lift)}px` }} aria-hidden="true">
      <Portrait weapon={d.weapon} spec={null} secondary={null} class="rg-drag-pic" label="" />
    </div>
  );
}

/** Lane tiles a weapon at a pad reaches (the length of lane inside its ring, rounded). */
function laneTilesAt(w: WeaponId, c: number, rr: number): number {
  const r = run;
  if (!r) return 0;
  const L = r.fight.lane, R = rangeOf(w) / RANGE_UNITS_PER_TILE, n = L.px.length;
  let len = 0;
  for (let i = 1; i < n; i++) {
    const mx = (L.px[i] + L.px[i - 1]) / 2, my = (L.py[i] + L.py[i - 1]) / 2;
    if (Math.hypot(mx - c - 0.5, my - rr - 0.5) <= R) len += Math.hypot(L.px[i] - L.px[i - 1], L.py[i] - L.py[i - 1]);
  }
  return Math.round(len);
}

/** A point of the board (tiles) on the screen (client px), and the size of a tile there. */
function boardToScreen(x: number, y: number): { x: number; y: number; tile: number } | null {
  const v = boardView;
  if (!v) return null;
  // pointAt is the screen to board map of the camera (a scale and a shift): two points give its inverse
  const a = v.pointAt(0, 0), b = v.pointAt(100, 100);
  const kx = (b.x - a.x) / 100, ky = (b.y - a.y) / 100;
  if (!(kx > 0) || !(ky > 0)) return null;
  return { x: (x - a.x) / kx, y: (y - a.y) / ky, tile: 1 / kx };
}

/** The label over a dragged tower at its pad, and "Not here" off a pad. Placed every frame by the board's loop. */
let labelEl: HTMLDivElement | null = null;
function placeLabel(): void {
  const el = labelEl, d = drag.value, g = ghostTile.value;
  if (!el) return;
  if (!d || !g) return;
  const p = boardToScreen(g.c + 0.5, g.r + 0.5);
  if (!p) return;
  const half = Math.min(150, el.offsetWidth / 2 + 4);
  const x = Math.max(half, Math.min(window.innerWidth - half, p.x));
  const y = Math.max(52, p.y - p.tile * 0.95);
  el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)`;
}

function DragLabel(): JSX.Element | null {
  void rev.value;
  const d = drag.value, g = ghostTile.value, off = dragOff.value, r = run;
  if (!d || !r) return null;
  if (g) {
    const q = r.fight.placeQuote();
    const n = laneTilesAt(d.weapon, g.c, g.r);
    return (
      <div class="rg-plabel" ref={(e) => { labelEl = e; placeLabel(); }} aria-live="polite">
        {wshort(d.weapon)} · <b>{gold(q.cost)}</b> gold · reaches <b>{n}</b> lane {n === 1 ? 'tile' : 'tiles'}
      </div>
    );
  }
  if (off) {
    const x = Math.max(90, Math.min(window.innerWidth - 90, off.x));
    return <div class="rg-plabel is-bad" style={{ transform: `translate(${Math.round(x)}px, ${Math.round(Math.max(52, off.y - 34))}px) translate(-50%, -100%)` }} role="status">Not here: use a lit pad</div>;
  }
  return null;
}

/** The board's height is the short side on a phone; the renderer leaves half a tile empty above and below the
 *  board. The canvas reaches that far under the HUD and the dock, so the tiles get those pixels. */
function fitBleed(wrap: HTMLElement): void {
  const r = run;
  if (!r) return;
  const f = r.fight;
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (w <= 0 || h <= 0) return;
  const S = Math.min(w / f.cols, h / f.rows);
  const bleed = Math.max(0, Math.floor((S * (f.rows + 1) - h) / 2));
  wrap.style.setProperty('--bleed', `${bleed}px`);
}

export function Board(): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current, wrap = wrapRef.current, r0 = run;
    if (!canvas || !wrap || !r0) return;
    const view = createView(canvas, r0.fight);
    boardView = view;
    view.quality(settings.value.graphics);
    view.effects?.(settings.value.effects);
    zoomedIn.value = false;
    let raf = 0, last = performance.now(), lastHud = 0, quality = settings.value.graphics, effects = settings.value.effects;
    const ro = new ResizeObserver(() => { fitBleed(wrap); view.resize(); });
    fitBleed(wrap); view.resize();
    ro.observe(wrap);
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const r = run;
      if (!r) return;
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const f = r.fight;
      if (f.started && !f.paused && !f.over) r.played += dt;
      f.frame(dt);
      handle(r.events.drain());
      // the selection and the ghost, every frame (cheap)
      const sel = selected.value;
      view.select(sel !== null && f.tower(sel) ? sel : null);
      view.ghost(ghost());
      // a weapon in the hand, a tower dragged or moved: the free pads are lit (no ghost until a drag is at a pad)
      view.buildMarks?.(drag.value !== null || mode.value.kind !== 'none');
      if (settings.value.graphics !== quality) { quality = settings.value.graphics; view.quality(quality); }
      if (settings.value.effects !== effects) { effects = settings.value.effects; view.effects?.(effects); }
      // the tapped enemy shows its element marks while its card is up
      view.tapEnemy?.(selectedEnemy.value);
      // a dragged tower near the edge scrolls the zoomed view; the pad under it follows
      if (edgeScroll(view, wrap, dt)) { const d = drag.value; if (d) moveDrag(d.x, d.y); }
      view.draw(dt);
      placeLabel();
      const zi = (view.zoom?.() ?? 1) > 1.01;
      if (zi !== zoomedIn.value) zoomedIn.value = zi;
      soundFrame();
      if (now - lastHud > 100) { lastHud = now; pruneToasts(); if (banner.value && banner.value.until < now) banner.value = null; bump(); }
    };
    raf = requestAnimationFrame(loop);
    const onHide = () => { if (document.visibilityState === 'hidden') saveRun(); };
    // a desktop window: Escape steps back (sheet, placing, selection), Space pauses
    const onKey = (e: KeyboardEvent) => {
      if (screensOpen.value || result.value) return;
      if (e.key === 'Escape') {
        if (mode.value.kind !== 'none') cancelPlacing();
        else selected.value = null;
        bump();
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); setUserPause(!userPaused.value); }
    };
    window.addEventListener('keydown', onKey);
    // the page itself never zooms or scrolls from the board's gestures (iOS WebKit: its own pinch gesture events,
    // and two-finger moves; the canvas also has touch-action: none and the viewport tag says user-scalable=no)
    const noPage = (e: Event) => e.preventDefault();
    const noPinch = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(t, noPage, { passive: false });
    canvas.addEventListener('touchmove', noPinch, { passive: false });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', saveRun);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); view.destroy(); boardView = null;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('keydown', onKey);
      for (const t of ['gesturestart', 'gesturechange', 'gestureend']) document.removeEventListener(t, noPage);
      canvas.removeEventListener('touchmove', noPinch);
      window.removeEventListener('pagehide', saveRun);
    };
  }, []);

  // ---- touch: a tap is a short press that hardly moved (placing and moving act on a tap: see "placing" above).
  // Two fingers pinch-zoom and pan; while zoomed, a one-finger drag that began on the board pans (see "zoom").
  const down = useRef<{ x: number; y: number; lx: number; ly: number; t: number; id: number; slid: boolean; pan: boolean } | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; cx: number; cy: number } | null>(null);
  const pinchInfo = () => {
    const ps = [...fingers.current.values()];
    const a = ps[0], b = ps[1];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
  };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size >= 2) {
      // a second finger: a pinch, never a tap or a pan
      down.current = null;
      if (!zoomBlocked() && !drag.value) pinch.current = pinchInfo();
      return;
    }
    if (pinch.current) return;
    down.current = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), id: e.pointerId, slid: false, pan: false };
  };
  const onMove = (e: PointerEvent) => {
    const v = boardView;
    if (!v) return;
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pc = pinch.current;
    if (pc) {
      if (fingers.current.size < 2) return;
      const n = pinchInfo();
      v.zoomBy?.(n.d / pc.d, n.cx, n.cy);
      v.panBy?.(n.cx - pc.cx, n.cy - pc.cy);
      pinch.current = n;
      return;
    }
    const d = down.current;
    // zoomed: a drag that began on the board pans it (a mouse only with its button held); a press that slid is
    // never a tap
    if (!d || d.id !== e.pointerId || (e.pointerType === 'mouse' && !(e.buttons & 1))) return;
    if (!d.pan) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 14) return;
      d.slid = true;
      if ((v.zoom?.() ?? 1) <= 1.001 || zoomBlocked()) return;
      d.pan = true;
    }
    v.panBy?.(e.clientX - d.lx, e.clientY - d.ly);
    d.lx = e.clientX; d.ly = e.clientY;
  };
  const lift = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (pinch.current && fingers.current.size < 2) { pinch.current = null; down.current = null; }
  };
  const onUp = (e: PointerEvent) => {
    const wasPinch = !!pinch.current || fingers.current.size >= 2;
    lift(e);
    const d = down.current;
    down.current = null;
    if (wasPinch || !d || d.id !== e.pointerId || d.pan) return;
    // only a press that began on the board counts (a tap that closed a sheet began on the sheet)
    if (d.slid || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14 || performance.now() - d.t > 700) return;
    tap(e.clientX, e.clientY, e.pointerType === 'mouse', e.timeStamp);
  };
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    if (zoomBlocked() || !boardView?.zoomBy) return;
    boardView.zoomBy(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) * 0.0025), e.clientX, e.clientY);
  };

  return (
    <div class="rg-board">
      <Hud />
      <div class="rg-stage" ref={wrapRef}>
        <canvas ref={canvasRef} class="rg-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={(e) => { lift(e); down.current = null; }} onWheel={onWheel}
          onDblClick={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()} />
        {zoomedIn.value && (
          <button type="button" class="rg-zoom-reset" aria-label="Show the whole board" onClick={() => boardView?.resetZoom?.(true)}>1x</button>
        )}
        <Overlays.Stage />
      </div>
      <Dock />
      <EnemyDetails />
      <Overlays.Top />
      <DragLabel />
      <DragChip />
    </div>
  );
}

function ghost() {
  const r = run, m = mode.value, g = ghostTile.value;
  if (!r || !g || m.kind === 'none') return null;
  const f = r.fight;
  if (m.kind === 'place') {
    const q = f.placeQuote();
    const ok = f.buildable(g.c, g.r) && !f.towerAt(g.c, g.r) && q.ok && q.afford;
    return { weapon: m.weapon, c: g.c, r: g.r, ok, range: rangeOf(m.weapon) / RANGE_UNITS_PER_TILE };
  }
  const t = f.tower(m.tower);
  if (!t) return null;
  const q = moveQuote(f, t.id, g.c, g.r);
  const ok = q ? q.ok && q.afford : f.buildable(g.c, g.r) && !f.towerAt(g.c, g.r);
  return { weapon: t.weapon, c: g.c, r: g.r, ok, range: (t.sheet.stats.range ?? 0) / RANGE_UNITS_PER_TILE };
}

/** `when` is the touch's own time stamp: a double tap is judged by when the fingers lifted, not by when a busy
 *  frame got round to handling them. */
function tap(x: number, y: number, mouse: boolean, when = performance.now()): void {
  const r = run, v = boardView;
  if (!r || !v || r.fight.over || screensOpen.value) return;
  const m = mode.value;
  if (m.kind !== 'none') {
    // a weapon in the hand: a tap on a tower selects that tower and ends placing (no need to press Done first)
    const hit = m.kind === 'place' ? towerIdOf(v.towerAt(x, y)) : null;
    if (hit !== null) { selectTower(hit); return; }
    // a tap on a lit pad (or within a finger's slack of one) acts at once, with Undo
    const pad = freePadNear(v.pointAt(x, y), mouse ? 0.71 : TAP_SNAP);
    if (!pad) { ui('deny'); say('Not here: use a lit pad.', 'bad', undefined, 1.8); bump(); return; }
    if (m.kind === 'place') placeAt(m.weapon, pad.c, pad.r, true);
    else moveTo(m.tower, pad.c, pad.r);
    return;
  }
  const id = towerIdOf(v.towerAt(x, y));
  // no tower there: the nearest enemy close to the finger gets its card in the dock (pads are never on the lane);
  // the renderer shows that enemy's element marks (board loop: tapEnemy)
  if (id === null) {
    const en = v.enemyAt?.(x, y) ?? enemyNear(x, y);
    if (en !== null) {
      lastTap = null;
      selected.value = null;
      selectedEnemy.value = en; enemyDetails.value = false;
      bump();
      return;
    }
    if (selectedEnemy.value !== null) dropEnemy();
    // empty ground: a second tap within a moment, near the first, zooms in there (or back out to the whole board)
    const now = when, lt = lastTap;
    if (lt && now - lt.t < 350 && Math.hypot(x - lt.x, y - lt.y) < 36 && v.zoomAt && !zoomBlocked()) {
      lastTap = null;
      if ((v.zoom?.() ?? 1) > 1.01) v.resetZoom?.(true); else v.zoomAt(x, y, TAP_ZOOM, true);
      selectTower(null);
      return;
    }
    lastTap = { x, y, t: now };
  } else lastTap = null;
  selectTower(id !== null && id === selected.value ? null : id);
}
let lastTap: { x: number; y: number; t: number } | null = null;

/** The living enemy nearest to a screen point, within its body and about 24 px of slack; null for none. */
function enemyNear(x: number, y: number): number | null {
  const r = run, v = boardView;
  if (!r || !v) return null;
  const p = v.pointAt(x, y);
  const a = v.pointAt(x + 24, y);
  const slack = Math.abs(a.x - p.x);
  let best: number | null = null, bd = Infinity;
  for (const e of r.fight.enemies) {
    if (!e.alive) continue;
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < e.r + slack && d < bd) { bd = d; best = e.id; }
  }
  return best;
}

/* ---------------------------------------------------------------- events */

let leakSum = 0, leakUntil = 0;
const levelled = new Map<number, number>();

function handle(evs: readonly FightEvent[]): void {
  const r = run;
  if (!r || evs.length === 0) return;
  const f = r.fight;
  const now = performance.now();
  levelled.clear();
  for (const e of evs) {
    switch (e.type) {
      case 'levelUp': levelled.set(e.tower, e.amount); break;
      case 'leak':
        if (now > leakUntil) leakSum = 0;
        leakSum += e.amount; leakUntil = now + 1800; gateHit.value = now;
        say(`Leak! The gate loses ${atLeast1(leakSum)}`, 'bad', -1, 1.8);
        break;
      case 'waveStart':
        if (e.name === 'champion' || e.name === 'boss') {
          banner.value = { text: e.name === 'boss' ? `Boss wave ${e.amount}` : `Champion wave ${e.amount}`, sub: e.name === 'boss' ? 'A boss and its champions are coming.' : 'A champion leads this wave.', kind: e.name, until: now + 1200 };
        }
        break;
      case 'bossSpawn': {
        const en = f.enemy(e.enemy);
        const boss = en?.rank === 'boss';
        say(boss ? 'The boss is on the lane!' : 'A champion is on the lane!', 'wave', -2, 2.4);
        break;
      }
      case 'waveClear':
        say(`Wave ${e.amount} cleared${Math.round(e.r) >= 1 ? ` · gate +${Math.round(e.r)}` : ''}`, 'wave', -3, 1.6);
        if (boardFull(f)) hintOnce('full', 'The board is full: gold now buys levels. Tap a tower, then Train +1, or tap your gold to train them all.', 'info', undefined, 6);
        saveRun(); break;
      case 'gameOver': finish(); break;
      default: break;
    }
  }
  for (const [id, lv] of levelled) {
    const t = f.tower(id);
    if (!t) continue;
    const pts = t.pointsFree;
    if (pts > 0 && run && !run.hints.has('level')) {
      // the first level-up of the run says why towers grow and what to do with it
      hintOnce('level', `${wname(t.weapon)} reached level ${lv} by fighting: +1 point, shown on the tower. Tap it, then Skills.`, 'level', id, 5);
      continue;
    }
    // an element point comes at every even level from 14 (the element's own pool); at 14 a tower with a form can take one
    const elNew = elementPointsAt(lv) > elementPointsAt(lv - 1) && !!t.sheet.spec;
    const elText = !elNew ? '' : t.build.element ? ' · +1 element point' : lv === ELEMENT_RULES.level ? ' · choose an element' : '';
    say(`${wname(t.weapon)} reached level ${lv}${pts > 0 ? ` · ${pts} ${pts === 1 ? 'point' : 'points'} to spend` : ''}${elText}`, 'level', id, elText ? 4 : 3);
  }
}

function finish(): void { finishRun(); }


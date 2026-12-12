// The board screen: the renderer's canvas filling what the HUD and the dock leave, the frame loop, touch input,
// and the fight's events turned into what a player feels (level-ups, leaks, champions, the fallen gate).
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { FightEvent } from '../sim';
import type { WeaponId } from '../contract';
import { ELEMENT_RULES, RANGE_UNITS_PER_TILE, elementPointsAt } from '../contract';
import { EnemyDetails, dropEnemy } from './enemy';
import { newBuild, sheet } from '../model';
import { Dock } from './dock';
import { Hud, setUserPause } from './hud';
import { Overlays } from './overlays';
import { FIGHT_RULES } from '../sim';
import { atLeast1, wline, wname, wshort } from './common';
import { soundFrame, ui } from './sound';
import {
  banner, boardFull, bump, cancelPlacing, done, drag, finishRun, hintOnce, gateHit, ghostTile, mode, moveCommand, moveQuote, pruneToasts, result, run,
  saveRun, say, screensOpen, selectTower, selected, settings, settingsOpen, userPaused, enemyDetails, selectedEnemy,
} from './store';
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

/** The point a dragged or slid tower stands at (client px), for edge scrolling; null when nothing is carried. */
let carried: { x: number; y: number } | null = null;
let edgeArmed = 0;

/** While a tower is carried near the stage's edge with more board beyond, the view scrolls that way (gently: up to
 *  about 9 px a frame, faster the nearer the edge). Returns true when it moved. */
function edgeScroll(v: BoardView, stage: HTMLElement, dt: number): boolean {
  const d = drag.value;
  let x: number, y: number;
  if (d) { if (d.y >= d.home) return false; x = d.x; y = d.y - d.lift; }
  else if (carried) { x = carried.x; y = carried.y; }
  else { edgeArmed = 0; return false; }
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

/** The free pad where a weapon covers the most lane: where the ghost first stands when a weapon is chosen, so that
 *  the free pads light up at once (the renderer draws them while a ghost is shown) with a sensible spot to start. */
export function bestTile(w: WeaponId): { c: number; r: number } | null {
  const r = run;
  if (!r) return null;
  const f = r.fight, L = f.lane, R = rangeOf(w) / RANGE_UNITS_PER_TILE;
  let best: { c: number; r: number } | null = null, bestN = -1;
  const step = Math.max(1, Math.floor(L.px.length / 400));
  for (let y = 0; y < f.rows; y++) for (let x = 0; x < f.cols; x++) {
    if (!f.buildable(x, y) || f.towerAt(x, y)) continue;
    let n = 0;
    for (let i = 0; i < L.px.length; i += step) if (Math.hypot(L.px[i] - x - 0.5, L.py[i] - y - 0.5) <= R) n++;
    if (n > bestN) { bestN = n; best = { c: x, r: y }; }
  }
  return best;
}

/** Chooses a weapon to place (or, with the same weapon again, stops placing). */
export function chooseWeapon(w: WeaponId): void {
  const m = mode.value;
  if (m.kind === 'place' && m.weapon === w) { cancelPlacing(); bump(); return; }
  selected.value = null;
  mode.value = { kind: 'place', weapon: w };
  ghostTile.value = bestTile(w);
  // what the weapon does, in the data's words, in the message line for a moment
  say(`${wshort(w)}: ${wline(w)}`, 'weapon', undefined, 4.5);
  bump();
}

/* ---------------------------------------------------------------- dragging a tower onto the board
 * A weapon is dragged from the tray (dock.tsx): the tower follows the finger and stands where the finger lets go.
 * A finger hides what is under it, so the tower is shown DRAG_LIFT pixels above the finger; a mouse pointer hides
 * nothing. A point that is not on a free pad (the lane, a taken pad, just beside the board) takes the nearest free
 * pad within SNAP tiles, so a drop does not need to be exact on a small screen. */

/** Pixels the dragged tower stands above a finger. */
export const DRAG_LIFT = 52;
/** A point this far (in tiles) from a free pad's centre takes that pad. */
const SNAP = 1.3;

/** The pad a dragged tower would stand on with the pointer at (x, y), or null when the pointer is off the board
 *  (or still over the tray: at or below `home`). */
function dragTile(x: number, y: number, lift: number, home = Infinity): { c: number; r: number } | null {
  const v = boardView, r = run;
  if (!v || !r || y >= home) return null;
  const f = r.fight;
  const p = v.pointAt(x, y - lift);
  // off the board (the dock, the HUD): no pad. Half a tile of margin, so that the edge rows are easy to reach.
  if (p.x < -0.5 || p.y < -0.5 || p.x > f.cols + 0.5 || p.y > f.rows + 0.5) return null;
  const free = (c: number, rr: number) => c >= 0 && rr >= 0 && c < f.cols && rr < f.rows && f.buildable(c, rr) && !f.towerAt(c, rr);
  const c0 = Math.min(f.cols - 1, Math.max(0, Math.floor(p.x))), r0 = Math.min(f.rows - 1, Math.max(0, Math.floor(p.y)));
  if (free(c0, r0)) return { c: c0, r: r0 };
  let best: { c: number; r: number } | null = null, bd = SNAP * SNAP;
  for (let rr = r0 - 2; rr <= r0 + 2; rr++) for (let c = c0 - 2; c <= c0 + 2; c++) {
    if (!free(c, rr)) continue;
    const d = (c + 0.5 - p.x) ** 2 + (rr + 0.5 - p.y) ** 2;
    if (d < bd) { bd = d; best = { c, r: rr }; }
  }
  // no free pad near: the tile itself, shown as refused
  return best ?? { c: c0, r: r0 };
}

function sameTile(a: { c: number; r: number } | null, b: { c: number; r: number } | null): boolean {
  return a === b || (!!a && !!b && a.c === b.c && a.r === b.r);
}

/** Starts dragging a weapon from the tray. False (with the reason said) when a tower cannot be placed now. */
export function beginDrag(w: WeaponId, x: number, y: number, touch: boolean): boolean {
  const r = run;
  if (!r || r.fight.over || screensOpen.value) return false;
  if (mode.value.kind === 'move') { say('Finish moving first: Move or Cancel.', 'info'); return false; }
  const q = r.fight.placeQuote();
  if (!q.ok || !q.afford) { say(q.reason, 'bad'); ui('deny'); return false; }
  const lift = touch ? DRAG_LIFT : 0;
  // the board's bottom pads lie within the lift above the tray: while the finger is over the tray the tower is
  // still "in the hand", not on those pads
  const home = document.querySelector('.rg-tray')?.getBoundingClientRect().top ?? Infinity;
  selected.value = null;
  mode.value = { kind: 'place', weapon: w };
  drag.value = { weapon: w, x, y, lift, home };
  ghostTile.value = dragTile(x, y, lift, home);
  bump();
  return true;
}

/** The dragged tower follows the pointer. */
export function moveDrag(x: number, y: number): void {
  const d = drag.value;
  if (!d) return;
  drag.value = { ...d, x, y };
  const t = dragTile(x, y, d.lift, d.home);
  if (!sameTile(t, ghostTile.value)) { ghostTile.value = t; bump(); }
}

/** The pointer lets go: on a free pad the tower is placed; off the board nothing happens; elsewhere it says why not. */
export function dropDrag(x: number, y: number): void {
  const d = drag.value, r = run;
  if (!d) return;
  const t = r ? dragTile(x, y, d.lift, d.home) : null;
  drag.value = null;
  if (!r || !t) { cancelPlacing(); bump(); return; }
  const f = r.fight;
  ghostTile.value = t;
  if (f.buildable(t.c, t.r) && !f.towerAt(t.c, t.r)) {
    confirmGhost();
    cancelPlacing();
  } else {
    cancelPlacing();
    ui('deny');
    say('Not there: drop it on a lit pad.', 'bad');
  }
  bump();
}

/** The drag ended without a drop (the browser took the touch away). */
export function abortDrag(): void {
  if (!drag.value) return;
  cancelPlacing();
  bump();
}

/** The dragged tower's picture at the finger while it is not over the board (over the board the renderer draws it). */
function DragChip(): JSX.Element | null {
  const d = drag.value;
  if (!d || ghostTile.value) return null;
  return (
    <div class="rg-drag" style={{ left: `${d.x}px`, top: `${d.y - d.lift}px` }} aria-hidden="true">
      <Portrait weapon={d.weapon} spec={null} secondary={null} class="rg-drag-pic" label="" />
    </div>
  );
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
      // a tower dragged from the tray that is not over the board yet: the free pads are lit all the same
      view.buildMarks?.(drag.value !== null);
      if (settings.value.graphics !== quality) { quality = settings.value.graphics; view.quality(quality); }
      if (settings.value.effects !== effects) { effects = settings.value.effects; view.effects?.(effects); }
      // the tapped enemy shows its element marks while its card is up
      view.tapEnemy?.(selectedEnemy.value);
      // a carried tower near the edge scrolls the zoomed view; the pad under it follows
      if (edgeScroll(view, wrap, dt)) {
        const d = drag.value;
        if (d) moveDrag(d.x, d.y);
        else if (carried) { const t = dragTile(carried.x, carried.y, 0); if (t && !sameTile(t, ghostTile.value)) { ghostTile.value = t; bump(); } }
      }
      view.draw(dt);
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

  // ---- touch: a tap is a short press that hardly moved; a mouse hover moves the ghost while placing; a finger
  // that slides over the board while placing or moving carries the ghost with it (a look at ranges: letting go
  // leaves the ghost there, and a tap on it or the bar's button confirms as before). Two fingers pinch-zoom and pan;
  // while zoomed, a drag with nothing to place pans (see "zoom" above).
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
      down.current = null; carried = null;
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
    if (mode.value.kind === 'none') {
      // zoomed: a drag that began on the board pans it (a mouse only with its button held)
      if (!d || d.id !== e.pointerId || (e.pointerType === 'mouse' && !(e.buttons & 1))) return;
      if (!d.pan) {
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 14 || (v.zoom?.() ?? 1) <= 1.001 || zoomBlocked()) return;
        d.pan = true;
      }
      v.panBy?.(e.clientX - d.lx, e.clientY - d.ly);
      d.lx = e.clientX; d.ly = e.clientY;
      return;
    }
    if (e.pointerType === 'mouse') {
      const t = v.tileAt(e.clientX, e.clientY);
      if (t && !sameTile(t, ghostTile.value)) ghostTile.value = t;
      return;
    }
    if (!d || d.id !== e.pointerId) return;
    if (!d.slid && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= 14) return;
    d.slid = true;
    carried = { x: e.clientX, y: e.clientY - DRAG_LIFT };
    const t = dragTile(e.clientX, e.clientY, DRAG_LIFT);
    if (t && !sameTile(t, ghostTile.value)) { ghostTile.value = t; bump(); }
  };
  const lift = (e: PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (pinch.current && fingers.current.size < 2) { pinch.current = null; down.current = null; }
  };
  const onUp = (e: PointerEvent) => {
    const wasPinch = !!pinch.current || fingers.current.size >= 2;
    lift(e);
    carried = null;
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
          onPointerCancel={(e) => { lift(e); down.current = null; carried = null; }} onWheel={onWheel}
          onDblClick={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()} />
        {zoomedIn.value && (
          <button type="button" class="rg-zoom-reset" aria-label="Show the whole board" onClick={() => boardView?.resetZoom?.(true)}>1x</button>
        )}
        <Overlays.Stage />
      </div>
      <Dock />
      <EnemyDetails />
      <Overlays.Top />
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

/** Placing or moving to the ghost's tile. */
export function confirmGhost(): void {
  const r = run, m = mode.value, g = ghostTile.value;
  if (!r || !g) return;
  const f = r.fight;
  if (m.kind === 'place') {
    const res = f.place(m.weapon, g.c, g.r);
    if (done(res) && res.ok) {
      ui('place');
      // the weapon stays chosen for the next tower; its ghost moves to the next best pad
      ghostTile.value = bestTile(m.weapon);
      // the first tower sends wave 1 at once: the run starts with something to watch
      if (!f.started) done(f.callWave());
      // no sheet opens by itself: the tower's point waits behind the star and the prompt above the tray
      if (f.towers.length === 1) {
        const pct = Math.round((FIGHT_RULES.PRICE.growth - 1) * 100);
        hintOnce('price', `Next tower: ${f.placeQuote().cost} gold. Each tower costs ${pct}% more, whatever the weapon.`, 'info', undefined, 6);
      }
    }
  } else if (m.kind === 'move') {
    const mv = moveCommand(f);
    if (!mv) return;
    if (done(mv(m.tower, g.c, g.r))) { ghostTile.value = null; mode.value = { kind: 'none' }; selected.value = m.tower; }
  }
}

/** `when` is the touch's own time stamp: a double tap is judged by when the fingers lifted, not by when a busy
 *  frame got round to handling them. */
function tap(x: number, y: number, mouse: boolean, when = performance.now()): void {
  const r = run, v = boardView;
  if (!r || !v || r.fight.over || screensOpen.value) return;
  const m = mode.value;
  if (m.kind !== 'none') {
    // placing, a tap on a tower selects that tower and ends placing (no need to press Done first)
    const hit = m.kind === 'place' ? towerIdOf(v.towerAt(x, y)) : null;
    if (hit !== null) { selectTower(hit); return; }
    const t = v.tileAt(x, y);
    if (!t) return;
    const g = ghostTile.value;
    // touch: the first tap shows the ghost (range, allowed or not), a second tap on the same tile confirms;
    // a mouse has hovered already, so one click confirms
    if (mouse || (g && g.c === t.c && g.r === t.r)) { ghostTile.value = t; confirmGhost(); }
    else {
      ghostTile.value = t;
      // a refused spot: the reason in words (the bar above the tray) and the free pads lit around it
      if (m.kind === 'place' && (!r.fight.buildable(t.c, t.r) || r.fight.towerAt(t.c, t.r))) ui('deny');
    }
    bump();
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
        if (boardFull(f)) hintOnce('full', 'The board is full: gold now buys levels. Tap a tower, then Train (each level is a point).', 'info', undefined, 6);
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
      hintOnce('level', `${wname(t.weapon)} reached level ${lv} by fighting: +1 point. Tap here to see it.`, 'level', id, 5);
      continue;
    }
    // an element point comes at every even level from 14 (the element's own pool); at 14 a tower with a form can take one
    const elNew = elementPointsAt(lv) > elementPointsAt(lv - 1) && !!t.sheet.spec;
    const elText = !elNew ? '' : t.build.element ? ' · +1 element point' : lv === ELEMENT_RULES.level ? ' · choose an element' : '';
    say(`${wname(t.weapon)} reached level ${lv}${pts > 0 ? ` · ${pts} ${pts === 1 ? 'point' : 'points'} to spend` : ''}${elText}`, 'level', id, elText ? 4 : 3);
  }
}

function finish(): void { finishRun(); }


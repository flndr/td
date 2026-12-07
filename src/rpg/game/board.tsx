// The board screen: the renderer's canvas filling what the HUD and the dock leave, the frame loop, touch input,
// and the fight's events turned into what a player feels (level-ups, leaks, champions, the fallen gate).
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { FightEvent } from '../sim';
import type { WeaponId } from '../contract';
import { RANGE_UNITS_PER_TILE } from '../contract';
import { newBuild, sheet } from '../model';
import { Dock } from './dock';
import { Hud, setUserPause } from './hud';
import { Overlays } from './overlays';
import { FIGHT_RULES } from '../sim';
import { atLeast1, wline, wname, wshort } from './common';
import { soundFrame, ui } from './sound';
import {
  banner, boardFull, bump, cancelPlacing, closeQuick, done, finishRun, hintOnce, gateHit, ghostTile, mode, moveCommand, moveQuote, pruneToasts, quick, result, run,
  saveRun, say, screensOpen, selectTower, selected, settings, userPaused,
} from './store';
import { createView, towerIdOf, type BoardView } from './view';

const baseRange = new Map<WeaponId, number>();
function rangeOf(w: WeaponId): number {
  let r = baseRange.get(w);
  if (r === undefined) { r = sheet(newBuild(w, 1)).stats.range ?? 0; baseRange.set(w, r); }
  return r;
}

/** The renderer while the board is on screen (for the dock's ghost and the QA hooks). */
export let boardView: BoardView | null = null;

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
  if (quick.value) closeQuick();
  selected.value = null;
  mode.value = { kind: 'place', weapon: w };
  ghostTile.value = bestTile(w);
  // what the weapon does, in the data's words, in the message line for a moment
  say(`${wshort(w)}: ${wline(w)}`, 'weapon', undefined, 4.5);
  bump();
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
    let raf = 0, last = performance.now(), lastHud = 0, quality = settings.value.graphics;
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
      if (settings.value.graphics !== quality) { quality = settings.value.graphics; view.quality(quality); }
      view.draw(dt);
      soundFrame();
      if (now - lastHud > 100) { lastHud = now; pruneToasts(); if (banner.value && banner.value.until < now) banner.value = null; bump(); }
    };
    raf = requestAnimationFrame(loop);
    const onHide = () => { if (document.visibilityState === 'hidden') saveRun(); };
    // a desktop window: Escape steps back (sheet, placing, selection), Space pauses
    const onKey = (e: KeyboardEvent) => {
      if (screensOpen.value || result.value) return;
      if (e.key === 'Escape') {
        if (quick.value) closeQuick();
        else if (mode.value.kind !== 'none') cancelPlacing();
        else selected.value = null;
        bump();
      } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); setUserPause(!userPaused.value); }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', saveRun);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); view.destroy(); boardView = null;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', saveRun);
    };
  }, []);

  // ---- touch: a tap is a short press that hardly moved; a mouse hover moves the ghost while placing
  const down = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const onDown = (e: PointerEvent) => { down.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || mode.value.kind === 'none' || !boardView) return;
    const t = boardView.tileAt(e.clientX, e.clientY);
    const g = ghostTile.value;
    if (t && (!g || g.c !== t.c || g.r !== t.r)) ghostTile.value = t;
  };
  const onUp = (e: PointerEvent) => {
    const d = down.current;
    down.current = null;
    if (!d || d.id !== e.pointerId) return;
    // only a press that began on the board counts (a tap that closed a sheet began on the sheet)
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14 || performance.now() - d.t > 700) return;
    tap(e.clientX, e.clientY, e.pointerType === 'mouse');
  };

  return (
    <div class="rg-board">
      <Hud />
      <div class="rg-stage" ref={wrapRef}>
        <canvas ref={canvasRef} class="rg-canvas" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
          onPointerCancel={() => { down.current = null; }} onContextMenu={(e) => e.preventDefault()} />
        <Overlays.Stage />
      </div>
      <Dock />
      <Overlays.Top />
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

function tap(x: number, y: number, mouse: boolean): void {
  const r = run, v = boardView;
  if (!r || !v || r.fight.over || screensOpen.value || quick.value) return;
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
  selectTower(id !== null && id === selected.value ? null : id);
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
    say(`${wname(t.weapon)} reached level ${lv}${pts > 0 ? ` · ${pts} ${pts === 1 ? 'point' : 'points'} to spend` : ''}`, 'level', id, 3);
  }
}

function finish(): void { finishRun(); }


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
import { pathNameOf, tenths, wname } from './common';
import { suggest } from './suggest';
import { soundFrame, ui } from './sound';
import {
  banner, boardFull, bump, clearSave, done, hintOnce, gateHit, ghostTile, makeResult, mode, moveCommand, moveQuote, pruneToasts, quick, result, run,
  saveRun, say, screensOpen, selected, settings, userPaused,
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
/** No taps until then (a tap that closed a sheet must not land on the board under it). */
let tapGuard = 0;
export function guardTaps(ms = 350): void { tapGuard = performance.now() + ms; }
/** True right after a tap opened something: the browser's click that follows a touch must not close it again. */
export function tapsGuarded(): boolean { return performance.now() < tapGuard; }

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
    const ro = new ResizeObserver(() => view.resize());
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
        if (quick.value) quick.value = null;
        else if (mode.value.kind !== 'none') { mode.value = { kind: 'none' }; ghostTile.value = null; }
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
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14 || performance.now() - d.t > 700) return;
    if (performance.now() < tapGuard) return;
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
      ghostTile.value = null;
      // the first tower sends wave 1 at once: the run starts with something to watch
      if (!f.started) done(f.callWave());
      // a new tower comes with a point: offer its first node right away (one tap, or Not now)
      const t = res.tower;
      const sug = t.pointsFree > 0 ? suggest(t.build, undefined, pathNameOf) : null;
      if (sug) { quick.value = { tower: t.id, node: sug.node.id }; guardTaps(450); }
    }
  } else if (m.kind === 'move') {
    const mv = moveCommand(f);
    if (!mv) return;
    if (done(mv(m.tower, g.c, g.r))) { ghostTile.value = null; mode.value = { kind: 'none' }; selected.value = m.tower; }
  }
}

function tap(x: number, y: number, mouse: boolean): void {
  const r = run, v = boardView;
  if (!r || !v || r.fight.over || screensOpen.value) return;
  const m = mode.value;
  if (m.kind !== 'none') {
    const t = v.tileAt(x, y);
    if (!t) return;
    // placing, a tap on a tower opens that tower instead (no need to press Done first)
    const tw = m.kind === 'place' ? r.fight.towerAt(t.c, t.r) : null;
    if (tw) { mode.value = { kind: 'none' }; ghostTile.value = null; selected.value = tw.id; bump(); return; }
    const g = ghostTile.value;
    // touch: the first tap shows the ghost (range, allowed or not), a second tap on the same tile confirms;
    // a mouse has hovered already, so one click confirms
    if (mouse || (g && g.c === t.c && g.r === t.r)) { ghostTile.value = t; confirmGhost(); }
    else ghostTile.value = t;
    bump();
    return;
  }
  const id = towerIdOf(v.towerAt(x, y));
  selected.value = id !== null && id === selected.value ? null : id;
  bump();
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
        say(`Leak! The gate loses ${tenths(leakSum)}`, 'bad', -1, 1.8);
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
        say(`Wave ${e.amount} cleared${e.r > 0 ? ` · gate +${tenths(e.r)}` : ''}`, 'wave', -3, 1.6);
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
      hintOnce('level', `${wname(t.weapon)} reached level ${lv} by fighting: +1 point. Tap here to spend it.`, 'level', id, 5);
      continue;
    }
    say(`${wname(t.weapon)} reached level ${lv}${pts > 0 ? ` · ${pts} ${pts === 1 ? 'point' : 'points'} to spend` : ''}`, 'level', id, 3);
  }
}

function finish(): void {
  const r = run;
  if (!r || r.result) return;
  r.result = makeResult(r.fight, r.played);
  result.value = r.result;
  selected.value = null; mode.value = { kind: 'none' }; ghostTile.value = null; screensOpen.value = null; userPaused.value = false;
  clearSave();
  guardTaps(600);
}


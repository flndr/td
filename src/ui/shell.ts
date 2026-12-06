// App shell: game loop, canvas sizing, board input, pause/visibility, saving, and the wiring of
// Game + Fx + Renderer + audio + the Preact UI. Entry point is src/main.ts.
import { h, render } from 'preact';
import { batch } from '@preact/signals';
import './style.css';
import { App } from './App';
import * as S from './store';
import type { BuyMul, PerkCard, Quote, SelView, ShareRow } from './store';
import { shardsFor, metaCost, metaDefs, towerOrder, fmt } from './data';
import { load, save, type Speed } from '../save';
import { audio } from '../audio';
import { COLS, ROWS } from '../config';
import type {
  FxApi, GameApi, GameOptions, MetaId, RendererApi, TargetMode, Tower, TowerId, Track, ViewState,
} from '../types';

export interface Impl {
  Game: new (opts: GameOptions) => GameApi;
  Fx: new () => FxApi;
  Renderer: new (canvas: HTMLCanvasElement, fx: FxApi, view: ViewState) => RendererApi;
}

const STEP = 1 / 60;
const MAX_DPR = 2;
const MIN_TILE = 18; // CSS px per tile below which a sideways phone is asked to rotate

export function startApp(impl: Impl): void {
  const data = load();
  audio.setEnabled(data.sound);
  S.saveData.value = { ...data };
  S.speed.value = data.speed;

  const root = document.getElementById('app')!;
  render(h(App, null), root);

  const canvas = document.getElementById('board-canvas') as HTMLCanvasElement;
  const boardEl = document.getElementById('board') as HTMLElement;
  const view: ViewState = { selected: null, ghost: null, quality: data.quality };
  const fx = new impl.Fx();
  const renderer = new impl.Renderer(canvas, fx, view);
  const sfx = (name: Parameters<typeof audio.play>[0], opts?: Parameters<typeof audio.play>[1]) => audio.play(name, opts);

  let game: GameApi = makeGame();
  let runEnded = false;
  let playTime = 0; // wall-clock seconds spent in the current run
  let prevGold = 0;
  let prevLives = 0;
  let previewWave = -1;
  let selKey = '';
  let costKey = '';
  // When the perk overlay (re)appears, ignore picks for a moment: with several level-ups queued,
  // a double tap (or a tap meant for the board) would otherwise pick a card nobody has read.
  const PERK_GUARD_MS = 350;
  let perkAt = 0;

  function persist(): void {
    S.saveData.value = { ...data, meta: { ...data.meta } };
    save(data);
  }

  function makeGame(): GameApi {
    const g = new impl.Game({ fx, sfx, meta: { ...data.meta } });
    renderer.setState(g);
    fx.clear();
    return g;
  }

  // ---------- run lifecycle ----------
  function resetRunUi(): void {
    view.selected = null;
    view.ghost = null;
    drag = null;
    runEnded = false;
    playTime = 0;
    previewWave = -1;
    selKey = '';
    costKey = '';
    batch(() => {
      S.armed.value = null;
      S.selected.value = null;
      S.over.value = null;
      S.perk.value = null;
      S.paused.value = false;
      S.menu.value = false;
    });
    prevGold = game.gold;
    prevLives = game.lives;
    sync();
  }

  function newRun(): void {
    game = makeGame();
    resetRunUi();
    S.screen.value = 'run';
  }

  // Awards shards and records the best wave once per run.
  function endRun(): { shards: number; best: boolean } {
    if (runEnded || !game.started) return { shards: 0, best: false };
    runEnded = true;
    const w = game.wave;
    const shards = shardsFor(w);
    const best = w > data.best;
    data.best = Math.max(data.best, w);
    data.shards += shards;
    data.runs += 1;
    persist();
    return { shards, best };
  }

  function toTitle(): void {
    endRun();
    game = makeGame();
    resetRunUi();
    S.screen.value = 'title';
  }

  function checkOver(): void {
    if (!game.over || S.over.value || S.screen.value !== 'run') return;
    const r = endRun();
    view.ghost = null;
    drag = null;
    S.over.value = {
      wave: game.wave, best: r.best, kills: game.stats.kills, time: playTime, shards: r.shards, level: game.level,
    };
  }

  // ---------- UI sync (about 10 Hz, and after every player action) ----------
  function quote(t: Tower, k: Track, mul: number): Quote {
    const q = game.upgradeQuote(t, k, mul);
    return { levels: q.levels, cost: q.cost, maxed: q.maxed, afford: q.levels > 0 };
  }

  function supportLine(t: Tower): string {
    if (t.type === 'rally') {
      let n = 0;
      const r2 = t.s.range * t.s.range;
      for (const o of game.towers) {
        if (o !== t && o.type !== 'rally' && (o.x - t.x) ** 2 + (o.y - t.y) ** 2 <= r2) n++;
      }
      return `+${Math.round(t.s.buffDmg * 100)}% dmg · +${Math.round(t.s.buffRate * 100)}% speed · ${n} tower${n === 1 ? '' : 's'}`;
    }
    if (t.type === 'treasury') {
      const every = t.s.rate > 0 ? 1 / t.s.rate : 0;
      return `+${fmt(t.s.income)} gold every ${every.toFixed(1)}s`;
    }
    return '';
  }

  function snapSelected(): void {
    const t = view.selected;
    if (t && !game.towers.includes(t)) view.selected = null;
    const s = view.selected;
    if (!s) {
      if (S.selected.value) S.selected.value = null;
      selKey = '';
      return;
    }
    const mul = S.buyMul.value === 0 ? Infinity : S.buyMul.value;
    const v: SelView = {
      id: s.id, type: s.type, tier: s.tier, lv: [s.lv[0], s.lv[1], s.lv[2]],
      kills: s.kills, dps: Math.round(game.dps(s)), mode: s.mode, sell: Math.floor(game.sellValue(s)),
      quotes: [quote(s, 0, mul), quote(s, 1, mul), quote(s, 2, mul)],
      extra: supportLine(s),
    };
    const key = JSON.stringify(v);
    if (key !== selKey) { selKey = key; S.selected.value = v; }
  }

  function sync(): void {
    const g = game;
    batch(() => {
      const gd = Math.floor(g.gold);
      if (gd - prevGold >= Math.max(20, prevGold * 0.08) && S.screen.value === 'run') S.goldBump.value++;
      if (g.lives < prevLives && S.screen.value === 'run') S.lifeHit.value++;
      prevGold = gd;
      prevLives = g.lives;
      S.gold.value = gd;
      S.lives.value = g.lives;
      S.maxLives.value = g.maxLives;
      S.wave.value = g.wave;
      S.level.value = g.level;
      S.xpFrac.value = g.xpNext > 0 ? g.xp / g.xpNext : 0;
      S.started.value = g.started;
      S.countdown.value = g.nextWaveIn;
      S.bonus.value = g.started ? Math.floor(g.callBonus()) : 0;
      S.canCall.value = g.canCall !== false;

      if (previewWave !== g.wave) {
        previewWave = g.wave;
        const nw = g.nextWave();
        S.preview.value = { wave: nw.w, boss: nw.boss, groups: nw.groups.map((x) => ({ type: x.type, count: x.count })) };
      }

      const costs = {} as Record<TowerId, number>;
      const aff = {} as Record<TowerId, boolean>;
      let key = '';
      for (const t of towerOrder) {
        const c = Math.ceil(g.cost(t));
        costs[t] = c;
        aff[t] = gd >= c;
        key += c + (aff[t] ? '+' : '-');
      }
      if (key !== costKey) { costKey = key; S.costs.value = costs; S.afford.value = aff; }

      snapSelected();

      if (g.pendingPerks > 0 && !S.perk.value && !g.over && S.screen.value === 'run') {
        const cards: PerkCard[] = g.perkChoices().map((def) => ({ def, owned: g.perks.get(def.id) ?? 0 }));
        if (cards.length) {
          view.ghost = null;
          drag = null;
          S.perk.value = { level: g.level - g.pendingPerks + 1, cards };
          perkAt = performance.now();
        }
      } else if (g.pendingPerks === 0 && S.perk.value) {
        S.perk.value = null;
      }
    });
    checkOver();
  }

  function computeShares(): ShareRow[] {
    const by = game.stats.byTower;
    let total = 0;
    for (const t of towerOrder) total += by[t]?.dealt ?? 0;
    if (total <= 0) return [];
    return towerOrder
      .filter((t) => (by[t]?.dealt ?? 0) > 0)
      .map((t) => ({ type: t, dealt: by[t].dealt, kills: by[t].kills, share: by[t].dealt / total }))
      .sort((a, b) => b.dealt - a.dealt);
  }

  // ---------- selection / arming ----------
  function select(t: Tower | null): void {
    view.selected = t;
    if (t) S.armed.value = null;
    snapSelected();
  }

  function arm(type: TowerId | null): void {
    S.armed.value = type;
    if (type) select(null);
    if (!type) view.ghost = null;
  }

  function canPlay(): boolean {
    return S.screen.value === 'run' && !game.over && !S.perk.value && !S.rotate.value && !(S.paused.value && S.menu.value);
  }

  function ghostAt(type: TowerId, c: number, r: number): void {
    const ok = game.canBuild(c, r) && game.gold >= game.cost(type);
    const gh = view.ghost;
    if (gh && gh.type === type) { gh.c = c; gh.r = r; gh.ok = ok; }
    else view.ghost = { type, c, r, ok };
  }

  function tryBuild(type: TowerId, c: number, r: number): boolean {
    if (!game.canBuild(c, r) || game.gold < game.cost(type)) { audio.play('error'); return false; }
    const t = game.build(type, c, r);
    if (!t) { audio.play('error'); return false; }
    audio.play('place');
    sync();
    if (game.gold < game.cost(type)) arm(null);
    return true;
  }

  // ---------- board input ----------
  interface Drag {
    id: number; kind: 'board' | 'tray'; type: TowerId | null; wasArmed: boolean;
    x0: number; y0: number; moved: boolean; reached: boolean;
  }
  let drag: Drag | null = null;

  function tileAt(x: number, y: number): { c: number; r: number } | null {
    const rect = canvas.getBoundingClientRect();
    const tile = renderer.tile > 0 ? renderer.tile : rect.width / COLS;
    if (tile <= 0) return null;
    const c = Math.floor((x - rect.left) / tile);
    const r = Math.floor((y - rect.top) / tile);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return null;
    return { c, r };
  }

  function track(e: PointerEvent): void {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) > 10) d.moved = true;
    const type = S.armed.value;
    if (!type) return;
    const at = tileAt(e.clientX, e.clientY);
    if (at && (d.kind === 'board' || d.moved)) { d.reached = true; ghostAt(type, at.c, at.r); }
    else view.ghost = null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || !canPlay()) return; // a new primary pointer replaces a drag whose pointerup was lost
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    drag = { id: e.pointerId, kind: 'board', type: S.armed.value, wasArmed: !!S.armed.value, x0: e.clientX, y0: e.clientY, moved: false, reached: false };
    track(e);
  });

  window.addEventListener('pointermove', (e) => { if (drag) track(e); });

  window.addEventListener('pointerup', (e) => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    track(e);
    view.ghost = null;
    if (!canPlay()) return;
    const at = tileAt(e.clientX, e.clientY);
    const type = S.armed.value;
    if (d.kind === 'tray') {
      if (type && d.reached && at) tryBuild(type, at.c, at.r);
      else if (!d.moved && d.wasArmed) { arm(null); audio.play('ui'); }
      return;
    }
    if (!at) return;
    if (type) {
      const existing = game.towerAt(at.c, at.r);
      if (existing && !d.moved) { select(existing); audio.play('ui'); return; }
      tryBuild(type, at.c, at.r);
      return;
    }
    if (d.moved) return;
    const t = game.towerAt(at.c, at.r);
    if (t !== view.selected) audio.play('ui');
    select(t);
  });

  window.addEventListener('pointercancel', (e) => {
    if (drag && e.pointerId === drag.id) { drag = null; view.ghost = null; }
  });
  window.addEventListener('blur', () => { drag = null; view.ghost = null; });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- canvas sizing ----------
  let fitW = 0, fitH = 0, fitDpr = 0;
  const touchFirst = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  function fit(): void {
    const w = boardEl.clientWidth;
    const hh = boardEl.clientHeight;
    if (w <= 0 || hh <= 0) return;
    const tile = Math.max(4, Math.floor(Math.min(w / COLS, hh / ROWS)));
    // Keyed on the resulting tile size, not orientation alone: a wide desktop window still gets a
    // playable board and never sees the hint.
    // Touch devices only: a small desktop window cannot be "rotated" and keeps its (small) board.
    const sideways = touchFirst && window.innerWidth > window.innerHeight && tile < MIN_TILE;
    if (S.rotate.value !== sideways) {
      S.rotate.value = sideways;
      if (sideways) { drag = null; view.ghost = null; }
    }
    const cw = tile * COLS;
    const ch = tile * ROWS;
    const dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1, view.quality === 'low' ? 1.5 : MAX_DPR);
    if (cw === fitW && ch === fitH && dpr === fitDpr) return;
    fitW = cw; fitH = ch; fitDpr = dpr;
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    renderer.resize(cw, ch, dpr);
  }
  fit();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => fit()).observe(boardEl);
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => setTimeout(fit, 250));
  window.visualViewport?.addEventListener('resize', fit);

  // ---------- controller ----------
  const uiTap = () => audio.play('ui');
  function pause(): void {
    if (S.screen.value !== 'run' || game.over) return;
    drag = null;
    view.ghost = null;
    batch(() => {
      S.shares.value = computeShares();
      S.paused.value = true;
      S.menu.value = true;
    });
  }
  function resume(): void {
    batch(() => { S.paused.value = false; S.menu.value = false; });
  }

  S.setController({
    play() { uiTap(); newRun(); },
    openLab(from) { uiTap(); S.labFrom.value = from; S.screen.value = 'lab'; },
    closeLab() {
      uiTap();
      if (S.labFrom.value === 'over') toTitle();
      S.screen.value = 'title';
    },
    toTitle() { uiTap(); toTitle(); },
    restart() { uiTap(); endRun(); newRun(); },
    pause() { uiTap(); pause(); },
    resume() { uiTap(); resume(); },
    plan() { uiTap(); S.menu.value = false; },
    togglePause() { uiTap(); if (S.paused.value) resume(); else pause(); },
    cycleSpeed() {
      uiTap();
      const sp = ((S.speed.value % 3) + 1) as Speed;
      S.speed.value = sp;
      data.speed = sp;
      persist();
    },
    setSound(on) {
      data.sound = on;
      audio.setEnabled(on);
      // A running AudioContext keeps the audio hardware awake; park it while sound is off.
      if (on) audio.unlock(); else audio.suspend();
      persist();
      uiTap();
    },
    setQuality(high) {
      uiTap();
      data.quality = high ? 'high' : 'low';
      view.quality = data.quality;
      persist();
      fit();
      S.iconEpoch.value++;
    },
    sendWave() {
      if (S.screen.value !== 'run' || game.over) return;
      if (!game.started) { game.start(); uiTap(); }
      else if (!S.canCall.value) { audio.play('error'); return; }
      else game.callWave();
      previewWave = -1;
      sync();
    },
    trayDown(type, e) {
      if (!e.isPrimary || !canPlay()) return; // a new primary pointer replaces a drag whose pointerup was lost
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const wasArmed = S.armed.value === type;
      if (!wasArmed) {
        if (game.gold < game.cost(type)) { audio.play('error'); return; }
        arm(type);
        uiTap();
      }
      // Release the implicit touch capture so the drag can be followed onto the board.
      const el = e.target as Element | null;
      try { if (el && el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
      drag = { id: e.pointerId, kind: 'tray', type, wasArmed, x0: e.clientX, y0: e.clientY, moved: false, reached: false };
    },
    trayKey(type) {
      if (!canPlay()) return;
      if (S.armed.value === type) { arm(null); uiTap(); return; }
      if (game.gold < game.cost(type)) { audio.play('error'); return; }
      arm(type);
      uiTap();
    },
    disarm() { uiTap(); arm(null); },
    closePanel() { uiTap(); select(null); },
    sell() {
      const t = view.selected;
      if (!t) return;
      game.sell(t);
      audio.play('sell');
      select(null);
      sync();
    },
    setMode(m: TargetMode) {
      const t = view.selected;
      if (!t) return;
      game.setMode(t, m);
      uiTap();
      snapSelected();
    },
    setMul(m: BuyMul) { uiTap(); S.buyMul.value = m; snapSelected(); },
    upgrade(track: Track) {
      const t = view.selected;
      if (!t) return;
      const mul = S.buyMul.value === 0 ? Infinity : S.buyMul.value;
      const n = game.upgrade(t, track, mul);
      audio.play(n > 0 ? 'upgrade' : 'error');
      sync();
    },
    pickPerk(id) {
      if (!S.perk.value || performance.now() - perkAt < PERK_GUARD_MS) return;
      game.pickPerk(id);
      audio.play('perk');
      S.perk.value = null;
      sync();
    },
    buyMeta(id: MetaId) {
      const def = metaDefs.find((m) => m.id === id);
      if (!def) return;
      const lv = data.meta[id] ?? 0;
      const price = metaCost(lv);
      if (lv >= def.max || data.shards < price) { audio.play('error'); return; }
      data.shards -= price;
      data.meta[id] = lv + 1;
      persist();
      audio.play('upgrade');
    },
    towerIcon: (type, size, tier) => renderer.towerIcon(type, size, tier),
    enemyIcon: (type, size) => renderer.enemyIcon(type, size),
    ui: uiTap,
  });
  S.iconEpoch.value++;

  // ---------- global input hygiene ----------
  // Unlock/resume audio on every gesture (iOS: 'interrupted' after calls/Siri/backgrounding needs a tap).
  const unlockAudio = () => { if (data.sound) audio.unlock(); };
  document.addEventListener('pointerdown', unlockAudio, true);
  document.addEventListener('touchstart', () => {}, { passive: true }); // enables :active on iOS
  document.addEventListener('touchend', unlockAudio, true);
  const block = (e: Event) => e.preventDefault();
  document.addEventListener('gesturestart', block as EventListener, { passive: false } as AddEventListenerOptions);
  document.addEventListener('gesturechange', block as EventListener, { passive: false } as AddEventListenerOptions);
  document.addEventListener('dblclick', block, { passive: false });
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = e.timeStamp;
    if (now - lastTouchEnd < 320 && !(e.target as Element | null)?.closest?.('button')) e.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) { e.preventDefault(); return; }
    const scroller = (e.target as Element | null)?.closest?.('.scroll');
    if (!scroller || scroller.scrollHeight <= scroller.clientHeight) e.preventDefault();
  }, { passive: false });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.suspend();
      if (S.screen.value === 'run' && !game.over && !S.paused.value && !S.perk.value) pause();
      save(data);
    } else if (data.sound) {
      audio.resume();
    }
  });
  window.addEventListener('pagehide', () => save(data));

  // Desktop keyboard shortcuts.
  window.addEventListener('keydown', (e) => {
    if (S.screen.value !== 'run' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      if (S.paused.value) resume(); else pause();
    } else if (e.key === 'Escape') {
      if (S.armed.value) arm(null);
      else if (view.selected) select(null);
      else if (S.paused.value) resume();
    } else if (/^[1-8]$/.test(e.key) && canPlay()) {
      const t = towerOrder[Number(e.key) - 1];
      if (S.armed.value === t) arm(null);
      else if (game.gold >= game.cost(t)) arm(t);
      else audio.play('error');
    }
  });

  // ---------- loop ----------
  let acc = 0;
  let last = performance.now();
  let lastSync = 0;
  function frame(now: number): void {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.25) dt = 0.25;
    const running = S.screen.value === 'run' && !S.paused.value && !S.perk.value && !S.rotate.value && !game.over && game.pendingPerks === 0;
    // Only time actually played counts: not paused, in menus, picking perks, sideways or hidden
    // (rAF stops while hidden and dt is clamped on return).
    if (running && !document.hidden) playTime += dt;
    let gdt = 0;
    if (running) {
      const sp = S.speed.value;
      acc += dt * sp;
      const maxSteps = 6 * sp;
      let n = 0;
      while (acc >= STEP && n < maxSteps) {
        game.step(STEP);
        acc -= STEP;
        n++;
        if (game.pendingPerks > 0 || game.over) { acc = 0; break; }
      }
      if (acc >= STEP) acc = 0; // stalled: drop the backlog instead of spiralling
      gdt = n * STEP;
    } else {
      acc = 0;
    }
    try {
      fx.update(gdt);
      renderer.draw(now);
    } catch (err) {
      console.error(err);
    }
    if (now - lastSync >= 100 || (game.pendingPerks > 0 && !S.perk.value) || (game.over && !S.over.value)) {
      lastSync = now;
      sync();
    }
  }
  resetRunUi();
  requestAnimationFrame(frame);

  // Handle for automated playtests: only in dev or in builds made with VITE_QA=1 (absent from normal builds).
  if (import.meta.env.DEV || import.meta.env.VITE_QA) {
    (window as unknown as Record<string, unknown>).__td = { get game() { return game; }, view, fx, renderer, S };
  }
}

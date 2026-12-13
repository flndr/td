// The trial of tower pictures made on the device, run in the game (GAME's part of
// concept/docs/next/LIVE_TOWERS_BUILD.md). With the setting on "Baked" (the default) nothing here does anything and
// nothing heavy is loaded: the renderer (three.js and the models) is a file of its own, fetched on the first ask
// with the setting on. Decisions and words: ./game.ts. Rendering: ./render (RENDER). Keeping: ./keep (KEEP).
//
// - Asked for: the board set when the board first draws a Gunner at a tile size (the tower placed), when the game
//   sees a Gunner's form or second weapon change (connectLive's scan), the portrait when a Portrait shows (its card
//   or page opens).
// - Shown: by src/rpg/art.ts once ready (./game.ts registry); the board's looks are filled anew in place
//   (src/rpg/view/towers.ts), portraits re-render through `liveRev`.
// - The fallback: the device cannot render, the context is lost, a render throws, the file does not load, or a set
//   takes longer than SET_LIMIT_MS: every tower is back on its baked picture, the trial is off for the visit, and
//   the game says so once.
import { effect, signal, type ReadonlySignal } from '@preact/signals';
import {
  LiveTrial, boardPpt, clearDevice, pptServes, comboKey, inTrial, portraitPx, putBoard, putPortrait, setShowDevice,
  CHUNK_LIMIT_MS, SET_LIMIT_MS, type Combo, type LiveFailure,
} from './game';
import {
  liveRenderSupport, loadLiveRenderer, liveQuality, onLiveNote, LIVE_RENDER_VERSION,
  type LiveBoardData, type LivePortraitData, type LiveRenderer, type LiveJob, type LiveQuality,
} from './render';
import { openKeep, boardKey, portraitKey, type Keep, type KeepKey, type KeptSet } from './keep';
import type { TowerBoardArt, PortraitLayers } from '../art';

export { settingNote, failureText, type LiveFailure } from './game';

/** Bumped whenever what the trial shows changes (a set ready, the trial ended or turned off): a Portrait reads it
 *  itself so that it is drawn again. */
export const liveRev = signal(0);
/** The failure that ended the trial in this visit, or null (the settings card says so). */
export const liveOff = signal<LiveFailure | null>(null);

const trial = new LiveTrial();
const QUALITY: LiveQuality = liveQuality('phone');
const FACINGS = 16;

/* ---------------------------------------------------------------- test switches (QA builds only) */

interface QaKnobs { fail: LiveFailure | null; limit: number }
const QA: QaKnobs = (() => {
  // a trial build for the owner to try (VITE_LIVE_DEFAULT=device) waits four minutes for a tower before it gives up:
  // the usual limit is a guess no phone has measured yet, and giving up early would hide what the trial is for
  const k: QaKnobs = { fail: null, limit: import.meta.env.VITE_LIVE_DEFAULT === 'device' ? 240_000 : SET_LIMIT_MS };
  if (!import.meta.env.VITE_QA && !import.meta.env.DEV) return k;
  try {
    const q = new URLSearchParams(location.search);
    const f = q.get('livefail');
    if (f === 'unsupported' || f === 'lost' || f === 'error' || f === 'chunk' || f === 'slow') k.fail = f;
    const l = Number(q.get('livelimit'));
    if (l > 0) k.limit = l;
  } catch { /* no location */ }
  return k;
})();

/** A trial build for the owner to try (VITE_LIVE_DEFAULT=device): each tower made says so with its time. */
const TRIAL_NOTES = import.meta.env.VITE_LIVE_DEFAULT === 'device';

/* ---------------------------------------------------------------- the game's hooks */

export interface LiveHooks {
  /** The setting (read inside an effect: a change turns the trial on or off). */
  setting: ReadonlySignal<{ towers: 'baked' | 'device' }>;
  /** Says the one message on the message line. */
  say: (text: string) => void;
  /** A trial build only (VITE_LIVE_DEFAULT=device): a plain line for each tower made, with the time it took, so the
   *  person trying it sees that the picture is the device's own and how long it needed. */
  note?: (text: string) => void;
  /** A signal bumped while the fight runs, and the towers on the board now. */
  tick: ReadonlySignal<number>;
  towers: () => Iterable<{ weapon: string; sheet: { spec: { id: string } | null }; build: { secondary: string | null } }>;
}
let hooks: LiveHooks | null = null;
/** The towers seen by the last scan, by combination (a form or second weapon changed asks for its set). */
const seen = new Set<string>();

/** Connects the trial to the game (the store calls it once). Without it (the book, other pages) nothing is made. */
export function connectLive(h: LiveHooks): void {
  if (hooks) return;
  hooks = h;
  // the trial build tells what the renderer does behind the board (which thread, a switch of thread)
  if (TRIAL_NOTES && h.note) onLiveNote((text) => h.note?.(text));
  effect(() => {
    const on = h.setting.value.towers === 'device';
    if (on === (trial.setting === 'device')) return;
    trial.setting = on ? 'device' : 'baked';
    if (!on) { cancelAll(); setShowDevice(false); changed(); return; }
    if (trial.failed) return;
    setShowDevice(true);
    seen.clear();
    changed();
  });
  let last = -1;
  effect(() => {
    const t = h.tick.value;
    if (!trial.on || t === last) return;
    last = t;
    scan();
  });
}

/** Asks for the sets of every Gunner on the board whose combination is new to the scan. */
function scan(): void {
  if (!hooks || !trial.on) return;
  for (const t of hooks.towers()) {
    if (t.weapon !== 'gunner') continue;
    const c: Combo = { weapon: t.weapon, spec: t.sheet.spec?.id ?? 'plain', secondary: t.build.secondary };
    const k = comboKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    if (lastTile > 0) askBoard(c.weapon, c.spec, c.secondary, lastTile);
  }
}

/* ---------------------------------------------------------------- who listens */

type Listener = { owner: object; fn: () => void };
const listeners: Listener[] = [];
/** The board's tower art registers here: called once each time the trial's sets change. Keeps the last four owners
 *  (a board view is made per run; an old one is let go). */
export function onLiveChange(owner: object, fn: () => void): void {
  listeners.push({ owner, fn });
  while (listeners.length > 4) listeners.shift();
}
function changed(): void {
  for (const l of listeners.slice()) { try { l.fn(); } catch { /* one view's trouble is not the trial's */ } }
  liveRev.value++;
}

/* ---------------------------------------------------------------- the renderer and the store */

let rendererP: Promise<LiveRenderer> | null = null;
let keepP: Promise<Keep<LiveBoardData | LivePortraitData>> | null = null;
const pins = new Map<string, () => void>();

function withLimit<T>(p: Promise<T>, ms: number, onLate: () => void): Promise<T> {
  return new Promise<T>((res, rej) => {
    const t = setTimeout(() => { onLate(); rej(new LiveFail('slow')); }, ms);
    p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); });
  });
}

class LiveFail extends Error { constructor(readonly f: LiveFailure) { super(f); } }

/** The failure an error stands for (RENDER's errors carry a code; anything else is "went wrong"). */
function failureOf(e: unknown, stage: 'chunk' | 'render'): LiveFailure | null {
  if (e instanceof LiveFail) return e.f;
  const code = (e as { code?: string } | null)?.code;
  if (code === 'cancelled') return null;
  if (code === 'unsupported') return 'unsupported';
  if (code === 'lost' || code === 'closed') return 'lost';
  return stage === 'chunk' ? 'chunk' : 'error';
}

function renderer(): Promise<LiveRenderer> {
  if (!rendererP) {
    rendererP = (async () => {
      if (QA.fail === 'unsupported') throw new LiveFail('unsupported');
      if (QA.fail === 'chunk') throw new LiveFail('chunk');
      const sup = liveRenderSupport();
      if (!sup.ok) throw new LiveFail('unsupported');
      let r: LiveRenderer;
      try {
        r = await withLimit(loadLiveRenderer(), CHUNK_LIMIT_MS, () => { /* the file never came */ });
      } catch (e) {
        const f = failureOf(e, 'chunk');
        throw new LiveFail(f === 'slow' ? 'chunk' : f ?? 'chunk');
      }
      r.onLost(() => fail('lost'));
      return r;
    })();
  }
  return rendererP;
}

function keep(): Promise<Keep<LiveBoardData | LivePortraitData>> {
  if (!keepP) keepP = openKeep<LiveBoardData | LivePortraitData>({ version: LIVE_RENDER_VERSION });
  return keepP;
}

/* ---------------------------------------------------------------- the queue: one set at a time, boards first */

interface Task { id: string; combo: Combo; kind: 'board' | 'portrait'; size: number }
const queue: Task[] = [];
let busy = false;
let current: LiveJob<unknown> | null = null;
/** Tile size (device px, growth included) the board asked for last: the scan asks at it. */
let lastTile = 0;
/** The board set's pixels a tile in use per combination (a larger tile asks again). */
const boardSize = new Map<string, number>();
const portraitSize = new Map<string, number>();

/** The board asks for a combination at a tile size (device px). Nothing when the trial is off or the gun is not
 *  in it. A set already made (or being made) at a size that serves this tile is not asked for again. */
export function askBoard(weapon: string, spec: string, secondary: string | null, tilePx: number): void {
  const c: Combo = { weapon, spec, secondary: secondary && secondary !== weapon ? secondary : null };
  if (!trial.wants(c)) return;
  lastTile = tilePx;
  const have = boardSize.get(comboKey(c)) ?? 0;
  if (have && pptServes(have, tilePx)) return;
  const ppt = boardPpt(tilePx);
  const id = `board:${comboKey(c)}@${ppt}`;
  if (!trial.ask(c, id)) return;
  boardSize.set(comboKey(c), ppt);
  // boards first (the fight), behind other boards
  const i = queue.findIndex((t) => t.kind === 'portrait');
  queue.splice(i < 0 ? queue.length : i, 0, { id, combo: c, kind: 'board', size: ppt });
  void pump();
}

/** A Portrait asks for its combination (the card or the tower's page opened). */
export function askPortrait(weapon: string, spec: string, secondary: string | null): void {
  const c: Combo = { weapon, spec, secondary: secondary && secondary !== weapon ? secondary : null };
  if (!trial.wants(c)) return;
  const size = portraitPx(typeof innerWidth === 'number' ? innerWidth : 390, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);
  if ((portraitSize.get(comboKey(c)) ?? 0) >= size) return;
  const id = `portrait:${comboKey(c)}@${size}`;
  if (!trial.ask(c, id)) return;
  portraitSize.set(comboKey(c), size);
  queue.push({ id, combo: c, kind: 'portrait', size });
  void pump();
}

async function pump(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    while (queue.length && trial.on) {
      const t = queue.shift()!;
      trial.making(t.id);
      try {
        if (t.kind === 'board') await makeBoard(t); else await makePortrait(t);
        trial.ready(t.id);
      } catch (e) {
        const f = failureOf(e, 'render');
        if (f) { fail(f); break; }
        trial.drop(t.id);
        (t.kind === 'board' ? boardSize : portraitSize).delete(comboKey(t.combo));
      }
    }
  } finally { busy = false; current = null; }
}

/** Runs a render job under the limit: too long and it is cancelled and counts as "too slow". */
async function timed<T>(make: (r: LiveRenderer) => LiveJob<T>): Promise<T> {
  const r = await renderer();
  if (QA.fail === 'error') throw new Error('forced render error (test build)');
  if (QA.fail === 'lost') throw Object.assign(new Error('forced lost context (test build)'), { code: 'lost' });
  const job = make(r);
  current = job as LiveJob<unknown>;
  const limit = QA.fail === 'slow' ? 1 : QA.limit;
  try { return await withLimit(job.done, limit, () => job.cancel()); } finally { current = null; }
}

async function makeBoard(t: Task): Promise<void> {
  const k = await keep();
  const key: KeepKey = boardKey(t.combo, { ppt: t.size, facings: FACINGS, quality: QUALITY, version: LIVE_RENDER_VERSION });
  let made = 0;
  const set = await k.getOrMake(key, async () => {
    const t0 = performance.now();
    const s = await timed((r) => r.board(t.combo, { ppt: t.size, facings: FACINGS, quality: QUALITY }));
    made = performance.now() - t0;
    return { data: s.data, pictures: s.pictures };
  });
  if (!trial.on) return;
  if (TRIAL_NOTES && hooks?.note && set.from !== 'memory') {
    const c = t.combo, name = c.weapon.charAt(0).toUpperCase() + c.weapon.slice(1) + (c.spec !== 'plain' ? ` (${c.spec})` : '') + (c.secondary ? ` with ${c.secondary}` : '');
    hooks.note(set.from === 'made' && made > 0 ? `${name}: drawn on this device in ${(made / 1000).toFixed(made < 10000 ? 1 : 0)} s.` : `${name}: its picture was kept from an earlier visit.`);
  }
  const art = boardArt(set as KeptSet<LiveBoardData>);
  const ck = comboKey(t.combo);
  pins.get('board:' + ck)?.();
  pins.set('board:' + ck, k.pin(key));
  putBoard(ck, art);
  changed();
}

async function makePortrait(t: Task): Promise<void> {
  const k = await keep();
  const key: KeepKey = portraitKey(t.combo, { size: t.size, quality: QUALITY, version: LIVE_RENDER_VERSION });
  const set = await k.getOrMake(key, async () => {
    const s = await timed((r) => r.portrait(t.combo, { size: t.size, quality: QUALITY }));
    return { data: s.data, pictures: s.pictures };
  });
  if (!trial.on) return;
  const p = await portraitLayers(set as KeptSet<LivePortraitData>);
  if (!trial.on) { revoke(p); return; }
  const ck = comboKey(t.combo);
  const old = portraitUrls.get(ck);
  putPortrait(ck, p);
  portraitUrls.set(ck, p);
  changed();
  // the old pictures go once the new ones are on the screen
  if (old) setTimeout(() => revoke(old), 2000);
}

/** The board art of a kept set, in the game's own shape (src/rpg/art.ts TowerBoardArt) with its pictures. */
export function boardArt(set: { data: LiveBoardData; picture(name: string): CanvasImageSource | null }): TowerBoardArt {
  const d = set.data;
  const parts = [d.base, d.head, ...(d.hardware ? [d.hardware] : [])];
  const sh = d.hardware ?? d.head;
  const images = [...parts.map((p) => p.image), sh.shadowImage];
  const sources: Record<string, CanvasImageSource> = {};
  for (const u of images) { const p = set.picture(u); if (p) sources[u] = p; }
  return {
    ppt: d.ppt, shadowScale: d.shadowScale, base: d.base, head: d.head, hardware: d.hardware, images,
    bytes: parts.reduce((n, p) => n + p.bytes, 0) + (sh.shadowBytes ?? 0), sources,
  };
}

/* ---------------------------------------------------------------- portraits as pictures the page can show */

const portraitUrls = new Map<string, PortraitLayers>();
function revoke(p: PortraitLayers): void { for (const u of p.layers) if (u.startsWith('blob:')) URL.revokeObjectURL(u); }

async function toUrl(img: CanvasImageSource & { width: number; height: number }): Promise<string> {
  let c: HTMLCanvasElement;
  if (img instanceof HTMLCanvasElement) c = img;
  else {
    c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    c.getContext('2d')!.drawImage(img, 0, 0);
  }
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
  if (!blob) throw new Error('portrait picture not encoded');
  const url = URL.createObjectURL(blob);
  // decoded before it is shown: the change from the baked picture happens without a blank frame
  const im = new Image();
  im.src = url;
  try { await im.decode(); } catch { /* shown anyway */ }
  return url;
}

async function portraitLayers(set: KeptSet<LivePortraitData>): Promise<PortraitLayers> {
  const d = set.data;
  const layers: string[] = [];
  for (const name of d.layers) {
    const p = set.pictures.find((q) => q.name === name);
    if (!p) throw new Error(`portrait layer ${name} missing`);
    layers.push(await toUrl(p.image as CanvasImageSource & { width: number; height: number }));
  }
  return { layers, w: d.size, h: d.size, box: d.box, ring: d.boxes[0] };
}

/* ---------------------------------------------------------------- the fallback */

function cancelAll(): void {
  queue.length = 0;
  try { current?.cancel(); } catch { /* gone */ }
}

/** Ends the trial for the visit: every tower back on its baked picture, the one message said once. */
function fail(f: LiveFailure): void {
  const text = trial.fail(f);
  liveOff.value = trial.failed;
  cancelAll();
  setShowDevice(false);
  clearDevice();
  const urls = [...portraitUrls.values()];
  portraitUrls.clear();
  // the device-made portraits go once the baked ones are on the screen
  setTimeout(() => { for (const p of urls) revoke(p); }, 2000);
  boardSize.clear(); portraitSize.clear();
  for (const un of pins.values()) un();
  pins.clear();
  changed();
  if (rendererP) rendererP.then((r) => { try { r.close(); } catch { /* gone */ } }, () => { /* never made */ });
  if (text) hooks?.say(text);
}

/** What the trial is doing (the test build's handle and the checks). */
export function liveStatus(): { setting: string; on: boolean; failed: LiveFailure | null; queue: number; busy: boolean; boards: string[]; portraits: string[] } {
  return {
    setting: trial.setting, on: trial.on, failed: trial.failed, queue: queue.length, busy,
    boards: [...boardSize.keys()].filter((k) => trial.state(`board:${k}@${boardSize.get(k)}`) === 'ready'),
    portraits: [...portraitUrls.keys()],
  };
}
/** True when the trial makes this combination (the Gunner's). */
export { inTrial };

// the test build's handle (VITE_QA=1, or the dev server): what the trial is doing, for the browser checks
if ((import.meta.env.VITE_QA || import.meta.env.DEV) && typeof window !== 'undefined') {
  (window as unknown as { __live: unknown }).__live = { status: liveStatus };
}

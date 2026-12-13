// The device side of every comparison: RENDER's renderer (its chunk loaded on demand) and KEEP's store, with the
// page's settings (quality, time budget) and the drawing of any set (baked or device-made, 16, 32 or 64 facings)
// through the board's own reduction (src/rpg/view/atlas.ts Sheet and blit), so both are drawn as the board draws
// them. Owner: PAGE.
import { signal } from '@preact/signals';
import {
  liveRenderSupport, loadLiveRenderer, liveBoardPpt, liveQuality, liveQualityKey, LIVE_RENDER_VERSION,
  type LiveBoardData, type LiveBoardSet, type LiveCombo, type LivePortraitData, type LivePortraitSet, type LiveQualityName,
  type LiveRenderer, type LiveSupport, type LiveThread,
} from '../render';
import { openKeep, pictureBytes, type Keep, type KeepKey, type KeptSet } from '../keep';
import type { TowerBoardArt } from '../../art';
import { Sheet, blit, type PF } from '../../view/atlas';
import { fitTile } from '../../view/marks';
import { boardPpt, portraitPx } from '../game';
import type { Combo } from './combos';

/* ---------------------------------------------------------------- settings of this visit */

export const QUALITIES: LiveQualityName[] = ['phone', 'fast', 'bake'];
export const quality = signal<LiveQualityName>('phone');
/** The renderer's time budget a slice (ms) while the fight runs. */
export const budget = signal(8);
/** Repeats of each timed measurement (the first is shown apart). */
export const repeats = signal(5);
/** Tower size on the board: a level 1 tower or a late one (level 30 and up, 1.3 times larger, as the board grows it). */
export const late = signal(true);

export function settingsText(): string {
  const where = runsOn.value ? `renders on the ${runsOn.value === 'worker' ? 'worker thread' : 'page\'s own thread'}` : 'renderer not loaded';
  return `${where} (asked: ${thread.value}), quality ${quality.value}, budget ${budget.value} ms a slice, ${repeats.value} runs each, ${late.value ? 'late towers (1.3 x)' : 'level 1 towers'}, renderer version ${LIVE_RENDER_VERSION}`;
}

/* ---------------------------------------------------------------- the board's tile on this screen */

/** The game's stage on a phone is about 390 x 590 CSS px; on this screen it is as wide as the page's column. */
export function boardTile(): { css: number; dpr: number; S: number; Se: number } {
  const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));
  const w = Math.min(560, Math.max(320, window.innerWidth || 390));
  const h = Math.round((w * 590) / 390);
  const S = fitTile(Math.round(w * dpr), Math.round(h * dpr), 10, 14);
  const grow = late.value ? 1.3 : 1;
  const Se = Math.round(S * Math.round(grow / 0.05) * 0.05);
  return { css: Se / dpr, dpr, S, Se };
}

/** The pixels a tile the game asks RENDER for on this screen (GAME's rule, src/rpg/live/game.ts boardPpt: 1.3 times
 *  the level 1 tile, rounded up to RENDER's step, so that one set serves a tower at every level by reduction). */
export function devicePpt(): number {
  return boardPpt(boardTile().S);
}
/** RENDER's own rule for exactly this tile (liveBoardPpt), shown beside it. */
export function exactPpt(): number {
  const t = boardTile();
  return liveBoardPpt(t.css, t.dpr);
}

/* ---------------------------------------------------------------- RENDER */

let supportCache: LiveSupport | null = null;
export function support(): LiveSupport {
  if (!supportCache) {
    try { supportCache = liveRenderSupport(); } catch (e) { supportCache = { ok: false, why: `The check failed: ${String(e)}`, webgl2: false, floatTargets: false, maxTexture: 0 }; }
  }
  return supportCache;
}

export const lost = signal<string | null>(null);
/** The time the renderer's chunk took to load and start, measured once in this visit. */
/** Where the renderer runs: RENDER's choice ('auto': a worker where the browser can, else the page's own thread),
 *  or forced. The stutter test means most on the page's own thread. */
export const thread = signal<LiveThread>('auto');
/** The thread the renderer of the current choice actually runs on, once loaded. */
export const runsOn = signal<'main' | 'worker' | null>(null);
/** The time the renderer's code took to load and start, per thread, measured once in this visit. */
export const chunkMs = signal<number | null>(null);
const renderers = new Map<LiveThread, Promise<LiveRenderer>>();
export function renderer(): Promise<LiveRenderer> {
  const t = thread.value;
  let p = renderers.get(t);
  if (!p) {
    const t0 = performance.now();
    p = loadLiveRenderer({ thread: t }).then((r) => {
      chunkMs.value = performance.now() - t0;
      r.onLost((why) => { lost.value = why; });
      return r;
    });
    renderers.set(t, p);
    p.catch(() => { renderers.delete(t); });
  }
  return p.then((r) => { if (thread.value === t) runsOn.value = r.thread; return r; });
}

export function liveCombo(c: Combo): LiveCombo { return { weapon: 'gunner', spec: c.spec, secondary: c.secondary }; }

/* ---------------------------------------------------------------- KEEP */

type SetData = LiveBoardData | LivePortraitData;
let keepP: Promise<Keep<SetData>> | null = null;
/** The page's own store (its own database name, so that the page never touches the game's). */
export function keep(): Promise<Keep<SetData>> {
  if (!keepP) keepP = openKeep<SetData>({ name: 'bfg-live-towers-page', version: LIVE_RENDER_VERSION });
  return keepP;
}
/** A second store on the same database with an empty memory: its answers come from the browser's store. */
export function freshKeep(): Promise<Keep<SetData>> { return openKeep<SetData>({ name: 'bfg-live-towers-page', version: LIVE_RENDER_VERSION }); }

export function boardKey(c: Combo, ppt: number, facings: number): KeepKey {
  return { weapon: 'gunner', spec: c.spec, secondary: c.secondary, kind: 'board', ppt, facings, quality: liveQualityKey(liveQuality(quality.value)), version: LIVE_RENDER_VERSION };
}
export function portraitKey(c: Combo, size: number): KeepKey {
  return { weapon: 'gunner', spec: c.spec, secondary: c.secondary, kind: 'portrait', ppt: size, facings: 1, quality: liveQualityKey(liveQuality(quality.value)), version: LIVE_RENDER_VERSION };
}

/** The portrait's size as the game asks for it on this screen (GAME's rule, portraitPx: the tower page's portrait at
 *  this device pixel ratio). */
export function portraitSize(): number {
  return portraitPx(window.innerWidth || 390, Math.min(3, Math.max(1, window.devicePixelRatio || 1)));
}

/** Makes a board set now (never from the store), timed from its start to its end (a wait in the queue left out). */
export async function makeBoard(c: Combo, facings: 16 | 32 | 64, pace: 'frame' | 'now', ppt = devicePpt()): Promise<{ set: LiveBoardSet; ms: number }> {
  const r = await renderer();
  const t0 = performance.now();
  const set = await r.board(liveCombo(c), { ppt, facings, quality: quality.value, budgetMs: budget.value, pace }).done;
  // the renderer's own count from start to end leaves out any wait behind another job in its queue
  return { set, ms: Number.isFinite(set.data.ms.elapsedMs) ? set.data.ms.elapsedMs : performance.now() - t0 };
}

export async function makePortrait(c: Combo, pace: 'frame' | 'now', size = portraitSize()): Promise<{ set: LivePortraitSet; ms: number }> {
  const r = await renderer();
  const t0 = performance.now();
  const set = await r.portrait(liveCombo(c), { size, quality: quality.value, budgetMs: budget.value, pace }).done;
  return { set, ms: Number.isFinite(set.data.ms.elapsedMs) ? set.data.ms.elapsedMs : performance.now() - t0 };
}

/** A board set through the store: kept pictures when there are, else made now and kept. */
export async function keptBoard(c: Combo, facings: 16 | 32 | 64 = 16, pace: 'frame' | 'now' = 'frame', ppt = devicePpt()): Promise<KeptSet<LiveBoardData>> {
  const k = await keep();
  const set = await k.getOrMake(boardKey(c, ppt, facings), async () => {
    const { set: s } = await makeBoard(c, facings, pace, ppt);
    return { data: s.data, pictures: s.pictures };
  });
  return set as KeptSet<LiveBoardData>;
}

export async function keptPortrait(c: Combo, pace: 'frame' | 'now' = 'frame', size = portraitSize()): Promise<KeptSet<LivePortraitData>> {
  const k = await keep();
  const set = await k.getOrMake(portraitKey(c, size), async () => {
    const { set: s } = await makePortrait(c, pace, size);
    return { data: s.data, pictures: s.pictures };
  });
  return set as KeptSet<LivePortraitData>;
}

export function setBytes(pictures: readonly { width: number; height: number }[]): number {
  return pictures.reduce((n, p) => n + pictureBytes(p), 0);
}

/* ---------------------------------------------------------------- drawing any set as the board draws it */

/** A board set's data as the game's TowerBoardArt (RENDER's rule: ppt of the set, shadowScale 2). */
export function deviceArt(d: LiveBoardData): TowerBoardArt {
  const parts = [d.base, d.head, ...(d.hardware ? [d.hardware] : [])];
  const sh = d.hardware ?? d.head;
  return { ppt: d.ppt, shadowScale: 2, base: d.base, head: d.head, hardware: d.hardware, images: [...new Set([...parts.map((p) => p.image), sh.shadowImage])], bytes: 0 };
}

/** One tower look reduced to tile size S (device px a tile), exactly as src/rpg/view/towers.ts builds it. */
export interface Look { base: PF; heads: PF[]; hw: PF[] | null; shadows: PF[]; facings: number }

export function buildLook(art: TowerBoardArt, images: Record<string, CanvasImageSource>, S: number): Look | null {
  const get = (u: string) => images[u] as HTMLImageElement | HTMLCanvasElement | undefined;
  const b = get(art.base.image), h = get(art.head.image), sh = get((art.hardware ?? art.head).shadowImage);
  if (!b || !h || !sh) return null;
  const k = S / art.ppt;
  const base = new Sheet(b, [art.base.frame], k).frames[0];
  const heads = new Sheet(h, art.head.frames, k).frames;
  const hwImg = art.hardware ? get(art.hardware.image) : undefined;
  const hw = art.hardware && hwImg ? new Sheet(hwImg, art.hardware.frames, k).frames : null;
  const shadows = new Sheet(sh, (art.hardware ?? art.head).shadows, k * art.shadowScale).frames;
  return { base, heads, hw, shadows, facings: heads.length };
}

/** Facing index for an angle (radians on screen, 0 = east, clockwise) at n facings. */
export function facingOf(angle: number, n: number): number {
  return ((Math.round((angle / (Math.PI * 2)) * n) % n) + n) % n;
}

/** Shadow, base, head and hardware at facing f, anchored at (gx, gy) device px: the board's order. */
export function drawLook(g: CanvasRenderingContext2D, L: Look, gx: number, gy: number, f: number): void {
  const i = ((f % L.facings) + L.facings) % L.facings;
  blit(g, L.shadows[i], gx, gy);
  blit(g, L.base, gx, gy);
  blit(g, L.heads[i], gx, gy);
  if (L.hw) blit(g, L.hw[i], gx, gy);
}

/* ---------------------------------------------------------------- the device's own description */

export function webglRenderer(): string {
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return 'no WebGL context';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const s = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : `${String(gl.getParameter(gl.RENDERER))} (the browser does not give the unmasked name)`;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return s;
  } catch (e) { return `not given (${String(e)})`; }
}

export function deviceDescription(): string[] {
  const n = navigator as Navigator & { deviceMemory?: number };
  const s = support();
  return [
    `User agent: ${navigator.userAgent}`,
    `Screen: ${screen.width} x ${screen.height} CSS px, window ${window.innerWidth} x ${window.innerHeight}, device pixel ratio ${window.devicePixelRatio}`,
    `WebGL renderer: ${webglRenderer()}`,
    `Can render (RENDER's check): ${s.ok ? 'yes' : `no: ${s.why ?? ''}`}; WebGL2 ${s.webgl2 ? 'yes' : 'no'}, float pictures ${s.floatTargets ? '32-bit' : s.ok ? '16-bit (as on iPhones)' : 'none'}, largest texture ${s.maxTexture} px`,
    `Processor cores reported: ${navigator.hardwareConcurrency ?? 'not given'}; device memory reported: ${n.deviceMemory ? `${n.deviceMemory} GB` : 'not given'}`,
  ];
}

/** The browser's own memory figure: Chrome's performance.memory; null where the browser gives none (Safari). */
export function browserMemory(): { used: number; total: number; limit: number } | null {
  const m = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  return m ? { used: m.usedJSHeapSize, total: m.totalJSHeapSize, limit: m.jsHeapSizeLimit } : null;
}

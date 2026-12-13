// The device renderer (RENDER): tower pictures made on the player's device with three.js from the models in
// art/rpg, in the game's own data shape. This file and everything it imports form the renderer chunk; the game
// reaches it only through loadLiveRenderer() in index.ts (one dynamic import). Never import it statically.
//
// It is the bake (art/rpg/board.js, portrait.js) at a chosen size: the same models, camera, light, look and layer
// scheme (each upper layer rendered with the layers below as holdouts, cut by them and carrying its shadow on
// them; one whole-tower shadow per facing at half size; every frame anchored at the tile centre), built from the
// same lower pieces (render.js render / renderTower, layers.js overLayer, pack.js trimColor / trimShadow), with the
// work cut into steps of one render or one CPU pass and run in slices that keep to a time budget.
import { THREE, initRenderer, setLighting, yawFor, yawForFacing, markOccluders, trimColor, trimShadow, render, renderTower, TOWER_LOOK,
  overLayer, withGround, blurShadow, alphaBox, type Sprite, type Piece, type SpriteOpts, type TowerLook, type Win } from './artlib';
import { assembleTower, disposeTower, windowFor, muzzlePoints, preloadModules as preload, type Tower } from './models';
import { layoutShelves } from './packing';
import { runSteps, JobQueue, makeJob, type Step } from './schedule';
import { splitTimer } from './split'; // TIMES: the finer split of a step's time, only when a job asks (split)
import { LIVE_RENDER_VERSION, LiveRenderError, liveQuality } from './common';
import type { LiveBoardOptions, LiveBoardSet, LiveCombo, LiveFrame, LiveFrameOptions, LiveJob, LivePace, LivePicture,
  LivePortraitOptions, LivePortraitSet, LiveProgress, LiveQuality, LiveRenderer, Offset, RpgBoardBase, RpgBoardHardware,
  RpgBoardHead, Frame, LiveBox } from './types';

/** Ground shadow strength of board shadows (board.js SH). */
const SH = 0.8;
/** Portrait constants (portrait.js PORTRAIT, SHADOW_K, SHADOW_BLUR at 1536 px). Checked against the art in the test. */
export const PORTRAIT_WIN: Win = { x0: -0.62, z0: -1.18, w: 1.76, h: 1.76 };
export const PORTRAIT_AIM: [number, number] = [1, 0.22];
export const PORTRAIT_SHADOW_K = 0.62;
export const PORTRAIT_BLUR_AT_1536 = 18;

// ---------------------------------------------------------------- options from the quality

/** Colour layers (board.js / portrait.js OPT at the chosen quality). */
function colourOpts(q: LiveQuality): SpriteOpts {
  const o: SpriteOpts = { quality: q.lights, ss: q.samples, shadowSize: q.shadowMap, detail: q.detail ? 1 : 0 };
  if (!q.glow) o.glow = false;
  if (!q.rim) o.rim = false;
  return o;
}
/** The S / B pair for cast shadows on lower layers (board.js CMP). */
function boardCmp(q: LiveQuality): SpriteOpts { return { quality: 0, ss: 1, ground: false, glow: false, detail: 1, shadowSize: q.shadowMap }; }
/** The S / B pair of portraits (portrait.js CMP: with ground shadows, the bake's light set when asked for). */
function portraitCmp(q: LiveQuality): SpriteOpts { return { quality: q.lights, ss: 1, glow: false, shadowSize: q.shadowMap }; }

/**
 * The rim light at fewer pixels a tile. TOWER_LOOK's rim is 0.007 tile wide, at least 1 px: 2 px at 312 px a tile,
 * then drawn down. At 60 to 120 px a tile it would be 1 px of full strength, about twice as strong on screen as
 * the baked rim drawn down; its strength is scaled so that the light it adds per tile of outline is the same.
 */
export function rimLook(ppt: number): TowerLook {
  const R0 = TOWER_LOOK.rim;
  if (Math.round(R0.width * ppt) >= 2) return {};   // wide enough to keep its own shape (portraits, 312 px a tile)
  const energy = (r: number): number => (r + 1) / 2;
  const at312 = energy(Math.max(1, Math.round(R0.width * 312))) * (ppt / 312);
  return { rim: { k: R0.k * Math.min(1, at312 / energy(1)) } };
}

// quick sets end in 'q' (lighting 'single'); the ids of the other qualities are as before
const qid = (q: LiveQuality): string => `s${q.samples}l${q.lights}${q.glow ? 'g' : ''}${q.layerShadows ? 'c' : ''}${q.rim ? 'r' : ''}${q.detail ? 'd' : ''}${q.shadowMap}${q.lighting === 'single' ? 'q' : ''}`;
/** Runs fn with the kit's lighting switched to the quality's (art/kit/engine.js setLighting), then puts it back. */
function withLighting<T>(q: LiveQuality, fn: () => T): T {
  const prev = setLighting(q.lighting);
  try { return fn(); } finally { setLighting(prev); }
}
/** The steps with the quality's lighting in force while each runs (its renders are synchronous). */
const litSteps = (q: LiveQuality, steps: Step[]): Step[] => steps.map((s) => ({ ...s, run: () => withLighting(q, () => s.run()) }));
const comboId = (c: LiveCombo): string => `${c.weapon}/${c.spec}${c.secondary && c.secondary !== c.weapon ? '+' + c.secondary : ''}`;
const hasHw = (c: LiveCombo): boolean => !!c.secondary && c.secondary !== c.weapon;

// ---------------------------------------------------------------- pictures

function canvasOf(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, w); c.height = Math.max(1, h);
  return c;
}
function pictureOf(name: string, p: { w: number; h: number; data: Uint8ClampedArray }): LivePicture {
  const c = canvasOf(p.w, p.h);
  if (p.w > 0 && p.h > 0 && p.data.length === p.w * p.h * 4) c.getContext('2d')!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), 0, 0);
  return { name, width: c.width, height: c.height, image: c };
}
/** Pieces into one atlas picture; frames in input order. */
function atlasOf(name: string, pieces: Piece[]): { picture: LivePicture; frames: Frame[]; bytes: number } {
  const l = layoutShelves(pieces, 4096);
  const c = canvasOf(l.width, l.height);
  const x = c.getContext('2d')!;
  pieces.forEach((p, i) => { if (!p.empty && p.w > 0 && p.h > 0) x.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.w, p.h), l.frames[i][0], l.frames[i][1]); });
  return { picture: { name, width: c.width, height: c.height, image: c }, frames: l.frames, bytes: c.width * c.height * 4 };
}

// ---------------------------------------------------------------- tower poses

interface Pose { yaw: number; hide?: 'turn' | 'hw'; occ?: ('base' | 'head' | 'turn' | 'hw')[]; withHw: boolean }
/** Puts a tower into one state from scratch (every step does this, so jobs never see each other's state). */
function pose(t: Tower, p: Pose): void {
  markOccluders(t.root, false);
  t.turn.visible = true;
  if (t.hw) {
    t.hw.visible = true;
    if (p.withHw && t.hw.parent !== t.turn) t.turn.add(t.hw);
    if (!p.withHw && t.hw.parent === t.turn) t.turn.remove(t.hw);
  }
  t.turn.rotation.y = p.yaw;
  if (p.hide === 'turn') t.turn.visible = false;
  if (p.hide === 'hw' && t.hw) t.hw.visible = false;
  for (const o of p.occ ?? []) {
    const g = o === 'base' ? t.base : o === 'head' ? t.head : o === 'turn' ? t.turn : t.hw;
    if (g) markOccluders(g, true);
  }
  t.root.updateMatrixWorld(true);
}
function unpose(t: Tower): void { markOccluders(t.root, false); t.turn.visible = true; if (t.hw) t.hw.visible = true; }

// ---------------------------------------------------------------- the renderer

// The wait before the next slice. On the page: the next display frame, or 120 ms when none comes (a browser may
// hold frames back, in a frame inside another page or while it saves power: that must never stop a job). In a
// worker there is no display frame to keep free, and a worker's frame callback is not to be relied on: the next
// task.
const inWorker = typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined';
const nextFrame = (): Promise<void> => new Promise((r) => {
  if (inWorker || typeof requestAnimationFrame !== 'function' || typeof document === 'undefined' || document.visibilityState === 'hidden') { setTimeout(r, 0); return; }
  let went = false;
  const go = (): void => { if (!went) { went = true; r(); } };
  requestAnimationFrame(() => setTimeout(go, 0));
  setTimeout(go, 120);
});
const nextTask = (): Promise<void> => new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); r(); }; ch.port2.postMessage(0); });
const now = (): number => performance.now();

export function createLiveRenderer(): LiveRenderer {
  let gl: THREE.WebGLRenderer;
  try { gl = initRenderer(); } catch (e) { throw new LiveRenderError('unsupported', `WebGL could not start: ${e instanceof Error ? e.message : String(e)}`); }
  const ctx = gl.getContext();
  if (!ctx || ctx.isContextLost()) throw new LiveRenderError('unsupported', 'WebGL could not start');
  let state: 'ready' | 'lost' | 'closed' = 'ready';
  let lostWhy = '';
  const lostSubs = new Set<(why: string) => void>();
  gl.domElement.addEventListener('webglcontextlost', () => {
    if (state !== 'ready') return;
    state = 'lost';
    lostWhy = 'The graphics context was taken back by the device (WebGL context lost).';
    for (const cb of lostSubs) { try { cb(lostWhy); } catch { /* the listener's own error */ } }
  });
  const stopReason = (cancelled: () => boolean) => (): LiveRenderError | null => {
    if (state === 'closed') return new LiveRenderError('closed', 'the renderer was closed');
    if (state === 'lost' || ctx.isContextLost()) { state = state === 'ready' ? 'lost' : state; return new LiveRenderError('lost', lostWhy || 'WebGL context lost'); }
    if (cancelled()) return new LiveRenderError('cancelled', 'cancelled');
    return null;
  };
  const queue = new JobQueue();

  // the base is the same for every tower: kept per size and quality while the renderer lives (free() drops it)
  const boardBases = new Map<string, { col: Piece; sh: Piece }>();
  const portraitBases = new Map<string, { layer: Sprite; box: LiveBox }>();
  // towers for frame(): the last few, so turning one tower does not rebuild its model
  const frameTowers = new Map<string, { t: Tower; win: Win; ppt: number }>();

  const check = (): void => { if (state !== 'ready') throw new LiveRenderError(state === 'closed' ? 'closed' : 'lost', state === 'closed' ? 'the renderer was closed' : lostWhy || 'WebGL context lost'); };

  function runner(o: { budgetMs?: number; pace?: LivePace; split?: boolean }, p: LiveProgress, tick: () => void, cancelled: () => boolean, steps: Step[]): Promise<void> {
    const sp = o.split ? splitTimer(gl, now) : null;
    return runSteps(steps, { budgetMs: o.budgetMs ?? 8, now, wait: o.pace === 'now' ? nextTask : nextFrame, stop: stopReason(cancelled), inner: sp?.take }, p, tick).finally(() => sp?.remove());
  }

  function board(combo: LiveCombo, o: LiveBoardOptions): LiveJob<LiveBoardSet> {
    const q = liveQuality(o.quality), ppt = o.ppt, F = o.facings;
    return makeJob(queue, async (p, tick, cancelled) => {
      check();
      await preload(combo);
      const id = `live/${comboId(combo)}@${ppt}x${F}.${qid(q)}.v${LIVE_RENDER_VERSION}`;
      const hw = hasHw(combo);
      const OPT = colourOpts(q), CMP = boardCmp(q), look = rimLook(ppt);
      let t!: Tower;
      let headWin!: Win, hwWin!: Win;
      let baseP: { col: Piece; sh: Piece } | undefined = boardBases.get(`${ppt}.${qid(q)}`);
      let S: Sprite | null = null;
      const yaws = Array.from({ length: F }, (_, i) => yawForFacing(i, F));
      const head: { col: Piece; sh: Piece; muzzles: Offset[]; grounds: Offset[] }[] = [];
      const hard: { col: Piece; sh: Piece }[] = [];
      let A: Sprite | null = null, B: Sprite | null = null, S2: Sprite | null = null;
      let pts: { muzzles: Offset[]; grounds: Offset[] } | null = null;
      const steps: Step[] = [];
      steps.push({ kind: 'build', run: async () => { t = await assembleTower(combo); } });
      steps.push({ kind: 'window', run: () => {
        pose(t, { yaw: 0, withHw: false });
        headWin = windowFor(t.root, t.turn, ppt, 16, F > 16 ? 0.1 : 0.08);
        if (hw) { pose(t, { yaw: 0, withHw: true }); hwWin = windowFor(t.root, t.turn, ppt, 16, F > 16 ? 0.1 : 0.08); }
        unpose(t);
      } });
      if (!baseP) steps.push({ kind: 'base', run: () => {
        pose(t, { yaw: 0, hide: 'turn', withHw: false });
        const win = windowFor(t.base, null, ppt, 1);
        const s = renderTower(t.root, win, ppt, OPT, null, look);
        unpose(t);
        baseP = { col: trimColor(s), sh: trimShadow(s, SH) };
        boardBases.set(`${ppt}.${qid(q)}`, baseP);
      } });
      // the base alone in the head's window, for the head's shadow on it and its rim (board.js bakeHead S)
      steps.push({ kind: 'S', run: () => { pose(t, { yaw: 0, hide: 'turn', withHw: false }); S = render(t.root, headWin, ppt, CMP); unpose(t); } });
      for (let i = 0; i < F; i++) {
        steps.push({ kind: 'A', run: () => {
          pose(t, { yaw: yaws[i], occ: ['base'], withHw: false });
          A = renderTower(t.root, headWin, ppt, OPT, S, look);
          pts = muzzlePoints(t, ppt);
          unpose(t);
        } });
        if (q.layerShadows) steps.push({ kind: 'B', run: () => { pose(t, { yaw: yaws[i], occ: ['turn'], withHw: false }); B = render(t.root, headWin, ppt, CMP); unpose(t); } });
        steps.push({ kind: 'C', run: () => {
          const col = trimColor(overLayer(A!, S!, q.layerShadows ? B : null)), sh = trimShadow(A!, SH);
          head.push({ col, sh, muzzles: pts!.muzzles, grounds: pts!.grounds });
          A = null; B = null;
        } });
      }
      if (hw) for (let i = 0; i < F; i++) {
        const needS = q.layerShadows || q.rim;
        if (needS) steps.push({ kind: 'S', run: () => { pose(t, { yaw: yaws[i], hide: 'hw', withHw: true }); S2 = render(t.root, hwWin, ppt, CMP); unpose(t); } });
        steps.push({ kind: 'A', run: () => { pose(t, { yaw: yaws[i], occ: ['base', 'head'], withHw: true }); A = renderTower(t.root, hwWin, ppt, OPT, needS ? S2 : null, look); unpose(t); } });
        if (q.layerShadows) steps.push({ kind: 'B', run: () => { pose(t, { yaw: yaws[i], occ: ['hw'], withHw: true }); B = render(t.root, hwWin, ppt, CMP); unpose(t); } });
        steps.push({ kind: 'C', run: () => {
          const col = trimColor(S2 ? overLayer(A!, S2, q.layerShadows ? B : null) : A!), sh = trimShadow(A!, SH);
          hard.push({ col, sh });
          A = null; B = null; S2 = null;
        } });
      }
      let out: LiveBoardSet | null = null;
      steps.push({ kind: 'pack', run: () => {
        const pictures: LivePicture[] = [];
        const ba = atlasOf(`live/base@${ppt}.${qid(q)}.v${LIVE_RENDER_VERSION}`, [baseP!.col, baseP!.sh]);
        pictures.push(ba.picture);
        const base: RpgBoardBase = { image: ba.picture.name, bytes: ba.bytes, frame: ba.frames[0], shadow: ba.frames[1], top: Math.round(baseP!.col.ay) };
        const hc = atlasOf(`${id}/head`, head.map((h) => h.col)), hs = atlasOf(`${id}/head.shadow`, head.map((h) => h.sh));
        pictures.push(hc.picture, hs.picture);
        const tops = head.map((h) => Math.round(h.col.ay));
        const headE: RpgBoardHead = { image: hc.picture.name, bytes: hc.bytes, frames: hc.frames, shadowImage: hs.picture.name, shadowBytes: hs.bytes,
          shadows: hs.frames, muzzles: head.map((h) => h.muzzles), grounds: head.map((h) => h.grounds), top: Math.max(...tops), tops };
        let hardware: RpgBoardHardware | null = null;
        if (hw) {
          const wc = atlasOf(`${id}/hw`, hard.map((h) => h.col)), ws = atlasOf(`${id}/hw.shadow`, hard.map((h) => h.sh));
          pictures.push(wc.picture, ws.picture);
          hardware = { image: wc.picture.name, bytes: wc.bytes, frames: wc.frames, shadowImage: ws.picture.name, shadowBytes: ws.bytes, shadows: ws.frames,
            top: Math.max(...hard.map((h) => Math.round(h.col.ay))) };
        }
        const images: Record<string, LivePicture['image']> = {};
        for (const pc of pictures) images[pc.name] = pc.image;
        out = { data: { combo: { ...combo }, ppt, facings: F, shadowScale: 2, quality: q, version: LIVE_RENDER_VERSION, base, head: headE, hardware, ms: p }, pictures, images };
      } });
      try {
        await runner(o, p, tick, cancelled, litSteps(q, steps));
      } finally {
        if (t) disposeTower(t);
      }
      const r = out as LiveBoardSet | null;
      if (!r) throw new LiveRenderError('failed', 'the set was not finished');
      r.data.ms = { ...p };
      return r;
    }, o.signal);
  }

  function portrait(combo: LiveCombo, o: LivePortraitOptions = {}): LiveJob<LivePortraitSet> {
    const q = liveQuality(o.quality), size = Math.round(o.size ?? 512);
    return makeJob(queue, async (p, tick, cancelled) => {
      check();
      await preload(combo);
      const id = `live/${comboId(combo)}@p${size}.${qid(q)}.v${LIVE_RENDER_VERSION}`;
      const PPT = size / PORTRAIT_WIN.w;
      const OPT = colourOpts(q), CMP = portraitCmp(q), look = rimLook(PPT);
      const sigma = (PORTRAIT_BLUR_AT_1536 * size) / 1536;
      const soft = (s: Sprite): Sprite => blurShadow(s, sigma);
      const yaw = yawFor(PORTRAIT_AIM[0], PORTRAIT_AIM[1]);
      const hw = hasHw(combo);
      let t!: Tower;
      const bkey = `${size}.${qid(q)}`;
      let baseL = portraitBases.get(bkey);
      let S: Sprite | null = null, A: Sprite | null = null, B: Sprite | null = null;
      const layers: { s: Sprite; box: LiveBox }[] = [];
      const steps: Step[] = [{ kind: 'build', run: async () => { t = await assembleTower(combo); } }];
      if (!baseL) steps.push({ kind: 'pbase', run: () => {
        pose(t, { yaw, hide: 'turn', withHw: false });
        const s0 = soft(renderTower(t.root, PORTRAIT_WIN, PPT, OPT, null, look));
        unpose(t);
        baseL = { layer: withGround(s0, PORTRAIT_SHADOW_K), box: alphaBox(s0) ?? { x: 0, y: 0, w: 0, h: 0 } };
        portraitBases.set(bkey, baseL);
      } });
      const layer = (withHw: boolean, hideS: 'turn' | 'hw', occA: ('base' | 'head')[], occB: 'turn' | 'hw'): void => {
        steps.push({ kind: 'pS', run: () => { pose(t, { yaw, hide: hideS, withHw }); S = soft(render(t.root, PORTRAIT_WIN, PPT, CMP)); unpose(t); } });
        steps.push({ kind: 'pA', run: () => { pose(t, { yaw, occ: occA, withHw }); A = soft(renderTower(t.root, PORTRAIT_WIN, PPT, OPT, S, look)); unpose(t); } });
        steps.push({ kind: 'pB', run: () => { pose(t, { yaw, occ: [occB], withHw }); B = render(t.root, PORTRAIT_WIN, PPT, CMP); unpose(t); } });
        steps.push({ kind: 'pC', run: () => {
          layers.push({ s: overLayer(A!, S!, q.layerShadows ? B : null, { k: PORTRAIT_SHADOW_K }), box: alphaBox(A!) ?? { x: 0, y: 0, w: 0, h: 0 } });
          S = A = B = null;
        } });
      };
      layer(false, 'turn', ['base'], 'turn');
      if (hw) layer(true, 'hw', ['base', 'head'], 'hw');
      let out: LivePortraitSet | null = null;
      steps.push({ kind: 'ppack', run: () => {
        const all = [{ s: baseL!.layer, box: baseL!.box, name: `live/base@p${size}.${qid(q)}.v${LIVE_RENDER_VERSION}` },
          ...layers.map((l, i) => ({ ...l, name: `${id}/${i === 0 ? 'head' : 'hw'}` }))];
        const pictures = all.map((l) => pictureOf(l.name, { w: l.s.W, h: l.s.H, data: l.s.rgba }));
        const boxes = all.map((l) => l.box);
        const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
        const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
        out = { data: { combo: { ...combo }, size, quality: q, version: LIVE_RENDER_VERSION, layers: pictures.map((pc) => pc.name), boxes, box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, ms: p }, pictures };
      } });
      try { await runner(o, p, tick, cancelled, litSteps(q, steps)); } finally { if (t) disposeTower(t); }
      const r = out as LivePortraitSet | null;
      if (!r) throw new LiveRenderError('failed', 'the portrait was not finished');
      r.data.ms = { ...p };
      return r;
    }, o.signal);
  }

  async function frame(combo: LiveCombo, o: LiveFrameOptions): Promise<LiveFrame> {
    check();
    await preload(combo);
    const q = liveQuality(o.quality ?? 'fast'), ppt = o.ppt;
    const key = `${comboId(combo)}@${ppt}`;
    let ft = frameTowers.get(key);
    const t0 = now();
    if (!ft) {
      const t = await assembleTower(combo);
      pose(t, { yaw: 0, withHw: true });
      ft = { t, win: windowFor(t.root, t.turn, ppt, 16, 0.1), ppt };
      frameTowers.set(key, ft);
      while (frameTowers.size > 6) { const [k, v] = frameTowers.entries().next().value!; disposeTower(v.t); frameTowers.delete(k); }
    } else { frameTowers.delete(key); frameTowers.set(key, ft); }
    const t = ft.t;
    pose(t, { yaw: yawFor(Math.cos(o.angle), Math.sin(o.angle)), withHw: true });
    const s = withLighting(q, () => renderTower(t.root, ft.win, ppt, colourOpts(q), null, rimLook(ppt)));
    const pts = muzzlePoints(t, ppt);
    unpose(t);
    check();
    const col = trimColor(s), sh = trimShadow(s, SH);
    const picture = pictureOf(`live/${key}/frame`, col), shadow = pictureOf(`live/${key}/frame.shadow`, sh);
    const r2 = (v: number): number => Math.round(v * 100) / 100;
    return { ppt, shadowScale: 2, picture, frame: [0, 0, col.w, col.h, r2(col.ax), r2(col.ay)], shadow, shadowFrame: [0, 0, sh.w, sh.h, r2(sh.ax), r2(sh.ay)],
      muzzles: pts.muzzles, grounds: pts.grounds, ms: now() - t0 };
  }

  function free(): void {
    for (const v of frameTowers.values()) disposeTower(v.t);
    frameTowers.clear(); boardBases.clear(); portraitBases.clear();
    if (state === 'ready') gl.renderLists.dispose();
  }

  return {
    get state() { return state; },
    thread: 'main',
    onLost(cb) { lostSubs.add(cb); return () => { lostSubs.delete(cb); }; },
    board, portrait, frame, free,
    close() { if (state === 'closed') return; free(); state = 'closed'; try { gl.dispose(); gl.forceContextLoss(); } catch { /* already gone */ } },
  };
}

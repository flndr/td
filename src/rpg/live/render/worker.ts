// The renderer in a worker: the same engine on an OffscreenCanvas, so the page's main thread is never held by a
// render (only by receiving the finished pictures). Started by remote.ts; never import this file.
import type { LiveBoardOptions, LiveFrameOptions, LivePicture, LivePortraitOptions, LiveRenderer, LiveCombo, LiveJob } from './types';
import { LiveRenderError } from './common';

// The art kit makes its canvases with document.createElement('canvas'): a worker has no document, so give it
// one that makes OffscreenCanvases (WebGL2 and 2D both work on them).
const g = globalThis as unknown as { document?: unknown };
if (typeof g.document === 'undefined') {
  const make = (tag: string): OffscreenCanvas => { if (tag !== 'canvas') throw new Error(`no ${tag} in a worker`); return new OffscreenCanvas(300, 150); };
  g.document = { createElement: make, createElementNS: (_ns: string, tag: string) => make(tag), visibilityState: 'visible' };
}

export type ToWorker =
  | { type: 'init' }
  | { type: 'board'; id: number; combo: LiveCombo; o: Omit<LiveBoardOptions, 'signal'> }
  | { type: 'portrait'; id: number; combo: LiveCombo; o: Omit<LivePortraitOptions, 'signal'> }
  | { type: 'frame'; id: number; combo: LiveCombo; o: LiveFrameOptions }
  | { type: 'cancel'; id: number }
  | { type: 'free' }
  | { type: 'close' };
export type FromWorker =
  | { type: 'ready' }
  | { type: 'lost'; why: string }
  | { type: 'progress'; id: number; p: unknown }
  | { type: 'done'; id: number; result: unknown }
  | { type: 'fail'; id: number; code: string; message: string };

const post = (m: FromWorker, transfer: Transferable[] = []): void => (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage(m, transfer);

/** Pictures become ImageBitmaps, transferred (not copied) to the page. */
function out(pics: LivePicture[], transfer: Transferable[]): LivePicture[] {
  return pics.map((p) => {
    const c = p.image as unknown as OffscreenCanvas;
    const bmp = c.transferToImageBitmap();
    transfer.push(bmp);
    return { name: p.name, width: p.width, height: p.height, image: bmp };
  });
}

let R: LiveRenderer | null = null;
const jobs = new Map<number, LiveJob<unknown>>();

function fail(id: number, e: unknown): void {
  const code = e instanceof LiveRenderError ? e.code : 'failed';
  post({ type: 'fail', id, code, message: e instanceof Error ? e.message : String(e) });
}

self.onmessage = async (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  try {
    if (m.type === 'init') {
      const { createLiveRenderer } = await import('./engine');
      R = createLiveRenderer();
      R.onLost((why) => post({ type: 'lost', why }));
      post({ type: 'ready' });
      return;
    }
    if (!R) throw new LiveRenderError('failed', 'the worker renderer is not started');
    if (m.type === 'board' || m.type === 'portrait') {
      const job = (m.type === 'board' ? R.board(m.combo, m.o as LiveBoardOptions) : R.portrait(m.combo, m.o)) as LiveJob<{ data: unknown; pictures: LivePicture[] }>;
      jobs.set(m.id, job as LiveJob<unknown>);
      job.onProgress((p) => post({ type: 'progress', id: m.id, p: { ...p } }));
      try {
        const r = await job.done;
        const transfer: Transferable[] = [];
        post({ type: 'done', id: m.id, result: { data: r.data, pictures: out(r.pictures, transfer) } }, transfer);
      } catch (e) { fail(m.id, e); } finally { jobs.delete(m.id); }
      return;
    }
    if (m.type === 'frame') {
      try {
        const f = await R.frame(m.combo, m.o);
        const transfer: Transferable[] = [];
        const [picture, shadow] = out([f.picture, f.shadow], transfer);
        post({ type: 'done', id: m.id, result: { ...f, picture, shadow } }, transfer);
      } catch (e) { fail(m.id, e); }
      return;
    }
    if (m.type === 'cancel') { jobs.get(m.id)?.cancel(); return; }
    if (m.type === 'free') { R.free(); return; }
    if (m.type === 'close') { R.close(); return; }
  } catch (e) {
    if (m.type === 'init') post({ type: 'fail', id: -1, code: e instanceof LiveRenderError ? e.code : 'unsupported', message: e instanceof Error ? e.message : String(e) });
    else if ('id' in m) fail(m.id, e);
  }
};

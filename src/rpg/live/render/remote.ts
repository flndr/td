// The page's side of the worker renderer: a LiveRenderer whose work runs in worker.ts. Loaded by index.ts with a
// dynamic import; it holds only the worker's URL, the worker itself is its own file.
import { LiveRenderError } from './common';
import { copyProgress, newProgress } from './schedule';
import type { FromWorker, ToWorker } from './worker';
import type { LiveBoardOptions, LiveBoardSet, LiveCombo, LiveErrorCode, LiveFrame, LiveFrameOptions, LiveJob, LivePicture,
  LivePortraitOptions, LivePortraitSet, LiveProgress, LiveRenderer } from './types';

interface Pending { resolve(v: unknown): void; reject(e: unknown): void; progress?: LiveProgress; tick?: () => void }

/** Starts the worker and waits until its renderer is made. Rejects with LiveRenderError when the worker cannot
 *  render (no WebGL2 on an OffscreenCanvas in a worker, for one): the caller then uses the main thread. */
export function createRemoteRenderer(timeoutMs = 15000): Promise<LiveRenderer> {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'live-render' });
  const send = (m: ToWorker): void => w.postMessage(m);
  let state: 'ready' | 'lost' | 'closed' = 'ready';
  let lostWhy = '';
  const lostSubs = new Set<(why: string) => void>();
  const pending = new Map<number, Pending>();
  let nextId = 1;

  const failAll = (code: LiveErrorCode, why: string): void => {
    for (const p of pending.values()) p.reject(new LiveRenderError(code, why));
    pending.clear();
  };
  const lose = (why: string): void => {
    if (state !== 'ready') return;
    state = 'lost'; lostWhy = why;
    failAll('lost', why);
    for (const cb of lostSubs) { try { cb(why); } catch { /* the listener's own error */ } }
  };

  function check(): void {
    if (state !== 'ready') throw new LiveRenderError(state, state === 'closed' ? 'the renderer was closed' : lostWhy);
  }
  function job<T>(type: 'board' | 'portrait', combo: LiveCombo, o: LiveBoardOptions | LivePortraitOptions): LiveJob<T> {
    const progress = newProgress();
    const subs = new Set<(p: LiveProgress) => void>();
    const id = nextId++;
    const tick = (): void => { for (const cb of subs) { try { cb(progress); } catch { /* the listener's own error */ } } };
    const { signal, ...rest } = o;
    const done = new Promise<T>((resolve, reject) => {
      check();
      pending.set(id, { resolve: (v) => resolve(v as T), reject, progress, tick });
      send({ type, id, combo, o: rest } as ToWorker);
    }).then((r) => {
      const set = r as unknown as { data: { ms: LiveProgress }; pictures: LivePicture[]; images?: Record<string, LivePicture['image']> };
      copyProgress(progress, set.data.ms);
      if (type === 'board') { const images: Record<string, LivePicture['image']> = {}; for (const pc of set.pictures) images[pc.name] = pc.image; set.images = images; }
      return r;
    });
    done.catch(() => undefined);
    const cancel = (): void => { if (pending.has(id)) send({ type: 'cancel', id }); };
    if (signal) { if (signal.aborted) cancel(); else signal.addEventListener('abort', cancel, { once: true }); }
    return { done, progress, onProgress(cb) { subs.add(cb); return () => { subs.delete(cb); }; }, cancel };
  }

  const api: LiveRenderer = {
    get state() { return state; },
    thread: 'worker',
    onLost(cb) { lostSubs.add(cb); return () => { lostSubs.delete(cb); }; },
    board: (combo, o) => job<LiveBoardSet>('board', combo, o),
    portrait: (combo, o = {}) => job<LivePortraitSet>('portrait', combo, o),
    frame(combo: LiveCombo, o: LiveFrameOptions): Promise<LiveFrame> {
      return new Promise<LiveFrame>((resolve, reject) => {
        check();
        const id = nextId++;
        pending.set(id, { resolve: (v) => resolve(v as LiveFrame), reject });
        send({ type: 'frame', id, combo, o });
      });
    },
    free() { if (state === 'ready') send({ type: 'free' }); },
    close() {
      if (state === 'closed') return;
      state = 'closed';
      failAll('closed', 'the renderer was closed');
      try { send({ type: 'close' }); } catch { /* gone */ }
      setTimeout(() => w.terminate(), 50);
    },
  };

  return new Promise<LiveRenderer>((resolve, reject) => {
    let started = false;
    const timer = setTimeout(() => { if (!started) { w.terminate(); reject(new LiveRenderError('unsupported', 'the render worker did not start in time')); } }, timeoutMs);
    w.onerror = (e) => {
      e.preventDefault?.();
      if (!started) { clearTimeout(timer); w.terminate(); reject(new LiveRenderError('unsupported', `the render worker failed: ${e.message || 'error'}`)); return; }
      lose(`the render worker stopped: ${e.message || 'error'}`);
    };
    w.onmessage = (ev: MessageEvent<FromWorker>) => {
      const m = ev.data;
      if (m.type === 'ready') { started = true; clearTimeout(timer); resolve(api); return; }
      if (m.type === 'lost') { lose(m.why); return; }
      if (m.type === 'fail' && m.id === -1) { clearTimeout(timer); w.terminate(); reject(new LiveRenderError('unsupported', m.message)); return; }
      const p = pending.get(m.id);
      if (!p) return;
      if (m.type === 'progress') { if (p.progress) copyProgress(p.progress, m.p as LiveProgress); p.tick?.(); return; }
      pending.delete(m.id);
      if (m.type === 'done') p.resolve(m.result);
      else if (m.type === 'fail') p.reject(new LiveRenderError(m.code as LiveErrorCode, m.message));
    };
    send({ type: 'init' });
  });
}

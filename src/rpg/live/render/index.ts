// The device renderer's small entry (RENDER): types, constants, the device check and loadLiveRenderer().
// No three.js and no art module here: the renderer itself (three.js, art/kit, art/rpg) is the chunk behind the one
// dynamic import in loadLiveRenderer(). Published in concept/docs/next/LIVE_TOWERS_BUILD.md, "What the others read:
// RENDER".
import { LiveRenderError } from './common';
import type { LivePicture, LiveRenderer, LiveSupport } from './types';

export * from './types';
export { LIVE_RENDER_VERSION, LIVE_SCOPE, LIVE_QUALITY, liveCovers, liveQuality, liveQualityKey, liveBoardPpt, liveFacing, LiveRenderError } from './common';

let support: LiveSupport | null = null;
let pretend: string | null = null;

/** Makes liveRenderSupport() and loadLiveRenderer() answer as a device that cannot render (the page's "pretend
 *  it cannot" button), with this reason; null ends it. */
export function setLivePretend(why: string | null): void { pretend = why; }

/**
 * Can this device render at all? The first call makes a throwaway WebGL2 context (a few ms), checks that float
 * render targets work (the kit's renderer accumulates its light passes in them) and gives the context back.
 * The answer is kept; it does not load the renderer.
 */
export function liveRenderSupport(): LiveSupport {
  if (pretend) return { ok: false, why: pretend, webgl2: false, floatTargets: false, maxTexture: 0 };
  if (support) return support;
  const no = (why: string, webgl2 = false, floatTargets = false, maxTexture = 0): LiveSupport => ({ ok: false, why, webgl2, floatTargets, maxTexture });
  if (typeof document === 'undefined') return (support = no('no page to draw in'));
  let gl: WebGL2RenderingContext | null = null;
  try {
    const c = document.createElement('canvas');
    gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: false });
  } catch { gl = null; }
  if (!gl) return (support = no('this browser gives no WebGL2'));
  const floatTargets = !!gl.getExtension('EXT_color_buffer_float');
  const maxTexture = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 0;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  if (!floatTargets) return (support = no('this device cannot render into float pictures (EXT_color_buffer_float)', true, false, maxTexture));
  if (maxTexture < 2048) return (support = no('this device allows only small pictures', true, true, maxTexture));
  return (support = { ok: true, why: null, webgl2: true, floatTargets, maxTexture });
}

export type LiveThread = 'auto' | 'main' | 'worker';
const loading = new Map<'main' | 'worker', Promise<LiveRenderer>>();

function loadOn(thread: 'main' | 'worker'): Promise<LiveRenderer> {
  const had = loading.get(thread);
  if (had) return had.then((r) => (r.state === 'ready' ? r : Promise.reject(new LiveRenderError(r.state === 'lost' ? 'lost' : 'closed', `the renderer is ${r.state}`))));
  const p = (thread === 'worker' ? import('./remote').then((m) => m.createRemoteRenderer()) : import('./engine').then((m) => m.createLiveRenderer()))
    .catch((e: unknown) => {
      loading.delete(thread);
      if (e instanceof LiveRenderError) throw e;
      throw new LiveRenderError('failed', `the renderer could not be loaded: ${e instanceof Error ? e.message : String(e)}`);
    });
  loading.set(thread, p);
  return p;
}

/**
 * Loads the renderer and makes it (one per page and thread; later calls give the same one while it is usable).
 * thread 'auto' (the default): in a worker where the browser can render there (OffscreenCanvas with WebGL2 in a
 * worker), else on the main thread. Rejects with LiveRenderError 'unsupported' or 'failed'.
 */
export function loadLiveRenderer(o: { thread?: LiveThread } = {}): Promise<LiveRenderer> {
  if (pretend) return Promise.reject(new LiveRenderError('unsupported', pretend));
  const s = liveRenderSupport();
  if (!s.ok) return Promise.reject(new LiveRenderError('unsupported', s.why ?? 'cannot render'));
  const t = o.thread ?? 'auto';
  if (t === 'main' || t === 'worker') return loadOn(t);
  if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') return loadOn('main');
  return loadOn('worker').catch(() => loadOn('main'));
}

/** A picture as a Blob (PNG by default), for keeping. */
export async function pictureToBlob(p: LivePicture, type = 'image/png'): Promise<Blob> {
  const img = p.image;
  if (typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) {
    return new Promise((res, rej) => img.toBlob((b) => (b ? res(b) : rej(new Error('the picture could not be encoded'))), type));
  }
  const c = new OffscreenCanvas(p.width, p.height);
  c.getContext('2d')!.drawImage(img, 0, 0);
  return c.convertToBlob({ type });
}

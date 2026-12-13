// The finer split of a step's time (LiveBoardOptions.split): timing wrappers put on the kit's one WebGLRenderer
// instance (art/kit/engine.js init(); art/ itself is not touched) for the length of one job, then taken off.
// - 'draw': time inside renderer.render(): the browser takes the draw calls (and compiles a shader the first time);
//   on most devices the graphics chip works on them afterwards, out of sight of this clock.
// - 'wait': before every read-back, one 1 x 1 pixel read of the same picture: it returns only once the graphics
//   chip has finished every draw before it, so its time is the drawing the chip still had to do.
// - 'read': the read-back itself (renderer.readRenderTargetPixels): copying the picture off the chip.
// What is left of a step is JavaScript (the kit's pixel passes, the 16-bit float conversion, cutting, packing).
// Part of the renderer chunk.
import type { THREE } from './artlib';

type Gl = THREE.WebGLRenderer;
type Read = Gl['readRenderTargetPixels'];

export interface SplitTimer {
  /** ms of each part since the last call; counting starts again. */
  take(): Record<string, number>;
  /** Puts the renderer's own methods back. */
  remove(): void;
}

export function splitTimer(gl: Gl, now: () => number): SplitTimer {
  const own = gl as unknown as Record<string, unknown>;
  const hadRender = Object.prototype.hasOwnProperty.call(own, 'render'), hadRead = Object.prototype.hasOwnProperty.call(own, 'readRenderTargetPixels');
  const render0 = gl.render, read0 = gl.readRenderTargetPixels;
  let draw = 0, wait = 0, read = 0, depth = 0;
  gl.render = function (this: Gl, ...a: Parameters<Gl['render']>) {
    if (depth++) { try { return render0.apply(this, a); } finally { depth--; } }
    const t = now();
    try { return render0.apply(this, a); } finally { draw += now() - t; depth--; }
  } as Gl['render'];
  gl.readRenderTargetPixels = function (this: Gl, ...a: Parameters<Read>) {
    const [rt, , , , , buffer] = a;
    const t0 = now();
    try {
      const Ctor = (buffer as unknown as { constructor: new (n: number) => ArrayBufferView }).constructor;
      read0.call(this, rt, 0, 0, 1, 1, new Ctor(4) as Parameters<Read>[5]);
    } catch { /* a read this small can only fail where the real one does: it is then timed as a read */ }
    const t1 = now();
    try { return read0.apply(this, a); } finally { wait += t1 - t0; read += now() - t1; }
  } as Read;
  return {
    take() { const r = { draw, wait, read }; draw = wait = read = 0; return r; },
    remove() {
      if (hadRender) gl.render = render0; else delete own.render;
      if (hadRead) gl.readRenderTargetPixels = read0; else delete own.readRenderTargetPixels;
    },
  };
}

import * as K from '../kit/index.js';
import { renderSprite, init } from '../kit/engine.js';
export function dbg() {
  const r = init(); const gl = r.getContext();
  const s = renderSprite(K.box(0.4, 0.3, 0.4, K.paint(0xff0000)), { x0: -0.5, z0: -0.8, w: 1, h: 1 }, 40, { quality: 0, ss: 1 });
  let maxA = 0, sum = 0; for (let i = 0; i < s.W * s.H; i++) { maxA = Math.max(maxA, s.rgba[i * 4 + 3]); sum += s.rgba[i*4]; }
  let maxS = 0; for (const v of s.shadow) maxS = Math.max(maxS, v);
  return { floatBlend: !!gl.getExtension('EXT_float_blend'), cbf: !!gl.getExtension('EXT_color_buffer_float'), maxA, sum, maxS, webgl2: r.capabilities.isWebGL2 };
}

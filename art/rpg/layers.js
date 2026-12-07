// Layer compositing shared by the board and portrait bakes.
//
// A tower is drawn as stacked layers: base, head, hardware. Each upper layer is rendered with everything below
// it as an invisible holdout (so it is cut where the lower parts hide it), and it also carries the shadow it
// casts onto the layers below: that comes from comparing a render of the lower parts alone (S) with the same
// render where the upper layer is an invisible shadow caster (B).
import { trimColor } from '../kit/pack.js';

const lum = (d, i) => 0.3 * d[i] + 0.55 * d[i + 1] + 0.15 * d[i + 2];
export const SH_RGB = [10, 13, 18];

/**
 * Upper layer colour over its shadow on the lower layers (straight alpha).
 * A: the layer rendered with the lower parts as holdouts. S, B: the lower parts alone / with the layer as caster
 * (same window, same quality between the two). ground: { k } adds the layer's extra ground shadow (portraits).
 */
export function overLayer(A, S, B, ground = null) {
  const W = A.W, N = W * A.H, out = new Uint8ClampedArray(N * 4), a0 = S.rgba;
  for (let k = 0; k < N; k++) {
    const i = k * 4, ca = a0[i + 3] / 255;
    let under = 0;
    if (B && ca > 0.02 && B.rgba[i + 3] >= a0[i + 3] - 8) {
      const l0 = lum(a0, i), l1 = lum(B.rgba, i);
      // real cast shadows only: differences under ~5 % are sampling noise between the two renders
      if (l0 > 1 && l1 < l0) { const d = 1 - l1 / l0; under = Math.min(0.85, d * Math.min(1, Math.max(0, (d - 0.05) / 0.06))) * ca; }
    }
    if (ground) {
      const g0 = ground.k * S.shadow[k] / 255, g1 = ground.k * A.shadow[k] / 255;
      if (g1 > g0) under = Math.max(under, (g1 - g0) / (1 - g0) * (1 - ca));
    }
    const ma = A.rgba[i + 3] / 255, oa = ma + under * (1 - ma);
    if (oa <= 0.004) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round((A.rgba[i + c] * ma + SH_RGB[c] * under * (1 - ma)) / oa);
    out[i + 3] = Math.round(oa * 255);
  }
  return { ...A, rgba: out };
}

/** A sprite's colour with its own ground shadow under it (portrait base layer). */
export function withGround(S, k) {
  const N = S.W * S.H, out = new Uint8ClampedArray(N * 4);
  for (let p = 0; p < N; p++) {
    const i = p * 4, ma = S.rgba[i + 3] / 255, sh = k * S.shadow[p] / 255;
    const oa = ma + sh * (1 - ma);
    if (oa <= 0.004) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round((S.rgba[i + c] * ma + SH_RGB[c] * sh * (1 - ma)) / oa);
    out[i + 3] = Math.round(oa * 255);
  }
  return { ...S, rgba: out };
}

/** Sprite -> canvas of its full size. */
export function toCanvas(s) {
  const c = document.createElement('canvas'); c.width = s.W; c.height = s.H;
  c.getContext('2d').putImageData(new ImageData(s.rgba, s.W, s.H), 0, 0);
  return c;
}
export { trimColor };

/** Blur a sprite's ground-shadow mask in place (separable box blur, three passes ~ gaussian, sigma in px).
 *  Portraits have no ground to read a shadow against: a sharp shadow just outside a barrel's silhouette reads as
 *  part of the model (a dark fin under the muzzle), so portrait ground shadows are soft contact shading. */
export function blurShadow(s, sigma) {
  const W = s.W, H = s.H, a = new Float32Array(W * H), t = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) a[i] = s.shadow[i];
  const r = Math.max(1, Math.round(sigma * 1.0));
  const pass = (src, dst, horiz) => {
    const n = horiz ? W : H, m = horiz ? H : W;
    for (let j = 0; j < m; j++) {
      let acc = 0;
      const at = (i) => src[horiz ? j * W + Math.min(n - 1, Math.max(0, i)) : Math.min(n - 1, Math.max(0, i)) * W + j];
      for (let i = -r; i <= r; i++) acc += at(i);
      for (let i = 0; i < n; i++) { dst[horiz ? j * W + i : i * W + j] = acc / (2 * r + 1); acc += at(i + r + 1) - at(i - r); }
    }
  };
  for (let k = 0; k < 3; k++) { pass(a, t, true); pass(t, a, false); }
  const out = new Uint8ClampedArray(W * H);
  for (let i = 0; i < W * H; i++) out[i] = Math.round(a[i]);
  return { ...s, shadow: out };
}

/** Bounding box { x, y, w, h } of the pixels drawn with alpha above a threshold (null when empty). Pass the model
 *  render (before shadows are composited) to get the box of what is drawn, shadow excluded. */
export function alphaBox(s, thr = 24) {
  let x0 = s.W, y0 = s.H, x1 = -1, y1 = -1;
  for (let y = 0; y < s.H; y++) for (let x = 0; x < s.W; x++) if (s.rgba[(y * s.W + x) * 4 + 3] > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

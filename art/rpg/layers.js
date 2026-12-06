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

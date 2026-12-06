// Rendering helpers for the tower RPG art: the kit's renderSprite plus a glow (bloom) pass for the emissive
// strips, which the kit's renderer does not have. All functions run in the bake page.
import * as K from '../kit/index.js';
import { renderSprite } from '../kit/engine.js';

const isEmissive = (m) => m && m.emissive && m.emissiveIntensity > 0 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.01;

/**
 * Render with glow. Same arguments as renderSprite; opts.glow: { r (blur radius in tiles, 0.022), k (strength,
 * 0.9) } or false. The glow source is a second, cheap render of the emissive parts only (everything else is an
 * invisible holdout), blurred and added over the sprite; outside the silhouette it becomes a soft coloured halo.
 */
export function render(model, win, ppt, opts = {}) {
  const s = renderSprite(model, win, ppt, opts);
  if (opts.glow === false) return s;
  const meshes = [];
  model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  if (!meshes.some((m) => isEmissive(m.material) && !m.userData.occluder && m.visible !== false)) return s;
  const prev = meshes.map((m) => m.userData.occluder);
  for (const m of meshes) if (!isEmissive(m.material)) m.userData.occluder = true;
  const e = renderSprite(model, win, ppt, { quality: 0, ss: 1, ground: false, detail: 0, exposure: 0.62 });
  meshes.forEach((m, i) => { m.userData.occluder = prev[i]; });
  applyGlow(s, e, ppt, opts.glow || {});
  return s;
}

function blur(src, W, H, sigma) {
  const rad = Math.ceil(sigma * 2.6), ker = new Float32Array(rad * 2 + 1);
  let sum = 0; for (let i = -rad; i <= rad; i++) { ker[i + rad] = Math.exp(-(i * i) / (2 * sigma * sigma)); sum += ker[i + rad]; }
  for (let i = 0; i < ker.length; i++) ker[i] /= sum;
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0, b = 0, c = 0;
    for (let k = -rad; k <= rad; k++) { const xx = Math.min(W - 1, Math.max(0, x + k)), j = (y * W + xx) * 3, w = ker[k + rad]; a += src[j] * w; b += src[j + 1] * w; c += src[j + 2] * w; }
    const o = (y * W + x) * 3; tmp[o] = a; tmp[o + 1] = b; tmp[o + 2] = c;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let a = 0, b = 0, c = 0;
    for (let k = -rad; k <= rad; k++) { const yy = Math.min(H - 1, Math.max(0, y + k)), j = (yy * W + x) * 3, w = ker[k + rad]; a += tmp[j] * w; b += tmp[j + 1] * w; c += tmp[j + 2] * w; }
    const o = (y * W + x) * 3; out[o] = a; out[o + 1] = b; out[o + 2] = c;
  }
  return out;
}
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const srgb = (v) => { v = Math.max(0, Math.min(1, v)); return Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); };

/** Add a blurred glow from emissive render e onto sprite s (both straight-alpha RGBA of the same size). */
export function applyGlow(s, e, ppt, o = {}) {
  const W = s.W, H = s.H, N = W * H;
  const src = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    const a = e.rgba[k * 4 + 3] / 255; if (a <= 0) continue;
    // only bright pixels glow (lit housings of lamps are not sources)
    const r = lin(e.rgba[k * 4]), g = lin(e.rgba[k * 4 + 1]), b = lin(e.rgba[k * 4 + 2]);
    const m = Math.max(r, g, b), w = Math.max(0, Math.min(1, (m - 0.18) / 0.4)) * a;
    src[k * 3] = r * w; src[k * 3 + 1] = g * w; src[k * 3 + 2] = b * w;
  }
  const r1 = (o.r ?? 0.022) * ppt, k1 = o.k ?? 0.9;
  const wide = blur(src, W, H, r1), core = blur(src, W, H, Math.max(0.8, r1 * 0.35));
  const rgba = s.rgba;
  for (let k = 0; k < N; k++) {
    const i = k * 4;
    const gr = (wide[k * 3] * 1.0 + core[k * 3] * 0.6) * k1, gg = (wide[k * 3 + 1] + core[k * 3 + 1] * 0.6) * k1, gb = (wide[k * 3 + 2] + core[k * 3 + 2] * 0.6) * k1;
    const gm = Math.max(gr, gg, gb);
    if (gm < 0.004) continue;
    const sa = rgba[i + 3] / 255;
    // premultiplied: colour + glow; the glow's own coverage outside the silhouette is its brightness
    const ga = Math.min(1, gm * 1.6);
    const oa = sa + (1 - sa) * ga;
    if (oa <= 0) continue;
    const pr = lin(rgba[i]) * sa + gr, pg = lin(rgba[i + 1]) * sa + gg, pb = lin(rgba[i + 2]) * sa + gb;
    rgba[i] = srgb(pr / oa); rgba[i + 1] = srgb(pg / oa); rgba[i + 2] = srgb(pb / oa); rgba[i + 3] = Math.round(oa * 255);
  }
  return s;
}

/** Sprite on a background colour with its ground shadow (lab and review pictures). */
export function onGround(s, bg = '#3a4148', shadowAlpha = 0.7) {
  const c = document.createElement('canvas'); c.width = s.W; c.height = s.H;
  const x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, s.W, s.H); }
  x.drawImage(K.shadowCanvas(s, [10, 13, 18], shadowAlpha), 0, 0);
  x.drawImage(K.spriteCanvas(s), 0, 0);
  return c;
}
export { renderSprite };

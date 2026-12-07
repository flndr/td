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

// ---------------------------------------------------------------- the towers' look for the dark board (round 3)
//
// The towers were first lit for a bright garden board; on the dark industrial deck their dark steel rims and shadow
// sides merged into the ground. TOWER_LOOK lifts them without changing their character: a little more exposure,
// the orange and cyan strips a little hotter with a wider halo, and a thin cool rim light on the silhouette (2 px at
// 312 px/tile; strongest on the upper, far edges as from a light behind the tower, less on the sides, least on the
// lower edges, which still need some so dark skirts and barrels part from the deck), applied as a post-process.
// Chosen by looking at the towers over the dark board at 84, 117 and 312 px per tile (round 3 notes, README). Only renderTower() uses it (board.js and portrait.js colour layers): render() and its
// defaults are unchanged, so the world artist's units and boards (art/rpg/world, which call render()) are untouched.
// Changing a number here changes every tower image: bump BOARD_VERSION and PORTRAIT_VERSION.

export const TOWER_LOOK = {
  exposure: 0.65,
  /** emissive strength multipliers by light colour (kit.js LIGHT): orange 3.2 -> 3.8, cyan 3.0 -> 3.6; purple stays */
  lights: { orange: 3.8 / 3.2, cyan: 3.6 / 3.0 },
  /** glow halo: blur radius in tiles and strength (render() defaults: 0.022, 0.9) */
  glow: { r: 0.026, k: 1.1 },
  /** rim: width in tiles, strength, colour (sRGB), weight per direction of the empty neighbour (up = far side) */
  rim: { width: 0.007, k: 0.45, color: [170, 210, 230], up: 1, diagUp: 0.8, side: 0.7, diagDown: 0.45, down: 0.3 },
};

const sameHex = (a, b) => { const d = (s) => [(a >> s) & 255, (b >> s) & 255]; return [16, 8, 0].every((s) => { const [x, y] = d(s); return Math.abs(x - y) <= 6; }); };

/**
 * Tower colour layer: render() with TOWER_LOOK. under: a sprite of the same window holding what is drawn below this
 * layer (the base under a head, base and head under hardware): the rim only lights edges that are edges of the
 * whole tower's silhouette, not where the layer meets the parts below it. look: TOWER_LOOK (default) or false.
 */
export function renderTower(model, win, ppt, opts = {}, under = null, look = TOWER_LOOK) {
  if (!look) return render(model, win, ppt, opts);
  const L = { ...TOWER_LOOK, ...look, rim: look.rim === false ? false : { ...TOWER_LOOK.rim, ...(look.rim || {}) }, glow: { ...TOWER_LOOK.glow, ...(look.glow || {}) }, lights: { ...TOWER_LOOK.lights, ...(look.lights || {}) } };
  const scaled = new Map();
  model.traverse((o) => {
    if (!o.isMesh || !isEmissive(o.material) || scaled.has(o.material)) return;
    const hex = o.material.emissive.getHex();
    for (const [name, f] of Object.entries(L.lights)) if (LIGHT_HEX[name] !== undefined && sameHex(hex, LIGHT_HEX[name])) { scaled.set(o.material, o.material.emissiveIntensity); o.material.emissiveIntensity *= f; break; }
  });
  let s;
  try {
    s = render(model, win, ppt, { ...opts, exposure: opts.exposure ?? L.exposure, ...(L.env !== undefined && opts.env === undefined ? { env: L.env } : {}), glow: opts.glow === false ? false : { ...L.glow, ...(opts.glow || {}) } });
  } finally { for (const [m, v] of scaled) m.emissiveIntensity = v; }
  if (L.rim && opts.rim !== false) rimLight(s, ppt, L.rim, under);
  return s;
}
const LIGHT_HEX = { orange: 0xff8a1c, cyan: 0x2fe4ff, purple: 0xb45cff };

/**
 * Cool rim light on the silhouette (in place). A covered pixel is lit by how empty its neighbours within o.width are
 * (the union of this sprite and `under`), weighted by direction: up (the far side, toward the board's north),
 * diagonals, sides, down. Saturated light pixels (strips, lenses, glow) are left alone so orange and cyan stay pure.
 */
export function rimLight(s, ppt, o = TOWER_LOOK.rim, under = null) {
  const { W, H, rgba } = s, R = Math.max(1, Math.round(o.width * ppt));
  const ua = under ? under.rgba : null;
  const alpha = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) alpha[i] = Math.max(rgba[i * 4 + 3], ua ? ua[i * 4 + 3] : 0) / 255;
  const emp = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 1 : 1 - alpha[y * W + x];
  const dirs = [[0, -1, o.up], [-1, -1, o.diagUp], [1, -1, o.diagUp], [-1, 0, o.side], [1, 0, o.side], [-1, 1, o.diagDown], [1, 1, o.diagDown], [0, 1, o.down]].filter((d) => d[2] > 0);
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (rgba[i * 4 + 3] < 8) continue;
    let e = 0;
    for (let k = 1; k <= R; k++) {
      const w = 1 - (k - 1) / R;
      for (const [dx, dy, dw] of dirs) { const v = emp(x + dx * k, y + dy * k) * w * dw; if (v > e) e = v; }
    }
    out[i] = e;
  }
  for (let i = 0; i < W * H; i++) {
    let e = out[i] * o.k; if (e <= 0) continue;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    e *= Math.max(0, Math.min(1, 1 - (chroma - 0.25) / 0.3));
    if (e <= 0) continue;
    // blended in sRGB like the units' rim (art/rpg/world/bakeunits.js), so the numbers mean the same
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(rgba[i * 4 + c] + (o.color[c] - rgba[i * 4 + c]) * e);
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

// Trimming, half-size shadows and deterministic shelf packing into one atlas image.

/** Trim a sprite's colour to its alpha bounds. Returns {w, h, data (RGBA), ax, ay} or an empty 1x1. */
export function trimColor(s, pad = 1) {
  const { W, H, rgba } = s;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (rgba[(y * W + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { w: 1, h: 1, data: new Uint8ClampedArray(4), ax: 0, ay: 0, empty: true };
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) data.set(rgba.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x0 + w) * 4), y * w * 4);
  return { w, h, data, ax: Math.round((s.ax - x0) * 100) / 100, ay: Math.round((s.ay - y0) * 100) / 100 };
}
/** Half-size, trimmed ground shadow (black, alpha = shade * strength). */
export function trimShadow(s, strength = 0.8) {
  const W2 = Math.ceil(s.W / 2), H2 = Math.ceil(s.H / 2);
  const a = new Float32Array(W2 * H2);
  for (let y = 0; y < s.H; y++) for (let x = 0; x < s.W; x++) a[(y >> 1) * W2 + (x >> 1)] += s.shadow[y * s.W + x] / 4;
  let x0 = W2, y0 = H2, x1 = -1, y1 = -1;
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) if (a[y * W2 + x] * strength > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { w: 1, h: 1, data: new Uint8ClampedArray(4), ax: 0, ay: 0, empty: true };
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W2 - 1, x1 + 1); y1 = Math.min(H2 - 1, y1 + 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4; data[o] = 12; data[o + 1] = 16; data[o + 2] = 22;
    data[o + 3] = Math.min(255, Math.round(a[(y + y0) * W2 + x + x0] * strength));
  }
  return { w, h, data, ax: Math.round((s.ax / 2 - x0) * 100) / 100, ay: Math.round((s.ay / 2 - y0) * 100) / 100 };
}

/**
 * Pack pieces [{w, h, data, ax, ay}] into one image. Deterministic: sorted by height, then by input
 * order; shelves of a fixed width. Returns {canvas, frames: [[x, y, w, h, ax, ay] per input piece]}.
 * Identical pieces (same pixels) share one rectangle.
 */
export function pack(pieces, maxW = 1024, gap = 1) {
  const keyOf = (p) => { let h = 2166136261; for (let i = 0; i < p.data.length; i += 3) h = Math.imul(h ^ p.data[i], 16777619); return p.w + 'x' + p.h + ':' + (h >>> 0); };
  const uniq = new Map(), refs = [];
  pieces.forEach((p, i) => { const k = keyOf(p); if (!uniq.has(k)) uniq.set(k, { p, i, k }); refs.push(k); });
  const list = [...uniq.values()].sort((a, b) => (b.p.h - a.p.h) || (a.i - b.i));
  let W = Math.min(maxW, Math.max(...list.map((e) => e.p.w)) + gap * 2);
  // choose a width that keeps the atlas roughly square
  const area = list.reduce((s, e) => s + (e.p.w + gap) * (e.p.h + gap), 0);
  W = Math.min(maxW, Math.max(W, Math.ceil(Math.sqrt(area * 1.15) / 4) * 4));
  let x = gap, y = gap, rowH = 0;
  const pos = new Map();
  for (const e of list) {
    if (x + e.p.w + gap > W) { x = gap; y += rowH + gap; rowH = 0; }
    pos.set(e.k, [x, y]);
    x += e.p.w + gap; rowH = Math.max(rowH, e.p.h);
  }
  const H = y + rowH + gap;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  for (const e of list) { const [px, py] = pos.get(e.k); ctx.putImageData(new ImageData(e.p.data, e.p.w, e.p.h), px, py); }
  const frames = pieces.map((p, i) => { const [px, py] = pos.get(refs[i]); return [px, py, p.w, p.h, p.ax, p.ay]; });
  return { canvas: c, frames };
}

/** Encode a canvas. Returns {url (data URL), ext, bytes}. */
export function encode(canvas, opts = {}) {
  const fmt = opts.format ?? 'webp';
  const url = fmt === 'png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/webp', opts.quality ?? 0.9);
  const ok = fmt === 'png' || url.startsWith('data:image/webp');
  const b64 = url.slice(url.indexOf(',') + 1);
  const bytes = Math.floor(b64.length * 3 / 4) - (b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0);
  return { url, ext: ok ? fmt : 'png', bytes };
}

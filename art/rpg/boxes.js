// Fill the portrait boxes of layers baked before boxes existed, from the baked images (no re-render, no WebGL,
// no bake lock):  bun art/rpg/bake.ts run /art/rpg/boxes.js measure '{"files":["portrait-base.json", ...]}' --out .
// then bun art/rpg/bake.ts manifest.
// A pixel counts as drawn when its alpha is above 24 and it is not shadow: the portrait layers composite their
// shadows in one flat colour (layers.SH_RGB), so pixels of that colour are shadow. New bakes measure the model's
// own alpha before the shadows are composited (portrait.js); this gives the same box within a pixel or two.
import { SH_RGB } from './layers.js';

async function boxOf(url) {
  const im = new Image(); im.src = url + '?v=' + Date.now(); await im.decode();
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const rows = new Uint32Array(c.height), cols = new Uint32Array(c.width);
  for (let y = 0; y < c.height; y++) for (let X = 0; X < c.width; X++) {
    const i = (y * c.width + X) * 4;
    if (d[i + 3] <= 24) continue;
    // a canvas keeps premultiplied colour: at low alpha the read-back colour is rounded far off, so the tolerance grows
    // and lossy encoding can turn the shadow tone into black: any very dark, partly transparent pixel is shadow
    const tol = 6 + 600 / d[i + 3];
    const shadow = d[i + 3] < 235 && Math.max(d[i] - SH_RGB[0], d[i + 1] - SH_RGB[1], d[i + 2] - SH_RGB[2]) <= tol;
    if (shadow) continue;
    rows[y]++; cols[X]++;
  }
  // robust edges: a row or column counts when it has at least 3 drawn pixels (lone encoder-noise pixels at low
  // alpha do not move the box)
  const first = (a) => a.findIndex((n) => n >= 3), last = (a) => a.length - 1 - [...a].reverse().findIndex((n) => n >= 3);
  const x0 = first(cols), y0 = first(rows);
  if (x0 < 0 || y0 < 0) return null;
  const x1 = last(cols), y1 = last(rows);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
const b64 = (s) => 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(s)));
const isBox = (b) => b && typeof b === 'object' && !Array.isArray(b) && 'w' in b;

/** files: cache file names (art/rpg/.cache/portrait-*.json). Entries that already have a box { x, y, w, h } keep it
 *  unless force is true. */
export async function measure({ files = [], force = false } = {}) {
  const out = {}, report = [];
  for (const f of files) {
    const r = await fetch(`/art/rpg/.cache/${f}?${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) continue;
    const d = await r.json();
    const entries = Array.isArray(d) ? d : [d];
    let changed = false;
    for (const e of entries) {
      if (isBox(e.box) && !force) continue;
      e.box = await boxOf('/public/' + e.image);
      report.push(`${e.key}: ${JSON.stringify(e.box)}`); changed = true;
    }
    if (changed) out[`art/rpg/.cache/${f}`] = b64(JSON.stringify(d));
  }
  out.result = report.join('\n') || 'nothing to measure';
  return out;
}

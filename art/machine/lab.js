// Machine lab: renders the chassis and modules of a frame as layered transparent images.
//   bun art/bake.ts run /art/machine/lab.js layers '{"frame":"industrial"}' --out public/art/machine
//   bun art/bake.ts run /art/machine/lab.js sheet '{"frame":"industrial"}' --out <scratch>/machine-art
import * as K from '../kit/index.js';
import { renderSprite } from '../kit/engine.js';
import { chassis } from './chassis.js';
import { MASTERIES } from './lib.js';

export const SIZE = 640;
export const WIN = { x0: -0.9, z0: -1.3, w: 1.8, h: 1.8 };

async function modules() { return (await import('./modules.js?' + Date.now())); }

export async function quick({ frame = 'industrial', size = 320, with: mods = [], win = WIN, name = 'quick' } = {}) {
  const M = mods.length ? await modules() : null;
  const g = K.group(chassis(frame));
  for (const m of mods) g.add(M.moduleParts(frame, m, { portrait: true }).root);
  const t0 = performance.now();
  const s = renderSprite(g, win, size / win.w, { quality: 1, ss: 2 });
  const c = document.createElement('canvas'); c.width = s.W; c.height = s.H;
  const x = c.getContext('2d'); x.fillStyle = '#4a5a44'; x.fillRect(0, 0, s.W, s.H);
  x.drawImage(K.shadowCanvas(s, [12, 16, 22], 0.6), 0, 0); x.drawImage(K.spriteCanvas(s), 0, 0);
  return { [`${name}-${frame}.png`]: c.toDataURL('image/png'), ms: String(Math.round(performance.now() - t0)) };
}

const SHADOW_K = 0.55, SH_RGB = [14, 18, 24];
function canvasOf(W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
const lum = (d, i) => 0.3 * d[i] + 0.55 * d[i + 1] + 0.15 * d[i + 2];

/** Render the chassis and the modules of a frame as layers (same canvas, camera and anchor). */
export async function layers({ frame = 'industrial', only, size = SIZE, ss = 2, quality = 0.82, q = 1 } = {}) {
  const M = await modules();
  const ppt = size / WIN.w, opt = { quality: q, ss };
  const out = {};
  const t0 = performance.now();
  const s0 = renderSprite(K.group(chassis(frame)), WIN, ppt, opt);
  const W = s0.W, H = s0.H, N = W * H;
  // chassis layer: its soft ground shadow under it
  const c0 = canvasOf(W, H), x0 = c0.getContext('2d');
  x0.drawImage(K.shadowCanvas(s0, SH_RGB, SHADOW_K), 0, 0); x0.drawImage(K.spriteCanvas(s0), 0, 0);
  if (!only || only.includes('chassis')) out[`${frame}/chassis.webp`] = c0.toDataURL('image/webp', quality);
  const a0 = s0.rgba;
  for (const m of (only ? only.filter((x) => x !== 'chassis') : (await import('./lib.js')).MASTERIES)) {
    // A: the module with the chassis as an invisible holdout (hides what it should, casts its shadows)
    const A = renderSprite(K.group(K.markOccluders(chassis(frame)), M.moduleParts(frame, m, { portrait: true }).root), WIN, ppt, opt);
    // B: the chassis with the module as an invisible caster: how much the module darkens the chassis
    const B = renderSprite(K.group(chassis(frame), K.markOccluders(M.moduleParts(frame, m, { portrait: true }).root)), WIN, ppt, opt);
    const im = new ImageData(W, H), d = im.data;
    for (let k = 0; k < N; k++) {
      const i = k * 4, ca = a0[i + 3] / 255;
      let under = 0;
      // ground: extra shadow of the module where no chassis is
      const g0 = SHADOW_K * s0.shadow[k] / 255, g1 = SHADOW_K * A.shadow[k] / 255;
      if (g1 > g0) under = (g1 - g0) / (1 - g0) * (1 - ca);
      // chassis: the module's shadow and contact darkening on it
      if (ca > 0.02 && B.rgba[i + 3] >= a0[i + 3] - 8) {
        const l0 = lum(a0, i), l1 = lum(B.rgba, i);
        if (l0 > 1 && l1 < l0) under = Math.max(under, Math.min(0.85, 1 - l1 / l0) * ca);
      }
      // the module over that
      const ma = A.rgba[i + 3] / 255;
      const oa = ma + under * (1 - ma);
      if (oa <= 0.002) continue;
      for (let c = 0; c < 3; c++) d[i + c] = Math.round((A.rgba[i + c] * ma + SH_RGB[c] * under * (1 - ma)) / oa);
      d[i + 3] = Math.round(oa * 255);
    }
    const c = canvasOf(W, H); c.getContext('2d').putImageData(im, 0, 0);
    out[`${frame}/${m}.webp`] = c.toDataURL('image/webp', quality);
  }
  out.ms = String(Math.round(performance.now() - t0));
  return out;
}

/** Review sheet for a frame, drawn only from the shipped layers. */
export async function sheet({ frame = 'industrial', base = '/public/art/machine' } = {}) {
  const { MASTERIES } = await import('./lib.js');
  const load = async (n) => { const im = new Image(); im.src = `${base}/${frame}/${n}.webp?${Date.now()}`; try { await im.decode(); return im; } catch { return null; } };
  const ch = await load('chassis'); const mods = {};
  for (const m of MASTERIES) mods[m] = await load(m);
  const order = (await import('/src/mastery/art.ts')).MACHINE_ART.order;
  const S = ch.width, half = S / 2;
  const Wd = 2 * S, Hd = S + 2 * (half + 24) + 220;
  const c = canvasOf(Wd, Hd), x = c.getContext('2d');
  x.fillStyle = '#4b5646'; x.fillRect(0, 0, Wd, Hd);
  x.imageSmoothingQuality = 'high';
  const lab = (t, X, Y) => { x.font = '600 15px sans-serif'; x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,0,0,.8)'; x.lineWidth = 3; x.strokeText(t, X, Y); x.fillText(t, X, Y); };
  const compose = (X, Y, s, list) => { x.drawImage(ch, X, Y, s, s); for (const m of order) if (list.includes(m) && mods[m]) x.drawImage(mods[m], X, Y, s, s); };
  compose(0, 0, S, MASTERIES); lab(`${frame}: all eight`, 10, 22);
  x.drawImage(ch, S, 0, S, S); lab('chassis alone', S + 10, 22);
  MASTERIES.forEach((m, i) => { const X = (i % 4) * half, Y = S + Math.floor(i / 4) * (half + 24); compose(X, Y, half, [m]); lab(m, X + 8, Y + 18); });
  // board size: on the age's board, pad about 60 px wide
  const yb = S + 2 * (half + 24);
  const board = new Image(); board.src = `/public/art/${frame}/board.webp`; try { await board.decode(); x.drawImage(board, 0, 300, 780 * 0.5, 220 * 0.5 / 0.5, 0, yb, Wd, 220); } catch {}
  const k = 60 / (0.84 * S / WIN.w);
  const sets = [[], ['shooter'], ['shooter', 'treasury'], ['marksman', 'storm', 'snare'], ['bombard', 'rally', 'plague'], MASTERIES];
  sets.forEach((l, i) => compose(30 + i * 200, yb + 40, S * k, l));
  lab('board size (pad about 60 px)', 10, yb + 20);
  return { [`sheet-${frame}.png`]: c.toDataURL('image/png') };
}

/** Contact sheet of all 28 pairs from the shipped portrait layers (no lock needed). */
export async function pairs({ frame = 'industrial', base = '/public/art/machine', cell = 200 } = {}) {
  const { MASTERIES } = await import('./lib.js');
  const order = (await import('/src/mastery/art.ts')).MACHINE_ART.order;
  const load = async (n) => { const im = new Image(); im.src = `${base}/${frame}/${n}.webp?${Date.now()}`; await im.decode(); return im; };
  const ch = await load('chassis'), L = {};
  for (const m of MASTERIES) L[m] = await load(m);
  const P = []; for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) P.push([MASTERIES[i], MASTERIES[j]]);
  const cols = 7, c = canvasOf(cols * cell, Math.ceil(P.length / cols) * (cell + 18)), x = c.getContext('2d');
  x.fillStyle = '#4b5646'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
  P.forEach((p, i) => {
    const X = (i % cols) * cell, Y = Math.floor(i / cols) * (cell + 18);
    x.drawImage(ch, X, Y + 18, cell, cell);
    for (const m of order) if (p.includes(m)) x.drawImage(L[m], X, Y + 18, cell, cell);
    x.font = '600 13px sans-serif'; x.fillStyle = '#fff'; x.fillText(p.join(' + '), X + 6, Y + 14);
  });
  return { [`pairs-${frame}.png`]: c.toDataURL('image/png') };
}

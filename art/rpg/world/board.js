// The tower RPG world board at high resolution (runs in the bake page; driven by art/rpg/world/bake.ts).
//
// A copy of the composition of art/kit/board.js (makeBoard, compose, frontPieces, check) with the pixels per
// tile as a PARAMETER instead of the kit's constant PPT = 78. Everything else is the kit's: the renderer
// (renderSprite takes ppt as an argument), the projection, the scenery models of the Future age. The ground
// painter is a copy (./ground.js) whose grain keeps its size in tiles at any resolution; the board function
// is a copy (./greenwood.js) with its one hard-coded 78 replaced. The old game's files are only read.
//
// Board image space as in the old game: x 0..10 tiles, y -0.5..14.5; board pixel = (x * ppt, (y + 0.5) * ppt).
import { THREE, COLS, ROWS, MARGIN, rng, SCENERY_PLOTS, PLOT_TILES, isPlotTile } from '../../kit/core.js';
import { renderSprite, project, boardToWorld, atBoard, yawFor } from '../../kit/engine.js';
import { autoWin, SHOWCASE_TILES } from '../../kit/board.js';
import { pack } from '../../kit/pack.js';
import { createGround } from './ground.js';
import greenwood from './greenwood.js';
import foundry from './foundry.js';
import { buildPath } from '/src/path.ts';

export function makeBoard(ppt, log = () => {}, warn = () => {}) {
  const W = COLS * ppt, H = (ROWS + 2 * MARGIN) * ppt;
  const path = buildPath();
  const lane = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < COLS * ROWS; i++) lane[i] = path.blocked[i];
  const isLane = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && lane[r * COLS + c] === 1;
  const isBuildable = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && lane[r * COLS + c] === 0 && !isPlotTile(c, r);
  const ground = createGround({ W, H, ppt, ox: 0, oy: -0.5 });
  const items = [], overlays = [], afters = [];
  const B = {
    PPT: ppt, W, H, COLS, ROWS, path, ground, isLane, isBuildable, isPlotTile, SCENERY_PLOTS, PLOT_TILES, SHOWCASE_TILES,
    px: (x, y) => [x * ppt, (y + 0.5) * ppt],
    boardToWorld, atBoard,
    entry: () => { const p = { x: 0, y: 0, hx: 0, hy: 0 }; let d = 0; while (d < path.len) { path.at(d, 0, p); if (p.y >= -0.5) break; d += 0.02; } return { ...p }; },
    exit: () => { const p = { x: 0, y: 0, hx: 0, hy: 0 }; let d = path.len; while (d > 0) { path.at(d, 0, p); if (p.y <= 14.5) break; d -= 0.02; } return { ...p }; },
    place(model, x, y, opts = {}) {
      const root = new THREE.Group(); root.add(model);
      if (opts.facing) model.rotation.y = yawFor(opts.facing[0], opts.facing[1]);
      if (opts.yaw !== undefined) model.rotation.y = opts.yaw;
      root.updateMatrixWorld(true);
      const win = opts.win ?? autoWin(root);
      const onPlot = check(root, x, y, opts, warn);
      // shadow maps scale with the resolution so shadow edges stay as sharp as on the old board
      const s = renderSprite(root, win, ppt, { quality: opts.quality ?? 1, ss: opts.ss ?? 2, shadowSize: Math.min(4096, Math.round((opts.shadowSize ?? 2048) * ppt / 78)), fade: opts.fade, exposure: opts.exposure });
      const front = opts.front ?? (onPlot && !opts.flat);
      items.push({ s, x, y, sort: opts.sort ?? y, shadow: opts.shadow ?? 0.8, front, frontY: opts.frontY ?? y, name: opts.name });
      log(`  placed ${opts.name ?? 'scenery'} ${s.W} x ${s.H}`);
      return s;
    },
    overlay(fn) { overlays.push(fn); },
    after(fn) { afters.push(fn); },
    rng,
    log,
  };
  B.compose = () => {
    const canvas = ground.canvas();
    const ctx = canvas.getContext('2d');
    for (const f of overlays) { ctx.save(); f(ctx, B); ctx.restore(); }
    const sl = document.createElement('canvas'); sl.width = W; sl.height = H;
    const sx = sl.getContext('2d');
    sx.fillStyle = '#000'; sx.fillRect(0, 0, W, H);
    sx.globalCompositeOperation = 'lighten';
    for (const it of items) {
      const c = document.createElement('canvas'); c.width = it.s.W; c.height = it.s.H;
      const im = new ImageData(it.s.W, it.s.H);
      for (let i = 0; i < it.s.W * it.s.H; i++) { const v = it.s.shadow[i] * it.shadow; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
      c.getContext('2d').putImageData(im, 0, 0);
      sx.drawImage(c, Math.round(it.x * ppt - it.s.ax), Math.round((it.y + 0.5) * ppt - it.s.ay));
    }
    const sd = sx.getImageData(0, 0, W, H);
    for (let i = 0; i < sd.data.length; i += 4) { const a = sd.data[i]; sd.data[i] = 14; sd.data[i + 1] = 20; sd.data[i + 2] = 28; sd.data[i + 3] = a; }
    sx.globalCompositeOperation = 'source-over'; sx.putImageData(sd, 0, 0);
    ctx.drawImage(sl, 0, 0);
    items.sort((a, b) => a.sort - b.sort);
    for (const it of items) {
      const c = document.createElement('canvas'); c.width = it.s.W; c.height = it.s.H;
      c.getContext('2d').putImageData(new ImageData(it.s.rgba, it.s.W, it.s.H), 0, 0);
      ctx.drawImage(c, Math.round(it.x * ppt - it.s.ax), Math.round((it.y + 0.5) * ppt - it.s.ay));
    }
    for (const f of afters) { ctx.save(); f(ctx, B); ctx.restore(); }
    canvas.front = frontPieces(items, ppt);
    return canvas;
  };
  return B;
}

// as art/kit/board.js frontPieces, with ppt as a parameter
function frontPieces(items, ppt) {
  const out = [];
  const toCanvas = (it) => { const c = document.createElement('canvas'); c.width = it.s.W; c.height = it.s.H; c.getContext('2d').putImageData(new ImageData(it.s.rgba, it.s.W, it.s.H), 0, 0); return c; };
  const left = (it) => [Math.round(it.x * ppt - it.s.ax), Math.round((it.y + 0.5) * ppt - it.s.ay)];
  items.forEach((it, i) => {
    if (!it.front) return;
    const [lx, ly] = left(it);
    const c = toCanvas(it), ctx = c.getContext('2d');
    ctx.globalCompositeOperation = 'source-atop';
    for (let j = i + 1; j < items.length; j++) {
      const o = items[j], [ox, oy] = left(o);
      if (ox >= lx + it.s.W || oy >= ly + it.s.H || ox + o.s.W <= lx || oy + o.s.H <= ly) continue;
      ctx.drawImage(toCanvas(o), ox - lx, oy - ly);
    }
    const W = c.width, H = c.height, d = ctx.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 2) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) data.set(d.subarray(((y + y0) * W + x0) * 4, ((y + y0) * W + x0 + w) * 4), y * w * 4);
    const ax = Math.round(it.s.ax) - x0, ay = Math.round(it.s.ay) - y0;
    out.push({ w, h, data, ax, ay, at: [lx + x0 + ax, ly + y0 + ay], y: Math.round(it.frontY * 100) / 100, name: it.name });
  });
  return out;
}

// as art/kit/board.js check (resolution independent)
let laneCache = null;
function check(root, bx, by, opts, warn) {
  const box = new THREE.Box3().setFromObject(root);
  if (opts.flat) { if (box.max.y > 0.06) warn(`${opts.name ?? 'scenery'} at (${bx}, ${by}) is marked flat but is ${box.max.y.toFixed(2)} tile tall`); return false; }
  const bad = new Set();
  let onPlot = false;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, idx = o.geometry.index;
    const list = idx ? [...new Set(idx.array)] : null, n = list ? list.length : p.count, step = Math.max(1, Math.floor(n / 3000));
    for (let j = 0; j < n; j += step) {
      const i = list ? list[j] : j;
      v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(o.matrixWorld);
      if (v.y > 0.08 || v.y < -0.05) continue;
      const s = project(v.x, 0, v.z);
      const x = bx + s.x, y = by + s.y;
      const c = Math.floor(x), r = Math.floor(y);
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
      if (isPlotTile(c, r)) onPlot = true;
      const fx = x - c, fy = y - r;
      if (fx < 0.05 || fx > 0.95 || fy < 0.05 || fy > 0.95) continue;
      const path = laneCache || (laneCache = buildPath());
      if (!path.blocked[r * COLS + c] && !isPlotTile(c, r)) bad.add(c + ',' + r);
    }
  });
  if (bad.size) warn(`${opts.name ?? 'scenery'} at (${bx}, ${by}) stands on buildable tile(s) ${[...bad].join(' ')}`);
  return onPlot;
}

/** Bake the board: returns PNG data URLs (the bake CLI encodes WebP) and the data for src/rpg/art/world.ts. */
export async function bakeBoard({ ppt = 156, style = 'garden', groundOnly = false } = {}) {
  const t0 = performance.now();
  const logs = [], warns = [];
  const log = (s) => { logs.push(s); console.log(s); };
  const B = makeBoard(ppt, log, (w) => { warns.push(w); console.log('WARNING ' + w); });
  if (groundOnly) B.place = () => null; // ground preview without any model rendered (no WebGL: no lock needed)
  await (style === 'dark' ? foundry : greenwood)(B);
  log(`board painted and scenery rendered: ${Math.round(performance.now() - t0)} ms`);
  const canvas = B.compose();
  const nm = style === 'dark' ? 'board-dark' : 'board';
  const out = { [`public/art/rpg/world/${nm}.webp`]: canvas.toDataURL('image/png') };
  const data = { image: `art/rpg/world/${nm}.webp`, w: canvas.width, h: canvas.height, ppt, origin: [0, ppt / 2] };
  if (canvas.front.length) {
    const pk = pack(canvas.front, 4096);
    out[`public/art/rpg/world/${nm}-front.webp`] = pk.canvas.toDataURL('image/png');
    data.front = { image: `art/rpg/world/${nm}-front.webp`, sprites: canvas.front.map((p, i) => ({ frame: pk.frames[i], at: p.at, y: p.y })) };
  }
  if (groundOnly) return { [`ground-${style}.png`]: canvas.toDataURL('image/png') };
  out.data = JSON.stringify(data);
  out.warnings = JSON.stringify(warns);
  out.errors = canvas.width === COLS * ppt && canvas.height === (ROWS + 1) * ppt ? [] : ['board size ' + canvas.width + ' x ' + canvas.height];
  log(`board ${canvas.width} x ${canvas.height}, ${canvas.front.length} front sprites, ${Math.round(performance.now() - t0)} ms`);
  return out;
}

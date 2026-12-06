// Board builder: an age's board module receives the API object B and paints the ground, places 3D
// scenery, and draws 2D extras. buildBoard composes everything into the 780 x 1170 board image:
//   ground -> overlays -> all scenery shadows (merged, never doubled) -> scenery sorted north to south.
// It also returns (as canvas.front) the front-scenery overlay: every standing model on a scenery plot
// tile again as its own sprite, which the renderer sorts with towers and units (see frontPieces).
//
// Board image space: x 0..10 tiles, y -0.5..14.5 tiles; board pixel = (x * 78, (y + 0.5) * 78).
// Tile (c, r) covers x c..c+1, y r..r+1. The lane is fixed (src/path.ts, src/config.ts).
//
// RULE (ruling 13): nothing that stands may touch a buildable tile. B.place() checks every model's
// ground contact against the tile grid and reports violations as warnings in the bake log. Allowed:
// the margins (y < 0 or y > 14), lane tiles (as long as the road stays visible), and `flat: true`
// pieces (no taller than 0.05 tile) anywhere, and the three SCENERY_PLOTS (core.js), which are
// never buildable and must be filled with standing scenery in every age.
import { THREE, PPT, COLS, ROWS, BOARD_W, BOARD_H, rng, SCENERY_PLOTS, PLOT_TILES, isPlotTile } from './core.js';
import { renderSprite, project, boardToWorld, atBoard, yawFor } from './engine.js';
import { createGround } from './terrain.js';
import { buildPath } from '/src/path.ts';

/** Standard tower tiles used in every age's showcase board render (column, row). */
export const SHOWCASE_TILES = [['shooter', 2, 3], ['shooter', 6, 7], ['bombard', 4, 3], ['bombard', 3, 9], ['snare', 6, 3], ['snare', 5, 10], ['treasury', 9, 7], ['marksman', 3, 6], ['rally', 5, 6], ['plague', 6, 9], ['storm', 2, 10]];

export function makeBoard(log = () => {}, warn = () => {}) {
  const path = buildPath();
  const lane = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < COLS * ROWS; i++) lane[i] = path.blocked[i];
  const isLane = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && lane[r * COLS + c] === 1;
  const isBuildable = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && lane[r * COLS + c] === 0 && !isPlotTile(c, r);
  const ground = createGround({ W: BOARD_W, H: BOARD_H, ppt: PPT, ox: 0, oy: -0.5 });
  const items = [], overlays = [], afters = [];
  const B = {
    PPT, W: BOARD_W, H: BOARD_H, COLS, ROWS, path, ground, isLane, isBuildable, isPlotTile, SCENERY_PLOTS, PLOT_TILES, SHOWCASE_TILES,
    /** Board point (tiles) -> board image pixel. */
    px: (x, y) => [x * PPT, (y + 0.5) * PPT],
    /** World ground point for a board offset (for building multi-part scenery in board coordinates). */
    boardToWorld, atBoard,
    /** Entry and exit points of the lane (tiles): where it crosses the top and bottom edges of the image. */
    entry: () => { const p = { x: 0, y: 0, hx: 0, hy: 0 }; let d = 0; while (d < path.len) { path.at(d, 0, p); if (p.y >= -0.5) break; d += 0.02; } return { ...p }; },
    exit: () => { const p = { x: 0, y: 0, hx: 0, hy: 0 }; let d = path.len; while (d > 0) { path.at(d, 0, p); if (p.y <= 14.5) break; d -= 0.02; } return { ...p }; },
    /**
     * Render a model and place its origin at board point (x, y) (tiles).
     * opts: { quality (0..2, default 1), ss (default 2), win {x0,z0,w,h} (auto from the bounding box),
     *         sort (y used for north-to-south order, default y), flat (bool: lies on the ground, may be on any tile),
     *         shadow (0..1 strength, default 0.8), fade (tiles: fade the lowest part into the ground),
     *         yaw (radians, turns the model), facing [hx, hy] (turns the model's +Z toward this board direction),
     *         name (for warnings) }
     */
    place(model, x, y, opts = {}) {
      const root = new THREE.Group(); root.add(model);
      if (opts.facing) model.rotation.y = yawFor(opts.facing[0], opts.facing[1]);
      if (opts.yaw !== undefined) model.rotation.y = opts.yaw;
      root.updateMatrixWorld(true);
      const win = opts.win ?? autoWin(root);
      const onPlot = check(root, x, y, opts, warn);
      const s = renderSprite(root, win, PPT, { quality: opts.quality ?? 1, ss: opts.ss ?? 2, shadowSize: opts.shadowSize ?? 2048, fade: opts.fade, exposure: opts.exposure });
      // front overlay: standing scenery on a scenery plot is also written as a sprite the renderer sorts
      // with towers and units (opts.front: false to leave it out, true to force it in; opts.frontY: sort y)
      const front = opts.front ?? (onPlot && !opts.flat);
      items.push({ s, x, y, sort: opts.sort ?? y, shadow: opts.shadow ?? 0.8, front, frontY: opts.frontY ?? y, name: opts.name });
      return s;
    },
    /** Draw 2D on the ground after painting, before shadows and scenery: fn(ctx, B). */
    overlay(fn) { overlays.push(fn); },
    /** Draw 2D over everything at the end: fn(ctx, B). Use sparingly (mist, light shafts). */
    after(fn) { afters.push(fn); },
    rng,
    log,
  };
  B.compose = () => {
    const canvas = ground.canvas();
    const ctx = canvas.getContext('2d');
    for (const f of overlays) { ctx.save(); f(ctx, B); ctx.restore(); }
    // shadows: union of all shadow masks (lighten), then one tinted layer
    const sl = document.createElement('canvas'); sl.width = BOARD_W; sl.height = BOARD_H;
    const sx = sl.getContext('2d');
    sx.fillStyle = '#000'; sx.fillRect(0, 0, BOARD_W, BOARD_H);
    sx.globalCompositeOperation = 'lighten';
    for (const it of items) {
      const c = document.createElement('canvas'); c.width = it.s.W; c.height = it.s.H;
      const im = new ImageData(it.s.W, it.s.H);
      for (let i = 0; i < it.s.W * it.s.H; i++) { const v = it.s.shadow[i] * it.shadow; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
      c.getContext('2d').putImageData(im, 0, 0);
      sx.drawImage(c, Math.round(it.x * PPT - it.s.ax), Math.round((it.y + 0.5) * PPT - it.s.ay));
    }
    const sd = sx.getImageData(0, 0, BOARD_W, BOARD_H);
    for (let i = 0; i < sd.data.length; i += 4) { const a = sd.data[i]; sd.data[i] = 14; sd.data[i + 1] = 20; sd.data[i + 2] = 28; sd.data[i + 3] = a; }
    sx.globalCompositeOperation = 'source-over'; sx.putImageData(sd, 0, 0);
    ctx.drawImage(sl, 0, 0);
    items.sort((a, b) => a.sort - b.sort);
    for (const it of items) {
      const c = document.createElement('canvas'); c.width = it.s.W; c.height = it.s.H;
      c.getContext('2d').putImageData(new ImageData(it.s.rgba, it.s.W, it.s.H), 0, 0);
      ctx.drawImage(c, Math.round(it.x * PPT - it.s.ax), Math.round((it.y + 0.5) * PPT - it.s.ay));
    }
    for (const f of afters) { ctx.save(); f(ctx, B); ctx.restore(); }
    canvas.front = frontPieces(items);
    return canvas;
  };
  return B;
}

/**
 * Front-scenery overlay pieces (read-only use of the composed items; the board image is unchanged).
 * For every item flagged `front`: its own sprite, with every item drawn after it in the board composite
 * painted over it inside its own alpha (source-atop), so the piece shows exactly what the board shows
 * there, minus ground and shadows. Anchors are whole pixels so the piece lands pixel-exact on the board.
 * Returns [{w, h, data, ax, ay, at: [gx, gy] board pixel of the anchor, y: ground y (tiles) for sorting, name}].
 */
function frontPieces(items) {
  const out = [];
  const toCanvas = (it) => { const c = document.createElement('canvas'); c.width = it.s.W; c.height = it.s.H; c.getContext('2d').putImageData(new ImageData(it.s.rgba, it.s.W, it.s.H), 0, 0); return c; };
  const left = (it) => [Math.round(it.x * PPT - it.s.ax), Math.round((it.y + 0.5) * PPT - it.s.ay)];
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

/** Window enclosing a model's projection, padded for its shadow (south-east). */
export function autoWin(root, pad = 0.08) {
  const box = new THREE.Box3().setFromObject(root);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const X of [box.min.x, box.max.x]) for (const Y of [box.min.y, box.max.y]) for (const Z of [box.min.z, box.max.z]) {
    const p = project(X, Y, Z); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  const h = Math.max(0.05, box.max.y);
  const sh = h * 0.9 + 0.1; // shadow length to the south-east
  return { x0: x0 - pad, z0: y0 - pad, w: x1 - x0 + pad * 2 + sh, h: y1 - y0 + pad * 2 + sh * 0.8 };
}

// Checks the ground contact against the grid (warns on buildable tiles); returns true if the model
// stands on a scenery plot tile (used for the front overlay).
function check(root, bx, by, opts, warn) {
  const box = new THREE.Box3().setFromObject(root);
  if (opts.flat) { if (box.max.y > 0.06) warn(`${opts.name ?? 'scenery'} at (${bx}, ${by}) is marked flat but is ${box.max.y.toFixed(2)} tile tall`); return false; }
  const bad = new Set();
  let onPlot = false;
  const v = new THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position, idx = o.geometry.index;
    // only vertices that belong to drawn triangles (heightfields keep unused grid vertices)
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
      if (fx < 0.05 || fx > 0.95 || fy < 0.05 || fy > 0.95) continue; // tolerance at tile borders
      const path = laneCache || (laneCache = buildPath());
      if (!path.blocked[r * COLS + c] && !isPlotTile(c, r)) bad.add(c + ',' + r);
    }
  });
  if (bad.size) warn(`${opts.name ?? 'scenery'} at (${bx}, ${by}) stands on buildable tile(s) ${[...bad].join(' ')}`);
  return onPlot;
}
let laneCache = null;

/** Build the board image from a board function (async (B) => void). */
export async function buildBoard(boardFn, { log = () => {}, warn = [] } = {}) {
  const B = makeBoard(log, (w) => { warn.push(w); log('WARNING ' + w); });
  await boardFn(B);
  return B.compose();
}

// The Machine on the game board: chassis and modules rendered with the tower camera and scale (78 px per
// tile, anchor = tile centre), packed into one atlas per frame, plus the typed data in src/art/machine.ts.
//   flock <lock> bun art/bake.ts run /art/machine/board.js bake '{"frame":"industrial"}' --out /home/user/td
//   bun art/bake.ts run /art/machine/board.js sheet '{"frame":"industrial"}' --out <scratch dir>
// Layers compose by plain drawing: chassis, then the modules in ORDER. Each module layer is cut where the
// chassis hides it and carries the module's shadow on the chassis; its ground shadow is a separate frame.
// Turning modules (TURNING) also get 16 facings of their aiming part, rendered with everything else of the
// machine as an invisible holdout; their `base` is then the static rest of the module.
import * as K from '../kit/index.js';
import { renderSprite, yawForFacing, project } from '../kit/engine.js';
import { trimColor, trimShadow, pack, encode } from '../kit/pack.js';
import { TOWER_WIN } from '../kit/bake.js';

const PPT = K.PPT;
const SCALE = 0.66;          // the whole machine on the board (keeps the head under the solid-body limit)
const FACINGS = 16;
const IDLE_FRAMES = 4;
const IDLE_FPS = { treasury: 6, rally: 4, snare: 4, plague: 4 };
export const ORDER = ['rally', 'bombard', 'storm', 'snare', 'plague', 'marksman', 'treasury', 'shooter'];
const FRAMES = ['industrial', 'modern', 'future'];
const r1 = (v) => Math.round(v * 10) / 10;

async function load() {
  const v = Date.now();
  return { C: await import('./chassis.js?' + v), M: await import('./modules.js?' + v) };
}
function scaled(...kids) { const g = K.group(...kids); g.scale.setScalar(SCALE); return K.group(g); }
function pointOf(o) { o.updateWorldMatrix(true, false); const v = new K.THREE.Vector3(); o.getWorldPosition(v); const p = project(v.x, v.y, v.z), q = project(v.x, 0, v.z); return [[r1(p.x * PPT), r1(p.y * PPT)], [r1(q.x * PPT), r1(q.y * PPT)]]; }
const lum = (d, i) => 0.3 * d[i] + 0.55 * d[i + 1] + 0.15 * d[i + 2];
const SH = 0.8; // shadow strength, as the tower baker

/** Module colour over its shadow on the chassis (straight alpha), from render A (module, chassis holdout) and B (chassis, module caster). */
function moduleLayer(s0, A, B) {
  const W = s0.W, N = W * s0.H, out = new Uint8ClampedArray(N * 4), a0 = s0.rgba;
  for (let k = 0; k < N; k++) {
    const i = k * 4, ca = a0[i + 3] / 255;
    let under = 0;
    if (B && ca > 0.02 && B.rgba[i + 3] >= a0[i + 3] - 8) {
      const l0 = lum(a0, i), l1 = lum(B.rgba, i);
      if (l0 > 1 && l1 < l0) under = Math.min(0.85, 1 - l1 / l0) * ca;
    }
    const ma = A.rgba[i + 3] / 255, oa = ma + under * (1 - ma);
    if (oa <= 0.004) continue;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round((A.rgba[i + c] * ma + 14 * under * (1 - ma)) / oa);
    out[i + 3] = Math.round(oa * 255);
  }
  return { ...s0, rgba: out };
}
/** Extra ground shadow of a module over the chassis' own (alpha such that drawing it over the chassis shadow gives the total). */
function shadowDelta(s0, A) {
  const N = s0.W * s0.H, sh = new Uint8ClampedArray(N);
  for (let k = 0; k < N; k++) {
    const g0 = SH * s0.shadow[k] / 255, g1 = SH * A.shadow[k] / 255;
    if (g1 > g0) sh[k] = Math.round(Math.min(1, (g1 - g0) / (1 - g0)) * 255);
  }
  return { ...s0, shadow: sh };
}

/** Bake one frame: chassis, eight paint bands, and every module at two sizes. turning: false skips the facings. */
export async function bake({ frame = 'industrial', turning = true, quality = 0.9 } = {}) {
  const { C, M } = await load();
  const t0 = performance.now();
  const opt = { quality: 1, ss: 3 };
  const pieces = [], warn = [];
  const add = (p) => { pieces.push(p); return pieces.length - 1; };
  const s0 = renderSprite(scaled(C.chassis(frame, { board: true })), TOWER_WIN, PPT, opt);
  const ch = trimColor(s0);
  const entry = { chassis: { base: add(ch), shadow: add(trimShadow(s0, SH)), top: Math.round(ch.ay), bands: {} }, large: {}, small: {} };
  let top = ch.ay;
  for (const m of ORDER) {
    const s = renderSprite(scaled(K.markOccluders(C.chassis(frame, { board: true })), C.band(frame, m)), TOWER_WIN, PPT, { ...opt, ground: false });
    entry.chassis.bands[m] = add(trimColor(s));
  }
  // module layer at idle time t (null: rest): colour cut by the chassis, plus the module's shadow on the chassis
  const layer = (m, size, t, hideTurn) => {
    const a = M.moduleParts(frame, m, { board: size, t });
    if (hideTurn) a.turn.visible = false;
    const A = renderSprite(scaled(K.markOccluders(C.chassis(frame, { board: true })), a.root), TOWER_WIN, PPT, opt);
    const b = M.moduleParts(frame, m, { board: size, t });
    const B = renderSprite(scaled(C.chassis(frame, { board: true }), K.markOccluders(b.root)), TOWER_WIN, PPT, opt);
    return trimColor(moduleLayer(s0, A, B));
  };
  for (const size of ['large', 'small']) for (const m of ORDER) {
    const turns = turning && M.TURNING.includes(m), anim = M.ANIMATED.includes(m);
    const col = layer(m, size, 0, turns);
    let mtop = col.empty ? 0 : col.ay;
    const full = M.moduleParts(frame, m, { board: size });
    const S = renderSprite(scaled(K.markOccluders(C.chassis(frame, { board: true })), K.markOccluders(full.root)), TOWER_WIN, PPT, { ...opt, ss: 2 });
    const sd = trimShadow(shadowDelta(s0, S), 1);
    const holder = scaled(full.root); holder.updateMatrixWorld(true);
    const [mz, gr] = pointOf(full.muzzle);
    const e = { base: add(col), shadow: sd.empty ? null : add(sd), muzzle: mz, ground: gr };
    if (turns) {
      const frames = [], muzzles = [], grounds = [];
      for (let i = 0; i < FACINGS; i++) {
        const p = M.moduleParts(frame, m, { board: size });
        // everything but the aiming part is a holdout: the chassis and the module's own static parts
        K.markOccluders(p.root, true); K.markOccluders(p.turn, false);
        p.turn.rotation.y = yawForFacing(i, FACINGS);
        const root = scaled(K.markOccluders(C.chassis(frame, { board: true })), p.root);
        const sp = renderSprite(root, TOWER_WIN, PPT, { ...opt, ground: false });
        const tr = trimColor(sp);
        frames.push(add(tr)); if (!tr.empty) mtop = Math.max(mtop, tr.ay);
        root.updateMatrixWorld(true);
        const [q, g] = pointOf(p.muzzle); muzzles.push(q); grounds.push(g);
      }
      e.turret = { frames, muzzles, grounds };
    }
    if (anim) {
      const frames = [e.base];
      for (let k = 1; k < IDLE_FRAMES; k++) { const f = layer(m, size, k / IDLE_FRAMES, false); frames.push(add(f)); if (!f.empty) mtop = Math.max(mtop, f.ay); }
      e.idle = { frames, fps: IDLE_FPS[m] };
    }
    e.top = Math.round(mtop);
    top = Math.max(top, mtop);
    entry[size][m] = e;
  }
  // width of the machine with every large module at rest (the tile is 78 px)
  { const g = scaled(C.chassis(frame, { board: true }), ...ORDER.map((m) => M.moduleParts(frame, m, { board: 'large' }).root)); g.updateMatrixWorld(true);
    let x0 = 1e9, x1 = -1e9; const v = new K.THREE.Vector3();
    g.traverse((o) => { if (o.isMesh) { const pos = o.geometry.attributes.position; for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); const px = project(v.x, v.y, v.z).x * PPT; x0 = Math.min(x0, px); x1 = Math.max(x1, px); } } });
    warn.push(`all eight large at rest span ${Math.round(x0)}..${Math.round(x1)} px around the anchor`); }
  const pk = pack(pieces, 1024);
  const F = pk.frames.map((f) => f.map((v) => Math.round(v * 100) / 100));
  const enc = encode(pk.canvas, { quality });
  const mapE = (e) => ({ base: F[e.base], shadow: e.shadow === null ? null : F[e.shadow], muzzle: e.muzzle, ground: e.ground, top: e.top,
    ...(e.turret ? { turret: { frames: e.turret.frames.map((i) => F[i]), muzzles: e.turret.muzzles, grounds: e.turret.grounds } } : {}),
    ...(e.idle ? { idle: { frames: e.idle.frames.map((i) => F[i]), fps: e.idle.fps } } : {}) });
  const data = {
    image: `art/machine/board/${frame}.webp`, bytes: enc.bytes, ppt: PPT, shadowScale: 2, order: ORDER,
    chassis: { base: F[entry.chassis.base], shadow: F[entry.chassis.shadow], top: entry.chassis.top, bands: Object.fromEntries(ORDER.map((m) => [m, F[entry.chassis.bands[m]]])) },
    modules: Object.fromEntries(ORDER.map((m) => [m, mapE(entry.large[m])])),
    small: Object.fromEntries(ORDER.map((m) => [m, mapE(entry.small[m])])),
    top: Math.round(top),
  };
  const all = {};
  for (const f of FRAMES) {
    if (f === frame) { all[f] = data; continue; }
    try { const r = await fetch(`/art/machine/.cache/board-${f}.json`, { cache: 'no-store' }); if (r.ok) all[f] = await r.json(); } catch {}
  }
  const json = JSON.stringify(data);
  const b64 = (s) => 'data:text/plain;base64,' + btoa(unescape(encodeURIComponent(s)));
  return {
    [`public/art/machine/board/${frame}.webp`]: enc.url,
    [`art/machine/.cache/board-${frame}.json`]: b64(json),
    'src/art/machine.ts': b64(tsFile(all)),
    result: `${frame}: ${pieces.length} pieces, atlas ${pk.canvas.width}x${pk.canvas.height}, ${(enc.bytes / 1024).toFixed(1)} KB, top ${Math.round(top)} px, ${Math.round(performance.now() - t0)} ms`,
    warnings: warn.join('\n'),
  };
}

function tsFile(all) {
  const body = Object.entries(all).map(([f, d]) => `  ${f}: ${JSON.stringify(d)},`).join('\n');
  return `// Generated by art/machine/board.js — do not edit by hand. The Machine on the game board.
// Owner: the machine art. Sources: art/machine/ (chassis.js, modules.js, board.js).
//
// Drawing a machine on tile (c, r): anchor = the tile centre, board pixel (gx, gy) = ((c + 0.5) * 78, (r + 1) * 78)
// at 78 px per tile (scale k = tile px / 78 for other sizes), with the Frame rule of src/art/manifest.ts:
//   ctx.drawImage(img, x, y, w, h, gx - ax * k * s, gy - ay * k * s, w * k * s, h * k * s)
// s = 1 for colour frames, s = shadowScale (2) for shadow frames (stored at half size).
// 1. Ground pass: chassis.shadow, then the shadow of every installed module (any order).
// 2. Standing pass (sorted by ground y with towers and units): chassis.base, then chassis.bands[main mastery]
//    (the paint band in its role colour), then for each installed mastery in \`order\` (back to front) its
//    module, taken from \`modules\` (large) for the machine's two strongest masteries and from \`small\` for the
//    rest: module.base, or idle.frames[floor(time * fps) % frames.length] instead of base when the module has
//    an idle loop; then, if it has a turret, turret.frames[facing] (16 facings, index 0 = east, clockwise on
//    screen; facingIndex() of the aim direction).
// Layers are cut where the chassis hides them, so plain drawing in this order is correct.
// Shots start at module.muzzle (or turret.muzzles[facing]), relative to the anchor in px at 78 px/tile and
// including height; module.ground (turret.grounds[facing]) is the ground point beneath it.
import type { Frame, Offset } from './manifest';
import type { MasteryId } from '../mastery/contract';

export type MachineFrameId = 'industrial' | 'modern' | 'future';

export interface MachineBoardModule {
  /** The module (or, when it has a turret, its static rest); anchor = tile centre. May be a 1x1 empty frame. */
  base: Frame;
  /** The module's extra ground shadow (half size), or null. */
  shadow: Frame | null;
  /** Shot / effect origin at rest (aimed south), relative to the anchor, px, with height. */
  muzzle: Offset;
  /** Ground point beneath \`muzzle\`. */
  ground: Offset;
  /** Highest point of this module's frames (base, idle, turret), px above the anchor: marks over the module go here. */
  top: number;
  /** Idle loop for modules that do not turn: frames drawn INSTEAD of \`base\` (frames[0] equals base). */
  idle?: { frames: Frame[]; fps: number };
  /** The aiming part at 16 facings, drawn right after \`base\`; muzzles and grounds per facing. */
  turret?: { frames: Frame[]; muzzles: Offset[]; grounds: Offset[] };
}

export interface MachineBoardFrame {
  /** Atlas URL relative to the page. */
  image: string;
  bytes: number;
  /** Pixels per tile of the atlas: 78. */
  ppt: number;
  /** Drawing scale of shadow frames: 2. */
  shadowScale: number;
  /** Draw order of the modules, back to front, after the chassis. */
  order: readonly MasteryId[];
  /** bands[m]: the paint band in m's role colour, drawn right after chassis.base (use the main mastery). */
  chassis: { base: Frame; shadow: Frame; top: number; bands: Record<MasteryId, Frame> };
  /** Large modules: for the machine's two strongest masteries (they set its silhouette). */
  modules: Record<MasteryId, MachineBoardModule>;
  /** Small modules (sockets) at the same hard points: for every other installed mastery. */
  small: Record<MasteryId, MachineBoardModule>;
  /** Highest sprite top over all layers, px above the anchor (for badges and bars). */
  top: number;
}

/** One entry per frame (world age) that has been baked. */
export const MACHINE_BOARD: Partial<Record<MachineFrameId, MachineBoardFrame>> = {
${body}
};
`;
}

/** Review sheet on the age's board, drawn only from the atlas and data. */
export async function sheet({ frame = 'industrial' } = {}) {
  const d = await (await fetch(`/art/machine/.cache/board-${frame}.json`, { cache: 'no-store' })).json();
  const img = new Image(); img.src = '/public/' + d.image + '?' + Date.now(); await img.decode();
  const board = new Image(); board.src = `/public/art/${frame}/board.webp`; await board.decode();
  const W = 1560, H = 1180;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  // background: the board, enlarged 2x (rows 2..) for the big rows, 1x for the phone row
  x.drawImage(board, 0, 200, 780, 390, 0, 0, W, 780);
  x.drawImage(board, 0, 700, 780, 200, 0, 780, W, 400);
  const draw = (f, gx, gy, k, s = 1) => f && f[2] > 1 && x.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * k * s, gy - f[5] * k * s, f[2] * k * s, f[3] * k * s);
  // a machine: the first two masteries large (the first is the main one: its band), the rest small sockets
  const machine = (list, gx, gy, k, facing = 4) => {
    const big = list.slice(0, 2), mod = (m) => (big.includes(m) || !d.small ? d.modules[m] : d.small[m]);
    draw(d.chassis.shadow, gx, gy, k, 2);
    for (const m of list) draw(mod(m).shadow, gx, gy, k, 2);
    draw(d.chassis.base, gx, gy, k);
    if (d.chassis.bands && list.length) draw(d.chassis.bands[list[0]], gx, gy, k);
    for (const m of d.order) if (list.includes(m)) { const e = mod(m); draw(e.base, gx, gy, k); if (e.turret) draw(e.turret.frames[facing], gx, gy, k); }
  };
  const lab = (t, X, Y, size = 13) => { x.font = `600 ${size}px sans-serif`; x.fillStyle = '#fff'; x.strokeStyle = 'rgba(0,0,0,.85)'; x.lineWidth = 3; x.strokeText(t, X, Y); x.fillText(t, X, Y); };
  // rows 1-2 at 2x (156 px per tile): chassis, 1, 2, 3, 4 modules
  const sets = [[], ['shooter'], ['marksman'], ['treasury'], ['storm'], ['shooter', 'bombard'], ['snare', 'plague'], ['rally', 'marksman'],
    ['shooter', 'treasury', 'storm'], ['bombard', 'snare', 'rally'], ['marksman', 'plague', 'storm', 'treasury'], ['shooter', 'bombard', 'snare', 'rally'],
    ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm']];
  sets.forEach((l, i) => {
    const col = i % 7, row = Math.floor(i / 7), gx = 110 + col * 220, gy = 260 + row * 360;
    machine(l, gx, gy, 2); lab(l.length ? l.join(' + ') : 'chassis', gx - 100, gy - 220 + 0, l.length > 3 ? 10 : 13);
  });
  // aiming: the gun-armed machine at 8 of the 16 facings, 1x
  lab('turning: shooter + marksman + bombard + storm, facings 0, 2, ..., 14 (78 px/tile)', 10, 800);
  for (let i = 0; i < 8; i++) machine(['shooter', 'marksman', 'bombard', 'storm'], 60 + i * 95, 900, 1, i * 2);
  // crowded phone rows: adjacent tiles at 39 px per tile, 1 to 4 masteries each (first = main)
  lab('phone size, 39 px per tile, crowded (first two masteries large, the rest small; band = first)', 10, 990);
  const F8 = ['shooter', 'bombard', 'snare', 'treasury', 'marksman', 'rally', 'plague', 'storm'];
  const rnd = K.rng(7);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 16; i++) {
    const n = 1 + Math.floor(rnd() * 4), l = [];
    while (l.length < n) { const m = F8[Math.floor(rnd() * 8)]; if (!l.includes(m)) l.push(m); }
    machine(l, 30 + i * 39, 1050 + row * 39, 0.5, Math.floor(rnd() * 16));
  }
  const pairs = [['shooter', 'treasury'], ['bombard', 'rally'], ['snare', 'plague'], ['marksman', 'storm'], ['storm', 'shooter'], ['bombard', 'snare'], ['treasury', 'rally'], ['plague', 'marksman']];
  lab('two-module machines at 39 px and 78 px per tile', 700, 990);
  pairs.forEach((l, i) => machine(l, 720 + i * 39, 1080, 0.5));
  pairs.forEach((l, i) => machine(l, 1060 + i * 60, 1110, 0.75));
  return { [`board-${frame}.png`]: c.toDataURL('image/png') };
}

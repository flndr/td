// Board heads and hardware sets at ANY number of facings (16 today; 32 or 64 as options of the bake runner,
// art/rpg/pool.ts). The same steps as board.js bakeHead / bakeHardware, line for line, with the facing count as a
// parameter: at 16 facings the output is the same, byte for byte, as board.js (proved by the runner's identity
// test, see art/rpg/README.md section 5). board.js itself is left as it is (the labs import it).
//
// Extra arguments:
//   facings   number of facings (default 16). The cache entry carries `facings` only when it is not 16, so the
//             manifest of a default bake does not change.
//   only      [facing indices]: render only these (a trial or a speed measure); returns timings, writes nothing.
// An atlas wider or taller than MAX_ATLAS is reported as an error (the game must be able to load it everywhere).
import { yawForFacing, project, markOccluders } from '../kit/engine.js';
import * as K from '../kit/index.js';
import { trimShadow, pack, encode } from '../kit/pack.js';
import { render, renderTower } from './render.js';
import { overLayer, trimColor } from './layers.js';
import { fingerprintOf } from './fingerprint.js';
import { BOARD_VERSION, BOARD_PPT } from './board.js';

/** No atlas side above this (older phones and some browsers refuse larger textures). */
export const MAX_ATLAS = 4096;
const SH = 0.8;
const OPT = { quality: 1, ss: 2 };
const CMP = { quality: 0, ss: 1, ground: false, glow: false, detail: 1 };
const r1 = (v) => Math.round(v * 10) / 10;
const round2 = (f) => f.map((v) => Math.round(v * 100) / 100);
const okPiece = (p) => p && !p.empty && p.w > 3 && p.h > 3;
async function T() { return import('./tower.js?' + Date.now()); }
const b64 = (s) => 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(s)));

/** board.js windowFor with the facing count as a parameter (at 16 the same window). */
function windowFor(root, turn, n, margin = 0.08) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const v = new K.THREE.Vector3();
  for (let i = 0; i < (turn ? n : 1); i++) {
    if (turn) turn.rotation.y = yawForFacing(i, n);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.visible === false) return;
      const p = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(p.count / 400));
      for (let k = 0; k < p.count; k += step) {
        v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld);
        const q = project(v.x, v.y, v.z), g = project(v.x, 0, v.z);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x, g.x + 0.72 * v.y + 0.04); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y, g.y + 0.55 * v.y + 0.04);
      }
    });
  }
  if (turn) turn.rotation.y = 0;
  const snap = (a) => Math.floor(a * BOARD_PPT) / BOARD_PPT, snapU = (a) => Math.ceil(a * BOARD_PPT) / BOARD_PPT;
  const wx0 = snap(x0 - margin), wy0 = snap(y0 - margin);
  return { x0: wx0, z0: wy0, w: snapU(x1 + margin) - wx0, h: snapU(y1 + margin) - wy0 };
}
function pointsOf(objs) {
  return objs.map((o) => { o.updateWorldMatrix(true, false); const v = new K.THREE.Vector3(); o.getWorldPosition(v); const p = project(v.x, v.y, v.z), q = project(v.x, 0, v.z); return [[r1(p.x * BOARD_PPT), r1(p.y * BOARD_PPT)], [r1(q.x * BOARD_PPT), r1(q.y * BOARD_PPT)]]; });
}
function packTwo(pieces, shadows, label, errors) {
  const a = pack(pieces, 4096), b = pack(shadows, 2048);
  for (const [c, what] of [[a.canvas, 'colour'], [b.canvas, 'shadow']]) if (c.width > MAX_ATLAS || c.height > MAX_ATLAS) errors.push(`${label}: ${what} atlas ${c.width} x ${c.height} is over ${MAX_ATLAS} px; bake this gun with fewer facings`);
  return { enc: encode(a.canvas, { format: 'png' }), sen: encode(b.canvas, { format: 'png' }), F: a.frames.map(round2), S2: b.frames.map(round2),
    dims: `${a.canvas.width}x${a.canvas.height} + shadows ${b.canvas.width}x${b.canvas.height}`, atlas: [a.canvas.width, a.canvas.height], shadowAtlas: [b.canvas.width, b.canvas.height] };
}
const list = (n, only) => (only ?? [...Array(n).keys()]);

/** One head at n facings: board.js bakeHead with the facing count as a parameter. */
export async function bakeHead({ weapon = 'gunner', spec = 'plain', facings = 16, only = null } = {}) {
  const n = facings;
  const { assemble } = await T();
  const t0 = performance.now();
  const probe = await assemble(weapon, spec, null);
  const win = windowFor(probe.root, probe.turn, n);
  const sb = await assemble(weapon, spec, null); sb.turn.visible = false;
  const S = render(sb.root, win, BOARD_PPT, CMP);
  const pieces = [], shadows = [], muzzles = [], grounds = [], errors = [], times = [];
  let top = 0;
  for (const i of list(n, only)) {
    const t1 = performance.now();
    const a = await assemble(weapon, spec, null);
    markOccluders(a.base, true);
    a.turn.rotation.y = yawForFacing(i, n);
    const A = renderTower(a.root, win, BOARD_PPT, OPT, S);
    const b = await assemble(weapon, spec, null);
    markOccluders(b.turn, true);
    b.turn.rotation.y = yawForFacing(i, n);
    const B = render(b.root, win, BOARD_PPT, CMP);
    const col = trimColor(overLayer(A, S, B));
    const sh = trimShadow(A, SH);
    if (!okPiece(col)) errors.push(`${weapon}/${spec} facing ${i}: empty colour frame`);
    if (!okPiece(sh)) errors.push(`${weapon}/${spec} facing ${i}: empty shadow frame`);
    pieces.push(col); shadows.push(sh); top = Math.max(top, col.ay);
    a.root.updateMatrixWorld(true);
    const pts = pointsOf(a.muzzles);
    muzzles.push(pts.map((p) => p[0])); grounds.push(pts.map((p) => p[1]));
    times.push(Math.round(performance.now() - t1));
  }
  const key = `${weapon}/${spec}`;
  if (only) return { errors, result: `${key}: facings ${only.join(',')} of ${n}, ${times.join(' + ')} ms`, times: JSON.stringify(times), frames: JSON.stringify(pieces.map((p) => [p.w, p.h])) };
  const { enc, sen, F, S2, dims, atlas, shadowAtlas } = packTwo(pieces, shadows, key, errors);
  const entry = {
    image: `art/rpg/board/${weapon}/${spec}.webp`, bytes: enc.bytes, shadowImage: `art/rpg/board/${weapon}/${spec}.shadow.webp`,
    frames: F, shadows: S2, muzzles, grounds, top: Math.round(top), fp: fingerprintOf(probe.root), pv: BOARD_VERSION,
    tops: pieces.map((p) => Math.round(p.ay)),
    ...(n !== 16 ? { facings: n } : {}),
  };
  return {
    [`public/art/rpg/board/${weapon}/${spec}.webp`]: enc.url,
    [`public/art/rpg/board/${weapon}/${spec}.shadow.webp`]: sen.url,
    [`art/rpg/.cache/board-head-${weapon}-${spec}.json`]: b64(JSON.stringify({ key, entry })),
    errors, atlas: JSON.stringify({ atlas, shadowAtlas }),
    result: `${key}: ${n} facings, window ${Math.round(win.w * BOARD_PPT)}x${Math.round(win.h * BOARD_PPT)}, atlas ${dims}, top ${Math.round(top)} px, ${Math.round(performance.now() - t0)} ms`,
  };
}

/** One secondary's hardware on one head at n facings: board.js bakeHardware with the facing count as a parameter. */
export async function bakeHardware({ weapon = 'gunner', spec = 'plain', secondary = 'arc', facings = 16, only = null } = {}) {
  const n = facings;
  const { assemble } = await T();
  const t0 = performance.now();
  const probe = await assemble(weapon, spec, secondary);
  const win = windowFor(probe.root, probe.turn, n);
  const pieces = [], shadows = [], errors = [], times = [];
  let top = 0;
  for (const i of list(n, only)) {
    const t1 = performance.now();
    const yaw = yawForFacing(i, n);
    const a = await assemble(weapon, spec, secondary);
    markOccluders(a.base, true); markOccluders(a.head, true);
    a.turn.rotation.y = yaw;
    const s = await assemble(weapon, spec, secondary); s.hw.visible = false; s.turn.rotation.y = yaw;
    const S = render(s.root, win, BOARD_PPT, CMP);
    const A = renderTower(a.root, win, BOARD_PPT, OPT, S);
    const b = await assemble(weapon, spec, secondary); markOccluders(b.hw, true); b.turn.rotation.y = yaw;
    const B = render(b.root, win, BOARD_PPT, CMP);
    const col = trimColor(overLayer(A, S, B));
    const sh = trimShadow(A, SH);
    if (!okPiece(col)) errors.push(`${weapon}/${spec}+${secondary} facing ${i}: empty colour frame`);
    if (!okPiece(sh)) errors.push(`${weapon}/${spec}+${secondary} facing ${i}: empty shadow frame`);
    pieces.push(col); shadows.push(sh); top = Math.max(top, col.ay);
    times.push(Math.round(performance.now() - t1));
  }
  const key = `${weapon}/${spec}+${secondary}`;
  if (only) return { errors, result: `${key}: facings ${only.join(',')} of ${n}, ${times.join(' + ')} ms`, times: JSON.stringify(times), frames: JSON.stringify(pieces.map((p) => [p.w, p.h])) };
  const { enc, sen, F, S2, dims, atlas, shadowAtlas } = packTwo(pieces, shadows, key, errors);
  const entry = { image: `art/rpg/board/${weapon}/${spec}+${secondary}.webp`, bytes: enc.bytes, shadowImage: `art/rpg/board/${weapon}/${spec}+${secondary}.shadow.webp`, frames: F, shadows: S2, top: Math.round(top), fp: fingerprintOf(probe.root), pv: BOARD_VERSION, ...(n !== 16 ? { facings: n } : {}) };
  return {
    [`public/art/rpg/board/${weapon}/${spec}+${secondary}.webp`]: enc.url,
    [`public/art/rpg/board/${weapon}/${spec}+${secondary}.shadow.webp`]: sen.url,
    [`art/rpg/.cache/board-hw-${weapon}-${spec}+${secondary}.json`]: b64(JSON.stringify({ key, entry })),
    errors, atlas: JSON.stringify({ atlas, shadowAtlas }),
    result: `${key}: ${n} facings, window ${Math.round(win.w * BOARD_PPT)}x${Math.round(win.h * BOARD_PPT)}, atlas ${dims}, ${Math.round(performance.now() - t0)} ms`,
  };
}

/** What the page's WebGL runs on: the renderer string, software or graphics chip, and the kit's float path. */
export async function rendererInfo() {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2') || c.getContext('webgl');
  let name = 'unknown';
  if (gl) { const ext = gl.getExtension('WEBGL_debug_renderer_info'); name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); }
  const E = await import('../kit/engine.js');
  const half = typeof E.usesHalfFloat === 'function' ? E.usesHalfFloat() : null;
  const software = !gl || /swiftshader|llvmpipe|softpipe|software|microsoft basic render|warp/i.test(name);
  return { json: JSON.stringify({ kind: software ? 'software' : 'gpu', gl: name, half }) };
}

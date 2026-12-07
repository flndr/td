// Board sprites of the tower RPG: the shared base, every weapon head at 16 facings and every secondary's
// hardware per head at 16 facings, at BOARD_PPT pixels per tile, one WebP atlas per piece set.
// Run through art/rpg/bake.ts (behind the bake lock); each function returns data: URLs keyed by the path
// (relative to the repository) they are written to, plus `errors` (missing or empty frames).
import * as K from '../kit/index.js';
import { yawForFacing, project, markOccluders } from '../kit/engine.js';
import { trimShadow, pack, encode } from '../kit/pack.js';
import { render, renderTower } from './render.js';
import { overLayer, trimColor } from './layers.js';
import { fingerprintOf } from './fingerprint.js';

/** Version of the board pipeline (resolution, sampling, layer scheme, encoding). Bump it when a change here must
 *  re-bake every board piece; art/rpg/queue.ts compares it with the cached pieces. */
export const BOARD_VERSION = 2;   // 2: lit for the dark board (render.js TOWER_LOOK: exposure, hotter strips, wider halo, cool rim)

/** Pixels per tile of the board sprites: four times the 78 px of the board image (draw at k = tilePx / 312;
 *  a 39 CSS px tile at DPR 3 is 117 px, so sprites are always drawn down, never up). */
export const BOARD_PPT = 312;
export const FACINGS = 16;
const SH = 0.8;                       // ground shadow strength (as the kit's tower baker)
const OPT = { quality: 1, ss: 2 };    // colour layers: rendered at 2 x 2 samples per output pixel, box-filtered down
const CMP = { quality: 0, ss: 1, ground: false, glow: false, detail: 1 };   // S/B pair for cast shadows on lower layers
const r1 = (v) => Math.round(v * 10) / 10;

async function T() { return import('./tower.js?' + Date.now()); }
const b64 = (s) => 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(s)));

/** Screen window (tiles) around the anchor that holds every mesh of root at every facing of turn, plus a margin. */
export function windowFor(root, turn, margin = 0.08) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const v = new K.THREE.Vector3();
  const n = turn ? FACINGS : 1;
  for (let i = 0; i < n; i++) {
    if (turn) turn.rotation.y = yawForFacing(i, FACINGS);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || o.visible === false) return;
      const p = o.geometry.attributes.position;
      const step = Math.max(1, Math.floor(p.count / 400));
      for (let k = 0; k < p.count; k += step) {
        v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld);
        const q = project(v.x, v.y, v.z), g = project(v.x, 0, v.z);
        // the ground shadow falls to the south-east: about 0.72 x height to the right and 0.55 x height down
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
/** Colour frames and shadow frames in two atlases (shadows are encoded with lossy alpha: they have no edges). */
function packTwo(pieces, shadows) {
  const a = pack(pieces, 4096), b = pack(shadows, 2048);
  return { enc: encode(a.canvas, { format: 'png' }), sen: encode(b.canvas, { format: 'png' }), F: a.frames.map(round2), S2: b.frames.map(round2),
    dims: `${a.canvas.width}x${a.canvas.height} + shadows ${b.canvas.width}x${b.canvas.height}` };
}
const okPiece = (p) => p && !p.empty && p.w > 3 && p.h > 3;
const round2 = (f) => f.map((v) => Math.round(v * 100) / 100);

/** The shared base: one colour frame and its ground shadow. */
export async function bakeBase() {
  const { assemble } = await T();
  const t0 = performance.now();
  const t = await assemble('gunner', 'plain', null);
  t.turn.visible = false;
  const win = windowFor(t.base, null);
  const s = renderTower(t.root, win, BOARD_PPT, OPT);
  const col = trimColor(s), sh = trimShadow(s, SH);
  const errors = [];
  if (!okPiece(col)) errors.push('base: empty colour frame');
  if (!okPiece(sh)) errors.push('base: empty shadow frame');
  const pk = pack([col, sh], 1024);
  const enc = encode(pk.canvas, { format: 'png' });
  const F = pk.frames.map(round2);
  const entry = { image: 'art/rpg/board/base.webp', bytes: enc.bytes, frame: F[0], shadow: F[1], top: Math.round(col.ay), fp: fingerprintOf(t.base), pv: BOARD_VERSION };
  return {
    'public/art/rpg/board/base.webp': enc.url,
    'art/rpg/.cache/board-base.json': b64(JSON.stringify(entry)),
    errors,
    result: `base ${col.w}x${col.h}, atlas ${pk.canvas.width}x${pk.canvas.height}, ${Math.round(performance.now() - t0)} ms`,
  };
}

/** One head of a weapon at 16 facings (cut by the base, with its shadow on the base) and the tower's shadow per facing. */
export async function bakeHead({ weapon = 'gunner', spec = 'plain' } = {}) {
  const { assemble } = await T();
  const t0 = performance.now();
  const probe = await assemble(weapon, spec, null);
  const win = windowFor(probe.root, probe.turn);
  // S: the base alone in this window (for the head's shadow on it)
  const sb = await assemble(weapon, spec, null); sb.turn.visible = false;
  const S = render(sb.root, win, BOARD_PPT, CMP);
  const pieces = [], shadows = [], muzzles = [], grounds = [], errors = [];
  let top = 0;
  for (let i = 0; i < FACINGS; i++) {
    const a = await assemble(weapon, spec, null);
    markOccluders(a.base, true);
    a.turn.rotation.y = yawForFacing(i, FACINGS);
    const A = renderTower(a.root, win, BOARD_PPT, OPT, S);   // S: the base below (rim only on the tower's outline)
    const b = await assemble(weapon, spec, null);
    markOccluders(b.turn, true);
    b.turn.rotation.y = yawForFacing(i, FACINGS);
    const B = render(b.root, win, BOARD_PPT, CMP);
    const col = trimColor(overLayer(A, S, B));
    const sh = trimShadow(A, SH);
    if (!okPiece(col)) errors.push(`${weapon}/${spec} facing ${i}: empty colour frame`);
    if (!okPiece(sh)) errors.push(`${weapon}/${spec} facing ${i}: empty shadow frame`);
    pieces.push(col); shadows.push(sh); top = Math.max(top, col.ay);
    a.root.updateMatrixWorld(true);
    const pts = pointsOf(a.muzzles);
    muzzles.push(pts.map((p) => p[0])); grounds.push(pts.map((p) => p[1]));
  }
  const { enc, sen, F, S2, dims } = packTwo(pieces, shadows);
  const key = `${weapon}/${spec}`;
  const entry = {
    image: `art/rpg/board/${weapon}/${spec}.webp`, bytes: enc.bytes, shadowImage: `art/rpg/board/${weapon}/${spec}.shadow.webp`,
    frames: F, shadows: S2, muzzles, grounds, top: Math.round(top), fp: fingerprintOf(probe.root), pv: BOARD_VERSION,
    tops: pieces.map((p) => Math.round(p.ay)),
  };
  return {
    [`public/art/rpg/board/${weapon}/${spec}.webp`]: enc.url,
    [`public/art/rpg/board/${weapon}/${spec}.shadow.webp`]: sen.url,
    [`art/rpg/.cache/board-head-${weapon}-${spec}.json`]: b64(JSON.stringify({ key, entry })),
    errors,
    result: `${key}: ${FACINGS} facings, window ${Math.round(win.w * BOARD_PPT)}x${Math.round(win.h * BOARD_PPT)}, atlas ${dims}, top ${Math.round(top)} px, ${Math.round(performance.now() - t0)} ms`,
  };
}

/** A secondary's hardware on one head at 16 facings (cut by head and base, with its shadow on them) and the tower's shadow with it. */
export async function bakeHardware({ weapon = 'gunner', spec = 'plain', secondary = 'arc' } = {}) {
  const { assemble } = await T();
  const t0 = performance.now();
  const probe = await assemble(weapon, spec, secondary);
  const win = windowFor(probe.root, probe.turn);
  const pieces = [], shadows = [], errors = [];
  let top = 0;
  for (let i = 0; i < FACINGS; i++) {
    const yaw = yawForFacing(i, FACINGS);
    const a = await assemble(weapon, spec, secondary);
    markOccluders(a.base, true); markOccluders(a.head, true);
    a.turn.rotation.y = yaw;
    // the hardware stays in S, invisible, so both renders have the same bounds (same shadow maps)
    const s = await assemble(weapon, spec, secondary); s.hw.visible = false; s.turn.rotation.y = yaw;
    const S = render(s.root, win, BOARD_PPT, CMP);
    const A = renderTower(a.root, win, BOARD_PPT, OPT, S);   // S: head and base below (rim only on the tower's outline)
    const b = await assemble(weapon, spec, secondary); markOccluders(b.hw, true); b.turn.rotation.y = yaw;
    const B = render(b.root, win, BOARD_PPT, CMP);
    const col = trimColor(overLayer(A, S, B));
    const sh = trimShadow(A, SH);
    if (!okPiece(col)) errors.push(`${weapon}/${spec}+${secondary} facing ${i}: empty colour frame`);
    if (!okPiece(sh)) errors.push(`${weapon}/${spec}+${secondary} facing ${i}: empty shadow frame`);
    pieces.push(col); shadows.push(sh); top = Math.max(top, col.ay);
  }
  const { enc, sen, F, S2, dims } = packTwo(pieces, shadows);
  const key = `${weapon}/${spec}+${secondary}`;
  const entry = { image: `art/rpg/board/${weapon}/${spec}+${secondary}.webp`, bytes: enc.bytes, shadowImage: `art/rpg/board/${weapon}/${spec}+${secondary}.shadow.webp`, frames: F, shadows: S2, top: Math.round(top), fp: fingerprintOf(probe.root), pv: BOARD_VERSION };
  return {
    [`public/art/rpg/board/${weapon}/${spec}+${secondary}.webp`]: enc.url,
    [`public/art/rpg/board/${weapon}/${spec}+${secondary}.shadow.webp`]: sen.url,
    [`art/rpg/.cache/board-hw-${weapon}-${spec}+${secondary}.json`]: b64(JSON.stringify({ key, entry })),
    errors,
    result: `${key}: ${FACINGS} facings, window ${Math.round(win.w * BOARD_PPT)}x${Math.round(win.h * BOARD_PPT)}, atlas ${dims}, ${Math.round(performance.now() - t0)} ms`,
  };
}

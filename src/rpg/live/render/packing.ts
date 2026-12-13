// Frame packing: pieces (trimmed sprites with their anchor) laid out on shelves in one atlas. Pure layout (no
// canvas), deterministic, the frame format of src/art/manifest.ts: [x, y, w, h, ax, ay].
import type { Frame } from './types';

export interface PieceSize { w: number; h: number; ax: number; ay: number }
export interface Layout { width: number; height: number; frames: Frame[] }

const r2 = (v: number): number => Math.round(v * 100) / 100 || 0;

/**
 * Shelf packing as art/kit/pack.js (tallest first, then input order; width chosen to keep the atlas roughly
 * square, at most maxW), without merging identical pieces. Frames come back in input order.
 */
export function layoutShelves(pieces: readonly PieceSize[], maxW = 4096, gap = 1): Layout {
  if (pieces.length === 0) return { width: 1, height: 1, frames: [] };
  const order = pieces.map((p, i) => ({ p, i })).sort((a, b) => (b.p.h - a.p.h) || (a.i - b.i));
  const widest = Math.max(...pieces.map((p) => p.w));
  const area = pieces.reduce((s, p) => s + (p.w + gap) * (p.h + gap), 0);
  const W = Math.max(widest + gap * 2, Math.min(maxW, Math.ceil(Math.sqrt(area * 1.15) / 4) * 4));
  let x = gap, y = gap, rowH = 0;
  const pos: [number, number][] = new Array(pieces.length);
  for (const { p, i } of order) {
    if (x + p.w + gap > W) { x = gap; y += rowH + gap; rowH = 0; }
    pos[i] = [x, y];
    x += p.w + gap;
    rowH = Math.max(rowH, p.h);
  }
  const height = y + rowH + gap;
  const frames = pieces.map((p, i) => [pos[i][0], pos[i][1], p.w, p.h, r2(p.ax), r2(p.ay)] as const);
  return { width: W, height, frames };
}

/** True when no two frames overlap and every frame lies inside the atlas (tests). */
export function layoutIsClean(l: Layout): boolean {
  for (const f of l.frames) if (f[0] < 0 || f[1] < 0 || f[0] + f[2] > l.width || f[1] + f[3] > l.height) return false;
  for (let a = 0; a < l.frames.length; a++) for (let b = a + 1; b < l.frames.length; b++) {
    const A = l.frames[a], B = l.frames[b];
    if (A[0] < B[0] + B[2] && B[0] < A[0] + A[2] && A[1] < B[1] + B[3] && B[1] < A[1] + A[3]) return false;
  }
  return true;
}

/** Screen projection of the kit's camera (art/kit/engine.js project(), CAM 50 degrees up, turned 30), in tiles
 *  from the tile centre, x right, y down. */
const E = (50 * Math.PI) / 180, T = (30 * Math.PI) / 180;
const SE = Math.sin(E), CE = Math.cos(E), RX = Math.cos(T), RZ = Math.sin(T), FX = Math.sin(T), FZ = -Math.cos(T);
export function projectTiles(x: number, y: number, z: number): [number, number] {
  return [x * RX + z * RZ, -((x * FX + z * FZ) * SE + y * CE)];
}

/** A world point as a muzzle and its ground point, px at ppt from the anchor (2 decimals). */
export function pointPair(x: number, y: number, z: number, ppt: number): [[number, number], [number, number]] {
  const p = projectTiles(x, y, z), q = projectTiles(x, 0, z);
  return [[r2(p[0] * ppt), r2(p[1] * ppt)], [r2(q[0] * ppt), r2(q[1] * ppt)]];
}

/** Points at one pixels-a-tile scaled to another (to compare with the baked points at 312). */
export function scalePoint(p: readonly [number, number], from: number, to: number): [number, number] {
  return [(p[0] * to) / from, (p[1] * to) / from];
}

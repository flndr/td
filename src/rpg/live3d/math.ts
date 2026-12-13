// The stage's plain arithmetic, without three.js (tested in tests/live3d.test.ts): the baked pictures' camera
// (art/kit/engine.js basis, project, yawFor, boardToWorld, with art/kit/core.js CAM and SUN), the sun's direction,
// the sharpness rule and the packing of cells.

/** art/kit/core.js CAM and SUN (degrees). The test checks they still agree with the kit. */
export const CAM = { elev: 50, turn: 30 } as const;
export const SUN = { elev: 46, az: 315 } as const;

const E = (CAM.elev * Math.PI) / 180, T = (CAM.turn * Math.PI) / 180;
export const SIN_E = Math.sin(E), COS_E = Math.cos(E);
/** Unit vector toward the camera; board north on the ground (F); board east (R). [x, y, z] */
export const TO_CAM = [-Math.sin(T) * COS_E, SIN_E, Math.cos(T) * COS_E] as const;
export const F = [Math.sin(T), 0, -Math.cos(T)] as const;
export const R = [Math.cos(T), 0, Math.sin(T)] as const;

/** Screen offset in tiles (x right, y down) of world point (x, y, z) from the world origin (engine.js project). */
export function projX(x: number, _y: number, z: number): number { return x * R[0] + z * R[2]; }
export function projY(x: number, y: number, z: number): number { return -((x * F[0] + z * F[2]) * SIN_E + y * COS_E); }

/** World ground point [x, z] whose projection is the board offset (bx, by) tiles (engine.js boardToWorld). */
export function boardToWorld(bx: number, by: number): [number, number] {
  const a = R[0], b = R[2], c = -F[0] * SIN_E, d = -F[2] * SIN_E, det = a * d - b * c;
  return [(d * bx - b * by) / det, (-c * bx + a * by) / det];
}

/** World yaw (rotation.y) that turns a model whose nose is +Z toward board direction (hx, hy), y down. */
export function yawFor(hx: number, hy: number): number {
  const vx = R[0] * hx - (F[0] * hy) / SIN_E, vz = R[2] * hx - (F[2] * hy) / SIN_E;
  return Math.atan2(vx, vz);
}
/** Yaw for a screen angle (radians, 0 east, clockwise). */
export function yawForAngle(a: number): number { return yawFor(Math.cos(a), Math.sin(a)); }

/** Direction toward the sun (engine.js dirFromAngles(SUN.elev, SUN.az)). [x, y, z], unit length. */
export function sunDir(): [number, number, number] {
  const e = (SUN.elev * Math.PI) / 180, a = (SUN.az * Math.PI) / 180;
  const hx = F[0] * Math.cos(a) + R[0] * Math.sin(a), hz = F[2] * Math.cos(a) + R[2] * Math.sin(a);
  return [hx * Math.cos(e), Math.sin(e), hz * Math.cos(e)];
}

/* ---------------------------------------------------------------- sharpness */

/** Sharp from this zoom up; normal again at or below the lower one. */
export const SHARP_ON = 1.25, SHARP_OFF = 1.1;
/** Whether to draw sharp this frame, from the last state, the zoom and the board's wish (undefined: decide). */
export function nextSharp(was: boolean, zoom: number, forced?: boolean): boolean {
  if (forced !== undefined) return forced;
  if (was) return zoom > SHARP_OFF;
  return zoom >= SHARP_ON;
}
/** Stage px per board canvas px: 1 when sharp, else at most 2 px a CSS px. */
export function stageScale(sharp: boolean, dpr: number): number {
  return sharp ? 1 : Math.min(1, 2 / Math.max(1, dpr));
}

/* ---------------------------------------------------------------- packing */

export interface Rect { w: number; h: number; x: number; y: number }
/** Shelf packing of rects (w, h set) into a strip `width` wide from y = top down, with `gap` px between. Writes
 *  x, y; returns the bottom used. Taller first, so the shelves stay low; ties keep the given order (stable). A
 *  rect wider than the strip is put at x = 0 on its own shelf. */
export function packShelves(rects: Rect[], width: number, top: number, gap = 2): number {
  const order = rects.map((_, i) => i).sort((i, j) => rects[j].h - rects[i].h || i - j);
  let x = 0, y = top, shelf = 0;
  for (const i of order) {
    const r = rects[i];
    if (x > 0 && x + r.w > width) { y += shelf + gap; x = 0; shelf = 0; }
    r.x = x; r.y = y;
    x += r.w + gap;
    if (r.h > shelf) shelf = r.h;
  }
  return order.length ? y + shelf : top;
}

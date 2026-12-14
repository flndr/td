// The barrel: a tower's head aimed exactly along its shot (the owner's rule: "the tower should aim directly at
// enemies; projectiles come straight out of the gun"). The art has 16 facings; the head is drawn as the nearest one
// turned by the rest of the angle in the ground plane: the screen matrix P R(d) P^-1, P the art's foreshortening
// (the camera 50 degrees above the ground squashes the ground's y by sin 50), about the head's pivot (the anchor
// raised by the muzzles' height). The muzzles go through the same matrix, so a shot leaves exactly where the drawn
// barrel ends, and the head is aimed so that the line from its muzzles runs through the shot's aim point.
// With the QA switch ?barrels=16 the view draws as before (the head lagging, 16 facings, shots bent in).
import type { TowerLook } from './towers';

const TAU = Math.PI * 2;
/** The art's camera: 50 degrees above the ground (art/kit/core.js CAM.elev). */
export const SIN_E = Math.sin((50 * Math.PI) / 180);
/** Most barrels a look has (the Missile's six tubes). */
export const MAX_BARRELS = 8;

/** -PI..PI. */
export function wrapAngle(a: number): number { return ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; }

/** The ground-plane angle of a screen direction (the board's tiles are drawn square, the art's ground squashed). */
function ground(q: number): number { return Math.atan2(Math.sin(q) / SIN_E, Math.cos(q)); }

/** What the aiming writes on a tower's drawing state. */
export interface Head {
  /** The drawn barrel's direction on the screen (radians). */
  ang: number;
  /** The facing drawn (0..15). */
  f: number;
  /** The turn's screen matrix (x' = m0 x + m2 y, y' = m1 x + m3 y); turned false: none. */
  m0: number; m1: number; m2: number; m3: number;
  turned: boolean;
  /** The turn in the ground plane (radians). */
  turn: number;
  /** The pivot's height above the anchor (device px of the look). */
  hp: number;
  /** Barrels, and per barrel the muzzle's screen offset from the anchor (device px, height included) and the
   *  ground point beneath it (screen y, device px). */
  nb: number;
  mxs: Float64Array; mys: Float64Array; gys: Float64Array;
  /** The muzzles' centre: ground offset and height (tiles). */
  cx: number; cy: number; cz: number;
}

/** Draws facing `fix` (or the nearest to `ang` when fix < 0) turned onto `ang`; sets the muzzles. */
export function setHead(v: Head, L: TowerLook, S: number, ang: number, turn: boolean, fix = -1): void {
  v.ang = ang;
  const f = fix >= 0 ? fix : ((Math.round((ang / TAU) * 16) % 16) + 16) % 16;
  v.f = f;
  if (turn) {
    const d = wrapAngle(ground(ang) - ground((f / 16) * TAU));
    const c = Math.cos(d), s = Math.sin(d);
    v.m0 = c; v.m1 = SIN_E * s; v.m2 = -s / SIN_E; v.m3 = c;
    v.turned = Math.abs(d) > 1e-4; v.turn = d;
  } else { v.m0 = 1; v.m1 = 0; v.m2 = 0; v.m3 = 1; v.turned = false; v.turn = 0; }
  const ms = L.muzzles[f], gs = L.grounds[f], n = Math.min(MAX_BARRELS, ms ? ms.length : 0);
  v.nb = n;
  let hp = 0;
  for (let i = 0; i < n; i++) hp += gs[i][1] - ms[i][1];
  v.hp = n ? hp / n : S * 0.3;
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    // the muzzle as drawn: the facing's point through the matrix about the pivot; the ground beneath turned about
    // the anchor
    const qx = ms[i][0], qy = ms[i][1] + v.hp;
    const sx = v.m0 * qx + v.m2 * qy, sy = v.m1 * qx + v.m3 * qy - v.hp;
    const gy = v.m1 * gs[i][0] + v.m3 * gs[i][1];
    v.mxs[i] = sx; v.mys[i] = sy; v.gys[i] = gy;
    cx += sx; cy += gy; cz += gy - sy;
  }
  if (n) { v.cx = cx / n / S; v.cy = cy / n / S; v.cz = cz / n / S; }
  else { v.cx = 0; v.cy = 0; v.cz = 0.3; }
}

/** An aim point less than this (tiles, on the screen) ahead of the muzzles along the barrel lies under or behind
 *  them: no line from the muzzles along the barrel runs through it, so the head points along the fight's direction
 *  instead (an enemy walking right past the gun). */
export const AHEAD = 0.15;

/** How far (tiles, on the screen) the point (ax, ay) at height az lies ahead of the muzzles' centre of the head of a
 *  tower at (x, y), along its drawn barrel. */
export function ahead(v: Head, x: number, y: number, ax: number, ay: number, az: number): number {
  return (ax - (x + v.cx)) * Math.cos(v.ang) + ((ay - az) - (y + v.cy - v.cz)) * Math.sin(v.ang);
}

/** Aims the head of a tower at (x, y) so that the line from its muzzles' centre in the barrels' direction runs
 *  through the point (ax, ay) at height az (tiles): the drawn barrel then points exactly along the shot's line.
 *  False when the point lies under or behind the muzzles (the caller then points the head along the ground). */
export function aimAt(v: Head, L: TowerLook, S: number, x: number, y: number, ax: number, ay: number, az: number): boolean {
  const a0 = Math.atan2(ay - y, ax - x);
  setHead(v, L, S, a0, true);
  let f = v.f;
  // r(a): how far the direction from the muzzles' centre (on facing f turned onto a) to the point is off a; its
  // root by the secant method (the centre moves with a, so the plain iteration converges slowly for near points)
  const r = (a: number): number => {
    setHead(v, L, S, a, true, f);
    const ex = ax - (x + v.cx), ey = (ay - az) - (y + v.cy - v.cz);
    return wrapAngle(Math.atan2(ey, ex) - a);
  };
  let a = a0;
  for (let pass = 0; pass < 2; pass++) {
    let p = a, rp = r(p);
    let q = p + rp, rq = r(q);
    for (let k = 0; k < 8 && Math.abs(rq) > 1e-6; k++) {
      const den = rq - rp;
      const n = Math.abs(den) > 1e-12 ? q - (rq * (q - p)) / den : q + rq;
      p = q; rp = rq; q = n; rq = r(q);
    }
    a = wrapAngle(q);
    if (Math.abs(rq) > 1e-4) return false; // no line from the muzzles through it (it is under the barrel)
    // the facing nearest the result: solved again on it when it differs
    const nf = ((Math.round((a / TAU) * 16) % 16) + 16) % 16;
    if (nf === f) break;
    f = nf;
  }
  setHead(v, L, S, a, true, f);
  return ahead(v, x, y, ax, ay, az) >= AHEAD;
}

/** Worst and mean angle between a drawn barrel and its shot's line, by look. */
export class AimStats {
  n = 0; sum = 0; worst = 0;
  private by = new Map<string, { n: number; sum: number; worst: number }>();
  /** Barrel direction (radians, screen) against the line from (x0, y0) to (x1, y1) (screen px); skipped when shorter
   *  than `min` px. */
  add(barrel: number, x0: number, y0: number, x1: number, y1: number, look: string, min = 1): void {
    const dx = x1 - x0, dy = y1 - y0;
    if (dx * dx + dy * dy < min * min) return;
    const e = Math.abs(wrapAngle(Math.atan2(dy, dx) - barrel)) * (180 / Math.PI);
    this.n++; this.sum += e; if (e > this.worst) this.worst = e;
    let b = this.by.get(look);
    if (!b) { b = { n: 0, sum: 0, worst: 0 }; this.by.set(look, b); }
    b.n++; b.sum += e; if (e > b.worst) b.worst = e;
  }
  /** Since the last call: { worst, mean, n } in degrees, and the same by look. */
  take(): AimReport {
    const r2 = (x: number) => Math.round(x * 100) / 100;
    const byLook: Record<string, { worst: number; mean: number; n: number }> = {};
    for (const [k, b] of this.by) byLook[k] = { worst: r2(b.worst), mean: r2(b.sum / Math.max(1, b.n)), n: b.n };
    const out = { worst: r2(this.worst), mean: r2(this.sum / Math.max(1, this.n)), n: this.n, byLook };
    this.n = 0; this.sum = 0; this.worst = 0; this.by.clear();
    return out;
  }
}

export interface AimReport { worst: number; mean: number; n: number; byLook: Record<string, { worst: number; mean: number; n: number }> }

/** Where a projectile left: its barrel's muzzle and the muzzles' centre (ground offset from where it was launched and
 *  height, tiles), its aim point and height, the distance to it, the line's screen direction, the drawn barrel's
 *  direction then, and whether the tower launched it (false: a mechanic's shot from a point). */
export class Launch {
  seen = 0; measured = false; tower = false;
  bx = 0; by = 0; bz = 0.22; cx = 0; cy = 0; cz = 0.22;
  tx = 0; ty = 0; za = 0.22; D = 1; ex = 0; ey = 0;
  ux = 1; uy = 0; uz = 0; sx = 1; sy = 0;
  barrel = 0; ang = 0;
  /** Its aim point under the barrel: it flies parallel to the fight's path from the muzzle. */
  par = false;
  /** Fired right after its tower changed target (measured apart as well). */
  sw = false;
  /** An earlier tick's shot in the frame of a newer one at another aim (measured apart). */
  multi = false;
  /** How far it had flown when first seen (tiles). */
  f0 = 0;
}

/** The QA switch: ?barrels=16 draws the barrels as before the fix (QA builds and the dev server only). */
export function oldBarrelsAsked(): boolean {
  try {
    if (!(import.meta.env.VITE_QA || import.meta.env.DEV)) return false;
    return typeof location !== 'undefined' && new URLSearchParams(location.search).get('barrels') === '16';
  } catch { return false; }
}

// The plain arithmetic of aiming (no three.js; tested in aim.test.ts). The fight gives a tower's angle on the ground
// (0 = east, +x; positive toward south, +z); the view adds the tip, so that the line through the muzzles, which sit
// above the pivot, passes through the target's body.

/** Wraps an angle to (-pi, pi]. */
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** The tip (radians, positive = nose down) that puts a muzzle line `muzzleH` above the pivot (in the head's own
 *  frame) through a point `d` away on the ground and `h` above the pivot. Kept within -0.35 (up) and 1.2 (down). */
export function tipFor(muzzleH: number, d: number, h: number): number {
  const R = Math.max(0.05, Math.hypot(d, h));
  const p = Math.asin(Math.max(-1, Math.min(1, muzzleH / R))) - Math.atan2(h, d);
  return Math.max(-0.35, Math.min(1.2, p));
}

/** The barrel's world direction for a ground angle and a tip: [x, y, z], unit length. */
export function barrelDir(angle: number, tip: number, out: number[] = [0, 0, 0]): number[] {
  const c = Math.cos(tip);
  out[0] = Math.cos(angle) * c; out[1] = -Math.sin(tip); out[2] = Math.sin(angle) * c;
  return out;
}

/** Moves `from` toward `to` by at most `step` (angles, by the short way round). */
export function turnToward(from: number, to: number, step: number): number {
  const d = wrap(to - from);
  return Math.abs(d) <= step ? to : wrap(from + Math.sign(d) * step);
}

/** Moves a number toward another by at most `step`. */
export function approach(from: number, to: number, step: number): number {
  const d = to - from;
  return Math.abs(d) <= step ? to : from + Math.sign(d) * step;
}

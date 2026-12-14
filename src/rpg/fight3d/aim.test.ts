import { describe, expect, test } from 'bun:test';
import { approach, barrelDir, tipFor, turnToward, wrap } from './aim';

/** Distance from point P to the line through M along unit D (all [x, y, z]). */
function lineMiss(M: number[], D: number[], P: number[]): number {
  const v = [P[0] - M[0], P[1] - M[1], P[2] - M[2]];
  const along = v[0] * D[0] + v[1] * D[1] + v[2] * D[2];
  return Math.hypot(v[0] - D[0] * along, v[1] - D[1] * along, v[2] - D[2] * along);
}

describe('aiming with turn and tip', () => {
  test('the line through a muzzle above the pivot passes through the target', () => {
    const pivot = [3, 0.33, 4];
    for (const [H, fwd] of [[0.1, 0.3], [0.05, 0.45], [0, 0.2], [0.14, 0.1]]) {
      for (const [tx, ty, tz] of [[5, 0.2, 4], [3.5, 0.1, 6.5], [0.2, 0.4, 1.1], [3.9, 0.15, 4.2]]) {
        const a = Math.atan2(tz - pivot[2], tx - pivot[0]);
        const d = Math.hypot(tx - pivot[0], tz - pivot[2]), h = ty - pivot[1];
        const p = tipFor(H, d, h);
        const D = barrelDir(a, p);
        // the muzzle in the head's frame (0, H, fwd): tipped about the head's side axis, then turned to the angle
        const up = [Math.cos(a) * Math.sin(p), Math.cos(p), Math.sin(a) * Math.sin(p)];
        const M = [pivot[0] + up[0] * H + D[0] * fwd, pivot[1] + up[1] * H + D[1] * fwd, pivot[2] + up[2] * H + D[2] * fwd];
        expect(lineMiss(M, D, [tx, ty, tz])).toBeLessThan(1e-9);
      }
    }
  });
  test('a level barrel for a target at the muzzle height far away', () => {
    expect(Math.abs(tipFor(0.1, 1000, 0.1))).toBeLessThan(1e-3);
  });
  test('turning takes the short way and stops on the angle', () => {
    expect(turnToward(3, -3, 0.1)).toBeCloseTo(wrap(3.1), 9);
    expect(turnToward(0, 0.2, 0.5)).toBe(0.2);
    expect(approach(0, 1, 0.25)).toBe(0.25);
  });
});

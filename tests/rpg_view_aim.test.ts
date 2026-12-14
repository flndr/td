// The barrels on the board (src/rpg/view/aim.ts): the head drawn as the nearest of 16 facings turned in the ground
// plane onto the aim, its muzzles through the same matrix, and the head aimed so that the line from its muzzles runs
// through the shot's aim point. Checked with a made-up look whose 16 facings come from a 3D gun seen as the art's
// camera sees it (50 degrees above the ground): the turned facing must match the gun drawn at the angle itself.
import { describe, expect, test } from 'bun:test';
import { aimAt, AimStats, MAX_BARRELS, SIN_E, setHead, wrapAngle, type Head } from '../src/rpg/view/aim';
import type { TowerLook } from '../src/rpg/view/towers';

const TAU = Math.PI * 2;
const S = 100; // device px a tile
const LEN = 0.8, SIDE = 0.05, H = 0.35; // barrel length, the barrels' half spacing, the muzzles' height (tiles)

/** A gun pointing along the screen direction a: its muzzles (screen, height included) and the ground beneath. */
function gun(a: number): { ms: [number, number][]; gs: [number, number][] } {
  const th = Math.atan2(Math.sin(a) / SIN_E, Math.cos(a)); // the ground direction the screen direction a shows
  const ms: [number, number][] = [], gs: [number, number][] = [];
  for (const side of [-1, 1]) {
    const gx = LEN * Math.cos(th) - side * SIDE * Math.sin(th), gy = LEN * Math.sin(th) + side * SIDE * Math.cos(th);
    gs.push([gx * S, gy * SIN_E * S]);
    ms.push([gx * S, (gy * SIN_E - H) * S]);
  }
  return { ms, gs };
}

function look(): TowerLook {
  const muzzles: (readonly [number, number])[][] = [], grounds: (readonly [number, number])[][] = [];
  for (let f = 0; f < 16; f++) { const g = gun((f / 16) * TAU); muzzles.push(g.ms); grounds.push(g.gs); }
  return { art: true, base: null, heads: [], hw: null, shadows: [], muzzles, grounds, tops: new Array(16).fill(0) };
}

function head(): Head {
  return { ang: 0, f: 0, m0: 1, m1: 0, m2: 0, m3: 1, turned: false, turn: 0, hp: 0, nb: 0, mxs: new Float64Array(MAX_BARRELS), mys: new Float64Array(MAX_BARRELS), gys: new Float64Array(MAX_BARRELS), cx: 0, cy: 0, cz: 0 };
}

describe('the barrel turned onto its angle', () => {
  test('the turned facing points exactly along the angle, and its muzzles are where the gun drawn at that angle has them', () => {
    const L = look(), v = head();
    for (let k = 0; k < 160; k++) {
      const a = -Math.PI + (k + 0.37) * (TAU / 160);
      setHead(v, L, S, a, true);
      const af = (v.f / 16) * TAU;
      // the facing's own direction through the matrix
      const dx = v.m0 * Math.cos(af) + v.m2 * Math.sin(af), dy = v.m1 * Math.cos(af) + v.m3 * Math.sin(af);
      expect(Math.abs(wrapAngle(Math.atan2(dy, dx) - a))).toBeLessThan(1e-9);
      // never turned by more than half a step between facings (in the ground plane: at most about 11.25 degrees
      // seen from above, more where the ground is foreshortened)
      expect(Math.abs(wrapAngle(a - af))).toBeLessThanOrEqual(TAU / 32 + 1e-9);
      // the muzzles (all at the pivot's height here) as the gun drawn at a itself
      const g = gun(a);
      for (let b = 0; b < 2; b++) {
        expect(Math.abs(v.mxs[b] - g.ms[b][0])).toBeLessThan(1e-6);
        expect(Math.abs(v.mys[b] - g.ms[b][1])).toBeLessThan(1e-6);
        expect(Math.abs(v.gys[b] - g.gs[b][1])).toBeLessThan(1e-6);
      }
    }
  });

  test('aimed at a point, the line from the muzzles along the drawn barrel runs through it', () => {
    const L = look(), v = head();
    let worst = 0;
    for (let k = 0; k < 400; k++) {
      const a = (k * 0.7) % TAU, d = 1.5 + (k % 9) * 0.5, az = 0.15 + (k % 5) * 0.05;
      const ax = 3 + Math.cos(a) * d, ay = 4 + Math.sin(a) * d;
      expect(aimAt(v, L, S, 3, 4, ax, ay, az)).toBe(true);
      const ex = ax - (3 + v.cx), ey = (ay - az) - (4 + v.cy - v.cz);
      worst = Math.max(worst, Math.abs(wrapAngle(Math.atan2(ey, ex) - v.ang)));
    }
    expect((worst * 180) / Math.PI).toBeLessThan(0.01);
  });

  test('a point under or behind the muzzles is refused (the head then points along the ground); one just ahead is not', () => {
    const L = look(), v = head();
    expect(aimAt(v, L, S, 3, 4, 3.5, 4.1, 0.2)).toBe(false);
    expect(aimAt(v, L, S, 3, 4, 3.2, 3.9, 0.35)).toBe(false);
    expect(aimAt(v, L, S, 3, 4, 4.1, 4, 0.35)).toBe(true);
    const ex = 4.1 - (3 + v.cx), ey = (4 - 0.35) - (4 + v.cy - v.cz);
    expect(Math.abs(wrapAngle(Math.atan2(ey, ex) - v.ang))).toBeLessThan(1e-4);
  });

  test('the measurement: worst and mean since the last call, by look', () => {
    const st = new AimStats();
    st.add(0, 0, 0, 100, 0, 'a');
    st.add(0, 0, 0, 100, 100, 'b');
    st.add(0, 0, 0, 0.1, 0.1, 'c'); // too short to tell: skipped
    const r = st.take();
    expect(r.n).toBe(2);
    expect(r.worst).toBe(45);
    expect(r.mean).toBe(22.5);
    expect(r.byLook.b.worst).toBe(45);
    expect(st.take().n).toBe(0);
  });
});

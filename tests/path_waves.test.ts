import { describe, expect, test } from 'bun:test';
import { buildPath } from '../src/path';
import { COLS, ROWS, ENEMIES, MAX_PER_WAVE, WAVE_DUR, WAYPOINTS, makeWave, xpNeed, hpScale, goldScale } from '../src/config';
import type { PathPoint } from '../src/types';

describe('lane', () => {
  const p = buildPath();

  test('samples are evenly spaced and move forward', () => {
    expect(p.n).toBeGreaterThan(100);
    expect(p.len).toBeCloseTo((p.n - 1) * 0.05, 5);
    for (let i = 1; i < p.n; i++) {
      const step = Math.hypot(p.px[i] - p.px[i - 1], p.py[i] - p.py[i - 1]);
      expect(step).toBeGreaterThan(0.03);
      expect(step).toBeLessThan(0.0501);
    }
  });

  test('enters at the top, exits at the bottom, stays inside the board in between', () => {
    expect(p.py[0]).toBeLessThan(0);
    expect(p.py[p.n - 1]).toBeGreaterThan(ROWS);
    for (let i = 0; i < p.n; i++) {
      expect(p.px[i]).toBeGreaterThanOrEqual(0);
      expect(p.px[i]).toBeLessThan(COLS);
    }
  });

  test('blocked tiles are exactly the tiles the waypoint segments cross', () => {
    const want = new Set<number>();
    for (let i = 0; i < WAYPOINTS.length - 1; i++) {
      const [c0, r0] = WAYPOINTS[i];
      const [c1, r1] = WAYPOINTS[i + 1];
      const n = 200;
      for (let k = 0; k <= n; k++) {
        const c = Math.floor(c0 + ((c1 - c0) * k) / n + 0.5);
        const r = Math.floor(r0 + ((r1 - r0) * k) / n + 0.5);
        if (c >= 0 && c < COLS && r >= 0 && r < ROWS) want.add(r * COLS + c);
      }
    }
    const got = new Set<number>();
    for (let i = 0; i < COLS * ROWS; i++) if (p.blocked[i]) got.add(i);
    expect([...got].sort((a, b) => a - b)).toEqual([...want].sort((a, b) => a - b));
  });

  test('an enemy body at the widest lane offset stays on lane tiles', () => {
    const out: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
    for (const r of [0.085, 0.13, 0.24]) {
      const off = 0.4 - r;
      for (const s of [-off, off]) {
        for (let d = 0; d < p.len; d += 0.05) {
          p.at(d, s, out);
          if (out.y < 0.3 || out.y > ROWS - 0.3) continue;
          // the body's centre is always on a lane tile
          const ti = Math.floor(out.y) * COLS + Math.floor(out.x);
          expect(p.blocked[ti]).toBe(1);
        }
      }
    }
  });

  test('at() returns a unit heading', () => {
    const out: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
    for (let d = 0; d < p.len; d += 1.3) {
      p.at(d, 0, out);
      expect(Math.hypot(out.hx, out.hy)).toBeCloseTo(1, 2);
    }
  });
});

describe('waves', () => {
  test('makeWave is deterministic', () => {
    for (const w of [1, 7, 10, 25, 99, 150]) expect(makeWave(w)).toEqual(makeWave(w));
  });

  test('sane recipes for waves 1-200', () => {
    for (let w = 1; w <= 200; w++) {
      const d = makeWave(w);
      expect(d.w).toBe(w);
      expect(d.boss).toBe(w % 10 === 0);
      const bosses = d.spawns.filter((s) => s.type === 'boss').length;
      expect(bosses > 0).toBe(d.boss);
      expect(d.spawns.length).toBeGreaterThan(0);
      expect(d.spawns.length - bosses).toBeLessThanOrEqual(MAX_PER_WAVE + 3);
      expect(d.dur).toBeGreaterThanOrEqual(WAVE_DUR.base);
      expect(d.dur).toBeLessThanOrEqual(18);
      expect(d.hpMul).toBeGreaterThanOrEqual(1);
      expect(Number.isFinite(d.gold) && d.gold > 0).toBe(true);
      for (let i = 1; i < d.spawns.length; i++) expect(d.spawns[i].t).toBeGreaterThanOrEqual(d.spawns[i - 1].t);
      const total = d.groups.reduce((a, g) => a + g.count, 0);
      expect(total).toBe(d.spawns.length);
      for (const g of d.groups) expect(ENEMIES[g.type]).toBeDefined();
    }
  });

  test('wave 1 is already a stream of 30+ enemies', () => {
    expect(makeWave(1).spawns.length).toBeGreaterThanOrEqual(30);
  });

  test('waves get bigger and tougher', () => {
    expect(makeWave(30).spawns.length).toBeGreaterThan(makeWave(3).spawns.length);
    expect(hpScale(50)).toBeGreaterThan(hpScale(20) * 10);
    expect(goldScale(50)).toBeGreaterThan(goldScale(1));
    expect(xpNeed(10)).toBeGreaterThan(xpNeed(1));
  });
});

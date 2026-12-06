import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { FREEZE_IMMUNE, FREEZE_TIME, HARD_CAP, MAX_SLOW, MAX_ZONES, fmt } from '../src/config';
import type { Enemy, TowerId } from '../src/types';
import { dummy, givePerk, rich, run } from './helpers';

/** The playtest's degenerate late game: 40 upgraded towers incl. Snare, Deep Freeze stacked, wave 125+. */
function degenerate(startWave: number, lives: number): Game {
  const g = new Game({ seed: 7 });
  const w = g as unknown as { gold: number; lives: number; wave: number };
  w.gold = 1e7;
  const types: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'shooter', 'bombard', 'storm', 'marksman', 'plague', 'treasury'];
  let k = 0;
  for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) {
    if (!g.canBuild(c, r) || g.towers.length >= 40) continue;
    let near = false;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < 10 && rr < 14 && g.path.blocked[rr * 10 + cc]) near = true;
    }
    if (near) g.build(types[k++ % types.length], c, r);
  }
  w.gold = 1e9;
  for (const t of g.towers) for (const tr of [1, 2, 0] as const) g.upgrade(t, tr, tr === 0 ? 60 : Infinity);
  givePerk(g, 'snare', 8); // freeze chance 48%
  givePerk(g, 'rate', 10);
  w.wave = startWave;
  w.lives = lives;
  return g;
}

describe('the run always moves towards an end', () => {
  test('degenerate freeze build at the live cap: waves advance or the run ends in bounded time', () => {
    for (const lives of [20, 1e6]) {
      const g = degenerate(125, lives);
      g.start();
      const w0 = g.wave;
      let maxZones = 0;
      let sawCap = false;
      for (let s = 0; s < 240 * 60 && !g.over && g.wave < w0 + 3; s++) {
        g.step(1 / 60);
        if (g.enemies.length >= HARD_CAP) sawCap = true;
        if (g.zones.length > maxZones) maxZones = g.zones.length;
      }
      expect(sawCap).toBe(true);
      expect(g.over || g.wave >= w0 + 3).toBe(true);
      if (lives === 20) expect(g.over).toBe(true);
      expect(maxZones).toBeLessThanOrEqual(MAX_ZONES);
    }
  }, 60000);

  test('a capped pile of Menders and Wardens that nothing can kill still walks out', () => {
    const g = rich();
    for (const [c, r] of [[2, 3], [5, 3], [2, 6], [5, 6]]) g.build('snare', c, r);
    givePerk(g, 'snare', 8);
    for (let i = 0; i < HARD_CAP; i++) {
      const e = g.spawnAt(i % 2 ? 'healer' : 'shield', 2 + (i % 40) * 0.2, 0, 200);
      e.hp = e.maxHp = 1e30; // immortal
    }
    (g as unknown as { lives: number }).lives = 1e6;
    g.start();
    run(g, 200);
    expect(g.stats.leaked).toBeGreaterThan(HARD_CAP / 2);
    expect(g.wave).toBeGreaterThan(1);
  });
});

describe('crowd control limits', () => {
  test('a thawed enemy cannot be refrozen at once, so it is never held still for good', () => {
    const g = rich();
    givePerk(g, 'snare', 8);
    const t = g.build('snare', 4, 3)!;
    g.upgrade(t, 1, Infinity);
    givePerk(g, 'rate', 20);
    const e: Enemy = dummy(g, 'mite', 4.5, 2.5, 0, 200);
    e.speed = 1e-9; // stays in range, never leaves
    let frozenSteps = 0, streak = 0, longest = 0;
    const N = 60 * 60;
    for (let i = 0; i < N; i++) {
      g.step(1 / 60);
      if (g.time < e.frozenUntil) { frozenSteps++; streak++; longest = Math.max(longest, streak); } else streak = 0;
    }
    expect(frozenSteps).toBeGreaterThan(0);
    expect(longest / 60).toBeLessThanOrEqual(FREEZE_TIME + 0.05);
    expect(frozenSteps / N).toBeLessThanOrEqual(FREEZE_TIME / (FREEZE_TIME + FREEZE_IMMUNE) + 0.02);
  });

  test('every slow source combined still leaves 15% speed', () => {
    const g = rich();
    givePerk(g, 'snare', 8);
    for (const [c, r] of [[4, 3], [3, 3], [5, 3]]) {
      const t = g.build('snare', c, r)!;
      g.upgrade(t, 2, Infinity);
    }
    const b = g.build('rally', 4, 4)!;
    g.upgrade(b, 0, 30);
    for (const t of g.towers) if (t.type === 'snare') expect(t.s.slow).toBeLessThanOrEqual(MAX_SLOW);
    const e = dummy(g, 'mite', 4.5, 2.5, 0, 200);
    e.speed = 1;
    const x = g as unknown as { speedOf(e: Enemy): number };
    let min = Infinity;
    for (let i = 0; i < 600; i++) { g.step(1 / 60); if (g.time >= e.frozenUntil) min = Math.min(min, x.speedOf(e)); }
    expect(min).toBeGreaterThanOrEqual(1 - MAX_SLOW - 1e-9);
  });

  test('Plague globs landing on a pool refresh it instead of stacking pools', () => {
    const g = rich();
    for (const [c, r] of [[3, 3], [4, 3], [5, 3], [3, 1], [4, 1], [5, 1]]) {
      const t = g.build('plague', c, r)!;
      g.upgrade(t, 1, Infinity);
    }
    givePerk(g, 'rate', 20);
    dummy(g, 'mite', 4.5, 2.5, 0, 200);
    let max = 0;
    for (let i = 0; i < 600; i++) { g.step(1 / 60); max = Math.max(max, g.zones.length); }
    expect(max).toBeGreaterThan(0);
    expect(max).toBeLessThanOrEqual(2);
  });
});

describe('fmt', () => {
  test('suffixes, then compact scientific past the last one', () => {
    expect(fmt(0)).toBe('0');
    expect(fmt(9999)).toBe('9,999');
    expect(fmt(12345)).toBe('12.3K');
    expect(fmt(2.5e6)).toBe('2.50M');
    expect(fmt(999e18)).toBe('999Qi');
    expect(fmt(5.7705785248e29)).toBe('5.77e29');
    expect(fmt(1e21)).toBe('1.00e21');
    expect(fmt(-12345)).toBe('-12.3K');
    expect(fmt(Infinity)).toBe('∞');
    for (let e = 0; e < 300; e += 7) expect(fmt(10 ** e).length).toBeLessThanOrEqual(8);
  });
});

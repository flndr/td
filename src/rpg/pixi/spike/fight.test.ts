// The spike's fight driver: the same start every time, and the copies for "twice / three times" beside the living
// enemies without touching the fight.
import { expect, test } from 'bun:test';
import { createLateFight, Crowd } from './fight';

test('the late fight starts the same way every time, with the lane full', () => {
  const a = createLateFight(), b = createLateFight();
  expect(a.placed).toBe(24);
  expect(a.fight.wave).toBe(b.fight.wave);
  expect(a.alive).toBe(b.alive);
  expect(a.alive).toBeGreaterThan(20);
  for (let i = 0; i < 30; i++) { a.step(1 / 60); b.step(1 / 60); }
  expect(a.fight.enemies.map((e) => [e.id, e.x])).toEqual(b.fight.enemies.map((e) => [e.id, e.x]));
});

test('three times the enemies: two copies beside each living one, the fight unchanged', () => {
  const lf = createLateFight();
  const c = new Crowd(lf.fight);
  c.extra = 2;
  c.refresh();
  const living = lf.fight.enemies.filter((e) => e.alive);
  const drawn = c.view.enemies.filter((e) => e.alive);
  expect(drawn.length).toBe(living.length * 3);
  expect(lf.fight.enemies.filter((e) => e.alive).length).toBe(living.length);
  const ids = new Set(drawn.map((e) => e.id));
  expect(ids.size).toBe(drawn.length);
  const e = living[0], k = drawn.find((d) => d.id === e.id + 10_000_000)!;
  expect(Math.hypot(k.x - e.x, k.y - e.y)).toBeCloseTo(0.32, 2);
  expect(c.view.towers).toBe(lf.fight.towers);
});

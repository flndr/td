// Move and swap (fourth pass, lead's ruling): a tower moves to a free tile for 10% of its gold, two towers swap for
// 10% of the cheaper one's gold; a moved tower pauses firing; saves keep the new places.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { MOVE_PAUSE, MOVE_PRICE } from '../src/config';
import { rich, setGold, unlockAll, run } from './helpers';

function free(g: Game, not: [number, number][] = []): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (g.canBuild(c, r) && !not.some(([a, b]) => a === c && b === r)) out.push([c, r]);
  return out;
}

describe('move and swap', () => {
  test('move: price, gold, grid, position, refusal on taken or same tile', () => {
    const g = rich();
    const [a, b, c] = free(g);
    const t = g.build('shooter', a[0], a[1])!;
    g.upgrade(t, 0, 3);
    const o = g.build('bombard', c[0], c[1])!;
    const q = g.moveQuote!(t, b[0], b[1]);
    expect(q.ok).toBe(true);
    expect(q.cost).toBe(Math.ceil(t.spent * MOVE_PRICE));
    expect(g.moveQuote!(t, a[0], a[1]).ok).toBe(false);          // same tile
    expect(g.moveQuote!(t, c[0], c[1]).ok).toBe(false);          // taken
    const gold = g.gold;
    expect(g.moveTower!(t, b[0], b[1])).toBe(true);
    expect(g.gold).toBe(gold - q.cost);
    expect([t.c, t.r]).toEqual(b);
    expect(g.towerAt(b[0], b[1])).toBe(t);
    expect(g.towerAt(a[0], a[1])).toBe(null);
    expect(g.canBuild(a[0], a[1])).toBe(true);
    expect(g.towerAt(c[0], c[1])).toBe(o);
  });

  test('move refused without the gold', () => {
    const g = rich();
    const [a, b] = free(g);
    const t = g.build('bombard', a[0], a[1])!;
    setGold(g, 0);
    const q = g.moveQuote!(t, b[0], b[1]);
    expect(q.ok).toBe(true);
    expect(q.afford).toBe(false);
    expect(g.moveTower!(t, b[0], b[1])).toBe(false);
    expect([t.c, t.r]).toEqual(a);
  });

  test('swap: price of the cheaper tower, places exchanged', () => {
    const g = rich();
    unlockAll(g);
    const [a, b] = free(g);
    const s = g.build('shooter', a[0], a[1])!;
    const m = g.build('storm', b[0], b[1])!;
    const q = g.swapQuote!(s, m);
    expect(q.ok).toBe(true);
    expect(q.cost).toBe(Math.ceil(Math.min(s.spent, m.spent) * MOVE_PRICE));
    expect(g.swapQuote!(s, s).ok).toBe(false);
    const gold = g.gold;
    expect(g.swapTowers!(s, m)).toBe(true);
    expect(g.gold).toBe(gold - q.cost);
    expect([s.c, s.r]).toEqual(b);
    expect([m.c, m.r]).toEqual(a);
    expect(g.towerAt(a[0], a[1])).toBe(m);
    expect(g.towerAt(b[0], b[1])).toBe(s);
  });

  test('a moved tower pauses firing, then fires again', () => {
    const g = rich();
    const spots = free(g);
    const t = g.build('shooter', spots[0][0], spots[0][1])!;
    g.start();
    run(g, 3);
    const dest = spots.find(([c, r]) => (c !== t.c || r !== t.r))!;
    g.moveTower!(t, dest[0], dest[1]);
    const d0 = t.dealt;
    run(g, MOVE_PAUSE - 0.2);
    expect(t.dealt).toBe(d0);
    run(g, 20);
    expect(t.dealt).toBeGreaterThan(d0);
  });

  test('a save after a move restores the tower on its new tile', () => {
    const g = rich();
    const [a, b] = free(g);
    const t = g.build('shooter', a[0], a[1])!;
    g.start();
    run(g, 1);
    g.moveTower!(t, b[0], b[1]);
    run(g, 40); // the next wave start takes the snapshot
    const sv = g.snapshot();
    expect(sv).not.toBe(null);
    if (!sv) return;
    const h = Game.fromSave(JSON.parse(JSON.stringify(sv)))!;
    expect(h).not.toBe(null);
    expect(h.towerAt(b[0], b[1])?.type).toBe('shooter');
    expect(h.towerAt(a[0], a[1])).toBe(null);
  });
});

describe('overtime in saved runs', () => {
  test('a tower in overtime (ageUps past 5) is saved and restored with its levels', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    g.upgrade(t, 0, 5);
    expect(g.upgrade(t, 0, 1)).toBe(1);
    expect(g.upgrade(t, 1, 1)).toBe(1);
    expect(t.ageUps).toBe(7);
    g.start();
    run(g, 1);
    const sv = g.snapshot();
    expect(sv).not.toBe(null);
    const h = Game.fromSave(JSON.parse(JSON.stringify(sv)))!;
    const u = h.towerAt(4, 3)!;
    expect(u.ageUps).toBe(7);
    expect(u.lv).toEqual(t.lv);
    expect(h.upgradeQuote(u, 0, 1).surcharge).toBe(8);
  });
});

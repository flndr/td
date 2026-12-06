import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { COPY_COST_GROWTH, LIVES_PER_META, SELL_REFUND, START_GOLD, START_LIVES, TOWERS } from '../src/config';
import { advanceTo, recorder, rich, setGold } from './helpers';

describe('start values', () => {
  test('gold and lives with and without meta', () => {
    const a = new Game({});
    expect(a.gold).toBe(START_GOLD);
    expect(a.lives).toBe(START_LIVES);
    expect(a.maxLives).toBe(START_LIVES);
    const b = new Game({ meta: { start: 3, lives: 4 } });
    expect(b.gold).toBe(START_GOLD + 180);
    expect(b.lives).toBe(START_LIVES + 4 * LIVES_PER_META);
    expect(b.maxLives).toBe(START_LIVES + 4 * LIVES_PER_META);
    expect(a.started).toBe(false);
    expect(a.nextWaveIn).toBe(Infinity);
  });
});

describe('building', () => {
  test('cost grows per copy of the same type only', () => {
    const g = rich();
    expect(g.cost('shooter')).toBe(TOWERS.shooter.cost);
    g.build('shooter', 4, 3);
    expect(g.cost('shooter')).toBe(Math.round(TOWERS.shooter.cost * COPY_COST_GROWTH));
    g.build('shooter', 5, 3);
    expect(g.cost('shooter')).toBe(Math.round(TOWERS.shooter.cost * COPY_COST_GROWTH ** 2));
    expect(g.cost('bombard')).toBe(TOWERS.bombard.cost);
  });

  test('build deducts gold; refuses lane, occupied, off-board and unaffordable tiles', () => {
    const g = new Game({ seed: 1 });
    const before = g.gold;
    const t = g.build('shooter', 4, 3);
    expect(t).not.toBeNull();
    expect(g.gold).toBe(before - TOWERS.shooter.cost);
    expect(t!.spent).toBe(TOWERS.shooter.cost);
    expect(g.towerAt(4, 3)).toBe(t);
    expect(g.build('shooter', 4, 3)).toBeNull(); // occupied
    expect(g.canBuild(4, 2)).toBe(false); // lane
    expect(g.build('shooter', 4, 2)).toBeNull();
    expect(g.build('shooter', -1, 0)).toBeNull();
    expect(g.build('shooter', 10, 0)).toBeNull();
    setGold(g, 10);
    expect(g.build('bombard', 5, 3)).toBeNull();
    expect(g.gold).toBe(10);
  });

  test('place event goes to fx', () => {
    const r = recorder();
    const g = rich({ fx: r.fx });
    g.build('snare', 4, 3);
    expect(r.calls.ev_place).toBe(1);
  });
});

describe('upgrades', () => {
  const lvCost = (base: number, growth: number, L: number) => Math.round(base * growth ** L);

  test('x1 price and arithmetic', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    const tr = TOWERS.shooter.tracks[0];
    const q = g.upgradeQuote(t, 0, 1);
    expect(q).toMatchObject({ levels: 1, cost: lvCost(tr.cost, tr.growth, 0), maxed: false });
    const gold = g.gold;
    expect(g.upgrade(t, 0, 1)).toBe(1);
    expect(t.lv).toEqual([1, 0, 0]);
    expect(g.gold).toBe(gold - q.cost);
    expect(t.spent).toBe(TOWERS.shooter.cost + q.cost);
    expect(g.upgradeQuote(t, 0, 1).cost).toBe(lvCost(tr.cost, tr.growth, 1));
  });

  test('x10 stops at the age step (five per age); Max buys as many as gold allows', () => {
    const g = rich();
    const t = g.build('bombard', 4, 3)!;
    const tr = TOWERS.bombard.tracks[0];
    let sum = 0;
    for (let L = 0; L < 5; L++) sum += lvCost(tr.cost, tr.growth, L);
    expect(g.upgradeQuote(t, 0, 10)).toMatchObject({ levels: 5, cost: sum, maxed: false, needAdvance: false, leftInAge: 5 });
    // Max with limited gold
    setGold(g, lvCost(tr.cost, tr.growth, 0) + lvCost(tr.cost, tr.growth, 1) + 1);
    const q = g.upgradeQuote(t, 0, Infinity);
    expect(q.levels).toBe(2);
    expect(g.upgrade(t, 0, Infinity)).toBe(2);
    expect(g.gold).toBe(1);
    // nothing affordable: levels 0, cost of ONE level
    const q0 = g.upgradeQuote(t, 0, 10);
    expect(q0).toMatchObject({ levels: 0, cost: lvCost(tr.cost, tr.growth, 2), maxed: false, leftInAge: 3 });
    expect(g.upgrade(t, 0, 10)).toBe(0);
    expect(t.lv[0]).toBe(2);
  });

  test('x10 partially affordable buys what it can', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    const tr = TOWERS.shooter.tracks[1];
    setGold(g, lvCost(tr.cost, tr.growth, 0) + lvCost(tr.cost, tr.growth, 1) + lvCost(tr.cost, tr.growth, 2));
    expect(g.upgrade(t, 1, 10)).toBe(3);
  });

  test('track.max bounds Max and reports maxed (Future form: no age limit)', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    advanceTo(g, t);
    const max = TOWERS.shooter.tracks[1].max;
    expect(g.upgrade(t, 1, Infinity)).toBe(max);
    expect(t.lv[1]).toBe(max);
    expect(g.upgradeQuote(t, 1, 1)).toMatchObject({ levels: 0, cost: 0, maxed: true, needAdvance: false });
    expect(g.upgrade(t, 1, 1)).toBe(0);
  });

  test('sell refunds a share of everything spent and frees the tile', () => {
    const r = recorder();
    const g = rich({ fx: r.fx });
    const c0 = g.cost('storm');
    const t = g.build('storm', 4, 3)!;
    g.upgrade(t, 0, 3);
    const spent = t.spent;
    const gold = g.gold;
    expect(g.sellValue(t)).toBe(Math.floor(spent * SELL_REFUND));
    expect(g.sell(t)).toBe(Math.floor(spent * SELL_REFUND));
    expect(g.gold).toBe(gold + Math.floor(spent * SELL_REFUND));
    expect(g.towerAt(4, 3)).toBeNull();
    expect(g.towers.length).toBe(0);
    expect(g.cost('storm')).toBe(c0);
    expect(r.calls.ev_sell).toBe(1);
    expect(g.sell(t)).toBe(0);
  });
});

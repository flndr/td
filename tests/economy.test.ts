import { describe, expect, test } from 'bun:test';
import { Game, tierOf } from '../src/game';
import { COPY_COST_GROWTH, SELL_REFUND, START_GOLD, START_LIVES, TIER_AT, TIER_BONUS, TOWERS } from '../src/config';
import { recorder, rich, setGold } from './helpers';

describe('start values', () => {
  test('gold and lives with and without meta', () => {
    const a = new Game({});
    expect(a.gold).toBe(START_GOLD);
    expect(a.lives).toBe(START_LIVES);
    expect(a.maxLives).toBe(START_LIVES);
    const b = new Game({ meta: { start: 3, lives: 4 } });
    expect(b.gold).toBe(START_GOLD + 180);
    expect(b.lives).toBe(START_LIVES + 8);
    expect(b.maxLives).toBe(START_LIVES + 8);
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

  test('x10 sums ten levels; Max buys as many as gold allows', () => {
    const g = rich();
    const t = g.build('bombard', 4, 3)!;
    const tr = TOWERS.bombard.tracks[0];
    let sum = 0;
    for (let L = 0; L < 10; L++) sum += lvCost(tr.cost, tr.growth, L);
    expect(g.upgradeQuote(t, 0, 10)).toMatchObject({ levels: 10, cost: sum, maxed: false });
    // Max with limited gold
    setGold(g, lvCost(tr.cost, tr.growth, 0) + lvCost(tr.cost, tr.growth, 1) + 1);
    const q = g.upgradeQuote(t, 0, Infinity);
    expect(q.levels).toBe(2);
    expect(g.upgrade(t, 0, Infinity)).toBe(2);
    expect(g.gold).toBe(1);
    // nothing affordable: levels 0, cost of ONE level
    const q0 = g.upgradeQuote(t, 0, 10);
    expect(q0).toMatchObject({ levels: 0, cost: lvCost(tr.cost, tr.growth, 2), maxed: false });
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

  test('track.max bounds Max and reports maxed', () => {
    const g = rich();
    const t = g.build('shooter', 4, 3)!;
    const max = TOWERS.shooter.tracks[1].max;
    expect(g.upgrade(t, 1, Infinity)).toBe(max);
    expect(t.lv[1]).toBe(max);
    expect(g.upgradeQuote(t, 1, 1)).toMatchObject({ levels: 0, cost: 0, maxed: true });
    expect(g.upgrade(t, 1, 1)).toBe(0);
  });

  test('sell refunds a share of everything spent and frees the tile', () => {
    const r = recorder();
    const g = rich({ fx: r.fx });
    const t = g.build('storm', 4, 3)!;
    g.upgrade(t, 0, 3);
    const spent = t.spent;
    const gold = g.gold;
    expect(g.sellValue(t)).toBe(Math.floor(spent * SELL_REFUND));
    expect(g.sell(t)).toBe(Math.floor(spent * SELL_REFUND));
    expect(g.gold).toBe(gold + Math.floor(spent * SELL_REFUND));
    expect(g.towerAt(4, 3)).toBeNull();
    expect(g.towers.length).toBe(0);
    expect(g.cost('storm')).toBe(TOWERS.storm.cost);
    expect(r.calls.ev_sell).toBe(1);
    expect(g.sell(t)).toBe(0);
  });
});

describe('tiers', () => {
  test('thresholds', () => {
    expect(tierOf(0)).toBe(0);
    expect(tierOf(TIER_AT[0] - 1)).toBe(0);
    expect(tierOf(TIER_AT[0])).toBe(1);
    expect(tierOf(TIER_AT[1])).toBe(2);
    expect(tierOf(TIER_AT[TIER_AT.length - 1])).toBe(TIER_AT.length);
    expect(tierOf(10000)).toBe(TIER_AT.length);
  });

  test('tier-up fires events, sound, text and adds damage', () => {
    const r = recorder();
    const g = rich({ fx: r.fx, sfx: r.sfx });
    const t = g.build('marksman', 4, 3)!;
    g.upgrade(t, 1, TIER_AT[0] - 1);
    expect(t.tier).toBe(0);
    const dmg0 = t.s.dmg;
    g.time = 12; // only to check tierAt
    g.upgrade(t, 2, 1);
    expect(t.tier).toBe(1);
    expect(t.tierAt).toBe(12);
    expect(r.calls.ev_tier).toBe(1);
    expect(r.sounds).toContain('evolve');
    expect(r.texts.some((x) => x.str === 'MK II' && x.kind === 'info')).toBe(true);
    expect(t.s.dmg / dmg0).toBeCloseTo(1 + TIER_BONUS, 5);
  });

  test('Rally tiers raise boost strength, Treasury tiers raise income', () => {
    const g = rich();
    const b = g.build('rally', 4, 3)!;
    const m = g.build('treasury', 0, 13)!;
    const bd = b.s.buffDmg, inc = m.s.income;
    g.upgrade(b, 2, 6); g.upgrade(m, 2, 6);
    expect(b.tier).toBe(1); expect(m.tier).toBe(1);
    expect(b.s.buffDmg).toBeCloseTo(bd * (1 + TIER_BONUS), 6);
    expect(m.s.income).toBeCloseTo(inc * (1 + TIER_BONUS), 6);
  });
});

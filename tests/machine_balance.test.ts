// Machine balance: what holds whatever the masteries become (concept/docs/MACHINE_BALANCE.md has the targets,
// the last tables and how to run the bots; scripts/mbots.ts makes them).
// The balance work was stopped on 2026-12-06 while the combinations and mastery types are rethought, so the
// guards that pinned how far a bot gets against today's weapons are loose smoke checks here (the bots run,
// nothing crashes) or skipped with their reason. What is checked firmly does not depend on any weapon: the
// tower game's own numbers, the starting gold, the size and pay of the first waves, the empty board, the road.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { MACHINE, START_GOLD, hpScale, goldScale, machineClock, machineHp, machineRoad, makeWave, makeWaveFor } from '../src/config';
import { CLOCK_CLASSIC, CLOCK_MASTERY } from '../src/data/ages';
import { MASTERY_RULES } from '../src/mastery/data/rules';
import { MAIN_BOTS, makeBot, runMachine, seedOf, type MRun } from '../scripts/mbots';

const play = (bot: string, seed = 1, maxWave = 200): MRun => runMachine(makeBot(bot, seedOf(seed)), seedOf(seed), { maxWave });
const SLOW = 30000; // ms: a bot run of a dozen waves takes well under a second, the limit is for a busy machine

describe('machine balance: the tower game is untouched', () => {
  test('the classic clock keeps its start, its waves, its health, its gold and its timer', () => {
    expect(machineClock(CLOCK_CLASSIC)).toBe(false);
    expect(machineClock(CLOCK_MASTERY)).toBe(true);
    const g = new Game({ seed: 7 });
    expect(g.gold).toBe(START_GOLD);
    expect(START_GOLD).toBe(320);
    expect([1, 5, 15, 40].map((w) => makeWave(w).spawns.length)).toEqual([63, 201, 650, 285]);
    expect(makeWave(1).gold).toBeCloseTo(63 * 0.2 * goldScale(1), 9);
    (g as unknown as { lives: number }).lives = 1e9;
    g.start();
    for (let i = 0; i < 60 * 3; i++) g.step(1 / 60);
    expect(g.enemies.length).toBeGreaterThan(5);
    // a mite of wave 1: its base health x the tower game's curve x the spread (0.7 to 1.3, an elite x3)
    for (const e of g.enemies) { const k = e.maxHp / (e.def.hp * hpScale(1)) / (e.elite ? 3 : 1); expect(k).toBeGreaterThan(0.69); expect(k).toBeLessThan(1.31); }
    // the timer of the tower game does not wait for the road: with nothing built, wave 2 comes on time
    for (let i = 0; i < 60 * 14 && g.wave < 2; i++) g.step(1 / 60);
    expect(g.wave).toBe(2);
    expect(g.time).toBeLessThan(15);
  });
});

describe('machine balance: the opening', () => {
  test('the starting gold buys a real start: two machines and several levels, or one machine well levelled', () => {
    const two = new Game({ seed: 3, clock: CLOCK_MASTERY });
    expect(two.gold).toBe(MACHINE.startGold);
    const a = two.buildMachine(4, 3)!, b = two.buildMachine(5, 3)!;
    expect(a && b).toBeTruthy();
    let levels = 0;
    for (let i = 0; i < 20; i++) { const m = a.level <= b.level ? a : b; if (two.buyLevel(m, 1) === 0) break; levels++; }
    expect(levels).toBeGreaterThanOrEqual(4);
    const one = new Game({ seed: 3, clock: CLOCK_MASTERY });
    const m = one.buildMachine(4, 3)!;
    one.buyLevel(m, Infinity);
    expect(m.level).toBeGreaterThanOrEqual(6);
  });

  test('the first waves are small, and each pays about a level', () => {
    const sizes = [1, 2, 3, 4, 5].map((w) => makeWaveFor(w, CLOCK_MASTERY).spawns.length);
    expect(sizes[0]).toBeLessThanOrEqual(20);
    expect(sizes.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(110); // an empty board loses about one gate's worth in five waves
    for (let w = 1; w <= 10; w++) {
      const gold = makeWaveFor(w, CLOCK_MASTERY).gold;
      expect(gold).toBeGreaterThan(MASTERY_RULES.levelGold.base);
      expect(gold).toBeLessThan(12 * MASTERY_RULES.levelGold.base);
    }
    // the first waves do not get tougher faster than about a tenth a wave, and a wave-1 mite has a few dozen health
    expect(2 * machineHp(1)).toBeLessThanOrEqual(40);
    for (let w = 2; w <= 15; w++) expect(machineHp(w) / machineHp(w - 1)).toBeLessThan(1.15);
  });

  test('idle: an empty board has more than 90 seconds and does not fall before wave 4', () => {
    const r = play('idle');
    expect(r.over).toBe(true);
    expect(r.wave).toBeGreaterThanOrEqual(4);
    expect(r.time).toBeGreaterThan(90);
  }, SLOW);

  test('the road: the timer waits while the road is crowded, and "send now" still sends', () => {
    expect(machineRoad(40)).toBe(MACHINE.road.min);
    expect(machineRoad(400)).toBe(MACHINE.road.share * 400);
    const g = new Game({ seed: 5, clock: CLOCK_MASTERY });
    (g as unknown as { lives: number }).lives = 1e9;
    g.start();
    // nothing is built: wave 1 and wave 2 are out, the road holds more than the next wave allows, the timer stands
    for (let i = 0; i < 60 * 40; i++) g.step(1 / 60);
    expect(g.wave).toBe(2);
    expect(g.enemies.length).toBeGreaterThan(machineRoad(g.nextWave().spawns.length));
    expect(g.nextWaveIn).toBe(0);
    expect(g.canCall).toBe(true);
    g.callWave();
    expect(g.wave).toBe(3);
    // when the road has emptied (the first waves have walked out), the timer sends again by itself
    for (let i = 0; i < 60 * 120 && g.wave < 4; i++) g.step(1 / 60);
    expect(g.wave).toBeGreaterThanOrEqual(4);
  });
});

describe('machine balance: the bots (smoke)', () => {
  test('every bot plays its first twelve waves through the game\'s own calls and nothing breaks', () => {
    for (const bot of MAIN_BOTS) {
      const r = play(bot, 1, 12);
      expect(r.rows.length).toBeGreaterThan(0);
      expect(Number.isFinite(r.time)).toBe(true);
      for (const row of r.rows) { expect(Number.isFinite(row.gold)).toBe(true); expect(row.gate).toBeGreaterThanOrEqual(0); }
      if (bot === 'idle') continue;
      expect(r.rows[0].machines).toBeGreaterThanOrEqual(1); // the starting gold placed something
      if (bot !== 'passive') expect(r.rows[r.rows.length - 1].bought).toBeGreaterThan(r.rows[0].bought); // and kill gold bought more
    }
    // the same run twice is the same run
    const a = play('casual', 2, 8), b = play('casual', 2, 8);
    expect(b.rows.map((x) => [x.gate, x.gold, x.earned])).toEqual(a.rows.map((x) => [x.gate, x.gold, x.earned]));
  }, SLOW);

  test('a pick is an event: the first item comes in the first waves, and picks do not outrun the waves', () => {
    const r = play('casual', 1, 12);
    expect(r.firstItem).toBeGreaterThan(0);
    expect(r.firstItem).toBeLessThanOrEqual(6);
    const last = r.rows[r.rows.length - 1];
    expect(last.plevel - 1).toBeLessThanOrEqual(last.w); // fewer picks than waves (the tower game's pace gave two in three waves)
  }, SLOW);

  // How far each bot gets was measured on 2026-12-06 (MACHINE_BALANCE.md, "The last tables") against weapons that
  // are being rethought: these are the targets to guard again once the masteries stand.
  test.skip('passive holds past wave 12 and falls before wave 30 (skipped: pins wave reach against weapons that will change)', () => {
    const r = play('passive');
    expect(r.wave).toBeGreaterThanOrEqual(12);
    expect(r.wave).toBeLessThanOrEqual(30);
  });
  test.skip('casual sees the Modern Age and buys a rank II combination (skipped: pins wave reach against weapons that will change)', () => {
    const r = play('casual', 2, 48);
    expect(r.wave).toBeGreaterThanOrEqual(40);
    expect(r.firstRank2).toBeGreaterThan(CLOCK_MASTERY.ageWaves);
  });
  test.skip('careful reaches the Future and its gold always has a use (skipped: pins wave reach against weapons that will change)', () => {
    const r = play('careful', 1, 2 * CLOCK_MASTERY.ageWaves + 2);
    expect(r.wave).toBeGreaterThan(2 * CLOCK_MASTERY.ageWaves);
    expect(r.dry).toBeLessThanOrEqual(2);
  });
  test.skip('greedy: one machine with everything in it is not a trap (skipped: pins wave reach against weapons that will change)', () => {
    const r = play('greedy', 1, 42);
    expect(r.wave).toBeGreaterThanOrEqual(40);
  });
});

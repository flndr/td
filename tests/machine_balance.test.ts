// Machine balance: the bots' targets as loose guards (concept/docs/MACHINE_BALANCE.md has the targets and the
// measured tables; scripts/mbots.ts makes them). These only catch a change that breaks the opening, a first
// run or the tower game's own numbers; the exact figures are the document's.
import { describe, expect, test } from 'bun:test';
import { Game } from '../src/game';
import { MACHINE, START_GOLD, hpScale, goldScale, machineClock, machineHp, machineRoad, makeWave, makeWaveFor } from '../src/config';
import { CLOCK_CLASSIC, CLOCK_MASTERY } from '../src/data/ages';
import { MASTERY_RULES } from '../src/mastery/data/rules';
import { makeBot, runMachine, seedOf, type MRun } from '../scripts/mbots';

const play = (bot: string, seed = 1, maxWave = 200): MRun => runMachine(makeBot(bot, seedOf(seed)), seedOf(seed), { maxWave });

describe('machine balance: the tower game is untouched', () => {
  test('the classic clock keeps its start, its waves, its health and its gold', () => {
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
    // the first waves are small, and each pays about the next level
    const sizes = [1, 2, 3, 4, 5].map((w) => makeWaveFor(w, CLOCK_MASTERY).spawns.length);
    expect(sizes.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(110); // an empty board loses about one gate's worth in five waves
    for (let w = 1; w <= 10; w++) {
      const gold = makeWaveFor(w, CLOCK_MASTERY).gold;
      expect(gold).toBeGreaterThan(MASTERY_RULES.levelGold.base);
      expect(gold).toBeLessThan(12 * MASTERY_RULES.levelGold.base);
    }
    // a mite of wave 1 falls to one hit of any level-1 weapon but the Cryo (Gun 31, Lance 77, Mortar 26, Arc 132)
    expect(2 * machineHp(1) * 1.3).toBeLessThanOrEqual(40);
  });

  test('idle: an empty board has more than 90 seconds and falls no earlier than wave 5', () => {
    const r = play('idle');
    expect(r.over).toBe(true);
    expect(r.wave).toBeGreaterThanOrEqual(5);
    expect(r.wave).toBeLessThanOrEqual(12);
    expect(r.time).toBeGreaterThan(90);
  });

  test('passive: the starting machines alone hold past wave 12, and standing still loses', () => {
    const r = play('passive');
    expect(r.over).toBe(true);
    expect(r.wave).toBeGreaterThanOrEqual(12);
    expect(r.wave).toBeLessThanOrEqual(30);
    expect(r.rows[9].gate).toBeGreaterThanOrEqual(85); // nothing much is lost in the first ten waves
  });

  test('the first ten waves teach: a level every wave or two, the first item by wave 4, a second mastery soon', () => {
    const r = play('casual', 1, 22);
    expect(r.over).toBe(false);
    expect(r.rows[10].gate).toBeGreaterThanOrEqual(90);
    expect(r.firstItem).toBeGreaterThan(0);
    expect(r.firstItem).toBeLessThanOrEqual(4);
    expect(r.bought10).toBeGreaterThanOrEqual(5);
    expect(r.firstSecond).toBeGreaterThan(0);
    expect(r.firstSecond).toBeLessThanOrEqual(14);
    expect(r.firstCombo).toBeGreaterThan(0);
    expect(r.firstCombo).toBeLessThanOrEqual(22);
    // a pick is an event: by wave 20 about one in three waves, and the stash does not pile up
    expect(r.rows[19].plevel - 1).toBeGreaterThanOrEqual(4);
    expect(r.rows[19].plevel - 1).toBeLessThanOrEqual(10);
    expect(r.rows[19].stash).toBeLessThanOrEqual(3);
  });
});

describe('machine balance: a first run', () => {
  test('casual sees the Modern Age and buys a rank II combination', () => {
    const r = play('casual', 2, 48);
    expect(r.wave).toBeGreaterThanOrEqual(40);
    expect(r.firstRank2).toBeGreaterThan(CLOCK_MASTERY.ageWaves);
    expect(r.firstRank2).toBeLessThanOrEqual(48);
  });

  test('careful reaches the Future, and its gold always has a use', () => {
    const r = play('careful', 1, 2 * CLOCK_MASTERY.ageWaves + 2);
    expect(r.wave).toBeGreaterThan(2 * CLOCK_MASTERY.ageWaves);
    expect(r.dry).toBeLessThanOrEqual(2); // never more than two waves without a purchase
    expect(r.firstRank2).toBeGreaterThan(0);
  });

  test('greedy: one machine with everything in it is not a trap', () => {
    const r = play('greedy', 1, 42);
    expect(r.wave).toBeGreaterThanOrEqual(40);
  });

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

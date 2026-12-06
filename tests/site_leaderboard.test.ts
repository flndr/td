// The leaderboard (src/site/shared/leaderboard.ts, runs.ts, Board.tsx helpers): machine-game runs and classic runs
// kept apart, the player's entry following the best machine run with its figures, the one-entry-per-browser rules,
// and the lane names, colours and pair names taken from the mastery data.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { appendRun, isMachineRun, readRuns } from '../src/site/shared/runs';
import {
  BOARD_KEY, LocalLeaderboard, deviceId, deviceRecord, entryFor, isMachineEntry, readMachineProgress, writeName,
} from '../src/site/shared/leaderboard';
import { laneInfo, pairName } from '../src/site/shared/Board';
import { abandonedRunEntry, endedRunEntry } from '../src/ui/runRecord';
import { CLOCK_MASTERY } from '../src/data/ages';
import { MASTERY_RULES } from '../src/mastery/data/rules';
import { FAMILY_ABILITIES } from '../src/data/abilities';
import { PAIRS } from '../src/mastery/data/synergies';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string): void { this.m.set(k, String(v)); }
  removeItem(k: string): void { this.m.delete(k); }
}
const g = globalThis as unknown as { window?: { localStorage: MemStorage }; localStorage?: MemStorage };
let s: MemStorage;
beforeEach(() => { s = new MemStorage(); g.window = { localStorage: s }; g.localStorage = s; });
afterEach(() => { delete g.window; delete g.localStorage; });

const SAVE_KEY = 'age-of-defense.save.v1';
const machineRun = (wave: number, world: number, machines: number, topLevel: number, lanes: ('shooter' | 'storm' | 'snare' | 'bombard')[]) =>
  endedRunEntry({ wave, world, tech: 0, kills: 10, playTime: 60, shards: 1, lost: true, machines, topLevel, lanes });
const classicRun = (wave: number, world: number) => endedRunEntry({ wave, world, tech: 1, kills: 10, playTime: 60, shards: 1, lost: true });

describe('runs: machine and classic', () => {
  test('a run with machine figures is a machine run, one without is classic', () => {
    appendRun(machineRun(40, 4, 3, 12, ['shooter', 'storm']));
    appendRun(classicRun(70, 2));
    appendRun(abandonedRunEntry({ wave: 9, maxWorld: 3, playTime: 30, machines: 0, topLevel: 0 }, 1));
    const runs = readRuns();
    expect(runs.map(isMachineRun)).toEqual([true, false, true]);
  });

  test('the device record keeps the two games apart; the machine best reads bestM from the game save', () => {
    s.setItem(SAVE_KEY, JSON.stringify({ best: 95, bestAge: 3, bestM: 52, bestAgeM: 4, runs: 7 }));
    appendRun(machineRun(40, 4, 3, 12, ['shooter', 'storm']));
    appendRun(classicRun(70, 2));
    expect(readMachineProgress()).toEqual({ best: 52, bestAge: 4 });
    const r = deviceRecord();
    expect(r.machine.best).toBe(52);
    expect(r.machine.bestAge).toBe(4);
    expect(r.machine.runs.length).toBe(1);
    expect(r.classic.best).toBe(95);
    expect(r.classic.runs.map((x) => x.wave)).toEqual([70]);
    expect(r.runsPlayed).toBe(7);
  });

  test('a listed machine run above the saved best counts; the age is never before the machine clock\'s first', () => {
    s.setItem(SAVE_KEY, JSON.stringify({ bestM: 0, bestAgeM: 0 }));
    appendRun(machineRun(61, 0, 2, 9, ['bombard']));
    const r = deviceRecord();
    expect(r.machine.best).toBe(61);
    expect(r.machine.bestAge).toBe(CLOCK_MASTERY.firstAge);
  });
});

describe('the player\'s entry', () => {
  test('follows the best machine run and carries its figures', () => {
    appendRun(machineRun(30, 3, 2, 8, ['snare']));
    appendRun(machineRun(48, 4, 4, 15, ['storm', 'shooter', 'snare']));
    appendRun(classicRun(120, 4));
    const e = entryFor(deviceRecord(), 'dabc12345', 'Ada', 5)!;
    expect(e).toEqual({ id: 'dabc12345', name: 'Ada', wave: 48, age: 4, date: 5, game: 'machine', machines: 4, topLevel: 15, lanes: ['storm', 'shooter', 'snare'] });
  });

  test('without machine runs it is the classic best, marked classic; without any run there is none', () => {
    expect(entryFor(deviceRecord(), 'dabc12345', 'Ada')).toBeNull();
    appendRun(classicRun(33, 1));
    const e = entryFor(deviceRecord(), 'dabc12345', 'Ada')!;
    expect(e.game).toBe('classic');
    expect(isMachineEntry(e)).toBe(false);
    expect(e.wave).toBe(33);
  });

  test('a saved best without a listed run of that wave gives the wave but no figures', () => {
    s.setItem(SAVE_KEY, JSON.stringify({ bestM: 80, bestAgeM: 5 }));
    appendRun(machineRun(40, 4, 3, 12, ['shooter']));
    const e = entryFor(deviceRecord(), 'dabc12345', 'Ada')!;
    expect(e.wave).toBe(80);
    expect(e.machines).toBeUndefined();
    expect(e.lanes).toBeUndefined();
  });
});

describe('the board: one entry per browser, rename, remove, clear', () => {
  test('submit stores the machine figures, a new name renames, remove and clear empty it', async () => {
    const b = new LocalLeaderboard();
    const id = deviceId();
    expect(id).toMatch(/^[a-z0-9]{8,40}$/);
    appendRun(machineRun(48, 4, 4, 15, ['storm', 'shooter']));
    writeName('Ada');
    await b.submit(entryFor(deviceRecord(), id, 'Ada')!);
    await b.submit(entryFor(deviceRecord(), id, 'Grace')!);
    let all = await b.list();
    expect(all.length).toBe(1);
    expect(all[0]).toMatchObject({ id, name: 'Grace', wave: 48, game: 'machine', machines: 4, topLevel: 15, lanes: ['storm', 'shooter'] });
    await b.remove(id);
    expect(await b.list()).toEqual([]);
    await b.submit(entryFor(deviceRecord(), id, 'Ada')!);
    await b.clear();
    expect(await b.list()).toEqual([]);
  });

  test('old entries without a game read as classic; untrusted lanes are cleaned', async () => {
    s.setItem(BOARD_KEY, JSON.stringify([
      { id: 'dold000001', name: 'Old', wave: 70, age: 2, date: 1 },
      { id: 'dnew000001', name: 'New', wave: 20, age: 3, date: 2, game: 'machine', machines: 2, topLevel: 6, lanes: ['storm', 'nope', 'storm', 'gun'] },
    ]));
    const all = await new LocalLeaderboard().list();
    // machine entries rank before classic ones
    expect(all.map((e) => e.name)).toEqual(['New', 'Old']);
    expect(all[0].lanes).toEqual(['storm']);
    expect(isMachineEntry(all[1])).toBe(false);
  });
});

describe('lanes from the mastery data', () => {
  test('name and colour of every lane come from MASTERY_RULES and FAMILY_ABILITIES', () => {
    for (const id of Object.keys(MASTERY_RULES.lanes) as (keyof typeof MASTERY_RULES.lanes)[]) {
      expect(laneInfo(id)).toEqual({ name: MASTERY_RULES.lanes[id].title, colour: FAMILY_ABILITIES[id].roleColour });
    }
  });
  test('the first two lanes give the pair name the data has, in either order', () => {
    const p = PAIRS[0];
    expect(pairName([p.a, p.b])).toBe(p.name);
    expect(pairName([p.b, p.a, 'shooter'])).toBe(p.name);
    expect(pairName([p.a])).toBeNull();
    expect(pairName(undefined)).toBeNull();
  });
});

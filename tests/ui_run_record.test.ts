// UI: the run-list entries the game appends when a run ends (one per run), stored through the site's runs.ts.
import { afterEach, expect, test } from 'bun:test';
import { abandonedRunEntry, endedRunEntry } from '../src/ui/runRecord';
import { appendRun, readRuns } from '../src/site/shared/runs';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string): void { this.m.set(k, String(v)); }
  removeItem(k: string): void { this.m.delete(k); }
}
const g = globalThis as unknown as { window?: { localStorage: MemStorage }; localStorage?: MemStorage };
afterEach(() => { delete g.window; delete g.localStorage; });

test('a lost, a quit and an abandoned run each add exactly one entry with the right fields', () => {
  const s = new MemStorage(); g.window = { localStorage: s }; g.localStorage = s;
  expect(appendRun(endedRunEntry({ wave: 42, world: 1, tech: 2, kills: 900, playTime: 610, shards: 70, lost: true }))).toBe(true);
  expect(appendRun(endedRunEntry({ wave: 12, world: 0, tech: 1, kills: 120, playTime: 95, shards: 7, lost: false }))).toBe(true);
  expect(appendRun(abandonedRunEntry({ wave: 31, maxWorld: 1, playTime: 400 }, 39))).toBe(true);
  const runs = readRuns();
  expect(runs.length).toBe(3);
  expect(runs.map((r) => [r.wave, r.end])).toEqual([[42, 'lost'], [12, 'quit'], [31, 'abandoned']]);
  expect(runs[0]).toMatchObject({ world: 1, tech: 2, kills: 900, playTime: 610, shards: 70 });
  expect(runs[2]).toMatchObject({ world: 1, playTime: 400, shards: 39 });
  expect(runs.every((r) => typeof r.endedAt === 'number')).toBe(true);
});

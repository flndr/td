// src/save.ts: the move from the old storage key, and permanent-upgrade levels clamped to their maximum.
import { afterEach, expect, test } from 'bun:test';
import { load } from '../src/save';
import { META } from '../src/config';

class MemStorage {
  m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string): void { this.m.set(k, String(v)); }
  removeItem(k: string): void { this.m.delete(k); }
}
const g = globalThis as unknown as { window?: { localStorage: MemStorage } };
const withStorage = (s: MemStorage) => { g.window = { localStorage: s }; };
afterEach(() => { delete g.window; });

test('a save under the old key moves to the new one with shards and best wave intact', () => {
  const s = new MemStorage();
  s.setItem('neon-swarm.save.v1', JSON.stringify({ best: 57, shards: 1234, runs: 9, meta: { dmg: 4 }, bestAge: 2 }));
  withStorage(s);
  const d = load();
  expect(d.best).toBe(57);
  expect(d.shards).toBe(1234);
  expect(d.meta.dmg).toBe(4);
  expect(s.getItem('neon-swarm.save.v1')).toBeNull();
  expect(JSON.parse(s.getItem('age-of-defense.save.v1')!).shards).toBe(1234);
});

test('the new key wins when both exist, and the old one is left alone', () => {
  const s = new MemStorage();
  s.setItem('neon-swarm.save.v1', JSON.stringify({ best: 5, shards: 1 }));
  s.setItem('age-of-defense.save.v1', JSON.stringify({ best: 80, shards: 900 }));
  withStorage(s);
  const d = load();
  expect(d.best).toBe(80);
  expect(d.shards).toBe(900);
});

test('permanent-upgrade levels are clamped to their maximum', () => {
  const s = new MemStorage();
  const meta: Record<string, number> = {};
  for (const m of META) meta[m.id] = 999;
  s.setItem('age-of-defense.save.v1', JSON.stringify({ best: 1, shards: 0, meta }));
  withStorage(s);
  const d = load();
  for (const m of META) expect(d.meta[m.id]).toBe(m.max);
});

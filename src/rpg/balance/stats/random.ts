/**
 * Seeded randomness for the framework itself (never for the fight, which has its own seed).
 * mulberry32, like the game: the same seed gives the same sequence everywhere, in Bun and in a browser.
 */
import type { Rng } from './types';

/** A seeded generator. Any number is accepted as a seed; it is reduced to 32 bits. */
export function createRng(seed: number): Rng {
  let s = Math.trunc(seed) | 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(n: number): number {
      if (!(Number.isInteger(n) && n > 0)) throw new RangeError(`Rng.int: n must be a whole number above 0, got ${n}`);
      return Math.floor(next() * n);
    },
    normal(): number {
      const u = 1 - next(); // (0, 1]
      const v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    state: () => s,
  };
}

/**
 * A 32-bit seed derived from any list of strings and numbers (FNV-1a), for example
 * `hashSeed('matrix', 'cannon', 'swarm', 3)`. Stable across machines; use it to give each part of a batch its
 * own independent seed.
 */
export function hashSeed(...parts: readonly (string | number)[]): number {
  let h = 0x811c9dc5;
  const text = parts.map(String).join('\u0000');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A shuffled copy (Fisher and Yates). The input is not changed. */
export function shuffle<T>(items: readonly T[], seed: number): T[] {
  const out = items.slice();
  const rng = createRng(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * `k` different items drawn at random (partial Fisher and Yates), in the order drawn. Throws if k is larger
 * than the number of items. Each subset of size k is equally likely.
 */
export function sampleWithoutReplacement<T>(items: readonly T[], k: number, seed: number): T[] {
  if (!(Number.isInteger(k) && k >= 0)) throw new RangeError(`sampleWithoutReplacement: k must be a whole number, got ${k}`);
  if (k > items.length) throw new RangeError(`sampleWithoutReplacement: asked for ${k} of ${items.length} items`);
  const pool = items.slice();
  const rng = createRng(seed);
  for (let i = 0; i < k; i++) {
    const j = i + rng.int(pool.length - i);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, k);
}

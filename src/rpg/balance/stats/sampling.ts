/**
 * Choosing which builds to simulate when there are too many (owner's brief section 8.5): the exhaustive list
 * for small spaces, pairwise coverage, and Latin-style seeded sampling.
 *
 * A build space is described by `sizes`: the number of options of each choice (factor). A row is one build:
 * one option index per factor. `rowsToValues` turns rows of indices into rows of the options themselves.
 */
import { createRng, shuffle } from './random';
import type { Rng } from './types';

function checkSizes(sizes: readonly number[], where: string): void {
  sizes.forEach((s, i) => {
    if (!(Number.isInteger(s) && s >= 1)) throw new RangeError(`${where}: factor ${i} has ${s} options; each needs a whole number of at least 1`);
  });
}

/** How many builds the full space holds (the product of the sizes; 1 for no factors). */
export function combinationCount(sizes: readonly number[]): number {
  checkSizes(sizes, 'combinationCount');
  return sizes.reduce((p, s) => p * s, 1);
}

/**
 * Every combination, in order (the last factor changes fastest). Throws when the space holds more than `max`
 * builds (default 10000): exhaustive runs only for explicitly small spaces.
 */
export function allCombinations(sizes: readonly number[], max = 10000): number[][] {
  const total = combinationCount(sizes);
  if (total > max) throw new RangeError(`allCombinations: ${total} combinations is more than the limit of ${max}`);
  const rows: number[][] = [];
  const row = sizes.map(() => 0);
  for (let n = 0; n < total; n++) {
    rows.push(row.slice());
    for (let i = sizes.length - 1; i >= 0; i--) {
      if (++row[i] < sizes[i]) break;
      row[i] = 0;
    }
  }
  return rows;
}

/** Rows of option indices turned into rows of the options themselves. */
export function rowsToValues<T>(factors: readonly (readonly T[])[], rows: readonly (readonly number[])[]): T[][] {
  return rows.map((r) => r.map((v, i) => factors[i][v]));
}

/**
 * The pairs of options (factor i option x with factor j option y) that no row covers. Empty means the rows
 * have full pairwise coverage. Each pair is [i, x, j, y] with i < j.
 */
export function uncoveredPairs(sizes: readonly number[], rows: readonly (readonly number[])[]): [number, number, number, number][] {
  checkSizes(sizes, 'uncoveredPairs');
  const out: [number, number, number, number][] = [];
  for (let i = 0; i < sizes.length; i++)
    for (let j = i + 1; j < sizes.length; j++) {
      const seen = new Uint8Array(sizes[i] * sizes[j]);
      for (const r of rows) seen[r[i] * sizes[j] + r[j]] = 1;
      for (let x = 0; x < sizes[i]; x++) for (let y = 0; y < sizes[j]; y++) if (!seen[x * sizes[j] + y]) out.push([i, x, j, y]);
    }
  return out;
}

/**
 * A small set of rows in which every pair of options of two different factors appears at least once (pairwise
 * coverage, section 8.5). Greedy and seeded: each new row starts from an uncovered pair and fills the other
 * factors with the options that cover the most new pairs; `candidates` tries per row (default 16), best kept.
 * Not always the smallest possible set, but close, and the same seed gives the same rows. With one factor,
 * every option once; with none, no rows.
 */
export function pairwiseCoverage(sizes: readonly number[], options: { seed?: number; candidates?: number } = {}): number[][] {
  checkSizes(sizes, 'pairwiseCoverage');
  const k = sizes.length;
  if (k === 0) return [];
  if (k === 1) return Array.from({ length: sizes[0] }, (_, v) => [v]);
  const rng = createRng(options.seed ?? 1);
  const candidates = Math.max(1, options.candidates ?? 16);
  const cov: Uint8Array[][] = [];
  let remaining = 0;
  for (let i = 0; i < k; i++) {
    cov.push([]);
    for (let j = 0; j < k; j++) {
      cov[i].push(j > i ? new Uint8Array(sizes[i] * sizes[j]) : new Uint8Array(0));
      if (j > i) remaining += sizes[i] * sizes[j];
    }
  }
  const isCovered = (i: number, x: number, j: number, y: number) => (i < j ? cov[i][j][x * sizes[j] + y] : cov[j][i][y * sizes[i] + x]) === 1;
  const rows: number[][] = [];
  while (remaining > 0) {
    // the row's starting pair: a random uncovered one
    let target = rng.int(remaining);
    let seedPair: [number, number, number, number] = [0, 0, 1, 0];
    search: for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        const c = cov[i][j];
        for (let p = 0; p < c.length; p++)
          if (!c[p] && target-- === 0) {
            seedPair = [i, Math.floor(p / sizes[j]), j, p % sizes[j]];
            break search;
          }
      }
    let best: number[] | null = null;
    let bestGain = -1;
    for (let c = 0; c < candidates; c++) {
      const row = new Array<number>(k).fill(-1);
      row[seedPair[0]] = seedPair[1];
      row[seedPair[2]] = seedPair[3];
      const order = shuffle(
        Array.from({ length: k }, (_, i) => i).filter((i) => i !== seedPair[0] && i !== seedPair[2]),
        rng.int(0x7fffffff),
      );
      for (const f of order) row[f] = bestOption(f, row, sizes, isCovered, rng);
      const gain = newPairs(row, isCovered);
      if (gain > bestGain) {
        bestGain = gain;
        best = row;
      }
    }
    for (let i = 0; i < k; i++)
      for (let j = i + 1; j < k; j++) {
        const p = best![i] * sizes[j] + best![j];
        if (!cov[i][j][p]) {
          cov[i][j][p] = 1;
          remaining--;
        }
      }
    rows.push(best!);
  }
  return rows;
}

function bestOption(f: number, row: number[], sizes: readonly number[], isCovered: (i: number, x: number, j: number, y: number) => boolean, rng: Rng): number {
  let best = 0;
  let bestGain = -1;
  let ties = 0;
  for (let v = 0; v < sizes[f]; v++) {
    let gain = 0;
    for (let g = 0; g < row.length; g++) if (g !== f && row[g] >= 0 && !isCovered(f, v, g, row[g])) gain++;
    if (gain > bestGain) {
      bestGain = gain;
      best = v;
      ties = 1;
    } else if (gain === bestGain && rng.int(++ties) === 0) best = v;
  }
  return best;
}

function newPairs(row: readonly number[], isCovered: (i: number, x: number, j: number, y: number) => boolean): number {
  let n = 0;
  for (let i = 0; i < row.length; i++) for (let j = i + 1; j < row.length; j++) if (!isCovered(i, row[i], j, row[j])) n++;
  return n;
}

/**
 * `count` rows sampled from the space, Latin style: for each factor, the options are used as evenly as `count`
 * allows (each option count / size times, give or take one; or, with fewer rows than options, evenly spread
 * options with a random offset), and the factors are shuffled independently, all seeded. Better spread than
 * plain random draws. Rows may repeat when `count` is a large share of the whole space.
 */
export function latinSample(sizes: readonly number[], count: number, seed: number): number[][] {
  checkSizes(sizes, 'latinSample');
  if (!(Number.isInteger(count) && count >= 0)) throw new RangeError(`latinSample: count must be a whole number, got ${count}`);
  const rng = createRng(seed);
  const columns = sizes.map((s) => {
    const offset = rng.next();
    const col = Array.from({ length: count }, (_, r) => Math.min(s - 1, Math.floor(((r + offset) * s) / count)));
    return shuffle(col, rng.int(0x7fffffff));
  });
  return Array.from({ length: count }, (_, r) => columns.map((c) => c[r]));
}

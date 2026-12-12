/**
 * A streaming accumulator for big batches: count, mean, variance (Welford), minimum, maximum and sum without
 * keeping every value, and a fixed-size seeded reservoir (Vitter's algorithm R) for the median and percentiles.
 * Exact while the count is at most the reservoir size; estimates after that (marked `approximate`).
 * Accumulators of parallel workers merge (Chan's formula for the moments; the reservoirs are combined by a
 * weighted draw, again an estimate once either has overflowed).
 */
import { createRng } from './random';
import { summaryFrom } from './summary';
import type { Accumulator, AccumulatorOptions, AccumulatorState, SummaryOptions } from './types';

function fromState(st: AccumulatorState): Accumulator {
  let { count, mean, m2, min, max, sum } = st;
  const size = st.reservoirSize;
  let reservoir = st.reservoir.slice();
  const rng = createRng(st.rngState);

  const acc: Accumulator = {
    add(x: number): void {
      if (!Number.isFinite(x)) throw new RangeError(`accumulator: ${x} is not a finite number`);
      count++;
      sum += x;
      const delta = x - mean;
      mean += delta / count;
      m2 += delta * (x - mean);
      min = min === null || x < min ? x : min;
      max = max === null || x > max ? x : max;
      if (reservoir.length < size) reservoir.push(x);
      else {
        const j = rng.int(count);
        if (j < size) reservoir[j] = x;
      }
    },
    addAll(xs: Iterable<number>): void {
      for (const x of xs) acc.add(x);
    },
    merge(other: Accumulator | AccumulatorState): void {
      const o = 'state' in other && typeof other.state === 'function' ? other.state() : (other as AccumulatorState);
      if (o.count === 0) return;
      if (count === 0) {
        count = o.count;
        mean = o.mean;
        m2 = o.m2;
        min = o.min;
        max = o.max;
        sum = o.sum;
        reservoir = o.reservoir.slice(0, size);
        return;
      }
      const n = count + o.count;
      const delta = o.mean - mean;
      const exactA = reservoir.length === count;
      const exactB = o.reservoir.length === o.count;
      if (exactA && exactB && n <= size) reservoir = reservoir.concat(o.reservoir);
      else {
        const a = reservoir.slice();
        const b = o.reservoir.slice();
        const merged: number[] = [];
        const k = Math.min(size, a.length + b.length);
        while (merged.length < k) {
          const fromA = b.length === 0 || (a.length > 0 && rng.next() < count / n);
          const src = fromA ? a : b;
          const j = rng.int(src.length);
          merged.push(src[j]);
          src[j] = src[src.length - 1];
          src.pop();
        }
        reservoir = merged;
      }
      mean += (delta * o.count) / n;
      m2 += o.m2 + (delta * delta * count * o.count) / n;
      count = n;
      sum += o.sum;
      min = o.min !== null && (min === null || o.min < min) ? o.min : min;
      max = o.max !== null && (max === null || o.max > max) ? o.max : max;
    },
    get count() {
      return count;
    },
    summary(options?: SummaryOptions) {
      const sorted = reservoir.slice().sort((x, y) => x - y);
      const s = summaryFrom(sorted, count, count > 0 ? mean : null, count > 1 ? m2 / (count - 1) : null, min, max, sum, options);
      return { ...s, approximate: count > reservoir.length };
    },
    state(): AccumulatorState {
      return { count, mean, m2, min, max, sum, reservoirSize: size, reservoir: reservoir.slice(), rngState: rng.state() };
    },
  };
  return acc;
}

/** A new empty accumulator. Default reservoir 1024 values, seed 1. */
export function createAccumulator(options: AccumulatorOptions = {}): Accumulator {
  const size = options.reservoirSize ?? 1024;
  if (!(Number.isInteger(size) && size >= 1)) throw new RangeError(`createAccumulator: reservoirSize must be a whole number of at least 1, got ${size}`);
  return fromState({ count: 0, mean: 0, m2: 0, min: null, max: null, sum: 0, reservoirSize: size, reservoir: [], rngState: (options.seed ?? 1) | 0 });
}

/** An accumulator that continues from a saved state (for example one sent back by a worker). */
export function accumulatorFromState(state: AccumulatorState): Accumulator {
  return fromState(state);
}

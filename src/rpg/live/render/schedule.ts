// The job runner: work as a list of steps, run in slices that keep to a time budget, with cancelling.
// Pure (the clock and the wait between slices are given), so tests can drive it with a fake clock.
import { LiveRenderError } from './common';
import type { LiveJob, LiveProgress } from './types';

export interface Step {
  /** Steps of one kind cost about the same: the runner uses the last measured time of a kind to decide whether
   *  the next step still fits into the slice. */
  kind: string;
  run(): void | Promise<void>;
}

export interface RunOptions {
  budgetMs: number;
  now(): number;
  /** Waits for the next slice (a display frame, or a macrotask). */
  wait(): Promise<void>;
  /** A reason to stop before the next step (cancelled, context lost, closed), or null to go on. */
  stop(): LiveRenderError | null;
}

export function newProgress(steps = 0): LiveProgress {
  return { steps, done: 0, slices: 0, busyMs: 0, elapsedMs: 0, longestSliceMs: 0, overBudget: 0, firstSliceMs: 0 };
}

/**
 * Runs the steps in slices. In each slice at least one step runs; further steps run while the time used in the
 * slice plus the expected time of the next step (the last measured step of its kind; unknown kinds are expected
 * to take the whole budget) stays within the budget. Between slices it waits with o.wait(). Before every step it
 * asks o.stop(); a reason rejects the run with that error. Steps may add further steps (produce()).
 */
export async function runSteps(first: Step[], o: RunOptions, p: LiveProgress, tick: () => void): Promise<void> {
  const queue = [...first];
  p.steps = queue.length;
  const cost = new Map<string, number>();
  const t0 = o.now();
  let firstSlice = true;
  while (queue.length) {
    await o.wait();
    const s0 = o.now();
    let used = 0;
    let ran = 0;
    while (queue.length) {
      const stop = o.stop();
      if (stop) { p.elapsedMs = o.now() - t0; throw stop; }
      const next = queue[0];
      const expect = cost.get(next.kind) ?? o.budgetMs;
      if (ran > 0 && used + expect > o.budgetMs) break;
      queue.shift();
      const a = o.now();
      try {
        await next.run();
      } catch (e) {
        p.elapsedMs = o.now() - t0;
        if (e instanceof LiveRenderError) throw e;
        throw new LiveRenderError('failed', e instanceof Error ? e.message : String(e));
      }
      const b = o.now();
      cost.set(next.kind, b - a);
      used = b - s0;
      ran++;
      p.done++;
    }
    const slice = o.now() - s0;
    p.slices++;
    p.busyMs += slice;
    if (slice > p.longestSliceMs) p.longestSliceMs = slice;
    if (slice > o.budgetMs) p.overBudget++;
    if (firstSlice) { p.firstSliceMs = slice; firstSlice = false; }
    p.elapsedMs = o.now() - t0;
    tick();
  }
  const stop = o.stop();
  if (stop) throw stop;
}

/** A serial queue of jobs: one runs at a time, in the order asked. */
export class JobQueue {
  private tail: Promise<unknown> = Promise.resolve();
  add<T>(start: () => Promise<T>): Promise<T> {
    const r = this.tail.then(start, start);
    this.tail = r.catch(() => undefined);
    return r;
  }
}

/** Builds a LiveJob around a runner. make(progress, isCancelled) does the work. */
export function makeJob<T>(queue: JobQueue, make: (p: LiveProgress, tick: () => void, cancelled: () => boolean) => Promise<T>, signal?: AbortSignal): LiveJob<T> {
  const progress = newProgress();
  const subs = new Set<(p: LiveProgress) => void>();
  let cancelled = false;
  const tick = (): void => { for (const cb of subs) { try { cb(progress); } catch { /* a listener's error is its own */ } } };
  const cancel = (): void => { cancelled = true; };
  if (signal) { if (signal.aborted) cancelled = true; else signal.addEventListener('abort', cancel, { once: true }); }
  const done = queue.add(() => (cancelled ? Promise.reject(new LiveRenderError('cancelled', 'cancelled before it started')) : make(progress, tick, () => cancelled)));
  done.catch(() => undefined);
  return { done, progress, onProgress(cb) { subs.add(cb); return () => { subs.delete(cb); }; }, cancel };
}

// Batches, the parts that need no processes (owner: RUNNER): the plan (scenarios x seeds x configurations, in a
// fixed order) and the in-order delivery of results that arrive in any order. Running them, in parallel workers and
// through the cache, is io/batch.ts runBatch. Browser-safe (the Balance Lab will run a plan in web workers).
import type { BalanceConfig } from '../config/types';
import type { BalanceScenario } from '../scenario/types';
import type { RunResult } from './types';

/** One run of a batch. */
export interface BatchJob {
  scenario: BalanceScenario;
  seed: number;
  /** null: production (or the scenario's own config, loaded by the caller). */
  config: BalanceConfig | null;
}

/** Every combination, in this order: scenario, then configuration, then seed (seeds innermost, so the runs that are
 *  compared over the same seeds lie together). */
export function planBatch(scenarios: readonly BalanceScenario[], seeds: readonly number[], configs: readonly (BalanceConfig | null)[] = [null]): BatchJob[] {
  const out: BatchJob[] = [];
  for (const scenario of scenarios) for (const config of configs) for (const seed of seeds) out.push({ scenario, seed, config });
  return out;
}

/** Hands results to `deliver` in job order, whatever order they come in; holds only those that came early. */
export class InOrder<T> {
  private next = 0;
  private readonly early = new Map<number, T>();
  constructor(private readonly deliver: (value: T, index: number) => void) {}
  put(index: number, value: T): void {
    this.early.set(index, value);
    while (this.early.has(this.next)) {
      const v = this.early.get(this.next)!;
      this.early.delete(this.next);
      this.deliver(v, this.next++);
    }
  }
  /** Results delivered so far. */
  get delivered(): number { return this.next; }
}

/** What a batch did. `results` only when asked for (collect): big batches stream through onResult instead. */
export interface BatchSummary {
  runs: number;
  /** Results taken from the cache, runs that failed (with the reason), and the wall clock in milliseconds. */
  cached: number;
  failed: { index: number; scenario: string; seed: number; config: string; error: string }[];
  ms: number;
  results?: RunResult[];
}

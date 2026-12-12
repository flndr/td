// runBatch: many runs, in parallel worker processes, through the cache (owner: RUNNER). Results are delivered in the
// plan's order (onResult), identical to a serial run (tests/balance_run.test.ts proves it): every run is the same
// pure function of its scenario, seed and configuration, wherever it runs. Workers are `bun io/worker.ts`
// processes; each applies and restores its job's configuration.
import { join } from 'node:path';
import { configHash, productionConfig } from '../config/apply';
import { InOrder, type BatchJob, type BatchSummary } from '../run/batch';
import { MAX_TICKS, runScenario } from '../run/run';
import type { RunResult, TelemetryDetail } from '../run/types';
import { scenarioHash } from '../scenario/validate';
import { cacheGet, cacheKey, cachePut } from './cache';
import { engineHash } from './engine';
import { loadSequences } from './sequences';

export interface BatchOptions {
  /** Worker processes (default 2; 1 or 0: in this process, one after the other). */
  jobs?: number;
  /** Telemetry detail (default 'totals'). */
  detail?: TelemetryDetail;
  /** Use and fill balance/.cache (default true). */
  cache?: boolean;
  /** Cache folder (tests use their own). */
  cacheDir?: string;
  /** Hard cap on ticks per run (default MAX_TICKS). */
  maxTicks?: number;
  /** Each result, in plan order, as soon as it and every one before it are done. */
  onResult?: (result: RunResult, job: BatchJob, index: number) => void;
  /** Also return every result (default false: stream them through onResult). */
  collect?: boolean;
  /** Run the workers under `nice -n 10` (be kind to a shared machine). */
  nice?: boolean;
  /** A line of progress now and then (to standard error). */
  progress?: boolean;
}

/** Message to a worker and back. */
export interface WorkerJob { i: number; job: BatchJob; detail: TelemetryDetail; engine: string; maxTicks: number }
export type WorkerReply = { i: number; result: RunResult } | { i: number; error: string };

const WORKER = join(import.meta.dir, 'worker.ts');

/** Runs one job here (what a worker does). */
export function runJob(w: WorkerJob, sequences: Readonly<Record<string, unknown>>): RunResult {
  return runScenario(w.job.scenario, { seed: w.job.seed, config: w.job.config, detail: w.detail, engine: w.engine, maxTicks: w.maxTicks, sequences });
}

export async function runBatch(plan: readonly BatchJob[], o: BatchOptions = {}): Promise<BatchSummary> {
  const t0 = performance.now();
  const detail = o.detail ?? 'totals';
  const maxTicks = o.maxTicks ?? MAX_TICKS;
  const engine = engineHash();
  const useCache = o.cache ?? true;
  const results: RunResult[] | undefined = o.collect ? [] : undefined;
  const summary: BatchSummary = { runs: plan.length, cached: 0, failed: [], ms: 0, ...(results ? { results } : {}) };
  const prodHash = configHash(productionConfig());
  const keys = plan.map((j) => cacheKey({ engine, config: j.config ? configHash(j.config) : prodHash, scenario: scenarioHash(j.scenario), seed: j.seed, detail, maxTicks }));
  const order = new InOrder<RunResult | null>((r, i) => {
    if (!r) return;
    if (results) results[i] = r;
    o.onResult?.(r, plan[i], i);
  });
  const fail = (i: number, error: string) => {
    const j = plan[i];
    summary.failed.push({ index: i, scenario: j.scenario.id, seed: j.seed, config: j.config?.id ?? 'production', error });
    order.put(i, null);
  };
  const done = (i: number, r: RunResult) => { if (useCache) cachePut(keys[i], r, o.cacheDir); order.put(i, r); };
  let lastNote = performance.now();
  const note = () => {
    if (!o.progress || performance.now() - lastNote < 5000) return;
    lastNote = performance.now();
    process.stderr.write(`  ${order.delivered} of ${plan.length} runs done (${Math.round((performance.now() - t0) / 1000)} s)\n`);
  };

  const todo: number[] = [];
  plan.forEach((_, i) => {
    const hit = useCache ? cacheGet(keys[i], o.cacheDir) : null;
    if (hit) { summary.cached++; order.put(i, hit); } else todo.push(i);
  });
  const sequences = loadSequences();
  const jobs = Math.max(1, Math.min(o.jobs ?? 2, todo.length));
  if (jobs <= 1 || todo.length <= 1) {
    for (const i of todo) {
      try { done(i, runJob({ i, job: plan[i], detail, engine, maxTicks }, sequences)); } catch (e) { fail(i, (e as Error).message); }
      note();
    }
  } else {
    let next = 0;
    const worker = async () => {
      const proc = Bun.spawn([...(o.nice ? ['nice', '-n', '10'] : []), process.execPath, WORKER], { stdin: 'pipe', stdout: 'pipe', stderr: 'inherit' });
      const reader = proc.stdout.getReader();
      const dec = new TextDecoder();
      let buf = '';
      const readLine = async (): Promise<string | null> => {
        for (;;) {
          const nl = buf.indexOf('\n');
          if (nl >= 0) { const line = buf.slice(0, nl); buf = buf.slice(nl + 1); return line; }
          const { value, done: end } = await reader.read();
          if (end) return null;
          buf += dec.decode(value, { stream: true });
        }
      };
      try {
        while (next < todo.length) {
          const i = todo[next++];
          proc.stdin.write(`${JSON.stringify({ i, job: plan[i], detail, engine, maxTicks } satisfies WorkerJob)}\n`);
          await proc.stdin.flush();
          const line = await readLine();
          if (line === null) { fail(i, 'the worker process ended without an answer'); return; }
          const reply = JSON.parse(line) as WorkerReply;
          if ('error' in reply) fail(reply.i, reply.error); else done(reply.i, reply.result);
          note();
        }
      } finally {
        proc.stdin.end();
        await proc.exited;
      }
    };
    await Promise.all(Array.from({ length: jobs }, worker));
  }
  summary.failed.sort((a, b) => a.index - b.index);
  summary.ms = performance.now() - t0;
  return summary;
}

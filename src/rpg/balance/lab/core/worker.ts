// The Balance Lab's worker (owner: LAB): runs scenarios (labRun: RUNNER's runScenario) and the benchmarks' own
// functions (./benches.ts), one run after the other, and reports progress after each. The page stays responsive;
// cancelling ends the worker (the page starts a new one). Every configuration is applied inside the worker by
// runScenario and restored after each run: the page's own data is never touched. Browser-safe.
import { configHash, productionConfig } from '../../config/apply';
import type { BalanceConfig } from '../../config/types';
import { playRecorded } from '../../progress/record';
import type { GameRecord } from '../../progress/types';
import { runScenario } from '../../run/run';
import type { BatchJob } from '../../run/batch';
import type { RunResult, TelemetryDetail } from '../../run/types';
import { labBench } from './benches';
import type { FromWorker, ToWorker } from './protocol';
import { labRun } from './run';

interface Scope {
  postMessage(m: FromWorker): void;
  addEventListener(type: 'message', fn: (e: MessageEvent<ToWorker>) => void): void;
}

/** Recorded games of this worker's life, by configuration, policy, seed and last wave. */
const GAMES = new Map<string, GameRecord>();

export function startWorker(scope: Scope): void {
  scope.addEventListener('message', (e) => {
    const m = e.data;
    const post = (x: FromWorker) => scope.postMessage(x);
    const t0 = performance.now();
    try {
      if (m.type === 'runs') {
        const total = m.seeds.length * m.configs.length;
        let i = 0;
        for (const config of m.configs) for (const seed of m.seeds) {
          post({ id: m.id, type: 'progress', done: i, total, label: `seed ${seed}, ${config?.id ?? 'production'}` });
          const run = labRun({ scenario: m.scenario, seed, config, detail: m.detail, engine: m.engine });
          post({ id: m.id, type: 'run', index: i++, run });
        }
        post({ id: m.id, type: 'done', ms: performance.now() - t0 });
        return;
      }
      const bench = labBench(m.bench);
      if (!bench) throw new Error(`no benchmark '${m.bench}' in the lab`);
      runBench(m.id, bench.id, m.config, m.engine, post).then(
        () => post({ id: m.id, type: 'done', ms: performance.now() - t0 }),
        (err) => post({ id: m.id, type: 'error', message: err instanceof Error ? err.message : String(err) }),
      );
    } catch (err) {
      post({ id: m.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  });
}

async function runBench(id: number, benchId: string, config: BalanceConfig | null, engine: string, post: (x: FromWorker) => void): Promise<void> {
  const bench = labBench(benchId)!;
  const hash = configHash(config ?? productionConfig());
  let done = 0, total = 0;
  const run = async (jobs: readonly BatchJob[], detail: TelemetryDetail): Promise<RunResult[]> => {
    total += jobs.length;
    const out: RunResult[] = [];
    for (const j of jobs) {
      if (done % 4 === 0) post({ id, type: 'progress', done, total, label: `run ${done + 1} of ${total}` });
      out.push(runScenario(j.scenario, { seed: j.seed, config: j.config, detail, engine }));
      done++;
    }
    post({ id, type: 'progress', done, total, label: `run ${done} of ${total}` });
    return out;
  };
  const games = async (policy: string, seed: number, toWave: number): Promise<GameRecord> => {
    const key = `${hash}|${policy}|${seed}|${toWave}`;
    let g = GAMES.get(key);
    if (!g) {
      post({ id, type: 'progress', done, total, label: `playing a full game: ${policy}, seed ${seed}, to wave ${toWave}` });
      g = playRecorded(policy, seed, toWave, { config, configRef: { id: config?.id ?? 'production', hash }, engine, boardsFor: 'all' });
      GAMES.set(key, g);
    }
    return g;
  };
  const result = await bench.run({ config, configRef: { id: config?.id ?? 'production', hash, ...(config ? { version: config.version } : {}) }, engine, run, games });
  post({ id, type: 'bench', result });
}

// One recorded game in its own process (owner: PROGRESS; started by _progress.ts gamePlayer). Reads a PlayJob as its
// first argument, plays it with playRecorded (runScenario, mode game) and writes the record to the job's file.
// Prints one line: the policy, seed, how it ended. The leading underscore keeps it out of the command list.
import { writeJson } from '../io/json';
import { loadSequences } from '../io/sequences';
import { playRecorded } from '../progress/record';
import type { PlayJob } from './_progress';

if (import.meta.main) {
  const job = JSON.parse(process.argv[2] ?? '{}') as PlayJob;
  const t0 = performance.now();
  const rec = playRecorded(job.policy, job.seed, job.toWave, { config: job.config, configRef: job.configRef, engine: job.engine, boardsFor: 'all', sequences: loadSequences() });
  writeJson(job.file, rec, true);
  const o = rec.result.outcome;
  console.log(`${job.policy} seed ${job.seed}: ${o.stoppedBy} at wave ${o.wavesSent}, gate ${Math.round(o.gate.end * 10) / 10}, ${Math.round(performance.now() - t0) / 1000} s`);
}

export {};

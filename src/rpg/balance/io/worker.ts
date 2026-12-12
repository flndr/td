// A batch worker process (io/batch.ts starts it): reads one job per line on standard input (WorkerJob), runs it and
// writes one reply per line (WorkerReply) on standard output. Ends when its input ends.
import { runJob, type WorkerJob, type WorkerReply } from './batch';
import { loadSequences } from './sequences';

if (import.meta.main) {
  const sequences = loadSequences();
  for await (const line of console) {
    if (!line.trim()) continue;
    const w = JSON.parse(line) as WorkerJob;
    let reply: WorkerReply;
    try { reply = { i: w.i, result: runJob(w, sequences) }; } catch (e) { reply = { i: w.i, error: (e as Error).message }; }
    process.stdout.write(`${JSON.stringify(reply)}\n`);
  }
}

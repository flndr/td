// The page's side of the worker (owner: LAB). The worker is the page's own code: in the single-file build the
// inline module script is handed to a worker from a blob: URL (main.tsx starts the worker part when it finds no
// window); on the development server the worker entry is loaded by its path. One job at a time; cancelling
// terminates the worker and the next job starts a fresh one.
import type { FromWorker, ToWorker } from '../core/protocol';

type Handler = (m: FromWorker) => void;
type Job = ToWorker extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;

let worker: Worker | null = null;
let blobUrl: string | null = null;
let seq = 0;
let current: { id: number; on: Handler } | null = null;

function makeWorker(): Worker {
  if (!import.meta.env.DEV) {
    if (!blobUrl) {
      const scripts = [...document.querySelectorAll('script[type="module"]:not([src])')] as HTMLScriptElement[];
      const code = scripts.map((s) => s.textContent ?? '').sort((a, b) => b.length - a.length)[0];
      if (!code) throw new Error('the page\'s own script was not found, so no worker can start');
      blobUrl = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    }
    return new Worker(blobUrl, { type: 'module', name: 'balance-lab' });
  }
  return new Worker('/src/rpg/balance/lab/worker-entry.ts', { type: 'module', name: 'balance-lab' });
}

function ensure(): Worker {
  if (worker) return worker;
  const w = makeWorker();
  w.addEventListener('message', (e: MessageEvent<FromWorker>) => {
    if (current && e.data.id === current.id) current.on(e.data);
  });
  w.addEventListener('error', (e) => {
    if (current) current.on({ id: current.id, type: 'error', message: e.message || 'the worker stopped with an error' });
  });
  worker = w;
  return w;
}

/** Starts a job; `on` gets every message of it until 'done' or 'error'. Returns the job's id. */
export function start(job: Job, on: Handler): number {
  const id = ++seq;
  current = { id, on };
  ensure().postMessage({ ...job, id } as ToWorker);
  return id;
}

/** Stops the job now: ends the worker (its runs are lost; nothing in the page changed). */
export function cancel(): void {
  worker?.terminate();
  worker = null;
  current = null;
}

export const busy = (): boolean => current !== null;
export function finished(id: number): void { if (current?.id === id) current = null; }

// The worker's entry on the development server (the single-file build runs main.tsx itself as the worker).
import { startWorker } from './core/worker';

startWorker(self as unknown as Parameters<typeof startWorker>[0]);

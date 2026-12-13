// The Balance Lab's entry (owner: LAB; concept/docs/balance/LAB.md). The same script is the page and its worker: in
// the single-file build the page hands its own inline script to a worker from a blob: URL, and here, without a
// window, it starts the worker part instead of the page.
import { render } from 'preact';
import { startWorker } from './core/worker';
import { App } from './ui/App';

if (typeof window === 'undefined' || typeof document === 'undefined') {
  startWorker(self as unknown as Parameters<typeof startWorker>[0]);
} else {
  const root = document.getElementById('app')!;
  root.textContent = '';
  render(<App />, root);
}

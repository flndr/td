// Renders the sound buffers off the main thread (the synthesis of a long sound takes tens of milliseconds on a
// phone; the game must not stall). Jobs come in one message; each finished buffer goes back (transferred).
import { renderSound } from './recipes';

interface Job { id: number; v: number; sr: number }
const scope = self as unknown as { onmessage: ((e: MessageEvent<Job[]>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = (e) => {
  for (const j of e.data) {
    const data = renderSound(j.id, j.v, j.sr);
    scope.postMessage({ id: j.id, v: j.v, sr: j.sr, data }, [data.buffer]);
  }
};

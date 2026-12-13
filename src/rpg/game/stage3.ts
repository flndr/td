// The setting "Towers: Live 3D" in the game (BOARD of concept/docs/next/LIVE3D_BUILD.md): loads the 3D stage of
// src/rpg/live3d/ when a run is on the board with "Live 3D" chosen (never on the title screen's first paint), hands
// it to the board (src/rpg/view/towers.ts setLiveStage), and takes it back with "Pictures". Where the device has no
// WebGL 2, the chunk does not load, or the stage fails while drawing, every tower is drawn from the baked pictures
// for the rest of the visit and the message line says so once.
import { effect, signal } from '@preact/signals';
import { loadStage3, type Stage } from '../live3d';
import { setLiveStage } from '../view/towers';
import { say, screen, toasts, towers3d } from './store';

/** off: "Pictures" (or no run yet); loading: the chunk is on its way; ready: the board draws from `stage`;
 *  failed: the pictures for the rest of the visit (`why` says what happened, for the checks and the settings). */
export interface Stage3State { state: 'off' | 'loading' | 'ready' | 'failed'; stage: Stage | null; why?: string }
export const stage3 = signal<Stage3State>({ state: 'off', stage: null });

/** The one message, in plain words. */
export const STAGE3_FAILED_TEXT = 'Live 3D towers cannot be drawn on this device, so the towers are shown as pictures.';

/** Test switch of a QA build: ?live3dfail makes the load fail (the fallback and its message). */
const failForTest = (() => {
  if (!import.meta.env.VITE_QA && !import.meta.env.DEV) return false;
  try { return new URLSearchParams(location.search).has('live3dfail'); } catch { return false; }
})();

let said = false;
function sayOnce(): void {
  if (said) return;
  said = true;
  // said as a hint (routine news does not push it away), after any hint on the line now, so that it is seen
  const now = performance.now();
  const cur = toasts.value.find((t) => t.until > now);
  if (cur?.hint) { setTimeout(() => { said = false; sayOnce(); }, cur.until - now + 50); return; }
  say(STAGE3_FAILED_TEXT, 'bad', undefined, 7, true);
}

function fail(why: unknown): void {
  const text = why instanceof Error ? why.message : String(why);
  const s = stage3.peek().stage;
  setLiveStage(null);
  stage3.value = { state: 'failed', stage: null, why: text };
  try { s?.dispose(); } catch { /* gone already */ }
  console.warn('live 3D towers: back to the pictures:', text);
  sayOnce();
}

let started = false;
/** Connects the setting to the board (main.tsx calls it once). With "Pictures" nothing is loaded. */
export function connectStage3(): void {
  if (started) return;
  started = true;
  effect(() => {
    const want = towers3d.value === 'live' && screen.value === 'board';
    const cur = stage3.peek();
    if (cur.state === 'failed') return;
    if (towers3d.value !== 'live') {
      // "Pictures": the board draws the baked pictures; a loaded stage is kept for a switch back in this visit
      setLiveStage(null);
      if (cur.state !== 'off') stage3.value = { state: 'off', stage: null };
      return;
    }
    if (!want) return; // "Live 3D" on the title screen: loaded once a run is on the board
    if (cur.state === 'ready' || cur.state === 'loading') return;
    stage3.value = { state: 'loading', stage: null };
    const p = failForTest ? Promise.reject(new Error('test: ?live3dfail')) : loadStage3();
    p.then((stage) => {
      if (stage3.peek().state === 'failed') return;
      stage.onFail((w) => fail(w));
      if (towers3d.peek() !== 'live') { stage3.value = { state: 'off', stage: null }; return; }
      setLiveStage(stage, (e) => fail(e));
      stage3.value = { state: 'ready', stage };
    }, (e) => fail(e));
  });
}

// The one message line: at the top of the stage, just under the top bar; never over the card, the dock or the
// drawer, never in place of a tower's name. Plain messages come from the store's `say` (its `toasts`); a message
// with an action (Undo) comes from `sayAction` here and keeps its seconds against routine news.
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { rev, selectTower, toasts, type Toast } from './store';
import './gold.css';

/** How long a message with Undo stays, in real seconds (the lead's ruling: 5). */
export const UNDO_SECONDS = 5;

export interface MsgAction {
  /** The words, e.g. "Gunner placed for 120 gold." */
  text: string;
  /** The button's word, e.g. "Undo". */
  label: string;
  /** Runs once on the tap; the line goes at once. */
  act: () => void;
  /** Real seconds it lives (default UNDO_SECONDS). */
  seconds?: number;
  /** Its colour bar (default 'gold'). */
  kind?: Toast['kind'];
  /** Asked about ten times a second; false ends the line (the fight no longer allows it). */
  valid?: () => boolean;
}

interface Live { id: number; m: MsgAction; at: number; until: number }
const action = signal<Live | null>(null);
let actionId = 0;

/** Shows a message with a button for a few seconds; replaces any earlier one. */
export function sayAction(m: MsgAction): void {
  const now = performance.now();
  action.value = { id: ++actionId, m, at: now, until: now + (m.seconds ?? UNDO_SECONDS) * 1000 };
}
/** The action line goes (nothing runs). */
export function clearAction(): void { action.value = null; }

function liveAction(now: number): Live | null {
  const a = action.value;
  if (!a) return null;
  let ok = a.until > now;
  if (ok && a.m.valid) { try { ok = a.m.valid(); } catch { ok = false; } }
  if (!ok) { queueMicrotask(() => { if (action.value === a) action.value = null; }); return null; }
  return a;
}

/** The line itself (mounted once, by the stage's overlays). */
export function MsgLine(): JSX.Element | null {
  void rev.value;
  const now = performance.now();
  const t0 = toasts.value[0];
  const t = t0 && t0.until > now ? t0 : null;
  const a = liveAction(now);
  // the action keeps the line against routine news; a refusal or a leak takes it while it lasts
  if (a && !(t && t.kind === 'bad')) {
    const kind = a.m.kind ?? 'gold';
    return (
      <div class="rg-line" role="status" aria-live="polite">
        <div key={`a${a.id}`} class={`rg-line-in is-${kind} has-act`}>
          <span class="rg-line-t">{a.m.text}</span>
          <button type="button" class="rg-btn rg-line-act" onClick={() => { if (action.value === a) action.value = null; a.m.act(); }}>
            {a.m.label}
          </button>
        </div>
      </div>
    );
  }
  if (!t) return null;
  if (t.kind === 'level' && t.tower !== undefined && t.tower >= 0) {
    const id = t.tower;
    return (
      <div class="rg-line" aria-live="polite">
        <button key={t.id} type="button" class="rg-line-in is-level is-tap" onClick={() => selectTower(id)}>
          <span class="rg-line-t">{t.text}</span>
        </button>
      </div>
    );
  }
  return (
    <div class="rg-line" role="status" aria-live="polite">
      <div key={t.id} class={`rg-line-in is-${t.kind}`}><span class="rg-line-t">{t.text}</span></div>
    </div>
  );
}

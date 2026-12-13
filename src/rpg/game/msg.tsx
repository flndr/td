// The one message line: at the top of the stage, just under the top bar; never over the card, the dock or the
// drawer, never in place of a tower's name. Plain messages come from the store's `say` (its `toasts`); a message
// with an action (Undo) comes from `sayAction` here and keeps its seconds against routine news.
import type { JSX } from 'preact';
import { signal } from '@preact/signals';
import { mode, rev, runId, selectTower, toasts, type Toast } from './store';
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

interface Live { id: number; m: MsgAction; until: number }
const action = signal<Live | null>(null);
let actionId = 0;

/** Shows a message with a button for a few seconds; replaces any earlier one. The one way to raise an action. */
export function sayAction(m: MsgAction): void {
  action.value = { id: ++actionId, m, until: performance.now() + (m.seconds ?? UNDO_SECONDS) * 1000 };
}
/** The action goes (nothing runs). */
export function clearAction(): void { action.value = null; }

/** The live action as the place bar (tray.tsx) reads it while a weapon is in the hand. */
export interface LiveAction {
  id: number;
  /** Its own words ("Gunner placed for 100 gold."). */
  text: string;
  /** The button's word ("Undo"). */
  label: string;
  kind: Toast['kind'];
  /** Ends the action and runs it (once). */
  act: () => void;
}
/** The action while it lives (its seconds left and its `valid()` true), else null. Read it inside a render that
 *  follows `rev` (the board bumps it about ten times a second). */
export function liveAction(): LiveAction | null {
  const a = action.value;
  if (!a) return null;
  let ok = a.until > performance.now();
  if (ok && a.m.valid) { try { ok = a.m.valid(); } catch { ok = false; } }
  if (!ok) { queueMicrotask(() => { if (action.value === a) action.value = null; }); return null; }
  return {
    id: a.id, text: a.m.text, label: a.m.label, kind: a.m.kind ?? 'gold',
    act: () => { if (action.value !== a) return; action.value = null; a.m.act(); },
  };
}
/** True while a weapon is in the hand: the action then lives in the place bar of the dock, never over the board
 *  (a tap meant for a lit pad under the line must not land on Undo). */
export const actionInDock = (): boolean => mode.value.kind === 'place';

/* ---------------------------------------------------------------- plain messages, with a refusal's minimum time */

/** A refusal keeps the line at least this long against any newer message that is not itself a refusal. */
export const REFUSAL_MIN_MS = 1600;
/** A plain level-up needs no words: the tower's own tab pops. The first-time hint about levels stays. */
const shown = (t: Toast): boolean => !(t.kind === 'level' && !t.hint);

let seen = 0;
let heldRun = -1;
let bad: { t: Toast; hold: number } | null = null;
let plain: { t: Toast; from: number; to: number } | null = null;

/** Takes in the store's newest message once (copies: the store keeps only one), then says what shows now. */
function plainNow(now: number): Toast | null {
  // a new run: what was held goes with the old one
  if (runId.value !== heldRun) { heldRun = runId.value; bad = null; plain = null; }
  const t0 = toasts.value[0];
  if (t0 && t0.id !== seen) {
    seen = t0.id;
    if (shown(t0) && t0.until > now) {
      if (t0.kind === 'bad') { bad = { t: t0, hold: now + REFUSAL_MIN_MS }; plain = null; }
      else if (bad && now < bad.hold) plain = { t: t0, from: bad.hold, to: bad.hold + (t0.until - now) };
      else { bad = null; plain = { t: t0, from: now, to: t0.until }; }
    }
  }
  if (bad && now < bad.hold) return bad.t;
  if (plain && now >= plain.from && now < plain.to) { bad = null; return plain.t; }
  if (bad && now < bad.t.until) return bad.t;
  return null;
}

/* ---------------------------------------------------------------- the line */

function Plain({ t }: { t: Toast }): JSX.Element {
  if (t.kind === 'level' && t.tower !== undefined && t.tower >= 0) {
    // a hint about one tower: its own small button shows that tower; the words take no touches
    const id = t.tower;
    return (
      <div key={t.id} class="rg-line-in is-level has-act">
        <span class="rg-line-t">{t.text}</span>
        <button type="button" class="rg-btn rg-line-act" aria-label="Show this tower" onClick={() => selectTower(id)}>Show</button>
      </div>
    );
  }
  return <div key={t.id} class={`rg-line-in is-${t.kind}`}><span class="rg-line-t">{t.text}</span></div>;
}

/** The line itself (mounted once, by the stage's overlays): the action with its own words and button (unless a
 *  weapon is in the hand: then it is in the place bar), and under it the newest plain message. Only buttons take
 *  touches: the board under the line stays playable. */
export function MsgLine(): JSX.Element | null {
  void rev.value;
  const now = performance.now();
  const t = plainNow(now);
  const a = actionInDock() ? null : liveAction();
  if (!a && !t) return null;
  return (
    <div class="rg-line" role="status" aria-live="polite">
      {a && (
        <div key={`a${a.id}`} class={`rg-line-in is-${a.kind} has-act`}>
          <span class="rg-line-t">{a.text}</span>
          <button type="button" class="rg-btn rg-line-act" onClick={a.act}>{a.label}</button>
        </div>
      )}
      {t && <Plain t={t} />}
    </div>
  );
}

// Hold to repeat: one hook for every button that keeps acting while the finger stays on it (the drawer's plus
// buttons, Train +1 on the tower's card). A short press is one tap; a press held longer acts once at 420 ms and
// then every 170 ms until the finger lifts, the press is cancelled, the window loses focus, the button goes away,
// or the action says it can do no more (returns false).
//
// The press is captured by the element it started on (pointer capture), and its end is also heard on the window,
// so that the end always arrives, whatever is redrawn under the finger in between: a hold can never run on.
// A keyboard press (a click with no pointer press before it) acts once.
import { useEffect, useRef } from 'preact/hooks';

/** Milliseconds from the press to the first repeat. */
export const HOLD_FIRST_MS = 420;
/** Milliseconds between repeats after the first. */
export const HOLD_EVERY_MS = 170;
/** How far (CSS px) a finger may wander and still count as a tap. */
const TAP_SLOP = 14;

/** One step of the action. Return false when it can do no more (no points, bar full, no gold): the repeat stops. */
export type HoldStep = () => boolean | void;

export interface HoldOptions {
  /** True: the button does nothing on press, hold or click (its own look says why). */
  off?: boolean;
}

/** Spread these on the button: `<button type="button" {...hold}>`. */
export interface HoldProps {
  onPointerDown: (e: PointerEvent) => void;
  onClick: (e: MouseEvent) => void;
  onContextMenu: (e: MouseEvent) => void;
}

interface Press { id: number; x: number; y: number; held: boolean; t: ReturnType<typeof setTimeout> | undefined; i: ReturnType<typeof setInterval> | undefined }

export function useHold(step: HoldStep, opts: HoldOptions = {}): HoldProps {
  // the latest action and options, read at each step (the closure of the render that started the press is stale)
  const act = useRef(step);
  act.current = step;
  const off = useRef(!!opts.off);
  off.current = !!opts.off;
  const press = useRef<Press | null>(null);
  const skipClick = useRef(false);
  const unlisten = useRef<(() => void) | null>(null);

  const stop = (): void => {
    const p = press.current;
    if (p) { clearTimeout(p.t); clearInterval(p.i); }
    press.current = null;
    unlisten.current?.();
    unlisten.current = null;
  };
  useEffect(() => stop, []);

  const props = useRef<HoldProps | null>(null);
  if (!props.current) {
    props.current = {
      onPointerDown(e) {
        stop();
        skipClick.current = false;
        if (off.current || e.button > 0) return;
        const el = e.currentTarget as Element | null;
        try { el?.setPointerCapture(e.pointerId); } catch { /* the window's listeners still end the press */ }
        const p: Press = { id: e.pointerId, x: e.clientX, y: e.clientY, held: false, t: undefined, i: undefined };
        press.current = p;
        p.t = setTimeout(() => {
          if (press.current !== p) return;
          p.held = true;
          const once = (): void => {
            if (press.current !== p) return;
            if (off.current || act.current() === false) { clearInterval(p.i); p.i = undefined; }
          };
          once();
          if (press.current === p && !off.current) p.i = setInterval(once, HOLD_EVERY_MS);
        }, HOLD_FIRST_MS);
        const up = (ev: PointerEvent): void => {
          if (ev.pointerId !== p.id || press.current !== p) return;
          const tap = !p.held && Math.hypot(ev.clientX - p.x, ev.clientY - p.y) < TAP_SLOP;
          stop();
          // the click that follows this press is not counted again
          skipClick.current = true;
          setTimeout(() => { skipClick.current = false; }, 400);
          if (tap && !off.current) act.current();
        };
        const cancel = (ev: Event): void => {
          if (ev instanceof PointerEvent && ev.pointerId !== p.id) return;
          stop();
        };
        window.addEventListener('pointerup', up, true);
        window.addEventListener('pointercancel', cancel, true);
        window.addEventListener('blur', cancel);
        unlisten.current = () => {
          window.removeEventListener('pointerup', up, true);
          window.removeEventListener('pointercancel', cancel, true);
          window.removeEventListener('blur', cancel);
        };
      },
      onClick(e) {
        if (skipClick.current) { skipClick.current = false; e.preventDefault(); return; }
        // a click with no press before it: the keyboard (Enter, Space) or an assistive tool
        if (!off.current && !press.current) act.current();
      },
      onContextMenu(e) { e.preventDefault(); },
    };
  }
  return props.current;
}

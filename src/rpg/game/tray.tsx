// The tray of seven weapons and the bars of placing and moving (TOWER_UI.md 2.6). A tap on a weapon puts it in the
// hand (board.tsx chooseWeapon); a press that moves becomes a drag (board.tsx beginDrag), and while a weapon is
// dragged the tray is covered by the zone that takes it back. Messages are not shown here: they have their own line
// under the top bar (msg.tsx). PLACING owns this file; `useMsg` and `Msg` stay for the dock's other bars until
// they go.
import type { JSX } from 'preact';
import { WEAPON_IDS, type WeaponId } from '../contract';
import { Portrait } from '../ui/portrait';
import { abortDrag, beginDrag, chooseWeapon, dropDrag, moveDrag } from './board';
import { gold, wname, wshort } from './common';
import {
  bump, cancelPlacing, drag, ghostTile, mode, moveQuote, rev, run, selectTower, selected, toasts, type Toast,
} from './store';
import { liveAction } from './msg';
import './tray.css';

/* ---------------------------------------------------------------- the message line (the dock's, until it goes) */

/** The newest message while it lasts. */
export function useMsg(): Toast | null {
  void rev.value;
  const t = toasts.value[0];
  return t && t.until > performance.now() ? t : null;
}

/** A message in a text column: a level-up of a tower is a button to that tower. */
export function Msg({ t }: { t: Toast }): JSX.Element {
  if (t.kind === 'level' && t.tower !== undefined && t.tower >= 0) {
    return <button key={t.id} type="button" class="rg-msg is-level" aria-live="polite" onClick={() => selectTower(t.tower!)}>{t.text}</button>;
  }
  return <p key={t.id} class={`rg-msg is-${t.kind}`} role="status" aria-live="polite">{t.text}</p>;
}

/* ---------------------------------------------------------------- the tray */

// A press on a weapon that moves further than this (pixels) is a drag: the tower comes off the tray and follows
// the pointer (board.tsx beginDrag). A press that stays put is a tap.
export const DRAG_START = 9;
let press: { id: number; x: number; y: number; weapon: WeaponId; on: boolean } | null = null;
/** True from the moment a press became a drag (or was refused as one) until its click arrives or the next press
 *  begins: the click the browser sends when that press ends must not also choose the weapon. */
let swallowClick = false;

export function Tray(): JSX.Element {
  void rev.value;
  const r = run!;
  const f = r.fight;
  const m = mode.value;
  const q = f.placeQuote();
  const moving = m.kind === 'move';
  const d = drag.value;
  const home = !!d && d.y >= d.home;
  const poor = q.ok && !q.afford;
  return (
    <div class={`rg-tray${d ? ' is-drag' : ''}`} role="toolbar" aria-label="Place a tower">
      {WEAPON_IDS.map((w) => {
        const on = m.kind === 'place' && m.weapon === w;
        return (
          <button key={w} type="button" data-w={w} class={`rg-wpn${on ? ' is-on' : ''}${poor ? ' is-poor' : ''}`} aria-pressed={on}
            aria-disabled={moving || f.over}
            aria-label={`${wname(w)}, ${q.cost} gold${poor ? ', not enough gold' : ''}. Tap to take it in hand, then tap a lit pad; or drag it onto the board.`}
            onPointerDown={(e) => {
              if (e.button > 0 || f.over) return;
              press = { id: e.pointerId, x: e.clientX, y: e.clientY, weapon: w, on: false };
              swallowClick = false;
              // the moves of this press keep coming here until it ends, wherever the finger or the mouse goes
              try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* an old browser: touch works without it */ }
            }}
            onPointerMove={(e) => {
              const p = press;
              if (!p || p.id !== e.pointerId) return;
              if (!p.on) {
                if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_START) return;
                swallowClick = true;
                if (!beginDrag(p.weapon, e.clientX, e.clientY, e.pointerType !== 'mouse')) { press = null; return; }
                p.on = true;
              }
              moveDrag(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              const p = press;
              if (!p || p.id !== e.pointerId) return;
              press = null;
              if (p.on) dropDrag(e.clientX, e.clientY);
            }}
            onPointerCancel={(e) => {
              const p = press;
              if (!p || p.id !== e.pointerId) return;
              press = null;
              if (p.on) abortDrag();
            }}
            onClick={() => {
              if (swallowClick) { swallowClick = false; return; }
              if (f.over) return;
              chooseWeapon(w);
            }}>
            {w === 'plasma' && <i class="rg-wpn-new" aria-hidden="true" />}
            <Portrait weapon={w} spec={null} secondary={null} class="rg-wpn-pic" label={wname(w)} />
            <span class="rg-wpn-n">{wshort(w)}</span>
            <span class="rg-wpn-c rg-num">{f.over ? '' : q.ok ? gold(q.cost) : 'Full'}</span>
          </button>
        );
      })}
      {d && <div class={`rg-back${home ? ' is-hot' : ''}`} aria-live="polite">{home ? 'Let go to put it back' : 'Bring it back here to cancel'}</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- the bars */

/** A weapon in the hand: its name and price, what to do, and Done. While it is dragged: only what letting go does. */
export function PlaceBar({ weapon }: { weapon: WeaponId }): JSX.Element {
  void rev.value;
  const f = run!.fight;
  const q = f.placeQuote();
  const d = drag.value;
  const head = <b>{wshort(weapon)} · {gold(q.cost)} gold</b>;
  if (d) {
    const line = d.y >= d.home ? 'Let go here to put it back.' : ghostTile.value ? 'Let go to place it here.' : 'Carry it to a lit pad.';
    return (
      <div class="rg-bar is-place is-drag">
        <div class="rg-bar-t">{head}<span>{line}</span></div>
      </div>
    );
  }
  const ok = q.ok && q.afford;
  // the last placing's Undo lives here while a weapon is in the hand (never over the board, where a tap meant for
  // a lit pad could land on it): its own words, the button left of Done
  const a = liveAction();
  if (a) {
    return (
      <div class="rg-bar is-place has-undo">
        <div class="rg-bar-t"><b>{a.text}</b><span class={ok ? '' : 'is-bad'}>{ok ? `Next ${wshort(weapon)}: ${gold(q.cost)} gold. Tap a lit pad.` : q.reason}</span></div>
        <button type="button" class="rg-btn rg-bar-undo" onClick={a.act}>{a.label}</button>
        <button type="button" class="rg-btn rg-bar-x" onClick={() => { cancelPlacing(); bump(); }}>Done</button>
      </div>
    );
  }
  return (
    <div class="rg-bar is-place">
      <div class="rg-bar-t">{head}<span class={ok ? '' : 'is-bad'}>{ok ? 'Tap a lit pad: it stands at once. Undo follows.' : q.reason}</span></div>
      <button type="button" class="rg-btn rg-bar-x" onClick={() => { cancelPlacing(); bump(); }}>Done</button>
    </div>
  );
}

/** Moving a tower: its name and the fee, what to do, and Cancel (the tower stays selected). */
export function MoveBar(): JSX.Element {
  void rev.value;
  const r = run!;
  const m = mode.value;
  const f = r.fight;
  const id = m.kind === 'move' ? m.tower : -1;
  const t = f.tower(id);
  // the fee is the same for every pad (a share of what the tower cost); asked at its own pad only for the number
  const fee = t ? moveQuote(f, id, t.c, t.r)?.cost ?? null : null;
  const poor = fee !== null && fee > f.gold;
  const cancel = () => { cancelPlacing(); if (t) selected.value = id; bump(); };
  return (
    <div class="rg-bar is-place">
      <div class="rg-bar-t">
        <b>Move {t ? wshort(t.weapon) : ''}{fee !== null ? ` · ${gold(fee)} gold` : ''}</b>
        <span class={poor || !t ? 'is-bad' : ''}>{!t ? 'The tower is gone.' : poor ? `Moving costs ${gold(fee)} gold.` : 'Tap a lit pad: it moves at once.'}</span>
      </div>
      <button type="button" class="rg-btn rg-bar-x" onClick={cancel}>Cancel</button>
    </div>
  );
}

// The dock under the board, always the same height (the board never jumps): a bar (next wave, the first-point
// prompt, placing or moving) over the six weapons, or, with a tower selected, its panel. The message line lives
// here too: the newest message takes the text column of the bar (or of the panel's head) for its few seconds,
// so it never lies over the board (the lane's entry, the gate) and never moves a button.
import type { JSX } from 'preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { WEAPON_IDS, type WeaponId } from '../contract';
import type { TargetMode, TowerView } from '../sim';
import { RULES } from '../data';
import { Portrait } from '../ui/portrait';
import { abortDrag, beginDrag, chooseWeapon, confirmGhost, dropDrag, moveDrag } from './board';
import { IcCoin, IcCross, IcMove, IcNext, IcStar, IcTarget, IcTree, big, gold, short, wname, wshort } from './common';
import { copySources, makeHost, openScreens } from './screens';
import { copySummary, planCopy, runCopy } from '../ui/copy';
import { LaneIcon } from '../ui/build';
import { readyChoice, shapeOf } from '../ui/shape';
import { EMark, Gem, elStyle } from '../ui/emark';
import { elementReady } from '../ui/common';
import { elementPoints } from '../model';
import { ELEMENTS } from '../data';
import { EnemyCard } from './enemy';
import type { NodeDef } from '../contract';
import {
  boardFull, bump, cancelPlacing, done, drag, ghostTile, mode, moveCommand, moveQuote, rev, run, say, selectTower, selected, selectedEnemy,
  toasts, type Toast,
} from './store';

export function Dock(): JSX.Element | null {
  void rev.value;
  const r = run;
  if (!r) return null;
  const sel = selected.value;
  const t = sel !== null ? r.fight.tower(sel) : null;
  // keyed: the panel's pictures are never reused for the tray's (different sizes)
  if (mode.value.kind === 'move') return <div class="rg-dock" key="move"><MoveBar /><Tray /></div>;
  if (t) return <div class="rg-dock" key={`t${t.id}`}><TowerPanel t={t} /></div>;
  const en = selectedEnemy.value;
  if (en !== null) return <div class="rg-dock" key="enemy"><EnemyCard id={en} /></div>;
  return <div class="rg-dock" key="tray"><TopBar /><Tray /></div>;
}

/* ---------------------------------------------------------------- the message line */

/** The newest message while it lasts. */
function useMsg(): Toast | null {
  void rev.value;
  const t = toasts.value[0];
  return t && t.until > performance.now() ? t : null;
}

/** A message in a text column: a level-up of a tower is a button to that tower. */
function Msg({ t }: { t: Toast }): JSX.Element {
  if (t.kind === 'level' && t.tower !== undefined && t.tower >= 0) {
    return <button key={t.id} type="button" class="rg-msg is-level" aria-live="polite" onClick={() => selectTower(t.tower!)}>{t.text}</button>;
  }
  return <p key={t.id} class={`rg-msg is-${t.kind}`} role="status" aria-live="polite">{t.text}</p>;
}

/* ---------------------------------------------------------------- the bar and the tray */

const MODE_NAME: Record<string, string> = { first: 'First', last: 'Last', strong: 'Strong', near: 'Near', thickest: 'Crowd' };

/** The waves during which an unspent first point is offered above the tray. */
const PROMPT_WAVES = 3;

function TopBar(): JSX.Element {
  void rev.value;
  const r = run!;
  const m = mode.value;
  if (m.kind === 'place') return <PlaceBar weapon={m.weapon} />;
  // until the player has spent a first point in this run, a tower's point is offered here, above the tray: a
  // sheet opens only from this tap, never by itself
  // (only in the first waves: later the star at the top is enough, and the next-wave bar comes back)
  if (!r.hints.has('spent') && r.fight.started && !r.fight.over && r.fight.wave <= PROMPT_WAVES) {
    const t = r.fight.towers.find((x) => x.pointsFree > 0);
    if (t) return <PointsPrompt t={t} />;
  }
  return <WaveBar />;
}

// A press on a weapon that moves further than this (pixels) is a drag: the tower comes off the tray and follows
// the pointer (board.tsx beginDrag). A press that stays put is a tap, as before.
const DRAG_START = 9;
let press: { id: number; x: number; y: number; weapon: WeaponId; on: boolean } | null = null;
/** True from the moment a press became a drag (or was refused as one) until its click arrives or the next press
 *  begins: the click the browser sends when that press ends must not also choose the weapon. */
let swallowClick = false;

function Tray(): JSX.Element {
  void rev.value;
  const r = run!;
  const f = r.fight;
  const m = mode.value;
  const q = f.placeQuote();
  const moving = m.kind === 'move';
  return (
    <div class="rg-tray" role="toolbar" aria-label="Place a tower">
      {WEAPON_IDS.map((w) => {
        const on = m.kind === 'place' && m.weapon === w;
        const poor = q.ok && !q.afford;
        return (
          <button key={w} type="button" class={`rg-wpn${on ? ' is-on' : ''}${poor ? ' is-poor' : ''}`} aria-pressed={on}
            aria-disabled={moving || f.over}
            aria-label={`${wname(w)}, ${q.cost} gold${poor ? ', not enough gold' : ''}. Tap to choose it, or drag it onto the board.`}
            onPointerDown={(e) => {
              if (e.button > 0 || f.over) return;
              press = { id: e.pointerId, x: e.clientX, y: e.clientY, weapon: w, on: false };
              swallowClick = false;
              // a mouse reports its moves to whatever it is over: keep them coming here until the button is let go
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
              if (moving) { say('Finish moving first: Move or Cancel.', 'info'); return; }
              chooseWeapon(w);
              if (!on && (!q.ok || !q.afford)) say(q.reason, 'bad');
            }}>
            <Portrait weapon={w} spec={null} secondary={null} class="rg-wpn-pic" label={wname(w)} />
            <span class="rg-wpn-n">{wshort(w)}</span>
            <span class="rg-wpn-c rg-num">{f.over ? '' : q.ok ? gold(q.cost) : 'Full'}</span>
          </button>
        );
      })}
    </div>
  );
}

function PointsPrompt({ t }: { t: TowerView }): JSX.Element {
  // the tower's panel has its lanes: one tap there spends a point (an old-shape weapon opens its screens)
  const open = () => { if (shapeOf(t.weapon)) selectTower(t.id); else openScreens(t.id, 'build'); };
  const n = t.pointsFree;
  const m = useMsg();
  if (m) return <div class="rg-bar"><Msg t={m} /></div>;
  return (
    <div class="rg-bar">
      <button type="button" class="rg-btn rg-bar-prompt" onClick={open}>
        <IcStar size={18} />
        <span class="rg-2l rg-2l-left"><b>{wname(t.weapon)} has {n} {n === 1 ? 'point' : 'points'}</b><em>{shapeOf(t.weapon) ? 'Tap, then tap a lane to spend it' : 'Tap to spend it · the fight waits'}</em></span>
        <IcNext />
      </button>
    </div>
  );
}

// Calling waves early stacks them on the board: two quick taps must not send two waves (playtest 2: the gate
// fell from full within a minute of mashing the button), so a call needs a moment before the next.
const CALL_GAP_MS = 2500;
let lastCall = -1e9;

function WaveBar(): JSX.Element {
  void rev.value;
  const f = run!.fight;
  const p = f.nextWave();
  const m = useMsg();
  if (!f.started) {
    // the first tower placed sends wave 1 (board.tsx confirmGhost)
    return (
      <div class="rg-bar">
        {m ? <Msg t={m} /> : <p class="rg-bar-t">You have <b>{gold(f.gold)} gold</b>. Drag a weapon onto a lit pad. Wave 1 comes when your first tower stands.</p>}
      </div>
    );
  }
  const cb = f.callBonus;
  const groups = p.groups.slice(0, 3).map((g) => `${g.count} ${g.kind}`).join(' · ');
  return (
    <div class={`rg-bar is-${p.kind}`}>
      {m ? <Msg t={m} /> : <div class="rg-bar-t">
        <b>Next: wave {p.wave}{p.kind !== 'normal' ? ` · ${p.kind}` : ''}{Number.isFinite(f.nextWaveIn) ? ` · ${Math.ceil(f.nextWaveIn)}s` : ''}</b>
        <span>{groups}</span>
      </div>}
      <button type="button" class="rg-btn rg-bar-go" aria-disabled={!cb.ok}
        aria-label={cb.ok ? `Call wave ${p.wave} now for ${Math.floor(cb.gold)} gold` : 'Call now: not possible yet'}
        onClick={() => { if (performance.now() - lastCall < CALL_GAP_MS) { say('Wave called. Give it a moment before calling the next.', 'bad'); return; } lastCall = performance.now(); done(f.callWave()); }}>
        <span class="rg-2l"><b>Call now</b><em>{cb.ok ? `+${Math.floor(cb.gold)} gold` : 'not yet'}</em></span>
      </button>
    </div>
  );
}

function PlaceBar({ weapon }: { weapon: WeaponId }): JSX.Element {
  void rev.value;
  const f = run!.fight;
  const g = ghostTile.value;
  const q = f.placeQuote();
  let line: string;
  let ok = false;
  if (!q.ok || !q.afford) line = q.reason;
  else if (!g) line = 'Tap a lit pad by the lane.';
  else if (!f.buildable(g.c, g.r)) line = 'Not there: use a lit pad.';
  else if (f.towerAt(g.c, g.r)) line = 'Taken: use a free lit pad.';
  else { ok = true; line = 'Place, or tap another pad.'; }
  // what the weapon does gives way to the bar's own line as soon as that line says why not (a refused pad, gold)
  const m0 = useMsg();
  const m = m0 && !(m0.kind === 'weapon' && !ok) ? m0 : null;
  // a tower in the hand: no buttons, only where it goes when the finger lets go
  if (drag.value) {
    const dl = !g ? 'Carry it to a lit pad. Let go here to put it back.' : ok ? 'Let go to place it here.' : line;
    return (
      <div class="rg-bar is-place is-drag">
        <div class="rg-bar-t"><b>{wshort(weapon)} · {gold(q.cost)} gold</b><span class={ok || !g ? '' : 'is-bad'}>{dl}</span></div>
      </div>
    );
  }
  return (
    <div class="rg-bar is-place">
      {m ? <Msg t={m} /> : <div class="rg-bar-t"><b>{wshort(weapon)} · {gold(q.cost)} gold</b><span class={ok ? '' : 'is-bad'}>{line}</span></div>}
      <button type="button" class="rg-btn rg-gold rg-bar-go" data-snd="own" aria-disabled={!ok} onClick={() => { if (ok) confirmGhost(); else say(line, 'bad'); }}>Place</button>
      <button type="button" class="rg-btn rg-bar-x" onClick={() => { cancelPlacing(); bump(); }}>Done</button>
    </div>
  );
}

function MoveBar(): JSX.Element {
  void rev.value;
  const r = run!;
  const m = mode.value;
  const f = r.fight;
  const id = m.kind === 'move' ? m.tower : -1;
  const t = f.tower(id);
  const g = ghostTile.value;
  const q = t && g ? moveQuote(f, id, g.c, g.r) : null;
  const ok = !!q && q.ok && q.afford;
  const line = !t ? 'The tower is gone.' : !g ? 'Tap the pad to move it to.' : q ? (ok ? `Costs ${q.cost} gold. Tap again, or Move.` : q.reason) : '';
  const cancel = () => { cancelPlacing(); if (t) selected.value = id; bump(); };
  const msg = useMsg();
  return (
    <div class="rg-bar is-place">
      {msg ? <Msg t={msg} /> : <div class="rg-bar-t"><b>Move {t ? wshort(t.weapon) : ''}</b><span class={ok || !g ? '' : 'is-bad'}>{line}</span></div>}
      <button type="button" class="rg-btn rg-gold rg-bar-go" aria-disabled={!ok} onClick={() => { if (ok) confirmGhost(); else say(line, 'bad'); }}>Move</button>
      <button type="button" class="rg-btn rg-bar-x" onClick={cancel}>Cancel</button>
    </div>
  );
}

/* ---------------------------------------------------------------- the tower panel */

function TowerPanel({ t }: { t: TowerView }): JSX.Element {
  void rev.value;
  const r = run!;
  const f = r.fight;
  const s = t.sheet;
  const [selling, setSelling] = useState(false);
  const byId = new Map(s.lines.map((l) => [l.id, l]));
  const top = t.level >= RULES.levelCap;
  const full = boardFull(f);
  const xpPct = t.xpNext > 0 ? Math.min(100, (t.xp / t.xpNext) * 100) : 100;
  const q1 = f.trainQuote(t.id, 1);
  const qm = f.trainQuote(t.id, 'max');
  const modes = f.modes(t.id);
  const ready = t.pointsFree > 0 ? readyChoice(t.build, t.pointsFree) : null;
  const lanes = t.pointsFree > 0 ? shapeOf(t.weapon)?.lanes ?? [] : [];
  const sell = f.sellValue(t.id);
  const canMove = moveCommand(f) !== null;
  const moveFee = canMove ? moveQuote(f, t.id, t.c, t.r)?.cost ?? null : null;
  // what the tower has become, short enough for the head at 360 px: the synergy, else specialization + second weapon
  const sub = s.synergy?.name ?? [s.spec ? s.spec.keystoneName : null, t.build.secondary ? `+ ${wshort(t.build.secondary)}` : null].filter(Boolean).join(' ');
  const nextMode = (): TargetMode => modes[(modes.indexOf(t.targeting) + 1) % modes.length] ?? 'first';
  const num = (id: string) => byId.get(id);
  const dps = num('dps');
  const msg = useMsg();
  const copy = quickCopy(t);
  return (
    <section class="rg-panel" aria-label={`${wname(t.weapon)} tower`}>
      <div class="rg-p-head">
        <Portrait weapon={t.weapon} spec={s.spec?.id ?? null} secondary={t.build.secondary} class="rg-p-pic" label={wname(t.weapon)} />
        {msg ? <Msg t={msg} /> : <div class="rg-p-name">
          <b>{wshort(t.weapon)}<span> · {sub || 'No form yet'}</span>{t.build.element && <span class="rg-p-elm" style={elStyle(t.build.element)}><EMark el={t.build.element} size={13} label={ELEMENTS[t.build.element].name} /></span>}</b>
          <em class="rg-p-nums rg-num">DPS <b>{dps ? big(dps.value) : '—'}</b> · {num('damage')?.text ?? '—'} dmg · {num('rate')?.text ?? '—'}<span class="rg-p-range"> · range {num('range')?.text ?? '—'}</span></em>
        </div>}
        <div class="rg-p-lv" aria-label={top ? `Level ${t.level}, the highest` : `Level ${t.level}, ${Math.floor(t.xp)} of ${t.xpNext} experience`}>
          <span>Lv <b class="rg-num">{t.level}</b>{top && <em class="rg-p-top"> top</em>}</span>
          <i class={`rg-xp${top ? ' is-top' : ''}`}><i style={{ width: `${xpPct}%` }} /></i>
        </div>
        <button type="button" class="rg-icon" aria-label="Close" onClick={() => selectTower(null)}><IcCross /></button>
      </div>
      {selling ? (
        <div class="rg-p-confirm" role="alertdialog" aria-label="Sell this tower?">
          <p><b>Sell {wshort(t.weapon)} for {gold(sell)} gold?</b><span>Its levels and points are lost.</span></p>
          <button type="button" class="rg-btn rg-danger" data-snd="own" onClick={() => {
            const x = f.sell(t.id);
            if (done(x) && x.ok) { say(`Sold for ${gold(x.refund)} gold`, 'info'); r.lastBought.delete(t.id); selectTower(null); }
            setSelling(false);
          }}>Sell</button>
          <button type="button" class="rg-btn rg-cyan" onClick={() => setSelling(false)}>Keep</button>
        </div>
      ) : (
        <ScrollRow>
          {t.pointsFree > 0 ? (
            <button type="button" class="rg-btn rg-gold rg-p-pts" aria-label={`Build: ${t.pointsFree} ${t.pointsFree === 1 ? 'point' : 'points'} to spend${ready ? ', ' + READY[ready] : ''}`}
              onClick={() => openScreens(t.id, 'build')}>
              <span class="rg-2l"><b><IcStar size={14} />{t.pointsFree} {t.pointsFree === 1 ? 'point' : 'points'}</b><em>{ready ? READY[ready] : 'Build'}</em></span>
            </button>
          ) : (
            <button type="button" class="rg-btn rg-cyan rg-p-pts" onClick={() => openScreens(t.id, 'tower')}>
              <IcTree /><span>Build</span>
            </button>
          )}
          <ElementButton t={t} />
          {lanes.map((n) => <LaneButton key={n.id} t={t} n={n} />)}
          {copy && (
            <button type="button" class="rg-btn rg-gold rg-p-copy" aria-label={`Copy the build of ${copy.label}: ${copy.what}`} onClick={copy.run}>
              <span class="rg-2l rg-2l-left"><em>{copy.head}</em><b>{copy.what}</b></span>
            </button>
          )}
          {top ? (
            <button type="button" class="rg-btn rg-act rg-act-train" aria-disabled="true" onClick={() => say(q1.reason, 'info')}>
              <span class="rg-2l"><em>Train</em><b>Top level</b></span>
            </button>
          ) : (
            <button type="button" class={`rg-btn rg-act rg-act-train${full && q1.afford ? ' rg-gold' : ''}`} aria-disabled={!q1.afford}
              aria-label={`Train to level ${t.level + 1} for ${q1.cost} gold: one more point`}
              onClick={() => { if (done(f.train(t.id, 1))) say(`${wshort(t.weapon)} trained to level ${t.level + 1}: +1 point`, 'level', t.id, 1.6); }}>
              <span class="rg-2l"><em>Train to Lv {t.level + 1}</em><b><IcCoin size={12} />{short(q1.cost)} · +1<IcStar size={11} /></b></span>
            </button>
          )}
          <button type="button" class="rg-btn rg-act" aria-label={`Targeting: ${MODE_NAME[t.targeting] ?? t.targeting}. Tap to change.`}
            onClick={() => { done(f.setTargeting(t.id, nextMode())); }}>
            <IcTarget size={16} /><span class="rg-2l"><em>Target</em><b>{MODE_NAME[t.targeting] ?? t.targeting}</b></span>
          </button>
          {!top && (
            <button type="button" class="rg-btn rg-act rg-act-max" aria-disabled={qm.levels < 2}
              onClick={() => { if (qm.levels < 2) { say(qm.levels === 1 ? 'Gold for one level only: use Train.' : qm.reason, 'bad'); return; } done(f.train(t.id, 'max')); }}>
              <span class="rg-2l"><em>Train max</em><b>{qm.levels >= 2 ? <>to Lv {t.level + qm.levels} · <IcCoin size={12} />{short(qm.cost)}</> : 'not enough gold'}</b></span>
            </button>
          )}
          {canMove && (
            <button type="button" class="rg-btn rg-act" onClick={() => { mode.value = { kind: 'move', tower: t.id }; ghostTile.value = null; bump(); }}>
              <IcMove size={16} /><span class="rg-2l"><em>Move</em><b>{moveFee !== null ? <><IcCoin size={12} />{short(moveFee)}</> : ''}</b></span>
            </button>
          )}
          <i class="rg-p-gap" aria-hidden="true" />
          <button type="button" class="rg-btn rg-act rg-act-sell" onClick={() => setSelling(true)}>
            <span class="rg-2l"><em>Sell</em><b>+<IcCoin size={12} />{short(sell)}</b></span>
          </button>
        </ScrollRow>
      )}
    </section>
  );
}

const READY = { form: 'Form ready', second: '2nd weapon', synergy: 'Synergy ready' } as const;

/** The tower's element: its mark and name, lit with its free element points (they are spent in the tree, never
 *  from here: the owner); or "Element ready" once a form and level 14 allow one; nothing before. One tap: the tree
 *  (or the eight to choose from). */
function ElementButton({ t }: { t: TowerView }): JSX.Element | null {
  const el = t.build.element ?? null;
  if (!el) {
    if (!elementReady(t.build)) return null;
    return (
      <button type="button" class="rg-btn rg-p-el is-ready" aria-label="Element ready: choose one of the eight" onClick={() => openScreens(t.id, 'element')}>
        <span class="rg-2l"><b><Gem size={13} />Element</b><em>ready</em></span>
      </button>
    );
  }
  const def = ELEMENTS[el];
  const free = elementPoints(t.build).free;
  return (
    <button type="button" class={`rg-btn rg-p-el${free > 0 ? ' is-lit' : ''}`} style={elStyle(el)}
      aria-label={`${def.name}${free > 0 ? `: ${free} element ${free === 1 ? 'point' : 'points'} to spend` : ''}. Open its tree.`}
      onClick={() => openScreens(t.id, 'element')}>
      <span class="rg-2l"><b><EMark el={el} size={14} />{def.name}</b><em>{free > 0 ? `${free} ${free === 1 ? 'point' : 'points'}` : 'Tree'}</em></span>
    </button>
  );
}

/** One lane of the tower in one tap: its icon and steps; full or out of points says so by its look. */
function LaneButton({ t, n }: { t: TowerView; n: NodeDef }): JSX.Element {
  const rank = t.build.ranks[n.id] ?? 0;
  const max = n.ranks.length;
  const full = rank >= max;
  const cost = n.cost[rank] ?? 1;
  const poor = !full && t.pointsFree < cost;
  const lane = n.lane ?? 'spread';
  return (
    <button type="button" class={`rg-btn rg-p-lane ln-${lane}${full ? ' is-full' : ''}${poor ? ' is-poor' : ''}`} data-snd="own"
      aria-label={`${n.name}: ${rank} of ${max}${full ? ', full' : `. Tap to buy one step: ${n.ranks[rank]?.text ?? ''}`}`}
      onClick={() => {
        if (full) { say(`${n.name} is full.`, 'info'); return; }
        const why = makeHost(t.id).buy(n.id);
        if (why) say(why, 'bad');
      }}>
      <LaneIcon lane={lane} /><b class="rg-num">{full ? 'MAX' : rank}</b>
    </button>
  );
}

/** The build the player copied last for this weapon, offered again in one tap while this tower has points and
 *  the copy would buy something: what it buys (and the second weapon with its price) is on the button. The
 *  copy goes through the tower screens' host, the same commands a tap on a node uses. */
function quickCopy(t: TowerView): { label: string; head: string; what: string; run: () => void } | null {
  const r = run!;
  const lead = r.copyLead.get(t.weapon);
  if (lead === undefined || lead === t.id || t.pointsFree <= 0) return null;
  const src = copySources(t.id).find((s) => s.key === lead);
  if (!src) return null;
  const plan = planCopy(t.build, src.build);
  if (plan.ranks === 0 && !plan.secondary) return null;
  const ranks = `${plan.ranks} ${plan.ranks === 1 ? 'rank' : 'ranks'}`;
  // with the second weapon its price is on the button: the tap is the confirmation
  const head = plan.secondary ? `Copy + ${wshort(plan.secondary)}` : `Copy ${src.label.replace(wname(t.weapon), wshort(t.weapon))}`;
  const what = plan.secondary ? `${plan.secondaryCost} pts + ${ranks}` : ranks;
  return {
    label: src.label, head, what,
    run: () => {
      const host = makeHost(t.id);
      const res = runCopy(plan, host);
      const left = planCopy(host.build(), src.build);
      say(res.error ? `${copySummary(left, res, plan.secondary)} Stopped: ${res.error}` : copySummary(left, res, plan.secondary), res.error ? 'bad' : 'info', undefined, 4);
    },
  };
}

/** The action row. On narrow screens it scrolls sideways inside itself; a fade and a chevron mark each side
 *  that has more (shape, not colour alone). */
function ScrollRow({ children }: { children: ComponentChildren }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const read = () => {
    const el = ref.current;
    if (!el) return;
    const l = el.scrollLeft > 2, r = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
    setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.addEventListener('scroll', read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', read); ro.disconnect(); };
  }, []);
  useEffect(read);
  return (
    <div class={`rg-p-wrap${edge.l ? ' more-l' : ''}${edge.r ? ' more-r' : ''}`}>
      <div class="rg-p-row" ref={ref}>{children}</div>
      <span class="rg-p-more is-l" aria-hidden="true"><IcNext size={18} /></span>
      <span class="rg-p-more is-r" aria-hidden="true"><IcNext size={18} /></span>
    </div>
  );
}

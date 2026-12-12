// The targeting choice (concept/docs/next/SCREENS.md ui-3; the owner: nine modes, Crowd only for area weapons): one
// tap on the tower panel's Target button turns the panel into two rows, Order and Hunt; a tap on a mode sets it and
// turns the rows back into the panel. The modes come from the fight (FightView.modes: Crowd where the weapon is an
// area weapon), the weapon's own pick from DEFAULT_TARGETING, the names from TARGET_LABELS.
import type { JSX } from 'preact';
import { DEFAULT_TARGETING, TARGET_LABELS, type TargetMode, type TowerView } from '../sim';
import { FMark } from './foes';
import { IcStar, wshort } from './common';
import { bump, done, run, say, targetPicker } from './store';

const ORDER: readonly TargetMode[] = ['first', 'last', 'strong', 'weak'];
const inOrder = (m: TargetMode): boolean => ORDER.includes(m);

export function TargetPicker({ t }: { t: TowerView }): JSX.Element {
  const f = run!.fight;
  const offered: readonly TargetMode[] = f.modes(t.id).filter((m) => m !== 'near');
  const order = ORDER.filter((m) => offered.includes(m));
  const hunt = offered.filter((m) => !inOrder(m));
  const mine = DEFAULT_TARGETING[t.weapon];
  const now = t.targeting === 'near' ? 'first' : t.targeting;
  const pick = (m: TargetMode) => {
    if (m !== now) { if (done(f.setTargeting(t.id, m))) say(`${wshort(t.weapon)} aims: ${TARGET_LABELS[m]}`, 'info'); }
    targetPicker.value = null; bump();
  };
  const btn = (m: TargetMode) => (
    <button key={m} type="button" class={`rg-btn rg-tg-b${m === now ? ' is-on' : ''}`} aria-pressed={m === now}
      aria-label={`${TARGET_LABELS[m]}${m === mine ? ', the weapon\'s own pick' : ''}`} onClick={() => pick(m)}>
      {m === mine && <span class="rg-tg-def"><IcStar size={10} /></span>}
      <FMark set="target" id={m} size={16} /><b>{TARGET_LABELS[m]}</b>
    </button>
  );
  return (
    <section class="rg-tg" aria-label={`${wshort(t.weapon)}: what it aims at`}>
      <div class={`rg-tg-row is-${order.length}`}><span class="rg-tg-lbl">Order<small>where</small></span>{order.map(btn)}</div>
      <div class={`rg-tg-row is-${hunt.length}`}><span class="rg-tg-lbl">Hunt<small>else First</small></span>{hunt.map(btn)}</div>
    </section>
  );
}

/** The Target button on the tower panel: the mode's mark and name. */
export function TargetButton({ t }: { t: TowerView }): JSX.Element {
  const m = t.targeting === 'near' ? 'first' : t.targeting;
  return (
    <button type="button" class="rg-btn rg-act rg-act-tg" aria-label={`Targeting: ${TARGET_LABELS[m]}. Tap to choose.`}
      onClick={() => { targetPicker.value = t.id; bump(); }}>
      <FMark set="target" id={m} size={16} /><span class="rg-2l"><em>Target</em><b>{TARGET_LABELS[m]}</b></span>
    </button>
  );
}

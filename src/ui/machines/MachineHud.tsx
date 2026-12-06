// Machine mode: HUD pieces. The world age with the tree's three ages (what is open, how long until the next),
// the badge for waiting item picks, the stash button with its count (it pulses while an item could be fitted),
// and the chip for machines with unspent points (one tap selects the next of them).
import type { JSX } from 'preact';
import * as S from '../store';
import * as M from './store';
import { MASTERY_RULES } from '../../mastery/data/rules';
import { levelCap } from '../../mastery/model';
import { AGES, clockFirstWave, clockLastWave } from '../../data/ages';
import { ItemMark } from './parts';

const short = (name: string): string => name.replace(/ Age$/, '');

/** "INDUSTRIAL · 57 waves to Modern" with a bar; on the boss wave the age boss's name. Tap: what the age opens. */
export function MachineWorld(): JSX.Element {
  const wa = S.worldAge.value;
  const ck = S.clock.value;
  const ages = MASTERY_RULES.worldAges;
  const a = Math.max(0, Math.min(ages.length - 1, wa - ck.firstAge));
  const last = a >= ages.length - 1;
  const left = S.wavesToAdvance.value;
  const bossNow = isFinite(left) && left === 0;
  const first = clockFirstWave(ck, wa);
  const end = clockLastWave(ck, wa);
  const wave = Math.max(1, S.wave.value);
  const frac = last ? 1 : Math.max(0, Math.min(1, (wave - first) / Math.max(1, ck.ageWaves)));
  const bossWave = !last && (bossNow || wave === end);
  const toGo = isFinite(left) ? Math.max(0, left) : 0;
  const label = last ? `World: ${ages[a].name}, the last age. Machines hold ${levelCap(a)} points`
    : `World: ${ages[a].name}, ${bossWave ? `boss wave, ${AGES[wa]?.boss ?? 'age boss'}` : `${toGo} waves until the ${ages[a + 1].name}`}. Machines hold ${levelCap(a)} points. Tap for what the age opens`;
  return (
    <button class="ag-wa mh-wa" aria-label={label} onClick={() => M.act().ageInfo()}>
      <span class="ag-wa-top">
        <span class="mh-pips" aria-hidden="true">{ages.map((_, i) => <i key={i} class={i <= a ? 'on' : ''} />)}</span>
        <span class="ag-wa-name">{short(ages[a].name).toUpperCase()}</span>
      </span>
      <span class={'ag-wa-l2' + (bossWave ? ' boss' : '')}>
        {last ? 'Endless' : bossWave ? (AGES[wa]?.boss ?? 'Age boss') : <><b class="ag-tab">{toGo}</b> <span class="ag-wa-w">{toGo === 1 ? 'wave' : 'waves'} </span>to {short(ages[a + 1].name)}</>}
      </span>
      <span class="ag-wa-bar"><i style={{ transform: `scaleX(${frac})` }} /></span>
    </button>
  );
}

/** Waiting item picks, the stash, machines with points. Each hidden at zero (the stash while it is empty). */
export function MachineBadges(): JSX.Element {
  const picks = S.perksWaiting.value;
  const epic = S.epicWaiting.value > 0;
  const stash = M.stashCount.value;
  const fittable = M.stashFittable.value;
  const pts = M.pointsWaiting.value;
  return (
    <>
      {picks > 0 && (
        <button class={'ag-hbadge perk' + (epic ? ' epic' : '')} onClick={() => M.act().openItems()}
          aria-label={`${picks} item ${picks === 1 ? 'pick' : 'picks'} waiting${epic ? ', one epic' : ''}. Choose now`}>
          <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2L12 8L18 10L12 12L10 18L8 12L2 10L8 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
          <b class="ag-tab">{picks}</b><span class="ag-hbadge-t">{picks === 1 ? 'item' : 'items'}</span>
        </button>
      )}
      {stash > 0 && (
        <button class={'ag-hbadge mh-stash' + (fittable > 0 ? ' fit' : '')} onClick={() => M.act().openStash()}
          aria-label={`Stash: ${stash} ${stash === 1 ? 'item' : 'items'}${fittable > 0 ? `, ${fittable} can be fitted now` : ''}. Open`}>
          <ItemMark rarity="rare" size={16} /><b class="ag-tab">{stash}</b><span class="ag-hbadge-t">stash</span>
        </button>
      )}
      {pts > 0 && (
        <button class="ag-hbadge picks mh-pts" onClick={() => M.act().nextWithPoints()}
          aria-label={`${pts} ${pts === 1 ? 'machine has' : 'machines have'} points to spend. Show the next one`}>
          <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4V16M4 10H16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" /></svg>
          <b class="ag-tab">{pts}</b>
          <span class="ag-hbadge-t mh-long">{pts === 1 ? 'machine has points' : 'machines have points'}</span>
          <span class="ag-hbadge-t mh-short">with points</span>
        </button>
      )}
    </>
  );
}

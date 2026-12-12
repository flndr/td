// A tapped enemy: its card in the dock (like a tower's panel: the board keeps its size and nothing covers it) and,
// on a tap of the card, its details in a sheet under the HUD. The card: name and rank, health and shield with their
// numbers, armour and speed, and the element statuses on it (the three fullest meters as chips with a fill bar,
// then "+n"; Frozen when frozen). The details: every number in words. Element names and meters come from the data.
// concept/docs/next/SCREENS.md (the enemy card), SCREENS_ELEMENTS.md (statuses).
import type { JSX } from 'preact';
import { ELEMENT_IDS, type ElementId } from '../contract';
import { ELEMENTS } from '../data';
import { WORLD_ART } from '../art/world';
import { ST_FROZEN, ST_PULLED, ST_SLOWED, ST_STUNNED, type EnemyView } from '../sim';
import { EMark, elStyle } from '../ui/emark';
import { IcCross, big } from './common';
import { bump, enemyDetails, rev, run, say, selectedEnemy } from './store';

/** The enemy's name as the art names it ("Trooper"), else its kind. */
export function enemyName(e: EnemyView): string {
  const art = WORLD_ART;
  const n = e.kind === 'boss' ? art?.boss?.name : (art?.units as Record<string, { name?: string }> | undefined)?.[e.kind]?.name;
  return n ?? e.kind[0].toUpperCase() + e.kind.slice(1);
}
const RANK: Record<string, string> = { elite: 'Elite', champion: 'Champion', boss: 'Boss' };

/** The element statuses on an enemy, fullest first: element, fill 0..1. */
export function statusesOf(e: EnemyView, now = 0): { el: ElementId; fill: number; stacks: number; left: number }[] {
  const bits = e.elements ?? 0;
  const fill = e.elementFill;
  if (!bits || !fill) return [];
  const stacks = e.elementStacks, until = e.elementUntil;
  const out: { el: ElementId; fill: number; stacks: number; left: number }[] = [];
  for (let i = 0; i < ELEMENT_IDS.length; i++) {
    if (!(bits & (1 << i))) continue;
    out.push({ el: ELEMENT_IDS[i], fill: Math.max(0, Math.min(1, fill[i] ?? 0)), stacks: Math.round(stacks?.[i] ?? 0), left: Math.max(0, (until?.[i] ?? 0) - now) });
  }
  return out.sort((a, b) => b.fill - a.fill);
}

const pct = (x: number): string => `${Math.round(x * 100)}%`;
let lastName = '';

/** Forgets the tapped enemy (and its details). */
export function dropEnemy(): void { selectedEnemy.value = null; enemyDetails.value = false; bump(); }

export function EnemyCard({ id }: { id: number }): JSX.Element | null {
  void rev.value;
  const f = run?.fight;
  const e = f?.enemy(id) ?? null;
  if (!e) {
    // dead or through the gate: said once on the message line, then the tray comes back
    queueMicrotask(() => { if (selectedEnemy.value === id) { say(`${lastName || 'The enemy'} is gone.`, 'info'); dropEnemy(); } });
    return null;
  }
  const name = enemyName(e);
  lastName = name;
  const st = statusesOf(e);
  const frozen = (e.status & ST_FROZEN) !== 0;
  const hpPct = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 0;
  return (
    <section class="rg-en" aria-label={`${name}${RANK[e.rank] ? ', ' + RANK[e.rank] : ''}`}>
      <button type="button" class="rg-en-b" aria-label={`${name}: details`} onClick={() => { enemyDetails.value = true; bump(); }}>
        <span class="rg-en-name"><b>{name}</b>{RANK[e.rank] && <span class="rg-en-tier">{RANK[e.rank]}</span>}{frozen && <em class="rg-en-frozen">Frozen</em>}{(e.status & ST_PULLED) !== 0 && <em class="rg-en-frozen is-pulled">Pulled</em>}</span>
        {e.maxShield > 0 && (
          <span class="rg-en-bar is-sh"><i><i style={{ width: `${Math.max(0, e.shield / e.maxShield) * 100}%` }} /></i><span>{big(e.shield)}<small>/{big(e.maxShield)}</small></span></span>
        )}
        <span class="rg-en-bar is-hp"><i><i style={{ width: `${hpPct * 100}%` }} /></i><span>{big(e.hp)}<small>/{big(e.maxHp)}</small></span></span>
        <span class="rg-en-chips">
          {e.armor > 0 && <span class="rg-en-c is-armour">Armour {big(e.armor)}</span>}
          {e.speed !== undefined && <span class="rg-en-c is-speed">Speed {e.speed.toFixed(1)}/s{(e.status & (ST_SLOWED | ST_STUNNED)) ? ' · slowed' : ''}</span>}
          {st.slice(0, 3).map((s) => (
            <span key={s.el} class={`rg-en-c is-el${s.el === 'frost' && frozen ? ' is-top' : ''}`} style={{ ...elStyle(s.el), '--f': pct(s.fill) }}
              aria-label={`${ELEMENTS[s.el].meter} ${pct(s.fill)}`}>
              <EMark el={s.el} size={13} />{st.length === 1 ? `${ELEMENTS[s.el].meter} ` : ''}{pct(s.fill)}
            </span>
          ))}
          {st.length > 3 && <span class="rg-en-c" aria-label={`${st.length - 3} more`}>+{st.length - 3}</span>}
        </span>
      </button>
      <button type="button" class="rg-icon" aria-label="Close" onClick={dropEnemy}><IcCross /></button>
    </section>
  );
}

/** Every number of the tapped enemy in words, in a sheet under the HUD (the top of the board stays in view). */
export function EnemyDetails(): JSX.Element | null {
  void rev.value;
  const id = selectedEnemy.value;
  if (id === null || !enemyDetails.value) return null;
  const e = run?.fight.enemy(id) ?? null;
  if (!e) return null;
  const name = enemyName(e);
  const st = statusesOf(e, run?.fight.time ?? 0);
  const frozen = (e.status & ST_FROZEN) !== 0;
  const pulled = (e.status & ST_PULLED) !== 0;
  const close = () => { enemyDetails.value = false; bump(); };
  return (
    <div class="rg-scrim is-under-hud is-light" onClick={(ev) => { if (ev.target === ev.currentTarget) close(); }}>
      <div class="rg-sheet rg-ed-sheet" role="dialog" aria-label={`${name}: details`}>
        <div class="rg-sheet-body rg-ed">
          <div class="rg-ed-h"><b>{RANK[e.rank] ? `${RANK[e.rank]} ` : ''}{name}</b><span>Wave {e.wave}</span></div>
          <ul class="rg-ed-list">
            <li><b>Health {big(e.hp)}</b> of {big(e.maxHp)}</li>
            {e.maxShield > 0 && <li><b>Shield {big(e.shield)}</b> of {big(e.maxShield)}</li>}
            {e.armor > 0 && <li><b>Armour {big(e.armor)}</b>: every hit loses that much</li>}
            {e.speed !== undefined && <li><b>Speed {e.speed.toFixed(1)}</b> tiles a second{frozen ? ' · frozen now' : (e.status & ST_SLOWED) ? ' · slowed now' : ''}{pulled ? ' · pulled back now' : ''}</li>}
            <li class="is-sec">{st.length ? 'Elements on it' : 'No element on it'}</li>
            {st.map((s) => (
              <li key={s.el} class="is-el" style={elStyle(s.el)}>
                <EMark el={s.el} kind="meter" size={16} />
                <span><b>{ELEMENTS[s.el].meter} {pct(s.fill)}</b>{s.stacks > 0 ? ` · ${s.stacks} ${s.stacks === 1 ? 'stack' : 'stacks'}` : ''}{s.left > 0 ? ` · ${s.left < 10 ? s.left.toFixed(1) : Math.round(s.left)} s left` : ''} · {ELEMENTS[s.el].name}{s.el === 'frost' && frozen ? ' · frozen' : ''}{s.el === 'gravity' && pulled ? ' · pulled' : ''}
                  <i class="rg-ed-fill"><i style={{ width: pct(s.fill) }} /></i></span>
              </li>
            ))}
          </ul>
        </div>
        <div class="rg-sheet-foot"><button type="button" class="rg-btn rg-cyan rg-wide" onClick={close}>Back to the fight</button></div>
      </div>
    </div>
  );
}

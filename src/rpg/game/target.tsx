// What a tower aims at (TOWER_UI.md 2.5, the lead's table in TOWER_UI_BUILD.md). The card's Aim button shows the
// current mode; a tap turns row 2 into back, the weapon's three usual modes and "All nine". "All nine" shows the
// 3 x 3 grid in the drawer's frame with a star on the usual three and the switch "Also set my other N". A new tower
// starts on the mode the player chose last for its weapon in this run (adoptLastAim), else on the weapon's own.
// The modes come from the fight (f.modes: Crowd only for area weapons): no fight rule changes here.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import type { WeaponId } from '../contract';
import { TARGET_LABELS, TARGET_MODES, type TargetMode, type TowerView } from '../sim';
import { FMark } from './foes';
import { IcCheck, IcStar, wshort } from './common';
import { closeScreens, drawerAim } from './screens';
import { bump, done, noteAim, rev, run, say, targetPicker, type Run } from './store';

/** The three usual modes per weapon, its own default first (the lead's ruling). */
export const USUAL: Readonly<Record<WeaponId, readonly TargetMode[]>> = {
  gunner: ['first', 'weak', 'fast'],
  cannon: ['thickest', 'first', 'armoured'],
  missile: ['thickest', 'strong', 'first'],
  railgun: ['strong', 'armoured', 'first'],
  arc: ['first', 'shielded', 'thickest'],
  beam: ['strong', 'first', 'shielded'],
  plasma: ['shielded', 'first', 'strong'],
};
/** Words short enough for a 46 px button. */
const TINY: Readonly<Record<TargetMode, string>> = {
  first: 'First', last: 'Last', strong: 'Strong', weak: 'Weak', fast: 'Fast', support: 'Support',
  shielded: 'Shield', armoured: 'Armour', thickest: 'Crowd', near: 'First',
};
const cur = (t: TowerView): TargetMode => (t.targeting === 'near' ? 'first' : t.targeting);

/** Sets the mode of one tower (and, with `others`, of every other tower of its weapon); remembers it for new
 *  towers of that weapon. Returns how many other towers changed. */
function setAim(t: TowerView, m: TargetMode, others: boolean): number {
  const f = run!.fight;
  let n = 0;
  if (m !== cur(t) && !done(f.setTargeting(t.id, m))) return 0;
  if (others) {
    for (const o of f.towers) {
      if (o.id === t.id || o.weapon !== t.weapon || cur(o) === m || !f.modes(o.id).includes(m)) continue;
      if (f.setTargeting(o.id, m).ok) n++;
    }
  }
  noteAim(t.weapon, m);
  say(`${wshort(t.weapon)} aims: ${TARGET_LABELS[m]}${n ? `, and ${n} more` : ''}`, 'info');
  bump();
  return n;
}

/** Row 2's Aim button: the mode's mark and short word. */
export function AimButton({ t }: { t: TowerView }): JSX.Element {
  void rev.value;   // redraw with the fight: this component reads other signals, so a parent's redraw alone does not reach it
  const m = cur(t);
  return (
    <button type="button" class="rg-btn rg-c-b rg-c-aimb" aria-label={`Aims at: ${TARGET_LABELS[m]}. Tap to change.`}
      onClick={() => { targetPicker.value = t.id; bump(); }}>
      <span class="rg-2l"><em>Aim</em><b><FMark set="target" id={m} size={12} />{TINY[m]}</b></span>
    </button>
  );
}

/** Row 2 while aiming: back | the three usual modes (mark over word, the current one lit) | All nine. */
export function AimRow({ t }: { t: TowerView }): JSX.Element {
  void rev.value;   // redraw with the fight: this component reads other signals, so a parent's redraw alone does not reach it
  const f = run!.fight;
  const offered = f.modes(t.id);
  const usual = USUAL[t.weapon].filter((m) => offered.includes(m));
  const now = cur(t);
  const back = () => { targetPicker.value = null; bump(); };
  return (
    <div class="rg-c-aim" role="group" aria-label={`${wshort(t.weapon)}: what it aims at`}>
      <button type="button" class="rg-btn rg-c-back" aria-label="Back" onClick={back}><IcBack /></button>
      {usual.map((m) => (
        <button key={m} type="button" class={`rg-btn rg-c-b${m === now ? ' is-on' : ''}`} aria-pressed={m === now}
          onClick={() => { setAim(t, m, false); targetPicker.value = null; bump(); }}>
          <span class="rg-2l rg-c-mode"><FMark set="target" id={m} size={15} /><b>{TARGET_LABELS[m]}</b></span>
        </button>
      ))}
      <button type="button" class={`rg-btn rg-c-b${usual.includes(now) ? '' : ' is-on'}`}
        aria-label={`All nine modes${usual.includes(now) ? '' : `: now ${TARGET_LABELS[now]}`}`}
        onClick={() => { targetPicker.value = null; drawerAim(t.id, () => <AimNine id={t.id} />); bump(); }}>
        <span class="rg-2l"><em>All</em><b>nine</b></span>
      </button>
    </div>
  );
}

/** The grid of nine in the drawer: a star on the usual three; the switch "Also set my other N"; a tap sets the
 *  mode and closes the drawer. Crowd stays in its place for every weapon, refused where the fight does not offer
 *  it, so the grid keeps its shape. */
export function AimNine({ id }: { id: number }): JSX.Element | null {
  const [also, setAlso] = useState(false);
  const f = run?.fight;
  const t = f?.tower(id);
  if (!f || !t) return null;
  const offered = f.modes(t.id);
  const usual = USUAL[t.weapon];
  const now = cur(t);
  const same = f.towers.filter((o) => o.weapon === t.weapon && o.id !== t.id).length;
  const name = wshort(t.weapon);
  return (
    <div class="rg-nine-wrap">
      <div class="rg-nine" role="group" aria-label={`What ${name} aims at`}>
        {TARGET_MODES.map((m) => {
          const ok = offered.includes(m);
          return (
            <button key={m} type="button" class={`rg-btn rg-nine-b${m === now ? ' is-on' : ''}`} aria-pressed={m === now} aria-disabled={!ok}
              aria-label={`${TARGET_LABELS[m]}${usual.includes(m) ? ', one of the usual three' : ''}${ok ? '' : ': only Cannon, Missile Launcher and Arc aim at crowds'}`}
              onClick={() => {
                if (!ok) { say('Only Cannon, Missile Launcher and Arc aim at crowds.', 'bad'); return; }
                setAim(t, m, also);
                closeScreens();
              }}>
              {usual.includes(m) && <span class="rg-nine-fav"><IcStar size={9} /></span>}
              <FMark set="target" id={m} size={15} /><b>{TARGET_LABELS[m]}</b>
            </button>
          );
        })}
      </div>
      {same > 0 && (
        <button type="button" class={`rg-nine-also${also ? ' is-on' : ''}`} role="switch" aria-checked={also} onClick={() => setAlso(!also)}>
          <i class="rg-nine-check">{also && <IcCheck size={14} />}</i>
          {same === 1 ? `Also set my other ${name}` : `Also set my other ${same} ${name}s`}
        </button>
      )}
      <p class="rg-nine-hint"><IcStar size={9} /> The usual three. New {name}s start on your last pick.</p>
    </div>
  );
}

/** Seen tower ids per run: a tower not seen before is new and takes the last aim of its weapon. */
const seen = new WeakMap<Run, Set<number>>();
/** Gives every tower placed since the last call the aim the player chose last for its weapon in this run. The
 *  towers standing when a run is first seen (a loaded save) are left as they are. Called by the dock. */
export function adoptLastAim(r: Run): void {
  const f = r.fight;
  let s = seen.get(r);
  if (!s) { seen.set(r, new Set(f.towers.map((t) => t.id))); return; }
  if (s.size === f.towers.length && f.towers.every((t) => s!.has(t.id))) return;
  for (const t of f.towers) {
    if (s.has(t.id)) continue;
    s.add(t.id);
    const m = r.lastAim.get(t.weapon);
    if (m && m !== cur(t) && f.modes(t.id).includes(m)) f.setTargeting(t.id, m);
  }
  // ids of towers sold or taken back are dropped so the set stays small; a new id is never reused
  if (s.size > f.towers.length + 16) { const live = new Set(f.towers.map((t) => t.id)); for (const id of s) if (!live.has(id)) s.delete(id); }
}

const IcBack = ({ size = 18 }: { size?: number }) => (
  <svg class="rg-ic" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M15 5L8 12L15 19" />
  </svg>
);

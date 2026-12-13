// The tower's card in the dock (TOWER_UI.md section 3, direction A). The dock keeps its height and becomes the
// tower: row 1 is the picture, the name block (level, damage a second, firing or waiting, the experience bar),
// Next and close; row 2 is six buttons, always these, always in this order: Skills, Train +1, Max, Aim, Move,
// Sell. Points are spent in the skills drawer only (SKILLS' screens.tsx), never from the card. Aim turns row 2
// into the three usual modes; Sell turns it into the question.
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { TowerView } from '../sim';
import { RULES, ELEMENTS } from '../data';
import { Portrait } from '../ui/portrait';
import { EMark, Gem, elStyle } from '../ui/emark';
import { useHold } from '../ui/hold';
import { IcCoin, IcCross, IcMove, IcNext, IcStar, big, gold, short, wname, wshort } from './common';
import { closeScreens, toggleScreens } from './screens';
import { nextTower, towerNeeds } from './needs';
import { AimButton, AimRow } from './target';
import {
  bump, done, ghostTile, mode, moveCommand, moveQuote, rev, run, say, screensOpen, selectTower, targetPicker,
} from './store';
import './card.css';

/** What the tower has become, short enough for the head: its form (or "no form yet") and its second weapon. */
function formLine(t: TowerView): string {
  const s = t.sheet;
  const form = s.synergy?.name ?? s.spec?.keystoneName ?? 'no form yet';
  return t.build.secondary ? `${form} + ${wshort(t.build.secondary)}` : form;
}

export function TowerCard({ t }: { t: TowerView }): JSX.Element {
  void rev.value;
  const [selling, setSelling] = useState(false);
  const aiming = targetPicker.value === t.id;
  // a sale or an aim row of another tower never carries over
  useEffect(() => { setSelling(false); }, [t.id]);
  return (
    <section class="rg-tc" aria-label={`${wname(t.weapon)} tower`}>
      <CardHead t={t} />
      {selling ? <SellRow t={t} onKeep={() => setSelling(false)} /> : aiming ? <AimRow t={t} /> : <Actions t={t} onSell={() => { setSelling(true); }} />}
    </section>
  );
}

/* ---------------------------------------------------------------- row 1 */

function CardHead({ t }: { t: TowerView }): JSX.Element {
  const f = run!.fight;
  const s = t.sheet;
  const top = t.level >= RULES.levelCap;
  const xpPct = top ? 100 : t.xpNext > 0 ? Math.min(100, (t.xp / t.xpNext) * 100) : 100;
  const dps = s.lines.find((l) => l.id === 'dps');
  const firing = t.activity !== 'idle' || t.target >= 0;
  const next = nextTower(f, t.id);
  const open = () => toggleScreens(t.id);
  const el = t.build.element ?? null;
  return (
    <div class="rg-c1">
      <button type="button" class="rg-c-pic" aria-label={`Open the skills of this ${wname(t.weapon)}`} onClick={open}>
        <Portrait weapon={t.weapon} spec={s.spec?.id ?? null} secondary={t.build.secondary} class="rg-c-art" label={wname(t.weapon)} />
      </button>
      <button type="button" class="rg-c-name" aria-label={`${wname(t.weapon)}, ${formLine(t)}, level ${t.level}. Open its skills.`} onClick={open}>
        <b>{wshort(t.weapon)}<span> · {formLine(t)}</span>{el && <span class="rg-c-elm" style={elStyle(el)}><EMark el={el} size={13} label={ELEMENTS[el].name} /></span>}</b>
        <em class="rg-num">
          Lv <b class="rg-c-lv">{t.level}</b>{top && <span class="rg-c-top">top</span>} · <b>{dps ? big(dps.value) : '0'}</b> dmg/s · <i class={`rg-c-dot${firing ? ' is-on' : ''}`} aria-hidden="true" />{firing ? 'firing' : 'waiting'}
        </em>
        <i class={`rg-c-xp${top ? ' is-top' : ''}`} aria-hidden="true"><i style={{ width: `${xpPct}%` }} /></i>
      </button>
      {next !== null ? (
        <button type="button" class="rg-btn rg-c-next" aria-label="Next: the nearest tower with something to spend" onClick={() => selectTower(next)}>
          <IcStar size={12} />Next<IcNext size={14} />
        </button>
      ) : <span />}
      <button type="button" class="rg-icon rg-c-x" aria-label="Close" onClick={() => selectTower(null)}><IcCross /></button>
    </div>
  );
}

/* ---------------------------------------------------------------- row 2 */

function Actions({ t, onSell }: { t: TowerView; onSell: () => void }): JSX.Element {
  return (
    <div class="rg-c2">
      <SkillsButton t={t} />
      <TrainButton t={t} />
      <MaxButton t={t} />
      <AimButton t={t} />
      <MoveButton t={t} />
      <button type="button" class="rg-btn rg-c-b rg-c-sell" aria-label={`Sell for ${gold(run!.fight.sellValue(t.id))} gold`} onClick={onSell}>
        <span class="rg-2l"><em>Sell</em><b>+{short(run!.fight.sellValue(t.id))}</b></span>
      </button>
    </div>
  );
}

function SkillsButton({ t }: { t: TowerView }): JSX.Element {
  void rev.value;   // redraw with the fight: this component reads other signals, so a parent's redraw alone does not reach it
  const n = towerNeeds(t);
  const open = screensOpen.value?.tower === t.id;
  if (open) {
    return (
      <button type="button" class="rg-btn rg-cyan rg-c-skl" aria-label="Close the skills" aria-expanded="true" onClick={() => closeScreens()}>
        <span class="rg-2l"><b><IcDown />Close</b><em>the skills</em></span>
      </button>
    );
  }
  const mark = n.points > 0 ? <><IcStar size={13} />{n.points} </>
    : n.elementPoints > 0 ? <><span class="rg-c-gem" style={elStyle(n.element)}><Gem size={13} /></span>{n.elementPoints} </>
    : n.elementReady ? <><Gem size={13} /> </> : null;
  return (
    <button type="button" class={`rg-btn rg-c-skl${n.any ? ' rg-gold' : ''}`} aria-expanded="false"
      aria-label={`Skills: ${n.reason || 'lanes, form, element'}`} onClick={() => toggleScreens(t.id)}>
      <span class="rg-2l"><b>{mark}Skills</b><em>{line2(n)}</em></span>
    </button>
  );
}

/** The Skills button's second line: the reason, without the number the first line already shows (a 98 px button
 *  holds "points to spend", not "12 points to spend"). */
function line2(n: ReturnType<typeof towerNeeds>): string {
  if (!n.reason) return 'Lanes, form, element';
  if (n.choice === null && n.points > 0) return 'points to spend';
  if (n.choice === null && !n.elementReady && n.elementPoints > 0) return n.elementPoints === 1 ? 'element point' : 'element points';
  return n.reason;
}

/** One level for gold; held, it keeps training (the hold hook of ui/hold.ts) until the finger lifts, the gold
 *  runs out or the tower is at the top. */
function TrainButton({ t }: { t: TowerView }): JSX.Element {
  const f = run!.fight;
  const id = t.id;
  const top = t.level >= RULES.levelCap;
  const q1 = f.trainQuote(id, 1);
  const step = (): boolean => {
    const r = run;
    const tw = r?.fight.tower(id);
    if (!r || !tw) return false;
    if (tw.level >= RULES.levelCap) { say(`${wshort(tw.weapon)} is at the top level.`, 'info'); return false; }
    const q = r.fight.trainQuote(id, 1);
    if (!q.afford) { say(q.reason || 'Not enough gold.', 'bad'); bump(); return false; }
    if (!done(r.fight.train(id, 1))) return false;
    return (r.fight.tower(id)?.level ?? RULES.levelCap) < RULES.levelCap && r.fight.trainQuote(id, 1).afford;
  };
  const hold = useHold(step);
  return (
    <button type="button" class="rg-btn rg-c-b" data-snd="own" aria-disabled={top || !q1.afford}
      aria-label={top ? 'Train: the tower is at the top level' : `Train one level for ${gold(q1.cost)} gold. Hold to keep training.`} {...hold}>
      <span class="rg-2l"><em>{top ? 'Train' : 'Train +1'}</em><b>{top ? 'top' : <><IcCoin size={11} />{short(q1.cost)}</>}</b></span>
    </button>
  );
}

/** As many levels as the gold buys; dimmed with "no gold" below two. */
function MaxButton({ t }: { t: TowerView }): JSX.Element {
  const f = run!.fight;
  const top = t.level >= RULES.levelCap;
  const qm = f.trainQuote(t.id, 'max');
  const ok = !top && qm.levels >= 2;
  return (
    <button type="button" class="rg-btn rg-c-b" aria-disabled={!ok}
      aria-label={top ? 'Max: the tower is at the top level' : ok ? `Train ${qm.levels} levels for ${gold(qm.cost)} gold` : 'Max: not enough gold for two levels'}
      onClick={() => {
        if (top) { say(`${wshort(t.weapon)} is at the top level.`, 'info'); return; }
        if (!ok) { say(qm.levels === 1 ? 'Gold for one level only: use Train +1.' : qm.reason || 'Not enough gold.', 'bad'); return; }
        const lv = t.level;
        const x = f.train(t.id, 'max');
        if (done(x) && x.ok) say(`${wshort(t.weapon)} trained to level ${lv + x.levels}: +${x.levels} ${x.levels === 1 ? 'point' : 'points'}`, 'info', t.id, 2.4);
      }}>
      <span class="rg-2l"><em>{ok ? `Max +${qm.levels}` : 'Max'}</em><b>{top ? 'top' : ok ? <><IcCoin size={11} />{short(qm.cost)}</> : 'no gold'}</b></span>
    </button>
  );
}

function MoveButton({ t }: { t: TowerView }): JSX.Element {
  void rev.value;   // redraw with the fight: this component reads other signals, so a parent's redraw alone does not reach it
  const f = run!.fight;
  const can = moveCommand(f) !== null;
  const fee = can ? moveQuote(f, t.id, t.c, t.r)?.cost ?? null : null;
  return (
    <button type="button" class="rg-btn rg-c-b" aria-disabled={!can}
      aria-label={can ? `Move this tower${fee !== null ? ` for ${gold(fee)} gold` : ''}` : 'Move: not possible in this fight'}
      onClick={() => {
        if (!can) { say('Towers cannot be moved in this fight.', 'bad'); return; }
        closeScreens();
        targetPicker.value = null;
        mode.value = { kind: 'move', tower: t.id }; ghostTile.value = null; bump();
      }}>
      <span class="rg-2l"><em><IcMove size={11} />Move</em><b>{fee !== null ? <><IcCoin size={11} />{short(fee)}</> : ''}</b></span>
    </button>
  );
}

/** The Sell question where the row was: Sell (red) and Keep. */
function SellRow({ t, onKeep }: { t: TowerView; onKeep: () => void }): JSX.Element {
  const r = run!;
  const f = r.fight;
  const sell = f.sellValue(t.id);
  return (
    <div class="rg-c-confirm" role="alertdialog" aria-label={`Sell ${wname(t.weapon)}?`}>
      <p><b>Sell {wshort(t.weapon)} for {gold(sell)} gold?</b><span>Its levels and points are lost.</span></p>
      <button type="button" class="rg-btn rg-danger" data-snd="own" onClick={() => {
        const x = f.sell(t.id);
        if (done(x) && x.ok) {
          say(`Sold for ${gold(x.refund)} gold`, 'info');
          r.lastBought.delete(t.id); r.lastLane.delete(t.id);
          closeScreens();
          selectTower(null);
        }
        onKeep();
      }}>Sell</button>
      <button type="button" class="rg-btn rg-cyan" onClick={onKeep}>Keep</button>
    </div>
  );
}

const IcDown = ({ size = 13 }: { size?: number }) => (
  <svg class="rg-ic" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M5 9L12 16L19 9" />
  </svg>
);

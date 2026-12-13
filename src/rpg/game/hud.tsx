// The HUD: pause, wave and its timer, the gate, gold, speed. One slim row, always in view and always live (sheets
// open below it): pause and speed act on the first tap, whatever else is open. The gold is a button: its sheet
// "Train every tower" opens over the dock with the two ways and their sums before anything is spent.
import type { JSX } from 'preact';
import { effect, signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { IcCoin, IcCross, IcGate, IcPause, IcPlay, gateNum, gold, short } from './common';
import {
  banner, bump, cancelPlacing, choosingHolds, done, drag, gateHit, mode, result, rev, run, say, screensOpen, selected, selectedEnemy,
  syncPause, userPaused,
} from './store';
import type { TrainAllQuote, TrainAllWay } from '../sim/contract';
import { RULES } from '../data';
import { boardView } from './board';
import { EnemyMark, FMark } from './foes';
import { ui } from './sound';
import './gold.css';

/** The gold sheet "Train every tower" is open. It closes by itself when anything else takes the dock. */
export const goldOpen = signal(false);

export function setUserPause(p: boolean): void {
  const r = run;
  if (!r || r.fight.over) return;
  userPaused.value = p;
  // the pause card is the only thing open while paused: placing ends
  if (p) cancelPlacing();
  syncPause();
  bump();
}

export function Hud(): JSX.Element | null {
  void rev.value;
  const r = run;
  if (!r) return null;
  const f = r.fight;
  const b = banner.value;
  const hit = performance.now() - gateHit.value < 600;
  const gatePct = Math.max(0, Math.min(1, f.gate / f.gateMax));
  const held = !userPaused.value && choosingHolds();
  const boss = bossNow();
  const next = held ? 'paused' : !f.started ? 'not started' : Number.isFinite(f.nextWaveIn) ? `next in ${Math.ceil(f.nextWaveIn)}s` : 'next soon';
  return (
    <header class={`rg-hud${boss ? ' has-boss' : ''}`}>
      <button type="button" class="rg-icon rg-hud-btn" aria-label={userPaused.value ? 'Resume' : 'Pause'} onClick={() => setUserPause(!userPaused.value)}>
        {userPaused.value ? <IcPlay /> : <IcPause />}
      </button>
      <div class="rg-hud-cell rg-hud-wave">
        <b class="rg-num">Wave {Math.max(1, f.wave)}</b>
        <span class={held ? 'is-held' : ''}>{next}</span>
      </div>
      <div class={`rg-hud-cell rg-hud-gate${hit ? ' is-hit' : ''}${gatePct < 0.3 ? ' is-low' : ''}`} aria-label={`Gate ${gateNum(f.gate)} of ${Math.round(f.gateMax)}`}>
        <b class="rg-num"><IcGate size={15} />{gateNum(f.gate)}</b>
        <i class="rg-hud-bar"><i style={{ width: `${gatePct * 100}%` }} /></i>
      </div>
      <button type="button" class={`rg-hud-cell rg-hud-gold rg-goldbtn${goldOpen.value ? ' is-on' : ''}`} aria-expanded={goldOpen.value}
        aria-label={`${gold(f.gold)} gold: ${goldOpen.value ? 'close' : 'train every tower'}`} onClick={toggleGold}>
        <b class="rg-num"><IcCoin size={15} />{f.gold >= 1e5 ? short(f.gold) : gold(f.gold)}</b>
        <span>gold <svg class="rg-gold-arrow" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.2L5 6.8L8.5 3.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
      </button>
      {boss && <BossLine b={boss} />}
      {b && <div class={`rg-strip is-${b.kind}`} role="status">{b.text}</div>}
      <button type="button" class="rg-icon rg-hud-btn rg-hud-speed" aria-label={`Speed ${f.speed}x, tap to change`}
        onClick={() => { f.setSpeed(f.speed === 3 ? 1 : ((f.speed + 1) as 2 | 3)); bump(); }}>
        <b>{f.speed}x</b>
      </button>
    </header>
  );
}

/** The champion or boss on the lane, for the boss line in the HUD: the renderer's own query (`boss()` on the board
 *  view: the boss, else the strongest champion, with its name); with a renderer that lacks it, the same is read
 *  from the fight's enemies. */
interface BossNow { name: string; health: number; max: number; boss: boolean; ticks?: readonly number[]; phase?: number; phases?: number; phaseName?: string; id?: string; tier?: string }
type BossQuery = () => { name: string; rank: 'boss' | 'champion'; health: number; max: number; shield?: number; maxShield?: number } | null;
function bossNow(): BossNow | null {
  // the fight's boss bar first: name, phase, the thresholds where it changes its defence
  const bar = run?.fight.bossBar ?? null;
  if (bar) {
    return {
      name: bar.name, health: bar.hp + bar.shield, max: bar.maxHp + bar.maxShield, boss: true, id: bar.id, tier: bar.tier,
      ticks: bar.thresholds.filter((x) => x > 0 && x < 1), phase: bar.phase, phases: bar.thresholds.length, phaseName: bar.phaseName,
    };
  }
  const q = (boardView as unknown as { boss?: BossQuery } | null)?.boss;
  if (typeof q === 'function') {
    const b = q.call(boardView);
    return b ? { name: b.name, health: b.health + (b.shield ?? 0), max: b.max + (b.maxShield ?? 0), boss: b.rank === 'boss' } : null;
  }
  const f = run?.fight;
  if (!f) return null;
  let best: { hp: number; max: number; boss: boolean } | null = null;
  for (const e of f.enemies) {
    if (!e.alive || (e.rank !== 'boss' && e.rank !== 'champion' && e.tier !== 'champion')) continue;
    const boss = e.rank === 'boss';
    if (!best || (boss && !best.boss) || (boss === best.boss && e.hp > best.hp)) best = { hp: e.hp + e.shield, max: e.maxHp + e.maxShield, boss };
  }
  return best ? { name: best.boss ? 'Boss' : 'Champion', health: best.hp, max: best.max, boss: best.boss } : null;
}

/** While a champion or boss lives, the HUD's second line (timer, gate bar, the word gold) gives way to its name,
 *  health bar and health: inside the HUD's own height, so the board never moves and nothing lies over the lane. */
function BossLine({ b }: { b: BossNow }): JSX.Element {
  void rev.value;   // redraw with the fight: this component reads other signals, so a parent's redraw alone does not reach it
  const pct = Math.max(0, Math.min(1, b.health / Math.max(1, b.max)));
  const rank = b.boss ? 'Boss' : 'Champion';
  const named = b.name.toLowerCase() !== rank.toLowerCase();
  const phases = b.phases ?? 0;
  return (
    <div class={`rg-boss${b.boss ? ' is-boss' : ''}`} role="status"
      aria-label={`${rank}${named ? ` ${b.name}` : ''}: ${Math.round(pct * 100)}% health${phases > 1 ? `, phase ${(b.phase ?? 0) + 1} of ${phases}${b.phaseName ? `: ${b.phaseName}` : ''}` : ''}`}>
      {b.id ? <EnemyMark id={b.id} size={13} /> : <FMark set="tier" id={b.boss ? 'boss' : 'champion'} size={12} />}
      <b class="rg-boss-name">{b.name}</b>
      {phases > 1 ? <em class="rg-boss-ph">{b.phaseName ? `${b.phaseName} · ` : ''}{(b.phase ?? 0) + 1}/{phases}</em> : named && <em>{rank.toLowerCase()}</em>}
      <i class="rg-boss-bar"><i style={{ width: `${pct * 100}%` }} />{(b.ticks ?? []).map((x) => <b key={x} style={{ left: `${x * 100}%` }} />)}</i>
      <span class="rg-num">{short(Math.ceil(b.health))}</span>
    </div>
  );
}

/* ---------------------------------------------------------------- the gold sheet: train every tower */

/** What else holds the dock or the screen; the sheet closes when any of it changes after it opened. */
const holder = (): string => {
  const m = mode.value;
  return `${selected.value}|${selectedEnemy.value}|${m.kind}|${drag.value ? 1 : 0}|${screensOpen.value ? 1 : 0}|${userPaused.value ? 1 : 0}|${result.value ? 1 : 0}`;
};
let lastHolder = '';
// whatever else takes the dock or the screen closes the sheet (a tower or an enemy tapped, a weapon taken, the
// skills, the pause card, the end of the run)
effect(() => {
  const h = holder();
  if (h === lastHolder) return;
  lastHolder = h;
  if (goldOpen.peek()) goldOpen.value = false;
});

function toggleGold(): void {
  if (goldOpen.value) { goldOpen.value = false; bump(); return; }
  const r = run;
  if (!r || r.fight.over) return;
  // a weapon in the hand or a move goes: the sheet's taps are its own
  if (mode.value.kind !== 'none' || drag.value) cancelPlacing();
  goldOpen.value = true;
  bump();
}

/** The sheet over the dock: the gold, the two ways with their sums, one line on what happens. */
export function GoldSheet(): JSX.Element | null {
  void rev.value;
  const r = run;
  if (!goldOpen.value || !r || r.fight.over) return null;
  return <GoldBody />;
}

function GoldBody(): JSX.Element {
  void rev.value;   // redraw with the fight: this component reads other signals, so a parent's redraw alone does not reach it
  const f = run!.fight;
  useEffect(() => { ui('open'); return () => ui('close'); }, []);
  const each = f.trainAllQuote('each');
  const far = f.trainAllQuote('gold');
  const under = f.towers.filter((t) => t.level < RULES.levelCap).length;
  const go = (way: TrainAllWay, q: TrainAllQuote) => {
    if (!q.afford) { ui('deny'); say(q.reason || 'Not enough gold for a level.', 'bad'); return; }
    const x = f.trainAll(way);
    if (!done(x)) return;
    ui('buy');
    if (!x.ok) return;
    const { towers, levels, cost } = x;
    const text = way === 'each'
      ? `${towers === 1 ? 'One tower' : `${towers} towers`} trained one level for ${gold(cost)} gold: one point each.`
      : `${levels} ${levels === 1 ? 'level' : 'levels'} on ${towers === 1 ? 'one tower' : `${towers} towers`} for ${gold(cost)} gold, the lowest first.`;
    // after the fight's level-ups of this training are told (the board tells them on its next frame), so that the
    // sum is what stays on the line
    requestAnimationFrame(() => requestAnimationFrame(() => say(text, 'gold', undefined, 3.2)));
    goldOpen.value = false;
    bump();
  };
  const pts = (n: number) => `+${n} ${n === 1 ? 'point' : 'points'}`;
  const eachLine = !each.afford ? each.reason
    : `${each.towers < under ? `${each.towers} of ${under}` : each.towers} ${under === 1 ? 'tower' : 'towers'} · ${pts(each.levels)}`;
  const farLine = !far.afford ? far.reason
    : `lowest towers first · +${far.levels} ${far.levels === 1 ? 'level' : 'levels'} on ${far.towers} ${far.towers === 1 ? 'tower' : 'towers'}`;
  const sum = (q: TrainAllQuote) => (q.afford ? q.cost : q.next);
  return (
    <div class="rg-goldsheet" role="dialog" aria-label="Train every tower">
      <div class="rg-gs-h">
        <span>Gold for all towers: <b class="rg-num">{gold(f.gold)}</b></span>
        <button type="button" class="rg-icon" aria-label="Close" onClick={toggleGold}><IcCross size={18} /></button>
      </div>
      <button type="button" class={`rg-gs-b${each.afford ? ' rg-gold' : ' is-off'}`} data-snd="own" aria-disabled={!each.afford} onClick={() => go('each', each)}>
        <span><b>Train every tower one level</b><em>{eachLine}</em></span>
        {sum(each) > 0 && <strong class="rg-num"><IcCoin size={13} />{gold(sum(each))}</strong>}
      </button>
      <button type="button" class={`rg-gs-b${far.afford ? ' rg-gold' : ' is-off'}`} data-snd="own" aria-disabled={!far.afford} onClick={() => go('gold', far)}>
        <span><b>Train as far as the gold goes</b><em>{farLine}</em></span>
        {sum(far) > 0 && <strong class="rg-num"><IcCoin size={13} />{gold(sum(far))}</strong>}
      </button>
      <p class="rg-gs-hint">Nothing is spent until you tap. Each level is one point on that tower.</p>
    </div>
  );
}

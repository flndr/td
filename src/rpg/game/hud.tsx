// The HUD: pause, wave and its timer, the gate, gold, speed. One slim row, always in view and always live (sheets
// open below it): pause and speed act on the first tap, whatever else is open.
import type { JSX } from 'preact';
import { IcCoin, IcGate, IcPause, IcPlay, gateNum, gold, short } from './common';
import { banner, bump, cancelPlacing, choosingHolds, gateHit, rev, run, syncPause, userPaused } from './store';
import { boardView } from './board';
import { EnemyMark, FMark } from './foes';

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
      <div class="rg-hud-cell rg-hud-gold" aria-label={`${gold(f.gold)} gold`}>
        <b class="rg-num"><IcCoin size={15} />{f.gold >= 1e5 ? short(f.gold) : gold(f.gold)}</b>
        <span>gold</span>
      </div>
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

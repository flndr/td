// The HUD: pause, wave and its timer, the gate, gold, speed. One slim row, always in view and always live (sheets
// open below it): pause and speed act on the first tap, whatever else is open.
import type { JSX } from 'preact';
import { IcCoin, IcGate, IcPause, IcPlay, gateNum, gold, short } from './common';
import { banner, bump, cancelPlacing, choosingHolds, gateHit, quick, rev, run, syncPause, userPaused } from './store';

export function setUserPause(p: boolean): void {
  const r = run;
  if (!r || r.fight.over) return;
  userPaused.value = p;
  // the pause card is the only thing open while paused: a sheet closes, placing ends
  if (p) { quick.value = null; cancelPlacing(); }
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
  const next = held ? 'paused' : !f.started ? 'not started' : Number.isFinite(f.nextWaveIn) ? `next in ${Math.ceil(f.nextWaveIn)}s` : 'next soon';
  return (
    <header class="rg-hud">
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
      {b && <div class={`rg-strip is-${b.kind}`} role="status">{b.text}</div>}
      <button type="button" class="rg-icon rg-hud-btn rg-hud-speed" aria-label={`Speed ${f.speed}x, tap to change`}
        onClick={() => { f.setSpeed(f.speed === 3 ? 1 : ((f.speed + 1) as 2 | 3)); bump(); }}>
        <b>{f.speed}x</b>
      </button>
    </header>
  );
}

// The HUD: pause, wave and its timer, the gate, gold, speed. One row, always in view.
import type { JSX } from 'preact';
import { IcCoin, IcGate, IcPause, IcPlay, gold, short, tenths } from './common';
import { banner, bump, gateHit, rev, run, userPaused } from './store';

export function setUserPause(p: boolean): void {
  const r = run;
  if (!r || r.fight.over) return;
  userPaused.value = p;
  r.fight.setPaused(p);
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
  const next = !f.started ? 'not started' : Number.isFinite(f.nextWaveIn) ? `next in ${Math.ceil(f.nextWaveIn)}s` : 'next soon';
  return (
    <header class="rg-hud">
      <button type="button" class="rg-icon rg-hud-btn" aria-label={userPaused.value ? 'Resume' : 'Pause'} onClick={() => setUserPause(!userPaused.value)}>
        {userPaused.value ? <IcPlay /> : <IcPause />}
      </button>
      <div class="rg-hud-cell rg-hud-wave">
        <b class="rg-num">Wave {Math.max(1, f.wave)}</b>
        <span>{next}</span>
      </div>
      <div class={`rg-hud-cell rg-hud-gate${hit ? ' is-hit' : ''}${gatePct < 0.3 ? ' is-low' : ''}`} aria-label={`Gate ${tenths(f.gate)} of ${f.gateMax}`}>
        <b class="rg-num"><IcGate size={15} />{tenths(f.gate)}</b>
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

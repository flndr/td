// The dock under the board, always the same height (the board never jumps): the next-wave bar (or the bar of
// placing or moving) over the seven weapons, or, with a tower selected, its card (card.tsx). The tray and the bars
// of placing and moving live in tray.tsx (PLACING's). Messages are not drawn here: they have their own line under
// the top bar (HUD's msg.tsx).
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { gold } from './common';
import { EnemyCard } from './enemy';
import { adoptLastAim } from './target';
import { WavePanel, WaveText } from './waves';
import { MoveBar, PlaceBar, Tray } from './tray';
import { TowerCard } from './card';
import { done, mode, rev, run, say, selected, selectedEnemy, wavePanel } from './store';

export function Dock(): JSX.Element | null {
  void rev.value;
  const r = run;
  // a tower placed since the last look takes the aim chosen last for its weapon (target.tsx)
  useEffect(() => { if (run) adoptLastAim(run); });
  if (!r) return null;
  const sel = selected.value;
  const t = sel !== null ? r.fight.tower(sel) : null;
  // keyed: the card's pictures are never reused for the tray's (different sizes)
  if (mode.value.kind === 'move') return <div class="rg-dock" key="move"><MoveBar /><Tray /></div>;
  if (t) return <div class="rg-dock" key={`t${t.id}`}><TowerCard t={t} /></div>;
  const en = selectedEnemy.value;
  if (en !== null) return <div class="rg-dock" key="enemy"><EnemyCard id={en} /></div>;
  if (wavePanel.value !== null && mode.value.kind === 'none') return <div class="rg-dock" key="wave"><WavePanel /></div>;
  return <div class="rg-dock" key="tray"><TopBar /><Tray /></div>;
}

function TopBar(): JSX.Element {
  const m = mode.value;
  if (m.kind === 'place') return <PlaceBar weapon={m.weapon} />;
  return <WaveBar />;
}

// Calling waves early stacks them on the board: two quick taps must not send two waves (playtest 2: the gate
// fell from full within a minute of mashing the button), so a call needs a moment before the next.
const CALL_GAP_MS = 2500;
let lastCall = -1e9;

function WaveBar(): JSX.Element {
  void rev.value;
  const f = run!.fight;
  const p = f.nextWave();
  if (!f.started) {
    // the first tower placed sends wave 1 (board.tsx confirmGhost)
    return (
      <div class="rg-bar">
        <p class="rg-bar-t">You have <b>{gold(f.gold)} gold</b>. Drag a weapon onto a lit pad. Wave 1 comes when your first tower stands.</p>
      </div>
    );
  }
  const cb = f.callBonus;
  const kind = p.boss || p.kind === 'boss' ? 'boss' : p.lines?.some((l) => l.elite || l.champion) || p.kind === 'champion' ? 'elite' : 'normal';
  return (
    <div class={`rg-bar is-${kind}`}>
      <WaveText p={p} timer={Number.isFinite(f.nextWaveIn) ? ` · ${Math.ceil(f.nextWaveIn)}s` : ''} />
      <button type="button" class="rg-btn rg-bar-go" aria-disabled={!cb.ok}
        aria-label={cb.ok ? `Call wave ${p.wave} now for ${Math.floor(cb.gold)} gold` : 'Call now: not possible yet'}
        onClick={() => { if (performance.now() - lastCall < CALL_GAP_MS) { say('Wave called. Give it a moment before calling the next.', 'bad'); return; } lastCall = performance.now(); done(f.callWave()); }}>
        <span class="rg-2l"><b>Call now</b><em>{cb.ok ? `+${Math.floor(cb.gold)} gold` : 'not yet'}</em></span>
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- the tower panel */


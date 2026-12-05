// Root component: HUD rows, the board canvas (owned by main.ts after mount), the dock, overlays.
import { Dock } from './Dock';
import { Hud, WaveRow } from './Hud';
import { GameOver, Lab, PauseMenu, PerkPick, RotateHint, Title } from './Overlays';
import { menu, over, paused, perk, rotate, screen } from './store';
import { PlayIcon } from './icons';
import { act } from './store';

export function App() {
  const sc = screen.value;
  const o = over.value;
  const pk = perk.value;
  const p = paused.value;
  const m = menu.value;
  const dim = sc !== 'run' || !!o || !!pk || (p && m);
  return (
    <div class={'shell' + (dim ? ' dimmed' : '') + ` s-${sc}`}>
      <div class="play" aria-hidden={sc !== 'run'}>
        <Hud />
        <WaveRow />
        <div class="board" id="board">
          <canvas id="board-canvas" aria-label="Battlefield" />
          {sc === 'run' && p && !m && !o && (
            <button class="paused-banner" onClick={() => act().resume()} aria-label="Paused. Tap to resume">
              <PlayIcon size={12} />PAUSED · TAP TO RESUME
            </button>
          )}
        </div>
        <Dock />
      </div>
      {sc === 'title' && <Title />}
      {sc === 'lab' && <Lab />}
      {sc === 'run' && o && <GameOver />}
      {sc === 'run' && !o && pk && <PerkPick />}
      {sc === 'run' && !o && !pk && p && m && <PauseMenu />}
      {rotate.value && <RotateHint />}
    </div>
  );
}

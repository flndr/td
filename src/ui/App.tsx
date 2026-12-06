// Root component: HUD rows, the board canvas (owned by shell.ts after mount), the dock, overlays.
import { Dock } from './Dock';
import { AgesRow, Hud, WaveRow } from './Hud';
import { GameOver, Lab, PauseMenu, RotateHint, Title } from './Overlays';
import { BannerLayer, MoveMarks, RefLayer, RefusedTile, SheetLayer, Spot } from './Sheets';
import { act, artLoading, banner, lifeLoss, menu, notice, over, paused, ref, rotate, screen, sheet, spot } from './store';
import { fmt } from './data';
import { PlayIcon } from './icons';

/** At the gate (bottom of the board): the gate strength the last leak took, and who took it. */
function GateLoss() {
  const l = lifeLoss.value;
  if (!l) return null;
  return (
    <div class="gate-loss" key={l.key} role="status">
      {l.who ? <><span>{l.who} got through: </span><b>-{fmt(l.n)}</b></> : <><span>Gate </span><b>-{fmt(l.n)}</b></>}
    </div>
  );
}

export function App() {
  const sc = screen.value;
  const o = over.value;
  const sh = sheet.value;
  const bn = banner.value;
  const p = paused.value;
  const m = menu.value;
  const modal = !!sh || !!bn || !!ref.value;
  const dim = sc !== 'run' || !!o || (sh?.kind === 'perk') || !!bn || (p && m);
  const sp = spot.value;
  return (
    <div class={'shell' + (dim ? ' dimmed' : '') + ` s-${sc}` + (modal ? ' modal' : '') + (sp && sp.shift < 0 ? ' shifted' : '')}>
      <div class="play" aria-hidden={sc !== 'run'}>
        <Hud />
        <AgesRow />
        <WaveRow />
        <div class="board" id="board">
          <div class="board-in" style={sp && sp.shift ? { transform: `translateY(${sp.shift}px)` } : undefined}>
            <canvas id="board-canvas" aria-label="Battlefield" />
            <Spot />
            <RefusedTile />
            <MoveMarks />
          </div>
          {sc === 'run' && artLoading.value && !o && (
            <div class="art-loading" role="status"><i />Loading art…</div>
          )}
          {sc === 'run' && !o && <GateLoss />}
          {sc === 'run' && notice.value && !o && !modal && (
            <div class="board-notice" role="status">{notice.value}</div>
          )}
          {sc === 'run' && p && !m && !o && !modal && (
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
      {sc === 'run' && !o && <SheetLayer />}
      {sc === 'run' && !o && !sh && <BannerLayer />}
      {sc === 'run' && !o && !sh && !bn && p && m && <PauseMenu />}
      {sc === 'run' && !o && <RefLayer />}
      {rotate.value && <RotateHint />}
    </div>
  );
}

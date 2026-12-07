// The game: the title, or the board with everything over it.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useErrorBoundary } from 'preact/hooks';
import { WEAPON_IDS } from '../contract';
import { Portrait } from '../ui/portrait';
import { Board } from './board';
import { SettingsCard, SoundSwitch } from './overlays';
import { continueRun, hasSave, newRun, records, runId, savedSummary, screen, settings, toTitle, type RunRecord } from './store';
import { clock, wname } from './common';
import { watchSize } from './measure';
import { preloadFirstArt } from './preload';

export function App(): JSX.Element {
  const root = useRef<HTMLDivElement>(null);
  const [err, resetErr] = useErrorBoundary((e) => console.error(e));
  useEffect(() => (root.current ? watchSize(root.current) : undefined), []);
  return (
    <div class="rg-root" ref={root}>
      <div class="rg-col">
        {err ? (
          <div class="rg-title">
            <h1 class="rg-logo">Something broke</h1>
            <p class="rg-fine">{String((err as Error)?.message ?? err)}</p>
            <button type="button" class="rg-btn rg-gold rg-wide" onClick={() => { toTitle(); resetErr(); }}>Back to the title</button>
          </div>
        ) : screen.value === 'title' ? <Title /> : <Board key={runId.value} />}
      </div>
    </div>
  );
}

function Title(): JSX.Element {
  const [set, setSet] = useState(false);
  // the board's images come in while the player reads the title
  useEffect(() => { preloadFirstArt(); }, []);
  return (
    <div class="rg-title">
      <div class="rg-title-art" aria-hidden="true">
        {WEAPON_IDS.map((w) => <Portrait key={w} weapon={w} spec={null} secondary={null} class="rg-title-pic" />)}
      </div>
      <h1 class="rg-logo">BFG<i>s</i></h1>
      <p class="rg-title-sub">Big f***ing guns</p>
      <Records />
      <div class="rg-title-btns">
        {hasSave.value && (
          <button type="button" class="rg-btn rg-gold rg-wide rg-big" onClick={() => continueRun()}>
            <span class="rg-2l"><b>Continue</b><em>{savedSummary()}</em></span>
          </button>
        )}
        <button type="button" class={`rg-btn rg-wide rg-big ${hasSave.value ? 'rg-cyan' : 'rg-gold'}`} onClick={() => newRun()}>
          {hasSave.value ? 'New run' : 'Play'}
        </button>
        <div class="rg-row">
          <SoundSwitch />
          <button type="button" class="rg-btn rg-grow" onClick={() => setSet(true)}>Settings</button>
        </div>
      </div>
      {set && <SettingsCard s={settings.value} onClose={() => setSet(false)} />}
    </div>
  );
}

const day = (at: number): string => {
  try { return new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); } catch { return ''; }
};

/** The best wave (with its date and best tower) and the last three runs: the only things kept between runs. */
function Records(): JSX.Element | null {
  const { best, last } = records.value;
  if (!best) return null;
  const line = (r: RunRecord) => `Wave ${r.wave} · ${clock(r.time)} · ${r.towers} ${r.towers === 1 ? 'tower' : 'towers'} · ${day(r.at)}`;
  return (
    <div class="rg-records">
      <p class="rg-best"><b>Best: wave {best.wave}</b><span>{day(best.at)}{best.best ? ` · ${wname(best.best.weapon)} Lv ${best.best.level}` : ''}</span></p>
      {last.length > 0 && (
        <ul class="rg-last" aria-label="Last runs">
          {last.map((r, i) => <li key={i}>{line(r)}{r.at === best.at ? ' · best' : ''}</li>)}
        </ul>
      )}
    </div>
  );
}

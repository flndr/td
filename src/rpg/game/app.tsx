// The game: the title, or the board with everything over it.
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useErrorBoundary } from 'preact/hooks';
import { WEAPON_IDS } from '../contract';
import { Portrait } from '../ui/portrait';
import { Board } from './board';
import { SettingsCard, SoundSwitch } from './overlays';
import { continueRun, hasSave, newRun, runId, savedSummary, screen, settings, toTitle } from './store';
import { watchSize } from './measure';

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
  return (
    <div class="rg-title">
      <div class="rg-title-art" aria-hidden="true">
        {WEAPON_IDS.map((w) => <Portrait key={w} weapon={w} spec={null} secondary={null} class="rg-title-pic" />)}
      </div>
      <h1 class="rg-logo">Age of Defense</h1>
      <p class="rg-title-sub">Tower RPG</p>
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

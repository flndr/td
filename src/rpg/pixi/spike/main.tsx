// The phone page: the game's late fight drawn two ways (Today: the game's 2D board view; Pixi: PixiJS on the
// graphics chip), switchable, with numbers. Built by vite.pixispike.config.ts into dist-pixispike/.
import { render, type JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Spike, type Settings, type Sharp } from './spike';
import { ms } from './measure';
import { packing } from '../../view/atlas';

// For checks: ?pack=wide packs the picture sheets as before, to compare both packings on the same page.
if (typeof location !== 'undefined' && /[?&]pack=wide\b/.test(location.search)) packing.wide = true;
import './page.css';

declare const __SPIKE_BUILT__: string;
declare const __SPIKE_SHIPPED__: string;

let spike: Spike | null = null;

function Seg<T extends string | number | boolean>(p: { label: string; value: T; options: [T, string][]; on: (v: T) => void; disabled?: boolean }): JSX.Element {
  return (
    <div class="sp-row" role="group" aria-label={p.label}>
      <span class="sp-label">{p.label}</span>
      <div class="sp-seg">
        {p.options.map(([v, t]) => (
          <button type="button" key={String(v)} class={`sp-btn${v === p.value ? ' is-on' : ''}`} aria-pressed={v === p.value} disabled={p.disabled} onClick={() => p.on(v)}>{t}</button>
        ))}
      </div>
    </div>
  );
}

function App(): JSX.Element {
  const a = useRef<HTMLCanvasElement>(null), b = useRef<HTMLCanvasElement>(null);
  const [, force] = useState(0);
  const [copied, setCopied] = useState('');
  const [fallback, setFallback] = useState('');
  useEffect(() => {
    const s = new Spike(a.current!, b.current!);
    spike = s;
    (window as unknown as { __spike: unknown }).__spike = {
      info: () => s.info(), set: (p: Partial<Settings>) => s.set(p), measure: (secs?: number, which?: 'game' | 'all' | 'quick') => s.measure(secs, which), text: () => s.text(),
      restart: () => s.newFight(),
      view: () => s.today.raw(),
      aim: (id: number, deg: number | null) => { if (deg === null) s.pixi.aim.delete(id); else s.pixi.aim.set(id, (deg * Math.PI) / 180); },
      towers: () => s.lf.fight.towers.map((t) => ({ id: t.id, weapon: t.weapon, spec: t.sheet.spec?.id ?? null, secondary: t.build.secondary, x: t.x, y: t.y, ...s.pixi.clientOf(t.x, t.y) })),
    };
    s.start().then(() => force((n) => n + 1), (e) => { s.error = String(e); s.readout.value = [`This device could not start the drawings: ${String(e)}`]; });
  }, []);
  const s = spike;
  const st = s?.settings.value;
  const lines = s?.readout.value ?? ['Setting up the fight…'];
  const set = (p: Partial<Settings>): void => { s?.set(p); force((n) => n + 1); };
  const busy = s?.busy.value ?? '';
  const copy = async (): Promise<void> => {
    if (!s) return;
    const t = s.text();
    try { await navigator.clipboard.writeText(t); setCopied('Copied.'); setFallback(''); } catch { setCopied('Copying was refused here: select the text below and copy it.'); setFallback(t); }
  };
  return (
    <main class="sp">
      <h1>The late fight, drawn two ways</h1>
      <div class="sp-out" aria-live="polite">{lines.map((l, i) => <div key={i}>{l}</div>)}</div>
      <div class="sp-board">
        <canvas ref={a} class="sp-canvas" />
        <canvas ref={b} class="sp-canvas" />
        {st?.paused && <div class="sp-flag">Paused</div>}
        {busy && <div class="sp-busy">{busy}</div>}
      </div>
      {st && (
        <div class="sp-controls">
          <Seg label="Drawing" value={st.drawing} options={[['today', 'Today'], ['pixi', 'Pixi']]} on={(v) => set({ drawing: v })} disabled={!!busy} />
          <div class="sp-row">
            <button type="button" class={`sp-btn sp-wide${st.paused ? ' is-on' : ''}`} aria-pressed={st.paused} disabled={!!busy} onClick={() => set({ paused: !st.paused })}>{st.paused ? 'Play' : 'Pause'}</button>
            <button type="button" class={`sp-btn sp-wide${st.zoom > 1 ? ' is-on' : ''}`} aria-pressed={st.zoom > 1} disabled={!!busy} onClick={() => set({ zoom: st.zoom > 1 ? 1 : 2 })}>{st.zoom > 1 ? 'Whole board' : 'Zoom in'}</button>
          </div>
          <p class="sp-hint">Pause, then switch between Today and Pixi: towers, enemies and shots stand in the same places.</p>
          <Seg label="Effects" value={st.richer} options={[[false, 'As today'], [true, 'Richer']]} on={(v) => set({ richer: v })} disabled={!!busy} />
          <Seg label="Barrels" value={st.turned} options={[[false, '16 pictures'], [true, 'Turned onto the target']]} on={(v) => set({ turned: v, drawing: 'pixi' })} disabled={!!busy} />
          <p class="sp-hint">Effects change both drawings: Today then draws the game's own "Richer" setting. Barrels change the Pixi drawing only.</p>
          <Seg label="Enemies" value={st.mult} options={[[1, 'As fought'], [2, 'Twice'], [3, 'Three times']]} on={(v) => set({ mult: v })} disabled={!!busy} />
          <Seg label="Sharpness" value={st.sharp} options={[['auto', 'Auto'], [1, '1x'], [2, '2x'], [3, '3x']] as [Sharp, string][]} on={(v) => set({ sharp: v })} disabled={!!busy} />
          <p class="sp-hint">Sharpness acts on both drawings. Auto is 2 device pixels a screen pixel for the whole board and the phone's own when zoomed in. Today at 3x with richer effects is how the game draws from now on.</p>
          <div class="sp-row">
            <button type="button" class="sp-btn sp-wide sp-gold" disabled={!!busy} onClick={() => { void s!.measure(5, 'game').then(() => force((n) => n + 1)); force((n) => n + 1); }}>Measure the game's drawing</button>
          </div>
          <p class="sp-hint">About half a minute, four runs from the same start of the fight: the game's drawing with standard and with richer effects, as fought and with three times the enemies. Keep the page in front.</p>
          <div class="sp-row">
            <button type="button" class="sp-btn sp-wide" disabled={!!busy} onClick={() => { void s!.measure(5, 'all').then(() => force((n) => n + 1)); force((n) => n + 1); }}>Measure Pixi as well (twelve runs)</button>
          </div>
          <p class="sp-hint">The long measurement, about a minute and a half. Not needed any more: the game stays on today's drawing.</p>
          {s!.runs.value.length > 0 && (
            <table class="sp-table">
              <thead><tr><th>Drawing</th><th>Enemies</th><th>Frames a second</th><th>JS drawing ms</th></tr></thead>
              <tbody>{s!.runs.value.map((r, i) => <tr key={i}><td>{r.label}</td><td>{r.enemies}</td><td>{r.stats.fps.toFixed(0)}</td><td>{ms(r.stats.draw)}</td></tr>)}</tbody>
            </table>
          )}
          <div class="sp-row">
            <button type="button" class="sp-btn sp-wide" onClick={() => void copy()}>Copy the numbers</button>
          </div>
          {copied && <p class="sp-hint">{copied}</p>}
          {fallback && <textarea class="sp-text" readOnly value={fallback} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />}
          <details class="sp-notes">
            <summary>What the Pixi drawing leaves out</summary>
            <p>It draws the board, towers with their shadows and second weapons, enemies with their walk, shadows and outlines, every kind of shot, beams and links, muzzle flashes, hits, blasts, rings, bolts, sparks, smoke, health bars and the gate. It leaves out what Today also draws: element zones and statuses on enemies, enemy marks and status icons, boss overlays, damage numbers, the towers' marks and meters, plasma field swirls, the moving dashes on beams and the spiral round rail shots. That work is missing from its time.</p>
          </details>
          <p class="sp-fine">Built {__SPIKE_BUILT__}. Pictures shipped: {__SPIKE_SHIPPED__}.</p>
        </div>
      )}
    </main>
  );
}

const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);

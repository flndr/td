// Machine Lab interface (Preact + signals): source bar, four lanes with their readouts, the comparison, the run
// controls, and the sheets (enemy source, tower configuration, modifiers).
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { fmt as gameFmt, TOWERS, META } from '../config';
import { AGES, CLOCK_MASTERY, clockAgeOfWave } from '../data/ages';
import { PRESET_BUILDS } from '../mastery/data/rules';
import { TREE, decode as decodeBuild, levelCap, numeral, overdriveAt, pointsAt, pointsSpent } from '../mastery/model';
import * as E from './engine';
import { BUILD, copyText, linkFor, loadText, loadNote, resetToDefault } from './share';
import { setupText } from './setup';
import { drawLane, artTick, viewOf } from './draw';
import {
  LANES, SHAPE, SHAPES, STREAM_KINDS, MAX_LEVEL, streamKindName, machineTitle, presetMachine,
  type LaneStats, type MachineConfig, type SourceConfig, type StreamKind,
} from './sim';
import type { MetaId, TargetMode } from '../types';

const fmt = (n: number): string => (n !== n ? '0' : gameFmt(n));
const fmtS = (s: number): string => (s < 0 ? '–' : s < 100 ? s.toFixed(1) + ' s' : Math.round(s) + ' s');
/** Clear time only when the towers killed everything; with leaks or still running: '–'. */
const clearText = (s: LaneStats): string => (s.leaked > 0 || s.clearAt < 0 ? '–' : fmtS(s.clearAt));
const pct = (f: number): string => (f * 100 >= 99.95 ? '100' : (f * 100).toFixed(1)) + '%';
const AGE_SHORT = ['Stone', 'Bronze', 'Medieval', 'Industrial', 'Modern', 'Future'];
/** The machine game's ages: absolute world ages 3, 4, 5 (Industrial, Modern, Future). */
const RUN_AGES = [3, 4, 5];
const MODE_NAME: Record<TargetMode, string> = { first: 'First', strong: 'Strong', last: 'Last', thickest: 'Thickest' };
const LANE_COL = ['#29E0FF', '#FFD23F', '#FF8A3D', '#B38CFF'];

type Sheet = { kind: 'machine'; lane: number; idx: number } | { kind: 'source' } | { kind: 'mods' } | { kind: 'share' } | null;
const sheet = signal<Sheet>(null);
const metric = signal<'dealt' | 'dps' | 'stopped' | 'perGold' | 'kills' | 'clear'>('dealt');

// ---------- app ----------

export function App() {
  void E.tick.value;
  const info = E.schedInfo.value;
  const src = E.source.value;
  useLoop();
  return (
    <div class="lab">
      <header class="lab-top">
        <div class="lab-title">
          <b>Machine Lab</b>
          <span class="lab-build">build {BUILD.commit} · sim {BUILD.sim} · {BUILD.time}</span>
        </div>
        <div class="lab-top-b">
          <button class="lab-btn lab-ghost" onClick={() => (sheet.value = { kind: 'share' })}>Share</button>
          <button class="lab-btn lab-ghost" onClick={() => (sheet.value = { kind: 'mods' })}>Mods{Object.values(E.meta.value).some((v) => v) ? ' •' : ''}</button>
        </div>
      </header>
      {loadNote.value ? (
        <div class="lab-banner">
          <span>{loadNote.value}</span>
          <button class="lab-btn lab-sq" aria-label="dismiss" onClick={() => (loadNote.value = '')}>✕</button>
        </div>
      ) : null}
      <section class="lab-source">
        <button class="lab-src-main" onClick={() => (sheet.value = { kind: 'source' })}>
          <span class="lab-lbl">{src.mode === 'wave' ? 'Real wave' : 'Custom stream'}{src.repeat ? ' · repeat' : ''} · {SHAPE[src.shape ?? 'straight'].name} lane</span>
          <b>{info.label}</b>
          <span class="lab-mut">{AGES[info.worldAge].name} · {info.count} enemies over {info.last.toFixed(1)} s · {fmt(info.totalHp)} health</span>
        </button>
        <div class="lab-wavestep">
          <button class="lab-btn lab-sq" aria-label="previous wave" onClick={() => E.setSource({ ...src, wave: Math.max(1, src.wave - 1) })}>−</button>
          <button class="lab-btn lab-sq" aria-label="next wave" onClick={() => E.setSource({ ...src, wave: Math.min(200, src.wave + 1) })}>+</button>
        </div>
      </section>
      <main class="lab-lanes">
        {E.configs.value.map((_, i) => <LaneBox key={i} ix={i} />)}
        {E.configs.value.length < LANES ? (
          <button class="lab-btn lab-addlane" onClick={() => E.addLane()}>+ Add lane {E.configs.value.length + 1} (a copy of lane {E.configs.value.length})</button>
        ) : null}
        <Compare />
        <p class="lab-foot">
          Each lane is its own copy of the game's simulation on {src.shape === 'u' ? 'a U-turn lane (two runs joined at the right)' : 'a straight lane'}, fed the same enemies (made once by the
          game's wave code). Machines are built with the game's own place, level and node purchases, with unlimited gold;
          "gold" is what they cost. The world age (Industrial, Modern, Future) sets the tree's open columns and the level cap.
          Permanent upgrades and level-up perks are off unless set under Mods.
        </p>
      </main>
      <Controls />
      <SheetHost />
    </div>
  );
}

/** Average milliseconds per frame spent stepping and drawing (read by automated checks: window.__labPerf). */
const perf = { step: 0, draw: 0 };
(globalThis as unknown as { __labPerf: typeof perf }).__labPerf = perf;

function useLoop(): void {
  useEffect(() => {
    let raf = 0, last = performance.now(), lastArt = 0, lastDraw = 0, lastSel = '', skip = false;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const t0 = performance.now();
      const stepped = E.frame(dt, now);
      const t1 = performance.now();
      const s = sheet.value;
      const sel = s && s.kind === 'machine' ? s.lane + ':' + s.idx : '';
      // redraw when the lanes moved, the selection changed, or now and then (art finishing its load)
      // when drawing is slow (huge crowds on a slow phone) draw every other frame, so the clock keeps its pace
      skip = !skip && perf.draw > 9 && stepped && sel === lastSel;
      if (!skip && (stepped || sel !== lastSel || now - lastDraw > 250)) {
        lastDraw = now; lastSel = sel;
        const vh = window.innerHeight;
        for (let i = 0; i < E.lanes.length; i++) {
          const cv = document.getElementById('lane-cv-' + i) as HTMLCanvasElement | null;
          if (!cv) continue;
          const r = cv.getBoundingClientRect();
          if (r.bottom < 0 || r.top > vh) continue; // off screen: not drawn
          drawLane(cv, E.lanes[i], { selected: s && s.kind === 'machine' && s.lane === i ? s.idx : -1, worldAge: E.schedInfo.value.worldAge }, now);
        }
      }
      const t2 = performance.now();
      perf.step += (t1 - t0 - perf.step) * 0.05;
      if (!skip) perf.draw += (t2 - t1 - perf.draw) * 0.05;
      if (now - lastArt > 1000) { lastArt = now; artTick(now); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

// ---------- one lane ----------

function LaneBox({ ix }: { ix: number }) {
  void E.tick.value;
  const lane = E.lanes[ix];
  const st = lane.stats();
  const cfgs = E.configs.value[ix];
  const ref = useRef<HTMLCanvasElement>(null);
  const onTap = (ev: MouseEvent) => {
    const cv = ref.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const S = rect.width / 10;
    const c = Math.floor((ev.clientX - rect.left) / S);
    const r = Math.floor((ev.clientY - rect.top) / S + viewOf(lane.shapeDef).top);
    if (c < 0 || c > 9) return;
    const at = lane.machineAt(c, r);
    if (at >= 0) { sheet.value = { kind: 'machine', lane: ix, idx: at }; return; }
    if (lane.shapeDef.slotRows.includes(r) && lane.game.canBuild(c, r)) {
      const idx = E.addMachine(ix, c, r);
      sheet.value = { kind: 'machine', lane: ix, idx };
    }
  };
  const err = lane.machines.find((t) => t.err)?.err;
  return (
    <section class="lab-lane" style={{ '--lc': LANE_COL[ix] }}>
      <div class="lab-lane-h">
        <span class="lab-lane-n">{ix + 1}</span>
        <span class="lab-lane-t">{cfgs.length ? cfgs.map(machineTitle).join(' + ') : 'No machine: tap a tile beside the lane'}</span>
        <span class="lab-gold">{fmt(st.spent)} g{st.income > 0 ? <em class="lab-inc"> +{fmt(st.income)}</em> : null}</span>
        {E.configs.value.length > 1 ? <button class="lab-x" aria-label={'remove lane ' + (ix + 1)} onClick={() => E.removeLane(ix)}>✕</button> : null}
      </div>
      <canvas id={'lane-cv-' + ix} ref={ref} class="lab-cv" onClick={onTap} />
      <LaneMeter ix={ix} />
      {err ? <div class="lab-err">{err}</div> : null}
      <div class="lab-lane-s">
        <span><i>DMG</i> {fmt(st.dealt)}</span>
        <span><i>DPS</i> {fmt(st.dps)}<em> now {fmt(st.recent)}</em></span>
        <span><i>Kills</i> {fmt(st.kills)}</span>
        <span><i>Clear</i> {clearText(st)}</span>
        <span class={st.leaked ? 'bad' : ''}><i>Leaked</i> {fmt(st.leaked)}{st.leaked ? <em> {fmt(st.leakedHp)} hp</em> : null}</span>
        <span><i>/gold</i> {st.perGold >= 100 ? fmt(st.perGold) : st.perGold.toFixed(2)}</span>
      </div>
    </section>
  );
}

// ---------- comparison ----------

/** Thin bar under a lane: its value of the chosen comparison metric against the best lane. */
function LaneMeter({ ix }: { ix: number }) {
  void E.tick.value;
  const m = METRICS.find((x) => x.id === metric.value)!;
  const vals = E.lanes.map((l) => m.val(l.stats()));
  const fin = vals.filter((v) => isFinite(v) && v > 0);
  const v = vals[ix];
  const w = !isFinite(v) || !fin.length ? 0 : m.low ? (Math.min(...fin) / v) * 100 : (v / Math.max(...fin)) * 100;
  return <div class="lab-meter" title={m.name}><div style={{ width: Math.max(0, Math.min(100, w)) + '%' }} /></div>;
}

const METRICS: { id: typeof metric.value; name: string; val: (s: LaneStats) => number; show: (s: LaneStats) => string; low?: boolean; tip?: string }[] = [
  { id: 'dealt', name: 'Damage', val: (s) => s.dealt, show: (s) => fmt(s.dealt), tip: 'Health and shields taken off enemies (no overkill).' },
  { id: 'dps', name: 'DPS', val: (s) => s.dps, show: (s) => fmt(s.dps), tip: 'Damage per second from the first spawn until the lane was clear.' },
  { id: 'stopped', name: 'Stopped', val: (s) => s.stopped, show: (s) => pct(s.stopped), tip: 'Share of the stream\'s health that did not reach the exit.' },
  { id: 'perGold', name: 'Dmg/gold', val: (s) => s.perGold, show: (s) => (s.perGold >= 100 ? fmt(s.perGold) : s.perGold.toFixed(2)), tip: 'Damage per gold spent on the lane\'s towers.' },
  { id: 'kills', name: 'Kills', val: (s) => s.kills, show: (s) => fmt(s.kills), tip: 'Enemies killed (mites released by Splitters count).' },
  { id: 'clear', name: 'Clear time', val: (s) => (s.clearAt < 0 || s.leaked > 0 ? Infinity : s.clearAt), show: clearText, low: true, tip: 'Seconds until the towers killed the whole stream; a lane that let enemies through has not cleared it (lower is better).' },
];

/** How a lane compares with the best one: "-23%" down to a tenth, then "÷38" (best is 38 times as good). */
function relText(r: number): string {
  if (!(r > 0)) return '0';
  if (r >= 0.1) return `${((r - 1) * 100).toFixed(0)}%`;
  return '÷' + (1 / r >= 1000 ? fmt(1 / r) : (1 / r).toFixed(1 / r >= 100 ? 0 : 1));
}

function Compare() {
  void E.tick.value;
  const st = E.laneStats();
  const m = METRICS.find((x) => x.id === metric.value)!;
  const vals = st.map(m.val);
  const finite = vals.filter((v) => isFinite(v));
  const best = finite.length ? (m.low ? Math.min(...finite) : Math.max(...finite)) : 0;
  const top = finite.length ? Math.max(...finite) : 0;
  return (
    <section class="lab-cmp">
      <div class="lab-cmp-h">
        <span class="lab-lbl">Compare{E.finished.value ? ' · finished' : ''}</span>
        <div class="lab-tabs">
          {METRICS.map((x) => (
            <button key={x.id} class={'lab-tab' + (x.id === metric.value ? ' on' : '')} onClick={() => (metric.value = x.id)}>{x.name}</button>
          ))}
        </div>
      </div>
      <p class="lab-note lab-tip">{m.tip}</p>
      {st.map((s, i) => {
        const v = vals[i];
        const w = isFinite(v) && top > 0 ? Math.max(1, (v / top) * 100) : 0;
        const isBest = isFinite(v) && v === best && finite.length > 0 && (m.low || best > 0);
        const rel = isBest ? 'best' : isFinite(v) && best > 0 ? (m.low ? `+${((v / best - 1) * 100).toFixed(0)}%` : relText(v / best)) : '';
        return (
          <div class="lab-bar-row" key={i} style={{ '--lc': LANE_COL[i] }}>
            <span class="lab-lane-n">{i + 1}</span>
            <div class="lab-bar"><div class="lab-bar-f" style={{ width: w + '%' }} /></div>
            <b class="lab-bar-v">{m.show(s)}</b>
            <span class={'lab-bar-r' + (isBest ? ' best' : '')}>{rel}</span>
          </div>
        );
      })}
      <table class="lab-table">
        <thead><tr><th></th><th>Damage</th><th>DPS</th><th>Leaked hp</th><th>Gold</th><th>/gold</th></tr></thead>
        <tbody>
          {st.map((s, i) => (
            <tr key={i}><td style={{ color: LANE_COL[i] }}>{i + 1}</td><td>{fmt(s.dealt)}</td><td>{fmt(s.dps)}</td><td>{fmt(s.leakedHp)}</td><td>{fmt(s.spent)}</td><td>{s.perGold >= 100 ? fmt(s.perGold) : s.perGold.toFixed(2)}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// ---------- controls ----------

function Controls() {
  const busy = E.busy.value;
  const t = Math.max(...E.lanes.map((l) => l.game.time));
  void E.tick.value;
  return (
    <nav class="lab-ctl">
      <button class="lab-btn lab-sq" aria-label="reset" onClick={() => { E.resetAll(); E.playing.value = true; }} disabled={!!busy}>↺</button>
      <button class="lab-btn lab-play" onClick={() => {
        if (E.finished.value) { E.resetAll(); E.playing.value = true; } else E.playing.value = !E.playing.value;
      }} disabled={!!busy}>{E.finished.value ? 'Again' : E.playing.value ? 'Pause' : 'Play'}</button>
      {/* one 44 px button that steps through the speeds (four buttons would be under 44 px wide on a phone) */}
      <button class="lab-btn lab-spd1" aria-label="simulation speed" onClick={() => (E.speed.value = ({ 1: 2, 2: 4, 4: 8, 8: 1 } as const)[E.speed.value])}>
        <span class="lab-spd-l">speed</span><b>{E.speed.value}x</b>
      </button>
      <button class="lab-btn lab-end" disabled={!!busy} onClick={() => { E.resetAll(); E.runToEnd(); }}>{busy || 'Run to end'}</button>
      <span class="lab-clock">{t.toFixed(1)} s</span>
    </nav>
  );
}

// ---------- sheets ----------

function SheetHost() {
  const s = sheet.value;
  if (!s) return null;
  return (
    <div class="lab-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) sheet.value = null; }}>
      <div class="lab-sheet" role="dialog">
        {s.kind === 'machine' ? <MachineSheet lane={s.lane} idx={s.idx} /> : s.kind === 'source' ? <SourceSheet /> : s.kind === 'share' ? <ShareSheet /> : <ModsSheet />}
      </div>
    </div>
  );
}

function SheetHead({ title, sub, color }: { title: string; sub?: string; color?: string }) {
  return (
    <div class="lab-sh-h">
      <div>
        <b style={color ? { color } : undefined}>{title}</b>
        {sub ? <span class="lab-mut">{sub}</span> : null}
      </div>
      <button class="lab-btn lab-sq" aria-label="close" onClick={() => (sheet.value = null)}>✕</button>
    </div>
  );
}

function Stepper({ value, onChange, min, max, step = 1 }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  return (
    <div class="lab-step">
      <button class="lab-btn lab-sq" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
      <b>{value}</b>
      <button class="lab-btn lab-sq" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
    </div>
  );
}

function SourceSheet() {
  const [s, setS] = useState<SourceConfig>({ ...E.source.value, kinds: [...E.source.value.kinds] });
  const up = (p: Partial<SourceConfig>) => setS({ ...s, ...p });
  const waveAge = clockAgeOfWave(CLOCK_MASTERY, s.wave);
  const toggleKind = (k: StreamKind) => {
    const has = s.kinds.includes(k);
    const kinds = has ? s.kinds.filter((x) => x !== k) : [...s.kinds, k];
    up({ kinds: kinds.length ? kinds : [k] });
  };
  return (
    <>
      <SheetHead title="Enemies" sub={E.configs.value.length === 1 ? 'For the lane' : E.configs.value.length === 2 ? 'The same for both lanes' : `The same for all ${E.configs.value.length === 3 ? 'three' : 'four'} lanes`} />
      <div class="lab-sh-b">
        <div class="lab-seg">
          <button class={'lab-btn' + (s.mode === 'wave' ? ' on' : '')} onClick={() => up({ mode: 'wave' })}>Real wave</button>
          <button class={'lab-btn' + (s.mode === 'custom' ? ' on' : '')} onClick={() => up({ mode: 'custom' })}>Custom stream</button>
        </div>
        <div class="lab-row col">
          <span class="lab-lbl">Lane shape (all lanes)</span>
          <div class="lab-seg lab-seg-tight">
            {SHAPES.map((sh) => (
              <button key={sh} class={'lab-btn' + ((s.shape ?? 'straight') === sh ? ' on' : '')} onClick={() => up({ shape: sh })}>{SHAPE[sh].name}</button>
            ))}
          </div>
          <span class="lab-note">{(s.shape ?? 'straight') === 'u' ? 'Two runs joined at the right: towers between them reach both, beams and splashes cross the lane twice.' : 'One run from left to right: the plainest test, the worst case for beams.'}</span>
        </div>
        <div class="lab-row">
          <span class="lab-lbl">{s.mode === 'wave' ? 'Wave' : 'As tough as wave'}</span>
          <div class="lab-step">
            <button class="lab-btn lab-sq" onClick={() => up({ wave: Math.max(1, s.wave - 10) })}>−10</button>
            <Stepper value={s.wave} min={1} max={200} onChange={(v) => up({ wave: v })} />
            <button class="lab-btn lab-sq" onClick={() => up({ wave: Math.min(200, s.wave + 10) })}>+10</button>
          </div>
        </div>
        <div class="lab-presets">
          {[1, 20, 40, 60, 61, 90, 120, 121, 150, 180].map((w) => (
            <button key={w} class={'lab-chip' + (s.wave === w ? ' on' : '')} onClick={() => up({ wave: w })}>{w}</button>
          ))}
        </div>
        <div class="lab-row col">
          <span class="lab-lbl">World age (machines' tree and level cap, enemy look)</span>
          <div class="lab-chips">
            <button class={'lab-chip' + (s.ageOverride < 0 ? ' on' : '')} onClick={() => up({ ageOverride: -1 })}>Wave's own ({AGE_SHORT[waveAge]})</button>
            {RUN_AGES.map((i) => (
              <button key={i} class={'lab-chip' + (s.ageOverride === i ? ' on' : '')} onClick={() => up({ ageOverride: i })}>{AGE_SHORT[i]}</button>
            ))}
          </div>
          <span class="lab-note">Waves 1-60 are Industrial, 61-120 Modern, 121 on Future. Health always follows the wave number.</span>
        </div>
        {s.mode === 'custom' ? (
          <>
            <div class="lab-row col">
              <span class="lab-lbl">Kinds (they take turns)</span>
              <div class="lab-chips">
                {STREAM_KINDS.map((k) => (
                  <button key={k} class={'lab-chip' + (s.kinds.includes(k) ? ' on' : '')} onClick={() => toggleKind(k)}>{streamKindName(k)}</button>
                ))}
              </div>
            </div>
            <div class="lab-row"><span class="lab-lbl">How many</span><Stepper value={s.count} min={1} max={2000} step={s.count >= 100 ? 50 : s.count >= 20 ? 10 : 1} onChange={(v) => up({ count: v })} /></div>
            <div class="lab-row col">
              <span class="lab-lbl">Spacing: {s.spacing.toFixed(2)} s apart</span>
              <div class="lab-chips">
                {[0.05, 0.1, 0.2, 0.4, 0.8, 1.5, 3].map((v) => (
                  <button key={v} class={'lab-chip' + (Math.abs(s.spacing - v) < 1e-6 ? ' on' : '')} onClick={() => up({ spacing: v })}>{v} s</button>
                ))}
              </div>
            </div>
            <label class="lab-check"><input type="checkbox" checked={s.even} onChange={(e) => up({ even: (e.target as HTMLInputElement).checked })} /> Even health (no spread, no elites)</label>
          </>
        ) : null}
        <label class="lab-check"><input type="checkbox" checked={s.repeat} onChange={(e) => up({ repeat: (e.target as HTMLInputElement).checked })} /> Repeat the stream (runs 120 s)</label>
        <div class="lab-row"><span class="lab-lbl">Random seed of the wave</span><Stepper value={s.seed} min={1} max={99} onChange={(v) => up({ seed: v })} /></div>
      </div>
      <div class="lab-sh-f">
        <button class="lab-btn lab-primary" onClick={() => { E.setSource(s); E.playing.value = true; sheet.value = null; }}>Use these enemies</button>
      </div>
    </>
  );
}

function ShareSheet() {
  const [msg, setMsg] = useState('');
  const [field, setField] = useState('');
  const [manual, setManual] = useState(false);
  const [paste, setPaste] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const copy = async (text: string, what: string) => {
    const r = await copyText(text, area.current);
    setField(text);
    setManual(!r);
    setMsg(r ? `${what} copied. Paste it into the chat.` : `Copying was blocked here. The ${what.toLowerCase()} is selected below: copy it by hand (long-press, Copy).`);
    if (!r) setTimeout(() => { area.current?.focus(); area.current?.select(); }, 30);
  };
  const doCopySetup = () => copy(setupText(E.currentSetup(BUILD, true), Math.max(...E.lanes.map((l) => l.game.time))), 'Setup');
  const doCopyLink = () => {
    const l = linkFor(E.currentSetup(BUILD));
    if (!l.ok) { setMsg(l.error); return; }
    copy(l.link, 'Link');
  };
  const doLoad = () => {
    const r = loadText(paste);
    setMsg(r);
    if (r.startsWith('Loaded')) { setPaste(''); sheet.value = null; }
  };
  return (
    <>
      <SheetHead title="Share" sub="Copy this setup, or load one" />
      <div class="lab-sh-b">
        <div class="lab-share-b">
          <button class="lab-btn lab-primary" onClick={doCopySetup}>Copy setup</button>
          <button class="lab-btn" onClick={doCopyLink}>Copy link</button>
        </div>
        <span class="lab-note">"Copy setup" copies a short text: the build, the enemies, each lane's towers, the results you see now, and a code that rebuilds exactly this.</span>
        {msg ? <p class={'lab-msg' + (manual || /not|No |damaged|version/.test(msg) ? ' warn' : '')}>{msg}</p> : null}
        <textarea ref={area} class={'lab-area' + (field ? '' : ' hidden')} readOnly value={field} rows={6} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />
        <span class="lab-lbl">Load setup</span>
        <textarea class="lab-area lab-paste" rows={4} placeholder="Paste the copied text, the code (AODLAB1...) or a link" value={paste}
          onInput={(e) => setPaste((e.target as HTMLTextAreaElement).value)} />
        <div class="lab-share-b">
          <button class="lab-btn lab-primary" disabled={!paste.trim()} onClick={doLoad}>Load</button>
          <button class="lab-btn lab-danger" onClick={() => { resetToDefault(); setMsg('Back to the default setup.'); }}>Reset to default</button>
        </div>
        <span class="lab-note">This device remembers the last setup and opens it next time.</span>
      </div>
    </>
  );
}

function ModsSheet() {
  const [m, setM] = useState({ ...E.meta.value });
  const ids: MetaId[] = ['dmg', 'crit'];
  return (
    <>
      <SheetHead title="Modifiers" sub="Permanent upgrades, the same on all lanes" />
      <div class="lab-sh-b">
        {META.filter((d) => ids.includes(d.id)).map((d) => (
          <div class="lab-row" key={d.id}>
            <div class="lab-col"><b>{d.name}</b><span class="lab-note">{d.desc}</span></div>
            <Stepper value={m[d.id] ?? 0} min={0} max={d.max} onChange={(v) => setM({ ...m, [d.id]: v })} />
          </div>
        ))}
        <span class="lab-note">Level-up perks stay off: the lab tests a plain tower.</span>
      </div>
      <div class="lab-sh-f">
        <button class="lab-btn lab-ghost" onClick={() => setM({})}>All 0</button>
        <button class="lab-btn lab-primary" onClick={() => { E.setMeta(m); sheet.value = null; }}>Apply</button>
      </div>
    </>
  );
}

/** "up to N targets" for the game's hitsPerShot (Infinity: a pulse or pools that hurt everything in the field). */
function hitsText(n: number): string {
  if (!isFinite(n)) return 'everything in its field';
  return n <= 1 ? 'one target' : `up to ${Math.round(n)} targets`;
}

/** The machine editor: presets, a pasted build, level and world age, modules with targeting, copy and remove. */
function MachineSheet({ lane, idx }: { lane: number; idx: number }) {
  void E.tick.value;
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState('');
  const cfg = E.configs.value[lane]?.[idx];
  if (!cfg) return <SheetHead title="Machine removed" />;
  const built = E.lanes[lane].machines[idx];
  const m = built?.m ?? null;
  const g = E.lanes[lane].game;
  const tAge = E.runTreeAge();
  const b = { level: cfg.level, worldAge: tAge, nodes: cfg.nodes };
  const have = pointsAt(cfg.level, tAge), sp = pointsSpent(b).total, od = overdriveAt(cfg.level, tAge);
  const set = (p: Partial<MachineConfig>, say?: string) => {
    const dropped = E.setMachine(lane, idx, { ...cfg, ...p });
    setMsg((say ?? '') + (dropped.length ? `${say ? ' ' : ''}${dropped.length} node${dropped.length > 1 ? 's' : ''} no longer fit and ${dropped.length > 1 ? 'were' : 'was'} dropped from the end.` : ''));
  };
  const usePreset = (id: string) => {
    const p = PRESET_BUILDS.find((x) => x.id === id);
    const mc = presetMachine(id, cfg.c, cfg.r);
    if (!p || !mc) return;
    // a build made for a later age: the run's world moves up to it (all lanes; health still follows the wave)
    if (p.worldAge > tAge) E.setSource({ ...E.source.value, ageOverride: CLOCK_MASTERY.firstAge + p.worldAge });
    set(mc, `"${p.name}" installed${p.worldAge > tAge ? `; the world is now the ${AGES[CLOCK_MASTERY.firstAge + p.worldAge].name} for every lane` : ''}.`);
  };
  const doPaste = () => {
    const d = decodeBuild(paste);
    if (!d.ok) { setMsg(d.error + ' Copy the build from the tree preview (its Share button) and paste it here.'); return; }
    const ageUp = d.build.worldAge > tAge;
    if (ageUp) E.setSource({ ...E.source.value, ageOverride: CLOCK_MASTERY.firstAge + d.build.worldAge });
    set({ level: d.build.level, nodes: [...d.build.nodes], preset: undefined }, `Loaded a level ${d.build.level} build with ${d.build.nodes.length} nodes${ageUp ? `; the world is now the ${AGES[CLOCK_MASTERY.firstAge + d.build.worldAge].name} for every lane` : ''}.${d.dropped.length ? ` ${d.dropped.length} node(s) of the code do not fit the current tree rules (a machine runs at most two masteries) and were left out.` : ''}`);
    setPaste('');
  };
  const cap = levelCap(tAge);
  return (
    <>
      <SheetHead title={m ? machineTitle(cfg) : 'Machine'} sub={`Lane ${lane + 1} · tile ${cfg.c + 1} row ${cfg.r} · ${AGES[CLOCK_MASTERY.firstAge + tAge].name}`} />
      <div class="lab-sh-b">
        <div class="lab-readout">
          <span><i>Gold spent</i> <b class="lab-goldc">{m ? fmt(g.machineGold ? g.machineGold(m) : m.spent) : '–'}</b></span>
          <span><i>Points</i> <b>{sp} of {have}</b></span>
          <span><i>Level</i> <b>{cfg.level}</b>{od ? <i> ({od} overdrive)</i> : null}</span>
          {built?.err ? <span class="bad">{built.err}</span> : null}
        </div>
        {msg ? <p class="lab-msg warn">{msg}</p> : null}

        <span class="lab-lbl">Paste a build</span>
        <textarea class="lab-area lab-paste" rows={2} placeholder="A build code (AOM1...), a link, or the whole text from the tree preview" value={paste}
          onInput={(e) => setPaste((e.target as HTMLTextAreaElement).value)} />
        <div class="lab-share-b"><button class="lab-btn lab-primary" disabled={!paste.trim()} onClick={doPaste}>Use this build</button></div>

        <span class="lab-lbl">Preset builds</span>
        <div class="lab-presetlist">
          {PRESET_BUILDS.map((p) => (
            <button key={p.id} class={'lab-preset' + (cfg.preset === p.id ? ' on' : '')} onClick={() => usePreset(p.id)}>
              <b>{p.name}</b><span class="lab-note">level {p.level} · {AGES[CLOCK_MASTERY.firstAge + p.worldAge].name.split(' ')[0]} · {p.story.split('. ')[0]}.</span>
            </button>
          ))}
        </div>

        <div class="lab-row">
          <div class="lab-col"><b>Level</b><span class="lab-note">level cap {cap} in this age; levels above it are overdrive (power, no point)</span></div>
          <div class="lab-step">
            <button class="lab-btn lab-sq" disabled={cfg.level <= 1} onClick={() => set({ level: Math.max(1, cfg.level - 5) })}>−5</button>
            <Stepper value={cfg.level} min={1} max={MAX_LEVEL} onChange={(v) => set({ level: v })} />
          </div>
        </div>
        <div class="lab-row col">
          <span class="lab-lbl">World age (all lanes)</span>
          <div class="lab-seg lab-seg-tight">
            {RUN_AGES.map((a) => (
              <button key={a} class={'lab-btn' + (CLOCK_MASTERY.firstAge + tAge === a ? ' on' : '')} onClick={() => { E.setSource({ ...E.source.value, ageOverride: a }); setMsg(E.dropNote.value); }}>{AGE_SHORT[a]}</button>
            ))}
          </div>
          <span class="lab-note">Opens deeper columns of the tree and raises the level cap. Going back drops nodes that no longer fit.</span>
        </div>

        <span class="lab-lbl">Modules</span>
        {m && m.modules.length ? m.modules.map((t) => {
          const modes = g.modes(t);
          const dps = g.dps(t);
          return (
            <div class="lab-module" key={t.type} style={{ '--rc': TOWERS[t.type].color }}>
              <div class="lab-module-h"><i /> <b>{TREE.lane[t.type]?.title ?? t.type} {numeral(t.grade ?? 0)}</b>
                <span class="lab-note">{dps > 0 ? `${fmt(dps)}/s, ${hitsText(g.hitsPerShot ? g.hitsPerShot(t) : 1)}` : t.type === 'rally' ? 'boosts the machines around it' : t.type === 'treasury' ? 'pays gold' : ''}</span></div>
              {modes.length ? (
                <div class="lab-chips">
                  {modes.map((md) => <button key={md} class={'lab-chip' + (t.mode === md ? ' on' : '')} onClick={() => set({ modes: { ...cfg.modes, [t.type]: md } })}>{MODE_NAME[md]}</button>)}
                </div>
              ) : null}
            </div>
          );
        }) : <p class="lab-note">{m ? 'No module yet: pick a preset or paste a build.' : built?.err || 'Not built.'}</p>}

        <span class="lab-lbl">Copy this machine (same tile)</span>
        <div class="lab-chips">
          {E.configs.value.map((_, l) => l).filter((l) => l !== lane).map((l) => (
            <button key={l} class="lab-chip" style={{ borderColor: LANE_COL[l] }} onClick={() => E.copyMachine(lane, idx, [l])}>To lane {l + 1}</button>
          ))}
          <button class="lab-chip" onClick={() => E.copyMachine(lane, idx, E.configs.value.map((_, l) => l))}>To all lanes</button>
          <button class="lab-chip" onClick={() => E.copyLane(lane)}>Whole lane to all</button>
        </div>
      </div>
      <div class="lab-sh-f">
        <button class="lab-btn lab-danger" onClick={() => { E.removeMachine(lane, idx); sheet.value = null; }}>Remove</button>
        <button class="lab-btn lab-primary" onClick={() => (sheet.value = null)}>Done</button>
      </div>
    </>
  );
}

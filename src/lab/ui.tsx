// Machine Lab interface (Preact + signals): the enemies bar, two to four lanes with their live readouts, the
// Compare block (the whole run, measured at once after every change), the run controls, the machine editor (the
// game's own machine screen, MachineScreen of src/mastery/embed.tsx, on the machine standing in a lane), and the
// sheets (enemies, share, modifiers).
import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { fmt as gameFmt, TOWERS, META } from '../config';
import { AGES, CLOCK_MASTERY, clockAgeOfWave } from '../data/ages';
import { PRESET_BUILDS } from '../mastery/data/rules';
import { ITEMS } from '../mastery/data/items';
import { TREE, decode as decodeBuild, encode as encodeBuild, levelCap, numeral } from '../mastery/model';
import { MachineScreen, type ScreenView } from '../mastery/embed';
import type { ItemId } from '../mastery/contract';
import * as E from './engine';
import { BUILD, copyText, dismissHint, firstVisit, linkFor, loadText, loadNote, resetToDefault } from './share';
import { resultOf, samePreset, setupText } from './setup';
import { worthText } from './replay';
import { drawLane, artTick, viewOf } from './draw';
import {
  LANES, SHAPE, SHAPES, STREAM_KINDS, MAX_LEVEL, streamKindName, presetMachine, configLanes,
  type LaneStats, type MachineConfig, type SourceConfig, type StreamKind,
} from './sim';
import type { MetaId, TargetMode } from '../types';
import { metaEffect, metaName } from '../ui/data';

const fmt = (n: number): string => (n !== n ? '0' : gameFmt(n));
const fmtS = (s: number): string => (s < 0 ? '–' : s < 100 ? s.toFixed(1) + ' s' : Math.round(s) + ' s');
/** Clear time only when the machines killed everything; with leaks or still running: '–'. */
const clearText = (s: LaneStats): string => (s.leaked > 0 || s.clearAt < 0 ? '–' : fmtS(s.clearAt));
const perGold = (v: number): string => (v >= 100 ? fmt(v) : v.toFixed(2));
const AGE_SHORT = ['Stone', 'Bronze', 'Medieval', 'Industrial', 'Modern', 'Future'];
/** The machine game's ages: absolute world ages from the mastery clock's first (Industrial, Modern, Future). */
const RUN_AGES = [0, 1, 2].map((i) => CLOCK_MASTERY.firstAge + i);
const AW = CLOCK_MASTERY.ageWaves;
const MODE_NAME: Record<TargetMode, string> = { first: 'First', strong: 'Strong', last: 'Last', thickest: 'Thickest' };
const LANE_COL = ['#29E0FF', '#FFD23F', '#FF8A3D', '#B38CFF'];
const NUM_WORD = ['', 'one', 'two', 'three', 'four'];

type Sheet = { kind: 'source' } | { kind: 'mods' } | { kind: 'share' } | null;
const sheet = signal<Sheet>(null);
/** The machine open in the editor (lane, index in the lane), or null. */
export const editing = signal<{ lane: number; idx: number } | null>(null);
const edView = signal<ScreenView>('tree');
const edMenu = signal(false);
type MetricId = 'dealt' | 'dps' | 'kills' | 'leaked' | 'perGold' | 'spent' | 'clear';
const metric = signal<MetricId>('dealt');

function openMachine(lane: number, idx: number): void {
  edMenu.value = false;
  editing.value = { lane, idx };
  if (firstVisit.value) dismissHint();
}

// ---------- app ----------

export function App() {
  const ed = editing.value;
  useLoop();
  useEffect(() => { E.setAutoMeasure(true); }, []);
  return (
    <div class={'lab' + (ed ? ' lab-editing' : '')}>
      <div class="lab-main">
        <header class="lab-top">
          <div class="lab-title">
            <b>Machine Lab</b>
            <span class="lab-build">Test machines side by side</span>
          </div>
          <div class="lab-top-b">
            <button class="lab-btn lab-ghost" onClick={() => (sheet.value = { kind: 'share' })}>Share</button>
            <button class="lab-btn lab-ghost" onClick={() => (sheet.value = { kind: 'mods' })}>Mods{Object.values(E.meta.value).some((v) => v) ? ' •' : ''}</button>
          </div>
        </header>
        {firstVisit.value ? (
          <div class="lab-hint">
            <span>Two machines face the same enemies. <b>Tap or click a machine</b> to change its build, or <b>Duplicate</b> a lane and change one thing: the Compare block shows who wins.</span>
            <button class="lab-btn lab-sq" aria-label="dismiss" onClick={dismissHint}>✕</button>
          </div>
        ) : null}
        {loadNote.value ? (
          <div class="lab-banner">
            <span>{loadNote.value}</span>
            <button class="lab-btn lab-sq" aria-label="dismiss" onClick={() => (loadNote.value = '')}>✕</button>
          </div>
        ) : null}
        <SourceBar />
        <div class="lab-cols">
          <main class="lab-lanes">
            {E.configs.value.map((_, i) => <LaneBox key={i} ix={i} />)}
            {E.configs.value.length < LANES ? (
              <button class="lab-btn lab-addlane" onClick={() => E.addLane()}>+ Add lane {E.configs.value.length + 1} (a copy of lane {E.configs.value.length})</button>
            ) : null}
            <Controls />
          </main>
          <aside class="lab-side">
            <Compare />
            <Foot />
          </aside>
        </div>
      </div>
      {ed ? <Editor lane={ed.lane} idx={ed.idx} /> : null}
      <SheetHost />
    </div>
  );
}

function Foot() {
  const src = E.source.value;
  return (
    <>
      <p class="lab-foot">
        Every lane runs the real game on {src.shape === 'u' ? 'a U-turn lane (two runs joined at the right)' : 'a straight lane'}, and every lane meets exactly the same enemies.
        Machines are built by the game's own rules. Gold is free here: "gold" is what a machine would cost you in a run.
        Compare shows the result of the whole run as soon as you change something; the lanes play it out for you to watch.
        Permanent upgrades are off unless you set them under Mods.
      </p>
      <p class="lab-ver">Version {BUILD.commit} · {BUILD.sim}{BUILD.time ? ` · ${BUILD.time}` : ''}</p>
    </>
  );
}

function SourceBar() {
  const info = E.schedInfo.value;
  const src = E.source.value;
  return (
    <section class="lab-source">
      <button class="lab-src-main" onClick={() => (sheet.value = { kind: 'source' })}>
        <span class="lab-lbl">Enemies · {src.mode === 'wave' ? 'real wave' : 'one kind'}{src.repeat ? ' · repeat' : ''} · {SHAPE[src.shape ?? 'straight'].name} lane</span>
        <b>{info.label} <em>{AGES[info.worldAge].name}</em></b>
        <span class="lab-mut">{info.count} enemies over {info.last.toFixed(1)} s · {fmt(info.totalHp)} health</span>
      </button>
      <div class="lab-wavestep">
        <button class="lab-btn lab-sq" aria-label="previous wave" onClick={() => E.setSource({ ...src, wave: Math.max(1, src.wave - 1) })}>−</button>
        <button class="lab-btn lab-sq" aria-label="next wave" onClick={() => E.setSource({ ...src, wave: Math.min(200, src.wave + 1) })}>+</button>
      </div>
    </section>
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
      const s = editing.value;
      const sel = s ? s.lane + ':' + s.idx : '';
      // redraw when the lanes moved, the selection changed, or now and then (art finishing its load)
      // when drawing is slow (huge crowds on a slow phone) draw every other frame, so the clock keeps its pace
      skip = !skip && perf.draw > 9 && stepped && sel === lastSel;
      const hidden = !!s && window.innerWidth < 1100; // the machine screen covers the lanes on a phone
      if (!skip && !hidden && (stepped || sel !== lastSel || now - lastDraw > 250)) {
        lastDraw = now; lastSel = sel;
        const vh = window.innerHeight;
        for (let i = 0; i < E.lanes.length; i++) {
          const cv = document.getElementById('lane-cv-' + i) as HTMLCanvasElement | null;
          if (!cv || !cv.offsetParent) continue;
          const r = cv.getBoundingClientRect();
          if (r.bottom < 0 || r.top > vh) continue; // off screen: not drawn
          drawLane(cv, E.lanes[i], { selected: s && s.lane === i ? s.idx : -1, worldAge: E.schedInfo.value.worldAge }, now);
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

/** Short words for a lane's machines: "Thousand Rounds" or "L60 Gun VI + Cryo III" (and "+ 1 more"). */
function laneTitle(cfgs: MachineConfig[]): string {
  if (!cfgs.length) return 'No machine: tap a tile beside the lane';
  const one = (c: MachineConfig): string => {
    const p = samePreset(c);
    if (p) return p.name;
    const b = { level: c.level, worldAge: 2, nodes: c.nodes };
    const lanes = configLanes(c).map((m) => `${TREE.lane[m].title} ${numeral(b.nodes.filter((n) => n.startsWith(`spine:${m}:`)).length - 1)}`);
    const items = (c.items ?? []).filter((x) => x).length;
    return `L${c.level} ${lanes.join(' + ') || 'empty'}${items ? ` · ${items} item${items > 1 ? 's' : ''}` : ''}`;
  };
  return one(cfgs[0]) + (cfgs.length > 1 ? ` + ${cfgs.length - 1} more` : '');
}

function LaneBox({ ix }: { ix: number }) {
  void E.tick.value;
  const ref = useRef<HTMLCanvasElement>(null);
  const lane = E.lanes[ix];
  if (!lane) return null;
  const st = lane.stats();
  const cfgs = E.configs.value[ix] ?? [];
  const ed = editing.value;
  const onTap = (ev: MouseEvent) => {
    const cv = ref.current;
    if (!cv) return;
    const rect = cv.getBoundingClientRect();
    const S = rect.width / 10;
    const c = Math.floor((ev.clientX - rect.left) / S);
    const r = Math.floor((ev.clientY - rect.top) / S + viewOf(lane.shapeDef).top);
    if (c < 0 || c > 9) return;
    const at = lane.machineAt(c, r);
    if (at >= 0) { openMachine(ix, at); return; }
    // a tap near a machine (its sprite stands above its tile) still opens it
    const near = lane.machines.findIndex((x) => x.cfg.c === c && Math.abs(x.cfg.r - r) === 1 && !lane.shapeDef.slotRows.includes(r));
    if (near >= 0) { openMachine(ix, near); return; }
    if (lane.shapeDef.slotRows.includes(r) && lane.game.canBuild(c, r)) openMachine(ix, E.addMachine(ix, c, r));
  };
  const err = lane.machines.find((t) => t.err)?.err;
  const many = E.configs.value.length;
  return (
    <section class={'lab-lane' + (ed && ed.lane === ix ? ' is-ed' : '')} style={{ '--lc': LANE_COL[ix] }}>
      <div class="lab-lane-h">
        <span class="lab-lane-n">{ix + 1}</span>
        <button class="lab-lane-t" onClick={() => (cfgs.length ? openMachine(ix, 0) : undefined)}>
          <b>{laneTitle(cfgs)}</b>
          <span class="lab-gold">{fmt(st.spent)} gold{st.income > 0 ? <em class="lab-inc"> +{fmt(st.income)} paid</em> : null}</span>
        </button>
        <button class="lab-btn lab-dup" disabled={many >= LANES} aria-label={`duplicate lane ${ix + 1}`}
          onClick={() => { const n = E.duplicateLane(ix); if (n >= 0 && E.configs.value[n].length) openMachine(n, 0); }}>
          Duplicate
        </button>
        {many > 1 ? <button class="lab-x" aria-label={'remove lane ' + (ix + 1)} onClick={() => { if (editing.value?.lane === ix) editing.value = null; E.removeLane(ix); }}>✕</button> : null}
      </div>
      <canvas id={'lane-cv-' + ix} ref={ref} class="lab-cv" onClick={onTap} />
      <LaneMeter ix={ix} />
      {err ? <div class="lab-err">{err}</div> : null}
      <div class="lab-lane-s">
        <span><i>DMG</i> {fmt(st.dealt)}</span>
        <span><i>DPS</i> {fmt(st.dps)}</span>
        <span><i>Kills</i> {fmt(st.kills)}</span>
        <span class={st.leaked ? 'bad' : ''}><i>Leaked</i> {fmt(st.leaked)}{st.leaked ? <em> {fmt(st.leakedHp)} hp</em> : null}</span>
        <span><i>Clear</i> {clearText(st)}</span>
        <span><i>/gold</i> {perGold(st.perGold)}</span>
      </div>
    </section>
  );
}

// ---------- comparison ----------

interface Metric { id: MetricId; name: string; val: (s: LaneStats) => number; show: (s: LaneStats) => string; low?: boolean; tip: string }
const METRICS: Metric[] = [
  { id: 'dealt', name: 'Damage', val: (s) => s.dealt, show: (s) => fmt(s.dealt), tip: 'Health and shields taken off enemies over the whole run (no overkill).' },
  { id: 'dps', name: 'DPS', val: (s) => s.dps, show: (s) => fmt(s.dps), tip: 'Damage per second, from the first enemy until the lane was clear.' },
  { id: 'kills', name: 'Kills', val: (s) => s.kills, show: (s) => fmt(s.kills), tip: 'Enemies killed (mites released by Splitters count).' },
  { id: 'leaked', name: 'Leaked', val: (s) => s.leaked + s.leakedHp / (s.spawnedHp + 1), show: (s) => fmt(s.leaked), low: true, tip: 'Enemies that reached the exit (fewer is better; equal counts are ranked by the health they took through).' },
  { id: 'perGold', name: 'Dmg/gold', val: (s) => s.perGold, show: (s) => perGold(s.perGold), tip: 'Damage per gold the lane\'s machines would cost in a run (placing and levels).' },
  { id: 'spent', name: 'Gold', val: (s) => (s.spent > 0 ? s.spent : Infinity), show: (s) => fmt(s.spent), low: true, tip: 'Gold the lane\'s machines would cost in a run (cheaper ranks first).' },
  { id: 'clear', name: 'Clear time', val: (s) => (s.clearAt < 0 || s.leaked > 0 ? Infinity : s.clearAt), show: clearText, low: true, tip: 'Seconds until the machines killed the whole stream; a lane that let enemies through has not cleared it.' },
];

/** Thin bar under a lane: its share of the best lane on the chosen measure (the whole run, measured). */
function LaneMeter({ ix }: { ix: number }) {
  const ms = E.measured.value;
  const m = METRICS.find((x) => x.id === metric.value)!;
  if (!ms || !ms.stats[ix]) return <div class="lab-meter" />;
  const vals = ms.stats.map(m.val);
  const fin = vals.filter((v) => isFinite(v) && v > 0);
  const v = vals[ix];
  const w = !isFinite(v) || !fin.length ? 0 : m.low ? (Math.min(...fin) / Math.max(v, 1e-9)) * 100 : (v / Math.max(...fin)) * 100;
  return <div class="lab-meter" title={m.name}><div style={{ width: Math.max(0, Math.min(100, w)) + '%' }} /></div>;
}

/** How a lane compares with the best one: "-23%" down to a tenth, then "÷38" (best is 38 times as good). */
function relText(r: number): string {
  if (!(r > 0)) return '0';
  if (r >= 0.1) return `${((r - 1) * 100).toFixed(0)}%`;
  return '÷' + (1 / r >= 1000 ? fmt(1 / r) : (1 / r).toFixed(1 / r >= 100 ? 0 : 1));
}

/** Lanes ranked on a metric: [lane index, value, best?, text against the best]. */
function ranked(stats: LaneStats[], m: Metric): { i: number; v: number; best: boolean; rel: string }[] {
  const vals = stats.map(m.val);
  const finite = vals.filter((v) => isFinite(v));
  const best = finite.length ? (m.low ? Math.min(...finite) : Math.max(...finite)) : 0;
  const order = vals.map((v, i) => ({ v, i })).sort((a, b) => {
    const fa = isFinite(a.v), fb = isFinite(b.v);
    if (fa !== fb) return fa ? -1 : 1;
    return (m.low ? a.v - b.v : b.v - a.v) || a.i - b.i;
  });
  return order.map(({ v, i }) => {
    const isBest = isFinite(v) && v === best && (m.low || best > 0);
    const rel = isBest ? 'best' : !isFinite(v) ? '' : m.low ? (best > 0 ? `+${((v / best - 1) * 100).toFixed(0)}%` : '') : best > 0 ? relText(v / best) : '';
    return { i, v, best: isBest, rel };
  });
}

/** Per module of a measured lane: its title, colour and share of the lane's damage. */
function moduleShares(ms: E.Measured | null, lane: number): { key: string; title: string; color: string; share: number; dealt: number; kills: number }[] {
  const l = ms?.lanes[lane];
  if (!l) return [];
  const total = l.game.stats.dealt;
  const out: { key: string; title: string; color: string; share: number; dealt: number; kills: number }[] = [];
  l.machines.forEach((x, j) => {
    for (const t of x.m?.modules ?? []) {
      out.push({ key: j + t.type, title: `${l.machines.length > 1 ? `M${j + 1} ` : ''}${TREE.lane[t.type]?.title ?? t.type} ${numeral(t.grade ?? 0)}`, color: TOWERS[t.type].color, share: total > 0 ? t.dealt / total : 0, dealt: t.dealt, kills: t.kills });
    }
  });
  return out;
}

function Compare() {
  const ms = E.measured.value;
  const busy = E.measuring.value;
  const m = METRICS.find((x) => x.id === metric.value)!;
  const stats = ms?.stats ?? [];
  const rows = ranked(stats, m);
  const top = Math.max(0, ...stats.map(m.val).filter((v) => isFinite(v)));
  const lowBest = m.low ? Math.min(...stats.map(m.val).filter((v) => isFinite(v) && v > 0)) : 0;
  return (
    <section class={'lab-cmp' + (busy ? ' is-busy' : '')}>
      <div class="lab-cmp-h">
        <span class="lab-lbl">Compare · whole run{busy ? <em class="lab-measuring"> · measuring…</em> : null}</span>
      </div>
      <div class="lab-tabs" role="tablist">
        {METRICS.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === metric.value} class={'lab-tab' + (x.id === metric.value ? ' on' : '')} onClick={() => (metric.value = x.id)}>{x.name}</button>
        ))}
      </div>
      <p class="lab-note lab-tip">{m.tip}</p>
      {!ms ? <p class="lab-note">Measuring the run…</p> : null}
      {rows.map((r, k) => {
        const s = stats[r.i];
        const v = r.v;
        const w = !isFinite(v) ? 0 : m.low ? (v > 0 ? Math.max(2, (lowBest / v) * 100) : 100) : top > 0 ? Math.max(1, (v / top) * 100) : 0;
        const mods = moduleShares(ms, r.i);
        return (
          <div class="lab-rank" key={r.i} style={{ '--lc': LANE_COL[r.i] }}>
            <div class="lab-bar-row">
              <span class="lab-rank-k">{k + 1}</span>
              <button class="lab-lane-nb" aria-label={`open lane ${r.i + 1}'s machine`} onClick={() => (E.configs.value[r.i]?.length ? openMachine(r.i, 0) : undefined)}><span class="lab-lane-n">{r.i + 1}</span></button>
              <div class="lab-bar"><div class="lab-bar-f" style={{ width: w + '%' }} /></div>
              <b class="lab-bar-v">{m.show(s)}</b>
              <span class={'lab-bar-r' + (r.best ? ' best' : '')}>{r.rel}</span>
            </div>
            <div class="lab-rank-d">
              <span>{fmt(s.dealt)} dmg</span><span>{fmt(s.dps)}/s</span><span>{fmt(s.kills)} kills</span>
              <span class={s.leaked ? 'bad' : ''}>{fmt(s.leaked)} leaked{s.leaked ? ` (${fmt(s.leakedHp)} hp)` : ''}</span>
              <span class="lab-goldc">{fmt(s.spent)} gold</span><span>{perGold(s.perGold)}/gold</span>
              {s.income > 0 ? <span class="lab-inc">+{fmt(s.income)} paid</span> : null}
            </div>
            {mods.length ? (
              <div class="lab-mods">
                <div class="lab-mods-bar">{mods.map((x) => <i key={x.key} style={{ width: x.share * 100 + '%', background: x.color }} />)}</div>
                <div class="lab-mods-t">{mods.map((x) => <span key={x.key}><i style={{ background: x.color }} />{x.title} {Math.round(x.share * 100)}%</span>)}</div>
              </div>
            ) : null}
          </div>
        );
      })}
    </section>
  );
}

// ---------- controls ----------

function Controls() {
  const busy = E.busy.value;
  void E.tick.value;
  const t = Math.max(0, ...E.lanes.map((l) => l.game.time));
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

// ---------- the machine editor ----------

/** Levels a level button of the machine screen stands for in the lab: "max" fills up to the age's cap, then
 *  ten overdrive levels at a time; never past MAX_LEVEL. */
function levelsFor(level: number, count: number, cap: number): number {
  const to = count === Infinity ? (level < cap ? cap : level + 10) : level + count;
  return Math.max(0, Math.min(MAX_LEVEL, to) - level);
}

function Editor({ lane, idx }: { lane: number; idx: number }) {
  const rev = E.configRev.value;
  const L = E.lanes[lane];
  const cfg = E.configs.value[lane]?.[idx];
  const x = L?.machines[idx];
  useEffect(() => { if (!cfg) editing.value = null; }, [cfg]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.mt-sheet.is-win')) editing.value = null; };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [msg, setMsg] = useState<{ key: number; text: string } | null>(null);
  if (!L || !cfg || !x) return null;
  const say = (text: string) => setMsg({ key: Date.now(), text });
  const g = L.game, m = x.m;
  const tAge = E.runTreeAge();
  const cap = levelCap(tAge);
  const edit = (op: Parameters<typeof E.editMachine>[2]) => E.editMachine(lane, idx, op);
  const close = () => { editing.value = null; edMenu.value = false; };
  return (
    <div class="lab-ed" role="dialog" aria-label={`Lane ${lane + 1}: machine`} style={{ '--lc': LANE_COL[lane] }}>
      <EditorBar lane={lane} idx={idx} onClose={close} />
      <div class="lab-ed-screen">
        {m ? (
          <MachineScreen
            build={m} version={rev} pointsLeft={m.pointsLeft} frame={m.worldAge}
            sheet={g.machineSheet(m)}
            offer={(node) => g.nodeSheetOffer(m, node)}
            quote={() => ({ refundPause: 0 })}
            levelQuote={(count) => g.levelQuote(m, levelsFor(m.level, count, cap))}
            levelOffer={(count) => g.levelSheetOffer(m, Math.max(1, levelsFor(m.level, count, cap)))}
            levelCounts={[1, 5, 10, Infinity]}
            catalogue={ITEMS}
            stash={null}
            fitted={m.items}
            itemOffer={(item, slot) => g.itemSheetOffer(m, item, slot)}
            takeOffOffer={(slot) => g.takeOffSheetOffer(m, slot)}
            fitQuote={(item, slot) => {
              // every item is at hand in the lab: ask the game as if it were in the stash
              const had = g.giveItem(item);
              const q = g.fitQuote(m, item, slot);
              if (had) g.stash.splice(g.stash.lastIndexOf(item), 1);
              return q;
            }}
            takeOffQuote={() => ({ pause: 0 })}
            onFit={(item: ItemId, slot?: number) => edit((gg, mm) => { if (gg.giveItem(item) && !gg.fitItem(mm, item, slot)) gg.stash.pop(); })}
            onTakeOff={(slot) => edit((gg, mm) => gg.takeOffItem(mm, slot))}
            onBuy={(node) => edit((gg, mm) => gg.buyNode(mm, node))}
            onRefund={(node) => edit((gg, mm) => gg.refundNode(mm, node))}
            onBuyLevel={(count) => { const n = levelsFor(m.level, count, cap); if (n > 0) edit((gg, mm) => gg.buyLevel(mm, n)); }}
            onLevelDown={() => E.setMachine(lane, idx, { ...cfg, level: cfg.level - 1, preset: undefined })}
            onCopy={async () => {
              const code = encodeBuild({ level: cfg.level, worldAge: tAge, nodes: cfg.nodes, ...(cfg.items ? { items: cfg.items } : {}) });
              const ok = await copyText(code, null);
              return ok ? 'Build copied: paste it into another lane or the tree page' : `Copying is blocked here; the build is ${code}`;
            }}
            onPaste={(code) => pasteBuild(lane, idx, code)}
            view={edView.value}
            onView={(v) => (edView.value = v)}
            layout="phone"
            message={msg}
            sheetExtra={<LabCard lane={lane} idx={idx} onSay={say} />}
          />
        ) : (
          <div class="lab-ed-err">
            <p>{x.err || 'This machine is not built.'}</p>
            <PresetList lane={lane} idx={idx} onDone={say} />
          </div>
        )}
      </div>
      {edMenu.value ? <EditorMenu lane={lane} idx={idx} onSay={say} /> : null}
    </div>
  );
}

/** Loads a pasted build code into a lane's machine (the world moves up to the build's age for every lane). */
function pasteBuild(lane: number, idx: number, code: string): string {
  const cfg = E.configs.value[lane]?.[idx];
  if (!cfg) return '';
  const d = decodeBuild(code);
  if (!d.ok) return d.error;
  const tAge = E.runTreeAge();
  const ageUp = d.build.worldAge > tAge;
  if (ageUp) E.setSource({ ...E.source.value, ageOverride: CLOCK_MASTERY.firstAge + d.build.worldAge });
  const next: MachineConfig = { ...cfg, level: d.build.level, nodes: [...d.build.nodes] };
  delete next.preset;
  if (d.build.items) next.items = [...d.build.items]; else delete next.items;
  E.setMachine(lane, idx, next);
  return `Loaded a level ${d.build.level} build${ageUp ? `; the world is now the ${AGES[CLOCK_MASTERY.firstAge + d.build.worldAge].name} for every lane` : ''}`;
}

/** The editor's top bar: close, one chip per lane (its result on the chosen measure; tap: edit that lane's machine), the lab menu. */
function EditorBar({ lane, idx, onClose }: { lane: number; idx: number; onClose: () => void }) {
  const ms = E.measured.value;
  const busy = E.measuring.value;
  const m = METRICS.find((x) => x.id === metric.value)!;
  const rows = ms ? ranked(ms.stats, m) : [];
  const cfg = E.configs.value[lane]?.[idx];
  const go = (l: number) => {
    const list = E.configs.value[l];
    if (!list) return;
    const same = cfg ? list.findIndex((c) => c.c === cfg.c && c.r === cfg.r) : -1;
    if (same >= 0) openMachine(l, same);
    else if (list.length) openMachine(l, 0);
    else if (cfg) { E.copyMachine(lane, idx, [l]); openMachine(l, 0); }
  };
  return (
    <div class="lab-ed-bar">
      <button class="lab-btn lab-ed-x" aria-label="close the machine (back to the lanes)" onClick={onClose}>✕</button>
      <div class={'lab-ed-lanes' + (busy ? ' is-busy' : '')} role="tablist" aria-label={`Lanes compared on ${m.name}`}>
        {E.configs.value.map((_, l) => {
          const r = rows.find((x) => x.i === l);
          const s = ms?.stats[l];
          return (
            <button key={l} role="tab" aria-selected={l === lane} class={'lab-ed-ln' + (l === lane ? ' on' : '')} style={{ '--lc': LANE_COL[l] }} onClick={() => go(l)}>
              <span class="lab-lane-n">{l + 1}</span>
              <span class="lab-ed-lv"><b>{s ? m.show(s) : '…'}</b><em class={r?.best ? 'best' : ''}>{r ? r.rel || '–' : ''}</em></span>
            </button>
          );
        })}
      </div>
      <button class={'lab-btn lab-ed-menu' + (edMenu.value ? ' on' : '')} aria-expanded={edMenu.value} onClick={() => {
        // one sheet at a time: the machine screen's own window (node, item, level) closes first (it listens for Escape)
        if (!edMenu.value && document.querySelector('.lab-ed .mt-sheet.is-win')) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
        edMenu.value = !edMenu.value;
      }}>Lab</button>
    </div>
  );
}

/** The lab's own actions on the machine: copy it to other lanes, duplicate the lane, presets, targeting, remove. */
function EditorMenu({ lane, idx, onSay }: { lane: number; idx: number; onSay: (t: string) => void }) {
  const n = E.configs.value.length;
  const close = () => (edMenu.value = false);
  return (
    <div class="lab-ed-pop" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div class="lab-ed-card" role="dialog" aria-label="Lab actions">
        <div class="lab-sh-h"><div><b>Lane {lane + 1}: this machine</b><span class="lab-mut">Lab actions (nothing here costs gold)</span></div>
          <button class="lab-btn lab-sq" aria-label="close" onClick={close}>✕</button></div>
        <div class="lab-sh-b">
          <span class="lab-lbl">Compare one change</span>
          <div class="lab-chips">
            <button class="lab-chip lab-chip-main" disabled={n >= LANES} onClick={() => {
              const l = E.duplicateLane(lane);
              if (l < 0) return;
              openMachine(l, Math.min(idx, E.configs.value[l].length - 1));
              onSay(`Lane ${l + 1} is a copy of lane ${lane + 1}: change one thing here`);
            }}>Duplicate this lane{n >= LANES ? ' (four is the most)' : ` as lane ${n + 1}`}</button>
          </div>
          <span class="lab-lbl">Copy this machine (same tile)</span>
          <div class="lab-chips">
            {E.configs.value.map((_, l) => l).filter((l) => l !== lane).map((l) => (
              <button key={l} class="lab-chip" style={{ borderColor: LANE_COL[l] }} onClick={() => { E.copyMachine(lane, idx, [l]); onSay(`Copied to lane ${l + 1}`); close(); }}>To lane {l + 1}</button>
            ))}
            {n > 2 ? <button class="lab-chip" onClick={() => { E.copyMachine(lane, idx, E.configs.value.map((_, l) => l)); onSay('Copied to every lane'); close(); }}>To all lanes</button> : null}
            {n > 1 ? <button class="lab-chip" onClick={() => { E.copyLane(lane); onSay(`Every lane is now lane ${lane + 1}`); close(); }}>Whole lane to all</button> : null}
          </div>
          <span class="lab-lbl">Start from a preset</span>
          <PresetList lane={lane} idx={idx} onDone={(t) => { onSay(t); close(); }} />
          <div class="lab-share-b">
            <button class="lab-btn lab-danger" onClick={() => { editing.value = null; close(); E.removeMachine(lane, idx); }}>Remove this machine</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function PresetList({ lane, idx, onDone }: { lane: number; idx: number; onDone: (t: string) => void }) {
  const cfg = E.configs.value[lane]?.[idx];
  if (!cfg) return null;
  const tAge = E.runTreeAge();
  const use = (id: string) => {
    const p = PRESET_BUILDS.find((x) => x.id === id);
    const mc = presetMachine(id, cfg.c, cfg.r);
    if (!p || !mc) return;
    // a build made for a later age: the run's world moves up to it (all lanes; health still follows the wave)
    if (p.worldAge > tAge) E.setSource({ ...E.source.value, ageOverride: CLOCK_MASTERY.firstAge + p.worldAge });
    E.setMachine(lane, idx, { ...mc, modes: {} });
    onDone(`"${p.name}" installed${p.worldAge > tAge ? `; the world is now the ${AGES[CLOCK_MASTERY.firstAge + p.worldAge].name} for every lane` : ''}`);
  };
  return (
    <div class="lab-presetlist">
      {PRESET_BUILDS.map((p) => (
        <button key={p.id} class={'lab-preset' + (samePreset(cfg)?.id === p.id ? ' on' : '')} onClick={() => use(p.id)}>
          <b>{p.name}</b><span class="lab-note">level {p.level} · {AGES[CLOCK_MASTERY.firstAge + p.worldAge].name.split(' ')[0]} · {p.story.split('. ')[0]}.</span>
        </button>
      ))}
    </div>
  );
}

/** "In the lab" card under the character sheet: gold, the whole run of this lane per module, aim per weapon,
 *  and what each combination node and item adds (the lane measured again without it). */
function LabCard({ lane, idx, onSay }: { lane: number; idx: number; onSay: (t: string) => void }) {
  const L = E.lanes[lane];
  const cfg = E.configs.value[lane]?.[idx];
  const x = L?.machines[idx];
  const ms = E.measured.value;
  const [worth, setWorth] = useState<{ key: string; rows: E.Worth[]; left: number } | null>(null);
  if (!L || !cfg || !x?.m) return null;
  const m = x.m, g = L.game;
  const gold = g.machineGold ? g.machineGold(m) : m.spent;
  const mt = ms?.lanes[lane]?.machines[idx]?.m;
  const lst = ms?.stats[lane];
  const key = JSON.stringify([E.source.value, E.configs.value[lane], E.meta.value]);
  const runWorth = () => {
    const vs = E.worthVariants(cfg);
    if (!vs.length) { onSay('This machine has no combination node and no item'); return; }
    const rows: E.Worth[] = [];
    setWorth({ key, rows: [], left: vs.length });
    let i = 0;
    const step = () => {
      if (i >= vs.length) return;
      const v = vs[i++];
      rows.push({ kind: v.kind, id: v.id, name: v.name, also: v.also, without: E.runLaneWith(lane, idx, v.cfg) });
      setWorth({ key, rows: [...rows], left: vs.length - i });
      if (i < vs.length) setTimeout(step, 0);
    };
    setTimeout(step, 30);
  };
  const synCount = cfg.nodes.filter((n) => TREE.nodes[n]?.kind === 'synergy').length;
  const itemCount = (cfg.items ?? []).filter((it) => it).length;
  return (
    <div class="lab-card">
      <h3>In the lab · lane {lane + 1}</h3>
      <p class="lab-card-gold"><span>Gold spent</span><b class="lab-goldc">{fmt(gold)}</b><em>what this machine would cost in a run: placing it and its {m.level - 1} levels. Free here.</em></p>
      {lst ? (
        <div class="lab-card-run">
          <span class="lab-lbl">This lane, whole run</span>
          <p>{fmt(lst.dealt)} damage · {fmt(lst.dps)}/s · {fmt(lst.kills)} kills · <span class={lst.leaked ? 'bad' : ''}>{fmt(lst.leaked)} leaked</span> · {perGold(lst.perGold)} per gold</p>
          {mt ? mt.modules.map((t) => (
            <div class="lab-card-mod" key={t.type} style={{ '--rc': TOWERS[t.type].color }}>
              <i /> <b>{TREE.lane[t.type]?.title ?? t.type} {numeral(t.grade ?? 0)}</b>
              <span>{fmt(t.dealt)} dmg ({lst.dealt > 0 ? Math.round((t.dealt / lst.dealt) * 100) : 0}%) · {fmt(t.kills)} kills</span>
            </div>
          )) : null}
        </div>
      ) : <p class="lab-note">Measuring the run…</p>}
      {m.modules.some((t) => g.modes(t).length > 1) ? (
        <>
          <span class="lab-lbl">Aim per weapon</span>
          {m.modules.map((t) => {
            const modes = g.modes(t);
            if (modes.length < 2) return null;
            return (
              <div class="lab-aim" key={t.type}>
                <b style={{ color: TOWERS[t.type].color }}>{TREE.lane[t.type]?.title ?? t.type}</b>
                <div class="lab-chips">
                  {modes.map((md) => <button key={md} class={'lab-chip' + (t.mode === md ? ' on' : '')} onClick={() => E.setMachine(lane, idx, { ...cfg, modes: { ...cfg.modes, [t.type]: md } })}>{MODE_NAME[md]}</button>)}
                </div>
              </div>
            );
          })}
        </>
      ) : null}
      <span class="lab-lbl">What its combinations and items add</span>
      {synCount + itemCount === 0 ? <p class="lab-note">No combination node and no item on this machine yet.</p> : (
        <>
          <p class="lab-note">The game counts damage per weapon, not per node or item. The lab measures it: the same lane run again without each one ({synCount} combination node{synCount === 1 ? '' : 's'}, {itemCount} item{itemCount === 1 ? '' : 's'}).</p>
          {worth && worth.key === key ? (
            <ul class="lab-worth">
              {worth.rows.map((w) => lst ? <li key={w.kind + w.id}><b>{w.name}</b>{w.also ? <em> (+{w.also} that need it)</em> : null}<span>{worthText(lst, w.without)}</span></li> : null)}
              {worth.left > 0 ? <li class="lab-note">Measuring {worth.left} more…</li> : null}
            </ul>
          ) : <div class="lab-share-b"><button class="lab-btn" disabled={!lst} onClick={runWorth}>Measure what each adds</button></div>}
        </>
      )}
    </div>
  );
}

// ---------- sheets ----------

function SheetHost() {
  const s = sheet.value;
  if (!s) return null;
  return (
    <div class="lab-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) sheet.value = null; }}>
      <div class="lab-sheet" role="dialog">
        {s.kind === 'source' ? <SourceSheet /> : s.kind === 'share' ? <ShareSheet /> : <ModsSheet />}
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

/** Waves worth a chip: the start, middle and end of each of the three ages on the mastery clock. */
const WAVE_CHIPS: number[] = RUN_AGES.flatMap((_, i) => [i * AW + 1, i * AW + Math.round(AW / 2), (i + 1) * AW]);

function SourceSheet() {
  const [s, setS] = useState<SourceConfig>({ ...E.source.value, kinds: [...E.source.value.kinds] });
  const up = (p: Partial<SourceConfig>) => setS({ ...s, ...p });
  const waveAge = clockAgeOfWave(CLOCK_MASTERY, s.wave);
  const toggleKind = (k: StreamKind) => {
    const has = s.kinds.includes(k);
    const kinds = has ? s.kinds.filter((x) => x !== k) : [...s.kinds, k];
    up({ kinds: kinds.length ? kinds : [k] });
  };
  const n = E.configs.value.length;
  return (
    <>
      <SheetHead title="Enemies" sub={n === 1 ? 'For the lane' : n === 2 ? 'The same for both lanes' : `The same for all ${NUM_WORD[n]} lanes`} />
      <div class="lab-sh-b">
        <div class="lab-seg">
          <button class={'lab-btn' + (s.mode === 'wave' ? ' on' : '')} onClick={() => up({ mode: 'wave' })}>A real wave</button>
          <button class={'lab-btn' + (s.mode === 'custom' ? ' on' : '')} onClick={() => up({ mode: 'custom' })}>Chosen kinds</button>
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
          {WAVE_CHIPS.map((w) => (
            <button key={w} class={'lab-chip' + (s.wave === w ? ' on' : '')} onClick={() => up({ wave: w })}>{w}</button>
          ))}
        </div>
        <span class="lab-note">On the machine game's clock: waves 1–{AW} are {AGES[RUN_AGES[0]].name}, {AW + 1}–{2 * AW} {AGES[RUN_AGES[1]].name}, {2 * AW + 1} on {AGES[RUN_AGES[2]].name}. Health always follows the wave number.</span>
        {s.mode === 'custom' ? (
          <>
            <div class="lab-row col">
              <span class="lab-lbl">Kinds (they take turns)</span>
              <div class="lab-chips">
                {STREAM_KINDS.map((k) => (
                  <button key={k} class={'lab-chip' + (s.kinds.includes(k) ? ' on' : '')} onClick={() => toggleKind(k)}>{streamKindName(k)}</button>
                ))}
              </div>
              <div class="lab-chips lab-quick">
                <button class="lab-chip" onClick={() => up({ kinds: ['champion'], count: 1 })}>One champion</button>
                <button class="lab-chip" onClick={() => up({ kinds: ['ageboss'], count: 1 })}>The age boss</button>
                <button class="lab-chip" onClick={() => up({ kinds: ['brute'], count: 40, spacing: 0.4 })}>40 Brutes</button>
                <button class="lab-chip" onClick={() => up({ kinds: ['swarmling'], count: 200, spacing: 0.05 })}>A swarm of 200</button>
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
        <div class="lab-row col">
          <span class="lab-lbl">World age (machines' tree and level cap, enemy look)</span>
          <div class="lab-chips">
            <button class={'lab-chip' + (s.ageOverride < 0 ? ' on' : '')} onClick={() => up({ ageOverride: -1 })}>The wave's own ({AGE_SHORT[waveAge]})</button>
            {RUN_AGES.map((i) => (
              <button key={i} class={'lab-chip' + (s.ageOverride === i ? ' on' : '')} onClick={() => up({ ageOverride: i })}>{AGE_SHORT[i]}</button>
            ))}
          </div>
        </div>
        <div class="lab-row col">
          <span class="lab-lbl">Lane shape (all lanes)</span>
          <div class="lab-seg lab-seg-tight">
            {SHAPES.map((sh) => (
              <button key={sh} class={'lab-btn' + ((s.shape ?? 'straight') === sh ? ' on' : '')} onClick={() => up({ shape: sh })}>{SHAPE[sh].name}</button>
            ))}
          </div>
          <span class="lab-note">{(s.shape ?? 'straight') === 'u' ? 'Two runs joined at the right: machines between them reach both, beams and splashes cross the lane twice.' : 'One run from left to right: the plainest test, the worst case for beams.'}</span>
        </div>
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
    setMsg(r ? `${what} copied.` : `Copying was blocked here. The ${what.toLowerCase()} is selected below: copy it by hand (long-press, Copy).`);
    if (!r) setTimeout(() => { area.current?.focus(); area.current?.select(); }, 30);
  };
  const doCopySetup = () => {
    const ms = E.measureSync(); // the whole run's results (the same the replay prints)
    const s = E.currentSetup(BUILD);
    copy(setupText({ ...s, results: ms.stats.map(resultOf) }, Math.max(...ms.lanes.map((l) => l.game.time))), 'Setup');
  };
  const doCopyLink = () => {
    const l = linkFor(E.currentSetup(BUILD));
    if (!l.ok) { setMsg(l.error); return; }
    copy(l.link, 'Link');
  };
  const doLoad = () => {
    const r = loadText(paste);
    setMsg(r);
    if (r.startsWith('Loaded')) { setPaste(''); sheet.value = null; editing.value = null; }
  };
  return (
    <>
      <SheetHead title="Share" sub="Copy this setup, or load one" />
      <div class="lab-sh-b">
        <div class="lab-share-b">
          <button class="lab-btn lab-primary" onClick={doCopySetup}>Copy setup</button>
          <button class="lab-btn" onClick={doCopyLink}>Copy link</button>
        </div>
        <span class="lab-note">"Copy setup" copies a short text: the enemies, each lane's machines (their nodes in order, level, items and aim), the results, and a code that rebuilds exactly this setup. "Copy link" makes a link that opens it.</span>
        {msg ? <p class={'lab-msg' + (manual || /not|No |damaged|version/.test(msg) ? ' warn' : '')}>{msg}</p> : null}
        <textarea ref={area} class={'lab-area' + (field ? '' : ' hidden')} readOnly value={field} rows={6} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} />
        <span class="lab-lbl">Load setup</span>
        <textarea class="lab-area lab-paste" rows={4} placeholder="Paste the copied text, the code (AODLAB3...) or a link" value={paste}
          onInput={(e) => setPaste((e.target as HTMLTextAreaElement).value)} />
        <div class="lab-share-b">
          <button class="lab-btn lab-primary" disabled={!paste.trim()} onClick={doLoad}>Load</button>
          <button class="lab-btn lab-danger" onClick={() => { resetToDefault(); editing.value = null; setMsg('Back to the first setup.'); }}>Start over</button>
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
            <div class="lab-col"><b>{metaName(d, true)}</b><span class="lab-note">Each level: {metaEffect(d.id, 1, true)}{(m[d.id] ?? 0) > 0 ? `. Now: ${metaEffect(d.id, m[d.id] ?? 0, true)}` : ''}</span></div>
            <Stepper value={m[d.id] ?? 0} min={0} max={d.max} onChange={(v) => setM({ ...m, [d.id]: v })} />
          </div>
        ))}
        <span class="lab-note">These are the game's permanent upgrades (its Upgrades screen). Items are fitted per machine, in its Items view: every item is at hand in the lab.</span>
      </div>
      <div class="lab-sh-f">
        <button class="lab-btn lab-ghost" onClick={() => setM({})}>All 0</button>
        <button class="lab-btn lab-primary" onClick={() => { E.setMeta(m); sheet.value = null; }}>Apply</button>
      </div>
    </>
  );
}

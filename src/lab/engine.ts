// Machine Lab controller: the source, the lanes' machine configs, the run clock (fixed 1/60 steps, capped per
// frame), "run to the end at once", and copy between lanes. UI state lives in signals (Preact). The lanes run on
// the mastery clock (Industrial, Modern, Future; 60 waves an age).
import { signal } from '@preact/signals';
import {
  DT, LANES, Lane, shapeOf, defaultSource, defaultMachine, emptyMachine, fitMachine, makeSchedule, treeAge,
  type LaneStats, type MachineConfig, type Schedule, type SourceConfig,
} from './sim';
import { defaultSetup, resultOf, type BuildId, type Setup } from './setup';
import { CLOCK_MASTERY } from '../data/ages';
import { nodeLabel } from '../mastery/model';
import type { NodeId } from '../mastery/contract';
import type { MetaLevels } from '../types';

export type Speed = 1 | 2 | 4 | 8;
/** Most simulation steps per lane in one animation frame (8x at 60 fps needs 8). */
const MAX_STEPS_PER_FRAME = 10;
/** Time budget per frame for stepping, ms: past it the lab runs slower than asked instead of stuttering. */
const FRAME_BUDGET_MS = 11;

export const source = signal<SourceConfig>(defaultSource());
export const configs = signal<MachineConfig[][]>(defaultSetup().lanes);
export const meta = signal<MetaLevels>({});
export const playing = signal(true);
export const speed = signal<Speed>(1);
/** Bumps whenever readouts should be redrawn (a few times a second, and after a reset or a fast run). */
export const tick = signal(0);
export const busy = signal<string>('');
export const schedInfo = signal<{ label: string; count: number; last: number; totalHp: number; worldAge: number; kinds: string }>({ label: '', count: 0, last: 0, totalHp: 0, worldAge: 3, kinds: '' });
export const finished = signal(false);
/** What the last change had to drop to keep every machine legal ('' = nothing). */
export const dropNote = signal('');

let sched: Schedule = makeSchedule(source.value, CLOCK_MASTERY);
export const lanes: Lane[] = [];
for (let i = 0; i < configs.value.length; i++) lanes.push(new Lane(i, configs.value[i], sched, source.value.repeat, meta.value));
updateInfo();

/** World age the tree sees in this run (0 Industrial, 1 Modern, 2 Future). */
export function runTreeAge(): number { return treeAge(sched.worldAge); }

function updateInfo(): void {
  const kinds = new Map<string, number>();
  for (const s of sched.spawns) {
    const k = s.type === 'boss' ? (s.ageBoss ? 'Age boss' : 'Champion') : s.type;
    kinds.set(k, (kinds.get(k) ?? 0) + 1);
  }
  schedInfo.value = {
    label: sched.label, count: sched.spawns.length, last: sched.last, totalHp: sched.totalHp, worldAge: sched.worldAge,
    kinds: [...kinds].map(([k, n]) => `${n} ${k}`).join(', '),
  };
}

/** Everything back to the start (machines rebuilt, stream at t = 0). */
export function resetAll(): void {
  const n = configs.value.length;
  while (lanes.length > n) lanes.pop();
  for (let i = 0; i < n; i++) {
    if (i < lanes.length) lanes[i].reset(configs.value[i], sched, source.value.repeat, meta.value);
    else lanes.push(new Lane(i, configs.value[i], sched, source.value.repeat, meta.value));
  }
  finished.value = false;
  acc = 0;
  tick.value++;
}

/** Fits every machine to the run's tree age; returns a sentence about what had to go ('' when nothing). */
function fitAll(list: MachineConfig[][], tAge: number): { list: MachineConfig[][]; note: string } {
  const parts: string[] = [];
  const out = list.map((l, li) => l.map((c) => {
    const f = fitMachine(c, tAge);
    if (f.dropped.length) parts.push(`lane ${li + 1}: ${dropWords(f.dropped)}`);
    return f.dropped.length || f.cfg.level !== c.level ? { ...f.cfg, preset: undefined } : f.cfg;
  }));
  return { list: out, note: parts.length ? 'Dropped to keep the builds legal: ' + parts.join('; ') + '.' : '' };
}
function dropWords(ids: readonly NodeId[]): string {
  const names = ids.slice(0, 3).map((id) => nodeLabel(id));
  return names.join(', ') + (ids.length > 3 ? ` and ${ids.length - 3} more` : '');
}

export function setSource(s: SourceConfig): void {
  // machines on rows the new lane shape does not offer go (the U-turn has more rows than the straight lane)
  const rows = shapeOf(s).slotRows;
  let list = configs.value;
  if (list.some((l) => l.some((c) => !rows.includes(c.r)))) list = list.map((l) => l.filter((c) => rows.includes(c.r)));
  source.value = s;
  sched = makeSchedule(s, CLOCK_MASTERY);
  updateInfo();
  const f = fitAll(list, runTreeAge());
  dropNote.value = f.note;
  configs.value = f.list;
  resetAll();
}

export function setMeta(m: MetaLevels): void { meta.value = m; resetAll(); }

function setConfigs(next: MachineConfig[][]): void { configs.value = next; resetAll(); }

/** Replaces a machine's config, made legal for the run's world age; returns what had to be dropped. */
export function setMachine(lane: number, idx: number, cfg: MachineConfig): NodeId[] {
  const f = fitMachine(cfg, runTreeAge());
  const next = configs.value.map((l) => l.slice());
  next[lane][idx] = f.cfg;
  dropNote.value = f.dropped.length ? `Dropped to keep the build legal: ${dropWords(f.dropped)}.` : '';
  setConfigs(next);
  return f.dropped;
}

export function addMachine(lane: number, c: number, r: number): number {
  const next = configs.value.map((l) => l.slice());
  next[lane].push(emptyMachine(c, r, runTreeAge()));
  setConfigs(next);
  return next[lane].length - 1;
}

export function removeMachine(lane: number, idx: number): void {
  const next = configs.value.map((l) => l.slice());
  next[lane].splice(idx, 1);
  setConfigs(next);
}

/** Puts a copy of the machine on the same tile of lane `to` (replacing what stands there). */
export function copyMachine(lane: number, idx: number, to: number[]): void {
  const cfg = configs.value[lane][idx];
  const next = configs.value.map((l) => l.slice());
  for (const t of to) {
    if (t === lane || !next[t]) continue;
    const j = next[t].findIndex((x) => x.c === cfg.c && x.r === cfg.r);
    const copy = cloneCfg(cfg);
    if (j >= 0) next[t][j] = copy; else next[t].push(copy);
  }
  setConfigs(next);
}

/** A new lane at the end (up to four): a copy of the last lane, so one thing can be changed on it. */
export function addLane(): void {
  const c = configs.value;
  if (c.length >= LANES) return;
  const last = c[c.length - 1] ?? [defaultMachine()];
  setConfigs([...c, last.map(cloneCfg)]);
}

export function removeLane(i: number): void {
  const c = configs.value;
  if (c.length <= 1) return;
  setConfigs(c.filter((_, k) => k !== i));
}

function cloneCfg(c: MachineConfig): MachineConfig {
  return { ...c, nodes: [...c.nodes], modes: { ...c.modes } };
}

/** Copies a whole lane (every machine) to the other lanes. */
export function copyLane(lane: number): void {
  const src = configs.value[lane];
  setConfigs(configs.value.map((l, i) => (i === lane ? l : src.map(cloneCfg))));
}

/** The current setup (lanes, enemies, modifiers, build; the results so far when asked). */
export function currentSetup(build: BuildId, withResults = false): Setup {
  return {
    source: { ...source.value, kinds: [...source.value.kinds] }, lanes: configs.value.map((l) => l.map(cloneCfg)), meta: { ...meta.value }, build,
    results: withResults ? lanes.map((l) => resultOf(l.stats())) : undefined,
  };
}

/** Loads a setup: everything back to the start with its lanes, enemies and modifiers. */
export function applySetup(s: Setup): void {
  source.value = { ...s.source, kinds: [...s.source.kinds] };
  sched = makeSchedule(source.value, CLOCK_MASTERY);
  updateInfo();
  meta.value = { ...s.meta };
  const f = fitAll(s.lanes.slice(0, LANES).map((l) => l.map(cloneCfg)), runTreeAge());
  dropNote.value = f.note;
  configs.value = f.list;
  resetAll();
}

/** Steps every lane to its end at once (no drawing); the page's async runToEnd runs the same steps in slices. */
export function runToEndSync(): void {
  for (const l of lanes) { l.drawFx = false; l.shots.length = 0; l.texts.length = 0; }
  let any = true;
  while (any) { any = false; for (const l of lanes) if (!l.done) { l.step(); any = true; } }
  finished.value = true;
  tick.value++;
}


export function allDone(): boolean { return lanes.every((l) => l.done); }

// ---------- clock ----------

let acc = 0;
let lastTick = 0;

/** Advances the lanes for one animation frame; returns true when something stepped. */
export function frame(dtReal: number, now: number): boolean {
  let stepped = false;
  if (playing.value && !busy.value && !finished.value) {
    acc += Math.min(0.1, dtReal) * speed.value;
    let n = Math.min(MAX_STEPS_PER_FRAME, Math.floor(acc / DT + 1e-6));
    const t0 = performance.now();
    while (n-- > 0) {
      for (const l of lanes) if (!l.done) l.step();
      acc -= DT;
      stepped = true;
      if (performance.now() - t0 > FRAME_BUDGET_MS) { acc = Math.min(acc, DT); break; }
    }
    if (acc > DT * MAX_STEPS_PER_FRAME) acc = DT * MAX_STEPS_PER_FRAME;
    if (allDone()) { finished.value = true; tick.value++; }
  }
  if (now - lastTick > 200) { lastTick = now; if (stepped) tick.value++; }
  return stepped;
}

/** Steps all four lanes to the end without drawing (in slices so the page stays responsive). */
export function runToEnd(): Promise<void> {
  if (busy.value) return Promise.resolve();
  busy.value = 'Running';
  for (const l of lanes) { l.drawFx = false; l.shots.length = 0; l.texts.length = 0; }
  return new Promise((resolve) => {
    const slice = (): void => {
      const t0 = performance.now();
      while (performance.now() - t0 < 30) {
        let any = false;
        for (const l of lanes) if (!l.done) { l.step(); any = true; }
        if (!any) break;
      }
      const t = Math.max(...lanes.map((l) => l.game.time));
      if (!allDone()) { busy.value = `Running: ${t.toFixed(0)} s`; setTimeout(slice, 0); return; }
      for (const l of lanes) l.drawFx = true;
      busy.value = '';
      finished.value = true;
      tick.value++;
      resolve();
    };
    setTimeout(slice, 0);
  });
}

export function laneStats(): LaneStats[] { return lanes.map((l) => l.stats()); }

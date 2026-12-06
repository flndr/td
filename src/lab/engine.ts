// Machine Lab controller: the source, the lanes' machine configs, the run clock (fixed 1/60 steps, capped per
// frame), "run to the end at once", copy and duplicate between lanes, edits of a lane's machine with the game's
// own calls, and the MEASURED result: after every change the whole run is played to its end off screen (the same
// Lane code, so the same numbers the animated lanes reach at their end and the replay script prints). UI state
// lives in signals (Preact). The lanes run on the mastery clock (Industrial, Modern, Future: CLOCK_MASTERY).
import { signal } from '@preact/signals';
import {
  DT, LANES, Lane, shapeOf, defaultSource, defaultMachine, emptyMachine, fitMachine, makeSchedule, treeAge,
  type LaneStats, type MachineConfig, type Schedule, type SourceConfig,
} from './sim';
import { defaultSetup, resultOf, samePreset, type BuildId, type Setup } from './setup';
import { CLOCK_MASTERY } from '../data/ages';
import { TREE, nodeLabel } from '../mastery/model';
import { ITEMS } from '../mastery/data/items';
import type { NodeId } from '../mastery/contract';
import type { Game } from '../game';
import type { Machine, MetaLevels } from '../types';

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
/** Bumps with every change of a machine config (the machine screen re-reads its machine on it). */
export const configRev = signal(0);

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
  configRev.value++;
  if (autoMeasure) scheduleMeasure();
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

/** A config read back from a machine the game has just changed (level, nodes, items); targeting and tile kept. */
function readBack(cfg: MachineConfig, m: Machine): MachineConfig {
  const out: MachineConfig = { ...cfg, level: m.level, nodes: [...m.nodes], modes: { ...cfg.modes } };
  if (m.items.some((x) => x)) out.items = [...m.items]; else delete out.items;
  if (!samePreset(out)) delete out.preset;
  return out;
}

/**
 * Changes a lane's machine with the game's own calls on the machine standing in the lane (`op` does the buying,
 * refunding, levelling or fitting and says whether the game did it); the result is read back into the config and
 * every lane starts again from it. False when the game refused (nothing changes).
 */
export function editMachine(lane: number, idx: number, op: (g: Game, m: Machine) => unknown): boolean {
  const L = lanes[lane];
  const x = L?.machines[idx];
  if (!x || !x.m) return false;
  const before = JSON.stringify([x.m.level, x.m.nodes, x.m.items]);
  op(L.game, x.m);
  if (JSON.stringify([x.m.level, x.m.nodes, x.m.items]) === before) return false;
  setMachine(lane, idx, readBack(configs.value[lane][idx], x.m));
  return true;
}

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

export function cloneCfg(c: MachineConfig): MachineConfig {
  const out: MachineConfig = { ...c, nodes: [...c.nodes], modes: { ...c.modes } };
  if (c.items) out.items = [...c.items];
  return out;
}

/** A copy of lane `i` as a new lane at the end (up to four); returns its index, or -1 when four are there. */
export function duplicateLane(i: number): number {
  const c = configs.value;
  if (c.length >= LANES || !c[i]) return -1;
  setConfigs([...c, c[i].map(cloneCfg)]);
  return c.length;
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

// ---------- the measured result: the whole run, played off screen ----------

export interface Measured {
  /** The setup it belongs to (lanes, enemies, modifiers). */
  key: string;
  stats: LaneStats[];
  /** The lanes as they ended (their games: per machine and module what happened). */
  lanes: Lane[];
}
/** The last finished measurement (null before the first); `measuring` is set while one runs. */
export const measured = signal<Measured | null>(null);
export const measuring = signal(false);
let autoMeasure = false;
let mTimer: ReturnType<typeof setTimeout> | undefined;
let mJob = 0;

function setupKey(): string { return JSON.stringify([source.value, configs.value, meta.value]); }
function freshLanes(): Lane[] { return configs.value.map((c, i) => new Lane(i, c, sched, source.value.repeat, meta.value)); }

/** The page measures after every change (tests and the replay measure when they ask). */
export function setAutoMeasure(on: boolean): void { autoMeasure = on; if (on) scheduleMeasure(); }

/** Measures now, at once (the copied setup's results; tests). */
export function measureSync(): Measured {
  const key = setupKey();
  if (measured.value && measured.value.key === key && !measuring.value) return measured.value;
  const ls = freshLanes();
  let any = true;
  while (any) { any = false; for (const l of ls) if (!l.done) { l.step(); any = true; } }
  mJob++;
  measuring.value = false;
  const m = { key, stats: ls.map((l) => l.stats()), lanes: ls };
  measured.value = m;
  return m;
}

/** Starts a measurement in slices (the page stays responsive); a newer change cancels it. */
export function scheduleMeasure(): void {
  clearTimeout(mTimer);
  const key = setupKey();
  if (measured.value && measured.value.key === key) { measuring.value = false; return; }
  const job = ++mJob;
  measuring.value = true;
  let ls: Lane[] | null = null;
  const slice = (): void => {
    if (job !== mJob) return;
    if (!ls) ls = freshLanes();
    const t0 = performance.now();
    let any = true;
    while (any && performance.now() - t0 < 24) { any = false; for (const l of ls) if (!l.done) { l.step(); any = true; } }
    if (any) { mTimer = setTimeout(slice, 0); return; }
    measuring.value = false;
    measured.value = { key, stats: ls.map((l) => l.stats()), lanes: ls };
  };
  mTimer = setTimeout(slice, 120);
}

/** The measurement of the current setup, when it is finished (null while measuring or stale). */
export function currentMeasured(): Measured | null {
  const m = measured.value;
  return m && m.key === setupKey() ? m : null;
}

// ---------- what a combination node or an item adds (the same lane without it, measured) ----------

export interface Worth { kind: 'synergy' | 'item'; id: string; name: string; /** What else had to go with it (nodes that need it). */ also: number; without: LaneStats }

/** The variants of a machine to measure: without each combination node it owns (and what needs it), without each item. */
export function worthVariants(cfg: MachineConfig): { kind: Worth['kind']; id: string; name: string; also: number; cfg: MachineConfig }[] {
  const out: { kind: Worth['kind']; id: string; name: string; also: number; cfg: MachineConfig }[] = [];
  for (const id of cfg.nodes) {
    const n = TREE.nodes[id];
    if (!n || n.kind !== 'synergy') continue;
    const gone = new Set<string>([id]);
    for (const k of cfg.nodes) if (TREE.nodes[k]?.requires.some((r) => gone.has(r))) gone.add(k);
    out.push({ kind: 'synergy', id, name: nodeLabel(id), also: gone.size - 1, cfg: { ...cloneCfg(cfg), nodes: cfg.nodes.filter((k) => !gone.has(k)), preset: undefined } });
  }
  (cfg.items ?? []).forEach((id, i) => {
    if (!id) return;
    const items = [...cfg.items!];
    items[i] = null;
    out.push({ kind: 'item', id, name: ITEMS.find((it) => it.id === id)?.name ?? id, also: 0, cfg: { ...cloneCfg(cfg), items } });
  });
  return out;
}

/** Runs one lane of the current setup to its end with machine `idx` replaced by `cfg`. */
export function runLaneWith(lane: number, idx: number, cfg: MachineConfig): LaneStats {
  const cfgs = configs.value[lane].map((c, i) => (i === idx ? cfg : c));
  const l = new Lane(lane, cfgs, sched, source.value.repeat, meta.value);
  while (!l.done) l.step();
  return l.stats();
}

/** Every variant of machine `idx` on `lane`, measured (synchronous: the replay script; the page runs them one by one). */
export function worthSync(lane: number, idx: number): Worth[] {
  const cfg = configs.value[lane]?.[idx];
  if (!cfg) return [];
  return worthVariants(cfg).map((v) => ({ kind: v.kind, id: v.id, name: v.name, also: v.also, without: runLaneWith(lane, idx, v.cfg) }));
}

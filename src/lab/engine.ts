// Tower Lab controller: the source, the four lanes' tower configs, the run clock (fixed 1/60 steps, capped
// per frame), "run to the end at once", and copy between lanes. UI state lives in signals (Preact).
import { signal } from '@preact/signals';
import {
  DT, LANES, Lane, defaultSource, defaultTower, makeSchedule, normalize, newTower,
  type LaneStats, type Schedule, type SourceConfig, type TowerConfig,
} from './sim';
import type { MetaLevels, TowerId } from '../types';

export type Speed = 1 | 2 | 4 | 8;
/** Most simulation steps per lane in one animation frame (8x at 60 fps needs 8). */
const MAX_STEPS_PER_FRAME = 10;
/** Time budget per frame for stepping, ms: past it the lab runs slower than asked instead of stuttering. */
const FRAME_BUDGET_MS = 11;

export const source = signal<SourceConfig>(defaultSource());
export const configs = signal<TowerConfig[][]>([0, 1, 2, 3].map(() => [defaultTower()]));
export const meta = signal<MetaLevels>({});
export const playing = signal(true);
export const speed = signal<Speed>(1);
/** Bumps whenever readouts should be redrawn (a few times a second, and after a reset or a fast run). */
export const tick = signal(0);
export const busy = signal<string>('');
export const schedInfo = signal<{ label: string; count: number; last: number; totalHp: number; worldAge: number; kinds: string }>({ label: '', count: 0, last: 0, totalHp: 0, worldAge: 0, kinds: '' });
export const finished = signal(false);

let sched: Schedule = makeSchedule(source.value);
export const lanes: Lane[] = [];
for (let i = 0; i < LANES; i++) lanes.push(new Lane(i, configs.value[i], sched, source.value.repeat, meta.value));
updateInfo();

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

/** Everything back to the start (towers rebuilt, stream at t = 0). */
export function resetAll(): void {
  for (let i = 0; i < LANES; i++) lanes[i].reset(configs.value[i], sched, source.value.repeat, meta.value);
  finished.value = false;
  acc = 0;
  tick.value++;
}

export function setSource(s: SourceConfig): void {
  source.value = s;
  sched = makeSchedule(s);
  updateInfo();
  resetAll();
}

export function setMeta(m: MetaLevels): void { meta.value = m; resetAll(); }

function setConfigs(next: TowerConfig[][]): void { configs.value = next; resetAll(); }

export function setTower(lane: number, idx: number, cfg: TowerConfig): void {
  const next = configs.value.map((l) => l.slice());
  next[lane][idx] = normalize(cfg);
  setConfigs(next);
}

export function addTower(lane: number, c: number, r: number, family: TowerId = 'shooter'): number {
  const next = configs.value.map((l) => l.slice());
  next[lane].push(newTower(family, c, r));
  setConfigs(next);
  return next[lane].length - 1;
}

export function removeTower(lane: number, idx: number): void {
  const next = configs.value.map((l) => l.slice());
  next[lane].splice(idx, 1);
  setConfigs(next);
}

/** Puts a copy of the tower on the same tile of lane `to` (replacing what stands there). */
export function copyTower(lane: number, idx: number, to: number[]): void {
  const cfg = configs.value[lane][idx];
  const next = configs.value.map((l) => l.slice());
  for (const t of to) {
    if (t === lane) continue;
    const j = next[t].findIndex((x) => x.c === cfg.c && x.r === cfg.r);
    const copy = { ...cfg, buy: [...cfg.buy] as TowerConfig['buy'], paths: [...cfg.paths] as TowerConfig['paths'] };
    if (j >= 0) next[t][j] = copy; else next[t].push(copy);
  }
  setConfigs(next);
}

/** Copies a whole lane (every tower) to the other lanes. */
export function copyLane(lane: number): void {
  const src = configs.value[lane];
  setConfigs(configs.value.map((l, i) => (i === lane ? l : src.map((c) => ({ ...c, buy: [...c.buy] as TowerConfig['buy'], paths: [...c.paths] as TowerConfig['paths'] })))));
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

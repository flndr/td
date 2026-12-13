// Stress and performance (owner: REGRESS; the owner's brief sections 6.2 "stress benchmark", 9.6 and 23
// "performance regression"). The extreme scenarios run like any other (runScenario on the game's fight); their
// deterministic figures (ticks, peaks, dropped effects by reason) are compared like the regression's, and their
// timings as RATIOS to a small calibration scenario run in the same process just before: raw milliseconds differ
// from machine to machine and with the load, a ratio much less.
//
// Browser-safe: the command measures the heap (process.memoryUsage) and passes it in.
import type { RunResult } from '../run/types';
import { checkTolerance } from '../stats';
import { compareScenario, toleranceRow, type CompareOptions } from './compare';
import { round } from './figures';
import type { Baseline, CompareRow, FigureDef, MachineNote, ScenarioCompare, StressPerf, SuiteEntry, ToleranceSpec } from './types';

/** Tolerances of the timing ratios: generous (a shared machine is noisy), and only a slowdown counts. */
export const DEFAULT_STRESS_TOLERANCES: { ratio: ToleranceSpec; worst: ToleranceSpec; memory: ToleranceSpec } = {
  ratio: { warn: { relative: 1 }, fail: { relative: 3 }, direction: 'increase' },
  worst: { warn: { relative: 3 }, fail: null, direction: 'increase' },
  memory: { warn: { absolute: 50, relative: 1 }, fail: null, direction: 'increase' },
};

/** The deterministic performance figures (from the telemetry's performance section: counted, not timed). */
export const PEAK_FIGURES: readonly FigureDef[] = [
  { key: 'ticks', label: 'ticks simulated', path: 'telemetry.performance.ticks', unit: 'count' },
  { key: 'peakEnemies', label: 'peak enemies alive', path: 'telemetry.performance.peakEnemies', unit: 'peak' },
  { key: 'peakProjectiles', label: 'peak projectiles', path: 'telemetry.performance.peakProjectiles', unit: 'peak' },
  { key: 'peakFields', label: 'peak weapon fields and links', path: 'telemetry.performance.peakFields', unit: 'peak' },
  { key: 'peakElementZones', label: 'peak element zones', path: 'telemetry.performance.peakElementZones', unit: 'peak' },
  { key: 'peakStatuses', label: 'peak statuses alive', path: 'telemetry.performance.peakStatuses', unit: 'peak' },
  { key: 'peakQueue', label: 'peak actions in one tick', path: 'telemetry.performance.peakQueue', unit: 'peak' },
  { key: 'peakDelayed', label: 'peak delayed actions', path: 'telemetry.performance.peakDelayed', unit: 'peak' },
  { key: 'peakElementQueue', label: 'peak element triggers waiting', path: 'telemetry.performance.peakElementQueue', unit: 'peak' },
  { key: 'peakOffspringWaiting', label: 'peak offspring waiting', path: 'telemetry.performance.peakOffspringWaiting', unit: 'peak' },
];

/** The dropped-effect reasons of results and of a baseline, as figures (a reason absent from a run reads 0). */
export function droppedFigures(results: readonly RunResult[], baseline: Baseline | null): FigureDef[] {
  const reasons = new Set<string>();
  for (const r of results) for (const k of Object.keys(r.telemetry?.damage.lost.dropped ?? {})) reasons.add(k);
  for (const d of baseline?.figureDefs ?? []) if (d.key.startsWith('dropped:')) reasons.add(d.key.slice(8));
  return [...reasons].sort().map((why) => ({ key: `dropped:${why}`, label: `dropped: ${why}`, path: `telemetry.damage.lost.dropped.${why}`, unit: 'count' }));
}

/** A stress entry with its figures: the peaks and the dropped reasons on top of its own extras. */
export function stressEntry(e: SuiteEntry, results: readonly RunResult[], baseline: Baseline | null): SuiteEntry {
  return { ...e, noDrops: e.noDrops ?? false, extra: [...(e.extra ?? []), ...PEAK_FIGURES, ...droppedFigures(results, baseline)] };
}

export function median(xs: readonly number[]): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** One timed run: the result (its telemetry carries msPerTick and maxTickMs) and the heap the command measured. */
export interface TimedRun { result: RunResult; heapPeakMb: number | null; heapGrowthMb: number | null }

/** The timings of the repeats of one scenario against the calibration's milliseconds a tick. */
export function perfOf(runs: readonly TimedRun[], calibration: StressPerf['calibration'], machine: MachineNote): StressPerf {
  const ms = runs.map((r) => r.result.telemetry?.performance.msPerTick ?? r.result.perf.msPerTick);
  const worstMs = runs.map((r) => r.result.telemetry?.performance.maxTickMs ?? 0);
  const msPerTick = median(ms), maxTickMs = median(worstMs);
  const heaps = runs.map((r) => r.heapPeakMb).filter((x): x is number => x !== null);
  const growth = runs.map((r) => r.heapGrowthMb).filter((x): x is number => x !== null);
  return {
    calibration, repeats: runs.length,
    msPerTick: round(msPerTick), maxTickMs: round(maxTickMs),
    ratio: round(msPerTick / calibration.msPerTick), worstRatio: round(maxTickMs / calibration.msPerTick),
    heapPeakMb: heaps.length ? round(Math.max(...heaps)) : null,
    heapGrowthMb: growth.length ? round(median(growth)) : null,
    machine,
  };
}

/** The timing figures stored per seed in a stress baseline (only the ratios are judged). */
export function perfFigures(p: StressPerf): Record<string, number | null> {
  return { 'perf.ratio': p.ratio, 'perf.worstRatio': p.worstRatio };
}

/** One stress scenario against its baseline: the regression's checks on the deterministic figures (the end state,
 *  the invariants, the peaks, dropped effects by reason), the repeats' agreement, then the timing ratios. */
export function compareStress(e: SuiteEntry, baseline: Baseline | null, runs: readonly TimedRun[], perf: StressPerf, o: CompareOptions & { ratio?: ToleranceSpec; worst?: ToleranceSpec; memory?: ToleranceSpec } = {}): ScenarioCompare {
  const results = runs.map((r) => r.result);
  const one = results.filter((r, i) => results.findIndex((x) => x.seed === r.seed) === i);
  const entry = stressEntry(e, one, baseline);
  const c = compareScenario(entry, baseline, one, { ...o, kind: 'stress' });
  const id = e.scenario;
  // every repeat of a seed must end in the same state (determinism within the process)
  for (const r of one) {
    const same = results.filter((x) => x.seed === r.seed);
    const ok = same.every((x) => x.stateHash === r.stateHash && x.hash === r.hash);
    c.rows.push({ scenario: id, figure: `repeats@${r.seed}`, label: `the ${same.length} repeats agree (seed ${r.seed})`, class: 'exact', baseline: r.stateHash, now: ok ? r.stateHash : same.map((x) => x.stateHash).join(' '), change: null, relChange: null, verdict: ok ? 'pass' : 'fail', note: ok ? 'every repeat gave the same result' : 'DETERMINISM FAILURE: repeats of one run in one process gave other results' });
  }
  const bp = baseline?.perf ?? null;
  const add = (row: CompareRow | null) => { if (row) c.rows.push(row); };
  const t = { ratio: o.ratio ?? o.tolerances?.stress?.ratio ?? DEFAULT_STRESS_TOLERANCES.ratio, worst: o.worst ?? o.tolerances?.stress?.worst ?? DEFAULT_STRESS_TOLERANCES.worst, memory: o.memory ?? o.tolerances?.stress?.memory ?? DEFAULT_STRESS_TOLERANCES.memory };
  if (bp) {
    add(toleranceRow(id, { key: 'perf.ratio', label: 'ms a tick / calibration', unit: 'x' }, bp.ratio, perf.ratio, t.ratio, 'stress'));
    add(toleranceRow(id, { key: 'perf.worstRatio', label: 'worst tick / calibration ms a tick', unit: 'x' }, bp.worstRatio, perf.worstRatio, t.worst, 'stress'));
    if (bp.heapPeakMb !== null && perf.heapPeakMb !== null) {
      const m = checkTolerance(perf.heapPeakMb, bp.heapPeakMb, { warn: t.memory.warn, fail: t.memory.fail ?? undefined, direction: t.memory.direction });
      c.rows.push({ scenario: id, figure: 'perf.heapPeakMb', label: 'largest heap in use (MB)', unit: 'MB', class: 'stress', baseline: bp.heapPeakMb, now: perf.heapPeakMb, change: round(m.difference), relChange: m.relativeDifference === null ? null : round(m.relativeDifference), verdict: m.status === 'fail' ? 'warn' : m.status, note: `${m.reason} (memory never fails: the process's heap includes the runner's own)` });
    }
  }
  const info = (figure: string, label: string, unit: string, b: number | null, n: number | null, note: string) =>
    c.rows.push({ scenario: id, figure, label, unit, class: 'stress', baseline: b, now: n, change: b !== null && n !== null ? round(n - b) : null, relChange: b && n !== null ? round((n - b) / b) : null, verdict: 'info', note });
  info('perf.msPerTick', 'ms a tick (raw, this machine)', 'ms', bp?.msPerTick ?? null, perf.msPerTick, 'raw milliseconds: shown, not judged (they differ between machines and with the load)');
  info('perf.maxTickMs', 'worst tick ms (raw)', 'ms', bp?.maxTickMs ?? null, perf.maxTickMs, 'raw milliseconds: shown, not judged');
  info('perf.calibration', 'calibration ms a tick (raw)', 'ms', bp?.calibration.msPerTick ?? null, perf.calibration.msPerTick, `the calibration scenario ${perf.calibration.scenario}, median of ${perf.calibration.repeats} runs in this process`);
  const v = c.rows.map((r) => r.verdict);
  c.status = v.includes('fail') ? 'fail' : v.includes('warn') ? 'warn' : 'pass';
  return c;
}

/** A plain sentence about the machine and its load, for every stress output. */
export function machineSentence(m: MachineNote): string {
  const load = m.loadPerCore === null ? 'load unknown' : `load ${m.loadPerCore.toFixed(2)} per core at the start${m.loadPerCore > 0.7 ? ' (a busy machine: timings are noisy)' : ''}`;
  return `${m.cpus} cores (${m.model}), ${m.platform}, ${m.runtime}, ${load}${m.note ? `; ${m.note}` : ''}`;
}

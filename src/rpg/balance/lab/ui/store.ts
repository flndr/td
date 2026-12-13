// The page's state (owner: LAB): the scenario being edited, the candidate configuration, the runs and the
// benchmark results of this visit. Signals (Preact). Nothing here writes to the game's data: the candidate is
// applied only inside the worker, for each run, by RUNNER's runScenario.
import { computed, signal } from '@preact/signals';
import type { BenchmarkResult } from '../../bench/types';
import { diffConfigs, productionConfig, productionSnapshot, validateConfig } from '../../config/apply';
import { tunables } from '../../config/registry';
import type { BalanceConfig, TunableDesc } from '../../config/types';
import { limitComparison, sourceDifferences } from '../../targets';
import { runFindings } from '../../findings/run';
import type { FindingsReport } from '../../findings/types';
import type { TelemetryDetail } from '../../run/types';
import type { BalanceScenario, ScenarioIssue } from '../../scenario/types';
import { validateScenario } from '../../scenario/validate';
import type { LabRun } from '../core/run';
import { STORED } from '../examples';
import { load, save } from './storage';

/* ---------------- tabs ---------------- */

export const TABS = [
  { id: 'scenario', label: 'Scenario', short: 'Scenario' },
  { id: 'config', label: 'Configuration', short: 'Config' },
  { id: 'run', label: 'Run', short: 'Run' },
  { id: 'bench', label: 'Benchmarks', short: 'Bench' },
  { id: 'findings', label: 'Findings', short: 'Findings' },
] as const;
export type TabId = (typeof TABS)[number]['id'];
const tabOf = (h: string): TabId => (TABS.find((t) => `#${t.id}` === h)?.id ?? 'scenario');
export const tab = signal<TabId>(tabOf(typeof location !== 'undefined' ? location.hash : ''));
export function go(t: TabId): void {
  tab.value = t;
  if (location.hash !== `#${t}`) history.replaceState(null, '', `#${t}`);
  window.scrollTo(0, 0);
}
if (typeof window !== 'undefined') window.addEventListener('hashchange', () => { tab.value = tabOf(location.hash); });

/* ---------------- the scenario ---------------- */

const first = STORED.find((s) => s.scenario.id === 'gunner-vs-grunt')?.scenario ?? STORED[0]?.scenario;
export const scenario = signal<BalanceScenario>(load<BalanceScenario>('scenario') ?? structuredClone(first));
export const scenarioIssues = computed<ScenarioIssue[]>(() => validateScenario(scenario.value));
export function setScenario(s: BalanceScenario): void {
  scenario.value = s;
  save('scenario', s);
}
/** Changes the scenario through a draft (a deep copy), then stores it. */
export function edit(fn: (draft: BalanceScenario) => void): void {
  const d = structuredClone(scenario.value);
  fn(d);
  setScenario(d);
}
/** The reasons RUNNER's validator gives for a path and everything under it. */
export function issuesAt(path: string): ScenarioIssue[] {
  return scenarioIssues.value.filter((i) => i.path === path || i.path.startsWith(`${path}.`) || i.path.startsWith(`${path}[`));
}

/* ---------------- the candidate configuration ---------------- */

export interface Candidate {
  id: string;
  version: number;
  description: string;
  /** path -> value: only the numbers that differ from production. */
  values: Record<string, number>;
}
const EMPTY: Candidate = { id: 'lab-candidate', version: 1, description: 'Made in the Balance Lab.', values: {} };
export const candidate = signal<Candidate>(load<Candidate>('candidate') ?? EMPTY);
export function setCandidate(c: Candidate): void {
  candidate.value = c;
  save('candidate', c);
}

let allTunables: TunableDesc[] | null = null;
/** Every tunable with its production value (CONFIG's registry; read once, in the page no configuration is ever
 *  applied, so `value` is production). */
export function TUNABLES(): TunableDesc[] { return (allTunables ??= tunables()); }

/** The candidate in CONFIG's file format (balance/configs/<id>.json), changes in path order. */
export const candidateConfig = computed<BalanceConfig>(() => {
  const c = candidate.value;
  const set = Object.keys(c.values).sort().map((path) => ({ path, value: c.values[path] }));
  return { schema: 1, id: c.id, version: c.version, description: c.description, basedOn: productionSnapshot().hash, set };
});
export const candidateCheck = computed(() => validateConfig(candidateConfig.value));
export const candidateDiff = computed(() => diffConfigs(productionConfig(), candidateConfig.value));
export const candidateIdOk = computed(() => /^[a-z0-9][a-z0-9-]{0,63}$/.test(candidate.value.id) && candidate.value.id !== 'production');
export const candidateUsable = computed(() => candidateCheck.value.ok && candidateIdOk.value && candidateConfig.value.set.length > 0);

/* ---------------- runs ---------------- */

export type Which = 'production' | 'candidate' | 'both';
export interface RunState {
  status: 'idle' | 'running' | 'done' | 'error' | 'cancelled';
  done: number;
  total: number;
  label: string;
  runs: LabRun[];
  /** What was asked. */
  which: Which;
  seeds: number[];
  detail: TelemetryDetail;
  scenarioId: string;
  candidateId: string | null;
  ms: number;
  error: string;
}
export const runState = signal<RunState>({ status: 'idle', done: 0, total: 0, label: '', runs: [], which: 'production', seeds: [1], detail: 'totals', scenarioId: '', candidateId: null, ms: 0, error: '' });
/** Which run the result panels show (index into runState.runs). */
export const shown = signal(0);

/* ---------------- benchmarks ---------------- */

export interface HeldResult {
  /** Where it came from: 'lab' (run here) or the name of a pasted or loaded file. */
  source: string;
  value: BenchmarkResult;
  /** Wall clock in the browser, for a result run here. */
  ms?: number;
}
export const benchResults = signal<HeldResult[]>([]);
export interface BenchState { status: 'idle' | 'running' | 'error'; bench: string; config: string; done: number; total: number; label: string; error: string; started: number }
export const benchState = signal<BenchState>({ status: 'idle', bench: '', config: '', done: 0, total: 0, label: '', error: '', started: 0 });
/** A findings report loaded with a bundle (FINDINGS' own, as the command line wrote it). */
export const loadedFindings = signal<{ source: string; value: unknown } | null>(null);

export function addResult(h: HeldResult): void {
  const rest = benchResults.value.filter((x) => !(x.value.kind === h.value.kind && x.value.id === h.value.id && x.value.config.hash === h.value.config.hash));
  benchResults.value = [...rest, h];
}

/* ---------------- findings ---------------- */

/** FINDINGS' rules over every benchmark result held in the page, with CONFIG's facts (as the command does). */
export const findings = computed<FindingsReport>(() => {
  const results = benchResults.value.map((h) => h.value);
  const files: Record<string, string> = {};
  for (const h of benchResults.value) files[`${h.value.kind}/${h.value.id}`] = h.source;
  return runFindings(results, { facts: { sourceDifferences: sourceDifferences(), limits: limitComparison() }, files });
});

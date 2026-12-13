// support.limits (owner: SUPPORT): the two dangers of the owner's brief 18.1 that belong to support.
//  1. Uncontrolled multiplicative synergy: the curve of adding a first, second and third copy of a support tower to
//     its defence. Each step's gain is paired over seeds; a later step that gains clearly MORE than the one before is
//     increasing returns (STATS comparePaired on the per-seed steps).
//  2. Permanent immobilisation: enemies that never progress. A read-only observer of the fight (RunOptions.observe,
//     every 0.1 s) follows each enemy's distance along the lane and measures how long it went without reaching a new
//     furthest point (frozen, stunned, pulled back, or held at a standstill by anything).
// It measures; whether a figure is a problem is FINDINGS' question. Browser-safe: plan, observer and finish are pure.
import { comparePaired } from '../../stats';
import type { FightTest } from '../../../sim/contract';
import type { BatchJob } from '../../run/batch';
import type { RunResult } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import type { BenchColumn, BenchRow, BenchmarkResult } from '../types';
import { compId, composition } from './cases';
import { METRICS, metricOf } from './metrics';
import { comparisonCell, finishResult, r4, ReproBook, sampleCell, scenariosFile } from './result';
import { defenceScenario, slug, type Placement } from './scenario';
import type { CompositionRef, MetricId, SupportCase, SupportSettings } from './types';

export const LIMITS_KIND = 'support.limits';

/** How many copies the curve goes to. */
export const MAX_COPIES = 3;
/** The arms the control check observes: none (what the surrounding towers hold on their own), one, the most. */
export const OBSERVED_COPIES = [0, 1, MAX_COPIES] as const;
/** The observer's step: every 6 ticks (0.1 s of fight). */
export const OBSERVE_TICKS = 6;
/** Progress smaller than this (tiles) is no progress. */
export const PROGRESS_EPS = 1e-3;
/** A stall longer than this (seconds) counts as a hold. */
export const HOLD_SECONDS = 1;

export interface LimitsOptions extends SupportSettings {
  cases: readonly SupportCase[];
  compositions?: readonly CompositionRef[];
  /** Figures of the curve (default threat and walked). */
  metrics?: readonly MetricId[];
  id?: string;
}

/** What the observer found in one run. */
export interface StallSummary {
  /** Enemies followed. */
  enemies: number;
  /** The longest time one enemy went without a new furthest point (s), over all enemies. */
  longest: number;
  /** Mean over enemies of each one's longest stall (s). */
  meanLongest: number;
  /** Share of enemy-time spent in stalls longer than HOLD_SECONDS (%). */
  heldShare: number;
  /** Enemies alive at the end that never reached a new furthest point in their last HOLD_SECONDS x 5. */
  stuckAtEnd: number;
}

/** A read-only observer: call `observe` from RunOptions.observe (everyTicks OBSERVE_TICKS), then `summary()`. */
export function createStallObserver(): { observe: (f: FightTest, tick: number) => void; summary: () => StallSummary } {
  const dt = OBSERVE_TICKS / 60;
  const best = new Map<number, number>();
  const since = new Map<number, number>();
  const longest = new Map<number, number>();
  const life = new Map<number, number>();
  let held = 0, time = 0, alive = new Set<number>();
  return {
    observe(f) {
      const now = new Set<number>();
      for (const e of f.enemies) {
        if (!e.alive) continue;
        now.add(e.id);
        life.set(e.id, (life.get(e.id) ?? 0) + dt);
        time += dt;
        const b = best.get(e.id);
        if (b === undefined || e.d > b + PROGRESS_EPS) { best.set(e.id, e.d); since.set(e.id, 0); longest.set(e.id, longest.get(e.id) ?? 0); continue; }
        const s = (since.get(e.id) ?? 0) + dt;
        since.set(e.id, s);
        if (s > (longest.get(e.id) ?? 0)) longest.set(e.id, s);
        if (s > HOLD_SECONDS) held += s - dt > HOLD_SECONDS ? dt : s - HOLD_SECONDS;
      }
      alive = now;
    },
    summary() {
      const ls = [...longest.values()];
      let stuck = 0;
      for (const id of alive) if ((since.get(id) ?? 0) >= HOLD_SECONDS * 5) stuck++;
      return {
        enemies: ls.length,
        longest: r4(ls.length ? Math.max(...ls) : 0)!,
        meanLongest: r4(ls.length ? ls.reduce((a, b) => a + b, 0) / ls.length : 0)!,
        heldShare: r4(time > 0 ? (100 * held) / time : 0)!,
        stuckAtEnd: stuck,
      };
    },
  };
}

interface Arm { scenario: BalanceScenario; from: number }
interface Curve { c: SupportCase; comp: string; arms: Arm[] }

/** A planned limits benchmark: batch jobs for the curve, and observed jobs (run one by one with the observer). */
export interface LimitsPlan {
  jobs: BatchJob[];
  observed: BatchJob[];
  finish(results: readonly RunResult[], observed: readonly { result: RunResult; stall: StallSummary }[]): BenchmarkResult;
}

/** The defence with k copies of the support: the first on the support's pad (0), the others after the partners. */
export function copiesPlacements(c: SupportCase, k: number): Placement[] {
  const out: Placement[] = c.partners.map((tower, i) => ({ tower, pad: i + 1 }));
  for (let i = 0; i < k; i++) out.push({ tower: c.support, pad: i === 0 ? 0 : c.partners.length + i });
  return out;
}

export function planLimits(o: LimitsOptions): LimitsPlan {
  if (!o.cases.length) throw new Error('support.limits: no case');
  const jobs: BatchJob[] = [];
  const curves: Curve[] = [];
  const add = (scenario: BalanceScenario): Arm => { const from = jobs.length; for (const seed of o.seeds) jobs.push({ scenario, seed, config: o.config }); return { scenario, from }; };
  for (const c of o.cases) {
    for (const ref of o.compositions ?? c.compositions) {
      const comp = compId(ref);
      const arms: Arm[] = [];
      for (let k = 0; k <= MAX_COPIES; k++) {
        arms.push(add(defenceScenario(`support-lim-${c.id}-${comp}-${o.lane}-x${k}`, `${k} ${k === 1 ? 'copy' : 'copies'} of ${c.support.build} at level ${c.support.level} with ${c.partners.map((p) => p.build).join(', ')}, against ${composition(ref).label}.`, copiesPlacements(c, k), ref, o.lane, o.time)));
      }
      curves.push({ c, comp, arms });
    }
  }
  // The control check observes the defence without the support, with one copy and with the most copies.
  const observed: BatchJob[] = [];
  for (const cv of curves) for (const k of OBSERVED_COPIES) for (const seed of o.seeds) observed.push({ scenario: cv.arms[k].scenario, seed, config: o.config });
  const id = o.id ?? slug(`${o.cases.map((c) => c.id).join('+')}-${o.compositions ? o.compositions.map(compId).join('+') : 'home'}-${o.lane}-seeds-${o.seeds[0]}-${o.seeds.length}${o.config ? `-${o.config.id}` : ''}`);
  return { jobs, observed, finish: (results, obs) => finishLimits(o, id, curves, results, obs) };
}

function finishLimits(o: LimitsOptions, id: string, curves: readonly Curve[], results: readonly RunResult[], observed: readonly { result: RunResult; stall: StallSummary }[]): BenchmarkResult {
  const n = o.seeds.length;
  const book = new ReproBook(scenariosFile(LIMITS_KIND, id), o.config?.id ?? 'production');
  const arm = (a: Arm) => results.slice(a.from, a.from + n);
  const reproOf = (a: Arm) => arm(a).map((r) => book.add(a.scenario, r));
  const metrics = o.metrics ?? ['threat', 'walked'];

  const cols: BenchColumn[] = [
    { key: 'figure', label: 'figure', provenance: 'measured' },
    ...Array.from({ length: MAX_COPIES + 1 }, (_, k): BenchColumn => ({ key: `p${k}`, label: `${k} ${k === 1 ? 'copy' : 'copies'}`, provenance: 'measured', description: `The defence with ${k} copies of the support tower, mean over seeds.` })),
    ...Array.from({ length: MAX_COPIES }, (_, i): BenchColumn => ({ key: `step${i + 1}`, label: `copy ${i + 1} adds`, provenance: 'derived', description: `P(${i + 1} copies) - P(${i} copies), paired by seed (STATS comparePaired).` })),
    ...Array.from({ length: MAX_COPIES - 1 }, (_, i): BenchColumn => ({ key: `accel${i + 2}`, label: `copy ${i + 2} minus copy ${i + 1}`, provenance: 'derived', description: `The gain of copy ${i + 2} minus the gain of copy ${i + 1}, per seed (STATS comparePaired of the two steps). Clearly above 0 where higher is better (below 0 where lower is better): increasing returns.` })),
  ];
  const rows: BenchRow[] = [];
  const lines: string[] = [];
  for (const cv of curves) {
    for (const m of metrics) {
      const per = cv.arms.map((a) => arm(a).map((r) => metricOf(r, m)));
      const repro = cv.arms.flatMap((a) => reproOf(a));
      const cells: BenchRow['cells'] = { figure: `${METRICS[m].label} (${METRICS[m].unit})` };
      per.forEach((v, k) => { cells[`p${k}`] = sampleCell(v, reproOf(cv.arms[k])); });
      const steps = per.slice(1).map((v, k) => v.map((x, s) => x - per[k][s]));
      per.slice(1).forEach((v, k) => { cells[`step${k + 1}`] = comparisonCell(comparePaired(v, per[k]), repro); });
      for (let k = 1; k < steps.length; k++) {
        const c = comparePaired(steps[k], steps[k - 1]);
        cells[`accel${k + 1}`] = comparisonCell(c, repro);
        const rising = METRICS[m].higherIsBetter ? c.verdict === 'clearly-higher' : c.verdict === 'clearly-lower';
        if (rising) lines.push(`${cv.c.id} vs ${cv.comp}: copy ${k + 1} improves ${METRICS[m].label} clearly more than copy ${k}`);
      }
      rows.push({ key: `${cv.c.id}/${cv.comp}/${m}`, label: `${cv.c.label} vs ${cv.comp}`, group: cv.c.id, cells });
    }
  }

  // The control check.
  const ccols: BenchColumn[] = [
    { key: 'copies', label: 'copies', provenance: 'measured' },
    { key: 'longest', label: 'longest stall', unit: 's', provenance: 'measured', description: 'The longest time any one enemy went without reaching a new furthest point along the lane, over all seeds (observer every 0.1 s).' },
    { key: 'meanLongest', label: 'mean longest stall', unit: 's', provenance: 'measured', description: 'Each enemy\'s longest stall, averaged over enemies, then over seeds.' },
    { key: 'heldShare', label: 'time held', unit: '%', provenance: 'measured', description: `Share of enemy-time spent in stalls longer than ${HOLD_SECONDS} s.` },
    { key: 'stuckAtEnd', label: 'stuck at the end', unit: 'enemies', provenance: 'measured', description: `Enemies alive at the end of the run without a new furthest point for ${HOLD_SECONDS * 5} s or more, summed over seeds.` },
    { key: 'movementLost', label: 'movement lost', unit: 'tiles', provenance: 'measured', description: 'Tiles of walking lost to slows, stuns and freezes (telemetry), mean over seeds.' },
  ];
  const crows: BenchRow[] = [];
  let oi = 0;
  for (const cv of curves) {
    for (const k of OBSERVED_COPIES) {
      const obs = observed.slice(oi, oi + n);
      oi += n;
      const repro = obs.map((x) => book.add(cv.arms[k].scenario, x.result));
      const st = obs.map((x) => x.stall);
      crows.push({
        key: `${cv.c.id}/${cv.comp}/x${k}`, label: `${cv.c.label} vs ${cv.comp}`, group: cv.c.id,
        cells: {
          copies: k, longest: { value: r4(Math.max(...st.map((s) => s.longest))), n, repro }, meanLongest: sampleCell(st.map((s) => s.meanLongest), repro),
          heldShare: sampleCell(st.map((s) => s.heldShare), repro), stuckAtEnd: { value: st.reduce((a, s) => a + s.stuckAtEnd, 0), n, repro },
          movementLost: sampleCell(obs.map((x) => Object.values(x.result.telemetry?.enemies ?? {}).reduce((a, e) => a + e.movementLost.slow + e.movementLost.stun, 0)), repro),
        },
      });
    }
  }
  const worst = crows.reduce((a, r) => Math.max(a, Number((r.cells.longest as { value: number }).value ?? 0)), 0);
  const summary = [
    `The curve of one, two and three copies of each support tower in its defence (${n} paired seeds), and an observer of every enemy's progress along the lane.`,
    lines.length ? `Increasing returns (measured, derived): ${lines.join('; ')}.` : 'No later copy gained clearly more than the copy before it on any figure (measured, derived).',
    `The longest time any enemy went without a new furthest point was ${worst} s (measured).`,
  ].join(' ');
  return finishResult({
    kind: LIMITS_KIND, id, title: 'Support limits: copies curve and enemies that never progress (18.1)', summary, command: o.command, seeds: [...o.seeds], runs: results.length + observed.length,
    tables: [
      {
        id: 'copies', title: 'Adding a first, second and third copy of the support tower', rowLabel: 'case, enemies and figure', columns: cols, rows, view: 'curve',
        description: 'Each row is one figure over 0 to 3 copies of the support tower beside the same surrounding towers, the same seeds in every column. "Copy n adds" is the step to n copies; "copy n minus copy n-1" says whether a later copy gains more than the one before (increasing returns) or less (diminishing returns). Threat eliminated stops at 100%, which bends every curve down at the top: read walked beside it.',
      },
      {
        id: 'control', title: 'Do enemies keep progressing?', rowLabel: 'case and enemies', columns: ccols, rows: crows, view: 'table',
        description: 'A read-only observer followed every enemy\'s distance along the lane every 0.1 s. A stall is time without reaching a new furthest point (frozen, stunned, pulled back, or slowed to nothing). Permanent immobilisation would show as a stall as long as the run and enemies stuck at the end.',
      },
    ],
    notes: [
      `One lane shape (${o.lane}); the first copy stands on the support's pad, later copies on the pads after the surrounding towers.`,
      'The observer samples every 0.1 s: a stall is exact to that step. It reads the fight only (the result hashes are the same as without it).',
      'More copies also means more plain firepower: increasing returns on a figure can come from damage as well as from the support effects.',
    ],
    scenarios: book.scenarios, repro: book.repro,
  }, [...results, ...observed.map((x) => x.result)]);
}

// The figures of one matrix cell from its runs (owner: MATRIX). Every mean, interval, ratio and comparison is
// STATS' (src/rpg/balance/stats); this file only says which measured numbers go in. A cell's unit of noise is the
// seed: for each seed, the mean over the cell's variations (lanes, densities ...), then STATS over the seeds.
//
// Browser-safe.
import { hashOf } from '../../run/hash';
import { comparePaired, damageEfficiency, mean, ratio, relativeEffectiveness, summarise, tInterval } from '../../stats';
import type { Comparison, RelativeEffectiveness } from '../../stats/types';
import type { BenchCell, BenchmarkResult, Repro } from '../types';
import { MATRIX_BANDS } from './grade';
import { MIN_REFERENCE, type MatrixPlan, type PlannedRun, type RunSample } from './types';

/** What a cell's share of the threat is counted in: threat (archetypes), or bodies (offspring spawned by hand carry
 *  no threat of their own). */
export type ShareBasis = 'threat' | 'bodies';

/** The standard figures of a cell (owner's brief section 10), each with where it comes from. */
export interface CellFigures {
  runs: number;
  seeds: number[];
  /** Share of the threat (or bodies) eliminated: per seed (mean over variations), their mean and t interval. */
  share: { perSeed: number[]; mean: number | null; low: number | null; high: number | null; sd: number | null; basis: ShareBasis };
  /** Means per run (measured). */
  effective: number | null;
  overkill: number | null;
  raw: number | null;
  /** STATS damageEfficiency over the summed runs: (health + shield) / raw attempted (section 10.3). */
  efficiency: number | null;
  escaped: number | null;
  escapedThreat: number | null;
  /** Seconds until every body was gone, over the runs in which every body was eliminated (none escaped or left),
   *  and how many such runs there were. */
  timeToClear: number | null;
  clearedRuns: number;
  sheetDps: number | null;
  effectiveDps: number | null;
  kills: number | null;
  switched: number | null;
}

const r6 = (x: number | null): number | null => (x === null ? null : Math.round(x * 1e6) / 1e6);

/** The share of one run: eliminated over introduced (STATS ratio; null when nothing was introduced). */
export function runShare(s: RunSample, basis: ShareBasis): number | null {
  const r = basis === 'threat' ? ratio(s.threat.eliminated, s.threat.introduced) : ratio(s.bodies.eliminated, s.bodies.introduced);
  return r.ok ? r.value : null;
}

/** Per seed, the mean over the cell's runs of that seed of `f` (null values left out; a seed with none left out). */
export function perSeed(samples: readonly RunSample[], seeds: readonly number[], f: (s: RunSample) => number | null): { seeds: number[]; values: number[] } {
  const outS: number[] = [], outV: number[] = [];
  for (const seed of seeds) {
    const vs = samples.filter((s) => s.seed === seed).map(f).filter((x): x is number => x !== null);
    const m = mean(vs);
    if (m !== null) { outS.push(seed); outV.push(m); }
  }
  return { seeds: outS, values: outV };
}

/** Every standard figure of a cell from its samples. */
export function cellFigures(samples: readonly RunSample[], seeds: readonly number[], basis: ShareBasis): CellFigures {
  const ps = perSeed(samples, seeds, (s) => runShare(s, basis));
  const sum = summarise(ps.values, { percentiles: [] });
  const iv = tInterval(ps.values);
  const m = (f: (s: RunSample) => number) => r6(mean(samples.map(f)));
  const eff = damageEfficiency({
    toHealth: samples.reduce((a, s) => a + s.tower.health, 0),
    toShield: samples.reduce((a, s) => a + s.tower.shield, 0),
    attempted: samples.reduce((a, s) => a + s.tower.raw, 0),
  });
  const clear = samples.filter((s) => s.bodies.escaped === 0 && s.bodies.remaining === 0);
  return {
    runs: samples.length,
    seeds: ps.seeds,
    share: { perSeed: ps.values.map((x) => r6(x)!), mean: r6(sum.mean), low: r6(iv.low), high: r6(iv.high), sd: r6(sum.sd), basis },
    effective: m((s) => s.tower.effective),
    overkill: m((s) => s.tower.overkill),
    raw: m((s) => s.tower.raw),
    efficiency: r6(eff.total.ok ? eff.total.value : null),
    escaped: m((s) => s.bodies.escaped),
    escapedThreat: m((s) => s.threat.escaped),
    timeToClear: r6(mean(clear.map((s) => s.time))),
    clearedRuns: clear.length,
    sheetDps: m((s) => s.tower.sheetDps),
    effectiveDps: r6(mean(samples.map((s) => s.tower.seconds > 0 ? s.tower.effective / s.tower.seconds : 0))),
    kills: m((s) => s.tower.kills),
    switched: m((s) => s.tower.switched),
  };
}

/** The relative effectiveness of a cell's share against the median of its comparables' shares (STATS), with the
 *  matrix bands; null comparables are left out (STATS refuses a median at or below MIN_REFERENCE). */
export function relative(fig: CellFigures, comparables: readonly (number | null)[], neutral: boolean): RelativeEffectiveness {
  const comps = comparables.filter((x): x is number => x !== null);
  if (fig.share.mean === null) {
    return relativeEffectiveness(0, [], { bands: MATRIX_BANDS, neutral, minReference: MIN_REFERENCE });
  }
  return relativeEffectiveness(fig.share.mean, comps, {
    bands: MATRIX_BANDS, neutral, minReference: MIN_REFERENCE,
    ...(fig.share.low !== null && fig.share.high !== null ? { interval: { low: fig.share.low, high: fig.share.high } } : {}),
  });
}

/** A paired comparison over seeds of a cell against a reference cell (STATS comparePaired), on the seeds both have. */
export function pairedAgainst(a: { seeds: number[]; values: number[] }, b: { seeds: number[]; values: number[] }): Comparison | null {
  const seeds = a.seeds.filter((s) => b.seeds.includes(s));
  if (!seeds.length) return null;
  const av = seeds.map((s) => a.values[a.seeds.indexOf(s)]);
  const bv = seeds.map((s) => b.values[b.seeds.indexOf(s)]);
  return comparePaired(av, bv);
}

/** A BenchCell of the relative effectiveness: the ratio (x), the band, an interval, a note when there is no ratio. */
export function relCell(rel: RelativeEffectiveness, extra: Partial<BenchCell> = {}): BenchCell {
  if (!rel.ratio.ok) return { value: null, note: rel.ratio.message, ...extra };
  const cls = rel.classification;
  return { value: r6(rel.ratio.value), ...(cls?.band ? { band: cls.band } : {}), ...(cls ? { note: cls.note } : {}), ...extra };
}

/** The reproduction entry of a cell: its first run (first variation, first seed). */
export function reproOf(run: PlannedRun, sample: RunSample | undefined, configId: string, scenarioFile: string): Repro {
  return {
    scenario: run.scenario.id,
    scenarioHash: sample?.scenarioHash ?? '',
    seed: run.seed,
    config: configId,
    command: `bun scripts/balance.ts simulate ${scenarioFile}#${run.scenario.id} --seed=${run.seed}${configId !== 'production' ? ` --config=${configId}` : ''}`,
    ...(sample ? { resultHash: sample.resultHash } : {}),
  };
}

/** The samples of each cell, in plan order. */
export function samplesByCell<C>(plan: MatrixPlan<C>, samples: readonly RunSample[]): RunSample[][] {
  if (samples.length !== plan.runs.length) throw new Error(`${plan.kind}: ${samples.length} samples for ${plan.runs.length} planned runs`);
  const out: RunSample[][] = plan.cells.map(() => []);
  plan.runs.forEach((r, i) => out[r.cell].push(samples[i]));
  return out;
}

/** The first planned run of each cell. */
export function firstRuns<C>(plan: MatrixPlan<C>): (PlannedRun | undefined)[] {
  const out: (PlannedRun | undefined)[] = plan.cells.map(() => undefined);
  for (const r of plan.runs) if (!out[r.cell]) out[r.cell] = r;
  return out;
}

/** Seals a benchmark: its hash over everything but `hash` and `meta`. */
export function seal(b: Omit<BenchmarkResult, 'hash'>): BenchmarkResult {
  const { meta: _m, ...rest } = b as BenchmarkResult;
  return { ...b, hash: hashOf(rest) };
}

/** Where the command writes a plan's scenarios (for reproduction commands). */
export const scenarioFileOf = (kind: string, id: string): string => `balance/out/bench/${kind}/${id}.scenarios.json`;

/** A short stable id part from options. */
export const optionsTag = (o: unknown): string => hashOf(o).slice(0, 8);

export { r6 };

// Running a matrix's plan in this process, one run after the other, through RUNNER's runScenario (owner: MATRIX).
// The Balance Lab page and the tests use this; the commands use io's runBatch (parallel workers, the cache) with
// the same plan and the same extract, and get the same samples. Browser-safe.
import type { BalanceConfig } from '../../config/types';
import { runScenario } from '../../run/run';
import { sampleOf } from './measure';
import type { MatrixPlan, RunSample, VariationPanel } from './types';
import type { LaneShape } from '../../scenario/types';

/** How a plan's runs become samples: in this process by default (runPlan), or by the caller (the command). */
export type PlanRunner = <C>(plan: MatrixPlan<C>) => RunSample[];

/** Every run of a plan in this process (runScenario), in plan order. */
export function runPlan<C>(plan: MatrixPlan<C>, o: { config?: BalanceConfig | null; engine?: string } = {}): RunSample[] {
  return plan.runs.map((r) => sampleOf(runScenario(r.scenario, { seed: r.seed, config: o.config ?? null, detail: plan.detail, engine: o.engine ?? '' })));
}

/** The variation panel of a matrix from its options, with its quick and full defaults. */
export function panelOf(
  o: { quick?: boolean; lanes?: LaneShape[]; densities?: number[]; spacings?: VariationPanel['spacings']; placements?: VariationPanel['placements']; speeds?: number[] },
  quick: VariationPanel,
  full: VariationPanel,
): VariationPanel {
  const d = o.quick ? quick : full;
  return {
    lanes: o.lanes?.length ? o.lanes : d.lanes,
    densities: o.densities?.length ? o.densities : d.densities,
    spacings: o.spacings?.length ? o.spacings : d.spacings,
    placements: o.placements?.length ? o.placements : d.placements,
    speeds: o.speeds?.length ? o.speeds : d.speeds,
  };
}

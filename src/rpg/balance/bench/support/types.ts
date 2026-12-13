// SUPPORT: what a tower adds beyond its own damage (owner: SUPPORT; concept/docs/balance/SUPPORT.md).
// The owner's brief sections 3.3 and 11 (11.1 Frost, 11.2 Gravity, 11.3 Corrosion, 11.4 Radiation, 11.5 synergy) and
// the two dangers of 18.1 (uncontrolled multiplicative synergy, permanent immobilisation).
//
// Browser-safe: types only.
import type { ElementId } from '../../../contract';
import type { BalanceConfig } from '../../config/types';
import type { BatchJob } from '../../run/batch';
import type { RunResult } from '../../run/types';
import type { EnemyGroupSpec, LaneShape } from '../../scenario/types';

/** A named mix of enemies: hand-made groups at one wave scale (their health, armour and speed). */
export interface Composition {
  id: string;
  label: string;
  /** The wave whose scale the groups take. Chosen so that the stored defences are under pressure (some enemies
   *  escape): a defence that kills everything long before the gate shows no difference in threat. */
  wave: number;
  groups: EnemyGroupSpec[];
}

/** A composition by its stored id (cases.ts COMPOSITIONS), or given whole (a test's or a tool's own). */
export type CompositionRef = string | Composition;

/** A tower of a defence: a build key and a level (pads are given by the benchmark, in order). */
export interface DefenceTower {
  build: string;
  level: number;
}

/** A support case: one support tower among damage towers ("the surrounding towers"), against its home enemies. */
export interface SupportCase {
  id: string;
  label: string;
  /** The element the case is about (its own measurements; null for a case about weapon mechanics only). */
  element: ElementId | null;
  /** The support tower. */
  support: DefenceTower;
  /** What the counterfactual switches off on the support tower: 'element' and/or mechanic ids (ENGINE's muting). */
  mute: string[];
  /** The surrounding towers. */
  partners: DefenceTower[];
  /** Compositions the case is measured against (the first is its home). */
  compositions: CompositionRef[];
}

/** What one arm of a synergy measurement adds to the baseline: a tower on its own pad, the element of a baseline
 *  tower switched on (the baseline then has it muted), or nothing. */
export type Addition =
  | { kind: 'tower'; tower: DefenceTower }
  | { kind: 'unmute'; index: number }
  | { kind: 'none' };

/** A pair of additions worth watching (11.5), over a baseline. */
export interface SynergyPair {
  id: string;
  label: string;
  /** The fixed baseline defence B. */
  base: DefenceTower[];
  a: Addition;
  c: Addition;
  compositions: CompositionRef[];
}

/** Performance figures of one run (every one measured in the run). */
export type MetricId = 'threat' | 'escaped' | 'gate' | 'time' | 'walked' | 'damage';

export interface MetricDef {
  id: MetricId;
  label: string;
  unit: string;
  higherIsBetter: boolean;
  description: string;
}

/** Settings shared by every support benchmark. */
export interface SupportSettings {
  seeds: number[];
  /** The configuration (null: production). */
  config: BalanceConfig | null;
  lane: LaneShape;
  /** Fight time limit in seconds (the gate is held, so every run lasts until its enemies are gone or this). */
  time: number;
  /** The command line that made it (stored in the result). */
  command: string;
}

/** A planned benchmark: the runs it needs (in this order) and how to make the result from them. */
export interface SupportPlan<R> {
  jobs: BatchJob[];
  /** Makes the result from the runs' results, given in the jobs' order. Pure. */
  finish(results: readonly RunResult[]): R;
}

/** Something that runs jobs and gives their results in the same order (the command: runBatch; a test: in process). */
export type JobRunner = (jobs: readonly BatchJob[]) => Promise<RunResult[]>;

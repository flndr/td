// The matrices of towers and elements against enemies (owner: MATRIX; concept/docs/balance/MATRIX.md).
// Shapes shared by the scenario generators (./generate.ts), the plans and the assembly of the three benchmarks
// (./tower-enemy.ts, ./element-enemy.ts, ./formation.ts). Browser-safe: types and constants only.
import type { BalanceScenario, LaneShape } from '../../scenario/types';

/** How a stream of one archetype is sized:
 *  - threat: equal threat budget (the game's own threat cost, src/rpg/data/waves ARCHETYPES), so different enemies
 *    are the same amount of work by the game's own price;
 *  - health: equal health offered (in Grunt health), so different enemies hold the same raw damage to deal. */
export type Sizing = 'threat' | 'health';
export const SIZINGS: readonly Sizing[] = ['threat', 'health'];

/** How the bodies arrive: an even stream, or packs of five side by side at the same average rate. */
export type Spacing = 'stream' | 'packs';
export const SPACINGS: readonly Spacing[] = ['stream', 'packs'];

/** Where the tower stands: the free tile that covers the most lane (the runner's default), or the tile whose
 *  coverage is nearest half of that (a worse place, for the variation of section 8.4). */
export type Placement = 'best' | 'half';
export const PLACEMENTS: readonly Placement[] = ['best', 'half'];

/** One variation of the environment (owner's brief 8.4). A cell's figure is the mean over its variations, per seed. */
export interface Variation {
  lane: LaneShape;
  /** Pressure: the stream's threat (or health) as a multiple of one tower's share of a campaign wave at the paced
   *  wave (budget(w) / expectedTowers(w) over waveDuration(w), the game's own numbers). */
  density: number;
  spacing: Spacing;
  placement: Placement;
  /** Enemy speed times this (1: the enemy's own speed as the fight makes it). */
  speed: number;
}

/** The variation panel: every combination of these is run for every cell and seed. */
export interface VariationPanel {
  lanes: LaneShape[];
  densities: number[];
  spacings: Spacing[];
  placements: Placement[];
  speeds: number[];
}

/** One run of a plan: which cell, which variation, the scenario and the seed. */
export interface PlannedRun {
  cell: number;
  variation: Variation;
  scenario: BalanceScenario;
  seed: number;
}

/** What one run gives a matrix: a small extract of the RunResult (so a big batch never holds whole results).
 *  Every number is MEASURED (the run's outcome and ENGINE's telemetry); nothing is computed here. */
export interface RunSample {
  resultHash: string;
  scenarioHash: string;
  seed: number;
  stoppedBy: string;
  time: number;
  /** Threat (offspring inside their parents) and bodies, as the run's outcome counts them. */
  threat: { introduced: number; eliminated: number; escaped: number; remaining: number };
  bodies: { introduced: number; eliminated: number; escaped: number; remaining: number };
  gateLost: number;
  /** The first tower's telemetry (all towers summed when there are several). */
  tower: {
    raw: number; effective: number; health: number; shield: number; overkill: number; armour: number; protected: number;
    kills: number; attacks: number; successful: number; acquired: number; switched: number;
    firing: number; charging: number; noTarget: number; seconds: number; missedDamage: number; sheetDps: number;
    threatEliminated: number;
    /** Damage from the tower's element (build source 'element'), effective. */
    elementEffective: number;
  };
  /** The fight's damage categories (TELEMETRY.md), effective damage of each. */
  categories: { direct: number; overTime: number; area: number; chain: number; triggered: number; percentHealth: number; secondary: number;
    /** Damage over time (causes dot and link, elements' dot) plus zone damage (cause zone, elements' zone). */
    lasting: number };
  /** The element section of the telemetry for the tower's element (null without one, or when it did nothing). */
  element: {
    id: string; applications: number; statusOn: number; statusSeconds: number; thresholds: number;
    explosions: number; explosionTargets: number; spreads: number; spreadTargets: number; chains: number; chainJumps: number;
    zones: number; zoneSeconds: number; freezes: number; freezeSeconds: number; pullTiles: number;
    armourRemoved: number; vulnerability: number; healingPrevented: number; regenerationPrevented: number; effective: number;
  } | null;
  /** Over every enemy kind: tiles of walking lost to slows and to stuns, repair received. */
  enemies: { slowTiles: number; stunTiles: number; healed: number; regen: number; shieldRegained: number };
  /** FULL detail only: mean other enemies within one tile of an enemy (sampled); null otherwise. */
  grouping: number | null;
}

/** A plan: everything a matrix will run, in a fixed order. Pure data; the command runs it through runBatch, the
 *  in-process runner (./run.ts) through runScenario. */
export interface MatrixPlan<Cell> {
  kind: string;
  id: string;
  title: string;
  /** The command line that makes this plan again. */
  command: string;
  configId: string;
  seeds: number[];
  panel: VariationPanel;
  cells: Cell[];
  runs: PlannedRun[];
  /** Telemetry detail the runs need ('totals', or 'full' for grouping). */
  detail: 'totals' | 'full';
  notes: string[];
}

/** Options every matrix takes. */
export interface MatrixCommon {
  seeds?: number[];
  /** Configuration id (default production). The runs are given the configuration by the caller. */
  config?: string;
  quick?: boolean;
  lanes?: LaneShape[];
  densities?: number[];
  spacings?: Spacing[];
  placements?: Placement[];
  speeds?: number[];
  sizing?: Sizing;
  /** Repeats the command line in the result. */
  command?: string;
  /** Where the command writes the plan's scenarios (for the reproduction commands); default
   *  balance/out/bench/<kind>/<id>.scenarios.json. */
  scenarioFile?: string;
}

/** The smallest median a relative effectiveness accepts as a reference (a removal rate, threat a second while the
 *  tower had a target): at or below it STATS refuses the ratio ("no ratio: the reference ... is at or below 0.01"). */
export const MIN_REFERENCE = 0.01;

/** What an assembly needs besides the plan and the samples (all optional; the command passes them). */
export interface AssembleOptions {
  engine?: string;
  configHash?: string;
  /** The configuration file's own version (BenchmarkResult.config.version). */
  configVersion?: number;
  scenarioFile?: string;
}

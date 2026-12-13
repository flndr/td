// PROGRESS: whole waves, whole games, threat calibration and the economy (owner: PROGRESS;
// concept/docs/balance/PROGRESS.md). The shapes shared by the four benchmarks progress.waves, progress.game,
// progress.threat and progress.economy. Every benchmark returns one BenchmarkResult (../bench/types.ts); these are
// the inputs and the in-between records.
//
// Browser-safe: types and constants only.
import type { BalanceConfig } from '../config/types';
import type { BatchJob } from '../run/batch';
import type { RunResult } from '../run/types';
import type { ElementId, WeaponId } from '../../contract';
import type { TargetMode } from '../../sim/contract';

/** Bumped when a game record or a board key changes meaning (it is part of every cache key of PROGRESS). */
export const PROGRESS_REVISION = 1;

/** Runs a list of jobs and gives their results back in the same order (runBatch in a command, runScenario one by
 *  one in a browser). A failed job is an Error thrown by the runner. */
export type JobRunner = (jobs: readonly BatchJob[]) => Promise<RunResult[]>;

/** Plays (or fetches from a cache) one policy's game and gives its record. */
export type GamePlayer = (policy: string, seed: number, toWave: number) => Promise<GameRecord>;

/** One tower as it stood on the board (read from the fight, never invented). */
export interface BoardTower {
  /** The fight's tower id, its weapon, its tile, its level, its targeting. */
  id: number;
  weapon: WeaponId;
  c: number;
  r: number;
  level: number;
  targeting: TargetMode;
  /** Its ranks ('<node id>' to rank), second weapon and element, as TowerView.build holds them. */
  ranks: Record<string, number>;
  secondary: WeaponId | null;
  element: ElementId | null;
  /** Gold put into it (placing and training: TowerView.spent). */
  spent: number;
  /** The wave that had been sent when it was placed. */
  placedWave: number;
}

/** The board and the purse at the moment a wave was sent (measured inside the game, read only). */
export interface WaveMoment {
  wave: number;
  /** Fight time and tick when the wave was sent. */
  time: number;
  tick: number;
  gate: number;
  /** Gold in hand, gold earned so far (FightStats.goldEarned) and the price of one more tower (placeQuote). */
  gold: number;
  earned: number;
  nextPrice: number;
  /** Towers standing, the sum and the highest of their levels, gold put into them. */
  towers: number;
  levels: number;
  maxLevel: number;
  invested: number;
  /** The board (every tower), kept only for the waves a benchmark asks for (GameRecord.boardsFor). */
  board?: BoardTower[];
}

/** One policy's game, played by runScenario (mode game), with what the observer saw when each wave was sent. */
export interface GameRecord {
  revision: typeof PROGRESS_REVISION;
  policy: string;
  seed: number;
  toWave: number;
  config: { id: string; hash: string };
  /** The run's result (telemetry 'totals'): its hash reproduces the game. */
  result: RunResult;
  /** moments[i] is the moment wave i + 1 was sent (as many as were sent). */
  moments: WaveMoment[];
  /** First wave whose enemies took gate strength (0 = none), lowest gate at a wave's sending and at the end. */
  firstLeak: number;
  lowestGate: { gate: number; wave: number };
}

/** Options every PROGRESS benchmark shares. */
export interface ProgressCommon {
  seeds: number[];
  config: BalanceConfig | null;
  /** The configuration's id and hash for the result (the command fills them). */
  configRef: { id: string; hash: string; version?: number };
  engine: string;
  /** The command line that made it. */
  command: string;
  /** --quick (true) or the full setting. */
  quick: boolean;
}

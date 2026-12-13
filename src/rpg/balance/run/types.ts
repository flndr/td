// What a run gives back, how to ask for one, and the shape of a command (owner: RUNNER).
// A run is one scenario simulated once with one seed and one configuration on the game's fight; its result is
// plain JSON with a schema version. Run one with runScenario (./run.ts), many with runBatch (../io/batch.ts).
//
// Browser-safe: types and constants only.
import type { WeaponId } from '../../contract';
import type { TargetMode } from '../../sim/contract';
import type { ScenarioMode } from '../scenario/types';
import type { BalanceConfig } from '../config/types';
import type { FightTelemetry } from '../telemetry/types';

/** The result format's version. Bumped when a field changes meaning; readers check it. */
export const RESULT_SCHEMA = 1;

/** How much the telemetry collects (ENGINE's levels): 'off' nothing beyond the outcome and the towers' totals,
 *  'totals' the structured telemetry's sums, 'full' everything it can (per enemy kind, per element, over time). */
export type TelemetryDetail = 'off' | 'totals' | 'full';

/** A configuration (CONFIG's BalanceConfig, src/rpg/balance/config/types.ts): an id and its changes over the game's
 *  numbers. `production` is the game's own numbers (no changes). */
export type RunConfig = BalanceConfig;

/** How to run a scenario. Everything is optional. */
export interface RunOptions {
  /** The fight's seed (default: the scenario's, default 1). */
  seed?: number;
  /** The configuration to apply for this run (default none: production). Applied before the run and restored after,
   *  always, also on an error. Must have the id the scenario names (or the scenario names none). */
  config?: RunConfig | null;
  /** Telemetry detail (default 'totals'). Changes no outcome. */
  detail?: TelemetryDetail;
  /** The engine's hash (io/engine.ts engineHash()), stored in the result; '' when not given (a browser page passes
   *  its build's). */
  engine?: string;
  /** Hard cap on ticks whatever the scenario says (default 60 * 60 * 120: two hours of fight time). */
  maxTicks?: number;
  /** Called every `everyTicks` ticks (default 60) with the fight: observers for tools (must not change the fight;
   *  read only). */
  observe?: (view: import('../../sim/contract').FightTest, tick: number) => void;
  everyTicks?: number;
  /** Build sequences read from balance/policies/ by id, for a game's `script:<id>` policy (io/ reads them; the
   *  stored ones that POLICIES bundles need nothing). */
  sequences?: Readonly<Record<string, unknown>>;
}

/** What a tower cost, kept apart (never merged into one number): gold for placing and for training, weapon and
 *  element points spent, the level and the pad it stands on. Training gold is what the game would charge at the
 *  scenario's wave for the levels given (a quote) when the level was set by the test control. */
export interface Investment {
  gold: number;
  price: number;
  training: number;
  /** true when `training` was paid (tower `train: true`), false when it is the game's quote for levels set free. */
  trainingPaid: boolean;
  weaponPoints: number;
  elementPoints: number;
  level: number;
  pads: number;
}

/** One tower at the end of a run. */
export interface TowerResult {
  /** The fight's tower id, its index in the scenario's towers (-1 for a tower a policy built), and its build key. */
  id: number;
  index: number;
  key: string;
  weapon: WeaponId;
  c: number;
  r: number;
  level: number;
  targeting: TargetMode;
  /** Damage dealt (shield and health, no overkill), kills, gold put in (TowerView). */
  dealt: number;
  kills: number;
  spent: number;
  /** Damage by source: 'direct' or a mechanic name (TowerView.dealtBy). */
  dealtBy: Record<string, number>;
  /** Damage by build source (TowerView.meter.total). */
  bySource: { primary: number; secondary: number; keystone: number; element: number };
  /** The sheet's direct DPS (theoretical, from TowerView.sheet: never a formula of ours) and the measured damage per
   *  second over the time it stood. */
  sheetDps: number;
  dps: number;
  investment: Investment;
}

/** What happened, in counts. Threat: every enemy carries the threat it was bought for (offspring counted inside
 *  their parent), so introduced = eliminated + escaped + remaining. */
export interface RunOutcome {
  /** Why it stopped. */
  stoppedBy: 'cleared' | 'time' | 'waves' | 'defeat' | 'ticks' | 'won';
  /** Everything it was asked to face is gone and the gate stands (hand-made enemies all spawned and none left;
   *  campaign waves all cleared). */
  cleared: boolean;
  /** The gate fell (fight over). */
  defeated: boolean;
  /** Campaign waves sent and cleared. */
  wavesSent: number;
  wavesCleared: number;
  /** Fight time in seconds and ticks. */
  time: number;
  ticks: number;
  /** Bodies (offspring counted here, apart in `offspring`). */
  enemies: { introduced: number; eliminated: number; escaped: number; remaining: number; offspring: number };
  threat: { introduced: number; eliminated: number; escaped: number; remaining: number };
  /** Gate strength at the start and the end, and lost: the sum of every leak's gate cost (with StopSpec.defeat false
   *  the whole cost, even past 0, while `end` stays at 0 at worst). */
  gate: { start: number; end: number; lost: number };
  gold: { start: number; earned: number; end: number };
  /** All damage dealt (FightStats.dealt) and kills; effects the loop guards dropped. */
  dealt: number;
  kills: number;
  dropped: number;
}

/** One run's result. */
export interface RunResult {
  schema: typeof RESULT_SCHEMA;
  scenario: { id: string; hash: string; mode: ScenarioMode };
  config: { id: string; hash: string };
  /** Hash of the sources under src/rpg/{sim,data,model} ('' when not given). */
  engine: string;
  seed: number;
  detail: TelemetryDetail;
  outcome: RunOutcome;
  towers: TowerResult[];
  /** Damage by enemy kind (archetype id): dealt to them, how many spawned, killed and escaped. */
  byEnemy: Record<string, { spawned: number; killed: number; escaped: number; threat: number }>;
  /** ENGINE's structured telemetry (src/rpg/balance/telemetry collectTelemetry; concept/docs/balance/TELEMETRY.md),
   *  null with detail 'off'. Its threat figures are the outcome's when it is on. */
  telemetry: FightTelemetry | null;
  /** The end state's hash (FightTest.stateHash() when the fight has it, else the runner's own of the public view). */
  stateHash: string;
  /** A hash of this result without `hash` and `perf`: equal results have equal hashes. */
  hash: string;
  /** Wall clock (never in the hash: it differs from machine to machine). */
  perf: { ms: number; msPerTick: number; peakEnemies: number };
}

/** A command of `bun scripts/balance.ts` (one file per command: src/rpg/balance/commands/<name>.ts exporting
 *  `export const command: BalanceCommand`). */
export interface BalanceCommand {
  /** The word typed after `balance` (the file's name). */
  name: string;
  /** One line for the list of commands. */
  summary: string;
  /** The full help: arguments and examples (printed by `<name> --help`). */
  usage: string;
  /** Runs with the arguments after the name; returns the exit code (0 ok, 1 failed: print a clear message first).
   *  Never asks a question. */
  run(args: string[]): Promise<number> | number;
}

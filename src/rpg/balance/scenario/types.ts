// The scenario: one fully described situation to simulate on the game's own fight (owner: RUNNER).
// Plain JSON, stored one per file under balance/scenarios/ (or several in a file holding a list). Read by
// validateScenario (./validate.ts), which refuses unknown fields and impossible values with the path and the reason,
// and hashed by scenarioHash (./hash.ts). Run with runScenario (../run/run.ts).
//
// Browser-safe: types only. Nothing here touches files or processes.
import type { ModifierId, TierId } from '../../contract';
import type { TargetMode } from '../../sim/contract';

/** The scenario format's version. A stored scenario may carry it as `schema`; a different number is refused. */
export const SCENARIO_SCHEMA = 1;

/** The six modes of the owner's brief (section 6.2):
 *  - micro:     single towers against a few hand-made enemies (one Gunner against one Grunt);
 *  - formation: towers against groups of enemies (a Cannon against a dense Swarm);
 *  - invest:    alternative defences under the same budget (the investment is reported per tower);
 *  - wave:      campaign waves (or hand-made groups) against a set defence;
 *  - game:      a full session played by a policy (POLICIES), from starting gold, under the game's rules;
 *  - stress:    extreme populations (many enemies, zones, deaths): balance and performance.
 *  The mode says what a scenario is for and sets defaults (see SCENARIOS.md); every mode runs the same fight. */
export type ScenarioMode = 'micro' | 'formation' | 'invest' | 'wave' | 'game' | 'stress';
export const SCENARIO_MODES: readonly ScenarioMode[] = ['micro', 'formation', 'invest', 'wave', 'game', 'stress'];

/** Lanes: 'game' is the game's own board and lane (with its scenery). The others are custom lanes on the same
 *  10 x 14 board (no scenery): 'straight' (one leg down the middle, about 16 tiles), 'short' (about 8 tiles),
 *  'bends' (a zigzag of 4 corners, about 29 tiles), 'long' (a tight serpentine, about 55 tiles). The game's lane
 *  is about 39 tiles. */
export type LaneShape = 'game' | 'straight' | 'short' | 'bends' | 'long';
export const LANE_SHAPES: readonly LaneShape[] = ['game', 'straight', 'short', 'bends', 'long'];

export interface BoardSpec {
  /** A named lane (default 'game'). */
  lane?: LaneShape;
  /** Or the lane's corner points as tile centres [column, row] (the fight's FightOptions.waypoints): at least two;
   *  the first may start above the board (row below 0) and the last below it. Overrides `lane`. */
  waypoints?: [number, number][];
}

/** One tower of the defence. */
export interface TowerSpec {
  /** The build key (src/rpg/balance/scenario/build.ts, SCENARIOS.md): 'gunner/base', 'cannon/spec/heavy',
   *  'gunner/hyb/arc/thunderstorm', 'railgun/ranks/power@10+velocity', '.../el:poison:wasteland', '.../t:strong'. */
  build: string;
  /** Level 1 to 40 (default 1): set with the test control, then the build's points spent by the game's rules
   *  (a second weapon from 8, a form from 12, an element from 14). */
  level?: number;
  /** The tile [column, row]. Default: the free tile that covers the most lane for the weapon's range. */
  at?: [number, number];
  /** Targeting mode; overrides the key's `t:` part. Default: the weapon's default mode (DEFAULT_TARGETING). */
  targeting?: TargetMode;
  /** What to switch off on this tower without changing its build, sheet, cost or firing: 'element' or mechanic ids
   *  (ENGINE's muting; refused if the fight cannot mute). */
  mute?: string[];
  /** Pay for the tower (and its training, `train: true`) from the scenario's gold under the game's prices; default
   *  false: the runner adds the gold first, so the defence stands whatever the gold. The investment is reported
   *  either way. */
  pay?: boolean;
  /** Reach the level by buying training with gold (FightCommands.train) instead of the test control. */
  train?: boolean;
}

/** One hand-made group of identical enemies. */
export interface EnemyGroupSpec {
  /** An enemy id of src/rpg/contract.ts (archetype, offspring or boss: 'grunt', 'bulwark', 'harvester' ...). */
  enemy: string;
  /** How many (default 1). */
  count?: number;
  tier?: TierId;
  modifiers?: ModifierId[];
  /** Seconds after the start when the first of the group spawns (default 0), and between two of them (default 1). */
  at?: number;
  every?: number;
  /** Repeat the whole group this many times (default 1), `period` seconds apart (default: count x every). */
  repeat?: number;
  period?: number;
  /** The wave whose health, armour and speed scale it takes (default 1, or the scenario's `wave`). */
  wave?: number;
  /** Where it appears: tiles along the lane (default 0, the start) and sideways offset (default 0; packs spread
   *  themselves when `spread` is given: offsets cycle over that half-width). */
  d?: number;
  off?: number;
  spread?: number;
  /** Absolute numbers instead of the data's (damage units; see SpawnOpts): health, shield, armour, speed in tiles a
   *  second (0 stands still). Leave them out to use the enemy's own data at `wave`. */
  hp?: number;
  shield?: number;
  armour?: number;
  speed?: number;
  /** Switch its abilities off (tests of one mechanic). */
  noAbilities?: boolean;
}

/** Campaign waves `from` to `to`, sent by the game's own schedule (callWave for the first, then the countdown). */
export interface WaveRangeSpec {
  from: number;
  to: number;
  /** Call each next wave as soon as the lane is empty (default false: the game's countdown). */
  callEarly?: boolean;
}

/** When the run stops. The first condition met ends it. */
export interface StopSpec {
  /** Seconds of fight time (default 60 for micro, formation and invest; 120 for stress; none for wave and game,
   *  which stop when their waves are done; every run has the hard cap of RunOptions.maxTicks). */
  time?: number;
  /** Stop once this many waves have been cleared (wave and game modes; default: `waves.to - waves.from + 1`). */
  waves?: number;
  /** End the run when the gate falls (default true). false: the fight's noDefeat option (the gate cannot end the
   *  run, it stays at 0 at worst) so a measurement runs its whole time; every leak's gate cost is still counted. */
  defeat?: boolean;
  /** Stop as soon as every hand-made enemy has spawned and none is left alive (default true). */
  cleared?: boolean;
}

/** A scenario (see SCENARIOS.md for every field with an example). */
export interface BalanceScenario {
  /** Optional format version (SCENARIO_SCHEMA). */
  schema?: number;
  /** Unique id: lower-case letters, digits and '-' ('gunner-vs-grunt'). */
  id: string;
  description: string;
  mode: ScenarioMode;
  /** Groups it belongs to, for `balance run --group` ('micro', 'examples' ...). */
  tags?: string[];
  /** Configuration id (default 'production': the game's own numbers). */
  config?: string;
  /** Seed of the fight (default 1). RunOptions.seed overrides it. */
  seed?: number;
  board?: BoardSpec;
  /** The defence. Empty for a full game (the policy builds it). */
  towers?: TowerSpec[];
  /** Hand-made enemies (a schedule of groups). */
  enemies?: EnemyGroupSpec[];
  /** The wave the hand-made enemies take their scale from, unless a group says (default 1). */
  wave?: number;
  /** Campaign waves. With `enemies` too, both run (the groups on their own clock from the start). */
  waves?: WaveRangeSpec;
  /** Starting gold (default: the game's START_GOLD; the towers are free unless `pay`). */
  gold?: number;
  /** The player policy of a full game (POLICIES' ids: 'generalist', 'specialist', ... or 'script:<file>'). */
  policy?: string;
  /** Enemy health x this (FightOptions.difficulty, default 1). */
  difficulty?: number;
  stop?: StopSpec;
}

/** A validation error: where (a JSON path such as 'towers[0].level') and why, in plain words. */
export interface ScenarioIssue {
  path: string;
  reason: string;
}

/** A stored scenario with where it came from (io/scenarios.ts). */
export interface StoredScenario {
  scenario: BalanceScenario;
  /** The file it was read from, relative to the repository root. */
  file: string;
}

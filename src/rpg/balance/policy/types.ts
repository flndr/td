// What a player policy is for the balancing framework (owner: POLICIES). A policy plays a full game on the game's
// own fight by issuing the game's own commands (place, train, buy, pickSecondary, pickElement, setTargeting,
// callWave ...) between ticks, under the game's rules: gold, levels, unlock requirements, pads, the element from
// level 14 and only changed between waves. It never gets the test controls (addGold, setLevel, spawn ...).
//
// HOW A RUNNER PLAYS A GAME WITH A POLICY (runScenario in ../run/, playGame in ./play.ts do exactly this):
//
//   const fight = createFight({ seed, ... });                // the game's fight; createTestFight works the same
//   const player = attachPolicy(policy, fight, { seed });    // ./attach.ts: guards the fight, keeps the command log
//   player.act();                                            // ONCE before the first tick: places, calls wave 1
//   while (!stop) {
//     for (let k = 0; k < DECISION_TICKS && !fight.over; k++) fight.step();
//     player.act();                                          // then after every DECISION_TICKS ticks
//   }
//
// `act()` must be called at tick 0 and then after every DECISION_TICKS (30) ticks of the fight, never inside a
// tick and never at other times: the same seed then plays the same game, bit for bit (calling it more or less often
// is a different player). The policy starts the game itself (its first act() calls the first wave). The runner
// decides when to stop (waves, time, defeat, campaign won); a policy never calls continueEndless.
//
// Browser-safe: types and constants only.
import type { ElementId, LaneId, WeaponId } from '../../contract';
import type { FightCommands, FightView, TargetMode } from '../../sim/contract';

/** Ticks between two decisions of a policy (half a second of fight time at TICK = 1/60). */
export const DECISION_TICKS = 30;

/** The ids of the eight policies of the owner's brief (section 17). Stored build sequences other than the
 *  reference are played as `script:<sequence id>` (balance/policies/<id>.json). */
export const POLICY_IDS = ['generalist', 'specialist', 'swarm', 'heavy', 'control', 'synergy', 'economy', 'reference'] as const;
export type PolicyId = (typeof POLICY_IDS)[number];

/** The fight as a policy sees it: everything a player sees and every command a player has. No step(), no test
 *  controls. attachPolicy hands a guarded view that throws on anything else. */
export type PolicyFight = FightView & FightCommands;

/** What a policy is given when a game starts. */
export interface PolicySetup {
  /** The game's seed. Any randomness inside a policy comes from this (through ./rng.ts), never from Math.random. */
  seed: number;
}

/** One game's player: made by PlayerPolicy.start, called by the runner. */
export interface PolicyPlayer {
  /** Looks at the fight and issues commands. Called at tick 0 and after every DECISION_TICKS ticks (see the top of
   *  this file). Must not throw for a refused command: a refused command changes nothing in the game and is logged. */
  act(fight: PolicyFight): void;
  /** For a scripted policy: steps it could not do and will never be able to (a refusal that waiting cannot cure),
   *  as plain sentences. Empty for a player that is not stuck. */
  stuck?(): readonly string[];
}

/** A player policy: an id, what it does in plain words, and a factory for one game's player. */
export interface PlayerPolicy {
  /** 'generalist', 'specialist' ... or 'script:<sequence id>'. */
  id: string;
  /** One line: what this player does. */
  description: string;
  /** One line: what it deliberately does not do. */
  doesNot: string;
  /** A fresh player for one game (all state of a game lives in the returned object). */
  start(setup: PolicySetup): PolicyPlayer;
}

/* ---------------------------------------------------------------- the command log */

/** Every command a policy issued, in order (attachPolicy keeps it). */
export interface CommandRecord {
  /** The fight's tick, time and last wave sent when the command was issued. */
  tick: number;
  time: number;
  wave: number;
  /** The command's name (place, train, buy, pickSecondary, pickElement, setTargeting, callWave, respec, sell, move,
   *  resetElement, setBuild) and its arguments as given. */
  cmd: string;
  args: readonly (string | number | null)[];
  ok: boolean;
  /** The tower concerned: the new tower's id for place, the first argument for tower commands, -1 for none. */
  tower: number;
  /** The game's reason for a refusal ('' when ok). */
  reason: string;
  /** Gold the command cost (place, train, move) or returned (sell, negative); 0 otherwise. */
  gold: number;
}

/* ---------------------------------------------------------------- a scripted build sequence */

/** The JSON format of a stored build sequence (balance/policies/<id>.json), version 1. Read with loadSequence
 *  (./sequence.ts), which refuses unknown fields and impossible values with the path and the reason.
 *
 *  Two kinds of order, both followed exactly:
 *  - `steps`: the board, in order, one at a time: place a tower, train a tower, set its targeting. A step waits
 *    (for its wave, for the gold) and nothing after it happens before it is done.
 *  - each tower's `points` and `elementPoints`: its build, in order, as its levels bring the points. An item
 *    waits for its points and level; nothing later in the same list is bought before it. */
export interface BuildSequence {
  /** Must be 'bfg-build-sequence'. */
  format: 'bfg-build-sequence';
  /** Must be 1. */
  version: 1;
  /** Lower-case letters, digits and '-'; the file is balance/policies/<id>.json. */
  id: string;
  description: string;
  /** When the next wave goes: 'timer' (default: the game's countdown; only the first wave is called) or 'clear'
   *  (called as soon as no enemy is on the lane and the game takes a call). */
  calls?: 'timer' | 'clear';
  /** What spare gold does once every step is done: 'save' (default: nothing) or 'train-lowest' (one level at a
   *  time for the lowest tower, the first placed among equals). */
  then?: 'save' | 'train-lowest';
  /** The towers by a name of the sequence's own ('A', 'left-rail' ...). */
  towers: Record<string, SequenceTower>;
  steps: SequenceStep[];
}

/** One tower of a sequence: its weapon and its build, either as a build key or as explicit lists. */
export interface SequenceTower {
  weapon: WeaponId;
  /** A build key of scripts/rpg-balance.ts ('cannon/spec/cluster/el:fire:combustion'). Expanded into `points` and
   *  `elementPoints` by the bots' wish order (scripts/rpg-bots.ts buildWish), cut where the tower's 40 points end.
   *  Not with `points`. */
  build?: string;
  /** Build points in order: '<node id>' (to its last rank) or '<node id>@<rank>' (to that rank; a later item may
   *  take the same node further), 'secondary:<weapon>' for the second weapon (its gateway). */
  points?: string[];
  /** The element, chosen as soon as the game allows (a form and level 14), and its nodes in order (same syntax). */
  element?: ElementId;
  elementPoints?: string[];
  /** Targeting set when it is placed (default: the weapon's default mode). */
  targeting?: TargetMode;
}

/** One step of a sequence. Exactly one of place, train, target. `wave`: not before that wave has been sent. */
export type SequenceStep =
  | { place: string; at: [number, number] | 'best'; wave?: number }
  | { train: string; to: number; wave?: number }
  | { target: string; mode: TargetMode; wave?: number };

/** A validated sequence, ready to play (loadSequence's result). */
export interface LoadedSequence {
  source: BuildSequence;
  towers: Record<string, { weapon: WeaponId; points: string[]; element: ElementId | null; elementPoints: string[]; targeting: TargetMode | null }>;
}

/** A validation problem: the JSON path and the reason in plain words. */
export interface SequenceIssue {
  path: string;
  reason: string;
}

/* ---------------------------------------------------------------- one game's summary (./play.ts) */

/** One tower at the end of a game. */
export interface TowerSummary {
  id: number;
  c: number;
  r: number;
  weapon: WeaponId;
  /** The form's PATHS id, the second weapon, the synergy (hybrid keystone id), the element and its branch with the
   *  most points, or null. */
  form: string | null;
  secondary: WeaponId | null;
  synergy: string | null;
  element: ElementId | null;
  elementBranch: string | null;
  /** Element keystones owned (node ids). */
  elementKeystones: string[];
  targeting: TargetMode;
  /** The wave that had been sent when it was placed (0 = before the first). */
  placedWave: number;
  level: number;
  /** Its level when each wave was sent, from wave `levelsFrom` on: levels[i] is its level when wave levelsFrom + i
   *  was sent. */
  levelsFrom: number;
  levels: number[];
  /** When it reached its form, second weapon, element, and its first element keystone (wave numbers, 0 = never). */
  formWave: number;
  secondaryWave: number;
  elementWave: number;
  keystoneWave: number;
  dealt: number;
  kills: number;
  /** Gold put into it (placing and training). */
  spent: number;
  /** The lanes it put points in, with the points ('speed' 10 ...). */
  lanes: Partial<Record<LaneId, number>>;
}

/** What playGame returns: how far a policy got and what it built, when. Everything is measured (one seed). */
export interface GameSummary {
  policy: string;
  seed: number;
  /** The last wave it was allowed to send (playGame's `maxWave`). */
  maxWave: number;
  /** The last wave sent (at most maxWave: the run stops when wave maxWave + 1 goes out or wave maxWave is cleared),
   *  and the highest wave cleared (the game's waveClear). */
  wave: number;
  cleared: number;
  /** The campaign (wave 100) was won. */
  won: boolean;
  /** The gate fell. */
  lost: boolean;
  /** Why it stopped: 'won', 'lost', 'max' (reached maxWave and its waves are cleared) or 'ticks' (hard cap). */
  stoppedBy: 'won' | 'lost' | 'max' | 'ticks';
  gate: number;
  /** First wave in which the gate lost strength (0 = never), and enemies that reached it. */
  firstLeak: number;
  leaked: number;
  time: number;
  ticks: number;
  gold: { start: number; earned: number; placing: number; training: number; left: number };
  /** Gate strength when each wave was sent (gateByWave[i] at wave i + 1). */
  gateByWave: number[];
  towers: TowerSummary[];
  /** Commands issued, by name: [ok, refused]. */
  commands: Record<string, [number, number]>;
  /** The scripted policy's steps that could never be done (empty otherwise). */
  stuck: string[];
  /** The whole command log (playGame's `log: true`), else empty. */
  log: CommandRecord[];
}

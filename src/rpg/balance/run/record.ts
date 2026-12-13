// Equivalence with the game (owner: RUNNER): a recorder that writes down every command a fight is given, with the
// tick it was given at, and a replayer that plays the log back on a fresh fight with step(). The game runs its fight
// through frame(realSeconds) with whatever real time a phone's frames bring; the fight takes commands only between
// ticks, so the same commands at the same ticks give the same game, bit for bit (tests/balance_run.test.ts proves it
// for a short game with irregular frames). In the game's test build (`?qa`, VITE_QA=1) `await __game.record()`
// starts a recording of the current run and `rec.json()` gives the log (src/rpg/game/main.tsx).
//
// Browser-safe: no files, no processes.
import type { FightApi, FightTest, EnemyView } from '../../sim/contract';
import { createTestFight } from '../../sim/fight';
import { fightHash } from './hash';

/** The commands a recording keeps (the player's, and the test controls of a test fight). Reads (quotes, views) are
 *  not commands and are not kept. */
export const RECORDED_COMMANDS = [
  'place', 'sell', 'setBuild', 'buy', 'pickSecondary', 'respec', 'train', 'setTargeting', 'callWave', 'continueEndless',
  'setPaused', 'setSpeed', 'move', 'pickElement', 'resetElement',
  'spawn', 'addGold', 'setLevel', 'strike', 'giveAbilities', 'mute', 'setWave',
] as const;

/** One command: the fight's tick when it was given, its name and its arguments as plain JSON (an enemy given to a
 *  test control is written as { enemy: <id> }). */
export interface RecordedCommand {
  tick: number;
  cmd: (typeof RECORDED_COMMANDS)[number];
  args: unknown[];
}

/** A recorded session (JSON). Replay it with replaySession. */
export interface SessionLog {
  format: 'bfg-session';
  version: 1;
  /** The fight's seed and options: a test fight or the game's, its default targeting, starting gold, difficulty. */
  seed: number;
  test: boolean;
  defaultTargeting: boolean;
  difficulty: number;
  /** Gold when the recording began, and the tick and state hash then (a recording that began after the first tick
   *  replays only if no command came before it: the replayer checks the hash). */
  startGold: number;
  startTick: number;
  startHash: string;
  speed: 1 | 2 | 3;
  commands: RecordedCommand[];
  /** The tick and state hash when the log was taken, and frame()'s real-time remainder then (seconds of fight time
   *  owed to the next frame: not game state, but the fight's stateHash counts it, so the replayer carries it over). */
  endTick: number;
  endHash: string;
  endAcc?: number;
}

/** A recording in progress. */
export interface Recorder {
  /** The log so far, ending now (endTick and endHash are the fight's as it stands). */
  log(): SessionLog;
  /** The log as JSON text. */
  json(): string;
  /** Stops recording (the fight's commands are its own again). */
  stop(): void;
}

type AnyFn = (...a: unknown[]) => unknown;
const priv = <T>(f: object, k: string, d: T): T => ((f as Record<string, unknown>)[k] as T | undefined) ?? d;
const isEnemy = (x: unknown): x is EnemyView => !!x && typeof x === 'object' && typeof (x as EnemyView).id === 'number' && 'alive' in (x as object);

/** Starts recording `fight`'s commands. The fight object itself is changed (its command methods are wrapped on the
 *  instance), so whoever holds it (the game's store) records without knowing. */
export function recordFight(fight: FightApi): Recorder {
  const f = fight;
  const F = fight as unknown as Record<string, unknown>;
  if (F.__recording) throw new Error('this fight is already being recorded');
  const save = f.save?.();
  const head = {
    seed: save?.seed ?? priv(f, 'seed', 1),
    test: typeof (f as unknown as FightTest).spawn === 'function',
    defaultTargeting: priv(f, 'defaultTargeting', true),
    difficulty: priv(f, 'difficulty', 1),
    startGold: f.gold, startTick: f.tick, startHash: fightHash(f), speed: f.speed,
  };
  const commands: RecordedCommand[] = [];
  const own: string[] = [];
  let depth = 0;
  for (const name of RECORDED_COMMANDS) {
    const orig = F[name] as AnyFn | undefined;
    if (typeof orig !== 'function') continue;
    F[name] = (...args: unknown[]) => {
      // a command the fight gives itself (buy calls setBuild) is part of the outer one: not kept
      if (depth === 0) commands.push({ tick: f.tick, cmd: name, args: JSON.parse(JSON.stringify(args.map((a) => (isEnemy(a) ? { enemy: a.id } : a)))) as unknown[] });
      depth++;
      try { return orig.apply(f, args); } finally { depth--; }
    };
    own.push(name);
  }
  F.__recording = true;
  const log = (): SessionLog => ({ format: 'bfg-session', version: 1, ...head, commands: commands.slice(), endTick: f.tick, endHash: fightHash(f), endAcc: priv(f, 'acc', 0) });
  return {
    log,
    json: () => JSON.stringify(log()),
    stop() { for (const n of own) delete F[n]; delete F.__recording; },
  };
}

/** Plays a log back on a fresh test fight with step(): to each command's tick, the command, then to the end tick.
 *  Returns the fight, its end hash and whether it equals the recorded one. Throws when the log is not a session
 *  log, when a command is unknown, or when the start state differs (a recording begun after commands). */
export function replaySession(log: SessionLog): { fight: FightTest; hash: string; same: boolean } {
  if (!log || log.format !== 'bfg-session' || log.version !== 1) throw new Error("not a session log (format 'bfg-session', version 1)");
  const f = createTestFight({ seed: log.seed, defaultTargeting: log.defaultTargeting, difficulty: log.difficulty, startGold: log.startTick === 0 ? log.startGold : undefined });
  const run = (tick: number) => { while (f.tick < tick && !f.over) f.step(); };
  run(log.startTick);
  if (fightHash(f) !== log.startHash) {
    throw new Error(`the state at tick ${log.startTick}, where the recording began, is not a fresh fight's: start recording before the first command of the run`);
  }
  f.setSpeed(log.speed);
  const F = f as unknown as Record<string, AnyFn | undefined>;
  log.commands.forEach((c, i) => {
    if (!(RECORDED_COMMANDS as readonly string[]).includes(c.cmd)) throw new Error(`command ${i}: '${String(c.cmd)}' is not a recorded command`);
    if (c.tick < f.tick) throw new Error(`command ${i} (${c.cmd}) at tick ${c.tick} comes after tick ${f.tick}: the log is out of order`);
    run(c.tick);
    const fn = F[c.cmd];
    if (typeof fn !== 'function') throw new Error(`command ${i}: this fight has no ${c.cmd}`);
    const args = c.args.map((a) => (a && typeof a === 'object' && 'enemy' in (a as object) && Object.keys(a as object).length === 1 ? f.enemies.find((e) => e.id === (a as { enemy: number }).enemy) ?? null : a));
    fn.apply(f, args);
  });
  run(log.endTick);
  if (log.endAcc !== undefined && 'acc' in f) (f as unknown as { acc: number }).acc = log.endAcc;
  const hash = fightHash(f);
  return { fight: f, hash, same: hash === log.endHash };
}

// Attaching a policy to a fight: the guarded view the policy plays through, and the log of every command it issued.
// The guard is what makes "no free resources, no test shortcuts" hold whatever a policy's code does: the view has
// the player's read side and commands only; anything else (step, addGold, setLevel, spawn, the event readers ...)
// throws.
import type { FightCommands, FightView } from '../../sim/contract';
import type { CommandRecord, PlayerPolicy, PolicyFight, PolicySetup } from './types';

/** The commands a player has; each call is logged. */
const COMMANDS: readonly (keyof FightCommands)[] = [
  'place', 'sell', 'setBuild', 'buy', 'pickSecondary', 'respec', 'train', 'setTargeting', 'callWave', 'move',
  'pickElement', 'resetElement',
];
/** Read-only questions a player may ask (not logged). */
const QUESTIONS: readonly string[] = ['placeQuote', 'sellValue', 'trainQuote', 'moveQuote', 'buildable', 'towerAt', 'tower', 'enemy', 'nextWave', 'modes', 'meter', 'enemyAt'];
/** Never for a policy: the loop, the test controls, the event readers, pausing, endless play. */
const FORBIDDEN = new Set<string>([
  'step', 'run', 'frame', 'addGold', 'setLevel', 'spawn', 'strike', 'giveAbilities', 'drainEvents', 'subscribe', 'events',
  'save', 'setPaused', 'setSpeed', 'continueEndless', 'stateHash',
]);

const argOf = (x: unknown): string | number | null =>
  typeof x === 'number' || typeof x === 'string' ? x : x === null || x === undefined ? null : JSON.stringify(x);

/** The policy's view of `fight`: reads pass through, commands are logged into `log`, the rest throws. */
export function guardFight(fight: FightView & FightCommands, log: CommandRecord[]): PolicyFight {
  const wrapped = new Map<string, unknown>();
  return new Proxy(fight, {
    get(target, key, _receiver) {
      if (typeof key !== 'string') return Reflect.get(target, key, target);
      if (FORBIDDEN.has(key)) throw new Error(`a policy may not use ${key}: it plays with the player's commands only`);
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      let fn = wrapped.get(key);
      if (fn) return fn;
      if ((COMMANDS as readonly string[]).includes(key)) {
        fn = (...args: unknown[]) => {
          const tick = target.tick, time = target.time, wave = target.wave;
          const res = (value as (...a: unknown[]) => unknown).apply(target, args) as { ok: boolean; reason?: string; cost?: number; refund?: number };
          const gold = res.ok ? (key === 'sell' ? -(res.refund ?? 0) : key === 'place' || key === 'train' || key === 'move' ? res.cost ?? 0 : 0) : 0;
          const tower = key === 'place' ? (res.ok ? (res as unknown as { tower: { id: number } }).tower.id : -1) : typeof args[0] === 'number' && key !== 'callWave' ? args[0] : -1;
          log.push({ tick, time, wave, cmd: key, args: args.map(argOf), ok: res.ok, tower, reason: res.ok ? '' : res.reason ?? '', gold });
          return res;
        };
      } else if (QUESTIONS.includes(key)) {
        fn = (value as (...a: unknown[]) => unknown).bind(target);
      } else {
        throw new Error(`a policy may not use ${key}`);
      }
      wrapped.set(key, fn);
      return fn;
    },
    set() { throw new Error('a policy may not change the fight except through its commands'); },
  }) as PolicyFight;
}

/** A policy attached to one fight: call act() at tick 0 and after every DECISION_TICKS ticks (./types.ts). */
export interface AttachedPolicy {
  readonly policy: PlayerPolicy;
  /** One decision of the player on the fight as it stands. */
  act(): void;
  /** Every command issued so far, in order. */
  readonly log: CommandRecord[];
  /** What a scripted policy could never do (empty otherwise). */
  stuck(): readonly string[];
}

export function attachPolicy(policy: PlayerPolicy, fight: FightView & FightCommands, setup: PolicySetup): AttachedPolicy {
  const log: CommandRecord[] = [];
  const view = guardFight(fight, log);
  const player = policy.start(setup);
  return {
    policy,
    log,
    act() { if (!fight.over) player.act(view); },
    stuck: () => player.stuck?.() ?? [],
  };
}

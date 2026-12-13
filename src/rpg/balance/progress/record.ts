// Playing one policy's game through the runner and recording, read only, the board and the purse at the moment
// each wave was sent (owner: PROGRESS). The game is runScenario on a `game` scenario (the one combat engine); the
// observer only reads the fight (RunOptions.observe), so the result is the same as without it, bit for bit.
//
// Browser-safe: no files, no processes.
import type { BalanceConfig } from '../config/types';
import { runScenario } from '../run/run';
import type { BalanceScenario } from '../scenario/types';
import type { ElementId, WeaponId } from '../../contract';
import type { FightTest } from '../../sim/contract';
import { PROGRESS_REVISION, type BoardTower, type GameRecord, type WaveMoment } from './types';

/** A safe scenario id for a policy ('script:tall-railgun' becomes 'script-tall-railgun'). */
export const policySlug = (policy: string): string => policy.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The game scenario PROGRESS plays: the policy from the starting gold, campaign waves 1 to `toWave`. */
export function gameScenario(policy: string, toWave: number): BalanceScenario {
  return {
    id: `progress-game-${policySlug(policy)}-${toWave}`,
    description: `Full game: the ${policy} policy plays campaign waves 1 to ${toWave} from the starting gold under the game's rules.`,
    mode: 'game',
    tags: ['progress'],
    policy,
    waves: { from: 1, to: toWave },
  };
}

/** Every tower on the board now, as the fight shows it (read only). */
export function readBoard(f: FightTest, placedWave: ReadonlyMap<number, number>): BoardTower[] {
  return f.towers.map((t) => ({
    id: t.id, weapon: t.weapon as WeaponId, c: t.c, r: t.r, level: t.level, targeting: t.targeting,
    ranks: { ...t.build.ranks }, secondary: (t.build.secondary ?? null) as WeaponId | null, element: (t.build.element ?? null) as ElementId | null,
    spent: t.spent, placedWave: placedWave.get(t.id) ?? 0,
  }));
}

export interface PlayOptions {
  config?: BalanceConfig | null;
  configRef?: { id: string; hash: string };
  engine?: string;
  /** Waves whose board is kept in the record ('all', or a list; default none). */
  boardsFor?: 'all' | readonly number[];
  /** Stored build sequences for `script:<id>` policies. */
  sequences?: Readonly<Record<string, unknown>>;
}

/** Plays `policy` on `seed` to wave `toWave` (runScenario, telemetry totals) and records each wave's moment. */
export function playRecorded(policy: string, seed: number, toWave: number, o: PlayOptions = {}): GameRecord {
  const keep = o.boardsFor === 'all' ? null : new Set(o.boardsFor ?? []);
  const moments: WaveMoment[] = [];
  const placed = new Map<number, number>();
  let last = 0;
  const observe = (f: FightTest) => {
    if (f.towers.length !== placed.size) for (const t of f.towers) if (!placed.has(t.id)) placed.set(t.id, Math.max(0, f.wave - (f.wave > last ? 1 : 0)));
    while (f.wave > last) {
      last++;
      let levels = 0, maxLevel = 0, invested = 0;
      for (const t of f.towers) { levels += t.level; maxLevel = Math.max(maxLevel, t.level); invested += t.spent; }
      const q = f.placeQuote();
      const m: WaveMoment = {
        wave: last, time: f.time, tick: f.tick, gate: f.gate, gold: f.gold, earned: f.stats.goldEarned, nextPrice: q.ok ? q.cost : 0,
        towers: f.towers.length, levels, maxLevel, invested,
      };
      if (keep === null || keep.has(last)) m.board = readBoard(f, placed);
      moments.push(m);
    }
  };
  const result = runScenario(gameScenario(policy, toWave), {
    seed, config: o.config ?? null, detail: 'totals', engine: o.engine ?? '', sequences: o.sequences, observe, everyTicks: 1,
  });
  const waves = result.telemetry?.waves ?? [];
  const firstLeak = waves.find((w) => w.gateLost > 0)?.wave ?? 0;
  let lowestGate = { gate: result.outcome.gate.end, wave: result.outcome.wavesSent };
  for (const m of moments) if (m.gate < lowestGate.gate) lowestGate = { gate: m.gate, wave: m.wave };
  return {
    revision: PROGRESS_REVISION, policy, seed, toWave,
    config: o.configRef ?? { id: result.config.id, hash: result.config.hash },
    result, moments, firstLeak, lowestGate,
  };
}

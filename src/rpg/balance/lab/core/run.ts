// The Balance Lab's run path (owner: LAB; concept/docs/balance/LAB.md). One run is RUNNER's runScenario, nothing
// else: the configuration is applied and restored by runScenario itself, the fight is the game's. For a full game
// the lab also reads, without touching the fight (RunOptions.observe), the purse and the towers at the moment each
// wave is sent, the same reading PROGRESS's playRecorded makes. Browser-safe: no files, no processes.
import type { BalanceConfig } from '../../config/types';
import { runScenario } from '../../run/run';
import type { RunResult, TelemetryDetail } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import type { FightTest } from '../../../sim/contract';

/** What the lab asks of one run. */
export interface LabRunRequest {
  scenario: BalanceScenario;
  seed: number;
  /** null: production (the game's own numbers). */
  config: BalanceConfig | null;
  detail: TelemetryDetail;
  /** The engine hash baked into the page at build time ('' in a test). */
  engine: string;
}

/** The purse and the board at the moment a wave was sent (read only, measured in the fight). */
export interface WaveReading {
  wave: number;
  /** Fight seconds. */
  time: number;
  gate: number;
  /** Gold in hand and gold earned so far. */
  gold: number;
  earned: number;
  towers: number;
  /** Sum and highest of the towers' levels, gold put into them. */
  levels: number;
  maxLevel: number;
  invested: number;
}

export interface LabRun {
  /** Which side of a comparison this run is ('production' or the candidate's id). */
  side: string;
  result: RunResult;
  /** Full games only (mode game): one reading per wave sent; null otherwise. */
  waves: WaveReading[] | null;
}

/** One run, exactly as the command line's `simulate` makes it (runScenario), plus the wave readings of a game. */
export function labRun(req: LabRunRequest): LabRun {
  const readings: WaveReading[] = [];
  let last = 0;
  const observe = (f: FightTest) => {
    while (f.wave > last) {
      last++;
      let levels = 0, maxLevel = 0, invested = 0;
      for (const t of f.towers) { levels += t.level; maxLevel = Math.max(maxLevel, t.level); invested += t.spent; }
      readings.push({ wave: last, time: f.time, gate: f.gate, gold: f.gold, earned: f.stats.goldEarned, towers: f.towers.length, levels, maxLevel, invested });
    }
  };
  const game = req.scenario.mode === 'game';
  const result = runScenario(req.scenario, {
    seed: req.seed, config: req.config, detail: req.detail, engine: req.engine,
    ...(game ? { observe, everyTicks: 1 } : {}),
  });
  return { side: req.config?.id ?? 'production', result, waves: game ? readings : null };
}

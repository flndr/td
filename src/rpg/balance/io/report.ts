// Plain-text views of run results for the commands (owner: RUNNER). Every number printed is measured.
import type { RunResult } from '../run/types';
import { fmt, table, type Cell } from './table';

/** One line per run: the columns of `balance run`. */
export const RUN_HEAD = ['scenario', 'config', 'seed', 'stopped', 'cleared', 'waves', 'time s', 'killed', 'escaped', 'left', 'threat in', 'threat killed', 'gate lost', 'dealt', 'ms'];
export function runRow(r: RunResult): Cell[] {
  const o = r.outcome;
  return [r.scenario.id, r.config.id, r.seed, o.stoppedBy, o.cleared ? 'yes' : 'no', o.wavesCleared, Math.round(o.time * 10) / 10, o.enemies.eliminated, o.enemies.escaped,
    o.enemies.remaining, Math.round(o.threat.introduced * 100) / 100, Math.round(o.threat.eliminated * 100) / 100, o.gate.lost, Math.round(o.dealt), Math.round(r.perf.ms)];
}

/** A run in a few lines: the outcome, then a table of its towers. */
export function describeRun(r: RunResult): string {
  const o = r.outcome;
  const lines = [
    `${r.scenario.id} (${r.scenario.mode}), seed ${r.seed}, config ${r.config.id}: stopped by ${o.stoppedBy} after ${fmt(o.time)} s (${o.ticks} ticks)${o.defeated ? ', the gate fell' : ''}`,
    `  enemies: ${o.enemies.introduced} in (${o.enemies.offspring} offspring), ${o.enemies.eliminated} killed, ${o.enemies.escaped} escaped, ${o.enemies.remaining} left; threat ${fmt(o.threat.introduced)} in, ${fmt(o.threat.eliminated)} killed, ${fmt(o.threat.escaped)} escaped, ${fmt(o.threat.remaining)} left`,
    `  waves cleared ${o.wavesCleared}${o.wavesSent ? ` of ${o.wavesSent} sent` : ''}; gate ${fmt(o.gate.end)} (lost ${fmt(o.gate.lost)}); gold ${fmt(o.gold.start)} at the start, ${fmt(o.gold.earned)} earned; damage ${fmt(o.dealt)}`,
    `  state ${r.stateHash}, result ${r.hash}, scenario ${r.scenario.hash}, config ${r.config.hash}, engine ${r.engine || '-'}; ${fmt(r.perf.ms)} ms`,
  ];
  if (r.towers.length) {
    lines.push(table(['tower', 'key', 'level', 'at', 'targeting', 'dealt', 'dps', 'sheet dps', 'kills', 'gold', 'points', 'top sources'], r.towers.map((t) => {
      const tot = Object.values(t.dealtBy).reduce((a, b) => a + b, 0) || 1;
      const top = Object.entries(t.dealtBy).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round((100 * v) / tot)}%`).join(', ');
      return [t.id, t.key, t.level, `${t.c},${t.r}`, t.targeting, Math.round(t.dealt), Math.round(t.dps), Math.round(t.sheetDps), t.kills, t.investment.gold,
        `${t.investment.weaponPoints}+${t.investment.elementPoints}`, top];
    })));
  }
  return lines.join('\n');
}

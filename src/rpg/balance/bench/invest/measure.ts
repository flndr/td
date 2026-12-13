// What INVEST reads out of a run, and the investment of a defence kept as separate amounts (owner: INVEST).
// Every figure here is taken from RUNNER's result (the game's fight) or computed from it; the investment comes from
// the runner's report and the game's own rules (xpBetween for experience, ELEMENT points by level), never from a
// conversion rate of ours.
//
// Browser-safe.
import { elementPointsAt } from '../../../contract';
import { xpBetween } from '../../../sim/rules';
import type { RunResult } from '../../run/types';
import type { BalanceScenario } from '../../scenario/types';
import type { Investment as StatsInvestment } from '../../stats/types';

/** The figures of one run INVEST compares (all measured, `threatShare` and `coverage` derived from measured counts). */
export interface RunMetrics {
  /** Threat introduced and eliminated (ENGINE's accounting: offspring inside their parent). */
  threatIn: number;
  threatKilled: number;
  /** threatKilled / threatIn (0 when nothing came). */
  threatShare: number;
  threatEscaped: number;
  /** Bodies that reached the gate (offspring counted). */
  escaped: number;
  introduced: number;
  /** Effective damage: shield and health removed, no overkill (FightStats.dealt). */
  effective: number;
  kills: number;
  /** Gate strength the leaks took (the gate is held, so this counts every leak). */
  gateLost: number;
  /** Share of the enemies' time alive spent inside some tower's range (telemetry 'full' only), else null. */
  coverage: number | null;
  /** Fight time of the run. */
  time: number;
}

export const METRIC_KEYS = ['threatShare', 'threatKilled', 'threatEscaped', 'escaped', 'effective', 'kills', 'gateLost', 'coverage', 'time'] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export function metricsOf(r: RunResult): RunMetrics {
  const o = r.outcome;
  let alive = 0, inRange = 0, sampled = false;
  for (const e of Object.values(r.telemetry?.enemies ?? {})) {
    const n = e.spawned + e.offspring;
    alive += e.secondsAlive * n;
    if (e.inRange !== null) { inRange += e.inRange * n; sampled = true; }
  }
  return {
    threatIn: o.threat.introduced,
    threatKilled: o.threat.eliminated,
    threatShare: o.threat.introduced > 0 ? o.threat.eliminated / o.threat.introduced : 0,
    threatEscaped: o.threat.escaped,
    escaped: o.enemies.escaped,
    introduced: o.enemies.introduced,
    effective: o.dealt,
    kills: o.kills,
    gateLost: o.gate.lost,
    coverage: sampled && alive > 0 ? inRange / alive : null,
    time: o.time,
  };
}

/** A defence's investment, kept apart (never merged): gold (price and the training quote), experience the levels
 *  stand for (the game's xpBetween), levels above 1, weapon points and element points the levels give (the game's
 *  rules: one weapon point a level, element points by elementPointsAt), element points spent, and pads. */
export interface DefenceInvestment {
  gold: number;
  price: number;
  training: number;
  experience: number;
  levels: number;
  weaponPoints: number;
  elementPoints: number;
  elementPointsSpent: number;
  pads: number;
}

export const INVESTMENT_DIMENSIONS = ['gold', 'experience', 'levels', 'weaponPoints', 'elementPoints', 'pads'] as const;
export type InvestmentDimension = (typeof INVESTMENT_DIMENSIONS)[number];

/** The investment of the towers of a run (RUNNER's report per tower: price and training quote; the rest from the
 *  towers' levels by the game's rules). `elementPointsSpent` is passed in by the caller who wrote the key (RUNNER's
 *  own count also counts the free root node; see INVEST.md). */
export function investmentOf(r: RunResult, scenario: BalanceScenario, elementPointsSpent = 0): DefenceInvestment {
  const inv: DefenceInvestment = { gold: 0, price: 0, training: 0, experience: 0, levels: 0, weaponPoints: 0, elementPoints: 0, elementPointsSpent, pads: 0 };
  for (const t of r.towers) {
    if (t.index < 0) continue;
    // the level the scenario asked for (a tower may earn more levels during the run; those are not investment)
    const level = scenario.towers?.[t.index]?.level ?? 1;
    inv.gold += t.investment.gold;
    inv.price += t.investment.price;
    inv.training += t.investment.training;
    inv.experience += Math.round(xpBetween(1, 0, level));
    inv.levels += level - 1;
    inv.weaponPoints += level;
    inv.elementPoints += elementPointsAt(level);
    inv.pads += t.investment.pads;
  }
  return inv;
}

/** The dimensions as STATS' Investment (for perInvestment and marginalUpgradeEfficiency). */
export function asStats(inv: DefenceInvestment, dims: readonly InvestmentDimension[] = INVESTMENT_DIMENSIONS): StatsInvestment {
  const out: Record<string, number> = {};
  for (const d of dims) out[d] = inv[d];
  return out;
}

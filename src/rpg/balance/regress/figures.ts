// Figures read from a run's result, their default tolerances, and the functional invariants every run must keep
// (owner: REGRESS). Pure functions over RunResult: no fight of their own, no arithmetic of the game.
//
// Browser-safe.
import type { RunResult } from '../run/types';
import type { CompareRow, FigureDef, SuiteEntry, ToleranceSpec, TolerancesFile } from './types';

/** The figures every scenario of the suite is compared on (measured, from RunResult.outcome). */
export const STANDARD_FIGURES: readonly FigureDef[] = [
  { key: 'time', label: 'time to stop', path: 'outcome.time', unit: 's', higherIsBetter: false },
  { key: 'cleared', label: 'cleared (share of seeds)', path: 'outcome.cleared', unit: 'share', higherIsBetter: true },
  { key: 'eliminated', label: 'enemies eliminated', path: 'outcome.enemies.eliminated', unit: 'enemies', higherIsBetter: true },
  { key: 'escaped', label: 'enemies escaped', path: 'outcome.enemies.escaped', unit: 'enemies', higherIsBetter: false },
  { key: 'remaining', label: 'enemies left at the stop', path: 'outcome.enemies.remaining', unit: 'enemies', higherIsBetter: false },
  { key: 'offspring', label: 'offspring born', path: 'outcome.enemies.offspring', unit: 'enemies' },
  { key: 'threatEliminated', label: 'threat eliminated', path: 'outcome.threat.eliminated', unit: 'threat', higherIsBetter: true },
  { key: 'threatEscaped', label: 'threat escaped', path: 'outcome.threat.escaped', unit: 'threat', higherIsBetter: false },
  { key: 'gateLost', label: 'gate lost', path: 'outcome.gate.lost', unit: 'gate', higherIsBetter: false },
  { key: 'dealt', label: 'damage dealt', path: 'outcome.dealt', unit: 'damage', higherIsBetter: true },
  { key: 'kills', label: 'kills', path: 'outcome.kills', unit: 'enemies', higherIsBetter: true },
  { key: 'goldEarned', label: 'gold earned', path: 'outcome.gold.earned', unit: 'gold' },
  { key: 'wavesCleared', label: 'waves cleared', path: 'outcome.wavesCleared', unit: 'waves', higherIsBetter: true },
  { key: 'dropped', label: 'effects dropped by the limits', path: 'outcome.dropped', unit: 'count', higherIsBetter: false },
];

/** Built-in tolerances: by figure key first, then by unit, then DEFAULT_TOLERANCE. Runs are exact, so any change
 *  at all of a count is worth a warning; the fail limits are where a change is too large to wave through without a
 *  person and an explicit baseline update. Overridden by balance/baselines/tolerances.json. */
export const DEFAULT_TOLERANCES: { byFigure: Record<string, ToleranceSpec>; byUnit: Record<string, ToleranceSpec> } = {
  byFigure: {
    time: { warn: { absolute: 0.1, relative: 0.02 }, fail: { absolute: 1, relative: 0.15 } },
    cleared: { warn: { absolute: 0 }, fail: { absolute: 0.5 } },
    escaped: { warn: { absolute: 0 }, fail: { absolute: 1, relative: 0.25 } },
    gateLost: { warn: { absolute: 0.05 }, fail: { absolute: 2, relative: 0.25 } },
    dropped: { warn: { absolute: 0 }, fail: { absolute: 5, relative: 0.5 } },
  },
  byUnit: {
    enemies: { warn: { absolute: 0 }, fail: { absolute: 1, relative: 0.1 } },
    damage: { warn: { relative: 0.01 }, fail: { relative: 0.1 } },
    threat: { warn: { absolute: 0.01, relative: 0.01 }, fail: { absolute: 1, relative: 0.1 } },
    gold: { warn: { absolute: 0.5, relative: 0.01 }, fail: { absolute: 10, relative: 0.1 } },
    waves: { warn: { absolute: 0 }, fail: { absolute: 1 } },
    count: { warn: { absolute: 0, relative: 0.02 }, fail: { relative: 0.25 } },
    peak: { warn: { absolute: 0 }, fail: { absolute: 2, relative: 0.25 } },
  },
};
export const DEFAULT_TOLERANCE: ToleranceSpec = { warn: { relative: 0.02 }, fail: { relative: 0.25 } };
/** Relations (a / b of two scenarios): the ratio's own drift, and a flip of which side is better always warns. */
export const DEFAULT_RELATION_TOLERANCE: ToleranceSpec = { warn: { relative: 0.05 }, fail: { relative: 0.3 } };

/** The tolerance of one figure of one scenario. */
export function toleranceFor(scenario: string, def: FigureDef, file?: TolerancesFile | null): ToleranceSpec {
  return file?.byScenario?.[scenario]?.[def.key]
    ?? def.tolerance
    ?? file?.byFigure?.[def.key]
    ?? DEFAULT_TOLERANCES.byFigure[def.key]
    ?? (def.unit ? file?.byUnit?.[def.unit] ?? DEFAULT_TOLERANCES.byUnit[def.unit] : undefined)
    ?? DEFAULT_TOLERANCE;
}

/** The figures of one suite entry for a result: the standard ones, each tower's damage when there are two or more
 *  towers placed by the scenario, and the entry's extras. */
export function figureDefs(entry: Pick<SuiteEntry, 'extra'>, result: RunResult | null): FigureDef[] {
  const towers = result ? result.towers.filter((t) => t.index >= 0) : [];
  const perTower: FigureDef[] = towers.length > 1
    ? towers.map((t) => ({ key: `tower${t.index}.dealt`, label: `tower ${t.index} (${t.key}) damage`, path: `towers.@${t.index}.dealt`, unit: 'damage', higherIsBetter: true }))
    : [];
  return [...STANDARD_FIGURES, ...perTower, ...(entry.extra ?? [])];
}

/** Reads one dotted path of a result. `towers.@3` is the tower placed as the scenario's fourth (index 3);
 *  booleans read as 1 or 0. Missing kinds under telemetry.elements and telemetry.enemies read as 0 (they did
 *  nothing, so the telemetry left them out); any other missing step is null. */
export function readFigure(result: RunResult, path: string): number | null {
  const parts = path.split('.');
  let v: unknown = result;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (v === null || v === undefined) return zeroable(parts, i) ? 0 : null;
    if (p.startsWith('@') && Array.isArray(v)) { v = (v as { index?: number }[]).find((t) => t.index === Number(p.slice(1))); continue; }
    v = (v as Record<string, unknown>)[p];
  }
  if (v === undefined || v === null) return zeroable(parts, parts.length) ? 0 : null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function zeroable(parts: string[], failedAt: number): boolean {
  // telemetry.elements.<id> or telemetry.enemies.<id> absent: that kind did nothing; a reason absent from
  // telemetry.damage.lost.dropped: nothing was dropped for it
  if (parts[0] !== 'telemetry') return false;
  if ((parts[1] === 'elements' || parts[1] === 'enemies') && failedAt <= 3) return true;
  return parts[1] === 'damage' && parts[2] === 'lost' && parts[3] === 'dropped' && failedAt === 5;
}

/** Every figure of one result. */
export function readFigures(result: RunResult, defs: readonly FigureDef[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const d of defs) out[d.key] = readFigure(result, d.path);
  return out;
}

/** The mean of each figure over results (null when missing everywhere; a missing seed counts as nothing). */
export function meanFigures(perSeed: readonly Record<string, number | null>[], keys: readonly string[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const k of keys) {
    const xs = perSeed.map((f) => f[k]).filter((x): x is number => typeof x === 'number');
    out[k] = xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
  }
  return out;
}

/** Rounds to 9 significant digits so that stored means do not carry float noise into a file. */
export function round(x: number): number {
  return x === 0 || !Number.isFinite(x) ? x : Number(x.toPrecision(9));
}

const near = (a: number, b: number, rel = 1e-6, abs = 1e-6) => Math.abs(a - b) <= Math.max(abs, rel * Math.max(Math.abs(a), Math.abs(b)));

/** The functional invariants of one result (exact class): each a row that passes or FAILS, never warns. */
export function invariants(result: RunResult, opts: { noDrops: boolean }): CompareRow[] {
  const id = result.scenario.id;
  const rows: CompareRow[] = [];
  const row = (figure: string, label: string, ok: boolean, now: number | string | null, expect: number | string | null, note: string): void => {
    rows.push({ scenario: id, figure: `${figure}@${result.seed}`, label: `${label} (seed ${result.seed})`, class: 'exact', baseline: expect, now, change: null, relChange: null, verdict: ok ? 'pass' : 'fail', note });
  };
  const o = result.outcome;
  const th = o.threat;
  const thSum = th.eliminated + th.escaped + th.remaining;
  row('threatAddsUp', 'threat adds up', near(th.introduced, thSum), round(thSum), round(th.introduced),
    'threat introduced must equal eliminated + escaped + remaining');
  const en = o.enemies;
  row('enemiesAddUp', 'enemies add up', en.remaining >= 0 && (!o.cleared || en.remaining === 0) && en.introduced === en.eliminated + en.escaped + en.remaining,
    en.eliminated + en.escaped + en.remaining, en.introduced, 'bodies introduced must equal eliminated + escaped + remaining, none left when cleared');
  const t = result.telemetry;
  if (t) {
    row('threatImbalance', 'telemetry threat imbalance is 0', near(t.threat.imbalance, 0, 0, 1e-6 * Math.max(1, t.threat.introduced)), round(t.threat.imbalance), 0, "ENGINE's threat accounting: introduced - eliminated - escaped - remaining");
    const d = t.damage.total;
    const left = d.raw + d.critExtra + d.vulnExtra - d.protected;
    const right = d.shieldRaw + d.armour + d.health + d.overkill;
    row('damageAddsUp', 'damage adds up', near(left, right, 1e-6, 1e-3), round(right), round(left), 'raw + crit + extra taken - protected = shield + armour + health + overkill');
    row('dealtMatches', 'telemetry damage equals the fight\'s', near(d.effective, o.dealt, 1e-6, 1e-3), round(d.effective), round(o.dealt), 'effective damage (shield + health) equals FightStats.dealt');
    const ec = t.economy;
    row('goldAddsUp', 'gold adds up', near(ec.initial + ec.earned.total, ec.spent.total + ec.remaining, 1e-9, 1e-6), round(ec.spent.total + ec.remaining), round(ec.initial + ec.earned.total), 'gold at the start + earned = spent + left');
  }
  if (opts.noDrops) row('noDrops', 'nothing dropped', o.dropped === 0, o.dropped, 0, 'no loop guard or budget may drop an effect in this scenario');
  return rows;
}

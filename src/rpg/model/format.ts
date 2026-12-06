// Printing numbers for the tower RPG's screens. Pure.
import type { StatDef } from '../contract';

/** Units printed with a space before them: words ('s', 'tiles'); symbols ('%', 'x', '/s') stick to the number. */
function unitText(unit: string | undefined): string {
  if (!unit) return '';
  return /^[a-z]/i.test(unit) && unit !== 'x' ? ` ${unit}` : unit;
}

/** A number with at most `digits` decimals, trailing zeros dropped, thousands grouped: 11.5, 10, 1,250. */
export function formatNumber(value: number, digits = 0): string {
  let s = Math.abs(value).toFixed(digits);
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  const [int, frac] = s.split('.');
  const grouped = int.length > 3 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : int;
  const out = frac ? `${grouped}.${frac}` : grouped;
  return value < 0 && out !== '0' ? `-${out}` : out;
}

/** A stat's value with its digits and unit: "11.5/s", "5%", "2x", "1.5 s", "480". */
export function formatStat(def: StatDef, value: number): string {
  return formatNumber(value, def.digits ?? 0) + unitText(def.unit);
}

const ABSOLUTE_UNITS = new Set(['%', 'x', 's']);

/** The change from `before` to `after` as a player reads it, "" when the printed value does not change.
 *  Absolute ("+4%", "+0.5x", "-0.5 s", "+2") for percentages, multipliers, durations, values that start at 0 and
 *  small counts; relative ("+15%") for everything else (damage, fire rate, range, dps, large numbers). */
export function deltaText(def: StatDef, before: number, after: number, core: boolean): string {
  if (formatStat(def, before) === formatStat(def, after)) return '';
  const diff = after - before;
  const sign = diff > 0 ? '+' : '-';
  const smallCount = !core && !def.unit && (def.digits ?? 0) === 0 && Math.abs(before) < 10;
  if (ABSOLUTE_UNITS.has(def.unit ?? '') || before === 0 || smallCount) {
    let digits = def.digits ?? 0;
    let text = formatNumber(Math.abs(diff), digits);
    while (text === '0' && digits < 3) text = formatNumber(Math.abs(diff), ++digits);
    return sign + text + unitText(def.unit);
  }
  const pct = Math.abs((after / before - 1) * 100);
  return `${sign}${formatNumber(pct, pct >= 10 ? 0 : 1)}%`;
}

/**
 * Tolerance checks for regression (owner's brief section 23: balance regressions use configurable tolerance
 * ranges and may warn rather than fail).
 */
import type { Tolerance, ToleranceCheck, ToleranceOptions } from './types';

function limit(t: Tolerance, baseline: number, where: string): number {
  const a = t.absolute ?? 0;
  const r = t.relative ?? 0;
  if (!(a >= 0) || !(r >= 0)) throw new RangeError(`${where}: tolerances must be 0 or more`);
  return Math.max(a, r * Math.abs(baseline));
}

function fmt(x: number): string {
  return Number.isInteger(x) ? String(x) : x.toPrecision(4);
}

/**
 * A value against its baseline. Each limit is max(absolute, relative * |baseline|). A change beyond the fail
 * limit is `fail`, beyond the warn limit `warn`, otherwise `pass`. `direction` says which way of change is a
 * problem (a change the other way always passes). A non-finite value or baseline fails. Assumes one exact value
 * (a deterministic run, or a mean the caller already trusts); for noisy samples, compare with `compare` first.
 */
export function checkTolerance(value: number, baseline: number, options: ToleranceOptions = {}): ToleranceCheck {
  const direction = options.direction ?? 'both';
  if (!Number.isFinite(value) || !Number.isFinite(baseline)) {
    return { status: 'fail', value, baseline, difference: NaN, relativeDifference: null, warnLimit: 0, failLimit: null, reason: `not a finite number: value ${value}, baseline ${baseline}` };
  }
  const difference = value - baseline;
  const relativeDifference = baseline === 0 ? null : difference / Math.abs(baseline);
  const warnLimit = limit(options.warn ?? {}, baseline, 'checkTolerance');
  const failLimit = options.fail ? limit(options.fail, baseline, 'checkTolerance') : null;
  if (failLimit !== null && failLimit < warnLimit) throw new RangeError('checkTolerance: the fail limit is smaller than the warn limit');
  const bad = direction === 'both' ? Math.abs(difference) : direction === 'increase' ? Math.max(difference, 0) : Math.max(-difference, 0);
  const change = `${fmt(value)} against baseline ${fmt(baseline)} (${difference >= 0 ? '+' : ''}${fmt(difference)}${relativeDifference === null ? '' : `, ${difference >= 0 ? '+' : ''}${fmt(Math.round(relativeDifference * 1000) / 10)}%`})`;
  let status: ToleranceCheck['status'] = 'pass';
  let reason: string;
  if (failLimit !== null && bad > failLimit) {
    status = 'fail';
    reason = `${change} is beyond the fail limit ${fmt(failLimit)}`;
  } else if (bad > warnLimit) {
    status = 'warn';
    reason = `${change} is beyond the warn limit ${fmt(warnLimit)}`;
  } else {
    reason = bad === 0 && difference !== 0 ? `${change}: a change in the harmless direction` : `${change} is within the warn limit ${fmt(warnLimit)}`;
  }
  return { status, value, baseline, difference, relativeDifference, warnLimit, failLimit, reason };
}

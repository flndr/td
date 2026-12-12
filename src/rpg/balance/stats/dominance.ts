/**
 * Dominance between builds over several scenarios. A dominates B when A is at least as good as B in every
 * scenario and better in at least one, where "better" means by more than the tolerance. Builds nobody dominates
 * form the front (the Pareto set). Section 18.2: "skill branches that are strictly dominated by other branches".
 *
 * Assumes each score is one number per scenario that is already trustworthy (a mean over seeds, or an exact
 * value). To account for noise, set `tolerance` to about the size of the noise (for example the half width of
 * the confidence interval of the difference).
 */
import type { DominanceFront, DominanceOptions, DominanceResult, DominatedBranch, Scored } from './types';

function better(a: number, b: number, i: number, options: DominanceOptions): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new RangeError(`dominance: score ${i} is not a finite number (${a}, ${b})`);
  const hib = options.higherIsBetter ?? true;
  const up = typeof hib === 'boolean' ? hib : (hib[i] ?? true);
  const tol = Math.max(options.tolerance ?? 0, (options.relativeTolerance ?? 0) * Math.max(Math.abs(a), Math.abs(b)));
  const d = up ? a - b : b - a;
  return d > tol ? 1 : d < -tol ? -1 : 0;
}

/** Compare two score lists scenario by scenario: `a` (A dominates), `b`, `equal` (within tolerance everywhere) or `neither` (a trade-off). */
export function dominance(a: readonly number[], b: readonly number[], options: DominanceOptions = {}): DominanceResult {
  if (a.length !== b.length) throw new RangeError(`dominance: ${a.length} and ${b.length} scores; the scenarios must be the same`);
  let aWins = false;
  let bWins = false;
  for (let i = 0; i < a.length; i++) {
    const c = better(a[i], b[i], i, options);
    if (c > 0) aWins = true;
    else if (c < 0) bWins = true;
  }
  return aWins && !bWins ? 'a' : bWins && !aWins ? 'b' : aWins ? 'neither' : 'equal';
}

/** True when A dominates B (at least as good everywhere, better somewhere, beyond the tolerance). */
export function dominates(a: readonly number[], b: readonly number[], options: DominanceOptions = {}): boolean {
  return dominance(a, b, options) === 'a';
}

/** The builds nobody dominates (in input order), and for every other build the builds that dominate it. */
export function nonDominated(builds: readonly Scored[], options: DominanceOptions = {}): DominanceFront {
  const dominatedBy: Record<string, string[]> = {};
  const front: string[] = [];
  for (const x of builds) {
    const by = builds.filter((y) => y !== x && dominates(y.scores, x.scores, options)).map((y) => y.id);
    if (by.length) dominatedBy[x.id] = by;
    else front.push(x.id);
  }
  return { front, dominatedBy };
}

/**
 * Branches strictly dominated by another branch of the same group (section 18.2): every scenario at least as
 * good, one better, beyond the tolerance. Branches without a group are compared with each other. Returns only
 * the dominated branches, with the margins (smallest and largest advantage of each dominating branch, in the
 * "better" direction).
 */
export function strictlyDominatedBranches(branches: readonly Scored[], options: DominanceOptions = {}): DominatedBranch[] {
  const hib = options.higherIsBetter ?? true;
  const out: DominatedBranch[] = [];
  for (const x of branches) {
    const group = x.group ?? null;
    const rivals = branches.filter((y) => y !== x && (y.group ?? null) === group);
    const by = rivals.filter((y) => dominates(y.scores, x.scores, options));
    if (!by.length) continue;
    const margins: Record<string, { min: number; max: number }> = {};
    for (const y of by) {
      const m = y.scores.map((s, i) => ((typeof hib === 'boolean' ? hib : (hib[i] ?? true)) ? s - x.scores[i] : x.scores[i] - s));
      margins[y.id] = { min: Math.min(...m), max: Math.max(...m) };
    }
    out.push({ id: x.id, group, dominatedBy: by.map((y) => y.id), margins });
  }
  return out;
}

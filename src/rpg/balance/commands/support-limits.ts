// `balance support-limits`: the copies curve and the control check of 18.1 (owner: SUPPORT).
import { ArgError, parseArgs } from '../io/args';
import { engineHash } from '../io/engine';
import { runScenario } from '../run/run';
import type { BalanceCommand, RunResult } from '../run/types';
import {
  COMPOSITIONS, createStallObserver, isMetric, LIMIT_CASES, MAX_COPIES, METRIC_IDS, OBSERVE_TICKS, planLimits, SUPPORT_CASES, supportCase, composition, type MetricId, type StallSummary,
} from '../bench/support';
import { COMMON, COMMON_USAGE, deliver, pick, runJobs, settingsOf } from './_support';

const SPEC = { ...COMMON, case: 'list', enemies: 'list', metric: 'list' } as const;

export const command: BalanceCommand = {
  name: 'support-limits',
  summary: 'The two support dangers of 18.1: the curve of a 1st, 2nd and 3rd copy of a support tower, and enemies that never progress.',
  usage: `bun scripts/balance.ts support-limits [options]

For each support case, runs its defence with 0 to ${MAX_COPIES} copies of the support tower on the same seeds and
prints the curve: what each copy adds, and whether a later copy adds clearly more than the one before it
(increasing returns, the sign of multiplicative synergy). Then runs the defence with 0, 1 and ${MAX_COPIES} copies again
with a read-only observer that follows every enemy's distance along the lane every 0.1 s, and prints the longest
time any enemy went without progress (permanent immobilisation would show as stalls as long as the run).
Writes balance/out/bench/support.limits/<id>.json.

  --case=id[,id]|all   stored cases (${SUPPORT_CASES.map((c) => c.id).join(', ')}; default ${LIMIT_CASES.join(', ')})
  --enemies=id[,id]    enemy compositions (${COMPOSITIONS.map((c) => c.id).join(', ')}; default each case's own,
                       only the first with --quick)
  --metric=id[,id]     figures of the curve (${METRIC_IDS.join(', ')}; default threat,walked)
${COMMON_USAGE}

Examples:
  nice -n 15 bun scripts/balance.ts support-limits --quick
  bun scripts/balance.ts support-limits --case=frost --enemies=fast --metric=threat,walked,time --seeds=12
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`unexpected '${positional[0]}'`);
    const settings = settingsOf(flags, 'support-limits', args);
    for (const m of flags.metric ?? []) if (!isMetric(m)) throw new ArgError(`--metric: ${METRIC_IDS.join(', ')} (got ${m})`);
    let cases = pick(SUPPORT_CASES, flags.case ?? [...LIMIT_CASES], 'case', supportCase);
    for (const id of flags.enemies ?? []) composition(id);
    if (flags.quick && !flags.enemies) cases = cases.map((c) => ({ ...c, compositions: c.compositions.slice(0, 1) }));
    const custom = flags.case || flags.enemies || flags.metric || flags.seeds || flags.seed !== undefined || flags.config || flags.lane || flags.time;
    const plan = planLimits({ ...settings, cases, compositions: flags.enemies, metrics: flags.metric as MetricId[] | undefined, id: custom ? undefined : flags.quick ? 'quick' : 'full' });
    const run = await runJobs(plan.jobs, flags);
    // The control check: the same scenarios, one after the other in this process, with the observer. The observer only
    // reads the fight, so each result must hash the same as the batch's run of that scenario and seed.
    const t0 = performance.now();
    const engine = engineHash();
    const byKey = new Map(run.results.map((r) => [`${r.scenario.hash}#${r.seed}`, r]));
    const observed: { result: RunResult; stall: StallSummary }[] = [];
    for (const job of plan.observed) {
      const ob = createStallObserver();
      const result = runScenario(job.scenario, { seed: job.seed, config: job.config, detail: 'full', engine, observe: ob.observe, everyTicks: OBSERVE_TICKS });
      const same = byKey.get(`${result.scenario.hash}#${result.seed}`);
      if (same && same.hash !== result.hash) throw new Error(`the observer changed a run: ${result.scenario.id} seed ${result.seed} hashes ${result.hash}, the batch's ${same.hash}`);
      observed.push({ result, stall: ob.summary() });
    }
    return deliver(plan.finish(run.results, observed), flags, { ms: run.ms + performance.now() - t0, cached: run.cached });
  },
};

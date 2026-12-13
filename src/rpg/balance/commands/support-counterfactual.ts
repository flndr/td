// `balance support-counterfactual`: what a support tower adds, with and without its effects (owner: SUPPORT).
import { ArgError, parseArgs } from '../io/args';
import type { BalanceCommand } from '../run/types';
import { COMPOSITIONS, LEVEL, planCounterfactual, SUPPORT_CASES, supportCase, composition, type SupportCase } from '../bench/support';
import { COMMON, COMMON_USAGE, deliver, pick, runJobs, settingsOf } from './_support';

const SPEC = { ...COMMON, case: 'list', support: 'string', with: 'list', mute: 'list', level: 'integer', enemies: 'list' } as const;

export const command: BalanceCommand = {
  name: 'support-counterfactual',
  summary: 'What a support tower adds: the same defence with and without its element effects, paired over seeds (11, A against B).',
  usage: `bun scripts/balance.ts support-counterfactual [options]

Runs each support case twice on the same seeds: the whole defence, and the same defence with the support tower's
element (or named mechanics) switched off by the engine's mute (same build, sheet, cost and plain attack). Prints
the marginal contribution (threat eliminated, escaped, gate lost, time, tiles walked; whole minus switched off, with
STATS' interval and verdict) and the measurements of the owner's brief 11.1 to 11.4 for Frost, Gravity, Corrosion and
Radiation. Writes balance/out/bench/support.counterfactual/<id>.json.

  --case=id[,id]|all   stored cases (${SUPPORT_CASES.map((c) => c.id).join(', ')}; default all)
  --support=<build>    or a case of your own: the support tower's build key
  --with=<build>[,..]  its surrounding towers (default: the stored railgun and cannon)
  --mute=element|<mechanic id>[,..]   what is switched off (default element)
  --level=N            level of every tower of your own case (default ${LEVEL})
  --enemies=id[,id]    enemy compositions (${COMPOSITIONS.map((c) => c.id).join(', ')}; default each case's own,
                       only the first with --quick)
${COMMON_USAGE}

Examples:
  nice -n 15 bun scripts/balance.ts support-counterfactual --quick
  bun scripts/balance.ts support-counterfactual --case=frost --enemies=fast,mixed --seeds=12
  bun scripts/balance.ts support-counterfactual --support=arc/spec/chain/el:electricity:chain-reaction --with=beam/spec/focus --enemies=shielded --quick
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`unexpected '${positional[0]}'`);
    const settings = settingsOf(flags, 'support-counterfactual', args);
    let cases: SupportCase[];
    if (flags.support) {
      if (flags.case) throw new ArgError('--case and --support do not go together');
      const level = flags.level ?? LEVEL;
      const el = /(?:^|\/)el:([a-z]+)/.exec(flags.support)?.[1] ?? null;
      cases = [{
        id: 'custom', label: flags.support, element: el as SupportCase['element'], support: { build: flags.support, level }, mute: flags.mute ?? ['element'],
        partners: (flags.with ?? ['railgun/spec/velocity', 'cannon/spec/heavy']).map((build) => ({ build, level })), compositions: flags.enemies ?? ['mixed'],
      }];
    } else {
      cases = pick(SUPPORT_CASES, flags.case, 'case', supportCase);
      if (flags.mute) cases = cases.map((c) => ({ ...c, mute: flags.mute! }));
    }
    for (const id of flags.enemies ?? []) composition(id);
    if (flags.quick && !flags.enemies) cases = cases.map((c) => ({ ...c, compositions: c.compositions.slice(0, 1) }));
    const tag = flags.support ? 'custom' : flags.quick ? 'quick' : 'full';
    const plan = planCounterfactual({ ...settings, cases, compositions: flags.enemies, id: flags.case || flags.enemies || flags.mute || flags.support || flags.seeds || flags.seed !== undefined || flags.config || flags.lane || flags.time ? undefined : tag });
    const run = await runJobs(plan.jobs, flags);
    return deliver(plan.finish(run.results), flags, run);
  },
};

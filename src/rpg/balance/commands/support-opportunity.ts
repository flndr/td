// `balance support-opportunity`: the support tower against another tower on its pad (owner: SUPPORT).
import { ArgError, parseArgs } from '../io/args';
import type { BalanceCommand } from '../run/types';
import { COMPOSITIONS, LEVEL, planOpportunity, SUPPORT_CASES, supportCase, composition, type SupportCase } from '../bench/support';
import { COMMON, COMMON_USAGE, deliver, pick, runJobs, settingsOf } from './_support';

const SPEC = { ...COMMON, case: 'list', support: 'string', with: 'list', alt: 'list', level: 'integer', enemies: 'list' } as const;

export const command: BalanceCommand = {
  name: 'support-opportunity',
  summary: 'What choosing a support tower costs or gains: the same pad and level given to a direct-damage tower instead (11, A against C).',
  usage: `bun scripts/balance.ts support-opportunity [options]

Runs each support case with the support tower on its pad, then with another tower on the same pad at the same
level (the rest of the defence and the seeds unchanged), and prints support minus alternative in threat
eliminated, escaped, gate lost, time and tiles walked, with STATS' interval and verdict, beside each tower's
investment amount by amount (gold, weapon points, element points, level). Default alternatives: the same tower
without its element, and a copy of each surrounding tower. Writes balance/out/bench/support.opportunity/<id>.json.

  --case=id[,id]|all   stored cases (${SUPPORT_CASES.map((c) => c.id).join(', ')}; default all)
  --alt=<build>[,..]   the alternatives for every case instead of the default ones
  --support=<build>    or a case of your own, with --with=<build>[,..] (its surrounding towers) and --level=N
                       (default ${LEVEL})
  --enemies=id[,id]    enemy compositions (${COMPOSITIONS.map((c) => c.id).join(', ')}; default each case's own,
                       only the first with --quick)
${COMMON_USAGE}

Examples:
  nice -n 15 bun scripts/balance.ts support-opportunity --quick
  bun scripts/balance.ts support-opportunity --case=gravity --alt=cannon/spec/cluster,missile/spec/swarm --enemies=crowd
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`unexpected '${positional[0]}'`);
    const settings = settingsOf(flags, 'support-opportunity', args);
    let cases: SupportCase[];
    if (flags.support) {
      if (flags.case) throw new ArgError('--case and --support do not go together');
      const level = flags.level ?? LEVEL;
      const el = /(?:^|\/)el:([a-z]+)/.exec(flags.support)?.[1] ?? null;
      cases = [{
        id: 'custom', label: flags.support, element: el as SupportCase['element'], support: { build: flags.support, level }, mute: ['element'],
        partners: (flags.with ?? ['railgun/spec/velocity', 'cannon/spec/heavy']).map((build) => ({ build, level })), compositions: flags.enemies ?? ['mixed'],
      }];
    } else cases = pick(SUPPORT_CASES, flags.case, 'case', supportCase);
    for (const id of flags.enemies ?? []) composition(id);
    if (flags.quick && !flags.enemies) cases = cases.map((c) => ({ ...c, compositions: c.compositions.slice(0, 1) }));
    const custom = flags.case || flags.alt || flags.support || flags.enemies || flags.seeds || flags.seed !== undefined || flags.config || flags.lane || flags.time;
    const plan = planOpportunity({ ...settings, cases, compositions: flags.enemies, alternatives: flags.alt, id: custom ? undefined : flags.quick ? 'quick' : 'full' });
    const run = await runJobs(plan.jobs, flags);
    return deliver(plan.finish(run.results), flags, run);
  },
};

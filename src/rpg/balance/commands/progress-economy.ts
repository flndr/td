// `balance progress-economy`: gold and experience over the waves for each policy, unlocks, surplus and shortage,
// reward inflation, and buying a further tower against training (owner: PROGRESS; concept/docs/balance/PROGRESS.md).
import type { BalanceCommand, RunResult } from '../run/types';
import { ArgError } from '../io/args';
import { progressEconomy } from '../progress/economy';
import { batchRunner, COMMON_FLAGS, COMMON_USAGE, commonOf, emit, gamePlayer, parseArgs, policiesOf, wavesOf } from './_progress';

const SPEC = { ...COMMON_FLAGS, to: 'integer', 'buy-waves': 'numbers', span: 'integer', runs: 'boolean' } as const;

export const command: BalanceCommand = {
  name: 'progress-economy',
  summary: 'Gold and experience over the waves per policy: unlocks, surplus and shortage, inflation, buy or train.',
  usage: `bun scripts/balance.ts progress-economy [options]

From each policy's recorded games (cached; the same games as progress-game): gold earned, in hand and the price of
one more tower over the waves; the first wave a second weapon, a form, an element, an element keystone, a synergy,
level 30 and 40 were reached, beside the wave their level was affordable from the measured income; how often a
policy was short of a tower and how much it never spent; reward inflation over blocks of ten waves; the spread of
experience over the towers; and, on campaign waves, a further tower against the same gold put into training.

  --to=N            the games' last wave (default 100)
  --buy-waves=a,b   waves where buying is set against training (default: quick 20,40; full 10,20,...,90)
  --span=N          waves run from each buy wave (default 5)
  --runs            also print every buy-or-train run's result hash
${COMMON_USAGE}

Examples:
  bun scripts/balance.ts progress-economy --quick
  bun scripts/balance.ts progress-economy --policies=economy,generalist --seeds=3 --buy-waves=30,60
  nice -n 15 bun scripts/balance.ts progress-economy --jobs=2       # the full setting: 8 policies, seeds 1 to 5
`,
  async run(args) {
    const { flags } = parseArgs(args, SPEC);
    const t0 = performance.now();
    const c = commonOf(flags, 'progress-economy', args, [1], [1, 2, 3, 4, 5]);
    const policies = policiesOf(flags, c.quick);
    const toWave = flags.to ?? 100;
    if (toWave < 1 || toWave > 100) throw new ArgError('--to: 1 to 100');
    const buyWaves = wavesOf(flags['buy-waves'], c.quick ? [20, 40] : [10, 20, 30, 40, 50, 60, 70, 80, 90]).filter((w) => w <= toWave);
    const games = await gamePlayer(c, policies.flatMap((policy) => c.seeds.map((seed) => ({ policy, seed, toWave }))));
    const all: RunResult[] = [];
    const runner = batchRunner(c);
    const r = await progressEconomy({ ...c, policies, toWave, buyWaves, span: flags.span }, games, async (jobs) => { const x = await runner(jobs); all.push(...x); return x; });
    r.meta = { ms: performance.now() - t0, jobs: c.jobs };
    if (flags.runs) for (const x of all) console.log(`${x.scenario.id} seed ${x.seed}: result ${x.hash}, state ${x.stateHash}`);
    return emit(r, c);
  },
};

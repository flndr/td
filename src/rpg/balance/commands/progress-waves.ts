// `balance progress-waves`: each campaign wave against the boards the policies had built by that wave, and the
// sensitivities to placement, targeting and element choice (owner: PROGRESS; concept/docs/balance/PROGRESS.md).
import { ArgError } from '../io/args';
import type { BalanceCommand } from '../run/types';
import { VARIANTS, type Variant } from '../progress/board';
import { progressWaves } from '../progress/waves';
import { batchRunner, COMMON_FLAGS, COMMON_USAGE, commonOf, emit, gamePlayer, parseArgs, policiesOf, wavesOf } from './_progress';
import type { RunResult } from '../run/types';

const SPEC = { ...COMMON_FLAGS, waves: 'numbers', variants: 'list', every: 'integer', runs: 'boolean' } as const;

export const command: BalanceCommand = {
  name: 'progress-waves',
  summary: 'Each campaign wave against the boards the policies had built by then: difficulty curve, steps, sensitivities.',
  usage: `bun scripts/balance.ts progress-waves [options]

Plays each policy's game (cached), saves the board it had when it sent each wave, and runs every chosen wave alone
against every such board, from a full gate held at full. Prints the difficulty curve (threat eliminated, escapes,
gate lost, lane walked, reward, investment, the wave's kind and the step from the previous wave), the same by
policy and by the brief's wave kind, and the sensitivities to placement, targeting and element choice (paired
differences against the board as built). Every number is measured or derived from measured numbers.

  --waves=a..b,c    campaign waves (default: quick 5,9,12,19,25,31,35,40; full 1..100)
  --variants=a,b    sensitivity variants (${VARIANTS.filter((v) => v !== 'base').join(', ')}), or none (default all)
  --every=N         run the variants on every N-th measured wave only (default: quick 1, full 5)
  --runs            also print every run's result hash
${COMMON_USAGE}

Examples:
  bun scripts/balance.ts progress-waves --quick
  bun scripts/balance.ts progress-waves --waves=35..45 --policies=specialist,swarm --seeds=3
  nice -n 15 bun scripts/balance.ts progress-waves --jobs=2          # the full setting
`,
  async run(args) {
    const { flags } = parseArgs(args, SPEC);
    const t0 = performance.now();
    const c = commonOf(flags, 'progress-waves', args, [1], [1, 2, 3]);
    const policies = policiesOf(flags, c.quick);
    const waves = wavesOf(flags.waves, c.quick ? [5, 9, 12, 19, 25, 31, 35, 40] : Array.from({ length: 100 }, (_, i) => i + 1));
    const vlist = flags.variants ?? [...VARIANTS];
    const variants = (vlist.includes('none') ? [] : vlist) as Variant[];
    for (const v of variants) if (!(VARIANTS as readonly string[]).includes(v)) throw new ArgError(`--variants: no variant '${v}' (${VARIANTS.join(', ')}, none)`);
    const every = flags.every ?? (c.quick || flags.waves ? 1 : 5);
    const sensitivityWaves = waves.filter((_, i) => (i + 1) % every === 0 || every === 1);
    const toWave = 100; // one recorded game per policy and seed, shared with progress-game and progress-economy
    const games = await gamePlayer(c, policies.flatMap((policy) => c.seeds.map((seed) => ({ policy, seed, toWave }))));
    const all: RunResult[] = [];
    const runner = batchRunner(c);
    const r = await progressWaves({ ...c, waves, policies, variants, sensitivityWaves, toWave }, games, async (jobs) => { const x = await runner(jobs); all.push(...x); return x; });
    r.meta = { ms: performance.now() - t0, jobs: c.jobs };
    if (flags.runs) for (const x of all) console.log(`${x.scenario.id} seed ${x.seed}: result ${x.hash}, state ${x.stateHash}`);
    return emit(r, c);
  },
};

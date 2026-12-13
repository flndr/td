// `balance progress-game`: full games by every policy over several seeds (owner: PROGRESS;
// concept/docs/balance/PROGRESS.md).
import type { BalanceCommand } from '../run/types';
import { ArgError } from '../io/args';
import { progressGame } from '../progress/game';
import { COMMON_FLAGS, COMMON_USAGE, commonOf, emit, gamePlayer, parseArgs, policiesOf } from './_progress';

const SPEC = { ...COMMON_FLAGS, to: 'integer', baseline: 'string' } as const;

export const command: BalanceCommand = {
  name: 'progress-game',
  summary: 'Full games by every policy over several seeds: how far, the first leak, gate, towers, gold, experience.',
  usage: `bun scripts/balance.ts progress-game [options]

Plays each policy's game on each seed (RUNNER's game mode; recorded games are cached in balance/out/progress/games)
and prints, per policy over the seeds: games won, wave reached, first leak, the lowest gate and where, the end gate,
leaks, towers and levels, gold earned, spent on towers and on training, gold never spent, and the experience held by
the top tower; the waves where the game came closest to being lost; the gate and the towers over the waves; and
each policy against a baseline policy, paired by seed (STATS). Every number is measured or derived.

  --to=N            play waves 1 to N (default 100: the whole campaign)
  --baseline=id     the policy the others are compared with (default reference when measured, else the first)
${COMMON_USAGE}

Examples:
  bun scripts/balance.ts progress-game --quick
  bun scripts/balance.ts progress-game --policies=economy,specialist --seeds=5
  nice -n 15 bun scripts/balance.ts progress-game --jobs=2          # the full setting: 8 policies, seeds 1 to 5
`,
  async run(args) {
    const { flags } = parseArgs(args, SPEC);
    const t0 = performance.now();
    const c = commonOf(flags, 'progress-game', args, [1], [1, 2, 3, 4, 5]);
    const policies = policiesOf(flags, c.quick);
    const toWave = flags.to ?? 100;
    if (toWave < 1 || toWave > 100) throw new ArgError('--to: 1 to 100');
    if (flags.baseline && !policies.includes(flags.baseline)) throw new ArgError(`--baseline: '${flags.baseline}' is not among --policies`);
    const games = await gamePlayer(c, policies.flatMap((policy) => c.seeds.map((seed) => ({ policy, seed, toWave }))));
    const r = await progressGame({ ...c, policies, toWave, baseline: flags.baseline }, games);
    r.meta = { ms: performance.now() - t0, jobs: c.jobs };
    return emit(r, c);
  },
};

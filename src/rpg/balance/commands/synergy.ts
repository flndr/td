// `balance synergy`: the interaction value of 11.5 for pairs of towers or element effects (owner: SUPPORT).
import { ArgError, parseArgs } from '../io/args';
import { table } from '../io/table';
import type { BalanceCommand } from '../run/types';
import {
  COMPOSITIONS, LEVEL, METRIC_IDS, SYNERGY_BASE, WATCHED_PAIRS, composition, describeAddition, isMetric, parseAddition, planSynergy, watchedPair, type SynergyPair,
} from '../bench/support';
import { COMMON, COMMON_USAGE, deliver, pick, runJobs, settingsOf } from './_support';

const SPEC = { ...COMMON, pair: 'list', a: 'string', c: 'string', base: 'list', level: 'integer', enemies: 'list', metric: 'string', list: 'boolean' } as const;

export const command: BalanceCommand = {
  name: 'synergy',
  summary: 'Interaction value of 11.5 for pairs of towers or element effects over a fixed baseline, by enemy mix and seed.',
  usage: `bun scripts/balance.ts synergy [options]

For each pair (A, C) over a baseline defence B, runs B, B+A, B+C and B+A+C on the same seeds and prints
P(B+A+C) - P(B+A) - P(B+C) + P(B) with its 95% interval and STATS' verdict: synergy, interference or unclear.
Writes balance/out/bench/support.synergy/<id>.json.

  --pair=id[,id]|all   watched pairs (default all): ${WATCHED_PAIRS.map((p) => p.id).join(', ')}
  --list               list the watched pairs and the enemy compositions, run nothing
  --a=<addition> --c=<addition>   a pair of your own; an addition is a build key (a tower on its own pad),
                       unmute:<i> (the element of baseline tower i, muted in B, switched on), or none
  --base=<build>[,..]  the baseline for your own pair (default: ${SYNERGY_BASE.map((t) => t.build).join(', ')})
  --level=N            level of every tower of your own pair (default ${LEVEL})
  --enemies=id[,id]    enemy compositions (${COMPOSITIONS.map((c) => c.id).join(', ')}; default each pair's own, only the
                       first with --quick)
  --metric=${METRIC_IDS.join('|')}   the performance figure (default threat)
${COMMON_USAGE}

Examples:
  nice -n 15 bun scripts/balance.ts synergy --quick
  bun scripts/balance.ts synergy --pair=gravity-area --enemies=crowd,mixed,fast --seeds=12
  bun scripts/balance.ts synergy --a=arc/spec/chain/el:gravity:attraction --c=missile/spec/swarm --base=railgun/spec/velocity --enemies=crowd --quick
  bun scripts/balance.ts synergy --base=railgun/spec/velocity,arc/spec/chain/el:frost:deep-freeze,cannon/spec/cluster/el:fire:scorched-earth --a=unmute:1 --c=unmute:2 --enemies=fast --quick
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`unexpected '${positional[0]}'`);
    if (flags.list) {
      console.log(table(['pair', 'baseline', 'A', 'C', 'enemies'], WATCHED_PAIRS.map((p) => [p.id, p.base.map((t) => t.build).join(', '), describeAddition(p.a, p.base), describeAddition(p.c, p.base), p.compositions.join(', ')])));
      console.log('');
      console.log(table(['composition', 'wave', 'enemies'], COMPOSITIONS.map((c) => [c.id, c.wave, c.groups.map((g) => `${g.count ?? 1}${(g.repeat ?? 1) > 1 ? ` x${g.repeat}` : ''} ${g.enemy}`).join(', ')])));
      return 0;
    }
    const metric = flags.metric ?? 'threat';
    if (!isMetric(metric)) throw new ArgError(`--metric: ${METRIC_IDS.join(', ')} (got ${metric})`);
    const settings = settingsOf(flags, 'synergy', args);
    let pairs: SynergyPair[];
    if (flags.a !== undefined || flags.c !== undefined) {
      if (flags.pair) throw new ArgError('--pair and --a/--c do not go together');
      if (flags.a === undefined || flags.c === undefined) throw new ArgError('a pair of your own needs both --a and --c');
      const level = flags.level ?? LEVEL;
      const base = flags.base ? flags.base.map((build) => ({ build, level })) : SYNERGY_BASE.map((t) => ({ build: t.build, level }));
      pairs = [{ id: 'custom', label: `${flags.a} with ${flags.c}`, base, a: parseAddition(flags.a, level), c: parseAddition(flags.c, level), compositions: flags.enemies ?? ['mixed'] }];
    } else {
      if (flags.base) throw new ArgError('--base goes with --a and --c');
      pairs = pick(WATCHED_PAIRS, flags.pair, 'pair', watchedPair);
    }
    for (const id of flags.enemies ?? []) composition(id);
    if (flags.quick && !flags.enemies) pairs = pairs.map((p) => ({ ...p, compositions: p.compositions.slice(0, 1) }));
    const custom = flags.pair || flags.a !== undefined || flags.enemies || flags.metric || flags.seeds || flags.seed !== undefined || flags.config || flags.lane || flags.time;
    const plan = planSynergy({ ...settings, pairs, compositions: flags.enemies, metric, id: custom ? undefined : flags.quick ? 'quick' : 'full' });
    const run = await runJobs(plan.jobs, flags);
    return deliver(plan.finish(run.results), flags, run);
  },
};

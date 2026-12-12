// `bun scripts/balance.ts policies`: the player policies (owner: POLICIES). Lists them, plays one full game with one
// and prints its summary, and checks a build sequence file.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { getPolicy, policyIds, STORED_SEQUENCES } from '../policy/policies';
import { formatSummary, playGame } from '../policy/play';
import { loadSequence } from '../policy/sequence';
import type { BalanceCommand } from '../run/types';

const USAGE = `policies: the player policies that play full games (concept/docs/balance/POLICIES.md)

  policies                                      list the policies: id, what each does, what it does not
  policies play --policy=<id> [--seed=1] [--max=40] [--json] [--log]
                                                play one game on the game's fight and print its summary:
                                                how far it got, the gold, every tower with its form, second
                                                weapon, element and levels over the waves, the first leak
        --policy=script:<file.json>             play a build sequence file (balance/policies/*.json or any)
        --json                                  the summary as JSON (with --log: every command issued)
  policies check <file.json> [<file.json> ...]  check build sequence files; every problem with its place

Examples:
  bun scripts/balance.ts policies play --policy=specialist --seed=1 --max=40
  bun scripts/balance.ts policies play --policy=script:balance/policies/tall-railgun.json --max=20
  bun scripts/balance.ts policies check balance/policies/reference.json`;

const opt = (args: string[], k: string): string | undefined => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export const command: BalanceCommand = {
  name: 'policies',
  summary: 'List the player policies, play one full game with one (play), check build sequences (check).',
  usage: USAGE,
  run(args: string[]): number {
    if (args.includes('--help')) { console.log(USAGE); return 0; }
    const sub = args.find((a) => !a.startsWith('--'));
    try {
      if (!sub || sub === 'list') {
        for (const id of policyIds()) {
          const p = getPolicy(id);
          console.log(`${id}\n  does:     ${p.description}\n  does not: ${p.doesNot}`);
        }
        console.log(`\nstored build sequences (balance/policies/): ${Object.keys(STORED_SEQUENCES).join(', ')}`);
        return 0;
      }
      if (sub === 'play') {
        const id = opt(args, 'policy');
        if (!id) { console.error('policies play: --policy=<id> is needed (policies lists them)'); return 1; }
        const seed = Number(opt(args, 'seed') ?? '1');
        const max = Number(opt(args, 'max') ?? '40');
        if (!Number.isInteger(seed)) { console.error(`policies play: --seed must be a whole number, not '${opt(args, 'seed')}'`); return 1; }
        if (!Number.isInteger(max) || max < 1) { console.error(`policies play: --max must be a wave number from 1, not '${opt(args, 'max')}'`); return 1; }
        let policyId = id;
        const extra: Record<string, unknown> = {};
        if (id.startsWith('script:') && id.endsWith('.json')) {
          const name = basename(id.slice(7), '.json');
          extra[name] = readJson(id.slice(7));
          policyId = `script:${name}`;
        }
        const summary = playGame(getPolicy(policyId, extra), seed, { maxWave: max, log: args.includes('--log') });
        console.log(args.includes('--json') ? JSON.stringify(summary, null, 1) : formatSummary(summary));
        return summary.stuck.length ? 1 : 0;
      }
      if (sub === 'check') {
        const files = args.filter((a) => !a.startsWith('--') && a !== 'check');
        if (!files.length) { console.error('policies check: name at least one file'); return 1; }
        let bad = 0;
        for (const file of files) {
          const res = loadSequence(readJson(file));
          if (res.ok) console.log(`${file}: valid (${Object.keys(res.sequence.towers).length} towers, ${res.sequence.source.steps.length} steps)`);
          else { bad++; console.log(`${file}: NOT valid`); for (const i of res.issues) console.log(`  ${i.path || '(top)'}: ${i.reason}`); }
        }
        return bad ? 1 : 0;
      }
      console.error(`policies: no sub-command '${sub}' (list, play, check; --help)`);
      return 1;
    } catch (e) {
      console.error(`policies: ${(e as Error).message}`);
      return 1;
    }
  },
};

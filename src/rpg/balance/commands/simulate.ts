// `balance simulate`: one scenario (or every scenario of a file), with one or more seeds and configurations.
import { ArgError, parseArgs, seedsOf } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { writeJson } from '../io/json';
import { userPath, fromRoot } from '../io/paths';
import { describeRun } from '../io/report';
import { findScenario, loadScenarioFile } from '../io/scenarios';
import { planBatch } from '../run/batch';
import type { BalanceCommand, RunResult, TelemetryDetail } from '../run/types';
import { existsSync } from 'node:fs';

const SPEC = { seed: 'integer', seeds: 'numbers', config: 'list', detail: 'string', json: 'boolean', out: 'string', jobs: 'integer', fresh: 'boolean', nice: 'boolean' } as const;

export const command: BalanceCommand = {
  name: 'simulate',
  summary: 'run one scenario (an id or a file) on the game\'s fight: --seed, --seeds, --config, --detail, --json, --out',
  usage: `bun scripts/balance.ts simulate <scenario id | file.json | file.json#id> [options]

Runs one stored scenario (balance/scenarios/**) or every scenario of a file, on the game's own fight, and prints
what happened (measured): the outcome, then a table of the towers.

  --seed=N          the seed (default: the scenario's own, else 1)
  --seeds=N | a,b | a..b
                    several seeds: --seeds=5 is seeds 1 to 5; a list or range means those
  --config=id[,id]  configurations from balance/configs (default: the scenario's, else production)
  --detail=off|totals|full   telemetry detail (default totals)
  --json            print the results as JSON instead of the text
  --out=file.json   also write the results there (one object for one run, else a list)
  --jobs=N          worker processes for several runs (default 1)
  --fresh           do not use the result cache (balance/.cache)
  --nice            run workers under nice -n 10

Examples:
  bun scripts/balance.ts simulate gunner-vs-grunt
  bun scripts/balance.ts simulate cannon-vs-swarm --seeds=3 --json
  bun scripts/balance.ts simulate balance/scenarios/examples/railgun-vs-bulwark.json --detail=full --out=balance/out/rail.json
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length !== 1) throw new ArgError('name exactly one scenario (an id or a file)');
    const ref = positional[0];
    const detail = (flags.detail ?? 'totals') as TelemetryDetail;
    if (!['off', 'totals', 'full'].includes(detail)) throw new ArgError(`--detail: off, totals or full (got ${detail})`);
    const path = userPath(ref.split('#')[0]);
    const stored = ref.endsWith('.json') && !ref.includes('#') && existsSync(path) ? loadScenarioFile(path) : [findScenario(ref)];
    const results: RunResult[] = [];
    for (const { scenario, file } of stored) {
      const configs = (flags.config ?? [scenario.config ?? 'production']).map((c) => (c === 'production' ? null : loadConfig(c)));
      const plan = planBatch([scenario], seedsOf(flags.seed, flags.seeds, scenario.seed ?? 1), configs);
      const sum = await runBatch(plan, { jobs: flags.jobs ?? 1, detail, cache: !flags.fresh, nice: flags.nice, collect: true, progress: plan.length > 4 });
      if (sum.failed.length) {
        for (const f of sum.failed) console.error(`${f.scenario} (${file}) seed ${f.seed}, config ${f.config}: ${f.error}`);
        return 1;
      }
      results.push(...sum.results!);
    }
    if (flags.json) console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
    else console.log(results.map(describeRun).join('\n\n'));
    if (flags.out) { writeJson(userPath(flags.out), results.length === 1 ? results[0] : results); if (!flags.json) console.log(`\nwritten: ${fromRoot(userPath(flags.out))}`); }
    return 0;
  },
};

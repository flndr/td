// `balance run`: a group of scenarios (a tag, a mode, a folder, a file, 'all') x seeds x configurations, in parallel.
import { createWriteStream, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { ArgError, parseArgs, seedsOf } from '../io/args';
import { runBatch } from '../io/batch';
import { loadConfig } from '../io/configs';
import { fromRoot, userPath } from '../io/paths';
import { RUN_HEAD, runRow } from '../io/report';
import { selectScenarios } from '../io/scenarios';
import { table, type Cell } from '../io/table';
import { planBatch } from '../run/batch';
import type { BalanceCommand, TelemetryDetail } from '../run/types';

const SPEC = { tower: 'list', enemy: 'list', seed: 'integer', seeds: 'numbers', config: 'list', detail: 'string', jobs: 'integer', out: 'string', list: 'boolean', fresh: 'boolean', nice: 'boolean', json: 'boolean' } as const;

export const command: BalanceCommand = {
  name: 'run',
  summary: 'Run a group of scenarios (a tag, mode, folder, file or all) by seeds and configurations, in parallel.',
  usage: `bun scripts/balance.ts run <group> [options]

Runs every scenario of a group: 'all', a tag ('examples', 'micro' ...), a mode (micro, formation, invest, wave,
game, stress), a folder under balance/scenarios, any folder or file, or ids joined by ','. One line per run
(measured), in a fixed order whatever --jobs is.

  --list            only list the scenarios of the group (id, mode, file, description)
  --tower=word[,word]   only scenarios with a tower whose build key has one of these parts (a weapon, a form,
                    an element: gunner, heavy, poison)
  --enemy=id[,id]   only scenarios with hand-made enemies of one of these ids (campaign waves are not looked into)
  --seeds=N | a,b | a..b   seeds (--seeds=5: 1 to 5; default: each scenario's own seed)
  --seed=N          one seed for all
  --config=id[,id]  configurations (default: each scenario's own, else production)
  --jobs=N          worker processes (default 2)
  --detail=off|totals|full   telemetry detail (default totals)
  --out=file.jsonl  write every result there, one JSON per line, as they come (big batches)
  --json            print the results as JSON lines instead of the table
  --fresh           do not use the result cache (balance/.cache)
  --nice            run the workers under nice -n 10 (a shared machine)

Examples:
  bun scripts/balance.ts run examples --list
  bun scripts/balance.ts run micro --seeds=3 --jobs=2
  bun scripts/balance.ts run examples --tower=poison,frost --list
  nice -n 10 bun scripts/balance.ts run all --jobs=2 --out=balance/out/all.jsonl
`,
  async run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length !== 1) throw new ArgError('name one group (a tag, a mode, a folder, a file or all)');
    const parts = (k: string) => k.split('/').flatMap((p) => p.split(/[:+]/));
    const stored = selectScenarios(positional[0])
      .filter((x) => !flags.tower || (x.scenario.towers ?? []).some((t) => parts(t.build).some((p) => flags.tower!.includes(p))))
      .filter((x) => !flags.enemy || (x.scenario.enemies ?? []).some((g) => flags.enemy!.includes(g.enemy)));
    if (!stored.length) throw new ArgError('no scenario of the group passes --tower / --enemy');
    if (flags.list) {
      console.log(table(['id', 'mode', 'file', 'description'], stored.map((s) => [s.scenario.id, s.scenario.mode, s.file, s.scenario.description])));
      return 0;
    }
    const detail = (flags.detail ?? 'totals') as TelemetryDetail;
    if (!['off', 'totals', 'full'].includes(detail)) throw new ArgError(`--detail: off, totals or full (got ${detail})`);
    const cfgCache = new Map<string, ReturnType<typeof loadConfig> | null>();
    const cfg = (id: string) => { if (!cfgCache.has(id)) cfgCache.set(id, id === 'production' ? null : loadConfig(id)); return cfgCache.get(id)!; };
    const plan = stored.flatMap(({ scenario }) => planBatch([scenario], seedsOf(flags.seed, flags.seeds, scenario.seed ?? 1), (flags.config ?? [scenario.config ?? 'production']).map(cfg)));
    let out: ReturnType<typeof createWriteStream> | null = null;
    if (flags.out) { mkdirSync(dirname(userPath(flags.out)), { recursive: true }); out = createWriteStream(userPath(flags.out)); }
    const rows: Cell[][] = [];
    const sum = await runBatch(plan, {
      jobs: flags.jobs ?? 2, detail, cache: !flags.fresh, nice: flags.nice, progress: true,
      onResult: (r) => {
        out?.write(`${JSON.stringify(r)}\n`);
        if (flags.json) console.log(JSON.stringify(r)); else rows.push(runRow(r));
      },
    });
    if (out) await new Promise<void>((res) => out!.end(res));
    if (!flags.json) console.log(table(RUN_HEAD, rows));
    console.error(`${sum.runs} runs (${sum.cached} from the cache, ${sum.failed.length} failed) in ${(sum.ms / 1000).toFixed(1)} s${flags.out ? `; results in ${fromRoot(userPath(flags.out))}` : ''}`);
    for (const f of sum.failed) console.error(`  failed: ${f.scenario} seed ${f.seed} config ${f.config}: ${f.error}`);
    return sum.failed.length ? 1 : 0;
  },
};

// `balance compare-configs`: two configurations side by side (REPORTS; concept/docs/balance/REPORTS.md). CONFIG's
// difference of the numbers, beside the difference in every benchmark that both configurations have results for,
// with STATS' verdict on each changed number. Writes one HTML page and its JSON. Facts only.
import { join } from 'node:path';
import { diffConfigs } from '../config';
import { ArgError, parseArgs } from '../io/args';
import { loadConfig } from '../io/configs';
import { readJson, writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { table } from '../io/table';
import { compareBundles, fileSafe, makeBundle, readBundle, renderComparison, type ReportBundle } from '../report';
import type { BalanceCommand } from '../run/types';
import { loadBundleInputs } from './report';
import { mkdirSync, writeFileSync } from 'node:fs';

const SPEC = { baseline: 'string', candidate: 'string', bench: 'list', 'baseline-bundle': 'string', 'candidate-bundle': 'string', out: 'string', date: 'string' } as const;

export const command: BalanceCommand = {
  name: 'compare-configs',
  summary: 'Two configurations compared: the numbers that differ, and every benchmark both have, with STATS\' verdicts.',
  usage: `bun scripts/balance.ts compare-configs --baseline=<id> --candidate=<id> [options]

Lines up two configurations (ids of balance/configs, 'production', or files): CONFIG's difference of the game's
numbers, then every benchmark result that exists for both, cell by cell, with STATS' verdict on whether each
changed number is more than the noise between seeds. Writes compare-<baseline>-<candidate>.html and .json.
It states differences; it never says which configuration is better.

  --baseline=id, --candidate=id   the two configurations (required)
  --bench=a,b       result files or folders to read (default balance/out/bench); results are matched by kind
                    and id (with the configuration's id taken out of the id)
  --baseline-bundle=file, --candidate-bundle=file
                    or read each side from a report bundle (report.json) instead
  --out=dir         where (default balance/out/report)

Run the benchmarks with --config=<id> for each configuration first, for example:
  bun scripts/balance.ts compare-configs --baseline=production --candidate=example-cheaper-towers
`,
  run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (positional.length) throw new ArgError(`unexpected argument ${positional[0]}`);
    if (!flags.baseline || !flags.candidate) throw new ArgError('give --baseline=<id> and --candidate=<id>');
    const ca = loadConfig(flags.baseline), cb = loadConfig(flags.candidate);
    const diff = diffConfigs(ca, cb);
    const date = flags.date ?? new Date().toISOString().slice(0, 10);
    let a: ReportBundle, b: ReportBundle;
    if (flags['baseline-bundle'] || flags['candidate-bundle']) {
      if (!flags['baseline-bundle'] || !flags['candidate-bundle']) throw new ArgError('give both --baseline-bundle and --candidate-bundle');
      a = readBundle(readJson(userPath(flags['baseline-bundle'])));
      b = readBundle(readJson(userPath(flags['candidate-bundle'])));
    } else {
      const { results, findings } = loadBundleInputs(flags.bench, 'none');
      const pick = (id: string) => results.filter((r) => (r.value as { config?: { id?: string } } | null)?.config?.id === id);
      a = makeBundle({ title: `Benchmarks on ${ca.id}`, results: pick(ca.id), findings, date, command: 'compare-configs' });
      b = makeBundle({ title: `Benchmarks on ${cb.id}`, results: pick(cb.id), findings, date, command: 'compare-configs' });
    }
    const cmp = compareBundles(a, b, { kind: 'configs', title: `${cb.id} against ${ca.id}`, labelA: ca.id, labelB: cb.id, configDiff: diff.changed, configA: ca.id, configB: cb.id });
    console.log(`${cb.id} against ${ca.id}: ${diff.changed.length} number(s) differ; benchmarks on ${ca.id}: ${a.results.filter((r) => r.config.id === ca.id).length}, on ${cb.id}: ${b.results.filter((r) => r.config.id === cb.id).length}, on both: ${cmp.results.length}`);
    if (diff.changed.length) console.log(table(['path', ca.id, cb.id], diff.changed.slice(0, 20).map((d) => [d.path, d.a ?? 'not set', d.b ?? 'not set'])));
    if (diff.changed.length > 20) console.log(`... ${diff.changed.length - 20} more in the page`);
    if (cmp.results.length) console.log(table(['kind', 'cells compared', 'changed', 'clearly'], cmp.results.map((r) => [r.kind, r.compared, r.changes.length, r.clear])));
    else console.log(`no benchmark has results for both configurations: run them with --config=${ca.id} and --config=${cb.id}`);
    for (const n of cmp.notes) console.log(`note: ${n}`);
    const out = flags.out ? userPath(flags.out) : join(DIRS.out, 'report');
    const name = `compare-${fileSafe(ca.id)}-${fileSafe(cb.id)}`;
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, `${name}.html`), renderComparison(cmp));
    writeJson(join(out, `${name}.json`), cmp);
    console.log(`written: ${fromRoot(join(out, `${name}.html`))}, ${fromRoot(join(out, `${name}.json`))}`);
    return 0;
  },
};

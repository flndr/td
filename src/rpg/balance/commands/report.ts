// `balance report`: the balance report as JSON, CSV and one self-contained HTML page, made from the benchmark
// results in balance/out/bench/** and FINDINGS' balance/out/findings.json (REPORTS; concept/docs/balance/REPORTS.md).
// Also: one run's telemetry as JSON and CSV, today against an earlier report, and the history of report runs.
// Files are touched only here, through RUNNER's io helpers; everything else is the pure code of src/rpg/balance/report.
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ArgError, parseArgs } from '../io/args';
import { existsSync, listFiles, readJson, readJsonLines, writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { table } from '../io/table';
import {
  bundleCsv, compareBundles, compareHistory, findingCounts, historyEntry, historyText, historyFileName, historyLines, makeBundle, readBundle,
  renderComparison, renderReport, renderSummary, headlines, telemetryFiles, REPORT_SCHEMA, type BundleComparison, type HistoryEntry, type ReportBundle, type TextFile,
} from '../report';
import type { BalanceCommand, RunResult } from '../run/types';
import { scenarioHash } from '../scenario/validate';

const SPEC = {
  format: 'string', out: 'string', title: 'string', bench: 'list', findings: 'string', date: 'string', against: 'string',
  'no-history': 'boolean', index: 'integer', json: 'boolean', summary: 'boolean',
} as const;

const USAGE = `bun scripts/balance.ts report [options]
bun scripts/balance.ts report history [<a> <b>]
bun scripts/balance.ts report compare <earlier-bundle.json> [<later-bundle.json>] [--out=dir]
bun scripts/balance.ts report telemetry <run.json> [--format=json|csv|all] [--out=dir] [--index=N]

Makes the balance report from the benchmark results (balance/out/bench/**/*.json) and the findings
(balance/out/findings.json, when it is there). Every number in it says whether it is measured, derived, a target
or a hypothesis. Nothing here changes a game number or says which one to change.

  --format=json|csv|html|all   what to write (default all)
                    json: report.json, the bundle (results, findings, configuration and engine hashes, scenarios,
                          run metadata; schema ${REPORT_SCHEMA})
                    csv:  csv/<kind>__<id>__<table>.csv per table, csv/index.csv, csv/findings.csv
                    html: report.html, one self-contained page (no outside hosts), light and dark, phone and desktop
  --out=dir         where (default balance/out/report)
  --title=text      the report's title (default "Balance report")
  --bench=a,b       result files or folders to read instead of balance/out/bench
  --findings=file   FINDINGS' report (default balance/out/findings.json when it exists; 'none' for none)
  --date=YYYY-MM-DD the report's date (default today)
  --against=file    also compare with an earlier bundle (report.json of an earlier run): writes compare.html
  --no-history      do not write the summary to balance/history/
  --summary         also write summary.html: the owner's short page (headline facts, compact heat maps, the
                    wave curve, short tables, serious and look findings), well under 1.5 MB, for a phone

  history           every stored summary, one line each; with two (file names, dates or 'latest') what changed
  compare           a stored bundle against another (default: balance/out/report/report.json): compare.html, compare.json
  telemetry         one run's result (from simulate --out, or a line of a run --out file with --index) as
                    <scenario>-seed<N>.telemetry.json and CSV files (towers, enemies, elements, waves, totals)

Examples:
  bun scripts/balance.ts report
  bun scripts/balance.ts report --format=html --title="Weekly balance report" --out=balance/out/weekly
  bun scripts/balance.ts report --against=balance/out/report-last-week/report.json
  bun scripts/balance.ts report history latest 2026-12-01
  bun scripts/balance.ts report telemetry balance/out/example/railgun.json --out=balance/out/telemetry
`;

const today = () => new Date().toISOString().slice(0, 10);

function writeText(dir: string, f: TextFile): string {
  const p = join(dir, f.name);
  mkdirSync(join(p, '..'), { recursive: true });
  writeFileSync(p, f.text);
  return p;
}

/** Benchmark result files: every .json under the given files and folders. */
function benchFiles(refs: string[] | undefined): string[] {
  const roots = refs?.length ? refs.map(userPath) : [join(DIRS.out, 'bench')];
  const out: string[] = [];
  for (const r of roots) {
    if (!existsSync(r)) throw new ArgError(`no such file or folder: ${fromRoot(r)}`);
    if (statSync(r).isDirectory()) out.push(...listFiles(r, '.json'));
    else out.push(r);
  }
  return out;
}

function readSafe(file: string): unknown {
  try { return readJson(file); } catch (e) { return { __error: (e as Error).message }; }
}

export function loadBundleInputs(benchRefs: string[] | undefined, findingsRef: string | undefined) {
  const all = benchFiles(benchRefs);
  const files = all.filter((f) => !f.endsWith('.scenarios.json'));
  const scenarioSets = all.filter((f) => f.endsWith('.scenarios.json')).map((f) => ({ source: fromRoot(f), value: readSafe(f) }));
  const results = files.map((f) => {
    const v = readSafe(f);
    return { source: fromRoot(f), value: v && typeof v === 'object' && '__error' in (v as object) ? (v as { __error: string }).__error : v };
  });
  let findings: { source: string; value: unknown } | null = null;
  const fRef = findingsRef === 'none' ? null : findingsRef ? userPath(findingsRef) : join(DIRS.out, 'findings.json');
  if (fRef && existsSync(fRef)) findings = { source: fromRoot(fRef), value: readJson(fRef) };
  else if (findingsRef && findingsRef !== 'none') throw new ArgError(`no findings file ${findingsRef}`);
  return { results, findings, scenarioSets, hashScenario: scenarioHash };
}

function printSummary(b: ReportBundle): void {
  console.log(`${b.title}: ${b.results.length} benchmark(s), ${b.runs} runs, configuration ${b.config ? `${b.config.id} (${b.config.hash})` : 'none'}, engine ${b.engines.join(', ') || 'not given'}, bundle ${b.hash}`);
  const f = b.findings ? findingCounts(b.findings.list).map(([s, n]) => `${n} ${s}`).join(', ') || 'none' : 'no findings file';
  console.log(`findings: ${f}`);
  if (b.results.length) console.log(table(['kind', 'id', 'tables', 'runs', 'seeds', 'config'], b.results.map((r) => [r.kind, r.id, r.tables.length, r.runs, r.seeds.length, r.config.id])));
  for (const s of b.meta.skipped) console.log(`not used: ${s}`);
}

function writeComparison(cmp: BundleComparison, dir: string, name: string): string[] {
  const html = writeText(dir, { name: `${name}.html`, text: renderComparison(cmp) });
  const json = join(dir, `${name}.json`);
  writeJson(json, cmp);
  return [html, json];
}

function printComparison(cmp: BundleComparison): void {
  console.log(`${cmp.title}: ${cmp.a.label} ${cmp.a.config?.id ?? cmp.a.title} (bundle ${cmp.a.hash}) against ${cmp.b.label} ${cmp.b.config?.id ?? cmp.b.title} (bundle ${cmp.b.hash})`);
  if (cmp.configDiff) console.log(`numbers that differ: ${cmp.configDiff.length}`);
  console.log(table(['kind', 'cells compared', 'changed', 'clearly'], cmp.results.map((r) => [r.kind, r.compared, r.changes.length, r.clear])));
  if (cmp.onlyA.length) console.log(`only in ${cmp.a.label}: ${cmp.onlyA.map((x) => `${x.kind}/${x.id}`).join(', ')}`);
  if (cmp.onlyB.length) console.log(`only in ${cmp.b.label}: ${cmp.onlyB.map((x) => `${x.kind}/${x.id}`).join(', ')}`);
  if (cmp.findings) console.log(`findings: ${cmp.findings.added.length} new, ${cmp.findings.gone.length} gone, ${cmp.findings.kept} on both sides`);
  for (const n of cmp.notes) console.log(`note: ${n}`);
}

async function build(args: string[]): Promise<number> {
  const { flags, positional } = parseArgs(args, SPEC);
  if (positional.length) throw new ArgError(`unexpected argument ${positional[0]} (subcommands: history, compare, telemetry)`);
  const format = flags.format ?? 'all';
  if (!['json', 'csv', 'html', 'all'].includes(format)) throw new ArgError(`--format: json, csv, html or all (got ${format})`);
  const date = flags.date ?? today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ArgError(`--date: YYYY-MM-DD (got ${date})`);
  const out = flags.out ? userPath(flags.out) : join(DIRS.out, 'report');
  const inputs = loadBundleInputs(flags.bench, flags.findings);
  const bundle = makeBundle({ ...inputs, title: flags.title ?? 'Balance report', date, command: `bun scripts/balance.ts report ${args.join(' ')}`.trim() });
  printSummary(bundle);
  const written: string[] = [];
  if (format === 'json' || format === 'all') { const p = join(out, 'report.json'); writeJson(p, bundle); written.push(p); }
  if (format === 'csv' || format === 'all') for (const f of bundleCsv(bundle)) written.push(writeText(join(out, 'csv'), f));
  if (format === 'html' || format === 'all') written.push(writeText(out, { name: 'report.html', text: renderReport(bundle) }));
  if (flags.summary) {
    const text = renderSummary(bundle, { fullReport: fromRoot(join(out, 'report.html')) });
    written.push(writeText(out, { name: 'summary.html', text }));
    console.log(`summary.html: ${(text.length / 1e6).toFixed(2)} MB, ${headlines(bundle).length} headline(s)`);
    for (const h of headlines(bundle)) console.log(`  - ${h.text}`);
  }
  if (flags.against) {
    const earlier = readBundle(readJson(userPath(flags.against)));
    const cmp = compareBundles(earlier, bundle, { labelA: earlier.meta.date ?? 'earlier', labelB: date });
    printComparison(cmp);
    written.push(...writeComparison(cmp, out, 'compare'));
  }
  if (!flags['no-history']) {
    const e = historyEntry(bundle, date, fromRoot(join(out, 'report.json')));
    const p = join(DIRS.history, historyFileName(e, bundle.hash));
    mkdirSync(DIRS.history, { recursive: true });
    writeFileSync(p, historyText(e));
    written.push(p);
  }
  console.log(`written: ${written.length === 1 ? fromRoot(written[0]) : `${written.length} files in ${fromRoot(out)}${written.some((w) => w.startsWith(DIRS.history)) ? ' and a summary in balance/history' : ''}`}`);
  if (format === 'html' || format === 'all') console.log(`open: ${join(out, 'report.html')}`);
  if (flags.summary) console.log(`open: ${join(out, 'summary.html')}`);
  return 0;
}

function historyEntries(): { file: string; e: HistoryEntry }[] {
  return listFiles(DIRS.history, '.json').map((f) => ({ file: f, e: readJson<HistoryEntry>(f) })).filter((x) => x.e && x.e.format === 'bfg-balance-history')
    .sort((a, b) => (a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : a.file < b.file ? -1 : 1));
}

function history(args: string[]): number {
  const all = historyEntries();
  const refs = args.filter((a) => !a.startsWith('--'));
  if (!refs.length || refs[0] === 'list') {
    if (!all.length) { console.log('no summaries in balance/history yet (every `report` run writes one)'); return 0; }
    const lines = historyLines(all.map((x) => x.e));
    all.forEach((x, i) => console.log(`${basename(x.file)}  ${lines[i].slice(x.e.date.length + 2)}`));
    return 0;
  }
  if (refs.length !== 2) throw new ArgError('report history <a> <b>: name two summaries (a file name, a date or latest)');
  const find = (r: string) => {
    if (r === 'latest') return all[all.length - 1];
    const hit = all.filter((x) => basename(x.file) === r || basename(x.file) === `${r}.json` || x.e.date === r || x.file === userPath(r));
    if (!hit.length) throw new ArgError(`no history summary '${r}' (see: report history)`);
    return hit[hit.length - 1];
  };
  const a = find(refs[0]), b = find(refs[1]);
  for (const l of compareHistory(a.e, b.e)) console.log(l);
  return 0;
}

function compare(args: string[]): number {
  const { flags, positional } = parseArgs(args, SPEC);
  if (positional.length < 1 || positional.length > 2) throw new ArgError('report compare <earlier-bundle.json> [<later-bundle.json>]');
  const a = readBundle(readJson(userPath(positional[0])));
  const bFile = positional[1] ? userPath(positional[1]) : join(DIRS.out, 'report', 'report.json');
  const b = readBundle(readJson(bFile));
  const cmp = compareBundles(a, b, { labelA: a.meta.date ?? 'earlier', labelB: b.meta.date === a.meta.date ? 'later' : b.meta.date ?? 'later' });
  printComparison(cmp);
  const out = flags.out ? userPath(flags.out) : join(DIRS.out, 'report');
  const files = writeComparison(cmp, out, 'compare');
  console.log(`written: ${files.map(fromRoot).join(', ')}`);
  return 0;
}

function telemetry(args: string[]): number {
  const { flags, positional } = parseArgs(args, SPEC);
  if (positional.length !== 1) throw new ArgError('report telemetry <run.json>: name one result file');
  const file = userPath(positional[0]);
  let v: unknown;
  if (file.endsWith('.jsonl')) {
    const lines = readJsonLines(file);
    v = lines[flags.index ?? 0];
    if (v === undefined) throw new ArgError(`${fromRoot(file)} has ${lines.length} line(s); --index=${flags.index ?? 0} is out of range`);
  } else {
    v = readJson(file);
    if (Array.isArray(v)) {
      const i = flags.index ?? 0;
      if (i >= v.length) throw new ArgError(`${fromRoot(file)} holds ${v.length} results; --index=${i} is out of range`);
      v = v[i];
    }
  }
  const r = v as RunResult;
  if (!r || r.schema !== 1 || !r.scenario || !r.outcome) throw new ArgError(`${fromRoot(file)}: not a run result (schema 1)`);
  const format = flags.format ?? 'all';
  if (!['json', 'csv', 'all'].includes(format)) throw new ArgError(`--format: json, csv or all (got ${format})`);
  const out = flags.out ? userPath(flags.out) : join(DIRS.out, 'telemetry');
  const files = telemetryFiles(r).filter((f) => format === 'all' || f.name.endsWith(`.${format}`));
  const written = files.map((f) => writeText(out, f));
  console.log(`${r.scenario.id}, seed ${r.seed}, config ${r.config.id}, detail ${r.detail}${r.telemetry ? '' : ' (no telemetry: the run had detail off; outcome and towers only)'}: ${written.length} file(s) in ${fromRoot(out)}`);
  for (const w of written) console.log(`  ${basename(w)}`);
  return 0;
}

export const command: BalanceCommand = {
  name: 'report',
  summary: 'The balance report (JSON, CSV per table, one self-contained HTML page), history of report runs, telemetry export.',
  usage: USAGE,
  async run(args) {
    const [sub, ...rest] = args;
    if (sub === 'history') return history(rest);
    if (sub === 'compare') return compare(rest);
    if (sub === 'telemetry') return telemetry(rest);
    return build(args);
  },
};

// `balance findings`: reads benchmark results (balance/out/bench/ or the files named), runs FINDINGS' rules, prints
// the findings by severity with their reproduction commands and writes balance/out/findings.json. Exit code 0
// whether or not there are findings: they are for review, not failures. Owner: FINDINGS.
import { loadConfig } from '../io/configs';
import { ArgError, parseArgs } from '../io/args';
import { existsSync, listFiles, readJson, writeJson } from '../io/json';
import { DIRS, fromRoot, userPath } from '../io/paths';
import { BENCH_DIR, type BenchmarkResult } from '../bench/types';
import { limitComparison, sourceDifferences } from '../targets';
import {
  FINDINGS_FILE, FINDINGS_SCHEMA, RULES, SEVERITIES, asBenchmark, compareFindings, filterSeverity, formatReport, preferFull, runFindings,
  type FindingsReport, type Severity,
} from '../findings';
import type { BalanceCommand } from '../run/types';
import { statSync } from 'node:fs';
import { join } from 'node:path';

const SPEC = { rule: 'list', severity: 'list', against: 'string', json: 'boolean', out: 'string', facts: 'boolean', list: 'boolean', all: 'boolean' } as const;

export const command: BalanceCommand = {
  name: 'findings',
  summary: 'Flag what a person should look at in the benchmark results (sections 18.1 to 18.3); never proposes a number.',
  usage: `bun scripts/balance.ts findings [file.json | folder ...] [--rule=id,...] [--severity=serious,look,note]
     [--against=earlier-findings.json] [--json] [--out=file.json] [--facts=false] [--all] [--list]

Reads every benchmark result under balance/out/bench/ (or the files and folders named), runs the rules over them,
prints the findings grouped by severity (serious, look, note) with what was seen, the baseline, the figures (each
marked measured, derived, target or hypothesis), the confidence and the commands that reproduce it, and writes the
whole report to balance/out/findings.json. Findings are candidates for review: the exit code is 0 whether or not
there are any. Nothing is changed, and no finding proposes a number.

  --rule=id,...       only these rules (an id, or a prefix with a dot: strong. weak. target. wave. threat.)
  --severity=...      print only these severities (the file always holds every finding)
  --against=file      compare with an earlier findings.json: each finding new or still there, and the ones gone
  --json              print the report as JSON instead of text
  --out=file.json     write the report there (default balance/out/${FINDINGS_FILE})
  --facts=false       leave out CONFIG's facts (two sources that disagree, section 14 limits)
  --all               read quick results too when a full result of the same kind is there (by default a quick
                      result is left out then, and the report lists it)
  --list              list the rules (what each looks at, when it fires, what it cannot see) and stop

Examples:
  bun scripts/balance.ts findings
  bun scripts/balance.ts findings balance/out/bench/matrix.tower-enemy --severity=serious,look
  bun scripts/balance.ts findings --against=balance/out/findings-before.json
`,
  run(args) {
    const { flags, positional } = parseArgs(args, SPEC);
    if (flags.list) {
      for (const r of RULES) console.log(`${r.id} (${r.section}): ${r.title}\n  looks at: ${r.looks}\n  fires: ${r.fires}\n  cannot see: ${r.blind}\n  needs: ${r.needs.join(', ')}\n`);
      return 0;
    }
    const severities = (flags.severity ?? []) as string[];
    for (const s of severities) if (!SEVERITIES.includes(s as Severity)) throw new ArgError(`--severity: ${s} is not one of ${SEVERITIES.join(', ')}`);
    const rules = flags.rule ?? [];
    for (const id of rules) if (!RULES.some((r) => (id.endsWith('.') ? r.id.startsWith(id) : r.id === id))) throw new ArgError(`--rule: no rule '${id}' (see --list)`);

    // the inputs
    const places = positional.length ? positional.map(userPath) : [join(DIRS.out, BENCH_DIR)];
    const files: string[] = [];
    for (const p of places) {
      if (!existsSync(p)) { if (positional.length) throw new ArgError(`${fromRoot(p)}: no such file or folder`); continue; }
      // a benchmark's companion files (<id>.scenarios.json: its generated scenarios) are not results
      if (statSync(p).isDirectory()) files.push(...listFiles(p).filter((f) => !f.endsWith('.scenarios.json'))); else files.push(p);
    }
    const results: BenchmarkResult[] = [];
    const fileOf: Record<string, string> = {};
    for (const f of files) {
      let json: unknown;
      try { json = readJson(f); } catch (e) { console.error(`skipped ${(e as Error).message}`); continue; }
      const b = asBenchmark(json);
      if (!b.ok) { console.error(`skipped ${fromRoot(f)}: not a benchmark result (${b.reason})`); continue; }
      const key = `${b.result.kind}/${b.result.id}`;
      if (fileOf[key]) console.error(`note: ${key} is in ${fileOf[key]} and ${fromRoot(f)}; both are read and their findings merged`);
      results.push(b.result);
      fileOf[key] = fromRoot(f);
    }
    if (!results.length) console.error(`no benchmark result found in ${places.map(fromRoot).join(', ')}; only the facts are read`);

    // configuration versions, where a configuration file gives one
    const configVersions: Record<string, number | null> = {};
    for (const id of new Set(results.map((r) => r.config.id))) {
      try { configVersions[id] = loadConfig(id).version ?? null; } catch { configVersions[id] = null; }
    }
    const facts = flags.facts === false ? {} : { sourceDifferences: sourceDifferences(), limits: limitComparison() };
    const chosen = flags.all ? { kept: results, leftOut: [] } : preferFull(results);
    for (const x of chosen.leftOut) x.file = fileOf[`${x.kind}/${x.id}`];
    let report = runFindings(chosen.kept, { facts, rules, configVersions, files: fileOf, leftOut: chosen.leftOut });
    if (flags.against) {
      const file = userPath(flags.against);
      const earlier = readJson<FindingsReport>(file);
      if (!earlier || earlier.schema !== FINDINGS_SCHEMA || !Array.isArray(earlier.findings)) throw new ArgError(`${fromRoot(file)}: not a findings report of schema ${FINDINGS_SCHEMA}`);
      report = compareFindings(report, earlier, fromRoot(file));
    }
    const outFile = flags.out ? userPath(flags.out) : join(DIRS.out, FINDINGS_FILE);
    writeJson(outFile, report);
    const shown = severities.length ? filterSeverity(report, severities as Severity[]) : report;
    if (flags.json) console.log(JSON.stringify(shown, null, 2));
    else console.log(`${formatReport(shown)}\n\nwritten ${fromRoot(outFile)}`);
    return 0;
  },
};

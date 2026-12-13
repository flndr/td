// REPORTS (concept/docs/balance/REPORTS.md): bundles round-trip, every CSV carries provenance, the HTML page is
// self-contained, a missing section is named, a comparison marks a changed number, history summaries, telemetry
// export. Works from the hand-made example results (src/rpg/balance/report/fixtures.ts), plus one short real run.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BenchCell, BenchmarkResult } from '../src/rpg/balance/bench/types';
import {
  bundleCsv, compareBundles, compareHistory, csvField, historyEntry, makeBundle, readBundle, renderComparison, renderReport, sampleOf,
  telemetryFiles, judgeCells, type ReportBundle, SECTIONS, REPORT_SCHEMA,
} from '../src/rpg/balance/report';
import { exampleFindings, exampleResults, exampleTowerEnemy } from '../src/rpg/balance/report/fixtures';
import { runScenario } from '../src/rpg/balance/run';
import { mean, standardDeviation } from '../src/rpg/balance/stats';

const bundleOf = (results: BenchmarkResult[], findings: unknown = exampleFindings()): ReportBundle =>
  makeBundle({ title: 'EXAMPLE', results: results.map((r) => ({ source: `fixture/${r.kind}/${r.id}`, value: r })), findings: findings === null ? null : { source: 'fixture/findings', value: findings }, date: '2026-12-13', command: 'test' });

const full = bundleOf(exampleResults());

describe('the bundle', () => {
  test('has one result of every kind of the build brief, round-trips through JSON and refuses a hand edit', () => {
    const kinds = new Set(full.results.map((r) => r.kind));
    for (const k of ['matrix.tower-enemy', 'matrix.element-enemy', 'matrix.formation', 'invest.equal', 'invest.forms', 'invest.keystones', 'invest.marginal', 'invest.search',
      'support.counterfactual', 'support.opportunity', 'support.synergy', 'progress.waves', 'progress.game', 'progress.threat', 'progress.economy', 'regress.balance', 'regress.stress']) expect(kinds.has(k)).toBe(true);
    expect(full.schema).toBe(REPORT_SCHEMA);
    expect(full.format).toBe('bfg-balance-report');
    const back = readBundle(JSON.parse(JSON.stringify(full)));
    expect(back).toEqual(JSON.parse(JSON.stringify(full)));
    expect(back.hash).toBe(full.hash);
    // the same inputs give the same hash; meta (the date, the command) is not in it
    expect(makeBundle({ results: exampleResults().map((r) => ({ source: 'x', value: r })), findings: { source: 'y', value: exampleFindings() }, title: 'EXAMPLE', date: '1999-01-01' }).hash).toBe(full.hash);
    const edited = JSON.parse(JSON.stringify(full));
    edited.results[0].tables[0].rows[0].cells.grunt = 99;
    expect(() => readBundle(edited)).toThrow(/does not match/);
    expect(() => readBundle({ ...JSON.parse(JSON.stringify(full)), schema: 99 })).toThrow(/schema/);
    expect(full.config).toEqual({ id: 'production', hash: 'c5697a98322bee1c' });
    expect(full.engines).toEqual(['example0engine00']);
    expect(Object.keys(full.scenarios).length).toBeGreaterThan(0);
  });

  test('skips what it cannot read and says why', () => {
    const b = makeBundle({ results: [{ source: 'a.json', value: { schema: 7 } }, { source: 'b.json', value: 'no such file' }, { source: 'c.json', value: exampleTowerEnemy() }], findings: { source: 'f.json', value: { nothing: 1 } } });
    expect(b.results.length).toBe(1);
    expect(b.meta.skipped.join('\n')).toMatch(/a\.json: bench schema 7/);
    expect(b.meta.skipped.join('\n')).toMatch(/f\.json: not a findings report/);
    expect(b.findings).toBeNull();
  });

  test('reads FINDINGS\' report: severity, figures with provenance, reproduction commands, skipped rules, luck', () => {
    const f = full.findings!;
    expect(f.list.map((x) => x.severity)).toEqual(['serious', 'look', 'note', 'note']);
    const first = f.list[0];
    expect(first.commands[0]).toMatch(/^bun scripts\/balance\.ts simulate/);
    expect(first.figures[1]).toEqual({ label: 'median ratio', value: '1.42 x', provenance: 'derived', detail: 'interval 1.35 to 1.5, 5 runs' });
    expect(f.list[1].figures.find((x) => x.label === "owner's grade")!.provenance).toBe('target');
    expect(f.skipped[0].rule).toBe('strong.boss');
    expect(f.rules[0]).toMatchObject({ rule: 'strong.across', checked: 312, fired: 1 });
    expect(f.rules[0].luck).toMatch(/luck alone/);
  });
});

describe('CSV', () => {
  test('every table file names the provenance of every column twice: in its name and in a #provenance row', () => {
    const files = bundleCsv(full);
    const tables = full.results.reduce((a, r) => a + r.tables.length, 0);
    expect(files.length).toBe(tables + 2); // + index.csv + findings.csv
    for (const f of files) {
      const lines = f.text.split('\n');
      if (f.name === 'index.csv') continue;
      expect(lines[1].startsWith('#provenance')).toBe(true);
      if (f.name === 'findings.csv') continue;
      const head = lines[0].split(',');
      const prov = lines[1].split(',');
      for (let i = 3; i < head.length; i++) {
        expect(head[i]).toMatch(/\[(measured|derived|target|hypothesis|game|count|note)\]$/);
        expect(head[i].endsWith(`[${prov[i]}]`)).toBe(true);
      }
    }
    const te = files.find((f) => f.name.startsWith('matrix.tower-enemy'))!.text.split('\n');
    expect(te[0]).toContain('Grunt target [target]');
    expect(te[0]).toContain('Grunt [derived]');
    const threat = files.find((f) => f.name.startsWith('progress.threat'))!.text;
    expect(threat).toContain("Game's cost [game]");
    expect(threat).toContain('Brief 12.1 [hypothesis]');
  });

  test('fields are quoted and a leading formula sign is defused', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('=1+1')).toBe("'=1+1");
    expect(csvField('++')).toBe("'++");
    expect(csvField(-3)).toBe('-3');
    expect(csvField(null)).toBe('');
  });

  test('one run\'s telemetry exports as JSON and CSV files that carry provenance', () => {
    const run = runScenario({ id: 'report-test', description: 'one Gunner, two Grunts', mode: 'micro', towers: [{ build: 'gunner/base', level: 5 }], enemies: [{ enemy: 'grunt', count: 2, every: 1 }], stop: { time: 20 } }, { detail: 'totals' });
    const files = telemetryFiles(run);
    expect(files.map((f) => f.name.replace('report-test-seed1.', ''))).toEqual(['telemetry.json', 'towers.csv', 'enemies.csv', 'elements.csv', 'waves.csv', 'totals.csv']);
    const json = JSON.parse(files[0].text);
    expect(json.hash).toBe(run.hash);
    expect(json.telemetry.threat.introduced).toBe(run.outcome.threat.introduced);
    for (const f of files.slice(1)) expect(f.text.split('\n')[1].startsWith('#provenance')).toBe(true);
    const towers = files[1].text.split('\n');
    expect(towers[0]).toContain('dealt [measured]');
    expect(towers[0]).toContain('sheetDps [sheet]');
  });
});

describe('the HTML page', () => {
  const html = renderReport(full);

  test('is self-contained: no outside host, no outside file, inline style and script only', () => {
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/<link\b|\bsrc\s*=|@import|url\(/i);
    expect(html).toMatch(/<style>[\s\S]+<\/style>/);
    expect(html).toMatch(/<script>[\s\S]+<\/script>/);
    expect(html).toContain('prefers-color-scheme:dark');
    expect(html).toContain('name="viewport"');
    // a URL that sits in a result's text stays visible text, never a link or a load
    const r = exampleTowerEnemy();
    r.summary = 'See https://example.org/notes for <script>alert(1)</script>';
    const h2 = renderReport(bundleOf([r]));
    const urls = h2.match(/https?:\/\/[^\s"<]*/g) ?? [];
    expect(urls.length).toBe(1);
    expect(h2).toContain('See https://example.org/notes for &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(h2).not.toContain('<script>alert(1)');
  });

  test('every section of the brief is there, every number marks its provenance, misses are marked', () => {
    for (const s of SECTIONS) expect(html).toContain(`id="${s.id}"`);
    expect(html).toContain('id="limits"');
    for (const p of ['measured', 'derived', 'target', 'hypothesis', 'game']) expect(html).toContain(`class="pv pv-${p}"`);
    expect(html).toMatch(/class="hc [a-z0-9]+ miss/); // a heat cell that misses its target
    expect(html).toContain('✕'); // the cross beside a missed target
    expect(html).toContain('EXAMPLE DATA');
    expect(html).toContain('F-example00001');
    expect(html).toContain('bun scripts/balance.ts simulate tower-enemy-railgun-juggernaut --seeds=5');
    expect(html).toContain('<details class="fgroup"'); // notes folded by check
    expect(html).toContain('class="copy"'); // commands can be copied
    expect(html).toContain('<b>Figures checked:</b>'); // regression counts
    expect(renderReport(full)).toBe(html); // pure
  });

  test('a section whose input is missing says so in one line', () => {
    const h = renderReport(bundleOf([exampleTowerEnemy()], null));
    expect(h).toContain('Not in this report: no result of kind <code>progress.waves</code> was given.');
    expect(h).toContain('Not in this report: no findings file was given');
    expect(h).toContain('id="waves"');
  });

  test('the report code has no node: or Bun import (the Balance Lab page reuses it)', () => {
    const dir = join(import.meta.dir, '../src/rpg/balance/report');
    for (const f of readdirSync(dir)) {
      const text = readFileSync(join(dir, f), 'utf8');
      expect(text).not.toMatch(/from ['"]node:|from ['"]bun|\bBun\.|require\(/);
    }
  });
});

describe('comparisons', () => {
  test('STATS judges two cells from their mean, spread and runs', () => {
    const s = sampleOf(10, 2, 5);
    expect(mean(s)).toBeCloseTo(10, 10);
    expect(standardDeviation(s)).toBeCloseTo(2, 10);
    expect(standardDeviation(sampleOf(3, 0.5, 6))).toBeCloseTo(0.5, 10);
    expect(judgeCells({ value: 1, n: 5, sd: 0.1 }, { value: 2, n: 5, sd: 0.1 }).verdict).toBe('clearly-higher');
    expect(judgeCells({ value: 1, n: 5, sd: 0.5 }, { value: 1.1, n: 5, sd: 0.5 }).verdict).toBe('no-clear-difference');
    expect(judgeCells(3, 2).basis).toBe('deterministic');
    expect(judgeCells({ value: 1, n: 4 }, { value: 2, n: 4 }).verdict).toBe('no-spread');
  });

  test('today against an earlier bundle marks a changed number, and new and gone findings', () => {
    const later = exampleResults();
    const te = later[0];
    const row = te.tables[0].rows[0];
    const before = row.cells.grunt as BenchCell;
    row.cells.grunt = { ...before, value: before.value as number + 3, low: (before.low as number) + 3, high: (before.high as number) + 3 };
    const f = exampleFindings();
    f.findings = f.findings.slice(1);
    f.findings.push({ ...f.findings[0], id: 'F-examplenew01', title: 'EXAMPLE a new one' });
    const cmp = compareBundles(full, bundleOf(later, f), { labelA: 'earlier', labelB: 'now' });
    const r = cmp.results.find((x) => x.kind === 'matrix.tower-enemy')!;
    expect(r.changes.length).toBe(1);
    expect(r.changes[0]).toMatchObject({ row: row.key, column: 'grunt', verdict: 'clearly-higher', basis: 'statistical' });
    expect(r.changes[0].difference).toBeCloseTo(3, 10);
    expect(cmp.results.filter((x) => x.kind !== 'matrix.tower-enemy').every((x) => x.changes.length === 0)).toBe(true);
    expect(cmp.findings!.added.map((x) => x.id)).toEqual(['F-examplenew01']);
    expect(cmp.findings!.gone.map((x) => x.id)).toEqual(['F-example00001']);
    const h = renderComparison(cmp);
    expect(h).toMatch(/<tr class="chg-clear" data-verdict="clearly-higher"/);
    expect(h).toContain('clearly higher');
    expect(h).not.toMatch(/https?:\/\//);
  });

  test('two configurations: CONFIG\'s difference beside the benchmarks, matched with the config id taken out', () => {
    const a = exampleTowerEnemy();
    const b = exampleTowerEnemy(9);
    const re = (r: BenchmarkResult, id: string) => ({ ...r, id: `quick-${id}`, config: { id, hash: id === 'production' ? 'p' : 'c' } });
    const ba = bundleOf([re(a, 'production')], null), bb = bundleOf([re(b, 'cheaper')], null);
    const cmp = compareBundles(ba, bb, { kind: 'configs', labelA: 'production', labelB: 'cheaper', configDiff: [{ path: 'sim.price.base', a: 100, b: 80 }], configA: 'production', configB: 'cheaper' });
    expect(cmp.results.length).toBe(1);
    expect(cmp.results[0].changes.length).toBeGreaterThan(100);
    const h = renderComparison(cmp);
    expect(h).toContain('sim.price.base');
    expect(h).toContain('id="numbers"');
  });
});

describe('history', () => {
  test('a summary per report run, and what changed between two', () => {
    const e1 = historyEntry(full, '2026-12-13', 'balance/out/report/report.json');
    expect(e1.findings).toEqual({ total: 4, bySeverity: { serious: 1, look: 1, note: 2 }, ids: ['F-example00001', 'F-example00002', 'F-example00003', 'F-example00004'] });
    const te = e1.results.find((r) => r.kind === 'matrix.tower-enemy')!;
    expect(te.tables[0].columns.length).toBe(13);
    expect(te.tables[0].meets + te.tables[0].misses).toBeGreaterThan(200);
    expect(JSON.stringify(e1).length).toBeLessThan(40000);
    const later = exampleResults();
    later[0] = exampleTowerEnemy(5);
    const e2 = historyEntry(bundleOf(later), '2026-12-20');
    const lines = compareHistory(e1, e2);
    expect(lines.some((l) => l.startsWith('changed: matrix.tower-enemy/tower-enemy-quick relative'))).toBe(true);
    expect(lines.some((l) => l.startsWith('same: progress.waves/waves-quick'))).toBe(true);
  });
});

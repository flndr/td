# Reports

Owner: REPORTS. The build brief is `concept/docs/next/BALANCE_BUILD.md`; the owner's brief is
`concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md` (sections 20, 21 and the pictures of 22).

## What it gives

- **A report bundle** (JSON with its own schema version): every benchmark result as the benchmark wrote it, FINDINGS'
  report, the configuration and engine hashes behind them, the scenarios they used (hashes; definitions when a
  result carried them), and the run's metadata.
- **CSV**: one file per benchmark table, a findings file and an index. Every column says where its numbers come from.
- **One self-contained HTML page**: no outside host, no font or script from the net; readable at 390 px and on a
  desktop; light and dark (it follows the system, with a switch). Sortable and filterable tables without a server.
- **Comparisons**: two configurations (`compare-configs`), and a report against an earlier report.
- **History**: a small summary of every report run in `balance/history/` (committed), listed and compared with
  `report history`.
- **Telemetry export**: one run's result and telemetry as JSON and CSV.

The report states facts. It never says which number to change, and nothing here writes to the game's data.

## Quick start

```
bun scripts/balance.ts report                       # balance/out/report/: report.json, report.html, csv/
bun scripts/balance.ts report --format=html --title="Weekly balance report" --out=balance/out/weekly
bun scripts/balance.ts report --against=balance/out/weekly/report.json      # also compare.html
bun scripts/balance.ts report compare balance/out/weekly/report.json        # a stored bundle against today's
bun scripts/balance.ts compare-configs --baseline=production --candidate=example-cheaper-towers
bun scripts/balance.ts report history               # every stored summary
bun scripts/balance.ts report history 2026-12-06 latest
bun scripts/balance.ts report telemetry balance/out/example/railgun.json --out=balance/out/telemetry
```

`report` prints (real, 13 December 2026):

```
Balance report: 29 benchmark(s), 6943 runs, configuration production (697081ed79ae5454), engine ac21b1518eceb557, bundle 1be7ed86...
findings: 2 serious, 3 look
| kind                   | id     | tables | runs | seeds | config     |
...
written: 98 files in balance/out/report and a summary in balance/history
open: /home/user/td/balance/out/report/report.html
```

`report history` prints one line per run:
`2026-12-13-1be7ed86.json  Balance report  engine ac21b1518eceb557  config production 697081ed79ae5454  29 benchmarks, 6943 runs, 5 findings (2 serious, 3 look)`.

### Inputs

`report` reads every `*.json` under `balance/out/bench/` (or the files and folders of `--bench=a,b`), and
`balance/out/findings.json` when it is there (`--findings=file`, or `--findings=none`). Files that end in
`.scenarios.json` are scenario lists written beside a result: the bundle keeps their ids and hashes (RUNNER's
`scenarioHash`) and the file's name, not the definitions. A file that is not a benchmark result of schema 1 is not
used, and the report says which and why (in the summary's box "Inputs not used"). When two files have the same kind
and id, the later one is used and the other is named.

### Options of `report`

| option | meaning | default |
| --- | --- | --- |
| `--format` | `json`, `csv`, `html` or `all` | `all` |
| `--out` | the folder | `balance/out/report` |
| `--title` | the page's title | Balance report |
| `--bench` | result files or folders | `balance/out/bench` |
| `--findings` | FINDINGS' report, or `none` | `balance/out/findings.json` if it exists |
| `--date` | the report's date (YYYY-MM-DD) | today |
| `--against` | an earlier `report.json`: also writes `compare.html` and `compare.json` | none |
| `--no-history` | do not write the summary to `balance/history/` | writes it |
| `--summary` | also write `summary.html`, the owner's short page | no |

### `compare-configs`

```
bun scripts/balance.ts compare-configs --baseline=<id> --candidate=<id> [--bench=a,b] [--out=dir]
bun scripts/balance.ts compare-configs --baseline=<id> --candidate=<id> --baseline-bundle=a.json --candidate-bundle=b.json
```

It loads both configurations (ids of `balance/configs/`, `production`, or files), takes CONFIG's `diffConfigs` of
the numbers, and lines up every benchmark that has results for both (from `balance/out/bench/`, matched by kind and
by id with the configuration's id taken out of it, or from two bundles). Run the benchmarks with `--config=<id>`
for each side first. Today, with no candidate results, it prints the two numbers that differ and
`no benchmark has results for both configurations: run them with --config=production and --config=example-cheaper-towers`.
It writes `compare-<baseline>-<candidate>.html` and `.json`.

## The summary (`report --summary`)

`bun scripts/balance.ts report --summary` also writes `summary.html`: the owner's page, one self-contained HTML
document of about 0.6 MB (13 December 2026, from 47 results), read top to bottom on a phone. It shows one result
per kind (on the report's configuration, the one with the most runs) and, in this order:

1. **What was found**: up to nine headline sentences, each with its number, its provenance and the result and
   table it comes from. Each is computed by a small pure function in `src/rpg/balance/report/summary.ts`
   (`headlineGames`, `headlineClosest`, `headlineCounters`, `headlineForms`, `headlineLanes`, `headlineKeystones`,
   `headlineSynergy`, `headlineThreat`, `headlineGold`), never typed by hand; one whose table or columns are
   missing is left out, and the kinds not given are named in one line.
2. The owner's table of guns against enemies (MATRIX's `owner-table`) as four compact heat maps of 7 guns by 13
   enemies (Arc and Beam share the owner's "Arc / Beam" column, Plasma has its own), level 20 plain first, then level 20 best form, level 40 plain, level 40 best form: the measured grade
   in bold (its colour follows it), the owner's grade as a small `◎` mark, then `✓` meets, `✓*` meets through the
   other gun of the shared Arc / Beam column, `✕▲` misses with the measurement above the owner's grade, `✕▼` below
   (with a dashed frame), `?` no verdict. The every-form table (`grades`) is named as in the full report. The
   elements against enemies follow as one compact heat map. The headline on the owner's table is computed from
   MATRIX's `verdicts` (meet, miss by one grade, by two or more, no verdict, per block and in all) and counts the
   misses above and below the owner's grade from the owner-table: the grade is a rate relative to the seven guns in
   its block, so a miss above means the gun removes that enemy better than hoped compared with the other guns.
   A headline also names any form that does clearly better with other lanes than the game's default order
   (`invest.forms`, table `lane-orders`); the forms table shows each form's lanes.
3. Forms and keystones in their short form; the wave difficulty curve over the waves with boss waves marked; the
   policies; the threat (the game's cost, the brief's hypothesis, the measurement with its range); the gold in hand
   in one chart and the unlock waves; the support contributions and the synergy interactions.
4. The serious and look findings (at most three per check in full, with three figures and four reproduction
   commands each, each command with a Copy button), the notes as counts per check.
5. What it cannot tell, and the command for the full report.

No full cell table, per-seed figure or scenario definition is in it: those are "in the full report". The page
starts `<!DOCTYPE html>`, carries a `<meta name="claude:search">` description right after its title, and loads
nothing from another host. Charts draw `BenchTable.chart` columns when a table names them, else the guess above.

## A large full report on a phone

Tables of more than 20 rows, long bar charts and the findings of each check go into the page as JSON; the page's
script builds them when they are opened or scrolled near (sorting and filtering build them first). Measured in
headless Chromium on 13 December 2026 (47 results, 90,345 runs, three loads each):

| | weight | elements at load | DOMContentLoaded (390 px / 1280 px) | first paint |
| --- | --- | --- | --- | --- |
| before | 26.7 MB | 462,094 | 2.6 to 2.9 s / 2.7 to 2.9 s | 0.12 to 0.26 s |
| after | 9.1 MB | 50,758 | 0.76 to 0.79 s / 0.67 to 0.72 s | 0.12 to 0.16 s |
| summary | 0.64 MB | 9,121 | 0.17 to 0.20 s / 0.14 to 0.21 s | about 0.2 s |

## The bundle (`report.json`, schema 1)

`src/rpg/balance/report/types.ts` (`ReportBundle`):

| field | what |
| --- | --- |
| `format`, `schema` | `"bfg-balance-report"`, 1; readers refuse another schema |
| `benchSchema` | the bench result format the results were written in (`BENCH_SCHEMA`) |
| `title` | the report's title |
| `engines` | the engine hashes of the results (more than one is shown as a warning) |
| `configs`, `config` | every configuration behind the results, and the one most results used |
| `results` | the `BenchmarkResult`s, unchanged, ordered by kind and id |
| `findings` | FINDINGS' report unchanged (`raw`), the normalised list, its hash, the checks that could not run, the luck notes, findings gone since FINDINGS' own earlier report; null when none was given |
| `scenarios` | by scenario id: hash, the results that used it, the definition when a result carried one, the file that holds it |
| `runs` | runs behind all results |
| `hash` | of everything but `meta`, `hash` and the findings file's name |
| `meta` | the command, the date, the files read, the inputs not used (never hashed) |

`readBundle(json)` checks the format, the schema and the hash, and refuses a bundle that was edited by hand.

## CSV

Each table becomes `csv/<kind>__<id>__<table>.csv`. The first column is the row's key, then its label and group,
then for every column of the table its value and, where any cell has them, its interval (`low`, `high`), `sd`, run
count, band, target, whether it meets the target, STATS' verdict and a note. The provenance is written twice:

- in every column's name: `Grunt [derived]`, `Grunt target [target]`, `Brief 12.1 [hypothesis]`;
- in the second line, which starts with `#provenance`; the third line, `#unit`, gives the units.

So a spreadsheet user sees "target" in the heading of every target column; delete the two `#` lines before
charting. `index.csv` lists every file with its measured, derived, target and hypothesis columns, the configuration,
engine and command. `findings.csv` has one finding per line with its figures (each with its provenance) and
commands. A text that starts with `=`, `+`, `-` or `@` gets a leading `'` so that a spreadsheet does not run it as a
formula: a grade `++` reads `'++`.

Telemetry (`report telemetry <run.json>`; `--index=N` picks one result of a list or a JSON-lines file):
`<scenario>-seed<N>.telemetry.json` (the run's identity, outcome, towers and ENGINE's telemetry) and CSV files for the
towers, enemy kinds, elements, waves, and everything else as path and value. Columns are `[measured]`, `[sheet]`
(read from the tower's sheet, the game's own theoretical figure) or `[identity]`; wall clock is marked as such.

## Reading the HTML page

On top: what was run, on which configuration and engine, how many runs, the findings by severity, and warnings
(several engines, several configurations, inputs not used). Then a key, then the sections in this order: guns
against enemies, elements against enemies, towers against formations, forms and keystones, equal investment,
support contribution, synergy, wave difficulty, full games by policy, threat, economy and unlock waves, findings,
performance, regression checks, any other kinds, and "what this report cannot tell". A section without input says
so in one line ("Not in this report: no result of kind `progress.waves` was given.") and stays in the menu, greyed.

Each benchmark shows its kind, id, configuration, engine, seeds and runs, its own summary, its tables, its limits,
and (folded) the command that made it and the commands that run its numbers again.

**The visual language** (the same everywhere, never colour alone):

| mark | meaning |
| --- | --- |
| `●` measured | came out of runs of the game's fight; a number with no mark in a cell is measured |
| `△` derived | computed from measured numbers (a ratio, a share, a band, a verdict) |
| `◎` target | what the design hopes for; in a heat map it sits on its own line under the measurement; italics in tables |
| `◇` hypothesis | a starting guess from the owner's brief; italics |
| `□` game | the game's own number today (a threat cost, a price, a limit, read from its data): neither measured nor a target |
| `✓` and `✕` | the measurement meets, or does not meet, the target beside it; a heat cell that misses also has a dashed frame; `✓*` meets through the other gun of a shared column |
| `12.1 to 14.0` | the small line under a value: its confidence interval |

Every column heading carries its provenance chip (a heat map whose columns all share one says it once, in the corner).

**How a table is drawn** follows the table's `view`:

- `heatmap`: a grid with the row names fixed on the left while it scrolls sideways (a 24 by 13 matrix scrolls
  inside its own box on a phone). Only measured or derived values are coloured; the scale is printed under it.
  Grades (`--` to `++`) and ratios (unit `x`) use blue above and red below a grey middle (for ratios 0.95 to 1.05 is
  grey; the bins are display bins printed in the legend, not the brief's bands); values on both sides of zero
  (interactions, differences) the same around zero; other numbers one blue from light to dark.
- `bars`: one bar per row for the table's most complete measured column, the interval as a thin line, a target as
  a dashed tick; the full table folded under it.
- `curve`: lines over the rows (waves, levels) for the measured columns of the most common named unit (at most four
  lines; targets dashed, hypotheses dotted, both in grey), intervals as a light band; hover shows every line's value.
  Columns not drawn are named under the chart and are in the table.
- `table`: a sortable table. Tables of more than 60 rows start folded.

Click a heading to sort (again for the other way); type in a filter box to keep matching rows; hover or tab to a
cell for everything about it (runs, spread, band, target, STATS' verdict, note).

**Findings** come grouped by FINDINGS' severity: every serious and look finding in full; the notes (mostly one-seed
cells marked "run more seeds", source differences and limits) folded by check, each fold with its count. A finding
shows its figures (each with its provenance and interval), subject, configuration (with its version when given),
scenario, baseline, seeds, check and section, why it has its severity, how sure it is, where it was read, and its
reproduction commands as selectable text with a Copy button. Below: every check that ran (comparisons made, how
many fired, and how many flags luck alone would give, its note), the checks that could not run and why, and
findings gone since FINDINGS' own earlier report. Filter by severity and by text.

**Regression checks** (`regress.balance`, `regress.stress`, from `bun scripts/balance.ts regress` and `stress`)
open with the counts of their scenarios' status and of their figures' verdicts (fail, warn, changed, pass), then
REGRESS' tables; the stress table sits in "Performance". A benchmark's configuration version is shown beside its
id when the result gives one.

## Comparisons

`compareBundles(a, b)` lines up every benchmark both bundles have (kind and id, the configuration's id taken out),
then every cell (table, row, column). A changed number is judged by STATS' `compareUnpaired` (Welch's interval) from
the mean, spread and run count the cells carry: `clearly-higher`, `clearly-lower`, `no-clear-difference`,
`too-few-samples`; exact single values are compared with STATS' `deterministic` rule; cells without a spread are
`no-spread` (changed, cannot be judged). Text cells are `changed`; rows on one side are `new` or `gone`. A target
that turned (met then, missed now) is named. Benchmarks on one side only, and findings new and gone (by FINDINGS'
stable id), are listed. The page shades a clear change or a turned target and marks it `▲`, `▼` or `=`.

Where both cells keep their per-seed values (`BenchCell.values`), the change is judged by STATS' `comparePaired`
over the seeds both ran. Otherwise the verdict is unpaired and on the cautious side (a change STATS would call
clear when paired may show here as "no clear difference"); the page and `compare.json` say so.

## History

Every `report` run writes `balance/history/<date>-<bundle hash>.json` (about 45 KB for 29 benchmarks; the same
inputs on the same day overwrite the same file): the date, title, engine and configuration hashes, runs, per
benchmark its hash, runs and seeds, per table its rows, the mean of each measured or derived column (a plain
average over the rows, only to spot a change) and how many cells meet and miss their target, and the findings by
severity with their ids. One line per benchmark, so a change shows as a changed line. `report history a b` prints
what changed between two: engine, configuration, benchmarks new, gone, the same (equal hash) or changed with the
column means that moved, and findings new and gone.

## In code (the Balance Lab page)

Everything under `src/rpg/balance/report/` is plain TypeScript with no `node:` or `Bun` import:

```ts
import { makeBundle, renderReport, bundleCsv, compareBundles, renderComparison, historyEntry } from './src/rpg/balance/report';
const bundle = makeBundle({ title: 'Lab', results: [{ source: 'lab', value: benchmarkResult }], findings: null, date: '2026-12-13' });
const html = renderReport(bundle);           // one string, the whole page
```

`src/rpg/balance/report/fixtures.ts` has a hand-made result of every kind and a findings report (titles start with
EXAMPLE, numbers made up) for tests and for trying the page; `tests/balance_report.test.ts` uses them.

## What it does not do

- It does not run anything: it reads results the benchmarks wrote. A missing kind is named, not made.
- It does not judge what is good for the game; it never proposes a number.
- It compares paired seeds only where the cells keep their per-seed values, and makes no correction for many
  comparisons at once (the "what this report cannot tell" section counts the clear verdicts).
- The bench format names no main figure for a chart; the page chooses (the most complete measured column for bars,
  the most common named unit for curves) and keeps every column in the table.
- The full page is large (every cell of every table is in it, 9 MB for 47 results); the summary is the page to
  read on a phone.

# FINDINGS: what a person should look at

Owner: FINDINGS. Build brief `concept/docs/next/BALANCE_BUILD.md`; the owner's brief, sections 13, 14, 15.3, 16.3,
18, 19 and 28. (Saved by the lead from the FINDINGS agent's text.)

## What it gives

FINDINGS reads the benchmark results (`BenchmarkResult`, `src/rpg/balance/bench/types.ts`) that MATRIX, INVEST,
SUPPORT and PROGRESS write to `balance/out/bench/`, runs small rules over them, and lists candidates for review:
what was seen, against what, how sure, how severe, and the commands that run the numbers again.

A finding is never a decision and never a number to change. Every text says "X measured Y against Z in scenario
S". Nothing is changed. The command exits with 0 whether or not there are findings.

Code: `src/rpg/balance/findings/`
- `types.ts`: the shapes REPORTS reads (`Finding` with optional `members` and `magnitude`, `FindingsReport`,
  `RuleRun`, `RuleSkipped`, `FindingsComparison`).
- `thresholds.ts`: every threshold, each marked hypothesis or framework, and the column keys each rule reads.
- `read.ts`, `rule.ts`, `rules.ts` (the 24 rules), `run.ts` (`runFindings`, `preferFull`, `groupFindings`,
  `compareFindings`), `format.ts`.
- The command `src/rpg/balance/commands/findings.ts`, the test `tests/balance_findings.test.ts`.

Everything under `findings/` runs in a browser. Only the command reads files, through RUNNER's `io`.

## Commands

```
bun scripts/balance.ts findings
bun scripts/balance.ts findings balance/out/bench/support.synergy --severity=serious,look
bun scripts/balance.ts findings --rule=strong.,threat.cost
bun scripts/balance.ts findings --against=balance/out/findings-before.json
bun scripts/balance.ts findings --json
bun scripts/balance.ts findings --list
```

One finding as it prints (measured):

```
F-b3e2f3c47e4b Gravity with swarm missiles vs crowd: together 1.66 times the larger part on top
  seen: ... measured an interaction of 40.3 points of threat eliminated ..., 1.66 times the larger of the two
        single gains, against 1 times (a framework threshold).
  severity look
  confidence: The 99% intervals of the figures clear the threshold.
  repro: bun scripts/balance.ts simulate balance/out/bench/support.synergy/quick.scenarios.json#support-syn-gravity-missiles-crowd-straight-b --seed=1 --detail=full
```

- Without file names it reads every result under `balance/out/bench/`. The `<id>.scenarios.json` companions are
  passed over; anything else that is not a result is named and skipped.
- It always writes the whole report to `balance/out/findings.json` (or `--out`). `--severity` filters only what is
  printed.
- A `--rule` run writes those rules only, so keep a full report as the `--against` reference.
- `--facts=false` leaves out CONFIG's facts (source differences, limits).
- `--against` marks each finding new or still there and lists those gone. A finding of a rule that did not run this
  time is never called gone.
- By default a quick result (id starting `quick`) is left out when a full result of the same kind is there, so the
  same thing is not counted twice and a one-seed run's luck does not get in. The report lists what was left out;
  `--all` reads everything.
- More than 8 findings of one rule in one table become one grouped finding: the count by severity, the 5 worst
  cases, and every member with its own id in the JSON (`members`). The group's id is stable. `--against` treats a
  finding that moved into or out of a group as still there.

## Severity

- **note**: a fact for the owner (two sources disagree; a game limit outside the brief's starting value), or a weak
  signal: an uncertain band, a specialised build (section 13: a form may change its gun's profile on purpose), or a
  figure without interval or spread (one run, or none given). Without spread the noise is unknown, so such a finding
  is never more than a note; the rules list says how many there were and to run more seeds.
- **look**: a clear measured difference, beyond the noise between seeds, against a target or a hypothesis band.
- **serious**: clear and large (two grades or more below the target; twice a threshold; nine in ten scenarios), not
  one cell's luck.

Every finding says why it has its severity and how sure it is (interval, verdict, exact, no spread, or source; the
level; the fewest runs behind it).

## The care of sections 13 and 19

- **A strong result in the intended scenario is not a finding.** Only neutral columns (MATRIX's Grunt column, any
  column marked neutral or unrelated) are held against the 200% concern line, which is a hypothesis. Intended
  columns are never read by that rule.
- **A difference inside the noise is not a finding.** A rule fires only when the interval clears its threshold or
  the benchmark's verdict is clear. "No clear difference" and "too few samples" never fire. Fewer than 3 runs with
  an interval are not judged.
- **Many comparisons at once.** From 20 comparisons in one rule, intervals are widened to 99% (by the ratio of t
  quantiles; normal when the sample size is unknown), and each rule says how many flags luck alone would give
  (comparisons x (1 minus level) / 2).
- **No ratio from nothing.** STATS' ratio refuses a zero reference. A measured threat whose interval reaches zero is
  not divided by. A boss wave is not held against waves that let nothing through. A contribution is not judged
  where the arm without it already eliminated nearly everything.
- **A zero is not a ratio, and it is still said.** `weak.zero` reports builds that eliminate nothing at all, and
  gains that are exactly zero on every seed where there was room to gain.
- **A threat cost is compared defence by defence.** A portfolio decides, not one defence and not a median.

## Ids, de-duplication, comparison

A finding's id is `F-` and 12 hex digits of: rule, kind, table, row, column, an extra part, configuration id. Seeds,
sample size and the result's own id are not in it, so a quick and a full run give the same id. The same id from two
results is one finding (the most severe, then the one with most runs), with every source and reproduction command.

## The rules

Thresholds are in `thresholds.ts`, each marked hypothesis or framework; the column keys each rule reads are in
`DEFAULT_THRESHOLDS.columns`; `--list` prints the rules.

| Rule | Reads | Fires when | Cannot see |
| --- | --- | --- | --- |
| `target.counter` | matrix.* | A target of `++` or `+` is not met and the top of the interval is still below (serious when two grades down). | Cells without a target; whether one lane was a fair test. |
| `strong.weakness-gone` | matrix.* | The target is `-` but the measurement is clearly `+` or `++` (plain gun: look; `++`: serious; a specialised build: note). | Whether the weakness matters in waves. |
| `strong.unrelated` | matrix.* | Clearly 130% or more against 3 or more enemies whose target is `~` or `-`. | Enemies without a target. |
| `strong.neutral` | matrix.*, invest.*, support.* | A neutral column clearly at or above 200% (serious in two). | Unmarked columns; it ignores intended ones. |
| `strong.across`, `weak.equal` | invest.equal, forms, keystones, search | Clearly above (or below) the median of comparable builds in 75% of 3 or more scenarios (serious at 90% with none the other way). | Scenarios not run. |
| `strong.synergy` | support.synergy, support.limits | An interaction clearly on the good side and at least the larger single gain (serious at twice); a later copy clearly gaining more; an interaction rising at every step. | Pairs not run. Copies also add plain firepower. |
| `strong.immobile` | any | Enemies held 90% or more of the time (serious at 99%), or stuck at the end. | Slowing that is not holding. |
| `strong.gold` | progress.economy, progress.game | Half the gold unspent, or the price of 3 towers in hand, for 3 waves running (serious at 6); half unspent at the end. The economy-focused policy's findings are notes, because it saves on purpose. | Why a policy saves. |
| `strong.boss` | progress.waves | A boss wave no harder than the median of the 5 ordinary waves before it, when those let something through. | The boss alone. |
| `strong.persistent` | matrix, invest, support | 60% lasting damage on a clearly strong build (needs a `lastingShare` column). | |
| `strong.cheap` | invest.marginal | A step costing no more than its tower's median step with 3 times the median gain per cost (serious at 5). No ratio when half the group's steps or more are not clearly above zero: the median is then an insignificant reference. | |
| `weak.role` | invest.*, support.*, matrix.element-enemy | Clearly below 90% in the intended scenario (serious below 65%); element cells against the enemies the element's own text names. | |
| `weak.negligible` | support.counterfactual, support.opportunity, invest.marginal | A gain surely under 5% or 5 points (not at the ceiling); a support clearly worse than another tower on its pad on some figure and better on none. On marginal tables the step's gain per cost must also be clearly under a third of its tower's median step (one point adding a little is normal). "No clear gain" alone never fires. | |
| `weak.zero` | invest.*, matrix.*, support.* | An exact zero: no threat eliminated in a situation (serious in an intended situation; look in half or more of at least 3 situations); a damage per point or a gain of exactly 0 on every seed where there was room to gain (look; one serious finding when every such row of a group is zero); an element branch dealing no damage on one carrier while it does on another (look). | Whether the zero comes from the game or from a scenario the build cannot reach. |
| `weak.rare` | any | A mechanic under 2% of attacks or of time, or never over 3 or more runs. | Whether the scenario gave the mechanic its chance. |
| `weak.formation` | matrix.formation | Strong in a dense column, below 65% in every realistic one. | |
| `weak.fading` | curve tables | From 90% of the median to clearly below 65% as the game goes on. | |
| `weak.dominated` | invest.forms, keystones, search | A branch strictly dominated within its group (tolerance: the noise and 2%). Scores are one family of per-situation columns (`threatShare:`, then `share:`, then `rel:`); tables without such a family are skipped. The plain gun and the bare element are the reference, not a branch. | |
| `wave.kind` | progress.waves, progress.game | A kind of wave (the row's `kind`) whose mean difficulty lies 15 points or more above the median of the other kinds: ONE finding that compares the kind with the others, says what share of all gate lost falls in its waves and where most, and how many of the large steps lead into it. Look for boss waves (a step is intended there; its size is for a person to judge); serious for another kind at twice the gap. | |
| `wave.step` | progress.waves, progress.game | The next measured wave (at most 1 apart) clearly harder by 15 points of a share, or twice (serious at twice that; a fall: never). Steps into a kind reported by `wave.kind` are not listed again; steps into boss waves elsewhere are one note per table. | Waves further apart. |
| `threat.cost` | progress.threat | With a portfolio table (the game's column and one column per defence): 3 in 4 defences or more (at least 3) measure 1.5 times the game's cost or more on the same side; serious when every one of them is 2 times apart. A bound counts only on its own side. Otherwise: the game's cost 1.5 times the measured cost either way, outside the interval or the range of every defence (fewer than 3 defences: at most look). Formations by factor. Never across units. | |
| `source.differ`, `limit.outside` | CONFIG's facts | Two sources disagree; a game limit lies outside the brief's starting value. Notes: facts for the owner, not defects. | |

## What it does not do

- It never proposes or changes a number.
- It runs no fights.
- It does not correct for many comparisons beyond the stricter level and the luck estimate.
- It reads columns by key. A benchmark with a new key is taught to it by adding the key in `thresholds.ts`.
- A figure's provenance is measured, derived, target, hypothesis, or game (a number of the game's own data).

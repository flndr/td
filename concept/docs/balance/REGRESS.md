# Regression and stress

Owner: REGRESS. Code: `src/rpg/balance/regress/` (browser-safe: the suite, figures, comparisons, baselines' shape,
the benchmark results), the commands `src/rpg/balance/commands/regress.ts` and `stress.ts` (files and processes),
the stored scenarios `balance/scenarios/regress/` and `balance/scenarios/stress/`, the baselines
`balance/baselines/`, the test `tests/balance_regress.test.ts`, and the manual workflow
`.github/workflows/balance.yml`. The owner's brief: sections 6.2 (stress benchmark), 9.6, 23, 24 and 27.

## What it gives

- **A regression suite**: 66 stored scenarios that cover the lists of the owner's brief section 23, each run on the
  game's own fight (through `runBatch`, like every other run) on fixed seeds, and compared with a stored
  **baseline**.
- **Two classes of check.** Exact checks (functional invariants) FAIL at once: the end state's hash against the
  baseline's, threat that adds up, damage that adds up, gold that adds up, nothing dropped where nothing should be,
  and (with `--twice`, always in `--ci`) two runs of the same thing giving the same result. Figures (time, enemies
  eliminated and escaped, threat, gate lost, damage, gold, and each scenario's own) are compared with tolerances:
  beyond the warn limit they WARN, beyond the fail limit they FAIL.
- **Explicit baseline updates** with a reason, recorded in each baseline file's history. A normal run never writes a
  baseline.
- **A stress and performance benchmark** (`stress`): the extreme scenarios of sections 6.2 and 23, their counted
  peaks and dropped effects, and their timings as ratios to a calibration scenario run in the same process.
- **Running without a person**: `regress --ci` (one line, a JSON summary, the exit code) and a workflow started by
  hand.
- Both commands also write a `BenchmarkResult` (kinds `regress.balance`, `regress.stress`) to
  `balance/out/bench/<kind>/<id>.json` for FINDINGS and REPORTS.

Every figure is **measured** in the game's fight; verdicts and changes are **derived**. Nothing here is a target.

## Quick start

```
bun scripts/balance.ts regress                 # the whole suite: 2 s on a quiet machine, 12 s at a load of 3 per core
bun scripts/balance.ts regress --quick         # the four scenarios the test runs
bun scripts/balance.ts regress --section=elements --all
bun scripts/balance.ts regress --ci            # for machines: one line, balance/out/regress/summary.json, exit code
nice -n 15 bun scripts/balance.ts stress --quick
nice -n 15 bun scripts/balance.ts stress       # every stress scenario, three repeats each
```

A whole run prints (measured, this machine):

```
regress: 77 scenarios, 229 runs in 4.8 s (2 jobs); configuration production 2f2bb0047fcd69ef
engine c8a9a0503b48a2f5, the same as every baseline's: ANY difference of an end state is a determinism failure
  base      10 scenarios: 10 pass, 0 warn, 0 fail
  forms     28 scenarios: 28 pass, 0 warn, 0 fail
  elements  14 scenarios: 14 pass, 0 warn, 0 fail
  enemies   9 scenarios: 9 pass, 0 warn, 0 fail
  balance   16 scenarios: 16 pass, 0 warn, 0 fail

every one of 3141 checks passed (1825 exact checks, 1316 figures and relations within their warn limits)

result: PASS (77 pass, 0 warn, 0 fail; 0 failed and 0 warned checks of 3141)
```

## What the suite covers

Section 23 of the owner's brief, one stored scenario (or more) per item; the files are
`balance/scenarios/regress/{base,forms,elements,enemies,balance}.json`, the list with each scenario's own figures
is `SUITE` in `src/rpg/balance/regress/suite.ts`.

| Section | Scenarios | What each guards (its own figures, beside the standard ones) |
| --- | --- | --- |
| Base combat | `rg-base-direct`, `-rate`, `-targeting`, `-projectiles`, `-armour`, `-shields`, `-movement` | direct damage and critical hits; attack frequency (attacks, seconds firing); target selection (switches, damage to the Juggernauts under Strongest); projectile flight (missed shots and their damage); armour (damage armour took); shields and their return (shield removed and regained); enemy movement (seconds to the gate per kind, tiles walked) |
| Forms and synergies | `rg-form-<gun>-<form>` for all 18 forms; `rg-syn-gunner-arc`, `-cannon-missile`, `-railgun-arc` | each form at level 20 against one mixed group of wave 30 (attacks, effective damage a second, kills); three pairings with their first synergy at level 25 (damage of the second weapon and of keystones, or the blast damage) |
| Elemental mechanics | `rg-el-buildup-frost`, `-stacks-poison`, `-duration-fire`, `-ondeath-poison`, `-threshold-electricity`, `-spread-fire`, `-spread-radiation`, `-zones-poison`, `-zones-corrosion`, `-gravity-pull`, `-armour-corrosion`, `-healcut-radiation`, `-percent-void` | build-up, thresholds and freezes; damage over time; burning time and threshold explosions; spreads on death; threshold blasts; spreading and its generations; zones made and their seconds; Gravity's pull (orders, tiles); armour regained through shred; healing prevented; percentage-health damage. Level-40 towers against enemies whose health (and for one, speed) is set by hand so the mechanic has time to show |
| Enemy mechanics | `rg-en-healing`, `-regeneration`, `-protection`, `-cloaking`, `-spawning`, `-modifiers`, `-boss-harvester`, `-boss-colossus`, `-boss-hive` | healing received; regeneration and shield return; damage protection took; cloaking (targets lost, seconds without a target); offspring released per parent; every modifier and the three tiers; three bosses (seconds alive, damage taken, the Colossus's phases, the Hive's young) |
| Balance | `rg-ctr-*` (three counter pairs), `rg-inv-*` (two equal-investment pairs), `rg-wave-05`, `-15`, `-25`, `-35`, `rg-game-generalist`, `rg-game-economy` | natural counters and equal investment as **relations** (below); campaign waves 5, 15, 25 and 35 against a defence of their level; gold over waves 1 to 8 played by two policies (gold at the end, spent on towers and training, towers built) |

**Plasma, the seventh gun: eleven scenarios, in the suite since 13 December 2026.**
`balance/scenarios/regress/plasma.json` holds `rg-base-plasma-shot` (the shot and its misses),
`rg-base-plasma-shields` (shields at x2.5: shield removed and regained), `rg-base-plasma-disrupted` (a plain Plasma
beside the top of the straight lane and a plain Gunner further down against Sentinels: the shield and health the
Gunner removes, the shield the Sentinels regain), `rg-form-plasma-lance`, `-field`, `-storm` (the standard form
scenario), `rg-form-plasma-lance-shields` (the Lance against Sentinels and Guardians), `rg-lend-plasma` (a Missile
Launcher with Plasma Mastery and its lane, no synergy: the damage of the second weapon), `rg-syn-plasma-arc`
(Charged Plasma), `rg-syn-railgun-plasma` (Plasma Slugs) and `rg-el-plasma-frost-field` (Frost on the Plasma Field:
build-up, freezes, zones, frost damage). Their entries are the `PLASMA` block of
`src/rpg/balance/regress/suite.ts`; `SUITE` is the 66 scenarios of the six older guns followed by these eleven, 77
in all. In `rg-syn-railgun-plasma` the limit of eight zones a tower drops six of the pairing's fields, so that entry
has `noDrops: false` and the count is guarded as a figure.

**The references were remade on 13 December 2026, on the owner's word**, after Plasma and the take-back and
train-all commands. Of the 66 older scenarios, 63 kept every end state and every figure. `rg-base-armour` and
`rg-el-armour-corrosion` kept every figure and changed only their end-state hash (the state hash now covers tag ids
instead of the order tags were registered in). `rg-game-generalist` changed because the generalist policy now also
plays Plasma (time to stop 108.29 to 143.93). In the stress suite `st-late-waves` changed its hash only and
`st-long-game` changed for the same reason as the generalist's game.

**Standard figures** of every scenario (means over its seeds): time to stop, cleared (share of seeds), enemies
eliminated, escaped and left, offspring born, threat eliminated and escaped, gate lost, damage dealt, kills, gold
earned, waves cleared, effects dropped, and each tower's damage when there are two or more.

**Relations** (`RELATIONS`): the ratio a / b of one figure of two scenarios, against the same ratio of their
baselines. Cluster Cannon against Hypervelocity Railgun on Swarm, Mass Driver against Gatling on Juggernauts,
Hypervelocity against Gatling on Bulwarks, four plain Gunners against one trained Gatling for 1500 gold, three plain
Cannons against one trained Heavy Cannon for 2500 gold (time to clear), and wave 35 against wave 25 (threat
eliminated). The ratio has its own tolerance, and a flip of which side is better always warns.

Seeds: 1, 2 and 3 (games: 1 and 2), stored in each baseline; a run uses its baseline's seeds.

## How to read a failure

The table lists every check that did not pass: `scenario | figure | baseline | now | change | verdict`, then a
"why" line each, then notes. The first lines say what a difference means:

- `engine <hash>, the same as every baseline's`: the sources under `src/rpg/{sim,data,model}` are those the
  baselines were made with. **Any** changed end state is then a **determinism failure** ("DETERMINISM FAILURE: the
  same engine, configuration, scenario and seed gave another end state; this should never happen"): a bug of the
  engine or the runner, never a balance change. Look for unseeded randomness, iteration over unordered maps, state
  kept between runs.
- `the engine CHANGED`: someone edited the engine since the baselines were made. Edits that change no outcome (a
  telemetry hook, a same-value move) leave every end state as it was: the suite passes. A changed end state then
  says "the outcome changed, and the engine changed with it: this needs a look". If the change is intended (a
  number changed on purpose), update the baselines (below); if not, it is a regression.
- `run with the configuration '<id>' against a baseline of 'production'` (`--config=<id>`): the end states are
  expected to differ (verdict CHANGED, not a failure); the figures show the drift, judged by the tolerances. This
  is how a proposed configuration is checked against the suite.
- `the scenario changed since its baseline was made`: someone edited a stored scenario; remake its baseline.
- `no baseline`: a new scenario; make its baseline.
- An invariant (`threat adds up`, `damage adds up`, `gold adds up`, `telemetry damage equals the fight's`,
  `nothing dropped`) fails whatever the baseline says: the engine's own accounting is broken, or a limit dropped an
  effect where none should be dropped.

A figure's verdict comes from STATS `checkTolerance`: each limit is the larger of an absolute amount and a share of
the baseline. Runs are exact, so a count that moves by one is a real change and warns; the fail limits are where a
change is too big to wave through without a person. Built-in limits (`DEFAULT_TOLERANCES` in
`src/rpg/balance/regress/figures.ts`): time warns beyond 0.1 s or 2% and fails beyond 1 s or 15%; enemy counts warn
at any change and fail beyond 1 or 10%; escapes fail beyond 1 or 25%; gate lost warns beyond 0.05 and fails beyond 2
or 25%; damage warns beyond 1% and fails beyond 10%; gold warns beyond 1% and fails beyond 10%; other counts warn
beyond 2% and fail beyond 25%; relations warn beyond 5% and fail beyond 30%.

To change them, write `balance/baselines/tolerances.json` (optional; what it leaves out keeps the built-in limits):

```json
{
  "format": "bfg-regress-tolerances", "version": 1,
  "description": "Why these limits.",
  "byFigure": { "time": { "warn": { "absolute": 0.2, "relative": 0.03 }, "fail": { "relative": 0.2 } } },
  "byUnit": { "damage": { "warn": { "relative": 0.02 }, "fail": { "relative": 0.15 } } },
  "byScenario": { "rg-game-generalist": { "goldEnd": { "warn": { "relative": 0.05 }, "fail": null } } },
  "relations": { "warn": { "relative": 0.1 }, "fail": { "relative": 0.5 } },
  "stress": { "ratio": { "warn": { "relative": 1 }, "fail": { "relative": 3 }, "direction": "increase" } }
}
```

The exit code is 1 only when something FAILS; warnings print and exit with 0.

## Updating a baseline (and when)

```
bun scripts/balance.ts regress --update --only=rg-base-armour --reason="Bulwark armour 8 to 9, the owner's decision of ..."
nice -n 15 bun scripts/balance.ts regress --update --reason="remade after the engine round"     # every baseline
nice -n 15 bun scripts/balance.ts stress --update --reason="remade after the engine round"      # the stress ones
```

`--update` runs the scenarios fresh and rewrites their baseline files. It is refused without `--reason`, under
another configuration than production (baselines are the game's own numbers), and when a run breaks an invariant
(a broken run never becomes a baseline). Each file keeps its history (the last 50 updates): the date, the reason,
the engine, configuration and scenario hashes before and after, the end states before and after, and every figure
that changed with its old and new value. The output says for each file whether its end states stayed the same or
CHANGED. `--seeds=1..5` with `--update` changes the stored seeds.

When: after a change of the game's numbers or rules that was meant (the suite told you what moved; read the table
first), after editing a stored scenario, and once after a round of engine edits that changed no outcome, so that
the baselines carry the new engine hash and a later difference is again a determinism question. Never to make a
failure go away that nobody understands.

## Adding a scenario

1. Write it in one of the files of `balance/scenarios/regress/` (an id starting with `rg-`; `bun scripts/balance.ts
   run regress --list` checks it). Keep it small: a few seconds of fight, a level and wave that let the mechanic
   happen. Hand-set `hp` is fine for a mechanic that needs time.
2. Add a `SuiteEntry` to `SUITE` in `src/rpg/balance/regress/suite.ts`: its section, what it covers, and the figures
   it guards beyond the standard ones (`extra`: a dotted path into the run's result, such as
   `telemetry.elements.fire.explosions.count`; an element or enemy kind that did nothing reads 0). Set
   `noDrops: false` if the limits may drop effects in it. Check that each extra figure is above 0 in the baseline:
   a mechanic scenario that never shows its mechanic guards nothing.
3. `bun scripts/balance.ts regress --update --only=<id> --reason="new scenario: <what it guards>"`.

Stress scenarios go to `balance/scenarios/stress/` (ids `st-`) and `STRESS` in the same file.

## Stress and performance

```
nice -n 15 bun scripts/balance.ts stress --quick
```

The extreme scenarios (`balance/scenarios/stress/stress.json`), all with full telemetry:

| id | what |
| --- | --- |
| `st-calibration` | the reference: four towers at level 15 against 120 Grunts of wave 30, an everyday load |
| `st-swarm-cap` | 450 Swarm of wave 90 let out within nine seconds against four plain towers: the board at the cap |
| `st-late-waves` | campaign waves 80 and 81 on top of 300 Swarm: the campaign's own cap (420 alive) holds the waves back |
| `st-zones` | eight zone builds at level 40 (poison, corrosion, fire, frost, electricity, void) against 240 Grunts |
| `st-chains` | fire combustion, electricity chain reaction, radiation contagion, poison infection, fire wildfire against 300 dense Swarm |
| `st-mass-deaths` | four Cluster Cannons against 300 Swarm let out together, Splitters and Carriers releasing offspring on death |
| `st-support` | 20 Medics and 15 Guardians among 120 Grunts |
| `st-gravity` | five Gravity towers (every branch) and two area towers |
| `st-elites` | elite and champion Bulwarks, Juggernauts, Grunts and Sentinels with modifiers |
| `st-bosses` | the Colossus, the Overlord and the Hive of wave 130 together |
| `st-long-game` | waves 1 to 50 played by the generalist policy (about 69,000 ticks) |

For each it reports ticks, peaks (enemies, projectiles, weapon fields and links, element zones, statuses alive,
actions in one tick, delayed actions, element triggers waiting, offspring waiting: the telemetry's performance
section, counted, so deterministic), effects dropped by reason (the limits at work), milliseconds a tick (average and
worst), and the process's largest heap during the run (memory where measurable: sampled once a second of fight
time; it includes the runner itself).

**What the timings are compared with.** Raw milliseconds differ between machines and with the load, so they are
shown but never judged. The judged figure is the **ratio** of a scenario's milliseconds a tick to the calibration's,
measured in the same process: two untimed runs warm the engine up, the calibration runs five times (three with
`--quick`) and once more before every scenario, and its median is the reference. Only a slowdown counts: the ratio
warns at twice its baseline and fails at four times; the worst tick (dominated by garbage collection and the
compiler) only warns, at four times. The counted figures (peaks, ticks, dropped effects) are compared like the
regression's and are machine-independent. The heap warns at most.

On this machine (4 cores shared with about ten other agents, a load of 1 to 4 per core) the calibration runs at
0.005 to 0.009 ms a tick, and at a load of 4 per core two runs a minute apart gave ratios that differed by up to a
factor of two (`st-zones`: 5.9 at the baseline, 13.4 in the next quick run, a warning): read a warning on a busy
machine as "run again when it is quiet", and a failure as worth a look. `stress` prints the load
per core at the start and the end.

`stress --quick` (the calibration and four scenarios, once each) takes about 5 seconds; the full setting (three
repeats each) about 15 to 25 seconds.

## Running without a person

`bun scripts/balance.ts regress --ci` runs the whole suite twice (determinism), prints one line, writes the summary
(`bfg-regress-summary`: status, counts, every failure and warning with its reason, the engine hashes) to
`balance/out/regress/summary.json` (or `--summary=file`), the benchmark result to `balance/out/bench/`, and exits
with 1 on a failure. `stress --quick --ci` does the same for the stress benchmark.

`.github/workflows/balance.yml` ("Balance regression") runs it on GitHub, **only when started by hand** (Actions,
Run workflow; never on push, as this branch gets many work-in-progress commits), with the same Bun as the Pages
workflow (1.4.4), optionally with the stress benchmark's quick setting, and uploads the summaries and benchmark
results. `bun test` runs a small slice (`tests/balance_regress.test.ts`, about 1.5 s): four scenarios against their
committed baselines, an update round trip in a temporary folder, a changed configuration caught, a wrong hash
failing at once, and the stress ratios on made-up timings.

## What it does not do

- It never changes a game number and never decides whether a change is good: it says what moved and by how much.
- It does not run the matrices, the equal-investment search or full campaigns (MATRIX, INVEST, PROGRESS): its
  scenarios are a fixed sample chosen to stay stable and quick.
- It does not explain a determinism failure; it says which scenario and seed, and `bun scripts/balance.ts simulate
  <id> --seed=N --fresh` repeats it.
- Hand-made enemies are not held by the enemy cap (450), so `st-swarm-cap` lets out exactly 450; the campaign's cap
  is exercised by `st-late-waves`.
- Memory is the process's heap, not the fight's own (the engine has no portable figure).
- `regress` takes `--seeds` only with `--update`: a normal run uses each baseline's seeds, as there is nothing to
  compare other seeds with. `stress` runs seed 1 only and ignores `--jobs` (timings need one process).

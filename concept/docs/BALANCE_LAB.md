# The balancing framework

A measuring instrument for BFG. It simulates anything that can be balanced (guns, forms, elements and their
keystones, enemies, modifiers, formations, bosses, waves, the economy, synergies) on the game's own fight, the same
way every time, and turns the results into tables, findings and reports. It was built from the owner's brief
(`concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md`); how it was built is in `concept/docs/next/BALANCE_BUILD.md`.

**It measures. It never changes a game number.** Findings are things for a person to look at, each with the command
that reproduces it. What to do about them is the owner's decision.

## The three rules it keeps

1. **No game number changes.** The numbers in `src/rpg/data/**` and `src/rpg/sim/rules.ts` are the game. A
   "configuration" is a named set of changes that lives beside the game and is applied only inside a simulation.
2. **One combat engine.** Every run is the game's fight (`src/rpg/sim`), stepped without drawing, sound or waiting.
   Nothing about damage, armour, shields, statuses, movement or waves is computed a second time anywhere.
3. **Reproducible.** The same scenario, configuration and seed give the same result, bit for bit: the end state has
   a hash and so has the result. Measuring changes no outcome, and running in parallel changes none either.

## Try it

```
bun scripts/balance.ts                                   # every command with one line of help
bun scripts/balance.ts simulate gunner-vs-grunt          # one stored scenario
bun scripts/balance.ts run examples --seeds=3 --jobs=2   # a folder of scenarios, three seeds each
bun scripts/balance.ts policies play --policy=generalist --seed=1    # one full game by one kind of player
bun scripts/balance.ts matrix tower-enemy --quick        # guns against enemies, the short version
bun scripts/balance.ts findings                          # what the results say a person should look at
bun scripts/balance.ts report --summary                  # the report: balance/out/report/summary.html and report.html
bun scripts/balance.ts regress                           # has anything moved since the stored baselines?
```

Every benchmark has a `--quick` setting (under a minute) and a full setting (minutes; the guides give the times).
Results go to `balance/out/` (not kept in git); small summaries of report runs go to `balance/history/`.

## The parts, and where each is explained

| Part | What it gives | Guide |
| --- | --- | --- |
| Scenarios and running | A scenario as a small JSON object (board, towers by build key, enemies or campaign waves, seed, when to stop); `simulate`, `run`; batches in parallel with a cache; recording a real session and replaying it. | `balance/SCENARIOS.md` |
| Telemetry | What the fight counts while it runs: damage attempted, to health, to shields, overkill, stopped by armour; per tower, per enemy kind, per element; threat in and out; the economy; speed. A state hash. Switching off one tower's element or mechanics. | `balance/TELEMETRY.md` |
| Configuration | About 6,190 numbers of the game, each with a path; snapshots with a hash; applying a set of changes for a run and restoring; the design targets as data (the owner's table of guns against enemies, the brief's bands and hypotheses). | `balance/CONFIG.md` |
| Statistics | Summaries, intervals, paired comparisons over the same seeds, "is this more than noise", ratios that refuse a zero reference, bands, dominance, the interaction value. | `balance/STATS.md` |
| Player policies | Eight kinds of player that play whole games by the game's rules (generalist, specialist, swarm, heavy, control, synergy, economy, a scripted reference), and scripted build sequences. | `balance/POLICIES.md` |
| Guns and elements against enemies | Every gun and form (seven guns since Plasma, 13 December 2026), every element and branch, against every enemy and against formations; the grades beside the owner's targets (Arc and Beam share the owner's "Arc / Beam" column, Plasma has its own). | `balance/MATRIX.md` |
| Equal investment | The same budget spent differently; the 21 forms (seven guns, three each); the 24 keystones; what each step adds for what it costs; a search for builds that beat the rest. | `balance/INVEST.md` |
| Support and synergy | What a tower adds beyond its own damage (the same defence with and without its effects); what choosing it costs; whether two things help or hinder each other. | `balance/SUPPORT.md` |
| Waves, games, threat, economy | The difficulty of each of the 100 waves against the boards players really have by then; full games by every policy; what each enemy really costs a defence, beside the game's threat cost; gold, unlocks, buying against training. | `balance/PROGRESS.md` |
| Findings | Rules that read the results and flag candidates for review, by severity, with reproduction commands. | `balance/FINDINGS.md` |
| Reports | A summary page to read on a phone, the full report, CSV per table, a JSON bundle, comparison of two configurations or of two points in time. | `balance/REPORTS.md` |
| Regression and stress | 66 stored scenarios with baselines: exact checks that fail at once, figures that warn or fail by tolerance; extreme scenarios and their timings; one command for a machine to run. | `balance/REGRESS.md` |
| Balance Lab | A developer page that runs the same framework in a browser: build a scenario, change numbers in a candidate configuration, run both side by side, see the result. | `balance/LAB.md` |

(The guides are in `concept/docs/balance/`.)

## Three jobs, start to finish

**"Is gun X good against enemy Y?"** Write (or copy) a scenario with one tower and a stream of that enemy, run it
with a few seeds, read the tower's effective damage, overkill and the share of threat eliminated. Or run the
matrix with a filter: `bun scripts/balance.ts matrix tower-enemy --gun=railgun --enemy=bulwark`.

**"What would this change do?"** Put the change in a configuration file (`balance/configs/<id>.json`: a list of
paths and values; `config show <prefix>` finds the paths, `config validate` checks the file). Run the benchmarks
that matter with `--config=<id>`, then `compare-configs --baseline=production --candidate=<id>` shows the numbers
that differ and every measured difference with its verdict. The game itself is untouched until a person edits its
data files.

**"Did something move?"** After any change to the game, `bun scripts/balance.ts regress`. A difference without a
change of the engine is a determinism failure and fails at once. A difference with one is shown figure by figure.
When the change was intended: `regress --update --reason="..."`.

## What it cannot tell

- The eight policies are plausible players, not people. A game a policy wins can still feel bad, and the other way
  round. Simulation is evidence; playing is the judgement.
- A table is only as fair as its scenarios. The first round of measurements showed this twice: a "boss" test made
  of 48 mini-bosses walking nose to tail tested a crowd, and a grade taken relative to a column where everything
  was already cleared made every gun look the same. Each guide says how its scenarios are sized.
- Targets are the design's hopes and the brief's numbers are hypotheses. Where two sources disagree the framework
  shows both and does not choose.

## What the first round found in the game itself

Two defects, both fixed with tests (commit "Two defects found by the balancing measurements"):

- A Beam on Strongest, its default mode, was driven off its target four times a second by its own damage and never
  built focus. A tower that builds focus or Lock now keeps a valid target: on Strongest only an enemy stronger than
  the target at full strength takes over; on Shielded it is kept while its shield is up.
- Element build-up was divided by the fire rate bought, not the rate fired at the gun's rhythm band. A Gatling built
  30 a second where the texts say 40.

Everything else it found is measurement for the owner to read: the reports, and the lead's notes of the day in
`concept/docs/LEAD_NOTES.md`.

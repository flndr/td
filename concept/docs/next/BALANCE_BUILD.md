# The balancing framework: the lead's build brief

The owner's brief is `concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md` (read it whole before you start). This file
says how we build it here: what already exists, what is fixed, who owns which files, and the rules. Where the two
disagree, the owner's standing rules and `concept/docs/BFG_OWNER_DECISIONS.md` come first, then the owner's brief,
then this file.

## What the owner wants, in one paragraph

A measuring instrument, not a tuning pass. Everything that can be balanced (weapons, forms, elements and their
keystones, enemies, modifiers, formations, bosses, waves, progression, economy, synergies) can be simulated on the
real game engine, reproducibly, and compared through structured results and reports. Findings are recommendations
for the owner. **Nobody changes a game number.**

## Three rules that end the work if broken

1. **No game number changes, no tuning.** The owner's words: "Don't do balance passes all the time." The values in
   `src/rpg/data/**` and `src/rpg/sim/rules.ts` stay exactly as they are, and so does every outcome of the engine.
   The lead holds golden outputs made before this work and compares them after every engine change. Allowed edits
   to the engine and the data are only these, and each one is listed in your report:
   - telemetry hooks that change no outcome (rule 3);
   - moving a literal number into data or into a tunable object **with the same value**;
   - a limit of a kind the engine did not have, whose default is "no limit" (so nothing changes).
   The numbers in the owner's brief (threat table, bands, caps, sections 12 to 14) are **hypotheses and targets**.
   They are stored as targets beside the framework and never applied to the game.
2. **One combat engine.** Every simulation runs the game's fight (`createFight` / `createTestFight` in
   `src/rpg/sim`). The framework never re-implements damage, armour, shields, statuses, movement or waves.
   "Theoretical" figures come from the tower's sheet (`TowerView.sheet`), not from formulas of our own.
3. **Reproducible.** The same scenario, configuration and seed give the same result, bit for bit: the same state
   hash at the end and the same result hash. Telemetry on or off changes no outcome. Running in parallel changes no
   outcome. All randomness of the framework itself is seeded.

## What already exists (use it, do not rebuild it)

- **The fight is already headless and deterministic.** `src/rpg/sim/fight.ts` (`createFight`, `createTestFight`,
  `loadFight`), a fixed tick (`TICK = 1/60`), a seed (`FightOptions.seed`), `step()` for exactly one tick, `run(n)`,
  and `frame(realSeconds)` for the game (as many ticks as real time asks, at most 8 a call). The read side and the
  commands are in `src/rpg/sim/contract.ts` (`FightView`, `TowerView`, `EnemyView`, `FightCommands`, `FightTest`:
  `spawn`, `addGold`, `setLevel`, `strike`, `giveAbilities`).
- **Meters and counts:** `TowerView.dealt`, `kills`, `spent`, `dealtBy`, `meter` (damage by build source and by
  mechanic, no overkill); `FightStats` (`kills`, `leaked`, `goldEarned`, `dealt`, `dropped`, `droppedBy`); the event
  stream (`subscribe()`, `FightEvent`: hit, kill, leak, heal, offspring, element events ...).
- **Bots and an older instrument:** `scripts/rpg-bots.ts` (policies none, casual, human, specialist, hybrid, tall;
  `runBot`, `buildWish`, `spendWish`, `BuildSpec`) and `scripts/rpg-balance.ts` (build keys such as
  `cannon/spec/heavy/el:poison:wasteland+rupture`, `parseBuild`, `profile`, `elements`, `pair`, scenarios dense,
  stream, runners, healed, shield, tank, tank8). Reuse the build keys: they are the way a tower's build is written
  everywhere in the framework.
- **Data:** `src/rpg/data/` (`WEAPONS`, `PAIRS`, `ELEMENTS`, `ENEMIES`, `BOSSES`, `MODIFIERS`, `TIERS`, `ARMOUR`,
  `RULES`; waves, threat costs, formations, budget and curves in `src/rpg/data/waves/index.ts`), and the engine's
  rules in `src/rpg/sim/rules.ts` (`LIMITS`, `CAPS`, `ELEMENT_LIMITS`, `STATUS_RULE`, economy and pace constants,
  curves). The campaign's waves: `campaignWave(n)` in `src/rpg/sim/waves`.
- **The model:** `src/rpg/model` (sheet, offers, buy, pickSecondary, pickElement, lint).
- **Guides of the earlier rounds:** `concept/docs/next/ENEMIES_BUILD.md`, `concept/docs/next/ELEMENTS_BUILD.md`.
- **Threat already exists in the game** (`ARCHETYPES[...].threat` and the modifiers' `threatMult` in
  `src/rpg/data/waves/index.ts`). Those are the game's values. The table in the owner's brief (section 12.1) differs
  from them and is a hypothesis to compare against measurements.
- **The owner's decisions that touch this:** the game has six guns (no Plasma: leave that row of the brief's table
  out); "the owner's table of guns against enemies is the target" (the table is in
  `concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md`; Arc and Beam cover its "Arc / Beam" column together). The table in
  the balancing brief (section 13) is a second statement of the same intent: store both as targets and report where
  they differ; do not choose between them.

## Words (one meaning each)

- **scenario**: one fully described situation to simulate (board, towers, enemies or waves, seed, when to stop).
- **configuration** (config): a named, versioned set of changes to the game's numbers, applied over the game's own
  data for a simulation. The game's own data with no changes is the configuration `production`.
- **run**: one scenario simulated once with one seed and one configuration. **result**: what a run gives back.
- **batch**: many runs. **benchmark**: a batch with a purpose and a table as its output.
- **target**: a number or grade the design hopes for. **baseline**: a stored result to compare later results with.
- **finding**: something the framework flags for a person to look at, with everything needed to reproduce it.
- **investment**: what a tower cost, kept as separate amounts: gold (price, training), weapon points, element
  points, level and experience, and the pad it stands on. Never merged into one number unless a report says how.

## Where things go, and who owns them

Nobody edits another owner's files. If you need a change there, tell the lead (a message, or your report).

| Area | Owner | Files |
| --- | --- | --- |
| Engine telemetry | ENGINE | `src/rpg/sim/telemetry.ts` (new), the hooks in `src/rpg/sim/**` (fight, elements core, enemies core, waves), `src/rpg/balance/telemetry/**` (the collector that turns the raw counts into the structured result), `tests/balance_telemetry.test.ts`, `concept/docs/balance/TELEMETRY.md` |
| Configuration | CONFIG | `src/rpg/balance/config/**`, `src/rpg/balance/targets/**`, `balance/configs/**`, the smallest possible edits in `src/rpg/sim/rules.ts` and `src/rpg/data/**` that make a number reachable (same value), `tests/balance_config.test.ts`, `concept/docs/balance/CONFIG.md` |
| Scenarios and running | RUNNER | `src/rpg/balance/scenario/**`, `src/rpg/balance/run/**`, `src/rpg/balance/io/**` (everything that touches files or processes), `src/rpg/balance/commands/{simulate,run,replay}.ts`, `scripts/balance.ts`, `balance/scenarios/**`, the `balance` script in `package.json`, `.gitignore` lines for `balance/`, `tests/balance_run.test.ts`, `concept/docs/balance/SCENARIOS.md` |
| Statistics | STATS | `src/rpg/balance/stats/**`, `tests/balance_stats.test.ts`, `concept/docs/balance/STATS.md` |
| Player policies | POLICIES | `src/rpg/balance/policy/**`, small exports in `scripts/rpg-bots.ts`, `balance/policies/**`, `tests/balance_policy.test.ts`, `concept/docs/balance/POLICIES.md` |
| Tower and element matrices | MATRIX (second wave) | `src/rpg/balance/bench/matrix/**`, its commands, its test and guide |
| Equal investment, forms, keystones | INVEST (second wave) | `src/rpg/balance/bench/invest/**`, its commands, test, guide |
| Support and synergy | SUPPORT (second wave) | `src/rpg/balance/bench/support/**`, its commands, test, guide |
| Waves, full games, threat, economy | PROGRESS (second wave) | `src/rpg/balance/progress/**`, its commands, test, guide |
| Findings | FINDINGS (second wave) | `src/rpg/balance/findings/**`, its commands, test, guide |
| Reports | REPORTS (second wave) | `src/rpg/balance/report/**`, its commands, test, guide |
| Regression and stress | REGRESS (second wave) | `src/rpg/balance/regress/**`, `balance/baselines/**`, its commands, test, guide |
| Balance Lab page | LAB (third wave) | a developer page that runs the same framework in the browser |

Commands: one file per command in `src/rpg/balance/commands/<name>.ts`, each exporting
`export const command: BalanceCommand`. `scripts/balance.ts` finds them by listing that folder, so nobody edits a
shared list. `bun scripts/balance.ts` with no arguments prints every command with its one-line summary;
`bun scripts/balance.ts <name> --help` prints its usage. Commands never ask a question: they read arguments, write
to standard output or `--out`, and exit with 0, or with 1 and a clear message.

On disk (repository root `balance/`): `configs/` (named configurations), `scenarios/` (stored scenarios),
`policies/` (scripted build sequences), `baselines/` (regression baselines), `history/` (small summaries of report
runs, committed), `out/` and `.cache/` (generated, ignored by git).

**Keep the framework runnable in a browser.** Everything under `src/rpg/balance/` except `io/` and `commands/` is
plain TypeScript with no `node:` or `Bun` imports and no file access: the Balance Lab page will run the same code in
a web worker. Files and processes are touched only in `io/` and `commands/`.

## Shapes the lead fixes (owners refine, never contradict)

- **A build is a build key** (the syntax at the top of `scripts/rpg-balance.ts`), plus a level. RUNNER moves the
  parser into the framework (the old script then imports it from there) and adds what is missing (targeting mode,
  ranks given explicitly) without breaking the existing keys.
- **A scenario** is a JSON object: id, description, config id (default `production`), mode (`micro`, `formation`,
  `invest`, `wave`, `game`, `stress`), the board (the game's board, or a lane given as waypoints: straight, bends,
  short, long), the seed, the towers (build key, level, where, targeting, what is muted), the enemies (a hand-made
  schedule of groups: archetype, count, tier, modifiers, spacing, start time, wave number for health; or campaign
  waves from..to; or both), starting gold, a policy id for full games, and when to stop (time, waves, defeat).
  Unknown fields and impossible values are refused with the path and the reason.
- **A result** is a JSON object with a schema version: the scenario's id and hash, the config's hash, the engine's
  hash (a hash of the sources under `src/rpg/{sim,data,model}`), the seed, the outcome (cleared, waves completed,
  enemies and threat introduced, eliminated, escaped, remaining, gate lost, time), the telemetry (per tower, per
  enemy kind, per element, economy, performance; the owner's brief section 9), and the end state's hash.
- **A configuration** is a JSON object: id, version, description, `basedOn` (the hash of the production snapshot it
  was written against) and `set`: a list of `{ path, value }` over the tunables registry. Applying one validates
  every path and value first and changes nothing if any is wrong.

## The first wave (in parallel)

Each of you: publish your `types.ts` **first**, before the implementation, so the others can code against it:
ENGINE `src/rpg/sim/telemetry.ts`, CONFIG `src/rpg/balance/config/types.ts`, RUNNER
`src/rpg/balance/scenario/types.ts` and `src/rpg/balance/run/types.ts`, STATS `src/rpg/balance/stats/types.ts`,
POLICIES `src/rpg/balance/policy/types.ts`. If a file you need from another owner is not there yet, do your
independent parts first and look again.

### ENGINE: telemetry inside the game's fight
- A telemetry sink the fight writes into when one is given (`FightOptions.telemetry`), with detail levels (off,
  totals, full). **Off must cost nothing measurable and on must change no outcome**: prove both with tests (same
  state hash with and without; the bots' rows unchanged) and one timing figure.
- Everything of the owner's brief section 9 that the engine can know: damage attempted, to health, to shields,
  overkill, prevented by armour, by protection, by resistance, lost to misses and dropped effects; by tower, by
  cause (attack, repeat, projectile, chain, explosion, dot, zone, element ...), by build source and mechanic, by the
  enemy's archetype; attacks, hits, targets acquired and switched, time firing, idle and without a target; per enemy
  kind spawned, killed, leaked, health and shield left at the gate, time alive, distance, time in range, healing
  received, shield and health regenerated, statuses applied, offspring; per element applications, build-up, status
  uptime, triggers, explosions, spreads and their depth, zones and their uptime, freeze and slow time, pull distance,
  armour removed, healing prevented, extra damage through vulnerability; economy (gold earned by source, spent by
  kind, experience by tower, when each unlock was reached); performance (ticks, time per tick average and worst, peak
  enemies, projectiles, statuses, zones, queue length).
- Threat: every enemy carries the threat it was bought for (offspring counted inside their parent, never twice), so
  "threat introduced, eliminated, escaped, remaining" always add up. Prove it with a test.
- A cheap, complete **state hash** of a fight (`stateHash()` on `FightTest`) for equality checks.
- A way to **switch off, for one tower, its element's effects or named mechanics** without changing its build, its
  sheet, its cost or its firing (for "what does this add" comparisons). Test fights only.
- The collector in `src/rpg/balance/telemetry/` that turns the raw counts into the structured, serialisable result.
- An inventory, in your guide, of the limit kinds the owner's brief section 14 lists: which exist in the engine
  (where, current value), which do not. Add a missing kind only if it is small and its default changes nothing;
  otherwise list it.

### CONFIG: every number reachable, versioned, validated
- A registry of tunables built from the game's own data objects (not a hand-made copy): every number of the owner's
  brief section 4 that exists in the game, each with a path, its type, its current value and, where known, bounds.
  A table in your guide of the section 4 parameters: reachable, reachable after a same-value move (do it if small),
  or not in the game.
- `snapshot()`: the whole configuration as one serialisable object with a stable hash. `diff(a, b)`.
- `applyConfig(config)`: validate everything, then change the live data in place and return a handle that restores
  it. Caches that depend on the data (sheets, wave specs) must be refreshed: find them and prove it with a test
  ("a changed damage changes the fight; restored, the fight is identical again").
- Numbers that are literals inside functions or plain exported constants (`START_GOLD`, `waveGold`, `waveBudget` ...)
  cannot be changed from outside. Make the ones section 4 asks for reachable by moving them into tunable objects
  **with identical values and identical results**; keep the old exports working. Tell the lead the list.
- Reference entities (the standard Grunt, the unspecialised Gunner) as named baselines read from the game's data.
- `src/rpg/balance/targets/`: the design targets as data, with their source: the owner's gun table, the brief's
  weapon and element expectations, the bands of section 13, the threat table of 12.1 beside the game's own threat
  costs, the starting limits of section 14 beside the game's own limits. A note of every place where two sources
  differ.
- Commands: `config show`, `config diff`, `config validate`, `config snapshot`.

### RUNNER: scenarios, running them, the command line
- The scenario and result types and their validation; scenarios as files in `balance/scenarios/`.
- `runScenario(scenario, { seed, config, detail })` on the game's fight, for every mode: single towers against
  hand-made enemies, formations, complete waves, complete games with a policy (POLICIES' interface), stress.
- Batches in parallel (processes or workers; `--jobs`, default 2) with identical results to a serial run, and a
  cache keyed by engine hash, config hash, scenario hash, seed and settings.
- **Equivalence with the game:** a recorder of a session's commands with their ticks, and a replayer. A test plays
  a short game through `frame()` with irregular real-time steps while recording, replays it with `step()`, and gets
  the same state hash. In the game's test build (`?qa`) the recorder can be switched on and its log exported.
- `scripts/balance.ts` and the commands `simulate` (one scenario or a file of them), `run` (a group), `replay`.
- A handful of stored scenarios that show each mode (the owner's brief section 6.2 examples).

### STATS: the arithmetic of comparing runs
- Mean, median, minimum, maximum, standard deviation, percentiles, sample size, confidence intervals (bootstrap
  with a seed, and a normal approximation), paired comparisons over the same seeds, "is this difference more than
  noise", effect sizes, ratios that refuse a zero or insignificant reference, and relative effectiveness against
  the median of comparable builds (the bands of section 13).
- The interaction value of section 11.5 and marginal figures of 10.5 and 16.2 as pure functions over results.
- No file access, no fight: pure functions with tests against hand-computed cases.

### POLICIES: the players that play full games
- The eight policies of the owner's brief section 17 as deterministic players of the real fight: generalist,
  specialist, swarm defence, heavy-enemy defence, crowd-control defence, synergy defence, economy-focused, and a
  reference scripted defence that follows a stored build sequence. They obey the game's rules (gold, levels, unlock
  requirements): no free resources.
- A scripted build sequence as a JSON file (`balance/policies/*.json`): what to place where, when to spend which
  point, which element, which targeting.
- Build on `scripts/rpg-bots.ts` (`runBot`, `BuildSpec`, `buildWish`, `spendWish`); export what you need from it.
  The old script and `tests/rpg_sim.test.ts` must keep working unchanged.
- A report per policy from one seed: how far it gets, what it built and when (for PROGRESS later).

## Rules for everyone

- **No git.** The lead commits and pushes snapshots while you work. Do not run `git add`, `commit`, `checkout`,
  `stash` or `reset`.
- Work in `/home/user/td`. Scratch files go to `/tmp/claude-0/s/158573741181/scratchpad/balance/<your name>/`.
- TypeScript strict. Run `bunx tsc --noEmit` and **your own** test files before you report
  (`bun test tests/balance_<area>.test.ts`). The lead runs the whole suite. If you touched the engine or the data,
  also run `bun test tests/rpg_sim.test.ts tests/rpg_campaign.test.ts tests/rpg_elements_core.test.ts tests/rpg_enemies_core.test.ts`.
- Your test file stays under about 8 seconds on this machine. Long simulations belong to commands, not to tests.
- The machine has 4 cores and many agents share it: start batches with `nice -n 10`, at most 2 jobs while building.
- Plain words in every text a person reads (commands' help, reports, guides): British spelling, no dashes as
  punctuation, no jargon without a definition. A report always says whether a number is **measured**, a **target**
  or a **hypothesis**.
- Do not write planning documents. One guide per area (`concept/docs/balance/<AREA>.md`): what it gives, how to use
  it with real commands that run, what it does not do.
- If a number of the game looks plainly broken, say so in your report with one measurement. Do not change it.

## What your report to the lead must say

1. What you built, as a list of files.
2. The commands a person can run now, each with one real line of its output.
3. What you did not build from your part of the owner's brief, and why.
4. Every edit you made outside your own folders (engine, data, old scripts), and the proof that outcomes did not
   change.
5. Anything in the game that looked wrong while you measured (a finding, not a fix).

## The second wave (in parallel, on the first wave's foundations)

The first wave is in the tree. Read its guides before you write a line: `concept/docs/balance/SCENARIOS.md` (how to
run one scenario and a batch, how to add a command; the "how to build on this" examples), `CONFIG.md` (configurations
and targets), `STATS.md` (every comparison function), `POLICIES.md` (the players), `TELEMETRY.md` (what every field
of the telemetry means; ENGINE is finishing it, and its types are in `src/rpg/balance/telemetry/types.ts` and
`src/rpg/sim/telemetry.ts`).

**One shape for every benchmark: `src/rpg/balance/bench/types.ts` (`BenchmarkResult`).** Every benchmark command
- runs its scenarios through `runScenario` / `runBatch` (never a fight of its own making, so the cache, the hashes
  and the reproduction commands work),
- compares with STATS' functions (never its own arithmetic for means, intervals, ratios, verdicts),
- returns one `BenchmarkResult` from a pure function (browser-safe: the Balance Lab page will call it), and in its
  command writes it to `balance/out/bench/<kind>/<id>.json` and prints its tables,
- marks every column measured, derived, target or hypothesis, and gives the reproduction command for its numbers,
- takes `--seeds`, `--jobs`, `--config`, `--out`, `--json`, and a `--quick` setting that finishes in under a minute
  on this machine (few seeds, a sample of the space) beside the full setting.

A benchmark states facts. It never says "raise this" or "lower that". Whether something deserves a person's
attention is FINDINGS' job, from the same results.

| Agent | Builds | Kinds of result |
| --- | --- | --- |
| MATRIX | Every gun (plain, each form, at several levels) and every element (root, each branch to its keystone) against every enemy archetype, alone and in formations; the scenario generators and the variation of lanes, spacing, density and seeds; the grades against the targets (the owner's table, the bands of section 13). Sections 6.2 (micro, formation), 8.1, 8.2, 8.4, 13. | `matrix.tower-enemy`, `matrix.element-enemy`, `matrix.formation` |
| INVEST | Comparisons at equal investment: many cheap towers against few trained ones, the 18 forms, the 24 element keystones (in their intended scenarios and in unrelated ones, and per point spent), marginal value of each upgrade step, sampling of the build space (representative builds, pairwise coverage, seeded samples, a search for builds that dominate). Sections 3.2, 6.2 (equal investment), 8.3, 8.5, 10.5, 16.1, 16.2. | `invest.equal`, `invest.forms`, `invest.keystones`, `invest.marginal`, `invest.search` |
| SUPPORT | What a tower adds beyond its own damage: with-and-without comparisons (ENGINE's switch that mutes one tower's element or mechanics), the same pads given to another damage tower instead, the measurements of section 11.1 to 11.4 for Frost, Gravity, Corrosion and Radiation, and the interaction value of 11.5 for pairs of towers and elements across several enemy mixes. Sections 3.3, 11. | `support.counterfactual`, `support.opportunity`, `support.synergy` |
| PROGRESS | Whole waves and whole games: each campaign wave against several plausible defences (wave difficulty, sensitivity to placement, targeting and element choice), full games by every policy over seeds, threat calibration against a portfolio of defences (the game's threat costs beside what the measurements suggest, and formations against the sum of their parts), the economy (gold and experience over the waves, when each unlock is reachable, surplus and shortage, buying against training). Sections 6.2 (wave, full game), 12, 15, 16, 17. | `progress.waves`, `progress.game`, `progress.threat`, `progress.economy` |
| FINDINGS | Reads `BenchmarkResult`s and flags candidates for a person to look at: the lists of 18.1 and 18.2, intended counters that fail, weaknesses that vanish, branches that are strictly dominated, mechanics that rarely trigger, difficulty steps between waves, gold piling up. Each finding with the configuration, scenario, baseline, figures, seed, severity and the command that reproduces it (18.3). Never changes a number and never proposes one. | findings (its own type, `src/rpg/balance/findings/types.ts`) |
| REPORTS | Machine-readable output (JSON with a schema version, CSV per table) and the human-readable report: one self-contained HTML file (no outside hosts) with the matrices as heat maps, the comparisons, curves, findings, and a comparison of two configurations or of today against a stored earlier run (section 21); `balance/history/` summaries. | reports |
| REGRESS | Stable regression scenarios with stored baselines and tolerances (functional invariants fail at once; balance drift warns), explicit baseline updates, the stress and performance benchmarks of sections 6.2 and 23, and a way to run it all without a person (one command with an exit code; a manual workflow file). Sections 23, 24. | `regress.balance`, `regress.stress` |

Each second-wave agent owns `src/rpg/balance/<its folder>/**`, its command files
(`src/rpg/balance/commands/<name>.ts`), `tests/balance_<area>.test.ts`, `concept/docs/balance/<AREA>.md`, and (REGRESS)
`balance/baselines/**`. FINDINGS and REPORTS start from `bench/types.ts` and hand-made example results, and plug in
the real ones as the benchmark agents write them to `balance/out/bench/`.

Time: a full matrix is thousands of runs. Build with `--quick`, prove the full setting once at the end with
`nice -n 15` and at most 2 jobs, and say in your report how long the full setting takes on this machine.

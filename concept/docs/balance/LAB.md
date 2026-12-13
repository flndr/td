# The Balance Lab: the framework in a browser

Owner: LAB. The build brief is `concept/docs/next/BALANCE_BUILD.md`; the owner's brief is
`concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md` (section 22, the optional dashboard).

## What it is for

A developer page that runs the balancing framework in the browser, so that a person can build a scenario, try a
candidate set of numbers, run both side by side over seeds, run quick benchmarks and read the findings without a
shell. It is a face on the same code as the command line, nothing more: every run is RUNNER's `runScenario` on the
game's fight, every configuration is CONFIG's, every comparison is STATS', every benchmark is the benchmark's own
function, every report is REPORTS' page and every finding is FINDINGS' rule. The page has no balancing logic of its
own. The same scenario, configuration and seed give the same result hash in the page and at the command line.

Nothing in the page changes the game. A candidate configuration lives only in the page (and in the browser's
local storage, where it is allowed) and is applied only inside the page's worker, for one run at a time, and
restored after it. Copy it to keep it.

## How to open it

```
bun run build:balancelab        # tsc, then ONE file: dist-balancelab/index.html (about 1.2 MB, everything inline)
bun run dev:balancelab          # development server: http://localhost:8975/balance-lab.html
```

`dist-balancelab/index.html` opens from anywhere (a file, any static host, the hosted page viewer): it loads
nothing from another host, starts no download, reads no clipboard, and keeps working when local storage is
missing. The page's worker is the page's own script, handed to a worker from a `blob:` URL, so the engine ships
once. The website publishes it at `lab/` (https://flndr.github.io/td/lab/): `scripts/site-assemble.ts --build` builds
it and copies it there, beside the latest published summary at `lab/report/`.

Code: `src/rpg/balance/lab/` (`core/` is the browser-safe part: the run path, the build key pickers, the
benchmark list, the worker; `ui/` is the page), `balance-lab.html`, `vite.balancelab.config.ts`, the test
`tests/balance_lab.test.ts`.

## The tabs

- **Scenario.** Load any stored scenario (the JSON files of `balance/scenarios/examples`, `regress` and `stress`
  are bundled when the page is built), or build one with pickers: mode, board or lane shape, seed, wave scale,
  starting gold, enemy health, the policy of a full game; towers (weapon, plain, a form, a second weapon and its
  synergy, or explicit ranks typed; element and branch; targeting; lanes to push first; level and tile; what is
  muted; pay and train), and the key the pickers write, checked by RUNNER's parser; hand-made enemy groups
  (archetype, offspring or boss, count, tier, modifiers, timing, repeats, wave, spread) or campaign waves from..to;
  when to stop. RUNNER's validator's reasons sit beside the fields. The scenario as JSON, to copy, or paste one in.
  The weapon, form, second-weapon and synergy pickers read the game's lists (`WEAPON_IDS`, `PATHS`, `PAIRS`,
  `src/rpg/balance/lab/core/key.ts`), so a gun the game gains (Plasma, 13 December 2026) appears in them by itself;
  the stored Plasma examples `plasma-vs-sentinels` and `plasma-field-vs-phantoms` load from the list.
- **Configuration.** CONFIG's 5,240 tunable numbers, by section of the owner's brief or by search, in a list that
  draws only the rows on screen. Type a candidate value; CONFIG's difference from production, CONFIG's validator's
  reasons, the candidate's id, version and description, and the file in CONFIG's format
  (`balance/configs/<id>.json`) to copy. A configuration file can be loaded (CONFIG's `parseConfig`).
- **Run.** The scenario once or over seeds (a count, a range `3..12` or a list), with production, the candidate or
  both, telemetry totals, full or off. Progress, Cancel (ends the worker), and per run its result hash and end-state
  hash; running the same again marks each hash "same as before". Both side by side: SUPPORT's run figures (threat
  eliminated, escaped, gate lost, time, tiles walked, damage) per seed with STATS' paired comparison, its interval
  and verdict. Then the chosen run: outcome, towers (damage by build source, effective against overkill, time
  firing, charging, without a target, paused; sheet DPS beside measured DPS; investment amount by amount), enemy
  kinds, damage by the brief's categories, elements (applications, uptime, triggers, explosions, spreads, chains,
  zones, freeze, pull, armour removed, healing prevented), waves and, for a full game, gold and levels at each
  wave, economy and unlocks, performance; the whole result as JSON to copy. The matching command line is shown.
- **Benchmarks.** Run one of fourteen benchmarks in its quick setting (the same options as `--quick`), on
  production or the candidate: support counterfactual, support opportunity, synergy, invest keystones, forms,
  equal and marginal, the formation, element and tower matrices, progress threat, game, waves and economy. Or load
  a benchmark result or a report bundle made at the command line (file, dropped file or pasted JSON). The results
  are shown in REPORTS' own report page (heat maps with the target beside the measurement, bars, curves, findings)
  inside the page; when a benchmark has results under production and under the candidate, REPORTS' comparison of
  two configurations. The bundle (`report.json`) and each result can be copied.
- **Findings.** FINDINGS' rules over every benchmark result in the page, with CONFIG's facts, as `bun
  scripts/balance.ts findings` runs them: by severity, filterable, each with its figures (and their provenance),
  subject, scenario, baseline, configuration, seeds, why its severity, how sure, and its reproduction commands with
  a Copy button; then every rule that ran and how many flags luck alone would give.

Every number carries its provenance mark and word (never colour alone): ● measured, △ derived, □ the game's own
number, ◎ target, ◇ hypothesis.

## Time in a browser

Headless Chromium on the shared machine (13 December 2026): one micro run about 0.1 to 0.4 s, a game of ten waves
under a second, three seeds on both configurations about half a second. Quick benchmarks run one run at a time:
support counterfactual 32 runs in 11 to 14 s, formation matrix 612 runs in about 19 s, tower-against-enemy matrix
2340 runs in about 60 s; the list gives each one's size and time. A 5 MB result from the command line loads and
renders in about a second.

## Limits

- One run at a time in one worker: about twice the command line's time with two jobs, and no result cache (the
  progress games are kept for the visit, so waves and economy reuse them).
- Not offered in the page: `invest search`, `support-limits`, the stress and regression suites (timings need a
  quiet machine; baselines are files), and every full setting. Run them at the command line and load the results.
- A full game that a policy plays to wave 100 takes seconds; very long scenarios simply take long (Cancel stops).
- `script:<id>` policies need their sequence files; the page has the three that POLICIES bundles.
- The engine hash in the page is the one of the build; a page built before a change to the engine says the older
  hash in every result.
- The report page sits in a frame of the page; it is REPORTS' page unchanged, so a very large bundle (the 70 MB
  full report) is slow to load in a phone's browser.
- The page writes no file and changes no game number. To keep a scenario, a candidate or a result, copy it.

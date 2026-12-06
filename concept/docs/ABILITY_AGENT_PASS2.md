# Second pass for ability agents: your family in the real game

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

The simulation core now calls every hook: `src/game.ts` has all the call sites and the real context object, and the whole test suite is green with all eight family modules in place. Until now your family was tested only through the stand-in harness. This pass checks it where it will actually run.

Read `concept/docs/ABILITY_NOTES.md` first: the lead collected every family's notes there, including what the core did about yours and facts about the other families that may touch you (for example how `dynRate` versus `dynRateIn` is split, that kill hooks always run, that non-pool zones are left alone by the core, `F_DOT`, the exported `MAX_MULTI` and `SHELL_FLIGHT`, `ctx.tracer`, `ctx.towerSound`, `ctx.toll`, `ctx.payout`). Then skim what changed in `src/abilities/api.ts` and `tests/harness.ts` since you finished.

Do this, in your own two files only:

1. Replace anything in your module that worked around a gap the core has since closed (local copies of constants, casts, your own sound or tracer gating where `ctx.towerSound` / `ctx.tracer` now do it, test-side copies of core steps).
2. Add tests through the real `Game` (see how the existing core tests construct a game, build towers, advance and pick): for each of your three paths, a tower advanced with real picks to the top tier, run in real waves, showing the tier's effect actually happens in play; your two or three dream builds from FINAL.md; a mixed build; and the limits under real crowds (hits per shot, push budgets, status caps, shells, pools, nothing moving at the live-enemy cap). Keep them independent of balance numbers, which are being tuned right now by the simulation core.
3. Check the pick sheet's numbers for your family: `game.pickOffer(t, true)` for a few towers, and confirm each card's before-and-after line is true of what your tier then does. If your tier needs extra template variables, provide them through the `cardVars` hook.
4. Run your strongest and your most expensive build in a long real run (many waves at a high world age with a crowded lane) and measure: your tower's share of damage, and the cost per step with and without your towers (see `scripts/bench.ts` for how the step is timed). Report the numbers.

Fix what breaks in your module. If something is wrong in the core, do not edit it: describe it exactly (file, function, what happens, what should happen, a failing test of yours that shows it) in your report. The simulation core is editing `src/game.ts`, `src/config.ts`, `scripts/` and its own tests right now, so those files may change under you; judge your work by your own test file and by type errors in your own two files.

Finish as before: `bun test tests/abilities_<family>.test.ts` green, `bunx tsc --noEmit` clean in your two files, one full `bun test` at the end. Report: what you changed, the new tests, anything in the real game that did not behave as the harness did, core defects with evidence, your damage-share and cost numbers, and whether any tier is clearly too strong or too weak now that you have seen it in play.

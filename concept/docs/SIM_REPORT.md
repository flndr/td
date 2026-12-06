# Simulation core: final report of the first pass (2026-12-06)

Saved verbatim by the lead from the agent's hand-back. The lead's rulings on it are in `LEAD_NOTES.md`.

I'm done, with one target missed: the step benchmark is not within 10% of the old game. On the shared machine, at the 450-enemy cap with comparable towers, the new step costs 1.18–1.6× the old one. Typecheck is clean in my files (the two remaining errors are in the UI agent's `src/ui/shell.ts`), `bun run build` works, and my test files pass. The full run shows 442 pass, 1 todo, 14 failing; all 14 are in family test files that assert numbers changed on your instructions (listed at the end).

## What is implemented, by numbered item
1. **Shared statuses and limits.**
   - `hurt()` runs in the plan's order. Combined Arms, Static Charge arcs and Shared Chill are called there; kill hooks run even for `F_NOHOOK` hits.
   - Burn ticks next to poison. Shields do not recharge while Cracked. Delirium walks enemies backwards out of the push budget. Status marks are refreshed every step.
   - Split mites inherit the splitter's push budget. Deep Freeze goes through the shared freeze gate.
   - Limits: 48 hits per shot, under your ruling (the core's own blast, pulse, pool tick and beam hits do not count). Also 400 live shells, 20 free shots per step, 6 sky strikes per second.
   - Thickest targeting, and the new stats `minRange`, `bigFirst`, `falloff`, `linger`, `jump`, plus per-shell falloff.
   - Tracer coalescing. Pool cap of 32, recycling the same tower's oldest pool first and Bog pools last.
   - Marksman beam falloff is counted per lane crossing.
2. **Tower ages.**
   - Mk tiers are gone. Five upgrades per age; x10 and Max stop at the age step.
   - Advance quote and advance, with the power step. Pick, Later, change of the last pick, and pick cards with real before/after numbers.
   - Build picks for the late families. Tech level, family unlocks, epic perk queue, events, tower marks.
   - Power bands, per your ruling: a late family is built with the levels of the ages it skipped (3/1/1 per age, shown as levels it already has) and power by absolute age. Its build price includes what those levels and age steps cost an early family (Storm 13,681, Plague 3,230, Rally 1,356, Marksman 1,229).
3. **World ages.**
   - The world advances only once the age-boss wave is resolved; the next wave is held until then.
   - Age bosses come on waves 30, 60, 90, 120 and 150, and a Harvester every 30 waves after that. They have 3× a champion's health and gold and cost 1.6× its lives; champions every 10 waves stay.
   - A toughness step applies per world age. Every enemy carries its age and an age-boss flag.
4. **Hook call sites and the context object.** Every call site exists, with one context object. A test-only harness mirrors the real damage path.
5. **Bots and balance.**
   - `scripts/bots.ts`: plans per family, `takePicks`, plus a no-advance bot, a one-tower focus bot and family bots.
   - `scripts/sim.ts` now reports world age, tiers and damage per gold.
   - New scripts: `scripts/fair.ts` (the fair cross-family harness), `scripts/bands.ts` (power table), `scripts/meta.ts` (consecutive runs with permanent upgrades).
6. **Tests.** New `tests/ages.test.ts` (27 tests: ladder, x10 at the boundary, advance, picks, change, sell, tech, epics, modes, world clock, statuses through the real game, pool cap, toll, thickest, power bands, meta, scenery). The Mk-tier tests were rewritten and the old tests updated for locked families and age sounds. Scenery plots are in `SCENERY_TILES`; `canBuild` refuses them.

## Decisions I made beyond the plan
- Poison ticks run the poison source's hooks and carry a new `F_DOT` flag; burn ticks never run hooks. Damage-over-time hits do not count toward the hit cap.
- `picked` runs only for the tier just gained. Payout hooks are chained: each gets what the previous one returned.
- The core leaves non-pool zones alone (no poison, no moving, no expiry). Selling a tower removes its non-pool zones; its pools dry up as before.
- A Long Throw Snare switches from First to Thickest targeting when it gets the tier.
- **Treasury snowball fix.** The real cause was that past wave 150 waves grow in health but not in gold, so damage pegged to wave health outruns everything. Health per gold is now the lower of 0.2 × the wave's health per kill gold, and what the board's own combat towers deal per gold invested over 15 seconds (measured). XP per gold is the wave's value × 0.5.
- `dps()` now counts Storm's hits per shot and missing falloff. Where tiers change a shot beyond the stats, `dpsKnown` is false, so the UI can hide the figure instead of showing a wrong one.
- Status marks are refreshed for half the enemies each step, alternating (at most one frame late), and there is a fast damage-over-time path for sources without hooks. Both were done for performance.

## Contract additions since the hand-over
- **`types.ts`:**
  - `WaveSpawn.ageBoss`, `WaveDef.ageBoss`, `Enemy.ageBoss`.
  - `StatView.dpsKnown`.
  - `GameApi.makeChampion?`, `familyView?` and `dpsKnown?`, with the new types `FamilyView`, `PayoutSplitView`, `TreasuryPanelView`.
  - `MetaId` gains `'heirloom'`.
- **`api.ts`:**
  - Constants: `F_DOT`, `F_AREA` (with the hit-cap rule written out), `BEAM_CROSSING`, `MAX_MULTI`.
  - `SimTower`: `dynDmgIn`/`dynRateIn` (received from Rallies, kept apart from the tower's own), `trAt`, `sndAt`.
  - `SimShell.falloff`; `e.mark` is now officially writable by abilities.
  - Context: `hitFlags`, `tracer()`, `towerSound(t, name, opts?)`, `payout()`, `toll`, `waveProgress`.
- **Other files:**
  - `config.ts`: `SHELL_FLIGHT`, `SCENERY_TILES`, `heirloomMul`.
  - `ages.ts`: `ADVANCE_BASE`, `ADVANCE_GROWTH`, `TOUGH_STEP`, `AGE_BOSS`, `WORLD_ADVANCE_GAP`, `SKIPPED_LEVELS`, `hasAgeBoss`.
  - `statuses.ts`: `killGoldMul` caps at 4 minus what Shakedown already paid; `statusMarks` sets the Shoved and Marked bits; `thaw()` at game time 0 is fixed.

## Constants chosen
- Age step: damage ×2, Treasury income ×1.6, Rally boost ×1.5 (unchanged).
- Advance price = base × 5^age. Bases: Shooter 200, Bombard 300, Snare 240, Treasury 420, Marksman 300, Rally 320, Plague 300, Storm 320.
- Toughness ×2.8 per world age; 30 waves per age.
- Base damage: Shooter 3→5, Storm 36→54, Marksman 50→26, Plague 14→16.
- Permanent upgrades now compound per level: Overdrive ×1.08, Salvage ×1.06, Fast Learner ×1.08. New Heirloom: every age step costs 4% less per level, up to 12 levels. Upgrade price growth went from 1.32 to 1.38 per level.
- Tier data, regenerated (card lines kept true):
  - Heavy Payload damage ×3→×2.2
  - Thermal Shock ×5→×3
  - Volley Call beat 3→4 s
  - Grand Volley 5→3 free shots
  - Overload 25%→40%
  - Patient Zero 4 carriers, radius 1.0
  - Starburst lines at full damage
  - Artillery range ×2→×1.6
  - Heavy Draw ×2.6→×2
  - Kill Shot ×10→×6
- Card template fixes: Chain Cluster, Flash Freeze, Miasma, Mercenaries, Tuition, Champion, Crescendo, Call to Arms; Shared Chill's rule now says "direct hits".

## Balance (4 seeds per bot, waves capped at 200)

| Bot | Waves reached | Median | Damage share | Damage per gold (1.00 = par) |
|---|---|---|---|---|
| mixed, no meta | 68 92 92 97 | 92 | Shooter 41%, Marksman 28%, Bombard 15%, Treasury 11% | Shooter 2.6, Marksman 1.4, Treasury 1.4, Bombard 1.0, Storm 0.23, Plague 0.04, Snare 0.04 |
| mixed, a few upgrades | 83 102 106 107 | 106 | Marksman 44%, Bombard 23%, Treasury 17% | |
| never advances | 34 35 43 44 | 43 | | |
| one Bombard | 19 52 72 72 | 72 | | |
| one Shooter | 63 73 90 90 | 90 | | |
| rusher | 82 87 92 96 | 92 | | |

- Mean live enemies from wave 12 on: about 110 (mixed). Mixed kills about 46,000 per run.
- Bot step time: about 0.14 ms (mixed) to 0.22 ms (rusher).
- Your targets hold: no meta ends in the Medieval world or early Industrial; a bot that never advances dies right after Bronze; one-tower builds are viable but below mixed; Treasury no longer snowballs.

**Permanent-upgrade pacing** (seed 1, final prices; each run spends the last run's shards on the cheapest next level):

| Run | Wave | Shards | Bought |
|---|---|---|---|
| 1 | 92 | 272 | 4–5 levels of each upgrade |
| 2 | 107 | 347 | 2–3 of each |
| 3 | 107 | 347 | 1–2 of each |
| 4 | 129 | 470 | 1–2 of each |
| 5 | 122 | 430 | 5 levels |
| 6 | 122 | 430 | 5 levels |
| 7 | 122 | 430 | 3 levels |
| 8 | 174 | 761 | 4 levels |
| 9 | 129 | 470 | 2 levels |
| 10 | 124 | 441 | 2 levels |
| 11 | 183 | 826 | 3 levels |
| 12 | 192 | 892 | 2 levels |

So the Modern world comes at run 4 and the first Future at run 8. Crit, Lives and Heirloom are at max by about run 7; Damage, Gold, XP and Head Start still have levels to buy after run 12.

**Fair harness** (16 towers rotated over the tiles, same 3/1/1 upgrades per age): it conflicts with the bot runs on placement-sensitive families. Untiered Plague is 4–5× par wherever enemies reach it but nearly idle in bot runs, where it gets late, downstream tiles. Shooter is 0.1× in the harness but 2–4× in bot runs, where it holds the front. Storm sits at 0.2–1.0×. The Mercenaries path is 0.65× or below. The Executioner path before my change, and Siege and Plague throughout, were the outliers. One caveat: the 16-tower board can no longer kill anything at Industrial-age swarms, so from age 3 up every family's share is measured on a saturated board.

**Power table** (per family, a tower with five upgrades per age; dps / total gold spent):

| Family | Age 0 | Age 1 | Age 2 | Age 3 | Age 4 | Age 5 |
|---|---|---|---|---|---|---|
| Shooter | 42 / 260 | 180 / 850 | 730 / 2.6k | 3.0k / 9.1k | 13k / 37k | 52k / 170k |
| Bombard | 29 / 500 | 110 / 1.5k | 450 / 4.5k | 1.8k / 15k | 7.0k / 59k | 28k / 260k |
| Snare | 8 / 400 | 33 / 1.2k | 130 / 3.5k | 520 / 12k | 2.1k / 46k | 8.2k / 210k |
| Treasury (income/s) | 3.7 / 920 | 11 / 2.8k | 33 / 8.1k | 99 / 26k | 300 / 95k | 890 / 400k |
| Marksman | – | 81 / 2.6k | 320 / 6.7k | 1.3k / 20k | 5.1k / 68k | 20k / 280k |
| Rally (boost) | – | 84% / 3.0k | 167% / 8.0k | 310% / 24k | 557% / 82k | 972% / 320k |
| Plague | – | – | 770 / 4.9k | 2.8k / 16k | 10k / 60k | 37k / 260k |
| Storm | – | – | – | 41k / 18k | 170k / 66k | 720k / 280k |

These are single-target estimates. Storm's figure counts its full chain, so it reads high next to the others; Bombard, Snare, Plague and Marksman hit many enemies per shot and read low.

## Benchmark
- Interleaved old vs new game, same process, 400–450 enemies at the cap:
  - Before the power bands, with weaker test towers: about 1.05–1.13×.
  - Now, with comparable firepower: 1.18–1.6× on minimum-of-blocks timing, with large swings run to run because the machine is shared.
- The CPU profiles have the same shape as the old game (enemy movement about 45%, buckets 10%, damage 9%), so the extra cost is spread over the per-enemy status work rather than one hotspot.
- `scripts/bench.ts` now reports a plain board and one with all abilities: 0.07–0.12 ms and 0.14–0.19 ms per step.
- The Shooter author's crit spikes do not reproduce as crit-specific: steps over 5 ms appear with and without crits, so they look like garbage collection or machine noise. `fmt()` no longer uses `toLocaleString`.

## Things others need to act on
- **UI agent:**
  - `src/save.ts` has a hard-coded list of permanent-upgrade ids that needs `'heirloom'` added.
  - `ui/data.ts` `metaEffect` multiplies the first number in a description by the level, so the new "x1.08 … per level" texts would show wrong totals (for example "x8.64").
  - Plus the two type errors in `src/ui/shell.ts`.
- **Scenery:** the board has 101 tiles off the lane and all 13 plot tiles are among them, so 88 buildable tiles remain, not 90.
- **Family test files asserting numbers or behaviour that changed:**
  - Bombard: the Chain Cluster text; the 48-hit test, which assumes the old counting your ruling changed; Orbital, after the Artillery change.
  - Marksman: Starburst, Heavy Draw, Kill Shot ×2, and The Painter.
  - Plague: Patient Zero's carrier count; Corrosion 3 + Flood 1, where the stronger Plague now kills before Wither shows.
  - Rally: Shock Ring, Grand Volley, Signal 5 (the last probably from the power bands).
  - Storm: Overload.
- Snare's request for a lateral-offset parameter on `shove` is not done.

## For the second balance pass
- Storm (0.2–0.4× par in bot runs).
- Plague and Snare in placement-fair layouts.
- Treasury converters (about 2× par per gold; lower `HIRE_SECONDS` if wanted).
- Marksman with meta (44–74% of damage).
- The Shooter vs area-damage split, which depends on placement.
- The tiers the authors flagged that I left alone: Firestorm, Acid Bath, The Big One, Shatter, Momentum.
- The wave 120 Tank wall: runs with a few upgrades bunch at 122–129.
- The step-time gap.

## Second pass (2026-12-06)

The simulation core's second balance pass, written by the agent that took it over after the interruption. The brief is `BALANCE_INPUT.md`. "Measured" means a bot or harness run whose script and seeds are named; "reasoned" means argued from the code and not run.

### Where the previous agent had stopped, and what I kept
- `scripts/bots.ts`: an entrance weight for placement, which I kept. Its sell rule was based on gold spent; I replaced it with one that compares what a tile is worth to each tower, then switched that off by default because it measured as a loss (see Selling below).
- `scripts/marginal.ts` and `scripts/tiers.ts`: kept and used.
- The `t_<key>` card template variables in `cards.ts`: kept and extended.
- `BOOST_CAP` was applied only when stats were recomputed, using the live boost of that moment, so live boosts written later did not count against it. `PCT_HIT_MUL` and `ctx.pctHurt` existed, but nothing used them and the core's own percent-of-health effects were uncapped. I finished all three.
- The Rally age step x1.5 to x1.15: kept. Champion + Mentor + Ascend on a Stone tower beside a Future Rally measures x137 without the cap; it is now held to x10 by the cap.

### Two findings that moved everything
1. **Chain Reaction was carrying the runs.** The epic perk makes every dying enemy explode for 8% of its health per perk level, credited to the killer, and in dense swarms it multiplies itself whatever the towers are. Capping it per hit, as the percent-of-health ruling requires, took the mixed bot's no-meta median from wave 83 to 67. The first pass's "Shooter 2.6 times par" was mostly Chain Reaction credit going to the front Shooters.
2. **The bot died rich.** Runs ended with 25,000 to 70,000 gold unspent, because the bot saved for expensive age steps and towers while it leaked. New rule `spendDown`: gold above three waves of kill gold (at once when lives were lost) goes into the best affordable upgrade or age step. That alone moved the no-meta median from 69 to 88.

### Changes to data and constants

**Core (`src/game.ts`, `src/abilities/api.ts`)**
- **Received-boost cap per hit.** `BOOST_CAP = 10` (exported).
  - The static part (Rally boost including Champion and Mentor, times Ascend) is capped when stats are finished; the room left is stored in `t.inCap`.
  - `hurt()` and `dot()` multiply the live received boost `dynDmgIn` only up to `inCap`, so Crescendo and Hold the Line stay inside the x10 too.
  - New helper `ownHit(t)`: the tower's own hit as the core applies it.
- **Percent-of-health caps.** `PCT_HIT_MUL = 3`: such a hit takes at most 3 times the source tower's own hit, bosses included.
  - Chain Reaction: each neighbour takes at most 3 times the killer's own hit.
  - Culling: kills only when the remaining health is at most 3 times the hitting tower's own hit.
  - `ctx.pctHurt` no longer applies the dynamic multipliers twice.
  - Heartseeker, Kill Shot and Shatter's burst live in family code: requests below.
- **Hit cap.** `HIT_CAP = 48` is exported from `api.ts`. The core's blast, pulse, pool tick and beam hits (`F_AREA`) stay exempt, as ruled. The pulse visits each enemy in range once (450 at most); the bench below covers its cost.
- **Shatter.** Its x2 is read from the data (`snare.frost.3 damage_mul`); it was hard-coded.
- **Treasury converter peg.** New `CONVERT_PAR = 1.3`: hired damage per gold is at most the board's damage per gold invested per second, times 1.3, times the Treasuries' gold per gold of income per second. In effect a Mercenaries Treasury earns about 1.3 times par per gold it cost.
  - `HIRE_VALUE` 0.2 to 0.5: the wave peg, not the board peg, was what bound before, at about 0.4 times par.
  - No snowball: hired health is worth at most 0.5 times the ratio of the hiring gold in kill gold, and no wave pays more than its own gold.
- **`killGoldMul`.** It already subtracts `shakePaid` (`statuses.ts` line 170), so the x4 cap holds.
- **Sounds** (sound audit).
  - New: the mass-kill sound once per step with `MASS_KILL_MIN` or more deaths; `ageBossDeathSound` for age bosses; `epicQueuedSound` for epics queued by a Wonder.
  - Ownership: the game owns world age, tech level, mass kill, age-boss death and epic queued. The shell owns the advance and ability-pick sounds (taps), and the game no longer plays them.
- **Run save and restore** (playtest finding 4).
  - `GameApi.snapshot(): RunSave | null` (`RunSave` and `TowerSave` are in `types.ts`): the run at the start of the current wave, taken automatically just before each wave is sent. Null before the first wave.
  - `static Game.fromSave(save: unknown, opts?): Game | null`. It validates version, ranges, tiles, ids and ability slots. A bad, old or foreign save gives null and never throws.
  - A restored game has every tower back (tile, age, levels, tiers, banked picks, mode, ability slots: Treasury bank, Wonder progress, Rally champion, counters), no enemies, `started === false` and `wave` one below the saved wave, so `start()` sends that wave again.
  - Also restored: perks taken and waiting, epics, tech level, world age, gold, lives, XP, statistics and the random-number state. `built` and `picked` hooks run again.
  - `RUN_SAVE_VERSION = 1`. The random-number generator is now held as game state (the same mulberry32 sequence).
  - Signatures were sent to the lead during the work.

**`src/config.ts`, `src/data/ages.ts`**
- Base damage: Shooter 5 to 10, Bombard 18 to 31, Storm 54 to 62, Marksman 26 to 28, Plague 16 to 100.
- `AGE_STEP_DMG` (new): the Shooter's damage steps x2.25 per age; the others keep x2. A single-target tower falls behind area families as crowds grow, and with Chain Reaction capped it fell to a tenth of par by the Industrial Age.
- Toughness per world age x2.8 to x2.4.
- Permanent upgrades:
  - Overdrive x1.08 to x1.1 per level.
  - Level price 4 x 1.38^n to 8 x 1.24^n: dearer first levels, cheaper later ones.
  - `META_STEP` holds every per-level effect; the descriptions and tests read it.
- "Tesla Coil" is renamed "Lightning Cage". A test fails if any player-facing string contains "Tesla".

**`abilities.json`, generator, cards**
- **Tier numbers.**
  - Heavy Payload: rate x0.4 to x0.5, damage x2.2 to x2.8, blast x1.5 to x1.7. On one target it is now x1.4 per second instead of a loss, and the card says so.
  - The Big One: damage x6 to x3, blast x2 to x1.5, crowd falloff from 32 to 16.
  - Spray (Hailstorm tier 1): fire rate x2.5 to x2.0.
  - Wind-Up: cap +100% to +80%.
  - Focus Fire: cap +200% to +160%. Caps must be whole steps, because the module overshoots a cap that is not.
  - Firestorm: Wind-Up cap +200% to +160%.
  - Piercing: 75% to 60%.
  - Deep Pierce: 4 to 3 enemies, 90% to 50%.
  - Golden Shot: x15 to x2, falloff from 16 to 8.
  - Thunderclap: damage x4 to x2.
  - Mercenaries: 6 to 12 shots (less overkill).
  - Siege Crew: new number `blast_share` 0.6 (needs the Treasury change below).
- **Tier renames.** No tier carries its path's name: Spray (Hailstorm 1), Frostbite (Brittle 1), Deluge (Flood 1), Split Bolt (Fork 1), Hired Guns (Mercenaries 1), Sponsor (Patron 1).
- **Card number lines.** Every typed-in number is now a template value: `{t_key}`, `{t1_key}`..`{t5_key}`, `min()` / `max()`, `hit_cap`. Pandemic reads "Carriers 4 → 5; cloud 1 → 1.1", which is true.
- **Zero values on cards** (playtest). Ricochet reads "Each crit: up to 3 bounces", Barrage "up to 24 enemies in range", Shock Ring "50% of nearby towers' average hit".
- **Volley Call.** The line says "Every 4 s (sooner with Tempo)"; the number line shows the boosted beat.
- **Number format.** Rates carry "/s" on both sides. Card numbers are whole from 10 up, one decimal from 1 to 10, two below 1.
- **Generator.** `{{expr}}` in a tier's line, rule and tradeoff text is filled from its own numbers at generation time, so those texts cannot go stale. About 60 player lines use it, plus the rules and tradeoffs of every tier whose numbers changed.
- **Playtest item 4 (cards losing their DPS).** `dpsKnown` is false as soon as the tower owns a tier whose hooks change a shot. From that pick on, no card can show a true DPS, `before` included. The UI should hide DPS on every card of a sheet whose `before.dpsKnown` is false.

**`scripts/` and tests**
- `bots.ts`:
  - entrance weights: Snare 2, Plague 2, Storm 3;
  - area towers set to Thickest;
  - the Marksman is placed where its long reach is good and short-range towers' reach is poor;
  - `spendDown`;
  - the tile-worth sell rule, behind `BOT_OPTS.rebuild`, off by default.
- `sim.ts`: damage per gold over each family's own lifetime, per family and pooled over seeds.
- `marginal.ts`; `meta.ts --seeds N` (several players, per-run medians, the Marksman's share); `refund.ts` (new).
- Tests in `ages.test.ts` and the new `save.test.ts`:
  - the boost cap including live boosts;
  - the Chain Reaction, Culling and `pctHurt` caps;
  - the mass-kill sound (once per crowded step, never for a few deaths);
  - save and restore: round trip, continuation against an uninterrupted run, every family's abilities after a restore, and bad saves refused;
  - no "Tesla" in player-facing strings.

### How it was measured
- **The tables come from a scratch mirror of the repository with the module changes I request below applied**, because the game has them once the family agents make them.
- As committed without those changes, the uncapped Shatter burst and Siege Crew dominate long runs. With every permanent upgrade at maximum, 4 seeds:
  - without the changes: Snare 29% and Treasury 59% of all damage, and every run reaches the wave-200 cap;
  - with them: Snare 0%, Treasury 12%, median wave 167.
- Mixed bot: spend-down on, selling off.
- "With upgrades" is `DECENT`: Overdrive 6, Salvage 5, Head Start 4, Fast Learner 3, Hull 3, Precision 2, Heirloom 3.
- Seeds are s × 1000 + 7. Waves are capped at 200 (260 for marginal and pacing).

### Balance (10 seeds per row)
| Bot | Waves reached | Median | Damage share | Damage per gold over each family's own lifetime, pooled (1.00 = par) |
|---|---|---|---|---|
| mixed, no upgrades | 70 70 83 88 88 88 88 90 90 90 | 88 | Shooter 45%, Bombard 27%, Plague 15%, Marksman 5%, Treasury 4%, Storm 3% | Plague 1.68, Bombard 1.41, Shooter 1.23, Treasury 0.54, Marksman 0.39, Storm 0.37, Snare 0.02 |
| mixed, with upgrades | 95 99 102 102 105 107 122 122 122 129 | 107 | Shooter 39%, Storm 29%, Bombard 12%, Marksman 11%, Treasury 6%, Plague 2% | Storm 2.04, Treasury 1.17, Shooter 1.15, Marksman 0.79, Bombard 0.73, Plague 0.22, Snare 0.01 |

The damage-per-gold column is a kill race. Whoever holds the front tiles takes nearly all the damage, and families downstream read low whatever their stats.
- Across my last iterations, 10 to 20% changes in single base-damage values moved Storm between 0.7 and 2.5 and Plague between 0.2 and 2.7 (10 seeds each).
- The spread across seeds inside one row is just as wide: Plague over its lifetime 0.39 to 5.61 without upgrades.
- I therefore judged families mainly by marginal waves (target 1) and used this column as a cross-check.

**Marginal waves** (8 seeds). Each cell is the mean wave reached when that family is never built and its gold goes to the others; in brackets, the waves lost against the full board.

| Left out | No upgrades (all families: 84.3) | With upgrades (all families: 110.5) |
|---|---|---|
| Shooter | 85.8 (−1.5) | 97.4 (**13.1**) |
| Bombard | 77.1 (**7.2**) | 93.3 (**17.2**) |
| Snare | 81.1 (**3.2**) | 105.4 (**5.1**) |
| Treasury | 81.4 (**2.9**) | 113.9 (−3.4) |
| Marksman | 89.0 (−4.7) | 122.1 (−11.6) |
| Rally | 74.3 (**10.0**) | 90.9 (**19.6**) |
| Plague | 78.6 (**5.7**) | 97.0 (**13.5**) |
| Storm | 84.9 (−0.6) | 110.0 (0.5) |

- Clearly worth building: Rally, Bombard and Plague in both conditions; Snare modestly; the Shooter once runs go long; the Treasury early.
- **The Marksman is a loss** (leaving it out gains 5 and 12 waves). **Storm makes no difference.**
- Marksman experiments (8 seeds, with upgrades, mean wave; the full board reached 97.4 at the time):

| Variant | Mean wave |
|---|---|
| Marksman damage +50% | 94.4 |
| no build-price premium | 93.4 |
| upgrades priced like the Bombard's | 94.1 |
| placed off the short-range tiles | 104.6 |
| left out entirely | 118.3 |

- So neither its damage nor its price costs the waves; placement does, and probably its targets. Reasoned: its beam spends its damage on enemies that die anyway rather than on the leaks, which are runners and healers in the last third of the lane.
- A second cause was its hit cap: with tiers, its own beam counted against the 48-hit cap and the core's did not, so its tiers were worth almost nothing (the full Lance path measured x1.02). The Marksman request below fixes this, and it is applied in these tables.

**Selling and late families** (`refund.ts`, 8 seeds, with upgrades; lifetime par in brackets):

| Refund | Never sells | Sells a front tower for a better tile (tile-worth rule) |
|---|---|---|
| 70% | mean 117.6, median 123 (Storm 1.05, Plague 0.32) | mean 101.3, median 98 (Storm 0.88, Plague 0.43) |
| 90% | mean 117.6, median 123 | mean 98.8, median 98 (Storm 0.60, Plague 0.37) |

**Answer: (c).**
- Selling a developed front tower so a Storm, Plague or Snare gets its tile costs about 16 waves at 70% and 19 at 90%. A higher refund makes selling tempting and no better: the front tower's levels and age steps are worth more than the better tile is to the newcomer.
- I did not implement (a); the refund stays 70%.
- (b), a free swap, avoids the loss and the rebuild and may pay off. It is unmeasured (it needs a game action) and stays a recommendation; `BOT_OPTS.rebuild` remains available for measuring it.

**Permanent-upgrade pacing** (`meta.ts --seeds 5`: five players; each run spends the last run's shards on the cheapest next level):

| Run | Median wave (each player) | World ages | Marksman share | Player 1's levels after the run (dmg heirloom gold xp crit lives start) |
|---|---|---|---|---|
| 1 | 88 (88 87 88 90 90) | 2 2 2 3 3 | 2% | 4 4 3 3 3 3 3 |
| 2 | 107 (96 105 107 122 122) | 3 3 3 4 4 | 1% | 6 6 6 6 5 5 5 |
| 3 | 129 (130 132 126 129 124) | 4 4 4 4 4 | 0% | 8 8 8 8 8 7 7 |
| 4 | 132 (134 129 141 132 132) | 4 4 4 4 4 | 1% | 10 10 9 9 9 9 9 |
| 5 | 132 (129 143 132 132 132) | 4 4 4 4 4 | 3% | 11 11 11 10 10 10 10 |
| 6 | 142 (142 141 129 150 143) | 4 4 4 4 4 | 15% | 12 12 12 12 10 10 12 |
| 7 | 132 (129 132 132 129 134) | 4 4 4 4 4 | 7% | 13 12 13 13 10 10 13 |
| 8 | 143 (143 124 150 129 150) | 4 4 4 4 4 | 14% | 14 12 14 14 10 10 14 |
| 9 | 141 (141 141 129 150 143) | 4 4 4 4 4 | 15% | 15 12 15 15 10 10 14 |
| 10 | 160 (160 143 159 168 168) | 5 4 5 5 5 | 3% | 16 12 16 15 10 10 16 |
| 11 | 160 (160 150 150 168 168) | 5 4 4 5 5 | 3% | 17 12 17 15 10 10 16 |
| 12 | 160 (150 160 168 150 160) | 4 5 5 4 5 | 7% | 18 12 17 15 10 10 17 |

- On target: the Modern world in run 3 (target 3 to 4), the Future world in run 10 (target 8 to 10), and no single long stall like the old 122-122-122.
- Off target: "each run further than the last" fails at runs 5, 7, 9, 11 and 12. Runs 4 to 9 sit on the Modern plateau at 129 to 143, where the median moves with the individual run and not with the levels bought. (In the first pass, runs 5 to 7 all ended at 122.)

**Fair harness** (16 towers rotated over the best tiles, 3/1/1 upgrades per age, the bots' plan; 2 seeds, 30 s; damage share, then damage per gold against the board):

| Towers' age (swarm wave) | Shooter | Bombard | Snare | Marksman | Plague | Storm |
|---|---|---|---|---|---|---|
| 1 (12+) | 3% 0.29 | 79% 4.64 | 0% 0.02 | 8% 0.28 | – | – |
| 2 (42+) | 1% 0.13 | 10% 0.71 | 0% 0.00 | 1% 0.03 | 79% 4.87 | – |
| 3 (72+) | 1% 0.16 | 6% 0.44 | 0% 0.02 | 2% 0.14 | 65% 4.72 | 2% 0.12 |
| 4 (102+) | 1% 0.17 | 3% 0.23 | 0% 0.01 | 2% 0.12 | 67% 4.76 | 1% 0.09 |
| 4, thinner swarm (72+, calls below 60 alive) | 3% 0.32 | 5% 0.38 | 0% 0.01 | 4% 0.28 | 60% 4.31 | 3% 0.18 |

On a saturated board Plague is still about 5 times par, while in bot runs it reads 0.2 to 1.7. Its damage over time is wasted on enemies the front kills first. The Treasury reads 0.31 to 1.16 here and Rally boosts others.

**Power table** (`bands.ts`; DPS / total gold; single-target estimates):

| Family | Age 0 | Age 1 | Age 2 | Age 3 | Age 4 | Age 5 |
|---|---|---|---|---|---|---|
| Shooter | 84 / 260 | 390 / 850 | 1.9k / 2.6k | 8.7k / 9.1k | 40k / 37k | 190k / 170k |
| Bombard | 49 / 500 | 190 / 1.5k | 770 / 4.5k | 3.0k / 15k | 12k / 59k | 48k / 260k |
| Snare | 8 / 400 | 33 / 1.2k | 130 / 3.5k | 520 / 12k | 2.1k / 46k | 8.2k / 210k |
| Treasury (income/s) | 3.7 / 920 | 11 / 2.8k | 33 / 8.1k | 99 / 26k | 300 / 95k | 890 / 400k |
| Marksman | – | 88 / 2.6k | 350 / 6.7k | 1.4k / 20k | 5.4k / 68k | 22k / 280k |
| Rally (boost) | – | 64% / 3.0k | 98% / 8.0k | 140% / 24k | 192% / 82k | 257% / 320k |
| Plague | – | – | 4.8k / 4.9k | 17k / 16k | 63k / 60k | 230k / 260k |
| Storm (full chain) | – | – | – | 47k / 18k | 200k / 66k | 820k / 280k |

**Tiers** (`tiers.ts`, in the mirror; 3 seeds x 30 s on a busy lane beside a plain Shooter). "Own" is the tower with the tier against the same tower with that pick left banked. A full path is measured against the same tower with no tiers.

| Tier | Before | After | Verdict |
|---|---|---|---|
| Firestorm | x1.72 | x2.02 after the Wind-Up change; its cap is now +160% (not re-measured) | about +60 to +100% |
| Acid Bath | x1.00 | x1.00 | adds nothing: request below |
| The Big One | x4.85 | x1.87 | corrected |
| Shatter | x1.01 | x1.01 | its team effect (x2 on frozen enemies) needs damage towers inside the field, which the harness does not place; the burst is capped per the ruling |
| Momentum | x1.00 | x1.00 alone | the Lance path as a whole: x1.02 before, x4.7 with the Marksman request |
| Heavy Payload | x0.79 | x0.92 at age 1 against a weak swarm | x1.4 per second on one target; a small loss remains in that harness |
| Double Shot | x1.98 | x1.98 | structural (one extra target) |
| Spray | x1.92 | x1.53 | corrected |
| Wind-Up | – | x1.67 | |
| Split Bolt | x2.25 | x2.25 | structural (whole jumps) |
| Thunderclap | x3.43 | x1.72 | corrected |
| Heartseeker | x1.00 | x1.00 | capped per the ruling |
| Siege Crew | x7.13 | x1.54 with the Treasury request | corrected |
| Champion | board x1.36 | board x1.36 | |
| Full path: Shooter Volley | x7.23 | x7.89 | within 5 to 8 |
| Full path: Shooter Hailstorm | x11.94 | x9.22 | above 8 |
| Full path: Shooter Longshot | x24.6 | x7.15 | corrected |
| Full path: Bombard Heavy | x8.32 | x4.09 | |
| Full path: Marksman Lance | x1.02 | x4.72 with the request | |
| Full path: Plague Corrosion | x6.87 | x6.87 | |
| Full path: Storm Fork | x8.41 | x8.41 | |

**Marksman's share with permanent upgrades** (target: under about 40%). Measured with every upgrade at maximum (`sim.ts --meta`, 4 seeds):
- before, at commit 09d2596: 8% (Snare 42%, Treasury 49%);
- after, as committed: 10% (Treasury 59%, Snare 29%);
- after, with the module requests: 12% (median wave 167).

In the pacing runs it is 0 to 15%. The first pass's 44 to 74% does not reproduce at 09d2596: there the runaway families were Snare (uncapped Shatter burst) and Treasury (Siege Crew). The family agent's Heartseeker explanation was reasoned, not measured. Heartseeker is now capped (request below) and adds nothing measurable at age 2.

**Benchmark** (`bench.ts`, 40 towers, ms per step):

| Board | Start wave 40 | Start wave 60 | Start wave 90 |
|---|---|---|---|
| plain towers | 0.025 (p99 0.077), 258 live | 0.045, 420 live | 0.076, 449 live |
| towers with abilities | 0.067 (p99 0.213), 361 live | 0.076 (p99 0.272) | 0.079 |

The exempt pulse shows no hotspot.

### What each family agent must change (exact)
- **Marksman** (`src/abilities/marksman.ts`)
  1. In `pctHit`, `ctx.hurt(e, (share * e.maxHp) / amp, t, F_NOHOOK | F_PIERCE)` becomes `ctx.hurt(e, Math.min(share * e.maxHp, PCT_HIT_MUL * ownHit(t)) / amp, t, F_NOHOOK | F_PIERCE)`, importing both from `./api`. This applies the percent-of-health ruling to Heartseeker and Kill Shot.
  2. The flags in `hitOne` get `F_AREA`, and in the main beam loop (about line 252) the line `if (!ctx.canHit() || S.hits >= SHOT_HITS) break;` is removed. The beam is then exempt from the hit cap like the core's beam, so a tier never lowers how many enemies a beam hits. Catalyst bursts and percent-of-health hits still count. Measured: Trident x1.0 to x1.5–1.8, the full Lance path x1.02 to x4.7.
  3. Its "at most 48 hits" beam tests must allow more.
- **Snare** (`onDeath`, Shatter burst): `const dmg = Math.min(e.maxHp * SH_BURST, PCT_HIT_MUL * ownHit(src));`, imported from `./api`. This is the percent-of-health ruling; without it the burst snowballs to 29–42% of all damage with upgrades.
- **Treasury** (`fireVolley`, Siege Crew)
  1. The shot's target takes `per`. Every other enemy in the blast takes `per * SIEGE_SHARE / Math.max(1, n - 1)`, with `SIEGE_SHARE = num('treasury.mercenaries.3', 'blast_share')` (0.6, already in the data). Siege hits have no crowd falloff, and the fallback hit on a target outside the query is `per`. Measured: x7.1 to x1.5; the card and rule already say this.
  2. `tgtV` (Float64Array(16)) should be sized from the data, now that there are 12 shots.
- **Plague**
  1. Wither is a percent-of-health effect: each tick's loss is at most `Math.min(e.maxHp0 * WITHER_PER_S * TICK, PCT_HIT_MUL * t.s.dmg * TICK)`.
  2. Acid Bath measures x1.00: poison already pierces armour. Proposal for the lead: poisoned enemies are also Exposed, by a new data number `exposed` 0.15, while Acid Bath holds.
- **Shooter tests**
  - The card test expects the old Ricochet and Barrage cards. The new ones ("Each crit: up to N bounces", "up to N enemies in range") are what the agent and the playtest asked for.
  - The Hailstorm 5 check of Shred's cap needs enemies that survive the stronger Shooter.
  - Tier 1 of Hailstorm is now "Spray".
- **Rally test** (`abilities_rally.test.ts:948`) expects "3.48"; the new format gives "3.5". The Shock Ring card text changed.
- **Plague test** (`abilities_plague.test.ts:866`) expects "1.87"; the new format gives "1.9". Flood tier 1 is now "Deluge".
- **Storm.** Fork tier 1 is now "Split Bolt", and Fork's card uses `min(hit_cap, …)`. `storm.thunder.1.falloff` and `storm.fork.3.falloff` are still unread: remove them or make them real (I left them in case a test reads them).
- **Bombard.** Nothing required.
- **UI**
  - the new card number format (`fmtNum`);
  - hide DPS on every card of a sheet whose `before.dpsKnown` is false;
  - hook saving to `snapshot()` and `Game.fromSave`;
  - play the advance and ability-pick sounds from the shell;
  - the Overdrive text now reads "x1.1 tower damage per level".
- **FINAL.md** (not my file) has stale numbers in several tiers. Add a note at its top that `abilities.json` is the truth for numbers.

### Not reached
- **Damage dealers between 0.7 and 1.6.** Not stably: each condition has one or two families outside the band (no upgrades: Storm 0.37, Marksman 0.39, Plague 1.68; with upgrades: Storm 2.04, Plague 0.22). The measure swings 2 to 3 times under small changes.
- **Every family worth building.** The Marksman is a net loss and Storm is neutral by marginal waves; the Treasury is a small loss in long runs.
- **Plague in the fair harness.** About 5 times par on a saturated board.
- **Pacing monotonic.** Runs 5, 7, 9, 11 and 12 do not beat the run before them.
- **Not done.** Shatter's team effect is unmeasured; the Hailstorm full path is x9.2; Heavy Payload keeps a small loss against weak swarms; the lateral offset for `shove` was out of scope.

### Measured against reasoned
- **Measured.**
  - Every table above.
  - The Champion stack (x137 uncapped, x10 now).
  - The bot's unspent gold; the sell-rule loss; the weight of Chain Reaction.
  - The Marksman experiments; the tier ratios.
  - The Treasury converter level (pooled 0.54 without upgrades, where Treasuries rarely reach their converter tiers; 1.17 with them).
- **Reasoned.**
  - Why the Marksman loses by marginal waves (what it shoots at).
  - Why Plague differs between the harness and real runs (damage over time lost in a kill race).
  - That a higher refund has no exploit loop: the refund is below cost and sold tiers are lost. Interest pays at most twice a wave's kill gold, which is below the 10 to 30% lost on any developed board.

### Finish
- `bun run typecheck`: clean.
- `bun test`: 484 pass, 3 fail. All three are family tests that assert card text this pass changed at the agents' and the playtest's request: the Shooter card test, the Rally pick-sheet test ("3.48") and the Plague card test ("1.87").
- `bun run build`: fine.
- `bun scripts/gen-abilities.ts --check`: up to date.

## Third pass (in progress): state and next steps (2026-12-06)

Written at a milestone so that someone else can pick the work up if this agent is interrupted. The full third-pass report follows below when it is finished.

**Done (in the code, tests green except two family tests):**
- **Data and card fixes from `BALANCE_INPUT_3.md`:** Firestorm line and Wind-Up cap 1.2; Shatter, Heartseeker, Kill Shot, Afterglow and Line Up texts with the caps; Acid Bath `exposed` 0.15; the Rally card variables; Storm's typed "no falloff".
  - The generator knows `pct_cap`, `hit_cap` and `boost_cap`.
  - Kill Shot x2 and no pause. Heavy Draw x0.7 rate, x2.2 damage. Heartseeker prefers bosses only (core `bigFirst`).
  - Thunderclap x3, Arc Welder x0.5 at rate x3, Momentum 0.3 per kill, Flash Freeze every 4 s, Skyfall x2 every 6th, Artillery x1.4, Twin Salvo 60%, Storm Tree 30 hits, Pandemic jump 3, carriers 5/6.
- **Core:**
  - champion boost cap 25 (`BOOST_CAP_CHAMPION`);
  - the tier-less Marksman compares 3 candidate lines;
  - Storm base chain 1 at damage 150 (fewer, harder hits);
  - `changeOffer`; plain Treasury payouts recorded for the panel.
- **Bots:**
  - build order with fewer late-family copies and more Rallies;
  - Marksman on the Painter plan, placed off the short-range tiles;
  - tall, wide and idle bots.
- **Difficulty (the player's feedback, top priority):**
  - gate strength 100 with leak costs by kind;
  - age step x4 per age beyond one ahead of the world (`AHEAD_PRICE`, counted 10 waves ahead);
  - age-step base prices doubled;
  - regular health x4 to x6 and kill gold x1.8 over waves 1 to 60, fading to x1 by wave 100 (`EARLY_HP`);
  - world-age step x1.5 with the rest spread over the age (`AGE_GROWTH`);
  - armour without the early factor; Mender heals do not stack;
  - champion health 900, age boss x1.5 of a champion.

**Measured last** (`scripts/fight.ts --waves 200`, 6 seeds, no permanent upgrades):

| Bot | Falls at waves | Notes |
|---|---|---|
| idle4 | 12–13 | first leak at wave 6 |
| no advance | 24–34 | |
| mixed | 67–87 | wall at waves 61–70 |
| tall | 43–65 | |
| wide | 50–68 | |

- Mixed: champions 95% killed, age bosses 92%, at 42% of the lane; kill front 10% of the lane.

**Next steps, in order:**
1. The mixed bot's wall at waves 61–70 and the missing gate drip in waves 31–60. The waves reach the 650-enemy cap around wave 50. A cap growing with the world age smoothed it, but it holds the board at the 450 live cap, where crowd control stops and 8 Treasury family tests fail.
2. The boss kill point (target: the second half of the lane).
3. Re-measure family worth (`scripts/marginal.ts`), the paths (`scripts/tiers.ts full:...`) and pacing (`scripts/meta.ts --seeds 5`) on the new curve. Retune Modern at run 3–4 and Future at run 8–10. The gate-100 state before the curve work had Future at run 10 but a plateau.
4. Hand the two family tests on (Marksman "Lance 5 … Momentum", Shooter "Hailstorm 5 … spins up"): both expect kills or spin-up inside windows that the tougher waves no longer give.

## Third pass (2026-12-06)

Brief: `BALANCE_INPUT_3.md`, plus the lead's later rulings after the first real player's feedback, which took priority ("regular enemies way too weak, bosses walk through"; then T1 to T6). All measurements are on the committed game (no scratch copy), with the mixed bot unless named. Seeds are s x 1000 + 7.

### Difficulty curve (the player's feedback; done first)
- **Gate strength 100** instead of 20 lives. A leak costs by kind: swarm kinds 1, Warden, Splitter and Mender 2, Brute 3, champion 15, age boss 30. Hull Plating +10 per level, Reinforce +25. The field names `lives` and `maxLives` are unchanged.
- **Age steps.** One that puts a tower more than one age ahead of the world costs x4 per extra age (`AHEAD_PRICE`), counted against the world age 10 waves ahead (`AHEAD_LEAD`). Base prices are doubled (`ADVANCE_BASE`).
- **Regular health per band of ten waves** (`HP_BANDS`): x5.3, 6.4, 6.6, 8.8, 9.4, 8, 4.7, 2.2, 1.3, then x1 from wave 100. Bosses get x1.6 and kill gold x1.8 until wave 45, both fading to x1 at wave 90 (`EARLY_HP`). Armour does not take the health factor.
- **World-age step** x2.4 to x1.5, with the rest spread over the 30 waves of the age (`AGE_GROWTH`).
- **Spread inside a wave** (`ENEMY_SPREAD`): health x0.7–1.3, 8% elites with x3 health, speed x0.8–1.2. Enemies arrive in packs of 3–10 by kind (`PACK`).
- **Menders' heals do not stack** (one heal per enemy per 0.5 s). Twenty Menders used to give a crowd about 30% regeneration per second.
- **Bosses:** champion health 450 to 900; age boss 3 to 1.5 times a champion.
- **Bots:**
  - tall (a few towers, the most advanced first, no hoarding), wide (many cheap towers), idle4 (the starting gold only, never touched);
  - a second line built near the exit for three waves after a leak;
  - mixed build order with fewer late-family copies and more Rallies.
- **Measuring:** `scripts/fight.ts` reports kill position, bosses, the share of gate loss, ages ahead, gate loss per band, and cliffs (T6).

**Before** (start of the pass, gate 20; waves 1–60, 6 seeds): every bot passed wave 60 without losing a life.
- Regular enemies died at 6–10% of the lane.
- Champions were killed 54/54 and age bosses 12/12.
- The tall bot was 3 ages ahead at wave 30.

**After** (`fight.ts --waves 200`, no permanent upgrades, 6 seeds):

| Bot | Falls at waves | Gate loss per 10-wave band (mean of runs alive) | Largest single-wave loss before the last 10 | First leak → fall (waves) | Share of loss to bosses | Champions / age bosses killed, mean kill point |
|---|---|---|---|---|---|---|
| idle4 | 12 12 12 13 12 12 | first leak at wave 8–9 | 0 | 4–5 | – | – |
| no advance | 24 24 31 33 25 23 | 0 17 70 41 | 0–15 | 3–14 | 30% | – |
| tall | 90 81 81 90 74 66 | 0 0 0 0 5 17 26 53 21 | 30–45 | 11–22 | 52% | 54/70, 9/12, at 33% |
| mixed | 97 93 83 92 92 60 | 0 0 5 0 0 13 0 28 60 24 | 0–30 | 4–31 | 68% | 72/89, 10/16, at 42% |
| wide | 44 24 56 60 50 41 | 3 7 24 13 34 92 | 0–45 | 2–20 | 32% | 22/31, 3/5, at 55% |

Kill front (mixed, mean lane progress at death per band): 13 12 8 8 6 4 5 6 10 26%. Live enemies per band: 85–360.

- **T1, met.** The untouched starting board leaks from wave 8–9 and falls at 12–13. The bot that never advances falls at 23–33.
- **T6, met for idle4 and mixed.** The idle board falls over 4–5 waves. Mixed's largest single-wave loss before its last ten waves is at most 30.
- **T2, partly met.** The run length is right (mixed 60–97). The drip exists for tall but not for mixed, which loses almost nothing before wave 78: its mid-game surplus over the waves is large. Raising waves 21–70 by a further x1.6–2 left mixed unchanged and killed tall and wide by waves 25–50.
- **T3, partly met.** Tall 52% to bosses, wide 32%, mixed 68%.
- **T4, partly met.** Kill rates are 77–81% for champions and 60–75% for age bosses, at 33–55% of the lane: later than before (16%), but not yet the second half.
- **T5, partly met.** Tall (median 81) is level with mixed (92). Wide (median ~47) is not.
  - Wide's runs end to Brutes, Wardens and Menders: many cheap towers with only the cheapest track stay at the armour floor.
  - Tall's short runs earlier were hoarding for age steps priced x4 or x16 by the ahead rule. The bot no longer hoards, and a human would hit the same trap.
- **Kill front: not moved.** Health up to x15, spawns twice as dense and enemies twice as fast all left it at 10–20%. The front tiles reach every arriving enemy at once; moving the front needs a weaker entrance (geometry) or a larger reshape of the economy.

### Family worth (marginal waves; mixed bot, 8 seeds)
Mean wave reached with all families, then the waves lost when the family is left out.

| Family | Start of pass, no upgrades (88.1) | Start of pass, with upgrades (117.0) | End, no upgrades (86.3) | End, with upgrades (101.1) |
|---|---|---|---|---|
| Shooter | 4.6 | 13.0 | 17.4 | −7.8 |
| Bombard | 8.7 | 23.7 | 48 (runs end at waves 13–14 without them) | 3.8 |
| Snare | 3.3 | −1.4 | 3.3 | 0.6 |
| Treasury | 5.7 | 3.2 | 9.9 | −0.4 |
| Marksman | −4.4 | −5.4 | −2.1 | −5.0 |
| Rally | 14.0 | 25.5 | 21.5 | 9.8 |
| Plague | 8.1 | 19.6 | 1.5 | −5.5 |
| Storm | 1.8 | 2.9 | 0.2 | −4.0 |

Not reached. With upgrades the runs now stop at a wall around waves 100–107, where the health factor has faded and permanent upgrades do not carry the board further. All families bunch there, so the measure barely separates them.

Experiments with the Marksman (8 seeds each): Executioner plan, Lance plan, Painter plan, half the build-price premium, placement off the short-range tiles. None moved it beyond ±3 waves. The Painter plan was best (+1.8 without upgrades, −1.1 with) and is the bots' plan now.

The Storm experiments did not help either: damage x2.7, half the premium, First targeting, entrance or exit placement. A fresh Storm does matter in a run, though (principle 3): in its first 10 waves it makes 6–72% of all kills on 5–11% of the board's gold. Removing it changes nothing because the kills it makes would otherwise be made by others.

Rallies already do not stack: since the first pass only the strongest damage boost and the strongest rate boost reach a tower. Weakening the Rally (boost 0.12, Power +4%) left it at 19 waves and broke two Rally family tests. Reverted.

### Paths (`tiers.ts`, the full path against the same tower with no tiers, 2 seeds; harness damage, not leaks)
- **Shooter:** Volley x7.9, Hailstorm x7.2, Longshot x7.2.
- **Bombard:** Cluster x5.2, Heavy x5.2, Siege x18.7 → x8.0 (Skyfall x2 every 6th, Artillery x1.4, Twin Salvo 60%).
- **Snare:** x1.5 / 2.2 / 1.5. It is a control family; damage is not its measure.
- **Treasury:** the Mercenaries path deals board x15 of a lone Shooter partner; the other paths are economy.
- **Marksman:** Lance x4.9, Executioner x1.6 → x2.2 (Heavy Draw x0.7 rate, x2.2 damage; Heartseeker bosses only), Painter x5.1 (Afterglow 0.3 → 0.15).
- **Rally (board):** Drums x3.1, Banner x8.4, Signal x0.6 (with one partner the Signal path cannot show; it is about many towers).
- **Plague:** Carrier x2.1–2.3 (data changes did not move it: request below), Flood x3.1, Corrosion x8.0.
- **Storm:** Fork x10.3 → x6.6 (Storm Tree 30 hits), Thunder x5.3, Static x3.3.

Picks:
- Ascend board x2.0: the champion cap of 25 works.
- Mentor and Hold the Line x1.00 in the harness (no age gap, no boss there).
- Acid Bath x1.16; Thunderclap x2.4; Arc Welder x1.25; Heavy Draw x1.19.
- Shatter x1.01 and Momentum x1.00: requests below.
- Heartseeker x1.00 (no boss in the harness).

### Pacing with permanent upgrades (`meta.ts --seeds 5`, median wave per run)
Before (start of pass): 88, 105, 129, 131, 129, 143, 129, 134, 150, 159, 168, 160.

| Run | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Median wave | 83 | 96 | 107 | 111 | 132 | 142 | 115 | 142 | 150 | 159 | 167 | 168 |

Modern at run 5 (target 3–4), Future at run 9–10 (target 8–10). Run 7 dips, so the runs are not all monotonic. Changes: Overdrive back to x1.08; shards halved (`shardsFor` divisor 5 → 10).

### Every data and constant change of this pass
- **`src/config.ts`:**
  - `START_LIVES` 100, `LIVES_PER_META` 10, `REINFORCE_LIVES` 25;
  - leak costs per kind (Warden, Splitter, Mender 2; Brute 3; champion 15);
  - champion health 900; Mender heal 0.05 without stacking (core);
  - `EARLY_HP`, `HP_BANDS`, `AGE_GROWTH`, `ENEMY_SPREAD`, `PACK`, `WAVE_DUR` (old values; the knob is new);
  - Storm base damage 150 with base chain 1;
  - `META_STEP.dmg` 1.08; `shardsFor` divisor 10.
- **`src/data/ages.ts`:** `ADVANCE_BASE` doubled; `AHEAD_PRICE` 4; `AHEAD_LEAD` 10; `TOUGH_STEP` 1.5; `AGE_BOSS` hp 1.5, lives 2.
- **`src/abilities/api.ts`:** `BOOST_CAP_CHAMPION` 25; `healedAt` on enemies.
- **`src/game.ts`:**
  - the champion cap; the ahead price;
  - boss and armour factors;
  - wave spread; Mender heals; Heartseeker `bigFirst` bosses only;
  - the tier-less Marksman compares 3 lines;
  - `changeOffer`; plain Treasury payouts recorded for `familyView`.
- **`abilities.json`:**
  - Firestorm `windup_max` 1.2 and its line;
  - Shatter, Heartseeker, Kill Shot, Afterglow and Line Up texts with the caps;
  - Acid Bath `exposed` 0.15 with its line, card and rule;
  - Rally cards (`champ_boost`, `crescendo_boost`, `boost_cap`);
  - Storm: Storm Tree card and line, Thunderclap line;
  - Kill Shot x2 and new texts; Heavy Draw rate x0.7, damage x2.2;
  - Thunderclap x3; Arc Welder x0.5 at rate x3;
  - Momentum 0.3 per kill; Flash Freeze every 4 s;
  - Skyfall x2 every 6th; Artillery x1.4; Twin Salvo 60%;
  - Storm Tree 30 hits; Leaping Arc sparks 20%;
  - Patient Zero 5 carriers at radius 1.2; Pandemic jump 3, 6 carriers at radius 1.3;
  - Afterglow 0.15.
  - The generator knows `pct_cap`, `hit_cap` and `boost_cap`.
- **Bots:** marksman plan Painter; marksman placement penalty 1.0; new build order; tall, wide and idle bots; second line; `fight.ts`; kills per gold in `sim.ts`.
- **Tests (mine):** champion cap, `changeOffer`, Treasury payouts, the mass-kill sound and the caps from earlier passes; gate and lives constants; age-step price with the ahead rule; `rich()` with 1e15 gold; save-restore tolerance.

### Requests to family agents (exact)
- **Marksman:** in `marksman.ts` (about line 485) `bigOnly` should test `fav.boss` only, matching the core's `bigFirst`, which now prefers bosses only.
- **Momentum:** also gain on every enemy hit, not only kills, with a new data number `per_hit` 0.03 up to `max`. Kills are rare at its age, and it measures +0% alone.
- **Snare, Shatter:** the x2 also for enemies Slowed by this Snare inside its field, with a new data number `slowed_mul` 1.25. It measures +1%, because freezes are rare.
- **Plague, Carrier path:** carrier clouds give `poison_mul` (new, 2.0) times the tower's poison. The path stays at x2.1–2.3 whatever the data numbers.
- **Rally:** the card variables `champ_boost` / `crescendo_boost` / `ascend_mul` and `rallyLiveMul` should use `BOOST_CAP_CHAMPION` for the champion (today they use `BOOST_CAP`, so the cards understate a champion).
- **UI:**
  - "Gate" instead of lives, and "The gate has fallen";
  - Hull Plating and Reinforce texts come from config;
  - "Boss first" instead of "Big first";
  - `changeOffer(t)` gives exact change cards (`kept` marks the current path).

### Measured against reasoned
- **Measured:** every table above, the Marksman and Storm experiments, the fresh-Storm kill shares, and the causes of the short tall and wide runs (hoarding; armoured waves).
- **Reasoned:**
  - that the kill front is a matter of tower placement and not of health;
  - that the mixed bot's mid-game surplus comes from its composition (Rallies, spend-down) rather than from any single number.

### Finish
- `bun test`: 507 pass, 0 fail.
- `bun run typecheck`: clean.
- `bun run build`: fine.

### State and next steps
1. **The wall around wave 100–107 with permanent upgrades.** The extra health has faded there, so meta runs bunch at the Modern wall. Pacing has Modern too late (run 5). Extend `HP_BANDS` past wave 100 at a lower level, or slow the meta.
2. **T2 drip for mixed and the boss kill point (T4).** Mixed needs mid-game pressure that does not delete tall and wide. Candidates: armour that matters less for cheap towers (helps wide), or bosses that resist slows late in the walk.
3. **Family worth on the new curve:** Marksman, Storm and Plague (with upgrades) are below zero; the requests above are the next lever.
4. **The kill front** needs a geometry or economy decision by the lead.

### Handover for the fourth pass

**Where every target stands** (measured at the end of the third pass; tables above):

| Target | State | Figures |
|---|---|---|
| T1, standing still loses | met | idle4 leaks from wave 8–9 and falls at 12–13; the bot that never advances falls at 23–33 |
| T2, keeping up costs a steady drip | run length met, drip met for tall only | mixed falls at 60–97 but loses almost nothing before wave 78 |
| T3, regulars and bosses share the loss | partly met | share to bosses: tall 52%, wide 32%, mixed 68% |
| T4, bosses about 4 in 5, late in the lane | partly met | champions 77–81%, age bosses 60–75%, at 33–55% of the lane |
| T5, tall, mixed and wide end close together | met for tall and mixed; wide up to about 25 waves earlier is accepted by the lead | medians: tall 81, mixed 92, wide about 47 |
| T6, no cliffs | met for idle4 and mixed; tall and wide have single waves of 30–45 | |
| Every family worth about 3 waves or more | not met | Marksman, Storm, Plague and Shooter fail with permanent upgrades; Marksman and Storm fail without; Snare and Treasury are marginal |
| Hit matters in its unlock world (principle 3) | met for Storm | a fresh Storm makes 6–72% of kills in its first 10 waves |
| Picks never worth nothing | open | Shatter, Momentum and the Carrier path (requests above); Mentor and Hold the Line show only in their situations |
| Full paths about 5 to 8 times | mostly met | Siege 8.0, Fork 6.6; low: Executioner 2.2, Carrier 2.3, Thunder 5.3, Static 3.3, Snare (control) |
| Pacing (each run further; Modern run 3–4, Future run 8–10) | not met | run 7 dips; Modern at run 5; Future at run 9–10 |
| Damage dealers 0.7–1.6 times par | superseded | the lead now measures by marginal waves |
| Treasury converters about 1.3 | met | `CONVERT_PAR` 1.3; measured 1.1–1.3 with converter tiers |
| Card lines true | met | 507 tests pass, including every family's card test |
| `changeOffer` | done | |
| Treasury payouts recorded for every Treasury | done | |

**Levers added** (constant, where, and what moving it did):

| Constant | Where | What moving it did |
|---|---|---|
| `START_LIVES` 100, `LIVES_PER_META` 10, `REINFORCE_LIVES` 25; enemy `lives` (1/2/3, champion 15) and `AGE_BOSS.lives` 2 | config.ts, data/ages.ts | turned sudden deaths into runs that fall over several waves |
| `HP_BANDS` (regular health per 10-wave band, x1 from wave 100) | config.ts | the main difficulty lever |
| `EARLY_HP.boss`, `.gold`, `.peak`, `.until` (bosses and kill gold until wave 45, fading to x1 at 90) | config.ts | |
| `AHEAD_PRICE` 4 | data/ages.ts | made 2 ahead a stretch and 3 rare |
| `AHEAD_LEAD` 10 | data/ages.ts | let towers step up just before the world advances; softened the wall at wave 61 a little |
| `ADVANCE_BASE` doubled | data/ages.ts | slowed early advancing; this is also part of the late-game weakness |
| `TOUGH_STEP` 1.5 with `AGE_GROWTH` | data/ages.ts, config.ts | keeps the same total per age, but it is a step, not a cliff; did not by itself remove the wall at waves 61–70 |
| `ENEMY_SPREAD` (health 0.6 spread, 8% elites at x3, speed 0.4 spread) and `PACK` (pack sizes by kind) | config.ts | made the idle board fall over 4–5 waves instead of one; little effect on mixed |
| `WAVE_DUR` (spawn time) | config.ts | denser spawns did not move the kill front, filled the 450 live cap (where crowd control stops) and broke family real-wave tests; left at the old values |
| `MAX_PER_WAVE` 650 | config.ts | 900 smoothed the wall at waves 61–70 (mixed reached 88–98), but held the board at the live cap and broke 8 Treasury long-run tests |
| Champion health 900, `AGE_BOSS.hp` 1.5 | config.ts, data/ages.ts | 600–900 moved the kill point from 36% to 42% of the lane and lowered the kill rate; age boss x2 gave only 46% kills for mixed |
| `BOOST_CAP_CHAMPION` 25 | api.ts | Ascend measurable (x2); Mentor and Hold the Line still situational |
| Mender heal without stacking | game.ts `HEAL_GAP` | removed the wall at waves 66–68 caused by heal stacks |
| Armour without the early factor | game.ts | the heavy waves are no longer walls |

**Scripts:**

| Command | What it does |
|---|---|
| `bun run scripts/fight.ts --seeds 6 --waves 200 [tall mixed wide idle4 noAdvance]` | the T1–T6 table (about 10 minutes for all bots) |
| `bun run scripts/marginal.ts --seeds 8 [--meta decent] [baseline family ...]` | marginal waves (about 20 minutes per meta level) |
| `bun run scripts/meta.ts --seeds 5` | pacing (about 25 minutes) |
| `bun run scripts/tiers.ts --seeds 2 --secs 25 full:<family>:<path> <tierId> ...` | path and pick worth in a busy-lane harness (damage, not leaks) |
| `bun run scripts/sim.ts mixed --seeds 10 [--decent]` | shares, lifetime damage and kills per gold |
| `bun run scripts/refund.ts`, `bun run scripts/bands.ts`, `bun run scripts/bench.ts`, `bun run scripts/fair.ts` | as in the earlier passes |

Measure from a snapshot copy of the repository (`cp -r src scripts concept` into a scratch folder with `node_modules` linked), so that edits do not leak into a running batch. Machine time: one mixed run is 2–6 s.

**Tried and did not work** (do not try again without a new idea):
- To move the kill front: regular health up to x15; spawns twice as dense; enemies twice as fast; storm placed at the exit; storm on First targeting.
- To make Storm worth waves: damage x2.7.
- To make the Marksman worth waves: damage x1.5; no build-price premium; Bombard-priced upgrades; the Executioner plan (worse); the Lance plan (about 0).
- To weaken the Rally: 0.12 boost with Power +4%. It still added 19 waves and broke Rally tests.
- For pacing: a hump-shaped early health factor (x8 or x15 killed tall and wide); doubling champion health (fewer kills); the sell-and-rebuild rule (−16 waves); a 90% refund.
- For the Carrier path: more carriers, Delirium 0.3 (no change).

**Open problems, in order:**
1. **Families that add no waves or cost waves on this curve:** Marksman (both conditions); Storm (both); Plague, Shooter and Treasury with permanent upgrades; Snare (small). With upgrades all runs bunch at the wall around waves 100–107, so the measure barely separates families. Fix the wall first, then re-measure.
2. **The wall at waves 100–107 with permanent upgrades** (`HP_BANDS` ends at wave 100; the base curve takes over). Extend the bands past 100 at a lower level, or flatten the base growth there.
3. **Pacing:** run 7 dips and Modern comes at run 5. Re-tune `shardsFor`, `metaCost` or `META_STEP` after point 2.
4. **Age bosses:** killed 63% by mixed, and every boss dies before the second half of the lane. Candidates: bosses resist slows late in their walk; bosses with more health but less armour.
5. **The family requests above:** Marksman `bigOnly`, Momentum per hit, Shatter on slowed enemies, Carrier poison, Rally cap variables.
6. **UI for the wide lesson:** the next-wave preview should say "Armoured: Brutes and Wardens shrug off weak hits — upgrade damage or bring Bombards" when Brutes and Wardens are most of a wave's health, and "Menders heal the pack — focus them or burst the crowd" when it carries Menders. The game knows both from `nextWave().groups`.

**How to use the Tower Lab harness** (`src/lab/sim.ts`, `src/lab/engine.ts`) before going back to the bots:
- For each family and each age it can have, put one tower with five upgrades per age (the 3/1/1 pattern from `bands.ts`) on one isolated straight lane. Feed it the real wave of the first, middle and last wave of the matching world age, and read kills, leaks and damage per gold.
- That gives a per-age worth table without the kill race of the full board (who stands at the front). Set each family's base damage so that a tower kills a similar share of a wave of its own world age per gold spent.
- Then set the tiers so that a single pick adds 40–80% and a full path 5–8 times, measured in leaks on the lane, not damage.
- Only then go back to the bots and marginal waves, which judge composition. The lab cannot judge Rally, Snare or Treasury alone; use two lanes with a partner tower for those.

## Fourth pass (in progress): state and next steps (2026-12-06)

Written at a milestone so the work can be picked up. The full report follows when the pass ends.

**Done (in the repository, suite green):**
- Step 0: the core uses `shatterMul(e, time)` in `hurt()` and `dot()`; data keys `marksman.lance.3.per_hit` 0.03, `snare.frost.3.slowed_mul` 1.25, `plague.carrier.1.poison_mul` 2 with their texts; Thunderclap and Storm Tree read "at full damage" (the generator refuses that wording if their falloff becomes non-zero).
- `scripts/lane.ts` (straight-lane harness; `--help`): `run`, `sweep <family>`, `worth`, `calibrate`; `--shape u`; fixed calibration in `scripts/lane-cal.json` (recalibrated once after the armour change; do not recalibrate casually, it moves every baseline).
- Armour follows enemy health to wave 15, then x12 per world age (`ARMOR_KNEE`, `ARMOR_GROWTH`, `armorScale` in config.ts); champion armour 3 -> 0.6. Before, from the Bronze Age every standard hit of every family was below Brute and boss armour (a flat x0.3 for all).
- Family numbers from the eight analysts (`concept/docs/balance4/*.md`), re-measured after the armour change (list in the message to the lead and in the final report).
- `Enemy.elite`; exported `HEAL_R`, `SHIELD_DELAY`, `ARMOR_FLOOR`; Move and swap (`moveQuote`/`moveTower`/`swapQuote`/`swapTowers`, `MOVE_PRICE` 0.1, `MOVE_PAUSE` 2 s; tests/move.test.ts); `dps()` single-target for every family plus `hitsPerShot()`; Treasury Bounty strongest-wins.
- Bots: crowd value from `hitsPerShot`; Plague and Storm swap onto the best entrance tile; Snare next to damage towers; a Rally skipped when it reaches fewer than 2 unboosted towers.

**Next:** boss health (bosses now die at 27% of the lane, 90% killed); mid-run pressure (T2: mixed loses nothing before wave ~70); Marksman and Plague still cost waves in runs (bots' Marksman plan to Lance is being tested); Rally numbers wait for two Rally tests; Snare half-slow at the live cap waits for the Snare test; pacing with permanent upgrades.

## Fourth pass (2026-12-06): stopped by a change of direction, handover

The player is replacing the tower system (one tower type with a mastery tree; today's eight families become masteries). This pass stopped there. The tree is green: `bun run typecheck` clean, `bun test` 563 pass / 0 fail, `bun run build` fine. Everything below is in the repository; nothing half-done was left in (the late-family bot rule is an option, off; the halved skipped-age price and the stronger meta were tested in copies only and are NOT in).

### What is in (data and constants changed this pass)
- **Core:** `shatterMul` in `hurt()`/`dot()`; armour now `def.armor x armorScale(w)` (follows health to `ARMOR_KNEE` 15, then `ARMOR_GROWTH` x12 per world age), champion armour 3 -> 0.6; Snare slows count at half strength at the live cap (`speedOf`); Treasury Bounty is the strongest Treasury's, not the sum; Splitter riders share `SPLIT_SHARE` 0.5 of the splitter's health; `Enemy.elite`; exported `HEAL_R`, `SHIELD_DELAY`, `ARMOR_FLOOR`.
- **New actions/API:** Move and swap (`moveQuote`/`moveTower`/`swapQuote`/`swapTowers`, `MOVE_PRICE` 0.1, `MOVE_PAUSE` 2 s); Overtime (`OVERTIME_MUL` 2; `UpgradeQuote.overtime`/`.surcharge`; single levels past the fifth of an age at x2, x4, x8 ...; x10/Max stop at five; resets at the Advance); `dps()` = single target for every family, `hitsPerShot()` = up to N targets, `StatView.hits`.
- **Enemies:** champion health 900 -> 3000, `AGE_BOSS.hp` 1.5 -> 2; Mender heal 0.05 -> 0.015; Warden shield 0.8 -> 0.5. Stone boss "War Mammoth".
- **Families:** Shooter dmg 10 -> 28, step 2.25 -> 2.15, Eagle Eye rate 0.8 -> 1.0; Bombard dmg 31 -> 24, Heavy Payload x2.8/x1.7 -> x1.8/x1.35, Artillery flight 0.6 (spread aim in the module) and radius x1.3, Incendiary 0.4, Twin Salvo 0.75; Marksman dmg 28 -> 70, track base prices 40/50/55, step 2.3; Plague dmg 100 -> 80, Toxin 0.25, Carrier `poison_mul` 2; Storm dmg 150 -> 120, Thunderclap x4/+3 (only the first strike of a Fork tree), Arc Welder range 0.8 dmg 0.8, Static Charge share 0.5 (+ own extra jump), Overload 0.5, Storm Tree 20 hits; Rally boost age step 1.0, base boost 0.5, Power 0.02, age-step base 1100, Champion x2, Crescendo `max` 0.5; Treasury income 12.5, age-step base 640; Snare `slowed_mul` 1.25; Momentum `per_hit` 0.03; Shred `exposed` 0.2, `cracked_per_hit` 0.1; Shrapnel = share of max health (capped). All card texts templated and true (card tests pass).
- **Scripts:** `scripts/lane.ts` (harness), bots: crowd value via `hitsPerShot`, Plague/Storm swap onto the entrance, Snare beside damage towers, Rally skipped when it reaches < 2 unboosted towers, overtime from surplus gold.

### Last measured tables (snapshot s3 = the repository minus later card/test/bot-option edits)
Bots, no permanent upgrades, 6 seeds (`fight.ts`), start of pass -> now:

| Bot | Falls at (start) | Falls at (now) | Notes now |
|---|---|---|---|
| idle4 | 12-13 | 13-14 | first leak at 10-11, falls over 3-5 waves (T1 met) |
| noAdvance | 23-33 | 33-38 | |
| mixed | 60-98 | 59-90 | gate loss per band 0 0 5 0 0 12 0 45 58; first leak usually at wave 80 (T2 not met) |
| tall | 66-90 | 62-80 | |
| wide | 24-64 | 58-67 | the armour fix made cheap towers count |

Bosses (mixed): champions 62/78 killed (79%), age bosses 10/11, at 48% of the lane; 44% of the gate loss to bosses (start: 80%/63%, at 42%, 70% to bosses). T3 and T4 roughly met.

Marginal waves (8 seeds; no upgrades / decent upgrades), start -> now: Shooter 19.0/-9.7 -> 43.9/8.8; Bombard 48.7/1.4 -> 0.1/-3.1; Snare 1.5/0.5 -> 6.8/5.1; Treasury 11.3/-1.2 -> 3.5/4.0; Marksman -3.3/-5.6 -> -2.0/-1.2; Rally 21.0/8.6 -> 8.1/11.8; Plague 2.8/-6.2 -> 5.3/(n.m.); Storm 0.5/-4.2 -> 0 (the bot never reaches a Storm before its run ends). A run no longer depends on the Bombard; it now depends on the Shooter (the bot's opener and most frequent tower), and the late families are still not worth their price in a run.

Pacing with permanent upgrades (`meta.ts`, 5 players, median wave per run 1-12): start 83 96 107 111 132 142 115 142 150 159 167 168; now 83 88 102 103 108 110 105 107 113 129 140 114. Worse: a wall at waves 103-113 (Industrial world). Tested in a copy, not in: Overdrive x1.12 and shards /7 (interrupted).

Lane worth (`lane.ts worth`, plan build, own world age, x mean of the damage families), start -> now, ages 0-5: Shooter 0.39 0.64 0.31 0.30 0.46 0.46 -> 0.64 0.82 0.66 0.76 1.00 0.99; Bombard 1.61 1.89 1.75 1.83 1.74 1.76 -> 1.36 1.01 0.94 1.08 0.92 0.96; Marksman 0.47 0.18 0.23 0.20 0.20 -> 1.18 0.76 0.80 0.69 0.72; Plague 1.76 1.65 1.18 1.05 -> 1.64 1.61 1.33 1.23; Storm 0.99 1.44 1.53 -> 0.74 1.06 1.10. Boss waves now 0.72-1.25 for every damage family.

### What the new system must keep (learned, measured unless marked)
1. **Difficulty model.** Gate strength 100 with leak costs by kind (swarm 1; Warden, Splitter, Mender 2; Brute 3; champion 15; age boss 30) turned sudden deaths into falls over several waves; keep it. Regular health per 10-wave band (`HP_BANDS`, x5.3 to x9.4, fading to x1 at wave 95) with kill gold x1.8 fading by wave 90 is what makes standing still lose (T1: the untouched starting board falls at 13-14). Packs of 3-10 per kind and a health spread inside a wave help the idle board fall gradually, but do NOT soften the fall of a developing board (a log-normal spread with sigma 0.8 changed nothing for mixed).
2. **Armour must scale with tower hits, not enemy health.** It grew x80 per age while hits grew x12, so from the Bronze Age every hit of every family was at the 30% floor: armour became a flat x0.3 and erased the difference between hard and light hitters. Now x12 per age after wave 15; a boss carries a Brute's armour; bosses are defined by health.
3. **Power must keep growing inside a world age.** With "five upgrades, then Advance" and the next age step priced x4 (two ahead), a board's power is frozen for most of each world age while enemy health grows about x1.16 per wave (x80 per age, offset partly by the bands). So early in each age the board erases everything at the entrance (the player's "cleared everything as it came out") and late in the age it hits a wall within 1-4 waves. Measured: mid-run health x3.2 still cost mixed nothing before wave 62 and it fell at 67-83 regardless; AHEAD_PRICE 2 or AHEAD_LEAD 20 changed nothing; 10 upgrades per age moved mixed from 80-83 to 93-103, tall from 59-67 to 88-92 and stretched the fall to 9-14 waves. Overtime at x2 compounding is in but barely used by the bots (it gets expensive fast; the bot buys it only from surplus gold), so the cliff is still there. The new system needs a power source that grows smoothly with gold inside an age (cheap mastery points, or overtime with a gentler factor such as x1.3-1.5), and only then should mid-run health be raised for T2.
4. **Composition walls.** Waves with many Wardens and Menders were the single waves that ended a board: below a damage threshold a pack with recharging shields and stacked healing is immortal. Non-stacking heals (third pass), heal 0.015 and shield 0.5 soften it; any regeneration must stay small next to what a board one step behind deals.
5. **Bosses.** With fair armour, champions need about 3000 base health (x3.3 the old) to die in the second half of the lane about 4 times in 5; boss waves pay about 10x a regular wave in gold (half of each decade's gold), which makes the economy lumpy (bounty and Harvest follow it; timers do not).
6. **Caps.** The 450 live cap is reached at waves 31-40 (8 of 10 waves, about 1 s each) and in falling waves; at the cap slows now count half, freezes and shoves nothing. Keep `PCT_HIT_MUL` (3x own hit) on every percent-of-health effect and the boost caps (x10, champion x25).
7. **Per-mechanic worth (lane, now):** area blasts (Bombard) and poison pools (Plague) are strongest per gold against the dense packs of this game; Plague's value is entirely placement (third tower at the entrance stops 97.8% of a wave, downstream 85.9%), so it needs a move action or entrance placement. Single-target fire (Shooter, Marksman base beam) needs about 3x the per-hit damage of an area tower to be worth its gold against 600-enemy waves. Chain lightning: Fork x Thunderclap multiplied into a degenerate mix (now cut). Rally boosts that grow additively with Power levels and an age step outgrew everything (x4.5 of a fourth Shooter per gold at Future); a flat boost with a price that scales like the towers it boosts is near par. Treasury pays back in 5-10 waves with tiers, 9-21 without; additive Bounty across Treasuries was a runaway. Snare is at par next to two or more damage towers, worth little next to one. Late families pay a skipped-age price that makes their first copy a loss in runs (halving it measured no gain for Storm/Marksman); the new system should not charge a lump price for a mastery's catch-up.
8. **Lane harness for masteries.** `scripts/lane.ts` builds a tower through the game's own API (`buildTower` from `src/lab/sim.ts`), replays a recorded spawn schedule (`makeSchedule`) so every configuration meets the same enemies, prices it in its own world age, and reports health stopped per gold against a fixed calibration (`lane-cal.json`: per world age, the health at which the damage towers' standard builds stop half a regular wave). For a tower made of masteries: extend `TowerSpec`/`toConfig` with the mastery picks, keep `buildTower`'s "unlimited gold, game's own calls" rule, use `--shape u` for beams and long ranges, judge single masteries by what they add to a standard build per gold, and recalibrate once (`lane.ts calibrate`) when the base tower changes, never between before/after comparisons. One tower on a straight lane is far weaker per gold than a real board (U-turns, Rallies, perks, ahead ages), hence the calibration; the harness cannot see composition (marginal waves in the bots still decide that).

### Requests outstanding
None open with family agents (all eight answered this pass). Not done: the U lane in the Tower Lab is the lab agent's; T2 drip; pacing with permanent upgrades (wall at 103-113).

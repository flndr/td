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

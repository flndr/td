# Lead's notes: state of the project

Written by the lead (main session) on 2026-12-06 so the work can continue after its context is compacted. Read this first, then `BUILD.md`, `BUILD_PLAN.md` and `ABILITY_NOTES.md` in this folder. Internal agent ids are not here; they are in the session scratchpad at `/tmp/claude-0/s/158573741181/scratchpad/LEAD_STATE.md`.

## The player and how they want to work

- Wants a tower defense game for the browser, iPhone first, as a power fantasy: "become super strong and kill super many waves and have fun", explicitly not a puzzle.
- Steers actively, often by voice, and changes direction quickly. Answers are short ("1. a, 2. ok, 3 build it"). Wants to SEE things (screenshots, playable links) before deciding.
- Told the lead to delegate everything to sub-agents (Opus), keep the main session free to chat, use as many agents as needed and go fast.
- Mostly writes English; one message was German.

## Decisions the player made (in order)

1. Stack: TypeScript, Vite, Bun; Preact + signals for the UI (lead's recommendation, accepted).
2. First look: dark neon with swarm enemies. Later replaced, see 6 and 7.
3. Technology ages: Stone, Bronze, Medieval, Industrial, Modern, Future. Real-world maps that change with the age.
4. Towers advance through the ages INDIVIDUALLY, bought with gold ("way cooler" than advancing everything at once). The world (enemies and board) advances by itself every 30 waves ("like 30").
5. Name: "Age of Defense".
6. The Future age must NOT be neon; it must match the other ages' style.
7. Look: like remastered 1990s strategy games (they named Age of Empires and the Command & Conquer games and sent two screenshots) "as a general idea. Don't copy it exactly." No pixel-crunch version; "remastered". Of two test routes they chose route A: real 3D models pre-rendered to sprites.
8. Tower abilities: every 4th or 5th upgrade is the age step, and then the player picks a special ability (their examples: piercing; double, triple shot; extreme range; lower range but extreme fire rate; cluster bombs). They approved the merged design (three paths per family) with "ok", and asked for a screen to select and explain abilities.
9. "Build it."

## Rulings the lead made on the player's behalf (they can overrule any)

All in `BUILD.md`. In short: five upgrades per age then Advance; a new tower starts in its family's first form; four families from the start, the rest unlock by tech level (the highest age any tower reached); one map (Greenwood) drawn once per age; board has half a tile of margin above and below; picks can be deferred and the last one changed until the next wave; level-up perks wait as a badge; Treasury's age step x1.6; art ships as separate image files next to a single HTML page.

Later rulings, made during the build:
- Late-starting families (Marksman, Rally, Plague, Storm) get the power of the ages they skipped, at a matching price: a form's strength depends on its age, not on how many steps its family had.
- The core blast of a shell landing is exempt from the 48-hits-per-shot cap; the cap applies to hits made through ability hooks.
- Secondary hits (bounces, arcs, fragments) do not carry the Snare's Shared Chill.
- Run length: a first run without permanent upgrades ends in the Medieval or early Industrial world (about waves 70 to 100); after a few runs the Modern world; with most permanent upgrades the Future world (wave 151). Permanent upgrades are made stronger to allow that (damage compounds per level; a new one makes age steps cheaper); pacing target: Modern by about the third or fourth run, Future by about the tenth.

- Scenery plots: the Greenwood map has three fixed plots, the same tiles in every age, that can never be built on, so the board has room for standing scenery (the art lead found the boards looked empty because every non-lane tile was buildable). Tiles (column, row; 0-based): north-east (5,0) (6,0) (7,0) (8,0) (9,0) (9,1); south-west (0,12) (1,12) (0,13) (1,13); south-east (9,12) (8,13) (9,13). 88 buildable tiles remain (the simulation counted: 101 tiles off the lane, 13 of them plots). The art kit carries the list (`K.SCENERY_PLOTS`, `B.isPlotTile` in `art/kit/core.js`); the game must carry the same list (`SCENERY_TILES` in `src/config.ts`, refused by `canBuild`; in the code since 2026-12-06, the test for it not yet seen).

## Where everything is

- Repository: `/home/user/td`, remote `flndr/td`, branch `claude/tower-defense-game` (the repository was empty; default branch name `develop` has no commits). A stop hook in this environment requires committing and pushing whenever the tree is dirty; the tree is often in an intermediate state while agents work.
- Commands: `bun run typecheck`, `bun test`, `bun run build` (one `dist/index.html` plus `dist/art/**`), `bun art/bake.ts <age>` (bakes an age's sprites with headless Chromium and software WebGL).
- Documents in `concept/docs/`: `BRIEF.md` (base game constraints), `AGES.md` (ages concept), `abilities/FINAL.md` and `abilities.json` (ability design; the JSON is the source of the generated `src/data/abilities.ts`), `BUILD.md` (rulings), `BUILD_PLAN.md` (architect's plan, file ownership, hooks, semantics), `ABILITY_AGENT.md` and `ABILITY_AGENT_PASS2.md` (briefs for the family agents), `ABILITY_NOTES.md` (everything the family agents reported: needs from the core, effects for the renderer, balance, deviations), `AGE_ARTIST.md` (brief for age artists), `STYLE_RTS.md` and `STYLE_RTS2.md` (look briefs). `art/README.md` is the art lead's rulebook.
- Code map: `src/game.ts` (simulation), `src/config.ts`, `src/types.ts` (contract), `src/abilities/` (framework plus one module per family), `src/data/` (ages, marks, generated abilities), `src/view/` (new sprite renderer and daylight effects), `src/ui/` (shell, store, HUD, dock, sheets) and `src/ui/ages/` (presentational components), `src/audio.ts` and `src/audio-map.ts` (107 synthesized sounds, mapped by family and age), `src/art/` (manifest), `art/` (3D sources, kit, baker), `public/art/` (baked atlases). Old neon renderer files (`src/render.ts`, `src/sprites.ts`, `src/fx.ts`) still exist and are reachable with `?r=neon`.

## Published pages (all private to the player)

| What | Link |
|---|---|
| First four look previews (design canvas) | https://claude.ai/artifact/Fyw7f6r8SCPBz4EU7M7Z8w |
| The neon game (playable, single file, last stable before the ages build) | https://claude.ai/artifact/Wvk7gP6onU3xqRzG2VZ1qx |
| Ages concept canvas (ages, tower families, style tests, look test round 2, ability paths, screen mock-ups, open questions) | https://claude.ai/artifact/8AryHP2JPNvukgaRjMCtZp |
| The new game, in progress (multi-file: page plus art) | https://claude.ai/artifact/Cb47kzLfcsojR1T63TRoG1 |

## State of the build

Done:
- Contract, ability framework, generated data, plan (architect).
- All eight ability families: 111 tiers, each tested against a stand-in and then through the real game (second pass). Suite: 454 tests green at the last check.
- Simulation core, first half: ladder, Advance, picks, tech level and unlocks, world clock with age bosses and the wave hold, nine shared statuses, every hook call site; structural balance fixes (family power bands, Treasury pegged to wave gold, hit-cap rule).
- New sprite renderer and daylight effects, with on-demand image loading and stand-ins for missing art.
- UI: components and wiring against the real game with the new renderer as default; remembered paths; perks as a badge; reference page.
- Sounds for six ages.
- Modern Age art (first pass), pipeline, kit, README.
- A first in-progress build is published (see table).

Art lead's report (received): pipeline, manifest, kit, README and the Modern Age are done; the Modern Age weighs about 730 KB, so six ages should come to about 4.5 to 6 MB; a frame of the preview page takes 1.5 to 1.7 ms here (no GPU, only comparable with itself). The kit's insides changed after the "kit ready" signal (tone mapping that keeps hues, deeper team red, darker grass), so every age must be re-baked once at the end. The kit is now FROZEN, insides included (signal "scenery plots in kit" received). Each bake now also writes optional manifest fields: `grounds` (ground point under each muzzle, for shot shadows) and `tops` (sprite top per facing, for health bars); the renderer does not use them yet.

Still running when this was last updated:
- Five age artists (Stone, Bronze, Medieval, Industrial, Future), each producing tower forms, nine unit kinds, a boss and the Greenwood board for its age. All five have been told about the scenery plots and the final re-bake against the frozen kit.
- Simulation core: fair cross-family balance harness, outlier tiers, permanent-upgrade rework and pacing, more tests, benchmark, final report; plus the scenery tiles in `src/config.ts` and `canBuild`.
- Art lead: filling the three plots on the Modern board, re-baking Modern, fixing the Modern boss's top.

Seen by the lead on 2026-12-06 (morning):
- All six ages have a first full bake in `public/art/` (towers, units, boss, board), 720 to 960 KB each, about 5 MB together. Stone, Medieval, Modern and Future tower sheets were looked at and sent to the player: readable at phone size, one material world, the Future age is white ceramic in daylight and not neon. The boards were still bare (before the scenery plots) and all are dark green grass that differs mainly by the road; check after the plots are filled whether the ages are told apart at a glance.
- The lead can make review sheets of any age itself in a few seconds: `bun art/bake.ts run /art/kit/review.js sheets '{"age":"<age>","x":0}' --out <folder>`. The old files in the scratchpad's `future-art/` folder (`sheet.png` and others) are from the rejected neon concept, not from the Future artist.
- `bun test`: 442 pass, 14 fail, 1 todo while the simulation core is reworking balance (failures in the Bombard, Marksman, Plague, Rally and Storm family tests and the pick-sheet numbers test). Expected mid-rework; if they remain when the core reports, route each to its family agent.

Follow-up rounds started 2026-12-06: the renderer's author and the UI's author were resumed to close their lists under "Follow-ups" below (manifest `tops` and `grounds`, scenery tiles in placement, a check of all six ages with mixed-age towers, the missing ability effects; family-specific panel details, one number formatter, loading states, the touch flows again).

Simulation core, first pass finished 2026-12-06 (full report: `SIM_REPORT.md` in this folder). In short:
- Everything in the plan is implemented: statuses and limits, tower ages with Advance and picks, world ages with bosses and the wave hold, every hook call site, bots and balance scripts (`scripts/bots.ts`, `sim.ts`, `fair.ts`, `bands.ts`, `meta.ts`, `bench.ts`), `tests/ages.test.ts`.
- Late families are built with the levels and power of the ages they skipped, at a matching price (Marksman 1,229; Rally 1,356; Plague 3,230; Storm 13,681).
- Run length (bots, 4 seeds): mixed without permanent upgrades reaches wave 92 in the median (68 to 97); a bot that never advances dies at about 43; one-tower builds 72 to 90. With permanent upgrades the Modern world comes at run 4 and the first Future world at run 8. Runs 5 to 7 stall at wave 122 (the Tank).
- Permanent upgrades now compound per level (Overdrive x1.08, Salvage x1.06, Fast Learner x1.08); new upgrade Heirloom (age steps 4% cheaper per level, 12 levels).
- Weak spots it named: Storm earns only 0.2 to 0.4 times par per gold in bot runs; Plague and Snare depend on placement (4 to 5 times par in a fair layout, idle in bot runs); Treasury converters about 2 times par; the Marksman takes 44 to 74% of damage once the player has permanent upgrades; the step costs 1.18 to 1.6 times the old game's (0.14 to 0.19 ms a step here with all abilities).
- 14 family tests fail because numbers changed (Bombard 3, Marksman 5, Plague 2, Rally 3, Storm 1).

Lead's rulings on that report: the step time is accepted; second balance pass started with these targets: every family worth building (measured by waves lost when it is left out), Storm at least par per gold, Plague and Snare placed properly by the bots and then tuned, damage dealers between about 0.7 and 1.6 times par in bot runs, Treasury converters about 1.3, Marksman's share with upgrades under about 40%, every one of the first twelve runs getting further than the last, a single pick worth about +40 to +80% of a tower and a full path about 5 to 8 times.

Running since then: the simulation core (second balance pass; will append to `SIM_REPORT.md`); the Bombard, Marksman, Plague, Rally and Storm family agents (fixing their failing tests and making all their tests read numbers from the data; Storm's agent also finds out why Storm is weak in real runs and reports that to the lead first, to be forwarded to the simulation core); the UI agent also got: Heirloom in `src/save.ts` and the shop, real current and next values for compounding upgrades, two type errors in `src/ui/shell.ts`, hide the damage figure where `dpsKnown` is false.

Reports since (2026-12-06):
- Bombard family: its three failing tests were stale, the module is unchanged, all its tests now read numbers from the data. Notes passed to the simulation core: Heavy Payload is now a single-target loss (x0.88 per second) while its card says "hits 2.2x harder"; Orbital (Siege 5) needs a fresh look; Incendiary's poison burst now works in crowds; six Bombard card lines carry fixed numbers in their text (Carpet, Shove, Sunder, Flare, Cluster, Chain) and should become template values.
- Marksman family: five stale tests fixed (one failed only because tile (9,0) is now scenery); all tests read numbers from the data. Its explanation (reasoned, not measured) of the Marksman's 44 to 74% damage share with permanent upgrades: Heartseeker takes 2% of max health per shot, so it scales with enemy toughness; Horizon with falloff counted per lane crossing makes beams nearly free of crowd falloff; permanent upgrades widen the beam. Passed to the simulation core with a ruling: every percent-of-health effect is capped per hit by a multiple of the tower's own hit.
- Rally family: three stale tests fixed (one failed only because tile (9,13) is now scenery), plus a hidden fault in a test's geometry. Notes passed on: Champion with Mentor could approach a x100 damage boost (ruling: no received boost above about x10); Grand Volley still about 1.7 times plain Rallies; Banner 5 and Signal 5 slightly weak; seven Rally card lines carry typed-in numbers.
- Plague family: two stale tests fixed. Pandemic's card is now false (fixed text; says 3 carriers and 0.8, the data says 4 and 1.0). Notes passed on: Plague's worth is all placement, judge it per enemy passing through and aim for 1.2 to 1.5 times par; Pandemic's chains drift out of range.
- Medieval Age art finished and re-baked against the frozen kit (787 KB): seven tower forms, nine unit kinds (Siege Tower boss, Mounted Knight champion), board with a farmstead (north-east), a post windmill (south-west) and a woodcutter's pond (south-east). Sent to the player. Lead's view: coherent and readable, but the board is still dark and the lawn plain; the scenery reads small at phone size. The artist names as weakest: light tower pads, the Trebuchet's arm in about 3 of 16 facings, tiny bend props, boxy boss. Kit requests are moot (kit frozen); helpers live in the age's own `lib.js`.
- Future Age art finished (924 KB): eight tower forms in white ceramic, graphite and glass with role colour only on lenses and bands; nine unit kinds (Walker champion, six-legged Harvester boss); board with a torn city shield wall at the entrance and three plots (habitat block with greenhouse dome, landing pad, crystal spires with a relay mast). Its bake lost its WebGL context once under memory pressure (several bakes at once), leaving boss facings missing while the bake exited 0; fixed by re-baking the parts. Since then every bake runs behind a lock (`flock <scratchpad>/bake.lock bun art/bake.ts ...`).
- Storm family: its answer on why Storm is weak in bot runs: placement by the bots, not stats (built at waves 52 to 65 on leftover downstream tiles, no enemy in range 92 to 95% of the time; with early-lane placement it reaches 1.7 to 1.9 times par). Ruling: fix the bots and the measure, do not buff Storm; and look at a higher sell refund or a swap action so late families pay off for a real player too.
- THE PLAYER INTERRUPTED THE MAIN SESSION (2026-12-06), which stopped every running agent for good, then said "Continue working on it. Use as many sub-agents as you can." At that moment: typecheck clean, 456 tests pass (commit 09d2596). Fresh agents took over the stopped work from the documents: second balance pass (its brief is `BALANCE_INPUT.md`), Modern board and art README, finishing Stone, Bronze and Industrial, renderer follow-up, UI follow-up, Storm tests. Also started: polish rounds for Medieval and Future, test hardening for Shooter, Snare and Treasury, a measured audit of all sounds, and an independent playtest on its own clone of the repository.
- New art requirement (lead's ruling, the player has not commented): each age's board must be told apart at thumbnail size by its ground, not only its road; all six were dark green lawn. Palettes: Stone wild meadow, bare earth, rock; Bronze dry ochre earth with irrigated plots; Medieval strip fields in crop colours; Industrial cinder, soot and brick; Modern lawn with concrete, asphalt or a crop field; Future turf with ceramic paving. Low contrast, about half the ground calm. Plots' scenery must be bigger and taller so it reads at phone size.
- After the restart: the independent playtester confirmed tap placement works. Shooter family: tests hardened, a card test added, sound pitch and volume restored per the design; its explanation of the Shooter's early strength (Hailstorm x2.5 fire rate as a first pick, Wind-Up doubling it again, armour-ignoring later tiers) went to the balance agent. Treasury family: tests hardened; it fixed a real fault (payouts ignored the data's `share` numbers); notes on the converter and Mercenaries paths went to the balance agent. Both sets of notes are appended to `BALANCE_INPUT.md`.
- Snare family: tests hardened (60 tests, one card test per tier); it fixed a real fault (with any tier owned, the pulse stopped at 48 hits while a tier-less Snare's did not); it measured where a Snare should stand (inside the U-turns: (2,7), (2,6), (7,3), (7,4), (2,1), (7,9)) and gave placement rules for the bots; passed to the balance agent and appended to `BALANCE_INPUT.md`.
- Storm tests hardened by a fresh agent (31 tests, a card test for all 9 cards); three real faults fixed in the Storm module (a fixed-size buffer, Static Charge unable to arc below 5 arcs per second, Rebound overshooting its cap). All eight families now have number-independent tests with card tests; full suite 477 pass, 0 fail at that moment. `abilities/FINAL.md` is out of date on numbers changed by balance (for example Overload): `abilities.json` is the truth for numbers.
- Medieval polish round done (757 KB, all champion and boss facings present): the board now reads as farmland (five blocks of strip fields in wheat, barley, pasture, fallow and ploughed tones with hedgerows; a worn common near the gate); bigger farmstead, windmill and oak in the plots; Trebuchet arm visible in all facings; darker tower pads; clearer Siege Tower. Sent to the player. Lead's view: clearly better and distinct; this is the reference for how much ground character the other ages should have.
- Sound audit done by measurement (table copied to `SOUND_AUDIT.md` in this folder; spectrograms in the scratchpad's `sound/` folder): all 109 sounds rendered offline through the game's output chain and measured; 32 low thumps rebuilt so a phone speaker can carry them; every level set against a target per group (sounds of one role had differed by up to 20 dB; `hit` was nearly inaudible); whistle-like tones lowered; frequent late-game sounds shortened and spaced; separate voice budgets so tower sounds cannot silence kills; event sounds duck the mix; worst-case seconds per age peak at -3 to -10 dBFS without clipping. New sounds `proc` / `proc_big` (`procSound(big)`) for abilities going off in combat: Treasury, Rally, Snare and Storm had been using the pick sounds for that (up to 139 requests a second) and are switching. Being added: `massKillSound(count, age)`, `ageBossDeathSound(age)`, `epicQueuedSound()`; the simulation and UI must call them once they exist. Still unheard by anyone. The three to hear first: `world_age`, `snare_future`, `crit`; then `boss_future`. iPhone-like checks passed in Chromium (nothing before the first tap, suspend when hidden, resume on tap); real WebKit untested. 14 sounds are defined but never played (11 old neon names, `hit_dry`, `hit_energy`, and the new procs until the families switch).
- Treasury, Rally, Snare and Storm now play `procSound()` for abilities going off in combat; `ability` / `ability_big` are used only when the player takes a pick. Shooter, Bombard, Marksman and Plague never had the misuse.
- SEVERE BUG found by the playtester (sent to the UI agent as its first priority): one tap on a tower in the lower half of the board can SELL it. The tower panel opens on pointerup, its Sell button appears under the finger, and the click the browser synthesizes after the tap lands on Sell (8 of 8 times at column 7, row 9; other lower tiles hit other panel buttons). Asked for: a general guard so no tap acts on two things (every sheet and panel ignores input until the opening touch is over), a regression test tapping towers on every row, a confirmation for selling a tower with anything invested, and bottom safe-area room for the tray. DO NOT PUBLISH A BUILD BEFORE THIS IS FIXED.
- Renderer follow-up done (typecheck clean, build works): health bars use the manifest's `tops` (the boss bar no longer floats), shot shadows use `grounds`, shells keep their launch point, scenery tiles show as not buildable while placing, the Direct Hit pin, Relay lines and a stream for very fast Shooters exist, the ability-effect table matches the notes for all eight families, health bars are thinned in crowds, the boss atlas is kept only around boss waves, a tower's next form is loaded before its Advance. Measured in the real built game with 24 towers (all eight families in three ages) and 450 enemies: every age loads, no stand-ins after loading, about 10 to 12 MB of decoded art, about 20 MB at the peak of a world change, draw time 3 to 5 ms median on this machine. The renderer caps the canvas at device scale 2 (sprites are baked at 78 px a tile, which is 2x). Not done: a tier preview on the board while a pick card is selected.
- Problem it found for the art: tall scenery in the plots is part of the flat board image, so towers standing behind it draw over it (Medieval windmill against (0,11) and (1,11); Industrial water tower and Future crystal against (9,11)). Lead's decision: a front-scenery overlay. The board image stays as it is; the baker also writes the plots' standing scenery as separate sprites with a sort line (new optional manifest field), and the renderer draws them y-sorted. The Modern/README agent is adding this to the baker (the kit freeze is lifted for exactly this); then the renderer draws it and every age re-bakes its board.

Not started:
- Integration and independent playtest of the new game (touch, small screens, long runs, memory with atlases, art loading inside the page viewer).
- Follow-ups listed below.
- Final publish of the new game; deciding what happens to the neon game's page; removing the old renderer.

## Follow-ups collected from reports (nobody is on these yet unless noted)

- UI: family-specific panel details (a Rally's "make champion" action and live multiplier; a Treasury's payout split and what a payout became) once the simulation exposes them (it now has `makeChampion` and `familyView`); the components' own number formatter (`src/ui/ages/helpers.ts`) stops at "Qi"; a `pickOffer` mode for changing the last pick, so the change sheet's numbers are exact.
- Renderer: boss health bar sits too high (use the new per-facing `tops` from the manifest); shot shadows start slightly off (use the new `grounds`); the build grid and placement preview must not show the scenery tiles as buildable; check the ability-effect table against `ABILITY_NOTES.md` for Bombard, Snare, Marksman, Rally, Treasury; the "pin" on a Direct Hit target; permanent Relay lines between Rallies; a tier preview on the board while a pick card is selected; a real stream effect for very fast Shooters.
- Simulation (already sent to the core): card template fixes in `abilities.json` (Chain Cluster 6 to 12; Mercenaries and Tuition shares; Flash Freeze `{field}`; Miasma radius; Rally boosts as percentages; Barrage wording), `ctx.towerSound` with pitch and volume, export `BEAM_CROSSING`, exact Shakedown cap, the crit-path cost spike, `dps()` reflecting abilities.
- Concept canvas: not updated since the build started; it still shows the earlier night renders for the ages. Update or leave as a record once the real art exists.

## What has NOT been verified

- Nothing has run on a real iPhone: frame rate, safe areas, sound unlock, memory.
- Nobody has heard any sound.
- Whether the new build's art files load inside the Claude app's page viewer (first multi-file build).
- Balance is in flux; individual family measurements contradict each other (see the cross-family summary in `ABILITY_NOTES.md`).
- Placement by tapping IS verified now (independent playtester, built page, real touch at 390 x 844): tap a tower in the tray (it arms, with a hint and Cancel), tap a tile, tower built; it stays armed for more; dragging from the tray also builds. The lead's earlier failure was its own script (the tray listens on pointerdown and ignores click). Minor: the tray's bottom row runs about 2 px past an 844 px viewport with no bottom safe-area room.

## Facts about this environment worth remembering

- If the player interrupts the main session, every agent running at that moment is killed and cannot be resumed (a message to it is refused); finished agents can still be resumed. Keep briefs and inputs in documents so a fresh agent can take over.
- Sub-agents cannot start sub-agents; all parallelism comes from the main session launching agents. Agents can message the main session mid-run, which is how early "contract ready" and "kit ready" signals worked.
- Headless Chromium here has no GPU: frame-time numbers are only comparable with each other. Five bakes at once on four cores are slow.
- Research agents could not fetch full web pages (only search excerpts).
- The design canvas type forbids rendering it to check; every canvas report says "not rendered".

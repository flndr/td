# Lead's notes: state of the project

Written by the lead (main session) on 2026-12-06 so the work can continue after its context is compacted. Read `VISION.md` first (the current direction after the rework of 2026-12-06), then this file; `BUILD.md`, `BUILD_PLAN.md` and `ABILITY_NOTES.md` describe the family-tower game that the rework replaces. Internal agent ids are not here; they are in the session scratchpad at `/tmp/claude-0/s/158573741181/scratchpad/LEAD_STATE.md`.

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

- TOWER REWORK (2026-12-06, the player's order; it replaces the family-tower system): "Instead of having different towers, I want to have one tower which has a massive skill tree. Each tower type we have now is a mastery inside the tree. When upgrading you can advance in the tree and advance masteries." Lanes of masteries; advancing neighbouring lanes unlocks synergies between them; "you can never unlock all": points are limited, the player picks which lanes to fill. Inspiration for the STRUCTURE only: a perk-tree screenshot with vertical lanes and links between them (never copy its look; the screenshot is not in the repository and must not be published). "Stop current tower implementation and develop a new system and show it to me as artifact preview"; "we also need a nice interface where you can see those skills and see this tree-like development of a tower"; "ask me questions if you have any".
- THEME (same day): "I want towers to be some kind of AI robot machines, which can be augmented and upgraded. We drop all the stone age and medieval stuff. We start right in the industrial age."

- AFTER THE FIRST MASTERY PREVIEW (2026-12-06): "For all skills and all masteries, I want to see how they affect the stats of my robot, and the robot should also become some kind of a stats page or character page, like in an RPG game. And in the past we had these random perks we could pick after each round. I want these to be items which I can then apply to a robot." Synergy ("combination") nodes must show their effect too, "with highlighted stats increase"; "when I click on an update in the skill tree, a new window should pop up explaining the effect and showing the change of stats."

- ANSWERS TO THE LEAD'S FIVE QUESTIONS (2026-12-06): "1. max 2 main weapons per machine. But combinations is what makes the fun: for example mortar combines with cryo will damage and freeze in an area of effect. Or arc and gun will enable hits to jump to other enemies and so on. There are so many cool ideas. Find them for me. 2. [how many machines] not relevant currently. 3. [ages after the Future] maybe we do that later. 4. [enemies: one red army that turns into machines] ok. 5. [lane names Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance] ok fine."

- FIRST REAL PLAY OF THE MACHINE GAME (2026-12-06, on an iPhone in the Brave browser, inside the claude.ai page viewer): the run ended at wave 10 after 1:19 with two machines (highest level 4), and the game-over card had no visible button: "How to continue after a game is lost. Didn't see any button, clicked around, nothing worked." The viewer gives the page only about 390 x 590 CSS pixels; everything had been tested at 390 x 844 and 375 x 667.

- CHANGE OF FOCUS (2026-12-06, afternoon): "I want to rethink the combinations and mastery types so you can stop work and balance on that for now. What I need to continue is we have this GitHub landing page with also the lab, and instead of doing balancing now, update the landing page to showcase the new towers and their masteries and also the lab. Use Opus 5.5 sub-agents, as many as you can." Balance agents stopped. New agents run on the model "opus".

## Rulings the lead made on the player's behalf (they can overrule any)

All in `BUILD.md`. In short: five upgrades per age then Advance; a new tower starts in its family's first form; four families from the start, the rest unlock by tech level (the highest age any tower reached); one map (Greenwood) drawn once per age; board has half a tile of margin above and below; picks can be deferred and the last one changed until the next wave; level-up perks wait as a badge; Treasury's age step x1.6; art ships as separate image files next to a single HTML page.

Later rulings, made during the build:
- Late-starting families (Marksman, Rally, Plague, Storm) get the power of the ages they skipped, at a matching price: a form's strength depends on its age, not on how many steps its family had.
- The core blast of a shell landing is exempt from the 48-hits-per-shot cap; the cap applies to hits made through ability hooks.
- Secondary hits (bounces, arcs, fragments) do not carry the Snare's Shared Chill.
- Run length: a first run without permanent upgrades ends in the Medieval or early Industrial world (about waves 70 to 100); after a few runs the Modern world; with most permanent upgrades the Future world (wave 151). Permanent upgrades are made stronger to allow that (damage compounds per level; a new one makes age steps cheaper); pacing target: Modern by about the third or fourth run, Future by about the tenth.

- Overtime upgrades (fourth balance pass): "five upgrades, then Advance" stays the main rhythm and the efficient path, and the Advance is offered exactly as before, but the upgrade buttons no longer go dead at five: a tower may keep buying levels one at a time at a compounding surcharge (`OVERTIME_MUL`, x2 per extra level relative to the normal price; resets with the age step). The levels are ordinary track levels and carry over; x10 and Max stop at the fifth. Reason: gold must always turn into some power, otherwise a board's strength freezes inside a world age and the run is "nothing gets through" followed by a wall.
- Storm: with Fork and Thunderclap both owned, only the first strike of the tree is multiplied; its other strikes deal the tower's normal damage per second.
- Ages of the machine game are 30 waves, not 60 (after the first playtest, `PLAYTEST_MACHINES_1.md`): Industrial 1 to 30, Modern 31 to 60, Future from 61. Reason: no playtest run got past wave 47, so the grade columns that hold rank II and III of every combination (Modern and Future) were never reached, and the combinations are the fun the player asked for.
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
| Tower Lab (lanes for testing towers; setups can be copied as a code or link) | https://claude.ai/artifact/65X9yumXhJosqApfakUJoh |
| Website on GitHub Pages (public: landing page, game under `play/`, `towers/`, `enemies/`, `leaderboard/`, `lab/`) | https://flndr.github.io/td/ |
| Machine Mastery preview (the new tower system: the interactive mastery tree with example builds and the layered machine) | https://claude.ai/artifact/6ZKpJzk67RqYKbQybExqbb |
| Machine Lab preview (lanes defended by machines; builds from presets or pasted codes of the mastery preview) | https://claude.ai/artifact/UfC5HEcy2wbysWdTiaXHCT |
| Combination catalogue (all 28 pairs of masteries: name, three nodes, more ideas, stars and "Copy my picks") | https://claude.ai/artifact/RVj6fx3VmtjdcrJ3obZr9x |
| Machines, playable preview (the game in machine mode: place machines, level, tree, character sheet, items) | https://claude.ai/artifact/SooRQn21RLysAAFGN2hLAT |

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
- The sell-by-one-tap bug is FIXED (UI agent): the board's touchend is cancelled so no click is synthesized, and a general input guard in `src/ui/shell.ts` swallows clicks and off-board pointerdowns while the opening touch is down and for 350 ms after, whenever a panel, sheet, banner, menu or overlay appears. A CDP-touch regression test covers every row with the panel closed, with another panel open and on fast double taps: 51 of 51 at 390 x 844, 45 of 45 at 320 x 568; it fails with the fix removed. Asked: keep these scripts in the repository under `tests/e2e/`. Sell confirmation and tray safe area are next in its round.
- Front-scenery overlay is in the baker and the manifest (`Board.front`: an extra small atlas `board-front.webp` with one sprite per standing object on a plot, its board position and a sort y). Age sources need no change; re-baking the `board` part is enough. The renderer's author is drawing it. Ages that have it so far: Modern, Stone, Bronze; Medieval's board re-bake was started by the lead; Industrial and Future get it with their artists' final bakes (check `public/art/<age>/board-front.webp` exists for all six before publishing).
- Future polish round done (943 KB): garden-city ground (lighter turf, pale ceramic paths with four round plazas and water basins, planted beds, a water channel; the rectangles that read as solar panels are gone), a bigger gate, a less regular Harvester, readable Matter Forge arms. Sent to the player.
- Independent playtest 1 finished; full report in `PLAYTEST_1.md`. What works: tap and drag placement, the whole tower loop, world-age change with boss and banner, art of all six ages loading on demand without placeholders, game over, shards and lab, landscape hold screen, safe-area insets, no page scroll or zoom, no console errors, stable memory (41 Future towers and 480 enemies for two minutes: 6 to 15 MB heap). Findings and where they went:
  1. One tap could sell a tower: FIXED (see above).
  2. Sell had no confirmation: UI agent.
  3. 320 x 568 is too small (19 px tiles, upgrade buttons below the fold). Ruling: 375 x 667 is the smallest fully supported phone; 320 must not break. UI agent.
  4. A reload or discarded tab loses the run. Ruling: add run save and restore (snapshot at the start of a wave, no enemies; restore restarts that wave). Simulation agent builds `snapshot`/restore at the end of its pass and messages the lead with the signatures; then the UI agent hooks it in ("Continue run" on the title).
  5. Treasury "Golden Road" drawn as an opaque yellow bar over the lane: renderer.
  6. Industrial board looked unfinished in that snapshot: its artist is finishing it.
  7. Crowded waves: damage numbers pile up and garble; lime-green blocky streaks: renderer.
  8. Pick sheet wording and numbers (zero values, Volley Call mismatch, decimals, missing units, a tier named like its path, "1 more pick after this"): simulation agent (cards) and UI agent.
  9. Perks pile up unseen (nine waiting at wave 13): ruling: first perk ever opens by itself with an explanation; after that a pulsing badge with a count; opening pauses and takes all in a row; a setting to open automatically. UI agent.
  10. Title screen still neon; some buttons under 44 px; bosses do not stand out at phone size (renderer: ground mark and crest): UI and renderer agents.
  Not testable there: a real iPhone, sound, waves past 90 in a normal run, art loading inside the Claude page viewer.
- Run save, signatures fixed by the simulation agent and passed to the UI agent: `GameApi.snapshot(): RunSave | null` (state at the start of the current wave, taken automatically when a wave is sent; null before the first wave) and `static Game.fromSave(save: unknown, opts?): Game | null` (validates, never throws; after it the board has every tower, no enemies, `started === false`, `wave` one below the saved wave; waiting perks come back as `pendingPerks` / `pendingEpic`; the save carries the run's own permanent-upgrade levels). UI: save after each wave start and on `visibilitychange` / `pagehide`, "Continue run: wave N" on the title, tests for reloads. Sound ownership: the game plays `world_age`, `tech_level`, mass-kill, age-boss deaths and `epic_queued`; the shell plays the Advance and ability-pick sounds.
- Industrial Age finished by the fresh agent (708 KB, all facings present, `board-front.webp` written). It found the inherited board had no 3D scenery at all (a lost-context bake), the champion lacked four facings, and the storm form was a coil with a ring on top (too close to the forbidden design). Now: grey-green ground with cinder yards, sooty brick paving, a rail siding and puddles, at the Medieval board's brightness; plots: gasworks with gasometer (north-east), two-storey workers' terrace (south-west), railway yard with a tall brick water tower (south-east); the storm form redesigned as a caged transformer with porcelain stacks and a copper horn gap; the healer is now a Field Nurse (white apron, no cross); the boss's red mass broken up with dark plates. Its weakest points: brick patches read as small reddish spots; the Mantlet Sapper and Line Rifleman are close in some facings.
- NAME RULING: the Industrial storm form is called "Lightning Cage", not "Tesla Coil" (name and first design too close to a famous tower of an existing game). Renamed in `art/ages/industrial/towers.js` by the lead (re-bake of `towers:storm` queued); the simulation agent renames it in `src/data/ages.ts` and `abilities.json`. No player-facing string may contain "Tesla".
- A strip of all six boards at thumbnail size (made by the Industrial agent, sent to the player): the ages are now told apart by their ground (Stone wild meadow, Bronze sandy ochre with irrigated plots, Medieval farmland, Industrial grey-brown, Future garden city); Modern was still plain lawn at that moment (its agent is on it).
- Renderer, second follow-up done (typecheck clean, build works): the front-scenery overlay is drawn y-sorted with towers and units, loads and is released with its board, is cut at the sweep line during a world-age change, and ground effects lie under it. Checked on Modern, Industrial and Stone (Medieval's board had no overlay yet at that moment). Playtest items: Golden Road is a 20% gold wash with fine edges and a slow glint; poison pools are 60% translucent; damage numbers merge per patch, at most 16 alive, never overlapping, crits win; the "lime-green blocky streaks" were stacked health bars of hundreds of units, now limited to one per patch; age bosses get a red ground ring with a gold-on-red crest, champions a lighter one. Screenshots `view/r3-*` in the scratchpad; `r3-road-medieval-390.png` (the staged preview scene) was sent to the player.
- All six ages now have `board-front.webp` (the layered plot scenery): Stone 41 KB, Bronze 26 KB, Medieval 23 KB (re-baked by the lead), Industrial 22 KB, Modern 27 KB, Future 21 KB (its artist split the crystal grove into one model per piece so each sorts on its own line). Future is 964 KB in total. The Industrial storm form is re-baked as "Lightning Cage"; no player-facing "Tesla" remains in `src/art` or `src/data`.
- Modern Age finished by the fresh agent (722 KB; whole-age bake clean; all facings present): plots are now a farmstead with a machine shed, grain bins and a tractor (north-east), a two-storey house with garage and car (south-west), a concrete water tower with a pump house (south-east); the ground has a ripe wheat field, a ploughed field, an asphalt yard with painted bays, concrete aprons and a gravel lay-by on mown lawn; the Arc Projector's cabinet is violet so it reads at phone size. The board with towers (`modern-art/lab-board.png` in the scratchpad) was sent to the player. `art/README.md` now documents the bake lock, the missing-facings check, the front overlay, ground character per age and several pitfalls; `art/ages/modern/lab.js` has `boardShot` (board with baked towers on it) and `frontCheck`. Weakest: the asphalt yard reads as a flat grey rectangle; the bridge is a grey slab. Four of six ages are finished (Medieval, Industrial, Future, Modern); Stone and Bronze are still with their agents.
- Stone Age finished by the fresh agent (934 KB; whole-age bake clean; all facings present; 42 front sprites): ground is untamed land (drifts of dry grass and fern beds, bare earth and mud along the trail, rock outcrops, stones and bones, no straight lines); plots: a crag with five old trees and a spring pool (north-east), a hunters' camp with two big hide tents and a drying rack (south-west), a ring of tall standing stones without lintels (south-east); the Rock Thrower's lever lowered so it reads at all facings, with a blue-daubed cairn; the shield raider's shield has a pale rim. Sent to the player. Weakest: units (254 KB) and boss (282 KB) atlases are over the 250 KB guide; the big trees' shadows fall on the buildable row below; the board is still the darkest of the six. Five of six ages are finished; Bronze is still with its agent.
- Bronze Age finished by the fresh agent (958 KB; whole-age bake clean; all facings present). It found the shipped champion (War Chariot) had only 7 of its 64 frames from a lost-context bake; complete now. Ground is a dry, sunlit river valley in ochre (irrigated green plots with ditches, stubble fields, cracked clay, scrub), clearly the lightest and warmest board; plots: a date-palm grove with a well and a water lift (north-east), a mud-brick farmstead with beehive granaries (south-west), a sandstone quarry yard with shear legs (south-east); the War Elephant has an open howdah with visible crew instead of a red box; thicker Catapult and Ballista. Weakest: irrigated fields are plain rectangles; units (271 KB) and boss (283 KB) over the 250 KB guide.
- ALL SIX AGES' ART IS FINISHED (5.1 MB together before the last Bronze bake; check `du -sh public/art`). A labelled sheet of all six boards at phone size is in the scratchpad (`six-boards.png`) and was sent to the player. Lesson recorded in `art/README.md`: bakes must run one at a time, and every full bake must be checked for missing facings (three of the five inherited ages had silently broken bakes: Industrial board without scenery and champion short of facings, Bronze champion with 7 of 64 frames, Future boss short of facings).
- SECOND BALANCE PASS finished (full report with tables appended to `SIM_REPORT.md` under "Second pass"). Typecheck and build clean; 484 tests pass, 3 fail (Shooter, Rally and Plague card tests expecting text the pass changed on purpose; their owners are fixing them). Partly reached:
  - Two findings that moved everything: the Chain Reaction perk was carrying runs (capped now; the first pass's "Shooter 2.6 times par" was mostly this); the bot died with 25,000 to 70,000 gold unspent (fixed; median went from 69 to 88).
  - Run length and pacing (5 players, median wave per run): 88, 107, 129, 132, 132, 142, 132, 143, 141, 160, 160, 160. Modern at run 3, Future at run 10: on target. "Each run further than the last" fails on the Modern plateau (runs 4 to 9).
  - Marginal waves (waves lost when a family is left out; no upgrades / with upgrades): Rally 10.0 / 19.6; Bombard 7.2 / 17.2; Plague 5.7 / 13.5; Snare 3.2 / 5.1; Shooter -1.5 / 13.1; Treasury 2.9 / -3.4; Storm -0.6 / 0.5; Marksman -4.7 / -11.6. So the Marksman is a net loss and Storm adds nothing: TARGET MISSED.
  - Damage per gold swings wildly with small changes because it is a kill race for the front tiles; the marginal-waves measure is the one to trust.
  - Caps: every percent-of-health effect at 3 times the tower's own hit (`PCT_HIT_MUL`, `ownHit` in `src/abilities/api.ts`); received boosts at x10 (`BOOST_CAP`; Champion + Mentor + Ascend measured x137 uncapped).
  - Main number changes: base damage Shooter 5 to 10, Bombard 18 to 31, Storm 54 to 62, Marksman 26 to 28, Plague 16 to 100; Shooter age step x2.25; toughness per world age 2.8 to 2.4; Overdrive x1.1 per level, level price 8 x 1.24^n; many tiers retuned; sell refund stays 70% (a 90% refund measured worse); a free swap action stays a recommendation.
  - Cards: every typed-in number is a template value; zero values gone; new number format; six tiers renamed; "Lightning Cage".
  - Run save and restore are in the game with tests (`tests/save.test.ts`).
  - IMPORTANT: its tables were measured on a scratch copy WITH the family-module changes it requests. As committed without them, Snare (29%) and Treasury (59%) dominate long runs. The seven family agents were resumed to make those changes (Marksman: cap percent hits and give beam hits `F_AREA`; Snare: cap Shatter; Treasury: Siege Crew blast share, buffer from data; Plague: cap Wither, Acid Bath adds Exposed, card test; Shooter and Rally: card tests; Storm: the two unused falloff numbers). DO NOT PUBLISH BEFORE THESE ARE IN.
  - Next: a third balance pass on the committed game once the family changes are in: every family must add waves (Marksman and Storm above all), the Modern plateau, Hailstorm's full path still x9.2.
- All seven family agents made the module changes the second balance pass asked for; full suite 496 pass, 0 fail. Their findings are collected, with the lead's brief on top, in `BALANCE_INPUT_3.md`. Highlights: a tier-less Storm kills nothing from about wave 70 (its damage is small slices spread over the chain), and its Thunder path is a loss against swarms; the Marksman's Lance path is now x5.9 (it was x1.02 because its beam was capped at 48 hits while the core's was not), Painter x8.9, Executioner x1.3 outside boss waves but x91 on bosses; Plague paths x4 to x7 at wave 120 except Carrier x2; with the x10 boost cap three Rally Banner tiers can add nothing on a capped champion; one Shooter card (Firestorm, "triple speed") is false and its test is marked `test.failing` until the data is fixed.
- THIRD BALANCE PASS started (the balance agent was resumed; brief = `BALANCE_INPUT_3.md`): marginal waves is the measure; every family must cost at least about 3 waves when left out; a tower's hit must matter in the world age it is bought in; no pick worth nothing; full paths 5 to 8 times; each of the first twelve runs further than the last; collected data and card fixes. It will append "Third pass" to `SIM_REPORT.md`. The Marksman agent is changing Line Up to prefer lines through the leaders (approved) and will message the lead; forward that to the balance agent.
- Plan: publish a playable build as soon as the UI round is finished and a second playtest has passed, without waiting for the third balance pass (balance changes are numbers; republish afterwards).
- THE PLAYER PLAYED (2026-12-06) the older published build and gave the first feedback from real play: "the bosses are basically way too strong and the regular enemies are way too weak. Not sure if it's because I advanced in the technology ages too fast, but basically I had just a few towers and they cleared all the enemies when they instantly came out... And then bosses just walk through the end without that much trouble." Lead's reading: a tall board (few towers, advanced fast) erases regular waves at the entrance and cannot kill bosses; the difficulty sits almost entirely in the bosses. Made the balance agent's TOP PRIORITY (text at the top of `BALANCE_INPUT_3.md`): a "tall" and a "wide" bot, new sim output (where regular enemies die, per-boss outcomes, share of lives lost to bosses, ages ahead of the world), targets (regular enemies die around mid-lane; a board that holds the waves kills the boss about 4 times in 5; about half the lives lost go to regular enemies; one age ahead of the world is normal, two a stretch); it reports the before-and-after table to the lead first.
- PUBLISHED a fresh in-progress build to the new game's page (https://claude.ai/artifact/Cb47kzLfcsojR1T63TRoG1, 66 files, built from a clean clone of commit 8e7f12e): all six ages' art with layered scenery, balance passes 1 and 2 with the family changes, run save and Continue, the sell guard, first-perk explanation, restyled title, new sounds. Checked before publishing: typecheck clean, 499 tests pass, and the lead's own touch smoke test on the built page (PLAY, placing a tower by tap, the first perk sheet, reload and "CONTINUE · WAVE 1", no console errors). NOT in it yet: the fix for the player's boss feedback, the rest of the UI round. Seen in it: tray tile names are clipped at 390 px (sent to the UI agent). The older build the player had played contained real art only for the Modern board and towers; most other ages were stand-ins.
- First measurement of the player's complaint on the current code (the second published build): for tall, mixed and wide bots alike the first 60 waves are no fight (regular enemies die at 6 to 10% of the lane, no leaks, bosses die at 16 to 38%), and runs then end in a wall around waves 70 to 100. The fault is the shape of the whole difficulty curve. Lead's rulings sent to the balance agent (details at the top of `BALANCE_INPUT_3.md`): fill the lane with more, weaker enemies; tune by the position of the kill front per ten waves (mid-lane for most of a run, creeping to the gate at the end); THE GATE GETS 100 STRENGTH INSTEAD OF 20 LIVES with leak costs by enemy kind (boss about 30); bosses die in the last third of the lane about 4 times in 5; age steps that put a tower more than one age ahead of the world cost x4 per extra age (`AHEAD_PRICE`). The balance agent sends a table when a first acceptable version is green; then rebuild, smoke-test, republish, and pass the HUD changes for gate strength to the UI agent.
- UI ROUND FINISHED (typecheck clean, build works; touch test scripts now in `tests/e2e/` with a README: `ghost-tap.e2e.cjs`, `flows.e2e.cjs`, `resume.e2e.cjs`, run against a built dist). Done: the ghost-tap guard; Sell at the end of the panel with a CONFIRM step for invested towers; tray fits with safe-area room and unclipped names at 390, 375 and 320; Heirloom and real current/next values in the shop; Rally champion action and live boost, Treasury payout view; DPS hidden consistently where unknown; one number formatter (the game's `fmt`, exponent form past "Qi"); scenery tiles behave like the lane when placing; an honest note on the change-pick sheet; title waits for the first board (PLAY shows LOADING); 375 x 667 as a test size with all upgrade buttons visible, 44 px buttons, no text under 11 px, a "More below" chip at 320; panel wording "2 of 5 this age · then Advance to ..."; "Then: an epic perk."; perks (first one opens with an explanation, pulsing badge, all waiting perks in a row, setting AUTO/BADGE); daylight title; run save under key `age-of-defense.run.v1` (saved at each wave start and on hidden/pagehide, "CONTINUE · WAVE N" and "NEW RUN", shards paid exactly once); a boss bar over the board and "-N lives" at the gate and in the HUD; sound ownership split. Verified with real touch at three sizes (ghost tap 52/52, flows 19 steps, resume cases). Measured on a throttled link (400 ms, 60 KB/s): page at 4.3 s, run starts at about 14 s with the real board; an Advance into a form never fetched shows the old form for about 4 s.
  - It asks of the simulation (sent to the balance agent for the end of its pass): `changeOffer(t): PickCard[]` for exact change cards; payouts recorded for every Treasury, tiers or not. Of the renderer (its agent resumed): `prefetchTower?(type, age)` to keep a form loaded while an Advance is near.
  - Not verified: a real iPhone; a world-age change on a throttled link.
- SECOND PLAYTEST started on a fresh clone (the playtester resumed; folder `playtest2/` in the scratchpad): the guard and its opposite fault (swallowed quick taps), sell confirm, run save, perks, wording, six ages with layered scenery, effects, and a player's impression of the first 30 waves.
- THIRD PUBLISHED BUILD (new game's page, version in the scratchpad state file; built from a clean clone of commit a52a62c; typecheck clean, 499 tests pass, lead's touch smoke test passed): the finished UI round plus the first step of the difficulty rework (gate strength 100 with leak costs by kind; x4 price per age for running more than one age ahead of the world; bosses retuned and now killed at 22 to 46% of the lane; runs end by attrition at waves 67 to 98 for the three bots). STILL WRONG in it, seen in the lead's own run: four never-upgraded Stone towers hold 15 waves with the gate untouched; the early game is no fight. New targets T1 to T5 sent to the balance agent (top of `BALANCE_INPUT_3.md`): standing still loses by wave 10 to 14; keeping up costs a steady drip of gate strength; regular enemies and bosses share the damage; bosses die in the second half of the lane; tall, mixed and wide within 15 waves. The UI agent was resumed for the gate wording (Gate instead of lives), `prefetchTower`, and a half-hidden Sell button at 390 px.
- Do not use broad `pkill` patterns in this environment (other agents run their own servers; such a command was rightly refused): use a separate port per test server and kill by process id.
- UI follow-up done (typecheck clean, build works; not yet in a published build): the HUD shows GATE with a gate icon, the number and a small bar (green, gold below 60%, red below 30%); leaks show "Gate -N" or "<boss> got through: -30"; game over reads "THE GATE HAS FALLEN"; nothing in the UI says "lives"; Heartseeker's control reads "Boss first"; the shell calls `prefetchTower` (now an optional member of `RendererApi`) for towers one upgrade from their age step; SELL sits beside the stats line at the top of the panel and is always fully visible; the change sheet uses `changeOffer` when the simulation provides it. E2e: ghost tap 52/52 at 390 and 46/46 at 375 and 320; flows 19 steps at 390; resume at 390. At that moment `bun test` was red (486 pass, 15 fail) from the simulation's difficulty work in progress (Treasury "nothing runs away", long bot runs, Chain Cluster limits, Lance 5, Hailstorm 5, The Lawnmower, the world clock, armour scaling): the balance agent must hand back green; do not build a release from a red tree.
- FOURTH PUBLISHED BUILD (clean clone of commit 5acb365; typecheck clean; 499 tests pass, 2 fail: a Marksman and a Shooter real-wave test whose setups depend on wave toughness, sent to their agents; lead's touch smoke test passed): tougher regular waves from wave 1 (x4 rising to x6 by wave 60) with x1.8 kill gold, a gentler world-age step, bosses retuned, healers no longer stacking, plus the UI follow-up (GATE in the HUD, Sell always visible, next form prefetched, exact change cards). Bots: an untouched starting board falls at waves 12 to 14; tall ends at 43 to 65, mixed 67 to 87, wide 50 to 68. STILL WRONG: the outcome is a cliff. The lead's untouched four-tower board leaks nothing through wave 13 and loses the whole gate inside wave 14; the bots hold for dozens of waves and then lose 60 to 90 gate in a band. New target T6 (no single wave before the end takes more than about 25; a fall takes several waves) and suggested means (spread inside a wave, packs, a second line, one fitted budget curve) sent to the balance agent; top of `BALANCE_INPUT_3.md`.
- FIFTH PUBLISHED BUILD (clean clone of commit b3fc386; typecheck clean; 501 tests pass, 0 fail; lead's touch smoke test passed): each wave now has a spread of health and speed with 8% elites, enemies arrive in packs, health is set per ten-wave band, bots build a second line. The lead's untouched four-tower board leaks from wave 10 and falls at 12 to 14 over a few waves: the one-wave cliff is gone there. Bots: mixed falls at 60 to 97 but loses almost nothing before wave 78; tall 37 to 74; wide 24 to 60. Not yet right: a player who keeps up still gets little pressure in mid-game (mixed's surplus comes from seven stacked Rallies), and the three play styles are far apart. RULING: Rallies do not stack (a tower takes only its strongest damage boost and strongest rate boost). Both Marksman and Shooter hardened their real-wave tests.
- THE PLAYER ASKED FOR A TOWER TEST PAGE ("Tower Lab"): four lanes where the same enemies cross from left to right, a tower in the middle of each (more can be added, such as one that boosts), the lanes independent; configure which wave in which age or which enemy kind comes; put the same tower on each lane with different configuration or level, to judge whether a tower is strong or overpowered. A fresh agent is building it in `src/lab/**` from the real simulation (own page `lab.html`, own build to `dist-lab/`, `build:lab` script; allowed additive edits: `GameOptions.waypoints?`, `buildPath(waypoints)`, one spawn method if needed; `tests/lab.test.ts`). To be published as a NEW artifact (call the artifacts guide with intent first), rebuilt whenever balance changes; it shows the commit it reflects.
- CORRECTION: Rallies already took only the strongest damage boost and strongest rate boost per tower since the first pass; the lead's "Rallies do not stack" ruling changed nothing. A Rally is worth 19 to 21 waves because each one boosts every tower in its reach; cutting its boost by 40% did not change that.
- Balance state after the difficulty work (507 tests pass; game code unchanged since the fifth build, the last changes were bot-side): tall falls at 66 to 90 (it had been dying with 16,000 to 33,000 gold unspent while saving for an age step priced x4 or x16; a human can hit the same trap), mixed 60 to 97, wide 24 to 60 (cheap unupgraded towers cannot hurt armoured waves; accepted as a fair lesson, but the next-wave preview must say when a wave is armoured). Marginal waves on this curve (no upgrades / with upgrades): Shooter 17.4 / -7.8; Bombard 48 / 3.8; Snare 3.3 / 0.6; Treasury 9.9 / -0.4; Marksman -2.1 / -5; Rally 21.5 / 9.8; Plague 1.5 / -5.5; Storm 0.2 / -4. So four families add nothing or cost waves: STILL THE BIGGEST OPEN BALANCE PROBLEM. Pacing (median wave per run, runs 1 to 12): 83, 96, 107, 111, 132, 142, 115, 142, 150, 159, 167, 168 (Modern at run 5, Future at about run 9; a wall at waves 100 to 107 with upgrades; run 7 falls back).
- The balance agent is writing its third-pass report with a handover; a FOURTH PASS will be given to a fresh agent, using the Tower Lab's straight-lane harness to set each family's worth per age (one tower against a real wave: damage, kills, leaks, damage per gold) before going back to the bots.
- THIRD BALANCE PASS FINISHED (507 tests pass, typecheck clean, build works; report and a "Handover for the fourth pass" in `SIM_REPORT.md`). SIXTH PUBLISHED BUILD on the new game's page (clean clone of commit 76fd5d4; lead's smoke test passed). In the game since the fifth build: Storm hits harder but chains to fewer enemies (base 150, chain 1), a Rally's champion may receive up to x25, the tier-less Marksman compares three lines, `changeOffer`, Treasury payouts recorded for every Treasury, all collected data and card fixes. Targets: T1 met; T6 met for the idle board and mixed; T5 met for tall and mixed; T2, T3, T4 partly; family worth and pacing with permanent upgrades NOT met (see the table above); the kill front stays at 10 to 20% of the lane (it is decided by where towers stand). Its requests were sent on: Marksman (`bigOnly` bosses only; Momentum gains per hit), Snare (Shatter also on slowed enemies), Plague (Carrier clouds poison at a multiple), Rally (champion cap in card variables), UI (warn about armoured and healer waves in the next-wave preview).
- THE PLAYER SUGGESTED GITHUB PAGES THROUGH GITHUB ACTIONS (2026-12-06). Done as far as this session can: `.github/workflows/pages.yml` builds the commit named on the first line of `deploy/LIVE` (typecheck, tests, game build, Tower Lab build if present) and deploys to Pages: the game at the site root, the Tower Lab under `lab/`. It starts when `deploy/LIVE` changes or by hand from the Actions tab; it does not run on every push, because this branch gets many work-in-progress commits. The lead cannot reach the GitHub API from this session (no Pages settings, no run status, `gh` token invalid), so the player must switch Pages on once (Settings, Pages, Source: GitHub Actions) and the lead cannot see whether a run succeeded: ask the player. To deploy: after verifying a commit, write its hash into `deploy/LIVE`, commit and push. `dist-lab/` is no longer tracked (it had been committed with a copy of all art).
- THE PLAYER WANTS A WEBSITE ON GITHUB PAGES (2026-12-06): "a very big landing page where we can play the game from, or which links to the game", "some kind of a leaderboard where I can add my name", "some kind of a menu", "I want to see all the towers and their stats", "the lab on that page as well"; "Leaderboard or everything that might need persistency we can do later." Lead's plan, given to two fresh agents: site layout with relative paths (landing at the root, the game under `play/`, towers under `towers/`, the lab under `lab/`, leaderboard as a section or page); one agent builds the frame (landing page in the game's look, a shared menu in `src/site/shared/nav.tsx` and `site.css` written first, a leaderboard kept on this device for now behind a small store interface with a name field, `vite.site.config.ts`, an assembly script into `site-out/`, the Pages workflow updated); the other builds the towers page under `src/site/towers/` (every family and every age's form with real sprite and real stats computed in the browser through the game's own API, upgrade tracks, all ability paths and tiers with real card text, deep links, compare if cheap). The game's own build and the lab stay unchanged. The game must later append finished runs to the key the frame agent defines (ask the UI agent once the format exists), and the lab gets the menu behind a build flag.
- Data keys and card wording that family agents ask for after the third pass are collected in `BALANCE_INPUT_4.md` for the fourth-pass agent (so far: Marksman's Momentum `per_hit`).
- THE PLAYER SAID (2026-12-06): "You can spawn as many agents and sub-agents of sub-agents as you like." (Agents started here cannot start their own; all parallelism comes from the main session.) Started in response: the FOURTH BALANCE PASS with a fresh agent (brief in its prompt; reads the handover and `BALANCE_INPUT_4.md`; first unblocks the families, then writes a headless straight-lane harness `scripts/lane.ts` and messages the lead "lane harness ready": THEN START ONE ANALYST PER TOWER FAMILY in parallel (resume the eight family agents) to measure their family with it and send proposals, which the lead appends to `BALANCE_INPUT_4.md` under "Family proposals"); an "Enemies and waves" page for the site (`src/site/enemies/**`: nine kinds per age with real numbers at a chosen wave, a wave browser; the lead's addition, the player can drop it); a gameplay-screenshots agent (real renders per age into `src/site/assets/shots/` with `shots.json`, PNG copies in the scratchpad's `shots/out/` to send to the player); a README agent (`README.md` only).
- Site shell is ready (frame agent): `SiteNav` with `page` and `root` props, `site.css`, Vite root `site/` with `vite.site.config.ts`, entries `site/towers/index.html` and `site/enemies/index.html`, art taken from `../play/art/`, `bun run build:site`. Passed to the towers and enemies page agents.
- SECOND PLAYTEST finished (report `PLAYTEST_2.md`; it ran on the THIRD build, before gate strength and the wave changes). Nothing that stops a publish; the ghost sell is gone on all 83 buildable tiles at three sizes; save and continue, wording, champion action, title, tray fit, art of all six ages with layered scenery and the sweep all passed; no console errors. Findings and where they went (UI agent resumed for 1 to 8; renderer agent resumed; balance agent informed): (1) quitting a restored run before START silently deletes it without paying; (2) a quick double tap on SELL defeats the confirmation; (3) the banner says the boss was defeated when it got through; (4) Perks AUTO never opens during play; (5) the boss bar covers the entrance; (6) no visible feedback when tapping scenery or lane with a tower armed; (7) the input guard swallows quick taps without showing it; (8) Golden Road drawn as a straight strip instead of along the road (renderer); gold pop-ups overlap (renderer); clipped NEW tags; unclamped lab levels from a tampered save; two card nits (balance agent). Its impression as a player on that older build: "regular waves are a harmless blob dying at the door; the bosses are a wall"; the board reached the 450 live cap in early waves; early gold tight, late gold flooding.
- UI: armour and healer warnings are in the next-wave preview (tinted preview, shield and plus badges, a line in the tray's info row with the report's wording) and the reference page explains armour, shields and Menders; board marks for those kinds and for elites were asked of the renderer.
- TOWER LAB BUILT AND PUBLISHED as its own page: https://claude.ai/artifact/65X9yumXhJosqApfakUJoh (54 files: the lab page as index.html plus tower, unit and boss atlases; built from a clean clone of commit f974fa4; 508 tests pass; lead's touch test: loads, "Run to end" gives identical results on four identical lanes, no console errors). What it does: four lanes, each its own real `Game` on a straight lane (`GameOptions.waypoints`), all fed one recorded wave (a hidden reference game sends the wave with the game's own code and records every enemy; each lane replays it with `spawnAt`); a tower sheet (family, age, upgrades within the five-per-age rule, ability picks with real names and lines, targeting, copy to lane or to all); extra towers on tiles beside the lane; enemies as a real wave 1 to 200 with an age override, or a custom stream of kinds; play, pause, 1x to 8x, reset, "Run to end"; per lane damage, DPS, kills, clear time, leaks with health left, gold and damage per gold; a comparison card; permanent upgrades as modifiers (perks off). Build: `bun run build:lab` to `dist-lab/` (`lab.html` plus `art/`), `bun run dev:lab`; `tests/lab.test.ts`. Known limits: drawing at about 450 enemies per lane ran at 30 to 40 fps headless (10 to 15 with the CPU slowed 4x), with safeguards; gold spent depends on the chosen wave because the Advance price is higher when a tower is ahead of that wave's world; Splitters' mites can make lanes differ slightly; the age override changes looks, not health; picks are taken round-robin over the paths; no "make champion" choice, no Treasury income readout; four lanes do not fit one 844 px screen (the page scrolls, controls fixed at the bottom). Rebuild and republish it whenever balance changes (it shows the commit it reflects).
- README.md written (structure, commands, deployment, state, originality, no licence chosen). It must be updated once the website build and the new Pages layout land, and screenshots added when they exist. Its author found: the game and the Tower Lab load the font "Chakra Petch" from Google's servers at run time (index.html, `FONT_CSS` in src/main.ts and src/lab/main.tsx): an outside request on a page about to go public; a fresh agent is shipping the font with the build instead (`public/fonts/`, relative URLs, OFL text) and checking for any other outside requests. The game's save still used the old key `neon-swarm.save.v1`: the UI agent migrates it to `age-of-defense.save.v1` without losing the player's progress. The lab build's step that drops board images has the path `dist-lab/art` written into it (a build to another folder keeps them). The game's page loads art over HTTP, so opening dist/index.html from disk does not work; it must be served.
- Renderer round on the second playtest done (typecheck and build clean): the Golden Road follows the lane's own path; gold pop-ups merge like damage numbers (at most 10 alive); marks on the board at phone size: a steel shield pip and bar rim for armoured units, a cyan disc showing a Warden's shield (pulsing while recharging, grey with a slash when broken), a green cross pip for Menders with a green pulse on heals, elites 15% larger with a gold pip (inferred from spawn health until the simulation adds an explicit `elite` field: asked of the balance agent); boss ring and crest read at phone size; crowd health bars left at one per 0.75 x 0.4 tile patch. A real-game screenshot at wave 62 (`view/r4-game-medieval-390.png`) was sent to the player.
- The font is now shipped with the builds (`public/fonts/`: Chakra Petch 500, 600, 700 as woff2 in Latin and Latin Extended, about 61 KB with `OFL.txt`; `@font-face` with relative URLs in `src/ui/style.css` and in the lab's `main.tsx`). Checked in a browser under sub-paths: the game and the lab make no request to any other host. PUBLISHING NOW NEEDS THE `fonts/` FILES TOO (the game's artifact and the Tower Lab's): add them at the next publish. Still using Google Fonts: two dev-only pages that no build includes (`showcase.html`, `ui-ages.html`); remove them with the old neon renderer. The site's pages named the font without declaring it; its agent was told to declare the faces with URLs into `play/fonts/`.
- THE PLAYER ON THE TOWER LAB (2026-12-06): "I don't think we need 4 lanes. 2 would be fine for starters. It gives me the option to add a 3rd and 4th line if I want to. Also, I need a way to copy a link to the lab or copy the setup, so I can paste it to you and tell you what I think was wrong or felt wrong, so you can reconstruct the exact same setting and check on your own." The lab's agent was resumed for round 2: two lanes by default with add and remove up to four; a versioned setup code with "Copy setup" (readable lines with the results the player saw, plus a code line with prefix such as `AODLAB1.`), "Copy link" (code in the hash), "Load setup" (paste text, code or link), a fallback when the clipboard is blocked, last setup remembered; and `scripts/lab-replay.ts` for the lead: paste the player's text or code, it rebuilds the setup headless with the lab's own simulation code, prints the readouts, compares with the player's results and can dump per-kind kills, damage over time and each tower's stats. WHEN THE PLAYER PASTES A SETUP: run that script and answer from its output.
- SEVENTH PUBLISHED GAME BUILD (clean clone of commit baa62e5; 539 tests pass; lead's smoke test passed; now 73 files with `fonts/`): the UI fixes from the second playtest (quitting a continued run pays once and clears the save; CONFIRM states ignore taps for 350 ms; the banner says whether the boss was defeated or broke through; Perks AUTO opens at the level-up; the boss bar moved off the board into the wave row; refused builds flash the tile red and say why; the input guard is 250 ms with matching fade-ins; NEW tags fit; lab levels clamped; card numbers left as the simulation sends them), the save key renamed to `age-of-defense.save.v1` with a migration from the old one, armour and healer warnings in the next-wave preview, the renderer's marks (armoured, shields, healers, elites), the Golden Road along the lane, the font shipped with the build, and the fourth pass's step 0.
- THE WEBSITE IS BUILT (frame, towers page, enemies page; game appends finished runs). `bun run site` builds everything and assembles `site-out/` (10.5 MB: site 0.5, play 5.7, lab 4.3). Lead's check from a clean clone of commit a574bc7 (540 tests pass), served under /td/ on a phone-sized and a wide screen: home, towers (with a deep link), enemies, leaderboard, lab and play all load; no console errors, no failed requests, no request to any other host. `deploy/LIVE` NOW NAMES a574bc7, which starts the Pages workflow in the new layout (landing at the root, game under play/, towers/, enemies/, leaderboard/, lab/). The lead cannot see the run: ask the player. Still to come on the site: gameplay screenshots for the hero (agent running), the lab's second version with the menu, a README update.
  - Site frame: `SiteNav({ page, root })` in `src/site/shared/nav.tsx` (it also declares the font from `<root>play/fonts/`); leaderboard behind `LeaderboardStore` with `LocalLeaderboard` (keys `age-of-defense.board.v1`, `age-of-defense.player.v1`; runs list `age-of-defense.runs.v1` written by the game through `appendRun`); known gap: the site's dev server cannot serve pages that load from `src/` (root is `site/`); production builds are fine.
  - Towers page: every family and age with real sprites and stats at the start of the age and after five upgrades, a choice of where the five upgrades go, "try ability picks", all tiers with the game's card text, compare, search, deep links (`#storm/future`, `#compare=...`); numbers computed in the browser from the live game (tests check them against independently built towers).
  - Enemies page: nine kinds per age with walking sprites and real numbers at a chosen wave (1 to 200), a wave browser (counts, packs, total health, timing, gold, gate cost), two curve charts, deep links (`#wave=60`, `#medieval/brute`).
  - Their findings for balance (sent to the balance agent): BOSS ARMOUR IS HUGE (wave 60: champion and age boss armour 62.2K, so any hit below that does only the 30% minimum; the lead ruled that bosses carry at most modest armour); basic health jagged past the 650-enemy cap; Splitters worth twice their health; boss waves are almost all basics; `dps()` is not comparable between families (Marksman without pierce, Plague as poison x 2, Storm assuming every jump hits).
- Fourth balance pass: step 0 done; `scripts/lane.ts` exists (headless lane harness; `worth`, `sweep`, `run`; a fixed calibration in `scripts/lane-cal.json`). First lane table (standard build, own world age, ratio to the damage-family mean): Shooter 0.3 to 0.6, Bombard 1.6 to 1.9, Marksman 0.2 to 0.5, Plague 1.05 to 1.76, Storm 0.99 to 1.53; Snare adds x0.8 to 2.0 per gold; Rally x0.21 at Bronze then x1.9 to 3.2; Treasury gives back 0.2 to 2.4% of its gold per wave. The 450 live cap is still reached in about 8 of 10 waves between 31 and 40 (slows and freezes are ignored there); about half of each ten waves' gold arrives in the boss wave. EIGHT FAMILY ANALYSTS are running (the resumed family agents), each in its own clone, each writing `concept/docs/balance4/<family>.md` (brief: `balance4/README.md`); the balance agent reads and decides.
- TOWER LAB, SECOND VERSION PUBLISHED (same page: https://claude.ai/artifact/65X9yumXhJosqApfakUJoh; 61 files with `fonts/`; clean clone of commit d7a9786; 546 tests pass). Two lanes by default, "+ Add lane" up to four, remove down to one; a Share sheet: Copy setup (readable lines with the results the player saw, then a code line starting `AODLAB1.`), Copy link (code in the hash), Load setup (pasted text, code or link; bad input refused with a plain sentence), a fallback field when the clipboard is blocked, last setup remembered; a Rally's champion can be chosen; Treasury income shown; elites marked; the site's menu behind `VITE_SITE=1`. THE LEAD'S REPLAY COMMAND: `bun scripts/lab-replay.ts '<pasted text, code or link>'` (options `--kinds`, `--time`, `--towers`, `--all`, `--json`); it rebuilds the setup with the lab's own code and says per lane whether it matches the player's results. Lead's end-to-end check: copied a three-lane setup from the built page and replayed it: all lanes "match". Known fault being fixed by the lab's agent: a lane's game is never started, so wave-clock mechanics (Treasury payouts, Mercenaries, Rally beats) do nothing in the lab; the same fault was in `scripts/lane.ts` and is fixed there.
- FOURTH PASS, the central finding (balance agent, confirming the enemies page's author): armour grows with enemy health (about x80 per world age) while tower hits grow about x12, so from the Bronze Age on every standard hit of every family is below the armour of a Brute and of a champion: armour is a flat x0.3 for everyone after Stone and erases the difference between hard and light hitters. Fix being tested: armour follows enemy health only to wave 15, then grows x12 per world age; champion armour 3 to 0.6; lands together with a difficulty retune (Brutes and bosses become about 3 times easier from wave 31).
- Analysts' results (files in `balance4/`; all measured under the old armour): Bombard 2.1 to 4 times the others (base damage and Heavy Payload); Shooter x0.3 to 0.64 (single-target damage per gold against swarms; proposal base damage 10 to 36); Marksman x0.18 to 0.23 (track levels cost 3.5 times a Shooter's; proposal base damage 28 to 70 and cheaper tracks); Plague at about a Bombard's worth early and 0.6 to 0.7 late, all about placement at the entrance; Snare at par on the lane, held back in runs by the live cap and placement; Storm's hit matters now, paths x1.2 to 3.9 alone, Fork with Thunderclap multiplying to x1.4 to 1.5 of the mean; Treasury pays back in 9 to 16 waves (proposal: income 10 to 13, cheaper age step). Rally still out.
- LEAD'S RULINGS sent to the balance agent: slows count at half strength at the live cap; A MOVE ACTION (move a tower to a free tile for 10% of the gold spent on it; swap two towers for 10% of the cheaper one's; 2 s without firing), so late families are not stuck with leftover tiles (signatures to come, then the UI agent adds it to the tower panel); Thunderclap's multiplier applies to the first generation of a Fork tree only; Plague's Pandemic jumps prefer enemies further down the lane and carriers use "last" targeting (to be made by the Plague agent when the balance agent confirms); `dps()` is an honest single-target figure for every family with a second figure for crowds; a U-shaped two-run lane option for the harness (then the lab); raise the Shooter rather than cut the Bombard below its analyst's proposal; no family may be the whole game.
- Tower Lab clock fix published (lanes run the game clock: a Treasury that paid 0 now pays; Rally beats had already run); the setup code has room for a lane shape without a version bump. All eight analysts' files are in `balance4/` (Rally: its boost climbs from x1.94 to x5.57 while its price falls relative to a Shooter; proposal to flatten it to about one damage tower's worth per gold with two or three partners). `deploy/LIVE` now names b7174ab (site verified again from a clean clone, 548 tests pass; the site's lab is the two-lane version with the menu).
- MOVE ACTION is in the game (balance agent): `moveQuote(t, c, r)`, `moveTower(t, c, r)`, `swapQuote(a, b)`, `swapTowers(a, b)` on `GameApi`; a move costs 10% of the gold spent on the tower (`MOVE_PRICE`), a swap 10% of the cheaper tower's; 2 s without firing (`MOVE_PAUSE`); things tied to the old spot go as on a sale; saved runs need no change; `tests/move.test.ts`. The UI agent was resumed to add Move and Swap to the tower panel (move mode like placing, a confirm chip with the price, guards, a hint when a new family unlocks, e2e).
- GITHUB PAGES, what this session can and cannot do (2026-12-06; the player was rightly annoyed at being asked to check things the lead could read itself):
  - CAN: read the repository and the Actions runs, jobs and logs through `gh api` (`repos/flndr/td`, `.../actions/runs`, `.../actions/runs/<id>/jobs`, `.../actions/jobs/<id>/logs`); push any branch, including workflow files. ALWAYS check a run's result yourself after changing `deploy/LIVE`.
  - CANNOT: the Pages settings endpoint (`repos/flndr/td/pages`) and environments are refused by this session's GitHub proxy ("not permitted through this proxy"); the workflow's own token is refused by GitHub when it tries to create the Pages site (`configure-pages` with `enablement: true`: "Resource not accessible by integration"); pushing a `gh-pages` branch did not switch Pages on (`has_pages` stayed false). The repository is PRIVATE (Pages on a private repository needs a paid GitHub plan).
  - State: the workflow builds everything in CI (typecheck, tests, game, lab, site, assembly all green) and fails only at `configure-pages` because Pages is off. A `gh-pages` branch holds the assembled site built from b7174ab. A background watcher polls `has_pages`; when it turns true, change `deploy/LIVE` (or re-run) and watch the run to green, then check the site's pages.
  - The one thing only the owner can do: Settings, Pages, Source "GitHub Actions" (then the workflow deploys), or "Deploy from a branch: gh-pages" (then the pushed branch is served at once).
- The player said "U can make the repo public" (2026-12-06). The lead checked the repository for personal data and secrets first (authors are all the assistant's no-reply address; no email addresses, reference screenshots, tokens or env files tracked) and tried: `PATCH repos/flndr/td` with `visibility=public` is refused by this session's GitHub proxy ("Repository settings writes are not permitted through this proxy"). No computer of the player's is attached to this session, so their own GitHub login cannot be used from here. So visibility and the Pages switch both need the owner (GitHub's site or app: Settings, General, Danger Zone, Change visibility; then Settings, Pages, Source). A second background watcher polls `private` and `has_pages`: when the repository becomes public, push the `gh-pages` branch again (GitHub may then switch Pages on by itself for a public repository), check `has_pages`, and if it is on, start the workflow and watch it to green.
- EIGHTH PUBLISHED GAME BUILD (clean clone of commit ad63699; 553 tests pass; lead's smoke test passed): Move and Swap in the tower panel (a MOVE button with its price beside SELL; move mode with dots on free tiles; a chip "Move here: N" / "Swap with <name>: N" confirmed by a second tap, guarded for 350 ms; refusals with the red tile and reason; the panel reopens on the moved tower with "Settling in" for its 2 s; a one-time hint when a family unlocks with few free tiles near the lane; `tests/e2e/move.e2e.cjs`), plus the fourth pass's work so far (the `elite` flag, exported constants, harness fixes). The untouched four-tower board still falls at wave 14 headless (first leak at 12 to 13).
- FOURTH PASS MILESTONE (in the eighth published build already; 553 tests pass): armour follows enemy health to wave 15, then grows x12 per world age (`ARMOR_KNEE`, `ARMOR_GROWTH`, `armorScale`); champion armour 3 to 0.6. Family numbers from the analysts: Bombard damage 31 to 20, Heavy Payload x1.8 damage and x1.35 radius, Artillery flight 0.6; Shooter damage 10 to 33, age step 2.15, Eagle Eye rate x1.0; Marksman damage 28 to 70, track prices 40/50/55, age step 2.3; Plague damage 100 to 80, Toxin step 0.25; Storm damage 150 to 120 and its tier numbers; Treasury income 12.5, age-step base 640, Bounty counts the strongest Treasury only. `dps()` is the single-target figure for every family; new `GameApi.hitsPerShot?(t)` (up to how many enemies a shot hurts; `Infinity` for pulses and pools). Harness: Rally supports now stand where they reach the main tower (earlier lane figures for the Rally were wrong); `--shape u` gives a U lane (waypoints [[-1,4],[8,4],[8,6],[-1,6]]).
  - Lane worth, plan build, own world, ratio to the damage-family mean, ages 0 to 5, before to now: Shooter 0.39 0.64 0.31 0.30 0.46 0.46 to 0.69 0.89 0.79 0.76 1.00 0.97; Bombard 1.61 1.89 1.75 1.83 1.74 1.76 to 1.31 0.95 0.83 1.01 0.86 0.87; Marksman (from Bronze) 0.47 0.18 0.23 0.20 0.20 to 1.16 0.79 0.86 0.73 0.76; Plague (from Medieval) 1.76 1.65 1.18 1.05 to 1.60 1.57 1.14 1.04; Storm (from Industrial) 0.99 1.44 1.53 to 0.79 1.28 1.36. On boss waves every damage family is now between 0.73 and 1.33.
  - Bots (6 seeds, no permanent upgrades), before to now: untouched board falls at 12 to 13, now 13 to 14; never-advance 23 to 33, now 33 to 37; mixed 60 to 98, now 67 to 95; tall 66 to 90, now 59 to 83; wide 24 to 64, now 49 to 68. Champions killed by mixed 80% to 90%, age bosses 63% to 92%, but bosses are now too weak (they die at 27% of the lane): boss health up next. Mixed still loses nothing before about wave 70 (T2 open).
  - Marginal waves (no upgrades / some upgrades), now: Shooter 22.1 / 1.4; Bombard -5.6 / 2.0 (a run without Bombards now goes as far as with them); Snare 3.1 / 6.7; Treasury -0.7 / 6.5; Marksman -8.0 / 0.2; Rally 14.5 / 17.7; Plague -1.1 / -5.8; Storm -1.2 / pending. Marksman, Plague and Storm are still not worth their gold in runs; the bots now use Move for late families and place by role.
  - Its requests were sent to the family agents (all resumed): Storm (Thunderclap's multiplier on the first generation of a Fork tree only; Static Charge's own effect), Plague (Pandemic jumps prefer the enemy furthest down the lane; carriers use "last" targeting), Rally (Crescendo's maximum from a new data number so it climbs to x1.5; two tests hardened; then the Rally numbers land), Bombard (Artillery spreads its aim; then flight back to 0.8), Shooter (Shrapnel as a capped share of the victim's health; Shred adds Exposed), Snare (live-cap test expects half-strength slows; then the core line flips), Treasury (a test tolerance). Also resumed: UI, lab and towers page for "X per second, up to N targets"; the lab also gets the U-shaped lane.

- NINTH PUBLISHED GAME BUILD and TOWER LAB v4 (clean clone of commit 4ec58f1; 559 tests pass; smoke test and the lab's copy-and-replay loop passed): game artifact version 1796552851-d97e, lab artifact version 1796552853-aecf. In it: Rally numbers and Crescendo maximum 0.5; champion health 3000 and age boss x2; Mender heal 0.03; Splitter riders share half the health; Siege tiers buffed; Overload 0.5; the Stone boss is called "War Mammoth"; the tower panel and the lab show damage per second as "X/s, up to N targets" (never multiplied); the lab has the U-turn lane shape.
- FAMILY RESULTS SINCE: Shooter: Shrapnel (`shooter.volley.4`) is now a share of the victim's max health, capped at 3 times the tower's hit, at most 3 fragments; Shred (`shooter.hailstorm.3`) also makes the enemy Exposed at the Cracked cap (`exposed` 0.2, `cracked_per_hit` 0.1). Full paths against a tier-less tower at age 5 (straight general / straight boss / U general / U boss): Volley x11.1 / 7.2 / 8.2 / 5.9 (above the bound in general play), Hailstorm x4.4 / 5.0 / 4.6 / 6.3, Longshot x6.0 / 5.7 / 4.8 / 4.4. The Shooter card test now reads templates from the data. Storm: with Fork and Thunderclap both owned, the first strike carries `damage_mul` and every later strike of the tree is divided by `damage_mul x rate_mul` (the earlier "first generation only" ruling made the mix a trap at x0.54; the plan build is now x1.05 to 1.10).
- WHY "everything dies at the entrance, then a wall" (balance agent's finding, confirmed by the screenshots agent's runs): a board's power freezes inside a world age (every tower at 5 of 5, the Advance priced ahead), gold piles up unspent (138K to 483M seen), and the fight flips between instant kills and collapse; the 450 live cap is reached within one or two waves at most points. RULING: OVERTIME UPGRADES (see rulings). In the game since the commit after 4ec58f1: `OVERTIME_MUL` = 2 (`src/config.ts`), `UpgradeQuote.overtime` / `.surcharge` (`src/types.ts`), `t.ageUps` counts past 5 and resets at the Advance; x10 and Max stop at the fifth; saved runs carry it without a format change; bots buy overtime only from gold above their saving cap. The towers page already describes it (prices from the game's quote); the UI agent (panel: "5 of 5 this age", "+N overtime", surcharge tag) and the lab agent (overtime levels in setups and codes) are on it. The balance agent is now retuning mid-run health for a steady drip (T2) with overtime in.
- SCREENSHOTS DONE (agent a94a391dc5b5cd140): 18 real frames of the real game (six phone shots, six board shots, wide and tall hero, boss, crowd, pick sheet, the Stone-to-Bronze sweep) as WebP with `shots.json` in `src/site/assets/shots/` (commit bfa165b), PNG copies in the scratchpad `shots/out/`. Scenes sit in a narrow strength window and need retuning after balance or art changes (scripts in scratchpad `shots/scripts/`: `batch.sh`, `drive.js`, `sweep.js`, `panel.js`, `publish.py`; knobs `MD`, `X`, `LV`). Problems it saw, now with the renderer agent (bosses turn white under sustained fire; gold pop-ups pile into a blob after mass kills; Bombard and Nova blasts, Rail Lance beams, Cryo bubbles and Painter brackets bury the fight) and the UI agent (HUD scraps and a floating boss bar while a panel or pick sheet is open).
- GITHUB PAGES: the owner made the repository public and switched Pages on (2026-12-06, about 10:30 UTC; `has_pages` true, no branch build ran, so the source is GitHub Actions). `deploy/LIVE` names bfa165b (4ec58f1's code plus the screenshots; verified from clean clone scratchpad `snap14`: typecheck, 559 tests, `bun run site`, every page loaded under `/td/` on phone and wide with no errors or outside requests). The run (build and deploy jobs) finished green and the site is LIVE: https://flndr.github.io/td/ with `play/`, `towers/`, `enemies/`, `leaderboard/`, `lab/`; `version.txt` on the site names the published commit. Checked on the live host with a headless browser (phone 390x844 with touch, and 1280 wide): every page loads, no console errors, no failed requests, no request to any other host.
- ENVIRONMENT: the player approved a personal cloud environment "td" for this repository (limited network plus `flndr.github.io`), so the live site can be fetched from here (`curl`, or Playwright with `chromium.launch({ proxy: { server: process.env.HTTPS_PROXY } })`). The repository is PUBLIC now: nothing private may be committed (checked at the switch: no email address, no reference images, commit authors are the no-reply address).
- AFTER GOING LIVE, running: an independent playtest of the live site (report to come in `PLAYTEST_SITE_1.md`); the site frame agent on icons, a web manifest for the home screen, link-preview tags and a `404.html`; the README agent on "Where to play"; the UI agent on overtime in the panel, `StatView.hits` on pick cards, the HUD under open sheets, and renaming the title screen's "LAB" (permanent upgrades) so it cannot be confused with the Tower Lab; the renderer agent on effect readability; the lab agent finished overtime in setups and codes (563 tests pass in the working tree; overtime is an optional 12th entry per tower, old codes load unchanged; proof text in the scratchpad `lab/r4-copied.txt`).

- THE REWORK IN PROGRESS (after the player's order of 2026-12-06): the family-tower game is frozen at commit 24eb180 (green: typecheck, 563 tests; fourth balance pass stopped with a handover at the end of `SIM_REPORT.md`; its main lesson: power must grow smoothly with gold inside a world age). The live site and both artifact pages still show the old game (site: commit bfa165b). Nothing since (overtime, effect readability, site icons, manifest, 404 page) is deployed.
  - Contract for the new tree: `src/mastery/contract.ts` (lead's version-0 rules: one machine type; a level bought with gold gives one mastery point; eight lanes = today's eight families, each with six core grades and the family's three ability paths; the first core node of a lane installs that family's weapon or system, so a machine can run several at once; 21 synergy nodes between neighbouring lanes, three ranks per pair; grade columns and the level cap gated by the world age; ages start at Industrial). Data: `src/mastery/data/rules.ts`, `src/mastery/data/synergies.ts` (design), `src/mastery/art.ts` (layered machine pictures).
  - Agents: design (rules, new names, synergies, example builds, `concept/docs/MASTERY.md`), preview page (`src/mastery/**`, `mastery.html`, `vite.mastery.config.ts`, `bun run build:mastery` to `dist-mastery/`, `tests/mastery.test.ts`; screenshots in the scratchpad `mastery/`), architect (`concept/docs/MASTERY_BUILD_PLAN.md`: several masteries on one machine as separate weapon modules or as one weapon with added effects; build stages), machine art (`art/machine/**`, `public/art/machine/<frame>/chassis.webp` and one layer per mastery; review sheets in the scratchpad `machine-art/`).
  - DESIGN DONE (`MASTERY.md`, `src/mastery/data/rules.ts`, `synergies.ts`; 8 presets legal): the tower is "Machine" with frames Steam, Servo, Neural; lanes in order Salvage (treasury), Command (rally), Gun (shooter), Arc (storm), Cryo (snare), Chem (plague), Mortar (bombard), Lance (marksman); ages Industrial, Modern, Future with `gradeAge` [0,0,0,1,1,2] and level caps 20/40/60; point cap 60 against a tree of 446 points (180 nodes: 48 core, 111 tiers, 21 synergies); a full lane 36 to 42 points; installing a further lane costs 1, 3, 5, 7 ... points; level gold 50 x 1.08^(n-1); +5% damage per level, compounding; overdrive levels past the cap on the same curve. Decisions inside: a machine's own support works on its own weapons (except the level discount); Static Charge counts sibling weapons; refunds free with a short pause; machines get dearer by x1.5 each (no fixed limit). Its open questions for the player: price or limit for machines; changing a build mid-run; how much levelling the game does for the player; is 60 final; do the lane names work.
  - WORLD CONCEPT DONE (`WORLD.md`, proposals only): three ages now, two more after the Future later; the setting (a works in a coal valley builds a machine that learns; a red army comes for it); enemies as one red army that becomes machines; words Scrap, Insight, "Mk 12".
  - BUILD PLAN DONE (`MASTERY_BUILD_PLAN.md`): variant (A), a module is a simulation tower on the machine's tile. STAGE 0 DONE (commit 44b0ed8, verified in a clean clone: 615 tests; fixed-seed runs identical): `Machine` / `SimMachine`, `Game.machines`, `machineAt`, `sellMachine`, `moveMachine`, `swapMachines`, `Game.stackModule`, saves version 2 (version 1 still loads), Rally pass over Rallies only, `toughEra`, `WorldClock` with `CLOCK_CLASSIC` and `CLOCK_MASTERY` and the switch `WORLD_CLOCK`, `GameOptions.clock`. STAGE 1 RUNNING: the machine API (`buildMachine`, `buyLevel`, `buyNode`, `refundNode` ...), on the working assumption (A) that the player has not yet confirmed.
  - SITE REDEPLOYED from 44b0ed8 (old game with upgrades past the fifth level, clearer effects, icons, home-screen manifest, link previews, 404 page, leaderboard with one entry per browser, Tower Lab fixes, links from the game back to the site).
  - PREVIEWS PUBLISHED (2026-12-06): Machine Mastery (commit 52f3a10, `bun run build:mastery`, checked by touch from a clean clone) and Machine Lab (commit 5a55980, 645 tests pass, replay matches). The machine exists as portrait layers (three frames, eight modules) and as board sprites with aiming weapons (`src/art/machine.ts`); the renderer draws machines from `RenderState.machines`; the lab runs on machines (`AODLAB2.` codes). Balance model: `scripts/mastery-model.ts`, findings in `MASTERY_NUMBERS.md` (core grades are x3 to x5 jumps; hybrids far behind specialists; a numbers pass is running).
  - STAGE 2 STARTED: the tree as an embeddable component (`src/mastery/embed.tsx`), the game UI in machine mode (tray with one machine, machine panel, tree in the game, following a build, saving on every purchase), readability of board sprites at phone size.
  - CHARACTER SHEET AND ITEMS (the player's order after the preview; vision pillars 8 and 9): contract block "The machine as a character" in `src/mastery/contract.ts` (`StatLine`, `SheetSection`, `MachineSheet`, `SheetOffer` = the sheet before and after a purchase, `ItemDef`, `ItemRules`; rule: a node or item that changes nothing visible on the sheet is a bug). Lead's items ruling, version 0: the level-up pick of one out of three gives an item; items go to a stash; `fit` items go into a machine's slots (slots grow with the machine's level) and affect that machine only; `use` items are used from the stash; the 21 old perks are the first items. Agents: simulation (sheet, offers computed on a real copy, `src/mastery/sandbox.ts` for pages without a running game, items, `snapshot(true)`), design (`src/mastery/data/items.ts`, the sheet's lines and labels, new item ideas), tree component (node window with highlighted changes, the character page, an items view; then the preview is republished with real numbers), game UI (item pick, stash, fitting).
  - TWO MASTERIES AND COMBINATIONS (the player's answers): a machine runs at most two masteries (`maxLanes`, the lead reads "main weapons" as lanes, so Salvage and Command count); EVERY pair has combination nodes (28 pairs, three ranks each to start); `src/mastery/data/synergies.ts` is now the lead's index merging `combos.weapons.ts` and `combos.support.ts` over the first design's 21 nodes pair by pair, exporting `SYNERGIES` and `PAIRS` (`PairDef`: the hybrid's name, line, fantasy). The tree becomes a three-lane view per machine (first mastery, combination lane, second mastery) with a picker and a catalogue grid of the 28 pairs. Open design point with the design agent: how a one-mastery specialist stays a real choice when one lane costs 36 to 42 of 60 points (lead's lean: purist nodes that only a single-lane machine can buy). Design decisions accepted the same day: numbers version 1 (`gradeStepExp` 0.4, +10% per level, level gold 100 x 1.17^(n-1)), `MasteryRules.grades`, epic item picks when any machine first reaches level 10, 20, ... 60, Prime Unit may not pick its own machine, 21 items in `src/mastery/data/items.ts` (slots at levels 1, 10, 25, 40, 60; one of each per machine; 5 s pause when taken off).
  - PLAYABLE MACHINE GAME (2026-12-06): machine mode in the game shell (`src/ui/machines/**`; switch in `src/ui/machines/mode.ts`: on in dev, QA and `VITE_MACHINES=1` builds, `?machines=1` elsewhere; own run key; the tower game is untouched behind it), published from commit d7b93b8 (801 tests) built with `VITE_MACHINES=1 bunx vite build`, without the Stone, Bronze and Medieval art folders. In it: tray with one machine, the machine panel (level up, next node of a followed build, per-weapon aim), the embedded tree with the node window and character sheet, items (pick of three, stash, "Fit to a machine now"), saved builds and "Level all", save of this moment on every purchase, result card. Combination effects: 51 of 84 built (all rank 1s), the other 33 in progress; character sheet and offers tested for every node; the mastery preview and the catalogue are republished. Not yet: balance (a second round of the model is running on real machines), the Machine Lab's republication, the website (still the old game), machine-mode leftovers listed by the UI agent (old words in the Upgrades screen, choosing the Prime Unit by hand, builds living in two places).
  - Open questions put to the player: one weapon or several per machine; how many machines on a board; which ages follow the Industrial Age; whether enemies become machines too.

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

- The player has now played on a real iPhone (in a browser, inside the claude.ai page viewer). KNOWN FROM THAT: the page area there is only about 390 x 590 CSS pixels; `100vh` may not be the visible area. Still unverified on the device: frame rate, safe areas, sound unlock, memory.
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
- THE NEW WEBSITE IS LIVE (2026-12-06, about 15:10 UTC): `deploy/LIVE` names 8bc1e0c (clean clone: typecheck, 920 tests, `bun run site`, all twelve addresses at 390x590 and 1280 wide without errors, sideways scroll or outside hosts). Run 47664318224 green; the same check passed on https://flndr.github.io/td/ (`version.txt` names the commit). Site map: landing page, `machine/`, `masteries/`, `tree/`, `combinations/`, `lab/` (Machine Lab), `play/` (machine game, early preview), `classic/` (the old tower game), `enemies/`, `leaderboard/`, `towers/` (pointer page). Everything shown about masteries and combinations is read from the data files, so it follows when the owner changes them. Not in this deploy yet: new machine-game screenshots, the game shell's short-screen pass, a softer wording of the "still being shaped" note on the masteries page (in the tree).
- STANDING, from the owner (said twice): no balancing and no work on combination or mastery-type content until they have rethought the tower design. New agents run on Opus.
- GAME SHELL ON SHORT SCREENS: done (agent report 2026-12-06). The shell measures its own root (`src/ui/measure.ts`, classes `.hs` at 700 px and `.hv` at 620 px, no height media queries); every sheet scrolls inside itself with its main action in sight. Stash and builds sheets follow the "Panels PAUSE / LIVE" setting; the tray names the starter build. Open, in the embedded machine screen (handed to the tree agent): close handle 20 px, Combos grid cells 39 px, nodes under the changes panel on a two-lane tree. Open, wording only: "Fast Learner x1.08 XP" does not say that XP brings item picks sooner.
- MACHINE GAME PREVIEW REPUBLISHED: version 1796570720-9683 (index.html only, clean clone of 71740a4: typecheck, 920 tests, game played to game over at 390x590, 375x550 and 360x520 with every button in view and Again starting a new run). It now has the gentler opening (start gold 1000, small first waves), which the live site's `play/` has had since 8bc1e0c.
- SECOND SITE DEPLOY (2026-12-06, about 15:30 UTC): `deploy/LIVE` names 6ef098a (clean clone: typecheck, 920 tests, site assembled, all twelve addresses clean at 390x590 and 1280; run 47667207178 green; the same check clean on the live host). It adds the tree screen's touch fixes (close handle 44 px and a tap no longer reopens the node underneath; Combos grid cells 44 px, the grid scrolls inside its own box; no node hidden under the node window), the game shell's pause-setting and starter-build changes, and the softer "still being shaped" note. The machine game preview artifact is at the same commit: version 1796571282-3005; the game's full touch test (`tests/e2e/machines.e2e.cjs`, QUICK) passes on that build at 390x590.
- STILL OPEN ON THE SITE: new machine-game screenshots (agent running), then the README's opening (it still describes the old tower game and shows a Bronze Age picture) and dropping the old screenshots from the build. "Fast Learner x1.08 XP per level" (`src/config.ts`, shared with the classic game) should say in machine mode that XP brings item picks sooner.
- THIRD SITE DEPLOY (2026-12-06, about 16:05 UTC): `deploy/LIVE` names 0cf2e9a (clean clone: typecheck, 920 tests, site 23.3 MB, all twelve addresses clean locally and on the live host; run 47669184868 green). New: 21 screenshots of the machine game (`src/site/assets/shots/machines-*`, redo scripts in the scratchpad `shots2/scripts`), shown in the landing page's sections and its gallery "On the board" and as five phone pictures on The Machine page; link preview picture from the new hero; the 18 classic screenshots no longer ship; README rewritten for the machine game. Also in this deploy (game under `play/`): the wave hint shows only on the bare board (machine dock), and "Fast Learner" says in machine mode that levels come sooner and each is an item pick.
- Findings from the screenshot work, NOT acted on while the owner rethinks masteries and combinations: combination effects have no look of their own on the board (their effect ids are not in `ABILITY_LOOK`, so a fused machine looks like its plain weapons); power swings sharply with machine level (0.7x the levels loses the gate, 1.0x wipes the wave); damage numbers pile up in Future fights; the lab's default "Whiteout" lane deals 99% of its damage with Arc.
- SITE REVIEW 2 (`PLAYTEST_SITE_2.md`, an independent visitor's review of the live site at 390x590, 360x520, 390x844 and 1280): no blockers, 3 majors, 13 minors, 8 polish. Majors: (1) masteries/ shows long rule texts in the old tower game's words (Command: "family among the towers", "Stone tower next to Future Rally"; Salvage: "age steps", Prototype, Wonder, "perk"); (2) classic/ has no way back to the website; (3) tree/ leaves only 190 to 265 px for the tree on short screens and a first-load hint covers it. Minors of note: combinations/ and the lab still talk like the owner's review tools ("paste it into the chat", "Copy my picks", build hashes); touch targets under 44 px on the landing hero, the site bar's PLAY, machine/ expanders, lab buttons; "Overdrive" means two things; "Compactor" is both a combination and an item (left for the owner's rethink of names); Gate Plating shown as a fitted item on machine/. All handed to the owning agents (seven, all on Opus); deploy again when they report. `SPRITE_SPEC.md` is new: what the engine needs for one machine's sprites, written for an outside image tool at the owner's request.
- FOURTH SITE DEPLOY (2026-12-06, about 16:50 UTC): `deploy/LIVE` names 52440fb (clean clone: typecheck, 929 tests, the machine game's touch test at 390x590, site 23.4 MB, all twelve addresses clean locally and on the live host; run 47674893371 green). It carries the fixes for site review 2: rule texts, trade-offs and sheet lines of the tiers in the machine game's words (text overrides `rule`, `tradeoff`, `card` in `rules.text`, type `TextOverride` in the contract; a test in `tests/site_masteries.test.ts` fails on old-game words); the classic game links back to the website and says it is the classic game; the tree page has 318 px of tree at 390x590 and 252 px at 360x520 on first load, its hint covers nothing and shows once; combinations/ on the site build has no picking tools and speaks to players (the stand-alone catalogue keeps them); the lab speaks to players and uses the machine-mode upgrade names; landing hero controls are 44 px with mastery names; machine/ files items by their real kind and its pictures open large; the leaderboard says up front that it is local; enemies/ loads art near the screen. Lead's own fix after the touch test caught it: the tree screen's view tabs had shrunk to 43 px on short screens (`.mt-short .mt-tabs` back to 47 px).
- What the wording work found about tiers on a machine (no numbers changed): Parts Depot discounts OTHER machines within 1.8 tiles, not its own; Jump Start compares module grades with the uplink's grade; Ascend gives the prime machine's weapons x2 damage; Prime Unit is chosen by damage dealt and re-checked between waves (no button to choose it by hand); Combined Arms does nothing on a machine standing alone. Open naming clash left for the owner's rethink: "Compactor" is both a combination and an item.
- === THIRD DIRECTION (2026-12-06, evening): THE TOWER RPG. The owner sent a design document (`TOWER_RPG_DESIGN.md`, verbatim in this folder) and six concept pictures made with an image tool (tower look, a layered sprite sheet idea, phone screens: tower page, mastery tree, secondary selection, synergy choice, node details). Order: "Redesign based on these images and the md file. The sprites must be of better quality and can be larger. Create a new artifact and design the new game. No more ages for the towers and in the game. We focus on tower RPG now and builds." `VISION.md` is rewritten for it. The concept pictures are NOT in the repository (lead's scratchpad `concept-ref/`); agents read them there.
- New code lives under `src/rpg/`: `contract.ts` (lead: weapons, trees p:/s:/x:, nodes with ranks, mods on stats, mechanics, pairings, build, sheet and offer types), `data/README.md` (the rules all weapon designers follow), `data/rules.ts`, `data/index.ts`, `data/weapons/<w>.ts` (one designer each: primary tree, secondary tree, five pairings as primary), `model.ts` (evaluator), `ui/**` (prototype screens), `art.ts` (portraits), art sources `art/rpg/`, images `public/art/rpg/`, page `rpg.html`, build `dist-rpg/`. The machine game, its site and its artifacts stay untouched until the new game replaces them.
- Rulings (provisional, in `VISION.md`): six weapons first (Gunner, Cannon, Missile, Railgun, Arc, Beam; 30 directional pairings); level cap 40, one point per level; experience by fighting, gold builds and trains; gateway 2 points from level 8; keystones from 12, hybrid keystones from 20; free reset in the prototype; one science-fiction setting (old Future board and units stand in); items, support masteries and ages are gone; the name "Age of Defense" is the owner's call.
- THE OWNER'S GATE (2026-12-06, about 19:20 UTC): "First design it. Make artifacts. Then show me. Wait for my go until you implement." So this round ends with design artifacts and a stop: the design book (all weapons, trees, pairings, rules, example builds), the phone prototype of the screens, and the Gunner art pilot. NOT before the owner's go: the fight, any change to the game, art for the other five weapons, the website. `VISION.md` says the same.
- THE OWNER ON THE FIRST GUNNER ART (2026-12-06, about 19:35 UTC): "Overall is nice, weaponry could look more brutal, quality of the sprites looks bad though. Game quality must be better. Make high quality sprites. No pixelated content in the game." Standing rule from now on (`VISION.md` pillar 9): all art for device pixel ratio 3, only ever drawn down; tower sprites at 312 px per tile with supersampled bakes and artefact-free encoding; the board, enemies and effects of the new game to the same standard when they are made (today's board is 780 x 1170, which a DPR-3 phone upscales 1.5 times; the canvas renders at DPR 2 at most); review pictures for the owner at device resolution, never upscaled. The artist redoes the Gunner pilot with heavier, oversized weapons.
- DESIGN ARTIFACTS PUBLISHED (2026-12-06, about 19:50 UTC), both built from a clean clone of 332ae7c (typecheck clean, 146 tests of the rules engine and the data lint pass; touch run of the screens at 390x590 and 360x520 without problems; the book loads at 390, 360 and 1280 without errors or sideways scroll): "Tower RPG – design book" https://claude.ai/artifact/G9u1UsJejSjiz3nF5wDKDi (slug 7ab714d0-50c6-42f9-96bf-0183e5c6e129, version 1796586583-0e8f, one file from `bun run build:rpgbook`) and "Tower RPG – screens (prototype)" https://claude.ai/artifact/RJVeBp56BoJ14yMcZmgCjq (slug c4cc9f66-ce5b-451d-98e3-e31ca1e963d8, version 1796586587-aa79, index.html and fonts from `bun run build:rpg`; in the publish clone `towerPortrait()` was made to return null so every tower shows a drawn stand-in, because the first Gunner art was judged too poor to show). The design data went through an editor's pass first (`TOWER_RPG_EDIT.md`: every pairing builds on its secondary's tree, limits, `revokes`, one vocabulary, 16 duplicate names removed, stricter lint, DPS table, questions for the owner).
- NOW WAITING FOR THE OWNER'S GO. Only the Gunner art pilot is still running (redo at high quality with brutal weapons). Nothing else starts.
- GUNNER ART PILOT, SECOND VERSION (shown to the owner 2026-12-06, about 20:55 UTC): board sprites at 312 px per tile (2 x 2 supersampling, WebP quality 95 with lossless alpha), 1536 px portraits, heavier weapons (Gunner, Gatling, Autocannon, Sniper, each with Arc hardware). Scheme in `art/rpg/README.md`: shared base, head turning in 16 facings, secondary hardware turning with the head, each layer pre-cut; `src/rpg/art.ts` has `towerPortrait`, `towerBoardArt`, `drawTower`. Measured cost of the whole roster (6 weapons x 4 heads x 5 secondaries): about 62 MB on disk and 7.5 hours of baking; one tower on the board loads 370 to 600 KB. Artist's own comparison with the concept picture: form, palette and glow are close; surfaces are flatter (fewer small plate breaks, no wear), and the camera looks down at 50 degrees where the concept is seen from lower. Next lever: finer surface detail. Waiting for the owner's verdict and go.
- THE GO (2026-12-06, late evening): "Gunner and design book looks good, continue". Building starts. Plan: a combat architect writes the fight's contract and core in `src/rpg/sim/` (phase 1: contract and skeleton, report; phase 2: core with the six base attacks); five artists make the heads of Cannon, Missile Launcher, Railgun, Arc and Beam on the kit in `art/rpg/`; one artist remakes the board and enemies at high resolution. After the contract: six implementers for the mechanics (one per weapon: its primary tree, its secondary tree, its five pairings), a renderer, the game's interface, then the secondary hardware for all heads, bots, playtest, artifact. The nine questions put to the owner were not answered one by one, so the provisional rulings stand (level cap 40, experience by fighting plus training with gold, free reset for now, one setting, name unchanged, range in units, "stun", Shockbreaker and Thunderstrike open to any Gunner with the path points).
- THE FIGHT EXISTS (2026-12-06, about 23:00 UTC). `src/rpg/sim/`: contract with the mechanic API (triggers, effect primitives, tags, loop protection by `makes` / `again` / `perRoot` / depth 6 / budgets), the core (bullets that lead and re-aim, steering missiles, lobbed shells, pierce in flight, chains, the continuous beam whose fire rate is only its tick rate; waves, gold, tower prices 100 x 1.25^n, training, moving for 10%, selling, the gate, champions every 10 and bosses every 30 waves; save to JSON), `scripts/rpg-bots.ts` for balance. All 241 mechanics of the design are implemented in `src/rpg/sim/mechanics/<weapon>/` by six owners, 327 tests. Measured by bots: a tower that fights all the time reaches levels 10/20/30/40 at waves 11/24/41/66; a specialist bot's run ends at wave 132, a bot that spends no points at wave 18; 30 full towers, 450 enemies and every mechanic cost 0.5 ms per tick. Known imbalance: the Cannon deals about half of all damage in mixed runs. Architecture and API changes: `TOWER_RPG_FIGHT.md`. Open rounds: the design data fixes (`TOWER_RPG_DATAFIX.md`, being written) and the owners' cleanup of workarounds (`TOWER_RPG_CLEANUP.md`).
- AFTER THE CLEANUP ROUND (2026-12-06, about 23:10 UTC): the design data was corrected (`TOWER_RPG_DATAFIX.md`: specialization keystones reachable at level 12 with 7 path points, hybrid keystones at level 20 with 8 / 4 / 3 points, `arc.charge` on every +Arc pairing, `arc.jump` removed, 39 text numbers turned into stats, about twenty wordings, a table of what does nothing on which primary) and all six mechanic owners removed their workarounds and read the new stats (`TOWER_RPG_CLEANUP.md`). State at commit 5a779e9 in a clean clone: 240 mechanics, coverage 240 of 240, no unread stats, 537 tests green across the rules engine, the data lint, the core and the six weapons. Republished from that commit: the design book (version 1796598710-5e83) and the screens prototype (version 1796598711-6bbb, still with drawn stand-ins for every tower until all six weapons have reviewed art). Typecheck: only `src/rpg/art/world.ts` fails while the world artist is editing it.
- FIRST PLAYABLE BUILD OF THE TOWER RPG PUBLISHED (2026-12-07, about 00:10 UTC): "Tower RPG – playable (early)" https://claude.ai/artifact/CEg6muPDH6Q5AJfFszp7ZW (slug 5afd4a4c-4e02-40ac-b388-8a4542b21edd, version 1796602090-7040, 113 files, 18 MB: one page, fonts, tower art for all six weapons (21 of 24 heads; the Cannon's three specialization heads still missing), eight hardware sets with Arc, the new board and enemies). Built from a clean clone of ba58fc3 with the weapon numbers of 673a37a (before balancing began: the balance agent's unfinished Gunner numbers broke three tests): 539 tests green; the game's own touch script passed at 390x590 on the test build of the same code; the published build itself was played by touch at 390x590 and 360x520 (Play, place a Gunner, waves run; no errors, no other host, no sideways scroll). Lead's fix on the way: the build's copy step missed file names with a plus sign (all secondary hardware); `vite.rpggame.config.ts` now matches them. Known and said to the owner: not balanced (Cannon dominates), frame rate on a phone unknown, most secondary hardware not rendered, no sound, the Cannon's specializations look like the plain Cannon, a debug handle `window.__game` is still in the build.

## 2026-12-07, morning: round 2, second playtest, bosses (state for whoever continues)

- **Owner's standing rule since 05:35 UTC:** be frugal with tokens. No new agents without a clear need; the lead
  integrates, tests and publishes itself. This overrides the earlier "as many agents as you can".
- **Round 2 on every weapon** (brief `TOWER_RPG_ROUND2.md`): each specialization is best at something a player can
  name, nodes that did nothing were redesigned, crowd effects are capped (explosions on the 4 nearest, at most 6
  per attack; Arc charge on 3 per blast; Beam spill on 6), tests read their numbers from the data.
- **Fight core:** damage meter per tower (`TowerView.meter`), event ring with a reader per consumer,
  `fire.amount`, `source` on hits and crits. The tower page shows the meter (`src/rpg/ui/meter.tsx`).
- **Screens and shell:** copy build (`src/rpg/ui/copy.ts`), the points star cycles the towers with points, boss bar
  in the HUD, readable tree names at phone width, the suggestion saves for and offers the specialization keystone
  (`src/rpg/game/suggest.ts`: a keystone costs 5 points; a suggestion that spends each point at once can never
  afford one), advice on the game-over screen, art preloaded on the title.
- **Pace (second playtest, `PLAYTEST_RPG_2.md`):** the run was a walk from wave 30 to 110 and then ended at once.
  Raising the average health only moves the wall (a board kills a wave where it enters or drowns in it), so the
  danger now comes from a boss every 10th wave (`rules.ts` BOSS, BOSS_HP, `bossShare`; a leak costs 25). Bots:
  human ends at 142 with the gate dipping 16 to 18 at every boss and recovering, casual 122 with a gradual erosion.
  Specialist boards under this rule: 131 to 152 (table in the lead's scratch notes; Siege Cannon raised to x6.5).
- **Direct DPS** may be multiplied by a weapon's own stats (`WeaponDef.directDps.times`): Railgun volley, Cannon
  impact. Chain, link and beam totals are still not on the sheet; the meter shows them in the fight.
- **Art:** every head is lit for the dark board; the hardware of the second weapons is rendering in the
  background (`art/rpg/queue.ts`, 114 sets); the playable gets them with each republish.
- **Open:** nobody has heard the sound; frame rate on a real iPhone unknown; no bot kills a boss outright; the
  standard `specialist` and `hybrid` bot policies never reach a keystone (mixed-board shares are skewed); Siege
  Cannon and Arc chain/network end one boss cycle earlier than the rest; website and removal of the old game last.

## 2026-12-07: website and readme for the Tower RPG

- **Landing page** (`src/site/home/main.tsx`, `home.css`): rewritten for the Tower RPG. Names, lines,
  specializations, rules' numbers and counts come from the game's data at build time (`virtual:site-rpg` in
  `vite.site.config.ts`, types in `src/site/shared/env.d.ts`); the towers' portraits are the game's own layers,
  loaded from `rpg/art/`. Only the "best at" labels of the specializations are written in the page (from the
  round 2 reports). Screenshots: `src/site/assets/rpg/` (taken with a scripted late board; the scripts are in the
  lead's scratch folder and are not kept).
- **Site layout:** the game under `rpg/` (dist-rpggame), the design book under `book/` (dist-rpgbook); the machine
  game stays under `play/` because its pages load their art from there. The menu's main links are Design book and
  Play; everything of the earlier games is under "Earlier versions". `scripts/site-assemble.ts` builds and places
  the two new parts and removes `art/rpg` from the earlier games' folders (their builds copy all of `public/art/`).
- **Readme:** rewritten for the Tower RPG.
- **Suggestions:** the one-tap suggestion now stays in the tower's branch and saves for its 2-point nodes, so a
  player who follows it specializes at level 12 to 13 with every weapon (before: Gunner and Arc at 18).
- **Published 2026-12-07, 09:11 UTC** on the owner's "Go": `deploy/LIVE` names `dbd0947` (verified from a clean
  clone: typecheck, 1522 tests, assembly 49 MB, landing page and its work in progress plate at three sizes, the
  sub-pages, the game's play-through). https://flndr.github.io/td/version.txt confirms it.
- **Work in progress plate** (`src/site/home/wip.tsx`, `wip.css`): under the landing page's hero; its four status
  lines are written by hand there. The README shows a still of the same component
  (`src/site/assets/rpg/wip-sign.png`, made with `scripts/wip-sign.cjs` against a served `site-out/`): take it
  again whenever the lines change. A deployment needs the owner's word each time.
- **2026-12-07, later:** the owner played the game in the browser on a phone: "Works fine so far". The plate's
  fourth light now reads "On a real phone: plays", the README's "not yet tested" paragraph is gone (what is left
  open there: frame rate late in a long run on a phone, tuning the sound by ear). Whether the owner heard the
  sound was not said.

## 2026-12-07: the owner's verdict after playing, and the skill tree redesign (preview only)

- **Published 10:3x UTC** on the owner's word: `deploy/LIVE` = `13251cd` (the plate reads "On a real phone: plays").
  The owner played on a phone: works, the sound plays.
- **The owner's findings:** the regular skill tree is too complicated to read while the game is hectic; the lanes
  should be much the same on every tower (range, damage, fire rate, and for some towers single target against
  multi target) with a specialization at the end; upgraded towers do not feel different enough; the names and
  wording of specializations and combinations must say what they do (a Missile as second weapon adds homing, and
  the tree does not make that clear); when choosing a specialization the player wants to see the picture of the
  resulting tower. "First, let's focus on the skill tree." "Do not implement that, just make previews."
- **The lead's proposal, as an artifact** ("Tower RPG – skill tree redesign (preview)", slug
  `c0c57270-a3c3-4bbb-b28a-a6771bc9dde5`, https://claude.ai/artifact/QoePp1tVnB4SA7kK39P97z; a tappable mock of
  the tower screen plus the content for all six weapons). NOTHING OF IT IS IMPLEMENTED; wait for the owner's go.
  - Three lanes on every tower, same place and colour: Speed (fire rate), Power (damage), Reach (range), five
    one-point steps each, plus one lane for the weapon's own trick (Gunner Crit, Cannon Blast, Missile Salvo,
    Railgun Pierce, Arc Jumps, Beam Spill).
  - The lane you fill opens the form at level 12 (3 points), shown as the tower's picture: Speed = the crowd form,
    Power = the armour form, Reach = the boss form. Gunner: Gatling / Autocannon / Sniper. Cannon: Cluster /
    Heavy Artillery / Siege. Missile: Swarm / Cruise / Seeker. Railgun: Hypervelocity / Mass Driver / Multi-Rail.
    Arc: Chain Lightning / High Voltage / Arc Network. Beam: Sweeping / Pulsed / Focused.
  - After the form: three upgrades of that form (three ranks each, reusing today's mechanics) and steps 6 to 8 of
    every lane ("overdrive").
  - A second weapon (level 8, 2 points) adds ONE thing with one lane: Gunner = Rapid, Cannon = Explosive, Missile
    = Homing, Railgun = Piercing, Arc = Charged, Beam = Lock-on; a pairing is named "<addition> <what the weapon
    fires>" (Homing Rounds, Explosive Slugs). Synergy at level 20: two per pairing, one for crowds, one for a
    single big enemy (the Gunner's ten are worded in the preview).
  - Budget: 54 points of things for 40 levels. 353 skills become 162; one screen instead of three trees.
  - Asked of the owner: four lanes or three; the lane decides the form; one addition per second weapon; anything
    missing (for example something the player triggers in the fight).

## 2026-12-07, afternoon: the lanes game balanced and published as a preview

- **Done.** All six weapons are on lanes, forms and one addition; the Build screen, the panel's four lane buttons
  and the design book follow. Balanced with the bots: lanes Speed +10%, Power +14%, Reach +4% a step; the run's
  middle eased (`DIFFICULTY`); every step of a pairing's lane and of a synergy's bar also adds 5% damage
  (`src/rpg/data/pairstep.ts`), because a second weapon costs one and a half lanes; about twenty synergies lifted
  or trimmed; the Arc's Rebound corrected. Numbers and reasons: `TOWER_RPG_LANES.md` (Numbers) and
  `TOWER_RPG_BALANCE.md` section 6.
- **A new instrument:** `scripts/rpg-ratio.ts` (every synergy on every form against the same tower without a
  second weapon; 20 seconds). Use it before boards: boards end in steps of ten waves and hide a 30% difference.
- **Checked** from a clean clone: typecheck, 1462 tests, the whole site assembled (53 MB), the pages in a browser,
  the play-through at 390 x 590 and 360 x 520.
- **Published as artifacts** (private): the playable game, the design book (now with the form pictures) and the
  tower screens. **Not deployed:** the live site still has the old trees; it needs the owner's word.
- **Open.** Mechanics of the old second-weapon trees that nothing grants (25; the lint lists them) are still in
  the data and the code. A few crowd synergies are weak right after they are bought (level 20 to 28). Pure boss
  killers without area damage (Focused Laser with Power first, Thermal Execution) cannot hold a lane alone: by
  design, but a new player can walk into it. The Seeker Battery's boss damage is far above the other boss forms.
  The hardware render of the second weapons stopped when the machine restarted (about 100 sets to go).

## 2026-12-07, later: placing a tower by drag and drop

The owner found placing odd (tap a weapon, a ghost appears on a pad chosen for you, tap a pad, tap it again or
press Place, then Done). Now a weapon is dragged off the tray onto the board (`src/rpg/game/board.tsx`: beginDrag,
moveDrag, dropDrag; the tray's buttons in `dock.tsx`): the tower follows the pointer, shown 52 px above a finger,
takes the nearest free pad within 1.3 tiles, and stands where the pointer lets go; letting go over the tray puts
it back. The tap way stays. Checked by touch and by mouse at 390 x 590 and 360 x 520. Not yet tried on a real
phone: how the lift and the snapping feel under a thumb is the owner's call.

## 2026-12-07, 13:52 UTC: published

On the owner's word the site was published from commit `a388c10` (`deploy/LIVE`): the game with lanes, forms and
one addition and with drag and drop, the design book with the form pictures, the new landing page. Checked from a
clean clone before (typecheck, 1462 tests, the assembled site, the pages and a drag in the site's own game build)
and on the live addresses after. Every later deployment needs the owner's word again.

## 2026-12-07, 14:04 UTC: the game is called BFGs

The owner named the game **BFGs** ("big f***ing guns", the shooter slang that goes back to Doom's BFG) and asked
for the earlier games to come off the landing page. The name is on the title screen, the page titles, the design
book, the site's menu, the landing page (a wordmark with a small s and the line "big f***ing guns" under it), the
head tags, the manifest, the not-found page and the README. "Tower RPG" stays the working title in the design
documents. The earlier games keep their name, Age of Defense, and their addresses, and are still built and served,
but the landing page, the menu and the not-found page no longer show or link them (their own pages still list
each other). The site's icons still come from `play/icons/`: if the earlier games are ever taken off the site, the
icons need a new home first. Not deployed yet: it needs the owner's word.

Later the same hour the owner dropped the s: the game is called **BFG**. The line under the name stays "big
f***ing guns" as the owner wrote it.

**The logo.** The owner sent a picture of a logo (steel letters, a gun firing above, the words on a plate). The
lead's own attempt in that style did not please the owner and is not in the repository. On the owner's word ("Use
my picture") the owner's picture itself is the logo: `src/rpg/art/logo.webp`, the one exception to the rule that
the owner's pictures do not go into the repository. It is kept on its black background with the edges faded to
black, and the pages show it with `mix-blend-mode: screen`, which makes the black see-through (a version with
stored transparency was three times as large). It is on the landing page, on the game's title screen (in place of
the six portraits and the name set in type) and at the top of the README. The plate on it spells the phrase out,
as the owner's picture has it.

## 2026-12-07, 14:31 UTC: published as BFG

On the owner's word the site was published from commit `833cfc0`: the game is called BFG and carries the owner's
logo on the landing page and the title screen, and the earlier games are off the landing page, the menu and the
not-found page (their pages are still served at their old addresses, unlinked). Checked from a clean clone before
and on the live addresses after. Every later deployment needs the owner's word again.

## 2026-12-12: elements, zoom, the enemy system, the campaign, bosses, guns on their rhythm

The owner gave two specifications (kept word for word: `BFG_ELEMENTS_OWNER_SPEC.md`,
`BFG_ENEMY_SYSTEM_OWNER_SPEC.md`), answered every open design question (`BFG_OWNER_DECISIONS.md`) and then said
"build all that". Everything below is built and committed; at the time of writing nothing of it was on the live site (it served
`d2b2222`; going live needs the owner's "Publish" every time).

**Standing rules from the owner (new):**
- **No balance passes unless the owner asks.** "Don't do balance passes all the time. I didn't tell you to do
  that." Agents build to written numbers; tests prove rules, not strength; nobody tunes in loops. The element
  numbers are as the stopped balance pass left them; the enemies', waves' and guns' numbers are the design's.
- Ask the owner real design questions in one go (the question dialog), with a recommendation; otherwise decide.

**What exists now, and where to read about it:**
- **Elements** (`next/ELEMENTS_BUILD.md`, review in `next/ELEMENTS_REVIEW.md`): eight elements, each a tree of a
  root and three branches of five steps; from level 14 after the form; 14 element points of their own; change
  between waves only. Core in `src/rpg/sim/elements/core/`, data in `src/rpg/data/elements/`, screens in
  `src/rpg/ui/element.tsx`, board effects in `src/rpg/view/elements.ts`. Renamed old upgrades: `next/RENAMES.md`.
- **Enemies, modifiers, tiers, bosses, the campaign** (`next/ENEMIES_BUILD.md`: the brief, the settled numbers
  and the guides): 13 archetypes, 4 kinds of offspring, 8 modifiers, 3 tiers, 6 bosses; the framework in
  `src/rpg/sim/enemies/core/`, data in `src/rpg/data/enemies/`; the wave generator in `src/rpg/sim/waves/` (100
  designed waves, then endless); nine targeting modes; armour in reference hits (0 / 1 / 4 / 8, a hit keeps a
  quarter), shields back after 1 s, one repair cap, cloak, protection that never covers a boss, the spawning rules.
- **Guns** (`next/ENEMIES_BUILD.md`, "The six guns" and "How to convert a gun"): a rhythm band per gun that nothing
  breaks (`src/rpg/model/band.ts`); fire rate beyond the band becomes damage per shot; the Speed lane on the slow
  guns is half rate, half damage; the Gunner as second weapon gives salvos on a slow gun; armour ignored, shield
  multiplier, wind-up as stats.
- **Screens and board**: wave bar and panel, enemy card and details, targeting picker, boss line, the wave-100 win
  card and endless (`src/rpg/game/waves.tsx`, `enemy.tsx`, `target.tsx`, `hud.tsx`, `overlays.tsx`); enemy looks
  in `src/rpg/view/enemies.ts`; **zoom** on the board (pinch, pan, double-tap; camera in `src/rpg/view/view.ts`).
- **Art**: every enemy and boss is baked (`art/rpg/world/`, README "Round 4"; bosses as a body with state
  overlays, 5 to 22 MB each when loaded; one boss in memory at a time).
- **Book and site**: the book has real chapters for all of it and a closing chapter "Still open"; the site holds
  only the landing page, the game, the book and the 404 page; the app icons are the logo's letters.
- **Plan page for the owner** (artifact "BFG next update plan"): the design as it was decided, with the answers.

**Open, known:**
- Nothing is tuned. One test bot wins the campaign and loses around wave 160 to 175 in endless; first leak on
  wave 7. The owner's table of guns against enemies is a target that has not been measured. The Seeker Battery's
  direct damage is about eight times the plain launcher's by the design's numbers.
- Not tried on a real iPhone: zoom gestures (simulated touches only), effects speed (a "Reduced effects" switch is
  on the pause card), boss fights, the win card.
- `fight.ts` was edited in place, not split as the engine design wanted. The old champion walker atlas is still
  baked though nothing draws it. About two dozen old weapon mechanics that nothing grants are still in the data.
- No reveal for cloaked enemies exists (the specification has none); the owner asked how to uncloak them.

## 2026-12-12, 23:40 UTC: published

On the owner's word ("Yes publish") the site was published from commit `d97fefb` (`deploy/LIVE`, deploy commit
`9dc465b`, run 49040492522 green): the eight elements, the enemy system with its 100 waves and six bosses, the guns
on their rhythm, zoom, the site without the earlier games' pages, the icons from the logo.

Checked before, on that commit in a clean clone with the workflow's own steps (install from the lockfile, typecheck,
2155 tests, site assembled); in the game's test build the play, drag, zoom, element and enemy screen checks at
390x590 and 360x520; the assembled site (landing page at three widths, game, book, removed pages answer "not
found"). Checked after, on the live host: the same site check, the game placing towers by touch and fighting.

Still true: nothing is balanced (no balance passes unless the owner asks), not tried on a real iPhone. A small
finding left alone: the chips in the Build row ("Armour", "Gunner" ...) are 10.5 px text.

## 2026-12-13: the balancing framework, two defects it found, and the Plasma preview

**What the owner asked.** A brief from the owner's other agent (`concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md`): a
reusable balancing and simulation framework on the game's own engine, with no fixed balance values. And, the same
day: "we can add a plasma gun or not. Make me an artifact how this will look like. Also including the variations."

**Standing rules that held.** No balance passes: nothing was tuned. The framework measures; findings go to the
owner. The live site was not touched (it serves `d97fefb`); going live needs the owner's "Publish" every time.

### The framework (overview: `concept/docs/BALANCE_LAB.md`; guides: `concept/docs/balance/`)

Built in three waves by thirteen agents to the lead's brief `concept/docs/next/BALANCE_BUILD.md`: telemetry inside
the fight, about 5,240 numbers reachable as versioned configurations, scenarios and a runner with a cache and
parallel batches, statistics, eight player policies, the benchmarks (guns and elements against enemies; equal
investment, forms, keystones; support and synergy; waves, full games, threat, economy), 24 findings rules, reports
(a summary page, the full report, CSV, JSON), a regression suite of 66 scenarios with baselines, a stress benchmark,
and the Balance Lab page. One command: `bun scripts/balance.ts`.

The three rules of the build: no game number changes; one combat engine (every run is the game's fight); the same
scenario, configuration and seed give the same result to the bit. Reference outputs of the game made before the work
stayed identical through every engine and data edit of the framework (hooks that change nothing, literals moved into
tunable objects with the same values).

### Two defects the measurements found, both fixed with tests (commit 2084ac1)

- **A Beam on Strongest, its default mode, never built focus.** Its own damage made the equal enemy beside its target
  the "stronger" one, so it switched four times a second and focus reset each time (two equal standing enemies: 58
  switches in 20 s, 2,327 damage a second instead of 11,117). The owner's enemy specification, section 7: "Target
  switching should account for attack charge-up, projectile travel time and sustained-focus mechanics." Now a tower
  that builds focus or Lock keeps a valid target: on Strongest only an enemy stronger than the target at full
  strength takes over; on Shielded it is kept while its shield is up.
- **Element build-up was divided by the fire rate bought, not the rate fired.** A gun above its rhythm band (a Gatling:
  30 shots a second fired) built 30 a second where every text says 40.

Both change outcomes for Beams on Strongest or Shielded and for element towers above their band; nothing else moved.
They are in the repository, not on the live site.

### What was measured (production numbers, the fixed engine; facts, not advice)

- **Full games:** 40 of 40 won (eight policies, five seeds). Lowest gate 54.3.
- **Waves:** 91 of 100 waves held by every board with nothing escaping. All gate lost falls on boss waves (wave 70
  about 20 on average, wave 40 about 19, wave 100 about 18); boss waves average about half of their threat
  eliminated, every other kind 99.8 to 100%.
- **Economy:** the economy policy ends with about 43,000 gold unspent (60% of what it earned); the specialist holds
  many towers' worth of gold from wave 65. Earliest second weapon wave 6, form wave 7, element wave 10, first element
  keystone wave 56.
- **The six guns against the owner's table** (plain and best form, levels 20 and 40; graded on the rate at which a gun
  removes threat, relative to the six guns): of 312 cells 100 meet the owner's grade, 83 are one grade off, 82 two or
  more, 47 have no verdict. A first grading on the share of threat eliminated was thrown away: where every gun
  clears the test stream every gun looks the same.
- **Forms:** 17 of 18 clearly beat their plain gun in the situation their chip names; the exception is the Missile
  Launcher's Cruise Missile, which eliminates nothing in the armour situation. The Cannon's three forms sit near the
  top everywhere. The game's default lane order hurts one form, the Beam's Focused Laser (Spread first).
- **Keystones:** 5 of 24 clearly beat their element's root alone in the intended situation, 19 show no clear
  difference (three situations are already cleared by the carrier), 9 paths are dominated by a sibling branch.
- **Support and synergy:** the largest synergy is Gravity with swarm missiles (+59 points of threat eliminated against
  a mixed group); two Frost towers interfere against fast enemies (-22); Corrosion's shred removes much armour but
  moves the outcome little; no enemy was ever held longer than 6.7 s.
- **Threat:** measured costs are far from the game's for most heavy and support enemies and depend strongly on the
  defence (Bulwark: game 3.5, median of eight defences about 20, range 0.7 to 192).
- **Limits:** the game's own values exceed three of the brief's starting hypotheses (spread depth 4 against 3, spread
  share 80% against 50 to 70%, vulnerability cap +100% against +50%). Facts, not defects.

Things seen and not resolved: Frost on a Gatling measuring clearly lower than the Gatling alone in 5 of 13 columns of
the element matrix (a time-window artefact or real: not diagnosed); the Sniper measuring 22,400 damage a second
against a sheet figure of 8,229; `ELEMENTS_BUILD.md` says Fire's explosion share is 0.35 where the data has 0.2; two
sources for one number (enemy data and the wave data's archetypes: equal today); a Heavy Artillery Cannon placed
right beside the lane never fires (its dead zone) and the player is not told.

### The Plasma preview (not in the game)

A possible seventh gun, shown to the owner as an artifact: the tower and three forms (Plasma Lance, Plasma Field,
Plasma Storm) modelled in the game's art pipeline (`art/rpg/weapons/plasma.js`, `art/rpg/secondary/plasma.js`,
`art/rpg/next/preview.js`; not registered for baking), the proposal in `concept/docs/next/PLASMA_PREVIEW.md` and
`concept/docs/next/data/plasma.json`, the page's source in `src/site/preview/` (see `concept/docs/PREVIEWS.md`).
Waiting for the owner's word: "add Plasma" or "leave it". Adding it is about the work of one gun (twelve new pairings
are the biggest part) and about 2.75 hours of baking.

### Where things are

- Artifacts (private): "BFG – Plasma gun preview", "BFG – Balance Lab", "BFG – balance report" (the summary page).
- Results of the last full run: `balance/out/` (not in git); a summary in `balance/history/`; baselines in
  `balance/baselines/`.
- After any change to the game: `bun scripts/balance.ts regress`; when the change was intended,
  `regress --update --reason="..."`.

## 2026-12-13, 02:40 UTC: published

On the owner's word ("publish the current version of the game") the site was published from commit `4779cfa`
(`deploy/LIVE`, deploy commit `39ea477`, run 49073244017 green). New on the live site against the last publish: a
Beam on Strongest keeps its target while it builds focus; element build-up follows the rate a gun really fires at.
Checked before on that commit in a clean clone (typecheck, 2379 tests, the site build, the reference outputs, the
regression suite; in the game's test build the play, drag, zoom, element and enemy screen checks at 390x590 and
360x520; the assembled site) and after on the live host (the same site check; the game placing towers by touch).

The owner's orders of the same hour, in work: the Balance Lab, the balance report and the Plasma preview into the
source and onto the landing page; Plasma added to the game (`concept/docs/next/PLASMA_BUILD.md`); and a rework of the
in-fight tower interface (no points button in the corner, an indicator on each tower, points spent in the tower's
own sheet, targeting and training rethought), first as proposals for the owner to try.

## 2026-12-13: Plasma, the seventh gun; the workshop pages; the tower interface proposals

**What the owner asked**, in one message after the Plasma preview: "Put the balance lab and the plasma review from
artifact into our source code. Could we also add this to the landing page so you can reuse it later? While you are
working on that, publish the current version of the game. Then add the plasma, and after that we might react on the
balance lab findings." And, while that was in work, a rework of the tower interface in a fight, as proposals first
(their words are quoted in `concept/docs/next/TOWER_UI.md`).

**Standing rules that held.** No balance passes: Plasma's numbers went in as the proposal wrote them and nothing
was tuned afterwards. The live site was not touched after the publish of `4779cfa`.

### Plasma (brief: `concept/docs/next/PLASMA_BUILD.md`)

Built by eight agents to the lead's brief: the gun, its twelve pairings in two halves, the screens, the effects and
sounds, the art, the book, the balancing framework.

- **The gun.** Id `plasma`; glow rose-pink `#ff3a8c`. A plain gun (240 damage, 1.6 shots a second, 2.5 times damage
  to shields) and three forms: Plasma Lance (path `heavy`, keystone `lance`), Plasma Field (`containment`, `field`),
  Plasma Storm (`flurry`, `storm`). New status **Disrupted**: a shield Plasma breaks cannot regrow for 2 s, bosses
  included (`EnemyView.disrupted`, status bit `ST_DISRUPTED`). Its default targeting is Shielded, as the proposal has
  it. Data `src/rpg/data/weapons/plasma.ts`, fight code `src/rpg/sim/mechanics/plasma/`, 48 tests in
  `tests/rpg_sim_plasma.test.ts`.
- **Pairings: 42 now** (7 x 6). Six with Plasma first (Rapid, Explosive, Homing, Piercing, Charged and Lock-on
  Plasma) and six with Plasma second (Plasma Rounds, Shells, Missiles, Slugs, Bolts and Plasma Beam), each with its
  lane of five and two synergies.
- **Decisions the lead took** (the owner may overrule any): seven dock buttons in one row; the shield role shared
  with the Arc, no Arc number changed; the strongest field of each tower counts on an enemy, from at most two towers;
  "Lance" stands; Plasma's texts say "shot", never "bolt" or "overcharged"; the later candidate "Field" was renamed
  "Barrier" because Plasma Field took the word.
- **A lent field is never automatic.** The first design had every hit of a Plasma pairing leave a field, which would
  have counted damage twice. Ruling: one helper, `lendField` in `src/rpg/sim/mechanics/plasma/shared.ts`, called only
  by a pairing's own mechanic.
- **Nothing else moved.** The reference outputs of the six older guns are identical line for line before and after.
  Two things had to be fixed for that: the old bots took their second weapon from the list of all guns, so a seventh
  gun changed their games (they now keep an explicit list of six, `BOT_WEAPONS` in `scripts/rpg-bots.ts`); and the
  fight's state hash depended on the order in which tags were registered (it now hashes tag ids).
- **Art: everything Plasma needs is baked** (about 3.1 hours of baking): 4 heads on the board, 48 hardware sets (the
  six second weapons on each Plasma head, Plasma on the 24 older heads) and 52 portrait layers; 25.75 MB added, the
  manifest now holds 28 heads, 78 hardware sets and 85 portrait layers. Heads are keyed by PATHS id (`heavy`,
  `containment`, `flurry`), not by keystone id; the first bakes under `lance`, `field`, `storm` were redone under
  the right keys (byte-identical). The fingerprints of all 145 older art entries are unchanged. The older guns'
  backlog among themselves is as it was: 90 of their 120 hardware sets are still not baked (about 5.3 hours), so
  such a tower draws its head without the second weapon's hardware. See `art/rpg/README.md`.

### What the measurements say about Plasma (facts, not advice; nothing tuned)

Every benchmark was rerun on the game with seven guns: 18 benchmarks, 129,335 runs, engine `b62be33338cc6cb5`.

- **Full games:** 40 of 40 won. Lowest gate 54.3 (the swarm policy). Wave 70 stays the closest call (19.3 gate lost
  on average).
- **The owner's table**, now 364 cells: 123 meet the grade, 99 miss by one, 101 by two or more, 41 have no verdict.
- **Plasma is weak on the proposal's numbers.** The plain gun at level 20 meets 2 of its 13 cells. The Plasma Lance
  shows no clear gain over the plain gun in its intended situation and eliminates nothing in the shield and boss
  situations. The plain gun and the Lance sit below comparable builds in every scenario compared. Plasma Field and
  Plasma Storm clear crowds and columns and do nothing against armour, shields and bosses. A lone Plasma on its
  default Shielded targeting killed 0 of 28 Sentinels (on First: 4). In a team, Disrupted's breaking hit landed on 13
  of 800 Sentinels.
- **Findings:** 149 (49 serious, 79 to look at, 21 notes); 30 mention Plasma, 10 of them serious.

These wait for the owner's word ("after that we might react on the balance lab findings").

### The regression references: remade on the owner's word

At first `regress` failed 3 of 66 scenarios and `stress` 2 of 11, and eleven new Plasma scenarios had no
reference. Remaking references was refused to the agent by the permission system, so the lead did not do it either
and asked the owner. The owner's word, 13 December 2026: "Do the fixes, remake the regression and stress
references." Done the same hour:

- The eleven Plasma scenarios joined the suite (`SUITE` in `src/rpg/balance/regress/suite.ts`: 77 scenarios).
- Of the 66 older references, 63 kept every end state and every figure. `rg-base-armour` and
  `rg-el-armour-corrosion` kept every figure and changed only their end-state hash (the hash now covers tag ids).
  `rg-game-generalist` changed because the generalist policy now also plays Plasma. In the stress suite
  `st-late-waves` changed its hash only, `st-long-game` for the generalist's reason.
- `regress`: PASS, 77 scenarios, 3,141 checks. `stress`: PASS, 11 scenarios. `tests/balance_regress.test.ts` passes.
- One finding on the way: in `rg-syn-railgun-plasma` (Plasma Slugs) the limit of eight zones a tower drops six of
  the pairing's fields. The suite refuses a reference for a scenario that drops effects unless the entry says so;
  the entry now says so and the count is guarded as a figure. Whether a Railgun with Plasma should lose fields to
  that limit is a game question for the owner.

### The workshop pages (in the source, not live)

`scripts/site-assemble.ts --build` now also builds the Balance Lab to `lab/`, the latest balance summary to
`lab/report/` (from the tracked snapshot `balance/published/summary.html`; refresh it with
`bun scripts/balance.ts report --summary`, then `bun scripts/balance-publish.ts`), and the Plasma preview to
`preview/plasma/` (source `src/site/preview/`, guide `concept/docs/PREVIEWS.md`). The landing page has a
"Workshop" section and a menu group for them. The snapshot was remade from the seven-gun run.

### The tower interface: three proposals, waiting for the owner's pick

A designer agent measured today's fight screen (6 of a selected tower's 11 buttons are off screen; the mark for
unspent points is a dot under 4 px wide; giving a tower its form takes 5 taps and a scroll with the fight stopped)
and built three working mock-ups: A, the dock turns into the tower's card and the skills open above it; B, a tag
at the tower; C, a full page for the tower. All three drop the corner points button and put a `+N` tab on each
tower. Recommendation: A, with B's placing by tap. Notes: `concept/docs/next/TOWER_UI.md`; the page's source:
`concept/docs/next/tower-ui/`. Four decisions are with the owner (direction; a one-tap "next step" button; whether
the fight goes on while spending; placing at once with Undo). Nothing is built before the pick.

### Checks

The commit `615a86c` in a clean clone with its own install: typecheck clean; 2,505 tests pass, 4 skipped, 1 fails
(the regression references, above); the site builds (59.3 MB with the three workshop pages); the reference outputs
identical; in the game's test build the play, drag, zoom, element and enemy screen checks pass at 390 x 590 and
360 x 520; the assembled site passes its check (landing page at three widths, the game placing a tower by touch,
the book, the three workshop pages at 390 and 360 px, the removed pages answering "not found").

### Where things are

- Artifacts (private): "BFG – playable (early)" has Plasma; "BFG – balance report" and "BFG – Balance Lab" show the
  seven-gun run; "BFG – Plasma gun preview"; "BFG – tower interface proposals".
- Not tried on a real iPhone.
- Seen and not resolved: Crowd targeting is not offered on Plasma though Field and Storm are area forms; the limit
  of eight zones a tower drops some pairing fields; the Balance Lab opened as a file cannot start its worker (over
  http it works).

## 2026-12-13: the tower interface rebuilt (direction A), the references remade

**What the owner said.** On the proposals: "I like your interface proposals and I would like to go with your
recommendations." Later the same day: "Do the fixes, remake the regression and stress references."

### What was built (brief: `concept/docs/next/TOWER_UI_BUILD.md`; design: `concept/docs/next/TOWER_UI.md`)

Six agents, each on its own files, each publishing the names the others call before building ("What the others
read" in the brief); a seventh ported the browser checks, an eighth brought the landing page up to it.

- **The card** (`src/rpg/game/card.tsx`, `target.tsx`, `needs.ts`, `store.ts`). A tap on a tower turns the dock into
  its card at the dock's own height, so the board never moves: picture, name, level, damage a second, firing or
  waiting, Next, close; under it six buttons always in the same places: Skills, Train +1 (repeats while held), Max,
  Aim, Move, Sell. Aim shows the weapon's three usual modes and "All nine" with a switch to set every tower of that
  weapon; a new tower starts on the mode picked last for its weapon.
- **The skills drawer** (`src/rpg/ui/skills.tsx`, `hold.ts`, `src/rpg/game/screens.tsx`). Above the card, 280 px,
  never scrolling, the fight goes on: Lanes, Form, 2nd weapon, Element and More. It opens on what is ready and
  stays open from tower to tower. The old full-screen Build screen is gone; the tower's full page (every stat, the
  damage meter, Copy build, Start over, changing an element) is behind More.
- **The marks on towers** (`src/rpg/view/marks.ts`, `view.ts`). A level pill with an 11 px number, a gold tab "+N"
  for points with a star when a form, second weapon or synergy can be paid, a tab in the element's colour for
  element points, a dashed gem for "element ready". No points button, no total. On small tiles the stack shrinks
  to fit one row. The board lifts so that a tower under the drawer shows above it. On tall phones half a tile of
  margin at the sides keeps the outer columns whole (tiles 39 px to 35 px at 390 x 760).
- **Placing** (`src/rpg/game/board.tsx`, `tray.tsx`). Seven weapons in one row. A tap puts a weapon in the hand; a
  tap on a lit pad places at once, with Undo for 5 seconds; the weapon stays in the hand. A drag shows the lane it
  would cover lit in gold, a label "Weapon, price, reaches N lane tiles", and a zone over the tray to cancel. A
  move acts at once, with Undo.
- **The fight's side** (`src/rpg/sim/fight.ts`, `contract.ts`, `rules.ts`: `TAKE_BACK`). `takeBack` and
  `takeBackQuote` (the last placing or move, while it is the last thing bought and at most 15 seconds of fight time
  have passed: everything paid comes back, the price steps back); `trainAll` and `trainAllQuote` ('each': one
  level on every tower, lowest first; 'gold': the lowest tower again and again while the gold lasts). 18 tests.
  The reference outputs are identical; nothing else moved.
- **The top bar** (`src/rpg/game/hud.tsx`, `msg.tsx`, `overlays.tsx`). The gold is a button; its sheet trains every
  tower in the two ways, with the sums shown first. One message line under the top bar. The setting "While you
  spend points" defaults to "The fight goes on", also for players who never touched the old switch.

### The lead's rulings (the owner may overrule any)

- The usual aim modes for Plasma are Shielded, First, Strongest: the fight offers Crowd only to the Cannon, the
  Missile Launcher and the Arc, and no fight rule was changed. In the grid of nine, Crowd stays visible but dimmed
  for the others.
- Taking back: the last tower placed or moved, while nothing else was bought since.
- "Train every tower one level" trains as many as the gold pays, lowest first, and says "9 of 29 towers".
- A routine level-up says nothing any more: the tab on the tower pops. Refusals, placed and moved with Undo, the
  first-time hints, wave and boss news still speak.
- "More" is a fifth tab. An element's keystone keeps its look-first step.
- No preview while a finger slides over the board with a weapon in the hand.

### Kept in the repository this time

- The browser checks: `scripts/checks/` (play, drag, zoom, elements, enemies, the published build, the site's
  game; `run.sh`; a guide). They drive the game with real touch events at 390 x 590, 360 x 520 and 390 x 760.
- The proposals page's source: `concept/docs/next/tower-ui/`.

### Checks of the interface commit

The commit `0de62db` in a clean clone with its own install: typecheck clean; 2,540 tests pass, 4 skipped, none
fail; the site builds; the reference outputs identical; `regress` 77 of 77 and `stress` 11 of 11; the browser
checks of `scripts/checks/` 21 of 21 (seven checks at 390 x 590, 360 x 520 and 390 x 760); the site's other pages
clean. On the playable artifact since 18:55 UTC. Not on the live site: that waits for the owner's "Publish".

Faults the checks and the lead's own look found on the way, all fixed: a tower's tab covering the level of the
tower above on small tiles; the marks' glow darkening towers beside the board; a label cut with an ellipsis in the
drawer; a refusal wiped from the message line by a hint; Undo beside words that were not about it; the Undo button
lying over the board's top rows while a weapon is in the hand (it now sits in the dock beside Done); and the
card's Skills button keeping an old count after a level-up. That last one has a rule for all interface code: a
component that shows the fight's data must read `rev.value` itself, because a component that reads any other
signal is not redrawn by its parent when its props are the same object.

Not tried on a real iPhone.

## 2026-12-13: towers rendered on the device (prototype), and the bake stopped

The owner asked for a prototype that stops baking tower pictures ahead of time: the first time a combination is
needed, the device renders it with three.js from the models in `art/rpg/` into the same kind of pictures the
game uses (16 facings, shadows, the portrait), keeps them and reuses them. The Gunner only, behind a switch,
baked stays the default and the fallback. Guide: `concept/docs/LIVE_TOWERS.md`; brief:
`concept/docs/next/LIVE_TOWERS_BUILD.md`; code: `src/rpg/live/`. Later the same day the owner said "Why are you
still baking art? Just give me the three js Version!": the bake was stopped (77 of 117 older-gun pieces baked;
do not restart it unless the owner asks) and a trial build with the switch on went to the playable artifact.

What is where:

- The game's setting "Tower pictures" (`Settings.towers`, baked by default). With it off the game loads no byte
  of three.js. A trial build (`VITE_LIVE_DEFAULT=device`) has it on from the start, says how long each tower
  took ("Gunner: drawn on this device in 3 s.") and waits four minutes instead of twenty seconds.
- The comparison page (`bun run build:livetowers`, `live-towers.html`): side by side, measured on the device,
  16 / 32 / 64 facings and any angle, the download count, what happens when the device cannot render, where the
  look differs (`scripts/live-look.ts` writes `look.json` and its pictures), and "Copy my results".
- An artifact version holds at most 512 files. The playable artifact has 510 with the renderer's 19 files, so
  the trial build is made with the art manifest of the last published build (`0de62db`); a build with every
  baked piece of today does not fit beside the renderer.

**The first trial drew nothing on the owner's iPhone.** The kit's renderer added up its light passes in 32-bit
float pictures, the device check demanded them, and iPhones cannot draw into them: everything fell back to the
baked pictures, as designed, and the owner saw an empty "Made here". Fixed the same evening: `art/kit/engine.js`
asks the context once and works in 16-bit float pictures where 32-bit is missing (see the guide's "iPhones"
section). Checked here by switching the extensions off in Chromium: all pictures made, under 0.2% of drawn pixels
differ visibly from the 32-bit run, and the 32-bit run is identical pixel for pixel to before the change, so the
baked art is unaffected. The game flow under the same restriction: "Gunner: drawn on this device in 24 s"
(software rendering), no errors. The lesson: a check that says "this device cannot" must be tried against the
devices the owner uses before it ships, and the page must say its reason where the picture is missing (it now
does, inside every empty "Made here" box).

What was measured here, none of it on a phone: the code adds 237 kB once as GitHub Pages sends it and each
Gunner combination saves 360 to 930 kB of pictures; 24 late board sets are 153 MB of decoded pictures against a
96 MB memory limit of the store (a guess); at the phone's tile a device-made Gunner differs from the baked one in
fine detail only (edges about three times wider, because it is drawn at the board's size), which scaling the
detail pass by the size would mostly remove at no cost (not built: `LiveQuality.detail` is on or off).

The real artifact viewer was checked with the viewer check of this session: the artifact's frame has an origin of
its own, so the renderer's separate files, the worker and IndexedDB work there. That check has no WebGL.

Verified from a clean clone at `2cf8ab4` (the prototype with the switch off, before the iPhone fix): typecheck
clean, 2,619 tests pass, the site builds, the reference outputs identical, regression 77 of 77, stress 11 of 11,
browser checks 21 of 21, the site's other pages clean. The iPhone fix (`8ac6cfc`) and what followed touch the
renderer, the device check and the comparison page only; a deploy needs its exact commit verified again.

Open with the owner: whether to convert the other six guns (their model code is already in the renderer's
chunks; the trial's scope is one constant), then the enemies and bosses; and whether the verified build goes to
the live site. Nothing of this was seen on a real iPhone by the lead.

## 2026-12-13 and 14: from pictures to live 3D, and the stop

After the device-picture prototype worked on the owner's iPhone (15.5 s for one Gunner set) the owner asked why
it was so slow, then "Why are you talking about images at all?" and "why do we need sprites then?". Answer: we
do not; every sprite is a picture of a 3D model we own. A plain three.js scene with the real towers ran at 58
frames a second on the phone ("Super smooth. This is how I want my game to be. Sharpness only needed when zooming
in"). The owner chose the whole fight as one 3D scene with a camera to move and a first-person seat on a tower,
and corrected the first-person preview: "the tower should aim directly at enemies. Projectiles should come
straight out of the gun and not in weird angles", "I want straight bullets from the barrel also in birds eye
view". A phone page with the game's own late fight (24 towers, 490 enemies drawn) ran at 49 frames a second. The
rebuild's first step was started with seven agents; minutes later the owner stopped everything: "I'm not sure if
I'm going to continue making this a 3D game."

Where it stands, what is left, the loose ends and how to pick it up again: `concept/docs/next/WORLD3D_STATUS.md`.
The plan and briefs: `WORLD3D_PLAN.md`, `WORLD3D_PHASE0.md`, `WORLD3D_PHASE1.md`, `LIVE3D_BUILD.md` beside it.

Lessons for whoever leads next:

- The owner's first brief asked for pictures made on the device; the lead followed it literally through a
  prototype, a comparison page and a speed-up before the owner's own questions showed that live 3D was the
  better answer. When the owner asks "could this be done better?", answer the question behind it before
  building further on the first idea.
- A preview is shown to the owner only after the lead has looked at it with the owner's eyes: the first
  first-person preview had level barrels shooting downwards at an angle, which a single look from the seat would
  have shown. The page now measures its own aiming.
- A check that says "this device cannot" (the 32-bit float test) must be tried against the owner's device kind
  before it ships; iPhones draw into 16-bit float pictures only.
- Do not publish a game build from the tree as it stands: a stopped agent's half-built setting pulls three.js
  into the main file (see the status document's loose ends).

## 2026-12-14: back to 2D ("a 2D game that runs and looks better"), the tidy-up, the PixiJS phone test, the bake on the owner's machine

The owner asked whether PixiJS is a better engine than the game's own drawing code. It is (batched drawing on the
graphics chip, real additive light, tints, particles, maintained by a team); the lead said so, and that nobody
had measured today's drawing on the owner's phone in a late wave. The owner: "I want a 2D game that runs and
looks better." The 3D rebuild stays stopped (`concept/docs/next/WORLD3D_STATUS.md`).

Done that day:

- **The game's code is the 2D game again.** The experiments' two settings and all that hung on them are gone
  (the half-built "Towers: Live 3D", the device-picture prototype with `src/rpg/live/render`, `keep`, `page`,
  its tests, `art/kit/engine-quick.js`). A plain build is byte for byte a build of `0de62db` with the Take
  button fix and the tower pictures baked since. The 3D pages and building blocks (`src/rpg/live3d`,
  `src/rpg/fight3d`, `src/rpg/live/scene`, `field`, `crowd`) stay in the repository, unused by the game.
- **Verified from a clean clone at `8b55f20`:** typecheck clean, 2,588 tests pass and none fail, the site
  builds, the reference outputs identical, regression 77 of 77, stress 11 of 11, browser checks 21 of 21, the
  site's other pages clean. Not on the live site: that waits for the owner's word, as always.
- **A phone test of PixiJS against today's drawing** (`src/rpg/pixi/spike/`, `bun run build:pixispike`,
  published to the owner as "BFG – today's drawing against PixiJS (phone test)"): the game's own late fight
  drawn both ways from the same pictures, richer effects, barrels turned onto the target, ten measured runs,
  "Copy the numbers". In software rendering here the drawing's own JavaScript fell from 22 to 32 ms a frame to
  3 to 6 ms and 1,200 to 2,000 canvas calls became 9 or 10 draw calls; the graphics chip's share only the phone
  can show, and the PixiJS drawing leaves out the tower marks, element effects and damage numbers.
- **The plan for the move:** `concept/docs/next/PIXI_PLAN.md` (brief of the first step: `PIXI_BUILD.md`). It
  starts only after the phone's numbers or on the owner's word.
- **The bake runs anywhere.** The owner will bake on their own strong machine ("Once we are ready, you tell me,
  and then I will fetch the repo in that machine and run the baking commands"): `bun run bake:check`,
  `bake:plan`, `bake:trial`, `bake:compare`, `bake`; a pool of workers, an optional graphics chip, more facings
  as options that are off by default; guide `concept/docs/BAKE_ON_YOUR_MACHINE.md`. 41 pieces are missing (the
  Missile Launcher's and the Railgun's second-weapon sets and their portraits). Do not bake in the cloud
  container.

Two findings worth keeping: with baked pictures a barrel can be turned onto its target by turning the nearest of
the 16 pictures by the rest of the angle in the ground plane, which costs no download (32 facings would add 50
to 65 MB); and part of any speed-up may come simply from drawing at 2 device pixels instead of 3, which today's
drawing can already do (`maxDpr`), so the two are measured apart.

## 2026-12-14, 21:35 UTC: published; the phone's numbers; "Richer was very cool. I want this"

- **Published on the owner's word ("Yeah publish").** `deploy/LIVE` names `8b55f20` (deploy commit `329e12a`,
  run 49398093306 green: build and deploy). That commit had been verified from a clean clone (typecheck, 2,588
  tests, the site assembled, the reference outputs identical, regression 77 of 77, stress 11 of 11, 21 browser
  checks, the site's pages). After the run the same checks passed on the live host,
  https://flndr.github.io/td/: `version.txt` names the commit; the game under `rpg/` played by touch at
  390 x 590, 360 x 520 and 390 x 760 (a weapon dragged onto the board, a tap that places, the tower's card, a
  wave; no errors, no failed requests, no other host); the landing page on a phone, a small phone and a wide
  screen; the book, the Balance Lab, its report and the Plasma preview. New on the live site against the last
  publish (`4779cfa`): Plasma, the seventh gun; the new tower interface; the new landing page; the readable Take
  button of an element pick.
- **The owner's phone on the PixiJS test (ten measured runs of 300 frames).** Everything ran at the screen's 60
  frames a second: today's drawing at 3 device pixels with 179 enemies 59.8, with 536 enemies 60.0 (the view's
  JavaScript 0.9 to 1.1 ms a frame); PixiJS 59.4 to 60.0 (2.5 to 3.1 ms). So the phone gains no speed from
  PixiJS and the game's drawing stays the 2D canvas view; `PIXI_PLAN.md` is not started and not recommended.
  What the numbers did show: the barrel is off its shot by 5 degrees on average and by up to 51 after a change
  of target (the head's lag), which the turned picture cures.
- **The owner on the test page's richer effects: "Richer was very cool. I want this".** They are being built
  into the game's own 2D view behind the Effects setting with three levels ("Richer" as the default, "Standard"
  and "Reduced", the last two drawing exactly as before), together with tower heads turned exactly onto their
  target and straight shots from the muzzle. Two agents (AIM2D, RICH); not yet checked, not yet on the playable
  link. The commits after `8b55f20` hold this work in progress and are not publishable until verified again.

## 2026-12-15: richer effects and aimed barrels in the game's 2D drawing

The owner's word after the phone test: "Richer was very cool. I want this". Built by two agents in `src/rpg/view/`
(the game's own 2D canvas view, not PixiJS), integrated and checked by the lead.

- **Barrels onto the shot** (`src/rpg/view/aim.ts`, `view.ts`, `events.ts`): the head is drawn as the nearest of
  its 16 pictures turned by the rest of the angle in the ground plane (the matrix P R(d) P^-1 about the head's
  pivot, P being the art's 50 degree foreshortening); the muzzles go through the same matrix; a shot fired this
  frame snaps the head onto it; straight shots fly on the line from their own muzzle (the old blend over the first
  1.1 tiles is gone); rails, bolts and beams are laid onto the barrel's line. The test handle measures it:
  `window.__game.view().aim()` (worst and mean angle between the drawn barrel and its shot, with buckets for fan
  side shots, enemies under the muzzle, and two shots in one frame at speed 3), and `.barrels('old'|'new')` or
  `?qa&barrels=16` shows the old drawing. The lead's own run in the real game with the richer effects on: worst
  0, mean 0 over 658 shots and 401 beam frames. Cost: none that can be measured. What cannot follow a barrel: the
  side shots of a fan (by design), a beam at an enemy standing under the muzzle, and at speed 3 about 1.5% of
  shots that leave in the same frame as a newer shot at another target.
- **Richer effects** (`src/rpg/view/rich.ts`, `richpics.ts`, parts of `fx.ts`, hooks in `view.ts`): a breathing glow
  on the towers' light strips taken from the art's own bright pixels, soft tower shadows, a contact shadow under
  enemies, light on the ground under muzzles and blasts, tracers with a halo (one picture per shot), blasts with a
  white flash, a shock ring and more sparks, hit flashes also in a crowd, dying enemies that fade through white
  and leave motes. Setting: `Settings.effects` has three levels, stored as `rich`, `full`, `reduced`, shown as
  "Richer" (the default, also for players who never touched the old switch), "Standard" and "Reduced" on the pause
  card; "Standard" and "Reduced" draw as before (one paused frame compared pixel for pixel).
- **Cost, honestly.** In this machine's software drawing the richer level costs 15% more canvas calls and about
  145 more pictures drawn as light a frame in the late fight; frame time rises by about 45% on a mixed board and
  doubles on a board full of firing towers (20 towers at level 40: 21 ms to 40 ms at 1x, 39 to 79 at 1.6x). A
  phone's graphics chip pays far less for this kind of work, but only the phone can say: the phone test page now
  opens on today's drawing with the richer effects and measures "Today at 3x, standard effects" against "Today at
  3x, richer (the game's new default)", as fought and with three times the enemies. No hitch when zooming in the
  game (the long frame on the test page comes from its switch of sharpness, which the game does not do).
- **A check made honest.** `scripts/checks/zoom.cjs` failed its second double tap by chance: the game judges a
  double tap by the touches' time stamps, and the harness stamped a touch only when the busy page got round to
  it (260 ms apart on the published build already, over the 350 ms limit with slower frames). The check's double
  tap now carries its own times, as a finger's touches do.
- **A trap for the playable link, and a fault found there.** That artifact holds at most 512 files, so its build
  uses the picture list of `0de62db`. One picture (`missile/plain+arc`, with its shadow) was baked again after
  that commit with other frames. The playable link had been serving the newer two files with the older list
  since the trial files were taken away (a Missile Launcher with an Arc second weapon in its plain form was cut
  wrongly there); the older two files (kept in the staged build `p4`) are published again with this build.
  Before a publish to that artifact, compare every file's content with `list_files`, not only the build folders.
- **Verified and published (00:33 UTC).** Clean clone `snapR1` at `03f5822`: typecheck, 2,604 tests, the site
  assembled, the reference outputs identical, regression 77 of 77 (3,141 checks), stress 11 of 11, 21 browser
  checks at three sizes, the site's pages: all green. The playable link is version `1797294782-e17e` (the exact
  build smoke-tested first); the phone test page is version `1797293825-65c4` (commit `30f21db`, which changes
  only that page's labels and its opening state). The live site still serves `8b55f20` and does not have this:
  a deploy needs the owner's word.

## 2026-12-15, 00:50 UTC: the owner's phone with the richer effects

The owner's measured runs (iPhone, iOS 18.7, 375 x 812 at 3, 300 frames each): today's drawing at 3 device pixels
with **standard** effects 60.0 frames a second (frame p50/p95/slowest 17/17/23 ms; the view's JavaScript 1.0 ms,
95th percentile 2.0) and 60.0 with three times the enemies (17/17/21; 1.2 ms); with the **richer** effects 60.0
(17/17/30; 2.1 ms, 95th percentile 11) and 60.0 with three times the enemies (17/17/31; 2.5 ms, 95th percentile
12). Barrel off its shot: mean 0, most 0 over 13,318 shots. So the richer level holds the screen's rate on that
phone. The one mark against it: about one frame in twenty is heavy. Cause found by counting on the test page: the
richer layer makes its light strips and soft shadows the first time each of a tower's 16 facings is seen
(`lightsOf`, `smallShadowOf` in `src/rpg/view/richpics.ts`), with pixel read-backs and new canvases each time, and
that goes on all through a fight (3 to 40 read-backs a second for at least 45 seconds). A tune-up is in work
(pictures made once per art from one processor-side copy, a bound per frame, the count shown on the test page).

## 2026-12-15, 22:05 UTC: the richer build published

On the owner's word ("you could publish now and then again when your fix is ready") `deploy/LIVE` names `03f5822`
(deploy commit `900f3b7`, run 49658635452 green: build and deploy), the commit verified from the clean clone
`snapR1`. On the live host afterwards: `version.txt` names the commit; the game under `rpg/` played by touch at
390 x 590, 360 x 520 and 390 x 760 without errors; the landing page at three widths, the book, the Balance Lab
with its report and the Plasma preview all clean. New on the live site against `8b55f20`: the richer effects
behind the Effects setting (Richer, Standard, Reduced) and tower heads turned exactly onto their shot. The
owner's word also covers one more publish: the picture-making fix (agent WARM), once it is integrated and
verified from a clean clone.

## 2026-12-15, 23:55 UTC: the richer pictures made art by art; picture memory kept level

The fix for the heavy frames on the owner's phone (agent WARM, then the lead), commit `0cd9dcc`.

- **What was wrong.** The richer effects made a tower's light strips and soft shadows the first time each of its
  16 facings was seen (three pixel read-backs and about five new canvases a time), so the making went on all
  through a fight: on the test page 751 read-backs and 2,219 new canvases in 45 seconds, still 3 to 40 read-backs
  a second at the end.
- **What it does now** (`src/rpg/view/richpics.ts`, class `Maker`). An art (a head with its hardware in 16
  facings, a base, a shadow in 16 facings) is copied from the graphics chip to the processor once; every facing
  is made from that copy on three reused scratch canvases; the facing the board needs is made at once (at most
  3 ms of such making a frame, `NOW_MS`), the others after the frame's drawing (2 ms a frame, `AHEAD_MS`,
  `RichLayer.end()`); arts in the making hold at most 4 million pixels (`HELD_PX`). Until a picture is ready a
  tower has no glow and the plain shadow. The lead's count on the same page: 181 read-backs in all, none after
  frame 321 (about five seconds at the screen's rate), 10 scratch canvases.
- **Tower looks per size** (`src/rpg/view/towers.ts`). A level-up makes a tower ask for its look again, and the
  cache held one size per build: two towers of one build at different levels made each other's sheets again at
  every level-up. Looks are now kept per size (seven sizes from level 1 to 30) and the base is one picture per
  size.
- **The fault the lead found in review, and its fix.** Kept per size and never forgotten, the looks piled up:
  seven guns grown from level 1 to 40 held 338 MB of sheets and 14 pages of richer pictures, against 64 MB in
  the published build (`rich-lead/mem.cjs`); a phone would close the page over that in a long game. Now
  `TowerArt.prune` (called by the view every 120 frames) forgets the looks no tower draws and nothing asked for
  since the last call (the placing ghost asks every frame and stays), and the richer layer empties its pages and
  makes the living looks' pictures anew once as many looks went as live and six pages are in use
  (`RichLayer.REMAKE_PAGES`, `GONE_MIN`); a tower standing still keeps its glow picture meanwhile. The same run
  after the fix: 62 MB of sheets, 3 to 5 pages, emptied twice, no long frame at either.
- **The drawing is the same.** A paused frame of the test page under a fixed clock, published code against the
  fix: Standard 0 of 1,583,190 pixels differ; Richer 82 pixels, by one level at most (two runs of the old code
  differ in 55). Barrel off its shot: worst 0, mean 0 over 620 shots.
- **Checks by the lead.** Typecheck clean; 2,610 tests pass (6 new in `tests/rpg_view_richmaker.test.ts`: the
  maker's bounds, the looks per size and their forgetting); the 18 browser checks at three sizes pass; the game
  looked at after its towers grew through five sizes (`rich-lead/look2.png`).
- **What only the phone can say.** Software drawing pays nothing for crossing the graphics chip, so frame times
  here do not separate old and new. The test page's read-out and "Copy the numbers" now carry the counts: the
  pictures made, the pixel reads, the art copies, the pictures put off a frame, the time the making took in all
  and at most in one frame, and how often the pages were emptied.
- **Left as it is** (found by WARM, not part of this fix): the turned heads' and shadows' small pictures are kept
  off the graphics chip in Chrome; a tower's glow picture is made again each time its head settles (graphics
  chip only, no read-back); enemy contact shadows are made on demand without a bound (113 in 45 seconds).
- **Verified and published (2026-12-16, 00:20 UTC).** Clean clone `snapW1` at `0cd9dcc`: typecheck, 2,610 tests,
  the site assembled, the reference outputs identical, regression 77 of 77 (3,141 checks), stress 11 of 11, 21
  browser checks at three sizes, the site's pages: all green. On the owner's word ("you could publish now and
  then again when your fix is ready") `deploy/LIVE` names `0cd9dcc` (deploy commit `88c4de4`, run 49679876385
  green: build and deploy). On the live host afterwards: `version.txt` names the commit; the game under `rpg/`
  played by touch at 390 x 590, 360 x 520 and 390 x 760 without errors; the landing page, the book, the Balance
  Lab with its report and the Plasma preview clean. The playable link is version `1797379474-5cc0` (only its
  `index.html` differed, compared by content first; the build smoke-tested); the phone test page is version
  `1797379472-3a0f`. That was the second of the two publishes the owner's word covered: a further deploy needs a
  new word.

## 2026-12-16, 09:50 UTC: Plasma's "new weapon" marker taken out

The owner asked why Plasma's button in the weapon bar had another colour (a pink name and a pink dot): it was a
fixed "new weapon" marker from the tower interface build, shown for good. The owner: "I don't want a new weapon
marker. I want it to look like the other towers." Taken out of `src/rpg/game/tray.css` and `tray.tsx` (commit
`b986f78`); `next/TOWER_UI.md` 2.6 says so. The owner also said that this change does not need the whole test
suite, "because this takes forever": checked with the typecheck and one look at the built weapon bar (all seven
names the same colour, no dot, no errors). The lead's reading, not the owner's words: small changes to the look
get a check of their own size; the full clean-clone verification stays for publishes of larger work. The playable
link is version `1797414369-ea89`. The live site still serves `0cd9dcc` with the marker: a deploy needs the
owner's word.
- **Published (2026-12-16, 10:25 UTC)** on the owner's word ("Yes, I want you to publish this"), with the light
  check the owner agreed to instead of the full verification: clean clone `snapP1` at `b986f78`, install from the
  lockfile, typecheck, the site assembled, the assembled site's game played by touch at 390 x 590, the weapon
  bar's names read. `deploy/LIVE` names `b986f78` (deploy commit `06af041`, run 49788380804 green). On the live
  host: `version.txt` names the commit, the seven names have one colour and no dot, the game played by touch at
  390 x 590 without errors. A further deploy needs a new word.

## 2026-12-16, 13:05 UTC: the phone closed the test page; picture memory cut

The owner: during "Measure both drawings" the whole browser sometimes reloads and the measuring must be started
again. A reload of the page on a phone is the phone closing it, as good as always for memory.

- **Measured** (`rich-lead/canvmem.cjs`: every canvas remembered weakly, summed before and after a forced
  collection, 375 x 812 at 3): the published test page held about 300 MB of canvases on opening and peaked at 700
  MB (collected) to 830 MB (not yet collected) during the twelve runs; the page before the picture-making fix did
  the same. So it was at the edge all along, and "sometimes" is what that looks like.
- **Why.** (1) Every measured run made a new view with a full set of pictures and left the old set to the
  browser's collector, which Safari on a phone runs late. (2) Both drawings held their pictures at once. (3) One
  view of that late fight (24 different towers at level 40, wave 92) held 580 MB at 3 device pixels
  (`rich-lead/breakdown.cjs`): towers 358 MB, enemies 115, richer pages 47, effect sprites 29, the towers' own
  small pictures 18. Of the towers' 358 MB about 130 were stand-in pictures (drawn for the frames a look's art
  takes to load, then kept for good), and the sheets of reduced frames were about a third empty (rows as wide as
  a page: 16 equal frames 11 to a row leave a short second row). (4) Each new view loaded the art again and drew
  stand-ins for every tower meanwhile.
- **The fix** (commit `bdeab04`), in the game's own drawing:
  - a view remembers the canvases made while it is made, sized or drawn (`src/rpg/view/atlas.ts`: `Owned`,
    weak references, `canvasOwner`; set by `createBoardView`'s `draw` and `resize` and the view's constructor) and
    empties them in `destroy()`; caches shared between views make theirs outside (`Pages(size, shared)`: the tint
    pictures);
  - `Sheet` packs its cells in the rows that waste the least canvas (`bestLayout`) and empties its temporary
    canvases at once (`freeCanvas`: the halving steps, the outline's silhouette, the sheet an outline replaces);
  - `TowerArt.prune` drops the stand-ins too (every 20 frames while there are any) and empties what it drops;
  - `Images.shared(base)`: one loader for the views that follow each other (listeners in place of the single
    `onReady`; failed images asked again by the next view).
  On the test page: only the drawing on the screen holds pictures (`PixiDrawing.dropArt`, the Today view
  destroyed while Pixi shows), the read-out shows "Pictures held by this drawing: N MB", the gold button is
  "Measure the game's drawing" (four runs: standard and richer, as fought and three times the enemies), and the
  twelve runs with Pixi are a second button.
- **After.** The same view of the late fight: about 330 MB (towers 158, enemies 64). The test page's four runs
  peak at 309 MB. In the game (`rich-lead/rerun.cjs`: 14 towers at level 40, three runs in a row through the
  title): 243 MB while fighting and still 243 MB on the title until collected on the live build; about 132 MB
  while fighting and 9 MB on the title at once with the fix.
- **The pictures.** With the old packing (`?pack=wide` on the test page, `packing.wide`) a paused Standard frame
  is the published one exactly (0 of 1,583,190 pixels); Richer 78 pixels by one level (the noise of two runs).
  The tight packing changes 1,965 pixels of the Standard frame (three of them by more than 3 levels of 255) and
  83,704 of the Richer frame (1,458 by more than 3, 56 by more than 8, 15 at most): a scaled or turned picture
  picks up a trace of its neighbours in the sheet, as it did before from other neighbours. Enlarged three times
  at the worst spot, old beside new: no difference to the eye.
- **Checks.** Typecheck; 2,610 tests; the test page opened and switched Today, Pixi, Today without errors; the
  playable build smoke-tested; the 18 browser checks of the game (see the next entry for their result).
- **Still large, left for the owner.** Tower shadows are the biggest single block (131 MB of sheets before
  packing, each facing about 300 x 200 px at 3 device pixels): they could be kept at half size, but they have
  drawn edges and Standard would soften a little. The whole board could be drawn at 2 device pixels and at the
  phone's own only when zoomed in ("sharpness only needed when zooming in"): 44 per cent of the memory, and
  softer at zoom 1 on a 3x phone. Effect sprites are 110 canvases of at least 256 x 256 (29 MB) for Chrome's
  sake. None of these is done.
- Published: the phone test page, version `1797426141-726f`; the playable link, version `1797426269-41a9`. The
  live site still serves `b986f78`, with the old memory use: a deploy needs the owner's word and a verification
  of its size.
- **Verified and published to the live site (2026-12-16, 14:10 UTC)** on the owner's word ("Yes, publish it to the
  live site"). Clean clone `snapM1` at `f9d6ef8`: typecheck, 2,610 tests, the site assembled, the reference
  outputs identical, regression 77 of 77 (3,141 checks), stress 11 of 11, 21 browser checks at three sizes, the
  site's pages: all green. `deploy/LIVE` names `f9d6ef8` (deploy commit `bc3fae9`, run 49809402128 green: build
  and deploy). On the live host: `version.txt` names the commit; the game played by touch at 390 x 590, 360 x
  520 and 390 x 760 without errors; the landing page, the book, the Balance Lab with its report and the Plasma
  preview clean. A further deploy needs a new word.
- **A check made fair.** The lead's own run of the browser checks before the verification failed one step once
  ("the view marks the tapped enemy", elements at 390 x 590): the enemy the check tapped stood in a clump and the
  game opened the card of its neighbour, which is right. `scripts/checks/elements.cjs` now taps an enemy with no
  other within 0.7 tile. The verification's own three runs of that check passed.

## 2026-12-16, 14:20 UTC: the owner's phone on the memory fix; the making reworked again

**The owner's numbers** (iPhone, iOS 18.7, Brave, 375 x 812 at 3; the test page of 13:01, four runs of 300
frames; no reload this time):

| run | enemies | frames a second | frame p50/p95/slowest ms | JS drawing ms (p95) | pictures held |
|---|---|---|---|---|---|
| Today at 3x, standard | 179 | 60.0 | 17/17/22 | 1.1 (2.0) | 262 MB |
| Today at 3x, richer | 179 | 55.5 | 17/26/70 | 5.5 (22) | 297 MB |
| Today at 3x, standard | 536 | 60.0 | 17/17/20 | 1.2 (2.0) | 280 MB |
| Today at 3x, richer | 536 | 55.9 | 17/25/69 | 5.4 (24) | 298 MB |

The richer runs' making: 1,063 pictures, 123 pixel reads, 82 art pages copied from the graphics chip, 1,265 to
1,365 ms in all, 62 to 65 ms at most in one frame. Minutes into a fight (the page's "Now" block, at 2x): 60 frames
a second, slowest frame 22 ms, JS drawing 0.8 ms; 170 MB held; the making there 450 ms in all, 62 ms at most.

- **Reading.** The memory fix holds (no reload; 170 MB at 2x, under 300 MB at 3x). Standard is at the screen's
  rate. Richer in the long run is better than before the picture-making fix (0.8 ms a frame against 2.1). But
  the first five seconds of a fight with 24 towers, which is what a measured run is, fell from 60.0 to 55.5
  frames a second: the picture-making fix gathered the making there, and on the phone each copy of an art page
  from the graphics chip is a stall (the worst frame is 62 ms at 2x and at 3x alike: a cost of the crossing, not
  of the pixels). Software drawing here could not show it. In the game the same stall would come when a tower is
  placed, changes its form or grows a size.
- **The rework** (commit `1dac440`, `src/rpg/view/richpics.ts` `Maker`):
  - nothing is copied or read from a sheet page: a light art's facings are drawn from the loaded images onto a
    processor side canvas, each image reduced once first by halving as `Sheet` does (`atlas`: a browser may
    decode a large image again for every part drawn from it, so the facings are drawn from that copy);
  - a shadow's small picture is made on the graphics chip from first to last (`shade`: the frame onto a canvas of
    its own, then a fifth of it into the page): no read, so it is not cut to its content;
  - all making happens in `Maker.step`, called from `RichLayer.begin`, before the board's drawing is sent, in
    small pieces under `STEP_MS` 3; `lightOf` and `shadowOf` make nothing: what they did not find is made first
    from the next frame's start (`advance`: the asked facing drawn, masked, cut; then the rest of that art's
    facings drawn so its reduced images can go);
  - each light picture is put together with its repeated edge on the processor side and uploaded in one draw;
  - a stand-in (no images) gets no richer pictures.
- **Here** (software Chrome, the test page at 3x, 45 s): 0 copies from the graphics chip, 188 reads (all
  processor side), 769 pictures ready by frame 193 (frame 321 with the first fix); the making 1.2 s in all, of it
  0.66 s for reducing and drawing the art (Chrome decodes the images at that point, a cost Safari is expected
  not to have), worst frame 68 ms (such a decode). These times say little about the phone, as before.
- **The pictures.** Standard: 0 of 1,583,190 pixels differ from the published frame (old packing). Richer:
  81,205 differ, 753 by more than 3 levels of 255, 26 by more than 8, 14 at most: the lights come from the
  images reduced on the processor side, the shadows are no longer cut. Enlarged three times at the worst spot: no
  difference to the eye.
- **Checks.** Typecheck; 2,612 tests (the maker's rewritten: no crossing from the graphics chip, nothing made in
  the middle of a frame, the asked facing first, one piece a frame at least and the budget kept, canvases
  reused, a stand-in without pictures, a look given up and made again); barrel off its shot 0 over 722 shots;
  three runs in a row in the game (130 MB fighting, 9 MB on the title, no errors); the test page without errors.
- **Published to the phone test page only** (version `1797430569-cd53`). The playable link and the live site keep
  the first fix until the owner's phone says which is better: asked for one more "Measure the game's drawing".
  The read-out now splits the making's time (the art drawn and read / the facings / cutting and packing) and
  names the frames it took and the frame by which all was made.
- **If the phone says no better:** the next step is to take the making off the main thread (a worker with its own
  canvas), or to have the bake write the light pictures (the owner's machine): both remove the work from the
  frame altogether.

## 2026-12-24: the bake on the owner's machine; the 41 missing pieces

The owner's machine (Linux, i9-12900K with 24 threads, 62 GB, RTX 4070; ImageMagick 7 with libwebp 1.6.0). The
owner: "go" for set-up, the 41 missing pieces and the glow pictures in the bake; and: tell them before any task
that costs a lot of Claude budget (no agents or long verification loops unasked).

- **Speed:** 2.22 s a facing in software (the cloud: 6.6), 0.48 s on the graphics chip.
- **The trial is not byte-identical, and looks the same.** Board pictures differ from the repository's by a mean
  of 3.0 to 3.5 of 255 with 15 to 18 per cent of pixels over 8 (shadows: 0.15); the same on a piece baked on 13
  December, so it is this machine against the cloud, not older code. Cause as far as tested: the newer WebP
  encoder keeps more detail at the same setting (the repository's base encoded again here: 23 KB against 18 KB;
  the trial: 31 KB); the difference to the repository's picture is as large as between quality 95 and 75 of one
  render. Enlarged four times side by side: no difference to the eye. New pieces are about half again as large on
  disk as the cloud's would have been (30.3 MB for the 41 pieces; the plan said 18.3).
- **24 workers choke the software bake:** the software renderer spreads one piece over every core; 24 at once
  finished nothing in ten minutes at a load of 300. Stopped cleanly; 4 workers baked the 41 pieces in 25 min 18 s,
  0 failed. `defaultWorkers` now gives at most 4 in software; the plan's time for many workers was a guess and was
  wrong.
- **Baked:** 33 hardware sets (Missile Launcher and Railgun second weapons) and 8 portraits; the manifest names 28
  heads, 168 hardware sets, 196 portrait layers; `public/art/rpg` is 119 MB. Nothing is left to bake. Typecheck
  and the tests pass.
- Not done: the glow pictures in the bake (asked the owner before starting, for the budget); no deploy (needs the
  owner's word). The playable link's build still uses the picture list of `0de62db` (512 files at most).
- **The owner chose** (24 December): skip the glow pictures in the bake for now ("ok" to the lead's recommendation:
  the phone already holds 60 frames a second, what is left is one long frame when a board with many towers first
  appears; to be done later in a fresh session if it bothers in play), and publish the current state.
- **Verified and published (2026-12-24).** Clean clone on the owner's machine at `ac74ecf`: typecheck, 2,612
  tests, the site assembled (129 MB), regression 77 of 77 (3,141 checks), stress 11 of 11, no difference in the
  simulation's files since `f9d6ef8`, all 590 pictures of the manifest in the built site, the site's pages clean,
  21 browser checks: 20 passed at once, one step of `drag` at 360 x 520 failed three times out of three on this
  machine ("the newer message is a pill under it": it expected the aim's message and found "Wave 1 cleared",
  which a fast machine shows at that moment; the game's interface code is unchanged since the last publish). The
  check now accepts whichever newer message stands there (commit `4e01c26`) and passes. `deploy/LIVE`
  names `ac74ecf` (deploy commit `ec292d6`, run 51525240031 green). On the live host: `version.txt` names the
  commit; the game played by touch at 390 x 590, 360 x 520 and 390 x 760 without errors; the pages clean; two of
  the new pictures fetched. A further deploy needs a new word.
- The verification on this machine: `verify.sh` and `pages.cjs` were written in the session's scratch folder (the
  cloud session's `verify-ui.sh` and `site-check4.cjs` were not on this machine, nor its reference outputs of the
  bots; the regression suite and the unchanged simulation files stand in for those). Worth keeping in the
  repository under `scripts/` if this machine is used again.
- Not updated: the playable link (it would only get the reworked picture-making, not the new art, because of its
  512-file limit; the live site is now the place to play) and the phone test page.

# Build: ages, per-tower advancement, abilities and the new look

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

The player approved the concept and said "build it". This file is the lead's ruling on everything that was still open. Where it is silent, the concept documents decide:

- `concept/docs/AGES.md` — ages, tower families and their forms, how ages advance.
- `concept/docs/abilities/FINAL.md` and `abilities.json` — the ability system (three paths per family, 111 tiers, nine shared statuses, limits, how picks work, screen specifications).
- `concept/docs/STYLE_RTS2.md` — the look, and what must not be copied from other games.
- `concept/docs/BRIEF.md` — the base game and the hard constraints (iPhone first, performance, sandboxed viewer, no git for agents).

The base game in `src/` works and is tested; build on it, do not start over.

## Rulings

**Identity**
1. The game is called "Age of Defense". Currency is always "gold".
2. Tower families are named by role in code as well as on screen: `shooter`, `bombard`, `snare`, `treasury`, `marksman`, `rally`, `plague`, `storm` (today's code ids `pulse`, `nova`, `cryo`, `mint`, `lance`, `beacon`, `venom`, `tesla` are renamed). Ages are `stone`, `bronze`, `medieval`, `industrial`, `modern`, `future`, indexed 0 to 5. Each family has one named form per age from its first age on (names in AGES.md; first ages: shooter, bombard, snare, treasury 0; marksman, rally 1; plague 2; storm 3).

**Each tower's ladder**
3. In every age before Future a tower takes exactly five upgrades, on any mix of its three tracks; then its only possible purchase is "Advance", the age step. x10 and Max stop at the age step. In its Future form upgrades continue as today (track 0 unlimited, tracks 1 and 2 up to their caps).
4. Advancing morphs the tower to its next form, keeps levels, kills and targeting mode, and gives a power step (damage x2 to start with; Treasury income x1.6; Rally boost strength x1.5; all to be balanced). The old Mk tiers are removed: a tower's rank is its age.
5. Advancing grants one ability pick. Marksman, Rally, Plague and Storm also get one pick when built. A pick advances one of the family's three paths by one tier. A pick may be left pending ("Later") and taken at any time. The most recent pick on a tower can be changed for free until the next wave is sent.
6. A new tower is always built in its family's first form.

**Tech level and unlocks**
7. Tech level is the highest age any of the player's towers has reached in this run; it never goes down. Shooter, Bombard, Snare, Treasury are available from the start; Marksman and Rally unlock at tech level bronze, Plague at medieval, Storm at industrial. Reaching a new tech level also queues one epic run-wide perk pick.

**The world**
8. The world's age is shared by the board and the swarm. It starts at stone and advances every 30 waves (a constant to tune): bronze from wave 31, and so on, future from 151. The last wave of each age (30, 60, 90, 120, 150) carries that age's boss (Mammoth, War Elephant, Siege Tower, Ironclad Locomotive, Tank). When that wave is over the world advances: the board changes, towers stay as they are, and the swarm gets a toughness step on top of normal scaling. The smaller boss every 10 waves stays, as a "champion" of the current age.
9. Enemies keep their eight mechanical types (mite, runner, swarmling, brute, shield, splitter, healer, boss) and gain an age, which only changes how they are drawn: tiny red-team units of that age. There is one map, Greenwood, drawn once per age.

**Abilities**
10. Exactly as FINAL.md specifies, including the nine shared statuses, the limits, the free improvements (for example the "Thickest" targeting mode) and the perk renames. The freeze, slow and stall guarantees already in `game.ts` stay in force.
11. Open decisions, ruled as recommended: "remember this path" is ticked automatically when the family has no remembered path for that pick number; a pick can be changed until the next wave starts; level-up perk picks wait as a badge and are offered in the gap between waves or on tap, never on top of another sheet; any number of showpiece towers; Treasury's age step is x1.6.

**Look and art**
12. Route A: towers, units, bosses and scenery are small 3D models pre-rendered to sprites at build time and shipped as image atlases; the game draws only images plus 2D effects. Daylight. Every design is original (see STYLE_RTS2.md). The neon renderer is retired; it stays in git history.
13. The board gets half a tile of margin above and below the 10 x 14 grid for scenery, the entrance and the defended gate. Scenery never sits on a buildable tile. The defended landmark is a gate facing the camera. Tower bases are round or octagonal and stay inside their tile; solid bodies cover at most about 0.4 tile of the lane behind them.
14. Everything standing on the board is drawn sorted from north to south. Taps always map to ground tiles, never to sprites. Role colour rings and a small age badge (pips) mark every tower.
15. Art ships as separate image files next to the page, loaded on demand (a tower form's images only when that form is on the board, a world age's board and units when the world reaches it). The page itself stays a single HTML file with inlined script and style. The renderer must never read pixels back from an image-derived canvas, because the page may run where its own images count as cross-origin.

**Interface**
16. The HUD keeps its dark panel style. It shows the world's age and the waves until it advances, and the player's tech level. The tower panel, pick sheet, result and reference page follow the screen specifications in FINAL.md. Locked families in the build tray say what unlocks them.

## Working rules for all agents

- One owner per file. Your brief names your files; do not edit others, and say in your report if you needed a change elsewhere.
- `src/types.ts` is the contract. After the architect has set it up you may add fields you need; never rename or remove without telling the lead.
- `bun run typecheck` and `bun test` must pass for the files you own when you finish.
- No git. No new dependencies without saying so in your report.
- Verify by running things: tests for logic, screenshots at 390 x 844 for anything visible (Chromium and Playwright are pre-installed; never run `playwright install`). Put scratch files under `/tmp/claude-0/s/158573741181/scratchpad/<your-area>/`.

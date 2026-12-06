# Age of Defense

**Website: https://flndr.github.io/td/** · play the early preview: https://flndr.github.io/td/play/

![A Future Age fight: lightning from the machines runs into the swarm on the upper lane while the Harvester, the age boss, takes hits in its red ring.](src/site/assets/shots/machines-hero-wide.webp)

A tower defense game for the phone browser, built portrait-first for the iPhone. There is one tower: the
**machine**, an AI machine you place beside the road and grow, level by level, through its own mastery tree,
from the Industrial Age into the future.

- **One machine, many builds.** Gold buys levels, levels give points, points buy nodes in the machine's tree.
  The points run out long before the tree does, so every machine is a choice.
- **Eight masteries.** The tree has a lane for each: a weapon or system bolted onto the machine, made stronger
  grade by grade, with three branches of abilities. A machine runs **at most two** masteries.
- **Two masteries and their combination.** Every pair of masteries has its own combination nodes, things
  neither can do alone.
- **Items.** The picks during a run are items: you fit them to one machine, in slots that open with its level.
- **The Machine Lab.** Put machines side by side on test lanes, send any wave at them and compare the numbers.

**Early preview.** The machine game is playable; its balance is not done, and the masteries and the
combinations are still being shaped, so their names and numbers change. The website reads them from the game's
data (`src/mastery/data/`), so it follows those changes. The direction is written down in
[`concept/docs/VISION.md`](concept/docs/VISION.md).

<p>
  <img src="src/site/assets/shots/machines-screen-tree.webp" width="240" alt="The machine's tree in the game: the Gun lane above, the Mortar lane below and their combination lane between them.">
  <img src="src/site/assets/shots/machines-screen-node.webp" width="240" alt="A node window from the tree: what the node changes on this machine, before and after, in green.">
  <img src="src/site/assets/shots/machines-screen-fit-target.webp" width="240" alt="Fitting an item: machines with a free slot are marked on the board, with the chosen machine's numbers before and after.">
</p>

## Where to play

The website is live on GitHub Pages. Its menu has the first five pages in the bar and the rest under "More".

| Page | Address |
|---|---|
| Landing page | https://flndr.github.io/td/ |
| The Machine: the one tower, its frames, levels, points and items | https://flndr.github.io/td/machine/ |
| Masteries: the eight lanes in depth | https://flndr.github.io/td/masteries/ |
| The mastery tree, to try | https://flndr.github.io/td/tree/ |
| Machine Lab: test builds against a wave | https://flndr.github.io/td/lab/ |
| Play: the machine game, an early preview | https://flndr.github.io/td/play/ |
| Combinations (a first draft, being reworked) | https://flndr.github.io/td/combinations/ |
| Enemies | https://flndr.github.io/td/enemies/ |
| Leaderboard (kept in your browser for now) | https://flndr.github.io/td/leaderboard/ |
| Classic: the earlier tower game | https://flndr.github.io/td/classic/ |

The old address `towers/` points on to the masteries. The game is made for a phone held upright; everything also
runs in a desktop browser.

**The classic game.** Before the machine, Age of Defense had eight tower types that each climbed six ages, from
the Stone Age to the Future, with upgrades, Advance and ability picks. That version stays playable under
`classic/`; the eight tower types live on as the eight masteries. Its code is still in the repository: the game
builds as the classic game without `VITE_MACHINES=1` and switches to the machine game with `?machines=1`.

## Running it locally

**Requirements:** [Bun](https://bun.sh). The CI uses Bun 1.4.4. Bun is the only thing to install: Vite,
TypeScript and the other tools come in through `bun install`.

```sh
bun install
bun run dev          # Vite dev server for the game, machine mode (http://localhost:5173/, also on the local network)
bun run dev:lab      # the same, but opens the Machine Lab (/lab.html); /mastery.html and /catalogue.html are the tree and the combinations
bun run typecheck    # tsc --noEmit (TypeScript strict)
bun test             # unit tests (tests/*.test.ts)
bun run build        # typecheck, then the game build into dist/ (the classic game; machine mode with ?machines=1)
bun run build:play   # typecheck, then the machine game (VITE_MACHINES=1) into dist-play/
bun run build:lab    # typecheck, then the Machine Lab build into dist-lab/
bun run build:mastery    # typecheck, then the mastery tree page into dist-mastery/
bun run build:catalogue  # typecheck, then the combinations catalogue into dist-catalogue/
bun run preview      # serves dist/ the way a static host would
bun run dev:site     # Vite dev server for the website pages
bun run build:site   # typecheck, then the website build into dist-site/
bun run site         # builds everything and assembles the whole website into site-out/
bun run assemble:site  # only the assembly, from the existing dist*/ folders
```

What the builds produce:

| Command | Output |
|---|---|
| `bun run build` | `dist/index.html`: one self-contained page with script and style inlined. Next to it, `dist/art/<age>/*.webp`: the sprite atlases, copied from `public/art/`. Art loads on demand while you play, so the page has to be served over HTTP together with its `art/` folder. |
| `bun run build:lab` | `dist-lab/lab.html` plus `dist-lab/art/`. The lab draws its own ground, so the board images are left out. The page shows which commit and which version of the simulation it was built from. |
| `bun run build:site` | `dist-site/`: landing, machine, masteries, enemies, leaderboard, the `towers/` pointer and the 404 page. They ship no art of their own and load the game's images from `play/art/` (the machine's layered pictures from `play/art/machine/`). The machine data they show is read from `src/mastery/` at build time. |
| `bun run site` | `site-out/`, exactly what GitHub Pages serves: the website at the root; `play/` the machine game (`VITE_MACHINES=1`, without the Stone, Bronze and Medieval art); `classic/` the tower game; `lab/`, `tree/` and `combinations/` from the lab, mastery and catalogue builds, built with `VITE_SITE=1` so they show the website's menu. About 23 MB. |

### Tests

- **Unit tests** (`bun test`) run the real simulation without a browser. They cover the economy, the tower ladder
  and age steps, world ages, waves and the lane, perks, stalls, run save and restore, the Machine Lab's lanes, and
  every tier of all eight ability families. Each family has its own test file, including tests that check the
  ability cards' text against the data.
- **Touch end-to-end scripts** live in `tests/e2e/` (`*.e2e.cjs`, so `bun test` never picks them up). They drive a
  built page with real touch input through Playwright: one tap only selects a tower (the "ghost tap" guard),
  the main player flows, loading on a slow connection, the next-wave hints, and saving and continuing a run.
  They need a build made with `VITE_QA=1` and a Playwright installation. Playwright is not a dependency of
  this project; point `NODE_PATH` at the `node_modules` folder where it is installed. See
  [`tests/e2e/README.md`](tests/e2e/README.md) for the exact commands, for example:

  ```sh
  VITE_QA=1 bunx vite build --outDir /tmp/td-qa
  bunx vite preview --outDir /tmp/td-qa --port 4173 --strictPort &
  NODE_PATH=<folder with playwright>/node_modules node tests/e2e/ghost-tap.e2e.cjs
  ```

### Development pages

- `/?fake=1` runs the interface against stand-in modules (dev server only).
- `/?r=neon` brings back the old neon renderer, which is still in the code.
- `/showcase.html`, `/view-preview.html` and `/ui-ages.html` are workbenches for the renderer and the UI
  components (dev server only).

## How it is put together

**Simulation** (`src/game.ts`, `src/config.ts`, `src/path.ts`, `src/data/`)
- Pure logic: no DOM, no canvas, no timers. All randomness comes from a seeded generator, so the same seed and the
  same inputs always give the same run.
- `src/types.ts` is the contract between the simulation, the renderer and the UI. The game is used only through
  `GameApi`. Anything visible or audible leaves the simulation as calls on the `fx` and `sfx` sinks it is given.
- The same code runs in the browser, in the tests and in the balance scripts.
- A run is saved at the start of each wave and can be continued after a reload.

**Abilities** (`src/abilities/`)
- A small framework: `api.ts` holds the hooks and the context passed to abilities, `statuses.ts` the shared status
  effects, `registry.ts` builds each tower's hook table, and `define.ts` declares families.
- There is one module per family. Each module attaches its tiers to hooks such as `stats`, `fire`, `hit`, `kill`,
  `pulse` and `payout`, which the simulation calls at fixed points.
- All ability texts and numbers come from one file, `concept/docs/abilities/abilities.json`.
  `bun run scripts/gen-abilities.ts` turns it into `src/data/abilities.ts`. Never edit the generated file by hand.
  Add `--check` to only check whether it is out of date.

**Renderer** (`src/view/`)
- The renderer draws only images and 2D canvas effects. It uses the pre-baked atlases listed in
  `src/art/manifest.ts` and the generated per-age data in `src/art/ages/`.
- Everything standing on the board is drawn sorted from north to south, including scenery in front of towers.
- `dayfx.ts` holds the daylight effects (pebbles, arrows, shells, smoke, coins).
- `loader.ts` fetches each age's images only when they are needed and frees them afterwards.

**Interface** (`src/ui/`, entry `src/main.ts`)
- The UI is Preact with signals.
- `shell.ts` holds the game loop, canvas sizing, touch input (including the guard that keeps one tap from acting
  twice), saving and the order in which sheets appear.
- The HUD, the build tray, the tower panel, the pick sheets, the perks and the shop are components in the same
  folder. `src/ui/ages/` holds the presentational pieces.
- Settings and progress are kept in `localStorage` (`src/save.ts`). The game keeps working without storage.

**Sound** (`src/audio.ts`, `src/audio-map.ts`)
- Every sound is synthesized with the Web Audio API. There are no audio files.
- `audio-map.ts` picks a sound for each family, age and event.
- Nothing plays until the first tap.
- Levels were set by measurement (`concept/docs/SOUND_AUDIT.md`). Nobody has listened to them yet.

**Art pipeline** (`art/`, output in `public/art/`). The full rulebook is [`art/README.md`](art/README.md).
- Every tower form, unit, boss and board is a small three.js model built from code. A shared kit in `art/kit/`
  provides it, and each age has its own sources in `art/ages/<age>/`.
- `art/bake.ts` renders the models once in headless Chromium, using software WebGL. It packs the results into WebP
  atlases in `public/art/<age>/` and writes typed data to `src/art/ages/<age>.ts`. The game itself never runs
  three.js.
- Bakes are deterministic.
- To re-bake:
  - a whole age: `bun art/bake.ts <age>`
  - one part: `bun art/bake.ts <age> towers:<family> units boss board`
  - review sheets: `bun art/bake.ts run /art/kit/review.js sheets '{"age":"<age>"}' --out <folder>`
- **Run one bake at a time.** Bakes running in parallel have run out of memory and silently dropped sprites while
  still exiting 0. After every bake, check the review sheets for missing facings.

**Balance scripts** (`scripts/`)
- Bots play only through `GameApi` (`bots.ts`), in several play styles (mixed, tall, wide, one family, idle and
  others).
- `bun run sim [bot ...] [--seeds N] [--waves N] [--meta]` plays bot runs and reports how far each bot got,
  damage shares and damage per gold.
- The other scripts each answer one question. Their usage is in each file's header comment.
  - `marginal.ts`: waves lost when one family is never built. This is the measure balance work trusts most.
  - `fight.ts`: where on the lane regular enemies and bosses die, and what takes the gate's strength.
  - `meta.ts`: how far consecutive runs get as permanent upgrades are bought.
  - `fair.ts`: all families on one fair board.
  - `tiers.ts`: what a pick or a whole path is worth.
  - `bands.ts`: power of fully upgraded towers per age.
  - `refund.ts`: selling and rebuilding.
  - `bench.ts`: step time with about 400 enemies.
  - `lane.ts`: one tower on a straight lane against real waves (a headless Machine Lab).
  - `lab-replay.ts`: replays a setup copied from the Machine Lab and prints its readouts.
- Reports are in `concept/docs/SIM_REPORT.md`.

**Machine and mastery tree** (`src/mastery/`, `src/ui/machines/`; pages `mastery.html`, `catalogue.html`)
- `src/mastery/contract.ts` is the contract of the one-machine system; `src/mastery/data/` holds its rules,
  lanes, combinations and items (being reworked); `model.ts` builds the tree from them.
- `embed.tsx` is the machine screen (tree, sheet, items, combinations) used by the game, the tree page and the lab.
- `src/ui/machines/` is the machine game's interface; `mode.ts` is the switch between the machine game and the
  classic game. `src/catalogue/` is the combinations page.
- The machine's art: layered portraits in `public/art/machine/<frame>/` (chassis plus one module per mastery)
  and its board sprites (`src/art/machine.ts`).

**Machine Lab** (`src/lab/`, page `lab.html`)
- A test bench for judging builds. Independent straight lanes each run a real `Game`. The same enemies cross every
  lane, from a wave of any world age or a single enemy kind. You give each lane its own machine and build and
  compare the results; a setup can be shared as a link.

**Website** (`src/site/`, HTML entries in `site/`, config `vite.site.config.ts`)
- Pages built around the game: the landing page, the machine, the masteries, the enemies, a leaderboard, a
  pointer for the old towers address, the 404 page and a shared menu (`src/site/shared/nav.tsx`), which the lab,
  the tree and the catalogue also show when built with `VITE_SITE=1`.
- What the pages say about the machine comes from `src/mastery/` at build time (`virtual:site-machine` in
  `vite.site.config.ts`); the machine's pictures load from the game's `play/art/machine/`.
- Gameplay screenshots are in `src/site/assets/shots/` with `shots.json`; only the machine game's (`machines-*`)
  ship with the site.
- The leaderboard keeps finished runs on this device for now (`src/site/shared/runs.ts`).
- `scripts/site-assemble.ts` puts the website, both games, the lab, the tree and the catalogue together into
  `site-out/`.

### Folder map

```
src/
  game.ts config.ts path.ts types.ts   simulation and contract
  abilities/                           ability framework and the eight family modules
  data/                                ages, marks, generated ability data
  view/                                sprite renderer, daylight effects, image loader
  ui/                                  app shell and Preact interface (ui/machines/: the machine game; ui/ages/: shared pieces)
  audio.ts audio-map.ts                synthesized sound
  art/                                 art manifest and generated per-age art data
  mastery/                             the machine: contract, data, tree model, machine screen, tree page
  catalogue/                           combinations page
  lab/                                 Machine Lab
  site/                                website pages and shared menu (site/ at the root: their HTML entries)
  dev/                                 dev-only stand-ins and showcase
  render.ts sprites.ts fx.ts           old neon renderer (still reachable with ?r=neon)
art/                                   3D sources, shared kit, baker, preview page
public/art/                            baked atlases, one folder per age; machine/: the machine's portraits and board sprites
public/fonts/                          the Chakra Petch font and its licence
scripts/                               bots, balance scripts, ability-data generator, site assembly
tests/                                 unit tests; tests/e2e/: touch scripts
concept/docs/                          design documents, rulings, reports (LEAD_NOTES.md is the best entry point)
deploy/LIVE                            the commit GitHub Pages publishes
.github/workflows/pages.yml            the Pages workflow
```

## Deployment

`.github/workflows/pages.yml` publishes to GitHub Pages.

**When it runs:** only when `deploy/LIVE` changes on the `claude/tower-defense-game` branch, or when you start it
by hand from the Actions tab ("Run workflow"; you can give it a commit, branch or tag). It does not run on every
push, because the branch gets many work-in-progress commits.

**What it does:**
1. Checks out the commit named on the first line of `deploy/LIVE`, so only a commit someone has checked gets
   published.
2. Installs with Bun, typechecks and runs the unit tests.
3. Builds and assembles everything with `bun scripts/site-assemble.ts --build` (the same as `bun run site`).
4. Deploys the result. The live site's `version.txt` (https://flndr.github.io/td/version.txt) names the
   published commit.

**To publish a commit:**
1. Check it in a clean clone: `bun install`, `bun run typecheck`, `bun test`, `bun run site`.
2. Write its full hash on the first line of `deploy/LIVE`.
3. Commit and push to the branch.

**Setup:** the repository's Pages source is set to **GitHub Actions** (Settings > Pages > Build and deployment).
This is already done.

## State of the project

**What works:**
- The machine game, as an early preview: placing machines, levels and points, the mastery tree with its node
  windows, at most two masteries per machine and their combination nodes, items, the character sheet, world ages
  from the Industrial Age with their bosses, and saving and continuing a run.
- The tree page, the combinations catalogue and the Machine Lab, all on the website.
- The classic tower game, unchanged, under `classic/`.
- Synthesized sound; the unit tests and the touch scripts pass in headless Chromium at phone sizes.

**In progress:**
- **The masteries and the combinations are being rethought**, and balance work on them is paused until then.
  Their current state is `src/mastery/data/`.
- The website follows the data and is being extended page by page.
- The leaderboard only keeps runs in your own browser; a shared leaderboard is planned.

**Not yet tested:**
- Nothing has run on a real phone. Frame rate, safe areas, sound unlocking and memory on an actual iPhone are
  all unchecked.
- Nobody has listened to the sounds.

## Originality

Every design in the game is its own: the machine and its modules, the towers of the classic game, the units, the
bosses, the boards, the mastery tree and the interface. The look is
meant to recall remastered 1990s real-time strategy games (daylight, small 3D-rendered units, natural ground), but
it does not copy any building, unit, symbol, interface or map from any game.

## Licence

No licence has been chosen yet for the game's code and art.

The interface font, Chakra Petch, is included in `public/fonts/`. It is licensed under the SIL Open Font
License 1.1; the licence text is in [`public/fonts/OFL.txt`](public/fonts/OFL.txt).

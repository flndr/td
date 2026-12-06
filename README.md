# Age of Defense

A tower defense game for the phone browser, built portrait-first for the iPhone.

Each tower moves up through six technology ages on its own: Stone, Bronze, Medieval, Industrial, Modern and Future.
You pay for every step with gold. Meanwhile the world moves up an age every 30 waves, and the board and the enemies
change with it. The last wave of each age brings that age's boss.

- **Eight tower families**: Shooter, Bombard, Snare, Treasury, Marksman, Rally, Plague and Storm. Each family has
  its own form in every age (an Archer Tower in the Bronze Age, for example). Four families are open from the start.
  The other four unlock as your best tower reaches later ages.
- **Five upgrades per age**, spread over three upgrade tracks. After that the only thing a tower can buy is
  **Advance**, the step into its next age.
- **An ability pick at every age step**: each family has three ability paths. A pick moves one path up by a tier.
  You can keep a pick for later, and you can change your last pick until the next wave starts.
- **Permanent upgrades between runs**: a run earns shards, and shards buy upgrades that carry over to later runs.

<!-- SCREENSHOTS: no gameplay pictures are in the repository yet. When they exist in
     src/site/assets/shots/, add one or two here, for example:
     ![The Medieval board in play](src/site/assets/shots/<file>.webp) -->
*Screenshots: still to come.*

## Where to play

The game is meant to be published on GitHub Pages at **https://flndr.github.io/td/**. **It is not live yet.** Pages
must first be switched on in the repository settings (see [Deployment](#deployment)), and then a deployment has
to run.

What the site holds depends on which commit gets published:

- The workflow as it stands today puts the game at the site root and the Tower Lab under `lab/`.
- The website being built now under `src/site/` will change that: a landing page at the root, the game under
  `play/`, the Tower Lab under `lab/`, and pages for towers and enemies.

## Running it locally

**Requirements:** [Bun](https://bun.sh). The CI uses Bun 1.4.4. Bun is the only thing to install: Vite,
TypeScript and the other tools come in through `bun install`.

```sh
bun install
bun run dev          # Vite dev server for the game (http://localhost:5173/, also reachable on the local network)
bun run dev:lab      # the same, but opens the Tower Lab (/lab.html)
bun run typecheck    # tsc --noEmit (TypeScript strict)
bun test             # unit tests (tests/*.test.ts)
bun run build        # typecheck, then the game build into dist/
bun run build:lab    # typecheck, then the Tower Lab build into dist-lab/
bun run preview      # serves dist/ the way a static host would
```

What the builds produce:

| Command | Output |
|---|---|
| `bun run build` | `dist/index.html`: one self-contained page with script and style inlined. Next to it, `dist/art/<age>/*.webp`: the sprite atlases, copied from `public/art/`. Art loads on demand while you play, so the page has to be served over HTTP together with its `art/` folder. |
| `bun run build:lab` | `dist-lab/lab.html` plus `dist-lab/art/`. The lab draws its own ground, so the board images are left out. The page shows which commit and which version of the simulation it was built from. |

The website build is still being written:
- `vite.site.config.ts` builds the landing page and the towers, enemies and leaderboard pages into `dist-site/`.
- A planned assembly step will combine the website, the game (under `play/`) and the lab (under `lab/`) into
  `site-out/`.

Neither step has a script in `package.json` yet, and the website build did not complete when this README was
written.

### Tests

- **Unit tests** (`bun test`) run the real simulation without a browser. They cover the economy, the tower ladder
  and age steps, world ages, waves and the lane, perks, stalls, run save and restore, the Tower Lab's lanes, and
  every tier of all eight ability families. Each family has its own test file, including tests that check the
  ability cards' text against the data.
- **Touch end-to-end scripts** live in `tests/e2e/` (`*.e2e.cjs`, so `bun test` never picks them up). They drive a
  built page with real touch input through Playwright: one tap only selects a tower (the "ghost tap" guard),
  the main player flows, loading on a slow connection, the next-wave hints, and saving and continuing a run.
  They need a build made with `VITE_QA=1` and a Playwright install outside this project. See
  [`tests/e2e/README.md`](tests/e2e/README.md) for the exact commands, for example:

  ```sh
  VITE_QA=1 bunx vite build --outDir /tmp/td-qa
  bunx vite preview --outDir /tmp/td-qa --port 4173 --strictPort &
  NODE_PATH=/opt/node-tools/node_modules node tests/e2e/ghost-tap.e2e.cjs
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
- Reports are in `concept/docs/SIM_REPORT.md`.

**Tower Lab** (`src/lab/`, page `lab.html`)
- A test bench for judging towers. Four independent straight lanes each run a real `Game`. The same enemies cross
  every lane, from a wave of any world age or a single enemy kind. You give each lane its own tower setup and
  compare the results.

**Website** (`src/site/`, in progress)
- Pages built around the game: a landing page, a towers page with every family, form and ability path, an enemies
  page, and a shared menu.
- A local leaderboard keeps finished runs on this device.

### Folder map

```
src/
  game.ts config.ts path.ts types.ts   simulation and contract
  abilities/                           ability framework and the eight family modules
  data/                                ages, marks, generated ability data
  view/                                sprite renderer, daylight effects, image loader
  ui/                                  app shell and Preact interface (ui/ages/: presentational pieces)
  audio.ts audio-map.ts                synthesized sound
  art/                                 art manifest and generated per-age art data
  lab/                                 Tower Lab
  site/                                website (in progress)
  dev/                                 dev-only stand-ins and showcase
  render.ts sprites.ts fx.ts           old neon renderer (still reachable with ?r=neon)
art/                                   3D sources, shared kit, baker, preview page
public/art/                            baked atlases, one folder per age
scripts/                               bots, balance scripts, ability-data generator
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
2. Installs with Bun, typechecks, runs the unit tests and builds the game and the Tower Lab.
3. Puts the pieces together and deploys them. It also writes the published commit to `version.txt`.

**To publish a commit:** check it, write its full hash on the first line of `deploy/LIVE`, then commit and push.

**One-time setup:** in the repository, open Settings > Pages > Build and deployment and set Source to
**GitHub Actions**. Until this is done, the workflow cannot deploy.

## State of the project

**What works:**
- The full game loop: building by tap or drag, upgrades, Advance and ability picks for all eight families, world
  ages with their bosses, perks, game over, permanent upgrades, and saving and continuing a run.
- Finished art for all six ages.
- Synthesized sound for every age.
- The unit tests and the touch scripts pass in headless Chromium at phone sizes.
- The smallest phone screen fully supported is 375 x 667. A 320 px wide screen must still not break.

**In progress:**
- **Balance.** It is being reworked: the difficulty curve, how much each family is worth, and the pacing of
  permanent upgrades. Some families still add little to a run. Numbers change often; `abilities.json` and
  `src/config.ts` are the current truth.
- The website and the Tower Lab.

**Not yet tested:**
- Nothing has run on a real phone. Frame rate, safe areas, sound unlocking and memory on an actual iPhone are
  all unchecked.
- Nobody has listened to the sounds.

## Originality

Every design in the game is its own: the towers, the units, the bosses, the boards and the interface. The look is
meant to recall remastered 1990s real-time strategy games (daylight, small 3D-rendered units, natural ground), but
it does not copy any building, unit, symbol, interface or map from any game.

## Licence

No licence has been chosen yet.

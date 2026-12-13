# Towers rendered on the player's device: the lead's brief for the prototype

The owner's task of 13 December 2026, in their words: "I want to stop baking tower pictures ahead of time. Build a
prototype of rendering towers on the player's device instead: The first time a tower combination is needed (gun,
form, second weapon), render it with three.js on the device from the existing models in art/rpg into the same kind
of pictures the game uses today (16 facings, shadows, the portrait), keep them, and reuse them. The fight keeps
drawing flat pictures as it does now. Start with one gun only: the Gunner with its three forms and all six second
weapons. Put it behind a switch so the baked pictures stay the default and the fallback. Do not remove the bake
pipeline or any baked picture yet. Let the running bake finish."

And what they want to see: "an artifact I can open on my iPhone: baked and device-rendered towers side by side, at
board size and as portraits; measured on the device: time to render one combination, time for a full late board of
24 towers, memory used, and whether the fight stutters while a new combination is being rendered; how much extra
download three.js and the model code add, against how much picture download it saves; what happens when the device
cannot render (fallback). Tell me plainly where the look differs from the baked pictures and what you would give
up. Then ask me before converting the other guns, the enemies or the bosses. No balance changes."

A second question from the owner the same hour: "Does it make sense to only use 16 facings? If we have the 3D
model, why do we need 16 facings? This could be done better, right?" The lead's answer: the prototype measures it.
The same renderer feeds three ways of using it, and the comparison page lets the owner switch between them on
their own phone: **16 facings kept** (as specified), **32 or 64 facings kept**, and **any angle** (the tower
rendered again whenever it turns, one picture per tower on the board). The game itself stays as specified.

## What exists (read before you start)

- `art/rpg/README.md`: the art scheme, whole. Every tower is a shared base, a head (the weapon, plain or one of
  three forms) in 16 facings and, with a second weapon, that weapon's hardware on the head. The models are
  three.js code: `art/rpg/tower.js` (`assemble`, the module lists), `art/rpg/weapons/gunner.js`,
  `art/rpg/secondary/*.js`, `art/rpg/base.js`, `art/rpg/kit.js`, `art/rpg/parts.js`, on the shared kit `art/kit/`
  (`engine.js`: camera, sun, `renderSprite`; `pack.js`).
- The bake renders them in headless Chromium: `art/rpg/board.js` (`bakeHead`, `bakeHardware`, 312 px a tile with
  2 x 2 samples a pixel, 16 facings, one shadow per facing at half size, muzzle points), `art/rpg/portrait.js`
  (1536 px), `art/rpg/render.js` (the glow pass for the light strips, `renderTower`), `art/rpg/layers.js` (each
  upper layer cut by the layers below it and carrying its shadow on them).
- `art/rpg/review.html` already runs the models in an ordinary browser through Vite: the models are plain ES
  modules that import `three` (a devDependency, 0.187).
- The game draws only pictures: `src/rpg/art/types.ts` (the data's shape and the drawing rules),
  `src/rpg/art/manifest.ts` (generated), `src/rpg/art.ts` (`towerBoardArt`, `towerPortrait`, `drawTower`,
  `drawTowerShadow`, `towerFacing`), `src/rpg/view/towers.ts` and `atlas.ts` (loading and drawing on the board),
  `src/rpg/ui/portrait.tsx` (the portrait on the tower's card and page).
- The game's build is one HTML file with the art beside it (`vite.rpggame.config.ts`); settings live in
  `src/rpg/game/store.ts` and are shown by `SettingsCard` in `src/rpg/game/overlays.tsx`.

## What is fixed

- **Scope: the Gunner only.** Its four heads (`plain`, `rapid`, `heavy`, `precision`) alone and with each of the six
  second weapons (`cannon`, `missile`, `railgun`, `arc`, `beam`, `plasma`): 28 combinations. Every other gun, the
  enemies and the bosses stay baked.
- **A switch, baked by default.** A setting "Tower pictures": "Baked" (the default) or "Made on this device
  (trial: the Gunner)". With the switch off the game behaves exactly as today and loads no byte of three.js or of
  the model code.
- **Baked is also the fallback.** If the device cannot render (no WebGL, the context is lost, an error, too slow
  by a limit you state), the tower shows its baked picture and the game says so once in plain words. A tower is
  never missing and never blank.
- **The fight keeps drawing flat pictures.** The device makes the same kind of data the game uses today (frames
  with anchors, one shadow per facing, muzzle and ground points, the portrait's layers and box) and the board's
  drawing code stays as it is.
- **Nothing under `art/` is edited and nothing baked is removed.** A bake of the older guns' art is running for
  hours and reads those files; an edit there would change what it bakes. Import the art modules as they are. If
  you need a change in `art/`, write it into your report.
- **No balance changes.** Nothing under `src/rpg/sim`, `src/rpg/data`, `src/rpg/model` or `balance/` is touched.
  Muzzle points of device-made pictures must agree with the baked ones (they place shots).
- **Kept pictures are reused**: within a visit from memory, across visits from the browser's store where the
  browser allows one, and never rendered twice for the same combination, size and renderer version.

## Who builds what

New code lives in `src/rpg/live/`. Nobody edits another owner's files; say what you need in your report.

| Owner | Builds | Files |
| --- | --- | --- |
| RENDER | The renderer on the device, loaded only when asked for (its own chunk with three.js and the art modules). From a combination and a size it makes the board set (base, head and hardware frames at N facings, the shadows, muzzle and ground points, tops) and the portrait layers with their box, in the game's own data shape, at a number of pixels a tile chosen for the screen (not 312). Spread over frames with a time budget so that a running fight is not held up; it can be cancelled. One frame at any angle as fast as it can be done (for the "any angle" way). Quality options with what each costs (samples a pixel, the glow, the shadow). Says whether the device can render at all and reports a lost context. Frees what it holds. | `src/rpg/live/render/**`, new `tests/rpg_live_render.test.ts` |
| KEEP | Keeping and reusing: a store of rendered sets by combination, size, facings and renderer version; in memory first, in the browser's store (IndexedDB) when there is one, working without it; the bytes it holds, counted exactly; a limit with the least recently used set leaving first; clearing. | `src/rpg/live/keep/**`, new `tests/rpg_live_keep.test.ts` |
| GAME | The switch and the fallback in the game: the setting and its words; `towerBoardArt` and `towerPortrait` giving the device-made set for a Gunner when the switch is on and the set is ready, the baked one until then and whenever the device cannot; asking for a set when a tower is placed, changes its form or second weapon, or its page opens; the pictures changing over without a flicker; the one-time message when the device cannot render; the game's build emitting the renderer as a separate file that is fetched only with the switch on. | `src/rpg/live/index.ts`, `src/rpg/live/game.ts`, `src/rpg/art.ts`, `src/rpg/view/towers.ts`, `src/rpg/view/atlas.ts`, `src/rpg/ui/portrait.tsx`, `src/rpg/game/store.ts` (the setting only), `src/rpg/game/overlays.tsx` (the settings card only), `vite.rpggame.config.ts`, new `tests/rpg_live_game.test.ts` |
| PAGE | The comparison page for the owner's iPhone, a page of its own that is built to a folder and published as an artifact (it may load its own files by relative path; nothing from other hosts). See "The page" below. | new `live-towers.html`, `vite.livetowers.config.ts`, `src/rpg/live/page/**`, a `build:livetowers` script in `package.json` |
| SIZES | The download count, by a script that builds and measures rather than estimates: three.js as bundled (tree-shaken), the kit and parts every gun shares, the Gunner's own model code, each second weapon's, each as minified, gzip and brotli bytes; against the baked pictures' bytes from the manifest (one combination on the board, with its portrait, the Gunner whole, and what all seven guns would come to); for a player who meets 5, 15 and 40 combinations in a visit. Written as data the page shows and as a short guide. | new `scripts/live-sizes.ts`, `src/rpg/live/page/sizes.json` (generated), `concept/docs/LIVE_TOWERS.md` (the guide: what the prototype is, how to build the page, how the count is made) |
| LOOK | Starts when RENDER's first version stands. Compares device-made and baked pictures of all 28 combinations at board size (as the board draws them at 390 x 590, device scale 3) and as portraits: difference pictures, numbers, and a plain list of where and why they differ (edges, the glow, shadows, colour, fine detail), with what each quality option changes. Checks that muzzle points and anchors agree. Its findings go into the page as "Where the look differs". | `src/rpg/live/page/look.json` and its pictures (generated), new `scripts/live-look.ts` |

The lead integrates, publishes the artifact and asks the owner what to convert next.

## The page (PAGE; the others feed it)

For a phone first (390 px wide, touch, targets at least 44 px, text at least 11 px, nothing wider than the screen),
in the game's dark look, plain words, British spelling, no dashes as punctuation. Sections:

1. **Side by side.** A picker of the 28 combinations. Baked and device-made at board size exactly as the board
   draws them (and the same enlarged three times so differences can be seen), a row of all facings turning, and
   the two portraits. A slider or toggle to lay one over the other.
2. **Measured on this device.** Buttons that run the measurement here and now and show the numbers: one
   combination (board set, portrait, both); a full late board of 24 towers of mixed combinations, cold and again
   from the kept pictures; the memory held by the kept pictures in bytes (counted exactly) and the browser's own
   figure where the browser gives one (an iPhone does not: say so on the page); and **the stutter test**: the real
   fight and the real board view running a late wave while a new combination is rendered, with the longest frame,
   the frames over 33 ms and over 50 ms, against the same fight with nothing being rendered.
3. **16 facings or more.** The same tower turning with 16, 32 and 64 kept facings and at any angle (rendered again
   whenever it turns), each with its time, its memory and its frame times with 24 towers turning at once.
4. **Download.** SIZES' count as a small table and one sentence: what is added once, what is saved per
   combination, and from how many combinations on it is a saving.
5. **When the device cannot render.** A button that pretends it cannot (and the true state of this device): what
   the player sees then.
6. **Where the look differs, and what would be given up.** LOOK's list with its pictures.
7. **Copy my results.** One button that puts every number measured on this device, with the device's own
   description of itself, into a text the owner can paste back to the lead. No data leaves the page by itself.

Every number on the page is measured or counted, and says which. Nothing is estimated without saying so.

## Order

1. **RENDER first**: within its first minutes, before building, it appends a section "## What the others read:
   RENDER" to this file with the exact names and types the others call (asking whether the device can render,
   rendering a board set and a portrait with progress and cancelling, one frame at any angle, the options, the
   data's shape, how to load the chunk). Then it builds. KEEP does the same for its store.
2. KEEP, SIZES, GAME and PAGE start at once and code against the published names; they re-read the end of this
   file every few minutes until the sections are there.
3. LOOK starts when the lead says RENDER's first version stands.
4. The lead integrates: typecheck, the whole test suite, the browser checks of `scripts/checks/` with the switch
   off (nothing may change) and on, the page built and looked at, the artifact.

## Rules for everyone

- **No git.** The lead commits snapshots while you work.
- Work in `/home/user/td`; scratch files and builds in
  `/tmp/claude-0/s/158573741181/scratchpad/live/<your name in lower case>/`. Append your section to this file with
  the Edit tool, re-reading its end right before; never overwrite the file.
- TypeScript strict; `bunx tsc --noEmit` and your own tests before you report. Several agents edit at once: an
  error in a file you do not own is not yours to fix; wait and run again, and name it if it stays.
- **With the switch off nothing changes**: the game's main bundle must not grow by the renderer, and
  `sh scripts/checks/run.sh` (see `scripts/checks/README.md`) must pass as before.
- See your work in a browser before you report (Playwright: `require('playwright')`, `chromium.launch()` with no
  options; a phone is `hasTouch: true, isMobile: true`, device scale 3). This machine has no graphics card:
  WebGL here is slow software rendering, so times measured here say nothing about a phone. Do not report them as
  if they did; the page measures on the owner's phone. Use small sizes while you iterate.
- Your own static server on your own port (RENDER 8981, KEEP 8982, GAME 8983, PAGE 8984, SIZES 8985, LOOK 8986),
  stopped by its process id when you are done; never a broad kill. Other jobs share the 4 cores (the art bake, the
  lead's checks): `nice -n 10` for builds and long runs.
- Nothing is copied from another game. The word "Tesla" never appears. The owner is "the owner" or "they".
- If a permission is refused to you, say what was refused; do not work around it and do not ask the lead to do it.
- Report at the end, to the lead: what you built, the files, what you checked and how, what is not done, what
  differs from this brief and why, and what you would ask the owner. Short and exact.

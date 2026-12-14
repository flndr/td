# A 2D game that runs and looks better (brief)

The owner, 14 December 2026, after stopping the 3D rebuild (`WORLD3D_STATUS.md`) and asking whether PixiJS is a
better engine than the game's own drawing code: "I want a 2D game that runs and looks better." Decided: the game
stays 2D with pictures, seen from above as today; the full 3D world is off. The lead told the owner that PixiJS
is a better renderer than the hand-written 2D canvas drawing in `src/rpg/view/` (about 8,000 lines): it draws
sprites on the graphics chip in batches, has real additive light, tints and particles, and is maintained by a
team; and that nobody has ever measured today's drawing on the owner's phone in a late wave.

So the order is the one that worked for the 3D question: measure on the owner's phone first, then rebuild.

## Step 1 (now): tidy the game, and a phone test

**CLEAN** makes the game's own code exactly the 2D game again, so that a build from the tree can be verified and
published:

- Remove the stopped 3D agents' traces from the game: the setting `towers3d` and everything that hangs on it
  (`src/rpg/game/stage3.ts`, `src/rpg/game/faces.ts`, the stills in `src/rpg/ui/portrait.tsx` and
  `src/rpg/ui/stills.ts` with its test, the edits in `src/rpg/view/towers.ts` and `view.ts`, `main.tsx`,
  `overlays.tsx`, `store.ts`, the settings screen). After it, the game's main file holds no three.js (search a
  build's `index.html` for `WebGLRenderer`) and is the size it was before.
- Remove the abandoned device-picture prototype: `Settings.towers` ("Tower pictures") and its hooks in
  `src/rpg/view/towers.ts` (`askBoard`, `onLiveChange`, `pptServes`), `view.ts`, `events.ts`,
  `src/rpg/ui/portrait.tsx` (`askPortrait`, `liveRev`), `src/rpg/game/store.ts`, the settings screen;
  `src/rpg/live/index.ts`, `game.ts`, `render/`, `keep/`, `page/` (the late-fight set-up has already been
  moved by the lead to `src/rpg/dev/late.ts` and `late-towers.ts`; the two re-export stubs left in `page/` go
  with the folder, and `dev/late.ts` still takes the types `Combo` and `Spec` from `live/page/combos`: bring
  those into `dev/late.ts`); `live-towers.html`, `vite.livetowers.config.ts`, the `build:livetowers` line; the live engine
  chunk in `vite.rpggame.config.ts` (`liveEngineApart`, `buildLiveEngine`); `scripts/live-sizes.ts`,
  `scripts/live-look.ts`; the three test files `tests/rpg_live_*.test.ts`; `art/kit/engine-quick.js` and its
  switch in `art/kit/engine.js` (the 16-bit float path in `art/kit/engine.js` stays: it is checked to change
  nothing where 32-bit float works).
- Leave alone, unused by the game but still building and with their tests green: `src/rpg/live3d/`,
  `src/rpg/fight3d/`, `src/rpg/live/scene/`, `field/`, `crowd/` and their pages (`build:livescene`,
  `build:livefield`, `build:livecrowd`), the documents. The owner has not said what happens to them.
- Proof: `bunx tsc --noEmit` clean; `bun test` green (say which tests went with the code they tested);
  `git diff 0de62db -- src/rpg/view src/rpg/game src/rpg/ui src/rpg/art.ts src/rpg/sim src/rpg/data
  src/rpg/model` shows, besides the later fix of the element picker's Take button (`src/rpg/ui/skills.tsx`) and
  the `rev.value` reads, nothing that changes the game (list what remains and why); the browser checks
  (`scripts/checks/run.sh`, see its README) pass at all three sizes on a test build and a plain build.

**SPIKE** builds a page for the owner's iPhone, as the 3D question had one: the game's own late fight drawn two
ways, with numbers.

- Page: `src/rpg/pixi/spike/`, `pixi-spike.html`, `vite.pixispike.config.ts`, `bun run build:pixispike` into
  `dist-pixispike/` (`index.html` with the script inside, the pictures it needs beside it by relative paths, at
  most 500 files in all, nothing from another host; `dist-pixispike/` in `.gitignore`). PixiJS 8 from npm
  (`pixi.js`), WebGL (not WebGPU) unless you find a reason.
- The fight: the game's own simulation, a late board of 24 towers in a late wave, as the late-fight page sets it
  up (`buildLateBoard()` in `src/rpg/dev/late.ts`), stepped each frame, next waves called so the lane stays full
  (`src/rpg/live/crowd/fight.ts` shows how). Nothing under `src/rpg/sim`, `data`, `model` changes.
- Drawing A, "Today": the game's own board view (`src/rpg/view/`, `createBoardView` as the game uses it) on a 2D
  canvas, unchanged: this is the reference and its numbers are the baseline nobody has measured.
- Drawing B, "Pixi": the same fight drawn by PixiJS from the same baked pictures (`src/rpg/art.ts`,
  `src/rpg/art/manifest.ts`, `src/rpg/art/world.ts`: the board picture, tower bases, heads by facing, second
  weapon hardware, shadows, enemies by kind, facing and walk frame with their shadows, bosses), the shots
  (bullets, shells, missiles, rays, beams), hit flashes, deaths, health bars, the gate. It need not have every
  detail of the 2D view (element effects, marks, numbers may be missing: say what is), but what it draws must
  stand where the 2D view draws it: check by switching between A and B on a paused frame.
- "Looks better", behind a button "Effects: as today / richer", in drawing B only: what the graphics chip makes
  cheap and the 2D canvas cannot do well. Real additive glow on the towers' light strips and on shots, muzzle
  flashes, tracers with a soft halo, explosions as a flash with sparks and smoke (particles), a shock ring,
  enemies flashing white when hit and dissolving when they die, soft shadows. Tasteful and readable on a phone:
  the fight must stay easy to read; nothing from existing games or films.
- Shots straight from the barrel (the owner's rule from the 3D previews, it holds in 2D too): the fight sets a
  tower's angle exactly onto its target; a tower's head shows the facing nearest to that angle at once when it
  fires (no lag), and a shot starts at that facing's muzzle point. With 16 facings a barrel can be up to 11
  degrees off its shot: say how visible that is, and whether 32 facings (the art can be baked so) would be worth
  their download.
- Sharpness (the owner's rule): at most 2 device pixels a CSS pixel at the normal view, the device's own when
  zoomed in. Zoom and pan as the game has them are not needed on this page; a button "Zoom in" that shows a
  closer view is enough.
- Read-out: frames a second (mean of the last second), the slowest frame of the last five seconds, milliseconds
  of JavaScript a frame split into the fight and the drawing, sprites drawn, draw calls where the renderer
  tells, pixel ratio, enemies alive, wave. Buttons: drawing "Today" / "Pixi"; effects; enemies as fought / twice
  / three times (extra copies drawn beside the living ones, in both drawings); sharpness auto / 1x / 2x / 3x;
  "Copy the numbers" (the read-out with the user agent, screen and renderer; a text box as fallback).
  `window.__spike.info()` for checks.
- Honest numbers: the same fight, wave and seed in both drawings; say what drawing B leaves out that A draws,
  because that work is missing from B's time.

Both agents: no git (the lead commits); edit only your own files (CLEAN: the game's files listed above; SPIKE:
its page, `package.json`'s dependency and build line, `.gitignore`); read a file again right before you change
it; `bunx tsc --noEmit` clean and your tests green before you report. Headless Chromium here draws in software:
correct but slow, so judge by milliseconds of JavaScript, sprites and draw calls, not by frames a second here;
the owner's phone gives the real numbers. Playwright is installed (`require('playwright')`, `chromium.launch()`
with no options, never `playwright install`); serve a folder with `node scripts/checks/serve.cjs <folder>
<port>` and stop your server by its own process id. Plain British English in every word the owner reads, no
dashes as punctuation, tap targets at least 44 px, no sideways scroll at 360 and 390 px. No balance changes. Do
not publish or deploy.

## Step 2 (after the owner's numbers): move the game's drawing to PixiJS

A plan is made while step 1 runs (`PIXI_PLAN.md`): what `src/rpg/view/` draws, what each becomes in PixiJS, the
order, the parts for parallel agents, the checks. It starts only when the phone has shown that PixiJS runs
better there, or the owner says so.

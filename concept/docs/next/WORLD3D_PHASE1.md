# The 3D world, phase 1: the real game playable in 3D (brief)

Read first: `concept/docs/next/WORLD3D_PLAN.md` (the whole plan; sections 1, 2, 3, 5, 6, 7 and 8 are this
phase's detail), `concept/docs/next/WORLD3D_PHASE0.md` with its sections "What the others read" (the crowd, the
late-fight page), `concept/docs/next/LIVE3D_BUILD.md` section "What the others read: STAGE" (the tower kit).

## Where we are

Phase 0 is a go. On the owner's iPhone (iOS 18, a 375 x 812 screen at 3, the Claude app) the page
`src/rpg/live/crowd/` drew the game's own late fight with three times the enemies: 24 towers, 490 enemies drawn,
63 draw calls, 786k triangles a frame, pixel ratio 2, shadows on: 49 frames a second, slowest frame 37 ms,
JavaScript 3.3 ms a frame. So the phone turns out roughly 38 million triangles a second, and a steady 60 needs a
frame of at most about 600k triangles with everything in it. Of the 786k the towers were 511k (detail "far")
and the enemies 193k. The towers are the weight: this phase halves them.

The owner's words that every part must satisfy: "This is how I want my game to be" (the smooth live scene);
"Sharpness only needed when zooming in"; "the tower should aim directly at enemies. Projectiles should come
straight out of the gun and not in weird angles"; "I want straight bullets from the barrel also in birds eye
view"; "I want to be able to look at the battlefield in first person view, as if I am inside a tower and being
its operator" (the seat comes in phase 3; nothing built now may stand in its way).

## What this phase delivers

The real game, played as today (the same taps, drags, placing, selecting, zoom and pan, the same interface
around the board), with the board drawn by ONE three.js scene instead of the 2D canvas of pictures: ground and
scenery as models, towers from the kit, enemies and bosses from the crowd, shots as plain bolts, rays and beams
from the muzzles, and over it a 2D overlay canvas with everything that is text or must stay crisp (health bars,
marks, level pills, damage numbers, status icons, the gate's bar, warnings). Element effects, explosions,
particles and fields come in phase 2 and may be missing or plain now, but nothing may crash or stand still when
their events arrive. The camera keeps today's look (north up, tilted as the pictures were, the board fitted) and
today's gestures; turning, tilting and the seat are phase 3, but `camera.ts` is built for them.

A setting chooses the board: "Board: 3D" or "Board: Pictures" (the old 2D view, kept whole as the reference and
the fallback). Default "Pictures" in a normal build; a trial build (`VITE_BOARD_DEFAULT=3d`) starts with 3D.
Without WebGL 2, or when the 3D code does not load, the game plays with "Pictures" and says so once.

## Rules of the 3D board (decided)

- World: one tile is one unit in both ground directions, x east, z south, y up; a fight point (x, y) is world
  (x, 0, y). The interface the game uses stays `BoardView` of `src/rpg/game/view.ts`; what its calls mean with a
  camera is in the plan, section 2 (`clientOf`, `pointAt`, `tilePx`, `reach`, the lift, `zoom()` with 1 = the
  board fits, `raw()` with the names the checks read).
- Towers aim exactly: whenever a shot leaves, the head stands at the fight's angle and is tipped onto the target
  for the barrel that fires; shots start at the real muzzle and run along the barrel; no shot is drawn thinner
  than about two pixels of the screen; nothing is shot at what stands under the gun's own barrel. The late-fight
  page does all of this (`src/rpg/live/crowd/guns.ts`, `shots.ts`, `aim.ts`): move that code, do not rewrite it.
- Budget for a whole frame at pixel ratio 2 with the shadow pass, late fight: at most about 250 draw calls and
  600k triangles, of which the towers at most 250k (24 towers), the enemies 200k, ground and scenery 60k, shots
  and decals 30k. JavaScript of the view at most 4 ms a frame beside the fight's own.
- Sharpness: `pixelRatioFor` and `nextSharp` of `src/rpg/live3d/math.ts` (at most 2 at the normal view, the
  device's own when zoomed in).
- three.js and the models are files beside `index.html`, never inside it. The game's main file must not grow by
  more than a few kB. The published artifact holds at most 512 files a version and has 491 pictures today: at
  most 10 new files.
- No balance changes: nothing under `src/rpg/sim`, `data`, `model` changes. The fight is read, never steered.

## Who builds what

**INTEGRATOR** owns `src/rpg/fight3d/index.ts`, `types.ts`, `view.ts`, `events.ts`; `src/rpg/game/view.ts`,
`stage3.ts`, `faces.ts`, the setting in `store.ts` and on the settings screen, the two lines in `main.tsx`;
`vite.rpggame.config.ts`; the removal of what is dead. FIRST, within half an hour: `types.ts` (`Ctx3`, `Layer`,
what a layer gets each frame and on each event, the scene groups, `muzzleOf`, `enemyTop`, `project`) and a
`view.ts` that already runs with empty layers, and the section "What the others read: INTEGRATOR" below. Then:
`View3` as a `BoardView` (renderer, the kit's light rig and tone curve, sharpness, the frame loop the game
drives, events routed to the layers as `src/rpg/view/events.ts` routes them), the loading (a chunk built apart
as `liveEngineApart` builds the old one: the single-file plugin inlines a plain dynamic import, so do not rely
on one), the setting and the fallback, the trial switch, FACES' stills switched on by the new setting. Removal:
the stopped BOARD agent's leftovers (the `towers3d` setting and its traces in `src/rpg/view/towers.ts`,
`view.ts`, `main.tsx`, `overlays.tsx`, the dropped `Stage3` parts of `src/rpg/live3d`), and the abandoned
device-picture prototype (`src/rpg/live/render`, `keep`, `index.ts`, `game.ts`, `src/rpg/live/page` except
`late.ts` and `late-towers.ts`, which the late-fight page uses and which move into `src/rpg/live/crowd/`;
`live-towers.html`, `vite.livetowers.config.ts`, `scripts/live-sizes.ts`, `scripts/live-look.ts`, the shelved
`art/kit/engine-quick.js` and its switch in `art/kit/engine.js`, the `Settings.towers` field and its tests),
with every test and page that remains still building. At the end: the browser checks (`scripts/checks/`) green
with "Pictures" exactly as before, and running with "3D" (say which pass and which need phase 3's work), and a
trial build made as the notes below say.

**CAMERA** owns `src/rpg/fight3d/camera.ts`, `pick.ts` and their tests: the overview rig (perspective, about 36
degrees, the plan's limits), today's zoom and pan through it (`zoomAt` keeps the ground point under the finger,
`panBy`, the clamps, the double tap), `pointAt` by ray, `clientOf(x, y, h)`, `tilePx(x, y)`, the lift as a view
offset, `orbitBy` and `resetView` ready for phase 3, the seat rig as a stub with its interface; picking of
towers and enemies in screen space. Pure maths under `bun test` (projection and its inverse at six camera
poses, the clamps, picking).

**GROUND** owns `src/rpg/fight3d/board.ts`, the ground picture and anything it needs under `art/rpg/world/`
that is new (existing art files are only read): the ground baked once without scenery
(`art/rpg/world/board.js`, `bakeBoard` with `groundOnly`; run the bake page as `art/rpg/README.md` says and ship
one picture of about 1280 x 1920), the foundry's scenery as real models through a 3D adapter of `foundry(B)`
(gate, walls, tanks, pylons, cabinets, beacons, landing pad, debris), merged, casting shadows; the land, haze and
sky around the board (from `src/rpg/live/field/main.ts`); and the ground decal batch with its users of this
phase: pads and build marks, ranges with the lit lane, the selection ring, the ghost's range.

**TOWERS** owns `src/rpg/fight3d/towers.ts`, `shots.ts`, and `src/rpg/live/crowd/guns.ts`, `shots.ts`,
`aim.ts` as their source (moved, the late-fight page then imports them from `fight3d`): one kit tower per
`TowerView` (form from `headSpec`, second weapon, growth by level, recoil, the lift when selected, the ghost
while placing and while a tower is dragged), instanced heads and bases, the aiming and the shots as the rules
above say, for every kind of shot the fight has (bullets, shells, missiles, rail and arc rays, beams and held
links, plasma shots, second-weapon rounds), plain but right, and `muzzleOf(towerId)` and the tower's top for
the others.

**SLIM** (the kit's agent, `src/rpg/live3d/**`, and one small, clearly marked detail switch where the art's
round parts are made, default unchanged): a light geometry for every tower combination for the overview, at
most about 10k drawn triangles a tower (24 towers at most 250k) and 2k in the shadow, by fewer segments on
round parts and by leaving out what cannot be seen at that size, with the silhouette and the lights kept; the
full geometry stays for stills and for the towers nearest the camera when zoomed in (and later the seat). Say
with pictures side by side what is lost. Build time per combination must stay in the tens of milliseconds.

**FOES** (the crowd's agent, `src/rpg/fight3d/foe-art.ts`, `crowd.ts`, new `bosses.ts`): what the fight shows
of an enemy beyond walking: a call for enemies that reach the gate (gone at once), the hit flash, frozen and
other tints, cloaked ones, tiers (size and a rim colour), shields as domes, spawning and splitting, the dying;
the six bosses with the parts of their phases; the size question as an option (the 2D view draws enemies 1.6
times their models; beside 3D towers true size may be right: default as the board today until the owner
decides). `enemyTop(e)` for the overlay.

**OVERLAY** owns `src/rpg/fight3d/overlay.ts` and its tests: the 2D canvas over the 3D one, drawn from projected
world points each frame: health bars and the crowd rules (`drawBars`, `markFront`), enemy marks, element meters,
status icons, the gate's bar, the tower marks and level pills (`marks.ts` `MarkArt`, `markPlan` reused
unchanged), damage numbers (the merge and cap logic of `numbers.ts`), warnings; sharp at every pixel ratio; it
reads positions through `Ctx3.project`, `muzzleOf`, `enemyTop` and the towers' tops only.

Each agent: no git (the lead commits); edit only your own files; what you need changed elsewhere goes into that
owner's section below and into your report; read a file again right before you change it; `bunx tsc --noEmit`
clean and the tests of your area green before you report. Headless Chromium here renders WebGL in software:
correct but a few frames a second, so judge by draw calls, triangles and the milliseconds of your own
JavaScript. Playwright is installed (`require('playwright')`, `chromium.launch()` with no options, never
`playwright install`); a test build is `VITE_QA=1 bunx vite build --config vite.rpggame.config.ts --outDir
<dir>` opened with `?qa`; a server is `node scripts/checks/serve.cjs <folder> <port>`, stopped by its own
process id. iPhones cannot draw into 32-bit float pictures (sampling a float texture is fine) and have 16
texture units a shader. Plain British English in every word a player reads, no dashes as punctuation, nothing
from existing games or films. Do not publish or deploy.

## Notes for the trial build (INTEGRATOR, and the lead)

The playable artifact holds 491 baked pictures and the page; a version may hold 512 files. A trial build is made
from a clean clone with `src/rpg/art/manifest.ts` of commit `0de62db` (so the page names only pictures already
there), `VITE_BOARD_DEFAULT=3d`, and at most 10 new files beside `index.html`.

## What the others read: INTEGRATOR

(INTEGRATOR writes this first.)

## What the others read: CAMERA

(CAMERA writes this.)

## What the others read: GROUND

(GROUND writes this.)

## What the others read: TOWERS

(TOWERS writes this.)

## What the others read: FOES

(FOES writes this.)

## What the others read: OVERLAY

(OVERLAY writes this.)

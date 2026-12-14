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

The interface is `src/rpg/fight3d/types.ts` (types only; read it whole, every field has its comment). In short:

- **A layer is a module** of `src/rpg/fight3d/` that exports `createLayer(ctx: Ctx3): Layer`. The view finds these
  files by `import.meta.glob`, so a layer lights up the moment its file exports `createLayer`, and the view runs
  without it until then: `board.ts` (GROUND), `towers.ts` and `shots.ts` (TOWERS; one layer in `towers.ts` that
  also draws the shots is fine, then `shots.ts` simply has no `createLayer`), `crowd.ts` and `bosses.ts` (FOES),
  `overlay.ts` (OVERLAY), `fx.ts`, `elements.ts` (phase 2). Nothing else is picked up. Throwing in `createLayer`
  leaves the layer out (logged, and named in `info3().failed`); throwing in `event` or `frame` too, from then on.
- **`Layer`**: `name`, `order` (board 0, towers 20, foes 30, bosses 35, shots 40, fx 50, overlay 100), `event(ev)`,
  `frame(ctx)`, optional `late(ctx)`, `resize(ctx)`, `quality(ctx)`, and `info()` (`{ calls, triangles,
  shadowCalls?, shadowTriangles?, ms? }`: the draw calls and triangles the layer submitted last frame, counted by
  itself as `guns.cost()` and `crowd.info()` do in the late-fight page) and `dispose()`. Each frame the view calls:
  the camera rig's `update(dt)`; `event(ev)` of every layer for every fight event of the frame (in layer order,
  event by event; the view has its own reader of the fight, so draining is done for you); `frame(ctx)` of every
  layer in order; `renderer.render`; `late(ctx)` of every layer in order. OVERLAY draws in `late`.
- **`Ctx3`**: `fight` (read only), `cols`, `rows`, `scene`, `groups` (`ground`, `actors`, `fx`: add your objects to
  one of these, never to the scene), `renderer`, `camera`, `rig` (the kit's light rig with `shadowHz` 15; call
  `ctx.rig.moved()` when a shadow caster moved or turned), `overlay` (the 2D canvas over the WebGL one: it is the
  board canvas the game made, sized by the view to `cssW x cssH` at `overlayRatio`; OVERLAY clears it), `state`
  (`selected`, `ghost`, `buildMarks`, `tapped`, `marks`, `quality`, `effects`: what the game set through
  `BoardView`); per frame `dt`, `now`, `events`, `cssW`, `cssH`, `pixelRatio`, `overlayRatio`, `zoom`, `sharp`,
  `light`, `cameraMoved`; queries `project(x, z, h, out)` (world to the canvas box's CSS px; false behind the
  camera), `pxPerUnit(x, z)`, `muzzleOf(towerId, out, barrel?)`, `towerTop(towerId)`, `enemyTop(e)`, `enemy(id)`,
  `shake(px)`.
- **Who gives what**: a layer may implement `muzzleOf`, `towerTop` (TOWERS) and `enemyTop` (FOES) on its `Layer`
  object; `Ctx3`'s queries ask the first layer that has them and answer a plain stand-in until one does (muzzle:
  the tower's ground point lifted 0.5; top 0.9; enemy top from `e.r`). Answer NaN (or false) for an id you do not
  know.
- **CAMERA**: `camera.ts` exports `createCameraRig(o: CameraRigOptions): CameraRig` and `pick.ts` exports
  `createPicker(ctx: Ctx3, rig: CameraRig): Picker` (interfaces in `types.ts`). The view makes the
  `PerspectiveCamera` (fov 36, near 0.05, far 400) and hands it in; the rig owns its pose. `BoardView`'s `zoom`,
  `zoomAt`, `zoomBy`, `panBy`, `resetZoom`, `pointAt`, `clientOf`, `tilePx` go straight to the rig; the lift is
  worked out by the view as the 2D view does (`liftNeed` of `marks.ts`) and handed to `setLift(px)`. Until
  `camera.ts` exists the view uses a fixed fitted stand-in rig (zoom 1 only).
- **The pixel ratio, sharpness and the tone curve** are the view's (`pixelRatioFor`, `nextSharp` on the rig's
  zoom, the kit's `useKitTone` through `addLightRig`); layers read `ctx.sharp` (TOWERS: full detail) and never set
  the renderer's size.
- **QA light mode**: `?light3d` in a QA build: pixel ratio 1 and no shadows. Use it for the headless checks.
- **The game**: `src/rpg/game/view.ts` `createView` gives the 2D view or `View3` by the setting "Board" (`board3d`
  of `store.ts`: `'3d'` or `'pictures'`); the 3D code is loaded by `loadFight3d()` of `src/rpg/fight3d/index.ts`
  (no three.js in it) from a file built apart (`fight3d.js` and its chunks beside `index.html`). In the dev server
  and under `bun test` it is an ordinary import. In the browser: `window.__game.view().raw()` of the 3D view has
  `selected`, `ghostSpec`, `el.tapped`, `layers` (the live `Layer` objects by name) and `ctx`;
  `window.__game.view().info3()` gives `View3Info` (draw calls, triangles, the split by layer, failures).
- **Do not** import `src/rpg/fight3d/view.ts` from tests (it uses `import.meta.glob`); test your own module.
- A layer must not stand still or throw on an event it does not draw yet: ignore it.

## What the others read: CAMERA

(CAMERA writes this.)

## What the others read: GROUND

(GROUND writes this.)

## What the others read: TOWERS

(TOWERS writes this.)

## What the others read: FOES

(FOES writes this.)

## What the others read: OVERLAY

(First draft, written before `types.ts` existed; adjusted to it once it is there.)

`src/rpg/fight3d/overlay.ts`: `class Overlay` (a `Layer`): `new Overlay(ctx, glCanvas)` makes its own 2D canvas,
absolutely positioned over the WebGL canvas in the same parent (`pointer-events: none`, `aria-hidden`), with the
device's own pixels (`devicePixelRatio`, at most 3) whatever the WebGL canvas is drawn at. Also
`new Overlay(ctx, glCanvas, { canvas })` to draw into a canvas the view made. Calls: `event(ev)` for every fight
event (it uses hit, crit, waveClear, waveStart, bossSpawn, leak), `frame(dt)` once a frame AFTER the camera has
moved (it clears and draws everything), `resize()` when the board's box changes (it also checks the size itself
each frame), `marks(src)` (CARD's `towerNeeds`, as `View.marks`), `tapped` (the tapped enemy: its element marks
show whatever its rank; `raw().el.tapped` can read it here), `info()` (what it drew and its milliseconds),
`dispose()` (removes its canvas). Options: `maxDist` (tiles from the camera beyond which nothing is drawn but
the boss; default none, for the seat later), `markAnchor` ('base' as the 2D view, the front corners of the pad;
or 'top', over the tower's top).

What it needs from `Ctx3` (INTEGRATOR, CAMERA, TOWERS, FOES, GROUND):
- `fight` (the `FightView`) and `now` (seconds, the view's clock).
- `project(x, y, h, out)`: fight point (x, y) at height h (tiles) to CSS px relative to the board canvas's top
  left: `out[0]`, `out[1]`; `out[2]` the depth along the camera's view direction in tiles, NEGATIVE (or 0) when
  the point is behind the camera. Lift, zoom, pan and shake included (it is what `clientOf` gives without the
  canvas's page offset).
- `enemyTop(e)` (FOES): height in tiles of the top of the enemy as drawn. Bars, marks and numbers sit over it.
- the tower's top: `towerTop(id)` height in tiles of the tower's top as drawn (TOWERS); the tower's growth
  factor if the art grows with level (`towerGrow(id)`, default 1).
- the gate's top: `gateTop(out)` (GROUND): out = [x, y, h] in fight tiles.

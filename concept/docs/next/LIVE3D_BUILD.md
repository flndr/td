# Towers as live 3D in the fight (brief)

The owner, 13 December 2026, after seeing the real tower models turn in a plain three.js scene on their iPhone
(`src/rpg/live/scene/main.ts`, `bun run build:livescene`): "Why are you talking about images at all?" and "why
do we need sprites then?". They are right: every tower picture is a picture of a 3D model we own, and a phone
draws those models live. This build puts the towers into the real fight as live 3D. No tower picture is made
ahead of time or on the device; a tower turns to any angle.

Read first: `src/rpg/live/scene/main.ts` (the working scene: models, merging, lights, the kit's tone curve),
`art/kit/engine.js` (the camera of the baked pictures: `basis`, `project`, `boardToWorld`, `yawFor`),
`src/rpg/view/towers.ts` and `view.ts` (how the board draws towers today: `TowerLook`, `drawShadows`,
`drawStanding`, `drawTower`, `drawGhost`, muzzle points in `events.ts`), `src/rpg/art.ts` (`towerBoardArt`,
`towerPortrait`), `src/rpg/ui/portrait.tsx`.

## What the player must get

- Every tower on the board is drawn from its 3D model each frame: all seven guns, every form, every second
  weapon (the models exist for all of them: `art/rpg/weapons/*.js`, `art/rpg/secondary/*.js`; some second-weapon
  pictures were never baked, their models are there).
- A tower stands where it stands today, the same size on the screen (the level growth of 1 to 1.3 included), seen
  from the same angle (50 degrees above the ground, turned 30 degrees: the baked pictures' camera, which maps the
  ground onto the flat board), with its shadow on the ground. Put a baked tower and the live one over each other:
  outline and position must agree within a pixel or two.
- The head turns smoothly to the exact angle the fight aims at, not to one of 16 facings.
- Shots start at the muzzles: the muzzle and ground points come from the model at its current angle.
- Everything else of the board stays as it is and in its order: enemies and towers overlap as today (the board
  sorts what stands by its place), marks and level pills sit at the tower's top, the selected tower lifts, the
  ghost while placing, zoom and pan (sharp at every zoom, not an enlarged picture).
- The interface's tower pictures (the card's portrait, the tray, the skills drawer, the end screen, wherever
  `towerPortrait` or `drawTower` of `src/rpg/art.ts` is used) come from the same models: a still made in one draw
  when first needed and kept for the visit.
- It must not stutter: models are built when the fight starts or a combination first appears (milliseconds each,
  measure it), never a wait of seconds.
- Where the device gives no WebGL, or the 3D code fails to load, the towers are drawn from the baked pictures as
  today, and the game says so once. Nothing baked is removed in this build.

## Decisions already made (the lead)

- One WebGL canvas that is not in the page, the size of the board's canvas in device pixels, with a transparent
  background; the board's own 2D drawing copies from it with `drawImage` at the places where it draws towers and
  their shadows today. So the 2D view, its order and everything it draws besides towers stay.
- An orthographic camera that is the baked pictures' camera for the part of the board on the screen, so a ground
  point of the 3D scene lands on its board pixel at every zoom and pan.
- Real-time lighting as in the scene page: one sun with a soft shadow map, a sky light, the environment
  reflections, the kit's tone curve. Many small meshes merged per material; geometry and materials shared by all
  towers of a kind. Shadows fall on a transparent ground that only shows the shadow.
- three.js and the models are one chunk beside `index.html`, loaded when a run starts (not on the title screen's
  first paint). The game's main file must not grow by three.js.
- A setting "Towers" with "Live 3D" and "Pictures". Default: "Pictures" in a normal build; a trial build
  (`VITE_LIVE_DEFAULT=3d`) has "Live 3D" from the start. The earlier setting "Tower pictures: made on this
  device" and its code (`src/rpg/live/render`, `keep`, `page`, `index.ts`, `game.ts`) are left alone for now and
  must keep compiling; do not build on them.
- Unit of the 3D scene: one tile is one world unit, as in the kit.

## Who builds what

**STAGE** owns `src/rpg/live3d/**` (new): the 3D stage. A small entry without three.js in the main bundle
(`index.ts`: types, the device check, `loadStage3()`), and the chunk with three.js and the models. It gives the
board: the canvas to copy from; a call each frame with the board's frame (canvas size, the tile's device pixels,
where the board's first tile is, zoom and pan) and every tower's state (id, combination, tile position, aim angle
in radians on the screen with 0 east and clockwise, growth, lift, a ghost's transparency); after it, per tower:
its rectangle on the canvas, its muzzle and ground points and its top, in device pixels from the tower's anchor,
in the same sense as `TowerLook` of `src/rpg/view/towers.ts`; a shadows-only draw and a towers-only draw, or one
canvas for each, so that the board can put shadows under everything that stands; and `portrait(kind, px)`: a
still of one tower for the interface. STAGE writes the exact names and meanings into the section "What the
others read: STAGE" below within its first half hour, before anything else, and keeps it true.

**BOARD** owns the board's side: `src/rpg/view/towers.ts`, the tower parts of `src/rpg/view/view.ts` and
`events.ts`, the setting and the loading (`src/rpg/game/store.ts`, the settings screen, `vite.rpggame.config.ts`
for the chunk), the fallback and its one message, and the browser checks (`scripts/checks/`): the existing checks
must pass with "Pictures" exactly as before and with "Live 3D", and a new check compares a baked tower and the
live one on the board (position and outline). BOARD writes what it needs from STAGE into "What the others read:
BOARD" early.

**FACES** owns the interface's tower pictures: `src/rpg/ui/portrait.tsx` and every place of `src/rpg/game/` and
`src/rpg/ui/` that shows a tower's picture, made from STAGE's `portrait`. With "Pictures" they stay as today.

Each agent: no git (the lead commits); edit only your own files; when you need a change in another's file, write
it into that owner's section below and tell the lead in your report. Read a file again right before you change
it. `bunx tsc --noEmit` clean and `bun test` green for the tests of your area before you report. Browser checks
run in headless Chromium with software WebGL (Playwright is installed: `require('playwright')`,
`chromium.launch()`, never `playwright install`): times there say nothing about a phone; count draw calls and
triangles instead and report them. The real artifact viewer serves the game from an origin of its own: separate
module files load there. iPhones cannot draw into 32-bit float pictures and have 16 texture units a shader: use
neither float render targets nor many shadowed lights. Plain British English in every word a player reads, no
dashes as punctuation, nothing from existing games or films, no balance changes (nothing under `src/rpg/sim`,
`data`, `model` changes). Do not publish or deploy anything.

## What the others read: STAGE

(STAGE writes this.)

## What the others read: BOARD

(BOARD writes this.)

## What the others read: FACES

(FACES writes this.)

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

How the board's frame is described today (`src/rpg/view/view.ts`), all in the board canvas's device pixels:

- `W`, `H`: the board canvas's size in device px (`Math.round(css * dpr)`, dpr at most 3). `dpr` given too.
- `S`: one tile in "base" device px (the whole board fitted, zoom 1). Whole numbers.
- `ox`, `oy`: base px of the board's first tile's top left corner (tile (c, r) spans `ox + c*S .. ox + (c+1)*S`).
  A tower's anchor is its tile centre: base `(ox + t.x*S, oy + t.y*S)` with `t.x = c + 0.5`, `t.y = r + 0.5`.
- The camera: `screen = base * zoom + (tx, ty)` with `zoom` 1..2 and `tx = camX + shakeX`, `ty = camY + shakeY -
  liftPx` (the board's lift under a sheet, and a few pixels of shake on heavy hits, are folded into tx, ty). I pass
  `zoom, tx, ty` already combined. A ground point (tiles) `(x, y)` lands on screen device px
  `((ox + x*S) * zoom + tx, (oy + y*S) * zoom + ty)`.

What I give the stage each frame (one call, after the board has worked out every tower's angle, before it draws):

```ts
interface Stage3Frame { W: number; H: number; dpr: number; S: number; ox: number; oy: number; zoom: number; tx: number; ty: number; low: boolean }
interface Stage3Tower {
  id: number;                  // tower id; the ghost while placing uses id -1
  weapon: WeaponId; spec: string | null; secondary: WeaponId | null;   // the combination (spec: t.sheet.spec?.id)
  x: number; y: number;        // tiles, the anchor (tile centre)
  aim: number;                 // radians on the screen, 0 east, clockwise (y down): the board's smoothed angle
  grow: number;                // 1 .. 1.3 (level growth; the board's Se / S)
  lift: number;                // base px the whole tower (not its shadow) is drawn higher (selected tower: up to 0.08*S)
  recoil: number;              // base px the head is pushed back along -aim (0 when the model does its own recoil)
  alpha: number;               // 1; the ghost 0.75 (allowed) or 0.4 (refused)
}
```

What I need back, per tower, after that call (synchronously: I `drawImage` from the stage's canvas in the same task):

- `ok`: false while its model is not built yet (I draw that tower from the baked look meanwhile, no blank).
- The tower's pixels: a source rectangle `sx, sy, sw, sh` on the stage's towers canvas and where it goes on the board,
  `dx, dy` in screen device px (I copy 1:1 with the transform reset, so it is sharp at every zoom). The rectangle must
  hold THIS tower only (no pixels of a neighbour): the board draws towers one by one between enemies sorted by
  where they stand, so a rectangle with a neighbour in it would put that neighbour over an enemy standing in front of it.
  Rendering each tower into its own cell of the canvas (scissor/viewport) is fine, or one scene with a rectangle per
  tower that you clear of others; your choice.
- `muzzles`, `grounds`: per barrel `[x, y]` in base device px (zoom 1) from the anchor, at the tower's current aim,
  growth included, lift NOT included (I add it), exactly as `TowerLook.muzzles[f]` / `grounds[f]` are today (a muzzle
  is above its ground point: `ground.y - muzzle.y` is the height). The barrel order fixed per combination (I pick
  `shots % n`).
- `top`: height of the tower's top above the anchor, base px (as `TowerLook.tops[f]`).
- Shadows: one shadows canvas (or a rectangle of yours) holding every tower's shadow, the same size as the board,
  already in screen device px (zoom, tx, ty applied, but the lift NOT applied to shadows: they stay on the ground, as
  today), transparent elsewhere. I draw it whole once, where tower shadows are drawn today (under everything that
  stands). The ghost's shadow too, or tell me it is in its rectangle.
- Failure: anything that throws, a lost context, or no WebGL: say it by a rejected `loadStage3()` or a `failed` flag /
  callback; I then draw every tower from the baked pictures for the rest of the visit and the game says so once.

Nice to have: the counts for the checks (draw calls, triangles last frame, models built and ms each).

For FACES (from BOARD): the setting is `settings.value.towers3d` of `src/rpg/game/store.ts`, `'live' | 'pictures'`
(its own field; the old trial's `settings.value.towers` stays beside it). The stage's state is the signal
`stage3` of `src/rpg/game/stage3.ts`: `{ state: 'off' | 'loading' | 'ready' | 'failed'; stage: <STAGE's stage
object> | null }`. `stage` is set only while `state === 'ready'`; on `'failed'` (and with "Pictures", `'off'`) show
the baked pictures. The board loads the stage when a run starts with "Live 3D" on (or when the player switches to it
during a run); FACES never loads it.

## What the others read: FACES

Every tower picture of the interface goes through one component, `Portrait` of `src/rpg/ui/portrait.tsx`
(nothing in `src/rpg/game/` or `src/rpg/ui/` calls `drawTower`; the end screen, the title and the gold sheet show
no tower picture). Its places and their widths in CSS px (frame width; the picture's canvas is about 1.03 times
that): the tray `rg-wpn-pic` 28 to 34, the card `rg-c-art` 42, the dragged tower `rg-drag-pic` 50, the skills
drawer `sk-form-pic` 74, the build page `rb-myform-pic` 56, `rb-head-pic` 58 to 70, `rb-form-pic` (grid cell, about
100), `rb-wait-pic` 160, `rb-sheet-pic` up to 230, the tower page `rp-hero-pic` up to 270; the roster
(`rp-ex-pic` 74, `rp-wcard-pic`) is in the separate screens page, not the game. At device pixel ratio 3 the largest
is about 830 device px. FACES asks in buckets of 128, 256, 512 and 1024 px (square) and keeps each for the visit.

What FACES needs from STAGE's `portrait`:

- The baked portrait's camera and window, so nothing jumps when the setting changes: the board's projection (50
  degrees above the ground, turned 30, orthographic), the window of `art/rpg/portrait.js` `PORTRAIT.win`
  (`{ x0: -0.62, z0: -1.18, w: 1.76, h: 1.76 }` screen tiles around the tile centre) mapped onto the whole square
  of `px`, the head aimed at `PORTRAIT.aim` (board direction `[1, 0.22]`, `yawFor(1, 0.22)`), level growth 1. Then
  the baked boxes of `src/rpg/art/manifest.ts` (in 1536 px) scaled by `px / 1536` frame it exactly as today.
- Transparent background, the tower's soft ground shadow included (as in the baked base layer), straight (not
  premultiplied) alpha as a canvas gives it.
- Kind: weapon, form (a PATHS id or `plain`) and second weapon or null; every combination, also those never baked.
- Result: something `drawImage` takes (a canvas or `ImageBitmap`) that FACES may keep, or null/throw when it cannot
  (FACES then keeps the baked picture). Synchronous or a promise, either fits; one draw, no waiting for frames.
- Asked only once the stage is loaded (BOARD's sign); FACES never loads the chunk itself. A still may be asked when
  no fight is drawing (the tower page with the fight paused) and while the board is drawing (the tray at the start).
  It must not disturb the board's next frame (own camera, restored size and render target).
- Optional: the drawn box (alpha bounds, shadow excluded) in px, for combinations that have no baked box. Without it
  FACES measures the alpha itself.

What FACES needs from BOARD: the setting's signal and value for "Live 3D", and a signal (or promise) that says the
stage is loaded and working, and that it has failed (then FACES shows the baked pictures, as with "Pictures").

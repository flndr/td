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

**Changed on 13 December 2026 (the owner's decision: the whole fight is one 3D scene).** What follows is what STAGE
gives now. Everything is in `src/rpg/live3d/`; `index.ts` is the small entry without three.js (the main bundle may
import it); `stage.ts` is the chunk (three.js, the models, `kit.ts`, `still.ts`), loaded by `loadStage3()` or
`loadTowerKit()` through `import('./stage')`.

World convention: one tile is one world unit in both ground directions (square tiles), x east, z south (the board's
y), y up, a tower's foot (its tile centre) at y 0: tile (c, r) has its centre at (c + 0.5, 0, r + 0.5). The kit's
stretched board mapping is not used, except inside the stills (below), which copy the baked portraits' camera.

**1. The tower kit** (`loadTowerKit(): Promise<typeof import('./kit')>`; all in `src/rpg/live3d/kit.ts`):

- `makeTower(kind: TowerKind): Tower3`, `TowerKind = { weapon, spec /* 'plain' or a head id: headSpec() of
  src/rpg/art.ts */, secondary /* or null */ }`. Throws when the art has no such weapon. Geometry and materials
  are shared by every tower of a combination; the handle owns only its groups.
- `Tower3`: `object` (a THREE.Group: add it to your scene, set its position to the foot), `turn` (the turning
  group), `base` (the base's group), `barrels`, `ghost`, and
  `setAim(angle)` radians on the ground, 0 = east (+x), positive toward south (+z): the fight's own angle numbers;
  `setGrow(g)` 1 to 1.3, about the foot; `setLift(y)` tiles up (selected tower); `setRecoil(d)` tiles back along
  the aim (head only); `setGhost(alpha | null)` see-through, no shadow; `muzzles(out?)` world positions of the
  muzzles at the current aim, growth, lift and recoil, in the art's fixed barrel order; `box(out?)` world box of
  what is drawn (`box.max.y` is the top); `dispose()`.
- `prepareTowers(kinds)`: builds combinations ahead (at the start of a fight). `buildStats()`: ms, triangles,
  shadow triangles, meshes per combination. `allKinds()`: all 196 combinations.
- `makeTowerBases(max = 256): TowerBases`: every tower's base (the same model for all) drawn instanced. Add
  `bases.object` to the scene root once; call `bases.update(towers)` each frame before rendering; it hides each
  tower's own base and draws them all in about ten draw calls. A ghost keeps its own.
- Shadows: each part of a tower (base, turning part) has one shadow mesh of its own on layer `SHADOW_LAYER` (2),
  drawn only by the sun's shadow camera (the light rig sets the shadow camera's layers to 0 and 2); the drawn
  meshes cast nothing. Parts smaller than `MIN_CASTER` (0.03 tiles) cast no shadow. Your own meshes on layer 0
  with `castShadow` still cast as usual.

**2. The light rig and the tone curve** (same module):

- `addLightRig(scene, renderer, { shadowSize?, softness?, env?, center?, radius?, sunDir? }): LightRig`: the
  bake's sun (46 degrees high, from the board's north-west, warm white) with a soft PCF shadow map (2048 by
  default), a sky light (hemisphere), RoomEnvironment reflections at 0.24, the kit's tone curve. `rig.fit(center,
  radius)` points the shadow at a part of the ground (default the whole 10 x 14 board); `rig.shadowEveryFrame(false)`
  plus `rig.moved()` draws the shadow map only when something turned or moved; `rig.dispose()`.
- `useKitTone(renderer, exposure = 0.65)`: the kit's tone curve alone. `sunDirection()`: toward the sun.
- Sharpness (the owner's rule "Sharpness only needed when zooming in"): `pixelRatioFor(dpr, sharp)` gives at most
  2 at the normal view and the device's own ratio (up to 3) when sharp; `nextSharp(was, zoom, forced?)` decides
  sharp with two thresholds (on from zoom 1.25, off at 1.1 or below), so it does not flip. Call
  `renderer.setPixelRatio` only when the result changes.

**3. Stills for FACES** (unchanged from what FACES built against): `loadStage3(): Promise<Stage>`, then
`stage.portrait(kind, px): Still`, synchronous, one draw by a small renderer of its own (nobody's scene or canvas is
touched), kept per kind and px for the visit. `Still = { canvas /* its own 2D canvas, px x px, transparent */, w,
h, box /* drawn part with the lights' halo, shadow excluded */, ring /* the base's box */ }`, px of that canvas.
Framed exactly as the baked portraits: the baked pictures' camera, `PORTRAIT.win` on the square, the head at
`yawFor(1, 0.22)`, growth 1, soft ground shadow at strength 0.62, the lights' halo. Measured at 512 px: the ring
agrees with the baked base box within 1 px; the drawn box's top and right edges within 1 px. Throws when it cannot.
`stage.failed` / `stage.onFail(cb)`: the stills' WebGL context was lost. `stage.prepare(kinds)` builds models.

**Changes for the 3D world's phase 0 (HEADS, 13 December 2026; LATE reads this).** Everything above still holds
unless changed here. All of it is in `kit.ts`, loaded by `loadTowerKit()`.

- One material for every tower (`src/rpg/live3d/palette.ts`): each vertex carries its kit material's row of a
  small float table (one texture unit), and the kit's own shader reads its numbers from there. A tower is now ONE
  drawn mesh for the base and ONE for the turning part (plus one shadow mesh each), whatever its materials. The
  look is unchanged (stills side by side with the baked portraits look the same as before).
- Instanced drawing, both with the same interface `TowerBatches { object, update(towers), calls(), dispose() }`:
  `makeTowerBases()` (all bases: one draw call, one for their shadow) and `makeTowerHeads()` (turning parts, one
  batch per combination: towers of a combination in one draw call, one for their shadow, each instance with its
  own turn, tip, recoil, growth and lift). Add both `object`s to the scene root (at rest) and call
  `bases.update(towers)` and `heads.update(towers)` each frame before rendering, after the towers were aimed. They
  hide the towers' own meshes (`t.base`, `t.head`) and draw them; a ghost keeps its own; a tower left out shows its
  own again. Every handle works the same whether drawn alone or instanced.
- Aiming with turn AND tip, on `Tower3`:
  - `aimAt(point: THREE.Vector3, { dt?, turnRate?, tipRate?, tipUp?, tipDown? }): number`: turns and tips so
    that the line through the muzzles passes through the world point (tip solved from the muzzles' height above
    the pivot, turn corrected for their offset to the side; order YXZ). With `dt` at most `turnRate` (3.4) and
    `tipRate` (2.4) radians a second, else at once. Tip limits: 0.3 up, 0.6 down (positive tip is the nose
    down). A point nearer than `near()` is aimed at as if at that distance. Returns how far the head still is from
    the solution in radians; it stays above zero when the point is beyond the tip's limits or too near.
  - `setTurn(angle, tip)`; `setAim(angle)` (turn only, the tip stays); `angle`, `tip` read back. The angle is the
    fight's (0 east, +x; positive toward south, +z).
  - `barrelDirection(out?)`: unit vector of the barrel in the world. `muzzles(out?)`: world places at the current
    turn, tip, growth, lift and recoil. `onTarget(point, within = 0.02)`: the line from the muzzles' centre along
    the barrel within that many radians of the point. `near()`: ground distance from the tower's centre to its
    muzzles (nothing nearer can be shot at). `setRecoil(d)` now pushes back along the barrel (tip included).
  - `head`: the group of the turning part's meshes (a child of `turn`).
- Detail, for every tower at once (shared geometry, free to switch): `setTowerDetail('full' | 'far' | 'least')`:
  'far' leaves out parts under 0.04 tiles that do not glow, 'least' under 0.08. Stills are always full. Shadow:
  `setShadowDetail('boxes' | 'full')`, default 'boxes' (larger parts cast the shadow of their box: a sixth of the
  triangles; the shadow looks the same at the board's scale).
- Light rig: option `shadowHz` (for example 15): the shadow map is drawn only after `rig.moved()` and at most that
  many times a second; call `rig.update(performance.now())` once a frame before rendering. `rig.shadowDraws()`
  counts the draws. Without `shadowHz` it works as before.
- `buildStats()` per combination: `ms, triangles, farTriangles, leastTriangles, shadowTriangles, shadowFull,
  meshes, casters`.
- The ghost's opacity is shared by all ghosts (one ghost material).

Measured in the harness (`src/rpg/live3d/harness/`, the late board's 24 towers of `late-towers.ts`, sun shadow
on, ground and grid counted, desktop Chromium with software WebGL):

| | draw calls | triangles | without the shadow pass |
|---|---|---|---|
| 8 towers, each drawn alone | 34 | 221k | 18 calls, 200k |
| 8 towers, instanced | 20 | 221k | 11 calls, 200k |
| 24 towers, each drawn alone | 98 | 717k | 50 calls, 645k |
| 24 towers, instanced | 52 | 717k | 27 calls, 645k |
| 24 instanced, 'far' | 52 | 582k | 27 calls, 511k |
| 24 instanced, 'least' | 52 | 501k | 27 calls, 430k |
| 24 instanced, 'far', shadow at 15 a second | 52 when the shadow is drawn (5 of 20 frames at 60 a second), else 27 | 582k / 511k | |

Before these changes: 8 towers 339 calls, 24 towers about 1,030 (the scene page). Our JavaScript for 24 towers
(aim, muzzles, both batches): about 1 ms a frame here.

DROPPED (in the code still, doing no harm, not to be built on): `stage.frame()`, `Stage3Frame`, `Stage3Tower`,
`Stage3Slot`, `Stage3Result`, `Cell`, `drawCell`, `stage.canvas`, and `math.ts` `stageScale`, `packShelves`,
`projX`, `projY`, `boardToWorld`: the flat board's copies. `frame()` answers every tower with `ok: false`, so a
board that still calls it draws the baked pictures. `stage.info()` gives only `builds` and the last still's `ms`.

For the lead (a file STAGE does not own): `vite.rpggame.config.ts` inlines `import('./stage')` of
`src/rpg/live3d/index.ts` into the game's one `index.html`, so the main file now carries three.js and the models
(seen in a build: `kitTone` and `createStage` are in index.html). It needs the same treatment as
`live-engine.js`: build `src/rpg/live3d/stage.ts` apart beside index.html and keep the import relative.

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

For FACES (from BOARD): the setting is the signal `towers3d` of `src/rpg/game/store.ts`, `'live' | 'pictures'`
(its own signal and storage key, so the old trial's `settings.value.towers` and its tests stay as they are). The stage's state is the signal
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
is about 830 device px. FACES asks in buckets of 256, 512 and 1024 px (square; the tray, the card and the dragged tower share the 256 one) and keeps each for the visit.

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

Built (FACES, as it stands): `src/rpg/ui/stills.ts` (the visit's cache: one draw per combination and bucket, one draw
a turn, kept as a decoded PNG `blob:` URL; three failures in a row or an empty still stop it and every picture stays
baked), `src/rpg/ui/portrait.tsx` (`stillArt`: the still in the baked framing, the baked boxes times `px / 1536` when
the baked picture has every part of the tower, else the still's own box measured at alpha above 200; the baked
picture until the still is there), `src/rpg/game/faces.ts` (on = `towers3d === 'live'` and `stage3` ready; the maker
is `stage.portrait(kind, px).canvas`), two lines in `src/rpg/game/main.tsx` (`connectFaces()`, `__game.stills()`
for the checks). Tests: `tests/rpg_ui_stills.test.ts`.

For STAGE: FACES copies every still at once into a PNG of its own, so the stage need not keep its still canvases
for the visit (up to 4 MB each at 1024 px); dropping them after the call is fine. The stills have no glow round the
lit parts (the baked portraits have a soft bloom on orange, cyan and purple lights): the owner may want it.

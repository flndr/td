# The 3D world, phase 0: can the owner's phone hold a late fight? (brief)

Read first: `concept/docs/next/WORLD3D_PLAN.md` (the whole plan; this is its phase 0), `concept/docs/next/
LIVE3D_BUILD.md` section "What the others read: STAGE" (the tower kit and light rig that exist in
`src/rpg/live3d/`), `src/rpg/live/field/main.ts` (the lead's first-person preview: board picture on the ground,
lane, enemy poses, the seat, guns that turn AND tip, shots along the barrel).

## The question this phase answers

A late fight has up to 24 towers and a few hundred enemies. On the owner's iPhone the plain scene ran at 58
frames a second with 8 towers at device pixel ratio 3 (340 draw calls, 359k triangles a frame with the shadow
pass). Nothing larger has been measured there. Before the fight's drawing is rebuilt, a page for the phone must
show the REAL late fight in 3D and say: frames a second, the slowest frames, draw calls, triangles. If the phone
holds it, the rebuild goes ahead as planned; if not, we learn here what must be thinned.

Budget for a whole frame at pixel ratio 2, shadow pass included: at most about 450 draw calls and 700k
triangles; enemies at most about 60 draw calls and 250k triangles for 300 enemies.

## The page: `src/rpg/live/crowd/`

`live-crowd.html`, `vite.livecrowd.config.ts` (one file, as `vite.livefield.config.ts`), `bun run
build:livecrowd` into `dist-livecrowd/index.html`, `dist-livecrowd/` in `.gitignore`.

- The real fight: the game's own simulation stepped each frame, a late board of 24 towers in a late wave, the
  way the comparison page's stutter test set one up (`src/rpg/live/page/stutter.tsx`, `late.ts`,
  `late-towers.ts`: `createTestFight`, 24 towers, wave 92, speed 2). Nothing under `src/rpg/sim`, `data`, `model`
  changes. Enemies, their positions, walk phases, deaths, the towers' aim angles and their shots come from the
  fight; the page only draws.
- Ground: the board picture flat on the ground as in the field preview (one tile is one unit, x east, z south,
  y up), the haze, sky and far blocks of the preview.
- Towers: the kit, with instanced bases and instanced heads (HEADS builds those). Heads turn to the fight's aim
  angle and tip down onto their target; see "Aiming" below.
- Enemies: the crowd (CROWD builds it).
- Shots: plain for now, but right: a bolt or ray from the tower's real muzzle along the barrel's line to the
  target (the fight's `fire` events and projectiles say who shoots whom). No element effects, no numbers.
- Cameras: the overview (one finger circles, two fingers move and zoom, as the previews) and the seat on a tower
  (tap a tower; the camera looks at what the tower aims at; Previous, Next, Overview), taken from the field
  preview. No "I aim": in the game the tower aims.
- Read-out: frames a second (mean of the last second), the slowest frame of the last five seconds, draw calls,
  triangles, enemies alive, towers, pixel ratio. A button "Copy the numbers" puts a text with these and the
  device's description (user agent, screen, WebGL renderer string) on the clipboard, with a text box as fallback.
- Buttons to load the phone: enemies as the fight has them / twice / three times (extra copies of living enemies
  drawn beside them, marked in the read-out, so that 300 and more can be tried in any wave); shadows on and off;
  sharpness auto (the owner's rule: full device pixels only when zoomed in or seated; `pixelRatioFor`,
  `nextSharp` of `src/rpg/live3d/math.ts`), 1x, 2x, 3x; thinning on and off (CROWD's levels of detail).
- `window.__crowd.info()` for checks: the same numbers.

## Aiming (the owner's words after the first preview: "the tower should aim directly at enemies. Projectiles
should come straight out of the gun and not in weird angles.")

A tower's head must turn (yaw) AND tip (pitch) so that the line through its muzzles passes through its target on
the ground; a level barrel shooting downwards at an angle is wrong. The field preview does it: `aimAt` in
`src/rpg/live/field/main.ts` (the tip solved from the muzzles' height above the pivot), shots only when the
barrel is on its target, bolts that leave each muzzle along the barrel's line, nothing shot at what stands under
the gun's own barrel. The fight gives the angle on the ground (yaw) and the target; the tip is the view's, from
the target's place and height. The kit's tower handle gets this (HEADS): aim at a world point, the barrel's
direction, the muzzles' world places at the current turn and tip; the instanced heads the same.

## Who builds what

**CROWD** owns `src/rpg/fight3d/foe-art.ts`, `src/rpg/fight3d/crowd.ts`, their tests, and a script
`scripts/foe-tris.ts` that builds every enemy and boss pose without a browser and prints triangles, materials
and build time per kind. The pose library: every kind of `art/rpg/world/army.js` (and the offspring and bosses
it names), `frames` poses each, every pose ONE geometry with ONE material (colours, emissive, roughness and
metalness carried per vertex; one material for all enemies if possible), built on demand for the kinds a wave
needs, in slices. The crowd: one instanced batch per kind, pose and level of detail; per enemy: place, heading,
size (tiers), hit flash, tint (frozen and the like), fading in and out; blob shadows instanced; no shadow-map
shadows for enemies. Its interface for the page (write the exact names into "What the others read: CROWD" below
within the first half hour, with compiling stubs): a call each frame with the fight's living enemies (the fields
it needs of each), the camera, and a factor for the extra copies; counts for the read-out; levels of detail
that can be switched off.

**HEADS** owns `src/rpg/live3d/**` (it built the kit): instanced tower heads (every tower of a combination in
one draw per material, per-instance turn and tip), aiming at a world point as described above for single
handles and for the instanced heads, the muzzles' world places, the shadow pass drawn only when something moved
and at most about 15 times a second. It writes what changed into `LIVE3D_BUILD.md`, "What the others read:
STAGE".

**LATE** owns `src/rpg/live/crowd/**`, `live-crowd.html`, `vite.livecrowd.config.ts` and the `build:livecrowd`
line: the page, the real fight, the cameras, the shots, the read-out, the buttons. It starts against the stubs
of CROWD and of the kit as it is, and takes the instanced heads when HEADS has them.

Each agent: no git (the lead commits); edit only your own files; read a file again right before you change it;
`bunx tsc --noEmit` clean and your tests green before you report. Headless Chromium here renders WebGL in
software: correct but a few frames a second, so judge by draw calls, triangles and the milliseconds of your own
JavaScript, never by frames a second here; the owner's phone gives the real numbers. Playwright is installed
(`require('playwright')`, `chromium.launch()` with no options, never `playwright install`); serve a folder with
`node scripts/checks/serve.cjs <folder> <port>` and stop your server by its own process id. iPhones cannot draw
into 32-bit float pictures and have 16 texture units a shader. Plain British English in every word the owner
reads, no dashes as punctuation, nothing from existing games or films, no balance changes. Do not publish or
deploy.

## What the others read: CROWD

Two files, both import three.js and the enemy models (`art/rpg/world/...` imported by name, never `spec()`), so
they belong to the 3D chunk. World: the kit's convention, a fight point (x, y) in tiles is world (x, 0, y); y up.

`src/rpg/fight3d/crowd.ts`
- `new Crowd(o?: CrowdOptions)`; `crowd.object` (a `THREE.Group`) goes into the scene once, at the origin.
  `CrowdOptions`: `library?: FoeLibrary` (shared; made when absent), `lod?: boolean` (levels of detail, default
  on), `shadows?: boolean` (blob shadows, default on), `scale?: number | Record<id, number>` (model size factor;
  default the 2D view's: 1.6 most kinds, 1.55 bulwark, 1.5 splitter, 1.7 bosses), `buildMs?: number` (time a
  frame may spend building poses, default 4; at least one slice runs when something waits, a slice is one model
  build or one level of detail: 1 to 10 ms an ordinary kind, up to about 20 ms a boss), `maxFull?: number` (at
  most this many enemies at full detail, the largest on screen first, default 24), `smooth?: boolean` (blend
  between walk poses instead of stepping, default false as the 2D view).
- `crowd.update(foes, camera, f: CrowdFrame)` once a frame after `fight.frame(dt)`. `foes`: the fight's
  `enemies` as they are (`ArrayLike` or `Iterable` of `CrowdFoe`; the fight's `EnemyView` fits without copying;
  entries with `alive === false` are skipped). Read: `id`, `alive`, `x`, `y`, `hx`, `hy`, `walk`, `kind`,
  `arch`, `tier`, `rank`, `flash`, `status` (ST_FROZEN, ST_HIDDEN, ST_WARN, ST_PULLED, ST_STAGGERED), `hidden`,
  `pullX`, `pullY`. THE DYING ARE KEPT BY THE CROWD: an id that was given last frame and is missing now sinks and
  fades for 0.4 s where it was; LATE need not keep a list. `CrowdFrame`: `now` (seconds, any clock), `copies?`
  (1, 2 or 3: each living enemy drawn that many times, the extra ones 0.3 tiles to its sides; default 1),
  `viewH?` (the drawing buffer's height in pixels, for the levels of detail; default 1000). Kinds not built yet
  are built inside `update` within `buildMs` and drawn meanwhile as a plain red stand-in.
- `crowd.prepare(ids)`: ask for kinds ahead (ids or old kind names, e.g. the kinds of the wave); built in slices
  by later `update` calls. `crowd.library.build(id)` builds one at once.
- `crowd.thin(on: boolean)`: the levels of detail on or off (off: every enemy at full detail).
- `crowd.topOf(e: CrowdFoe): number`: the world height of the enemy's top as drawn (aim at about half of it).
- Levels of detail by the model's height on screen in drawing-buffer pixels: full from 220 px (at most `maxFull`),
  thinned (about 700 triangles an ordinary enemy) from 40 px, far (about 250) below. Enemies out of the camera's
  view are not drawn (counted in `culled`).
- `crowd.info(): CrowdInfo`: `alive`, `drawn` (instances drawn, copies and dying included), `dying`, `culled`, `copies`,
  `calls` and `triangles` (the crowd's own, blob shadows included), `byLod: [full, thinned, far]`, `standIns`,
  `kinds` (built), `pending` (waiting), `ms` (milliseconds of the last `update`), `buildMs` (of building within
  it), `lod`.
- `crowd.dispose()`.

`src/rpg/fight3d/foe-art.ts` (the page need not touch it)
- `FOE_IDS`, `foeSpec(id): FoeSpec | null` (`id`, `name`, `frames`, `stride`, `size`, `boss`, `build(phase)`),
  `artIdOf(e)`, `poseOf(walk, stride, frames)`, `collapse(root)`, `foeMaterial(lod)`, `foeArtReady` (a promise:
  the simplifier's WebAssembly; nothing is thinned before it resolves), `FoeLibrary` (`need`, `step(ms)`, `ready`,
  `get`, `build`, `pending`, `built`, `dispose`), `FoeArt`, `FoeLod`. `bun scripts/foe-tris.ts` prints every
  kind's triangles, materials, levels and build time.

How it draws: every pose of a kind is ONE geometry with ONE material (colour, emissive, roughness and metalness
per vertex, read by a patched `MeshStandardMaterial`), the poses of a kind share one vertex layout and are read
from a small texture by vertex index, so ONE instanced draw per (kind, level of detail) whatever the pose; one
more for all the blob shadows. Enemies cast no shadow-map shadow (`castShadow` false); they receive the towers'.

## What the others read: LATE

Done and in use (13 December 2026). The page is `src/rpg/live/crowd/`: `main.ts` (renderer, ground, cameras,
read-out, buttons, `window.__crowd`), `fight.ts` (the real late fight: `buildLateBoard()` of `../page/late.ts`,
stepped with `fight.frame(dt)`, events drained each frame; when fewer than 150 enemies live and the fight takes a
call, the next wave is sent with the fight's own `callWave()`, counted in the read-out), `guns.ts` (the kit's towers,
turn and tip, the shots from the fight's events, projectiles and beams), `shots.ts` (all shots in two instanced
draws, never thinner than about two screen pixels), `aim.ts` (the plain maths, tested), `foes.ts` (the enemies the
simple way behind the crowd's calls, for comparison). World: the kit's convention, a fight point (x, y) is world
(x, 0, y).

What LATE uses, and how:
- CROWD: one `FoeLibrary` shared by two crowds, `new Crowd({ library })` (the 2D board's drawing size, 1.6) and
  `new Crowd({ library, scale: 1 })` (true size), switched by the button "Enemy size"; `crowd.update(fight.enemies,
  camera, { now, copies, viewH })` each frame after the fight's step, `thin()`, `topOf()` (a gun aims at half the
  drawn height), `info()`. Before the fight runs, every id of `FOE_IDS` is built with `library.build(id)` after
  `foeArtReady`, one a frame, with "Building the enemy models: n of m" in the read-out, so no building runs while
  a new kind first walks in. LATE keeps no list of the dying. `foes.ts` draws them the simple way for comparison
  (`?foes=simple`, or the button "Enemy models").
- An enemy that reaches the gate (a `leak` event) must be gone, not sink and fade. The crowd has no call for it, so
  LATE ages that enemy's record in `crowd.roster.recs` (`died` one second back) right after `update`, and the crowd
  drops it on the next frame. CROWD: please add a proper call (for example `crowd.gone(id)` or `CrowdFrame.gone`)
  and LATE switches to it.
- HEADS: `makeTower` per tower of the fight (form from `headSpec`, second weapon from `build.secondary`, growth
  from the level), `setTurn(angle, tip)`, `muzzles()`, `near()`, `makeTowerBases()`, `makeTowerHeads()` (button
  "Tower heads": together or one by one), `setTowerDetail()` (button "Tower detail": auto, that is 'far' at the
  overview and 'full' when zoomed in or seated by the same rule as the sharpness; full; less; least),
  `setShadowDetail()` (button "Tower shadow": boxes or full), `addLightRig(..., { shadowHz: 15 })` with `rig.moved()` when a head moved
  and `rig.update(now)` each frame. LATE does not use `aimAt`: it lays a head for each shot by the muzzle that fires
  it (that barrel's own side offset and height), so the line of the very barrel that fires runs through where the
  shot goes (measured: 0.000 degrees), see `lay()` in `guns.ts`.

How the shots follow the owner's rule ("straight bullets from the barrel also in birds eye view"): between shots a
head follows the fight's target quickly (18 radians a second turn, 8 tip); at a shot the head is set exactly for it
and held while the shot is still leaving the barrel; instant shots (Railgun, Arc) are rays from the muzzle along the
barrel to the target; the fight's projectiles (bullets, shells, missiles) are drawn on the line from the muzzle to
the point the fight sent them to, by their own progress; Beam links are held lines from the muzzle. A target nearer
than the muzzles (under the barrel) cannot be on the barrel's line: its shot goes to the ground just beyond the
muzzles and is counted apart (`underBarrel`).

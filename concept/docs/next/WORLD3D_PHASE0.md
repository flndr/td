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
  frame may spend building poses, default 4).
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
- `crowd.info(): CrowdInfo`: `alive`, `drawn` (instances, copies and dying included), `dying`, `copies`,
  `calls` and `triangles` (the crowd's own, blob shadows included), `byLod: [full, thinned, far]`, `standIns`,
  `kinds` (built), `pending` (waiting), `ms` (milliseconds of the last `update`), `buildMs` (of building within
  it), `lod`.
- `crowd.dispose()`.

`src/rpg/fight3d/foe-art.ts` (the page need not touch it)
- `FOE_IDS`, `foeSpec(id): FoeSpec | null` (`id`, `name`, `frames`, `stride`, `size`, `boss`, `build(phase)`),
  `artIdOf(e)`, `poseOf(walk, stride, frames)`, `collapse(root)`, `foeMaterial()`, `FoeLibrary` (`need`, `step(ms)`,
  `ready`, `get`, `build`, `pending`, `dispose`), `FoeArt`, `FoeLod`.

How it draws: every pose of a kind is ONE geometry with ONE material (colour, emissive, roughness and metalness
per vertex, read by a patched `MeshStandardMaterial`), the poses of a kind share one vertex layout and are read
from a small texture by vertex index, so ONE instanced draw per (kind, level of detail) whatever the pose; one
more for all the blob shadows. Enemies cast no shadow-map shadow (`castShadow` false); they receive the towers'.

## What the others read: LATE

The page is `src/rpg/live/crowd/` (`main.ts` the page; `fight.ts` the real late fight; `foes.ts` the bridge to the
crowd; `heads.ts` the bridge to the kit's towers; `shots.ts`). World: the kit's convention, tile (c, r) centre at
(c + 0.5, 0, r + 0.5), so a fight point (x, y) is world (x, 0, y). The page imports `src/rpg/live3d/kit.ts`
statically (one file, no `loadTowerKit()`).

What LATE needs from CROWD (`src/rpg/fight3d/crowd.ts`), called once a frame after `fight.frame(dt)`:
- the fight's living enemies as they are (`fight.enemies`, `EnemyView`, filtered on `alive`): CROWD reads `arch`,
  `x`, `y`, `hx`, `hy`, `walk`, `tier`, `r`, `flash`, `status` (hidden, frozen) itself; LATE passes nothing copied.
- the dying: LATE keeps each enemy killed (a `kill` event) for 0.4 s as a plain record `{ id, arch, x, y, hx, hy,
  walk, tier, r, t }` (t: seconds since death, 0 to 0.4) and passes that list beside the living. If CROWD keeps the
  dying itself from the ids, say so and LATE drops its list.
- the camera (for thinning), and `copies` 1, 2 or 3 (extra copies drawn beside each living enemy, offset sideways).
- `thin(on)` to switch the levels of detail; `info()` with draw calls, triangles, enemies drawn, poses built.
- a way to build the kinds of a wave ahead (LATE calls it with the kinds alive at the start).
Until the crowd draws, LATE draws the enemies itself behind the same call (`foes.ts`: one instanced batch per kind,
pose and material, models from `art/rpg/world/units.js` and `next/heavy-energy.js`).

What LATE needs from HEADS (`src/rpg/live3d/kit.ts`):
- on a tower handle: aim at a world point with turn AND tip (the tip solved so that the line through the muzzles
  passes through the point), or `setAim(angle)` plus `setTip(pitch)`; the barrel's world direction; `muzzles()` at
  the current turn and tip (exists). Until then LATE sets `turn.rotation.order = 'YXZ'` and `turn.rotation.x` on
  the handle's own `turn` group after `setAim` (the handle's `muzzles()` then includes the tip), and solves the tip
  itself from the muzzles' height above the pivot, as `aimAt` of the field preview.
- instanced heads: something like `makeTowerHeads(max)` with `update(towers)` as `makeTowerBases`, keeping each
  handle's turn and tip; LATE switches to it as soon as it exists and reports the draw calls before and after.
- the shadow pass at most about 15 times a second: LATE uses `rig.shadowEveryFrame(false)` and calls `rig.moved()`
  at most every 66 ms while heads turn.

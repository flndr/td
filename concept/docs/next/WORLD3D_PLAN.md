# The fight as one live 3D world: the plan

13 December 2026. The owner decided: the whole fight is drawn as ONE live three.js scene (board, towers, enemies
and bosses, shots and effects) with a camera the player circles, tilts and zooms, and a first-person seat on a
tower. The 2D board view and every baked picture go. The rules do not change (nothing under `src/rpg/sim`,
`data`, `model`). This is the plan a planning agent made from the code, kept by the lead; the build brief follows
it. Previews that led here: `src/rpg/live/scene/` (towers, free camera; 58 frames a second with 8 towers at 3x on
the owner's iPhone) and `src/rpg/live/field/` (the fight as a scene with an operator's seat). The tower kit, the
light rig and the stills are built: `src/rpg/live3d/` (see `LIVE3D_BUILD.md`, "What the others read: STAGE").

## 1. What the 2D view draws today and what each becomes

Order of `View.draw()` in `src/rpg/view/view.ts`. 3D = an object; Inst = an instanced batch; Sh = a shader of our
own; Ov = a 2D overlay canvas over the WebGL one, drawn from projected world points.

- Board (`buildBoard`, the baked picture and front sprites): 3D ground and scenery models (section 5).
- Ground things (`drawFieldsGround`, `drawPlasmaFields`, `el.drawZones`, `en.drawGround`, fx decals, build marks,
  `drawRanges` and `litLane`, `drawTowerGround`): Inst + Sh, one batch of ground decal quads at y about 0.01 whose
  shader draws circle, ring, dashed ring or capsule from per-instance kind, colour, radius, time, alpha. The lit
  lane inside a range is a mask on the lane mesh.
- Shadows: towers and scenery through the light rig's shadow map; enemies get instanced blob shadows (one call).
- `el.drawFeet`, `drawGroundStatus`: decal instances.
- Smoke and glows (`parts.drawSmoke`, `drawFieldsAir`, `fx.drawAir`, `el.drawFx`): Inst billboards from a texture
  atlas.
- `drawDarken` (boss arrives): a dip of the light rig and the exposure.
- `drawStanding` (towers, enemies, front scenery; iced, leaning): 3D and Inst; the depth buffer replaces the sort.
- `drawOverhead` (status icons): Ov. Burning: particles.
- `en.drawOver` (shield domes, cloak): domes Inst + Sh (fresnel sphere); cloak a per-instance dither.
- Pull streaks, projectiles, missiles, plasma shots, links and beams, air fx, glow particles: section 4.
- Health bars, element meters, enemy marks (`drawBars`, `en.drawMarks`, `el.drawMeters`): Ov, constant size in CSS
  px, the crowd rules (`markFront`, at most 6 ordinary bars) unchanged.
- Gate bar (`drawGate`): Ov at the projected gate top; the leak flash a light pulse on the gate model.
- `drawTowerHud`: muzzle heat as emissive billboards (3D); pips Ov.
- Tower marks (`drawMarks`, `marks.ts` `MarkArt`, `markPlan`): Ov, reused unchanged, anchored at the projected
  tower top (`box().max.y`).
- Selection: a decal ring and `setLift`. Ghost: `makeTower(kind)` with `setGhost`, plus a range decal.
- Damage numbers (`numbers.ts`): Ov; merge and cap logic kept, the draw projected.
- Warnings and shake: Ov edge bands; shake is camera jitter.

On the overlay stays everything with text, or that must keep its size and stay crisp, or that the checks read. In
the seat the overlay drops points behind the camera and farther than about 8 tiles, except the boss.

Queries to keep: `boss()`, `info()`, `liveInfo`, `weaponOf`, `hitH`, `point`, `muzzle`, and the `raw()` fields the
checks read (`selected`, `ghostSpec`, `el.tapped`, `tvs.get(id).nd`).

## 2. Modules and the interface to the game

New folder `src/rpg/fight3d/`: `index.ts` (no three.js: types, `fight3dSupported()`, `loadFight3d()`), `types.ts`
(written first by the integrator: `Ctx3` with the fight, now, dt, quality, the scene groups `ground`, `actors`,
`fx`, `muzzleOf(towerId, out)`, `enemyTop(e)`, `project(x, z, h, out)`; `Layer { event(ev); frame(dt); info();
dispose() }`), `view.ts` (class `View3` implements `BoardView`; owns renderer, light rig, tone curve, sharpness;
routes events to layers), `camera.ts` (overview and seat rigs, `pointAt`, `clientOf`, `tilePx`, lift, zoom and
pan limits), `pick.ts` (`tileAt`, `towerAt`, `enemyAt`), `board.ts`, `towers.ts`, `foe-art.ts`, `crowd.ts`,
`bosses.ts`, `shots.ts`, `fx.ts`, `events.ts` (port of `view/events.ts` `route`), `elements.ts`, `atlas.ts`
(CanvasTextures painted by `view/sprites.ts`), `overlay.ts`. Reused in place until `view/` is deleted:
`palette.ts`, `marks.ts`, the merge logic of `numbers.ts`, `TIER_SCALE`, `tierOf`.

For the game: `game/view.ts` keeps `BoardView`. `clientOf(x, y, h = 0)` projects through the camera. `pointAt` is
a ray onto the ground (a miss gives a far point, which `dragPad` already rejects). `tilePx(x?, y?)` is the
projected size of a tile there. `reach` unchanged. The lift becomes `camera.setViewOffset` (today's screen shift;
`liftNeed` of `marks.ts` stays). `zoom()` = fit distance / camera distance (1 = the board fits; at least up to 2,
recommended 4; the checks expect pinch above 1.95 and a double tap of 1.6). New: `orbitBy(dYaw, dTilt)`,
`resetView(animate)`, `seat(towerId | null)`, `seated()`. `raw()` gives the names the checks read. The overlay
canvas is made by the view beside the given canvas (`pointer-events: none`), so `board.tsx`'s markup stays.

## 3. Enemies and bosses

- Pose library (`foe-art.ts`): for each id of `ARMY` (`art/rpg/world/army.js`), `ART_B` and the bosses' builders,
  build `frames` poses at phase i/frames; merge each pose into ONE geometry with ONE material (vertex colour plus
  vertex attributes for emissive and roughness/metalness, read by an `onBeforeCompile` patch of
  `MeshStandardMaterial`). This collapse is new and is the crux (the previews' `merged()` leaves one draw per
  material). Build only what the current and next wave need, in idle slices.
- Crowd (`crowd.ts`): one `InstancedMesh` per (kind, pose, level of detail); pose from
  `floor(e.walk / stride * frames) % frames`; per-instance: hit flash, tint (frozen, warned, staggered), tier rim,
  dither alpha (cloak, spawn, death); lean while pulled in the matrix; the dying stay about 0.4 s sinking and
  fading; shields as instanced fresnel domes; modifiers stay overlay marks.
- Bosses: one merged object each, phase parts toggled; the Aegis dome and the Overlord's aura rewritten as shader
  meshes.
- Budget for a whole frame at pixel ratio 2 with the shadow pass: at most about 450 draw calls and 700k
  triangles; enemies at most 60 calls and 250k triangles for 300 (about 800 triangles an ordinary enemy at
  overview size). Enemies cast no shadow-map shadow. Towers break the budget too (24 are about 400 calls with
  instanced bases): the kit needs instanced heads ((kind, material) to `InstancedMesh` with per-instance turn
  matrices), and the shadow map redrawn at about 15 Hz (`shadowEveryFrame(false)`).
- If the phone cannot hold it, in this order: a second level of detail per pose; two poses instead of four; pixel
  ratio 1.5 at the overview; a 1024 shadow map for towers only; one pose with a bob for swarms.
- Find out first: a bun script that builds every pose and prints triangles and materials.

## 4. Shots and effects

Projectiles instanced per look (bullets and slugs: stretched additive streaks along the angle; shells: a small
mesh at height with a landing decal; missiles: a mesh and a trail ribbon; plasma: a glowing core and halo). Links
(beam, tether, tracer): camera-facing ribbons from the muzzle to the target's height, one batch. Instant lines
(railgun, arc, chains): short-lived ribbons; arcs jagged and redrawn each frame. Fields: ground decals, an air
column for strikes. Explosions: a billboard flash, a ring decal, particles. Particles: one instanced billboard
batch per blend mode, a pooled ring of 2,400. Element effects: decals and billboards, motif shaders new. Nearly
all of it is new writing; what carries over is the logic (`events.ts` `route`, the per-weapon `fire` cases,
timings, `palette.ts` tints) and `sprites.ts`'s painters as textures.

## 5. The board

Ground: bake the ground once without scenery (`bakeBoard({ style: 'dark', groundOnly: true })` in
`art/rpg/world/board.js`, with foundry's overlay painters) at about 128 px a tile: one picture on a 10 x 15 plane,
a large dark plane and the preview's haze and sky around it. Scenery: call `foundry(B)` with a 3D `B` whose
`place(model, x, y, opts)` adds the model at (x, 0, y): gate, walls, tanks, pylons, cabinets, beacons, landing
pad, debris; merged per material, casting shadows. Lane from `buildPath()`. Pads and build marks: instanced decal
tiles on `fight.buildable(c, r)`. Gate: foundry `gate()`.

## 6. Cameras and input

Overview: perspective, about 36 degrees, orbiting a target on the board; default north up, about 55 degrees from
the ground, the board fitted; tilt 30 to 85 degrees, free turning, zoom 1 to 4, target kept on the board.
Gestures beside today's taps and drags: one finger as today (tap selects or places, drag a tower moves it, drag on
empty ground pans); two fingers: pinch zooms, twist turns, both sliding up or down tilts, the midpoint pans; the
1x button resets; a compass only while turned. Picking: the ground by ray; towers and enemies in screen space
(project foot and top, take the nearest within max(24 CSS px, projected radius)).

Seat: entered from a button on the tower card; the camera at the head, turning with the tower's aim; one finger
looks around and drifts back; about 70 degrees, haze close; shown: top bar, Back, the seated tower's card; hidden:
tray and placing. "I aim" is a rules change and is left out unless the owner decides it.

## 7. Loading and size

Build `fight3d` apart as `liveEngineApart` does in `vite.rpggame.config.ts` (an external relative import, an ES
library with a few named chunks: three, models, view): 5 to 10 files. Start loading on the title screen when
idle. `import('./stage')` of `live3d/index.ts` is inlined into `index.html` by the single-file plugin today: the
split must not rely on dynamic import alone. What goes: `public/art/rpg/board` (63 MB), the unit, boss and board
pictures of `public/art/rpg/world` (4.3 MB), `public/art/rpg/portrait` (22 MB) once the interface uses stills,
`art/manifest.ts`. Fallback: keep the 2D view only behind a QA setting as a reference through the first phases,
then delete it; without WebGL 2 the vector stand-in of `game/view.ts` and one sentence. The old device-picture
prototype (`src/rpg/live/render`, `keep`, `page`, `index.ts`, `game.ts`, `liveEngineApart`) is deleted in phase 1.

## 8. Checks

`play`, `drag`, `zoom`, `elements`, `foes`, `pubsmoke`, `site-game` survive if the interface keeps its names and
`zoom()` its meaning. New `view3d.cjs`: turn, tilt, pinch; `pointAt(clientOf(p))` round trip at six camera
poses; seat in and out; the board is not black; draw calls and triangles in a synthetic late fight. Headless
Chromium renders in software: a QA switch for a light mode (pixel ratio 1, no shadows), waits that count frames.
Pure maths (projection, picking, pose choice, crowd rules) under `bun test`.

## 9. Order of work

- Phase 0, the risk first: a phone page with the REAL fight skipped to late (24 towers, 300 enemies) through
  `foe-art.ts`, `crowd.ts` and instanced tower heads. The owner's phone gives frames a second, draw calls and
  triangles. This is the go or no-go.
- Phase 1: the playable 3D board behind a QA setting (today's gestures, plain tracers, bars and marks): the
  integrator (`index.ts`, `types.ts`, `view.ts`, `game/view.ts`, the config, the prototype's deletion), camera,
  board, towers, enemies and bosses, overlay; all against `Ctx3` and `Layer` only.
- Phase 2: shots, effects, elements.
- Phase 3: the turning camera and the seat (camera, interface, checks).
- Phase 4: 3D becomes the only view; `src/rpg/view`, the baked art and the manifest are deleted; portraits are
  stills.

## 10. For the owner

1. Starting camera: today's look (north up, tilted, the board fitted), then free to turn. Recommended.
2. In the seat only "the tower aims"; aiming yourself is a rules decision. Recommended: the tower aims.
3. While seated: the tower's card and skills stay, placing waits. Recommended.
4. Without WebGL 2: a simple stand-in and a sentence, and the 83 MB of pictures deleted. Recommended.
5. Late fights: a steady 60 frames a second with automatic thinning (simpler distant enemies) rather than full
   detail at a lower rate. Recommended.

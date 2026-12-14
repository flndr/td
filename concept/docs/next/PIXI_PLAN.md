# Moving the fight's drawing to PixiJS: the plan (step 2)

14 December 2026. The owner decided: "I want a 2D game that runs and looks better." The game stays 2D with baked
pictures; its drawing moves from the hand-written 2D canvas code of `src/rpg/view/` to PixiJS 8 (WebGL). This is
the plan a planning agent made from the code, kept by the lead. It starts only after the phone test of step 1
(`PIXI_BUILD.md`) has shown that PixiJS runs better on the owner's phone, or on the owner's word. Two numbers
below are measured (the PixiJS package, the art's decoded sizes); the rest is read from the code or estimated.

## 1. What `View.draw()` draws and what each becomes

`View.draw()` (`src/rpg/view/view.ts`) first does the frame's logic (each tower's state `TV`, the camera, the
events routed by `events.ts` `route()` into `el.event`, `en.event`, `fx.add`, `nums`, `parts`, the effect pools),
then draws in this order:

| # | Drawn today | PixiJS form |
|---|---|---|
| 0 | `buildBoard()`: gradient, board picture, vignette, front scenery, full screen every frame | one static board sprite and a vignette sprite; front scenery as sprites in the standing layer |
| 1 | `drawFieldsGround`, `drawPlasmaFields`, `el.drawZones`, `en.drawGround`, `fx.drawGround`, `drawBuildMarks`, `drawRanges` with `litLane` and `rangeRing`, `drawTowerGround` | sprites from ring, disc and soft-line textures, scaled and tinted; range ring and lit lane one `Graphics` rebuilt only when selection or ghost change |
| 2 | `drawShadows` | sprites in one container |
| 3 | `el.drawFeet`, `drawGroundStatus` | ring and arc textures, tinted |
| 4 | `parts.drawSmoke` | `ParticleContainer`, normal blend |
| 5 | `drawFieldsAir`, `fx.drawAir(0)`, `el.drawFx(0)` | additive sprites, meshes for bolts |
| 6 | `drawDarken` | one full-screen sprite |
| 7 | `drawStanding` (counting sort by ground y; `drawTower`: base, head, hardware, recoil, level-up glow; `drawEnemy`: lean, cloak, white hit flash, frozen) | one container reordered each frame from the same sort; lean as a sprite skew; the flash is the baked white frame |
| 8 | `drawOverhead`, `en.drawOver`, `el.drawPulled` | sprites |
| 9 | `drawProjectiles`, `drawPlasmaShot`, `drawMissile` and trails | additive stretched streak sprites; shell bodies normal blend; trails as `MeshRope` |
| 10 | `drawLinks`, `drawBeam` | `MeshRope` or stretched sprites, additive |
| 11 | `fx.drawAir(1)`, `el.drawZonesAir`, `el.drawFx(1)` | additive sprites and meshes |
| 12 | `parts.drawGlow` | `ParticleContainer`, additive |
| 13 | `drawBars`, `en.drawMarks`, `el.drawMeters` | sprites from a 1 x 1 white texture, tinted |
| 14 | `drawGate` | sprites |
| 15 | `drawTowerHud`, `drawMarks` | sprites cut from `MarkArt`'s canvas page, uploaded again when it changes |
| 16 | `drawSelection`, `drawGhost` | sprites and a cached `Graphics` |
| 17 | `nums.draw` | `BitmapText` with a font made at start (digits, K M B T, a few words) |
| 18 | `drawWarn` | a container outside the camera |

Carried over as it is: all timing, alpha and tint maths, the sort, frame choices, `Particles`, `FxItem`,
`Trail`, `styleOf`, `MarkArt`, `markPlan`, `stackFor`, `tabSpread`, the merging and capping of `Numbers`. The
view's answers (`tileAt`, `pointAt`, `towerAt`, `enemyAt`, `clientOf`, `tilePx`, `reach`, `lifted`, `zoom`,
`boss`, `info`, `raw`) need no drawing.

Better looking for free: real additive light everywhere; tint instead of pre-tinted copies; smooth scaling with
mipmaps; rotation and skew (which makes the barrel fix of section 3 possible). Risks: crisp text and marks
(whole pixels, `roundPixels` on those containers); batches break at a change of blend mode or above 16 textures
(additive glows inside the standing layer move above it); many small textures must be packed into few pages;
memory; nothing drawn each frame may be a `Graphics`.

## 2. Modules and `BoardView`

Step 0, one refactor before any PixiJS drawing: split `View` into `src/rpg/view/state.ts` (`ViewState`:
everything that is not drawing: `tv()`, `muzzle`, metrics, `hitH`, `point`, the `fx`, `parts` and `nums` pools,
`route`, `glowCap`, the marks bookkeeping, `boss()`, the non-drawing halves of `ElementLayer` and `EnemyLayer`)
and the 2D painter with the old draw functions. Particle emission that happens inside drawing today (embers in
`drawOverhead`, smoke in `drawProjectiles`) moves into the update. The camera becomes `src/rpg/view/camera.ts`,
pure maths with unit tests (`S`, `ox`, `oy`, `zoom`, `camX`, `camY`, lift, `clampCam`, `toBoard`, `clientOf`,
`tilePx`), used by both drawings, so taps and `clientOf` are identical by construction.

New in `src/rpg/pixi/`: `index.ts` (`createPixiBoardView(canvas, fight, opts): BoardView`), `app.ts` (a
`WebGLRenderer` made directly, never `autoDetectRenderer`, only the needed side-effect imports), `layers.ts`
(the containers of section 1 under `world`, plus `screen`), `bank.ts` (`TextureBank`, section 3), `pool.ts`, and
one module per family (`board.ts`, `standing.ts`, `shots.ts`, `fx.ts`, `particles.ts`, `elements.ts`,
`enemies.ts`, `status.ts`, `marks.ts`, `numbers.ts`, `overlay.ts`), each a class with `frame(s: ViewState)` and
`destroy()`, working on a `PixiCtx` (layers, bank, pools, `glow(...)` through `glowCap`). Camera:
`world.scale = zoom`, `world.position` from the camera. `raw()` gives the fields the checks read (`selected`,
`ghostSpec`, `tvs` with `nd`, `el.tapped`). PixiJS starts asynchronously while `createView` is synchronous: the
wrapper answers everything from `ViewState` and the camera at once and draws when the renderer is ready.
`createView` in `src/rpg/game/view.ts` tries WebGL 2 on a throwaway canvas and picks the drawing; `board.tsx`
does not change.

## 3. Textures, memory, facings

Measured: a head atlas at 312 px a tile is about 1500 x 1500 (about 9 MB decoded), hardware and shadows on top;
all 329 board atlases are 2.9 GB decoded; the source atlases of a late board of 24 towers uploaded as they are
would be 150 to 300 MB, too much for a phone. Today's view also keeps every source image decoded.

Plan: keep "reduce once per tile size", in two levels. Level 0 for the whole-board view at 2 device pixels a
CSS pixel (a tile about 68 px): all tower looks of a late board in about one 2048 page, a wave's enemies in one
or two, the boss one, effect sprites one, marks one, the number font one: about 8 textures, under the iPhone's
16 units. Level 1 from zoom 1.5, built lazily for what is in view, least recently used out, within about 64 MB.
`bank.ts` reuses `Sheet` of `atlas.ts` (with its outline rings and white silhouettes, which stay baked), its
pages become textures with sub-frames, source images are released after reduction, reductions are time-sliced,
the stand-in of `towers.ts` shows until a look is ready, shadows at quarter size.

The barrel. Today a head lags (`v.ang += d * min(1, dt * 22)`), is rounded to 16 facings, and shots are bent
(`drawProjectiles` blends the muzzle offset out over the first 1.1 tiles). The fix, in the view's logic only:
(1) `v.ang = t.angle`, no lag; (2) draw the nearest facing turned by the rest of the angle (at most 11.25
degrees) in the ground plane: the matrix `P R(d) P^-1` with `P` the art's foreshortening; (3) the muzzle point
through the same matrix; (4) each shot on the straight line from that muzzle to where it flies. Shots then
leave the barrel exactly, at no download cost; the price is a slight distortion of tall heads and a small pop
when the facing changes. 32 facings would about double the head, hardware and shadow bytes (55 to 60 MB more on
the site, about 4 MB more a fight). Build the turning first; bake 32 only if the owner sees wobble.

## 4. Effects

Bullets, slugs, sparks: stretched additive streaks with a soft halo. Shells: a body sprite, an additive glow, a
ground shadow. Missiles: a sprite and a `MeshRope` trail. Rail lines, beams, links, arc chains (`FX_RAIL`,
`FX_BOLT`, `FX_LINE`, `drawBeam`, `jag`): `MeshRope` with a soft line texture, glowing cores. Plasma shots and
fields: additive discs and a turning swirl. Explosions (`FX_BLAST`, `FX_RING`, `FX_DISCHARGE`): a flash sprite, a
scaled ring, spark particles; "richer": smoke and a shock ring. The eight elements (`elements.ts`, 1,380 lines,
the largest port and the largest gain in looks): zones as tinted discs and rings with particles; spreads, jumps,
freezes and pulls as sprites and ropes. Particles: two `ParticleContainer`s, several times today's cap of 2,400.
Numbers: `BitmapText` at whole pixels. Status icons and marks: sprites from the existing pages. Hit flash: the
baked white frame; a dissolve on death needs a small shader (optional, "richer"). Richer looks sit behind a
setting "Effects: as today / richer", with `glowCap` kept so the fight stays readable.

## 5. Loading and size

Measured: `pixi.js` 8.23.0 whole is 913 kB minified, 255 kB gzipped. Estimated: a WebGL-only build with sprite,
graphics, mesh, particle container and bitmap text 350 to 500 kB minified, 100 to 140 kB gzipped (the phone
test's build gives the real figure). The game's `index.html` is 1.58 MB today and would be about 2.0 MB. Inline
PixiJS in the single file (the published artifact allows 512 files and the game uses most of them); a chunk only
if the phone shows a slow start.

## 6. Fallback and risk

Without WebGL 2 the classic 2D drawing is chosen automatically. A lost WebGL context (iOS under memory pressure
or in the background): destroy and rebuild the PixiJS view from `ViewState`; after a second loss in a session,
classic. The classic drawing stays selectable by a hidden setting and `?draw=2d|pixi` for the checks until the
owner signs the new one off. The design book, the site and the Balance Lab do not import `src/rpg/view`.

## 7. Checks

No check reads pixels: they tap at `clientOf` points and DOM boxes and read `raw()` fields, so with the shared
camera and `raw()` kept, `scripts/checks/` should survive unchanged; run it on both drawings. New:
`src/rpg/pixi/compare/` and `scripts/checks/drawdiff.cjs`: one fight, one `ViewState`, both painters drawing the
same paused frame of the late board (`src/rpg/dev/late.ts`), layer group by layer group: a picture difference
with a tolerance and a heat map for a person; anchors of towers, enemies and muzzles compared exactly.

## 8. Order of work

- Phase 1, one agent, serial (the most risk: `bank.ts` and the split): `camera.ts` and the `ViewState` split
  with the 2D drawing pixel-identical before and after; `pixi/app.ts`, `layers.ts`, `bank.ts`, `pool.ts`,
  `index.ts`, the choice in `createView`, the hidden setting; `board.ts` and `standing.ts` (board, towers with
  the barrel fix, enemies with tiers, flash and lean, shadows); the compare page. On the phone: the game with
  the new drawing showing board, towers and enemies, no effects.
- Phase 2, five agents in parallel against `PixiCtx` and `ViewState` frozen at the end of phase 1: SHOTS
  (`pixi/shots.ts`), FX (`pixi/fx.ts`, `particles.ts`), ELEMENTS (`pixi/elements.ts`), FOES (`pixi/enemies.ts`,
  `status.ts`), BOARD UI (`pixi/marks.ts`, `numbers.ts`, `overlay.ts`). On the phone: the whole fight in the new
  drawing, looking as today.
- Phase 3: the richer effects, tuning (draw calls, the level 1 budget), the picture comparison in the checks.
- Phase 4: the new drawing becomes the default on the owner's sign-off. Phase 5: the classic drawing is deleted.

## 9. What the owner gains, honestly

Where today's frame goes (read from the code, not measured): at 3 device pixels a CSS pixel the canvas is about
1125 x 1800, two million pixels; every frame starts with a full-screen picture of the board; hundreds of
`stroke()`, `arc()` and `ellipse()` calls (three strokes a bullet, rings per status, element zones), each
rasterised on its own; about 50 switches to additive compositing; pictures drawn from many separate canvases.
PixiJS removes the per-call cost, the path rasterising and the state switches: a late frame could fall from
thousands of canvas calls to tens of draw calls. It does not change the fight's own step, the fill of additive
overdraw, or the hitch when art first appears.

A cheap win available today: much of the gain on a phone may come simply from drawing at 2 device pixels
instead of 3 (0.44 times the pixels). The 2D view can do that now through its `maxDpr` option, so the phone test
must measure it apart from PixiJS.

## 10. For the owner

1. Sharpness when zoomed: 2x at the whole-board view, 3x from zoom 1.5, within a memory budget. Recommended.
2. Barrels: turn today's 16 pictures slightly (free) first; 32 facings only if wobble shows. Recommended.
3. Richer effects: the default once seen on the phone, "as today" kept as a setting. Recommended.
4. The classic drawing: hidden for two weeks of play after the new one is the default, then removed. Recommended.

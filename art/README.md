# Age of Defense: art pipeline and the guide for age artists

Everything the game draws for an age (board, tower forms, units, boss) is a small 3D model built from
code with three.js, rendered once ("baked") in headless Chromium to sprites, packed into atlases in
`public/art/<age>/`, and described by typed data in `src/art/ages/<age>.ts`. The game never runs
three.js; it only draws these images with 2D canvas calls, guided by `src/art/manifest.ts`.

The Modern Age (`art/ages/modern/`) is the standard. Read its files before you start: every rule
below is shown there.

```
art/
  bake.ts                 the baker (Bun CLI; drives Chromium)
  bake/page.html          the page the baker opens (import map for three)
  kit/                    the SHARED KIT (frozen interface: do not edit)
    core.js               constants, colours, deterministic random and noise
    engine.js             camera, lights, renderer, detail pass (edge wear, creases), projection helpers
    materials.js          the material library (procedural surface detail)
    shapes.js             bevelled primitives and builders (box, lathe, tube, wheel, track, ladder ...)
    detail.js             stencils/markings, hazard bands, rivets, bolts, vents, hatches, lamps
    towerkit.js           foundation pads, muzzle markers, turntables, role lights
    rigs.js               humanoid and quadruped rigs with 4-frame walk cycles
    nature.js             trees, conifers, bushes, dead trees, rocks, flat outcrops, ridges
    terrain.js            the ground painter (grass ... snow, roads, streams, aprons, rails, glass)
    board.js              the board builder (placement with the no-build-tile check, composition)
    bake.js, pack.js      rendering an age to atlases and manifest data
    review.js             review sheets drawn from the baked atlases and manifest
    index.js              import * as K from '../../kit/index.js'
  ages/<age>/             ONE FOLDER PER AGE (yours)
    index.js              the age definition (default export)
    towers.js units.js board.js (and any helper modules of your own)
  preview/                runtime proof page (2D canvas only)
  .cache/<age>.json       last bake's manifest data (used to merge partial bakes)
public/art/<age>/         shipped images (written by the baker)
src/art/manifest.ts       types, helpers, MANIFEST (do not edit)
src/art/ages/<age>.ts     generated data for your age (written by the baker; never edit by hand)
```

## 1. Commands

Run from `/home/user/td`. The baker serves files itself; you do not need vite to bake.

**One bake at a time, across all agents.** Several bakers at once ran the machine out of memory: one
artist's page lost its WebGL context and the bake still exited 0 with boss facings missing. Run every
bake, and every lab that renders models, behind the shared lock:
`flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock bun art/bake.ts <args>`. Review sheets only read the atlases
and need no lock. While iterating, bake only the part you changed (`board`, `towers:<family>`, `units`).

**After every bake, check that nothing is missing** (exit code 0 does not prove it): on the review
sheets every ordinary kind shows 8 facings with its walk frames, the champion and the boss 16 facings
each, every turret 16 facings; in `art/.cache/<age>.json` each unit kind's `sprites` has facings x
frames entries and `tops` has one entry per facing, and the boss has 16. A sprite that is an empty
1 x 1 frame or a missing facing means the render failed: re-bake that part behind the lock.

| What | Command |
|---|---|
| Bake a whole age | `bun art/bake.ts <age>` (about 4 to 5 minutes) |
| Bake parts | `bun art/bake.ts <age> towers:shooter towers:bombard units boss board` |
| Review sheets | `bun art/bake.ts run /art/kit/review.js sheets '{"age":"<age>"}'` (writes `<age>-towers.png`, `-turrets.png`, `-units.png`, `-boss.png`, `-board.png`, `-board-390.png`) |
| Review into a folder | add `--out /tmp/claude-0/s/158573741181/scratchpad/<age>-art` |
| Run any lab function | `bun art/bake.ts run /art/ages/<age>/lab.js myFn '{"x":1}'` (returned `data:` URLs are written as files) |
| Board preview without baking (with the baked towers drawn on the showcase tiles) | `bun art/bake.ts run /art/ages/modern/lab.js boardShot '{}' --out <dir>` (copy the lab to your age) |
| Check the front overlay against the board | `bun art/bake.ts run /art/ages/modern/lab.js frontCheck '{"age":"<age>"}' --out <dir>` |
| Runtime preview | `bunx vite --port <port> --strictPort --bypass-lock`, open `http://localhost:<port>/art/preview/index.html?age=<age>&n=400&w=390` (`w=780` for 1:1, `freeze=1` to stop time) |
| Preview screenshots + frame time | `bun art/preview/shot.ts <age> <port> <outdir>` (with the vite server running) |
| Typecheck | `bun run typecheck` (your generated `src/art/ages/<age>.ts` must pass) |

A partial bake updates `art/.cache/<age>.json` and the images; `src/art/ages/<age>.ts` is only written
once board, units and boss have all been baked, so the game never sees half an age. The bake fails
(exit code 1, "SHADER ERROR" / "FAILED") if any material does not compile: never ship such a bake.
`WARNING` lines (scenery on a buildable tile, tower too tall or too wide) must be fixed, not ignored.

Bakes are deterministic: the same sources give byte-identical files. Never use `Math.random()` or the
clock; use `K.rng(seed)`.

## 2. What you create for an age

Create `art/ages/<age>/` with:

```js
// index.js
import board from './board.js';
import { TOWERS } from './towers.js';
import { UNITS, BOSS } from './units.js';
export default { age: 'bronze', name: 'Bronze Age', towers: TOWERS, units: UNITS, boss: BOSS, board };
```

### Towers: `TOWERS[family] = { id, name, build, idle?, spin?, tallOk?, quality? }`

- `id`: kebab case of the form name (`'war-drums'`); `name`: the form's name from the table in section 6.
- `build({ aim, t })` returns `{ root, turn?, anim?, muzzles? }`; build a NEW model on every call.
  - `root`: the whole tower, origin at the centre of its ground tile, +Z = front (board south), y up.
  - `turn`: the part that aims (a Group; pivot at its origin; nose along +Z at rotation 0). The baker
    renders it at 16 facings with the rest of the tower hiding what is behind it, so a gun inside a
    sandbag ring is correctly half hidden. Do not rotate `turn` yourself.
  - `anim` + `idle: { frames, fps }` in the spec: for forms that do not turn (Treasury, drums, coils,
    banners, fires). `t` goes 0..1 over the loop; only the `anim` part is rendered per frame. Keep
    loops short (4 to 8 frames).
  - `spin: true`: the turning part rotates continuously instead of aiming (radar dish, bell, semaphore).
  - `muzzles`: `[K.muzzle(parent, x, y, z), ...]` where shots or effects start (inside `turn` when
    there is one). Every form needs at least one (Treasury: where coins pop out; Rally: the emitter).
- `tallOk: true` only for thin masts and poles above the solid-body limit.

Size rules (ruling 13), checked by the baker: foundation radius at most 0.44 tile, solid bodies at most
about 1.0 tall (sprite top 74 px above the tile centre), base sprite no wider than the tile. Tower
silhouettes must differ at 40 px: give every family a distinct shape (low ring, long barrel, tall
cylinders, block, mast, horizontal tanks, insulator stacks ...).

Start every tower with `K.foundation(role, { mat: <age material> })`: a round or octagonal pad with a
role-colour stripe (pass `shape: 'round'`, your own material, `bolts: false` for pre-industrial ages).

### Units: `UNITS[kind] = { name, build, frames, stride, size, quality?, ss? }`

Kinds: `mite` (basic), `runner` (fast), `swarmling` (tiny, numerous), `brute` (big, armoured), `shield`
(shield bearer), `splitter` (a carrier that breaks into several), `healer`, and `champion` (the smaller
boss every 10 waves). `BOSS` has the same fields. All nine are required.

- `build(phase)` returns a Group, nose +Z, standing on y = 0, centred on its ground point.
- `frames`: 4 for anything that walks (the baker calls build with phase 0, 0.25, 0.5, 0.75), 1 for
  rigid vehicles. `stride`: tiles travelled per full cycle (0.4 for infantry, 0.36 for small animals).
- `size`: half-width of the render window in tiles (0.27 infantry, 0.2 tiny, 0.3 riders, 0.46 carts,
  0.55 champion, 1.0 boss). Too small cuts the sprite off: look at the units sheet.
- Ordinary kinds bake at 8 facings, champion and boss at 16. Use `K.humanoid()` and `K.quadruped()`.
- Scale: infantry 0.37 tile tall in the world (reads as a third of a tile). Tiny kinds half that.
  Champion about 0.7 tile long, boss 1.2 to 1.4 tiles long.
- Red team: the main colour of every unit is `K.TEAM` red (#c8241b), `K.TEAM_DARK` for shading parts.
  Animals wear red: harness, blanket, paint, vest. Faces, skin, wood, metal stay natural.

### Board: `async function board(B)` (default export of board.js)

```js
export default async function board(B) {
  B.ground.base('forest');                            // paint the ground (terrain.js)
  B.ground.patches([{ x: 3, y: 4, r: 0.4, kind: 'earth' }]);
  B.ground.road(B.path, { kind: 'trail' });           // the lane, from src/path.ts
  B.place(K.tree(7, 1.1), 3.0, -0.45, { name: 'tree' }); // 3D scenery at board point (x, y)
  B.place(gate(), 4.5, 14.28, { name: 'gate' });
}
```

- Board space: x 0..10, y -0.5..14.5 tiles; the image is 780 x 1170. Tile (c, r) covers x c..c+1,
  y r..r+1. The lane enters at the top at x 1.5 and leaves at the bottom at x 4.5 (`B.entry()`,
  `B.exit()`); the road must be visibly continuous off both edges.
- **Scenery plots: three fixed corners of the map that are never buildable, in every age.** They are
  `K.SCENERY_PLOTS` (also `B.SCENERY_PLOTS`, `B.isPlotTile(c, r)`), the single source on the art side;
  the game's `canBuild()` refuses the same tiles:
  - north-east, 6 tiles: (5,0) (6,0) (7,0) (8,0) (9,0) (9,1): two rows above the lane; the big one.
  - south-west, 4 tiles: (0,12) (1,12) (0,13) (1,13): a 2 x 2 block beside the stream.
  - south-east, 3 tiles: (9,12) (8,13) (9,13): an L in the corner beside the exit.
  **Every age must fill all three** with standing scenery of its era, so the map keeps its shape
  through the ages: a stand of trees or a grove, a ridge or rock field, a building group of the age
  (hut cluster, farmstead, workshop, depot, block of the future city), a pond or spring. Tall things
  are welcome (trees, roofs, crags): they may rise as high as looks good as long as they do not cover
  the lane (in the north-east plot the lane is two rows down; the southern plots sit beside the exit
  road and must leave it visible). Ground under them: paint a matching base (earth, rock, paving,
  water) so the plot reads as one place. The baker does not warn for these tiles. Make each plot a
  different kind of place, big enough to read at phone size (a tile is 39 px there), and turn buildings
  so the camera sees a lit wall: with the sun in the north-west, a wall facing due south (the camera)
  gets only sky light; turn the front 15 to 30 degrees east of south (yaw `K.yawFor(sin a, cos a)`) so the
  west end, which the sun lights, shows too. Modern: farmstead (north-east), house with garage (south-west),
  water tower with pump house (south-east), in `art/ages/modern/plots.js`.
- **Front-scenery overlay (automatic).** The board image is flat, so the renderer would draw a tower on
  (9,11) over a water tower standing in front of it on (9,12). The baker therefore also writes every
  standing model that `B.place` finds on a plot tile as its own sprite (`board-front.webp`, manifest
  `board.front`), sorted by the model's placement y together with towers and units. You need do
  nothing: place plot scenery with `B.place` at its real ground point (the y you pass is its sort line,
  so place a building at its base centre, not at an offset origin). `opts.front: false` leaves a model
  out, `true` forces one in; `opts.frontY` sets another sort y. Shadows stay in the board image only;
  the overlay costs about 25 KB per age.
- **Nothing else that stands may touch a buildable tile.** Every tile of the 10 x 14 grid that is not a lane
  tile is buildable. Standing scenery goes in the top margin (y -0.5..0), the bottom margin (y 14..14.5)
  and on lane tiles beside the road. Flat pieces (`{ flat: true }`, at most 0.05 tall: outcrops, leaf
  litter, puddles, ruts) may lie anywhere. `B.place` checks this and warns.
- Things in the top margin are cut by the top edge (you see the lower part of a forest or wall: good).
  The image ends at y -0.5, so very little shows of anything whose ground point is at y -0.2 or further
  north: put what must be seen (a roof, a silo, a crag) on its ground point at y 0 or below, inside a
  plot, and keep the margin for backdrops.
  Things in the bottom margin rise over row 13; keep them low (under 0.6 tile) except the gate.
- The entrance (top-left, where the lane enters) and the defended gate (bottom, centred on x 4.5,
  facing the camera) are required. The gate is the landmark: chunky, about 1.5 tiles wide, open in the
  middle so the road visibly passes through it, flanked by a low perimeter wall along the bottom edge.
- `B.place(model, x, y, opts)`: opts `{ name, sort, flat, quality, ss, yaw, facing: [hx, hy], shadow, win, front, frontY }`.
  `sort` sets north-to-south order (default y). Models are built in world units like towers; use
  `K.yawFor(0, 1)` to turn a model's +Z toward the camera (board south) and `K.atBoard(obj, bx, by)` to
  lay out sub-parts in board offsets (bridges, walls along a direction).
- `B.overlay((ctx, B) => ...)` draws 2D on the ground before shadows; `B.after` draws over everything.

## 3. The kit (what to call)

Import `import * as K from '../../kit/index.js'`. Units are tiles. All functions are deterministic.

**Materials** (`materials.js`). Every material has procedural surface detail from the mesh's own
coordinates (no textures, no UVs), grime, a relief that catches light, and edge-wear settings used by
the renderer. Common options: `{ rough, metal, grime 0..1, scale, size, bump, c2, axis, edge 0..2, wear 0..1, seed, spec 0..1 }`
(`spec`: strength of the highlight; 0.3 for deep saturated paint such as team red).

| Need | Call |
|---|---|
| painted metal with panel seams and rivets | `K.paint(color, { panels: 0.11 })` (`panels: 0` for none: small parts) |
| bare steel / gun metal | `K.steel(color)`, `K.gunmetal()` |
| cast or wrought iron, rusting | `K.iron(color, { c2: rust })` |
| bronze, copper, brass with green patina | `K.bronze()`, `K.copper()`, `K.brass()` |
| gold / gilt | `K.gold()` |
| concrete, asphalt | `K.concrete(color)`, `K.asphalt({ color })` |
| wood with grain along an axis (logs, beams, poles) | `K.wood(color, { axis: 'y' })` |
| sawn planks (gaps every `size`) | `K.planks(color, { axis: 'x', size: 0.06 })` |
| bark | `K.bark(color)` |
| fired brick, mud brick | `K.brick(color, { size: 0.075 })`, `K.mudBrick(color)` |
| dressed stone blocks | `K.masonry(color, { size: 0.14 })` |
| natural rock, flint | `K.stone(color, { c2: lichen })` |
| hide, leather | `K.hide(color)` |
| fur | `K.fur(color)` |
| thatch, straw, reeds | `K.thatch(color, { axis: 'y' })` |
| cloth, canvas, banners | `K.cloth(color)`, sandbags `K.sandbagCloth(color)`, rope `K.rope()` |
| plaster, adobe, daub | `K.plaster(color, { c2: what shows through })` |
| glazed ceramic, porcelain | `K.ceramic(color)`; unglazed pots `K.terracotta(color)`; bone, ivory `K.bone()` |
| glass, lenses | `K.glass(color)` |
| light, embers, energy (emissive) | `K.glow(color, intensity)` |
| future: white composite shell, graphite, crystal | `K.shell()`, `K.graphite()`, `K.crystal(color, { glow })` |
| plastic, rubber | `K.plastic(color)`, `K.rubber()` |
| leaves | `K.foliage(color, { vertexColors })` |
| anything else | `K.surface(kind, color, opts)` with kind in `plain wood planks brick masonry stone hide thatch cloth concrete bronze iron ceramic panels rope foliage crystal plaster` |

**Shapes** (`shapes.js`): `box(w,h,d,mat,bevel,x,y,z)` (position = centre of the bottom face), `cyl`,
`bcyl` (bevelled; `seg 8` = octagon), `octagon`, `lathe([[r,y]...])`, `sphere`, `dome`, `barrel(r,l)`
(along +Z), `extrude([[x,z]...], h)` (plan shape), `profile([[z,y]...], w)` (side profile: hulls,
roofs, wedges), `torus`, `rod(a,b,r)`, `tube(points,r)`, `taper(points,r0,r1)` (tusks, trunks, horns,
tails), `sack`, `sackRing`, `wheel`, `spokedWheel`, `track`, `log`, `ladder`, `lattice`, `flag`,
`lumpy(geometry, amp, freq)`, `group`, `at`, `rot`, `rotY`, `scale`.
Always bevel hard objects (0.006 to 0.03): the renderer turns bevels into the bright worn edges that
make things read as solid models.

**Detail** (`detail.js`): `stencil(kind, w, h, color, opts)` with kinds `number` (digits only),
`chevron`, `arrow`, `stripes`, `triangle`, `target`, `bars`, `band`, `grid`; `hazardMat()`,
`rivets(a, b, n, mat)`, `boltRing(R, y, n, mat)`, `vent`, `hatch`, `lamp`, `clutter`.

**Towers** (`towerkit.js`): `foundation(role, opts)`, `muzzle(parent, x, y, z)`, `turntable`, `roleLight`.

**Rigs** (`rigs.js`): `humanoid({ phase, bulk, height, stride, pose, headgear, pack, mats })` returns
`{ g, body, head, handL, handR, armL, armR, legs, M }`. Poses: `carry swing aim shield raise cast`.
Headgear: `helmet cap hood band none` or a function `(head, mats) => {}`. Swap materials with `mats:
{ top, bottom, boots, skin, gear, helmet, arms }` (hide for Stone, bronze scale for Bronze, mail for
Medieval ...). Attach weapons to `handR`/`handL` (rotate them about x by about 1.0 to point forward in
the carry pose; see `rifle()` in modern/units.js). `quadruped({ phase, length, height, girth, legR,
bodyMat, legMat, head: (headGroup) => {}, neck, tail })` for dogs, wolves, horses, elephants,
mammoths: diagonal gait, returns `{ g, body, head, legs }`. Riders: a humanoid with legs rotated
(see `bike()` in modern/units.js).

**Nature** (`nature.js`): `tree(seed, size, { leaves })`, `conifer(seed, size)`, `bush`, `deadTree`,
`rock(seed, size, flat)`, `rocks(seed, n, R, size)`, `outcrop` (flat, allowed on tiles), `ridge(points,
K.boardToWorld, { width, height, snow, colors })`, palettes `LEAVES.summer|dark|autumn|dry`.

**Terrain** (`terrain.js`, via `B.ground`): `base(kind)` with `grass meadow forest dirt field sand
snow paving concrete plaza` (or your own palette object), `patches([{x, y, r, ry, kind, strength}])`
with `earth gravel moss mud snow sand rock leaves scorch concrete paving`, `apron`, `stream(points)`,
`road(path, { kind: 'asphalt'|'trail'|'earth'|'cobbles'|'paving'|'glass', width, kerb, lines })`,
`rails(path, { gauge, sleepers })`, `darken(points, width, amount)`, `fn((x, y, rgb) => {})` for
anything custom, `canvas()`, `absorb(canvas)`.

**Engine** (`engine.js`): `yawFor(hx, hy)`, `yawForFacing(i, n)`, `project(x, y, z)`,
`boardToWorld(bx, by)`, `atBoard(obj, bx, by)`, `renderSprite` (labs only), `markOccluders`.

### Requesting a kit addition

You may not edit `art/kit/` (five ages are built against it at the same time). If you need something
the kit lacks, write it in your own module (`art/ages/<age>/lib.js`), built from kit functions, and
list it under "kit requests" in your report with the code's path. The lead may move it into the kit
later without changing its behaviour. A custom material is fine: `K.surface('wood', color, {...})`
covers most needs; for a new pattern, make it from geometry (bands, planks, studs) in your module.

## 4. Formats and numbers (what the game receives)

- 78 px per tile in every image (the phone board at 2x). Board 780 x 1170.
- Frame `[x, y, w, h, ax, ay]`: rectangle in the atlas and the anchor (the ground point) inside it.
- Facing index 0 = east, clockwise on screen (y down): 16 for turrets, champion and boss; 8 for
  ordinary units. Walk frame = floor(distance / stride * frames) % frames.
- Ground shadows are separate soft alpha masks stored at half size (`shadow.scale = 2`); towers with a
  turning part have one per facing (the whole tower's shadow at that facing).
- One WebP atlas per tower form (`tower-<family>.webp`), one for the age's units including the
  champion (`units.webp`), one for the boss (`boss.webp`), one board (`board.webp`) and the board's
  front-scenery overlay (`board-front.webp`, see section 2).
- Typical sizes (Modern): tower atlas 7 to 50 KB, units 140 KB, boss 95 KB, board 260 KB; an age
  about 0.7 MB. Keep yours within 1 MB (units and boss atlases above 250 KB mean the render windows,
  `size`, are too big or the models too detailed: trim them).
- Unit shadows: per facing (not per walk frame), from the real model; the renderer draws them first.
- Times: a tower form bakes in about 15 s (16 facings), an ordinary unit kind 3 to 7 s, the boss 25 to
  60 s, the board 40 to 60 s; slower when several bakes run at once.
- Full field documentation: the header of `src/art/manifest.ts`.

## 5. Style rules (one page)

The player's choice: small 3D models pre-rendered to sprites, in the spirit of remastered 1990s
strategy games, daylight, every design our own.

1. **Rendered models, not drawings.** Solid volumes, smooth shading, bevelled edges that catch light,
   creases and seams that darken, soft shadows on the ground. No outlines, no flat fills.
2. **Turned view, fixed for everyone**: 50 degrees elevation, turned 30 degrees; we see the top and
   two sides (south and west). Sun from the north-west, shadows to the south-east. Never change
   `CAM` or `SUN`.
3. **Ground is dark, fine-grained and calm**: low saturation, big quiet areas, soft transitions,
   roads fraying into verges. Saturated colour belongs to the swarm (red) and the role trims.
4. **Chunky and readable at phone size**: judge every model at 1x (40 px wide). Parts thinner than
   0.015 tile vanish; detail smaller than 3 px becomes noise. Prefer a few big, clear forms with a
   little surface texture over many small parts.
5. **Role colour** on every tower as paint and trim (`K.ROLE_PAINT[family]` on large areas, `K.ROLE`
   for small bright accents and lights): Shooter cyan, Bombard blue, Snare ice, Treasury gold,
   Marksman mint, Rally white, Plague green, Storm violet. The material follows the age (hide and
   wood in the Stone Age, bronze and mud brick in the Bronze Age, ...), the trim colour never changes.
6. **Less plastic**: roughness 0.5 or higher for paint, grime on everything that is outdoors, no
   clearcoat except glass, glaze and future shells; colours a little darker and less saturated than
   you think (the renderer adds highlights).
7. **Same game in every age**: same camera, sun, scale, pad size, unit size, shadow strength.
8. **Daylight.** The night lighting in AGES.md is retired; keep its content (what stands where),
   not its light.

### Must not resemble other games

Nothing from the player's reference screenshots or any game may be reproduced or closely imitated:
no building, vehicle, unit, defence structure, resource field, emblem, interface element or map
layout. If a fan could say "that is the X from that game", redesign it. In particular:

- no lightning tower made of a coil with a ball on top (our Storm forms are insulator stacks,
  horn gaps, lattices of crystals, capacitor banks);
- no onion domes, no smokestack-crowned red factories, no red-and-grey industrial blocks with
  chimneys as the swarm's buildings;
- no faction symbols, national emblems, eagles, stars, crosses (including the red cross: use plain
  bands for medics), skulls-on-shields or any logo; markings are numbers, stripes, chevrons, arrows;
- no tiberium/ore-like glowing crystal fields as resources; Future crystals are architecture;
- no harvester trucks, no "construction yard" style deploying bases, no sidebar-style build icons;
- no reference map layouts: our board is our lane on the 10 x 14 grid.

## 6. Checklist per age

Tower forms (family: form), from `concept/docs/AGES.md`. Families appear from their first age on.

| Age | Shooter | Bombard | Snare | Treasury | Marksman | Rally | Plague | Storm |
|---|---|---|---|---|---|---|---|---|
| stone | Sling Thrower | Rock Thrower | Tar Pit | Forager's Hut | | | | |
| bronze | Archer Tower | Catapult | Net Thrower | Trading Post | Ballista | War Drums | | |
| medieval | Repeating Crossbow | Trebuchet | Caltrop Scatterer | Mint | Arbalest Tower | Bell Tower | Alchemist's Cauldron | |
| industrial | Gatling Gun | Field Cannon | Barbed-Wire Post | Factory | Sharpshooter | Signal Tower | Chem Works | Tesla Coil |
| modern | Machine-Gun Nest | Howitzer | Cryo Sprayer | Bank Tower | Sniper Nest | Radar Tower | Toxin Sprayer | Arc Projector |
| future | Pulse Laser | Nova Cannon | Stasis Emitter | Matter Forge | Rail Lance | Uplink Spire | Nanite Hive | Storm Lattice |

The descriptions in AGES.md say what each form is ("timber frame, throwing arm with a bucket").
The Industrial Storm form is called Tesla Coil but must NOT be a coil with a ball on top: make it,
for example, a copper winding inside an iron cage with horn-gap electrodes on porcelain insulators.
The Industrial Treasury "Factory" must not be a red brick block crowned with smokestacks: make it a
low workshop with a big turning gear wheel, sawtooth roof and a small single chimney, gold trim.

Units (all nine required; suggestions, the choice is yours):

| Age | mite | runner | swarmling | brute | shield | splitter | healer | champion | boss |
|---|---|---|---|---|---|---|---|---|---|
| stone | club warrior | fleet hunter with a spear | wolves | brute with a log club, furs | warrior with a wicker-and-hide shield | drag sledge carrying hunters | shaman with smoking staff | Cave Bear | Mammoth |
| bronze | spearman | horseman | war hounds | axeman in bronze scale | big round bronze shield | ox-cart with warriors | priest with standard | War Chariot | War Elephant |
| medieval | footman | light horseman | peasants with pitchforks | knight on foot | pavise bearer | supply wagon | monk with lantern | Mounted Knight | Siege Tower |
| industrial | line rifleman | cyclist courier | clockwork crawlers | grenadier in a steel breastplate | sapper with steel mantlet | steam lorry | field nurse | Steam Traction Engine | Ironclad Locomotive |
| modern | Rifleman | Motorbike Scout | Attack Dog | Heavy Trooper | Shield Carrier | Light Truck | Medic | Armoured Car | Tank |
| future | trooper in a light suit | hover bike | nanite crawler drones | heavy exo-suit | bearer with a glowing shield panel | hover carrier | repair drone | Walker | Harvester (alien bio-mechanical craft) |

The board for each age is Greenwood in that age (AGES.md, the lane column and the ground column),
in daylight: Stone a forest clearing with a game trail, roots, boulders and tree crowns at the edges;
Fill the three scenery plots in every age (section 2). Bronze cleared fields, packed-earth road with stone kerbs, mud-brick walls and a palisade at the
edges; Medieval cobblestone road, the town wall along an edge, timber and thatch roofs in the margins;
Industrial cobbles with tram rails, brick yards, iron fences in the margins; Future a maglev guideway
(`road kind: 'glass'`), white ceramic and graphite city edge, crystal spires in the margins. Entrance
and defended gate per age: cave mouth / stone arch / town gate / rail tunnel / underpass / a rift in
the city shield; and bonfire / temple / castle keep / power station / city hall / shield generator as
the gate building at the bottom.

## 7. How to judge your result

After every bake, run the review sheets and look at them, then at the board at full size and at
390 px wide, side by side with the Modern sheets (`<age>-towers.png` next to `modern-towers.png`) and
with the player's references (`/tmp/claude-0/s/158573741181/scratchpad/refs/`):

1. Is every tower recognisable by silhouette at 1x, and does its role colour read?
2. Does each tower turn correctly (facing 0 east, 4 south, 8 west, 12 north on the turrets sheet,
   red muzzle dots at the barrel tips)?
3. Do units read as red figures against the ground at 1x, in all 8 facings, with a visible walk?
4. Does the ground look calm and natural (no tile pattern, no bright blotches, no hard outlines)?
5. Is anything you made close to something in the references or another game? Redesign it.
6. Is everything inside the limits (no WARNING lines in the bake)? Are all three scenery plots
   filled, and does the lane stay fully visible next to them?
7. Does it feel like the same game as Modern (scale, light, shadow, pad size)?

Then open the runtime preview with your age (`?age=<age>`): if it looks right there, the game will
show the same.

## 8. Mistakes already made (do not repeat them)

- three.js `autoClear` wiped the light accumulation (sprites came out almost transparent). The engine
  turns it off; never call `renderer.render` in your own code.
- A GLSL reserved word (`lowp`) as a variable name broke every material silently. The bake now fails
  loudly on shader errors; read the log.
- `export *` from two kit modules with the same name silently drops the name: never re-export.
- A partial bake once published an age as null: partial bakes now only update the cache.
- The test's concrete pads and frost discs were too bright: they glare at phone size. Use mid-dark
  concrete (`K.concrete()` default) and keep large light surfaces under about 75% brightness.
- The test's grass was saturated yellow-green and uniform: use `base('grass')` or a palette with the
  same darkness; never brighten the ground to make it "nicer".
- **Each age's ground must have its own character.** All six boards were dark green lawn told apart only
  by the road; at thumbnail size they must differ by their ground. Keep about half the ground calm and
  add what the age has beside its road, in low contrast (towers must read on every buildable tile; judge
  with towers drawn on the board): Stone wild meadow, bare earth and rock; Bronze dry ochre earth and
  irrigated plots; Medieval crop-coloured strip fields; Industrial cinder, soot and brick; Modern mown
  lawn with a wheat field with tramlines, a ploughed field, hedges, an asphalt yard with painted bays and
  concrete aprons (`art/ages/modern/ground.js`); Future turf with ceramic paving. Fields and yards are
  flat paint (`T.fn`), so they may cover buildable tiles; a hedge painted with a lit rim and a soft shadow
  reads as standing without standing.
- `T.road()` always paints a brown earth verge on both sides, whatever the road kind (asphalt, paving,
  glass): plan the ground beside the road with that band in mind, and paint over it afterwards with
  `T.fn` if your age wants another verge.
- three.js `parent.add(child)` returns the PARENT, so `g.add(K.box(...)).rotation.x = 1` rotates the whole
  group, not the box. Make the child, rotate it, then add it (or use `K.rot(K.box(...), x, y, z)`).
- `K.flag(0, h, ...)` (zero width) is a degenerate plane: it renders nothing or NaN normals. Give every
  flag and banner a real width.
- The test's ridge had a hard outline where it met the grass: ridges now fade into the ground
  (`fadeBase`) and need a rock or earth patch painted beneath them.
- The test's trees stood on buildable tiles: scenery is now checked against the grid.
- A walk cycle sampled at phases that gave two identical frames: the rigs use passing and contact
  poses so all four frames differ.
- A turret rendered alone showed parts that the base should hide: turning parts are rendered with
  the base as an invisible occluder. Do not split a tower into separate models yourself.
- Thin parts (wires, whip antennas under 0.008) and small stencils disappear or shimmer at 1x: they are
  fine as accents, never as the thing that identifies a tower.
- Large clean areas of one paint colour read as plastic: use panels, a second shade, a band of trim
  and grime; large areas in full role colour are too loud (use `ROLE_PAINT`).
- Team red lit by the sun turned salmon-pink (broad specular adds grey to a deep red). Fixed with a
  hue-preserving tone map in the engine and `spec: 0.3` on team paint (the rigs' default uniform has
  it). Use `K.paint(K.TEAM, { panels: 0, spec: 0.3 })` for red parts of your own units.
- A big vehicle in one red reads as a toy block (the first Tank): break the mass with dark tracks,
  grey stowage, grilles and a darker second red, and keep red the dominant colour.
- Ridges whose skirt reached y >= 0 triggered "stands on buildable tile": keep a ridge's crest at
  y -0.4 or above with width 0.26 or less.
- Before the scenery plots existed the Modern board read as empty at phone size: use the plots fully.
- Manifest extras the baker now writes (no work for you): `turret.grounds` / `grounds` (ground point
  under each muzzle) and `tops` (sprite top per facing for units and boss).
- Corner dressing: besides the scenery plots, the only standing scenery that fits on the board sits on the outer corner
  of a lane tile at a turn (see the loop over waypoints in modern/board.js); keep it low (shrubs,
  posts, stones), never trees.

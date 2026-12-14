# Tower RPG world art: the board, the enemies, the champion and the boss at phone resolution

The towers of the tower RPG are baked at 312 px per tile (`art/rpg/README.md`). This folder bakes everything
else the board shows, for the NEW game only, to the same standard (VISION pillar 9: every picture is drawn only
smaller than its source on an iPhone at device pixel ratio 3, where a 39 CSS px tile is 117 px):

| Image | Pixels per tile | Drawn on a DPR-3 phone at | Supersampling |
|---|---|---|---|
| Board (`board.webp`, 1560 x 2340) and its front-scenery overlay | 156 | k = 0.75 | scenery 2 x 2 (312 px/tile rendered), ground painted per pixel |
| Seven ordinary kinds (`unit-<kind>.webp`) | 234 | k = 0.5 | 3 x 3 (702 px/tile rendered) |
| Champion (`unit-champion.webp`) | 234 | k = 0.5 | 3 x 3 |
| Boss (`boss.webp`) | 234 | k = 0.5 | 2 x 2 (468 px/tile rendered) |
| Shadows (`*.shadow.webp`) | half of their kind's ppt (frames stored at half size, `shadow.scale` 2) | | |

All WebP as the tower pipeline: colour quality 95, lossless alpha (alpha quality 60 for the soft shadow masks
only), encoded by ImageMagick/libwebp from the PNG the page returns. The old game (`art/ages`, `art/kit`,
`public/art/future`, `src/art`) is only read: nothing there changes and its output stays byte for byte the same.

## Commands

Run from the repository's root folder, one part per call (a part is one Chromium with a fresh WebGL context, so a
lost context cannot spoil the next part). Each bake takes the repository's bake lock itself (`.bake/lock`, see
`art/rpg/README.md` section 5; one bake or one bake runner at a time, on any system; the old `flock` lock is gone):

```
bun art/rpg/world/bake.ts board                 # about 2.5 min
bun art/rpg/world/bake.ts unit mite             # mite runner swarmling brute shield splitter healer champion
bun art/rpg/world/bake.ts boss
bun art/rpg/world/bake.ts data                  # rewrite src/rpg/art/world.ts from .cache (each bake does it too)
bun art/rpg/world/bake.ts review                # owner pictures (2D canvas only, no lock needed)
bun art/rpg/world/bake.ts run /art/rpg/world/bakeunits.js lab '{"kind":"brute","facings":[1,3,6]}'
```

**More facings or walk frames** (options; the game's drawing reads `facings` and `frames` of each entry of
`src/rpg/art/world.ts`): `bun art/rpg/world/bake.ts unit grunt --facings 16 --frames 8` bakes with more than the
model's registry says, without changing its file (`art/rpg/world/variant.js` changes the entry in memory for that
bake). The bosses of `next/bosses.js` keep 8 facings (a constant there); their frames can change. Through the runner:
`bun run bake:plan --unit-facings x2 --unit-frames 8` prints what it costs (time, MB, the largest atlas; the plan
always prints the table for "facings x2", "frames 8" and both), `bun run bake --unit-facings x2 --kinds grunt,swarm`
bakes. Kinds with one frame (hover vehicles) keep one. `--gpu` as for the towers; each record notes its renderer.

Options: `--ppt <n>` (board default 156, units 234), `--ss <n>` for a unit bake. Every bake checks that each
kind has facings x frames sprites and one shadow per facing, none empty (a lost WebGL context leaves 1 x 1
frames with exit code 0), and exits 1 with `FRAME ERROR` lines otherwise. `src/rpg/art/world.ts` exports
`WORLD_ART = null` until the board, all eight unit kinds and the boss have been baked.

## How the old models are rendered at another scale (without touching the kit)

The kit's pixels per tile is a constant (`PPT = 78` in `art/kit/core.js`), but its renderer is not bound to it:
`renderSprite(model, win, ppt, opts)` takes the scale as an argument. So:

- `board.js` is a copy of the kit's board composition (`makeBoard`, `compose`, `frontPieces`, `check`) with ppt
  as a parameter; shadow maps grow with the scale. It runs the Future board function and its scenery models.
- `greenwood.js` is a copy of the Future board FUNCTION only (the scenery models are imported from
  `art/ages/future/board.js` unchanged). Changed: one snapshot index that hard-coded 78, and the planted beds'
  masks (value noise showed square cells at twice the resolution; now fractal noise).
- `ground.js` is a copy of `art/kit/terrain.js` whose per-pixel coordinates are measured in pixels of the old
  78 px board, so clumps, tufts and slab grain keep their size in tiles while the speckle becomes one pixel fine.
- `bakeunits.js` is the kit's `renderUnit` with ppt as a parameter, the towers' soft light set (quality 1), a
  scaled shadow map and the tower pipeline's glow pass (`art/rpg/render.js`) on the red lights.
- `units.js` holds the rebuilt enemy army (below); `bake.ts` drives it all; `review.js` draws the proof.

## The enemy army (units.js)

The old units were designed to be read at about 25 px tall: soldiers in flat red suits with bare hands, flat
blocks for vehicles, a bio-mechanical boss with flesh and bone. At 234 px per tile they showed it, so all nine
kinds are rebuilt as machines of one hostile army, in the look of the towers' world (built with `art/rpg/kit.js`:
chamfered plates, light strips, vents, bolts): lacquered red armour with worn bright edges and panel seams on dark
steel frames, exposed hinges and pistons, red light strips and lenses with glow (a hotter red than the towers'
orange, so friend and foe never mix).

| Kind | Name | What it is now |
|---|---|---|
| mite | Trooper | combat android: faceted helm with a glowing visor slit, cuirass with a light strip, ribbed abdomen, power pack with lit vents, pulse carbine |
| runner | Hover Bike | raked red hull on a dark keel, side skirts with light strips, intakes, two hover ducts, a glowing thruster, android rider |
| swarmling | Swarm Drone | hexagonal red shell on a dark core, red eye lens, three rotor ducts with tip lights, a small gun |
| brute | Exo-Suit | heavy android (1.5 bulk, 1.22 scale): armoured shoulders with lenses, sunk heavy helm, back reactor with lit vents and exhaust stacks, rotary cannon, forearm shield |
| shield | Shield Trooper | android behind a curved red energy screen in a dark frame with lit rails, posts and ribs; sidearm |
| splitter | Hover Carrier | armoured open hover pod with a lit rim band, flank ribs, prow lenses, glowing engine grille, five androids aboard |
| healer | Field Technician | repair android in pale ceramic with red trim (the one kind that is not red, found at a glance), beacon mast with a lit ring, red cross light, repair wand |
| champion | Walker | two-legged assault walker: armoured cab, canopy, hip actuators, pistons, toed feet, twin cannons, back missile pod with red tips |
| boss | Harvester | six-legged siege machine: segmented red carapace, dark chassis, eye cluster, cutter jaws that open and close, armoured legs with rams and spike feet, stern reactor |

Kept exactly, because the fight reuses the old game's enemy logic: the nine kinds and names, the render windows
(`size`), the strides, 4 walk frames (1 for the two hover vehicles), 8 facings (16 for champion and boss), and
the proportions (the android rig has the humanoid's hip height, height and walk cycle; the walker and the
Harvester keep their legs, gait and size). Every walk cycle loops (phase 0 and 1 give the same pose).

## Data: src/rpg/art/world.ts

Generated; never edit by hand. Same frame format and rules as `src/art/manifest.ts` (Frame `[x, y, w, h, ax, ay]`,
anchors at the ground point, facings from east clockwise, shadow frames at half size drawn with `shadow.scale`),
except the scale: each atlas states its `ppt`; draw at `k = tilePx / ppt` with `imageSmoothingQuality = 'high'`.

- `WORLD_ART.board`: image, w, h, ppt (156), origin, bytes, `front` (overlay sprites sorted with towers and units
  by `y`; `at` in board pixels at 156 px/tile), and the map as the old data has it: `waypoints` (src/config.ts),
  `lane` (tiles of `buildPath().blocked`), `scenery` (SCENERY_TILES) and `buildable` (all other tiles).
- `WORLD_ART.units[kind]` and `WORLD_ART.boss`: the old `UnitKind` fields (facings, frames, stride, sprites,
  shadow, top, tops, radius; px at 234 px/tile) plus `image`, `shadowImage`, their bytes and `ppt`.
- `WORLD_ART.bytes`: total bytes of all world images.

## Numbers of the current bake (2026-12-07)

| Part | Image px | Bytes (colour + shadow) | Bake time (inside the lock) |
|---|---|---|---|
| board.webp + board-front.webp | 1560 x 2340, front atlas of 10 sprites | 466 KB + 36 KB | 124 s |
| mite (32 frames) | 440 x 477 | 43 KB + 4 KB | 24 s |
| runner (8) | 272 x 356 | 16 KB + 4 KB | 16 s |
| swarmling (32) | 284 x 301 | 23 KB + 2 KB | 16 s |
| brute (32) | 656 x 688 | 78 KB + 6 KB | 49 s |
| shield (32) | 492 x 508 | 57 KB + 5 KB | 36 s |
| splitter (8) | 348 x 452 | 23 KB + 6 KB | 29 s |
| healer (32) | 428 x 456 | 51 KB + 4 KB | 27 s |
| champion (64) | 1340 x 1241 | 252 KB + 22 KB | 154 s |
| boss (64) | 2896 x 2800 | 788 KB + 70 KB | 267 s |
| **Total** | | **about 1.96 MB** (WORLD_ART.bytes) | about 12.4 min |

The old world art for comparison: board 241 KB + 22 KB, units 198 KB, boss 348 KB (about 0.8 MB, at 78 px/tile).
Decoded in memory the boss atlas is the largest image (2896 x 2800, about 32 MB RGBA); a renderer that wants
less can pre-scale each atlas once to the current tile size (k = 0.5 on a DPR-3 phone).

Review pictures (`bake.ts review`, scratch folder rpg-world/): `owner-world-phone.png` (the phone at DPR 3),
`owner-world-phone-old.png` (same scene, old 78 px art), `owner-world-crop*.png` (1:1 crops, new and old),
`owner-world-compare.png` (1:1, new left, old right), `owner-world-units.png` (every kind and facing at phone
scale), `owner-world-walk.png` (walk frames at atlas scale).

## Round 2 (2026-12-07): the dark board, the army v2, safe publishing

**Safe publishing.** A bake never writes over a live image any more. Each checked bake writes its images under
new names carrying a hash of their pixels (`unit-mite-p1bsxslt.webp`), points its cache entry at them, rewrites
`src/rpg/art/world.ts`, and only then removes images that no cache entry refers to. A bake with a frame error
writes nothing (`NOT PUBLISHED`), so `WORLD_ART` is valid at every moment. The garden board files keep their
old names until the garden board is baked again.

**The dark board** (`foundry.js`, command `board-dark`, about 70 s): a fortified installation at night. Dark
cast-concrete deck; an armoured pad on every buildable tile (bevel lit from the north-west, corner bolts, two
dim cyan corner ticks, a recessed gutter), so the build grid reads without the placing overlay; the lane a
darker segmented guideway with rails and faint chevrons in the travel direction, outlined by steel kerbs with a
thin cyan light line inside and amber lamps outside; grated floors on the scenery plots; hazard edging at the
margins; broad pools of light and shade. Sparse, low scenery: the breached barrier and blown blast doors at the
entry, beacons on the lane's outer corners, a cooling block and a coolant tank (north-east), a landing pad with
a dropship (south-west), a pylon and transformers (south-east), a fortified gate with a cyan reactor core at the
exit. Same map, size (1560 x 2340, 156 px/tile) and front-overlay scheme. It is 90 KB + 16 KB.

It is exported as `WORLD_BOARD_DARK` but NOT used: `WORLD_ART.board` is `WORLD_BOARD_GARDEN!`. To switch, run
`bun art/rpg/world/bake.ts data --board dark` (remembered in `.cache/choice.json`; `--board garden` switches
back). That rewrites one line of src/rpg/art/world.ts, `board: WORLD_BOARD_GARDEN!,` -> `board: WORLD_BOARD_DARK!,`,
and recomputes `WORLD_ART.bytes`. A hand edit of that one line also works, but leaves `bytes` slightly off.

**The army v2** (live). Deeper red without clearcoat and with less pale edge wear (it no longer looks pink), all
red lights about 1.3 to 1.7 times stronger with a wider glow. Silhouettes at phone size: the trooper carries a
long rifle across its body and has a tall crest; the shield trooper is bulkier behind a bigger, glowing screen
in a heavy frame; the technician keeps its pale plates with a taller mast, a bigger beacon and a lit ring. The
boss: faceted half-dome shell segments tapering to a tail with spikes and glowing vents, a head 1.3 times
larger with swept brow plates, horns, glowing eye slits and maw, and long curved cutter jaws with glowing
edges. The champion: horns on the hip actuators, a glowing visor slit, two missile pods, heavier twin cannons,
glowing side vents. Kinds, sizes, windows, strides, facings and frame counts are unchanged.

Review: `bun art/rpg/world/bake.ts review --v2` writes `owner-board-dark-*.png` (phone, side by side with the
garden board, 1:1 crops) and `v2-*.png` (the garden phone, crops and the unit sheet).

## Round 3 (2026-12-07): the dark board is the game's board

`WORLD_ART.board` is `WORLD_BOARD_DARK` (set by `data --board dark`, kept in `.cache/choice.json`).

**The gate** is now a set piece across the bottom margin, x 2.95 to 6.05: a wide armoured plinth, two stepped
octagonal bastions with cyan light columns and amber crown lamps, inner portal pillars and a lintel with dull
hazard chevrons over the guideway, and the reactor core on top (an armoured ring standing on edge, facing the
board, a bright cyan core, conduits down to the bastions). Its footprint stays in the margin (y > 14). The
bastions are kept low (about 0.45 tile) so they do not rise over the buildable tiles of row 13 (2, 3, 5, 6, 7);
only the core, which stands above the lane's exit column (x 4 to 5), rises higher, over the lower part of lane
tile (4, 13). The renderer draws nothing on the gate itself (src/rpg/view/events.ts only pops a "+N gate"
number at the lane's end, about (4.5, 13.8), which floats above everything).

**The breach** at the entry: torn, bent frame posts of the blast gate in the barrier with smouldering edges and
knocked-askew warning lamps, both door leaves blown inward onto the lane tile beside the guideway (low; never
over the line the enemies walk), debris, and scorched, cracked ground with a dull ember glow fanning in.

**Brightness:** all scenery tops are dark (plateDark, dark concrete 0x2c2e31), scenery exposure 0.42; only
small cyan and amber lights are bright.

**Units lit for the dark board** (bakeunits.js): exposure 0.62 -> 0.68 and a thin warm rim on the silhouette's
upper edges (width 0.009 tile, strength 0.5, colour 255/176/150), so dark steel parts separate from the deck.

**Note for the tower artist** (not done here: the tower kit is theirs): the towers read well on the dark board
already; if they want the same separation, the same post-process in art/rpg/render.js with a cool rim
(width 0.006 tile = 2 px at 312, strength 0.35, colour 170/210/230), exposure 0.62 -> 0.66, and the light strips
a little hotter (GLOW_I orange 3.2 -> 3.8, cyan 3.0 -> 3.6, glow k 0.9 -> 1.1).

Review: `bun art/rpg/world/bake.ts review --r3` writes r3-phone.png, r3-crop-gate.png, r3-crop-entry.png,
r3-crop-middle.png, r3-units.png.

## Round 4 (2026-12-12): the enemy system's ids, the new army

**Ids.** The bake now works by the ids of the enemy system (`concept/docs/next/ENEMIES_BUILD.md`): archetypes
`grunt swarm runner juggernaut bulwark sentinel revenant phantom splitter carrier broodmother medic guardian`,
offspring `splitling drone hatchling spark`, bosses `harvester leviathan aegis hive overlord colossus`. Which model
draws an id, its size, frames, stride and facings: `army.js` (`ARMY`; models from `units.js` and the design round's
`next/*.js`, imported only when that id is baked). `bakeunits.js bakeKind` bakes any id; `bake.ts` keeps the id
lists (`UNIT_IDS`, `BOSS_IDS`) in step with `army.js`.

```
bun art/rpg/world/bake.ts unit juggernaut     # any unit id (old kind names still work: mite -> grunt)
bun art/rpg/world/bake.ts boss leviathan      # any boss id (default harvester)
bun art/rpg/world/bake.ts data                                     # rewrite src/rpg/art/world.ts from .cache
bun art/rpg/world/bake.ts run /art/rpg/world/review-army.js reviewArmy '{}' --out <dir>   # check pictures, no lock
```

Caches are `.cache/unit-<id>.json` and `.cache/boss-<id>.json`; images `unit-<id>-<hash>.webp` and
`boss-<id>-<hash>.webp` (the Harvester's and the old kinds' images keep their old names until re-baked).

**Generated data** (`src/rpg/art/world.ts`): `WORLD_ART.units[id]` for archetypes and offspring, `WORLD_ART.bosses[id]`
for bosses; until the fight and the renderer use the ids, the old kind names are aliases of the same objects
(`units.mite === units.grunt`, swarmling, brute, shield, healer; `boss === bosses.harvester`), and `units.champion`
is the old Walker (champion is a tier now). `WORLD_ART` is complete (not null) with the board, the Harvester and
grunt, swarm, runner, bulwark, sentinel, splitter, medic, champion; new ids appear as they are baked. Each bake prints
and the header lists the decoded memory of every atlas (w x h x 4, colour + shadow).

**Budget** (binding): 8 facings for every unit and offspring, 16 only for juggernaut, carrier and broodmother; bosses
8 facings, states as overlays or small extra frames, about 35 MB decoded each at most.

**New looks baked from ART-A** (`next/heavy-energy.js`): juggernaut (new, 16 facings), revenant, phantom (new),
bulwark (the plated Exo-Suit), sentinel (pane in the shield blue), medic (beacon, ring and cross in the heal green).
Shield down, cloak, repair pulse and heal beams are the renderer's (see `concept/docs/next/ART_A.md`).

**ART-B and ART-C models** are baked by their owners' own bake functions (`bake.ts` `BAKER`): `bakeB` in
`next/spawner-support.js` (adds `points`: overlay points per sprite) and `bakeBoss` in `next/bosses.js` (body atlas
plus `overlays` with one frame per facing, `rule`, the Hive's `cellOrder`). Exception: `drone` touched its window's
bottom edge in `bakeB` at size 0.13, so it is baked with `bakeKind` at size 0.17 (`army.js`). `brood-egg` is an
overlay sprite, not a unit: cache `overlay-brood-egg`, `WORLD_ART.overlays['brood-egg']`, no shadow. `bakeKind`
now reports a frame that touches its window edge as an error.

Numbers of the round-4 bake (decoded = width x height x 4 of colour + shadow atlas; bake time inside the lock,
under load):

| id | facings x frames | file (colour + shadow) | decoded | bake |
|---|---|---|---|---|
| grunt / swarm / runner | 8 x 4 / 8 x 4 / 8 x 1 | 48 / 27 / 21 KB | 1.1 / 0.4 / 0.5 MB | not re-baked |
| juggernaut | 16 x 4 | 202 KB | 5.9 MB | 106 s |
| bulwark | 8 x 4 | 91 KB | 2.1 MB | 38 s |
| sentinel | 8 x 4 | 77 KB | 1.3 MB | 31 s |
| revenant | 8 x 4 | 72 KB | 1.2 MB | 22 s |
| phantom | 8 x 4 | 90 KB | 1.3 MB | 18 s |
| medic | 8 x 4 | 63 KB | 1.0 MB | 30 s |
| splitter / splitling | 8 x 4 / 8 x 2 | 82 / 17 KB | 1.3 / 0.3 MB | 40 s / 8 s |
| carrier / drone | 16 x 1 / 8 x 2 | 57 / 15 KB | 1.7 / 0.2 MB | 20 s / 5 s |
| broodmother / hatchling / brood-egg | 16 x 4 / 8 x 2 / 1 x 1 | 320 / 30 / 1 KB | 9.7 / 0.3 / 0.0 MB | 140 s / 8 s / 2 s |
| guardian / spark | 8 x 4 / 8 x 2 | 141 / 17 KB | 2.1 / 0.2 MB | 25 s / 5 s |
| champion (old Walker, legacy) | 16 x 4 | 302 KB | 8.8 MB | not re-baked |
| harvester | 8 x 4 (was 16) | 436 KB | 19.3 MB (was 35.9) | 150 s |
| leviathan | 8 x 4 + 3 overlays | 306 KB | 21.5 MB | 187 s |
| aegis | 8 x 4 + 3 overlays | 386 KB | 21.0 MB | 116 s |
| hive | 8 x 4 + 7 overlays | 359 KB | 11.5 MB | 235 s |
| overlord | 8 x 1 + 1 overlay | 153 KB | 5.5 MB | 50 s |
| colossus | 8 x 4 + 3 overlays | 387 KB | 17.6 MB | 146 s |

All world images together (board included): about 3.8 MB of files (`WORLD_ART.bytes`).

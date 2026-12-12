# Spawners and supports: bake hand-over (the modeller's report of 12 December)

For the bake owner and the renderer. The models are in `art/rpg/world/next/spawner-support.js`; only that file
changed. One unit (the Broodmother) was test-baked end to end into the scratch folder
`/tmp/claude-0/s/158573741181/scratchpad/build/art-b/` (proof sheets there).

## What the bake owner uses

`ART_B` is the registry, in the same form as `UNITS` (`{ name, build(phase), frames, stride, size, facings,
points? }`). Models face +Z and stand on y = 0. Facings run from east clockwise (`yawForFacing(f, facings)`); f0
nose east, f4 south. Sizes are set against the Grunt's 0.27.

| id | name | facings x frames | size (window) | decoded atlas, colour + shadow (W x H x 4) |
|---|---|---|---|---|
| `splitter` | Splitter (a new model) | 8 x 4 | 0.34 | 584x543 + 168x198 = 1.40 MB |
| `splitling` | Splitling | 8 x 2 | 0.15 | 252x274 + 96x112 = 0.32 MB |
| `carrier` | Carrier (load fixed at 10) | 16 x 1 | 0.42 | 524x574 + 348x417 = 1.78 MB |
| `drone` | Drone (Carrier offspring) | 8 x 2 | 0.13 | 212x236 + 84x93 = 0.23 MB |
| `broodmother` | Broodmother (cradles baked empty) | 16 x 4 | 0.64 | measured: 1516x1512 + 452x549 = 10.16 MB |
| `brood-egg` | egg sprite for the overlay (not a unit) | 1 x 1, no shadow | 0.09 | 44x36 = 0.006 MB |
| `hatchling` | Hatchling (Broodmother and Hive) | 8 x 2 | 0.16 | 256x285 + 100x109 = 0.34 MB |
| `spark` | Spark (Volatile; new model) | 8 x 2 | 0.12 | 204x232 + 76x86 = 0.22 MB |
| `guardian` | Guardian | 8 x 4 | 0.30 | 720x710 + 196x231 = 2.23 MB |

About 16.7 MB decoded in all. `bakeB({ id, ppt = 234, ss = 3, prefix, proof })` is a drop-in for `bakeKind`: the
same render, glow, rim, trimming, packing and half-size shadows, the same return keys; it takes the facings from
`ART_B`, adds `data.points` (overlay points per sprite, in the order of `sprites`, as pixel offsets from the anchor
at 234 px per tile), reports an error for any frame that touches its window edge, writes `unit-<id>.json` and, with
`proof: true`, a proof sheet. `checkB` is the quick check over all ids. The test bake:

    flock $L bun art/rpg/world/bake.ts run /art/rpg/world/next/spawner-support.js bakeB '{"id":"broodmother","proof":true}' --out <scratch>

took 166 s inside the lock (16 x 4 frames).

The bake owner must know:
- The `UnitKind` type and the manifest have no field for `points`; they need one for the Broodmother, Carrier and
  Guardian.
- `brood-egg` is an overlay sprite, not a unit: 1 facing, no shadow.
- The ids replace old kinds: the new `carrier` is the reworked hover carrier that today's `splitter` kind uses
  (with the open hold and 10 Drones); the new `splitter` is a new model; in units.js `drone` is the function name
  of the Swarm's model, while the new id `drone` is the Carrier's offspring (`tick()` in spawner-support.js).
- The Broodmother alone is 10 MB decoded. The cheapest saving, if memory is tight, is 8 facings for it (the brief
  settled 16).

## Overlays for the renderer (the points scale with k like the sprite)

- **Broodmother eggs:** draw `brood-egg` anchored at `points[i].cradle{c}`. Each cradle holds 2 Hatchlings, cradle
  0 empties first (the back row first). With `held` Hatchlings left, draw cradle c when c >= 6 - ceil(held / 2).
- **Broodmother laying:** every 4 s, take one egg off its cradle at once; slide an egg sprite from `chuteTop` to
  `chuteEnd` over 0.5 s; then 2 Hatchlings appear at `chuteEnd`, on the ground about 0.4 to 0.45 tile behind the
  parent. The hatch is baked open. When she dies, nothing more is drawn.
- **Carrier hatch:** at death a flash and four flying panels for 0.25 s at `points.hold`; the 10 Drones appear
  within 0.3 tile, at or behind the Carrier. The model always shows a full load.
- **Guardian aura:** a dashed red ground ellipse centred on the anchor, 1.5 tiles in radius, times sin(50 degrees)
  top to bottom (the board camera's elevation, as in bosses.js), with a very faint fill. Each protected unit gets a
  small chevron mark. `points.halo` (the projector core) can flash for 0.1 s when a hit is reduced. The halo's
  turning is in the 4 walk frames.
- **Splitter death:** the lock rings flash, and 3 Splitlings appear at the parent's path position, 0.17 and 0.34
  tile behind it.
- **Spark:** a hot flash where the parent died, and 3 Sparks at or behind that point.

# Bosses: bake hand-over (the modeller's report of 12 December)

For the bake owner and the renderer. The five bosses are bake-ready in `art/rpg/world/next/bosses.js` and fit the
memory budget with no sharpness given up: each boss is one colour atlas plus one small shadow atlas: the body
with its walk, and the states as overlays. 8 facings, 234 px per tile, supersampling 2, 4 walk frames (the
Overlord 1: it hovers). Test bakes and phone previews are in the scratch folder
`/tmp/claude-0/s/158573741181/scratchpad/build/art-c/`.

| Boss | Colour atlas | Shadow | Decoded in all | What it holds |
|---|---|---|---|---|
| Leviathan (wave 20) | 2304 x 2269, 19.9 MB | 1.6 MB | 21.5 MB | 32 crawl frames + 3 casing overlays x 8 |
| Aegis (40) | 2268 x 2239, 19.4 MB | 1.6 MB | 21.0 MB | 32 leg frames + 3 poses (up, warn, down) x 8 |
| Hive (60) | 1656 x 1619, 10.2 MB | 1.2 MB | 11.4 MB | 32 wheel frames + 7 cells x 8 |
| Overlord (80) | 984 x 1048, 3.9 MB | 1.5 MB | 5.4 MB | 8 hover frames + 1 halo overlay x 8 |
| Colossus (100) | 1952 x 2074, 15.4 MB | 2.1 MB | 17.5 MB | 32 leg frames + 3 upper bodies x 8 |

Only the Leviathan was baked in full; the other four were measured at supersampling 1 (frame sizes do not change
with it).

## How the states work

Each overlay is one frame per facing, drawn at the same anchor as the body and after it, in list order. It was
rendered with the body and any lower overlays as invisible occluders, so body plus overlays composites like a
single render, with the rim light computed on the combined silhouette (no seams). The bosses do not bob in the
model; the rules below say where the renderer adds bob or float.

## Rules for the renderer (also in each boss's `rule` and each overlay's `show` line in the data)

- **Leviathan:** draw the body, then casings 1 to N in order, where N is the armour layers left (3, 2, 1, 0). The
  player counts the red rims. When a layer is lost, keep drawing its casing for 0.4 s, sliding 0.08 tile down and
  fading out, with debris.
- **Aegis:** draw the body and exactly one pose: `up` while shielded, `down` while exposed, `warn` before either
  change (the fight's warning is 2 s). The renderer draws the dome (dashed and flickering during the warning) and
  the timer arc.
- **Hive:** full cells = ceil(7 x left / 80), where left is how many Hatchlings it can still lay. Draw the body,
  then the full cells; cells empty in the order 4, 3, 5, 2, 6, 1, 0 (stern first, the top cell last), given as
  `cellOrder` in the data. Flash the stern bay red at each laying.
- **Overlord:** draw the body, plus the lit halo overlay while 3 or more guards live; when the guard is broken the
  body's ring is dark. The renderer floats the whole stack and draws the 2.5-tile aura ring and the guard lines
  from the two red arm emitters.
- **Colossus:** draw the legs (the walk) and exactly one upper body by health: `plated` 100 to 66%, `shielded` 66
  to 33%, `regenerating` 33 to 0%. Bob the upper body by |sin(pi x walk phase)| x 0.012 tile. A burst at each
  threshold, rising green rings while it regenerates.
- **Outline:** draw a boss in two passes: the dark outline for the whole stack (body and overlays) first, then all
  the colour; an outline per overlay would draw dark lines across the body.
- **Shadows** are one per facing, from the fullest state.

## For the bake owner

`NEXT_BOSSES[id]` has the same fields as the Harvester's entry (`name`, `build(phase)`, `frames`, `stride`,
`size`) plus `facings: 8`, `body`, `full`, `overlays`, `rule` and `preview`.

| id | size | stride | frames |
|---|---|---|---|
| leviathan | 1.0 | 1.0 | 4 |
| aegis | 0.9 | 0.9 | 4 |
| hive | 0.85 | 0.8 | 4 |
| overlord | 0.85 | 1 | 1 |
| colossus | 0.95 | 1.0 | 4 |

Facings run from east, clockwise, as today's boss does. `build(phase)` is the whole boss in its opening state, so
a plain `bakeKind` would still work, without the states. The bake:

    flock $L nice -n 15 bun art/rpg/world/bake.ts run /art/rpg/world/next/bosses.js bakeBoss '{"id":"<id>"}'

Without `test` it returns `bakeKind`'s own keys (`public/art/rpg/world/boss-<id>.webp`, the shadow, `data`), so
`publish()` can take it as it takes `bakeKind`'s result. With `"test":true` it writes into `--out` with two phone
previews. It flags an error if a frame is empty, a sprite touches the window edge, the atlas is over 4096 px, or
the decoded total is over budget. About 4 to 8 minutes per boss inside the lock.

- The data has a new field: `overlays: [{ id, order, frames: Frame[8], show }]` (frames index = facing), plus
  `rule`, and `cellOrder` for the Hive. The generated `world.ts` and the `WorldUnit` type need extending for five
  boss ids with overlays.
- One long bake lost the WebGL context (96 renders) and was marked failed although complete; the model now frees
  each render's geometry. Watch for it on long bakes.
- The Hive's cells show Hatchlings, imported from `spawner-support.js`.

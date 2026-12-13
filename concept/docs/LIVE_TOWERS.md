# Towers rendered on the player's device

A prototype, built on 13 December 2026 at the owner's request: instead of baking tower pictures ahead of time,
the device renders a tower combination (gun, form, second weapon) the first time it is needed, with three.js
from the models in `art/rpg/`, into the same kind of pictures the game uses today (16 facings, one shadow per
facing, muzzle and ground points, the portrait's layers), keeps them and reuses them. The fight still draws flat
pictures exactly as before.

- **Scope: the Gunner only**: its four heads (`plain`, `rapid`, `heavy`, `precision`), alone and with each of the
  six second weapons: 28 combinations. Every other gun, the enemies and the bosses stay baked.
- **Behind a switch, baked by default**: the setting "Tower pictures" is "Baked" or "Made on this device (trial:
  the Gunner)". Switched off, the game loads no byte of three.js or of the model code.
- **Baked is also the fallback**: when the device cannot render (no WebGL, a lost context, an error, too slow),
  the tower shows its baked picture and the game says so once. A tower is never missing.
- **Nothing under `art/` changed and nothing baked was removed**; the bake pipeline stays.
- A comparison page for the owner's iPhone shows baked and device-made towers side by side, measures on the
  device (time, memory, stutter), compares 16, 32 and 64 kept facings with "any angle", shows the download count
  below and what happens when the device cannot render.

Code: `src/rpg/live/` (`render/` the renderer, `keep/` the store of rendered sets, `index.ts` and `game.ts` the
switch in the game, `page/` the comparison page). The brief the prototype was built from:
`concept/docs/next/LIVE_TOWERS_BUILD.md`.

## How to build the page

```
bun run build:livetowers     # writes dist-livetowers/ (index.html with script, style and fonts inside, the
                             # renderer's worker beside it, and the pictures the page compares against)
```

Open `dist-livetowers/index.html` from any static server (for example `node scripts/checks/serve.cjs
dist-livetowers 8975`). The page is published for the owner as the artifact "BFG – towers drawn on your device
(comparison)". It needs WebGL to measure anything; without it the page says so and shows the fallback only.

A trial build of the game itself, with the switch on from the start, a line per tower made ("Gunner: drawn on
this device in 3 s.") and four minutes of patience instead of twenty seconds:

```
VITE_LIVE_DEFAULT=device bunx vite build --config vite.rpggame.config.ts --outDir <folder>
```

Checked in the real artifact viewer on 13 December 2026: its frame has an origin of its own, so the renderer's
separate files load there (`live-engine.js`, its model chunks, the worker) and the browser's store opens. That
check machine has no WebGL, so the rendering itself was only seen in plain headless Chromium (software
rendering: about 33 s for the first Gunner, a number that says nothing about a phone).

## iPhones: 16-bit float pictures

The kit's renderer (`art/kit/engine.js`) adds up its light passes in float pictures and reads them back. It was
written for 32-bit ones, which iPhones and iPads cannot draw into (no `EXT_color_buffer_float`); the first trial
therefore fell back to the baked pictures on the owner's iPhone without drawing anything. Since then the renderer
asks the context once (`canDrawFloat32`) and, where the answer is no, works in 16-bit float pictures throughout:
it reads them back as 16-bit and writes the depth for the detail pass from the camera's distance on, because a
16-bit float cannot hold a depth near 80 finely enough. `liveRenderSupport()` accepts either kind and says which
(`floatTargets` true means 32-bit).

- Where 32-bit works, nothing changed: the pictures of a build before and after the change are identical pixel
  for pixel (checked on one board set and one portrait), so the baked art is not affected.
- The 16-bit path against the 32-bit one, same machine, with the three extensions switched off in Chromium
  (`EXT_color_buffer_float`, `EXT_float_blend`, `OES_texture_float_linear`): mean difference 0.01 of 255 a channel,
  under 0.2% of the drawn pixels differ by more than 8 of 255 (pixels on the threshold of an edge or crease line).
- On the owner's iPhone (13 December 2026, comparison page, section 1): the device-made tower appeared and matched
  the baked one; one board set (16 facings, 144 px a tile, quality "phone") was "made now in 15.5 s" with Low
  Power Mode off. With Low Power Mode on it was still being made when the owner looked. The page states the float
  kind in "Cannot render" ("Float pictures to draw into") and in the copied results.

### A worker must not wait for display frames

Since the same evening: between its slices the renderer waits for the next display frame only on the page's own
thread, and never longer than 120 ms; in a worker it takes the next task (a worker holds no frame, and a phone
browser may hold a worker's frame callback back). `loadLiveRenderer()` with its own choice of thread watches the
worker: one that makes no progress for 20 s on any job (30 s before its first progress), or loses its context, is
closed and its jobs start again on the page's own thread (`LIVE_STALL_MS`, `onLiveNote` tells it in words). The
comparison page shows the steps done, the seconds and the thread while a set is made, and keeps a log that
"Copy my results" includes.

## Where the look differs

Compared by `bun scripts/live-look.ts` (it writes `src/rpg/live/page/look.json` and its pictures in
`src/rpg/live/page/look/`; the page shows them in "Where the look differs"). Both towers are drawn exactly as the
board draws them (`drawTowerShadow`, `drawTower`, same anchor, on the board's ground #16202C) at a phone's tile:
31 CSS px at device scale 3 (93 device px, the device set made at 96 px a tile), and a smaller (62 device px, made
at 72) and larger (117, made at 120) tile. All 28 Gunner combinations at the phone's tile in the three qualities,
eight of them at the other two sizes; portraits at 512 and 896 px. "Visible" means a colour channel differs by
more than 10 of 255. Made with software WebGL like the bake; no times are given.

At the phone's tile, quality "phone" (the default):

| | phone | bake | fast |
|---|---|---|---|
| mean difference (of 255) | 4.8 | 4.8 | 11.6 |
| pixels differing visibly | 18 % | 19 % | 33 % |
| inside the outline, device brighter by | 4.5 | 4.7 | -0.5 |

Where the look differs, most visible first:

1. **Quality "fast"** loses the glow of the light strips, the head's shadow on the base and smooth edges (each
   switched off alone changes 20 %, 8 % and 23 % of the pixels visibly). "phone" has all three; their cost is one
   more render per facing for the glow and one per layer and facing for the layer shadows, and four times the
   pixels for 2 x 2 samples.
2. **Fine detail.** At "phone" and "bake" alike, the bevel edges and creases are bolder and the armour about 4
   levels brighter. Cause: the device draws at the board's size instead of reducing a 312 px picture, and the
   kit's detail pass marks edges one render pixel wide, three times wider on the tower at 96 px a tile. Switching
   one thing at a time: no detail pass 15 % visible, twice the pixels a tile (192) 8 %, the bake's own 312 px 6 %
   (and of that, all but 0.8 % is the WebP encoding of the baked files). Two remedies: scale the detail strength
   with the size, as RENDER already does for the rim (tried on whole towers: 29 % to 18 % visible, at no cost; it
   needs a strength in `LiveQuality` instead of on or off), or render at twice the pixels a tile and reduce before
   keeping (four times the work and render memory while a set is made).
3. **Colour of the light strips** is cleaner on the device: the baked WebP files (quality 95) keep colour at half
   resolution, which changes 6 % of the pixels at the phone's tile. Nothing to bring back.
4. **Portraits**: the same edge difference, smaller: 4 % visible at 896 px (what the game asks for at scale 3),
   8 % at RENDER's default of 512, which would be enlarged on such a phone.
5. **The same**: outline (area within 0.1 %), ground shadow (2 % darker in total), position (at a few facings
   the best match is 1/8 px to the right, rounding, not a look difference), muzzle and ground points (within
   0.03 px of the baked ones scaled to the same pixels a tile, over 132 sets: shots start where they did).
6. **"phone" against "bake"**: the smaller light set changes 0.3 % of the pixels, shadow maps of 512 would change
   0.1 %. Free savings.
7. **Tile size**: the smaller the tile, the larger item 2: 21 % visible at 62 device px, 18 % at 93, 15 % at 117.

What a phone's graphics chip may change and this machine cannot show: half-precision float pictures (look for
bands in the dark shadow side and the glow), and Safari's own filter when it reduces the baked 312 px pictures
(the device pictures are drawn almost at their own size and hardly depend on it). Nothing seen here cannot be
brought back on a device: the bake's look is reached at the bake's size; the only obstacle is the work.

## The download count

How much three.js and the model code add, against how much picture download device rendering saves. Made by
building, not estimated:

```
bun scripts/live-sizes.ts             # builds, measures, prints the tables, writes src/rpg/live/page/sizes.json
bun scripts/live-sizes.ts --no-write  # prints only
```

About ten seconds; it writes nothing but `sizes.json` (its builds stay in memory, its small entries in the
scratch folder). Run it again after a change to the renderer, the models, three.js or the baked art; the page
reads `sizes.json` when it is built.

**Code.** Bundled with the game's own bundler (Vite's build API: Rolldown, the Oxc minifier, ES modules, the
game's target es2020 and safari14, tree-shaken), each part measured as minified bytes, gzip (level 9) and brotli
(quality 11). Two builds:

- a small entry of the script's own (`DEVICE_ENTRY` in the script) that assembles a tower and renders its board
  set and portrait layers the way `art/rpg/board.js` and `portrait.js` do, with three.js and the shared code
  grouped into chunks of their own so that each part is measured: three.js, the shared code (`art/kit`, the RPG
  kit and parts, the base, the render, layer, board and portrait code), the Gunner's model, each second weapon's
  hardware, and for the outlook the six other guns' models;
- the renderer's real entry, `src/rpg/live/render/index.ts`, as Vite splits it by itself: its small entry (in
  the game's main bundle), the engine chunk with three.js (fetched once), and one chunk per model module (fetched
  when a tower needs it). The page's sentence and table use this one.

three.js whole (every export) and its floor (a `WebGLRenderer` drawing one lit box) are measured beside it.

**Pictures.** Counted from `src/rpg/art/manifest.ts`, the WebP files' own bytes, each checked against its file in
`public/`. A combination on the board loads what `towerBoardArt` names: the base, the head atlas, the hardware
atlas with a second weapon, and the one shadow atlas it draws; the portrait its layers.

**A visit.** For a player who meets n different combinations (5, 15, 40), the exact expected bytes and files over
every choice of n combinations, each equally likely: baked, every picture once (the base and a head's atlas are
shared between combinations); on the device, the code once and a model module once if any tower met uses it.
The Gunner has 28 combinations, so "40" is all of them. All seven guns are an outlook, not built: pieces not baked
yet are counted at the measured mean of their kind and marked as extrapolated.

**Over the wire.** GitHub Pages sends code gzip-compressed and does not offer brotli (checked on the live site:
`content-encoding: gzip` when brotli was accepted), and WebP as it is; both are kept fresh for 10 minutes
(`cache-control: max-age=600`), then every file costs a revalidation request.

### Result (13 December 2026, three.js 0.187, Vite 8.4.1)

- **Added once**, with the first Gunner: 236.6 kB as GitHub Pages sends it (194.2 kB brotli), of which three.js
  186.4 kB. Tree-shaking leaves almost all of three.js (the kit hands on the whole namespace, and the renderer needs
  most of it anyway); a `WebGLRenderer` drawing a single lit box already needs 129 kB. Of the renderer, only its
  small entry sits in the game's main bundle: 2.4 kB (the switch's own code in the game is not counted here).
- **Each second weapon met**: 1.3 to 5.3 kB more.
- **Saved**: every Gunner picture: 360 kB for one combination on the board without a second weapon, 661 kB with
  one (539 to 933 kB), 379 kB a combination averaged over all 28 (503 kB with the portraits). The Gunner whole is
  14.1 MB of pictures in 86 files; all seven guns, when all are baked, about 105 MB (83.4 MB baked today).
- **So device rendering downloads less from the first Gunner a player meets**: 5 different Gunners cost 2.6 MB of
  baked pictures (3.6 MB with portraits) against 248 kB of code; all 28 cost 10.6 MB (14.2 MB) against 257 kB.
- Files: 13.5 baked against 9 for 5 Gunners; 57 against 12 for all 28. Between visits both stay in the HTTP
  cache; the device-made pictures are kept by the browser's IndexedDB where it allows one (KEEP counts their
  bytes on the device).

Not counted here: the time and memory rendering costs on the device (the page measures them on the phone), and a
portrait made on the device is smaller (512 px by default) than the baked one (1536 px). The numbers above move a
little whenever the renderer, the models or the art change: `sizes.json` holds the current ones.

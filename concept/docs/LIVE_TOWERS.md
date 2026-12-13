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
- Not seen on a real iPhone by the lead; the comparison page states the kind in "Cannot render" ("Float pictures
  to draw into") and in the copied results.

## Where the look differs

<!-- LEAD: from LOOK's findings (src/rpg/live/page/look.json): where and why device-made pictures differ from the
baked ones, and what each quality option changes. -->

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

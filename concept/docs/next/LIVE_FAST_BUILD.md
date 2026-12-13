# Device-rendered towers: the quick renderer (brief)

Read first: `concept/docs/LIVE_TOWERS.md` (what exists), `concept/docs/next/LIVE_TOWERS_BUILD.md` (the first
brief, with "What the others read"), `art/kit/engine.js` (`renderSprite`), `art/rpg/render.js` (`render`,
`renderTower`), `src/rpg/live/render/engine.ts` (the board and portrait jobs and their steps).

## Why

On the owner's iPhone one Gunner board set (16 facings, 144 px a tile, quality "phone") takes 15.5 s. The owner:
"Why does it take so long? ... I have seen far more complex three js worlds rendering fast and without problems
on my phone." They are right. The device runs the offline bake, not a real-time render:

- `renderSprite` draws the model once per light: 20 lights at quality "phone" (36 in the bake), each with its own
  shadow map, each twice (the tower, then the ground shadow alone), each added into a float picture: about 123
  render passes for ONE picture.
- It then reads four float pictures back from the graphics chip (the two sums and two auxiliary buffers, each at
  2 x 2 samples) and does the edge and crease pass, the tone map and the reduction in JavaScript, pixel by pixel.
- A board set is 16 facings times up to five such pictures (head: A and B; second weapon: S, A and B): about 80
  pictures, close to 10,000 render passes and 320 float read-backs for one Gunner with a second weapon.

Drawing the tower once takes the phone about a millisecond. The work is the amount, not the model.

## What to build: quality "quick"

A second way to make one sprite, chosen by the quality, that a phone does in a few milliseconds:

1. **One lit pass.** All lights in one render of the scene: a few shadow-casting directional lights standing for
   the sun and the sky dome (an iPhone has 16 texture units: about 6 to 8 shadowed lights with their shadow maps
   is the limit; measure it), soft shadow filtering, the environment reflections and the emissive parts in the
   same pass (the bake only separates them because it adds 20 passes up). Shadow maps are made once and reused
   for the ground shadow pass of the same picture.
2. **Everything after it on the graphics chip.** The edge and crease detail (from the normal and depth buffers),
   the tone map, the sRGB curve and the reduction from the samples to the output pixels as shaders, into an 8-bit
   picture. One 8-bit read-back of the finished picture at output size (colour) and one of the ground shadow, or
   none if the pictures can be composed without reading. No float read-back.
3. **The same result shape**: `{ W, H, rgba, shadow, ax, ay, ppt, win }` exactly as `renderSprite` returns it,
   so `render`, `renderTower` (glow, rim), the layer code, the board and portrait jobs, the store and the game
   work unchanged. Same window, same anchor, same camera: the muzzle and ground points must not move.
4. **Must work on iPhones**: no drawing into 32-bit float pictures there (`canDrawFloat32` in the kit's engine);
   use 16-bit float or 8-bit targets only in this path. No linear filtering of float textures.
5. **The bake is not touched.** With the quality that the bake and "phone" use, every picture stays identical
   pixel for pixel (there is a harness for this, below). Put the new path in a file of its own (for example
   `art/kit/engine-quick.js`, since it needs the kit's camera, window and light helpers) and reach it through one
   small, clearly marked switch; nothing a bake calls may change behaviour.

Names: `LiveQualityName` gains `'quick'`; `LiveQuality` gains `lighting: 'passes' | 'single'` (`'passes'` for
bake, phone and fast). `LIVE_QUALITY.quick`: `lighting: 'single'`, 2 x 2 samples, glow, layer shadows, rim and
detail on, unless measurements say one of them must go; say which and why. `liveQualityKey` and the renderer's
`qid` must tell quick sets apart from the others (kept pictures are keyed by quality). The comparison page lists
the qualities from `QUALITIES` in `src/rpg/live/page/device.ts`: add `'quick'` there, with its button label
"Quick".

Then look at the job around it (`engine.ts`): with quality quick the glow, the layer-shadow renders (B) and the
under-layer renders (S) are further whole pictures. If they dominate after the sprite itself is fast, say so with
numbers and make the cheap ones cheap (for example: one B per facing is needed only where the layers overlap;
the glow blur can be a shader). Do not change what the other qualities do.

## What "good" means

- **Speed**, counted honestly: render passes and read-backs for one sprite and for one board set, before and
  after. Times here are software rendering (SwiftShader): give them, say they are software, and give the ratio
  quick against phone on the same machine for the same set. The owner measures the real time on the phone.
- **Look**: quick against phone for the same set, in numbers (mean difference in levels of 255, share of drawn
  pixels differing by more than 8) and in pictures the lead can open (same tower, phone and quick side by side,
  at 1x and enlarged). Soft shadows a little harder and creases a little lighter are acceptable; a different
  outline, a moved anchor, missing glow or missing ground shadow are not. Say plainly what differs.
- Works with the 32-bit float extension switched off (the iPhone case) and with it on.
- `bunx tsc --noEmit` clean; `bun test tests/rpg_live_keep.test.ts tests/rpg_live_render.test.ts
  tests/rpg_live_game.test.ts` pass (add tests for what is new and can be tested without a graphics chip).

## Tools that exist (scratch folder `/tmp/claude-0/s/158573741181/scratchpad/live/lead/`)

- `half.cjs <port> <float|half> [quality] [ppt]`: loads the built `live-engine.js` from a served build of the
  game, makes one board set and one portrait (rapid + arc) on the page's thread, saves every picture as PNG into
  `half-out/<mode>/` and prints the times. `half` switches `EXT_color_buffer_float`, `EXT_float_blend` and
  `OES_texture_float_linear` off, as on an iPhone. Copy it into your own scratch folder and change the copy
  (output folder, quality) as you need; do not edit the lead's files.
- `half-diff.py <a> <b>`: compares two such output folders picture by picture.
- Build of the game with the renderer beside it: `VITE_LIVE_DEFAULT=device bunx vite build --config
  vite.rpggame.config.ts --outDir <your scratch>/dist`; serve it with `node scripts/checks/serve.cjs <folder>
  <port>`. Use ports 8990 to 8999 only, stop your servers by their process id, never with a broad kill.
- The comparison page: `bun run build:livetowers` writes `dist-livetowers/` (do not publish anything).

## Rules

No git (the lead commits). Edit only: a new file for the quick path and the one marked switch under `art/kit/`,
`src/rpg/live/render/**`, `tests/rpg_live_render.test.ts`, the `QUALITIES` line of
`src/rpg/live/page/device.ts`. Another agent edits `src/rpg/live/render/schedule.ts`, `types.ts` (LiveProgress
only) and the page's measuring files at the same time: read a file again right before you change it and change
only your own lines. No balance changes. Nothing from existing games or films. Plain British English in every
word a player or the owner reads. Report at the end: what you built, the counts and ratios, the look differences
with the paths of the pictures, what you did not do, and anything the owner must decide.

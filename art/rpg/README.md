# Tower RPG art: the scheme and the guide for the weapon artists

Every tower of the tower RPG is one heavy gunmetal machine: a **shared base** that never moves, a **head**
(the weapon, in its plain form or one of its three specializations) that turns in **16 facings**, and, when
the tower has a secondary mastery, that secondary's **hardware** mounted on the head and turning with it.
As everywhere in this repository, the art is not painted: each part is a small three.js model built in code
(`art/rpg/`), rendered once in headless Chromium ("baked") with the shared kit's camera and light
(`art/kit/engine.js`), and packed into WebP atlases (`public/art/rpg/`) with generated data
(`src/rpg/art/manifest.ts`). The game only draws the images with 2D canvas calls (`src/rpg/art.ts`).

The look follows the owner's concept pictures (VISION pillar 8): stepped, chamfered gunmetal plates, a wide
armoured base with a turning collar, a blocky armoured head, orange and cyan light strips set into the armour
with a soft glow, and secondary hardware with purple light. The Gunner (`weapons/gunner.js`) and the Arc
hardware (`secondary/arc.js`) are the pilot: read them before you model anything.

## 1. The numbers

| Item | Value |
|---|---|
| Board sprites | **312 px per tile** (four times the 78 px of the board image), rendered with 2 x 2 samples per pixel (624 px per tile) and box-filtered down. Drawn at k = tilePx / 312, always DOWN: 0.25 on a 39 CSS px tile at DPR 2, 0.375 at DPR 3, 0.5 on a 156 px desktop tile |
| Footprint | the base stays inside its tile (feet at radius 0.47); with the weapon sideways a tower covers 1.2 (Gunner) to 1.45 (Sniper) tiles: the weapon is the dominant mass and reaches well past the base |
| Height | head top about 0.9 tile above the tile centre on screen (about 280 px at 312 px/tile); coils of a secondary up to 1.05 |
| Facings | 16, index 0 = east, clockwise on screen (4 = south, 8 = west, 12 = north), as `src/art/manifest.ts`. The bake runner can bake 32 or 64 instead (`--facings`, per gun `--facings-for`); such a piece's manifest entry then carries `facings` (absent means 16), and its hardware always has its head's count |
| Anchor | every frame (base, head, hardware, shadows) is anchored at the centre of the tower's ground tile |
| Pivot | every head turns about `PIVOT` = (0, 0.33, 0), the centre of the collar's top face (`base.js`) |
| Shadows | soft alpha masks at half size (`shadowScale` 2), one per facing: the WHOLE tower's shadow at that facing |
| Portraits | **1536 x 1536 px** (2 x 2 samples per pixel), the same camera and light, weapon in profile (aimed east, 12 degrees toward the camera); registered layers on one canvas |
| Images | WebP, colour quality 95 (no visible blocks at 300 % zoom) and **lossless alpha** (clean edges, no fringe), encoded by ImageMagick (`convert`, libwebp 1.3) from the PNG the page renders (the browser's encoder cannot set these) |

Camera and sun are the kit's (`CAM` 50 degrees elevation, turned 30; sun from the north-west). Never change them:
the board, the old ages and these towers share one projection.

## 2. Layers and how a tower is composed

```
board (one tower on tile c, r; anchor gx, gy = tile centre in canvas px; k = tilePx / 312)
  ground pass   shadow:  hardware.shadows[f]  if the tower has hardware, else  head.shadows[f]   (x shadowScale)
  standing pass base.frame -> head.frames[f] -> hardware.frames[f]                               (sorted by ground y)

portrait (one canvas of 1536 x 1536)
  base.webp (with its ground shadow) -> <weapon>/<spec>.webp -> <weapon>/<spec>+<secondary>.webp
```

Each upper layer is rendered with everything below it as an invisible holdout, so it is already cut where
the base (or the head) hides it, and it carries the shadow it casts on the lower layers (darkened pixels over
them). Plain drawing in this order is therefore correct in every facing; the renderer never sorts inside a
tower. `src/rpg/art.ts` has `towerBoardArt(weapon, spec, secondary)` (what to load and draw),
`drawTowerShadow`, `drawTower`, `towerFacing(dx, dy)` and `towerPortrait(weapon, spec, secondary)`.
A secondary whose hardware is not drawn yet for that head draws the tower without it (never a missing tower).
Portraits: each layer's manifest entry has `box` = `{ x, y, w, h }`, the bounding box in portrait pixels of what
the layer draws, shadow excluded (measured from the model's alpha at bake time; the glow halo of lights counts),
and `towerPortrait()` returns `box`, the union over the layers it returns, so a screen can frame the tower tightly instead of showing the canvas's empty margins (scale
the layers so that box fills the frame; never above 1:1 if sharpness matters). Portrait ground shadows are soft
contact shading (blurred 18 px): a portrait has no ground to read a sharp shadow against, and a crisp shadow just
outside a long barrel read as a fin under the muzzle.

Drawing quality: the sprites are always reduced (4:1 at DPR 2). `drawTower` sets `imageSmoothingQuality = 'high'`;
Chrome and Safari then filter properly. A renderer that draws many towers per frame may instead pre-scale each
atlas once to the current tile size (draw it into an offscreen canvas at k with high-quality smoothing, halving
step by step for large reductions, and scale the frame numbers by k): same picture, cheaper frames.

Frame format: `[x, y, w, h, ax, ay]` (rectangle in the atlas, anchor inside it), exactly as `src/art/manifest.ts`:
`ctx.drawImage(img, x, y, w, h, gx - ax * k * s, gy - ay * k * s, w * k * s, h * k * s)`, s = 1 for colour and
`shadowScale` for shadow frames. Muzzles: `head.muzzles[f]` (one point per barrel, px at 312 px/tile from the
anchor, including height) and `head.grounds[f]` (the ground point beneath).

## 3. Naming

Keys and files use the contract's ids (`src/rpg/contract.ts`): weapon ids, and for the head `plain` or the
specialization's **PATHS id** (Gunner: `rapid` = Gatling, `heavy` = Autocannon, `precision` = Sniper).
`towerPortrait` and `towerBoardArt` also accept a keystone id (`gatling`) and map it.

| What | File | Manifest key |
|---|---|---|
| base (shared by every weapon) | `public/art/rpg/board/base.webp` | `board.base` |
| head at 16 facings | `public/art/rpg/board/<weapon>/<spec>.webp` | `board.heads['<weapon>/<spec>']` (`image`) |
| the 16 tower shadows with that head | `public/art/rpg/board/<weapon>/<spec>.shadow.webp` | same entry (`shadowImage`) |
| hardware at 16 facings | `public/art/rpg/board/<weapon>/<spec>+<secondary>.webp` | `board.hardware['<weapon>/<spec>+<secondary>']` |
| the 16 tower shadows with that hardware | `public/art/rpg/board/<weapon>/<spec>+<secondary>.shadow.webp` | same entry (`shadowImage`) |
| portrait base | `public/art/rpg/portrait/base.webp` | `portrait.base` |
| portrait head / hardware layer | `public/art/rpg/portrait/<weapon>/<spec>[+<secondary>].webp` | `portrait.layers[...]` |

One atlas per head and one per (head, secondary), each with its shadow atlas: the game loads exactly the images
a tower uses (`TowerBoardArt.images`: base, head, hardware, and the one shadow atlas it draws), when that tower
is built.

## 4. The whole roster: frames, bytes, bake time

Seven weapons (Gunner, Cannon, Missile Launcher, Railgun, Arc, Beam, Plasma), each with a plain head and three
specialization heads (28 heads); each head can carry the hardware of any of the six other weapons as its secondary
mastery (28 x 6 = 168 hardware sets).

**Baked today** (`bun art/rpg/bake.ts manifest` prints it; 14 December 2026): 28 heads, 136 hardware sets, 158 portrait layers, 83.4 MB.
Plasma is complete: its 4 heads, the six other secondaries on each (24 sets), its hardware on the 24 other heads (24
sets) and all their portrait layers (4 + 48), 25.8 MB, baked on 13 December 2026 in about 3.1 h (48 hardware sets at
143 s on average). The six older weapons still lacked many hardware sets among themselves; on 14 December 2026 `bun run bake:plan`
listed 41 pieces (the Missile Launcher's and the Railgun's hardware and their portraits: about 1.8 h one at a
time in the cloud, 37 min with its 4 workers); a missing set draws the tower without its hardware.

Measured on the Gunner pilot (WebP as in section 1; colour and shadow atlases separate, shadows with lossy
alpha 60 because they have no edges). Hardware numbers are the Arc's; other secondaries will be similar.

| Piece | Frames | Bytes (measured) | Bake time (measured, one at a time) |
|---|---|---|---|
| base, board (shared) | 1 + 1 shadow | 17 KB | 7 s |
| base, portrait (shared) | 1 | 57 KB | 37 s |
| one head, board | 16 colour + 16 shadow | 190 to 300 KB colour + 73 to 84 KB shadows (avg 350 KB) | 2.0 to 2.6 min |
| one hardware set on one head, board | 16 colour + 16 shadow | 187 to 301 KB colour + 77 to 92 KB shadows (avg 320 KB) | 2.0 to 2.6 min |
| one head, portrait layer | 1 (1536 px) | 144 to 165 KB | about 55 s |
| one hardware set, portrait layer | 1 (1536 px) | 83 to 117 KB | about 50 s |

What a game screen loads:

| Case | Board | Portrait (tower page) |
|---|---|---|
| a tower without secondary | base + head + head shadows: about 370 KB | base + head: about 215 KB |
| a tower with a secondary | base + head + hardware + hardware shadows (its shadows replace the head's): about 600 KB | about 320 KB |
| a weapon type, everything (4 heads, 24 hardware sets) | 4 x 350 + 24 x 340 KB = about 9.6 MB | 4 x 155 + 24 x 120 KB = about 3.5 MB |
| Plasma (measured) | 387 to 502 KB without a secondary (Storm the largest), 575 KB to 1.0 MB with one | 204 to 235 KB; 303 to 465 KB with a secondary |

The whole roster:

| | Count | Frames | Bytes | Bake time |
|---|---|---|---|---|
| heads (7 weapons x 4) | 28 atlases + 28 shadow atlases | 896 (448 colour, 448 shadow) | 11.4 MB (measured) | about 65 min |
| hardware (28 heads x 6 secondaries) | 168 + 168 | 5376 | about 60 MB (368 KB a set measured) | about 6.5 h |
| portraits | 1 base + 28 heads + 168 hardware | 197 images | about 26 MB (127 KB a hardware layer measured) | about 2.8 h |
| total | | 6273 frames + 197 portraits | about 98 MB on disk | about 10.5 h of baking |

That is large on disk but the game never loads it all: images are loaded per tower when that tower (or its page)
is shown, 0.4 to 0.6 MB per tower on the board. The bake is done piecewise (`weapon <w> --secondary <s>` is
about 12 minutes per weapon and secondary), and each piece only needs re-baking when its model changes.
If the total ever matters: hardware atlases are the bulk (80 %); hardware frames could be cropped tighter
(the glow halo widens them) or baked for the plain head only and reused on the specializations through shared
hard points, at the cost of fitting worse.

## 5. Commands

Run from the repository's root folder, on any system (macOS, Linux, Windows). **The bake runner is the way to bake
the roster**; the owner's step-by-step guide is `concept/docs/BAKE_ON_YOUR_MACHINE.md`:

| What | Command |
|---|---|
| Is this machine ready (Bun, dependencies, Chromium, ImageMagick with WebP, graphics chip)? `--bench` also measures its speed | `bun run bake:check` (`art/rpg/check.ts`) |
| What is missing or out of date, what it costs (time, files, MB, largest atlas, renderers mixed or not), for 16, 32 and 64 facings and for the enemies' options; bakes nothing | `bun run bake:plan` (`art/rpg/pool.ts --plan`; takes the bake's options) |
| **Bake it**, several pieces at once, with a progress line and a summary | `bun run bake [--workers N] [--gpu] [--rebake-all] [--facings 32] [--facings-for railgun=64] [--weapons ..] [--specs ..] [--secondaries ..] [--only board,hardware,portrait] [--max N]` |
| A first piece in a trial folder, and its pictures against the repository's (pixel for pixel) | `bun run bake:trial [--gpu]`, then `bun run bake:compare` (`art/rpg/compare.ts`; pictures in `.bake/compare/`) |

How the runner works (`art/rpg/pool.ts`, shared parts in `art/rpg/bakelib.ts`):

- **One bake at a time per repository.** Every bake takes the lock `.bake/lock` itself (a folder made atomically,
  with the owner's process id; `flock` and the old lock in a cloud scratch folder are gone). The runner holds it for
  its whole run, and the bakes it starts share it. A lock whose process is dead is taken over.
- **Workers**: each piece is one `bake.ts` process with its own Chromium; by default one worker per two cores, at most
  one per 2 GB of memory (at most 8 with `--gpu`). Longest pieces first. Measured on the cloud container (4 cores,
  software), the same five portrait pieces: 1 worker 253 s (about 54 s a piece), 2 workers 153 s (57 s a piece, so
  1.9 times the pieces per hour), 4 workers 108 s (72 s a piece, 3.0 times). Five pieces leave the last worker alone
  at the end; on a long run the throughput is what counts.
- **Resumable**: a piece is written only when every frame is good, into a staging folder, then renamed into place,
  images first and its record (`.cache`) last; Ctrl-C and the runner's stop never cut a rename in half, and a journal
  makes the next run bake again a piece whose rename was cut by a crash. The plan reads the records, so a finished
  piece is never baked twice and an unfinished one is simply baked again. The manifest is rewritten once at the end
  (also after Ctrl-C).
- **Renderers**: by default software (SwiftShader), as every piece so far. `--gpu` uses the machine's graphics chip
  (ANGLE Metal on macOS, D3D11 on Windows, Vulkan on Linux; `--angle` to choose, `--headed` for a visible window if
  headless falls back to software). Each piece's record notes what rendered it (`renderer`: kind, WebGL renderer
  string, 16-bit float path); the manifest does not carry it. The plan says whether a run would MIX renderers;
  `--rebake-all` bakes again every piece not made with this run's renderer.
- **Facings**: `--facings 32|64` (all heads) or `--facings-for <weapon>=N,<weapon>/<spec>=N`; heads and hardware are
  baked by `art/rpg/boardn.js` (board.js's steps with the facing count as a parameter: at 16 the output is byte for
  byte board.js's, proved on gunner/plain and gunner/plain+arc). No atlas may pass 4096 px a side: the plan shows the
  largest per option, the bake refuses a larger one.
- **Logs**: `.bake/bake.log` (the runs), `.bake/logs/<run>/<piece>.log` (each bake's own output), `.bake/times.json`.
- **Speed measure**: `bun run bake:check --bench [--gpu]` times four board facings of gunner/plain (6.6 s a facing on
  the cloud container, `REF_BENCH`); the plan scales its reference times by it (`.bake/bench.json`).
- **Enemies** (`art/rpg/world`): `--unit-facings x2|N`, `--unit-frames N`, `--kinds a,b`; see that folder's README.
  More frames can show poses the model's render window was not sized for: the bake then stops with `touches the
  window edge` (tried: splitling at 4 frames instead of 2) and the model's `size` must grow first.

The single steps underneath (each takes the lock itself; while a runner or another bake runs, a step does not wait: it
says so and stops):

| What | Command |
|---|---|
| Bake a weapon (board heads, hardware of every secondary that has a module, portraits, manifest) | `bun art/rpg/bake.ts weapon gunner` (`--facings N`, `--gpu`, `--out <dir>` for a trial, `--no-manifest`) |
| Only some heads / secondaries | `... weapon gunner --only rapid,heavy --secondary none,arc` (`none` = the head itself) |
| Skip portraits while iterating | `... weapon gunner --only plain --no-portraits` |
| The shared base (board and portrait) | `... bun art/rpg/bake.ts base` |
| Regenerate `src/rpg/art/manifest.ts` from the cached pieces | `bun art/rpg/bake.ts manifest` (no lock needed) |
| Lab: one tower at one facing / the four heads with and without a secondary | `... bun art/rpg/bake.ts run /art/rpg/lab.js shot '{"spec":"rapid","secondary":"arc","facing":1}'`, `... lineup '{"weapon":"gunner","facing":4}'` (PNGs to `<system temp folder>/bfg-bake/rpg-art/`, or `--out <dir>`) |
| The old bake queue: the same plan as the runner at default settings, one piece at a time | `bun art/rpg/queue.ts --dry-run` (what it would do), `bun art/rpg/queue.ts [--weapons cannon,beam] [--specs plain] [--secondaries field] [--only hardware] [--by kind] [--max 5]` (`--secondaries none`: no hardware); progress in `.bake/queue.log`; stop with Ctrl-C or `kill`, start again any time |
| Hard point check of every head (no lock: no rendering) | `bun art/rpg/bake.ts run /art/rpg/lab.js hpcheck '{}'` (must print only `ok`) |
| All heads of all weapons with a secondary, one frame each | `... bun art/rpg/bake.ts run /art/rpg/lab.js hwgrid '{"secondary":"arc","facing":1}'` (and `"facing":9` for the other side) |
| Fill portrait boxes of layers baked before boxes existed, from the baked files (no re-render, no lock) | `bun art/rpg/bake.ts run /art/rpg/boxes.js measure '{"files":["portrait-beam-plain.json"]}' --out /home/user/td`, then `bun art/rpg/bake.ts manifest` (agrees with bake-time boxes within 2 px) |
| Fingerprints (prove a refactor changed no model) | `bun art/rpg/bake.ts run /art/rpg/lab.js fingerprint '{}'` before and after, compare |
| **Owner pictures for any weapon** (no lock: drawn from the baked images) | `bun art/rpg/bake.ts run /art/rpg/review.js owner '{"weapon":"cannon"}' --out <dir>` -> `owner-head-<spec>[+<sec>].png` for every head plain and with each secondary that has art, `owner-facings-plain[+<sec>].png` (16 facings at 1:1), `owner-phone-dpr3.png`, `owner-phone-crop-1to1.png`; options `specs`, `secondaries`, `facings: [["heavy","arc"]]`, `phone: false`, `tight: false` |
| Older contact sheets for any weapon | `bun art/rpg/bake.ts run /art/rpg/review.js all '{"weapon":"beam","secondary":"arc"}'` |
| Review page in a browser | `bunx vite --port 8920 --strictPort`, open `http://localhost:8920/art/rpg/review.html?weapon=cannon&secondary=arc` |
| Typecheck | `bunx tsc --noEmit` |

`art/rpg/bake.ts` starts a fresh Chromium for every step (a lost WebGL context cannot spoil the next one),
checks every frame (no missing facing, no empty 1 x 1 frame, portraits not touching the canvas edge) and exits 1
with `FRAME ERROR` / `FAILED` lines when something is wrong; such a step writes nothing (`NOT WRITTEN`). Bakes are deterministic
(no `Math.random`, no clock; use `K.rng(seed)`). Every piece writes its own cache file in `art/rpg/.cache/`,
so re-baking one head replaces only that head's entry in the manifest.

**What is up to date.** Every cached piece records the fingerprint of its model (`art/rpg/fingerprint.js`: world
vertices and normals, materials with their pattern uniforms, shadow flags, muzzle markers) and the pipeline
version it was baked with (`BOARD_VERSION` in `board.js`, `PORTRAIT_VERSION` in `portrait.js`). The queue bakes a
piece when its image is missing, its fingerprint differs from the model's, or its version is older. So: moving
code without changing a model re-bakes nothing; changing one head re-bakes that head, its hardware sets and its
portraits; changing the base re-bakes everything (every layer is cut by the base); a change to the bake settings
needs a version bump. Fingerprints round vertices to 1e-5 tile: building the same part in a different order can
shift a vertex by float32 noise (1e-8 tile) and occasionally mark a piece changed; the re-bake is harmless.
`queue.ts stamp` marks existing pieces current without baking; use it only when you know they match.

## 6. The kit (`art/rpg/kit.js`, `parts.js`, `base.js`, `render.js`, `layers.js`)

`import * as R from '../kit.js'` gives, on top of the shared kit (`R.K`, never edited):

- `R.mats()`: the palette every tower shares: `plate` (light gunmetal, top faces and outer plates), `plate2`
  (mid), `plateDark` (cores and under-plates), `dark` (frames, collar, sleeves), `black` (slots, recesses),
  `steel` / `steelLight` (barrels, rings, bolts), `bore`, `glass`, `rubber`. Do not invent new greys: the
  family look comes from this palette.
- `R.lit('orange' | 'cyan' | 'purple', intensity)`: emissive light material. Orange and cyan belong to every
  head's armour; **purple only to secondary hardware**.
- `R.cbox(w, h, d, mat, { c, b, taper })`: a box with machined 45-degree chamfers (the stepped-plate look);
  `R.slab([[z, y] ...], w, mat)` a side profile extruded across x (cheek plates, brows, feet);
  `R.prism([[x, z] ...], h, mat)` a plan outline extruded up; `R.drum(r, h, mat, sides)` a faceted drum.
- `R.strip(len, th, color, { vertical })`: a light strip in a dark recess; `R.bentStrip(a, b, th, color,
  { dx, dy })` an L strip; `R.vents(w, h, n, { vertical, lit, slotLit })`; `R.inset(w, h, mat)` a raised
  panel on a seam; `R.bolt`, `R.bolts(a, b, n, normal)`. All face +Z; place them with
  `R.onFace(obj, [x, y, z], [nx, ny, nz], spin)`.
- `R.zTube`, `R.zRing`, `R.boreCap`: barrels, clamp rings and muzzle bores along +Z.
- `R.hardPoints({ top, sides, barrels, back, roofY })`: the mounting places a head exposes (section 7).
- `base.js`: `base()`, `PIVOT`, `COLLAR_R` (a head's yoke must stay inside the collar), `FOOT_R`.
- `render.js`: `render()` = the kit's `renderSprite` plus a glow pass (bloom) for emissive parts; `renderTower()` =
  render() with the towers' dark-board look (`TOWER_LOOK`, see the end of this section).
- `R.noShadow(mesh)`: lights, emitters and glow strips cast no shadow. Palette colours also include
  `R.LIGHT.arcWhite` (white-blue of electric arcs), `lensRim` / `lensCore` (the Beam's hot lens), `plasma` (hot
  rose-pink #ff3a8c, the Plasma gun's own cell, coils and muzzles; its hardware on other guns stays purple) and
  `R.mats().accent` (painted orange warhead metal: a shaded colour, not a light).
- `R.barrelFrame(b)` / `R.barrelKind(b)`: build barrel hardware in a barrel hard point's own frame (section 8a).

**Shared weapon parts: `art/rpg/parts.js`** (`import * as P from '../parts.js'`). Everything the six weapon
artists built that another head can use, moved here unchanged (the fingerprints of all 24 heads and their Arc
sets are identical before and after the move). By use:

| Use | Parts |
|---|---|
| bolts | `ringBolts` (on a ring's face, +Z or -Z), `rimBolts` (around a ring, outward) |
| turned and tubular | `turned` (turned profile along z, every step a crisp edge), `zLathe` (smooth lathe along z), `zPrism` (n-sided armoured tube along z, flat facet on top), `zDrum` (n-sided disc along z), `flatUp(n)` (the rotation that lays an `R.drum` along z) |
| housing | `yoke`, `housing`, `mantlet`, `breech` (chamfered rectangular collar), `emitterBlock`, `breechCap`, `pod` (armoured launcher box), `cradle` (trunnion cradle) |
| barrels | `rotary`, `shroud`, `jacket`, `brake` (slotted muzzle brake), `litBand` (glowing band in a groove), `sleeveSpine`, `slots`, `heatSpine`, `focusRing`, `emitter` (glowing lens in an armoured iris), `rail` / `railPair` / `along` (rails that follow a taper) |
| mechanics | `piston`, `recoilCylinder`, `strut`, `braceStrut`, `clamp`, `fins`, `finSet` |
| feed and power | `ammoDrum`, `belt`, `shell`, `cable`, `coolant` (hose with couplings and glowing sleeves), `capCan`, `capBank`, `sideCaps`, `capBlock`, `capCellUp`, `capRod`, `powerBlock`, `insulatorZ`, `insulatorY` |
| electric | `arcBolt(a, b, seed, amp, n, r, color, intensity)` (jagged filament; white-blue by default, `R.LIGHT.purple` for secondary hardware), `arcPair`, `prong` |
| missiles | `missile`, `socket` (launch-tube socket), `honeycomb` (honeycomb launch face), `radar` (mast with phased array), `warheadMat` |

Laying a drum along z: three.js applies Euler angles as Rx * Ry * Rz, so the spin about the drum's own axis must be
the y term: `rotation.set(Math.PI / 2, Math.PI / n, 0)` (`P.flatUp(n)`). The old `(Math.PI / 2, 0, Math.PI / n)`
tilts the axis by PI / n. Every head uses `flatUp` now: round 3 removed the last tilted parts and the `legacyTilt`
switches (Cannon jacket, Arc insulator discs and its `zDrumLegacy` drums on Voltage and Network, the Seeker Battery's
lens drum, the Mass Driver's side hatches). Never write the old form again.

**The towers' look on the dark board (round 3, `render.js`).** Board and portrait colour layers are rendered with
`renderTower()` and `TOWER_LOOK`: exposure 0.65 (render() default 0.62), orange strips x 3.8 / 3.2 and cyan x 3.6 / 3.0
(purple and the Arc's white unchanged), glow halo r 0.026 tile, k 1.1 (0.022, 0.9), and a cool rim post-process
(`rimLight`: 0.007 tile = 2 px at 312, strength 0.45, colour 170/210/230, weighted up 1, upper diagonals 0.8, sides
0.7, lower diagonals 0.45, down 0.3; saturated light pixels skipped so the lights stay pure). The rim of an upper
layer is computed against the union with the layers below it (the `under` argument: S of the bake), so only the
tower's outer outline is lit, not where the head meets the base. `render()` itself is unchanged: the world artist's
units (art/rpg/world/bakeunits.js) and board call it and stay byte for byte the same. Any change to TOWER_LOOK needs
a BOARD_VERSION and PORTRAIT_VERSION bump. `lab.js looks` renders whole towers with several looks for comparisons.


## 7. Adding a weapon

1. Create `art/rpg/weapons/<weapon>.js` exporting `SCALE` (the Gunner uses 1.25: model at a comfortable
   size, tower.js scales head and hardware together) and `HEADS = { plain, <path id> x 3 }`, each
   `{ name, build() }`. `build()` returns `{ head, muzzles, hp }`:
   - `head`: a Group with its origin at the pivot (y = 0 is the collar's top), nose along +Z. Start with
     `yoke()` so the head sits in the collar the same way on every weapon. Keep the head's lowest parts above
     y = 0.05 outside the yoke radius so nothing cuts into the collar in any facing.
   - `muzzles`: `R.muzzle(head, x, y, z)` at each barrel or launch tube's end.
   - `hp`: hard points (head space, before SCALE), exactly as section 8a says (top spots left then right,
     the free side first, every launch axis with its kind and, if tilted, its dir). Secondary hardware is built
     ONLY from these, so one secondary module fits every head of every weapon. Run `lab.js hpcheck`.
   Build from `art/rpg/parts.js` first (section 6): a part you write that another head could use goes into
   parts.js too (prove with `lab.js fingerprint` that moving it changed nothing).
2. List it in `WEAPON_MODULES` in `art/rpg/tower.js`. The head keys must be the contract's PATHS ids (Plasma:
   `heavy`, `containment`, `flurry`, not its keystones `lance`, `field`, `storm`): `towerBoardArt` looks heads up by
   PATHS id, so a head keyed by a keystone is never found.
3. Iterate with `lab.js shot` / `lineup` at facings 1 (east-south-east, like the portrait), 4 (toward the
   camera) and 12 (away), and `lab.js hwgrid` with an existing secondary; then `bun art/rpg/queue.ts --weapons
   <id>` bakes its heads, the hardware of every secondary on them and the portraits; make the owner pictures
   with `review.js owner '{"weapon":"<id>"}'`.

Silhouette rules: each weapon must be recognisable at k = 0.5 by its weapon geometry (the concept pictures:
Cannon one fat short barrel with a big muzzle ring; Missile Launcher a box of 2 x 3 missile tubes with
orange-tipped missiles; Railgun a long open rail assembly with glowing cyan coils between the rails; Arc
insulator stacks and emitter prongs, never a coil with a ball on top; Beam a lens emitter with a focusing
barrel; Plasma a caged glowing containment cell feeding coil-wound barrels, in rose-pink). Each specialization must change the silhouette (barrel count, length, bulk, an added drum or box),
not only details. Barrels may reach 0.55 to 0.68 tiles from the pivot before SCALE (0.7 to 0.98 tile after):
longer than that and the tower covers its neighbours. Keep the base (do not model your own): it is the shared
family piece.

**Previews before a gun is adopted: `art/rpg/next/preview.js`.** It renders a gun or hardware that is not registered
yet (no cache, no manifest: pictures to a scratch folder) as the game would show it: `look` (the portrait), `board` (16
facings), `sheet`, `shot`, `hpcheck`. It was made for Plasma and its pictures feed the site's preview page; for a
future gun, point its two imports at the new modules, show the owner, then register as above.

## 8a. Hard points (the contract between heads and secondary hardware)

All in head space (pivot at the origin, y up, nose +Z), before the weapon's SCALE; tower.js scales head and
hardware together. `bun art/rpg/bake.ts run /art/rpg/lab.js hpcheck '{}'` checks every head against this.

- `top`: exactly two roof spots `[x, y, z]`, ordered left (-x) then right (+x); when the roof carries something
  that leaves room on one side only, both are on that side, ordered front then back (Gunner Autocannon: right of
  the magazine). y is the roof surface where hardware stands. **Room guaranteed:** an upright cylinder of radius
  0.045 from 0.045 to 0.2 above each spot is free of the head; the first 0.045 may hold surface detail (plates,
  bolts, strips): hardware brings a socket at least that tall. The two spots are at least 0.1 apart.
- `sides`: exactly two side mounts `{ p, n }` with n = [+1 or -1, 0, 0]. **The free side comes first:** `sides[0]` is
  the side with room for a pod (normally -x; +x when the head carries its own drum, hoist or box on -x, as the
  Gunner, the Cannon's Heavy Artillery); `sides[1]` is the other and may be crowded: put only small parts there.
  **Room guaranteed:** a box from 0.015 to 0.07 out along n, +-0.06 in y and +-0.09 along the side, centred on p (the
  first 0.015 may hold bolts and strips).
- `barrels`: every launch axis, as `{ x, y, z0, z1, r, kind, dir?, w?, h? }`. The axis starts at (x, y, z0) and runs
  along `dir` (a unit vector; default +Z) for z1 - z0: z0 is where the free length starts (after the mantlet,
  breech or sleeve), z1 where it ends (before the muzzle brake, emitter or warhead). r is the radius of the envelope
  around the axis: hardware puts bands at r + 0.01 and lines on r. `kind`:
  - `'tube'` (default): one barrel, r its outer radius. Several separate barrels = several entries (the Autocannon's
    two, the Missile Launcher's six missiles, the Arc's two prongs).
  - `'cluster'` (also written `cluster: true`): a rotary or bundled group treated as one: r is the bundle's outer
    radius.
  - `'pair'`: two rails or prongs worked as one envelope (Railgun): r is the half-diagonal of the pair's section;
    `w` and `h` give its width and height for rectangular collars.
  - `'pod'`: a box of launch tubes (the Swarm's honeycomb pods): r as for a pair, `w` and `h` the launch face, z1
    at the face's front; give `dir` when the pod is tilted (the Swarm's pods are raised 0.13 rad: `dir` =
    [0, sin, cos] and the start point is taken through the same transform as the pod).
  `flare` (optional): the radius around the axis, in the units of `r`, of whatever the head carries in front of z1
  (muzzle brake, swell, emitter housing, claws, a six-bore drum, a fan emitter); absent means `r`. Hardware that
  reaches past the muzzle uses it to clear the device. Set from `lab.js flares` (measures, for every barrel of every
  head, the widest head geometry in front of z1 nearest that axis): gunner heavy 0.07, precision 0.055; cannon plain
  0.12, heavy 0.175, cluster 0.18, siege 0.075; beam plain 0.18, focus 0.11, sweep 0.42; arc plain 0.135, chain 0.27.
  The others carry nothing wider than `r` in front (or nothing at all: gunner plain and rapid end at z1). The Beam's
  Pulsed Laser has `r` 0.205: the envelope over its four capacitor banks, not the bare barrel.
  Build barrel hardware with `R.barrelFrame(b)` (a group at the start, turned along `dir`; local z from 0 to L)
  so tilted barrels and pods are followed. **Guaranteed:** a free length z1 - z0 of at least 0.05, and r is the
  envelope over that length. Not guaranteed: an empty annulus; barrels carry their own rings, clamps, belts and
  strips, so barrel hardware clamps over them (bands at most about 0.05 long, glow lines thin, as the Arc's).
- `back`: the rear face centre `[x, y, z]`; room for a box 0.08 deep behind it. `roofY`: the roof height.

Adjusting a head's hard points changes only its hardware layers (the head's own images stay); the queue re-bakes
exactly those.

## 8. Adding a secondary's hardware

Create `art/rpg/secondary/<weapon>.js` exporting `NAME` and `build(hp)` (a Group in head space, built from
the hard points, section 8a; barrel parts inside `R.barrelFrame(b)`), list it in `SECONDARY_MODULES` in
`tower.js`, and run `bun art/rpg/queue.ts --secondaries <s>` (it bakes that hardware on every head that lacks it). Hardware uses purple light (`R.lit('purple')`) and keeps the primary weapon readable: add to the head,
do not cover the weapon. The concept examples: Arc = field-coil stacks on the roof and purple energy on the
barrels (`secondary/arc.js`); Beam = an emitter lens and focusing ring; Field = rings or orbiting nodes around
the head; Plasma = glowing cells beside the head and purple-lit rails; Missile = a small pod of tubes on the
roof or side; Cannon = a short secondary tube under the main weapon.

## 9. Known limits

- The hardware layer is drawn over the head; a hardware part that should pass BEHIND a part of the head is
  cut correctly (rendered with the head as a holdout), but the head is never cut by the hardware, so hardware
  may not wrap around or enclose the head (a full ring around the head would need a back and a front layer).
- The base does not change with the secondary (no purple on the base): the hardware layer carries all purple.
- Glow is baked into the images (a soft halo just outside the strips); it does not pulse. Animated effects
  (spinning barrels, discharges, muzzle flashes) are the renderer's 2D effects at `head.muzzles`.

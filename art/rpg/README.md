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
| Facings | 16, index 0 = east, clockwise on screen (4 = south, 8 = west, 12 = north), as `src/art/manifest.ts` |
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

Six weapons, each with a plain head and three specialization heads (24 heads); each head can carry the hardware
of any of the five other weapons as its secondary mastery (24 x 5 = 120 hardware sets).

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
| a weapon type, everything (4 heads, 20 hardware sets) | 4 x 350 + 20 x 320 KB = about 7.8 MB | 4 x 155 + 20 x 100 KB = about 2.6 MB |

The whole roster:

| | Count | Frames | Bytes | Bake time |
|---|---|---|---|---|
| heads (6 weapons x 4) | 24 atlases + 24 shadow atlases | 768 (384 colour, 384 shadow) | about 8.4 MB | about 55 min |
| hardware (24 heads x 5 secondaries) | 120 + 120 | 3840 | about 38 MB | about 4.6 h |
| portraits | 1 base + 24 heads + 120 hardware | 145 images | about 16 MB | about 2.1 h |
| total | | 4753 frames + 145 portraits | about 62 MB on disk | about 7.5 h of baking |

That is large on disk but the game never loads it all: images are loaded per tower when that tower (or its page)
is shown, 0.4 to 0.6 MB per tower on the board. The bake is done piecewise (`weapon <w> --secondary <s>` is
about 12 minutes per weapon and secondary), and each piece only needs re-baking when its model changes.
If the total ever matters: hardware atlases are the bulk (80 %); hardware frames could be cropped tighter
(the glow halo widens them) or baked for the plain head only and reused on the specializations through shared
hard points, at the cost of fitting worse.

## 5. Commands

Run from `/home/user/td`, **always behind the shared lock** (one bake at a time across all agents):

| What | Command |
|---|---|
| Bake a weapon (board heads, hardware of every secondary that has a module, portraits, manifest) | `flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock bun art/rpg/bake.ts weapon gunner` |
| Only some heads / secondaries | `... weapon gunner --only rapid,heavy --secondary none,arc` (`none` = the head itself) |
| Skip portraits while iterating | `... weapon gunner --only plain --no-portraits` |
| The shared base (board and portrait) | `... bun art/rpg/bake.ts base` |
| Regenerate `src/rpg/art/manifest.ts` from the cached pieces | `bun art/rpg/bake.ts manifest` (no lock needed) |
| Lab: one tower at one facing / the four heads with and without a secondary | `... bun art/rpg/bake.ts run /art/rpg/lab.js shot '{"spec":"rapid","secondary":"arc","facing":1}'`, `... lineup '{"weapon":"gunner","facing":4}'` (PNGs to the scratch folder `rpg-art/`) |
| Review sheets from the baked images (no lock: no WebGL) | `bun art/rpg/bake.ts run /art/rpg/review.js all '{}'` -> `review-board-phone.png`, `review-facings.png`, `review-portraits.png`, `review-portrait-*.png` |
| Review page in a browser | `bunx vite --port 8920 --strictPort`, open `http://localhost:8920/art/rpg/review.html` |
| Typecheck | `bunx tsc --noEmit` |

`art/rpg/bake.ts` starts a fresh Chromium for every step (a lost WebGL context cannot spoil the next one),
checks every frame (no missing facing, no empty 1 x 1 frame, portraits not touching the canvas edge) and exits 1
with `FRAME ERROR` / `FAILED` lines when something is wrong: never ship such a bake. Bakes are deterministic
(no `Math.random`, no clock; use `K.rng(seed)`). Every piece writes its own cache file in `art/rpg/.cache/`,
so re-baking one head replaces only that head's entry in the manifest.

## 6. The kit (`art/rpg/kit.js`, `base.js`, `render.js`, `layers.js`)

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
- `render.js`: `render()` = the kit's `renderSprite` plus a glow pass (bloom) for emissive parts.
- Weapon helpers you may reuse from `weapons/gunner.js`: `yoke()` (the turning drum every head starts with),
  `housing()` (layered armoured body: core, stepped roof, three-plate cheeks, cable runs, rear vents), `mantlet()`,
  `rotary()` (barrel cluster with bolted clamps and a muzzle ring), `shroud()` (octagonal slotted barrel shroud),
  `ammoDrum()`, `belt()` (ammunition belt along a curve), `fins()` (radial cooling fins), `brake()` (slotted
  muzzle brake), `cable()` (insulated cable with clamps).

## 7. Adding a weapon (Cannon, Missile Launcher, Railgun, Arc, Beam)

1. Create `art/rpg/weapons/<weapon>.js` exporting `SCALE` (the Gunner uses 1.25: model at a comfortable
   size, tower.js scales head and hardware together) and `HEADS = { plain, <path id> x 3 }`, each
   `{ name, build() }`. `build()` returns `{ head, muzzles, hp }`:
   - `head`: a Group with its origin at the pivot (y = 0 is the collar's top), nose along +Z. Start with
     `yoke()` so the head sits in the collar the same way on every weapon. Keep the head's lowest parts above
     y = 0.05 outside the yoke radius so nothing cuts into the collar in any facing.
   - `muzzles`: `R.muzzle(head, x, y, z)` at each barrel or launch tube's end.
   - `hp`: hard points (head space, before SCALE): `top` (two roof spots for coils, emitters, cells),
     `sides` (left `-x` first: `{ p, n }`), `barrels` (`{ x, y, z0, z1, r, cluster? }` for every tube, a cluster
     as one entry with its outer radius), `back`, `roofY`. Secondary hardware is built ONLY from these, so
     one secondary module fits every head of every weapon.
2. List it in `WEAPON_MODULES` in `art/rpg/tower.js`.
3. Iterate with `lab.js shot` / `lineup` at facings 1 (east-south-east, like the portrait), 4 (toward the
   camera) and 12 (away); then bake with `weapon <id> --no-portraits`, look at the review sheets, then bake
   with portraits.

Silhouette rules: each weapon must be recognisable at k = 0.5 by its weapon geometry (the concept pictures:
Cannon one fat short barrel with a big muzzle ring; Missile Launcher a box of 2 x 3 missile tubes with
orange-tipped missiles; Railgun a long open rail assembly with glowing cyan coils between the rails; Arc
insulator stacks and emitter prongs, never a coil with a ball on top; Beam a lens emitter with a focusing
barrel). Each specialization must change the silhouette (barrel count, length, bulk, an added drum or box),
not only details. Barrels may reach 0.55 to 0.68 tiles from the pivot before SCALE (0.7 to 0.98 tile after):
longer than that and the tower covers its neighbours. Keep the base (do not model your own): it is the shared
family piece.

## 8. Adding a secondary's hardware

Create `art/rpg/secondary/<weapon>.js` exporting `NAME` and `build(hp)` (a Group in head space, built from
the hard points), list it in `SECONDARY_MODULES` in `tower.js`, and bake `weapon <w> --secondary <s>` for every
weapon. Hardware uses purple light (`R.lit('purple')`) and keeps the primary weapon readable: add to the head,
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

# Sprite specification: one machine for the game board

This document says what the game engine needs in order to draw one tower ("machine") on the board. It is
technical only: it fixes geometry, layers, file formats and names. It says nothing about what the machine
should look like; the design is yours.

The engine draws with plain 2D canvas `drawImage` calls. It does not rotate, deform or re-light images, and it
does no depth sorting inside a machine. Everything that turns or moves is a separate picture.

## 1. Geometry

| Item | Value |
|---|---|
| Game scale | 78 px per board tile |
| Delivery scale | 4x: **312 px per tile** |
| Canvas of every file | **512 x 512 px**, RGBA |
| Anchor in every file | pixel **(256, 384)**: the centre of the machine's tile, on the ground |
| Projection | orthographic (no perspective) |
| Camera height | 50 degrees above the ground |
| Body orientation | turned 30 degrees about the vertical axis (a three-quarter view) |
| Ground foreshortening | lengths along the screen's vertical axis are x 0.766 (sin 50); a ground circle is an ellipse with height 0.766 x width |
| Height above ground | 1 tile of height = 0.643 tile on screen (cos 50) = 200 px upward at delivery scale |
| Light | from the upper left of the screen, about 46 degrees high; shadows fall toward the lower right |

Size envelope at delivery scale, measured from the anchor:

- The body's footprint on the ground: about 170 px wide (0.55 tile). It must not exceed 280 px.
- Total height of body plus modules: up to 312 px above the anchor.
- A turning part may reach up to 200 px from the anchor in any direction.
- Nothing may touch the canvas edge.

The machine is drawn at about 42 x 49 px in the game, so every layer is downscaled by 4 after delivery.

## 2. Registration

Every file uses the same canvas and the same anchor pixel. Layers are stacked by the engine at that anchor
without any offset, so a part that sits on the body must be drawn exactly where it sits on the body. A layer
that is shifted by a few pixels between files shows as a jump in the game.

## 3. Layers

One machine consists of a body and up to two modules out of a set of modules. Any two modules of the set can
be on the body at the same time, so:

- each module has its own mounting place on the body, and no two modules overlap on screen in any direction
  or animation frame;
- a module layer contains the module only, never the body;
- where the body hides part of a module, that part is cut out of the module layer (transparent). The engine
  draws the body first and the modules over it, in one fixed order, back to front.

A module is one of three kinds:

| Kind | Pictures | Use |
|---|---|---|
| `static` | 1 base | a part that never moves |
| `idle` | 4 frames, played in a loop at 4 to 6 fps, drawn instead of the base | a part that moves but does not aim |
| `aiming` | 1 base (the mount, static) plus 16 directions of the turning part, drawn over the base | a weapon that turns toward its target |

Full list of pictures for one age:

| Layer | Count | Content |
|---|---|---|
| `body` | 1 | the body, no modules |
| `body-shadow` | 1 | the body's shadow on the ground only (see section 5) |
| `band-<module>` | 1 per module | a small coloured overlay on the body that marks the machine's main module; same place for all modules, colour differs |
| `<module>-base` | 1 per module | static part of the module; for an `idle` module this equals frame 0 |
| `<module>-shadow` | 0 or 1 per module | the module's extra shadow on the ground |
| `<module>-idle-<n>` | 4 per `idle` module | n = 0..3 |
| `<module>-turret-<nn>` | 16 per `aiming` module | nn = 00..15, see section 4 |

There are three ages, each with its own body and its own version of every module: `industrial`, `modern`,
`future`. The layer list is the same in each.

The current set of modules, with the id used in file names:

| Id | Kind |
|---|---|
| `shooter` | aiming |
| `bombard` | aiming |
| `storm` | aiming |
| `marksman` | aiming |
| `rally` | idle |
| `snare` | idle |
| `plague` | idle |
| `treasury` | idle |

With this set that is 106 pictures per age.

## 4. Directions of a turning part

A turning part is delivered in 16 directions, 22.5 degrees apart. Direction 0 points to the right of the
screen; indices go clockwise as seen on screen.

| Index | Points toward | Index | Points toward |
|---|---|---|---|
| 00 | east (screen right) | 08 | west (screen left) |
| 02 | south-east | 10 | north-west |
| 04 | south (screen bottom) | 12 | north (screen top) |
| 06 | south-west | 14 | north-east |

Odd indices lie halfway between their neighbours.

The direction is a direction on the ground. For index i, angle a = i x 22.5 degrees, a part of length L tiles
that lies horizontally at height h tiles above the ground runs on screen from its pivot by

```
dx = L * cos(a) * 312
dy = L * sin(a) * 312 * 0.766
```

and the whole part sits `h * 200` px above the pivot's ground point. The pivot is the same canvas pixel in all
16 pictures. The part must look like the same object in all 16 pictures: same length, same proportions, same
colours, lit from the same screen direction (upper left).

A part that aims upward at a fixed angle (for example a mortar tube) keeps that angle in all 16 pictures.

## 5. Shadows

Colour layers contain no ground shadow. Shadows are separate files:

- black (`#000000`) with alpha only; the shadow's darkness is its alpha, at most about 45 percent;
- soft edge;
- they lie on the ground and fall from the object toward the lower right;
- same canvas and anchor as every other file.

Shading on the object itself (dark sides, contact shadows between parts) belongs in the colour layer.

## 6. Pixel format

- PNG, 8 bits per channel, RGBA, straight (not premultiplied) alpha.
- Fully transparent background: alpha 0 everywhere outside the object. No ground, no backdrop, no frame, no
  text, no watermark.
- Antialiased edges against transparency. No white or dark fringe: the colour of half-transparent edge pixels
  is the object's colour.
- No glow or effect that extends far beyond the object. Shots, flashes, beams, explosions and smoke are drawn
  by the game's code and must not be in the pictures.

## 7. Points the engine needs

For every module the engine needs the point where its shots or effects start (the muzzle), and the point on
the ground directly beneath it. For an `aiming` module it needs both for each of the 16 directions.

Deliver them in one JSON file per age, in canvas pixels of the 512 x 512 files:

```json
{
  "age": "industrial",
  "canvas": [512, 512],
  "anchor": [256, 384],
  "pxPerTile": 312,
  "modules": {
    "shooter": {
      "kind": "aiming",
      "muzzle": [[x, y], "... 16 entries, index 00 to 15"],
      "ground": [[x, y], "... 16 entries"]
    },
    "snare": {
      "kind": "idle",
      "fps": 4,
      "muzzle": [x, y],
      "ground": [x, y]
    }
  }
}
```

`ground` is `muzzle` moved straight down by the muzzle's height above the ground (200 px per tile of height).

## 8. Files

```
<age>/body.png
<age>/body-shadow.png
<age>/band-<module>.png
<age>/<module>-base.png
<age>/<module>-shadow.png
<age>/<module>-idle-0.png ... <module>-idle-3.png
<age>/<module>-turret-00.png ... <module>-turret-15.png
<age>/points.json
```

`<age>` is `industrial`, `modern` or `future`.

## 9. Portraits (menus and website)

Separate from the board pictures, the interface shows a large picture of a machine, also built from layers:

- 640 x 640 px, RGBA, transparent background, same projection and light as above, at any scale that fills the
  canvas, with the same scale and position in every file of an age;
- `portrait/<age>/body.png`: the body, with its ground shadow in this layer;
- `portrait/<age>/<module>.png`: one layer per module, module only, cut where the body hides it;
- no directions and no animation frames.

That is 9 files per age.

## 10. Checks before delivery

1. Every file is 512 x 512 (portraits 640 x 640), RGBA, with alpha 0 in the corners.
2. Stacking `body`, any `band`, and any two modules' `base` pictures at the same position gives a complete
   machine with no gaps, no doubled parts and no overlap between the two modules.
3. For each `aiming` module: the 16 turret pictures, shown in order, turn smoothly clockwise around one pivot
   pixel, and the part keeps its size.
4. For each `idle` module: the 4 frames loop without a jump from frame 3 to frame 0.
5. Colour layers have no ground shadow; shadow files have no colour.
6. `points.json` has 16 muzzle and 16 ground entries for every `aiming` module, and each muzzle lies on the
   tip of the part in the matching picture.

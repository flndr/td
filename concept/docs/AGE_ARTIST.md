# Brief for an age artist

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

You produce the complete art of ONE technology age for the tower defense game "Age of Defense" in /home/user/td. Your age and its content are named in your instructions. Four other artists are doing four other ages at the same time, and the art lead is finishing the Modern Age and still improving the shared kit's insides.

The look was chosen by the player from a test: small 3D models, pre-rendered to sprites, daylight, in the spirit of remastered 1990s strategy games, with every design our own. Your sprites are built as three.js models in code, baked to image atlases by the pipeline, and drawn by the game as plain images.

## Read first, in this order

1. `/home/user/td/art/README.md` — the art lead's instructions: how to add an age, the kit's functions, sizes, anchors, colours, naming, the checklist, how to bake, how to review, the style rules, and the mistakes already made. This is your rulebook; where it and this brief differ on technique, the README wins.
2. The Modern Age sources as the worked example: `/home/user/td/art/ages/modern/` (`index.js`, `towers.js`, `units.js`, `board.js`). It is a first pass that is still improving: use it for scale, colour discipline, structure and limits, not as detail to copy.
3. `/home/user/td/concept/docs/STYLE_RTS2.md` — the look brief and what must not resemble other games. The player's two reference screenshots are in /tmp/claude-0/s/158573741181/scratchpad/refs/ (general idea only; never reproduce anything in them). The approved look test: /tmp/claude-0/s/158573741181/scratchpad/ages-rts2/a3d/board.png.
4. `/home/user/td/concept/docs/AGES.md` — your age's row in the "Six ages" table and its column in the tower-family table (written before the look became daylight: take the content, ignore the night lighting). `/home/user/td/concept/docs/BUILD.md` rulings 9 and 12 to 14.

## What to produce for your age

- **Every tower form of your age** (listed in your instructions), each a static base plus, where the form aims, a turning part at 16 facings; forms that do not aim may have a short idle loop. Each must read as what it is at phone size (a tile is 39 px on screen), be told apart from the others by silhouette alone, carry its family's role colour as paint, cloth or trim, keep a round or octagonal base inside its tile, and stay within the height limit over the lane behind it.
- **Nine unit kinds**, all red team, infantry about a third of a tile tall: the seven ordinary kinds at 8 facings with a 4-frame walk (`mite` the basic foot soldier of the age, `runner` fast, `swarmling` tiny and numerous, `brute` big and armoured, `shield` a shield bearer, `splitter` a carrier that visibly holds several, `healer`), a `champion` and the age `boss` at 16 facings. Suggestions are in your instructions; choose designs that are instantly different from each other at that size.
- **The Greenwood board in your age**: the same lane and grid as every age, daylight, calm natural ground with fine texture and real variety, the age's road along the lane, the entrance at the top-left where the lane enters and the defended gate at the bottom where it leaves (a gate facing the camera). Three fixed scenery plots, the same tiles in every age, can never be built on, and every age fills all three with standing scenery of its era (north-east: (5,0) (6,0) (7,0) (8,0) (9,0) (9,1); south-west: (0,12) (1,12) (0,13) (1,13); south-east: (9,12) (8,13) (9,13); the kit has the list as `K.SCENERY_PLOTS`). Every other tile that is not lane is buildable, so elsewhere standing scenery fits only in the half-tile margins above and below the grid and on lane tiles beside the road; the baker warns otherwise. The ground itself must say which age this is.
- Baked output and manifest for your age, produced by the pipeline's commands.

## How to work

- Create files only in `/home/user/td/art/ages/<age>/`. Do not edit `art/kit/`, `src/art/manifest.ts` or another age's files. If the kit truly lacks something, add it in your own `art/ages/<age>/lib.js` and list it as a kit request in your report.
- Bake with `bun art/bake.ts <age>` (it writes `public/art/<age>/`, `src/art/ages/<age>.ts` and `art/.cache/<age>.json`); while iterating, bake parts (`towers:<family>`, `units`, `board`) as the README describes. Five agents are baking on four cores with software rendering, so bakes are slower than the README says: bake the smallest part that shows your change.
- Review sheets: `bun art/bake.ts run /art/kit/review.js sheets '{"age":"<age>","x":0}' --out /tmp/claude-0/s/158573741181/scratchpad/<age>-art`. Open the PNGs with the Read tool and look at them at full size and at phone size, every round. Judge them next to the Modern sheets and the look test: same game, an earlier or later era.
- Start with one tower form and the mite, carried all the way through bake and review, before building the rest; then the remaining forms, the units, the boss, the board.
- The kit's look shifted after the "kit ready" signal (tone mapping, team red, terrain palettes) and is now frozen, insides included. Re-bake your whole age once at the very end and make the final review sheets from that bake.
- No git. No new dependencies. Scratch files under `/tmp/claude-0/s/158573741181/scratchpad/<age>-art/`.

## Report

What you produced (forms, unit kinds, boss, board) and the baked sizes; one line per tower form and per unit kind on how you made it readable; the review sheets' paths, including one of the whole board at phone size; what you think is weakest; kit requests; anything in the README that was wrong or missing; and anything of yours that could be mistaken for a design from an existing game, with what you did about it.

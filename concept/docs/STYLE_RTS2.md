# Look test, round 2: towards the player's reference

> **Note (2026-12-06).** The look described here stays. The theme changed: towers are AI machines that are augmented, and the game starts in the Industrial Age (Stone, Bronze and Medieval are dropped). See `concept/docs/VISION.md`.

## Where we are

The game is a portrait-phone tower defense (see /tmp/claude-0/s/158573741181/scratchpad/BRIEF.md) that is getting technology ages (see /tmp/claude-0/s/158573741181/scratchpad/AGES.md). The player asked for the look of classic 1990s strategy games "remastered". A first style test was made for two ages:

- /tmp/claude-0/s/158573741181/scratchpad/ages-rts/medieval/board-day.png
- /tmp/claude-0/s/158573741181/scratchpad/ages-rts/industrial/board-day.png

The player then sent two reference screenshots from remastered editions of such games and said: **"This is what I was looking for — as a general idea. Don't copy it exactly."**

- /tmp/claude-0/s/158573741181/scratchpad/refs/player-reference-1.jpg
- /tmp/claude-0/s/158573741181/scratchpad/refs/player-reference-2.jpg

Look at all four images before you start. The first test got the camera family, the daylight and the tiny armies right. Measured against the references it still misses in four ways, and closing those gaps is this round's job.

## What to take from the references (general qualities only)

1. **Things look like rendered 3D models**, not flat drawings: solid volumes, smooth shading across curved surfaces, crisp panel lines, small highlights, ambient darkening where parts meet, soft shadows on the ground. The first test reads as clean vector illustration with outlines.
2. **The view is turned.** Buildings and vehicles are seen from above and from a corner, so the top and TWO sides are visible. The first test only ever shows tops and south faces, which looks like cut-outs standing in a row.
3. **The ground is natural, detailed and calm.** Finely textured grass or snow in close tones, bare-earth patches, rivers with soft banks, rocky ridges, trees in clumps, roads that blend into the terrain at their edges. Under each structure the ground is worn to a dirt or concrete apron. Large quiet areas let the small, saturated units stand out. The first test's ground is busy and tile-like.
4. **Scale and colour.** Structures are large and chunky, units are small, team colour is strong and saturated against muted terrain.

## What NOT to take

Nothing specific. No building, vehicle, unit, defence structure, resource field, emblem, interface element or map layout from the references or from any game may be reproduced or closely imitated. Every design is ours: our eight tower families in their forms from AGES.md, our lane, our swarm. If something of yours would make a fan say "that is the X from that game", redesign it. In particular, do not make a coil-with-a-ball lightning tower, onion-domed or smokestack-crowned red factories, or faction symbols of any kind.

## The scene to render (same for everyone, so results can be compared)

**Modern Age, open country.** Board 780 x 1092 px: 10 x 14 tiles at 78 px, ground seen flat from above, our lane exactly as in the game (`buildPath()` in /home/user/td/src/path.ts, `WAYPOINTS` in /home/user/td/src/config.ts).

- Terrain: temperate grassland with the qualities above; a few clumps of trees; a low rocky ridge along one side; a stream that crosses a corner of the board, with a simple culvert or short bridge where the road crosses it. The lane is a two-lane asphalt country road with worn shoulders that fade into the grass. Keep big calm areas.
- The swarm comes from a pass or road cutting at the top-left where the lane enters. At the bottom, where the lane leaves, stands the thing the player defends: a headquarters compound designed as a gate that faces the camera.
- The eight Modern tower forms on the standard tiles (column, row; 0-based): Machine-Gun Nest (Shooter, cyan) at (2,3) and (6,7); Howitzer (Bombard, blue) at (4,3) and (3,9); Cryo Sprayer (Snare, ice) at (6,3) and (5,10); Bank Tower (Treasury, gold) at (9,7); Sniper Nest (Marksman, mint) at (3,6); Radar Tower (Rally, white) at (5,6); Toxin Sprayer (Plague, green) at (6,9); Arc Projector (Storm, violet) at (2,10). Role colours are in AGES.md. Each tower stands on a small foundation with a worn apron, carries its role colour as paint and trim, and has a faint ring of that colour on the ground. A tower's base stays inside its tile; its body may rise above it but should not cover more than roughly 0.4 tile of the lane tile behind it (thin masts may reach further).
- The swarm: about 120 red-team units on the road, small (infantry about a third of a tile tall): riflemen as the basic type, fast scouts on motorbikes, heavy troopers, shield carriers, light trucks as the carriers that split, medics or standard bearers. A Tank as the age boss in the middle third of the lane, with a health bar.
- A few attacks frozen mid-action: tracers, a shell in flight with its shadow, an explosion, frost, a poison pool, an arc, floating damage numbers.
- Sun from the north-west, soft shadows to the south-east, as in the first test.

## Deliverables

In your output folder (given in your instructions):

1. `board.png` (780 x 1092): the scene.
2. `tower-<role>.png` (320 x 320) for the eight forms (roles: shooter, bombard, snare, treasury, marksman, rally, plague, storm), each on a patch of terrain with its apron and ring; and `boss.png` (320 x 320).
3. `turntable.png`: the Howitzer's turning part at 8 facings in a row, at board scale and enlarged, to show that aiming works in this look.
4. `units.png`: every unit type enlarged, each in at least 4 facings, plus a 4-frame walk for the rifleman.
5. `board-390.png`: the board at 390 px wide, which is what the player actually sees on a phone.

## Judge your own work

At every round look at your board at full size and at 390 px, next to the two references and next to the first test. Ask: Does it share the references' qualities 1 to 4 above? Would the player say "yes, that general idea"? Is every tower distinct at phone size? Is the red army readable against the ground? Is anything of ours too close to something in the references?

## Report

Paths of all deliverables. How close you got on each of the four qualities, honestly, and what still separates your result from the references. What your approach costs: time to make one tower form and one unit type, size of the image data the game would have to ship for six ages (41 tower forms, about 8 unit types per age, 6 bosses, 6 boards), what the game's renderer would have to do at run time, and anything that would be hard on a phone. What you would do next.

Rules: put your code under /home/user/td/concept/rts2/<your-route>/ and your images in your output folder. Do not edit anything else under /home/user/td, do not add dependencies, no git. Chromium and Playwright are pre-installed (`require('playwright')` works anywhere; never run `playwright install`). Serve pages with `cd /home/user/td && bunx vite --port <your port> --strictPort --bypass-lock` and stop the server when you finish.

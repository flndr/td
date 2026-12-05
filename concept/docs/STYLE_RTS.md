# Style test: "classic 1990s strategy game" look

## What the player asked

After seeing the six ages as night-time, straight-from-above dioramas, the player asked: "Can we make the style similar to the games Age of Empires, Command & Conquer, Tiberium Conflict or Red Alert?"

So they want the look of that family of games: the camera angle, the sprite look, the readable terrain, armies of small units. This test shows them what that would look like for our game before anything is rebuilt.

## The boundary

We take the general visual language of 1990s real-time strategy games, which many games share. We do NOT copy any specific game. Every tower, unit, building, terrain tile and effect must be an original design. No sprites, unit or building designs, interface layouts, logos, fonts or names taken from or imitating a particular title. If a design of yours would make someone say "that is the X from game Y", change it.

## The style, concretely

**Camera.** The ground stays exactly as in our game: a flat plane of 10 x 14 square tiles seen from above, same lane, same tile positions, so the simulation and touch input do not change. Everything that stands on the ground is drawn in a three-quarter view, as if the camera looks down from the south at roughly 55 to 60 degrees: you see the top of a thing and its south (front) face; verticals run straight up the screen; height on screen is about 0.6 to 0.8 of real height. Tall things therefore reach up over the tile north of them. Draw in painter's order by ground position (further south is drawn later).

**Footprints.** A tower still occupies one ground tile and its base must sit inside that tile. Its body may rise above it. Watch what that does to play: towers stand in rows directly south of lane rows, so a tall tower covers part of the lane behind it. Keep the overlap small enough that enemies passing behind stay readable (try a cap around 0.4 to 0.5 tile of overlap for ordinary towers, more only for a showpiece), and say in your report what limit worked.

**Light.** Daylight. One sun, from the north-west (top-left), so the south and east faces are in shade and soft cast shadows fall to the south-east on the ground. Clear, readable, slightly desaturated natural colours for ground and materials; saturated colour is kept for team and role colour and for effects.

**Terrain.** Like a map from those games: ground with real variety (grass in several tones with dirt patches and tufts; packed earth; cobbles; sand), not one flat fill. Trees as clumps with visible trunks and crowns in the three-quarter view, rocks, low cliffs or ridges at the board edges, water where it fits, fences, small props. The tile grid is only hinted (a tower placed anywhere must still look right). The lane is a real road of the age, clearly different from buildable ground.

**Sprite look.** Chunky, readable, slightly exaggerated proportions, as if rendered from small 3D models: a lit side, a shaded side, crisp edges, a contact shadow and a cast shadow. Strong silhouettes that survive at phone size.

**Team and role colour.** The player's side carries each tower's role colour (the eight colours in AGES.md) as painted trim, flags, roofs or cloth, plus a faint ring of that colour on the ground. The swarm is the red team: every enemy carries red.

**The swarm becomes tiny units.** No more glowing dots. Hundreds of small figures of the age marching down the road in a loose crowd, each only about a third of a tile tall, drawn simply (a few shapes, a shadow, a bob of red), but recognisable: basic foot soldiers, faster ones (riders, dogs, runners), big armoured ones, shield bearers, a carrier that splits into several, a healer or standard bearer. The age boss in the same three-quarter view, with a health bar above it.

**Effects.** Physical, in the same sprite language: arrows, bolts and shells with shadows, muzzle flashes, smoke puffs, dust, classic chunky explosions, floating damage numbers as now.

**Not part of this test.** The HUD and menus.

## What to deliver, per age

Folder: /tmp/claude-0/s/158573741181/scratchpad/ages-rts/<age>/

1. `board-day.png` (780 x 1092): the standard scene (same lane, same tower tiles as in AGES.md, about 120 enemies, the age boss in the middle third, attacks frozen mid-action) in this style, smooth and high-resolution. This is THE look the player chose: think of the modern remasters of those games, with clean detailed sprites, soft shadows and rich terrain, and no visible pixels.
2. (Dropped. The player decided: "No pixel crunch version. I want remastered." Do not make `board-classic.png`; put that effort into `board-day.png`.)
3. `board-dusk.png` (780 x 1092): the day scene under an evening light grade with lit windows, lamps and the towers' role-colour light pools, for comparison with the earlier night dioramas.
4. `tower-<role>.png` (320 x 320) for each tower form of your age, in the new view, on a patch of ground with its role ring; and `boss.png` (320 x 320).
5. `compare.png`: your earlier straight-from-above board and the new `board-day.png` side by side, same size.

Code: /home/user/td/concept/ages/<age>-rts.ts with its own page, exporting painters as before. Reuse your own earlier module freely; do not change its output. Touch nothing outside /home/user/td/concept/ages/. No git. Serve on your earlier port with `--bypass-lock` and stop the server when finished.

## How to judge your own work

Look at every render at full size and shrunk to 390 px wide, many rounds. Ask: Would someone who loved those games feel at home at a glance? Do the tall things that flattened before (siege engines, towers, masts, chimneys, the boss) now read immediately? Can every tower still be told apart at phone size? Is the crowd on the road readable as an army rather than as noise? Does anything hide what the player needs to see?

## Report

Paths; what you changed in each tower's design for the new view; the footprint and overlap limit that worked; which of day and dusk you think works best on a phone and why; what this style would cost to build into the real game beyond art (draw order, things hidden behind tall towers, walking animation for hundreds of units, performance); and anything in this brief that did not work.

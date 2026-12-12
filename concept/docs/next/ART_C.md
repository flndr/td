# ART-C: the five bosses (concept)

Agent ART-C, design round "next" (2026-12-12). Concept models and stills only: nothing in the game, `public/`, `src/`
or the `UNITS` / `BOSS` registry was changed.

- Models: `art/rpg/world/next/bosses.js` (one builder per boss with a state parameter, the run function `stills`).
- Stills: `/tmp/claude-0/s/158573741181/scratchpad/next/art/boss-<id>.png`, `boss-<id>-<state>.png`,
  `lineup-bosses.png` (and `lineup-bosses-1x.png`, the first row on its own).
- Data: `concept/docs/next/data/art-c.json`.
- Render: `flock $L bun art/rpg/world/bake.ts run /art/rpg/world/next/bosses.js stills '{}' --out <dir>` (about 4.5
  min inside the lock at 1024 px, ss 2; `{"px":512,"ss":1,"only":["hive","lineup"]}` for a quick look). The
  stills use bakeunits.js's own look: `render()` with its glow, exposure 0.68, the warm rim, the soft light set,
  facing 2 of 16 (a unit walking towards the lower right), shadow under the model.

## One family, one light code

All five are machines of the same army as the ordinary enemies: dark steel frames, lacquered red plates with worn
edges, red light strips and lenses (the same materials and light colour as `units.js`; its helpers `lens`,
`beam`, `hinge`, `hoverPad` are copied because units.js does not export them). Each boss has its own way of
moving, so no two share a silhouette, and none looks like the Harvester (six legs) or the Walker (two legs, a cab):

| Boss | Moves on | Shape at a glance |
|---|---|---|
| Leviathan | two long tracks | long, low, stepped like a ziggurat |
| Hive | six big wheels | squat, with a dome of hexagonal cells |
| Aegis | three long legs | round body, a crown of four vanes, under a dome |
| Overlord | four hover pads (floats) | a pale spire with a halo ring, on a red deck |
| Colossus | two legs, upright | a hulking giant with huge shoulders, a cannon arm and a fist |

The mechanic lights follow one rule for all bosses (and, I propose, for every enemy; see the questions):

- **red**: the army's own lights (eyes, engines, vents), no mechanic;
- **pale blue**: an energy shield is up. The game already draws enemy shields in this blue (`view.ts`, the
  `ST_SHIELDED` arc, `#5CB8FF` / `#BDEBFF`), so a player has learned it already;
- **green**: repair, both regeneration and healing (new; nothing in the game uses green today);
- **no light**: armour. You read it from the shape: heavy slabs, bolts, bulk. Never from a colour alone.

Every phase also changes the shape, not only the colour (spec section 14: "do not rely exclusively on color").

## Sizes (measured)

Rendered at the game's 234 px per tile and drawn as `view.ts` draws a boss (UNIT_SCALE 1.7, k = 0.283 on a 39 CSS px
tile). These are the sprite's widest and tallest extent, including the glow halo:

| | Atlas (tiles) w x h | On the phone (CSS px) w x h | Tiles across on the phone |
|---|---|---|---|
| Grunt (Trooper) | 0.28 x 0.41 | 17 x 25 | 0.4 |
| Harvester (today) | 1.47 x 1.34 | 97 x 89 | 2.5 |
| Leviathan | 1.55 x 1.38 | 103 x 91 | 2.6 |
| Hive | 1.27 x 1.13 | 84 x 75 | 2.2 |
| Aegis (without its dome) | 1.15 x 1.52 | 76 x 101 | 1.9 (dome 2.0 across) |
| Overlord (without its ring) | 1.24 x 1.40 | 82 x 93 | 2.1 (aura ring 2.9 tiles across) |
| Colossus | 1.49 x 1.50 | 99 x 99 | 2.5 |

So all five are as big as today's Harvester and about five times the size of a Grunt. Note for the lead: the
brief says a boss is "about a tile across"; measured, today's Harvester covers about 2.5 tiles (97 CSS px) on the
phone. I matched the Harvester. `lineup-bosses.png` has three rows on `#0b1018`: the game's size (CSS px), every
boss shrunk to 56 px across (the brief's 45 to 60 px test), and the game's size at 3 x (device pixels on a DPR-3
phone). In the 56 px row each boss is still told apart by its shape alone: the stepped rims, the cell dome, the
round dome with the vanes, the pale spire with the ring, the upright giant. The Leviathan and the Hive are the
closest pair (both red masses on wheels or tracks); the Hive's raised cell dome is what separates them.

## The Leviathan

**Idea:** a land-ship whose hull is a stack of nested armour casings; every layer shot off leaves a smaller ship.

**Silhouette:** long and low on two tracks, a ram prow with steel tusks, a stepped hull like a ziggurat, a command
bridge with a twin gun on top, two exhaust stacks at the stern.

**Phases (in the model, `leviathan({ layers })`):** each armour layer is a full casing (outer = widest and lowest)
with its own **rim of red light** along its upper edge, so from the camera's angle the rims read as nested rings:
**count the rims = layers left**. A shot-off layer is gone entirely; the boss gets narrower and the tracks show.
The layers also look different (outer: rough cast slabs with bolts; middle: ribbed plates; inner: smooth plates with
vents), so their defence can differ too. With no layer left, the dark core stands bare with burning reactor ribs and
torn mounting stubs. Stills: `full` (3), `two`, `last` (1), `core` (0).

**At run time the renderer draws:** a burst of debris and a shower of sparks when a layer comes off (the existing
`FX_BLAST` with a larger radius is enough), and the boss bar shows the layers as segments (3 pips). Nothing else.

**The fight from the look's side:** a slow wall that gets visibly thinner. The player sees progress even while the
health bar hardly moves; the last rim going out is the moment the fight turns.

**Cost to make final:** 4 states x 16 facings x 4 frames = 256 frames; at today's boss size that is about 3 MB of
atlas. Recommended: bake the hull state without the tracks' animation as 4 states x 16 facings x 1 frame and the
tracks as their own small 4-frame sprite (tracks only move), or bake at 8 facings for states 0 to 2. Model work:
about half a day to finish (track links, a better bridge), a day with the bake and the debris effect.

## The Hive

**Idea:** a hive-truck that carries its brood in a dome of launch cells and lets them out at the back.

**Silhouette:** squat and hexagonal on six big wheels, an armoured prow with a row of eyes, a raised dome of seven
hexagonal cells, a stern launch bay with an open ramp and lit rails.

**Phases (in the model, `hive({ held })`):** each full cell holds a docked **Swarm Drone** (the same model as the
ordinary drone) and has a lit red rim; a spent cell is a black hole with a dark rim. **Count the drones = how
much it still holds** (each cell is a seventh of its budget). Where they come from: the stern bay (glowing while it
still holds drones, dim when spent), which also keeps the spec's rule that offspring appear behind the parent.
Cells empty from the stern towards the prow; the top cell empties last. Stills: `full` (7), `half` (3), `spent` (0).

**At run time the renderer draws:** at each release a short red flash in the bay and the drone sliding down the
ramp (the existing spawn ring at the bay, `FX_RING` small); the boss bar shows "holds N".

**The fight from the look's side:** a mother ship being emptied. Killing it early leaves full cells (visible relief:
those drones never come); killing it late, the player sees the empty comb and knows the rest is on the lane.

**Cost:** 8 fill levels (0 to 7) x 16 facings x 4 frames is too much; recommended: 4 baked levels (7, 5, 3, 0 cells,
shown for the nearest budget quarter) x 16 facings x 2 frames (wheels turn, little else moves), about 1.5 MB. Or
draw the cells as a separate overlay sprite on one hull atlas. Model: half a day; bake and spawn effect: a day.
Which enemies it releases is the combat designer's call: the model shows drones (Swarm); if it releases Grunts too,
the cells would show folded Troopers instead.

## The Aegis

**Idea:** a walking shield engine that opens and closes like a flower on a fixed clock.

**Silhouette:** a round red body on three long spiked legs, a tall emitter spire, four tall emitter vanes round the
body. The tallest-but-thin boss; round, not long.

**Phases (in the model, `aegis({ shield })`):**
- **shielded (`up`)**: vanes raised and raked outwards like a crown, their tips and edges pale blue, the spire's
  rings and crown node blue, the core hatch closed;
- **warning (`warn`)**: vanes half-way (about 45 degrees), emitters dimmer, the hatch a crack open;
- **exposed (`down`)**: vanes folded flat and dark (the body becomes a red cross from above), the spire dark,
  both hatch lids swung open on a glowing red core.

The same half-way pose warns both ways (before the shield drops and before it rises); the renderer says which way.

**At run time the renderer draws:** the dome. A translucent pale-blue ellipsoid (radius about 0.78 tiles at the
model's scale) with a bright rim and a few lattice lines, drawn over the sprite with `lighter`; the stills show it
as drawn in 2D (`FX.dome` in bosses.js). In the warning it is dashed and dimmer and flickers, and a white timer arc
on the ground runs out (how long until the change). Exposed: no dome. Drawing the dome at run time keeps it exactly
in step with the simulation's clock and costs nothing in atlas size.

**The fight from the look's side:** a rhythm. Players learn to save their burst for the open flower; the half-way
vanes plus the timer arc are the "get ready" (or "stop wasting shots") signal one or two seconds ahead.

**Cost:** 3 poses x 16 facings x 4 frames (legs walk) = 192 frames, about 2 MB; recommended: 3 poses x 16 x 2
frames, or the vanes as a separate overlay sprite per pose. Model: half a day; dome and timer arc in `view.ts`: a
day.

## The Overlord

**Idea:** a floating command throne that walks its army in, protecting and healing the escort around it.

**Silhouette:** an octagonal red deck floating on four hover pads, a tall spire in **pale ceramic** (the Field
Technician's colour, which marks support enemies), four pale fins like a crown, a crested head with a red visor,
a big **red halo ring** round the top, two arms ending in **green repair emitters**. The only pale boss.

**Phases:** none (`overlord({ pulse })` only changes how bright the emitters are). The model carries the sources:
the halo ring is the source of the protection aura, the green emitters the source of the healing.

**At run time the renderer draws:** the aura on the ground (a red ring of the aura's real radius with turning
brackets and a faint fill, under the units; 1.45 tiles in the still `boss-overlord-aura.png`), a thin green line
from an emitter to the enemy being healed with a "+" over it at each heal, and a small mark on each protected escort
(proposal: a short red bracket under its feet, the same ring language). The still shows three Troopers as escort.

**The fight from the look's side:** a target-priority puzzle. The pale spire stands out in the red crowd, so the
answer ("kill the pale thing first, or burn through what it protects") is visible from the first second.

**Cost:** one state, hover (1 frame like the other hover units): 16 facings x 1 to 2 frames, under 0.5 MB. Model:
half a day; aura, heal lines and escort marks in `view.ts`: a day.

## The Colossus

**Idea:** a giant that changes its defence at health thresholds, each one the ordinary enemies' defence made huge.

**Silhouette:** upright, about 1.5 tiles tall at atlas scale (the tallest boss), huge shoulder hump and
pauldrons, the head low and forward with a lit visor and horns, a triple cannon for a right forearm, a great fist on
the left, a reactor with two stacks on the back, column legs with wide feet.

**Phases (in the model, `colossus({ defence })`):**
- **armoured (`armour`)**: dark cast slab plates over the chest (with a cross plate and bolts), pauldrons a
  quarter larger, slabs on the forearms, knees and shins, the visor closed to a thin slit, no mechanic light;
- **shielded (`shield`)**: two tall emitter fins rise from the shoulders with blue edges and tips, a curved pale-blue
  lattice screen hangs in front of it (the Shield Trooper's screen made huge);
- **regenerating (`regen`)**: the chest plates swing open on a green core with a ring, two repair arms reach over
  its back with green tips, its vents and stacks burn green.

**At run time the renderer draws:** regeneration pulses (two green rings rising from the ground, `FX.regen`), the
shield's usual blue arc and fill as for every shielded enemy, and at each threshold a short "change" burst (plates
falling off or locking on) so the switch is never missed. The boss bar marks the thresholds.

**The fight from the look's side:** the player re-reads the boss two or three times in one fight and wants a
mixed defence. Each look is one the player already knows from ordinary enemies, only bigger.

**Cost:** 3 states x 16 facings x 4 frames = 192 frames, about 2.5 MB (it is big); recommended: 8 facings for the
walk, or 3 states x 16 x 2 frames. Model: a day (the arms and the walk need work); bake and effects: a day.

## What becomes of the Harvester

**It stays, as the mini-boss of the tenth-wave fights between the bosses** (for example waves 10, 30, 50, 70 and 90
if the bosses come at 20, 40, 60, 80 and 100). Reasons: its model is finished and baked (no cost), players know it,
and it has no mechanic of its own, so it is the right "big health, plain armour" check between bosses. It does not
fit any of the five well: its shell segments look like layers, but they run along its length, not round it, so
they cannot be counted as "layers left" the way the Leviathan's rims can. As a mini-boss it should get the
champion's gold marker ring instead of the boss's red one, so the player sees "not a real boss" at a glance.

## What I decided

- Five new models, each with its own way of moving (tracks, wheels, tripod, hover, two legs) and size equal to
  today's Harvester; all in the army's red and dark steel.
- One light code for mechanics: blue = shield (as the game already does), green = repair, armour = shape only.
- Phases that change the model are baked states; effects tied to the simulation's clock or radius (Aegis dome and
  timer, Overlord aura and heal lines, regeneration pulses, layer debris) are drawn by the renderer.
- The Harvester becomes the mini-boss.

## What I am unsure of

- **Green for repair** is new to the army; the Field Technician (Medic) today uses a red cross. ART-A (Revenant) and
  ART-B (Guardian) may choose differently; the three of us must agree on one code.
- **Blue for shields** on red machines: it reads well and matches the game's shield arc, but the Shield Trooper's own
  screen is red. One of the two should change so that all shields look alike.
- **Size:** I matched the Harvester (about 2.5 tiles across on the phone), not the brief's "about a tile". On the
  narrow phone board the Leviathan (2.6 tiles) and the Overlord's aura (2.9 tiles) cover much of a lane bend.
- **Leviathan vs Hive** are the closest pair at 56 px; if the owner finds them alike, the Hive's dome should rise
  further (or the Hive should hover like the other carriers).
- **Atlas cost:** baked states multiply atlas size; the numbers above are estimates from today's boss atlas
  (64 frames, 2896 x 2800, about 0.8 MB), not measured bakes.
- The Colossus's walk is not tested (only frame 0 was looked at); the arms will need work to walk well.

## Questions only the owner can answer (with my recommendation)

1. **The Harvester:** mini-boss between the bosses, one of the five, or retired? *Recommendation: mini-boss.*
2. **Colours for mechanics:** may the red army show blue (shield) and green (repair) lights? *Recommendation: yes,
   for every enemy, with the shape change as well, so that colour is never the only cue.*
3. **Boss size:** as big as today's Harvester (about 2.5 tiles on the phone) or smaller, about 1.5 tiles?
   *Recommendation: keep the Harvester's size for the five bosses; a boss must dwarf everything.*
4. **The Aegis dome and the Overlord aura drawn by the renderer rather than baked:** fine?
   *Recommendation: yes: they follow the simulation's timing and radius exactly and cost no atlas memory.*

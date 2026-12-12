# ART-B: the spawner family and the Guardian (concept stills)

By the ART-B agent of the design round, 2026-12-12. Concept only: nothing is baked into the game. `UNITS` and
`src/rpg/art/world.ts` are not touched.

- Models: `art/rpg/world/next/spawner-support.js`. It has one builder per unit (`splitter`, `splitterPart`,
  `carrierB`, `tick`, `broodmother`, `hatchling`, `guardian`), a concept registry `NEXT_B`, and `stills(opts)`.
  Rendering uses the game's own path: `render` from `art/rpg/render.js` with the glow, and `rim` from
  `bakeunits.js`, with the same exposure, window and light set as `bakeKind`. So the stills look like the
  game's sprites.
- Stills (768 x 768, see-through, facing 1 of 8 = walking towards the lower right) are in
  `/tmp/claude-0/s/158573741181/scratchpad/next/art/`: `splitter.png`, `splitter-part.png`, `carrier.png`,
  `carrier-offspring.png`, `broodmother.png` (6 of 6 eggs), `broodmother-empty.png` (1 left),
  `broodmother-laying.png` (3 left, one egg on the chute), `brood-offspring.png`, `guardian.png`.
- `lineup-b.png`: every unit and its offspring in four facings (SE, E, SW, N) on #0b1018. It is drawn at
  78 px per tile, so a Grunt is about 30 px high (the brief's size). Under it is the same row at 4 x
  (nearest-neighbour), for inspection. Today's Grunt and Swarm are at the right end for comparison.
  `lineup-b-1x.png` is the small row alone.
- `scene-b.png` is a mock-up of the run-time effects at board size: the Guardian's aura ring with protected
  Grunts, and a Broodmother laying Hatchlings behind it on the lane.
- Command (behind the shared lock): `flock $L bun art/rpg/world/bake.ts run /art/rpg/world/next/spawner-support.js stills '{"scene":true}' --out <dir>`
  (about 3 min). `{"only":["carrier"],"lineup":false}` renders one still.

Size below is the unit's longest extent on the ground, in tiles (legs included). Today's Grunt is about
0.25 x 0.37 tile and the Swarm drone about 0.22 tile.

## The units

### Splitter (new model)
- **Idea:** three identical crawler modules locked nose to tail. When it is destroyed the locks break and the
  three modules walk on as Splitter parts.
- **Silhouette:** a short, low "train" of three hexagonal red domes on twelve short crab legs, with a steel
  spine rail over the top. It is long and low; no other unit is segmented at this size. The Harvester boss is
  segmented too, but it is three times larger and spiky.
- **How the mechanic shows:** in the model, the parts it breaks into are the three domes, each with its own
  glowing seam. Between them sit two hot red lock rings under dark yokes: these are where it breaks.
- **Moving thing:** a leg ripple. The modules step a third of a cycle apart.
- **Runtime:** on death, the two lock rings flash and the parent sprite is replaced by three Splitter parts.
  The specification's rule 4 says parts may not spawn ahead of the parent, so the front part takes the
  parent's path position, the middle one 0.17 tile behind it and the last 0.34 tile behind it. Add a short spark
  at each joint (0.2 s). The parts start at their own (normal or lower) speed, with no acceleration burst.
- **Size:** 0.50 x 0.30 tile, about 0.14 tile high.
- **Frames:** 4 walk frames x 16 facings = 64 sprites.
- **Cost to make final:** low. The model is done; it needs a bake at 234 px per tile (about 1 min).
- **2 instead of 3:** if the owner wants Splitters that make two parts, use a variant with two modules (the
  builder takes the module count from its `zs` list: a one-line change). The rule is that the number of domes
  equals the number of parts.

### Splitter part (offspring of the Splitter; new model)
- **Idea:** one module of the Splitter, walking alone, with its torn couplers glowing at both ends.
- **Silhouette:** one hexagonal dome on four crab legs, about a third of the Splitter. Its torn ends glow
  red-hot, which marks it as a broken-off piece.
- **How it shows what it is:** it is literally a piece of the Splitter: the same dome, seam and legs.
- **Size:** 0.18 x 0.26 tile (the legs set the width).
- **Frames:** 4 walk frames x 16 facings.
- **Cost:** low. It shares its model with the Splitter.

### Carrier (today's `carrier` model, reworked)
- **Idea:** an armoured open hover transport whose hold is a rack of folded Ticks, each with a lit eye, so the
  load can be seen and counted roughly.
- **Silhouette:** a large flat oval on four hover pads, with an open hold showing two rows of red lights and a
  dark spine with two cross hoops over it. This is today's splitter outline, which players already know.
- **How the mechanic shows:** in the model, the load is 10 pods in two rows of five, and each eye is a lit dot.
  At board size this reads as "a tub full of something red". The lacquered lip is now a ring, so the hold is
  open (in today's model it was a solid lid). A lit hatch band runs around the rim: the seam that bursts.
- **Moving thing:** none on the model (1 frame, as today's hover vehicles). The renderer can bob it by 1 to 2 px.
- **Runtime:** a death burst. The hatch band flashes and four armour panels fly out (a 0.25 s particle sprite).
  The Ticks are placed in a cluster within 0.3 tile, at or behind the Carrier's path position, released over
  0.3 s. Area damage that killed the Carrier does not hit them, as the specification says.
- **Size:** 0.64 x 0.36 tile.
- **Frames:** 1 frame x 16 facings = 16 sprites. If the owner wants the load drawn to match 6, 9 or 12 Ticks,
  that is three loads x 16 = 48 sprites (the builder takes `load`). This is cheap.
- **Cost:** low.

### Tick (offspring of the Carrier; new model)
- **Idea:** the Carrier's folded pods, unfolded: a small glossy round pod with one big lit eye, on four thin legs.
  It walks; it never flies.
- **Silhouette:** a dot on legs. It is low to the ground with no rotor discs and no bob.
- **Size:** 0.21 x 0.16 tile (the size of a Swarm drone, which is smaller than 0.22 tile in practice). On the
  phone it is about 8 CSS px wide.
- **Frames:** 4 walk frames x 16 facings (8 facings would be enough: it is round).
- **Cost:** low.

### Broodmother (new model)
- **Idea:** a big, slow, four-legged work machine that carries its brood as eggs in six cradles on its back.
  It lays them one by one down a chute at its stern.
- **Silhouette:** a broad, rounded red hull on four thick armoured legs, with a rounded abdomen at the back, a
  flat chute sticking out behind it, and a 2 x 3 grid of glowing egg rings on the deck. At about 0.85 tile it
  is clearly the largest ordinary unit. It is deliberately not a boss: no spikes, horns or jaws, just a
  utilitarian hauler (the Harvester and the bosses of ART-C are much larger and armed).
- **How the mechanic shows:**
  - **How many it still holds:** in the model. Full cradles hold an egg with a lit band, and empty cradles are
    dark cups with a dim pilot light. A row of six lamps on each flank repeats the count, so it reads from the
    side facings too. It lays the back row first, so a nearly empty Broodmother has its last eggs at the front.
  - **Laying:** in the model and as an animation. The hatch at the top of the chute swings open and an egg slides
    down the chute (`broodmother-laying.png` shows it mid-chute).
- **Moving thing:** the slow diagonal walk with a slight body roll. While it lays, the egg on the chute moves.
- **Runtime:**
  - A laying clip of 4 frames: hatch opens, egg on the chute at 0.3 and at 0.8, hatch closes. It plays at each
    interval.
  - At the end of the clip a Hatchling appears at the chute's end, about 0.45 tile behind the parent's path
    position, with a small shell-crack puff (0.2 s).
  - The fill state switches to the next lower one.
  - When it dies, spawning stops at once: the remaining eggs go dark with the wreck and do not hatch.
- **Size:** 0.85 x 0.60 tile (chute included), body about 0.25 tile high.
- **Frames and states:**
  - Walk: 4 frames x 16 facings, for each fill state.
  - Recommended fill states: 4 bakes (6, 4, 2 and 0 eggs, each showing the nearest state at or above what is
    left): 4 x 64 = 256 sprites.
  - Plus the laying clip: 4 x 16 = 64.
  - The exact option is 7 states (0 to 6): 448 + 64 sprites.
  - Another option: bake the body without eggs and the eggs as one overlay sprite per cradle, facing and frame
    (6 x 64 small sprites), and draw only as many as it holds. This is exact and cheaper, but it needs renderer
    work.
- **Cost:** medium. The model is done; the bake is about 10 to 15 min and the laying clip needs renderer code.
- If the maximum offspring is configured above 6, the cradles show the count in sixths (rounded up).

### Hatchling (offspring of the Broodmother; new model)
- **Idea:** what comes out of the egg. The egg's shell, with its lit band, is its back. It has six short legs,
  a low dark head with two lit eyes and short mandibles.
- **Silhouette:** a small oval shell on six legs, with a glowing ring around the shell. The cradles show the
  same ring, which links the Hatchling to its mother.
- **Size:** 0.23 x 0.22 tile.
- **Frames:** 4 walk frames x 16 facings.
- **Cost:** low.

### Guardian (new model)
- **Idea:** an armoured tripod that carries the aura projector above it: a wide horizontal halo ring with three
  emitter vanes.
- **Silhouette:** a ring floating over a short faceted drum on three legs. No other unit has a raised ring. The
  Medic (ART-A) is a pale android with a beacon and green beams; the Sentinel is a screen. The Guardian is red
  and reads as a "crown" at any facing.
- **How the mechanic shows:**
  - The aura's source is on the model (the halo, a bright core, three hot nodes).
  - The aura itself is drawn by the renderer: a thin dashed red ring on the ground (an ellipse in the board's
    view) at the aura radius, the working value being 1.5 tiles, with a very faint fill.
  - Every unit inside the aura gets a small shape mark (a chevron over it in `scene-b.png`, or a hex glint).
    This is a shape, not just a tint, so the protection does not rely on colour alone.
  - The ring brightens for 0.1 s when a protected unit takes a reduced hit.
  - Its own medium shield uses the same shield effect as the Sentinel (ART-A).
  - The armour is in the model: thick bolted plates on the six facets and an armoured skirt.
- **Moving thing:** the halo turns a third of a turn per walk cycle (it loops seamlessly on the 4 walk frames).
  The three legs step in turn.
- **Size:** 0.36 x 0.36 tile, 0.47 tile high (as tall as a Grunt, wider).
- **Frames:** 4 walk frames x 16 facings = 64 sprites.
- **Cost:** low for the sprite; the renderer needs the aura ring and the protected mark.

## Decisions

1. **Today's `carrier` model becomes the Carrier, and the Splitter gets a new model.** The hover pod is a
   transport: its outline is a vessel with a visible load, which is exactly the Carrier's rule ("a transport
   whose load can be seen"). It also fits the Carrier's numbers: 300 % HP, 70 % speed, low armour, a large
   slow target. The Splitter has to show that it breaks into equal pieces. A body made of the pieces themselves
   says that better than any transport. The change for players is small: the oval they know as "something
   comes out of this" still means that.
2. **Offspring get their own models; none reuses the Swarm drone.** The Swarm drone flies: three rotor discs,
   a hovering bob. All offspring walk on legs, low to the ground, which also fits the rule "offspring are slow
   or normal speed, never fast". At 20 to 30 px the difference is rotor discs against legs. Each spawner has
   its own offspring:
   - Splitter part: a dome module with glowing torn ends.
   - Tick: a pod with one big eye, the same pods as in the Carrier's hold.
   - Hatchling: an egg-shell back with a lit ring, the same eggs as on the Broodmother's deck.
   The player can see where a small unit came from by looking at what its parent carries.
3. **Every mechanic is shown by shape, not by colour:** three domes, a rack of pods, egg cradles that empty, a
   raised ring. All units stay in the army's red; the lights are the same hot red as the rest of the army.
4. **The Broodmother shows its stock twice:** on the deck (from above) and with flank lamps (from the side).

## What I am unsure of

- **Tick, Hatchling and Splitter part look alike at board size:** they are all small red crawlers. They differ
  in shell and eyes at 4 x, much less at 1 x. I accept this, because all three are "weak offspring" and act the
  same way for the player. If it matters, the renderer could give offspring a small common mark (for example a
  thin dark outline), but I would not.
- **The Broodmother's chute is hard to read as sloping down in some facings.** Laying will be read mainly
  through the animation and the Hatchling appearing behind it, not through the still.
- **The Guardian's aura ring is a mock-up** (the dashed ellipse in `scene-b.png`): the renderer owner decides
  the exact look. Red rings may also be used by ART-A's or the elements' effects. If so, the Guardian ring
  should stay the only dashed one.
- **The Broodmother's size** (0.85 tile) blocks a lot of the lane at the narrow parts of the board. At 50 %
  speed that is fine, but check it next to ART-C's Hive so that the two never look alike: the Hive should be
  far larger.

## Questions for the owner (with my recommendation)

1. **The Carrier's load: a fixed number, or a range of 6 to 12?** Recommendation: a fixed number per tier (10
   for a normal Carrier), so the picture is exact. If a range is wanted, bake three loads (6, 9, 12), which is
   cheap.
2. **Splitters: always 3 parts, or sometimes 2?** Recommendation: always 3 (the picture shows three domes). A
   2-part Splitter would be a second variant with two domes, never a 3-dome model that breaks into two.
3. **The Broodmother's maximum:** recommendation: 6 (the six cradles), configurable, with the cradles showing
   the count rounded up in sixths if it is larger.
4. **Laid or carried eggs when the Broodmother dies:** recommendation: they do not hatch (the specification
   says spawning stops at once). The eggs go dark.
5. **The Guardian's aura radius on the board:** recommendation: 1.5 tiles, drawn as a dashed ring, with a shape
   mark on each protected unit.

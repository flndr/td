# ART-A: heavy and energy enemies (concept stills)

Agent ART-A, design round "next" (2026-12-12). Concept stills only: nothing is baked into the game, `UNITS` in
`art/rpg/world/units.js` and `src/rpg/art/world.ts` are untouched.

- Models: `art/rpg/world/next/heavy-energy.js`: one build function per unit (`juggernaut`, `revenant`,
  `phantom`, `sentinel`, `bulwarkNext`, `medicNext`; Grunt, Swarm, Runner, Bulwark and Medic as they are come
  from `units.js`), the registry `ART_A`, and `stills(opts)`. The run-time effects are drawn in 2D over the
  sprites in that file the way `src/rpg/view/view.ts` draws effects, so the stills show what a player would see.
- Render: `flock $L bun art/rpg/world/bake.ts run /art/rpg/world/next/heavy-energy.js stills '{}' --out <dir>`
  (about 3 minutes inside the lock). It uses the bake's own renderer and look (`render` with glow, the warm
  `rim` of the dark board, exposure 0.68, light set quality 1).
- Pictures in `/tmp/claude-0/s/158573741181/scratchpad/next/art/`:
  - stills, 768 x 768, see-through, facing 1 of 8 (walking towards the lower right): `grunt.png`, `swarm.png`,
    `runner.png`, `bulwark.png`, `sentinel.png`, `sentinel-down.png`, `medic.png`, `juggernaut.png`,
    `revenant.png`, `phantom.png`, `phantom-cloaked.png`;
  - extras: `phantom-cloaking.png` (the announcement), and proposals for existing models: `bulwark-next.png`
    (plated), `sentinel-next.png` (pane in the shield colour), `medic-next.png` (beacon in the heal colour);
  - `lineup-a.png`: every unit side by side on #0b1018 at 78 px per tile (the line-up scale ART-B uses; a Grunt
    is about 29 px high), the same row at 39 px per tile (CSS pixels on the phone), and at 4 x (312 px per tile)
    with names. A 0.7-tile square is drawn at the left for scale;
  - `sheet-a.png`: every unit from four facings (1, 3, 5, 7 of 8) at 156 px per tile.

## Shared conventions (agreed in practice with ART-B and ART-C)

- **One army.** Red lacquered plates on dark steel frames, red lights with glow (the palette of `units.js`).
- **Two effect colours, each tied to the bar it changes**, and always together with a shape:
  - **shield = pale blue** (`#5CB8FF` field, `#BDEBFF` rim): the colours `view.ts` already uses for the shield bar
    and the shielded status. Shape: a closed bubble with a hex lattice.
  - **repair and healing = green** (`#62E36C`, the health bar's green). Shapes: a ring (Revenant), a ground pulse
    and beams (Medic), small plus marks.
  ART-B (`REPAIR_LIGHT 0x5dff7a`) and ART-C (`SHIELD_LIGHT 0x8fd4ff`, same family) chose the same two hues.
- **Round mass = health, flat stepped steel slabs = armour, a closed bubble = shield.** This is the rule that
  separates the Juggernaut from the Bulwark at board size.
- Run-time strokes are about 1.2 to 1.5 CSS px wide (0.03 to 0.04 tile), so they survive the phone.

## Sizes at board scale (measured from the renders, sprite only, without effects)

| Unit | High x wide (tiles) | CSS px high (39 px tile) | px high at 78 px/tile |
|---|---|---|---|
| Swarm | 0.18 x 0.20 | 7 | 14 |
| Grunt | 0.37 x 0.24 | 14.5 | 29 |
| Runner | 0.37 x 0.37 | 14.4 | 29 |
| Phantom | 0.38 x 0.27 | 14.6 | 29 |
| Medic | 0.44 x 0.21 (mast) | 17 | 34 |
| Revenant | 0.45 x 0.27 (arms) | 17.4 | 35 |
| Sentinel | 0.45 x 0.24 | 17.5 | 35 |
| Bulwark | 0.52 x 0.38 | 20.3 | 41 |
| Juggernaut | 0.73 x 0.58 | 28.6 | 57 |

The honest size on the phone is the CSS column: an ordinary unit is 14 to 18 CSS px high, not 20 to 30. At that
size only three things survive: the outline (tall / wide / round / legless), the one bright light or effect, and
size. Every design below relies on those three.

## The units

### Juggernaut (new model)

- **Idea:** a walking mass: the biggest ordinary enemy, all health and no plating.
- **Silhouette:** a hunched, knuckle-walking machine: one big round red hull leaning forward, a ballast drum
  across its back, round shoulder joints, two huge ringed forearms planted in front like a gorilla's, short legs
  behind, a small head with one wide red visor low between the shoulders, a glowing furnace port in the belly.
  From above it reads as a wide round body with two fists ahead: unlike any upright unit.
- **How the mechanic is shown:** in the model. Size (0.73 tile high, twice a Grunt) says "much health"; the forms
  are all round tanks, hoops and ball joints, never stepped plates, so it does not say "armour" (compare the
  Bulwark proposal). Slowness shows in the walk itself (stride 0.5, heavy arm swing).
- **Run-time:** nothing required. Optional: a small dust puff on each fist landing (2 per walk cycle).
- **Animation:** 4 walk frames (arms swing opposite the legs, hull bob); 16 facings recommended (it is as big as
  the champion, 8 facings would jump visibly).
- **Cost to make final:** 64 sprites at size 0.46; estimate about 110 s bake and about 180 KB colour + 15 KB shadow
  (scaled from the champion: 64 frames, 154 s, 252 KB at size 0.55). Modelling left: tune the walk so the fists
  plant (now they swing freely), check the 16 facings for the arms hiding the head from behind.

### Revenant (new model)

- **Idea:** a soldier that will not stay broken: a patched android that welds itself back together as it walks.
- **Silhouette:** an upright android (Grunt proportions) in darker, burnt red with bare steel patches, crowned by
  two thin welding arms that arch from its back over its shoulders and point down at its own body. The arch
  above the head is what separates it from the Grunt and the Sentinel at 15 px.
- **How the mechanic is shown:** model + run-time. In the model: a caged green repair core in the chest, green weld
  seams, green torch flames at the arm tips (always on). At run time: the **repair pulse**: every regeneration
  tick (suggested every 1.0 s) a green ring (radius 0.1 tile, 1.2 to 1.5 CSS px stroke, back half dimmer) climbs
  the body from the feet to the chest in 0.6 s while fading, the core flares (additive green glow, radius 0.08
  tile) and one or two small green plus marks rise. Draw it only while health is below maximum; at full health
  only the core and torches glow. If regeneration is ever paused (an element, a debuff), the ring stops and the
  core dims: that is the visible "off" state.
- **Animation:** 4 walk frames (android rig); 8 facings, as the other small units. The pulse is not baked.
- **Cost:** 32 sprites, about 30 s bake, about 55 KB (as the healer). Modelling left: small (the arms could sway
  with the walk).

### Phantom (new model)

- **Idea:** a hooded wraith that hovers along the lane and fades in a cycle you can learn.
- **Silhouette:** legless: a narrow red torso and a tall peaked hood with one red eye on top of a bell-shaped robe
  of ten slats that flares down to a ring of lit hems, over a dim hover glow. A tall bell, no legs: no other unit
  has it. Moving thing: the slats sway and the body bobs.
- **States and how the change is announced** (`phantom.png`, `phantom-cloaking.png`, `phantom-cloaked.png`):
  1. **Visible** (suggested 3 s): the model as it is.
  2. **Announcing** (0.6 s before the fade): the hem lights flare (additive pass on the sprite, or a baked
     "charge" variant: the stills use the model's `charge` option) and a pale shimmer ring climbs the robe; a
     second ring on the ground.
  3. **Fading** (0.3 s): opacity falls from 1 to the cloaked look, bottom to top.
  4. **Cloaked** (suggested 2 s): the sprite drawn at about 15 % opacity with horizontal shimmer bands, its red
     lights at half strength, a **broken pale outline** (`#DCE8F4`, about 1.2 CSS px, dashed) and the shadow at a
     third. Never invisible: the outline and the eye still show where it is and which way it moves. Area damage,
     damage over time and shots in flight still hit (the specification), and the player can see it happen.
  5. **Returning** (0.4 s before it reappears): the outline brightens to full, then the body fades in.
  The timings are suggestions for the waves/engine designers; the look works for any cycle.
- **Run-time:** the cloak is entirely a renderer effect on the ordinary sprite: the outline is an edge mask made
  once per frame at load time, like the white hit-flash sprites `view.ts` already builds. No second atlas.
- **Animation:** 4 frames (bob and slat sway; it hovers, so the frames do not need to match a stride);
  8 facings.
- **Cost:** 32 sprites, about 30 s bake, about 50 KB, plus the outline masks built at load. Modelling left: the
  hood is blocky from behind (facings 5 to 7); the arms are hidden under the robe from most facings.

### Grunt (today's mite / Trooper, no change)

- **Idea:** the baseline soldier of the army.
- **Silhouette:** an upright android with a long rifle across the body and a crest.
- **Shows:** nothing special, which is its role. Keep as it is.
- **Runtime:** none. **Frames:** 4, 8 facings (as today). **Cost:** none (already baked).

### Swarm (today's swarmling / Swarm Drone, no change)

- **Idea:** small drones that come in clouds.
- **Silhouette:** a hexagonal shell with three rotor rings; the only flat, three-pointed shape.
- **Shows:** smallness (0.18 tile, 7 CSS px) and numbers. At 7 px it is a red dot with points; that is right for a
  crowd, and the group reads as a swarm.
- **Runtime:** none. **Change:** none. If the owner finds them too hard to see alone, scale 1.15 (no remodel).

### Runner (today's runner / Hover Bike, no change)

- **Idea:** a hover bike that tries to slip through.
- **Silhouette:** a long, low raked hull: the only long horizontal shape, its length along its direction of travel.
- **Shows:** speed by its shape and its speed on the board.
- **Runtime (optional):** two short pale speed streaks behind it while it moves faster than the average enemy
  (also useful for any Accelerated modifier). **Cost:** none.

### Bulwark (today's brute / Exo-Suit: needs a model change)

- **Idea:** the armoured enemy: a heavy exo-frame clad in steel slabs that small hits bounce off.
- **As it is** (`bulwark.png`): a big red exo-suit. At board size it reads as "big red robot", not as "armoured":
  it is red like every other unit, and its armour is the same lacquer as the Grunt's.
- **Proposal** (`bulwark-next.png`, `bulwarkNext`): the same model under **bolted, unpainted steel plating**:
  three overlapping glacis slabs on the chest, three stacked slabs on each shoulder, thigh plates, a steel brow
  and a big slab shield on the forearm. At board size it becomes a grey, stepped block with red showing between
  the plates (see the line-up): the only grey enemy, readable without colour because of the stepped slabs.
- **Runtime (recommended):** a grey spark and a short "deflected" flick when a hit is cut down by armour (feedback
  that tells the player their gun is too light). Not drawn in the stills.
- **Frames:** 4, 8 facings (as today). **Cost:** rebake about 50 s, about 85 KB; the model change is done
  (`bulwarkNext`).

### Sentinel (today's shield / Shield Trooper: a second state and a colour change)

- **Idea:** a trooper behind a regenerating energy field.
- **Silhouette:** an android behind a curved screen in a heavy frame (posts down to the ground).
- **States:** `sentinel.png` (shield up), `sentinel-down.png` (shield down), proposal `sentinel-next.png`.
- **How the mechanic is shown:**
  - **Up:** a pale blue energy bubble around the unit (a radial fill, a hex lattice, a bright rim stronger at the
    front), opacity following shield / max shield. This replaces today's thin ellipse in `drawOverhead` and is the
    same effect for every shielded enemy (Energized modifier, bosses).
  - **Breaking:** a 0.2 s flash of the bubble and shards (not drawn).
  - **Down:** the bubble is gone; the screen's pane is gone (only the dark frame remains); blue sparks at the
    emitter; a faint dashed outline where the bubble will return and a **recharge arc** that fills clockwise
    over the regeneration delay and the refill (in the still: 35 % through), so the player sees when it comes back.
- **Model change:** today the pane is red, which mixes the enemy colour with the shield. Proposal: the pane in the
  shield blue while the shield holds (`sentinel-next.png`), and a second atlas with the pane off for "down".
- **Frames:** 4, 8 facings, **two atlases** (up and down). **Cost:** 2 x 32 sprites, about 70 s bake, about
  110 KB. The model change is done (`sentinel(phase, { pane: 'blue' | 'off' })`).

### Medic (today's healer / Field Technician: a colour change)

- **Idea:** the army's field mechanic that patches up the units around it.
- **Silhouette:** the only pale (white ceramic) unit, with a tall beacon mast. Already distinct at board size.
- **How the mechanic is shown (run-time):** at each heal tick a **green pulse ring** expands on the ground from the
  Medic to its healing radius and fades (about 0.5 s), and **green beams** (a soft wide line with a pale core)
  run from the beacon to each healed unit (up to the maximum number of targets) for 0.3 s, with a green plus
  mark on each target. The beams show the player which units it is keeping alive, and that it cannot heal itself
  (no beam to itself).
- **Model change (proposal, `medic-next.png`):** the beacon, its ring and the chest cross in the heal green
  instead of red, so the unit's lights already say "healer" before it heals. Small change, rebake about 30 s.
- **Frames:** 4, 8 facings (as today).

## Decisions

1. Health is shown as round mass, armour as stepped steel slabs, shield as a blue bubble, repair and healing in
   green with rings, pulses and plus marks; the enemy body and its weapons stay red.
2. Juggernaut is a knuckle-walker of round tanks, twice a Grunt's height, so that "biggest" and "not armoured" both
   read; 16 facings.
3. Phantom is legless (a hooded bell), so its outline is unique in both states; the cloak is a renderer effect
   (15 % body, shimmer bands, dashed pale outline, lights at half, a third of the shadow), never invisible, with a
   0.6 s announcement before and a 0.4 s one after.
4. Revenant shows its repair in the model (core, torches, seams) and with a climbing green ring each regeneration
   tick, drawn only while hurt.
5. Bulwark needs the plating proposal; Sentinel needs a pane-off state and a blue pane; Medic should switch its
   lights to green. Grunt, Swarm and Runner stay as they are.
6. The line-up scale is 78 px per tile (as ART-B); the 39 px row shows the real CSS size.

## What I am unsure of

- **Size on the phone.** Ordinary units are 14 to 18 CSS px high. The stills prove the silhouettes are different,
  but on a crowded board Grunt, Phantom (visible) and the old Bulwark are close at 15 px. The plated Bulwark and
  the effects fix most of it; the lead may want ordinary units drawn 10 to 15 % larger.
- **The Phantom's robe** can read as a jellyfish or a dress more than a wraith close up. At board size it reads as
  "legless bell", which is what matters. A second pass on the hood would help.
- **Too much green.** With many Medics and Revenants the board gets a lot of green rings. Suggested limits: the
  Revenant ring only while hurt; at most N heal beams drawn per frame in a crowd (as the view already does for bars).
- **Cloak visibility** is a balance question as much as an art one: too visible and cloaking feels fake, too faint
  and it feels unfair. The stills are a middle setting.
- The heal and repair effects are drawn in 2D here with fixed timings; they are not tested in the running game.

## Questions for the owner (with my recommendation)

1. **Effect colours:** may enemy effects use blue (shield) and green (repair, heal) besides the army's red?
   *Recommendation: yes. They match the bars they change, and every effect also has its own shape.*
2. **How visible is a cloaked Phantom?** *Recommendation: a dashed outline and its eye stay visible (as in
   `phantom-cloaked.png`); the player can always see it but no tower can aim at it.*
3. **Facings:** 16 facings for every unit, or only for the big ones? *Recommendation: 16 for the Juggernaut (and
   bosses and big spawners), 8 for the small units as today; at 15 px the difference is not visible and it halves
   the atlases.*
4. **The Bulwark's look:** grey steel plating over the red (the only grey enemy)? *Recommendation: yes; it is the
   clearest way to say "armour" at board size without relying on colour alone (the plates are stepped slabs).*
5. **The Sentinel's pane:** blue (shield colour) instead of red? *Recommendation: yes, with a separate "pane off"
   sprite set for a broken shield.*

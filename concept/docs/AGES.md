# "Ages" concept — shared spec for the concept-art and concept-canvas agents

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

This is a proposal for the player to look at. Nothing here is built into the game yet. The base game (dark neon tower defense, portrait iPhone, 10 x 14 tile board with a fixed snaking lane, eight towers, a glowing swarm of enemies) exists in /home/user/td; see /tmp/claude-0/s/158573741181/scratchpad/BRIEF.md for it.

## What the player asked for (close paraphrase)

"Some strategy games let you advance through technology ages: you start in the Stone Age and end with futuristic, basically alien tech. I want the same in this game. The maps should be real-world scenarios: woods, desert, cities, streets. The map should not change that much, but it could, based on the time — there are no streets in the Stone Age. The towers change too: an arrow tower becomes a machine gun later, or a sniper, later a laser gun; a cannon tower can be a catapult and later some big beefy laser with area damage. Enemies I don't care that much about at the moment; they could still be dots at first, but could be designed a little differently per age. Come up with a concept, create design artifacts for it; I want to look at the concept first, then we apply it to the base game."

## The idea in one paragraph

One run is one night that lasts ten thousand years. You defend a settlement against the same glowing swarm in every era. **Every tower has its own age, and you advance towers one at a time with gold** (the player decided this: "upgrade towers individually into other tech ages instead of the whole setting — way cooler"). So a Stone Age sling thrower can stand next to a machine-gun nest and a pulse laser. **The world moves on by itself: every 30 waves the swarm and the board advance one age together** (trail, road, cobbles, rails, asphalt, glass maglev guideway), announced by an age boss. Towers you have not advanced stay as they were, relics of an older time on a newer street. Gold is a constant choice: push one tower far into the future, or bring the whole line up to date. The final age is the Future Age, drawn in the same style as the other five (the player rejected using the existing neon look for it).

## Six ages

| # | Age | Swarm is in this age during waves | The lane | The ground and what stands around it | Light of the age | Age boss |
|---|---|---|---|---|---|---|
| 1 | Stone Age | 1–30 | trampled game trail | dark forest clearing, moss, roots, boulders, tree crowns at the edges | moonlight; one bonfire | Mammoth |
| 2 | Bronze Age | 31–60 | packed-earth road with stone kerbs | cleared fields, mud-brick walls, palisade, a few trees left | braziers and torches | War Elephant |
| 3 | Medieval Age | 61–90 | cobblestone road | timber and thatch roofs seen from above, town wall, well, market stalls | lanterns | Siege Tower |
| 4 | Industrial Age | 91–120 | cobbles with tram rails | brick yards, factory roofs, chimneys, iron fences, coal heaps, soot | pale green gaslight, furnace glow | Ironclad Locomotive |
| 5 | Modern Age | 121–150 | asphalt street with lane markings | flat roofs with vents, pavements, parked cars, crossings | cool white street lamps, searchlights | Tank |
| 6 | Future Age | 151+ (endless) | a maglev guideway: dark glass roadbed with thin light strips | the same city block centuries on: white ceramic and graphite roofs with hanging gardens, landing pads with parked hover craft, alien crystal spires grown through the plazas, energy conduits under translucent floor panels | soft white and bioluminescent teal; alien crystal glow | Harvester (alien bio-mechanical craft) |

Same lane shape and same tile grid in every age, so towers never have to move. What changes is material, decoration and light.

The entrance and the thing you defend change with the age too: cave mouth -> stone arch -> town gate -> rail tunnel -> underpass -> a rift torn in the city shield; and bonfire -> temple altar fire -> castle keep -> power station -> city hall -> the arcology's shield generator.

Other biomes are separate maps with their own lane, each going through the same six ages. Proposed: Greenwood (the forest-to-city map above, the main example), Dunes (desert: caravan track -> royal road past pyramids -> rail and oil -> desert highway and solar fields -> glass city), and later maybe Coast. The concept shows Greenwood in every age and Dunes in one age as proof.

## One look across all ages (important)

The player chose the dark neon look and asked for texture and richness. The ages must feel like the same game, not six different art styles.

- Always night, always top-down, same camera and tile size as the existing game. Dark, desaturated ground with real texture and bevels; everything important glows or is lit.
- Light technology is the thread that ties the ages together: moonlight and fire -> torches -> lanterns -> gaslight -> electric light -> alien crystal light. Each tower still throws a soft pool of light on the ground, as in the existing game.
- Readability rule stays: **the swarm is warm (orange / amber / red / hot pink embers); the player's side is cool.** Ambient light in every age is therefore cool (moon blue-green, dusk indigo, slate, sooty teal, wet-asphalt blue). Warm firelight is used sparingly and mainly at the thing you defend — the swarm is drawn to your fire.
- **Role colours never change.** Each tower role keeps its colour through all ages as an accent on the tower (paint, feathers, pennant, glass, lamp, glow) and as a faint ring of that colour on the ground under it. Shooter cyan #29E0FF, Bombard blue #5B8CFF, Snare ice #A8E6FF, Storm violet #B38CFF, Marksman mint #3DFFC8, Plague green #9BFF3D, Rally white #E8F0FF, Treasury gold #FFD23F.
- Tower materials follow the age (wood, hide, stone, bronze, iron, brick, steel, glass) but stay dark and moody; silhouettes must be instantly different from each other at a 36 px tile.

## Tower families: eight roles, each with one form per age

Top-down views. "—" means the role is not unlocked yet. The Future column is new art in the same style as the other ages (physical objects with materials, shadows and lit surfaces), not the existing neon sprites.

| Role (existing tower) | Stone | Bronze | Medieval | Industrial | Modern | Future |
|---|---|---|---|---|---|---|
| Shooter (Pulse): fast single target | Sling Thrower: hunter on a flat rock, whirling sling, pile of stones | Archer Tower: square timber platform, bow, quiver | Repeating Crossbow: round stone turret, mounted crossbow (T shape) | Gatling Gun: barrel cluster on a wheeled carriage, crank, hopper | Machine-Gun Nest: sandbag ring, belt-fed gun on a tripod | Pulse Laser: gimballed twin-emitter turret, white ceramic shell, cyan emitter lenses |
| Bombard (Nova): area damage | Rock Thrower: log lever over a boulder pile | Catapult: timber frame, throwing arm with a bucket | Trebuchet: long arm, counterweight box, A-frame | Field Cannon: iron barrel on big wheels, cannonball stack | Howitzer: long gun on a turntable with recoil spades | Nova Cannon: big heavy beam projector with a wide lens and cooling fins; its thick beam detonates over an area |
| Snare (Cryo): slows an area | Tar Pit: black sticky pool, bones at the rim | Net Thrower: post with weighted nets on arms | Caltrop Scatterer: squat tower with a spinning flinger, spikes around it | Barbed-Wire Post: iron posts, coils of wire, a hand winch | Cryo Sprayer: frosted nitrogen tanks, nozzle ring | Stasis Emitter: a ring floating above a pad, bending the light inside it |
| Treasury (Mint): makes gold | Forager's Hut: hide tent, baskets, drying rack | Trading Post: stall with amphorae and scales | Mint: stone house, coin press, coin stacks | Factory: brick block, smokestack, turning gear | Bank Tower: glass office block, ticker glow | Matter Forge: nano-fabricator with a gold-glowing assembly core and printed ingots |
| Marksman (Lance): long-range pierce | — | Ballista: giant crossbow with a long bolt | Arbalest Tower: tall narrow tower, great steel bow | Sharpshooter: watchtower with a very long rifle and scope | Sniper Nest: rooftop hide, anti-materiel rifle, bipod | Rail Lance: very long twin accelerator rails on a slim mount, capacitor glow |
| Rally (Beacon): boosts nearby towers | — | War Drums: big drums around a standard | Bell Tower: belfry with a swinging bell and banner | Signal Tower: semaphore arms, steam whistle | Radar Tower: rotating dish, antenna mast | Uplink Spire: slender crystal antenna with small drones orbiting it |
| Plague (Venom): poison pools | — | — | Alchemist's Cauldron: bubbling green cauldron on a hearth, flasks | Chem Works: brass tank, pipes, green vials, a launcher tube | Toxin Sprayer: hazard-striped tanks, hose and nozzle | Nanite Hive: hexagonal canisters venting a green nanite haze |
| Storm (Tesla): chain lightning | — | — | — | Tesla Coil: copper coil with a toroid, insulators | Arc Projector: capacitor banks, twin electrodes | Storm Lattice: array of alien crystal shards with arcs jumping between them |

Unlocks follow your tech level, which is the most advanced age any one of your towers has reached. Start with Shooter, Bombard, Snare, Treasury. The first time you advance any tower to the Bronze Age, Marksman and Rally unlock. Your first Medieval tower unlocks Plague, your first Industrial tower unlocks Storm. A newly built tower always starts in the earliest form its family has (a new Ballista is built as a Ballista, a new Shooter as a Sling Thrower) and is advanced from there.

Each form keeps the role's behaviour but shows it in period terms (arrows instead of tracers, a lobbed boulder instead of a plasma shell, a tar pool instead of a frost ring, drums' shock rings instead of data links).

## How ages advance (decided by the player: each tower is advanced individually with gold; the world advances every 30 waves)

Each tower (bought, one at a time):
1. Upgrades are bought on the tower's three tracks, as in the game today. In each age a tower takes a fixed number of upgrades, five as a starting value (the player: "every 4th or every 5th upgrade is an upgrade to the next tech age for a tower"). A row of pips in the tower panel shows them filling.
2. When those are bought, the next upgrade for that tower IS the age step: the upgrade button becomes "Advance to <next form>" (for example "Advance to Archer Tower") at a higher price.
3. Advancing morphs that one tower in place into its next form. It keeps its track levels, its kills and its targeting mode, gets a big power step (to be balanced, roughly a doubling), and its limited tracks get higher caps. This replaces the existing "Mk" tiers: a tower's rank is its age.
4. Advancing also opens an **ability pick: choose one special ability for this tower** from a few offered. Abilities belong to the tower family, change how that tower behaves, and stay with the tower for the rest of the run. The player's examples: piercing shots; double, then triple shot; extreme range; lower range but extreme fire rate; cluster bombs for the Bombard. A tower that goes from Stone to Future collects five abilities, so every tower becomes its own build. The game needs a screen to choose abilities and to explain them.
5. After a tower reaches its Future form, upgrades continue without limit.
6. The first time any of your towers reaches a new age, your tech level goes up: the tower families of that age unlock in the build tray, and you get one guaranteed epic perk pick (the existing run-wide perks, which stay).
7. Mixed boards are the point: any form can stand on any age's ground. The role colour ring and accent keep every form readable wherever it stands.

The world (on a clock):
6. The swarm and the board start in the Stone Age and move up one age together every 30 waves: Bronze from wave 31, Medieval from 61, Industrial from 91, Modern from 121, Future from 151. The number 30 is a starting value to tune.
7. The last wave of each age (30, 60, 90, 120, 150) is that age's boss: Mammoth, War Elephant, Siege Tower, Ironclad Locomotive, Tank. When it is gone, the board is rebuilt in a sweep from top to bottom while your towers stay exactly as they are, and the swarm takes the next age's traits and a toughness step on top of the normal wave scaling. The existing smaller bosses every 10 waves stay.
8. The HUD shows the world's age and how many waves remain until it advances. Each tower shows its own age as a small badge.
9. Nothing forces you to keep up and there is no penalty for an old tower beyond being weaker; the swarm's step-up is the pressure. Once the world is in the Future Age the run is endless.

Small flavour that costs little: the currency is called shells, bronze, silver, coal, cash, credits by age; the HUD keeps its dark layout and only changes an age emblem and accent.

## Open questions for the player (with a recommendation each)

1. DECIDED by the player: towers are advanced individually with gold; the world (swarm and board) advances by itself every 30 waves. (This replaces the earlier decision to buy one age for everything at once.)
2. What does the board follow? Recommended: it advances with the swarm on the 30-wave clock, so the world modernises around your towers and old towers become relics. Alternatives: the board follows your tech level (your most advanced tower), or each map stays in one age.
2b. Is 30 waves per world age right? Today a first run without permanent upgrades ends around wave 60, which would mean seeing only two ages of the world. The balance will be redone around ages, but the number to aim for is a choice: recommended is that a good run with a few permanent upgrades reaches the Future Age.
2c. Does a new tower start in its family's earliest form (recommended: cheap to place, and advancing it is the fun), or can it be built directly in any age you have reached, for a higher price?
3. Start with four tower types and unlock the rest by age (recommended), or have all eight available from the Stone Age with invented early forms?
4. Enemies: keep the abstract glowing swarm with age tints and themed bosses (recommended for now), or give each age its own creatures and vehicles later?
5. Maps: one biome first (Greenwood), then Dunes and others as extra maps?
6. DECIDED by the player: the game is called "Age of Defense".

## Standard layout for concept renders (art agents)

- Board renders: 780 x 1092 px (10 x 14 tiles at 78 px, i.e. the phone board at 2x). Lane exactly as in the game: `buildPath()` from /home/user/td/src/path.ts; `WAYPOINTS` in src/config.ts.
- Towers placed on these tiles (column, row; 0-based; all are free tiles next to the lane) so the six boards line up when shown side by side: Shooter (2,3) and (6,7); Bombard (4,3) and (3,9); Snare (6,3) and (5,10); Treasury (9,7); Marksman (3,6); Rally (5,6); Plague (6,9); Storm (2,10). If a role is not unlocked in your age, put a second copy of an unlocked role there.
- On every board: about 120 swarm enemies streaming down the lane in the existing ember style (see `src/sprites.ts` / `src/render.ts`), the age boss somewhere in the middle third of the lane, a few attacks frozen mid-action, the entrance at the top-left where the lane enters and the defended landmark at the bottom where it leaves.
- Single-tower portraits: 320 x 320 px each, the tower centred on a patch of that age's ground with its role ring, drawn at about 4x the in-game size so the design reads.
- Output folder per age: /tmp/claude-0/s/158573741181/scratchpad/ages/<age>/ with `board.png`, `tower-<role>.png` for each unlocked role (roles: shooter, bombard, snare, treasury, marksman, rally, plague, storm), and `boss.png` (320 x 320).

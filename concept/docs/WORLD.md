# Age of Defense: the world

Written by the world and theme designer on 2026-12-06 for the rework (one AI machine with a mastery tree, starting in
the Industrial Age). It answers five questions: the ages, the setting, the enemies, the machine on the board, and
the name. Each question gives options, a recommendation and what each option costs. `VISION.md` stays the
direction; this file is a proposal until the owner decides the three points at the end.

What it builds on: the look (small pre-rendered 3D models in daylight, same sun, camera and scale in every age),
the three kept ages and their baked art (Industrial: cobbles with tram rails, brick yards, gasometer, a brick
gatehouse at the bottom; Modern: asphalt country road, farm, silos, river, a compound gate; Future: a garden city,
dark glass guideway, ceramic paths, crystal spires, a shield gate), the nine enemy kinds, red as the enemy colour,
and the tree's six grade columns gated by the world age.

---

## 1. The ages

### The problem

- First runs end around waves 70 to 100; strong runs pass 150.
- With three ages at 30 waves each, the Future starts at wave 61. A strong run then spends 90 waves or more with
  nothing new to see, and every column of the tree is open from wave 61 on.
- The tree has six columns. Two per age fits three ages exactly, but it puts the capstones (column VI) at wave 61,
  well inside a first run. The "monstrous" machine then arrives early and stops changing.

### Options

| | A. Three ages, stretched | B. Three looks, each split in two | C. Three ages plus two after the Future |
|---|---|---|---|
| Ages and waves | Industrial 1-35, Modern 36-70, Future 71+ | Steam 1-25, Electric 26-50, Motor 51-75, Network 76-100, Garden 101-125, Spire 126+ | Industrial 1-30, Modern 31-60, Future 61-90, Orbital 91-120, Tidal 121+ |
| Tree columns per age (gradeAge) | 2, 2, 2: `[0,0,1,1,2,2]` | 1 each: `[0,1,2,3,4,5]` | 2, 1, 1, 1, 1: `[0,0,1,2,3,4]` |
| What a first run (70-100) sees | all three ages; Future from 71 | 3 or 4 ages | Future, and the good ones get a first look at Orbital |
| What a strong run (150+) sees | nothing new after wave 71 | something new every 25 waves, last at 126 | something new every 30 waves, last at 121 |
| Capstones (column VI) open at | wave 71 | wave 126 | wave 121 |
| New boards | none | none; three "late" dressings of the kept boards (new road surface and three new scenery plots on the same ground) | two (Orbital, Tidal) |
| New machine frames | none | none; the late age adds a trim set (Mk II plates and lamps) to the same frame | two (chassis plus eight modules each) |
| New enemy units | none | three variant sets (same models, re-dressed) | 18 (nine per new age, including champion and boss) |
| New rules | wave numbers only | six toughness bands instead of three; age banner and boss every 25 waves | five toughness bands; two new bosses |
| Keeps the owner's "like 30" waves per age | no (35) | no (25) | yes |

What the late ages of option B would be, in one line each: **Electric** is the Industrial town with tarred
cobbles, overhead tram wires, arc lamps and a brick substation; **Network** is the Modern farmland with solar roofs,
a radio mast and a parcel depot; **Spire** is the garden city with its crystal spires grown tall and the habitat's
terraces overgrown. Cheap, but each is a small change, and the change people feel most (the machine's frame) does
not happen.

### Recommendation: C, built in two steps

C keeps the owner's 30-wave rhythm, keeps all approved art, puts the capstones where strong runs live (wave 121),
and gives long runs the thing that keeps a power fantasy going: a new world and a bigger machine every 30 waves.
Industrial gets two columns so the first machine already has a choice to make.

- Step 1 (the rebuild): three ages as now; the Future is endless from wave 61; `gradeAge [0,0,1,1,2,2]` as the
  design agent has it. Nothing waits on new art.
- Step 2 (content after launch): add Orbital, then Tidal; switch to `gradeAge [0,0,1,2,3,4]` and five level caps
  (for example 15, 25, 35, 45, 60; the numbers are the design agent's).
- Naming: with two ages after it, "Future" reads oddly. Rename it **Garden Age** (its board is a garden city) when
  step 2 lands; until then it stays "Future Age".

### The two new ages

Both follow the house rules: same lane, same tile grid, same north-west sun and shadow strength, calm ground with
big quiet areas, saturated colour only on the red enemies and the role trims, no neon, no glowing resource fields.

**Orbital Age (waves 91-120).** Generations after the garden city, the valley holds the foot of a space elevator.
*Board:* pale, dry ground with short silver-green grass and aprons of fused stone. *Road:* a raised causeway of
white stone slabs on low pylons, with a worn groove down the middle where cargo sleds once ran; its shadow falls on
the ground beside it. *Around it:* the anchor in the top-right corner, a huge ring foundation seen from above with
the cable leaving the board as a dark disc ringed by maintenance platforms; stacks of cargo pods; a sled yard; a
row of white radiator vanes; a low control dome. Entrance (top): a cargo lock in the anchor's perimeter wall.
Gate (bottom): the launch hall of the Works. *Machine frame:* **Truss frame**, an open black truss with
silver-foil-wrapped tanks and white radiator fins; the modules hang inside the truss; the machine stands about a
fifth taller than the Neural frame, base still inside its tile. *Light:* thin, clear air: crisp shadows, a deeper
blue in every reflection, and slow cloud shadows drifting across the board.

**Tidal Age (waves 121 and on, endless).** Centuries later the sea came back up the valley. *Board:* a shallow
lagoon, clear water over rippled sand where the meadows were; every building tile is a sandbar or a low stone
terrace just above the water, so the buildable ground is still easy to read. *Road:* the old causeway, its slabs
cracked, crusted with shells and wet at the edges. *Around it:* half-drowned ceramic towers of the garden city with
gulls on their roofs; the elevator's ring foundation, now a reef; tide gates; kelp beds; a timber jetty. Entrance
(top): a breach in a sea wall. Gate (bottom): the Works, now a walled island hall. *Machine frame:* **Basalt
frame**, one seamless body of dark grey stone-like composite with a rough, barnacled skin at the feet; the modules
sit flush, as if grown out of it. It is the biggest frame of all: the end state of "my machine becomes monstrous".
*Light:* bright sea light, glitter on the water, a salt-white haze at the board's edges.

---

## 2. The setting

### For the landing page

> In 1868 the clockmakers of Kettlewell Works, in a mill town at the head of a coal valley, built a machine that
> could learn. It ran on steam, and it got better at whatever it was set to do. That spring the Column came up the
> valley road: an army in red that wanted the Works and everything it knew. You hold the gate. Every machine starts
> as a riveted boiler with one gun and grows with every wave: bolt on mortars, barbed wire, a scrap press, a signal
> mast. Centuries of war pass in one battle. The Column learns to build machines too. Yours learn faster, and by
> the end they are something nobody at the Works would recognise.

Why this fits: it explains AI in an age of steam (a learning machine, built by clockmakers), what is behind the gate
(the Works, rebuilt in every age: the brick gatehouse, the plant gate, the shield gate are all its gate), why the
machines learn (the enemy keeps changing), why the enemies are red (the Column's colour), why the ages pass (the
war outlasts everyone), and it ends on the fantasy. It is a real-world kind of place without naming a real country.
No other text is needed in the game; the age banners and boss lines carry the rest.

### Words the interface uses

| Thing | Options | Recommendation | Cost |
|---|---|---|---|
| Currency in a run (now "gold") | Gold (no change); **Scrap** (wrecks and kit salvaged on the road); Credits (wrong in an age of steam) | **Scrap**. A Treasury machine runs a scrap press instead of earning gold. | All texts that say gold (HUD, cards, tree, ability lines, website), a new icon (nut and bolt) instead of the coin. Numbers unchanged. |
| Permanent upgrades between runs (now "shards") | Shards (no change); **Blueprints** (what the Works keeps from every run); Patents (very steam age, odd later) | **Blueprints** | Texts, the shard icon becomes a rolled drawing, the "UPGRADES" screen title becomes "BLUEPRINTS". |
| Mastery point | Point (plain); **Insight** (what a learning machine gains); Cog | **Insight**: "Mk 12 · 3 insights to spend". | Texts in the tree and the lab. |
| Machine level | Level; **Mk** (mark, as for machines: "Mk 12") | **Mk** | Texts. |
| The tower | Machine (owner's word, already in `rules.ts`); Engine; an invented name | **Machine**, in lore "a Kettlewell machine" | None. |
| The enemy | the Column | **the Column** | Texts only. |

---

## 3. The enemies

### Options

| Option | What it is | Cost | For and against |
|---|---|---|---|
| 1. Human armies of each age | As now: riflemen, scouts, trucks, tanks, troopers | None for the kept ages; 18 human units for C's new ages | Cheapest. But "AI machines mow down soldiers" is the darkest reading of the game, and it gives no machine-against-machine fantasy. |
| 2. Rival machines from the first wave | A rogue foundry sends machines only | About 14 kept units rebuilt as machines (Industrial 5, Modern 6, Future 3) plus 18 for the new ages | Clean theme, but throws away most of the approved Industrial and Modern units, and a steam-age robot army undercuts what is special about the player's machine. |
| 3. **A mix that shifts with the ages** | The Column starts as men with a few machines and learns to build machines too; by the Orbital Age it is machines only | Modern 1 new unit (swarmling); Future none (a rename); the 18 new-age units are machines | Keeps nearly all baked units, tells the story by itself (the enemy copies you), and the Future and later ages become machine against machine. |

### Recommendation: 3

Readability (the owner's rule) holds in every age:
- **Red is the enemy, always and only.** Every enemy, man or machine, wears or is painted the Column's red. No
  player machine and no role colour is red (role colours: cyan, blue, ice, gold, mint, white, green, violet). The
  machine's own amber eye stays small.
- **Enemies walk the road; machines stand on pads.** An enemy is never on a building tile; a machine always stands
  on its pad with its coloured ground ring.
- **Size:** ordinary enemies stay a third of a tile tall, champions up to about two thirds; only age bosses are big,
  and they carry the boss ring and the boss bar.

### The nine kinds in each age

"Stays" means the existing baked unit is kept as it is. Machines and vehicles are marked (m).

| Kind (rule) | Industrial | Modern | Future (Garden) | Orbital | Tidal |
|---|---|---|---|---|---|
| mite (basic) | line rifleman, stays | rifleman, stays | trooper in a light suit, stays | pod walker (m): knee-high two-legged drone | wader (m): drone on long stilt legs |
| runner (fast) | cyclist courier, stays | motorbike scout, stays | hover bike (m), stays | sled skimmer (m): low magnetic sled | hydrofoil skimmer (m) |
| swarmling (many, weak) | clockwork crawlers (m), stays | **new:** tracked mine crawlers (m), replaces the attack dogs | nanite crawler drones (m), stays | tick drones (m): palm-sized six-legged | crab drones (m) |
| brute (tough) | grenadier in a steel breastplate, stays | heavy trooper, stays | heavy exo-suit (m), stays | lifter (m): cargo loader with two big arms | dredger (m): squat walker with a bucket arm |
| shield / Warden (blocks damage) | sapper with a steel mantlet, stays | shield carrier, stays | bearer with a shield panel, stays | screen drone (m): pushes a curved armour plate | breakwater (m): carries a ship's hull plate |
| splitter (releases riders) | steam lorry (m), stays | light truck (m), stays | hover carrier (m), stays | drop pod (m): walks, bursts into four pod walkers | landing barge (m): opens into four waders |
| healer / Mender | field nurse (plain bands), stays | medic (plain bands), stays | repair drone (m), stays | tender (m): drone with a welding arm | diver tender (m) |
| champion (every 10 waves) | Steam Traction Engine (m), stays | Armoured Car (m), stays | Walker (m), stays | Crane Walker (m): four legs, a gantry crane for a back | Stilt Walker (m): tall, wading on four legs |
| age boss | **Ironclad Locomotive** (m), stays | **Heavy Tank** (m), stays (the Tank renamed) | **Walking Foundry** (m): the six-legged boss model stays; renamed from Harvester, no longer "alien": it is the Column's factory on legs | **Tether Climber** (m): a climber machine torn off the elevator cable, walking on six grapples | **Drowned Foundry** (m): the Walking Foundry rebuilt to walk the seabed, kelp hanging from its legs |

The shift is visible without a word of story: in the Industrial and Modern Ages four of nine kinds are machines or vehicles
(crawlers, the splitter, the champion, the boss) and the rest are men; in the Future seven are machines; after it, all nine. The attack dogs go for two reasons: a machine killing dogs is the
one image players would dislike, and tracked mine crawlers carry the shift.

Two names change because they echo other games: "Harvester" (also a classic strategy-game resource truck, which
the art rules already ban) becomes Walking Foundry; "Tank" becomes Heavy Tank only for clarity.

---

## 4. The machine on the board

A board can hold many machines that differ only by their modules. They must be told apart at phone size (a machine
is about 40 px wide) without tapping.

### Options

| Option | How | Cost | For and against |
|---|---|---|---|
| 1. Colour first | The chassis is painted in the colour of the mastery with the most points | Tint only | Cheap, but two machines with the same top mastery and different second ones look the same, and large coloured bodies make a busy board. |
| 2. **Silhouette first** | The two masteries with the most points get large modules (the main one on top, the second on the side arm); every other installed mastery shows as a small lit socket in its colour | Every module at two sizes (large, small) per frame; a rule for which modules are large | Builds read as shapes (a mortar machine is a mortar from across the board). Colour stays a small accent, as the look demands. |
| 3. Badge first | An icon and a number float over each machine | Icons only | Reads as interface, not world; clutters a full board. |

### Recommendation: 2, plus three cheap marks

- **Frame = age.** The chassis material says which age the machine was built or refitted in (Steam, Servo, Neural,
  later Truss and Basalt).
- **Silhouette = its two strongest masteries** (option 2).
- **Colour = its strongest mastery**, as the ground ring and the paint band on the chassis (`ROLE_PAINT`), never
  more.
- **Mk = chevrons on the front edge of the pad**: one per ten levels, the number itself shown only when the
  machine is selected or while placing.

### Identity: what "the same machine" is

| Option | For and against |
|---|---|
| One maker's line, unnamed ("Machine 4") | No work, no attachment. |
| **Named by its build, renamable** | The game names each machine from its two strongest masteries (with the design agent's lane titles: for example "Mortar-Plague Mk 14"); the player can rename it with one tap. A saved build carries its name, so "follow build Ironmonger" places a machine that is visibly the same thing. |
| Named only by the player | Asks for typing on a phone for every machine; most will skip it. |

Recommendation: every machine is a **Kettlewell machine** (the line, in lore and on the title screen), named by its
build and renamable. The build name is the identity players remember and share.

---

## 5. The name and the website

| Option | For and against |
|---|---|
| **Keep "Age of Defense"** | The owner chose it; ages still pass in every run; site, leaderboard and save keys stay. Only the subtitle changes. |
| A new name about the machine (for example "Kettlewell") | Ours and distinctive, but loses the owner's name and means a new site title, save key and links. |
| A new name about learning machines | Generic phrases of this kind are likely taken by other games; a search would be needed before use. |

Recommendation: keep **Age of Defense**.

- Tagline: **"Start with steam. End with a monster."**
- Page title: "Age of Defense: a tower defense from steam to the far future" (was "from the Stone Age to the Future").
- Meta description: "A tower defense for your phone. Build a learning machine in the age of steam and grow it,
  augment by augment, into a monster. Plays in the browser."
- The site's "Towers" page becomes "The Machine" (its frames and its eight masteries); "Enemies" lists the Column
  age by age with the table in section 3.

---

## The three decisions for the owner

1. **Ages:** keep the three ages now and add two after the Future (Orbital at wave 91, Tidal at 121, 30 waves each),
   so long runs still change and the tree's last column opens at wave 121. Recommended: yes, as later content.
2. **Enemies:** the Column, one red army that starts as men with a few machines and is all machines from the Orbital
   Age on, keeping nearly every existing unit. Recommended: yes.
3. **Words and name:** gold becomes Scrap, shards become Blueprints, mastery points become Insights, level shows as
   Mk, and the game stays "Age of Defense" with the tagline "Start with steam. End with a monster." Recommended: yes.

---

## What the recommended option needs

### Now (step 1, three ages)

Art:
- Modern swarmling: tracked mine crawlers (replaces the attack dogs), baked into the Modern units atlas.
- Machine: the three frames (Steam, Servo, Neural) with every module at two sizes (large, small), the coloured band,
  the ground ring and Mk chevrons on the pad (the frame work under `art/machine/` already covers the three frames).
- Icons: scrap (nut and bolt), blueprint (rolled drawing), insight, Mk chevron.

Data:
- Enemy display names per age (the table in section 3); boss names: Ironclad Locomotive, Heavy Tank, Walking Foundry.
- `rules.ts`: machine line "A Kettlewell machine. What it becomes is up to you."; Treasury lane text "runs a scrap
  press" instead of gold.
- Machine naming: name from the two strongest masteries plus Mk; a stored player name; saved builds carry a name.

Text:
- The landing paragraph, page title, tagline, meta description, the "Towers" page reworked as "The Machine", the
  enemies page.
- Every interface string with gold, shards, points or level; the age banners ("The Column brings motors",
  "The Column builds machines"); one line per boss.

### Later (step 2, the two new ages)

Art:
- Boards: Orbital and Tidal (board, front overlay, three scenery plots each, entrance and gate).
- Units: nine per age (seven kinds plus champion and boss), 18 in all.
- Machine frames: Truss and Basalt (chassis plus eight modules at two sizes each).

Data:
- Two ages added (`worldAges`, first waves 91 and 121, frames, bosses); `gradeAge [0,0,1,2,3,4]`; five level caps;
  toughness steps for ages four and five; art manifest and sound mapping (the Future's sounds can be reused).
- Rename "Future Age" to "Garden Age".

Text:
- Two age banners, two boss lines, the new ages on the website's enemies and machine pages.

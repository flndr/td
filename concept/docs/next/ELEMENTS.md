# Elements: the step after the form

The ELEMENTS agent's report for the design round of 2026-12-12 (brief: `BRIEF.md`). Design only. Data for the preview:
`data/elements.json` (it agrees with this file; where they differ, the JSON was written last and is right).

The owner: "after we pick specialization, we could also do things like burning, corrosion, electric, ice, and so on."

## 1. In one screen

- **Five elements, one per tower:** **Burn** (fire on the enemy; it cannot repair), **Corrosion** (armour and
  protection melt for every tower), **Frost** (slower), **Static** (shields stop recharging and take more, cloaks
  fail), **Plasma** (pools on the ground that burn whatever walks in, cloaked or newborn). Poison is left out.
- **Each is the answer to two to four enemies and weak or useless against others.** Burn: Revenant, Medic.
  Corrosion: Bulwark, Guardian. Frost: Runner, Phantom. Static: Sentinel, Phantom. Plasma: Swarm, Splitter,
  Carrier, Broodmother. No element answers the Juggernaut: it tests plain damage, as the specification wants.
- **Two rules make every weapon worth it:** damage elements (Burn, Plasma) are a fixed share of the damage the
  tower's hits deal, so 40 small hits and 2 big ones give the same fire; condition elements (Corrosion, Frost,
  Static) build in 5 steps **by time under fire** (2 steps a second, 2 at the first hit), so a Gatling and a
  Railgun fill one enemy in the same 1.5 s. What differs by weapon is **how many enemies** an attack reaches:
  crowd forms spread an element, boss forms fill one target.
- **In the build:** from **level 16** (the form first), **2 points**, then a **bar of 5 steps** (1 point each),
  exactly like a second weapon. A new choice every four levels: second weapon 8, form 12, element 16, synergy 20.
  **The element can be changed at any time for free**; the bar's steps move with it. Budget: 74 points of things
  for 40 (today 67).
- **On the Build screen:** one section "Element" between the form and the second weapon: five chips (shape,
  name, what it is best against), a sheet to take one, then one bar. On the board: tinted shots, the enemy marks
  the game already draws for burning, slowed and shredded, and two new ones (static, pools).
- **Numbers:** the weapon figures (damage per hit, fire rate) are measured from the data with `model.sheet` at
  level 40; the element numbers are my estimates by arithmetic. Nothing here is simulated: an element needs code
  in the fight. The balance pass after implementation must measure them (section 12).

## 2. The set, and why each element earns its place

The specification's defences (section 5) and its "mastery opportunities" (6.2 to 6.7) name what is missing in the
game: poison and sustained damage, slowing, armour degradation, shield disruption, lasting damage zones. The game
already has stuns, single slows, a few burns, armour shred, damage-taken marks. An element earns a place only if
it answers a defence nothing else answers on every weapon, and is weak against something.

| Element | Its one job | The defence it answers | Why nothing else does it |
|---|---|---|---|
| **Burn** | fire on the enemy; burning enemies cannot repair | regeneration (Revenant, Regenerative), healing (Medic, Overlord) | no mechanic stops repair; the burns that exist are only damage |
| **Corrosion** | armour and protection melt, for every tower | armour (Bulwark, Hardened, Leviathan), the Guardian's aura | only the Autocannon's Shredder and one Beam synergy strip armour today |
| **Frost** | slower | speed (Runner, Accelerated, Blitz), the Phantom's window | two upgrades slow (Shock Blast, Sonic Wake), for 1 s |
| **Static** | energy fails: no shield recharge, no cloak, shields take more | energy shields (Sentinel, Energized, Aegis), cloaking (Phantom) | nothing touches shields or cloaks today |
| **Plasma** | pools on the ground | offspring (Splitter, Carrier, Broodmother, Hive, Volatile), cloaked enemies, dense groups | the specification forbids area hits on newborn offspring unless the effect lasts; only a pool does |

**Left out** (data: `left out`):
- **Poison.** Two damage-over-time elements read the same in a hectic fight. Its role ("sustained damage over
  time") is Burn's; its look (acid) is Corrosion's. If the owner wants it, it would be the one element that deals a
  share of the enemy's *maximum* health, the Juggernaut answer, and it would need a boss cap.
- **A stunning electric element ("Shock").** Stuns exist in nine nodes with a boss rule; a stun on every hit of
  every weapon would answer everything. The electric element is Static instead (section 4.4).
- **Water / wet and element reactions** (wet plus frost freezes): hard to read on a phone and the signature of
  other games. One element per tower, no reactions.
- **Gravity (pull), Radiation (damage that jumps on death), Light / Dark:** a pull fights push-back's budget and
  the rule against surprises near the gate; Radiation overlaps Plasma; Light and Dark answer no defence.

Five is the most the screen carries in one row (the second-weapon row has five chips today) and the fewest that
cover the specification's defences.

## 3. The two rules (the same element on a Gatling and on a Railgun)

A Gatling hits up to 40 times a second, a Mass Driver about twice, a Pulsed Laser once. If an element were "per
hit", the Gatling would own every element; if it were "per shot at full strength", the Railgun would. Two rules:

**Rule 1, damage elements (Burn, Plasma): a fixed share of the damage dealt.** Burn is 30% of each hit's damage
(after crits, before armour and shield) burned again over 3 s. A Gatling bullet of 600 lights 180 fire, a Mass
Driver slug of 3,998 lights 1,199. Over a second both burn 30% of what the tower lands. Fire rate does not matter;
where the damage lands does (overkill on a swarm is wasted fire; armour cuts the Gatling's bullets but not its fire).

**Rule 2, condition elements (Corrosion, Frost, Static): steps by time under fire.** The enemy carries up to 5
steps. A tower adds 2 steps for every second it keeps hitting that enemy (the time since its last step there, at
most 2 per hit); the **first hit adds 2 at once**. Full after 1.5 s of fire (up to 2 s for a weapon that hits only once or twice a second, as a step lands with a
hit); all 18 forms hit at least once a second at level 24 and 40. Steps are shared by all towers of that element (two Frost towers fill
it faster, never past 5) and last 3 s after the last step, then all fall.

| Weapon (level 40, measured) | Hits a second on its target | Steps from the first hit | Full after | Enemies one attack reaches |
|---|---|---|---|---|
| Gatling | 30 to 40 | 2 | 1.5 s | target + 1 to 4 glances |
| Mass Driver | 2.25 | 2 | 1.8 s (5th slug: a step lands with a hit) | every enemy pierced |
| Pulsed Laser | 1 | 2 | 2 s (3rd pulse: 2 a pulse at most) | target (+ spill) |
| Cluster Cannon | 3.4 shells | 2 on every enemy under a bomblet | 1.5 s | the whole group |

So both are worth it: on one enemy they are equal; the Railgun's first slug puts 2 steps on every enemy of its line,
the Gatling keeps them topped up on everything it sprays.

**Spread.** Every enemy an attack hits carries the element: blasts, bomblets, jumps, pierced enemies, ricochets,
fragments, pods, the beam's fan and spill, and the second weapon's hits (explosive rounds, discharges). Damage over
time, pools, tethers and links never carry an element, and no element sets off another (no loops).

**Resistance.** Status resistance (the Resistant modifier) halves how long steps and fire last; never an immunity.
Frost is a slow, so the boss rule (`rules.ts` STATUS_RULE: champions x0.5, bosses x0.35) and Unstoppable (x0.5)
apply to it. Offspring are born with no element.

## 4. The five elements

Numbers at base (the pick) and at a full bar. Texts follow the wording rules (`TOWER_RPG_LANES.md`): the pick's
sentence about 90 characters, a step's line about 45.

### 4.1 Burn (flame, orange #ff6a1a)

- **Says:** "Hits set enemies on fire: 30% of the damage again over 3 s; burning enemies cannot repair"
- **Does:** every hit adds 30% of its damage as fire over the next 3 s (fire from one tower adds up into one burn:
  steady state 30% of what it lands). Fire ignores armour. While burning, the enemy **regenerates nothing and is
  healed 50% less**. **A shield blocks fire:** while the shield is up the fire does nothing (its time runs on) and
  does not keep the shield from recharging.
- **Bar:** fire +6% a step, 30% to 60%. **Cap:** none needed (a share of damage). Resistant: 1.5 s of fire.
- **Every burn in the game is Burning** (Scorch, emitters, Thermal Execution): one word, one rule (section 9).

### 4.2 Corrosion (drop, acid green #a6e22e)

- **Says:** "Hits corrode: after 1.5 s of fire, 30% less armour and protection against all towers"
- **Does:** each step takes 6% off the enemy's armour and 6% off its damage protection (a Guardian's aura, a boss
  phase's protection), 30% at full, for every tower. No damage of its own.
- **Bar:** +4% a step, 30% to 50%. **Cap:** its armour part is armour shred and shares the one cap of 75% with
  Shredder and Thermal Execution (`CAPS.shred`); protection at most -50%.

### 4.3 Frost (crystal, ice blue #8fd8ff, the game's frost tint)

- **Says:** "Hits chill: after 1.5 s of fire the enemy is 30% slower (champions and bosses less)"
- **Does:** each step slows 6% (one hit already 12%), 30% at full. A slow like any other: the strongest slow on an
  enemy counts, at most 60%; champions x0.5 (15%), bosses x0.35 (10.5%).
- **Bar:** +2% a step, 30% to 40%. Kept low on purpose: a slow multiplies every tower's time on the enemy, so a big
  Frost would be an answer to everything.

### 4.4 Static (bolt in a broken ring, electric yellow #f5e663)

- **Says:** "Hits scramble energy: shields stop recharging and cloaks fail; full: shields take +50%"
- **Does:** from the first step the enemy's **shield does not recharge** and it **cannot cloak** (a cloaked Phantom
  reappears). Each step makes its shield take 10% more damage from every tower, +50% at full. No damage, no stun,
  health and armour untouched. The bonus multiplies shield damage in the shield step (on top of any weapon's own
  shield multiplier); it is not "damage taken" and is outside the +100% cap of marks.
- **Bar:** +10% a step, +50% to +100%.
- **Why "Static" and not "Shock" or "Charged":** "Charged" is the Arc's word as a second weapon (charge that
  discharges as lightning) and "shock" means a stun or a blast in five names today (Stunning Shock, Shock Pulse,
  Shock Blast, Shockwave, Shockwave Warhead). Static says electric and says interference, which is what it does.

### 4.5 Plasma (pool, magenta #ff4fd8)

- **Says:** "Hits leave plasma pools on the ground: 20% of the damage again to every enemy inside"
- **Does:** every 0.5 s while the tower hits, a pool 1.2 tiles wide appears under its target for 2 s. It holds the
  damage the tower dealt in that half-second and burns 10% of it a second (20% in all) into **every** enemy inside,
  cloaked enemies and offspring born inside included. Ignores armour, hits shields normally, does not set Burning.
- **Bar:** +4% a step, 20% to 40%. **Cap:** 4 pools per tower, its own allowance beside the 8 zones of a tower's
  mechanics. A slow boss standing in all four takes about 20% of the tower's damage extra; a runner crosses a pool
  in half a second (about 5%).

## 5. Element against defence

S = strong, W = works, - = weak. Each cell's reason is in `defenceWhy` in the JSON.

| Defence | Burn | Corrosion | Frost | Static | Plasma |
|---|---|---|---|---|---|
| Health (HP) | W: +30% on anything that lives 3 s | - no damage | W: up to 43% more time under fire | - no damage | W: +20% on one, much more on many |
| Armour (flat per hit) | W: fire ignores armour (+55% on a Gatling vs a Bulwark) | **S**: up to -50% armour for all towers | W: more time, not more per hit; heavies resist | - | W: pools ignore armour |
| Energy shield | - a shield blocks fire | - armour protects health, not shields | W: time only | **S**: no recharge, up to double shield damage | W: ordinary damage |
| Regeneration | **S**: no regeneration while burning | - | - a slow enemy repairs longer | - | W: damage only |
| Cloaking | W: keeps burning while cloaked | - | W: the chill stays; more of its visible time in range | **S**: cannot cloak | **S**: pools burn the unseen |
| Offspring / swarm | - dies before it burns; offspring born clean | - small enemies have no armour | W with an area weapon, - alone | - | **S**: newborns inside pools, packs walking through |
| Healing (Medic) | **S**: healed 50% less | - | W: neutral | - | W: damage only |
| Protection aura (Guardian) | W: cut by the aura like hits | **S**: the aura's protection falls too | W: neutral | W: the Guardian's own shield falls | W: cut by the aura |

Every element has at least three "weak" and none is weak at nothing; Frost has the fewest weak cells, so it has
the smallest numbers (a slow, never damage) and the boss rule.

### Against the archetypes, modifiers and bosses

| Archetype | Natural element | Weak element(s) |
|---|---|---|
| Grunt | any damage element | Corrosion, Static (nothing to work on) |
| Swarm | Plasma (Frost with an area weapon) | Burn, Corrosion, Static |
| Runner | Frost | Burn (fire arrives too late), Plasma (crosses a pool in 0.5 s) |
| Juggernaut | none: plain damage (Burn works) | Frost (heavy, resists), Plasma (one target), Corrosion (no armour) |
| Bulwark | Corrosion | Frost (heavy), Static |
| Sentinel | Static | Burn (shield blocks fire), Corrosion |
| Revenant | Burn | Static, Corrosion |
| Phantom | Static (cannot cloak), Plasma | Corrosion |
| Splitter | Plasma | Static |
| Carrier | Plasma | Burn (offspring born clean), Static |
| Broodmother | Plasma (offspring spawn behind her into pools) | Frost (slower means longer on the board, more offspring) |
| Medic | Burn (on its patients) | Corrosion, Static |
| Guardian | Corrosion | none weak, Static works |

Modifiers: Hardened → Corrosion; Energized → Static; Regenerative → Burn; Accelerated → Frost; Volatile → Plasma;
Unstoppable halves Frost; Resistant halves every element's time; Reinforced: none (plain damage).
Bosses: Leviathan (armour layers) → Corrosion; Hive → Plasma; Aegis (shield phases) → Static; Overlord
(protection and healing) → Corrosion and Burn; Colossus (changes defences at thresholds) → a board with
different elements on different towers, which is the point of the choice.

## 6. Element on weapon (level 40, crowd form and boss form)

Weapon numbers measured from the data (`model.sheet`, level 40, form + two upgrades maxed + Power and Speed; script
`/tmp/claude-0/s/158573741181/scratchpad/next/elements/sheets.ts`; the forms' profile from `scripts/rpg-balance.ts profile` is in
the same folder's notes). Element numbers at base, by the rules above (estimates). "Steps" = Corrosion, Frost, Static.

| Weapon, form | Hit, rate | Burn (30%) | Steps (2 a second) | Plasma (20%) |
|---|---|---|---|---|
| Gunner, Gatling (crowds) | 600, 30-40/s | 180 fire a bullet; swarm dies first; vs a Bulwark +55% over what passes the armour | target + glances, full 1.5 s; the best Corrosion user (loses most to armour) | a pool every 0.5 s of ~9,500: 1,900 to each inside |
| Gunner, Sniper (bosses) | 1,885, 6/s | 566 a shot, ~5,000 fire a second on a boss | one target, full 1.5 s | ~20% extra on a slow boss |
| Cannon, Cluster Cannon (crowds) | 857 (bomblets 300), 3.4/s | 90 a bomblet on each enemy | 2 steps on the whole group per shell, full 1.5 s: the strongest crowd Frost | pools under the group: the strongest Plasma |
| Cannon, Siege Cannon (bosses) | 5,569, 2.1/s | 1,670 a shell, ~3,700/s | target + blast, full ~2 s | pools far up the lane under slow bosses |
| Missile, Swarm Launcher (crowds) | 428, 21/s over 6 | 128 a missile | six enemies at a time, full 1.5 s | pools under its target in the group |
| Missile, Seeker Battery (bosses) | 8,568, 4.5/s | 2,570 a missile, ~15,000/s on a boss | one target; kills that fly on put 2 on the next | weak here: Burn gives more |
| Railgun, Hypervelocity (crowds) | 491, 11/s, 13 a line | 147 on each enemy pierced | the whole line, full 1.5 s; a Blitz slowed 12% by one slug | the line's damage pools under the target |
| Railgun, Multi-Rail (bosses) | 571 x3 rails, 5/s | ~3,500 fire a second | target takes 3 rails a shot, full 1.5 s | ~20% extra (Mass Driver: same) |
| Arc, Chain Lightning (crowds) | 295 + growing jumps, 6/s | 30% of each jump on every chain enemy | 5 to 9 enemies a bolt: the best Static spreader | pools under the first target, often mid-group |
| Arc, High Voltage (bosses) | 1,964, 4.2/s | 589 a bolt, ~2,600/s | target + 1 jump | ~20% extra |
| Beam, Sweeping Laser (crowds) | 5,141 a second + fan | 1,540/s on target and each fan enemy (on top of Scorch) | target, 3 to 6 fan, spill | the fan's damage pools under the target |
| Beam, Focused Laser (bosses) | 8,739 a second, rising | 2,600 fire a second and up | one target, full 1.5 s (Pulsed Laser: 2 s) | the pool sits under the held boss |

Odd pairs the sheet must name: **Corrosion on a Mass Driver or Heavy Artillery** (they ignore armour) helps only
the other towers; **Frost on a Cruise Missile with Shock Blast** (a 60% slow already) adds little; **Burn on a
tower facing Sentinels** waits for their shields to fall.

### The Arc and the electric element

- **Static on an Arc tower:** the bolt carries Static down its whole chain (5 to 9 enemies): the Arc is the best
  spreader of Static. Static adds **no lightning, no charge and no damage**; the Arc's bolt is the lightning.
  Nothing special is coded for the pair: it follows from rule 2 and the spread rule.
- **Static next to the Arc as a second weapon ("Charged", e.g. Charged Rounds):** discharges are hits, so they
  carry Static to the enemies they jump to. The enemy shows two different things: the Arc's charge (blue ring that
  fills) and Static (yellow crackle, broken-ring icon). Different word, colour and shape.
- **An Arc tower may take any element.** Frost and Corrosion spread through its chain just as well.

## 7. Where it sits in the build

- **When:** from **level 16**, once the tower has its form (`requires: [{ level: 16 }, the form]`). At today's pace
  (`rules.ts` PACE) level 16 is about wave 18, after the specification's first Bulwarks and Sentinels (waves 11 to
  20) and before Revenants, Splitters and Carriers (21 to 35). Four levels after the form and four before the
  synergy: a new choice every four levels (8, 12, 16, 20) is easy to remember.
- **Cost:** 2 points for the pick, then a **bar of 5 steps** of 1 point, the same shape as a second weapon (pick +
  bar): nothing new to learn on the screen.
- **Change:** free, at any time, from the element's sheet ("Change to Frost · free"); the bar's steps move to the
  new element. Reason: the element is the tower's answer to what is coming (the wave preview), the form is its
  identity. Forms and second weapons still change only by starting the tower over (free).
- **Budget:** 67 points of things for 40 today, 74 with the element. The owner already agreed a tower cannot have
  everything: a tower with form, all upgrades, second weapon, synergy, element and all bars has 6 points for lanes.
  The usual tower takes the pick and a step or two.
- **No pairing step on element steps.** Pairing steps carry +5% damage (`pairstep.ts`) because a second weapon
  costs lane points everywhere; an element is strong against its enemies and weak elsewhere, and that is its price.
  To be measured (section 12).

Data shape (for ENGINE, not a design of their part): a list of five `ElementDef`s in one file, each with a pick
node `e:<id>/pick` (kind like a gateway, cost 2) and a bar `e:<id>/bar` (role 'bar', 5 ranks), its stats and one
mechanic; `TowerBuild.element: ElementId | null` beside `secondary`. One rule per element, not one per weapon: 5
definitions, not 30.

## 8. What the player sees

### Words

| Element | Name | Best (chip) | Pick sentence (rank text) | Step line (rank 1 to 5) | Numbers line (sheet) |
|---|---|---|---|---|---|
| Burn | Burn | Repair | Hits set enemies on fire: 30% of the damage again over 3 s; burning enemies cannot repair | Fire: 36% of each hit … 60% | Fire 30% of each hit over 3 s · no regeneration · healing -50% · shields block fire |
| Corrosion | Corrosion | Armour | Hits corrode: after 1.5 s of fire, 30% less armour and protection against all towers | Full corrosion: armour -34% … -50% | Full corrosion: armour -30% and protection -30%, for all towers · full in 1.5 s · lasts 3 s |
| Frost | Frost | Fast enemies | Hits chill: after 1.5 s of fire the enemy is 30% slower (champions and bosses less) | Full chill: 32% slower … 40% | Full chill: 30% slower · full in 1.5 s · lasts 3 s · champions x0.5, bosses x0.35 |
| Static | Static | Shields | Hits scramble energy: shields stop recharging and cloaks fail; full: shields take +50% | Full static: shields take +60% … +100% | Any static: no shield recharge, no cloaking · full: shields take +50% from all towers |
| Plasma | Plasma | Crowds | Hits leave plasma pools on the ground: 20% of the damage again to every enemy inside | Pools: 24% of the damage … 40% | A pool every 0.5 s under the target · 1.2 tiles wide · 2 s · 20% to each enemy inside |

Plain words, units, British spelling, no closing full stop in rank texts. The status names the enemy card shows
(specification section 14, "active status effects"): Burning, Corroded, Chilled, Static, In plasma.

### Colour and shape

Colour is never alone: every element has a shape on the screen and a different shape on the enemy.

| Element | Colour | Icon (Build screen) | On the enemy |
|---|---|---|---|
| Burn | orange #ff6a1a | flame | the flames drawn today for burning; grey smoke against a shield (blocked) |
| Corrosion | acid green #a6e22e | drop | green drips from its plates; the cracked-plate mark (today's shred mark) turns green with a drop |
| Frost | ice blue #8fd8ff | six-point crystal | today's slow ring with diamond shards, thicker per step; a frosted coat at full |
| Static | electric yellow #f5e663 | bolt in a broken ring | jagged yellow crackle; dashed shield outline, striped shield bar (not recharging); a Phantom stays solid |
| Plasma | magenta #ff4fd8 | pool (flat ellipse with a rim) | magenta glow from below while in a pool; pools on the ground under the enemies |

Shots: a tower's shots and hit sparks take its element's colour as a second tint (the palette mixes a second
colour for secondary effects today: `view/palette.ts` `tint2`): ember trail, green droplets, frosted edge, yellow
crackle, magenta core. The tower sprite gets a small element emblem (the icon) on its base, drawn over the sprite,
so the 3D art needs no new models.

### The Build screen (in the terms of `ui/build.tsx`)

Order: Head, Lanes, Form (+ its upgrades), **Element**, Second weapon, Synergy, reset. A new component `<Element />`
right after `{form && sh.upgrades(form).map(...)}`.

- **Before the pick:** `<Sec title="Element · level 16" note=… tone="is-elem" />`, the note being "take a form
  first", "from level 16" or "one thing on every hit · 2 points". Under it `.rb-elems`: a grid of five buttons
  `.rb-elem` (the layout of `.rb-seconds`: `repeat(5, minmax(0, 1fr))`, at least 48 px high), each with the element
  icon in its colour, `<b>` the name, `<span>` the best word ("Repair", "Armour", "Fast enemies" shortened to
  "Speed" on the chip, "Shields", "Crowds"). Locked chips are dimmed (`.is-locked`) but open their sheet.
- **The sheet** (`ChoiceSheet`, a new kind `'element'`, body like `SecondBody`): the tower's `Portrait` with its
  shots in the element's colour; tag "Element" in the element colour; `<h3>` the name; `.rb-say` the pick sentence;
  chips: "Best against shields and cloaks" (`.is-good`), "Useless against armour and health" (`.is-price`), "Then a
  bar of 5"; `Lines` with the element's numbers before and after; buttons Back and "Add Static · 2★", or with
  another element owned "Change to Static · free" (keeps the bar), or the blocker ("From level 16", "Take a form
  first").
- **After the pick:** `<Sec title="Element · Static" tone="is-elem" more={{ label: 'What it does', … }} />` and one
  `BarRow` with `tone="ln-el-static"`, the element icon, the name and the current step line, five pips in the
  element colour. The sheet behind "What it does" lists the other four as small chips to change to.
- **CSS:** `--el-burn`, `--el-corrosion`, `--el-frost`, `--el-static`, `--el-plasma` beside the lane colours in
  `.rp-root`; `.rb-bar.ln-el-<id> { --c: var(--el-<id>) }`; `.rb-sec.is-elem span` in a neutral silver (#d6dde8)
  so the section is not confused with a lane.
- **Head:** the line under the name reads "Lv 23 · Gatling · Burn" (the element in its colour with its icon).

### The tower panel and the damage meter

- **Tower panel** (`ui/tower.tsx` `BuildCard`): the element joins form, second weapon and synergy on the card: icon,
  name, pips of its bar. The summary line "Gatling + Burn + Thunderstorm".
- **Damage meter** (`ui/meter.tsx`, `DamageMeter`): a fourth source **Element** next to weapon, second weapon and
  keystones, in the element's colour, for Burn's fire and Plasma's pools. The support elements deal no damage, so
  the meter shows one line of what they gave the board, counted in the fight: Corrosion "Armour it removed gave
  all towers +12,400 damage", Static "Shields took +8,100 more", Frost "Slowed 46 enemies for 120 s in all".
  Element statuses count as assists (`rules.ts` ASSIST), so a support element still earns its tower experience.

## 9. Overlaps with what exists, and how each is settled

| What exists | Where | Settled |
|---|---|---|
| **Charged** (Arc as second weapon: charge and discharge, ST_CHARGED) | `data/weapons/arc.ts`, `sim/mechanics/arc/secondary.ts` | Separate. The electric element is Static; no lightning, no charge. Discharges carry Static as hits. |
| **Static Link** (Arc Network's link, `arc.link`) | `arc.ts` | **Renamed "Arc Link"** (one name, one thing) |
| **Static Charge** (Thunderhead's bar, missile+arc) | `missile.ts` | **Renamed "Spark Rate"** |
| **Shock** (`arc.shock`, granted by nothing) | `arc.ts`, `arc/secondary.ts` | Deleted with the cleanup of ungranted mechanics |
| **Stuns**: Stun Rounds, Stunning Shock, Overload, High Voltage, Shockwave, Heavy Artillery, concussion, Impact Stun, Shock Pulse | all six weapons | Unchanged; no element stuns |
| **Slows**: Shock Blast (60%, 1 s), Sonic Wake (30%, 1 s) | `missile.ts`, `railgun.ts`, `rules.ts` | Frost is a slow: strongest counts, at most 60%, boss rule. Not added together. |
| **Burns**: Scorch, emitters, Lance Emitters, Meltdown, Thermal Execution, Hotter Burn, Lock Heat (ungranted) | `beam.ts`, `cannon.ts`, `missile.ts` and mechanics | **All are Burning** with Burn's two rules (no repair, shields block fire). The element's fire is its own and adds. Lock Heat goes with the cleanup. |
| **Armour shred**: Shredder, Thermal Execution's armour burn, Armour Breaker (ungranted) | `gunner.ts`, `missile.ts`, `railgun.ts` | Corrosion is shred: all add under the one cap of 75% |
| **Armour ignored**: Autocannon, Armour-Piercing, Penetrator Tip, Mass Driver, Heavy Artillery, Railgun 30%, Overpenetration, Breach | gunner, missile, railgun, cannon | Applies after shred as today; Corrosion on a tower ignoring all armour helps only the others (its sheet says so) |
| **Damage taken** (marks, exposed): Armour Crack, Exposed, Lock Mark, Exit Wound, Ionized, Core Drill, Target Marking | several | No element adds damage taken; Static multiplies shield damage only, outside the +100% cap. "Armour Crack" is damage taken: rename it "Crack" (recommended) |
| **Zones and links**: Orbital Strike, Held Line, Arc Network links, tethers, Aftershock | several; `LIMITS.zonesPerTower` | Plasma pools have their own 4 per tower; zone, link and over-time damage never carry an element |
| **Status bits** ST_BURNING, ST_SLOWED, ST_SHREDDED | `sim/contract.ts` | Reused by Burn, Frost, Corrosion (drawn with the element's tint); new bit for Static |
| **Shield multipliers** (`shieldMult`, Arc discharges) | `arc/shared.ts`, `fight.ts` | Static multiplies on top |
| **Pairing step** (+5% damage a step) | `data/pairstep.ts` | Not on element steps |
| **VISION.md pillar 2**: "no separate element system" | `concept/docs/VISION.md` | Replaced by the owner's word; the lead rewrites the pillar |
| **Beam heat** (its damage climb) | `beam.ts` | Not fire: Burn never says heat, the Beam never says fire |
| **Volatile**: enemy modifier and Cannon mechanic (ungranted) | specification 9, `cannon.ts` | Not an element; the mechanic goes with the cleanup (for COMBAT and the lead) |
| **Glyphs** 'burn', 'shock' | `contract.ts` GlyphId | Burn uses 'burn'; Static gets its own icon; new: drop, crystal, pool |
| **Specification mastery opportunities** (Poison, slowing explosions, persistent area damage, shield disruption, armour destruction, plasma secondary damage) | specification 6.2 to 6.7 | Met by the elements, not by new masteries |

## 10. If Plasma is a weapon instead

The specification lists Plasma as a sixth weapon (energy damage, strong against shields, lasting zones, damage over
time); the game has none and the lead assumed it stays so. As an element I took only its lasting zones, the one
part nothing else in the game does; its strength against shields went to Static, its damage over time to Burn.

If the owner makes Plasma a **seventh weapon**:
- The **Plasma element goes.** Lasting zones become the weapon's identity and its second-weapon word (a pool, as
  "Molten" or similar), and a weapon and an element must not share a name. The set is **Burn, Corrosion, Frost,
  Static**; the element row has four chips.
- **Static stays:** the weapon damages shields; Static stops recharge and cloaking for the whole board.
- The offspring answer then comes from the Plasma weapon, Cannon and Arc.
- Elsewhere (not mine): 7 weapons mean 42 pairings and 84 synergies instead of 30 and 60.

## 11. What I need from the other agents

- **COMBAT:** armour, shield, regeneration, healing and aura numbers per archetype; the Guardian's aura and a boss
  phase's protection as a **share** of damage (Corrosion takes a share of it); **status resistance against slows
  for Juggernaut, Bulwark and Broodmother (40% suggested)**, so Frost is weak there by a defence, not a named
  bonus; the Resistant modifier as "statuses last half as long".
- **ENGINE:** `TowerBuild.element` and the tree `e:<element>`; BuildSource 'element'; element steps per enemy
  shared per element with a per-tower build timer; Burn as **one pooled burn per tower per enemy** (the core keeps
  16 burns per enemy and a Gatling would add 120 in 3 s); the Burning rules for every burn; Static's shield
  multiplier, recharge block and cloak block; Plasma pools as zones with their own allowance of 4; a status bit for
  Static; the meter lines of the support elements; bots and balance keys with an element (e.g.
  `gunner/spec/gatling/el/burn`).
- **WAVES:** when armour, shields, regeneration, cloaking and offspring first appear (elements need their enemies
  around level 16, about wave 18); a wave preview that names the defences, so that changing an element before a
  wave is a real decision.

## 12. Decided, unsure, questions for the owner

**Decided**
- Five elements: Burn, Corrosion, Frost, Static, Plasma. Poison left out. One per tower.
- Two scaling rules: damage elements a fixed share of damage; condition elements 5 steps by time under fire (2 a
  second, 2 at the first hit, shared per element, 3 s). Weapons differ by reach, not by pace.
- From level 16 after the form; pick 2 points + bar of 5; change free at any time, bar kept; no pairing step.
- Every burn in the game follows Burn's rules. Frost follows the slow rules. Corrosion is shred under the 75% cap.
- The electric element is Static (no lightning, no stun); "Static Link" and "Static Charge" are renamed.
- If Plasma becomes a weapon, the Plasma element goes.

**Unsure**
- **All numbers are estimates.** Nothing was simulated. Burn at 30% for 2 points may make it the default pick
  (it is the only element that is good against plain health); if the balance pass shows that, Burn goes to 25%.
- Whether element steps need the pairing's +5% damage to be worth buying against lanes.
- "A shield blocks fire" applied to the existing burns lowers Scorch and the emitters against Sentinels.
- Free changing at any time could invite swapping every wave on a phone; the alternative is "only by starting
  the tower over", like forms.
- Level 16 may come late for the heavy phase (waves 11 to 20); 14 is the alternative.
- Frost at 30% (40% full) may still be too strong board-wide with crowd weapons; Static's "cannot cloak from the
  first step" may make the Phantom trivial for a Static Gatling.

**Questions only the owner can answer** (with my recommendation)
1. **The set:** Burn, Corrosion, Frost, Static (electric), Plasma, with Poison left out? *Recommend yes.*
2. **Plasma: an element or a seventh weapon?** *Recommend an element now* (pools on the ground); a weapon later
   would take its place and the set becomes four.
3. **The electric element's name:** "Static" (shields and cloaks fail) instead of "Shock" (which in the game means a
   stun)? *Recommend Static.*
4. **Changing an element:** free at any time with the bar kept, or only by starting the tower over? *Recommend free
   at any time*: it is how a player answers the wave preview.
5. **When:** level 16 (a choice every four levels: 8, 12, 16, 20) or 14? *Recommend 16.*
6. **Every burn in the game follows Burn's rule** (no repair, blocked by shields), so "burning" means one thing?
   *Recommend yes.*

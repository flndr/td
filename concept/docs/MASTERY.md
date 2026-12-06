# Age of Defense: the mastery tree

The design of the one-machine tower system. Written by the mastery designer on 2026-12-06.
It follows `VISION.md` and the contract in `src/mastery/contract.ts`. The data it describes is in
`src/mastery/data/rules.ts` (rules, numbers, names, example builds) and `src/mastery/data/synergies.ts`
(the 21 synergies). Where it differs from `WORLD.md` or `MASTERY_BUILD_PLAN.md` it says so in section 9.
Every number is a starting value. Section 3.6 says what each one is aimed at, so it can be moved.

---

## 1. The system in ten lines

1. There is one tower: the Machine. Every machine you place starts the same, at level 1 with one point.
2. Gold buys levels. A level gives one mastery point and makes everything the machine fires 5% stronger.
3. Points buy nodes in the machine's own tree. The tree has eight lanes, one per mastery:
   Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance.
4. A lane's first node bolts that mastery's weapon or system onto the machine. Five more grades make it
   stronger, and three branches of abilities change how it works (all 111 abilities of the old towers).
5. A machine can run several masteries at once and each fires by itself. Installing the first costs 1 point,
   the second 3, the third 5, the fourth 7.
6. Neighbouring lanes couple. A machine that has both to the same grade can buy their synergies: three per
   pair, 21 in all.
7. A machine never has more than 60 points. The whole tree costs 446. One full lane costs 42. You choose.
8. The world age opens the tree's columns (three grades in the Industrial Age, two in the Modern Age, the last
   in the Future Age) and sets how many points a machine can hold: 20, 40, 60.
9. Gold never dead-ends. Past the cap a machine keeps buying levels for power; their points arrive when the
   next age begins.
10. A machine can follow a saved build, so levelling is one tap. Any node can be refunded when nothing hangs on it.

---

## 2. The rules

Columns of the tree are the grades I to VI (the contract counts them 0 to 5).

1. **Placing.** A machine goes on any free building tile. It arrives at level 1 with 1 point. Placing costs the
   price of level 1, and more for every machine already on the board (section 7.2).
2. **Levels.** Level n costs 50 x 1.08^(n-1) gold. Each level makes every weapon on the machine deal 5% more
   damage and its Salvage rig pay 5% more, compounding. Levels have no end.
3. **Points.** A machine has as many points as it has levels, but never more than the cap of the world age
   (20, 40, 60). Points do not expire; unspent points wait.
4. **Core nodes.** Each lane has six, bought in order. Grade I installs the mastery. A grade can be bought once
   the world age of its column has come.
5. **Installing.** The first core node of a lane costs 1 point if the machine runs no mastery yet, 3 if it runs
   one, then 5, 7, 9, 11, 13, 15. Installs are counted, not remembered: a machine with three masteries has paid
   1 + 3 + 5 whatever the order, so refunds work in any order.
6. **Tier nodes.** Each lane has three paths. A path is a row of tiers, one per column, ending in column VI:
   five-tier paths start in column II, Chem's four-tier paths in column III, Arc's three-tier paths in column IV.
   A tier needs the tier before it and the lane's core node of its own column.
7. **Synergy nodes.** Only between neighbouring lanes. Three ranks per pair, in columns II, IV and VI. A rank
   needs both lanes' core nodes of its column and the rank below it.
8. **Refunds.** A node can be refunded when nothing the machine owns needs it. Its points come back at once.
9. **Overdrive.** Levels above the age's cap are overdrive levels: the same 5%, the same price curve, no point
   yet. When the next age raises the cap they turn into normal levels and hand over their points. Above level
   60 they stay overdrive for ever.
10. **Costs.**

| Node | Points |
|---|---|
| First core node of a lane (install) | 1, then 3, 5, 7, 9, 11, 13, 15 by masteries already on the machine |
| Core grades II, III, IV, V, VI | 2, 2, 3, 3, 4 |
| Tier, by its column II, III, IV, V, VI | 1, 1, 2, 2, 3 |
| Synergy, rank 1, 2, 3 | 2, 3, 4 |

**Lane order** (left to right): Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance.
Internal ids, unchanged: treasury, rally, shooter, storm, snare, plague, bombard, marksman.

Why this order: every neighbouring pair is a combination players already look for, and every three lanes in a
row make a sensible machine.

| Pair | Why they belong together |
|---|---|
| Salvage + Command | The two systems that do not shoot. Together they are the support machine: it pays and it leads. |
| Command + Gun | The Command sets a beat and free shots; the Gun counts shots. A gun that calls the volleys. |
| Gun + Arc | Many small hits next to lightning that wants marked targets. Every bullet feeds the next strike. |
| Arc + Cryo | Lightning deals more to Slowed and Frozen enemies. Cold makes a crowd one conductor. |
| Cryo + Chem | Slow keeps enemies in the pools. Cold pulses pump the poison. |
| Chem + Mortar | Pools mark the ground, shells hit the ground. Shells set pools off. |
| Mortar + Lance | The two long-range heavy hitters. The lance ranges, the mortar follows. |

The ends are Salvage (the one lane that is not about fighting) and Lance (the one that fights from farthest
away); each has one neighbour. The six lanes in the middle have two.

---

## 3. The numbers and why

### 3.1 Totals

- 180 nodes: 48 core nodes, 111 tiers, 21 synergies.
- A spine (six core nodes): 15 points as a machine's first lane, 17 as its second, 19 as its third, 21 as its fourth.
- A path: 9 points (five tiers), 8 (Chem, four tiers), 7 (Arc, three tiers). Every showpiece costs 3.
- A full lane as the first lane: **42** points for Salvage, Command, Gun, Cryo, Mortar and Lance; 39 for Chem; 36 for Arc.
- A pair's three synergies: 9. All 21 synergies: 63.
- The whole tree: **446** points (319 for the lanes without installs, 64 for eight installs, 63 for synergies).
- The cap is **60**: 13.5% of the tree's points. A finished machine owns 23 to 28 of the 180 nodes.

### 3.2 What the cap allows, and what it forbids

Every row but the last is an example build in `PRESET_BUILDS` (all checked against the rules by `tests/mastery.test.ts`).

| Build | What it buys | Points | What it gives up |
|---|---|---|---|
| Pure specialist (Deadline) | One whole lane (42), a second spine to grade V (13), ranks 1 and 2 with it (5) | 60 | Every tier of the second lane and the rank-3 synergy |
| Deep pair (Whiteout, Quagmire, Dynamo) | Two full spines (15 + 17), all three synergies (9), 19 points of tiers | 60 | Four of its six paths; at most two showpieces |
| Three lanes (Switchboard) | One full spine (15), two side spines to grade IV (10 + 12), ranks 1 and 2 of both pairs (10), 13 points of tiers | 60 | Both rank 3s, seven of the main lane's fifteen tiers, every side tier but one |
| Support in the Modern Age (The Depot) | Two spines to grade V (11 + 13), ranks 1 and 2 (5), 11 points of tiers | 40 | Any weapon at all |
| First machine (Signal Gun) | Gun to grade II with two tiers, Command to grade II, rank 1 | 12 | - |
| Four lanes, not in the presets | Four spines to grade III (32), three rank 1s (6), 22 points of tiers | 60 | Every grade above III: no rank 2, no tier beyond the second |

What 60 points cannot buy:

- two full lanes: 42 + 44 = 86;
- one full lane and the rank-3 synergy with its neighbour: 42 + 17 + 9 = 68;
- both rank-3 synergies around one lane: 15 + 17 + 19 + 18 = 69 (the preset "Nine Short" shows where that stops);
- all eight masteries on one machine: the installs alone cost 64.

Per age, with the columns that are open:

| World age | Columns open | One lane offers | Cap | What fits |
|---|---|---|---|---|
| Industrial | I to III | 11 points (Chem 8, Arc 5) | 20 | One lane's open part (11), a second spine to grade III (7) and rank 1 (2) |
| Modern | I to V | 29 (Chem 26, Arc 23) | 40 | One lane's open part and a second spine to grade IV, or two spines to grade V with ranks 1 and 2 and 11 points of tiers |
| Future | I to VI | 42 (Chem 39, Arc 36) | 60 | The table above |

So the choice bites in every age, not only at the end: in the Industrial Age two lanes with all their open
nodes would cost 11 + 13 + 2 = 26.

### 3.3 Levels, gold and overdrive

Level n costs 50 x 1.08^(n-1) gold.

| Level | 1 | 5 | 10 | 20 | 21 | 30 | 40 | 41 | 50 | 60 | 61 | 80 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Gold | 50 | 68 | 100 | 216 | 233 | 466 | 1,006 | 1,086 | 2,171 | 4,688 | 5,063 | 21,850 |

| Levels | 1 to 20 | 21 to 40 | 41 to 60 | 61 to 80 (overdrive) |
|---|---|---|---|---|
| Gold together | 2,288 | 10,665 | 49,708 | 231,686 |

How the curve was fitted, so that it can be refitted:

- **Growth.** The 20 levels of an age should cost as many times the 20 before as the run's gold grows from one
  age to the next. Today's gold curve earns 24,500 gold by wave 30, 158,000 by wave 60, 564,000 by wave 90 and
  1,970,000 by wave 120: 4 to 5.5 times per 30 waves. 1.08^20 is 4.7.
- **Base.** About ten machines should be able to keep to the cap of each age. With 50 gold for level 1 the gold
  of the run pays for 10.7 machines at level 20 by wave 30, 12.2 at level 40 by wave 60 and 13.3 at level 60 by
  wave 100.
- This fit assumes **ages of 30 waves** (as `WORLD.md` keeps them). Section 3.5 gives the fits for other plans.

**Overdrive (contract rule 6).** The price curve simply goes on. A machine at the Industrial cap pays 233 gold
for level 21 and gets 5% damage; when the Modern Age begins, level 21 is a normal level and its point is there.
Above level 60, overdrive is all there is: level 61 costs 5,063, and the 20 levels from 61 to 80 cost 231,686
for 2.65 times the damage.

Is 5% worth buying? Three checks:

- The level before the cap cost the same gold for the same 5% plus a point. An overdrive level is plainly worse
  than a real level and plainly not nothing.
- Below the last cap no gold is lost: every overdrive level is a point paid in advance. So there is no reason to
  sit on gold before an age change.
- In the last age power grows with the gold put in to the power of 0.63: doubling a machine's damage takes 14
  levels, which cost twice what the machine has cost so far. That is slower than a fresh machine (which is why
  placing gets dearer, section 7.2) and it never stops.

### 3.4 What a level and a grade are worth

- **A level:** x1.05 damage for every weapon on the machine and x1.05 gold per Salvage payout. Twenty levels are
  x2.65, sixty x18.7. The five track upgrades of an age in the old game gave about x2.0 to x2.2; a level is
  set a little higher so that overdrive is felt.
- A level never raises a Command's boost or a Cryo's slow. Those grow by grade only. (Fourth-pass lesson: a
  boost that grows with every purchase outgrew everything.)
- **A core grade:** double damage for that weapon (the old age step; the build plan maps grade g to the power of
  old age g), plus the small things the three upgrade tracks used to give: fire rate, crit, blast, jumps, width,
  slow. Section 4.4 lists every grade.
- **A tier:** what its card says. One tier is meant to add 40 to 80% in its situation.
- **A full machine** at level 60 with one full lane: x18.7 from levels, x32 from grades, and three paths that
  multiply each other. That is far beyond any old tower (which had five tiers at most). See risk 1.

### 3.5 Other age plans

The tree works with any number of ages: only `gradeAge` and `levelCapByWorldAge` change. Rule of thumb for the
caps: 1.4 to 2 times what one lane offers in the open columns, in equal steps so that one price curve fits, the
last cap always 60.

| Plan | gradeAge | Caps | One lane offers | Level curve that fits today's gold | Machines that can be at the cap |
|---|---|---|---|---|---|
| Shipped: three ages of 30 waves | 0, 0, 0, 1, 1, 2 | 20, 40, 60 | 11, 29, 42 | 50 gold, x1.08 | 10.7, 12.2, 13.3 at waves 30, 60, 100 |
| Three ages of 60 waves (build plan), same columns | 0, 0, 0, 1, 1, 2 | 20, 40, 60 | 11, 29, 42 | about 100 gold, x1.15 | 15, 11, 10 at waves 60, 120, 180 |
| Three ages, two columns each | 0, 0, 1, 1, 2, 2 | 12, 32, 60 | 6, 20, 42 | none fits well: 12 levels are too few for a whole first age | - |
| Five ages of 30 waves (`WORLD.md`, later) | 0, 0, 1, 2, 3, 4 | 12, 24, 36, 48, 60 | 6, 11, 20, 29, 42 | about 85 gold, x1.12 | 12, 16, 14, 12, 11 at waves 30 to 150 |

The fitting rule behind the last two columns: the levels of an age should cost one machine about a tenth to a
twelfth of the gold the run earns in that age. With equal steps between the caps one curve of the form
base x growth^(n-1) can do that; with unequal steps it cannot.

Why the shipped data opens **three** columns in the first age, not two as `VISION.md`, `WORLD.md` and the build
plan assumed:

- With two columns a lane holds 6 points in the Industrial Age (Chem and Arc: 3). A cap of 20 would then force
  three or four lanes onto every machine, or leave points with nothing to buy in the lane the player chose.
- With three columns a lane holds 11. The first age already has specialists, pairs and hybrids.
- The abilities the player named when they asked for abilities (triple shot, piercing) are second tiers. With
  three columns they are in the first age. So are Chem's first tiers.
- The price: the Future Age opens only column VI. That column holds every showpiece, the last grade and the
  rank-3 synergies: 13 points per lane and 4 per pair, enough for 20 new points.

If the first age must have two columns (for the difficulty curve, section 9), use the caps of the third row
and expect a thin first age.

### 3.6 Every number, what it is aimed at, and when to move it

| Number | Value | Aimed at | Move it when |
|---|---|---|---|
| Point cap | 60 | One full lane plus a side lane to grade V; or two full spines, their synergies and two paths | Specialists beat pairs in the lane harness: 54. Machines feel starved: 66 |
| Install | 1, 3, 5, 7, ... | A second mastery costs as much as a grade IV; all eight are impossible | Two weapons on one tile still beat one deeper weapon per point: 1, 4, 7, 10. Hybrids never appear: 1, 2, 4, 6 |
| Core grades II to VI | 2, 2, 3, 3, 4 | A grade costs about what two tiers of its column cost | Grades are bought before everything else in every build (they will be; it becomes a problem only if tiers are skipped): raise IV to VI by 1 |
| Tier by column | 1, 1, 2, 2, 3 | A path is 9; three showpieces are 9 | A full lane measures above about 40 times a bare weapon of the same grade and level: 1, 2, 2, 3, 4 |
| Synergy ranks | 2, 3, 4 | A pair's set costs one path | A rank 3 is skipped by pair builds: 2, 3, 3 |
| gradeAge, caps | 0,0,0,1,1,2 and 20, 40, 60 | Section 3.5 | The age plan changes |
| Level gold | 50, x1.08 | Section 3.3 | The gold curve, the age length or the wanted number of machines changes |
| Level power | 5% | Twenty levels a little above the old five upgrades; overdrive worth buying | Levels alone carry a build: 4%. Overdrive is ignored by the bots: 6% |
| Grade power | x2 damage | The old age step, so the harness calibration per grade carries over | The first levels of a new age double a machine too cheaply (risk 12): x1.7 and level power 6% |
| Placing | x1.5 per machine on the board | About 8, 13 and 16 machines at waves 30, 60 and 90 | Section 7.2 |
| Command boost | 10% damage and 4% fire rate per grade (none of the rate at grade I) | Grade I is a taste; a full spine is worth a dedicated machine | A grade-I Command is on every machine: 6% per grade |
| Salvage payout | 4 gold every 5 s at grade I, x1.6 per grade, x1.05 per level | A rig bought as a machine's first node pays for itself in about five waves; kept at the age's grade it earns about a twentieth of a wave's kill gold | Rig-first openings win every run: 3 gold. Nobody builds one: 6 |

---

## 4. The theme

### 4.1 The machine

One learning war machine. It starts as a bare frame with a mind and nothing else. Everything it can do is
bolted on: every mastery is an **augment** you can see on it, and every node is a part of that augment.
In the data it is simply called **Machine** (the player's word, and what `WORLD.md` recommends). A machine
is named after its build: a saved build's name ("Whiteout"), or its two strongest lanes ("Arc-Cryo").

### 4.2 The frame in each age

| World age | Frame | What it is made of |
|---|---|---|
| Industrial | Steam frame | Riveted iron plate, a boiler, pistons, a punch-card mind |
| Modern | Servo frame | Welded steel, a diesel generator, servos, a transistor mind |
| Future | Neural frame | Ceramic shell, a sealed power cell, a neural mind |

Every machine on the board changes frame when the world does. Its augments keep their place and change style
with it.

### 4.3 The eight masteries as augments

| Lane | Was | The augment | Industrial, Modern, Future look | What it does |
|---|---|---|---|---|
| **Salvage** | Treasury | A salvage rig | Scrap press with a claw crane; sorting line with a magnet; matter forge | Pays gold on a timer; its tiers make the lane pay, fire scrap, or build Prototypes |
| **Command** | Rally | A command uplink | Signal mast with a telegraph key; radar dish; uplink spire | Weapons near it hit harder and fire faster; its tiers set a beat, crown one machine, or widen the net |
| **Gun** | Shooter | A gun arm | Belt-fed multi-barrel gun; servo-mounted machine gun; pulse emitter | Fast shots at one enemy |
| **Arc** | Storm | An arc projector | A spark gap between two brass horns in a wire cage; arc projector cabinet; storm lattice | Lightning that jumps from enemy to enemy |
| **Cryo** | Snare | A cryo unit | Brine chiller with frosted pipes and vents; cryo sprayer; stasis emitter | Cold pulses slow everything near the machine |
| **Chem** | Plague | A chem sprayer | Copper still and pressure tank; toxin sprayer; nanite hive | Toxic pools that poison whatever walks through |
| **Mortar** | Bombard | A mortar | Short iron tube; autoloading howitzer; nova launcher | Shells that blast everything where they land |
| **Lance** | Marksman | A long lance | Long rifled barrel on a recoil sled; gas-operated long gun; rail lance | One slow, heavy shot through everything on its line |

The Arc is never a coil with a ball on top and is never called by that inventor's name (the player's ban).

### 4.4 The core grades

Grades I to III are steam-age parts, IV and V modern ones, VI is the future part: the names follow the age that
opens them.

| Lane | I | II | III | IV | V | VI |
|---|---|---|---|---|---|---|
| **Salvage** | Scrap Press | Smelter | Sorting Line | Foundry Line | Refinery | Matter Forge |
| **Command** | Signal Mast | Telegraph Key | Field Radio | Radar Dish | Data Link | Uplink Spire |
| **Gun** | Gun Arm | Belt Feed | Rifled Barrels | Servo Mount | Smart Sight | Pulse Core |
| **Arc** | Spark Gap | Capacitor Jars | Carbon Rods | Arc Projector | Plasma Channel | Storm Lattice |
| **Cryo** | Brine Chiller | Frost Vents | Ammonia Pump | Compressor | Nitrogen Feed | Stasis Core |
| **Chem** | Chem Sprayer | Pressure Tank | Acid Still | Metering Pump | Aerosol Head | Nanite Hive |
| **Mortar** | Mortar Tube | Heavy Tube | Breech Loader | Autoloader | Shaped Charge | Nova Shell |
| **Lance** | Lance Barrel | Wide Bore | Recoil Sled | Gas Breech | Sabot Round | Rail Lance |

What the grades add (the three upgrade tracks of the old towers are folded into them):

| Lane | Grade I | Every further grade | And, at the grades named |
|---|---|---|---|
| Salvage | Pays 4 gold every 5 s | Payouts 60% bigger | III and V: every kill on the board pays 5%, then 10% more (the strongest rig counts). IV and VI: payouts come 10%, then 20% sooner |
| Command | Weapons within 1.8 tiles deal 10% more | Boost +10% damage and +4% fire rate (60% and 20% at VI) | III, V, VI: reach 2, 2.2, 2.4 tiles |
| Gun | 28 damage, 4 shots a second, range 2.4 | Double damage | II, IV, VI: fires 15% faster. III, V, VI: 10% more crit chance |
| Arc | 120 damage, 1.2 strikes a second, range 2.3, one jump | Double damage, one more jump | VI: two more jumps (7 in all) |
| Cryo | Pulses slow by 30% within 1.8 tiles | Double pulse damage, slow +6 points (60% at VI) | - |
| Chem | Pools of 80 poison a second, range 2.6 | Double poison | II, IV: pools 10% wider. III, V: throws 15% faster. VI: pools 15% wider |
| Mortar | 24 damage, blast 0.95 tiles, range 3 | Double damage | II, V: blast 10% wider. III, IV: fires 15% faster. VI: blast 15% wider |
| Lance | 70 damage, one shot every 2.5 s, range 5 | Double damage | II, V: shot 10% wider. III, IV, VI: fires 15% faster |

The base numbers are today's tower values. The Gun's and the Lance's steps were a little above x2 in the last
balance pass (2.15 and 2.3); whether they stay is the balance modeller's call.

### 4.5 Naming principles and the renames

1. A name is a part, a round or a machine function: Belt Feed, Heat Sink, Sync Fire. Never a person, a rank, a
   job or anything from before steam.
2. One to three words, plain, readable at phone size. Lane titles are one short word because eight lanes share
   390 pixels.
3. The status words stay as they are in every age: Slowed, Frozen, Poisoned, Burning, Exposed, Cracked, Shoved,
   Gilded, Charged.
4. Card lines say "weapon" where each installed weapon is meant and "machine" where the whole machine is.
5. Names that already fit are kept. Of 24 paths and 111 tiers, 12 paths and 29 tiers are touched (`rules.text`).

Paths:

| Lane | Old path | New name | New identity line |
|---|---|---|---|
| Salvage | Toll | Reclaim | The lane pays: kills, big enemies and gold dust near it pay more. |
| Salvage | Mercenaries | Ordnance | Gold that fights: payouts are fired as volleys that strike the swarm. |
| Salvage | Patron | Reinvest | The long game: cheaper levels nearby, wave harvests, XP and Prototypes. |
| Command | Drums | Cadence | (kept) |
| Command | Banner | Prime | One prime machine: pours everything into it and hunts bosses. |
| Command | Signal | (kept) | Reach and network: wider boosts, longer range, linked uplinks. |
| Arc | Static | (kept) | The hum: a constant arc that charges enemies for every other weapon. |
| Chem | Corrosion | (kept) | The melt: strips armour, grows on bosses, and wraps the machine in fog. |
| Mortar | Siege | Fire Support | (kept) |
| Lance | Lance | Sightline | (kept) |
| Lance | Executioner | Breaker | (kept) |
| Lance | Painter | (kept) | Support lance: paints enemies for every weapon, from anywhere on the map. |

Tiers:

| Lane | Old tier | New name | New card line |
|---|---|---|---|
| Salvage | Toll Booth | Scrap Magnet | (kept) |
| Salvage | Shakedown | Strip for Parts | (kept) |
| Salvage | Lucky Strike | Mother Lode | (kept) |
| Salvage | Hired Guns | Scrap Volley | Half of each payout is fired as a volley at the front of the swarm. |
| Salvage | Bounty Hunters | Seeker Rounds | (kept) |
| Salvage | Siege Crew | Blast Rounds | (kept) |
| Salvage | Paymaster | Spare Parts | Each payout sends spare parts round: weapons near it fire 20% faster. |
| Salvage | Private Army | Arsenal | The whole payout becomes ammunition: triple the volley, no gold kept. |
| Salvage | Sponsor | Parts Depot | Levels for the machines around it cost 25% less. |
| Salvage | Tuition | Training Data | (kept) |
| Salvage | Wonder | Prototype | Stops paying gold to build a Prototype; each one gives a free epic perk. |
| Command | Volley Call | Sync Fire | Every 4 s (sooner at higher grades), every weapon it boosts fires a free shot. |
| Command | Shock Ring | (kept) | Each beat also sends out a ring that hits for half its weapons' average. |
| Command | Crescendo | (kept) | While its weapons keep firing, boost and beat climb to x1.5 over 8 s. |
| Command | Grand Volley | (kept) | Every 4th beat, every weapon it boosts fires 3 free shots in 1 s. |
| Command | Champion | Prime Unit | All its boost goes to one machine: x2 as strong there. |
| Command | Mentor | Jump Start | Weapons it boosts get +50% more boost for each grade they are behind it. |
| Command | Ascend | (kept) | Its prime machine fights one grade ahead: double power and a white halo. |
| Command | Lookout | Shared Sensors | Weapons it boosts see 0.8 tiles farther. |
| Command | Relay | (kept) | Links to uplinks within 3 tiles; their machines get the best boost. |
| Command | Combined Arms | (kept) | Weapons it boosts borrow a trick from each mastery fighting beside them. |
| Command | Call to Arms | Open Channel | Every machine on the board gets half its boost, wherever it stands. |
| Gun | Eagle Eye | Long Barrel | (kept) |
| Arc | Static Charge | (kept) | Its hits Charge enemies: other weapons' hits on them spark arcs. |
| Cryo | Cool Heads | Heat Sink | Weapons on it and next to it fire 20% faster. Adds to Command boosts. |
| Cryo | Shared Chill | (kept) | Weapons within 2.5 tiles carry its cold: their hits slow and expose. |
| Mortar | Sunder | Breaching Charge | (kept) |
| Lance | Heavy Draw | Heavy Slug | (kept) |
| Lance | Heartseeker | Core Seeker | (kept) |

"Champion" had to go for a second reason: the bosses that come every ten waves are called champions.

`rules.text` can change names and card lines only. Seven tiers also need their **rule** read anew in the machine
game. The build plan already has the first four; all seven need their rule text in `abilities.json` rewritten:

| Tier | Old rule | New reading |
|---|---|---|
| Jump Start (Mentor) | More boost per age a tower lags | More boost per core grade the boosted weapon is behind the Command's grade |
| Ascend | One extra age power step | One extra grade step (double damage) |
| Parts Depot (Sponsor) | Age steps 25% cheaper nearby, not for itself | Levels 25% cheaper for machines within 1.8 tiles, never for its own machine. See risk 6: I recommend 10% |
| Prime Unit (Champion) | One champion tower | One prime machine: all its weapons |
| Sync Fire (Volley Call) | Beat of 4 s, shorter with the Tempo track | Beat of 4 s divided by 1 + the Command's fire-rate boost (3.3 s at grade VI) |
| Combined Arms | A trick from each family among the boosted towers | A trick from each mastery among the boosted weapons, its own machine's included |
| Heat Sink (Cool Heads) | Every tower but a Snare | Every weapon but a Cryo |

The other rule texts still say tower, Rally, Snare and so on. They need one pass over `abilities.json` once the
names are approved.

---

## 5. How several masteries on one machine fight together

The build plan's variant (A) is the design: every installed mastery is a module of its own, and a module is
today's tower of that family standing on the machine's tile.

- **Cooldowns.** Each weapon has its own. Weapons never wait for each other.
- **Range.** Each weapon keeps its own range, measured from the same tile: Gun 2.4, Arc 2.3, Cryo 1.8, Chem 2.6,
  Mortar 3, Lance 5, Command 1.8. The machine shows one thin ring per weapon in the lane's colour. A tier that
  changes range changes its own weapon only (Spray shortens the gun, not the mortar).
- **The hybrid's tax** is its tile. A Spray gun wants a bend, a Lance a long straight, a Chem the entrance.
  One machine stands in one place.
- **Targeting.** One control on the machine sets all its weapons (First, Strong, Last, Thickest). In the module
  list a weapon can be given its own mode. Weapons with their own aim keep it: Core Seeker shoots the boss
  first, Line Up picks its line, Patient Zero infects the newest enemy, Skyfall finds the biggest crowd.
- **The level bonus** is the same for every weapon on the machine and for its Salvage payouts.
- **Boosts** land on weapons. A boosted machine has every weapon boosted; the strongest boost wins on each, as today.
  On a beat, every boosted weapon fires its free shot.
- **Statuses** are shared by the whole board, as today. That is why tiers of lanes that are not neighbours still
  help each other (a Lance with Catalyst sets off a Chem's poison on any machine). Synergy nodes are the extra
  layer that only neighbours have.
- **Limits** stay per weapon: 48 hits per shot, 8 targets per gun shot, the shared shove budget, the freeze gate.
  Pools (32), carriers (24) and scars (24) stay limits for the whole board.
- **The main mastery** is the lane with the most points (first installed if equal). It gives the machine its
  colour and its biggest module (`WORLD.md`, section 4) and it is what the recommended next node follows.

### Decision (a): a machine's own support works on its own weapons. Yes.

A Command boosts the weapons on its own machine. Heat Sink, Shared Chill, Spare Parts, Shared Sensors and
Scrap Magnet reach its own weapons and kills too. Reasons:

- It is the simple rule (distance 0 is inside the range) and the one players expect.
- A self-supporting machine is a build the tree should allow, and the cap pays for it: a Command spine as a
  second lane costs 17 points for +60% damage and +20% fire rate. The same 17 points in the weapon's own lane buy
  nearly two full paths, which are worth more to that weapon. Self-support is the better buy only when
  neighbours share it. That keeps the Command a cluster's system.
- It does not make a 3-point Command a must-have: grade I gives 10%, and only the strongest boost counts, so a
  cluster with one good Command gains nothing from small ones.

One exception: **Parts Depot** never makes its own machine's levels cheaper (as the old rule said "not the
Treasury itself"). Otherwise every machine would carry one.

Prime Unit may pick its own machine. A machine that crowns itself with a full Command lane (15 + 2) and the
Prime path (9) spends 26 points and boosts nobody else: +120% damage, +40% fire rate and Ascend's double power
on its own weapons, about x6. A full weapon path is worth about as much, so it is a build, not an exploit. The
boost caps (x10, x25 for a prime machine) hold. The build plan's experiment R5 should confirm it.

### Decision (b): going wide costs points. 1, 3, 5, 7.

A new weapon at grade I is a whole weapon, so with a flat price of 1 the best first eight points were eight
installs, and every machine started as the same eight-gun heap. With the rising price:

- A second weapon costs 3 points for one grade-I weapon. The same 3 points in the first lane buy grade II (double
  damage, 2 points) and a tier. So a second lane is never bought for raw damage. It is bought for what the
  first lane cannot do: a status, a synergy, reach, gold.
- Depth multiplies (x2 per grade, tiers on top), width adds. Three spines to grade IV cost 30 points for three
  weapons at x8; one spine to grade VI costs 15 for one weapon at x32.
- Gold works the same way. A machine's points get dearer as it levels, so 60 points on one machine cost 62,700
  gold, and 20 points each on three machines cost 6,900 plus placing. Stacking weapons on one tile is the dear
  way to get them; it pays through synergies and through the few best tiles of the board.
- No lump of gold is charged for a mastery (fourth-pass lesson 7). The price is points only.

### Decision (c): Static Charge counts the machine's other weapons. Yes.

"Other weapons' hits on Charged enemies spark arcs" includes the other weapons on the same machine. A Gun and
Arc machine with Static Charge sparks by itself. That is a tier doing what the pair is for, and it is limited by
its own budget (10 arcs a second per Arc, each for half the hit). The Gun + Arc synergies are built to add to it,
not to repeat it: Live Rounds lets the gun set Charged itself, Charge Feed stores hits for the next strike,
Dynamo Barrel fires whole chains.

### What Salvage means on a machine

A rig is a system, not a weapon. It pays on its timer wherever the machine stands. Its Reclaim tiers make the
lane near the machine pay, so they want a tile by the lane; its Ordnance tiers turn payouts into volleys at the
front of the swarm; its Reinvest tiers turn them into cheaper levels nearby, XP or Prototypes. A machine can be
a gun with a small rig, or a rig with nothing else. A rig left at grade I earns less and less of the run's gold;
it has to be kept up like a weapon.

### What Command means on a machine

An uplink is a system too. It has no shot of its own (the Shock Ring tier gives it a ring). It boosts every
weapon in reach, its own included, and only the strongest boost counts on a weapon. A machine with nothing but
Salvage and Command is a good machine (the preset "The Depot"): it is the cluster's paymaster and conductor.

---

## 6. The 21 synergies

Rank 1 sits in column II (Industrial), rank 2 in column IV (Modern), rank 3 in column VI (Future). Every synergy
is between the two masteries **on the same machine** and works with their base weapons alone: none needs a tier,
and none depends on anything outside its two lanes. Full rules and numbers are in `synergies.ts`.

| Pair | Rank, column | Name | Card line | Hook row (build plan, section 4) |
|---|---|---|---|---|
| **Salvage + Command** | 1, II | Salvage Orders | Enemies killed by a weapon it boosts pay 15% more gold. | kill and death |
|  | 2, IV | Claim Tag | Tags the toughest enemy in reach. If it dies tagged, the rig pays out at once. | timer + economy |
|  | 3, VI | Windfall | Every 20 s, a 5 s Windfall: weapons it boosts fire twice as fast, kills pay double. | timer + economy |
| **Command + Gun** | 1, II | Tracer Rounds | Its gun lights up what it shoots at: that enemy is Exposed +10% for 2 s. | on-hit status |
|  | 2, IV | Line of Sight | Its Command reaches every machine its gun can reach. | stats |
|  | 3, VI | Fire Order | Every 20th shot of its gun calls a volley: every weapon it boosts fires a free shot. | counter |
| **Gun + Arc** | 1, II | Live Rounds | Its gun's hits Charge enemies: lightning jumps to them from 1.5x as far. | on-hit status |
|  | 2, IV | Charge Feed | Each gun hit on a Charged enemy adds 4% to its next lightning strike, up to +120%. | on-hit status |
|  | 3, VI | Dynamo Barrel | Every 12th shot of its gun throws a free lightning chain from the enemy it hits. | **cross-module trigger** |
| **Arc + Cryo** | 1, II | Rime Charge | Its cold pulses also Charge the enemies they slow, so lightning finds them. | on-hit status |
|  | 2, IV | Cold Snap | Its lightning freezes the first enemy it strikes if that enemy is Slowed. | on-hit status |
|  | 3, VI | Superconductor | Lightning jumps to Slowed enemies for free: one bolt runs through the whole cold field. | **inside fire code** |
| **Cryo + Chem** | 1, II | Slush | Its pools are cold: enemies in them are Slowed by half its Cryo's slow. | zone and landing |
|  | 2, IV | Shock Dose | Each cold pulse makes Poisoned enemies in it take 1 s of their poison at once. | on-hit status |
|  | 3, VI | Black Ice | Every 6 s its pools flash-freeze everything standing in them. | timer + zone |
| **Chem + Mortar** | 1, II | Dirty Shells | Its shells splash chem: enemies they hit are Poisoned at 30% strength for 3 s. | on-hit status |
|  | 2, IV | Flashpoint | A shell landing in one of its pools sets it off: 2 s of poison at once, then fire. | zone and landing |
|  | 3, VI | Toxic Cascade | Poisoned enemies killed by its shells burst, hurting and poisoning all around them. | kill and death |
| **Mortar + Lance** | 1, II | Ranging Shot | Enemies its lance hits take 25% more from its shells for 4 s. | on-hit status |
|  | 2, IV | Fire Mission | Its mortar can fire as far as its lance can aim. | stats |
|  | 3, VI | Line Barrage | Every 3rd lance shot calls a shell onto each of the first 4 enemies it hit. | **cross-module trigger** |

**Hook rows.** 18 of the 21 use the free rows of the build plan's table (statuses, counters, timers, kills,
payouts, zones, stats). Superconductor changes the Arc's chain loop (one new stat read by `storm.ts`, the plan's
own example). Dynamo Barrel and Line Barrage need the one new hook, a weapon firing because its sibling fired.
Ranging Shot needs one private mark on an enemy; if that is unwanted it can use Exposed +15% instead and lose
nothing but its stacking with Paint.

**What each rank is for.** Rank 1 is a taste and costs 2 points: one weapon sets a status the other one likes.
Rank 2 changes how the pair plays: the Mortar borrows the Lance's range, the Arc starts freezing, the rig pays
for kills of tagged enemies. Rank 3 is the showpiece and needs both spines complete: it makes the pair one
weapon (a gun that throws lightning, pools that freeze, a lance that calls shells).

**Rules every synergy keeps.** Freezes go through the one freeze gate (1.5 s frozen, then 1.5 s immune, never
bosses, off at the live cap), so nothing is held still for ever. No synergy moves an enemy at all. Every
percent-of-health effect is capped at three times the weapon's own hit. Every "free shot" and "at once" effect
has a rate limit written in its rule.

---

## 7. How the rest of the game changes

### 7.1 Building and levelling on a phone

The danger is plain: 16 machines with 60 levels each are a thousand purchases. The answer is that a purchase is
one tap and a build is decided once.

- **A build is an ordered list of nodes** (the format of `PRESET_BUILDS`). What a machine has bought, in order,
  is its build. "Save as build" gives it a name. The eight example builds are in the list from the first run.
- **Placing.** Tap a free tile. A sheet offers three buttons: the build you used last, "Choose a build", and
  "Empty". One tap places the machine and buys the build's first node.
- **Levelling.** The machine's panel has one big button: "Level up, 233 gold". It buys the level and, at once,
  the next node of the machine's build. The button says what is coming: "Level 24: Cold Snap", or "Level 24:
  saving for Storm Lattice, 2 of 4". Beside it: "x5" and "Max".
- **Following is forgiving.** If the next node of the list cannot be bought yet (its age has not come, or the
  points are short for now), the machine takes the next one in the list that can. Nothing stalls. (The shared
  model's `nextNode` already works this way.)
- **Copying.** "Copy build" in the panel, then tap another machine: this machine follows that machine's list from
  now on. Nodes it already owns are skipped. If it owns nodes the other build does not have, it keeps them unless
  the player chooses "Rebuild" (section 7.6).
- **Recommended next node.** A machine that follows no list, or has reached its end, shows one suggestion with a
  reason in one line. The rule: (1) the next core grade of its main lane if that column is open; (2) else the
  next tier of the path it has the most tiers in; (3) else a synergy whose two core nodes it owns; (4) else the
  cheapest node it can buy in its main lane. One tap takes it.
- **Level all.** A button in the HUD when two or more machines can afford a level. One tap is one round: every
  machine buys one level, cheapest first, until the gold runs out. In the late game a wave is two or three taps.
- **The tree screen** is for looking and for deciding. Tapping a node there buys it, or shows the route to it and
  what the route costs ("4 nodes, 9 points").
- **Age change.** A banner says what opened ("Modern Age: grades IV and V, 40 points"). Overdrive levels turn
  into points, and one button spends them along every machine's build.
- **Unspent points** show as a small badge on the machine, nowhere else. Nothing nags.

### 7.2 How many machines, and is a limit needed?

88 building tiles are far more than a phone player should manage. Recommendation: **no fixed limit, a rising
price**, and a safety ceiling of 32 machines.

- Placing a machine costs 50 gold x 1.5 for every machine already on the board: 50, 75, 113, 169, 253, 380,
  570, 854 for the first eight; 1,922 for the tenth; 6,487 for the thirteenth; 21,895 for the sixteenth.
  (The constant exists: `COPY_COST_GROWTH`, today 1.2 per tower of the same type.)
- If about a tenth of the run's gold goes into placing, that gives about 8 machines by wave 30, 13 by wave 60,
  16 by wave 90, 19 by wave 120 and 22 by wave 150.
- Why not a fixed limit: with a limit and every machine at its cap, the only thing left to buy is overdrive, and
  the choice of tiles turns into a puzzle. A price keeps "one more machine" on offer for ever (pillar 1) and
  still makes each one count.
- Why the price must rise this fast: points are cheapest on young machines (20 points for 2,288 gold on a new
  one, 49,708 for the last 20 on an old one). Without a steep placing price, forty shallow machines beat ten deep
  ones and the tree stops mattering.
- Performance is no concern at these counts: 32 machines with four weapons each are 128 modules; the build plan
  measured 352.

### 7.3 What replaces what

| Today | In the machine game |
|---|---|
| Eight towers in the tray, unlocked by tech level | One machine. All eight masteries are open from wave 1 |
| Three upgrade tracks per tower | The level (5% per level) and the small extras of each core grade (section 4.4) |
| "Five upgrades, then Advance" | Gone. Every level gives power and a point; grades open with the world age |
| The Advance and its price, the surcharge for running ahead | Core grades, bought with points. A machine cannot run ahead of the world: columns are gated by age |
| Overtime upgrades | Overdrive levels (rule 9): same price curve, no surcharge, and they become points at the next age |
| Ability picks at each age step, the pick sheet | Tier nodes, bought with points whenever the player likes. A refund replaces "change the last pick" |
| A lump price for late families and their skipped ages | Gone. A mastery costs points, never a lump of gold |
| A higher price per copy of the same tower | The rising price for placing a machine (section 7.2) |
| Selling, moving, swapping | Unchanged, per machine (section 7.6) |

### 7.4 Perks

Perks stay. They are the layer that makes the **whole board** stronger, and the tree is the layer that makes
one machine different.

- XP, levels of the player and "pick one of three" stay as they are.
- The eight family perks become mastery perks: they need any machine that runs the mastery and apply to that
  weapon on every machine (Twin-Link to every Gun, Arc Storm to every Arc).
- Tech level and tech epics go, since nothing is unlocked by tech any more. Epic perks come from the rarity
  roll and from Prototypes, as today.
- Training Data and Prototype (the old Tuition and Wonder) keep working unchanged.
- Fire Sale ("everything costs 7% less") covers levels and placing.
- **No perk gives points, raises the cap or opens a column.** The cap is the game's main decision; a perk that
  breaks it would be the only perk worth taking. (Open question 4.)

### 7.5 Permanent upgrades between runs

They stay, with two renames and one new one.

| Today | In the machine game |
|---|---|
| Overdrive (x1.08 damage per level) | Stays. Renamed **Tuning**, because overdrive now names the levels past the cap |
| Heirloom (age steps 4% cheaper per level) | **Levels cost 4% less** per level (12 levels: 39% less) |
| Salvage (more gold from kills) | Stays. Renamed **Scrap Value**, because Salvage is now a lane |
| Head Start, Fast Learner, Hull Plating, Precision | Unchanged |
| New: **Factory Fresh** | A new machine is placed one level higher per level of it (up to 5): a faster start and fewer taps |

Permanent upgrades never give points, raise the cap or open columns early, for the same reason as perks.
The old pacing aim (each run a little further, a new age as the reward for several runs) needs an age worth
reaching late; with three ages of 30 waves a first run already reaches the Future Age. That is `WORLD.md`'s
question, not the tree's.

### 7.6 Respec, selling, moving

- **Undo.** A node bought in the last five seconds can be taken back at once. A slip of the thumb costs nothing.
- **Refund.** Any node that nothing else needs can be refunded at any time, for free. The machine then stands
  still for 2 seconds per refunded node, 10 seconds at most. That is enough to stop swapping builds for every
  wave and not enough to punish trying things.
- **Rebuild.** One button changes a machine to a saved build: it refunds what does not fit, buys what does, and
  the machine stands still for 10 seconds.
- **Selling** gives back 70% of the gold spent on the machine, as today, and makes the next placing cheaper again.
- **Moving and swapping** stay as built in the fourth pass (10% of the machine's price, a 2 second pause). They
  matter more now: a Chem machine belongs at the entrance and a hybrid wants the best bend.

### 7.7 Enemies and the first waves

Who the enemy is, is `WORLD.md`'s subject (the Column). What the tree needs from that side:

- The nine enemy kinds, the nine statuses and the limits stay exactly as they are. Every tier and every synergy
  is written against them.
- **All eight masteries are open at wave 1.** The old early game was fitted to four starting towers with no area
  damage to speak of. A first machine can now open with a Mortar, a Chem or an Arc. The early health bands and
  the test "standing still loses by wave 13" must be measured again with one machine at level 5.
- **Grades come cheaply early.** A machine reaches grade III (four times the damage) with its fifth point, and the
  starting gold buys five levels. Either the grade-I weapons start weaker than today's towers or the first ten
  waves start tougher. This is the first thing the balance modeller should look at.
- **An age change is a step for both sides.** Enemies get tougher at once; machines get two new grades and the
  points of their overdrive levels. Expect the first waves of an age to be easy for a player who saved up, and
  put the growth inside the age rather than into the step.
- The Chem lane's words (Patient Zero, Pandemic, Corpse Bloom, Wither) describe living enemies. They fit the
  Column while it has men in it. If later ages are machines only, they can stay as nicknames or be renamed then.

---

## 8. Risks

The strongest degenerate builds I can construct, and what stops each.

| # | Risk | What stops it, or what to do |
|---|---|---|
| 1 | **A full lane multiplies three paths on one weapon.** Old towers had five tiers; a specialist now has fifteen. A Gun with Volley, Hailstorm and Longshot has three targets, four times the fire rate, piercing and Focus Fire at once | It costs 42 of 60 points. The caps per shot hold (48 hits, 8 targets). Measure every full lane against a bare weapon of the same grade and level; if one is above about 40 times, raise the tier prices of columns V and VI before touching the tiers |
| 2 | **Known pairs of tiers that multiply inside a lane:** Thunderclap with Arc Welder, Heavy Payload into bomblets, Twin Salvo and Skyfall, Rapid Pulse with Wide Field, Spray with Long Barrel | Each was accepted when a tower had five picks. All are now reachable together. They are the first suspects when risk 1 measures high |
| 3 | **A machine that crowns itself** (full Command lane, Prime path, its own weapons) | 26 points for about x6, nothing for neighbours; the boost cap of x25 holds. Experiment R5 of the build plan |
| 4 | **Free shots from slow, heavy weapons.** Sync Fire, Grand Volley and Fire Order give a whole shot to a Thunderclap Arc, a Heavy Slug Lance or a Heavy Payload Mortar | Old behaviour, now more common. Fire Order has a gap of 3 s. If it measures too high: a free shot from a weapon that trades fire rate for damage deals its damage without that multiplier |
| 5 | **Dynamo Barrel with Thunderclap** (free chains at four times the damage) | Written into the rule: a free chain deals the Arc's normal damage |
| 6 | **Parts Depot in every cluster.** 25% off all levels of eight neighbours is the best gold in the game | It never works on its own machine and the strongest one wins. I still recommend 10% (`price_mul` 0.9 in `abilities.json`; not my file) |
| 7 | **A rig as every machine's first node, or rigs everywhere** | A rig-first machine gets its weapon three levels later (install 3). A grade-I rig earns almost nothing an age later; kill-gold bonuses do not add up across rigs (the strongest counts) |
| 8 | **The poison pump:** Shock Dose with Rapid Pulse and Build-up | Shock Dose is limited to 2 doses a second on one enemy |
| 9 | **Freeze chains:** Flash Freeze, Standstill, Cold Snap and Black Ice on one board | All four go through the one freeze gate: an enemy is frozen at most half the time, bosses never, nothing at the live cap |
| 10 | **Fast fire stacking:** Heat Sink, Spare Parts, a Command and Windfall on the same weapons | The existing cap on boosted fire rate (+200%) |
| 11 | **The total power of one tile.** The best bend holds a four-weapon machine with a rig and a prime boost | Bounded by 60 points, the install prices and the caps. Intended up to a point: the best tiles should hold the monsters. What must stay true is that tile 20 is still worth building on: cheap first levels do that |
| 12 | **Lumpy power.** A grade doubles a weapon for 2 to 4 points, so the first six points of a new age are worth x4 | Costs rise with the grade. If the harness shows a cliff after each age change: grade step x1.7 and level power 6% |
| 13 | **Many shallow machines** instead of deep ones | The placing price (section 7.2) |
| 14 | **Line of Sight with Long Barrel** covers 4.3 tiles with a full boost, more than Broadcast gives at 60% | It needs both spines to grade IV and two synergy ranks (23 points). If it replaces the Signal path: cap the reach at 3.6 tiles |
| 15 | **Two columns of nodes nobody buys:** Arc has no tier before the Modern Age, Chem none before grade III | Their grades carry them until then (jumps, pool size). If the bots skip both lanes in the first age, give them a cheaper install in that age, not earlier tiers |

What the balance model must not assume: installed masteries **add up** only without synergies and without the
machine's own support. With them, a pair is worth more than its parts on purpose. The presets to measure first
are Deadline (risk 1), Dynamo (risks 4 and 5), Whiteout (Superconductor's 24 hits) and The Depot (risks 6 and 7).

---

## 9. Where this document stands against the others

| Topic | Other document | This design |
|---|---|---|
| Columns per age | `VISION.md`, `WORLD.md`, build plan: two per age | Three, two, one for the three shipped ages (section 3.5, accepted by the lead). The other plans' caps are in the same table |
| Length of an age | `WORLD.md`: 30 waves. Build plan: 60 waves with two grades each, so that the enemy curve stays untouched | The tree works with both. The level curve is fitted to 30; section 3.5 has the fit for 60. With 60-wave ages I would still open three columns in the first age: two columns leave a lane 6 points for 60 waves. Grade III then comes an era early for the old enemy curve; the cure is the grade step or the early health bands, not a thinner tree |
| More ages after the Future | `WORLD.md`: two more, later | Works: `gradeAge` 0, 0, 1, 2, 3, 4 with caps 12, 24, 36, 48, 60 (equal steps, so one price curve fits; `WORLD.md` guessed 15, 25, 35, 45, 60) |
| The machine's name | `WORLD.md`: "Machine", named by its build | Agreed. `rules.ts` says Machine |
| The machine's one line | `WORLD.md`: "A Kettlewell machine. What it becomes is up to you." | `rules.ts` keeps a line without the place name ("One learning machine. Every augment you bolt on decides what it becomes.") until the owner approves the setting |
| The setting's sentence "bolt on mortars, barbed wire, a scrap press, a signal mast" | `WORLD.md`, section 2 | Mortar, Scrap Press (Salvage grade I) and Signal Mast (Command grade I) match. "Barbed wire" does not: the lane is **Cryo**, because its statuses and its fifteen tiers are about cold (Slowed, Frozen, Flash Freeze, Shatter) and wire cannot freeze. I would keep Cryo and write "a brine chiller" in the sentence |
| A build's default name | `WORLD.md`: "Mortar-Plague Mk 14" | "Mortar-Chem": the lane titles are the new ones |
| Words: Scrap, Insight, Mk | `WORLD.md` proposes them | The data keeps gold, points, level until the owner decides. The Salvage lane already fits "Scrap" |
| Grade power | Build plan: grade g is old age g | Agreed (double damage per grade), with risk 12 named |
| Own support on own weapons, Static Charge on siblings, install price | Build plan's open points | Decided in section 5: yes, yes, 1, 3, 5, 7 |

---

## 10. Open questions for the player

The questions about the ages, the enemy and the interface words are in `WORLD.md`; "several weapons or one" and
the length of an age are in the build plan. These five are the tree's own.

**1. A price or a limit for machines?**
Recommendation: no fixed limit; every machine on the board makes the next one 50% dearer (about 8 machines in
the first age, 13 in the second, 16 to 22 later).
- With a rising price there is always one more machine to buy, and gold never runs out of uses.
- With a fixed limit (say 12) every machine is precious and the board is quieter, but at the cap the only thing
  left to buy is overdrive, and choosing tiles becomes a puzzle.

**2. May a build be changed during a run?**
Recommendation: yes, for free, with a short pause (2 seconds per refunded node, 10 at most).
- Free with a pause: players try things; nobody is locked into a mistake; swapping builds every wave does not pay.
- For gold: builds become commitments and mistakes hurt. That is closer to a puzzle.
- Never: the tree is planned outside the run and followed inside it.

**3. How much should the game level for you?**
Recommendation: one tap per level with the build followed for you, plus "Level all" for a whole round.
- That keeps every level a small event and the late game at two or three taps a wave.
- A switch "level this machine by itself" would remove even those taps, and with them the feeling of spending.
- Choosing every node by hand, always, is the purest tree and far too much tapping with sixteen machines.

**4. Is 60 final?**
Recommendation: yes. Nothing raises a machine's cap: no perk, no permanent upgrade, no late age.
- Then the choice of lanes stays the game's main decision in every run, and a "what the cap forbids" build stays
  forbidden.
- If a rare reward may raise it (an epic perk "+6 points on one machine", or a last age with a cap of 72), long
  runs get one machine that breaks the rule. That is exciting once, and every balance number has to cover it.

**5. Do the eight names work?**
Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance. Recommendation: keep them. They are short enough for
eight lanes on a phone and each says what the augment is.
- The one I would defend hardest is Cryo over "wire" or "snare" (section 9).
- The one most open to taste is Gun (plain) against a prouder word such as Repeater or Autogun.
- If you would rather have the lanes named as skills than as parts (Gunnery, Cryonics, Logistics), every node
  name still fits; only the eight titles change.

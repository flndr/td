# Age of Defense: the mastery tree

The design of the one-machine tower system. Written by the mastery designer on 2026-12-06; this is the third
state of it: after the balance model (`MASTERY_NUMBERS.md`) and after the player's answers (`VISION.md`).
It follows `VISION.md` and the contract in `src/mastery/contract.ts`. The data it describes is in
`src/mastery/data/rules.ts` (rules, numbers, names, example builds) and `src/mastery/data/items.ts` (items).
The combination nodes are written by two other designers (`COMBINATIONS_WEAPONS.md`, `COMBINATIONS_SUPPORT.md`);
`src/mastery/data/synergies.ts` merges their catalogue over this design's first 21 nodes.
Every number is a starting value. Section 3.6 says what each one is aimed at, so it can be moved.

---

## 1. The system in ten lines

1. There is one tower: the Machine. Every machine you place starts the same, at level 1 with one point.
2. Gold buys levels. A level gives one mastery point and makes everything the machine fires 10% stronger.
3. Points buy nodes in the machine's own tree. The tree has eight lanes, one per mastery:
   Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance.
4. A lane's first node bolts that mastery's weapon or system onto the machine. Five more grades make it
   stronger, and three branches of abilities change how it works (all 111 abilities of the old towers).
5. A machine runs **one or two** masteries. Any two can be put together, and every pair has its own
   combination nodes: three per pair, things neither mastery can do alone.
6. A machine never has more than 60 points. Two finished lanes with their combinations cost about 90, one
   finished lane about 40. A pair must choose; a machine with one mastery turns its spare points into Focus.
7. The world age opens the tree's columns (three grades in the Industrial Age, two in the Modern Age, the last
   in the Future Age) and sets how many points a machine can hold: 20, 40, 60.
8. Gold never dead-ends. Past the cap a machine keeps buying levels for power; their points arrive when the
   next age begins.
9. Every machine is a character. Its sheet shows what it does in real numbers, every node shows what it would
   change before it is bought, and the items picked during a run are fitted to machines, up to five each.
10. A machine can follow a saved build, so levelling is one tap. Any node can be refunded when nothing hangs on it.

---

## 2. The rules

Columns of the tree are the grades I to VI (the contract counts them 0 to 5).

1. **Placing.** A machine goes on any free building tile. It arrives at level 1 with 1 point. Placing costs the
   price of level 1, and more for every machine already on the board (section 7.2).
2. **Levels.** Level n costs 100 x 1.17^(n-1) gold. Each level makes every weapon on the machine deal 10% more
   damage and its Salvage rig pay 10% more, compounding. Levels have no end.
3. **Points.** A machine has as many points as it has levels, but never more than the cap of the world age
   (20, 40, 60). Points do not expire.
4. **Core nodes.** Each lane has six, bought in order. Grade I installs the mastery. A grade can be bought once
   the world age of its column has come.
5. **Two masteries at most.** Installing the first costs 1 point, the second 2. A third cannot be installed.
6. **Tier nodes.** Each lane has three paths. A path is a row of tiers, one per column, ending in column VI:
   five-tier paths start in column II, Chem's four-tier paths in column III, Arc's three-tier paths in column IV.
   A tier needs the tier before it and the lane's core node of its own column.
7. **Combination nodes.** Every pair of masteries has three, in columns II, IV and VI. A rank needs both lanes'
   core nodes of its column and the rank below it, so only a machine that runs both lanes can buy it.
8. **Focus.** A machine that runs one mastery gives that mastery its undivided attention: every point it has
   not spent makes its weapon 2% stronger. When a second mastery is installed the attention is divided and
   Focus ends (section 5).
9. **Refunds.** A node can be refunded when nothing the machine owns needs it. Its points come back at once.
10. **Overdrive.** Levels above the age's cap are overdrive levels: the same 10%, the same price curve, no point
    yet. When the next age raises the cap they turn into normal levels and hand over their points. Above level
    60 they stay overdrive for ever.
11. **Items.** A machine has one to five item slots, by its level (section 8).
12. **Costs.**

| Node | Points |
|---|---|
| First core node of a lane (install) | 1 for the first mastery, 2 for the second |
| Core grades II, III, IV, V, VI | 2, 2, 3, 3, 4 |
| Tier, by its column II, III, IV, V, VI | 1, 1, 2, 2, 3 |
| Combination node, rank 1, 2, 3 (columns II, IV, VI) | 1, 2, 3 |

**Lane order** (left to right): Salvage, Command, Gun, Arc, Cryo, Chem, Mortar, Lance.
Internal ids, unchanged: treasury, rally, shooter, storm, snare, plague, bombard, marksman.
Since every pair combines, the order no longer decides which lanes can couple. It is the order of the screen:
the two systems that do not shoot on the left, then the weapons from the shortest reach to the longest. It is
also the order in which a pair's two names are written (Gun + Arc, never Arc + Gun).

---

## 3. The numbers and why

### 3.1 Totals

- 243 nodes when the catalogue is complete: 48 core nodes, 111 tiers, 84 combination nodes (28 pairs).
- A spine (six core nodes): 15 points as a machine's first lane, 16 as its second.
- A path: 9 points (five tiers), 8 (Chem, four tiers), 7 (Arc, three tiers). Every showpiece costs 3.
- A full lane as the first lane: **42** points for Salvage, Command, Gun, Cryo, Mortar and Lance; 39 for Chem; 36 for Arc.
- A pair's three combination nodes: 6.
- What one machine can ever reach, its two lanes and their three combinations: **82 to 91** points.
- The cap is **60**: about two thirds of that. Which two lanes (one pair of 28) is the first choice; which of
  their six paths is the second.

### 3.2 What the cap allows, and what it forbids

Every row but the last two is an example build in `PRESET_BUILDS` (all checked by `tests/mastery.test.ts`).

| Build | What it buys | Points | What it gives up |
|---|---|---|---|
| One mastery (Thousand Rounds, Deadline) | One whole lane: 42 (Deadline skips one tier: 39) | 42 of 60 | A second mastery and every combination. Its 18 to 21 spare points are Focus: +36% to +42% |
| Even pair (Whiteout, Quagmire, Dynamo, Permafrost, Switchboard) | Two full spines (15 + 16), all three combinations (6), 23 points of tiers | 60 | Three or four of its six paths; at most two showpieces |
| Lopsided pair (Four Short) | One whole lane (42), the second lane to grade V (12), ranks 1 and 2 (3), 3 points of tiers | 60 | The rank-3 combination and nearly every tier of the second lane |
| Support pair in the Modern Age (The Depot) | Two spines to grade V (11 + 12), ranks 1 and 2 (3), 14 points of tiers | 40 | Any weapon at all |
| First machine (Signal Gun) | Gun to grade II with three tiers, Command to grade II with one, rank 1 | 12 | - |

What 60 points cannot buy:

- one whole lane and the rank-3 combination with its partner: 42 + 16 + 6 = 64 (the preset "Four Short");
- two whole lanes: 42 + 43 + 6 = 91;
- more than two and a half of a pair's six paths next to both spines.

Per age, with the columns that are open:

| World age | Columns open | One lane offers | Cap | What fits |
|---|---|---|---|---|
| Industrial | I to III | 11 points (Chem 8, Arc 5) | 20 | One lane's open part (11), the second spine to grade III (6), rank 1 (1), 2 tiers. Or one lane alone and 9 points of Focus |
| Modern | I to V | 29 (Chem 26, Arc 23) | 40 | Both spines to grade V (23), ranks 1 and 2 (3), 14 points of tiers. Or one lane alone and 11 points of Focus |
| Future | I to VI | 42 (Chem 39, Arc 36) | 60 | The table above |

So the choice bites in every age: in the Industrial Age the open nodes of a pair cost 11 + 12 + 1 = 24.

### 3.3 Levels, gold and overdrive

Level n costs 100 x 1.17^(n-1) gold.

| Level | 1 | 2 | 5 | 10 | 20 | 21 | 30 | 40 | 41 | 50 | 60 | 61 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Gold | 100 | 117 | 187 | 411 | 1,975 | 2,311 | 9,493 | 45,630 | 53,387 | 219,000 | 1.05 million | 1.23 million |

| Levels | 1 to 20 | 21 to 40 | 41 to 60 | 61 to 80 (overdrive) |
|---|---|---|---|---|
| Gold together | 13,000 | 300,000 | 6.9 million | 160 million |

How the curve was fitted, so that it can be refitted:

- **The clock.** Ages of 60 waves, as the simulation's new world clock has them (Industrial 1 to 60, Modern 61
  to 120, Future from 121). Today's gold curve earns 24,500 gold by wave 30, 158,000 by wave 60, 564,000 by
  wave 90, 1.97 million by wave 120, 7.1 million by wave 150 and 28 million by wave 180.
- **The target** (from the balance pass): a single machine must not reach level 60 before about the middle of
  the last age, even with all the gold of the run. With this curve one machine alone reaches level 20 at about
  wave 25, level 40 at about wave 75 and level 60 at about wave 150: the middle of each age.
- **A board.** Twelve machines can be at level 20 by wave 60; six at level 40 by wave 120; four at level 60
  by wave 180. Late in a run a board is a few finished monsters and their helpers, which is the point.
- **The start.** The first machine and its second level cost 217 of the 320 starting gold; the third level
  comes after wave 1. A price of 400 for level 1, as the balance model proposed with a growth of 1.14, cannot
  be paid at the start at all; that is why this curve starts lower and climbs faster.
- If the starting gold is raised to 360, the first machine starts at level 3 (grade II at once). Recommended.

**Overdrive (contract rule 6).** The price curve simply goes on. A machine at the Industrial cap pays 2,311
gold for level 21 and gets 10% damage; when the Modern Age begins, level 21 is a normal level and its point is
there. Above level 60, overdrive is all there is.

Does worth per gold hold in overdrive? Each overdrive level gives x1.10 power for x1.17 price. Power therefore
grows as the gold spent to the power of 0.61: when the gold put into a machine doubles, its worth per gold
falls by a quarter. That is the same slope as version 0 (5% at x1.08), which the balance model called
sensible; it never rises (that would take 17% a level) and it never collapses.

### 3.4 What a level, a grade and a tier are worth

- **A level:** x1.10 damage for every weapon on the machine and x1.10 gold per Salvage payout. Ten levels are
  x2.6, twenty x6.7, sixty x304. A level never raises a Command's boost or a Cryo's slow.
- **A core grade:** `gradeStepExp` 0.4: the old age step to the power 0.4. That is +32% damage (Gun +36%,
  Lance +40%, Salvage payouts +21%), and nothing else for the weapon lanes. Version 0 had double damage plus
  fire rate, crit or blast, and the balance model measured each grade as a jump of x3 to x5.
- **A level and a grade together** (the purchase that buys a grade) raise a one-weapon machine by x1.45 to
  x1.53. Per 30 waves of the old enemy curve a machine gains about ten levels and one grade: x3.4, where an old
  tower gained about x4.2 from one age step and five upgrades. The rest comes from tiers.
- **A tier:** what its card says. The ability design aimed at 40 to 80% per tier in its situation, and the
  model measures the strong ones there (section 3.7). A tier is allowed to be the moment of a build.
- **A combination node:** priced like a tier of its column. It must be the best point a pair spends there.

### 3.5 Other age plans

The tree works with any number of ages: only `gradeAge` and `levelCapByWorldAge` change. Rule of thumb for the
caps: 1.4 to 2 times what one lane offers in the open columns, in equal steps, the last cap always 60.

| Plan | gradeAge | Caps | One lane offers | Level curve |
|---|---|---|---|---|
| Shipped: three ages of 60 waves | 0, 0, 0, 1, 1, 2 | 20, 40, 60 | 11, 29, 42 | 100 gold, x1.17 |
| Five ages of 30 waves (`WORLD.md`, "maybe later") | 0, 0, 1, 2, 3, 4 | 12, 24, 36, 48, 60 | 6, 11, 20, 29, 42 | the same: level 60 again falls at wave 150 |
| Three ages of 30 waves | 0, 0, 0, 1, 1, 2 | 20, 40, 60 | 11, 29, 42 | about 60 gold, x1.11, and 6% power per level |

The fitting rule: the 60 levels together should cost what the run has earned by the middle of the last age;
the per-level power is then set so that ln(1 + power) / ln(growth) is about 0.6 to 0.7.

Why three columns open in the first age: with two, a lane holds 6 points for the whole Industrial Age (Chem
and Arc: 3), the abilities the player named first (triple shot, piercing) come an age late, and Chem has no
tier at all. With three a lane holds 11.

### 3.6 Every number, what it is aimed at, and when to move it

| Number | Value | Aimed at | Move it when |
|---|---|---|---|
| Point cap | 60 | Two thirds of a pair's tree: both spines, the three combinations and two and a half of six paths | Pairs own everything that matters: 54. Pairs feel starved next to one-mastery machines: 66 |
| Masteries per machine | 2 | The player's ruling | - |
| Install | 1, then 2 | The second mastery is a decision, not a toll: its real price is the spine behind it and the end of Focus | A second mastery is never worth starting in the first age: 1 |
| Core grades II to VI | 2, 2, 3, 3, 4 | A grade costs about what two tiers of its column cost | Grades are skipped: lower IV to VI by 1 |
| Tier by column | 1, 1, 2, 2, 3 | A path is 9; three showpieces are 9 | One finished lane beats every pair by more than x1.5: 1, 1, 2, 3, 4 (the model's proposal; it costs pairs a path, so only then) |
| Combination ranks | 1, 2, 3 | The price of a tier of the same column; always worth buying first | A rank is worth less than a tier of its column in the catalogue's price check: fix the node, not the price |
| Focus | 2% per unspent point | One mastery alone within x1.5 of the same lane in a pair (section 3.7) | One-mastery machines are never built: 3%. They beat pairs: 1% |
| gradeAge, caps | 0,0,0,1,1,2 and 20, 40, 60 | Section 3.5 | The age plan changes |
| Level gold | 100, x1.17 | Section 3.3 | The gold curve, the age length or the starting gold changes |
| Level power | 10% | Power as gold^0.61; a grade bought with it stays near x1.5 | Overdrive is ignored by the bots: 12%. Tier purchases jump too far: 8% |
| Grade power | exponent 0.4 | +32% damage a grade | Grades feel flat: 0.5 (+41%) with level power 8% |
| Grade extras (`grades`) | Arc jumps, Cryo slow, Command boost and reach, Salvage payouts | Section 4.4 | Any time: they are data now |
| Placing | x1.5 per machine on the board | About 11, 17 and 23 machines at waves 60, 120 and 180 | Section 7.2 |
| Command boost | 10% damage and 4% fire rate per grade (no fire rate at grade I) | A full spine nearly doubles what it boosts; grade I is a taste | "Weapon + Command" beats every other pair in the price check: 8% and 3% |
| Salvage payout | 4 gold every 5 s at grade I, +21% per grade, x1.10 per level | A rig as a machine's first node pays for itself in about five waves | Rig-first openings win every run: 3 gold |

### 3.7 The numbers pass: before and after, measured with the balance model

`MASTERY_NUMBERS.md` measured version 0 of this design with the old simulation and found three things: every
core grade was a jump of x3 to x5, going wide lost to deepening almost everywhere, and a machine could afford
level 60 by wave 45. Then the player ruled that a machine runs two masteries at most. This is what changed.

| Number | Version 0 | Now | Why |
|---|---|---|---|
| Core grade | double damage, plus fire rate, crit or blast | +32% damage (`gradeStepExp` 0.4), extras only where they are the lane's own (jumps, slow, boost, payouts) | The grade jumps |
| Level power | 5% | 10% | The levels carry what the grades no longer do |
| Level gold | 50 x 1.08 | 100 x 1.17 | Level 60 at wave 150, not 45 |
| Masteries per machine | any number | two | The player |
| Install | 1, 3, 5, 7 | 1, 2 | With a flatter grade a low second lane is worth having; the dear installs only added to a penalty |
| Combination nodes | 2, 3, 4 points; neighbours only | 1, 2, 3 points; every pair | The player; and they must be a pair's best points |
| One mastery alone | nothing | Focus, 2% per unspent point | A lane costs 42, the cap is 60 |
| Presets | 8, two of them with three lanes | 10, with one or two lanes | - |

**How "now" was measured.** With the modeller's tool reading the new `rules.ts`, in a scratch copy with two
additions it does not have yet (said plainly, as asked): (1) `gradeStepExp`: a module below the grade of the
waves it meets is measured at that grade with the same tiers and then divided by the new step per missing grade
(1.32; Gun 1.36; Lance 1.40), worth taken as proportional to damage, as the tool does for levels; (2) Focus.
The copy is `/tmp/claude-0/s/158573741181/scratchpad/mastery-design/v1/mm.ts`. Combination nodes are still
worth 0 in it, and a Command is still valued by what it adds to one standard old Shooter.

**(a) Jumps along the presets** (a level whose purchase raises the machine by more than x1.5, or lowers it):

| Preset | Version 0: jumps (core grades among them) | Largest | Levels that lose | Now: jumps (core grades) | Largest | Lose |
|---|---|---|---|---|---|---|
| Signal Gun | 3 (2) | x4.9 | 0 | 3 (1) | x2.1 | 0 |
| Deadline | 7 (5) | x5.2 | 2 | 4 (2, both x1.50) | x1.65 | 0 |
| Whiteout | 6 (5) | x2.5 | 1 | 4 (0) | x1.67 | 0 |
| Quagmire | 7 (5) | x4.3 | 2 | 2 (0) | x1.81 | 0 |
| Dynamo | 10 (5) | x4.7 | 0 | 6 (0) | x1.96 | 0 |
| Switchboard | 7 (3) | x4.7 | 0 | 6 (0) | x2.1 | 0 |
| The Depot | 2 (1) | x24 | 0 | 2 (1) | x3.9 | 0 |
| Nine Short, now Four Short | 6 (5) | x1.8 | 0 | 1 (0) | x1.70 | 0 |
| Thousand Rounds (new) | - | - | - | 7 (0) | x2.1 | 0 |
| Permafrost (new) | - | - | - | 1 (0) | x1.92 | 0 |
| **All** | **48 (31)** | | **5** | **36 (4)** | | **0** |

- **Core grades are no longer jumps.** A grade bought with its level is x1.45 (Gun x1.49, Lance x1.53). The
  four that still show are the Lance's two at x1.50 and the Command's grade II twice (x1.7 and x3.9), which is
  not real: the model has no old tower to measure a grade-I Command against.
- **What still jumps are tiers,** and no tree number can change that: the level bought with a tier is x1.10 and
  the tier is what its card says. Measured without the level: Double Shot x1.9, Spray x1.65 to x1.8, Wind-Up
  x1.6 to x1.8, Focus Fire x1.6 to x1.75, Patient Zero x1.65 to x1.75, Triple Shot, Piercing, Pinning Fire,
  Cluster Bomb, Thunderclap, Rebound, Momentum and Crescendo about x1.5, and Ricochet, Starburst, Arc Welder,
  Split Bolt and Deluge between x1.35 and x1.5.
  The ability design aimed at 40 to 80% per tier; these are the ones that reach it. If x1.5 is a hard limit,
  those tiers' own numbers must come down.
- **Nothing in a preset loses worth any more.** That is by choice of nodes, not by repair: the presets leave
  out the tiers the model measures as a loss (Sweep x0.51, Long Throw x0.85, Horizon x0.91, Creeping Slick
  x0.92, Corpse Bloom and Rapid Pulse x0.97). Horizon is still bought on the way to Trident; with the level
  bought beside it the step is flat, not down.

**(b) One mastery, a lopsided pair and an even pair** (Future Age, 60 points, worth without the level bonus):

| Build | Model | With estimates | The estimate |
|---|---|---|---|
| Gun alone, all 15 tiers, Focus +36% (Thousand Rounds) | 14.0 | 14.0 | - |
| Whole Gun lane + Chem to grade V (lopsided) | 11.5 | 11.5 | - |
| Whole Gun lane + Command to grade V, ranks 1 and 2 (lopsided) | 11.3 | 18.8 | The Command boosts its own gun: +50% damage, +16% fire rate; Tracer Rounds +5% |
| Gun + Arc, both spines, all three combinations (Dynamo) | 8.2 | 9.6 | Charge Feed and Dynamo Barrel double the Arc's part (1.35) |
| Command + Gun, both spines, all three (Switchboard) | 8.3 | 13.8 | The Command boosts its own gun: +60% and +20% |
| Arc alone, all 9 tiers, Focus +48% | 8.8 | 8.8 | - |
| Arc + Cryo, both spines, all three (Whiteout) | 6.3 | 7.5 | Superconductor +20% on an Arc that already has Storm Tree; the freeze is not valued |
| Chem alone, Focus +42% | 3.6 | 3.6 | - |
| Chem + Mortar, both spines, all three (Quagmire) | 2.8 | 3.8 | Flashpoint x1.4 on the Chem's part, Toxic Cascade x1.3 on the Mortar's |
| Mortar alone, Focus +36% | 3.6 | 3.6 | - |
| Whole Mortar lane + Lance to grade V (Four Short) | 3.3 | 3.7 | Ranging Shot +15% on the Mortar's part |

Inside one lane's family every build is within x1.5 of the one-mastery machine and within x2 of every other
(Gun 14.0 / 11.5 to 18.8 / 9.6 to 13.8; Arc 8.8 / 7.5; Chem 3.6 / 3.8; Mortar 3.6 / 3.7). Version 0's five-lane
build was worth an eighth of its best. What the table cannot say is how good the catalogue's combinations
will be; the estimates are for the first design's nodes.

*Going wide early is no longer a trap.* Industrial Age, 7 points: Gun II with Mortar II against Gun III with
two tiers was 0.26 of the deeper build and is 0.75; Mortar II with Chem II against Mortar III with two tiers
was 0.63 and is 1.84. Added to a Gun with all its Industrial tiers (11 points), a second lane at grade I or
II gives +8% (Mortar), +16% (Arc, Lance, Command) or +31 to +40% (Chem) for 2 to 4 points; the same points as
Focus would give +4 to +8%.

**(c) Levels and gold.** One machine with all the gold of the run reaches level 60 at about wave 150 (version
0: wave 45). In overdrive, worth per gold falls from 0.34 at level 60 to 0.25 after 5 levels and 0.19 after 10:
a quarter for every doubling of the gold, the same slope per gold as version 0 (0.46 to 0.37 over 8 levels).

**What tree numbers alone could not fix** (for the balance stage; these are module numbers in `abilities.json`
and the family code, not mine):

1. **Lanes are unequal.** A finished lane is worth 10.3 (Gun), 6.0 (Arc), 3.1 (Lance without Sweep), 2.7
   (Mortar), 2.5 (Chem), 1.2 (Cryo, whose slow the model does not count as damage). Every lane costs the same
   points. The Gun's lead comes from Volley and Hailstorm multiplying (x53 together); that product is what to
   cut, not the price.
2. **Chem's core** is 0.74 at grade VI against 0.12 (Gun), 0.19 (Mortar), 0.37 (Arc) and 0.55 (Lance), and 1.37
   against 0.17 to 0.57 in the Industrial Age. It makes Chem the best second mastery for everything.
3. **Tiers that lose worth:** Sweep (Painter 5, x0.51), Long Throw (x0.85 next to a weapon), Horizon (x0.91),
   Creeping Slick (x0.92), Corpse Bloom and Rapid Pulse (x0.97). The whole Lance lane is worth less than its
   two good paths (1.51 against 2.65).
4. **Tiers above x1.5**, listed under (a), if the limit is to hold for tiers too.
5. **The Prime path** measures at about ten times the weapon it crowns (9.1 added to one standard Shooter).
6. **Parts Depot** at 25%; I recommend 10%.
7. **The starting gold:** 360 instead of 320 lets the first machine start at level 3.

---

## 4. The theme

### 4.1 The machine

One learning war machine. It starts as a bare frame with a mind and nothing else. Everything it can do is
bolted on: every mastery is an **augment** you can see on it, and every node is a part of that augment.
In the data it is simply called **Machine** (the player's word, and what `WORLD.md` recommends). A machine
is named after its build: a saved build's name ("Whiteout"), or its lanes ("Arc-Cryo"; "Gun" for one mastery).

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

What the grades add (`gradeStepExp` 0.4 and `rules.grades`; the simulation reads both):

| Lane | Grade I | Every further grade | And, at the grades named |
|---|---|---|---|
| Salvage | Pays 4 gold every 5 s | Payouts 20% bigger | III and V: every kill on the board pays 5%, then 10% more (the strongest rig counts). IV and VI: payouts come 10%, then 20% sooner |
| Command | Weapons within 1.8 tiles deal 10% more | Boost +10% damage and +4% fire rate (60% and 20% at VI) | III, V, VI: reach 2, 2.2, 2.4 tiles |
| Gun | 32 damage, 8 shots a second, 15% of them critical, range 2.4 | 36% more damage | - |
| Arc | 120 damage, 1.7 strikes a second, range 2.3, jumps to two more enemies | 32% more damage | V: one more jump (3 in all) |
| Cryo | Pulses of 9 damage slow by 30% within 1.8 tiles | 32% more pulse damage, slow +6 points (60% at VI) | - |
| Chem | Pools of 4 poison a second, range 2.6 | 32% more poison | - |
| Mortar | 27 damage, blast 0.95 tiles, range 3 | 32% more damage | - |
| Lance | 70 damage, one shot every 2.5 s, range 5 | 40% more damage | - |

Version 0 gave the weapon lanes fire rate, crit, blast and width with their grades. They are gone on purpose:
with them a grade was a jump of x1.7 and more. Six grades are now x4 damage (Gun x4.6, Lance x5.3); the levels
carry the rest. The base numbers are those of balance round 3 (`MASTERY_NUMBERS.md`, "Round 3"): the old towers' values
for the Lance, and new ones for the Gun, the Arc, the Cryo, the Chem and the Mortar.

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
| Command | Champion | Prime Unit | All its boost goes to one other machine: x2 as strong there. |
| Command | Mentor | Jump Start | Weapons it boosts get +50% more boost for each grade they are behind it. |
| Command | Ascend | (kept) | Its prime machine fights with double power and wears a white halo. |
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
| Ascend | One extra age power step | Double damage for the prime machine, as its number says. It is no longer tied to a step: a grade is now +32% |
| Parts Depot (Sponsor) | Age steps 25% cheaper nearby, not for itself | Levels 25% cheaper for machines within 1.8 tiles, never for its own machine. See risk 5: I recommend 10% |
| Prime Unit (Champion) | One champion tower | One prime machine, both its weapons. Never the Command's own machine (section 5) |
| Sync Fire (Volley Call) | Beat of 4 s, shorter with the Tempo track | Beat of 4 s divided by 1 + the Command's fire-rate boost (3.3 s at grade VI) |
| Combined Arms | A trick from each family among the boosted towers | A trick from each mastery among the boosted weapons, its own machine's second mastery included |
| Heat Sink (Cool Heads) | Every tower but a Snare | Every weapon but a Cryo |

The other rule texts still say tower, Rally, Snare and so on. They need one pass over `abilities.json` once the
names are approved.

---

## 5. How two masteries on one machine fight together

Each installed mastery is a module of its own: today's tower of that family, standing on the machine's tile
(the build plan's variant A). The player's ruling limits a machine to two. Salvage and Command count as
masteries like the weapons: a machine can be Gun + Command or Salvage + Command, never three things.

- **Cooldowns.** Each weapon has its own. The two never wait for each other.
- **Range.** Each weapon keeps its own range, measured from the same tile: Gun 2.4, Arc 2.3, Cryo 1.8, Chem 2.6,
  Mortar 3, Lance 5, Command 1.8. The machine shows one thin ring per weapon in the lane's colour. A tier that
  changes range changes its own weapon only.
- **A pair's tax** is its tile. A Spray gun wants a bend, a Lance a long straight, a Chem the entrance. One
  machine stands in one place.
- **Targeting.** One control on the machine sets both weapons (First, Strong, Last, Thickest); each can be given
  its own mode in the module list. Weapons with their own aim keep it (Core Seeker, Line Up, Patient Zero, Skyfall).
- **The level bonus** is the same for both weapons and for Salvage payouts.
- **Boosts** land on weapons; the strongest boost wins on each, as today. On a beat every boosted weapon fires.
- **Statuses** are shared by the whole board, as today. That is why tiers of machines side by side still help
  each other. Combination nodes are what only the two masteries of ONE machine can do.
- **Limits** stay per weapon: 48 hits per shot, 8 targets per gun shot, the shared shove budget, the freeze gate.
- **The main mastery** is the lane with the most points (first installed if equal): the machine's colour and its
  bigger module (`WORLD.md`, section 4).

### Focus: one mastery alone

For the player, in one sentence: **"A machine with one mastery gives it its undivided attention: every point
you have not spent yet makes that weapon 2% stronger."**

- It is the answer to the budget: one lane costs 36 to 42 points, the cap is 60. Without Focus every machine
  would add a second mastery simply because it had points left.
- A finished lane leaves 18 points (Chem 21, Arc 24): +36% to +48%. In the first two ages a lane holds 11 and 29
  points against caps of 20 and 40, so Focus pays from the first age.
- **Installing a second mastery ends Focus.** That is the one purchase after which a machine can be weaker than
  before, so the tree must say so before it happens: the second lane's first node shows the Focus line going
  from "+18%" to gone in its before and after, with one sentence: "Its attention is divided from now on: Focus
  ends." Refunding the second mastery brings Focus back.
- Focus works on what the level bonus works on: weapon damage and Salvage payouts. A machine with only a
  Command or only a Cryo gets nothing from it; those two want a partner anyway.
- It also means no tier is a trap for a one-mastery machine: a tier that does not pay is skipped and its point
  still does something.
- Why not purist nodes (strong nodes only a one-mastery machine may buy)? They can come later as content. As the
  base rule they would strand 3 to 6 points on the two cheaper lanes, do nothing in the first two ages, and add
  24 nodes and a lock rule while 84 combination nodes are being written.

### A machine's own support works on its own weapon. Yes, with two exceptions.

A Command boosts the weapon on its own machine. Heat Sink, Shared Chill, Spare Parts, Shared Sensors and
Scrap Magnet reach its own weapon and kills too. It is the simple rule (distance 0 is inside the range), the
one players expect, and with two masteries at most it is exactly what a "Weapon + Command" pair is for.

1. **Parts Depot** never makes its own machine's levels cheaper (the old rule said "not the Treasury itself").
2. **Prime Unit** never crowns its own machine. The balance model measures the Prime path at about ten times
   the weapon it crowns; on its own machine that would beat every other use of 26 points. A Command crowns a
   neighbour, as the old Rally did.

A Command's boost is the same for every weapon it reaches and only the strongest counts, so a cluster needs
one good Command, not one on every machine.

### Static Charge counts the machine's other weapon. Yes.

"Other weapons' hits on Charged enemies spark arcs" includes the second weapon of the same machine. That is a
tier doing what a pair is for, and its own budget limits it (10 arcs a second, each for half the hit).

### What Salvage and Command mean on a machine

A rig is a system, not a weapon. It pays on its timer wherever the machine stands; its Reclaim tiers make the
lane near the machine pay, its Ordnance tiers turn payouts into volleys, its Reinvest tiers turn them into
cheaper levels nearby, experience or Prototypes. A rig left at grade I earns less and less of the run's gold.

An uplink has no shot of its own. It boosts every weapon in reach, its own machine's included. A machine with
nothing but Salvage and Command is a good machine (the preset "The Depot").

---

## 6. The combination nodes

The player's answer made combinations the heart of the tree: every pair of masteries has three (28 pairs, 84
nodes), and a machine has exactly one pair. The catalogue is written by two other designers
(`COMBINATIONS_WEAPONS.md` for the 15 pairs among Gun, Arc, Cryo, Chem, Mortar and Lance;
`COMBINATIONS_SUPPORT.md` for the 13 pairs with Salvage or Command). Until a pair is rewritten there, this
design's first nodes stay live for the seven pairs that used to be neighbours:

| Pair | Rank, column | Name | Card line |
|---|---|---|---|
| **Salvage + Command** | 1, II | Salvage Orders | Enemies killed by a weapon it boosts pay 15% more gold. |
|  | 2, IV | Claim Tag | Tags the toughest enemy in reach. If it dies tagged, the rig pays out at once. |
|  | 3, VI | Windfall | Every 20 s, a 5 s Windfall: weapons it boosts fire twice as fast, kills pay double. |
| **Command + Gun** | 1, II | Tracer Rounds | Its gun lights up what it shoots at: that enemy is Exposed +10% for 2 s. |
|  | 2, IV | Line of Sight | Its Command reaches every machine its gun can reach. |
|  | 3, VI | Fire Order | Every 20th shot of its gun calls a volley: every weapon it boosts fires a free shot. |
| **Gun + Arc** | 1, II | Live Rounds | Its gun's hits Charge enemies: lightning jumps to them from 1.5x as far. |
|  | 2, IV | Charge Feed | Each gun hit on a Charged enemy adds 4% to its next lightning strike, up to +120%. |
|  | 3, VI | Dynamo Barrel | Every 12th shot of its gun throws a free lightning chain from the enemy it hits. |
| **Arc + Cryo** | 1, II | Rime Charge | Its cold pulses also Charge the enemies they slow, so lightning finds them. |
|  | 2, IV | Cold Snap | Its lightning freezes the first enemy it strikes if that enemy is Slowed. |
|  | 3, VI | Superconductor | Lightning jumps to Slowed enemies for free: one bolt runs through the whole cold field. |
| **Cryo + Chem** | 1, II | Slush | Its pools are cold: enemies in them are Slowed by half its Cryo's slow. |
|  | 2, IV | Shock Dose | Each cold pulse makes Poisoned enemies in it take 1 s of their poison at once. |
|  | 3, VI | Black Ice | Every 6 s its pools flash-freeze everything standing in them. |
| **Chem + Mortar** | 1, II | Dirty Shells | Its shells splash chem: enemies they hit are Poisoned at 30% strength for 3 s. |
|  | 2, IV | Flashpoint | A shell landing in one of its pools sets it off: 2 s of poison at once, then fire. |
|  | 3, VI | Toxic Cascade | Poisoned enemies killed by its shells burst, hurting and poisoning all around them. |
| **Mortar + Lance** | 1, II | Ranging Shot | Enemies its lance hits take 25% more from its shells for 4 s. |
|  | 2, IV | Fire Mission | Its mortar can fire as far as its lance can aim. |
|  | 3, VI | Line Barrage | Every 3rd lance shot calls a shell onto each of the first 4 enemies it hit. |

**What the tree's numbers ask of every combination node** (the brief for the catalogue's price check):

- **Rank 1 (column II, 1 point)** must be worth its point *and* the 2 points of the second install: the first
  thing a player sees of a pair, bought with a machine's first dozen points. Measure: at level 12 in the
  Industrial Age, lane A at grade II with one tier plus lane B at grade II and rank 1 must be worth at least as
  much as lane A at grade III with five tiers and its Focus. Where rank 1 only sets a status the other weapon
  likes, that status must change a number on the sheet.
- **Rank 2 (column IV, 2 points)** must beat any tier of column IV for the pair (a tier there is worth about
  x1.2 to x1.6 on one weapon).
- **Rank 3 (column VI, 3 points)** must beat a showpiece for the pair, and it needs both spines complete: it is
  what makes an even pair the equal of a finished lane (section 3.7 states the estimate this design used).
- Freezes go through the one freeze gate; nothing moves an enemy toward the exit; every share-of-health effect
  is capped at three times the weapon's own hit; every "free shot" and "at once" effect has a rate limit.
- One line on the sheet per node (section 9).

**The check so far.** The model tool values combination nodes at 0, so the check is the tool's numbers for
the two lanes plus an estimate from the node's own rule. Two pairs of the catalogue had landed when this was
written; both rank 1s pass:

| Pair, rank 1 | What it does | Level 12, Industrial: pair against the deeper one-mastery build (0.95) | Verdict |
|---|---|---|---|
| Cryo + Mortar, Frost Shells | Blasts slow by the Cryo's slow; every 3rd shell freezes | Mortar II with one tier 0.52, Cryo II 0.14, and the Cryo's slow carried over the Mortar's 3 tiles instead of 1.8: about 0.8 to 0.95, most of it control the model undervalues | Worth its point and the install |
| Salvage + Mortar, Pressed Scrap | Each payout fires a free shell, +10% per kill since the last, up to +150% | One free shell in five, up to x2.5: about +40% on the Mortar (0.73 against 0.95), and the rig pays gold beside it | Worth it as an earner's pair; in damage alone it is a quarter behind |

The other 26 pairs follow as they land; the seven first-design pairs are covered by section 3.7.

---

## 7. How the rest of the game changes

### 7.1 Building and levelling on a phone

- **A build is an ordered list of nodes** (the format of `PRESET_BUILDS`). What a machine has bought, in order,
  is its build. "Save as build" gives it a name. The example builds are in the list from the first run.
- **Placing.** Tap a free tile. A sheet offers three buttons: the build you used last, "Choose a build", and
  "Empty". One tap places the machine and buys the build's first node.
- **Levelling.** The machine's panel has one big button: "Level up, 2,311 gold". It buys the level and, at
  once, the next node of the machine's build. The button says what is coming: "Level 24: Cold Snap", or "Level
  24: saving for Storm Lattice, 2 of 4". Beside it: "x5" and "Max".
- **Following is forgiving.** If the next node of the list cannot be bought yet, the machine takes the next one
  that can (the shared model's `nextNode`).
- **Nothing is bought blind** (pillar 8). Tapping a node opens its window: the effect in plain words and the
  machine's sheet before and after, every changed line highlighted (section 9). A followed build buys without
  the window; the window is for choosing.
- **The second mastery** gets its own warning in that window: which pair the machine becomes, and that Focus ends.
- **Copying.** "Copy build" in the panel, then tap another machine: this machine follows that machine's list.
- **Recommended next node.** A machine that follows no list shows one suggestion with a one-line reason. The
  rule: (1) a combination node whose two core nodes it owns; (2) the next core grade of its main lane if that
  column is open; (3) the next tier of the path it has the most tiers in; (4) the cheapest node it can buy.
- **Level all.** A button in the HUD when two or more machines can afford a level. One tap is one round: every
  machine buys one level, cheapest first, until the gold runs out.
- **Age change.** A banner says what opened ("Modern Age: grades IV and V, 40 points"). Overdrive levels turn
  into points, and one button spends them along every machine's build.

### 7.2 How many machines

The player's answer: not relevant for now. The design keeps a rising price and no fixed limit.

- Placing a machine costs 100 gold x 1.5 for every machine already on the board: 100, 150, 225, 338, 506, 759
  for the first six; 3,844 for the tenth; 43,800 for the sixteenth.
- If about a tenth of the run's gold goes into placing, that gives about 11 machines by wave 60, 17 by wave 120
  and 23 by wave 180. A safety ceiling of 32 guards the phone.
- The price must rise this fast because points are cheapest on young machines: 20 points cost 13,000 gold on a
  new machine and 6.9 million as the last 20 of an old one.

### 7.3 What replaces what

| Today | In the machine game |
|---|---|
| Eight towers in the tray, unlocked by tech level | One machine. All eight masteries are open from wave 1 |
| Three upgrade tracks per tower | The level (10% per level) and what each core grade adds (section 4.4) |
| "Five upgrades, then Advance" | Gone. Every level gives power and a point; grades open with the world age |
| The Advance and its price, the surcharge for running ahead | Core grades, bought with points; columns are gated by age |
| Overtime upgrades | Overdrive levels: same price curve, and they become points at the next age |
| Ability picks at each age step | Tier nodes, bought with points; a refund replaces "change the last pick" |
| A lump price for late families | Gone. A mastery costs points, never a lump of gold |
| A higher price per copy of the same tower | The rising price for placing a machine |
| Perks for all towers | Items, fitted to one machine (section 8) |
| Epic perks from a rising tech level | An epic item the first time any machine reaches level 10, 20, 30, 40, 50 and 60 |

### 7.4 Permanent upgrades between runs

| Today | In the machine game |
|---|---|
| Overdrive (x1.08 damage per level) | Stays. Renamed **Tuning**, because overdrive now names the levels past the cap |
| Heirloom (age steps 4% cheaper per level) | **Levels cost 4% less** per level (12 levels: 39% less) |
| Salvage (more gold from kills) | Stays. Renamed **Scrap Value**, because Salvage is now a lane |
| Head Start, Fast Learner, Hull Plating, Precision | Unchanged |
| New: **Factory Fresh** | A new machine is placed one level higher per level of it (up to 5) |

Permanent upgrades never give points, raise the cap or open columns early.

### 7.5 Respec, selling, moving

- **Undo.** A node bought in the last five seconds can be taken back at once.
- **Refund.** Any node that nothing else needs can be refunded at any time, for free. The machine then stands
  still for 2 seconds per refunded node, 10 seconds at most.
- **Rebuild.** One button changes a machine to a saved build; the machine stands still for 10 seconds.
- **Selling** gives back 70% of the gold spent on the machine and makes the next placing cheaper again. Its
  items go back to the stash.
- **Moving and swapping** stay as built (10% of the machine's price, a 2 second pause). Items stay on the machine.

### 7.6 Enemies and the first waves

Who the enemy is, is settled: the Column of `WORLD.md`. What the tree needs from that side:

- The nine enemy kinds, the nine statuses and the limits stay exactly as they are.
- **All eight masteries are open at wave 1.** The old early game was fitted to four starting towers. The early
  health bands and "standing still loses by wave 13" must be measured again with one machine at level 3.
- **Grade I of every lane is the family's plain base.** For Lance, Command, Chem and Arc that is a weapon the
  old game never had (they started later and stronger). The model shows Chem's base as far the strongest core.
- **An age change is a step for both sides.** Enemies get tougher at once; machines get new grades and the
  points of their overdrive levels. Put the growth inside the age rather than into the step.

---

## 8. Items

The perks of the old game were picked for every tower at once. They are items now: things you fit to one
machine (pillar 9). The data is in `src/mastery/data/items.ts`.

### 8.1 The rules

1. **Getting them.** Each level-up of the player still offers one of three; what is offered is an item, and the
   one you pick goes into the **stash**, the run's inventory. Common, rare and epic items are drawn as the perks
   were (weights 10, 6 and 2.5). A lane item is offered only when some machine on the board runs that lane.
2. **Epic picks** (one of three epics) come from two things: the first time any machine reaches level 10, 20,
   30, 40, 50 and 60, and every finished Prototype. The old tech level is gone. Level milestones, not grades:
   grades II and III cost a machine's first five points, so two epics would arrive in the first three waves.
3. **Slots.** A machine has one item slot from the start and gains one at levels 10, 25, 40 and 60: five in all.
4. **Fitting** is free and at once: tap an item in the stash, tap a machine with a free slot. Before you confirm,
   the item's window shows that machine's sheet before and after.
5. **One of each.** A machine cannot carry the same item twice. A second copy goes to another machine.
6. **Lane items** work on one mastery and need a machine that runs it. If that mastery is refunded, the item
   drops back into the stash.
7. **Taking off** is allowed at any time. The item returns to the stash and the machine's weapons pause for
   5 seconds. Swapping one item for another on the same slot is one pause.
8. **Using.** An item of the kind "use" is spent from the stash at once and needs no machine (Gate Plating).
9. **Selling** a machine returns its items to the stash. **Moving** or swapping machines keeps them fitted.
10. An item in the stash does nothing. There is no limit to the stash.

### 8.2 The 21 items

Each works for the machine it is fitted to and for nothing else, which is why its number is larger than the
old perk's.

| Item | Rarity | Was the perk | What it does on its machine |
|---|---|---|---|
| Power Amplifier | common | Hollow Points | 20% more damage |
| Rapid Cycler | common | Overclock | Weapons fire 15% faster |
| Long Lens | common | Long Sight | Weapons reach 12% farther |
| Scrap Scoop | common | Bounty | Enemies it kills pay 50% more gold |
| Field Recorder | common | Scholar | Enemies it kills give 50% more experience |
| Precision Gyro | common | Sharp Eyes | Its hits crit 10% more often |
| Weak-Point Scanner | common | Lethality | Its crits hit for x3.5 instead of x2.5 |
| Twin Feed | rare, Gun | Twin-Link | Its Gun hits one more enemy per shot and deals 15% more |
| Blast Powder | rare, Mortar | Blast Powder | Its Mortar deals 25% more in a 10% wider blast |
| Deep-Freeze Valve | rare, Cryo | Deep Freeze | Its pulses deal 40% more and freeze one enemy in ten |
| Forked Electrode | rare, Arc | Arc Storm | Its Arc jumps two more times and deals 15% more |
| Heavy Bore Kit | rare, Lance | Deadeye | Its Lance deals 35% more and its shot is 12% wider |
| Carrier Agent | rare, Chem | Contagion | Its poison is 30% stronger and spreads from enemies that die poisoned |
| Signal Resonator | rare, Command | Resonance | Its Command boost is 25% stronger |
| Compactor | rare, Salvage | Compound | Its rig pays 35% more with every payout |
| Gate Plating | rare, use | Reinforce | The gate gains 25 strength at once |
| Detonator Caps | epic | Chain Reaction | Enemies it kills explode for 15% of their health |
| Cull Circuit | epic | Culling | Its hits kill any enemy below 10% health at once, never bosses |
| Echo Chamber | epic | Echo | Each of its shots has a 20% chance to fire twice |
| Dividend Unit | epic | Interest (new effect) | After each cleared wave it pays 1% of the gold spent on its machine |
| Supply Contract | epic | Fire Sale | Its machine's levels cost 10% less |

**Interest and Fire Sale on one machine.**
- *Interest* paid 3% of the gold you were holding after each wave. That rewards not spending, against the first
  pillar, and it has nothing to do with a machine. The **Dividend Unit** turns it round: it pays 1% of the gold
  *spent on its machine* after each cleared wave. On a level-40 machine that is about 3,100 gold a wave. It
  wants the dearest machine. It has no `perk` in the data: the simulation builds it new.
- *Fire Sale* made everything 7% cheaper. On one machine it is the **Supply Contract**: that machine's levels,
  overdrive included, cost 10% less while it is fitted. Moving it from machine to machine before every purchase
  would pay, which is the reason taking an item off costs a pause.

### 8.3 The numbers, chosen on purpose

- **Five slots, at levels 1, 10, 25, 40 and 60.** A run hands out about one item every two waves: about 30 by
  wave 60, 60 by wave 120, 90 by wave 180. The board then has about 11, 17 and 23 machines. Early that is 30
  items for about 22 slots (a choice on every machine); late it is about even. A fourth slot at 40 and a fifth
  at 60 make the high levels feel equipped.
- **One of each per machine.** Five Power Amplifiers on the best machine would be the same answer every time
  and would pile the run's power onto one tile. With one of each, every pick asks "which machine?". The old
  limits on perk copies (range 8, crit 12, echo 8) are not needed any more.
- **Power next to the tree.** A level is x1.10, a grade x1.32, a good tier x1.2 to x1.6. A common item is worth
  one or two levels on its machine (x1.13 to x1.20), a lane item about one tier, an epic a new behaviour. Five
  well-chosen items are about x2.4 together (Amplifier x1.2, Cycler x1.15, Gyro x1.13, a lane item x1.3, Echo
  x1.2): a fully fitted machine is about nine levels ahead of a bare one, and never a second machine.
- **For the balance model** (`scripts/mastery-model.ts` can apply `numbers` to a build's worth):
  1. no fitted item alone raises a machine's worth by more than x1.35 (known exception to look at: Twin Feed on
     a Gun with no Volley tier is x2.3; with Triple Shot it is x1.5);
  2. every common item raises a fighter's worth by at least x1.10, so that it is felt;
  3. the five best items together stay under x2.6;
  4. no item beats the machine's best three points at levels 20, 40 and 60.

### 8.4 Thirteen more items the tree makes possible (proposals, not in the data)

| Item | Rarity | Rule |
|---|---|---|
| Coupling Sleeve | rare | Needs two masteries. Both weapons deal 10% more for each combination node the machine owns (30% with all three) |
| Single-Task Chip | rare | Needs one mastery. Its Focus counts double: 4% per unspent point |
| Afterburner | rare | 2% more damage for every overdrive level of this machine (levels above the age's cap, and all above 60) |
| Outpost Kit | common | 25% more damage and 10% more range while no other machine stands within 2 tiles |
| Squad Link | common | 5% more damage for every other machine within 2 tiles, up to 30% |
| Capstone Lens | epic | Its "every Nth shot" showpieces come one shot sooner: every 8th becomes every 7th, every 4th every 3rd |
| Marker Dye | rare | Exposed set by this machine is 5 points stronger (the cap of 50% holds) |
| Coolant Line | rare | Slows set by this machine are 8 points stronger (the cap of 85% holds) |
| Heavy-Target Sight | common | 40% more damage to champions and bosses |
| Cold-Start Battery | common | Its weapons fire 40% faster for the first 8 seconds of every wave |
| Flywheel | rare | 1% more fire rate per kill, up to 30%; it runs down after 3 seconds without a kill |
| Quick-Release Mounts | rare | Refunding nodes and taking items off this machine does not pause it |
| Long Antenna | common | This machine counts as inside the reach of every Command within 4 tiles |

One idea needs a rule the contract does not have: an item that is *used on a machine* ("Field Promotion: one free
level for the machine you tap"). Today "use" items need no machine.

---

## 9. The character sheet

Every machine has a sheet (pillar 8), and every node and item shows what it would change on it before it is
bought. The rule the screens work by: **a node or item that changes nothing visible on the sheet is a bug.**
This section says what the sheet shows, in which words, and which line each of the tree's nodes moves. The
simulation fills `MachineSheet` from it; keys are in brackets.

### 9.1 The parts of a sheet

1. **Headline:** three or four figures that sum the machine up (9.2).
2. **Machine:** what belongs to the whole machine (9.3).
3. **One section per mastery,** titled with the lane's name and its grade ("Gun IV"), main mastery first.
4. **Combinations:** the pair's name and one line per combination node owned.
5. **Items:** one line per fitted item with its card line, and the empty slots ("Slot 4: opens at level 40").

### 9.2 The headline, by what the machine is

The main mastery decides it. Level always comes first.

| The machine is | Main mastery | Headline |
|---|---|---|
| A fighter | Gun, Arc, Chem, Mortar, Lance | Level; **Damage per second** (both weapons, on one enemy) [dps]; **Enemies hit at once** (the most one shot, strike, blast or pool of its main weapon reaches) [reach_count]; **Range** of its main weapon [range] |
| A support | Command | Level; **Damage boost** [boost_dmg]; **Fire-rate boost** [boost_rate]; **Weapons boosted** right now [boosted] |
| A support | Cryo | Level; **Slows by** [slow]; **Field** [range]; **Enemies slowed** right now [slowed_now] |
| An earner | Salvage | Level; **Gold per minute** [per_min]; **Gold earned** this run [earned]; **Kill gold on the whole board** [bounty] |

A pair shows its main mastery's headline; when the second mastery is a fighter and the first is not, damage
per second takes the last place instead of the third figure.

### 9.3 The machine section

| Line | Key | Shows | Moves when |
|---|---|---|---|
| Level | level | "Level 23", and "+4 overdrive" above the cap | a level is bought |
| Points to spend | points | "3" | a level or a node is bought |
| Level bonus | level_bonus | "x8.95 damage" | every level |
| Focus | focus | "+18% damage (9 spare points)"; the line is absent on a pair | a node is bought on a one-mastery machine; it disappears when the second mastery is installed |
| Boost received | boost_in | "+40% damage, +12% fire rate from The Depot" | a Command reaches it |
| Aims at | aim | "First" | the player changes it |
| Items | items | "3 of 4 slots" | fitting, levels 10, 25, 40, 60 |
| Gold spent | spent | "24,900" | every purchase |
| Kills, Damage dealt | kills, dealt | running totals | - |

### 9.4 The lanes, node by node

For every lane: the lines that are always there, then every node with the line it changes or adds and what
that line says afterwards. "New line" lines appear with the node; all others move an existing number. Trade-off
nodes move two or three lines at once, some of them down: the screens colour each by its own `better`.
The examples use a level-20 machine; the numbers are illustrations, the labels are the labels.

**Salvage** (section title "Salvage IV": the lane's name and its grade)

Always shown: Gold per payout (48); A payout every (5 s); Gold per minute (576); Kill gold on the whole board (+5%); Gold earned (12,400).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Gold per payout (III and V: Kill gold on the whole board; IV and VI: A payout every), and the grade in the section title | the new number |
| Scrap Magnet | Kills within 2 tiles pay (new line) | x2 |
| Gold Dust | Gold dust on the lane (new line) | slows 25%, pays +50% |
| Strip for Parts | Big enemies near it drop (new line) | up to +100% of their gold as they lose health |
| Mother Lode | Mother Lode (new line) | 1 kill in 8 pays x4 |
| Golden Road | Golden road | 3 tiles for good: slows 35%, pays +75% |
| Scrap Volley | Fired as a volley (new line) | half of each payout |
| Seeker Rounds | Volley shots that hunt the toughest (new line) | 3; their kills pay double |
| Blast Rounds | Volley blast (new line) | 0.5 tiles |
| Spare Parts | Fire rate for weapons near it (new line) | +20% within 1.8 tiles |
| Arsenal | Fired as a volley | the whole payout, at triple strength |
| Parts Depot | Levels for machines near it cost (new line) | 25% less |
| Harvest | A payout every | cleared wave: 6 at once |
| Training Data | Becomes experience (new line) | half of each payout, at double value |
| Jackpot | Payout size (new line) | 9 in 10 pay x0.45, 1 in 10 pays x8 |
| Prototype | Prototype (new line) | 35% built |

**Command** (section title "Command IV": the lane's name and its grade)

Always shown: Damage boost (+30%); Fire-rate boost (+8%); Reach (2 tiles); Weapons boosted (5).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Damage boost, Fire-rate boost (III, V, VI: Reach), and the grade in the section title | the new number |
| Sync Fire | Beat (new line) | every 4 s: a free shot from every boosted weapon |
| Shock Ring | Shock ring per beat (new line) | half its weapons' average hit |
| Crescendo | While its weapons keep firing (new line) | boost and beat up to x1.5 |
| Rout | The ring also (new line) | shoves 0.15 tiles and slows 30% for 1 s |
| Grand Volley | Grand Volley (new line) | every 4th beat: 3 free shots |
| Prime Unit | Prime machine (new line) | Whiteout: all its boost, x2 |
| Jump Start | Extra boost per grade behind it (new line) | +50% |
| Spotter | Marks the toughest enemy (new line) | every 2 s: Exposed +30% |
| Hold the Line | With a boss near (new line) | boost x2 |
| Ascend | Prime machine's power (new line) | x2 |
| Broadcast | Reach and boost | reach x2, boost x0.6 |
| Shared Sensors | Range given (new line) | +0.8 tiles |
| Relay | Linked uplinks (new line) | 2 within 3 tiles |
| Combined Arms | Tricks lent (new line) | 3: slow, poison, armour crack |
| Open Channel | Boost for the rest of the board (new line) | half |

**Gun** (section title "Gun IV": the lane's name and its grade)

Always shown: Damage per shot (212); Shots per second (4); Damage per second (848 on one enemy); Range (2.4 tiles); Enemies hit per shot (1); Crit chance (5%); Crit damage (x2.5).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Damage per shot, and the grade in the section title | the new number |
| Double Shot | Enemies hit per shot | 1 becomes 2 |
| Triple Shot | Enemies hit per shot | 2 becomes 3; spare shots hit the main target |
| Ricochet | Bounces on a crit (new line) | up to 3 |
| Shrapnel | Fragments per kill (new line) | 3, each half the victim's health |
| Barrage | Barrage (new line) | every 8th shot: every enemy in range |
| Spray | Range and Shots per second | range x0.6, shots x2 |
| Wind-Up | Fire rate when wound up (new line) | x1.8 after 4 s of firing |
| Shred | Armour cracked per hit (new line) | 10%, up to 50%; then Exposed +20% |
| Focus Fire | Bonus on one target (new line) | +4% per hit, up to +160% |
| Firestorm | Fire rate when wound up | x2.2, and its hits set Burning |
| Long Barrel | Range | x1.8 |
| Piercing | Pierces (new line) | 2 more enemies at 60% |
| Pinning Fire | Slow on hit (new line) | 20%; +40% crit chance on slowed enemies |
| Deep Pierce | Pierces | 3 more enemies at 50%; ignores armour |
| Golden Shot | Golden Shot (new line) | every 12th shot: x2, always crits, all in line |

**Arc** (section title "Arc IV": the lane's name and its grade)

Always shown: Damage per strike (910); Strikes per second (1.2); Damage per second (1,090 on one enemy); Range (2.3 tiles); Jumps (2); Jump reach (1.6 tiles); Enemies hit per strike (up to 3).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Damage per strike (V and VI: Jumps), and the grade in the section title | the new number |
| Split Bolt | Each jump splits in (new line) | 2 |
| Leaping Arc | Jump reach | 3 tiles; kills throw a 2-jump spark |
| Storm Tree | Each jump splits in | 3 first, then 2, all at full damage (up to 20 hits) |
| Thunderclap | Damage per strike and Strikes per second | damage x4, strikes x0.33, 3 more jumps |
| Rebound | Spare jumps (new line) | hit the first target again at 80%; +10% per strike on it |
| Thunderhead | Sky bolt (new line) | every 5 s on the biggest crowd, x3 |
| Arc Welder | Strikes per second, Damage and Range | strikes x3, damage x0.8, range x0.8; half of armour ignored |
| Static Charge | Charges enemies for (new line) | 3 s: other weapons' hits spark arcs |
| Overload | Overload (new line) | 4 times a second: every enemy in range at 50% |

**Cryo** (section title "Cryo IV": the lane's name and its grade)

Always shown: Slows by (42%); Slow lasts (1.6 s); Field (1.8 tiles); Pulses per second (0.85); Damage per pulse (38).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Slows by, Damage per pulse, and the grade in the section title | the new number |
| Flash Freeze | Freezes its field (new line) | every 4 s |
| Rapid Pulse | Field, Pulses per second and Damage | field x0.6, pulses x3, damage x0.8 |
| Shatter | Damage taken in its cold (new line) | +25% while slowed, x2 while frozen |
| Thermal Shock | Heat flash (new line) | every 4th pulse: x3 to slowed and frozen enemies |
| Standstill | Great freeze (new line) | every 12 s, 2.5 times the field |
| Frostbite | Exposes (new line) | +20% while slowed by it |
| Wide Field | Field and Damage per pulse | field x1.7, damage x0.5 |
| Heat Sink | Fire rate for weapons on it and next to it (new line) | +20% |
| Anchor | Against big enemies and bosses (new line) | 75% of its slow, x3 pulse damage |
| Shared Chill | Weapons within 2.5 tiles (new line) | carry its slow and its Exposed on their hits |
| Undertow | Shoves back per pulse (new line) | 0.12 tiles |
| Long Throw | Throws its field (new line) | up to twice its range away |
| Gather | Pulls back per pulse (new line) | up to 0.2 tiles |
| Spreading Chill | Slow spreads on death (new line) | to enemies within 1 tile |
| Riptide | Riptide (new line) | every 10 s: 1 tile back, slowed 50% for 2 s |

**Chem** (section title "Chem IV": the lane's name and its grade)

Always shown: Poison per second (610); Throws a pool every (1.4 s); Pool width (1.6 tiles); Pool lasts (2.5 s); Range (2.6 tiles); Poison clings for (2 s).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Poison per second, and the grade in the section title | the new number |
| Patient Zero | Carriers (new line) | up to 5, each spreading x2 poison |
| Long Rot | Poison clings for | 8 s |
| Delirium | Poisoned enemies stumble back (new line) | 15% chance a second |
| Pandemic | Carriers | up to 6; a dying carrier passes it on |
| Deluge | Pool width, Pool lasts and Throws | width x2, lasts x3, 65% fewer throws, poison x1.25 |
| Creeping Slick | Pools crawl up the lane (new line) | 0.35 tiles a second |
| Corpse Bloom | A pool grows per kill in it (new line) | +6% wide, +0.5 s |
| Bog | Slow in its pools (new line) | 35%; pools stay while enemies stand in them |
| Acid Bath | Armour of poisoned enemies (new line) | gone; Exposed +15% |
| Build-up | Poison grows to (new line) | x4 after 6 s |
| Wither | Max health of poisoned enemies (new line) | shrinks to 60% (bosses 80%) |
| Miasma | Its own cloud (new line) | 1.7 tiles, 1.5 times its poison |

**Mortar** (section title "Mortar IV": the lane's name and its grade)

Always shown: Damage per blast (180); Shells per second (0.8); Blast width (1.9 tiles); Range (3 tiles); Full damage to (8 enemies); Damage per second (144 on one enemy).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Damage per blast, and the grade in the section title | the new number |
| Cluster Bomb | Bomblets per shell (new line) | 3 at 40% |
| Skip Shot | Second blast (new line) | 70%, one tile up the lane |
| Aftershock | Aftershock (new line) | 60% after 0.6 s |
| Chain Cluster | Mini-bomblets (new line) | 2 per bomblet at 25% |
| Carpet | Carpet (new line) | every 4th shell: 6 full blasts |
| Heavy Payload | Damage per blast, Shells per second and Blast width | damage x1.8, shells x0.5, blast x1.35; full damage to 16 |
| Shockwave | Shoves back (new line) | 0.35 tiles |
| Breaching Charge | Cracks armour (new line) | 60% for 4 s |
| Direct Hit | The enemy it aims at takes (new line) | x3, ignoring armour; shells home in |
| The Big One | The Big One (new line) | every 5th shell: x3 damage, 1.5 times the blast |
| Artillery | Range and Blast width | range x1.4, blast x1.3; nothing within 1.2 tiles |
| Incendiary | Burning (new line) | 40% of the blast per second for 2 s; sets off poison |
| Twin Salvo | Shells per shot (new line) | 2 at 75% |
| Flare | Flare (new line) | every 3rd shell: Exposed +25% for 4 s |
| Skyfall | Skyfall (new line) | every 6th shell: anywhere, x2 damage, twice the blast |

**Lance** (section title "Lance IV": the lane's name and its grade)

Always shown: Damage per shot (530); A shot every (2.5 s); Aiming range (5 tiles); Shot width (0.4 tiles); Shot reaches (the end of its range); Damage per second (212 per enemy on the line).

| Node | Line it changes or adds | Shows |
|---|---|---|
| Grades II to VI | Damage per shot, and the grade in the section title | the new number |
| Horizon | Shot reaches | the edge of the map |
| Trident | Splits into (new line) | 3 (side shots at 60%) |
| Momentum | Grows along its line (new line) | +3% per hit, +30% per kill, up to +300% |
| Line Up | Aims along (new line) | the line that crosses the most enemies |
| Starburst | Splits into | 5 at full damage; each bounces off the map edge once |
| Heavy Slug | Damage per shot, A shot every and Shot width | damage x2.2, 30% slower, 60% wider |
| Core Seeker | Tears off (new line) | 2% of its target's health; bosses first |
| Pin Down | Shoves big enemies back (new line) | 0.35 tiles (bosses 0.2) |
| Needle Point | Armour ignored (new line) | all; the first enemy hit always crits |
| Kill Shot | Kill Shot (new line) | every 3 s on a boss: x2 and 6% of its health |
| Paint | Exposes what it hits (new line) | +15% for 4 s |
| Long Watch | Aiming range | the whole map |
| Afterglow | Burning line (new line) | 2 s, 15% of the shot per second |
| Catalyst | Sets off poison and fire (new line) | at once, x1.5; x2 to frozen enemies |
| Sweep | Exposes what it hits | +30% for 6 s, swept over 60 degrees |

**Combination nodes of the first design** (the catalogue's nodes need the same: one line each)

| Node | Section | Line it changes or adds | Shows |
|---|---|---|---|
| Salvage Orders | Salvage | Kills by weapons it boosts pay (new line) | +15% |
| Claim Tag | Command | Claim tag (new line) | every 3 s on the toughest: Exposed +15%, pays +50%, a payout if it dies |
| Windfall | Command | Windfall (new line) | every 20 s for 5 s: fire rate x2, kills pay double |
| Tracer Rounds | Gun | Exposes its target (new line) | +10% for 2 s |
| Line of Sight | Command | Reach | as far as its gun shoots (4.3 tiles) |
| Fire Order | Gun | Fire Order (new line) | every 20th shot: a free shot from every boosted weapon |
| Live Rounds | Gun | Charges enemies for (new line) | 2 s |
| Charge Feed | Arc | Charge store (new line) | +4% per gun hit, up to +120% on the next strike |
| Dynamo Barrel | Arc | Free chain (new line) | every 12th gun shot |
| Rime Charge | Cryo | Charges enemies for (new line) | 2 s |
| Cold Snap | Arc | Freezes its first target (new line) | if it is slowed |
| Superconductor | Arc | Enemies hit per strike | up to 24: jumps to slowed enemies are free |
| Slush | Chem | Slow in its pools (new line) | half its Cryo's slow (21%) |
| Shock Dose | Cryo | Poison set off per pulse (new line) | 1 s of it at once |
| Black Ice | Chem | Its pools freeze (new line) | every 6 s |
| Dirty Shells | Mortar | Poisons what it hits (new line) | 30% of its Chem for 3 s |
| Flashpoint | Mortar | A shell in one of its pools (new line) | 2 s of poison at once, then fire |
| Toxic Cascade | Mortar | Poisoned kills burst (new line) | 10% of their health within 1 tile, and poison |
| Ranging Shot | Lance | Ranges enemies for its shells (new line) | +25% for 4 s |
| Fire Mission | Mortar | Range | as far as its lance aims (5 tiles) |
| Line Barrage | Lance | Line Barrage (new line) | every 3rd shot: 4 shells at 75% |

### 9.5 Items and combinations on the sheet

- A common item moves numbers that are already there: Damage per shot, Shots per second, Range, Crit chance,
  Crit damage. Scrap Scoop and Field Recorder add a line to the Machine section: "Gold from its kills +50%",
  "Experience from its kills +50%".
- A lane item moves its lane's lines (Twin Feed: Enemies hit per shot; Forked Electrode: Jumps) and is listed
  under Items.
- An epic adds a line to the Machine section: "Its kills explode for 15% of their health"; "Kills at once below
  10% health"; "Chance to fire twice 20%"; "Pays per cleared wave 249 gold" (the Dividend Unit shows the gold, not
  the 1%); "Its levels cost 10% less".
- Every combination node needs one line in the section of the weapon it changes, as in the table above. The
  catalogue's designers name that line for each of their nodes.

### 9.6 Nodes that need care

No node of the tree is without a line. These are the ones where a careless sheet would show no change:

| Node | Why | What the sheet must do |
|---|---|---|
| Line of Sight, Fire Mission | They change a range only if the partner's range is longer | Show the line "Reach: as far as its gun shoots" even when the number stays |
| Jump Start, Hold the Line, Relay, Combined Arms, Open Channel | Their number depends on neighbours or on a boss being near | Show the rule as the line's text ("Extra boost per grade behind it +50%"), and the current case beside it ("now: none in reach") |
| Line Up, Core Seeker (its aim), Long Throw | They change where the weapon aims, not a number | A line with words: "Aims along the line that crosses the most enemies" |
| Prime Unit | It needs a choice | The line names the prime machine, or says "none chosen" |
| Prototype, Jackpot, Training Data, Harvest, Scrap Volley, Arsenal | They turn gold into something else | Gold per minute goes down and the new line appears in the same window, so the trade is seen |
| Spray, Rapid Pulse, Wide Field, Heavy Payload, Heavy Slug, Thunderclap, Arc Welder, Deluge, Artillery, Broadcast | Trade-offs: one number falls | Both lines move; the fallen one is marked as worse, and "Damage per second" shows the net |
| Every "every Nth shot" showpiece | Its worth is in a rhythm | A line with the rhythm ("Barrage: every 8th shot"), and its share in Damage per second |
| The second mastery's first node | Focus ends | The Focus line is shown going away |

Four tiers move the sheet the wrong way in the balance model today (Sweep, Horizon, Creeping Slick, Corpse
Bloom): their "Damage per second" would fall or stand still. That is a fault of those tiers, listed in 3.7.

### 9.7 Plain-word labels

One label per key, the same in every lane: Damage per shot / strike / blast / pulse (damage); Shots / Strikes /
Shells / Pulses per second (rate; "A shot every 2.5 s" for the Lance, "Throws a pool every 1.4 s" for the Chem);
Damage per second (dps, always "on one enemy"); Range (range; "Field" for the Cryo, "Reach" for the Command,
"Aiming range" for the Lance); Enemies hit per shot (targets); Jumps (jumps); Blast width (blast); Pool width
(pool); Shot width (width); Slows by (slow); Poison per second (poison); Crit chance (crit); Crit damage
(crit_mul); Damage boost (boost_dmg); Fire-rate boost (boost_rate); Weapons boosted (boosted); Gold per payout
(payout); A payout every (period); Gold per minute (per_min); Kill gold on the whole board (bounty).
Statuses are always written with a capital, as on the cards: Slowed, Frozen, Poisoned, Burning, Exposed, Cracked,
Shoved, Gilded, Charged. Numbers: "x2" for multipliers, "+20%" for additions, "tiles" and "s" spelled as here.

---

## 10. Risks

| # | Risk | What stops it, or what to do |
|---|---|---|
| 1 | **One lane's three paths multiply.** The model measures a finished Gun at 89 times its bare core: Volley and Hailstorm together are x53, and the third path x1.7 on top. No other lane comes near (Arc x16, Mortar x14, Chem x3.4, Lance x2.8) | Not a matter of tree prices: equal prices cannot level unequal lanes. For the balance stage (section 3.7). Until then Gun builds lead every table |
| 2 | **Tiers that multiply inside a lane:** Thunderclap with Arc Welder, Heavy Payload into bomblets, Twin Salvo and Skyfall, Rapid Pulse with Wide Field, Spray with Long Barrel | Each was accepted when a tower had five picks; a finished lane has them all. First suspects when a lane measures high |
| 3 | **Chem's core** is 2 to 8 times every other lane's core at the same grade, so "anything + Chem" is the best second mastery in the model | Module numbers (section 3.7). The grade-I base of Lance, Command, Chem and Arc is a weapon the old game never had |
| 4 | **"Weapon + Command" as the answer to everything.** A full Command spine gives its own weapon +60% damage and +20% fire rate | Only the strongest boost counts, so a cluster with a Command machine gains nothing from private ones. If the price check still shows it ahead of every weapon pair: 8% and 3% per grade |
| 5 | **Parts Depot in every cluster.** 25% off all levels of the machines around it is the best gold in the game | It never works on its own machine and the strongest one wins. I recommend 10% (`price_mul` 0.9 in `abilities.json`; not my file) |
| 6 | **Free shots from slow, heavy weapons** (Sync Fire, Grand Volley, Fire Order on a Thunderclap Arc or a Heavy Slug Lance) | Old behaviour, now on the same machine. If it measures too high: a free shot from a weapon that trades fire rate for damage deals its damage without that multiplier |
| 7 | **The Prime path** measured at about x10 on the weapon it crowns | It cannot crown its own machine any more (section 5). Across two machines it is the old Rally Banner; the boost caps (x10, x25) hold |
| 8 | **Jumps that tree numbers cannot flatten:** strong first tiers (Double Shot x1.95, Spray x1.8), and a second weapon installed on a young machine | Section 3.7 lists them. They are moments, not accidents; if they must go, the tiers' own numbers have to change |
| 9 | **Focus hoarding.** A one-mastery machine is paid for unspent points | 2% a point is less than any tier or grade worth buying (a grade is 8 to 16% a point). Only tiers that do not pay are skipped, which is what should happen |
| 10 | **Item shuffling:** moving the Supply Contract to whichever machine levels next | Taking an item off pauses the machine for 5 seconds. If players still do it: the contract locks to its machine once fitted |
| 11 | **Items piled on one machine** | One of each per machine; five slots; a full set is about nine levels' worth |
| 12 | **Freeze chains:** Flash Freeze, Standstill, Cold Snap, Black Ice and the Deep-Freeze Valve on one board | All go through the one freeze gate: frozen at most half the time, bosses never, nothing at the live cap |
| 13 | **Many shallow machines** instead of deep ones | The placing price (section 7.2) |
| 14 | **What the model cannot see:** combination nodes (worth 0), a Command boosting its own machine, Cryo's slow as anything but added damage, and four lanes below the grade the old game started them at (scaled by guess) | Every table in 3.7 says which of these it leans on. They are settled by the simulation's stage 1 and the lane harness on real machines |

---

## 11. Where this document stands against the others

| Topic | Other document | This design |
|---|---|---|
| Archetypes | `VISION.md`, pillar 3: specialist, deep pair, broad hybrid | With two masteries at most: one mastery with Focus, an even pair, a lopsided pair. There is no hybrid of three |
| Columns per age | Build plan: two per age | Three, two, one (section 3.5, accepted by the lead) |
| Length of an age | `WORLD.md`: 30 waves. Build plan and the simulation's new clock: 60 | 60 is assumed; the level curve is fitted to it. `WORLD.md`'s five ages of 30 waves fit the same curve |
| Grade power | Build plan: grade g is the old age g | `gradeStepExp` 0.4: a grade is +32% damage and the levels carry the rest (section 3.4) |
| The balance model's proposals (`MASTERY_NUMBERS.md`) | Grade at the square root of the old step; 10% per level with 400 gold x1.14; installs 1 to 8 with a 1-point catch-up; tiers 1, 1, 2, 3, 4; cap 60 | Exponent 0.4, a little under the square root, so that a grade and its level stay near x1.5. 10% per level, but 100 gold x1.17 (400 cannot be paid at the start). No catch-up price: with two masteries and the flatter grade a low second lane is worth having as it is. Tier prices unchanged (dearer tiers cost pairs a path and specialists nothing). Cap 60 |
| The machine's name and words | `WORLD.md`: "Machine"; Scrap, Insight, Mk as proposals | Machine; gold, points and level, as the player confirmed |
| The setting's sentence "bolt on mortars, barbed wire, a scrap press, a signal mast" | `WORLD.md`, section 2 | Mortar, Scrap Press and Signal Mast match grade I of their lanes. "Barbed wire" does not: the lane is Cryo (confirmed by the player), so the sentence should say "a brine chiller" |
| Which lanes combine | The first contract: neighbours only | Every pair (the player's ruling). The catalogue is the other designers'; this document sets the prices and the checks (section 6) |
| Own support on own weapon | Build plan's open point | Yes, except Parts Depot and Prime Unit (section 5) |

---

## 12. Open questions for the player

The player has answered the ones about weapons per machine, the number of machines, more ages, the enemy and
the lane names. These are left.

**1. Is Focus enough for a machine with one mastery?**
Recommendation: yes for now. Its spare points make its weapon stronger, 2% each, and nothing else is special
about it.
- With Focus only, the one-mastery machine is the plain, strong choice and all the surprises are in the pairs.
- With "purist" nodes on top (a few strong nodes per lane that only a one-mastery machine may buy), it gets
  showpieces of its own. That is 24 more nodes to write and to balance, after the 84 combinations.

**2. May a build be changed during a run?**
Recommendation: yes, for free, with a short pause (2 seconds per refunded node, 10 at most).
- Free with a pause: players try things and nobody is locked into a mistake.
- For gold: builds become commitments and mistakes hurt. That is closer to a puzzle.

**3. How much should the game level for you?**
Recommendation: one tap per level with the build followed for you, plus "Level all" for a whole round.
- A switch "level this machine by itself" would remove even those taps, and with them the feeling of spending.

**4. One of each item per machine, or may items stack?**
Recommendation: one of each, five slots.
- One of each: every pick asks which machine gets it, and no machine is made of five copies of one item.
- Stacking: one machine can be pushed very far with whatever the run happens to offer. It is simpler to
  understand and it puts the run's power on one tile.

**5. Is 60 final?**
Recommendation: yes. Nothing raises a machine's cap: no item, no permanent upgrade, no late age.
- Then the choice inside a pair stays a choice in every run, and "Four Short" stays four short.
- If a rare reward may raise it (an epic item "+4 points on this machine"), long runs get one machine that
  breaks the rule. Exciting once; every balance number then has to cover it.

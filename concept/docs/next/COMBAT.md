# BFG, the next update: combat (tower identity and enemies in numbers)

Written by the COMBAT agent of the design round, 2026-12-12. Design only: nothing in the game was changed. Data:
`concept/docs/next/data/combat.json` (the same numbers as this report). Scratch work and the model:
`/tmp/claude-0/s/158573741181/scratchpad/next/combat/` (section 11 says how to re-run it).

What the owner asked, in his words: "towers must feel more unique regarding fire rate, damage, and so on" (and, earlier,
"most towers play quite similar"); and the table of weapons against enemies must "emerge primarily from the actual
weapon mechanics rather than hardcoded bonuses against named enemy archetypes". This report answers both with one set of
numbers: six weapon identities that differ by clear factors, and 13 enemies whose defences are numbers those identities
meet. The table of weapons against enemies is then computed, not written.

**In one paragraph.** Today the six weapons are three pairs of near-twins at level 1 (Missile, Railgun and Arc all fire
2.5 to 3 times a second for 110 to 160; Gunner and Beam both land 10 hits a second of 40 to 48), all reach 3 to 4
tiles, and the forms then pull every weapon into the same three shapes (a crowd form, a "one heavy hit a second" form,
a boss form). Armour is a cut of 0.35 reference hits, which takes 2% to 39% from today's hits: it tells no weapon apart.
The proposal: a fire-rate ladder of 12, 2.5, 1, 0.8 and 0.5 a second plus a continuous beam (24 times from Gunner to
Railgun), a damage-per-hit ladder of 40, 130, 340, 480 and 1,430 (36 times), ranges from 2.75 to 5.5 tiles, one
behaviour each (spray, lob, homing salvo, charged line, chain, heat), armour ignored and shield multipliers where the
weapon's nature gives one, and an armour scale twenty times today's (High = 8 reference hits) so that hit size matters.
Each weapon's damage is set by a model so its overall strength stays today's. The computed table then agrees with
the owner's matrix in 28 of 72 cells, is one step off in 43 and two steps off in one (today's weapons in the same
model: 23, 36 and 13). Every weapon has two or more clear strengths and two or more clear weaknesses, and none is best
against everything.

## 1. The audit: what the six weapons are today in numbers a player feels

### 1.1 The plain weapons (level 1; read from `src/rpg/data/weapons/*.ts`, confirmed by measurement)

| Weapon | Shots a second | Damage per hit | DPS on one target | Range (tiles) | Enemies one attack touches | Delivery | Armour ignored |
|---|---|---|---|---|---|---|---|
| Gunner | 10 | 48 | 480 | 3 | 1 | bullets, 0.07 s | 0 |
| Cannon | 1.5 | 240 | 360 | 3.5 | all within 1 tile (50%) | shell, 0.63 s, at the predicted point | 0 |
| Missile | 3 | 150 | 450 | 3.5 | all within 0.5 tile (50%) | homing, 4 tiles/s | 0 |
| Railgun | 2.5 | 160 | 400 | 4 | 3 in a line (-20% each) | instant line | 30% |
| Arc | 3 | 110 | 330 | 3 | 3 (two jumps at 70%) | instant bolt | 0 |
| Beam | 10 ticks | 40 a tick | 400 (to 640 hot) | 3.5 | 1 | continuous, heat +10%/s to +60% | 0 |

Measured (`feel.ts`, one tower at level 1 against a standing target): 509, 384, 473, 432, 352 and 639 damage a second;
first hit 0.07 s (Gunner), 0.63 s (Cannon), 0.57 s (Missile), at once (Railgun, Arc, Beam).

### 1.2 The 18 forms (measured at level 24, one standing target without armour, the balance tool's wish lists)

| Form | Hits a second | Damage per hit | DPS on one target | Range (tiles) | Of 12 packed enemies, touched | Hit in reference hits | Profile L24 crowd / armour / boss (thousands) |
|---|---|---|---|---|---|---|---|
| Gunner Gatling | 39.8 | 428 | 17,001 | 3 | 4.7 | 3.0 | 1299 / 232 / 294 |
| Gunner Autocannon | 6.6 | 3,068 | 20,246 | 3 | 1 | 21.2 | 409 / 593 / 725 |
| Gunner Sniper | 3 | 5,880 | 17,640 | 4.8 | 1.2 | 40.6 | 879 / 665 / 612 |
| Cannon Heavy Artillery | 1.75 | 10,832 | 18,957 | 3.5 | 12 | 74.7 | 1737 / 843 / 579 |
| Cannon Cluster | 17.2 | 170 | 2,929 | 3.5 | 12 | 1.2 | 1774 / 418 / 69 |
| Cannon Siege | 1.05 | 6,972 | 7,320 | 5.6 | 12 | 48.1 | 732 / 382 / 321 |
| Missile Swarm Launcher | 68.6 | 130 | 8,891 | 3.5 | 9.7 | 0.9 | 1539 / 394 / 157 |
| Missile Cruise | 1.05 | 5,116 | 5,372 | 4.9 | 10 | 35.3 | 1481 / 777 / 215 |
| Missile Seeker | 4.4 | 11,924 | 52,464 | 4.0 | 2 | 82.2 | 712 / 1429 / 1592 |
| Railgun Hypervelocity | 11.3 | 201 | 2,256 | 5.4 | 10 | 1.4 | 948 / 549 / 63 |
| Railgun Mass Driver | 1.4 | 3,708 | 5,191 | 4 | 2.6 | 25.6 | 434 / 428 / 156 |
| Railgun Multi-Rail | 7.5 | 1,356 | 10,170 | 4 | 5 | 9.4 | 614 / 515 / 295 |
| Arc Chain Lightning | 42 | 139 | 5,852 | 3 | 9.6 | 1.0 | 696 / 560 / 105 |
| Arc High Voltage | 2.6 | 5,275 | 13,452 | 3 | 2 | 36.4 | 446 / 567 / 336 |
| Arc Network | 4.5 | 165 | 743 | 3 | 4 | 1.1 | 623 / 351 / 15 |
| Beam Focused | 10 | 1,148 | 11,482 | 3.5 | 7 | 7.9 | 317 / 203 / 483 |
| Beam Sweeping | 14 | 373 | 5,218 | 3.5 | 7 | 2.6 | 1339 / 810 / 139 |
| Beam Pulsed | 1.75 | 18,267 | 31,967 | 3.5 | 1 | 126 | 576 / 592 / 890 |

The profile's three columns (`scripts/rpg-balance.ts profileOne`): damage dealt in 30 s by one tower against `crowd` (8
Grunts a second, 5 reference-DPS of health each, no armour), `armour` (a brute every 0.7 s, 30 reference-DPS, armour 0.35
of the reference hit) and `boss` (one standing boss with endless health, armour 0.3). "Hit in reference hits" is the
measured hit divided by `refHit` of the wave a level-24 tower meets (wave 31: 145).

### 1.3 Where two weapons are too alike

1. **Missile, Railgun and Arc are one weapon at level 1:** 3, 2.5 and 3 attacks a second of 150, 160 and 110, all at
   3 to 4 tiles. A player tells them apart by the colour of the line.
2. **Gunner and Beam:** both land 10 hits a second of 40 to 48 on one target; the Beam only heats up by 60%.
3. **The "one heavy hit a second" club** of forms: Pulsed Laser (1.75 hits/s), Mass Driver (1.4), Cruise (1.05),
   Siege (1.05), Heavy Artillery (1.75 with its blast). Five weapons, one rhythm.
4. **The stream club:** Gatling (40/s), Swarm Launcher (69 missiles/s), Chain Lightning (42 hits/s), Hypervelocity (11/s,
   as fast as a plain Gunner: a Railgun that fires like a machine gun).
5. **Range:** 13 of the 18 forms reach 3 to 4 tiles; the whole game spans 3 to 5.6.
6. **Every weapon has a crowd form, an armour form and a boss form** (`best`: Crowds / Armour / Bosses). So every weapon
   can become every role, and in each role the forms of different weapons converge. This is the deepest cause of "most
   towers play quite similar"; it is the structure the owner wants kept, so the answer is to keep each form inside its
   weapon's band (a Gunner form never fires slower than any Railgun form; a Railgun form never faster than any Gunner form).
7. **Defences tell nothing apart.** A brute's armour is 0.35 reference hits; today's smallest hits are 0.9 to 1.4
   reference hits (Swarm Launcher, Cluster, Chain Lightning, Network, Hypervelocity), so armour takes 25% to 39% of the
   smallest hits and 0.3% to 2% of the big ones. The Gatling carries a hand-made -30% against armour to make up for it:
   a bonus against a kind of enemy in all but name. Shields recover 3 s after the last hit: every weapon fires faster
   than that, so "keeping pressure on a shield" means nothing.

The same model as section 5 run on today's weapons against the proposed enemies gives a flat table: per weapon 7 to 10
of 13 cells are "+", two weapons have no "-" at all, and the spread of the table (standard deviation of the log of the cells) is 0.15 to 0.42 per weapon;
with the proposal it is 0.26 to 0.77 (`power.ts`). Two-step disagreements with the owner: 13 today, 1 proposed.

## 2. The identities

### 2.1 The ladders (level 1; a level-12+ tower multiplies these by its lanes and form)

| | Gunner | Arc | Missile | Cannon | Railgun | Beam |
|---|---|---|---|---|---|---|
| Attacks a second | **12** | 2.5 | 1 (2 every 2 s) | 0.8 | **0.5** | continuous |
| Damage per hit | **40** | 130 (jumps 65) | 340 | 480 | **1,430** | 62 to 156 a quarter second |
| DPS on one target | 480 | 325 | 340 | 384 | 715 | 250, rising to 625 in 3 s |
| Range (tiles) | 3 | **2.75** | 5 | 4 | **5.5** | 3.5 |
| One attack touches | 1 | 6 (5 jumps, 1.5 tiles) | 1 + blast 0.6 tile | 1 + blast 1 tile | 3 in a line | 1 |
| Delivery | bullets, at once | instant; jumps reach cloaked enemies | homing salvo, 3.5 tiles/s, turns to a new target | lobbed shell, 1.0 s, at the predicted point | instant line after a 0.5 s charge | beam that heats; keeps half the heat on a new target |
| Armour ignored | 0 | 0 | 0 | 0 | 40% | 0 |
| Shield multiplier | x1 | **x2** | x1 | x1 | **x0.5** | **x2** |
| May aim at a cloaked enemy | no | no (its jumps reach them) | yes | yes | no (its line passes them) | no |
| Was (rate / hit / range) | 10 / 48 / 3 | 3 / 110 / 3 | 3 / 150 / 3.5 | 1.5 / 240 / 3.5 | 2.5 / 160 / 4 | 10 / 40 / 3.5 |

Fire rate Gunner to Railgun: 24 times. Damage per hit: 36 times. Every damage number was set by the model (section 5.4)
so that the weapon's overall strength in the model equals today's; the shapes, not the totals, are the design.

### 2.2 Per weapon: what the player feels, what it costs

- **Gunner: "a hose of small bullets: it never wastes a shot and it hates armour."** 12 a second of 40 (was 10 of 48),
  3 tiles, finds a new target at once. Feels: the stream of tracer and small numbers; first shot the moment an enemy steps
  in; against plating the numbers shrink to a quarter. Costs: bullets 17% smaller, so it loses more to armour (on
  purpose). Strong: Swarm, Runner. Weak: Juggernaut, Bulwark.
- **Cannon: "slow lobbed shells that burst on a crowd and land where the enemy will be, even an invisible one."** 0.8 a
  second of 480 (was 1.5 of 240), blast 1 tile at 40%, 1.0 s flight in a high arc to the predicted point, 4 tiles, may
  aim at a cloaked enemy (it fires at a place). Feels: a deep boom every 1.25 s, numbers twice today's; a runner or a turn
  slips out of the blast. Costs: more overkill on small enemies; a shield recovers between shells. Strong: Grunt packs,
  Swarm, Phantom. Weak: Runner, Sentinel.
- **Missile Launcher: "pairs of guided missiles from far away that never miss and turn to a new target if theirs
  dies."** A salvo of 2 every 2 s, 340 each (was 3 a second of 150), blast 0.6 tile at 40%, 5 tiles, 3.5 tiles a second,
  may aim at a cloaked enemy. Feels: two curving trails, then two bursts; out-reaches everything but the Railgun.
  Costs: direct damage a second -24% (homing wastes nothing and the range buys time; the model keeps its strength).
  Strong: Swarm (Splitter on the line). Weak: Runner (it outruns the missiles). The least changed identity (see 9).
- **Railgun: "one enormous slug every two seconds through a line of enemies, from the longest range in the game."** 0.5 a
  second of 1,430 (was 2.5 of 160), pierces 3 (-20% each), 5.5 tiles, ignores 40% of armour (was 30%), shields take
  half, and after a pause the rails glow for 0.5 s before the first shot. Feels: glow, crack, one huge number, two
  seconds of nothing. Costs: massive overkill on small enemies (its damage had to rise x9 to keep its strength); in the
  model 27% weaker at wave 15 and 7% stronger at wave 80 (overkill shrinks as health grows). Strong: Juggernaut, Bulwark,
  Revenant. Weak: Swarm, Phantom, Splitter, Carrier.
- **Arc Emitter: "short-range lightning that needs neighbours: alone it is the weakest gun, in a crowd it lights up
  five."** 2.5 a second of 130 (was 3 of 110), 5 jumps at 50% within 1.5 tiles (was 2 at 70% within 2), the shortest
  reach (2.75 tiles), shields take double, jumps reach cloaked enemies. Feels: a white tree across the pack. Costs: range
  -8%; +44% damage with six enemies in reach, -2% on a lone one. Strong: Swarm, Runner, Guardian (its jumps reach the
  Guardian in the middle and its shield takes double). Weak: Juggernaut, Bulwark.
- **Beam Emitter: "a beam that locks on and heats up: it melts one big enemy and is lost in a crowd."** 250 a second,
  heat +50% a second up to +150% (625 a second after 3 s; was 400, +10%/s to +60%), keeps half its heat on a new target,
  shields take double, armour counted once a quarter second. Feels: a thin line that thickens and turns white in three
  seconds; numbers climb while it holds. Costs: cold damage -38%, hot -2%. Strong: Runner (never misses), Sentinel.
  Weak: Swarm, Bulwark (a cold packet is smaller than the plating), Phantom (loses target and heat every 2.5 s).

### 2.3 The forms, now and next (level-1 equivalents: the plain weapon times the form's multipliers)

| Form | Now: rate / hit / range | Next: rate / hit / range | The change and what it is for |
|---|---|---|---|
| Gatling | 15 to 22.5 / 168 / 3 | **18 to 30** / 104 / 3 | spins up in 1.5 s to 30 a second; its own -30% against armour goes (the armour scale does that now) |
| Autocannon | 5.5 / 720 / 3 | 6 / 620 / 3 | kept: already the Gunner's armour answer (40% ignored, stun rounds) |
| Sniper | 3 / 528 / 4.8 | 2.4 / 780 / 4.5 | harder shots, a little shorter so the Railgun keeps the longest reach; still 5x the Railgun's rate |
| Heavy Artillery | 0.75 / 624 (x10 impact) / 3.5 | **0.5** / 1,780 (x10) / 4 | one shell in two seconds, 1.2 s flight, ignores armour, stuns 0.4 s |
| Cluster Cannon | 1.9 / 240 / 3.5 | 1 / 430 / 4 | half the shells, each nearly twice as big; 8 bomblets |
| Siege Cannon | 1.05 / 1,560 / 5.6 | 0.9 / 2,460 / 6 | longest shells, 1.3 s flight, +12% per tile flown beyond 2 |
| Swarm Launcher | 10.5 / 120 / 3.5 | 5.6 (salvos of 4) / 150 / 5 | salvos instead of a stream, so it reads as rockets, not a second Gatling |
| Cruise Missile | 0.9 / 1,200 / 4.9 | **0.45** / 1,900 / **7** | one slow missile every two seconds from the longest range in the game, at the toughest enemy |
| Seeker Battery | 2.25 / 2,400 / 3.5 | 1.8 (salvos of 3) / 1,560 / 5 | trimmed by a quarter of its strength: it measured 5 to 10x the boss damage of other boss forms (balance report 6, open) |
| Hypervelocity | 8.75 / 80 / 5 | **1** / 530 / 6.9 | today a Railgun that fires like a Gunner; now one line a second through the whole lane |
| Mass Driver | 1.1 / 1,120 / 4 | **0.5** / 3,600 / 5.5 | the slow end: one slug in two seconds, three times today's, 0.8 s charge, ignores all armour |
| Multi-Rail | 2.5 / 160 x3 / 4 | 0.8 / 530 x3 / 5.5 | three rails cross at the target, a third of the rate |
| Chain Lightning | 3 / 82 / 3 | 2.5 / 105 / 2.75 | 8 jumps at 50%, each +90% of the hit more: the best crowd weapon and the worst boss weapon |
| High Voltage | 2.1 / 550 / 3 | 1.75 / 600 / 2.75 | 2 jumps at 80%; the Arc's answer to plating (Bulwark + where the plain Arc is -) |
| Arc Network | 2.25 / 94 / 3 | 1.9 / 107 / 2.75 | 5 jumps, links 520% a second (damage over time: no armour) |
| Sweeping Laser | 800 a second, +30% heat | 540 a second, +75% heat | fans to 3 more at full damage; keeps half its heat |
| Pulsed Laser | 1.5 pulses / 2,600 | **2** pulses / 1,440 | today one more "heavy hit a second"; now a stuttering beam, 4x the Railgun's rate |
| Focused Laser | 1,360 a second, full heat in 18 s | 760 a second, **full heat in 3.7 s** (4,260 a second) | no player sees an 18-second ramp; three and a half seconds they do |

The bands: Gunner forms 2.4 to 30 attacks a second; Arc 1.75 to 2.5; Missile 0.45 to 5.6 missiles (in salvos); Cannon
0.5 to 1; Railgun 0.5 to 1; Beam continuous (Pulsed 2). Cannon and Railgun share a band; they differ in delivery
(a lobbed shell that can miss, a blast, cloaked targets; against an instant line that pierces and ignores armour).

### 2.4 Rules for every weapon (so the table comes from mechanics)

- **No weapon has a bonus against a named enemy.** Two of today's soft ones go: the Gatling's -30% against armoured enemies
  (the armour scale does it) and the Sniper's +50% against "champions and bosses" (`gunner.bossDamage`) should become a
  bonus against enemies above some health, or go (a question for the owner, section 10).
- **Shield multipliers** follow the delivery: energy (Arc, Beam, Pulsed) x2, a kinetic slug (Railgun) x0.5, everything
  else x1. A player reads it from the weapon card ("Shields: double damage").
- **Cloaked enemies:** weapons that fire at a place (Cannon, Missile) may aim at a cloaked enemy; weapons that fire at an
  enemy (Gunner, Railgun, Arc's first strike, Beam) may not, but what they already sent (a slug's line, an Arc's jumps,
  a missile in flight, a burn) still hits.
- **Charge:** only the Railgun has one (0.5 s, Mass Driver 0.8 s), and only after a pause: a Railgun that keeps finding
  targets fires every two seconds. A charge that restarted on every target would make it useless against Phantoms and
  in crowds and is harder to read.

## 3. The enemies in numbers

Units as `KINDS` in `rules.ts`: health as a weight (a Grunt is 1; the wave's health is spread by weight, so a Grunt has
11.9, 20.2 and 35.8 reference hits at waves 15, 40 and 80); speed in tiles a second before the wave's speed growth
(`speedScale`, up to x1.4); armour in reference hits of the wave (`refHit(w)`); shield as a share of health;
regeneration as a share of health a second.

| Archetype | Family | Was | Health | Speed (tiles/s) | Armour | Shield | Regen | Special (numbers) | Threat (computed / first proposal / spec) |
|---|---|---|---|---|---|---|---|---|---|
| Grunt | standard | mite | 1 | 1 (0.8) | 0 | 0 | 0 | none | 1 / 1 / 1 |
| Swarm | standard | swarmling | 0.1 | 1.2 (0.96) | 0 | 0 | 0 | packs of 30 to 60 shoulder to shoulder | 0.29 / 0.3 / 0.1 |
| Runner | standard | runner | 0.5 | 2.5 (2.0) | 0 | 0 | 0 | runs in single file | 2.06 / 2 / 1.5 |
| Juggernaut | heavy | (new) | 8 | 0.4 (0.32) | Low 1 | 0 | 0 | thin plating over eight Grunts of health | 3.47 / 3.5 / 10 |
| Bulwark | heavy | brute | 2.5 | 0.6 (0.48) | High 8 | 0 | 0 | heavy plating | 3.36 / 3.5 / 5 |
| Sentinel | energy | shield | 1.5 | 0.8 (0.64) | 0 | High 1.0 | 0 | shield recovers 1 s after the last hit, 50% a second | 2.76 / 3 / 4 |
| Revenant | energy | (new) | 2 | 0.8 (0.64) | 0 | 0 | 8% a second | repairs itself, never above full | 2.29 / 2.3 / 4 |
| Phantom | energy | (new) | 1 | 1.3 (1.04) | 0 | 0 | 0 | visible 2.5 s, cloaked 2.5 s, a group in one rhythm | 2.41 / 2.5 / 2.5 |
| Splitter | spawner | splitter | 1.5 | 0.8 (0.64) | 0 | 0 | 0 | 3 Splitlings of 0.3 at 0.64 tiles/s where it dies | 2.42 / 2.5 / 3 |
| Carrier | spawner | (new) | 3 | 0.7 (0.56) | Low 1 | 0 | 0 | 8 spawn of 0.1 at 0.64 tiles/s at and behind it | 4.78 / 5 / 5 |
| Broodmother | spawner | (new) | 4 | 0.5 (0.4) | Low 1 | 0 | 0 | 2 Broodlings (0.1, 0.6 tiles/s) behind it every 2.5 s, 12 at most | 4.85 / 5 / 8 |
| Medic | support | healer | 0.8 | 1 (0.8) | 0 | 0 | 0 | every 1 s heals the 4 most hurt within 2 tiles by 12%; not itself | 4.1 (marginal) / 4 / 3 |
| Guardian | support | (new) | 2 | 0.7 (0.56) | Medium 4 | Medium 0.5 | 0 | enemies within 1.5 tiles take 35% less (not itself; one aura) | 8.3 (marginal) / 7.5 / 5 |

Words to numbers: armour None 0, Low 1, Medium 4, High 8 reference hits (today's brute: 0.35); shield Medium 0.5,
High 1.0 of health. What armour means at a fitting level (the model's hits, section 5.2): a Gunner bullet is about 2.75
reference hits, an Arc bolt 8.9 (jumps 4.5), a Missile 23, a Cannon shell 33 (blast 13), a Railgun slug 98, a Beam's
quarter second 4.3 cold to 10.7 hot. Against High plating the Gunner and the Arc fall to the floor (25%), the Beam
deals 25% cold and hot alike (its Pulsed Laser passes), the Missile 65%, the Cannon 76% (its blast 40%), the Railgun 95%.

Offspring (specification section 8): never faster than the Grunt's 0.8 tiles a second (Splitlings and Carrier spawn
0.64, Broodlings 0.6), spawned at or behind the parent, targetable at once, never spawning again, counted in the parent's
threat (Splitter: offspring are 60% of its own health; Carrier 27%; Broodmother 30%). An area hit that kills a Carrier does
not hit the spawn released by that death.

Threat: "computed" is the power a tower needs per enemy of this kind, against the power it needs per Grunt, geometric
mean over the six weapons at wave 40 (waves 15 and 80 within 15%, except the Swarm: 0.45, 0.29, 0.21, because one
bullet per Swarm unit is cheap only once a Grunt takes many bullets). For the Medic and the Guardian it is the extra
power their presence costs a convoy. The model is one tower; a slow enemy is also under fire from more towers along a
real lane, which the single-tower window already counts. WAVES owns the final costs; the biggest gaps to the
specification's illustrative costs: the Juggernaut (3.5, not 10: it is slow, so towers have a long time on it), the
Swarm (0.3, not 0.1: every unit still costs a whole shot) and the Guardian (7.5, not 5: its aura protects the escort).

## 4. The formula

- **Armour, per hit:** `dealt = max(raw x 0.25, raw - armour x (1 - armour ignored))`, `armour = archetype armour x
  refHit(wave)`. Shred (today's Shredder, Armour Crack) cuts the armour first, at most 75% (today's `CAPS.shred`).
- **Beams:** armour is counted once a quarter second on the damage of that quarter second, whatever the tick rate (the
  specification asks that armour not depend on the tick). Pulses are hits.
- **Damage over time** (burning, links, zones, the elements' ticks) ignores armour, as today (`DOT_LIKE` in `fight.ts`).
  This makes every burn a full answer to plating; ELEMENTS should size burns knowing it (section 9).
- **Shields:** a hit meets the shield first; the shield takes `raw x shield multiplier` and armour does not apply to it;
  what is left of the hit goes on to health and meets the armour there. A shield recovers **1 s** after the last hit from
  any tower, **50%** of its full size a second (today 3 s and 25%: no weapon fired slowly enough to notice).
- **Regeneration:** a share of maximum health a second, never above maximum, at most 10% a second on any enemy
  (modifiers included).
- **Resistance** (the Guardian's aura, the Resistant modifier): a proportional cut; auras do not stack (the strongest
  applies); all resistance together at most 50%. A Guardian's own aura does not cover itself.
- **Status resistance:** shortens slows, stuns and burns by a share, at most 50%, never immune.
- **Caps** (with today's): armour floor 0.25; armour ignored at most 100%; shred 75%; extra damage taken +100%
  (`CAPS.damageTaken`); resistance 50%; regeneration 10%/s; status resistance 50%; shield multipliers 0.5 to 2.

## 5. How the table was computed

### 5.1 The model

`model.ts` (about 350 lines, in the scratch folder): one tower 0.6 tiles beside a straight lane; a typical group of one
archetype walks through its range at the wave's speed; the tower fires by its numbers (rate, hit, range, travel time,
lobbed shells with a lead error of 35% of what the target walks in flight, homing with a chase, salvos, charge, blast,
bomblets, chain jumps with growth, pierce along the lane, beam heat and quarter-second packets, ricochet, crit, stun,
marks, links, cloak, offspring, broods, heals, auras, regeneration, shields with their pause). It is not the game's
fight; it has exactly the mechanics the table is about and nothing else. Groups: 12 Grunts in two files, 40 Swarm in
three, 8 Runners in single file, 3 Juggernauts, 3 Bulwarks, 4 Sentinels, 4 Revenants, 8 Phantoms (one rhythm), 4
Splitters, 2 Carriers, 1 Broodmother, a Medic behind a convoy of 4 Grunts and a Juggernaut, a Guardian in the middle of
4 Grunts and a Bulwark. Default targeting ("first"); no player picks Support targeting in the table.

### 5.2 The tower of a fitting level

Waves 15, 40 and 80 (towers on the pace: levels 14, 27 and 40). A plain weapon hits for (level-1 hit / 48) x 3.3
reference hits at 1.5 x its level-1 rate (its single-target damage is then about 5 x the reference DPS, what a form-level
tower measures); a form hits for (its level-1-equivalent hit / 48) x 1.1 reference hits (measured: today's forms at
level 24 hit for 0.8 to 1.4 x that). Health per Grunt: 11.9, 20.2 and 35.8 reference hits (`waveHp / count`).

### 5.3 The rule

For each weapon and group, the fire-rate multiplier `m` the tower needs so that at most 5% of the group's health
(shields and offspring counted) gets past it. Efficiency = group health / (m x group speed): raw health and speed cancel.
Then the table is double-centred: each weapon's column is divided by its own geometric mean over the 11 non-support
archetypes (weapons are balanced to equal overall strength), each row by the geometric mean of the six plain weapons
(enemies cost what they cost). Support rows are the escort with the Medic or Guardian against the escort alone. A cell
is the mean over the three waves: **++ at 1.3 or more, + from 0.9, ~ from 0.7, - under 0.7.** So "+" means "as good as
this weapon is on average", "++" "clearly better here than its average, compared with the other weapons".

### 5.4 Strength kept

`calibrate.ts` scaled each proposed weapon's and form's damage until its overall strength in the model (geometric mean
of health removed per unit of fire over all archetypes and the three waves) equals today's same weapon or form, within
3% (checked again after rounding: 0.97 to 1.03 for all 24 columns). The rounded numbers are in section 2. Per wave, over
the 11 non-support archetypes (next / today, waves 15 / 40 / 80): Gunner 0.98 / 1.00 / 0.99, Cannon 0.98 / 0.90 / 0.97,
Missile 0.84 / 0.88 / 1.08, Railgun 0.73 / 0.92 / 1.07, Arc 1.02 / 1.06 / 1.04, Beam 0.91 / 0.94 / 1.02. Slow weapons
come out weaker early and stronger late because overkill shrinks as health grows: the boards must check the early run.
The Seeker Battery was set to 75% of today's on purpose.

## 6. The computed table (plain weapons; the value is the mean over waves 15, 40, 80)

| | Gunner | Cannon | Missile | Arc | Beam | Railgun |
|---|---|---|---|---|---|---|
| Grunt | + 0.91 | ++ 1.35 | + 0.96 | + 1.28 | ~ 0.77 | ~ 0.85 |
| Swarm | ++ 1.45 | ++ 2.15 | ++ 1.80 | ++ 1.43 | - 0.64 | - 0.19 |
| Runner | ++ 2.16 | - 0.22 | - 0.63 | ++ 2.40 | ++ 1.61 | ~ 0.85 |
| Juggernaut | - 0.69 | ~ 0.81 | ~ 0.75 | - 0.68 | + 1.27 | ++ 2.76 |
| Bulwark | - 0.55 | + 1.05 | + 1.07 | - 0.42 | - 0.70 | ++ 5.55 |
| Sentinel | + 0.97 | - 0.67 | ~ 0.75 | + 1.20 | ++ 1.50 | + 1.13 |
| Revenant | + 0.99 | ~ 0.83 | ~ 0.90 | ~ 0.70 | + 1.13 | ++ 1.71 |
| Phantom | ~ 0.88 | ++ 1.96 | + 1.08 | + 1.22 | - 0.67 | - 0.66 |
| Splitter | + 1.01 | + 1.19 | + 1.30 | + 1.22 | ~ 0.84 | - 0.62 |
| Carrier | + 1.14 | + 1.23 | + 1.14 | + 0.90 | + 1.19 | - 0.59 |
| Broodmother | + 0.95 | + 1.14 | + 1.07 | ~ 0.71 | + 1.24 | + 0.99 |
| Medic | ~ 0.79 | + 1.06 | + 1.04 | + 1.11 | ~ 0.87 | + 1.20 |
| Guardian | + 0.91 | ~ 0.79 | ~ 0.89 | ++ 1.33 | + 1.03 | + 1.14 |

(Splitter / Missile is 1.296, just under the ++ line. The JSON has every value and every wave.) Per weapon, ++ / -: Gunner Swarm, Runner / Juggernaut, Bulwark. Cannon Grunt, Swarm, Phantom / Runner,
Sentinel. Missile Swarm / Runner. Arc Swarm, Runner, Guardian / Juggernaut, Bulwark. Beam Runner, Sentinel / Swarm,
Bulwark, Phantom. Railgun Juggernaut, Bulwark, Revenant / Swarm, Phantom, Splitter, Carrier. None is ++ in more than
three rows; none lacks a -.

**Plasma** (not a weapon here; the lead's working assumption). If it became a seventh weapon its natural numbers would
be: about 1.5 bolts a second of about 250, range 3.5, shields x2, a burning pool of 1 tile for 3 s on impact (damage
over time: no armour, hits cloaked enemies). With today's rule that damage over time ignores armour it would be strong
against Bulwarks, where the owner puts "~": a Plasma weapon would need the rule that damage over time meets armour once a
second. As elements, the same parts are Burn (the pool) and an energy element (the shield multiplier).

### 6.1 The forms (sign only; values in `matrixForms` and the model's output)

| | Gatling | Autocannon | Sniper | Heavy Art. | Cluster | Siege | Swarm L. | Cruise | Seeker | Hyperv. | Mass Dr. | Multi-Rail | Chain L. | High V. | Network | Sweeping | Pulsed | Focused |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Grunt | + | ~ | ~ | + | ++ | + | ++ | + | ~ | ++ | ~ | ~ | ++ | + | ++ | + | ~ | - |
| Swarm | ++ | - | - | ++ | ++ | + | ++ | + | - | ++ | - | - | ++ | - | + | + | - | - |
| Runner | ++ | ++ | ++ | - | - | - | ~ | - | ++ | ++ | ~ | + | ++ | ++ | ++ | ++ | + | + |
| Juggernaut | - | ++ | ++ | ++ | - | + | - | + | + | + | ++ | ++ | - | + | - | ~ | ++ | ++ |
| Bulwark | - | ++ | ++ | ++ | - | ++ | - | ++ | ++ | + | ++ | ++ | - | + | ++ | - | ++ | ++ |
| Sentinel | + | + | + | - | + | ~ | + | + | + | - | + | ~ | + | + | ++ | ++ | ++ | ++ |
| Revenant | + | + | + | - | ~ | + | + | + | ++ | - | ++ | + | - | ~ | + | ~ | ++ | + |
| Phantom | + | + | + | ++ | ++ | ++ | ++ | ++ | ++ | ++ | - | ~ | ++ | + | ++ | + | + | - |
| Splitter | + | ~ | ~ | - | ++ | + | + | + | + | ~ | - | ~ | ++ | + | ++ | + | - | - |
| Carrier | + | + | + | ++ | ~ | ++ | - | + | ~ | + | - | + | - | + | + | + | ~ | + |
| Broodmother | ~ | + | + | + | ~ | + | ~ | + | ~ | - | + | + | - | ~ | - | - | ++ | ++ |
| Medic | + | ~ | ~ | + | + | + | + | + | + | + | + | + | + | + | ++ | + | ~ | + |
| Guardian | + | + | + | - | + | ++ | ++ | + | ~ | ~ | ++ | ~ | ++ | ~ | ++ | ++ | + | ~ |

What the forms do to the plain weapon's weaknesses (the specification: "masteries compensate or amplify"): the
Gunner's Autocannon and Sniper turn its plating weakness into ++; the Arc's High Voltage turns Bulwark from - to +; the
Beam's Pulsed and Focused Lasers turn Bulwark into ++; the Railgun's Hypervelocity turns Swarm and Phantom into ++; the
Cannon's Siege turns Sentinel from - to ~ and its Heavy Artillery turns the Juggernaut into ++; the Missile's Seeker
Battery turns the Runner into ++. Each form also has its own -: the Gatling is now the worst answer to plating, the
Chain Lightning the worst to a lone big enemy, the Focused Laser the worst to a crowd.

## 7. Where the computed table differs from the owner's (section 6.1 of the specification)

Reading of the owner's "Arc / Beam" column: a cell without a footnote is both; ¹ (Arc or chain builds) is the Arc's,
² (Beam or sustained builds) the Beam's, and the other profile's cell is not rated by the owner. Of the 72 cells the owner
rated: 28 the same, 43 one step apart, 1 two steps (`differsFromOwner` in the JSON has all 49 cells with a sign
different from the owner's, footnote cells included, each with its reason). By kind:

1. **The scale (about 20 cells).** The owner's table has many ++ in one row (Splitter, Carrier, Broodmother: four or five
   ++ each). On a scale where ++ means "better here than the other weapons", a row cannot hold five. The direction is
   the same (area weapons and the Gunner over the Railgun) and the computed values sit between 1.0 and 1.3. I recommend
   the owner reads his ++ in those rows as "+ and better than the Railgun".
2. **Where I changed numbers until the owner's sign came out** (and it did): the Gunner against the Juggernaut (thin
   plating, Low 1: the Gunner falls to - where the owner has ~, one step under); the Railgun against Sentinels (shield
   x0.5: + at waves 15 and 40, ~ from wave 60 on); the Phantom row (one rhythm for the group: Cannon ++, Beam and
   Railgun -); the Runner row (single file, missile chase, lobbed shells: Cannon -, Missile -); the Revenant (8% a second:
   Railgun ++); Bulwark (High 8: Gunner and Arc -, Railgun ++).
3. **Where I recommend the owner's cell changes:**
   - Arc against the Runner (+ -> ++) and Beam against the Runner (+ -> ++): instant weapons are the natural answer to a
     short window.
   - Arc against the Bulwark (~ -> -): small jolts against plating; High Voltage and Arc Network are the Arc's answer.
   - Arc against the Phantom (~ -> +): its jumps reach cloaked Phantoms, which the specification allows ("not acquired as
     a direct target").
   - Beam against the Phantom (~ -> -): the beam loses target and heat every 2.5 s, the opposite of what it is for.
   - Cannon and Missile against the Juggernaut (+ -> ~): a single big enemy wastes the blast; the specification's own
     text names "high-damage Missile builds", i.e. Cruise and Seeker (+, ++), and Heavy Artillery is ++.
   - Cannon against the Grunt (+ -> ++): Grunts come in dense packs; the Cannon is the pack weapon.
4. **Where the owner's sign would need a mechanic I do not recommend:**
   - Gunner against the Phantom (owner -, computed ~): a target-acquire delay would make it -, and would hurt the
     Gunner's identity (first shot at once).
   - Railgun against the Medic and the Guardian (owner ++, computed +): with the default targeting the Railgun shoots the
     front of a convoy. The Medic costs the Railgun nothing (it is the only weapon a Medic does not slow), and with
     Support targeting it is the clear counter; the Guardian's shield takes half a slug, which is what makes the
     Sentinel row right. The owner's ++ is the Railgun with Support targeting.
   - Beam against the Guardian (owner ++, computed +): the Beam's quarter-second packets lose to the Guardian's plating;
     the Sweeping Laser is ++.
5. **The one two-step difference:** Arc against the Broodmother (owner ++, computed ~, 0.71): the Broodmother walks
   behind its brood and the Arc reaches 2.75 tiles, so its bolts are spent on Broodlings. A longer Arc range would fix it
   and undo the Arc's short-range identity; I recommend the owner's cell becomes ~ (High Voltage ~, Chain Lightning -).

## 8. What a second weapon or an element would have to add (one line each; ELEMENTS designs the elements)

The second weapons are today's (Rapid, Explosive, Homing, Piercing, Charged, Lock-on); the elements are the working set
(Burn, Corrosion, Shock, Frost).

- **Gunner** (weak: plating): Piercing (Railgun: 20% armour ignored) or Charged (Arc's discharges are big hits);
  element Corrosion (armour shred) or Burn (damage over time ignores armour).
- **Cannon** (weak: Runner, Sentinel): Homing (shells that steer) or Frost (a slowed runner stays in the blast) for
  runners; Rapid or Shock (a shield multiplier) for Sentinels.
- **Missile** (weak: Runner; only ~ against big single enemies): Frost (runners slowed into its missiles); Lock-on for
  sustained single-target pressure.
- **Railgun** (weak: Swarm, Phantom, Splitter, Carrier): Explosive (each pierced enemy bursts: blasts hit cloaked and
  small enemies) or Charged (lightning along the line); element Burn (spreads over a crowd).
- **Arc** (weak: Juggernaut, Bulwark): Piercing or Lock-on; element Corrosion; its own High Voltage form.
- **Beam** (weak: Swarm, Bulwark, Phantom): Explosive (its existing pressure synergies); element Burn (spreads, and
  ignores armour); Phantom: anything with area (Explosive, Charged).

Note for ELEMENTS: with "damage over time ignores armour", Burn is a full answer to plating for every weapon; with shield
multipliers in place, Shock as "x2 against shields" would make the Gunner an energy weapon (a clean way to cover its
Sentinel row). Frost is the answer to the Runner for the slow weapons (Cannon, Missile, Railgun).

## 9. What I decided, what I am unsure of, questions for the owner

### Decided

- Six identities on two ladders (fire rate 12 / 2.5 / 1 / 0.8 / 0.5 / continuous; hit 40 / 130 / 340 / 480 / 1,430),
  ranges 2.75 to 5.5 tiles, one behaviour each; forms kept in kind and moved into their weapon's band.
- Armour twenty times today's scale (None 0, Low 1, Medium 4, High 8 reference hits), floor 25% unchanged; shields
  recover after 1 s (was 3), 50% a second; shield multipliers x2 energy, x0.5 slug; beams meet armour once a quarter
  second; damage over time ignores armour as today; resistance at most 50%, auras do not stack; regeneration at most
  10% a second.
- The 13 archetypes' numbers (section 3), offspring never faster than the Grunt.
- The table is computed by one written rule; 28 cells agree with the owner, 43 are one step off, 1 two steps.
- Every proposed damage number keeps the weapon's overall strength in the model (within 3%; Seeker deliberately -25%).
- Drop the Gatling's -30% against armour (the armour scale does it). First threat costs for WAVES (section 3).

### Unsure

- **The model is not the game.** It is one tower, one group, a straight lane, no lanes or pairings bought. Its ratings
  are the shape; the boards (`rpg-balance.ts board`) must confirm the strength, especially early in the run, where the
  slow weapons come out 14% to 27% weaker at wave 15 in the model (Railgun 0.73, Mass Driver 0.81, Missile 0.84,
  Cruise 0.85, Hypervelocity 0.85, Multi-Rail 0.86).
- **The Railgun's single-target damage rises 79% at level 1** (715 a second, was 400): the boss column of the profile
  will show it. It is the boss weapon by the owner's own list; the boards decide whether bosses need more health.
- **The Missile is the least changed identity** (its spread in the table did not grow). Salvos, homing and range read
  well, but it has one ++ and one -. A further step would be a lock-on delay before a salvo (bad against Runners, good
  for big enemies); I did not take it to keep the weapon simple.
- **The Arc Network** comes out ++ in eight rows: links ignore armour and reach cloaked enemies. Calibrated to today's
  strength, but it may be undervalued today and overvalued here.
- The Pulsed and Focused Lasers now share most of their rows; the Pulsed Laser could keep its "one heavy pulse" if the
  owner prefers it to the stuttering beam.
- The hit-size assumptions (3.3 reference hits per 48 for plain weapons, 1.1 for forms) set how hard armour bites; if
  the boards show armour biting too little or too much, change the armour words' numbers, not the weapons.

### Questions only the owner can answer (with my recommendation)

1. **Is the rating rule right: ++ means "clearly better here than the other weapons", so a row holds at most two or
   three ++?** Recommendation: yes; read the owner's Splitter, Carrier and Broodmother rows as "everyone but the Railgun".
2. **The cells I recommend changing** (section 7.3 and 7.5: Arc and Beam against Runners ++, Arc against Bulwark -, Arc
   against Phantom +, Beam against Phantom -, Cannon and Missile against Juggernaut ~, Cannon against Grunt ++, Arc
   against Broodmother ~). Recommendation: accept; each comes from a mechanic the player can see.
3. **The Railgun gets slower and harder (one slug every two seconds, 36 times a Gunner bullet).** Recommendation: yes;
   it is the clearest single answer to "towers must feel more unique". The cost is a weaker early Railgun.
4. **Armour becomes a real defence (High = 8 reference hits, today 0.35).** A plain Gunner against a Bulwark deals a
   quarter. Recommendation: yes, with the Autocannon, Sniper, Corrosion and Piercing as the visible answers.
5. **Remove the Sniper's "+50% against champions and bosses"** (a bonus against named enemies) or make it "+50%
   against enemies with more than 5 Grunts of health"? Recommendation: the second; the same for any other such bonus.
6. **If Plasma becomes a seventh weapon**, damage over time should meet armour once a second; otherwise Plasma (and the
   Burn element) beat Bulwarks, where the owner wants Plasma "~". Recommendation: keep Plasma as an element and keep
   today's rule.

## 10. Files

- `concept/docs/next/data/combat.json`: weapons (now, measured, next, feel, strong, weak, forms), archetypes, formula,
  rule, `matrix` (signs), `matrixValues`, `matrixWaves` (15 / 40 / 80), `matrixForms`, `matrixNow` (today's weapons
  in the same model), `differsFromOwner` (with reasons).
- Scratch (`/tmp/claude-0/s/158573741181/scratchpad/next/combat/`): `model.ts` (the model), `data.ts` (today's and
  proposed weapons, archetypes, the owner's matrix), `run.ts` (`bun run.ts next all`), `rate.ts` (the rule),
  `calibrate.ts` (strength kept), `power.ts`, `diffs.ts`, `report.ts`, `build.ts` (writes the JSON), `feel.ts` and
  `profile.json` (the measurements of section 1; run from `/home/user/td`). Re-run: `cd` to the scratch folder,
  `bun run.ts next all && bun rate.ts res-next-all.json && bun run.ts now all && bun rate.ts res-now-all.json && bun build.ts`.

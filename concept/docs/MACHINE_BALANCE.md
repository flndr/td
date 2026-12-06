# Machine game: balance of a first run

Written by the machine-balance agent on 2026-12-06. **Status: stopped, not finished.** The owner is rethinking the
combinations and the mastery types, so tuning was stopped by the lead while the health curve of waves 20 and later
was still being fitted. This file says what is in the game, what was measured last, what was planned next and how
to run the bots. Nothing here uses permanent upgrades: every figure is a first run.

## 1. What was asked

The first published machine game ended the owner's first run at wave 10 after 79 seconds; with no machine at all
the gate fell at wave 5 after about a minute. Targets, set by the lead:

| | Target |
|---|---|
| T1 | `idle` (builds nothing) falls around wave 8 to 10 and not before 90 seconds at 1x; `passive` (the starting machines, never levelled) holds until about wave 15 to 20 |
| T2 | `casual` ends between waves 50 and 90; `careful` between 90 and 150 |
| T3 | Pressure is felt but gentle: `casual` loses a little gate strength most waves from about wave 15; no ten waves in which nothing reaches the second half of the lane; from the first leak to the fall at least 12 waves |
| T4 | Gold always has a use: `careful` never sits on gold for more than two waves; the starting gold buys a real start |
| T5 | The first ten waves teach: a level every wave or two, the first item pick by wave 3 or 4, a second mastery by about wave 6 to 10, the first combination node by about wave 12 to 20 |
| T6 | `greedy` (one machine) and `careful` (several) both work, within about 25 waves of each other |

Rulings and requests that came during the work (the lead, after the first playtest, `PLAYTEST_MACHINES_1.md`):

- The machine game's ages are **30 waves**, not 60: Industrial 1 to 30, Modern 31 to 60, Future from 61. A casual
  first run should see the Modern Age and buy a rank II combination; a careful one the Future and rank III.
- Decide whether the wave timer should wait while the road is crowded (playtest M1).
- Set the pace of item picks so that a pick is an event, and give every run its own seed (playtest M4).
- Say which preset should be the default build of a new machine (playtest B1).

## 2. What is in the game now

Everything is behind the machine game's clock (`machineClock(clock)` in `src/config.ts`, the flag `mm` in
`src/game.ts`). The tower game reads none of it. Proof: the fixed-seed runs of
`/tmp/claude-0/s/158573741181/scratchpad/sim-stage0/det.ts` are the same, row for row, on the tree as it is and on
a copy with every machine-mode edit taken out again (28 rows, compared on 2026-12-06). They are **not** the same
as `det.s1.txt` any more: the masteries pass changed the family bases and tier numbers that the tower game
shares (the Shooter is 32 damage 8 times a second now). That difference is not from this work.

### 2.1 The numbers (`MACHINE` in `src/config.ts`, unless another file is named)

| Number | Was | Is | Why |
|---|---|---|---|
| Starting gold (`startGold`) | 320 (two machines and nothing else) | 1,000 | Two machines at levels 4 and 3 (Signal Gun: grade II and Double Shot on the first), or one machine at level 6. T4 |
| Wave size (`size`) | the tower game's: 63, 87, 94, 115, 201 enemies in waves 1 to 5 | x0.19 at wave 1, x0.18 at 5, x0.4 at 10, x1 from wave 20: 12, 16, 17, 21, 36 enemies in waves 1 to 5 | An empty board must not lose the gate in the first 90 seconds: the first five waves together are about one gate's worth (102 enemies). T1 |
| Most enemies in a wave (`maxCount`) | 650 from wave 15 (the first horde) | 40 at wave 1, 110 at 10, 180 at 15, 260 at 20, 400 at 30, 550 at 45, 650 from 60 | The horde of wave 15 was 650 swarmlings: a wall for any board without area damage, whatever the health. Past the cap a wave's enemies are tougher instead of more, as in the tower game |
| Kill gold of a capped wave | falls with the cap (a horde paid a sixth of a normal wave) | each enemy of a capped wave pays as much more as it is tougher: a wave's gold does not fall with the cap | A level every wave or two needs waves that pay alike |
| Kill gold (`gold`, `bossGold`) | the tower game's `goldScale`: wave 1 paid 35, wave 5 99, wave 10 583 | own curve: waves 1 to 9 pay 170 to 340 each and wave 10 with its champion 860 (3,350 in all with the clear bonus); then about 2,000 a wave at 20, 6,500 at 30, 28,000 at 45, 165,000 at 60, 1.7 million at 95 | Early: about one level per wave (T5). Later: fitted to the 30-wave ages and the level price, so that a board of six to twelve machines is near the level caps at about waves 30, 60 and 95. Champions pay 0.6 of the regular factor from wave 20 |
| Level price (`levelGold` in `src/mastery/data/rules.ts`) | 100 x 1.17 per level (fitted to 60-wave ages) | 100 x 1.15 | With 30-wave ages 20 levels must be bought in 30 waves. 1.15 needs gold to grow x26 per age instead of x35, and power grows as gold^0.68 (ln 1.10 / ln 1.15), inside the design's own 0.6 to 0.7. The caps 20 / 40 / 60 stay |
| Regular health (`hp`) | the tower game's `hpScale`: x5.3 at wave 1, x21 at 10, x128 at 20, x798 at 30, x7,190 at 40 (x4.3 to x9 per ten waves) | x14 at wave 1, x20 at 5, x32 at 10, x45 at 15 (sound). Then x168 at 20, x385 at 25, x1,280 at 29, x1,640 at 32, x2,410 at 35, x6,000 at 40, x13,600 at 45, x20,300 at 50, x39,500 at 55, x71,900 at 59, and a straight line to x50 million at 150 (**provisional**, section 5) | A wave-1 mite has 28 health (20 to 36 with the spread): about one hit of any level-1 weapon but the Cryo. To wave 15 the curve is set by the starting board (`passive` falls at 17). From 20 it follows what the `casual` board can stop |
| Champion and age-boss health (`bossShare`) | the tower game's: 17,000 at wave 10, 94,500 at 20, 497,000 at 30, 3.8 million at 40 | the Titan's 3,000 x the wave's regular factor x 0.04 (0.035 from wave 30): 3,800 at wave 10, 19,000 at 20, 146,000 at 30 | One champion is worth about a tenth of the wave it walks in, whatever the health curve is fitted to (not tuned further) |
| Armour (`machineArmor`) | x12 per 30 waves after wave 15 | the same rule, per world age of the machine game's clock (30 waves) | Unchanged in effect since the clock is 30 waves again. Measured on the 60-wave clock: a machine's gun hit grew x3.5 per 30 waves there, so armour followed the age length |
| Experience per kill (`xp`) | the tower game's: a pick in wave 1, five picks by wave 10, 19 by wave 30, 38 by wave 60 | x1 in waves 1 to 3, falling to x0.17 from wave 15: first pick in wave 3 or 4, then about one in three waves (2 picks by wave 10, 5 by 20, 9 by 30, 14 by 45, 19 by 60, 28 by 90) | Playtest M4: picks came far faster than slots opened. With this pace `casual`'s stash holds 0 or 1 item at every checkpoint, so `ITEM_RULES.slotsAtLevel` (1, 10, 25, 40, 60) can stay |
| The road (`road`) | the next wave comes on the timer whatever is alive | the timer does not send a wave while more enemies are alive than a quarter of that wave (at least 20); the countdown then stands at 0 and "send now" still sends at once | Playtest M1 (section 2.2) |
| Seed of a run (`src/ui/shell.ts`, `makeGame`) | every run had the game's default seed, so every run offered the same three items first | a new machine-game run gets its own seed; a run in progress keeps its seed (it is in the run save) | Playtest M4 |
| World clock (`CLOCK_MASTERY` in `src/data/ages.ts`) | 60 waves an age | 30 waves an age; age bosses at waves 30 and 60, the Harvester every 30 after | The lead's ruling |

`MACHINE_PRICE_GROWTH` (1.5), the first machine's price (100) and the level caps were not changed.

### 2.2 The road rule (what was chosen and why)

Enemies need about 51 seconds for the lane and waves come every 14 to 22 seconds, so a board that kills late in
the lane had two or three waves on the road at once, and a wave that was a little too strong buried it. Now the
timer waits while the road holds more than a quarter of the next wave (at least 20 enemies). A board that clears
the road gets its waves on the timer exactly as before, and calling a wave early still pays its bonus, so a strong
board goes as fast as it likes. A board that falls behind fights one wave at a time. A player who wants to go on
anyway taps "send now" (no bonus once the countdown stands at 0). The countdown standing at 0 is the same state
the game already has while an age boss is out.

Side effect: an empty board no longer gets wave after wave. `idle` now falls at wave 6 after 2:40 (before the
rule, with the same waves: wave 8 after 1:35).

### 2.3 Code

- `src/config.ts`: the block "MACHINE MODE" (`Knots`, `knotAt`, `MACHINE`, `machineClock`, `machineSize`,
  `machineHp`, `machineGold`, `machineXp`, `machineRoad`, `machineArmor`) and three marked places in `makeWaveFor`.
- `src/game.ts`: the flag `mm` and seven marked places (start gold, `measureWave`, health, armour, gold and
  experience of a spawned enemy, the wave timer).
- `scripts/mbots.ts` (new), `tests/machine_balance.test.ts` (new).
- Tests of others that named what changed, each edited in the smallest way: `tests/ages.test.ts` (the two tests
  of the mastery clock: 30-wave ages; a wave on the machine game's clock has its own size, health and gold, and
  the old "same wave on every clock" holds for every other clock), `tests/machine.test.ts` and `tests/lab.test.ts`
  (the first wave of the second age comes from the clock instead of being written as 61),
  `tests/items.test.ts` (one test assumed a kill of wave 1 pays less than one coin).

## 3. The bots (`scripts/mbots.ts`)

They play headless through the game's own calls only (`machineQuote` / `buildMachine`, `levelQuote` /
`buyLevel`, `buyNode` along a preset with the model's `nextNode`, `itemChoices` / `takeItem` / `fitItem` /
`useItem`, `callWave`), on `new Game({ clock: CLOCK_MASTERY })`.

| Bot | What it does |
|---|---|
| `idle` | Builds nothing |
| `passive` | Two machines on the default build, the rest of the starting gold into levels by "Level all"; never spends again. Takes the item picks the game forces on it and leaves them in the stash |
| `casual` | Opens like `passive`. Every two to four waves: a new machine if it costs less than half its gold (at most one more per eight waves), then "Level all" until the gold is gone (the HUD button's own code, `levelRound`), then every stash item into the first free slot. Random card of every pick. One of the six best tiles by its seed. Never calls a wave early. Its machines follow Signal Gun and then Switchboard (the full build of the same pair) |
| `careful` | Spends every half second: a new machine when it costs at most 1.5 times the cheapest level on the board, else the cheapest level. Builds in rotation: Switchboard, Dynamo, Four Short, Whiteout. Picks items by preference, fits lane items to their lane and damage items to the dearest machine. Calls a wave early while nothing has leaked for three waves and nothing is past the first third of the lane |
| `greedy` | One machine (Switchboard), every coin into its levels, the best items into its slots |

Variants: `casual-stuck` (Signal Gun only, as the game ships its default), `casual:<preset>`,
`careful:<preset>,<preset>`, `greedy:<preset>`.

```
bun run scripts/mbots.ts                       # the five bots, seeds 1007 2007 3007, to wave 200
bun run scripts/mbots.ts casual careful --seeds 6 --waves 160 --par 4
bun run scripts/mbots.ts casual --rows         # one line per wave: gate, gold, income, lost, deepest enemy, levels
bun run scripts/mbots.ts greedy:thousand-rounds casual:dynamo --json out.json
```

Per run it prints: wave reached, game time at 1x, the wave of the first leak and the waves from there to the
fall, who took the gate in the last five waves (swarm, armour, champion, boss), the wave of the first item pick,
of the first second mastery and of the first combination node of rank I, II and III, purchases during waves 1 to
10, the longest stretch of waves in which nothing came past half the lane, the longest stretch without a
purchase, and the gate at waves 10, 20, 30, 45, 60, 90 and 120. Under it, the board at those waves: gate, gold in
hand, gold earned, machines, levels, points spent, items, player level. `--rows` adds gate strength and gold for
every wave.

Run times (4 cores, `--par 4`): the five bots on three seeds to wave 160 take 51 seconds. One run: `idle` 0.1 s,
`passive` 0.4 s, `greedy` 2 to 5 s, `casual` 3 to 9 s, `careful` 35 to 50 s (to waves 129 to 141).

## 4. The tables

### 4.1 Before: the first published build (60-wave ages, the tower game's waves, 320 gold)

| Bot | Seed | Wave reached | Time (1x) | First leak | Killer (gate lost in the last 5 waves: swarm/armour/champion/boss) | First item | 2nd mastery | Combination I / II / III | Bought in waves 1-10 | Gate at 10 / 20 |
|---|---|---|---|---|---|---|---|---|---|---|
| idle | 1007 | 5 | 0:59 | 4 | swarm (100/0/0/0) | - | - | - / - / - | 0 | . / . |
| idle | 2007 | 5 | 0:59 | 4 | swarm (100/0/0/0) | - | - | - / - / - | 0 | . / . |
| idle | 3007 | 5 | 0:59 | 4 | swarm (100/0/0/0) | - | - | - / - / - | 0 | . / . |
| passive | 1007 | 10 | 2:14 | 7 | swarm (100/0/0/0) | 2 | - | - / - / - | 0 | 30 / . |
| passive | 2007 | 10 | 2:15 | 7 | swarm (100/0/0/0) | 2 | - | - / - / - | 0 | 28 / . |
| passive | 3007 | 10 | 2:15 | 7 | swarm (100/0/0/0) | 2 | - | - / - / - | 0 | 36 / . |
| casual | 1007 | 10 | 2:16 | 7 | swarm (100/0/0/0) | 2 | - | - / - / - | 4 | 21 / . |
| casual | 2007 | 12 | 2:41 | 7 | swarm (115/12/0/0) | 2 | - | - / - / - | 4 | 70 / . |
| casual | 3007 | 12 | 2:40 | 7 | swarm (92/0/0/0) | 2 | - | - / - / - | 5 | 38 / . |
| careful | 1007 | 23 | 5:51 | 15 | swarm (29/19/0/0) | 2 | 21 | - / - / - | 8 | 100 / 4 |
| careful | 2007 | 10 | 2:06 | 7 | swarm (125/0/0/0) | 2 | - | - / - / - | 5 | . / . |
| careful | 3007 | 10 | 2:05 | 6 | swarm (125/0/0/0) | 2 | - | - / - / - | 5 | . / . |
| greedy | 1007 | 30 | 7:36 | 4 | swarm (68/0/0/0) | 3 | 14 | 18 / - / - | 6 | 67 / 67 |
| greedy | 2007 | 6 | 1:01 | 4 | swarm (100/0/0/0) | 3 | - | - / - / - | 1 | . / . |
| greedy | 3007 | 6 | 1:00 | 4 | swarm (100/0/0/0) | 3 | - | - / - / - | 1 | . / . |

`passive` is the owner's run: two machines at level 1, wave 10, player level 6. (In this table `careful` and
`greedy` still called waves early whenever fewer than ten enemies were alive; that rule was tightened afterwards.)

The board on seed 1007:

| Bot | Wave | Time | Gate | Gold in hand | Gold earned | Machines | Levels | Points spent | Items fitted + in stash | Player level |
|---|---|---|---|---|---|---|---|---|---|---|
| passive | 10 | 2:09 | 30 | 608 | 538 | 2 | 2x1 | 2 | 0 + 5 | 6 |
| casual | 10 | 2:09 | 21 | 92 | 530 | 2 | 2x3 | 6 | 2 + 3 | 6 |
| careful | 10 | 2:10 | 100 | 28 | 1.2K | 2 | 2x5 | 10 | 2 + 5 | 8 |
| careful | 20 | 4:56 | 4 | 209 | 5.4K | 4 | 3x8 5 | 29 | 4 + 9 | 14 |
| greedy | 10 | 2:10 | 67 | 291 | 1.1K | 1 | 7 | 6 | 1 + 6 | 8 |
| greedy | 20 | 4:48 | 67 | 180 | 6.5K | 1 | 16 | 16 | 2 + 13 | 15 |

### 4.2 The last tables: the tree as it is (30-wave ages, the numbers of section 2, the masteries after their third numbers round)

Measured last on 2026-12-06, runs stopped at wave 160.

| Bot | Seed | Wave reached | Time (1x) | First leak | Killer (gate lost in the last 5 waves: swarm/armour/champion/boss) | First item | 2nd mastery | Combination I / II / III | Bought in waves 1-10 | Gate at 10 / 20 / 30 / 45 / 60 / 90 / 120 |
|---|---|---|---|---|---|---|---|---|---|---|
| idle | 1007 | 6 | 2:42 | 2 | swarm (100/0/0/0) | - | - | - / - / - | 0 | . / . / . / . / . / . / . |
| idle | 2007 | 6 | 2:42 | 2 | swarm (100/0/0/0) | - | - | - / - / - | 0 | . / . / . / . / . / . / . |
| idle | 3007 | 6 | 2:39 | 2 | swarm (100/0/0/0) | - | - | - / - / - | 0 | . / . / . / . / . / . / . |
| passive | 1007 | 17 | 5:27 | 15 | swarm (100/0/0/0) | 3 | - | - / - / - | 0 | 100 / . / . / . / . / . / . |
| passive | 2007 | 17 | 5:25 | 15 | swarm (92/9/0/0) | 3 | - | - / - / - | 0 | 100 / . / . / . / . / . / . |
| passive | 3007 | 17 | 5:11 | 15 | swarm (91/9/0/0) | 3 | - | - / - / - | 0 | 100 / . / . / . / . / . / . |
| casual | 1007 | 45 | 17:57 | 43 | swarm (91/34/0/0) | 3 | 11 | 18 / 44 / - | 10 | 100 / 100 / 125 / 17 / . / . / . |
| casual | 2007 | 86 | 36:27 | 83 | swarm (169/6/0/0) | 3 | 11 | 19 / 42 / - | 10 | 125 / 125 / 150 / 150 / 175 / . / . |
| casual | 3007 | 43 | 19:22 | 43 | swarm (51/50/0/0) | 3 | 13 | 21 / - / - | 13 | 100 / 100 / 100 / . / . / . / . |
| careful | 1007 | 136 | 64:36 | 132 | swarm (67/3/30/0) | 4 | 13 | 17 / 47 / 107 | 16 | 100 / 100 / 100 / 100 / 100 / 100 / 100 |
| careful | 2007 | 129 | 48:52 | 129 | swarm (100/0/0/0) | 4 | 13 | 17 / 47 / 107 | 16 | 100 / 100 / 100 / 100 / 100 / 100 / 100 |
| careful | 3007 | 141 | 49:12 | 137 | swarm (100/0/0/0) | 4 | 13 | 17 / 46 / 108 | 16 | 100 / 100 / 100 / 100 / 100 / 100 / 100 |
| greedy | 1007 | 58 | 17:11 | 55 | swarm (94/6/0/0) | 4 | 8 | 11 / 31 / - | 9 | 100 / 100 / 100 / 100 / . / . / . |
| greedy | 2007 | 119 | 34:23 | 119 | swarm (100/0/0/0) | 4 | 8 | 12 / 31 / 61 | 8 | 100 / 100 / 100 / 100 / 100 / 100 / . |
| greedy | 3007 | 55 | 15:54 | 30 | swarm (92/0/0/0) | 4 | 8 | 12 / 30 / - | 8 | 100 / 100 / 44 / 67 / . / . / . |

A gate above 100 is the Gate Plating item (25 each).

The board on seed 1007:

| Bot | Wave | Time | Gate | Gold in hand | Gold earned | Machines | Levels | Points spent | Items fitted + in stash | Player level |
|---|---|---|---|---|---|---|---|---|---|---|
| passive | 10 | 2:01 | 100 | 2.4K | 2.3K | 2 | 4 3 | 7 | 0 + 2 | 3 |
| casual | 10 | 2:00 | 100 | 724 | 2.3K | 3 | 2x6 5 | 17 | 2 + 0 | 3 |
| casual | 20 | 4:47 | 100 | 1.7K | 10K | 5 | 2x11 10 9 3 | 43 | 6 + 0 | 6 |
| casual | 30 | 8:57 | 125 | 3.8K | 48K | 6 | 3x19 2x18 11 | 104 | 9 + 0 | 10 |
| casual | 45 | 17:17 | 17 | 13K | 318K | 8 | 32 4x31 28 20 6 | 206 | 16 + 0 | 15 |
| careful | 10 | 1:25 | 100 | 202 | 2.7K | 3 | 3x7 | 18 | 2 + 0 | 3 |
| careful | 20 | 4:09 | 100 | 202 | 12K | 5 | 4x11 10 | 52 | 6 + 0 | 6 |
| careful | 30 | 7:52 | 100 | 3.0K | 66K | 8 | 7x18 17 | 136 | 10 + 0 | 10 |
| careful | 45 | 15:12 | 100 | 3.6K | 335K | 11 | 28 10x27 | 291 | 16 + 0 | 15 |
| careful | 60 | 24:55 | 100 | 70K | 1.7M | 14 | 10x37 4x36 | 501 | 22 + 0 | 20 |
| careful | 90 | 40:11 | 100 | 100K | 17.1M | 19 | 6x52 13x51 | 955 | 33 + 0 | 29 |
| careful | 120 | 54:21 | 100 | 211K | 125.5M | 24 | 4x65 19x64 54 | 1433 | 44 + 0 | 39 |
| greedy | 10 | 1:40 | 100 | 275 | 2.7K | 1 | 13 | 12 | 2 + 1 | 3 |
| greedy | 20 | 4:24 | 100 | 580 | 11K | 1 | 21 | 19 | 2 + 5 | 6 |
| greedy | 30 | 7:31 | 100 | 8.0K | 65K | 1 | 32 | 31 | 3 + 9 | 10 |
| greedy | 45 | 12:11 | 100 | 26K | 336K | 1 | 44 | 40 | 4 + 14 | 15 |

## 5. Where each target stands (three seeds, the tables above)

| | State | Figures |
|---|---|---|
| T1 idle | time met, wave not | wave 6 after 2:39 to 2:42 (was wave 5 after 0:59). The wave number is 6 and not 8 to 10 because of the road rule: the game now waits for an empty board's leaks. Before the rule, with the same waves: wave 8 after 1:35 |
| T1 passive | met | wave 17 on all seeds (was 10), gate 100 at wave 10. It falls within two waves of its first leak: a board that never grows always does |
| T2 casual | partly | 43, 45, 86 (target 50 to 90). All seeds see the Modern Age; two of three buy a rank II combination (waves 42, 44). The health knots at waves 40 and 45 are about a fifth too high: two seeds fall right there. The fit was stopped before it settled (section 6) |
| T2 careful | met on these seeds | 129, 136, 141. Rank II at wave 46 or 47, rank III at 107 or 108. The curve past wave 59 is an unfitted straight line: this result is luck as much as fit |
| T3 | not met | Nobody loses anything until shortly before the fall: first leak at 43, 83, 43 (`casual`) and 132, 129, 137 (`careful`), the fall 0 to 4 waves later. Why: section 6.1 |
| T4 | met | `careful` never goes more than one wave without a purchase. 1,000 gold buys two machines and five levels |
| T5 | met but for one | 10 to 16 purchases in waves 1 to 10; first item in wave 3 or 4; first combination node in waves 17 to 21. The second mastery comes at waves 11 to 13 (target 6 to 10): Signal Gun installs it at 7 points, and a "Level all" player with three machines has a level-7 machine at wave 11 |
| T6 | not met | `greedy` 55, 58, 119 against `careful` 129 to 141. Section 6.3 |

## 6. What was found

### 6.1 The gate is lost on a cliff, whatever the spread (why T3 is open)

Measured on the `casual` board at waves 27, 37, 52 and 67 (a wave replayed from a snapshot at different health;
the weapons before the masteries' third round): at the health the board just holds, nothing is lost and 25 to 35%
of the wave's enemies come past half the lane. With 15% less health 10 to 30% still come past half; with 30%
less, a few. With 20% **more** health the wave takes 45 to 180 gate strength. So pressure is visible long before
anything is lost, but the gate goes from untouched to gone inside one fifth of health. Fewer and tougher elites
(3% at x6, 2% at x10, 1% at x20, none) change nothing: the same table within noise, because a survivor deep in
the lane gets the whole board's fire, and what leaks is the tail of the wave. A wave has four to six times as
many enemies as the gate has strength, so 1% of a wave is 4 to 6 gate.

What follows: "a little gate strength most waves" cannot come from the health curve. It needs health within
about 2% of what the board holds, for 45 waves, and a board's strength moves by 30% from wave to wave. What the
curve can do is keep enemies visibly deep in the lane (health at 0.7 to 0.85 of what the board holds) and let
the hard waves of a decade leak now and then. Candidates for a softer response, none tried: a gate cost per
swarm enemy that falls with the size of its wave; fewer enemies per wave in machine mode (the cliff's height
goes with the count); something that fights at the gate.

### 6.2 The default build ends after 12 points (playtest B1)

A new machine follows Signal Gun, which is nine nodes. After level 12 "Level all" buys bare levels and the
machine's points lie unspent (the panel shows no next node for a finished build). Measured on the 30-wave clock
before the masteries' third round, as health a `casual` board holds on the champion waves 30 / 40 / 50 / 60 / 70
(one seed):

| Default build of every machine | 30 | 40 | 50 | 60 | 70 |
|---|---|---|---|---|---|
| Signal Gun only (as shipped) | 2,150 | 4,590 | 3,040 | 16,800 | 33,700 |
| Signal Gun, then Switchboard (what `casual` plays) | 8,610 | 35,200 | 27,100 | 237,000 | 746,000 |
| Switchboard | 9,190 | 33,000 | 30,200 | 242,000 | 746,000 |
| Dynamo | 8,250 | 27,700 | 27,100 | 171,000 | 474,000 |
| Whiteout | 2,790 | 26,600 | 50,900 | 494,000 | 947,000 |
| Four Short | 2,670 | 7,560 | 15,100 | 111,000 | 113,000 |
| Deadline | 1,810 | 14,200 | 44,700 | 191,000 | 425,000 |
| Thousand Rounds | 10,500 | 138,000 | 116,000 | 628,000 | 2,510,000 |

**The default must be a build that goes on to the last age.** Of the pairs, Switchboard and Dynamo carried a
casual player furthest from the first wave on; Thousand Rounds was strongest but has no combination, and the
combinations are the point. My recommendation before the masteries moved: keep Signal Gun's opening (its second
mastery comes at 7 points, the earliest of all) and let it run on into Switchboard, or make Dynamo the default
if the first thing a new player should see is the owner's own example, the gun whose hits jump. These figures
are from before the third numbers round and the combination rework: measure again
(`bun run scripts/mbots.ts casual casual:switchboard casual:dynamo casual:whiteout`) before choosing.

### 6.3 One machine against several (T6)

Levels cost x1.15 for 10% damage, so N machines sharing the gold are N^0.32 times one machine (ten machines:
x2.1) before nodes and items. One machine also has 20 points per age where ten have 200, and five item slots
where ten have twenty or more. Measured on the 60-wave clock (level price x1.17), the single machine held as
much as the `careful` board up to wave 40 and again in waves 61 to 81; in between it stood still. From level 20
it buys only overdrive levels until the age ends, while every wave grows in size. On the 30-wave clock the
standstill is 15 waves instead of 35 (level 21 at wave 20, level 32 at wave 30). In the last table `greedy`
falls at 55 to 58 on two seeds, close behind `casual` (43, 45) and far behind `careful`. On the 60-wave clock a
one-mastery machine (`greedy:thousand-rounds`, with Focus) reached waves 110, 110 and 145 where Switchboard
reached 44, 50 and 144; not measured again since.

What it would take, outside the numbers I own: something a machine gains from overdrive levels inside an age (a
point every few overdrive levels, or Focus that counts them), or more to buy in an age's columns.

### 6.4 The starting board and the casual board are ten times apart by wave 15

`passive` has 1,000 gold on the board; `casual` has 5,500 by wave 15 and holds about ten times the health. A
curve that lets `passive` live to wave 15 to 20 cannot press on `casual` at wave 15 (T3's "from about wave 15").
In the tree health is flat to wave 15 (x14 to x45) and then climbs to the `casual` board by wave 20 to 25.

### 6.5 Smaller things

- Slow weapons as the only weapon leak from wave 3 or 4: on the 60-wave clock a single Lance machine lost its
  first gate strength at wave 4 and fell at 21, a single Mortar-and-Lance machine leaked from wave 4 or 5. The
  Runners of wave 3 cross the lane in 17 seconds. If any first mastery should be safe, Runners could come a few
  waves later in machine mode (`UNLOCK_AT` is the tower game's; it would need its own list).
- A capped horde was the hardest wave of its decade for boards of guns; with `maxCount` the first hordes are
  180 and 330 enemies.
- `tests/scrap_volley.test.ts` and the two "fixed-seed run" tests of the synergy files run real waves on the
  machine game's clock. They follow whatever the health curve is; their owners adapted them once already.

## 7. What was planned next

1. Finish the fit of `MACHINE.hp` for waves 20 to 59 on `casual`. Method, section 8. State when stopped: knots
   20 to 35 settled, 40 and 45 about a fifth too high, 50 to 59 seen by two seeds only.
2. Fit waves 61 and later on `careful` the same way (now a straight line from wave 59 to 150, about 7.5% a
   wave). Aim: `casual` falls between 60 and 80, `careful` from about 110, health growing no more than about 2%
   a wave faster than the board near the end.
3. Check `bossShare` on the fitted curve: champions killed about four times in five by `casual`, in the second
   half of the lane.
4. T3: try one of the softer leak responses of section 6.1 with the lead.
5. T6: section 6.3; and choose `greedy`'s build by measurement.
6. The default build: section 6.2, measured again.
7. Put the fit into `scripts/mbots.ts` as `--fit`, turn the four skipped guards of
   `tests/machine_balance.test.ts` back on with the numbers of the day.

All of it waits for the combinations and mastery types: every figure of section 4.2 moves when they do.

## 8. How to fit the health curve again

Two tools were used. They are scratch files (`/tmp/claude-0/s/158573741181/scratchpad/mbalance/probe.ts`,
`tune.ts`, `resp.ts`) and may be gone; this is what they do.

**Capacity probe.** Kill gold does not depend on enemy health while nothing leaks. So: play a bot with trivial
enemy health (`MACHINE.hp` set to one knot of 0.01, no early calls: `MBOT_OPTS.callEarly = false`), take
`g.snapshot()` whenever a wave starts, then for a wave w restore the snapshot (`Game.fromSave(save, { clock:
CLOCK_MASTERY })`, gate set very high), set `MACHINE.hp` to one constant knot H, call `start()` and step until
the enemies of wave w are gone. The largest H at which wave w takes at most 2 gate strength (doubling, then
bisection) is what that board holds at wave w. Do not probe only waves divisible by 5: they are all hordes or
champion waves.

**Tuner on real runs.** `scripts/mbots.ts` counts for every wave how many of its enemies came past half the lane
(`WaveRow.deep` of `seen`). Put knots every five waves, with a knot on each side of an age change. Play the bot
on three or four seeds, and for every knot compare the share past half the lane in the waves around it (not the
champion waves, not across an age change) with a target: 6% at wave 20 rising to 14% at wave 59 was used for
`casual`. Move the knot by exp((target - share) / 0.7), at most a factor 1.65 a round, less each round; if the
waves around a knot lost more than 3 gate strength each, move it down. Ten to twenty rounds; a round of four
`casual` runs to wave 62 takes 12 seconds. Start below the answer: a run that has fallen says nothing about the
waves after.

# BFG, the next update: waves (the run's shape)

By the WAVES agent of the design round (2026-12-12). Design only: nothing in the game was changed.

Data: `concept/docs/next/data/waves.json` (written by the generator, so the data, the waves and this report agree).
Prototype: `/tmp/claude-0/s/158573741181/scratchpad/next/waves/gen.ts` with its input `data.json` (plain
TypeScript, `bun gen.ts`, seeded, prints waves 1 to 120 and checks them; `--seed=N`, `--out=path`). It imports
`waveHp`, `waveGold`, `waveXp`, `waveBudget` and `WAVE_DUR` from `src/rpg/sim/rules.ts` (read only), so its numbers
are tied to today's curves. `compare.ts` next to it compares every wave with today's `waves.ts`.

**Measured or estimated.** Measured: the generator's own output (counts, caps, peaks, timing, determinism), the
comparison with today's wave health, and three bot runs on a scratch copy of today's game with my health, boss and
speed curves (section A.5). Estimated: every threat cost (the new archetypes do not exist in the fight yet, so no
tool can measure them) and every boss number. They are written as a formula so that they can be recomputed the
day COMBAT's numbers land.

---

## In short

- **Threat** = health x speed^0.7 x (1 + 2 x armour) x (1 + 1.4 x shield) x special + support + worst-case
  offspring. A Grunt is 1. Modifiers multiply the body part (Volatile adds its Sparks). Offspring are in the parent's
  cost and reward.
- **Budget** = today's `waveBudget` up to wave 20 (so waves 1 to 10 have today's counts), then a slower climb (340 at
  wave 100 instead of 768): count stops being the main dimension once diversity and modifiers carry the climb. The
  health of one Grunt is set so that threat x Grunt health = today's wave health (x 1.12, today's elites folded in),
  times a deliberate **shift**: 1.0 to wave 30, 0.92 at 42 to 58 (the valley where towers are weakest), back to 1.0
  at 72, 1.10 at 100.
- **13 formations** (the specification's 12, its "Hive" renamed **Brood**, plus **Column**, the easy mixed setting
  in which a newcomer is first combined) and a **debut** wave type (the newcomer alone, 20% lighter).
- **Order:** every archetype debuts alone, is combined with Grunts the wave after, and joins the random mix the wave
  after that. Modifiers: Reinforced at 19 (it replaces today's random x3 elites), the seven others one by one from
  52 to 66. Tiers: Enhanced 19, Elite 71, Champion 90.
- **Tenth waves:** bosses at 20 (Leviathan), 40 (Aegis), 60 (Hive), 80 (Overlord), 100 (Colossus); the Harvester
  (today's boss) at 10, 30, 50, 70, 90 as the yardstick, carrying the run's modifiers from 50. After 100 the five
  bosses cycle, a rank stronger each round.
- **Limits:** at most 420 bodies in a wave counting every possible offspring, at most 420 alive at once in the worst
  case, at most 40 spawns a second. All 120 generated waves pass.

---

## A. Threat

### A.1 What an enemy costs

| archetype | health | speed | armour | shield | special (why) | support | offspring (worst case) | **threat** | spec |
|---|---|---|---|---|---|---|---|---|---|
| Grunt | 1.0 | 1.0 | | | | | | **1.0** | 1.0 |
| Swarm | 0.1 | 1.2 | | | x1.05 (saturation) | | | **0.12** | 0.1 |
| Runner | 0.5 | 2.5 | | | x1.25 (short window) | | | **1.2** | 1.5 |
| Juggernaut | 8.0 | 0.4 | | | x1.4 (one body: blasts hit it once) | | | **5.9** | 10 |
| Bulwark | 2.5 | 0.6 | 0.5 | | | | | **3.5** | 5 |
| Sentinel | 1.5 | 0.8 | | 0.6 | | | | **2.4** | 4 |
| Revenant | 2.0 | 0.8 | | | x1.5 (2% health a second) | | | **2.6** | 4 |
| Phantom | 1.0 | 1.3 | | | x1.4 (cloaked 40% of the time) | | | **1.7** | 2.5 |
| Splitter | 1.5 | 0.8 | | | | | 3 Fragments (0.34 each) | **2.3** | 3 |
| Carrier | 3.0 | 0.7 | 0.1 | | | | 10 Drones (0.09 each) | **3.7** | 5 |
| Broodmother | 4.0 | 0.5 | 0.1 | | | | 12 Hatchlings (0.21 each) | **5.5** | 8 |
| Medic | 0.8 | 1.0 | | | | +1.7 | | **2.5** | 3 |
| Guardian | 2.0 | 0.7 | 0.25 | 0.3 | | +1.5 | | **4.8** | 5 |

Health and speed are the specification's table (section 4) relative to a Grunt; armour is in **reference hits**
(today's `refHit`, a Gunner bullet of the wave: today's brute has 0.35); shield is a share of health. Offspring:
Fragment 0.4 health at 0.8 speed, Drone 0.1 at 0.9, Hatchling 0.25 at 0.8, Spark 0.2 at 0.7, Hive drone 0.15 at 0.8
(all at or below a Grunt's speed, rule 8.1 and 8.2).

Why lower than the specification for slow and defended enemies: the specification's costs read like health x a
defence factor and ignore that a slow enemy stays under fire longer. Exposure goes with 1/speed, but a strong board
kills near the entrance, so I take speed^0.7 (between "speed does not matter" and "fully 1/speed"). With the
specification's 10 a Juggernaut wave of budget 100 would be 10 bodies of 8 = 80 Grunts of health walking at 40%:
far easier than 100 Grunts. Mine gives 17 bodies = 136 Grunts of health, which is about as hard. **These costs move
with COMBAT's numbers**: if COMBAT changes a health, speed, armour or shield, rerun `gen.ts` with it in `data.json`.

### A.2 What a modifier costs

| modifier | effect | threat | not on |
|---|---|---|---|
| Reinforced | health +60% | x1.5 | |
| Hardened | armour +0.3 reference hits | x1.5 | Swarm (armour on a tenth of a Grunt is close to immunity for a Gunner) |
| Energized | shield of 50% of health, back 3 s after the last hit at 25% a second | x1.5 | Sentinel, Guardian (already shielded) |
| Regenerative | heals 1.5% of its health a second | x1.35 | Revenant, Swarm |
| Accelerated | speed +30% | x1.2 | Runner, Phantom, Swarm, Medic, Guardian, Splitter, Carrier, Broodmother, all offspring |
| Resistant | stuns, slows, burning and marks last half as long | x1.15 | |
| Unstoppable | slows half as strong | x1.15 | Runner, Phantom |
| Volatile | 3 Sparks on death, at or behind it | +0.48 (the Sparks) | Swarm, Splitter, Carrier, Broodmother, offspring |

The multiplier applies to the body's part of the threat, not to its offspring. A Champion's body counts x1.5 more
(it has 1.5 times the health on top of its three modifiers).

### A.3 Formations that cost more than their parts

A formation whose parts help each other spends its budget at a premium (fewer bodies for the same threat):
Convoy and Phalanx x1.15, Breakthrough and Invasion x1.1, Energy Assault and Ghost Wave x1.05, the rest x1.0.

### A.4 The budget and its tie to today

| wave | today's count budget | today's MAX_COUNT | **budget** (threat) | today's wave health | **Grunt health** | speed today | **speed** | **shift** |
|---|---|---|---|---|---|---|---|---|
| 1 | 13 | 20 | 13 | 12.8k | 1,134 | 1.00 | 1.00 | 1.00 |
| 5 | 32 | 47 | 32 | 27k | 957 | 1.02 | 1.02 | 1.00 |
| 10 | 57 | 80 | 57 | 56k | 1,106 | 1.04 | 1.04 | 1.00 |
| 20 | 112 | 160 | 112 | 153k | 1,526 | 1.08 | 1.07 | 1.00 |
| 30 | 173 | 240 | 150 | 377k | 2,812 | 1.12 | 1.10 | 1.00 |
| 40 | 240 | 290 | 185 | 860k | 4,862 | 1.16 | 1.13 | 0.93 |
| 50 | 313 | 340 | 215 | 1.74M | 8,344 | 1.20 | 1.16 | 0.92 |
| 60 | 392 | 367 | 240 | 2.83M | 12,315 | 1.24 | 1.17 | 0.93 |
| 70 | 477 | 393 | 265 | 3.95M | 16,493 | 1.28 | 1.18 | 0.99 |
| 80 | 568 | 420 | 290 | 4.57M | 18,115 | 1.32 | 1.18 | 1.03 |
| 90 | 665 | 420 | 315 | 5.22M | 19,675 | 1.36 | 1.19 | 1.06 |
| 100 | 768 | 420 | 340 | 5.90M | 21,387 | 1.40 | 1.20 | 1.10 |
| 120 | 992 | 420 | 415 | 18.5M | 54,811 | 1.40 | 1.20 | 1.10 |

The rules:
- **budget(w)** = `waveBudget(w)` = 8 + 4.6 w + 0.03 w^2 to wave 20; then knots 150, 185, 215, 240, 265, 290, 315, 340 at
  30, 40, ..., 100; past 100 x1.01 a wave.
- **Grunt health(w)** = shift(w) x 1.12 x `waveHp(w)` / budget(w). The 1.12 is today's elites folded in (6% of
  enemies with x3 health add 12% on average; my explicit modifiers replace them). Past 100, `waveHp` keeps today's
  x1.05 a wave (`LATE`).
- An enemy's health = its health factor x Grunt health (x1.6 Reinforced, x1.5 Champion, x pack scale when the count
  cap binds, see H).
- **Speed scale** (all enemies) 1.0 at 1, 1.04 at 10 (today's), 1.16 at 50, 1.20 at 100 and after (today: 1.4 at 100).
- Debut waves x0.8, modifier debut waves x0.85, the wave after a boss x0.85.

**Where it stays and where it departs** (effective health = threat x Grunt health, against today's waves with their
elites, champions and bosses; `compare.ts`):

| waves | all waves | regular waves only (no debut, boss or breather) | why |
|---|---|---|---|
| 1-10 | 0.98 | **1.00** | kept: the two debut waves (2, 5) are 20% lighter, the rest is today's |
| 11-20 | 0.93 | 1.01 | kept; three debuts and the Reinforced debut are lighter |
| 21-35 | 0.88 | 0.97 | kept; the Harvester at 30 is lighter than today's boss (0.69) |
| 36-50 | 0.78 | 0.93 | **eased**: shift 0.92 and four debuts; Harvester at 50 at 0.59 of today's boss |
| 51-70 | 0.82 | 0.95 | **eased**: shift 0.92 to 58; modifier debuts; Harvester at 70 at 0.68 |
| 71-90 | 0.95 | 1.03 | back to today, then above |
| 91-100 | 1.10 | 1.08 | **harder**: the campaign ends with a test |
| 101-120 | 1.11 | 1.10 | endless as today, 10% higher |

Boss waves against today's boss waves: 10: 1.00, 20: 1.01, 30: 0.69, 40: 0.89, 50: 0.59, 60: 0.81, 70: 0.68, 80: 0.98,
90: 0.77, 100: 1.16.

Why these departures:
1. **36 to 60 eased.** The balance (`TOWER_RPG_BALANCE.md` 6) found towers weakest at 40 to 60 (the pairing valley)
   and this is where four archetypes, four formations and the first modifiers arrive. New mechanics are the danger
   here, so raw health gives way: the threat cost already counts the mechanics, and an 8% cut in health keeps the
   sum of new pressure about level.
2. **The Harvester waves lighter, the named bosses at today's level.** Today the run's only danger is the boss
   (section 3.4 of the balance). Here the odd tenth waves are a yardstick, not a wall; the five named bosses keep
   today's weight; the danger is spread to formations that a board without the matching answer leaks (Blitz,
   Ghost Wave, Breakthrough, Brood) rather than to health.
3. **91 to 100 harder.** Today `human` passes wave 100 with its gate full and falls at 130 to 160. A designed campaign
   of 100 waves should end with its hardest stretch, so the shift climbs to 1.10 and the Colossus is 16% above
   today's wave-100 boss.
4. **Count grows slower, health per enemy faster.** Today's count budget at 100 is 768 but `MAX_COUNT` caps it at 420
   anyway, so late waves are mostly plain mites at the cap. Here the late budget buys diversity, modifiers and tiers
   instead: an average body costs 2 to 3 threat late.
5. **Speed scale capped at 1.2** (today 1.4): the Runner, the Phantom and Accelerated carry speed as a dimension of
   their own; scaling everyone's speed would make all three stronger at once.

### A.5 What the bots say (measured, partial)

The new archetypes cannot run in today's fight, but the health, boss and speed parts of the plan can. In a scratch
copy of the game (`exp/new`, `rules.ts` and `waves.ts` patched: shift on `waveHp`, the plan's boss and escort shares,
the plan's speed scale; enemies are today's kinds) against an untouched copy (`exp/base`):

| policy | seeds | today | with the plan's curves |
|---|---|---|---|
| human | 1, 2, 3 | waves 159, 152, 163 | waves 149, 142, 151 |
| casual | 1, 2 | 36, 34 | 40, 34 |
| none | 1, 2 | 25, 24 | 24, 25 |

`human` still clears the campaign (100) by a wide margin and ends 10 waves earlier, in the endless part (+10% health
from 100). `casual` gains a little on one seed (the eased middle). Phase 1 is unchanged (`none` 24 to 25 both).
This does not test the mechanics of the new archetypes; that needs ENGINE's implementation and then
`rpg-bots.ts` again (see "what I need").

---

## B. Formations

Every formation is data (`waves.json` formations): parts with shares, order, pack size, interval inside a pack,
pause between packs, length as a share of today's `WAVE_DUR` (10 + 0.3 w s, at most 30), the modifiers it may carry,
the synergy premium. The generator stretches or compresses pauses (and, if it must, intervals, never below 1/40 s)
so that the wave spawns over its length.

| formation | question it asks | parts (share of budget) | order | pack / interval / pause | length | first / mixed from | modifiers |
|---|---|---|---|---|---|---|---|
| Assault | Is your damage enough? | Grunt 1.0 | - | 6 / 0.25 s / 1.5 s | x1.0 | 1 / 1 | any |
| Flood | Can you hit many at once? | Swarm 1.0 | - | 20 / 0.04 s / 0.8 s | **x0.35** | 2 / 7 | Reinforced, Energized, Resistant |
| Blitz | Can you kill them before they pass? | Runner 0.8, Grunt 0.2 | Grunts ahead | 6 / 0.15 s / 3.5 s | x0.8 | 5 / 8 | Reinforced, Hardened, Energized, Resistant, Volatile |
| Column (new) | Does your board cover two things at once? | Grunt 0.5, newcomer 0.5 (from 51: two others 0.25 each) | mixed | 5 / 0.4 s / 2 s | x1.0 | 3 / 5 | any |
| Siege | Can you punch through armour and bulk? | Bulwark 0.55, Juggernaut 0.45 | Bulwarks lead | 2 / 1.5 s / 4 s | **x1.5** | 12 / 16 | all but Accelerated |
| Energy Assault | Can you keep up pressure, without pauses? | Sentinel 0.55, Revenant 0.45 | mixed | 4 / 0.8 s / 2.5 s | x1.1 | 17 / 27 | any |
| Infestation | Can you handle a crowd that grows when you kill? | Swarm 0.25, Carrier 0.4, Splitter 0.35 | Swarm screen first | 4 / 0.6 s / 3 s | x1.0 | 22 / 31 | Reinforced, Hardened, Energized, Resistant |
| Breakthrough | Will you switch to the Runners in time? | Bulwark 0.3, Juggernaut 0.25, Runner 0.45 | heavies, **6 s gap**, Runners | 4 / 0.5 s / 2 s | x1.2 | 34 / 33 | Reinforced, Hardened, Energized, Resistant, Regenerative |
| Convoy | Can you pick the Medics out of the column? | Juggernaut 0.7, Medic 0.3 | Medics between Juggernauts | 3 / 1.0 s / 5 s | x1.3 | 37 / 41 | all but Accelerated, Volatile |
| Brood (spec: "Hive") | Kill the mother fast, or drown in her young? | Broodmother 0.55, Grunt 0.3, Swarm 0.15 | Grunts around each mother | 5 / 0.5 s / 7 s | x1.4 | 39 / 42 | all but Accelerated, Volatile |
| Phalanx | Can you break a shield wall? | Bulwark 0.6, Guardian 0.4 | a Guardian inside four Bulwarks | 5 / 0.4 s / 6 s | x1.3 | 43 / 45 | all but Accelerated, Volatile |
| Ghost Wave | Can you hit what you cannot target? | Phantom 0.5, Grunt 0.5 | mixed, so blasts at Grunts catch Phantoms | 5 / 0.5 s / 2.5 s | x1.0 | 46 / 48 | Reinforced, Hardened, Energized, Resistant, Volatile |
| Invasion | Does your whole board hold? | four different archetypes, 0.25 each (no Swarm, at most one spawner, at most one support) | mixed | 4 / 0.6 s / 3 s | x1.3 | 75 / 75 | any; every body Enhanced or better, twice the Elite share |

"First" is the first wave the formation appears (as a debut setting); "mixed from" is when the generator may pick it
at random. A debut uses the newcomer's home formation with only the newcomer in it.

Changes to the specification's list, and why:
- **Column added.** The specification demands that a mechanic is introduced alone, then combined. The debut covers
  "alone"; Column (Grunts plus the newcomer) is the easy first combination, and later the general mixed wave that
  keeps the middle of the run from being a sequence of pure themes.
- **"Hive" renamed Brood.** A formation and a boss with the same name in one preview line would confuse.
- **None dropped.** Every archetype has a home: Grunt Assault, Swarm Flood, Runner Blitz, Juggernaut and Bulwark
  Siege, Sentinel and Revenant Energy Assault, Splitter and Carrier Infestation, Broodmother Brood, Medic Convoy,
  Guardian Phalanx, Phantom Ghost Wave.

**Rhythm as its own dimension.** Spawn density (bodies a second over the wave's spawn time) by formation in the
generated run: Flood 25 to 36 (the whole wave in 3 to 12 s), Blitz, Assault and Column 2 to 12 (in packs), Ghost
Wave 4 to 7, Infestation 1 to 9 (bodies; with every offspring up to about 1.6 times that), Energy Assault 2 to 4,
Breakthrough 2 to 4, Convoy and Phalanx 1 to 2 over 27 to 39 s, Siege 0.5 to 1.5 over 20 to 45 s. A Flood and a Siege of the same threat ask opposite things: burst area damage in a
moment, or sustained single-target damage over a long stretch.

---

## C. Progression

### C.1 The phases, wave by wave where it matters

| phase | waves | new | the waves (generated, seed 20261212) |
|---|---|---|---|
| Introduction | 1-10 | Grunt 1, **Swarm 2**, **Runner 5**; Assault, Flood, Blitz, Column | 1 Assault, 2 Swarm alone, 3 Column (Grunts + Swarm), 4 Assault, 5 Runners alone, 6 Column (Grunts + Runners), 7 Flood, 8 Blitz, 9 Column (all three), **10 Harvester** |
| Heavy defences | 11-20 | **Bulwark 12**, **Juggernaut 14**, **Sentinel 17**, **Reinforced 19** (Enhanced tier); Siege, Energy Assault | 11 Assault (breather), 12 Bulwarks alone, 13 Column, 14 Juggernauts alone, 15 Column, 16 Siege, 17 Sentinels alone, 18 Column, 19 Reinforced Grunts, **20 Leviathan** |
| Special mechanics | 21-35 | **Splitter 22**, **Revenant 25**, **Carrier 28**; Infestation, Breakthrough | 22, 25, 28 alone; 23, 26, 29 Column; random mix of everything usable; **30 Harvester** |
| Advanced mechanics | 36-50 | **Medic 37**, **Broodmother 39**, **Guardian 43**, **Phantom 46**; Convoy, Brood, Phalanx, Ghost Wave | 37, 39, 43, 46 alone; 38, 41, 44, 47 Column; **40 Aegis**, **50 Harvester (Enhanced)** |
| Elite enemies | 51-70 | **Hardened 52** (Assault), **Energized 54** (Flood: the shielded Swarm), **Regenerative 56** (Siege), **Accelerated 58** (Energy Assault), **Resistant 62** (Blitz), **Unstoppable 64** (Convoy), **Volatile 66** (Assault) | each modifier first alone on 30% of a known formation; one modifier per enemy; at most two kinds in a wave; **60 Hive**, **70 Harvester (Elite)** |
| Combined threats | 71-90 | **Elite tier 71** (two modifiers, first on Grunts and Bulwarks in a Column), **Invasion 75** | up to three modifier kinds a wave; Convoy and Phalanx carry elites; **80 Overlord**, **90 Harvester (Champion, the first Champion)** |
| Endgame | 91-100 | **Champions in ordinary waves 91** (2 at their debut on 91, then 1, +1 every 5 waves, at most 4) | **100 Colossus** |
| Endless | 101- | nothing new | the same generator; health +5% a wave (today's `LATE`) and the shift's 1.10; budget +1% a wave; bosses every tenth wave: 110 Leviathan, 120 Aegis, 130 Hive, 140 Overlord, 150 Colossus, 160 Leviathan ..., each round a rank stronger |

`firstSeen`: Grunt 1, Swarm 2, Runner 5, Bulwark 12, Juggernaut 14, Sentinel 17, Splitter 22, Revenant 25, Carrier 28,
Medic 37, Broodmother 39, Guardian 43, Phantom 46. The generator checks that each appears first on that wave and
alone, that nothing combines it before the next wave, and that every modifier debuts alone on its wave.

Order inside the specification's phases, and why: Swarm before Runner (more bodies is an easier lesson than less
time); Bulwark before Juggernaut (armour is the thing to learn, bulk is just more of the same); Splitter before
Carrier (3 offspring before 10); Medic before Guardian (healing is easier to see than a damage cut); Phantom last (the
hardest to read; it arrives when the board has area damage); the Broodmother at 39, before the Aegis, so that the
Hive at 60 has had twenty waves of practice. Revenant sits in phase 3 as the specification says (it comes before
Energy Assault, which needs both energy enemies).

### C.2 Tiers over the run (share of bodies outside Swarm, of the parts that can carry a modifier)

| waves | Enhanced | Elite | Champions a wave | modifier kinds a wave |
|---|---|---|---|---|
| 1-18 | 0 | 0 | 0 | 0 |
| 19-50 | 6% (Reinforced only) | 0 | 0 | 1 |
| 51-60 | 15% | 0 | 0 | up to 2 |
| 61-70 | 25% | 0 | 0 | up to 2 |
| 71-80 | 25% | 8% | 0 | up to 3 |
| 81-90 | 25% | 14% | 0 | up to 3 |
| 91- | 25% | 16% | 1 to 4 | up to 3 |

Every body of one group carries the same modifiers, so a preview reads "6 Hardened Bulwarks", never a lottery.

### C.3 The dimensions, one at a time (averages over the nine waves around each mark, boss waves left out)

| wave | budget | Grunt health | bodies | speed | defended share of threat | kinds a wave | modifier kinds | modified bodies | waves with support | spawn density /s |
|---|---|---|---|---|---|---|---|---|---|---|
| 5 | 32 | 957 | 62 | 1.02 | 0 | 1.6 | 0 | 0 | 0 | 9.7 |
| 10 | 57 | 1,106 | 59 | 1.04 | 0.19 | 1.6 | 0 | 0 | 0 | 7.2 |
| 20 | 112 | 1,526 | 85 | 1.07 | 0.26 | 1.5 | 0.5 | 6% | 0 | 7.9 |
| 30 | 150 | 2,812 | 98 | 1.10 | 0.46 | 2.0 | 0.9 | 5% | 0 | 5.3 |
| 40 | 185 | 4,862 | 80 | 1.13 | 0.38 | 1.6 | 0.6 | 4% | 50% | 3.6 |
| 50 | 215 | 8,344 | 145 | 1.16 | 0.34 | 1.8 | 0.9 | 13% | 25% | 8.2 |
| 60 | 240 | 12,315 | 95 | 1.17 | 0.37 | 2.3 | 1.3 | 25% | 25% | 3.3 |
| 70 | 265 | 16,493 | 205 | 1.18 | 0.31 | 2.3 | 2.0 | 29% | 0 | 9.2 |
| 80 | 290 | 18,115 | 140 | 1.18 | 0.59 | 2.8 | 2.8 | 42% | 13% | 3.8 |
| 90 | 315 | 19,675 | 212 | 1.19 | 0.41 | 2.1 | 2.5 | 42% | 13% | 12.2 |
| 100 | 340 | 21,387 | 121 | 1.20 | 0.73 | 2.3 | 3.0 | 40% | 38% | 3.6 |

(`waves.json` curves has these at every fifth wave.) What rises where, so that they do not all rise at once:

| dimension | rises in | flat in |
|---|---|---|
| health per enemy | everywhere (today's curve), but x0.92 at 42-58 | eased while mechanics arrive |
| count (budget) | 1-30 steeply (today's), then gently | caps (420) from 80 |
| speed | 1-50 (1.0 to 1.16) | 50-100 (1.16 to 1.20), then flat |
| defences (armour, shields, regeneration) | 12-30 (archetypes), 52-56 (modifiers), 71-100 (tiers) | 1-11 |
| diversity (archetypes per wave) | 1-35 (1 to 2), 71-90 (to 3, Invasion) | 36-70 (new archetypes replace, not add) |
| modifier complexity | 19 (one), 51-70 (one per enemy, two kinds a wave), 71-90 (two), 91 (three) | 1-18, 20-50 |
| formation complexity | 12-35 (two-part), 36-50 (support formations), 75 (Invasion) | 51-70 (modifiers instead) |
| support synergies | 37-50 (Medic, Guardian alone, then Convoy, Phalanx), 71-90 (with elites), 80 (Overlord) | 1-36, 51-70 |
| spawn density | per formation, not per wave: the Flood is dense from wave 2 on | does not climb |

Phase 5 (51 to 70) is the clearest case: modifier complexity rises, the health shift is at its lowest, speed is
flat, no new archetype and no new formation arrive.

### C.4 After wave 100

Assumed, as the brief says: an endless mode with the same generator, phase 7's tier shares, budget +1% a wave,
health +5% a wave (today's `LATE`, kept because it is what ends today's runs at 130 to 160), a boss every tenth wave
cycling Leviathan, Aegis, Hive, Overlord, Colossus with one rank more per round (rank 2 from 110: Leviathan +1 plate,
Aegis exposed window 1 s shorter, Hive +20 drones within the cap, Overlord +2 guards, Colossus a fifth phase of all
three at full strength), boss share 5.5 of the budget. The Harvester retires at 90. What I would do differently: end
the campaign at 100 with a "won" screen and offer endless as a choice, so that wave 100 is a real end and endless
is a separate score; and let endless add one new thing every 50 waves (a fourth modifier slot on Champions at 150,
for example) instead of health alone.

---

## D. The five bosses (and the Harvester)

Numbers relative to their wave: **share** is the boss's threat as a multiple of its wave's budget; its health =
share x budget x Grunt health / defence factor (bosses use no speed factor, so that the shares compare with today's
`BOSS_HP`). Escort = the formation that walks with it, at a share of the budget. All six walk at 0.45 of a Grunt's
speed (today's boss 0.36 tiles/s), have today's boss status rule (stuns x0.25, slows x0.35) and never touch a tower.

| boss | wave | share | health at that wave | in Grunts | defence factor | escort |
|---|---|---|---|---|---|---|
| Harvester | 10 | 0.65 | 41k | 37 | 1.0 | Assault, full budget |
| Leviathan | 20 | 1.18 | 155k | 102 | 1.3 | Siege, full budget |
| Harvester | 30 | 1.6 | 675k | 240 | 1.0 | Column 0.7 |
| Aegis | 40 | 3.3 | 1.98M | 407 | 1.5 | Energy Assault 0.6 |
| Harvester (Enhanced: Reinforced) | 50 | 2.4 | 4.59M | 550 | 1.0 x1.5 | Column 0.7 |
| Hive | 60 | 4.0 (incl. 80 drones) | 8.35M | 678 | 1.4 | Assault 0.4 |
| Harvester (Elite: Hardened, Regenerative) | 70 | 3.0 | 6.47M | 393 | 1.0 x2.0 | Siege 0.7 |
| Overlord | 80 | 5.0 (incl. guard 1.4) | 12.6M | 696 | 1.5 | Convoy 0.5 + guard |
| Harvester (Champion: Hardened, Energized, Unstoppable) | 90 | 3.5 | 8.38M | 426 | x2.6 | Invasion 0.7 |
| Colossus | 100 | 5.5 | 25.0M | 1,169 | 1.6 | Invasion 0.6 |

**The Leviathan (20).** A hull under three armour plates. Each plate is its own bar of 12% of its health and takes
damage first; while plates stand the hull has their armour: 1.2 reference hits with three, 0.8 with two, 0.4 with
one, none on the bare hull (64% of its health). A breaking plate falls off with a 1 s stagger (it stops; that is a
reward, never a defence). Asks for: armour penetration first (Railgun, Cannon), sustained damage after (Beam,
Gunner). It is the run's first lesson that a defence can be taken away.

**The Aegis (40).** A walking shield generator on a fixed 20 s cycle shown by a ring: 14 s shielded (a shield of 60%
of its health that regrows at 15% a second after 2 s without a hit), 6 s exposed (no shield, damage taken +25%; the
ring empties before it). Asks for: sustained damage that keeps the shield down (Beam, Gunner, Arc), or burst saved
for the window (Railgun, Missile). Escort: Energy Assault (Sentinels and Revenants), the phase's own lesson.

**The Hive (60).** A slow nest that drops 4 drones behind itself every 3 s (6 below half health), at most 80; spawning
stops the moment it dies, and the drones it did not release are paid as its own reward (F). Drones: 0.15 of a Grunt's
health, 0.8 of its speed, no modifiers, never spawn. Asks for: single-target damage on the Hive and area damage on
the drones at the same time. Worst case: 1 + 80 + escort 90 = 171 bodies.

**The Overlord (80).** A commander inside an honour guard of 4 Elite Guardians and 4 Elite Medics, tied to each by a
visible line. Enemies within 2.5 tiles take 30% less damage (never stacked with a Guardian's aura: the strongest
applies) and heal 2% of their health a second; the Overlord takes 50% less damage while 3 or more of its guard live
(the lines show how many). Asks for: target choice (the new Support targeting, a Railgun on the guard), then
everything on the Overlord. Its "protection" works only on enemies; it does nothing to towers.

**The Colossus (100).** Four health phases of 25%, each a different defence, each announced by a 2 s stagger in which
it stands still (it never becomes invulnerable): Plated (armour 1.0), Shielded (a shield of 30% of its health,
regrows at 20% a second after 2 s without a hit), Regenerating (2% of its health a second, never above 50%), and all
three at half strength. Thresholds are one-way. Asks for: a diversified board; no single build answers every phase.

**The Harvester** (today's boss) stays as the odd tenth-wave fight: one slow armoured giant (armour 0.3 as today), the
yardstick of a board's single-target damage. From 50 it carries the modifiers the run has taught: Enhanced at 50,
Elite at 70, the first Champion at 90 (a preview of phase 7). Today's separate "champion" enemy on tenth waves is
retired; its role is the Champion tier.

**Fairness** (specification 1, 8, 13): no boss touches, slows, disables or hides a tower; every defence has a cap
(armour has today's 25% floor; damage cuts never above 50%; shields always break); every phase change is shown 1 to
2 s ahead and is a pause, not an escape; no boss releases anything fast (drones at 0.8, behind it); boss offspring
never spawn.

---

## E. Elites

**Compatibility** (yes = allowed; the rules on top: one mobility modifier at most, Accelerated with at most one
durability modifier, no modifier on offspring, every body of a group alike):

| | Reinforced | Hardened | Energized | Regenerative | Accelerated | Resistant | Unstoppable | Volatile |
|---|---|---|---|---|---|---|---|---|
| Grunt | yes | yes | yes | yes | yes | yes | yes | yes |
| Swarm | yes | - | yes | - | - | yes | yes | - |
| Runner | yes | yes | yes | yes | - | yes | - | yes |
| Juggernaut | yes | yes | yes | yes | yes | yes | yes | yes |
| Bulwark | yes | yes | yes | yes | yes | yes | yes | yes |
| Sentinel | yes | yes | - | yes | yes | yes | yes | yes |
| Revenant | yes | yes | yes | - | yes | yes | yes | yes |
| Phantom | yes | yes | yes | yes | - | yes | - | yes |
| Splitter | yes | yes | yes | yes | - | yes | yes | - |
| Carrier | yes | yes | yes | yes | - | yes | yes | - |
| Broodmother | yes | yes | yes | yes | - | yes | yes | - |
| Medic | yes | yes | yes | yes | - | yes | yes | yes |
| Guardian | yes | yes | - | yes | - | yes | yes | yes |

Also no Elite or Champion on Swarm (readability: a Flood stays a flood).

**Recognising a tier at a glance** (never by colour alone):

| tier | what you see |
|---|---|
| Normal | the archetype as drawn |
| Enhanced (1 modifier) | a thin light outline, one modifier icon above it, the modifier's own body change |
| Elite (2) | 20% larger, a bright double outline, two icons |
| Champion (3) | 35% larger, a crest and a pennant, three icons, its own bar at the top of the screen |

| modifier | body change | icon shape |
|---|---|---|
| Reinforced | +10% size, a thick band round the middle | square block |
| Hardened | grey riveted plates on its back | plate with rivets |
| Energized | a thin hexagon shell that flickers when hit | hexagon |
| Regenerative | a ring pulses outward once a second | plus in a circle |
| Accelerated | leans forward, short streaks behind it | double chevron |
| Resistant | a small diamond flashes when an effect is cut short | diamond |
| Unstoppable | a wedge-shaped ram in front; frost cracks off it | wedge |
| Volatile | glowing cracks, a ticking orange core | burst |

**Reward and threat.** A modifier raises threat by its multiplier (A.2) and the reward follows threat (F): a Hardened
Bulwark costs 5.25 and pays 1.5 times a plain one. An Elite pays the product of its two modifiers, a Champion that x1.5.

---

## F. Gold and experience

- A wave pays today's totals (`waveGold`, `waveXp`): the run's economy is unchanged. They are spread by **threat**
  instead of by kind weight and health: an enemy's worth = its threat / the wave's threat x the wave's gold (bosses
  keep today's 30% of the wave's gold). Experience as today (damage dealt as a share of health, 20% on the kill), with
  an enemy's experience worth by threat.
- **Spawners cannot be farmed.** A parent's threat includes its worst-case offspring, and so does its reward. It is
  split: the parent pays its own part on death, each offspring pays its own small part. A Broodmother or the Hive pays
  the part of every young it did **not** release on its death, so killing the mother fast never costs gold, and
  letting it spawn never pays more. Volatile Sparks the same. Total gold of a spawner is fixed at its threat share,
  whatever happens.
- **Pack scale** (H) does not change gold: gold follows threat, not bodies.
- **Calling early.** The bonus stays a share (25%) of the next wave's gold. With formations it becomes a real choice
  because the preview says what comes: calling a Flood onto a board still clearing a Siege is cheap gold; calling a
  Brood while a Convoy walks is greed. Two rules: the "alive" count that refuses a call (`MAX_LIVE_CALL` 300) counts
  the worst-case offspring of living spawners; and a boss wave can be called early, but its boss always spawns at
  35% of its wave, so the call cannot stack two bosses.
- Gold per threat point (measured from the generator): 4.6 at wave 1, 0.90 at 10, 0.51 at 20, 0.38 at 40, 0.57 at 60,
  0.83 at 80, 1.41 at 100 (gold grows x1.04 a wave, threat linearly).

---

## G. What the player is told

**Before a wave: two lines above the tray** (at most about 56 characters each; generated for every wave in
`waves.json` `preview`):

- Line 1: wave, formation (or BOSS, its name and tier, and its one rule), rough count.
- Line 2: the three kinds carrying the most threat with rough counts (exact under 20, then ~5s and ~10s), then
  Champions, Elites and Enhanced by modifier name, then up to three defences (armour, shield, regen, cloak, fast,
  spawns, heals, aura) as words or icons. Too long: the defences go first, then the third kind.

Before wave 40:
```
Wave 40 · BOSS Aegis · shield up 14 s, down 6 s
~25 Sentinels, 18 Revenants · 2 Reinforced · shield
```
Before wave 57:
```
Wave 57 · Column · ~130 enemies
~110 Grunts, 15 Carriers + · 19 Energized · shield
```
Before wave 70:
```
Wave 70 · BOSS Harvester (Elite) · armoured giant
~25 Bulwarks + · 6 Hardened, 3 Regenerative · armour
```
A tap on line 2 opens the full list (every group with count, tier, modifiers, and the formation's question:
"Can you pick the Medics out of the column?"). Spawners show "+ young" ("15 Carriers, up to 150 young").

**A tapped enemy** (one panel, the specification's list): name and family ("Bulwark · heavy"), tier and modifiers
with one line each ("Hardened: armour +0.3 hits"), health and shield as bars with numbers, armour as a number and as
"cuts each hit by X" against the tapped tower's own hit, speed ("slow / normal / fast" with tiles a second), its
ability in one line ("Heals 4 enemies near it by 5% a second"), status effects on it with time left, offspring
("Releases 10 Drones on death"; a Broodmother "6 of 12 left").

---

## H. Limits

- **Bodies per wave, counting every possible offspring** (Carrier 10, Splitter 3, Broodmother 12, Volatile 3, Hive
  80): at most `maxBodies` = 60 at 1, 160 at 10, 240 at 20, 300 at 30, 380 at 50, 420 from 80. Today's `MAX_COUNT` is
  20 at 1, 80 at 10 and does not count offspring; my early values are higher so that a Swarm can be a swarm (71 at
  wave 2), later ones the same. Over the cap the wave becomes **fewer, tougher**: every count is scaled down and
  health scaled up by the same factor (pack scale; threat kept). Pack scale in the run: 1.6 at wave 2, 3.3 at 21, 4.8
  at 69, 6.4 at 106, on Floods (the largest), Infestations, Broods and a few Columns, never on a wave without Swarm
  or spawners: a late Flood is 420 Swarm of about half a Grunt's health,
  like today's late horde (swarmlings at a third of a mite).
- **Alive at once, worst case** (nothing dies before it leaves, and every living parent could die this instant and
  release its young; Broodmothers spawn on schedule): at most 420 per wave, leaving 30 of `HARD_CAP` 450 for the tail of
  the wave before (`ROAD` holds the next wave while more than 25% is alive). If a wave's peak is over, the generator
  stretches it up to x1.5, then makes it fewer and tougher. Highest peaks in the run: 420 (Floods), 400 to 410
  (Infestation, Column with Carriers).
- **Spawns a second**: at most 40 (Floods reach it at wave 21 on).
- `HARD_CAP` (450) still holds new spawns. I ask ENGINE that offspring are never dropped at the cap: they get a
  headroom of 50 above it (a Broodmother waits instead), since the worst case per wave is already bounded.

All 120 generated waves pass every check (`gen.ts` prints "checks: all passed").

---

## Ten example waves (from the generator, seed 20261212)

Grunt health is the wave's; an enemy's health is its factor (A.1) times it. Times are spawn windows.

**Wave 1 · Assault** (budget 13). 13 Grunts of 1,134 health in packs of 6 over 10 s. Exactly today's wave 1 (13
mites of about 1,000, plus today's random elites now folded into the health). Preview: "Wave 1 · Assault · 13
enemies / 13 Grunts".

**Wave 5 · Runners alone** (debut, budget 32 x0.8). 21 Runners of 479 health in packs of 6 over 9 s. Preview: "~20
Runners · fast". Asks: is anything fast enough to turn and hit?

**Wave 10 · BOSS the Harvester** (escort Assault, full budget). 57 Grunts of 1,106; the Harvester (41k health, 37
Grunts' worth, armour 0.3 hits) spawns at 35% of the 13 s window. 1.00 of today's wave 10.

**Wave 15 · Column: Juggernaut first combined** (budget 84). 42 Grunts of 1,281 and 7 Juggernauts of 10,251 (8
Grunts each), mixed in packs of 5 over 15 s. Preview: "~40 Grunts, 7 Juggernauts · bulk".

**Wave 25 · Revenants alone** (debut, budget 131 x0.8). 38 Revenants of 4,260 that heal 2% a second, in packs of 4
over 19 s. Asks: is your damage sustained, or does it pause?

**Wave 40 · BOSS the Aegis** (escort Energy Assault 0.6). 24 Sentinels (7,293 health + 60% shield; one Reinforced) and
18 Revenants (9,724; one Reinforced); the Aegis: 1.98M health, a shield of 60% of it on a 14 s / 6 s cycle. 0.89 of
today's wave 40.

**Wave 50 · BOSS the Harvester (Enhanced)** (escort Column 0.7). 73 Grunts of 8,344 (4 Reinforced) and 15 Guardians of
16,688 (one Reinforced) whose auras cut damage to the Grunts around them by 25%; the Harvester Reinforced, 4.59M.
Asks: can you get the Guardians out of the column, then the giant?

**Wave 70 · BOSS the Harvester (Elite)** (escort Siege 0.7, 45 s). 26 Bulwarks of 41,232 (6 Hardened), 13 Juggernauts
of 131,941 (3 Regenerative); the Harvester Hardened and Regenerative, 6.47M. Preview: "~25 Bulwarks + · 6 Hardened, 3
Regenerative · armour".

**Wave 90 · BOSS the Harvester (Champion)** (escort Invasion 0.7, every body Enhanced or better). 8 Guardians (2
Elite), 16 Sentinels (4 Elite), 7 Broodmothers (2 Elite), 27 Runners (7 Elite Hardened and Resistant, 20 Hardened);
the first Champion, the Harvester Hardened, Energized and Unstoppable, 8.38M. 59 bodies, 143 with all young.

**Wave 100 · BOSS the Colossus** (escort Invasion 0.6). 4 Juggernauts (one Champion: Energized, Hardened, Volatile,
257k), 17 Phantoms (5 Elite), 24 Runners (8 Elite Energized and Volatile), 6 Guardians; the Colossus, 25.0M in four
phases. 1.16 of today's wave 100. Preview: "Wave 100 · BOSS Colossus · 4 phases / 17 Phantoms, ~25 Runners + · 1
Champion, 16 Elite".

(And an ordinary one: **wave 57 · Column**: 108 Grunts (16 Energized), 9 Juggernauts (one Energized), 15 Carriers (2
Energized) over 27 s; 132 bodies, 282 with every Drone.)

---

## What I need from the others

- **COMBAT:** health, speed, armour and shield of the 13 archetypes and the offspring (I used the specification's
  table, armour in reference hits: Bulwark 0.5, Guardian 0.25, Carrier and Broodmother 0.1; shields Sentinel 0.6,
  Guardian 0.3); the Revenant's regeneration (I assumed 2% a second), the Phantom's cloak cycle (I assumed 40% of the
  time), Medic and Guardian numbers (`supportRules` in the JSON). Rerun `gen.ts` with yours: threat follows.
- **ENGINE:** a wave source that takes the generator's output (groups with tiers and modifiers, a spawn schedule)
  instead of `makeWave`; offspring at or behind the parent (today a splitter's riders spawn up to 0.18 tiles ahead
  of it, `fight.ts` line 1827: rule 8.4 says behind); an offspring headroom above `HARD_CAP`; a call-refusal count
  that includes the worst-case young; rewards split by threat as in F; the boss phase machinery (plates, cycles,
  one-way thresholds, guard links). Then the bots, to measure what I could only estimate.
- **ELEMENTS:** Resistant halves the duration of every status, so it must cover the elements' effects too; Hardened
  and Energized are what Corrosion and Shock would answer; Unstoppable halves Frost's slow. If an element shreds armour,
  the Leviathan's plates should take it.
- **Mock-ups:** the two preview lines (G), the tier outlines and modifier icons (E), the boss bar with phases.

---

## What I decided

1. Threat by a formula from the enemy's own numbers (speed^0.7, armour x2 in reference hits, shields x1.4, specials,
   support, worst-case offspring), with lower costs than the specification for slow and defended enemies.
2. Waves 1 to 10 keep today's counts and health; the budget follows today's `waveBudget` to 20, then climbs slower
   while health per enemy climbs faster; a health shift eases 36 to 60 by 8% and adds 10% by 100.
3. 13 formations (Column added, "Hive" renamed Brood) with their own rhythm and length; a debut wave type.
4. Each archetype alone, then with Grunts, then in the mix; modifiers one by one from 52 to 66 each in a different
   known formation; Reinforced at 19 replaces today's random elites; Elite at 71, Champion at 90/91.
5. Bosses at 20, 40, 60, 80, 100; the Harvester at 10, 30, 50, 70, 90 carrying the run's modifiers; bosses cycle after
   100.
6. Gold and experience by threat; spawners pay a fixed amount whatever they spawn.
7. A per-wave body cap that counts worst-case offspring (fewer, tougher above it), a worst-case alive cap of 420.

## What I am unsure of

1. **Every threat cost** is an estimate. The speed exponent (0.7) and the armour factor (x2) are the two numbers that
   move the most; they should be fitted with bots once the archetypes run (one formation at a time, budget fixed,
   look for the same leak rate).
2. **Whether formations make the middle dangerous enough.** The balance found the run all-or-nothing. Formations
   that a board cannot answer (Ghost Wave without area damage, Blitz without fast towers) should leak a little instead
   of drowning; only bots on the real archetypes can show it.
3. **Pack scale on Floods** (up to x6 health late): a late Flood is 420 bodies of half a Grunt. Today's hordes do the
   same, but it blurs Swarm and Grunt; raising the cap above 420 is ENGINE's call (phone performance).
4. **The Harvester at 0.6 to 0.77 of today's boss** at 30, 50, 70, 90: if the owner wants every tenth wave to be a
   wall, raise its share to today's.
5. **Phase 5's density of debuts** (a new modifier every two to four waves). It reads well in a table; a player may
   feel it as many small lessons. The alternative is one modifier per 5 waves into phase 6.

## Questions only the owner can answer (with my recommendation)

1. **Is wave 100 the end of a campaign, or a mark in an endless run?** Recommend: the campaign ends at 100 with a win
   screen; endless is a choice after it, a separate score.
2. **Should a first-time player win the campaign?** Today `human` passes 100 easily (falls at 140 to 160 with my curves,
   150 to 160 today). Recommend: yes for a good first run of the `human` kind, so keep the late shift at +10%; a harder
   mode can raise it.
3. **May the Harvester stay** as the odd tenth-wave fight (my plan), or should every tenth wave be one of the five?
   Recommend: keep it; it is the player's yardstick and it is already drawn.
4. **Are the boss names and the formation renamed "Brood" fine?** They are the specification's own names except Brood.
   Recommend: yes.
5. **If Plasma became a seventh weapon** instead of an element: nothing in this plan changes except the Aegis and the
   Sentinel/Energy Assault waves, which would get a natural counter; the Energized modifier would be its target.
   Recommend: keep it an element (the lead's assumption).
6. **Should the preview show offspring** ("15 Carriers, up to 150 young")? Recommend: yes in the expanded list, not in
   the two lines.

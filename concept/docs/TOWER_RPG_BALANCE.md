# Tower RPG: balance

Written by the balance agent, 2026-12-07. Two phases: (1) the six weapons against each other, specialists against
hybrids, by numbers in `src/rpg/data/weapons/*.ts`; (2) the run itself after the first playtest
(`PLAYTEST_RPG_1.md`, finding 1), by numbers in `src/rpg/sim/rules.ts` and new bot policies. No mechanic, no node
structure, cost, requirement or grant was changed. `bunx tsc --noEmit` is clean and all rpg tests pass (539).

Tables marked FINAL are on the final numbers and rules; the full matrix of the final state is in the appendix
(`<scratchpad>/rpg-balance/final/`), with the instructions to re-run it.

## 1. The instrument

`scripts/rpg-balance.ts` (new) and extensions of `scripts/rpg-bots.ts`.

```
bun scripts/rpg-balance.ts builds                                   every build key (18 specialists, 77 hybrids)
bun scripts/rpg-balance.ts board  --build=cannon/spec/heavy --seed=1 [--max=200] [--json=f]
bun scripts/rpg-balance.ts matrix --builds=all|specs|<weapon>|<k1,k2> --seeds=1,2 --jobs=3 --max=170 --out=<dir> [--skip]
bun scripts/rpg-balance.ts table  --out=<dir> [--builds=..]         the board table from a matrix's files
bun scripts/rpg-balance.ts profile [--builds=..] [--levels=12,20,40] [--json=f]
bun scripts/rpg-balance.ts ablate --builds=.. [--level=40]          nodes worth under 1% of the build that buys them
bun scripts/rpg-balance.ts mixed  --policy=specialist|hybrid|... --seeds=1,2     damage share per weapon
bun scripts/rpg-balance.ts policy --policy=human|tall|casual|none|specialist|hybrid --seeds=1,2,3,4,5
                                  [--weapon=railgun] [--build=railgun/spec/mass]   wave, minutes, slope, power felt
bun scripts/rpg-balance.ts board ... --scale=4                      probe only: the weapon's base damage x4 for this run
```

- **Boards of one build.** Every tower of the board is the same weapon with the same build; same tiles (the bots'
  best-coverage tile), same gold rules as the run (train 30%, a tower whenever affordable), seeds 1 and 2. Build
  keys: `<weapon>/spec/<path>` and `<weapon>/hyb/<secondary>/<hybrid keystone>[/<path>]`.
- **Sensible wish lists.** Specialist: 7 points of its path, the keystone at level 12, the rest of the path, the other
  paths row by row. Hybrid: 7 points of the path, the primary keystone at 12, the gateway, 2 points of the secondary
  tree, the 3-point hybrid node, the hybrid keystone (level 24 by points), then the rest of the path, the pairing's
  nodes, the secondary tree. A keystone not yet allowed is skipped (the points go on down the list); when the level
  and the points for the strict list allow it, the tower resets (respec is free in the prototype) and rebuilds in
  order. The greedy part saves for an open node it cannot afford yet instead of spending single points elsewhere.
  Small per-path overrides where row order is not what a player would buy (`ORDER`, `PRE`, `EXTRA` in the script):
  Precision buys crit before range; Siege buys Armour Crack before range; Focused Laser and Pulsed Laser take Spill
  (an ordinary node of the Sweep path) because a single-target beam otherwise has no answer to the horde waves;
  Autocannon (and a hybrid Sniper) take Twin Feed and Ricochet for the same reason; Multi-Rail takes Lead Solution
  and Overpenetration. These are cross-path ordinary nodes, which the design allows.
- **Per board:** wave reached; at waves 40, 60, 80, 100 the mean front (how far down the lane the furthest enemy came,
  over the 10 waves before; 0 to 1) and the gate lost so far; damage by source.
- **Profile:** one tower at tile (4,3) (between the lane's first two legs) at level 12, 20, 40 against the enemies of
  the wave that level meets on the pace, 30 s: `crowd` (a pack of 8 mites a second, 5 x the reference tower's DPS
  each, no armour), `armour` (a brute every 0.7 s, 30 x, the wave's armour), `boss` (one standing boss, endless
  health, boss armour). Damage in thousands.
- **Ablation:** for each node a build owns at level 40, the profile damage with that node taken out (points left
  unspent); under 1% in all three crowds = dead weight for that build. (The gateway rows it prints are an artifact:
  the ablation re-picks the mastery.)
- **Facts learned that matter for reading every table:** boards die in tiers at the boss waves (every 30th): 120,
  150, 180. Past wave 100 enemy health grows x1.05 a wave, so ending at 122 instead of 152 means about x4 less
  power. Outcomes are all-or-nothing: a board that clears waves 20 to 45 lives to the late wall.

## 2. Phase 1: weapon parity

### 2.1 What was wrong (before)

Boards of one build on the original numbers (the final instrument, original rules, seeds 1 and 2):

| build | wave | top sources |
|---|---|---|
| gunner rapid / heavy / precision | 23 / 19 / 17 | direct 100% |
| cannon heavy / cluster / siege | 152 / 152 / 28 | blast, aftershock, bomblets |
| missile swarm / cruise / seeker | 35 / 42 / 26 | warhead, direct |
| railgun velocity / mass / multi | 44 / 28 / 33 | direct |
| arc chain / voltage / network | 32 / 25 / 28 | chain, link |
| beam focus / sweep / pulse | 19 / 25 / 27 | direct, spill |

Hybrids (first instrument): every Gunner and Beam hybrid ended at 15 to 22; the survivors (120 to 172) were nearly all
`X + Cannon` (Volatile death explosions, Chain Reaction) and `Cannon + Arc` (Arc charge in every blast).

Mixed boards (all six weapons in turn), damage share before: specialist bots Cannon 33%, Missile 34%, Gunner 3%;
hybrid bots Gunner 42 to 45% (all of it Gunner + Cannon's Volatile), Beam 2%.

**The cause.** Enemy health is set from the reference board's DIRECT DPS times a difficulty that phase 3 raised x3
for waves 8 to 45, because real boards multiply direct DPS with areas. That made every single-target weapon too weak
by a factor of about 5 to 10: a Cannon shell hits 5 to 20 packed enemies (blast to up to 40, bomblets each with their
own blast), and that multiplier grows with crowd density, which grows with the wave. Probing with a base-damage
multiplier (`--scale`): the Rapid Gunner board needs x4 to reach 117 and x8 for 129; Beam Focus more than x8;
Siege, Mass, Sweep about x3. Base damage cannot carry it: x4 on the five weak weapons lifts `none` from 18 to 34-38 and
`casual` from 32 to 81. So the power went where `casual` (cheapest nodes first, never a keystone) and `none` never go:
keystones and 2+ point mechanics; 1-point attributes only on weapons whose share of `casual`'s damage is small.

Two other causes, "multipliers that scale too well":
- **Volatile** (Cannon mastery): a kill explodes for a share of the dead enemy's MAX health on everything within one
  tile (up to 40). Damage that grows with enemy health by itself and with crowd density; on a Sniper or a missile it
  was 45 to 62% of the board's damage.
- **Arc charge on Cannon + Arc**: every enemy inside a blast gains charge (x4 per hit), so every blast fills dozens of
  discharges at once (89 to 93% of Capacitor Shell's damage).

### 2.2 Every number changed, and why

Gunner (`gunner.ts`)
- Gatling damage x0.7 -> x3.5 (rate x1.5 and spin +50 unchanged). The Gatling sits at the 40/s fire-rate cap, so only
  damage could carry it. Its numeric trade-off (-30% per shot) had to go; the trade-off text now names what is left
  (spin-up time, lost on pauses, the cap, lighter bullets against armour). **For the lead: its trade-off is no
  longer a number** (see 4).
- Autocannon damage x1.9 -> x11; Sniper damage x3 -> x15. Single-target keystones must carry what an area weapon gets
  from the crowd.
- Heavy Calibre +12%/rank -> +25%; Dense Core +6% -> +12%; Targeting Optics +4 -> +8; Expanding Rounds +0.2x -> +0.4x:
  the Gunner died from wave 4 on at levels 1 to 11 (Gunner is about 10% of `casual`'s damage, so this was affordable).
- Twin Feed every 4th -> every 3rd shot (stat base); Ricochet 1/2 -> 2/4 enemies; Kill Order +15% -> +40%.
- Gunner + Railgun Kinetic Spike: damage gained per enemy pierced 25% -> 10% (stat base): it reached 161 against the
  best Gunner specialist's 142; now 152.
- Kept by tests (they hardcode these): Fire Rate 15%/rank, Spin-Up 25/rank, Gatling spin +50, Weak Point every 6th/4th.

Cannon (`cannon.ts`)
- Siege Cannon damage x1.8 -> x7, blast radius x0.5 -> x0.75 (still a trade-off). Heavy and Cluster unchanged.
- Volatile 10% -> 2% of max health, Unstable Mix +5 -> +1 per rank (cause above).
- Cannon + Arc gateway charge per hit x4 -> x1 (cause above, in two steps); text says 10 charge. (Capacitor Shell's
  jumps x4 and +70 are pinned by a test.)

Missile (`missile.ts`) (the Missile carries `casual`, so no 1-point node changed)
- Swarm Launcher damage per missile x0.4 -> x0.8 (direct DPS x2.8); Cruise Missile x3.5 -> x7; Seeker Battery x1.25 ->
  x15, its mark +10% -> +20%.
- Target Marking rank 2 +20% -> +30% (rank 1 and Terminal Guidance and Seeker's 2 fly-ons are pinned by tests).

Railgun (`railgun.ts`)
- Hypervelocity fire rate +30% -> +130% (damage -30% kept); Mass Driver damage x2.6 -> x10.
- Railgun + Arc: charge per pierced enemy x3 -> x2 (20 charge); Ground Fault 20% -> 10% per linked enemy (169 -> 162).
  Railgun + Cannon Rolling Charge growth 25% -> 12% per explosion (171 -> 163). Both scale with the enemies one shot
  pierces.
- Multi-Rail damage per line -25% -> -10%; side lines 60% -> 100% of the main line (stat base); Rail Sync +10 -> +20
  per rank; Charged Rails +8% -> +25% per rank; gap between lines 2 -> 1.2 units, so two lines can hit one brute or
  champion; Lattice Lines +30% -> +100% (extra damage taken is capped at +100% anyway).

Arc (`arc.ts`)
- Chain Lightning growth per jump +10% -> +50% (damage -25% kept: a real loss on a lone target); High Voltage damage
  x1.7 -> x4, +100% to stunned; Tesla Network link damage +30 -> +300 points.
- Static Link 40% -> 120%; Lingering Charge +10 -> +20 per rank; Death Spark 60/120% -> 150/300%; Overload x2.5 -> x4;
  Step-Up Coils +12% -> +25%; Sustained Current +6 -> +12; Spark Gap +4 -> +6; Quick Recharge +10% -> +15%.
- Arc + Cannon explosion per jump 20% -> 6% (base and gateway text), Final Charge per jump x3 -> x2. It still reaches
  165 to 168 (see 4).
- Kept by a test: Forking Bolt 15/30%.

Beam (`beam.ts`)
- Focused Laser: focus build +50% -> +100%, cap +150 -> +250 (stat max 300 -> 500), damage x0.8 -> x2.5; its trade-off
  is the focus reset on every target (kept). Sweeping Laser damage x0.75 -> x1.5 (focus cap halved kept). Pulsed
  Laser damage x1.2 -> x6, crit damage +0.5x -> +1.5x (one pulse a second kept: a test pins it).
- Lens Power +10% -> +25%; Heat Sinks +8% -> +20%; Deep Focus +20 -> +40; Fast Focus +2 -> +4; Focusing Optics +4 ->
  +8; Hard Light +0.3x -> +0.5x (the Beam is about 3% of `casual`).
- Spill 25/40% -> 30/50%; Broad Lens radius +2/+4 -> +1/+2 (Spill on a fully focused beam was 43% of a mixed board's
  damage with radius 7); Scorch 20% -> 50%; Overcharge 80% -> 100%.

### 2.3 Results (FINAL numbers and FINAL rules)

Boards of one build, two seeds for specialists, one seed for the hybrids (the full tables are in the appendix):

| weapon | specialists | best hybrids | (a) best | (b) spread | (c) best hybrid vs best specialist |
|---|---|---|---|---|---|
| Gunner | rapid 131.5, heavy 131, precision 142 | Railgun Kinetic Spike 152, Missile Rocket Battery 154, Beam Rolling Lock 129 | 154 | 0.92 | 154/142 = +8%: met |
| Cannon | heavy 154, cluster 153, siege 153 | Arc Capacitor Shell 174, Gunner Hammer Cycle 168, Arc Storm Front 162 | 174 | 0.99 | +13%: not met (Capacitor Shell, test-pinned) |
| Missile | swarm 139.5, cruise 152, seeker 153 | Cannon Shockwave Warhead 158, Beam Orbital Strike 157, Arc Thunderhead 146 | 158 | 0.91 | +3%: met |
| Railgun | velocity 141, mass 152, multi 122 | Cannon Rolling Charge 163, Arc Ground Fault 162, Gunner Rail-Gatling 134 | 163 | 0.80 | +7%: met |
| Arc | chain 132, voltage 148, network 132 | Cannon Final Charge 168, Chain Demolition 165, Gunner Hammer Bolt 149, Railgun Breach Bolt 142 | 168 | 0.89 | +14%: not met (Arc + Cannon) |
| Beam | focus 141, sweep 145.5, pulse 151 | Cannon Critical Pressure 157, Missile Seeker Swarm 141, Arc Ion Web 134 | 157 | 0.93 | +4%: met |

Renamed on 12 December 2026 (concept/docs/next/RENAMES.md): Critical Pressure -> Critical Strain; the Arc's voltage form is the Heavy Arc.

- (a) best single-weapon board of each weapon: the specialists alone 142 to 154 (within 8%); counting hybrids 154 to
  174 (the two Arc-charge / Cannon-cascade outliers make it 12%).
- (b) specialists within 15%: met for five weapons; Railgun not (Multi-Rail 122 stops at the wave-120 boss: three
  parallel lines do little against one big target; Mass 152). "Each best at something" in the profile: met for
  Cannon, Missile, Beam; Gunner Precision, Railgun Mass and Arc Voltage lead every column at level 40.
- (c) best hybrid within 10% of the best specialist, neither always better: met for Gunner, Missile, Railgun, Beam;
  not for Cannon (Capacitor Shell 174) and Arc (Arc + Cannon 165 to 168). Specialists still beat many hybrids
  (Gunner+Beam 129, Railgun+Gunner 134, Arc+Railgun 142, Beam+Arc 134).
- Nobody is immortal: the strongest hybrids run to 200 end at 162 to 174.
- (d) mixed boards: not met (2.4). (e) dead nodes: 2.5. (f) run length and pace: 3.3.

Profile, specialists, before -> after (damage in 30 s, thousands; L = tower level):

| build | crowd12 | armour12 | boss12 | crowd20 | armour20 | boss20 | crowd40 | armour40 | boss40 |
|---|---|---|---|---|---|---|---|---|---|
| gunner/spec/rapid | 49 -> 218 | 16 -> 189 | 24 -> 242 | 79 -> 411 | 20 -> 349 | 32 -> 444 | 165 -> 972 | 85 -> 940 | 106 -> 1064 |
| gunner/spec/heavy | 24 -> 169 | 21 -> 151 | 26 -> 191 | 45 -> 331 | 40 -> 297 | 48 -> 365 | 127 -> 1017 | 117 -> 1004 | 130 -> 1116 |
| gunner/spec/precision | 32 -> 143 | 27 -> 165 | 27 -> 169 | 90 -> 565 | 67 -> 539 | 48 -> 405 | 324 -> 2497 | 253 -> 2464 | 222 -> 2355 |
| cannon/spec/heavy | 428 -> 428 | 172 -> 172 | 25 -> 25 | 1217 -> 1217 | 358 -> 358 | 37 -> 37 | 2828 -> 2828 | 918 -> 918 | 148 -> 148 |
| cannon/spec/cluster | 627 -> 627 | 220 -> 220 | 63 -> 63 | 1200 -> 1200 | 405 -> 405 | 178 -> 178 | 3162 -> 3162 | 1097 -> 1097 | 447 -> 447 |
| cannon/spec/siege | 69 -> 301 | 47 -> 160 | 37 -> 146 | 137 -> 748 | 59 -> 258 | 83 -> 326 | 1132 -> 3157 | 317 -> 1826 | 230 -> 928 |
| missile/spec/swarm | 162 -> 268 | 34 -> 104 | 30 -> 80 | 313 -> 478 | 64 -> 207 | 55 -> 178 | 1121 -> 1913 | 228 -> 769 | 140 -> 439 |
| missile/spec/cruise | 524 -> 806 | 133 -> 272 | 28 -> 56 | 592 -> 1174 | 170 -> 346 | 34 -> 69 | 1923 -> 3049 | 660 -> 1414 | 152 -> 309 |
| missile/spec/seeker | 31 -> 421 | 28 -> 403 | 33 -> 454 | 50 -> 698 | 51 -> 784 | 62 -> 906 | 385 -> 3162 | 364 -> 3284 | 432 -> 6404 |
| railgun/spec/velocity | 118 -> 174 | 50 -> 81 | 20 -> 31 | 388 -> 585 | 212 -> 323 | 28 -> 42 | 1064 -> 2193 | 596 -> 1220 | 86 -> 174 |
| railgun/spec/mass | 78 -> 208 | 63 -> 244 | 26 -> 100 | 104 -> 303 | 100 -> 341 | 34 -> 132 | 646 -> 2619 | 577 -> 2962 | 97 -> 504 |
| railgun/spec/multi | 81 -> 146 | 56 -> 137 | 40 -> 80 | 170 -> 328 | 126 -> 279 | 59 -> 115 | 429 -> 797 | 342 -> 754 | 51 -> 65 |
| arc/spec/chain | 75 -> 153 | 50 -> 121 | 8 -> 8 | 132 -> 270 | 84 -> 206 | 9 -> 9 | 343 -> 935 | 209 -> 760 | 18 -> 26 |
| arc/spec/voltage | 41 -> 122 | 34 -> 115 | 19 -> 58 | 72 -> 209 | 70 -> 277 | 38 -> 138 | 287 -> 1143 | 267 -> 1572 | 61 -> 258 |
| arc/spec/network | 46 -> 139 | 29 -> 92 | 8 -> 9 | 83 -> 288 | 46 -> 158 | 10 -> 11 | 217 -> 832 | 151 -> 624 | 17 -> 24 |
| beam/spec/focus | 19 -> 69 | 19 -> 81 | 42 -> 265 | 242 -> 564 | 59 -> 327 | 48 -> 322 | 606 -> 1829 | 166 -> 1046 | 175 -> 1267 |
| beam/spec/sweep | 98 -> 193 | 30 -> 99 | 8 -> 24 | 274 -> 468 | 45 -> 198 | 11 -> 41 | 766 -> 1763 | 152 -> 914 | 65 -> 317 |
| beam/spec/pulse | 99 -> 117 | 32 -> 37 | 40 -> 43 | 193 -> 430 | 104 -> 464 | 72 -> 416 | 527 -> 1227 | 212 -> 1308 | 176 -> 1839 |

### 2.4 Mixed boards: damage share

| run | wave | gunner | cannon | railgun | missile | arc | beam |
|---|---|---|---|---|---|---|---|
| specialist before (s1/s2) | 122/127 | 3% | 33% | 14% | 34% | 5% | 11% |
| hybrid before | 138/137 | 43% | 16% | 8% | 26% | 6% | 2% |
| specialist, phase-1 numbers, old rules | 141 | 4% | 16% | 13% | 18% | 6% | 43% |

| specialist, FINAL rules, before the last Spill trim (s1/s2) | 141/137 | 3% | 21% | 17% | 20% | 7% | 31-32% |
| specialist, FINAL (Spill 25/40, Scorch 40) | 141 | 3% | 22% | 18% | 22% | 7% | 28% |
| hybrid, FINAL rules (s1/s2) | 141/141 | 32%/27% | 18%/16% | 12% | 23%/30% | 12%/11% | 4%/3% |

Target (d) is NOT met: in the specialist mix the Beam's Spill still deals 28% and the Gunner only 3%; in the hybrid mix
Gunner + Cannon (the standard hybrid bot gives every Gunner the Cannon mastery) deals 27 to 32% and the Beam 3%. Why
numbers alone do not close it: in a mixed board the area weapons and Spill kill the packed enemies before a
single-target Gunner bullet arrives (overkill and target theft), and the Gunner's power on a board of its own needs
x10 keystones; pushing it further to win shares in mixed boards would break its own board (it already reaches 132
to 152 alone). A Spill below 25/40 costs the Focused and Pulsed Laser boards their answer to hordes. The standard
bots' fixed choices also matter (every hybrid Gunner takes the Cannon mastery, every specialist Beam takes Focus and
then Spill).

The 43% Beam row is what made me cut Broad Lens (Spill radius 7 -> 5) and keep Spill at 30/50%.

### 2.5 Dead nodes (ablation at level 40, under 1% in crowd, armour and boss)

Specialists:
- Gunner: Stun Rounds (all three builds), Shredder (Autocannon: already ignores ~90% of armour, so shredding it does
  nothing), AP Rounds for the Sniper (its hits are so big that armour is a rounding error).
- Cannon: Spotter (Siege).
- Missile: Spread Fire and Threat Sorting (targeting only; the profile cannot see their effect on a lane), Blast
  Charge on the Seeker Battery (it has no blast).
- Railgun: Tungsten Core and Shatter on the Mass Driver (it ignores all armour already); Twin Rail and Wide Gauge on
  Multi-Rail are NEGATIVE in the profile (side lines splay away from the target).
- Arc: Rebound.
- Beam: none under 1%; Hot Spot and Charge Coils near it.

Hybrid keystones that add under 1% in the profile (candidates; a profile cannot see lane effects such as stuns or
re-targeting): Gunner+Cannon Shell Rounds and Limpet Rounds, Gunner+Railgun Kinetic Spike, Gunner+Arc Thunderstorm,
Cannon+Gunner Rolling Barrage, Cannon+Missile Stalker Shell, Cannon+Beam Meltdown, Missile+Gunner Reload Surge,
Missile+Cannon both keystones, Missile+Arc Relay Warhead, Railgun+Missile Hunting Slug and Kill Chain, Railgun+Cannon
Concussion Line, Arc+Gunner Scatter Volley, Arc+Cannon Chain Demolition and Detonation Loop, Arc+Missile Relentless
Bolt, Arc+Beam Tether Web, Beam+Gunner Bolt Storm, Beam+Railgun Endless Line, Beam+Arc Overload Discharge.
Secondary nodes that do nothing on some primaries, as the data fix already said: Missile's Redirect, Second Wind and
Overkill Guard on Cannon, Railgun and Arc; Railgun's Hardened Tips and Deep Penetration on Cannon, Missile, Beam;
Gunner's Wind-Up on Missile and Arc; Cannon's Volatile on Railgun+Cannon (its kills come from detonations at depth 2).

Not fixed with numbers: most of these are utility (a stun, a targeting rule) whose worth is on the lane, or overlap
with a keystone (armour ignored twice). Numbers cannot make "ignore armour" matter on a tower that already ignores
all of it. See 4.

## 3. Phase 2: the run (after the playtest)

### 3.1 The yardsticks

Two new policies in `scripts/rpg-bots.ts`:
- `human`: plays like the tester. Towers: 3, rising to 6 by wave 15, then one more every 8 waves (the cap rarely binds:
  gold does); weapons in turn; tiles: the first free tile along the lane. Points: only every 2nd wave, on the game's
  suggestion (`src/rpg/game/suggest.ts`), saving for a keystone once its path is ready and buying it when it can (the
  tester bought Mass Driver at 13). Training: one level for the lowest tower every 5th wave; otherwise gold is left
  lying. Waves: calls the next wave whenever the call button pays and the wave before has finished spawning, even
  with enemies on the lane (22 waves in 4 minutes is only possible that way: the tester's runs died of that greed).
- `tall`: 3 towers, every coin into training them once they stand, a specialist build with its keystone at 12
  (measured as 3 Mass Driver Railguns, the tester's plan, and as 3 Precision Gunners and 3 Cluster Cannons).

Calibration on the OLD numbers (original weapons, original rules), five seeds:

| policy | waves | game minutes | tester |
|---|---|---|---|
| human | 25, 26, 20, 24, 23 | 3.5 to 4.6 | 14 to 22 in about 4 minutes |
| tall (3 Mass Driver) | 23, 21, 23 | 8 to 9 | 18, and 21 trained with all gold |
| casual | 32, 33 | 9 to 10 | |
| none | 18, 18 | 8 | |

`human` is a little stronger than the tester (she also lost points and gold to the interface, findings 2 and 3).

### 3.2 What changed in the rules (`src/rpg/sim/rules.ts`)

- `DIFFICULTY` [[1,0.6],[8,0.91],[20,2.0],[30,3.6],[45,4.5],[60,4.65],[100,4.95]] -> [[1,0.6],[8,0.91],[20,1.6],
  [30,2.4],[40,3.3],[50,4.3],[60,4.8],[100,5.2]]: the steep climb of waves 20 to 45 that made the wall at 18 to 22 is
  eased and spread to wave 60; the plateau is a little higher (the weapons are stronger late).
- `WAVE_DUR` {10, 0.12/wave, max 18} -> {10, 0.3/wave, max 30}: waves spawn over 12 s at wave 7 (as before), 19 s at 30,
  25 s at 50, 30 s from 67. The first minute is unchanged (first tower about 24 s, first kill at once); later waves
  come slower and are less packed. Answer to "slower or more": slower; a player who calls early still can.
- Gate cost by health: swarmling 1 -> 0.4, runner 1 -> 0.7 (a leaking horde cost about three times what a mixed wave
  of the same health costs: hordes were the walls); champion 15 -> 5, boss 30 -> 10 (a boss that slips through is a
  step the gate recovers from, not the end).
- Unchanged: price growth (1.4 was tried: no effect, wide boards are gold- or cap-limited), training rate, XP curve,
  `LATE` (x1.05 a wave past 100), `GATE_REGEN` 2.

Curve before and after (wave health, enemies, spawn time, kill gold; gold is unchanged):

| wave | health before | after | enemies | spawn time before | after | kill gold | difficulty before | after |
|---|---|---|---|---|---|---|---|---|
| 5 | 28k | 28k | 41 | 11s | 12s | 70 | 0.78 | 0.78 |
| 10 | 74k | 70k | 22 | 11s | 13s | 85 | 1.09 | 1.03 |
| 15 | 133k | 113k | 120 | 12s | 15s | 104 | 1.55 | 1.31 |
| 20 | 263k | 210k | 25 | 12s | 16s | 126 | 2.00 | 1.60 |
| 25 | 436k | 311k | 200 | 13s | 18s | 154 | 2.80 | 2.00 |
| 30 | 1013k | 676k | 43 | 14s | 19s | 187 | 3.60 | 2.40 |
| 35 | 969k | 708k | 265 | 14s | 21s | 228 | 3.90 | 2.85 |
| 40 | 1600k | 1257k | 58 | 15s | 22s | 277 | 4.20 | 3.30 |
| 45 | 1692k | 1429k | 315 | 15s | 24s | 337 | 4.50 | 3.80 |
| 50 | 2519k | 2380k | 71 | 16s | 25s | 410 | 4.55 | 4.30 |
| 60 | 4410k | 4553k | 144 | 17s | 28s | 607 | 4.65 | 4.80 |
| 80 | 6087k | 6340k | 178 | 18s | 30s | 1330 | 4.80 | 5.00 |
| 100 | 7641k | 8027k | 184 | 18s | 30s | 2914 | 4.95 | 5.20 |
| 120 | 31274k | 32854k | 216 | 18s | 30s | 6384 | 4.95 | 5.20 |
| 150 | 147453k | 154900k | 307 | 18s | 30s | 20707 | 4.95 | 5.20 |

### 3.3 Results (FINAL rules and weapons)

| policy | seeds: wave reached | game minutes | first loss -> end | slope (last full gate -> end) | below 75 -> end | best tower level at 10/20/30 |
|---|---|---|---|---|---|---|
| human | 140, 141, 142, 133, 134 | 55.3 to 59.7 | 136, 137, 138, 129, 130 | 18, 19, 10, 11, 12 | 112, 113, 117, 105, 100 | 8/13/18 |
| tall (3 Mass Driver) | 107, 108, 107, 109, 107 | 50.1 to 51.1 | 27, 35, 31, 32, 27 | 15, 16, 15, 17, 15 | 7, 6, 6, 9, 5 | 10/17/21 |
| tall (3 Precision Gunners) | 47, 46 | 17.8 to 18.3 | 44, 43 | 16, 15 | 11, 10 | 9/17/21 |
| tall (3 Cluster Cannons) | 112, 110 | 54.5 to 55.9 | 65, 63 | 20, 30 | 2, 16 | 10/18/23 |
| casual | 130, 132, 132, 132, 132 | 62 to 63.5 | 96, 110, 128, 99, 101 | 8, 10, 10, 12, 10 | 7, 9, 9, 9, 9 | 8/12/15 |
| none | 23, 22, 22, 22, 22 | 10.5 to 10.7 | 19, 18, 18, 18, 18 | 19, 18, 18, 18, 18 | 6, 5, 5, 5, 5 | 9/13/0 |
| specialist (mixed) | 141, 137 | 71.9 to 74.5 | 19, 95 | 12, 8 | 3, 5 | 10/16/21 |
| hybrid (mixed) | 141, 141 | 75.1 to 76.3 | 19, 19 | 12, 12 | 3, 3 | 10/16/21 |

Pace (`--pace`, half health, to wave 80, the busiest tower): level 10/20/30/40 at waves 8/22/46/71 on both seeds (target 8/25/45/70): unchanged, experience follows the wave, not its length.

`none` now reaches 22 to 23 (18 before): the eased ramp of waves 20 to 30 lifts it too. Phase 1 kept it at 18; the phase 2 targets do not name it.

Cliff measure: "first loss" is the first wave the gate lost anything (every policy loses a few points to early leaks);
"slope" counts the waves from the last wave the gate stood at 100 to the end; "below 75" the waves from the first
wave it stood under 75 to the end.

### 3.4 What I found, and what numbers cannot do

1. **The run is all-or-nothing, and that is structural.** A board's fate is decided between waves 25 and 45: it
   either cannot keep up there (it then dies within a few waves, because leaked enemies pay neither gold nor
   experience, so a board that leaks falls further behind), or it clears that stretch and lives to the late wall
   (120 to 150), because from wave 45 its power (more towers, levels, and above all its keystones, now large
   multipliers) grows faster than enemy health. Thirteen curves were tried in a copy (`<scratchpad>/rpg-balance/exp`).
   Every one gave `human` either 25 to 33 or 123 to 142, never 35 to 50 on most seeds. Even 50% more health from wave
   60 on did not stop a `human` that cleared wave 40. The target "human 35 to 50" sits exactly in the gap.
2. I chose the curve on which `human` clears the crisis (it nearly falls at 28 to 38: gate down to 7 to 30 on some
   seeds, then wins it back at +2 a wave) and goes on for about an hour of game time. This gives the tester's
   kind of player "super many waves", which is the owner's wish. The other side: `human` then ends near the
   specialist bots (133 to 142 against 137 to 141), `casual` (130 to 132) does NOT go further than `human`, and
   `tall` (3 towers) ends earlier than `human`: 107 to 109 with Mass Driver Railguns, 110 to 112 with Cluster Cannons,
   46 to 47 with Precision Gunners (three single-target towers cannot hold the hordes).
3. **Why `tall` cannot keep up late:** levels stop at 40 and a tower's power stops with them, while a wide board keeps
   adding towers. After its 3 towers reach 40, every coin of a tall player is wasted. Numbers in `rules.ts` cannot fix
   it (the level cap is `RULES.levelCap` in `src/rpg/data/rules.ts`, not mine, and a gold sink is a rule). Options
   for the lead and owner: training past 40 (+X% per extra level, endless gold sink), or a board cap far below 30 so
   that height matters.
4. **Why `casual` falls behind `human`:** `casual` never buys a keystone (5 points: its cheapest-first order reaches
   them last), and phase 1 put most of each weapon's power in keystones (because `casual` and `none` had to stay at
   30 to 40 and 18). `human` buys keystones. If the owner wants a first-time player's own sense of "I built it right"
   to matter, this is good; if `casual` must beat `human`, the suggestion should never lead to a keystone (it does
   not: `human` buys it on its own, as the tester did).
5. **Power felt:** by direct DPS, the best `human` tower at wave 30 (level 17 to 18, usually still without keystone:
   1,500 to 2,100) does not yet equal the whole wave-10 board (2,700 to 3,300). It does from its keystone on (5 to 15
   times its damage). Training costs per level (a tower at the board's average level): 120 to 134 gold at wave 10,
   291 to 364 at 20, 432 to 606 at 30, 494 to 778 at 40, against a wave's kill gold of 85, 126, 187, 277: about two
   waves of income per level. Experience is fast enough at the tester's pace (her best tower was level 19 at wave
   21; `human`'s best is 13 at 20 and 17 to 18 at 30, because it trains rarely). The lever for "felt power" before the
   keystone is training: halving `TRAIN_RATE` would put a `human` tower 3 to 5 levels higher by wave 30.
6. **The cliff is mostly gone in the sense the tester met it:** on these rules no board loses 75 gate in two waves at
   wave 20; boss waves cost at most 10. Where `human` does fall in the crisis (1 seed in 5 on some curves), it still
   falls in 4 to 8 waves; the slope is a property of the snowball (point 1).

## 4. For the lead: what should change in a mechanic or a rule

1. Enemy health is pinned to direct DPS; area damage scales with crowd density, which grows with the wave. A rule
   that health follows a reference board including areas (or caps the targets of blasts per shot at a number that
   grows slower) would let single-target weapons be balanced without x10 keystones.
2. Cluster Cannon's "round again" (`throwBomblets` 'group': with one enemy in range, every bomblet goes to it) makes
   the crowd keystone the best boss killer of the Cannon (447k on a boss at level 40 against Heavy Artillery's 148k).
   Its trade-off ("a lone tough enemy takes less") is false. At most one bomblet per enemy, the rest on the ground.
3. Pulsed Laser fires one pulse a second (a test pins it) and Overcharge jumps once: at most two kills a second, so a
   pure Pulse board only survives the hordes with Spill. Let Overcharge chain.
4. Volatile is damage by the dead enemy's max health: it grows with the waves by itself. Cut to 2% here; better as a
   share of the killing hit.
5. Lattice Lines needs two lines on one enemy, which parallel lines 0.5 tiles apart rarely give; Wide Gauge splays the
   side lines away from the target (negative in the profile). Rail gap cut to 1.2 units; the mechanic should cross
   lines on purpose.
6. The Gatling's trade-off is no longer a number (a fire-rate cap at 40 leaves damage as its only lever).
7. Tests that hardcode numbers rather than reading the sheet: Fire Rate 15%, Spin-Up 25, Gatling +50 and Weak Point
   (rpg_sim_gunner, rpg_sim.test), Target Marking rank 1, Terminal Guidance and Seeker fly-ons (rpg_sim_missile),
   Forking Bolt 30% (rpg_sim_arc), Pulsed Laser rate 1 (rpg_sim_beam), Multi-Rail 3 lines (rpg_sim_railgun). I kept
   those numbers. Reading them from the sheet would free the balance.
8. Levels stop at 40: no gold sink after it, and few tall towers can never match a wide board (3.4 point 3).
9. The bots' standard `specialist` wish list buys the whole path before its keystone (keystone at about 16); a player
   respecs into the keystone at 12. My instrument does; the standard policy does not (kept, so the old tables stay
   comparable).
10. Arc charge and the Cannon mastery's explosions on area or piercing attacks: Cannon + Arc gives charge to every
   enemy inside a blast, and Arc + Cannon's cascade hits everything around each chain end with the mastery's payload.
   Both multiply with crowd size, so they stay 11 to 14% above their weapons' best specialists even after the cuts
   (Capacitor Shell's own numbers are pinned by a test). Suggest: charge from a blast only to its target (or the
   nearest few), and one cascade explosion per bolt.

## 5. Questions for the owner

1. May one weapon be the "easy" one? Today the Cannon is: its plain specialists reach the late wall with no help, and
   its blast is what a board needs against the waves. Every other weapon now gets there through its keystone.
2. Should a first-time player (`human`) reach the late game (about an hour, wave 130 to 140), as now, or die in a
   first-run wall at 35 to 50 and learn? The rules can give one or the other, not something in between (3.4).
3. Should few tall towers be a real plan late? Then levels need a sink past 40, or the board fewer slots.
4. Keystones now multiply damage by 3 to 15. The node sheet shows that honestly, but numbers like "damage x15" may feel
   strange next to "+12%". Prefer smaller per-level steps and bigger perLevel growth instead (a data rule, not mine)?

## 6. The lanes pass (2026-12-07, by the lead)

After the trees became lanes, forms and one addition (`TOWER_RPG_LANES.md`), everything above was measured again.
What sections 2 to 5 say about single nodes of the old trees is history; the instrument is the same, with new build
keys (`<weapon>/spec/<form>[/<lanes>]`, `<weapon>/hyb/<second>/<synergy>[/<form>][/<lanes>]`).

**A second instrument: `scripts/rpg-ratio.ts`.** A board takes minutes and ends in steps of ten waves (a run ends
when a boss gets through), so it cannot tell a synergy that is 30% too weak from one that is right. The ratio table
puts one tower with a second weapon against the same form without one, per column (crowd, armour, boss) at levels
24 and 40, for all 60 synergies on all three forms, in 20 seconds.

**What it found.** With the lanes at their balanced strength (Speed +10%, Power +14% a step) a tower that gave 15
points to a second weapon did 30% to 70% of the plain tower's damage in its own purpose column, for about 40 of the
60 synergies: lanes multiply each other and no pairing gave that much back. On boards this showed between waves 40
and 60, where towers are at level 20 to 28 and have just paid for the pairing: eleven of 60 boards ended at wave 44
to 73 where the plain forms reach 131 to 151.

**What changed.**
- Every step of a pairing's lane and of a synergy's bar also adds 5% damage (`src/rpg/data/pairstep.ts`). 8% was
  tried first: most synergies then stood at 150% to 350% of the plain form.
- Lifted: Gunner (Swarm Fire fragments 60%, Kinetic Spike pierces 2 more, Thunderstorm), Cannon (Lance Emitters x2),
  Missile (Missile Hail -35% damage instead of -45%), Railgun (Strong Current), Arc (Hunter Swarm -15% instead of
  -35%, Pursuit Lock, Lance Chain and Breach Bolt -10% jump damage, tethers 40% a second, Focal Tether +200%), Beam
  (Endless Line heat cap -25%, Ion Web -10%).
- Trimmed: Limpet Rounds, Fixation, Rocket Battery, Hammer Cycle, Meltdown, Rail Gatling, Terminal Charge,
  Overdrive Lens, Critical Pressure, Overload Discharge.
- Arc: with Homing Bolts, Rebound gave back none of the leftover jumps when any enemy stood further away than a
  jump (the chain form lost most of its damage in a crowd); now every such enemy takes one as a spark and the rest
  come back. A lone boss took all leftover jumps at the chain's full growth, which made the crowd form the Arc's
  best boss killer (twice High Voltage); jumps that come back now grow a third as fast, and High Voltage is x5.

**Boards after it (one seed).** Forms: Gunner 135 / 132 / 142, Cannon 151 / 132 / 151, Missile 137 / 132 / 146,
Railgun 133 / 131 / 145, Arc 132 / 141 / 132, Beam sweep 142, pulse 132, focus 112 (62 if the tower takes Power
before Spread: a beam has no area damage of its own). The eleven weak pairings: 128 to 152, except three that are
boss killers without any area damage, which cannot hold a lane alone by design: Beam + Cannon Critical Pressure 72,
Beam + Arc Overload Discharge 92 (both on the Focused Laser) and Missile + Beam Thermal Execution 46 (no blast).
The strongest boards: Beam + Cannon Pressure Cascade 182, Railgun + Cannon Terminal Charge 174, Cannon + Missile
Stalker Shell 172. The human bot on a mixed board: wave 159 and 152 (two seeds), level 40 around wave 80.

**Open.** The ratio table still shows crowd synergies on crowd forms at 50% to 80% of the plain form at level 24
(Rolling Lock, Ion Web, Endless Line, Seeker Swarm, Lance Emitters): the valley right after the synergy is paid
for. The Missile's Seeker Battery does five to ten times the boss damage of the other weapons' boss forms in the
single-tower column. Mechanics of the old second-weapon trees that nothing grants any more are still in the data
and the code (the lint lists them).

## Appendix: final matrix

Boards of one build, FINAL numbers and rules; waves per seed, mean, then front/gate lost at waves 40, 60, 80 per
seed, top damage sources. Hybrids: one seed, the curated set (the best and weakest of each weapon from the full
hybrid matrix run during phase 1), with the post-trim results for the trimmed ones (run to 200).

| build | waves | mean | w40 front/lost | w60 | w80 | top sources |
 |---------------------------------------- |--------- |------- |------------------- |------------------- |-------------------- |------------------------------------------------ |
 | gunner/hyb/beam/rolling-lock/precision | 129 | 129.0 | 0.41/8.7 | 0.51/8.7 | 0.61/8.7 | direct 100% |
 | gunner/spec/rapid | 132 131 | 131.5 | 0.20/0.8 0.19/0 | 0.33/0.8 0.31/0 | 0.29/0.8 0.30/0 | direct 100% |
 | gunner/spec/heavy | 131 131 | 131.0 | 0.21/0 0.21/0 | 0.35/0 0.36/0 | 0.49/0 0.48/0 | direct 100% |
 | gunner/spec/precision | 142 142 | 142.0 | 0.24/8.7 0.22/2.7 | 0.08/8.7 0.09/2.7 | 0.09/8.7 0.08/2.7 | direct 100% |
 | gunner/hyb/missile/rocket-battery | 154 | 154.0 | 0.29/5.4 | 0.11/5.4 | 0.11/5.4 | missile.rocket 86%, direct 14% |
 | gunner/hyb/railgun/kinetic-spike | 152 | 152.0 | 0.09/8.7 | 0.09/8.7 | 0.06/8.7 | direct 100% |
 | cannon/spec/heavy | 154 154 | 154.0 | 0.19/0 0.17/0 | 0.16/0 0.18/0 | 0.12/0 0.13/0 | blast 57%, aftershock 23%, bomblets 17% |
 | cannon/spec/cluster | 154 152 | 153.0 | 0.18/0 0.16/0 | 0.22/0 0.25/0 | 0.14/0 0.14/0 | bomblets 75%, blast 14%, direct 11% |
 | cannon/spec/siege | 153 153 | 153.0 | 0.40/1.6 0.31/1.1 | 0.10/1.6 0.10/1.1 | 0.07/1.6 0.06/1.1 | blast 64%, bomblets 30%, direct 6% |
 | cannon/hyb/gunner/hammer-cycle | 168 | 168.0 | 0.22/0 | 0.23/0 | 0.17/4 | blast 70%, aftershock 28%, direct 2% |
 | cannon/hyb/arc/storm-front | 162 | 162.0 | 0.20/0 | 0.27/0 | 0.25/0 | charge 47%, bomblets 25%, arc.relay 18% |
 | cannon/hyb/arc/capacitor-shell | 174 | 174.0 | 0.19/0 | 0.21/0 | 0.19/0 | charge 81%, bomblets 12%, direct 3% |
 | missile/spec/swarm | 138 141 | 139.5 | 0.33/0 0.30/0 | 0.35/0 0.34/0 | 0.26/0 0.27/0 | warhead 68%, direct 32% |
 | missile/spec/cruise | 152 152 | 152.0 | 0.28/0.5 0.27/0 | 0.35/9.7 0.28/5.6 | 0.19/10.5 0.18/5.6 | warhead 87%, direct 13% |
 | missile/spec/seeker | 154 152 | 153.0 | 0.13/0 0.14/2.7 | 0.16/0 0.16/2.7 | 0.23/0 0.23/2.7 | direct 100%, warhead 0% |
 | missile/hyb/cannon/shockwave-warhead | 158 | 158.0 | 0.21/0 | 0.26/0 | 0.19/3.3 | cannon.double 63%, volatile 21%, warhead 9% |
 | missile/hyb/arc/thunderhead | 146 | 146.0 | 0.20/0.5 | 0.17/0.5 | 0.21/0.5 | arc.storm 44%, warhead 35%, charge 17% |
 | missile/hyb/beam/orbital-strike | 157 | 157.0 | 0.13/0 | 0.12/0 | 0.11/0 | beam.orbitalStrike 80%, direct 20%, warhead 0% |
 | railgun/spec/velocity | 141 141 | 141.0 | 0.15/0 0.21/0 | 0.20/0 0.17/0 | 0.14/0 0.15/0 | direct 100% |
 | railgun/spec/mass | 152 152 | 152.0 | 0.12/0 0.11/0 | 0.10/0 0.10/0 | 0.04/0 0.04/0 | direct 100% |
 | railgun/spec/multi | 122 122 | 122.0 | 0.12/0 0.12/0 | 0.27/0 0.26/0 | 0.38/0 0.35/0 | direct 100% |
 | railgun/hyb/gunner/rail-gatling | 134 | 134.0 | 0.24/0 | 0.39/0 | 0.35/0 | direct 100% |
 | railgun/hyb/cannon/rolling-charge | 163 | 163.0 | 0.16/0 | 0.31/0 | 0.28/3.4 | cannon.detonate 84%, direct 12%, volatile 2% |
 | railgun/hyb/arc/ground-fault | 162 | 162.0 | 0.25/0 | 0.19/0 | 0.23/0 | arc.groundFault 38%, charge 35%, direct 19% |
 | arc/spec/chain | 132 132 | 132.0 | 0.57/4.2 0.50/4.7 | 0.60/5.2 0.63/6.8 | 0.42/13 0.44/14.9 | chain 89%, link 7%, direct 4% |
 | arc/spec/voltage | 148 148 | 148.0 | 0.28/0 0.28/0 | 0.40/0 0.39/0 | 0.20/0 0.20/0 | chain 67%, direct 20%, link 13% |
 | arc/spec/network | 132 132 | 132.0 | 0.22/0 0.26/0 | 0.16/0 0.17/0 | 0.14/0 0.17/0 | deathSpark 63%, link 25%, chain 9% |
 | arc/hyb/gunner/hammer-bolt | 149 | 149.0 | 0.65/6.8 | 0.73/11.8 | 0.58/28.3 | chain 97%, direct 3% |
 | arc/hyb/cannon/chain-demolition | 165 | 165.0 | 0.14/0 | 0.14/0 | 0.11/0 | cannon.cascade 71%, volatile 16%, chain 7% |
 | arc/hyb/cannon/final-charge | 168 | 168.0 | 0.13/0 | 0.12/0 | 0.11/0 | cannon.cascade 82%, volatile 11%, direct 5% |
 | arc/hyb/railgun/breach-bolt | 142 | 142.0 | 0.18/0 | 0.29/0 | 0.18/3.7 | direct 86%, chain 14% |
 | beam/spec/focus | 141 141 | 141.0 | 0.31/0 0.32/0 | 0.26/0 0.24/0 | 0.20/0 0.20/0 | spill 73%, direct 17%, capacitor 10% |
 | beam/spec/sweep | 145 146 | 145.5 | 0.21/8.2 0.22/9.2 | 0.15/8.2 0.17/9.2 | 0.12/8.2 0.12/9.2 | scorch 35%, spill 28%, sweepingLaser 23% |
 | beam/spec/pulse | 151 151 | 151.0 | 0.52/5.4 0.50/0 | 0.20/5.4 0.20/0 | 0.13/5.4 0.12/0 | spill 59%, direct 21%, capacitor 13% |
 | beam/hyb/cannon/critical-pressure | 157 | 157.0 | 0.25/0 | 0.33/0 | 0.37/0 | cannon.rupture 72%, spill 22%, direct 7% |
 | beam/hyb/missile/seeker-swarm | 141 | 141.0 | 0.32/0 | 0.24/0 | 0.17/0 | spill 49%, direct 34%, capacitor 12% |
 | beam/hyb/arc/ion-web | 134 | 134.0 | 0.36/0 | 0.45/0 | 0.45/7 | spill 67%, direct 18%, arc.web 9% |

Files: `<scratchpad>` is `/tmp/claude-0/s/158573741181/scratchpad`. Before (original numbers, final instrument):
`rpg-balance/beforeboards/`; final: `rpg-balance/final/` (board-*.json, pol-*.json, profile.json, ablate.json).
Re-run: `bun scripts/rpg-balance.ts matrix --builds=specs --seeds=1,2 --jobs=3 --max=170 --out=<dir>` and the same with
`--builds=<every /hyb/ key> --seeds=1`, then `bun scripts/rpg-balance.ts table --out=<dir>`.

# Mastery numbers, round 2: real machines

Balance modeller, 2026-12-06. Tool: `scripts/mastery-model.ts` (rewritten). Everything below is MEASURED on real
machines: the design's version 1 (`rules.ts`: gradeStepExp 0.4, perLevel 10%, levelGold 100 x 1.17^(n-1), two
masteries, install [1, 2], combinations [1, 2, 3], Focus 2% per unspent point, `grades`), the ten presets, 66 of
the 84 combination nodes (the count rose from 51 while I worked; the tables are from the 66 state unless marked)
and the 21 items. Round 1 (old towers added up) is replaced; its lessons are in `MASTERY.md` 3.7.

## How it measures

- A build is built with the game's own calls: `buildMachine`, `buyLevel`, `buyNode`, `giveItem`/`fitItem`, in a
  `Game` on `CLOCK_MASTERY` staged in the build's age (`Game.stage`). Nothing is estimated: grades, the level bonus,
  Focus, tiers, combination nodes and items all act as in a run. The machine stands alone on the lane harness's
  straight and U lanes (`scripts/lane.ts` shapes) and meets the age's real waves on the mastery clock: regular
  15/35/55 and boss 20/40/60 of the age (Industrial 1-60, Modern 61-120, Future 121+). No perks.
- **Worth 1.00 = the age's reference machine**: Gun, Arc, Mortar and Lance each alone at the age's level cap,
  spine to the age's top grade, no tiers (so with Focus), mean of the four. Enemy health is scaled per wave and
  lane so that the reference would stop half the wave; a build stopping more than 75% is re-run at x4 health
  (up to nine times) and its absolute health stopped is used. Chem is not in the reference (its damage grows with
  the enormous health used to calibrate, see finding 1). Worth compares only inside one age.
- **Gold per wave** (kill gold, payouts) is read at the calibrated health and shown beside worth, never added. Kill
  gold saturates for strong builds (everything dies), so it only separates payouts and gold multipliers.
- A wave that stops the same share at any health (an effect that ignores health) is flagged `HP%` and measured
  at the calibrated health only. Found once: Salvage's **Scrap Volley** (Ordnance 1) kills enemies whatever their
  health (the age boss included): every Depot number after level 18 is unusable until that is fixed.
- **Not measured:** machines that boost each other (Command and Cryo reach other machines on a real board),
  composition and runs (bots), placement beyond the two lanes, and the 18 combination nodes not built yet.

Commands (1 seed; Bun on this machine; a run is 30–60 ms): `build <preset | node ids | code> [--walk] [--extra N]`
(30–45 s for 60 levels), `walk [preset ...]` (about 40 s a preset), `presets` 20 s, `lanes` 75 s, `pairs` 100 s,
`combos` 90 s, `suspects` 45 s, `items` 90 s. `--set key.path=value` changes any rules number for one run
(`gradeStepExp`, `focus.pctPerPoint`, `grades.storm.chain`, `cost.synergy`, …; the tree's costs are rebuilt).

## Tables

**Presets** (each in its age; Future unit for the Future rows):

| Preset | Lanes | Level | Gold | Worth reg | Worth boss | Mean | Jumps / losses along its walk | Largest jump |
|---|---|---|---|---|---|---|---|---|
| signal-gun (Ind.) | Gun+Command | 12 | 3.3k | 0.42 | 0.46 | 0.44 | 2 / 0 | x2.12 Double Shot |
| thousand-rounds | Gun | 60 | 7.26M | 24.8 | 169 | 97 | 5 / 0 | x2.12 Double Shot |
| deadline | Lance | 60 | 7.26M | 14.2 | 36.0 | 25 | 4 / 0 | x1.57 Heavy Slug |
| four-short | Mortar+Lance | 60 | 7.26M | 14.3 | 11.5 | 13 | 6 / 0 | x1.97 Cluster Bomb |
| dynamo | Gun+Arc | 60 | 7.26M | 10.3 | 43.8 | 27 | 6 / 0 | x2.11 |
| switchboard | Gun+Command | 60 | 7.26M | 15.1 | 74.5 | 45 | 6 / 0 | x2.12 |
| permafrost | Chem+Cryo | 60 | 7.26M | 234 | 69 | 152 | 2 / 1 | x3.53 Patient Zero |
| whiteout | Arc+Cryo | 60 | 7.26M | 138 | 191 | 165 | 9 / 1 | x4.32 Overload |
| quagmire | Chem+Mortar | 60 | 7.26M | 516 | 478 | 497 | 6 / 0 | x3.61 Patient Zero |
| depot (Mod.) | Salvage+Command | 40 | 313k | – | – | – | Scrap Volley: HP% | – |

The Future presets span **x38** (four-short 13, quagmire 497).

**Lanes alone** (at the age's cap; spine = spine to the top grade, no tiers; all = every tier open, points allowing):

| Lane | Ind. spine | Ind. all | Mod. spine | Mod. all | Fut. spine | Fut. best path | Fut. all |
|---|---|---|---|---|---|---|---|
| Gun | 0.25 | 5.06 | 0.17 | 13.0 | 0.16 | 1.98 Volley 5 | 96.7 |
| Arc | 0.31 | 0.31 | 0.25 | 2.27 | 0.35 | 14.6 Static 3 | 74.8 |
| Cryo | 0.34 | 0.81 | 0.30 | 0.94 | 0.28 | 0.78 Tide 5 | 1.60 |
| **Chem** | **17.6** | **90.7** | **10.6** | **117** | **15.5** | 60.2 Corrosion 4 | **165** |
| Mortar | 0.80 | 3.13 | 0.57 | 5.25 | 0.52 | 3.19 Fire Support 5 | 13.7 |
| Lance | 0.88 | 1.49 | 0.61 | 4.05 | 0.65 | 7.81 Breaker 5 | 14.6 |

(Command and Salvage have no weapon of their own: 0 alone. Salvage pays 0.4k / 5.1k / 53k gold a wave at the three caps.)

**Pairs** (28 pairs at each age's cap, both spines to the top grade, the pair's built combination nodes, no tiers;
against the better of its two one-mastery machines at the same level and gold, whose unspent points are Focus):

| Age | Far ahead | Even (x0.9–1.3) | Behind |
|---|---|---|---|
| Industrial (7 ahead > x1.3, 14 even, 7 behind) | Command+Arc x3.42, Gun+Lance x1.88, Mortar+Lance x1.84, Gun+Arc x1.77 | 14 pairs | every Chem pair but Cryo/Command x0.66–0.85; Salvage pairs x0.77–0.97 |
| Modern (9 / 13 / 6) | Command+Arc x3.21, Cryo+Lance x2.56, Cryo+Mortar x1.77, Gun+Arc x1.60 | 13 pairs | Chem pairs x0.70–0.87; Salvage+Cryo x0.69 |
| Future (12 / 8 / 8) | **Arc+Cryo x8.88**, Arc+Mortar x3.86, Cryo+Lance x3.40, Command+Arc x3.25, Cryo+Mortar x2.29, Salvage+Mortar x2.10 | 8 pairs | Salvage+Gun x0.66, Gun+Chem x0.64, Salvage+Chem x0.60 |

This comparison favours the one-mastery machine on purpose (the brief): with no tiers it keeps 15–45 points as
Focus (+30% to +90%). A pair is a real choice where it beats that; most do, except those with Chem (Chem alone is
the best machine there is) and those with Salvage (gold, not worth).

**Combination nodes** (66 built; each in the bare pair of the age its column opens in, the ranks below owned):
30 under 5%, 30 between 5% and 60%, 6 over 60%. Over 60%: **Live Links** (Command+Arc 1) +217% for 1 point,
**Superconductor** (Arc+Cryo 3) +211%, **Slag Pour** (Salvage+Mortar 3) +149%, **Frost Line** (Cryo+Lance 2) +128%,
**Storm Seed** (Arc+Mortar 3) +82%, **Slipstream** (Gun+Lance 1) +74%. Losing: **Fire Mission** (Mortar+Lance 2)
-8% (-2% in four-short). Under 5% and not gold: Tracer Rounds, Ice Rounds, Cold Bore, Rime Charge (bare), Line of
Sight, Hot Reload, Charge Feed (bare), Cold Snap, Fire Order, Creeping Frost, Outbreak Shot; on Chem pairs Dosed
Rounds, Spill, Feeding Frenzy, Venom Slug (bare), Dirty Shells (bare), Storm Cells, Shock Dose (a gain on the
partner is lost in Chem's worth). Gold-only: Leaching 0–10%, Running Tally +15%, Clean Kill +15–23%, Weigh Station
+18%, By the Heap +13%, Frozen Asset +4%, Liquidation +1%. Salvage+Command's three cannot be measured (no weapon).
In the presets the nodes are worth more where tiers carry them: Live Rounds +43% and Charge Feed +37% in dynamo,
Rime Charge +22% in whiteout, Dirty Shells and Flashpoint +22% in quagmire, Slush +20% in permafrost.

**Items** (Future, level 60; "pts" = the gain in tree points at that machine's own rate per point):

| Item | Specialist | Gain | Pair | Gain | Note |
|---|---|---|---|---|---|
| Heavy Bore Kit | Lance | **+74% (4.8 pts)** | four-short | +4% | BIG on its lane |
| Deep-Freeze Valve | Cryo | **+34% (4.5 pts)** | whiteout | +1% | BIG on its lane, nothing in the pair |
| Forked Electrode | Arc | +50% (1.6) | whiteout | +21% | |
| Signal Resonator | Command+Mortar | +16% | switchboard | +64% (2.6) | |
| Twin Feed | Gun | +32% (1.2) | dynamo | +22% | |
| Carrier Agent / Blast Powder | Chem / Mortar | +24% / +24% | quagmire | +25% / +2% | |
| Amplifier, Cycler, Echo Chamber, Weak-Point | Gun | +17%, +13%, +15%, +18% | quagmire | +15%, +8%, +9%, 0% | |
| Long Lens, Gyro, Detonator Caps | Gun | +8%, +8%, +5% | quagmire | about 0 | weak on a pair |
| Scrap Scoop, Dividend Unit | – | 0 | – | 0 | gold +45%, +66% |
| Field Recorder, Cull Circuit, Compactor, Supply Contract | – | 0–1% | – | 0 | NIL here (XP, execute, payouts, level price are not worth on a lane) |

## Findings against the pillars

**Pillar 1, smooth power per gold: mostly met, except tiers and two interactions.** Core grades are no longer
jumps (x1.45–1.5 with their level), with three exceptions: Arc grade VI Storm Lattice x2.37 in whiteout, Nanite
Hive x1.72, Pulse Core x1.71. A level alone is x1.07–1.13. Overdrive: x1.08 power for x1.17 gold, worth per gold
falls 7% a level (thousand-rounds 0.0133 → 0.0078 over ten), sensible for about ten levels. What still jumps are
tiers: Double Shot x2.1, Spray x1.95, Patient Zero x3.5–3.6, Overload x4.32, Long Rot x2.48, Incendiary x2.16,
Arc Welder x2.11, Static Charge x2.04, Superconductor x2.98. Two purchases lose: **Stasis Core** (Cryo VI) x0.31
in whiteout, right after **Overload** x4.32 (the pair undoes most of Overload; a weaker slow does not change it,
measured: slow 0.50 at VI still x0.30), and Compressor (Cryo IV) x0.86 in permafrost.

**Pillar 3, specialist and pair all good: not met, because of one lane.** Chem's bare spine is 18–30 times the
other weapons' at every age (Industrial 17.6 vs Mortar 0.80, Future 15.5 vs Lance 0.65), and every machine with
Chem is the strongest in its age. Without Chem the field is narrower but still wide: Future one-mastery machines
with every tier span Cryo 1.6, Mortar 13.7, Lance 14.6, Arc 74.8, Gun 96.7 (x60); the Gun's worth is all in its
tiers (spine 0.16, all tiers 96.7). Pairs are at least even with one mastery in 20 to 22 of the 28 cases per age (behind: Chem and Salvage pairs);
Arc+Cryo (x8.9) and Command+Arc (x3.2–3.4 in every age, Live Links alone +217%) are far ahead.

**The cap bites.** Every Future preset is at 60 points with 0–21 unspent; one full lane costs 36–42, two spines and
their three combinations 37, so a pair can never finish both lanes' tiers. Focus turns the one-mastery machine's
18–24 spare points into +36–48%.

## Suspects, confirmed or cleared

| Suspect | Measured | Verdict |
|---|---|---|
| Leaching, Weigh Station (gold) | 0 worth; gold +0–10% and +18% | cleared (modest) |
| Superconductor with Rime Charge | +211% on a bare Arc (regular waves x6.3); +10% on a Fork Arc; +17% in whiteout; Rime Charge +1% bare, +22% in whiteout | confirmed on a plain Arc; overlaps Fork |
| Line Barrage with Heavy Payload | +72% (without Heavy Payload +22%) | confirmed |
| Dynamo Barrel on a Hailstorm gun | +74% (on a base gun +16%) | confirmed |
| Icebreaker with Icefall on Frost Shells | Icebreaker +29–35%, Icefall +38% | cleared (high but in range) |
| Slipstream | +74% for 1 point (Industrial), +68% (Future) | confirmed |
| Canister Shells | +31–47% for 2 points | borderline, keep |
| Lancet (Chem+Lance) with Catalyst and Build-up | Venom Slug +66% (bare +1%), Vial Round +33%, Outbreak Shot 0 | Venom Slug confirmed with those tiers; Outbreak Shot does nothing |
| Free shots on one heavy weapon | Sync Fire on a Lance +147%; Fire Order +2–4%; Sprung Trap +19% | Sync Fire confirmed (tier); Fire Order weak, Sprung Trap fine |
| Tracer Rounds at low grades | +1% | confirmed weak |
| Charge Feed on a base gun | +2% (in dynamo with tiers +37%) | confirmed weak bare, fine in its build |
| Clean Kill late | 0 worth, +15% gold | confirmed weak |
| Ice Rounds against swarms | 0% | confirmed: does nothing measurable |
| Dirty Shells | +1% bare, +22% in quagmire | cleared in its build |
| (found) Live Links, Frost Line, Storm Seed, Slag Pour | +217%, +128%, +82%, +149% | new strong ones |
| (found) Scrap Volley | kills regardless of health | bug-level |

## What to change

**(a) Tree numbers (`rules.ts`)**
1. `levelGold` and `perLevel` are right for pillar 1 (levels x1.07–1.13, overdrive -7% worth per gold a level).
   Keep them.
2. `grades.storm.chain`: the grade-VI jump is x2.37 only on top of Fork; with `[1,1,1,1,2,2]` it is x1.60
   (measured on whiteout). Use `[1, 1, 1, 1, 2, 2]`, or keep the VI jump and accept one x2.4 moment.
3. `focus.pctPerPoint` 2 is fine against built builds; against bare pairs it is what keeps the single lane ahead
   (+30–90%). Keep it; do not raise it while Chem is out of line.
4. `cost.synergy` [1, 2, 3]: keep; the strong nodes are a matter of their own numbers (b).

**(b) Combination nodes (the two combos files)**
- Too strong for their points: Live Links (Command+Arc 1, +217% for 1): halve its main number. Superconductor
  (Arc+Cryo 3, +211% bare): cut by about two thirds or make it not stack with Fork's jumps. Slag Pour (Salvage+Mortar
  3, +149%): halve. Frost Line (Cryo+Lance 2, +128%): halve. Slipstream (Gun+Lance 1, +74%) and Storm Seed (+82%):
  cut by a third. Sync Fire (a tier) on a heavy weapon +147%: cap its free shots by the weapon's fire interval.
  Line Barrage with Heavy Payload (+72%) and Dynamo Barrel on Hailstorm (+74%): let them read the base shell and
  the base fire rate, not the boosted ones.
- Too weak (0–4%): Tracer Rounds, Ice Rounds, Cold Bore, Rime Charge (bare), Line of Sight, Hot Reload, Charge Feed
  (bare), Cold Snap, Fire Order, Creeping Frost, Outbreak Shot: double their numbers or give them a part that works
  without tiers; Fire Mission loses 8%: find what it costs the Mortar.

**(c) Items (`items.ts`)**
- Heavy Bore Kit (+74% on a Lance, 4.8 points) and Deep-Freeze Valve (+34% on Cryo, 4.5 points): cut their numbers
  by about half. The common damage items (+13% to +18%, under one point) are fine.
- Long Lens, Precision Gyro, Detonator Caps, Cull Circuit are near nothing on most machines; Field Recorder,
  Compactor and Supply Contract are not lane worth (XP, payouts, level price): check them with a run, not here.

**(d) Module numbers inside the families**
1. **Chem**: its spine is 18–30 times the other weapons'. Cut Chem's base pool and poison damage to about 1/15
   (so its bare spine is about 1.5 times the Mortar's, the area lane next to it), then re-run `lanes` and `pairs`.
   Its damage also grows with enemy health (calibration finding), so check the poison against the percent-of-health
   rules.
2. **Salvage Ordnance 1 (Scrap Volley)**: its volley kills regardless of health. Give it the damage rules of a hit.
3. **Gun**: Volley and Hailstorm multiply (spine 0.16, all tiers 96.7 in the Future); Double Shot x2.1 and Spray
   x1.95 each alone. Bring each to about x1.5.
4. **Arc**: Overload x4.32 and Static Charge x2.04; **Cryo VI (Stasis Core)** undoes Overload (x0.31): look at what
   the Stasis grade does to Overload's charge.
5. **Tiers that still jump**: Patient Zero x3.5, Long Rot x2.5, Incendiary x2.2, Arc Welder x2.1. Bring each to
   about x1.5–1.6.
6. **Cryo** is the weakest weapon (all tiers 1.6 in the Future vs 13.7–96.7 for the others): raise its pulse
   damage, or keep it as a pure partner and accept that it is never chosen alone.

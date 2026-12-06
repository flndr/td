# Mastery numbers: what the old simulation says about the new tree

Balance modeller, 2026-12-06. Tool: `scripts/mastery-model.ts`. Numbers measured on the design's data as it stood
at the end of this session (`rules.ts` with `install` [1, 3, 5, …, 15], core [1, 2, 2, 3, 3, 4], tier by column
[1, 1, 2, 2, 3], gradeAge [0, 0, 0, 1, 1, 2], caps 20/40/60, levelGold 50 x 1.08^(n-1), perLevel 5% compounding,
8 presets, 21 synergies). The simulation was a frozen copy of commit 24eb180 (`--sim-root`); the live tree after
stage 0 gives identical rows (stacking checked through `Game.stackModule`).

## Commands (run times on this machine, 1 seed)

| Command | What | Time |
|---|---|---|
| `bun scripts/mastery-model.ts build <preset id \| node ids \| AOM1 code> [--walk] [--extra N]` | level-by-level table: node bought, points banked, gold so far, worth on regular and boss waves, worth per 1000 gold, jump, DEAD (< x1.03) / SPIKE (> x1.5); then spare and overdrive levels | 5–30 s |
| `… presets` | every preset: points, gold, worth regular/boss, worth per gold, worth in the first half of the age | 100 s |
| `… lanes` | each lane alone at grades I–VI, core only and with its best full path: points, gold, worth, worth per point, old gold price | 2 min |
| `… cap` | greedy best damage machine within the cap (from 6 starts) against one full lane and all lanes | 3.5 min |
| `… stack` | two or three modules on one tile vs separate tiles vs the model's sum vs the same points spent deepening | 2.5 min |

Options: `--set key.path=value` tries other design numbers without editing them (e.g. `--set levelGold.growth=1.14
--set perLevel.damagePct=10`), `--sim-root DIR` / `MM_SIM_ROOT`, `--half early`, `--old-world a,b,c`, `--seeds N`.

## What it measures, and what it cannot

- **Worth** = health a module stops per wave on the lane harness (`lane.ts`: same spawn schedules, fixed calibration
  `lane-cal.json`, typical perks), mean of the straight and the U lane, on three regular (5/15/25) and three boss
  waves (10/20/30) of the old world age standing for the new age. **1.00 = one standard old tower** (damage
  families' plan build) of that old age. Worth is comparable only inside one world age. When a module stops more
  than 70% of a wave the load is raised x4 and the absolute health stopped is used, so strong builds do not cap at
  "everything died".
- **Mapping (guess):** core grade g = the old tower of absolute age g with the standard 3/1/1 upgrades and exactly the
  owned tiers. A new world age = the old age of its highest grade (Industrial = old 2, Modern = 4, Future = 5;
  `--half early` uses its lowest new grade: 0, 3, 5). Families whose old first age is later than g (Lance and
  Command below grade II, Chem below III, Arc below IV) are measured at their first age against their own waves and scaled by the
  Stone families' tier-less ratio age g / first age (marked `*`).
- **Additivity (assumption):** the machine's worth = the sum of its modules, x the level bonus (5% compounding per
  level, overdrive included; worth taken as proportional to damage, which overstates it where a lane already stops
  nearly everything). Snare and Rally count as what they add next to a standard Shooter, Treasury as its gold
  (shown, not counted).
- **Cost:** points by the contract (install by lanes run, core by grade, tier by column, synergies); gold from
  `levelGold`; points = min(level, age cap, pointCap); levels past the cap are overdrive.
- **Not measured:** all 21 synergies (worth 0; their points count). Machines that buff each other (a Rally machine
  next to a gun machine). A Rally inside a machine boosting its own modules is measured only in `stack`. Several
  modules sharing one tile's position and range: measured in `stack` (it costs 0–14%, see below), otherwise
  ignored. Composition and runs (bots, marginal waves); the new grade numbers in the simulation (stage 1).

## Presets (current design, end of the build)

| Preset | Age | Level | Gold | Worth reg | Worth boss | Worth / 1000 gold | Synergies unmeasured |
|---|---|---|---|---|---|---|---|
| signal-gun | Industrial | 12 | 949 | 0.37 | 1.31 | 0.88 | 1 |
| depot | Modern | 40 | 13.0k | 8.4 | 10.2 | 0.72 (+13.4k old gold/wave) | 2 |
| deadline | Future | 60 | 62.7k | 34.2 | 24.0 | 0.46 | 2 |
| whiteout | Future | 60 | 62.7k | 51.1 | 50.0 | 0.81 | 3 |
| quagmire | Future | 60 | 62.7k | 67.3 | 38.5 | 0.84 | 3 |
| switchboard | Future | 60 | 62.7k | 40.6 | 102 | 1.14 | 4 |
| dynamo | Future | 60 | 62.7k | 74.4 | 156 | 1.84 | 3 |
| nine-short | Future | 60 | 62.7k | 12.3 | 17.8 | 0.24 | 5 |

(Level bonus x18.7 at level 60 included.) The Future presets spread x8 (nine-short 15 vs dynamo 115). The two
Gun builds lead because the Gun lane's three paths multiply (below); the five-lane hybrid is last.

## Lanes (one lane alone, current costs)

Worth (mean regular + boss) of the core spine to that grade, and with the best single path open by then:

| Lane | III core | III path (pts) | VI core | VI best path (24 pts) | VI path w/pt | Full lane (pts) | Full w/pt | Old gold vs Stone mean |
|---|---|---|---|---|---|---|---|---|
| Gun (shooter) | 0.17 | 0.50 (7) | 0.12 | 1.04 Volley 5 | 0.043 | 10.3 (42) | **0.25** | x0.75–0.79 |
| Arc (storm) | 0.52* | – | 0.37 | 1.52 Static 3 (22) | 0.069 | 5.97 (36) | **0.17** | x1.31–1.40 |
| Mortar (bombard) | 0.37 | 0.75 (7) | 0.19 | 0.73 Cluster 5 | 0.031 | 2.66 (42) | 0.063 | x1.21–1.25 |
| Chem (plague) | **1.37** | 2.26 (6) | **0.74** | 1.39 Corrosion 4 (23) | 0.060 | 2.51 (39) | 0.064 | x1.22–1.33 |
| Lance (marksman) | 0.57 | 0.77 (7) | 0.55 | 1.59 Lance 5 | 0.066 | 1.51 (42) | 0.036 | x1.10–1.19 |
| Cryo (snare) | 0.16 | 0.26 (7) | 0.20 | 0.65 Brittle 5 | 0.027 | 1.17 (42) | **0.028** | x0.96–1.00 |
| Command (rally) | 0.43 | 0.97 (7) | 0.94 | 9.11 Banner 5 | 0.38 | 8.5 (42) | 0.20 | x2.3–2.6 |
| Salvage (treasury) | 0 | 0.61 (7) | 0 | 3.81 Mercenaries 5 | – | 0.11 (42) | – | x1.4–2.4 |

Every lane now costs the same points, but the old towers did not cost the same gold (last column): Chem, Arc,
Lance and Command were the dear towers, and they are now the strong lanes per point at low depth. Command's value
is entirely what it boosts (a tiered Shooter here; next to an untiered gun on its own tile it adds 0.26–0.52,
`stack`).

## Findings

**1. The level curve is not smooth: every core grade is a spike.** One core node multiplies worth by x3.2–5.2
(Mortar specialist: II x4.25, III x4.26, IV x4.18, V x3.88, VI x3.15; deadline Lance II x5.2, IV x4.2, V x3.4, VI
x3.4; Chem x1.7–2.3 because it dominates its machines). Tiers give x1.0–1.8. Levels that only bank a point give
x1.05 (the compounding 5%) for x1.08 more gold. Every preset shows 2–12 spikes (deadline 3 6 23 25 32 48 51;
dynamo 10; switchboard 7). With the design's 5% compounding there are almost no dead levels by gold alone; the
dead levels left are tiers that make the module worse on the harness: **Lance 1 (x0.91), Painter 5 (x0.51,
deadline level 57), Flood 2 (x0.92, quagmire level 31)**. Within an age, worth per 1000 gold of a single preset
swings x2–5 (deadline in the Future: 0.28 before Lance VI, 1.20 after Lance 5, 0.46 after Painter 5).

**2. Overdrive stays sensible for about 25 levels.** Each overdrive level gives x1.05 for x1.08 more gold: worth
per gold falls 2.8% a level (deadline 0.46 → 0.37 over 8 levels; whiteout 0.81 → 0.64). That meets rule 6.

**3. Stacking is not the risk; going wide is the losing trade.** Modules on one tile perform like the same towers
on separate tiles (stack / apart 0.99–1.04; stack / model sum 0.86–1.00 for weapon pairs), so additivity holds within
about 15%. But the same points spent deepening the first lane beat a second weapon almost everywhere:

| Age | Machine (pts) | Stacked | Same points on the first lane's tiers | Stacked / deepened |
|---|---|---|---|---|
| Industrial | gun + mortar (12) | 0.51 | 2.58 | 0.20 |
| Industrial | mortar + chem (12) | 1.49 | 1.09 | **1.36** |
| Modern | mortar + chem (24) | 1.05 | 1.52 | 0.70 |
| Modern | lance + arc (24) | 0.87 | 1.95 | 0.44 |
| Future | gun + mortar (32) | 0.31 | 7.56 | 0.04 |
| Future | gun + mortar + chem (51) | 0.97 | 10.3 | 0.09 |
| Future | lance + arc (32) | 0.85 | 1.22 | 0.69 |

The cause is not the install price: a second weapon is worth something only at the top grade (a grade behind is
worth about 1/4, two behind 1/16), so going wide means paying a whole second spine (install + 14 points) for a
module that, without tiers, is weaker than the tiers it replaced. The rising installs (3, 5, 7 …) add to a penalty
that was already there; nine-short (five lanes) ends at 1/8 of dynamo.

**4. The cap bites, but only one shape wins.** Best legal damage machine at 60 points (no level bonus): **11.5 =
Gun VI with all 15 tiers + a Chem spine**: x1.12 one full Gun lane (10.3, 42 pts), 50% of all five weapon lanes at
once (23.0), 15% of the tree's 390 points. Next best: full Arc + Chem 7.96; Chem + Lance 5.03. Pillar 3 holds in
that you cannot have everything, but "one full lane plus a spine" beats every pair and every hybrid.

**5. Price in points against worth.** Over a full lane, Gun (0.25 worth/point) and Arc (0.17) are cheap; Cryo (0.028)
and Lance (0.036) are dear; Mortar and Chem in between (0.063). The Gun's worth is all in its tiers: its core alone
is the weakest of all lanes (0.12 at VI), one full path x9, three paths x89. Chem's core is the strongest at every
grade (1.37 at III, 2–8x the others).

**6. Gold against the old economy (risk R2).** Old kill gold by wave: 20 → 7k, 60 → 142k, 120 → 1.76M, 180 → 25M.
Levels 1–60 cost 62.7k in all, so one machine reaches level 60 around wave 45 and four machines by about wave 60;
from then on everything is overdrive. Either the kill gold is rescaled for the new game (about 1/25 by wave 120,
1/400 by wave 180) or `levelGold` must climb with the economy.

## Suggestions (numbers; each with the table above that supports it)

1. **Grades (finding 1, simulation side):** a grade node should carry at most about x1.5 of worth. Split the old
   age step (about x4 in worth) between the core node (damage x√ of the old age step, about x2) and the levels,
   with `perLevel.damagePct` **10 (compounding)**. This only works together with suggestion 2: per-level power must
   stay 2–4 points below the gold growth, or overdrive gets better per gold the more you buy (measured on deadline
   with 10% and the current growth 1.08: worth per gold rises from 7.6 to 9.1 over 10 overdrive levels, a runaway).
   With 10% and growth 1.14: banked levels x1.10, overdrive falls 3.5% per gold a level (0.064 → 0.045 over 10),
   the same gentle slope as today. The grade spikes stay until stage 1 applies the smaller grade step; note that
   x1.10^60 = x300 instead of x18.7, which the enemy curve must be fitted to.
2. **levelGold (findings 2 and 6):** if the old kill gold stays, **base 400, growth 1.14** (levels 1–20: 36k, about
   a quarter of the board's gold at wave 60; 1–40: 537k, a third at wave 120; 1–60: 7.4M, a third at wave 180).
   If the economy is rescaled instead, keep 50 x 1.08 and perLevel 5%: that pair already gives a smooth,
   slowly falling overdrive (finding 2); then only the grade spikes remain.
3. **Installs (finding 3):** going wide needs a cheaper catch-up, not a cheaper install. Proposal: **install
   [1, 2, 3, 4, 5, 6, 7, 8]**, and a newly installed lane's core grades below the machine's highest grade cost
   **1 point each** (the old game's lesson: no lump price for catching up). A Future second spine then costs about
   10 points instead of 17–21. By the stack table that makes Mortar + Chem and Lance + Arc roughly even with
   deepening (today 0.70 and 0.44–0.69 for the full price); a weak second lane such as Gun + Mortar stays a loss,
   which is fine.
4. **Tier prices (finding 5):** the Gun's second and third paths are underpriced: **tier cost by column [1, 1, 2,
   3, 4]** (a five-tier path 11, showpiece 4) costs a full Gun lane 48 points instead of 42 and leaves the others
   near their place. Look at Lance 1, Painter 5 and Flood 2 (they cost worth on the harness).
5. **Per-lane strength (finding 5):** costs are the same for all lanes, so Chem's core (x2–8 the others at the same
   grade) and Cryo's/Lance's full lanes must be brought into line in the modules' numbers (stage 1), or the contract
   needs a per-lane core price. Measured targets: a full lane at 0.08–0.15 worth per point in the Future.
6. **Cap (finding 4):** 60 is right in size (half of "all weapons"); keep it. The shape problem is suggestions 3–5.

Measured against reasoned: findings 1–6 are measured with the tool; the grade-step split, the catch-up price and
the levelGold proposal are reasoned from those tables and from the old economy, not simulated in the new game.

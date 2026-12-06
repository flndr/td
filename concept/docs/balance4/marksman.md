# Marksman (fourth balance pass, family analyst)

All figures come from `scripts/lane.ts`, run in a private copy of the repository (`lane-cal.json` untouched): 1 seed, meta none, typical perks, the default load. A cell reads stop% / worth (health stopped per gold) / ratio to the damage-family mean. "Own world" means the tower's age equals the world age.

## Before (today's data)

`bun run scripts/lane.ts worth`, Marksman row, standard tower with the bots' plan:

| age | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| plan (= Painter path) | 37% / 83 / x0.47 | 12% / 479 / x0.18 | 13% / 1776 / x0.23 | 11% / 5373 / x0.20 | 10% / 12702 / x0.20 |

`bun run scripts/lane.ts sweep marksman --builds none,A,B,C,plan`, own world:

| age (gold) | none | A Lance | B Executioner | C Painter |
|---|---|---|---|---|
| 1 (2,869) | x0.53 | x0.47 | x0.69 | x0.47 |
| 2 (8,509) | x0.18 | x0.24 | x0.29 | x0.18 |
| 3 (28,890) | x0.21 | x0.41 | x0.34 | x0.23 |
| 4 (115,130) | x0.17 | x0.41 | x0.28 | x0.20 |
| 5 (514,008) | x0.15 | x0.50 | x0.27 | x0.20 |

Boss waves (`sweep marksman --builds none,B --ages 2,3,4 --boss`), own world: none x0.32 / x0.82 / x0.22 at ages 2 / 3 / 4; B x0.47 / x1.22 / x0.42.

**Why it is so low (measured).**
1. **Price.** Its track levels cost 110 / 130 / 140 gold at level 0, against the Shooter's 30 / 40 and the Bombard's similar figures. The standard 3/1/1 upgrades per age therefore cost the Marksman about 3.5 times as much. Its gold at age 2 to 4 is 1.7 to 2.2 times a Shooter's.
2. **Damage per age.** Its worth ratio falls from age 1 to age 2 and never recovers: the damage step of x2 per age does not keep up with toughness for a slow beam.
3. **Geometry** (reasoned, partly measured): on the straight lane the beam crosses the lane once, at a steep angle. Placement makes little difference: at wave 75, the tier-less tower's worth was 533 at (4,5), 338 at (4,3), 266 at (9,5) and 489 at (0,5). On the real map a beam to the edge crosses the lane 3 to 4 times, so Horizon, Trident and Starburst are understated here by roughly 2 to 3 times.

## Proposal (tested in the copy)

Three number changes, no module change:

| Key | Old | New |
|---|---|---|
| `src/config.ts` TOWERS.marksman.base.dmg | 28 | 70 |
| `src/config.ts` TOWERS.marksman.tracks: base price of Damage / Speed / Bore | 110 / 130 / 140 | 40 / 50 / 55 (growth unchanged) |
| `src/data/ages.ts` AGE_STEP_DMG.marksman | (x2, the default) | 2.3 |

## After

`worth`, Marksman row (the Shooter is unchanged at x0.27 to x0.50; the Bombard still sits at about x1.6, which drags every other family down):

| age | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| plan | 86% / 269 / x1.26 | 40% / 2196 / x0.76 | 43% / 7098 / x0.81 | 41% / 22562 / x0.76 | 45% / 57368 / x0.80 |

`sweep marksman --builds none,A,B,C --ages 1,2,3,4,5`, own world:

| age (gold) | none | A Lance | B Executioner | C Painter |
|---|---|---|---|---|
| 1 (1,582) | x1.25 | x1.26 | x1.34 | x1.26 |
| 2 (5,555) | x0.80 | x0.97 | x1.09 | x0.76 |
| 3 (22,530) | x0.79 | x1.36 | x1.10 | x0.81 |
| 4 (101,644) | x0.66 | x1.29 | x0.97 | x0.76 |
| 5 (485,364) | x0.66 | x1.47 | x1.00 | x0.80 |

Boss waves (`--boss`, own world): none x1.03 / x1.06 / x0.79 / x0.79 at ages 2 / 3 / 4 / 5; Executioner x1.22 / x1.26 / x1.34 / x1.21.

- **Target 1 (worth per gold):** met at about 0.76 to 0.81 for the plan build at ages 2 to 5, with Lance and Executioner at or above 1.0. Age 1 is a little high at 1.26. A base damage of 60 instead of 70 would bring it down, at the cost of about 0.1 at the later ages.
- **Target 2 (a hit that matters):** its share of the wave's health stopped goes from 10–13% to about 40–45%.

## Behaviour and other changes numbers cannot reach

1. **Shown DPS ignores the pierce** (core, `game.dps()`): for the Marksman it is damage × rate × crit, as if the beam hit one enemy. Proposal: multiply by the expected hits per shot, for example min(`s.falloff`, crowd per crossing) × crossings. A fixed x3 for the tier-less beam and x3 × (1 + prongs) with Trident would be honest enough. Then the towers page stops showing 120 DPS against the Archer Tower's 657.
2. **Fairer geometry for the harness** (for the balance agent): add a lane option with two parallel runs two tiles apart (a U), the tower between them. A perpendicular beam then crosses twice, and three to four times with Horizon, as on the real map. Until then, read the Lance figures as understated about x2 to x3.
3. **Boss armour** (reasoned): champion armour is about 62K at wave 60. A standard Marksman hit of age 2 to 3 is far below that even after these changes, so on armoured bosses it does only the 30% floor. Needle Point (Executioner 4) is the only answer inside the family. If the balance agent wants big hits to matter on armour before Needle Point, the lever is Heavy Draw's damage multiplier (bigger hits beat flat armour), not the base damage.
4. **The bots' plan is the Painter path,** which is the weakest solo build (x0.76 to 0.81 after the change). Its value is Paint (Exposed for every other tower), which a solo lane does not count. My pair test, with a standard Shooter beside it, saturated at the default load (100% stopped), so it is not measured.

## Not reached; measured or reasoned

- **Full paths x5 to x8 against a tier-less tower: not reached on the lane.**
  - Measured: Lance x1.5 to 2.2, Executioner x1.1 to 1.5 (x1.2 to 1.7 on boss waves), Painter x1.0 to 1.2 solo.
  - On the real map (my own second-pass measurements, older data, wave 100, 60 s, same upgrades) the paths measured x5.9 (Lance, swarm), x1.3 overall / x91 on boss damage (Executioner) and x8.9 (Painter alone).
  - The lane's single crossing and solo setting hide most of Lance's and Painter's value; this is reasoned from that difference.
- **Measured:** every table above, and the placement figures.
- **Reasoned:** the geometry correction factor, the armour effect on bosses, and Painter's team value on the lane.

# Rally: fourth balance pass (family analyst)

Measured with `scripts/lane.ts` in a private copy, with `scripts/lane-cal.json` unchanged. Every figure is from one seed, waves 5/15/25 of the Rally's own world age, meta none, typical perks. A partner is a standard Shooter (plan build, 3/1/1 upgrades per age) of the same age.

## How I measured it

A Rally boosts every tower in reach, so a single partner understates it. I used my own driver over the harness's exported `againstWorld`, saved as `/tmp/claude-0/s/158573741181/scratchpad/m/rk.ts`, run as `bun rk.ts <copy> <ages> <partner> <build>`.

**Layout.**
- The Rally stands at (4,4).
- Partners stand at (4,5), (3,5), (5,5) and (3,4); all are within 1.5 tiles of it and within reach of the lane on row 6.
- Partner count k = 1, 2 or 4.

**Load.**
- The enemy load is k times the calibrated load (`LOADK=1`), so that k partners alone always stop about the same share of the wave (19% at Bronze, 9% at Medieval and Industrial, 15% from Modern).
- Without this scaling, two or four partners stop 60–100% of the wave and the result saturates. This is also why `lane.ts sweep rally` and `worth` (one partner, load 1) show 100% stopped from Modern on.

**What each cell shows.**
- **R x**: health stopped beyond the k partners alone, per Rally gold, as a multiple of the partners' own worth per gold. This is the harness's "add".
- **+1**: the same figure for adding one more Shooter. It is 0.84–1.02 throughout, so the target is a Rally add of about 1.0 with 2 or 3 partners.

## Before (today's data)

R x with k partners:

| Age | Rally gold (std) | Shooter gold | Plan k1 | Plan k2 | Plan k4 | No tiers k1 | No tiers k2 | No tiers k4 |
|---|---|---|---|---|---|---|---|---|
| 1 Bronze | 3,279 | 1,047 | 0.21 | 0.53 | 1.13 | 0.19 | 0.51 | 1.08 |
| 2 Medieval | 9,928 | 3,797 | 1.94 | 2.14 | 2.22 | 0.52 | 1.07 | 2.14 |
| 3 Industrial | 33,654 | 15,305 | 2.94 | 3.53 | 3.95 | 0.90 | 1.85 | 3.68 |
| 4 Modern | 131,435 | 68,423 | 3.02 | 4.85 | 6.13 | 1.33 | 2.66 | 5.37 |
| 5 Future | 573,076 | 325,005 | 3.20 | 6.53 | 13.16 | 1.99 | 4.03 | 8.14 |

At Modern and Future, plan k1 is saturated: 100% of the wave is stopped.

**Next to a Bombard** (load 3k, because one Bombard alone stops 85–100% at load 1):
- Plan Rally x0.20 / 0.45 / 0.84 at Bronze, and 0.97 / 1.98 / 4.38 at Future, for k = 1 / 2 / 4.
- One more Bombard is x0.31–0.78.

## Where the worth comes from (measured)

**The boost multiplier on a partner grows with age.** Standard Rally, no tiers:

| Age | buffDmg | buffRate | Multiplier (1+bd)(1+br) |
|---|---|---|---|
| 1 Bronze | 0.64 | 0.18 | 1.94 |
| 2 Medieval | 0.98 | 0.25 | 2.47 |
| 3 Industrial | 1.40 | 0.33 | 3.19 |
| 4 Modern | 1.92 | 0.44 | 4.2 |
| 5 Future | 2.57 | 0.56 | 5.57 |

The growth has two sources:
- **Power track:** it adds +0.06 per level, and the standard buy is 3 levels per age (levels 6, 9, 12, 15, 18 including the skipped age).
- **Age step:** x1.15 per age, also applied to the rate boost.

This growth is redundant. A percentage boost already grows with its partners, because their damage doubles every age.

**The Rally gets relatively cheaper with age.**
- It costs 3.1x a Shooter at Bronze, then 2.6x, 2.2x, 1.9x and 1.76x.
- From Industrial on, the age-step price dominates both towers, so the ratio tends to ADVANCE_BASE 640 / 400 = 1.6.
- At Bronze, about a third of the price is the skipped age (its step, plus skipped levels on a Power track whose price grows x1.34 per level).

**Result.** The add per gold with k partners is roughly k x (multiplier − 1) / (price ratio): 0.6 at Bronze and 5.2 at Future for k = 2. The table confirms it.

**Removing the age step alone** (`AGE_STEP.rallyBoost` 1.15 → 1.0) brings the tier-less k2 figures to 0.44 / 0.77 / 1.16 / 1.47 / 1.96. That is the right direction but not enough.

**Tiers on the standard plan (0-1-0-1-0).**
- **Champion (Banner 1) is the plan's worth from Medieval on.** At Industrial and Future with one or two partners, 1-1-0 measures about 2x the tier-less Rally per gold.
- **Volley Call, Shock Ring and Mentor add about nothing next to Shooters.**
  - Volley Call: about one free shot per 3.3 s against 5–6 shots a second.
  - Shock Ring: half the average hit, against the calibrated health.
  - Mentor: partners of the same age gain nothing.
  - Measured: 1-0-0 equals none, and 2-1-0 equals 2-2-0 equals 1-1-0.
- **Crescendo (Drums 3) doubles the champion's boost at Future.** 3-2-0 measures x4.75 at k2 and load 2k.

## Why cutting the boost by 40% did not change the marginal waves

**Measured:**
- With the Rally's base, Power step and rate base all x0.6, the plan Rally's add drops by about 35–40% at Medieval and Industrial: k1 goes 1.94 → 1.18 and 2.94 → 1.91.
- At Future it does not move: k1 stays 3.20 and k2 stays 6.53; k4 goes 13.16 → 10.59.

**Reasoned:**
- The bots' runs are decided at the Modern/Future wall (waves about 78–107).
- There, every plan Rally is Champion x3 plus Crescendo x2, and the champion sits at the boost cap (`BOOST_CAP_CHAMPION` x25). A 40% cut of the base boost stays above the cap, so the champion loses nothing.
- The mixed bot's seven Rallies overlap, and only the strongest boost counts on each tower, so the coverage of the board is unchanged.
- Volley Call free shots and the Shock Ring do not depend on the size of the boost.
- In the lane runs above, part of the Future result is also saturation: 100% of the wave was stopped.

## Proposal (tested in my copy)

**Number changes.** Together they make the tier-less boost about flat across ages and price it to par:

| Key | Old | New | Effect |
|---|---|---|---|
| `src/data/ages.ts` `AGE_STEP.rallyBoost` | 1.15 | 1.0 | The boost no longer grows per age; partners' own steps carry it. |
| `src/config.ts` rally `base.buffDmg` | 0.2 | 0.9 | Most of the boost is there from the start (Bronze). |
| `src/config.ts` rally Power track step (`'add'`) | 0.06 | 0.01 | Power no longer compounds. |
| `src/config.ts` rally Power track growth | 1.34 | 1.15 | Bronze Power levels get cheaper; this lowers the Bronze price. |
| `src/data/ages.ts` `ADVANCE_BASE.rally` | 640 | 1250 | Later ages cost more, relative to a damage tower. |
| `abilities.json` `rally.banner.1.boost_mul` | 3 | 2 | The plan Rally lands near par. The card reads `{t_boost_mul}`, so it stays true. |

**After** (same commands as the before table):

| Age | Rally gold (std) | No tiers k1 | No tiers k2 | No tiers k4 | Plan k1 | Plan k2 | Plan k4 |
|---|---|---|---|---|---|---|---|
| 1 Bronze | 3,250 | 0.25 | 0.66 | 1.44 | 0.26 | 0.67 | 1.48 |
| 2 Medieval | 11,040 | 0.43 | 0.89 | 1.80 | 0.98 | 1.03 | 1.08 |
| 3 Industrial | 44,568 | 0.46 | 0.95 | 1.92 | 0.98 | 1.12 | 1.17 |
| 4 Modern | 204,195 | 0.46 | 0.92 | 1.85 | 0.98 | 1.08 | 1.21 |
| 5 Future | 990,454 | 0.50 | 1.01 | 2.03 | 1.80 | 2.38 | 2.72 |

(Plan columns are with Champion x2.)

- **Tier-less Rally:** with 2–3 partners it is now worth about one more damage tower per gold at every age from Medieval on (k2 0.89–1.01, k4 about 1.8–2.0). Bronze reaches 0.66 at k2 and 1.44 at k4, against 0.51 and 1.08 before.
- **Plan Rally:** 1.0–1.2 from Medieval to Modern. At Future it is 2.4 with two partners, from Crescendo doubling a champion.
- **Next to a Bombard** (load 3k, Champion still x3): plan k2 1.36 at Medieval, 1.05 at Industrial, 1.15 at Future; k1 0.56–0.76.

## Behaviour changes numbers cannot reach (not made in the main repository)

- **Bronze.** A Rally there is one Volley Call (worth about 0 next to fast towers) on a tower costing 3.1x a Shooter.
  - If Bronze must reach par at k2, the cheapest lever is the price of the skipped age. That means a Rally-specific value instead of the global `SKIPPED_LEVELS` 3/1/1, since a skipped Power level is worth little after the change.
  - Lowering `TOWERS.rally.cost` 250 → 100 moves Bronze k2 only from 0.66 to 0.69.
- **Volley Call** is in role only next to slow heavy towers (Marksman, Bombard). I did not measure those here; a sweep with `--partner marksman` would show it.

## Not reached, and decisions for the balance agent

- **Future plan Rally (Champion + Crescendo): x2.4 at k2.** Options:
  - Crescendo's "x(1+ramp)" could stop short of double, but the ramp limit of 1 is in the rule text, not the data.
  - Or accept it: it is the full path's showpiece moment, and the champion cap x25 still bounds it.
- **Power becomes nearly a filler track** (+1% per level). Decide whether to rename it in the UI, or move its worth to Tempo instead.
- **The bot marginal waves (21 / 10 waves) are not re-measured** with this proposal. My reasoning says a cut matters only where the champion is not capped, which after this change is Medieval to Modern; the Future champion stays capped.
- **Measured against reasoned.**
  - Measured: all tables and the x0.6 experiment.
  - Reasoned: the cap and overlap explanation of the bot result.

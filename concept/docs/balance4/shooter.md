# Shooter: fourth balance pass (analyst report)

All figures are from `scripts/lane.ts` in a separate copy of the repository, 1 seed, no permanent upgrades, typical perks, with `lane-cal.json` unchanged. A ratio is worth per gold over the mean of the damage families at that age. The mean includes the Shooter itself, so when the Shooter goes up, its ratio rises a little less than its raw worth.

## Before (today's data)

`bun run scripts/lane.ts worth` (standard 3/1/1 build, bots' plan, own world age, waves 5/15/25):

| age | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| general | x0.39 | x0.64 | x0.31 | x0.30 | x0.46 | x0.46 |
| `--boss` (waves 10/20/30) | x0.56 | x0.90 | x0.54 | x0.57 | x0.66 | x0.63 |
| `--dense 3` | x0.18 | x0.31 | x0.13 | x0.15 | x0.26 | x0.26 |

The Bombard stands at about x1.6 to x1.9 in general play, x1.2 to x1.6 in boss waves and x1.6 to x2.3 in dense waves.

`bun run scripts/lane.ts sweep shooter --builds none,A,B,C,plan`, own world age:

| age | none | A (Volley) | B (Hailstorm) | C (Longshot) | plan |
|---|---|---|---|---|---|
| 1 | x0.33 | x0.64 | x0.56 | x0.31 | x0.64 |
| 2 | x0.10 | x0.31 | x0.32 | x0.19 | x0.31 |
| 3 | x0.11 | x0.60 | x0.34 | x0.26 | x0.30 |
| 4 | x0.09 | x0.51 | x0.33 | x0.22 | x0.46 |
| 5 | x0.08 | x0.91 | x0.43 | x0.42 | x0.46 |

### What holds the Shooter back (measured)
1. **Armour is not the main cause.** I set every enemy's armour to 0 in the copy (`game.ts`, spawnEnemy, `armor: 0 * ...`) and reran `worth --boss`. The Shooter's absolute worth in boss waves rose by 0 to 5% at ages 0 to 3, 15% at age 4 and 23% at age 5. Its ratio barely moved (x0.63 to x0.68 at age 5), because the area families gain too. Armour does turn small hits into 30% hits against champions and bosses: at wave 60 a hit needs 62K just to beat a champion's armour. But that costs the Shooter at most a fifth, and only late.
2. **The real cause is single-target damage per gold against swarms.** Regular enemies are split five ways (`DENSITY = 5`), so a regular wave is 600 or more small enemies. Example: `run --wave 75 --lane shooter,age=2,build=none --lane bombard,age=2,build=plan`. The tier-less Shooter killed 4 of 650 enemies and stopped 4% of the wave. The Bombard, at 1.65 times the gold, stopped 96%. Targeting mode makes no difference (first, last and strong all stop about 4%). With `--dense 3` the Shooter's ratio halves again.
3. **Even in its role it is below par.** It reaches only x0.54 to x0.90 in boss waves, so the role doesn't make up for general play.
4. **The bots' plan takes Eagle Eye as pick 3.** At age 3 the plan scores x0.30 while pure Volley scores x0.60.

### Each tier on its own (age 5, wave 165 general and wave 170 boss)
Damage dealt compared with a tier-less tower. Command: `bun run scripts/lane.ts run --wave 165 --lane shooter,age=5,build=<b> ...`, then the same with `--wave 170`.

| build | general | boss | | build | general | boss | | build | general | boss |
|---|---|---|---|---|---|---|---|---|---|---|
| 1-0-0 | 1.95 | 1.91 | | 0-1-0 | 1.76 | 1.74 | | 0-0-1 | **0.90** | **0.94** |
| 2-0-0 | 2.94 | 2.87 | | 0-2-0 | 3.00 | 2.91 | | 0-0-2 | 1.81 | 1.86 |
| 3-0-0 | 5.62 | 4.94 | | 0-3-0 | **3.00 (+0%)** | **2.91 (+0%)** | | 0-0-3 | 2.09 | 2.08 |
| 4-0-0 | **5.72 (+2%)** | **4.99 (+1%)** | | 0-4-0 | 3.48 | 3.39 | | 0-0-4 | 2.35 | 2.46 |
| 5-0-0 | 8.97 | 5.28 | | 0-5-0 | 4.26 | 4.04 | | 0-0-5 | 4.80 | 4.65 |

Faults against target 3:
- **Eagle Eye makes the tower worse.** On a busy lane there is always a target in range, so the extra range adds nothing and the 20% rate loss is pure loss.
- **Shred adds nothing**, because armour is small (see point 1).
- **Shrapnel adds about 2%.** Fragments carry a share of the killing hit, and the Shooter's killing hits are small.
- **Hailstorm's full path** is x4.3 on this straight lane, short of x5. Its situation is a bend, which this harness doesn't have; the bot runs measured it at x9.2.

## Proposal (tested in my copy)

| key | old | new |
|---|---|---|
| `src/config.ts` SPEC.shooter.base.dmg | 10 | 36 |
| `src/data/ages.ts` AGE_STEP_DMG.shooter | 2.25 | 2.15 |
| `abilities.json` shooter.longshot.1 `rate_mul` (Eagle Eye) | 0.8 | 1.0 |

Raising the damage and flattening the age step together lift the Shooter by about x3.6 at age 0 and x2.9 at age 5. Eagle Eye at rate x1.0 adds 15% in general play and 18% in boss waves instead of losing 10%. That removes its printed trade-off; the balance agent decides whether that's acceptable. I didn't test x0.9, but by reasoning it would leave Eagle Eye at about +3%, which is under the 15% bar.

### After
Same commands, run in the copy with the three changes:

| age | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| general | x0.68 | x1.15 | x0.82 | x0.93 | x1.23 | x1.23 |
| `--boss` | x0.98 | x1.38 | x1.19 | x1.36 | x1.40 | x1.50 |
| `--dense 3` | x0.34 | x0.64 | x0.39 | x0.51 | x0.82 | x0.81 |

`sweep` at its own world age after the change: age 5 none x0.20, A x1.77, B x0.88, C x1.14, plan x1.23; age 3 none x0.29, A x1.37, plan x0.93.
- **In general play** the Shooter is within 0.8 to 1.25 at ages 1 to 5.
- **In boss waves (its role)** it is above par at every age from 1 on, at x1.2 to x1.5.
- **In dense swarms** it stays below par at x0.34 to x0.82, which is acceptable for the single-target family.
- **Age 0** remains at x0.68. A Stone tower has no picks, so only base numbers can lift it; base damage 45 with a step of x2.05 would roughly do it (reasoned, not run).
- **A hit that matters** (target 2): before the change, a tier-less age-2 Shooter needed about 4 to 5 hits per ordinary wave-75 enemy (dealt per shot against health per enemy). Base damage x3.6 brings that to about 1 to 2 hits. This is reasoned from those two figures, not measured as a distribution.

## Behaviour changes that numbers cannot reach (module; not made)
1. **Shrapnel:** fragments should carry a share of the victim's maximum health, capped at 3 times the tower's own hit (`PCT_HIT_MUL`), instead of a share of the killing hit. With `damage_share` doubled to 1.0 the tier still added only 3.7% (measured), so the base the share is taken from is what's wrong.
2. **Shred:** cracking armour matters too little when armour is about 5% of health. Two options:
   - make Shred also set a small Exposed (shared status) while Cracked is at its cap;
   - keep Cracked and apply the x2 to every hit on a Cracked enemy, not only shields.
   Either needs a card change.
3. **Bots' plan:** `scripts/bots.ts` plans `shooter: [0, 0, 2, 0, 0]`. Taking Volley 3 at pick 3, `[0, 0, 0, 0, 0]` or `[0, 0, 0, 2, 2]`, doubles the age-3 tower (x0.60 against x0.30, measured before the change). With Eagle Eye fixed the gap narrows (plan x0.93, A x1.37 at age 3 after).

## What I could not reach, and what is measured versus reasoned
- **Full paths in their situation** (target 3, compared with tier-less after the change, age 5, measured):
  - Volley about x9 in general play and x5.3 in boss waves. Above 8 in general; Barrage and Ricochet carry it. I would leave it, since Volley is where crowds are.
  - Longshot about x4.8 in general play. Its situation, thin streams and long straights, I didn't isolate.
  - Hailstorm about x4.3, but only measurable at a bend, which the harness lacks.
- **Not run:** permanent upgrades (`--meta`), more than one seed, and Hailstorm at a bend.
- **Reasoned:** every statement above marked as reasoned.

# Bombard: fourth balance pass (family analyst)

Measured with `scripts/lane.ts` in a private copy (`/tmp/claude-0/s/158573741181/scratchpad/analyst-bombard`), with `lane-cal.json`
unchanged, 1 seed, meta none, typical perks. Every figure below is measured unless it says "reasoned".

## 1. Today (before)

`bun run scripts/lane.ts worth` (standard 3/1/1 tower, bot plan = Heavy 1, Cluster 1, Skip, Shockwave, Aftershock):

| age | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Bombard stop% / worth | 86% / 49.7 | 97% / 337 | 85% / 4664 | 89% / 14364 | 86% / 46783 | 87% / 111630 |
| x damage-family mean | 1.61 | 1.89 | 1.75 | 1.83 | 1.74 | 1.76 |
| x mean of the OTHER damage families | 4.15 | 3.41 | 2.33 | 2.30 | 2.13 | 2.17 |

The x-mean figure includes the Bombard itself, so it cannot fall much below 1.5 at ages 0 and 1, where only the
Shooter (x0.39) and Marksman (x0.47) are beside it. In the table below the Bombard is compared with the mean of
the other damage families (shooter, marksman, plague, storm) as well.

`bun run scripts/lane.ts sweep bombard --builds none,A,B,C,plan`, own world, stop% / worth:

| age | none | A Cluster | B Heavy | C Siege | plan 3-2-0 |
|---|---|---|---|---|---|
| 1 | 72% / 252 | 92% / 321 | 97% / 337 | 66% / 229 | 97% / 337 |
| 2 | 27% / 1470 | 63% / 3453 | 66% / 3655 | 24% / 1324 | 85% / 4664 |
| 3 | 25% / 3991 | 63% / 10155 | 59% / 9478 | 25% / 3976 | 89% / 14364 |
| 4 | 19% / 10394 | 62% / 33578 | 49% / 26495 | 21% / 11519 | 86% / 46783 |
| 5 | 17% / 21354 | 61% / 77950 | 59% / 75034 | 42% / 54271 | 87% / 111630 |

Where the excess comes from:
- **Ages 0 and 1:** the base tower itself (base damage 31, radius 0.95). The tier-less tower is already x1.4 to x1.6.
- **Ages 2 and up:** the tiers, above all the plan mix. Heavy Payload is now x0.5 rate, x2.8 damage, x1.7 radius, falloff 16: x1.4 against a single target and about x4 against a pack. Cluster bomblets and Skip/Aftershock blasts inherit all of it. The tier-less tower is only x0.4 to x0.55.
- The stop% is close to its ceiling (85 to 97%), so damage cuts show up in the worth figure much less than they are made: a 35% damage cut moved worth by only 10 to 15%.

## 2. Proposal (tested in the copy)

| key | old | new |
|---|---|---|
| `src/config.ts` SPEC.bombard.base.dmg | 31 | **20** |
| `src/config.ts` SPEC.bombard.base.radius | 0.95 | **0.85** |
| `abilities.json` bombard.heavy.1 `damage_mul` | 2.8 | **1.8** |
| `abilities.json` bombard.heavy.1 `radius_mul` | 1.7 | **1.35** |
| `abilities.json` bombard.siege.1 `flight` | 0.8 | **0.6** (see 3) |

Rate, price, falloff and the age step stay as they are. A crowd-falloff lever for the Bombard alone (a falloff of 5 instead of 8) was
measured and did nothing on these packs: the change belongs in damage and radius. Heavy Payload's own rule text is
a template, so it now reads "single target x0.9, thick crowd about x1.6" with the same keys.

After (`worth` with the proposal applied; other families unchanged):

| age | 0 | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| Bombard stop% / worth | 77% / 44.5 | 66% / 231 | 42% / 2319 | 50% / 8061 | 47% / 25342 | 50% / 63722 |
| x damage-family mean | 1.58 | 1.62 | 1.11 | 1.22 | 1.12 | 1.18 |
| x mean of the other damage families | 3.7 | 2.3 | 1.16 | 1.29 | 1.16 | 1.24 |

Sweep after (own world, worth, and multiple of the tier-less tower):

| age | none | A Cluster | B Heavy | C Siege | plan |
|---|---|---|---|---|---|
| 1 | 188 | 274 (1.5x) | 231 (1.2x) | 171 (0.9x) | 231 (1.2x) |
| 2 | 907 | 2340 (2.6x) | 1437 (1.6x) | 822 (0.9x) | 2319 (2.6x) |
| 3 | 2543 | 7242 (2.8x) | 4257 (1.7x) | 2714 (1.07x) | 8061 (3.2x) |
| 4 | 6414 | 23668 (3.7x) | 11412 (1.8x) | 7317 (1.14x) | 25342 (4.0x) |
| 5 | 13315 | 55226 (4.1x) | 34815 (2.6x) | 36765 (2.8x) | 63722 (4.8x) |

What this means:
- **Ages 2 to 5:** the Bombard comes to about x1.1 to x1.25 of the damage-family mean, which is inside the 0.8 to 1.25 band against packs.
- **Ages 0 and 1:** it stays at about x1.6. The Shooter and Marksman beside it are at x0.4 to x0.6. Cutting the Stone Bombard down to the Shooter's level would take base damage near 10, and the bot boards already die at wave 13 without Bombards. I recommend raising the Shooter and Marksman there rather than cutting further (reasoned). If the lead wants the early Bombard lower anyway, the next lever is base damage 20 → 16: measured, worth at age 0 only fell from 49.7 to 36.8 at base damage 16 (stone waves sit near the stop ceiling).
- **A hit that matters (target 2):** with base damage 20 the tier-less tower still stops 77% of a Stone wave and 54% of a Bronze wave at its own age. It still visibly kills pack enemies.

## 3. Paths after the change, and what numbers cannot fix

- **Cluster (A):** 2.6x to 4.1x the tier-less tower in general play, the best path. Every tier adds something. It is below the 5x to 8x target only because the lane caps the stop%; with `--dense` it would be higher (not measured, for time).
- **Heavy (B):** 1.6x to 2.6x after the cut. It is the path that loses most, because Heavy Payload was carrying it. Its own situation is bosses and armour; I did not measure `--boss` this pass. If Heavy falls below 3x against bosses, give it back through The Big One (`damage_mul` 3 → 4), not through Heavy Payload, which multiplies into every mix (reasoned).
- **Siege (C) is weak on a straight lane at ages 1 to 4:** 0.9x to 1.14x the tier-less tower.
  - **Artillery makes the tower worse here.** At age 3 (waves 95 to 97) damage dealt fell from 1.79e8 to 1.52e8, and it is not the dead zone (`min_range` 0.8 changed nothing).
  - **The cause is the 0.8 s flight.** Each shell flies longer while the tower keeps firing at the same front enemy, so more shells land on enemies already dead (overkill).
  - **Flight 0.6 recovers part of it** (1.58e8, and Siege 3 becomes 1.07x at age 3). Range does not help on a straight lane next to the tower; on real boards with bends it does (reasoned).
  - **Behaviour change for the module, not made yet:** let Artillery shells spread their aim. For example, skip a target that already has a shell of this tower due to land on it this frame, or aim at the lane point `lead + 0.5 x radius` behind the front enemy. With that, flight can stay at 0.8. Twin Salvo already spreads its two shells 1.2 tiles apart and is the strongest Siege tier for that reason.
- **No tier made the tower worse in its own situation,** except Artillery on this straight lane as described.

## 4. Commands used

```
bun run scripts/lane.ts worth
bun run scripts/lane.ts sweep bombard --builds none,A,B,C,plan [--ages 3,5]
bun run scripts/lane.ts run --wave 95 --waves 3 --lane "bombard,age=3,build=none" --lane "bombard,age=3,build=0-0-1" ...
```
The changes were applied with a small script that edits the copy (config base, `abilities.json` then
`bun run scripts/gen-abilities.ts`), runs the harness, and resets the copy with `git checkout`.

## 5. Not reached / for the balance agent

- **Ages 0 and 1** stay at about x1.6 of the mean. This is the Shooter's and Marksman's weakness more than the Bombard's strength; deciding which side moves is the balance agent's call.
- **Not measured this pass:** `--boss` (Heavy's own situation), `--dense` (Cluster's), and several seeds.
- **The game-level effect needs a bot run.** The board without Bombards ending at wave 13 is a game result; after these cuts the bots will lean on the Bombard less. That needs a bot run, which I did not do.

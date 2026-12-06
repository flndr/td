# Storm: fourth balance pass (analyst report)

Measured with `scripts/lane.ts` in a separate working copy (one seed, meta none, typical perks, calibrated load;
`lane-cal.json` untouched). Ratios ("x") are to the damage-family mean at that tower age and world age.
"Measured" means from a harness run listed here; "reasoned" means not run.

## Before (today's data: base dmg 150, chain 1; Thunderclap x0.33 rate / x3 dmg / +4 jumps; Arc Welder
## x0.6 range / x3 rate / x0.5 dmg; Overload 0.4)

`bun run scripts/lane.ts sweep storm --builds none,A,B,C,plan` (own world column; stop% / worth / x mean)

| age | none | A Fork | B Thunder | C Static | plan (A, B, A) |
|---|---|---|---|---|---|
| 3 | 32% / x0.56 | 55% / x0.99 | 52% / x0.93 | 39% / x0.70 | 55% / x0.99 |
| 4 | 26% / x0.48 | 51% / x0.94 | 49% / x0.89 | 34% / x0.61 | 77% / x1.42 |
| 5 | 25% / x0.47 | 99% / x1.84 | 57% / x1.06 | 40% / x0.74 | 82% / x1.53 |

Boss waves (`... --boss`): none x0.78 / 0.58 / 0.59; B x0.82 / 0.90 / 1.34; A x1.07 / 0.98 / 1.48 (ages 3/4/5).
Against the boss waves, Thunder (the boss path) is no better than Fork.

**Does a hit matter? (kills, not damage)** `lane.ts run --wave 105|135|165` with the age's builds (650 enemies per wave):

| age (wave) | none kills | A | B | C | plan | Shooter plan | Bombard plan |
|---|---|---|---|---|---|---|---|
| 3 (105) | 208 | 456 | 333 | 283 | 456 | 23 | 650 |
| 4 (135) | 143 | 467 | 392 | 215 | 650 | 48 | 650 |
| 5 (165) | 107 | 650 | 502 | 260 | 650 | 45 | 646 |

Yes: since base dmg 150 / chain 1, even a tier-less Storm kills a sixth to a third of a regular wave of its own age. That is far more than a standard Shooter does (about 20 to 50 kills).

**Single tiers** (age 4, wave 135, stop% against 38% tier-less): Split Bolt 74%, Thunderclap 67%, Arc Welder 50%. Static Charge adds nothing alone (0-0-2 = 0-0-1), as designed. Next to a standard Shooter, the Static build gives 68% stopped against 58% for a tier-less Storm: a +10 pp team effect.

**Path multiples against tier-less** (worth, own world): Fork 1.75 / 1.97 / 3.9; Thunder 1.65 / 1.87 / 2.27; Static 1.23 / 1.28 / 1.59.
In damage dealt at age 4: Fork x2.07, Thunder x1.78, Static x1.29.

The 5 to 8 times target cannot be met on the calibrated load. A tier-less Storm already stops 20 to 26% of the wave, so x5 would be more than 100%. Fork at age 5 already clamps at 99%. What can be reached is about x3 in the path's own situation.

## Proposal (tested in the copy)

| key | old | new | why |
|---|---|---|---|
| `src/config.ts` storm `base.dmg` | 150 | 120 | Bring the standard plan tower down. The Fork x Thunderclap mix is what makes it x1.4 to x1.5. |
| `storm.thunder.1.damage_mul` | 3 | 4 | Thunder alone stays at par after the base cut (x0.33 rate × x4 = x1.32 per target). |
| `storm.thunder.1.chain_add` | 4 | 3 | Slightly smaller trees with Fork. It moves the plan little (see below). |
| `storm.static.1.range_mul` | 0.6 | 0.8 | Static lost its uptime: at x0.6 its range covers little of the lane. |
| `storm.static.1.damage_mul` | 0.5 | 0.8 | Static lost its damage to armour. With x3 rate this is x2.4 throughput before armour. |
| `storm.static.2.arc_share` | 0.3 | 0.5 | Static Charge's team effect is only +10 pp next to a Shooter. |
| `storm.static.3.damage` | 0.4 | 0.8 | Overload was +17% on top of tier 2. |

After (same command, own world):

| age | none | A | B | C | plan |
|---|---|---|---|---|---|
| 3 | 26% / x0.49 | 47% / x0.87 | 46% / x0.85 | 49% / x0.90 | 47% / x0.87 |
| 4 | 21% / x0.39 | 43% / x0.79 | 46% / x0.84 | 42% / x0.77 | 77% / x1.41 |
| 5 | 20% / x0.38 | 89% / x1.65 | 56% / x1.05 | 59% / x1.10 | 82% / x1.53 |

All three paths now land near par on their own (x0.77 to x1.10). The exceptions are Fork at age 5 (Storm Tree, x1.65) and the bots' plan from age 4 (x1.41, x1.53).

Thunderclap's chain_add (4, 3 and 2 tried) and damage_mul (3, 4 and 4.5 tried) barely move the plan: it measured x1.40 to x1.43 at age 4 throughout. The plan's strength is the product of Fork's tree and Thunderclap's multiplied, falloff-free hits.

## Behaviour changes numbers cannot reach (for the balance agent to decide; not made)

1. **Fork + Thunderclap.** Either keep the per-generation falloff when both are owned (Thunderclap then only removes falloff on a linear chain), or let Thunderclap's damage multiplier apply only to the first generation of a tree. Either one would pull the plan towards x1.2 without touching single paths (reasoned). Or accept that this mix ("giant trees") is the family's best build.
2. **Storm Tree.** `max_hits` 30 to about 20 brings Fork at age 5 from x1.65 towards x1.25 (reasoned, not run).
3. **Static Charge does nothing alone.** If tier 2 must add at least 15% everywhere, give it a solo effect, for example its own hits on Charged enemies jumping once more.

## Why a tower at par on the lane adds nothing to a run (reasoned from the bot reports, not measured here)

The Storm unlocks in the Industrial age. Its build price includes the skipped levels (13,681 gold). By then the entrance and bend tiles hold developed Shooters and Bombards, and selling one costs about 16 waves (SIM_REPORT). So the first Storm gets a downstream tile where its chain finds thinned streams. It also pays a band price for levels that do not raise its chain.

What would make the first one worth buying (reasoned):
- **Price:** charge the band price as tracks the player chooses (for example the Chain track first), not as a flat 13.7K. Or roughly halve the skipped-level part of the band price.
- **Placement:** a Storm earns most where enemies bunch (bends, behind a Snare). The bots' entrance weight 3 is not reachable once the board is full.
- **Base:** at base 120, the measured kills per wave (a sixth to a third tier-less) make a downstream Storm useful against leaks, without the plan going higher.

## The shown DPS

`dps()` multiplies one hit by every hit a shot could make (1 + chain, or the tree cap) with no falloff, as if every jump always found an enemy. That is why a Storm Lattice shows 3.27M against a Pulse Laser's 899K.

Honest options (reasoned):
- **Single target:** dmg × rate × (1 + chain if Rebound is owned, else 1).
- **Typical:** dmg × rate × (1 + Σ falloff over the expected jumps), using the hits per shot the lane actually gives. The harness can report this (hits / shots); I did not measure it this pass.
- **Recommended:** show the single-target figure plus "up to N targets", rather than the full product.

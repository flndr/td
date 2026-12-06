# Plague: fourth balance pass (analyst report)

All figures were measured with `scripts/lane.ts` in a clone of the repository at commit 16ab974, with `lane-cal.json` unchanged and 1 to 2 seeds. "Measured" means a harness run quoted below. "Reasoned" is marked as such.

## 1. Before: today's numbers

`bun run scripts/lane.ts worth` (standard 3/1/1 investment, plan build, own world age):

| | age 2 | age 3 | age 4 | age 5 |
|---|---|---|---|---|
| Plague: stop% / worth / ratio to the damage-family mean | 91% / 4702 / x1.76 | 84% / 13016 / x1.65 | 60% / 31870 / x1.19 | 53% / 66790 / x1.05 |
| Bombard, for comparison | 85% / 4664 / x1.75 | 89% / 14364 / x1.83 | 86% / 46783 / x1.74 | 87% / 111630 / x1.76 |

`bun run scripts/lane.ts sweep plague --builds none,A,B,C,plan`, own world age, ratio to the mean:

| age | none | A Carrier | B Flood | C Corrosion | plan (2-0-2) |
|---|---|---|---|---|---|
| 2 | x1.70 | x1.76 | x1.87 | x1.74 | x1.76 |
| 3 | x1.45 | x1.57 | x1.77 | x1.67 | x1.65 |
| 4 | x1.00 | x1.16 | x1.43 | x1.20 | x1.19 |
| 5 | x0.82 | x0.95 | x1.35 | x1.34 | x1.05 |

**The "1.7 times par" is mostly the mean, not the Plague.** At ages 2 and 3 the damage-family mean is pulled down by the Shooter (about x0.3) and the Marksman (about x0.2). Against the other area family:
- The Plague roughly equals the Bombard at ages 2 and 3 (worth 4702 against 4664, and 13016 against 14364).
- It falls behind at ages 4 and 5, to about 0.68 and 0.60 of the Bombard's worth.
- The age-2 cell is saturated: with base damage cut from 100 to 60, the Plague still reads x1.64 there, but drops to x0.77 at age 5.

Measured, in the copy: base damage 100 → 60 gives x1.64, 1.38, 0.89, 0.77; base damage 35 with the Toxin step 0.22 → 0.30 gives x1.65, 1.51, 1.13, 1.10. **Cutting the Plague's damage is the wrong lever:** it barely moves the early ratio and sinks the late one.

## 2. Why the Plague is strong on the lane and weak in real runs

**Placement decides the Plague's value; for the Bombard it hardly matters (measured).** World age 3, wave 105, 3 waves, 2 seeds, `--load 2`. A front of Bombard at 1:5 plus Shooter at 2:7, then one more tower:

```
bun run scripts/lane.ts run --wave 105 --waves 3 --seeds 2 --load 2 \
  --lane "bombard,age=3,build=plan,at=1:5 + shooter,age=3,build=plan,at=2:7" \
  --lane "... + plague,age=3,build=plan,at=8:5" --lane "... + bombard,age=3,build=plan,at=8:5" \
  --lane "... + plague,age=3,build=plan,at=1:7" --lane "... + bombard,age=3,build=plan,at=1:7"
```

| third tower | stop% | gate cost |
|---|---|---|
| none (front only) | 66.9% | 841 |
| Plague downstream (8:5) | 85.9% | 453 |
| Bombard downstream (8:5) | 84.5% | 475 |
| Plague at the entrance (1:7) | **97.8%** | **42** |
| Bombard at the entrance (1:7) | 87.8% | 407 |

Without the load and without the Shooter (front Bombard at 1:5), a Plague downstream still adds more than a second Bombard there (99.6% against 97.1%).

**Reading:**
- Beside the entrance, the Plague meets every enemy fresh. Its pools and poison then work through the whole lane length behind it, so it is worth far more than another Bombard.
- Downstream, behind a front, it meets only survivors. Most of its poison is still ticking when they die to other towers, or when they reach the gate. It is then exactly par.
- In bot runs the Plague is built late, at Medieval (EARLY 2), on the tiles that are left, which are downstream. That is the measured "par at best" case.
- With permanent upgrades the front kills nearly everything first, so the Plague's 3,230-gold build and its age steps buy close to nothing. That is consistent with "leaving it out gains 6 waves". With `--meta all` every configuration above stops 100%, so the harness cannot separate them there; this part is reasoned.

**Damage that arrives late (measured).** World age 5, wave 165, `--load 4`:
- The tier-less Plague deals 6.5e10 damage but kills **3** enemies.
- A Bombard with the plan build deals 1.7e11 and kills 375.
- The Plague weakens everything and finishes almost nothing alone. That fails target 2 ("a hit that matters") at high load, and it is why it reads well only where it is the first tower to touch the enemies.

## 3. Shown DPS: what the honest figure is

The tower panel shows `dmg x 2`. I measured one enemy walking the lab lane past a lone tower: total damage it took from the tower over the pass (poison linger included), divided by the time it was in range.

| enemy | Plague shows | Plague real | Bombard shows / real | Shooter shows / real |
|---|---|---|---|---|
| brute (speed 0.48) | 2 x dmg | 3.6 x dmg | 24.8 / 26.3 | 40 / 40.7 |
| runner (speed 2.4) | 2 x dmg | 2.0 x dmg | 24.8 / 26.4 | 40 / 44 |
| boss (speed 0.42) | 2 x dmg | 3.2 x dmg | 24.8 / 25.3 | 40 / 40.4 |

**"Poison x 2" is not inflated per enemy.** One enemy standing in a pool takes the pool's damage plus the poison status. Slow enemies take more: pools stack (a glob landing on a pool tops it up) and the poison lingers after they leave.

What makes it look high next to a Repeating Crossbow is that it is a **per-enemy area figure**, while the Crossbow's is single-target. The Bombard shows `dmg x rate`, one blast's worth per second, also per enemy. So:
- **Honest label:** "Poison 2 x {dmg}/s on every enemy in its pools", shown as poison per second, not as DPS comparable to single-target towers. Bombard and Snare should get the same "per enemy in the blast" wording.
- **One number for side-by-side comparisons:** `dmg x 2 x 0.5` is about right. That is what a typical enemy actually takes on the real map, where pools cover about half of the lane in range, between the fast-enemy and slow-enemy cases above. Showing `dmg` alone would understate it. This is reasoned; the board coverage was not measured.

## 4. Abilities against a tier-less Plague

Measured: world age 5, wave 165, 2 waves, `--load 4`, damage dealt:

| build | dealt | x tier-less | kills |
|---|---|---|---|
| none | 6.52e10 | 1 | 3 |
| A Carrier 4-0-0 | 8.22e10 | **1.26** | 7 |
| B Flood 0-4-0 | 1.41e11 | 2.16 | 107 |
| C Corrosion 0-0-4 | 1.44e11 | 2.21 | 80 |
| plan 2-0-2 | 1.01e11 | 1.55 | 39 |

With Carrier `poison_mul` 2 → 4 (tested in the copy), A rises to x1.60 and plan to x1.78.

**The paths are below the 5–8 target on the straight lane.** The Carrier path is the furthest off. On a straight lane a carrier walks out of range at once. It infects only 5 enemies, with a cloud of radius 1.3, and Pandemic jumps go upstream, away from the tower. My earlier real-board measures (x3.8 for Carrier, x6.6 for Corrosion, at wave 120 with crowded, saturated waves) are much higher, because there the tier-less tower is fully saturated. **Treat the lane figures as the lower bound.**

## 5. Proposals

1. **Placement, in the bots and the hint system (reasoned from the measured placement table).** Build the Plague at the entrance: first in its tile order, the tile covering the first lane length, never the last free tile. On the lane this alone turns a par third tower into a big gain (gate cost 453 → 42). The entrance weight "Plague 2" in the third pass points the same way, but the Plague still reaches the entrance late, because it is only built at Medieval. Also give it a UI hint: "Plague: best where enemies enter".
2. **No base-damage cut.** Its lane worth per gold is about the Bombard's at ages 2–3 and below it at 4–5; the x1.7 comes from the weak Shooter and Marksman in the mean.
3. **If a number is wanted, lift the late ages:**
   - **Measured:** base damage 35 with Toxin step 0.30 gives x1.65, 1.51, 1.13, 1.10, closer to the Bombard's late figures.
   - **Simpler alternative (reasoned, untested):** keep base 100 and raise the Toxin step 0.22 → 0.26, because the late ages own more Toxin levels.
4. **Carrier path.** Measured: `plague.carrier.1.poison_mul` 2 → 4 gives the full path x1.26 → x1.60 on the lane.
   - Numbers alone will not bring it to x3 on a straight lane.
   - **Behaviour change, not made yet:** Pandemic's jump should prefer the nearest enemy *downstream* (higher lane distance), so chains stay in range instead of drifting to the entrance.
   - **Behaviour change, not made yet:** carriers could be chosen with "last" targeting, the enemy most recently entered, so they walk the whole range.
5. **Shown DPS:** relabel as poison per enemy in its pools (section 3). The figure is not inflated per enemy; it is not comparable with single-target towers.

## 6. What I could not reach

- **Target 1:** reachable by placement (measured), not by numbers alone.
- **Target 2:** not met at world age 5 under load: the tower weakens everything but kills almost nothing alone. Fixing it needs either the Corrosion path, or a front that it softens; that is the family's role.
- **Target 3:** the full paths are x1.3–2.2 on the lane (measured) and x3.6–7 on the real board (earlier measure). The lane understates them, but the Carrier path is short of x3 in both.
- **Not done in the time:** tier-by-tier increments, `--boss`, `--dense` runs.

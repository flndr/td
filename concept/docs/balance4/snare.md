# Snare: fourth balance pass (analyst report)

All figures come from `scripts/lane.ts` in a private copy (`/tmp/.../analyst-snare`). `lane-cal.json` was not changed, there was 1 seed and no permanent upgrades (`meta none`).

For the support rows, "add" = health stopped beyond the partner alone, per Snare gold, divided by the partner's own worth per gold. 1.0 means the Snare is worth as much per gold as a second partner.

## 1. Before: today's numbers

`bun run scripts/lane.ts sweep snare --builds none,A,B,C,plan` (partner: a standard Shooter, plan build; waves 5/15/25 of each world age). Each cell is stop% of the pair / add.

| age | gold | none (own world) | A Frost | B Brittle | C Tide | plan | plan (world +1) |
|---|---|---|---|---|---|---|---|
| 0 | 395 | 44% / x2.00 | x2.00 | x2.00 | x2.00 | x2.00 | x2.00 |
| 1 | 1,444 | 43% / x0.93 | x1.08 | x1.11 | x1.09 | x1.08 | x1.28 |
| 2 | 4,953 | 17% / x0.67 | x0.90 | x0.78 | x0.66 | x1.11 | x1.21 |
| 3 | 19,194 | 18% / x0.71 | x1.44 | x0.79 | x0.98 | x1.15 | x1.44 |
| 4 | 83,850 | 23% / x0.45 | x0.87 | x0.61 | x0.65 | x0.83 | x0.89 |
| 5 | 393,700 | 23% / x0.43 | x0.84 | x0.70 | x0.66 | x1.35 | – |

At age 0 there are no tiers yet, which is why every column is the same.

Other situations:
- **Bombard partner** (`... --builds none,plan --partner bombard`): add x0.04–0.20 in the own world age and x0.3–0.6 one age harder. Bombard alone already stops 91–99% of its own-age waves on the lane, so there is almost no room left for anyone to add. This is a ceiling, not a weak Snare.
- **Boss waves** (`... --boss`):
  - plan build, own world age: x0.98, 0.99, 0.99, 0.48, 1.09 (ages 1–5);
  - tier-less: x0.25–0.77.
  - Bosses take half the slow and are never frozen. Anchor (Brittle 4) lifts the boss share to 75%.

## 2. Why the lane and the bot runs disagree (measured)

### a) The live cap removes 20–30% of what a Snare adds in a crowd
At 450 alive the core ignores slows and freezes. I counted it on the lane (`run --wave 35 --dense K`, shooter + snare at age 1):
- the board is at the cap 0% of the time at dense 1;
- 66% at dense 3;
- 77% at dense 6.

The same run with the cap rule switched off in my copy: `speedOf` keeps slows at full, or at half strength (`CAPMODE`), while the shared freeze and shove gates stay closed. The Snare's own pulse damage still lands at the cap, which is why it keeps adding something even when its slows are ignored.

Waves x4 overlapped, stop% of the pair:

| | shooter alone | + snare, cap as today | + snare, slows at half at the cap | + snare, slows at full at the cap | + 2nd shooter |
|---|---|---|---|---|---|
| wave 35, age 1 | 11.8% | 44.1% | 51.0% | 53.4% | 22.9% |
| wave 105, age 3 | 3.3% | 9.0% | 9.9% | 11.5% | 6.6% |
| wave 135, age 4 | 5.5% | 10.4% | 10.8% | 12.8% | 11.0% |

The bot runs sit at the cap in about 8 of 10 waves between 31 and 40, exactly when the Snare is needed. The lane sweep uses single waves that never reach the cap.

### b) One partner understates the cluster paths
Brittle and Tide lean on neighbours (Cool Heads, Shared Chill, Gather). With two Shooter partners at age 4, wave 135 (`run --wave 135 --lane "shooter,age=4,build=plan + shooter,age=4,build=plan,at=5:5 [+ snare,age=4,build=X,at=4:7 | + shooter,...]"`):

| lane | stop% | leaks | worth per gold |
|---|---|---|---|
| 2 shooters | 42% | 521 | 11.1k |
| + Snare B | 66% | 342 | 10.8k |
| + Snare A | 66% | 388 | 10.8k |
| + Snare C | 68% | 290 | 11.1k |
| + 3rd shooter | 62% | 413 | 10.9k |

Every Snare path is at par per gold with a third Shooter, stops more and leaks 6–30% fewer enemies. The single-partner sweep's x0.6–0.7 for B and C at ages 4–5 is a measuring artefact.

### c) Placement and partner (reasoned, backed by the coverage measurement in my last report)
- On the lane harness the Snare's field sits exactly on the partner's stretch of lane. Bots place it badly.
- A base Snare inside a U-bend covers about 4.8 tiles of lane, against a median of 2.8. Best tiles: (2,7), (2,6), (7,3), (7,4), (2,1), (7,9).
- A Wide Field Snare covers about 12 tiles at (6,10), (5,3), (5,4), (4,6), (4,7), against a median of 7.
- Next to Bombards, which already stop nearly a whole pack, nothing can add much.

## 3. Proposal

1. **Behaviour (core, `game.ts speedOf`; the sim core decides).** At the live cap, slows count at half strength instead of not at all. Freezes and shoves stay off, as `statuses.ts` already enforces.
   - Change: `if (this.full) return e.speed * (time < e.slowUntil ? 1 - 0.5 * Math.min(e.slow, MAX_SLOW) : 1);`
   - Measured: +7% points of stopped health at age 1 and +0.4 to 0.9 points at ages 3–4 in dense waves (table 2a).
   - Reasoned: still lock-free. The strongest capped slow leaves at least 57.5% of the enemy's speed, nothing is ever held still, and it costs one multiply.
2. **Bots:** place the Snare inside a bend, overlapping the damage towers' fields (tiles above), and give it at least two damage towers within 2.5 tiles. Judge it by leaks and by what the cluster stops, not by its own damage.
3. **Numbers:** no change needed for the standard (plan) Snare.
   - It is x1.08, 1.11, 1.15, 0.83, 1.35 at ages 1–5, against the target of 0.8–1.25.
   - The age-4 figure is at par with two partners (table 2b).
   - Age 5 is slightly high only because of the Riptide / Standstill showpieces.
4. **Optional, only if a tier-less Snare should stay near par at high ages: `AGE_STEP_DMG.snare` 2 → 2.25** (`src/data/ages.ts`, like the Shooter). Measured, own world age, ages 2–5:
   - tier-less: x0.83, 0.95, 0.61, 0.61 (today 0.67, 0.71, 0.45, 0.43);
   - plan: x1.31, 1.57, 1.05, 1.92;
   - Frost A at age 3: x2.12.
   - I do not recommend it on its own: it pushes the plan build and Frost over 1.25 at ages 3 and 5. A step of 2.4 overshoots further (plan x1.45–2.29).

## 4. Not reached, and what was not measured
- The run-level effect of proposal 1 is reasoned from the lane, not measured in bot runs.
- The ability targets (each full path 5–8x a tier-less tower in its situation, every tier +15%) were not measured tier by tier in this pass.
- Frost A at age 3 (x1.44 alone, x2.1 with the step change) is the strongest Snare figure and the place to trim first if the Snare turns out strong in runs. Thermal Shock is already at x3.
- Everything here is 1 seed and meta none.

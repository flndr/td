# Treasury: fourth balance pass (analyst)

Short answer: the Treasury's payback today is 9 to 12 waves from the Medieval age on, but slow in Stone (16) and
Bronze (11), and 12 to 25 waves when the player calls waves early. Two numbers bring every age except Stone into
8 to 12: base income 10 to 13, and the Treasury's age-step base 840 to 640. The lane harness cannot measure an
income tower today: it never starts the game clock, so the payout timer never fires there (details below).

## 1. The measure: payback in waves

A Treasury pays the same gold per second whatever the wave, so the useful measure is how many waves it needs to
pay back what it cost, set against how long the run lasts from that point. Script:
`/tmp/claude-0/s/158573741181/scratchpad/econ.ts <run end> <none|A|B|C>`. It builds a real `Game` with the world age set
to the tower's age (no ahead-of-world surcharge) and builds the lane convention's standard tower: 3/1/1 upgrades
per age and an age step after each age. It then walks waves from the age's first wave, adding up:
- timer gold: income/s x the wave's natural length (last spawn + `WAVE_GAP`; 15 s in Stone, 18 s in Bronze, 22 s
  later), halved for "bots calling at 50%";
- the Bounty track: `s.bounty` x that wave's kill gold (it pays on every kill on the board);
- with Mercenaries, only the gold share (half); with Harvest, 6 payouts per wave (7 with an early call).

Kill gold from Toll is not counted (it depends on placement; see section 4). Hired damage (Mercenaries) and XP
(Tuition) are not counted as gold.

### Before (today's data)

| age | Treasury cost | (Shooter, same age) | income/s | timer gold/wave | Bounty gold/wave (first 10 waves) | payback none | B | C | waves left to the median run end (88) |
|---|---|---|---|---|---|---|---|---|---|
| 0 Stone | 915 | 260 | 3.7 | 55 | 3 | 16 / 25 | 16 / 25 | 16 / 25 | 87 |
| 1 Bronze | 3,281 | 1,057 | 11.1 | 204 | 96 | 11 / 17 | 17 / 20 | 11 / 17 | 57 |
| 2 Medieval | 10,714 | 3,819 | 33.3 | 719 | 558 | 9 / 12 | 12 / 16 | 8 / 7 | 27 |
| 3 Industrial | 38,888 | 15,341 | 99.4 | 2,184 | 1,915 | 10 / 14 | 14 / 17 | 9 / 8 | 0 (16 with upgrades) |
| 4 Modern | 160,306 | 68,477 | 296.7 | 6,504 | 7,935 | 11 / 14 | 14 / 16 | 12 / 11 | 0 |
| 5 Future | 723,632 | 325,079 | 886.0 | 19,329 | 41,398 | 12 / 14 | 14 / 16 | 10 / 10 | 0 |

Payback cells are "natural pacing / bots calling at 50%". Path A (Toll) equals "none" here, because Toll's kill
gold is not counted. Path C pays Harvest from age 2 (its second pick).

What the table says:
- **Cost.** A standard Treasury costs 2.2 to 3.5 times a standard Shooter of the same age. Its age-step base (840)
  is the highest of all families (Shooter 400, Bombard 600). It is priced like two or three damage towers and
  returns its price in about 10 waves.
- **Bounty overtakes the timer late.** From Modern on, the Bounty track (one level per age in the standard buy)
  pays more than the timer, because it follows the board's kill gold, which grows faster than income. It is also
  the one Treasury lever that adds up across Treasuries (see section 4).
- **Early calls hurt the timer, not Harvest.** Calling waves early halves the timer gold per wave and pushes
  payback to 12 to 25 waves. Harvest is unaffected and gains one payout per call, so path C is the best payer for
  a player who calls early.

## 2. Lumpy wave gold

About half of an age's kill gold comes in its boss waves. In Stone, wave 5 pays 99, wave 10 pays 583, and the age
boss pays 5,455 of the age's 21,594 (25%). Bronze: 23,289 of 119,614. Medieval: 61,767 of 362,424. Industrial:
318,124 of 1,254,647.

What this does to a Treasury:
- **Timer gold is flat per second.** Against a regular wave it is large (in Stone, 55 per wave against a wave
  worth 99); against a boss wave it is small. A Treasury feels strongest in the regular waves early in an age,
  which is when the player is short of gold, and the boss windfall reaches every tower alike.
- **The Bounty track does follow the lumps.** It earns most in boss waves.
- **Harvest pays per clear,** so a boss wave (one clear) pays exactly like a regular one. Harvest gains nothing
  from the boss gold and loses nothing from calling early.
- **Build timing barely matters.** Payback counted in waves hardly depends on where in the age the Treasury is
  built (the timer does not care). With Bounty, building just before a 10th wave brings payback in about one wave.

## 3. Proposal (tested in my copy)

Exact keys:
- `src/config.ts` `SPEC.treasury.base.income`: **10 → 13**
- `src/data/ages.ts` `ADVANCE_BASE.treasury`: **840 → 640** (the Rally/Storm value; a Treasury step still costs
  more than Shooter's 400 and as much as Rally's)

### After (same script, same convention)

| age | cost | income/s | payback none | B | C |
|---|---|---|---|---|---|
| 0 | 915 | 4.9 | 13 / 21 | 13 / 21 | 13 / 21 |
| 1 | 3,081 | 14.5 | 9 / 14 | 14 / 18 | 9 / 14 |
| 2 | 9,514 | 43.3 | 7 / 10 | 10 / 12 | 6 / 6 |
| 3 | 32,688 | 129.2 | 8 / 10 | 10 / 14 | 7 / 6 |
| 4 | 129,106 | 385.7 | 9 / 11 | 11 / 13 | 10 / 9 |
| 5 | 567,432 | 1,151.8 | 10 / 11 | 11 / 12 | 10 / 9 |

What the change does:
- Ages 1 to 5 now pay back in 7 to 11 waves at natural pacing and 10 to 14 waves with early calls.
- Mercenaries pays back its kept gold in 10 to 14 waves; the other half becomes damage, which the core pegs at
  about 1.3 times par per gold.
- Harvest is the fastest payer from Medieval on (6 to 10). It gives up all gold between waves, and 6 is at the
  low edge of the target.
- **Stone stays at 13 / 21.** Nearly all of its 915 is the five upgrades (Yield 454, Speed 130, Bounty 150),
  measured against short 15 s waves. Stone could reach 10 with either of these:
  - a lower Stone build price: 180 → 100 gives about 12;
  - a 0.25/s base rate instead of 0.2: also about 10, but it shortens every later age a little too.

  I did not include either: 87 waves are left in the run at that point, so a slower Stone payback still returns
  the cost about six times over.
- With 6 to 11 waves to repay, a Treasury built at the start of an age has paid for itself before the age boss
  and earns about 2 to 3 times its cost by the end of the age. That is a real choice against one more damage
  tower, not a must-have, because the damage tower helps now and the Treasury pays only after about 10 waves.

## 4. Paths: trap or runaway?

**Toll (A): reasoned, not measured. It is the one that could run away.**
- Toll Booth doubles kill gold within 2 tiles (up to x4 with gilds). Kill gold is most of the economy: in
  Medieval, a wave averages about 12k against 719 of timer gold.
- If a third of the kills happen in its zone, Toll is worth about 4k per wave, five times the timer.
- It is bounded (x4 per enemy, and no wave pays more than its own gold) but placement-driven. A Treasury at the
  killing bend of the lane is far above the rest.
- Measure it in bot runs, with the Treasury placed at the kill zone, before trusting this table for path A.

**Mercenaries (B): not a trap, not a runaway.**
- It keeps half of each payout as gold; the hired half is pegged by the core (`CONVERT_PAR` 1.3).
- Its worth as damage on the lane could not be measured (section 5).

**Patron (C): good, slightly ahead.** Harvest pays fastest from Medieval on, and it carries the age-step discount
for neighbours and the Wonder epics.

**The Bounty track (not an ability): the open lever.**
- It is additive across Treasuries and paid on all kills. At Future one standard level per age gives +12% each,
  so five Treasuries add +60% to all kill gold.
- With the track bought out (15 levels, +30%), one Treasury is worth more as a Bounty holder than as an income
  tower.
- Suggestion for the balance agent: make Bounty strongest-wins, as Patron and Paymaster are, or cap the board
  total.

## 5. What I could not measure, and a harness defect

- **`scripts/lane.ts` never starts the game clock** (`Game.started` stays false), so `treasuryStep` returns before
  any timer payout.
  - Effects: on the lane a plain Treasury earns about 5 gold in a 28 s wave; Mercenaries (B) adds exactly
    nothing (no payout, no volley); only Harvest pays, on the wave's clear.
  - Example: `bun run scripts/lane.ts run --wave 75 --lane "shooter,age=2,build=plan + treasury,age=2,build=B"`
    shows the same dealt as the Shooter alone, and an earned figure of +5.
  - Fix in `lane.ts`: set `started = true` without sending a wave, or call the timer.
  - Consequence: today's lane figures for the Treasury (0.2 to 2.4% of its gold back per wave) are an artefact.
- **Converter damage per gold on the lane:** not measured, because of the defect. Reasoned from the core's peg:
  about 1.3 times par per hired gold, against a board that hired it.
- **Toll's kill-gold share:** not measured (it depends on placement and needs bot runs).
- **Measured against reasoned.**
  - Measured: costs, income, wave lengths, wave gold and payback (exact, from the game's own functions).
  - Reasoned: what "par" means for an income tower (gold returned before the run ends), Toll, and the converters.

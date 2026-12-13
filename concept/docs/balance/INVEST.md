# INVEST: comparisons at equal investment

Owner: INVEST. Code: `src/rpg/balance/bench/invest/`, the command `src/rpg/balance/commands/invest.ts`, the test
`tests/balance_invest.test.ts`. The owner's brief sections 3.2, 3.4, 6.2 (equal investment), 8.3, 8.5, 10.5, 16.1 and
16.2. Every benchmark here measures; none of them tunes, and none says what a number should be.

## What it gives

Five benchmarks, each a pure function that runs its scenarios through RUNNER's `runScenario` / `runBatch` and returns
one `BenchmarkResult` (`src/rpg/balance/bench/types.ts`):

| kind | what it compares |
| --- | --- |
| `invest.equal` | alternative defences under the same budget: many plain towers or few trained ones, spread or concentrated experience, one lane or four, the form early or late, an element or a further tower |
| `invest.forms` | the 21 forms and the plain gun of each weapon at the same level and points, in the situations their chip names and in others; second weapons and synergies on a sample |
| `invest.keystones` | the 24 element keystones at 7 element points, against the element's root alone and no element; per element point; on several carriers; strictly dominated branches; one whole branch or two keystones at level 40 |
| `invest.marginal` | what each lane step, form, upgrade rank and element step adds for what it costs |
| `invest.search` | representative builds, pairwise coverage, seeded random builds, a seeded hill climb, small spaces run whole; the dominance front |

## Commands

```
bun scripts/balance.ts invest forms --quick
bun scripts/balance.ts invest keystones --quick --element=void
bun scripts/balance.ts invest equal --quick --gun=cannon --form=cluster
bun scripts/balance.ts invest marginal --quick --gun=railgun
bun scripts/balance.ts invest search --quick
nice -n 15 bun scripts/balance.ts invest keystones --jobs=2        # the full setting
bun scripts/balance.ts invest --help                               # every option
```

Each writes `balance/out/bench/invest.<sub>/<id>.json` and the scenarios behind it to `<id>.scenarios.json`, then
prints its tables. Every number can be run again by hand: the result's `repro` list holds, per run, a command such as

```
bun scripts/balance.ts simulate balance/out/bench/invest.keystones/quick.scenarios.json#ik-gunner-rapid-void-rift-l26-boss --seed=1
```

and the run's result hash to compare with. Common options: `--quick`, `--seeds`, `--jobs` (default 2), `--config`,
`--out`, `--json`, `--fresh`, `--nice`, `--rows`, `--situations`; filters per subcommand are in `--help` (gun, form,
element, level, budget, waves, carriers, probes, kinds of step, sample sizes).

Time on this machine (4 shared cores, `nice -n 15`, 2 jobs): every `--quick` setting finishes in under a minute; the
full settings are given in the lead's report of the second wave (they take minutes to tens of minutes each).

## The situations

A run is one defence against one situation (`palette.ts`): hand-made mixes of one kind of pressure each, or the
campaign's own waves.

| id | enemies | what it presses on | inside a typical range (about 7 tiles of lane) at once |
| --- | --- | --- | --- |
| crowd | four packs of 240 Swarm | crowds, swarms | a whole pack: hundreds |
| column | 480 Grunts, 0.024 tiles apart | crowds, tough | well over a hundred |
| armour | 10 Bulwarks 7 s apart, 5 Juggernauts between them, each 6 times its own health | armour | two or three |
| shield | 12 Sentinels 5 s apart, 4 Guardians between them, each 6 times its own health | shields | two or three |
| fast | 360 Runners and 120 Phantoms | speed | about a hundred, crossing in about 3 s |
| heal | 12 Revenants 5 s apart, 6 Medics catching up, each 8 times its own health | healing | two or three |
| spawn | 48 Carriers and 72 Splitters | offspring | tens |
| boss | 8 Harvesters 9 s apart (3.5 tiles) on the straight lane, each 3.5 times a Harvester's health | one big enemy | one or two |
| mixed | a dense column of five kinds | everything a little | tens |
| waves | three campaign waves in a row, called early | the game's own waves | as the game sends them |

Health, armour, speed and threat are the game's own for the wave. The counts, spacing and toughness are INVEST's
design: chosen (measured on 2026-12-13, with the six guns' 18 forms) so that the median of the forms at level 20 against wave 25 eliminates
about half to three quarters of each mix (a tower is pressed, not idle and not swamped). Crowd situations press with
numbers. Single-target situations (armour, shield, heal, boss) press with spaced, tougher enemies, so that a
single-target gun meets one to three at a time: "toughness" is a multiple of the enemy's own test-spawn health at the
wave (its share of the wave's Grunt from the campaign's wave spec, bosses x10), given to the runner as an absolute
health; threat stays the enemy's own. For the boss situation, 8 Harvesters of normal health 8 s apart were killed by
nearly every form, and one Harvester with the whole stream's health by none; 3.5 times a Harvester at 9 s spacing
separates the forms (median share at level 20 about 0.9 at 3 times, 0.2 at 4 times). At another wave the counts
follow the game's expected number of towers (`densityAt`: counts x expectedTowers(25) / expectedTowers(wave)), so one
tower meets about its share; a spaced group keeps its count and spacing and takes that factor as health instead. A tower of level L meets enemies of the wave at which the game's pace (`rules.ts PACE`) reaches
L (`paceWave`: level 12 wave 11, level 20 wave 25, level 26 wave 37, level 40 wave 70). The gate is held (the run
measures its whole time, escapes still count); hand-made situations stop after 60 s (the boss stream 75 s), the
campaign range when its waves are done.

## What "equal investment" means here, and its limits

Investment is kept as separate amounts and never merged: **gold** (the price at the game's rising price for each
tower, and the training at the game's rate for the wave: the runner's quote), **experience** (what the levels stand for,
the game's `xpBetween`), **levels**, **weapon points** and **element points** (what the levels give by the game's
rules), and **pads**. A figure per investment is given per dimension (STATS `perInvestment`); a table never adds gold
and points together.

- In `forms`, `keystones`, `marginal` and `search` every tower stands at the same level, so gold, experience, points
  and pads are equal by design and only the way the points are spent differs.
- In `equal`, a family holds one dimension equal and shows the others: the **gold** family spends the same gold
  (by default what the campaign's kills pay in waves 1 to W plus the starting gold, from the game's `waveGold` and
  `START_GOLD`; or `--budget`), the **experience** family the same experience on two towers, the **lanes** and
  **timing** families the same level. Gold left unspent by the game's prices is shown.
- An element costs no gold: its points come with levels from 14. "Element against a further tower" is therefore the
  gold family's row with a trained tower carrying an element beside the rows that spent the same gold on more towers.
- Limits: towers are set to their level by the test control (experience a tower earns by fighting is not modelled);
  hand-made enemies pay 1 gold and 1 experience; one lane shape per situation; one tile per tower (the one covering
  the most lane for its gun's range); the densities are a design choice. A good result in a situation INVEST calls
  intended is not a judgement.

## How to read the tables

Every column carries its provenance in the JSON: **measured** (out of runs), **derived** (computed from measured
numbers), **game** (the game's own data as it stands, such as a node's point cost or a chip), **target**,
**hypothesis** (INVEST's reading of intent). A cell from several seeds carries `n`, `low`, `high` (a 95% t interval)
and `sd`; a comparison carries STATS' `verdict` (printed `+` clearly higher, `-` clearly lower, `=` no clear
difference, `?` too few seeds).

- **share**: threat eliminated over threat introduced in the run (ENGINE's threat; offspring inside their parent).
- **rel:<situation>** (unit x, JSON only): a row's share over the median share of its comparables in that situation
  (STATS `relativeEffectiveness`, seed by seed; 1 is the median). `relIntended` is the same over the row's intended
  situations, `relUnrelated` over the others, `relNeutral` over all (equal and search have no intended situation).
- **forms**: every form is measured twice: with the game's default lane order (`defaultLanes` in
  `src/rpg/balance/scenario/wish.ts`, by the form's chip: what the game's bots and keys use) and with the lanes that
  fit its purpose (Speed and Spread first for crowd forms, Power and Speed first for single-target forms; one row
  when both give the same points). Table `lane-orders` shows both with `vsGameOrder` (purpose minus game order,
  paired); the `forms` table's headline row of a form is the order with the higher share in its intended situations,
  named in `laneOrder` and `lanes`. `intended` is INVEST's reading of the game's chip (`best`: Crowds → crowd and column, Armour → armour,
  Bosses → boss, Shields → shield, hidden enemies → fast (the situation with the Phantoms, who walk among Runners)
  ...), a hypothesis. Plasma's forms read: Plasma Lance "Shields, bosses" → shield, boss (Power first); Plasma Field
  "Crowds, hidden enemies" → crowd, column, fast (Speed and Spread first); Plasma Storm "Crowds" → crowd, column
  (Speed and Spread first). `vsPlainIntended` / `vsPlainUnrelated` compare the form with the same gun and the
  same points in its lanes and no form, paired by seed (owner's brief 3.4: ahead in its intended situations, behind
  outside them). The synergy sample is STATS `pairwiseCoverage` over gun, second weapon (the six others), synergy and form (full) or
  a seeded `latinSample` of four (quick); each synergy is compared with the same form at the same level alone.
- **keystones**: one row per keystone on the main carrier (the Gatling) at level 26, where the level's seven element
  points are exactly the shortest way to a keystone. `scenario` and `reproduce` name the run in its intended
  situation. `gainIntended` is keystone minus the element's root alone (paired); `threatPerPoint` and
  `damagePerPoint` are STATS `marginalUpgradeEfficiency` per element point. `branches` lists branches of one element
  that another branch beats in every probe situation (STATS `strictlyDominatedBranches`, tolerance 0.02 of share).
  The full setting adds the interplay table (seven carriers, one form of each gun: the Plasma Field for Plasma, whose
  orbs leave lasting fields, a delivery no other carrier has) and level 40 (whole branch against
  two keystones). The intended situation of a keystone (`KEYSTONE_INTENDED`) is INVEST's reading of the branch's
  focus and the element's counters: the game states none.
- **equal**: one table per family and wave; row labels start with the family and wave (`gold w25: ...`); `vsFirst` compares each alternative with the family's first (paired);
  `coverage` is the share of the enemies' time alive inside some tower's range (telemetry detail full, sampled).
- **marginal**: `efficiency` is threat eliminated added per point (seed by seed, with the verdict of with against
  without), `cost` the node's own point cost, `gainShare` the added threat over the threat without the step;
  `levelGold` and `levelXp` are what the level that brings the point costs (two levels for an element point), shown
  apart. Rows are grouped by tower (`group`).
- **search**: `front` lists builds no evaluated build dominates (every situation at least as good, one better beyond
  0.02); `dominates` counts the builds a row dominates. The front is a list of trade-offs, not a ranking; whether a
  build deserves attention is FINDINGS' judgement.

## In code

```ts
import { investKeystones, serialRunner } from './src/rpg/balance/bench/invest';
const r = await investKeystones({ elements: ['void'], probes: ['armour'], seeds: [1, 2, 3], quick: true }, serialRunner);
r.tables[0].rows.map((x) => [x.label, x.cells.gainIntended]);
```

`serialRunner` runs in this process (tests, the Balance Lab page); the command passes RUNNER's `runBatch`. The same
options and seeds give the same result hash.

## What it does not do

- It changes no game number and gives no advice about numbers.
- Cross-tower synergy (11.5) and support towers are SUPPORT's; whole games, the economy over waves and threat
  calibration are PROGRESS'; flags are FINDINGS'.
- It does not run every build: sampling and the search are described above; `--exhaustive=<gun>` runs every form and
  first lane of one gun whole.
- The runner's and the telemetry's own point counts include each tree's free root node (one more than the sheet's
  points spent); INVEST counts points by the level and by the nodes' own costs instead.

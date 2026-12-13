# The matrices: guns and elements against enemies and formations (MATRIX)

Owner: MATRIX (second wave). The build brief is `concept/docs/next/BALANCE_BUILD.md`; the owner's brief is
`concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md` (sections 3.1, 3.4, 5, 6.2, 8.1, 8.2, 8.4, 10.1 to 10.4, 13).

## What it gives

- **Scenario generators** (pure functions returning RUNNER's `BalanceScenario`): one tower against a stream of one
  archetype, towers against a formation (the game's thirteen and four hand-made ones), and the variations of section
  8.4 (lane shape and length, placement, spacing, density, speed; seeds when running).
- **Three benchmarks**, each a pure function that returns one `BenchmarkResult` (`src/rpg/balance/bench/types.ts`):
  - `matrix.tower-enemy`: every gun, plain and each of its three forms, at levels 1, 12, 20 and 40, against the 13
    archetypes (and the four offspring on request), graded beside the owner's table of guns against enemies;
  - `matrix.element-enemy`: the eight elements, root only and each branch with its keystone, on two carrier guns,
    against the archetypes: what the element adds and what it does (tactical contribution);
  - `matrix.formation`: the guns' forms and element rows against formations: targeting, density, overkill and
    triggered effects.
- **One command**, `bun scripts/balance.ts matrix <type>`, with filters, the quick and the full setting, writing to
  `balance/out/bench/<kind>/<id>.json`.

Code: `src/rpg/balance/bench/matrix/` (browser-safe: no files, no processes), the command
`src/rpg/balance/commands/matrix.ts`, the test `tests/balance_matrix.test.ts`.

Nothing here changes a game number, and nothing here says which number to change. Every column is marked
**measured** (out of runs of the game's fight), **derived** (computed by STATS from measured numbers), **target**
(the owner's table), **hypothesis** (the brief's tables, bands and words) or **game** (a number of the game's own
data or model as it stands: the sheet's DPS, a formation's spacing).

Every measured or derived figure is a cell with its spread over the seeds: `value` (the mean over seeds), `n` (seeds),
`low` and `high` (STATS' t interval, null with one seed) and `sd`; comparisons also carry STATS' `verdict`. The quick
setting runs one seed, so its cells have no interval; the full setting runs three.

## Commands

```
bun scripts/balance.ts matrix tower-enemy --quick
bun scripts/balance.ts matrix element-enemy --quick
bun scripts/balance.ts matrix formation --quick
bun scripts/balance.ts matrix tower-enemy --gun=railgun --level=20 --enemy=bulwark,swarm --seeds=5
bun scripts/balance.ts matrix element-enemy --quick --element=corrosion
bun scripts/balance.ts matrix formation --quick --formation=flood,dense-swarm,carriers
bun scripts/balance.ts matrix tower-enemy --plan          # how many runs, then stop
bun scripts/balance.ts matrix --help
```

A line of the owner-table of `matrix tower-enemy --quick` (measured grade / owner's grade, then the verdict):

```
| Railgun plain L20          | +/+ ok   | -/- ok    | ++/~ no | ++/++ ok | >++/++ ok | <-/~ no   | ...
```

and its counts and last lines:

```
all: 156 cells, 65 meet, 50 miss by one grade, 41 miss by two or more, 0 no verdict
2340 runs (0 from the cache) in 23 s with 2 job(s); benchmark eca4a7b1d93ce964
written: balance/out/bench/matrix.tower-enemy/quick.json (scenarios: balance/out/bench/matrix.tower-enemy/quick.scenarios.json)
```

Options (every type): `--quick`, `--seeds=N | a,b | a..b` (or `--seed=N`), `--config=<id>` (a configuration of
`balance/configs`), `--jobs=N` (default 2), `--out=file.json`, `--json` (print the benchmark instead of the tables),
`--plan`, `--fresh` (no cache), `--cache` (use the cache even above 5000 runs; a full matrix would otherwise fill the
disk with results), `--nice`. Filters: `--gun`, `--level`, `--kind=plain,form`, `--enemy` (archetypes or offspring),
`--offspring`, `--element`, `--variant=root,<branch>`, `--carrier=<build key>`, `--formation`, `--rows=forms,elements`.
Variations: `--lane=game,straight,short,bends,long`, `--density=1,4,16`, `--spacing=stream,packs`,
`--placement=best,half`, `--speed=1,1.5`, `--sizing=threat|health`.

Filtering by gun narrows the rows shown, not the comparison: the comparable builds of a grade (below) are always run.

Every run can be repeated alone. The command writes the plan's scenarios beside the benchmark
(`<id>.scenarios.json`), and each cell of the benchmark points (`repro`) at the command for its first run, for example
`bun scripts/balance.ts simulate balance/out/bench/matrix.tower-enemy/quick.scenarios.json#mx-te-railgun-...-bulwark-straight-d1 --seed=1`,
with the result hash to compare. The benchmark also holds those scenarios (`scenarios`).

## The settings

| type | setting | rows | columns | variations a cell | seeds | runs | time (2 jobs, nice -n 15, engine of 2026-12-13) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| tower-enemy | quick | levels 1 and 20: 7 plain, 21 forms | 13 archetypes | lanes straight, bends; densities 1, 4, 16 | 1 | 2730 | 40 s (seven guns, 13 December 2026, with an art bake on the same machine); six guns (2340 runs): 23 to 31 s on a quiet machine, 83 s with other agents' batches running |
| tower-enemy | full | levels 1, 12, 20, 40: 7 plain at each, 21 forms at 12, 20, 40 | 13 archetypes | lanes game, straight, short, bends, long; densities 1, 4, 16 | 3 | 53235 | 862 s (about 14 minutes; seven guns, 13 December 2026, with an art bake on the same machine); six guns (45630 runs): 699 s |
| element-enemy | quick | 2 carriers x (none, 8 elements x root and 3 branches) | 9 archetypes | lane straight; density 16 | 1 | 594 | 14 s |
| element-enemy | full | the same | 13 archetypes | lanes game, straight, bends; densities 16, 32 | 3 | 15444 | 1698 s (about 28 minutes) |
| formation | quick | 21 forms at level 20 | 17 formations | lane straight; densities 4, 16 | 1 | 714 | six guns (612 runs): 10 s |
| formation | full | 21 forms at 20 and 40; the Heavy Artillery with each element branch at 38 | 17 formations | lanes game, straight, bends; densities 4, 16 | 3 | 20502 | six guns (18666 runs): 445 s (about 7 minutes) |

## How the scenarios are made

- **The wave of a level**: the game's pace (`PACE` in `src/rpg/sim/rules.ts`: level 10 by wave 8, 20 by 25, 30 by 45,
  40 by 70) read backwards, so a level-20 tower meets the enemies of wave 25 (health, armour, speed by the fight).
- **The pressure**: one tower's share of a campaign wave at that wave, by the game's own numbers: the wave's threat
  budget over the towers the economy expects then (`budget(w) / expectedTowers(w)`), over the wave's duration. A
  **density** of 4 sends four times that in the same time.
- **A stream** of one archetype: `--sizing=threat` (default) gives every archetype the same threat (the game's threat
  costs, `src/rpg/data/waves` ARCHETYPES), so a stream of Juggernauts has fewer bodies than a stream of Swarm and both
  are the same amount of work by the game's price; `--sizing=health` gives every archetype the same health in Grunt
  health instead. Offspring spawned by hand carry no threat of their own, so they are always sized by health and
  counted in bodies. `--spacing=packs` sends packs of five side by side at the same average rate.
- **A formation**: its shape is the game's data (parts and their threat shares, group size, interval, order,
  `gapBefore`, synergy) laid out by the wave generator's own rule (packs fitted into its length times the wave's
  duration, the pauses filling the rest); its size is density times one tower's share, divided by its synergy as the
  generator buys. Wildcard parts are filled by this benchmark: the Column takes Swarm and Runners (as scripted wave
  9), the Invasion Runners, Bulwarks, Sentinels and Carriers. Hand-made: `dense-swarm` (Swarm in packs of 24 in a
  third of the time), `tanks-medics` (three Juggernauts to a Medic), `bulwarks-guardian` (four Bulwarks to a
  Guardian), `carriers` (Carriers alone). It is not the generator's own wave (no modifiers, tiers or wave
  multipliers): PROGRESS measures campaign waves.
- **The board**: `--lane` (RUNNER's lanes: the game's about 39 tiles with its scenery; straight 16, short 8, bends 29,
  long 55). `--placement=best` is the runner's tile that covers the most lane; `half` is the free tile whose coverage
  is nearest half of that. `--speed=1.5` gives every enemy one and a half times the speed the fight gives it (read
  from a throwaway fight, not computed).
- **The gate is held** (RUNNER's `stop.defeat: false`), so every body either dies or reaches the gate, and the run
  stops when none is left (or 240 seconds after the last spawn).
- **Single-target columns** (Juggernaut, Guardian): bodies at least 1.5 tiles apart (the stream stretched to at most
  three times the wave's duration, its count cut to what fits), so a single-target gun meets them one or two at a
  time and the column is not a dense crowd in disguise.
- **Offspring**: a parent's threat includes its young (ENGINE's accounting: introduced = eliminated + escaped +
  remaining, checked at 0 in every run of the Splitter, Carrier and Broodmother streams); the run goes on until every
  body, young included, has died or reached the gate, so young that escape count against the tower that killed their
  parent, and young never laid count as eliminated by the tower that killed the mother.
- **The builds**: plain is the gun with its points spread evenly over its four lanes after the root
  (`plainKey`, for example `railgun/ranks/root+speed@5+power@5+reach@5+spread@4` at level 20). A form spends every
  point with its lanes written into the key by the form's purpose (`formKey`; its keystone's `best`): crowd forms
  `speed+spread+power+reach`, armour and boss forms `power+speed+reach+spread` (the bots' default takes Spread early
  for the boss forms, and first for the Focused Laser). No second weapon in the tower matrix and no element (that is
  what element-enemy is for). The element carriers are written the same way.

## How to read a cell

**The removal rate** (`rate`, derived; the graded figure): threat the tower eliminated (its kills, and the young
never laid because it killed the mother) per second it had a target (firing or charging), over the seed's runs. It
keeps separating builds where the share below reaches 1 for most of them. For each seed the figure over the cell's
variations; then the mean over the seeds, with a t interval when there are two seeds or more (STATS `tInterval`). The
seed is the unit of noise; the variations are a fixed panel inside it, so a gun is never judged on one lane.

**The share of threat eliminated** (`share`, derived, ungraded): threat eliminated over threat introduced. It reaches
1 when a build clears the stream; the table `saturation` counts the cells where the build and its column's median both
sit at 1 (the ceiling) or at 0 (the floor). In the quick setting, 42 of the 234 level-20 form cells sit at the
ceiling.

**The other figures of section 10** (in the `cells` table of the benchmark): effective damage and overkill
(measured, mean per run; telemetry `damage.effective`, `damage.overkill`), damage efficiency (derived, STATS
`damageEfficiency` over the summed runs: health and shield removed over raw damage attempted), bodies and threat
escaped (measured), time to clear (measured, over the runs in which every body was eliminated, with how many),
the sheet's DPS (the game's theoretical figure read from the fight) beside the effective DPS (measured).

**Relative effectiveness** (derived): the cell's removal rate over the median rate of the **comparable builds** in the same
column (STATS `relativeEffectiveness`). Comparable means:

- tower-enemy: the same level and the same kind (the seven plain guns together, the 21 forms together), all
  guns, the build itself among them;
- element-enemy: the same carrier and the same kind (the eight root rows together, the 24 branch rows together); the
  carrier without an element is its own reference;
- formation: the forms of the same level together; the element rows of the carrier together.

A level-20 form is never compared with a level-1 gun, nor a form with a plain gun: their investment differs. Inside a
group the investment is the same in gold and level, and the same in points for forms (every form spends all of them).

**The grade** (derived from a hypothesis): the band of the relative effectiveness in the brief's bands
(`BRIEF_BANDS` of `src/rpg/balance/targets`): `++` 130 to 180%, `+` 90 to 130%, `~` 65 to 90%, `-` 30 to 65%; beyond
them `>++` (180% and more) and `<-` (under 30%). In the neutral column (the Grunt, and the Assault formation) the
brief's "potential concern above 200%" is noted.

**The owner-table** (table `owner-table`): the owner's table grades the guns by their natural mechanics, so it is
judged on the seven guns only, 13 archetypes by 7 guns, at the representative levels 20 and 40 (the quick setting: 20),
in two blocks per level: the plain guns (each against the median of the seven plain guns), and each gun at its best
form for that enemy (the form with the highest removal rate; against the median of the seven guns' best forms).
Plasma has its own column (the owner's section 6.1; back since the owner's decision of 13 December 2026 to add the
gun, CONFIG.md "Targets"). Adding a seventh gun moves every median: a grade of the six guns measured before
13 December 2026 was relative to six, one measured after to seven.
**The target** (TARGET): the owner's grade (`gunTable()`). **meets** (derived): the middle grades exactly, the end
grades with what lies beyond them (`++` is met at 130% and above, `-` under 65%). Arc and Beam share the owner's
"Arc / Beam" column: a cell of either meets it when the better of the two does (printed `ok*` when met through the
other gun). The table `verdicts` counts, per block, the cells that meet, miss by one grade, miss by two or more
(`>++` counts as `++`, `<-` as `-`), and have no verdict. Every other table (`grades`: how each build shifts its gun's
profile, `cells`: every figure) shows the target and the brief's grade (section 13, HYPOTHESIS, for Swarm, Runner,
Juggernaut as tank, Bulwark as armour, Sentinel as shield) for reference only, with `meets` left empty: the brief
says forms may change these relationships.

**No ratio, no verdict.** When the median rate of the comparables is at or below 0.01 threat a second, STATS refuses
the ratio ("no ratio: the reference 0 is at or below 0.01"): the cell shows `n/r`, no grade and no verdict, and
the reason in its note. A cell whose interval reaches bands that meet and bands that miss has no verdict either.
Nothing is ever Infinity or NaN.

**Element cells** add: the share and the effective damage the element adds against the carrier alone, paired over
seeds (STATS `comparePaired`; with fewer than three seeds the verdict is "too few samples"), the element's own damage,
and its tactical figures from the telemetry's element section (status enemy-seconds, freezes, pulled tiles, armour
removed, extra damage through vulnerability, healing prevented, spreads, explosions, chains) and the tiles of walking
the enemies lost beside the carrier alone. The carriers are the Gatling (`gunner/spec/rapid`: many small hits on one
target) and the Heavy Artillery (`cannon/spec/heavy`: hits on every enemy in a blast), the two ways an element is
applied, and the carriers of the game's older element report. The level is 38: 13 element points, exactly one whole
branch with its keystone. "Expected" columns are the archetypes the element's picker text names (the data's
`counters`, read as archetypes here) and the brief's words: claims, never targets with a grade.

**Formation cells** add: target switches, grouping (other enemies within one tile, sampled at full detail), the area
and chain shares of the damage, the overkill share, and the element's spreads, explosions and chains (`triggers`).
Each formation column says its spacing (`spacing` in the cells table and in the grade column's description):
`dense` (the hand-made `dense-swarm`, packed tighter than the game spaces Swarm), `realistic` (the game's thirteen,
laid out by its wave generator's rule) or `hand-made` (the other three, neither). The table `spacing` gives each row
its best relative effectiveness in a dense column (key `dense`) beside its best in a realistic one (key
`realistic`), for FINDINGS' rule on builds strong only in unrealistic formations.

**The lasting share** (`lastingShare`, derived, in tower-enemy, element-enemy and formation): damage over time
(causes `dot` and `link`, the elements' `dot`) plus zone damage (cause `zone`, the elements' `zone`) over the tower's
effective damage, from the telemetry's damage by cause, per seed over its runs.

## In code

```ts
import { planTowerEnemy, assembleTowerEnemy, runPlan, towerEnemyText } from './src/rpg/balance/bench/matrix';
const plan = planTowerEnemy({ levels: [20], kinds: ['plain'], enemies: ['swarm', 'bulwark'], lanes: ['straight'], densities: [4], seeds: [1] });
const bench = assembleTowerEnemy(plan, runPlan(plan));      // 12 runs in this process (runScenario)
console.log(towerEnemyText(bench));
```

`towerEnemyMatrix(options)`, `elementEnemyMatrix(options)` and `formationMatrix(options)` do plan, run and assembly in
one call (in this process; the Balance Lab page can call them). The command runs the same plan through RUNNER's
`runBatch` and passes each result through `sampleOf`, which keeps a small extract (a full matrix never holds its
results). Generators on their own: `streamScenario`, `formationScenario`, `formationBodies`, `variations`,
`waveForLevel`, `towerShare`, `streamCount`, `plainKey`, `formKeys`, `placementTile`, `fightSpeed`.

## What the matrices cannot tell

- They measure one tower alone. What towers add to each other (a Frost beside a Cannon) is SUPPORT's; whole waves
  and games are PROGRESS's.
- A relative effectiveness is relative to the other guns of the same level and kind in that column: a column in
  which every gun is strong (or weak) gives `+` to its median gun. A grade is not an absolute strength.
- The removal rate counts the seconds a tower had a target: a tower of long range has its target longer before it
  dies, so for the same kills its rate is lower. It measures how fast a tower removes threat while engaged, not how
  far out it engages.
- The share of threat eliminated saturates where most builds clear the stream (the `saturation` table); heavier
  densities (`--density=2,8,32`) make it saturate less and cost about twice the time.
- The pressure follows the game's own wave budget, threat costs and pace; with other numbers the matrices would be
  other matrices. Hand-made enemies pay 1 gold and no wave's experience, so nothing here measures the economy.
- Bosses, modifiers and tiers are left out; offspring are columns only on request (`--offspring`).
- The bands and the brief's tables are hypotheses. A form far above its column in its intended scenario is not by
  itself a problem (section 13): deciding what deserves attention is FINDINGS'.
- No multiple-comparison correction: with hundreds of cells, a few "clear" paired verdicts on equal rows are luck
  (STATS.md). Repeat a striking cell on fresh seeds before reporting it.

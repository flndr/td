# PROGRESS: whole waves, whole games, threat and the economy

Owner: PROGRESS. Code: `src/rpg/balance/progress/` (browser-safe), the commands `progress-waves`, `progress-game`,
`progress-threat`, `progress-economy` (`src/rpg/balance/commands/progress-*.ts`, with `_progress.ts` and
`_progress-play.ts` beside them), the test `tests/balance_progress.test.ts`. The owner's brief: sections 6.2 (wave and
full-game benchmarks), 10.4, 10.6, 12, 15, 16 and 17.

Everything here **measures**. No benchmark changes a number of the game or says which number should change. Every
column is marked **measured** (out of runs of the game's fight), **derived** (computed from measured numbers),
**game** (a number of the game's own data as it stands: a threat cost, a wave's gold, a price), **target** (a design
target) or **hypothesis** (the owner's brief); the printed tables show it as `[M]`, `[D]`, `[G]`, `[T]`, `[H]`.
A cell from more than one run carries `n`, `low`, `high` and `sd`: for a mean, `low` and `high` are STATS' 95% t
interval; for a median, a lowest or a highest, the range of the sample; for a paired difference, the interval of the
difference. Every run goes through RUNNER's `runScenario` / `runBatch` (the one combat
engine, the cache, the hashes); every mean, interval and verdict is STATS'.

## What it gives

| benchmark | what it answers | kind of result |
| --- | --- | --- |
| `progress-waves` | How hard is each campaign wave for the investment a player has by then; where are the steps between neighbouring waves; how much do placement, targeting and the element choice move the result (15.3) | `progress.waves` |
| `progress-game` | How far each policy gets over several seeds, its first leak, the gate over the waves, towers and levels over the waves, gold earned, spent and never spent, experience over the towers, paired comparisons between policies; where in the 100 waves the game comes closest to being lost | `progress.game` |
| `progress-threat` | What each archetype, each modifier on a Grunt, each tier and each formation really costs a portfolio of defences, in Grunts, beside the game's threat cost and the brief's table; formations against the sum of their parts; offspring inside their parent's threat (12) | `progress.threat` |
| `progress-economy` | Gold and experience over the waves per policy, when each unlock was reached and when its level was affordable, surplus and shortage, reward inflation, experience spread, a further tower against training (16) | `progress.economy` |

Each returns one `BenchmarkResult` (`src/rpg/balance/bench/types.ts`) and writes it to
`balance/out/bench/<kind>/<id>.json`; the id says quick or full, the configuration and the sizes.

## Quick start

```
bun scripts/balance.ts progress-game --quick        # 2 policies, seed 1, the whole campaign (about 10 s)
bun scripts/balance.ts progress-waves --quick       # 8 waves, 2 policies, seed 1, every variant (about 5 s with the games cached)
bun scripts/balance.ts progress-economy --quick     # the same games, buy-or-train on waves 20 and 40 (a few seconds)
bun scripts/balance.ts progress-threat --quick      # 24 kinds and 2 formations on 2 defences (about 30 s)
nice -n 15 bun scripts/balance.ts progress-game --jobs=2      # the full setting (times below)
```

Every command takes `--seeds=N | a,b | a..b`, `--seed`, `--policies=a,b` (not threat), `--config=<id>`, `--jobs`
(default 2), `--out=file.json`, `--json`, `--rows=N` (print at most N rows; the file has them all), `--fresh` (no
caches), `--nice`, and `--quick`; `--help` prints the rest. Real lines of output (quick, seed 1, production):

```
progress-game:    2 of 2 cleared every wave. The lowest gate seen in any game: 78.7 (generalist, seed 1, when wave 74 was sent).
progress-waves:   7 of the 8 waves were held by every board with no enemy escaping. The most gate lost (mean over the boards): wave 40 (boss, aegis) 15.2.
progress-economy: Most gold never spent: the generalist policy, 1196 on average at the end. The first form came at wave 9 at the earliest; the first element keystone at wave 82.
progress-threat:  Against the game's own figure, the measured cost is highest for the Revenant (1.94 times) and lowest for the Medic (0.47 times).
```

In a table, a paired difference carries STATS' verdict: `(+)` clearly higher, `(-)` clearly lower, `(=)` no clear
difference, `(?)` too few samples (fewer than three pairs). `*` marks a cell with a note in the file (a bound, a
missing run).

## Recorded games and saved boards

`progress-game`, `progress-waves` and `progress-economy` share one recorded game per policy, seed and configuration:
a `game` scenario (`progress-game-<policy>-100`: the policy plays campaign waves 1 to 100 from the starting gold
under the game's rules) run by `runScenario` with an **observer** that only reads the fight between ticks. When a
wave is sent the observer notes the gate, gold in hand, gold earned, the price of one more tower, the towers, their
levels and the gold put into them, and the whole **board**: every tower's tile, level, targeting, ranks, second
weapon and element. The record and the run's result (whose hash the test proves equal to the same game without the
observer) are cached in `balance/out/progress/games/` under a hash of PROGRESS's revision, the engine, the
configuration, the policy, the seed and the last wave. Missing games are played in parallel worker processes
(`_progress-play.ts`, `--jobs` at a time).

A saved board is put back as build keys (`src/rpg/balance/progress/board.ts`): each tower becomes a `ranks` key of
RUNNER's syntax whose items are its own ranks in an order the game's model accepts (found with the model's `buy`,
`pickSecondary` and `pickElement`, never with rules of ours), with its element and targeting, on its own tile, at
its own level. The test proves that the board placed again holds the same tiles, levels, ranks, second weapons,
elements and targeting as the one in the game.

## progress-waves: how a wave is measured, and what "difficulty" means here

For each chosen wave and each policy and seed: the board the policy had when it sent that wave **in its own game on
that seed** is placed on a fresh fight (towers at their levels; the gold they cost is the policy's own, reported as
"investment"), the campaign is moved to that wave (`setWave`) and the wave is sent **alone**, from a full gate that
is held at full (`stop.defeat: false`) so that every leak is counted whole. One run per board, wave and seed.

"Difficulty" is not one number. For a wave against a board the benchmark reports:

- **threat eliminated**: the share of the threat introduced that was killed (ENGINE's threat accounting: every enemy
  carries the threat it was bought for, offspring inside their parent);
- **escaped** bodies and **gate lost** (the game's own leak damage);
- **lane walked**: how far along the lane an enemy got before it died or escaped, the mean share of the lane's 39
  tiles per body (ENGINE's per enemy kind averages, weighted by bodies). When every board kills everything, this
  still shows how close the enemies came;
- the **reward** (gold the wave paid) and the **investment** (gold the policy had put into the board).

A wave is harder than another for these boards when less of its threat is eliminated, more gate is lost or its
enemies walk further. The curve table gives every figure per wave as the mean over the boards (policies x seeds)
with its interval, the lowest share and the most gate any board lost, and two **steps**: the change of lane walked
and of gate lost from the previous measured wave. The by-policy table splits gate lost and lane walked by policy;
the by-kind table groups the waves by the brief's seven kinds.

**The wave's kind** is read from the game (`campaignWave(n).kind`: normal, debut, combine, modifier, tier, boss,
breather) and mapped to the brief's seven kinds (15.2) by this rule (`progress/kinds.ts`):

| brief | rule |
| --- | --- |
| boss | the game's `boss` (the Harvester on 10, 30, 50, 70, 90; a boss of its own on 20, 40, 60, 80, 100) |
| newcomer | `debut` (an archetype's first wave) or `modifier` (a modifier's first wave) |
| elite | `tier` (a tier's first wave) or an Invasion (every body Enhanced or better) |
| recovery | `breather` (the wave after a boss) |
| mixed | `combine`, or any other wave with three archetypes or more |
| pressure | a remaining wave whose threat per second of spawning is in the top quarter of the remaining waves of its block of ten (the game has no pressure kind; this is PROGRESS's rule) |
| normal | the rest |

**Sensitivities (15.3)**: each board is also run as a variant, and the table gives the paired difference (variant
minus the board as built) over the boards and seeds of that wave, with STATS' verdict:

| variant | what changes |
| --- | --- |
| `placement` | the same towers, each on the tile of the next one built (the tiles shifted round by one place) |
| `target-first`, `target-strong` | every tower on First, or on Strongest |
| `no-element` | no tower carries an element (its element points unspent) |
| `other-element` | each element replaced by the next in the game's list (fire, frost, poison, corrosion, electricity, gravity, radiation, void), its points spent by the bots' order |

A board without elements has no element variants, a board of one tower no placement variant. In the full setting the
variants run on every fifth wave (`--every`).

## progress-game

Per policy over the seeds: games won, wave reached, the first leak (the first wave whose enemies took gate; median
and earliest; 101 means none), the lowest gate seen at any wave's sending or at the end and when, the end gate,
enemies leaked, towers and mean level at the end, gold earned, spent on towers and on training, gold never spent,
and the share of all experience held by the most experienced tower. Then: the waves that took the most gate over
every game ("where the game comes closest to being lost"); the gate over all waves per policy (the lowest over the
seeds when the wave was sent, and what the wave's own enemies took); towers, mean level and gold put in every ten
waves; and each policy against a baseline policy (`reference` when it is measured, `--baseline` to choose) paired
by seed: end gate, lowest gate, first leak, gold earned, gold unspent.

## progress-threat: how threat is calibrated

For one enemy kind on one defence and seed, the **capacity** is the largest number of bodies the defence stops with
nothing reaching the gate, when they spawn evenly over a fixed window (20 s) on the game's lane at one wave's scale
(wave 100) against three towers at one level (14). It is found by doubling from 32 (or halving), then bisection
until the bracket is within the tolerance (quick 15%, full 5%; at least one body), up to 400 bodies. The
**measured threat** of one body is then the Grunt's capacity over the kind's on the same defence and seed: how many
Grunts one of them costs that defence. Each defence's figure is the median over the seeds; the table's
"measured" is the median over the portfolio, with the lowest, the highest and their ratio (the spread: an enemy
whose cost depends wildly on the defence shows a wide spread); the measured cell's `low` and `high` are the lowest and highest defence.

The portfolio (12.2), three towers each:

| id | defence |
| --- | --- |
| general | Gatling, Heavy Artillery, Hypervelocity |
| rapid | three Gatlings (high frequency) |
| area | two Cluster Cannons and a Swarm Launcher, on Crowd |
| single | two Mass Drivers and a Focused Beam (heavy single target) |
| armour | Corrosion Mass Driver, Autocannon, Corrosion Cruise Missile, on Armoured |
| shield | two Chain Lightning Arcs and a Focused Beam, on Shielded |
| control | Frost Gatling, Gravity Chain Lightning, Cluster Cannon |
| elements | Fire Cluster Cannon, Poison Swarm Launcher, Electricity Chain Lightning |

The three columns side by side, never merged: **game** (the game's own data: the threat the wave generator spends on one,
`unitThreat`, so a modifier's and a tier's threat are included), **brief** (hypothesis: the table of 12.1;
modifiers, tiers and formations have none there), **measured**. Kinds: the 13 archetypes, a Grunt with each of the 8
modifiers, a Grunt of each tier without modifiers.

**Formations (12.3)**: each formation of the game with named parts (Blitz, Siege, Energy Assault, Infestation,
Breakthrough, Convoy, Brood, Phalanx, Ghost Wave) is spawned with its archetypes in the game's threat shares,
interleaved evenly over the window, and measured the same way per unit of game threat. Beside it: the sum of its
parts (each part's measured threat over its game threat, weighted by the shares, same defence and seed), the ratio
measured over parts (above 1: more dangerous together than apart), and the game's own synergy factor.

**Offspring (12.4)**: from the calibration runs a defence held, offspring released per parent against the most the
data allows, offspring speed beside the parent's, the threat the telemetry counted against what the parents were
bought for (offspring bring none of their own) and the accounting's imbalance; and each spawner's first campaign
wave (22 Splitter, 28 Carrier, 39 Broodmother, 66 Volatile) against the general defence at level 40: gold paid and
threat counted beside the wave's own.

Every calibration run is written as a scenario to `balance/out/bench/progress.threat/<id>.scenarios.json`, and each
`repro` line of the result repeats one: `bun scripts/balance.ts simulate <that file>#<scenario id> --seed=N`.

## progress-economy

From the same recorded games: gold earned, gold in hand and the price of one more tower every five waves; the first
wave a second weapon, a form, an element, an element keystone, a synergy, level 30 and level 40 were reached
(ENGINE's unlock times), beside the earliest wave at which the policy's measured income (with the starting gold)
would have paid for one tower trained to the level the game asks (8, 12, 14, 20) at the game's own prices
(`trainRate`, `xpBetween`); how often a policy held less gold than one more tower costs when a wave was sent, how
much it held and how much it never spent; reward inflation per block of ten waves (the wave's gold and threat in the
game's data, the kill gold measured and its gold per threat eliminated, the game's training price, the measured
price of one more tower); and the spread of experience over the towers at the end (top tower, top quarter, Gini).

**A further tower against training (16.1)**: on chosen waves (quick 20 and 40; full every tenth to 90), each
policy's board at that wave is run on that wave and the four after it from a full gate held at full, four ways with
the same gold, the price of one more tower on that board: the board as it was; one further plain tower of the weapon
the policy placed last, on the best free tile; that gold into training the lowest tower one level at a time; that
gold into the highest tower. A trained tower's new points follow PROGRESS's rule (the next ranks of what it owns,
most ranks first, then any node of its trees the model sells). The table gives paired differences of gate lost,
lane walked and threat eliminated. Where the gold buys no level of the highest tower, that column is empty.

## In code (the Balance Lab can call the same)

```ts
import { progressWaves, progressGame, progressThreat, progressEconomy, playRecorded } from './src/rpg/balance/progress';
const serial = async (jobs) => jobs.map((j) => runScenario(j.scenario, { seed: j.seed, config: j.config }));
const games = async (policy, seed, toWave) => playRecorded(policy, seed, toWave, { boardsFor: 'all' });
const r = await progressWaves({ seeds: [1], config: null, configRef: { id: 'production', hash: '' }, engine: '', command: '', quick: true,
  waves: [10, 20], policies: ['heavy'], variants: ['target-first'] }, games, serial);
```

Each benchmark is an async function of its options, a `GamePlayer` (recorded games) and a `JobRunner` (a list of
jobs to results in the same order); the commands pass `runBatch` and the cached worker games.

## Time on this machine (4 shared cores, `nice -n 15`, 2 jobs)

| command | quick | full setting |
| --- | --- | --- |
| progress-game | about 10 s (2 games) | 502 s (8 policies x seeds 1 to 5: 40 games, 38 of them played, 2 jobs) |
| progress-waves | about 5 s once the games are cached | 340 s with the games cached (100 waves x 8 policies x seeds 1 to 3: 2400 wave runs and 2266 variant runs) |
| progress-economy | a few seconds once the games are cached | 168 s with the games cached (40 games, 9 buy waves: 1044 runs) |
| progress-threat | about 30 s | 162 s (24 kinds, 9 formations, 8 defences, seeds 1 to 3: 5085 calibration runs) |

## What it does not do

- It never changes a game number and never advises one; whether a figure deserves attention is FINDINGS' job.
- **Policies are not people.** A board, a gold curve or a first leak shows what one scripted rule of play does on
  this seed. None of them searches for a better build or reacts to a wave's composition.
- A wave measured alone starts from a full gate with no enemies of the previous wave on the lane; in the policy's
  own game both can differ. The gate over the waves in `progress-game` is the game's own.
- Threat calibration uses one setting (one wave's scale, one tower level, one window, one lane); a cost can differ
  elsewhere. A capacity found by bisection has the bracket's resolution; a figure marked as a bound is one. A
  formation's lead and escort orders are not reproduced (its parts are interleaved).
- Tiers are measured without the modifiers they always carry in the campaign.
- The economy's "affordable" waves ignore the experience towers gain by fighting; the buy-or-train comparison holds
  gold equal, not coverage, and a bought tower starts at level 1.

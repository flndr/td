# Scenarios, running them, the command line

Owner: RUNNER. The build brief is `concept/docs/next/BALANCE_BUILD.md`; the owner's brief is
`concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md` (sections 6, 7, 8.4, 20 and 24).

## What it gives

- **Scenarios**: one fully described situation (board, towers, enemies or campaign waves, seed, when to stop) as a
  JSON object, stored one per file (or a list in a file) under `balance/scenarios/`. Unknown fields and impossible
  values are refused with the path and the reason.
- **runScenario**: a scenario run once on the game's own fight (`createTestFight`), with one seed and one
  configuration, as fast as the machine goes (one fixed tick after another, no waiting). Every tower is placed and
  built with the game's commands; a full game is played by a POLICIES player with the player's commands only.
  Nothing re-implements a rule.
- **Results**: plain JSON with a schema version, the hashes of the scenario, the configuration, the engine and the
  end state, the outcome, the towers, and ENGINE's telemetry. The same scenario, configuration, seed and settings
  give the same result, bit for bit.
- **Batches**: scenarios by seeds by configurations in parallel worker processes, results in a fixed order equal to
  a serial run, through a cache that any change of `src/rpg/{sim,data,model}` invalidates.
- **Equivalence with the game**: a recorder of a fight's commands with their ticks, and a replayer. A game played
  through `frame()` with a phone's irregular frames replays with `step()` to the same state.
- **The command line**: `bun scripts/balance.ts` (or `bun run balance`) and the commands `simulate`, `run`,
  `replay`; shared helpers for every other command.

Every number a command prints is **measured** (a simulation result), never a target or a hypothesis.

## Quick start

```
bun scripts/balance.ts                                  # every command with its summary
bun scripts/balance.ts run examples --list              # the stored example scenarios
bun scripts/balance.ts simulate gunner-vs-grunt         # one scenario
bun scripts/balance.ts simulate cannon-vs-swarm --seeds=3 --json
bun scripts/balance.ts run examples --seeds=2 --jobs=2  # a group, in parallel
bun scripts/balance.ts replay balance/out/session.json  # a recorded session
```

`simulate gunner-vs-grunt` prints (measured):

```
gunner-vs-grunt (micro), seed 1, config production: stopped by cleared after 9.35 s (561 ticks)
  enemies: 1 in (0 offspring), 1 killed, 0 escaped, 0 left; threat 1 in, 1 killed, 0 escaped, 0 left
  waves cleared 0; gate 100 (lost 0); gold 250 at the start, 1 earned; damage 1134
  state eb0fb8436f528327, result 6d0790283e4327ab, scenario 89ff12fd4901d66f, config c5697a98322bee1c, engine ...
| tower | key         | level | at  | targeting | dealt | dps | sheet dps | kills | gold | points | top sources |
```

## The stored examples (balance/scenarios/examples)

| id | mode | what it shows |
| --- | --- | --- |
| gunner-vs-grunt | micro | one unspecialised Gunner against one Grunt |
| railgun-vs-bulwark | micro | a Hypervelocity Railgun at level 20 against a Bulwark of wave 25 |
| frost-vs-runners | micro | a Gatling with Frost against eight Runners |
| electricity-vs-sentinel | micro | a Chain Lightning Arc with Electricity against a Sentinel |
| cannon-vs-swarm | formation | a Heavy Cannon against three dense Swarm packs |
| railguns-vs-juggernauts | formation | two Mass Driver Railguns against six Juggernauts |
| poison-vs-carriers | formation | a Cruise Missile with Poison against a Carrier formation (Drones on death) |
| plasma-vs-sentinels | micro | a Plasma at level 20 with no form (its points over the four lanes) against six Sentinels two seconds apart: shields at x2.5, a broken shield kept down |
| plasma-field-vs-phantoms | formation | a Plasma Field at level 20 against twelve Phantoms: fields on the lane keep hurting a Phantom while it hides |
| invest-gunners-wide, invest-gunner-tall | invest | 1500 gold spent on four towers, or on one trained tower |
| wave-15-vs-defence | wave | campaign wave 15 against four towers at level 15 |
| game-generalist-short | game | waves 1 to 10 played by the generalist policy from the starting gold |
| late-swarm-stress | stress | 400 late Swarm in four floods against eight level-40 towers |

## Writing a scenario

A scenario is a JSON object. Only `id`, `description` and `mode` are required, plus what the mode needs: towers
and enemies (or campaign waves) for every mode but `game`, which needs a `policy` and waves.

```json
{
  "id": "frost-vs-runners",
  "description": "Micro: a Gatling Gunner with Frost at level 20 against eight Runners of wave 25, half a second apart.",
  "mode": "micro",
  "tags": ["examples", "micro", "elements"],
  "wave": 25,
  "towers": [{ "build": "gunner/spec/rapid/el:frost", "level": 20 }],
  "enemies": [{ "enemy": "runner", "count": 8, "every": 0.5 }],
  "stop": { "time": 60 }
}
```

### Every field

| field | meaning | default |
| --- | --- | --- |
| `schema` | the format's version (1); anything else is refused | 1 |
| `id` | unique id: lower-case letters, digits and `-` | required |
| `description` | one sentence: what it shows | required |
| `mode` | `micro`, `formation`, `invest`, `wave`, `game` or `stress` (below) | required |
| `tags` | groups for `balance run <tag>` | none |
| `config` | a configuration id of `balance/configs/` | `production` |
| `seed` | the fight's seed (a command's `--seed` overrides it) | 1 |
| `board.lane` | `game`, `straight`, `short`, `bends` or `long` (below) | `game` |
| `board.waypoints` | or the lane's corners as tile centres `[column, row]`, at least two | none |
| `towers[]` | the defence, placed in this order | none |
| `enemies[]` | hand-made groups, on their own clock from the start | none |
| `wave` | the wave the hand-made enemies take their health, armour and speed from | 1 |
| `waves.from`, `waves.to` | campaign waves, sent by the game's own schedule (the first called at once); the fight starts at `from` with the engine's `setWave`, and its `lastWave` option keeps the timer from sending anything after `to` | none |
| `waves.callEarly` | call the next wave as soon as the lane is empty | false |
| `gold` | starting gold | the game's `START_GOLD` |
| `policy` | who plays a game: a POLICIES id (`generalist`, `specialist`, `swarm`, `heavy`, `control`, `synergy`, `economy`, `reference`) or `script:<id>` of `balance/policies/` | game mode only |
| `difficulty` | campaign waves' enemy health times this (the fight's own option). It does nothing to hand-made enemies, whose health comes from their `wave` and `hp` (the test spawn), so a scenario with hand-made enemies and no campaign waves is refused if it sets it | 1 |
| `stop.time` | seconds of fight time | 60 (micro, formation, invest), 120 (stress), none (wave, game) |
| `stop.waves` | stop once this many waves are cleared | all of `waves` |
| `stop.defeat` | the run ends when the gate falls; `false` runs the fight with the engine's `noDefeat` option: the gate cannot end the run (it stays at 0 at worst), and every leak still costs its whole gate value in the statistics, the events, the telemetry and `outcome.gate.lost` | true |
| `stop.cleared` | stop as soon as every hand-made enemy has spawned and none is left (and the waves are done) | true |

Every run also stops at a hard cap of two hours of fight time (`RunOptions.maxTicks`).

**A tower** (`towers[]`):

| field | meaning | default |
| --- | --- | --- |
| `build` | a build key (below) | required |
| `level` | 1 to 40, set with the test control, then the key's points spent by the game's rules | 1 |
| `at` | the tile `[column, row]` | the free tile that covers the most lane for the weapon's range |
| `targeting` | one of the nine modes (`first`, `last`, `strong`, `weak`, `fast`, `support`, `shielded`, `armoured`, `thickest`) | the key's `t:`, else the weapon's default |
| `mute` | `element` and/or mechanic ids switched off on this tower without changing its build, sheet, cost or plain attack (ENGINE's muting) | none |
| `pay` | pay the price (and training) from the scenario's gold; otherwise the runner adds the gold first | false |
| `train` | reach the level by training bought with gold, instead of the test control | false |

The investment of each tower is reported apart, never merged: gold (price and training; training is the game's
own price for those levels at the scenario's wave when the level was set free), weapon points and element points
(what the game charges: a tree's free root costs nothing, so they equal the tower sheet's `pointsSpent` and
`element.pointsSpent`), level, and its pad.

**A group of enemies** (`enemies[]`):

| field | meaning | default |
| --- | --- | --- |
| `enemy` | an enemy id: an archetype (`grunt`, `swarm`, `runner`, `juggernaut`, `bulwark`, `sentinel`, `revenant`, `phantom`, `splitter`, `carrier`, `broodmother`, `medic`, `guardian`), an offspring, or a boss (`harvester` ...) | required |
| `count` | how many | 1 |
| `tier`, `modifiers` | `normal`, `enhanced`, `elite`, `champion`; modifiers the game allows on that enemy | normal, none |
| `at`, `every` | seconds after the start of the first, and between two | 0, 1 |
| `repeat`, `period` | the whole group again, this many times, this many seconds apart | 1, count x every |
| `wave` | its wave scale | the scenario's `wave` |
| `d`, `off`, `spread` | tiles along the lane, sideways offset, or a sideways spread (offsets cycle over five slots) | 0, 0, none |
| `hp`, `shield`, `armour`, `speed` | absolute numbers instead of the data's (damage units; speed in tiles a second, 0 stands still) | the enemy's own data |
| `noAbilities` | switch its abilities off | false |

### Build keys

A tower's build is written as a key, the same everywhere in the framework (`src/rpg/balance/scenario/build.ts`;
the old `scripts/rpg-balance.ts` reads its keys from there):

| key | meaning |
| --- | --- |
| `gunner/base` | the plain tower, no point spent (the reference Gunner) |
| `cannon/spec/heavy` | a form (a PATHS id or its keystone's slug), lanes by the form, no second weapon |
| `gunner/spec/rapid/speed+spread` | the same with the lanes to push first |
| `gunner/hyb/arc/thunderstorm` | a second weapon and one of its pairing's synergies (slug or index) |
| `railgun/ranks/speed@9+hypervelocity+reach@3` | explicit ranks, bought in this order (`2nd:<weapon>` takes the second weapon; a name is looked up in the weapon's tree, then the pairing's, then the element's) |
| `.../el:poison:toxic-wasteland` | an element at level 14 with the form, its branches in this order (`el:poison:root`: the root only) |
| `.../t:strong` | the targeting mode |

Placing follows the game's rules: the level, then the points with the game's own `buy`, `pickSecondary`,
`respec` and `pickElement`, which refuse what the level does not allow (a second weapon from 8, a form from 12,
an element from 14). A `ranks` key stops with the game's reason at the first refusal.

### Lanes

`game` is the game's board and lane (about 39 tiles, with its scenery). The others are custom lanes on the same
10 x 14 board without scenery: `straight` (about 16 tiles), `short` (about 8), `bends` (a zigzag, about 29) and
`long` (a serpentine, about 55). Campaign waves run on the game's lane only (their schedule is made for it).

### Modes

The mode says what a scenario is for and sets the default stop time; every mode runs the same fight.

- `micro`: single towers against a few hand-made enemies (individual mechanics, numerical anomalies).
- `formation`: towers against groups (targeting, density, overkill, triggered effects).
- `invest`: alternative defences under the same budget (`pay`, `train`; compare the towers' investment).
- `wave`: campaign waves (or hand-made groups) against a set defence. A later wave is reached with the engine's
  `setWave` (no waves before it are played).
- `game`: a full session played by a policy from the starting gold, under the game's rules; the policy calls the
  first wave and decides every half second; `callWave` is refused after the scenario's last wave.
- `stress`: extreme populations; `perf` in the result and the telemetry's performance section.

## Running scenarios

```
bun scripts/balance.ts simulate <id | file.json | file.json#id> [--seed=N] [--seeds=5 | 1,4 | 1..20]
     [--config=id[,id]] [--detail=off|totals|full] [--json] [--out=file.json] [--jobs=N] [--fresh] [--nice]
bun scripts/balance.ts run <group> [--list] [--seeds=..] [--config=..] [--jobs=2] [--detail=..]
     [--out=file.jsonl] [--json] [--fresh] [--nice]
```

A group is `all`, a tag, a mode, a folder under `balance/scenarios`, any folder or file, or ids joined by `,`.
`run` prints one line per run in a fixed order whatever `--jobs` is; `--out` writes every result as a line of JSON
as it comes, so a big batch never holds all of them. On the shared machine use `nice -n 10` (or `--nice`) and at
most two jobs.

Results are cached in `balance/.cache/` (ignored by git) under a key made of the engine's hash (every source under
`src/rpg/sim`, `src/rpg/data`, `src/rpg/model`), the configuration's hash, the scenario's hash (everything but its
description, tags and seed), the seed, the telemetry detail, the tick cap and the result format. Any change to
those makes a new key. `--fresh` runs without the cache.

## The result

`RunResult` (`src/rpg/balance/run/types.ts`, schema 1):

- `scenario` (id, hash, mode), `config` (id, hash), `engine` (hash), `seed`, `detail`;
- `outcome`: why it stopped (`cleared`, `time`, `waves`, `defeat`, `won`, `ticks`), cleared, defeated, waves sent
  and cleared, time and ticks; enemies introduced, eliminated, escaped, remaining (offspring counted, and apart);
  threat introduced, eliminated, escaped, remaining (ENGINE's accounting: introduced = eliminated + escaped +
  remaining); gate at the start, the end and lost; gold at the start, earned, at the end; damage, kills, dropped;
- `towers`: each tower's key, place, level, targeting, damage (by source and by mechanic), kills, the sheet's DPS
  (theoretical, from `TowerView.sheet`) beside the measured DPS, and its investment;
- `byEnemy`: per enemy id, spawned, killed, escaped, threat;
- `telemetry`: ENGINE's structured telemetry (`concept/docs/balance/TELEMETRY.md`), null with `--detail=off`;
- `stateHash` (the fight's own `stateHash()`), `hash` (of everything but `perf` and wall-clock fields);
- `perf`: milliseconds, per tick, peak enemies (wall clock, never hashed).

## In code

Browser-safe parts come from `src/rpg/balance/run` (index.ts); files and processes from `src/rpg/balance/io`.

```ts
import { runScenario } from './src/rpg/balance/run';
const r = runScenario({ id: 'my-test', description: 'one Gunner, three Grunts', mode: 'micro',
  towers: [{ build: 'gunner/spec/rapid', level: 12 }], enemies: [{ enemy: 'grunt', count: 3, every: 1, wave: 8 }] });
console.log(r.outcome.stoppedBy, r.outcome.enemies.eliminated, r.hash);
```

```ts
import { planBatch } from './src/rpg/balance/run';
import { loadConfig, runBatch, selectScenarios } from './src/rpg/balance/io';
const plan = planBatch(selectScenarios('micro').map((s) => s.scenario), [1, 2, 3], [null, loadConfig('production')]);
const sum = await runBatch(plan, { jobs: 2, onResult: (r) => console.log(r.scenario.id, r.seed, r.outcome.time) });
console.log(sum.runs, sum.cached, sum.failed);
```

A new command is one file `src/rpg/balance/commands/<name>.ts` exporting `command: BalanceCommand` (name, summary,
usage, `run(args)` returning the exit code); `scripts/balance.ts` finds it by listing the folder. Use `parseArgs`,
`table`, `readJson`, `writeJson`, `findScenario` and `selectScenarios` from `src/rpg/balance/io`.

## Recording and replaying a session

The game takes commands only between ticks, so the same commands at the same ticks give the same game. A recorder
writes each command with its tick; the replayer plays the log on a fresh fight with `step()` and compares the end
state's hash. `tests/balance_run.test.ts` plays a short game through `frame()` with irregular frames (and stalls
that hit the eight-tick cap), placing, buying, training, retargeting and calling waves, and replays it to the same
state.

In the game's test build (`VITE_QA=1 bun run build:rpggame`, or the dev server; open the game with `?qa`), in the
browser's console, at the start of a run:

```js
rec = await __game.record()   // records the current run's commands from now on
// ... play ...
copy(rec.json())              // the log, to paste into balance/out/session.json
```

Then `bun scripts/balance.ts replay balance/out/session.json` prints `same: <n> commands over <t> ticks; end state
<hash> (recorded <hash>) ...` and exits with 0, or `DIFFERENT` and 1. A recording begun after the run's first
command cannot be replayed (the replayer says so). In code: `recordFight(fight)` and `replaySession(log)` from
`src/rpg/balance/run/record.ts`. The recorder exists only in the test build and the dev server and does nothing
until it is called.

## What it does not do

- It changes no game number: a configuration is applied for a run and restored after it, also when the run fails.
- It has no combat rules of its own: damage, armour, statuses, movement and waves are the fight's.
- Hand-made enemies pay 1 gold and 1 experience each (the test spawn's values), not their wave's; use campaign waves
  for the economy.
- A boss spawned by hand carries the threat of its first campaign wave, and an offspring spawned by hand none
  (ENGINE's `testThreat`): a test boss has no wave of its own.
- It does not choose builds: the matrices and benchmarks (second wave) generate scenarios with these functions.

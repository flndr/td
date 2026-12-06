# Mastery rework: build plan

Written by the architect on 2026-12-06 for the lead. Read `VISION.md` first; this plan serves it, pillar 1 above
all (gold turns into power smoothly at every level). It assumes variant (A) (every installed mastery is its own
weapon or system on the machine), as the vision does. Variant (B) is worked through too, so the owner's answer
can go either way. No code was changed to write this; the measurements below come from read-only scripts in the
session scratchpad (`mastery-arch/modbench.ts`, `recbench.ts`, `tiers.ts`).

Baseline at the time of writing: `bun test` 563 pass, 0 fail (28 s); `bunx tsc --noEmit` clean.

Contents: 1 today's tower; 2 the two variants; 3 grades and ages; 4 synergies; 5 stages and owners; 6 what can
start before the owner answers; 7 risks and experiments; 8 questions for the owner.

---------------------------------------------------------------------------------------------------------------

## 1. How a tower works today, and what assumes "one tower = one family = one age"

### 1.1 Fields (`src/types.ts` `Tower`, `src/abilities/api.ts` `SimTower`)

| Field | Meaning | Assumes |
|---|---|---|
| `type: TowerId`, `def: TowerDef` | the family; `def` = `TOWERS[type]` (`src/config.ts` `SPEC`: base stats, colour, build cost, three tracks) | one family per tower |
| `c, r, x, y` | tile; `grid[r*COLS+c]` holds the tower (`Game.grid`) | one tower per tile |
| `lv: [n,n,n]` | levels of the three upgrade tracks (`TRACK_STEP[type]`: `mul` or `add` per level) | tracks |
| `age: AgeIx`, `form: FormId` | own age 0..5 (Stone..Future); `form = type.age` picks the sprite | own age per tower |
| `ageUps` | levels bought this age; at 5 only `advance()` (or overtime) | five-then-Advance |
| `paths: [a,b,c]`, `pendingPicks`, `lastPick`, `lastPickWave` | ability tiers owned per path, banked picks, change-last-pick | picks at age steps |
| `s: TowerStats` | derived stats (`dmg, rate, range, crit, radius, slow, dur, chain, width, multi, buffDmg, buffRate, income, bounty` + `minRange, bigFirst, falloff, linger, jump`) | one stat block |
| `mode`, `angle`, `cd`, `charge`, `recoil`, `aim`, `tiles` | targeting mode, head angle, cooldown, charge visual, recoil, last target, lane tiles in range | one weapon |
| `spent`, `kills`, `dealt`, `born` | gold put in, stats | one price per weapon |
| received effects: `bd, br, boostSrc, coolRate, payRate, rangeAdd, ascend, patron, chillSrc, borrow, dynDmgIn, dynRateIn, inCap` | written by other towers' `boost`/`aura`/`step` hooks each `recompute()` | towers receive from towers |
| own dynamic: `dynDmg, dynRate` | Wind-Up, Crescendo etc. | |
| `ab: Float64Array(24)` | per-tower ability scratch; every family numbers its own slots from 0 (`AB_SHOTS = 0` in bombard.ts, `AB_CHAMP = 8` in rally.ts, Treasury up to slot 15+) | **slots of different families overlap**: two families cannot share one `ab` |
| `hk: TowerHooks` | hook table from `buildHooks(t)` (`src/abilities/registry.ts`) | one family per table |
| `meter, pips, pipsMax, marks, link` | drawing marks | |

### 1.2 Stats (`Game.computeStats`, `finishStats`, `recompute` in `src/game.ts`)
`computeStats(t)`: base from `def.base`, times `ageDmgStep(type)^t.age` (`src/data/ages.ts`; x2, Shooter x2.15,
Marksman x2.3; Rally/Treasury have their own steps `AGE_STEP`), times `mods` (perks, meta), then the family's
three tracks (a `switch (t.type)`), then the tower's `stats` hooks, then clamps (`MAX_MULTI`, `MAX_SLOW`).
`recompute()` (runs on every build, upgrade, pick, sell, move, perk and `ctx.markDirty()`): stats of every tower;
bounty/converter bookkeeping by `type === 'treasury'`; reset received effects; the **Rally pass** (for every tower
`t`, for every tower `b` of type rally: boost hooks, strongest wins; this is O(N²) over all towers); every
tower's `aura` hooks; `finishStats` (boosts multiplied in, `BOOST_CAP` 10 / champion 25), `computeTiles`,
`towerMarks`; death listeners; `anyCharge`.

### 1.3 Firing (`towerStep`, `fire`, `coreFire`)
Per tower per step: `step` hooks; Rally skips firing; Treasury runs `treasuryStep` (payout timer); others turn the
head, `cd -= dt`, up to 4 shots a step through `fire(t)` = `t.hk.fire` (the family module's `fire` once the tower
owns any tier) or `coreFire(t)`: `firePulse` (shooter), `fireLob` (bombard, plague), `fireCryo` (snare),
`fireTesla` (storm), `fireLance` (marksman). After each shot `shotHooks`; Echo perk may repeat. Targeting:
`pickTargets(t, k, ...)` scans `t.tiles` buckets by `t.mode` (`first/strong/last/thickest`, `bigFirst`,
`minRange`). Range = `t.s.range` (`computeTiles` after stats). Shells (`lob`, `shellStep`, `land` hooks) and zones
(`landPool`, `newZone`, `zoneStep`, `zoneTick` hooks) carry `src: SimTower`; damage goes through `hurt()` which
runs `src.hk.preHit` / `src.hk.hit`, `src.borrow` (Combined Arms), Static Charge (`e.chargeSrc !== src.id`),
Shared Chill (`src.chillSrc`), and counts `shotHits` against `HIT_CAP` 48 since the last `beginShot()`.

### 1.4 How hooks know a tower's tiers
`buildHooks(t)` walks `FAMILY_MODULES[t.type].paths[p][0..t.paths[p])` and appends each owned tier's hooks; it is
rebuilt in `tierGained`, `fromSave`, `pickOffer`. Inside modules, ownership is tested with `hasTier(t, id)`
(`TIERS[id].family === t.type && t.paths[path] >= tier`) or local `owns()`/`has()` helpers that also test
`t.type === FAM`. Family-level code (`fire`, `onDeath`, `stepFamily`) runs per family: `stepFamily` while
`owned[family] > 0`, `onDeath` while any tower of the family has a tier with `listensDeaths`.

### 1.5 Upgrades, ages, Advance
`upgradeQuote/upgrade` (`levelCost` = track cost x growth^lv; clamp to `UPGRADES_PER_AGE - ageUps`; overtime at
`OVERTIME_MUL^k`), `advanceQuote/advance` (`ADVANCE_BASE[type] x ADVANCE_GROWTH^age x AHEAD_PRICE^ahead x heirloom
x patron`; +1 age, +1 pending pick, `advanced` hooks, `raiseTech`), `pick`, `changePick`, `pickOffer`,
`changeOffer`. Build price `cost(type)` = base x `COPY_COST_GROWTH`^copies + `SKIP_PRICE[type]` (late families
pay for skipped ages; `skippedLevels`). Tech level (`techLevel`, `isUnlocked`, `FAMILIES[type].unlockTech`) gates
the tray and queues epic perks.

### 1.6 World ages
`worldAgeOfWave(w)` = floor((w-1)/30); `hpScale` uses it for `TOUGH_STEP` (`src/config.ts`); `makeWave` puts the
age boss on every 30th wave (`hasAgeBoss`, `AGE_BOSS`); `sendWave` sets `worldPending`; `runDone` →
`advanceWorld` (+1 world age, `WORLD_ADVANCE_GAP`). Enemies carry `age` for sprites; `SHOT_LOOK[type][age]`,
`FIRE_SND[type][age]`, `PAY_SND[age]`, `DEATH_SND[age]` are indexed by absolute age.

### 1.7 Saves, lab codes, bots
- `RunSave` v1 (`makeSave`, `fromSave`, `validSave` in `src/game.ts`): per tower `type, lv, age, ageUps, paths,
  pendingPicks, lastPick, ab[24]...`; validation checks `age >= FAMILIES[type].firstAge`, `lv` within track max,
  `paths` within `picks`.
- Tower Lab (`src/lab/sim.ts` `TowerConfig {family, c, r, age, buy, paths, mode, order, champion, ot}`,
  `buildTower` replays upgrades/advances/picks through the game API; `src/lab/setup.ts` code `AODLAB1.`).
- Lane harness `scripts/lane.ts` uses `buildTower` and `lane-cal.json` (calibration per world age 0..5).
- Bots `scripts/bots.ts` (`PLANS` path per family, `improve`, `upgradeCheapest`, `spendDown`, tall/wide/mixed).
- Leaderboard and run list store `world` 0..5 (`src/site/shared/runs.ts`, `leaderboard.ts`).

### 1.8 What assumes one family, one age per tower (the list that must change)
`type`/`def` everywhere; `computeStats` switch by type; `coreFire` switch; `modes()`; `dps()`/`hitsPerShot()`
switch; `cost(type)`, `owned[type]`, `SKIP_PRICE`; `lv`/tracks; `age`/`form`/`ageUps`/advance/picks; `ab` slot
overlap; `buildHooks` reads one family; `tierAt(t.type, ...)`; `towerMarks` (showpiece = full path);
`treasuryStep` and `recompute` treasury bookkeeping by type; Rally `eligible` = not rally/treasury, Mentor uses
`X.age < M.age`, Champion by tower id, Ascend = one age step; Patron = age-step price; renderer
`art.tower(familyOfTowerId(type), age)` and range ring of `sel.s.range`; prefetch of next form at `ageUps >= 5`;
`TowerPanel`, `PickSheet`, `Tray`, `shell.ts` (103 references to advance/pick/age), lab, towers page, bots.

---------------------------------------------------------------------------------------------------------------

## 2. Several masteries on one machine

### 2.0 The common core (needed by both variants)
A new simulation entity, the **machine**: `SimMachine { id, c, r, x, y, level, spent, nodes: NodeId[] (in buy
order), modules: SimTower[], main: SimTower | null, frame }`. `Game.grid` holds machines; `Game.machines` is the
list; `towerAt(c, r)` returns the machine. Points, levels, node legality, refunds come from one pure tree model
(`src/mastery/model.ts`, see stage 0c) shared with the preview, so the game and the tree screen can never disagree.

### 2.1 Variant (A): every installed mastery is its own module — RECOMMENDED

**The one decision that makes (A) cheap: a module IS a `SimTower`.** Owning a lane's first core node creates a
`SimTower` of that family on the machine's tile (`type` = family, its own `s`, `cd`, `mode`, `angle`, `tiles`,
`ab`, `hk`, `paths`). It gets one new field `host: SimMachine` and one new number `grade` (0..5, = core nodes owned
in its lane minus 1). `Game.towers` stays the flat list of modules, so `ctx.towers`, every family's `fire`,
every hook, `pickTargets`, shells, zones, `hurt`, the hit cap and the eight family modules run **unchanged per
module**. The `ab` overlap disappears because each module has its own `ab`.

What changes, file by file:

| Area | Change | Where |
|---|---|---|
| Types | `Machine` (render-facing: `id, c, r, level, frame, modules: Tower[], main`), `RenderState.machines`; `Tower.grade`; `MachineSave`; `GameApi`: `buildMachine(c,r)`, `levelQuote(m, count)`, `buyLevel(m, count)`, `nodeQuote(m, node)`, `buyNode(m, node)`, `refundNode(m, node)`, `machineAt`, `sellMachine`, `moveMachine`, `setMode(module)`; old track/advance/pick members marked deprecated until stage 4 | `src/types.ts` (lead's contract: additive first) |
| Sim internals | `SimTower.host?`, `grade` | `src/abilities/api.ts` |
| Stats | `computeStats`: power steps from `t.grade` instead of `t.age`; tracks replaced by the machine's level bonus (`perLevel.damagePct` per level, compounding or additive is the design's call) and by core-grade numbers; everything after (`stats` hooks, clamps) unchanged | `game.ts` `computeStats` |
| Hooks | `buildHooks(t)` unchanged for tiers (module `paths` = tier nodes owned in that lane); **plus** the machine's synergy nodes whose impl names this module's lane (`SynergyImpl { id, on: MasteryId, hooks, listensDeaths? }`) | `registry.ts` |
| Buying | `buyNode` → model legality → spine node: create module (grade 0) or `grade++`, `recompute`; tier node: `paths[p]++`, `tierGained` (the existing function, `picked` hook); synergy: rebuild both modules' hooks. `refundNode` reverses (`sold` hook of the tier first, as `unplace` does) | `game.ts` |
| Firing | unchanged per module; `MOVE_PAUSE` per module; Treasury module uses `treasuryStep` as today; Rally module does not fire | `towerStep` |
| Recompute | the Rally pass iterates **Rally modules only** (keep a list): O(R·N) instead of O(N²) (see 2.3) | `recompute` |
| Economy | `combatSpent` / `treSecs` (Mercenaries peg, `hpPerGold`) need gold per module: attribute the machine's `spent` to its modules in proportion to points spent in each lane | `recompute` |
| Sell / move | per machine: `sold` hooks of every module, refund `SELL_REFUND x spent`, `unplace`/`replace` loop over modules | `sell`, `moveTower`, `swapTowers` |
| Saves | `RunSave` v2: `machines: [{id, c, r, level, spent, nodes[], modules: [{family, mode, cd, charge, angle, kills, dealt, ab[]}]}]`; restore by replaying `nodes` through the model, then `built`/`picked` hooks as `fromSave` does today; v1 refused (the UI already starts a new run then) | `makeSave`, `fromSave`, `validSave` |
| Renderer | draws a **machine**: chassis of its frame, then module layers in `MACHINE_ART.order`, each module's turret turned to its own `angle`; until machine sprites exist, draw the main module's existing family form of the current world age (all eight families have Industrial, Modern and Future forms today) with small module pips; range rings: one per weapon module in its family colour (the selected module bold); effects unchanged (they are per module and keyed by tier id) | `src/view/renderer.ts`, `src/view/art.ts` |
| Panel | machine panel: level + "buy level", the next node of the followed build (one tap), module list (each: grade, DPS "X/s, up to N targets", targeting control from `modes(module)`), open tree; Rally "make champion" picks a machine | `src/ui/ages/TowerPanel.tsx` replaced, `shell.ts`, `store.ts` |
| Lab | `MachineConfig {c, r, level, nodes[], modes{}}`, `buildMachine` replays nodes; code `AODLAB2.` (v1 codes refused with a sentence) | `src/lab/sim.ts`, `setup.ts`, `ui.tsx`, `replay.ts`, `scripts/lab-replay.ts` |
| Lane harness / bots | `TowerSpec` → machine spec (preset build + level); bots follow preset builds through the same `nextNode()` the panel uses | `scripts/lane.ts`, `scripts/bots.ts`, `sim.ts`, `fight.ts`, `marginal.ts` |

What happens to the 111 tiers under (A):

| Group | Behaviour under (A) | Work |
|---|---|---|
| Tiers about "this tower's shots" (Barrage, Golden Shot, Carpet, Skyfall, Flare, Kill Shot, Wind-Up, Momentum, Rebound, Focus Fire...) | per module: they count that module's shots, as written | none |
| Tiers that change range or fire rate (Spray, Eagle Eye, Rapid Pulse, Wide Field, Long Watch, Arc Welder, Artillery, Heavy Payload, Heavy Draw, Deluge) | change only their own module: correct, and each module keeps its own range ring | none |
| Auras between towers (Cool Heads, Shared Chill, Paymaster, Sponsor, Toll Booth, Lookout, Combined Arms) | reach other machines' modules **and the machine's own modules** (distance 0) | rule to decide (question 5); if "not own machine", one check `X.host !== t.host` in `snare.ts`, `treasury.ts`, `rally.ts` |
| Rally boost | a Rally module boosts every weapon module in range, its own machine's included; strongest wins per module as today; `BOOST_CAP` still applies per module | none |
| Champion (rally.banner.1), Ascend (banner.5) | today picks one tower by id. Make the champion a **machine**: all its weapon modules receive the champion boost (`give()` tests `X.host.id === champ`), `makeChampion(rally, machineId)`; Ascend = +1 grade of power | `rally.ts` `give`, `pickChampion`, `onAura`, `makeChampion` (small) |
| Mentor (banner.2) | "older towers get more per age they lag" → per **grade** the receiving module lags the Rally module | `rally.ts` one line |
| Sponsor / Patron (treasury.patron.1) | "age steps 25% cheaper" → machine level prices 25% cheaper nearby (`machine.patron`, read by `levelQuote`) | `treasury.ts` aura target, `game.ts` |
| Treasury payouts, Harvest, Wonder, Mercenaries, Bounty | per Treasury module, unchanged; Bounty stays strongest-wins | none |
| Static Charge | "other towers' hits spark arcs" now includes sibling modules (`e.chargeSrc !== src.id`): a Storm + Shooter machine charges and sparks by itself. Accept (it is the kind of coupling the tree wants) or test `host` | decide in design |
| Miasma, Golden Road, scars, Riptide (zones tied to a tower) | per module; removed by the module's `sold` hook on refund or sale | none |
| Long Throw, `modes()` | per module | none |
| Showpiece mark (`towerMarks`) | per module; the machine shows the union | renderer |

Size of (A): about 35 files touched. Simulation: `game.ts` (~600 lines changed, mostly build/upgrade/advance/pick
replaced by machine/level/node, saves), `types.ts`, `api.ts`, `registry.ts`, `rally.ts` and `treasury.ts`
(small), `data/ages.ts`, `config.ts`. Tools: `lab/*` (5 files), `scripts/lane.ts`, `bots.ts`, `sim.ts`,
`fight.ts`, `marginal.ts`, `meta.ts`, `bench.ts`, `tiers.ts`, `bands.ts`, `fair.ts`. UI: `shell.ts`, `store.ts`,
`TowerPanel.tsx`, `PickSheet.tsx` (removed), `Tray.tsx`, `Dock.tsx`, `Banners.tsx`, `Reference.tsx`,
`Result.tsx`, `helpers.ts`, `abilityData.ts`. Renderer: `renderer.ts`, `art.ts`, `loader.ts`. Site: towers page,
home content, runs/leaderboard labels.
Tests: the eight `abilities_*.test.ts` files build towers mostly through `tests/harness.ts` (stand-alone ctx,
`h.tower(family, {paths, age})`): they keep working with `age` renamed to `grade` in the harness (~350 tests
unchanged). About 30 real-game cases there use `g.build` + `advanceTo` (`tests/helpers.ts`): replace `advanceTo`
with a helper that buys the lane's spine and tier nodes (`machineWith(g, family, {grade, paths, at})`), most call
sites keep their shape. Rewritten: `ages.test.ts` (38 tests: ladder, Advance, picks, tech, power bands → levels,
nodes, refunds, world clock), `economy.test.ts` (9), parts of `towers.test.ts` (12), `save.test.ts` (4),
`lab.test.ts` (18), `site_towers.test.ts` (5), `move.test.ts` (6), `ui_card_numbers.test.ts`. Estimate: 80 to 110
tests rewritten, about 450 kept as they are.

### 2.2 Variant (B): one weapon from the main mastery, the others add effects

The main mastery (the first lane installed, or one the player marks) gives the machine its one `SimTower`
weapon; other lanes add effects to it.

| Area | What (B) needs |
|---|---|
| Simulation | one module per machine (the container of 2.0 with `modules.length === 1`); `computeStats` adds non-main lanes' grades as effect strengths |
| Abilities framework | a new "contribution" table: for every (non-main lane, main family) pair what the lane adds. The precedent is Combined Arms (`borrowHit` / `borrowPreHit` in `rally.ts`: Snare slow, Plague poison, Bombard crack, Storm charge, Treasury gild, Shooter +1 target, Marksman pierce): 8 lanes x 7 mains = **56 designs**, plus what support lanes (Rally, Treasury, Snare's field) mean on a weapon: a Rally aura and a Treasury timer are not weapon effects, so they must remain systems — (B) turns into (A) for three of the eight lanes anyway |
| The 111 tiers | a tier of a non-main lane refers to a weapon the machine does not have: Cluster Bomb on a Shooter, Long Throw without a field, Fork without lightning, pools without globs. Either restrict tier nodes to the main lane (then non-main lanes are only core grades + synergies, and the tree loses most of its content, against pillar 4) or re-specify ~80 tiers as effects on any weapon (a design and test job larger than the original ability work) |
| Hook ownership | simple (one hook table); hit cap unchanged |
| Per-tower state slots | no conflict for the main family; contributions need their own slots (a second `ab` range) |
| Types / saves | `main` mastery in the save; otherwise as (A) |
| Renderer | one weapon sprite per machine and one range ring (simpler); module layers become decoration |
| Panel | one DPS line; effects listed as text |
| Lab / bots | as (A) for building; balance cannot reuse the per-family lane worth tables for contributions |
| Cost per step | unchanged from today (at most 88 weapons) plus a few hit-hook branches |
| Tests | the per-tier tests stay valid only for main-lane tiers; contribution tests are all new (~56+) |
| Size | simulation smaller than (A); design + abilities + tests several times larger; estimate 150+ new tests, 2-3 weeks of design for contributions alone |

### 2.3 Cost per step (measured)

`mastery-arch/modbench.ts`: 88 machines on every buildable tile, K modules per machine (modules = real
`SimTower`s stacked on the same tile, as (A) builds them), all tiers of a Future tower spread over the paths in
the second half; wave 120, the live cap of 450 held; 1500 steps; this desktop (no GPU, Bun):

| Modules per machine | Modules | No tiers avg / p99 ms | With tiers avg / p99 ms |
|---|---|---|---|
| 1 | 88 | 0.064 / 0.16 | 0.151 / 0.41 |
| 2 | 176 | 0.075 / 0.22 | 0.136 / 0.47 |
| 3 | 264 | 0.095 / 0.33 | 0.155 / 0.51 |
| 4 | 352 | 0.083 / 0.21 | 0.199 / 0.63 |

At 180 steps a second (3x speed) and a phone 4-5x slower than this machine, 352 modules cost about
0.2 x 4.5 x 180 = 160 ms of CPU per second (16%), p99 bursts ~0.6 x 4.5 = 2.7 ms a step. Acceptable. Firing
work is bounded by enemies in range, not by module count; the extra cost is the per-module loop and hooks.

`recompute()` (runs on every purchase and `markDirty`), `mastery-arch/recbench.ts`:

| Modules | 88 | 176 | 264 | 352 | 704 |
|---|---|---|---|---|---|
| ms per recompute | 0.17 | 0.77 | 1.30 | 2.33 | 13.3 |

Quadratic (the Rally pass loops all towers x all towers). On a phone at 352 modules that is ~10 ms per tap (fine)
but 60 ms at 704 and it also runs from `markDirty` mid-wave. Fix in stage 0d: iterate only Rally modules (O(R·N)).

### 2.4 Recommendation: (A)

1. **It reuses everything that is tested and balanced.** The eight family modules, 111 tiers, the fire
   functions, the hit cap, statuses, ~450 tests and the per-family lane worth tables run unchanged per module,
   because a module is a `SimTower`. (B) needs 56 contribution designs and either drops most tier nodes from
   non-main lanes or re-specifies ~80 of them.
2. **It is what the contract and the owner describe** ("owning a lane's first core node installs that family's
   weapon or system"; "a module for each mastery it runs"), and it gives pillar 2 for free: a machine's build is
   visibly a different machine. (B) cannot avoid (A) anyway for Rally, Treasury and Snare, which are systems.

The price of (A) is balance, not code: power per tile multiplies (a machine with four weapons is four towers on
one tile), so tile scarcity stops limiting power and the design must price an install by points so that
deepening a lane is the better buy in most states. See risk R1 and its experiment.

---------------------------------------------------------------------------------------------------------------

## 3. Grades against today's age-based power

### 3.1 Mapping (proposal)
- **Grade g gives the power of old age g.** A module at grade g computes stats as an old tower of absolute age g
  (`ageDmgStep(type)^g`, Rally `AGE_STEP.rallyBoost^g`, Treasury `AGE_STEP.treasuryIncome^g`). Six grades, six
  power steps: the lane harness calibration (`lane-cal.json`, per old age 0..5) and the family bands (`SIM_REPORT`
  fourth pass) carry over grade for grade.
- **Each world age lasts 60 waves** and holds two grade columns (`gradeAge [0,0,1,1,2,2]`): Industrial waves
  1-60 (old Stone + Bronze power), Modern 61-120 (Medieval + Industrial), Future 121+. The enemy curve
  (`hpScale`, `HP_BANDS`, `EARLY_HP`, armour) stays exactly as it is, driven by an internal 30-wave
  "toughness era" (`toughEra(w)` = today's `worldAgeOfWave`), so the difficulty model is reused untouched while
  the displayed world age changes every 60 waves. Today's run lengths (first run 70-100, Future after ~10 runs)
  then land in Modern / Future as the vision wants. If the owner wants 30-wave ages, grades must step x4 instead
  of x2 or the curve must be re-cut: question 4.
- Age bosses: at waves 60 and 120 (the world advances after them), the Harvester every 60 after; champions every
  10 waves as now. The waves 30 and 90 lose their age boss (`hasAgeBoss`/`isAgeBossWave` take the age length as
  a parameter).

### 3.2 What replaces what
| Old | New |
|---|---|
| three tracks (`lv`, `TRACK_STEP`, `levelCost`) | the machine level: each level +`perLevel.damagePct` to every module and one point; the tracks' other stats (rate, crit, radius, slow, chain, width, reach, bounty) move into the core grade numbers of each lane (`rules.lanes[m].core`, design) |
| "five upgrades then Advance" | gone. Power grows every level (pillar 1); grades open by world age |
| overtime (`OVERTIME_MUL`) | gone: levels are always buyable until the cap; past the cap see question 2 |
| ability picks at the age step, `pendingPicks`, `changePick`, `changeOffer` | tier nodes bought with points; refund (rule 5) replaces "change last pick"; card numbers reuse `pickOffer`'s technique (temporarily add the node, `restat`, `cardLine`) as `nodeOffer(m, node)` |
| `AHEAD_PRICE`, `AHEAD_LEAD` | gone: grade columns are gated by world age. Keep `AHEAD_LEAD` only if the design wants the next column to open some waves before the world advances |
| skipped-age levels, `SKIP_PRICE`, `firstAge`, `unlockTech`, tech level, tech epics | gone: every lane is open from wave 1 and costs points, never a lump of gold (fourth-pass lesson 7). What feeds epic perks instead is `MASTERY.md`'s call |
| `ADVANCE_BASE`, `ADVANCE_GROWTH`, Heirloom (cheaper age steps) | `levelGold {base, growth}`; Heirloom becomes "levels cost x% less" |
| `COPY_COST_GROWTH` per family | price of a new machine (question 3) |
| tower age, `form` | `module.grade` (power) and the machine's `frame` = world age (looks). Keep `AgeIx` indices 3, 4, 5 for industrial/modern/future in stages 0-3 so `SHOT_LOOK`, `FIRE_SND`, `PAY_SND`, `DEATH_SND`, the art manifest and enemy sprites work unchanged; renumber only in stage 4 if wanted |

### 3.3 What dropping Stone, Bronze and Medieval removes
- Art: `public/art/stone`, `bronze`, `medieval` (2.7 MB), `art/ages/stone|bronze|medieval`, their manifest
  entries (`src/art/manifest.ts` `MANIFEST`, `src/art/ages/*`), front scenery; tower forms of every age stay
  until machine sprites replace them.
- Data: `AGES[0..2]`, `FORM_NAMES` entries, `SHOT_LOOK` columns, `FIRST_AGE`, `AGE_BOSS` names (War Mammoth, War
  Elephant, Siege Tower), audio-map age sounds for those ages (`src/audio-map.ts` `AGES`, `src/audio.ts`).
- Rules: world advance every 30 waves → every 60; `wavesToAdvance` (`WORLD_WAVES`), `worldPending`.
- Tests that name those ages: `ages.test.ts` (4 references), `towers.test.ts` (7), `perks_mechanics.test.ts` (2),
  `site_enemies.test.ts` (4); `tests/e2e/*` mention ages in flows.
- Site: enemies page (`src/site/enemies/*`: nine kinds per age), towers page (`src/site/towers/*`: becomes a
  masteries page), home content, screenshots (`src/site/assets/shots`, several are Stone/Medieval).
- Saves and leaderboard: `RunSave` v2 (v1 refused, as now for any other version); `FinishedRun.world` and the
  board's `age` keep the absolute index (3..5) so no field changes and old entries stay comparable; labels come
  from the trimmed `AGES` list. Meta save (`src/save.ts`) keeps its ids; Heirloom's text changes.

---------------------------------------------------------------------------------------------------------------

## 4. Where the 21 synergies hook in

Pairs (lane order `treasury, rally, shooter, marksman, bombard, plague, snare, storm`): Treasury+Rally,
Rally+Shooter, Shooter+Marksman, Marksman+Bombard, Bombard+Plague, Plague+Snare, Snare+Storm; three ranks each.
Implementation: `src/abilities/synergies.ts` (new, one `SynergyImpl` per node: `{ id, on: MasteryId, hooks }`),
merged into the hook table of the module named by `on` (2.1, `registry.ts`). Both modules exist whenever a
synergy is owned (it needs both lanes' core nodes). A synergy that must see its partner module reads
`t.host.modules` (new `ctx.sibling(t, family)` helper, allocation-free).

| Kind of effect | Cost | Hooks / statuses used |
|---|---|---|
| Stat changes of one module because the other exists (more range, rate, radius, chain) | free | `stats` |
| On-hit effects conditioned on a status the partner sets (hit Slowed / Poisoned / Exposed / Cracked / Charged / Gilded enemies harder, or apply a status) | free | `preHit`, `hit`; the nine statuses in `statuses.ts` |
| Counters and timers (every Nth shot or every N s do X) | free | `shot`, `step` |
| Kill and death effects | free | `kill`, `onDeath` (`listensDeaths`) |
| Economy (Treasury+Rally: payouts that boost, boosts that pay) | free | `payout`, `boost`, `aura`, `waveClear` |
| Zone and landing effects (Bombard+Plague: blasts that leave pools, pools that make shells burst) | free | `land`, `zoneTick`, `ctx.zone`, `ctx.lob` |
| Changes inside a family's own fire code (Conductive Frost: one more jump through a Slowed enemy; beam that passes twice; pool shape) | small, per family | a new optional `TowerStats` field read by the family code (e.g. `slowedJump` in `storm.ts` chain loop and `fireTesla`), set by the synergy's `stats` hook; the family module owner edits |
| Cross-module triggers on one machine ("when the Marksman fires, the Bombard lobs at its target") | one new hook | `siblingShot(t, firer, target, ctx)`, called from `shotHooks` for the other modules of `firer.host` that have it; plus `t.aim` of the firer |

Expect most of the 21 in the free rows; the design should be asked to keep "inside fire code" synergies to a
handful and to state which rows each uses (the preview's `SynergyDef.rule` already carries the numbers).

---------------------------------------------------------------------------------------------------------------

## 5. Build order

Rules for every stage: `bun test` and `bunx tsc --noEmit` green at the end of the stage; the game playable in the
browser (old UI until stage 2); contract changes in `src/types.ts` and `src/mastery/contract.ts` go through the
lead and are additive until stage 4.

### Stage 0 — groundwork, safe before the owner answers (parallel)
| Id | Work | Files (owner) |
|---|---|---|
| 0a | **Tree model**: pure functions over `MASTERY_RULES` and `SYNERGIES`: `canBuy`, `cost`, `canRefund`, `pointsSpent`, `levelCap`, `levelGold`, `nextNode(build, owned)`; tests | `src/mastery/model.ts`, `tests/mastery_model.test.ts` (preview/screens agent; it needs the same logic for the preview) |
| 0b | **Machine container behind the old tray**: `SimMachine` with one module per build; `grid` holds machines; `towers` = modules; save v2 written with one module per machine; renderer still reads `towers`. No visible change; all 563 tests pass | `src/game.ts`, `src/abilities/api.ts`, `src/types.ts` (additive: `Tower.host?`, `RenderState.machines?`) (simulation agent) |
| 0c | **Toughness era vs world age**: `toughEra(w)` for `hpScale`/`armorScale`; `worldAgeOfWave` and `hasAgeBoss` read `WORLD_AGE_WAVES` and a first age; tests for both. Behind a constant so the old game is unchanged until switched | `src/data/ages.ts`, `src/config.ts`, `tests/ages.test.ts` world-clock block (simulation agent) |
| 0d | **Performance**: Rally pass over Rally modules only; `scripts/bench.ts` gets a `--modules K` mode (stacked modules as in `mastery-arch/modbench.ts`) | `src/game.ts` `recompute`, `scripts/bench.ts` (simulation agent, same as 0b, sequential) |
| 0e | **Machine art test**: one chassis frame plus two module layers at board size, 16 facings, baked; size and readability at 78 px a tile | `art/machine/**` (machine art agent) |
| 0f | **Synergy design rows**: each synergy tagged with the hook row of section 4 | `src/mastery/data/synergies.ts`, `MASTERY.md` (design agent) |

### Stage 1 — the machine in the simulation (A)
| Work | Files (owner) |
|---|---|
| `buildMachine`, `levelQuote/buyLevel`, `nodeQuote/buyNode/refundNode`, `nodeOffer`, `sellMachine`, `moveMachine`; module creation per lane; `grade` power; level bonus; Champion = machine, Mentor by grade, Patron on level price; synergy merge point (no synergies yet); save v2 with nodes; old `build/upgrade/advance/pick` kept working for the old UI (a "legacy" machine = one module with tracks) | `src/game.ts`, `src/types.ts`, `src/abilities/api.ts`, `src/abilities/registry.ts` (simulation agent) |
| Rally/Treasury edits (champion machine, Mentor grade, Sponsor) | `src/abilities/rally.ts`, `treasury.ts` (family maintainers; one agent can hold both) |
| Test helpers: `machineWith`, harness `grade` | `tests/helpers.ts`, `tests/harness.ts` (test agent) then new `tests/machine.test.ts` |
| Lab and lane harness on machines (`MachineConfig`, `AODLAB2.`, `buildMachine` in `lab/sim.ts`, lane specs = preset + level) | `src/lab/**`, `scripts/lane.ts`, `scripts/lab-replay.ts`, `tests/lab.test.ts` (lab agent) |
End: the old game unchanged on screen; the new API tested headless; lane harness measures machines.

### Stage 2 — the new game on screen
| Work | Files (owner) |
|---|---|
| Tray with one machine; machine panel (level, next node, modules, targeting per module, champion); tree screen built from the preview's components; build saving/following | `src/ui/**` (UI agent), reusing `src/mastery/**` components (screens agent provides) |
| Renderer: machines (fallback = main module's family form of the world age + pips), module rings, machine prefetch | `src/view/**` (renderer agent) |
| World starts Industrial (`AgeIx` 3), 60-wave ages, ages 0-2 unreachable; enemy sprites of ages 3-5 only | `src/data/ages.ts`, `src/game.ts` (simulation agent) |
| Save key bump and Continue with v2 | `src/ui/shell.ts`, `src/ui/runRecord.ts` (UI agent) |
End: the new game is playable end to end; the old tray is gone from the build.

### Stage 3 — synergies, bots, balance tooling
| Work | Files (owner) |
|---|---|
| 21 synergy impls + `siblingShot` hook if needed + per-family stat fields | `src/abilities/synergies.ts` (new, synergy agent); family module edits by their maintainers |
| Bots on preset builds (tall: few machines deep; wide: many shallow; mixed: hybrids) | `scripts/bots.ts`, `sim.ts`, `fight.ts`, `marginal.ts`, `meta.ts` (balance agent) |
| Card texts for nodes, machine theme names through `rules.text` | `src/abilities/cards.ts`, `src/ui/abilityData.ts` (UI agent) |

### Stage 4 — removal
Delete tracks, `ageUps`, advance, picks, overtime, `AHEAD_*`, `SKIP_PRICE`, tech level, `FAMILIES.firstAge`
gating, the legacy machine path, Stone/Bronze/Medieval art, data and sounds, `PickSheet`; rewrite the remaining
old-API tests; site: towers page → masteries page, enemies page to three ages, screenshots retaken, leaderboard
labels. Owners: simulation (sim + tests), UI, renderer, site, art agents in their own folders.

### Stage 5 — balance for pillar 1
Lane harness and bots: power per gold along each preset build must rise smoothly level by level (no step where
the next purchase is worth much less per gold than the last); then marginal waves per mastery and per synergy.

### Reused as is
Difficulty model and waves (`config.ts` curves, `makeWave`, packs, elites, caps), the nine enemy kinds and their
code, statuses, the eight family modules and 111 tiers, the hit and boost caps, the lane harness's replay and
calibration method (`makeSchedule`, `lane-cal.json` per grade), the Tower Lab's lanes, engine and drawing, the
renderer's effects, units, boards and loader, sounds of the kept ages, the site frame and leaderboard store.

---------------------------------------------------------------------------------------------------------------

## 6. What can start now, before the owner answers

Safe under every answer (A or B, any machine count, 30- or 60-wave ages):
- **0a tree model** (pure, needed by preview and game alike).
- **0b machine container** with one module per machine behind the old tray (B is "one module plus effects", A
  is "many modules": both start from this).
- **0c toughness era decoupled from world age** behind a constant, and the age list made data (first age
  Industrial) without switching the game yet.
- **0d Rally pass O(R·N)** and the module benchmark.
- **0e machine art test** (layers and facings budget).
- Test helpers (`machineWith`) written against 0b.
Waits for the answers: module creation per lane (A) or contributions (B); the panel; the 60-wave age length;
machine price and count; the level cap rule; aura self-application.

---------------------------------------------------------------------------------------------------------------

## 7. Risks and the cheapest experiment for each

| # | Risk | Cheapest experiment |
|---|---|---|
| R1 | (A) multiplies power per tile: a machine with several weapons outclasses spread towers; tile placement stops mattering; installs (1 point = a whole new weapon) beat deepening | In `scripts/lane.ts`: stack 2-3 standard towers of different families on the main tile (the trick of `mastery-arch/modbench.ts`) and compare health stopped per gold against the same towers on separate tiles and against one tower with the extra gold in levels. One afternoon, before stage 1 |
| R2 | Pillar 1 broken by the level cap per world age (20/40/60): a player at the cap with gold has nothing to buy but another machine | Spreadsheet from `rules.ts`: gold income per wave (bots' `goldEarned`) against `levelGold` per level; find the wave each cap is reached. Then question 2 |
| R3 | Power steps per grade (x2) bought with 2-3 points make the purchase curve lumpy (a grade is worth far more per gold than a level) | Once 0a exists: a script that walks a preset build and prints dps per gold spent after each purchase (harness, no waves) |
| R4 | Phone performance with many modules | Measured on desktop (2.3); confirm by running `bench.ts --modules 4` in headless Chromium with 4x CPU throttle (the lab agent's setup) |
| R5 | Self-application of auras and Champion on one machine (Rally + weapons on one tile) becomes the only build | Harness test: Rally+Shooter machine vs Rally and Shooter on neighbouring tiles, worth per gold |
| R6 | Machine art: layered turrets x 16 facings x 3 frames x 8 masteries may exceed the size budget or read badly at 78 px | 0e bake |
| R7 | Synergies needing changes inside fire code pile up in the family modules | 0f tagging; count rows before stage 3 |
| R8 | Tiers that assume a lone tower: Static Charge on siblings, Toll Booth with a Treasury module on a weapon machine, Kill Shot/Heartseeker targeting while siblings shoot the same boss | Headless test per case after stage 1 (a few lines each with `machineWith`) |
| R9 | Save and leaderboard compatibility | v2 refuses v1 (existing behaviour); records keep absolute age index: a unit test that an old run list still renders |

---------------------------------------------------------------------------------------------------------------

## 8. Questions for the owner (the answers that change this plan most)

1. **Several weapons per machine (A) or one weapon that other lanes change (B)?** (A) reuses all abilities and
   is the plan above; (B) means designing what each mastery adds to each other weapon (56 cases) and most tier
   nodes only work in the main lane.
2. **What happens when a machine reaches its level cap for the age and the player still has gold?** Options:
   build another machine; keep buying "overdrive" levels that add damage but no points; no cap at all, only the
   point cap. This decides whether pillar 1 holds.
3. **How many machines, and what does a new machine cost?** A hard limit (e.g. 6-12) or a price that rises per
   machine; this sets the balance between deep and wide and the performance budget.
4. **How long is a world age?** Proposal: 60 waves (two grades per age, today's difficulty curve unchanged). With
   30 waves the whole game is 90 waves to the Future and every grade must be twice as strong.
5. **Does a machine's own support system (signal booster, frost field, paymaster) work on the machine's own
   weapons?** Yes is simpler and a natural synergy; no keeps "support next to weapons" as a placement decision.

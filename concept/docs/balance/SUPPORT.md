# Support and synergy: what a tower adds beyond its own damage

Owner: SUPPORT. The owner's brief is `concept/docs/BFG_BALANCE_FRAMEWORK_OWNER_SPEC.md`, sections 3.3, 11 (11.1 Frost,
11.2 Gravity, 11.3 Corrosion, 11.4 Radiation, 11.5 synergy) and 18.1 (uncontrolled multiplicative synergy, permanent
immobilisation). Code: `src/rpg/balance/bench/support/` (browser-safe), the commands `support-counterfactual`,
`support-opportunity`, `support-limits` and `synergy` in `src/rpg/balance/commands/`. Test:
`bun test tests/balance_support.test.ts`.

Everything here measures. Nothing changes a game number and nothing says which number should change. Every column is
marked: **measured** (out of runs of the game's fight), **derived** (a difference, a ratio, an interaction made from
measured numbers with STATS' functions). This area has no targets and no hypotheses of its own.

## What it gives

| Benchmark | Kind | The owner's question |
| --- | --- | --- |
| `support-counterfactual` | `support.counterfactual` | Scenario A against B of section 11: the same defence with and without one tower's element effects (or named mechanics). What that tower's effects add, and the measurements of 11.1 to 11.4. |
| `support-opportunity` | `support.opportunity` | Scenario A against C: the support's pad and level given to another tower instead. What choosing the support costs or gains. |
| `synergy` | `support.synergy` | 11.5: P(B+A+C) - P(B+A) - P(B+C) + P(B) for pairs of towers or element effects over a fixed baseline, across enemy mixes and seeds. |
| `support-limits` | `support.limits` | 18.1: the curve of a first, second and third copy of a support tower (does a later copy gain more than the one before?), and an observer that measures whether enemies keep progressing. |

Each command writes one `BenchmarkResult` (`src/rpg/balance/bench/types.ts`) to
`balance/out/bench/<kind>/<id>.json`, and the scenarios it generated to `balance/out/bench/<kind>/<id>.scenarios.json`,
so every number can be run again by hand: each result's `repro` lines are commands such as

```
bun scripts/balance.ts simulate balance/out/bench/support.counterfactual/quick.scenarios.json#support-cf-frost-fast-straight-muted --seed=2 --detail=full
```

which print the same result hash as the one stored beside the command.

## Quick start

```
nice -n 15 bun scripts/balance.ts support-counterfactual --quick     # about 15 s
nice -n 15 bun scripts/balance.ts support-opportunity --quick        # about 20 s
nice -n 15 bun scripts/balance.ts synergy --quick                    # about 15 to 40 s
nice -n 15 bun scripts/balance.ts support-limits --quick             # about 30 s
bun scripts/balance.ts synergy --list                                # the watched pairs and the enemy mixes
```

`--quick` takes four seeds and each case's home enemies only. Without it: ten seeds and every enemy mix of each case
(see "How long" below). Every command also takes `--seeds`, `--seed`, `--jobs` (default 2), `--config`, `--lane`
(`straight` or `bends`), `--time`, `--out`, `--json` and `--fresh`, and `--help`.

Your own case or pair, on the command line:

```
bun scripts/balance.ts support-counterfactual --support=arc/spec/chain/el:electricity:chain-reaction --with=beam/spec/focus --enemies=shielded --quick
bun scripts/balance.ts support-counterfactual --case=frost --mute=frost.freeze --quick          # one mechanic only
bun scripts/balance.ts support-opportunity --case=gravity --alt=cannon/spec/cluster,missile/spec/swarm --enemies=crowd
bun scripts/balance.ts synergy --a=arc/spec/chain/el:gravity:attraction --c=missile/spec/swarm --base=railgun/spec/velocity --enemies=crowd --quick
bun scripts/balance.ts synergy --base=railgun/spec/velocity,arc/spec/chain/el:frost:deep-freeze,cannon/spec/cluster/el:fire:scorched-earth --a=unmute:1 --c=unmute:2 --enemies=fast --quick
```

An addition (`--a`, `--c`) is a build key (a tower on its own pad), `unmute:<i>` (baseline tower i's element: muted in
B, switched on in the arm), or `none`.

In code (a browser page can do the same with its own runner):

```ts
import { planCounterfactual, SUPPORT_CASES } from './src/rpg/balance/bench/support';
import { runScenario } from './src/rpg/balance/run';
const plan = planCounterfactual({ cases: [SUPPORT_CASES[0]], seeds: [1, 2, 3], config: null, lane: 'straight', time: 120, command: 'mine' });
const results = plan.jobs.map((j) => runScenario(j.scenario, { seed: j.seed, detail: 'full' }));
const bench = plan.finish(results);   // a BenchmarkResult
```

Every plan function is pure: it gives the jobs (scenarios and seeds) and a `finish` that turns their results, in the
same order, into the BenchmarkResult. The commands run the jobs with RUNNER's `runBatch` (cache, workers, detail
`full`).

## The stored cases

All in `src/rpg/balance/bench/support/cases.ts`. Every tower is at level 24: a support tower then has six element
points, its branch's first mechanic (Attraction Wave, Contamination Transfer, Deep Chill ...) with the attributes before
it; no keystone (a build key buys its branch in order, and a keystone needs about level 38).

- **Support cases** (`--case`): Frost (Deep Freeze), Gravity (Attraction), Corrosion (Armour Dissolution), Radiation
  (Contagion), each on a Chain Lightning Arc (its bolts reach a group, and it fills element meters before its targets
  die), beside the same two damage towers: a Hypervelocity Railgun and a Heavy Artillery Cannon. The cases differ by
  the element only.
- **Plasma's Disrupted** (`--case=plasma-disrupted`, 13 December 2026): not an element but the gun's own mechanic (a
  shield its shot breaks cannot regrow for 2 s, whoever hits it next). A Plasma with no form and no Spread lane
  (`plasma/ranks/root+speed@8+power@8+reach@7`, so it lays no field) beside the same two damage towers, against the
  Sentinels-and-Grunts mix and the mixed one at **wave 55** (`shielded-w55`, `mixed-w55`): at wave 100 a Sentinel's
  shield (32081) takes a level-24 Plasma about 16 hits, the partners break it first, and the same runs with Disrupted
  switched off gave identical end states. The mute switches off the whole `plasma.shot` mechanic: Disrupted, and with it
  the shot's own speed (the muted shot flies at the core's projectile speed) and its look, so the contribution is that
  of the shot mechanic, not of Disrupted alone. A case without an element: its status uptime and element damage read
  0 by construction (and FINDINGS flags "status uptime at 0%" on it: read that as no element, not as a defect).
- **Enemy mixes** (`--enemies`): `crowd` (Swarm packs and Grunts), `fast` (Runners and Grunts), `armoured` (Bulwarks and
  Grunts), `support` (Medics, Revenants and Grunts), `shielded` (Sentinels and Grunts), `mixed`. Hand-made groups at
  wave 100's scale, chosen so that the stored defences let some enemies through: a defence that kills everything long
  before the gate shows no difference in threat. They say nothing about the campaign's difficulty.
- **Watched pairs** (`--pair`), over the baseline Railgun and Sniper Gunner: Gravity with an area gun, Gravity with
  swarm missiles, Frost with burning ground, Corrosion with a many-hit gun, Radiation with a piercing gun and with an
  area gun, Electricity with a beam against shields and crowds, two Frost towers, and the Gravity and Fire elements of
  two towers that stand in every arm (`unmute`).
- **Pads**: fixed per lane (`PADS` in `scenario.ts`), the middle of the lane first. Pad 0 is the subject's pad (the
  support, or the tower put there instead).

## What a contribution is, and is not

A tower's **marginal contribution** is the difference in defensive performance between the whole defence and the same
defence with that tower's effects switched off, on the same seeds (ENGINE's `mute`: the tower keeps its build, sheet,
cost and plain attack, and keeps firing; only its element's effects, or the named mechanics, stop). It is measured in
threat eliminated (percentage points), enemies escaped, gate lost, fight time and tiles walked, each with a 95% interval
over the seed-by-seed differences and STATS' verdict (`clearly higher`, `clearly lower`, `no clear difference`).

It **is** what this tower's effects add to this defence against these enemies.

It **is not**:

- a property of the tower alone. The same Frost tower adds a lot where the others lack time on target and little where
  they kill everything anyway;
- the tower's own damage. A support tower's own damage is its "own damage share" column; the contribution counts what
  its effects change for the whole defence, own damage included;
- the value of the tower against an empty pad (that would be "remove the tower"; here the tower still stands and fires);
- the value against another tower (that is `support-opportunity`);
- additive. Two supports' contributions measured one at a time do not add up to what the two do together (next part).

The muted tower keeps the stat bonuses its element's nodes put on its sheet (ENGINE's mute switches effects, not stats).

## Why contributions do not add up

A contribution is measured against one defence. Change the defence, by adding a second support, and the first one's
contribution changes:

- **ceilings**: threat eliminated stops at 100%. If Frost alone takes a defence from 60% to 95%, a Gravity tower that
  alone also adds 35 points cannot add 35 more on top;
- **one slot**: the game keeps the strongest slow on an enemy, never the sum (`CAPS.slow`, 60%); extra damage taken and
  armour shred have one shared cap each. Two slows overlap;
- **multiplying effects**: a pull that packs enemies makes every blast of an area gun hit more of them; armour shred
  matters more to a gun that hits often for little; extra damage taken multiplies every tower's damage;
- **pads and targets**: a second tower covers more lane and competes for the same targets.

So the sum of contributions is not the contribution of the sum. That is what the interaction value measures.

## How to read an interaction value

For a baseline defence B and two additions A and C, on the same seeds:

    interaction = P(B + A + C) - P(B + A) - P(B + C) + P(B)

which is "what A and C do together" minus "what A does alone" minus "what C does alone".

- **About 0** (`no clear interaction`): the parts add up, as far as these runs can tell. It does not prove they add up
  exactly; more seeds narrow the interval.
- **Clearly positive on threat eliminated** (`synergy`): together they do more than the sum of their parts.
- **Clearly negative** (`interference`): redundancy (two slows in one slot), diminishing returns, or a ceiling (the pair
  reaches 100%, so it cannot add more).
- For figures where fewer is better (escaped, gate lost, time, walked) the value keeps the figure's own sign (a negative
  value means fewer escapes than the parts would give), and the verdict word is turned so that `synergy` always means
  better together.
- `interaction / larger part` puts the value beside the larger of the two single contributions: 0.3 means a third more
  than the bigger part alone.
- Always read the four P columns first. A row with P(B+A+C) at 100% and P(B+A) near 100% has a ceiling in it; the second
  table gives the same interaction on the other figures (walked, time), which have no ceiling.
- An interaction belongs to its baseline and its enemies. The same pair can work together against crowds and get in each
  other's way against shields; the result has one row per enemy mix for that reason.
- A and C stand on different pads (A on the pad after the baseline's, C on the next): part of an interaction can be
  coverage of the lane.

## The measurements of 11.1 to 11.4

`support-counterfactual` prints one table per element. Columns marked "extra" are whole minus switched off on the same
seeds (derived); the others are the whole defence's own telemetry (measured). "The others" are every tower but the
support tower.

| Element | Extra (whole minus switched off) | Whole defence |
| --- | --- | --- |
| Frost | time under fire (per enemy, sampled every 0.1 s), time alive, attacks by the others, firing time of the others, escaped, movement lost | freezes, enemy-seconds frozen, freeze uptime, status uptime |
| Gravity | area hits by the others (explosion and zone hits), explosion hits per attack, density (other enemies within 1 tile, sampled every 0.5 s), element zone exposure, zone hits, chain hits by the others, damage by the others, escaped | displacement (tiles pulled back), status uptime |
| Corrosion | damage by the others, damage stopped by armour (all towers), armour against the others, escaped | armour removed (damage regained through its shred), status uptime |
| Radiation | repair received, damage by the others, extra damage taken on the others' hits, escaped | healing prevented, regeneration prevented, extra incoming damage (its exposed), status uptime |

"Effectiveness against armoured formations" and "against support formations" are the same rows against the `armoured`
and `support` mixes beside `mixed`.

## The two dangers of 18.1

`support-limits`:

- **The copies curve.** The defence with 0, 1, 2 and 3 copies of the support tower (the first on the support's pad,
  later copies after the surrounding towers), on the same seeds. "Copy n adds" is the step; "copy n minus copy n-1" is
  STATS' paired comparison of two steps. A later copy that gains clearly more than the one before is increasing returns,
  the measurable sign of multiplicative synergy. More copies also bring more plain firepower, so increasing returns can
  come from damage as well as from effects; threat eliminated stops at 100%, so read the walked rows beside it.
- **Do enemies keep progressing?** The defence with 0, 1 and 3 copies runs again with a read-only observer
  (`RunOptions.observe`, every 6 ticks = 0.1 s) that follows each enemy's distance along the lane. A stall is time
  without reaching a new furthest point (frozen, stunned, pulled back, held). The table gives the longest stall of any
  enemy, the mean of each enemy's longest, the share of enemy-time in stalls longer than 1 s, and enemies stuck at the
  end of the run. The 0-copies row shows what the surrounding towers hold on their own (the Heavy Artillery Cannon stuns
  and pushes). The command checks that every observed run hashes the same as the batch's run of it.

## How long

Measured on this machine (4 cores shared with other agents, `nice -n 15`, two jobs, an empty cache):

| Command | Quick (4 seeds, home enemies) | Full (10 seeds, every enemy mix) |
| --- | --- | --- |
| `support-counterfactual` | 32 runs, about 15 s | 160 runs, 50 s |
| `support-opportunity` | 64 runs, about 16 s | 320 runs, 96 s |
| `synergy` | 144 runs, about 13 s | 720 runs, 145 s |
| `support-limits` | 112 runs (48 observed), about 25 s | 560 runs (240 of them observed, one after the other), 173 s |

The four full settings together take about eight minutes. Results are cached by RUNNER, so running a setting again
takes a second or less, and a quick setting after a full one comes from the cache.

## What it does not do

- It does not tune, rank or advise. Whether a contribution or an interaction deserves attention is FINDINGS' question.
- One lane shape at a time (`straight` or `bends`, fixed pads), hand-made enemies at a fixed wave scale, towers at the
  stated levels: no campaign waves, no bosses, no economy. The scenario's `difficulty` does not scale hand-made enemies
  (the test spawn takes absolute health), so the mixes use the wave scale and their counts.
- Slows are not attributed to elements by the telemetry (one slow slot per enemy): movement lost is the whole defence's,
  and its with-and-without difference is the support's share.
- When two towers carry the same element, the element's own figures are theirs together.
- Time under fire and density are sampled by the telemetry; the observer's stalls are exact to 0.1 s; every other
  figure is counted at the event.

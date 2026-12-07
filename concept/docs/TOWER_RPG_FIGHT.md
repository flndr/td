# Tower RPG: the fight

Written by the combat architect on 2026-12-06 (phase 1: the contract; phase 2: the core). For the six mechanic
implementers, the renderer and the interface builder. The types are `src/rpg/sim/contract.ts` (section 4 for
mechanics), the numbers `src/rpg/sim/rules.ts`, the core `src/rpg/sim/fight.ts`, the bots `scripts/rpg-bots.ts`.

## Changes since phase 1

The contract only grew: nothing was renamed or removed, the three examples still compile.

Read side and commands
- `TargetMode` adds `'thickest'` (area weapons only: `FightView.modes(tower)`; `setTargeting` refuses it for others).
- `moveQuote` / `move` (fee 10% of the gold spent on the tower, build and experience kept, 1 s without firing);
  event `'move'`; `TowerView.pausedUntil`.
- `save()` and `loadFight(save, opts)`: a versioned plain JSON object (`FightSave`, v 1). Between waves it is the
  board as it stands; during a wave, the board when the oldest wave still on it was sent. Meters start fresh.
- `TowerView.dealtBy` (damage by source: `'direct'` or the mechanic or burn name); `FightStats.droppedBy` (what the
  loop guards refused, by reason; overflowing cosmetic events are counted there only); `ProjectileView.damage`;
  `EnemyView.speed`; event `'discharge'` can now be emitted (`ctx.discharge`).
- `FightOptions.difficulty` (enemy health x this: easy modes, and bots that measure the pace).

Mechanic API
- `ctx.lineage`, `ctx.depth`, `ctx.root` (visible in every hook, `full` included); `ctx.perRoot(key, max)`: a budget
  per attack (one bolt and everything it set off), for cascades limited per bolt rather than per depth;
  `Hit.root`.
- `ctx.range` (live range in tiles); `ctx.dot(e, dps, s, { stacks })`: stacking damage over time that sets the
  burning status; `ctx.discharge(e, amount)`: the discharge event.
- `ctx.explode` returns the explosion's group id at once; a new `explode` hook changes or cancels any explosion of
  the tower before it goes off (`Explosion`); `Hit.groupSize` counts the enemies actually hit (not the spared one).
- `ctx.chain`: a chain whose origin died (killed by the very hit) starts from where it stood; `spec.shot` is
  copied, stable however late the chain runs; `ChainSpec.delay` (per-jump wait), `ChainSpec.skip` (ids never jumped
  to); the core applies `ChainSpec.rebound` as a damage share (`Jump.rebound` marks such jumps); `Jump.x0/y0`,
  `ChainEnd.x/y`.
- The mechanic that started a chain always sees its own chain, jump and chainEnd hooks, and the mechanic that
  launched a projectile always sees its landing, whatever they `make` (what they do there is one deeper, so the
  depth limit still ends a loop).
- `Shot`: `delivery` writable in fire hooks; `carryOnHit`, `carryReach`, `sweep` (hits whatever its path crosses),
  `pick` (`'near' | 'strong'` for turns); hit and crit hooks may change damage, pierce, loss, gain, carry, reach and
  flags of a shot in flight or along a line (read at its next enemy). `LaunchSpec`: `delivery` (incl. instant
  `'line'` from a point), `delay`, `carry`, `carryOnHit`, `carryShare`, `carryReach`, `retargetBonus`, `pierceGain`,
  `pick`, `sweep`, `armorIgnore`, `flagsFrom`. `RepeatOpts.asAttack` (a repeat that counts as an attack: bursts).
- `LinkSpec.from` (a link end riding on a projectile) and `ZoneSpec.follow` a projectile; both end when it lands.
- `ctx.zap`, `ctx.projectiles()`, `ctx.tagged(tag)`, `ctx.incoming(e)`; hook `death` (an enemy carrying one of
  the tower's tags died, whoever killed it); `Landing.hits`; `Hit.free`; `ChainSpec.origin`.
- `MechanicImpl.orders` (order per hook, e.g. aim early, fire late).

Behaviour (what the core now does)
- Real deliveries. Bullets lead their target and fly straight; before their first hit they can only hit their
  target; one whose target died flies to its aim point (re-targeting on the way if it can) and is wasted there; one
  that passes its aim point has missed. Missiles steer (turn rate growing with age) and explode where they are when
  their target dies and they cannot turn. Shells lead along the lane (flight 0.35 s + distance / 9), guided shells
  follow, both re-target and fly on, and pierce through their landing point. Bolts and beam ticks pierce behind
  their target. Pierce, pursuit and carry happen in flight. A pursuing bullet re-aims at once (a bullet is not a
  missile). Re-target reach is measured from where the dead target stood.
- A killed enemy is dead before hit, crit and kill hooks; hit and crit hooks may still tag it (the killing hit's
  own charge counts); then death hooks; then kill hooks.
- `modify` hooks run after the target is chosen; a Beam's damage per tick is live damage per second / live rate
  (rate adds ticks, never damage); meters survive a new sheet while the mechanic that wrote them stays on.
- `full` fires on every add at or above the threshold. Damage over time ticks every 15 ticks exactly. Ordinary
  enemies are immune to stuns for 1 s after a stun (champions 2 s, bosses 4 s). Splitters release their riders.
- Assists: a tower that put a status, mark, pull or tag on an enemy in its last 3 s counts, when it dies, as if
  it had dealt 15% of its health; at most as much assist experience in a wave as its own damage experience.

Workarounds in the mechanics folders that are now wrong: see the phase 2 report (the lead removes them).

### Phase 3

What the renderer and the interface asked for (the contract only grew; the three examples still compile):
- Events for several readers: `FightApi.subscribe()` returns an `EventReader` with its own `drain()` and `close()`;
  each reader sees every event once, in order; `drainEvents()` is the default reader. One shared buffer with a
  cursor per reader; events every reader has drained are reused at the start of the next tick (no allocation per
  event). A reader that never drains holds events back until 8,192 are kept: close readers you drop. The
  interface can now drop the `adopt` wrapper in `src/rpg/game/store.ts` and give the renderer its own reader.
- `loadFight` is exported from `src/rpg/sim/index.ts`; `FightView.modes(tower)` is required (no longer optional).
- `FightView.callBonus` (`CallBonus`: `gold` now, `max` at the start of a countdown, `perSecond` it loses, `ok`): a
  live object refreshed every tick and command; `callWave()` pays exactly `callBonus.gold`.
- `BuildSource` (`'primary' | 'secondary' | 'keystone'`) on `ProjectileView.source`, `LinkView.source`,
  `FieldView.source` and `FightEvent.source` (fire, land, effect, explosion, chain, discharge; null elsewhere).
  Derived when a mechanic switches on for a tower (and again when the tower's build changes), from the mechanic id:
  the tower's own weapon's prefix is primary, another weapon's (the lent mastery) secondary, a pairing's secondary
  unless a hybridKeystone node the tower owns grants it (keystone). The plain attack is primary; a repeat or a
  launch takes the source of the mechanic that made it. (`buildSource(id, build)` in fight.ts.)
- An instant line's `fire` event carries the real end of the line (its full reach) in x1,y1, with r = 1; this
  holds for the railgun, for any shot a fire hook turned into a line, and for lines launched by mechanics, which are
  now `fire` events too (x,y = their start, cause = their own cause, e.g. 'projectile'; bolts launched from a
  point also).
- Event `land`: a shell or missile (lobbed shells and bomblets, homing missiles, rockets) ended its flight without
  hitting any enemy itself. What it sets off there comes as its own events.
- `waveClear.r` = gate strength won back; `leak.amount` may be fractional (tenths).

Fixes reported by the Railgun owner:
- `LaunchSpec.flagsFrom` is copied when `ctx.launch` is called (it was kept by reference to the core's scratch shot,
  which the next attack of any tower overwrote before the launch ran). `flagsOf` in railgun/primary.ts can go.
- A flying shot that turned to an enemy (chase) and pierced it flies on along its heading; before, a pierced chase
  target that lived on pulled it to atan2(0, 0), due east.

The run's rules (numbers in rules.ts; bot tables below):
- Move fee: 10% of the tower's PURCHASE price (`MOVE.fee` of `price`); training is not counted.
- Experience, so that every tower grows: `SHARED` (30%) of each killed enemy's worth goes into its wave's pool and
  is split evenly, when the wave is cleared, among the towers that fought in it (had one of its enemies as their
  target); the rest is paid as before (80% by damage, 20% the kill, assists). `CATCH_UP`: a tower more than 2
  levels below the highest other tower earns its fight experience x 1.2^(gap - 2), at most x20 (never training).
  `TOWER_XP` was refitted so the busiest tower keeps the pace (now [[1,125],[8,130],[25,100],[45,330],[70,430]]).
- Leaks have a slope: a leak costs its kind's gate value x (0.3 + 0.7 x the share of health and shield it still
  has), rounded to tenths (`LEAK`); a wave cleared without a leak of its own gives back 2 (`GATE_REGEN`).
- `DIFFICULTY` climbs about x3 above phase 2 between waves 8 and 45 ([[1,0.6],[8,0.91],[20,2.0],[30,3.6],[45,4.5],
  [60,4.65],[100,4.95]]; then x1.05 a wave past 100 as before). Why: the curve was set by a reference board of
  direct DPS only, but a real board's mechanics multiply it, so from wave 10 to 90 every board killed everything
  in the first tenth of the lane, and the run ended in a cliff at the first boss it could not kill.
- Tower price growth (x1.25 per tower) unchanged: the gold curve shows no dead stretch (below).

#### Why it was all-or-nothing (before)
Bots, seed 1, the six weapons in turn, an extra tower at wave 40. "Front" (how far down the lane the furthest
enemy came) stayed at 0.01 to 0.3 for every board from wave 10 to 90: the enemies' speed against tower range was
never the issue, the board was simply many times stronger than the waves. Leaks cost their whole gate value
(a champion 15, a boss 30) and nothing came back, so the first boss a board could not kill (wave 90 or 120) took
30 at once, and the late x1.05 a wave finished it in a few waves.

Gate strength when the wave is sent, before / after (after: two seeds each):

| wave | none | casual | specialist | hybrid | after: none | casual | specialist | hybrid |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 10 | 78 | 100 | 100 | 100 | 86 / 87 | 100 / 100 | 100 / 100 | 100 / 100 |
| 15 | 59 | 100 | 100 | 100 | 72 / 64 | 100 / 100 | 100 / 100 | 100 / 100 |
| 20 | 11 | 100 | 100 | 100 | end 18 / 18 | 97 / 100 | 100 / 100 | 100 / 100 |
| 25 | | 100 | 100 | 100 | | 80 / 96 | 100 / 100 | 100 / 100 |
| 30 | | 100 | 100 | 100 | | 19 / 41 | 100 / 96 | 100 / 96 |
| 35 | | 100 | 100 | 100 | | end 32 / 33 | 80 / 77 | 80 / 77 |
| 40 | | 100 | 100 | 100 | | | 90 / 87 | 90 / 87 |
| 45 | | 100 | 100 | 100 | | | 67 / 78 | 54 / 81 |
| 50 | | 100 | 100 | 100 | | | 74 / 85 | 64 / 91 |
| 55 | | 100 | 100 | 100 | | | 82 / 93 | 72 / 99 |
| 60 | | 100 | 100 | 100 | | | 94 / 100 | 81 / 100 |
| 65 | | 100 | 100 | 100 | | | 83 / 100 | 63 / 100 |
| 70 | | 100 | 100 | 100 | | | 93 / 100 | 73 / 100 |
| 80 | | 100 | 100 | 100 | | | 100 / 100 | 93 / 100 |
| 90 | | 100 | 100 | 100 | | | 100 / 100 | 100 / 100 |
| 100 | | 70 | 70 | 100 | | | 100 / 100 | 100 / 100 |
| 110 | | 70 | 70 | 100 | | | 100 / 100 | 100 / 100 |
| 120 | | 60 | 70 | 100 | | | 93 / 96 | 100 / 100 |
| 125 | | end 122 | 23 | 70 | | | end 122 / 127 | 79 / 75 |
| 130 | | | end 132 | 70 | | | | 85 / 85 |
| 135 | | | | 39 | | | | 61 / 60 |
| 140 | | | | end 141 | | | | end 138 / 141 |

#### Experience (before / after)

| | busiest tower L10/20/30/40 at wave | levels min/avg/max at the end | longest stretch an engaged tower stood >8 below the average | tower placed at wave 40 |
|---|---|---|---|---|
| specialist before | 11/24/41/66 | 3/25.1/40 | 24 waves | L4 after 10 waves (L20 after 90) |
| specialist after | 10/28/52/82 and 9/28/53/81 | 33/38.5/40, 25/38.9/40 | 2 waves | L20 after 10 waves |
| hybrid after | 10/28/54/78 and 9/28/53/81 | 35/39.6/40, 36/39.8/40 | 2 waves | L20 after 10 waves |
| `--pace` (the definition: half health, to wave 80) | before 11/24/41/66, after 8/25/45/69 and 8/25/46/73 | | | |

In full runs the busiest tower is slower than `--pace` because the boards now leak in waves 30 to 80 (leaked
enemies pay no experience). Before, most towers of a full board sat at levels 2 to 9 for 50 waves while the first
Cannon and Railgun took nearly all the experience; now every tower is within a few levels of the board
(specialist seed 1: average 16 at wave 40, 31 at wave 80, 38 at wave 120; lowest 17 at wave 50, 24 at wave 80).

#### Gold (hybrid seed 1, after; the curve before is the same within a few percent)

| wave | income/wave | gold in hand | towers | next tower | one trained level (average level) |
|---:|---:|---:|---:|---:|---:|
| 10 | 77 | 144 | 4 | 244 | 134 |
| 30 | 174 | 314 | 9 | 745 | 542 |
| 50 | 352 | 1,545 | 13 | 1,819 | 1,273 |
| 70 | 797 | 857 | 17 | 4,441 | 4,455 |
| 90 | 1,792 | 5,552 | 20 | 8,674 | 7,012 |
| 110 | 3,794 | 364 | 24 | 21,176 | 8,794 |
| 130 | 8,216 | 24,799 | 27 | 41,359 | 15,498 |

A new tower costs about five waves of income all run long (4.9 at wave 40, 5.9 at 80, 5.6 at 120): income grows
4% a wave, the price 1.25 per tower at about one tower in five waves. The piles (1,500 to 2,000 by wave 50, 5,000
at 90, 25,000 at 130) are a player saving for the next tower plus the boss's 30% of its wave's gold, not a dead
stretch, so x1.25 stays. The real dead stretch is after the board is full (30 towers) and every tower is level 40:
then gold has no use at all (a hybrid that lives past 150 holds 100,000 and more). That needs a late sink (the
owner's call), not a gentler price.

#### Casual, and what is not settled
`casual` (first free tile along the lane, cheapest node, never trains) ends at 32 and 33; `none` at 18. In phase 2
casual reached 122: a full board of cheap nodes was nearly as strong as a specialist, the curve only bit late.
Specialists end at 122 and 127, hybrids at 138 and 141: inside the 120 to 150 target, but the specialist ends
some ten waves earlier than in phase 2 (the boss at 120 is its cliff). Champion and boss waves now press every
board between 30 and 80 (the dips at 35, 45, 65); they were not made stronger.

### Phase 4

Additions only (the contract grew; nothing renamed or removed; the fight's behaviour is unchanged: same seed and
commands, the same enemies die at the same tick, checked by fingerprints of bot runs).

Events
- `fire.amount`: the damage that one shot carries as it leaves (after fire hooks and live multipliers, before crit,
  marks, armour, shield; a beam: one tick's damage). Draw or play a heavy shot heavier than the tower's average.
- `source` on `hit` and `crit` (as on fire, land, effect, explosion, chain, discharge): the BuildSource of the shot,
  effect, burn, zone or link that dealt it.
- Readers are independent. The events live in a ring of `EVENT_RING` (16,384) reused objects; each reader is a
  cursor. A reader that drains late, or never, holds nothing back and costs nothing; it loses only its OWN oldest
  events once it is more than EVENT_RING behind, counted in `EventReader.lost`. `drainEvents()` is still the
  default reader; `FightApi.events` is that reader as an object (`drain`, `lost`, a no-op `close`). The old
  "8,192 then dropped for everybody" is gone, and so is the compaction at the start of every tick.

The damage meter (`TowerView.meter`, `FightView.meter(id)`, type `DamageMeter`)
- Per tower: damage by BuildSource (`total`, `recent` = the last `METER_WINDOW` 10 s in 0.5 s steps; `window`;
  `dps`) and by mechanic (`names`: the top `METER_NAMES` 6 of up to `METER_SLOTS` 12 tracked names, further names
  summed under 'other'; each with source, total, recent). A launched projectile, repeat or burn counts under the
  mechanic that made it (`TowerView.dealtBy`, which the bots and the balance tables read, is unchanged and still
  puts launched projectiles under 'direct'). `total.all` equals `TowerView.dealt`.
- Fixed tables per tower, no allocation per hit or per read; saved and loaded (`FightSave` towers' `meter`,
  optional: older saves load with an empty meter).

Speed (no behaviour change): row-wise bucket scans in queries, line queries that scan only the band of tiles a
segment can touch, an O(1) hit test for a projectile that can only hit its own target, target picking without an
intermediate list, no copies of query results, the delayed actions released in one pass, a projectile's shot copied
field by field, the excluded enemy of an explosion found without a search. At full load (the bots' bench) about
-18% CPU per tick; the 99th percentile is set by the Railgun's Lead Solution / Line Up search (below).

Measured costs a mechanic owner should look at
- `railgun.lineAim` and `railgun.alignShots` (`bestLine` in railgun/primary.ts): every 0.1 s, one full-range line
  query per enemy in range, O(n^2), and every railgun searches on the same tick. In the bench every 6th tick costs
  ~7 ms CPU against ~1.6 ms for the others; with the two aim hooks neutralised (measurement only) the bench mean
  falls from ~2.1 to ~0.95 ms and its p99 from ~13 to ~6 ms. Suggested: stagger the search per tower (first `at`
  offset by the tower id), and count lines with an angular sweep (sort the enemies in range by angle with their
  half-widths, then one pass) or cap the candidates.

Bots: `specialist12` (`BotPolicy.keystoneEarly`): the specialist build in a player's order, 7 points of the path, the
keystone at level 12 (one free reset if the points went elsewhere), then the rest; `specialist` is unchanged.
`RunOpts.onStep(f, ms, cpuMs)` observes every tick (fingerprints, profiling).

Known quirk kept (fixing it would change behaviour): an Action reused from the pool keeps the previous chain's
`delay` and `skip` when the new ChainSpec does not set them (ctx.chain resets the other fields with blankChain(),
which has neither key).

## Files and who owns what

| Path | Owner | What |
|---|---|---|
| `src/rpg/sim/contract.ts` | architect | read side, events, commands, the mechanic API, three worked examples |
| `src/rpg/sim/fight.ts`, `rules.ts`, `board.ts`, `waves.ts`, `registry.ts` | architect | the core |
| `src/rpg/sim/mechanics/<weapon>/` | one implementer per weapon | every `<weapon>.*` and `<weapon>+*` mechanic; listed in its `index.ts` |
| `scripts/rpg-bots.ts` | architect | bots: policies, runs, the table |
| `tests/rpg_sim.test.ts` | architect | core tests; implementers own `tests/rpg_sim_<weapon>.test.ts` |

Coverage today: 241 of 241 mechanics implemented.

## The loop

Fixed tick of 1/60 s; `frame(realSeconds)` runs as many ticks as time and speed (1, 2, 3) ask, at most 8 a
frame. One tick: wave timer and spawns, enemies move (stun, slow, shields, push), spatial buckets, healers, damage
over time, then each tower: `tick` hooks, target (`aim` hooks, hold, mode, `retarget` hooks), `modify` hooks
(live multipliers), fire at the live rate capped at 40/s (`fire` hooks), deliver. Then projectiles fly and land,
zones and links tick, the action queue runs (effects are queued, never recursive), splitters release riders, dead
things are swept, experience becomes levels. Seeded randomness only.

## The damage pipeline (one hit)

1. Amount from the shot (sheet damage x live multipliers; pierce loss or gain), or from the effect.
2. `preHit` hooks: amount, crit chance, forced crit, armour ignored, shield multiplier, amp, free pierce.
3. Crit: chance (sheet + live, at most 100%) times critMult.
4. Extra damage taken: marks of THIS tower + exposed from every tower + the hit's amp, summed, ONE cap: +100%.
5. Armour: a flat cut per hit x (1 - shred, at most 75%) x (1 - armour ignored, at most 100%), never below 25% of
   the hit. Damage over time, zones and links ignore armour.
6. Shield (the Warden's, regenerating 3 s after the last hit) absorbs first; `shieldMult` scales damage to it.
7. Health; experience credit; events; the kill (gold, kill experience); hit and crit hooks; death hooks; kill hooks.

## Statuses and the boss rule

| | stun duration | immune after | slow strength | push budget |
|---|---:|---:|---:|---:|
| ordinary | x1 | 1 s | x1 | 2 tiles |
| large (brute, splitter) | x1 | 1 s | x1 | 1.2 tiles |
| champion (every 10th wave) | x0.5 | 2 s | x0.5 | 0.6 tiles |
| boss (every 30th wave) | x0.25 | 4 s | x0.35 | 0.3 tiles |

Slows at most 60%. Burns: one per mechanic per tower per enemy (`burn`), or stacks (`dot`).

## Experience, gold and the run (numbers measured with bots: see "Balance today")

- Experience by fighting: an enemy is worth a share of its wave's experience by health; 30% of it goes to the
  wave's pool for every tower that fought in it (phase 3), of the rest damage earns 80% in proportion, the killing
  blow 20%, assists as above; a tower far below the top earns more (CATCH_UP, phase 3). A wave's experience follows `TOWER_XP` (rules.ts),
  calibrated so that the busiest tower meets the lead's pace: level 10 by wave 8, 20 by 25, 30 by 45, 40 by 70.
  Because worth is by wave, a tower placed late catches up quickly.
- Gold only from kills: a wave's kill gold is `60 x 1.04^(w-1)`, spread by kind (champion 12%, boss 30%); calling
  early pays up to 25% of the next wave's gold. Start 250 gold, gate 100.
- Tower price `100 x 1.25^(towers on the board)`, any weapon, at most 30. Selling refunds 70% of the price and 50%
  of the training; moving costs 10% of the purchase price (phase 3); respec costs `RESPEC_COST` (0).
- Training buys experience at `waveGold / towerXp` gold per point (the price per level rises with the level, as
  experience per level does), up to the level cap for any tower.
- Enemy health: `HP_SECONDS` of the expected board's direct DPS at the paced level, x `DIFFICULTY` knots, then
  x `LATE` per wave past wave 100. Armour a share of the wave's reference bullet.

## Balance today

(filled from the bot runs: see the phase 2 report.)

## Caps the fight enforces

Fire rate 40/s; range 30 units; crit 100%; armour ignored 100%; extra damage taken +100% (one cap); shred 75%;
slow 60%; area 40 targets; chains 10 jumps; pierces 12; turns 10; 24 launches per tower per tick; 96 effects per
tower per tick, 4,000 in all; 1,500 projectiles; 8 zones and 24 links per tower; 16 tags and 16 burns per enemy;
depth 6. Every refusal is counted (`stats.dropped`, `stats.droppedBy`).

## Bots

`bun scripts/rpg-bots.ts [--policy=none|casual|specialist|hybrid] [--weapon=gunner|mix] [--seeds=2] [--seed=1]
[--max=200] [--late=40] [--report] [--difficulty=1] [--json=file] [--bench]` prints a table per run: wave reached,
time, towers, levels, the wave at which the busiest tower reached levels 10, 20, 30 and 40, the first leak, the
longest starvation (an engaged tower more than 8 levels below the board's average), the extra tower of `--late`,
damage by source, drops, ms per tick. `--report` adds per run the tower levels by wave and the gold curve, and the
gate by wave for all runs; `--bench` the full-load timing (30 towers at level 40, 450 enemies, every mechanic).
Policies: `casual` (first free tile along the lane, cheapest node, never trains), `none` (places and trains, never spends a point),
`specialist` (one path row by row, its keystone, then the rest), `hybrid` (path to 4 points, the secondary at
level 8, the secondary tree, the pairing's hybrid nodes, the keystones, the rest). Training takes 30% of spending.

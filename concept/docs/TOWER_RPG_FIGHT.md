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

- Experience by fighting: an enemy is worth a share of its wave's experience by health; damage earns 80% of that
  worth in proportion, the killing blow 20%, assists as above. A wave's experience follows `TOWER_XP` (rules.ts),
  calibrated so that the busiest tower meets the lead's pace: level 10 by wave 8, 20 by 25, 30 by 45, 40 by 70.
  Because worth is by wave, a tower placed late catches up quickly.
- Gold only from kills: a wave's kill gold is `60 x 1.04^(w-1)`, spread by kind (champion 12%, boss 30%); calling
  early pays up to 25% of the next wave's gold. Start 250 gold, gate 100.
- Tower price `100 x 1.25^(towers on the board)`, any weapon, at most 30. Selling refunds 70% of the price and 50%
  of the training; moving costs 10% of the gold spent; respec costs `RESPEC_COST` (0).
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

`bun scripts/rpg-bots.ts [--policy=none|specialist|hybrid] [--weapon=gunner|mix] [--seeds=2] [--max=200]` prints a
table per run: wave reached, time, towers, levels, the wave at which the busiest tower reached levels 10, 20, 30
and 40, damage by source, drops, ms per tick. Policies: `none` (places and trains, never spends a point),
`specialist` (one path row by row, its keystone, then the rest), `hybrid` (path to 4 points, the secondary at
level 8, the secondary tree, the pairing's hybrid nodes, the keystones, the rest). Training takes 30% of spending.

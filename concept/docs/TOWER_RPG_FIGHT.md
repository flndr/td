# Tower RPG: the fight

Written by the combat architect on 2026-12-06 (phase 1: the contract and a running skeleton). For the six
mechanic implementers, the renderer and the interface builder. The types are `src/rpg/sim/contract.ts` (read
section 4 if you write mechanics), the numbers `src/rpg/sim/rules.ts`, the core `src/rpg/sim/fight.ts`.

## Files and who owns what

| Path | Owner | What |
|---|---|---|
| `src/rpg/sim/contract.ts` | architect | read side, events, commands, the mechanic API, three worked examples |
| `src/rpg/sim/fight.ts`, `rules.ts`, `board.ts`, `waves.ts`, `registry.ts` | architect | the core; implementers never edit them |
| `src/rpg/sim/mechanics/<weapon>/` | one implementer per weapon | every `<weapon>.*` and `<weapon>+*` mechanic id; list them in its `index.ts` |
| `src/rpg/sim/mechanics/examples.ts` | architect | the worked examples (`gunner.count`, `arc.charge`, `beam.focus`), compiled and tested, NOT registered; their owners may adopt them |
| `tests/rpg_sim.test.ts` | architect | core tests; implementers write `tests/rpg_sim_<weapon>.test.ts` with `createTestFight` |

The renderer and the interface import from `src/rpg/sim` (`createFight`). Coverage: `coverage(mechanics, sources)`
lists every mechanic id of the data with implemented yes or no, unknown ids, and every stat id no code reads; the
core test prints it (`bun test tests/rpg_sim.test.ts`). Today: 0 of 241 mechanics; 243 stats unread.

## The loop

Fixed tick of 1/60 s; `frame(realSeconds)` runs as many ticks as time and speed (1, 2, 3) ask, at most 8 a frame.
One tick: wave timer and spawns, enemies move (stun, slow, shields, push), spatial buckets, healers, damage over
time, then each tower: `tick` hooks, `modify` hooks (live multipliers), target (`aim` hooks, hold, targeting
mode, `retarget` hooks), fire at the live rate capped at 40/s (`fire` hooks may change, flag or cancel the shot),
deliver. Then projectiles fly and land, zones and links tick, the action queue runs, dead things are swept,
experience becomes levels. Seeded randomness only; the same seed and commands give the same fight.

Deliveries (the core's): Gunner bullet (fast, hits on arrival), Cannon shell (lobbed to where the target will be;
it can slip out), Missile (homing), Railgun line (instant, pierces), Arc bolt (instant; jumps are a mechanic),
Beam (a tick of damage / rate on the target, `rate` times a second). A fire hook may change the delivery.

## The mechanic API in one paragraph

A mechanic is one `MechanicDef.id`; the core switches it on when `Sheet.has[id]` and reads its numbers from
`Sheet.stats`. Triggers: on, off, tick, modify, aim, retarget, fire, preHit, hit, crit, kill, death (a tagged enemy
died, whoever killed it), land, chain, jump, chainEnd, full (a tag reached its threshold), inZone, linkTick,
expire. Effects: damage, explode, chain, zap, launch, repeat, stun, slow, push, burn, zone, link, per-enemy tags
(counters, marks, exposed, shred, cooldowns), shot flags, meters, visuals, queries. Propagation, free for every
implementer: (1) hit hooks see only the tower's own attacks unless they `listen` to more; (2) a mechanic that
`makes` kind X never fires on a hit whose lineage holds X (`again` allows a depth: Runaway Current, Chain
Reaction); (3) depth at most 6; (4) effects are queued, never recursive; (5) chance procs scaled by cause
(attack 1, chain 0.5, explosion 0.25, dot 0); (6) internal cooldowns per tower and per enemy; (7) budgets per
area, chain, shot, tower and tick, counted when they bite; (8) the data's caps applied by the core.

## The damage pipeline (one hit)

1. Amount from the shot (sheet damage x live multipliers; pierce loss or gain), or from the effect.
2. `preHit` hooks: amount, crit chance, forced crit, armour ignored, shield multiplier, amp, free pierce.
3. Crit: chance (sheet crit + live, at most 100%) times critMult.
4. Extra damage taken: marks of THIS tower + exposed from every tower + the hit's amp, summed, then ONE cap: +100%.
5. Armour: a flat cut per hit (so the Gatling's trade-off is real), x (1 - shred, at most 75%) x (1 - armour
   ignored, at most 100%), never below 25% of the hit. Damage over time, zones and links ignore armour.
6. Shield (the Warden's, regenerating 3 s after the last hit) absorbs first; `shieldMult` scales damage to it.
7. Health; experience credit; events; hit and crit hooks; on a kill: gold, kill experience, kill hooks, death
   hooks, links of the dead end.

## Statuses and the boss rule

Stun (cannot move), slow (at most 60%), push-back (a lifetime budget per enemy), burn (one per mechanic per tower
per enemy, stronger and longer win), marks, exposed, shred (tags with a role). After a stun ends, an enemy cannot be
stunned again for a while, so stun-locks become rhythms:

| | stun duration | immune after | slow strength | push budget |
|---|---:|---:|---:|---:|
| ordinary | x1 | 0.5 s | x1 | 2 tiles |
| large (brute, splitter) | x1 | 0.8 s | x1 | 1.2 tiles |
| champion (every 10th wave) | x0.5 | 2 s | x0.5 | 0.6 tiles |
| boss (every 30th wave) | x0.25 | 4 s | x0.35 | 0.3 tiles |

## Experience and gold (first numbers; phase 2 tunes them with bots)

- A tower earns experience by fighting: each enemy is worth a share of its wave's experience by health; damage
  dealt earns 80% of that worth in proportion (overkill earns nothing), the killing blow the other 20%.
- A wave's experience is what `125 x 1.03^(w-1)` per tower gives the towers we expect on the board
  (`2 + w/6`, at most 24). Pace of a tower that fights all the time with an average share: **level 10 at wave
  11, level 20 at wave 32, level 30 at wave 62, level 40 at wave 97** (68,400 experience from 1 to 40 with
  `RULES.xpToNext`; the comment in `data/rules.ts` says about 77,000).
- Gold comes from kills only: a wave's kill gold is `60 x 1.04^(w-1)`, spread by kind (a champion 12% of its
  wave, the boss 30%). Calling a wave early pays up to 25% of its gold. Start: 250 gold, gate 100.
- Tower price: `100 x 1.25^(towers on the board)`, the same for every weapon; at most 30 towers. Selling refunds
  70% of the price and 50% of the training gold; the experience is lost.
- Training buys experience: gold per point = one wave's kill gold per one average tower's experience of that
  wave (0.5 gold per point at wave 1, 0.85 at wave 60, 2 at wave 150). With about half the gold going to towers,
  a player has 4 towers at wave 10, 9 at 30, 15 at 60, 22 at 100.
- Enemy health: a wave holds 20 seconds of the expected board's direct DPS at the paced level, times a difficulty
  (0.5 at wave 1, 0.7 at 10, 0.9 at 30, 1 at 60, 1.15 at 100), then +2.5% a wave past 100, when towers stop
  growing in level: the gate falls in the end. Armour is a share of the wave's reference bullet (brute 35%,
  champion 25%, boss 30%). Enemies per wave: the old budget, at most 20 (wave 1) to 420 (wave 80); spawning holds
  at 450 alive.

## What is reused from the old game, and what is left

Copied and adapted into `src/rpg/sim/` (nothing imported from `src/game.ts`): the lane and its sampling
(`path.ts`), waypoints and scenery tiles (they match the Future board art), the wave recipe (themes, kinds,
packs, unlock waves, champions every 10), the seven enemy kinds with their speeds, radii, packs, shields,
splitters and healers (health and gold now come from the fight's own curves), the spatial buckets and line
queries, early calls, the road rule, the hard cap, the old status ideas (strongest slow wins, push budgets, boss
factors). Left behind: ages and world clock, perks and items, meta upgrades, machines and modules, tracks and
tiers, the eight old families and their abilities, Rally boosts, Treasury income, the old armour and health
curves, saves (phase 2 writes a new one).

## Caps the fight enforces

Fire rate 40/s; range 30 units; crit 100%; armour ignored 100%; extra damage taken +100% (one cap); shred 75%;
slow 60%; area 40 targets; chains 10 jumps; pierces 12; turns 10 (the Missile designer's limit); 24 launches per
tower per tick; 96 effects per tower per tick, 4,000 in all; 1,500 projectiles; 8 zones and 16 links per tower;
16 tags per enemy; depth 6. Every drop is counted in `stats.dropped`.

## Phase 2 (the core)

Real flight (missile steering, bullets that can miss, pierce in flight, shells along the lane), splitters, the
Arc bolt honouring pierce, saves at wave start, performance (no copies in hot loops, pooled zones and links), bots
to set the curves (specialists against hybrids, weapon against weapon), and every core question below.

## Open questions for the lead

1. Experience by damage share means a tower that only slows or marks earns little. Keep it, or give every tower
   in range of a kill a small share?
2. Areas: no falloff, 40 targets at most (the old game cut damage beyond 8 targets). Power fantasy first?
3. The one cap on extra damage taken: +100%?
4. The boss rule numbers above, and stun immunity for ordinary enemies (0.5 s) so Autocannon and Overload cannot
   hold a crowd forever.
5. Respec: free now (the prototype's rule). Price for the game?
6. Training: may it raise a tower above the highest level any tower reached by fighting? (No limit now.)
7. Run end: +2.5% enemy health a wave after wave 100. Which wave should a strong run reach: 150?
8. A Beam's fire rate only sets its tick rate (the edit's question 3): the fight keeps it so; nodes that raise a
   Beam's fire rate add hits for counters, not damage.
9. Targeting modes: first, last, strong, near. Keep the old "thickest"?
10. Moving towers (the old game had it for 10% of the gold): wanted?

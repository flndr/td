# The Arc mastery for other implementers (what `<weapon>+arc` pairings can rely on)

Owner: the Arc implementer. Code: `tags.ts` (ids), `shared.ts` (helpers), `secondary.ts` (the s:arc mechanics).
These ids and function names are stable. Import from `../arc/tags` and `../arc/shared`.

## Ids

| What | Id | Where |
|---|---|---|
| charge an enemy holds from one tower | tag `arc.charge` (perTower, max `arc.chargeMax`, view `charge`, forgotten 4 s after the last add) | `CHARGE` in tags.ts |
| the once-a-second guard | tag `arc.charge.spent` (perTower) | `SPENT`, `DISCHARGE_GUARD` = 1 s |
| the discharge hit | cause `'discharge'`, `Hit.name` `'arc.charge'` | `CHAIN_DISCHARGE` |
| the jumps of a discharge | `ctx.chain` named `'arc.charge'`, cause `'chain'` (ChainSpec / Jump / ChainEnd `.name`, event `chain` `.name`) | `CHAIN_DISCHARGE` |
| the jumps of Jumping Hits (`arc.jump`) | chain named `'arc.jump'` | `CHAIN_HIT` |
| the Arc's own bolt jumps (primary weapon only) | chain named `'arc.chain'` | `CHAIN_BOLT` |

Do not declare `arc.charge` yourself; import `CHARGE`. (Declaring it with exactly the same definition gives the same
handle, a different one throws.)

## The s:arc mechanics and the stats they read, and when

- **`arc.charge`** (your gateway grants it). `makes: 'discharge'`, `again: 'arc.cascadeDepth'`.
  Listens to `attack`, `repeat`, `projectile`, `explosion`: every such hit of the tower adds `arc.chargePerHit`
  (read at the hit) to the enemy, never above `arc.chargeMax` (read at the add). A Cannon blast charges every enemy
  in it; a pierce charges every enemy pierced. Hits whose lineage already holds `discharge` (the jumps of a
  discharge, an explosion a discharge set off) do not charge, by rule 2, unless the depth is within
  `arc.cascadeDepth`.
  Its `full` hook (only for the tag `arc.charge`) discharges the enemy, whoever filled the charge.
- **A discharge** (what `discharge()` does, read at the moment it happens): if the enemy is outside the guard
  (`arc.charge.spent`, 1 s per enemy and tower), its charge is set to 0; it takes
  `damage x arc.discharge / 100` (the SHEET damage, no live multipliers) as cause `'discharge'`, name
  `'arc.charge'`; and a `ctx.chain` named `'arc.charge'` (cause `'chain'`) leaves it: `arc.jumps` jumps,
  range `units(arc.jumpRange)`, each jump `arc.jumpShare / 100` of the discharge. The chain is queued before the
  damage, so a discharge that kills still jumps. It also emits event `'effect'` named after the calling mechanic
  at the enemy (r = jump range in tiles); the core has no ctx call for the `'discharge'` event type (asked for).
- **`arc.shock`**: listens to `discharge`: every discharge hit of the tower (yours too, if you deal it with cause
  `'discharge'`) stuns its enemy for `arc.shockTime`.
- **`arc.conduction`**: a `jump` hook on EVERY chain of the tower (any name): the enemy a jump reaches gets
  `arc.chargePerHit x arc.conductShare / 100`. Conduction alone never completes a charge (it stops a hair short of
  full), so a jump-reached enemy discharges at its next hit.
- **`arc.chainReaction`** (Runaway Current): `makes: 'discharge'`, `again: 'arc.cascadeDepth'`, `order: 1` (after
  Conduction): an enemy a jump has brought to full discharges at once. The first discharge comes from a hit; at
  most `arc.cascadeDepth` more follow in a row (rule 2 with `again`).
- **`arc.capacitor`**: numbers only (its keystone's mods on `arc.chargeMax`, `arc.discharge`, `arc.jumps`,
  `arc.shockTime`; it also grants `arc.shock`); it writes the target's stored charge to the tower's `charge` meter.
- **`arc.jump`**: every hit of the tower's attack and repeats starts a chain named `'arc.jump'`: `arc.jumps` jumps
  within `arc.jumpRange`, each `arc.jumpShare` of the hit (before armour, crit included). NOTE: no node in the data
  grants `arc.jump` today.

## How a pairing uses it (`import { ... } from '../arc/shared'`)

- **Add charge from your own trigger** (a field tick, a blast, an arc): `addCharge(ctx, e, amount)`; one hit's worth
  is `chargePerHit(ctx)`. Fill at once (Thunderstrike, Overload Rounds): `fillCharge(ctx, e)`. Reaching
  `arc.chargeMax` calls the `full` hooks of your tower with YOUR hook's lineage: `arc.charge` then discharges it if
  that lineage holds no `discharge` (or the depth is within `arc.cascadeDepth`). Charge is per tower.
- **Discharge yourself**: `discharge(ctx, e, { mult, jumps, rangeMul, shieldMult, force })` from any hook. The effects
  belong to YOUR mechanic (your `makes` / `again` guard them; declare `makes: 'discharge'`), but the hit is cause
  `'discharge'` named `'arc.charge'` and the chain is named `'arc.charge'`, so Shock, Conduction, Runaway Current and
  every observer treat it as an Arc discharge. Returns false inside the 1 s guard. Thunderstrike: crit hook ->
  `discharge(ctx, hit.enemy, { rangeMul: 2, force: true })` (or `fillCharge` and let arc.charge do it, without
  the range). Shockbreaker: a `preHit` with `listens: ['discharge']` and `hit.name === 'arc.charge'` that sets
  `hit.shieldMult`, or pass `shieldMult` when you call `discharge`.
- **Discharges that set off discharges by your own rule** (Thunderstorm): write a mechanic with
  `makes: 'discharge'`, `again: <your depth>` and a `full` hook (filter `tag.key === CHARGE.key`) that calls
  `discharge(ctx, e)`; jumps that fill use `conduct(ctx, e, true)` (or `addCharge`). The guard tag keeps every
  enemy to one discharge a second whichever mechanic discharges it.
- **Make your own effect count as a jump**: use `ctx.chain` (cause `'chain'`): every jump of it runs the tower's
  `jump` hooks, so Conduction, Runaway Current and the Arc's link and tether mechanics see it. A `ctx.zap` does NOT
  run jump hooks: after a zap call `conduct(ctx, e)` yourself if Conduction should apply
  (`if (ctx.has('arc.conduction'))`). Use the Arc's numbers: `arc.jumps`, `units(ctx.stat('arc.jumpRange'))`,
  `arc.jumpShare / 100`.
- **Make your own effect count as a discharge**: deal it with cause `'discharge'` (Shock stuns it; observers with
  `listens: ['discharge']` see it), or simply call `discharge()`.
- **Observe discharges**: a `hit` hook with `listens: ['discharge']` and `hit.name === 'arc.charge'` (one per
  discharge, on the discharged enemy, `hit.amount` = the discharge); `chain` / `jump` / `chainEnd` hooks with
  `spec.name === 'arc.charge'` for its jumps (a `chain` hook may change jumps, range, share, fork, pierce before it
  runs).
- **Chains from an enemy that dies**: the core runs a chain only from a live enemy, and drops a queued chain whose
  start died before it ran. `startChain(ctx, origin, spec, dying?)` chains from `origin`, or, if it is dead (pass
  `dying = hit.killed` in a hit hook: the core removes a killed enemy only after the hit hooks), makes the first
  jump as a `ctx.zap` from its place to the nearest live enemy in range and runs the chain on from there with one
  jump fewer. `startChainAt(ctx, x, y, spec, exclude?)` does the same from a point.
- Helpers: `chargeOf(ctx, e)`, `conduct(ctx, e, fill?)`, `conductedFull(ctx, e)` (conduction has brought it to
  full), `hitDamage(hit)` (amount x crit multiplier), `startChain`, `startChainAt`, `perTower(make)`,
  `ref` / `live` (enemy references that survive pooling).

On Missile and Beam primaries nothing in the data grants `arc.charge` (their gateways grant their own mechanic), so
the Charge path of s:arc (Static Build-Up, Heavy Discharge, Shock, Capacitor Burst) and Conduction only work there if
the pairing adds charge itself (`addCharge`) and something discharges (`discharge` in its own `full` hook).

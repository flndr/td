# The Arc mastery for other implementers (what `<weapon>+arc` pairings can rely on)

Owner: the Arc implementer. Code: `tags.ts` (ids), `shared.ts` (helpers), `secondary.ts` (the s:arc mechanics).
These ids and function names are stable. Import from `../arc/tags` and `../arc/shared`.
Updated for the core's phase 2 and the data fix (TOWER_RPG_DATAFIX.md).

## Ids

| What | Id | Where |
|---|---|---|
| charge an enemy holds from one tower | tag `arc.charge` (perTower, max `arc.chargeMax`, view `charge`, forgotten 4 s after the last add) | `CHARGE` in tags.ts |
| the discharge guard | tag `arc.charge.spent` (perTower), lasting `arc.dischargeGuard` seconds | `SPENT` |
| the discharge hit | cause `'discharge'`, `Hit.name` `'arc.charge'`; event `'discharge'` | `CHAIN_DISCHARGE` |
| the jumps of a discharge | `ctx.chain` named `'arc.charge'`, cause `'chain'` (ChainSpec / Jump / ChainEnd `.name`, event `chain` `.name`) | `CHAIN_DISCHARGE` |
| the Arc's own bolt jumps (primary weapon only) | chain named `'arc.chain'` | `CHAIN_BOLT` |
| lineage bit of a jump | `1 << CAUSES.indexOf('chain')` | `CHAIN_BIT` in shared.ts |

Do not declare `arc.charge` yourself; import `CHARGE`. (Declaring it with exactly the same definition gives the same
handle, a different one throws.) `arc.jump` (Jumping Hits) and `CHAIN_HIT` are gone: the data removed the mechanic.

## Which primaries have it

Every pairing with the Arc as secondary grants `arc.charge` in its gateway, with `arc.chargePerHit` scaled to its hits
in that pairing's gateway (each owner's number; at round 2: gunner x1, cannon x2 on the few it charges itself,
railgun x2, missile x3, beam x0.1). On a Beam every tick is a hit (10 a second at 1 charge):
a target fills in 10 s and its discharge is `arc.discharge` % (150%) of the Beam's Damage, which is per SECOND, so
about 15% of the beam's damage over those 10 s, what a discharge is worth on a Gunner.

## The s:arc mechanics and the stats they read, and when

- **`arc.charge`**. `makes: 'discharge'`, `again: 'arc.cascadeDepth'`.
  Listens to `attack`, `repeat`, `projectile`, `explosion`: every such hit of the tower adds `arc.chargePerHit`
  (read at the hit) to the enemy, never above `arc.chargeMax` (read at the add). **Round 2 (the lead's ruling 5):
  one explosion charges at most `arc.areaCharge` enemies (base 3: the first it hits, per `Hit.group`), one piercing
  shot the target and the next enemies up to `arc.areaCharge` in all (`Hit.pierced` below it)**; a beam tick charges
  its target; a killing hit's charge still counts. A pairing that wants other enemies charged adds it itself with
  `addCharge` (the Cannon's Conductive Shrapnel does, on its nearest few). Hits whose lineage already holds `discharge` do not charge (rule 2), unless the depth
  is within `arc.cascadeDepth`.
  Its `full` hook (only for the tag `arc.charge`) discharges the enemy, whoever filled the charge, EXCEPT when the
  charge was completed through a jump (`ctx.lineage` holds `'chain'`): such an enemy waits for its next hit (any add
  at or above the threshold calls `full` again), or Runaway Current discharges it at once. An explosion set off by
  a jump counts as part of that jump.
- **A discharge** (what `discharge()` does, read at the moment it happens): if the enemy is outside the guard
  (`arc.charge.spent`, `arc.dischargeGuard` seconds per enemy and tower), its charge is set to 0; it takes
  `damage x arc.discharge / 100` (the SHEET damage, no live multipliers) as cause `'discharge'`, name
  `'arc.charge'`; the event `'discharge'` carries that amount (`ctx.discharge`); and a `ctx.chain` named
  `'arc.charge'` (cause `'chain'`) leaves it: `arc.jumps` jumps, range `units(arc.jumpRange)`, each jump
  `arc.jumpShare / 100` of the discharge. A discharge that kills still jumps (the core starts a chain where a dead
  origin stood).
- **`arc.shock`**: listens to `discharge` and stuns for `arc.shockTime` on Arc discharges only: hits of cause
  `'discharge'` named `'arc.charge'` (every `discharge()` call, yours included). Other stored-energy hits (the
  Beam's Capacitor pulses `'beam.capacitor'`, Snap Line) do not stun through Shock.
- **`arc.conduction`**: a `jump` hook on EVERY chain of the tower (any name): the enemy a jump reaches gets
  `arc.chargePerHit x arc.conductShare / 100`, up to full. A charge completed that way is "filled by a jump" (above).
- **`arc.chainReaction`** (Runaway Current): `makes: 'discharge'`, `again: 'arc.cascadeDepth'`: its `full` hook takes
  exactly the charges completed through a jump and discharges them at once. `arc.cascadeDepth` counts discharges
  AFTER the first: a hit-filled discharge's jumps fill at depth 1, then 2, then 3. Thunderstorm (gunner+arc) adds to
  `arc.cascadeDepth` too (the data caps it at 5).
- **`arc.capacitor`**: numbers only (its keystone's mods on `arc.chargeMax`, `arc.discharge`, `arc.jumps`,
  `arc.shockTime`; it also grants `arc.shock`); it writes the target's stored charge to the tower's `charge` meter.

## How a pairing uses it (`import { ... } from '../arc/shared'`)

- **Add charge from your own trigger** (a field tick, a blast, an arc): `addCharge(ctx, e, amount)`; one hit's worth
  is `chargePerHit(ctx)`. Fill at once (Thunderstrike, Overload Rounds): `fillCharge(ctx, e)`. Reaching
  `arc.chargeMax` calls the `full` hooks of your tower with YOUR hook's lineage: `arc.charge` discharges it unless
  that lineage holds `'chain'` (then: next hit, or Runaway Current) or holds `discharge` beyond `arc.cascadeDepth`.
- **Discharge yourself**: `discharge(ctx, e, { mult, jumps, rangeMul, shieldMult, force })` from any hook. The effects
  belong to YOUR mechanic (your `makes` / `again` guard them; declare `makes: 'discharge'`), but the hit is cause
  `'discharge'` named `'arc.charge'` and the chain is named `'arc.charge'`, so Shock, Conduction, Runaway Current and
  every observer treat it as an Arc discharge. Returns false inside the guard. Shockbreaker: a `preHit` with
  `listens: ['discharge']` and `hit.name === 'arc.charge'` that sets `hit.shieldMult`, or pass `shieldMult`.
- **Discharges that set off discharges by your own rule** (Thunderstorm): in your `jump` hook,
  `conduct(ctx, j.to)` then `if (conductedFull(ctx, j.to)) discharge(ctx, j.to)`, or a `full` hook that checks
  `viaJump(ctx)`; declare `makes: 'discharge'` and `again: 'arc.cascadeDepth'`. The guard tag keeps every enemy to
  one discharge per `arc.dischargeGuard` whichever mechanic discharges it.
- **Make your own effect count as a jump**: use `ctx.chain` (cause `'chain'`): every jump of it runs the tower's
  `jump` hooks, so Conduction and the Arc's link and tether mechanics see it. A `ctx.zap` does NOT run jump hooks:
  after a zap call `conduct(ctx, e)` yourself if Conduction should apply (`if (ctx.has('arc.conduction'))`). Use the
  Arc's numbers: `arc.jumps`, `units(ctx.stat('arc.jumpRange'))`, `arc.jumpShare / 100`.
- **Make your own effect count as a discharge**: call `discharge()`; a hit of cause `'discharge'` with another name is
  seen by observers but is not an Arc discharge (Shock ignores it).
- **Observe discharges**: a `hit` hook with `listens: ['discharge']` and `hit.name === 'arc.charge'` (one per
  discharge, on the discharged enemy, `hit.amount` = the discharge); `chain` / `jump` / `chainEnd` hooks with
  `spec.name === 'arc.charge'` for its jumps (a `chain` hook may change jumps, range, share, fork, pierce, delay,
  skip before it runs).
- **Chains from an enemy that died**: plain `ctx.chain` (the core starts it where the enemy stood). `startChain(ctx,
  origin, spec)` is kept as a thin wrapper of `ctx.chain` for code that imports it; its fourth argument is ignored.
- Helpers: `chargeOf(ctx, e)`, `conduct(ctx, e)` (its old `fill` argument changes nothing), `conductedFull(ctx, e)`
  (holds a full charge), `viaJump(ctx)` (the hook handles something that came through a jump), `hitDamage(hit)`
  (amount x crit multiplier), `startChain`, `perTower(make)`, `ref` / `live` (enemy references that survive
  pooling).

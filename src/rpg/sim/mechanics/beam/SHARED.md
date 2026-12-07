# The Beam mastery's Lock: what other implementers can rely on

Owner: the Beam mechanic implementer. Code: `src/rpg/sim/mechanics/beam/lock.ts` (import from there). Tests:
`tests/rpg_sim_beam.test.ts`, "Beam mastery: the shared Lock" (runs on all five other primaries). The ids and
function names below are stable.

Lanes rebuild (concept/docs/TOWER_RPG_LANES.md): `s:beam` is only its gateway now ("Lock-on", grants `beam.lock`).
The nodes named below (Residual Lock, Concentrate, Singularity Lens, Split Focus, Overfocus, Lock Mark, Lock Heat)
are gone; their stats and mechanics stay in the data and in `lock.ts` for this round, so a pairing may still move
`beam.lockKeep`, `beam.lockPower` ... with its own mods or grant those mechanics. The lead removes what no pairing
uses once all five conversions are in.

## What the Lock is

- `beam.lock` (the s:beam gateway) is on every tower with the Beam mastery, whatever its primary.
- While the tower has a target (`ctx.target`), its Lock fills linearly over `beam.lockTime` seconds, from 0 to 1.
  Time on target counts, not hits: a slow Cannon locks as fast as a Gatling.
- A target switch (a `retarget` that leaves a target: left range, switched, or died; on a death the core passes
  `from = null` with `why === 'died'`) keeps `beam.lockKeep` % of the fill (0 without Residual Lock). Going idle (no target) keeps that share until the next target; it is not cut
  twice. Singularity Lens (`beam.singularity`) keeps nothing on a switch. Split Focus (`beam.splitFocus`) remembers
  the Lock on up to `beam.lockTargets` - 1 other enemies: coming back to one resumes its Lock (the larger of that
  and what the switch kept). The remembered Lock does not grow.
- The fill lives on the tower: `ctx.tower.lock` (TowerView.lock, 0..1) for the CURRENT target, brought up to date
  in beam.lock's tick, which runs before every pairing's hooks (order -20). Each tick the owner reads the meter back,
  so a push is carried on. It survives level-ups and node purchases (the core keeps meters on a new sheet).
- It is also on the enemy: the per-tower tag `beam.lock` (`LOCK`, max 1, view 'lock') holds this tower's fill on
  its target (and on the enemies Split Focus remembers), so EnemyView.lock and ST_LOCKED show it. Read it with
  `lockOn(ctx, e)`; do not write it.
- FULL: when the fill reaches 1 the core runs the `full` hook of every mechanic of that tower ONCE per fill, with
  the tag `beam.lock` and the target (it is not repeated while the Lock stays full; a switch that keeps a full Lock
  is not a new fill). Filter with `isLock(tag)` (or `tag.id === LOCK_ID`): other tags with a max call the same hook.
- What a full Lock (or the fill) GIVES on your primary is your pairing's. Scale it by `lockPower(ctx)`
  (`beam.lockPower` / 100: Concentrate, Singularity Lens and Split Focus change it).

## Functions (all take your ctx)

| Function | Returns / does |
|---|---|
| `lockFill(ctx)` | the fill on the current target, 0..1 (same as `ctx.tower.lock`) |
| `lockFull(ctx)` | `true` at full Lock |
| `lockPower(ctx)` | Lock strength as a factor (1 = 100%) |
| `lockTime(ctx)`, `lockRate(ctx)` | seconds to fill, and 1 / that: for a Lock of YOUR OWN (an emitter's, a pierce's, a tether's), add `lockRate(ctx) * seconds` and call 1 full |
| `lockOn(ctx, e)` | this tower's Lock on enemy e (current target or remembered by Split Focus), else 0 |
| `lockBefore(ctx)` | the fill just before the last switch (before lockKeep cut it) |
| `pushLock(ctx, share)` | adds to the current fill (Rolling Lock: `pushLock(ctx, killLock / 100)`) |
| `setLock(ctx, fill)` | sets the current fill (Lock Relay: `setLock(ctx, lockBefore(ctx))` when `why === 'died'`) |
| `isLock(tag)`, `LOCK_ID`, `LOCK` | the Lock tag |

Pushing: the owner reads the tower's value back at its next tick and carries on from there. To give the NEXT target
Lock after a kill or a death, push in your `retarget` hook (pairings run after beam.lock's own switch rule); a push
in a kill hook happens before the switch and is cut by lockKeep. A push may make the Lock full: the `full` signal
then comes at beam.lock's next tick.

RULED (data fix): with Singularity Lens a switch keeps NOTHING and nothing gives the Lock back. Its retarget hook
runs after every other (`orders.retarget` 1000) and empties the Lock again, so a Lock Relay, Rolling Lock or any
push in a retarget hook has no effect on that switch (pushes at other moments, e.g. a kill while staying on the
target, still count).

## The mastery's own nodes (they work on every primary; not scaled by lockPower)

- `beam.overfocus`: at full Lock, the attack's damage x (1 + beam.overfocus / 100) (a live modifier: every hit
  the attack makes).
- `beam.lockMark`: at full Lock, the target carries the shared exposed tag `beam.lockMark` (+beam.markAmp from
  every tower, under the one cap), refreshed each tick, gone 0.25 s after the Lock stops being full.
- `beam.lockHeat`: at full Lock, each hit of the attack on the target adds a burn of beam.lockBurn % of the damage
  it dealt, over `beam.lockBurnTime`; the burns stack (`ctx.dot`, name 'beam.lockHeat', sets the burning status;
  hits are pooled per enemy into one stack every 0.5 s).

## Other things the Beam's folder offers (same file / index.ts)

- `import { ... } from '../beam/lock'` (or `'../beam'`): everything in the table above.
- Pulses, focus and beam contact are the Beam's own (primary.ts): a Capacitor pulse is cause `'discharge'`, name
  `'beam.capacitor'`; a Pulsed Laser tick is cause `'attack'` with the shot flag `'beam.pulse'`; Spill and Sweeping
  Laser hits are cause `'effect'`, names `'beam.spill'` / `'beam.sweepingLaser'` (Spill reaches at most
  `beam.spillTargets` enemies, the nearest to the target); Overcharge jumps are cause `'effect'`, name
  `'beam.overcharge'` (a jump that kills jumps on, up to `beam.overchargeJumps`).
- A Capacitor pulse is NOT an Arc discharge: a mechanic that listens to `'discharge'` and means the Arc's should
  filter `hit.name === 'arc.charge'` (the data fix asks arc.shock to; Overload Discharge's hit on its target and its
  arcs are cause 'chain', name 'beam+arc.discharge', and emit the 'discharge' event only for drawing).
- beam+arc grants `arc.charge` (charge per hit x0.1): every beam tick charges its target through the Arc owner's
  mechanic; the Beam's arcs are `ctx.chain`s (names 'beam+arc.ion', 'beam+arc.web', 'beam+arc.pulseArcs',
  'beam+arc.discharge'), so Conduction and Runaway Current see their jumps.

## Not provided

- No per-emitter / per-pierce / per-tether Lock: keep your own tag (with `view: 'lock'` if you want it drawn) and
  fill it with `lockRate(ctx)`.
- The Lock never decays while idle; it only changes on a switch.

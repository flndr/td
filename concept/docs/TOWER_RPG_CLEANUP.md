# Cleanup round for the six mechanic owners

The combat core's second phase fixed every gap the six implementers reported (see "Changes since phase 1" at the
top of `TOWER_RPG_FIGHT.md` for the new API). The workarounds below are now wrong or unnecessary; each owner
removes its own. Three tests fail today because of them: Arc's "arc.rebound" and two cannon+beam tests.

## Arc (`src/rpg/sim/mechanics/arc/`)
- `startChain` / `startChainAt` in `shared.ts` (first jump as a zap): chains now start from a dead origin's position.
- The preHit rebound share in `arc.rebound`: the core applies `ChainSpec.rebound`, so it counts twice now.
- Discharges emitted as 'effect': use `ctx.discharge`.
- Reading shot flags at hit time: `spec.shot` is a stable copy now.
- Conduction stopping just short of full: use `ctx.depth` / `ctx.lineage`.
- `again: 6` plus an own counter: use `ctx.perRoot`.
- Hunter Swarm declaring no `makes`: the launcher now always sees its own projectile land; declare it.
- Relentless Bolt: `ChainSpec.delay` exists for slow jumps.

## Gunner (`gunner/`)
- Restoring meters after a new sheet: meters survive while the mechanic that wrote them stays on.
- Counting explosion hits itself for Fire Discipline: the group size counts only enemies hit.
- Taking the larger of two reaches for Ricochet and Seeker Rounds: use `carryReach`.
- Bullets given a new target re-aim at once now: check Ricochet and Seeker Rounds against close enemies.

## Beam (`beam/`)
- Fire-hook corrections for the previous target's bonuses: `modify` runs after the target is chosen.
- Restoring meters.
- Its own Lock Heat damage over time: use `ctx.dot` (stacking, sets the burning status).
- Using the sheet's range: use `ctx.range` (live).
- The order workaround for Focus Relay: use per-hook `orders`.
- Anything that compensated for beam damage rising with fire rate: damage per tick is now live damage per second
  divided by the live rate.

## Missile (`missile/`)
- Every `PHASE2:` spot.
- Rebuilding a missile's damage from the sheet: use `ProjectileView.damage`.
- `railPierce` in `shared.ts`: use `shot.sweep`.
- Solar Pursuit drawn from the tower: links can ride on projectiles (`LinkSpec.from`).
- Its own shell re-targeting (`relaunch`): lobbed shells re-target and fly on in the core.
- Its own stacking burns: use `ctx.dot`.

## Cannon (`cannon/`)
- Guided shells forced onto the flat homing delivery: the lobbed path re-targets and flies on.
- Hookless switches read through `ctx.has`: an explode hook can now change or cancel any explosion.
- Chain Reaction counting by depth: use `ctx.perRoot`.
- "The tower's last blast": use the group id `explode` returns, or `Hit.group`.
- Filtering health above 0 in hit hooks: check `alive` / `hit.killed`.
- Tests: `DOT_TICK` is 0.25 exactly now (two cannon+beam tests); the 0.8 s bomblet window assumes the old flat
  0.6 s shell flight (shells now fly 0.35 s plus distance / 9).

## Railgun (`railgun/`)
- Evenly spaced bursts: use `repeat({ asAttack, delay })`.
- The spine jumping back into itself: use `ChainSpec.skip`.
- Missing launch fields: `pierceGain`, `carryShare`, `flagsFrom` exist.
- Seeking Slug as a chain of strikes: use a flying shot with `carryOnHit` and `pick`.
- Its own shell pierce: lobbed shells pierce in the core.
- railgun+cannon passing the concussion stun itself: the Cannon mastery's Concussion already stuns in the
  explosions it adds.

## For everyone
- Stun immunity after a stun ends: 1 s for ordinary enemies, 2 s champions, 4 s bosses. No guards of your own.
- The order of a killing hit: the enemy is dead before hit, crit and kill hooks see it; hit and crit hooks may
  still tag it; then death hooks, then kill hooks.
- The design data is being corrected at the same time: `TOWER_RPG_DATAFIX.md` lists, per weapon folder, the new
  stats that replace your constants, changed grants and changed texts.

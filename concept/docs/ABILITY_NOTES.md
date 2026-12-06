# Notes from the ability agents

Collected by the lead from each family agent's final report. Three audiences: the simulation core (what each family module needs from `game.ts` and the framework), the renderer (which one-shot effects and persistent marks each family emits), and the balance pass (each author's worries). This file grows as families finish; the heading of each section says when it was added.

## For the simulation core

### All families
- `tests/abilities_framework.test.ts` "harness > drives hooks of a tier defined at test time" assumed stub modules: it expects `multi` 0 for a tower with Shooter Volley 1, but Double Shot now really adds one. Use a tier without a `stats` hook, or expect 1.
- `hurt()` must keep running `kill` hooks for hits flagged `F_NOHOOK`, as the harness does (Shooter's Shrapnel counts bounce kills this way; Storm copes either way).
- Harness bug: `ctx.freeShot` runs the shot hooks twice (once inside `H.fire`, once more with `free = true`).
- `dynRate` has more than one writer: Shooter's Wind-Up sets `t.dynRate = 1 + spin`; Rally tiers may write a receiving tower's `dynRate` too. Split it per source or multiply separate fields, so they cannot overwrite each other.
- `MAX_MULTI = 8` is private to `game.ts`; Shooter copied it locally. Export it from the framework.
- `e.mark = ctx.shotMark` is written by family fire functions on every enemy they hit; `api.ts` does not list that field as ability-writable. Make it official.

### Plague (done)
- `zoneTick(t, z, hits, n, ctx)` must be called for pools (`z.kind === 'pool'`), after the core's own poison for that tick; hits may include enemies the tick just killed.
- `s.linger` must be used as the poison linger time in the pool part of `zoneStep`.
- Zones of kind `cloud` and `miasma` belong to the family: `until = Infinity`, `dps = base = 0`; the core must not poison through them, damage through them or expire them; the Miasma zone is outside the pool cap.
- New pools need `z.d = -1`; Creeping Slick registers pools on the lane and writes `z.d`.
- `processQueue` must call the family `onDeath` while any tower owns `plague.flood.3`.
- Movement: walk backwards while `time < e.stumbleUntil`, charged to the push budget. Menders heal only up to the enemy's current (possibly shrunken) `maxHp`.
- Pool recycling at the cap: pools of a tower owning `plague.flood.4` (Bog) go last.
- Note: Miasma does NOT replace throwing (FINAL.md and the data say "as well as"); the tower keeps lobbing and also has a permanent cloud.

### Shooter (done)
- See "All families" for `dynRate`, `kill` hooks under `F_NOHOOK`, `MAX_MULTI`, `e.mark`.
- Shrapnel relies on `listensDeaths` for the core to queue every death; it does not call `ctx.defer`.
- The module coalesces its own tracers (one batch per tower per 1/30 s; above 15 shots a second one batch per 0.08 s). Coalescing again in the core or renderer is harmless. A real `fx.stream(...)` would be better than batches.
- `ctx.line()` is called once per piercing projectile (up to three per shot): it must scan only nearby buckets.

### Storm (done; one call site needed)
- Static Charge's arcs need this call in `hurt()`, after the hit hooks:
  ```ts
  import { stormChargeArc } from './abilities/storm';
  // stormChargeArc(e: SimEnemy, src: SimTower | null, taken: number, ctx: AbilityCtx): void
  if (e.chargeSrc !== 0 && this.time < e.chargedUntil && src && src.id !== e.chargeSrc && !(flags & F_NOHOOK))
    stormChargeArc(e, src, taken, ctx);
  ```
  It counts against the current shot's 48-hit cap and does not start a new shot.
- `ctx.towerById` should be O(1) or close; the arc calls it once per qualifying hit.
- Leaping Arc's kill sparks make the core queue every death while such a Storm exists (bounded by the queue cap).

## For the renderer: effects and marks by tier

One-shot effects arrive as `fx.ability(tierId, x, y, x1, y1, r, src)`.

### Plague
| Tier id | What should be seen |
|---|---|
| `plague.carrier.1` | a dart from the tower (x, y) to the new carrier (x1, y1); r = the carrier's cloud radius |
| `plague.carrier.4` | the haze leaping from a corpse to a new host |
| `plague.flood.3` | a bloom where an enemy died inside a pool; r = the pool's new radius |
| `plague.corrosion.4` | the Miasma cloud appearing around the tower |
Persistent: `t.meter` = Patient Zero timer; zones of kind `cloud` (they follow a carrier) and `miasma` stay on the board; carriers have the `SM_CARRIER` status mark.

### Shooter
| Tier id | What should be seen |
|---|---|
| `shooter.volley.3` | one ricochet bounce from (x, y) to (x1, y1), r = bounce number 1 to 3: a zig-zag with a ping spark |
| `shooter.volley.4` | at a dead enemy, r = 1: a small three-line starburst |
| `shooter.volley.5` | at the tower, r = range: a radial burst of tracers and a muzzle-flash ring (Barrage) |
| `shooter.hailstorm.4` | at the locked enemy, r = bonus 0 to 2: a reticle, thicker and whiter as it grows (at most 4 a second) |
| `shooter.longshot.5` | tower to the end of range, r = 0.3 width: a thick white-gold line with a flash (Golden Shot) |
Persistent: `t.pips` / `t.pipsMax` (8 for Barrage, 12 for Golden Shot counters), `t.meter` = Wind-Up spin 0 to 1, `TM_SPUN` at full Firestorm spin. Tracers use `SHOT_LOOK.shooter[age]`.

### Storm
- `fx.bolt` receives a tree as several polylines, each at most 16 points, 64 segments per shot in total. One Storm Tree shot can send about 25 polylines, more than a 24-bolt ring holds: provide a batched multi-polyline bolt or a bigger ring.
- Static Charge arcs are two-point `fx.bolt` calls; charged enemies show through `SM_CHARGED`.
| Tier id | What should be seen |
|---|---|
| `storm.thunder.1` | each shot: the bolt plus a 0.25 screen shake; `TM_CHARGING` and `meter` show the charge between shots |
| `storm.thunder.2` | at the main target, r = number of rebounds |
| `storm.thunder.3` | first the marker at (x, y) with r = 1, then 0.6 s later the strike as a line from (x, -0.5) to (x, y); `meter` shows the 5 s timer |
| `storm.fork.2` | a starburst at a dead enemy plus a small bolt (kill spark) |
| `storm.static.3` | a ring at the tower every 0.25 s, r = range (Overload) |

## For the balance pass: authors' worries

- Plague: Wither (permanent max-health shrink, up to 40%) together with Build-up; Acid Bath giving 100% Cracked to everything poisoned, which with carriers and Long Rot is board-wide armour 0 (probably the strongest team tier); Pandemic chains that can last indefinitely in a dense stream; Flood at fire rate x0.35 may feel weak before Creeping Slick and Bog.
- Shooter: Firestorm is likely the strongest tier (about 7.5x fire rate, with Focus Fire's triple damage and burn: about 22x base damage per second on a boss at a bend; the lever is Hailstorm's x2.5 rate); Shred acts as a team buff against armour; Deep Pierce ignores armour on every hit; Ricochet is weak without crit perks.
- Storm: 1-1-1 with the Chain track high reaches 39 to 48 hits per shot with no falloff (most expensive and probably strongest crowd build; benchmark it); Thunderhead plus Rebound can hit a lone boss for x3 x (1 + 0.8 x chain) x stack from anywhere every 5 s; Overload is probably fine.

## Deviations from FINAL.md worth knowing (player-visible)

- Plague: Wither's shrink is permanent; Build-up grows from the tower's base poison; Bog never takes a pool past 20 s of life.
- Shooter: in a Barrage every projectile gets its own three Ricochet bounces; only the first projectile of a Golden Shot becomes the golden line.
- Storm: Static Charge arcs reach the charging Storm's own jump range (3.0 with Leaping Arc, not a fixed 1.6) and deal 30% of the damage actually taken; a Thunderhead strike on a boss does not use up one of the board's strikes per second.

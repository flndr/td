# Notes from the ability agents

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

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

---

# Added later: Bombard (done, 15 tiers)

## Bombard: for the simulation core
1. `SimShell.falloff: number`, writable by abilities. `lob` sets it to `src.s.falloff`; the core blast uses `splashScale(n, shell.falloff)`. The module already writes it through a cast; until the core reads it, The Big One (32) and Skyfall (16) fall back to the tower's falloff.
2. `shellStep` order: while a shell flies, if `aim` is set and alive keep `x1, y1` on the aim (Direct Hit homing); `ctx.beginShot(src)` before each landing blast (48-hit cap per landing); the blast; then the `land` hooks with the hit list; if any hook returns true keep the shell (it has been re-armed with new `t0/dur/x0/y0/x1/y1/dmg`); the loop must cope with `lob()` adding shells during `land` hooks.
3. `lob()` sets defaults: look, age, `size`, `high`, `gen` 0, `aim` null, `tag` 0, `sub` 12, and plays no sound. For "one sound per cluster" skip the core's `nova_hit` for shells with `gen > 0` (or leave it to the 60 ms limiter).
4. Export `SHELL_FLIGHT` from `config.ts` (the module mirrors it as 0.45).
5. `ctx.nearestLane` must be cheap: called about 1 to 5 times per shell landing.
6. The module's own test file contains a copy of the landing step, because the harness has no `shellStep`; once the real one exists, a test through the real game is worth adding.

## Bombard: for the renderer
| Tier id | Call | What should be seen |
|---|---|---|
| `bombard.cluster.1` | at the burst point, r = bomblet radius | pellets crack out (one effect per cluster) |
| `bombard.cluster.2` | from (x, y) to (x1, y1) | the shell skipping up the lane |
| `bombard.cluster.3` | at the impact when the aftershock is scheduled | crack and glow |
| `bombard.cluster.4` | at each splitting bomblet | second ripple |
| `bombard.cluster.5` | line from the impact to the last carpet blast, with a 0.2 shake | carpet run |
| `bombard.heavy.1` | each impact, with a 0.25 shake | crater |
| `bombard.heavy.2` | each impact | shock ring |
| `bombard.heavy.4` | on the aimed enemy at impact | heavier hit |
| `bombard.heavy.5` | at impact, with a 0.5 shake | flash ring (The Big One) |
| `bombard.siege.2` | once per landing that set off poison | green-white flash |
| `bombard.siege.4` | at impact, r = 1.5 x radius | flare glow |
| `bombard.siege.5` | at impact | pillar flash (Skyfall) |
Shell fields set by the module: `size` (Big One 2, Skyfall 1.4, bomblets 0.5, minis 0.35) and `high` (Artillery 2, Skyfall 4, skip 0.4, bomblets 0.5, aftershock and carpet 0: they sit where they land). Skyfall adds a zone of kind `strike` as its landing marker 0.6 s before impact. Missing: the "pin" on a Direct Hit's target during flight cannot be drawn because the renderer's `Shell` has no aim; draw the pin at `x1, y1` of homing shells if the simulation core adds a flag, otherwise skip it.

## Bombard: balance worries
- Heavy Payload is too strong: its x3 multiplies into everything; at Heavy 5 The Big One is 18x the base shell with falloff 32. Heavy 1 to 2 in any mix is the best value.
- Incendiary adds about +60% (burn for 2 s) to every blast including bomblets; strong in Cluster + Siege mixes.
- Cluster 4 is the most expensive tier to run: up to 13 queries and 12 shells per fired shell, twice that with Twin Salvo; bounded by the 12 sub-blast cap, the 400-shell cap and the 48-hit cap. Benchmark it.

## Bombard: deviations worth knowing
- Carpet: the 12 sub-blast cap cannot hold six blasts with three bomblets each; it does five extra carpet blasts plus seven bomblets.
- Counters count shots, not shells (matters only with Twin Salvo).
- Incendiary's poison burst happens only when a fired shell lands, not on bomblets or carpet blasts.
- Direct Hit: the aimed enemy takes 3x the shell's damage in total, without crowd falloff and through armour, on the first impact only.

---

# Added later: Snare (done, 15 tiers)

## Snare: for the simulation core
1. Shatter x2: in `hurt()`, multiply by 2 for an enemy that is frozen (`time < e.frozenUntil`) and has `EF_IN_SHATTER` set (plan item 4). The module keeps the flag current at 4 Hz.
2. Shared Chill: in `hurt()`, after damage lands, call `sharedChillHit(carrier: SimTower, e: SimEnemy, ctx: AbilityCtx): void` (exported from `src/abilities/snare.ts`) when `src.chillSrc` is set; skip poison and burn ticks. Without this call the tier does nothing in play.
3. Clear `TM_COOLED | TM_CHILLED` on every tower in the received-field reset of `recompute()`; the Snare's aura sets these bits and cannot clear them after the Snare is sold.
4. Long Throw: `computeTiles` must follow range x2, and `modes(t)` must offer the four targeting modes once Long Throw is owned.
5. Riptide: zones of kind `wave` are updated (`x, y, d`) every step by the family and removed through `removeZone`; leave them alone otherwise.
6. `shove()` could take an `offMul` parameter: Gather halves `e.off` directly today (it is not a status field) and restores it when the shove did not move the enemy.
7. `statuses.ts`: a `thaw()` at exactly game time 0 sets `frozenUntil = 0`, which the gate reads as "never frozen". Only reachable at time 0; fix if cheap.
8. The Deep Freeze perk now goes through the `freeze()` gate inside the Snare's family `fire` (ruling 8); do not also apply it in the core for towers that own a tier, and keep the core path identical for towers that own none.
9. `RT_SPEED` (Riptide wave speed, 6 tiles a second) is in the rule text but not in the tier's numbers; add it to `abilities.json` and regenerate when convenient.

## Snare: for the renderer
| Tier id | Call | What should be seen |
|---|---|---|
| `snare.frost.1` | at the field centre, r = field | hard white freeze ring (Flash Freeze) |
| `snare.frost.3` | at a death spot, r = 0.9 | shard burst (Shatter) |
| `snare.frost.4` | at the field centre | white-hot heat ring (Thermal Shock) |
| `snare.frost.5` | at the centre, r = 2.5 x range | huge freeze ring (Standstill) |
| `snare.brittle.4` | from the tower to each big enemy, up to 3 per pulse | chain (Anchor) |
| `snare.tide.1` | at the field | ring contracting inward (Undertow) |
| `snare.tide.2` | from the tower to the thrown field centre, r = field | thrown glob or net (Long Throw) |
| `snare.tide.3` | at the field, instead of tide.1 when owned | spiral ring (Gather) |
| `snare.tide.4` | at a death spot, r = 1 | frost burst (Spreading Chill) |
| `snare.tide.5` | from wave start to wave end, r = length | wave launch (Riptide) |
Every pulse still calls `fx.ring` at the actual field centre (which is away from the tower with Long Throw). Riptide adds a zone of kind `wave` that follows the wave front. Towers receiving Cool Heads or Shared Chill carry `TM_COOLED` / `TM_CHILLED`. `t.meter` shows the Flash Freeze, Standstill and Riptide timers; `t.pips` shows Thermal Shock's count.

## Snare: balance and design notes
- Gather with Long Throw on "First" targeting does almost nothing (the field lands on the front enemy). Default a Long Throw Snare to Thickest, or show a hint. (For the UI and the core's `modes(t)`.)
- Shatter bursts (10% of max health) can cascade through dense frozen packs; bounded by the hit cap and the death-queue cap, possibly strong.
- Anchor (x3, no crowd falloff on bosses and big enemies) with Brittle's Exposed on everything slowed is strong support for its cost.
- Riptide costs O(alive enemies) per step while a wave is out (half a second), at most six waves.

## Snare: guarantees shown by its tests
With the strongest builds stacked on one spot for 90 to 120 simulated seconds: no freeze longer than 1.5 s, at least 1.5 s of immunity after every thaw, no enemy frozen more than half the time (worst seen 40%), bosses never frozen, no slow above 85%, no push towards the exit, no single push over one tile, lifetime push budgets respected (bosses 0.6 tile), and no crowd control at all while the live-enemy cap is reached.

---

# Added later: Marksman (done, 15 tiers)

## Marksman: for the simulation core
1. `ctx.line(x0, y0, x1, y1, w, out)`: `w` must be the half-width plus the enemy radius, and results must come back sorted by distance along the line, as in the harness. The module relies on both.
2. Zones of kind `scar` (Afterglow) are created with `ctx.zone(t, 'scar')`, `dps = base = 0`, and ticked by the family. `zoneStep` must not apply pool poison or damage to non-pool kinds (today's code would set poison 0 and extend `poisonUntil`). The core may remove a scar when its time is up; the family never touches it afterwards.
3. `e.mark` is written by the family's fire function; the core must not rely on owning it.
4. A family `fire` returning false means "paused, retry next step" (Kill Shot charging while a boss is in range; Sweep still sweeping).
5. Long Watch sets `s.range` to the board diagonal: `computeTiles` must handle whole-board range.
6. Crowd falloff for beams is counted per lane crossing of each segment in the family's fire function (FINAL.md lists that as a free improvement for every Marksman). Towers with no tiers still use the core's single-group falloff in `fireLance`: make the core match.
7. Exported by the module for tests and the panel: `scarCount(ctx, t?)`, `SHOT_HITS`, `MAX_PCT_HIT`, `SCARS_BOARD`.

## Marksman: for the renderer
| Tier id | Call | What should be seen |
|---|---|---|
| `marksman.lance.2`, `marksman.lance.5` | at the split point, r = number of lines | the beam splitting (Trident, Starburst) |
| `marksman.lance.3` | from a kill point to the end of that line, r = Momentum bonus so far | the beam thickening after each kill |
| `marksman.lance.4` | from the tower to the chosen end | an aiming line (Line Up) |
| `marksman.executioner.1` | along the beam, r = width, with a 0.1 shake | a thick lingering beam (Heavy Draw) |
| `marksman.executioner.2` | on the target, r = enemy radius, with a "2%" text | a reticle (Heartseeker) |
| `marksman.executioner.3` | from an enemy's old position to its new one | slide and dust (Pin Down) |
| `marksman.executioner.5` | from the tower to the boss, with a "6%" text, a 0.4 shake and a beam | a screen-wide crack (Kill Shot); while charging `t.meter` runs 0 to 1 and `TM_CHARGING` is set |
| `marksman.painter.4` | on an enemy whose poison or burn went off | a flash (Catalyst) |
| `marksman.painter.5` | one fan from the tower through the first sub-beam's end, r = signed sweep angle in radians | the beam sweeping (Sweep) |
Afterglow leaves zones of kind `scar` from (x, y) to (x1, y1) with r = half-width. Beams arrive as `fx.beam(..., SHOT_LOOK.marksman[age], age)` per segment, at most 10 segments per shot.

## Marksman: balance worries
- Kill Shot looks too strong: 10 x 2.6 (Heavy Draw) x crit, plus 6% of the boss's health, every 3 s.
- Momentum with Starburst may be too strong in dense waves: up to +300% on 10 segments; the 48-hit cap is what holds it back.
- Long Watch without Horizon is a real loss for a beam that used to run to the end of its range. Intended, but players may read it as a nerf; the card should make it obvious.

## Marksman: deviations worth knowing
- Starburst's centre line deals 100% and only the prongs 75%.
- While Sweep is sweeping (half a second) the tower cannot fire, which caps it at two shots a second.
- Heavy Draw's "lingers 0.4 s" is an effect along the beam, not a longer-lasting damage beam.

---

# Added later: Rally (done, 15 tiers; Combined Arms needs two core calls)

## Rally: for the simulation core
1. Combined Arms needs two calls in `hurt()`, same pattern as `stormChargeArc` and `sharedChillHit`, only when `src.borrow !== 0` and the flags have neither `F_NOHOOK` nor `F_DOT`:
   - `borrowPreHit(src: SimTower, e: SimEnemy, h: HitMod, ctx: AbilityCtx): void`, next to the preHit hooks. It must run even when `src.hk.preHit` is null (today the HitMod block only runs when that list exists).
   - `borrowHit(src: SimTower, e: SimEnemy, taken: number, flags: number, ctx: AbilityCtx): void`, next to the hit hooks and before `kill()`.
   Both are exported from `src/abilities/rally.ts`; the aura already sets the `borrow` bits.
2. Possible bug in `game.ts` around line 599: `anyCharge ||= rally.paths[1] >= 4` tests Hold the Line, but the tier that charges enemies is Combined Arms: `paths[2] >= 4`, or better, any tower whose `borrow` has the Storm bit.
3. A "make champion" action for the UI: `makeChampion(R, towerId, ctx): boolean` is exported by the module; expose it as a `GameApi` method.
4. `rallyLiveMul(R): number` is exported for the panel's live Crescendo multiplier.
5. `EF_MARKED` is set on Spotter's target; turn it into `SM_MARKED` in `statusMarks` so the renderer shows the reticle.
6. The module writes the received fields `dynDmgIn` / `dynRateIn` (which you added) four times a second from `stepFamily`, as (1 + best dynamic boost) / (1 + static boost), never below 1; this is how it avoids fighting Shooter's Wind-Up over `dynRate`. Keep those fields separate from a tower's own `dynRate`.
7. Free shots for other towers go through one family queue, at most 20 per step, through `ctx.freeShot`; receivers are never Rallies.

## Rally: for the renderer
| Tier id | What should be seen |
|---|---|
| `rally.drums.1` | a beat ring at each tower taking part in a Volley Call, r = its range |
| `rally.drums.2` | a shock ring, r = range + 0.5 |
| `rally.drums.4` | dust kicked back, same radius as the ring (Rout) |
| `rally.drums.5` | a Grand Volley burst |
| `rally.banner.1` | a champion crowned: a line from the Rally to its champion |
| `rally.banner.3` | a sight line from the Rally to the marked enemy (Spotter) |
| `rally.banner.4` | a flare with a line to the boss, r = reach (Hold the Line) |
| `rally.signal.3` | a pulse along each network link on every beat (Relay) |
| `rally.signal.5` | threads from the Rally to every tower, once per recompute (Call to Arms) |
Persistent, on the Rally: `meter` = beat phase (or Spotter's timer without Drums), `pips` / `pipsMax` = the four beats to a Grand Volley, `link` = champion's tower id. On receivers: `TM_CHAMPION`, `TM_ASCENDED`, `TM_LOOKOUT`, and `borrow` bits for borrowed tricks. On enemies: the marked reticle. There is no field for Mentor's chevrons or for permanent Relay lines; Relay lines can be derived (two Rallies within 3 tiles are linked when either owns Relay).

## Rally: balance worries
- Shock Ring may be far too strong: it hits every enemy in reach for half the average per-shot damage of its towers; next to a Marksman every beat lands about 25 on everything nearby, and in the real game the ring out-damaged the boosted Shooter by about ten to one. Needs a cap or a smaller share.
- Champion with Mentor: the damage boost can reach about x10 (the rate cap holds).

## Rally: deviations worth knowing
- The champion sticks once chosen; between waves it moves to the tower that dealt the most damage unless the player chose one.
- Relay spreads every member's boost to every tower the network reaches; the shared beat is run by the fastest Volley Call member.
- Call to Arms also gives towers outside its range half of Lookout's range bonus.
- Combined Arms: the Cracked duration (2 s) is not in the rule text; the Treasury trick gilds only the killing hit.

---

# Added later: Treasury (done, 15 tiers)

## Treasury: for the simulation core
1. Make Shakedown's cap exact: in `src/abilities/statuses.ts` `killGoldMul`, cap at `GILD_CAP - e.shakePaid` instead of `GILD_CAP`. Until then, if a gild or toll rises after gold was shaken out of an enemy, its total can exceed x4 by up to +100%.
2. Assumptions the module relies on (confirm they stay true): received marks `TM_PATRON` and `TM_PAID` are cleared at each recompute; `onDeath` runs for `treasury.toll.4` (declared `listensDeaths`); `stepFamily` runs while any Treasury exists; Harvest sets `s.rate = 0` and the core skips that tower's timer, paying through `ctx.payout` on a cleared wave (six payouts) and on an early call (one), each at most once per wave number.
3. For the panel, exported by the module: `treasuryView(t)` (the split, the last payout's gold, hired gold, Tuition share, XP, Wonder share, Jackpot multiplier, volley damage, totals, banked troops), `payoutSplit(t)` (the line "1/3 gold, 1/3 Mercenaries, 1/3 XP"), `payoutTimerStopped(t)`. The UI needs a way to reach these through `GameApi` (for example in `boostInfo`).
4. Harvest has no fill meter during a wave because the module cannot see wave progress; expose wave progress on the context if the meter is wanted.

## Treasury: for the renderer
| Tier id | What should be seen |
|---|---|
| `treasury.toll.1` | coins on a toll kill, flying to the booth at (x1, y1) |
| `treasury.toll.2` | a gold dust patch dropped, r = 0.9; it stays as a zone of kind `dust` |
| `treasury.toll.3` | coins spilling from a big enemy towards the Treasury at (x1, y1) |
| `treasury.toll.4` | a coin fountain, r = 1 (Lucky Strike) |
| `treasury.toll.5` | a road being laid from (x, y) to (x1, y1); it stays as a permanent zone of kind `road` |
| `treasury.mercenaries.2` | a reticle on a hunted target |
| `treasury.mercenaries.3` | a small burst where a hired shot lands, r = 0.5 |
| `treasury.mercenaries.4` | coins arcing to each neighbouring tower at (x1, y1) on every payout |
| `treasury.patron.2` | the harvest bursting, r = number of payouts, with a "HARVEST" text |
| `treasury.patron.3` | an experience glow, with a teal "+N XP" text |
| `treasury.patron.4` | a token on every payout, r = the multiplier rolled; a small shake on a jackpot |
| `treasury.patron.5` | a Wonder finished, r = how many so far |
Hired volleys are drawn as tracers with `SHOT_LOOK.treasury[age]`. A Wonder in progress sets `t.meter` (progress) and `t.pips` (finished).

## Treasury: balance notes
- Golden Road with Toll Booth reaches about x3.5 kill gold per enemy on its own; the Gold Rush build lives near the x4 cap, as designed.
- Jackpot volleys at x8 can wipe the front of a wave, but they are pegged to the wave's numbers.
- Tested: over every split of up to five picks across 120 waves, each payout's parts add up to its amount, no payout exceeds eight times its income, experience stays pegged to the wave, kill gold stays at or under x4 including Shakedown's share, Wonder prices grow x1.5 each, and the hired-troop bank is capped.

## Treasury: deviations worth knowing
- Paymaster does not speed up other Treasuries (their "rate" is their payout timer).
- Hired troops wait when no enemy is on the board and fire as one volley when enemies appear; the bank holds at most seven payouts' worth.
- With Mercenaries also owned, Tuition's "half" becomes a third (equal shares, as FINAL.md rules); the card line was not changed and now overstates it.

---

# Second pass (each family in the real game): findings

## Storm (pass 2 done)
Works in the real game: per-shot hits stay within the 48-hit limit and the Fork cap in every real-game test, Static Charge arcs come through the `hurt()` call site, arcs stay at 10 a second per Storm and never set off another arc. Pick cards checked true. Cost: the most expensive builds (Fork 3, Static 3) add about 0.02 ms per Storm per step, about the same as a Shooter.

Core defects reported, with evidence:
1. `dps()` in `src/game.ts` ignores Storm tiers: it still sums the chain falloff, so the Fork card shows "DPS 160 -> 160" (`pickOffer(t, false)` on a new Storm), and Storm Tree's and Thunderclap's missing falloff are not counted. It should count hits per shot (`shotCap` is exported from `storm.ts`) and drop the falloff with Thunderclap or Storm Tree. The same question applies to every family whose tiers change what a shot does: `dps()` feeds the pick cards and the panel.
2. **Families that start in a later age end up far weaker (structural, balance).** `computeStats` applies `AGE_STEP.dmg` once per age step a tower has taken, and the five-upgrades-per-age rule gives a Shooter about 25 damage-track levels by Future against about 10 for a Storm. Measured at Future: a Shooter hits for 25,139, a Storm (1-1-1) for 2,292; twelve Future Shooters deal 2.4e6 per tower per second against 1.7e5 for twelve Storms; on a mixed board at wave 150 six Storms (15% of the towers) deal 0.1% of the damage. The same must hold, less severely, for Plague (starts Medieval) and Marksman and Rally (start Bronze). A form's strength should depend on its age, not on how many steps that particular family has had: a newly built late-family tower needs the power of the ages its family skipped (in its base stats or as built-in levels), with its price to match.
3. Bombard outlier: in the mixed-board benchmark Bombards dealt the large majority of all damage, with single shells around 7e6 damage (see Bombard's own warning about Heavy Payload).

Tier strength as seen in play: the whole family is too weak for the structural reason above; within the family Overload (Static 3) is weakest (about a fifth of the other top builds, because Arc Welder's x0.3 carries into every Overload arc), Thunder 3 and Fork 2 + Thunder 1 are strongest and Thunder 3 is also the cheapest to run; nothing in Storm is too strong at present numbers.

## Bombard (pass 2 done)
Every tier works in the real game; tests rebuilt on the real `Game` (31 pass, 1 todo). Workarounds removed (`shell.falloff`, `SHELL_FLIGHT`, `ctx.towerSound`). Two card truths fixed in the module: Skyfall's sky shell now leaves the twin pair and does the full 4x; Flare and Skyfall count shells (their lines say "every Nth shell"), Carpet and The Big One still count shots. Cost: no measurable step cost; Orbital (Siege 5) is the most expensive, still well under budget; Chain Cluster peaked at about 26 live shells per four towers.

Core defect, with evidence:
- `src/game.ts`, `shellStep()`, the Bombard blast loop `for (let k = 0; k < n; k++) this.hurt(this.qb[k], s.dmg * f, src, F_CRIT)` never checks the 48-hit cap: one landing on 200 packed enemies counts 200 hits. It should stop at `shotHits >= HIT_CAP` (FINAL.md: at most 48 enemy hits from one shot). Side effect: in crowds over 48 the module's capped extras (for example Incendiary's poison burst) never fire, because the core has used up the cap. Evidence: `test.todo('core blast of one landing stays within 48 hits')` in `tests/abilities_bombard.test.ts`; `bun test --todo tests/abilities_bombard.test.ts -t "48 hits"` fails with 200 > 48. Decide deliberately: either the cap applies to the core blast (then crowd falloff already softens it, and the cap changes Bombard's whole feel in dense waves), or the core blast is exempt and only extras are capped, in which case extras need their own budget. Say which in the notes.

Data text that is wrong (generated from `abilities.json`):
- `bombard.cluster.4` (Chain Cluster) card says "Blasts per shell 4 -> 10"; a tower taking that tier always already has Skip Shot and Aftershock, so it is really 6 -> 12.

Balance, measured (4 Future Bombards on the best spots with 8 Future reference towers, about 400 enemies alive; compare builds with each other, the Bombards had the best tiles):
| Start wave | Build | Bombard share of damage |
|---|---|---|
| 120 | no tiers | 26% |
| 120 | Cluster 5 | 64% |
| 120 | Heavy 5 (Earthquake) | 81% |
| 120 | Siege 5 (Orbital) | 83% |
| 90 | no tiers | 52% |
| 90 | builds with tiers | 83 to 91% |
| 60 | no tiers | 81% |
| 60 | builds with tiers | 86 to 98% |
Heavy Payload's x3 is the main driver; mixes with one Heavy pick are very good value; Cluster 5 is the weakest showpiece at high waves. Note that even with no tiers Bombards deal 52 to 81% of the damage at waves 60 to 90, which is a base-tower balance matter, not an ability one.

## Treasury (pass 2 done)
A real crash found and fixed in the module: a volley kill can finish a wave, the core's `runDone` then runs Harvest's payouts from inside that kill, and those fired a second volley through the same buffer (`TypeError: null is not an object (evaluating 'c.alive')`). A volley can no longer start while another is dealing damage; hired gold waits in the bank. The treasury special case in `scripts/bench.ts` can go. Sounds and tracers now go through `ctx.towerSound` / `ctx.tracer`.

Guarantees shown through the real game (8 builds, two overlapping Treasuries, from wave 120, 240 s of waves called early): payout gold plus hired gold plus Wonder progress stay within 8x income per payout; experience stays within its bound; kill gold stays at or under x4 including Shakedown; income is unchanged after recompute.

**Balance: Mercenaries and Tuition are far too strong late (structural).** A Future Treasury pays about 10,000 gold per payout (base income x 1.2 per Yield level, 25 or more levels by Future, x 1.6 per age step), which is more than a whole wave's gold, and converters turn a payout into damage or experience pegged to the current wave. Measured with 40 mixed Future towers, 5 of them Treasuries, from wave 120:
| Build | Treasury share of damage | Live enemies |
|---|---|---|
| Mercenaries 5 | 97.8% | 199 |
| Mercenary Company | 95.4% | 168 |
| Toll 5 / Patron 5 / no Treasuries | 0% | 449 (stuck at the cap) |
Per tower a Mercenaries Treasury out-damaged the average combat tower about 300 times. Patron 5 next to one Future Shooter gave 34 level-ups and 3 Wonder epics in 300 s from wave 60, against 3 level-ups without it. Everything is bounded per wave and nothing feeds back into the payout, but it is nowhere near balanced. Author's suggested fixes: cap each payout's converted share relative to the wave's gold, lower the conversion ratios, or slow Yield growth. Toll and Patron's gold side look reasonable.

Data text that is wrong: the Mercenaries and Tuition cards say "Payout X -> X/2 gold", but with both converters owned the payout splits in thirds. Change the templates' `{0.5*income}` to `{gold_share*income}` in `abilities.json`; the module's `cardVars` hook already supplies `gold_share`, `hire_share`, `xp_share`.

Still open in the core: `killGoldMul` caps at `GILD_CAP`, not `GILD_CAP - e.shakePaid` (never exceeded x4 in the long runs, but it can).

## Plague (pass 2 done) — no core defects
Module changes: infection sound through `ctx.towerSound`; Acid Bath's double shield damage now rides on the tower's own poison ticks through a `preHit` hook on `F_DOT` hits (only the shield part is doubled); **Pandemic chains are capped** (a deviation from FINAL.md found necessary in real play: one carrier's time grew from 11 s to over 200 s in 10 s in a dense stream; a jump now gives "time left + 3 s", never more than 9 s; the card line is still true). 43 tests, including real-game tests of each pure path, the mixed builds and the limits with ten Plague towers (pools at most 32, carriers at most 24, shells at most 400, push budgets, Cracked at most 100%, slow at most 85%, nothing moving backwards at the live cap while poison keeps ticking).
Card: every Plague card line checked true, except Miasma's, which always says "1.7 tiles" while the cloud grows with the Pool track (the template is fixed text in the data).
Measured at wave 120, all Future, lane at the live cap (so crowd control was off): Plague's damage share is at or below its share of the board in every build; Corrosion 0-0-4 and the 1-1-2 mix roughly match their tower count; Carrier 4-0-0 is weakest, about a third of its proportional share (chains drift out of range towards the lane start); Flood is fine and cheapest. Cost: Carrier is the most expensive, roughly +0.05 to 0.1 ms per step for 14 towers.

## Marksman (pass 2 done) — no core defects
Module changes: age fire sound through `ctx.towerSound`; crowd falloff now uses the core's grouping (a new lane crossing when lane distance jumps by more than 1.5; the constant is copied because `BEAM_CROSSING` is private in `game.ts`: export it); a `cardVars` hook makes the Kill Shot card show the hit it really lands (10 x damage x crit multiplier, since it always crits); `picked` hooks reset stale Kill Shot and Sweep slots after a pick change. 44 tests, including real-game tests of each pure path, the dream builds and the limits (48 hits and 10 beams per shot, Exposed at most 50%, at most 24 scars on the board and 4 per tower, boss push budget, nothing shoved at the live cap).
Cards: every line checked true after the Kill Shot fix.
Measured with 6 Future Marksmen among 32 other Future towers (per-Marksman damage against the average non-support tower):
| Build | Wave 120 | Wave 60 |
|---|---|---|
| no tiers | 0.08x | about 0 |
| Lance 5 (The Meridian) | 0.13x | very low |
| Executioner 5 | 1.5x | low |
| Sweep 5 | 1.6x | 1.8x |
| Painter 3 + Lance 2 | 0.15x | 2.5x |
| mixed 2-2-1 | 1.0x | low |
Balance as seen in play: **Lance 5 is clearly too weak at high waves** (each hit weakens past a few enemies per crossing, the 48-hit cap stops the shot, Momentum rarely builds because enemies do not die): it needs more damage per line or a higher crowd limit per crossing. Note that an untiered Marksman is at 0.08x an average tower (base family strength; see Storm's structural finding). Heartseeker's 2% of health per shot is what makes Executioner strong late. Sweep and the Painter builds are strong whenever other towers clear the lane first; Sweep's late damage is probably mostly Catalyst bursts of other towers' poison and burn credited to the Marksman (not instrumented); Afterglow's burn share or scar length may need trimming. Kill Shot only matters on boss waves and is not the outlier feared.

## Snare (pass 2 done) — no core defects
Module changes: pulse sound by age through `ctx.towerSound`; a `cardVars` hook provides `field` (the radius Flash Freeze really freezes in). 43 tests.
Guarantees re-run through the real game with real waves (damage turned off so the crowd stays in the fields): 8,228 freezes across 857 enemies over 120 s with five strong freezing Snares, Deep Freeze at its 50% cap and slows forced past the cap: longest freeze 1.517 s (1.5 s plus one step), shortest gap after a thaw 1.5 s, most-frozen enemy 44% of its time, bosses frozen 0 times, highest slow exactly 0.85. Five shoving Snares over 120 s: nobody over budget, nobody moved towards the exit, no step moved anyone more than one tile, and up to 347 enemies at once had spent their whole budget. At the live cap (1,667 steps): no freeze started, nobody shoved or pulled, every enemy at full speed, damage still landing.
Cards: checked true, except Flash Freeze with Long Throw: the template says "Freeze all in {range}" (the reach) while the tower freezes in the smaller thrown field; change the `snare.frost.1` template to `{field}` in `abilities.json`.
Rule gap to decide: `hurt()` calls `sharedChillHit` only for hits without `F_NOHOOK`, so bounces, arcs and fragments from a carrier tower do not carry the chill, while the rule says "every hit". Lead's ruling: leave it; secondary hits do not carry the chill, and the tier's rule text in the data should say "direct hits".
Balance as seen in play: **Frost is clearly too strong as a damage dealer**: five Frost Snares (12.5% of the towers) do 20 to 31% of all damage. Cause: nearly everything in a Snare's field is slowed, so Thermal Shock's x5 lands every fourth pulse, doubling the average pulse on top of Rapid Pulse's 2.4x. Options: x5 only to frozen enemies, x3 instead of x5, or every sixth pulse. Brittle 5 deals almost no damage itself, as a support path should; Tide 5 is weak on damage and is the crowd-control path. Cost: the Snare code is at most about 0.023 ms per step for five towers.

## Shooter (pass 2 done) — no core defects
Module changes: uses the framework's `MAX_MULTI`, `ctx.tracer` and `ctx.towerSound`; keeps its own stream thinning above 15 shots a second (the core's `ctx.tracer` limits each target slot to one tracer per 1/30 s but has no stream rule); all hit hooks now skip `F_DOT` ticks; a `cardVars` hook fixes the Triple Shot card ("Targets 3 -> 4" for a tower with Double Shot was really 2 -> 3, because the card variables already include owned tiers). 46 tests, including real-game tests of each pure path, the dream builds, Hailstorm with Eagle Eye on one tower (range x1.08, rate x2 in the real stats) and the limits (48 hits per shot at the live cap, Cracked exactly 50%, Burning under its cap, tracers 8 to 14 a second for one target above 15 shots a second, one fire sound per 60 ms).
Lost, because `ctx.towerSound` takes no pitch or volume: Wind-Up's rising pitch, Hailstorm's quieter shot, Golden Shot's louder one. Wanted from the core: `ctx.towerSound(t, name, opts?)`, and a real `fx.stream`.
Card wording: Barrage with no enemies in range reads "all 0 enemies in range"; a template such as "up to 24" would read better.
Observation that matters for testing and balance: a Future Shooter grown with its 25 upgrades in Damage does about 13,800 per hit against wave-40 enemies of about 4,200 health, so everything dies in one shot and hit-based tiers (Shred, Firestorm) never show.
Unexplained: crit-heavy builds (Volley 5, the Lawnmower, Golden Shot) show occasional slow steps of 5 to 10 ms; with Crit removed Volley 5's spikes disappear (p99 0.15 ms). No heap growth measured. Worth a profiler run on the core's crit path (floating text allocation on crits is a suspect).
Measured:
| Build | x a Future Shooter with no tiers, from wave 60 | from wave 120 | share of all damage, 6 Shooters among 24 other Future towers, from wave 100 |
|---|---|---|---|
| no tiers | 1 | 1 | 27% |
| Volley 5 | 15 | 9 | 82% |
| Hailstorm 5 | 10 | 11 | 80% |
| Longshot 5 | 5 | 21 | 91% |
| Lawnmower (Volley 3 + Hailstorm 2) | 15 | 26 | 91% |
| Can Opener (1-4-0) | 13 | 12 | 85% |
| mix 2-1-2 | 14 | 12 | 82% |
Balance as seen in play: every full path is 5 to 25 times a plain Future Shooter, and late-wave armour makes it worse (plain hits sit at the 30% floor, so anything that removes armour multiplies by about 3 on top). The Lawnmower is the strongest build measured. Longshot 5 is weak early and the strongest single path late. Firestorm is not the outlier feared. With tiers, six Shooters take 80 to 91% of all damage on a mixed board: either the Shooter's tiers or its plain power are too generous next to the other families. Cost: at most about 0.15 ms extra per step for eight Shooters.

## Cross-family picture after seven second passes (lead's summary for the balance pass)
Each family's author measured its own towers against a "reference board" of the others and several report 80 to 98% of all damage for their own family with tiers (Shooter, Bombard, converter Treasury), while Storm, an untiered Marksman and Plague's Carrier path are at a tenth to a third of par. These cannot all be true on one board: the measurements differ in which tiers the reference towers had, where towers stood and where upgrades went. What they agree on:
1. Ability tiers multiply a tower by 5 to 25 times at the top of a path. That is far more than the "big step" the design intended next to the x2 age step, and it is why whichever family has its tiers dominates.
2. Base family power by age is uneven before any tier: late-start families far too weak, Bombard strong, an untiered Marksman at 0.08x.
3. Putting all 25 ladder upgrades into Damage one-shots everything for a long time, which hides hit-based tiers; the unlimited Damage track's growth against enemy health needs a look.
4. Late-wave armour pushes plain hits to the 30% floor, so armour removal (Shred, Deep Pierce, Acid Bath, Sunder, Needle Point) is worth about x3 and compounds.
A fair comparison needs one harness that puts every family on the same board with the same gold, lets a sensible bot pick, and reports damage per gold spent by family and by build. That belongs to the simulation core's balance pass.

## Rally (pass 2 done) — everything asked of the core has landed
`borrowPreHit` / `borrowHit` are called in `hurt()`, `anyCharge` checks the Storm bit in `borrow`, `EF_MARKED` shows as `SM_MARKED`, `GameApi.makeChampion` and `familyView().liveMul` exist; each is covered by a real-game test. 41 tests.
A real bug found in play and fixed in the module: Volley Call stacked across overlapping Rallies (a tower inside several Rallies' range took every Rally's beat). Each tower now follows only the fastest beat; Grand Volley follows the same beat. This alone cut pure-Drums kills from about 11x to about 2x a board of plain Rallies.
Correction to pass 1: Shock Ring is NOT too strong. The "ten to one" came from a faulty setup. In real play the ring is 0.4% to 6% of its cluster's damage in every setup measured, less than any single boosted tower except a Storm. Proposal: leave `share_of_avg_hit` at 0.5 and `extra_reach` at 0.5.
The tier that is clearly too strong is Grand Volley (Drums 5), through its free shots: eight Drums 5 Rallies among 32 Future towers from wave 100 gave 6,170 kills against 2,821 for eight plain Rallies (and 5 kills with no Rallies at all on that board at the live cap), multiplying Bombard damage about 6.7x and Marksman about 8x, because a free shot carries a whole heavy shot. Tuning measured: beat 3 -> 4 s gives 5,116 kills; Grand Volley shots 5 -> 3 gives 5,334; both give 4,917; Crescendo ramp 8 -> 12 s gives 5,989. Banner and Signal look weak on a crowded board (Champion concentrates the boost on one tower; Broadcast's x0.6 loses where plain Rallies already overlap) and should be judged on a sparser layout before any buff.
Cards: all lines render; Champion, Crescendo and Call to Arms show the boost as a fraction ("+5.57 -> +16.7") instead of a percentage: the templates in the data should use `{buffDmg%}`.
Design text that does not hold in play: the "Command Post" dream build (Banner 2 + Signal) spreads only the champion's boost, to that one tower, so "a network carrying one strong boost across the board" is false as written; change the dream text or the build.

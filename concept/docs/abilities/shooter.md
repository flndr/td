# Shooter (code: `pulse`) — tower abilities

Forms: Sling Thrower (Stone) -> Archer Tower -> Repeating Crossbow -> Gatling Gun -> Machine-Gun Nest -> Pulse Laser (Future).
Starts in the Stone Age, so a Shooter that goes all the way collects **five** abilities (picks at Bronze, Medieval, Industrial, Modern, Future).

## What the Shooter is today (from the code)

- `firePulse`: hitscan. Each shot picks `1 + multi` targets with `targets()` (first / strong / last) and calls `hurt(e, dmg, t, F_CRIT)` once per target, drawing one `fx.tracer` per target. No projectile in flight.
- Base 3 damage, 4 shots/s, range 2.4. Tracks: Damage (unlimited), Speed (+9% x12), Crit (+4% x15). `multi` only comes from the Twin-Link perk (max 2), capped by `MAX_MULTI = 8`.
- Small hits: armour (flat per hit, 30% floor) hurts it most; it is the best tower against Warden shields because it hits often (shields only regenerate 3 s after the last hit).
- Global perks that already touch it and must not be duplicated: Twin-Link (+1 target, +15%), Echo (chance to fire twice), Sharp Eyes / Lethality (crit), Culling (execute), Chain Reaction (death explosions), Long Sight (range).
- `fx.tracer` lives in a 40-slot ring buffer (`MAX_LINES`) shared by all Shooters: anything that multiplies shots must merge its visuals (see Risks).

## How the Shooter and the Marksman are pulled apart

Both shoot "at one thing". Every Shooter ability below works on **many small hits** (volume, spread, rhythm, on-hit effects, distance-to-target); every Marksman ability works on **one big line** (geometry of the beam, charge, momentum along the line, bosses, marking). Rules I held to:

| | Shooter | Marksman |
|---|---|---|
| Unit of power | the bullet: many, small, each one can crit / bounce / shred | the beam: few, huge, each one is an event |
| "Piercing" means | Punch-Through: the bullet carries on through 2 to 4 enemies right behind its target | the beam already pierces the whole range; its abilities bend, fork, lengthen and sweep that line |
| Range abilities | a choice of *where to stand*: Hailstorm (hug a corner) or Eagle Eye (cover a stretch) | *the whole board*: Horizon, Long Watch |
| Boss answer | Rend and Lock-On: thousands of hits wear the armour and shield away | Heartseeker, Pin Down: a few huge hits that move the boss |
| Synergy role | the softener (strips armour, sets burning, cracks frozen enemies) | the painter (marks for everyone, detonates poison, shatters ice in a line) |
| Sound and look | a stream: tracers, sparks, rising pitch | a crack: one thick beam, screen-wide, a held breath |

No Shooter ability gives a straight line across the lane; no Marksman ability adds more beams per second.

## Naming across forms

Names were picked to read for a sling, a bow, a gatling and a laser alike ("Hailstorm" works for stones, arrows, bolts, bullets and pulses). Where the shot visibly changes I give the per-form look, not a per-form name: one name per ability keeps the pick screen and save data simple.

---

## 1. The long list (22 ideas)

Format: **Name** — *player-facing line* (<= ~90 chars)
Rule / trade-off / ranks / look and sound / build / combines with.

### A. Behaviour changers

**1. Split Shot** — *Every shot fires one extra projectile at a second target.*
- Rule: +1 target per shot per rank (uses the existing `multi` stat: `s.multi = min(MAX_MULTI, tm.multi + ability ranks)`). Full damage per projectile.
- Ranks: up to 3. Rank 1 = double shot, rank 2 = triple shot, rank 3 = quad shot (rank 3 only from the Industrial pick on). Stacks with Twin-Link: a Gatling with Split Shot x3 and Twin-Link x2 hits 6 targets per trigger.
- Trade-off: none. It is the player's own example and should feel great immediately.
- Look: the tracers leave the barrel as a fan; the tower gets a second/third barrel or arm drawn on it (sling: two stones whirling; archer: two arrows nocked; gatling: an extra barrel cluster; laser: a second emitter lens lights up). Sound: the existing `pulse` sound with a slightly wider pitch spread per extra projectile (not extra sound calls).
- Build: small. One line in `computeStats`. Perf: one `hurt` per extra target, already budgeted by `MAX_MULTI`.
- Combines with: everything per-hit (Ricochet, Rend, Incendiary, Golden Shot). With Hailstorm it becomes a lawn-mower.

**2. Punch-Through** — *Shots pass through their target and hit the 2 enemies right behind it.*
- Rule: after hitting its target, the projectile continues along the same direction for 1.5 tiles and hits the next 2 enemies it touches (within 0.2 tiles of the line), at 75% damage each. Each pierced hit can crit on its own.
- Ranks: up to 2. Rank 1 = 2 more enemies, 1.5 tiles. Rank 2 = 4 more enemies, 2.5 tiles, 85% damage.
- Trade-off: none. Distinct from the Marksman: a short tail behind one target, not a beam across the lane.
- Look: the tracer is drawn from the tower through the target and on to the last enemy pierced, with a spark at each one; the arrows / bullets get a hard metal tip drawn on the tower (bodkin arrowheads, steel-cored rounds, a narrower laser lens).
- Build: medium. After `hurt(target)`, scan the target's own and neighbouring lane buckets (at most 3x3 tiles) for enemies within the slim rectangle, sorted by distance along the line; reuse the `mark` field to skip duplicates. Perf: one small bucket scan per shot; fine for normal rates, see Risks for Hailstorm stacking.
- Combines with: Split Shot (each projectile punches through: triple shot x 5 hits), Golden Shot, "last" targeting (the bullet goes backwards into the crowd).

**3. Ricochet** — *Critical hits bounce to another enemy nearby, and can crit again.*
- Rule: when a hit from this tower crits, the projectile bounces to the nearest other enemy within 1.6 tiles and hits it for full damage with a fresh crit roll. Each crit continues the chain, up to 3 bounces per projectile. Non-crit hits end the chain.
- Ranks: up to 2. Rank 2: up to 6 bounces, and the bounce range is 2.2 tiles.
- Trade-off: none, but it rewards the Crit track, which gives the Shooter's third track a reason to exist late.
- Why not a plain bounce: a plain chain is the Storm tower. Tying it to crits makes it a Shooter thing and makes crit builds visibly explosive.
- Look: a short zig-zag of tracers in a whiter cyan, with a "ping" spark at each bounce; the crit text appears at the end of the chain. Sound: the existing `crit` sound at rising pitch per bounce (tokens already limit it).
- Build: small to medium. In `hurt()` we already know `crit`; return it (or set a field) so `firePulse` can follow up with `query(e.x, e.y, 1.6, true)` and the nearest-unmarked loop already written in `fireTesla`. Perf: at 60% crit and 6 bounces the expected bounces per shot are about 1.4; cap total bounces per tower per step at 12.
- Combines with: Sharp Eyes / Lethality perks, Split Shot, Lock-On (bounced hits do not reset the stack), Golden Shot (a golden crit ricochets at golden damage).

**4. Scatter Shot** — *Each shot sprays 5 pellets in a cone: short reach, hits a whole cluster.*
- Rule: replaces the single projectile with 5 pellets at 40% damage in a 30-degree cone, each hitting the first enemy on its ray within range. Range x0.85.
- Ranks: once. Exclusive with Eagle Eye.
- Trade-off: a pellet does 40%, so single targets take 2.0x per shot only if all 5 land on them; armour hurts pellets more. Great at corners and against swarmlings.
- Look: shotgun / handful of pebbles / arrow fan / laser spread; five short tracers. Sound: `pulse` at lower pitch, louder.
- Build: medium (5 short ray tests per shot through the tower's lane buckets). Perf: 5 hits per shot; keep total pellets bounded with the multi budget (Split Shot x Scatter = cap at 12 hits per trigger).
- Combines with: Hailstorm (a meat grinder at a corner), Incendiary, Rend. A strange-but-fun branch rather than a core pick.

### B. Big trade-offs

**5. Hailstorm** — *Half the range, triple the fire rate. Put it right at a bend.*
- Rule: range x0.55, fire rate x3. Damage per shot unchanged (so armour does not punish it).
- Ranks: once. Exclusive with Eagle Eye and Scatter Shot (whichever is picked first removes the others from future offers).
- Trade-off: both sides exciting: it wants a corner tile where two lane runs pass within ~1.3 tiles (every bend on this map has several).
- Look: the tower's head spins faster and is drawn with a blur; the tracers merge into a continuous stream (see Risks for the merged-tracer rule); spent shells / stones / arrows pile up around the base over time. Sound: `pulse` at a higher pitch and lower volume, so the stream does not get louder than the rest of the board.
- Build: small (two multipliers in `computeStats`). The `shots < 4` per-step guard in `towerStep` allows 240 shots/s, far above what this needs.
- Combines with: Wind-Up (the two multiply: up to 9x the base rate), Split Shot, Ricochet. The player's own "lower range but extreme fire rate".

**6. Eagle Eye** — *Double range, slightly slower shots. Covers half the map from one spot.*
- Rule: range x2, fire rate x0.8.
- Ranks: once. Exclusive with Hailstorm and Scatter Shot.
- Trade-off: -20% fire rate, for four times the area. Not a trap: with "first" targeting it engages much earlier and longer.
- Look: the tower gets taller (lookout post on the sling rock, crow's nest on the archer tower, a scope on the gatling, a sensor mast on the laser); its range ring is drawn dashed; tracers are long and thin. Sound: `pulse` with a little more echo/volume (the opts already exist).
- Build: small. `computeTiles` already handles larger ranges.
- Combines with: Punch-Through (long thin lines of pierced enemies), Golden Shot, Lock-On. The player's "extreme range".

**7. Wind-Up** — *The longer it keeps firing, the faster it fires: up to triple speed.*
- Rule: while the tower has had a target in the last 1.5 s, its fire rate gains +15% per second of continuous firing, up to +200%. After 1.5 s without a target it resets to 0.
- Ranks: once.
- Trade-off: slow start each wave; enormous in long waves and with the board full. Bosses and hordes keep it spun up.
- Look: sling whirls faster, the bow is drawn faster, the gatling barrels spin and glow orange-white, the laser emitters go from cyan to white; a small arc meter on the tower fills. Sound: `pulse` pitch rises with the spin (PlayOptions.pitch, no new sound).
- Build: small. One float per tower (`spin`), updated in `towerStep`, multiplied into the cooldown add.
- Combines with: Hailstorm, Split Shot, Golden Shot (the counter fills faster). The Gatling's signature.

**8. Heavy Rounds** — *One shot where there were three, each hitting four times as hard.*
- Rule: fire rate x0.33, damage x4. Each hit also knocks small enemies back 0.1 tiles along the lane.
- Ranks: once.
- Trade-off: same rough DPS (+20%), but per-hit damage beats armour and shields' regen timer is still reset. It is the "my Shooter keeps bouncing off brutes" answer.
- Look: bigger stones / longbow / heavy crossbow bolts / big-bore gun / slow fat pulses; thick short tracers, heavy recoil animation. Sound: `pulse` at low pitch + `hit`.
- Build: small (multipliers) + tiny knockback (`e.d -= 0.1` for non-boss enemies with r < 0.2, clamped at 0).
- Combines with: Punch-Through, Golden Shot, Rend. Risk: pulls toward the Marksman's feel, so it is in the long list, not the shortlist.

### C. Range and placement changers

**9. Crosshairs** — *Sees the whole row and column it stands in, end to end. Line it up with the lane.*
- Rule: in addition to its normal circle, the tower targets any enemy within 0.6 tiles of its own row or column, across the whole board.
- Ranks: once.
- Trade-off: none, but its value depends on where it stands. Every column crosses all four horizontal runs of this lane, so any tile already gets four long lines of sight; a tile at the end of a horizontal run sees the whole run.
- Look: two faint cyan guide lines across the board along its row and column when selected; the tower gets a cross-shaped sight on top.
- Build: small to medium. Extend `computeTiles` with the lane tiles in its row and column, and the range test in `targets()` with the band test. Perf: more tiles to scan per shot (up to ~18 lane tiles); fine.
- Combines with: Punch-Through and Split Shot. Strange placement toy; may confuse players who expect circles (see Risks).

**10. Point Blank** — *Hits harder the closer the enemy: up to +150% damage right next to it.*
- Rule: damage x(1 + 1.5 x (1 - distance / range)). A target at the edge of range gets +0%.
- Ranks: once.
- Trade-off: rewards hugging the lane; pairs naturally with Hailstorm.
- Look: tracers are short and fat near the tower; impact sparks larger at close range.
- Build: small (one multiply in `firePulse`, distance is already computed in `targets()`).
- Combines with: Hailstorm, Heavy Rounds, Scatter Shot. Overlaps Hailstorm in role, so long list only.

### D. Crowd tools

**11. Shrapnel** — *Enemies this tower kills burst into 3 fragments that hit enemies nearby.*
- Rule: on a kill by this tower, 3 fragments hit the 3 nearest enemies within 1 tile for 50% of the killing hit's damage (no crit). Fragment kills do not make more fragments.
- Ranks: up to 2. Rank 2: 5 fragments, 1.3 tiles.
- Trade-off: none; strong against swarmling hordes, nothing against a lone boss (that is fine, the rest of the kit handles bosses).
- Look: a small 3-to-5 line starburst at the dead enemy, in cyan. Sound: none extra (kill sound already plays).
- Build: medium. Push the kill onto the existing death queue (`dq`, capped by `QUEUE_CAP`) with the source tower; one `query` per kill. Perf: a Hailstorm Shooter can kill 50+ swarmlings a second; the queue cap protects the frame. Distinct from the Chain Reaction perk (that is % max hp, all towers, radial blast).
- Combines with: Hailstorm, Split Shot, Scatter Shot. Chains with Chain Reaction for absurd hordes.

**12. Suppressing Fire** — *Every hit slows the enemy by 20% for half a second.*
- Rule: hits apply a 20% slow for 0.5 s through `slowE` (bosses get half, as today). Does not stack with itself; strongest slow wins as today, and the 85% cap holds.
- Ranks: up to 2 (30%, 0.8 s).
- Trade-off: none; with Split Shot it is a light area slow.
- Look: hit enemies trail a short cyan streak backwards. 
- Build: small (one `slowE` per hit).
- Combines with: Ice Breaker (slowed enemies are crittable), Snare towers. Overlaps the Snare's job, so long list.

### E. Boss and big-target tools

**13. Rend** — *Each hit strips a little armour and shield. Wears down even the toughest.*
- Rule: each hit removes 4% of the target's starting armour (permanently, to 0) and its shield takes the hit at x2 (shield damage doubled). Effect is on the enemy, so every tower benefits after the Shooter has worked it over.
- Ranks: up to 2. Rank 2: 8% armour per hit, shield x3.
- Trade-off: none. This is the Shooter's answer to its natural weakness (small hits vs flat armour) and turns it into the boss softener for the Marksman.
- Look: hit enemies throw off grey metal flakes; armoured enemies drawn with a cracked outline once they are below half their armour. Sound: `hit` at a metallic pitch, rate-limited by the existing tokens.
- Build: small. `hurt()` gets a flag `F_REND`; armour is a per-enemy number already (`e.armor`), so store `e.armor0` at spawn and subtract.
- Combines with: Split Shot, Hailstorm (strips a boss to bare metal in seconds), every other tower.

**14. Lock-On** — *Each hit in a row on the same enemy deals 10% more, up to +300%.*
- Rule: per tower, while consecutive shots hit the same primary target, damage +10% per hit, max +300% (after 30 hits). Switching target resets it. Extra targets from Split Shot use the stack at half value.
- Ranks: once.
- Trade-off: best in "strong" mode on bosses and brutes; in "first" mode on a swarm it resets constantly. Not a trap: the player sees the stack ramp.
- Look: the tracer to the locked target thickens and goes from cyan to white as the stack grows; a small reticle sits on the locked enemy. Sound: `pulse` pitch steps up with the stack.
- Build: small. Two fields per tower (`lockId`, `lockN`).
- Combines with: Wind-Up, Hailstorm, Rend. The boss melter.

### F. Status and synergy with other families

**15. Incendiary** — *Hits set enemies on fire: 40% of the hit again as burn over 2 seconds.*
- Rule: each hit adds burning: 40% of the hit's damage spread over 2 s, ignores armour (like poison, `F_PIERCE`). A new hit refreshes the duration and adds to the burn (burn per second capped at 3x this tower's per-hit damage, so stacking stays bounded).
- Ranks: once.
- Trade-off: none.
- Look: by form: fire stones in a sling (embers in the sling pouch), fire arrows, pitch-soaked bolts, incendiary rounds (orange tracer tips), plasma pulses. Burning enemies flicker. Note the warm-enemy / cool-tower rule: burning should be a cool-blue flame on the enemy or a white-cyan flicker so the player's effect still reads as "ours".
- Build: medium. A new per-enemy `burn`/`burnUntil` handled exactly like `poison` in `moveEnemies`; one more branch per enemy per step (cheap). Coordinate with other designers: if another family introduces "burning", it must be the same status.
- Combines with: Plague (a burning AND poisoned enemy), Split Shot, Hailstorm, Catalyst on the Marksman (if burn is treated like poison there).

**16. Ice Breaker** — *Always crits slowed or frozen enemies.*
- Rule: hits on an enemy that is slowed (`time < slowUntil`) or frozen are guaranteed crits.
- Ranks: once.
- Trade-off: needs a Snare nearby to shine, but Suppressing Fire on another Shooter or the same tower provides the slow; with a Snare it is a 100% crit tower.
- Look: frost-blue crit sparks and a "crack" spark on frozen enemies.
- Build: small (one check before the crit roll in `hurt()`).
- Combines with: Snare, Ricochet (every bounce on a slowed enemy crits, so chains run to the cap), Lethality perk.

(Deliberately absent: a "mark" status. Marking enemies for everyone is the Marksman's job, see marksman.md "Painted Target".)

**17. Venom Tips** — *Hits on poisoned enemies spread their poison to one enemy nearby.*
- Rule: when this tower hits an enemy that is poisoned, the nearest unpoisoned enemy within 1 tile gets the same poison per second for 2 s (`POISON_LINGER`). At most one spread per hit.
- Ranks: once.
- Trade-off: does nothing without a Plague tower (unlocks in the Medieval Age), so only offered once the player owns one.
- Look: a green fleck jumps from the hit enemy to its neighbour.
- Build: small (reuses the Contagion spread code in `processQueue`, but on hit instead of on death; one `query` per hit on a poisoned enemy, so cap at 10 spreads per tower per second).
- Combines with: Plague, Split Shot, Hailstorm. Overlaps the Contagion perk in spirit; long list only.

### G. Economy and utility

**18. Bounty Hunter** — *Enemies this tower kills drop 30% more gold. Bosses drop double.*
- Rule: kill gold x1.3 for kills by this tower; boss kills x2.
- Ranks: up to 2 (x1.6 / x3 for bosses).
- Trade-off: none; it competes with combat picks for the slot, so it is the "economy Shooter" choice.
- Look: coins pop from its kills in the Treasury gold; the tower gets a gold band.
- Build: small (multiply in `kill()` when `src` has it).
- Combines with: Treasury, Bounty perk, Hailstorm/Split Shot (lots of kills).

**19. Overwatch** — *When an enemy slips past the other towers, this one hits it for 5x damage.*
- Rule: enemies in the last 25% of the lane take x5 damage from this tower. Its targeting automatically prefers them when any are in range.
- Ranks: once.
- Trade-off: placement: it wants a tile near the exit. It is the "goalkeeper" Shooter.
- Look: a red-tinted reticle; the tower faces the exit when idle.
- Build: small (`e.d > 0.75 * path.len` check).
- Combines with: Eagle Eye, Lock-On. Useful but quiet; long list.

### H. Strange ones (not sure about these)

**20. Golden Shot** — *Every 25th shot is a golden one: 25x damage that punches through everything.*
- Rule: a counter on the tower; the 25th shot of this tower deals 25x damage, always crits, and pierces every enemy along its line within range (like a mini Marksman beam, but only every 25th shot, and range-limited). Echo shots count toward the counter.
- Ranks: up to 2. Rank 2: every 15th shot.
- Trade-off: none. It turns the fire rate into a rhythm the player can see and hear.
- Look: a ring of 25 pips round the tower fills; the golden shot is a thick gold-white tracer with a flash and a floating "GOLD!" crit text. (Gold is the Treasury's colour; consider white-gold so it does not read as money.) Sound: `crit` + `lance` at a higher pitch.
- Build: small to medium (counter + reuse of a line hit like `fireLance`). Perf: trivial.
- Combines with: Hailstorm and Wind-Up (golden shots several times a second at full spin, which is absurd in the best way), Split Shot (all projectiles of that trigger are golden), Ricochet.

**21. Wingman** — *A hawk (later a drone) flies along the lane and shoots for this tower.*
- Rule: the tower gets a companion that hovers above the enemy this tower would target (moving at 4 tiles/s, never more than 4 tiles from the tower) and fires at 50% of the tower's damage and fire rate with range 1.4 from where it is. It inherits all on-hit abilities.
- Ranks: up to 2 (a second companion).
- Trade-off: none; complexity is the cost.
- Look: per age: hawk (Stone, Bronze), falcon with a bell (Medieval), a small kite/balloon with a gunner (Industrial), quadcopter (Modern), orbiting drone (Future). The companion casts a light pool on the lane.
- Build: large-ish (new tiny entity per tower, its own target search through buckets, renderer sprite per age). Perf: one more shooter per tower, fine.
- Combines with: Eagle Eye (the companion reaches far), Split Shot.

**22. Rear Guard** — *A second barrel faces backwards and shoots the enemy furthest behind.*
- Rule: each shot also fires one extra projectile at the target chosen by the opposite targeting mode ("first" -> "last", "last" -> "first", "strong" -> weakest). Full damage.
- Ranks: once.
- Trade-off: none; it is a "double shot with a mind of its own". Maybe confusing next to Split Shot.
- Look: a second head on the tower that turns independently.
- Build: small-medium (second `targets()` call with the other score). Renderer: second head angle.
- Combines with: Punch-Through, Lock-On (each head has its own stack).

---

## 2. Shortlist: the 8 I would ship

| # | Ability | Kind | Ranks | Why |
|---|---|---|---|---|
| 1 | **Split Shot** | behaviour | 3 (double, triple, quad) | The player's own example; obvious, instantly visible, scales with everything. |
| 2 | **Punch-Through** | behaviour | 2 | The player's "piercing", made a Shooter thing (a short tail behind each bullet) so it does not copy the Marksman. |
| 3 | **Hailstorm** | trade-off | 1 | "Lower range but extreme fire rate": a placement decision, and the base of the most absurd builds. |
| 4 | **Eagle Eye** | trade-off / range | 1 | "Extreme range": the opposite build; exclusive with Hailstorm, so two Shooters really diverge. |
| 5 | **Ricochet** | behaviour | 2 | Gives the Crit track a late-game purpose and makes crit builds explode on screen; distinct from Storm because it needs crits. |
| 6 | **Wind-Up** | trade-off / rhythm | 1 | The Gatling fantasy across all forms; audible (rising pitch); multiplies with Hailstorm. |
| 7 | **Rend** | boss / synergy | 2 | Fixes the Shooter's real weakness (armour vs small hits) and makes it the softener every other tower profits from. |
| 8 | **Golden Shot** | strange / rhythm | 2 | Visible, audible, cheap, and turns fire rate into a jackpot; the one strange idea I would bet on. |

Left out but worth keeping in the pool for later or for variety: Lock-On (strong boss tool, but Rend already covers bosses and Lock-On fights Split Shot), Incendiary (needs a new status coordinated with other families), Shrapnel (good, but Split Shot + Hailstorm already handle crowds), Ice Breaker (great synergy; add once the Snare has its own abilities), Bounty Hunter (fine utility; the Treasury should own most economy).

Why this set: three behaviour changers (more bullets, through bullets, bouncing bullets), two range trade-offs that split the family into "corner grinder" and "lookout", one tempo ability, one boss/synergy ability and one jackpot. After five picks from it, a Shooter is clearly one of a handful of machines (see dream builds), and none of them is a beam.

## 3. How they are offered

**(a) Fixed or random:** a hybrid.
- The **first pick (Stone -> Bronze)** is fixed and always the same three: **Split Shot, Punch-Through, Hailstorm-or-Eagle-Eye** (shown as one card each; Hailstorm and Eagle Eye alternate by tower, or show both and drop Punch-Through on alternate towers). This guarantees the player meets their own examples on the very first Shooter they advance.
- Every **later pick is a random draw** from the shortlist pool (abilities still rankable or not yet taken, minus exclusions), seeded per tower so the offer is stable if the player closes and reopens the screen.
- Weighting: an ability the tower already has at rank 1 is offered with 1.5x weight (ranking up is satisfying and builds identity).

**(b) How many at once:** **3 cards.** Phone screen width fits three cards with a 1-3 word name, an icon and a 90-character line. One free reroll per tower per age step (costs nothing but is visible), because the brief says "not a puzzle": the player should never feel stuck with three bad options.

**(c) Age gates:**
- Split Shot rank 3 (quad shot): from the Industrial pick on (the Gatling is where it starts to look right).
- Wind-Up: from the Medieval pick on (Repeating Crossbow is the first form with a mechanism to spin up).
- Golden Shot: from the Industrial pick on (it needs a decent fire rate to be fun, and is a "wow" late).
- Ricochet rank 2: from the Modern pick on.
- Wingman (if it is ever added): Modern pick (first form with a drone; earlier forms can use the hawk but the fantasy peaks later).
- Everything else from the first pick.

**Exclusions:** Hailstorm, Eagle Eye and Scatter Shot are mutually exclusive (picking one removes the others). Heavy Rounds excludes Hailstorm and Wind-Up.

**(d) Dream builds at the Future form (Pulse Laser, five picks):**

1. **"The Lawnmower"** — Hailstorm, Wind-Up, Split Shot x2 (triple shot), Ricochet.
   Placed on a bend tile. At full spin it fires 9x its base rate, three pulses per trigger, every crit bouncing up to three times. The screen shows a solid cyan stream splitting three ways into the bend with white ping-sparks zig-zagging through the crowd; the emitters glow white, the pitch is a whine. Nothing walks through that corner alive.

2. **"The Lighthouse"** — Eagle Eye, Punch-Through x2, Golden Shot x2, Split Shot.
   Sits in the middle of the board and covers half of it. Every shot is two long thin lines punching through four enemies each; every 15th trigger is a pair of golden lines that pierce everything in range. Visually a slow cyan rhythm interrupted by gold-white cracks across the map.

3. **"The Can Opener"** — Rend x2, Split Shot x2, Wind-Up.
   Its job is to make every boss naked: at full spin, a triple stream strips 8% of the boss's armour per hit and triples damage on its shield. Metal flakes rain off the Ironclad; the Marksman next to it then lands its beams on bare hp.

Two Shooters built from the same pool (Lawnmower vs Lighthouse) are opposite in range, rhythm, placement and look; neither looks like a Marksman.

## 4. Risks

**Performance**
- **Tracers:** `fx.tracer` has 40 slots shared by all Shooters, each living 0.09 s. Hailstorm + Wind-Up + Split Shot can trigger ~100 hits/s from one tower; the ring buffer would overwrite itself every frame and other towers' tracers would vanish. Fix: per-tower tracer coalescing (at most one tracer per tower per target slot per 1/30 s; for fire rates above ~15/s draw one persistent "stream" line per target instead of tracers). This is a renderer change in `fx.ts`, small to medium.
- **Hits per second:** `hurt()` is cheap but the floating texts and hit sparks are token-limited already, which is good. Keep Ricochet bounces capped per tower per step (12), Punch-Through limited to a 3x3 bucket scan, Shrapnel on the capped death queue.
- **Sound:** many Shooters at high rate: keep one `pulse` sound per tower per ~60 ms (pitch-varied) regardless of shots.

**Balance**
- Hailstorm x Wind-Up multiply to 9x fire rate; with Split Shot x3 and Twin-Link x2 that is 6 targets. Start Hailstorm at x2.5 if testing shows it dominates; the other numbers can stay.
- Split Shot plus Twin-Link can reach `MAX_MULTI = 8` (7 extra targets). Keep the cap; maybe raise it to 10 for the Future form only.
- Rend is a global debuff in effect (it helps every tower). Cap armour removal at 0 (never negative) and keep it from affecting the minimum-30% rule; the shield multiplier must not apply to boss shields if those appear later.
- Golden Shot plus Echo: Echo shots count toward the counter; that is intended but watch it.
- Ricochet at 100% crit (Ice Breaker, Sharp Eyes stacks) always runs to the cap: that is the fantasy, and the cap keeps it bounded.

**Player confusion**
- Punch-Through on the Shooter vs piercing on the Marksman: the line must say "the 2 enemies right behind it", and the tracer must visibly stop shortly after the target.
- Eagle Eye and Hailstorm being exclusive must be shown on the card ("Replaces Eagle Eye" / greyed with "Can't combine with Hailstorm"), never silently hidden.
- Crosshairs (if ever shipped) breaks the "range is a circle" mental model; the selected-tower view must draw its lines.
- Abilities that change the tower's sprite per form (extra barrels, scopes, gold band) need the art pipeline to support small overlays per form; plan for one generic badge per ability (icon pip under the tower) as the fallback, so the tower is always visibly special even before custom art.

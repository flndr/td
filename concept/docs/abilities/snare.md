# Snare (code: `cryo`): tower abilities

Forms: Tar Pit (Stone) -> Net Thrower (Bronze) -> Caltrop Scatterer (Medieval) -> Barbed-Wire Post (Industrial) -> Cryo Sprayer (Modern) -> Stasis Emitter (Future). Five ability picks for a tower that goes all the way.

## What the Snare is today (from game.ts / config.ts)

- `fireCryo`: every pulse hits **every** enemy in range (base range 1.8, rate 0.85/s, dmg 5), damage scaled by `splashScale(n)` (full to 8 targets, then sqrt falloff), and calls `slowE(e, slow 0.35, dur 1.6)`.
- `slowE`: one slow value per enemy; the strongest slow wins and refreshes; equal slow extends. **Bosses take half the slow.** `MAX_SLOW = 0.85` caps every slow (track Chill can reach 0.75 base).
- Freeze exists only through the run perk Deep Freeze (`mods.t.cryo.freeze`, 6% per pick, max 50%): `FREEZE_TIME = 1.5` s still, then `FREEZE_IMMUNE = 1.5` s in which it cannot be frozen again; **bosses are never frozen**.
- `speedOf`: while `HARD_CAP` (450) enemies are alive, every enemy ignores slows and freezes ("the capped swarm pushes through crowd control"), so a lock-up always resolves.
- The renderer already draws slowed and frozen enemies differently (`render.ts` ~513), so "slowed" and "frozen" are already visible statuses other abilities can build on.

### The guarantees every Snare ability below respects

1. A freeze never lasts longer than `FREEZE_TIME`, is always followed by `FREEZE_IMMUNE`, and never applies to bosses. No ability here creates a second kind of "stop"; Flash Freeze and Shatter go through exactly the same check as Deep Freeze (`time >= frozenUntil + FREEZE_IMMUNE`). Worst case is 50% of the time frozen, 50% at 85% slow = 7.5% of base speed while inside the field, and Snare fields cover only 3–5 tiles of a ~40 tile lane.
2. No slow exceeds `MAX_SLOW`, including the boss rule (Anchor lifts the boss halving, not the cap).
3. Anything that moves an enemy **backwards** (Undertow, Vortex) draws from a per-enemy lifetime budget (`pushed`, in tiles), so the total distance an enemy can ever lose is bounded. Pushback is skipped while `this.full` is true, like slows.
4. While the live cap is reached, all of it switches off (it all goes through `speedOf` or checks `this.full`).

### Naming across forms

Status words stay universal: enemies are "slowed" and "frozen" in every age (the UI and renderer already use them). The ability names below are chosen to read for tar, nets, caltrops, wire, nitrogen and stasis alike. What changes per form is the art of the effect: a frozen enemy is stuck in tar (Stone), wrapped in a net (Bronze), pinned by caltrops (Medieval), snagged on wire (Industrial), iced over (Modern), held in a light-bending bubble (Future). Where a name is very ice-specific I give a per-form flavour title for the ability screen; the short name stays the same.

---

## 1. The long list (18 ideas)

Ranks: "R1/R2/R3" = picking the same ability again at a later age step. "Single" = can only be picked once.

### A. Behaviour changers

**1. Flash Freeze**
- Line: "Every 6 s its pulse freezes everything it touches for a moment."
- Rule: a cooldown timer on the tower (`t.ff`, starts 6 s). When it is ready, the next pulse freezes every non-boss enemy in range that is not immune (same check as Deep Freeze), `frozenUntil = time + FREEZE_TIME`. Bosses in that pulse get the tower's slow at full strength for that pulse. R2: every 4.5 s. R3: every 3.5 s and the frozen field is 30% wider for that pulse.
- Trade-off: none.
- Ranks: 3.
- See / hear: the tower's role ring flashes white a beat before (wind-up glow using `t.charge`), then a hard white-ice ring and a crack sound; enemies inside snap to the frozen look. Tar Pit flavour: "Tar Surge"; Stasis Emitter: "Time Stop".
- Build: `fireCryo` + one timer field; reuse freeze code path. Small. No perf cost (same loop).
- Combines with: Shatter (guaranteed frozen targets), Brittle, Bombard and Marksman (stationary targets cluster), Storm Superconductor.
- Guarantee check: immunity window still applies, so even at R3 plus Deep Freeze an enemy is frozen at most 1.5 s out of every 3 s.

**2. Undertow**
- Line: "Pulses shove enemies back along the lane."
- Rule: each pulse moves every non-boss enemy in range back `0.12` tiles along the lane (`e.d -= 0.12`, not below 0). Each enemy has a lifetime pushback budget of `1.5` tiles (`e.pushed`); once spent, Undertow no longer moves it. R2: 0.18 per pulse, budget 2.5. R3: bosses are pushed too, with their own budget of 0.6 tiles. Skipped while the live cap is reached.
- Trade-off: none.
- Ranks: 3.
- See / hear: enemies visibly jolt backwards each pulse; the ring is drawn contracting inward instead of expanding; a low "whump". Net Thrower: nets yank; Barbed Wire: the winch reels.
- Build: `fireCryo`; one new field on `EnemyX`; `path.at` already recomputes position each frame. Small. No perf cost.
- Combines with: Cold Snap (many small shoves), Plague pools (enemies walk through the same pool twice), Bombard (lands twice on the same crowd), Vortex (shares the budget).

**3. Long Throw**
- Line: "Hurls its snare onto the lane far away instead of pulsing around itself."
- Rule: the tower targets one enemy (by its targeting mode) within `range x 2` and its pulse is centred on that enemy with radius `range x 0.65` (1.8 base range -> 3.6 reach, 1.17 field). Same damage, slow and freeze as a normal pulse.
- Trade-off: smaller field in exchange for reach and aim; it now follows the targeting mode (first / strong / last), which is new for the Snare.
- Ranks: single.
- See / hear: a projectile in the form's style (tar glob, weighted net, caltrop handful, wire bola, nitrogen canister, stasis seed) flies out with `fx.tracer`, then the ring opens where it lands. A "thwip" then the normal pulse sound.
- Build: `targets(t, 1)` with a longer `tiles` list, then `query(x, y, r, true)` around the target. Instant (no flight) keeps it simple; a 0.25 s flight via the existing `Shell` pool is optional. Small-medium. Perf identical to a Bombard shot.
- Combines with: Cold Snap (a rapid-fire net gun), Icicle, Anchor with "strong" mode (follows the boss), Undertow. Lets a Snare sit inside a tower cluster and still cover a distant bend.

**4. Spreading Frost**
- Line: "Slowed enemies that die pass their slow to everyone around them."
- Rule: when an enemy that is slowed by a Spreading Frost tower dies (`e.chillSrc` set and `time < slowUntil`), every enemy within 0.9 tiles gets that slow for the full duration via `slowE`. It does not spread freezes. R2: radius 1.3 and the spread also does 50% of the tower's pulse damage once.
- Trade-off: none.
- Ranks: 2.
- See / hear: a little burst of frost (or tar spatter / net fragments) at the death, a soft tinkle.
- Build: same death queue as Contagion (`dq`, `QUEUE_CAP` 120 per step, one `query`). Small. Perf bounded by the existing queue cap.
- Combines with: anything that kills a lot (Shooter, Storm Fork); stacks into a slowed lane far past the tower's range.

### B. Big trade-offs (offered as an either/or pair: taking one removes the other from the pool)

**5. Blizzard**
- Line: "Huge field, gentler pulses: range +70%, damage halved."
- Rule: `range x 1.7`, pulse damage `x 0.5`. Slow, freeze and every other ability work on the whole larger field.
- Trade-off: damage for coverage. Brittle, Coolant-style support and slows are what this tower is for, so the trade is exciting, not a trap.
- Ranks: single.
- See / hear: the ground ring is visibly huge; the pulse ring is drawn with drifting flakes (ash for Tar Pit, a wide net cast for Net Thrower).
- Build: one multiplier in `computeStats`; `computeTiles` already follows range. Small. Perf: more enemies per pulse, already one loop.
- Combines with: Brittle (amplify a whole bend), Spreading Frost, Conductive, Flash Freeze.

**6. Cold Snap**
- Line: "Small field, frantic pulses: range -40%, three times the pulse rate."
- Rule: `range x 0.6`, `rate x 3`, pulse damage `x 0.8`. Net: about 2.4x damage on a much shorter piece of lane.
- Trade-off: reach for intensity.
- Ranks: single.
- See / hear: rapid stutter of small rings, the tower shivers; a fast ticking sound (the existing pulse sound with a shorter variant, rate-limited).
- Build: multipliers in `computeStats`. Small. Perf: 3x pulse loops on few enemies; `hitTokens` already throttles effects.
- Combines with: Undertow (machine-gun shoves), Long Throw, Shatter, Icicle (fires every 3rd pulse, so 3x as many icicles).

### C. Range and placement changers

**7. Coolant**
- Line: "Neighbouring towers run cool: towers next to it fire 20% faster."
- Rule: every non-Snare tower whose centre is within 1.5 tiles of this tower (its eight neighbours) gets `rate x 1.2`. Several Coolants do not add up (strongest wins, like Rally); it multiplies with Rally. R2: +30%. R3: +40% and reach 2.3 tiles (two rings of neighbours).
- Trade-off: none.
- Ranks: 3.
- See / hear: thin ice-blue pipes (rope and water buckets at Stone, copper pipes at Industrial, light conduits at Future) drawn from the Snare to each cooled tower; cooled towers show frost on their barrels.
- Build: in `recompute()` next to the Beacon loop (a second "strongest wins" pass). Small. No runtime cost (computed on change only).
- Per-form flavour title: Tar Pit "Cold Spring", Net Thrower "Water Bearers", Cryo Sprayer "Coolant", Stasis Emitter "Time Dilation".
- Combines with: every damage tower; Rally (multiplies); Brittle (the cluster both hits harder and faster). This is the "put one in every cluster" ability.

**8. Anchor**
- Line: "Big enemies feel its full slow, and its pulses hit them three times as hard."
- Rule: against bosses and large enemies (`r >= BIG_R`: Brute, Splitter, Titan), this tower's slow is not halved (bosses still capped at `MAX_SLOW`, still never frozen) and lasts 2x as long; its pulse damage on them is `x 3` and not reduced by `splashScale`. R2: `x 5`.
- Trade-off: none.
- Ranks: 2.
- See / hear: large enemies inside the field are drawn with chains / tar strands / wire to the tower; a heavy clank when it pulses on one.
- Build: two branches in `fireCryo` and `slowE` (a parameter `full`). Small.
- Combines with: Long Throw in "strong" mode, Brittle, Marksman and Bombard which love slow big targets.
- Guarantee check: bosses gain at most 85% slow, never a freeze.

### D. Crowd tools

**9. Vortex** (also one of the strange ones, see G)
- Line: "Pulses pull the crowd together into one tight knot beside the tower."
- Rule: each pulse moves enemies in range toward the lane distance `dc` nearest the tower: those ahead of it move back by `min(0.15, e.d - dc)`, those behind move forward by `min(0.15, dc - e.d)`, and their lateral offset `off` is halved. Backward moves use the same `pushed` budget as Undertow (1.5 tiles). Bosses are not moved.
- Trade-off: it also pulls stragglers forward a little, so it slightly speeds up the back of the crowd.
- Ranks: single.
- See / hear: a spiral ring; enemies visibly bunch into a ball at the tower's side.
- Build: `dc` precomputed per tower when it is placed (closest point on the path). Small-medium.
- Combines with: Bombard and Plague (one blast or one pool on the whole knot; note the splash soft cap), Storm Fork (short jumps). It creates a kill zone without a layout puzzle: wherever the Snare stands is the kill zone.

**10. Frostbite**
- Line: "Enemies it slows keep taking damage until the slow wears off."
- Rule: each pulse also sets a damage-over-time on hit enemies of 40% of the pulse damage per second (strongest wins, like poison) until their slow ends (`slowUntil`). Ignores armour like poison. R2: 70%, and the slow lasts 1 s longer.
- Trade-off: none.
- Ranks: 2.
- See / hear: slowed enemies trail tiny ice-blue (tar-black, blood-red at Barbed Wire) flecks.
- Build: one field pair on `EnemyX` (`bite`, uses `slowUntil`), one branch in `moveEnemies` beside the poison tick. Small. Perf: one comparison per enemy per step.
- Combines with: Blizzard, Brittle, Undertow (enemies stay slowed, so bitten, longer).

### E. Status and synergy with other families

**11. Brittle**
- Line: "Enemies it slows take 20% more damage from every tower."
- Rule: each pulse marks hit enemies `vuln = 0.2`, `vulnUntil = slowUntil`. `hurt()` multiplies incoming damage by `1 + vuln` (before armour) while active. Several Brittle Snares do not add up (strongest wins). Bosses get half. R2: 30%. R3: 40%.
- Trade-off: none.
- Ranks: 3.
- See / hear: marked enemies get a cracked white outline (cracked tar crust, torn net, frost cracks, a flickering stasis shimmer); the damage numbers on them are tinted ice-blue.
- Build: two fields on `EnemyX`, one multiply in `hurt()`. Small. Perf: negligible.
- Combines with: everything. This is the core "every cluster wants one" ability.

**12. Shatter**
- Line: "Frozen enemies take double damage and burst into shards when they die."
- Rule: the tower gains its own 5% freeze chance per pulse (added to Deep Freeze, total capped at 50%, same immunity rules). Any frozen enemy (frozen by anything) takes `x 2` damage from all sources. When a frozen enemy dies, it bursts for 10% of its max health to enemies within 0.9 tiles (through the death queue, like Chain Reaction). R2: `x 2.5`, burst 15%.
- Trade-off: no effect on bosses (never frozen); it is a crowd ability.
- Ranks: 2.
- See / hear: frozen enemies glint; on death a shard star and a glassy crack (tar shards, snapped net, popped bubble at Stasis).
- Build: freeze already exists; `hurt()` multiplier when `time < frozenUntil` and any Shatter tower exists (a global flag in mods is enough since the bonus is per enemy); the burst reuses the `boom` path in `processQueue`. Small-medium. Perf: bounded by `QUEUE_CAP`.
- Note vs run perks: Chain Reaction (8% on every death) is run-wide and passive; Shatter is tied to freezes this tower causes and is visibly different.
- Combines with: Flash Freeze, Cold Snap (more freeze rolls), Storm Superconductor, Marksman.

**13. Conductive** (Storm synergy)
- Line: "Enemies it slows are soaked: lightning jumps further and hits them 30% harder."
- Rule: hit enemies get `wetUntil = slowUntil`. In `fireTesla`, a jump onto a wet enemy may reach 2x `TESLA_JUMP` (3.2 instead of 1.6) and lightning damage on wet enemies is `x 1.3`.
- Trade-off: does nothing without a Storm tower near it, so it only appears in the pool once a Storm tower exists (like perks with `needs`).
- Ranks: single.
- See / hear: wet enemies drip and leave a faint sheen; lightning crackles louder over them.
- Build: one field, two checks in `fireTesla`. Small.
- Combines with: Storm Fork and Leaping Arc; Blizzard.

**14. Toxic Frost** (Plague synergy)
- Line: "Poison on enemies it slows works 50% faster and lingers 2 s longer."
- Rule: enemies hit get `toxUntil = slowUntil`; in `moveEnemies`, poison ticks `x 1.5` while `toxUntil` is active; `poisonUntil` is extended by 2 s on each pulse if the enemy is poisoned.
- Trade-off: only offered once a Plague tower exists.
- Ranks: single.
- See / hear: poisoned-and-slowed enemies turn a sickly ice-green.
- Build: one field, one multiply. Small.
- Combines with: Plague pools, Undertow and Vortex (keep enemies in the pool).

**15. Numbing Cold**
- Line: "Menders in its field cannot heal; its pulses do triple damage to shields."
- Rule: healers in range at the moment of a pulse get `healBlockUntil = time + 2` (skipped in `healers()`); pulse damage that lands on shield is `x 3`.
- Trade-off: niche (Wardens and Menders), so it is a pick for players who see those waves coming.
- Ranks: single.
- See / hear: blocked Menders' heal rings turn grey; shields crack with blue sparks.
- Build: one field, one check in `healers()`, a shield branch in `hurt()` via a flag. Small.
- Combines with: Brittle, Cold Snap.

### F. Economy and utility

**16. Frozen Assets**
- Line: "Enemies that die while it slows them drop 15% more gold."
- Rule: enemies hit get `goldMark = 0.15` until `slowUntil` (strongest wins); `kill()` multiplies their gold by `1 + goldMark`. R2: 25%.
- Trade-off: none, but a weaker combat pick.
- Ranks: 2.
- See / hear: those enemies carry a little gold glint; kill gold texts for large ones are tinted gold-blue.
- Build: one field, one multiply in `kill()`. Small.
- Note vs perks: Bounty and Mint's Bounty track are run-wide; this is local to one field and stacks with them.
- Combines with: Blizzard (bigger field), any heavy killer standing next to it. The mark comes from direct pulses only, not from Spreading Frost.

### G. Strange ones (not sure about them)

**17. Pent-up Cold**
- Line: "While nothing is in range it stores pulses, then releases them all at once."
- Rule: when `fire()` finds no target, the tower banks a charge every `1/rate` s, up to 8. The first pulse that finds enemies spends all charges: damage `x (1 + charges)`, range `x 1.5` for that one pulse, and it freezes (normal immunity rules).
- Trade-off: wants gaps between waves; on a never-ending stream it does nothing. Power-fantasy-friendly because early calling of waves keeps gaps short but each wave still opens with a bang.
- Ranks: single.
- See / hear: the tower visibly swells and glows as charges build (pips around the base); release is a huge ring with screen shake 0.2.
- Build: one counter; `towerStep` already resets `cd` when idle. Small.
- Combines with: Brittle (the first slam marks everything), Spreading Frost, Shatter.

**18. Thermal Shock**
- Line: "Every 4th pulse is a heat flash: no slow, but 5x damage to slowed and frozen enemies."
- Rule: every 4th pulse skips `slowE` and freeze, and instead deals `x 5` damage to every enemy in range that is slowed or frozen at that moment (then ends their freeze). R2: every 3rd.
- Trade-off: one pulse in four does not slow; it also ends freezes early (which only makes the freeze guarantee stronger).
- Ranks: 2.
- See / hear: a red-orange ring breaking the ice-blue rhythm (careful: enemies are warm; use a white-hot ring rather than orange), sizzle sound.
- Build: a pulse counter in `fireCryo`. Small.
- Combines with: Cold Snap (many heat flashes), Flash Freeze, Shatter (frozen kills on the flash burst).

**Vortex** (no. 9, under crowd tools) is the third strange one: it is the only ability that moves enemies forward as well as back, and I am not sure it reads well to a first-time player.

---

## 2. Shortlist: the 8 I would ship

1. **Brittle**: the reason to put a Snare in every cluster; every other tower gets better, which is exactly this family's job. Tiny to build.
2. **Coolant**: the second cluster ability, a placement magnet that rewards building around the Snare rather than a layout puzzle (any neighbour counts). Gives the Snare a supportive role distinct from Rally (fire rate, adjacency, strongest-wins, multiplies with Rally).
3. **Flash Freeze**: the signature crowd moment; makes freezing a tower trait instead of only a run perk, inside the existing immunity guarantee.
4. **Shatter**: turns freezes into big visible pops; gives Flash Freeze a payoff.
5. **Undertow**: the most fun "it's working" feedback on the board; bounded by the pushback budget.
6. **Blizzard** and 7. **Cold Snap**: the either/or trade-off pair the player asked for ("extreme range" / "lower range but extreme fire rate").
8. **Anchor**: the boss tool; without it Snare is weakest exactly where bosses are (half slow, no freeze).

Kept out but good for a later pass: Long Throw (great for the Net Thrower identity; first to add if the pool needs a ninth), Spreading Frost, Conductive and Toxic Frost (add them when the synergy pool for all families is designed together), Frostbite, Frozen Assets, Pent-up Cold, Thermal Shock, Vortex, Numbing Cold.

### How they combine on one tower

- Brittle and Coolant both act on the cluster, so a support Snare with both makes its neighbours hit harder and faster; Blizzard widens Brittle, Coolant's reach is separate (adjacency) so Cold Snap does not shrink it.
- Flash Freeze + Shatter: guaranteed frozen crowd every 3.5–6 s, all of it taking double damage, bursting in chains on death.
- Undertow + Cold Snap: three times as many shoves; the budget still ends it at 1.5–2.5 tiles per enemy.
- Anchor + Brittle + Long Throw ("strong" mode, if Long Throw ships later): a boss-hunting Snare that follows the biggest enemy and makes it take +40% from everyone.

---

## 3. How they are offered

**(a) Fixed or random:** a random draw from the family pool, seeded like the perk draw (deterministic per tower and pick, so reloading does not reroll). With one guarantee: the first pick (Stone -> Bronze) always contains at least one of Brittle or Coolant, so a new player meets the "Snare makes others better" idea immediately. Ranks of abilities the tower already has are part of the pool (a rank-up offer shows "II" / "III"), weighted a little higher so builds deepen.

**(b) How many at once:** three, like level-up perks. The Blizzard / Cold Snap pair counts as two separate cards; picking one removes the other for this tower.

**(c) Age gates (earliest age step the ability can be offered):**
- From the first pick (to Bronze): Brittle, Coolant, Undertow, Blizzard, Cold Snap, Anchor, Long Throw, Frozen Assets.
- From the Medieval step: Flash Freeze, Spreading Frost, Frostbite, Numbing Cold.
- From the Industrial step: Shatter (it needs freezes to have been possible for a while), Conductive (Storm exists from Industrial), Toxic Frost (Plague from Medieval, so from Industrial is safe), Pent-up Cold, Vortex.
- From the Modern step: Thermal Shock; R3 of Brittle, Coolant, Flash Freeze, Undertow.

**(d) Dream builds at the Stasis Emitter (Future form):**

1. **"Glacier Heart"** (support): Brittle III, Coolant III, Blizzard, Anchor II. A floating stasis ring in the middle of eight guns: every enemy within three tiles takes +40% damage from everything, every gun in two rings around it fires 40% faster, and bosses crawl at full slow while it hits them five times as hard. The board around it lights up with conduits and every damage number nearby is ice-blue.
2. **"Shatterstorm"** (crowd killer): Cold Snap, Flash Freeze III, Shatter II, Brittle II, Undertow. A tiny, furious field: every 3.5 s the whole knot freezes, takes 2.5 x 1.3 damage, and every frozen death bursts into the next; between freezes it shoves them back into itself. Bursts chain across the bend like popcorn.
3. **"The Riptide"** (with Long Throw and Spreading Frost if they ship): Long Throw, Undertow III, Spreading Frost II, Brittle, Toxic Frost. Sits in a cluster, hurls stasis seeds two bends away, drags the head of every wave back through a Plague pool, and its slow spreads down the lane with each death.

---

## 4. Risks

**Balance**
- Brittle and Coolant are multipliers on other towers; with several Snares each must stay "strongest wins" per enemy / per tower or they snowball. Brittle applies before armour, which also makes it a soft armour answer; watch the Brute numbers.
- Shatter x Brittle x Rally x crits multiply: fine for a power fantasy, but test the late-game damage numbers for overflow of `fmt` readability (already handled up to e-notation).
- Flash Freeze + Deep Freeze + Shatter on several Snares could approach the 50% frozen duty cycle across a whole bend. Guarantee holds (immunity window, no bosses, cap override), but it may feel like the swarm stalls. If playtests show that, raise `FREEZE_IMMUNE` for enemies frozen by Flash Freeze to 2.5 s rather than touching the rule.
- Undertow and Vortex: the per-enemy budget is the safety; it must also be reset for split mites (they spawn fresh, fine) and never refunded.
- Anchor removes the boss slow halving; with Chill maxed a boss would sit at 85% slow. Bosses have lives 5 and are the age's climax; 85% slow on the climax may be too much. Fallback: Anchor gives bosses 75% of the slow instead of 50%.

**Performance**
- Everything here runs inside the existing per-pulse loop or in `recompute()`. New per-enemy fields: `vuln/vulnUntil` (Brittle), `pushed` (Undertow/Vortex), `wetUntil` (Conductive), `bite` (Frostbite), `toxUntil`, `goldMark`, `healBlockUntil`. Fields on an existing object are cheap; no new arrays.
- Death-triggered effects (Shatter burst, Spreading Frost) go through the `dq` queue with `QUEUE_CAP`, like Chain Reaction and Contagion.
- Cold Snap triples pulse sound and ring effects; rate-limit the `cryo` sound per tower and lean on `hitTokens`.

**Confusion**
- "Frozen" for a Tar Pit or Net Thrower: keep the word "frozen" in UI text (it is a game status), and draw it per form. Same for "slowed".
- Coolant vs Rally: both speed up neighbours. Make the difference visible in the ability text ("next to it"; "does not stack with other Coolants, does stack with Rally") and in the cooled towers' frost marks versus Rally's white aura.
- Pushback being "eaten up" silently after 1.5 tiles may read as the ability turning off. Show it: an enemy with an empty budget no longer jolts and gets a faint "slipped free" tint; keep the line honest ("shove enemies back a little").
- Shatter does nothing to bosses; say "frozen" plainly in the line so the player knows bosses are excluded (bosses are never frozen, already true for Deep Freeze).

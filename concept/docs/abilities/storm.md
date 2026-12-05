# Storm (code: `tesla`): tower abilities

Forms: Tesla Coil (Industrial) -> Arc Projector (Modern) -> Storm Lattice (Future). Only two age steps, so under the base rule only two ability picks. Section 3 proposes how to make that feel like a full tower.

## What the Storm is today (from game.ts / config.ts)

- `fireTesla`: picks ONE target by targeting mode within range (base 2.3), then jumps `chain` times (base 4, track +1 per level up to +12, run perk Arc Storm +2 per pick) to the nearest unhit enemy within `TESLA_JUMP = 1.6` tiles of the previous one. Each hop does 85% of the previous hop's damage, floor 30%. Damage 36 base, rate 1.2/s, crits allowed, **not** reduced by `splashScale` (each hop is a separate hit).
- The chain is collected first (one `query` per hop) and damage applied afterwards; `shotMark` stops it hitting the same enemy twice. `fx.bolt(points)` draws the polyline.
- Cost per shot: 1 + chain spatial queries. With chain 16+ late game and several Storms at high fire rate, this is the family most sensitive to "multiply the work" abilities; every idea below states its query count.
- The lane rows are 3 tiles apart (y = 2, 5, 8, 11), so a jump of 1.6 never crosses from one lane row to the next; a tower between two rows covers both with its range but its chain stays on one row.

Names below work for a copper coil, a capacitor projector and an alien crystal lattice alike: they describe lightning, which all three throw.

---

## 1. The long list (17 ideas)

Ranks: "R1/R2/R3" = picking the same ability again. Storm abilities are deliberately bigger than other families' (see section 3), so most have 2–3 ranks.

### A. Behaviour changers

**1. Fork**
- Line: "Lightning branches: every jump splits in two."
- Rule: the chain becomes a tree. From each struck enemy the bolt jumps to the 2 nearest unhit enemies within `TESLA_JUMP`. Falloff applies per generation (depth), not per hit. Total hits are capped at `1 + 2 x chain`. R2: cap `1 + 3 x chain`, and the first generation splits in 3.
- Trade-off: none (a tree reaches fewer tiles down the lane than a long single chain, but hits far more).
- Ranks: 2.
- See / hear: `fx.bolt` called once per branch (or a new `fx.bolts` that takes several polylines); the shot looks like a real lightning tree. Louder crack.
- Build: breadth-first queue in `fireTesla` reusing `candE` (needs a bigger buffer than `MAX_MULTI`). One `query` per struck enemy: up to `1 + 2 x chain` queries per shot. Medium. Perf: the largest cost on this list; mitigate by querying each struck enemy once and taking the two nearest from one result.
- Combines with: Leaping Arc (wide tree across rows), Superconductor, Arc Flash, Snare Conductive.

**2. Twin Coil**
- Line: "Fires two separate chains each shot, starting on different enemies."
- Rule: picks the top 2 targets by mode; the second chain starts on the second target and cannot hit anything the first chain hit. R2: three chains.
- Trade-off: none.
- Ranks: 2.
- See / hear: two (three) bolts leave the tower from two electrodes; the Tesla Coil grows a second toroid, the Lattice two crystals light.
- Build: loop the existing chain code with the shared `shotMark`. Small. Perf: x2 / x3 queries per shot.
- Note vs Echo perk: Echo is a chance to repeat a whole shot on the same target; Twin Coil is always on and spreads to different targets.
- Combines with: Rebound (each chain rebounds on its own target), Arc Focus.

**3. Afterstrike**
- Line: "Each bolt strikes again half a second later along the same path."
- Rule: the hop positions of a shot are stored; 0.5 s later a second bolt hits whatever enemy is nearest to each stored point within 0.5 tiles, at 50% damage. R2: 75%.
- Trade-off: none.
- Ranks: 2.
- See / hear: a fading afterimage of the bolt that flashes again; a delayed thunder roll.
- Build: a small fixed pool of pending strikes per tower (points array, time). One `query` per point. Small-medium. Perf: doubles queries; pool size capped (say 4 pending per tower).
- Combines with: Thunderclap (one huge shot, one huge echo), Snare slows (the same enemies are still there).

### B. Big trade-offs (an either/or pair: picking one removes the other)

**4. Thunderclap**
- Line: "One shot every 2.5 s, but each strike is a giant: 4x damage, +4 jumps, no falloff."
- Rule: `rate x 0.33`, `dmg x 4`, `chain + 4`, and hops keep full damage (falloff disabled). Net damage ~1.3x on single targets and much more on crowds, in big slow beats.
- Trade-off: slow beat; misses short gaps.
- Ranks: single.
- See / hear: the tower visibly charges (`t.charge` drives a growing glow and humming), then a thick white-violet bolt, screen shake 0.25 and a thunderclap.
- Build: multipliers in `computeStats`, one flag in `fireTesla`. Small. Perf: fewer shots, so cheaper.
- Combines with: Arc Focus (each beat stacks harder), Afterstrike, Snare Brittle.

**5. Arc Welder**
- Line: "Short range, never stops: range -40%, four times the fire rate, quarter damage."
- Rule: `range x 0.6`, `rate x 4`, `dmg x 0.3`, `chain - 1` (min 2). The tower holds a near-continuous arc on whatever is close.
- Trade-off: reach and per-hit damage (armour bites harder: armour is flat per hit) for constant fire.
- Ranks: single.
- See / hear: a sustained crackling arc that flickers between a few enemies near the tower; buzz instead of cracks (one looping sound per tower, not one per shot).
- Build: multipliers. Small. Perf: x4 shots at chain ~3–4 = similar query count to a normal Storm at chain 16. Watch it with Fork.
- Combines with: Static Charge, Superconductor, Snare Cold Snap cluster; pairs badly with armour, which is why it is offered next to Thunderclap.

### C. Range and placement changers

**6. Leaping Arc**
- Line: "Jumps reach 3 tiles: lightning leaps across to the next stretch of lane."
- Rule: `TESLA_JUMP` for this tower is 3.1 instead of 1.6, and the jump prefers (via a small score bonus) enemies on a different lane segment once per shot. Tower range +20%.
- Trade-off: none.
- Ranks: single.
- See / hear: long arcing bolts jumping over the ground between two lane rows; on the Lattice they bend over the crystal spires.
- Build: per-tower jump distance; `query` radius bigger (more buckets scanned, about 4x tiles). Small. Perf: moderate (each query scans ~49 tiles instead of ~16).
- Combines with: Fork (a tree spread over two rows), placing Storms between lane rows; Snare Conductive (3.2 jump becomes 6.2 between wet enemies: cap it at 3.5).

**7. Thunderhead**
- Line: "Every 6 s a bolt falls from the sky on the biggest crowd anywhere."
- Rule: a timer per tower (6 s). When ready, it picks the lane tile with the most enemies in the whole board (from the bucket counts `bStart`, a cheap scan of ~40 lane tiles) and starts a full chain there at 3x damage, ignoring range. R2: every 4 s. R3: every 3 s and it starts two chains.
- Trade-off: none.
- Ranks: 3.
- See / hear: a cloud shadow drifts over the target, then a vertical bolt from the top of the screen and a big thunder. The tower's top flashes in sync.
- Build: bucket counts already exist after `bucket()`. Small-medium. Perf: one extra chain every few seconds.
- Combines with: Fork, Superconductor, Snare Vortex (it finds the knot). Gives a Storm placed anywhere a share of the whole board.

**8. Relay**
- Line: "Bolts can pass through nearby Storm and Snare towers and leap on at full power."
- Rule: when a hop cannot find an enemy, or once per shot if a friendly Storm or Snare tower is within 2 tiles of the current enemy, the bolt jumps to that tower and restarts from it: picks that tower's nearest enemy, falloff resets to 100%, remaining jumps continue. Each tower can relay once per shot.
- Trade-off: none, but it rewards a specific layout, so it must never be the only good pick.
- Ranks: single.
- See / hear: bolts visibly touching down on neighbouring towers, which spark and hum.
- Build: tower list check (few towers) in `fireTesla`. Small-medium. Perf: small.
- Combines with: Twin Coil, several Storms in a line, Snare clusters.

### D. Crowd tools

**9. Arc Flash**
- Line: "Enemies its lightning kills explode in a small spark of new lightning."
- Rule: an enemy killed by this tower's chain fires a 2-jump mini-chain from its position at 40% of the tower's damage (no further Arc Flash from those kills). At most 3 Arc Flashes per shot. R2: 3 jumps, 60%.
- Trade-off: none.
- Ranks: 2.
- See / hear: small violet starbursts with short bolts off each kill.
- Build: through the death queue (`dq`) with a flag, like Chain Reaction; `QUEUE_CAP` bounds it. Small-medium. Perf: up to 3 x 2 extra queries per shot.
- Note vs Chain Reaction perk: that perk is run-wide area damage on every death; Arc Flash is lightning from this tower's kills only and needs living neighbours to jump to.
- Combines with: Fork, swarm waves (Swarmlings).

### E. Boss and big-target tools

**10. Rebound**
- Line: "When there is no one left to jump to, the lightning hits its first target again."
- Rule: jumps that find no unhit enemy instead strike the first target again at 60% damage each (no falloff beyond that). R2: 80%.
- Trade-off: none; does nothing in a dense crowd, everything against a lone boss.
- Ranks: 2.
- See / hear: the bolt zig-zags between the target and the tower / the air above it, a rapid crackle.
- Build: in the chain loop: `if (!best) chain[len++] = first`. Small. Perf: fewer queries than a normal chain (stop querying once one fails).
- Combines with: Thunderclap, Arc Focus, high Chain track levels (all those jumps finally hit something on boss waves).

**11. Arc Focus**
- Line: "Each strike on the same main target is 15% stronger, up to +150%."
- Rule: if this shot's first target is the same enemy as last shot's (`t.aim`), a stack counter grows by 1 (max 10); damage of the whole chain `x (1 + 0.15 x stacks)`; switching target resets to 0. R2: +20% per stack, max 12.
- Trade-off: none; best on "strong" targeting mode.
- Ranks: 2.
- See / hear: the bolt thickens and whitens as stacks build; a rising pitch on the shot sound; a small stack pip ring under the tower.
- Build: one counter. Small.
- Combines with: Rebound (lone boss gets hit chain+1 times at up to 2.5x), Twin Coil.

### F. Status and synergy with other families

**12. Superconductor** (Snare synergy)
- Line: "Slowed enemies take 40% more from its lightning; frozen ones take double."
- Rule: per hop, damage `x 1.4` if the enemy is slowed (`time < slowUntil`), `x 2` if frozen. Jumps between slowed enemies reach 1.5x `TESLA_JUMP`. Offered once a Snare tower exists.
- Trade-off: needs a Snare; that is the point (Snare's job is to make others better).
- Ranks: single.
- See / hear: hops onto slowed/frozen enemies are drawn whiter and burst ice sparks.
- Build: two checks per hop. Small.
- Combines with: Snare Flash Freeze, Shatter, Brittle, Conductive (the Snare-side mirror; together they make jumps reach 3.2 x 1.5, capped at 3.5).

**13. Charged Toxin** (Plague synergy)
- Line: "Lightning carries poison: the first poisoned enemy it hits poisons the whole chain."
- Rule: if any hop strikes a poisoned enemy, every later hop applies that poison (value and source, `POISON_LINGER` duration) to its target. R2: and poisoned enemies take +30% lightning damage.
- Trade-off: offered once a Plague tower exists.
- Ranks: 2.
- See / hear: the bolt turns violet-green after the poisoned hop.
- Build: a few lines in the damage loop. Small.
- Combines with: Plague pools, Fork (poison spreads as a tree), Snare Toxic Frost.

**14. Static Charge** (synergy with every damage tower)
- Line: "Enemies it hits stay charged: other towers' hits on them spark an extra arc."
- Rule: hit enemies get `chargedUntil = time + 3`, `chargedBy = t`. When any other tower hits a charged enemy, an arc jumps from it to its nearest neighbour within 1.6 tiles for 30% of that hit's damage (credited to the Storm). Rate limit per Storm tower: at most 8 such arcs per second (token bucket like `hitTokens`).
- Trade-off: none.
- Ranks: 2 (R2: 50%, 12 arcs/s).
- See / hear: charged enemies crackle with tiny violet sparks; every Shooter hit on them throws a mini bolt.
- Build: field on `EnemyX`, one check in `hurt()` (must not recurse: the arc itself does not trigger Static Charge), one `query` per arc. Medium. Perf: bounded by the per-tower token bucket.
- Combines with: Shooter (high fire rate), Marksman (piercing beam through a charged crowd), Arc Welder (keeps everything charged).

**15. EMP**
- Line: "Lightning deals triple damage to shields and stops them recharging for 4 s."
- Rule: hops do `x 3` to shield; set `shieldAt = time + 4` (shield regen waits `SHIELD_DELAY` after `shieldAt`, so this pushes it back 4 s more). R2: also Menders hit cannot heal for 3 s.
- Trade-off: niche.
- Ranks: 2.
- See / hear: shields hit flicker out with a blue-white fizz.
- Build: a flag through `hurt()`. Small.
- Combines with: Fork (stripping a whole Warden wave), Snare Numbing Cold.

### G. Economy and utility

**16. Dynamo**
- Line: "Every hit charges a battery; each full battery pays out gold."
- Rule: each hop adds 1 charge; every 150 charges pays gold equal to 2% of the current wave's kill gold (`run.def.gold x mods.gold`). R2: every 100.
- Trade-off: a weaker fight pick, scales with crowds and with chain length (rewards the chain track).
- Ranks: 2.
- See / hear: a battery gauge on the tower base fills with violet light; payout shows a "+gold" text and a coil whine.
- Build: one counter. Small.
- Note vs Treasury and perks: those pay on a timer or per kill globally; Dynamo pays per lightning hit and so grows with this tower's build.
- Combines with: Fork, Arc Welder.

### H. Strange ones (not sure about them)

**17. Ball Lightning**
- Line: "Instead of a bolt, it rolls a crackling ball up the lane that zaps everything it passes."
- Rule: each shot launches a ball at the first target's lane position that travels **backwards** along the lane (against the enemies) at 2 tiles/s for 2.5 s, zapping every enemy within 0.6 tiles every 0.25 s for `dmg x 0.35` (no chain, `splashScale` applies). Fire rate `x 0.5`. Max 3 balls per tower alive.
- Trade-off: replaces the chain entirely; strong on long straight stretches, weaker on bends near the tower.
- Ranks: single; excludes Fork, Twin Coil and Rebound (chain abilities).
- See / hear: a glowing violet ball with a ring of sparks rolling up the lane, humming.
- Build: reuses the `Zone` pool with a moving centre (`path.at(d)` each tick); renderer needs a ball sprite. Medium-large. Perf: one `query` per ball per 0.25 s, tiny.
- Combines with: Thunderhead (a ball dropped from the sky), Superconductor.

**Plus Relay (no. 8)**: also strange: I am unsure players will read "the bolt passed through my other tower" without a tutorial line.

---

## 2. Shortlist: the 8 I would ship

1. **Fork**: the most visible "my lightning is absurd now" ability; the Storm's power fantasy.
2. **Thunderclap** and 3. **Arc Welder**: the either/or trade-off pair (giant beats vs a continuous arc), exactly the kind the player listed.
4. **Leaping Arc**: the placement changer; Storms between lane rows suddenly reach both, and it looks spectacular.
5. **Thunderhead**: board-wide reach on a timer, a big moment every few seconds, no layout needed.
6. **Rebound**: the boss tool; fixes the Storm's real weakness (chains wasted on lone bosses) with one line of rule.
7. **Superconductor**: the Snare synergy, so Storm and Snare are built together.
8. **Static Charge**: synergy with every damage tower; makes the Storm a team player like the Snare.

Kept out for now: Twin Coil (good but close to Echo and Fork in feel), Afterstrike, Relay (layout-dependent), Arc Flash (close to Chain Reaction), Arc Focus (a decent second boss tool, first to add if the pool needs a ninth), Charged Toxin, EMP, Dynamo, Ball Lightning.

### How they combine on one tower

- Fork + Leaping Arc: a lightning tree that spreads across two lane rows.
- Thunderclap + Rebound: on a lone boss, one charged beat hits it chain+1 times at 4x without falloff.
- Arc Welder + Static Charge: everything near the tower stays charged permanently, so every neighbouring gun's hit sparks.
- Thunderhead + Fork + Superconductor: every 3 s a sky bolt splits through the slowed knot a Snare made anywhere on the board.

---

## 3. How they are offered (and how to make two age steps feel like a full tower)

### The problem
Under the base rule a Storm collects 2 abilities (Industrial -> Modern, Modern -> Future) while Shooter, Bombard and Snare collect 5. It also appears late and costs the most to build.

### Recommendation: four picks, and bigger abilities
1. **A founding pick when it is built.** The first Storm the player places arrives at a moment of excitement (tech level just reached Industrial); a pick on placement is the clearest "this is a new kind of tower" moment. Every Storm built gets one (it is the most expensive tower, so this is not spammable). The founding pool is limited to behaviour-defining abilities: Fork, Thunderclap, Arc Welder, Leaping Arc, Rebound. Same idea fits the other late families: Plague (3 picks) could take a founding pick too; Marksman and Rally (4) probably do not need one.
2. **The two age steps** (to Arc Projector, to Storm Lattice), as for every family.
3. **A "Lattice Capstone" pick** when the Storm Lattice buys its fifth upgrade after reaching the Future form (the same "every fifth upgrade" rhythm the player described, applied once more because there is no seventh age). Offers only rank-ups and the R3 of Thunderhead.
4. **Bigger abilities.** Storm abilities are tuned about 1.5x the strength of a typical other-family pick (Fork doubles hits; Thunderclap quadruples damage), and most have 2 ranks, so four picks give a build as deep as five elsewhere.

This yields 4 picks for Storm (Marksman and Rally also have 4), and the Storm is "complete" quickly, which matches it arriving late in the run.

Fallback if the team rejects picks outside age steps: keep 2 picks, but every ability a Storm picks arrives at rank 2 directly, so each pick is worth two. I recommend the four-pick plan.

**(a) Fixed or random:** random draw (seeded per tower and pick) from the pool, except the founding pick, which draws 3 from its fixed five.

**(b) How many at once:** three. The Thunderclap / Arc Welder pair counts as two cards; taking one removes the other. Ball Lightning excludes Fork, Twin Coil and Rebound.

**(c) Age gates:**
- Founding pick (Industrial, Tesla Coil): Fork, Thunderclap, Arc Welder, Leaping Arc, Rebound.
- From the Modern step (Arc Projector): everything else, including Thunderhead, Superconductor (if a Snare exists), Charged Toxin (if a Plague exists), Static Charge, Arc Focus.
- From the Future step / capstone only: R2 of Fork, R3 of Thunderhead, Ball Lightning (if shipped).

**(d) Dream builds at the Storm Lattice:**
1. **"Skyfall"**: Fork II, Thunderhead III, Superconductor, Leaping Arc. Every 3 s two bolts fall from the sky onto the biggest knot on the board, and each splits into a three-way tree that leaps across lane rows, doubling on frozen enemies. Next to a Shatterstorm Snare, the knot freezes, gets struck, and pops.
2. **"Boss Breaker"**: Thunderclap, Rebound II, Arc Focus II (if shipped) or Static Charge. Every 2.5 s a charged white bolt hits the Titan, finds no one else, and keeps striking it at 80% without falloff, each beat heavier than the last.
3. **"The Grid"**: Arc Welder, Static Charge II, Superconductor, Fork. A hum that never stops: everything within a short reach is permanently charged and forked, and every bullet from the neighbouring guns throws its own spark.

---

## 4. Risks

**Performance (the main one for this family)**
- Query count per shot: base `1 + chain`; Fork up to `1 + 2–3 x chain`; Twin Coil x2–3; Leaping Arc ~4x tiles per query; Arc Welder x4 shots. Fork + Leaping Arc + Arc Welder on a chain-16 tower is the worst case: budget it in the sim test with 450 enemies at 3x speed. Mitigations: cap total hits per shot (e.g. 48), cache each struck enemy's query result, and draw at most N bolt segments per frame (`hitTokens`-style token for bolts).
- Static Charge triggers from other towers' hits: must be rate-limited per Storm and must not chain into itself.
- `fx.bolt` with tree shapes: one call per branch; the renderer should draw a whole tree as one batched path.

**Balance**
- The founding pick makes a fresh Storm much stronger than a fresh Shooter; offset by the Storm's price (160, rising 20% per copy) or by making founding abilities rank 1 only.
- Superconductor x Snare Brittle x Shatter multiply; intended (power fantasy) but test the numbers.
- Thunderclap's no-falloff + high chain is a large crowd multiplier; Arc Welder's quarter damage is very weak into armour (flat per hit), which is honest but may look like a trap late; consider letting Arc Welder hits ignore half of armour.

**Confusion**
- "Jump", "hop", "chain": use one word in all texts ("jump", matching the Chain track tip "+1 jump").
- Thunderhead ignores range; show its strike origin (the cloud) so players do not think another tower hit there.
- A founding pick only for Storm (and maybe Plague) needs one line on the pick screen: "Storm towers arrive late, so they choose an ability when built."

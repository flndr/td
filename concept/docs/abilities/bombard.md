# Bombard (code: `nova`) — special abilities

Forms: Rock Thrower (Stone) -> Catapult -> Trebuchet -> Field Cannon -> Howitzer -> Nova Cannon (Future: a heavy beam projector whose thick beam detonates over an area). A Bombard that goes all the way picks **five** abilities (on reaching Bronze, Medieval, Industrial, Modern, Future).

**Identity against the Plague:** the Bombard is about the moment of impact. Everything below is a bang: more bangs, bigger bangs, bangs that move the crowd, bangs that crack armour. Nothing here leaves a lasting area on the ground (that is the Plague's job). The one "delayed" idea (Aftershock) is a second impact, not a lingering zone.

## What the code does today (the numbers these ideas start from)

- `fireLob`: one shell per shot at the best target (first / strong / last), led by `SHELL_FLIGHT` = 0.45 s. Base: 18 damage, 0.8 shots/s, range 3.0, blast radius 0.95. Tracks: Damage (+22%, unlimited), Speed (+9%, 12 levels), Blast (+7% radius, 10 levels).
- `shellStep`: on landing, one `query()` of the spatial grid, `hurt()` with `F_CRIT` to everything in the radius; `splashScale(n)` gives full damage to 8 targets, then each gets sqrt(8/n). One `fx.blast` (about 17 particles of the 600-particle budget) and `nova_hit`.
- Shells are pooled objects in `this.shells`; adding more shells, delayed shells or short-flight shells reuses that list.
- Existing run perks to avoid duplicating: **Cluster Shells** (+25% damage, +10% radius for all Novas; it is a number, not a behaviour), Chain Reaction (dying enemies explode), Echo (12% chance to fire twice). Note the name clash: the ability below is called **Cluster Bomb**; I recommend renaming the perk to "Heavy Shells" so the player never sees two different "Cluster" things.
- Enemy state usable for synergies: `slowUntil`/`slow`, `frozenUntil` (Snare), `poison`/`poisonUntil` (Plague), armour, shields, `boss`, `r` (size).

## Naming across forms

Ability names are about what happens, not the ammunition ("Cluster Bomb", "Heavy Shell" read fine for a boulder, a cannonball and a plasma bolt alike). Where the visual changes per form it is said in the entry. For the Nova Cannon, "shell" means the detonating end of the beam: the beam hits, the blast happens where it hits, so every rule below applies unchanged.

---

## 1. The long list (17 ideas)

Effort: S = a few hours inside existing code paths, M = a day or two (new small state or a new fx), L = new subsystem.

### Behaviour changers

**1. Cluster Bomb** (the player's example, improved)
- Line: "Each shell bursts into 3 bomblets that walk on down the lane."
- Rule: on impact, 3 bomblets fly 0.18 s and land **along the lane** (not in a random ring) at lane distance d+0.55, d+1.1 and d-0.55 from the impact point, alternating lane offset ±0.15. Each bomblet: 40% of the shell's damage, 55% of its radius, may crit. Each bomblet has its **own** crowd falloff, so in a dense crowd the cluster sidesteps the 8-target softcap: this is where the power comes from.
- Why "along the lane" is the improvement: classic cluster bombs scatter in a circle and half the bomblets hit empty grass next to the lane. Following the lane means every bomblet lands in the swarm, and on a corner the bomblets bend around the corner. Also forward bias (two of three ahead of the impact) catches the front of the crowd the shell was leading.
- Ranks: up to 3. Rank 2: 5 bomblets (d±0.55, ±1.1, +1.65). Rank 3: bomblets are 55% damage and the furthest bomblet splits once more into 2 (one level deep only, never recursive).
- Sees/hears: the shell cracks open into a ring of small glowing pellets that skip down the lane, a ripple of small pops (`nova_hit` at pitch 1.7, volume 0.35, one sound per cluster, not per bomblet). Tower mark: a net bag of small stones (Stone), a bundle of pots (Catapult/Trebuchet), canister rounds stacked by the gun (Cannon/Howitzer), a split lens on the Nova Cannon whose beam ends in a spray of sparks.
- Build: bomblets are ordinary entries in `this.shells` with `kind: 'nova'`, a `bomblet` flag (no Echo, no further cluster except rank 3's single split), dur 0.18 s, positions from `path.at(e.d ± k)`. Light fx: `ring` + 4 sparks instead of the full `blast`, gated by `hitTokens`. Effort **S/M**. Performance: rank 2 turns 1 query into 6; a late tower at ~2.5 shots/s with Echo is about 20 queries/s, which the tile grid handles easily; the real cost is fx, hence the light bomblet effect and one sound per cluster.
- Combines with: Heavy Shell (big bomblets), Shockwave (the bomblets push too), Spotter targeting, Shatter.

**2. Skip Shot**
- Line: "Shells bounce up the lane twice, blasting at every landing."
- Rule: after the first impact the shell hops **against** the flow (towards the entrance, into the oncoming swarm) 1.0 tile per hop, 0.22 s per hop, 2 extra hops at 75% and 55% damage, full radius.
- Rank: up to 2 (rank 2: 3 extra hops, each hop keeps 80%).
- Sees/hears: a skipping stone / ricocheting cannonball / a beam that walks up the road in three steps; three thuds of falling pitch.
- Build: the shell re-arms itself in `shellStep` instead of being freed (x0,y0 = landing, x1,y1 = `path.at(d - 1.0)`). Effort **S**. Same query cost as Cluster but spread over time, so it is the cheaper "more bangs" pick.
- Combines with: Cluster Bomb (each landing clusters only on the last hop, to keep the count sane), Sunder (cracks a whole stretch of lane).
- Note: Cluster and Skip overlap in purpose ("more impacts"); offer at most one of them at the same pick.

**3. Twin Barrel** (the player's "double, triple shot")
- Line: "Fires at two different targets at once. Each shell hits a bit softer."
- Rule: each shot fires 2 shells at the 2 best targets that are at least 1.2 tiles apart, 70% damage each. Rank 2: 3 shells at 60%.
- Sees: two arms / two barrels / twin emitters; two arcs per volley.
- Build: `targets(t, 2..3)` with a distance filter, then N calls of the existing shell spawn. Effort **S**.
- Why not on the shortlist: on a lane, Cluster Bomb does the same job better (the second shell usually lands in the same crowd), and it is less of a spectacle. Keep in the pool as an alternative if Cluster tests too strong.

### Big trade-offs

**4. Heavy Shell**
- Line: "Fires 60% slower, but each shell hits 3x harder in a far bigger blast."
- Rule: fire rate x0.4, damage x3, blast radius x1.6, and this tower's crowd falloff starts at 16 targets instead of 8. Net single-target DPS x1.2; against a thick crowd about x1.8. Screen shake 0.25 per impact.
- Rank: 2. Rank 2: fire rate x0.25 total, damage x5.5, radius x1.9, falloff from 24.
- Sees/hears: a visibly oversized boulder / bomb / beam pulse, a deep boom (`nova_hit` pitch 0.55, louder), a scorched crater decal that fades in 1 s (decal only, no gameplay). Tower mark: larger counterweight / thicker barrel / extra cooling fins glowing.
- Build: stat multipliers in `stats()` plus a per-tower softcap value passed to `splashScale`. Effort **S**.
- Combines with: Cluster Bomb (bomblets inherit the 3x damage: huge), Shockwave, Sunder. Works against Echo nicely: a 12% chance of a second giant shell is a highlight.

**5. Grapeshot**
- Line: "No more lobbing: blasts a cone of shot straight ahead. Short range, rapid fire."
- Rule: range x0.6, fire rate x2.2, no flight time; hits every enemy in a 70 degree cone out to the range, 70% damage each, normal crowd falloff.
- Sees/hears: a fan of pellets (Stone: a spray of gravel from the sling arm, Cannon: canister shot, Nova Cannon: a short wide beam fan). A sharp bark instead of the boom.
- Build: like `fireLance` (iterate the tower's tiles, angle test instead of a line test). Effort **M** (new fx: a cone flash, one sprite).
- Combines with: Shockwave (push the whole cone back), Shatter. Changes placement: wants a lane corner hugging the tower.
- Not shortlisted: it turns the Bombard into a short-range shredder, blurring it with the Shooter. Good reserve.

### Range and placement

**6. Artillery**
- Line: "Double range, a bit bigger blast; cannot hit anything right next to it."
- Rule: range x2.0, radius x1.15, shell flight 0.8 s (lead stays correct, it uses the same prediction), a minimum range of 1.2 tiles. The inner dead ring is drawn when selected.
- Rank: 1.
- Sees/hears: the arc is much higher and the shell casts a shadow that grows on the ground before it lands; a distant whistle as it falls. Tower mark: the arm / barrel visibly raised high.
- Build: stat multiply plus a `d2 >= min2` check in `targets()`. Effort **S**. No performance cost.
- Combines with: everything; makes a back-row Bombard covering two or three lane passes. With the 10x14 board, range 6 covers most of the lane from the centre.

**7. Spotter** (recommended as a free targeting mode instead; see "How they are offered")
- Line: "Aims where the crowd is thickest instead of at one enemy."
- Rule: new targeting mode "crowd": pick the lane tile in range with the most enemies (from the spatial grid's per-tile counts, `bStart[ti+1]-bStart[ti]`, so it costs one loop over the tower's tiles), then aim at the enemy in that tile furthest along.
- Build: Effort **S**, essentially free at run time.
- My recommendation: give this to Bombard and Plague as a fourth targeting mode for everyone, not an ability. It is too obviously right to be a pick, and the brief's "no puzzles" goal is served better by making splash towers aim well by default.

### Crowd tools

**8. Shockwave**
- Line: "Blasts knock enemies back down the lane."
- Rule: every enemy hit is pushed back 0.35 tiles along the lane (large enemies 0.15, bosses 0.05), scaled by distance from the centre (full at the centre, half at the edge). Each enemy then ignores knockback for 1.0 s, so nothing is held forever. Like all crowd control, knockback is off while the swarm is at the 450 cap (`this.full`).
- Rank: 2. Rank 2: 0.55 tiles, and the push also drags enemies toward the lane centre (offset x0.5), bunching them for the next blast.
- Sees/hears: a visible white shock ring and the dots physically thrown back; a heavier "thump". Tower mark: a shock plate / iron ram / recoil spades.
- Build: `e.d -= push`; one new field `e.kbUntil`. Effort **S**. No extra queries.
- Combines with: Cluster Bomb (a lane full of pops pushes the whole front back), Heavy Shell, Snare slows (more time in all kill zones), Plague pools (enemies get pushed back into the pool: the two families help each other without either being needed).

**9. Aftershock**
- Line: "Each blast erupts again a moment later at the same spot."
- Rule: 0.6 s after impact, a second blast at the same point, 60% damage, 100% radius. Because the stream keeps moving, the second blast hits a mostly new group.
- Rank: 2 (rank 2: a third eruption at 1.2 s, 45%).
- Sees/hears: the ground cracks and glows, then bursts; a rumble then a second boom.
- Build: a delayed shell entry with dur 0.6 and x0=x1. Effort **S**.
- Not shortlisted: too close to Skip Shot in feel, and the delay is the nearest thing to a "lingering" effect in this list. Reserve.

### Boss and big-target tools

**10. Sunder**
- Line: "Blasts crack armour: everything hit takes more damage from every tower."
- Rule: every enemy hit loses 50% of its armour and its shield cannot regenerate for 4 s; while cracked it also takes +15% damage from all sources. Bosses: same rule. Refreshes, does not stack.
- Rank: 2. Rank 2: armour removed entirely, +25%.
- Sees/hears: cracked enemies show a small white fracture overlay (one pre-rendered sprite drawn on top, only on enemies with r >= 0.17 to save draw calls; small dots get a slightly brighter tint); a crunching hit sound.
- Build: two fields on the enemy (`crackUntil`, `crack`), checked in `hurt()` (one compare per hit), shield regen skipped while cracked. Effort **S/M** (overlay sprite). Per-hit cost negligible.
- Combines with: every other family, especially the Shooter (many small hits, armour hurts it most) and the Marksman. This is the Bombard's team-play pick. If other designers propose a shared "vulnerable/marked" status, Sunder should write into that same field (strongest wins) rather than stack separately.

**11. Direct Hit**
- Line: "The enemy it aims at takes 3x damage, ignoring armour."
- Rule: the targeted enemy (if still within the radius at impact) takes 3x damage without armour; the rest of the blast is normal. Rank 2: 5x and the shell homes onto that enemy (lands on it even if it moved).
- Sees: a bright red-white pin on the aimed enemy during flight; a heavier hit text.
- Build: keep `aim` on the shell; one extra `hurt`. Effort **S**.
- Combines with: "strong" targeting, Heavy Shell (15x on the boss), Sunder. Not shortlisted because Sunder already covers big targets and helps the team; good reserve.

### Status and synergy with other families

**12. Shatter** (Snare synergy)
- Line: "Frozen enemies shatter for triple damage; slowed ones take +50%."
- Rule: in this tower's blasts, frozen enemies take x3, slowed (not frozen) enemies x1.5. Frozen non-boss enemies killed by the blast throw ice shards that hit 2 neighbours for 30% (capped: at most 6 shard events per blast).
- Sees/hears: blue ice burst on frozen hits, a glassy crash (`crit` sound at low pitch).
- Build: checks `frozenUntil`/`slowUntil` in the per-enemy loop. Effort **S**.
- Combines with: Snare towers, Shockwave (enemies pushed back stay in the slow zone longer). Not a hard requirement: without a Snare it is simply a weaker pick, so it should be offered only once the player owns a Snare (an offer condition, not a lock).

**13. Gas Ignition** (Plague synergy; the bridge between the two families)
- Line: "Blasts ignite poison: poisoned enemies hit take their remaining poison at once, x2."
- Rule: an enemy that is poisoned when the blast hits takes instantly 2x the poison it would still take (poison per second x seconds left), and its poison ends. A blast that lands on a Plague pool flashes it: everyone inside takes the pool's next 1 s of damage at once (the pool itself stays, so the Plague is never harmed by having a Bombard nearby).
- Sees/hears: green-orange fireballs on poisoned enemies, a "whoomph"; pools flash bright.
- Build: in the blast loop, read `e.poison`, `e.poisonUntil`; for pools, a loop over at most 24 zones checking overlap. Effort **S**.
- Why on the Bombard and not the Plague: it turns lingering damage into impact, which is the Bombard's identity, and the Bombard has five picks while the Plague has three. Offered only once Plague is unlocked (Medieval tech level).
- Combines with: Plague towers (Long Rot and Build-up make poison much bigger, so this detonation scales with them), Cluster Bomb.

**14. Flare Shell**
- Line: "Every 4th shot is a flare: enemies it lights up take +30% damage for 4 s."
- Rule: every 4th shot lands a flare (normal damage) that marks everyone in 1.5x radius: +30% damage taken from all towers for 4 s. Bosses included.
- Sees: a white-hot magnesium glow lingering on marked enemies (tint only).
- Build: same "vulnerable" field as Sunder. Effort **S**.
- Not shortlisted: overlaps Sunder; whichever reads better in a playtest ships. If the Rally or Marksman designers already own "marked", drop this one.

### Economy and utility

**15. Jackpot**
- Line: "Blasts that kill 6 or more at once pay a bonus: +1 gold per kill, doubled past 12."
- Rule: count kills per blast; at 6+ add +100% of those kills' gold, at 12+ +200%, show "x9 MULTIKILL" text over the crater (one text per blast, uses `textTokens`).
- Sees/hears: a gold burst over the crater and the `bonus` sound.
- Build: count kills during the blast loop (kill gold is known). Effort **S**.
- Combines with: Heavy Shell, Cluster Bomb (each bomblet counts separately, so it is best with Heavy Shell). Changes how the player thinks: you want a Bombard where the crowd is thickest, not where it is safest. Economy without being a Treasury.

### Strange ones (not sure about them)

**16. Skyfall**
- Line: "Fires into the sky. Huge strikes fall where the crowd is thickest, anywhere."
- Rule: fire rate x0.3. Each shot goes up and comes down 1.5 s later on the densest lane tile **on the whole board** at landing time (decided 0.6 s before landing, when a red target circle appears). Damage x5, radius x2, falloff from 16. Range no longer matters (the range ring is hidden; a sky icon shows instead).
- Per form: a boulder flung so high it leaves the screen (Stone, played straight as a joke), a trebuchet stone, a high-angle siege mortar round, a Howitzer shell, and for the Nova Cannon an orbital strike: the beam goes straight up and a pillar of light comes down.
- Sees/hears: the target circle, a rising whistle, a big flash; the best moment of the run when Echo doubles it.
- Build: shell with a re-target step at t-0.6 s using the grid's tile counts over all lane tiles (140 tiles, cheap). Effort **M**.
- Risk: it ignores placement entirely, which removes a decision; that is exactly why it is fun once, but it should be Industrial+ only.
- Combines with: Cluster Bomb (5 big bomblets anywhere), Shockwave, Jackpot.

**17. Gravity Shell**
- Line: "Blasts suck enemies inward, bunching the swarm for the next hit."
- Rule: enemies within 1.8x radius are pulled 40% of the way toward the impact point along the lane (lane distance and lane offset), bosses 10%; 1.5 s immunity per enemy; off at the swarm cap.
- Sees: a dark implosion, then the bang; dots visibly clump. Nova Cannon version: a tiny black singularity.
- Build: like Shockwave but toward the centre. Effort **S**.
- Risk: bunching makes **every** splash tower better (good), but the crowd falloff caps the gain; and dragging the back of the crowd *forward* speeds some enemies up. Pull only enemies further back toward the centre? Then it is a knockback for half of them. Needs playtesting; I am not sure it reads as an advantage to the player.

---

## 2. Shortlist: the 8 I would ship

| # | Ability | Kind | Why |
|---|---|---|---|
| 1 | **Cluster Bomb** | behaviour | The player asked for it; lane-following bomblets make it reliably great and the most "bomb-like" fantasy. |
| 2 | **Heavy Shell** | trade-off | The cleanest exciting trade-off: slow, giant, satisfying. Pairs with everything. |
| 3 | **Artillery** | range/placement | Changes where you build it; costs nothing at run time. |
| 4 | **Shockwave** | crowd | Impact you can see: the swarm physically thrown back. Distinctly Bombard (Plague holds ground, Bombard shoves). |
| 5 | **Sunder** | boss / team | Makes the Bombard the armour-breaker for the whole board. |
| 6 | **Shatter** | synergy (Snare) | Rewards a natural combo; offered only when you own a Snare. |
| 7 | **Gas Ignition** | synergy (Plague) | The deliberate bridge: Plague builds poison up, Bombard cashes it in. Medieval+ only. |
| 8 | **Skyfall** | strange | The absurd late-game spectacle. Industrial+ only. |

Reserves: Skip Shot (if Cluster needs a cheaper sibling), Jackpot (economy), Aftershock, Grapeshot, Direct Hit, Twin Barrel, Flare Shell, Gravity Shell. Spotter becomes a targeting mode.

## 3. How they are offered

**(a) Fixed vs random.** A random draw of 3 from the shortlist pool, weighted, with two guarantees: Cluster Bomb is always in the first offer (the player asked for it by name and the first pick should teach what abilities are), and an ability that can still rank up is twice as likely to reappear. Random keeps two Bombards on the same board different, which is the point of "every tower becomes its own build". Offer one free reroll per tower per run (cheap gold cost after that) so a bad draw never feels like a trap.

**(b) How many.** 3 at once. On a phone three cards fit side by side or stacked with readable lines; five picks over a tower's life means the player sees about 15 cards per Bombard, enough variety from a pool of 8 with ranks.

**(c) Age gates and conditions** (gate by the age the tower is advancing into):
- From the start (pick on reaching Bronze): Cluster Bomb, Heavy Shell, Artillery, Shockwave, Sunder.
- Shatter: any age, but only offered if the player owns at least one Snare.
- Gas Ignition: only once Plague is unlocked (tech level Medieval), and preferably if the player owns a Plague.
- Skyfall: Industrial step or later.
- Rank 3 of Cluster Bomb: Modern step or later.
- Mutual exclusion: Heavy Shell and Skyfall both slow the rate a lot; allow both (stacked they mean very rare, enormous strikes, which is a valid dream build), but never offer both in the same three cards.

**(d) Dream builds at the Future form (Nova Cannon)**
1. **"The Carpet"** — Cluster Bomb x3, Heavy Shell, Shockwave. Every few seconds a fat beam-pulse lands, splits into five heavy bursts that run down the lane, one of them splitting again; every burst throws the crowd back. A whole lane bend erupts and the front of the swarm is shoved a full tile back, again and again. With the Echo perk, double carpets.
2. **"Orbital Breaker"** — Skyfall, Heavy Shell, Sunder x2, Cluster Bomb. One pillar of light every ~8 s on the thickest knot anywhere on the board at x15 damage (Skyfall x5 times Heavy Shell x3), armour gone from everything that survives, five giant bomblets on top. The boss walks into a column of light and the rest of the board shreds it.
3. **"Alchemist's Ruin"** (with a Plague nearby) — Gas Ignition, Cluster Bomb x2, Shockwave, Artillery. A back-row Nova Cannon covering half the board; Plague pools fill the swarm with poison, the Bombard detonates it in green-orange fireballs and knocks the survivors back into the pools for another round.

How abilities stack on one tower: multipliers multiply (Heavy Shell's damage applies to bomblets, aftershocks, Skyfall), on-hit effects (Sunder, Shockwave, Shatter, Gas Ignition) apply to every blast including bomblets, timing effects (Heavy Shell, Skyfall rates) multiply. Bomblets never trigger more bomblets beyond Cluster rank 3's single split, and never trigger Echo.

## 4. Risks

- **Performance.** Cluster Bomb rank 2 is 6 queries and 6 blasts per shot. Rules that keep it safe: bomblets use a light fx (ring + 4 sparks, no light pool) gated by `hitTokens`; one sound per cluster; bomblets never recurse except rank 3's one split; Echo never copies bomblets. Worst plausible case (8 Bombards all with Cluster rank 3 at ~3 shots/s with Echo): ~250 small queries per second, each walking 4–9 tiles; fine on the grid. Shockwave/Gravity change `e.d`, which is free. Skyfall's board-wide density scan is 140 tile counts. Sunder adds one compare to `hurt()`, the hottest function in the game, so keep it a single time check.
- **Balance.** Each bomblet having its own crowd falloff is deliberately strong in dense hordes; if it is too strong, give the bomblets of one cluster a shared falloff count. Heavy Shell + Cluster + Echo multiplies fast; that is the power fantasy, tune with the base step of each rank, not by removing interactions. Shockwave on several Bombards could stall the swarm: the 1 s immunity, the off-at-cap rule and the tiny boss push prevent a lock.
- **Clarity.** Two different things called "Cluster" (the run perk and this ability) will confuse; rename the perk. Artillery's dead ring must be visible when the tower is selected or players will think it is broken. Skyfall must say in its line that it ignores range. Gas Ignition must not read as "hurts my Plague": the pool stays, only the enemy's poison is spent (and doubled).
- **Overlap with Plague.** Keep Aftershock out of the shortlist and do not add any burning-ground ability to the Bombard; ground that stays dangerous belongs to the Plague.

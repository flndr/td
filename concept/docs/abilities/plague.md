# Plague (code: `venom`) — special abilities

Forms: Alchemist's Cauldron (Medieval) -> Chem Works (Industrial) -> Toxin Sprayer (Modern) -> Nanite Hive (Future). The Plague unlocks with the player's first Medieval tower and is always built as a Cauldron, so it picks **three** abilities (on reaching Industrial, Modern, Future). Three picks means each one must be big and change the tower visibly; small conditional bonuses do not belong in this pool.

**Identity against the Bombard:** the Plague is about what stays behind. Its abilities make the ground, the poison and the sick enemies matter *after* the glob lands: pools that grow, creep, flood; poison that lasts, builds up and travels with the enemy. Nothing here adds a bigger splash on impact (that is the Bombard's job, and its Gas Ignition ability is the bridge between the two).

## What the code does today (the numbers these ideas start from)

- `fireLob` with `kind: 'venom'`: one glob at the best target, flight 0.45 s. Base: 14 poison/s, 0.7 globs/s, range 2.6, pool radius 0.8, pool life 2.5 s. Tracks: Toxin (+22%, unlimited), Speed (+9%, 12 levels), Pool (+8% radius, 10 levels).
- `landPool`: a glob landing on most of an existing pool refreshes and tops it up instead of adding a pool; the global cap `MAX_ZONES` = 24 pools, past it the pool closest to drying up is recycled.
- `zoneStep`: every pool queries the grid every 0.25 s; enemies inside take `dps x 0.25` (armour-piercing, crowd falloff) **and** get the enemy-level poison status (`e.poison` per second, lasts `POISON_LINGER` = 2 s after they leave). The status is ticked per frame inside `moveEnemies` for free (no query).
- **Performance lever for this whole file:** pools cost a grid query every 0.25 s each and are capped; the poison *status* on an enemy costs almost nothing. So the strong abilities here push work onto the status, make pools bigger or longer instead of more numerous, or replace many pools with one.
- Existing run perks to avoid duplicating: **Contagion** (+30% poison; poisoned kills spread poison to neighbours), Chain Reaction (exploding deaths). Nothing below spreads poison on death.
- Pools from several Plague towers merge. Rule for abilities: a pool carries an ability bit-mask from the tower that made it; a merge ORs the masks, and per-rank numbers take the highest. Cheap and never makes a merge a loss.

## Naming across forms

The forms go from a bubbling cauldron to a nanite haze. Ability names describe the poison's behaviour ("Long Rot", "Flood"), not the substance, so they fit brews, chemicals and nanites. Visual per-form notes are in the entries.

---

## 1. The long list (16 ideas)

Effort: S = a few hours inside existing code paths, M = a day or two (new small state or new fx), L = new subsystem.

### Behaviour changers

**1. Patient Zero**
- Line: "The enemy it aims at becomes a walking plague, poisoning everything around it."
- Rule: every 3 s, the tower's current target is infected for 5 s: it carries a moving poison cloud of radius 0.7 that applies this tower's poison status (full strength) to every enemy it touches, checked every 0.25 s. At most 2 carriers per tower. With "strong" targeting it picks the biggest enemy, so a boss becomes a carrier poisoning its own escort.
- Rank: 2. Rank 2: 3 carriers, cloud radius 0.9, 7 s.
- Sees/hears: the carrier glows sick green with a haze drifting behind it, a wet cough sound on infection (`venom` pitch 0.7). Per form: a splash of brew (Cauldron), a dart of chemical (Chem Works), a tagged spray (Toxin Sprayer), a nanite swarm riding the enemy (Hive).
- Build: a small carrier list (enemy ref, until, radius); every 0.25 s a `query()` around the carrier, writing status only (no `hurt` call: the status does the damage in `moveEnemies`). Not counted against the 24-pool cap, separately capped (2–3 per tower). Effort **M** (the cloud fx follows the enemy). Cost: 2–3 queries per tower per 0.25 s, the same as 2–3 pools.
- Combines with: Long Rot (the carrier's victims stay sick for longer), Build-up, Contagion perk (carrier kills spread more). This is the Plague becoming a disease, not a puddle: the signature pick.

**2. Creeping Slick**
- Line: "Pools crawl up the lane toward the incoming swarm."
- Rule: pools move against the enemy flow at 0.35 tiles/s along the lane centre, and last 2x as long (5 s base). They keep merging when they meet, so the total pool count does not rise.
- Rank: 1.
- Sees: pools sliding up the road leaving a faint wet sheen (decal only); the Nanite Hive version is a crawling silver-green carpet.
- Build: store the pool's lane distance `d`; each step `d -= 0.35 dt` and `path.at(d, 0)`. Effort **S**. No extra queries; longer life means more pools alive, so it competes for the cap: mitigated because crawling pools meet and merge often.
- Combines with: Flood (a giant pool walking into the swarm), Long Rot.
- Strange-ish: it is the "what stays behind" fantasy made literal; I think it reads instantly, but test whether players understand pools moving.

### Big trade-offs

**3. Flood**
- Line: "Throws 65% slower, but each pool is twice as wide and lasts 3x longer."
- Rule: fire rate x0.35, radius x2.0, pool life x3, poison per second x1.2. One big long-lived lake instead of many puddles.
- Rank: 2 (rank 2: radius x2.6, life x4, rate x0.25).
- Sees/hears: the cauldron tips over a whole vat; a huge glugging splash; a lake that covers a lane corner.
- Build: stat multipliers. Effort **S**. **Performance win**: fewer, bigger pools; the query radius grows but the grid keeps it bounded.
- Combines with: Creeping Slick, Corpse Bloom (a lake that keeps growing with every death), Sticky Sludge.

**4. Miasma**
- Line: "Stops throwing. Wraps itself in a permanent toxic cloud that never dries up."
- Rule: no globs, no pools. A permanent aura around the tower of radius 1.7 (Pool track scales it, Speed track scales its poison by +9% per level instead of fire rate), poisoning everything inside with 2.2x the tower's poison per second. Range ring = the cloud.
- Rank: 1.
- Sees/hears: the tower sits in a slowly turning green fog (one pre-rendered fog sprite, rotated); a low hiss. Nanite Hive: a shimmering hex-cell haze.
- Build: one zone per tower that never expires and does not count against the pool cap; same `zoneStep` code. Effort **S**.
- Placement changer: you want it on a tile hugging a lane corner or between two lane passes (the board has several places where a 1.7 radius covers two passes). Not a puzzle: any tile next to the lane works, a corner is just better.
- Combines with: Long Rot (everyone who walks through stays sick for the rest of their trip), Build-up (slow enemies sit in it longer), Snare slows.

### Range and placement

**5. Long Rot**
- Line: "Poison clings: enemies stay poisoned for 6 s after leaving a pool, not 2."
- Rule: this tower's poison status lingers 6 s after the enemy leaves the pool (base 2 s). Rank 2: 10 s and the lingering poison does not fade.
- Sees: poisoned enemies keep dripping green as they walk on; a green tail on the dots (tint, drawn only on enemies with r >= 0.13, a cheap tint otherwise).
- Build: per-tower linger value instead of the constant. Effort **S**. **Performance win**: damage moves from pool queries to the free per-frame status.
- Placement changer: the Plague now works best *early* on the lane, so the swarm walks the whole board poisoned.
- Combines with: everything here; it is the multiplier for all poison. Gas Ignition on a Bombard down the lane detonates all that stored poison.

**6. Long Lob**
- Line: "Lobs globs twice as far."
- Rule: range x2.0, glob flight 0.75 s. Rank 1.
- Build: **S**.
- Not shortlisted: with only three picks, pure range is too dull for the Plague; Patient Zero, Miasma and Creeping Slick are more interesting answers to "where does it reach". Reserve.

### Crowd tools

**7. Corpse Bloom**
- Line: "Each enemy that dies in a pool makes it grow and last longer."
- Rule: every kill inside one of this tower's pools: +6% pool radius (up to 2.2x the starting radius) and +0.4 s life (up to 12 s total). Grows from carnage, so the busier the lane, the bigger the pool.
- Rank: 2 (rank 2: +10% radius, up to 3x, +0.6 s).
- Sees/hears: the pool visibly swells in pulses, little green blooms where enemies die; a soft bubbling.
- Build: in `kill()`, if the enemy is inside a pool owned by a Bloom tower (the pool already queries its victims; remember the pool on the enemy when it last ticked it, one field). Effort **S**. No new pools; bigger radius only.
- Combines with: Flood, Creeping Slick, Contagion perk. In a horde wave this produces one huge lake: the power fantasy.

**8. Sticky Sludge**
- Line: "Pools are sticky: enemies wading through are slowed 30%."
- Rule: enemies inside this tower's pools are slowed 30% (bosses 15% via the existing `slowE` rule), refreshed every tick. Uses the shared slow, strongest wins, 85% cap.
- Sees: pools turn darker and glossy; enemies wade with smaller steps.
- Build: one `slowE` call in `zoneStep`. Effort **S**.
- Not shortlisted: slowing is the Snare's job, and the Plague only gets three picks. Reserve, or make it a small part of Flood rank 2.

### Boss and big-target tools

**9. Build-up**
- Line: "Poison grows stronger the longer an enemy stays poisoned, up to 4x."
- Rule: each second an enemy is continuously poisoned by this tower adds +50% to its poison (x1.5, x2, ... up to x4 after 6 s). Resets when the poison ends. Small swarm dots die before it matters; bosses, Brutes and healers are melted.
- Rank: 1.
- Sees: the green on the enemy deepens to a toxic yellow-white as it builds; a rising bubbling hiss on the boss.
- Build: one field `e.poisonAge`, read when the status ticks. Effort **S**.
- Combines with: Long Rot (keeps the stack going), Miasma, Patient Zero on a boss.

**10. Wither**
- Line: "Poisoned enemies shrivel: their max health drops 4% per second, down to half."
- Rule: while poisoned by this tower, max health shrinks 4%/s down to 50% (bosses down to 70%); current health is clamped. Healers (Menders) can only heal to the shrunken maximum.
- Build: **S**.
- Not shortlisted: overlaps Build-up as the boss tool; it is a good answer to Menders, though. Reserve.

### Status and synergy with other families

**11. Acid Bath**
- Line: "Poisoned enemies lose all armour and their shields stop recharging."
- Rule: while an enemy carries this tower's poison, its armour counts as 0 for every tower and its shield does not regenerate; Warden shields also take 2x damage from the poison itself.
- Rank: 1.
- Sees/hears: armoured enemies show a sizzling hiss texture (same overlay slot the Bombard's Sunder uses), shields visibly flicker. Per form: acid brew, industrial acid, chemical spray, nanites eating the plating.
- Build: one check in `hurt()` (armour skip if poisoned by an Acid source) and in the shield regen. Effort **S**.
- Combines with: the Shooter and Marksman (many armoured hits), Long Rot (armour stays off for the whole walk). If another designer introduces a shared "vulnerable" status, Acid Bath writes "no armour", not "+x% damage", so they stack in different ways.

**12. Frailty**
- Line: "Sick enemies take +20% damage from every tower."
- Rule: +20% damage taken from all sources while poisoned by this tower.
- Build: **S** (shared vulnerable field).
- Not shortlisted: a plain number; Acid Bath is the more visible and interesting team pick. Reserve, and if the swarm proposes a shared "marked" status this is the Plague's way to apply it.

### Economy and utility

**13. Transmute**
- Line: "Enemies that die of this poison turn to gold: +60% kill gold."
- Rule: kills credited to this tower (including status ticks) pay +60% gold. Rank 2: +120%.
- Sees/hears: poison deaths burst in gold instead of green, a coin chime (`mint` sound, quiet, rate-limited).
- Build: one multiplier in `kill()` by source. Effort **S**.
- Fits the Alchemist's Cauldron perfectly (alchemy: lead to gold). Not shortlisted because three picks are better spent on behaviour, but it is the best "economy" option and could replace Wither if the Plague needs a utility choice.

### Strange ones (not sure about them)

**14. Delirium**
- Line: "Poisoned enemies sometimes stumble back up the lane."
- Rule: each second, a poisoned non-boss enemy has a 12% chance to walk backwards for 0.6 s at its normal speed; 2 s immunity after each stumble. Off at the swarm cap.
- Sees: individual dots turning around and wobbling, a delirious stream; Nanite Hive version: hijacked enemies.
- Build: a per-enemy timer read in `moveEnemies` (sign of the step). Effort **S**.
- Risk: it is crowd control in disguise (overlaps the Snare) and a reversed enemy that leaves a pool might re-enter it, which is good but chaotic to read. Fun, unsure.

**15. Spill**
- Line: "Pools stretch along the lane into long toxic streams."
- Rule: each pool becomes a stretch of lane 3x as long as it is wide (three overlapping circles along the lane, one pool object), same life and poison.
- Build: one zone with three query centres from `path.at(d-r)`, `path.at(d)`, `path.at(d+r)`. Effort **M** (render as a capsule along the path; corners need the three-circle look anyway).
- Unsure: it is a better pool shape for a lane, but it is close to "bigger pool" and costs 3 queries per pool. Reserve.

**16. Hive Mind** (Future flavour, very strange)
- Line: "Its pools reach for each other: enemies in any of its pools take poison from all of them."
- Rule: all pools of this tower are linked; an enemy inside any of them gets the poison of the strongest plus 25% per other live pool of the tower (up to +100%). A thin green line connects linked pools.
- Build: count the tower's live pools once per step. Effort **S/M** (link lines).
- Unsure: rewards many pools, which fights the pool cap. Probably not shipped; included because it is the kind of strange late idea the brief asks for, and it would read wonderfully on the Nanite Hive.

---

## 2. Shortlist: the 8 I would ship

| # | Ability | Kind | Why |
|---|---|---|---|
| 1 | **Patient Zero** | behaviour | The signature: the plague walks among the swarm. Unmistakably Plague, unmistakably not a bomb. |
| 2 | **Long Rot** | placement | Makes the Plague an early-lane tower and moves damage to the cheap status: power and performance at once. |
| 3 | **Flood** | trade-off | One huge lake: dramatic, simple, and fewer pools for the cap. |
| 4 | **Miasma** | trade-off / placement | A completely different tower: the cloud is the weapon. No pools at all. |
| 5 | **Creeping Slick** | behaviour (strange) | Ground that moves toward the enemy: "what stays behind", literally. |
| 6 | **Corpse Bloom** | crowd | Pools that feed on kills: grows into the power fantasy during horde waves. |
| 7 | **Build-up** | boss | Gives a crowd tower a real answer to bosses and Brutes without a hard counter. |
| 8 | **Acid Bath** | synergy / team | Makes every other tower better against armour and shields. |

Reserves: Transmute (economy), Sticky Sludge, Wither, Frailty, Long Lob, Delirium, Spill, Hive Mind.

## 3. How they are offered

**(a) Fixed vs random.** Random draw of 3 from the 8, weighted, with one guarantee: Patient Zero is in the first offer (it teaches what the family is about). Random is right even with only three picks, because 8 abilities over 3 picks still leaves most of the pool unseen in a single tower, so two Plague towers on one board end up genuinely different. One free reroll per tower, as for the other families.

**(b) How many.** 3 at once. With only three picks per tower the player should feel each card is a real choice; four would be acceptable if testing shows players feel the Plague is "small" next to five-pick families.

**(c) Age gates and conditions** (by the age the tower advances into):
- Industrial step (first pick): Patient Zero, Long Rot, Flood, Corpse Bloom, Acid Bath, Build-up.
- Modern step and later: Miasma (it replaces the whole attack; better after the player has seen the normal tower for a while), Creeping Slick.
- Exclusions: Miasma removes pools, so if Miasma has been picked, pool-only abilities (Flood, Creeping Slick, Corpse Bloom) are no longer offered; and once any of those is picked, Miasma is not offered. Patient Zero, Long Rot, Build-up and Acid Bath all work with Miasma (the cloud applies the same poison status).
- Ranks: Patient Zero, Flood and Corpse Bloom can be picked twice; with three picks that is a real decision ("go deep or go wide").

**(d) Dream builds at the Future form (Nanite Hive)**
1. **"Black Death"** — Patient Zero x2, Long Rot, Build-up. Every few seconds a nanite swarm latches onto a fat enemy; three walking clouds move through the stream, everyone they touch is sick for 10 s with poison that builds to 4x. The lane behind the Hive is full of green-dripping enemies falling over on their own, far from any tower. A boss with "strong" targeting becomes a carrier and wipes out its own escort.
2. **"The Tide"** — Flood x2, Creeping Slick (or Corpse Bloom). A lake 2.6x wide that lasts 10 s and crawls up the road into the oncoming swarm; with Corpse Bloom instead it swells over a whole lane corner during horde waves. Very few pools on the board, so it is also the cheapest build.
3. **"The Fog"** — Miasma, Acid Bath, Long Rot. Put between two lane passes: a permanent hex-haze that strips armour and shields from everything that crosses it and keeps it poisoned for the rest of the walk, so every Shooter and Marksman down the lane hits unarmoured, shieldless enemies. Add a Bombard with Gas Ignition and the whole poisoned stream detonates.

How abilities stack on one tower: multipliers on poison (Build-up, Long Rot) apply to pools, carrier clouds and Miasma alike because they all write the same status; pool-shape abilities (Flood, Creeping Slick, Corpse Bloom) multiply each other; Acid Bath rides on the status and works everywhere the poison goes.

## 4. Risks

- **Pool cap (24, global).** Flood, Creeping Slick and Corpse Bloom make pools live longer, so they would hit the cap sooner and get recycled. Mitigations: Flood throws 65% less often; Creeping Slick pools merge as they meet; Corpse Bloom grows existing pools instead of adding new ones; Miasma and Patient Zero clouds are separate small lists, capped per tower. Recommend recycling, when the cap is hit, the oldest pool **of the same tower** first when possible, so one Flood tower is not wiped out by another Plague's puddles. If needed, raise the cap to 32: the cost is one query per pool per 0.25 s.
- **Performance.** Every idea on the shortlist except Patient Zero adds no new queries; Long Rot and Build-up move damage onto the per-frame status loop that already exists. Patient Zero adds 2–3 queries per tower per 0.25 s, equal to 2–3 pools; with 8 Plague towers that is ~100 queries/s, fine. Carrier clouds write status only and never call `hurt()` directly.
- **Balance.** Long Rot + Build-up on many enemies can make poison the strongest damage in the game against bosses; that is acceptable for a family with three picks, tune Build-up's cap (4x) first. Acid Bath plus the Bombard's Sunder overlap (both strip armour); they should not stack beyond "armour 0".
- **Clarity.** Damage over time is hard to see on a phone: every ability that strengthens poison must change the look of poisoned enemies (drips, deeper colour, the carrier haze), or the player will not believe it works. The tower panel should show this tower's poison damage dealt, which `src.dealt` already tracks. Creeping Slick (pools moving) and Delirium (enemies walking backwards) could look like bugs at first sight: the ability card should show a two-second looping preview.
- **Overlap with Bombard.** Keep impact damage off this list; the Bombard's Gas Ignition is the only place where poison turns into a bang. Keep slowing as a minor reserve (Sticky Sludge) so the Snare stays the slow tower.

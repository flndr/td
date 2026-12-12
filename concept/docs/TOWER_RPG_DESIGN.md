# Tower Defense — Weapon, Mastery and Progression Design

## 1. Vision

An RPG-inspired tower defense game in which every tower is an individually customizable build. Instead of a linear upgrade sequence, towers gain experience, level up, earn skill points and develop through weapon-specific skill trees. Players can specialize in their original weapon or combine it with one other weapon mastery to unlock unique attack mechanics.

The design draws on ARPG character builds and cross-skill synergies. Depth should come from carefully designed interactions, not an excessive number of overlapping systems.

## 2. Core design decisions

- Every tower has one permanent base weapon (primary mastery).
- Every tower has an independent level, experience progression and skill-point budget.
- Each level-up grants one skill point.
- A tower may unlock **one optional secondary weapon mastery**.
- The secondary mastery modifies the primary attack rather than adding an independent weapon.
- Both masteries have their own skill trees with attributes, mechanics and specialization paths.
- Hybrid synergy nodes require investment in both masteries.
- More powerful abilities cost more skill points.
- Pure primary-mastery builds must remain competitive with hybrid builds.
- Ordinary skills may be mixed across branches; major specialization keystones are mutually exclusive within their respective tree.
- No separate elemental mastery system and no triple-mastery builds.
- Combinations are directional: Beam + Cannon differs from Cannon + Beam.

## 3. Weapon roster

Each weapon is defined by its attack delivery mechanism and has a signature mechanic that other weapons can inherit through secondary mastery.

| Base weapon | Native attack | Signature mastery mechanic | Candidate native specialization paths |
|---|---|---|---|
| Gunner | Rapid ballistic projectiles | Repetition, attack frequency | Gatling / Autocannon / Sniper |
| Cannon | Heavy explosive shells | Impact, detonation | Heavy Artillery / Cluster Cannon / Siege Cannon |
| Missile Launcher | Guided explosive projectiles | Homing, pursuit | Swarm Launcher / Cruise Missile / Seeker Battery |
| Railgun | High-velocity penetrating shots | Piercing, penetration | Hypervelocity / Mass Driver / Multi-Rail |
| Mortar | Indirect, delayed area attacks | Delayed impact, bombardment | Carpet Bombardment / Precision Strike / Heavy Bombardment |
| Scattergun | Multiple projectiles in a cone | Fragmentation, splitting | Flechette / Wide Spread / Double Barrel |
| Arc | Electrical attacks jumping between enemies | Chaining, propagation | Chain Lightning / High Voltage / Tesla Network |
| Beam | Continuous focused attack | Focusing, accumulation | Focused Laser / Sweeping Laser / Pulsed Laser |
| Plasma | Travelling energy projectiles | Persistent energy, instability | Plasma Accelerator / Unstable Plasma / Plasma Orb |
| Pulse | Periodic radial shockwaves | Radial emission, shockwaves | Rapid Pulse / Heavy Shockwave / Resonance |
| Stream | Continuous cone-shaped attack | Continuous exposure | Wide Stream / Concentrated Jet / High Pressure |
| Drone | Deploys autonomous attackers | Autonomous entities | Drone Swarm / Heavy Drone / Hunter Drone |
| Field | Persistent spatial zones | Spatial manipulation | Compression / Expansion / Disruption |
| Mine | Deploys triggered traps | Delayed activation, traps | Minefield / Heavy Charges / Smart Mines |

Renamed on 12 December 2026 (concept/docs/next/RENAMES.md): High Voltage -> Heavy Arc; Tesla Network was already the Arc Network.

The roster is a candidate design space, not a commitment to implement all 14 weapons at launch. A proposed initial roster is Gunner, Cannon, Missile, Railgun, Arc and Beam. Keep overlapping identities distinct: a Gunner Sniper emphasizes precision and critical hits, whereas a Railgun emphasizes penetration.

## 4. Tower progression and skill trees

### Primary mastery

The primary mastery determines the tower's fundamental attack behavior. Its tree contains conventional attribute improvements, mechanical upgrades and multiple specialization paths. Players can build a fully functional specialist without choosing another mastery.

### Secondary mastery

An unlockable mastery gateway allows the player to choose another weapon's signature mechanic. The choice opens a second tree. Its attributes and mechanics must be meaningful in the context of the primary attack; for example, Arc mastery on a Gunner improves charge accumulation and chain discharges, rather than installing a separate Tesla turret.

A proposed rule is that the gateway grants an initial inherited mechanic immediately. Further investment improves that mechanic and opens advanced hybrid synergies. The exact starting effect for each pairing remains to be defined.

### Synergy tree

Hybrid nodes connect the primary and secondary mastery trees. They unlock through explicit prerequisites in both trees and consume the same skill-point budget. Advanced hybrid keystones can fundamentally transform the attack and may have trade-offs.

The player should be able to choose between different synergy outcomes for the same pairing where the design warrants it. Major alternative hybrid keystones should be mutually exclusive. Three alternatives per pairing was discussed as a possible design target, not a requirement.

### Skill node types

| Node type | Purpose | Illustrative cost |
|---|---|---:|
| Attribute | Damage, fire rate, range, critical chance, projectile speed | 1 SP |
| Mechanic | Spin-up, penetration, targeting, fragmentation, charge accumulation | 1–3 SP |
| Mastery gateway | Unlock one secondary weapon mastery | 2 SP |
| Specialization keystone | Transform a weapon or inherited mechanic into a distinct variant | 4–5 SP |
| Hybrid synergy | Connect the effects of both mastery trees | 2–5 SP |
| Advanced hybrid keystone | Major combined attack transformation | 4–5+ SP |

Costs, level gates, rank caps, prerequisites and experience curves are provisional. A node may have multiple ranks (e.g. 0/3 to 3/3); the UI must preview the actual next-rank effect. Shared points create an opportunity cost between specialization and hybridization.

## 5. Example: Gunner primary mastery

The Gunner tree contains three principal paths, with cross-branch investment allowed for normal nodes.

| Path | Example nodes | Final specialization | Tactical identity |
|---|---|---|---|
| Rapid Fire | Fire rate, heat management, spin-up speed | **Gatling** | Increasing attack speed during sustained fire; lower damage per shot; strong against groups of weak enemies |
| Heavy Fire | Damage, armor penetration, heavy caliber | **Autocannon** | Heavy-caliber ammunition, armor penetration and stagger; strong against armored enemies |
| Precision | Range, critical chance, weak-point hits | **Sniper** | Extreme range, slow fire rate, high critical damage and precision |

A Gatling can still invest in range or damage nodes, and a Sniper can invest in fire rate. The major weapon transformation is exclusive; ordinary attribute choices are not.

## 6. Directional weapon synergies

The following are candidate effects discussed during design. They are a curated starting catalogue, not a complete combination matrix or finalized balance specification. Names and assignment to initial inherited effects versus advanced keystones can be refined during implementation.

| Primary + Secondary | Synergy | Effect |
|---|---|---|
| Beam + Cannon | Thermal Rupture | Sustained beam exposure builds pressure until the enemy explodes. Strong enemies may rupture repeatedly. |
| Railgun + Plasma | Plasma Corridor | Piercing projectiles leave damaging plasma trails. |
| Missile + Scattergun | Hydra Missile | Missiles fragment on impact into smaller homing projectiles. |
| Gunner + Arc | Conductive Ammunition / Thunderstorm | Hits accumulate charge; charged enemies discharge into nearby targets. |
| Arc + Cannon | Cascade Detonation | Each lightning jump accumulates explosive energy; the final target detonates. |
| Beam + Drone | Orbital Optics | Flying optical relays redirect the beam around the battlefield. |
| Cannon + Field | Implosion Shell | Shells attract enemies toward their impact point before detonating. |
| Missile + Mine | Mine Seeder | Missiles deploy proximity mines along their flight paths. |
| Pulse + Arc | Resonance Storm | Enemies struck by a shockwave emit secondary lightning. |
| Plasma + Field | Critical Mass | Nearby plasma projectiles merge and eventually collapse into a large explosion. |
| Railgun + Arc | Conductive Spine | Lightning travels between enemies pierced by the same projectile. |
| Railgun + Mine | Fault Line | Projectiles leave dormant explosive nodes along their trajectory. |
| Cannon + Beam | Thermal Lance | Shells embed damaging energy emitters inside enemies. |
| Gunner + Mortar | Saturation Protocol | A specified number of shots triggers an artillery strike. |
| Gunner + Beam | Target Lock | Attack speed increases while attacking the same target. |
| Missile + Beam | Solar Pursuit | Missiles emit damaging beams while pursuing their targets. |
| Missile + Arc | Storm Carrier | Missiles emit chain lightning during flight. |
| Mortar + Drone | Autonomous Bombardment | Artillery shells release combat drones upon impact. |
| Scattergun + Railgun | Flechette Storm | Pellets penetrate multiple enemies. |
| Scattergun + Plasma | Plasma Bloom | Projectiles leave small overlapping plasma zones. |
| Mine + Arc | Tripwire Network | Mines establish electrical connections with one another. |
| Field + Railgun | Acceleration Zone | Projectiles passing through the field gain damage and penetration. |
| Arc + Beam | Lightning Tether | Electrical connections persist between enemies after the initial strike. |
| Drone + Mine | Hunter Mines | Autonomous mines actively pursue enemies. |
| Stream + Pulse | Pressure Burst | Continuous exposure builds pressure until the target emits a shockwave. |
| Pulse + Railgun | Directional Shockwave | Shockwaves become concentrated penetrating energy waves. |
| Missile + Railgun | Piercing Pursuit | Missiles penetrate enemies and continue pursuing targets. |
| Railgun + Missile | — | Piercing projectiles redirect toward their next target. |
| Arc + Mine | — | Lightning leaves dormant electrical traps. |
| Drone + Gunner | — | Drones inherit rapid-fire weapons. |
| Gunner + Drone | — | Repeated hits deploy miniature attack drones. |

Renamed on 12 December 2026 (concept/docs/next/RENAMES.md): the Beam + Cannon synergy is the Explosive Beam in the game; its pressure is strain (Critical Pressure -> Critical Strain, Pressure Cascade -> Strain Cascade).

### Alternative synergies for the same pairing

**Missile + Beam** could offer three exclusive hybrid keystones:

- **Solar Pursuit:** Missiles emit damaging beams during flight.
- **Thermal Execution:** Missiles attach to enemies and continuously burn through armor.
- **Orbital Strike:** Missile impacts trigger a powerful stationary beam at the impact location.

**Gunner + Arc** could offer Thunderstorm (charge-driven chains), Overload Rounds (periodic electrified projectiles) and Conductive Field (continuous fire generates a damaging electrical field).

### Interaction with primary specializations

Gunner + Arc illustrates how one mastery pairing can behave differently depending on the primary specialization:

- Gatling + Arc: rapid charge accumulation and frequent discharges (Thunderstorm).
- Autocannon + Arc: heavy impacts create powerful electrical discharges, potentially disrupting shields (Shockbreaker).
- Sniper + Arc: critical hits trigger powerful propagating lightning (Thunderstrike).

Prefer common effect implementations driven by attack frequency, damage, critical hits and relevant skill parameters. Specialization-specific triggers or effects require explicit design; these examples are not assumed to emerge automatically.

## 7. Build diversity and balance

| Roster size | Directional dual pairings |
|---:|---:|
| 6 | 30 |
| 8 | 56 |
| 10 | 90 |
| 14 | 182 |

For N distinct weapons, there are N × (N − 1) directional pairings, excluding self-masteries. Native specialization paths, node ranks and alternative keystones increase diversity further without introducing another mastery slot.

The design intentionally rejects triple builds because the combination space grows too large to maintain distinctive, deliberately designed interactions.

Balance pure specialists against hybrids through shared skill-point budgets, deep primary-tree rewards, mastery acquisition costs and meaningful trade-offs. Possible trade-offs include reduced per-shot damage for rapid fire, lower attack speed for critical builds, reduced range for large explosions, and loss of accumulated bonuses when switching targets.

## 8. Mobile UI and player journey

Visual direction: dark sci-fi ARPG interface, metallic framing, navy backgrounds, cyan primary mastery accents, purple secondary mastery accents and gold synergy highlights. Keep visual states for available, selected, acquired, locked and unaffordable nodes distinct. Color should not be the only state indicator.

### Screen 1 — Tower character page

The equivalent of an RPG character page for each tower:

- Large tower artwork or model reflecting its current specialization and mastery.
- Tower name, level, experience bar and unspent skill points.
- Summary statistics: DPS, damage per shot, fire rate and range.
- Primary mastery and current specialization.
- Secondary mastery or an empty slot with an explicit unlock/select action.
- Current key synergy or its locked state.
- Navigation into the mastery trees and detailed statistics.

### Screen 2 — Primary skill tree

A branching, zoomable/pannable tree with labeled specialization paths, node ranks, costs and prerequisites. Tapping a node opens its detail view rather than spending points immediately. A visible mastery gateway or secondary tab leads to selection when eligible.

### Screen 3 — Mastery selection

Present eligible secondary weapons in a grid or list. Selecting a candidate previews what it does with the current primary weapon, rather than merely describing that secondary weapon's normal attack. Show the combination name, mechanical effect, tactical role, unlock cost and a visual attack demonstration where feasible. Confirmation spends points and unlocks the secondary tree.

### Screen 4 — Secondary skill tree

The secondary tree has its own attribute, mechanic and specialization nodes. Primary, secondary and synergy tabs provide access without cramming all nodes onto one phone screen. An interconnected overview can show cross-tree dependencies.

### Screen 5 — Synergy progression

Show hybrid nodes and their prerequisites, costs and effects. The player can inspect and compare alternative keystones before investing. Locked nodes explain which primary or secondary investments are missing. Confirming a synergy updates the character page, attack behavior and appropriate visual appearance.

### Screen 6 — Node details and stat comparison

A dedicated detail screen or expanded bottom sheet inspired by ARPG item comparison:

- Node name, icon, mastery, path, description and current/next rank.
- Current versus projected attributes, absolute or percentage changes and clear positive/negative indicators.
- Mechanical changes and trade-offs, not just numerical bonuses.
- Prerequisites, cost, available points and projected remaining balance.
- Upgrade button disabled when requirements are not met; inspection must remain possible.

Illustrative fire-rate upgrade (direct DPS excludes criticals and secondary effects):

| Stat | Current | After | Change |
|---|---:|---:|---:|
| Damage per shot | 48 | 48 | — |
| Fire rate | 10/s | 11.5/s | +15% |
| Direct DPS | 480 | 552 | +15% |
| Range | 12 | 12 | — |
| Available SP | 3 | 2 | −1 |

Conditional damage (chain lightning, area hits, stacking or sustained-fire bonuses) should be explained separately or estimated under documented assumptions, rather than represented as guaranteed DPS. The preview should use the same stat calculation as actual combat.

The UI mockups are visual concepts, not final navigation or pixel specifications. Equipment slots appeared in some generated mockups but no equipment system has been agreed.

## 9. Tower art and game sprites

The approved visual direction from the concept artwork is stylized, detailed sci-fi machinery: heavy gunmetal armor, bevelled panels, orange and cyan emissive accents, mechanical mounting bases and recognizable weapon silhouettes. It should remain readable at gameplay scale, not just on the character page.

- Base weapons are visually distinguishable by their weapon geometry: rotating Gatling barrels, missile pods, heavy cannon barrels, elongated rail assemblies, etc.
- Native specializations visibly alter the weapon silhouette and relevant components.
- Secondary mastery adds recognizable hardware and emissive details while retaining the primary weapon identity.
- Example hybrids: Thunderstorm adds electrical coils and purple energy to the Gunner; Solar Pursuit adds beam-emitter hardware to the missile launcher; Implosion Shell adds field-generation components to the cannon; Plasma Corridor adds plasma chambers and glowing rails to the Railgun.
- Gameplay sprites should use transparent backgrounds, consistent lighting and camera projection, coherent scale, clean silhouettes and no embedded UI, captions or backgrounds.
- Separate character-page artwork from production gameplay sprites where necessary.
- For directional towers, the intended production asset approach is a stationary base plus 16 directional weapon-head sprites, with consistent rotation pivots, projection and geometry. Exact sprite dimensions, anchors, filenames and rendering contract belong in a separate technical sprite specification. The concept images generated so far are visual references, not verified production-ready directional sprite sets.

## 10. Implementation direction

Build a composable combat-effect system to support handcrafted skills without hardcoding the entire combat pipeline for each pairing:

1. **Delivery:** projectile, beam, area, autonomous entity or persistent zone.
2. **Trigger:** on hit, on kill, on critical hit, on tick, on expiration or threshold reached.
3. **Condition:** target state, sustained exposure, charge level, hit count or other prerequisites.
4. **Effect:** damage, detonation, status, spawn, chain, split or spatial manipulation.
5. **Propagation:** additional targets, secondary events and effect chains.

Model weapon definitions, mastery trees, skill nodes, ranks, prerequisites, exclusivity groups and directional synergy definitions as explicit data where practical. Allow custom implementations for exceptional mechanics. A shared derived-stat evaluator should power both combat and upgrade previews.

Prevent unintended recursive effect loops using explicit trigger eligibility, proc coefficients, internal cooldowns, propagation depth and entity/target limits. Exact formulas and runtime contracts remain open.

## 11. Open decisions and suggested next steps

- Confirm initial weapon roster and fully define the native trees for those weapons.
- Define the precise boundary between the initial mastery effect, secondary specialization and advanced synergy keystone for each pairing.
- Select a small curated set of launch synergies and validate them before expanding the roster.
- Set level cap, experience sources, point budgets, mastery unlock gates, rank caps and respec rules.
- Define combat stats, formulas, targeting rules and balance benchmarks for specialist versus hybrid towers.
- Finalize individual mobile screens and navigation with consistent points, prerequisites and state transitions.
- Finalize the technical sprite contract and validate one complete tower asset set in the game engine before producing the remaining assets.

This document captures the current design direction. Specific costs, numeric stats, the proposed launch roster, specialization names and individual synergy implementations are illustrative or provisional unless explicitly identified as core design decisions.

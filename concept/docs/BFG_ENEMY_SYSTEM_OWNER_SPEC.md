# BFG: enemy system and progression (the owner's specification)

The owner's text of 2026-12-12, kept word for word. It is the source for `BFG_UPDATE_PLAN.md`. What the owner asked
for with it:

> First update the game book and come up with new unit design and wave progression. You can use as many sub-agents as you like. You can also do a swarm. Make me artifact preview first on how you plan to update the game. After that we are going to implement. What is still missing though are the we had something like elemental add-ons to towers. So after we pick specialization, we could also do things like burning, corrosion, electric, ice, and so on. And in general, towers must feel more unique regarding fire rate, damage, and so on. Start your agent swarm and report back to me.

---

BFG – Enemy System & Progression

1. Design objectives

The enemy system must provide increasing difficulty through enemy diversity, defensive mechanics, enemy synergies and increasingly complex wave compositions.

Enemy design must complement the existing tower system, including base tower types, skill trees and secondary masteries.

Fundamental design principles

* Every enemy archetype must present a distinct tactical challenge.
* Every base tower must have meaningful strengths and weaknesses.
* No single tower type should be optimal against every enemy.
* Tower masteries should allow players to compensate for weaknesses or amplify existing strengths.
* Difficulty should increase through mechanics and composition, not exclusively through HP scaling.
* Enemy abilities must be predictable and visually recognizable.
* Enemies must never directly disable, damage, weaken or otherwise disrupt towers.
* Avoid complete damage immunities.
* Avoid mechanics that unexpectedly release fast-moving enemies near the end of the path.
* Players must always retain control over their weapons.

2. Enemy families

Enemies are categorized into five functional families.

Family	Purpose	Archetypes
Standard	Fundamental combat challenges	Grunt, Swarm, Runner
Heavy	Damage absorption and mitigation	Juggernaut, Bulwark
Energy	Alternative defensive mechanics	Sentinel, Revenant, Phantom
Spawner	Enemy population growth	Splitter, Carrier, Broodmother
Support	Enemy-to-enemy synergies	Medic, Guardian

The initial complete roster consists of 13 enemy archetypes, excluding modifiers, elite variants and bosses.

3. Enemy archetypes

3.1 Standard enemies

Grunt

The baseline enemy against which all other enemies are balanced.

* Average HP
* Average movement speed
* No special defensive mechanics
* Appears throughout the entire game

Effective counters: All tower types.

Swarm

Overwhelms defenses through sheer quantity.

* Extremely low HP
* Normal to slightly increased movement speed
* Appears in very large groups
* Low individual threat
* High collective threat
* Punishes overkill and low fire rates

Effective counters:

* Gunner, especially Gatling builds
* Cannon with splash damage
* Missile with area damage
* Arc with chain damage

Weak counters:

* Railgun without piercing or area-damage masteries
* Slow single-target weapons

Runner

Challenges the player’s ability to deal damage within a short engagement window.

* Low HP
* Very high movement speed
* No inherent armor or shields

Effective counters:

* Gunner
* Fast-targeting weapons
* Long-range weapons
* Slowing effects

Weak counters:

* Slow-firing weapons
* Weapons with long charge-up times
* Slow projectiles without reliable target tracking

3.2 Heavy enemies

Juggernaut

A large enemy designed to absorb substantial amounts of damage.

* Extremely high HP
* Low movement speed
* No inherent heavy armor
* High individual threat

Effective counters:

* Railgun
* Beam with sustained single-target damage
* High-damage Missile builds
* Gunner with Sniper mastery

Weak counters:

* Low-DPS crowd-control builds
* Weapons optimized exclusively for killing weak enemies

Bulwark

A heavily armored enemy designed to resist low-damage attacks.

* Above-average HP
* Low movement speed
* Significant flat damage reduction per hit

Effective counters:

* Railgun
* Cannon
* High-impact missiles
* Armor-penetration masteries

Weak counters:

* Gatling weapons
* Low-damage rapid-fire weapons
* Other weapons without armor penetration that rely on numerous small hits

3.3 Energy enemies

Sentinel

An enemy protected by a regenerating energy shield.

* Above-average HP
* Moderate movement speed
* Separate shield pool
* Shield regeneration begins after a configurable period without receiving damage

Effective counters:

* Plasma
* Beam
* Gunner with continuous fire
* Shield-disruption masteries

Weak counters:

* Infrequent attacks that allow shield regeneration between engagements

Revenant

An enemy capable of repairing itself.

* Above-average HP
* Moderate movement speed
* Continuous HP regeneration

Effective counters:

* Railgun
* Beam
* High sustained single-target DPS
* Coordinated focus fire

Weak counters:

* Low sustained DPS
* Defenses that distribute insufficient damage across many enemies

Phantom

An enemy capable of periodically cloaking itself.

* Average HP
* Above-average movement speed
* Alternates between visible and cloaked states
* Cannot be acquired as a direct target while cloaked
* Remains vulnerable to area damage, existing damage-over-time effects and projectiles already in flight

Effective counters:

* Cannon
* Missile with splash damage
* Plasma with persistent area damage
* Other area-damage masteries

Weak counters:

* Slow single-target weapons
* Weapons requiring uninterrupted target acquisition

Cloaking must have a recognizable visual effect and a predictable cycle. The Phantom must not become completely immune to damage.

3.4 Spawner enemies

Splitter

Splits into a small number of weaker enemies when destroyed.

* Moderate HP
* Average or below-average movement speed
* Produces 2–3 smaller enemies on death
* Offspring have normal or reduced movement speed

Effective counters:

* Cannon
* Missile
* Arc
* Gunner with high fire rate

Carrier

Releases a group of very weak enemies when destroyed.

* Above-average HP
* Below-average movement speed
* Produces approximately 6–12 weak offspring
* Offspring are slow or normal-speed swarm-like units

Effective counters:

* Cannon
* Missile
* Arc with chain damage
* Gatling builds

The Carrier is a crowd-control challenge, not a surprise breakthrough mechanic.

Broodmother

Produces smaller enemies while traversing the battlefield.

* High HP
* Low movement speed
* Periodically spawns weak enemies behind itself
* Has a configurable spawn interval
* Has a maximum number of offspring
* Spawning stops immediately when destroyed

Effective counters:

* Railgun or Beam to destroy the parent quickly
* Cannon, Missile or Arc to eliminate offspring
* High sustained DPS

3.5 Support enemies

Medic

Provides healing to nearby enemies.

* Below-average HP
* Average movement speed
* Periodically heals nearby damaged enemies
* Configurable healing radius
* Configurable healing amount and interval
* Configurable maximum number of targets
* Cannot heal itself

Effective counters:

* Railgun
* Sniper mastery
* Focus-fire targeting
* Area damage that also reaches the Medic

The Medic becomes particularly dangerous when accompanying high-HP enemies.

Guardian

Protects surrounding enemies with a defensive aura.

* Above-average HP
* Below-average movement speed
* Moderate inherent defensive capabilities
* Reduces incoming damage for nearby enemies
* Configurable protection radius
* Configurable damage reduction

Effective counters:

* Railgun
* Sniper mastery
* Focus-fire targeting
* High-impact area attacks

Guardian auras must not stack multiplicatively or create invulnerable enemy formations.

4. Initial enemy balancing

All values are relative to the standard Grunt.

Enemy	HP	Speed	Armor	Shield	Special
Grunt	100%	100%	None	None	—
Swarm	10%	120%	None	None	Large groups
Runner	50%	250%	None	None	—
Juggernaut	800%	40%	None	None	High HP
Bulwark	250%	60%	High	None	Damage mitigation
Sentinel	150%	80%	None	High	Shield regeneration
Revenant	200%	80%	None	None	HP regeneration
Phantom	100%	130%	None	None	Cloaking
Splitter	150%	80%	None	None	2–3 offspring
Carrier	300%	70%	Low	None	6–12 offspring
Broodmother	400%	50%	Low	None	Periodic spawning
Medic	80%	100%	None	None	Area healing
Guardian	200%	70%	Medium	Medium	Protection aura

Spawned swarm units must use a separate movement-speed override instead of automatically inheriting the standard Swarm speed.

These values are initial defaults and must be adjusted through balancing and playtesting.

5. Defensive mechanics

Different defensive attributes must serve fundamentally different purposes.

Health

Absorbs damage directly.

High HP primarily challenges the player’s overall damage output.

Armor

Reduces incoming damage by a flat amount per individual hit.

Suggested calculation:

effectiveDamage = max(rawDamage × minimumDamageRatio, rawDamage - effectiveArmor)

Effective armor is reduced by the attacker’s armor penetration.

This makes armor particularly effective against low-damage rapid-fire attacks, while allowing high-impact attacks to remain effective.

A configurable minimum damage ratio prevents complete damage immunity.

Damage-over-time effects and continuous beams must have explicitly defined armor handling. Armor must not be applied arbitrarily based on the simulation tick rate.

Energy shield

A separate defensive resource that absorbs damage before HP.

* Shields may regenerate after a configurable delay.
* Receiving damage resets the regeneration delay.
* Shield overflow damage is transferred to HP.
* Weapons may have configurable shield-damage multipliers.
* By default, armor protects HP rather than shields.

HP regeneration

Restores health continuously at a configurable rate.

Regeneration must never restore HP above the maximum health value.

Damage resistance

Reduces incoming damage proportionally.

Resistance may apply to specific damage categories or be granted by enemy support abilities.

Resistance must be capped to prevent immunity.

Status resistance

Reduces the effectiveness or duration of status effects such as slowing, poison and other effects supported by the tower mastery system.

Avoid complete status-effect immunity.

6. Tower effectiveness

The existing six base tower types are:

* Gunner
* Cannon
* Missile
* Arc / Beam
* Railgun
* Plasma

Enemy effectiveness must emerge primarily from the actual weapon mechanics rather than hardcoded bonuses against named enemy archetypes.

For example, Railgun should be effective against Bulwarks because of its high damage per hit and armor penetration, not because it has an arbitrary Bulwark-specific damage multiplier.

6.1 Effectiveness matrix

Legend:

* ++ Strong natural counter
* + Effective
* ~ Situational or mastery-dependent
* - Naturally weak

Enemy	Gunner	Cannon	Missile	Arc / Beam	Railgun	Plasma
Grunt	+	+	+	+	+	+
Swarm	++	++	++	++¹	-	+
Runner	++	-	~	+	~	+
Juggernaut	~	+	+	++²	++	+
Bulwark	-	++	+	~	++	~
Sentinel	+	~	~	++	~	++
Revenant	+	~	+	++²	++	+
Phantom	-	++	++	~	-	+
Splitter	++	++	++	++¹	-	+
Carrier	++	++	++	++¹	~	+
Broodmother	+	++	++	++	++	+
Medic	+	+	+	+	++	+
Guardian	~	+	+	++²	++	+

¹ Primarily applies to Arc or chain-damage builds.

² Primarily applies to Beam or sustained single-target builds.

The matrix describes expected effectiveness of the tower’s natural mechanics. Actual effectiveness depends on stats, masteries, targeting configuration and positioning.

6.2 Gunner

Primary characteristics:

* High fire rate
* Relatively low damage per shot
* Fast target acquisition
* Reliable damage against small and fast enemies

Natural strengths:

* Swarms
* Runners
* Splitters
* Carrier offspring
* Maintaining pressure on regenerating shields

Natural weaknesses:

* Flat armor
* Very high-HP targets without appropriate specialization

Mastery opportunities:

* Gatling: Extremely high fire rate and swarm elimination
* Sniper: High-impact single-target damage
* Armor penetration: Compensation for low damage per hit
* Poison: Sustained damage over time

6.3 Cannon

Primary characteristics:

* High damage per shot
* Area damage
* Low fire rate
* Potential projectile travel time

Natural strengths:

* Swarms
* Armored enemies
* Splitters
* Carriers
* Cloaked enemies through indirect area damage
* Dense enemy formations

Natural weaknesses:

* Fast isolated enemies
* Overkill against individual weak targets
* Maintaining pressure on regenerating shields

Mastery opportunities:

* Increased explosion radius
* Armor penetration
* Fragmentation
* Slowing explosions
* Persistent area damage

6.4 Missile

Primary characteristics:

* High-impact projectiles
* Long engagement range
* Potential area damage
* Configurable projectile tracking

Natural strengths:

* Dense enemy formations
* Spawning enemies
* High-HP enemies
* Support enemies surrounded by other enemies

Natural weaknesses:

* Overkill against isolated weak targets
* Low attack frequency
* Fast enemies when projectile tracking is insufficient

Mastery opportunities:

* Guided missiles
* Cluster missiles
* Poison payloads
* Increased armor penetration
* Increased explosion radius

6.5 Arc / Beam

This tower family supports two distinct combat profiles through its existing specialization system.

Arc profile:

* Chain damage between nearby targets
* Effective against clustered enemies
* High effectiveness against swarms and spawning enemies

Beam profile:

* Sustained single-target damage
* Continuous pressure
* High effectiveness against shields, regeneration and high-HP enemies
* Potential damage ramp-up while maintaining target focus

Natural weaknesses:

* Arc loses efficiency against isolated heavy enemies.
* Beam loses efficiency against massive numbers of weak enemies.
* Low-impact attacks may struggle against flat armor.

Mastery opportunities:

* Additional chain targets
* Increasing damage during uninterrupted focus
* Shield disruption
* Explosion after sustained focus, through Cannon synergy
* Armor penetration

6.6 Railgun

Primary characteristics:

* Very high damage per shot
* Low fire rate
* Long range
* High armor penetration
* Potential piercing mechanics

Natural strengths:

* Juggernauts
* Bulwarks
* Revenants
* Medics
* Guardians
* Boss enemies

Natural weaknesses:

* Swarms
* Excessive overkill
* Short engagement windows
* Frequent target switching

Mastery opportunities:

* Multiple-target piercing
* Plasma-based secondary damage
* Armor destruction
* Reduced charge time
* Increased effectiveness against high-HP targets

6.7 Plasma

Primary characteristics:

* High energy damage
* Shield effectiveness
* Potential persistent damage zones
* Potential damage-over-time effects

Natural strengths:

* Sentinels
* Shielded elite enemies
* Dense enemy formations when using area builds
* Cloaked enemies when using persistent area damage

Natural weaknesses:

* Heavy armor without suitable penetration or damage characteristics
* Very fast enemies escaping persistent damage zones
* Low immediate burst damage in damage-over-time builds

Mastery opportunities:

* Increased shield damage
* Persistent plasma fields
* Increased damage-over-time duration
* Plasma explosions
* Armor degradation

All mastery opportunities listed above are illustrative. Existing mastery definitions remain authoritative and should not be replaced or expanded automatically by this specification.

7. Targeting system

The introduction of support and specialized enemies makes configurable targeting particularly important.

Recommended targeting modes:

* First: Enemy closest to the exit
* Last: Enemy closest to the entrance
* Strongest: Highest remaining effective health
* Weakest: Lowest remaining effective health
* Fastest: Highest movement speed
* Support: Prioritize Medic and Guardian
* Shielded: Prioritize enemies with active shields
* Armored: Prioritize enemies with significant armor

Specialized targeting modes should fall back to a general targeting rule when no matching enemy is within range.

Target switching should account for attack charge-up, projectile travel time and sustained-focus mechanics.

The targeting system should remain deterministic and configurable.

8. Spawning rules

All enemy spawning mechanics must follow these mandatory restrictions:

1. Spawned enemies must never be fast runners.
2. Offspring must have normal or reduced movement speed.
3. Offspring must not accelerate immediately after spawning.
4. Offspring must spawn at or behind the parent’s path position.
5. Offspring must not receive temporary invulnerability.
6. Offspring must not spawn further enemies.
7. Maximum offspring counts must be configurable.
8. Potential offspring must be included in the parent’s threat budget.
9. Offspring must be immediately targetable.
10. Spawning must have recognizable visual feedback.

Enemy deaths must be processed consistently. An area attack that kills a Carrier should not automatically apply damage to newly spawned offspring unless the attack explicitly supports persistent or repeated damage.

Reward generation must account for offspring to prevent excessive resource farming.

9. Enemy modifiers

Enemy modifiers provide additional progression without requiring entirely new enemy archetypes.

Modifier	Effect
Reinforced	Increased maximum HP
Accelerated	Increased movement speed
Hardened	Additional armor
Energized	Additional energy shield
Regenerative	HP regeneration
Resistant	Reduced status-effect duration
Unstoppable	Reduced effectiveness of slowing
Volatile	Produces a limited number of slow or normal-speed offspring on death

Modifiers must be composable and data-driven.

Modifier restrictions

* Modifiers must have compatibility rules.
* Accelerated must never apply to spawned offspring.
* Volatile must not create recursive spawning.
* Volatile must not apply to offspring or existing spawners by default.
* Defensive modifiers must not create invulnerability.
* Excessive combinations of speed, durability and defensive mechanics must be prevented.
* Modifiers must be visually recognizable.
* Every modifier must increase the enemy’s threat cost appropriately.

Elite enemies

An elite is a stronger variant of an existing archetype rather than an entirely separate enemy type.

Examples:

* Reinforced Grunt
* Shielded Swarm
* Hardened Runner
* Regenerating Juggernaut
* Energized Bulwark
* Reinforced Carrier
* Elite Sentinel

Suggested progression:

* Normal: No additional modifiers
* Enhanced: One modifier
* Elite: One or two modifiers
* Champion: Up to three compatible modifiers

The number of modifiers should remain configurable.

10. Enemy formations

Enemy formations define how different enemies are combined within a wave.

Formation	Composition	Tactical challenge
Assault	Grunts	General damage output
Flood	Large numbers of Swarm units	Target saturation
Blitz	Groups of Runners	Short engagement window
Siege	Juggernauts and Bulwarks	Damage output and penetration
Convoy	Juggernauts and Medics	Healing protected by high HP
Phalanx	Bulwarks and Guardians	Combined defensive mechanics
Infestation	Carriers, Splitters and Swarms	Growing enemy population
Hive	Broodmothers and weak enemies	Continuous enemy production
Energy Assault	Sentinels and Revenants	Sustained DPS
Ghost Wave	Phantoms and conventional enemies	Direct targeting limitations
Breakthrough	Heavy enemies followed by Runners	Target prioritization
Invasion	Mixed elite enemies	Comprehensive build validation

Formations must support:

* Enemy archetype distribution
* Modifier distribution
* Spawn order
* Group size
* Spawn intervals
* Delays between groups
* Minimum progression requirements
* Threat-budget allocation

Spawn timing is an important balancing dimension. One hundred enemies spawned simultaneously create a fundamentally different challenge from one hundred enemies distributed over a long period.

11. Threat-based wave generation

Waves should be generated using a threat-budget system rather than a fixed enemy count.

Every enemy archetype has an associated threat cost.

Illustrative initial costs:

Enemy	Base threat cost
Swarm	0.1
Grunt	1.0
Runner	1.5
Juggernaut	10.0
Bulwark	5.0
Sentinel	4.0
Revenant	4.0
Phantom	2.5
Splitter	3.0
Carrier	5.0
Broodmother	8.0
Medic	3.0
Guardian	5.0

Threat costs must account for more than effective HP.

Relevant factors include:

* Maximum HP
* Armor
* Shields
* Movement speed
* Regeneration
* Support abilities
* Potential offspring
* Active modifiers
* Formation synergies

Example wave budget

Given a threat budget of 100:

* Standard wave: 100 Grunts
* Swarm wave: 1,000 Swarm units
* Heavy wave: 10 Juggernauts
* Mixed wave: 30 Grunts, 300 Swarm units and 4 Juggernauts

These examples demonstrate the budgeting model, not recommended production enemy counts.

Actual wave generation must enforce maximum enemy counts, concurrent entity limits, spawn-rate limits and formation-specific constraints.

Wave generation process

1. Determine the wave’s threat budget.
2. Determine unlocked enemy archetypes.
3. Determine unlocked modifiers.
4. Select an eligible formation.
5. Allocate the threat budget across enemy groups.
6. Apply formation and modifier compatibility rules.
7. Generate the spawn schedule.
8. Validate the resulting wave against difficulty and performance constraints.
9. Provide a preview of the upcoming wave to the player.

Use seeded random generation where procedural generation is required to support reproducibility, balancing and automated testing.

12. Progression model

The following example assumes a 100-wave game mode. All thresholds must be configurable.

Waves	Phase	Enemy progression
1–10	Introduction	Grunts, Swarms and Runners
11–20	Heavy defenses	Juggernauts, Bulwarks and Sentinels
21–35	Special mechanics	Splitters, Carriers and Revenants
36–50	Advanced mechanics	Broodmothers, Medics, Guardians and Phantoms
51–70	Elite enemies	Single modifiers and advanced formations
71–90	Combined threats	Multiple modifiers and support synergies
91–100	Endgame	Champion enemies and complex boss encounters

Progression must occur across multiple independent dimensions:

* Enemy HP
* Enemy count
* Movement speed within reasonable limits
* Defensive mechanics
* Enemy archetype diversity
* Modifier complexity
* Formation complexity
* Enemy support synergies
* Spawn density

Introduce new mechanics individually before combining them with other mechanics.

Do not scale all attributes indefinitely or simultaneously.

Boss or miniboss encounters may occur approximately every tenth wave.

13. Boss enemies

Bosses represent a culmination of existing enemy mechanics rather than introducing arbitrary tower-disabling abilities.

The Leviathan

* Extremely high HP
* Multiple destructible armor layers
* Defensive characteristics change as armor layers are destroyed
* Challenges armor penetration and sustained DPS

The Hive

* Continuously produces weak enemies
* Offspring have normal or reduced movement speed
* Limited spawning budget
* Challenges the combination of single-target DPS and crowd control

The Aegis

* Large energy shield
* Alternates between shielded and exposed phases
* Predictable shield regeneration
* Challenges sustained damage and shield specialization

The Overlord

* Accompanied by other enemies
* Provides protection and healing to nearby enemies
* Challenges target prioritization
* Does not interfere with towers

The Colossus

* Multiple HP phases
* Changes defensive characteristics at predefined HP thresholds
* May alternate between armor, shields and regeneration
* Challenges diversified tower configurations

Bosses must follow the same fundamental fairness rules as regular enemies.

14. Player-facing information

Players must be able to understand why their defenses are effective or ineffective.

Recommended enemy information:

* Enemy name and archetype
* Current and maximum HP
* Current and maximum shield
* Armor
* Movement speed
* Active modifiers
* Active status effects
* Special abilities
* Healing or regeneration effects
* Potential offspring

Upcoming wave preview

Before a wave starts, provide information about:

* Enemy composition
* Approximate enemy counts
* Elite enemies
* Active modifiers
* Boss encounters
* Relevant defensive mechanics

The preview should give players a meaningful opportunity to adapt their tower configuration.

Visual language

Enemy characteristics must remain recognizable at normal gameplay scale, including mobile devices.

Suggested visual indicators:

* Armor: Heavy physical plating
* Shields: Energy field
* Regeneration: Pulsating repair effect
* Medic: Healing beams or pulses
* Guardian: Visible protective aura
* Phantom: Partial transparency
* Elite: Distinct outline, accent or additional visual layer
* Spawner: Visible structural indication of carried offspring

Do not rely exclusively on color to communicate enemy mechanics.

15. Technical architecture

Separate static enemy definitions from runtime enemy state.

Recommended domain concepts:

Concept	Responsibility
EnemyArchetype	Base stats, appearance and supported abilities
EnemyModifier	Composable attribute or ability modifications
EnemyAbility	Reusable enemy behavior
EnemyInstance	Runtime state of an individual enemy
EnemyFormation	Enemy composition and spawning rules
WaveDefinition	Wave parameters and progression constraints
WaveGenerator	Threat-based wave generation
ProgressionConfig	Unlock thresholds and scaling rules
ThreatEvaluator	Threat-cost calculation and validation

Enemy archetype configuration

Should contain at least:

* Unique identifier
* Display name
* Enemy family
* Base health
* Base movement speed
* Base armor
* Base shield
* Base reward
* Base threat cost
* Ability definitions
* Compatible modifiers
* Progression unlock requirements
* Visual asset references

Runtime enemy state

Should contain at least:

* Archetype reference
* Current and maximum health
* Current and maximum shield
* Effective armor
* Effective movement speed
* Current path progress
* Applied modifiers
* Active status effects
* Ability state
* Regeneration state
* Spawn counters
* Alive/dead state

Reusable enemy abilities

Implement abilities independently from archetypes wherever practical.

Initial ability types:

* Shield regeneration
* Health regeneration
* Cloaking
* Spawn on death
* Periodic spawning
* Area healing
* Protection aura
* Defensive phase transitions

Avoid large archetype-specific conditional statements.

The same ability implementation should be reusable by regular enemies, elite enemies and bosses.

Performance considerations

BFG must support very large enemy populations, particularly during swarm waves.

Consider:

* Spatial indexing for tower targeting and enemy support abilities
* Efficient area-damage queries
* Object pooling where beneficial
* Bounded spawning
* Separate rendering and simulation concerns
* Batched visual effects
* Configurable simulation update frequency
* Maximum concurrent enemy limits
* Performance testing on mobile devices

Enemy ability processing must not depend on rendering frame rate.

16. Implementation phases

Phase 1 — Core enemy system

Implement:

* Grunt
* Swarm
* Runner
* Juggernaut
* Bulwark
* Sentinel
* Health, armor and shield mechanics
* Basic targeting modes
* Threat-budget system
* Initial formations
* Wave preview

Phase 2 — Advanced enemy mechanics

Implement:

* Revenant
* Phantom
* Splitter
* Carrier
* Broodmother
* Medic
* Guardian
* Reusable ability system
* Advanced targeting
* Spawn-budget accounting
* Support ability restrictions

Phase 3 — Progression and elite enemies

Implement:

* Enemy modifiers
* Modifier compatibility rules
* Elite and champion variants
* Advanced formations
* Procedural wave generation
* Configurable progression curves

Phase 4 — Bosses and endgame

Implement:

* Boss ability combinations
* HP-based phase transitions
* Boss-specific formations
* Endgame progression
* Endless-mode balancing

Phase 5 — Balancing and optimization

Implement or perform:

* Automated damage simulations
* Tower-versus-enemy effectiveness tests
* Wave difficulty evaluation
* Formation synergy evaluation
* Resource economy balancing
* Mobile performance testing
* Playtesting and numerical adjustments

17. Acceptance criteria

The implementation must satisfy the following conditions:

* All 13 enemy archetypes are supported by the architecture.
* Enemy attributes and abilities are configurable.
* Defensive mechanics interact consistently with existing tower mechanics.
* Tower effectiveness emerges from weapon characteristics and mastery choices.
* Every base tower has meaningful strengths and weaknesses.
* No enemy directly interferes with towers.
* Spawning enemies never produce fast runners.
* Recursive enemy spawning is prohibited.
* Enemy spawning and support abilities are bounded.
* Defensive combinations cannot create invulnerable enemies.
* Wave generation supports threat budgets and formation templates.
* Enemy progression supports archetypes, modifiers and composition.
* Enemy counts and effects remain manageable on mobile devices.
* Existing tower and mastery definitions are preserved.
* New tower masteries are not introduced without a separate design decision.

The overall design principle is:

Early waves test damage output. Intermediate waves test specialization. Late waves test the synergy of the player’s entire tower configuration.

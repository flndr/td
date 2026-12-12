# BFG: the owner's brief for the balancing framework and simulation engine

Received from the owner on 2026-12-12 ("Here is information about balancing from my other Agent."). Verbatim below;
the lead's build brief is `concept/docs/next/BALANCE_BUILD.md`. The numbers in it are hypotheses and design targets:
the game's own values stay until the owner decides otherwise.

---

The following implementation brief focuses on building a reusable balancing and simulation framework for BFG, rather than prematurely defining fixed balancing values. The agent should use the existing game engine as the authoritative source of combat behavior.

BFG — Balancing Framework & Simulation Engine

1. Objective

Implement a comprehensive, data-driven balancing framework for BFG that allows developers to evaluate, compare and balance:

* Base weapons
* Weapon specializations
* Elemental enhancements
* Elemental skill trees and keystones
* Enemy archetypes
* Enemy modifiers
* Enemy formations
* Boss encounters
* Wave difficulty
* Tower progression
* Resource economy
* Cross-tower synergies

Balancing must be based on reproducible combat simulations and measurable results rather than exclusively on manual playtesting or theoretical DPS calculations.

The framework must support the increasing complexity of the game without requiring manual evaluation of every possible tower configuration.

2. Existing architecture

Before implementation, analyze the existing codebase and identify:

* Game simulation architecture
* Combat resolution pipeline
* Tower definitions and attributes
* Weapon specialization system
* Skill tree infrastructure
* Elemental enhancement system
* Enemy definitions and abilities
* Enemy movement and pathfinding
* Wave generation
* Resource and reward systems
* Tower progression and experience
* Existing configuration structures
* Existing testing infrastructure

Reuse existing components and abstractions wherever possible.

Do not replace functioning gameplay systems unnecessarily.

The actual game engine must remain the single source of truth for combat behavior.

3. Balancing philosophy

3.1 Natural strengths and weaknesses

Every tower must have meaningful strengths and weaknesses.

Weapon effectiveness should emerge from actual combat mechanics rather than arbitrary damage multipliers against named enemy archetypes.

Examples:

* Railguns counter armored enemies through high damage per hit and armor penetration.
* Gunners counter weak and fast enemies through high attack frequency.
* Cannons counter dense formations through area damage.
* Beam weapons counter durable enemies through sustained damage.
* Electricity counters shields through shield-specific mechanics.
* Gravity increases the effectiveness of area-damage weapons by grouping enemies.
* Radiation improves overall damage output through vulnerability and healing suppression.

Avoid designing one universally optimal tower or elemental configuration.

3.2 Investment-based balancing

Compare towers according to their total investment.

Investment includes all applicable resources:

* Purchase costs
* Upgrade costs
* Weapon specialization costs
* Elemental enhancement costs
* Skill point expenditure
* Experience requirements
* Tower placement opportunities

Do not compare a fully upgraded tower directly with an inexpensive base tower without accounting for these differences.

Where resources are not directly interchangeable, evaluate them as separate investment dimensions rather than inventing arbitrary conversion rates.

3.3 Tactical contribution

A tower’s value must not be determined exclusively by its direct damage output.

Relevant contributions include:

* Direct damage
* Area damage
* Sustained damage
* Enemy elimination
* Crowd control
* Enemy grouping
* Armor degradation
* Shield destruction
* Healing suppression
* Damage amplification
* Increased effectiveness of surrounding towers
* Prevention of enemy escapes

Support towers must be evaluated using their contribution to the entire defense.

3.4 Reward specialization

Specialized towers should significantly outperform general-purpose towers in their intended scenarios.

However, specialized towers should also have meaningful disadvantages outside those scenarios.

The objective is not to make all towers equally effective against all enemies.

The objective is to make different builds viable and encourage intelligent combinations.

4. Centralized balancing configuration

All adjustable gameplay parameters must be configurable without modifying combat algorithms.

Organize balancing configuration according to existing domain boundaries.

4.1 Tower configuration

Support configuration of:

* Purchase cost
* Base damage
* Attack frequency
* Attack range
* Projectile speed
* Target acquisition time
* Target switching time
* Critical hit chance
* Critical hit multiplier
* Armor penetration
* Shield damage multiplier
* Explosion radius
* Area damage falloff
* Maximum splash targets
* Chain count
* Chain damage falloff
* Piercing count
* Piercing damage falloff
* Continuous attack characteristics

4.2 Weapon specialization configuration

Support configuration of:

* Attribute modifiers
* Skill point costs
* Unlock requirements
* Mechanical effect parameters
* Specialization-specific attack behavior
* Synergy effectiveness
* Upgrade prerequisites

4.3 Elemental configuration

Support configuration of:

* Elemental application coefficients
* Buildup thresholds
* Buildup decay
* Maximum stacks
* Status duration
* Damage over time
* Triggered damage
* Explosion radius
* Propagation radius
* Propagation efficiency
* Maximum propagation depth
* Persistent zone duration
* Persistent zone radius
* Ground effect stacking
* Movement reduction
* Freeze duration
* Gravity attraction strength
* Gravity displacement limits
* Armor degradation
* Vulnerability
* Healing suppression
* Percentage-health damage caps
* Keystone parameters
* Elemental skill point costs

4.4 Enemy configuration

Support configuration of:

* Maximum HP
* Movement speed
* Armor
* Shields
* Shield regeneration
* HP regeneration
* Elemental resistance
* Crowd-control resistance
* Displacement resistance
* Enemy ability parameters
* Healing radius and potency
* Protection aura strength
* Spawning intervals
* Maximum offspring
* Threat cost
* Resource rewards
* Experience rewards
* Leak damage
* Progression unlock requirements

4.5 Wave configuration

Support configuration of:

* Threat budgets
* Enemy attribute scaling
* Enemy composition
* Formation selection
* Spawn density
* Spawn intervals
* Elite frequency
* Modifier distribution
* Boss frequency
* Boss strength
* Recovery waves
* Resource rewards
* Progression thresholds

4.6 Configuration requirements

Balancing configurations must be:

* Versionable
* Validated
* Reproducible
* Serializable
* Suitable for automated comparisons
* Independent of rendering
* Usable by both gameplay and simulation

Invalid configurations must be rejected with meaningful validation errors.

Do not introduce a new configuration framework if the existing implementation already provides suitable mechanisms.

5. Reference entities

Use reference entities to establish relative balancing relationships.

Recommended reference entities:

* Standard Grunt
* Unspecialized Gunner

Use their existing implemented attributes as the initial baseline.

Other enemy attributes may be expressed relative to the Grunt.

Other weapon configurations may be compared against the Gunner at equivalent investment.

Reference entities are analytical baselines. They must not impose artificial requirements that every tower behaves similarly.

6. Headless simulation engine

Implement a headless execution mode for the actual game engine.

This is the core requirement of the balancing framework.

6.1 Requirements

The simulation must:

* Execute without rendering.
* Execute without animations or sound.
* Execute without real-time waiting.
* Use the actual gameplay combat algorithms.
* Support deterministic execution.
* Support seeded randomness.
* Support configurable simulation scenarios.
* Support accelerated execution.
* Support complete wave sequences.
* Support complete game sessions.
* Support all existing tower and enemy mechanics.
* Produce structured telemetry.

Do not create a separate simplified combat engine.

A simulation must produce equivalent gameplay outcomes to a normal game session with identical initial state, player decisions, configuration and random seed.

6.2 Simulation modes

Implement the following simulation modes.

Combat microbenchmark

Evaluate isolated combat mechanics.

Examples:

* One Gunner against one Grunt.
* One Railgun against one Bulwark.
* One Frost tower against a Runner.
* One Electricity tower against a Sentinel.

Used for validating individual mechanics and identifying numerical anomalies.

Formation benchmark

Evaluate towers against groups of enemies.

Examples:

* Cannon against a dense Swarm.
* Railgun against multiple Juggernauts.
* Poison tower against a Carrier formation.
* Gravity tower combined with area-damage towers.

Used for evaluating targeting, density, overkill and triggered effects.

Equal-investment benchmark

Compare alternative defensive configurations under equivalent resource constraints.

Examples:

* Multiple inexpensive towers versus one upgraded tower.
* Different weapon specializations.
* Different elements.
* Different elemental keystones.
* Concentrated upgrades versus distributed upgrades.

Wave benchmark

Simulate a complete wave against a predefined defense.

Used for evaluating wave difficulty and enemy compositions.

Full-game benchmark

Simulate an entire game session.

A configurable player policy or scripted build sequence must determine:

* Tower placement
* Tower purchases
* Tower upgrades
* Weapon specializations
* Element selection
* Elemental skill allocation
* Resource expenditure
* Targeting priorities

A full-game simulation must not assume unlimited resources or access to upgrades before their unlock requirements.

Stress benchmark

Evaluate extreme scenarios involving:

* Large enemy populations
* Multiple persistent elemental zones
* Chain reactions
* Simultaneous enemy deaths
* Multiple support enemies
* Overlapping Gravity effects
* Elite formations
* Late-game bosses

Used for identifying both balance and performance problems.

7. Simulation scenarios

Implement a reusable scenario definition.

A scenario should specify:

* Unique scenario identifier
* Scenario description
* Balancing configuration version
* Map
* Enemy path
* Tower configurations
* Tower placement
* Tower targeting priorities
* Tower upgrades
* Weapon specialization allocations
* Elemental skill allocations
* Initial resources
* Enemy archetypes
* Enemy modifiers
* Enemy composition
* Spawn schedule
* Wave sequence
* Random seed
* Player decision policy
* Simulation termination conditions

Conceptual TypeScript model:

interface BalanceScenario {
  id: string;
  description: string;
  balanceConfigId: string;
  mapId: string;
  seed: number;
  towers: TowerScenarioConfig[];
  waves: WaveScenarioConfig[];
  initialResources?: ResourceState;
  playerPolicyId?: string;
  termination: {
    maxSimulationTime?: number;
    maxWaves?: number;
    stopOnDefeat: boolean;
  };
}

The actual implementation must adapt to existing domain types.

Scenarios must support serialization and persistent storage.

8. Scenario generation

Provide generators for systematic comparisons.

8.1 Tower-versus-enemy matrix

Evaluate every base weapon against every enemy archetype.

Repeat the evaluation for representative:

* Weapon specializations
* Upgrade levels
* Elemental enhancements
* Elemental keystones

8.2 Element-versus-enemy matrix

Evaluate the eight elements against relevant enemy archetypes.

Include:

* Fire
* Frost
* Poison
* Corrosion
* Electricity
* Gravity
* Radiation
* Void

Evaluate both direct effectiveness and tactical contribution.

8.3 Keystone comparison

Evaluate all 24 elemental keystones against appropriate scenarios.

Compare:

* Intended tactical effectiveness
* Effectiveness against unrelated enemy types
* Additional combat power per skill point
* Interaction with existing weapon specializations
* Cross-tower synergy potential

8.4 Scenario variation

Vary relevant environmental parameters:

* Path length
* Path geometry
* Tower placement
* Enemy spacing
* Enemy density
* Enemy speed
* Spawn intervals
* Available tower positions
* Resource budget
* Random seed

A tower must not be considered balanced solely because it performs well on one map.

8.5 Combinatorial complexity

The number of possible builds will grow substantially.

Do not attempt exhaustive simulation of every possible skill point allocation by default.

Use:

* Representative builds
* Pairwise coverage
* Targeted edge cases
* Configurable sampling
* Seeded randomized builds
* Search-based identification of dominant configurations

Allow exhaustive evaluation for explicitly selected, sufficiently small configuration spaces.

9. Combat telemetry

Implement structured telemetry directly within the game simulation.

Telemetry must distinguish theoretical output from effective gameplay contribution.

9.1 Damage telemetry

Collect:

* Raw damage attempted
* Damage dealt to HP
* Damage dealt to shields
* Overkill damage
* Damage prevented by armor
* Damage prevented by resistance
* Direct weapon damage
* Damage-over-time damage
* Area damage
* Chain damage
* Triggered elemental damage
* Percentage-health damage
* Critical hit damage
* Damage lost due to missed attacks

9.2 Tower telemetry

Collect:

* Attacks performed
* Successful attacks
* Targets acquired
* Target switches
* Time spent attacking
* Time spent idle
* Time without valid targets
* Effective DPS
* Kills
* Threat eliminated
* Total resource investment
* Skill point investment
* Experience investment
* Damage per credit
* Threat eliminated per credit

9.3 Enemy telemetry

Collect:

* Enemies spawned
* Enemies destroyed
* Enemies escaped
* Remaining HP at escape
* Remaining shield at escape
* Time spent alive
* Distance traveled
* Time spent inside tower range
* Damage received
* Healing received
* Shield regeneration
* HP regeneration
* Applied status effects
* Spawned offspring
* Leak damage

9.4 Elemental telemetry

Collect:

* Elemental applications
* Buildup generated
* Status uptime
* Maximum accumulated stacks
* Threshold triggers
* Triggered explosions
* Status propagation
* Propagation depth
* Persistent zones created
* Persistent zone uptime
* Enemies affected by persistent zones
* Damage from persistent zones
* Freeze duration
* Movement reduction
* Gravity displacement
* Enemy grouping
* Armor removed
* Healing prevented
* Additional damage received through vulnerability

9.5 Economy telemetry

Collect:

* Initial resources
* Resources earned
* Resources spent
* Resources remaining
* Tower purchase expenditure
* Upgrade expenditure
* Specialization expenditure
* Elemental expenditure
* Experience earned
* Experience distribution
* Unlock timings

9.6 Performance telemetry

Collect:

* Simulation duration
* Wall-clock execution duration
* Simulation steps
* Average simulation step duration
* Maximum simulation step duration
* Peak active enemies
* Peak active projectiles
* Peak active statuses
* Peak active ground zones
* Peak event queue size
* Memory usage where measurable

Telemetry collection should support configurable detail levels to avoid excessive overhead during large simulation batches.

10. Measuring tower effectiveness

10.1 Theoretical DPS

For conventional discrete attacks:

Theoretical DPS = Damage per hit × Attacks per second

This metric is useful for basic comparisons but insufficient for actual balancing.

10.2 Effective damage

Measure actual HP and shield damage separately.

Do not count overkill as useful damage.

Example:

A Railgun deals 140 damage to an enemy with 10 remaining HP.

* Raw damage: 140
* Effective HP damage: 10
* Overkill: 130

Area damage must account for actual enemies affected and actual effective damage dealt.

10.3 Damage efficiency

Damage efficiency =
Effective damage / Raw damage attempted

Define the exact treatment of shields, healing and repeated damage consistently.

Report the underlying metrics rather than relying exclusively on this ratio.

10.4 Threat elimination

Enemy kills must be weighted by enemy threat.

Threat eliminated =
Sum of threat values of eliminated enemies

For waves containing offspring, avoid double-counting threat already included in the parent enemy.

Report:

* Total threat introduced
* Threat eliminated
* Threat escaped
* Threat remaining

Threat accounting must remain internally consistent.

10.5 Investment efficiency

Evaluate:

Threat efficiency =
Threat eliminated / Total resource investment

Also evaluate:

* Effective damage per credit
* Threat eliminated per skill point
* Additional effectiveness per upgrade
* Additional effectiveness per specialization
* Additional effectiveness per elemental investment

Do not merge these into one universal score unless the weighting is explicit and configurable.

10.6 Defense success

The primary outcome should be actual defense performance.

Relevant measures include:

* Wave cleared
* Enemies escaped
* Escaped threat
* Player lives lost
* Resources remaining
* Waves completed
* Final survival outcome

High damage output is not necessarily equivalent to successful defense.

11. Measuring support and crowd-control effectiveness

Support towers require counterfactual evaluation.

Run identical scenarios with controlled changes.

Example:

Scenario A:

* Cannon
* Missile
* Gravity tower

Scenario B:

* Cannon
* Missile
* Gravity tower with its elemental effects disabled

The difference in defensive performance estimates the marginal contribution of Gravity.

Scenario C:

* Cannon
* Missile
* Another tower at equivalent total investment

Comparing Scenario A with Scenario C evaluates the opportunity cost of selecting Gravity instead of additional direct damage.

Support both evaluation types.

11.1 Frost

Measure:

* Additional enemy engagement time
* Additional attacks performed by surrounding towers
* Enemy escapes prevented
* Freeze uptime
* Movement reduction effectiveness

11.2 Gravity

Measure:

* Additional enemies affected by area attacks
* Changes in enemy density
* Additional persistent-zone exposure
* Additional chain targets
* Enemy displacement
* Additional damage dealt by other towers
* Enemy escapes prevented

11.3 Corrosion

Measure:

* Armor removed
* Additional damage dealt by other towers
* Reduction in damage mitigation
* Effectiveness against armored formations

11.4 Radiation

Measure:

* Healing prevented
* Regeneration prevented
* Additional incoming damage
* Additional damage dealt by surrounding towers
* Effectiveness against support formations

11.5 Synergy contribution

Given an identical baseline defense B:

Interaction value =
Performance(B + A + C)
- Performance(B + A)
- Performance(B + C)
+ Performance(B)

A and C represent additional towers or elemental effects.

A positive interaction value indicates that the combined contribution exceeds the sum of their individual marginal contributions.

A negative value indicates interference, redundancy or diminishing returns.

Use consistent performance metrics and identical scenario conditions.

Evaluate synergy across multiple enemy compositions.

Do not assume individual support contributions are additive.

12. Enemy threat balancing

Enemy threat must account for more than maximum HP.

Relevant characteristics:

* HP
* Movement speed
* Armor
* Shields
* Regeneration
* Cloaking
* Healing abilities
* Protection auras
* Offspring production
* Resistance
* Enemy modifiers
* Formation density
* Enemy-to-enemy synergies

12.1 Initial reference threat values

Use the following values as provisional design references.

Enemy	HP multiplier	Speed multiplier	Threat
Swarm	0.1	1.2	0.1
Grunt	1.0	1.0	1.0
Runner	0.5	2.5	1.5
Juggernaut	8.0	0.4	10.0
Bulwark	2.5	0.6	5.0
Sentinel	1.5	0.8	4.0
Revenant	2.0	0.8	4.0
Phantom	1.0	1.3	2.5
Splitter	1.5	0.8	3.0
Carrier	3.0	0.7	5.0
Broodmother	4.0	0.5	8.0
Medic	0.8	1.0	3.0
Guardian	2.0	0.7	5.0

These are initial estimates, not validated production values.

Preserve existing implemented values until simulation results support a change.

12.2 Threat calibration

Calibrate threat values by evaluating enemies against a representative portfolio of defensive configurations.

Include:

* General-purpose defenses
* High-frequency weapons
* Area-damage defenses
* Heavy single-target weapons
* Anti-armor defenses
* Anti-shield defenses
* Crowd-control defenses
* Mixed-element defenses

Do not calibrate enemy threat exclusively against one reference tower.

12.3 Formation threat

Enemy formations may be more dangerous than the sum of their individual enemy threat values.

Examples:

* Juggernauts supported by Medics.
* Bulwarks protected by Guardians.
* Shielded enemies supported by healing.
* Dense formations with high offspring production.

Measure formation difficulty separately.

Support configurable formation-specific threat adjustments where simulation results justify them.

12.4 Spawned enemies

The potential offspring of a spawning enemy must be included in its threat budget.

Requirements:

* No fast offspring.
* No recursive spawning.
* Bounded offspring counts.
* No unexpected resource inflation through spawned enemies.
* No double-counting of threat.
* No direct enemy interference with towers.

13. Tower and enemy effectiveness targets

Use the existing design matrices as intended tactical profiles.

The simulation should verify these relationships rather than enforcing them through artificial damage bonuses.

Base weapon expectations

Tower	Swarm	Runner	Tank	Armor	Shield
Gunner	Strong	Strong	Weak	Weak	Effective
Cannon	Strong	Weak	Effective	Strong	Situational
Missile	Strong	Situational	Effective	Effective	Situational
Arc	Strong	Effective	Weak	Weak	Effective
Beam	Weak	Situational	Strong	Situational	Strong
Railgun	Weak	Situational	Strong	Strong	Situational
Plasma	Effective	Effective	Effective	Situational	Strong

Weapon specializations may deliberately alter these relationships.

Arc and Beam should be evaluated as distinct attack profiles even if they belong to the same existing base weapon family.

Elemental expectations

Element	Primary strengths
Fire	Burst damage, dense formations
Frost	Fast enemies, crowd control
Poison	Sustained damage, proliferation
Corrosion	Armored enemies
Electricity	Shields, clustered enemies
Gravity	Formation manipulation, area-damage synergy
Radiation	Healing suppression, damage amplification
Void	High-HP enemies and bosses

Suggested performance bands

Relative to the median performance of comparable-investment builds in an appropriate scenario:

Category	Relative effectiveness
Strong counter	130–180%
Generally effective	90–130%
Situational	65–90%
Natural weakness	30–65%
Potential balance concern	Above 200% in neutral scenarios

These bands are provisional diagnostic thresholds.

Do not automatically classify a powerful specialized build as overpowered because it performs exceptionally well in its intended scenario.

Avoid using ratios where the reference performance is zero or statistically insignificant.

14. Elemental balancing restrictions

Implement configurable limits for mechanics capable of runaway scaling.

14.1 Status propagation

Suggested starting values:

* Maximum secondary propagation depth: 3
* Inherited potency: 50–70% per generation
* Maximum affected targets per trigger
* Configurable per-enemy cooldowns

Prevent uncontrolled recursive chain reactions.

14.2 Persistent ground effects

Suggested starting values:

* Maximum effective overlapping damage zones: 2–3
* Maximum active zones per tower
* Maximum active zones globally
* Configurable duration and radius

Overlapping zones may still provide coverage without multiplying damage indefinitely.

14.3 Crowd control

Suggested starting values:

* Combined movement reduction cap: 70%
* Freeze duration: 0.5–1.5 seconds
* Freeze recovery window: 3–5 seconds

Gravity must have explicit limits for displacement frequency, distance and cumulative control.

Enemies must always retain the ability to progress eventually.

14.4 Offensive support

Suggested starting values:

* Maximum armor degradation: 80% of original armor
* Combined vulnerability cap: +50%
* Healing suppression cap: 80%

Evaluate how these effects interact with other multipliers.

14.5 Percentage-health damage

Void and comparable mechanics require:

* Absolute damage caps
* Configurable boss resistance
* Explicit maximum-health scaling rules
* Limits on repeated percentage-health triggers

Avoid complete elemental immunity.

All values above are starting hypotheses to be validated through simulation.

15. Wave progression

Maintain independent progression curves for:

* Enemy HP
* Enemy movement speed
* Armor
* Shields
* Enemy count
* Threat budget
* Spawn density
* Enemy archetype unlocks
* Elite frequency
* Enemy modifier complexity
* Support enemy frequency
* Boss strength
* Player resource income
* Tower upgrade availability
* Elemental progression

15.1 Avoid uncontrolled multiplicative scaling

If enemy HP increases and threat budget simultaneously increases, ensure that the combined effect is intentional.

Do not accidentally increase difficulty multiple times through equivalent scaling mechanisms.

The threat calculation must use the final effective enemy configuration for the current wave.

15.2 Progression rhythm

Support:

* Normal waves
* Mechanic introduction waves
* Pressure waves
* Recovery waves
* Mixed formation waves
* Elite waves
* Boss waves

Difficulty does not need to increase monotonically every wave.

Recovery waves should allow players to consolidate resources and adapt their builds.

15.3 Wave difficulty measurement

For each wave, evaluate:

* Percentage of threat eliminated
* Enemy escapes
* Player lives lost
* Defense investment
* Resource rewards
* Required defensive specialization
* Sensitivity to tower placement
* Sensitivity to targeting
* Sensitivity to elemental choices

Test waves against multiple plausible player builds.

Do not balance the entire game around a single optimized reference defense.

16. Resource economy balancing

Evaluate purchasing additional towers against upgrading existing towers.

Both strategies must remain viable.

16.1 Purchasing versus upgrading

Compare:

* Many inexpensive towers
* Few highly upgraded towers
* Mixed investment
* Early specialization
* Delayed specialization
* Elemental investment
* Additional base weapon purchases

Account for differences in:

* Coverage
* Damage output
* Enemy specialization
* Targeting
* Placement constraints
* Support interactions

16.2 Marginal upgrade efficiency

Measure the incremental value of each upgrade.

Marginal upgrade efficiency =
Additional combat contribution / Additional investment

Mechanical upgrades and keystones must be evaluated through representative simulations rather than exclusively through their statistical modifiers.

16.3 Resource progression

Evaluate:

* Resources earned per wave
* Expected available resources at progression milestones
* Earliest achievable weapon specialization
* Earliest achievable elemental enhancement
* Earliest achievable keystone
* Resource surplus
* Resource shortages
* Reward inflation
* Experience distribution

The elemental system must not make non-elemental towers automatically obsolete.

Do not scale enemy difficulty based on an assumption that all players select the same progression strategy.

17. Player policies

Full-game simulations require automated or scripted player decisions.

Implement representative policies such as:

Generalist

* Uses multiple weapon types.
* Distributes upgrades.
* Avoids extreme specialization.

Specialist

* Concentrates investment into a limited number of towers.
* Prioritizes weapon specialization and elemental keystones.

Swarm defense

* Prioritizes area damage and chain effects.

Heavy enemy defense

* Prioritizes single-target damage and armor penetration.

Crowd-control defense

* Uses Frost and Gravity to improve engagement time.

Synergy defense

* Combines complementary elemental effects.
* Prioritizes tower placement and interaction.

Economy-focused defense

* Conserves resources.
* Delays major upgrades where possible.

Reference scripted defense

* Uses a deterministic build sequence.
* Serves as a stable regression benchmark.

Player policies are analytical tools, not necessarily intelligent game-playing agents.

Start with deterministic scripted policies before implementing more advanced build optimization.

18. Balance problem detection

Automatically identify candidates for balance review.

18.1 Potentially overpowered configurations

Flag configurations that:

* Dominate unrelated enemy archetypes.
* Consistently outperform comparable investment across most scenarios.
* Remove meaningful weaknesses from a tower.
* Produce uncontrolled multiplicative synergy.
* Enable permanent enemy immobilization.
* Generate excessive resource rewards.
* Trivialize boss encounters.
* Trigger excessive persistent damage.
* Produce disproportionate power from inexpensive skill nodes.

18.2 Potentially underpowered configurations

Flag configurations that:

* Underperform in their intended tactical role.
* Are consistently inferior to alternatives at equal investment.
* Provide negligible benefits relative to their cost.
* Have mechanics that rarely trigger.
* Depend on unrealistic enemy formations.
* Become ineffective during normal progression.
* Offer skill branches that are strictly dominated by other branches.

18.3 Interpretation

Balance findings must include:

* Affected configuration
* Relevant scenario
* Baseline comparison
* Observed metrics
* Configuration version
* Random seed
* Severity
* Reproduction instructions

Do not automatically modify production balancing parameters based on detected anomalies.

Findings are recommendations for developer review.

19. Statistical evaluation

Where randomness affects gameplay, run multiple deterministic seeds.

Report:

* Mean performance
* Median performance
* Minimum and maximum
* Standard deviation
* Relevant percentiles
* Sample size
* Confidence intervals where appropriate

Use paired seeds when comparing configurations.

Do not classify small performance differences as meaningful without considering variability.

For deterministic scenarios, a single execution may be sufficient for functional validation.

Simulation sample sizes must be configurable.

20. Developer interface

Provide a CLI or equivalent developer-accessible execution interface before implementing a visual dashboard.

Illustrative commands:

balance simulate --scenario grunt-vs-gunner
balance compare --group base-weapons
balance matrix --type tower-enemy
balance matrix --type element-enemy
balance evaluate --group elemental-keystones
balance synergy --scenario gravity-poison-fire
balance progression --policy generalist
balance stress --scenario late-game-swarm
balance compare-configs --baseline v1 --candidate v2
balance report --format json
balance report --format html

Adapt commands to the existing toolchain.

Required capabilities:

* Execute individual scenarios.
* Execute scenario groups.
* Filter by tower or element.
* Filter by enemy archetype.
* Select balancing configurations.
* Select random seeds.
* Configure sample sizes.
* Compare historical results.
* Export telemetry.
* Generate reports.

Support non-interactive execution for automated development agents and CI pipelines.

21. Balance reports

Generate both machine-readable and human-readable reports.

21.1 Machine-readable output

Support JSON and CSV where appropriate.

Include:

* Scenario definitions
* Configuration version
* Simulation metadata
* Combat metrics
* Tower metrics
* Enemy metrics
* Elemental metrics
* Economy metrics
* Performance metrics
* Comparative results
* Detected anomalies

Use versioned report schemas.

21.2 Human-readable output

Reports should include:

* Tower-versus-enemy effectiveness matrices
* Element-versus-enemy effectiveness matrices
* Weapon specialization comparisons
* Elemental keystone comparisons
* Equal-investment comparisons
* Support effectiveness
* Cross-tower synergy analysis
* Wave difficulty curves
* Resource progression
* Balance anomalies
* Performance bottlenecks
* Changes relative to previous configurations

Reports must distinguish actual simulation results from design targets and hypothetical values.

22. Balance Lab dashboard

After the simulation framework is operational, implement an optional developer-only dashboard.

The dashboard should provide:

Configuration editor

* Tower attributes
* Enemy attributes
* Elemental parameters
* Skill point costs
* Wave parameters
* Economy parameters

Scenario editor

* Select map.
* Place towers.
* Select weapon specializations.
* Select elemental enhancements.
* Allocate elemental skill points.
* Configure enemy formations.
* Configure spawn timing.
* Configure available resources.

Simulation controls

* Execute scenario.
* Execute scenario repeatedly.
* Compare configurations.
* Select seeds.
* Configure simulation speed and sample count.

Visualization

* Effectiveness heatmaps
* Damage breakdowns
* Enemy survival curves
* Wave difficulty charts
* Resource progression charts
* Tower investment comparisons
* Elemental synergy comparisons
* Performance metrics

Findings

* Potentially overpowered builds
* Potentially underpowered builds
* Dominant skill tree branches
* Broken intended counter relationships
* Excessive synergies
* Difficulty spikes
* Economy problems

The dashboard must use the same headless simulation and reporting infrastructure as the CLI.

Do not implement separate balancing logic in the dashboard.

23. Automated regression testing

Create stable representative scenarios and store their baseline results.

Regression tests should cover:

Base combat

* Direct damage
* Attack frequency
* Target selection
* Projectile resolution
* Armor mitigation
* Shield absorption
* Shield regeneration
* Enemy movement

Weapon specialization

* Existing specialization behavior
* Mechanical effects
* Skill modifiers
* Weapon synergies

Elemental mechanics

* Buildup
* Status stacking
* Status duration
* On-death effects
* Threshold explosions
* Propagation
* Persistent zones
* Gravity attraction
* Armor degradation
* Healing suppression
* Percentage-health damage

Enemy mechanics

* Healing
* Protection auras
* Cloaking
* Spawning
* Elite modifiers
* Boss phases

Balance regression

* Expected natural counters
* Equivalent investment comparisons
* Significant changes in effectiveness
* Dominant configurations
* Unexpected weakness
* Wave difficulty discontinuities
* Resource inflation

Performance regression

* Large swarm waves
* Persistent zone overlap
* Chain reaction processing
* Simultaneous deaths
* Large numbers of active statuses
* Multiple Gravity fields
* Long-running full-game simulations

Functional invariants should fail tests immediately when violated.

Balance regressions should use configurable tolerance ranges and may produce warnings rather than failures.

Intentional balancing changes must support explicit baseline updates.

24. Performance requirements

The balancing framework must support large simulation batches efficiently.

Consider:

* Headless execution
* Parallel independent scenarios
* Deterministic simulation steps
* Efficient spatial indexing
* Bounded event queues
* Configurable telemetry detail
* Streaming result aggregation
* Avoiding unnecessary per-frame allocations
* Efficient serialization
* Result caching

Cache results based on:

* Game engine version
* Balancing configuration hash
* Scenario definition hash
* Random seed
* Relevant simulation settings

Changing combat algorithms must invalidate affected cached results.

Parallel execution must not compromise simulation determinism.

25. Implementation roadmap

Phase 0 — Architecture analysis

Inspect the existing game architecture.

Identify:

* Reusable simulation infrastructure
* Existing configuration
* Combat integration points
* Telemetry integration points
* Missing abstractions
* Potential determinism problems

Document the proposed integration approach before substantial changes.

Phase 1 — Balancing configuration

Implement:

* Centralized balancing parameters
* Configuration validation
* Configuration versioning
* Configuration serialization
* Reference entity definitions

Preserve existing gameplay values initially.

Phase 2 — Headless simulation

Implement:

* Rendering-independent execution
* Deterministic scenario execution
* Seeded randomness
* Scenario definitions
* Simulation termination
* CLI execution

Validate equivalence between normal gameplay and headless simulation.

Phase 3 — Combat telemetry

Implement:

* Damage attribution
* Tower metrics
* Enemy metrics
* Elemental metrics
* Economy metrics
* Performance metrics

Provide structured simulation results.

Phase 4 — Comparative benchmarks

Implement:

* Tower-versus-enemy comparisons
* Equal-investment comparisons
* Weapon specialization comparisons
* Elemental comparisons
* Keystone comparisons
* Representative scenario generation

Generate initial effectiveness matrices.

Phase 5 — Support and synergy analysis

Implement:

* Counterfactual simulation
* Support contribution measurement
* Gravity effectiveness measurement
* Crowd-control effectiveness measurement
* Cross-tower interaction analysis
* Dominant synergy detection

Phase 6 — Progression and economy

Implement:

* Full-wave simulations
* Full-game simulations
* Scripted player policies
* Threat calibration
* Wave difficulty evaluation
* Resource progression evaluation
* Purchase-versus-upgrade comparisons

Phase 7 — Reporting and regression

Implement:

* Machine-readable reports
* Human-readable reports
* Configuration comparisons
* Balance anomaly detection
* Stable regression scenarios
* CI integration
* Performance benchmarks

Phase 8 — Optional Balance Lab dashboard

Implement a developer-facing visual interface using the existing simulation infrastructure.

This phase is lower priority than automated simulation and reporting.

26. Required deliverables

The implementation agent must deliver:

1. Balancing configuration infrastructure.
2. Headless execution of the actual game engine.
3. Deterministic simulation scenarios.
4. Structured combat telemetry.
5. Tower-versus-enemy effectiveness matrices.
6. Elemental effectiveness comparisons.
7. Equal-investment benchmarks.
8. Counterfactual support evaluation.
9. Cross-tower synergy evaluation.
10. Wave difficulty evaluation.
11. Resource economy evaluation.
12. CLI or equivalent programmatic interface.
13. Machine-readable simulation results.
14. Human-readable balance reports.
15. Automated regression tests.
16. Documentation for creating and executing scenarios.

The visual dashboard is optional and should be implemented only after the underlying framework is functional.

27. Acceptance criteria

The implementation is complete when:

* Gameplay balancing parameters can be adjusted without modifying combat algorithms.
* The headless simulator uses the actual game engine.
* Identical scenarios, configurations and seeds produce reproducible outcomes.
* Normal gameplay and headless gameplay produce equivalent combat outcomes.
* Every implemented weapon can be evaluated against every enemy archetype.
* Existing weapon specializations can be compared.
* Elemental skill trees and keystones can be evaluated.
* Support towers can be evaluated by their indirect combat contribution.
* Cross-tower synergies can be measured.
* Towers can be compared at equivalent investment.
* Enemy threat estimates can be calibrated.
* Wave difficulty can be evaluated before manual playtesting.
* Full-game progression and resource economy can be simulated.
* Balance problems can be reproduced from generated reports.
* Configuration changes can be compared against previous versions.
* Balance regression tests can be executed automatically.
* Large swarm scenarios remain computationally manageable.
* Existing gameplay systems remain intact.

28. Explicit non-goals

Do not:

* Rewrite the existing combat engine unnecessarily.
* Introduce hardcoded enemy-specific damage multipliers solely to enforce intended counters.
* Automatically change production balancing values.
* Balance every tower exclusively through theoretical DPS.
* Make all towers equally effective against all enemy types.
* Eliminate meaningful tactical weaknesses.
* Make elemental enhancements mandatory for viable builds.
* Introduce adaptive difficulty that secretly punishes successful player builds.
* Introduce enemies that directly disrupt towers.
* Introduce unlimited elemental reactions or permanent crowd control.
* Build a visual dashboard before the underlying simulation framework works.
* Treat automated simulation as a complete replacement for actual playtesting.

29. Final guiding principles

The balancing framework should support the following gameplay philosophy:

* Individual towers have recognizable tactical identities.
* Every specialization involves meaningful trade-offs.
* Enemy archetypes challenge different defensive configurations.
* Elements create mechanically distinct roles.
* Powerful synergies are desirable.
* Universally dominant builds are undesirable.
* Difficulty progresses through both numerical scaling and mechanical complexity.
* Players are rewarded for constructing complementary defenses.
* Balancing decisions are reproducible and measurable.

The objective is not to eliminate powerful builds. The objective is to ensure that powerful builds have meaningful costs, requirements and limitations.

Automated simulation provides the evidence. Human review and playtesting determine the final balance.

Recommended implementation priorities

P0

Balancing configuration

Make gameplay parameters adjustable and versionable.

P0

Headless game engine

Run actual combat without rendering or real-time waiting.

P0

Combat telemetry

Measure effective damage, kills, threat, control and investment.

P1

Automated benchmarks

Compare towers, enemies, specializations and elements.

P1

Support and synergy analysis

Measure indirect combat contribution through counterfactual simulations.

P2

Progression and economy

Simulate entire games using representative player strategies.

P2

Regression testing and reports

Detect balance problems after gameplay changes.

P3

Balance Lab dashboard

Provide a visual developer interface for experimentation.

The most important architectural decision is using the actual game engine for simulations. A separate mathematical approximation would become increasingly inaccurate once weapon specializations, enemy abilities, elemental propagation, persistent ground effects and Gravity interact.

I have deliberately left the final numerical balancing values open. The proposed thresholds are initial hypotheses; the agent should preserve your existing gameplay values until simulation results justify changing them.

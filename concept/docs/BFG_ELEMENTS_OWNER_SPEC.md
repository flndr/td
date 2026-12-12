# BFG: elemental enhancement and specialization (the owner's specification)

The owner's text of 2026-12-12, kept word for word. It is the source for the element system (`next/ELEMENTS_BUILD.md`
says how it is built). What the owner asked for with it:

> Okay, next use an agent swarm to implement the elemental concept. You can also draw artifact designs before implementing it.

---

BFG – Elemental Enhancement & Specialization System

1. Objective

Extend the existing tower progression system with an independent elemental enhancement layer.

Elements must introduce new combat mechanics, tactical roles and synergies between towers rather than simply providing additional damage or statistical bonuses.

Each element has its own skill tree, allowing players to specialize its behavior.

The existing base weapons, weapon specializations and weapon synergy mechanics are already implemented and must remain intact.

Design principle: Specialize the individual tower, diversify the battlefield.

2. Tower progression architecture

A fully developed tower consists of three customization layers:

1. Base weapon: Determines the fundamental attack mechanics.
2. Weapon specialization: Determines weapon behavior, attributes and existing weapon synergies.
3. Elemental enhancement: Introduces elemental effects and an independent elemental skill tree.

Example:

Cannon
 └── Existing weapon specialization
      └── Gravity enhancement
           ├── Attraction branch
           ├── Compression branch
           └── Displacement branch

Mandatory rules

* A tower can equip a maximum of one element.
* Elemental enhancement is optional.
* Elemental enhancement becomes available after weapon specialization.
* Every element must be compatible with every base weapon and existing weapon specialization.
* Each element has an independent skill tree.
* Players may invest in multiple branches of their chosen elemental tree.
* Skill point limitations should encourage specialization.
* Elemental enhancements must not replace or restructure existing weapon specializations.
* Different elements interact primarily through synergies between separate towers.
* Towers without elemental enhancements remain viable.

The exact unlock requirements and skill point economy must be integrated with the game’s existing progression system.

3. Available elements

The system contains eight elements.

Element	Primary effect	Tactical role
Fire	Heat and burning	Burst damage, explosions
Frost	Chill and freezing	Movement control
Poison	Stacking toxicity	Sustained damage, proliferation
Corrosion	Armor degradation	Anti-armor, offensive support
Electricity	Electrical charge	Anti-shield, chain damage
Gravity	Gravitational pressure	Enemy positioning and grouping
Radiation	Contamination	Vulnerability, healing suppression
Void	Health decay	Heavy enemy and boss elimination

Each element must have a recognizable visual identity and a mechanically distinct purpose.

4. Elemental skill tree structure

Each elemental skill tree should contain approximately 15–20 nodes, organized into three major specialization branches.

A tree consists of:

* Root node unlocking the fundamental elemental effect.
* Attribute nodes improving numerical characteristics.
* Mechanical nodes introducing new behavior.
* Advanced nodes improving unlocked mechanics.
* Keystone nodes unlocking powerful, build-defining abilities.

Example structure:

                 Element Unlock
                       |
        +--------------+--------------+
        |              |              |
     Branch A       Branch B       Branch C
        |              |              |
     Attribute      Attribute      Attribute
        |              |              |
     Mechanic       Mechanic       Mechanic
        |              |              |
     Enhancement    Enhancement    Enhancement
        |              |              |
     Keystone       Keystone       Keystone

Attribute nodes may improve:

* Elemental damage
* Application strength
* Buildup rate
* Effect duration
* Maximum stacks
* Effect radius
* Trigger frequency
* Propagation efficiency
* Persistent area duration
* Specialized elemental attributes

Players should be able to combine branches. However, reaching all three keystones should not normally be possible within the available skill point budget.

Mechanical upgrades must be more significant than ordinary attribute upgrades.

5. Fire elemental tree

Base effect

Attacks apply heat buildup. Sufficient heat causes burning damage over time.

Fire emphasizes burst damage, explosions and aggressive damage propagation.

Branch A — Combustion

Focus: Accumulated heat converted into explosive damage.

Progression:

1. Thermal Potency — Increases heat application.
2. Critical Temperature — Unlocks explosive reactions at a heat threshold.
3. Volatile Heat — Increases explosion damage.
4. Blast Expansion — Increases explosion radius.
5. Chain Combustion — Explosions apply heat to nearby enemies and may cause further detonations.

Keystone: Chain Combustion

Enemies reaching critical heat explode, damaging surrounding enemies and transferring a portion of their accumulated heat.

Explosion triggers consume accumulated heat and are subject to cooldown and chain limits.

Branch B — Scorched Earth

Focus: Persistent burning areas.

Progression:

1. Persistent Flame — Increases burning duration.
2. Burning Residue — Burning enemies leave fire on the ground when killed.
3. Expanding Flames — Increases ground-fire radius.
4. Sustained Inferno — Increases ground-fire duration and damage.
5. Scorched Earth — Creates powerful persistent burning zones.

Keystone: Scorched Earth

Burning enemies leave persistent fire zones on death. Passing enemies receive damage and heat buildup.

Branch C — Wildfire

Focus: Spreading burning effects.

Progression:

1. Flame Intensity — Increases burning damage.
2. Flame Transmission — Burning spreads to nearby enemies under defined conditions.
3. Death Ignition — Burning enemies transfer heat when killed.
4. Expanding Wildfire — Increases propagation radius and efficiency.
5. Firestorm — Enables bounded successive propagation.

Keystone: Firestorm

Burning effects propagate through dense enemy formations, creating cascading damage.

Natural counters

Juggernauts, Swarms, Splitters, Carriers and dense enemy formations.

6. Frost elemental tree

Base effect

Attacks apply chill buildup, reducing enemy movement speed. Sufficient buildup temporarily freezes enemies.

Frost emphasizes battlefield control and increasing the engagement time available to other towers.

Branch A — Shatter

Focus: Turning frozen enemies into sources of burst damage.

Progression:

1. Brittle Ice — Frozen enemies receive additional impact damage.
2. Ice Fracture — Increases vulnerability while frozen.
3. Death Shatter — Frozen enemies release damaging fragments on death.
4. Fragment Expansion — Increases shatter radius and damage.
5. Crystalline Rupture — Ice fragments apply chill to nearby enemies.

Keystone: Crystalline Rupture

Frozen enemies shatter when destroyed, damaging and chilling surrounding enemies.

Branch B — Permafrost

Focus: Persistent frozen ground.

Progression:

1. Persistent Chill — Increases chill duration.
2. Frozen Residue — Chilled enemies leave frozen ground on death.
3. Frost Coverage — Increases frozen area radius.
4. Glacial Persistence — Increases frozen area duration.
5. Permafrost — Persistent frozen areas continuously apply chill.

Keystone: Permafrost

Enemy deaths create persistent frozen zones that slow incoming enemies and accumulate chill.

Branch C — Deep Freeze

Focus: Maximum movement control.

Progression:

1. Cooling Efficiency — Increases chill application.
2. Deep Chill — Improves slowing effectiveness.
3. Cryogenic Threshold — Reduces the buildup required to freeze enemies.
4. Frozen Duration — Extends freezing duration.
5. Absolute Zero — Freezing an enemy triggers a frost nova.

Keystone: Absolute Zero

Reaching the freeze threshold releases a localized frost nova that applies chill to nearby enemies.

Freeze immunity windows or diminishing returns must prevent permanent immobilization.

Natural counters

Runners, Swarms and fast-moving elite enemies.

7. Poison elemental tree

Base effect

Attacks apply stacking toxicity, dealing sustained damage over time.

Poison rewards accumulated exposure and damage propagation.

Branch A — Infection

Focus: Spreading poison through enemy deaths.

Progression:

1. Infectious Toxicity — Increases poison application.
2. Death Transmission — Poison spreads when an infected enemy dies.
3. Transmission Radius — Increases spread radius.
4. Potent Infection — Increases inherited toxicity.
5. Pandemic — Enables successive poison propagation.

Keystone: Pandemic

When a poisoned enemy dies, a portion of its accumulated toxicity spreads to nearby enemies. These enemies can subsequently spread poison upon their own deaths.

Propagation must be bounded by configurable generation limits and potency attenuation.

Branch B — Toxic Rupture

Focus: Accumulating toxicity until enemies explode.

Progression:

1. Toxic Potency — Increases poison damage.
2. Toxic Capacity — Increases maximum toxicity stacks.
3. Chemical Instability — Unlocks detonations at a toxicity threshold.
4. Rupture Damage — Increases explosion damage and radius.
5. Toxic Rupture — Converts accumulated toxicity into an area explosion.

Keystone: Toxic Rupture

Reaching a defined toxicity threshold causes an explosion that damages surrounding enemies and consumes a portion of the accumulated toxicity.

Branch C — Toxic Wasteland

Focus: Creating persistent poison pools.

Progression:

1. Toxic Persistence — Increases poison duration.
2. Death Residue — Poisoned enemies leave toxic pools when killed.
3. Pool Expansion — Increases pool radius.
4. Persistent Contamination — Increases pool duration.
5. Toxic Wasteland — Pools damage and infect passing enemies.

Keystone: Toxic Wasteland

Poisoned enemies create persistent toxic pools on death. Pools continuously damage passing enemies and apply additional toxicity.

Overlapping pools must have capped damage stacking.

Natural counters

Juggernauts, Broodmothers, Carriers and dense enemy formations.

8. Corrosion elemental tree

Base effect

Attacks progressively degrade enemy armor.

Corrosion primarily improves the effectiveness of other towers attacking the same enemies.

Branch A — Armor Dissolution

Focus: Maximum armor degradation.

Progression:

1. Corrosive Potency — Increases armor degradation.
2. Material Penetration — Increases maximum degradation.
3. Persistent Erosion — Extends degradation duration.
4. Exposed Structure — Heavily corroded enemies receive increased damage.
5. Armor Dissolution — Maximum corrosion exposes structural weaknesses.

Keystone: Armor Dissolution

Enemies reaching maximum corrosion receive additional damage from incoming attacks, subject to a vulnerability cap.

Branch B — Acid Pools

Focus: Persistent armor-degrading ground effects.

Progression:

1. Acid Potency — Increases corrosive effectiveness.
2. Corrosive Residue — Dead affected enemies leave acid pools.
3. Pool Expansion — Increases acid pool radius.
4. Persistent Acid — Increases pool duration.
5. Acid Wasteland — Acid pools continuously damage and degrade armor.

Keystone: Acid Wasteland

Corroded enemies leave persistent acid pools that weaken passing enemies before they reach subsequent towers.

Branch C — Structural Failure

Focus: Converting corrosion into destructive area damage.

Progression:

1. Structural Weakness — Increases corrosion buildup.
2. Material Fatigue — Adds structural damage accumulation.
3. Critical Degradation — Unlocks rupture at a threshold.
4. Fragmentation — Increases rupture damage and radius.
5. Structural Collapse — Triggers a powerful corrosive explosion.

Keystone: Structural Collapse

Enemies reaching critical structural degradation rupture, damaging nearby enemies and applying corrosion to them.

Natural counters

Bulwarks, armored elites, Guardians and armored bosses.

9. Electricity elemental tree

Base effect

Attacks accumulate electrical charge and deal increased damage to energy shields.

Electricity emphasizes rapid energy propagation and shield elimination.

Branch A — Chain Reaction

Focus: Propagating electricity across multiple enemies.

Progression:

1. Conductivity — Increases charge application.
2. Electrical Transmission — Charge can transfer to nearby enemies.
3. Extended Conductivity — Increases transmission range.
4. Death Discharge — Charged enemies release electricity on death.
5. Supercharge — Enables cascading electrical discharges.

Keystone: Supercharge

Electrical discharges propagate between nearby enemies, creating bounded chains of damage and charge buildup.

Branch B — Overload

Focus: Charge accumulation and detonations.

Progression:

1. Charge Capacity — Increases electrical charge storage.
2. Critical Voltage — Unlocks detonations at maximum charge.
3. Shield Overload — Increases effectiveness against shields.
4. Discharge Expansion — Increases detonation radius and damage.
5. Critical Overload — Triggers electrical explosions and shield-collapse bursts.

Keystone: Critical Overload

Enemies reaching maximum charge release a powerful electrical explosion. Shield destruction may trigger a secondary discharge, subject to cooldown.

Branch C — Static Field

Focus: Persistent electrical zones.

Progression:

1. Residual Charge — Increases charge persistence.
2. Ground Discharge — Charged enemies leave electrical fields on death.
3. Field Expansion — Increases field radius.
4. Persistent Voltage — Increases field duration.
5. Lightning Field — Electrical zones release periodic lightning pulses.

Keystone: Lightning Field

Dead charged enemies create persistent electrical fields that damage and charge passing enemies.

Natural counters

Sentinels, shielded elites, Swarms and tightly grouped enemies.

10. Gravity elemental tree

Base effect

Attacks apply gravitational pressure, reducing enemy movement speed.

Gravity is primarily a battlefield manipulation element. Its purpose is to control enemy positioning, compress formations and increase the effectiveness of area-damage towers.

Branch A — Attraction

Focus: Pulling enemies together.

Progression:

1. Gravitational Force — Increases gravity application.
2. Attraction Pulse — Attacks or buildup thresholds trigger a localized pull.
3. Attraction Radius — Increases the radius of gravitational attraction.
4. Sustained Attraction — Extends the duration of attraction effects.
5. Singularity — Creates persistent gravitational attraction fields.

Keystone: Singularity

Creates a gravitational anchor that continuously pulls nearby enemies toward its center.

The anchor may be located at a projectile impact, an affected enemy or an existing persistent weapon area, depending on the weapon’s delivery profile.

Example:

A Gravity Cannon fires a shell into an enemy formation. The impact creates a gravitational field that pulls surrounding enemies into a tight group.

Other towers can exploit the increased enemy density with explosions, chain damage and persistent elemental zones.

Branch B — Compression

Focus: Converting gravitational pressure into destructive implosions.

Progression:

1. Gravitational Pressure — Increases pressure buildup.
2. Compression — Compressed enemies accumulate additional pressure.
3. Critical Mass — Unlocks implosion at a pressure threshold.
4. Implosion Expansion — Increases implosion damage and radius.
5. Gravitational Collapse — Releases destructive gravitational energy.

Keystone: Gravitational Collapse

Enemies reaching maximum gravitational pressure implode, damaging nearby enemies and generating an additional attraction pulse.

Branch C — Displacement

Focus: Persistent movement control.

Progression:

1. Gravitational Resistance — Improves movement reduction.
2. Reverse Pull — Allows limited backward displacement along the path.
3. Displacement Strength — Increases permitted displacement.
4. Persistent Well — Extends gravitational control duration.
5. Temporal Well — Creates persistent areas of severe movement reduction.

Keystone: Temporal Well

Creates a persistent gravitational field that slows enemies and periodically pulls them backward or toward a valid gravitational anchor.

Gravity movement rules

Gravity requires particular attention to enemy pathfinding.

* Enemies must never be displaced ahead of their existing path progress.
* Enemies must not leave the valid traversable path.
* Gravity must not allow enemies to skip path segments.
* Gravity must not move enemies through walls or obstacles.
* Pull strength must respect enemy displacement resistance.
* Heavy enemies may have greater displacement resistance.
* Overlapping gravitational fields must have capped effectiveness.
* Permanent immobilization must be prevented.
* Enemies must resume normal path traversal after the effect expires.

For an engine using path-progress-based movement, implement attraction through controlled movement along valid path segments, optionally combined with visual lateral offsets.

The visual presentation should communicate actual attraction rather than merely showing a movement-speed debuff.

Natural counters

Runners, Swarms, mixed formations and spawning enemies.

Gravity also acts as a force multiplier for almost every area-damage tower.

11. Radiation elemental tree

Base effect

Attacks contaminate enemies, increasing damage received and reducing healing and regeneration.

Radiation primarily serves as an offensive support element.

Branch A — Contagion

Focus: Spreading vulnerability.

Progression:

1. Radiation Exposure — Increases contamination buildup.
2. Contamination Transfer — Contamination spreads to nearby enemies.
3. Death Contamination — Affected enemies spread radiation on death.
4. Exposure Radius — Increases propagation radius and potency.
5. Contagion — Enables bounded successive contamination.

Keystone: Contagion

Contaminated enemies spread radiation throughout nearby enemy formations, increasing their vulnerability to all attacking towers.

Branch B — Critical Mass

Focus: Radioactive detonations.

Progression:

1. Radiation Intensity — Increases contamination potency.
2. Exposure Capacity — Increases maximum contamination.
3. Critical Exposure — Unlocks radiation explosions.
4. Radioactive Burst — Increases explosion radius and damage.
5. Critical Mass — Triggers a powerful radioactive explosion.

Keystone: Critical Mass

Enemies reaching critical contamination detonate, damaging and contaminating surrounding enemies.

Branch C — Fallout

Focus: Persistent radioactive areas.

Progression:

1. Persistent Radiation — Increases contamination duration.
2. Radioactive Residue — Dead contaminated enemies leave radiation zones.
3. Fallout Expansion — Increases zone radius.
4. Persistent Fallout — Increases zone duration.
5. Nuclear Fallout — Creates powerful persistent contamination zones.

Keystone: Nuclear Fallout

Dead contaminated enemies leave radioactive zones that increase damage received by passing enemies and reduce their healing and regeneration.

Natural counters

Medics, Revenants, Guardians and regenerating elite enemies.

12. Void elemental tree

Base effect

Attacks apply decay, dealing damage partially based on enemy maximum HP.

Void primarily specializes in eliminating extremely durable enemies.

Branch A — Consumption

Focus: Sustained health decay.

Progression:

1. Decay Potency — Increases decay damage.
2. Persistent Decay — Increases decay duration.
3. Accelerated Consumption — Sustained exposure increases decay potency.
4. Deep Consumption — Increases the capped maximum-HP damage component.
5. Oblivion — Repeated exposure triggers additional decay damage.

Keystone: Oblivion

Sustained exposure progressively consumes enemy health, with additional damage at defined buildup thresholds.

Branch B — Collapse

Focus: Destructive void implosions.

Progression:

1. Void Accumulation — Increases decay buildup.
2. Destabilization — Adds instability to affected enemies.
3. Critical Instability — Unlocks implosions.
4. Collapse Expansion — Increases implosion damage and radius.
5. Void Collapse — Releases accumulated decay into surrounding enemies.

Keystone: Void Collapse

Enemies reaching critical instability implode, damaging nearby enemies and applying decay.

Branch C — Rift

Focus: Persistent decay zones.

Progression:

1. Void Persistence — Increases decay duration.
2. Death Rift — Affected enemies leave void rifts on death.
3. Rift Expansion — Increases rift radius.
4. Rift Stability — Increases rift duration.
5. Endless Rift — Creates powerful persistent decay zones.

Keystone: Endless Rift

Enemies dying while affected by decay leave persistent void rifts that damage and apply decay to passing enemies.

Special balancing rules

* Maximum-HP-based damage must have configurable absolute damage caps.
* Bosses must have appropriate resistance to percentage-based damage.
* Increasing enemy maximum HP must not result in unlimited elemental damage scaling.
* Void should remain specialized against heavy enemies rather than becoming the optimal element against everything.

Natural counters

Juggernauts, Broodmothers, high-HP elites and bosses.

13. Elemental specialization overview

Element	Branch A	Branch B	Branch C
Fire	Chain Combustion	Scorched Earth	Firestorm
Frost	Crystalline Rupture	Permafrost	Absolute Zero
Poison	Pandemic	Toxic Rupture	Toxic Wasteland
Corrosion	Armor Dissolution	Acid Wasteland	Structural Collapse
Electricity	Supercharge	Critical Overload	Lightning Field
Gravity	Singularity	Gravitational Collapse	Temporal Well
Radiation	Contagion	Critical Mass	Nuclear Fallout
Void	Oblivion	Void Collapse	Endless Rift

The initial concept provides 24 major elemental specialization paths and approximately 128 skill nodes, assuming one root node and five nodes per branch.

Additional attribute nodes and cross-branch connections may be introduced during balancing.

14. Elemental delivery through existing weapons

Elemental effects must inherit the actual attack characteristics of the tower’s current weapon configuration.

Do not implement every weapon-element combination independently.

Instead, define reusable elemental application profiles based on existing weapon mechanics.

Weapon	Default application profile
Gunner	Small application per hit, high application frequency
Cannon	Large application at impact, distributed across affected enemies
Missile	Elemental payload delivered at impact
Arc	Elemental application across chained targets
Beam	Continuous time-based application
Railgun	High application per hit, including penetrated enemies where applicable
Plasma	Energy-based application, including persistent areas where applicable

Existing specializations may modify these delivery profiles.

Gravity delivery examples

Gravity Gunner

Repeated hits accumulate gravitational pressure. Reaching a threshold triggers an attraction pulse around the affected enemy.

Gravity Cannon

Shell impacts create localized gravitational attraction effects.

Gravity Missile

Missile impacts create gravity wells at their impact locations.

Gravity Arc

Chained enemies accumulate gravitational pressure. Attraction effects compress groups of affected enemies.

Gravity Beam

Sustained focus transforms the targeted enemy into a temporary gravitational anchor.

Gravity Railgun

Enemies hit by penetrating shots may become temporary gravitational anchors along the firing trajectory.

Gravity Plasma

Persistent plasma areas, where supported by the existing specialization, can become gravitational fields.

Poison delivery examples

* Gatling weapons rapidly accumulate toxicity through repeated hits.
* Cannons apply toxicity across their explosion radius.
* Missiles deliver poison to enemies within their impact area.
* Arc weapons distribute toxicity across chained targets.
* Beam weapons accumulate toxicity through sustained exposure.
* Railguns apply concentrated toxicity to struck enemies.
* Persistent plasma areas continuously apply toxicity.

The same elemental skill tree remains available regardless of weapon selection.

The weapon determines delivery. The element determines the resulting status and effects.

15. Elemental application and buildup

Elemental application must be balanced independently of raw attack frequency.

A Gatling weapon must not apply disproportionately powerful elemental effects merely because it fires more frequently than a Cannon.

Use configurable elemental application coefficients.

Example:

Weapon	Attacks/sec	Buildup/attack	Buildup/sec
Gatling	10	5	50
Gunner	4	12	48
Cannon	1	50	50
Missile	0.5	100	50
Railgun	0.5	100	50
Beam	Continuous	Time-based	50

These figures are illustrative and must not override existing weapon balancing.

The application resolver must consider:

* Attack frequency
* Projectile behavior
* Number of affected enemies
* Area damage
* Chain targets
* Piercing
* Continuous attacks
* Persistent weapon areas
* Existing weapon specialization modifiers
* Elemental skill tree attributes

Area, chain and piercing weapons require explicit per-target application rules so that their total elemental output remains balanced.

Not every element needs to use the same buildup model. For example, an attraction pulse may use a cooldown-based impact trigger, while poison primarily uses stacking damage.

16. Cross-tower elemental synergies

Different elements must be able to coexist on the same enemy.

A single enemy may simultaneously be:

* Burning
* Poisoned
* Chilled
* Corroded
* Electrically charged
* Gravitationally affected
* Contaminated
* Decaying

Elemental synergies should emerge naturally from interacting combat mechanics.

Do not implement the previously proposed dual-element slot system or require a predefined reaction for every possible element pair.

Example A — Toxic Singularity

Towers:

* Gravity Cannon with Singularity
* Poison Missile with Toxic Wasteland

Interaction:

1. Gravity Cannon pulls enemies into a dense formation.
2. Poison Missile applies toxicity to the grouped enemies.
3. Poisoned enemies die and create toxic pools.
4. Gravity keeps subsequent enemies inside the affected area.
5. Further deaths create additional pools.

Example B — Pandemic Inferno

Towers:

* Poison Gunner with Pandemic
* Fire Cannon with Chain Combustion

Interaction:

1. Poison Gunner infects enemies.
2. Fire Cannon accumulates heat and triggers explosions.
3. Enemy deaths spread poison.
4. Newly infected enemies receive sustained damage.
5. Additional fire explosions accelerate the progression of the infection.

Example C — Frozen Lightning

Towers:

* Frost Cannon with Absolute Zero
* Electricity Arc with Supercharge

Interaction:

1. Frost Cannon slows and freezes enemy formations.
2. Enemy density increases because enemies spend longer within the affected area.
3. Electrical discharges propagate through the grouped enemies.
4. Additional electrical attacks accumulate charge and trigger further discharges.

Example D — Heavy Enemy Elimination

Towers:

* Corrosion Gunner with Armor Dissolution
* Radiation Beam with Contagion
* Void Railgun with Oblivion

Interaction:

1. Corrosion removes enemy armor.
2. Radiation increases received damage and suppresses regeneration.
3. Void applies capped health decay.
4. Railgun delivers powerful direct damage against the weakened enemy.

Example E — Gravitational Firestorm

Towers:

* Gravity Cannon with Singularity
* Fire Missile with Chain Combustion
* Frost Plasma with Permafrost

Interaction:

1. Gravity compresses enemy formations.
2. Frost increases the time enemies remain within the area.
3. Fire detonations damage multiple compressed enemies.
4. Frozen ground slows subsequent formations entering the area.

These interactions must emerge from the actual simulation rather than requiring special-case combinations between named towers.

Explicit elemental reactions may be introduced later if they provide genuinely new mechanics, but they are outside the initial implementation scope.

17. Reusable elemental combat mechanics

Implement a shared library of elemental effect primitives.

Primitive	Responsibility
APPLY_STATUS	Applies or updates an elemental status
ACCUMULATE_BUILDUP	Adds elemental buildup
CONSUME_STACKS	Removes accumulated stacks
DAMAGE_OVER_TIME	Applies periodic damage
AREA_DAMAGE	Damages enemies within an area
SPREAD_STATUS	Transfers status effects to nearby enemies
CREATE_GROUND_ZONE	Creates a persistent battlefield area
CHAIN_EFFECT	Propagates an effect between targets
ATTRACT_ENEMIES	Pulls enemies toward a valid anchor
DISPLACE_ENEMY	Applies bounded movement displacement
MODIFY_MOVEMENT	Applies movement reduction
FREEZE_ENEMY	Temporarily prevents normal movement
MODIFY_ARMOR	Applies armor degradation
MODIFY_VULNERABILITY	Modifies received damage
MODIFY_HEALING	Modifies healing effectiveness
MODIFY_REGENERATION	Modifies regeneration effectiveness
MODIFY_SHIELD_DAMAGE	Modifies damage against shields
CAPPED_HEALTH_DAMAGE	Applies capped health-based damage

Individual skill nodes should compose these primitives through configurable triggers, conditions and parameters.

Avoid hardcoding the complete behavior of each skill node directly into tower classes.

18. Combat event architecture

The elemental system should integrate with the existing combat simulation through a common event model.

Recommended combat events:

ON_ATTACK
ON_HIT
ON_CRITICAL_HIT
ON_DAMAGE_DEALT
ON_SHIELD_BROKEN
ON_STATUS_APPLIED
ON_STATUS_TICK
ON_STATUS_EXPIRED
ON_THRESHOLD_REACHED
ON_ENEMY_DEATH
ON_AREA_CREATED
ON_AREA_ENTER
ON_AREA_EXIT
ON_AREA_TICK
ON_AREA_EXPIRED

An elemental ability consists of:

* Trigger
* Conditions
* Effect
* Effect parameters
* Target selection
* Source attribution
* Cooldown
* Stacking policy
* Propagation policy

Example: Toxic Wasteland.

id: poison.toxic_wasteland
element: poison
trigger: ON_ENEMY_DEATH
conditions:
  - type: HAS_QUALIFYING_STATUS
    status: poison
effects:
  - type: CREATE_GROUND_ZONE
    position: enemy_death_position
    radius: 2.5
    duration: 6
    zoneEffects:
      - type: DAMAGE_OVER_TIME
        damageType: poison
      - type: APPLY_STATUS
        status: poison
limits:
  maxOverlappingDamageZones: 3
  maxActiveZonesPerSource: 10

Example: Gravity attraction pulse.

id: gravity.attraction_pulse
element: gravity
trigger: ON_THRESHOLD_REACHED
conditions:
  - type: ELEMENTAL_BUILDUP
    element: gravity
    threshold: 100
effects:
  - type: ATTRACT_ENEMIES
    position: affected_enemy_position
    radius: 3
    strength: 1.5
    duration: 0.5
    respectPathConstraints: true
  - type: CONSUME_STACKS
    element: gravity
    amount: 100
limits:
  cooldown: 2

Example: Pandemic.

id: poison.pandemic
element: poison
trigger: ON_ENEMY_DEATH
conditions:
  - type: HAS_QUALIFYING_STATUS
    status: poison
effects:
  - type: SPREAD_STATUS
    status: poison
    radius: 3
    inheritedPotencyRatio: 0.5
limits:
  maxTargets: 8
  maxPropagationDepth: 3
  allowSuccessivePropagation: true

All numerical values in these examples are illustrative.

The agent must adapt the configuration format to the existing codebase rather than introducing YAML or a new configuration framework unnecessarily.

19. Elemental status ownership

Elemental statuses must retain sufficient source information to determine which specialization mechanics are active.

Example:

* Tower A applies ordinary poison.
* Tower B applies poison with Pandemic.
* Tower C applies poison with Toxic Wasteland.

When the affected enemy dies, Pandemic and Toxic Wasteland may trigger if their respective qualifying contributions remain active.

Ordinary poison from Tower A must not automatically gain every specialization unlocked by other poison towers.

The implementation must track:

* Originating tower
* Element
* Active specialization mechanics
* Application strength
* Applied stacks or buildup
* Effect duration
* Propagation depth
* Relevant cooldowns
* Damage and reward attribution

Avoid creating unbounded independent runtime status objects for every individual hit.

Use aggregated status state with bounded source contributions or an equivalent efficient design.

Multiple towers applying the same element must follow explicit stacking, refresh and ownership rules.

20. Technical domain model

The following TypeScript interfaces describe the conceptual architecture. They are not mandatory replacements for existing game types.

type ElementType =
  | 'fire'
  | 'frost'
  | 'poison'
  | 'corrosion'
  | 'electricity'
  | 'gravity'
  | 'radiation'
  | 'void';
interface ElementalEnhancement {
  element: ElementType;
  allocatedSkillPoints: Record<string, number>;
}
interface ElementDefinition {
  id: ElementType;
  name: string;
  skillTreeId: string;
  baseEffectId: string;
}
interface ElementalSkillNode {
  id: string;
  element: ElementType;
  branchId: string;
  type:
    | 'root'
    | 'attribute'
    | 'mechanic'
    | 'enhancement'
    | 'keystone';
  prerequisites: string[];
  pointCost: number;
  maxRank: number;
  modifiers: AttributeModifier[];
  unlockedEffects: string[];
}
interface ElementalApplication {
  sourceTowerId: string;
  element: ElementType;
  potency: number;
  buildup: number;
  duration: number;
  enabledEffectIds: string[];
}
interface EnemyElementalState {
  element: ElementType;
  buildup: number;
  stacks: number;
  remainingDuration: number;
  contributions: ElementalContribution[];
}
interface ElementalContribution {
  sourceTowerId: string;
  potency: number;
  remainingDuration: number;
  enabledEffectIds: string[];
  propagationDepth: number;
}
interface ElementalGroundZone {
  id: string;
  element: ElementType;
  sourceTowerId: string;
  position: Vector2;
  radius: number;
  remainingDuration: number;
  effectIds: string[];
}

The agent must reuse existing types, combat abstractions and skill tree infrastructure wherever possible.

21. Combat resolution pipeline

Extend the existing attack resolution pipeline without replacing it.

Conceptual flow:

Existing Tower Configuration
          |
Existing Weapon Specialization
          |
      Weapon Attack
          |
  Attack / Hit Resolution
          |
    +-----+------+
    |            |
Direct Damage   Elemental Application
    |            |
    |       Status Resolution
    |            |
    |       Elemental Triggers
    |            |
    +-----+------+
          |
      Enemy State
          |
    Death Resolution
          |
  On-Death Elemental Effects

The existing weapon system remains responsible for:

* Targeting
* Attack frequency
* Projectile behavior
* Direct damage
* Attack range
* Existing weapon specializations
* Existing weapon synergies

The elemental system becomes responsible for:

* Elemental application
* Status buildup
* Status lifecycle
* Elemental skill modifiers
* Triggered effects
* Persistent elemental zones
* Elemental propagation
* Gravitational control

Combat resolution must use a consistent and deterministic ordering for damage, elemental effects and death events.

For example, a lethal hit should still be able to qualify an enemy for an on-death elemental effect from that hit.

Each enemy death must be processed exactly once.

22. Integration with enemy archetypes

Elemental effectiveness should emerge from enemy attributes and behavior, not arbitrary damage bonuses against named enemy types.

Enemy	Particularly useful elements	Reason
Grunt	All	General effectiveness
Swarm	Fire, Electricity, Gravity, Frost	Area damage and crowd control
Runner	Frost, Gravity	Increased engagement time
Juggernaut	Void, Poison, Fire	Sustained and health-based damage
Bulwark	Corrosion	Armor degradation
Sentinel	Electricity	Shield damage
Revenant	Radiation, Poison, Void	Regeneration suppression and sustained damage
Phantom	Fire, Poison, persistent zones	Indirect damage during cloaking
Splitter	Fire, Electricity, Frost, Gravity	Multiple-target damage and control
Carrier	Fire, Electricity, Poison, Gravity	Offspring elimination
Broodmother	Void, Poison, Fire	Heavy enemy elimination
Medic	Radiation	Healing suppression
Guardian	Radiation, Corrosion, Gravity	Vulnerability and formation control

Elemental enhancements must preserve the previously established enemy design principles:

* No complete elemental immunities.
* No enemies directly disabling or weakening towers.
* No fast offspring released unexpectedly upon death.
* No recursive enemy spawning.
* Predictable defensive mechanics.

Elite enemies and bosses may have configurable partial resistance to elemental effects.

23. Balancing and safety constraints

The system must prevent unlimited stacking, infinite reactions and permanent enemy immobilization.

Elemental status limits

* Configurable maximum buildup.
* Configurable maximum stacks.
* Configurable effect durations.
* Explicit duration refresh policies.
* Explicit same-element stacking policies.
* Buildup decay where appropriate.

Chain reaction limits

* Maximum propagation depth.
* Maximum affected targets per trigger.
* Potency attenuation between successive generations.
* Per-enemy trigger cooldowns.
* Bounded secondary effect processing.
* No uncontrolled recursive event execution.

Ground effect limits

* Maximum active zones per tower.
* Global active zone limits where necessary.
* Maximum overlapping damage contribution.
* Configurable zone duration.
* Efficient spatial queries.
* Zone merging where appropriate.

Crowd control limits

* Combined movement-speed reduction cap.
* Freeze cooldowns or diminishing returns.
* Bounded backward displacement.
* Resistance for heavy enemies and bosses.
* No path skipping.
* No permanent immobilization.

Damage limits

* Combined vulnerability cap.
* Maximum armor degradation.
* Capped maximum-HP-based damage.
* Explicit shield and armor handling for elemental damage.
* Healing and regeneration suppression caps.
* Separate balancing of direct and triggered damage.

Limits must be configurable rather than scattered throughout the implementation.

Balance restrictions should preserve the feeling of powerful late-game builds without permitting uncontrolled exponential scaling.

24. Player interface

The existing tower upgrade interface must be extended with an elemental progression section.

Tower details

Display:

* Base weapon
* Existing weapon specialization
* Equipped element
* Elemental specialization progress
* Available skill points
* Active elemental mechanics
* Relevant elemental statistics

Element selection

When elemental enhancement becomes available, show all eight elements with:

* Name
* Visual identity
* Fundamental effect
* Tactical role
* Three specialization branches
* Relevant enemy counters

The player must select one element.

Elemental skill tree

The skill tree must show:

* Root node
* Three specialization branches
* Node prerequisites
* Skill point costs
* Current ranks
* Unlocked mechanics
* Keystone abilities
* Available skill points

Selecting a node should display a detailed comparison between current and upgraded attributes.

Example:

Gravity — Attraction Radius
Current radius:       2.5
Upgraded radius:      3.0
Change:              +20%
Skill point cost:       1

Mechanical nodes should explain newly unlocked behavior rather than only showing numerical differences.

Example:

Singularity
Current:
Projectile impacts trigger a short attraction pulse.
After upgrade:
Projectile impacts create a persistent gravitational
field that continuously attracts nearby enemies.

Reuse the existing weapon skill tree components and interaction patterns wherever possible.

Combat information

Enemy details should display active elemental statuses, relevant stack counts and important debuffs.

Avoid displaying excessive information above individual enemies during swarm waves.

25. Visual identity and effects

Element	Suggested visual identity
Fire	Orange/red flames, heat distortion
Frost	Cyan/blue ice crystals, frozen ground
Poison	Green toxicity, liquid pools
Corrosion	Yellow-green acid, dissolving armor
Electricity	Yellow/white electrical arcs
Gravity	Purple distortion, inward-moving particles
Radiation	Amber/orange contamination pulses
Void	Indigo/black decay, dark energy

Required visual effect categories:

* Elemental projectile accents
* Elemental impact effects
* Enemy status effects
* Buildup threshold feedback
* Death-triggered explosions
* Status propagation
* Persistent ground zones
* Gravity attraction and implosions
* Keystone activation

Visual effects must communicate the underlying gameplay mechanics.

For example, gravitational effects should visibly pull enemies inward, and poison pools should clearly occupy a persistent location on the battlefield.

Rendering must remain readable on mobile screens.

Visual effect intensity and rendering limits should be configurable independently from simulation mechanics.

26. Performance requirements

The game must continue to support large swarm waves with numerous elemental effects.

Consider:

* Spatial indexing for area queries.
* Reusing existing enemy targeting structures.
* Fixed or otherwise deterministic simulation updates.
* Time-based status processing.
* Aggregated status state.
* Bounded effect-event queues.
* Object pooling where beneficial.
* Batched visual effects.
* Efficient persistent-zone processing.
* Separate visual and simulation effect limits.

Avoid performing unrestricted enemy-versus-enemy comparisons every simulation tick.

Status propagation, attraction and area effects should query nearby enemies through efficient spatial structures.

Continuous effects must not depend on rendering frame rate.

Visual effects may be reduced under heavy load without changing actual combat outcomes.

27. Implementation strategy

Phase 0 — Existing codebase analysis

Before implementation:

* Inspect the existing tower and weapon specialization architecture.
* Inspect the existing skill tree implementation.
* Inspect combat and damage resolution.
* Inspect enemy movement and pathfinding.
* Inspect status effects, if already available.
* Inspect projectile and persistent area implementations.
* Inspect the existing upgrade economy.
* Identify reusable components and integration points.

Do not redesign functioning systems unnecessarily.

Phase 1 — Elemental foundation

Implement:

* Optional single-element tower enhancement.
* Elemental definitions.
* Elemental skill tree integration.
* Elemental application profiles.
* Enemy elemental state.
* Status lifecycle.
* Combat event integration.
* Source attribution.
* Configurable effect restrictions.

Phase 2 — Shared effect mechanics

Implement reusable primitives for:

* Damage over time.
* Elemental buildup.
* Threshold triggers.
* On-death triggers.
* Status propagation.
* Area explosions.
* Persistent ground effects.
* Movement reduction.
* Gravity attraction and displacement.
* Armor degradation.
* Vulnerability.
* Healing suppression.

Phase 3 — Initial vertical slice

Implement three complete elements first:

Poison

Validates stacking damage, death propagation, threshold explosions and persistent ground effects.

Gravity

Validates enemy attraction, displacement, grouping and interaction with area damage.

Fire

Validates burning, detonations and bounded chain reactions.

These three elements should establish most of the reusable elemental architecture.

Test their interactions across several existing weapon specializations.

Phase 4 — Remaining elements

Implement:

* Frost
* Electricity
* Corrosion
* Radiation
* Void

Reuse established effect primitives wherever possible.

Extend the shared architecture only where genuinely new mechanics are required.

Phase 5 — Complete skill trees and UI

Implement:

* All eight elemental skill trees.
* All 24 keystone abilities.
* Attribute upgrades.
* Branch prerequisites.
* Skill point allocation.
* Element selection.
* Detailed upgrade comparisons.
* Status and effect visualization.

Phase 6 — Balancing and optimization

Perform:

* Tower-versus-enemy simulations.
* Elemental application balancing.
* Cross-tower synergy testing.
* Skill point economy balancing.
* Chain reaction stress testing.
* Ground effect stress testing.
* Gravity and pathfinding validation.
* Boss resistance balancing.
* Mobile performance testing.

28. Automated testing requirements

Tests should cover at least:

Progression

* Elemental enhancement cannot be selected before its unlock requirement.
* A tower cannot equip more than one element.
* Existing weapon specializations remain functional.
* Skill prerequisites are enforced.
* Skill point costs are enforced.
* Multiple elemental branches can be developed within the available budget.

Status effects

* Correct buildup and stack accumulation.
* Correct effect duration and expiration.
* Correct stacking and refresh behavior.
* Correct interaction with armor and shields.
* Correct ownership and source attribution.
* Correct behavior when multiple towers apply the same element.

Triggered effects

* On-death effects trigger exactly once per qualifying death.
* Threshold effects consume the configured buildup.
* Explosions respect target limits and cooldowns.
* Propagation respects maximum chain depth.
* Persistent areas expire correctly.
* Overlapping areas respect stacking limits.

Gravity

* Attraction reduces distance toward valid anchors where permitted.
* Enemies never advance through gravity displacement.
* Enemies remain on valid paths.
* Enemies do not skip path segments.
* Overlapping fields respect control limits.
* Normal movement resumes after expiration.

Cross-element interactions

* Gravity increases enemy density for area attacks.
* Poison propagation works when another tower causes the death.
* Frost increases exposure to persistent damage zones.
* Corrosion improves subsequent physical damage.
* Radiation suppresses healing and regeneration.
* Multiple elemental effects can coexist on the same enemy.

Performance

* Large enemy populations with active elemental statuses.
* Multiple overlapping ground effects.
* Simultaneous chain reactions.
* Multiple gravity fields.
* Large numbers of simultaneous enemy deaths.
* Stable simulation behavior under reduced rendering frame rates.

29. Acceptance criteria

The implementation is complete when:

* Every existing tower configuration can receive an optional elemental enhancement.
* A tower can equip a maximum of one element.
* All eight elements are available.
* Every element has three distinct specialization branches.
* All 24 keystone abilities are supported.
* Elemental mechanics inherit existing weapon behavior.
* Elemental application is balanced across different weapon attack profiles.
* Elements can interact naturally between separate towers.
* Enemy deaths can trigger explosions, propagation and persistent ground effects.
* Gravity can manipulate enemy formations within valid movement constraints.
* Existing weapon specializations remain intact.
* Elemental mechanics are configurable.
* Skill trees reuse the existing progression infrastructure where possible.
* Infinite reactions, unlimited stacking and permanent immobilization are prevented.
* The system performs adequately during large swarm waves.
* Players can understand and predict the effects of their elemental upgrades.

30. Final design decisions

* Six existing base weapon types.
* Existing weapon specialization system remains unchanged.
* Elemental enhancement unlocks after weapon specialization.
* Maximum one element per tower.
* Eight available elements.
* Three specialization branches per element.
* Twenty-four elemental keystone abilities.
* Approximately 15–20 skill nodes per elemental tree.
* Cross-branch investment permitted.
* Limited skill points encourage specialization.
* Cross-tower elemental synergies are preferred over hardcoded elemental combinations.
* Elements remain optional.
* No separate dual-element system.
* No mandatory predefined elemental reactions.
* No complete enemy immunities.

The intended result is a system in which players build interacting defensive mechanisms rather than simply maximizing individual tower damage.

A tower can group enemies, another can infect them, another can trigger explosions, and the resulting enemy deaths can transform the battlefield into persistent damage zones.

Specialize the individual tower, diversify the battlefield.

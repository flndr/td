# The balancing configuration (CONFIG)

What it gives: every number of the game that the owner's brief section 4 asks to balance, reachable by a stable
path; a snapshot of all of them with a hash that is the same on every machine; differences between configurations;
validation that refuses a bad configuration with the path and the reason; applying a configuration to the live game
data with an exact restore; the reference entities (section 5); and the design targets beside the game's own
numbers (sections 12.1, 13, 14 and the owner's table of guns against enemies). Nothing here changes a game number:
a configuration is applied only for a simulation, and targets are never applied.

Code: `src/rpg/balance/config/` (types, registry, apply, hash, reference), `src/rpg/balance/targets/`, the command
`src/rpg/balance/commands/config.ts`, the stored configurations in `balance/configs/`, the test
`tests/balance_config.test.ts`. Everything under `config/` and `targets/` runs in a browser too (no `node:`, no
`Bun`); only the command reads files, through RUNNER's `src/rpg/balance/io`.

## Words

- **tunable**: one number of the game's own data, at a **path** such as `weapon.gunner.base.damage`,
  `node.p:gunner/fire-rate.r2.rate.pct`, `enemy.bulwark.armour`, `waves.budget.knots.3.1`, `sim.economy.startGold`.
  Each has a type (`number`, or `integer` for counts, levels, points and waves), its value now, its production
  value, bounds where they are known, the section of the brief, a label, the file it lives in, and sometimes a note
  that must be read before changing it.
- **configuration**: `{ schema: 1, id, version, description, basedOn?, example?, set: [{ path, value }] }`. The
  configuration `production` has no changes.
- **snapshot**: every tunable's value, in path order, with a 16-digit hash. The **production snapshot** is the data
  as the game ships. A configuration's hash is the hash of the snapshot it gives (`configHash`), so the hash of
  `production` is the production snapshot's hash.

## Commands

All are subcommands of `config` (one command file; run through RUNNER's `scripts/balance.ts`):

```
bun scripts/balance.ts config show        # 6193 with the seven guns (13 December 2026; 5240 with six)
6193 tunable numbers, production snapshot 2f2bb0047fcd69ef

bun scripts/balance.ts config show weapon.gunner.base
weapon.gunner.base.crit = 5  number [0..100]  critical hit chance at level 1 (%)

bun scripts/balance.ts config snapshot --out=balance/out/production-snapshot.json
snapshot 2f2bb0047fcd69ef: 6193 values written to .../balance/out/production-snapshot.json

bun scripts/balance.ts config validate example-cheaper-towers
ok: 'example-cheaper-towers' version 1 (an example), 2 change(s), hash 3a19b4199943ac8a (production 2f2bb0047fcd69ef)

bun scripts/balance.ts config diff example-cheaper-towers production
example-cheaper-towers (3a19b4199943ac8a) against production (2f2bb0047fcd69ef): 2 number(s) differ

bun scripts/balance.ts config targets
bun scripts/balance.ts config reference --wave=30 --level=20
```

`show` takes a path prefix (`enemy.colossus`, `sim.elementLimits.zones`, `node.e:poison/`), `--section=enemies`,
`--json`, `--limit=N`. `snapshot` takes `--config=<id or file>`. `validate` also applies the configuration and
restores it, to prove the data takes it and comes back. A configuration is named by `production`, an id of
`balance/configs/`, or a file path.

## In code (for RUNNER, the benchmarks and the Balance Lab)

```ts
import { applyConfig, withConfig, snapshot, productionSnapshot, configHash, diffConfigs, parseConfig, tunables } from '../config';
const h = applyConfig(config);   // throws ConfigError (nothing changed) if any entry is wrong
try { /* create the fight AFTER applying, run it */ } finally { h.restore(); }
```

- `tunables(prefix?)`: the descriptions with live values. `findTunable(path)`.
- `snapshot()`, `productionSnapshot()`, `configSnapshot(cfg)`, `configHash(cfg)`, `diffSnapshots(a, b)`, `diffConfigs(a, b)`.
- `parseConfig(json)` (shape, unknown fields, then validation), `validateConfig(cfg)`, `productionConfig()`.
- `applyConfig(cfg)` returns `{ id, hash, changed, active, restore() }`; `withConfig(cfg, fn)` for synchronous work.
  Only one configuration at a time: a second is refused until the first is restored.
- `referenceGrunt(wave)`, `referenceGunner(level)`, `referenceEntities()`.

**Apply before creating the fight.** The fight computes a tower's sheet when the tower is placed and keeps its own
small wave cache; both are made fresh by a new fight. A fight that already runs does not see a change.

### What applying refreshes (every cache that depends on the data)

| Cache | Where | How |
| --- | --- | --- |
| The old exports of moved constants (`START_GOLD`, `ARMOR_FLOOR` ...) | `src/rpg/sim/rules.ts`, `src/rpg/data/waves/index.ts` | `syncRules()`, `syncWaveNumbers()` |
| Composed enemies (per enemy, tier, modifiers) | `src/rpg/sim/enemies/core/compose.ts` | `clearComposeCache()` |
| The campaign's made waves (per seed) | `src/rpg/sim/waves/index.ts` | `clearCampaignCache()` (added) |
| Sheets, offers | `src/rpg/model` | none needed: the model reads the data objects each time |
| A fight's wave definitions, towers' sheets | `src/rpg/sim/fight.ts` | none needed: they belong to one fight |

Numbers read once when a module loads cannot be changed for a run and are left out of the registry:
`sim.limits.tagsPerEnemy` (fight.ts `MAX_TAGS`), `sim.elementLimits.contributions` (state.ts `NC`), every enemy's
`radius` (fight.ts `MAX_RADIUS`). The Gunner stat `gunner.bigHp` copies `TOUGH` at load for its text only.

The test proves it: two waves with a Gunner and a Cannon; with the Gunner's damage doubled and the Grunt faster the
state differs; restored, the state is identical to the first run (until ENGINE's `stateHash()` exists, the test
compares every enemy's health and place, every tower's damage, kills, level and experience, gold, gate, statistics
and time; it uses `stateHash()` too as soon as the fight has it).

## Constants moved into tunable objects (same values, same results, old exports kept)

`src/rpg/sim/rules.ts`: `ENEMY_RULES` (`ARMOR_FLOOR`, `GRUNT_SPEED`, `REPAIR_CAP`, `PROTECT_CAP`, `STATUS_FLOOR`,
`TOUGH`), `ECONOMY` (`START_GOLD`, `GATE`, `GATE_REGEN`, `MAX_TOWERS`, `RESPEC_COST`, `KILL_XP`, `SHARED`,
`CALL_BONUS`, `TRAIN_RATE`), `CURVES` (the literals of `towerXp` 1.04, `expectedTowers` 2, 6, 24, `waveGold` 60,
1.04, `refTowerDps` 480, 1.03, 0.025, `refHit` 10, `waveBudget` 8, 4.6, 0.03, and `HP_SECONDS`, `LATE`). The old
names are `export let` copies, refreshed by `syncRules()`; the curves read the objects.
ENGINE added `PROJECTILES` (bullet 30, shell 0.35 + distance / 9, missile turn 5 + 12 a second of flight), read directly by the fight, so it needs no sync.
`src/rpg/data/rules.ts`: `XP_CURVE` (`xpToNext`'s 100 and 1.12). `src/rpg/data/waves/index.ts`: `WAVE_NUMBERS`
(`SPEED_EXP`, `VOLATILE_SPARKS`, `REINFORCED_HP`, `MODIFIER_DEBUT_SHARE`, `ELITE_FOLD`, `BOSS_GOLD`, `BOSS_AT`),
refreshed by `syncWaveNumbers()`. The lead's golden outputs are identical before and after.

## Section 4 of the owner's brief: what is reachable

R = reachable as it was; M = reachable after a same-value move (done); N = not in the game (or not reachable, why).

| Brief item | | Paths |
| --- | --- | --- |
| **4.1** Purchase cost | R | `sim.price.base`, `sim.price.growth` (one price for every weapon: no price per weapon in the game) |
| Base damage | R | `weapon.<w>.base.damage`; every level `rules.perLevel.damage.pct` |
| Attack frequency | R | `weapon.<w>.base.rate`, the rhythm band `weapon.<w>.band.min/max`, forms `node.<form>.band.*`; cap `sim.caps.rate` |
| Attack range | R | `weapon.<w>.base.range`; cap `sim.caps.range` |
| Projectile speed | M | `sim.projectiles.bulletSpeed`, `.shellBase`, `.shellSpeed`, `.missileTurn`, `.missileTurnGrowth` (ENGINE moved fight.ts's literals into `PROJECTILES` in rules.ts, same values; the fight reads the object at each use); missiles also `weapon.missile.stat.missile.speed` where a node sets it (default 16) |
| Target acquisition time | R/N | `weapon.<w>.base.windUp` (R); `WINDUP_PAUSE` and `REJUDGE` are plain constants, not moved |
| Target switching time | N | no such time; targets are re-judged every `REJUDGE` 0.25 s (plain constant) |
| Critical hit chance, multiplier | R | `weapon.<w>.base.crit`, `.critMult`; limits `stat.core.crit.*` |
| Armour penetration | R | `weapon.<w>.base.armourPen`, the guns' own (`weapon.gunner.stat.gunner.armorPen.base`, `railgun.armorIgnore` ...) |
| Shield damage multiplier | R | `weapon.<w>.base.shieldMult`; band `sim.shieldMult.min/max` |
| Explosion radius, area falloff | R | `weapon.cannon.stat.cannon.radius.base`, `cannon.payload`, `cannon.shellHit`, missile blasts; there is no distance falloff in the game (N) |
| Maximum splash targets | R | `sim.limits.areaTargets`, per weapon stats (`cannon.targets`, `beam.spillTargets` ...) |
| Chain count, falloff | R | `weapon.arc.stat.arc.jumps.base`, `arc.jumpShare`; `sim.limits.chainJumps` |
| Piercing count, falloff | R | `railgun.passes`, `railgun.passLoss`, `railgun.falloff`; `sim.limits.pierce` |
| Continuous attack | R | the Beam's stats `weapon.beam.stat.beam.*`, `sim` nothing |
| **4.2** Attribute modifiers | R | `node.<id>.r<rank>.<stat>.<op>` (every rank's whole effect), the gateways `pair.<p+s>.gateway.*` |
| Skill point costs | R | `node.<id>.cost.r<rank>`; the gateway's `rules.gateway.cost` |
| Unlock requirements, prerequisites | R | `node.<id>.requires.<i>.level/points/rank`; `rules.keystoneLevel`, `rules.hybridKeystoneLevel`, `rules.gateway.level` (the model takes the higher of rule and node) |
| Mechanical effect parameters, specialisation behaviour, synergy effectiveness | R | the stats of weapons, second weapons and pairings `weapon.<w>.stat.*`, `weapon.<w>.secondary.stat.*`, `pair.<p+s>.stat.*` |
| **4.3** Application, build-up, thresholds, decay, stacks, durations, damage, radii, zones, propagation, keystones | R | `element.<el>.stat.<id>.base/min/max`, the element trees `node.e:<el>/...`; hard limits `sim.elementLimits.*` (apply shares, depth, spread, zones, pull, freeze, health, healCut) |
| Movement reduction | R | element stats, `sim.caps.slow`, `sim.statusRule.*.slow` |
| Freeze duration | R | `element.frost.stat.frost.freezeTime.base`, `sim.elementLimits.freeze.immune` |
| Gravity strength, displacement limits | R | `element.gravity.stat.*`, `sim.elementLimits.pull.*` |
| Armour degradation, vulnerability, healing suppression | R | element stats; caps `sim.caps.shred`, `sim.caps.damageTaken`, `sim.elementLimits.healCut`, `.regenCut` |
| Percentage-health damage caps | R | `sim.elementLimits.health.*` |
| Elemental skill point costs | R | `node.e:<el>/<id>.cost.r<n>`; element points `elementRules.level`, `elementRules.points.*` |
| **4.4** Maximum health | R | campaign waves: `waves.archetype.<id>.hp`; test spawns: `enemy.<id>.hp`; tiers `tier.<id>.hp`, `waves.tier.<id>.hpMult`; modifiers `modifier.<id>.hp` |
| Movement speed | R+M | `enemy.<id>.speed`, `sim.enemyRules.gruntSpeed` (M), `waves.speedScale.*` |
| Armour | R+M | `enemy.<id>.armour`, `modifier.hardened.armour`, `sim.enemyRules.armourFloor` (M); `ARMOUR_CAP` 10 is a plain constant (N) |
| Shields, shield regeneration | R | `enemy.<id>.shield`, `sim.shield.delay/regen`, boss phases `enemy.<boss>.phases.<i>.shieldDelay/shieldRegen` |
| Health regeneration | R+M | `enemy.<id>.repair`, `sim.enemyRules.repairCap` (M) |
| Elemental resistance | R | `sim.elementLimits.resist.*`, `.health.resist.*`, `.pull.resist.*` |
| Crowd-control and displacement resistance | R+M | `sim.statusRule.<class>.*`, `modifier.<id>.statusTime/slowPower`, `sim.enemyRules.statusFloor` (M), `sim.elementLimits.pull.budget.*` |
| Ability parameters, healing radius and potency, protection | R+M | `enemy.<id>.abilities.<ability>.<param>`, `sim.heal.*`, `sim.enemyRules.protectCap` (M) |
| Spawning intervals, maximum offspring | R | `enemy.<id>.abilities.lay.every/max`, `.onDeath.count`, `waves.archetype.<id>.offspring.*`, `sim.offspring.*` |
| Threat cost | R | `waves.archetype.<id>.threat` (the generator's); `enemy.<id>.threat` is not read by the fight |
| Resource and experience rewards | R+M | `sim.curves.waveGold.*` (M), `sim.towerXp.*`, `sim.economy.killXp/shared` (M), `waves.numbers.bossGold` (M) |
| Leak damage | R+M | `enemy.<id>.gate`, `sim.leak.floor`, `sim.economy.gate/gateRegen` (M) |
| Progression unlock requirements | R | `waves.firstSeen.<id>`, `waves.modifier.<id>.debut`, `waves.tier.<id>.from` |
| **4.5** Threat budgets | R+M | `waves.budget.*`, `sim.curves.waveBudget.*` (M, used to wave 20), `waves.maxBodies.*` |
| Enemy attribute scaling | R+M | `sim.difficulty.*`, `sim.curves.hpSeconds/late/refTowerDps.*/expectedTowers.*` (M), `waves.shift.*`, `waves.numbers.eliteFold` (M), `waves.speedScale.*` |
| Enemy composition, formation selection | R | `waves.formation.<id>.parts.<i>.share`, `.weight.*`, `.from`, `.synergy` |
| Spawn density, spawn intervals | R | `waves.formation.<id>.groupSize/interval/pause/length`, `sim.waveDur.*`, `waves.limits.*` |
| Elite frequency | R | `waves.tierShares.<i>.enhanced/elite`, `waves.champions.*` |
| Modifier distribution | R+M | `waves.modifier.<id>.debut`, `waves.numbers.modifierDebutShare` (M), `waves.tierShares.<i>.kinds` |
| Boss frequency | N | the boss waves are keys of `waves.boss.<id>.waves` (which waves, not numbers); endless every tenth wave is code |
| Boss strength | R | `waves.boss.<id>.waves.<wave>`, `.defence`, `.speed`, `.escortShare`, `waves.endless.*`, boss phases `enemy.<boss>.*` |
| Recovery waves | R | `waves.waveMult.afterBoss` |
| Resource rewards, progression thresholds | R+M | `sim.curves.waveGold.*` (M), `sim.economy.startGold/callBonus/trainRate` (M), `sim.pace.*`, `rules.xp.*` (M), `rules.levelCap` |

Other limits (section 14) are in `sim.limits.*`, `sim.caps.*`, `sim.elementLimits.*`, `sim.proc.*`. Left as plain
constants (not asked by section 4, or code rather than data): `WAVE_GAP`, `HARD_CAP`, `MAX_SPAWNING`,
`MAX_LIVE_CALL`, `BEAM_PACKET`, `REJUDGE`, `WINDUP_PAUSE`, `ARMOUR_CAP`, `SWARM_PACK`, `GRUNT_TILES`,
`ACCELERATED_MAX_DURABILITY`, the generator's Accelerated 1.3 in its spawn plan, and the old wave maker's `KINDS`,
`CHAMPION`, `BOSS`, `BOSS_HP`, `ELITE` (`makeWave` is no longer the fight's source, so they are not registered).

## Reference entities (section 5)

`referenceGrunt(wave)`: the Grunt of a campaign wave as the fight makes it (health from the generator, speed in
tiles a second, armour in reference hits and in damage, threat, gate, the wave's budget and gold per threat).
`referenceGunner(level)`: the Gunner with no point spent, its sheet (damage, rate, direct DPS, range, crit, armour
ignored, against shields, wind-up, rhythm band), its price and the experience to its level. Both are read from the
data each time, so an applied configuration shows in them. `config reference --wave=30 --level=20` prints them.

## Targets (never applied)

`src/rpg/balance/targets/index.ts`, each set with its source and marked `target` or `hypothesis`:

- **The owner's table of guns against enemies** (`OWNER_GUN_TABLE`, `gunTable()`): TARGET. From
  `BFG_ENEMY_SYSTEM_OWNER_SPEC.md` 6.1, made the target by the owner's decisions. Seven guns in six columns
  (`GUN_COLUMNS`): the "Arc / Beam" column is met when at least one of the two guns reaches it; footnotes 1 (Arc,
  chains) and 2 (Beam, sustained) kept per row. The Plasma column is the owner's own, back since the owner's
  decision of 13 December 2026 to add Plasma as the seventh gun (`concept/docs/next/PLASMA_BUILD.md`); it overtakes
  the decision of 12 December 2026 (`BFG_OWNER_DECISIONS.md`: six guns, the Plasma column dropped). Plasma's column
  reads + everywhere but Bulwark ~ and Sentinel ++.
- **The brief's weapon expectations, element expectations, bands** (section 13): HYPOTHESIS. The weapon table has its
  own Plasma row (Effective, Effective, Effective, Situational, Strong), kept as the brief's.
- **The brief's threat table** (12.1) beside the game's threat, health and speed (`threatComparison()`).
- **The brief's starting limits** (14) beside the game's limits, each with its tunable path (`limitComparison()`).
- `sourceDifferences()` lists every place two sources differ, computed from the data now.

### Where two sources differ (today)

- Owner's table against the brief's (on the five enemies the brief's columns stand for: Swarm, Runner, Tank as the
  Juggernaut, Armour as the Bulwark, Shield as the Sentinel): one cell, **Gunner against Tank**: the owner says ~
  (situational), the brief says Weak (-). Every other cell agrees (Arc / Beam: the better of the brief's Arc and
  Beam; Plasma: all five of the brief's Plasma row agree with the owner's Plasma column). Neither is chosen.
- Threat, brief 12.1 against the game (waves data): Swarm 0.1 / 0.3, Runner 1.5 / 2, Juggernaut 10 / 3.5, Bulwark
  5 / 3.5, Sentinel 4 / 3, Revenant 4 / 2.3, Splitter 3 / 2.5, Broodmother 8 / 5, Medic 3 / 4, Guardian 5 / 7.5.
  Grunt, Phantom and Carrier agree. Health and speed multipliers agree for all thirteen.
- `limitComparison()` and ENGINE's table in TELEMETRY.md agree on every number. Two rows are read differently: freeze duration (here Frost's own `freezeTime` 1 s; TELEMETRY: no cap of its own, not in the engine) and repeated percentage-health triggers (here `thresholdGuard` 0.25 s; TELEMETRY: no limit of its own).
- Limits, brief 14 against the game: propagation depth 3 / 4 (`sim.elementLimits.depth`); inherited potency 50 to
  70% / 80% (`spreadShare`); combined vulnerability +50% / +100% (`sim.caps.damageTaken`). Inside the brief's
  range or below it: overlapping zones 2, slow cap 60% (brief 70%), freeze 1 s, freeze recovery 3 s, armour
  degradation 75% (brief 80%), healing suppression 75% (brief 80%). The brief gives no number for targets per
  trigger, cooldowns, zones per tower and in all, and the gravity limits; the game's are listed.
- Numbers the game keeps twice (equal today, but two places to change): an archetype's threat, health and speed in
  `src/rpg/data/enemies/<id>.ts` and in `src/rpg/data/waves/index.ts` `ARCHETYPES` (the fight walks by the enemy
  data's speed, the generator buys and sizes by the waves data); Reinforced health (`modifier.reinforced.hp`,
  `waves.numbers.reinforcedHp`); Volatile Sparks (`modifier.volatile.abilities.onDeath.count`,
  `waves.numbers.volatileSparks`); a tier's health and first wave (`tier.<id>.*`, `waves.tier.<id>.*`); a modifier's
  threat and first wave (`modifier.<id>.threat/from`, `waves.modifier.<id>.threatMult/debut`; only the waves data
  is read). `config show` carries a note on each.

## Stored configurations

`balance/configs/production.json` (no changes; `basedOn` is the production hash) and
`balance/configs/example-cheaper-towers.json` (AN EXAMPLE of the format, `"example": true`: 300 starting gold and
each further tower 20% dearer instead of 25%; never applied unless named). When the game's data changes on purpose,
the production hash changes: refresh `basedOn` with `config snapshot` and check every stored configuration's
changes against the new data (`config validate` refuses a stale `basedOn`).

## What it does not do

- It never tunes: no configuration is applied by default, and targets are data only.
- It does not change a fight that already runs (apply first, then create the fight).
- It does not reach numbers that are code (formulas, the generator's control flow, which waves have bosses) or
  plain constants not listed above; adding one is a same-value move into a tunable object.
- Bounds are sane limits (the data's own checks, the stats' limits, shares between 0 and 1), not design advice.

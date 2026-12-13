# Telemetry inside the game's fight

Owner: ENGINE. Code: `src/rpg/sim/telemetry.ts` (the recorder the fight writes into, the raw shapes, the state hash),
the hooks in `src/rpg/sim/fight.ts`, `src/rpg/sim/elements/core/engine.ts` and `src/rpg/sim/enemies/core/runtime.ts`,
and `src/rpg/balance/telemetry/` (the collector that makes the structured result). Test:
`bun test tests/balance_telemetry.test.ts`.

Every number described here is **measured** in the game's own fight. Nothing is a formula of ours, except the
"theoretical" figures, which are read from the tower's sheet (`Sheet.stats.dps`, `Sheet.stats.damage`).

## What it gives

- A **recorder** the fight writes into while it runs, at two detail levels (`totals`, `full`); `off` is no recorder.
- **No outcome changes** with a recorder: the same state hash at the end, with or without one, at both levels
  (tested over campaign waves 28 to 31 with six towers, every weapon and six elements, carriers and splitters and the
  Harvester). Without a recorder the fight does no measurable extra work (below).
- A **structured, serialisable result** (`FightTelemetry`): the owner's brief sections 9.1 to 9.6, plus threat
  accounting (10.4), per wave figures and the fight's end. Plain JSON, keys in a fixed order, numbers rounded to six
  decimals: equal runs give equal strings.
- `stateHash()` on the test fight, `mute()` for "what does this add" comparisons, `setWave()` to start at a campaign
  wave, and `SpawnOpts.threat`.

## How to use it

```ts
import { createTestFight } from './src/rpg/sim';
import { createTelemetry, finishTelemetry } from './src/rpg/balance/telemetry';

const tm = createTelemetry('totals');                       // or 'full'; createTelemetry('off') is null
const f = createTestFight({ seed: 1, defaultTargeting: true, telemetry: tm });
f.addGold(5000);
f.place('cannon', 5, 3);
f.setWave!(28);                                             // the next wave sent is campaign wave 28
f.callWave();
f.run(60 * 120);
const t = finishTelemetry(tm, f);                           // close(f) + collectTelemetry(raw)
console.log(JSON.stringify(t.threat), f.stateHash!());
```

A run of that snippet (seed 1, one level-1 Cannon, wave 28 onwards, two minutes) prints a line like
`{"introduced":...,"eliminated":...,"escaped":...,"remaining":...,"imbalance":0,...} 1f0c...` (the imbalance is always 0).

The functions, in the order a runner calls them:

| Function | Where | What it does |
| --- | --- | --- |
| `createTelemetry(detail)` | `src/rpg/sim/telemetry.ts` (also exported by `src/rpg/sim` and `src/rpg/balance/telemetry`) | A recorder for one fight; `'off'` gives `null`. |
| `FightOptions.telemetry` | `createFight`, `createTestFight`, `loadFight` | The fight writes into this recorder. One recorder per fight. |
| `recorder.close(fight)` | `TelemetryRecorder` | Takes the end state (towers standing, enemies alive, zones alive) and returns `RawTelemetry`. Call once, after the last step; later calls return the same object. |
| `collectTelemetry(raw)` | `src/rpg/balance/telemetry/collect.ts` | The structured `FightTelemetry` from the raw counts. Pure. |
| `finishTelemetry(recorder, fight)` | `src/rpg/balance/telemetry/index.ts` | `collectTelemetry(recorder.close(fight))`. |
| `FightTest.stateHash()` | the test fight | 16 hex digits over the whole state. |
| `FightTest.mute(tower, what)` | the test fight | Switches off `'element'` and/or mechanic ids on one tower. |
| `FightTest.setWave(n)` | the test fight | Between waves: the next wave sent is campaign wave `n`. |
| `SpawnOpts.threat` | `FightTest.spawn` | The threat a hand-made enemy carries (default below). |
| `FightOptions.lastWave` | `createFight`, `createTestFight` | After wave `lastWave` has been sent, no further wave goes out by itself (`callWave` still sends one). Default 0: none. |
| `FightOptions.noDefeat` | `createFight`, `createTestFight` | The gate cannot end the run: a leak still costs its whole gate value (counted in `FightStats`, the `leak` event and the telemetry), the gate stays at 0 at worst. Default false. |

The detail levels:

- **totals**: everything below except what is marked FULL.
- **full**: also damage by tower and enemy kind, damage by tower and mechanic name, and the sampled measures (time in a
  tower's range, enemy grouping, statuses alive at once).

## Cost

Measured on this machine (shared with other agents, so a few per cent are noise), the same heavy stretch (six level-25
towers, difficulty 40, four minutes of fight, up to 300 enemies), median of five runs, ms a tick:

| Engine | ms a tick |
| --- | --- |
| before this work (the original files) | 0.0263, 0.0273, 0.0271 (three runs) |
| with the hooks, no recorder | 0.0245, 0.0270, 0.0239 (three runs) |
| with the hooks, `totals` | 0.0327 (+14%) |
| with the hooks, `full` | 0.0396 (+38%) |

Without a recorder every hook is one test of a field that is `null`; the difference to the original engine is inside the
noise. The test prints its own figure on a lighter stretch (waves 28 to 29), for example
`telemetry timing (ms a tick, waves 28-29, 6 towers): off 0.0129, totals 0.0139, full 0.0140`.

## Damage (9.1)

Every hit of the fight goes through one pipeline (`resolve` in `fight.ts`). A damage row records, for a set of hits,
what happened at each step, in order:

| Field | Meaning |
| --- | --- |
| `hits` | Hits that reached a live enemy with damage above 0 (after the preHit hooks). |
| `raw` | The damage the hits carried in: after the tower's preHit hooks, before crits and before anything of the enemy. This is "raw damage attempted". |
| `critExtra`, `crits` | What critical hits added (`raw x (critMult - 1)` on each crit) and how many hits were critical. |
| `vulnExtra` | What extra damage taken added: marks of this tower, exposed from every tower (the elements' MODIFY_VULNERABILITY included), a hit's own amp, a boss's phase or cycle step; summed and capped once (`CAPS.damageTaken`). |
| `protected` | What protection took away: a Guardian's aura, a boss phase's protection, the Overlord's guard (`PROTECT_CAP`). This is the engine's only damage "resistance"; see below. |
| `shield`, `shieldRaw` | Shield points removed, and the damage that went into them (`shield / shield multiplier`). A weapon strong against shields removes more shield than it spends. |
| `armour` | Damage armour took away (after shred and armour ignored; at least a quarter of a hit always passes). Damage over time (`dot`, `zone`, `link`) ignores armour; elemental damage passes armour through its own armour ignored (usually all of it). |
| `health` | Health removed, overkill not counted. |
| `overkill` | Damage beyond the health that was left, on killing hits. |
| `kills` | Hits that killed. |
| `shredGain` | Damage the hits kept because armour was shredded: what armour would have taken with no shred at all, less what it took. |
| `elementShred` | The part of `shredGain` that comes from elements' shred (MODIFY_ARMOR), shared out by the size of each shred. |
| `elementVuln` | The part of `vulnExtra` that comes from elements' exposed, shared out in proportion to the summed extra damage taken. |

The identity that always holds (the test checks it for the fight, every tower, every enemy kind and every element, to
one part in a billion):

    raw + critExtra + vulnExtra - protected = shieldRaw + armour + health + overkill

The collector adds two figures to every row:

- `effective = shield + health`: what the enemies really lost. It is the same number the fight counts as
  `TowerView.dealt` and `FightStats.dealt` (tested). Overkill is never effective.
- `efficiency = effective / raw`. It can pass 1: crits, extra damage taken and shield multipliers add damage.

How the treatments are fixed, once for all:

- **Shields** count as effective damage (shield points removed), apart from health. A shield regained and taken again
  counts again: effective damage is what the enemy lost, every time it lost it.
- **Healing and regeneration** do not reduce what was dealt. They are counted on the enemy side (9.3). Damage that only
  undid a repair is still effective damage.
- **Repeated damage** (damage over time ticks, beam ticks, a zone's pulses) counts one hit per tick.
- A hit on an enemy already dead never happens in the pipeline. An effect queued at an enemy that died before it ran is
  counted apart (`lost.deadTargetEffects`, `lost.deadTargetDamage`).
- A shot that ends without hitting any enemy (a bullet that passed its target, a shell landing where its target no
  longer was, a missile whose target died) is a **miss**: `missed` and `missedDamage` (the damage it carried). What the
  shot set off where it ended (an explosion) is counted as that explosion's hits.
- Effects dropped by a loop guard or budget are counted by reason (`lost.dropped`, from `FightStats.droppedBy`), never
  as damage: an effect is dropped before its damage is known.

Rows exist by cause (`attack`, `repeat`, `projectile`, `chain`, `discharge`, `explosion`, `dot`, `zone`, `link`,
`effect`, `element`), by tower and cause, by tower and build source (primary, secondary, keystone, element), by enemy
kind (damage received), by element and how the element dealt it (`dot`, `direct`, `explosion`, `chain`, `health`,
`zone`), and FULL by tower and enemy kind and by tower and mechanic name (the same names as the damage meter:
`direct` for the plain attack).

The owner's categories (`damage.categories`) are sums of these rows:

| Category | Rows |
| --- | --- |
| direct weapon damage | causes `attack` and `repeat` |
| damage over time | causes `dot` and `link`, elements' `dot` |
| area damage | causes `explosion` and `zone`, elements' `explosion` and `zone` |
| chain damage | cause `chain`, elements' `chain` |
| triggered elemental damage | elements' `direct`, `explosion`, `chain`, `health` |
| percentage-health damage | elements' `health` (CAPPED_HEALTH_DAMAGE) |
| secondary projectiles | causes `projectile` and `discharge` |
| other | cause `effect` |
| critical hit damage | `critical.extra` (and `critical.hits`) |

"Damage prevented by resistance": the fight has no damage resistance besides protection, which is reported as
`protected`. The elements' class resistance acts on build-up (reported as `buildup.resisted`, 9.4) and inside the
capped health damage (already applied when the damage is asked: not separable).

## Towers (9.2)

| Field | Meaning |
| --- | --- |
| `attacks.performed` | The tower's own attacks plus its repeats (causes `attack`, `repeat`) that left (a fire hook did not cancel them). |
| `attacks.successful` | Of those, the ones that hit at least one enemy: a flying shot at its first hit, an instant line, bolt or beam tick when any enemy was on it, a shell when it hit anything where it landed. |
| `attacks.byCause` | The same per cause, including shots a mechanic launched (`projectile`: fragments, rockets ...). |
| `attacks.cancelled` | Attacks a fire hook cancelled (a capacitor storing, a salvo waiting). |
| `targets.acquired`, `switched`, `lost` | Target changes: a new target (from none or from another), from one to another, to none (it died or left range). |
| `time.firing`, `charging`, `noTarget`, `paused` | Seconds with a target and shooting, with a target but not shooting (wind-up, a held shot), without a target, standing still after a move. They add up to the seconds it stood (tested). |
| `damage`, `byCause`, `bySource` | Damage rows (above). FULL: `byEnemy`, `byMechanic`. |
| `effectiveDps` | `damage.effective` over the seconds it stood (measured). `sheetDps` is the sheet's direct DPS (theoretical). |
| `kills` | Its killing hits (damage it caused through its element counts as its own). |
| `threatEliminated` | Threat of what it killed plus `threatUnborn`: offspring never born because it killed the parent first. |
| `investment` | Gold (price and training; moving fees apart), level, weapon points by tree (primary lanes and forms' upgrades, the lent mastery, the pairing, keystones and synergies) and element points, by the model's own rule: every owned node's costs, a tree's free root nothing (also the weapon root `p:<weapon>/root`), the second weapon's gateway the rule's price. `points.weapon` equals the sheet's `pointsSpent` and `points.element` its `element.pointsSpent` (tested); experience settled and by source. |
| `efficiency` | `damagePerGold`, `threatPerGold`, `threatPerPoint`; null where the investment is 0. Never merged into one score. |
| `statuses` | Statuses it put on (below). |
| `blasts` | Weapon explosions it set off (`ctx.explode` that went off; cancelled ones and element explosions not counted): `count`, `enemies` hit in all (after the area cap, the excluded enemy left out), `perBlast` = enemies / count (null with none). |
| `fields` | Weapon fields it made (`ctx.zone`; one refused by the per-tower limit not counted): `count`, and `enemyTicks`, the enemies inside at each field pulse (after the area cap), summed. |
| `pushTiles` | Tiles its weapon pushes moved enemies back along the lane (after the boss rule's push budget). |
| `coverage` | FULL (null at totals), sampled every 6 ticks: `seconds` with at least one enemy inside its live range, `enemySeconds` inside it. |
| `progress` | Levels reached (time, wave) and every build step bought (node id at its first rank, `secondary:<weapon>`, `element:<element>`), with its kind (`form`, `synergy`, `keystone`, `secondary`, `element`, `lane` ...). |

A tower placed with the test control (`setLevel`) records the levels it was given at the time it was given them; its
investment is the gold it really paid (the runner adds the game's training quote where it wants one).

## Enemies (9.3)

By enemy id (archetypes, offspring, bosses), only kinds that appeared or were hit:

| Field | Meaning |
| --- | --- |
| `spawned`, `offspring` | Bodies spawned (offspring included) and how many of them were offspring. |
| `killed`, `escaped` | Killed, reached the gate. |
| `atGate` | Health and shield they still had at the gate, gate strength lost. |
| `secondsAlive`, `distance` | Averages per body: seconds alive and tiles walked along the lane (pushes and pulls do not count as walking). Bodies alive at the end count so far. |
| `inRange` | FULL, sampled every 6 ticks (0.1 s): average seconds per body inside at least one tower's live range. |
| `received` | The damage row of what they took. |
| `repair` | Healing by others received and prevented by the elements' healing cut; own regeneration received and prevented by the regeneration cut; shield regained and prevented. "Prevented" is what the repair would have given without the cut (after the repair cap and the maximum) less what it gave. |
| `statuses` | Statuses put on them: `stun` (one that took; immunity refuses), `slow` (a new slow or one whose strength changed by a point: the elements' quiet renewals are not counted again), `push`, `burn` (a new burn or damage-over-time stack; renewals not counted), `mark` (marks, exposed, shred), `element` (an element's status came on from off), `freeze`. |
| `released` | Offspring they released as parents. |
| `movementLost` | Tiles of walking lost to slows (`own speed x slow x time`) and to stuns and freezes (`own speed x time`). A boss's guard held back by its formation is not counted. |
| `threat` | Brought in, killed, escaped (see Threat). |

Leak damage is `atGate.gateLost`.

## Elements (9.4)

By element id, only elements that did something:

| Field | Meaning |
| --- | --- |
| `applications` | Applications of build-up: hits of a tower with the element, spreads, zones and explosions and chains that apply. |
| `buildup.asked`, `added`, `resisted`, `overflow` | Build-up asked for; added to meters; taken away by class resistance (champions and bosses); lost because the meter was full. `asked = added + resisted + overflow`. |
| `status.on`, `enemySeconds` | Times its status came on; enemy-seconds under its status (counted at every status tick of 0.25 s: exact to that step). |
| `status.maxMeter`, `maxStacks` | The fullest meter and the most stacks seen on one enemy. |
| `thresholds`, `deaths` | Threshold triggers run; deaths of enemies carrying its status. |
| `explosions`, `spreads`, `chains` | Counts and the enemies they reached. `spreads.byDepth[d]` counts spreads applied at propagation depth d; `maxDepth` the deepest. |
| `zones` | Ground zones made, renewed by a merge, zone-seconds alive, enemy-ticks inside (one per enemy per zone pulse), distinct enemies touched (at most 256 a zone), the zones' damage row. |
| `freeze` | Freezes that took and their seconds (after the boss rule). |
| `pull` | Pull orders given and tiles enemies were moved back. |
| `armourRemoved` | Its part of `elementShred`: damage regained through its shred. |
| `vulnerability` | Its part of `elementVuln`: damage added through its exposed. |
| `healingPrevented`, `regenerationPrevented` | What its healing and regeneration cuts held back (enemy repair and shield recharge). |
| `damage`, `damageBy` | Its damage row, in all and by how it was dealt. |

The enemy grouping is FULL, sampled every 30 ticks: the mean and largest number of other enemies within 1 tile of an
enemy (`grouping`). Slows are not attributed to an element: one slow holds an enemy at a time (the strongest wins), so
the movement lost to slows is reported per enemy kind, not per element. Run the same scenario with the element muted to
see what it adds.

## Threat (10.4, 12.4)

Every enemy carries the threat it was bought for, from the wave generator's own numbers:

- A wave's enemy: its group's `threat` (`WaveGroup.threat`: modifiers, tier and pack scale included; the formation's
  synergy factor is not, as the budget spends it apart).
- A boss: the boss's share of its wave's budget, less its guard's part; each guard carries an equal part of the guard's
  share. A Hive keeps its young's part as its offspring reserve.
- An enemy that can release offspring (Splitter, Carrier, Broodmother, Volatile, the Hive) carries its offspring part as
  a reserve, one share per child it can release (the runtime's count). An offspring brings no threat of its own: when
  it comes out it takes one share from its parent. Nothing is counted twice.
- A hand-made enemy (`FightTest.spawn`): `SpawnOpts.threat` if given, else the archetype's `unitThreat` with its
  modifiers and tier; a boss its first campaign wave's share of that wave's budget; an offspring 0.

The accounting (`threat`): `introduced = killed + unborn + dropped + escaped + remaining`, always (the test checks it
over waves 37 to 41 and 22 to 24, with Broodmothers, Carriers, Splitters, Medics and a boss):

- `killed`: bodies killed (an offspring's body carries its share).
- `unborn`: offspring parts of parents killed before releasing all of it (credited to the parent's killer).
- `dropped`: offspring the engine dropped (no room on the board for `OFFSPRING.wait` seconds).
- `eliminated = killed + unborn + dropped`.
- `escaped`: bodies that reached the gate, with what they could still release.
- `remaining`: enemies alive at close with what they can still release, and offspring still waiting to come out.
- `imbalance` is `introduced - eliminated - escaped - remaining` (0 up to rounding).

The per wave table (`waves`) has the same numbers by the enemy's wave, with the times the wave was sent and cleared.

## Economy (9.5)

`initial` (gold when the recorder began), `earned` by source (`kill`, `call` for the early-call bonus, `sell`, `test`
for the test control's `addGold`), `spent` by kind (`towers`: placing, `training`: training bought, the game's only
upgrade bought with gold, `moves`, `respec`), `remaining`. `initial + earned = spent + remaining` (tested). Skill points
are not gold in this game: specialisation and element expenditure are reported as points (`points`: primary, secondary,
pairing, keystones, weapon in all, element), summed over the towers. Experience: settled per tower (after the catch-up
multiplier), and by source before it (damage, kill, assist, the wave's pool, training). `unlocks` lists the first time
any tower reached levels 5, 8, 10, 12, 14, 20, 30, 40, a second weapon, a form, a synergy, an element.

## Performance (9.6)

`ticks`, `simSeconds`, `wallMs` (performance.now around each step; 0 where there is no clock), `msPerTick`,
`maxTickMs`, peaks of enemies, projectiles, weapon fields and links, element zones, statuses alive (FULL), actions run
in one tick, delayed actions, element triggers and deaths waiting, offspring waiting. Memory is not measured inside the
engine (`memory: null`): a browser has no portable figure; a runner may add the process's own.

## The state hash

`FightTest.stateHash()` hashes, by exact IEEE-754 bits, everything that decides what happens next: time, tick, wave,
gold, gate, the random generator's state, the next id, the run's flags and counters, the waves on the board, every
tower (place, level, experience, targeting, target, cooldowns, meters, build ranks, element, what is muted, every
mechanic's cooldowns and state), every enemy (health, shield, armour, position, lane offset, speed, statuses and their
timers, tags, burns, assists, ability state, repair history, boss phase and cycle, element meters, stacks, contributions,
freeze, pull and cuts), projectiles, weapon fields and links, delayed actions, element zones and the queues waiting.
It reads only. It costs about 0.1 ms with 70 enemies. It leaves out `frame()`'s leftover real time (not game state):
a game played through `frame()` and its replay through `step()` hash the same (tested). It is stable across runs and machines (the same engine, IEEE-754,
little-endian; numbers are hashed as bits, never printed).

## Muting

`f.mute(towerId, ['element'])` switches off every effect of the tower's element (build-up, statuses, triggers, zones,
elemental damage); `f.mute(towerId, ['cannon.blast'])` switches off weapon mechanics by id;
`f.mute(towerId, ['poison.rupture'])` element mechanics by id; `f.mute(towerId, [])` switches everything back on. An
unknown id is refused. The build, the sheet (stat bonuses its nodes give stay on it), the cost and the plain attack are
unchanged (tested: the same number of attacks, the same plain damage against a target that never dies). Test fights
only. The owner's brief section 11 comparison is: the same scenario with and without the mute, same seed.

## Projectile speeds (CONFIG)

The deliveries' numbers that were literals in `fight.ts` are in `PROJECTILES` in `src/rpg/sim/rules.ts`, with the same
values: `bulletSpeed` 30, `shellBase` 0.35, `shellSpeed` 9 (a shell flies `shellBase + distance / shellSpeed`
seconds), `missileTurn` 5, `missileTurnGrowth` 12. The fight reads the object at every use, so a changed value needs no
`syncRules()`. A missile's own speed is a sheet stat (`missile.speed`, default 16 range units).

## The limits of the owner's brief section 14, in the engine

Values as they stand in `src/rpg/sim/rules.ts` (`ELEMENT_LIMITS` is "LIM", the weapons' `LIMITS` and `CAPS`). The
brief's numbers are hypotheses; these are the game's.

| Brief | Kind | In the engine | Value |
| --- | --- | --- | --- |
| 14.1 | Maximum propagation depth | `ELEMENT_LIMITS.depth` (elements); `LIMITS.maxDepth` (weapon effects) | 4; 6 |
| 14.1 | Inherited potency per generation | `ELEMENT_LIMITS.spreadShare`: one generation passes on at most this share of its source's meter, in all | 0.8 |
| 14.1 | Most targets per trigger | `ELEMENT_LIMITS.spreadTargets`, `explosionTargets`, `chainJumps`; `LIMITS.areaTargets`, `chainJumps`, `pierce` | 8, 24, 8; 40, 10, 12 |
| 14.1 | Per-enemy cooldowns | `ELEMENT_LIMITS.spreadGuard`, `thresholdGuard`; per ability `cooldown`; `ctx.readyOn` | 0.25 s, 0.25 s |
| 14.2 | Most overlapping damage zones | `ELEMENT_LIMITS.zones.overlap` (per element, per enemy, per zone tick) | 2 |
| 14.2 | Most zones per tower | `ELEMENT_LIMITS.zones.perTower`; weapon fields `LIMITS.zonesPerTower` | 6; 8 |
| 14.2 | Most zones in all | `ELEMENT_LIMITS.zones.total` | 48 (elements only; weapon fields have no limit in all) |
| 14.2 | Duration and radius | `ELEMENT_LIMITS.zones.maxSeconds`, `maxR` | 15 s, 3 tiles |
| 14.3 | Combined movement reduction cap | `CAPS.slow` (the strongest slow holds, slows are not summed) | 0.6 |
| 14.3 | Freeze duration | no cap of its own: an element's freeze seconds (its data) under the boss rule (`STATUS_RULE.*.stun`) and the status-time multiplier | not in the engine |
| 14.3 | Freeze recovery window | `ELEMENT_LIMITS.freeze.immune` (or the boss rule's immunity if longer) | 3 s |
| 14.3 | Gravity: distance per tick, in a life, by class | `ELEMENT_LIMITS.pull.perTick`, `pull.budget`, `pull.resist`; weapons' push `STATUS_RULE.*.push` | 0.08 tiles; 4 / 2.5 / 1.2 / 0.5; 1 / 0.6 / 0.35 / 0.15; 2 / 1.2 / 0.6 / 0.3 |
| 14.3 | Gravity: displacement frequency | no limit of its own (a zone pulls at its pulse, `zones.every`, at least `minEvery`) | not in the engine |
| 14.3 | Enemies always progress | pulls only back, budgets by class; stun immunity after every stun (`STATUS_RULE.*.immune`) | 1 / 1 / 2 / 4 s |
| 14.4 | Maximum armour degradation | `CAPS.shred` (all shred together) | 0.75 |
| 14.4 | Combined vulnerability cap | `CAPS.damageTaken` (marks, exposed, amp, boss phases together) | +100% |
| 14.4 | Healing suppression cap | `ELEMENT_LIMITS.healCut`, `regenCut` | 0.75, 0.75 |
| 14.5 | Absolute damage cap | `ELEMENT_LIMITS.health.capHits` x the wave's reference hit, and `health.share` of maximum health a call | 20 hits, 0.1 |
| 14.5 | Boss resistance | `ELEMENT_LIMITS.health.resist`, build-up `ELEMENT_LIMITS.resist` | boss 0.15, champion 0.35; boss 0.4, champion 0.6 |
| 14.5 | Maximum-health scaling rule | `health.share` x maximum health, capped by `capHits` x `refHit(wave)` | as above |
| 14.5 | Limit on repeated percentage-health triggers | no limit of its own: what calls it decides (a status tick at most once per enemy per 0.25 s; threshold guards) | not in the engine |
| 14.5 | No complete immunity | `PROTECT_CAP` (protection at most), `STATUS_FLOOR`, `ARMOR_FLOOR` | 0.5, 0.5, 0.25 |

Missing kinds, not added: a limit of weapon fields in all, a cap on freeze seconds, a displacement frequency for
gravity, a per-enemy limit on repeated percentage-health damage, a movement cap that counts stuns and pulls with slows.
Each could be added with a default of "no limit", but a default of Infinity would not survive the configuration
registry's JSON snapshot (CONFIG), and none is needed to measure: the telemetry reports freeze seconds, pulled tiles,
health damage and movement lost, so a benchmark can show whether a limit is needed first.

## What it does not do

- Memory is not measured (above).
- Damage of dropped effects is unknown (counts only).
- Slows are not attributed to elements (one slow slot per enemy).
- Time in range, grouping and statuses alive are sampled (FULL only); everything else is exact, counted at the event.
- A hand-made enemy whose abilities are replaced after it spawned (`noAbilities`, `giveAbilities`) keeps the offspring
  reserve it was counted with: it stays in `remaining` (the identity still holds).
- It never draws a random number, never writes to the fight and never emits an event.

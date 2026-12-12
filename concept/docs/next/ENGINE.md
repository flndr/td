# ENGINE: how the owner's enemy system fits the fight, and what it costs

The ENGINE agent's report for the design round (2026-12-12). Read with `BRIEF.md` and the owner's specification
(`../BFG_ENEMY_SYSTEM_OWNER_SPEC.md`, "the spec"). Nothing in the game was changed. Data for the preview page:
`data/engine.json` (the gap table, the phases, the risks; it agrees with sections B and E).

Measured numbers say "measured" and name the script (scratch scripts in
`/tmp/claude-0/s/158573741181/scratchpad/next/engine/`); everything else is an estimate.

---------------------------------------------------------------------------------------------------------------

## A. What exists today

### A1. Enemy kinds and their fields

- `src/rpg/sim/contract.ts`: `EnemyKind` = `mite | runner | swarmling | brute | shield | splitter | healer | champion
  | boss`; `EnemyRank` = `normal | elite | champion | boss`; `EnemyView` (id, alive, kind, rank, wave, x, y, hx, hy,
  r, d, walk, hp, maxHp, shield, maxShield, armor, status bits, charge, lock, flash, speed).
- `src/rpg/sim/rules.ts` `KINDS: Record<EnemyKind, KindDef>`; `KindDef` = hp weight, gold weight, `w` (wave-budget
  weight), `r` radius, `speed` (tiles/s), `armor` (share of `refHit(wave)`), `shield` (share of health), `split`
  (mites on death), `heal` (share of max health per second to neighbours), `gate` (gate cost on leak), `from` (first
  wave), `pack`. There is no archetype object, no family, no ability list, no art reference: behaviour is switched
  by these numbers inside `fight.ts`.
- Runtime: `fight.ts` class `En` (pooled in `enPool`): the view fields plus `def`, `off` (lane offset), `speed`,
  `gold`, `xpWorth`, `xpPerHp`, stun/slow/push state, `shieldAt` (last hit), `healT`, `healedAt`, 16 tag slots
  (`tKey/tSrc/tVal/tUntil`, typed arrays), `burns[]` (at most 16), 6 assist slots, `riderXp`, `run` (its wave).
  `big` (r >= 0.2) and `statusClass()` map rank and size to the boss rule.
- `spawnEnemy` (fight.ts): health x `difficulty`, a spread (`SPREAD`: health x 0.7..1.3, speed x 0.8..1.2) for normal
  enemies, then the elite roll; `armor = def.armor * refHit(wave)`, `speed = def.speed * speedScale(wave) * spread`,
  shield = `def.shield * hp`.

### A2. The defences and abilities as they are

| Thing | Where | How it works |
|---|---|---|
| Armour | `fight.ts resolve` | Flat cut per hit AFTER marks and BEFORE the shield: `a = armor x (1 - min(0.75, shred)) x (1 - min(1, armorIgnore))`, `dmg = max(dmg - a, dmg x ARMOR_FLOOR)`, floor 0.25. Skipped for causes `dot`, `zone`, `link` (`DOT_LIKE`): burns, fields and tethers ignore armour entirely. Beam ticks are cause `attack`: armour per tick, so the Beam's tick rate decides how much armour costs it. |
| Shield | `resolve`, `moveEnemies` | Absorbs `dmg x shieldMult` (min 0.01), overflow `dmg - absorbed / shieldMult` goes to health. Armour has already been taken off, so armour protects the shield too (the spec says it must not). Regenerates `SHIELD.regen` 25%/s after `SHIELD.delay` 3 s without a hit (`shieldAt`), in `moveEnemies`, same numbers for every kind. |
| Healing | `fight.ts healers` | Every 0.5 s per healer (random phase, skipped while stunned): `query(HEAL.radius 1.3)`, every damaged neighbour except itself, at most once per `HEAL.gap`, gets `maxHp x heal x 0.5`, capped at max. No target limit, no priority, every target in range. |
| Splitting | `kill`, `releaseSplits` | On death a splitter queues `def.split` (4) riders, each with half its max health / 4, gold 0, experience `riderXp`; released AFTER the tick's action queue (`step`: `runActions` then `releaseSplits`), so the hit that killed the parent never reaches them. Riders are `mite` (speed 0.8 > splitter 0.64: they speed up at once), placed at `d + (k - 1.5) x 0.12`: two of four AHEAD of the parent. Dropped silently (gold and experience lost) when 450 are alive. |
| Elites | `spawnEnemy`, `ELITE` | 6% of normal enemies, rolled at spawn from the fight's rng: x3 health, x3 gold. Not in the preview (rolled after it). |
| Champion | `waves.ts makeWave`, `CHAMPION` | Its own kind and sprite ("Walker"): every 10th wave 1 + floor(w/40) champions, each 12% of the wave's health, armour 0.25. |
| Boss | `makeWave`, `BOSS`, `bossShare` | Every 10th wave (the `contract.ts` comment "every 30th" is stale): one "Harvester", health `bossShare(w)` (0.6 to 5) x the wave's health, armour 0.3, gate cost 25. No abilities. |
| Boss rule | `STATUS_RULE` | stun x, immunity after a stun, slow x, push budget by class `normal / large / champion / boss`. The only "status resistance" today. |

### A3. Statuses and tags

- Status bits (`contract.ts ST_*`): stunned, slowed, burning, marked, exposed, shredded, charged, locked, pushed,
  shielded, linked, resisting. Refreshed in `refreshStatus` every tick.
- `stunE` (boss rule, immunity window), `slowE` (strongest wins, cap `CAPS.slow` 60%, boss rule), `pushE` (lifetime
  push budget), `burnE` (one per mechanic per tower per enemy, stronger dps and longer time win), `dotE` (stacks per
  name per tower, at most `stacks`), all damage over time ticked every 15 ticks (`dotStep`, 0.25 s), cause `dot`.
- Tags (`registry.ts defineTag`): per-enemy values, per tower or shared, roles `mark` (+damage from this tower),
  `exposed` (+damage from all), `shred` (armour x (1 - v)), `none`; threshold `max` calls `full` hooks. 16 slots,
  oldest-ending evicted.

### A4. The damage pipeline (`fight.ts resolve`), in order

1. preHit hooks of the tower (may change amount, crit, armorIgnore, shieldMult, amp).
2. Crit roll (cap 100%), x critMult.
3. Extra damage taken: marks of this tower + exposed of all + the hit's `amp`, summed, ONE cap +100% (`CAPS.damageTaken`).
4. Armour (shred capped 75%, then armorIgnore, floor 25%), skipped for `dot | zone | link`.
5. Shield (x shieldMult), overflow to health; `shieldAt = time` (even for a hit that did not touch the shield).
6. Health, credit: tower `dealt`, `dealtBy`, damage meter by `BuildSource`, experience by `xpPerHp`, assist slot.
7. `hit` event (at most 64 per tick), kill (gold, kill experience, shared pool, assists, splits queued, links cut,
   `kill` event), hit/crit hooks, death hooks of towers with a per-tower tag, kill hooks.

Effects are queued (`newAction`, `runActions`), never recursive; depth 6, budgets in `LIMITS`.

### A5. Targeting and switching (`fight.ts towerStep`, `pick`, `pickPlain`)

- Modes `first` (largest `d`), `last`, `strong` (largest hp + shield), `near`, `thickest` (most others within 1
  tile, among the first 48 in range; offered to `AREA_WEAPONS` cannon, missile, arc only).
- Every tick: tick hooks; then `aim` hooks (the first mechanic with an opinion wins: Cannon, Missile, Railgun, Gunner
  and Beam pairings have them); else keep the current target if `ctx.hold(true)` (Fixation, Lock On) or the
  `thickest` re-judge timer (0.25 s) runs; else `pick` by mode, EVERY TICK. A target change calls `retarget` hooks
  with `died | left | switched`; the Beam's heat (`beam.focus`) and Lock reset there.
- Firing: `cd` counts down, at most 2 shots per tick, rate capped at 40/s; an idle tower keeps `cd` at >= 0, so the
  first shot at a new target goes out at once. The head turns instantly (`t.angle = atan2`). No charge-up, turn
  speed, minimum range or acquisition delay exists in the core; a "charge" is a mechanic that cancels shots
  (`shot.cancel`, activity `charging`: capacitors, salvos).
- Projectiles in flight keep their own target (`Pj.target/targetId`); they only turn to another enemy when theirs
  dies and the shot has `retargets` (nearest or strongest within `reach`), or carry on after a kill (`carry`).
  Homing missiles whose target died explode where they are; straight bullets fly on and miss.
- Instant deliveries: `line` (railgun) hits everything on the segment up to 1 + pierce; `bolt` and `beam` hit the
  target, then pierce behind it. The beam is a `LinkImpl` kept alive 0.2 s past its last tick.

### A6. Waves (`waves.ts makeWave`, `rules.ts`)

- `makeWave(w)` depends on the wave number only (`Rng(w x 7919 + 13)`), not on the run's seed: every run sees the
  same waves, and the preview (`FightView.nextWave()` = the cached `WaveDef`) is exactly what arrives, except elites.
- Themes `mixed | rush | horde | heavy | boss`: shares of a count budget `waveBudget(w) = 8 + 4.6w + 0.03w^2` divided
  by kind weight `w`, capped by `maxCount(w)` (20 at wave 1, 420 from wave 80). Health is NOT per kind: the wave's
  total `waveHp(w)` (20 s of the expected board's DPS x `DIFFICULTY`, x1.05 a wave past 100) is spread by `KINDS.hp`
  weights. Gold `waveGold(w)` spread by gold weight; experience `waveXp(w)` by health.
- Schedule: each group in bursts of `pack` (0.04 s apart) spread evenly over `dur` (10 + 0.3w s, at most 30).
- `WavePreview` = wave, kind (`normal | champion | boss`), theme, groups `{kind, count}[]`, gold. The shell
  (`src/rpg/game/dock.tsx WaveBar`) prints "Next: wave N · boss · 12s" and the first three groups as raw ids
  ("40 mite · 6 brute"). `hud.tsx` shows the boss bar from the renderer's `boss()`.
- Sending: `sendWave` snapshots the board first (for saves), countdown = last spawn + `WAVE_GAP` 4 s; the timer
  waits while more than `ROAD` (25% of the next wave, at least 20) are alive; calls refused with 2 waves still
  spawning or 300 alive. `spawnStep` holds while `HARD_CAP` 450 are alive.

### A7. Performance

- Fixed tick of 1/60 s (`TICK`); `frame()` runs at most 8 ticks a call and drops the rest (a slow phone runs slower,
  never faster than real time): ability timers in fight seconds are already frame-rate independent.
- Spatial index: YES. `bucket()` rebuilds a per-tile grid (10 x 14 = 140 buckets, counting sort, no allocation) once
  per tick after movement; `query` (circle), `segment`/`capsule` (lines, flying shots), `pickPlain` scan only the
  tiles in the box. Enemies above row 0 are tested from `offBoard`.
- Caps: `HARD_CAP` 450 alive, `maxCount(w)` <= 420 per wave, `LIMITS.areaTargets` 40 per explosion or zone tick (the
  nearest first), 1500 projectiles, chain 10 jumps, pierce 12, 96 actions per tower and 4000 per tick, 64 hit events
  per tick. Enemies, projectiles and actions are pooled; zones and links are not.
- Measured (`bench.ts` calls `scripts/rpg-bots.ts benchFullLoad`: 30 towers at level 40 with full builds of every
  weapon, 450 enemies, every mechanic): **0.42 to 0.50 ms per tick mean, p99 1.2 to 1.7 ms** on this machine (the
  code's stated budget: 2 ms). Enemies without towers cost 0.03 ms a tick (450) and 0.05 ms (900).
- Measured (`aura.ts`): a 1.5-tile neighbour query for EVERY one of 450 enemies costs 0.17 ms (about 50 neighbours
  each: the lane is dense); for one enemy in six (supports) 0.03 ms; at 900 enemies 0.57 ms and 0.10 ms.

### A8. Saves (`fight.ts snapshot`, `save`, `restore`)

`FightSave` v1 holds the board between waves only: seed, rng, time, wave, gold, gate, towers (ranks, secondary,
targeting, meter ...). During a wave `save()` returns the snapshot taken when the oldest wave on the lane was sent;
loading replays that wave from `makeWave`. No enemy is ever saved, so enemy runtime state never reaches the save
format. `restore` accepts any `targeting` string (no check).

### A9. Drawing enemies

- `src/rpg/art/world.ts` (generated by `art/rpg/world/bake.ts`): one atlas per kind (`WORLD_ART.units[kind]`: 8 or 16
  facings, walk frames, shadow atlas, `ppt` 234) and `boss`. 1.67 MB of images in all; the boss atlas alone is
  2992 x 2877 px (828 KB file, about 34 MB decoded).
- `src/rpg/view/world.ts` maps `EnemyKind -> WUnit` (falls back to the old game's art); `view.ts` draws sprites by
  `e.kind`, ground statuses (slow, resisting, charge), overhead statuses (shield ring by shield share, burning,
  stunned, marked, locked), health bars (thin, only when hurt; in a crowd of more than 40 only elites, champions,
  bosses and the front enemies; rank shown as chevrons), and thins effects by `crowd`.

---------------------------------------------------------------------------------------------------------------

## B. The gap table

Status: **exists** (usable as is), **change** (exists but must change), **new**. Size: S under a day of an agent's
work, M one to three days, L more. "Where" is the file and function that changes or the new file proposed in C.
The same rows are in `data/engine.json`.

### B1. Archetypes (section 3)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Grunt | change | rules.ts KINDS.mite -> data/enemies.ts | S | Rename and rebase (spec: 100% / 100%); art id stays `mite` until new art. |
| Swarm | change | KINDS.swarmling | S | 10% health, 120% speed; counts capped (see C9). |
| Runner | change | KINDS.runner | S | Today 300% speed, spec 250%. |
| Juggernaut | new | data/enemies.ts | S | Numbers only (800% health, 40% speed); new art. |
| Bulwark | change | KINDS.brute | S | High armour; depends on the new armour rules (C4). |
| Sentinel | change | KINDS.shield, moveEnemies | S | Shield regen becomes an ability with its own delay and rate. |
| Revenant | new | abilities/regen.ts | S | Needs the `regen` ability. |
| Phantom | new | abilities/cloak.ts, targeting | M | Cloak cycle plus every selection path must skip it (C6). |
| Splitter | change | kill, releaseSplits | S | 2 to 3 offspring, behind the parent, speed override. |
| Carrier | new | abilities/spawnOnDeath.ts | S | 6 to 12 offspring via the same ability. |
| Broodmother | new | abilities/spawnPeriodic.ts | M | Spawns behind itself, interval, maximum, stops on death; threat and reward accounting. |
| Medic | change | healers -> abilities/heal.ts | S | Target cap, priority, amount per archetype, never itself. |
| Guardian | new | abilities/aura.ts, resolve | M | Protection aura: the new resistance step, non-stacking. |

### B2. Defences (section 5)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Health | exists | En.hp, resolve | S | Nothing to do beyond per-archetype share of the wave's Grunt health. |
| Armour, flat per hit with floor | change | resolve | M | Moves AFTER the shield (protects health only); continuous-damage rule (C4.3); penetration as a core stat. |
| Armour penetration | change | Shot.armorIgnore, railgun.armorPen | S | Exists as a share; becomes core stat `armorPen` read by the core for every weapon. |
| Energy shield | change | resolve, moveEnemies, SHIELD | S | Per-archetype delay and rate; armour no longer protects it; shield multiplier as a core stat. |
| HP regeneration | new | abilities/regen.ts | S | Never above max; optional pause after a hit. |
| Damage resistance (capped) | new | resolve, En.resist, RESIST | S | By cause group, one total cap. |
| Status resistance | change | STATUS_RULE, stunE, slowE, burnE, dotE, tagSet | S | Per-enemy duration multiplier and slow multiplier, floors so never immune. |

### B3. Reusable abilities (section 15)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Ability framework | new | sim/enemies/abilities.ts, step | M | Registry like mechanics, fixed-cadence pulses, per-enemy state slots. |
| Shield regeneration | change | moveEnemies -> abilities/shieldRegen.ts | S | Same maths, parameters per archetype and modifier. |
| Health regeneration | new | abilities/regen.ts | S | Cheap arithmetic every 15 ticks. |
| Cloaking | new | abilities/cloak.ts + targeting | M | Timer cycle with a warning; selection excludes cloaked. |
| Spawn on death | change | kill/releaseSplits -> abilities/spawnOnDeath.ts | M | Generic child spawner with the section 8 rules. |
| Periodic spawning | new | abilities/spawnPeriodic.ts | M | Same child spawner, timer and cap. |
| Area healing | change | healers -> abilities/heal.ts | S | Cap, priority, cadence. |
| Protection aura | new | abilities/aura.ts | S | Writes max aura resistance into covered enemies at 4 Hz. |
| Defensive phase transitions | new | abilities/phases.ts | M | Health or time triggered steps that set defences; bosses. |

### B4. Modifiers and tiers (section 9)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Reinforced | new | data/enemies.ts MODIFIERS | S | health x |
| Accelerated | new | MODIFIERS | S | speed x; never on offspring; capped with durability (compat). |
| Hardened | new | MODIFIERS | S | armour + |
| Energized | new | MODIFIERS | S | shield + (adds shieldRegen if absent) |
| Regenerative | new | MODIFIERS | S | adds regen |
| Resistant | new | MODIFIERS | S | status durations x |
| Unstoppable | new | MODIFIERS | S | slows x |
| Volatile | new | MODIFIERS | S | adds spawnOnDeath; never on offspring or spawners |
| Compatibility rules | new | sim/waves/compat.ts | S | Data-driven exclusions plus hard engine rules (offspring, invulnerability bound). |
| Tiers Normal / Enhanced / Elite / Champion | change | spawnEnemy ELITE, makeWave CHAMPION | M | Decided by the generator, not rolled at spawn; Champion becomes a tier, not a kind. |
| Modifier visuals | new | view/view.ts | M | One badge per modifier, shapes not colour; thinned in crowds. |

### B5. Waves (sections 10, 11, 12, 14)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| 12 formations (data) | new | data/formations.ts | M | Engine needs the shape; WAVES writes the content. |
| Formation features (distribution, modifiers, order, group size, intervals, delays, minimum wave, budget share) | new | sim/waves/generate.ts | M | All fields of EnemyFormation (C1). |
| Threat budget and ThreatEvaluator | new | sim/waves/threat.ts | M | Cost from health, armour, shield, speed, regen, support, offspring, modifiers. |
| Step 1 budget per wave | new | ProgressionConfig.budget | S | Knot curve like DIFFICULTY. |
| Step 2 unlocked archetypes | change | KINDS.from -> ProgressionConfig | S | |
| Step 3 unlocked modifiers | new | ProgressionConfig | S | |
| Step 4 select formation | new | generate.ts | S | Seeded weighted pick; "introduce one mechanic alone first" rule. |
| Step 5 allocate budget to groups | new | generate.ts | S | |
| Step 6 compatibility | new | compat.ts | S | |
| Step 7 spawn schedule | change | makeWave schedule | S | Groups, intervals, delays instead of even bursts. |
| Step 8 validation | new | generate.ts validate | S | Count, alive, spawn rate, offspring caps; repair, not reject. |
| Step 9 preview | change | contract WavePreview, dock.tsx WaveBar | M | Formation name, counts, elites, modifiers, boss, defences. |
| Progression model (100 waves, 7 phases) | new | data/progression.ts | M | Engine: the config shape; WAVES: the content. |
| Endless after wave 100 | change | waves, FightView | S | Same generator past 100; a "campaign won" event. |
| Enemy information (tap an enemy) | new | FightView.enemyAt, EnemyView fields, a panel in game/ | M | Name, health, shield, armour, speed, modifiers, statuses, abilities, offspring. |

### B6. Targeting (section 7)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| First | exists | pickPlain | S | |
| Last | exists | pickPlain | S | |
| Strongest | exists | pickPlain `strong` | S | Keep id `strong` (saves); label "Strongest". |
| Weakest | new | pickPlain | S | Lowest hp + shield. |
| Fastest | new | pickPlain | S | Highest current speed (after slows). |
| Support | new | pickPlain | S | Archetypes with a `support` flag (Medic, Guardian, Overlord); fallback First. |
| Shielded | new | pickPlain | S | Shield > 0, most shield first; fallback First. |
| Armoured | new | pickPlain | S | Highest effective armour; fallback First. |
| Fallback rule | new | pick | S | Specialised modes fall back to First in the same scan (no second pass). |
| Switching (charge-up, travel, focus) | change | towerStep | M | Re-pick at 4 Hz with keep-if-still-valid, sticky while charging or holding (C5). |
| Cloak in targeting | new | pick, aim results, nearestFresh, runChain nextOf, ctx selection queries | M | C6. |
| Near, Thickest | exists | pick | S | Not in the spec; owner question F3. |

### B7. Spawning rules (section 8)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| 1 never fast runners | new | spawnChild | S | Child archetype must have `child: true` and speed <= 1.0 Grunt. |
| 2 normal or reduced speed | change | releaseSplits | S | Speed override in the ability, never inherited from Swarm. |
| 3 no sudden acceleration | new | spawnChild, moveEnemies | S | Child starts at the parent's current speed, eases to its own over 1 s. |
| 4 at or behind the parent | change | releaseSplits | S | Today two of four riders spawn ahead. |
| 5 no invulnerability | exists | | S | Nothing grants it; a test guards it. |
| 6 offspring never spawn | change | spawnChild | S | `En.child` strips spawn abilities and Volatile, generically. |
| 7 maximum configurable | change | ability params | S | Today a fixed 4. |
| 8 offspring in the threat budget | new | threat.ts | S | |
| 9 immediately targetable | exists | releaseChildren | S | Listed at the end of the tick, bucketed and targetable next tick (1/60 s). |
| 10 visual feedback | new | event `spawnChild`, view | S | |
| Death ordering (killing attack does not hit offspring) | exists | step: runActions then releaseSplits | S | Keep and test; extend to every child spawner. |
| Reward accounting for offspring | change | kill, riderXp | S | Children pay no gold; their experience is the parent's share; periodic spawns too. |
| Offspring at the alive cap | change | releaseSplits | S | Today dropped silently; reserve room instead (C9). |

### B8. Bosses (section 13)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Boss slot every 10th wave | exists | makeWave, BOSS | S | Five bosses replace or join the Harvester (WAVES decides which wave). |
| Leviathan (armour layers) | new | phases (by health) | M | Each layer = a phase step with armour; layer break event. |
| Hive (production) | new | spawnPeriodic + budget | S | Same ability as the Broodmother, bigger budget. |
| Aegis (shield phases) | new | phases (by time) + shieldRegen | M | Shielded / exposed cycle, predictable timer shown. |
| Overlord (escort, heal, protect) | new | aura + heal + boss formation | S | Reuses support abilities; never targets towers. |
| Colossus (health phases) | new | phases (by health) | M | Armour, shield, regen in turn. |
| Boss art (five) | new | art/rpg/world | L | Art agent; memory budget (C9). |

### B9. Engine items the spec implies

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Static vs runtime separation | change | KINDS + En -> EnemyArchetype + En | M | |
| Spatial index | exists | bucket, query | S | Per-tile grid, rebuilt per tick. |
| Area query cap | exists | LIMITS.areaTargets | S | |
| Pooling | exists | enPool, pjPool, actPool | S | Zones and links not pooled (S, optional). |
| Ability cadence (not per frame) | new | abilityStep | S | |
| Concurrent cap | exists | HARD_CAP | S | |
| Performance bench with abilities | change | scripts/rpg-bots.ts benchFullLoad | S | Mix new archetypes into the 450. |
| Save format | change | FightSave | S | Optional fields only, no version bump (C8). |
| Per-archetype art | change | view/world.ts, view.ts | M | Draw by `e.art`, not by kind. |
| Events for abilities | new | contract FightEventType | S | `ability`, `spawnChild`, `phase`, `cloak`. |

### B10. Per-weapon attributes and elements (section D)

| Item | Status | Where | Size | Note |
|---|---|---|---|---|
| Fire rate, damage per hit, range, crit | exists | sheet, towerStep | S | |
| Charge-up time | new | towerStep, core stat `charge` | M | Telegraphed, target held while charging. |
| Turn speed | new | towerStep, core stat `turn` | S | |
| Projectile speed | change | fire, BULLET_SPEED, SHELL_SPEED | S | One core stat `shotSpeed`; missile.speed stays. |
| Minimum range | new | pick, core stat `minRange` | S | |
| Acquisition delay | new | towerStep, core stat `acquire` | S | |
| Armour penetration | change | core stat `armorPen` | S | |
| Shield multiplier | change | core stat `shieldMult` | S | Shot.shieldMult exists, nothing sets it. |
| Element statuses (burn, corrosion, shock, frost) | exists | burnE, dotE, tags, slowE, stunE | S | The parts exist; the element designer composes them. |
| Element in the damage meter | new | TowerMeter, BuildSource | S | Fourth source `element`. |
| Element step in the build | change | model, contract NodeKind | M | A node kind `element` keeps saves and replay unchanged. |

---------------------------------------------------------------------------------------------------------------

## C. The technical design

### C0. Principles and file layout

- **Data** in `src/rpg/data/` (what an enemy IS: archetypes, modifiers, formations, progression), the same way the
  weapons are data. **Run-wide numbers** in `src/rpg/sim/rules.ts` (caps, cadences, armour rules). **Behaviour** as
  hooks in `src/rpg/sim/enemies/abilities/<ability>.ts`, registered like mechanics. No `if (kind === ...)` in the core.
- `fight.ts` (2676 lines) is split FIRST, so parallel agents do not edit one file:
  `sim/enemies/core.ts` (En, spawn, move, child spawner, ability dispatcher), `sim/damage.ts` (resolve, kill,
  statuses), `sim/targeting.ts` (pick, modes, switching), `sim/waves/` (`threat.ts`, `generate.ts`, `compat.ts`,
  `validate.ts`; `waves.ts` re-exports `makeWave`). `fight.ts` keeps the loop, deliveries, actions, commands.
- Types go into `src/rpg/sim/contract.ts` as a new section "5. ENEMIES" (the shell and the book read them).

### C1. Data shapes

```ts
// ---- src/rpg/sim/contract.ts, section 5 ----
export type EnemyId =
  | 'grunt' | 'swarm' | 'runner' | 'juggernaut' | 'bulwark' | 'sentinel' | 'revenant' | 'phantom'
  | 'splitter' | 'carrier' | 'broodmother' | 'medic' | 'guardian'
  | 'spawnling'                                   // offspring-only archetypes (WAVES/COMBAT name them)
  | 'leviathan' | 'hive' | 'aegis' | 'overlord' | 'colossus';
export type EnemyKind = EnemyId;                  // the old name stays as an alias for the shell
export type EnemyFamily = 'standard' | 'heavy' | 'energy' | 'spawner' | 'support' | 'boss';
export type ModifierId = 'reinforced' | 'accelerated' | 'hardened' | 'energized' | 'regenerative' | 'resistant' | 'unstoppable' | 'volatile';
export type EnemyTier = 'normal' | 'enhanced' | 'elite' | 'champion' | 'boss';
/** Damage groups for resistance: by the cause of the hit. */
export type ResistGroup = 'all' | 'area' | 'dot';   // area = explosion | zone; dot = dot | link

/** One reusable behaviour with its parameters (the implementation lives in sim/enemies/abilities/<id>.ts). */
export type EnemyAbility =
  | { id: 'shieldRegen'; delay: number; perSecond: number }                 // share of max shield per second
  | { id: 'regen'; perSecond: number; pause?: number }                     // share of max health per second; pause after a hit
  | { id: 'cloak'; visible: number; hidden: number; warn: number }          // seconds; warn = telegraph before hiding
  | { id: 'spawnOnDeath'; child: EnemyId; count: number; hpShare: number; speed: number; spacing: number }
  | { id: 'spawnPeriodic'; child: EnemyId; every: number; first: number; max: number; hpShare: number; speed: number }
  | { id: 'heal'; radius: number; every: number; share: number; targets: number }   // never itself (engine rule)
  | { id: 'aura'; radius: number; resist: number }                          // damage resistance for others in radius
  | { id: 'phases'; by: 'health' | 'time'; loop: boolean; steps: readonly PhaseStep[] };
export type AbilityId = EnemyAbility['id'];

export interface PhaseStep {
  /** by 'health': the step starts when health falls to this share (1, 0.66, 0.33); by 'time': its length in s. */
  at: number;
  name: string;                                  // shown and announced: "Armour layer 2"
  armor?: number; shield?: number; regen?: number; resist?: number; speed?: number;   // archetype units, replace
  abilities?: readonly EnemyAbility[];           // switched on for this step only (e.g. spawnPeriodic)
}

export interface EnemyArchetype {
  id: EnemyId;
  name: string;                                  // player-facing, British spelling
  family: EnemyFamily;
  line: string;                                  // one plain sentence for the preview and the info panel
  /** Relative to the Grunt of the same wave: health 1 = 100% (spec section 4), speed 1 = Grunt speed. */
  hp: number;
  speed: number;
  /** Armour as a share of the wave's reference hit (as KINDS today); shield as a share of health. */
  armor: number;
  shield: number;
  resist?: Partial<Record<ResistGroup, number>>;
  /** Status durations x (1 - statusResist); slow share x (1 - slowResist). Both capped (RESIST.status). */
  statusResist?: number;
  slowResist?: number;
  /** Status class for the boss rule (STATUS_RULE). Default 'large' when radius >= 0.2, else 'normal'. */
  bulk?: 'normal' | 'large' | 'boss';
  radius: number;
  gold: number;                                  // gold weight in its wave
  gate: number;                                  // gate cost on a leak
  threat: number;                                // base threat cost (ThreatEvaluator adds abilities, offspring, mods)
  abilities: readonly EnemyAbility[];
  /** Modifiers it may carry (compat rules still apply); [] = never modified. */
  mods: readonly ModifierId[];
  /** Picked by the Support targeting mode. */
  support?: boolean;
  /** Only ever spawned as offspring (never placed by the generator). Offspring archetypes must have speed <= 1. */
  child?: boolean;
  pack: number;                                  // default group size
  art: string;                                   // atlas id in WORLD_ART.units ('mite' until new art)
}

export interface EnemyModifier {
  id: ModifierId;
  name: string; line: string; glyph: string;     // shown as a badge shape, never colour alone
  /** Changes to the archetype's numbers. */
  mods: readonly { stat: 'hp' | 'speed' | 'armor' | 'shield' | 'statusResist' | 'slowResist'; op: 'add' | 'mul'; value: number }[];
  /** An ability it adds (Regenerative: regen; Volatile: spawnOnDeath; Energized: shieldRegen if none). */
  adds?: EnemyAbility;
  /** Threat x this (after the archetype's own cost). */
  threat: number;
  /** Never together with these, never on these families, never on archetypes with these abilities. */
  excludes?: readonly ModifierId[];
  notFamilies?: readonly EnemyFamily[];
  notWith?: readonly AbilityId[];
}

export interface FormationGroup {
  /** One archetype among these (unlocked ones only), chosen by the seeded rng. */
  pick: readonly EnemyId[];
  /** Share of the formation's threat budget. */
  share: number;
  /** Enemies per group [min, max], seconds between enemies inside a group, seconds after the group. */
  size: readonly [number, number];
  every: number;
  gap: number;
  /** Spawn order: groups with a lower order come first; equal orders interleave. */
  order: number;
  /** Modifier pressure: the chance that one enemy of this group gets a higher tier (ProgressionConfig says how many mods). */
  tierBias?: number;
}

export interface EnemyFormation {
  id: string; name: string; line: string;        // "Phalanx": "Armoured walkers behind shield bearers."
  from: number;                                  // minimum wave
  to?: number;
  weight: number;                                // pick weight among eligible formations
  groups: readonly FormationGroup[];
  /** Threat x this for the formation's synergy (Convoy: Medics with Juggernauts cost more together). */
  synergy?: number;
  boss?: EnemyId;                                // boss formations: the boss and its escort
}

/** Knots [wave, value], straight between knots, flat outside (rules.ts knot()). */
export type Curve = readonly (readonly [number, number])[];

export interface ProgressionConfig {
  /** Threat budget of wave w. */
  budget: Curve;
  /** Health of ONE Grunt at wave w is derived so that a wave of pure Grunts filling budget(w) has waveHp(w): the
   *  balance anchor of today stays (gruntHp(w) = waveHp(w) / budget(w) x grunt.threat). */
  phases: readonly {
    from: number; name: string;
    unlock: readonly EnemyId[]; mods: readonly ModifierId[]; formations: readonly string[];
    /** Share of placed enemies at each tier, and modifiers per tier [min, max]. */
    tiers: Readonly<Record<'enhanced' | 'elite' | 'champion', number>>;
    modCount: Readonly<Record<'enhanced' | 'elite' | 'champion', readonly [number, number]>>;
  }[];
  bosses: readonly { wave: number; id: EnemyId; formation: string }[];
  bossEvery: number;                             // past the list (endless)
  campaign: number;                              // 100: "campaign won" after it, endless beyond
  /** Hard limits the generator repairs to (never exceeded). */
  limits: { perWave: Curve; alive: number; perSecond: number; offspringPerWave: number; reserve: number };
}

/** What the generator makes (replaces WaveDef). Deterministic from (wave, generator version). */
export interface SpawnSpec {
  t: number; id: EnemyId; tier: EnemyTier;
  mods: number;                                  // bit i = MODIFIER_IDS[i]
  hp: number; gold: number; xp: number;          // before the spread
  group: number;
}
export interface WaveDefinition extends WavePreview {
  readonly spawns: readonly SpawnSpec[];
  readonly dur: number; readonly hp: number; readonly xp: number;
  readonly threat: number;
}
export interface WavePreview {
  readonly wave: number;
  readonly kind: 'normal' | 'boss';
  readonly formation: string;                    // name, e.g. "Phalanx"
  readonly groups: readonly { id: EnemyId; count: number; enhanced: number; elite: number; champion: number; mods: readonly ModifierId[] }[];
  readonly offspring: number;                    // the most offspring the wave can release
  readonly defences: readonly ('armour' | 'shield' | 'regen' | 'cloak' | 'heal' | 'aura' | 'spawn' | 'phases')[];
  readonly boss: EnemyId | null;
  readonly gold: number;
  readonly threat: number;
  readonly theme?: string;                       // kept for the old screens until they move
}
```

`EnemyView` gains (all read-only, no allocation): `arch: EnemyId`, `art: string`, `tier: EnemyTier`, `mods: number`,
`child: boolean`, `resist: number` (total, after aura, capped), `regen: number` (per second), `cloak: number` (0
visible .. 1 hidden, for alpha), `phase: number`, `abilities: readonly AbilityId[]` (the archetype's, a shared
array). Status bits added: `ST_CLOAKED`, `ST_PROTECTED` (inside an aura), `ST_HEALED` (healed in the last 0.5 s),
`ST_REGEN` (regenerating now), `ST_WARN` (about to cloak or to change phase). `EnemyRank` keeps its role for the
boss rule and becomes `tier`-derived: normal and enhanced -> 'normal', elite -> 'elite', champion -> 'champion'.

Events added to `FightEventType`: `ability` (enemy, name = ability id, x, y, r: heal pulses, aura pulses), `spawnChild`
(enemy = the child, tower = -1, amount = parent id), `cloak` (enemy, amount 1 hidden / 0 shown), `phase` (enemy,
amount = step index, name = step name). `bossSpawn` stays.

### C2. Runtime state (`En`, in `sim/enemies/core.ts`)

New fields, all numbers or typed arrays so the pool reuses them:
`arch: EnemyArchetype`, `tier`, `mods`, `child`, `art`, `resistOwn: Float32Array(3)` (by group), `auraResist`,
`auraUntil`, `statusMul`, `slowMul`, `regen`, `regenPausedUntil`, `armorRef` (= `refHit(wave)`, for the continuous
armour rule), `shieldDelay`, `shieldRate`, `cloaked`, `cloak`, `phase`, `speedNow` (for the child ease-in), and
`ab: Float64Array(4 x MAX_ABILITIES)` (timer, counter, two spare values per ability slot; `MAX_ABILITIES` = 4).
`statusClass()` reads `arch.bulk` and tier instead of radius.

**Composition at spawn** (`composeEnemy(arch, tier, mods, wave)`, pure, cached per (arch, mods) bitmask): archetype
numbers, then each modifier's `mods` in `MODIFIER_IDS` order (add then mul), then caps (C4.5), then the ability list
(archetype abilities + modifier `adds`, minus spawn abilities when `child`). The result is a frozen
`ComposedEnemy` shared by every enemy with the same (arch, mods): no allocation per spawn.

### C3. Abilities in the tick

```ts
// sim/enemies/abilities.ts
export interface AbilityImpl<P extends EnemyAbility = EnemyAbility> {
  id: P['id'];
  /** Seconds between pulses for this enemy (the first at a seeded random phase in [0, every)); 0 = no pulse. */
  every(p: P): number;
  /** true: keeps running while the enemy is stunned (regeneration, auras, cloak cycle); false: paused (heal, spawn). */
  passive: boolean;
  spawn?(x: EnemyCtx, e: Foe, p: P, slot: number): void;
  pulse?(x: EnemyCtx, e: Foe, p: P, slot: number, dt: number): void;
  hurt?(x: EnemyCtx, e: Foe, p: P, slot: number, dealt: number): void;     // after a hit landed (regen pause)
  death?(x: EnemyCtx, e: Foe, p: P, slot: number): void;
}
export interface EnemyCtx {
  readonly time: number;
  near(x: number, y: number, r: number): readonly Foe[];              // the grid query (alive, cloaked included)
  heal(e: Foe, amount: number): number;                               // capped at max; ST_HEALED; returns healed
  protect(e: Foe, resist: number, seconds: number): void;             // aura: max, never summed
  child(parent: Foe, id: EnemyId, o: { hpShare: number; speed: number; back: number }): void;   // queued
  cloak(e: Foe, hidden: boolean): void;
  phase(e: Foe, step: number): void;
  slot(e: Foe, slot: number): Float64Array;                           // this ability's state on e (4 numbers)
  show(name: string, e: Foe, r?: number): void;                       // 'ability' event, thinned under load
  random(): number;                                                    // the fight's seeded rng
}
```

- `step()` order becomes: spawnStep, moveEnemies (now also: child speed ease-in, shield regen moved out),
  bucket, **abilityStep**, dotStep, towers, projectiles, zones, links, runActions, **releaseChildren**, sweep.
- `abilityStep` walks the alive enemies once; for each ability slot it decrements the timer by `TICK` and calls
  `pulse` when it reaches 0 (then adds `every`). Everything is in fight seconds on the fixed 1/60 s tick, so it is
  frame-rate independent by construction; `frame()`'s 8-tick limit slows the whole fight together.
- Cadences (rules.ts `ABILITY`): regen and shield regen every 15 ticks (0.25 s, like `dotStep`, the same total),
  aura every 15 ticks with `protect(..., 0.3 s)` so coverage never flickers, heal by its `every` (default 1 s),
  cloak exactly at its cycle edges, phases by time at their edges and by health in `resolve` (C3.2).
- Cost: a pulse that queries neighbours costs about one `query` (measured: 0.03 ms for 75 supports querying 1.5
  tiles in one tick at 450 alive); at 4 Hz with random phases that is about 0.002 ms per tick. Regen is arithmetic.

**C3.1 How auras and healing find targets cheaply.** Push, not pull: each Guardian (few) queries the grid around
itself every 0.25 s and writes `auraResist = max(auraResist, r)` and `auraUntil = time + 0.3` into the enemies it
covers. `resolve` reads one number (`time < auraUntil ? auraResist : 0`); `auraResist` resets to 0 when `auraUntil`
has passed (in `moveEnemies`). Two Guardians = the stronger one: never summed, never multiplied. A Guardian does not
cover itself (its own defence is its archetype resistance). Healing: each Medic pulse queries its radius, keeps the
`targets` most-damaged enemies by missing share (a fixed-size insertion list, no sort, no allocation), never itself,
never a boss unless the archetype says so (owner question F2), and heals `share x target.maxHp`, capped at max.

**C3.2 Phases.** `phases` by health is checked at the end of `resolve` when health crossed a step's `at`: the new
step's defences apply from the NEXT hit (the hit that crosses keeps the old defences; a hit large enough to cross
two steps runs both transitions in order, one `phase` event each). No invulnerability during a change; a 1 s
`ST_WARN` precedes time-based changes so the player sees it coming. Phases by time loop if `loop`.

### C4. The damage pipeline (new order, `sim/damage.ts resolve`)

1. preHit hooks (unchanged).
2. Crit (unchanged).
3. Extra damage taken: marks + exposed + amp, one cap +100% (unchanged).
4. **Resistance**: `dmg x (1 - min(RESIST.cap, own[group] + own.all + aura))`; `RESIST.cap` = 0.5 proposed. Groups by
   cause: `area` for explosion and zone, `dot` for dot and link, `all` always.
5. **Shield**: `sm = clamp(shieldMult, 0.25, 3)`; `absorbed = min(shield, dmg x sm)`; `rest = dmg - absorbed / sm`.
   No armour on this part (spec: "armour protects health rather than shields").
6. **Armour on what reaches health** (`rest`), with effective armour
   `A = armor x (1 - min(CAPS.shred, shred)) x (1 - min(1, armorPen))`:
   - a **discrete hit**: `rest = max(rest x ARMOR_FLOOR, rest - A)` (today's rule, unchanged in kind);
   - **continuous damage** (C4.3): `rest = rest x max(ARMOR_FLOOR, 1 - CONT_ARMOR[k] x A / armorRef)`.
7. Health, credit, events, kill, hooks (unchanged); then `hurt` ability hooks, health phases, `shieldAt = time`.

The shield's delay resets on every hit, as today, including hits that met no shield (spec: "receiving damage resets
the delay").

**C4.1 The minimum that always lands.** A discrete hit on health keeps at least `(1 - 0.5) x 0.25 = 12.5%` of its
damage after amps; continuous damage the same; a shield takes at least 25% of the raw hit. Nothing in the
composition can go lower, so no combination of Hardened, Guardian, phases and resistance is invulnerable. A unit
test composes the worst legal enemy and checks it.

**C4.2 Shield multipliers.** A core stat `shieldMult` (percent, default 100) on every weapon, read in `fire` into
`shot.shieldMult`, plus `Live.shieldMult` for mechanics, plus `DamageOpts.shieldMult` (exists). Damage over time
uses the tower's `shieldMult` too (today it is 1). Clamped to 0.25..3 by the core (rules `CAPS.shieldMult`).

**C4.3 The armour rule for damage over time and beams (the explicit one the spec demands).**

> Continuous damage meets armour as a share, not per tick. "Continuous" is: cause `dot`, `zone` or `link`, and the
> Beam's own ticks (delivery `beam`, cause `attack` or `repeat`) unless the shot is flagged `pulse`. Its damage is
> multiplied by `max(ARMOR_FLOOR, 1 - k x A / armorRef)`, where `A` is the enemy's effective armour (after shred and
> penetration), `armorRef` = `refHit(the enemy's wave)` (so `A / armorRef` is the archetype's armour share, today
> 0.35 for the Bulwark) and `k` = `CONT_ARMOR[group]` in rules.ts. The tick rate, the tick length and the dps do not
> change the result. A Beam whose form fires pulses (Pulsed Laser: `beam.pulsedLaser` sets `shot.pulse`) deals
> discrete hits and meets armour per hit.

Proposed numbers (COMBAT owns them): `CONT_ARMOR = { beam: 1, dot: 0.5, zone: 0.5, link: 0.5 }`.

What changes, measured today (`armor.ts`: one tower at level 1, no mechanics, a still Bulwark with armour 0.35 x
refHit(1) = 17.2, 10 s):

| Attack | Today kept | Proposed kept | Why |
|---|---|---|---|
| Beam, 400/s in 10 ticks of 40 | 58.6% (2438 of 4160) | 65% | 1 - 0.35 x 1; independent of the tick rate. `k = 1.18` reproduces today exactly. |
| Beam with more ticks a second (a rate bonus) | falls (smaller ticks lose more) | 65% | The spec's "not by tick rate" fixed. |
| Pulsed Laser (1 pulse/s, x6.5) | about 99% | about 99% | Pulses are discrete hits: its "shrugs off armour" identity stays. |
| Burns, dots, zones, links | 100% (armour ignored) | 82.5% | 1 - 0.35 x 0.5. Corrosion and shred lift it back (they lower `A`). |
| Gunner 48 per bullet | 65.5% (3270 of 4992) | 65.5% | Discrete, unchanged. |
| Railgun 160 | 90% | 90% | Unchanged (plus its 30% penetration in a real build). |
| Cannon 240 | 93% | 93% | Unchanged. |

So for today's numbers: the plain Beam gains about 6 points against armour at every level (both its tick and the
armour grow with the wave, so the share was already near-constant), rate bonuses stop hurting it, and every burn
and field loses 17.5% against a Bulwark (less against light armour: 0.1 armour loses 5%). Mechanics that deal a
beam's share through `ctx.damage` (Spill, Sweeping Laser's extra targets) must pass `DamageOpts.continuous: true`
(new option); an audit of `mechanics/beam/` and the beam pairings is part of phase 0.

**C4.4 Damage over time and statuses vs status resistance.** Durations of stun, slow, burn/dot stacks and of tags
declared `status: true` (new `TagDef` field; element statuses use it) are multiplied by `statusMul`
(= 1 - statusResist, at least `RESIST.statusFloor` 0.4); slow shares by `slowMul` (at least 0.4) after the boss
rule. Marks, exposed and shred tags are not statuses (they are the towers' tools) unless declared so.

**C4.5 Caps in one place** (rules.ts): `RESIST = { cap: 0.5, aura: 0.3, statusFloor: 0.4 }`,
`CAPS.shieldMult = [0.25, 3]`, `ARMOR_FLOOR` 0.25, `CAPS.shred` 0.75, `CAPS.damageTaken` 1, and composition caps:
`COMPOSE = { speed: 1.6 x Grunt for anything with armour or shield above 0.2, armor: 1.0 refHit, shieldShare: 3 }`.
`composeEnemy` clamps after modifiers; the compat rules (C7) stop most bad combinations before.

### C5. Targeting and switching (`sim/targeting.ts`)

- `TargetMode` = `first | last | strong | weak | fast | support | shielded | armoured | near | thickest`. All plain
  modes stay single-pass in `pickPlain` (score per enemy; specialised modes score matching enemies above all others
  and otherwise by `d`, which IS the fallback to First in the same scan: no second query).
  - weak: `-(hp + shield)`; fast: current speed after slows and stuns; support: `arch.support`; shielded: `shield`;
    armoured: effective armour after shred.
- **Re-judging**: today the mode re-picks every tick. New: keep the current target while it is valid (alive, in
  range, not cloaked) and re-judge the mode at 4 Hz (`TARGET.rejudge` 0.25 s, the same as `thickest` today). `first`
  keeps today's per-tick behaviour (it is stable and cheap). A switch then happens at most 4 times a second, which
  ends the Beam flicker between two "strongest" enemies whose health crosses.
- **Charge-up**: while a tower charges (C5.1) the target is held; if it dies, leaves or cloaks, the charge is KEPT
  and fires at the next valid target (proposal; owner question F4). **Projectiles in flight** keep their target
  whatever the tower does (unchanged). **Focus, heat and Lock** reset on `switched` as today; the 4 Hz re-judge and
  hold (`ctx.hold`) protect them.
- `ctx.hold`, `aim` hooks: an aim result that is cloaked is ignored (the mode decides); a held target that cloaks
  is released with reason `left`.

**C5.1 New per-weapon attributes (core stats, all optional, default = today):**
`charge` (s before each shot; activity `charging`, `TowerView.charge` filled by the core), `acquire` (s after a
target change before the first shot), `turn` (rad/s; fires when within 0.15 rad), `minRange` (range units; inside
it an enemy is not a candidate), `shotSpeed` (tiles/s for bullets and shells' flight; `missile.speed` stays),
`armorPen` (%), `shieldMult` (%). Added to `CORE_STATS` in `src/rpg/contract.ts` and `registry.ts CORE_READS`.
COMBAT sets the numbers per weapon in `data/weapons/<w>.ts base`.

### C6. Cloaking

Rule: **selection skips cloaked enemies; geometry does not.**
- Skip (cannot acquire): tower `pick` and `pickPlain`, aim results, `ctx.inRange`, `ctx.nearest`, `ctx.strongest`,
  `ctx.densest`, `nearestFresh` (re-targets and carries of shots), chain `nextOf` (a chain jump chooses its next
  enemy), `ctx.launch` with a cloaked `target` (becomes a shot at its current point: `toPoint`).
- Still hit (spec: area damage, damage over time already on it, projectiles in flight): explosions, zones, links
  already attached, burns/dots already on it, `line` deliveries and pierce (railgun slugs, pierce behind a target),
  a flying shot whose target cloaks after launch (it keeps tracking: "already in flight"), `ctx.near` and
  `ctx.line` (geometry queries for area effects).
- A Beam's target that cloaks is dropped (reason `left`): the Beam is a "weapon requiring uninterrupted target
  acquisition", a spec weak counter. Heat resets as on any switch.
- Predictable: the cycle is a fixed timer (`visible`, `hidden`), a `warn` of about 0.6 s (`ST_WARN`, a flicker),
  then `cloak` events; while hidden the sprite draws at 35% opacity with an outline (never invisible: the spec's
  "partial transparency"). A stun does not stop the cycle (passive).
- Implementation: one test `e.cloaked` in each selection path; `query` gains no flag (geometry is the default);
  `CtxImpl` selection methods filter. Audit: the 11 `ctx.inRange`, 7 `ctx.nearest` and 12 `ctx.near` calls in
  `src/rpg/sim/mechanics/` (classify each as selection or geometry; selection ones switch to `inRange`/`nearest`).

### C7. Spawning offspring and death ordering

- One child spawner in `sim/enemies/core.ts`: `queueChild(parent, id, hpShare, speed, back)` pushes to `pending`;
  `releaseChildren()` runs **after `runActions`**, at the end of the tick, exactly where `releaseSplits` runs
  today. Every effect of the tick (the killing shell's explosion list, chain jumps, pierce lines, queued actions)
  has resolved before the children exist, so the attack that killed the parent never hits them (spec section 8).
  Persistent effects (zones, dots, links, delayed actions and slow chains of later ticks) may hit them: the spec
  allows "persistent or repeated damage".
- Rules enforced in the spawner, not in data: child archetype must have `child: true` or `speed <= 1`; a child has
  `En.child = true`, gets no spawn ability and no modifier except those the parent's tier passes down that are not
  `accelerated` or `volatile` (default: none); position `parent.d - back - k x spacing` (never ahead; clamped at 0);
  same lane offset band; initial speed = parent's current speed, easing to its own over `CHILD.ease` 1 s; no
  invulnerability; listed at once, in the grid from the next tick (1/60 s later).
- Bounds: `spawnOnDeath.count` and `spawnPeriodic.max` per enemy, `limits.offspringPerWave` per wave, and the alive
  cap: `spawnStep` keeps `limits.reserve` (40) places free for children, so children are never dropped silently;
  if the cap is still reached, children wait in `pending` (at most 2 s, then dropped and counted in `droppedBy`).
- Rewards: children pay no gold; the parent's experience worth is split as today's `riderXp` (the parent keeps
  2/3, the children share 1/3); periodic children take their share from a budget fixed at the parent's spawn, so a
  quick kill of a Broodmother forfeits nothing the player could farm. The threat of a parent includes its children
  (C9 ThreatEvaluator), so the generator's budget already counts them.
- Spawned enemies belong to the parent's `run` (`run.left++`), so a wave is cleared only when its children are dead.

### C8. Saves

Enemies are never saved (A8), so nothing about enemy state enters the save. Changes, all optional fields of
`FightSave` v1 (no version bump; an old save loads):
- `gen?: number`: the wave generator's version. A save without it loads under the new generator (waves are made on
  the fly; the wave in progress is replayed as the new generator makes it). Keep the generator a pure function of
  (wave, gen) so a save is always reproducible.
- `won?: boolean`: the campaign was won (endless from here).
- Tower `meter.src` becomes a 4-tuple (element), and a 3-tuple loads with element 0.
- Targeting modes: new ids load as they are; `restore` should check the id against `modes()` and fall back to
  `first` (today any string is taken).
- The element choice as a node of a new `NodeKind 'element'` lives in `ranks`: saved and replayed by `replay()`
  without change (D1).

### C9. Threat, generation and performance on a phone

- **ThreatEvaluator** (`sim/waves/threat.ts`): `threat(arch, mods) = arch.threat x prod(mod.threat) + sum over
  spawn abilities (count or max) x threat(child) x OFFSPRING_WEIGHT` (0.7 proposed: children are weaker for coming
  late), x formation `synergy`. Pure, cached per (arch, mods). WAVES and COMBAT calibrate the costs with the bots.
- **Generator** (`sim/waves/generate.ts makeWave(w, gen)`): steps 1 to 9 of the spec on a seeded `Rng(w x 7919 +
  13)`: budget, unlocked archetypes and modifiers (ProgressionConfig), formation by weight, budget per group,
  enemies per group (`floor(share x budget / threat)`), tiers and modifiers (compat), schedule (groups, `every`,
  `gap`, `order`), validation (`validate.ts`: count <= `perWave(w)`, offspring <= `offspringPerWave`, spawn rate <=
  `perSecond`; on excess, merge budget into fewer, tougher enemies, as today's "tougher instead of more"; never
  reject), then the preview fields. Elites and champions are decided HERE, so the preview shows them.
- **Counts on a phone.** The spec's 1,000 Swarms are not possible: keep `HARD_CAP` 450 alive and about 420 placed
  per wave; a Flood of budget 100 becomes about 400 Swarms with 2.5 times the health each. The bench (A7) gives
  0.42 to 0.50 ms per tick mean at 450 with 30 full towers; abilities add about 0.01 to 0.03 ms (A7 query costs at
  4 Hz). Rule of thumb for a mid phone (4 to 5 times slower than this machine): 2 to 2.5 ms per tick, 6 to 7.5 ms
  per frame at speed x3. Simulation is not the limit; drawing is.
- **Drawing budget** (for the view and art agents): one sprite per enemy plus at most one overlay per enemy in a
  crowd (more than 90 alive: elites, champions, bosses and supports keep badges; Grunts and Swarms none); one aura
  ring per Guardian, never per protected enemy; heal and spawn effects as thinned events; cloaked enemies drawn
  with alpha, no extra pass. Atlases: the boss atlas today is 2992 x 2877 px (about 34 MB decoded); five bosses at
  that size would be about 170 MB decoded, too much for a phone. Bosses at 8 facings or ss 1.5 (about 9 MB each),
  and only the next boss decoded (preload one wave ahead).
- Extend `benchFullLoad` to spawn the new archetypes (a sixth of them supports, phantoms and brood mothers) and keep
  its 2 ms budget as a test.

---------------------------------------------------------------------------------------------------------------

## D. Elements and tower identity, from the engine's side

### D1. What an element needs from the core

- **Where it sits in the build**: a new `NodeKind` `element` (one node per element in each weapon's primary tree,
  exclusive group `p:<w>/element`, `requires: [{ level: 12 }]` and the form). It is then in `ranks`, so saves,
  `replay()`, `setBuild`, the model's legality and the book work unchanged. Cost: the model's exclusive groups
  exist; `NodeKind` and the tree view need the new kind (M, model + UI).
- **Its mechanic**: an ordinary `MechanicImpl` (`element.burn`, `element.corrosion`, `element.shock`, `element.frost`)
  in `src/rpg/sim/mechanics/elements/`, listening to the tower's hits; the core needs nothing new for the effects:
  - Burn: `ctx.dot` (stacks per tower, `MAX_BURNS` 16 per enemy) or `ctx.burn` (one per tower, strongest wins).
  - Corrosion: a `shred` tag (summed with every shred, capped 75%) and/or resistance down (needs a new tag role
    `unresist`, S, counted against `RESIST.cap` from below, never below 0).
  - Shock: `ctx.zap`/`ctx.chain`, a `exposed` tag, or a shield bonus (`hit.shieldMult` in `preHit`).
  - Frost: `ctx.slow` (cap 60%, boss rule, `slowMul`), or a `status: true` tag for brittle effects.
- **Stacking rules to fix in the core** (proposal): an element's status from the SAME tower renews (never stacks
  beyond its `stacks`); from DIFFERENT towers: burns stack by tower (each tower's own stack), slows take the
  strongest, shreds and exposed sum under their one cap. All element durations are `status: true`, so Resistant
  shortens them and the boss rule weakens slows and stuns.
- **Armour**: element damage over time uses the continuous rule (C4.3, k 0.5). Corrosion lowers `A`, which is the
  intended counter.
- **Who gets the kill**: the tower whose effect dealt the killing damage (its burn, its zap); the others get the
  assist (`assistNote`: status, tag or damage in the last 3 s). Unchanged.
- **The damage meter**: a fourth `BuildSource` `element`. `TowerMeter` adds a fourth column (`SRC_INDEX`),
  `MeterSplit.element`, `MeterSave.src` four numbers (three still load). The element mechanic's `Inst.src` is set to
  `element` in `buildSource()` by its id prefix `element.`. Events `hit` and `fire` carry `source` as today, so the
  renderer can tint element damage.
- **Readability**: one status bit per element (`ST_BURNING` exists; add `ST_CORRODED`, `ST_SHOCKED`, `ST_CHILLED`,
  or reuse `ST_SHREDDED`/`ST_SLOWED` if the element designer maps onto them).

### D2. Per-weapon attributes for identity

| Attribute | Core today | Needed |
|---|---|---|
| Fire rate | `rate` (cap 40/s) | exists |
| Damage per hit | `damage` | exists |
| Range | `range` (cap 30 units) | exists |
| Crit | `crit`, `critMult` | exists |
| Charge-up time | no (mechanics cancel shots) | core stat `charge` (C5.1) |
| Turn speed | no (instant) | core stat `turn` |
| Projectile speed | bullets fixed 30 tiles/s, shells 0.35 s + d/9, `missile.speed` | core stat `shotSpeed` |
| Minimum range | no | core stat `minRange` |
| Acquisition delay | no (first shot at once) | core stat `acquire` |
| Armour penetration | `armorIgnore` (share) via Live and mechanics; `railgun.armorPen` | core stat `armorPen` |
| Shield multiplier | `Shot.shieldMult` exists, always 1 | core stat `shieldMult` |
| Area of a hit | per weapon mechanic (`cannon.blastRadius`, `missile.blast`) | exists |

All new stats default to today's behaviour (0 or 100%) so that nothing moves until COMBAT sets numbers.

---------------------------------------------------------------------------------------------------------------

## E. Order of work

### E1. Phases mapped to this code base

**Phase 0, foundation (first, one agent, L, blocks everything in `sim/`).** Split `fight.ts` (C0) with no change of
behaviour (all tests green, bots identical); contract section 5 types; `En` fields; ability framework with no
abilities yet; new pipeline order (C4) and the continuous armour rule; resistance; status resistance hooks; core
stats `armorPen`, `shieldMult` (defaults neutral); events; `FightTest.spawn` taking an `EnemyId` and modifiers;
selection vs geometry queries (C6) with the mechanic audit.

**Phase 1, core enemies (M).** `data/enemies.ts` with Grunt, Swarm, Runner, Juggernaut, Bulwark, Sentinel (shield
regen as an ability); `threat.ts`; generator v1 with the first formations (Assault, Flood, Blitz, Siege); preview v1
(contract + WaveBar); targeting modes weak, fast, shielded, armoured, the 4 Hz re-judge.

**Phase 2, advanced mechanics (L).** Abilities regen, cloak, spawnOnDeath, spawnPeriodic, heal, aura; Revenant,
Phantom, Splitter, Carrier, Broodmother, Medic, Guardian; child spawner with the section 8 rules; support mode;
offspring budget and reserve.

**Phase 3, progression and elites (M).** Modifiers and compat; tiers in the generator; all 12 formations;
`data/progression.ts` (100 waves, 7 phases); preview with elites and modifiers; enemy info panel.

**Phase 4, bosses and endgame (M, plus art L).** `phases` ability; the five bosses and their formations; campaign
won, endless past 100.

**Phase 5, balance and performance (M, ongoing).** Bots: tower x archetype effectiveness matrix (a `profile` crowd
per archetype in `scripts/rpg-balance.ts`), threat calibration (cost = measured DPS-seconds to kill), wave
difficulty curves, the extended bench, a phone measurement.

### E2. What can run in parallel (after phase 0) without touching the same files

| Stream | Files it owns | Needs first |
|---|---|---|
| Enemy data (COMBAT numbers) | `src/rpg/data/enemies.ts` | contract section 5 |
| Abilities A (regen, shieldRegen, heal, aura) | `sim/enemies/abilities/{regen,shieldRegen,heal,aura}.ts` | framework |
| Abilities B (spawnOnDeath, spawnPeriodic, cloak, phases) | `sim/enemies/abilities/{spawn*,cloak,phases}.ts`, child spawner in `sim/enemies/core.ts` | framework |
| Waves (WAVES content) | `src/rpg/data/formations.ts`, `data/progression.ts`, `sim/waves/*` | contract, threat costs |
| Targeting and weapon attributes | `sim/targeting.ts`, `src/rpg/contract.ts CORE_STATS`, `data/weapons/*` base | phase 0 split |
| Elements | `sim/mechanics/elements/*`, model node kind, `data/weapons/*` element nodes | meter source (phase 0) |
| View | `src/rpg/view/*` (draw by `e.art`, badges, cloak alpha, aura rings, child/phase effects) | EnemyView fields |
| Shell | `src/rpg/game/dock.tsx WaveBar`, info panel, `hud.tsx` | WavePreview, `enemyAt` |
| Art | `art/rpg/world/*` | archetype art ids |
| Bots | `scripts/rpg-*.ts` | generator v1 |

Conflicts to watch: `data/weapons/*` (targeting attributes vs element nodes: give each weapon file to one agent at a
time) and `src/rpg/contract.ts` (CORE_STATS and NodeKind: one agent, early).

### E3. What the tests must cover (`tests/rpg_sim_enemies.test.ts`, `tests/rpg_waves.test.ts`)

- Pipeline: shield before armour, overflow, armour does not reduce shield damage, floor, resistance cap, the
  12.5% minimum for the worst legal composition, shield multiplier clamp.
- Continuous armour: a Beam at rate 5, 10 and 20 deals the same per second to an armoured enemy; a pulse is a
  discrete hit; dots lose `k x share`; shred and penetration raise all of them.
- Abilities: regen never above max; shield regen delay resets on any hit; heal never self, at most `targets`, most
  damaged first; two Guardians = one; aura ends 0.3 s after leaving; phases cross in order, one event each; stun
  pauses heal and spawn, not regen, aura or cloak.
- Offspring: the explosion that kills a Carrier does not hit its children (same tick); a zone does on its next
  tick; children at or behind the parent, never faster than the parent at spawn, never spawn, never carry
  Accelerated or Volatile; per-enemy and per-wave maxima; none dropped at the cap within 2 s; run cleared only
  after children die; no gold from children.
- Cloak: no tower acquires it, no shot re-targets or carries to it, no chain jumps to it, a shot in flight still
  hits, an explosion and a burn still hurt it, a Beam drops it; the cycle is the same every run.
- Targeting: each mode picks the right enemy and falls back to First; a switch at most every 0.25 s (except
  first); charge kept on loss.
- Generator: deterministic per (wave, gen); preview equals arrival (counts, tiers, modifiers); limits never
  exceeded; compat never violated over waves 1 to 300; threat of each wave within 5% of its budget.
- Saves: an old v1 save loads; a mid-wave save replays the same wave; unknown targeting falls back.
- Frame-rate independence: `frame(1/30)` x N and `frame(1/60)` x 2N give the same state.
- Performance: the extended bench below 2 ms per tick mean on CI hardware.

### E4. The three biggest risks

1. **The core change moves every weapon's balance.** Armour after shield, the continuous armour rule, resistance and
   the 4 Hz re-judge touch the hot path of the 215 implemented mechanics in one 2676-line file. Mitigation: phase 0 is
   a pure refactor first (bots identical), then each rule behind a rules.ts switch, measured with `rpg-balance.ts
   profile` and `rpg-ratio.ts` before and after.
2. **Phones: drawing and memory, not simulation.** More kinds, modifier badges, aura rings, cloaks and five large
   boss atlases (today's one is about 34 MB decoded) at up to 450 enemies. Mitigation: the drawing budget in C9,
   smaller boss atlases, one boss decoded at a time, a phone measurement in phase 1, not phase 5.
3. **Readability and balance of the generated waves.** A threat budget replaces a health curve that took many
   playtests to tune; modifiers, ten targeting modes and new defences must read in one glance. Mitigation: anchor
   Grunt health to today's `waveHp(w)` (C1), keep the first 30 waves hand-shaped by the progression config, and a
   bot gate (no wave harder than its neighbours by more than a set ratio).

---------------------------------------------------------------------------------------------------------------

## F. Decisions, doubts, questions

### F1. What I decided

- Static archetypes in `src/rpg/data/enemies.ts`, run numbers in `sim/rules.ts`, abilities as registered hooks in
  `sim/enemies/abilities/`; `fight.ts` split before anything else.
- Pipeline: amps, resistance (one cap 50%), shield (no armour), armour on what reaches health; a hit keeps at
  least 12.5%.
- The explicit armour rule for damage over time and beams: armour as a share (`k x armour share`, k 1 for beams, 0.5
  for dots, zones, links), independent of tick rate; pulses are hits.
- Auras push the strongest value into covered enemies at 4 Hz, never summed; healing caps targets, most damaged
  first, never self.
- Children are released at the end of the tick (today's splitter order, generalised), behind the parent, easing to
  their speed, never spawning, with a reserved part of the alive cap.
- Cloak: selection skips, geometry hits, flights already launched hit, a Beam lets go.
- Tiers and modifiers are decided by the generator, so the preview is exact; the generator stays deterministic per
  wave; saves need only optional fields.
- Counts stay at about 420 per wave and 450 alive; more threat means tougher, not more.
- An element is a node kind in the tree, its damage a fourth meter source.

### F2. What I am unsure of

- Whether `CONT_ARMOR` 0.5 for burns is right for the element designer's Burn (it is the first time armour touches
  damage over time). It is one number in rules.ts.
- Whether re-judging targets at 4 Hz feels sluggish on Gunner `strong`; `first` keeps per-tick picking.
- The threat cost formula's offspring weight (0.7) and how close the generator gets to today's difficulty curve
  before the bots calibrate it.
- Phone frame time with the new overlays: not measured on a phone (only the simulation on this machine).
- Whether Medics may heal bosses (an Overlord fight wants healing on the escort, not on the boss).

### F3. Questions only the owner can answer (with my recommendation)

1. **Targeting modes**: the spec lists eight; the game also has Near and Thickest. Ten on a phone is a lot.
   Recommendation: keep all ten in the engine, show eight (the spec's) plus Thickest for area weapons; drop Near.
2. **Damage over time and armour**: should armour reduce burns at all? Recommendation: yes, by half the armour
   share (Bulwark: burns keep 82.5%), so that Corrosion has a job and Burn is not the answer to everything.
3. **The same waves every run, or a new seed per run?** Recommendation: the same designed waves 1 to 100 for
   everyone (fair, previewable, comparable); endless past 100 seeded by the run.
4. **A charged shot whose target vanishes**: kept for the next target, or lost? Recommendation: kept (the player
   keeps control; losing it reads as a bug).
5. **The 1,000-Swarm wave**: acceptable to cap at about 400 tougher Swarms on phones? Recommendation: yes.
6. **After wave 100**: a "campaign won" screen and the choice to go on in endless mode? Recommendation: yes.
7. **Plasma**: if it became a seventh weapon instead of an element, the engine cost is a new delivery only if it
   has a new way to hit (a lingering field exists as `ctx.zone`); recommendation stays with the lead's: an element.

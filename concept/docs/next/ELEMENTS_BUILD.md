# BFG, the element system: how it is built

Written by the lead for the agents who implement it (2026-12-12). The owner's specification is
`../BFG_ELEMENTS_OWNER_SPEC.md` ("BFG – Elemental Enhancement & Specialization System"): read it in full, it is the
authority. This file settles what the specification leaves to the implementation and says who touches which files.

The owner: "Okay, next use an agent swarm to implement the elemental concept." So this is built, not only
designed. An earlier design of this round (`ELEMENTS.md`: five elements with one bar each) is **superseded** by the
owner's specification; its audit of what already exists in the game (its sections on overlaps, the caps, the
status effects) is still worth reading.

## What is built

A third layer on every tower, after the base weapon and its form (the specification's "weapon specialization"):
**one element out of eight**, optional, each with **its own skill tree** of a root and three branches of five
nodes ending in a keystone (16 nodes a tree, 128 in all, 24 keystones). Elements add mechanics, not plain damage:
statuses that build up on enemies, explosions at thresholds, things that happen when an enemy dies, zones that stay
on the ground, effects that spread, and gravity that moves enemies along the lane. Towers work together through
what they leave on the enemies and on the ground; there are no pair reactions between named elements.

The eight: Fire, Frost, Poison, Corrosion, Electricity, Gravity, Radiation, Void. Their branches and keystones are
the specification's sections 5 to 13, with its node names.

## The lead's decisions

1. **Where it sits and when it opens.** A tower may take an element once it has a form (level 12) and has reached
   **level 14**. Choosing an element is free and gives the tree's root (the base effect). One element per tower.
   The element can be changed or removed at any time for free: that empties its tree and gives its points back
   (like "Start this tower over").
2. **Its own points.** The element tree is paid from **element points**, a pool of its own: **one at every even
   level from 14 to 40, 14 in all**. The tower's 40 build points (lanes, form, upgrades, second weapon, synergy) are
   untouched, so nothing that exists is rebalanced by this and a tower without an element loses nothing.
3. **What a tree costs.** Every node is bought in order within its branch (node n needs at least one rank of node
   n-1; a branch's first node needs the root). Costs in element points: an attribute or enhancement node has up to
   **3 ranks at 1 point each**; a mechanic node has **1 rank for 1 point**; a keystone has **1 rank for 3 points**.
   The shortest way to a keystone is 7 points, a full branch is at most 13 (3 + 1 + 3 + 3 + 3). So 14 points are one
   full branch, or two keystones with nothing else, never three keystones (21). A branch's five nodes are, in the
   specification's order: 1 an attribute, 2 to 4 its mechanic and enhancements as the specification names them,
   5 the keystone. Where the specification's fifth "progression" line and its keystone carry the same name, they are
   one node.
4. **Each element has one meter with its own name** (a player never sees two things called "charge"): Fire **Heat**,
   Frost **Chill**, Poison **Toxicity**, Corrosion **Corrosion**, Electricity **Voltage** (the Arc's existing
   "charge" stays the Arc's), Gravity **Pressure**, Radiation **Contamination**, Void **Decay**. Ids: `fire`,
   `frost`, `poison`, `corrosion`, `electricity`, `gravity`, `radiation`, `void`.
5. **Fire rate does not decide how strong an element is** (specification, section 15). A hit applies build-up in
   proportion to the share of the tower's damage per second that the hit is, so that every weapon fills an enemy's
   meter at about the same pace when it fires at one enemy; area, chain and piercing attacks apply the full amount
   to the main target and a stated, smaller share to the others. The core owns this rule; elements only set how
   much a full second of fire applies.
6. **What exists stays and shares its caps.** The existing caps hold for everything together (`CAPS` in
   `src/rpg/sim/rules.ts`): slows of all kinds at most 60%, armour shred 75%, extra damage taken +100%, the boss
   rule for stuns and slows. Freezing counts as a stun under the boss rule and leaves an enemy immune to the next
   freeze for a time. Existing weapon burns, slows, stuns and marks keep working as they are; an element's status is
   its own state beside them. New limits (meters, stacks, zones per tower and in all, explosion targets,
   propagation depth, displacement, health-based damage) live in ONE place, `ELEMENT_LIMITS` / `ELEMENTS` in
   `src/rpg/sim/rules.ts`, not scattered.
7. **Ownership** (specification, section 19): an enemy holds one state per element (meter, stacks, time left) and a
   small, bounded list of contributions by tower (at most four per element; the weakest goes), each with the
   mechanics that tower had unlocked when it applied. A trigger on the enemy (threshold, death) runs once per
   mechanic for the strongest contribution that has it. No object per hit.
8. **Gravity moves enemies only along the lane** (the game's enemies walk by path progress): a pull moves an enemy
   back towards an anchor behind it, never forward, never off the lane, by a bounded distance and less for heavy
   enemies, champions and bosses; enemies behind the anchor are slowed instead. The picture may add a sideways
   lean towards the anchor.
9. **Deterministic and bounded.** Everything runs in the fight's fixed tick, uses its random source and its
   spatial lookups, and respects the tick's budgets (`LIMITS`). No effect may start an unbounded chain: depth,
   targets, per-enemy cooldowns and attenuation are part of every propagating mechanic.
10. **Names.** The specification's node, branch and keystone names are used as written. Where one collides with a
    name the game already uses for something else (the Arc's "Overload", "Static Link", "Chain Lightning",
    "charge"), the existing weapon's text is left alone and the pilot lists the collision in its guide; the lead
    decides renames.
11. **Words a player reads** follow `../TOWER_RPG_LANES.md`, section "Wording": plain words, the number with its
    unit, British spelling, no jargon, one line where one line fits.

## Files and who owns them

| Files | Owner |
|---|---|
| `src/rpg/contract.ts`, `src/rpg/model/**`, `src/rpg/model.ts`, `src/rpg/sim/contract.ts`, `fight.ts`, `rules.ts`, `registry.ts`, `src/rpg/sim/elements/core/**`, `src/rpg/data/elements/index.ts`, `src/rpg/data/index.ts`, `scripts/rpg-bots.ts`, `scripts/rpg-balance.ts`, `tests/rpg_elements_core.test.ts`, and every existing test | **CORE** (the pilot) only |
| `src/rpg/data/elements/<element>.ts`, `src/rpg/sim/elements/<element>.ts`, `tests/rpg_element_<element>.test.ts` | that element's owner |
| `src/rpg/ui/**`, `src/rpg/game/**` (the screens) | **SCREENS** only |
| `src/rpg/view/**` (the board's renderer) | **VIEW** only |
| `src/rpg/book/**`, `src/site/**`, `README.md` | **BOOK** only |

An element owner who needs something from the core that is not there does not edit the core: it says so to the lead
in its report (what, why, the smallest interface that would do), works around it if it can, and marks the place.

## Order

1. **CORE** builds the foundation and one element end to end as the pilot, **Poison** (it exercises stacking
   damage, spreading on death, a threshold explosion and pools on the ground), and writes the guide
   "How to build an element" into this file.
2. Then, in parallel: the seven other elements (Gravity and Fire first in importance: they prove pulling and
   bounded chain reactions), the screens, the renderer.
3. Then: the design book and the website, the balance and stress runs with bots, a review against the
   specification's tests (section 28) and acceptance criteria (section 29).

## Rules for every agent

- **No git.** Do not commit, stash, reset or push. The lead integrates.
- Stay inside your files (table above). Run `bunx tsc --noEmit` and the tests you touch before you report
  (`bun test tests/rpg_` runs the game's tests in a few seconds; all of them must stay green).
- Nothing that exists may break: the six weapons, their forms, upgrades, second weapons and synergies, the saves
  (a run saved before this must still load), the bots.
- Everything original: no names, mechanics or art lifted from another game or a film.
- Scratch work goes to `/tmp/claude-0/s/158573741181/scratchpad/elements/<your name>/`.
- Your final message to the lead: what you built, what is tested, what is missing or weak, what you need from
  another owner, in ten to twenty lines, with paths.

## How to build an element

Written by CORE (the pilot) after building the foundation and Poison, for the seven owners. Poison is the worked
example: `src/rpg/data/elements/poison.ts` (data), `src/rpg/sim/elements/poison.ts` (mechanics),
`tests/rpg_element_poison.test.ts` (tests). The foundation: `src/rpg/sim/elements/core/` (types.ts is the API you
write against: read it), its tests `tests/rpg_elements_core.test.ts`.

### What changed in the lead's decisions (the code decided)

- **Decision 1**: as written (a form and level 14). Also: "Start this tower over" (model `reset`) removes the element
  with the form (an element needs a form). `pickElement` / `clearElement` / `resetElement` (keep the element, empty its
  tree) are the model's; the fight has `pickElement(tower, element | null)` and `resetElement(tower)`.
- **Decision 3, made exact (the owner and the lead, 2026-12-12)**: every branch costs exactly **13** in full and **7**
  by the shortest way to its keystone, so 14 points are one whole branch or two keystones, never three. The shape:
  node 1 an attribute (3 ranks), nodes 2 to 4 two steps of 3 ranks and **exactly one step of 1 rank**, node 5 the
  keystone (1 rank of 3 points); 1 point a rank otherwise. A mechanic step may have 3 ranks (it unlocks at rank 1 and
  grows); an enhancement step may have 1 (a fixed, clearly stated change). The lint enforces cost 13, path 7 and the
  single one-rank step (`ELEMENT_RULES.branchCost`, `keystonePath`). The one-rank step of every branch (set in the
  stubs; keep it):

  | Element | Branch A | Branch B | Branch C |
  |---|---|---|---|
  | Fire | Critical Temperature | Burning Residue | Flame Transmission (Death Ignition: 3 ranks) |
  | Frost | Death Shatter | Frozen Residue | **Cryogenic Threshold** (one fixed drop of the freeze threshold) |
  | Poison | Death Transmission | Chemical Instability | Death Residue |
  | Corrosion | Exposed Structure | Corrosive Residue | Critical Degradation (Material Fatigue: 3 ranks) |
  | Electricity | Electrical Transmission (Death Discharge: 3 ranks) | Critical Voltage | Ground Discharge |
  | Gravity | Attraction Pulse | Critical Mass (Compression: 3 ranks) | Reverse Pull |
  | Radiation | Contamination Transfer (Death Contamination: 3 ranks) | Critical Exposure | Radioactive Residue |
  | Void | Accelerated Consumption | Critical Instability (Destabilization: 3 ranks) | Death Rift |

- **The owner: change between waves only.** The FIRST element and spending element points are allowed at any
  time; changing, removing or emptying an element (and "Start this tower over" on a tower with one) only between
  waves. The model takes `{ waveRunning }` (`elementOptions`, `pickElement`, `offer` of a root) and answers
  `elementChangeBlocked(build, waveRunning)` with "Change between waves."; the fight refuses with code `'wave'` and
  that reason (`FightView.waveRunning` says when). The bots follow it (they only ever take a first element).
- **The owner: British spelling** in every player-facing name and text, also where the specification writes it the
  American way ("Armour Dissolution", "Armour" everywhere). Ids may differ.
- **Decision 5** (application): a hit applies `buildup x (seconds of the tower's fire the hit is worth) x share`. The
  worth is the shot's damage (or the hit's, for an explosion or a jump) over the tower's damage per attack, divided by
  its attacks per second (live fire rate; a beam's tick rate), at most 2 s. Shares (`ELEMENT_LIMITS.apply`): the main
  target of an attack 1, an enemy pierced 0.6, a secondary projectile 0.5, a jump 0.5, a discharge 0.5, an explosion
  0.35, a weapon's zone or link 0.4, burns 0, elemental damage 0. **One attack never applies twice to one enemy**: a
  shell's hit and its blast give the larger of the two, not the sum. Measured: the six weapons fill a meter within 20%
  of `buildup` a second on one enemy (test "the application resolver").
- **Decision 6**: every element limit is `ELEMENT_LIMITS` in `src/rpg/sim/rules.ts`.
- **Rule B, elements and armour (the lead, 2026-12-12)**: the DAMAGE an element deals for a tower (damage over time,
  explosions, pools, chains, decay: everything with cause 'element') is sized from what the applying hits LANDED
  (after armour and the shield multiplier: each contribution keeps that share, averaged by the build-up it brought,
  `ctx.landed`), and then ignores armour when it ticks (no double cut). The BUILD-UP of a meter (what decides slows,
  freezes, armour removed, vulnerability, pulls and thresholds) stays sized from the raw share, so support and
  control elements work on plated enemies. The core applies both: never multiply by `landed` yourself. All elemental
  damage still hits shields first at `shieldMult` (default 1, clamped 0.25..3), and extra damage taken applies to it.
- **Decision 7**: as written, plus two rules the code needed: a tower whose potency is below all four kept
  contributions still fills the meter but owns none of it; a status whose every contributing tower is gone (sold, or
  changed element) ends at the next status tick without a trigger.
- **New, the lead should know**: elemental damage has its own cause, `'element'`, and **the tower's weapon mechanics
  never see it** (no preHit, hit, crit or kill hook runs for it): the layers do not trigger each other, so a weapon's
  on-kill explosion never fires on a poison kill and no weapon mechanic can loop with an element. Kills, gold,
  experience, assists, splitters and the other towers' death hooks work as for any hit. `BuildSource` has a fourth
  value, `'element'` (damage meter column, events).
- Two files outside CORE's list had to change by one line to compile: `src/rpg/book/derive.ts` (labels of the two new
  node kinds) and `src/rpg/ui/host.tsx` (the meter's source may be `'element'`).

### The steps, in order

1. **Data** (`src/rpg/data/elements/<element>.ts`, replace the stub; keep the node ids: they are the slugs of the
   names). Use the helpers of `src/rpg/data/elements/kit.ts`: `root()`, `branch()` (chains the five nodes, places
   them, sets costs and requirements), `ranks()`, `statusStats()` (the three meter stats). Export
   `ELEMENT: ElementDef` with: name, `meter` (decision 4's name), line, role, counters, colour, the three
   `branches` (ids are slugs), `status` (the stat ids of build-up a second of fire, meter's most, seconds it lasts,
   optional `threshold` and `decay` = share of the meter lost a second), `stats`, `mechanics` (the root grants the
   first: the base effect; a keystone that improves a branch mechanic says `upgrades: '<that mechanic>'`), `nodes`.
   Remove `stub: true`. `bun test tests/rpg_data.test.ts -t <element>` must be green.
2. **Mechanics** (`src/rpg/sim/elements/<element>.ts`): `export const ELEMENT = defineElement({ id, potency, abilities,
   passive })`. `potency(stats)` is a tower's application strength (Poison: the damage a second of one point of the
   meter, `dps x poison.damage %`); it is stored with each contribution and decides "the strongest". Each ability
   belongs to one mechanic of your data and listens to one trigger. A mechanic read only through `ctx.has` by another
   ability goes in `passive`. Nothing else: no state of your own on enemies (use the meter, stacks, `readyOn`).
3. **Tests** (`tests/rpg_element_<element>.test.ts`): copy Poison's coverage test first.
4. **Bots**: `bun scripts/rpg-balance.ts profile --builds=<w>/spec/<form>,<w>/spec/<form>/el:<element>[:<branch>+<branch>]
   --levels=20,40` on a Gatling (`gunner/spec/gatling`), a Cannon (`cannon/spec/heavy`), a Railgun
   (`railgun/spec/velocity`) and a Beam (`beam/spec/focus`); then `bun scripts/rpg-bots.ts --bench --element=<element>`
   (milliseconds a tick with every tower of a full board carrying your element; budget 2).
5. `bunx tsc --noEmit`, `bun test tests/rpg_` (all green), report.

What Poison measured (CORE, `profile`, one tower 30 s at level 40, damage against the build without an element;
crowd / armour / boss; with rule B): Gatling +16% / +59% / +20% (it was +76% against armour before rule B; its bullets
land about 81% there, so the rest is Poison's own damage), Toxic Rupture boss +26%, Toxic Wasteland armour +139%;
Heavy Cannon crowd capped / +44% / +25%; Hypervelocity Railgun +26% armour / +27% boss (Rupture armour +64%); Focused
Beam +27% / +22% / +4% (Wasteland crowd x2.9). Boards: an all-Gatling board wave 135 -> 142 with Poison; the `human` bot
159 / 152 / 163 -> 169 / 168 / 172 (seeds 1 to 3) with Poison on every other tower; `--elements=none` reproduces the
documented 159 / 152 exactly (the board numbers were taken before rule B). A full board with Poison on all 30 towers:
0.65 ms a tick (0.50 without). Area mechanics (pools, bursts) on a single-target tower (the
Beam) add the most, because its DPS is high and it had no area of its own. Bound your area mechanics' targets and
split what they pass on (Toxic Rupture shares its Toxicity among the enemies it hits: a chain of bursts dies out).

### Triggers (specification section 18), one-line examples from Poison

| Trigger | Runs for | Poison |
|---|---|---|
| `tick` (ON_STATUS_TICK, every 0.25 s) | the strongest contribution with the mechanic | `poison.toxicity`: `ctx.dot(e, dt)` |
| `death` (ON_ENEMY_DEATH) | the same, on the dead enemy (readable during the call; `ctx.killer`) | `poison.residue`: `ctx.zone({...})`; `poison.transmission`: `ctx.spread(...)` |
| `threshold` (ON_THRESHOLD_REACHED) | the strongest contribution whose own threshold is reached | `poison.rupture`: `ctx.consume(e, ...)` then `ctx.explode(...)` |
| `statusApplied`, `expire`, `shieldBroken` | the strongest contribution with the mechanic | (none) |
| `apply`, `hit`, `attack`, `impact` | the tower that acted (its mechanics now) | (none; Gravity's impact anchors, Electricity's shield hits) |
| `zoneEnter`, `zoneTick`, `zoneExpire` | the zone's tower (its mechanics when the zone was made) | (none: Poison's pools use the zone's own `dps` and `apply`) |

Order (deterministic, in `core/engine.ts`): enemies walk, pull orders move them, buckets, status ticks (damage over
time; `tick`, `expire`), towers fire (every hit applies build-up inside the damage pipeline **before** its kill is
processed, so a lethal hit qualifies its enemy for on-death effects; nothing else of an element runs inside a hit),
projectiles, weapon zones, the weapons' actions, then the element step: zones tick, queued triggers run, then the
deaths of the tick in order (deaths these cause are appended and processed in the same pass). Every death is
processed once. Effects started by a death run after the attack that caused it.

### Primitives (specification section 17): `ctx.<name>` (types.ts says every option)

| Primitive | Call | Example |
|---|---|---|
| APPLY_STATUS, ACCUMULATE_BUILDUP | `apply(e, amount, { depth })` | pools with Toxic Wasteland: the zone's `apply` |
| CONSUME_STACKS | `consume(e, amount)`, `addStacks`, `consumeStacks` | a burst: `ctx.consume(e, meter * ruptureCost)` |
| DAMAGE_OVER_TIME | `dot(e, seconds, factor?)` (split by contributions) | `ctx.dot(e, dt)` |
| AREA_DAMAGE | `explode(x, y, r, amount, { apply, targets, exclude, shieldMult })` | the burst |
| SPREAD_STATUS | `spread(x, y, r, amount, { targets, exclude, clean, below, filter })` (the nearest ALLOWED enemies) | Death Transmission; Fire `below: igniteAt`; Radiation `clean` |
| CREATE_GROUND_ZONE | `zone({ x, y, r, seconds, dps, apply, applyMax, slow, pull, every, shieldMult })`; a live zone shows `every` | Death Residue; Fire's Scorched Earth `applyMax` |
| CHAIN_EFFECT | `chain(from, { jumps, range, amount, falloff, apply })`: build-up before damage; `ctx.reached` lists the enemies | (Electricity) |
| ATTRACT_ENEMIES | `pull(anchorEnemyOrPoint, r, tiles)`; or a zone's `pull` (tiles a second) | (Gravity) |
| DISPLACE_ENEMY | `displace(e, tiles)` | (Gravity's Reverse Pull) |
| MODIFY_MOVEMENT | `slow(e, share, seconds)`; for a shared meter use `best(e, '<slow stat>')`: the strongest applies, never the sum | (Frost, Gravity) |
| FREEZE_ENEMY | `freeze(e, seconds)` returns the seconds it really holds (0 refused); `frozen(e)` | (Frost) |
| MODIFY_ARMOR | `shred(e, share, seconds, { set })` | (Corrosion: `set`, it follows the meter) |
| MODIFY_VULNERABILITY | `expose(e, share, seconds, { set })` | (Radiation: `set`; Corrosion's keystone) |
| MODIFY_HEALING / MODIFY_REGENERATION | `healCut(e, share, s, { set })` / `regenCut(...)` | (Radiation) |
| MODIFY_SHIELD_DAMAGE | the `shieldMult` option of damage, explode, chain, `dot` and a zone | (Electricity) |
| CAPPED_HEALTH_DAMAGE | `healthDamage(e, shareOfMaxHealth)` | (Void) |

Reading: `meter(e)`, `cap(e)`, `stacks(e)`, `on(e, element?)`, `classOf(e)`, `stat(id)`, `has(mechanic)`, `depth`,
`potency`, `killer`, `near(x, y, r)` (a query buffer: copy before you query again), `zonesAt`, `inside(zone)`,
`readyOn(e, slot 0..7, seconds)` (per-enemy cooldowns), `ready(slot 0..7, seconds)` (per-tower cooldowns),
`tally(e)` / `addTally` / `consumeTally` (a second counter beside the stacks), `own(e)` / `addOwn` / `takeOwn` (a value
the acting tower keeps on the enemy for itself), `left(e)` (seconds the status has left), `frozen(e)`, `best(e,
stat)`, `landed`, `show(e, x, y)` (an `elementTrigger` event for the picture). A 'hit' ability's hit carries `share`
(its application share) and `applied` (the build-up it added). Renewing a slow or a shred / expose every status tick
makes an event only when it starts or changes by a point. `damage` and `healthDamage` inside status ticks spend no
effect budget (once per enemy and tick is bounded); elsewhere they do. A meter's decay stat is in % a second.
Regeneration today is the shield's recharge; healing is the healers'. "Today" because the enemy round may add more.

### Stacking, refresh and ownership (state.ts, tested)

One meter per element per enemy, shared by every tower, up to the highest `max` of the towers that applied it. Every
application refreshes the status to at least its tower's `seconds`. Each tower keeps one contribution (potency,
mechanics it had unlocked, depth, its time, its part of the meter); the same tower renews its own; a new tower takes a
free place or replaces the weakest if stronger (four at most). Damage over time is split by the parts, each at its own
potency, credited to its own tower. An enemy trigger runs once per mechanic for the strongest contribution that has
that mechanic: ordinary poison never gains Pandemic. A spread or a burst carries its contribution's mechanics one
depth deeper. An enemy takes one spread of an element per 0.25 s (so two death effects that spread to the same
enemies in one go give one spread: order your death abilities, the first wins; Poison runs Pandemic before Death
Transmission). Elites, champions and bosses take less build-up (`ELEMENT_LIMITS.resist`).

### How to write a node

The shape (the lint checks it): node 1 an attribute (3 ranks of 1 point, numbers only), nodes 2 to 4 mechanics
(grant a mechanic) and enhancements (numbers only), exactly one of them 1 rank and the other two 3 ranks (the table
under decision 3 says which), node 5 the keystone (1 rank of 3 points, grants a mechanic). Rank texts: the WHOLE effect at that rank, one line, the number with its unit,
no closing full stop, British spelling (`Toxicity build-up +40%`). Every mod's number must be in its rank text. Nodes
modify only your own stats (`<element>.*`): an element adds mechanics, not plain damage. Mechanic texts may be longer
and print every number from a stat as `{<element>.stat}` (no bare number). Distances are range units (4 to a tile)
and converted with `units()`; seconds in `s`; shares in `%` on the sheet, fractions in ctx calls (`/ 100` once).
Numbers scale with the game through the tower's direct DPS (`ctx.stat('dps')`), as Poison's do.

### How to test (`src/rpg/sim/elements/core/testkit.ts`)

`elementBench({ weapon, element, nodes, level, elements, mechanics })` (a fight on the straight test lane, one tower
with its form and element; no weapon mechanics unless you pass `mechanics`), `addTower`, `foe(f, d, {...})` (a still
enemy), `probe(f, tower, (ctx) => ...)` (run primitives as the tower would: set up a meter, kill an enemy),
`meterOf`, `contributionsOf`, `stateOf`, `coreOf(f).counts`, `skip`, `collect`, `elementCoverage(def, impl, source)`.
Hold a tower's fire with `(f.tower(id) as { pausedUntil: number }).pausedUntil = 1e9`. Read numbers from the data
(`base()`, `modOf()` in Poison's test), never write them into a test. Test one thing per mechanic, the keystone's
change, the interaction with another tower of the same element, and that your effects stop (depth, guard, zones end).

### The known balance risk

Area effects sized from a single-target tower's damage add the most: Poison's Toxic Wasteland on a Focused Beam is
about x2.9 in crowds (the Beam's DPS is high and it had no area of its own). Keep zone and explosion damage per enemy
modest, bound targets, split what you pass on, and use the core's caps; the lead runs a balance pass over all eight
afterwards.

### Limits (`ELEMENT_LIMITS`, rules.ts; your own numbers are stats in your data file)

Contributions 4; meter 400, stacks 50, seconds 20 at most; status tick 0.25 s; threshold guard 0.25 s; depth 4, a
spread passes at most 80% to at most 8 enemies; explosion targets 24, chain jumps 8; effects 120 a tower and 1500 in
all a tick, queued triggers 1200 a tick (over: dropped, counted in `FightStats.droppedBy`); zones 6 a tower, 48 in all
(the oldest gives way), 2 of one element count on one enemy per zone tick, 30 enemies a zone tick, radius 3 tiles, 15
s; pulls 0.08 tiles a tick from all anchors together, life budget 4 / 2.5 / 1.2 / 0.5 tiles (normal, large, champion,
boss) times resistance 1 / 0.6 / 0.35 / 0.15, enemies before the anchor slowed 30%; freeze immunity 3 s after a freeze
(or the boss rule's, if longer); health damage at most 10% of maximum health a call, class resistance, and at most 20
times the wave's reference hit; shield multiplier 0.25 to 3; heal and regeneration cuts 75%. Slows 60%, shred 75%,
extra damage taken +100% and the boss rule are the game's `CAPS` and `STATUS_RULE`, shared with the weapons.

### Forbidden

Editing anything outside your three files; state of your own on enemies or towers (module-level maps keyed by
enemy); `Math.random` or wall-clock time (use `ctx.random`, `ctx.time`); a number in code that is not a stat (except a
fraction conversion); an effect without a bound (depth, targets, a cooldown or a guard); moving an enemy any way but
`pull` / `displace` / a zone's `pull`; changing a weapon's numbers or behaviour; names, mechanics or art from another
game or a film; plain "+x% damage" nodes.

### Names: one word, one thing (the owner allows renames; the lead decides)

The rule for every owner: a word in a player-facing name means ONE thing in the whole game. Do not reuse a word that
today's weapons, upgrades or mechanics use for something else ("Overload", "Charge", "Pressure", "Heat", "Static",
"Shock", "Burst", "Pulse", "Discharge", "Spark", "Chain"), nor a name another element uses. Adjectives that keep their
plain meaning (Deep, Critical, Death, Persistent, Expanding) are fine. `elementNameCollisions()` in lint.ts lists whole
names; the word list below was checked by hand against every name in the game. Proposals (renames only when the lead
agrees; the owner of each element makes them in its own file, keeping the node ids or updating its tests):

| Element | Collision | With | Proposal |
|---|---|---|---|
| Poison | Pool Expansion | Corrosion's Pool Expansion | **done**: "Wider Pools" (`e:poison/wider-pools`) |
| Poison | "burst" in texts | the glossary: a burst is a burst of fire | **done**: it ruptures ("Rupture damage", "Toxicity to rupture") |
| Corrosion | Pool Expansion | Poison (before the rename) | "Wider Acid" |
| Electricity | branch Overload, Critical Overload, Shield Overload | the Arc's Overload upgrade, Overload Rounds, Overload Discharge | branch "Breakdown", "Total Breakdown", "Shield Burnout" |
| Electricity | meter Voltage, Critical Voltage, Persistent Voltage | the Arc's form High Voltage | meter "Surge", "Critical Surge", "Lasting Surge" |
| Electricity | Charge Capacity, Residual Charge | the Arc's charge and many "Charge" upgrades | "Surge Capacity", "Residual Surge" |
| Electricity | Death Discharge, Ground Discharge, Discharge Expansion | the Arc's discharge | "Death Jolt", "Ground Jolt", "Wider Jolts" |
| Electricity | branch Chain Reaction | Cannon's Chain Reaction | "Crackle" |
| Electricity | branch Static Field | the Arc's Static Link, Static Charge | "Crackling Ground" (Lightning Field stays) |
| Gravity | meter Pressure, Gravitational Pressure | Chain / Critical / Rising Pressure, Pressure Cascade (Thermal Rupture's pressure) | meter "Weight", "Gathering Weight" |
| Gravity | Critical Mass (step B3) | Radiation's branch and keystone Critical Mass | "Critical Weight" (Radiation keeps Critical Mass) |
| Gravity | Compression (step B2) | its own branch Compression | "Compaction" |
| Gravity | Singularity | the Beam's left-over mechanic "Singularity Lens" (nothing grants it) | Gravity keeps it; the lead removes the Beam's leftover |
| Gravity | Attraction Pulse | the Beam's Shock Pulse, Bonus Pulse | "Attraction Wave" |
| Fire | meter Heat, Volatile Heat | the Beam's Heat (beam.focus), Kept / Lance / Lock Heat | meter "Embers", "Searing Blasts" |
| Fire | Volatile Heat | the Cannon's Volatile | (same rename) |
| Radiation | Radioactive Burst | the glossary's "burst"; Capacitor Burst, Rail Burst | "Radioactive Blast" |
| Corrosion | Armor Dissolution | British spelling | **done** in the stub: "Armour Dissolution" |

The Arc's "charge" stays the Arc's. "Corrosion" is both the element and its meter (decision 4; one thing). "Exposed
Structure" keeps "Exposed" in its meaning (takes more damage).

## What the screens and the renderer read

For SCREENS (the model, `src/rpg/model.ts`; types in `src/rpg/contract.ts`):

- `ELEMENTS` (`src/rpg/data`): the eight `ElementDef`s (name, meter, line, role, counters, colour, branches with
  focus, stats, mechanics, nodes). `stub: true` = listed, not choosable yet.
- `elementOptions(build)`: the eight with `can`, `chosen`, `blockers` (plain sentences: "Needs a form first.",
  "Needs tower level 14 (it is 12)."). `pickElement`, `clearElement`, `resetElement`, `elementPoints(build)`
  `{ total, spent, free }`. In the fight: `pickElement(tower, element | null)`, `resetElement(tower)`, `buy(tower,
  node)` for element nodes too.
- `sheet(build).element`: `ElementSheet | null`: `def`, `pointsTotal/Spent/Free`, `meter` (its name), `lines` (the
  element's numbers: the meter's three, then the parameters of unlocked mechanics), `mechanics` (unlocked ones with
  their text and lines, the base effect first), `branches` (`points`, `keystone` owned). `sheet.mechanics` and
  `sheet.lines` stay the weapon's.
- `offer(build, 'e:<el>/<node>')`: as for every node, plus `pool: 'element'` (pointsFree / pointsAfter are element
  points) and `changes`: for each mechanic the node switches on, `before` (the text of the mechanic it improves, as it is
  now; '' when new) and `after` (its text with the numbers after the purchase): the "Current / After upgrade" of the
  specification. `lines` lists only the element's numbers that change ("Spread radius 6 -> 8, +2"). The root's offer is
  the choice of the element (blockers, the base effect in `gains`).
- `treesOf(build)` lists `e:<el>` when the tower has one; `treeNodes('e:poison')`, `links('e:poison')` as for any
  tree; node `branch` and `kind` ('root', 'attribute', 'mechanic', 'enhancement', 'keystone'); `col` 0.5 / 2.5 / 4.5,
  rows 0 to 5.
- Enemy details: `EnemyView.elements` (bits by `ELEMENT_IDS`), `elementFill` (0..1 by element), status bits
  `ST_ELEMENT`, `ST_FROZEN`, `ST_PULLED`.
- Changing an element: between waves only. `FightView.waveRunning`; `elementChangeBlocked(build, waveRunning)` and
  `{ waveRunning }` on `elementOptions` / `offer` give the reason "Change between waves." to show; the fight's
  `pickElement(tower, null | other)`, `resetElement` and `respec` (on a tower with an element) refuse with code 'wave'.
  The first element and element points: any time. The tower panel opens the tree; buying happens in the tree screen
  (`buy(tower, node)` as for every node).

For VIEW (the fight's public views, `src/rpg/sim/contract.ts`, read each frame, nothing allocated):

- `TowerView.element`, `TowerView.elementMechanics` (unlocked ids, the base effect first).
- `EnemyView.elementTop` (the element index of its FULLEST meter, -1 none) and `elementTopFill` (0..1): the thin
  line under the health bar and the colour at its feet, for every affected enemy, also in swarms (two getters over
  eight numbers: cheap for 450 enemies). Marks only on elites, bosses and the tapped enemy (the screens' rule).
- `EnemyView.elements` (bitmask), `elementFill` (live array, by `ELEMENT_IDS` index), `pullX/pullY` (the anchor of the
  last pull, while `ST_PULLED`), `ST_FROZEN`. Cheap for 400 enemies: two field reads each.
- `FightView.elementZones`: `ElementZoneView` (id, element, tower, mechanic, x, y, r in tiles, born, until, power 0..1,
  `pulls`). Live list.
- Events (`FightEvent.element` set on all; `name` the element mechanic; `source: 'element'`; at most 96 a tick):
  `elementExplosion` (x, y, r, amount, enemy it came from), `elementSpread` (x,y -> x1,y1, enemy reached, amount),
  `elementChain` (one jump), `elementPull` (anchor x, y, r, amount = enemies moved), `elementFreeze` (enemy, seconds),
  `elementZone` (a zone born or grown: x, y, r, seconds), `elementTrigger` (a mechanic fired on an enemy). Elemental
  damage is `hit` with `cause: 'element'`, `source: 'element'`, `element` set. Colours: `ElementDef.colour`, a
  `'#rrggbb'` string: the one source for both (taken from the screens' palette; Gravity and Void moved apart:
  Gravity `#d27bff`, Void `#8c90ff`).
- For the enemy details: `EnemyView.elementStacks` (stacks by element: "14 of 20") and `elementUntil` (the fight
  time each status ends: seconds left = until - time). `levelUp` events carry `name: 'elementPoint'` when that level
  brings an element point.
- `ElementDef.counters` are two or three words of one vocabulary (`COUNTERS` in `src/rpg/data/elements/kit.ts`:
  Crowds, Armour, Shields, Fast enemies, Tough enemies, Bosses, Healing); `role` fits one picker line (at most 28
  characters). The lint enforces both.

## The lead's decisions after the owner's answers (12 December; these override the tables above)

The owner's answers are in `../BFG_OWNER_DECISIONS.md`. For element owners they mean:

**Names.** The owner allows old upgrades to change so that one word means one thing, and prefers the names of the
element specification. So:

- Branch names and keystone names stay exactly as the specification writes them (British spelling): no owner renames
  a branch or a keystone.
- Old upgrades that collide with them are renamed by a separate NAMES agent, at the same time as you work (the
  Cannon's Chain Reaction and Volatile, the Arc's Overload, Overload Rounds and Overload Discharge, Static Link and
  Static Charge, the Arc's form High Voltage, the four "Pressure" names of the Beam and Cannon synergy, the Beam's
  "Heat" which becomes "Focus", the Beam's left-over Singularity Lens). If the lint warns that one of YOUR names is
  also used by one of these old things, that warning is expected until NAMES is done: note it, do not rename.
- Meters stay as decision 4 names them: Heat, Chill, Toxicity, Corrosion, Voltage, Pressure, Contamination, Decay.
- Steps that DO change (a word that is a weapon's core mechanic, or two elements with one name):

| Element | Specification | Name in the game |
|---|---|---|
| Electricity | Charge Capacity | Voltage Capacity |
| Electricity | Residual Charge | Residual Voltage |
| Electricity | Death Discharge | Death Jolt |
| Electricity | Ground Discharge | Ground Jolt |
| Electricity | Discharge Expansion | Wider Jolts |
| Gravity | Critical Mass (Compression, step 3) | Critical Density (Radiation keeps Critical Mass) |
| Gravity | Compression (the step, not the branch) | Compaction |
| Gravity | Attraction Pulse | Attraction Wave |
| Fire | Volatile Heat | Searing Blasts ("Volatile" will be an enemy modifier) |
| Radiation | Radioactive Burst | Radioactive Blast |
| Poison | Pool Expansion | Wider Pools (done) |

  Everything else keeps the specification's name (Corrosion keeps Pool Expansion). In texts: the Arc keeps "charge"
  and "discharge", so Electricity's texts say voltage and jolt; a "burst" is a burst of fire, so explosions of an
  element are a blast, a rupture, an implosion or a collapse; an element's lasting damage by fire is "burning", the
  word the game already uses for fire damage over time.
- Node ids follow the names in the game (slugs), as the stubs do; where you rename, change the id in your data file
  and nowhere else needs it.

**How strong.** Poison's first numbers are too generous in places (a Beam with Toxic Wasteland about x2.9 in
crowds). Aim, for a tower at level 40 with one full branch, measured as the guide's step 4 does against the same
build without the element:

- a damage element (Fire, Poison, Void; Electricity against shields) adds about +20% to +40% where it is at home,
  at most about +60% in its single best cell, and +5% to +15% where it is not;
- an area effect (zones, explosions, spreads) on a single-target tower stays under about +80% in a crowd: bound the
  targets, split what is passed on, keep damage per enemy modest;
- a support or control element (Frost, Gravity, Corrosion, Radiation) is measured by what it does for the board:
  run a second tower of another weapon beside it (`addTower` in the testkit, or a two-tower `profile`) and report
  that tower's gain and the pair's; its own damage gain may be small or zero. A support element should lift a
  partner by about +15% to +35% against what it is meant for (Corrosion: armoured; Radiation: healed or tough;
  Frost and Gravity: time in range and crowd density for area weapons);
- nothing may stop an enemy for good: freezes, pulls and slows obey the core's limits, bosses resist.

The lead runs one balance pass over all eight afterwards; give honest numbers, weak cells included.

**While you work, six other owners edit their own three files and a NAMES agent edits the weapons' names.** Run
`bun test tests/rpg_element_<yours>.test.ts tests/rpg_data.test.ts tests/rpg_elements_core.test.ts` often and the
whole `bun test tests/rpg_` before you report. If a test of another element or of a weapon fails, it is probably
mid-edit by its owner: wait a minute and run again; do not touch it; say so in your report if it stays red.
`bunx tsc --noEmit` likewise: fix only errors in your own files.

## Second pass of the core (CORE, after the eight owners)

What the owners asked for, as it was built (types.ts says every option; `tests/rpg_elements_core.test.ts`,
"second pass", tests each):

1. `spread` takes `clean` (only enemies without the status), `below` (only enemies whose meter is below a value) and
   `filter`; the nearest ALLOWED enemies are taken, and spread lines are drawn. Fire's Flame Transmission and Death
   Ignition (`below: igniteAt`) and Radiation's Contamination Transfer (`clean`) use it.
2. A zone's `applyMax`: its build-up stops at that meter. Fire's Scorched Earth uses it (its zoneTick is gone).
3. `{ set: true }` on `shred`, `expose`, `healCut`, `regenCut`: the acting tower's value is set exactly, so it falls
   with the meter. Per-tower values (shred, expose) never touch another tower's; a cut is one per enemy: the strongest
   wins and only its own tower may set it lower. Slows were left as they are (they are shared with the weapons and
   lapse by themselves within the seconds given). Radiation (vulnerability, cuts) and Corrosion (shred) set by the
   meter now; inside their own keystone zone (Nuclear Fallout, Acid Wasteland) the zone's value is the least.
4. Renewals no longer flood events: a slow makes a 'slow' event when it starts or changes by a point; a shred or
   expose a 'mark' event when it starts or changes by a point.
5. `frozen(e)`; `freeze` returns the seconds it holds. Frost uses both (its own cooldown-slot workaround is gone).
6. `tally` (a second counter per element and enemy), `left(e)`, and per-tower `ready(slot, seconds)`. Void keeps
   Accelerated Consumption's exposure in the tally, so an implosion resets only its own Instability.
7. `damage` and `healthDamage` made in status ticks spend no effect budget (bounded by enemies x statuses x
   abilities, once per tick), so one Void tower decays a hundred enemies.
8. "The strongest applies, never the sum" for a shared meter's slow: `best(e, stat)`, the largest slow stat among the
   contributions on the enemy, times the meter's fill. Frost and Gravity both use it.
9. The decay stat is a share of the meter's most lost a second in % (Fire: "10%"); the core divides by 100.
10. A second threshold per element: not built (Gravity's checks in 'apply' are cheap and exact; a second threshold
    would double the threshold bookkeeping of every element for one user).

Electricity's wishes: `shieldMult` on a zone and on `dot`; `own` / `addOwn` / `takeOwn` (each tower adds up its own
hit worth between its jolts: two towers never spend each other's); `chain` gives build-up before damage (an enemy the
jolt kills carries it into its death effects) and `reached` lists the enemies; a live zone shows `every`; a 'hit'
carries `share` and `applied`. Electricity uses `own`, `hit.share` and the zone's `shieldMult` now.

Instruments (`scripts/rpg-balance.ts`, `scripts/rpg-bots.ts`):
- `el:<element>:root`: the element with its root only (the base effect).
- Scenarios (`profile --scenarios=...`, the element report): `dense`, `stream`, `runners`, `healed`, `shield`, `tank`
  (endless health, armour 0.35 hits), `tank8` (armour 8 hits: the planned scale), besides `crowd`, `armour`, `boss`.
- `bun scripts/rpg-balance.ts elements --element=<id>|all [--jobs=4] [--out=dir] [--impl=draft.ts]`: for each element,
  six carriers (Gatling, Heavy Cannon, Railgun, Beam, Cruise Missile, Arc) x root and each full branch x nine scenarios
  (own gain), and Gatling / Heavy Cannon carriers beside a Gatling / Heavy Cannon partner (partner's gain / pair's
  gain). All eight in about 45 s on four workers.
- `bun scripts/rpg-balance.ts pair --build=<carrier with el:> --partner=<build>`: one carrier and partner, all scenarios.
- `bun scripts/rpg-bots.ts --bench [--element=<id>|all] [--deaths]`: the full board, with an element on every tower,
  and with enemies that die and are replaced (death effects run).

## Third pass of the core (CORE, the review's findings; no strength number changed)

- **A tick's work is bounded and nothing is lost** (findings 4 and 5). Enemy triggers (threshold, status applied,
  shield broken), tower triggers and deaths run while the tick's work units last (`work.units` 300: one per trigger
  or death, plus one per enemy an effect reaches), and stop early once a tower has used all but `work.spare` (25%)
  of its effects a tick; the rest waits, in order, for the next ticks (at least one of each runs every tick). A death
  that waits is kept as a snapshot; a trigger that waited past its tick still runs if its enemy dies meanwhile (on
  the enemy as it died). The queues are bounded (`queue.enemy` 4000, `queue.deaths` 2000); past them a trigger or a
  death is dropped and counted (`FightStats.droppedBy`: 'element enemy triggers', 'element triggers', 'element
  deaths'); a dropped threshold never leaves its `pending` bit set. These numbers are in `ELEMENT_WORK` (engine.ts)
  until ENGINE moves them into `ELEMENT_LIMITS`. Status ticks run in 15 slices (`e.id % 15`).
- **Pulls go along the lane** (finding 10): `ctx.pull` and pulling zones take only enemies at most the radius
  further along the lane than the anchor (and hold, with the behind slow, those at most the radius behind it); an
  enemy near in a straight line on another stretch of a winding lane is left alone.
- **Gravitational Collapse** waits for the enemy's maximum Pressure (section 10); Singularity anchors at the affected
  enemy for every weapon (section 10 allows it).
- **The spreadShare rule** (finding 6): the receivers of one spread together get at most `spreadShare` (0.8) of the
  source's meter: "X% to each of N" is X% each while N x X% <= 80%, 80% / N each beyond it. `burst: true` (Frost's
  nova, a fixed chill of the tower's own) is not capped.
- **Every number in a rank text is a stat** (finding 3): write `T('… {stat} …')` (kit.ts `templates`); the lint
  refuses a bare number that is not one of the rank's own mods, a templated stat or in `TEXT_NUMBER_EXCEPTIONS`.
  Mechanic texts at most 320 characters and the `line` at most 140 are now hard limits.
- **Classes**: the core reads the fight's status class (`normal`, `large`, `champion`, `boss`); Elite is a tier and
  resists as its class (the old `elite` rows of `ELEMENT_LIMITS.resist` and `health.resist` are no longer read).
- **New enemies**: element meters and the heal and regeneration cuts last `statusTime` as long (Resistant: half);
  slows, freezes and tags already did through the fight. Chain jumps and spreads never choose a hidden enemy (a
  Phantom); explosions, zones and its own statuses still reach it.
- Tests: `tests/rpg_elements_core.test.ts` ("third pass: the work of a tick") and `tests/rpg_elements_pass3.test.ts`.

# Build plan: ages, per-tower advancement, abilities, new look

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

For every agent building BUILD.md. Read this first, then `src/types.ts` (the contract) and, if you touch
abilities, `src/abilities/api.ts` (the framework). Where this plan and FINAL.md / BUILD.md disagree, this plan
records the ruling (section 7).

State at hand-over: the eight families are renamed everywhere (`shooter bombard snare treasury marksman rally
plague storm`); the contract, the ability framework, the generated ability data, the status functions, eight
stub family modules and a test harness exist; the game still plays exactly as before (Mk tiers, no ages, no
picks). `bun run typecheck`, `bun test`, `bun run build` are green.

## 1. Ownership (one owner per file)

| Role | Owns (create/edit) | Must not touch |
|---|---|---|
| **Simulation core** (1 agent) | `src/game.ts`, `src/config.ts`, `src/path.ts`, `src/abilities/api.ts`, `src/abilities/statuses.ts`, `src/abilities/registry.ts`, `src/abilities/define.ts`, `src/abilities/cards.ts`, `src/data/ages.ts`, `src/data/marks.ts`, `src/data/entity.ts`, `scripts/**` (incl. `gen-abilities.ts`), `tests/**` except the family test files below, `tests/harness.ts` | family modules, renderer, UI |
| **Ability: shooter** | `src/abilities/shooter.ts`, `tests/abilities_shooter.test.ts` | everything else |
| **Ability: bombard** | `src/abilities/bombard.ts`, `tests/abilities_bombard.test.ts` | " |
| **Ability: snare** | `src/abilities/snare.ts`, `tests/abilities_snare.test.ts` | " |
| **Ability: treasury** | `src/abilities/treasury.ts`, `tests/abilities_treasury.test.ts` | " |
| **Ability: marksman** | `src/abilities/marksman.ts`, `tests/abilities_marksman.test.ts` | " |
| **Ability: rally** | `src/abilities/rally.ts`, `tests/abilities_rally.test.ts` | " |
| **Ability: plague** | `src/abilities/plague.ts`, `tests/abilities_plague.test.ts` | " |
| **Ability: storm** | `src/abilities/storm.ts`, `tests/abilities_storm.test.ts` | " |
| **Renderer** | `src/render.ts`, `src/sprites.ts` (replaced by a sprite renderer; new files under `src/view/`), `src/fx.ts`, `src/dev/showcase.ts`, `showcase.html` | `src/art/**`, `public/art/**`, `art/**` (art team), game logic |
| **UI** (may be split; the lead assigns files) | `src/ui/**` (except `src/ui/ages/**`, owned by the UI-ages agent), `index.html`, `src/main.ts`, `src/save.ts`, `src/dev/fake-*.ts` | simulation, renderer |
| **UI ages components** | `src/ui/ages/**`, `ui-ages.html` | |
| **Sound** | `src/audio.ts`, `src/audio-map.ts` | |
| **Art team** | `art/**`, `public/art/**`, `src/art/**` | |
| **Contract** | `src/types.ts`: anyone may ADD fields/methods (re-read right before editing, keep the edit small); never rename or remove without telling the lead | |
| **Generated** | `src/data/abilities.ts` is written only by `bun run scripts/gen-abilities.ts` from `concept/docs/abilities/abilities.json` | hand edits |

If you need a change in a file you do not own, say so in your report (or message its owner); do not edit it.
Ability agents who need something from the framework (a new ctx method, a new hook) ask the simulation core;
until it lands they keep their need behind the escape hatches: `t.ab` slots, `ctx.famState()`, their reserved
`EF_FAMILY[f]` bits, `FamilyHooks.fire`.

## 2. The hooks (src/abilities/api.ts has the exact types and the may/must rules)

A family module is `defineFamily(family, { A: [...], B: [...], C: [...] }, familyHooks?)` with one `tier(id,
hooks, { listensDeaths? })` per tier, in path order. Numbers come from the generated data: `num('shooter.volley.5',
'every')`, never literals. `buildHooks(t)` (registry.ts) turns a tower's owned tiers into `t.hk`, a table of
arrays (null when empty) the core iterates at each call site; it is rebuilt only when `t.paths` changes.

| Hook | Signature | Called by the core (game.ts) |
|---|---|---|
| `stats` | `(t, s: TowerStats, ctx)` | `recompute()` -> `computeStats(t)`, after levels, age step, perks, meta; before boosts and `computeTiles` |
| `boost` (rally) | `(rally, recv, out: BoostOut, inRange, ctx)` | `recompute()`, the Rally pass, for every (rally with the hook, other tower) pair; strongest wins after |
| `aura` | `(t, ctx)` | `recompute()`, after all stats and the Rally pass; writes received fields of other towers (coolRate, payRate, patron, chillSrc, borrow, ascend, marks, link) |
| `step` | `(t, dt, ctx)` | `towerStep()`, every step, before the tower fires; timers, meters, dynDmg/dynRate |
| `stepFamily` (family) | `(dt, ctx)` | `step()`, once per step per family present on the board, after `towerStep` |
| `fire` (family) | `(t, ctx) => boolean` | `fire(t)`: used instead of the core fire for a tower owning >= 1 tier; `ctx.baseFire(t)` falls back |
| `shot` | `(t, free, ctx)` | after every successful fire (Echo repeats and free shots included) |
| `preHit` | `(t, e, h: HitMod, ctx)` | `hurt()`, before crit/Exposed/armour, unless `F_NOHOOK` |
| `hit` | `(t, e, taken, crit, ctx)` | `hurt()`, after damage landed, unless `F_NOHOOK` |
| `kill` | `(t, e, ctx)` | `kill()`, immediately, for the credited tower; no hurt/query here, use `ctx.defer(e)` |
| `onDeath` (family) | `(e, killer, ctx)` | `processQueue()` (death queue, QUEUE_CAP 120/step) for every death while any tower of the family has a `listensDeaths` tier |
| `pulse` | `(t, x, y, r, hits, n, ctx)` | `fireCryo()` (snare), after slow + damage |
| `land` | `(t, shell, hits, n, ctx) => boolean?` | `shellStep()`, after the core blast / pool landing; `true` keeps the shell flying (Skip Shot) |
| `zoneTick` | `(t, z, hits, n, ctx)` | `zoneStep()`, every 0.25 s tick of a zone owned by t |
| `payout` | `(t, amount, ctx) => number` | `treasuryStep()` and Harvest payouts; returns the gold the core pays |
| `waveClear` / `waveCall` | `(t, wave, ctx)` | `runDone()` / `callWave()` |
| `built` / `advanced` / `picked` / `sold` | `(t, ctx)` / `(t, fromAge, ctx)` | `build()`, `advance()`, `pick()`/`advance()`/`changePick()`, `sell()` |
| `cardVars` | `(t, vars, ctx)` | `pickOffer()`: extra template variables for the card number line |

Cost rules (binding): hooks run only for towers owning the tier; no allocation per call; module-level scratch
buffers; pass your own `out` array to every ctx query; damage only via `ctx.hurt`, movement/CC only via
`statuses.ts`; 48 hits per shot (`ctx.canHit()`); secondary damage (bounces, arcs, fragments, bursts) uses
`F_NOHOOK` so it never recurses; Skystrike via `ctx.claimStrike()`; free shots via `ctx.freeShot()`.

### Where the simulation core puts the calls (game.ts today)

1. `build()`: init age fields (`age = FAMILIES[type].firstAge`, form), `t.hk = buildHooks(t)`, `built`; for
   `buildPick` families `pendingPicks = 1` + event `pick/build`.
2. `recompute()`: per tower `computeStats` (base, AGE_STEP power, then `stats` hooks); reset received fields;
   Rally pass with `boost` hooks; `aura` hooks; finish (dmg x(1+bd) x ascend; rate x(1+br) x coolRate x payRate;
   range + rangeAdd); `computeTiles` (make it allocation-free while you are there; range can now reach the
   whole board for Long Watch).
3. `towerStep()`: `step` hooks, then the fire loop; cooldown uses `s.rate * dynRate`; `fire()` dispatches to
   `t.hk.fire` when set; `shot` hooks after each shot.
4. `hurt()`: HitMod scratch, `preHit`; crit (`critAdd`, `F_FORCECRIT`); x`src.dynDmg`; x`exposedMul`; x2 for
   Frozen enemies flagged `EF_IN_SHATTER`; armour = `armorNow` (x0.5 with `F_HALFARMOR`, 0 with `F_PIERCE`);
   shield; `hit` hooks; `kill()`. Shield regen in `moveEnemies` paused while Cracked. Burn ticks next to poison.
5. `kill()`: gold x `killGoldMul(e, toll)`; `kill` hooks; push to `dq` when any listener is active.
6. `processQueue()`: family `onDeath`.
7. `fireCryo()` -> `pulse`; `shellStep()` -> `land`; `zoneStep()` -> `zoneTick`; `treasuryStep()` -> `payout`;
   `runDone()` -> `waveClear`; `callWave()` -> `waveCall`; `sell()` -> `sold`; `advance()` -> `advanced`.
8. `moveEnemies()`: Delirium (stumbleUntil: walk backwards, budget via `shove` rules), `e.walk`, and
   `e.marks = statusMarks(e, time)` once per step.
9. `step()`: `stepFamily` per family present; the 4 Hz work hooks do themselves via `t.ab` timers.

Until a call site exists, ability agents test with `tests/harness.ts` (`harness()`: a stand-alone AbilityCtx
with towers, enemies, `hit`, `fire`, `step`, `flushDeaths`; see the example in
`tests/abilities_framework.test.ts`). Write behaviour tests against hooks, not exact balance numbers.

## 3. Roles: what, in what order, how to test

### Simulation core
1. Shared statuses in hurt/move (section 2, items 4, 5, 8), the Shoved budget, 48-hit cap, `thickest` targeting,
   `minRange`/`bigFirst`/`falloff`/`linger`/`jump` stats, tracer coalescing, MAX_ZONES 32 with same-tower recycling.
2. Ages: remove Mk tiers (`tier`, `TIER_AT`, `TIER_BONUS`, the "MK II" text and its test in economy.test.ts) and
   apply AGE_STEP per age above the family's first; five-per-age rule; `advanceQuote`/`advance`; picks
   (`pick`, `changePick`, `pickOffer` with real before/after through a cloned tower's stats + hooks); tech
   level, unlocks (`build` refuses locked families), epic queue (`epicChoices`, `pickEpic`: rarity-2 perks);
   events; `picksWaiting`; TowerMark bits TM_SHOWPIECE / TM_PICK.
3. World ages: `worldAge`, `worldAgeAt`, `wavesToAdvance`, the wave hold (7.4), age bosses on 30/60/90/120/150
   (and Harvester every 30 waves after 150), a toughness step per world age in `hpScale`, `e.age`,
   `fx.worldAge`. Champions every 10 waves stay.
4. All hook call sites (section 2), `ctx` implementation (one object; getters onto the game).
5. Bots and `scripts/sim.ts` learn to advance and pick (a fixed plan per family), then balance: AGE_STEP, age
   step price, WORLD_AGE_WAVES, toughness step. Target: a decent run with a few meta upgrades reaches Future.
6. Save of new state: there is no mid-run save today; only plans (UI) are new persistent data.
Test: extend tests/*.test.ts (ladder, x10/Max at the boundary, advance, picks, change, sell, tech, world age,
statuses through the real game). Keep `bench.ts` within 10% of today's step time with 400 enemies.

### Ability agents (eight, one per family)
Fill the tier stubs in the order of FINAL.md section 8 (small tiers first). Every tier: hooks + a test in your
test file through the harness. Family fire functions start as a copy of the core fire function of today's
game.ts for that family, extended. Visuals: call `ctx.fx.ability(tierId, ...)` for one-shot effects and set
`t.meter`, `t.pips`, `t.pipsMax`, `t.marks`, `t.link` for persistent marks; the renderer does the rest.
Sounds: existing names only (`ctx.sfx`), at most one per tower per 60 ms.

### Renderer
New sprite renderer (Route A, BUILD.md 12-15) consuming only RenderState + Fx + ViewState: tower `form`, `age`,
`angle` (`facing8`), `recoil`, `meter`, `pips`, `marks`, `link`, `pendingPicks`; enemy `age`, `type`, `walk`
(`walkFrame`), heading, `marks`; shells `look`/`age`/`size`/`high`; zones by `kind`; `worldAge`/`worldAgeAt` for
the board and the sweep; FxSink `tracer/beam` `look`, `ability(tierId, ...)`, `worldAge`, towerEvent `advance`
and `pick`. Half-tile margin above and below the grid: expose `RendererApi.top`. Sort standing things north to
south. Never read pixels back. Load images on demand by form / world age. Keep `towerIcon` working (age = the
form's age; the `tier` argument becomes the age index).

### UI
HUD (world age, waves until it advances, tech level, picks waiting, perk badge), build tray locks
(`isUnlocked`, `FAMILIES[type].unlockTech`), tower panel (FINAL.md 5.2: `upgradeQuote.needAdvance`,
`advanceQuote`, `paths`, `modes(t)`, `boostInfo`), pick sheet (5.1: `pickOffer`, `advance`, `pick`,
`changePick`, plans stored in the save), reference page (5.3: `src/data/abilities.ts`, `STATUSES`), sheet
order (7.3), level-up perks no longer pause the game (they wait; see 7.3). Tap mapping with `renderer.top`.
Texts: `TIERS[id].name/line/rule`, `cardLine`. Test with the dev fakes and screenshots at 390 x 844.

## 4. Semantics (decided here so they are built one way)

1. **Five-upgrade rule.** One track level = one upgrade. Before Future, a purchase is blocked when
   `ageUps >= 5`; `upgradeQuote` then returns `needAdvance: true, levels: 0, cost: 0`. A maxed track does not
   count toward anything; since track 0 is unlimited the rule can always be met. In Future (`age === 5`) there
   is no age limit; tracks 1 and 2 stop at their caps (caps do not rise with ages).
2. **x10 and Max at the boundary.** The requested count is clamped to `5 - ageUps` before the gold check: with
   3/5 taken, x10 buys at most 2 levels, Max buys as many of those 2 as gold allows. Bulk buying never advances;
   the age step is always its own tap.
3. **Sheet order.** (a) the ability pick the player triggered (advance without plan, build pick, a banked "!"),
   (b) the epic perk pick of a new tech level (with the unlock toast), (c) waiting level-up perks. Level-up perks
   do not open by themselves while a wave is spawning or enemies are alive: they wait as a HUD badge and open
   automatically in the gap (no run spawning and no enemy alive) or when the badge is tapped; never over another
   sheet. Ability and perk sheets pause the game (the shell's choice; the simulation never pauses itself).
   Epic picks also wait for (b) and are offered before (c).
4. **World advance and the boss.** The world advances when the age-boss wave's run is over: every spawn of
   wave 30k released and every enemy of it dead or leaked, whether the boss died or leaked. Until then the next
   wave is held: `callWave` is refused (`canCall` false) and the countdown does not send it. Then:
   `worldAge++`, `worldAgeAt = time`, `fx.worldAge`, event `worldAge`, and the next wave (31) is the first of the
   new age. `wavesToAdvance` = waves still to send up to and including the age-boss wave (30 at wave 0, 1 when
   wave 29 is out, 0 while wave 30 is out); `Infinity` in Future. Enemies draw as `worldAgeOfWave(e.wave)`.
   Toughness step: by wave number (part of `hpScale`), so the next-wave preview stays exact.
5. **Advance.** Requires `ageUps === 5`, `age < 5`, gold >= price. Pays, `age++`, `form`, `ageUps = 0`,
   `advancedAt`, keeps levels, kills, mode, counters (`t.ab`), then the pick: on a path (applied at once) or
   banked (`pendingPicks++`, `lastPick = -1`). Price = family base x growth^age x Fire Sale x Patron (TUNE);
   `spent` includes it. Tech level rises when `t.age > techLevel` (one level per advance; queues one epic and
   unlocks families of that tech, event `tech`).
6. **Picks.** A pick advances one path by one tier; never onto a complete path (cannot happen by construction).
   The plan (UI) is per family and pick number; pick number = tiers owned + pendingPicks before the grant
   (0-based). Several banked picks are taken one sheet at a time.
7. **Free change of the last pick.** Allowed while `game.wave === t.lastPickWave` (no wave sent since,
   whether by call or timer), only for the most recent pick on that tower, any number of times, to any other
   path whose next tier exists; it is free. It removes the tier (its `t.ab` state is left as is: tier code must
   tolerate stale slots) and adds the other, rebuilds hooks, recomputes, fires `picked`. A banked pick has
   nothing to change. Taking a banked pick later starts a new change window for that pick.
8. **Selling.** Refund 70% of `spent` (age steps included). All tiers and banked picks are lost (ruling FINAL
   4.1.7). Tech level, unlocks and queued epics are kept. `sold` hooks run first (remove carriers, roads, zones
   owned by the tower).
9. **Build picks.** Marksman, Rally, Plague, Storm get `pendingPicks = 1` at build and an event `pick/build`;
   the UI applies the plan's slot 1 at once or opens the sheet.
10. **Targeting modes.** `modes(t)`: shooter, marksman: first/strong/last; bombard, plague, storm: + thickest;
    snare: none unless it owns Long Throw (then all four); rally, treasury: none. Heartseeker shows the control
    disabled ("Big first"); that is UI on `s.bigFirst`.

## 5. Contract summary (what was added)

`types.ts`: `AgeId`, `AgeIx`, `PathIx`, `FormId`, `FormDef`, `FamilyAgeDef`, `AgeDef`, `ShotLook`; Tower: `age form
ageUps paths pendingPicks lastPick lastPickWave advancedAt meter pips pipsMax marks link` (`tier`, `tierAt`
deprecated); Enemy: `age walk`, status fields (`slowSrc poisonSince burn burnUntil exposed exposedUntil cracked
crackedUntil pushed pushAt gilded gildedUntil chargedUntil chargeSrc`), ability fields (`maxHp0 stumbleUntil
shakePaid pinAt eflags`), `marks`; TowerStats optional `minRange bigFirst falloff linger jump`; Shell `look age size
high`; Zone `kind x1 y1 fam`; TargetMode `thickest`; TowerEvent `advance pick`; FxSink `tracer/beam(look, age)`,
`worldAge`, `ability`; RenderState `worldAge worldAgeAt`; GameApi `wavesToAdvance techLevel pendingEpic
picksWaiting isUnlocked modes advanceQuote advance pick canChangePick changePick pickOffer boostInfo epicChoices
pickEpic takeEvents`, `upgradeQuote` returns `UpgradeQuote` (`needAdvance`, `leftInAge`); `GameEvent`,
`PickCard`, `StatView`, `BoostInfo`, `AdvanceQuote`; RendererApi `top?`.
`src/data/ages.ts` (ages, families, forms, SHOT_LOOK, constants, helpers), `src/data/marks.ts` (SM_, EF_, TM_
bits, EF_FAMILY reserved bits), `src/data/entity.ts` (neutral field values), `src/data/abilities.ts` (generated),
`src/abilities/*` (framework, statuses, cards, eight stubs). game.ts has `STUB(sim-core)` markers on every inert
GameApi method.

## 6. Risks

- **hurt() is the hottest function.** Hooks there must stay null-checked arrays; the 48-hit cap and
  `F_NOHOOK` are what keep Ricochet / Static Charge / Shrapnel from exploding. Bench after each family lands.
- **Core buffer clobbering.** The core iterates `qb` while calling `hurt()`; any hook that queries into a shared
  buffer corrupts the iteration. Rule: own buffers only (enforced by the ctx signature).
- **recompute() frequency.** Champion changes, Crescendo, Hold the Line must not call `markDirty()` per step;
  dynamic boosts go through `dynDmg/dynRate` at <= 4 Hz.
- **Eight agents and one game.ts.** Family modules cannot change core behaviour except through hooks; if a
  family needs a new call site, the simulation core adds it. Expect a short integration pass at the end where
  the simulation core runs every family test against the real game.
- **Balance.** Five-per-age plus x2 per age plus 111 tiers will be far off at first; bots must learn to
  advance before the sim script means anything.
- **Renderer in flight.** `src/view/dayfx.ts` (renderer agent) implements FxApi and must add `ability()`; the
  typecheck is red until it does.
- **Level-up perks no longer pausing** changes the feel of the existing game; the shell's loop condition
  (`game.pendingPerks === 0`) must be dropped by the UI agent when the badge exists, not before.

## 7. Contradictions found and rulings

1. FINAL.md tables and abilities.json `code_id` still name old ids (`pulse`...). Ruling 2 wins; `code_id` is
   ignored by the generator.
2. AGES.md: "always night", "dark neon look" vs BUILD.md ruling 12 (daylight, sprites). BUILD wins.
3. AGES.md: "its limited tracks get higher caps" on advancing vs BUILD ruling 3 (Future: tracks 1 and 2 "up to
   their caps"). Ruling: caps stay as today; the power step and abilities are the reward. Revisit in balance.
4. AGES.md: abilities "offered from a few" (random) vs FINAL fixed ladders. FINAL wins.
5. FINAL 4.1.3 and 5.1 say the sheet pauses the game, ruling 11 says level-ups wait in the gap; both kept: ability
   and perk sheets pause, level-ups do not open on their own mid-wave (section 4.3).
6. FINAL "a weaker Exposed waits for the stronger to end": there is no queue of statuses; implemented as
   "ignored while the stronger one lasts" (the next application after it ends takes effect).
7. FINAL world advance "when that wave is over" with early calls allowed: overlapping waves would put Bronze
   waves on a Stone board. Ruling: the wave after an age boss is held until the boss wave is resolved (4.4).
8. Existing Deep Freeze check `time >= frozenUntil + FREEZE_IMMUNE` can never freeze before t = 1.5 s (0 means
   never frozen). The shared `freeze()` gate treats 0 as never frozen; the core should switch Deep Freeze to it.
9. FINAL card templates use variables that are not stats (`n_in_range`, `n_linked`, `avg_hit`, `wave_gold`,
   `families_in_range`, `n_towers`, `n_near`): supplied by each tier's `cardVars` hook; `cards.ts` shows "?" for
   anything missing.
10. FINAL "Future: endless", ruling 8 names five age bosses and AGES.md a sixth (Harvester): ruling: Harvester is
    the age boss on every 30th wave after 150 (no world advance).
11. BUILD ruling 13 (half-tile margins) vs RendererApi "field size always COLS:ROWS": the canvas becomes
    COLS : ROWS + 1; the renderer exposes `top`, the shell maps taps with it.
12. BRIEF "everything in the bundle" vs ruling 15 (art as separate files next to the page): ruling 15 wins; the
    page stays one HTML file.
13. FINAL Delirium "walks backwards ... counts against the Shoved budget" while shoves are capped at one per
    0.25 s: walking backwards is movement in moveEnemies charged to `pushed` per step, not a shove call; it
    stops when the budget is spent.
14. Treasury "Bounty" track vs run perk "Bounty": optional rename to "Tithe" left to the UI/sim (FINAL marks it
    optional); not done.

## 8. Things you might not expect

- `tier`/`tierAt` and the Mk text still exist and economy.test.ts checks "MK II": the simulation core removes them.
- Sound names are the OLD ids (`pulse`, `nova_fire`, `cryo`, ...); map at call sites (sound agent's
  `src/audio-map.ts`).
- Perk ids are now the family ids (`'shooter'` = Twin-Link, ...). Renamed perks: Blast Powder, Deadeye.
- `Enemy.walk` equals `d` unless shoved; renderer uses it for walk frames so shoves do not run the cycle backwards.
- `TowerStats` ability fields are optional in the type (old literals compile) but always set by the simulation.
- The dev fake game implements the new GameApi inertly.

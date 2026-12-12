# BFG, the element system: review against the owner's specification

Reviewer: a read-only review agent, 12 December 2026. Sources: `../BFG_ELEMENTS_OWNER_SPEC.md` (the specification),
`../BFG_OWNER_DECISIONS.md` (the owner's later answers, which win where they differ), `ELEMENTS_BUILD.md` (the
lead's brief). No game file was changed. Scripts and their output are in
`/tmp/claude-0/s/158573741181/scratchpad/elements/review/` (`h.ts` is the shared helper; each script is named below).

State while reading: `bun test tests/rpg_` 859 pass, 0 fail (run twice, also at the end). `bunx tsc --noEmit` was clean
at the start and at the end. In between it briefly reported four errors in `src/rpg/game/board.tsx`
(`Settings.effects`) while the VIEW agent was editing there. Another agent changed element NUMBERS during the review. A board
run that differed between two processes (seed 1: wave 165 / 163) gave the same result twice in ONE process
(`det.ts`). The data changed between the runs; the fight did not lose its determinism.

---

## The ten most important findings

1. **Once a player has taken an element, the game never shows the element's own numbers or its active mechanics.**
   `sheet(build).element.mechanics` (texts with numbers) and `.lines` exist, but nothing renders them. The Stats tab
   (`src/rpg/ui/tower.tsx:156-175`, `FullSheet`) lists only `s.mechanics` and `s.lines`, which are the weapon's. The
   tree's root card (`src/rpg/ui/element.tsx:202-206`) shows only the meter's "at most / lasts" and cannot be tapped.
   The element page shown before taking it has `def.line`, which has no numbers. Never visible as a result: Frost's
   freeze threshold, freeze time and slow; Poison's and Fire's damage per point; Fire's ignite threshold and decay;
   Radiation's extra damage per point; Void's health part. A mechanic's text appears only on the step sheet of a
   step that is already full (`element.tsx:309`). This fails section 24 ("Active elemental mechanics", "Relevant
   elemental statistics") and section 29's "understand and predict".
   *Change:* in `tower.tsx` `FullSheet`, add an "Element" block with `s.element.mechanics` (name, text, lines) and
   `s.element.lines`. Make the root card in `element.tsx` open a sheet with the base mechanic's text.

2. **Three texts promise something the code does not do.**
   - Corrosion, Critical Degradation (`src/rpg/data/elements/corrosion.ts:78`): the text says "the N nearest
     enemies … take {ruptureDamage} of the tower's direct DPS". The code splits that amount among them
     (`src/rpg/sim/elements/corrosion.ts:90-92`, `total / n`). Five enemies each take a fifth. The core test's name
     says "the damage is shared"; the player text does not.
   - Radiation's root (`data/elements/radiation.ts:50`): "while it stays contaminated, its highest Contamination
     counts". The code sets the extra damage from the current meter every status tick (`{ set: true }`,
     `sim/elements/radiation.ts:38-40`). Measured with `radtext.ts`: a 1000 hit does 1150 at full Contamination and
     1060 after 60 Contamination is used, so the extra damage follows the meter down.
   - Void: two different counters are both called "Instability". One is Accelerated Consumption's (`void.exposure`,
     kept in the tally); the other is Destabilization's (the stacks). Critical Instability reads "At
     {instabilityMax} Instability an enemy implodes and loses its Instability", but only the stacks count and are
     reset (`sim/elements/void.ts`, implosion ability; `data/elements/void.ts:27-28, 65`). The enemy details show
     neither counter.

   *Change:* make the Corrosion text say "share". Drop the "highest counts" clause, or keep the highest (no `set`).
   Give Accelerated Consumption's counter its own word.
3. **18 step texts print numbers that are not tied to the data, and no lint checks them.** The literal numbers in
   the rank texts of mechanic and keystone steps without mods are not checked. Examples: "At 25 fatigue an enemy
   ruptures", "Ruptures collapse: 1.5x damage", "Blasts deal x1.3", "3 generations deep", "jolt the 2 nearest
   enemies". All 18 are listed by `literal.ts`. Today they match the stats' base values. The lint checks only a
   rank's mods (`texts: a rank text whose number disagrees with its mods is an error`), so a balance change to
   `corrosion.ruptureAt` or `electricity.overloadBonus` leaves a wrong text without any error. A balance agent is
   changing exactly these numbers now.
   *Change:* write those numbers as `{stat}` placeholders resolved from the sheet, or extend `model/lint.ts` so that
   every number in a rank text must equal a stat the step's mechanic reads.
4. **The core's loop guard silently throws work away and can leave an enemy's threshold stuck.** `ElementCore.step`
   (`sim/elements/core/engine.ts:419-425`) runs at most 64 rounds of triggers and deaths, then sets
   `deaths.length = 0` and `trigs.length = 0` without `host.drop`. A threshold trigger thrown away this way keeps
   the enemy's `pending` bit (set at `engine.ts:297`, before `queue()`), so that threshold never fires again until
   the status ends. The same happens when `queue()` refuses past `triggersPerTick` (`engine.ts:431`): `pending`
   is already set. Broken in `budget.ts` (b) with a synthetic element whose death sets off the next enemy's
   threshold: one tick ran 64 rounds, then 64 of 150 enemies were dead, 0 were counted as dropped, and 1 live enemy
   had a stuck threshold bit 2 s later. None of the eight real elements needed more than 1 round in my cascades
   (`cascade.ts`), so this is latent.
   *Change:* count the leftovers (`host.drop('element loop guard', n)`). Set `pending` only when `queue()` returned
   a trigger, and clear it for thrown-away threshold triggers.
5. **Averages are fine, but the per-tick budgets allow 35 to 56 ms ticks.** In `spike.ts` (all eight elements, two
   keystones each, 400 packed enemies with full meters) the first tick took 51.7 to 55.9 ms (400 thresholds, 120
   explosions, 400 pulls), and later ticks took up to 42 ms. It was reproducible 4 times in one process, so it is not
   JIT warm-up. Fire or Gravity alone reach 15 to 19 ms. The budgets bound counts, not time:
   `actionsPerTick` 1500, `actionsPerTower` 120, `explosionTargets` 24, `triggersPerTick` 1200. The bots' bench
   gives an average of 0.47 to 0.75 ms (p99 1.2 to 1.9) with an element on all 30 towers, inside the budget of 2. A
   phone was not measured.
   *Change:* lower `actionsPerTick` / `triggersPerTick`, or carry queued triggers over to the next tick instead of
   running them all. Add a max-tick assertion to the stress test.
6. **The spread limit `ELEMENT_LIMITS.spreadShare` (`sim/rules.ts:89`) is enforced nowhere.** The core's `spread()`
   (`engine.ts` ~885) never reads it. Each element caps its own share through its stat's `max: 80` in its data file,
   so this limit lives in eight files (the specification's "configurable rather than scattered"). Also, "passes X%
   to EACH of N enemies" (Fire, Poison, Radiation) means one death hands on N x X% of its meter. Depth (4),
   generations, the 0.25 s spread guard and the meter caps bound that, but no attenuation of the total does.
   *Change:* clamp in `spread()` (`amount <= spreadShare x` the source's meter), or delete the unused limit and say
   so in the brief.
7. **A saved tower whose build no longer replays loses its whole build without telling the player.**
   `fight.restore` (`sim/fight.ts:2541-2542`) puts `newBuild(weapon, level)` in place when `replay` fails. One
   unknown or renamed element step id therefore costs the tower its form, lanes, second weapon and element. In
   `live.ts` (d), a save with one element step renamed loaded with "ranks kept 1 of 13, form kept false, element
   null". Element step ids were renamed in this round (Searing Blasts, Attraction Wave, Critical Density …). A save
   from before the elements loads correctly (core test "saves", and my check).
   *Change:* when replay fails, retry without the element and its `e:` ranks (refunding the element points). Show
   "This tower's element no longer fits; its points are back."
8. **Five of section 28's tests are missing or only partial** (table A): gravity making crowds denser for area
   weapons (none); stable simulation at reduced rendering frame rates (none); Frost raising exposure to persistent
   zones (only a partner tower's time in range); simultaneous chain reactions under load with the real elements
   (only the core's probe element); gravity staying on a BENDING lane (every gravity test uses the straight test
   lane).
   *Change:* add these tests. `gravity.ts` here already checks the movement rules on the real winding lane every
   tick and can be the base.
9. **The enemy details only partly meet section 24's "relevant stack counts and important debuffs".**
   `src/rpg/game/enemy.tsx` shows each element's fill in % and "Frozen". The fight provides `elementStacks` ("14 of
   20": Corrosion's fatigue, Void's Instability), `elementUntil` (time left) and `ST_PULLED`, but none of them is
   shown.
   *Change:* add stacks and seconds left to the chips' detail rows in `enemy.tsx`.
10. **On the winding lane, a gravity pull often moves an enemy physically AWAY from the point it is drawn
    towards.** Pulls work along the lane, so near corners and between stretches 3 rows apart the lane leads away
    from the anchor. In `gravity.ts` this was 0.7% to 28% of all backward-moving pull ticks, by build (Temporal Well on
    railguns 28%, Singularity and Temporal Well on cannons and missiles 20%, Singularity alone about 1%), up to 1.6
    tiles from the anchor. The board leans the enemy
    towards the anchor (`pullX/pullY`), so the picture and the movement disagree. This works against section 10's
    "the visual presentation should communicate actual attraction".
    *Change:* in `Ctx.pull` and zone pulls, take only enemies whose lane distance to the anchor is at most the
    radius (along the lane, not only in a straight line).
    In the same area: Gravitational Collapse implodes at `implodeAt`, where the specification says "maximum
    gravitational pressure" (it does use all the Pressure). Singularity always anchors at the struck enemy, never at
    a shell's impact or a weapon's zone, which the specification offers ("depending on the weapon's delivery
    profile").

---

## A. Section 28, the required tests

Files: `tests/rpg_elements_core.test.ts` (core), `tests/rpg_element_<el>.test.ts`, `tests/rpg_data.test.ts`.

| Requirement | Test (file: name) | Verdict |
|---|---|---|
| **Progression** | | |
| Not selectable before its unlock | core: "an element cannot be chosen before a form and level 14" | covered (form, level 13 vs 14) |
| At most one element | core: "a tower carries at most one element: changing replaces it …" | covered (another element's node refused) |
| Existing weapon specialisations still work | core: "the weapon layers are untouched …", "a build without an element is what it was …"; every weapon test runs with the element core present | covered (sheet level; at fight level by the existing weapon tests and by bots `--elements=none` = 159/152/163, as documented) |
| Prerequisites enforced | core: "prerequisites are enforced in order within a branch; costs by kind" | covered |
| Costs enforced | same test, and "element points are a pool of their own …" | covered |
| Several branches within budget | core: "several branches fit the budget, three keystones never do" | covered |
| **Status effects** | | |
| Build-up and stacks | core: "the application resolver …", "threshold effects consume …" (meter cap 125); corrosion: "Material Fatigue …" (stacks) | covered |
| Duration and expiry | core: "duration and expiry …"; fire "Heat flares and fades …"; per element "the effect stops" | covered |
| Stacking and refresh | core: "stacking, refresh and ownership …", "a fifth tower replaces the weakest …" | covered |
| Armour and shields | core: "armour and shields …", "the same tower on an armoured and an unarmoured enemy …"; electricity "the shield multiplier …" | covered |
| Ownership, attribution | core: "damage over time: split by the parts …, credited to its tower"; every element's "section 19" test | covered |
| Several towers, same element | core: "stacking, refresh and ownership …"; fire "two Fire towers …", frost "two Frost towers share one meter …", radiation "they fill one meter …", void "two Void towers on one boss …" | covered |
| **Triggered effects** | | |
| On-death exactly once | core: "on-death effects run exactly once per qualifying death …", "a lethal hit still qualifies …" | covered |
| Threshold consumes build-up | core: "threshold effects consume the configured build-up, at most once per guard" | covered |
| Explosion target limits and cooldowns | core: "explosions respect their target limit; abilities their cooldown"; fire "an explosion hits at most fire.blastTargets …" | covered |
| Propagation depth | core: "propagation respects the maximum depth"; poison "Pandemic stops at its generations"; fire "Firestorm stops …" | covered |
| Persistent areas expire | core: "persistent areas expire; overlapping ones are capped …"; per element (pools, fields, rifts end) | covered |
| Overlapping areas capped | same core test (5 zones, 2 count); fire "overlapping ground fires do not all count" | covered |
| **Gravity** | | |
| Attraction towards anchors | core: "a pull moves enemies back along the lane towards the anchor …"; gravity "Attraction Wave …" | covered |
| Never advance | same, plus the gravity file's `track()` in every movement test | covered |
| Stay on valid paths | the same tests, but only on the STRAIGHT test lane (`track` checks x = 4.5) | partly: no test on a bending lane (my `gravity.ts` checks it on the real lane: 0 violations) |
| No skipped segments | core: the per-tick limit is checked; moves follow lane distance | covered (by construction plus the per-tick bound) |
| Overlapping fields capped | core: "overlapping pulls are capped, heavy enemies resist, and a life budget …" | covered |
| Movement resumes | core: "normal movement resumes when the effect ends"; gravity "the effect stops …", "Temporal Well …" | covered |
| **Cross-element** | | |
| Gravity makes crowds denser for area attacks | (none) gravity "a stream of enemies is pulled together" checks only that pulls happen | not covered |
| Poison spreads when another tower kills | poison: "poison spreads when another tower causes the death …" | covered |
| Frost raises exposure to persistent zones | frost: "a partner tower deals more to a walking enemy with a Frost tower beside it (time in range)" | partly: a partner tower's time in range, not a persistent zone |
| Corrosion helps later physical damage | corrosion: "a partner tower without an element hits an armoured enemy harder …" | covered |
| Radiation cuts healing and regeneration | radiation: "a healer heals a contaminated enemy less …", "shields recharge slower …" | covered |
| Several elements on one enemy | core: "several elements coexist on one enemy …"; fire "Fire and Poison on one enemy …" | covered |
| **Performance** | | |
| Large populations with statuses | core: "hundreds of enemies with statuses, many zones, simultaneous deaths, gravity …" (400 enemies) | covered (with the core's probe element) |
| Many overlapping ground effects | same test (36 zones) | covered |
| Simultaneous chain reactions | same test (probe spreads on 200 deaths); elements' own chain tests check that chains end, not their cost | partly: no load test with the real elements' chains |
| Multiple gravity fields | same test (pulling zones); gravity "a lane lined with Gravity towers …" | covered |
| Many simultaneous deaths | same test (200 at once) | covered |
| Stable at reduced rendering frame rate | (none) | not covered (the simulation is fixed-step by design, but no test drives it at a lower frame rate) |

**Count: 31 covered, 3 partly, 2 not covered (of 36).**

## B. Section 29 (acceptance) and section 30 (final decisions)

Where the owner's answers changed a point, the answer is the yardstick (marked "owner").

| Criterion | Verdict | Evidence |
|---|---|---|
| Every tower configuration can take an optional element | met | `configs.ts`: 6 weapons x 3 forms x (none / a second weapon) x 8 elements = 288. 272 filled a meter in 5 s. The other 16 were Heavy Artillery standing inside its minimum range (`cannon.minRange` 6); at distance 4 it fills the meter (`ha.ts`) |
| At most one element | met | test A row 2; `model.pickElement` replaces |
| All eight available | met | no `stub` left in any element (`grep`); every element test "can be chosen" |
| Three distinct branches each | met | `names.ts` lists 8 x 3 branches of 5 steps |
| All 24 keystones supported | met | every keystone grants a mechanic with an ability (`elementCoverage` tests: missing/unknown/unread empty for all 8) |
| Elemental mechanics inherit the weapon's behaviour | partly | Build-up goes through the weapon's own hits with per-delivery shares (pierce 0.6, area 0.35, …; `rules.ts` `apply`). Singularity anchors only at the struck enemy, never at the shell's impact or a weapon's zone (`sim/elements/gravity.ts`, singularity ability) |
| Application balanced across attack profiles | met | core: "the application resolver …" (six weapons within 20% of `buildup`) |
| Elements interact between towers | met | tests A rows "Cross-element" (Poison, Corrosion, Radiation, Frost partner, coexisting) |
| Deaths trigger explosions, propagation, ground effects | met | per element tests; `cascade.ts`: 400 deaths queued, 400 processed, 0 lost, for every element alone and all eight together |
| Gravity reshapes formations within valid constraints | met | tests C; `gravity.ts` on the real lane: 0 forward moves, 0 off-lane, at most 0.043 tiles back a tick (limit 0.08), life budget never passed, every enemy through. See finding 10 for the picture |
| Existing weapon specialisations intact | met | bots `--policy=human --seeds=3 --elements=none`: waves 159 / 152 / 163, the numbers documented before the elements |
| Elemental mechanics configurable | met | `ELEMENT_LIMITS` (`rules.ts:61-130`) plus every element number as a data stat. Exceptions are in table C (`spreadShare` unused, the 64-round guard and a few literals) |
| Skill trees reuse the progression infrastructure | met | `offer` / `buy` / `treeNodes` / `links` of the model, the same node shape and `lint`. The screen has its own track and cell components but reuses the sheet, comparison table and button styles |
| Infinite reactions, unlimited stacking, permanent immobilisation prevented | met | table C; `pile.ts`: 12 towers of one element, or all 8, on one mite / champion / boss. Longest standstill 1.6 s, slow at most 0.55 (cap 0.6), pull budget held. Caveat: finding 4 |
| Performs adequately in large swarms | partly | bench (below): 0.47 to 0.75 ms a tick on average with an element on 30 towers and 450 enemies. Single ticks of 35 to 56 ms under mass thresholds (finding 5). No phone measurement |
| Players can understand and predict their upgrades | partly | step sheets are complete: `offers.ts` walked all 264 ranks of all 24 branches, and every attribute or enhancement rank shows a changed number, every mechanic and keystone an After text, and every keystone that improves a mechanic a Current. But see findings 1, 2, 3 and 9 |

**Section 29: 13 met, 3 partly, 0 not met (of 16).**

| Final decision (section 30) | Verdict | Evidence |
|---|---|---|
| Six existing base weapons | met | `WEAPON_IDS` unchanged; owner: "Keep the game's six guns" |
| Weapon specialisation system unchanged | met | `--elements=none` reproduces the documented waves; core test "the weapon layers are untouched" |
| Element unlocks after the specialisation | met (owner: level 14, after the form at 12) | `ELEMENT_RULES.level` 14; core test row 1 |
| At most one element a tower | met | as above |
| Eight elements | met | |
| Three branches each | met | |
| 24 keystones | met | |
| About 15 to 20 steps a tree | met | 16 (root plus 3 x 5) |
| Investing across branches allowed | met | core: "several branches fit the budget …" |
| Limited points push towards specialising | met (owner: own element points, 14 at level 40; one branch or two keystones, never three) | `elementPointsAt`; branch costs 13, keystone path 7 (lint `branchCost`, `keystonePath`; data test "every branch … costs 13 …") |
| Cross-tower synergies, not hard-coded pairs | met | no element reads another element's state (`grep` of `ctx.on(e, '<other>')`: none) |
| Elements optional | met | a tower without an element loses nothing (core test) |
| No dual-element system | met | |
| No mandatory predefined reactions | met | |
| No complete immunities | met | the lowest factors are boss build-up 0.4, boss health damage 0.15 and boss pull 0.15 x a budget of 0.5 tiles; none is 0 |

**Section 30: 15 met (of 15).**

| The owner's later answers (Elements table) | Verdict | Evidence |
|---|---|---|
| Own element points, one at every even level 14 to 40 | met | core test "element points are a pool of their own …" |
| One whole branch or two keystones, never three | met | lint plus the core test |
| Change or remove between waves only, free, points back | met | core: "while a wave runs: …"; fight refuses with code 'wave' |
| From level 14 | met | |
| Thin meter line on every affected enemy, marks only on elites, bosses and the tapped enemy | met (code read, not seen on a phone) | `EnemyView.elementTop/elementTopFill`; `src/rpg/view/elements.ts` header lists exactly this |
| No buying from the tower panel during the fight | met | `game/dock.tsx:368-386` opens the tree; buying happens in `ui/element.tsx` |
| British spelling | met, one doubt | "Armour" everywhere. "Destabilization" (`data/elements/void.ts:74, 112`) is the Oxford -ize form; the game also writes "Ionize" (Arc), so it is consistent with the game, but not -ise |

## C. Safety limits (section 23) and gravity rules (section 10)

Where each rule is enforced, and the test that proves it. Engine lines are from `src/rpg/sim/elements/core/engine.ts`
as it stood at the end of the review (CORE edited it during the review; lines moved by about 10).

| Rule | Enforced in | One place? | Test |
|---|---|---|---|
| Maximum build-up | `LIM.meterMax` → `towerOf` (~174), `applyCore` (~269) | yes | core "threshold effects …" (cap 125) |
| Maximum stacks | `LIM.stacksMax` → `addStacks`, `addTally`, `addOwn` (~772-813) | yes | none directly (corrosion "fatigue never passes …" for its own cap) |
| Durations | `LIM.secondsMax` → `towerOf` (175); zones `LIM.zones.maxSeconds` → `makeZone` | yes | core "duration and expiry …" |
| Refresh policy | `applyCore`: `until = max(until, now + seconds)` | yes | core "duration and expiry", "stacking, refresh …" |
| Same-element stacking | contributions (`NC` = 4), `applyCore` (~276-291) | yes | core "a fifth tower replaces the weakest …" |
| Build-up decay | `status.decay` → `statusTicks` (403) | yes | fire "Heat flares and fades …" |
| Propagation depth | `LIM.depth` → `applyCore` (~258), `spread` (~886), zones (~578) | yes, plus each element's own generations stat | core "propagation respects the maximum depth"; poison, fire, radiation, electricity generation tests |
| Targets per trigger | `explosionTargets` (871), `spreadTargets` (888), `chainJumps` (914), `zones.targets` (614) | yes | core "explosions respect their target limit …" |
| Attenuation between generations | **not in the core**: `LIM.spreadShare` is never read. Each element's share stat has `max: 80` in its data file | **no, in 8 data files** | per element "dies out" tests (fire, radiation, corrosion, void) |
| Per-enemy cooldowns | `thresholdGuard` (296), `spreadGuard` (spread), `readyOn` slots, ability `cooldown` | yes | core "threshold … at most once per guard", "a spread …"; per element guards |
| Bounded secondary effects | `actionsPerTower` / `actionsPerTick` (`spend`, 528), `triggersPerTick` (431), `eventsPerTick` | yes | core stress; `cascade.ts` (effects dropped and counted: e.g. 3560 "element effects") |
| No uncontrolled recursion | queued triggers and deaths, the 64-round guard (419) | yes, **but the guard drops silently** (finding 4) | none for the guard |
| Zones per tower / in all | `zones.perTower` 6 (571), `zones.total` 48 | yes | core "persistent areas …" |
| Overlapping damage contribution | `zones.overlap` 2 per element per window (621) | yes | core "persistent areas …"; fire "overlapping ground fires …" |
| Zone duration, merging | `maxSeconds`, `merge` (553) | yes | core "persistent areas …" (merging) |
| Efficient spatial queries | the fight's buckets via `host.query`; `zonesAt` is a scan of at most 48 zones | yes | bench |
| Combined slow cap | the game's `CAPS.slow` in `fight.slowE` (fight.ts:2039), shared with the weapons | yes | frost "a chilled enemy walks slower; the slow obeys the slow cap …"; gravity "Pressure slows …"; `pile.ts` max 0.55 |
| Freeze diminishing returns | `LIM.freeze.immune` (3 s, or the boss rule's if longer) in `freeze` (991) | yes | core "freezing is a stun under the boss rule …"; frost "never frozen back to back"; frost "two Frost Gatlings …" |
| Bounded backward displacement | `LIM.pull.budget` / `perTick` in `moveStep` (341). Separate from the weapons' push budget (`STATUS_RULE.push`), so one normal enemy can be moved back 4 + 2 tiles | yes (two budgets) | core "overlapping pulls … life budget"; gravity "Reverse Pull again and again …" |
| Resistance of heavy enemies and bosses | `LIM.pull.resist` (666), `LIM.resist` (270), `LIM.health.resist`, `STATUS_RULE`. Elites count as normal for pulls | yes | gravity "Reverse Pull … bosses and champions resist"; core "classes resist build-up" |
| No path skipping | moves along lane distance (`laneBack`, fight.ts:555) at most 0.08 a tick | yes | core "a pull moves enemies back …" |
| No permanent immobilisation | life budget, freeze immunity, slow cap | yes | gravity "a lane lined with Gravity towers … still lets every enemy through"; `pile.ts`, `gravity.ts` |
| Vulnerability cap | `CAPS.damageTaken` in `expose` (1007) | yes | core "vulnerability, armour shred and healing cuts sit under the game's caps"; radiation "the caps …" |
| Maximum armour degradation | `CAPS.shred` in `shred` (1006) | yes | same; corrosion "it shares the game's one shred cap …" |
| Capped max-health damage | `LIM.health` in `healthDamage` (~948) | yes | core "health-based damage is capped …"; void "the core's ceiling holds …" |
| Shield and armour handling | rule B (`cLand`), `shieldMult` clamp | yes | core "armour and shields …", rule B test |
| Healing and regeneration cut caps | `LIM.healCut` / `regenCut` (~1011) | yes | core caps test; radiation "the caps …" |
| Direct and triggered damage apart | cause 'element', its own damage-meter column | yes | core "damage over time … credited …" |

| Gravity rule (section 10) | Enforced in | Test |
|---|---|---|
| Never ahead of path progress | `order()` only orders pulls back (`e.d > to`); `moveStep` moves only back | core "a pull moves … never forward"; gravity `track()`; `gravity.ts` 0 violations on the real lane |
| Never off the lane | `laneBack` puts the enemy at `ln.at(d, off)` | straight lane in the tests; `gravity.ts` on the winding lane: 0 off-lane |
| No skipped segments | lane distance plus `perTick` 0.08 | core test (per-tick bound) |
| Not through walls | by construction (lane distance) | — |
| Resistance respected, heavier more | `pull.resist` normal 1 / large 0.6 / champion 0.35 / boss 0.15 | core, gravity Reverse Pull test |
| Overlapping fields capped | `order()` keeps the larger order; `perTick` covers all sources | core "overlapping pulls are capped …" |
| No permanent immobilisation | `pull.budget` 4 / 2.5 / 1.2 / 0.5 | core, gravity repeat tests |
| Normal traversal resumes | orders end; slows lapse | core "normal movement resumes …"; gravity "Temporal Well … walks at full speed" |
| The picture shows real attraction | the view leans towards `pullX/pullY` | not tested. `gravity.ts`: up to 28% of backward pull ticks move the enemy AWAY from the anchor in a straight line (finding 10) |

## What I tried to break, and what broke

All the scripts are in `/tmp/claude-0/s/158573741181/scratchpad/elements/review/`.

| Attempt | Script | Result |
|---|---|---|
| 12 towers of one element (each of 8 x each branch, full) on one walking mite | `pile.ts` | nothing broke. Worst: 12 Frost (Deep Freeze) mite reached d 8.8 of 13.4 in 60 s, frozen 11.2 s, longest standstill 1.6 s, slow 0.55. 12 Gravity (Displacement) pull budget exactly 4.00 |
| All 8 elements, two keystones each, on a mite, a champion and a boss (also 16 towers) | `pile.ts` | nothing broke: 0 forward, 0 off-lane, 0 NaN, 0 dropped. Boss slow at most 0.158, pull 0.50 (its budget), frozen 0.9 s of 39 s; every enemy through |
| 400 packed weak enemies, every meter near full, death branches of all 8 | `cascade.ts` | every cascade ended. Deaths queued = processed (0 lost) for each element and for all eight. At most 1 trigger/death round a tick. Dropped effects are counted (e.g. "element effects" 3560, "area targets" 643). Same seed twice: same |
| The loop guard | `budget.ts` (b) | **broke**: 64 rounds, the rest discarded uncounted, a stuck threshold bit (finding 4) |
| A full board (30 towers, each element in turn) against 450 enemies, alive and dying | `budget.ts` (a) | no trigger budget was ever exceeded and no stuck bits. Drops only "area targets" and "zones (oldest gave way)" |
| Mass simultaneous thresholds | `spike.ts`, `spike2.ts` | **slow ticks**: 35 to 56 ms (finding 5) |
| Gravity from 6 towers (Singularity, Temporal Well, Collapse) on the winding lane, mites, champions, a boss | `gravity.ts` | movement rules held (0 bad); 40 of 40 through. **Pull direction mismatch** (finding 10) |
| An enemy frozen, pulled and in three zones dies | `live.ts` (a) | processed once, its death poisoned 4 of 4 neighbours, no error |
| Towers sold with live statuses, zones and pulls | `live.ts` (b) | zones ended at once, statuses ended at the next status tick, no more damage. Pull orders already given are still carried out for up to 0.4 s (bounded, minor) |
| Element changed between waves with zones on the ground | `live.ts` (c), `live2.ts` | the old element's zones end (`fight.ts:877`); nothing leaks into the new element |
| Mid-wave save | `live.ts` (d) | the save is the wave's start (towers only, no statuses or zones); it loads with the element and its mechanics. Consistent: a reload replays the wave |
| Pre-element save | core test, `live.ts` | loads |
| Save with a renamed element step | `live.ts` (d) | **the tower loses its whole build** (finding 7) |
| Determinism with elements on every tower | `det.ts` | the same seed twice in one process gives the same result: the human bot (wave 163 both times, same drops and sources) and a 24-tower board with all 8 elements |
| Weapons untouched | bots `--elements=none` | 159 / 152 / 163 for seeds 1 to 3, as documented before the elements |

Bench (`bun scripts/rpg-bots.ts --bench …`, ms a tick, p99):

| | without deaths | with `--deaths` |
|---|---|---|
| no element | 0.575 (p99 4.69, JIT warm-up) | 0.457 (p99 4.55) |
| fire | 0.748 (1.86) | 0.375 (1.03) |
| frost | 0.711 (1.57) | 0.425 (0.95) |
| poison | 0.605 (1.33) | 0.388 (0.97) |
| corrosion | 0.645 (1.55) | 0.416 (0.96) |
| electricity | 0.690 (1.53) | 0.368 (0.80) |
| gravity | 0.699 (1.48) | 0.322 (0.76) |
| radiation | 0.616 (1.81) | 0.329 (0.93) |
| void | 0.474 (1.22) | 0.346 (1.77) |

The `--deaths` bench kills only 159 to 413 enemies in 10 s, so it exercises death effects lightly. `--bench
--element=none` crashes (`TypeError … ELEMENTS[element].branches`, `scripts/rpg-bots.ts:584`): 'none' is taken
as an element id.

## D. Fairness to the player and the phone

- The step sheet (`ui/element.tsx` `StepSheet`) has Current / Upgraded / Change rows from `offer.lines` and Current /
  After upgrade blocks from `offer.changes`, as section 24 asks. `offers.ts` walked every rank of every branch (264
  ranks): no attribute or enhancement rank without a changed number, no mechanic or keystone without an After text,
  no improving keystone without a Current, no unresolved `{…}`, NaN or `undefined` in any resolved text.
- Not shown anywhere: the base effect's numbers and the list of active element mechanics (finding 1); stacks, time
  left and pulled state of an enemy (finding 9).
- Texts against code, three steps per element (I read each mechanic's code):
  - Fire: Critical Temperature ✓, Chain Combustion ✓ (shares `chainHeat` among those hit, depth `chainDepth`),
    Flame Transmission ✓.
  - Frost: freeze ✓, Death Shatter ✓, Ice Fracture ✓.
  - Poison: Death Transmission ✓ ("to each"), Chemical Instability ✓, Toxic Rupture ✓.
  - Corrosion: root ✓, Acid Wasteland ✓, **Critical Degradation ✗** (shared, not each).
  - Electricity: Electrical Transmission ✓ (worth x share), Critical Voltage ✓ ("share"), Lightning Field ✓.
  - Gravity: Attraction Wave ✓, Temporal Well ✓; Gravitational Collapse ✓ as written, but it departs from the
    specification ("maximum pressure").
  - Radiation: **root ✗** ("highest counts"), Contamination Transfer ✓ (clean only), Critical Mass ✓.
  - Void: root ✓, Critical Instability ✓ ("share"); **Accelerated Consumption / Destabilization naming ✗**
    (finding 2).
- Literal numbers in 18 rank texts are not checked against the data (finding 3).
- Performance against section 26: spatial lookups go through the fight's buckets; status work runs on a fixed 0.25 s
  status tick; effects are capped by count; the view has its own quality setting and its own limits apart from the
  simulation (`view/elements.ts`: `MAX_EFX` 160, `quality` 'full' / 'reduced'). Averages are well inside the budget;
  the worst single ticks are not (finding 5).
- Balance, for the lead (not judged here): the human bot with elements reaches waves 165 / 171 / 170 against 159 /
  152 / 163 without them; `poison.rupture` is 16% to 20% of all damage on seeds 1 and 2.

## E. What nobody asked for but would embarrass the game

- **Dead data and code.**
  - `ELEMENT_LIMITS.spreadShare` is never read (finding 6).
  - `stubElement()` (`data/elements/kit.ts:66-83`) is no longer used by any element. The stub paths remain in the
    screens ("not built yet", `ui/element.tsx:132-139, 179`) and the bots (`READY_ELEMENTS`). They are harmless but
    dead.
  - The data lint warns about 24 weapon mechanics that nothing grants, among them `cannon.volatile`,
    `cannon.chainReaction`, `arc.chainReaction`, `beam.overfocus`, `beam.lockHeat`: names left over from renames
    and removed nodes (`bun test tests/rpg_data.test.ts`, "guidance (warnings only)").
- **Stale comment.** `src/rpg/view/elements.ts:30-31` says "ElementDef.colour is words today", but it is `#rrggbb`
  now.
- **Words that mean two things** (the brief's rule "one word, one meaning"; all are specification names, which the
  owner prefers, so the lead decides):
  - "Instability": Poison's Chemical Instability (the rupture threshold) and Void's Instability counter (two of
    them, finding 2).
  - "Contamination": Radiation's meter and Poison's step "Persistent Contamination" (pool duration).
  - "Collapse": Gravity's Gravitational Collapse, Corrosion's Structural Collapse, and Void's branch Collapse with
    Void Collapse and Collapse Expansion.
  - "Rupture": Poison's ruptures, Corrosion's ruptures, and Frost's Crystalline Rupture, which ruptures nothing:
    its shards chill.
  - "Implode": both Gravity and Void.

  `elementNameCollisions()` reports none because it compares whole names only.
- **Spelling.** No American spelling in element texts except the Oxford "-ization" in Destabilization (the game also
  writes "Ionize"). "Tesla" appears only in ids (`arc.teslaNetwork`, `p:arc/tesla-network`), never in player text.
  No TODO, FIXME or stub marker in the element files.
- **Lengths on a phone** (not measured on a device): the step names "Persistent Contamination" and "Gravitational
  Resistance" (24 characters) and "Electrical Transmission" and "Accelerated Consumption" (23) appear in the
  track's next-step line and the sheet title. 11 rank texts are over 60 characters (the longest is Pandemic and
  Gravitational Collapse at 66). The UI wording and measuring tests (`tests/ui_wording.test.ts`,
  `ui_measure.test.ts`) do not cover any element text.
- **Gravity.** Elites count as normal enemies for pull resistance and budget (`engine.ts:666`, `cls === 'elite' ?
  'normal'`), although they resist build-up (0.85). It is small, but it is a fourth class rule that differs between
  limits.

## What I could not check

- Anything on a real phone: frame time, readability of the thin meter lines in swarms, button lengths.
- The board's element effects (`src/rpg/view/elements.ts`) on screen: the VIEW agent was still editing; I read the
  code only.
- Final balance: another agent was changing numbers during the review; I judged rules and structure only.
- A real player save made before the element system: the core test builds one by stripping a new save. I found no
  stored fixture of an old save.

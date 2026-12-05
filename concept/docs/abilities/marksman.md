# Marksman (code: `lance`) — tower abilities

Forms: Ballista (Bronze) -> Arbalest Tower (Medieval) -> Sharpshooter (Industrial) -> Sniper Nest (Modern) -> Rail Lance (Future).
Starts in the Bronze Age, so a Marksman that goes all the way collects **four** abilities (picks at Medieval, Industrial, Modern, Future). See section 3 for a suggestion on that.

## What the Marksman is today (from the code)

- `fireLance`: picks ONE target with `targets()` (first / strong / last), then fires a straight beam from the tower through that target **to the end of its range** (5 tiles base). Everything in the tower's lane tiles within `width / 2 + enemy radius` of that line is hit, each with its own crit roll.
- Base 50 damage, 0.4 shots/s (one every 2.5 s), width 0.4. Tracks: Damage (unlimited), Speed (+9% x12), Bore (+10% width x8).
- The beam is an area hit: `splashScale` gives full damage to 8 enemies, then each takes sqrt(8/n). That matters for anything that makes the beam longer or adds beams.
- Global perks that already touch it and must not be duplicated: Railgun (+35% damage, wider beam), Echo (a second beam sometimes), Culling (execute below 6%), Sharp Eyes / Lethality, Long Sight.
- `fx.beam` lives 0.28 s in a 40-slot ring buffer; at Marksman fire rates that has plenty of headroom, so the Marksman can afford big, expensive-looking visuals.

## How the Marksman and the Shooter are pulled apart

Both "shoot one thing". The Shooter's abilities all work on **many small hits** (volume, spread, rhythm, on-hit effects). Every Marksman ability below works on **the line**: its length, its shape, what happens along it, and who it is aimed at. No Marksman ability adds shots per second; none of them is a stream.

| | Marksman | Shooter |
|---|---|---|
| Unit of power | the beam: one event every couple of seconds, felt across the board | the bullet: dozens per second |
| Its abilities change | geometry (longer, forked, swept), what accumulates along the line (Momentum), where it points (Heartseeker, Line Up) | how many bullets, how fast, what each bullet does on hit |
| Range abilities | the whole board (Horizon, Long Watch) | a local choice: Hailstorm (hug a bend) or Eagle Eye |
| Boss answer | a few enormous hits that move and wound the boss (Pin Down, Heartseeker) | thousands of small hits that strip it (Rend) |
| Synergy role | the painter: marks enemies for every tower, detonates poison, shatters ice in a line | the softener: strips armour, sets burning |
| Look and sound | a held breath, then one thick mint crack across the screen | a cyan stream with sparks |

## Naming across forms

Each ability has one name that reads for a ballista and a rail gun alike; the look changes with the form (given per ability). "Draw" works for a bow and for a capacitor's power draw; "bolt" is avoided in names.

---

## 1. The long list (20 ideas)

Format: **Name** — *player-facing line* (<= ~90 chars)
Rule / trade-off / ranks / look and sound / build / combines with.

### A. Behaviour changers: the shape of the line

**1. Horizon** — *The shot never stops: it flies on to the edge of the map, hitting the lane again.*
- Rule: the beam is no longer cut at the end of the tower's range; it continues in a straight line to the edge of the board. Range still decides what it can aim at. On this lane a beam fired along a column crosses up to four horizontal runs.
- Ranks: once.
- Trade-off: none. Its value depends a bit on placement, but any tile has long lines of sight across the snake, so it is never useless.
- Look: per form: the ballista bolt keeps flying and leaves the screen; the arbalest bolt whistles across; the rifle tracer and sniper round streak to the frame; the Rail Lance beam is drawn edge to edge. The tower gets a longer barrel / arm. Sound: `lance` with a long tail (higher volume, lower pitch).
- Build: medium. Replace the loop over `t.tiles` with a grid walk (DDA) along the ray to the board edge, testing each lane tile it crosses and its neighbours (for width). At most ~30 cells per shot. Perf: trivial at 0.4-2 shots/s. Raise this tower's splash soft cap from 8 to 16 so a longer beam does not feel weaker per enemy (see Risks).
- Combines with: Trident (every prong goes to the edge), Momentum (a long beam keeps getting stronger), Long Watch.

**2. Trident** — *At the first enemy it hits, the shot splits into three that fly on.*
- Rule: the beam splits at the first enemy it hits; the centre beam continues, and two prongs leave that point at +/-20 degrees and fly on to the same end length (range end, or board edge with Horizon). Prongs deal 60% damage. Each enemy is hit at most once per shot (existing `mark` field).
- Ranks: up to 2. Rank 2: five prongs (+/-15 and +/-30 degrees), prongs at 70%.
- Trade-off: none.
- Look: per form: a forked ballista bolt, an arbalest bolt that bursts into three, flechettes (Industrial), sabot petals (Modern), a prism splitting the beam (Future). A small prism / fork shape on the tower. Sound: `lance` + a short shimmering `tesla` at low volume at the split point.
- Build: medium. Three or five line tests instead of one, starting at the split point, using `query()`-sized lane bucket scans. Perf: 5 lines x ~20 lane tiles, a few times per second per tower; fine. One `fx.beam` per prong.
- Combines with: Horizon, Momentum (each prong carries the momentum it had at the split), Painted Target. Railgun's wider beam widens every prong.

**3. Scythe** — *Each shot is held for a moment and swept across the lane, cutting all it crosses.*
- Rule: the beam is held for 0.5 s and sweeps 50 degrees, starting at the target and turning toward the enemies behind it on the lane. Every enemy the beam crosses during the sweep is hit once. Fire rate x0.85.
- Ranks: once.
- Trade-off: slightly slower firing, much more of the lane covered per shot.
- Look: a lighthouse sweep; the Ballista's arm visibly turns while loosing a stream of bolts; the Rail Lance's beam is drawn as a fan that fades. Sound: `lance` held longer, a rising hum.
- Build: medium. Five sub-beams over five steps (every 0.1 s), sharing one shot mark. Renderer: five beams already supported by `fx.beam`.
- Combines with: Painted Target (paints a whole fan), Afterglow (leaves a fan of scars), Trident (allowed but capped at 15 lines per shot).

**4. Line Up** — *Aims where the shot will hit the most enemies, not just at the first one.*
- Rule: before firing, the tower tests the line through each of the 8 best targets its targeting mode picks and fires along the one that crosses the most enemies (ties go to the targeting mode's favourite). Bosses still count 5x so "strong" mode keeps its meaning.
- Ranks: once.
- Trade-off: none; it is a smarter brain. Players may not notice the change unless the line is shown.
- Look: just before each shot, a faint mint aiming line flickers along the chosen line (the "held breath"). The tower gets a scope / spotting glass.
- Build: medium. 8 line counts per shot over the tower's lane tiles (`candS` already sized for `MAX_MULTI + 1` candidates). Perf: 8x the per-shot cost of today, still small at Marksman rates.
- Combines with: Trident, Horizon, Momentum. A quietly huge damage increase in dense waves.

### B. Big trade-offs

**5. Heavy Draw** — *Half as many shots, each one far wider and almost three times as strong.*
- Rule: fire rate x0.5, damage x2.6, beam width x1.6.
- Ranks: once.
- Trade-off: slower, but more damage per hit (beats armour), wider beam, more enemies per shot. Not a trap: DPS goes up 30% plus the width.
- Look: bigger bolt, heavier winch / crank animation, a longer charge glow on the Rail Lance capacitors; the beam is thick and lingers 0.4 s instead of 0.28 s. Sound: `lance` at lower pitch with a little `shake(0.1)` on fire.
- Build: small (three multipliers in `computeStats`).
- Combines with: Heartseeker, Pin Down, Painted Target: every hit is an event.

**6. Needle** — *A beam as thin as a thread that ignores armour and always crits the first enemy.*
- Rule: beam width x0.4; hits ignore armour (`F_PIERCE`); the first enemy on the line always crits.
- Ranks: once. Exclusive with Heavy Draw.
- Trade-off: hits far fewer enemies per shot in exchange for full damage on armoured targets and a guaranteed crit on the main one.
- Look: a hair-thin, very bright mint line; the target pops with a large crit text.
- Build: small (flag and one forced crit).
- Combines with: Heartseeker, Lethality perk. A boss sniper; long list, since Heavy Draw covers the slot more simply.

**7. Long Watch** — *Can shoot anything anywhere on the map, but the shot stops just past its target.*
- Rule: the tower's targeting range covers the whole board. The beam ends 1.5 tiles past the target instead of at the end of its range. Fire rate unchanged.
- Ranks: once.
- Trade-off: covers everything, but loses the long tail behind the target. With Horizon the tail comes back (the beam goes to the edge), which makes the pair a clear goal for a build.
- Look: the tower gets a tall mast / scope; its range ring is replaced by a small "whole map" icon on the selected tower; the shot is drawn across the board from the tower. Sound: `lance` with a delay-like double hit (two calls, 0.1 s apart, quieter second).
- Build: small. `computeTiles` with range = board diagonal; the beam length is the target distance + 1.5. Perf: `targets()` then scans all lane tiles (~60) per shot; fine at Marksman rates.
- Combines with: Horizon, Heartseeker (it finds the boss wherever it is), Painted Target. The sniper's fantasy: place it anywhere.

### C. Crowd tools

**8. Momentum** — *Every enemy the shot kills makes it 15% stronger for the rest of its flight.*
- Rule: hits are applied in order of distance from the tower; each kill adds +15% damage to the hits after it, up to +300%.
- Ranks: once.
- Trade-off: none.
- Look: the beam is drawn thin at the tower and thicker / brighter toward its end, in steps where kills happened (pass the kill positions to the renderer as a width ramp, or draw two overlapping beams: base and a brighter second segment from the first kill on). Sound: `kill` sounds are already there; add a rising pitch on the `lance` tail.
- Build: small to medium. Collect hits as today, sort by projection along the beam (the `along` value is already computed), apply in order. Perf: one sort of a few dozen items per shot.
- Combines with: Horizon and Trident (long lines through dense crowds snowball), Culling perk (executions count as kills), Painted Target.

**9. Afterglow** — *The shot leaves a burning line on the lane for 2 seconds that hurts all who cross it.*
- Rule: after each shot, the part of the beam over the lane stays as a scar for 2 s. Enemies on it take 30% of the shot's damage per second, ignoring armour (ticks every 0.25 s, like Plague pools). Up to 4 scars per tower; a new one replaces the oldest.
- Ranks: up to 2. Rank 2: 3 s, 45% per second.
- Trade-off: none.
- Look: a mint glowing scorch line on the road that fades; the Ballista version is a row of burning bolts stuck in the ground, the Rail Lance a molten glass line. Sound: a soft sizzle using `venom` at low volume.
- Build: medium. A new "line zone" list modelled on `zones` (ZoneX): store the segment, tick it every 0.25 s with a line test over the lane tiles under it. Perf: 4 scars x 4 ticks/s x number of Marksmen; bounded.
- Combines with: Scythe (a fan of scars), Trident, Snare (slowed enemies spend longer on the scar), Momentum does NOT carry into scars (keep it simple).

**10. Undertow** — *Enemies the shot hits are dragged together toward the beam.* (strange, see section H)

### D. Boss and big-target tools

**11. Heartseeker** — *Always aims at the biggest enemy in range and tears off 2% of its max health.*
- Rule: if a boss is in range, the tower targets it whatever its targeting mode; otherwise, if a large enemy (radius >= 0.2: brutes, splitters, Titans) is in range, it targets that; else its normal mode. The beam deals +2% of the primary target's max hp (shield first) on top of normal damage.
- Ranks: up to 2. Rank 2: +4%, and the line also gets +50% damage against all large enemies on it.
- Trade-off: it overrides the targeting mode while a big enemy is in range (shown on the tower panel).
- Look: a red-mint reticle locks onto the big enemy a moment before the shot; the hit shows a large crack spark and a "% " number. Per form: a barbed harpoon bolt (Ballista), a heavy quarrel (Arbalest), an elephant gun (Sharpshooter), an anti-materiel round (Sniper), a heavy slug (Rail Lance).
- Build: small. A custom score in `targets()` for this tower and one extra term in `fireLance`.
- Combines with: Long Watch (finds the boss anywhere), Heavy Draw, Pin Down, Painted Target. The age-boss killer.

**12. Pin Down** — *Hits shove big enemies back along the road. Bosses too.*
- Rule: large enemies (radius >= 0.2) hit by the beam are pushed back 0.35 tiles along the lane (bosses 0.2 tiles). An enemy can be pushed at most once per 1.5 s by any Marksman (a per-enemy timer, so several Pin Down towers do not lock a boss in place forever).
- Ranks: once.
- Trade-off: none.
- Look: the enemy jolts and slides back with a dust/spark trail; Ballista bolts visibly stay stuck in the boss sprite for a second. Sound: `hit` + `nova_hit` at low volume; `shake(0.15)` on boss hits.
- Build: small. `e.d = max(0, e.d - push)` plus a per-enemy `pushAt` field. The renderer already moves enemies from `e.d`, so the slide is free (optionally ease it over 0.1 s).
- Combines with: Heavy Draw, Heartseeker (the boss is pushed back every hit), Afterglow and Plague pools (pushed back into them again), every short-range tower near the push zone.

### E. Status and synergy with other families

**13. Painted Target** — *Everything the shot hits is marked: it takes 15% more damage from all towers.*
- Rule: enemies hit are marked for 4 s; marked enemies take +15% damage from every source. Marks do not stack: the strongest mark wins, and a new hit refreshes the timer.
- Ranks: up to 2. Rank 2: +30% for 6 s.
- Trade-off: none. Its own damage benefits too; its real value is that it multiplies every other tower along the line.
- Look: per form: a mint ribbon on the bolt, a signal lamp, a laser dot, a holo reticle. Marked large enemies show a mint crosshair; marked small ones get a thin mint rim (draw cost: one extra sprite per marked enemy, only for r >= 0.15; small ones just tint).
- Build: small. Two per-enemy fields (`markAmp`, `markUntil`) and one multiply in `hurt()`. Perf: one compare per hit; negligible.
- Combines with: Shooter Split Shot / Hailstorm (many hits x 1.3), Bombard, Plague pools (does poison count? Recommended: yes, poison ticks count; it is the only way the Marksman helps Plague without stepping on it), Scythe and Trident (paint more), Long Watch.

**14. Shatter** — *Frozen enemies the shot hits shatter: triple damage and shards that hit enemies nearby.*
- Rule: a frozen enemy (`time < frozenUntil`) hit by the beam takes x3 damage; if it dies, it bursts and hits enemies within 0.6 tiles for 50% of the beam's damage (through the existing death queue). Slowed but not frozen enemies take +30%.
- Ranks: once.
- Trade-off: depends on a Snare (or the Deep Freeze perk) for the full effect; the +30% on slowed enemies keeps it useful with any Snare.
- Look: ice-blue crack and a burst of shards on the frozen enemy.
- Build: small to medium (two checks in `hurt()` via a flag, one death-queue entry).
- Combines with: Snare, Deep Freeze perk, Pin Down.

**15. Catalyst** — *Poisoned enemies the shot hits take all their remaining poison at once.*
- Rule: if an enemy hit is poisoned, it immediately takes its poison per second x its remaining poison time x 1.5, ignoring armour; the poison stays on (it is not consumed, so the Plague does not lose anything).
- Ranks: once.
- Trade-off: needs a Plague tower (Medieval Age), so only offered once the player owns one.
- Look: green flash along the beam where it crosses poisoned enemies; the beam's edge tints green. Sound: `venom` pitched up.
- Build: small (one term in `hurt()` behind a flag; `poison` and `poisonUntil` already exist).
- Combines with: Plague, Afterglow, Momentum.

**16. Conductor** — *Enemies the shot hits stay charged; lightning jumps between them freely.* (Storm synergy)
- Rule: enemies hit are charged for 3 s. Storm chains that reach a charged enemy jump to another charged enemy within 3 tiles (instead of 1.6) and lose no damage on that jump.
- Ranks: once.
- Trade-off: needs a Storm tower (Industrial Age).
- Look: charged enemies crackle with faint violet-mint sparks.
- Build: small (one field; one branch in `fireTesla`).
- Combines with: Storm, Trident, Scythe. Long list: niche.

### F. Economy and utility

**17. Trophies** — *Each boss this tower kills makes it 8% stronger for the rest of the run.*
- Rule: every boss killed by this tower (last hit) gives it a permanent +8% damage; no cap. Large-enemy kills by it pay double gold.
- Ranks: once.
- Trade-off: slow to pay off; delightful in long runs. Works best with "strong" mode or Heartseeker.
- Look: trophies on the tower: horns / tusks on the Ballista, banners on the Arbalest, notches on the rifle stock, kill stencils on the Sniper Nest, glowing rings on the Rail Lance. The panel shows the count.
- Build: small (a counter on the tower, saved with it).
- Combines with: Heartseeker, Long Watch. Power fantasy over time.

**18. Rangefinder** — *Towers next to this one get 25% more range.*
- Rule: towers within 1.5 tiles get +25% range. Several Rangefinders do not add up (strongest wins, like Rally boosts).
- Ranks: once.
- Trade-off: a support pick that competes with damage picks.
- Look: a thin mint line from the Marksman's scope to each boosted tower; boosted towers' range rings drawn in mint.
- Build: small (in `recompute()`, beside the Beacon boost loop). Overlap: the Rally boosts damage and fire rate, not range, so no duplication; check with the Rally designer.
- Combines with: Shooters with Hailstorm (gives back some of the lost range), Snare, Bombard.

### G. Strange ones (not sure about these)

**10. Undertow** — *Enemies the shot hits are dragged together toward the beam.*
- Rule: every enemy hit is moved 40% of the way (max 0.6 tiles along the lane) toward the point where the beam crosses the lane nearest to it. Enemies ahead of the crossing are pulled back, those behind are pulled forward: the crowd bunches on the beam. Bosses are moved half as much.
- Ranks: once.
- Trade-off: pulls some enemies forward. On balance it clusters them for Bombards and Plague pools.
- Look: enemies streak toward the beam line, like iron filings to a magnet.
- Build: medium (`e.d` adjustment per hit; finding the crossing distance from the line test). Unsure whether players will read it.
- Combines with: Bombard, Plague, Afterglow, Pin Down (conflicting pushes: Pin Down wins for large enemies).

**19. Stasis Line** — *Everything the shot hits stops dead for half a second.*
- Rule: enemies hit are stopped for 0.4 s (bosses 0.2 s). The existing freeze immunity applies (`FREEZE_IMMUNE`), so the same enemy cannot be stopped again for 1.5 s.
- Ranks: once.
- Trade-off: steps on the Snare's job; may be too much crowd control from one tower.
- Look: hit enemies turn pale mint and freeze mid-step; the beam leaves a frozen shimmer.
- Build: small (reuse `frozenUntil`).
- Combines with: Shatter (it makes its own frozen enemies: very strong, probably needs Shatter to ignore Stasis-frozen enemies), Afterglow.

**20. Rebound** — *At the end of its flight, the shot turns once toward the strongest enemy nearby.*
- Rule: at the end of the beam, if an enemy is within 3 tiles of the end point, the beam bends once toward the strongest such enemy and travels 3 more tiles, at 70% damage.
- Ranks: once.
- Trade-off: none; it is a V-shaped beam.
- Look: a mint beam with a bright kink; the Ballista bolt "skips" off the ground.
- Build: medium (one query + one more line test).
- Combines with: Horizon conflicts (the end is the board edge); Long Watch (ends near the target, so it rebounds into the crowd). Unsure it reads well.

---

## 2. Shortlist: the 8 I would ship

| # | Ability | Kind | Ranks | Why |
|---|---|---|---|---|
| 1 | **Horizon** | behaviour / range | 1 | The sniper-across-the-map fantasy in one line; cheap; makes placement interesting without ever making it required. |
| 2 | **Trident** | behaviour | 2 | The Marksman's "double / triple shot", done as geometry instead of volume, so it never feels like the Shooter. |
| 3 | **Momentum** | crowd | 1 | Makes the pierce itself the point: a beam that grows as it kills is unique to this family and reads on screen. |
| 4 | **Heavy Draw** | trade-off | 1 | The clean big trade-off: slower, wider, harder. Exclusive with nothing; pairs with the boss picks. |
| 5 | **Long Watch** | trade-off / placement | 1 | "Put it anywhere": the clearest placement changer, and the reason to combine with Horizon. |
| 6 | **Heartseeker** | boss | 2 | The age-boss killer; gives the Marksman a job on boss waves no other family has. |
| 7 | **Pin Down** | boss / crowd | 1 | Visible, physical, and delightful against a Mammoth or a Tank; safe with the per-enemy timer. |
| 8 | **Painted Target** | synergy / support | 2 | Turns the Marksman into the team's painter: everything along its line takes more from every tower. |

Left out but worth keeping in the pool: Afterglow (good crowd tool, needs a new line-zone list), Line Up (great but invisible), Scythe (lovely visual, overlaps Trident), Shatter and Catalyst (offer them only when a Snare / Plague is on the board, as a bonus fourth card), Trophies (good long-run fantasy; could replace Heavy Draw if playtests show Heavy Draw is a plain stat pick).

Why this set: two geometry changers (longer, forked), one thing that grows along the line, two trade-offs that change where and how it fires, two boss tools and one support tool. After four picks a Marksman is one of: a board-wide line machine, a boss executioner, or a painter (see dream builds). None of these adds shots per second, so none looks like a Shooter.

## 3. How they are offered

**(a) Fixed or random:** a hybrid, as for the Shooter.
- The **first pick (Ballista -> Arbalest Tower)** is fixed: **Trident, Horizon, Heavy Draw.** One geometry, one range, one trade-off, all instantly visible, so the first Marksman the player advances shows what this family is about.
- Later picks are a **random draw** from the shortlist pool (minus taken one-rank abilities and exclusions), seeded per tower. Abilities the tower already has at rank 1 get 1.5x weight.
- Synergy abilities from the long list (Shatter with a Snare on the board, Catalyst with a Plague, Conductor with a Storm) can appear as an **extra fourth card** with a "synergy" tag when the matching tower is owned. That keeps the core pool tight and rewards mixed boards.

**(b) How many at once:** **3 cards** (4 when a synergy card shows), one free reroll per age step.

**(c) Age gates:**
- Long Watch: from the Industrial pick on (Sharpshooter: the first form with a scope; the fantasy fits).
- Heartseeker rank 2 and Trident rank 2: from the Modern pick on.
- Everything else from the first pick.

**Exclusions:** Heavy Draw and Needle exclude each other. Long Watch and Horizon are allowed together and should be shown as a combo hint on the card ("Pairs with Horizon").

**Four picks vs five:** late families get fewer picks by design. Suggestion for the lead (cross-family): a later family's tower gets its first ability when it is **built**, if the player's tech level is already past its starting age (e.g. a Ballista built while the player has Medieval towers). That keeps Marksman, Rally, Plague and Storm from always feeling one pick behind, without changing the per-tower pick rule.

**(d) Dream builds at the Future form (Rail Lance, four picks):**

1. **"The Meridian"** — Horizon, Trident x2, Momentum.
   Each shot splits at the first enemy into five beams that run to the edges of the board, crossing the snake again and again, each beam swelling brighter with every kill along it. One shot every second or so draws a mint starburst across the whole screen and empties lanes far away from the tower.

2. **"The Executioner"** — Heavy Draw, Heartseeker x2, Pin Down.
   Ignores the swarm while a boss is near. A red reticle settles on the Tank, a slow charge, a thick crack: 4% of its health gone, +50% on the beam, the Tank shoved back 0.2 tiles with a screen shake. Repeat every two seconds. Age bosses walk backwards.

3. **"The Painter"** — Painted Target x2, Long Watch, Horizon.
   Fires across the whole board at anything and paints everything along a screen-long line: +30% damage from every tower for 6 s. Its own damage is a bonus; the Shooters' streams and Bombard shells hitting painted enemies are the point. A support Marksman that still looks like a sniper.

## 4. Risks

**Performance**
- Horizon, Trident x2 and Scythe multiply line tests per shot (up to 5 lines to the board edge, or 15 with Scythe). At Marksman rates (under ~3 shots/s at the end of the Speed track plus perks) this is a few hundred bucket cells per second per tower: fine. Cap lines per shot at 15 anyway.
- Painted Target and Heartseeker add per-enemy fields and one compare in `hurt()`: negligible. Draw marks only on enemies with radius >= 0.15; tint the rest.
- Afterglow (if shipped) adds a new zone list; cap at 4 scars per tower and tick at 4 Hz like Plague pools.
- `fx.beam` has 40 slots: five prongs x several Marksmen x Echo is still within budget, but Scythe (5 sub-beams per shot) plus Trident x2 could reach 25 beams per shot; render prongs of a sweep as one fan shape instead.

**Balance**
- **Splash soft cap vs longer beams:** today the beam's damage per enemy drops past 8 enemies hit. Horizon and Trident hit many more enemies, so each hit gets weaker and the pick could feel worse in exactly the dense waves it is for. Recommended: count the soft cap per prong and per lane crossing (or raise it to 16 for Horizon), and apply Momentum after the soft cap.
- **Painted Target** is a multiplier on the whole board; two Painters with rank 2 do not stack (strongest wins), but it still multiplies Rally boosts and global perks. Start at +15 / +30%, watch it.
- **Pin Down** with many Marksmen: the per-enemy 1.5 s timer is global, so stacking Marksmen cannot hold a boss in place. Echo shots inside 1.5 s do not push again.
- **Heartseeker's % damage** scales with boss hp, so it never falls off: 4% per hit at 2 hits/s with Echo is ~10 s to kill a boss alone at rank 2. Good for the fantasy; cap the % part for bosses at 3% if the age bosses end too fast.
- **Long Watch without Horizon** loses the beam tail; make sure the card says so plainly, or players will think their beam "broke".

**Player confusion**
- Heartseeker overrides the targeting mode. The targeting buttons on that tower should show "Big game first" while it applies.
- Horizon beams hitting enemies far away from the tower make "where does this damage come from" harder to read; the beam must visibly reach the far hits (it does, edge to edge).
- Trident vs Shooter Split Shot: both are "more shots" in the player's head. The look (one beam forking at a point vs several bullets from the barrel) and the line text ("At the first enemy it hits, the shot splits") keep them apart.
- Only four picks: players may ask why their Marksman has fewer abilities than their Shooter. The pick screen should show the empty slots as "Starts in the Bronze Age" or adopt the build-time first pick suggested above.

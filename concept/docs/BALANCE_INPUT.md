# Input for the second balance pass

Everything the lead sent to the simulation agent for the second balance pass, verbatim, in order: the brief with rulings and targets, then what the family agents found. Saved 2026-12-06 because the agents were interrupted and some of these messages may not have been delivered.

## Second balance pass: rulings and targets

Thank you: the report is exactly what was needed and is saved at concept/docs/SIM_REPORT.md. The run-length and pacing targets are met. Please do the second balance pass you outlined, under these rulings.

Rulings on your open points:
- Step time: accepted as it is. 0.14 to 0.19 ms a step is a small share of a frame even at triple speed on a phone several times slower; do not spend more time on it unless you meet a single hotspot.
- The five family agents whose tests fail are fixing them now, and are rewriting their tests to read numbers from the data (`num(tierId, key)`) so that further number changes do not break them. So in this pass change numbers through abilities.json and your own files freely. If you need a behaviour change inside a family module, do not edit it: list it in your report with the exact change.
- The UI agent has your three items (heirloom in save.ts, metaEffect, the two type errors).

Targets for this pass, in order of importance:
1. Every family is worth building. Add a measure the damage tables cannot give: marginal waves. Run the mixed bot with each family removed in turn (and for late families, with it added at unlock against not building it); a family is fine when leaving it out costs the run a clear number of waves. Use it to judge Snare, Rally and Treasury, which are not damage dealers, and to cross-check the others.
2. Storm: it is the big late unlock at 13,681 gold and must feel like one. Target at least par damage per gold in bot runs (1.0 to 1.3). The Storm family agent is investigating why it earns 0.2 to 0.4 in real runs despite the highest paper figure (chain running out of targets, overkill, range, late or bad placement, its three build picks); I will forward its answer to you as soon as it arrives. Start with the other points meanwhile.
3. Plague and Snare: first make the bots place them where a player would (early on the lane, covering as much lane as possible, a Snare ahead of the damage dealers), then tune. A family must not be 4 to 5 times par in a fair layout and idle in bot runs: after the bot fix, bring Plague to 1.0 to 1.5 in both views.
4. Shooter against area damage: same treatment. If the Shooter is 2.6 times par in bot runs only because it holds the front, that is placement, not strength; but it should not be the best family at every age. No family above about 1.6 times par in bot runs, none below about 0.7 (damage dealers only).
5. Treasury converters to about 1.3 times par per gold. Marksman with permanent upgrades: find why it takes 44 to 74% of all damage (crit upgrades compounding on its big single hits, most likely) and bring its share with upgrades under about 40%.
6. Pacing with permanent upgrades: runs 5 to 7 all ending at wave 122 is a stall the player will feel as "nothing I buy helps". Keep the walls at the age bosses (they are the point of the world advancing), but each of the first twelve runs should get further than the one before in the median (a few waves at least), with Modern still at about run 3 to 4 and Future at about run 8 to 10. Soften the Tank wall or raise what a level buys around there, whichever keeps the other targets.
7. The tiers the authors flagged and you left alone (Firestorm, Acid Bath, The Big One, Shatter, Momentum): measure each in a build that uses it against the same build without it, and correct any that more than triples a tower's worth or adds under 15%. The general rule for a tier: one pick is worth about +40 to +80% of the tower's value in the situation it is made for; a full path of five about 5 to 8 times, not 25.
8. Keep every card line true: regenerate, and run the pick-sheet numbers test.

Not in scope: the renderer and UI (both running follow-ups now), art, family modules. The lateral offset for `shove` stays undone.

When done: full `bun test` (say which failures, if any, belong to family agents still at work), `bun run typecheck`, `bun run build`, and a report with the same tables as before plus the marginal-waves table, the changes you made to data and constants, and the behaviour changes you want from family agents. Append your report to concept/docs/SIM_REPORT.md under a "Second pass" heading as well as handing it back.

## Bombard agent's notes for the balance pass

From the Bombard family agent, for your second pass (its tests are green again and read every number from the data; its module is unchanged):

- Heavy Payload is now a loss on single targets: x2.2 damage at x0.4 rate is x0.88 per second, while the card sells it as "hits 2.2x harder". Still strong in crowds (falloff 16). The Big One is now 6 x 2.2 = 13.2 times the base shell. Decide whether the first tier of a path may be a single-target loss; my rule is that a pick must never make the tower worse in the situation the path is made for (crowds here), and the card must say plainly what is traded.
- Siege 5 (Orbital) needs a fresh look after the range cut: in the agent's last measurement it was the strongest and most expensive build (83% damage share at wave 120) and the highest step cost (0.38 ms average, 16 ms p99).
- Incendiary's poison burst now works in big crowds (it used to be starved because the core blast used up the hit cap). Next to a Plague it may be noticeably stronger than before.
- Card lines with fixed text rather than template values, which must be changed by hand if you change their numbers: Carpet "6 x ... along 3 tiles", Shove "0.35 tiles", Sunder "-60%", Flare "+25%", Cluster "1 -> 4", Chain "6 -> 12". Better: turn them into template values while you are there.

## Marksman agent's analysis for the balance pass

From the Marksman family agent, for your second pass (its tests are green, 44 of 44, and read every number from the data; the full suite passed 456 of 456 when it finished). Its explanation of why the Marksman takes 44 to 74% of damage with permanent upgrades is reasoned from the code and your bot plan `[1, 1, 0, 1, 0]` (Heavy Draw, Heartseeker, Horizon, Pin Down, Trident), not measured:

1. Heartseeker takes 2% of the target's max health every shot, so it grows with enemy toughness (x2.8 per world age) while every other tower falls behind. In its wave-120 measurement this lifted Executioner builds to about 1.5 times an average tower.
2. Horizon plus falloff counted per lane crossing makes beams nearly free of crowd falloff: a beam to the board edge crosses the lane 3 to 4 times, each crossing gets up to 8 full-damage hits, and Trident triples the lines. With up to 48 hits a shot, damage per shot grows with crowd size.
3. Permanent upgrades help this most because they widen the beam (the Deadeye perk and the Bore track add width): more enemies per crossing at full damage, then damage boosts multiply all of them.
4. Heavy Draw's slower rate is no real loss for a tower whose damage comes from per-hit size and percent-of-health.

Its suggestions: cap Heartseeker's share at higher world ages or tie it to the tower's damage; consider falloff across the whole beam (or a lower per-crossing limit) once Horizon or Trident is owned; look at width growth from Deadeye and Bore. Earlier notes of its that still stand: Lance 5 is weak at high waves; Afterglow and Catalyst make the Painter builds strong when other towers clear the lane.

My ruling on percent-of-max-health effects in general, for every family: they are capped per hit by a multiple of the tower's own hit (the Marksman module already exports `MAX_PCT_HIT`; check that such a cap exists and bites for every percent-of-health effect in the game, bosses included), so that no tower's worth is independent of what the player invested in it. Please measure the Marksman's share before and after, since the explanation above is not measured. Behaviour changes inside the family module go into your report as requests, as agreed.

## Rally agent's notes for the balance pass

From the Rally family agent, for your second pass (its tests are green, 41 of 41, read every number from the data; module unchanged; full suite 456 of 456 when it finished):

- Champion with Mentor: Rallies now get the levels of the age they skip, so the Champion card reads about +2,900% at Future, and with Mentor's x3.5 on a Stone Age champion the damage boost could approach x100 (its estimate, not measured). The rate cap holds; the damage side has none. Please measure and cap: my ruling is that no single received boost may multiply a tower's damage by more than about 10, whatever stacks into it.
- Grand Volley after your change (beat 4 s, 3 shots): pure Drums still kills about 1.7 times what a board of plain Rallies does (4,917 against 2,821), so it remains the strongest Rally build. Acceptable for a full path if the other two paths are brought near it rather than this one cut again.
- Banner 5 and Signal 5 both measured slightly weaker than plain Rallies on a crowded board; judge them on a sparser layout before buffing.
- Card lines with the number typed into the text, which go stale when the number changes: Rout "shove 0.15, slow 30%", Grand Volley "Every 4th beat: 3 free shots", Mentor "x3.5", Hold the Line "x2", Ascend "x2", Lookout "+0.8", Broadcast "x0.6"; Volley Call's "4/(...)" is written in by the generator. Turn them into template values, as for the Bombard lines.

Also a general note from two families' test repairs: several tests had built towers on tiles that are now scenery ((9,0), (9,13)) and failed for that reason alone; if your own scripts or bots carry fixed tile lists, check them against `SCENERY_TILES`.

## Plague agent's notes for the balance pass

From the Plague family agent, for your second pass (its tests are green, 43 of 43, read every number from the data; module unchanged; full suite 456 pass, 0 fail when it finished):

- One card is now false: Pandemic reads "Carriers 3 -> 5; cloud 0.8 -> 1.1" but Patient Zero is now 4 carriers with radius 1.0, so it should read "4 -> 5; 1.0 -> 1.1". It is fixed text in abilities.json: make it template values.
- Where a Plague should stand: it does its damage where enemies walk through its pools and clouds, so its value depends almost entirely on its place on the lane; 4 to 5 times par where enemies reach it and idle downstream are the same thing seen from two placements. Its suggestion: judge it per enemy that passes through, in the fair harness, and aim for about 1.2 to 1.5 times par there (poison wasted on enemies that would die anyway and damage that lands late justify a little above par, not more). Bots must place it early on the lane or bot runs will keep calling it useless.
- Pandemic: with the stronger build-time Plague its range often empties; the chains then drift up toward the lane start, out of range, which makes the Carrier path the weakest, and even capped the showpiece usually looks like one carrier hopping. A larger jump range or a few more carriers would help more than extra time per jump.
- Patient Zero: the change to 4 carriers barely matters in play, because a carrier lasts 6 s and a new one comes every 2.5 s, so about 3 are alive at a time. Only Pandemic's extra time or a refreshed carrier makes the cap bind.

Three of five family agents have now reported (Bombard, Marksman, Rally, Plague: all tests stale, no module faults). Storm's answer on why it is weak is still to come.

## Storm answer: placement by the bots, not stats

The Storm family agent's answer on why Storm earns 0.2 to 0.4 times par in bot runs: it is where the bots put it, not its stats or tiers. Change the bots, not Storm.

Its evidence (instrumented mixed-bot runs with decent permanent upgrades, seeds 2 and 3, up to wave 200):
- Bots build the first Storm at waves 52 to 65 on leftover mid- or late-lane tiles ((2,7), (7,10), (6,7), (7,9), (5,9)). The front towers kill almost everything before it gets there: with waves on the board, Storm has no enemy in range 92 to 95% of the time (Shooter 67 to 81%, Bombard 72 to 81%, Marksman 41 to 61%).
- When it fires nothing is wrong: 30 to 60 hits per shot, overkill about 0%, range 2.3 to 2.7 and rate do not starve it.
- On a saturated lane one Storm on a seventh of the gold deals 38 to 42% of all damage next to six Shooters, on any tile: about 4 times a Shooter per gold. On the fair board at age 3, damage per gold per tower: Storm 5.4, Shooter 5.4, Bombard 8.0 (par there is pulled up by Plague at 95 and Marksman at 22).
- The decisive test, same bot and seeds with one change, Storm placed with `spots(g, range, early = 3)`: Storm went from 0.03 to 1.66 times par (seed 2) and from 0.86 to 1.90 (seed 3); time with no enemy in range fell from about 0.93 to 0.08 to 0.24; seed 3 survived to wave 122 instead of 98, seed 2 unchanged (103 against 104).
- Its recommendation: in scripts/bots.ts set `EARLY.storm` to about 3, or let Storm take a front tile through the sell-and-rebuild rule, which never fires for Storm today because a 13.7K Storm only displaces towers with under 6.8K spent.
- A measuring flaw: sim.ts divides damage share over the whole run by gold share at the end, which under-counts a family that arrives at wave 50 or later (seed 1: 0.10 over the whole run against 0.16 over Storm's own lifetime). Measure each family over its own lifetime.

My rulings:
1. Do not buff Storm's base stats or tiers on the strength of the old bot runs. Fix the bots first (placement for Storm, Plague and Snare as already asked; the sell-and-rebuild rule should compare what a tile is worth to each tower, not gold spent) and the lifetime measure; then judge. Note that at 1.7 to 1.9 times par with good placement Storm may be over the 1.6 ceiling; bring it inside only after the bots are fixed.
2. The same thing will happen to a real player: late families unlock when the best tiles are full. That must not make a new family feel useless in a game that is meant to be a power fantasy and not a placement puzzle. Please look at what selling costs today and tell me, with numbers from bot runs, which of these makes a late family pay off without becoming an exploit: (a) a higher sell refund (for example 90% of everything spent, ages and upgrades included), (b) a free "swap places" action between two towers between waves, (c) nothing, because a player who sells one front Shooter for a Storm already comes out ahead at today's refund. Implement (a) if it is clearly safe and tell me; leave (b) as a recommendation, since it needs UI.

## Shooter agent's notes for the balance pass (added after the restart)

Why Shooters do so well early, in the family agent's words:
1. The first pick is a flat multiplier: at the Bronze pick Hailstorm gives x2.5 fire rate at the same damage, about x2.5 damage per second for a range cut that a bend makes up for; Double Shot is x2 on any crowd. No other family's first tier multiplies damage this much.
2. The Hailstorm path stacks it again early: Wind-Up (pick 2) doubles fire rate again, so by the Medieval form the tower fires 5 times as fast as the base.
3. Instant single-target shots waste nothing early (no travel, no falloff, early enemies have almost no armour), and base damage is now 5 instead of 3.
4. The Crit track is cheap and multiplies with Ricochet, Pinning Fire and Golden Shot.
5. Later it ignores armour: Shred and Deep Pierce remove armour while every other hitter sits at the 30% armour floor.

Earlier measurement: a single Future Shooter with a full path or a dream build dealt 5 to 26 times a tier-less Future Shooter with the same upgrades; Lawnmower (Volley 3 + Hailstorm 2) strongest, Longshot 5 weak at wave 60 but strongest late. Levers: Hailstorm's `rate_mul` (2.5) first, then Wind-Up's `max`, then Double Shot.

Card notes: Shooter card templates write their numbers in as text ("up to 3 bounces", "0.6*range", "Every 8th", "3*dmg") instead of template values. The Barrage card with no enemies in range reads "all 0 enemies in range"; "up to {t_max_targets}" reads better. The Shooter test file now has a card test that fails, naming the tier, when a number changes without its card text.

Ruling repeated: the core's own area hits (blast, pulse, pool tick, beam) are exempt from the 48-hit cap (`F_AREA`); a Snare pulse may therefore hit more than 48. Check the cost side stays bounded by the live-enemy cap.

## Treasury agent's notes for the balance pass (added after the restart)

- Fixed a real fault in the family module: payouts ignored the data's `share` numbers (the split was hard-coded as equal shares). Now `share` on `mercenaries.1`, `mercenaries.5` and `patron.3` takes effect: a converter's weight is share / (1 - share), so alone it takes exactly its share; at 0.5 the result is unchanged. `payoutSplit` and `familyView` go through the same function as the payout.
- Converter strength: each converter turns its share into ratio x gold x the core's per-gold peg; bringing a converter from about 2 times par to 1.3 is a matter of `ratio` or the peg. Private Army's card says "Volley x3", which is true only while the card text moves with those numbers.
- The Mercenaries path at 0.65 or below: hires wait in a bank whenever the board is empty; the bank holds at most 7 payouts' worth (Harvest's 6 plus 1) and anything beyond is lost, so between waves and with Harvest the excess is wasted. A larger bank would help the path without changing the conversion rate (the bank size is inside the family module).
- Still open in the core according to the family agent: `killGoldMul` in `src/abilities/statuses.ts` caps at x4 without subtracting `e.shakePaid` (the first-pass report says it was done; to be checked).
- The 48-hit cap is not exported from `api.ts`.

## Snare agent's notes for the balance pass (added after the restart)

- Fixed a real fault in the family module: since the `F_AREA` ruling the core's pulse for a tier-less Snare hits everything in its field, but the family's own `fire` still stopped at 48, so in big crowds taking any tier made the pulse weaker. Its pulse hits now carry `F_AREA`; Shatter bursts and Spreading Chill stay capped at 48.
- Where a Snare should stand (lane length inside the field per buildable tile): base range 1.8: best (2,7), (2,6), (7,3), (7,4), (2,1), (7,9), inside the U-turns, about 4.8 tiles of lane (median tile 2.8). Wide Field 3.06: best (6,10), (5,3), (5,4), (4,6), (4,7), (6,3), between two parallel runs, about 12 tiles (median 7). Rapid Pulse 1.08: best (2,7), (2,1), (2,6), (7,9), (5,12), (7,3), 1.6 to 1.7 tiles (median 0.8).
- Rules for the bots: inside a bend, upstream of or among the damage towers; Brittle builds next to damage towers (Cool Heads reaches 1.5 tiles, Shared Chill 2.5); a Long Throw Snare can stand inside the gun cluster and aim at the Thickest point; measure a Snare by the extra time enemies spend in other towers' ranges or the drop in leaks, not by damage share.
- The core hard-codes Shatter's x2 while the tier has `damage_mul` in the data. Many Snare card templates still have the number typed in.

## Storm tests agent's notes for the balance pass (added after the restart)

- Three real faults fixed in the Storm module: the per-enemy buffer of picked children was fixed at 4 (now sized from the data); the arc token bucket could never hold a whole arc below 5 arcs per second, so Static Charge would never arc (now holds at least one); Rebound's stack length could overshoot `max` (now clamped).
- Constraints: Arc Welder `armour_ignore` must stay 0.5 (the core flag halves armour); `storm.thunder.1.falloff` and `storm.fork.3.falloff` are not read; Leaping Arc `jump` cannot go below roughly 2.5 tiles (lane rows are 3 tiles apart); FINAL.md says Overload 25% while data and code say 40%.
- Storm card lines with typed-in numbers: Fork `{1+2*chain}` (types the split as 2 and ignores the 48 cap), Leaping Arc, Storm Tree, Thunderclap, Thunderhead, Arc Welder, Static Charge, Overload, and the player lines.

## Small addition for the simulation agent: three new sounds (added after the restart)

Exported from `src/audio-map.ts`: `massKillSound(count, age)` (null below `MASS_KILL_MIN = 12`; 12 to 35 small, 36 to 119 mid, 120 or more big; play once at the end of a step with that many kills, in addition to single death sounds); `ageBossDeathSound(age)` (for age bosses only, instead of the generic boss death); `epicQueuedSound()` (when an epic perk is queued). `world_age`, `tech_level`, advance and ability sounds are currently played by both `game.ts` and the UI shell: decide one owner each (lead's preference: the game owns sounds for things that happen in the simulation, the shell owns sounds for taps).

## Playtest findings for the simulation agent (added after the restart)

From `PLAYTEST_1.md`, finding 8, plus a larger item:
1. Zero values on cards ("Crit 0: up to 3 bounces", "all 0 enemies in range", "Ring hits 0"): a card must never show a zero that only reflects the board at that moment.
2. Volley Call: text "Every 4 s" against numbers "per 3.48 s".
3. Number format on cards: gold and damage without decimals from 10 up, one decimal below 10, rates with "/s".
4. The tier-I cards of the other paths lose their DPS figures at picks 4 and 5.
5. Pandemic "Carriers 3 -> 5" against Patient Zero's 4.
6. No tier may carry its path's name ("Hailstorm | Hailstorm").
7. Run save and restore (after balance): a snapshot taken at the start of a wave holding everything that defines the run but no enemies; versioned, validated JSON; `snapshot()` and a restore factory on `GameApi`; a test that a restored run continues like an uninterrupted one from that wave start and that every family's abilities work after a restore. Signatures to the lead as soon as fixed, for the UI agent.


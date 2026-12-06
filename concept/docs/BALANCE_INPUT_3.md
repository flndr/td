# Input for the third balance pass

Collected by the lead after the second pass (see `SIM_REPORT.md`, "Second pass"). First what the family agents report after making the module changes that pass asked for; the brief with targets is added at the top once all have reported.

## TOP PRIORITY: the player's first feedback from real play (2026-12-06)

The player played an older published build (from before the two balance passes) and said: "the bosses are basically way too strong and the regular enemies are way too weak. Not sure if it's because I advanced in the technology ages too fast, but basically I had just a few towers and they cleared all the enemies when they instantly came out, so absolutely no issue here. And then bosses just walk through the end without that much trouble."

Lead's reading: a "tall" board (few towers, advanced fast) erases regular waves at the entrance and still cannot kill bosses; the difficulty of a run sits almost entirely in the bosses. Sent to the balance agent as its first job:
1. A "tall" bot and a "wide" bot next to mixed; new sim output for waves 1 to 60 without permanent upgrades: where regular enemies die (mean lane progress at death, share dying in the first quarter); per champion and age-boss wave: killed or not, where, health left at the gate, lives taken; share of lives lost to bosses against regular enemies; how many ages ahead of the world the best tower is at waves 10, 20, 30, 45, 60.
2. Targets: regular enemies die on average around the middle of the lane (35 to 60% progress) for a player who keeps up, and swarms cause a few leaks in a normal run; a board that holds the waves before a boss kills that boss about 4 times out of 5, typically in the last third of the lane; roughly half of the lives lost over a run go to regular enemies; one age ahead of the world is the normal strong state, two ahead a stretch. Levers: boss and champion health multiples, armour, shields; regular health and numbers; growth inside a world age against the step between ages; the Advance price curve. Run length and pacing targets stay.
3. Before-and-after table for tall, mixed and wide to the lead first, then the rest of the brief.

### First measurements and the lead's guidance (2026-12-06)

The balance agent's first table (new `scripts/fight.ts`, waves 1 to 60, no permanent upgrades, 6 seeds; new bots "tall" and "wide"): on the code as published in the second in-progress build, all three bots reach wave 61 with regular enemies dying at 6 to 10% of the lane (98 to 99% in the first quarter), no leaks, and bosses dying at 16 to 38% of the lane; the tall bot is 3 ages ahead of the world at wave 30. So the first 60 waves are no fight at all, and runs then end in a wall around waves 70 to 100. Two levers tried: a price for age steps that put a tower more than one age ahead of the world (x4 per age beyond one, `AHEAD_PRICE`; works: tall is at most 2 ahead) and more health for regular enemies early (does not move the kill front; turns into sudden leaks).

Lead's guidance sent in reply: (1) fill the lane: more enemies per wave and denser spawns with less health each; (2) the kill front's position is the tuning target for the whole run: mean lane progress at death per ten waves for the mixed bot, about 25 to 35% in the first ten waves, then 35 to 60%, creeping to the gate over the last twenty waves, so a run ends by attrition and not at a boss wall; smaller steps between world ages if needed; (3) RULING: the gate has 100 strength instead of 20 lives, and a leak costs by kind (swarm 1, ordinary 1 to 2, big about 3, champion about 15, age boss about 30), with the permanent lives upgrade scaled to match; the UI changes go to the UI agent; (4) bosses re-tuned once the lane is full: killed about 4 times in 5 in the last third of the lane, never at 16%; (5) `AHEAD_PRICE` stays; tall stays viable; (6) run length and pacing targets stay. A first acceptable version goes to the lead for publishing as soon as it is green.

### Second measurement, third published build, and NEW TARGETS T1 to T5 (2026-12-06)

The balance agent's publishable state (commit a52a62c; 499 tests pass): gate strength 100 with leak costs by kind (1 to 3 regular, champion 15, age boss 30; Hull Plating +10, Reinforce +25; field names `lives`/`maxLives` unchanged); `AHEAD_PRICE` x4 per age beyond one ahead of the world; age-boss health 3 to 2 times a champion; champions and age bosses up to x1.6 health around wave 30 (`EARLY_HP`). Full runs without permanent upgrades (6 seeds): tall reaches 67 to 83, mixed 83 to 98, wide 60 to 83; runs end by attrition; champions killed 80 to 86%, age bosses 64 to 92%, at 22 to 46% of the lane; regular enemies still die at 6 to 12% of the lane; mixed bot's mean progress at death per ten waves: 9 9 7 5 6 4 6 3 9 24. Its finding: regular health up to x15, double spawn density and double speed did not move the kill front past about 20%, because every front tower reaches an arriving enemy at once; tougher regulars kill the tall and wide bots by wave 25. Denser spawns hit the 450 cap, where slows and freezes are ignored.

The lead's own touch run on that build: three Sling Throwers and one Rock Thrower, never upgraded, two perks taken, stood at wave 15 with the gate at 100 of 100.

NEW TARGETS (replace "kill front at mid-lane"; the front is still reported):
- T1. Standing still loses: four basic towers from the starting gold, never upgraded, start leaking at about wave 4 to 6 and fall at about wave 10 to 14; a bot that upgrades but never advances falls at about wave 25 to 35.
- T2. Keeping up costs a steady drip: the mixed bot without permanent upgrades has the gate at about 80 to 95 after wave 30 and about 50 to 75 after wave 60, and falls at about wave 70 to 100; gate loss per ten waves has no empty band after the first and none above about 40 except the last two.
- T3. About 40 to 60% of the gate's loss comes from regular enemies, for every bot.
- T4. Bosses are killed about 4 times in 5 by a board that keeps up, in the second half of the lane.
- T5. Tall, mixed and wide end within about 15 waves of each other.
Suggested means: regular health up from the first waves (between x4 and x15) with kill gold raised to match; recurring rush waves and heavy waves announced in the next-wave preview; bots that build where the leaks get through. Order: this first, then the rest of the brief; a "state and next steps" note at each milestone in SIM_REPORT.md.

### Third measurement, fourth published build, and target T6 (2026-12-06)

The balance agent's state at commit 5acb365 (published): regular health x4 at wave 1 rising to x6 at wave 60 then back to x1 by wave 100, kill gold x1.8 on the same curve (`EARLY_HP`); armour no longer takes the health factor; Menders' heals no longer stack; world-age step x2.4 to x1.5 with the rest spread over the age (`AGE_GROWTH`); Advance base prices doubled and "ahead" counted against the world age 10 waves from now; champion health 450 to 900, age boss 1.5 times a champion; new `idleBuildBot`; `fight.ts` reports gate loss per ten waves and the first leak. Its table (6 seeds, no permanent upgrades): tall ends at 43 to 65 (gate loss per band 1 0 0 3 18 84 49), mixed 67 to 87 (3 0 5 0 0 0 60 15 86), wide 50 to 68 (0 3 18 10 12 47 50), idle4 falls at 12 to 13 with its first leak at wave 6, no-advance at 24 to 34. T1 and T5 met; champions and age bosses killed over 90% by mixed but at 42% of the lane; T2 not met (a wall at waves 61 to 70, where every wave sits at the 650-enemy cap and extra difficulty becomes health per enemy, x8 on the horde wave 65).

The lead's own run on that commit (three Shooters at (3,3), (5,3), (2,4), a Bombard at (3,4), never touched, no perks, seeds 1 to 3): no leak through wave 13, then the gate goes from 100 to 0 inside wave 14. With two perks the same board stood at wave 15 with a full gate. The outcome is all or nothing.

T6 (new): no cliffs. For a bot that keeps up, no single wave before the last ten of its run takes more than about 25 gate strength; the idle board's fall from first leak to gate 0 takes at least 3 to 4 waves; report the largest single-wave loss and the number of waves with a loss between 1 and 10. Suggested means: a real spread of speed and toughness inside each wave; spawning in packs that saturate a cluster; bots that build a second line where leaks get through; holding spawns at the live cap instead of switching slows off; one budget curve per wave fitted band by band to the mixed bot, numbers first and health per enemy after, without jumps.

### Fourth measurement, fifth published build, ruling on Rallies (2026-12-06)

State published as the fifth build (501 tests pass): a spread inside each wave (`ENEMY_SPREAD`: health x0.7 to 1.3, speed x0.8 to 1.2, 8% elites with x3 health); enemies arrive in packs of 3 to 10 by kind (`PACK`); health per ten-wave band (`HP_BANDS`: x5.3 6.4 6.6 8.8 9.4 8 4.7 2.2 1.3, then x1 from wave 100) replacing the hump; bots build a second line near the exit for three waves after the gate loses strength; `fight.ts` reports the largest single-wave loss, waves losing 1 to 10, and waves from first leak to fall. Table (6 seeds, no permanent upgrades): idle4 falls at 12 to 13 over 4 to 5 waves; no-advance at 23 to 33; mixed at 60 to 97 (median 92) with almost no loss before wave 78, largest single-wave loss before its last ten waves at most 30; tall at 37 to 74; wide at 24 to 60. T1 and T6 met; T2's drip and T5 not: mixed's mid-game surplus is huge (it builds seven Rallies; leaving the Rally out costs 19 to 28 waves), and extra health in waves 21 to 70 leaves mixed unchanged while killing tall and wide.

Lead's rulings in reply: (1) RALLIES DO NOT STACK: a tower takes only its strongest damage boost and its strongest rate boost from Rallies (abilities that are explicitly about several Rallies keep their rule); target about 6 to 12 marginal waves for the Rally; (2) then T5 and T2 for all three bots, and an explanation of what decides the short runs of tall and wide; (3) age bosses killed about 4 in 5 by a board that keeps up, and the share of gate loss from bosses towards half; (4) then the rest of the brief on this curve and the final report.

## The brief (lead's rulings and targets for the third pass)

State: all seven family agents have made the module changes the second pass asked for; the full suite was 496 pass, 0 fail when the last of them finished. So the committed game is now what your second-pass tables assumed, plus what the family agents changed beyond that (read their notes below: several change measurements). This pass works on the committed game, not a scratch copy.

Principles, in order:
1. The measure that counts is marginal waves (and leaks and kills), not damage share. Damage that lands on enemies that leak anyway is worth nothing.
2. Every family must be worth building: leaving a family out must cost a run at least about 3 waves, with no permanent upgrades and with all of them (Treasury at least about 2). Today: Marksman -4.7 / -11.6, Storm -0.6 / 0.5, Shooter -1.5 without upgrades, Treasury -3.4 with upgrades. These four are the work.
3. A tower's hit must matter against enemies of the world age in which the tower is bought: a newly built tower of a late family, with five upgrades, must kill ordinary enemies of its unlock age in a few hits or visibly help others kill them. The Storm agent measured that from about wave 70 a tier-less Storm kills nothing at all. Fix Storm at its base (damage per hit against chain length, or what a chained hit leaves behind), not through permanent upgrades.
4. A pick must never be worth nothing and must never make the tower worse in the situation its path is made for. Known offenders: Thunderclap (fire rate x0.33 for damage x2 kills half as many as a tier-less Storm at wave 40), Static (hits x6.5 at x0.3 damage, eaten by armour), three Rally Banner tiers on a champion that is already at the x10 cap (Mentor, Hold the Line, Ascend: raise the cap for the champion alone or change what they give at the cap), Acid Bath before its new effect, Shatter and Momentum (you measured "nothing measurable").
5. A full path is worth about 5 to 8 times a tier-less tower in the situation it is made for and at least about 3 times in general play. Above: Hailstorm x9.2 (Shooter agent: Firestorm `windup_max` 1.6 to 1.2), Painter x8.9 to x11 (Afterglow `burn_share`). Below: Plague Carrier x2, Executioner x1.3 outside boss waves (x91 on bosses), Storm Thunder and Static.
6. Pacing: each of the first twelve runs gets further than the one before in the median; today runs 4 to 9 sit on a Modern plateau (132, 132, 142, 132, 143, 141). Modern at about run 3 to 4 and Future at about run 8 to 10 stay.

Data and card fixes collected below (all yours, in abilities.json, as template values): Firestorm's line ("triple speed" is now x2.6; when you fix it, change the Shooter test for it from `test.failing` back to a plain test: this one-word edit in tests/abilities_shooter.test.ts is allowed); Shatter's rule text (cap); Acid Bath's new number `plague.corrosion.1.numbers.exposed` = 0.15 with its card line and rule; Heartseeker, Kill Shot and Afterglow card text (caps); the Rally lines as proposed; Storm's typed "no falloff".

The Marksman agent is changing Line Up to prefer lines through the leaders right now; I will tell you when that is in. Start with the other families and the data fixes, and measure the Marksman after that message.

Boundaries as before: your files only (game, config, data, framework files, abilities.json and generator, scripts, non-family tests); behaviour changes inside a family module go into your report as exact requests; the UI agent is finishing a long round in src/ui (run save hookup included). The lead may build and publish a playable version while you work, so keep the tree green: do not leave `bun test`, typecheck or build broken between your steps for longer than a few minutes.

Finish: `bun test` with 0 failures, typecheck, build; append "Third pass" to SIM_REPORT.md with the marginal-waves table before and after, the pacing table, the path table, every data change, and what is measured against what is reasoned; hand the same report back.

## From the family agents

### Snare
- Shatter's burst is capped as specified (`min(maxHp x share, PCT_HIT_MUL x ownHit)`); tests cover the cap; no other Snare effect scales with enemy health.
- Data fix needed: the Shatter tier's `rule` text still says "bursts for 10% of its max health" with no cap. Suggested: "...one that dies frozen bursts for 10% of its max health, at most 3x this Snare's own hit, to enemies within 0.9 tiles...", with template values if `rule` supports them.

### Shooter
- The module needed no change for the retuned numbers; Focus Fire's bonus is now clamped to exactly its cap.
- ONE FALSE CARD: Firestorm's player line says "At full spin it fires at triple speed"; full spin is now x(1 + `windup_max`) = x2.6. The line must read its speed from the data (for example `{{1+windup_max}}x as fast`). The Shooter test for it is marked `test.failing` so the suite stays green while the line is wrong: once the line is fixed in `abilities.json`, that test turns red and must be changed back to a plain test (tell the Shooter agent or do it as part of the data fix if it is a one-word change in the test).
- Hailstorm's full path at x9.2 (target 5 to 8): on a single target it multiplies Spray's rate x2, Wind-Up/Firestorm spin x2.6, Focus Fire's damage x2.6, plus Shred and burn. Suggested: Firestorm's `windup_max` 1.6 to 1.2 (full spin x2.2), which should bring the path to about 7.8; if not enough, `burn_share` 0.4 to 0.3.

### Treasury
- Siege Crew: the target takes the full shot; the other enemies in the blast split `per x blast_share` (0.6, from the data) with no crowd falloff; extra hits stop at the hit cap. The volley target buffer is sized from the data (12 shots fit). Volley tracers cycle through the core's 9 tracer slots.
- No change was needed for the new peg (the module reads `ctx.hpPerGold` when a volley fires), the panel's payout split, or the cards: all Treasury cards are true.

### Plague
- Wither is capped per tick at `PCT_HIT_MUL x ownHit(t)` (scaled to the 0.25 s tick); no other Plague effect does percent-of-health damage.
- Acid Bath now also applies the shared Exposed status (+15%, total cap +50%) while an enemy is poisoned by an Acid Bath tower. DATA NEEDED: `plague.corrosion.1` -> `numbers.exposed` = 0.15 (the module uses 0.15 as a default until it exists). Card line (80 characters): "Poisoned enemies lose all armour, take 15% more damage; shields stop recharging." Card numbers: "Poisoned: armour 0, +15% damage taken". Rule text: add "...and Exposed +15% (shared status)". Use template values.
- All Plague cards are true, including the fixed Pandemic card.
- What a full path is worth against a tier-less Future Plague alone in real waves (3 seeds): at wave 60 / wave 120: Carrier 4-0-0 x1.1 / x2.1; Flood 0-4-0 x4.2 / x3.9; Corrosion 0-0-4 x1.0 / x6.5; The Fog 2-0-2 x1.0 / x6.4; mixed 1-1-2 x1.1 / x7.4. Wave 60 understates the paths (a tier-less Future Plague already kills nearly everything that reaches it). The Carrier path is clearly the weakest (x2): Pandemic chains drift up the lane out of range; a larger jump range or more carriers would help more than extra time per jump.

### Storm
- The two `falloff` numbers are now read (share of damage lost per jump; the smallest among owned tiers wins; 0 today means no falloff, as before). The card "No falloff; up to ..." and Thunderclap's "no falloff" are still typed text: if either number becomes non-zero the lines must change.
- All 9 cards are true; Fork's card now uses `min(hit_cap, 1 + t_split x chain)`.
- What a full path is worth against a tier-less Storm with the same upgrades (Storm on the entrance-weighted best tile, a Future Shooter beside it, real waves topped up to 200 enemies, 40 s, 3 seeds):
  - Damage: wave 132: Fork x8.3, Thunder x3.3, Static x1.7; wave 70: x8.3, x3.4, x1.8; wave 40: x3.4, x0.55, x2.3.
  - Kills at wave 70 (tier-less: 0): Fork 499, Thunder 36, Static 0. Leaks at wave 70 (tier-less: 1,227): Fork 1,032, Thunder 1,194, Static 1,229.
  - Kills at wave 40 (tier-less: 2,640): Fork 8,910, Thunder 1,485, Static 6,506. Leaks at wave 40 (tier-less: 0): Fork 0, Thunder 177, Static 0.
- WHY STORM ADDS NO WAVES: from wave 70 up a tier-less Storm kills nothing at all; its damage is spread over the chain as small slices of each enemy's health and changes almost no outcome. Damage share flatters it: much of it goes to enemies that leak anyway. Permanent upgrades raise damage per hit enough that some chained enemies die, which is why it measures 0.37 times par without upgrades and 2.04 with.
- Thunder is now a loss against swarms: fire rate x0.33 with damage only x2 kills about half as many as a tier-less Storm at wave 40 and lets 177 leak where the tier-less one lets none. Thunderclap would need about x3 to break even on a single target. Static multiplies hits x6.5 but damage per hit is x0.3, mostly eaten by armour: Arc Welder's x0.3 loses too much on late enemies.
- The measuring script: /tmp/claude-0/s/158573741181/scratchpad/storm_worth.ts (not in the repository).

### Rally
- The panel's live multiplier (`familyView(R).liveMul`) now reports what gets through the x10 cap (a Future Kingmaker with a boss near shows x1, not x2). New card variables from the family's card-variables hook: `champ_boost` (Champion boost after the cap, at most +900%), `crescendo_boost`, `ascend_mul` (the part of Ascend's x2 left under the cap), `boost_cap` (10).
- True cards: Volley Call, Shock Ring, Rout, Grand Volley, Spotter, Broadcast, Lookout, Relay, Combined Arms, Call to Arms. Cards that can promise more than the cap delivers: Champion (with Power upgrades it passes +900%), Crescendo, and Mentor "x3.5", Ascend "x2", Hold the Line "x2" on a champion that is already capped.
- Wording proposed for `abilities.json` (each fits 80 characters):
  - `rally.banner.1`: `Champion: +{buffDmg%}% -> +{champ_boost%}%`
  - `rally.drums.3`: `Boost +{buffDmg%}% -> up to +{crescendo_boost%}%`
  - `rally.banner.2`: `Stone tower next to Future Rally: x{1+5*t_per_age_gap} (damage at most x{boost_cap})`
  - `rally.banner.4`: `Boss near: boost x{t_boost_mul} (damage at most x{boost_cap})`
  - `rally.banner.5`: `Champion damage x{t_power_mul} (all boosts at most x{boost_cap})` (or `Champion damage x{ascend_mul}`)
- Lead's worry for the pass: with the cap, three Banner tiers (Mentor, Hold the Line, Ascend) can add little or nothing on a capped champion. A pick must never be worth nothing: either raise the cap for the champion only, or change what those tiers give once the cap is reached (for example fire rate, range or a second champion).

### Marksman
- Both requested changes are in: Heartseeker and Kill Shot take `min(share x maxHp, PCT_HIT_MUL x ownHit(t))` (its own helper also divides out Exposed and received boosts); every beam hit carries `F_AREA` and the hit-cap break in the beam loop is gone (Catalyst bursts, percent hits and the Kill Shot hit still count toward the 48).
- Three more fixes it found while measuring: Sweep counts crowd falloff over the whole fan (splitting the shot had dodged it); Afterglow scars get crowd falloff past 8 enemies; Sweep plus Afterglow lays one set of scars per shot.
- Card text that no longer says everything (data): Heartseeker "+2% of target's max health" and Kill Shot "+ 6%" are limited to 3 times the tower's own hit; Afterglow "Scar burns X/s" holds for up to 8 enemies per scar.
- What a full path is worth (Future Marksman on (4,4), 60 s of real waves, 3 seeds): Lance 5 in a swarm at wave 100: x5.9; Executioner 5 on age-boss waves: x1.3 of all damage but x91 of damage to bosses; in a swarm x1.6; Painter 5: x8.9 alone, x9.1 own damage and x11 board gain with four other towers. Tier by tier: Painter 1.03, 1.58, 3.73, 4.72, 8.86 (Afterglow is the big step); Executioner on bosses 1.16, 18.6, 18.8, 29, 91 (Kill Shot dominates).
- Its suggestions: Kill Shot `damage_mul` around 2, or let normal shots continue while it charges (the Executioner is too strong on bosses and weak everywhere else); trim Afterglow's `burn_share` (0.3).
- On the leaks: the core's tier-less beam and Lance builds spend most of their damage on the dense middle of a wave; "First" only picks which line, and the line passes through the pack. The family agent is now changing Line Up so that it weights enemies by how far along the lane they are (and by low health), preferring lines through the leaders (approved by the lead). A tier-less Marksman cannot reach the last third of the lane unless it stands there; Long Watch towers already aim at the furthest-along enemy on the whole map.

### Marksman, after the Line Up change (sent to the balance agent)
- Line Up now picks, from 8 candidates, the line on which it would really deal the most damage (hits per lane crossing scaled by crowd falloff), weighted by targeting mode (First: leaders x0.75 to x1.25 along the lane; Strong: health left, capped x10; Last: reverse of First; bosses count `boss_weight` times). A near-death bonus measured worse and was dropped.
- Leaks at wave 100 (8 other towers plus 2 Marksmen or none; 8 seeds; leaked / kills): no Marksmen 84.5 / 1560; tier-less 89.3 / 1566; Lance 5 75.9 / 1565; Lance 4 + Executioner 1 90.9 / 1559; bot plan 1-1-0-1-0 94.4 / 1526; Executioner 5 109.3 / 1519; Painter 5 0.5 / 1821. At wave 60 every Marksman build leaks less than none (tier-less 156 against 208).
- Rulings: Kill Shot no longer pauses normal shots (the Marksman agent is changing it; lower `damage_mul` to fit); Painter 5 is far above target and needs trimming; the bots' Marksman plan must change; the core's tier-less beam should pick the best of 2 or 3 candidate lines by falloff-scaled hits.
- Card: Line Up line "Aims along the line where it deals the most (leaders first)"; number "Picks the best of 8 lines".

### Marksman, final (sent to the balance agent)
- Kill Shot no longer pauses normal shots. Wording now true: line "With a boss in range, every 3 s it also hits it for 6x + 6% health."; no trade-off; rule "While a boss is in range it charges for 3 s on top of its normal shots, then fires a Kill Shot at the boss: x6 damage, guaranteed crit, +6% of the boss's max health (at most 3x its own hit), Shove 0.4 (budget). Then it repeats." Heartseeker's rule adds "(at most 3x its own hit)".
- Executioner 5 against no Marksmen (leaks): from wave 100 without bosses 109.3 against 84.5; from wave 108 with the wave-110 bosses 314.8 against 338.5 (the old pause measured the same, 314.3). Without bosses the cause is the earlier tiers: Heavy Draw halves the fire rate and Heartseeker turns the beam toward big enemies instead of the leaders. Suggested: Heavy Draw's `rate_mul`, or limit Heartseeker's override to bosses.


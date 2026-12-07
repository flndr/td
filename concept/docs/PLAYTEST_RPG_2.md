# Playtest: the tower RPG, build 2 (the owner's phone build, `gp2`)

Independent second playtest, 2026-12-07. A copy of `gp2` served locally (Bun, port 8962), played in headless
Chromium as a phone: 390 x 590 CSS px (plus 360 x 520 and 375 x 550), DPR 3, touch. Every action was a touch at a
point read off the screen (screenshots, visible button text). No debug handle exists and none was used. Played
first, then read `PLAYTEST_RPG_1.md`, then the design documents; source only to explain two faults.
Pictures: `/tmp/claude-0/s/158573741181/scratchpad/rpg-playtest2/shots/` (file names below).
Sound could not be heard (headless): it starts without errors, the switch flips and persists over a reload.

## Verdict

1. The wall is gone and then some: the long run walked to wave 112 (33:33 game time, about 56 real minutes) with the gate at 100 of 100 from the first wave to the last. Three towers alone reached wave 61 untouched. It is never dangerous unless you spam "Call now".
2. From about wave 30 everything dies at the spawn mouth; the lower two thirds of the board idle and each wave ends in a 20 to 25 s wait. Levels cap at 40 around wave 95, after which nothing grows. It runs on rails long before wave 100.
3. The power fantasy now works in looks and numbers: towers grow, keystones change the silhouette (Autocannon twin barrels, Swarm double pods, Siege long barrel), Arc hardware is purple and visible; a Gunner goes from 504 to 27,200 DPS. Art at DPR 3 is crisp.
4. The game's one-tap "Next in …" suggestion never steers to a keystone and spreads points over branches: towers following it sat at Lv 24 to 33 "Not specialized", missing a x5 DPS jump. Keystones are badly unequal (Gunner x5 to x6, Railgun +53%, hybrids shown as -15%).
5. Interface faults of build 1 are mostly fixed (no self-opening sheet, Train visible, one tower screen, names in trees). New visible fault: the flat placeholder board and towers flash for 1 to 5 s on Play and on Continue.

## What changed against the first playtest (its ten findings)

| # | Finding in build 1 | Now | Evidence |
|---|---|---|---|
| 1 | Wall at wave 18 to 22, run over in 4 minutes | **Fixed, overcorrected.** Long run wave 112 at 100 lives; tall run (3 towers) wave 61 at 100; careless run (2 towers, points late, no training) fell at wave 20 after 6:05. The gate also heals 2 per wave (seen 94 back to 100). | `s2L_w98_board.png`, `s2L_w112_board.png`, `s4_tall_w61.png`, `s3_end.png` |
| 2 | Quick-buy sheet opens by itself over the tray | **Fixed.** A banner "Gunner has 1 point · Tap to choose a skill · the fight waits" sits above the tray; the quick sheet opens only on tap and says "FIGHT PAUSED". No accidental buy in any session. | `s2_00.png`, `s1_12_quickspend.png` |
| 3 | Train hidden off-screen | **Mostly fixed.** "Train to Lv 2 · 41 · +1★" is the second button, always visible. "Train max", "Move" and "Sell" still need a sideways swipe; at 360 px 2.5 buttons show. | `s1_06_point_sheet.png`, `s8_360_sheet.png` |
| 4 | Specialization does not look like a monster | **Fixed for the primary.** Towers grow with level; keystones change the silhouette; Arc secondary adds purple coils and barrel rings. Not fixed: other secondaries (Railgun + Cannon) add nothing visible; no keystone celebration noticed. | `s2_20_autocannon_board_hi.png`, `s2L_w54_G1_hi.png`, `s2L_w98_board_hi.png` |
| 5 | Numbers mislead | **Partly fixed.** New "CONDITIONAL: NOT GUARANTEED" block (hits per stun, armour), "range 14 · 3.5 tiles", "+30% of the base value: +21% on this tower". Still: text and table disagree (Hypervelocity "fire rate +130%, range +25%" vs table +89%, +20%); secondary nodes bought blind (Static Build-Up: every row "—"); hybrid keystone Thunderstorm shows only "DPS -15%"; Chain Lightning lowers shown DPS (919 to 733). | `s2L_R1_hyper.png`, `s5b_static_buildup.png`, `s5d_thunderstorm.png` |
| 6 | Board hard to read in big waves | **Partly fixed.** Enemies larger and red on a dark board, boss and champion bars with names at the top, toasts at the top. Still: damage-number soup over towers, crowds a red blob, the "N points" pill covers numbers, gate half hidden under the tray. | `s2_21_boss30.png`, `s5d_thunderstorm_board_hi.png`, `q_corner_props_hi.png` |
| 7 | No sound, nothing carries over | **Partly fixed.** Sound exists with a working switch; end screen says "New best!". Title shows no best wave (only "Continue · wave 112 starts again"). | `s3_end.png`, `s7_reopen_title_3s.png`, `s1_sound_toggle.png` |
| 8 | Three stacked screens, stale states | **Fixed.** One tower screen with tabs Tower / Gunner / Add / Synergy, one X back to the board; headers update ("Gunner · Autocannon · + Arc", "Secondary: Arc tree"). No stale ghost seen. Small leftover: a node sheet covers the tabs; tapping the selected tower again closes its panel. | `s2_06_cannon_tree.png`, `s5_after_unlock.png` |
| 9 | Trees: no names, controls over nodes | **Mostly fixed.** Names under every node, zoom controls in a strip below, opens on the whole tree with keystones visible. Names are cut ("Twin F…", "Armour…", "Extended Ba…"; at 360 px "Fire R…", "Ricoc…"), "Thunders / torm" breaks mid-word. | `s1_07_tree.png`, `s8_360_tree.png`, `s5b_synergy_tree.png` |
| 10 | First minute unclear | **Mostly fixed.** Choosing a weapon lights the free pads and proposes a pad with range ring; a one-line description appears; "Each tower costs 25% more, whatever the weapon"; whole-number gate; title tower row is all rendered. Still no comparison of the six weapons before buying. | `s1_02_gunner_selected.png`, `s1_05_wave1.png` |

## New findings, worst first

### 1. After wave 30 it is a walk on rails
- Seen: long run, 8 then 12 towers, sensible spending, training with spare gold. Gate 100 at every check from wave 1 to 112. From wave ~29 enemies die in the top lane row; the bottom half of the board never fires. Each wave lasts seconds, then "next in 25s" with nothing to do but call. Tower levels reach the cap 40 around wave 95; gold then piles up (3,000 to 4,000). With three tall towers: wave 61, gate 100. The only lost life in normal play was in the first 5 waves.
- Where: whole run after wave 30.
- Pictures: `s2_17_w29.png`, `s2L_w29_C1_sheet.png`, `s2L_w98_board.png`, `s2L_w112_board.png`, `s4_tall_w61.png`.
- Change: let waves grow faster than towers after ~40 (or speed up waves, shorten the gap when the lane is empty: auto-call), so a strong build is pushed down the board and the gate is in play. Raise or soften the level cap (or post-cap growth). Drop gate regeneration, or make it a node. Bots reaching wave 130 says nothing about fun: they never measure "lowest gate per 10 waves" or "share of board that fires" — measure those.

### 2. The only real danger is "Call now", and it kills without warning
- Seen: in the first long attempt I let the auto-call run at wave 37 with towers unspecialized (following the suggestion). Waves stacked; the gate went 100 to 49 to 11 to 7 to 0 inside about one real minute (waves 37 to 43). "Call now · +0 gold" stayed tappable while three waves were on the lane. I tapped a weapon card at the end and it hit the hidden end screen's button: a new run started and I never saw the end screen.
- Pictures: `s2_23_state.png`, `s2_24_pause.png` (gate 11, 29 points unspent), `s2_26_crisis.png`, `s2_27_emergency_build.png` (fresh wave 1 after the hidden end).
- Change: grey out "Call now" while the previous called wave is still more than half alive, or show "2 waves on the lane". Do not let the end screen appear under a touch in progress; ignore taps for 600 ms when it appears.

### 3. The suggestion button never leads to a keystone and spreads points
- Seen: the quick "Next in …" button is the one-tap way to spend. It never offers a keystone (by design, `src/rpg/game/suggest.ts`: "never … a node of an exclusive group"), and when the current path's next node costs ★2 it offers a ★1 node in another path. Results: Missile Lv 24 "Not specialized" with Swarm 11 / Warhead 10 / Guidance 2; Cannon Lv 33 with Heavy Shells 15 / Siege 11 / Cluster 3 and no keystone; Arc Chaining 6 / Voltage 5 (keystone needs 7 in one path). The keystone is the biggest power step in the game (Gunner x5 to x6), and nothing on the board says "save 5 points". The "keystones from level 12" rule meets reality at Lv 15 to 19 (7 points in one path plus 5).
- Pictures: `s2_22_missile_tree_lv24.png`, `s2L_C1_tree_w106.png`, `s2L_tree_A1.png`, `s2_10_sniper_detail.png`.
- Change: let the suggestion follow one path to its keystone and show "Save for Sniper: 3 of 5 ★" on the button when it is the next step. Show a keystone line on the tower panel ("Autocannon in 2 levels").

### 4. Keystones are wildly unequal; hybrid keystones look like traps
- Seen (sheet numbers at the moment of buying): Sniper DPS +516%, Autocannon +505%, Gatling x5.6 (1.5k to 8.5k), Siege Cannon x4.9 (786 to 3,853), Focused Laser +150%, Hypervelocity +53%, Heavy Artillery about +40% (639 to 904), Chain Lightning -20%, Thunderstorm (Gunner + Arc hybrid) -15%. The hybrid Gunner at Lv 24 had 1,050 DPS next to a Gatling Gunner at 13.5k; on the board its lightning is buried under damage numbers. A player choosing on numbers never takes a hybrid keystone — against pillar 4 "specialists stay competitive" in the other direction.
- Pictures: `s2_10_sniper_detail.png`, `s2L_R1_hyper.png`, `s2L_B1_focused.png`, `s5d_thunderstorm.png`, `s5d_thunderstorm_board_hi.png`.
- Change: bring keystones within about x2 of each other in total (not only direct) DPS, and show the estimated conditional part (chains, discharges, areas) as its own line so a hybrid can show what it gains.

### 5. Experience by kills starves the back towers
- Seen: Cannon placed at wave 1 in the lower half stayed Lv 4 from wave 5 to wave 30 while front towers were Lv 15 to 28; Arc Lv 6 at wave 45. Meanwhile a Gunner built at wave 75 was Lv 32 within minutes ("32 points to spend"), by catch-up. So placement order, not play, decides who grows; and the catch-up dumps 30 points at once on a new tower.
- Pictures: `s2L_w29_C1_sheet.png`, `s2L_G3_sheet.png`.
- Change: share more of the wave's experience with towers in range of the lane even without kills, or show "Lv 4 · gets little XP here" so the player can move or train it.

### 6. Placeholder art flashes on Play and Continue
- Seen: on Continue the board was drawn flat for about 2 to 5 s: no pads, flat vector towers with plain barrels, then the real art popped in. Same on a first Play at 360 x 520 (flat lane, weapon cards without icons). The title shows bare turret bases for a moment. Two looks side by side, against "game quality must be better".
- Pictures: `s7_continued.png` against `s7_continued_5s.png`; `s8_360_board.png` against `s8_360_t1.png`; `s7_reopen_title.png` against `s7_reopen_title_3s.png`.
- Change: hold a short loading veil until board, tower and enemy sheets are decoded; never draw the fallback art in the owner's build.

### 7. Game over gives no advice
- Seen: careless run ends at wave 20 with 1,325 gold and 7 points unspent and both towers "Not specialized". The end screen lists towers and damage, says "New best!", but not "you had 1,325 gold and 7 points unspent" or "a keystone would have been x5". The slope was visible (gate 69 at wave 11, 45 at 16, 13 at 18), but the HUD never says why or what to do; the gold-coloured tray prices are the only hint.
- Pictures: `s3_end.png`, `C_w16.png`.
- Change: one line on the end screen: the biggest unused lever (unspent gold, unspent points, a keystone within reach). In play, a gentle "1,048 gold: build or train" pill when gold sits unused while the gate drops.

### 8. Frame time grows ten-fold late in a run (headless)
- Seen: headless Chromium (software rendering at DPR 3): 60 fps (16.7 ms) on an empty board and at wave 3; median 117 ms (p95 167) at wave 54 with 8 towers; median 183 ms (p95 233) at wave 98 with 12 towers. This machine cannot stand in for an iPhone GPU, but the trend says the late swarm (300+ enemies, beams, numbers) costs a lot per frame. A "Graphics High / Low" setting exists.
- Change: profile wave 90+ on the owner's phone; merge damage numbers, cap particles, batch enemy drawing.

### 9. Numbers that still mislead, and words
- Hypervelocity: text "fire rate +130%, range +25%, damage per shot -30%", table +89%, +20%, -19% (`s2L_R1_hyper.png`).
- Long Barrel: "Range +24%" as the next-rank text, +6.9% in the table (total vs step, not said) (`s6_s5.png`).
- Static Build-Up, Rapid Charge, Thunderstorm: no row for charge or discharge damage (`s5b_static_buildup.png`, `s5c_rapid_charge.png`).
- Mass Driver: "gains 15%% damage" (double percent sign).
- Pairing card heading "AT ONCE, WITH THE GATEWAY" (still jargon; build 1 noted it) (`s5_preview_arc_scrolled.png`).
- Quick sheet buttons "Buy 1 · 1 ★" and "Buy all 2 · 4 ★" (count and cost run together).
- "Costs 2 points (you have 0)" appears twice in the pairing page text.

### 10. Board readability with many towers and effects
- Seen: with 12 towers at 1.3 size the board still reads well (towers distinct, level badges clear). The problem is effects: at the spawn mouth the crowd is a red blob; stacked damage numbers (13K, 14K, 2601 …) sit on top of the towers that make them; the gold "N points" pill covers numbers at the top right; the gate itself is mostly hidden under the tray (only the cyan eye shows).
- Pictures: `s5d_thunderstorm_board_hi.png`, `s2L_w98_board_hi.png`, `s6_siege_board_hi.png`, `q_corner_props_hi.png`.
- Change: merge numbers per tower per 0.5 s and float them above the enemy, not over towers; show the gate fully (move it up a row).

### 11. Smaller faults
- Continue restarts the wave from its start (the title says so: "wave 112 starts again"): a tower lost a level (38 to 37) and gold went 4,071 to 3,985; speed resets to 2x.
- At 360 x 520 the tree is cramped: the right column's cost and rank pills touch the screen edge, labels are cut more; the tower panel shows "DPS 504 · 48 dmg · 10/s" without range (`s8_360_tree.png`, `s8_360_sheet.png`). No DOM text under 11 px found and every HTML button measured was at least 44 px high; tree nodes themselves are about 26 px circles with larger hit areas.
- Training cost moves with the XP bar (51 gold when the bar is nearly full, 328 for the next level right after): correct, but surprising; nothing says "buys the missing XP".
- "Thunders / torm" breaks mid-word; Synergy tree has a large empty middle (`s5b_synergy_tree.png`).
- Speed starts at 2x; the button shows the current speed (2x, 3x, 1x) — fine, but a first-time player may read "2x" as "tap for 2x".
- The pause panel shows game time ("Wave 112 · 33:33 played"): good.

## What is good and must not be lost
- Picture quality at DPR 3: towers, board, enemies and effects are crisp; no pixelation, stretch or blur found in any device-resolution crop (`s2L_w98_board_hi.png`, `s2_20_autocannon_board_hi.png`).
- Towers that visibly grow and change with keystones; Arc secondary hardware with purple light (`s2L_w54_G1_hi.png`).
- No self-opening sheets; the "has 1 point · the fight waits" banner; quick sheet with before/after and "FIGHT PAUSED".
- The node sheet: effect, before/after table, conditional block, "What is missing: Needs 7 points in Mass (you have 0)", trade-off text, points before and after.
- The pairing page and synergy "Compare" view: concrete text, the tower drawn with the secondary hardware, requirements listed line by line.
- Pad highlighting with a proposed pad and range ring; "each tower costs 25% more" said once.
- Fast start: first tower about 20 s after Play, first kills within 30 s, first level by fighting at 54 s.
- Boss and champion bars with names; next-wave line; end screen with per-tower record.
- Sound toggle that persists; no console errors in any session (only the browser's AudioContext-before-gesture warning).

## Diary

Times are real seconds from Play unless marked as game time.

### Session 1: first-time player (390 x 590)
- 0:00 Title "Age of Defense / TOWER RPG": six rendered turrets, Play, Sound on, Settings (`s1_00_title.png`).
- 0:03 Play. Dark metal board, winding lane, "You have 250 gold. Tap a weapon: the free pads light up." Six weapon cards at 100 (`s1_01_afterplay.png`).
- 0:10 Gunner: pads light up, one pad proposed with range ring, one-line description ("A versatile ballistic tower with high sustained damage") (`s1_02_gunner_selected.png`). Nothing says how the six differ.
- 0:17 Tapped a pad between two lane rows; 0:23 Place. "Next tower: 125 gold. Each tower costs 25% more." The placement stays armed with a new proposal (Done closes it).
- ~0:30 First kills (numbers on the board), wave 1 already marching while the HUD says "Wave 2 next in 6s" (the counter is for the next wave).
- 0:34 Tower panel: "1 point", "Train to Lv 2 · 41 · +1★", Target; the rest of the row is off-screen (`s1_06_point_sheet.png`).
- 0:40 "1 point" opens the full tree (paused). Names under nodes, several cut (`s1_07_tree.png`). 0:47 Fire Rate sheet: clear before/after (`s1_08_node_detail.png`). 0:53 first point spent.
- 0:54 "Gunner reached level 2 by fighting: +1 point" (`s1_10_back_board.png`).
- 0:59 Cannon placed; wave 4 by 1:15, gate 100. Nothing I tapped did nothing; the one surprise was the auto-proposed pad after placing (risk of a second tower by habit — it never happened).

### Session 2: long run (Gunner Autocannon + Arc, Gatling, Swarm, Heavy Artillery, Hypervelocity, Focused Laser, Arc, Siege; later 4 more)
- First attempt (abandoned by my own fault): followed the "Next in" button; towers Lv 14 to 24 "Not specialized" at wave 37; I let waves be called automatically; gate 100 to 0 between waves 37 and 43 (10:23 game time). End screen hidden under my tap (`s2_23_state.png`, `s2_24_pause.png`).
- Real run, 3x from the start. 2:00 wave 9, 4 towers. 5:00 wave 19; first keystone (Autocannon) at wave 18, Lv 15: twin barrels on the board.
- 8:20 wave 29: everything dies at the top; Cannon in the lower half Lv 4 (`s2L_w29_C1_sheet.png`). Boss "HARVESTER 143k" at wave 30 died in the first lane row (`s2_21_boss30.png`).
- 12:20 wave 39: Railgun Lv 20 had Velocity 11, I bought Hypervelocity (+53%) by hand. Swarm and Heavy Artillery keystones at waves 24 and 26.
- 16:40 wave 45, gate 100. Gatling at wave 43. 21:00 wave 54, Arc secondary on the Autocannon: purple coils (`s2L_w54_G1_hi.png`). Frame median 117 ms.
- 26:00 wave 63, gate 100: Beam, Cannon, Arc still unspecialized because the suggestion spread their points; fixed by hand (Focused Laser, Chain Lightning).
- 30:00 to 36:00 waves 65 to 82 with "Call now" whenever the gate was full: gate 100 throughout. Built four more towers at 596 to 1,164 gold; they reached Lv 30+ within minutes.
- 45:00 wave 98: 12 towers, levels 40 (cap), 3,200 gold idle, enemies die at the spawn (`s2L_w98_board_hi.png`). Frame median 183 ms.
- 56:00 wave 112, gate 100, "33:33 played". Best tower Gunner Autocannon + Arc, Lv 38, DPS 27.2k (Lv 1: 504). Exciting: first keystone, the boss bar at wave 30, the Arc hardware. Boring: everything after wave 40. Hard: never.

### Session 3: careless run (2 towers, points late, no training)
- Gunner + Cannon at wave 1, nothing else. 2:30 wave 11, gate 69; spent points once. 5:30 wave 18, gate 13, gold 1,189 unused. 7:40 the gate fell at wave 20, 6:05 game time, 634 kills (`s3_end.png`). The slope was visible in the top bar for 9 waves; no hint about the unspent gold.

### Session 4: few tall towers (Gunner, Cannon, Missile; all gold into Train)
- Keystones at waves 16 (Heavy Artillery), 28 (Swarm), 34 (Sniper). Wave 49 at 17:50, wave 61 at 22:40 (with calls), gate 100 all the way (`s4_tall_w61.png`). A real plan, maybe the strongest per gold; a fourth tower would have cost only 195.

### Session 5: hybrid on purpose (Gunner + Arc to Thunderstorm)
- Pairing grid at Lv 9: "Conductive Ammunition", plain text, the tower drawn with purple coils, cost 2 (`s5_preview_arc_scrolled.png`). Unlocked: DPS unchanged (625), no row for charge (`s5_after_unlock.png`).
- Synergy "Compare" lists three exclusive keystones from Lv 20 with exact missing requirements (`s5_synergy_tab.png`). My first try at saving all points for it killed the run at wave 17 (I starved every tower): a self-inflicted lesson.
- Second try: other towers spent normally. G1 Lv 20 at wave 36 with 1,147 DPS (a Gatling neighbour 11k). Choice at Lv 20: Gatling (★5, available) or Thunderstorm — the one real "stop and think" moment of all sessions. Bought Thunderstorm at Lv 24: DPS 1,235 to 1,050, "-15%" in red (`s5d_thunderstorm.png`). On the board the lightning is hidden under damage numbers (`s5d_thunderstorm_board_hi.png`).

### Session 6: the specializations
- Seen on the board, with a distinct silhouette each: Autocannon (twin barrels), Gatling, Sniper (long barrel, gold beam), Heavy Artillery, Siege Cannon (long barrel), Swarm Launcher (double pods), Hypervelocity (rail with blue line), Focused Laser (orange beam), Chain Lightning (blue-white arcs). 9 of 18.
- Not reached: Cluster Cannon, Cruise Missile, Seeker Battery, Mass Driver, Multi-Rail, Sweeping Laser, Pulsed Laser, High Voltage, Tesla Network. Steering a tower into a middle or right path by touch costs about 15 levels and many taps each, and the suggestion pulls left; I stopped there. Best look and feel: Siege Cannon, Autocannon, Swarm. Weakest: Heavy Artillery (+40%, looks much like a plain Cannon).

### Session 7: leave and return
- Closed the page at wave 112 (gate 100, 4,071 gold). Title: "Continue · wave 112 starts again · 12 towers", "New run"; turret images pop in after a moment; no best wave (`s7_reopen_title.png`, `s7_reopen_title_3s.png`).
- Continue: flat placeholder board for several seconds (`s7_continued.png`), then the real one (`s7_continued_5s.png`). Wave 111 end state, 12 towers in place with specs, Autocannon + Arc kept; Lv 37 instead of 38, 3,985 gold, speed back to 2x.

### Session 8: small screens
- 360 x 520: title, board, tray fit; first frame of the board is the flat fallback (`s8_360_board.png`), real art within a second (`s8_360_t1.png`). Panel shows 2.5 action buttons; tree cramped and labels cut (`s8_360_tree.png`). No DOM text under 11 px; all HTML buttons at least 44 px high (tray cards 55 x 52).
- 375 x 550: same layout, nothing overlapping (`s8_375_board.png`).

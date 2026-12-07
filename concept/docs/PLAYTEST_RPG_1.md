# Playtest: the tower RPG, build 1 (the owner's phone build)

Independent playtest, 2026-12-07. Build: the static site the owner has on the phone (copy of `gp1`), served
locally, played in headless Chromium as a phone (390 x 590 CSS px, DPR 3, touch), only by taps at coordinates
read off screenshots. `window.__game` was used only to read numbers. Pictures:
`/tmp/claude-0/s/158573741181/scratchpad/rpg-playtest1/shots/` (file names below).

## Verdict

1. It looks like a real game: crisp art at DPR 3, strong attack effects (rail lines, beams, arcs), clear node sheets. Nothing pixelated on the board or the towers.
2. The power fantasy breaks at wave 18 to 22: every one of four runs ended there after about 4 minutes of game time, whatever the plan. Nobody gets "super strong" or kills "super many waves".
3. A tower does become big in numbers (Lv 19, 1M damage), but hardly on the board: same small sprite, small changes; the keystone of the long run looked like the same thin line.
4. Two interface faults cost real power: the buy sheet pops open over the weapon tray and swallows taps (I bought points by accident three times), and the main gold sink (Train) is hidden off-screen.
5. Trees are mostly honest, but key numbers mislead (a keystone shown as "-23% DPS"; secondary nodes have no number at all). No sound, no boss moment, no reason to play a second run.

## Findings, worst first

### 1. A wall at wave 18 to 22: the run is over in about 4 minutes
- Seen: four runs, four plans. Session 2a (3 Railguns, Mass Driver keystone at Lv 13): fell at wave 18, game clock 3:13. Session 2b (the same plan, trained with all gold): wave 21, clock 4:05. Session 4 (all six weapons, 7 towers): wave 22, clock 4:07. Session 3 (Beam + Arc, 2 towers): wave 14. In each run the gate held near 70 to 100 and then fell from about 75 to 0 in two or three waves (2a: 75.5 at wave 14, 10.8 at wave 18). Asked to play 15 minutes with one plan, I could not: both attempts together lasted about 9 real minutes at 3x.
- Where: the board, waves 15 to 22 (brutes, shields, a champion at 10 and 20).
- Pictures: `s2_23_paused.png` (end at wave 18 with 1,074 gold unspent), `s2b_07.png` (wave 21, Lv 19 Mass Driver with 1M damage, still lost), `s5_02_end.png` (wave 22 with 7 towers).
- Change: the owner wants to "kill super many waves". Tune so that a sensible player passes wave 30 to 50 in a first run and the death comes from greed, not from a fixed wall. Slow down how fast wave health grows past wave 15, or let tower power grow faster (XP, Train cost). "Few tall towers" (the design's own fantasy) died earliest; it must not be the weakest plan.

### 2. The quick-buy sheet opens by itself over the weapon tray and swallows taps
- Seen: placing a tower that already has a point opens a "Buy · 1 point" sheet at once, over the lower 40% of the screen, while the fight keeps running. Its Buy button covers the Cannon through Beam buttons. A tap meant for the next weapon buys a node instead: "Fire Rate: rank 1/3" and "Rapid Racks: rank 1/3" were bought by accident, and once a planned Cannon came out as a second Gunner. The sheet also blocks taps for 450 ms after it opens, so a quick "Done" does nothing. After a Buy it moves on to the next suggested node, so tapping Buy again keeps spending down the game's suggestion, not your plan (it offered Velocity nodes to a Railgun I was building for Mass).
- Where: board, right after placing any tower (sessions 1, 2, 3, 4, 6).
- Pictures: `s4_02_pre_arc.png` (sheet over the tray during play), `s1_05_wave3.png`, `s6_375_03_play.png`.
- Change: do not open a sheet by itself. Show the gold star pill (it is good) and let the player choose. If a prompt stays, make it small, above the tray, and never over a button the player was about to tap. Pause the fight while any sheet is open, as the full tree already does.

### 3. Gold has nowhere visible to go: Train is off-screen
- Seen: I ended run 2a with 1,074 gold unspent because I never found "Train". The tower panel's action row shows "N points", "Next in …", "Target" and a cut-off "Trai…" at the right edge. Train +1, Train max, Move and Sell appear only after a sideways swipe nobody is told about. Train turns gold into levels: it is the main power lever after the first few towers. Sell sits right next to Move with no confirmation.
- Where: tower panel (tap a tower), all sizes. At 360 px only 2.5 buttons show.
- Pictures: `s1_11_points_pill.png` (cut-off "Trai"), `s2b_02_panel_scrolled.png` (the hidden half).
- Change: put "Train" (with the level it buys) next to the points button, always visible; show gold-to-level in the bottom bar when gold piles up ("Train Railgun to Lv 12 · 199g"). Move Sell to the tower page, with a confirmation.

### 4. Specialization does not look like becoming a monster
- Seen: Railgun Mass Driver ("fires one enormous slug, damage x2.6") still fires a thin blue line much like Lv 1. The head gets bulkier but the whole tower is about 30 pt on the board, so the change is easy to miss. The level badge is a tiny hex number. The only "monster" signs are the damage numbers (2.6K, 3.1K) and the end-screen totals.
- Where: board, session 2 after the keystone.
- Pictures: `cmp_railgun_lv2_lv13md_lv14md.png` (Lv 2 against Lv 13 and 14 Mass Driver, cropped at device resolution), `s2_18_massdriver_board_1.png`.
- Change: a keystone must change the attack on the board at a glance: a thick, slow slug with a shock trail for Mass Driver, three parallel lines for Multi-Rail. Make towers grow with level (scale 1.0 at Lv 1 to 1.3 at Lv 20, a glow ring at keystone). Celebrate the keystone with a short board effect.

### 5. Key numbers on the sheets mislead
- Multi-Rail keystone sheet: DPS 458 to 353, "▼ -23%" in red. It fires 3 lines, but the table counts one. A player is told the keystone makes the tower weaker. Its text says "side lines deal the side line share of damage", which explains nothing. (`s2_05_keystone_sheet.png`)
- Heavy Calibre: "Damage +12%", table shows +9.7% (60 to 65); at 360 px "+12%" against +11%. Two numbers for one node. (`s1_13_node_sheet.png`, `s6_360_05_sheet.png`)
- Secondary nodes are bought blind: Static Build-Up says "Charge per hit +45%", and the stats table has no line for charge or for arc damage. "Charge" is never explained. (`s3b_05_static_sheet.png`)
- Adding the Cannon secondary to a Gunner leaves DPS at 994: the explosive rounds are not counted anywhere. (`s3_02_board_hybrid_b.png`)
- Units are missing: "range 12", "pushed back 1", "within 6", "every tick adds 1 charge".
- Change: show conditional damage as its own line ("+ ~X area DPS, estimated, 3 targets"), as the design (pillar 6) asks. Say percent the same way in the text and the table. Give every secondary node a number row. Say what a unit is once ("range 12 = 3 tiles").

### 6. The board gets hard to read in big waves
- Seen: enemies are red specks of 6 to 8 pt on a dark green board; under explosions and stacked damage numbers they disappear. Health bars pile into a striped block. Floating "+1.3 xp" and "+1.4" gold texts add noise. The champion is the size of a brute with a thin dashed yellow ring; there is no boss moment. The gate has no health on the board itself (only in the top bar), and the level-up toast ("Railgun reached level 10 · 10 points to spend") sits right over the gate area.
- Where: board from wave 10 on.
- Pictures: `s4_04_six_2.png`, `s4_05_closeup_low.png`, `s4_09_champion_2.png`, `s3_04_hybrid_board_3.png` (toast over the gate).
- Change: brighter, larger enemies (at least 12 pt) with an outline; merge damage numbers per tower per half second; drop the XP floaters or make them faint; health bars only for damaged elites; a real boss (2 to 3 times the size, its own bar at the top, an entrance); move toasts to the top.

### 7. No sound, no carry-over, nothing pulls you back
- Seen: Settings says "Sound: Comes later." The game is silent. After losing, "Again" starts a clean run in one tap (good), but nothing carries over: no best wave on the title, no unlock, no record.
- Pictures: `s5_04_settings.png`, `s5_02_end.png`.
- Change: hit, kill, level-up and keystone sounds are a large part of "fun" and of feeling strong. Show "Best: wave 22" on the title and on the end screen.

### 8. Three stacked full screens, and stale states
- Seen: tower panel, then the tree (full screen), then "Tower >" opens a third full screen (the character sheet); back goes back one layer at a time. After unlocking the secondary, the header still says "Gunner mastery" over the Cannon tree. A placement ghost (red X and red range circle) from an abandoned Cannon placement stayed on the board through several screens. Tapping a tower while a weapon is armed does nothing.
- Pictures: `s3_01_after_unlock.png` (wrong header, toast over tabs), `s1_16_back_board.png` (stale ghost), `s3_02_board_hybrid_b.png`.
- Change: one tower screen with tabs, one back button to the board. Cancel placement mode when the player taps a tower or opens anything else.

### 9. Trees: names hidden, controls on top of nodes
- Seen: the primary tree shows icons only (no node names until tapped; the secondary tree does show names, so it is inconsistent). The zoom "+", "−" and "fit" buttons sit on top of nodes (0/5 nodes, "Unstable Mix"). In the fit view the rank pills are about 8 px and nodes about 25 pt; in the secondary tree's fit view the cost badge and the rank pill cover the node icon. The fit view does not stick: every opening starts zoomed in, so keystones are off-screen.
- Pictures: `s1_12_tree.png`, `s2_04_rail_tree_fit.png`, `s3b_03_arc_tree.png`.
- Change: names under every node; controls in a strip outside the tree; open on a view that shows the keystones.

### 10. First minute: what was unclear and what did nothing
- Choosing a weapon shows nothing on the board; tiles appear only after the first tap on the board. Nothing says what a Gunner or Cannon does before buying it.
- Prices rise for all weapons after each tower (100, 125, 156, 195, 244, 305, 381) without a word: a player thinks it's the tower's price.
- "Missile L…" is cut off on the tray at every size. Tray icons are about 12 pt.
- The board is pillarboxed at 390 px: about 57 px of empty navy on each side, while tiles are only 28 pt (under 44).
- Gate health has decimals ("69.6", "Leak! The gate loses 0.7"); gold rewards float as "+1.4".
- The "1 tower has points" banner shrinks into a pill a moment later, so my tap landed on the board ("Not on the lane or the scenery").
- The speed button does nothing on the first tap while the tower panel or placement is open (it only closes those).
- Grass that looks free gives "Towers cannot stand on the lane or the scenery" (flowerbeds and paths), and no grid shows until after the error.
- The title's centre tower (Arc) is flat vector art among five rendered towers.
- Pictures: `s1_01_afterplay.png`, `s1_02_gunner_selected.png`, `s1_08_notnow.png`, `s2_20_three_rails.png`, `s1_00_open.png`.

### 11. Smaller faults
- "Full" in red on every weapon button behind the end screen (the board is not full; the run is over). (`s2b_07.png`)
- Pairing preview label "AT ONCE, WITH THE GATEWAY" is jargon; the preview shows the plain primary tower, not the hybrid look. (`s3_00_pairings.png`)
- The Upgrade button on node sheets is dark and looks disabled even when you can buy. (`s1_13_node_sheet.png`)
- The setting "While building a tower: Pause the fight" is on, yet the fight runs while a weapon is armed.
- In one frame the Missile and Beam tray icons showed only a bare base. (`s2_18_massdriver_board_1.png`)
- Hybrid keystones need level 20; no run of mine reached it (best Lv 19 in the last seconds), so the Synergy tab stays a promise.
- Text under 11 px: "not started" and "gold" in the top bar at 360 x 520 (10.5 px); tree rank pills in fit view; the tower level hex on the board.

### Frame smoothness
Headless Chromium on a desktop CPU, wave 18 at 3x with about 50 enemies and 3 towers: 60 fps average, worst frame 33 ms over 3 s. No stalls seen in screenshots. This cannot stand in for an iPhone in the owner's app viewer; the swarm waves need a check on a real phone.

## What is good and must not be lost

- Picture quality: towers, board and effects are crisp at DPR 3; no pixelation anywhere I looked. The rail lines, the orange beam, arc lightning and missile trails each read at a glance (`s4_04_six_2.png`, `s2_02_railgun_firing.png`).
- The hybrid shows on the board and on the tower: Beam + Arc throws purple arcs from the target, the Beam gets purple hardware; Gunner + Cannon shows purple blasts with splash numbers (`s3b_06_ion_6.png`, `s3_04_hybrid_board_3.png`).
- The node sheet: name, path, rank pips, effect, before/after table with green/red arrows, "What is missing" for locked nodes (needs 7 points in Rails, needs level 12, costs 5) and "Skill points 6 → 5 after" (`s2_05_keystone_sheet.png`). The design's "nothing bought blind" is real for primary nodes.
- The pairing preview: five weapons in a grid; each shows what it does to this tower ("every 10th hit is an explosive round") and its cost (`s3_00_pairings.png`).
- The next-wave line ("Next: wave 12 · 34 mite · 6 shield · 3 brute") with "Call now +6 gold"; champion waves announced.
- The end screen: clear headline, time, kills, towers, every tower with level, spec, damage and kills; "Again" is one tap (`s5_02_end.png`).
- Fast start: first tower about 24 s after Play, first kill and first level up within the first minute.
- The tree pauses the fight; speed 1x/2x/3x with the current speed shown.
- At 360 x 520 and 375 x 550 nothing overlaps or is cut except the long labels noted above; all buttons I measured on the board screen are at least 44 x 44.

## Diary

Times are from page load (Play appears at about 0:04).

### Session 1: first-time player (390 x 590)
- 0:04 Title "Age of Defense / Tower RPG", Play and Settings. The centre tower is drawn flatter than the others.
- 0:11 Play. Board with a winding lane, hint "You have 250 gold. Tap a weapon, then a tile beside the lane". Speed shows 2x.
- 0:17 Tapped Gunner: "Tap a tile beside the lane". No tiles shown, nothing about what the Gunner does.
- 0:27 Tapped grass between two lane rows: grid appears, ghost tower with range circle. "Tap the tile again, or Place."
- 0:35 Place. First tower stands. Wave 1 in 12 s. The weapon is still armed, now at 125.
- 0:57 Gunner Lv 2, first kills already (11 kills by now). Leaks start: the gate loses 2.
- 1:02 A "Fire Rate" buy sheet is open over the lower screen; I had not asked for it. The fight runs on behind it.
- 1:15 First point spent (Fire Rate 1/3). The sheet stays and offers the next rank, then Spin-Up.
- 1:30 Gate 69.6 of 100 at wave 5. Decimal gate numbers.
- 1:41 Cannon placed. A second tap landed on the lane and did nothing.
- 1:51 Tapped "2 towers have points": it had shrunk into a pill; my tap hit the board ("Not on the lane or the scenery").
- 1:57 Pill tapped: tower panel; the board re-zooms; the action row is cut off at "Trai…".
- 2:06 "5 points": the full tree. Icons without names; zoom buttons over nodes. The fight is paused here.
- 2:23 Node sheet Heavy Calibre: "+12%" in text, "+9.7%" in the table. 2:33 bought.
- 2:43 Back on the board: the red X ghost of the abandoned Cannon placement is still there.
- 3:05 Secondary tab, "Preview the five pairings": Gunner + Cannon "Detonator Rounds", concrete text. 3:16 unlocked. Header still says "Gunner mastery".
- 3:25 "Tower >" opens a third full screen (character sheet). Back, back.
- 3:47 Purple explosions with splash numbers on the board: the hybrid reads.

### Session 2: long run, one plan (Railgun, Mass Driver)
- Run 2a. 0:02 Railgun placed; 0:16 3x. 0:31 tree; fit view shows the three keystones. Multi-Rail sheet shows -23% DPS. Chose Mass Driver.
- 1:07 Mass branch 4 points. 1:25 second Railgun. A sheet opened by itself for it, offering Velocity.
- 2:27 Railgun 1 Lv 13, 9 points. 2:52 Mass Driver bought (DPS 845, 716 dmg, 1.1/s). On the board the shot looks almost the same.
- 3:30 Second Railgun Mass path. 3:50 third Railgun after one failed spot.
- 3:51 to 4:42 the gate drops 75 to 11 (waves 14 to 18) while gold piles up to 1,074. 4:45 the gate falls, wave 18, clock 3:13.
- Run 2b (Again, 5:03). 5:52 found Train by swiping the panel. 6:10 Train max: Lv 4 to 9 at once. Kept training every 15 s.
- 7:14 Railgun 1 keystone at Lv 14 (Lv 12 alone does not give enough points if one point went elsewhere). 7:50 Railgun 2 keystone.
- 8:30 Gate 39.8 at wave 16, 8.7 at wave 19. 9:10 the gate falls, wave 21, clock 4:05. Best tower Lv 19, 1M damage.

### Session 3: hybrid (Beam + Arc)
- 0:03 Beam placed, 0:10 Gunner. Speed button ignored while the panel was open.
- 1:15 Beam Lv 10 by Train. 1:28 pairing grid; Beam + Arc "Ion Channel": "arcs to 2 nearby enemies within 6, 30% of the beam's damage. Every tick adds 1 charge".
- 1:40 unlocked; spent 7 points in Charge (Static Build-Up 3, Heavy Discharge 2, Shock). Sheets show no number for charge.
- 1:55 purple arcs jump from the beam's target; the Beam head has purple parts.
- 2:00 to 2:50 kept training: Lv 14. Gate 89 to 2.9 between waves 8 and 13. 3:00 fell at wave 14. Hybrid keystone (Lv 20) out of reach.

### Session 4: all six weapons
- 0:12 Gunner placed; my Cannon tap landed on the self-opened sheet: a second Gunner, and a point spent.
- 0:47 Cannon. 1:10 Missile (after another accidental buy, "Rapid Racks"). 1:50 Arc. 2:20 Beam. 3:20 Railgun.
- At a glance: Railgun (blue line), Beam (orange line), Arc (blue-white lightning), Missile (smoke trails, four pods: clear silhouette) are easy to tell apart. Gunner and Cannon are both grey box turrets; only the shot tells them apart (tracer against fireball). Arc's tower is small and plain.
- Strongest feel: Railgun and Beam. Weakest look: Gunner (tiny tracers) and Arc (small tower, short flicker).
- Champion wave 20: one red mech with a dashed ring, otherwise like a brute.

### Session 5: losing
- From 3:30 of session 4 no input. Gate 50.8 (wave 20), 32.9, 26.6, 14.3, 0 within about 25 s. "THE GATE HAS FALLEN / WAVE 22", stats and per-tower list; Again and Title. Again: clean run, speed back to 2x, nothing kept. Title: no record.

### Session 6: small screens
- 360 x 520: the title drops the tower row; board, tray and top bar fit. "not started" and "gold" are 10.5 px; tiles about 24 pt; tray labels "Missile …" cut. Tower panel shows 2.5 action buttons. Tree and sheet fit; the sheet's "All ranks" section is cut at the bottom and scrolls.
- 375 x 550: same layout; the buy sheet opened by itself about 10 s in and covered 40% of the screen.

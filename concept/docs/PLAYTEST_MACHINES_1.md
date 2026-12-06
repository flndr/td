# Playtest: machines, first playable (build snapG1)

Tester: independent playtest agent, 2026-12-06. Build: `/tmp/claude-0/s/158573741181/scratchpad/snapG1/dist/` as published,
served locally, played by touch in headless Chromium at 390 x 844 (dpr 2, touch, mobile) and 375 x 667. No debug handle
exists in this build, so everything was played through the screen: taps on the board, the tray, the panel, the tree.
Seven runs (wave reached: 14, 14, 13, 43, about 35, 47, 13). Screenshots are in
`/tmp/claude-0/s/158573741181/scratchpad/playtest-m1/shots/`.

## Verdict

**Not fun yet, because it is not a power fantasy yet.** The machine screens are the best part of the game: the tree, the
node windows with before and after numbers, the second-mastery picker that names each combination, the character sheet,
the item windows. They are clear, good-looking and mostly correct. On the board, though, the run is short and you lose.
A new player who follows the default build (Signal Gun) loses at wave 13 or 14 in about two minutes of game time. I got
that result three times with different play. My best careful run ended at wave 47. No run came near wave 60, so the
Modern Age, the second and third combination ranks and the "frozen enemies burst" moment were never reached. Waves arrive
on a timer whether or not the board is clear, so from wave 10 on the road holds two or three waves at once. Enemy health
grows about 200x between waves 10 and 43 (champion 17K, then 497K, then 3.79M), while machines gain +10% per level at a
rising price.

**The one thing that would help most:** make the first run long and winning. A player who follows the default build and
taps Level all should comfortably reach the Modern Age (wave 60) and see a rank-II combination. In practice: make the
default build one of the strong ones, flatten the enemy health curve or the level price curve, and do not send the next
wave while the board is still crowded. Right now the fun parts of the design (rank II and III combinations, deep columns,
the Modern frame) sit behind a wall that the game itself makes unreachable.

## Findings

### Blockers

**B1. The default build loses at wave 13-14 every time. A new player never gets past the first champion.**
- Did: Run 1: the new player's default (Signal Gun), 3 machines, Level all whenever affordable, item picks fitted. Run 2:
  same build, saving gold for machines, 5 machines. Run 7 (375 x 667): one Gun machine levelled to 7 plus one more.
- Happened: died at waves 14, 14 and 13. Game time 2:20 in run 1. The gate is untouched until wave 10-12, then goes
  100 → 51 → 0 within two waves. Wave 10 brings an "Industrial champion" (17.0K health) and the hint "Armoured: Brutes and
  Wardens shrug off weak hits — level up a hard hitter or bring a Mortar", with the crowd of waves 9-11 on the road at the
  same time.
- Expected: the default build is what the game recommends to someone who does not open the tree; it should carry a
  first run well into the age. Quagmire (Chem + Mortar) with the same play reached wave 43 (run 4), so the default
  should be a strong preset, not the weakest.
- 390 x 844: `shots/r2-w10-96.png` (wave 10: the champion and the crowd), `shots/a12-run1.png` (result card, wave 14,
  "highest level 4"). 375 x 667: run 7, same ending.

**B2. A run never reaches the Modern Age, so half of the design is unreachable.**
- Did: the strongest runs I could manage. Run 4: Quagmire on 8 machines. Run 6: one Chem machine focused to level 22
  with overdrive, then 7 machines, all picks fitted.
- Happened: ended at waves 43 and 47, still in the Industrial Age (60 waves). From wave 40 the road holds 2-3 waves at
  once and the gate drops from 100 to 0 over 5 waves (run 6: wave 42 gate 100, wave 44 50, 45 37, 47 0). Rank II of every
  combination needs the Modern Age and rank III needs the Future, which the node windows say plainly ("The world must
  reach the Modern Age"). So in practice a combination is one 1-point node.
- Expected (VISION pillars 1 and 4): growing very strong, killing very many waves, and the combination as the fun. The
  Avalanche node that makes frozen enemies burst (Icefall) needs the Future Age and 29 points.
- 390 x 844: `shots/r6-w44-196.png` (wave 44: the whole road full), `shots/r4b-w43-258.png` (wave 43: champion
  3.79M, gate 7), `shots/c08-syn3.png` (Icefall locked behind the Future Age).

### Majors

**M1. Waves stack on a timer.** The next wave comes on a countdown (about 13 s at 1x) whether or not the last one is
dead. The send button pays a bonus for calling it early, but there is no way to wait. From the first champion on, the road
carries several waves and a boss at once (`shots/r2-w10-96.png`, `shots/r6-w44-196.png`). This drives B1 and B2 and
leaves no quiet stretch between waves for the tree, which the tree screen invites. The tree pauses the game, but the
machine panel, the stash and the build sheet do not, so I lost run 5 to the gate while reading panels.

**M2. The masteries are far apart in strength, and the game does not show it at the point of choice.**
- Level-1 damage per second shown when installing on a fresh machine: Gun 123, Chem 176, Arc 158, Mortar 21 (up to 8
  targets), Cryo 7.9. The empty machine's eight install buttons show only a name and an icon, with no line on what each
  mastery does (`shots/b02-empty.png`).
- Results: Gun-led machines lose at wave 14 (B1). Chem-led machines hold to the 40s. On the result cards Chem does
  77-99% of all damage (run 4: Chem 99%, Mortar 1% on eight Chem + Mortar machines).
- A single Salvage machine (no weapon) lost at wave 5 with no warning when I picked it as the only machine's first mastery.
- Expected: "a specialist, a deep pair and a broad hybrid are all good" (pillar 3).

**M3. Combination nodes show no numbers; their windows show negative "Points free".**
- Frost Shells (Avalanche I), Icebreaker, Icefall, Live Rounds (Spark Repeater I): "What it changes on this machine"
  lists only "Points free" and the text, with no slow, freeze, jump damage or damage per second (`shots/c02-combo-node.png`,
  `shots/d03-syn_shooter_storm_1.png`). VISION says "A node or item that changes nothing visible on the sheet is a bug",
  and these are the nodes the game is built around.
- Locked nodes count the whole way there and show absurd figures: "Points free -4 → -5" (Frost Shells), "-18 → -21"
  (Icefall), "-14 → -16" (Spare Parts), "0 → -2" on any 2-point node you cannot afford yet (`shots/b05-node-window.png`).
  Show "needs 5 points, you have 0" instead of a negative balance.

**M4. Item picks come far faster than slots open, so items stop mattering.** Every player level gives a pick (27 by wave
47). Slots open at machine levels 1, 10, 25, 40 and 60, and the Industrial cap is 20, so a machine holds 2 items in the
first age. The stash grew to 11 by wave 25, 14 by wave 31 and 18 by wave 44. With "Items BADGE" (the default) picks pile up
silently: 21 waited under the badge at wave 31 (`shots/e12-picks.png`), at 2-3 taps each. The same three cards (Precision
Gyro, Power Amplifier, Field Recorder) open every run's first pick, and the same few commons repeat (Rapid Cycler x3,
Scrap Scoop x2).

**M5. Leftovers of the old tower game in the main menu and the tree.**
- Title screen: UPGRADES (shards, permanent) is still there. Its rows read "Overdrive: x1.08 **tower** damage",
  "Heirloom: **age steps** 4% cheaper" (age steps no longer exist) and "**Salvage**: x1.06 gold from kills", a name that
  now clashes with the Salvage mastery (`shots/a01-upgrades.png`). The result card also offers UPGRADES.
- Salvage, Reinvest I "Parts Depot": the line under the node reads "Neighbours' **age steps** -25%". FULL RULE reads
  "**Towers** within 1.8 tiles pay x0.75 for their age steps (not the **Treasury** itself). Strongest **Patron** wins"
  (`shots/h01-tier_treasury_patron_1.png`). The bundle still holds many other "rule" texts written for the old game
  ("When a hit from this tower crits", "Adds on top of Rally boosts", "Every non-Snare tower"), so every FULL RULE should be
  reread.

### Minors

- **m1. The Depot's panel says GOLD/S 241 while its module line says "Pays 20 gold every 5.0 s" (4 per second).** Gold
  did jump from about 2.2K to 10.6K in two waves after it was placed, so the figure may be right, but the two lines
  disagree (`shots/e11-depot-followed.png`).
- **m2. Doubled lines in windows.** "Range 2.4 → 2.7" and "Reach 2.4 → 2.7" (Long Lens, every time). "Damage per second"
  appears both as the headline and in the mastery block on every core node. "Needs 2 points" appears both in the red line
  and on the LOCKED button. "Points free" appears twice on Spare Parts.
- **m3. "Was Couplings".** The Avalanche and Spark Repeater blocks in node windows read "AVALANCHE was Couplings", which
  looks like an internal name (`shots/b10-cryo-window.png`).
- **m4. Focus noise.** On a machine with no spare points, adding a second mastery shows "Focus +0% (0 spare points) GONE",
  and buying any node on a one-mastery machine shows Focus going down as WORSE. Correct, but it reads as a penalty for
  buying.
- **m5. Items for a lane the machine can never run.** A Chem-only item can be fitted to a Gun + Arc machine. The window
  says "It can still be fitted, and starts to work once it does", but this machine already runs two masteries and can
  never run Chem. The bot fitted "Deep-Freeze Valve" to a Chem machine through the quick fit flow
  (`shots/e07-carrier-free.png`).
- **m6. Precision Gyro on a Chem machine shows no change at all** in the fit card ("On Chem: This machine's hits crit 10%
  more often", no numbers). Either Chem cannot crit or the sheet does not show it.
- **m7. "Fit to a machine now" looks active when no machine has a free slot** (bright, semi-transparent), with the
  explanation under it (`shots/c04-A-panel.png`).
- **m8. An empty machine can be levelled to 13 with no weapon**, at full price, with no hint that it does nothing until it
  has a mastery (`shots/e09-depot.png`).
- **m9. Level all levels one machine per tap at first** ("+1 × 1"). In run 6 it took 37 taps over 16 waves, plus 2-3
  taps per item pick. The label "+1 × 1 / 117" is hard to read: it means one level on one machine for 117. A "max" or a
  hold-to-repeat would save taps. The panel's own BUY x1/x5 toggle exists, but Level all has none.
- **m10. After Continue the HUD shows WAVE 5 while the notice says "wave 6 starts over"** and the button said "CONTINUE ·
  WAVE 6". Purchases made mid-wave survived the reload (level 1 → 3 kept). The gold earned in the replayed wave was
  taken back (207 → 120), which is fair but not explained (`shots/g05-after-continue-panel.png`).
- **m11. The tray's info line is cut off on one line** ("...makes the nex…") while a machine is armed
  (`shots/a04-placed.png`).
- **m12. 375 x 667: the board is 260 px wide, so a tile is 26 px**, well under the 44 px target. Placing on a chosen
  tile is fiddly. With a panel open, only the top half of the board shows (`shots/s02-375-panel.png`). The panel, the
  tree, the node windows and the item pick all fit at this size (`shots/s03-375-tree.png`, `shots/s04-375-node.png`,
  `shots/s06-375-items.png`).

### Polish

- Damage numbers overlap into garbage like "1,11,108!" (`shots/e11-depot-followed.png`).
- Machines with the same pair are identical on the board. Pairs differ only by ring colour (green Chem, blue Mortar/Cryo,
  purple Arc) and a tiny module. With 7 Quagmire machines you cannot tell which one has which items or levels without
  tapping. The "Mk 3" tag shows only on the selected machine.
- "Four Short" in the example builds is described as a build that "stops one grade short", which reads like a design note.
- The first pick says "Picks wait under the ✦ badge and never expire", while its button says "LATER · AFTER THE NEXT WAVE".
- The epic pick (first machine to level 10) is not announced. With Items BADGE it waits in the queue among the commons
  (`shots/e12-picks.png`, where it shows first as "EPIC ITEM · 20 MORE AFTER THIS").

### What works well

- The first screen tells you what to do ("Tap Machine, then a tile"). The tray, the rising price and the refusals are clear.
- The second-mastery picker is good: every card says "WITH MORTAR: AVALANCHE — Shells that burst cold…". It helps the
  choice (`shots/b04-tree.png`).
- The node window for core nodes and installs is very good: cost, state, plain text, before → after per mastery, WORSE
  tags, the Focus trade-off, the way there (`shots/b10-cryo-window.png`).
- The tree looks like the vision: lanes, sockets, the combination band between two lanes, age-locked columns
  (`shots/c10-A-tree.png`).
- The character sheet ("Where its points went", "its two lanes and their combination cost 85 in all, and no machine
  ever holds more than 60") and the item windows (fit, take off with "weapons pause 5 s", WORSE per stat) are clear.
- Refund works and says what it costs ("2 points back · weapons pause 2 s").
- Save and Continue keep everything bought, including mid-wave purchases.
- The fusion is visible on the board for Avalanche I: frozen enemies turn into ice blocks and slowed ones carry blue rings
  (`shots/c11-aval-1.png`, `shots/c11-aval-3.png`). For Spark Repeater I, I did not catch a bullet jumping on screen
  (`shots/d05-spark-1.png`; the machine stood off the road at that moment). Chem pools and Blight Battery blasts read well
  (`shots/r4-w23-238.png`).

## Power curve

Gold readings from runs 1-4 above about 999 were misread by my script (the comma) and are left out. Waves were played at
2x or 3x. Overall: the gate holds full and then collapses within 2-5 waves.

| Run | Build / play | Wave: gate, gold, machines, levels |
|---|---|---|
| 1 | Signal Gun default, Level all, 3 machines | w5: 100, 74, 3, top lv 2 · w9: 100, 50, 3 · w13: 11 · **died w14**, top machine lv 4, player lv 9, 2:20 game time |
| 2 | Signal Gun, saving for machines | w5: 100, 125, 3 · w10: 100, 417, 4 (champion 17.0K) · w12: 100, 190, 5 · w14: 51 · **died w14** |
| 3 | by hand: Mortar → +Cryo, Gun | w11: 45 · **died w13** (lost while reading the tree and panels) |
| 4 | Quagmire default, up to 8 machines | w11: 100, 5 m · w17: 100, 7 m · w23: 100, 8 m, player lv 16, champion 94.5K · w26: 85 · w35: 70 · w41: 62 · w42: 32 · **died w43**, top lv 16, 6:13 |
| 5 | mixed: Avalanche, 2 Quagmire, Spark Repeater, Depot | w14: 100, 3 m · w24: 100, Avalanche lv 16 · w25: 76 · w31: 75, gold 2.2K, champion 497K · w33: 60 · w34: 57, gold 4.8K → 10.6K a wave later (Depot) · w35: 8 → lost |
| 6 | one Chem machine focused, then 7 Quagmire | w31: 100 with 2 machines (Chem lv 22, overdrive 2; the other lv 3) · w33: 100, 6.9K, 7 m · w40: 100, 3.0K · w42: 100 · w44: 50 · w45: 37 · w47: 3 · **died w47**, top lv 24, player lv 27, 12:11 |
| 7 | 375 x 667, one Gun to lv 7 | **died w13** |

Prices: the n-th machine costs 100 x 1.5^(n-1) (the 8th 1,709, the 9th 2,563). A level costs 117 at level 1, 219 at 5,
770 at 13 and 1,054 by the mid-40s. Enemy champion health: 17.0K (w10), 94.5K (w23), 497K (w31), 3.79M (w43).

## What I could not verify

- A real iPhone: Safari, safe areas and the notch, real thumbs on 26 px tiles, haptics.
- Sound (headless), frame rate (no GPU; the game was software-rendered), battery and heat.
- Anything after wave 47: the Modern and Future Ages, the age banner, the Modern frame, the age-locked tree columns,
  rank II and III combination nodes in play, item slots at levels 25+, the overdrive cap.
- Command pairs in play (Signal Gun was only played as a default follower), Lance, and five of the six weapon pairs.
- Whether The Depot's 241 gold/s is real. Gold rose sharply after it was placed, but I did not isolate it.
- Spark Repeater's jumping bullets on screen (not caught in a screenshot).
- Long-term meta: shards and UPGRADES make later runs easier, which may hide B1 for a returning player, but not for the
  owner's first runs.

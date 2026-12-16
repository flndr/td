# BFG: the tower interface in a fight. Design notes for the builders

Status on 13 December 2026: **proposals, waiting for the owner's pick.** Nothing in the game was changed.

## What this is

The owner finds the fight screen hard to play. Their words: "The current UI is not very good because I don't see all
actions, and it's very hard to play the game. I also don't like the points button in the upper right, where I can
see the number of total points. I'd rather have a small indicator on each tower. And when I click a tower, I will
then spend the points there. So in the tower character sheet, let's say, or skill tree, meaning we don't need the
upgrade buttons at the bottom of the screen. And also all the buttons for which targets a tower does acquire, or to
upgrade a tower, we also must rethink those."

These notes hold: the faults measured in today's game, the rules of three directions (A, B, C) precisely enough to
build, the recommendation, the open decisions, and the files of the game each part touches.

- The clickable page with all three directions is the private artifact "BFG – tower interface proposals".
- Its source is beside these notes in `concept/docs/next/tower-ui/` (`src/`, `protodata.json`, `img/`); rebuild it
  with `python3 concept/docs/next/tower-ui/build.py <out folder>`. The result is byte for byte the published page.
- Studied: the game at commit `4779cfa` (`src/rpg/game`, `src/rpg/ui`, `src/rpg/view`), run as a test build in
  headless Chromium at 390 x 590 (the Claude app's viewer) and 390 x 760 (an iPhone in Safari), device scale 3,
  touch. Board 10 x 14 tiles: a tile is 31 px at 390 x 590 and 39 px at 390 x 760. Late board: 22 towers, levels 3
  to 40.

The rest of this file is the designer's notes as written, in a plain-text layout.

```text
1. FAULTS IN TODAY'S INTERFACE (measured)
-----------------------------------------
F1  Selected tower, action row (dock.tsx TowerPanel / ScrollRow): 894 px of buttons in a 378 px window on a tower
    with points, a form and an element. Off screen: the fourth lane, Train, Target, Train max, Move, Sell (6 of
    11). A fresh level 1 tower with one point: Train, Target, Train max, Move, Sell are off screen (5 of 10).
    The only hint is a 18 px chevron. The same at 390 x 760.
F2  The order of the row changes with the tower's state: Target is button 3 on a tower without points and
    button 8 on one with points. Train and Train max are separated by Target.
F3  Lane buttons (LaneButton): 52 x 48, an icon and a number, no name, no "what the next step gives". One tap
    spends a point, next to the button that opens the Build screen.
F4  Points button (overlays.tsx PointsChip): 44 px tall, up to 160 px wide, lies over the board's top right
    corner. It shows one total for the board; it counts weapon points only (not element points, not "element
    ready"); a tap steps through the towers in build order, so the selection jumps across the board.
F5  Mark on a tower for unspent points (view.ts, after the level badge): a gold dot of radius max(3.5, S * 0.06)
    DEVICE px, that is under 4 CSS px wide on a phone. The same dot for 1 point or 9, for "form ready"; nothing
    for element points or "element ready". The gold rim of a synergy tower's badge looks like it.
F6  Level badge: height max(14, S * 0.27) DEVICE px, that is 8 to 9 CSS px, the number about 7 px tall.
F7  Panel head: name and numbers 11.5 to 14 px in one line; what the tower aims at and what it is doing are not
    shown; a passing message (wave cleared, level-up) replaces name and numbers for seconds.
F8  Targeting (target.tsx): a swipe (or two) and two taps; all nine modes every time, in two rows labelled
    "Order / where" and "Hunt / else First".
F9  Training: Train is cut off or off screen whenever the tower has points; Train max is two swipes away; no
    way to train several towers. With 22 towers: 22 x (tap, swipe, tap). The game's own hint "the board is
    full: gold now buys levels" points at a button that is off screen.
F10 Spending in the Build screen (screens.tsx, ui/build.tsx): full screen, the fight paused (default), HUD gone.
    The page is 990 px tall in a 482 px window: form, second weapon, synergy are below the fold. Taking a form:
    tower, "Form ready", scroll, picture, Take, close = 5 taps and a scroll.
    (The lanes on that screen read well: name, text of the step, ten pips, a big plus. Keep that row.)
F11 Placing by tap (board.tsx chooseWeapon): a ghost appears on a pad the game chose (bestTile) and a gold Place
    button places it there; the weapon's description covers the price for 4.5 s; the mode stays on after a
    tower is placed (Done to leave); the wave bar and "Call now" are gone while placing.
F12 Placing by drag: pads, ghost and range ring are good. Not shown: what the ring covers, and the price at the
    ghost (it is in the bar under the hand). Cancelling (drop on the tray) is said in 12 px words only while
    the finger is over the tray.
F13 At 390 x 760 the board fills the width: towers in columns 0 and 9, their level badges and element marks are
    cut by the screen edge.
F14 While a tower is selected, the dock's wave bar and "Call now" are hidden (the timer stays in the HUD).
F15 Tray: six buttons of 61 px each showing the same price six times; with Plasma seven of 50 px.


2. RULES SHARED BY ALL THREE DIRECTIONS
---------------------------------------

2.1 The marks on a tower (replace F4, F5, F6)
All sizes in CSS px, the same at every zoom (the renderer divides by its device scale; a minimum, not S-based).
Drawn in one pass AFTER all tower pictures, so a tower in front never hides the marks of the tower behind.
  Level pill      where it is today: centre (gx + 0.3 S grow, gy + 0.3 S). Height 14, number 11 px bold, padding
                  3.5 px each side. Rim as today: cyan, purple with a second weapon, gold with a synergy.
  Element mark    where it is today: centre (gx - 0.3 S grow, gy + 0.3 S). Diameter 14, the mark 10 px.
  WEAPON POINTS   a gold tab directly above the level pill, same centre x: height 13, min width 19, radius 4,
                  a 3 px pointer down to the pill, dark text 11 px bold: "+N" (N = free weapon points).
  CHOICE READY    the same tab with a star before the number ("*N", the star 9 px) when the tower can pay now
                  for a form (level 12, 3 points, none taken), a synergy (second weapon, level 20, 3 points,
                  none taken) or a second weapon (level 8, 2 points, none taken). This is ui/shape.ts
                  readyChoice(build, free) !== null.
  ELEMENT POINTS  a tab of the same size above the element mark, filled with the element's colour, dark text:
                  "+N" (N = free element points).
  ELEMENT READY   where the element mark will be: a 14 px box with a dashed light outline and the gem
                  (NODE_MARKS.elementPoint, 10 px), blinking slowly (1.4 s, opacity 1 to 0.45). Shown when
                  ui/common.ts elementReady(build) is true and the tower has no element.
  Nothing else    a tower with nothing to spend shows only its level pill and element mark.
  A new tab       scales 0.4 -> 1.5 -> 1 once (0.6 s) when it appears; the level pill pops the same way on a
                  level-up. No other motion (24 towers at 3x must stay calm). Respect reduced motion.
  No corner button, no total anywhere.
Trade-off to know: 14 px pills cover a little more of the tower's foot than today's 8 px ones.

2.2 Finding the next tower to spend on
"needs(t)" = free weapon points > 0, or free element points > 0, or element ready.
Every tower panel has a NEXT button, shown only while another tower needs something. It selects the NEAREST
such tower (straight-line distance in tiles from the current one), keeps the panel in the state it is in (the
skills stay open), and opens the tab that has something to do (2.3). No counter on it.

2.3 The skills (the tower's sheet): one component used by A (drawer), B (sheet) and C (page)
Four tabs in one row, each 44 px tall, two lines (name, state):
  Lanes        "*N" gold while points are free and a lane is open; else "spent/40".
  Form         "level 12" (locked) / "3 points" / "* ready" gold / "check n/9" / "* upgrades" gold.
  2nd weapon   "level 8" / "2 points" / "* ready" / the weapon's name / "* synergy" gold.
  Element      "level 14" / "gem ready" gold / the element's name / "gem N" in the element's colour.
The tab opened on selecting a tower: Form if a form is ready; else Lanes if points are free and a lane is open;
else 2nd weapon if a synergy or second weapon is ready; else Element if element points are free or an element
is ready; else Form if points are free and upgrades are open; else Lanes.
The content area is 214 px tall at least and never scrolls.
  LANES    four rows (the Build screen's bar, re-cut): min height 44. Left a 32 px icon; middle line 1 = NAME in
           the lane's colour, ten pips, "n/10"; line 2 = "next: <text of the next step>" 11.5 px, wrapping to
           two lines if long, never cut; right a 50 x 40 plus in the lane's colour. The whole row is the
           button. Full: "MAX". No points: "no pts", row at 60%.
           GOLD FRAME: the row of the lane the player bought last on this tower (run.lastBought) has a gold
           outline and its plus glows; before any purchase it is the tower's highest open lane (ties: Power,
           Speed, Reach, Spread). It is a suggestion only: nothing is ever spent without a tap.
           HOLD: every plus repeats while held: first repeat after 420 ms, then every 170 ms, until the finger
           lifts, the points run out or the bar is full. The press must be captured by a stable element so
           that its end always arrives (see the prototype's pointer handling).
           One hint line under the rows (11.5 px): "Gold frame: your last pick. Tap + for one step, hold + to
           keep going." / with no points: "No points left on this tower. Next takes you to the nearest tower
           with something to spend."
  FORM     none yet: three cards in a row (92 px tall: the form's tower picture, name, "CROWDS"); a tap on a
           card shows its text and its price (trade-off in red) under the cards; one wide button "Take <name>
           · 3 *" (gold when it can be paid; else "From level 12" / "Needs 3 points"). Taken: name, "best vs
           ...", its three upgrades as bars of three steps (rows as the lanes).
  2ND      none yet: the six other weapons as chips 3 x 2 (44 px tall: what it adds, the weapon); a tap shows
           the pairing's name and text; "Add <pairing> · 2 *". Taken: the pairing's bar (5 steps) and the two
           synergies as two chips; a tap shows the text; "Take <name> · 3 *" (level 20).
  ELEMENT  none yet: the eight elements 4 x 2 (44 px tall, mark and name in the element's colour); a tap shows
           role and line; "Take <name> · free". Taken: a head line "<Element> · N points to spend" and three
           branch rows (56 px): name, five small bars (one per node, filled by rank), "next: <node> r/R ·
           <text>", a plus in the element's colour ("+ 3" for the keystone). The element's own sheets for
           single steps, "Change element" and "Remove" stay where they are today (the element tab's foot):
           they are not in the prototype.
  The full sheet of every stat, the damage meter, Copy build and "Start this tower over" (ui/tower.tsx,
  ui/build.tsx) stay available from the sheet (a small "More" at the end of the Lanes tab is enough); they are
  not in the prototype.

2.4 Training
On every tower panel, two buttons side by side, always in the same place:
  Train +1   "Train +1 / coin cost". A tap buys one level (fight.train(id, 1)). HOLD repeats as in 2.3.
  Max        "Max +n / coin cost": as many levels as the gold buys (fight.train(id, 'max')); dimmed with "no
             gold" when fewer than two.
  (B has no Max: hold Train.)
For all towers: the gold cell of the HUD is a button ("gold v"). It opens a sheet over the dock:
  "Train every tower one level   · N towers · +N points ·  coin sum"
  "Train as far as the gold goes · lowest towers first · +n levels · coin sum"   (repeat: take the tower with the
   lowest level that is under 40, buy one level, until the next level cannot be paid)
  "Nothing is spent until you tap. Each level is one point on that tower."
Both are plain loops over fight.train; a level-up through training shows "+n" on the tower as any other.

2.5 Targeting ("Aim")
The button shows the current mode by its short word. Each weapon has three usual modes, its own default first:
  Gunner  First, Weakest, Fastest         Cannon  Crowd, First, Armoured     Missile Crowd, Strongest, First
  Railgun Strongest, Armoured, First      Arc     First, Shielded, Crowd     Beam    Strongest, First, Shielded
  Plasma  Shielded, Crowd, First
  (a proposal: the game designer should confirm the three per weapon; Crowd only where the fight offers it.)
All nine: a 3 x 3 grid of 46 px buttons with the game's target marks, a star on the three usual ones, and a
switch "Also set my other N <weapon>s". A new tower starts on the mode the player chose last for that weapon in
this run (else the weapon's default). The current mode is in the panel's head or on the button at all times.

2.6 Placing, moving, selling
Tray: seven buttons in one row (grid of 7, 50 x 53 at 390 px): picture, short name, price. All seven look alike
(Plasma's rose-pink name and dot, a "new weapon" marker, were taken out on the owner's word, 16 December 2026).
DRAG (as today, plus): free pads lit; the tower stands 52 px above the finger and snaps to the nearest free pad
within 1.3 tiles; at the pad: the tower, its range ring (green, dashed), THE LANE INSIDE THE RING LIT IN GOLD,
and a label above the tower "<Weapon> · <price> gold · reaches N lane tiles" (N = lane length inside the ring,
rounded). While a weapon is dragged the tray is covered by one zone "Bring it back here to cancel" (dashed
red; "Let go to put it back" while the finger is over it). Off a pad: "Not here: use a lit pad". Letting go on a
pad places; anywhere else nothing is spent.
TAP: a tap on a weapon puts it "in the hand": its button gold, pads lit, NO ghost anywhere. The bar says
"<Weapon> · <price> gold" and "Done".
  A and C: a tap on a pad shows the tower there with ring, lit lane, and a bubble "Place · <price>" (44 px)
           over it with "reaches N lane tiles"; a tap on the bubble or the same pad again places. The weapon
           stays in the hand for the next tower while the gold lasts.
  B:       a tap on a pad places at once; a message "placed for <price> gold" carries UNDO for 5 seconds (the
           tower goes, all gold comes back, the price steps back). The weapon stays in the hand.
A tap on a tower while a weapon is in the hand selects that tower and ends placing (as today).
MOVE: pads lit, bar "Move <weapon> · <fee> gold · Cancel". A/C: tap a pad for the preview and "Move here ·
<fee>"; B: the tap moves at once, with Undo.
SELL: the row (A, C) or the tag (B) turns into "Sell <weapon> for <n> gold? Its levels and points are lost."
with Sell (red) and Keep where the tap came from.

2.7 Phone rules kept everywhere
Touch targets at least 44 x 44; text at least 11 px; the HUD (pause, wave and timer, gate, gold, speed) always
visible; nothing new at the very top except the gold button, whose sheet opens at the bottom; safe area at the
bottom added to the dock as today (--sab). Messages go to one line under the HUD, never over the dock.


3. DIRECTION A: "CARD, THEN SHEET" (recommended)
-------------------------------------------------
Idea: the dock becomes the tower. The board is never covered by the first tap.
A tap on a tower: the dock (same height as today, 109 px + safe area) shows the CARD:
  Row 1, 46 px:  picture 44 x 44 | name block | Next (58 x 44, only when needed) | close 44 x 44
                 name block line 1: "<Weapon> · <form or 'no form yet'> + <second weapon>" 14 / 12 px
                 line 2: "Lv N · <damage a second> dmg/s · (dot) firing | waiting" 11.5 px; under it the
                 experience bar, 3 px. Picture and name block open the skills as well.
  Row 2, 48 px:  six buttons, always these, always in this order:
                 Skills 98 px | Train +1 | Max | Aim | Move | Sell (each (378 - 98 - 20) / 5 = 52 px)
                 Skills is gold with "*N Skills" and the reason on line 2 ("Form ready", "4 points to spend",
                 "3 element points", "Element ready") when the tower needs something; plain "Skills / Lanes,
                 form, element" otherwise. No upgrade button on the card.
A tap on the same tower, on the ground or on close: the card goes, the dock is the weapons again.
A tap on another tower: the card changes to that tower.
SKILLS: a tap on Skills opens the DRAWER above the card: the tabs and content of 2.3, about 280 px tall, sliding
up over the lower part of the board (220 ms). The card stays where it is; Skills reads "Close / the skills".
The fight goes on; HUD and the top third of the board (about 150 px at 390 x 590, 320 px at 390 x 760) stay in
view. If the selected tower would be under the drawer, the board picture slides up just enough to show it above
the drawer (camera offset = tower's y + 22 px - visible height, at most the drawer's height) and back when the
drawer closes. The drawer stays open while the player goes on with Next or taps another visible tower.
AIM: a tap on Aim turns row 2 into: back (44) | the three usual modes (icon over word, the current one lit) |
"All nine" (64). A tap on a mode sets it and brings row 2 back. "All nine" opens the drawer with the grid of
2.5; a tap sets and closes.
TRAIN, MAX, MOVE, SELL: as 2.4 and 2.6, in place.

4. DIRECTION B: "TAG ON THE TOWER"
----------------------------------
Idea: the actions appear at the tower; the dock never changes (wave bar, Call now and weapons stay).
A tap on a tower: a TAG of 262 x 86 px beside it, above the tower if there is room (top = tower y - 1.22 S grow -
86 - 8), else below (tower y + 0.62 S + 10); x = tower x - 131 clamped to the board with 4 px margin; a small
pointer shows which tower it belongs to.
  Line 1, 22 px: "<Weapon> Lv N · <dmg/s> · firing | waiting"
  Line 2:        five buttons 48 x 48: Skills (gold "*N" when needed) | Train (tap +1, hold repeats) | Aim (one
                 tap = the next of the three usual modes, three dots show which; hold = all nine) | Move | Sell
A tap on the tower again or on the ground closes the tag. The tag lies over neighbouring towers: to select one
of them the player closes the tag first (its weak point on a full board).
SKILLS: a sheet from the bottom over the dock, about 300 px: a head (picture, name, "Lv N · dmg/s · reason",
Next, close) and the tabs and content of 2.3. The tag hides while the sheet is open. The board slides up as in A.
Placing and moving by tap act at once with Undo (2.6).

5. DIRECTION C: "TOWER PAGE"
----------------------------
Idea: a tap opens the tower's whole page under the HUD; the fight waits (the HUD shows "paused").
Page, 545 px under the 45 px HUD, no scrolling:
  Top 44 px:     "< Fight" | name, form + second weapon | chips "*N" and "gem N"
  Hero 72 px:    picture 92 x 72 | "Level N · kills · aims <mode>", experience bar | four tiles: dmg/s, reach,
                 spent, sells for
  Tabs + content of 2.3
  Actions 46 px: Train +1 | Max | Aim | Move | Sell (Aim shows the grid of nine in the content area)
  Roster 46 px:  "< Tower" | "* Next to spend >" (gold while another tower needs something) | "Tower n/N >"
Move closes the page and lights the pads; Fight closes the page; the fight goes on.

6. TAPS (a hold counts as one touch)
------------------------------------
                                         today              A            B            C
Spend 3 points in one lane               4 (no names)       3            3            3 (with "back")
The same on the next tower               4                  2            2            2
Give a tower its form                    5 + scroll, paused 4, running   4, running   4, paused
Train one tower as far as gold goes      2 + 2 swipes       2            2            3
Train all 22 towers one level            44 + 22 swipes     2            2            2
Change what a tower aims at              3 + 1-2 swipes     3            2            4
Place a tower                            1 drag / 3-4 taps  1 / 3 (2)    1 / 2 (1)    1 / 3 (2)

7. RECOMMENDATION
-----------------
Build A. It answers "I don't see all actions" most directly: six buttons in fixed places under the thumb, the
board uncovered on the first tap, the points spent in the tower's own sheet while the fight goes on. Take B's
placing by tap (at once, with Undo). Keep the rule "open on what is ready" (2.3) in every case.
B fails on a full board (the tag covers the towers to tap next, and is far from the thumb for towers at the
top). C stops the game on every tap.

Decisions for the owner: (1) A, B or C; (2) a one-tap "next step" button on A's card (saves one tap a tower,
puts one upgrade button back at the bottom; recommended: no); (3) the fight goes on or waits while the skills
are open (recommended: goes on, keep the setting); (4) placing by tap: preview and Place, or at once with Undo
(recommended: at once with Undo).
Smaller ones decided here: marks at 11 px; three usual aim modes per weapon; Train all behind the gold;
nothing spends by itself.


8. FILES OF THE GAME EACH PART TOUCHES (paths under src/rpg)
-------------------------------------------------------------
Marks on towers (2.1)      view/view.ts (the badge pass after the towers: level pill, the points dot ->
                           tabs; draw after all towers; CSS px sizes), view/elements.ts (drawTowerBadge size;
                           the element tab and the "ready" gem), ui/shape.ts readyChoice and ui/common.ts
                           elementReady and model elementPoints as the sources.
Remove the points button   game/overlays.tsx (PointsChip, Stage; advice() text about "the star at the top
                           right"), game/game.css (.rg-top, .rg-chip), game/dock.tsx (PointsPrompt can stay
                           for the first three waves or go: the tab on the tower replaces it), board.tsx
                           hint texts ('level', 'full').
Next (2.2)                 game/store.ts (a helper next to selectTower), used by the card / sheet / page.
The card (A)               game/dock.tsx (TowerPanel, ScrollRow, LaneButton, ElementButton, quickCopy, READY
                           go; the card comes), game/game.css (.rg-panel, .rg-p-*), game/target.tsx (the
                           three usual modes, the grid of nine, "also set my other"), game/store.ts (signals:
                           skills open, tab, aim row; lastAim per weapon in Run, like copyLead).
The skills (2.3)           ui/build.tsx (LaneRow / BarRow, Forms, Second, Synergy re-cut into tabs and the
                           two-line row), ui/element.tsx (ElementRow, the branch rows), ui/host.tsx and
                           ui/tower.tsx (the tabs; what of the Tower tab moves to the card and what stays
                           behind "More"), ui/build.css, ui/element.css, game/screens.tsx (openScreens,
                           makeHost: the same host, shown as a drawer; syncPause must not pause for A and B
                           unless the setting says so), game/store.ts (choosingHolds).
Board slide under a sheet  game/board.tsx (after select / open: view.panBy or a camera offset), view/index.ts
                           and game/view.ts (BoardView: a pan that works at zoom 1; a board-to-screen
                           function for labels at a tower or pad, the inverse of pointAt).
Hold to repeat             one small hook used by the plus buttons and Train (pointer capture on a stable
                           element; 420 ms, then 170 ms).
Training (2.4)             game/dock.tsx (two buttons), game/hud.tsx (the gold cell as a button),
                           game/overlays.tsx (the gold sheet), loops over fight.train / trainQuote (sim
                           unchanged; an optional FightCommands.trainAll in sim/contract.ts and sim/fight.ts
                           if one command is wanted for saves and replays).
Placing (2.6)              game/dock.tsx (Tray: seven columns; PlaceBar; the "bring it back" zone),
                           game/board.tsx (chooseWeapon without bestTile's ghost; tap rules; DragChip;
                           confirmGhost), view (ghost(): the lit lane inside the ring; the label and the
                           Place bubble as HTML over the stage), game/store.ts (an undo slot with a 5 s
                           life), sim/contract.ts + sim/fight.ts (a full-refund "take back" of the last
                           placed tower within 5 s, and of the last move), contract.ts WEAPON_IDS (Plasma).
Move, Sell                 game/dock.tsx (MoveBar, the confirm row), game/board.tsx.
Wave bar                   game/waves.tsx unchanged; in B it stays visible with a tower selected.
Screen edges at 390 x 760  view (keep half a tile of margin at the sides so that towers in columns 0 and 9
                           and their marks are not cut: F13).


9. WHAT THE PROTOTYPE FAKES
---------------------------
One still picture of the real empty board (QA build, 390 x 590, device scale 3) with towers drawn as pictures
composed from the game's own board atlases (base + head + second-weapon hardware, one facing). Enemies are the
Grunt's own walk frames moving along the real lane and vanishing; no damage model, no leaks, no bosses. Gold,
damage a second, kills, prices (x 1.25 a tower), training cost (60 x 1.12^(level - 3)), the rate of level-ups
and sell / move fees are stand-ins. Names and texts of lanes, forms, upgrades, pairings, synergies and elements
are the game's data (snapB1); Plasma's line, forms, upgrades and pairings are placeholders from the Plasma
preview. Element branches are simplified to "next rank in order" bars (ranks 3,1,3,3,1; the keystone costs 3).
Not in the prototype: zoom and pan, the enemy card, the wave panel, changing or removing an element, starting a
tower over, copying a build, the full stat sheet, the damage meter, sound, saves.
```

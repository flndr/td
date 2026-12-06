# Site playtest 2: Age of Defense website as a first-time phone visitor

Reviewed on 2026-12-06 at https://flndr.github.io/td/ with Chromium (Playwright) in a touch phone context at 390 x 590 (the main target), 360 x 520 and 390 x 844, and with a mouse at 1280 x 800. Every page in the menu was opened, its controls were tapped, a run of play/ was started and lost, and a wrong address was tried. Screenshots are in `/tmp/claude-0/s/158573741181/scratchpad/sitereview/shots/` (written below as `shots/...`). Game balance and the design of masteries and combinations were not judged.

Note: the site was redeployed while I was reviewing (the lab showed build 033817bca on one load and 3126f4af1 on a later one; other pages show 6ef098a49 and 0cf2e9af9). The findings below were all reproduced on the later builds.

## Summary: the five most important findings

1. **The "Full rule" and "On the sheet" texts on masteries/ still describe the old tower game.** Open any mastery, then open "Full rule". Command (#rally) says "For each family among the towers it boosts... Snare, Plague, Marksman, Bombard, Storm, Shooter, Treasury", "Stone tower next to Future Rally: x3.5", "Nothing for towers of its own age or newer", "Tricks: 0" and "All 0 towers: +18%". Salvage talks about "age steps", "Prototypes", "Wonder" and "a free epic perk". This contradicts the rest of the site (one machine, eight masteries, three ages). Major. `shots/ma_rally_relay.png`, `shots/ma_rally_stone.png`
2. **classic/ is a dead end.** It has no link back to the website: not on its title screen and not in its pause menu (only Restart and Quit to title). The in-app viewer often has no back button, so a visitor who taps "Play the classic game" cannot get back. play/ has a "Website" link on the title, pause and game-over screens; classic/ needs the same. Major. `shots/p390x590_classic__first.png`, `shots/cl_pause.png`
3. **On short screens the tree/ page leaves little room for the tree.** At 360 x 520 the site bar, the level/points bar, the five view tabs, the mastery chips and the age bar fill the top ~270 px, and the bottom bar takes ~60 px. That leaves about 190 px for the tree. On first load a hint ("This is the preset Signal Gun...") covers most of that for several seconds. At 390 x 590 about 265 px is left. The chips do collapse once you scroll inside the tree, which helps. Major on short screens. `shots/p360x520_tree__first.png`, `shots/p390x590_tree__first.png`
4. **Wording that reads like an internal review tool rather than a page for players.** Combinations has "Designers' favourites", "28 of 28 pairs written", "More ideas, not built yet · star what you like" and "Copy my picks". The confirmation reads "Copied 1 pair: paste it into the chat". The lab's Share says "Link copied. Paste it into the chat." The lab's footer talks about "the game's own place, level, node and item calls" and "the numbers... the replay prints", and its header shows build and simulation hashes. A player has no chat to paste into. Minor. `shots/c_copy.png`, `shots/l3_copylink.png`, `shots/lab390_02.png`
5. **Many touch targets are under 44 px, mostly on the landing page hero.** Examples:
   - Landing: frame buttons are 73 x 34; the eight mastery icons are 41 x 44 (38 x 44 at 360); the example-build chips are 40 px tall; at 360 px "Play the classic game" is an 18 px tall text link.
   - Site bar: the PLAY button is 72 x 40.
   - machine/: the "4 more figures" and "abilities" expanders are 32 px tall, and the "The 8 masteries · The combinations" links are 20 px tall.
   - lab/: Duplicate is 79 x 34, and the lane badges in Compare are 26 x 26.
   - enemies/: the inline links are 22 px tall.

   Also, the hero's eight mastery buttons are icon-only, so a newcomer cannot tell which icon is which mastery before tapping. Minor. `shots/p390x590_home_first.png`, `shots/h_third.png`

Count by severity: **0 blocker, 3 major, 13 minor, 8 polish.**

## Findings by page (most severe first)

### masteries/

- **Major: the rule texts use the old tower game's words.** Viewport 390 x 590. I opened masteries/#rally (Command), #treasury (Salvage) and the others, and expanded "Full rule". What happened:
  - The texts say "towers", "family", "Rally", "Snare", "Plague", "Marksman", "Bombard", "Storm", "Shooter" and "Treasury".
  - Some describe old mechanics: "Stone tower next to Future Rally", "age gap", "age steps", "Prototype", "Wonder", "free epic perk", "every boosted tower".
  - Some "On the sheet" lines show "Tricks: 0" and "All 0 towers: +18%".

  Expected: the machine's words (machine, weapon, mastery, Command, Cryo...) and the three ages. The short lines above each rule are already correct ("Every machine on the board gets half its boost"), so the long rule contradicts the short one right below it. `shots/ma_rally_relay.png`, `shots/ma_rally_stone.png`
- **Polish: deep links use the old family names.** Tapping Cryo goes to #snare, Arc to #storm, Salvage to #treasury, and so on. Combination links are #treasury+storm or #storm%2Bsnare. The names show up in every shared link. Expected: #cryo, #arc and so on (the old ones can keep working as aliases).
- Works: the deep link masteries/#storm opens Arc directly. The search works ("poison" lists Chem grades and paths; nonsense shows "Nothing found."). Compare (#compare=storm,treasury) and "Arc in the tree" land on sensible states. The ‹ Gun / Cryo › stepper works.

### classic/

- **Major: there is no way back to the website.** Viewport 390 x 590. On classic/ I looked for a link on the title screen, started a run and opened Pause. The page has no `<a>` element at all, and the pause menu only offers Resume, Plan, Restart and Quit to title. Expected: a "Website" link as on play/ (title, pause and game-over screens). `shots/p390x590_classic__first.png`, `shots/cl_pause.png`
- **Minor: it does not say that it is the old game.** The title screen looks the same as play/ ("AGE OF DEFENSE", Play, Upgrades). Only the subtitle "Hold the gate from the Stone Age to the Future" hints that it is different, and the browser tab title is "Age of Defense" for both. Expected: a "Classic" label on the title card and in the tab title. `shots/p360x520_classic__first.png`
- Works: it loads fast enough and plays. Being the old game, it uses Stone/Bronze/Medieval and tower names, which is fine there.

### tree/

- **Major: little room for the tree on short screens.** See summary item 3. At 360 x 520 the first view shows about two rows of nodes, with the hint toast over them. Expected: the site bar hides on this page (or on scroll), and the hint sits above the bottom bar without covering the nodes. On desktop the same hint covers the lower-right corner of the Machine card. `shots/p360x520_tree__first.png`, `shots/d1280_tree__first.png`
- **Minor: the Combos and All lanes views say a machine runs exactly two masteries.** Combos says "A machine runs two masteries." All lanes says "A machine runs two of them." Everywhere else the site says "two at most", and the presets include one-mastery machines with Focus (Thousand Rounds, Deadline). Expected: "at most two". `shots/t390_tab_All_lanes.png`
- **Polish: grammar.** The legend says "Future Age: grades VI". The landing page has the same legend, and its Neural frame card says "grades VI". Expected "grade VI".
- Works:
  - Changing the level with + and − works. − stops at the points already spent and is greyed there.
  - The node window is clear. Rifled Barrels showed "Can buy now", the cost, "Damage per second 3,028 → 4,113" and "Gun III, was Gun II", with a large Buy button. After buying, the same window turns into Refund with the same before/after.
  - Undo and Reset work. Reset shows "Removed all 9 nodes and every item: the points are back" with an Undo button.
  - Presets → "Watch it build" animates Whiteout node by node, with a Skip button, and ends on a short card ("Its sheet" / "Look around").
  - Share shows text, a code and a link, plus a Load box.
  - The Machine and Items views read well, and an item window shows before/after on this machine ("Damage per second 2,502 → 3,003").
  - The URL follows the build (#AOM1...).

### combinations/

- **Minor: the page reads like a design-review tool.** See summary item 4: "Designers' favourites", "28 of 28 pairs written", "More ideas, not built yet · star what you like", and "Copy my picks", which confirms with "paste it into the chat". If this is meant for the owner, it could sit behind a flag. If it is meant for players, "chat" should go and the sentence should say where to paste. `shots/c_copy.png`, `shots/c_dialog_scroll.png`
- **Minor: a sticky bar plus the site bar fill a quarter of a short screen.** At 390 x 590 the sticky search/filter bar (106 px) sits under the 52 px site bar, so 158 of 590 px are fixed. The mastery filter buttons are 43 px wide at 360 px. `shots/comb360_03.png`
- Works:
  - Tapping a pair opens a clear sheet: the two masteries, an image per frame, the description, three combination nodes with grade and age, a "Try this pair in the tree" link, and "Back to the grid". The link opens the tree with that pair at level 40.
  - Deep links (#treasury+storm) open the sheet.
  - Search highlights the matched word ("freeze": 7 pairs) and says when nothing matches ("No pair mentions 'zzzz'").
  - The Lance filter shows its 7 pairs with "Show all".
  - The star works and the picks counter goes to 1.

  `shots/c_search_freeze.png`, `shots/c_filter_lance.png`, `shots/c_star.png`

### lab/

- **Minor: developer wording.**
  - The header shows "build 3126f4af1 · sim 5d47bb53".
  - The footer says "Machines are built with the game's own place, level, node and item calls" and "the same numbers the lanes reach at their end and the replay prints".
  - Share says "Link copied. Paste it into the chat."

  `shots/lab390_02.png`, `shots/l3_copylink.png`
- **Minor: "Overdrive" means two different things.** Under Mods, "Overdrive: x1.08 tower damage per level" is a permanent upgrade, and it still says "tower". On machine/, "Overdrive" means levels bought past the age cap. `shots/l390_mods.png`
- **Minor: two sheets can stack.** In the machine editor I picked Command as the second mastery, which opens the "Signal Mast" buy sheet. Tapping the editor's "Lab" button then opened the "Lane 1: this machine" actions sheet under it, with both on screen at once. `shots/l390_back_lab.png`
- **Polish: small cues.**
  - The Compare metric row (Damage, DPS, Kills, Leaked, Dmg/gold, Gold, Clear time) is cut at "Gol" on the phone. It scrolls, but the cue is weak.
  - On desktop the tip still says "Tap a machine".
  - The lab has no meta description.
- Works:
  - The tip is clear and can be dismissed.
  - Tapping the machine on a lane opens the full tree editor, with the two lanes' results pinned at the top. After a change, Compare updates at once (here lane 1 went from 394M to 311M, −52%).
  - "Run to end" finishes both lanes, and the button becomes "Again".
  - Compare shows damage, DPS, kills, leaked (with hp), gold and damage per gold, plus a per-mastery split.
  - "Copy setup" gives a readable text plus a code. "Copy link" gives a URL that, opened in a fresh browser, restores the same wave and builds.
  - Wave − and + work.

### landing page

- **Minor: touch targets.** See summary item 5 (hero frame buttons 34 px tall, mastery icons 38–41 px wide, example chips 40 px tall, "Play the classic game" 18 px tall at 360). `shots/p390x590_home_first.png`
- **Minor: the hero's mastery buttons are icons without names.** The eight icons under the machine show no text. You learn which one is Gun only after tapping. `shots/h_third.png`
- **Minor (desktop): the example-build chip row hides four of its ten builds.** In "You can never have it all" at 1280 x 800, only Signal Gun to Dynamo are visible. Permafrost, Switchboard, The Depot and Four Short sit off to the right. The row has no scrollbar, and the mouse wheel does not scroll it, so a mouse user cannot reach them. `shots/d_chips.png`
- **Minor: "Compactor" is two different things.** It is the name of a combination (Salvage + Mortar) on the landing page and combinations/. It is also the name of a Rare Salvage item on machine/ and the landing page's item list. `shots/m_gate_plating.png` (item), `shots/comb390_01.png` (combination)
- **Polish: one link sits just below the fold.** At 360 x 520 the "Play the early preview" link ends at 523 px, just under the first screen.
- Works:
  - The first screen says what the game is ("A tower defense for your phone with one tower: the machine"), shows the machine and offers "Explore the tree", "Open the lab" and Play.
  - Frame buttons swap the art.
  - Picking two masteries names the pair, and a third replaces the first, as machine/ explains.
  - The combination strip snaps.
  - The phone menu fits at 360 x 520 and includes the "More" group (Combinations, Enemies, Leaderboard, Classic). On desktop, More opens with short descriptions and closes on an outside click.
  - All links resolve.

### machine/

- **Minor: Gate Plating is filed as a fitted Rare item.** It appears among the Rare items under "Items: Fitted to one machine... work for it alone", but its text says "Use it: the gate gains 25 strength at once". The tree's Items view files it separately as "Used at once" (Rare 8 + 1), while machine/ counts Rare 9. `shots/m_gate_plating.png`, `shots/t390_tab_Items.png`
- **Minor: small touch targets.** The "more figures" and "abilities" expanders are 32 px tall, and the "The 8 masteries · The combinations" links are 20 px tall.
- **Polish: wording.**
  - The Echo Chamber item window ends with "...count for every 'every Nth shot' tier and synergy, as before". "As before" reads like a changelog. `shots/m_item_echo.png`
  - The page's meta description calls the machine "an AI machine you augment and upgrade", while the page says "learning machine".
- Works:
  - Frame and mastery taps update the pair name ("Blight Battery · Dirty shells...") and the caption.
  - Picking no mastery shows "The bare chassis. Mount a mastery."
  - The levels, points, cap, Focus and Overdrive cards are clear and consistent with the tree (cap 20/40/60, pair 82–91 points).
  - The example machines switch the character sheet.
  - Tapping an item shows its before/after on that machine.

### play/

- **Minor: the item offer is confusing for a moment on short screens.** At 360 x 520 the offer animates in over the HUD, and its "LEVEL 2" title briefly overlaps the NEXT pill. The heading "Level 2" also means the player level, while the board is full of machine levels, and the pause and game-over screens add "Level 1" / "Your level". A newcomer may read it as the machine's level. Expected: "Player level 2" or "Rank 2". `shots/p6_360_offer.png`, `shots/p8_360_offer.png`
- **Polish: cryptic setting labels.** The title, pause and game-over screens show "Items BADGE" and "Panels PAUSE". The aria-labels explain them ("Open item picks automatically: off"), but the visible labels do not. `shots/p7_390_paused.png`
- **Polish: tab title and meta.** The tab title is just "Age of Defense" (the same as classic/), and there is no meta description.
- Works:
  - The title screen fits at 360 x 520.
  - The first hint ("Tap Machine, then a tile") is right. Placing a machine costs 100, and the next one is announced at 150.
  - Tapping a machine pauses the game and opens a clear panel: level-up with what it buys, "Saving for", Aim, Tree, Sheet, Build, Copy, Move, Sell. Everything fits at 360 x 520.
  - Tree opens the same tree as the site, with the starter build guide.
  - The item offer explains the stash, "Fit to a machine now" shows before/after on the machine ("Damage per second 345 → 387"), and it confirms "Precision Gyro fitted to Gun".
  - Pause offers Resume, Plan, Restart, Quit to title and "Website · your run is kept".
  - "The gate has fallen" shows the stats with Again, Upgrades, Title screen, Leaderboard and Website.
  - No console errors.

  `shots/p3_machine_open.png`, `shots/p4_360_leveled.png`, `shots/p7_390_end2.png`, `shots/p7_360_end2.png`

### enemies/

- **Minor: the sticky bars take a lot of a short screen.** At 360 x 520 the site bar plus the sticky wave bar take 122 px, and the wave bar truncates its own line ("Champion in 9 · boss i…"). The inline "machine" and "Lab" links in the intro are 22 px tall. `shots/en360_03.png`
- Works: the page makes clear that this is the machine game's world (an Industrial → Modern → Future banner). The wave picker, slider, jump buttons, boss chips and age chips work. The enemy cards are readable and name the masteries that counter each kind.

### leaderboard/

- **Minor: it is a local board under a shared-sounding name.** It is called "Leaderboard" and says "Add your name... goes on the board", but it only ever holds this browser's entry. The note "Kept in this browser for now... A shared board for everyone comes later" is at the bottom. Expected: say "on this device" near the top, or call it "Your best runs" until the shared board exists. `shots/lb390_00.png`, `shots/lb_added_scrolled.png`
- Works: after a lost run it showed wave 15, Industrial, 1 machine, Gun. Adding a name works ("Tester is on the board with wave 15"), and "Remove my entry" and "Clear the board" are offered.

### towers/ and the 404 page

- No problems. towers/ says clearly that the towers became masteries and links to Masteries and the Classic game. A wrong address returns a real 404 status with a styled page, Home and "Explore the tree" buttons, and links to every page. `shots/tw390_00.png`, `shots/nf390_00.png`

### Site-wide

- No sideways page scrolling on any page at 390, 360 or 1280 width. The wide elements I found are all inside horizontal strips meant to scroll.
- No console errors and no failed requests, apart from the expected 404 of the wrong address.
- Every request went to flndr.github.io. No other hosts.
- **Polish: build stamps differ between pages** (6ef098a49 on the landing page, 3126f4af1 or 033817bca on the lab, 0cf2e9af9 on the leaderboard). This is harmless, but a visitor comparing pages may wonder.

## Transferred size of each page's first load (390 x 590, empty cache)

| Page | Transferred | Requests | Biggest items |
|---|---|---|---|
| / | 523 KB | 18 | machines-screen-panel.webp 179 KB |
| machine/ | 655 KB | 25 | |
| masteries/ | 523 KB | 25 | |
| tree/ | 352 KB | 7 | page bundle 219 KB |
| combinations/ | 124 KB | 4 | |
| lab/ | 605 KB | 8 | page bundle 273 KB, future units 194 KB |
| play/ | 951 KB | 12 | page bundle 385 KB, board 252 KB, units 158 KB |
| classic/ | 967 KB | 8 | page bundle 385 KB, art 255 KB + 255 KB |
| enemies/ | 921 KB | 19 | future boss art 340 KB, units 158 KB |
| leaderboard/ | 109 KB | 10 | |
| towers/ | 37 KB | 7 | |

Every page reached `load` in under 1.2 s here. Nothing is alarming. enemies/ is the heaviest information page (921 KB) because it loads the boss and unit art of all three ages up front, so it could load the later ages lazily.

## Works well (keep it)

- **Clear message:** the one-machine message is consistent across pages, and the number of masteries a machine runs reads "at most two" on every page except the two tree views noted above.
- **Before/after numbers:** these appear everywhere it matters (node window, item window, lab Compare, the play item fit), which makes the site trustworthy.
- **Navigation:**
  - The phone menu fits a 360 x 520 screen and shows the main pages with a one-line purpose each.
  - The desktop bar with its More group is tidy.
  - play/ always offers a way back to the website.
  - The 404 page is helpful.
- **Sharing:**
  - Tree and lab share links restore the exact state.
  - The tree's Reset is safe because of Undo.
- **Play on a phone:** the in-run machine panel and item flow are well laid out for one hand at 360 x 520, and opening a panel pauses the game.
- **Technical health:** no console errors, no third-party requests and no sideways scrolling.

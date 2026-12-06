# Playtest of the live site 1: https://flndr.github.io/td/ (build bfa165b04, 2026-12-06)

Tester: independent agent. I used the live site only, with headless Chromium (Playwright) through the container proxy. I tested an iPhone-sized touch screen (390x844 @2x), a small phone (375x667), a tablet (820x1180), a landscape phone (844x390) and a desktop (1440x900). The game board and the Lab were driven with `touchscreen.tap`. Screenshots are in `/tmp/claude-0/s/158573741181/scratchpad/sitetest/` (all paths below are absolute).

## Verdict

The site is in good shape for a first launch. The menu works, no page scrolls sideways, every picture loads, and there are no console errors or failed requests on any page. Every request goes to flndr.github.io. Deep links work on Towers, Enemies and the Lab, and the browser back button works. The Lab's Share link and Share code both rebuild the same setup in a fresh browser. The game itself works by touch: building, perks, upgrades, Advance with an ability pick, sell, Continue, game over, and the rotate-your-phone screen in landscape.

**I found no blockers.** There are six majors:
- The leaderboard gives every name typed on the device the same best run.
- Continuing a saved run throws away everything bought since the wave started.
- Nothing in the game leads back to the website.
- "Lab" means two different things.
- In the Tower Lab on a phone, the tower editor's header sits under the site's top bar.
- No page has an icon or a link preview.

## Findings by severity

### Blocker

None found.

### Major

**M1. Leaderboard: every name gets the device's best run, Update adds a new row instead of renaming, and nothing can be removed.**
- Page: Leaderboard (and the board on the landing page). Size: iPhone 390x844.
- What I did: played one run (gate fell at wave 12). Then I added the name `<img src=x onerror=alert(1)>…`, pressed Update with `WWWWWWWWWWWWWWWWWWWW`, then pressed Update with `👨‍👩‍👧‍👦🦖 Dino 👑🔥`.
- What happened: the board shows 3 rows, and all three say wave 12 / Stone, although only one run was played. The button changes from "Add" to "Update", but Update adds a row instead of renaming. There is no way to delete a typo or an old name. Later I played to wave 21: only the current name followed (21), and the other two stayed at 12 forever.
- Why it happens: `LocalLeaderboard.submit` in `src/site/shared/leaderboard.ts` submits the device's best for whatever name is typed.
- Expected: one entry per device that gets renamed. Or, if several people share a phone, each name keeps only the runs played under it. Either way there should be a way to remove an entry.
- Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lb05-long.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lb06-emoji.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lb08-follow.png`
- What works: HTML in a name shows as plain text (no element is created). An empty or blank name gives "Type a name first." The board survives a reload. The page clearly says "Kept on this device for now … A shared board for everyone comes later."

**M2. Continue loses everything bought since the current wave started.**
- Page: Play. Size: iPhone.
- What I did: tapped Continue, built a Shooter and bought 2 Damage upgrades (gold 236 → 95), then reloaded the page and tapped Continue.
- What happened: the gold was back at 236, the new tower was gone and Damage was back to Lv 0. I saw the same loss of 5 upgrades in another session.
- Why it happens: `persistRun` saves only the snapshot from the start of the wave, even on `pagehide` and `visibilitychange`. The between-waves moment is exactly when players spend, and iOS often reloads a tab that was in the background.
- Expected: purchases made between waves survive a reload. At minimum, the "Run restored: wave N starts over" note should say that purchases since then were lost.
- Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/g14-after-reload.png`

**M3. No way from the game back to the website.**
- Page: Play (title screen, pause menu, game over). Sizes: iPhone and desktop.
- What I did: looked for a link to Home, Towers or Leaderboard.
- What happened: there is no site menu or link anywhere in the game. The only exits are "Quit to title" and "Title screen", which stay inside the game. On desktop the game sits in a phone-width column with no site navigation either. The only way out is the browser's back button. The other direction works: every site page has a Play button in the top bar and a Play entry in the menu.
- Expected: a small "Site" or "Home" link on the game's title screen, pause menu and game-over card. The game-over card could also point to the leaderboard.
- Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/pg-iphone-play.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/g19-pause.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/g05b.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/x-play-desktop.png`

**M4. "Lab" means two different things.**
- Pages: site menu and landing page vs the game. Size: iPhone.
- What happened: the site's "Lab" (menu text: "Test towers side by side", also called the Tower Lab) is the tower test page. The game's big purple "LAB" button on its title screen and game-over card opens something else: permanent upgrades paid in shards. A player told "open the Lab" will land in the wrong place.
- Expected: different names, for example "Upgrades" or "Shard upgrades" in the game.
- Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/x-game-lab.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/menu-lab.png`

**M5. Tower Lab: the tower editor's header is hidden under the site's top bar.**
- Page: Lab. Size: iPhone.
- What I did: tapped the tower in lane 1.
- What happened: the editor sheet's top is under the sticky site header. The tower's name ("Repeating Crossbow") is cut off and the close ✕ is half covered. Done and Remove at the bottom still work. The Enemies and Share sheets are placed correctly.
- Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lab-04-tower-tap.png`

**M6. No favicon, home-screen icon or link preview on any page.**
- Pages: all. Sizes: all.
- What happened: there is no `<link rel=icon>`, no `apple-touch-icon` and no manifest. `/td/favicon.ico` returns 404. No page has any `og:` or Twitter meta tags, so a link shared in iMessage or WhatsApp shows no picture. "Add to Home Screen" on iPhone would use a screenshot of the page as its icon (not checked on a real device).
- Expected: an icon set plus `og:title`, `og:description` and `og:image` (the hero picture would do).

### Minor

- **Wrong address shows GitHub's own 404 page.** `https://flndr.github.io/td/nope/` shows "Page not found · GitHub Pages", with no link back to the game, and it is laid out 980 px wide on a phone. Expected: a `404.html` with the site's header. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/pg-iphone-nope.png`
- **Lab wording is wrong for the chosen setup.**
  - The Enemies sheet always says "The same for all four lanes", even with 2 lanes: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lab-07-source.png`
  - The explanation under the results says "on a straight lane" while the U-turn shape is chosen: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lab-09-results.png`
- **Lab results show "CLEAR 50.3 s" for a lane that cleared nothing** (0 kills, all 653 enemies leaked, wave 60, U-turn). Expected "–" or "not cleared", which is the wording the copied text already uses. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lab-09-results.png`
- **Small tap targets on the Lab, all sizes:**
  - wave −/+ buttons are 44x24 px;
  - lane ✕ buttons are 44x30 px;
  - the Compare tabs (Damage/DPS/…) are 36 px high.

  The Lab page also turns off pinch zoom (`user-scalable=no`), which hurts because its stat labels are small.
- **Lab on desktop:** the stat labels are tiny (about 9 px) and the "Run to end" button stretches across about 1,100 px. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/x-lab-desktop.png`
- **Game: small tap targets on iPhone.** The tray's CANCEL button is 83x32 px; my first tap on its upper edge missed. The game-over "Title screen" link is small underlined text.
- **Game: wave numbers after Continue disagree.** The title screen says "Continue · Wave 2", the note says "wave 2 starts over", and the HUD shows "WAVE 1 / NEXT 2". Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/g11-panel.png`
- **Leaderboard: an abandoned run counts a wave that was never played.** I quit at the start of wave 21, which never began; the run is recorded as "Wave 21, Given up" and it sets the best wave.
- **Leaderboard: long or emoji names lose characters.**
  - The input's `maxlength=20` counts UTF-16 units, so `👨‍👩‍👧‍👦🦖 Dino 👑🔥` was cut to `👨‍👩‍👧‍👦🦖 Dino` before the page's own 20-character rule applied.
  - The name column cuts names to about 8 characters (`WWWWWWW…`) although the row has room.

  Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lb06-emoji.png`
- **Towers: the age row in a family hides "Future" completely at 390 px.** Five chips fit and the sixth sits off-screen with no peek, so the row looks like it has five ages. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/tw-from-home-bombard.png`
- **Towers: form links in the family cards are 24 px high** ("Gatling Gun", "Mint", "Tar Pit"…), tight for a thumb.
- **Enemies: very large numbers are hard to read.** The health chart uses "1Qa" and "1Qi", and at wave 150 a basic Rifleman shows "306B" health, while the strongest tower on the Towers page shows 454K per hit (Storm Lattice, Future, after 5 upgrades). Neither page explains how those relate: perks, abilities and levels past 5 make up the gap. A player comparing the two pages will think late waves cannot be beaten. Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/en-999.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/tw-deep_storm_future.png`
- **Titles and descriptions:** Play's title is just "Age of Defense" and it has no meta description; the Lab ("Age of Defense: Tower Lab") has no meta description either. Home, Towers, Enemies and Leaderboard all have both.
- **Two Play screens in a row.** The landing page's big PLAY opens the game's own title screen, which has another PLAY. It works, but it is a second title screen right after the first.
- **Landing text vs the Lab:** the landing page says "Four test lanes side by side"; the Lab opens with two (you can add up to four).
- **Page weight:** `play/` is a single 743 KB HTML file (233 KB gzipped); the page totals about 1.56 MB decoded. The Lab HTML is 451 KB (148 KB gzipped). The desktop home page totals about 1.13 MB. Nothing else is over 1 MB. There are no requests to any host other than flndr.github.io.

### Polish

- **Landing "Up close" gallery:** about 900 px of empty dark space below the first picture on iPhone, before "Eight families". Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/hs-02.png`, `/tmp/claude-0/s/158573741181/scratchpad/sitetest/hs-03.png`
- **Landing age cards:**
  - the round "1"/"2" badge covers the "Stone champion" label inside the screenshot;
  - the Stone and Bronze cards both show the same in-game hint line ("Armoured: Brutes and Wardens…").

  Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/hs-01.png`
- **Landing Lab preview:** the four tower tiles have flat grey bands on top that look unfinished. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/hs-08.png`
- **Leaderboard:** the divider line of the highlighted "(you)" row is misaligned. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lb06-emoji.png`
- **Towers compare:**
  - Storm shows "Targets per shot –" while the row above says "up to 5 targets";
  - the line "No ability picks" on every form card reads like the tower has no abilities.
- **Lab header:** the build line is cut with "…" on iPhone. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/lab-01.png`
- **Muted grey small text** ("Open from the start", Lab stat labels, footer build line) is readable on screen but at the low end of contrast. I took no measurements.

## What works

- **Menu (phone):** a bottom sheet with all six entries, each 44 px or taller. The current page is marked visually and with `aria-current`. It closes with Close, with Esc, and by tapping outside it; `aria-expanded` is updated. On tablet, desktop and landscape the links sit in the top bar with an underline on the current page. Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/sitetest/menu-home.png`
- **Layout:** no horizontal scroll on any page at any size; the two landing carousels use scroll snap on purpose. "How a run works" jumps correctly, and its text matches the game.
- **Pictures:** the hero, all six age screenshots and all tower pictures load; the lazy ones load as you scroll.
- **Towers:**
  - search works ("laser" finds Pulse Laser; "zzzz" says "Nothing called 'zzzz'");
  - `#storm/future`, `#compare=shooter.stone,storm.future` and `#shooter` all open the right place; an unknown hash falls back to the top of the page;
  - back steps through the hashes and then back to the landing page at the same scroll position;
  - no NaN, undefined, Infinity or negative numbers anywhere.
- **Enemies:** `#wave=60` opens wave 60. The 30/60/150 buttons update the hash, `#wave=999` clamps to 200, and the pictures and numbers load.
- **Lab:**
  - starts with 2 lanes; I added a third and fourth, after which "Add lane" disappears;
  - I edited family, age and levels, chose wave 60 with U-turn, and Run to end finished with a compare table;
  - Copy setup gives readable text plus an `AODLAB1…` code, and Copy link gives a URL. Both rebuilt the identical setup in fresh browsers;
  - a damaged link shows "The link could not be loaded: The code is damaged", and bad pasted text shows "No lab code found".
- **Game:**
  - tap-to-build with the tray (it stays armed for repeat builds), START, auto waves, speed control;
  - the perk sheet works;
  - Advance pick (a 3-path ability sheet with costs), then the "Advanced" card with tech unlocks;
  - selling an upgraded or advanced tower asks to confirm ("CONFIRM 1,210"); a plain tower sells in one tap, which is how the code is written;
  - "New run" asks "tap again" when a saved run exists;
  - the game-over card shows stats and NEW BEST;
  - landscape shows a clear "Rotate your phone" screen and holds the game;
  - the small phone (375x667) fits the board and the whole tray.
- **Leaderboard following:** after a better run (21), the current name's entry followed it on both the Leaderboard and the landing page.

## Verified vs not verified

**Verified (headless Chromium, touch emulation, live site):** everything listed above. That includes console errors and failed requests on all pages (none, apart from the expected 404), request hosts, page weights, titles and descriptions, icons and preview tags, the tap-target sizes I measured, and the leaderboard edge cases.

**Not verified:**
- **Needs a real iPhone or Safari:** safe areas and notch, Add to Home Screen, whether iOS actually discards the game tab (M2 makes that costly), clipboard prompts (I granted clipboard permission in Chromium), pinch zoom, and VoiceOver reading order.
- **Not covered:** sound; frame rate (no GPU here).
- **Only partly covered:** play beyond wave 21. I reached the Bronze tech by Advancing one tower, but not later ages or a natural game over after wave 12.
- **Not tried:** the in-game shard upgrades (only opened), the Lab "Mods" and "Custom stream", and ability Plans.
- **Unexplained:** once, the in-game Advance price for the Repeating Crossbow showed 2,000, but after a Continue it showed "Need 5,774 more", which means 8,000 at 2,226 gold. It may come from a perk that the restore undid (see M2); I could not confirm.

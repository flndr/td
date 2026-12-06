# Independent playtest 2 (2026-12-06, built page at commit 77f7dbd: the third published build, before the gate-strength and wave changes)

Saved verbatim by the lead from the playtester's hand-back. What was done about each finding is in `LEAD_NOTES.md`.

## Playtest 2: Age of Defense, built dist (fresh clone at 77f7dbd)

**Setup.** I made a fresh clone at `/tmp/claude-0/s/158573741181/scratchpad/playtest2/repo` and built it twice: the normal `dist/` (port 8741) and a `VITE_QA=1` build `distqa/` (port 8742, adds the `window.__td` hook). Both are served by a small Bun static server. Testing was in headless Chromium with a touch phone context at 390x844 (3x), 375x667 (2x) and 320x568 (2x). All actions were real touch input: `touchscreen.tap`, plus CDP touch events for drags. The hook was used only to read state, and to grant gold or tech or force a world age where I say so. Scripts (`a*.js`, `pb.js`) and logs are in `/tmp/claude-0/s/158573741181/scratchpad/playtest2/`; screenshots are in `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/`.

**Nothing found should stop a publish**, so I sent no early message. The ghost sell from playtest 1 is fixed on every row and at all three viewports.

## Findings, most harmful first

**1. Quitting a restored run before pressing START silently deletes it. Shards and best wave are never paid.** Sure.
- Steps: play to wave 3 or later, reload, tap CONTINUE, then Pause → QUIT TO TITLE → TAP TO CONFIRM.
- What happens:
  - The title shows plain PLAY. Shards, best and runs are unchanged.
  - Starting a new run overwrites the saved one at its next wave start, so the old run is lost for good.
  - Reloading before that shows "CONTINUE · WAVE 3" again, which disagrees with what the same session showed a moment earlier.
- Likely cause: `endRun()` returns early because the restored game is not `started`, and `toTitle()` builds a new game while `resumeRec` is already cleared.
- Expected: quitting either pays like losing at that wave, or keeps the run on offer as CONTINUE.
- At wave 80 this would cost a real reward. Scripts `a8b.js` and `a8c.js`; screenshot `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a8_title_after_quit.png`.

**2. A quick double tap on SELL defeats the new confirmation.** Sure.
- Steps: on an upgraded tower, tap SELL twice 100 ms apart. The tower is sold (3 of 3 viewports, `a5.js`).
- What does work:
  - A single tap turns the button into "CONFIRM 125".
  - The button reverts after 3 s, and a tap after that does not sell.
  - Tap, then CONFIRM after 600 ms, sells.
- The CONFIRM state appears under the finger and takes the second tap at once. The input guard does not cover it because no panel or sheet "opens".
- Expected: CONFIRM ignores taps for about 300–350 ms.
- Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a5_confirm_390.png`.

**3. The world-age banner says "MAMMOTH DEFEATED" when the Mammoth got through.** Sure; seen in both full runs.
- At wave 30, the board shows "-8 Mammoth got through" at the gate, while the banner over it reads "MAMMOTH DEFEATED · THE WORLD HAS ENTERED the Bronze Age".
- The banner's `defeated` text is set whatever happened to the boss.
- In the same frame, the HUD's "-8" sits on top of the gold diamond icon.
- Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/pb2x_banner_w30.png`.

**4. Perks AUTO does not actually open perks during play.** Sure for this build.
- AUTO opens a sheet only in a gap with no enemies alive. In my AUTO run (375 px, 3x) it opened at wave 1, then twice in the wave-3 gap, and never again in the next 60 s, while 7 perks piled up under the badge.
- Waves arrive every ~10 s at 1x even with hundreds of enemies alive, so gaps almost never happen.
- With BADGE: the first level-up opens by itself with a good explanation; then a pulsing badge with a count appears. Tapping it pauses the game and offers all 6 waiting perks in a row ("5 MORE AFTER THIS" … down to none). That works well. Script `a9.js`, screenshot `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a9_badge.png`.
- AUTO script `a15.js`, screenshot `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a15_auto_perk_375.png`.

**5. The boss bar covers the top of the board, exactly where bosses enter.** Sure.
- The "Mammoth 94.7K" and "Stone champion" bars sit over the entrance and the first lane row. The Mammoth is hidden for its first seconds (only its red ring shows), and the entrance blob is under the bar.
- Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/pb1x_boss_pair.png`.

**6. Tapping a scenery tile (or the lane) with a tower armed gives no visible feedback.** Sure.
- Only the error sound plays, and it is not heard on a muted phone. The hint line stays "SLING THROWER Fast single target."
- Dragging does show a red X and the plots tinted red, which is clear (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a11_drag_over_scenery_crop.png`).
- All 13 plot tiles refuse building. Screenshot of the silent tap: `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a11_scenery_refused.png`.

**7. The input guard swallows legitimate taps with no feedback.** By design, minor.
- Upgrade taps 100 ms and 200 ms after the panel opens were dropped; 300 ms and later worked.
- Card taps 120 ms and 250 ms after the pick sheet opens were dropped; 400 ms worked.
- No problems with:
  - five placements 80 ms apart (all built);
  - five Speed taps 90 ms apart (all bought);
  - two speed taps 100 ms apart (1x → 3x);
  - pause.
- RESUME tapped 120 ms after the menu opened was swallowed.
- A swallowed tap shows nothing, so a fast player may think the button is broken. Script `a4.js`.

**8. Treasury's Golden Road.** It no longer hides the lane: it is now a translucent band. But it is drawn as a straight diagonal strip across the grass and the bend, not along the road (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a14_world0.png`). Low.

**9. Leftover wording and number nits:**
- Thunderclap reads "falloff 0%".
- "Payout 10.0K → 5,002" mixes two number formats.
- Gold pop-ups "+4 +4 +4" stack and slightly overlap; damage numbers do merge ("448!").
- Health bars of a crowd still form a row of small green strips, but they are no longer slabs.
- The tray's "NEW" tags are clipped by the row above (visible in `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/pb2x_banner_w30.png`).
- The panel's SELL button now peeks out above the sticky Advance bar with its price half hidden; a "More below ↓" hint is shown.

**10. Tampered or corrupted save: lab levels are not clamped.** `meta.dmg: 999` shows "Overdrive 999/30 · Now x2.4565846366335255e+33" and applies it. Garbage JSON, `[]`, `null` and a bad run save are all handled cleanly (`a7.js`, `a8.js`). Low; only matters for tampered saves.

## As a player: the first 30 waves
I played at 1x and at 2x with the same sensible build (Shooters at the bends, a Bombard, Snare, then Rally and Marksman). All actions were taps; I advanced and took the first path. Logs are `/tmp/claude-0/s/158573741181/scratchpad/playtest2/pb1x.log` and `/tmp/claude-0/s/158573741181/scratchpad/playtest2/pb2x.log`; screenshots are `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/pb1x_*.png` and `/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/pb2x_*.png`.

- **Where enemies die:** regular enemies die on the very first straight, 5–18% of the way along the lane (median 9–15%). Not one regular enemy leaked in either run, and 20 lives stayed full until wave 30.
- **Is the lane full?** Never. Up to 450 enemies were alive at once (the hard cap, which holds spawning at waves 16 and 29), but they pile into one red blob at the entrance. At most 19–32% of the lane is ever occupied (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/pb2x_w21.png`).
- **Pace:** waves come every ~10–11 s at 1x (~5–6 s at 2x) whether or not the last one is dead.
- **Does anything threaten you?** Nothing before wave 30. Early gold is tight: about 50 gold per wave, only 4 towers until wave 13. Late in the age it floods in (about 1,300–3,000 gold banked at waves 25–30).
- **Wave-10 champion** (1,643 HP): died 31% along the lane after 28 s.
- **Wave-20 champion** (9,160 HP): died at 41% after 36 s.
- **Wave 30:** a 47K "boss" died at 63–80%, and the Mammoth (94.7K, about 27 times a 3.5K splitter) walked the whole lane in about 93 s and leaked for -8 in both runs. The game held the next wave for about 60 s meanwhile.
- **How it feels:** exactly what the player reported. Regular waves are a harmless blob dying at the door; the bosses are a wall.
- **Versus the world's age:** I reached Bronze tech around wave 20, and most towers were Bronze by wave 30 when the world turned Bronze. I was slightly ahead, not far ahead.

## What works well
- **Ghost sell:** gone. All 83 buildable tiles were tapped once at each of the three viewports: every tower survived and its panel opened (`a2.js`).
- **Sell confirmation:** turns into CONFIRM, expires after 3 s, and SELL sits at the end of the panel. An uninvested tower still sells on one tap, as designed.
- **Run save:**
  - CONTINUE · WAVE N after a reload mid-wave; the wave restarts with a clear notice.
  - Reloading with a pick sheet open rolls back cleanly to the start of the wave.
  - Going to the background pauses the game and opens the menu.
  - After a game over there is no Continue, and shards are paid exactly once.
  - NEW RUN over a saved run asks "END WAVE 4 RUN? TAP AGAIN" and pays exactly once.
- **Wording:**
  - "0 of 5 this age", "Then: an epic perk.", "Lightning Cage", "Each crit: up to 3 bounces", "up to 24 enemies in range".
  - No zero values, no tier named like its path (Spray, Deluge, Frostbite, Hired Guns, Sponsor, Split Bolt), and no fussy decimals in the cards I read.
  - DPS is hidden when it is not known.
  - Full card dump: `/tmp/claude-0/s/158573741181/scratchpad/playtest2/sheets.txt`.
- **Rally champion:** "Make/Change champion" → tap a tower → "Make Archer Tower the champion of War Drums? Cancel / Confirm" works (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a11_champ_target.png`).
- **Lab:** Heirloom shows "Now age steps 8% cheaper · next 12% cheaper".
- **Title:** the daylight title looks good.
- **Fit:** the tray fits with readable names at all three sizes. The panel and pick sheet fit at 375 with no clipping (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a15_pair_375.png`). 320 does not break, though tiles are 19 px.
- **Art:**
  - All six ages load board, board-front, units and towers, with no placeholders and no failed requests.
  - Scenery layering looked right: towers in front cover the scenery, and front scenery such as the windmill and teepees overlaps the towers behind it (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a14_corners.png`).
  - The world-age sweep is clean (`/tmp/claude-0/s/158573741181/scratchpad/playtest2/shots/a14_sweep_strip_w5.png`).
- **Effects:** life loss is shown at the gate and in the HUD; the boss bar shows champion and boss HP; bosses carry a red ground ring.
- **Sound:** the AudioContext is created only on the first tap, and toggling Sound suspends and resumes it.
- **No console errors**, page errors or failed requests in any run.

## What I could not test
- A real iPhone, and whether sound is actually heard.
- Champion and boss crests up close: they were seen only at board scale, partly under the boss bar.
- World ages after Bronze reached by real play: they were forced with the hook.
- Golden Road in a live wave.
- The Treasury payout split view: no Treasury with Hired Guns was taken in live play.
- The balance rework itself: the numbers are mid-change, so I report impressions only.


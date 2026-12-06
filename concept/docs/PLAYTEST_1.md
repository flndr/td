# Independent playtest 1 (2026-12-06, built page at commit 09d2596)

Saved verbatim by the lead from the playtester's hand-back. What was done about each finding is in `LEAD_NOTES.md`.

## Playtest report: Age of Defense, built dist (snapshot 09d2596)

**Setup.** I cloned the repo to `/tmp/claude-0/s/158573741181/scratchpad/playtest/repo` and ran `bun run build`. I served `dist/` (normal build, port 8731) and a second build made with `VITE_QA=1` into `distqa/` (it exposes `window.__td`, port 8732) with a small Bun static server (`serve.ts`). All testing was in headless Chromium with a touch phone context: 390x844 at 3x, plus 320x568 at 2x. Taps used `page.touchscreen.tap`; drags used CDP touch events. Scripts are `t*.js`, `bot.js` and `lib.js` in `/tmp/claude-0/s/158573741181/scratchpad/playtest/`; screenshots are in `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/`.

**Short answer to the main question:** a new player can place towers with plain taps. I sent this to main early, and a second message about bug 1.

## Findings, most harmful first

**1. Tapping a tower in the lower part of the board sells it in one tap (ghost click).** Severe. Sure for Chromium, very likely on iOS too.
- Steps (normal build, 390x844): build a Shooter at column 7, row 9 (0-based). With no panel open, tap that tower once.
- What happens: the tower panel opens on pointerup, and its SELL button (x 273–325, y 456–500) is right under the finger. The click the browser fires after the tap lands on SELL. The tower is sold, the refund is paid and the panel closes.
- How often: 8 of 8 attempts, including a fresh tap with nothing open before (script `t18.js`). Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/71_ghost_sell_fresh.png` and the other `71_ghost_sell_*.png`.
- Which tiles are affected (from `elementFromPoint` with the panel open, script `t19.js`):
  - 390x844: tile (7,9) hits Sell, (9,9) hits Close, and every tile in rows 11–13 hits a path row.
  - 320x568: tiles (7,6), (8,6), (9,4), (9,5) and (9,6) hit Sell. These are prime build spots. Rows 8–13 hit path rows.
- Expected: one tap only selects. Likely cause: the board selects on pointerup while panel buttons act on click.
- My UI-driven bot lost towers this way repeatedly; the "Built" column on its game-over screen counts more towers than it ended with for that reason.

**2. Sell has no confirmation and no undo.** Sure.
- A fully advanced tower goes with one tap on a 52x44 button that sits right next to the 44x44 Close button (`t9.js`).

**3. iPhone SE size (320x568): the board is tiny and the upgrade buttons are below the fold.** Sure.
- The board is 190x285 px, so a tile is 19 px, far under the ~44 px tap size (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/31_small_run.png`).
- In the tower panel, the DAMAGE/SPEED/CRIT buttons sit at y 559–621 on a 568 px screen. They are reachable only by scrolling the panel body, and nothing hints that more is below (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/32_small_panel.png`, `t10.js`, `t11.js`).
- The TECH badge is dropped from the HUD at this size.
- Some text is 10 px: WAVE, NEXT, and the tray's "Industrial tech" lines.

**4. Reloading or losing the tab mid-run silently throws the run away.** Sure.
- Only meta progress is saved (best, shards, lab levels, plans). There is no run resume and no warning, and an abandoned run gives no shards (`t13.js`, `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/43_after_reload_midrun.png`).
- On an iPhone, Safari discards background tabs often, so this will lose long runs.

**5. Treasury "Golden Road" (Future, Toll path tier 5) is drawn as a flat, opaque yellow bar.** It covers the lane and the gate in every world age, and it reads as a placeholder.
- Screenshots: `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/60_ages_world0.png`, `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/63_worlds_strip.png`, `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/fam_all_future.png`.
- How I got there: I reached the Future tier through the debug hook, but the art is what a player would see.

**6. The Industrial board looks unfinished.** The three scenery plots are bare patches, there is no gate, and the board is dark and muddy (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/62_world3_settled.png`). Other ages have their scenery.

**7. Crowded late waves are visually noisy.**
- Damage numbers pile on top of each other and garble ("1919.8K!").
- Bright lime-green blocky streaks over the enemies look like a placeholder effect, possibly the fast-Shooter tracers.
- Screenshot: `/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/boost1_w80.png` (wave 80, Medieval world, about 400 enemies).

**8. Pick sheet wording and numbers.** I read every card, with a full dump in `/tmp/claude-0/s/158573741181/scratchpad/playtest/sheets.txt` and `/tmp/claude-0/s/158573741181/scratchpad/playtest/sheets2.txt`. Nothing is cut off at 390 px. Problems:
- **"1 more pick after this":** shown on the first Advance (and on the change sheet), but no second ability pick follows. It actually counts the epic perk that comes next. A player will look for a second ability pick.
- **Zero values:**
  - "Crit 0: up to 3 bounces" (Ricochet).
  - "Every 8th shot: all 0 enemies in range" (Barrage).
  - "Ring hits 0" (Rally Shock Ring).
- **Volley Call:** the text says "Every 4 s", the numbers say "per 3.48 s".
- **Decimals shown in gold and damage:**
  - "Payout 39.8 → 19.9 gold" (Mercenaries).
  - "Dmg 97.3 / 94.4" (Heavy Payload, Heavy Draw).
  - "Champion +43.7%".
- **Missing numbers or units:**
  - The tier-I cards of the other paths lose their DPS figures at picks 4 and 5.
  - Thunderclap shows "Rate 1.55 → 0.51" with no "/s".
- **Pandemic:** says "Carriers 3 → 5" while Patient Zero says "Up to 4 walking clouds" (known to the lead).
- **Same name twice:** the Hailstorm path's tier I is also called "Hailstorm", so the panel shows "Hailstorm | Hailstorm".
- **Tower panel upgrade buttons:** SPEED and CRIT show "0/12" and "0/15" while only 5 upgrades per age are allowed in total, and DAMAGE shows no cap at all. This invites a player to plan 12 speed upgrades.

**9. Level-up perks pile up unseen during continuous play.**
- Waves auto-send every few seconds (about 5–6 s per wave at 3x, with 100–400 enemies alive), so the sheet rarely opens on its own. My bot had 9 perks waiting at wave 13 (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/boost1_banner_w13.png`).
- This works as designed (badge), but a new player will likely miss it.

**10. Small items:**
- The tray's bottom row ends 2 px past the 844 px viewport (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/02_run_start.png`).
- The title screen is still the neon look: cyan glow, "AGE OF DEFENSE" (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/01_title.png`).
- Some buttons are just under 44 px: the World pill is 82x40; the targeting and x1/x10/Max buttons are 42 px tall.
- Bosses do not stand out much from normal units at phone size (`/tmp/claude-0/s/158573741181/scratchpad/playtest/shots/96_boss_strip.png`). Low confidence: these were spawned with the hook.
- A naive first run (my bot, no lab upgrades) died at wave 23 in 2:14 at 3x. That is far below the bots' 70–100 target, but my bot plays poorly, so this is not a finding.

## What works well
- **Tap to place:** tap a tray tile, then a board tile. The tray stays armed for repeated building and a CANCEL is shown. Drag from the tray onto the board also places. Mouse click and `locator.tap` work too (`t23.js`), so I could not reproduce the lead's failed tray arming.
- **Tower loop:** upgrade, x10/Max (they correctly cap at the 5 left), Advance, the pick sheet, Later/defer (badge plus "Choose" in the panel), changing the last pick before the next wave, targeting modes and sell all work.
- **Epic and level perks** work.
- **World age at wave 30:** the Mammoth is defeated, the board changes to Bronze, and a clear banner appears. Wave 60 (War Elephant, then the Medieval world) was reached in normal UI play, with gold boosted by the hook.
- **Art:** all six ages' tower art loads on demand, with no 404s and no placeholders except the Golden Road. A sweep effect hides the board swap, and towers of every age sit together cleanly.
- **Game over, shards and lab:** gate-breached screen, shards, lab purchases with "now/next" values, Head Start applied to the next run, and meta surviving a reload all work.
- **Phone behaviour:** rotating to landscape shows a "rotate your phone" hold screen. Emulated safe-area insets (47/34) are respected. There is no page scroll, double-tap zoom, or text selection on long press.
- **No console errors**, failed requests or unhandled rejections in any run.
- **Memory is stable:** 41 Future towers and up to 480 enemies for 2 minutes kept the JS heap at 6–15 MB with no growth and DOM nodes at about 400–700. Frames ran at about 20–36 fps headless with no GPU, so only compare relatively.

## What I could not test
- A real iPhone (Safari's ghost-click behaviour, sound, real frame rate, safe areas).
- Sound itself.
- Waves 90 and later in a normal run, or the Modern and Future worlds reached by play: I only forced those world ages with the hook.
- A boss fight with a sensible build at 1x.
- Treasury and Rally special actions in depth ("make champion").
- 2x speed separately (I only cycled the speed button through to 3x).
- Art loading inside the Claude page viewer.


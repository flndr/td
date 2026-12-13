# The tower interface in a fight: the lead's build brief

The owner decided on 13 December 2026, after trying the three proposals: "I like your interface proposals and I
would like to go with your recommendations." The design is `concept/docs/next/TOWER_UI.md`: read it whole before
you start (sections 1, 2, 3, 8 and 9 matter most; sections 4 and 5 are the two directions that are NOT built). The
clickable mock-up it describes is in `concept/docs/next/tower-ui/` (`src/proto.js`, `src/proto.css`; build it with
`python3 concept/docs/next/tower-ui/build.py <out folder>` and open it in headless Chromium to see and measure how
a thing should look and behave). This file says what is decided, who builds what, and the rules. Where they
disagree: the owner's standing rules and `concept/docs/BFG_OWNER_DECISIONS.md` first, then this file, then the
design notes, then the mock-up.

## What is decided

1. **Direction A, "card, then sheet"** (design notes, section 3). A tap on a tower turns the dock into the tower's
   card at the dock's own height: six buttons, always these, always in this order: Skills, Train +1, Max, Aim, Move,
   Sell. Skills open as a drawer above the card.
2. **No upgrade button on the card.** Points are spent in the drawer only. Nothing ever spends a point by itself.
3. **The fight goes on while the skills are open.** The existing setting (`settings.liveScreens`) stays for players
   who want the fight to wait; its default becomes "goes on", also for players who never touched the switch.
4. **Placing by tap acts at once, with Undo** for 5 seconds (design notes 2.6, the variant written for B). Moving a
   tower by tap acts at once with Undo as well. Dragging stays, with the improvements of 2.6.
5. **No points button in the corner, no total anywhere.** Every tower carries its own marks (2.1). A Next button on
   the card jumps to the nearest tower with something to spend (2.2).
6. The smaller choices stand: numbers on towers at 11 px; each weapon has three usual aim modes with all nine one
   tap further; training every tower sits behind the gold in the top bar; the drawer opens on what is ready.

### The lead's rulings (the owner may overrule any)

- **The three usual aim modes**, the weapon's own first. Crowd is only offered where the fight offers it
  (`AREA_WEAPONS`: Cannon, Missile Launcher, Arc), so Plasma has none: no fight rule changes here.

  | Weapon | Usual modes |
  | --- | --- |
  | Gunner | First, Weakest, Fastest |
  | Cannon | Crowd, First, Armoured |
  | Missile Launcher | Crowd, Strongest, First |
  | Railgun | Strongest, Armoured, First |
  | Arc | First, Shielded, Crowd |
  | Beam | Strongest, First, Shielded |
  | Plasma | Shielded, First, Strongest |

  A new tower starts on the mode the player chose last for that weapon in this run, else on the weapon's default.
- **Taking back** (the fight's side of Undo). The last tower placed can be taken back while all of this holds: it is
  still the last thing bought (no other tower placed, moved, sold or trained since, no point or element spent on
  it), and at most 15 seconds of fight time have passed (5 seconds on the screen at the fastest speed). The tower
  goes, every gold piece paid for it comes back, and the price of the next tower steps back. Gold its kills earned
  stays. The last move can be taken back under the same rule: the tower returns to its old pad and the fee comes
  back. The interface offers Undo for 5 seconds of real time and asks the fight.
- **Training every tower** (the sheet behind the gold). "One level each": every tower under the level cap gains one
  level, lowest level first (ties: the older tower), while the gold lasts. "As far as the gold goes": again and
  again the lowest tower under the cap gains one level, until the next level cannot be paid. Both show their sum
  before anything is spent.
- **Messages** go to one line under the top bar, never over the card or the dock, and never replace a tower's name.
- **What stays as it is:** the top bar's content, the wave bar and Call now (hidden while a tower's card is up: the
  timer stays in the top bar), the enemy card, the wave panel, zoom and pan, the title, the result and win cards.
  The full sheet of every stat, the damage meter, Copy build, "Start this tower over" and changing or removing an
  element stay reachable from the drawer behind "More" (2.3).
- **No game number changes.** Prices, fees, training costs, experience, every stat and every outcome stay as they
  are. The two new fight commands change nothing when they are not used.
- **Old saves load.** New fields of a run are optional and have defaults.

## Sizes the interface must work at

390 x 590 (the Claude app's viewer, the owner's main screen), 360 x 520, and 390 x 760 (an iPhone in Safari), all
with touch, device scale 2 or 3. Touch targets at least 44 x 44 px, text at least 11 px, nothing wider than the
screen, no sideways scrolling. The card is exactly as tall as the dock is today, so the board never moves when a
tower is selected.

## Who builds what

Nobody edits another owner's files. If you need a change there, write it into your report for the lead, or use the
name the other owner publishes (below). New style rules go into your own new CSS file, imported by your own code;
`src/rpg/game/game.css` belongs to CARD.

| Owner | Builds | Files |
| --- | --- | --- |
| CARD | First a skeleton (below). Then the tower's card of section 3: row 1 (picture, name block with level, damage a second, firing or waiting, the experience bar, Next, close), row 2 (the six buttons), the Skills button's gold state and reason, Train +1 with hold to repeat, Max, the Aim row (the three usual modes, "All nine" with the grid and the switch "Also set my other N"), the last aim per weapon, the Sell question in place, Next. What a tower has to spend, as one pure function everybody uses. The old panel, its lane buttons, its scroll row, the first-points prompt and the passing message in the dock go. | `src/rpg/game/dock.tsx`, new `src/rpg/game/card.tsx`, `src/rpg/game/target.tsx`, `src/rpg/game/store.ts`, new `src/rpg/game/needs.ts`, `src/rpg/game/game.css`, new `src/rpg/game/card.css`, `src/rpg/game/app.tsx`, `src/rpg/game/common.tsx` |
| SKILLS | The drawer of 2.3 above the card: four tabs (Lanes, Form, 2nd weapon, Element) with their states, the tab it opens on, the lane rows with name, pips, the text of the next step and a plus that repeats while held, the gold frame on the lane picked last, the forms, the second weapon and its synergies, the element and its three branch rows, "More" for what stays behind it. About 280 px tall, never scrolling; the fight goes on unless the setting says wait. One small hook for hold to repeat that CARD uses too. The old full-screen overlay becomes this drawer; `openScreens` and `closeScreens` keep their names. | `src/rpg/ui/**` (new `src/rpg/ui/skills.tsx`, new `src/rpg/ui/hold.ts`, new CSS there), `src/rpg/game/screens.tsx` |
| VIEW | What the board draws: the marks of 2.1 in one pass after all towers, in CSS px at every zoom (level pill, element mark, the gold tab for weapon points with its star, the element tab, the "element ready" gem, the pop of a new tab); half a tile of margin at the sides at 390 x 760 so the outer columns are not cut; lifting the board so that a tower under the drawer shows above it; a function from a board position to a place on the screen; the placing preview with the lane inside the ring lit in gold and the count of lane tiles a pad reaches. The old gold dot goes. | `src/rpg/view/**`, `src/rpg/game/view.ts`, new `tests/rpg_view_marks.test.ts` |
| SIM | Two commands with quotes in the fight: take back the last placing or move (the rule above), and train every tower in the two ways above. Tests. Proof that nothing else moves. | `src/rpg/sim/contract.ts`, `src/rpg/sim/fight.ts` (and a rules constant in `src/rpg/sim/rules.ts` if needed), new `tests/rpg_sim_takeback.test.ts` |
| PLACING | Placing, moving and the tray (2.6): seven weapons in one row; a tap puts a weapon in the hand with no ghost, a tap on a lit pad places at once, the message "placed for N gold" carries Undo for 5 seconds, the weapon stays in the hand; dragging with the label at the tower ("Weapon, price, reaches N lane tiles"), the zone over the tray "Bring it back here to cancel", "Not here: use a lit pad"; moving at once with Undo; the board's own wiring of the new view functions (the marks' source, the lift under the drawer); the hint texts in the board code that still speak of the old interface. | `src/rpg/game/board.tsx`, `src/rpg/game/tray.tsx` (made by CARD's skeleton), new `src/rpg/game/tray.css` |
| HUD | The top bar's gold as a button and its sheet "Train every tower" with both ways and their sums; the corner points button and its stage code go; the one message line under the top bar; the settings switch's words for "the fight goes on while you spend"; the advice texts of the result card that still speak of the star at the top right. | `src/rpg/game/hud.tsx`, `src/rpg/game/overlays.tsx`, new `src/rpg/game/msg.tsx`, new `src/rpg/game/gold.css` |

The lead integrates, rewrites the browser checks for the new interface, and updates the book and the texts around
the game where they describe the old one.

## Order

1. **CARD publishes the skeleton first**, within its first minutes, and nothing else before it:
   - `src/rpg/game/tray.tsx`: `Tray`, `PlaceBar`, `MoveBar` and the drag constants moved out of `dock.tsx` unchanged
     (PLACING owns the file from then on); `dock.tsx` imports them.
   - `src/rpg/game/card.tsx`: the old `TowerPanel` moved there unchanged, to be rebuilt.
   - `src/rpg/game/needs.ts`: `towerNeeds(...)` (free weapon points, whether a form, second weapon or synergy can
     be paid now, free element points, "element ready", the element's colour, the reason line, the tab to open) and
     `nextTower(...)` (the nearest tower that needs something).
   - In `store.ts`: the signals and run fields the others use (an undo slot with its 5 seconds, the last aim per
     weapon, the lane bought last per tower), `settings.liveScreens` defaulting to on.
   - `bunx tsc --noEmit` clean, the game starts and plays as before.
   CARD then appends a section "What the others read: CARD" to this file with the exact names and types.
2. **SIM, VIEW, SKILLS and HUD start at once**: none of them needs the skeleton. Each appends its own section
   "What the others read: NAME" to this file **before it implements**: the exact names, types and meaning of what
   others will call (SIM: the two commands and their quotes; VIEW: the marks' source, the lift, the position
   function, the preview's lane count; SKILLS: the hold hook, the drawer's height, how to open the drawer on a
   tab; HUD: the message line's function).
3. **PLACING starts at once** in `board.tsx` and takes `tray.tsx` when the skeleton is in. It codes against the
   names SIM and VIEW publish.
4. The lead integrates: the whole test suite, the reference outputs, the game in a browser at the three sizes with
   touch, every flow of the mock-up's "Try this" lists for A, the playable artifact.

## Rules for everyone

- **No git.** The lead commits and pushes snapshots while you work.
- Work in `/home/user/td`. Scratch files, builds and screenshots in
  `/tmp/claude-0/s/158573741181/scratchpad/ui-build/<your name in lower case>/`.
- TypeScript strict. `bunx tsc --noEmit` and your own tests before you report. Several agents edit at once: an
  error in a file you do not own is not yours to fix; wait a little and run again, and name it in your report if
  it stays.
- **See your work in a browser before you report.** A test build with the cheats:
  `VITE_QA=1 bunx vite build --config vite.rpggame.config.ts --outDir <your scratch>/dist --emptyOutDir`, served by
  your own small static server on your own port (CARD 8962, SKILLS 8963, VIEW 8961, PLACING 8964, HUD 8965), driven
  with Playwright (`require('playwright')` works from any folder; `chromium.launch()` needs no options) with
  `hasTouch: true, isMobile: true` and real touch events. `window.__game.fight()` gives the fight with its cheats
  (`addGold`, `setLevel`) when the address ends in `?qa`. How the old interface was driven:
  `/tmp/claude-0/s/158573741181/scratchpad/lanes-ui/game/lib.cjs`, `play.cjs`, `drag.cjs` (their selectors are the
  old ones). Stop your server when you are done (by its process id; never a broad kill).
- Look at your screenshots yourself and judge them against the mock-up. Name the best three in your report.
- Texts a player reads: plain words, British spelling, no dashes as punctuation, no jargon without a definition.
  The word "Tesla" never appears. Nothing is copied from another game.
- Do not tune anything. If a number or rule of this brief plainly does not work, say so with one measurement.
- If a permission is refused to you, do not work around it and do not ask the lead to do it for you: say what was
  refused in your report.
- The machine has 4 cores and several agents share it: `nice -n 10` for builds and long runs.
- SIM only: the reference outputs (`sh /tmp/claude-0/s/158573741181/scratchpad/balance/golden.sh <out file>`, then
  compare with `golden-fixed.txt` in the same folder as `verify-final.sh` there does) must be identical, and
  `bun scripts/balance.ts regress` must give exactly what it gives before your change: 63 pass and the same 3
  fail with the same figures (they wait for the owner's word on remaking the references; do not run `--update`
  and do not touch `balance/baselines`). The new commands' bookkeeping stays out of the state hash. A restored
  fight has nothing to take back.
- Report at the end: what you built, the files, what you checked and how, what is not done, what you would ask
  the owner. Short and exact.

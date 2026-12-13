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

## What the others read: HUD

**Plain messages: nothing new.** Keep calling `say(text, kind?, tower?, seconds?, hint?)` and `hintOnce(...)` from
`src/rpg/game/store.ts` exactly as today. HUD draws `toasts` on the one message line. A plain level-up ('level'
without `hint`) is NOT shown: the tower's own tab pops (the lead's call); a 'level' hint with a `tower` gets a
small "Show" button that selects that tower.

**A message with an action (Undo)**, in new `src/rpg/game/msg.tsx`:

```ts
export interface MsgAction {
  text: string;            // "Gunner placed for 120 gold."
  label: string;           // the button's word: "Undo"
  act: () => void;         // runs once on the tap; the line goes at once
  seconds?: number;        // real seconds it lives, default 5 (UNDO_SECONDS)
  kind?: Toast['kind'];    // its colour bar, default 'gold'
  valid?: () => boolean;   // asked about 10 times a second; false ends the line (e.g. the fight's quote says no)
}
export const UNDO_SECONDS = 5;
export function sayAction(m: MsgAction): void;   // replaces any earlier action line
export function clearAction(): void;             // the action line goes (nothing runs)
// read side, for the place bar (tray.tsx); sayAction stays the one way to raise an action
export interface LiveAction { id: number; text: string; label: string; kind: Toast['kind']; act: () => void }
export function liveAction(): LiveAction | null;  // while its seconds last and valid() holds; act() ends it and runs it once
export function actionInDock(): boolean;          // true while a weapon is in the hand (mode 'place')
export const REFUSAL_MIN_MS = 1600;
```

Example for PLACING: `sayAction({ text: \`${name} placed for ${cost} gold.\`, label: 'Undo', act: () => done(fight.<SIM's
take back>()), valid: () => fight.<SIM's quote>().ok })`. The action line keeps its 5 seconds against routine
news: it keeps its own words for as long as its button lives, and a newer plain message shows as its own slim pill
directly under it (two pills at most, for at most 5 seconds), then alone. While a weapon is in the hand the action
is not on the line at all: the place bar in the dock shows its words and Undo left of Done (nothing to tap by
mistake over the board's top rows). A refusal ('bad') keeps the line at least `REFUSAL_MIN_MS` against any newer
message that is not a refusal; that newer one shows after it, with its full time; a newer refusal replaces it at
once. A new `sayAction`
replaces the old one (the fight only takes back the last thing anyway). The undo slot CARD keeps in the store is
the record; `sayAction` is only how it is shown, so call both.

**Where the line is:** the top of the stage, 4 px under the top bar; a plain message is a 28 px pill (two lines
only if long), 44 px only with a button. Its body takes no touches (taps on pads and towers under it reach the
board); only its button does. Never over the card, the dock, the drawer's own area or a tower's name.
`MsgLine` is mounted by HUD inside `Overlays.Stage`; nobody else mounts it.

**The gold sheet** (`src/rpg/game/hud.tsx`): `export const goldOpen = signal<boolean>(false)`. It closes by itself
when a tower or enemy is selected, placing or moving starts, the skills open, the game pauses or the run ends; set
`goldOpen.value = false` if you open something else over the dock. It trains through SIM's commands and quotes by
the names SIM publishes here.

**Asked of CARD (store.ts, game.css):** no new store field. The dock's `useMsg`/`Msg` go with the old panel;
`.rg-top`, `.rg-chip` and the `.rg-msg` rules in `game.css` can go once nothing uses them (HUD's styles are in
`gold.css`). `settings.liveScreens` defaults to on.

## What the others read: SIM

Four new members of `FightCommands` in `src/rpg/sim/contract.ts` (so on every `FightApi`; required, not optional:
call them as `fight.takeBack()`), and their types, exported from the same file. Nothing changes when they are not
used: the state hash, saves and every outcome stay as they are. Commands are taken between ticks like the others.

**Taking back** the last placing or move:

```ts
export const TAKE_BACK = { seconds: 15 };   // src/rpg/sim/rules.ts: fight time (5 s on the screen at speed 3)

export interface TakeBackQuote {
  ok: boolean;                  // takeBack() would succeed now
  kind: 'place' | 'move' | null;// what would be taken back (null: nothing recorded)
  tower: number;                // its tower id, -1 with kind null
  refund: number;               // gold that comes back: the whole price paid (a placing) or the whole fee (a move)
  left: number;                 // seconds of FIGHT time left of the 15 (0 when ok is false)
  from: { c: number; r: number } | null;  // a move: the pad it would go back to; a placing: null
  to: { c: number; r: number } | null;    // where the tower stands now (a placing: its pad)
  reason: string;               // '' when ok; else why not, in plain words
}
takeBackQuote(): TakeBackQuote;   // reads only
takeBack(): Result<{ kind: 'place' | 'move'; tower: number; refund: number }>;
```

- The fight keeps ONE record: the last successful `place` or `move`. Any later `place`, `move`, `sell`, `train`,
  `trainAll`, or any build change of THAT tower (`setBuild`, `buy`, `pickSecondary`, `respec`, `pickElement`,
  `resetElement`) ends it, and so does `takeBack` itself (one step only, no chain). Aiming, calling a wave, pausing,
  speed and build changes of OTHER towers do not. A loaded fight (`loadFight`) has nothing to take back.
- More than `TAKE_BACK.seconds` of fight time since the command: refused. The interface's own 5 real seconds are
  the interface's business; ask `takeBackQuote().ok` for `valid()`.
- A placing taken back: the tower goes (as a sale: its effects end), `gold += price` (every gold piece, to the
  piece), the next tower's price steps back by itself (it counts the towers). Gold and kills its shots earned stay.
  Event: `'sell'` with `name: 'takeBack'`, `tower`, `weapon`, `x,y` = its place, `amount` = the refund.
- A move taken back: the tower returns to its old pad, `gold += fee`, and its stand-still time goes back to what
  it was before the move. Event: `'move'` with `name: 'takeBack'`, `x,y` = where it stood, `x1,y1` = the old pad,
  `amount` = the fee refunded. (A plain move's `'move'` has `name: ''`.)
- Refusals: code `'over'` (the run is over) or the new `RefuseCode` `'undo'` (nothing to take back, or too late).

**Training every tower** (the sheet behind the gold):

```ts
export type TrainAllWay = 'each' | 'gold';
//  'each': "One level each": the towers under the level cap, lowest level first (ties: the older tower, the lower
//          id), each buys ONE level; it stops at the first tower whose level the gold cannot pay (no skipping).
//  'gold': "As far as the gold goes": again and again the lowest tower under the cap (ties: the older) buys one
//          level, until that next level cannot be paid or every tower is at the cap.
//  Each step is exactly fight.train(id, 1) (its cost, its events 'train' and 'levelUp').

export interface TrainAllQuote {
  way: TrainAllWay;
  towers: number;    // towers that would gain at least one level
  levels: number;    // levels in all (= points in all: each level is one point on its tower)
  cost: number;      // the gold sum, exactly what trainAll(way) then takes
  afford: boolean;   // levels > 0
  steps: readonly { tower: number; levels: number; cost: number }[];  // per tower, in the order first trained
  next: number;      // the price of the step that stopped it (0 when it stopped at the cap or with no towers)
  reason: string;    // '' when afford; else why not ("No tower under level 40.", "Needs N gold ...")
}
trainAllQuote(way: TrainAllWay): TrainAllQuote;   // reads only; with no command in between, trainAll(way) does
                                                  // exactly this: the same towers, levels and cost
trainAll(way: TrainAllWay): Result<{ towers: number; levels: number; cost: number;
                                     steps: readonly { tower: number; levels: number; cost: number }[] }>;
```

Refusals: `'over'`, `'tower'` (no towers), `'level'` (every tower at the cap), `'gold'` (not even the first step).

## What the others read: SKILLS

**Hold to repeat**, in `src/rpg/ui/hold.ts` (no styles, no game imports):

```ts
export const HOLD_FIRST_MS = 420;   // press to first repeat
export const HOLD_EVERY_MS = 170;   // between repeats
export type HoldStep = () => boolean | void;   // one step; return false when it can do no more: the repeat stops
export interface HoldOptions { off?: boolean } // true: press, hold and click do nothing
export interface HoldProps { onPointerDown(e: PointerEvent): void; onClick(e: MouseEvent): void; onContextMenu(e: MouseEvent): void }
export function useHold(step: HoldStep, opts?: HoldOptions): HoldProps;
// use: const hold = useHold(() => trainOne(), { off: !canTrain }); <button type="button" {...hold}>...</button>
```

A short press (finger moved under 14 px) acts once when it lifts; a press held 420 ms acts then and every 170 ms
until the finger lifts, the press is cancelled, the window loses focus, the button unmounts, or the step returns
false. The press is captured on the button it started on and its end is heard on the window too, so a redraw under
the finger never leaves a hold running. The click after a press is swallowed; a click with no press (keyboard)
acts once. Do not also put `onClick` on that button. The step is read fresh at every repeat (no stale closure).

**The drawer's size**, in `src/rpg/ui/drawer.ts` (plain constants, safe for the renderer and tests):
`DRAWER_PX = 280` (its height in CSS px while open; it sits directly on top of the dock, so its top edge is at
the dock's top minus 280) and `DRAWER_MS = 220` (the slide).

**Open, closed, which tower:** the drawer is open exactly while `screensOpen.value !== null` (`store.ts`, as
today), for the tower `screensOpen.value.tower`. `choosingHolds()` keeps pausing only when the setting says wait.
In `src/rpg/game/screens.tsx`:

```ts
export type SkillsStart = SkillTab | 'more' | 'auto' | 'tower' | 'build' | 'element';  // SkillTab from needs.ts
export function openScreens(tower: number, start?: SkillsStart): void;  // default 'auto' = towerNeeds(t).tab
export function closeScreens(): void;
export function toggleScreens(tower: number): void;   // the card's Skills button: open on 'auto', or close
export const skillsTab: Signal<SkillTab | 'more'>;     // the tab shown now (read only, please)
export function drawerAim(tower: number, body: () => JSX.Element): void;  // CARD's "All nine": shows `body` in
                                                       // the drawer's frame (title "Aim", a back button); the
                                                       // grid sets the mode and calls closeScreens()
```

Old values of `start` still work: 'tower' opens "More", 'build' is 'auto', 'element' is the Element tab.
`openScreens` no longer cancels a tower's selection and no longer covers the board: the board, the card and the
HUD stay live under and around it.

**The drawer follows the selection.** While it is open and `selected` changes to another tower (a tap on the
board, Next), the drawer shows that tower and opens on its `towerNeeds(t).tab`. `selected` becoming null (close,
a tap on the ground, placing) closes it. So CARD's Next is just `selectTower(next)`, and the card's close is just
`selectTower(null)`.

**Asked of PLACING (`board.tsx`):** taps on the board must keep working while `screensOpen` is set (today lines
49, 145, 273, 446 treat it as a full-screen cover: zoom, taps and selection are blocked). Starting to place or
move should `closeScreens()` (or `selectTower(null)`).
**Asked of CARD:** the Skills button calls `toggleScreens(t.id)` and reads "Close / the skills" while
`screensOpen.value?.tower === t.id`; Next stays `selectTower(...)`. The gold frame reads `goldLane(t, ...)` from
`needs.ts` with the lane bought last; SKILLS records that lane (screens.tsx `makeHost`) in the field CARD names.
**Asked of HUD (`overlays.tsx`):** keep mounting `<ScreensOverlay />` in `Top` (it is now the drawer); a 'bad'
message from the drawer still goes through `say`.

**As built (all of the above is exported as written).** `toggleScreens` closes only when the drawer is open for
that tower with the tabs showing; while "All nine" is in the drawer it brings the tabs back. The drawer's own
messages (a refusal, "Fire taken.") go to the one message line through `say(text, 'bad' | 'info')`. "More" is a
narrow fifth tab (44 px) at the end of the tab row, not a row inside Lanes: the four rows and the hint fill the
height at 360 x 520. Behind More: the four numbers, "Every stat, damage dealt, copy a build" (the old full tower
page, full screen as before, closing back to the drawer), "Start this tower over" (asks first), "Change element"
and "Remove <element>" (ask first; between waves only, as the fight rules). The component itself is
`Skills` in `src/rpg/ui/skills.tsx` (props: the host, the tab signal, `goldLane()`, `hasNext()`, `onFull`, `say`,
`aim`), styles in `src/rpg/ui/skills.css` (`.sk-` prefix). The old `HoldButton` in `ui/common.tsx` stays for the
standalone page's level control.

## What the others read: VIEW

All of it is on `BoardView` in `src/rpg/game/view.ts` (the object `createView(canvas, fight)` returns; the real
renderer and the stand-in both have every member, so no `?.` is needed). The renderer never imports from
`src/rpg/game` or `src/rpg/ui`: the board code passes in what it needs.

```ts
/** What a tower has to spend, as its marks show it. CARD's TowerNeeds (src/rpg/game/needs.ts) has this shape. */
export interface MarkNeeds {
  points: number;          // free weapon points: the gold tab "+N" above the level pill
  choice: string | null;   // not null: a form, second weapon or synergy can be paid now: the tab shows a star, "*N"
  elementPoints: number;   // free element points: the tab "+N" in the element's colour above the element mark
  elementReady: boolean;   // the dashed gem, blinking slowly, where the element mark will be
}
export type MarksSource = (t: TowerView) => MarkNeeds;

interface BoardView {
  // ... everything it has today, plus:
  /** The marks' source. Call once after createView: view.marks(towerNeeds). null or never called: the gold tab
   *  from t.pointsFree only (no star, no element tab, no gem). The view asks again only when a tower's build,
   *  sheet, level or free points change (and every half second), not every frame. */
  marks(source: MarksSource | null): void;
  /** Lift the board's picture so that `tower` shows above a sheet whose top edge is at client y `coverTop`
   *  (the drawer: the dock's top minus DRAWER_PX). Lift = the tower's ground point on screen + 22 px - coverTop,
   *  between 0 and maxPx (pass DRAWER_PX). Worked out again every frame (zoom, Next, another tower: just call
   *  again with the new id; calling every frame with the same values is fine). It slides in 220 ms (at once with
   *  reduced motion). liftFor(null) slides back to 0. Taps, pointAt, tileAt, towerAt, enemyAt and clientOf all
   *  include the lift. */
  liftFor(tower: number | null, coverTop?: number, maxPx?: number): void;
  /** The lift now, in CSS px (0: none). */
  lifted(): number;
  /** Board position (tiles) to client CSS px: the inverse of pointAt (zoom, pan and lift included). A tower's
   *  ground point is (t.x, t.y); a pad's centre is (c + 0.5, r + 0.5). For labels and bubbles over the stage. */
  clientOf(x: number, y: number): { x: number; y: number };
  /** CSS px per tile now (zoom included): a label "above the tower" sits about 1.3 tiles over its ground point. */
  tilePx(): number;
  /** Lane tiles inside a ring of `range` tiles round pad (c, r), rounded: "reaches N lane tiles". */
  reach(c: number, r: number, range: number): number;
}

/** The placing preview: as today, plus `lane` (default true): the lane inside the ring lit in gold. The ring is
 *  green and dashed on a free pad, red on a bad one; a bad pad never lights the lane. */
export interface Ghost { weapon: WeaponId; c: number; r: number; ok: boolean; range: number; lane?: boolean }
```

`reach` counts the lane's real length inside the circle (the sampled lane, every 0.05 tiles), so the label and
the lit stretch always agree. The same count as a pure function: `laneTilesIn(lane, cx, cy, r)` in
`src/rpg/view/marks.ts` (cx, cy: the ring's centre in tiles).

**The half tile at the sides:** the renderer fits the board into `cols + 1` by `rows + 1` tiles, so at 390 x 760
the tile is 35 px (was 39) and half a tile stays free at each side; at 390 x 590 nothing changes (the height
decides there). `fitBleed` in `board.tsx` may stay as it is. Zoomed in, the view may pan half a tile past the
board's edge so that the outer columns' marks are never cut.

**Asked of PLACING (`board.tsx`):** after `createView`: `view.marks(towerNeeds)`. In the frame loop, while the
drawer is open: `view.liftFor(screensOpen.value.tower, dockTop - DRAWER_PX, DRAWER_PX)` (dockTop: the client y of
the dock's or card's top edge), else `view.liftFor(null)`. For the label at a dragged tower and the Place bubble:
`view.clientOf(c + 0.5, r + 0.5)`, `view.tilePx()` and `view.reach(c, r, range)`.

## What the others read: CARD

The skeleton is in. `bunx tsc --noEmit` clean; the game starts and plays as before (390 x 590, touch).

**Files moved, unchanged:** `src/rpg/game/tray.tsx` (PLACING's from now on) exports `Tray`, `PlaceBar({ weapon })`,
`MoveBar`, `DRAG_START` (9 px) and, because the bars used them, the old message helpers `useMsg()` and `Msg({ t })`
(they go once HUD's line takes over: PLACING may drop them from the bars). `dock.tsx` imports these. The old
`TowerPanel` sits in `src/rpg/game/card.tsx` until the card replaces it.

**What a tower has to spend**, `src/rpg/game/needs.ts` (pure, reads a `TowerView` only):

```ts
export type SkillTab = 'lanes' | 'form' | 'second' | 'element';
export interface TowerNeeds {
  points: number;                 // free weapon points
  choice: 'form' | 'second' | 'synergy' | null;   // payable now and not taken (ui/shape.ts readyChoice)
  elementPoints: number;          // free element points (0 without an element)
  elementReady: boolean;          // may take an element now, has none (ui/common.tsx elementReady)
  element: ElementId | null;
  elementColour: string | null;   // '#rrggbb' (ELEMENTS[el].colour), null without an element
  laneOpen: boolean;              // a lane has a step left
  upgradeOpen: boolean;           // the taken form has an upgrade with a step left
  any: boolean;                   // 2.2: points > 0 || elementPoints > 0 || elementReady
  reason: string;                 // the Skills button's line 2: 'Form ready' | 'Synergy ready' | '2nd weapon ready'
                                  // | 'N points to spend' | 'Element ready' | 'N element points' | '' (nothing)
  tab: SkillTab;                  // the tab the drawer opens on (2.3's order)
}
export function towerNeeds(t: TowerView): TowerNeeds;
export function nextTower(f: FightView, from: number | null): number | null;
  // the nearest OTHER tower with needs.any (straight line in tiles, ties: the older); from null: the first in
  // build order; null when none
export function goldLane(t: TowerView, last: NodeId | undefined): NodeId | null;
  // the gold frame: `last` (pass run.lastLane.get(t.id)) while that lane is open, else the highest open lane
  // (ties Power, Speed, Reach, Spread); null when every lane is full
```

VIEW: the tab "+N" is `points`, the star is `choice !== null`, the element tab is `elementPoints` in
`elementColour`, the gem is `elementReady`.

**In `src/rpg/game/store.ts`:**

```ts
// undo: the record of the one Undo on offer (HUD's sayAction shows it; call both)
export const UNDO_MS = 5000;
export interface UndoSlot { kind: 'place' | 'move'; tower: number; text: string; until: number }  // until: performance.now()
export const undo: Signal<UndoSlot | null>;
export function offerUndo(kind: 'place' | 'move', tower: number, text: string): void;  // now + 5 s, replaces any
export function undoNow(): UndoSlot | null;   // the offer while it lasts (an expired one is cleared)
export function clearUndo(): void;
// run fields (Run): both saved with the run as optional fields, so old saves load
lastLane: Map<number, NodeId>;       // tower id -> the lane it bought last (the drawer's gold frame)
lastAim: Map<WeaponId, TargetMode>;  // weapon -> the aim chosen last in this run
export function noteBought(tower: number, node: NodeId): void;  // sets run.lastBought, and run.lastLane when
                                                                 // the node is a lane: SKILLS calls it on every buy
export function noteAim(weapon: WeaponId, m: TargetMode): void;  // the card calls it
// targetPicker (as before) now means: the card's Aim row is showing for this tower
```

`settings.liveScreens` defaults to true; a stored value counts only once the player has chosen it with the switch
(`setSettings({ liveScreens })` marks it), so players who never touched it get "goes on".

**A new tower's aim:** the card applies `run.lastAim` itself to every tower it has not seen yet (a watcher in the
dock, once per new tower id; no placing code needed). PLACING need not call anything.

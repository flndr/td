# Browser checks of the game

These scripts drive the game in headless Chromium (Playwright) the way a phone does: touch, device scale 2 or 3,
real touch events for taps, holds, drags and pinches. They check the fight screen with the tower interface of
`concept/docs/next/TOWER_UI.md` (direction A, "card, then sheet"). They are `.cjs` files, so `bun test` does not
pick them up.

## What each check covers

| Check | Build | Covers |
| --- | --- | --- |
| `play.cjs` | QA | Towers placed by tap; the marks on towers (the needs the board's view holds for each tower, the same `towerNeeds` the card reads: points, the star for a form, no tab when nothing is left); the card: as tall as the dock (the board does not move), six buttons in their order and sizes, Skills gold with its reason, Next, close, the wave bar hidden; Skills opens the drawer (280 px, on the card) with the fight going on; the four tabs and More; a form and its upgrades; lanes by tap and by the plus held; the gold frame on the lane bought last; the board lifting under the drawer and sliding back; taps on the lifted board; Next (the nearest tower with something to spend, the drawer following); a second weapon, its bar and a synergy at level 40; Copy build and "Start this tower over" behind More; Aim: the usual three, All nine, "Also set my other", a new tower on the last aim; Train +1 by tap and by hold, Max and "no gold" (exact sums); the gold button's sheet with both ways of training every tower (the sums shown are what is spent); Sell with its question (Keep, Sell, the exact refund); the setting "The fight waits"; a refusal (Max with no gold) keeping the message line at least 1.5 s against a newer message (an aim chosen right after), which then shows. |
| `drag.cjs` | QA | The tray of seven; a weapon in the hand by tap (no ghost; its description only the first time it is taken in a run); a tap on a lit pad places at once, with Undo in the place bar left of Done (its own words as the bar's first line, at least 44 x 44, inside the screen) and not on the message line; Undo gives back every gold piece and the price; Undo gone after 5 seconds; only the last placing can be taken back; with the weapon out of the hand Undo moves to the message line; six quick taps on free pads in the board's two top rows all place and meet no button; Done; after a drop and after a move Undo on the message line with its own words, a newer message as its own pill under it; the message line not taking taps meant for the board's top rows; dragging by touch: the label at the tower ("Weapon · price gold · reaches N lane tiles"), the zone "Bring it back here to cancel" / "Let go to put it back", "Not here: use a lit pad", a drop on the lane taking the nearest pad, never two towers on one pad, no gold; moving by tap at once with Undo (the old pad and the fee back), Cancel; a mouse drag and a click on a desktop window. |
| `zoom.cjs` | QA | Pinch in and out, the 1x button, taps at 2x on a tower (its card) and on an enemy (its card, the view marks it), a drag at 2x onto a pad in view and onto one out of view (the view scrolls at the edge), double tap in and out, a one-finger pan, nothing zooming under the pause card, the board live under the drawer (a pinch zooms, a tap selects another tower), the page never zooming or scrolling; the wheel and a mouse pan on a desktop window. |
| `elements.cjs` | QA | A Cannon at 14: "form first", the form taken in the drawer, "Element ready" on the marks, on the card and on the tab, the drawer opening on Element; the eight; Poison taken; its three branch rows; element points on the marks in the element's colour; a branch spent down at 40 (a new mechanic and the keystone get a look first; the plus repeats while held); changing refused during a wave with the reason on the message line; an enemy with Toxicity, its card and details; changing to Frost and removing it between waves (points back, the gem back on the marks); the element kept after a reload. |
| `foes.cjs` | QA | With synthetic data patched into the live fight where noted in its log: the wave bar and the wave panel (a siege, a newcomer, a boss), the card taking the wave bar's place, what towers aim at (the Cannon's usual three, all nine with three starred, Crowd refused for Plasma with its reason), the enemy card and its details, the boss line in the top bar, the pause card, the win card, the title with a saved run. |
| `pubsmoke.cjs` | published | No QA handle; Play; a tower placed by tap (found from the screen alone) with Undo in the place bar giving the gold back; its card and the drawer; a tower placed by drag with its label; a wave. |
| `site-game.cjs` | the site | The game in the assembled site at `<SITE>rpg/`: no QA handle; a weapon dragged onto the board by touch (label, zone, gold, Undo on the message line); a tap that places at once (Undo in the place bar while the weapon is in the hand); the card; a wave; no request to another host. |

Every check also counts console errors, page errors and failed requests, records each touch target it used and
fails any under 44 x 44 px, and fails anything wider than the screen at the points where it looked. It ends with
one line: `ALL OK`, or `FAILED: n` with the reasons above it, and exits non-zero on failure. `lib.cjs` holds the
shared helpers; `serve.cjs` is a small static server.

## Making and serving the two builds

From the repository's root (`nice` because the builds are heavy):

```sh
OUT=/tmp/bfg-builds
VITE_QA=1 nice -n 10 bunx vite build --config vite.rpggame.config.ts --outDir $OUT/dist-qa --emptyOutDir
nice -n 10 bunx vite build --config vite.rpggame.config.ts --outDir $OUT/dist-pub --emptyOutDir
node scripts/checks/serve.cjs $OUT/dist-qa 8966 &    # prints its process id
node scripts/checks/serve.cjs $OUT/dist-pub 8967 &
```

The QA build has the handle `window.__game` (the fight with its cheats `addGold` and `setLevel`, and the board's
view) when it is opened with `?qa`; the checks add `?qa` themselves. The published build has no handle.

For `site-game.cjs`, the assembled site: `SITE_COMMIT=$(git rev-parse HEAD) bun scripts/site-assemble.ts --build`
writes `site-out/`; serve it under `/td/`, as GitHub Pages does, for example with
`node scripts/checks/serve.cjs site-out 8947 /td/`, and pass `SITE=http://127.0.0.1:8947/td/`.

Stop each server by its process id (`kill <pid>`) when done.

## Running

One check at one size (the size is width and height in CSS px):

```sh
PORT=8966 node scripts/checks/play.cjs 390 590
PUB_PORT=8967 node scripts/checks/pubsmoke.cjs 360 520
SITE=http://127.0.0.1:8947/td/ node scripts/checks/site-game.cjs 390 760
```

All of them at 390 x 590, 360 x 520 and 390 x 760, one line per check and size and a total:

```sh
sh scripts/checks/run.sh 8966 8967                              # site-game skipped
sh scripts/checks/run.sh 8966 8967 http://127.0.0.1:8947/td/
```

Environment: `PORT` (QA build, default 8966), `PUB_PORT` (published build, default 8967), `HOST` (default
localhost), `SITE` (default `http://127.0.0.1:8947/td/`), `CHECK_SHOTS` (screenshots, default `bfg-checks` under the
system temp directory), `CHECK_LOGS` (run.sh's logs, default `bfg-checks-logs` there). A whole run of the 21 takes about
an hour on a busy four-core machine.

## Notes for reading the results

- The QA build's fight is the test fight: every new tower starts on First, not on its weapon's own mode
  (`createTestFight` sets `defaultTargeting: false`). The checks allow for it.
- Gold sums are compared with the fight held still (the pause button, or the fight's own pause where the board
  must take taps), so that no kill pays gold in between.
- The canvas cannot be read, so the marks on towers are checked through what the board's view holds for each
  tower (`view.raw().tvs.get(id).nd`, the result of `towerNeeds`), against the fight's data.

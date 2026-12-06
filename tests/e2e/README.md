# Touch end-to-end checks (not part of `bun test`)

Playwright scripts that drive the real game with real touch input (CDP `Input.dispatchTouchEvent` in a
touch-enabled phone context), against a built page. File names end in `.e2e.cjs`, so `bun test` never
picks them up.

- `ghost-tap.e2e.cjs`: a tap on a tower only selects it. It taps towers on every board row with the panel
  closed, with another tower's panel open, and as fast double taps; opens a build-pick sheet with a board
  tap; checks that selling an upgraded tower asks once and that the build tray ends inside the screen.
  Exit code 1 on any failure.
- `flows.e2e.cjs`: the player flows, a screenshot each: title waiting for the first board, arming the tray
  (touch tap, Playwright tap, mouse click), tap-then-tap and drag placement, scenery and lane refusals,
  five upgrades, Advance and pick, changing the last pick, the epic perk, a deferred pick, Rally champion,
  Treasury panel, perks badge, speed, pause, reference page, sell, a world-age change with its boss, game
  over and the shop (Heirloom). Exit code 1 on any failed step.
- `loading.e2e.cjs`: first load, a tower advancing into an age whose art is not fetched yet, and a world-age
  change, with screenshots; `SLOW=1` throttles the connection (400 ms latency, 60 KB/s).
- `wave-hints.e2e.cjs`: the next-wave preview marks armoured waves and waves with Menders, and the tray's
  info line explains them (not cut off). Exit code 1 on failure.
- `resume.e2e.cjs`: run save and continue (mid-wave reload, pick sheet open, perks waiting, corrupted saves,
  shards paid once on abandon and game over). Exit code 1 on failure.
- `move.e2e.cjs`: MOVE from the tower panel: move to a free tile, swap two towers, a double tap that must not
  confirm, scenery refused, not enough gold, cancel. Exit code 1 on failure.
- `machines.e2e.cjs`: the MACHINE game from the title to the result card: the tray (arm, tap, drag, the
  rising price), an empty machine and its first mastery, the panel (level up, the next node of a followed
  build, targeting), following a preset, saving a build and making it the default, copy and follow, the
  embedded machine screen (a node bought by hand with its before/after, a refund with its pause, the
  character sheet), the double tap, the chip for unspent points, Level all, the item pick, fitting in the
  fight, the stash, move, a reload in the middle of a wave and Continue, the first age change (a long march:
  `QUICK=1` skips it), sell with confirm, the result card and the run record. Sizes of tap targets are
  measured on the way. Exit code 1 on failure.
- `lib.cjs`: shared helpers (touch tap and drag, screenshots).

## Two games in one build

A build made with `VITE_QA=1` (and the dev server) starts the machine game by default; `?machines=0` starts
the tower game, `?machines=1` the machine game in any build (src/ui/machines/mode.ts). The tower game's
scripts above therefore run with `URL=http://127.0.0.1:4173/?machines=0`; `machines.e2e.cjs` runs with the
plain address.

## Run

```sh
VITE_QA=1 bunx vite build --outDir /tmp/td-qa      # VITE_QA exposes window.__td, which the scripts read
bunx vite preview --outDir /tmp/td-qa --port 4173 --strictPort &
export URL='http://127.0.0.1:4173/?machines=0'          # the tower game
NODE_PATH=/opt/node-tools/node_modules node tests/e2e/ghost-tap.e2e.cjs
VP='{"width":320,"height":568}' NODE_PATH=/opt/node-tools/node_modules node tests/e2e/ghost-tap.e2e.cjs
NODE_PATH=/opt/node-tools/node_modules node tests/e2e/flows.e2e.cjs
SLOW=1 NODE_PATH=/opt/node-tools/node_modules node tests/e2e/loading.e2e.cjs
URL=http://127.0.0.1:4173/ NODE_PATH=/opt/node-tools/node_modules node tests/e2e/machines.e2e.cjs   # the machine game
URL=http://127.0.0.1:4173/ VP='{"width":375,"height":667}' NODE_PATH=/opt/node-tools/node_modules node tests/e2e/machines.e2e.cjs
```

Environment: `URL` (default `http://127.0.0.1:4173/`), `VP` (viewport JSON, default 390 x 844), `SHOTS`
(screenshot folder, default `<tmp>/td-e2e-shots`), `PFX` (screenshot name prefix). Playwright is the
preinstalled one in `/opt/node-tools/node_modules` (no dependency of this project).

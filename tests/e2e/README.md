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
- `short.e2e.cjs`: the MACHINE game on a SHORT screen (the page viewer inside a phone browser gives the game
  about 390 x 590 CSS px, not a phone screen): one short run by touch, and on every screen an audit that
  nothing pressable is cut off, covered or under 44 px, that overlays fit or scroll inside themselves by touch
  with their primary action in sight, and that the open panel leaves its machine in view. Run it at 390 x 590,
  375 x 550 and 360 x 520, and once with `BOXED=1` (the window stays tall, only the app's root is boxed: what a
  `vh` or a height media query would get wrong). Exit code 1 on failure.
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
URL=http://127.0.0.1:4173/ VP='{"width":390,"height":590}' NODE_PATH=/opt/node-tools/node_modules node tests/e2e/short.e2e.cjs      # the page viewer's size
URL=http://127.0.0.1:4173/ VP='{"width":360,"height":520}' BOXED=1 NODE_PATH=/opt/node-tools/node_modules node tests/e2e/short.e2e.cjs
```

Environment: `URL` (default `http://127.0.0.1:4173/`), `VP` (viewport JSON, default 390 x 844), `SHOTS`
(screenshot folder, default `<tmp>/td-e2e-shots`), `PFX` (screenshot name prefix). Playwright is the
preinstalled one in `/opt/node-tools/node_modules` (no dependency of this project).

## Short screens: how the layout is sized

The app never reads the phone screen. Its root (`#app`) fills its containing block and `src/ui/measure.ts`
measures it with a ResizeObserver: `--app-w` / `--app-h` in px, the class `hs` at 700 px or less and `hv` at
620 px or less. Style sheets write `:where(.hs) ...` / `:where(.hv) ...` where they used height media queries,
and `var(--app-h)` where they used `vh`. The machine screen (`src/mastery/embed.tsx`) measures its own height
the same way (`mt-short` at 640 px or less, `--mt-h`). A wrapper page with a 390 x 590 iframe, or `BOXED=1`
above, shows the result.

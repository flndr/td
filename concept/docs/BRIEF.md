# Tower defense game — shared brief for all build agents

> **Superseded in part (2026-12-06).** The tower system and the ages changed: one AI machine with a mastery tree, starting in the Industrial Age. Read `concept/docs/VISION.md` first; where this file says something else, VISION.md wins. This file is kept as history.

Read this whole file, then `/home/user/td/src/types.ts` (the contract), before writing code.

## What the player asked for (their words, paraphrased closely)

- A tower defense game that runs in the browser, **optimized for iOS** (iPhone, portrait, Safari and the Claude iOS app's built-in page viewer).
- "Different tower types, upgradable towers, the usual stuff."
- "What I don't want is like a puzzle game. I want to become super strong and kill super many waves and have fun." So: a power fantasy with a generous economy, not a tight optimisation puzzle.
- After seeing four static mock-ups they chose: the **dark neon look** overall, the **swarm-style enemies** (hundreds of small dots flowing down the lane), and asked for **more distinctive towers** and a board that is **not flat and boring** — "a bit of texture, or a bit more interesting".

## The game in one paragraph

Portrait, one screen, no scrolling. A fixed lane snakes down a 10 x 14 tile board; towers go on any free tile (no mazing). Waves come on a timer and never wait for the player; the player can call the next wave early for bonus gold. Eight towers with one clear job each. Every tower has three upgrade tracks (one unlimited) that can be bought x1, x10 or Max, and visibly evolves through Mk tiers. Kills give XP; each level-up pauses the game for a pick of one of three stacking global perks. Boss every 10 waves, endless scaling, best-wave record, and a few permanent upgrades bought with shards between runs.

## Look

- Dark neon sci-fi. Deep blue-black board, glowing line art, additive light. Font: Chakra Petch (Google Fonts) with a system-ui fallback.
- **Towers are cool-coloured, enemies are warm-coloured.** That rule makes the screen readable at a glance. Tower colours are in `config.ts` (cyan, blue, ice, violet, mint, green, white, plus gold for the Mint). Enemies are orange / amber / red / hot pink.
- Reference for palette and HUD styling: the chosen static mock-up at `/tmp/claude-0/s/158573741181/scratchpad/canvas/project/Main.dc.html` (HTML, readable as text). The real game should be clearly richer than that mock-up, not a copy of it.

## Stack and layout

- TypeScript (strict), Vite, Bun as package manager and script runner, Preact + @preact/signals for the DOM UI. Everything is already installed in `/home/user/td`. The battlefield is a plain 2D `<canvas>`; the UI is DOM on top.
- `bun run typecheck`, `bun run build` (one self-contained `dist/index.html` via vite-plugin-singlefile), `bun test`, `bunx vite --port <your port> --strictPort`.
- Do not add dependencies or edit `package.json`, `tsconfig.json` or `vite.config.ts`. If you believe one is needed, say so in your report instead.

### Who owns which files (edit only your own)

| Area | Files | Owner |
|---|---|---|
| Contract | `src/types.ts` | lead (you may ADD fields you need; never rename or remove; re-read the file right before editing it and keep the edit small, other agents edit it too) |
| Sound | `src/audio.ts` | done — do not edit |
| Simulation | `src/config.ts`, `src/path.ts`, `src/game.ts`, `scripts/`, `tests/` | simulation agent |
| Visuals | `src/fx.ts`, `src/render.ts`, `src/sprites.ts`, `showcase.html`, `src/dev/showcase.ts` | visuals agent |
| App shell + UI | `index.html`, `src/main.ts`, `src/save.ts`, `src/ui/**`, `src/dev/fake-*.ts` | UI agent |

Three agents are working at the same time against `src/types.ts`. Files owned by others may not exist yet or may be half-written when you type-check; errors inside files you do not own are not yours to fix. Code against the interfaces in `types.ts`.

### How the pieces talk

- `new Game(opts)` implements `GameApi`. It is pure logic: no DOM, no canvas, no timers. It reports visual events through `opts.fx` (`FxSink`) and sounds through `opts.sfx`.
- `new Fx()` implements `FxApi` (particles, beams, floating text). `new Renderer(canvas, fx, view)` implements `RendererApi` and draws a `RenderState` plus the `Fx` contents plus the `ViewState` (selection, placement ghost).
- The app shell owns the loop: fixed 1/60 simulation steps (1x / 2x / 3x speed), then `fx.update(dt)`, then `renderer.draw(now)`; it owns input, pause, saving and the Preact UI.
- Sounds for simulation events (shots, kills, leaks, wave start, level-up, tier-up, boss, game over) are played by the Game through `sfx`. Sounds for the player's own taps (place, upgrade, sell, error, ui, perk) are played by the UI.

## Hard constraints

- **iOS first.** 44 px minimum touch targets. No hover-only affordances. `viewport-fit=cover` with `env(safe-area-inset-*)` padding. No zoom, no text selection, no rubber-band scrolling, no double-tap delay.
- **Performance on a phone.** Target 60 fps with ~400 enemies, 40 towers and heavy effects on screen at 3x speed. On the canvas: never use `shadowBlur`, `filter` or freshly created gradients per frame — pre-render glows and sprites into offscreen canvases once and `drawImage` them, use `globalCompositeOperation = 'lighter'` for light. Cap device pixel ratio at 2. Cap particle counts. Avoid per-frame allocations in hot loops (reuse objects and arrays).
- **Runs inside a sandboxed page viewer** as well as a normal browser tab: `localStorage` may be missing or throw (always try/catch and keep working without it); `alert`/`confirm`/`prompt` do nothing; audio can only start from a tap; the only external hosts that load are Google Fonts. Everything else must be in the bundle.
- Do not run any git commands. Do not commit.

## Verifying your work

- Chromium and Playwright are pre-installed: `require('playwright')` works from any directory and `chromium.launch()` needs no options. Never run `playwright install`. Emulate a phone with a 390 x 844 viewport, `deviceScaleFactor: 2`, `isMobile: true`, `hasTouch: true`.
- Look at your own screenshots (the Read tool shows PNGs) and iterate until the result is good, not merely present.
- Put scratch files and screenshots under `/tmp/claude-0/s/158573741181/scratchpad/<your-area>/`, never in `/home/user/td`.
- In your final report: what you built, what you verified and how, what you could not verify, any additions you made to `types.ts`, and the absolute paths of your best 2–4 screenshots.

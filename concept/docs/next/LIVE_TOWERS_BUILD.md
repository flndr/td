# Towers rendered on the player's device: the lead's brief for the prototype

The owner's task of 13 December 2026, in their words: "I want to stop baking tower pictures ahead of time. Build a
prototype of rendering towers on the player's device instead: The first time a tower combination is needed (gun,
form, second weapon), render it with three.js on the device from the existing models in art/rpg into the same kind
of pictures the game uses today (16 facings, shadows, the portrait), keep them, and reuse them. The fight keeps
drawing flat pictures as it does now. Start with one gun only: the Gunner with its three forms and all six second
weapons. Put it behind a switch so the baked pictures stay the default and the fallback. Do not remove the bake
pipeline or any baked picture yet. Let the running bake finish."

And what they want to see: "an artifact I can open on my iPhone: baked and device-rendered towers side by side, at
board size and as portraits; measured on the device: time to render one combination, time for a full late board of
24 towers, memory used, and whether the fight stutters while a new combination is being rendered; how much extra
download three.js and the model code add, against how much picture download it saves; what happens when the device
cannot render (fallback). Tell me plainly where the look differs from the baked pictures and what you would give
up. Then ask me before converting the other guns, the enemies or the bosses. No balance changes."

A second question from the owner the same hour: "Does it make sense to only use 16 facings? If we have the 3D
model, why do we need 16 facings? This could be done better, right?" The lead's answer: the prototype measures it.
The same renderer feeds three ways of using it, and the comparison page lets the owner switch between them on
their own phone: **16 facings kept** (as specified), **32 or 64 facings kept**, and **any angle** (the tower
rendered again whenever it turns, one picture per tower on the board). The game itself stays as specified.

## What exists (read before you start)

- `art/rpg/README.md`: the art scheme, whole. Every tower is a shared base, a head (the weapon, plain or one of
  three forms) in 16 facings and, with a second weapon, that weapon's hardware on the head. The models are
  three.js code: `art/rpg/tower.js` (`assemble`, the module lists), `art/rpg/weapons/gunner.js`,
  `art/rpg/secondary/*.js`, `art/rpg/base.js`, `art/rpg/kit.js`, `art/rpg/parts.js`, on the shared kit `art/kit/`
  (`engine.js`: camera, sun, `renderSprite`; `pack.js`).
- The bake renders them in headless Chromium: `art/rpg/board.js` (`bakeHead`, `bakeHardware`, 312 px a tile with
  2 x 2 samples a pixel, 16 facings, one shadow per facing at half size, muzzle points), `art/rpg/portrait.js`
  (1536 px), `art/rpg/render.js` (the glow pass for the light strips, `renderTower`), `art/rpg/layers.js` (each
  upper layer cut by the layers below it and carrying its shadow on them).
- `art/rpg/review.html` already runs the models in an ordinary browser through Vite: the models are plain ES
  modules that import `three` (a devDependency, 0.187).
- The game draws only pictures: `src/rpg/art/types.ts` (the data's shape and the drawing rules),
  `src/rpg/art/manifest.ts` (generated), `src/rpg/art.ts` (`towerBoardArt`, `towerPortrait`, `drawTower`,
  `drawTowerShadow`, `towerFacing`), `src/rpg/view/towers.ts` and `atlas.ts` (loading and drawing on the board),
  `src/rpg/ui/portrait.tsx` (the portrait on the tower's card and page).
- The game's build is one HTML file with the art beside it (`vite.rpggame.config.ts`); settings live in
  `src/rpg/game/store.ts` and are shown by `SettingsCard` in `src/rpg/game/overlays.tsx`.

## What is fixed

- **Scope: the Gunner only.** Its four heads (`plain`, `rapid`, `heavy`, `precision`) alone and with each of the six
  second weapons (`cannon`, `missile`, `railgun`, `arc`, `beam`, `plasma`): 28 combinations. Every other gun, the
  enemies and the bosses stay baked.
- **A switch, baked by default.** A setting "Tower pictures": "Baked" (the default) or "Made on this device
  (trial: the Gunner)". With the switch off the game behaves exactly as today and loads no byte of three.js or of
  the model code.
- **Baked is also the fallback.** If the device cannot render (no WebGL, the context is lost, an error, too slow
  by a limit you state), the tower shows its baked picture and the game says so once in plain words. A tower is
  never missing and never blank.
- **The fight keeps drawing flat pictures.** The device makes the same kind of data the game uses today (frames
  with anchors, one shadow per facing, muzzle and ground points, the portrait's layers and box) and the board's
  drawing code stays as it is.
- **Nothing under `art/` is edited and nothing baked is removed.** A bake of the older guns' art is running for
  hours and reads those files; an edit there would change what it bakes. Import the art modules as they are. If
  you need a change in `art/`, write it into your report.
- **No balance changes.** Nothing under `src/rpg/sim`, `src/rpg/data`, `src/rpg/model` or `balance/` is touched.
  Muzzle points of device-made pictures must agree with the baked ones (they place shots).
- **Kept pictures are reused**: within a visit from memory, across visits from the browser's store where the
  browser allows one, and never rendered twice for the same combination, size and renderer version.

## Who builds what

New code lives in `src/rpg/live/`. Nobody edits another owner's files; say what you need in your report.

| Owner | Builds | Files |
| --- | --- | --- |
| RENDER | The renderer on the device, loaded only when asked for (its own chunk with three.js and the art modules). From a combination and a size it makes the board set (base, head and hardware frames at N facings, the shadows, muzzle and ground points, tops) and the portrait layers with their box, in the game's own data shape, at a number of pixels a tile chosen for the screen (not 312). Spread over frames with a time budget so that a running fight is not held up; it can be cancelled. One frame at any angle as fast as it can be done (for the "any angle" way). Quality options with what each costs (samples a pixel, the glow, the shadow). Says whether the device can render at all and reports a lost context. Frees what it holds. | `src/rpg/live/render/**`, new `tests/rpg_live_render.test.ts` |
| KEEP | Keeping and reusing: a store of rendered sets by combination, size, facings and renderer version; in memory first, in the browser's store (IndexedDB) when there is one, working without it; the bytes it holds, counted exactly; a limit with the least recently used set leaving first; clearing. | `src/rpg/live/keep/**`, new `tests/rpg_live_keep.test.ts` |
| GAME | The switch and the fallback in the game: the setting and its words; `towerBoardArt` and `towerPortrait` giving the device-made set for a Gunner when the switch is on and the set is ready, the baked one until then and whenever the device cannot; asking for a set when a tower is placed, changes its form or second weapon, or its page opens; the pictures changing over without a flicker; the one-time message when the device cannot render; the game's build emitting the renderer as a separate file that is fetched only with the switch on. | `src/rpg/live/index.ts`, `src/rpg/live/game.ts`, `src/rpg/art.ts`, `src/rpg/view/towers.ts`, `src/rpg/view/atlas.ts`, `src/rpg/ui/portrait.tsx`, `src/rpg/game/store.ts` (the setting only), `src/rpg/game/overlays.tsx` (the settings card only), `vite.rpggame.config.ts`, new `tests/rpg_live_game.test.ts` |
| PAGE | The comparison page for the owner's iPhone, a page of its own that is built to a folder and published as an artifact (it may load its own files by relative path; nothing from other hosts). See "The page" below. | new `live-towers.html`, `vite.livetowers.config.ts`, `src/rpg/live/page/**`, a `build:livetowers` script in `package.json` |
| SIZES | The download count, by a script that builds and measures rather than estimates: three.js as bundled (tree-shaken), the kit and parts every gun shares, the Gunner's own model code, each second weapon's, each as minified, gzip and brotli bytes; against the baked pictures' bytes from the manifest (one combination on the board, with its portrait, the Gunner whole, and what all seven guns would come to); for a player who meets 5, 15 and 40 combinations in a visit. Written as data the page shows and as a short guide. | new `scripts/live-sizes.ts`, `src/rpg/live/page/sizes.json` (generated), `concept/docs/LIVE_TOWERS.md` (the guide: what the prototype is, how to build the page, how the count is made) |
| LOOK | Starts when RENDER's first version stands. Compares device-made and baked pictures of all 28 combinations at board size (as the board draws them at 390 x 590, device scale 3) and as portraits: difference pictures, numbers, and a plain list of where and why they differ (edges, the glow, shadows, colour, fine detail), with what each quality option changes. Checks that muzzle points and anchors agree. Its findings go into the page as "Where the look differs". | `src/rpg/live/page/look.json` and its pictures (generated), new `scripts/live-look.ts` |

The lead integrates, publishes the artifact and asks the owner what to convert next.

## The page (PAGE; the others feed it)

For a phone first (390 px wide, touch, targets at least 44 px, text at least 11 px, nothing wider than the screen),
in the game's dark look, plain words, British spelling, no dashes as punctuation. Sections:

1. **Side by side.** A picker of the 28 combinations. Baked and device-made at board size exactly as the board
   draws them (and the same enlarged three times so differences can be seen), a row of all facings turning, and
   the two portraits. A slider or toggle to lay one over the other.
2. **Measured on this device.** Buttons that run the measurement here and now and show the numbers: one
   combination (board set, portrait, both); a full late board of 24 towers of mixed combinations, cold and again
   from the kept pictures; the memory held by the kept pictures in bytes (counted exactly) and the browser's own
   figure where the browser gives one (an iPhone does not: say so on the page); and **the stutter test**: the real
   fight and the real board view running a late wave while a new combination is rendered, with the longest frame,
   the frames over 33 ms and over 50 ms, against the same fight with nothing being rendered.
3. **16 facings or more.** The same tower turning with 16, 32 and 64 kept facings and at any angle (rendered again
   whenever it turns), each with its time, its memory and its frame times with 24 towers turning at once.
4. **Download.** SIZES' count as a small table and one sentence: what is added once, what is saved per
   combination, and from how many combinations on it is a saving.
5. **When the device cannot render.** A button that pretends it cannot (and the true state of this device): what
   the player sees then.
6. **Where the look differs, and what would be given up.** LOOK's list with its pictures.
7. **Copy my results.** One button that puts every number measured on this device, with the device's own
   description of itself, into a text the owner can paste back to the lead. No data leaves the page by itself.

Every number on the page is measured or counted, and says which. Nothing is estimated without saying so.

## Order

1. **RENDER first**: within its first minutes, before building, it appends a section "## What the others read:
   RENDER" to this file with the exact names and types the others call (asking whether the device can render,
   rendering a board set and a portrait with progress and cancelling, one frame at any angle, the options, the
   data's shape, how to load the chunk). Then it builds. KEEP does the same for its store.
2. KEEP, SIZES, GAME and PAGE start at once and code against the published names; they re-read the end of this
   file every few minutes until the sections are there.
3. LOOK starts when the lead says RENDER's first version stands.
4. The lead integrates: typecheck, the whole test suite, the browser checks of `scripts/checks/` with the switch
   off (nothing may change) and on, the page built and looked at, the artifact.

## Rules for everyone

- **No git.** The lead commits snapshots while you work.
- Work in `/home/user/td`; scratch files and builds in
  `/tmp/claude-0/s/158573741181/scratchpad/live/<your name in lower case>/`. Append your section to this file with
  the Edit tool, re-reading its end right before; never overwrite the file.
- TypeScript strict; `bunx tsc --noEmit` and your own tests before you report. Several agents edit at once: an
  error in a file you do not own is not yours to fix; wait and run again, and name it if it stays.
- **With the switch off nothing changes**: the game's main bundle must not grow by the renderer, and
  `sh scripts/checks/run.sh` (see `scripts/checks/README.md`) must pass as before.
- See your work in a browser before you report (Playwright: `require('playwright')`, `chromium.launch()` with no
  options; a phone is `hasTouch: true, isMobile: true`, device scale 3). This machine has no graphics card:
  WebGL here is slow software rendering, so times measured here say nothing about a phone. Do not report them as
  if they did; the page measures on the owner's phone. Use small sizes while you iterate.
- Your own static server on your own port (RENDER 8981, KEEP 8982, GAME 8983, PAGE 8984, SIZES 8985, LOOK 8986),
  stopped by its process id when you are done; never a broad kill. Other jobs share the 4 cores (the art bake, the
  lead's checks): `nice -n 10` for builds and long runs.
- Nothing is copied from another game. The word "Tesla" never appears. The owner is "the owner" or "they".
- If a permission is refused to you, say what was refused; do not work around it and do not ask the lead to do it.
- Report at the end, to the lead: what you built, the files, what you checked and how, what is not done, what
  differs from this brief and why, and what you would ask the owner. Short and exact.

## What the others read: KEEP

One module, `src/rpg/live/keep/index.ts` (no three.js, no art modules: safe for the main bundle and the page).
The store is generic in the set's data `D` (RENDER's board set or portrait data, without its pictures); the
pictures travel beside the data so the store can count them and keep them as blobs. RENDER's `LiveBoardSet` and
`LivePortraitSet` already are a `MadeSet` (data + pictures with images), so no adapter is needed:
`keep.getOrMake(boardKey(combo, { ppt, facings, quality: liveQuality(q), version: LIVE_RENDER_VERSION }),
() => renderer.board(combo, { ppt, facings, quality: q }).done)`. KEEP imports nothing from RENDER.
(Updated after RENDER published: `boardKey`, `portraitKey`, `KeptSet.images`, `KeptSet.bytes` added.)

```ts
import { openKeep, keepId, type Keep, type KeepKey, type KeepPicture, type MadeSet, type KeptSet,
  type KeepSummary, type KeepOptions } from './live/keep';

interface KeepKey {
  weapon: string;                 // 'gunner'
  spec: string;                   // 'plain' | 'rapid' | 'heavy' | 'precision'
  secondary: string | null;       // null or 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam' | 'plasma'
  kind: 'board' | 'portrait';
  ppt: number;                    // board: pixels a tile; portrait: the portrait's size in px
  facings: number;                // board: 16, 32 or 64; portrait: 1
  quality: Record<string, string | number | boolean>;  // RENDER's quality options; key order does not matter
  version: string | number;       // RENDER's renderer version: bump it when the pictures change
}
function keepId(key: KeepKey): string;   // the stable string the store files a set under
/** Keys as RENDER makes sets: quality is the full LiveQuality (liveQuality(...)), version LIVE_RENDER_VERSION. */
function boardKey(combo: LiveCombo, o: { ppt: number; facings: number; quality: object; version: string | number }): KeepKey;
function portraitKey(combo: LiveCombo, o: { size: number; quality: object; version: string | number }): KeepKey; // facings 1

/** A picture as handed to the store: a drawable image, a blob, or both (the store makes the missing one). */
interface KeepPicture { name: string; width: number; height: number; image?: CanvasImageSource; blob?: Blob }
/** What the caller's make function returns. D must survive structured cloning (plain data, no functions). */
interface MadeSet<D> { data: D; pictures: KeepPicture[] }
/** What the store gives back: every picture decoded and drawable. */
interface KeptSet<D> {
  id: string; key: KeepKey; data: D;
  pictures: { name: string; width: number; height: number; image: CanvasImageSource }[];
  picture(name: string): CanvasImageSource | null;
  images: Record<string, CanvasImageSource>;   // the same by name: the `images` argument of drawTower etc.
  bytes: number;                       // decoded bytes of its pictures (w x h x 4 each)
  from: 'made' | 'memory' | 'store';   // where this answer came from (made now, this visit's memory, the browser's store)
}

interface KeepOptions {
  name?: string;                  // IndexedDB database name, default 'bfg-live-towers'
  version?: string | number;      // the current renderer version: sets of any other version are dropped on open
  memoryBytes?: number;           // limit for decoded pictures in memory (w x h x 4 each), default 96 MB
  storeBytes?: number;            // limit for blobs in the browser's store, default 192 MB
  indexedDB?: IDBFactory | null;  // default globalThis.indexedDB; null = memory only
  openTimeoutMs?: number;         // an open that never answers (some frames) counts as no store, default 2000
  codec?: KeepCodec; now?: () => number;   // for tests only: blob encode/decode, the clock
}
function openKeep<D>(options?: KeepOptions): Promise<Keep<D>>;   // never rejects: without a store it is a memory store

interface Keep<D> {
  readonly mode: 'store' | 'memory';   // 'memory' when the browser gives no usable IndexedDB, or it failed
  readonly why: string | null;         // in plain words, why it is a memory store (null in 'store' mode)
  peek(key: KeepKey): KeptSet<D> | null;                 // memory only, at once
  get(key: KeepKey): Promise<KeptSet<D> | null>;         // memory, then the browser's store; never makes
  getOrMake(key: KeepKey, make: () => Promise<MadeSet<D>>): Promise<KeptSet<D>>;
      // memory, then the store, then make(); two callers asking for the same key at once share one make().
      // If make() rejects, every waiting caller gets that rejection and nothing is kept. A caller that
      // waited for another's make gets the same `from` ('made'); summary().counts.shared counts them.
  pin(key: KeepKey): () => void;       // a set on the board: never dropped from memory while pinned; call the
                                       // returned function to release (pins count; releasing twice is harmless)
  setLimits(limits: { memoryBytes?: number; storeBytes?: number }): void;  // drops least recently used at once
  clear(): Promise<void>;              // memory and the store, every version (pinned sets stay in memory)
  clearOlder(version: string | number): Promise<number>; // drop every set whose key.version differs; returns count
  summary(): KeepSummary;
  flushed(): Promise<void>;            // resolves when writes to the browser's store have finished (tests, page)
  close(): void;
}

interface KeepSummary {
  mode: 'store' | 'memory'; why: string | null;
  memory: { sets: number; pictures: number; bytes: number; limit: number; pinnedSets: number; pinnedBytes: number };
  store: { sets: number; blobBytes: number; dataBytes: number; limit: number } | null;  // null without a store
  counts: { made: number; fromMemory: number; fromStore: number; shared: number; dropped: number; writeErrors: number };
}
```

Counting: memory bytes are exact for what the store holds decoded, `width x height x 4` for each picture; store
blob bytes are the exact sum of `Blob.size` of what was written; data bytes are the UTF-8 length of the data as
JSON (the browser's own bookkeeping on disk is not visible to a page). Writes to the browser's store happen after
the set is returned, so they never hold up the caller. Pictures given only as images are encoded to PNG for the
store (lossless, alpha kept); pictures read from the store are decoded with `createImageBitmap`.

## What the others read: RENDER

Two kinds of file. `src/rpg/live/render/index.ts` is the small typed entry: types, constants, the device check and
`loadLiveRenderer()`. It imports no three.js and no art module (safe for the main bundle and the page; it pulls in
nothing but itself). Everything heavy (three.js, `art/kit`, `art/rpg`) sits behind ONE `import('./engine')` inside
`loadLiveRenderer()`, so Vite makes it a chunk of its own; the weapon and second-weapon models are further
`import()`s inside that chunk (one small chunk each, fetched when a combination needs it). Nothing else may import
`src/rpg/live/render/engine.ts` or anything it imports statically.

```ts
import { liveRenderSupport, loadLiveRenderer, liveCovers, liveBoardPpt, LIVE_SCOPE, LIVE_QUALITY, LIVE_RENDER_VERSION,
  liveQuality, liveQualityKey, pictureToBlob, LiveRenderError,
  type LiveCombo, type LiveQuality, type LiveQualityName, type LiveRenderer, type LiveJob, type LiveProgress,
  type LiveBoardOptions, type LiveBoardSet, type LiveBoardData, type LivePortraitOptions, type LivePortraitSet,
  type LivePortraitData, type LiveFrameOptions, type LiveFrame, type LivePicture, type LiveSupport } from './live/render';

const LIVE_RENDER_VERSION: number;             // bump when the pictures change (KEEP's KeepKey.version)

/** The one list of what the device may render: today the Gunner's four heads and six second weapons. */
const LIVE_SCOPE: Record<string, { specs: readonly string[]; secondaries: readonly string[] }>;
function liveCovers(weapon: string, spec: string | null, secondary: string | null): boolean;
interface LiveCombo { weapon: string; spec: string; secondary: string | null }   // spec: 'plain' or a PATHS id

/** Can this device render at all? Synchronous, a few ms the first time (makes a throwaway WebGL2 context, checks
 *  float render targets, releases it), then cached. Does not load the chunk. */
interface LiveSupport { ok: boolean; why: string | null; webgl2: boolean; floatTargets: boolean; maxTexture: number }
function liveRenderSupport(): LiveSupport;

/** Loads the chunk and makes the renderer (one per page; a second call gives the same one).
 *  Rejects with LiveRenderError ('unsupported' | 'failed') when the device cannot. */
function loadLiveRenderer(): Promise<LiveRenderer>;

class LiveRenderError extends Error { code: 'unsupported' | 'lost' | 'cancelled' | 'closed' | 'failed' }

/** Quality. Each option with what it costs (GPU = scene draws, CPU = per-pixel work on the main thread). */
interface LiveQuality {
  samples: 1 | 2 | 3;      // samples a pixel per axis (bake: 2, i.e. 2 x 2). GPU fill and all CPU passes scale with samples^2
  lights: 0 | 1;           // light set of the kit: 0 = 20 shadowed light passes, 1 = 36 (the bake's). GPU time ~ passes
  glow: boolean;           // halo of the light strips: one more render of the lit parts + a CPU blur (bake: on)
  layerShadows: boolean;   // shadows an upper layer casts on the layers below: one more render per layer and facing (bake: on)
  rim: boolean;            // the cool rim light of TOWER_LOOK: CPU only, cheap (bake: on)
  detail: boolean;         // the kit's edge/crease pass: CPU only (bake: on)
  shadowMap: 512 | 1024;   // shadow map size of every light pass (bake: 1024)
}
type LiveQualityName = 'bake' | 'phone' | 'fast';
const LIVE_QUALITY: Record<LiveQualityName, LiveQuality>;  // bake = as the bake; phone = the default; fast = least
function liveQuality(q?: LiveQualityName | Partial<LiveQuality>): LiveQuality;   // fills from 'phone'
function liveQualityKey(q: LiveQuality): Record<string, string | number | boolean>; // for KeepKey.quality

/** Pixels a tile the game should ask for: the tile's device pixels at this zoom, rounded UP to a step of 12
 *  (60, 72, ... 120 on a phone; 39 CSS px x DPR 3 = 117 -> 120). Zooming in to 2x doubles it (a second set at
 *  2 x ppt, asked for when the zoom settles; until it is there draw the 1x set scaled up). Never 312. */
function liveBoardPpt(tileCssPx: number, dpr: number, zoom?: number): number;

interface LiveRenderer {
  readonly state: 'ready' | 'lost' | 'closed';
  /** Called once when the WebGL context is lost (the system took it back) with the reason in plain words. Every
   *  running and queued job then rejects with code 'lost'; the renderer stays 'lost' for the rest of the visit. */
  onLost(cb: (why: string) => void): () => void;
  /** The board set of a combination. Jobs run one at a time, in order (board, portrait, frame share one queue). */
  board(combo: LiveCombo, o: LiveBoardOptions): LiveJob<LiveBoardSet>;
  portrait(combo: LiveCombo, o?: LivePortraitOptions): LiveJob<LivePortraitSet>;
  /** One picture of the whole tower (base, head, hardware in one render, no layers) at any angle, with its
   *  shadow, as fast as it can be done: synchronous, NOT sliced (it is one render). For the "any angle" way. */
  frame(combo: LiveCombo, o: LiveFrameOptions): Promise<LiveFrame>;
  /** Frees the models, geometries and cached render targets it can; the context stays (next render is quick). */
  free(): void;
  /** free() and gives the WebGL context back. The renderer is 'closed' after it (a new one needs a reload). */
  close(): void;
}

interface LiveBoardOptions {
  ppt: number;               // pixels a tile (liveBoardPpt); the frames, anchors and points are in these pixels
  facings: 16 | 32 | 64;     // index 0 = east, clockwise on screen, as today
  quality?: LiveQualityName | Partial<LiveQuality>;   // default 'phone'
  budgetMs?: number;         // longest the main thread is held per slice, default 8
  pace?: 'frame' | 'now';    // 'frame' (default): at most one slice per display frame, run just after it;
                             // 'now': slice after slice with only a macrotask between them (measurements)
  signal?: AbortSignal;      // same as job.cancel()
}
interface LiveJob<T> {
  readonly done: Promise<T>;          // rejects with LiveRenderError ('cancelled', 'lost', 'closed', 'failed')
  readonly progress: LiveProgress;    // live numbers, also after the end
  onProgress(cb: (p: LiveProgress) => void): () => void;
  cancel(): void;                     // stops at the next step boundary; nothing of the job is kept
}
interface LiveProgress {
  steps: number; done: number;        // steps of work (one render or one CPU pass each); facings = done / perFacing
  slices: number;                     // how many times it took the main thread
  busyMs: number; elapsedMs: number;  // time on the main thread / from start to end (queue wait excluded)
  longestSliceMs: number;             // the longest hold of the main thread
  overBudget: number;                 // slices longer than budgetMs (a single step that cannot be split)
  firstSliceMs: number;               // includes shader compilation on the first job of a visit
}

/** The board set: KEEP's MadeSet shape (data + pictures). data is plain (structured-clonable); the strings in
 *  base.image, head.image, head.shadowImage, hardware.image, hardware.shadowImage name entries of pictures. */
interface LiveBoardSet { data: LiveBoardData; pictures: LivePicture[]; images: Record<string, LivePicture['image']> }
interface LiveBoardData {
  combo: LiveCombo; ppt: number; facings: number; shadowScale: 2; quality: LiveQuality; version: number;
  base: RpgBoardBase;              // src/rpg/art/types.ts; frame + shadow in one picture (as baked)
  head: RpgBoardHead;              // frames[f], shadows[f], muzzles[f][barrel], grounds[f][barrel], top, tops[f]
  hardware: RpgBoardHardware | null;
  ms: LiveProgress;                // measured while it was made
}
interface LivePicture { name: string; width: number; height: number; image: HTMLCanvasElement | ImageBitmap }
function pictureToBlob(p: LivePicture, type?: string): Promise<Blob>;   // PNG by default

interface LivePortraitOptions {
  size?: number;                   // canvas px, default 512 (the bake's 1536 is far too much memory for a phone)
  quality?: LiveQualityName | Partial<LiveQuality>; budgetMs?: number; pace?: 'frame' | 'now'; signal?: AbortSignal;
}
interface LivePortraitSet { data: LivePortraitData; pictures: LivePicture[] }   // pictures: base, head[, hardware]
interface LivePortraitData {
  combo: LiveCombo; size: number; quality: LiveQuality; version: number;
  layers: string[];                // picture names, back to front, all size x size and registered (as PortraitLayers)
  boxes: { x: number; y: number; w: number; h: number }[];   // per layer, shadow excluded (as RpgImage.box)
  box: { x: number; y: number; w: number; h: number };       // their union (as PortraitLayers.box)
  ms: LiveProgress;
}

interface LiveFrameOptions {
  ppt: number; angle: number;      // angle: radians on screen, 0 = east, clockwise (towerFacing's sense, not rounded)
  quality?: LiveQualityName | Partial<LiveQuality>;  // 'fast' is the sensible choice here
}
interface LiveFrame {
  ppt: number; shadowScale: 2;
  picture: LivePicture; frame: Frame;          // the whole tower, anchored at the tile centre
  shadow: LivePicture; shadowFrame: Frame;     // the whole tower's shadow, half size
  muzzles: Offset[]; grounds: Offset[];        // px at ppt from the anchor
  ms: number;                                  // measured, main thread
}
```

Drawing a set: exactly the baked rules with `k = tilePx / data.ppt` (1 when the set was made for this tile size):
`drawTower` and `drawTowerShadow` of `src/rpg/art.ts` work unchanged when given a `TowerBoardArt` built from
`data` (`ppt: data.ppt`, `shadowScale: 2`) and `set.images` as their `images` argument; for 32 or 64 facings the
facing index is `round(angle / 2pi * facings) mod facings`, and `art.ts`'s `% 16` must then be the set's count.
Muzzles and grounds are in the set's pixels (`ppt`), not 312: multiply by `312 / ppt` to compare with the baked
ones. `RpgBoardHead.bytes` etc. hold the decoded bytes of that picture (`w x h x 4`), not file bytes.

What cannot be split (said plainly): each step is one whole render, and a render cannot be interrupted. The
first render of a visit also compiles the shaders (tens to hundreds of ms on a phone, one slice). A set at 16
facings is about 3 renders a facing for a head and 4 for hardware, plus the base; the budget decides how many steps
fit a slice, but a step longer than the budget is still done in one go and counted in `overBudget`.

As built (first version): `frame()` does not wait for the board/portrait queue (it renders at once, between
slices). The default `quality` of `frame()` is 'fast'. A scratch page of RENDER's draws every Gunner combination
next to its baked picture with `drawTower` / `drawTowerShadow` unchanged.

First version stands: 19:08 UTC (13 December 2026; gunner/heavy+arc whole at 96 px a tile, 16 facings, 'phone',
muzzles within 0.08 px of the baked ones at 312).

Added since (RENDER, second version; the names above stand, these are additions):

```ts
type LiveThread = 'auto' | 'main' | 'worker';
function loadLiveRenderer(o?: { thread?: LiveThread }): Promise<LiveRenderer>;
   // 'auto' (default): in a Web Worker on an OffscreenCanvas when the browser can (Safari 17+, Chrome), else
   // on the main thread. In a worker the page's main thread is never held by a render, only by receiving the
   // pictures (transferred ImageBitmaps); budgetMs and pace then act in the worker.
interface LiveRenderer { readonly thread: 'main' | 'worker'; ... }   // LiveProgress counts that thread's time
function setLivePretend(why: string | null): void;   // the page's "pretend it cannot" (support and load answer no)
function liveFacing(angle: number, facings: number): number;   // frame index for 16, 32 or 64 facings
```

- Pictures are `HTMLCanvasElement` from the main-thread renderer and `ImageBitmap` from the worker; both draw with
  `drawImage` and both go through `pictureToBlob`.
- Build (GAME, PAGE, SIZES): the worker is its own file (`assets/worker-*.js`) emitted by Vite from
  `new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })` in `remote.ts`. With Vite's default
  worker format it is one file of about 980 kB minified (three.js, the kit and every model module inlined).
  `worker: { format: 'es' }` in a config would let it split; not needed for it to work. The main-thread fallback
  is the `engine` chunk with a `kit` chunk (three.js and the kit, about 810 kB) and one chunk per model module.
  Neither may be in the main bundle: only `index.ts`, `common.ts` and (lazily) `remote.ts`, `schedule.ts`.
- Seen here (software WebGL, so no phone times): with the worker the scratch page kept drawing (longest frame
  59 ms in a whole set) where the main-thread renderer held it for up to 1.5 s per step.

# Previews: pages for things that are not in the game yet

A preview shows the owner something before it is built: a possible gun, an enemy, a feature. It is a page of the
website under `preview/<id>/` (https://flndr.github.io/td/preview/plasma/ is the first), listed in the landing page's
workshop and in the menu. The site build (`bun scripts/site-assemble.ts --build`) builds every preview from tracked
files only. The pages speak to the owner directly ("you", "your table").

## Where things are

| What | Where |
| --- | --- |
| The list of previews (landing page, menu, build) | `src/site/preview/index.ts` |
| The shared page: frame, sections, words, pictures, the game's sprites | `src/site/preview/layout.ts` |
| The shared style | `src/site/preview/style.css` |
| The lane engine: a tower firing on a piece of the board, one staged scene per variation | `src/site/preview/lane.js` |
| The build (called by the site assembly) | `src/site/preview/build.ts` |
| One preview: its page module, the artist's pictures, the cut tower atlases | `src/site/preview/<id>/preview.ts`, `img/`, `art.json` |
| Its design data | anywhere tracked; Plasma's is `concept/docs/next/data/plasma.json` |
| Bringing the artist's renders in | `scripts/site-preview-art.ts` |

The fonts, the enemies' sprites and the piece of board are not copied: the page loads them from the game's own
folder (`rpg/fonts/`, `rpg/art/rpg/world/`), cut by the browser from the game's atlases, so they always match the
game. Only what exists nowhere else is committed: the artist's renders.

## Adding the next preview

1. **The data.** A JSON file with the proposal, written like the game's data. It needs a `status` field: the line
   under the name ("A preview of a gun that is not in the game. Nothing is built."). The lead changes it when the
   thing goes into the game; the page and the landing page follow on the next build.
2. **The pictures.** The artist renders them in the game's art pipeline, into a scratch folder, never into
   `public/` (see `art/rpg/README.md` for the art rules and `art/rpg/next/preview.js` for the commands; one gun
   took about three hours of baking):

   ```
   flock <lock> nice -n 10 bun art/rpg/bake.ts run /art/rpg/next/preview.js look  '{"spec":"plain"}' --out <dir>
   flock <lock> nice -n 10 bun art/rpg/bake.ts run /art/rpg/next/preview.js board '{"spec":"plain"}' --out <dir>
   ```

   `look` gives the large picture (`look-<id>.webp`), `board` the 16 facings, their shadows and frames
   (`board/<id>.*`); line-ups and sheets as the artist makes them, and the artist's notes in `art.json` (glow
   colours, the shapes in words). Then bring them into the preview's folder:

   ```
   bun scripts/site-preview-art.ts <id> <dir> [--facings=0-8] [--crop=board-size.png:650x670+1468+108:board-size-phone.webp]
   ```

   It writes `src/site/preview/<id>/img/` (the looks and line-ups as they are, sheets as WebP, the board atlases cut
   down to the facings the lane uses) and `art.json` (the artist's notes and the cut frames, muzzles and ground
   points). Needs ImageMagick, as the art pipeline does. The site build never needs it.
3. **The page.** `src/site/preview/<id>/preview.ts` exports a function that returns the page (`Page` in
   `layout.ts`): its title, colour, sections and the lane's data. Copy `plasma/preview.ts` and keep what fits: the
   hero, the variations (`variations()`), `section()`, `rhythmStrip()`, `enemyGrades()`, `costTable()`,
   `choices()`, `words()` are shared; write only what is the new thing's own. The lane's scenes are data: for each
   variation, the tower head, how it fires (`kind`: `shot`, `lance`, `orb`, `fan`, with their numbers), and which
   enemies walk when (`spawn`) with what health and shield (`hp`); `kinds` says how fast each enemy walks, and which
   ones hide. A shot that does something new is a new case in `lane.js` (`fire`, `step`, `drawShot`). A preview of
   an enemy or a feature with no tower simply has no lane (`lane: null`).
4. **The list.** One entry in `src/site/preview/index.ts`: id, name, a kicker ("A possible seventh gun"), its
   line and status from the data, its picture for the landing page.
5. **Check.** `bun test tests/site_pages.test.ts`, then `bun src/site/preview/build.ts` (writes `site-out/preview/`)
   or the whole site with `bun scripts/site-assemble.ts --build`, and look at it on a phone.

A preview that fails to build is reported and left out; it never stops the game, the book or the other pages.

## When the thing goes into the game

Change the data's `status` (and the kicker in `index.ts`). Keep the page as the record of what was proposed, or
remove its entry from `index.ts` when it has served.

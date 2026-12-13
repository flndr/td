// Brings the artist's preview renders into a preview's folder: src/site/preview/<id>/img/ and art.json.
// The renders come from art/rpg/next/preview.js, baked into a scratch folder with bake.ts `run ... --out <dir>`
// (see concept/docs/PREVIEWS.md); they take hours, so the site never makes them: it serves what this script cut.
//
//   bun scripts/site-preview-art.ts <id> <artist out dir> [--facings=0-8] [--crop=<file.png>:<WxH+X+Y>:<name.webp>]...
//
// From <dir> it takes:
//   board/base.webp + base.json            the shared base, one frame              -> img/t-base.webp
//   board/<head>.webp, .shadow.webp, .json  16 facings of a head and its shadows    -> img/t-<head>.webp, img/t-<head>.sh.webp
//                                           (only the facings the lane uses, default 0 to 8: east, south, west)
//   *.webp at the top                       looks, line-ups                          -> img/<name>.webp ('+' becomes '-')
//   *.png at the top                        sheets (board-size.png)                  -> img/<name>.webp
//   art.json                                the artist's notes (glow, heads, variety) -> art.json "artist"
// and writes art.json: { artist, board: { base, heads } } with the cut frames, muzzles and ground points.
// Needs ImageMagick (`convert`), as the art pipeline does. Commit the folder afterwards.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Frame = number[];
const args = process.argv.slice(2);
const [id, dir] = args.filter((a) => !a.startsWith('--'));
if (!id || !dir || !existsSync(dir)) {
  console.error('usage: bun scripts/site-preview-art.ts <id> <artist out dir> [--facings=0-8] [--crop=<file.png>:<WxH+X+Y>:<name.webp>]');
  process.exit(1);
}
const OUT = join(import.meta.dir, '..', 'src/site/preview', id);
const IMG = join(OUT, 'img');
mkdirSync(IMG, { recursive: true });
const fr = /--facings=(\d+)-(\d+)/.exec(args.join(' '));
const FACINGS = Array.from({ length: (fr ? +fr[2] - +fr[1] : 8) + 1 }, (_, i) => i + (fr ? +fr[1] : 0));
const crops = args.filter((a) => a.startsWith('--crop=')).map((a) => a.slice(7).split(':'));

const WEBP = ['-quality', '90', '-define', 'webp:alpha-quality=100', '-define', 'webp:method=6'];
function sh(cmd: string[]): void {
  const r = Bun.spawnSync(['nice', '-n', '10', ...cmd], { stderr: 'pipe' });
  if (r.exitCode !== 0) throw new Error(cmd.join(' ') + '\n' + r.stderr.toString());
}
const wrote: string[] = [];
/** Frames cut out of an atlas into one row, 1 px of air around each; returns the new frames [x, y, w, h, ax, ay]. */
function strip(src: string, frames: Frame[], name: string): Frame[] {
  const cmd = ['convert', src];
  const out: Frame[] = [];
  let x = 0;
  for (const f of frames) {
    const w = Math.max(1, Math.round(f[2])), h = Math.max(1, Math.round(f[3]));
    cmd.push('(', '-clone', '0', '-crop', `${w}x${h}+${Math.round(f[0])}+${Math.round(f[1])}`, '+repage', '-bordercolor', 'none', '-border', '1', ')');
    out.push([x + 1, 1, w, h, f[4], f[5]]);
    x += w + 2;
  }
  cmd.push('-delete', '0', '-background', 'none', '+append', ...WEBP, join(IMG, name));
  sh(cmd);
  wrote.push('img/' + name);
  return out;
}
const json = (p: string) => JSON.parse(readFileSync(join(dir, p), 'utf8'));

const board: { base: unknown; heads: Record<string, unknown> } = { base: null, heads: {} };
if (existsSync(join(dir, 'board/base.json'))) {
  const b = json('board/base.json');
  board.base = { src: 'img/t-base.webp', frame: strip(join(dir, 'board/base.webp'), [b.frame], 't-base.webp')[0], ppt: b.ppt ?? 312 };
}
for (const f of existsSync(join(dir, 'board')) ? readdirSync(join(dir, 'board')) : []) {
  const m = /^([\w-]+)\.json$/.exec(f);
  if (!m || m[1] === 'base') continue;
  const h = m[1], j = json(`board/${f}`);
  board.heads[h] = {
    src: `img/t-${h}.webp`, sh: `img/t-${h}.sh.webp`,
    frames: strip(join(dir, `board/${h}.webp`), FACINGS.map((k) => j.frames[k]), `t-${h}.webp`),
    shadows: strip(join(dir, `board/${h}.shadow.webp`), FACINGS.map((k) => j.shadows[k]), `t-${h}.sh.webp`),
    shScale: j.shadowScale ?? 2, ppt: j.ppt ?? 312,
    muzzles: FACINGS.map((k) => j.muzzles[k]), grounds: FACINGS.map((k) => j.grounds[k]),
  };
}
for (const f of readdirSync(dir)) {
  const name = f.replace(/\+/g, '-');
  if (f.endsWith('.webp')) { copyFileSync(join(dir, f), join(IMG, name)); wrote.push('img/' + name); }
  else if (f.endsWith('.png')) { sh(['convert', join(dir, f), '-quality', '92', '-define', 'webp:method=6', join(IMG, name.replace(/\.png$/, '.webp'))]); wrote.push('img/' + name.replace(/\.png$/, '.webp')); }
}
for (const [file, geo, name] of crops) {
  sh(['convert', join(dir, file), '-crop', geo, '+repage', '-quality', '92', join(IMG, name)]);
  wrote.push('img/' + name);
}
let artist: Record<string, unknown> = {};
if (existsSync(join(dir, 'art.json'))) { artist = json('art.json'); delete artist.files; }
writeFileSync(join(OUT, 'art.json'), JSON.stringify({ artist, facings: FACINGS, board }, null, 1) + '\n');
console.log(`${OUT}: art.json and ${wrote.length} pictures\n  ${wrote.join('\n  ')}`);

// Assembles the complete website into site-out/ from its builds:
//   dist-site/       (vite.site.config.ts: landing, machine, masteries, enemies, leaderboard,
//                     towers pointer, 404)                                    ->  site-out/
//   dist-rpggame/    (vite.rpggame.config.ts: the Tower RPG, the site's game) ->  site-out/rpg/
//   dist-rpgbook/    (vite.rpgbook.config.ts: its design book, one file)      ->  site-out/book/
//   dist-play/       (vite.config.ts with VITE_MACHINES=1: the machine game)  ->  site-out/play/
//   dist/            (vite.config.ts, no flag: the classic tower game)        ->  site-out/classic/
//   dist-lab/        (vite.lab.config.ts, VITE_SITE=1: the Machine Lab)       ->  site-out/lab/          (+ index.html)
//   dist-mastery/    (vite.mastery.config.ts, VITE_SITE=1: the mastery tree)  ->  site-out/tree/         (+ index.html)
//   dist-catalogue/  (vite.catalogue.config.ts, VITE_SITE=1: combinations)    ->  site-out/combinations/ (+ index.html)
// The site ships no art of its own: the landing page loads the towers' portraits from rpg/art/, the earlier
// game's pages load their images from play/art/ (the machine's layered
// pictures from play/art/machine/). play/ drops the Stone, Bronze and Medieval art, which the machine game does
// not load; classic/ keeps everything.
//
//   bun scripts/site-assemble.ts            assemble from existing builds
//   bun scripts/site-assemble.ts --build    typecheck, build everything, then assemble
//
// Used locally (`bun run site`) and by .github/workflows/pages.yml. SITE_COMMIT (or LAB_COMMIT / GITHUB_SHA)
// names the commit the builds reflect; it is also written to site-out/version.txt.
// The pages that are not built by the site config get their canonical address and link-preview tags here
// (absolute addresses from SITE_URL, default https://flndr.github.io/td/), so their own builds stay as they are.
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_URL, headTags } from './site-meta';

const OUT = 'site-out';
const build = process.argv.includes('--build');

function run(cmd: string[], env: Record<string, string> = {}): void {
  console.log('$ ' + cmd.join(' ') + (Object.keys(env).length ? '   (' + Object.entries(env).map(([k, v]) => `${k}=${v}`).join(' ') + ')' : ''));
  const p = Bun.spawnSync(cmd, { stdout: 'inherit', stderr: 'inherit', env: { ...process.env, ...env } });
  if (p.exitCode !== 0) { console.error(`failed: ${cmd.join(' ')}`); process.exit(p.exitCode ?? 1); }
}

/** The builds that become sub-folders: [from, to, its page, title, description]. */
const PARTS: { from: string; to: string; page: string; title: string; description: string; required?: boolean }[] = [
  { from: 'dist-rpggame', to: 'rpg', page: 'index.html', required: true,
    title: 'Play Age of Defense, the tower RPG', description: 'Six weapons, a skill tree for each, a second weapon and keystones: build your towers and hold the gate. Plays in the browser, made for a phone.' },
  { from: 'dist-rpgbook', to: 'book', page: 'index.html', required: true,
    title: 'The design book · Age of Defense', description: 'Every weapon of the tower RPG with its trees, the thirty pairings with their synergies and keystones, the rules and example builds.' },
  { from: 'dist-play', to: 'play', page: 'index.html', required: true,
    title: 'Play Age of Defense (early preview)', description: 'The machine game, an early preview: place machines, grow each one through its mastery tree. Plays in the browser.' },
  { from: 'dist', to: 'classic', page: 'index.html', required: true,
    title: 'Age of Defense, the classic game', description: 'The classic tower game: eight tower types and six ages, from the Stone Age to the Future. Plays in the browser.' },
  { from: 'dist-lab', to: 'lab', page: 'lab.html',
    title: 'Machine Lab · Age of Defense', description: 'Put machines side by side on test lanes, send any wave of the game at them and compare their numbers.' },
  { from: 'dist-mastery', to: 'tree', page: 'mastery.html',
    title: 'The mastery tree · Age of Defense', description: 'The machine\'s mastery tree, to try: buy nodes, run two masteries and see what changes.' },
  { from: 'dist-catalogue', to: 'combinations', page: 'catalogue.html',
    title: 'Combinations (first draft) · Age of Defense', description: 'Every pair of masteries and its combination nodes: a first draft, being reworked.' },
];

if (build) {
  run(['bunx', 'tsc', '--noEmit']);
  run(['bunx', 'vite', 'build', '--config', 'vite.rpggame.config.ts']);
  run(['bunx', 'vite', 'build', '--config', 'vite.rpgbook.config.ts']);
  run(['bunx', 'vite', 'build', '--outDir', 'dist-play', '--emptyOutDir'], { VITE_MACHINES: '1' });
  run(['bunx', 'vite', 'build']);
  // built for the site: VITE_SITE=1 lets these pages show the site menu
  // the lab stamps its build: the same commit as the site's pages
  const commit = process.env.SITE_COMMIT || process.env.LAB_COMMIT || process.env.GITHUB_SHA;
  if (existsSync('vite.lab.config.ts')) run(['bunx', 'vite', 'build', '--config', 'vite.lab.config.ts'], { VITE_SITE: '1', ...(commit ? { LAB_COMMIT: commit } : {}) });
  if (existsSync('vite.mastery.config.ts')) run(['bunx', 'vite', 'build', '--config', 'vite.mastery.config.ts'], { VITE_SITE: '1' });
  if (existsSync('vite.catalogue.config.ts')) run(['bunx', 'vite', 'build', '--config', 'vite.catalogue.config.ts'], { VITE_SITE: '1' });
  run(['bunx', 'vite', 'build', '--config', 'vite.site.config.ts']);
}

for (const [dir, file] of [['dist-site', 'index.html'], ...PARTS.filter((p) => p.required).map((p) => [p.from, p.page])] as const) {
  if (!existsSync(join(dir, file))) { console.error(`missing ${dir}/${file}: build it first (or pass --build)`); process.exit(1); }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('dist-site', OUT, { recursive: true });

/** Adds canonical and preview tags to a page built elsewhere (once; skipped if it already has them). */
function addPreview(file: string, path: string, title: string, description: string): void {
  if (!existsSync(file)) return;
  const html = readFileSync(file, 'utf8');
  if (html.includes('property="og:title"')) return;
  const tags = headTags({ root: '../', path, title, description, icons: 'icons/', appTags: false });
  writeFileSync(file, html.replace('</head>', tags + '\n  </head>'));
}

for (const p of PARTS) {
  if (!existsSync(join(p.from, p.page))) { console.warn(`no ${p.from}/${p.page}: the site goes out without ${p.to}/`); continue; }
  const dest = join(OUT, p.to);
  cpSync(p.from, dest, { recursive: true });
  if (p.page !== 'index.html') copyFileSync(join(p.from, p.page), join(dest, 'index.html'));
  for (const f of new Set(['index.html', p.page])) addPreview(join(dest, f), p.to + '/', p.title, p.description);
}

// The machine game starts in the Industrial Age: the ages before it are not loaded by play/ (the classic game
// in classic/ has them all).
for (const age of ['stone', 'bronze', 'medieval']) rmSync(join(OUT, 'play', 'art', age), { recursive: true, force: true });
// The Tower RPG's art belongs to rpg/ alone: the earlier games' builds copy all of public/art/, so it would
// otherwise ship three more times (tens of megabytes each) to pages that never load it.
for (const d of PARTS.map((p) => p.to).filter((d) => d !== 'rpg')) rmSync(join(OUT, d, 'art', 'rpg'), { recursive: true, force: true });
// The design book shows every form's tower: it gets the portraits it asks for (the base, and each weapon's plain
// and form pictures; not the second weapons' hardware layers) beside it, about 2 MB.
{
  const from = join(OUT, 'rpg', 'art', 'rpg', 'portrait'), to = join(OUT, 'book', 'art', 'rpg', 'portrait');
  if (existsSync(from) && existsSync(join(OUT, 'book'))) {
    mkdirSync(to, { recursive: true });
    for (const f of readdirSync(from)) {
      const src = join(from, f);
      if (!statSync(src).isDirectory()) { copyFileSync(src, join(to, f)); continue; }
      mkdirSync(join(to, f), { recursive: true });
      for (const g of readdirSync(src)) if (!g.includes('+')) copyFileSync(join(src, g), join(to, f, g));
    }
  }
}
console.log(`preview and canonical addresses under ${SITE_URL}`);

writeFileSync(join(OUT, '.nojekyll'), '');
const sha = process.env.SITE_COMMIT || process.env.LAB_COMMIT || process.env.GITHUB_SHA || '';
if (sha) writeFileSync(join(OUT, 'version.txt'), sha + '\n');

function size(p: string): number {
  const s = statSync(p);
  return s.isDirectory() ? readdirSync(p).reduce((n, f) => n + size(join(p, f)), 0) : s.size;
}
const mb = (n: number): string => (n / 1048576).toFixed(1) + ' MB';
const parts = ['rpg', 'book', 'play', 'classic', 'lab', 'tree', 'combinations'].filter((d) => existsSync(join(OUT, d))).map((d) => `${d} ${mb(size(join(OUT, d)))}`);
console.log(`${OUT}/: ${mb(size(OUT))} (site ${mb(size('dist-site'))}, ${parts.join(', ')})`);

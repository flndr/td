// Assembles the complete website into site-out/ from its builds:
//   dist-site/       (vite.site.config.ts: the landing page and the 404 page, the icons, manifest, og.jpg)
//                                                                              ->  site-out/
//   dist-rpggame/    (vite.rpggame.config.ts: BFG, the site's game)          ->  site-out/rpg/
//   dist-rpgbook/    (vite.rpgbook.config.ts: its design book, one file)      ->  site-out/book/
// That is the whole site. The earlier games (Age of Defense: the machine game, the classic game, the Machine Lab,
// the mastery tree, the combinations) and their pages are no longer built or published; their source stays in
// the repository. The site ships no art of its own beyond its icons (site/public/icons/): the landing page loads
// the towers' portraits from rpg/art/ and the Chakra Petch fonts from rpg/fonts/.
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
    title: 'Play BFG', description: 'Six weapons with their own rhythm, a form, a second weapon and one of eight elements on every tower: hold the gate against 13 kinds of enemies and six bosses over a campaign of 100 waves. Plays in the browser, made for a phone.' },
  { from: 'dist-rpgbook', to: 'book', page: 'index.html', required: true,
    title: 'The design book · BFG', description: 'Every weapon of BFG with its rhythm, lanes, forms and upgrades, the thirty pairings, the eight elements with their trees, the 13 enemies, the bosses, the campaign of 100 waves, and the rules.' },
];

if (build) {
  run(['bunx', 'tsc', '--noEmit']);
  run(['bunx', 'vite', 'build', '--config', 'vite.rpggame.config.ts']);
  run(['bunx', 'vite', 'build', '--config', 'vite.rpgbook.config.ts']);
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
  const tags = headTags({ root: '../', path, title, description, icons: '../icons/', appTags: false });
  writeFileSync(file, html.replace('</head>', tags + '\n  </head>'));
}

for (const p of PARTS) {
  if (!existsSync(join(p.from, p.page))) { console.warn(`no ${p.from}/${p.page}: the site goes out without ${p.to}/`); continue; }
  const dest = join(OUT, p.to);
  cpSync(p.from, dest, { recursive: true });
  if (p.page !== 'index.html') copyFileSync(join(p.from, p.page), join(dest, 'index.html'));
  for (const f of new Set(['index.html', p.page])) addPreview(join(dest, f), p.to + '/', p.title, p.description);
}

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
const parts = PARTS.map((p) => p.to).filter((d) => existsSync(join(OUT, d))).map((d) => `${d} ${mb(size(join(OUT, d)))}`);
console.log(`${OUT}/: ${mb(size(OUT))} (site ${mb(size('dist-site'))}, ${parts.join(', ')})`);

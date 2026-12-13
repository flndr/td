// Assembles the complete website into site-out/ from its builds:
//   dist-site/       (vite.site.config.ts: the landing page and the 404 page, the icons, manifest, og.jpg)
//                                                                              ->  site-out/
//   dist-rpggame/    (vite.rpggame.config.ts: BFG, the site's game)          ->  site-out/rpg/
//   dist-rpgbook/    (vite.rpgbook.config.ts: its design book, one file)      ->  site-out/book/
// and the game's workshop:
//   dist-balancelab/ (vite.balancelab.config.ts: the Balance Lab, one file)   ->  site-out/lab/
//   balance/published/summary.html (the latest published balance summary, a committed snapshot made by
//                    `bun scripts/balance-publish.ts`)                        ->  site-out/lab/report/
//   src/site/preview/<id>/ (the previews, built here by src/site/preview/build.ts)  ->  site-out/preview/<id>/
// That is the whole site. The lab, the report and the previews are not required: one that fails to build is
// reported and the site goes out without it. The earlier games (Age of Defense: the machine game, the classic game, the Machine Lab,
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
import { SITE_URL, headTags, readTitle } from './site-meta';
import { buildPreviews } from '../src/site/preview/build';

const OUT = 'site-out';
const build = process.argv.includes('--build');

function run(cmd: string[], env: Record<string, string> = {}, soft = false): void {
  console.log('$ ' + cmd.join(' ') + (Object.keys(env).length ? '   (' + Object.entries(env).map(([k, v]) => `${k}=${v}`).join(' ') + ')' : ''));
  const p = Bun.spawnSync(cmd, { stdout: 'inherit', stderr: 'inherit', env: { ...process.env, ...env } });
  if (p.exitCode === 0) return;
  if (soft) { console.warn(`failed (the site goes out without it): ${cmd.join(' ')}`); return; }
  console.error(`failed: ${cmd.join(' ')}`); process.exit(p.exitCode ?? 1);
}

/** The builds that become sub-folders: [from, to, its page, title, description]. */
const PARTS: { from: string; to: string; page: string; title: string; description: string; required?: boolean }[] = [
  { from: 'dist-rpggame', to: 'rpg', page: 'index.html', required: true,
    title: 'Play BFG', description: 'Six weapons with their own rhythm, a form, a second weapon and one of eight elements on every tower: hold the gate against 13 kinds of enemies and six bosses over a campaign of 100 waves. Plays in the browser, made for a phone.' },
  { from: 'dist-rpgbook', to: 'book', page: 'index.html', required: true,
    title: 'The design book · BFG', description: 'Every weapon of BFG with its rhythm, lanes, forms and upgrades, the thirty pairings, the eight elements with their trees, the 13 enemies, the bosses, the campaign of 100 waves, and the rules.' },
  { from: 'dist-balancelab', to: 'lab', page: 'index.html',
    title: 'Balance Lab · BFG', description: 'Run the game’s own fight in the browser: build a test, change numbers in a copy of the game’s rules, run both side by side and compare. Nothing changes the game.' },
];

/** The latest published balance summary (balance/published/, a committed snapshot) and where it goes. */
const REPORT = { from: 'balance/published/summary.html', to: 'lab/report',
  title: 'Balance report · BFG', description: 'The latest summary of the balance measurements of BFG: thousands of runs of the game’s own fight, what each kind of player won, and the findings a person should look at.' };
/** The previews' folder in the site (src/site/preview/build.ts writes preview/<id>/). */
const PREVIEW_DIR = 'preview';

if (build) {
  run(['bunx', 'tsc', '--noEmit']);
  run(['bunx', 'vite', 'build', '--config', 'vite.rpggame.config.ts']);
  run(['bunx', 'vite', 'build', '--config', 'vite.rpgbook.config.ts']);
  run(['bunx', 'vite', 'build', '--config', 'vite.site.config.ts']);
  // the Balance Lab is another owner's page: if it does not build, the site goes out without it
  run(['bunx', 'vite', 'build', '--config', 'vite.balancelab.config.ts'], {}, true);
}

for (const [dir, file] of [['dist-site', 'index.html'], ...PARTS.filter((p) => p.required).map((p) => [p.from, p.page])] as const) {
  if (!existsSync(join(dir, file))) { console.error(`missing ${dir}/${file}: build it first (or pass --build)`); process.exit(1); }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('dist-site', OUT, { recursive: true });

/** Where the page's head really ends: the first </head> outside a script or a style (a page built into one file
 *  carries its script in the head, and that script may hold "</head>" in a string). -1 if there is none. */
function headEnd(html: string): number {
  for (const m of html.matchAll(/<script\b[^>]*>[\s\S]*?<\/script>|<style\b[^>]*>[\s\S]*?<\/style>|<\/head>/gi)) if (m[0].toLowerCase() === '</head>') return m.index!;
  return -1;
}

/** Adds canonical and preview tags to a page built elsewhere (once; skipped if its head already has them). */
function addPreview(file: string, path: string, title: string, description: string): void {
  if (!existsSync(file)) return;
  const html = readFileSync(file, 'utf8');
  const end = headEnd(html);
  if (end < 0 || html.slice(0, end).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').includes('property="og:title"')) return;
  const root = '../'.repeat(path.split('/').filter(Boolean).length);
  const tags = headTags({ root, path, title, description, icons: root + 'icons/', appTags: false });
  writeFileSync(file, html.slice(0, end) + tags + '\n  ' + html.slice(end));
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
// The latest published balance summary, under the lab.
if (existsSync(REPORT.from)) {
  mkdirSync(join(OUT, REPORT.to), { recursive: true });
  copyFileSync(REPORT.from, join(OUT, REPORT.to, 'index.html'));
  addPreview(join(OUT, REPORT.to, 'index.html'), REPORT.to + '/', REPORT.title, REPORT.description);
} else console.warn(`no ${REPORT.from}: the site goes out without ${REPORT.to}/ (bun scripts/balance-publish.ts makes it)`);

// The previews: built from src/site/preview/<id>/; they load the fonts and the game's sprites from rpg/.
for (const b of await buildPreviews(OUT, join(OUT, 'rpg'))) {
  addPreview(join(b.dir, 'index.html'), `${PREVIEW_DIR}/${b.id}/`, ...(Object.values(readTitle(readFileSync(join(b.dir, 'index.html'), 'utf8'))) as [string, string]));
  if (b.missing.length) console.warn(`preview ${b.id}: the game does not ship ${b.missing.join(', ')}`);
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
const parts = [...PARTS.map((p) => p.to), REPORT.to, PREVIEW_DIR].filter((d) => existsSync(join(OUT, d))).map((d) => `${d} ${mb(size(join(OUT, d)))}`);
console.log(`${OUT}/: ${mb(size(OUT))} (site ${mb(size('dist-site'))}, ${parts.join(', ')})`);

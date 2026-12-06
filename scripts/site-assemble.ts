// Assembles the complete website into site-out/ from the three builds:
//   dist-site/  (vite.site.config.ts: landing, towers, enemies, leaderboard)  ->  site-out/
//   dist/       (vite.config.ts: the game, unchanged)                         ->  site-out/play/
//   dist-lab/   (vite.lab.config.ts: the Tower Lab, unchanged)                ->  site-out/lab/  (+ lab/index.html)
// The site ships no art of its own; its pages load the game's images from play/art/.
//
//   bun scripts/site-assemble.ts            assemble from existing builds
//   bun scripts/site-assemble.ts --build    typecheck, build all three (the lab with VITE_SITE=1), then assemble
//
// Used locally (`bun run site`) and by .github/workflows/pages.yml. SITE_COMMIT (or LAB_COMMIT / GITHUB_SHA)
// names the commit the builds reflect; it is also written to site-out/version.txt.
// The game's and lab's pages get their canonical address and link-preview tags here (absolute addresses from
// SITE_URL, default https://flndr.github.io/td/), so their own builds stay as they are.
import { cpSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE_URL, headTags } from './site-meta';

const OUT = 'site-out';
const build = process.argv.includes('--build');

function run(cmd: string[], env: Record<string, string> = {}): void {
  console.log('$ ' + cmd.join(' '));
  const p = Bun.spawnSync(cmd, { stdout: 'inherit', stderr: 'inherit', env: { ...process.env, ...env } });
  if (p.exitCode !== 0) { console.error(`failed: ${cmd.join(' ')}`); process.exit(p.exitCode ?? 1); }
}

if (build) {
  run(['bunx', 'tsc', '--noEmit']);
  run(['bunx', 'vite', 'build']);
  // The lab built for the site: VITE_SITE=1 lets the lab page show the site menu (if it imports it).
  if (existsSync('vite.lab.config.ts')) run(['bunx', 'vite', 'build', '--config', 'vite.lab.config.ts'], { VITE_SITE: '1' });
  run(['bunx', 'vite', 'build', '--config', 'vite.site.config.ts']);
}

for (const [dir, file] of [['dist-site', 'index.html'], ['dist', 'index.html']] as const) {
  if (!existsSync(join(dir, file))) { console.error(`missing ${dir}/${file}: build it first (or pass --build)`); process.exit(1); }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
cpSync('dist-site', OUT, { recursive: true });
cpSync('dist', join(OUT, 'play'), { recursive: true });
if (existsSync('dist-lab/lab.html')) {
  cpSync('dist-lab', join(OUT, 'lab'), { recursive: true });
  copyFileSync('dist-lab/lab.html', join(OUT, 'lab', 'index.html'));
} else {
  console.warn('no dist-lab/lab.html: the site goes out without the Tower Lab');
}
/** Adds canonical and preview tags to a page of the game or lab (once; skipped if it already has them). */
function addPreview(file: string, path: string, title: string, description: string): void {
  if (!existsSync(file)) return;
  const html = readFileSync(file, 'utf8');
  if (html.includes('property="og:title"')) return;
  const tags = headTags({ root: '../', path, title, description, icons: 'icons/', appTags: false });
  writeFileSync(file, html.replace('</head>', tags + '\n  </head>'));
}
addPreview(join(OUT, 'play', 'index.html'), 'play/', 'Play Age of Defense', 'A tower defense game for your phone. Hold the gate from the Stone Age to the Future. Plays in the browser.');
for (const f of ['index.html', 'lab.html']) {
  addPreview(join(OUT, 'lab', f), 'lab/', 'Tower Lab · Age of Defense', 'Put towers side by side on test lanes, send any wave of the game at them and compare their numbers.');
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
console.log(`${OUT}/: ${mb(size(OUT))} (site ${mb(size('dist-site'))}, play ${mb(size(join(OUT, 'play')))}${existsSync(join(OUT, 'lab')) ? `, lab ${mb(size(join(OUT, 'lab')))}` : ''})`);

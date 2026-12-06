// Tower RPG art baker (Bun CLI). Drives headless Chromium with the shared bake page (art/bake/page.html) and
// runs functions of art/rpg/*.js in it; data: URLs they return are written as files.
//
// ALWAYS run behind the shared lock (one bake at a time across all agents):
//   flock /tmp/claude-0/s/158573741181/scratchpad/bake.lock bun art/rpg/bake.ts <command>
//
// Commands (from /home/user/td):
//   weapon <weapon> [--only plain,rapid] [--secondary arc] [--no-portraits]
//                                  bake a weapon: board heads, board hardware of every secondary that has a
//                                  module, portraits; then regenerate src/rpg/art/manifest.ts
//   base                           bake the shared base (board + portrait)
//   manifest                       regenerate src/rpg/art/manifest.ts from art/rpg/.cache/*.json
//   run <module> <fn> [json]       run any exported function of a module under /art/ (labs, review pages);
//                                  data: URLs are written under --out (default: the scratch folder rpg-art)
// Every bake step checks its frames (no missing facing, no empty 1 x 1 frame) and exits 1 on a failure.
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync } from 'fs';
import { join, dirname, extname } from 'path';

const ROOT = join(import.meta.dir, '../..');
const SCRATCH = '/tmp/claude-0/s/158573741181/scratchpad/rpg-art';
const args = process.argv.slice(2);
const flagVal = (name: string, def: string | null = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const valued = new Set(['--out', '--only', '--secondary']);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1])));

const tsx = new Bun.Transpiler({ loader: 'ts' });
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p.includes('..')) return new Response('no', { status: 403 });
    let f = Bun.file(join(ROOT, p));
    if (!(await f.exists()) && p.startsWith('/src/') && (await Bun.file(join(ROOT, p + '.ts')).exists())) { p += '.ts'; f = Bun.file(join(ROOT, p)); }
    if (!(await f.exists())) return new Response('not found: ' + p, { status: 404 });
    if (extname(p) === '.ts') return new Response(tsx.transformSync(await f.text()), { headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
    const type = extname(p) === '.js' ? 'text/javascript' : f.type;
    return new Response(f, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  },
});

let failed = false;
function writeDataUrl(file: string, url: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  // a fresh browser per step: a lost WebGL context cannot leak into the next step
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (t.includes('GL Driver Message')) return;
    if (t.includes('Shader Error') || t.includes('INVALID_OPERATION') || t.includes('CONTEXT_LOST') || t.includes('context lost')) { failed = true; console.log('GL ERROR: ' + t.split('\n')[0]); return; }
    console.log('  ' + t);
  });
  page.on('pageerror', (e) => { failed = true; console.log('[pageerror]', e.message); });
  await page.goto(`http://localhost:${server.port}/art/bake/page.html`);
  await page.waitForFunction(() => (window as any).artReady, null, { timeout: 60000 });
  try { return await fn(page); } finally { await browser.close(); }
}

async function run(mod: string, fn: string, arg: unknown, out: string) {
  const t0 = Date.now();
  const res = await withPage((page) => page.evaluate(async ([m, f, a]) => (window as any).artRun(m, f, a), [mod, fn, arg] as const)) as Record<string, unknown>;
  for (const [name, val] of Object.entries(res || {})) {
    if (typeof val === 'string' && val.startsWith('data:')) { writeDataUrl(join(out, name), val); console.log('wrote', join(out, name).replace(ROOT + '/', ''), `(${(Math.floor((val.length - val.indexOf(',')) * 3 / 4) / 1024).toFixed(1)} KB)`); }
    else if (name === 'errors' && Array.isArray(val) && val.length) { failed = true; for (const e of val) console.log('FRAME ERROR', e); }
    else console.log(name + ':', typeof val === 'string' ? val : JSON.stringify(val));
  }
  console.log(`${fn} ${JSON.stringify(arg)} done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

async function manifest() { await run('/art/rpg/pack.js', 'manifest', {}, ROOT); }

async function main() {
  const t0 = Date.now();
  const cmd = pos[0];
  try {
    if (cmd === 'run') {
      const [, mod, fn, a] = pos;
      await run(mod, fn, a ? JSON.parse(a) : {}, flagVal('--out', SCRATCH)!);
    } else if (cmd === 'base') {
      await run('/art/rpg/board.js', 'bakeBase', {}, ROOT);
      await run('/art/rpg/portrait.js', 'portraitBase', {}, ROOT);
      await manifest();
    } else if (cmd === 'manifest') {
      await manifest();
    } else if (cmd === 'weapon') {
      const weapon = pos[1];
      const heads: string[] = (await withPage((p) => p.evaluate(async (w) => Object.keys((await (window as any).artRun('/art/rpg/tower.js', 'weaponModule', w)).HEADS), weapon))) as string[];
      const only = flagVal('--only') ? flagVal('--only')!.split(',') : heads;
      const secs = flagVal('--secondary') ? flagVal('--secondary')!.split(',') : null;
      const allSecs: string[] = (await withPage((p) => p.evaluate(async () => Object.keys((await import('/art/rpg/tower.js' as string)).SECONDARY_MODULES)))) as string[];
      for (const spec of only) {
        if (!secs || secs.includes('none')) await run('/art/rpg/board.js', 'bakeHead', { weapon, spec }, ROOT);
        for (const s of secs ?? allSecs) if (s !== 'none') await run('/art/rpg/board.js', 'bakeHardware', { weapon, spec, secondary: s }, ROOT);
      }
      if (!args.includes('--no-portraits')) for (const spec of only) await run('/art/rpg/portrait.js', 'portraitHead', { weapon, spec, secondaries: secs ?? allSecs }, ROOT);
      await manifest();
    } else {
      console.log('usage: bun art/rpg/bake.ts weapon <weapon> | base | manifest | run <module> <fn> [json]');
      process.exitCode = 2;
    }
  } finally {
    if (failed) { console.log('FAILED: see the errors above; do not ship this bake'); process.exitCode = 1; }
    console.log(`total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    server.stop(true);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
void existsSync; void readFileSync; void readdirSync;

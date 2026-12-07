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
//                                  --portraits-only: only the portraits of those heads (head and hardware layers)
//   base [--board-only | --portrait-only]   bake the shared base (board + portrait)
//   manifest                       regenerate src/rpg/art/manifest.ts from art/rpg/.cache/*.json
//   run <module> <fn> [json]       run any exported function of a module under /art/ (labs, review pages);
//                                  data: URLs are written under --out (default: the scratch folder rpg-art)
// Every bake step checks its frames (no missing facing, no empty 1 x 1 frame) and exits 1 on a failure.
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, unlinkSync, statSync } from 'fs';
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
/** WebP settings of every shipped image: near-lossless colour (quality 95: no visible blocks at 300 % zoom) and
 *  lossless alpha (clean edges, no fringe). The page returns PNG and ImageMagick (libwebp) encodes. */
export const WEBP = { quality: 95, alphaQuality: 100, method: 6 };
function writeDataUrl(file: string, url: string) {
  mkdirSync(dirname(file), { recursive: true });
  const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  if (file.endsWith('.webp') && url.startsWith('data:image/png')) {
    const tmp = file + '.tmp.png';
    writeFileSync(tmp, buf);
    // shadow atlases: soft masks without edges, lossy alpha is invisible there
    const aq = file.endsWith('.shadow.webp') ? 60 : WEBP.alphaQuality;
    const r = Bun.spawnSync(['convert', tmp, '-quality', String(WEBP.quality), '-define', `webp:alpha-quality=${aq}`, '-define', `webp:method=${WEBP.method}`, '-define', 'webp:exact=false', file]);
    unlinkSync(tmp);
    if (r.exitCode !== 0) { failed = true; console.log('WEBP ENCODE FAILED for', file, r.stderr.toString()); }
    return;
  }
  writeFileSync(file, buf);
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
    if (typeof val === 'string' && val.startsWith('data:')) { writeDataUrl(join(out, name), val); console.log('wrote', join(out, name).replace(ROOT + '/', ''), `(${(statSync(join(out, name)).size / 1024).toFixed(1)} KB)`); }
    else if (name === 'errors' && Array.isArray(val) && val.length) { failed = true; for (const e of val) console.log('FRAME ERROR', e); }
    else console.log(name + ':', typeof val === 'string' ? val : JSON.stringify(val));
  }
  console.log(`${fn} ${JSON.stringify(arg)} done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

// Writes src/rpg/art/manifest.ts from every piece baked so far (art/rpg/.cache/*.json). Pieces are independent:
// re-baking one head only replaces that head's entry.
function manifest() {
  const dir = join(ROOT, 'art/rpg/.cache');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const board: any = { ppt: 312, shadowScale: 2, base: null, heads: {}, hardware: {} };
  const portrait: any = { size: 1536, base: null, layers: {} };
  let bytes = 0;
  for (const f of files) {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    // fp / pv (fingerprint, pipeline version) stay in the cache: they are the queue's, not the game's
    const strip = (e: any) => { const { fp, pv, ...rest } = e; return rest; };
    const img = (e: any) => ({ image: e.image, bytes: e.bytes, ...(e.box ? { box: e.box } : {}) });
    if (f === 'board-base.json') board.base = strip(d);
    else if (f.startsWith('board-head-')) board.heads[d.key] = strip(d.entry);
    else if (f.startsWith('board-hw-')) board.hardware[d.key] = strip(d.entry);
    else if (f === 'portrait-base.json') portrait.base = img(d);
    else if (f.startsWith('portrait-')) for (const e of d) portrait.layers[e.key] = img(e);
  }
  // drop entries whose image is gone (a piece removed from the sources)
  const exists = (img: string) => existsSync(join(ROOT, 'public', img));
  for (const m of [board.heads, board.hardware, portrait.layers]) for (const k of Object.keys(m)) if (!exists(m[k].image) || (m[k].shadowImage && !exists(m[k].shadowImage))) delete m[k];
  // bytes from the files on disk (the page only saw the PNG it encoded)
  const size = (img: string) => statSync(join(ROOT, 'public', img)).size;
  for (const e of [board.base, portrait.base]) if (e) e.bytes = size(e.image);
  for (const m of [board.heads, board.hardware, portrait.layers]) for (const k of Object.keys(m)) { m[k].bytes = size(m[k].image); bytes += m[k].bytes; if (m[k].shadowImage) { m[k].shadowBytes = size(m[k].shadowImage); bytes += m[k].shadowBytes; } }
  if (board.base) bytes += board.base.bytes; if (portrait.base) bytes += portrait.base.bytes;
  const j = (v: unknown) => JSON.stringify(v);
  const block = (m: Record<string, unknown>) => '{\n' + Object.keys(m).sort().map((k) => `    ${j(k)}: ${j(m[k])},`).join('\n') + '\n  }';
  const ts = `// Generated by art/rpg/bake.ts from art/rpg/ (the tower RPG art) — do not edit by hand.
// Types and drawing rules: src/rpg/art/types.ts. Lookup helpers: src/rpg/art.ts.
import type { RpgArt } from './types';

export const RPG_ART: RpgArt = {
  board: {
    ppt: ${board.ppt}, shadowScale: ${board.shadowScale},
    base: ${j(board.base)},
    heads: ${block(board.heads).replace(/\n/g, '\n  ')},
    hardware: ${block(board.hardware).replace(/\n/g, '\n  ')},
  },
  portrait: {
    size: ${portrait.size},
    base: ${j(portrait.base)},
    layers: ${block(portrait.layers).replace(/\n/g, '\n  ')},
  },
};
`;
  mkdirSync(join(ROOT, 'src/rpg/art'), { recursive: true });
  writeFileSync(join(ROOT, 'src/rpg/art/manifest.ts'), ts);
  console.log(`wrote src/rpg/art/manifest.ts: ${Object.keys(board.heads).length} heads, ${Object.keys(board.hardware).length} hardware sets, ${Object.keys(portrait.layers).length} portrait layers, ${(bytes / 1024).toFixed(0)} KB of images`);
}

async function main() {
  const t0 = Date.now();
  const cmd = pos[0];
  try {
    if (cmd === 'run') {
      const [, mod, fn, a] = pos;
      await run(mod, fn, a ? JSON.parse(a) : {}, flagVal('--out', SCRATCH)!);
    } else if (cmd === 'base') {
      if (!args.includes('--portrait-only')) await run('/art/rpg/board.js', 'bakeBase', {}, ROOT);
      if (!args.includes('--board-only')) await run('/art/rpg/portrait.js', 'portraitBase', {}, ROOT);
      manifest();
    } else if (cmd === 'manifest') {
      manifest();
    } else if (cmd === 'weapon') {
      const weapon = pos[1];
      const heads: string[] = (await withPage((p) => p.evaluate(async (w) => Object.keys((await (window as any).artRun('/art/rpg/tower.js', 'weaponModule', w)).HEADS), weapon))) as string[];
      const only = flagVal('--only') ? flagVal('--only')!.split(',') : heads;
      const secs = flagVal('--secondary') ? flagVal('--secondary')!.split(',') : null;
      const allSecs: string[] = (await withPage((p) => p.evaluate(async () => Object.keys((await import('/art/rpg/tower.js' as string)).SECONDARY_MODULES)))) as string[];
      for (const spec of args.includes('--portraits-only') ? [] : only) {
        if (!secs || secs.includes('none')) await run('/art/rpg/board.js', 'bakeHead', { weapon, spec }, ROOT);
        for (const s of secs ?? allSecs) if (s !== 'none' && s !== weapon) await run('/art/rpg/board.js', 'bakeHardware', { weapon, spec, secondary: s }, ROOT);
      }
      if (!args.includes('--no-portraits')) for (const spec of only) await run('/art/rpg/portrait.js', 'portraitHead', { weapon, spec, secondaries: (secs ?? allSecs).filter((x) => x !== 'none' && x !== weapon), head: !secs || secs.includes('none') }, ROOT);
      manifest();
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

// Tower RPG art baker (Bun CLI). Drives headless Chromium with the shared bake page (art/bake/page.html) and
// runs functions of art/rpg/*.js in it; data: URLs they return are written as files.
//
// For the whole roster use the runner (several pieces at once, progress, resumable): `bun run bake` (art/rpg/pool.ts,
// guide: concept/docs/BAKE_ON_YOUR_MACHINE.md). This file bakes ONE step; the runner starts it once per piece.
// A bake takes the repository's bake lock itself (.bake/lock; one bake or one runner at a time).
//
// Commands (from the repository's root folder):
//   weapon <weapon> [--only plain,rapid] [--secondary arc] [--no-portraits]
//                                  bake a weapon: board heads, board hardware of every secondary that has a
//                                  module, portraits; then regenerate src/rpg/art/manifest.ts
//                                  --portraits-only: only the portraits of those heads (head and hardware layers)
//                                  --facings N: board heads and hardware at N facings (default 16; 32, 64 options)
//   base [--board-only | --portrait-only]   bake the shared base (board + portrait)
//   manifest                       regenerate src/rpg/art/manifest.ts from art/rpg/.cache/*.json
//   run <module> <fn> [json]       run any exported function of a module under /art/ (labs, review pages);
//                                  data: URLs are written under --out (default: <system temp>/bfg-bake/rpg-art)
// Options of weapon and base:
//   --out <dir>       write images and cache under <dir> instead of the repository (a trial; no manifest unless
//                     --manifest, which then writes <dir>/src/rpg/art/manifest.ts)
//   --no-manifest     do not regenerate the manifest (the runner does it once at the end)
//   --gpu [--angle metal|d3d11|vulkan|gl] [--headed]   render with the machine's graphics chip (default software)
// Every bake step checks its frames (no missing facing, no empty 1 x 1 frame) and exits 1 on a failure; a step with
// an error writes nothing. Files are staged and renamed into place, records last (art/rpg/bakelib.ts Stage).
import { chromium, type Page } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname, extname, resolve } from 'path';
import { ROOT, SCRATCH, lockOrExit, rendererChoice, launchOptions, encodeWebp, Stage, exitSafely, recover, type RendererInfo } from './bakelib';

const args = process.argv.slice(2);
const flagVal = (name: string, def: string | null = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const valued = new Set(['--out', '--only', '--secondary', '--facings', '--angle']);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && valued.has(args[i - 1])));
const choice = rendererChoice(args);

/** Where bakes write: the repository, or --out <dir> for a trial (same layout: public/..., art/rpg/.cache/...). */
const OUT = pos[0] !== 'run' && flagVal('--out') ? resolve(flagVal('--out')!) : ROOT;
const CACHE_URL = '/art/rpg/.cache/';

const tsx = new Bun.Transpiler({ loader: 'ts' });
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p.includes('..')) return new Response('no', { status: 403 });
    // the bake's own records come from where this bake writes (portraits merge with the earlier record)
    let f = Bun.file(join(p.startsWith(CACHE_URL) ? OUT : ROOT, p));
    if (!(await f.exists()) && p.startsWith('/src/') && (await Bun.file(join(ROOT, p + '.ts')).exists())) { p += '.ts'; f = Bun.file(join(ROOT, p)); }
    if (!(await f.exists())) return new Response('not found: ' + p, { status: 404 });
    if (extname(p) === '.ts') return new Response(tsx.transformSync(await f.text()), { headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
    const type = extname(p) === '.js' ? 'text/javascript' : f.type;
    return new Response(f, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  },
});

let failed = false;
export { WEBP } from './bakelib';

/** A data: URL into a staged file (WebP encoded by ImageMagick from the PNG the page returns). */
function stageDataUrl(stage: Stage, target: string, url: string, record: boolean) {
  const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  const staged = stage.path(target);
  if (target.endsWith('.webp') && url.startsWith('data:image/png')) {
    // shadow atlases: soft masks without edges, lossy alpha is invisible there
    const err = encodeWebp(buf, staged, target.endsWith('.shadow.webp'));
    if (err) { failed = true; console.log('WEBP ENCODE FAILED for', target, err); return; }
  } else writeFileSync(staged, buf);
  stage.add(target, staged, record);
}
/** Lab output: written straight away (nothing of the game). */
function writeDataUrl(file: string, url: string) {
  mkdirSync(dirname(file), { recursive: true });
  const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  if (file.endsWith('.webp') && url.startsWith('data:image/png')) {
    const err = encodeWebp(buf, file, file.endsWith('.shadow.webp'));
    if (err) { failed = true; console.log('WEBP ENCODE FAILED for', file, err); }
  } else writeFileSync(file, buf);
}

let renderer: RendererInfo | null = null;
async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  // a fresh browser per step: a lost WebGL context cannot leak into the next step
  const browser = await chromium.launch(launchOptions(choice));
  const page = await browser.newPage();
  page.on('console', (m) => {
    const t = m.text();
    if (t.includes('GL Driver Message')) return;
    if (t.includes('Shader Error') || t.includes('INVALID_OPERATION') || t.includes('CONTEXT_LOST') || t.includes('context lost')) { failed = true; console.log('GL ERROR: ' + t.split('\n')[0]); return; }
    console.log('  ' + t);
  });
  page.on('pageerror', (e) => { failed = true; console.log('[pageerror]', e.message); });
  page.on('crash', () => { failed = true; console.log('PAGE CRASHED (out of memory?)'); });
  await page.goto(`http://localhost:${server.port}/art/bake/page.html`);
  await page.waitForFunction(() => (window as any).artReady, null, { timeout: 60000 });
  try {
    const r = await fn(page);
    // what this page rendered with (asked after the bake, so the bake itself runs exactly as before)
    const ri = await page.evaluate(async () => (window as any).artRun('/art/rpg/boardn.js', 'rendererInfo', {})) as { json: string };
    renderer = JSON.parse(ri.json);
    return r;
  } finally { await browser.close(); }
}

/** Run a page function; lab output is written under `out`. A bake (bake = true) is staged and committed only when
 *  it has no error; its records (cache files) get the renderer it was made with. */
async function run(mod: string, fn: string, arg: unknown, out: string, bake = false, stamp?: (name: string, json: any) => void) {
  const t0 = Date.now();
  const res = await withPage((page) => page.evaluate(async ([m, f, a]) => (window as any).artRun(m, f, a), [mod, fn, arg] as const)) as Record<string, unknown>;
  const stage = bake ? new Stage(out) : null;
  const files: string[] = [];
  for (const [name, val] of Object.entries(res || {})) {
    if (typeof val === 'string' && val.startsWith('data:')) {
      if (!stage) { writeDataUrl(join(out, name), val); console.log('wrote', join(out, name), `(${(statSync(join(out, name)).size / 1024).toFixed(1)} KB)`); continue; }
      let url = val;
      const record = name.startsWith('art/rpg/.cache/') && name.endsWith('.json');
      if (record && stamp) { const j = JSON.parse(Buffer.from(val.slice(val.indexOf(',') + 1), 'base64').toString('utf8')); stamp(name, j); url = 'data:application/json;base64,' + Buffer.from(JSON.stringify(j)).toString('base64'); }
      stageDataUrl(stage, join(out, name), url, record); files.push(name);
    } else if (name === 'errors' && Array.isArray(val)) { if (val.length) { failed = true; for (const e of val) console.log('FRAME ERROR', e); } }
    else console.log(name + ':', typeof val === 'string' ? val : JSON.stringify(val));
  }
  if (stage) {
    if (failed) { stage.discard(); console.log(`NOT WRITTEN: ${fn} had errors; the files in place are unchanged`); }
    else { stage.commit(); for (const f of files) console.log('wrote', f, `(${(statSync(join(out, f)).size / 1024).toFixed(1)} KB)`); }
  }
  console.log(`${fn} ${JSON.stringify(arg)} done in ${((Date.now() - t0) / 1000).toFixed(1)} s` + (renderer ? `, renderer ${renderer.kind}: ${renderer.gl}` : ''));
}
/** Records of a board piece ({ key, entry }) or the base ({ ... }) get the renderer. */
const stampBoard = (_: string, j: any) => { (j.entry ?? j).renderer = renderer; };
/** Portrait records are arrays merged with earlier layers: only the layers baked now get the renderer. */
const stampPortrait = (keys: string[]) => (_: string, j: any) => { if (Array.isArray(j)) { for (const e of j) if (keys.includes(e.key)) e.renderer = renderer; } else j.renderer = renderer; };

// Writes src/rpg/art/manifest.ts from every piece baked so far (art/rpg/.cache/*.json). Pieces are independent:
// re-baking one head only replaces that head's entry.
export function manifest(root = ROOT) {
  const dir = join(root, 'art/rpg/.cache');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : [];
  const board: any = { ppt: 312, shadowScale: 2, base: null, heads: {}, hardware: {} };
  const portrait: any = { size: 1536, base: null, layers: {} };
  let bytes = 0;
  for (const f of files) {
    const d = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    // fp / pv / renderer (fingerprint, pipeline version, what rendered it) stay in the cache: they are the bake's.
    // `facings` is written only when a piece has other than 16 (a default bake leaves the manifest as it was).
    const strip = (e: any) => { const { fp, pv, renderer: _r, ...rest } = e; return rest; };
    const img = (e: any) => ({ image: e.image, bytes: e.bytes, ...(e.box ? { box: e.box } : {}) });
    if (f === 'board-base.json') board.base = strip(d);
    else if (f.startsWith('board-head-')) board.heads[d.key] = strip(d.entry);
    else if (f.startsWith('board-hw-')) board.hardware[d.key] = strip(d.entry);
    else if (f === 'portrait-base.json') portrait.base = img(d);
    else if (f.startsWith('portrait-')) for (const e of d) portrait.layers[e.key] = img(e);
  }
  // drop entries whose image is gone (a piece removed from the sources)
  const exists = (img: string) => existsSync(join(root, 'public', img));
  for (const m of [board.heads, board.hardware, portrait.layers]) for (const k of Object.keys(m)) if (!exists(m[k].image) || (m[k].shadowImage && !exists(m[k].shadowImage))) delete m[k];
  // bytes from the files on disk (the page only saw the PNG it encoded)
  const size = (img: string) => statSync(join(root, 'public', img)).size;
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
  mkdirSync(join(root, 'src/rpg/art'), { recursive: true });
  writeFileSync(join(root, 'src/rpg/art/manifest.ts'), ts);
  console.log(`wrote ${root === ROOT ? '' : root + '/'}src/rpg/art/manifest.ts: ${Object.keys(board.heads).length} heads, ${Object.keys(board.hardware).length} hardware sets, ${Object.keys(portrait.layers).length} portrait layers, ${(bytes / 1024).toFixed(0)} KB of images`);
}

async function main() {
  const t0 = Date.now();
  const cmd = pos[0];
  const wantManifest = !args.includes('--no-manifest') && (OUT === ROOT || args.includes('--manifest'));
  try {
    if (cmd === 'run') {
      const [, mod, fn, a] = pos;
      await run(mod, fn, a ? JSON.parse(a) : {}, resolve(flagVal('--out', join(SCRATCH, 'rpg-art'))!));
    } else if (cmd === 'base') {
      lockOrExit('bake.ts base'); recover(OUT);
      if (!args.includes('--portrait-only')) await run('/art/rpg/board.js', 'bakeBase', {}, OUT, true, stampBoard);
      if (!args.includes('--board-only')) await run('/art/rpg/portrait.js', 'portraitBase', {}, OUT, true, stampBoard);
      if (wantManifest) manifest(OUT);
    } else if (cmd === 'manifest') {
      manifest(OUT);
    } else if (cmd === 'weapon') {
      lockOrExit('bake.ts ' + args.join(' ')); recover(OUT);
      const weapon = pos[1];
      const facings = Number(flagVal('--facings', '16'));
      if (![16, 32, 64].includes(facings) && !args.includes('--any-facings')) throw new Error('--facings 16, 32 or 64');
      const heads: string[] = (await withPage((p) => p.evaluate(async (w) => Object.keys((await (window as any).artRun('/art/rpg/tower.js', 'weaponModule', w)).HEADS), weapon))) as string[];
      const only = flagVal('--only') ? flagVal('--only')!.split(',') : heads;
      const secs = flagVal('--secondary') ? flagVal('--secondary')!.split(',') : null;
      const allSecs: string[] = (await withPage((p) => p.evaluate(async () => Object.keys((await import('/art/rpg/tower.js' as string)).SECONDARY_MODULES)))) as string[];
      for (const spec of args.includes('--portraits-only') ? [] : only) {
        if (!secs || secs.includes('none')) await run('/art/rpg/boardn.js', 'bakeHead', { weapon, spec, facings }, OUT, true, stampBoard);
        for (const s of secs ?? allSecs) if (s !== 'none' && s !== weapon) await run('/art/rpg/boardn.js', 'bakeHardware', { weapon, spec, secondary: s, facings }, OUT, true, stampBoard);
      }
      if (!args.includes('--no-portraits')) for (const spec of only) {
        const ps = (secs ?? allSecs).filter((x) => x !== 'none' && x !== weapon), head = !secs || secs.includes('none');
        const keys = [...(head ? [`${weapon}/${spec}`] : []), ...ps.map((s) => `${weapon}/${spec}+${s}`)];
        await run('/art/rpg/portrait.js', 'portraitHead', { weapon, spec, secondaries: ps, head }, OUT, true, stampPortrait(keys));
      }
      if (wantManifest) manifest(OUT);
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
process.on('SIGINT', () => exitSafely(130));
process.on('SIGTERM', () => exitSafely(143));
main().catch((e) => { console.error(e); process.exit(1); });

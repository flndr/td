// Art baker. Renders an age's models in headless Chromium (three.js, software WebGL) and writes
//   public/art/<age>/*.webp            atlases (one per tower form, units, boss, board)
//   src/art/ages/<age>.ts              manifest data for that age (typed by src/art/manifest.ts)
//   art/.cache/<age>.json              the same data as JSON (used to merge partial bakes)
//
// Usage (from /home/user/td):
//   bun art/bake.ts <age>                         bake everything of the age
//   bun art/bake.ts <age> towers:shooter units    bake only some parts (towers, towers:<family>, units, boss, board)
//   bun art/bake.ts <age> --png                   write PNG instead of WebP
//   bun art/bake.ts run <module> <function> [json-arg]   run any exported function under /art/ in the page
//                                                 (labs, review sheets); returned data: URLs are written to --out
//   options: --out <dir> (for `run`, default the scratch folder), --keep (do not delete stale files)
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, unlinkSync } from 'fs';
import { join, dirname, extname } from 'path';

const ROOT = join(import.meta.dir, '..');
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const flagVal = (name: string, def: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1] === '--out'));
const AGES = ['stone', 'bronze', 'medieval', 'industrial', 'modern', 'future'];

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
    // game sources (src/path.ts, src/config.ts) are TypeScript: strip types for the browser
    if (extname(p) === '.ts') return new Response(tsx.transformSync(await f.text()), { headers: { 'content-type': 'text/javascript', 'cache-control': 'no-store' } });
    const type = extname(p) === '.js' ? 'text/javascript' : f.type;
    return new Response(f, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  },
});

function writeDataUrl(file: string, url: string) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
}

// numbers arrays on one line, everything else indented
function stringify(v: unknown, ind = ''): string {
  if (Array.isArray(v)) {
    if (v.every((x) => typeof x === 'number')) return '[' + v.join(', ') + ']';
    if (v.every((x) => Array.isArray(x) && x.every((y: unknown) => typeof y === 'number')) && v.length <= 4) return '[' + v.map((x) => stringify(x)).join(', ') + ']';
    return '[\n' + v.map((x) => ind + '  ' + stringify(x, ind + '  ')).join(',\n') + ',\n' + ind + ']';
  }
  if (v && typeof v === 'object') {
    const e = Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined);
    return '{\n' + e.map(([k, x]) => ind + '  ' + (/^[a-z_][a-z0-9_]*$/i.test(k) ? k : JSON.stringify(k)) + ': ' + stringify(x, ind + '  ')).join(',\n') + ',\n' + ind + '}';
  }
  return JSON.stringify(v);
}

async function main() {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  let glErrors = 0;
  page.on('console', (m) => {
    const t = m.text();
    if (t.includes('GL Driver Message')) return;
    if (t.includes('INVALID_OPERATION') || t.includes('too many errors')) { glErrors++; return; }
    if (t.includes('Shader Error')) { glErrors++; console.log('SHADER ERROR (bake output is wrong):\n' + t.split('\n').filter((l) => /ERROR|>/.test(l)).join('\n')); return; }
    console.log('  ' + t);
  });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`http://localhost:${server.port}/art/bake/page.html`);
  await page.waitForFunction(() => (window as any).artReady, null, { timeout: 60000 });
  const t0 = Date.now();
  try {
    if (pos[0] === 'run') {
      const [, mod, fn, arg] = pos;
      const out = flagVal('--out', '/tmp/claude-0/s/158573741181/scratchpad/art-lead');
      const res = await page.evaluate(async ([m, f, a]) => (window as any).artRun(m, f, a ? JSON.parse(a) : {}), [mod, fn, arg ?? ''] as const);
      for (const [name, val] of Object.entries(res || {})) {
        if (typeof val === 'string' && val.startsWith('data:')) { writeDataUrl(join(out, name), val); console.log('wrote', join(out, name)); }
        else console.log(name, typeof val === 'string' ? val : JSON.stringify(val));
      }
    } else {
      const age = pos[0];
      if (!AGES.includes(age)) throw new Error('usage: bun art/bake.ts <age> [parts...]  (ages: ' + AGES.join(', ') + ')');
      const only = pos.slice(1);
      const res: any = await page.evaluate(async ([a, o]) => (window as any).artBake(a, o), [age, { only, format: flags.has('--png') ? 'png' : 'webp' }] as const);
      const outDir = join(ROOT, 'public/art', age);
      mkdirSync(outDir, { recursive: true });
      for (const [name, f] of Object.entries(res.files as Record<string, { url: string; bytes: number }>)) { writeDataUrl(join(outDir, name), f.url); console.log(`wrote public/art/${age}/${name} (${(f.bytes / 1024).toFixed(1)} KB)`); }
      // merge with the previous bake of this age
      const cacheFile = join(ROOT, 'art/.cache', age + '.json');
      const prev = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
      const m = res.manifest;
      const merged = { age, name: m.name, board: m.board ?? prev.board, towers: { ...(prev.towers || {}), ...m.towers }, units: m.units ?? prev.units, boss: m.boss ?? prev.boss };
      mkdirSync(dirname(cacheFile), { recursive: true });
      writeFileSync(cacheFile, JSON.stringify(merged));
      const complete = merged.board && merged.units && merged.boss;
      const ts = `// Generated by art/bake.ts from art/ages/${age}/ — do not edit by hand.\nimport type { AgeArt } from '../manifest';\n\n` +
        (complete ? `export const ${age}: AgeArt | null = ${stringify(merged)};\n`
          : `// Incomplete bake (board, units and boss are all required before the age is published).\nexport const ${age}: AgeArt | null = null;\n\nexport const ${age}Partial = ${stringify(merged)};\n`);
      if (complete) { writeFileSync(join(ROOT, 'src/art/ages', age + '.ts'), ts); console.log(`wrote src/art/ages/${age}.ts`); }
      else console.log(`partial bake: src/art/ages/${age}.ts left unchanged until board, units and boss have all been baked (data kept in art/.cache/${age}.json)`);
      // remove stale images of this age
      if (!flags.has('--keep')) {
        const used = new Set<string>([merged.board?.image, merged.board?.front?.image, merged.units?.image, merged.boss?.image, ...Object.values(merged.towers as Record<string, any>).map((t) => t.image)].filter(Boolean).map((s: string) => s.split('/').pop()!));
        for (const f of readdirSync(outDir)) if (!used.has(f)) { unlinkSync(join(outDir, f)); console.log('removed stale', f); }
      }
      let total = 0; for (const f of readdirSync(outDir)) total += Bun.file(join(outDir, f)).size;
      console.log(`public/art/${age}: ${(total / 1024).toFixed(0)} KB total`);
      for (const w of res.warn) console.log('WARNING', w);
    }
  } finally {
    if (glErrors) { console.log(`FAILED: ${glErrors} WebGL errors (see above); fix the shader or material before using this bake`); process.exitCode = 1; }
    console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    await browser.close();
    server.stop(true);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });

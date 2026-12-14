// Is this machine ready to bake the art? Checks, in plain words, everything the bake needs and says how to get
// what is missing. Bakes nothing and changes nothing (with --bench it writes .bake/bench.json).
//
//   bun run bake:check                 the checks (about half a minute: it starts Chromium twice)
//   bun run bake:check --bench         also measure this machine's speed (one minute or two); the plan then
//                                      estimates times from it. Add --gpu to measure the graphics chip.
//   options --gpu --angle <backend> --headed as for the bake.
import { existsSync, readFileSync, writeFileSync, mkdirSync, statfsSync } from 'fs';
import { join } from 'path';
import { platform } from 'os';
import { ROOT, STATE, REF_BENCH, machine, magickVersion, defaultWorkers, lockHolder, alive, rendererChoice, describeChoice, defaultAngle, rendererClass } from './bakelib';

const args = process.argv.slice(2);
const os = platform();
const missing: string[] = [];
const say = (ok: boolean | null, what: string, detail = '') => console.log(`${ok === null ? '  -  ' : ok ? ' ok  ' : ' NO  '}${what}${detail ? ': ' + detail : ''}`);
const how = (mac: string, linux: string, win: string) => os === 'darwin' ? mac : os === 'win32' ? win : linux;

function bake(rest: string[]) {
  const r = Bun.spawnSync(['bun', join(ROOT, 'art/rpg/bake.ts'), ...rest], { cwd: ROOT, env: { ...process.env, BFG_BAKE_GPU: '' } });
  return r.stdout.toString() + r.stderr.toString();
}
const line = (out: string, name: string) => { const l = out.split('\n').find((x) => x.startsWith(name + ': ')); return l ? l.slice(name.length + 2) : null; };

async function main() {
  const M = machine();
  console.log(`This machine: ${M.os}, ${M.cores} cores (${M.cpu}), ${M.memGB.toFixed(0)} GB memory (${M.freeGB.toFixed(0)} GB free).`);
  console.log(`Repository: ${ROOT}\n`);

  // Bun
  const bv = Bun.version;
  const bunOk = Number(bv.split('.')[0]) >= 1 && Number(bv.split('.')[1]) >= 1;
  say(bunOk, 'Bun', bunOk ? bv : `${bv} is old: update it (bun upgrade)`);
  if (!bunOk) missing.push('a newer Bun: bun upgrade');

  // dependencies
  const three = existsSync(join(ROOT, 'node_modules/three/build/three.module.js'));
  let pw: any = null, pwVersion = '';
  try { pw = await import('playwright'); pwVersion = JSON.parse(readFileSync(require.resolve('playwright/package.json'), 'utf8')).version; } catch { /* missing */ }
  say(three && !!pw, 'Dependencies (three.js, Playwright)', three && pw ? `three ${JSON.parse(readFileSync(join(ROOT, 'node_modules/three/package.json'), 'utf8')).version}, playwright ${pwVersion}` : 'missing: run   bun install');
  if (!three || !pw) missing.push('the dependencies: bun install');

  // ImageMagick with WebP
  const im = magickVersion();
  say(!!im && !!im.webp, 'ImageMagick with WebP (encodes every image)', im ? `${im.im}; WebP: ${im.webp ?? 'NOT SUPPORTED'}` : 'not found');
  if (!im || !im.webp) missing.push('ImageMagick with WebP: ' + how('brew install imagemagick', 'sudo apt install imagemagick   (Fedora: sudo dnf install ImageMagick)', 'winget install ImageMagick.ImageMagick   (then open a new terminal)'));
  else if (!/libwebp 1\.3/.test(im.webp)) say(null, 'Note', `the images so far were encoded with libwebp 1.3.2; ${im.webp} may give files a few bytes different (the pictures are the same to the eye)`);

  // disk
  try {
    const s = statfsSync(ROOT); const gb = s.bavail * s.bsize / 2 ** 30;
    say(gb > 3, 'Free disk space', `${gb.toFixed(0)} GB (the whole roster at 16 facings is about 0.1 GB; at 64 about 0.4 GB)`);
    if (gb <= 3) missing.push('free disk space (3 GB or more)');
  } catch { say(null, 'Free disk space', 'could not be read'); }

  // Chromium, software (the default)
  let softOk = false;
  if (pw) {
    const out = bake(['run', '/art/rpg/boardn.js', 'rendererInfo', '{}']);
    const j = line(out, 'json');
    if (j) { const r = JSON.parse(j); softOk = r.kind === 'software'; say(softOk, 'Chromium, software rendering (the default)', r.gl); }
    else {
      const needs = /Executable doesn't exist|playwright install/i.test(out);
      const libs = /shared libraries|error while loading|install-deps|missing dependencies/i.test(out);
      say(false, 'Chromium for Playwright', needs ? 'not installed' : libs ? 'system libraries missing' : out.split('\n').filter(Boolean).slice(-3).join(' | '));
      missing.push(needs ? 'Chromium for Playwright: bunx playwright install chromium' : libs ? 'Chromium\'s system libraries: sudo bunx playwright install-deps chromium' : 'a working Chromium (see the message above; the guide has the steps)');
    }
  }

  // the graphics chip (optional)
  const ch = rendererChoice(args.includes('--gpu') || args.includes('--angle') || args.includes('--headed') ? args : [...args, '--gpu']);
  if (pw && softOk) {
    const flags = ['--gpu', ...(ch.angle ? ['--angle', ch.angle] : []), ...(ch.headed ? ['--headed'] : [])];
    const out = bake(['run', '/art/rpg/boardn.js', 'rendererInfo', '{}', ...flags]);
    const j = line(out, 'json');
    if (j) {
      const r = JSON.parse(j);
      say(r.kind === 'gpu' ? true : null, `Graphics chip (optional, --gpu, ${describeChoice(ch)})`, r.kind === 'gpu' ? `${r.gl}${r.half ? ' (16-bit float path)' : ''}` : `Chromium fell back to software (${r.gl}); try --headed, or --angle ${os === 'linux' ? 'gl' : defaultAngle()}`);
    } else say(null, `Graphics chip (optional, --gpu, ${describeChoice(ch)})`, 'Chromium did not start that way: ' + out.split('\n').filter(Boolean).slice(-2).join(' | '));
  }

  // a running bake
  const h = lockHolder();
  say(null, 'Another bake running', h && alive(h.pid) ? `yes: process ${h.pid} since ${h.started} (${h.what})` : 'no');

  // git branch (information)
  const g = Bun.spawnSync(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], { cwd: ROOT });
  if (g.exitCode === 0) say(null, 'Git branch', g.stdout.toString().trim() + (g.stdout.toString().trim() === 'claude/tower-defense-game' ? '' : '   (the art goes to claude/tower-defense-game: git switch claude/tower-defense-game)'));

  console.log(`\nWorkers the bake would use: ${defaultWorkers(false)} in software, ${defaultWorkers(true)} with --gpu (set with --workers N).`);

  // speed measure
  if (args.includes('--bench') && softOk) {
    const use = args.includes('--gpu') || args.includes('--angle') || args.includes('--headed') ? ch : { gpu: false, angle: null, headed: false };
    console.log(`\nMeasuring speed: 4 facings of the Gunner's head, ${describeChoice(use)} (about ${use.gpu ? 'half a minute' : 'one minute'})...`);
    const flags = use.gpu ? ['--gpu', ...(use.angle ? ['--angle', use.angle] : []), ...(use.headed ? ['--headed'] : [])] : [];
    const out = bake(['run', '/art/rpg/boardn.js', 'bakeHead', '{"weapon":"gunner","spec":"plain","only":[0,1,2,3]}', ...flags]);
    const t = line(out, 'times'), rl = out.split('\n').find((x) => x.includes('renderer '));
    if (t) {
      const times: number[] = JSON.parse(t);
      const per = times.slice(1).reduce((s, x) => s + x, 0) / Math.max(1, times.length - 1) / 1000;   // the first one compiles shaders
      const kind = rl && /renderer gpu/.test(rl) ? 'gpu' : 'software';
      mkdirSync(STATE, { recursive: true });
      const f = join(STATE, 'bench.json');
      const d = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
      d[kind] = { secondsPerFacing: per, at: new Date().toISOString(), renderer: rl?.split('renderer ')[1] ?? '' };
      writeFileSync(f, JSON.stringify(d, null, 1));
      console.log(`  ${per.toFixed(2)} s a facing in ${kind} (the cloud container where the art was baked so far: ${REF_BENCH} s in software).`);
      console.log(`  So one piece here takes about ${(per / REF_BENCH).toFixed(2)} times as long as there. The plan uses this from now on.`);
    } else console.log('  The measure failed:\n' + out.split('\n').filter(Boolean).slice(-5).join('\n'));
  }

  console.log('');
  if (missing.length) {
    console.log('NOT READY. Get these, then run   bun run bake:check   again:');
    for (const m of missing) console.log('  - ' + m);
    process.exitCode = 1;
  } else console.log('READY. Next:   bun run bake:plan');
  void rendererClass;
}
main().catch((e) => { console.error(e); process.exit(1); });

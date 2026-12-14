// Compare the pictures of a trial bake with the ones in the repository, pixel by pixel: are they the same, and if
// not, how far apart? For the first piece baked on a new machine or with the graphics chip (--gpu).
//
//   bun run bake:trial [--gpu]     bakes the base and the Gunner's plain head with its portrait into .bake/trial
//   bun run bake:compare           compares them with the repository's (or: bun art/rpg/compare.ts --trial <dir>)
//
// Prints, per image: identical bytes, or identical pixels, or the differences (mean and largest difference of a
// colour channel, 0 to 255, over the pixels either picture covers; the share of pixels that differ by more than 8;
// the largest alpha difference). Board atlases are compared frame by frame, aligned on each frame's anchor, so a
// frame trimmed one pixel larger does not count as a difference. Writes .bake/compare/<name>.png: the repository's
// picture, the trial's, and their difference made 8 times brighter, side by side.
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync, statSync } from 'fs';
import { join, resolve } from 'path';
import { ROOT, STATE, magick } from './bakelib';

const args = process.argv.slice(2);
const val = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const TRIAL = resolve(val('--trial', join(STATE, 'trial')));
const OUTDIR = join(STATE, 'compare');

type Img = { w: number; h: number; px: Uint8Array };
function decode(file: string): Img {
  const m = magick()!;
  const id = Bun.spawnSync([...(m[0] === 'magick' ? ['magick', 'identify'] : ['identify']), '-format', '%w %h', file]).stdout.toString().trim().split(' ').map(Number);
  const raw = Bun.spawnSync([...m, file, '-depth', '8', 'rgba:-']).stdout;
  return { w: id[0], h: id[1], px: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) };
}
function writePng(file: string, w: number, h: number, px: Uint8Array) {
  const tmp = file + '.rgba';
  writeFileSync(tmp, px);
  Bun.spawnSync([...magick()!, '-size', `${w}x${h}`, '-depth', '8', 'rgba:' + tmp, file]);
  try { require('fs').unlinkSync(tmp); } catch { /* gone */ }
}
type Stat = { n: number; sum: number; max: number; over8: number; amax: number };
const newStat = (): Stat => ({ n: 0, sum: 0, max: 0, over8: 0, amax: 0 });
function add(s: Stat, a: Uint8Array, i: number, b: Uint8Array, j: number) {
  const aa = i < 0 ? 0 : a[i + 3], ba = j < 0 ? 0 : b[j + 3];
  if (aa === 0 && ba === 0) return;
  s.n++;
  let m = 0;
  for (let c = 0; c < 3; c++) {
    // compare colour as drawn over black (premultiplied), so an invisible pixel's colour does not count
    const x = i < 0 ? 0 : a[i + c] * aa / 255, y = j < 0 ? 0 : b[j + c] * ba / 255;
    const d = Math.abs(x - y); s.sum += d / 3; if (d > m) m = d;
  }
  const ad = Math.abs(aa - ba); if (ad > s.amax) s.amax = ad;
  if (m > s.max) s.max = m;
  if (m > 8 || ad > 8) s.over8++;
}
const fmt = (s: Stat) => s.n === 0 ? 'nothing drawn' : `mean ${(s.sum / s.n).toFixed(2)}, largest ${s.max.toFixed(0)}, ${(100 * s.over8 / s.n).toFixed(2)} % of pixels over 8, alpha up to ${s.amax}`;
const verdict = (s: Stat) => s.n === 0 ? '' : s.sum / s.n < 1 && s.over8 / s.n < 0.01 ? 'SAME TO THE EYE' : s.sum / s.n < 3 ? 'SLIGHTLY DIFFERENT' : 'DIFFERENT';

function sideBySide(name: string, A: Img, B: Img, ox = 0, oy = 0) {
  // B placed at (ox, oy) relative to A's origin; canvas holds both
  const w = Math.max(A.w, B.w + Math.max(0, ox)), h = Math.max(A.h, B.h + Math.max(0, oy));
  const W = w * 3, px = new Uint8Array(W * h * 4);
  for (let p = 0; p < px.length; p += 4) { px[p] = 40; px[p + 1] = 44; px[p + 2] = 50; px[p + 3] = 255; }
  const put = (img: Img, dx: number, dy: number) => { for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) { const i = (y * img.w + x) * 4, a = img.px[i + 3] / 255, X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= h) continue; const o = (Y * W + X) * 4; for (let c = 0; c < 3; c++) px[o + c] = Math.round(img.px[i + c] * a + px[o + c] * (1 - a)); } };
  put(A, 0, 0); put(B, w + ox, oy);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ia = x < A.w && y < A.h ? (y * A.w + x) * 4 : -1, xb = x - ox, yb = y - oy, ib = xb >= 0 && yb >= 0 && xb < B.w && yb < B.h ? (yb * B.w + xb) * 4 : -1;
    const o = (y * W + x + 2 * w) * 4;
    for (let c = 0; c < 3; c++) { const a = ia < 0 ? 0 : A.px[ia + c] * A.px[ia + 3] / 255, b = ib < 0 ? 0 : B.px[ib + c] * B.px[ib + 3] / 255; px[o + c] = Math.min(255, Math.abs(a - b) * 8); }
  }
  mkdirSync(OUTDIR, { recursive: true });
  const f = join(OUTDIR, name.replace(/[\/+]/g, '_') + '.png');
  writePng(f, W, h, px);
  return f;
}

function main() {
  if (!magick()) { console.log('ImageMagick is needed (bun run bake:check)'); process.exit(1); }
  const cache = join(TRIAL, 'art/rpg/.cache');
  if (!existsSync(cache)) { console.log(`No trial bake in ${TRIAL}. Run   bun run bake:trial   first (add --gpu for the graphics chip).`); process.exit(1); }
  console.log(`Trial: ${TRIAL}\nRepository: ${ROOT}\n`);
  let worst: Stat | null = null, compared = 0;
  const note = (s: Stat) => { if (!worst || s.sum / Math.max(1, s.n) > worst.sum / Math.max(1, worst.n)) worst = s; };
  for (const f of readdirSync(cache).filter((x) => x.endsWith('.json')).sort()) {
    const t = JSON.parse(readFileSync(join(cache, f), 'utf8'));
    const rf = join(ROOT, 'art/rpg/.cache', f);
    if (!existsSync(rf)) { console.log(`${f}: not in the repository, nothing to compare`); continue; }
    const r = JSON.parse(readFileSync(rf, 'utf8'));
    const ren = Array.isArray(t) ? t.find((e: any) => e.renderer)?.renderer : (t.entry ?? t).renderer;
    if (Array.isArray(t) || f === 'portrait-base.json') {
      // portraits: one fixed canvas each, compared pixel for pixel
      for (const e of Array.isArray(t) ? t : [t]) {
        const re = Array.isArray(r) ? r.find((x: any) => x.key === e.key) : r; if (!re) continue;
        const a = join(ROOT, 'public', re.image), b = join(TRIAL, 'public', e.image);
        if (!existsSync(a) || !existsSync(b)) continue;
        compared++;
        if (readFileSync(a).equals(readFileSync(b))) { console.log(`portrait ${e.key}: IDENTICAL (byte for byte)`); continue; }
        const A = decode(a), B = decode(b), s = newStat();
        if (A.w !== B.w || A.h !== B.h) { console.log(`portrait ${e.key}: sizes differ (${A.w} x ${A.h} against ${B.w} x ${B.h})`); continue; }
        for (let i = 0; i < A.w * A.h * 4; i += 4) add(s, A.px, i, B.px, i);
        note(s);
        const same = s.max === 0 && s.amax === 0;
        console.log(`portrait ${e.key}: ${same ? 'IDENTICAL pixels (the files differ only in encoding)' : `${verdict(s)}: ${fmt(s)}\n  picture: ${sideBySide('portrait-' + e.key, A, B)}`}`);
      }
      if (ren) console.log(`  (the trial was rendered with: ${ren.kind}: ${ren.gl})`);
      continue;
    }
    const te = t.entry ?? t, re = r.entry ?? r;
    for (const [img, frames, rframes] of [[te.image, te.frames ?? [te.frame], re.frames ?? [re.frame]], [te.shadowImage, te.shadows ?? (te.shadow ? [te.shadow] : null), re.shadows ?? (re.shadow ? [re.shadow] : null)]] as [string, number[][] | null, number[][] | null][]) {
      if (!img || !frames || !rframes) continue;
      const a = join(ROOT, 'public', img), b = join(TRIAL, 'public', img);
      if (!existsSync(a) || !existsSync(b)) continue;
      compared++;
      const label = `${t.key ?? 'base'}${img.endsWith('.shadow.webp') ? ' (shadows)' : ''}`;
      if (readFileSync(a).equals(readFileSync(b))) { console.log(`board ${label}: IDENTICAL (byte for byte)`); continue; }
      if (frames.length !== rframes.length) { console.log(`board ${label}: ${frames.length} frames against ${rframes.length} in the repository (another facing count): not comparable`); continue; }
      const A = decode(a), B = decode(b), s = newStat();
      // frame by frame, aligned on the anchors
      for (let k = 0; k < frames.length; k++) {
        const [ax, ay, aw, ah, aax, aay] = rframes[k], [bx, by, bw, bh, bax, bay] = frames[k];
        const x0 = Math.floor(Math.min(-aax, -bax)), y0 = Math.floor(Math.min(-aay, -bay)), x1 = Math.ceil(Math.max(aw - aax, bw - bax)), y1 = Math.ceil(Math.max(ah - aay, bh - bay));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const xa = Math.round(x + aax), ya = Math.round(y + aay), xb = Math.round(x + bax), yb = Math.round(y + bay);
          const ia = xa >= 0 && ya >= 0 && xa < aw && ya < ah ? ((ay + ya) * A.w + ax + xa) * 4 : -1;
          const ib = xb >= 0 && yb >= 0 && xb < bw && yb < bh ? ((by + yb) * B.w + bx + xb) * 4 : -1;
          add(s, A.px, ia, B.px, ib);
        }
      }
      note(s);
      const same = s.max === 0 && s.amax === 0;
      console.log(`board ${label}: ${same ? 'IDENTICAL pixels (the atlas files differ only in encoding)' : `${verdict(s)}: ${fmt(s)}`}` + (same ? '' : `\n  picture: ${sideBySide('board-' + label.replace(/ .*/, ''), A, B)}`));
    }
    if (ren) console.log(`  (the trial was rendered with: ${ren.kind}: ${ren.gl})`);
  }
  console.log('');
  if (!compared) { console.log('Nothing to compare.'); return; }
  const w = worst as Stat | null;
  if (!w) console.log('RESULT: every picture is identical to the repository\'s.');
  else {
    console.log(`RESULT: the largest difference: ${verdict(w)} (${fmt(w)}).`);
    console.log('  Mean under 1 and under 1 % of pixels over 8: the renderers agree to the eye; mixing old and new pieces is safe.');
    console.log('  Otherwise: open the pictures above (left the repository, middle the trial, right the difference x 8) and decide;');
    console.log('  to keep the art uniform, bake with --rebake-all (every piece again with this renderer).');
  }
  void statSync;
}
main();

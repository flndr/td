// Makes the site's icons and link-preview image with headless Chromium (Playwright, already installed).
// Run by hand: node scripts/site-icons.cjs   (needs Playwright, which is NOT a project dependency: it is a
// maintenance tool, never run by the build or the workflow; its outputs are committed. Plain JS so typecheck
// does not need Playwright.)
//
// Writes:
//   public/icons/favicon.svg            vector favicon (rounded tile)
//   public/icons/favicon-32.png         32 px favicon
//   public/icons/apple-touch-icon.png   180 px, opaque, full square (iOS rounds the corners itself)
//   public/icons/icon-192.png           manifest icon
//   public/icons/icon-512.png           manifest icon
//   public/icons/icon-maskable-512.png  manifest icon, purpose "maskable" (glyph inside the 80 % safe circle)
//   site/public/og.jpg                  1200 x 630 link preview: the machine in its three frames (the layered
//                                       pictures of public/art/machine/) with the title
// `node scripts/site-icons.cjs --og` writes the link preview only.
// public/ ships with the game (play/icons/) and the lab (lab/icons/); site/public/ with the site root.
//
// The icon is our own: the brass gate glyph of the site menu (two pointed towers, a wall and an arched door)
// on the site's dark slate blue.
'use strict';
const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { chromium } = require('playwright');

const ROOT = resolve(__dirname, '..');
const ICONS = resolve(ROOT, 'public/icons');
const SITE_PUBLIC = resolve(ROOT, 'site/public');

const SLATE = '#0e1420';
const SLATE2 = '#1b2436';
const BRASS = '#d9c38a';
const BRASS_DARK = '#a8925c';
const CREAM = '#f6f1e4';

/**
 * The icon as SVG. `shape`: 'round' a rounded tile with transparent corners (favicon), 'square' an opaque full
 * square (touch and manifest icons). `scale`: size of the glyph relative to the tile (smaller for maskable).
 */
function iconSvg(shape, scale) {
  const s = 512;
  const bg = shape === 'round'
    ? `<rect x="0" y="0" width="${s}" height="${s}" rx="112" fill="url(#bg)"/><rect x="14" y="14" width="${s - 28}" height="${s - 28}" rx="100" fill="none" stroke="${BRASS}" stroke-opacity="0.55" stroke-width="10"/>`
    : `<rect x="0" y="0" width="${s}" height="${s}" fill="url(#bg)"/>`;
  // glyph drawn in a 32-unit box (the nav's GateMark), centred and scaled
  const k = (s * scale) / 32;
  const o = (s - 32 * k) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SLATE2}"/><stop offset="1" stop-color="${SLATE}"/></linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${CREAM}"/><stop offset="0.35" stop-color="${BRASS}"/><stop offset="1" stop-color="${BRASS_DARK}"/></linearGradient>
</defs>
${bg}
<g transform="translate(${o.toFixed(2)} ${(o + k * 0.6).toFixed(2)}) scale(${k.toFixed(4)})">
  <path d="M4 29V9l4-3 4 3v4h8V9l4-3 4 3v20h-9v-7a3 3 0 0 0-6 0v7z" fill="url(#gold)" stroke="${SLATE}" stroke-width="0.6" stroke-linejoin="round"/>
  <path d="M7 12h2M23 12h2" stroke="${SLATE}" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M12 16h8" stroke="${SLATE}" stroke-width="0.9" stroke-linecap="round" opacity="0.7"/>
</g>
</svg>`;
}

const font = (w) => 'data:font/woff2;base64,' + readFileSync(resolve(ROOT, `public/fonts/ChakraPetch-${w}-latin.woff2`)).toString('base64');

/** The machine for the preview: frame and the two modules it carries (an art choice, not game data). */
const OG_MACHINES = [['industrial', ['shooter', 'storm']], ['modern', ['bombard', 'snare']], ['future', ['rally', 'marksman']]];
// layers drawn back to front in the art's order (src/mastery/art.ts MACHINE_ART.order)
const ART_ORDER = ['rally', 'bombard', 'storm', 'snare', 'plague', 'marksman', 'treasury', 'shooter'];

function machineLayers(frame, mods) {
  const layer = (n) => 'data:image/webp;base64,' + readFileSync(resolve(ROOT, `public/art/machine/${frame}/${n}.webp`)).toString('base64');
  const ordered = ART_ORDER.filter((m) => mods.includes(m));
  return ['chassis', ...ordered].map((n) => `<img src="${layer(n)}">`).join('');
}

function ogHtml() {
  const ms = OG_MACHINES.map(([f, mods], i) => `<div class="m m${i}">${machineLayers(f, mods)}</div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;width:1200px;height:630px;overflow:hidden;font-family:'Chakra Petch',system-ui,sans-serif;
  background:linear-gradient(rgba(217,195,138,.06) 1px,transparent 1px) 0 0/36px 36px,linear-gradient(90deg,rgba(217,195,138,.06) 1px,transparent 1px) 0 0/36px 36px,radial-gradient(ellipse at 62% 62%,#1d2a48 0%,#0b1018 70%)}
@font-face{font-family:'Chakra Petch';font-weight:700;src:url(${font(700)}) format('woff2')}
@font-face{font-family:'Chakra Petch';font-weight:500;src:url(${font(500)}) format('woff2')}
.m{position:absolute;width:520px;height:520px}.m img{position:absolute;inset:0;width:100%;height:100%}
.m0{left:420px;top:150px;width:440px;height:440px}.m1{left:610px;top:40px;width:470px;height:470px}.m2{left:760px;top:150px;width:520px;height:520px}
.kick{position:absolute;left:64px;top:120px;font-size:24px;font-weight:700;letter-spacing:.22em;color:${BRASS}}
.h{position:absolute;left:60px;top:160px;font-size:96px;line-height:.98;font-weight:700;letter-spacing:.05em;color:${CREAM}}
.tag{position:absolute;left:64px;top:390px;max-width:430px;color:#d5dae4;font-size:28px;font-weight:500;line-height:1.3}
</style></head><body>${ms}
<div class="kick">START WITH STEAM. END WITH A MONSTER.</div>
<div class="h">AGE OF<br>DEFENSE</div>
<div class="tag">One machine, a mastery tree. A tower defense for your phone.</div>
</body></html>`;
}

async function main() {
  mkdirSync(ICONS, { recursive: true });
  mkdirSync(SITE_PUBLIC, { recursive: true });
  const ogOnly = process.argv.includes('--og');
  const round = iconSvg('round', 0.72);
  const square = iconSvg('square', 0.66);   // touch icon: about 17 % margin each side, clear of iOS rounding
  const maskable = iconSvg('square', 0.5);  // glyph well inside the 80 % safe circle
  if (!ogOnly) writeFileSync(resolve(ICONS, 'favicon.svg'), round);

  const browser = await chromium.launch();
  const page = await browser.newPage();
  const shot = async (svg, size, file, transparent) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<!doctype html><html><body style="margin:0;background:${transparent ? 'transparent' : SLATE}">${svg.replace('width="512" height="512"', `width="${size}" height="${size}"`)}</body></html>`);
    await page.screenshot({ path: file, omitBackground: transparent, clip: { x: 0, y: 0, width: size, height: size } });
    console.log('wrote', file);
  };
  if (!ogOnly) {
  await shot(round, 32, resolve(ICONS, 'favicon-32.png'), true);
  await shot(square, 180, resolve(ICONS, 'apple-touch-icon.png'), false);
  await shot(square, 192, resolve(ICONS, 'icon-192.png'), false);
  await shot(square, 512, resolve(ICONS, 'icon-512.png'), false);
  await shot(maskable, 512, resolve(ICONS, 'icon-maskable-512.png'), false);
  }

  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(ogHtml(), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: resolve(SITE_PUBLIC, 'og.jpg'), type: 'jpeg', quality: 86 });
  console.log('wrote', resolve(SITE_PUBLIC, 'og.jpg'));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });

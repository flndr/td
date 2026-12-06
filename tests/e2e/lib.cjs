// Shared Playwright helpers for the QA runs.
const { chromium } = require('playwright');
const DIR = process.env.SHOTS || require('path').join(require('os').tmpdir(), 'td-e2e-shots');
require('fs').mkdirSync(DIR, { recursive: true });

async function launch(opts = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 390, height: 844 },
    deviceScaleFactor: opts.dpr || 2,
    isMobile: opts.mobile !== false,
    hasTouch: opts.mobile !== false,
  });
  if (opts.init) await ctx.addInitScript(opts.init);
  if (opts.blockFonts) await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(opts.url || (process.env.URL || 'http://127.0.0.1:4173/'), { waitUntil: 'load' });
  await page.waitForTimeout(400);
  return { browser, ctx, page, logs, cdp };
}

// Real touch via CDP (pointer events + touch events fire like on a phone).
async function touch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: points.map((p, i) => ({ x: p.x, y: p.y, id: p.id ?? i, radiusX: 4, radiusY: 4, force: 1 })),
  });
}
async function tap(cdp, x, y) {
  await touch(cdp, 'touchStart', [{ x, y }]);
  await touch(cdp, 'touchEnd', []);
}
async function drag(cdp, x0, y0, x1, y1, steps = 8) {
  await touch(cdp, 'touchStart', [{ x: x0, y: y0 }]);
  for (let i = 1; i <= steps; i++) {
    await touch(cdp, 'touchMove', [{ x: x0 + ((x1 - x0) * i) / steps, y: y0 + ((y1 - y0) * i) / steps }]);
  }
  await touch(cdp, 'touchEnd', []);
}
async function center(page, sel) {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) throw new Error('no box for ' + sel);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function tapSel(page, cdp, sel) {
  const c = await center(page, sel);
  await tap(cdp, c.x, c.y);
  await page.waitForTimeout(40);
}
async function tileXY(page, c, r) {
  const b = await page.locator('#board-canvas').boundingBox();
  const t = b.width / 10;
  return { x: b.x + (c + 0.5) * t, y: b.y + (r + 0.5) * t };
}
async function tapTile(page, cdp, c, r) {
  const p = await tileXY(page, c, r);
  await tap(cdp, p.x, p.y);
  await page.waitForTimeout(40);
}
async function shot(page, name) {
  const p = `${DIR}/${name}.png`;
  await page.screenshot({ path: p });
  return p;
}
// Free buildable tiles (needs dev handle).
async function freeTiles(page) {
  return page.evaluate(() => {
    const g = window.__td.game; const out = [];
    for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (g.canBuild(c, r)) out.push([c, r]);
    return out;
  });
}
async function state(page) {
  return page.evaluate(() => {
    const g = window.__td.game; const S = window.__td.S;
    return { wave: g.wave, gold: Math.floor(g.gold), lives: g.lives, level: g.level, pending: g.pendingPerks, over: g.over,
      towers: g.towers.length, enemies: g.enemies.length, screen: S.screen.value, paused: S.paused.value, perk: !!S.perk.value,
      overUi: !!S.over.value, speed: S.speed.value, time: g.time };
  });
}
module.exports = { launch, touch, tap, drag, center, tapSel, tileXY, tapTile, shot, freeTiles, state, DIR };

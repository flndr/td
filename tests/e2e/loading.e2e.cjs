// Art loading as the player sees it: first load (title while the Stone Age board arrives), a tower advancing
// into an age whose art is not fetched yet (cold and warmed), and a world-age change. SLOW=1 throttles the
// connection to 400 ms latency and 60 KB/s. Reads the sprite renderer's public fields through window.__td.
const L = require('./lib.cjs');
const { chromium } = require('playwright');
const P = process.env.PFX || 'load-';
const SLOW = !!process.env.SLOW;
const URL = process.env.URL || 'http://127.0.0.1:4173/';
(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const logs = []; page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  const cdp = await ctx.newCDPSession(page);
  const art = []; const t0 = Date.now();
  page.on('requestfinished', (r) => { if (r.url().includes('/art/')) art.push(((Date.now() - t0) / 1000).toFixed(1) + 's ' + r.url().split('/art/')[1]); });
  if (SLOW) { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 60 * 1024, uploadThroughput: 30 * 1024 }); }
  const tag = SLOW ? 'slow-' : '';
  const shot = (n) => L.shot(page, P + tag + n);
  const ev = (f, a) => page.evaluate(f, a);
  const tapS = async (sel, w = 350) => { const c = await L.center(page, sel); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(w); };
  const xy = async (c, r) => { const b = await page.locator('#board-canvas').boundingBox(); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + .5) * T, y: b.y + top + (r + .5) * T }; };
  const rs = () => ev(() => { const R = window.__td.renderer; return { loading: R.loading, standins: R.standins, shown: R.shownAge, world: window.__td.game.worldAge, note: window.__td.S.artLoading.value }; });
  const sec = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';

  await page.goto(URL, { waitUntil: 'commit' });
  await page.waitForSelector('.btn.primary', { timeout: 180000 });
  console.log('title visible at', sec(), JSON.stringify(await ev(() => window.__td.S.titleArt.value)));
  await shot('00-title');
  // PLAY at once: the title stays (PLAY says LOADING) until the first board is drawn for real
  await tapS('.btn.primary', 200);
  await shot('01-play-early');
  let started = '';
  for (let i = 0; i < 200; i++) {
    const s = await ev(() => [window.__td.S.screen.value, window.__td.S.starting.value, window.__td.renderer.loading]);
    if (s[0] === 'run') { started = sec(); break; }
    await page.waitForTimeout(100);
  }
  console.log('run started at', started, JSON.stringify(await rs()));
  await shot('02-run');

  // a cold advance: five upgrades and Advance in one go (no warm-up), then a warmed one
  await ev(() => { const g = window.__td.game; g.gold = 1e7; g.lives = 1e6; g.maxLives = 1e6; });
  await ev(() => { const g = window.__td.game; g.build('bombard', 2, 3); g.build('snare', 5, 3); });
  await page.waitForTimeout(500);
  const cold = await ev(() => { const g = window.__td.game; const t = g.towerAt(2, 3); g.upgrade(t, 0, 5); return g.advance(t, 0); });
  const coldT = Date.now();
  await page.waitForTimeout(60); await shot('03-advance-cold-0ms');
  const trace = [];
  for (let i = 0; i < 120; i++) { const s = await rs(); trace.push(s.standins); if (!s.standins && !s.loading) break; await page.waitForTimeout(100); }
  console.log('cold advance ok', cold, 'stand-in shown for', Date.now() - coldT, 'ms', JSON.stringify(await rs()));
  await shot('04-advance-cold-done');
  while (await page.locator('.perk-card, .ag-banner').count()) { if (await page.locator('.perk-card').count()) await tapS('.perk-card >> nth=0', 300); else await tapS('.ag-banner .ag-sq, .ag-banner-go', 300); }
  // warmed: the shell fetches the next form when a tower is one upgrade from its step
  await ev(() => { const g = window.__td.game; const t = g.towerAt(5, 3); g.upgrade(t, 0, 4); });
  await page.waitForTimeout(SLOW ? 9000 : 1500);
  const warm = await ev(() => { const g = window.__td.game; const t = g.towerAt(5, 3); g.upgrade(t, 0, 1); return g.advance(t, 0); });
  const warmT = Date.now();
  for (let i = 0; i < 120; i++) { const s = await rs(); if (!s.standins && !s.loading) break; await page.waitForTimeout(100); }
  console.log('warmed advance ok', warm, 'stand-in shown for', Date.now() - warmT, 'ms');
  await shot('05-advance-warm');
  while (await page.locator('.perk-card, .ag-banner').count()) { if (await page.locator('.perk-card').count()) await tapS('.perk-card >> nth=0', 300); else await tapS('.ag-banner .ag-sq, .ag-banner-go', 300); }

  // world age: the boss wave at speed 3, every enemy at 1 hp
  await ev(() => { const g = window.__td.game; g.wave = 29; window.__td.S.speed.value = 3; });
  while (await page.locator('.perk-card, .ag-banner, .ag-sheet').count()) { if (await page.locator('.perk-card').count()) await tapS('.perk-card >> nth=0', 300); else if (await page.locator('.ag-later').count()) await tapS('.ag-later', 300); else await tapS('.ag-banner .ag-sq, .ag-banner-go', 300); }
  await ev(() => { const g = window.__td.game; if (!g.started) g.start(); else g.callWave(); });
  let bannerAt = 0;
  for (let i = 0; i < 600; i++) {
    await ev(() => { for (const e of window.__td.game.enemies) if (e.alive) { e.hp = Math.min(e.hp, 1); e.shield = 0; } });
    if (await page.locator('.ag-banner.world').count()) { bannerAt = Date.now(); break; }
    while (await page.locator('.perk-card').count()) await tapS('.perk-card >> nth=0', 300);
    await page.waitForTimeout(150);
  }
  console.log('world banner at', sec(), JSON.stringify(await rs()));
  await shot('06-world-banner');
  if (await page.locator('.ag-banner-go').count()) await tapS('.ag-banner-go', 30);
  for (let i = 0; i < 10; i++) { const s = await rs(); console.log('  after Continue +' + i * 400 + 'ms', JSON.stringify(s)); await shot('07-after-continue-' + i); await page.waitForTimeout(400); }
  console.log('art requests:\n  ' + art.join('\n  '));
  console.log(logs.join('\n'));
  await browser.close();
})();

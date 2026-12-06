// MOVE with real touch: move to a free tile (tap, chip, tap), swap two towers (second tap on the spot), a quick
// double tap that must not confirm, scenery refused, not enough gold, cancel. VP='{"width":375,"height":667}'
const L = require('./lib.cjs');
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const P = process.env.PFX || 'move-';
(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('.ov-title .btn.primary');
  await page.evaluate(() => localStorage.clear());
  const ev = (f, a) => page.evaluate(f, a);
  const has = async (s) => (await page.locator(s).count()) > 0;
  const tapS = async (sel, w = 400) => { await page.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {}); const c = await L.center(page, sel); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(w); };
  const xy = async (c, r) => { const b = await page.locator('#board-canvas').boundingBox(); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + .5) * T, y: b.y + top + (r + .5) * T }; };
  const tile = async (c, r, w = 400) => { const p = await xy(c, r); await L.tap(cdp, p.x, p.y); await page.waitForTimeout(w); };
  const shot = (n) => L.shot(page, P + n);
  let fails = 0;
  const check = (ok, msg) => { console.log(ok ? 'OK  ' : 'FAIL', msg); if (!ok) fails++; };
  const pos = (id) => ev((i) => { const t = window.__td.game.towers.find((x) => x.id === i); return t ? t.c + ',' + t.r : null; }, id);
  const closeP = async () => { if (await has('.ag-pn-head .ag-sq')) await tapS('.ag-pn-head .ag-sq', 400); };

  await tapS('.ov-title .btn.primary', 900);
  // two towers, upgraded (so moving costs something); the board stays still (no wave sent)
  const ids = await ev(() => { const g = window.__td.game; g.gold = 1e5; const a = g.build('shooter', 2, 3); const b = g.build('bombard', 5, 3); g.upgrade(a, 0, 3); g.upgrade(b, 0, 2); return [a.id, b.id]; });
  const free = await ev(() => { const g = window.__td.game; for (const [c, r] of [[2, 5], [3, 5], [6, 6], [2, 9], [7, 9]]) if (g.canBuild(c, r)) return [c, r]; return null; });
  await page.waitForTimeout(300);

  // 1. move to a free tile: MOVE, tap the tile, chip, tap the chip
  await tile(2, 3, 500);
  check(await has('.ag-move'), 'panel has a MOVE button');
  await shot('01-panel-move');
  await tapS('.ag-move', 500);
  const bar = await page.locator('.move-bar').innerText().catch(() => '');
  check(/Tap a free tile to move/.test(bar) && (await page.locator('.move-dot').count()) > 10, 'move mode: bar "' + bar.replace(/\n/g, ' ') + '" and free tiles marked');
  await shot('02-move-mode');
  await tile(free[0], free[1], 450);
  const chip = await page.locator('.move-chip').innerText().catch(() => '');
  await shot('03-move-chip');
  const g0 = await ev(() => Math.floor(window.__td.game.gold));
  await tapS('.move-chip', 600);
  const p1 = await pos(ids[0]); const g1 = await ev(() => Math.floor(window.__td.game.gold));
  const panelOn = await ev(() => window.__td.view.selected && window.__td.view.selected.id);
  const settling = await page.locator('.fam-details').innerText().catch(() => '');
  await shot('04-moved');
  check(/Move here/.test(chip) && p1 === free.join(',') && g1 < g0 && panelOn === ids[0] && /Settling in/.test(settling),
    `moved to ${p1} for ${g0 - g1} (chip "${chip}"), panel reopened ${panelOn === ids[0]}, "${settling.replace(/\n/g, ' ')}"`);

  // 2. a quick double tap on a target must not confirm
  await tapS('.ag-move', 500);
  const q = await xy(7, 9);
  const freeQ = await ev(() => window.__td.game.canBuild(7, 9));
  await L.tap(cdp, q.x, q.y); await page.waitForTimeout(100); await L.tap(cdp, q.x, q.y); await page.waitForTimeout(400);
  check(freeQ && (await pos(ids[0])) === free.join(','), 'double tap on a move target does not move');
  await tapS('.move-cancel', 400);

  // 3. swap: MOVE, tap the other tower, second tap on the same spot confirms
  await closeP(); const pf = await xy(free[0], free[1]); await L.tap(cdp, pf.x, pf.y); await page.waitForTimeout(500);
  await tapS('.ag-move', 500);
  await tile(5, 3, 450);
  const sc = await page.locator('.move-chip').innerText().catch(() => '');
  await shot('05-swap-chip');
  await tile(5, 3, 600);
  const pa = await pos(ids[0]); const pb = await pos(ids[1]);
  check(/Swap with/.test(sc) && pa === '5,3' && pb === free.join(','), `swap: chip "${sc}", towers now at ${pa} and ${pb}`);
  await shot('06-swapped');

  // 4. scenery refused with the red tile and the reason
  await tapS('.ag-move', 500);
  await tile(5, 0, 150);
  const why = await ev(() => [(document.querySelector('.ag-tray-alert') || {}).textContent || '', !!document.querySelector('.refused-tile')]);
  await shot('07-scenery');
  check(/Scenery/.test(why[0]) && why[1] && (await pos(ids[0])) === '5,3', 'scenery refused: "' + why[0] + '"');
  await page.waitForTimeout(300);

  // 5. not enough gold
  await ev(() => { window.__td.game.gold = 0; });
  const f2 = await ev(() => { const g = window.__td.game; for (let r = 4; r < 12; r++) for (let c = 0; c < 10; c++) if (g.canBuild(c, r)) return [c, r]; return null; });
  await tile(f2[0], f2[1], 450);
  const poor = await page.locator('.move-chip').innerText().catch(() => '');
  await tapS('.move-chip', 400);
  const why2 = await ev(() => (document.querySelector('.ag-tray-alert') || {}).textContent || '');
  await shot('08-poor');
  check(/Need/.test(poor) && /Not enough gold/.test(why2) && (await pos(ids[0])) === '5,3', `not enough gold: chip "${poor}", "${why2}"`);

  // 6. cancel leaves everything as it was
  await tapS('.move-cancel', 400);
  check(!(await has('.move-bar')) && !(await has('.move-dot')) && (await pos(ids[0])) === '5,3', 'cancel ends move mode');
  console.log(`move ${JSON.stringify(vp)}: ${fails ? fails + ' failed' : 'all passed'}`, errs.join(' '));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();

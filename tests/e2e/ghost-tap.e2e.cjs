// Regression: a tap on a tower selects it and does nothing else (no ghost click on the panel that opens under
// the finger). Real touch via CDP. Every board row, panel closed and another panel open; plus the build-pick
// sheet that opens on a board tap. VP='{"width":320,"height":568}' node r4-ghost.cjs
const L = require('./lib.cjs');
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const P = process.env.PFX || 'r2-';
(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('.btn.primary');
  const ev = (f, a) => page.evaluate(f, a);
  for (let i = 0; i < 40 && (await ev(() => window.__td.S.titleArt.value)) !== 'ready'; i++) await page.waitForTimeout(250);
  const c0 = await L.center(page, '.btn.primary'); await L.tap(cdp, c0.x, c0.y); await page.waitForTimeout(800);
  const xy = async (c, r) => { const b = await page.locator('#board-canvas').boundingBox(); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + .5) * T, y: b.y + top + (r + .5) * T }; };
  // one or two towers per row, built directly (the test is about tapping them)
  const placed = await ev(() => {
    const g = window.__td.game; g.gold = 1e9; const out = [];
    for (let r = 0; r < 14; r++) {
      let n = 0;
      for (const c of [7, 2, 8, 1, 6, 3, 9, 0, 5, 4]) {
        if (n >= 2 || !g.canBuild(c, r)) continue;
        const t = g.build(n ? 'bombard' : 'shooter', c, r); if (!t) continue;
        g.upgrade(t, 0, 2); out.push([c, r, t.id]); n++;
      }
    }
    g.gold = 5000; return out;
  });
  const snap = () => ev(() => { const g = window.__td.game, S = window.__td.S; return JSON.stringify({ n: g.towers.length, gold: Math.floor(g.gold), lv: g.towers.map((t) => t.lv.join('') + t.mode + t.age + t.paths.join('')).join(' '), sheet: !!S.sheet.value, ref: !!S.ref.value, menu: S.menu.value, champ: !!S.champ.value, mul: S.buyMul.value }); });
  const selId = () => ev(() => (window.__td.view.selected ? window.__td.view.selected.id : 0));
  const closeP = async () => { if (await page.locator('.ag-pn-head .ag-sq').count()) { const c = await L.center(page, '.ag-pn-head .ag-sq'); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(450); } };
  const panelTop = () => ev(() => { const e = document.querySelector('.panel-wrap'); return e ? e.getBoundingClientRect().top : 1e9; });
  let fails = 0, checks = 0;
  const check = (ok, msg) => { checks++; if (!ok) { fails++; console.log('FAIL', msg); } };
  // A: panel closed, tap every tower (all rows)
  for (const [c, r, id] of placed) {
    await closeP();
    const s0 = await snap(); const p = await xy(c, r);
    await L.tap(cdp, p.x, p.y); await page.waitForTimeout(600);
    const s1 = await snap(); const sel = await selId();
    check(s0 === s1 && sel === id, `closed panel, tap ${c},${r}: sel ${sel} want ${id} ${s0 !== s1 ? s0 + ' -> ' + s1 : ''}`);
    if (r === 9 && c === 7) await L.shot(page, P + 'g1-tap-row9');
  }
  // A2: the same with very short delays between taps (fast player)
  for (const [c, r, id] of placed.slice(-6)) {
    await closeP();
    const s0 = await snap(); const p = await xy(c, r);
    await L.touch(cdp, 'touchStart', [p]); await L.touch(cdp, 'touchEnd', []); await page.waitForTimeout(30);
    await L.touch(cdp, 'touchStart', [p]); await L.touch(cdp, 'touchEnd', []); await page.waitForTimeout(500);
    const s1 = await snap();
    check(s0 === s1, `double tap ${c},${r}: ${s0 !== s1 ? s0 + ' -> ' + s1 : ''}`);
  }
  // B: another tower's panel open; tap every tower still visible above the panel
  await closeP();
  const first = placed[0]; let p0 = await xy(first[0], first[1]); await L.tap(cdp, p0.x, p0.y); await page.waitForTimeout(500);
  for (const [c, r, id] of placed) {
    const top = await panelTop(); const p = await xy(c, r);
    if (p.y > top - 4) continue;
    const s0 = await snap();
    await L.tap(cdp, p.x, p.y); await page.waitForTimeout(600);
    const s1 = await snap(); const sel = await selId();
    check(s0 === s1 && sel === id, `open panel, tap ${c},${r}: sel ${sel} want ${id} ${s0 !== s1 ? s0 + ' -> ' + s1 : ''}`);
  }
  // C: a build that opens the pick sheet under the finger (Rally build pick on a low tile)
  await closeP();
  await ev(() => { const g = window.__td.game; g.techLevel = 1; g.gold = 1e5; for (const t of [...g.towers]) if (t.r >= 9) g.sell(t); });
  await page.waitForTimeout(300);
  const tr = await L.center(page, '.ag-tile-b[aria-label*="Rally"]'); await L.tap(cdp, tr.x, tr.y); await page.waitForTimeout(300);
  const free = await ev(() => { const g = window.__td.game; for (let r = 13; r >= 8; r--) for (const c of [7, 2, 6, 3]) if (g.canBuild(c, r)) return [c, r]; return null; });
  const pf = await xy(free[0], free[1]); await L.tap(cdp, pf.x, pf.y); await page.waitForTimeout(700);
  const rs = await ev((f) => { const g = window.__td.game; const t = g.towerAt(f[0], f[1]); return t ? [t.pendingPicks, t.paths.join(','), !!window.__td.S.sheet.value] : null; }, free);
  check(rs && rs[0] === 1 && rs[1] === '0,0,0' && rs[2], 'rally build pick sheet untouched: ' + JSON.stringify(rs));
  await L.shot(page, P + 'g2-build-sheet');
  // D: sell asks once for an upgraded tower
  if (await page.locator('.ag-later').count()) { const c = await L.center(page, '.ag-later'); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(500); }
  await closeP();
  const up = placed.find(([c, r]) => r < 8); const pu = await xy(up[0], up[1]); await L.tap(cdp, pu.x, pu.y); await page.waitForTimeout(500);
  await page.locator('.ag-sell').scrollIntoViewIfNeeded();
  // D0: a quick double tap (100 ms apart) on SELL must not sell: CONFIRM ignores taps while it arms
  const d0 = await ev(() => window.__td.game.towers.length);
  let cs = await L.center(page, '.ag-sell');
  await L.tap(cdp, cs.x, cs.y); await page.waitForTimeout(100); await L.tap(cdp, cs.x, cs.y); await page.waitForTimeout(500);
  check((await ev(() => window.__td.game.towers.length)) === d0, 'double tap on SELL does not sell');
  await page.waitForTimeout(3200); // CONFIRM times out back to SELL
  const n0 = await ev(() => window.__td.game.towers.length);
  cs = await L.center(page, '.ag-sell'); await L.tap(cdp, cs.x, cs.y); await page.waitForTimeout(400);
  const n1 = await ev(() => window.__td.game.towers.length);
  await L.shot(page, P + 'g3-sell-confirm');
  cs = await L.center(page, '.ag-sell'); await L.tap(cdp, cs.x, cs.y); await page.waitForTimeout(400);
  const n2 = await ev(() => window.__td.game.towers.length);
  check(n1 === n0 && n2 === n0 - 1, `sell confirm: ${n0} -> ${n1} -> ${n2}`);
  // E0: a tap on scenery and on the road with a tower armed: the tile flashes red and the tray line says why
  await closeP();
  await ev(() => { window.__td.game.gold = 1e5; });
  const sh = await L.center(page, '.ag-tile-b[aria-label*="Shooter"]'); await L.tap(cdp, sh.x, sh.y); await page.waitForTimeout(300);
  let ps = await xy(5, 0); await L.tap(cdp, ps.x, ps.y); await page.waitForTimeout(150);
  const fs = await ev(() => [!!document.querySelector('.refused-tile'), (document.querySelector('.ag-tray-alert') || {}).textContent || '']);
  await L.shot(page, P + 'g4-scenery-refused');
  check(fs[0] && /Scenery/.test(fs[1]), 'scenery tap: red tile + "' + fs[1] + '"');
  const road = await ev(() => { const g = window.__td.game; for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (!g.canBuild(c, r) && !g.towerAt(c, r) && !(r === 0 && c >= 5) && !(r >= 12 && (c <= 1 || c >= 8))) return [c, r]; return null; });
  ps = await xy(road[0], road[1]); await L.tap(cdp, ps.x, ps.y); await page.waitForTimeout(150);
  const fr = await ev(() => (document.querySelector('.ag-tray-alert') || {}).textContent || '');
  check(/road/.test(fr), 'road tap: "' + fr + '"');
  if (await page.locator('.ag-tray-cancel').count()) { const c = await L.center(page, '.ag-tray-cancel'); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(300); }
  // E: dock bottom inside the viewport
  const names = await ev(() => [...document.querySelectorAll('.dock .ag-tile-b')].map((b) => { const r = b.getBoundingClientRect(); const bad = [...b.querySelectorAll('.ag-tile-name, .ag-price, .ag-tile-un')].filter((e) => { const q = e.getBoundingClientRect(); return q.bottom > r.bottom - 1 || q.top < r.top + 1 || e.scrollWidth > e.clientWidth + 1; }); return bad.length ? b.textContent : ''; }).filter(Boolean));
  check(names.length === 0, 'tray tiles show whole name and price: ' + (names.join(', ') || 'all'));
  const dock = await ev(() => { const t = [...document.querySelectorAll('.ag-tile-b')].map((e) => e.getBoundingClientRect().bottom); return [Math.max(...t), innerHeight]; });
  check(dock[0] <= dock[1], 'tray bottom ' + dock.join(' / '));
  console.log(`ghost-tap regression ${JSON.stringify(vp)}: ${checks - fails}/${checks} checks passed, towers on rows ${[...new Set(placed.map((p) => p[1]))].join(',')}`, errs.join(' '));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();

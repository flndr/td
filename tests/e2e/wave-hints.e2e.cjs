// The next-wave preview marks armoured waves and waves with Menders, and the tray's info line says why
// (wording from the balance pass). Finds such waves through the real game, at the viewport given by VP.
const L = require('./lib.cjs');
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const P = process.env.PFX || 'hints-';
(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('.ov-title .btn.primary');
  await page.evaluate(() => localStorage.clear());
  const c = await L.center(page, '.ov-title .btn.primary'); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(800);
  const ev = (f, a) => page.evaluate(f, a);
  const found = { armoured: 0, healers: 0, plain: 0 };
  for (let w = 0; w < 150 && !(found.armoured && found.healers && found.plain); w++) {
    await ev((n) => { window.__td.game.wave = n; }, w);
    await page.waitForTimeout(130);
    const p = await ev(() => window.__td.S.preview.value);
    if (p.armoured && !found.armoured) found.armoured = w;
    if (p.healers && !found.healers) found.healers = w;
    if (!p.armoured && !p.healers && !found.plain) found.plain = w || -1;
  }
  let fails = 0;
  const check = (ok, msg) => { console.log(ok ? 'OK  ' : 'FAIL', msg); if (!ok) fails++; };
  check(found.armoured > 0 && found.healers > 0, 'waves found: ' + JSON.stringify(found));
  for (const kind of ['armoured', 'healers']) {
    if (!found[kind]) continue;
    await ev((n) => { window.__td.game.wave = n; }, found[kind]);
    await page.waitForTimeout(250);
    const r = await ev(() => {
      const pv = document.querySelector('.waverow .pv'); const h = document.querySelector('.dock .ag-tray-hint');
      const marks = [...document.querySelectorAll('.pv-g.arm, .pv-g.heal')].map((e) => e.className);
      return { cls: pv.className, marks, hint: h ? h.textContent : null, clipped: h ? h.scrollHeight > h.clientHeight + 1 : null, label: pv.getAttribute('aria-label') };
    });
    await L.shot(page, P + kind);
    const want = kind === 'armoured' ? /Armoured/ : /Menders heal/;
    check(r.cls.includes(kind) && r.marks.length > 0 && want.test(r.hint || '') && r.clipped === false,
      `${kind} wave ${found[kind] + 1}: marks ${r.marks.join(' ')}, hint "${r.hint}"${r.clipped ? ' (CLIPPED)' : ''}`);
  }
  if (found.plain) {
    await ev((n) => { window.__td.game.wave = Math.max(0, n); }, found.plain); await page.waitForTimeout(250);
    check(!(await page.locator('.dock .ag-tray-hint').count()), 'plain wave: no hint');
  }
  console.log(`wave hints ${JSON.stringify(vp)}: ${fails ? fails + ' failed' : 'all passed'}`);
  await browser.close();
  process.exit(fails ? 1 : 0);
})();

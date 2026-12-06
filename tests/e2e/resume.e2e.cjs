// Run save and continue, with real touch input: a mid-wave reload, a reload with a pick sheet open, a reload
// with perks waiting, a corrupted save, abandoning a saved run (shards once) and a game over (save cleared).
const L = require('./lib.cjs');
const { chromium } = require('playwright');
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const P = process.env.PFX || 'resume-';
const RUN_KEY = 'age-of-defense.run.v1';
const META_KEY = 'age-of-defense.save.v1';
const shardsFor = (w) => Math.floor(Math.pow(Math.max(0, w - 1), 1.6) / 5);
(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  let cdp = await ctx.newCDPSession(page);
  const ev = (f, a) => page.evaluate(f, a);
  const has = async (s) => (await page.locator(s).count()) > 0;
  const tapS = async (sel, w = 350) => { await page.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); const c = await L.center(page, sel); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(w); };
  const xy = async (c, r) => { const b = await page.locator('#board-canvas').boundingBox(); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + .5) * T, y: b.y + top + (r + .5) * T }; };
  const tile = async (c, r, w = 300) => { const p = await xy(c, r); await L.tap(cdp, p.x, p.y); await page.waitForTimeout(w); };
  const shot = (n) => L.shot(page, P + n);
  const clearModals = async () => { for (let i = 0; i < 10; i++) { if (await has('.perk-card')) await tapS('.perk-card >> nth=0', 400); else if (await has('.ag-banner-go')) await tapS('.ag-banner-go', 400); else if (await has('.ag-banner .ag-sq')) await tapS('.ag-banner .ag-sq', 400); else if (await has('.ag-later')) await tapS('.ag-later', 400); else break; } };
  const ready = async () => { await page.waitForSelector('.ov-title .btn.primary'); for (let i = 0; i < 40 && (await ev(() => window.__td.S.titleArt.value)) !== 'ready'; i++) await page.waitForTimeout(250); };
  const reload = async () => { await page.reload({ waitUntil: 'load' }); cdp = await ctx.newCDPSession(page); await ready(); };
  let fails = 0;
  const check = (ok, msg) => { console.log(ok ? 'OK  ' : 'FAIL', msg); if (!ok) fails++; };
  const meta = () => ev((k) => JSON.parse(localStorage.getItem(k) || '{}'), META_KEY);
  // the leaderboard's local run list (src/site/shared/runs.ts): one entry per finished run, never two
  const runs = () => ev(() => JSON.parse(localStorage.getItem('age-of-defense.runs.v1') || '[]'));

  await page.goto(URL, { waitUntil: 'load' });
  await ev(() => localStorage.clear()); await reload();
  check(!(await has('.ov-title .btn.big:not(.primary):not(.lab)')), 'fresh start: no Continue');
  await tapS('.ov-title .btn.primary', 800);
  await ev(() => { window.__td.game.gold = 5000; });
  await tapS('.ag-tile-b[aria-label*="Shooter"]', 200); await tile(2, 3); await tile(5, 3); await tile(2, 9);
  if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
  await tapS('.btn.start', 300); await ev(() => { window.__td.S.speed.value = 3; });
  for (let i = 0; i < 80 && (await ev(() => window.__td.game.wave)) < 3; i++) { await page.waitForTimeout(250); await clearModals(); if (await has('.btn.send:not(.poor)')) await tapS('.btn.send', 100); }
  await page.waitForTimeout(600);
  const before = await ev(() => { const g = window.__td.game; return { wave: g.wave, towers: g.towers.length, alive: g.enemies.filter((e) => e.alive).length, snap: !!g.snapshot && !!g.snapshot() }; });
  check(before.snap && before.alive > 0, 'mid-wave: snapshot exists, enemies alive ' + JSON.stringify(before));

  // 1. mid-wave reload
  await reload();
  await shot('01-title-continue');
  const label = await page.locator('.ov-title .btn.primary').innerText();
  check(/CONTINUE/.test(label) && label.includes(String(before.wave)), 'title offers ' + label.replace(/\n/g, ' '));
  await tapS('.ov-title .btn.primary', 800);
  const after = await ev(() => { const g = window.__td.game, S = window.__td.S; return { wave: g.wave, started: g.started, towers: g.towers.length, screen: S.screen.value, notice: S.notice.value }; });
  await shot('02-continued');
  check(after.screen === 'run' && !after.started && after.wave === before.wave - 1 && after.towers === before.towers && !!after.notice, 'continued at the start of the wave ' + JSON.stringify(after));
  await tapS('.btn.start', 500);
  check((await ev(() => window.__td.game.wave)) === before.wave, 'START sends that wave again');

  // 2. reload with a pick sheet open
  await ev(() => { window.__td.S.speed.value = 1; window.__td.game.gold = 1e5; });
  await clearModals();
  if (await has('.ag-pn-head .ag-sq')) await tapS('.ag-pn-head .ag-sq', 300);
  await tile(2, 3, 400);
  await ev(() => { const g = window.__td.game, t = window.__td.view.selected; g.upgrade(t, 0, 5 - t.ageUps); });
  await page.waitForTimeout(300);
  await tapS(await has('.ag-plan-chip') ? '.ag-plan-chip' : '.ag-adv', 600);
  check(await has('.ag-sheet'), 'pick sheet open before reload');
  const w2 = await ev(() => window.__td.game.wave);
  await reload();
  await tapS('.ov-title .btn.primary', 800);
  const s2 = await ev(() => { const g = window.__td.game, S = window.__td.S; return { wave: g.wave, sheet: !!S.sheet.value, age: g.towerAt(2, 3) && g.towerAt(2, 3).age }; });
  check(s2.wave === w2 - 1 && !s2.sheet, 'reload with a pick sheet open: back at the wave start, no sheet ' + JSON.stringify(s2));

  // 3. reload with perks waiting
  await ev(() => { window.__td.game.pendingPerks = 2; window.__td.data.perkIntro = true; });
  await tapS('.btn.start', 400);
  await reload();
  await tapS('.ov-title .btn.primary', 800);
  const p3 = await ev(() => window.__td.game.pendingPerks);
  await shot('03-perks-waiting');
  check(p3 === 2 && (await has('.ag-hbadge.perk:visible')), 'perks waiting come back with the badge: ' + p3);

  // 3b. quitting a continued run before START pays like a loss at its wave, once, and clears the save
  {
    const wq = await ev(() => window.__td.game.wave + 1);
    await ev(() => { window.__td.S.speed.value = 1; });
    await tapS('.btn.start', 400);
    await reload();
    const mq0 = await meta(); const rq0 = (await runs()).length;
    await tapS('.ov-title .btn.primary', 800);  // CONTINUE
    const wr = await ev(() => window.__td.game.wave + 1);
    await tapS('.hud-btns .btn >> nth=1', 500);   // pause
    const q = page.locator('.ov-pause .btn.mid', { hasText: 'QUIT' });
    let b = await q.boundingBox(); await L.tap(cdp, b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(100);
    await L.tap(cdp, b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(400);
    check(await has('.ov-pause'), 'QUIT: a quick double tap does not confirm');
    b = await page.locator('.ov-pause .btn.mid.warn').boundingBox(); await L.tap(cdp, b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(800);
    const mq1 = await meta(); const left = await ev((k) => localStorage.getItem(k), RUN_KEY);
    const label = await page.locator('.ov-title .btn.primary').innerText();
    check(left === null && !/CONTINUE/.test(label) && mq1.runs === mq0.runs + 1 && mq1.shards - mq0.shards === shardsFor(wr) && mq1.best >= wr,
      `quit after continue (wave ${wr}): +${mq1.shards - mq0.shards} shards (want ${shardsFor(wr)}), runs ${mq0.runs}->${mq1.runs}, save cleared ${left === null}, title "${label.replace(/\n/g, ' ')}"`);
    const rq1 = await runs();
    check(rq1.length === rq0 + 1 && rq1[rq1.length - 1].end === 'quit' && rq1[rq1.length - 1].wave === wr, `run list: +${rq1.length - rq0} entry after quit (${JSON.stringify(rq1[rq1.length - 1])})`);
    await reload();
    check(!/CONTINUE/.test(await page.locator('.ov-title .btn.primary').innerText()), 'after reload the title still agrees (no CONTINUE)');
    check((await runs()).length === rq0 + 1, 'run list unchanged by the reload');
    // a new run for the rest of the checks
    await tapS('.ov-title .btn.primary', 800);
    await ev(() => { window.__td.game.gold = 5000; window.__td.game.pendingPerks = 0; });
    await tapS('.ag-tile-b[aria-label*="Shooter"]', 200); await tile(2, 3);
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
    await tapS('.btn.start', 400);
    void wq;
  }
  // 3c. Perks AUTO: a level-up during play opens the sheet at once (pausing the game), the rest follow in a row
  {
    await ev(() => { window.__td.data.autoPerks = true; window.__td.data.perkIntro = true; window.__td.S.speed.value = 1; });
    await clearModals();
    await ev(() => { window.__td.game.pendingPerks = 2; });
    await page.waitForTimeout(400);
    const open1 = await has('.perk-card');
    const t0 = await ev(() => window.__td.game.time); await page.waitForTimeout(400); const t1 = await ev(() => window.__td.game.time);
    await shot('03b-auto-perk');
    await tapS('.perk-card >> nth=0', 500);
    const open2 = await has('.perk-card');
    await tapS('.perk-card >> nth=0', 500);
    check(open1 && t1 === t0 && open2 && !(await has('.perk-card')), `AUTO perks: opened at once ${open1}, game paused ${t1 === t0}, second followed ${open2}`);
    await ev(() => { window.__td.data.autoPerks = false; });
  }
  // 4. abandoning a saved run pays once, like a loss at that wave
  const w4 = await ev(() => window.__td.game.wave + 1);
  const m0 = await meta(); const ra0 = (await runs()).length;
  await reload();
  await tapS('.ov-title .btn.big:not(.primary):not(.lab)', 300);
  await shot('04-new-run-confirm');
  check(!(await ev(() => window.__td.S.screen.value === 'run')), 'New run asks once');
  await tapS('.ov-title .btn.big:not(.primary):not(.lab)', 800);
  const m1 = await meta();
  check(m1.shards - m0.shards === shardsFor(w4) && m1.runs === m0.runs + 1 && m1.best >= w4, `abandon: +${m1.shards - m0.shards} shards (want ${shardsFor(w4)}), runs ${m0.runs}->${m1.runs}, best ${m1.best}`);
  { const ra1 = await runs(); check(ra1.length === ra0 + 1 && ra1[ra1.length - 1].end === 'abandoned', `run list: +${ra1.length - ra0} entry after abandon`); }
  await reload();
  check(!/CONTINUE/.test(await page.locator('.ov-title .btn.primary').innerText()), 'abandoned run is gone');

  // 5. a corrupted save, and a save of another version
  for (const bad of ['{not json', JSON.stringify({ snap: { v: 999, towers: 'x' }, wave: 7 }), JSON.stringify({ snap: { v: 1 }, wave: 7 })]) {
    await ev(([k, v]) => localStorage.setItem(k, v), [RUN_KEY, bad]);
    await reload();
    const t = await page.locator('.ov-title .btn.primary').innerText();
    const left = await ev((k) => localStorage.getItem(k), RUN_KEY);
    check(!/CONTINUE/.test(t) && left === null, 'bad save ' + bad.slice(0, 24) + ' -> ' + t.replace(/\n/g, ' ') + ', cleared ' + (left === null));
  }
  await shot('05-after-bad-save');

  // 6. game over clears the save and pays once
  const rg0 = (await runs()).length;
  await tapS('.ov-title .btn.primary', 800);
  await ev(() => { window.__td.game.gold = 0; });
  await tapS('.btn.start', 300);
  await ev(() => { window.__td.game.lives = 1; window.__td.S.speed.value = 3; });
  for (let i = 0; i < 200 && !(await has('.ov-over')); i++) { await page.waitForTimeout(250); await clearModals(); }
  const m5 = await meta(); const left = await ev((k) => localStorage.getItem(k), RUN_KEY); const r5 = (await runs()).length;
  check((await has('.ov-over')) && left === null, 'game over: save cleared');
  check(r5 === rg0 + 1, `run list: +${r5 - rg0} entry at game over`);
  await reload();
  const m6 = await meta();
  { const r6 = await runs(); check(r6.length === r5 && r6[r6.length - 1].end === 'lost', `run list after game over and reload: ${r6.length} entries (last ${r6[r6.length - 1].end}), no second entry`); }
  check(m6.shards === m5.shards && !/CONTINUE/.test(await page.locator('.ov-title .btn.primary').innerText()), 'no second payout after game over and reload');
  console.log(`resume checks ${JSON.stringify(vp)}: ${fails ? fails + ' failed' : 'all passed'}`, errs.join(' '));
  await browser.close();
  process.exit(fails ? 1 : 0);
})();

// Touch flows through the real game and the sprite renderer (a build made with VITE_QA=1), one step per
// flow, a screenshot of each. See README.md. VP='{"width":320,"height":568}' PFX=se- node flows.e2e.cjs
const L = require('./lib.cjs');
const { chromium } = require('playwright');
const P = process.env.PFX || 'r2-';
const URL = process.env.URL || 'http://127.0.0.1:4173/';
(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000); // a missing element fails its step fast instead of stalling the run
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.on('crash', () => console.log('PAGE CRASHED'));
  browser.on('disconnected', () => console.log('BROWSER DISCONNECTED'));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('.btn.primary');
  const ev = (f, a) => page.evaluate(f, a);
  const has = async (sel) => (await page.locator(sel).count()) > 0;
  const tapS = async (sel, wait = 350) => { await page.locator(sel).first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); const c = await L.center(page, sel); await L.tap(cdp, c.x, c.y); await page.waitForTimeout(wait); };
  const xy = async (c, r) => { const b = await page.locator('#board-canvas').boundingBox(); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + .5) * T, y: b.y + top + (r + .5) * T }; };
  const tile = async (c, r, w = 300) => { const p = await xy(c, r); await L.tap(cdp, p.x, p.y); await page.waitForTimeout(w); };
  const shot = (n) => L.shot(page, P + n);
  const closePanel = async () => { if (await has('.ag-pn-head .ag-sq')) await tapS('.ag-pn-head .ag-sq', 250); };
  const clearModals = async () => {
    for (let i = 0; i < 8; i++) {
      if (await has('.perk-card')) await tapS('.perk-card >> nth=0', 400);
      else if (await has('.ag-banner-go')) await tapS('.ag-banner-go', 400);
      else if (await has('.ag-banner .ag-sq')) await tapS('.ag-banner .ag-sq', 400);
      else break;
    }
  };
  const st = () => ev(() => { const S = window.__td.S, g = window.__td.game; const s = S.sheet.value; return JSON.stringify({ sheet: s && (s.kind + ':' + (s.offer ? s.offer.reason : s.epic)), banner: S.banner.value && S.banner.value.kind, armed: S.armed.value, gold: Math.floor(g.gold), wave: g.wave, world: g.worldAge, towers: g.towers.length, speed: S.speed.value, paused: S.paused.value }); });
  const results = [];
  const step = async (name, f) => { try { await f(); const s = await st(); results.push('OK   ' + name); console.log('OK  ', name, s); } catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]); console.log('FAIL', name, e.message.split('\n')[0]); } };
  const panelH = async () => ev(() => { const el = document.querySelector('.panel-wrap'); const b = el && el.getBoundingClientRect(); const bd = document.querySelector('.ag-pn-body'); return b ? { top: Math.round(b.top), h: Math.round(b.height), body: bd ? [bd.clientHeight, bd.scrollHeight] : null } : null; });
  const panelLog = [];

  await page.waitForTimeout(300);
  await shot('00-title');
  await step('title waits for the first board', async () => {
    for (let i = 0; i < 40 && (await ev(() => window.__td.S.titleArt.value)) !== 'ready'; i++) await page.waitForTimeout(250);
    if ((await ev(() => window.__td.S.titleArt.value)) !== 'ready') throw new Error('board never ready');
  });
  await tapS('.btn.primary', 800);
  await shot('01-run-start');
  await ev(() => { window.__td.game.gold = 5e5; });

  // ---- arming the tray: plain CDP tap, Playwright tap(), mouse click ----
  await step('plain touch tap arms the tray', async () => {
    await tapS('.ag-tile-b[aria-label*="Shooter"]', 250);
    const a = await ev(() => window.__td.S.armed.value); if (a !== 'shooter') throw new Error('armed=' + a);
    await shot('02-armed');
    await tapS('.ag-tile-b[aria-label*="Shooter"]', 250); // tap again: disarms
    const b = await ev(() => window.__td.S.armed.value); if (b !== null) throw new Error('not disarmed: ' + b);
    await page.locator('.ag-tile-b[aria-label*="Bombard"]').tap(); await page.waitForTimeout(250);
    const c = await ev(() => window.__td.S.armed.value); console.log('   locator.tap() ->', c);
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
    await page.mouse.click(...Object.values(await L.center(page, '.ag-tile-b[aria-label*="Snare"]'))); await page.waitForTimeout(250);
    const d = await ev(() => window.__td.S.armed.value); console.log('   mouse click ->', d);
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
  });
  await step('tap-then-tap places a tower', async () => {
    const n0 = await ev(() => window.__td.game.towers.length);
    await tapS('.ag-tile-b[aria-label*="Shooter"]', 250); await tile(2, 3, 300);
    const n1 = await ev(() => window.__td.game.towers.length); if (n1 !== n0 + 1) throw new Error('towers ' + n0 + '->' + n1);
    await shot('03-placed-tap');
  });
  await step('drag from the tray places a tower', async () => {
    const n0 = await ev(() => window.__td.game.towers.length);
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
    const a = await L.center(page, '.ag-tile-b[aria-label*="Shooter"]'); const b = await xy(5, 3);
    await L.touch(cdp, 'touchStart', [a]);
    for (let i = 1; i <= 10; i++) await L.touch(cdp, 'touchMove', [{ x: a.x + (b.x - a.x) * i / 10, y: a.y + (b.y - a.y) * i / 10 }]);
    await page.waitForTimeout(150); await shot('04-drag-ghost');
    await L.touch(cdp, 'touchEnd', []); await page.waitForTimeout(300);
    const n1 = await ev(() => window.__td.game.towers.length); if (n1 !== n0 + 1) throw new Error('towers ' + n0 + '->' + n1);
    await shot('05-placed-drag');
  });
  await step('scenery and lane refuse taps and drags alike', async () => {
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
    const n0 = await ev(() => window.__td.game.towers.length);
    await tapS('.ag-tile-b[aria-label*="Shooter"]', 250);
    await tile(5, 0); await tile(9, 1); await tile(0, 13); await tile(9, 13);
    const lane = await ev(() => { const g = window.__td.game; for (let r = 0; r < 14; r++) for (let c = 0; c < 10; c++) if (!g.canBuild(c, r) && !g.towerAt(c, r) && !(r === 0 && c >= 5) && !(r >= 12 && (c <= 1 || c >= 8))) return [c, r]; return null; });
    await tile(lane[0], lane[1]);
    const a = await L.center(page, '.ag-tile-b[aria-label*="Bombard"]'); const b = await xy(8, 0);
    await L.touch(cdp, 'touchStart', [a]);
    for (let i = 1; i <= 10; i++) await L.touch(cdp, 'touchMove', [{ x: a.x + (b.x - a.x) * i / 10, y: a.y + (b.y - a.y) * i / 10 }]);
    await page.waitForTimeout(150);
    const gh = await ev(() => window.__td.view.ghost);
    await shot('06-scenery-ghost');
    const bl = await xy(lane[0], lane[1]); await L.touch(cdp, 'touchMove', [bl]); await page.waitForTimeout(120);
    const gl = await ev(() => window.__td.view.ghost);
    await shot('06b-lane-ghost');
    await L.touch(cdp, 'touchEnd', []); await page.waitForTimeout(250);
    const n1 = await ev(() => window.__td.game.towers.length);
    console.log('   ghost on scenery', JSON.stringify(gh), 'on lane', JSON.stringify(gl), 'towers', n0, '->', n1);
    if (n1 !== n0) throw new Error('built on scenery or lane');
    if (!gh || gh.ok || !gl || gl.ok) throw new Error('ghost not refused');
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
  });

  // ---- ladder ----
  await step('upgrade five times', async () => {
    await closePanel(); await tile(2, 3);
    for (let i = 0; i < 5; i++) await tapS('.ag-up >> nth=' + (i % 3), 200);
    const n = await ev(() => window.__td.view.selected.ageUps); if (n !== 5) throw new Error('ageUps ' + n);
    panelLog.push(['step', await panelH()]);
    await shot('07-panel-step');
  });
  await step('overtime at 5 of 5: tinted tracks with a surcharge, Advance stays', async () => {
    const ot = await page.locator('.ag-up.overtime').count();
    if (!ot) { console.log('   (no overtime quote in this build)'); return; }
    const tag = await page.locator('.ag-up.overtime .ag-up-ot').first().innerText();
    const hint = await page.locator('.ag-ot-hint').count() ? await page.locator('.ag-ot-hint').innerText() : '';
    const g0 = await ev(() => Math.floor(window.__td.game.gold));
    await tapS('.ag-up.overtime >> nth=0', 400);
    const s1 = await ev(() => ({ ups: window.__td.view.selected.ageUps, gold: Math.floor(window.__td.game.gold) }));
    const tag2 = await page.locator('.ag-up.overtime .ag-up-ot').first().innerText();
    const counter = await page.locator('.ag-age-limit').innerText();
    await shot('07b-overtime');
    console.log(`   overtime: ${ot} tracks, tag ${tag} -> ${tag2}, paid ${g0 - s1.gold}, "${counter.replace(/\n/g, ' | ')}", first-time line "${hint}"`);
    if (ot !== 3 || tag !== 'x2' || s1.ups !== 6 || tag2 !== 'x4' || !/\+1 overtime/.test(counter) || !(await page.locator('.ag-adv').count())) throw new Error('overtime state wrong');
  });
  await step('advance + pick', async () => {
    await tapS('.ag-adv', 600); await shot('08-advance-sheet');
    await tapS('.ag-card:nth-child(1) .ag-card-hit', 300); await tapS('.ag-primary', 700); await shot('09-result');
  });
  await step('change the last pick (from the toast)', async () => {
    await clearModals();
    if (await has('.ag-res-change')) await tapS('.ag-res-change', 600);
    else { await closePanel(); await tile(2, 3); await tapS('.ag-path-row >> nth=0', 300); await tapS('.ag-path-acts .ag-btn >> nth=0', 600); }
    await shot('10-change-sheet');
    const note = await page.locator('.ag-sheet').innerText(); console.log('   note:', (note.match(/The numbers[^\n]*/) || ['(none)'])[0]);
    await tapS('.ag-card:nth-child(2) .ag-card-hit', 300); await tapS('.ag-primary', 700);
    const p = await ev(() => window.__td.game.towers.find((t) => t.age === 1).paths.join(','));
    if (p !== '0,1,0') throw new Error('paths ' + p);
    await shot('11-changed');
  });
  await step('epic perk of the new tech level', async () => {
    if (await has('.perk-card')) { await shot('12-epic'); await tapS('.perk-card >> nth=0', 500); }
    await clearModals();
  });
  await step('defer a pick (Later), then take it', async () => {
    await closePanel(); await tile(5, 3);
    await ev(() => { const g = window.__td.game, t = window.__td.view.selected; g.upgrade(t, 0, 5); });
    await page.waitForTimeout(250);
    await tapS(await has('.ag-plan-chip') ? '.ag-plan-chip' : '.ag-adv', 600);
    await tapS('.ag-later', 600); await clearModals();
    const pend = await ev(() => window.__td.game.towers.find((t) => t.c === 5 && t.r === 3).pendingPicks);
    if (pend !== 1) throw new Error('pending ' + pend);
    if (!(await has('.ag-pn-wait'))) { await closePanel(); await tile(5, 3); }
    await shot('13-banked');
    await tapS('.ag-pn-wait', 600); await tapS('.ag-card:nth-child(1) .ag-card-hit', 300); await tapS('.ag-primary', 700);
    await clearModals();
  });
  await step('dpsKnown false hides the DPS figure', async () => {
    await closePanel(); await tile(5, 3);
    const k = await ev(() => { const g = window.__td.game; const t = g.towerAt(5, 3); return [g.dpsKnown(t), t.paths.join(',')]; });
    const txt = await page.locator('.ag-pn-stats').innerText();
    console.log('   dpsKnown', JSON.stringify(k), 'stats:', txt.replace(/\n/g, ' | '));
    if (k[0] === false && /DPS/.test(txt)) throw new Error('DPS shown although unknown');
    await shot('13b-dps-unknown');
  });

  // ---- family panels ----
  await step('rally: build pick Banner, make champion', async () => {
    await closePanel(); await ev(() => { window.__td.game.techLevel = Math.max(1, window.__td.game.techLevel); });
    await page.waitForTimeout(250);
    await tapS('.ag-tile-b[aria-label*="Rally"]', 250); await tile(3, 4, 700);
    if (await has('.ag-card')) { await tapS('.ag-card:nth-child(2) .ag-card-hit', 300); await tapS('.ag-primary', 700); }
    await clearModals(); await closePanel();
    await tile(3, 4);
    panelLog.push(['rally', await panelH()]);
    { // a real swipe scrolls the panel body
      const bb = await page.locator('.ag-pn-body').boundingBox();
      const y0 = await ev(() => document.querySelector('.ag-pn-body').scrollTop);
      await L.drag(cdp, bb.x + bb.width / 2, bb.y + bb.height - 20, bb.x + bb.width / 2, bb.y + 30, 10); await page.waitForTimeout(300);
      const y1 = await ev(() => document.querySelector('.ag-pn-body').scrollTop);
      console.log('   swipe scrolls the panel body', y0, '->', y1);
      await ev(() => { document.querySelector('.ag-pn-body').scrollTop = 0; });
    }
    await shot('14-rally-panel');
    await tapS('.fam-champ-b', 400); await shot('15-champ-choose');
    await tile(8, 9, 300); await shot('16-champ-refused');
    await tile(2, 3, 300); await shot('17-champ-confirm');
    await tapS('.champ-ok', 600);
    panelLog.push(['rally-champ', await panelH()]);
    await shot('18-rally-with-champion');
    const link = await ev(() => { const g = window.__td.game; const r = g.towers.find((t) => t.type === 'rally'); const c = g.towerAt(2, 3); return [r.link, c.id]; });
    if (link[0] !== link[1]) throw new Error('champion not set ' + link);
    await closePanel(); await tile(2, 3);
    panelLog.push(['champion', await panelH()]);
    await shot('19-champion-panel');
    const txt = await page.locator('.ag-panel').innerText(); if (!/Champion of/.test(txt)) throw new Error('no mark on champion panel');
  });
  await step('treasury: payouts at speed 3', async () => {
    await closePanel();
    await tapS('.ag-tile-b[aria-label*="Treasury"]', 250); await tile(6, 6);
    if (await has('.ag-tray-cancel')) await tapS('.ag-tray-cancel', 200);
    await tile(6, 6);
    await ev(() => { const g = window.__td.game, t = window.__td.view.selected; g.upgrade(t, 0, 5); });
    await page.waitForTimeout(250);
    await tapS(await has('.ag-plan-chip') ? '.ag-plan-chip' : '.ag-adv', 600);
    await tapS('.ag-card:nth-child(2) .ag-card-hit', 300); await tapS('.ag-primary', 700);
    await clearModals(); await closePanel();
    await tapS('.btn.start', 300);
    await tapS('.btn.speed', 200); await tapS('.btn.speed', 200);
    const sp = await ev(() => window.__td.S.speed.value); if (sp !== 3) throw new Error('speed ' + sp);
    await shot('20-speed3');
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(300); await clearModals(); if (await ev(() => { const t = window.__td.game.towerAt(6, 6); return window.__td.game.familyView(t).treasury.total.payouts >= 2; })) break; }
    await ev(() => { window.__td.S.speed.value = 1; window.__td.game.pendingPerks = 0; }); await clearModals(); await page.waitForTimeout(300); await clearModals();
    console.log('   before reopen', await ev(() => JSON.stringify({ t: window.__td.game.towers.map((t) => t.type + '@' + t.c + ',' + t.r), sel: window.__td.view.selected && window.__td.view.selected.type, panel: !!document.querySelector('.panel-wrap') })));
    await closePanel(); await tile(6, 6, 400);
    console.log('   after reopen', await ev(() => JSON.stringify({ t: window.__td.game.towers.map((t) => t.type + '@' + t.c + ',' + t.r), sel: window.__td.view.selected && window.__td.view.selected.type, panel: !!document.querySelector('.panel-wrap') })));
    panelLog.push(['treasury', await panelH()]);
    await shot('21-treasury-panel');
    await closePanel();
  });
  await step('perks badge', async () => {
    await ev(() => { window.__td.S.speed.value = 1; });
    if (!(await has('.ag-hbadge.perk:visible'))) await ev(() => { window.__td.game.pendingPerks += 1; });
    await page.waitForTimeout(300);
    if (await has('.perk-card')) { await shot('22-perk-sheet'); await tapS('.perk-card >> nth=0', 500); }
    else { await shot('22-perk-badge'); await tapS('.ag-hbadge.perk:visible', 500); await shot('22b-perk-sheet'); await tapS('.perk-card >> nth=0', 500); }
    await clearModals();
  });
  await step('pause + reference page', async () => {
    await tapS('.hud-btns .btn >> nth=1', 400); await shot('23-pause');
    await tapS('.btn.abil', 500); await shot('24-reference');
    await tapS('.ag-ref-head .ag-sq', 300); await tapS('.btn.big.primary', 300);
    if (await ev(() => window.__td.S.paused.value)) throw new Error('still paused');
  });
  await step('sell', async () => {
    const g0 = await ev(() => Math.floor(window.__td.game.gold));
    await closePanel(); await tile(5, 3); await tapS('.ag-sell', 400); if (await has('.ag-sell.asking')) { await shot('24b-sell-confirm'); await tapS('.ag-sell', 400); }
    const g1 = await ev(() => Math.floor(window.__td.game.gold)); if (!(g1 > g0)) throw new Error('no refund');
  });
  await step('world age change with its boss', async () => {
    await clearModals();
    await ev(() => { const g = window.__td.game; for (const e of g.enemies) e.hp = 0.001; g.wave = 29; g.lives = 1e5; });
    await page.waitForTimeout(500); await clearModals();
    await tapS('.btn.send', 400);
    await ev(() => { window.__td.S.speed.value = 3; });
    let saw = false;
    for (let i = 0; i < 300; i++) {
      await page.waitForTimeout(200);
      if (!saw && await ev(() => window.__td.game.enemies.some((e) => e.alive && e.ageBoss))) { saw = true; await page.waitForTimeout(1200); await shot('25-boss-wave'); console.log('   boss bar:', await has('.boss-bar') ? (await page.locator('.boss-bar').innerText()).replace(/\n/g, ' ') : 'MISSING'); if (!(await has('.boss-bar'))) throw new Error('no boss bar'); }
      if (saw) await ev(() => { for (const e of window.__td.game.enemies) if (e.alive) { e.hp = 0.001; e.shield = 0; } });
      if (await has('.ag-banner.world')) break;
      while (await has('.perk-card')) await tapS('.perk-card >> nth=0', 400);
    }
    if (!saw) throw new Error('no age boss seen');
    if (!(await has('.ag-banner.world'))) throw new Error('no world banner');
    await shot('26-world-banner');
    await tapS('.ag-banner-go', 400);
    await page.waitForTimeout(2500); await shot('27-bronze-board');
  });
  await step('game over', async () => {
    await clearModals();
    await ev(() => { const g = window.__td.game; for (const t of [...g.towers]) g.sell(t); g.lives = 1; });
    await ev(() => { window.__td.S.speed.value = 3; });
    if (await has('.btn.send')) await tapS('.btn.send', 300);
    let sawLoss = '';
    await ev(() => { window.__td.game.lives = 40; });
    for (let i = 0; i < 400 && !(await has('.ov-over')); i++) {
      await page.waitForTimeout(150); await clearModals();
      if (!sawLoss && await has('.gate-loss')) { sawLoss = (await page.locator('.gate-loss').innerText()) + ' | HUD ' + (await has('.life-loss') ? await page.locator('.life-loss').innerText() : '-'); await shot('27b-leak'); }
    }
    if (!sawLoss) throw new Error('lives lost were not shown');
    if (!(await has('.ov-over'))) throw new Error('no game over');
    console.log('   leak shown:', sawLoss);
    await shot('28-game-over');
  });
  await step('shop: Heirloom and compounding upgrades', async () => {
    await ev(() => { const d = window.__td.data; d.shards = 20000; d.meta = { dmg: 3, gold: 2 }; window.__td.S.saveData.value = { ...d, meta: { ...d.meta } }; });
    await tapS('.btn.big.lab', 500);
    await shot('29-shop');
    const row = page.locator('.lab-row', { hasText: 'Heirloom' });
    await row.scrollIntoViewIfNeeded();
    const b = await row.locator('.btn.buy').boundingBox(); await L.tap(cdp, b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(400);
    const lv = await ev(() => window.__td.data.meta.heirloom); if (lv !== 1) throw new Error('heirloom ' + lv);
    const saved = await ev(() => JSON.parse(localStorage.getItem('age-of-defense.save.v1')).meta.heirloom); if (saved !== 1) throw new Error('not saved');
    await shot('30-shop-heirloom');
    console.log('   shop rows:', (await page.locator('.lab-row').allInnerTexts()).map((s) => s.replace(/\n/g, ' | ')).join('\n      '));
  });
  console.log('panel sizes', JSON.stringify(panelLog), 'viewport', JSON.stringify(vp));
  console.log(results.join('\n'));
  console.log(logs.join('\n'));
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})();

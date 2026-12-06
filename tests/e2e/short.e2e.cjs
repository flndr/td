// The MACHINE game on a SHORT screen, played by touch: the page viewer inside a phone browser gives the game
// about 390 x 590 CSS px (browser bars above and below), not a phone screen. One short run, and on every screen:
// nothing a player needs is cut off, covered or under 44 px, every overlay fits or scrolls inside itself BY
// TOUCH with its primary action in sight, the open panel leaves its machine in view.
//   VITE_MACHINES=1 VITE_QA=1 bunx vite build --outDir /tmp/td-qa   (see README.md)
//   URL=http://127.0.0.1:4173/ VP='{"width":390,"height":590}' node short.e2e.cjs      (also 375x550, 360x520)
//   BOXED=1: the window stays a tall phone and only the app's ROOT is boxed to VP, 127 px down the page: what a
//   `vh`, a `dvh` or a height media query would get wrong (the layout must follow the root's measured size).
// Exit code 1 on any failed step.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const DIR = process.env.SHOTS || path.join(require('os').tmpdir(), 'td-e2e-shots');
fs.mkdirSync(DIR, { recursive: true });
const P = process.env.PFX || 'short-';
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const BOXED = !!process.env.BOXED;

// In the page: everything pressable inside `scope` (default: whatever is live on top) that is cut off with no
// scroller to bring it in, covered by something else, or has a hit area under 44 px.
function audit(scope) {
  const app = document.getElementById('app').getBoundingClientRect();
  const out = [];
  const name = (el) => `${el.tagName.toLowerCase()}.${String(el.className.baseVal ?? el.className).split(/\s+/).slice(0, 2).join('.')} "${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  const shown = (el) => { for (let p = el; p && p.nodeType === 1; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
  for (const el of (scope ? document.querySelector(scope) : document.body).querySelectorAll('button, a[href], input')) {
    if (el.disabled || !shown(el) || getComputedStyle(el).pointerEvents === 'none') continue;
    const b = el.getBoundingClientRect();
    if (b.width < 1 || b.height < 1) continue;
    let l = Math.max(b.left, app.left), t = Math.max(b.top, app.top), r = Math.min(b.right, app.right), bt = Math.min(b.bottom, app.bottom), scroll = false;
    for (let p = el.parentElement; p; p = p.parentElement) {
      const c = getComputedStyle(p);
      if (c.overflowY === 'visible' && c.overflowX === 'visible') continue;
      const pb = p.getBoundingClientRect();
      if ((c.overflowY === 'auto' || c.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 1) scroll = true;
      if (c.overflowY !== 'visible') { t = Math.max(t, pb.top); bt = Math.min(bt, pb.bottom); }
      if (c.overflowX !== 'visible') { l = Math.max(l, pb.left); r = Math.min(r, pb.right); }
    }
    const vw = Math.max(0, r - l), vh = Math.max(0, bt - t), whole = vw >= b.width - 1 && vh >= b.height - 1;
    const mine = (n) => !!n && (el === n || el.contains(n));
    if (!scope && (vw < 1 || vh < 1 || !mine(document.elementFromPoint(l + vw / 2, t + vh / 2)))) continue; // not live
    if (!whole && !scroll) { out.push(`CUT OFF ${name(el)} ${Math.round(b.width)}x${Math.round(b.height)}, ${Math.round(vw)}x${Math.round(vh)} in view`); continue; }
    if (!whole) continue; // scrolled partly out of a scroller: reachable
    const cx = l + vw / 2, cy = t + vh / 2;
    if (!mine(document.elementFromPoint(cx, cy))) { out.push(`COVERED ${name(el)}`); continue; }
    const reach = (dx, dy) => { let n = 0; for (let k = 1; k <= 26; k++) { if (mine(document.elementFromPoint(cx + dx * k, cy + dy * k))) n = k; else break; } return n; };
    const w = Math.max(b.width, reach(-1, 0) + reach(1, 0) + 1), h = Math.max(b.height, reach(0, -1) + reach(0, 1) + 1);
    if (w < 43.5 || h < 43.5) out.push(`SMALL ${name(el)} ${Math.round(w)}x${Math.round(h)}`);
  }
  return out;
}

(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 590 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: BOXED ? { width: vp.width, height: vp.height + 254 } : vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL, { waitUntil: 'load' });
  if (BOXED) await page.addStyleTag({ content: `#app { inset: auto !important; left: 0 !important; top: 127px !important; width: ${vp.width}px !important; height: ${vp.height}px !important; }` });
  await page.waitForSelector('.btn.primary');

  const H = vp.height, TOP = BOXED ? 127 : 0; // the root's height and where it starts on the page
  const ev = (f, a) => page.evaluate(f, a);
  const wait = (ms) => page.waitForTimeout(ms);
  const has = async (sel) => (await page.locator(sel).locator('visible=true').count()) > 0;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i, radiusX: 4, radiusY: 4, force: 1 })) });
  const tap = async (x, y) => { await touch('touchStart', [{ x, y }]); await touch('touchEnd', []); };
  const box = async (sel) => { const b = await page.locator(sel).locator('visible=true').first().boundingBox(); if (!b) throw new Error('no box for ' + sel); return b; };
  // taps the control where it is now, never scrolling it into view first: what a thumb can reach
  const tapS = async (sel, w = 400) => { const b = await box(sel); await tap(b.x + b.width / 2, b.y + b.height / 2); await wait(w); };
  const swipeUp = async (sel) => { const b = await box(sel); const t = Math.max(b.y, TOP), bt = Math.min(b.y + b.height, TOP + H), x = b.x + b.width / 2; await touch('touchStart', [{ x, y: t + (bt - t) * 0.75 }]); for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x, y: t + (bt - t) * (0.75 - 0.055 * i) }]); await wait(16); } await touch('touchEnd', []); await wait(350); };
  const xy = async (c, r) => { const b = await box('#board-canvas'); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + 0.5) * T, y: b.y + top + (r + 0.5) * T, T }; };
  const tile = async (c, r, w = 450) => { const p = await xy(c, r); await tap(p.x, p.y); await wait(w); };
  const shot = (n) => page.screenshot({ path: path.join(DIR, P + n + '.png') });
  const st = () => ev(() => { const { game: g, S, M } = window.__td; return { ms: g.machines.map((m) => ({ id: m.id, c: m.c, r: m.r, lv: m.level, left: m.pointsLeft, nodes: m.nodes.length, items: (m.items || []).filter(Boolean).length })), sel: M.sel.value ? M.sel.value.id : 0, sheet: M.sheet.value ? M.sheet.value.kind : null, page: M.page.value ? M.page.value.tab : null, fit: !!M.fit.value, over: !!S.over.value, screen: S.screen.value, wave: g.wave, started: g.started, picks: g.pendingPerks + g.pendingEpic }; });
  const assert = (c, m) => { if (!c) throw new Error(m); };
  const clean = async (label, scope) => { const bad = await ev(audit, scope); assert(bad.length === 0, `${label}: ${bad.join('; ')}`); };
  /** `sel` lies whole inside the root, as it stands. */
  const inRoot = async (sel) => { const b = await box(sel); return b.y >= TOP - 1 && b.y + b.height <= TOP + H + 1; };
  const scrolls = async (sel) => { const y0 = await ev((s) => document.querySelector(s).scrollTop, sel); await swipeUp(sel); return (await ev((s) => document.querySelector(s).scrollTop, sel)) > y0; };
  const results = [];
  const step = async (name, f) => {
    try { await f(); results.push('OK   ' + name); console.log('OK  ', name); }
    catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]); console.log('FAIL', name, e.message.split('\n')[0]); await shot('FAIL-' + name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)).catch(() => {}); }
  };
  const clearModals = async () => { for (let i = 0; i < 6; i++) { const s = await st(); if (s.sheet === 'items') { await wait(800); await tapS('.perk-later', 450); } else if (s.sheet === 'picked') await tapS('.picked-btns .perk-later', 450); else break; } };
  const ff = (seconds) => ev((seconds) => { const { game: g, M } = window.__td; let n = Math.round(seconds * 60); while (n-- > 0 && !g.over && !M.sheet.value && !M.ageBanner.value) g.step(1 / 60); }, seconds);
  let C = [4, 10];

  await step('the layout follows the root: its measured size, its classes', async () => {
    for (let i = 0; i < 60 && (await ev(() => window.__td.S.titleArt.value)) !== 'ready'; i++) await wait(250);
    const r = await ev(() => { const a = document.getElementById('app'); const c = getComputedStyle(a); return { h: a.clientHeight, v: c.getPropertyValue('--app-h').trim(), cls: a.className }; });
    assert(r.h === H && r.v === H + 'px', 'root ' + JSON.stringify(r));
    assert(/\bhs\b/.test(r.cls) === (H <= 700) && /\bhv\b/.test(r.cls) === (H <= 620), 'classes: ' + r.cls);
  });
  await step('title: fits, with a run to continue and NEW RUN armed', async () => {
    await ev(() => { window.__td.S.resume.value = { wave: 37 }; }); await wait(300);
    await tapS('.ttl-btns .btn.big >> nth=1', 400);
    await shot('01-title');
    await clean('title', '.ov-title');
    await ev(() => { window.__td.S.resume.value = null; }); await wait(2800);
    await tapS('.ov-title .btn.primary', 1200);
    assert((await st()).screen === 'run', 'not running');
    await ev(() => { window.__td.game.gold = 60000; }); await wait(200);
  });
  await step('HUD, tray and board: all in the root, tiles big enough to place on', async () => {
    await shot('02-board');
    await clean('hud and tray');
    const T = (await box('#board-canvas')).width / 10;
    assert(T >= (H <= 620 ? 22 : 24), 'tiles are ' + T + ' px');
    assert(await inRoot('.dock'), 'the dock leaves the root');
    C = await ev(() => { const g = window.__td.game; for (let r = 11; r >= 8; r--) for (let c = 2; c < 8; c++) if (g.canBuild(c, r)) return [c, r]; return [4, 10]; });
    await tapS('.mtr-tile', 350);
    await clean('tray armed');
    await tile(C[0], C[1]);
    assert((await st()).ms.length === 1, 'not placed');
    await tapS('.mtr-cancel', 300);
  });
  await step('panel: at most 60% of a very short root, the machine in view, LEVEL UP, the next node and TREE at once', async () => {
    await tile(C[0], C[1], 700);
    assert((await st()).sel, 'not selected');
    for (let i = 0; i < 4; i++) await tapS('.mp-lvb', 300);
    await wait(400);
    await shot('03-panel');
    const p = await box('.panel-wrap'); const m = await xy(C[0], C[1]); const hud = await box('.hud');
    if (H <= 620) assert(p.height <= H * 0.6 + 1, 'panel is ' + Math.round(p.height) + ' px of ' + H);
    assert(m.y - m.T / 2 >= hud.y + hud.height - 1 && m.y + m.T / 2 <= p.y + 1, `machine ${Math.round(m.y - m.T / 2)}..${Math.round(m.y + m.T / 2)} is not between the HUD and the panel (${Math.round(p.y)})`);
    for (const s of ['.mp-lvb', '.mp-acts .mp-act.tree', '.mp-head .ag-sq:last-child', '.mp-slots']) assert(await inRoot(s), s + ' is outside the root');
    if (await has('.mp-next')) assert(await inRoot('.mp-next'), 'the next node is outside the root');
    await clean('panel', '.panel-wrap');
  });
  await step('tree: a node window leaves its node in view and keeps BUY in sight; the node is bought', async () => {
    await tapS('.mp-act.tree', 900);
    assert((await st()).page === 'tree', 'no tree page');
    const find = () => ev(() => { const el = document.querySelector('.mt-root .mt-tr .mt-nd.is-buy'); if (!el) return null; el.scrollIntoView({ block: 'center' }); return el.getAttribute('data-id'); });
    let id = await find();
    if (!id && await has('.mt-follow .mt-sq')) await tapS('.mt-follow .mt-sq', 500);
    for (let i = 0; i < 3 && !id; i++) { await tapS('.mt-lv-buy', 350); id = await find(); }
    assert(id, 'no node can be bought');
    await wait(300);
    await tapS(`.mt-root .mt-tr [data-id="${id}"]`, 800);
    await shot('04-node-window');
    const w = await box('.mt-sheet.is-win'); const nd = await box(`.mt-root .mt-tr [data-id="${id}"]`); const buy = await box('.mt-sheet.is-win .mt-big-buy');
    assert(nd.y + nd.height <= w.y + 4, `the node (${Math.round(nd.y)}..${Math.round(nd.y + nd.height)}) is under its window (${Math.round(w.y)})`);
    assert(buy.y >= w.y && buy.y + buy.height <= TOP + H + 1, 'BUY is not in sight');
    const n0 = (await st()).ms[0].nodes;
    await tapS('.mt-sheet.is-win .mt-big-buy', 700);
    assert((await st()).ms[0].nodes > n0, 'not bought');
    if (await has('.mt-root .mt-dt-x')) await tapS('.mt-root .mt-dt-x', 400);
    await tapS('.mt-root .mt-hd-x', 500);
    assert(!(await st()).page, 'page still open');
    await tapS('.mp-head .ag-sq:last-child', 300);
  });
  await step('pause card: fits or scrolls by touch, RESUME in sight', async () => {
    await clearModals();
    await tapS('.hud-btns .btn.sq >> nth=1', 600);
    await shot('05-pause');
    await clean('pause', '.ov-pause');
    assert(await inRoot('.ov-pause .btn.primary'), 'RESUME is outside the root');
    await tapS('.ov-pause .btn.primary', 500);
  });
  await step('item pick, then fit it to the machine: every bar and card in the root', async () => {
    await clearModals();
    if (!(await st()).started) await tapS('.btn.start', 600);
    for (let i = 0; i < 200; i++) { const s = await st(); if (s.picks > 0 || s.sheet === 'items') break; await ff(2); await wait(50); }
    await wait(900);
    if ((await st()).sheet !== 'items') await tapS('.ag-hbadge.perk', 500);
    assert((await st()).sheet === 'items', 'no item sheet');
    await wait(900);
    await shot('06-item-pick');
    await clean('item pick', '.ov-perk');
    assert(await inRoot('.ov-perk .perk-later'), 'LATER is outside the root');
    await tapS('.item-card >> nth=0', 700);
    await clean('item picked', '.ov-perk');
    // the last pick of the queue asks "fit it now or keep it"; while more wait, the next cards are up and the item
    // just taken is fitted from the line above them
    if (await has('.pick-last-fit')) { await wait(700); await tapS('.pick-last-fit', 700); } else await tapS('.picked-btns .btn.primary', 700);
    assert((await st()).fit, 'not in fit mode');
    // the bar has not covered the board: the machine can be tapped
    await tile(C[0], C[1], 700);
    await shot('07-fit');
    await clean('fit bar', '.fit-bar');
    const bar = await box('.fit-bar'); const m = await xy(C[0], C[1]);
    assert(m.y + m.T / 2 <= bar.y + 1, 'the chosen machine is under the bar');
    await tapS('.fit-bar .champ-ok', 700);
    assert((await st()).ms[0].items === 1, 'not fitted');
  });
  await step('result card with every mastery: scrolls by touch, AGAIN stays in sight and starts a run', async () => {
    await clearModals();
    await ev(() => { const { game: g } = window.__td; for (const m of [...g.machines]) g.sellMachine(m); });
    for (let i = 0; i < 300 && !(await st()).over; i++) {
      const s = await st();
      if (s.sheet === 'items') { await wait(800); await tapS('.perk-later', 400); continue; }
      if (s.sheet) { await ev(() => { window.__td.M.sheet.value = null; }); continue; }
      await ev(() => { const { game: g, M } = window.__td; M.ageBanner.value = null; let n = 1800; while (n-- > 0 && !g.over && !M.sheet.value) g.step(1 / 60); if (!g.over && g.canCall !== false) g.callWave(); });
      await wait(80);
    }
    await wait(900);
    assert((await st()).over, 'no result card');
    await ev(() => { const { S, M } = window.__td; S.shares.value = ['shooter', 'bombard', 'storm', 'snare', 'plague', 'rally', 'marksman', 'treasury'].map((type, i) => ({ type, share: 0.3 - i * 0.03, kills: 1900 - i * 100, built: 8 - i })); M.over.value = { built: 14, onBoard: 9, topLevel: 43, lanes: ['shooter', 'bombard', 'storm', 'snare'] }; });
    await wait(400);
    await shot('08-result');
    await clean('result card', '.ov-over');
    const card = await ev(() => { const m = document.querySelector('.ov-over .menu'); return [m.clientHeight, m.scrollHeight]; });
    if (card[1] > card[0] + 1) assert(await scrolls('.ov-over .menu'), 'the card is taller than the root and does not scroll by touch');
    assert(await inRoot('.ov-over .over-actions .btn.primary'), 'AGAIN is outside the root');
    await tapS('.ov-over .over-actions .btn.primary', 1200);
    const s = await st();
    assert(!s.over && s.screen === 'run', 'AGAIN did not start a run');
  });
  await step('no console errors', async () => { assert(logs.length === 0, logs.join(' | ')); });

  console.log('\n' + results.join('\n'));
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error('CRASHED', e); process.exit(1); });

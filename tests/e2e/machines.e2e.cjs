// The machine game, played by touch from the title to the result card (a build made with VITE_QA=1; machine
// mode is on by default there). One step per flow, a screenshot of each; exit code 1 on any failed step.
//   URL=http://127.0.0.1:4173/ VP='{"width":375,"height":667}' PFX=m375- SHOTS=/tmp/shots node machines.e2e.cjs
// What it plays: the tray (arm, tap to place, stays armed, drag to place, the rising price), an empty machine
// and its first mastery, the panel (level up x1 / x5 / Max, the next node of a followed build, targeting),
// following a preset, saving a build and making it the default, copy and follow, the tree page (buy by hand,
// refund with its pause), the character page, the double tap, the chip for unspent points, Level all, the item
// pick, fitting in the fight, the stash, taking an item off, move, a reload in the middle of a wave and
// Continue (nothing bought is lost), the first age change with its banner, selling with confirm, losing, the
// result card and the run record.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const DIR = process.env.SHOTS || path.join(require('os').tmpdir(), 'td-e2e-shots');
fs.mkdirSync(DIR, { recursive: true });
const P = process.env.PFX || 'm-';
const URL = process.env.URL || 'http://127.0.0.1:4173/';
const QUICK = !!process.env.QUICK; // skip the long march to the age change

(async () => {
  const vp = process.env.VP ? JSON.parse(process.env.VP) : { width: 390, height: 844 };
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const outside = [];
  const origin = URL.replace(/^(https?:\/\/[^/]+).*$/, '$1');
  await ctx.route('**/*', (r) => { const u = r.request().url(); if (!u.startsWith(origin) && !/^(data|blob):/.test(u)) { outside.push(u); return r.abort(); } return r.continue(); });
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('.btn.primary');

  const ev = (f, a) => page.evaluate(f, a);
  const wait = (ms) => page.waitForTimeout(ms);
  const has = async (sel) => (await page.locator(sel).count()) > 0;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i, radiusX: 4, radiusY: 4, force: 1 })) });
  const tap = async (x, y) => { await touch('touchStart', [{ x, y }]); await touch('touchEnd', []); };
  // (the first VISIBLE match: short screens keep a second, hidden copy of a few controls, e.g. the tray's CANCEL)
  const center = async (sel) => { const b = await page.locator(sel).locator('visible=true').first().boundingBox(); if (!b) throw new Error('no box for ' + sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tapS = async (sel, w = 380) => { await page.locator(sel).locator('visible=true').first().scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {}); const c = await center(sel); await tap(c.x, c.y); await wait(w); };
  const xy = async (c, r) => { const b = await page.locator('#board-canvas').boundingBox(); const top = await ev(() => window.__td.renderer.top || 0); const T = b.width / 10; return { x: b.x + (c + 0.5) * T, y: b.y + top + (r + 0.5) * T }; };
  const tile = async (c, r, w = 380) => { const p = await xy(c, r); await tap(p.x, p.y); await wait(w); };
  const shot = async (n) => { const f = path.join(DIR, P + n + '.png'); await page.screenshot({ path: f }); return f; };
  const st = () => ev(() => {
    const { game: g, S, M } = window.__td;
    return {
      wave: g.wave, gold: Math.floor(g.gold), over: g.over, started: g.started, world: g.worldAge, picks: g.pendingPerks + g.pendingEpic, stash: (g.stash || []).length,
      ms: g.machines.map((m) => ({ id: m.id, c: m.c, r: m.r, lv: m.level, left: m.pointsLeft, nodes: m.nodes.length, mods: m.modules.map((t) => t.type + ':' + (t.grade ?? 0) + ':' + t.mode), items: (m.items || []).filter(Boolean).length })),
      armed: M.armed.value, sel: M.sel.value ? M.sel.value.id : 0, sheet: M.sheet.value ? M.sheet.value.kind : null, page: M.page.value ? M.page.value.tab : null,
      fit: !!M.fit.value, banner: !!M.ageBanner.value, overUi: !!S.over.value, paused: S.paused.value, flash: M.flash.value ? M.flash.value.text : '', notice: S.notice.value || '',
    };
  });
  const sig = () => ev(() => JSON.stringify(window.__td.game.machines.map((m) => [m.id, m.c, m.r, m.level, [...m.nodes], [...(m.items || [])], m.mode, m.modules.map((t) => [t.type, t.grade, t.mode, [...t.paths]])])));
  const machineAt = (c, r) => ev(([c, r]) => { const m = window.__td.game.machineAt(c, r); return m ? { id: m.id, lv: m.level, left: m.pointsLeft, nodes: [...m.nodes], mods: m.modules.map((t) => t.type) } : null; }, [c, r]);
  const closePanel = async () => { if (await has('.mp-head .ag-sq')) await tapS('.mp-head .ag-sq:last-child', 300); };
  const assert = (c, m) => { if (!c) throw new Error(m); };
  // sizes of everything a thumb has to hit: at least 44 px in both directions, or 44 px high for wide controls
  const small = async (sels) => ev((sels) => {
    const out = [];
    for (const s of sels) for (const el of document.querySelectorAll(s)) { const b = el.getBoundingClientRect(); if (b.width > 0 && (b.height < 43.5 || b.width < 43.5)) out.push(`${s} ${Math.round(b.width)}x${Math.round(b.height)}`); }
    return out;
  }, sels);
  // sheets and banners that open by themselves while the wave runs: an item pick is kept for later, a banner closed
  const clearModals = async () => {
    for (let i = 0; i < 6; i++) {
      if (await has('.perk-later')) { await wait(750); await tapS('.perk-later', 420); }
      else if (await has('.ag-banner-go')) await tapS('.ag-banner-go >> nth=-1', 420);
      else break;
    }
  };
  const results = [];
  const step = async (name, f) => {
    try { await f(); results.push('OK   ' + name); console.log('OK  ', name); }
    catch (e) { results.push('FAIL ' + name + ': ' + e.message.split('\n')[0]); console.log('FAIL', name, e.message.split('\n')[0], JSON.stringify(await st().catch(() => ({})))); await shot('FAIL-' + name.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)).catch(() => {}); }
  };
  // fast-forward through the handle: the shell keeps drawing, the simulation steps `seconds` of game time
  const ff = (seconds, stopWave) => ev(({ seconds, stopWave }) => { const { game: g, M, S } = window.__td; let n = Math.round(seconds * 60); while (n-- > 0 && !g.over && !(stopWave && g.wave >= stopWave) && !M.sheet.value && !M.ageBanner.value && !S.sheet.value) g.step(1 / 60); return g.wave; }, { seconds, stopWave });

  const A = [2, 3], B = [5, 4], C = [3, 6], D = [7, 6];

  // ---------------------------------------------------------------- title and tray
  await step('the title is the machine game and waits for the Industrial board', async () => {
    for (let i = 0; i < 60 && (await ev(() => window.__td.S.titleArt.value)) !== 'ready'; i++) await wait(250);
    assert(await ev(() => window.__td.M.on.value), 'machine mode is off');
    const tag = await page.locator('.ov-title .tag').innerText();
    assert(/machine/i.test(tag), 'title tag: ' + tag);
    await shot('00-title');
    await tapS('.btn.primary', 900);
    const s = await st();
    assert(s.world === 3 && s.ms.length === 0, 'run did not start in the Industrial Age: ' + JSON.stringify(s));
    await ev(() => { window.__td.game.gold = 60000; });
    await wait(200);
  });
  await step('the tray offers one Machine with its price; a tap arms it and says the price rises', async () => {
    const q0 = await ev(() => window.__td.game.machineQuote());
    await shot('01-tray');
    await tapS('.mtr-tile', 300);
    assert((await st()).armed, 'not armed');
    const info = await page.locator('.mtr-info').innerText();
    assert(/dearer/.test(info) && info.includes(String(q0.cost)), 'info line: ' + info);
    await shot('02-tray-armed');
    await tile(A[0], A[1]);
    let s = await st();
    assert(s.ms.length === 1 && s.armed, 'first machine not placed or tray disarmed: ' + JSON.stringify(s));
    assert(s.ms[0].mods.length === 1, 'the default build did not install its first node');
    const q1 = await ev(() => window.__td.game.machineQuote());
    assert(q1.cost > q0.cost, 'price did not rise');
    await tile(B[0], B[1]);
    s = await st();
    assert(s.ms.length === 2 && s.armed, 'second machine not placed (stays armed)');
    await shot('03-placed-two');
    await tapS('.mtr-cancel', 250);
    assert(!(await st()).armed, 'cancel did not disarm');
  });
  await step('refusals: the road, scenery and a taken tile say why', async () => {
    await tapS('.mtr-tile', 300);
    const road = await ev(() => { const g = window.__td.game; for (let r = 2; r < 12; r++) for (let c = 0; c < 10; c++) if (!g.canBuild(c, r) && !g.machineAt(c, r)) return [c, r]; return null; });
    await tile(road[0], road[1]);
    const txt = await page.locator('.mtr-info').innerText();
    assert(/road|Scenery/i.test(txt), 'no refusal text: ' + txt);
    assert((await st()).ms.length === 2, 'built on the road');
    await tapS('.mtr-cancel', 250).catch(() => {});
    if ((await st()).armed) await tapS('.mtr-tile', 250);
  });
  await step('new machines can be placed empty; an empty machine opens its panel with the eight masteries', async () => {
    await tapS('.mtr-build', 500);
    assert((await st()).sheet === 'builds', 'the default-build sheet did not open');
    await shot('04-default-build');
    await tapS('.ms-wide', 450); // "Place machines empty"
    assert((await page.locator('.mtr-build-n').innerText()).trim() === 'Empty', 'default is not Empty');
    // drag from the tray onto the board
    const a = await center('.mtr-tile'); const b = await xy(C[0], C[1]);
    await touch('touchStart', [a]);
    for (let i = 1; i <= 10; i++) await touch('touchMove', [{ x: a.x + (b.x - a.x) * i / 10, y: a.y + (b.y - a.y) * i / 10 }]);
    await wait(150); await shot('05-drag-ghost');
    await touch('touchEnd', []); await wait(500);
    const s = await st();
    assert(s.ms.length === 3, 'drag did not place: ' + JSON.stringify(s));
    assert(s.ms[2].mods.length === 0 && s.sel === s.ms[2].id, 'the empty machine is not selected');
    assert(await has('.mp-inst-b'), 'no install buttons');
    await shot('06-empty-machine');
    const tiny = await small(['.mp-inst-b', '.mp-act', '.mp-lvb', '.mp-mul', '.mp-slots', '.mp-head .ag-sq']);
    assert(tiny.length === 0, 'small targets: ' + tiny.join(', '));
    await tapS('.mp-inst-b[aria-label^="Install Mortar"]', 450);
    const m = await machineAt(C[0], C[1]);
    assert(m.mods[0] === 'bombard' && m.left === 0, 'Mortar not installed: ' + JSON.stringify(m));
    await shot('07-installed-mortar');
    await closePanel();
  });

  // ---------------------------------------------------------------- the panel
  await step('panel: level up x1, then x5; a followed build buys its next nodes with the points', async () => {
    await tile(A[0], A[1], 600);
    const s0 = await st();
    assert(s0.sel === s0.ms[0].id, 'machine A not selected');
    const before = await machineAt(A[0], A[1]);
    await shot('08-panel');
    await tapS('.mp-lvb', 350);
    await tapS('.mp-lvb', 350);
    let m = await machineAt(A[0], A[1]);
    assert(m.lv === before.lv + 2, 'two taps, level ' + before.lv + ' -> ' + m.lv);
    assert(m.nodes.length > before.nodes.length && m.left <= 1, 'the build did not spend the points: ' + JSON.stringify(m));
    await tapS('.mp-mul', 250);
    assert(/x5/.test(await page.locator('.mp-mul').innerText()), 'buy amount is not x5');
    await tapS('.mp-lvb', 400);
    m = await machineAt(A[0], A[1]);
    assert(m.lv === before.lv + 7, 'x5 gave level ' + m.lv);
    await shot('09-panel-followed');
    const tiny = await small(['.mp-lvb', '.mp-mul', '.mp-next:not(.done)', '.mp-mode:not(.note)', '.mp-act', '.mp-slots', '.mp-head .ag-sq', '.mtr-tile', '.mtr-build', '.mtr-all']);
    assert(tiny.length === 0, 'small targets: ' + tiny.join(', '));
    await tapS('.mp-mul', 200); await tapS('.mp-mul', 200); await tapS('.mp-mul', 200); // back to x1
  });
  await step('panel: targeting per weapon cycles; the modules say what they do', async () => {
    const m0 = (await st()).ms[0];
    assert(await has('.mp-mode:not(.note)'), 'no targeting chip');
    await tapS('.mp-mode:not(.note)', 350);
    const m1 = (await st()).ms[0];
    assert(m0.mods[0] !== m1.mods[0], 'mode did not change: ' + m0.mods[0]);
    const line = await page.locator('.mp-mod-l').first().innerText();
    assert(/\/s|Pays|Boosts/.test(line), 'module line: ' + line);
    await closePanel();
  });
  await step('follow a preset from the panel: the machine buys along it at once', async () => {
    await tile(B[0], B[1], 600);
    for (let i = 0; i < 4; i++) await tapS('.mp-lvb', 300);
    await tapS('.mp-act >> nth=2', 550);
    assert((await st()).sheet === 'builds', 'builds sheet did not open');
    await shot('10-builds');
    const names = await page.locator('.ms-build-n').allInnerTexts();
    assert(names.length >= 2, 'presets: ' + names.join(','));
    // a preset other than the one it follows
    const idx = await ev(() => { const rows = window.__td.M.sheet.value.rows; return rows.findIndex((r) => r.kind === 'preset' && !r.following); });
    const before = await machineAt(B[0], B[1]);
    await tapS(`.ms-build-main >> nth=${idx}`, 550);
    const s = await st();
    assert(!s.sheet, 'sheet still open');
    assert(/Follows/.test(s.flash), 'no result line: ' + s.flash);
    const follow = await page.locator('.mp-act >> nth=2').innerText();
    assert(follow.includes(names[idx].slice(0, 5)), 'panel does not name the build: ' + follow + ' / ' + names[idx]);
    const after = await machineAt(B[0], B[1]);
    console.log('   follows', names[idx], 'nodes', before.nodes.length, '->', after.nodes.length);
    await shot('11-following');
    if (await has('.mp-next.buy')) { const n0 = after.nodes.length; await tapS('.mp-next.buy', 400); assert((await machineAt(B[0], B[1])).nodes.length > n0, 'NEXT did not buy'); }
    await closePanel();
  });

  // ---------------------------------------------------------------- the tree and the character page
  // the hosted machine screen (src/mastery/embed.tsx): its nodes carry data-id, its windows .mt-big-* buttons
  const rootBox = async (sel) => ev((sel) => { const el = document.querySelector('.mt-root ' + sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height }; }, sel);
  const tapRoot = async (sel, w = 550) => { const b = await rootBox(sel); if (!b) throw new Error('not in the machine screen: ' + sel); await tap(b.x, b.y); await wait(w); };
  const tapNode = async (id, w = 650) => {
    await ev((id) => { const el = document.querySelector(`.mt-root .mt-tr [data-id="${id}"]`); if (el) el.scrollIntoView({ block: 'center' }); }, id);
    await wait(250);
    await tapRoot(`.mt-tr [data-id="${id}"]`, w);
  };
  const tabOf = async (name) => { const i = await ev((name) => [...document.querySelectorAll('.mt-root .mt-tab')].findIndex((t) => t.textContent.trim().toLowerCase() === name), name); if (i < 0) throw new Error('no tab ' + name); return `.mt-tab:nth-of-type(${i + 1})`; };

  await step('the tree opens full screen (the embedded component); a node is bought by hand with its before/after shown', async () => {
    await tile(C[0], C[1], 600);
    for (let i = 0; i < 3; i++) await tapS('.mp-lvb', 300);
    const m0 = await machineAt(C[0], C[1]);
    assert(m0.left >= 2, 'machine C has no points: ' + JSON.stringify(m0));
    assert(await has('.mp-next'), 'no points call to action');
    await shot('12-points-cta');
    await tapS('.mp-act.tree', 800);
    assert((await st()).page === 'tree', 'tree page did not open');
    assert(await has('.mpg .mt-root'), 'the machine screen is not mounted');
    const box = await ev(() => { const b = document.querySelector('.mt-root').getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height), innerWidth, innerHeight]; });
    assert(box[0] === box[2] && box[1] >= box[3] - 60, 'the screen does not fill the phone: ' + box);
    await shot('13-tree');
    const paused0 = await ev(() => window.__td.game.time);
    await tapNode('spine:bombard:1');
    assert(await rootBox('.mt-sheet.is-win'), 'no node window');
    await shot('14-node-window');
    const txt = await page.locator('.mt-root .mt-sheet.is-win').innerText();
    assert(/→|->|\d/.test(txt) && /Damage/i.test(txt), 'the node window shows no numbers of this machine: ' + txt.slice(0, 160));
    await tapRoot('.mt-sheet.is-win .mt-big-buy');
    const m1 = await machineAt(C[0], C[1]);
    assert(m1.nodes.includes('spine:bombard:1') && m1.left === m0.left - 2, 'node not bought through the game: ' + JSON.stringify(m1));
    assert((await ev(() => window.__td.game.time)) === paused0, 'the game ran on behind the tree (the setting says it pauses)');
    await shot('15-tree-bought');
  });
  await step('a refund is free and the pause the quote reports is shown before and after', async () => {
    // inside the undo window (5 s of game time) a refund costs no pause; after it the quote names one
    await ev(() => window.__td.M.act().closePage()); await wait(300);
    await ff(8);
    await tapS('.mp-act.tree', 800);
    const q = await ev(() => { const { game: g, mm } = window.__td; return g.nodeQuote(mm.host.machine(), 'spine:bombard:1'); });
    assert(q.refundable && q.refundPause > 0, 'quote: ' + JSON.stringify(q));
    const m1 = await machineAt(C[0], C[1]);
    await tapNode('spine:bombard:1');
    const txt = await page.locator('.mt-root .mt-sheet.is-win').innerText();
    await shot('16-refund-window');
    assert(new RegExp(q.refundPause + ' ?s').test(txt), 'the refund pause (' + q.refundPause + ' s) is not shown: ' + txt.slice(0, 240));
    await tapRoot('.mt-sheet.is-win .mt-big-refund');
    const m2 = await machineAt(C[0], C[1]);
    assert(!m2.nodes.includes('spine:bombard:1') && m2.left === m1.left + 2, 'refund did not return the points: ' + JSON.stringify(m2));
    const s = await st();
    assert(/Refunded/.test(s.flash) && /pause/.test(s.flash), 'result line: ' + s.flash);
    await wait(300);
    await shot('17-refunded');
  });
  await step('the character sheet is the same screen\'s Machine view; the close button returns to the board', async () => {
    await tapRoot(await tabOf('machine'));
    assert((await st()).page === 'machine', 'not on the character sheet');
    const txt = await page.locator('.mt-root').innerText();
    assert(/Mortar/.test(txt) && /Level/i.test(txt) && /ITEMS/i.test(txt), 'sheet: ' + txt.slice(0, 200));
    await shot('18-character');
    const tiny = await small(['.mt-root .mt-hd-x', '.mt-root .mt-tab']);
    assert(tiny.length === 0, 'small targets in the hosted screen (the tree author\'s): ' + tiny.join(', '));
    await tapRoot('.mt-hd-x');
    assert(!(await st()).page, 'page still open');
    // SHEET in the panel opens the same view directly
    await tapS('.mp-act >> nth=1', 800);
    assert((await st()).page === 'machine', 'SHEET did not open the character sheet');
    await tapRoot('.mt-hd-x');
    await closePanel();
  });
  await step('a double tap on a machine opens its tree', async () => {
    const p = await xy(A[0], A[1]);
    await tap(p.x, p.y); await wait(140); await tap(p.x, p.y); await wait(700);
    const s = await st();
    assert(s.page === 'tree' && s.sel === s.ms[0].id, 'double tap: ' + JSON.stringify({ page: s.page, sel: s.sel }));
    await tapRoot('.mt-hd-x');
    await closePanel();
  });

  await step('the setting Panels PAUSE / LIVE (pause menu): with LIVE the game runs on behind the tree, the stash and the builds', async () => {
    await tapS('.hud-btns .btn.sq >> nth=1', 500);
    assert(await has('.ov-pause'), 'no pause menu');
    const tog = '.ov-pause .btn.tog >> nth=3';
    assert(/Panels\s*PAUSE/i.test(await page.locator(tog).innerText()), 'default is not PAUSE: ' + await page.locator(tog).innerText());
    await shot('18b-pause-menu');
    await tapS(tog, 300);
    assert(await ev(() => window.__td.data.treePause === false), 'setting not changed');
    await tapS('.ov-pause .btn.primary', 400);
    await tile(A[0], A[1], 600);
    await tapS('.mp-act.tree', 800);
    const t0 = await ev(() => window.__td.game.time);
    await wait(700);
    assert((await ev(() => window.__td.game.time)) > t0 + 0.3, 'the game did not run on behind the tree');
    await tapRoot('.mt-hd-x');
    // one setting for every machine sheet: the stash and the builds run on with LIVE too
    const runs = async () => { const t = await ev(() => window.__td.game.time); await wait(700); return (await ev(() => window.__td.game.time)) > t + 0.3; };
    const sheets = ['.mp-slots', '.mp-act >> nth=2'];
    for (const open of sheets) {
      if (!(await has('.mp'))) await tile(A[0], A[1], 600);
      await tapS(open, 600);
      assert(await has('.ms-ov'), 'no sheet from ' + open);
      assert(await runs(), 'LIVE: the game stood still behind the sheet from ' + open);
      await tapS('.ms-head .ag-sq', 400);
    }
    await closePanel();
    // back to the default
    await tapS('.hud-btns .btn.sq >> nth=1', 500);
    await tapS(tog, 300);
    await tapS('.ov-pause .btn.primary', 400);
    assert(await ev(() => window.__td.data.treePause === true), 'setting not restored');
    for (const open of sheets) {
      if (!(await has('.mp'))) await tile(A[0], A[1], 600);
      await tapS(open, 600);
      assert(await has('.ms-ov'), 'no sheet from ' + open);
      assert(!(await runs()), 'PAUSE: the game ran on behind the sheet from ' + open);
      await tapS('.ms-head .ag-sq', 400);
    }
    await closePanel();
  });

  // ---------------------------------------------------------------- no chores
  await step('the HUD chip counts machines with unspent points; a tap cycles through them', async () => {
    const s = await st();
    const waiting = await ev(() => window.__td.M.pointsWaiting.value);
    assert(waiting >= 1, 'no machine has points to spend');
    assert(await has('.mh-pts'), 'no chip');
    const txt = await page.locator('.mh-pts >> visible=true').first().innerText();
    assert(txt.includes(String(waiting)), 'chip says ' + txt + ', want ' + waiting);
    await shot('19-points-chip');
    await tapS('.mh-pts >> visible=true', 500);
    const s1 = await st();
    assert(s.ms.find((m) => m.id === s1.sel && m.left > 0), 'chip did not select a machine with points');
    assert(await has('.mp-next.cta, .mp-next.buy'), 'its panel has no call to action');
    const tiny = await small(['.mh-pts', '.mh-wa']);
    assert(tiny.length === 0, 'small targets: ' + tiny.join(', '));
    await closePanel();
  });
  await step('save a build, make it the default: the next machine follows it', async () => {
    await tile(C[0], C[1], 600);
    // a second Mortar node by hand, so the build is more than its install: the panel's suggestion, one tap
    assert(await has('.mp-next.buy'), 'no suggested node');
    assert(/SUGGESTED/.test(await page.locator('.mp-next.buy').innerText()), 'not a suggestion');
    await tapS('.mp-next.buy', 450);
    assert((await machineAt(C[0], C[1])).nodes.length === 2, 'the suggestion was not bought');
    await tapS('.mp-act >> nth=2', 550);
    await page.locator('.ms-input >> nth=1').fill('Thumper');
    await wait(150);
    await tapS('.ms-group:last-child .ms-go', 500);
    assert(await ev(() => window.__td.data.builds.some((b) => b.name === 'Thumper')), 'not saved');
    await shot('20-saved-build');
    await tapS('.ms-star >> nth=0', 400);
    assert(await ev(() => /^saved:/.test(window.__td.data.defaultBuild)), 'not the default');
    await tapS('.ms-head .ag-sq', 400);
    await closePanel();
    assert((await page.locator('.mtr-build-n').innerText()).trim() === 'Thumper', 'tray does not name the default');
    await tapS('.mtr-tile', 300); await tile(D[0], D[1], 450);
    const d = await machineAt(D[0], D[1]);
    assert(d && d.mods[0] === 'bombard', 'the new machine did not follow the saved build: ' + JSON.stringify(d));
    if ((await st()).armed) await tapS('.mtr-cancel', 250);
  });
  await step('copy a build and follow it on another machine', async () => {
    await tile(A[0], A[1], 600);
    await tapS('.mp-act >> nth=3', 400);
    assert(/Copied/.test((await st()).flash), 'no copy line');
    await closePanel();
    await tile(D[0], D[1], 600);
    await tapS('.mp-act >> nth=2', 550);
    const first = (await page.locator('.ms-group .ag-lbl').first().innerText()).trim();
    assert(/COPIED/.test(first), 'no copied group: ' + first);
    await shot('21-copied');
    await tapS('.ms-head .ag-sq', 400);
    await closePanel();
  });
  await step('Level all: one tap levels every machine it can and follows the builds', async () => {
    await ev(() => { window.__td.game.gold = 60000; }); await wait(250);
    const before = (await st()).ms.map((m) => m.lv);
    const label = await page.locator('.mtr-all').innerText();
    assert(/\+1/.test(label), 'Level all label: ' + label);
    await shot('22-level-all');
    await tapS('.mtr-all', 450);
    const after = (await st()).ms.map((m) => m.lv);
    assert(after.every((l, i) => l === before[i] + 1), 'levels ' + before + ' -> ' + after);
    assert(/level/.test((await st()).flash), 'no result line');
  });

  // ---------------------------------------------------------------- the fight: items, saves
  await step('START; the first level-up offers three items; the pick goes to the stash', async () => {
    await clearModals();
    await tapS('.btn.start', 500);
    assert((await st()).started, 'not started');
    for (let i = 0; i < 120; i++) { const s = await st(); if (s.picks > 0 || s.sheet === 'items') break; await wait(400); }
    // the very first pick opens by itself: put it back under the badge, so the sheet opens at a known moment
    await wait(700);
    if ((await st()).sheet === 'items') { await wait(800); await tapS('.perk-later', 450); }
    assert(!(await st()).sheet, 'the item sheet did not close with Later');
    assert(await has('.ag-hbadge.perk >> visible=true'), 'no badge for the waiting pick');
    const tOpen = Date.now();
    { const c = await center('.ag-hbadge.perk >> visible=true'); await tap(c.x, c.y); await wait(380); } // (the badge pulses: no waiting for it to stand still)
    assert((await page.locator('.item-card').count()) === 3, 'not three items');
    // a tap in the sheet's first moments must not take a card (a fast second tap, a tap meant for what was there);
    // checked only when the tap really came inside the guard (700 ms: a slow software-rendered page may miss it)
    const tTap = Date.now();
    await tapS('.item-card >> nth=1', 60);
    if (tTap - tOpen < 600) assert((await st()).sheet === 'items', 'a card was taken inside the guard time');
    else console.log(`   (guard not checked: the tap came ${tTap - tOpen} ms after the badge)`);
    if ((await st()).sheet === 'items') {
      await wait(800);
      await shot('23-item-pick');
      // the steps after this fit the item: take a card that is fitted, not one used once from the stash
      const owns = await page.locator('.item-card .pc-own').allInnerTexts();
      const k = Math.max(0, owns.findIndex((o) => !/USED ONCE/i.test(o)));
      const name = await page.locator('.item-card .pc-name').nth(k).innerText();
      await tapS(`.item-card >> nth=${k}`, 600);
      console.log('   picked', name);
    }
    const s = await st();
    assert((s.sheet === 'picked' || s.sheet === 'items') && s.stash >= 1, 'pick not taken: ' + JSON.stringify(s));
    await shot('24-picked');
  });
  await step('fit it now: tap a machine, read the change, confirm', async () => {
    // the last pick of the queue asks "fit it now or keep it"; with more picks waiting the next three cards are up
    // already and the item just taken is fitted from the line above them
    if (await has('.pick-last-fit')) { await wait(700); await tapS('.pick-last-fit', 600); }
    else if (await has('.picked-btns .btn.primary:not([disabled])')) await tapS('.picked-btns .btn.primary', 600);
    else { await tapS((await has('.picked-btns .perk-later')) ? '.picked-btns .perk-later' : '.perk-later', 400); return; }
    assert((await st()).fit, 'not in fit mode');
    await shot('25-fit-mode');
    await tile(A[0], A[1], 600);
    assert(await has('.fit-target'), 'no target card');
    await shot('26-fit-target');
    const t0 = await ev(() => window.__td.game.time);
    await tapS('.fit-bar .champ-ok', 600);
    const s = await st();
    assert(!s.fit && s.ms[0].items === 1, 'not fitted: ' + JSON.stringify(s.ms[0]));
    assert(/fitted/.test(s.flash), 'no result line');
    assert(Math.abs((await ev(() => window.__td.game.time)) - t0) < 2, 'the game ran on while fitting');
  });
  await step('the stash and the panel slots: take the item off, it returns to the stash', async () => {
    await clearModals();
    await tile(A[0], A[1], 600);
    await tapS('.mp-slots', 550);
    assert((await st()).sheet === 'stash', 'stash sheet did not open');
    await shot('27-stash');
    await tapS('.ms-item .ms-go', 500);
    const s = await st();
    assert(s.ms[0].items === 0 && s.stash === 1, 'not taken off: ' + JSON.stringify({ items: s.ms[0].items, stash: s.stash }));
    // and back on, from the HUD's stash button (the age row is in view again once the panel is closed)
    if ((await st()).sheet) await tapS('.ms-head .ag-sq', 400);
    await closePanel();
    assert(await has('.mh-stash >> visible=true'), 'no stash button in the HUD');
    const tiny = await small(['.agesrow .mh-stash', '.agesrow .ag-hbadge']);
    assert(tiny.length === 0, 'small targets: ' + tiny.join(', '));
    await shot('28-stash-hud');
    await tapS('.mh-stash >> visible=true', 550);
    await tapS('.ms-item .ms-go:not([disabled])', 550);
    await tile(B[0], B[1], 600);
    await tapS('.fit-bar .champ-ok', 600);
    assert((await st()).ms[1].items === 1, 'not fitted to B');
    await clearModals();
  });
  await step('the character page fits and takes off too: its Items view, its item window, the pause named', async () => {
    await clearModals();
    await tile(B[0], B[1], 600);
    await tapS('.mp-act >> nth=1', 800);
    await tapRoot(await tabOf('items'));
    assert((await st()).page === 'items', 'not on the items view');
    await shot('28b-page-items');
    await tapRoot('.mt-slot:not(.is-empty):not(.is-locked)');
    const txt = await page.locator('.mt-root .mt-sheet.is-win').innerText();
    assert(/Take off/i.test(txt), 'no take-off in the item window: ' + txt.slice(0, 160));
    await shot('28c-item-window');
    await tapRoot('.mt-sheet.is-win .mt-big-refund');
    let s = await st();
    assert(s.ms[1].items === 0 && s.stash === 1, 'not taken off on the page: ' + JSON.stringify({ items: s.ms[1].items, stash: s.stash }));
    await tapRoot('.mt-item');
    await tapRoot('.mt-sheet.is-win .mt-big-buy');
    s = await st();
    assert(s.ms[1].items === 1 && s.stash === 0, 'not fitted on the page: ' + JSON.stringify({ items: s.ms[1].items, stash: s.stash }));
    await tapRoot('.mt-hd-x');
    await closePanel();
  });
  await step('move a machine to a free tile', async () => {
    await tile(D[0], D[1], 600);
    await tapS('.mp-act >> nth=4', 450);
    assert(await has('.move-bar'), 'no move bar');
    await tile(8, 6, 450);
    await shot('29-move');
    await wait(400);
    await tapS('.move-chip', 500);
    assert(await machineAt(8, 6), 'not moved');
    await closePanel();
  });
  await step('a reload in the middle of a wave, then Continue: nothing bought is lost', async () => {
    await clearModals();
    // buy something in the middle of the wave
    await tile(A[0], A[1], 600);
    await ev(() => { window.__td.game.gold += 500; }); await wait(200);
    await tapS('.mp-lvb', 400);
    await closePanel();
    // the earlier steps may have ended a wave: call the next one, so the reload comes in the middle of a wave
    for (let i = 0; i < 3 && !(await ev(() => window.__td.game.enemies.length > 0 || !window.__td.game.inGap)); i++) {
      if (await has('.btn.start >> visible=true')) await tapS('.btn.start', 300);
      await wait(1200);
    }
    const before = await sig();
    const s0 = await st();
    assert(await ev(() => window.__td.game.enemies.length > 0 || !window.__td.game.inGap), 'not in the middle of a wave');
    const stored = await ev(() => JSON.parse(localStorage.getItem('age-of-defense.run.m1') || 'null'));
    assert(stored && stored.snap && Array.isArray(stored.snap.machines), 'no run record under the machine key');
    assert(!stored.stale, 'the record says purchases are missing');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('.btn.primary');
    for (let i = 0; i < 60 && (await ev(() => window.__td.S.titleArt.value)) !== 'ready'; i++) await wait(250);
    const label = await page.locator('.btn.primary').first().innerText();
    assert(/CONTINUE/.test(label), 'no Continue: ' + label);
    await shot('30-continue');
    await tapS('.btn.primary', 900);
    const after = await sig();
    assert(after === before, 'machines differ after Continue:\n' + before + '\n' + after);
    const s1 = await st();
    assert(s1.stash === s0.stash, 'stash differs');
    assert(/restored/i.test(s1.notice) && !/could not be saved/.test(s1.notice), 'notice: ' + s1.notice);
    // the followed build and the name survive too
    await tile(B[0], B[1], 600);
    const follow = await page.locator('.mp-act >> nth=2').innerText();
    assert(!/follow one/.test(follow), 'machine B forgot its build: ' + follow);
    await shot('31-restored');
    await closePanel();
  });

  // ---------------------------------------------------------------- the first age change
  if (!QUICK) await step('the first age change: the banner says what opened, one button spends the points', async () => {
    // A strong board for the long march (the balance of the new game is not this test's subject): a dozen more
    // machines on the biggest two-mastery example build, then, wave after wave, the player's part in short:
    // Level all, take the item picks and fit them. Gold is topped up through the handle.
    const gold = () => ev(() => { window.__td.game.gold = 1e15; });
    await gold();
    await tapS('.mtr-build', 500);
    const big = await ev(() => { const rows = window.__td.M.sheet.value.rows; let best = -1; rows.forEach((r, i) => { if (r.kind === 'preset' && r.lanes.length <= 2 && (best < 0 || r.nodes.length > rows[best].nodes.length)) best = i; }); return best; });
    await tapS(`.ms-build-main >> nth=${big}`, 500);
    const spots = await ev(() => { const g = window.__td.game; const out = []; for (let r = 1; r < 13; r++) for (let c = 0; c < 10; c++) { if (!g.canBuild(c, r)) continue; let near = false; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cc = c + dc, rr = r + dr; if (cc >= 0 && cc < 10 && rr >= 0 && rr < 14 && !g.canBuild(cc, rr) && !g.machineAt(cc, rr)) near = true; } if (near) out.push([c, r]); } return out.filter((_, i) => i % 3 === 0).slice(0, 14); });
    await tapS('.mtr-tile', 300);
    for (const [c, r] of spots) await tile(c, r, 160);
    if ((await st()).armed) await tapS('.mtr-cancel', 250);
    assert((await st()).ms.length >= 12, 'the board was not filled: ' + (await st()).ms.length);
    if (!(await st()).started) await tapS('.btn.start', 400);
    const bot = () => ev(() => {
      const { game: g, M, mm } = window.__td;
      g.gold = 1e15;
      const port = mm.host.port();
      for (let k = 0; k < 40 && port.picksWaiting() > 0 && !M.sheet.value; k++) {
        const cards = port.choices(); if (!cards.length) break;
        port.pick(cards[0].id);
        const m = g.machines.find((x) => port.canFit(x, cards[0].id).ok);
        if (m) port.fit(m, cards[0].id);
      }
      for (let k = 0; k < 4; k++) M.act().levelAll();
      g.gold = 1e15;
    });
    const target = await ev(() => window.__td.S.clock.value.ageWaves + 1);
    let guard = 0;
    while (guard++ < 900) {
      const s = await st();
      if (s.over) throw new Error('lost at wave ' + s.wave);
      if (s.banner) break;
      if (s.sheet === 'items') { await wait(750); await tapS('.item-card >> nth=0', 380); continue; }
      if (s.sheet === 'picked') { await tapS('.picked-btns .perk-later', 380); continue; }
      if (s.sheet) { await ev(() => window.__td.M.act().closeSheet()); continue; }
      await bot();
      await ff(30);
      await ev(() => { const g = window.__td.game; if (g.canCall !== false && g.inGap && !g.over) g.callWave(); });
      await wait(20);
      if (guard % 40 === 0) console.log('   wave', s.wave, 'levels', Math.max(...s.ms.map((m) => m.lv)));
    }
    const s = await st();
    assert(s.banner, 'no banner; wave ' + s.wave + ' of ' + target);
    await wait(800); // the banner opened by itself: its buttons ignore taps in its first moments
    await shot('32-age-banner');
    const txt = await page.locator('.ag-banner').innerText();
    assert(/Modern Age/.test(txt) && /40 points/.test(txt) && /Grades? IV/.test(txt), 'banner: ' + txt.slice(0, 260));
    const left0 = s.ms.reduce((n, m) => n + m.left, 0);
    assert(/Spend the points/.test(txt) === (left0 > 0 && /wait on/.test(txt)), 'the spend button and the waiting points disagree');
    await tapS('.ag-banner-go', 600);
    const s2 = await st();
    assert(!s2.banner && s2.world === 4, 'banner still open or world not Modern');
    const left1 = s2.ms.reduce((n, m) => n + m.left, 0);
    console.log('   wave', s2.wave, 'points waiting', left0, '->', left1);
    if (left0 > 0) assert(left1 < left0, 'the button spent nothing');
    const pill = await page.locator('.mh-wa >> visible=true').first().innerText();
    assert(/MODERN/.test(pill), 'age pill: ' + pill);
    await shot('33-modern');
  });

  // ---------------------------------------------------------------- selling, losing, the result
  await step('selling a machine with levels asks once', async () => {
    await clearModals();
    if (await ev(() => !window.__td.game.inGap)) await ff(4);
    const n0 = (await st()).ms.length;
    await tile(A[0], A[1], 600);
    await tapS('.mp-act.sell', 200);
    assert((await st()).ms.length === n0, 'sold on the first tap');
    assert(/CONFIRM/.test(await page.locator('.mp-act.sell').innerText()), 'no confirm state');
    await shot('34-sell-confirm');
    await wait(450);
    await tapS('.mp-act.sell', 450);
    assert((await st()).ms.length === n0 - 1, 'not sold');
  });
  await step('the gate falls: the result card has the machines built, the highest level and the main lanes', async () => {
    await clearModals();
    const top = Math.max(...(await st()).ms.map((m) => m.lv));
    await ev(() => { const { game: g } = window.__td; for (const m of [...g.machines]) g.sellMachine(m); });
    if (!(await st()).started) await tapS('.btn.start', 400);
    let guard = 0;
    while (guard++ < 400) {
      const s = await st();
      if (s.overUi) break;
      if (s.sheet === 'items') { await wait(750); await tapS('.perk-later', 380); continue; }
      if (s.banner) { await tapS('.ag-banner-go >> nth=-1', 380); continue; }
      await ff(30);
      await ev(() => { const g = window.__td.game; if (!g.over && g.canCall !== false) g.callWave(); });
      await wait(120);
    }
    await wait(600);
    assert((await st()).overUi, 'no result card');
    await shot('35-result');
    const txt = await page.locator('.ov-over').innerText();
    assert(/MACHINES BUILT/.test(txt) && /HIGHEST LEVEL/.test(txt) && /MAIN LANES/.test(txt), 'card: ' + txt.slice(0, 300));
    const mo = await ev(() => window.__td.M.over.value);
    assert(mo.built >= 4 && mo.topLevel >= top && mo.lanes.length >= 1, 'figures: ' + JSON.stringify(mo));
    const runs = await ev(() => JSON.parse(localStorage.getItem('age-of-defense.runs.v1') || '[]'));
    const last = runs[runs.length - 1];
    assert(last && last.machines === mo.built && last.topLevel === mo.topLevel && Array.isArray(last.lanes) && last.lanes.length === mo.lanes.length, 'run record: ' + JSON.stringify(last));
    assert(!(await ev(() => localStorage.getItem('age-of-defense.run.m1'))), 'the run in progress was not cleared');
  });
  await step('no console errors, nothing fetched from another host', async () => {
    assert(logs.length === 0, logs.join(' | '));
    assert(outside.length === 0, 'outside requests: ' + outside.join(' '));
  });

  console.log('\n' + results.join('\n'));
  await browser.close();
  process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
})().catch((e) => { console.error('CRASHED', e); process.exit(1); });

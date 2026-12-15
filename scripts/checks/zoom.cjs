// Zoom and pan of the board (QA build), by real touches: pinch in and out, the 1x button, taps at 2x on a tower
// (its card) and on an enemy (its card, the view marks it), dragging a tower from the tray at 2x onto a pad in
// view and onto one out of view (the view scrolls at the edge), double tap in and out, a one-finger pan, nothing
// zooming under the pause card, the board staying live under the skills' drawer (pinch and taps), the page itself
// never zooming or scrolling; on a desktop window the wheel and a mouse drag.
//   PORT=8966 node scripts/checks/zoom.cjs 390 590
const { chromium } = require('playwright');
const L = require('./lib.cjs');
const C = L.checker('zoom');

L.run(C, async () => {
  const P = await L.phone(C);
  const { page, cdp } = P;
  const F = P.F;
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const zoom = () => F(() => window.__game.view().zoom());
  const pageOk = async (what) => {
    const s = await F(() => ({ sc: window.visualViewport ? visualViewport.scale : 1, x: scrollX, y: scrollY, d: document.scrollingElement.scrollTop }));
    C.expect(s.sc === 1 && s.x === 0 && s.y === 0 && s.d === 0, `the page is not zoomed or scrolled after ${what}`);
  };
  /** Client point of a board point (tiles), and whether it is well inside the stage. */
  const proj = (x, y) => F(([x, y]) => {
    const p = window.__game.view().clientOf(x, y); const st = document.querySelector('.rg-stage').getBoundingClientRect();
    return { x: p.x, y: p.y, inside: p.x > st.left + 4 && p.x < st.right - 4 && p.y > st.top + 50 && p.y < st.bottom - 4 };
  }, [x, y]);
  const stage = () => P.stillBox('.rg-stage');
  async function pinch(cx, cy, d0, d1, steps = 10) {
    const pts = (d) => [{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }];
    await T('touchStart', pts(d0)); await P.wait(30);
    for (let i = 1; i <= steps; i++) { await T('touchMove', pts(d0 + (d1 - d0) * i / steps)); await P.wait(20); }
    await T('touchEnd', []); await P.wait(150);
  }
  // A double tap by a real finger: the four touches carry their own times (down, up after 30 ms, down again 70 ms
  // later, up after 30 ms). The game judges a double tap by the touches' time stamps (board.tsx, `tap`), so the
  // check must not let the stamps wait on its own slow frames: without given times the browser stamps a touch when
  // it gets round to it, and in software drawing at 1.6x two quick taps drift to 260-310 ms apart (the limit is
  // 350 ms), which made this step fail by chance.
  const doubleTap = async (x, y) => {
    const t0 = Date.now() / 1000, at = (type, pts, dt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts, timestamp: t0 + dt });
    await at('touchStart', [{ x, y, id: 1 }], 0); await at('touchEnd', [], 0.03);
    await at('touchStart', [{ x, y, id: 1 }], 0.1); await at('touchEnd', [], 0.13);
    await P.wait(25);
  };
  const cardName = () => F(() => document.querySelector('.rg-tc')?.getAttribute('aria-label') || '');

  await L.start(P);
  await L.play(P);
  const spots = await P.spots();
  // a dozen towers packed together (different weapons), a few enemies standing on the lane
  const placed = await F((spots) => {
    const f = window.__game.fight(); f.addGold(1e7);
    const ws = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam'];
    const out = [];
    for (let i = 0; i < 12 && i * 5 < spots.length; i++) { const [c, r] = spots[i * 5]; const p = f.place(ws[i % 6], c, r); if (p.ok) { f.setLevel(p.tower.id, 20); out.push({ id: p.tower.id, w: ws[i % 6], c, r }); } }
    if (!f.started) f.callWave();
    const en = []; for (let i = 0; i < 4; i++) { const e = f.spawn('brute', { d: 6 + i * 3, hp: 1e9, speed: 0 }); en.push({ id: e.id, x: e.x, y: e.y }); }
    return { towers: out, enemies: en };
  }, spots);
  await P.wait(300);
  await P.shot('1x');
  const sb = await stage();
  const cx = sb.x + sb.width / 2, cy = sb.y + sb.height * 0.4;

  // 1. pinch in to 2x and out again; the 1x button
  await pinch(cx, cy, 60, 200);
  let z = await zoom();
  C.expect(z > 1.95, `pinch in: zoom ${z.toFixed(2)}`);
  await pageOk('pinch in');
  C.expect(await P.has('.rg-zoom-reset'), 'the 1x button shows while zoomed');
  await P.shot('2x');
  await P.layout('2x');
  await pinch(cx, cy, 200, 50);
  z = await zoom();
  C.expect(z < 1.01, `pinch out: zoom ${z.toFixed(2)}`);
  C.expect(!(await P.has('.rg-zoom-reset')), 'no 1x button at 1x');

  // 2. at 2x: a tap on a tower shows its card; a tap on an enemy its card, and the view marks it
  await pinch(cx, cy, 60, 220);
  let hit = null;
  for (const t of placed.towers) { const p = await proj(t.c + 0.5, t.r + 0.5); if (p.inside) { hit = { t, p }; break; } }
  C.expect(!!hit, 'a tower is in view at 2x');
  if (hit) {
    await P.tapAt(hit.p.x, hit.p.y, 250);
    const name = await cardName();
    const want = { gunner: 'Gunner', cannon: 'Cannon', missile: 'Missile', railgun: 'Railgun', arc: 'Arc', beam: 'Beam' }[hit.t.w];
    C.expect(name.includes(want), `a tap at 2x on the ${hit.t.w} at ${hit.t.c},${hit.t.r} shows its card ("${name}")`);
    await P.shot('2x-tower');
  }
  let ehit = null;
  for (const e of placed.enemies) { const p = await proj(e.x, e.y - 0.15); if (p.inside) { ehit = { e, p }; break; } }
  if (!ehit) { await F(() => window.__game.view().resetZoom()); for (const e of placed.enemies) { const p = await proj(e.x, e.y - 0.15); if (p.inside) { ehit = { e, p }; break; } } }
  if (ehit) {
    await P.tapAt(ehit.p.x, ehit.p.y, 250);
    const card = await P.has('.rg-en');
    const tapped = await F(() => window.__game.view().raw().el.tapped);
    C.expect(card && tapped === ehit.e.id, `a tap on an enemy (zoom ${(await zoom()).toFixed(2)}) shows its card and the view marks it (tapped ${tapped}, want ${ehit.e.id})`);
    C.expect(!(await P.has('.rg-tc')), 'the enemy card takes the tower card\'s place');
    await P.shot('2x-enemy');
    if (await P.has('.rg-en .rg-icon')) await P.tapEl('.rg-en .rg-icon');
  } else C.fail('an enemy in view');
  await pageOk('taps');

  // 3. at 2x drag a new tower from the tray onto a pad in view, and onto one out of view (the view scrolls)
  await F(() => window.__game.view().resetZoom());
  await pinch(cx, cy, 60, 220);
  const free = await P.freePads();
  const inView = [], outView = [];
  for (const [c, r] of free) { const p = await proj(c + 0.5, r + 0.5); (p.inside && p.y < sb.y + sb.height - 70 ? inView : outView).push([c, r, p]); }
  async function dragTo(k, target) {
    const b = await P.stillBox('.rg-wpn', k);
    P.note('.rg-wpn (drag)', b);
    const x0 = b.x + b.width / 2, y0 = b.y + b.height / 2;
    await T('touchStart', [{ x: x0, y: y0, id: 1 }]); await P.wait(40);
    await T('touchMove', [{ x: x0 + 2, y: y0 - 16, id: 1 }]); await P.wait(60);
    let fx = x0, fy = y0 - 16;
    const go = async (x, y, n = 8) => { for (let i = 1; i <= n; i++) { await T('touchMove', [{ x: fx + (x - fx) * i / n, y: fy + (y - fy) * i / n, id: 1 }]); await P.wait(20); } fx = x; fy = y; };
    // carry the tower to the stage's edge on the side of the target until the target's pad is well in view
    for (let k2 = 0; k2 < 80; k2++) {
      const p = await proj(target[0] + 0.5, target[1] + 0.5);
      const st = await P.box('.rg-stage');
      if (p.x > st.x + 60 && p.x < st.x + st.width - 60 && p.y > st.y + 60 && p.y < st.y + st.height - 60) break;
      const ex = p.x < st.x + 60 ? st.x + 8 : p.x > st.x + st.width - 60 ? st.x + st.width - 8 : fx;
      const ey = p.y < st.y + 60 ? st.y + 8 + L.LIFT : p.y > st.y + st.height - 60 ? st.y + st.height - 8 + L.LIFT : fy;
      await go(ex, ey, 3);
      await P.wait(80);
    }
    for (let k3 = 0; k3 < 3; k3++) { const p = await proj(target[0] + 0.5, target[1] + 0.5); await go(p.x, p.y + L.LIFT, k3 ? 2 : 6); await P.wait(120); }
    await T('touchEnd', []); await P.wait(250);
    return F(([c, r]) => { const t = window.__game.fight().towerAt(c, r); return t ? t.weapon : null; }, target);
  }
  if (inView.length) { const t = inView[Math.floor(inView.length / 2)]; const w = await dragTo(0, t); C.expect(w === 'gunner', `a drag at 2x onto the pad ${t[0]},${t[1]} in view: ${w}`); }
  else C.fail('a free pad in view at 2x');
  await pageOk('a drag in view');
  const far = outView.sort((a, b) => Math.hypot(b[2].x - cx, b[2].y - cy) - Math.hypot(a[2].x - cx, a[2].y - cy))[0];
  if (far) {
    const z0 = await zoom();
    const w = await dragTo(1, far);
    C.expect(w === 'cannon', `a drag at ${z0.toFixed(2)}x onto the pad ${far[0]},${far[1]} out of view (the view scrolls at the edge): ${w}`);
    await P.shot('2x-edge-drop');
  } else C.fail('a pad out of view at 2x');
  await pageOk('a drag with edge scrolling');

  // 4. double tap in and out on empty ground; the 1x button; a one-finger pan
  await F(() => window.__game.view().resetZoom());
  await P.wait(100);
  const g = await F(() => { const f = window.__game.fight(); for (let r = 3; r < f.rows - 2; r++) for (let c = 1; c < f.cols - 1; c++) if (f.buildable(c, r) && !f.towers.some((t) => Math.abs(t.c - c) <= 2 && Math.abs(t.r - r) <= 2)) return [c, r]; return [5, 6]; });
  const gp = await proj(g[0] + 0.5, g[1] + 0.5);
  await doubleTap(gp.x, gp.y);
  await P.wait(400);
  z = await zoom();
  C.expect(Math.abs(z - 1.6) < 0.05, `a double tap on empty ground zooms in: ${z.toFixed(2)}`);
  const gp2 = await proj(g[0] + 0.5, g[1] + 0.5);
  C.expect(Math.hypot(gp2.x - gp.x, gp2.y - gp.y) < 40, `the tapped spot stays under the finger (moved ${Math.round(Math.hypot(gp2.x - gp.x, gp2.y - gp.y))} px)`);
  await P.shot('1.6x');
  await doubleTap(gp2.x, gp2.y);
  await P.wait(400);
  z = await zoom();
  C.expect(z < 1.01, `a double tap again zooms out: ${z.toFixed(2)}`);
  await pageOk('double taps');
  await pinch(cx, cy, 60, 160);
  C.expect((await zoom()) > 1.2, 'pinched in for the 1x button');
  await P.tapEl('.rg-zoom-reset', 0, 400);
  C.expect((await zoom()) < 1.01, 'the 1x button shows the whole board');
  await pinch(cx, cy, 60, 220);
  const c0 = await proj(5, 7);
  const n0 = (await P.towers()).length;
  await T('touchStart', [{ x: cx, y: cy, id: 1 }]);
  for (let i = 1; i <= 8; i++) { await T('touchMove', [{ x: cx + i * 12, y: cy + i * 9, id: 1 }]); await P.wait(20); }
  await T('touchEnd', []); await P.wait(150);
  const c1 = await proj(5, 7);
  C.expect(Math.hypot(c1.x - c0.x, c1.y - c0.y) > 50 && (await P.towers()).length === n0, `a one-finger drag at 2x pans (${Math.round(Math.hypot(c1.x - c0.x, c1.y - c0.y))} px) and places nothing`);
  await pageOk('pan');

  // 5. nothing zooms under the pause card
  await F(() => window.__game.view().resetZoom());
  await P.tapEl('button[aria-label="Pause"]');
  await P.wait(200);
  await P.shot('pause');
  await pinch(cx, cy, 60, 220);
  C.expect((await zoom()) < 1.01, 'no zoom under the pause card');
  await page.mouse.move(cx, cy); await page.mouse.wheel(0, -400); await P.wait(100);
  C.expect((await zoom()) < 1.01, 'no wheel zoom under the pause card');
  await pageOk('a pinch on the pause card');
  await P.tapEl('button[aria-label="Resume"]');
  await P.wait(200);

  // 6. the board stays live under the skills' drawer: a pinch above the drawer zooms; a tap selects another tower
  const t0 = placed.towers[0];
  const tp = await proj(t0.c + 0.5, t0.r + 0.5);
  await P.tapAt(tp.x, tp.y, 250);
  await P.tapEl('.rg-c-skl', 0, 400);
  const dr = await P.stillBox('.sk-drawer');
  C.expect(!!dr, 'the drawer is open');
  if (dr) {
    const st = await stage();
    const my = st.y + Math.max(60, (dr.y - st.y) / 2);
    await pinch(cx, my, 60, 160);
    z = await zoom();
    C.expect(z > 1.2, `a pinch above the open drawer zooms the board (${z.toFixed(2)})`);
    await P.shot('drawer-zoomed');
    let other = null;
    for (const t of placed.towers.slice(1)) { const p = await proj(t.c + 0.5, t.r + 0.5); if (p.inside && p.y < dr.y - 10) { other = { t, p }; break; } }
    if (other) {
      await P.tapAt(other.p.x, other.p.y, 400);
      const drName = await F(() => document.querySelector('.sk-drawer')?.getAttribute('aria-label') || '');
      C.expect(await F((id) => window.__game.view().raw().selected === id, other.t.id), `a tap on a tower above the drawer selects it, zoomed (${await cardName()})`);
      C.expect(!!drName, `the drawer stays open and follows ("${drName}")`);
    } else C.log('no other tower above the drawer at this zoom');
    await pageOk('a pinch with the drawer open');
    await P.tapEl('.rg-c-x');
    C.expect(!(await P.has('.sk-drawer')), 'closing the card closes the drawer');
  }
  await P.layout('end');

  // 7. a desktop window: the wheel zooms at the pointer, a mouse drag pans when zoomed
  const br = await chromium.launch();
  try {
    const page2 = await (await br.newContext({ viewport: { width: 900, height: 800 }, deviceScaleFactor: 1 })).newPage();
    await page2.goto(`http://${L.HOST}:${L.PORT}/index.html?qa`);
    await page2.evaluate(() => { try { localStorage.clear(); } catch {} }); await page2.reload();
    await page2.waitForSelector('.rg-title button'); await page2.waitForTimeout(500);
    await page2.locator('.rg-title-btns > button.rg-big').last().click(); await page2.waitForTimeout(500);
    const b2 = await page2.locator('.rg-stage').boundingBox();
    await page2.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
    for (let i = 0; i < 6; i++) { await page2.mouse.wheel(0, -120); await page2.waitForTimeout(40); }
    const zw = await page2.evaluate(() => window.__game.view().zoom());
    C.expect(zw > 1.5, `desktop: the mouse wheel zooms in at the pointer (${zw.toFixed(2)})`);
    const m0 = await page2.evaluate(() => window.__game.view().clientOf(5, 7));
    await page2.mouse.down(); for (let i = 1; i <= 10; i++) { await page2.mouse.move(b2.x + b2.width / 2 + i * 10, b2.y + b2.height / 2 + i * 6); await page2.waitForTimeout(15); } await page2.mouse.up();
    const m1 = await page2.evaluate(() => window.__game.view().clientOf(5, 7));
    C.expect(Math.hypot(m1.x - m0.x, m1.y - m0.y) > 40, `desktop: a mouse drag pans when zoomed (${Math.round(Math.hypot(m1.x - m0.x, m1.y - m0.y))} px)`);
    for (let i = 0; i < 10; i++) { await page2.mouse.wheel(0, 120); await page2.waitForTimeout(30); }
    C.expect((await page2.evaluate(() => window.__game.view().zoom())) < 1.01, 'desktop: the wheel back out to 1x');
  } finally { await br.close(); }
});

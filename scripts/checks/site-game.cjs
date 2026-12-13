// The game in the assembled site (no QA handle) at <SITE>rpg/: the title, Play, a weapon dragged onto the board by
// touch (the label at the tower, the gold paid, Undo offered), a tap that places at once, the tower's card, a wave;
// no console errors, no failed requests, no request to another host.
//   SITE=http://127.0.0.1:8947/td/ node scripts/checks/site-game.cjs 390 590
const L = require('./lib.cjs');
const C = L.checker('site-game');
const SITE = (process.env.SITE || 'http://127.0.0.1:8947/td/').replace(/\/?$/, '/');

L.run(C, async () => {
  const P = await L.phone(C, { scale: 2 });
  const { page } = P;
  const own = new URL(SITE).host;
  const hosts = new Set();
  page.on('request', (r) => { try { const u = new URL(r.url()); if (u.protocol.startsWith('http')) hosts.add(u.host); } catch {} });
  await page.goto(SITE + 'rpg/');
  await page.waitForSelector('.rg-title button', { timeout: 60000 });
  await page.evaluate(() => { try { localStorage.clear(); } catch {} });
  await page.reload();
  await page.waitForSelector('.rg-title button', { timeout: 60000 });
  await P.wait(700);
  C.expect((await P.F(() => typeof window.__game)) === 'undefined', 'the site\'s game has no QA handle');
  C.log('title:', await page.title());
  await P.shot('title');
  await P.layout('title');
  await L.play(P);
  await P.wait(1200);
  const bar0 = await P.text('.rg-bar');
  C.log('bar:', bar0);
  // a drag by touch from the tray onto the board
  const w = await P.stillBox('.rg-wpn', 0);
  const cv = await P.stillBox('canvas');
  const g0 = await L.hudGold(P);
  const x0 = w.x + w.width / 2, y0 = w.y + w.height / 2, x1 = cv.x + cv.width * 0.3, y1 = cv.y + cv.height * 0.5;
  await P.touchDown(x0, y0); await P.wait(40);
  for (let i = 1; i <= 10; i++) { await P.touchMove(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); await P.wait(25); }
  await P.wait(150);
  const label = await P.text('.rg-plabel');
  const zone = await P.text('.rg-back');
  await P.shot('dragging');
  await P.touchUp(); await P.wait(600);
  const g1 = await L.hudGold(P);
  C.expect(/^Gunner · [\d,]+ gold · reaches \d+ lane tiles?$/.test(label), `the label at the tower: "${label}"`);
  C.expect(/Bring it back here to cancel/.test(zone), `the zone over the tray: "${zone}"`);
  C.expect(g1 < g0 && (await P.undoWhere()) === 'line', `the drop places a tower (gold ${g0} -> ${g1}) and offers Undo on the message line ("${await P.text('.rg-line')}")`);
  await P.shot('placed');
  // a tap places at once
  const at = await L.placeByTap(P, 1);
  C.expect(!!at, 'a tap on a lit pad places at once, with Undo');
  if (at) C.expect((await P.undoWhere()) === 'bar' || !(await P.has('.rg-bar.is-place')), `a tap placing's Undo is in the place bar while the weapon is in the hand (${await P.undoWhere()})`);
  if (await P.has('.rg-bar-x')) await P.tapEl('.rg-bar-x');
  if (at) {
    await L.tapTowerNear(P, at);
    C.expect(await P.has('.rg-tc'), `a tap on the tower shows its card (${await P.text('.rg-c1')})`);
    await P.shot('card');
    await P.layout('card');
    await P.tapEl('.rg-c-x');
  }
  await P.wait(5000);
  await P.shot('wave');
  await P.layout('wave');
  const out = [...hosts].filter((h) => h !== own);
  C.expect(out.length === 0, `no request to another host (${out.join(', ') || 'none'})`);
});

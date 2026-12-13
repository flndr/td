// The published build (no QA handle), served on PUB_PORT: it starts, Play begins a run, a tower is placed by tap
// (with Undo, which gives the gold back) and by drag, a tap on it shows its card with the six buttons, Skills opens
// the drawer; no window.__game, no console errors, no failed requests. Positions come from the screen only.
//   PUB_PORT=8967 node scripts/checks/pubsmoke.cjs 390 590
const L = require('./lib.cjs');
const C = L.checker('pubsmoke');

L.run(C, async () => {
  const P = await L.phone(C, { scale: 2 });
  const { page } = P;
  await L.start(P, { port: L.PUB_PORT, qa: false });
  C.expect((await P.F(() => typeof window.__game)) === 'undefined', 'the published build has no QA handle');
  await P.shot('title');
  await P.layout('title');
  await L.play(P);
  await P.wait(800);
  await P.shot('board');
  const g0 = await L.hudGold(P);
  C.log('gold at the start', g0);
  const at = await L.placeByTap(P, 0);
  C.expect(!!at, 'a tap on a lit pad places a tower at once, with Undo');
  const g1 = await L.hudGold(P);
  C.expect(g1 < g0, `gold paid (${g0} -> ${g1})`);
  await P.shot('placed');
  if (at) {
    C.expect((await P.undoWhere()) === 'bar', 'with the weapon in the hand Undo is in the place bar');
    await P.tapUndo();
    const g2 = await L.hudGold(P);
    C.expect(g2 === g0, `Undo gives every gold piece back (${g2}, was ${g0})`);
    if (!(await P.has('.rg-bar.is-place'))) await P.tapEl('.rg-wpn', 0);
    await P.tapAt(at.x, at.y, 300);
    C.expect(!!(await P.undoWhere()), 'placed again');
    if (await P.has('.rg-bar-x')) await P.tapEl('.rg-bar-x');
    await L.tapTowerNear(P, at);
    const row = await P.F(() => [...document.querySelectorAll('.rg-c2 > button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
    C.expect(row.length === 6 && /Skills/.test(row[0]) && /Sell/.test(row[5]), `a tap on the tower shows its card: ${row.join(' | ')}`);
    await P.shot('card');
    await P.layout('card');
    if (row.length) {
      await P.tapEl('.rg-c-skl', 0, 400);
      C.expect(await P.has('.sk-drawer'), 'Skills opens the drawer');
      await P.shot('drawer');
      await P.layout('drawer');
      await P.tapEl('.rg-c-x');
    }
  }
  // a drag by touch from the tray onto the board
  const w = await P.stillBox('.rg-wpn', 1);
  const cv = await P.stillBox('canvas');
  const gd0 = await L.hudGold(P);
  const x0 = w.x + w.width / 2, y0 = w.y + w.height / 2, x1 = cv.x + cv.width * 0.5, y1 = cv.y + cv.height * 0.55;
  await P.touchDown(x0, y0); await P.wait(40);
  for (let i = 1; i <= 10; i++) { await P.touchMove(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); await P.wait(25); }
  await P.wait(150);
  const label = await P.text('.rg-plabel');
  await P.shot('dragging');
  await P.touchUp(); await P.wait(500);
  C.log('label while dragging:', label || '(none)');
  C.expect((await L.hudGold(P)) < gd0 && (await P.undoWhere()) === 'line', `a drag by touch places a tower (gold ${gd0} -> ${await L.hudGold(P)}; "${await P.text('.rg-line')}")`);
  await P.wait(3000);
  await P.shot('wave');
  await P.layout('wave');
});

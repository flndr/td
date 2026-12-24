// Placing and moving (QA build): a weapon in the hand by tap (no ghost), a tap on a lit pad places at once with
// Undo on the message line (all the gold and the price come back exactly; Undo is gone after 5 seconds), the
// weapon stays in the hand, Done; the message line does not take taps meant for the board's top rows; dragging by
// touch with the label at the tower ("Weapon · price gold · reaches N lane tiles"), "Not here: use a lit pad", the
// zone over the tray "Bring it back here to cancel" / "Let go to put it back", a drop on the lane taking the
// nearest pad, never two towers on one pad, no gold; moving by tap at once with Undo (the old pad and the fee
// back); a mouse drag and a click on a desktop window.
//   PORT=8966 node scripts/checks/drag.cjs 390 590
const { chromium } = require('playwright');
const L = require('./lib.cjs');
const C = L.checker('drag');

// ---------------------------------------------------------------- a mouse on a desktop window
const desk = async () => {
  const C2 = C;
  const browser = await chromium.launch();
  const page2 = await (await browser.newContext({ viewport: { width: 1100, height: 760 } })).newPage();
  const errs = [];
  page2.on('pageerror', (e) => errs.push(e.message));
  page2.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  try {
    await page2.goto(`http://${L.HOST}:${L.PORT}/index.html?qa`);
    await page2.evaluate(() => { try { localStorage.clear(); } catch {} });
    await page2.reload();
    await page2.waitForSelector('.rg-title button');
    await page2.locator('.rg-title-btns > button.rg-big').last().click();
    await page2.waitForSelector('.rg-wpn');
    await page2.waitForTimeout(500);
    const pad = await page2.evaluate(() => { const f = window.__game.fight(), v = window.__game.view(); for (let r = 4; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) { const p = v.clientOf(c + 0.5, r + 0.5); return { c, r, x: p.x, y: p.y }; } return null; });
    const wb = await page2.locator('.rg-wpn').nth(2).boundingBox();
    await page2.mouse.move(wb.x + wb.width / 2, wb.y + wb.height / 2);
    await page2.mouse.down();
    await page2.mouse.move(wb.x + wb.width / 2, wb.y - 20, { steps: 4 });
    await page2.mouse.move(pad.x, pad.y, { steps: 10 });
    await page2.waitForTimeout(150);
    const lab = (await page2.locator('.rg-plabel').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    await page2.screenshot({ path: require('path').join(L.SHOTS, `drag-desktop-${L.W}x${L.H}-mouse-over-pad.png`) });
    await page2.mouse.up();
    await page2.waitForTimeout(300);
    const tw = await page2.evaluate(() => window.__game.fight().towers.map((t) => `${t.weapon}@${t.c},${t.r}`));
    C2.expect(tw.includes(`missile@${pad.c},${pad.r}`) && !(await page2.locator('.rg-bar.is-place').count()), `desktop: a mouse drag places a Missile Launcher under the pointer (label "${lab}")`);
    await page2.locator('.rg-wpn').nth(0).click();
    await page2.waitForTimeout(200);
    C2.expect((await page2.locator('.rg-bar.is-place').count()) > 0, 'desktop: a click puts a weapon in the hand');
    C2.expect(errs.length === 0, `desktop: no errors (${errs.slice(0, 3).join(' | ')})`);
  } catch (e) { C2.fail('desktop: ' + e.message.split('\n')[0]); }
  await browser.close();
};

L.run(C, async () => {
  const P = await L.phone(C);
  const { page } = P;
  const F = P.F;
  const towers = async () => (await P.towers()).map((t) => `${t.w}@${t.c},${t.r}`);
  const placing = () => P.has('.rg-bar.is-place');
  const holdStill = (p) => F((p) => window.__game.fight().setPaused(p), p);
  const price = () => F(() => window.__game.fight().placeQuote().cost);
  const undoBtn = async () => (await P.undoWhere()) !== null;
  const lineUndo = async () => (await P.undoWhere()) === 'line';
  const barUndo = async () => (await P.undoWhere()) === 'bar';
  const line = () => P.text('.rg-line');

  /** Drags weapon k of the tray to the client point (x, y) by touch, in steps; `mid` runs before the finger lifts. */
  async function dragTo(k, x, y, mid) {
    const b = await P.stillBox('.rg-wpn', k);
    P.note('.rg-wpn (drag)', b);
    const x0 = b.x + b.width / 2, y0 = b.y + b.height / 2;
    await P.touchDown(x0, y0); await P.wait(40);
    await P.touchMove(x0 + 2, y0 - 14); await P.wait(60);
    for (let i = 1; i <= 8; i++) { await P.touchMove(x0 + (x - x0) * i / 8, y0 + (y - y0) * i / 8); await P.wait(25); }
    await P.wait(150);
    if (mid) await mid();
    await P.touchUp();
    await P.wait(250);
  }

  await L.start(P);
  await L.play(P);
  const bar0 = await P.text('.rg-bar');
  C.log('start bar:', bar0);
  C.expect(/Drag a weapon onto a lit pad/.test(bar0), 'the start bar says how to place');
  const tray = await F(() => [...document.querySelectorAll('.rg-wpn')].map((b) => { const r = b.getBoundingClientRect(); return { w: b.dataset.w, x: r.x, width: r.width, height: r.height, y: r.y }; }));
  C.expect(tray.length === 7 && Math.abs(tray[0].y - tray[6].y) < 1 && tray.every((b) => b.width >= 43.5 && b.height >= 43.5), `seven weapons in one row, each at least 44 x 44 (${tray.map((b) => Math.round(b.width) + 'x' + Math.round(b.height)).join(' ')})`);
  await P.shot('start');
  await P.layout('tray');
  const spots = (await P.spots()).filter(([, r]) => r >= 3);

  // ---------------------------------------------------------------- placing by tap: at once, with Undo in the place bar
  await holdStill(true);
  await P.tapEl('.rg-wpn', 0);
  C.expect(await P.has('.rg-wpn.is-on') && (await placing()), 'a tap puts the Gunner in the hand');
  C.expect(/^Gunner: /.test(await line()), `the first time a weapon is taken its description shows: "${await line()}"`);
  C.expect(await F(() => window.__game.view().raw().ghostSpec == null), 'no ghost anywhere while a weapon is only in the hand');
  const pbar = await P.text('.rg-bar');
  C.expect(/Gunner · [\d,]+ gold/.test(pbar) && /Done/.test(pbar), `the bar: "${pbar}"`);
  await P.shot('in-hand');
  let gold0 = await P.gold(), price0 = await price();
  const [c1, r1] = spots[0];
  await P.tapTile(c1, r1);
  let ts = await towers();
  const gold1 = await P.gold(), price1 = await price();
  C.expect(ts.includes(`gunner@${c1},${r1}`), `one tap on a lit pad places at once (${ts.join(' ')})`);
  C.expect(Math.abs(gold0 - gold1 - price0) < 1e-6 && price1 > price0, `paid ${gold0 - gold1} = the price ${price0}; the next costs ${price1}`);
  C.expect(await P.has('.rg-wpn.is-on'), 'the weapon stays in the hand');
  const pb = await P.text('.rg-bar');
  C.expect(await barUndo(), `with the weapon in the hand Undo is in the place bar: "${pb}"`);
  C.expect(!(await P.has('.rg-line .rg-line-act')), 'and not on the message line over the board');
  C.expect(/^Gunner placed for [\d,]+ gold\./.test(pb), 'the bar\'s first line is the action\'s own words');
  const btns = await F(() => [...document.querySelectorAll('.rg-bar.is-place > button')].map((b) => b.innerText.trim()));
  C.expect(btns.join(',') === 'Undo,Done', `Undo left of Done (${btns.join(', ')})`);
  const ub = await P.stillBox('.rg-bar-undo');
  C.expect(ub && ub.width >= 43.5 && ub.height >= 43.5 && ub.x >= -0.5 && ub.x + ub.width <= P.W + 0.5, `the Undo button is at least 44 x 44 and inside the screen (${ub && Math.round(ub.width)}x${ub && Math.round(ub.height)})`);
  await P.shot('placed-undo-in-bar');
  await P.layout('place bar with Undo');
  await P.tapUndo();
  ts = await towers();
  C.expect(ts.length === 0 && Math.abs((await P.gold()) - gold0) < 1e-6 && (await price()) === price0, `Undo: the tower goes, gold ${await P.gold()} (was ${gold0}), price ${await price()} (was ${price0})`);
  C.expect(!(await undoBtn()), 'Undo goes once used');
  // again, and wait: Undo is gone after 5 seconds of real time
  if (!(await P.has('.rg-wpn.is-on'))) await P.tapEl('.rg-wpn', 0);
  await P.tapTile(c1, r1);
  const tPlaced = Date.now();
  C.expect(await barUndo(), 'Undo again on the next placing');
  await P.wait(4200);
  C.expect(await barUndo(), `Undo still there after ${((Date.now() - tPlaced) / 1000).toFixed(1)} s`);
  await P.wait(1300);
  C.expect(!(await undoBtn()), `Undo gone after ${((Date.now() - tPlaced) / 1000).toFixed(1)} s`);
  // a second placing replaces the first one's Undo; the first can no longer be taken back
  const [c2, r2] = spots[3];
  await P.tapTile(c2, r2);
  await P.wait(100);
  const q = await F(() => window.__game.fight().takeBackQuote());
  C.expect(q.ok && q.kind === 'place' && (await towers()).includes(`gunner@${c2},${r2}`), `the Undo on offer is for the last tower (${q.kind}, tower ${q.tower})`);
  // the gold left pays no next tower: the weapon left the hand, and Undo is on the message line now
  C.log('Undo now in the', await P.undoWhere(), '| in the hand:', await placing());
  await P.tapUndo();
  C.expect((await towers()).length === 1, 'Undo takes back the last tower only');
  // the gold left (250 at the start) pays no third tower: the weapon left the hand by itself
  C.log('gold', await P.gold(), 'price', await price(), 'in the hand:', await placing());
  if (await placing()) await P.tapEl('.rg-bar-x');
  else { await F(() => window.__game.fight().addGold(500)); await P.tapEl('.rg-wpn', 0); C.expect(await placing(), 'a weapon in the hand again'); await P.tapEl('.rg-bar-x'); }
  C.expect(!(await placing()), 'Done ends placing');
  await holdStill(false);

  // ---------------------------------------------------------------- a weapon in the hand: six quick taps on free pads in the two top rows
  await F(() => window.__game.fight().addGold(50000));
  const topPads = await F(() => { const f = window.__game.fight(); const out = []; for (let r = 0; r < 2; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) out.push([c, r]); return out; });
  // spread over the row, the right end (where a button on the line would lie) included
  const six = topPads.length <= 6 ? topPads : [0, 1, 2, 3, 4, 5].map((i) => topPads[Math.round(i * (topPads.length - 1) / 5)]);
  await P.tapEl('.rg-wpn', 0);
  C.expect(!/^Gunner: /.test(await line()), `the second time the Gunner is taken its description does not show ("${await line()}")`);
  const n6 = (await towers()).length;
  let lineButton = false;
  for (const [c, r] of six) {
    await P.tapTile(c, r, 120);
    if (await P.has('.rg-line .rg-line-act')) lineButton = true;
  }
  const t6 = await towers();
  const got6 = six.filter(([c, r]) => t6.includes(`gunner@${c},${r}`)).length;
  C.expect(six.length === 6 && got6 === 6 && t6.length === n6 + 6, `six quick taps on free pads in the two top rows all place (${got6} of ${six.length}: ${six.map((p) => p.join(',')).join(' ')})`);
  C.expect(!lineButton, 'none of them met a button on the message line');
  C.expect(await barUndo(), 'Undo stays in the place bar');
  await P.shot('six-top-taps');
  await P.tapEl('.rg-bar-x');
  C.expect(await lineUndo(), 'Done: the weapon leaves the hand and Undo moves to the message line');
  await holdStill(false);

  // ---------------------------------------------------------------- the message line does not take taps meant for the board's top rows
  await F(() => window.__game.fight().addGold(5000));
  const top = await F(() => { const f = window.__game.fight(); for (let r = 0; r < 4; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) return [c, r]; return null; });
  if (top) {
    const topId = await L.placeRaw(P, 'beam', top[0], top[1]);
    await P.wait(200);
    await P.tapEl('.rg-wpn', 2); // a weapon in the hand: its line is shown at the top
    const lb = await P.box('.rg-line-in');
    const tp = await P.tile(top[0], top[1]);
    C.log(`line ${lb ? `${Math.round(lb.x)},${Math.round(lb.y)} ${Math.round(lb.width)}x${Math.round(lb.height)}` : 'none'}; the top tower at ${Math.round(tp.x)},${Math.round(tp.y)}`);
    const over = lb && tp.x > lb.x && tp.x < lb.x + lb.width && tp.y > lb.y && tp.y < lb.y + lb.height;
    await P.tapAt(tp.x, tp.y);
    await P.wait(200);
    const selId = await F(() => window.__game.view().raw().selected);
    C.expect(selId === topId, `a tap on a tower in the top row${over ? ', under the message line,' : ''} selects it (selected ${selId}, want ${topId})`);
    await P.shot('top-row-tap');
    await P.tapEl('.rg-c-x');
  } else C.fail('a free pad in the top rows for the message line test');

  // ---------------------------------------------------------------- dragging by touch
  await F(() => window.__game.fight().addGold(5000));
  const free = (await P.spots()).filter(([, r]) => r >= 3);
  const [dc, dr] = free[2];
  const p1 = await P.tile(dc, dr);
  let label = '', chip = false, zone = '';
  const n0 = (await towers()).length;
  await dragTo(0, p1.x, p1.y + L.LIFT, async () => {
    label = await P.text('.rg-plabel');
    zone = await P.text('.rg-back');
    chip = await P.has('.rg-drag');
    C.expect(!(await P.has('.rg-bar-x')), 'no Done while dragging');
    await P.shot('drag-over-pad');
    await P.layout('drag label');
  });
  C.expect(/^Gunner · [\d,]+ gold · reaches \d+ lane tiles?$/.test(label), `the label at the tower: "${label}"`);
  C.expect(/Bring it back here to cancel/.test(zone), `the zone over the tray: "${zone}"`);
  C.expect((await towers()).includes(`gunner@${dc},${dr}`) && (await towers()).length === n0 + 1, `the drop places on ${dc},${dr}`);
  C.expect(!(await placing()), 'placing is over after a drop');
  C.expect(await lineUndo(), 'a drop offers Undo on the message line (no weapon in the hand)');
  const pills = () => F(() => [...document.querySelectorAll('.rg-line .rg-line-in')].map((e) => ({ act: e.classList.contains('has-act') && !!e.querySelector('.rg-line-act') && /Undo/.test(e.innerText), t: e.querySelector('.rg-line-t')?.innerText.trim() || '' })));
  const ownWords = async (what) => {
    const ps = await pills();
    const a = ps.find((x) => x.act);
    C.expect(a && /^Gunner placed for [\d,]+ gold\.$/.test(a.t), `${what}: Undo keeps its own words ("${a && a.t}")`);
    return ps;
  };
  await ownWords('after the drop');
  // a newer plain message (an aim chosen on the new tower) shows as its own pill under the action line
  const dropped = (await P.towers()).find((t) => t.c === dc && t.r === dr);
  await P.tapTower(dropped.id, 200);
  await P.tapEl('.rg-c-aimb');
  await P.tapEl('.rg-c-aim > button', 2, 250);
  const ps = await ownWords('with a newer message');
  const under = ps.find((x) => !x.act);
  const order = await F(() => { const e = [...document.querySelectorAll('.rg-line .rg-line-in')].map((x) => x.getBoundingClientRect()); return e.length === 2 ? e[1].top >= e[0].bottom - 1 : null; });
  // (the newer message is the aim's, or one the fight sent a moment later, such as a cleared wave on a fast machine)
  C.expect(ps.length === 2 && under && under.t.trim().length > 0 && order === true, `the newer message is a pill under it ("${under && under.t}")`);
  await P.shot('undo-and-newer-message');
  await P.layout('two pills');
  await P.tapEl('.rg-c-x');

  // over the tray: "Let go to put it back", nothing placed
  const b3 = await P.box('.rg-wpn', 3);
  const n2 = (await towers()).length;
  let hot = '';
  await dragTo(1, b3.x + b3.width / 2, b3.y + 8, async () => { hot = await P.text('.rg-back.is-hot'); await P.shot('drag-over-tray'); });
  C.expect(/Let go to put it back/.test(hot), `over the tray: "${hot}"`);
  C.expect((await towers()).length === n2 && !(await placing()), 'letting go over the tray places nothing and ends the drag');
  C.log('line after:', await line());
  if (await lineUndo()) { await ownWords('after a drag put back'); await P.shot('undo-and-put-back'); }

  // off a pad: "Not here: use a lit pad", nothing placed
  // a point on the board farther than the snap (1.3 tiles) from every free pad, in the stage's middle rows
  const off = await F(() => {
    const f = window.__game.fight(); const v = window.__game.view();
    const st = document.querySelector('.rg-stage').getBoundingClientRect();
    const freeD = (x, y) => { let d = 1e9; for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) d = Math.min(d, Math.hypot(c + 0.5 - x, r + 0.5 - y)); return d; };
    let best = null;
    for (let y = 1; y < f.rows - 0.5; y += 0.25) for (let x = 0.25; x < f.cols; x += 0.25) {
      const p = v.clientOf(x, y);
      if (p.y < st.top + 60 || p.y > st.bottom - 12 || p.x < st.left + 10 || p.x > st.right - 10) continue;
      const d = freeD(x, y);
      if (d > 1.45 && (!best || d > best.d)) best = { x: p.x, y: p.y, d, bx: x, by: y };
    }
    return best;
  });
  C.log('a point far from free pads:', JSON.stringify(off));
  let bad = '';
  if (!off) throw new Error('no point far from the free pads');
  await dragTo(1, off.x, off.y + L.LIFT, async () => { bad = await P.text('.rg-plabel.is-bad'); await P.shot('drag-off-pad'); });
  C.log('off a pad:', bad || '(no label)', '| line:', await line());
  C.expect(/Not here: use a lit pad/.test(bad), `off a pad the label says: "${bad}"`);
  C.expect((await towers()).length === n2 && !(await placing()), 'letting go off a pad places nothing');

  // a drop on the lane takes the nearest free pad
  const lane = await F(() => { const f = window.__game.fight(); for (let r = 4; r < f.rows - 2; r++) for (let c = 1; c < f.cols - 1; c++) if (!f.buildable(c, r)) return [c, r]; return [0, 0]; });
  const pl = await P.tile(lane[0], lane[1]);
  const n3 = (await towers()).length;
  await dragTo(1, pl.x, pl.y + L.LIFT);
  const t3 = await towers();
  C.expect(t3.length === n3 + 1 && t3[t3.length - 1].startsWith('cannon@'), `a drop on the lane at ${lane} lands on the nearest free pad (${t3[t3.length - 1]})`);

  // onto a taken pad: never two towers on one pad
  const n4 = (await towers()).length;
  await dragTo(2, p1.x, p1.y + L.LIFT);
  const t4 = await towers();
  C.expect(!t4.slice(n4).some((t) => t.endsWith(`@${dc},${dr}`)) && new Set(t4.map((t) => t.split('@')[1])).size === t4.length, `never two towers on one pad (${t4.slice(n4).join(' ') || 'nothing placed'})`);

  // no gold: the drag does not start, the reason is said
  await F(() => { const f = window.__game.fight(); f.addGold(-f.gold); });
  await P.wait(200);
  const n5 = (await towers()).length;
  const p5 = await P.tile(free[6][0], free[6][1]);
  await dragTo(5, p5.x, p5.y + L.LIFT);
  const why = await line();
  C.expect((await towers()).length === n5 && !(await placing()), `without gold nothing is dragged or placed ("${why}")`);
  await P.tapEl('.rg-wpn', 5);
  C.expect(!(await placing()), 'without gold a tap does not put a weapon in the hand');

  // ---------------------------------------------------------------- moving by tap: at once, with Undo
  await F(() => window.__game.fight().addGold(5000));
  await holdStill(true);
  const mover = (await P.towers()).find((t) => t.c === dc && t.r === dr);
  await P.tapTower(mover.id);
  await P.tapEl('.rg-c2 > button:nth-child(5)');
  const mbar = await P.text('.rg-bar');
  C.expect(/^Move Gunner · [\d,]+ gold/.test(mbar) && /Cancel/.test(mbar), `the move bar: "${mbar}"`);
  await P.shot('move-bar');
  await P.tapEl('.rg-bar-x');
  C.expect(!(await placing()) && (await F((id) => window.__game.view().raw().selected === id, mover.id)), 'Cancel ends moving; the tower stays selected');
  await P.tapEl('.rg-c2 > button:nth-child(5)');
  await holdStill(true); // the Move button closes the skills, which resyncs the pause: hold the fight still again
  const fee = await F(([id, c, r]) => { const f = window.__game.fight(); const q = f.moveQuote ? f.moveQuote(id, c, r) : null; return q ? q.cost : null; }, [mover.id, mover.c, mover.r]);
  const dest = (await P.spots()).filter(([, r]) => r >= 3).find(([c, r]) => Math.hypot(c - mover.c, r - mover.r) > 2);
  gold0 = await P.gold();
  await P.tapTile(dest[0], dest[1]);
  let mv = await F((id) => { const t = window.__game.fight().tower(id); return t && [t.c, t.r]; }, mover.id);
  const paid = gold0 - (await P.gold());
  C.expect(mv[0] === dest[0] && mv[1] === dest[1], `one tap moves the tower at once (${mover.c},${mover.r} -> ${mv})`);
  C.expect(fee === null ? paid > 0 : Math.abs(paid - fee) < 1e-6, `the move cost ${paid} (quote ${fee})`);
  C.expect(await lineUndo(), `Undo for the move on the message line: "${await line()}"`);
  C.expect(/moved for [\d,]+ gold/.test(await P.text('.rg-line .rg-line-in.has-act')), `with its own words: "${await P.text('.rg-line .rg-line-in.has-act')}"`);
  await P.shot('moved-undo');
  await P.tapUndo();
  mv = await F((id) => { const t = window.__game.fight().tower(id); return t && [t.c, t.r]; }, mover.id);
  C.expect(mv[0] === mover.c && mv[1] === mover.r && Math.abs((await P.gold()) - gold0) < 1e-6, `Undo: back on ${mv} and the fee back (gold ${await P.gold()}, was ${gold0})`);
  await holdStill(false);
  await P.layout('board');
  C.expect((await F(() => window.__game.fight().started)), 'the first tower started the fight');
  await desk();
});


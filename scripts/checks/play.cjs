// The tower's card and its skills in a fight (QA build): towers placed by tap, the marks on towers (the fight's
// data and towerNeeds as the board's view holds them), the card's six buttons and their sizes, Skills opening the
// drawer with the fight going on, the drawer's tabs, lanes by tap and by the plus held, the gold frame, a form and
// its upgrades, a second weapon and its bar, a synergy, Next, Aim (the usual three, All nine, "also set my
// other"), the last aim taken by a new tower, Train +1 by tap and by hold, Max, the gold button's sheet with both
// ways of training every tower (the sums shown equal what is spent), Copy build and "Start this tower over"
// behind More, Sell with its question, the board lifting under the drawer.
//   PORT=8966 CHECK_SHOTS=/tmp/shots node scripts/checks/play.cjs 390 590
const L = require('./lib.cjs');
const C = L.checker('play');

L.run(C, async () => {
  const P = await L.phone(C);
  const { page } = P;
  const F = P.F;
  const tw = (id) => F((id) => { const t = window.__game.fight().tower(id); return t && { id: t.id, w: t.weapon, level: t.level, free: t.pointsFree, ranks: t.build.ranks, sec: t.build.secondary ?? null, spec: t.sheet.spec?.keystoneName ?? null, syn: t.sheet.synergy?.name ?? null, aim: t.targeting, c: t.c, r: t.r }; }, id);
  /** What the board's marks show for a tower: the needs the view holds (towerNeeds, asked by the renderer). */
  const marks = (id) => F((id) => { const v = window.__game.view().raw(); const e = v.tvs && v.tvs.get(id); return e ? e.nd : undefined; }, id);
  const pause = (p) => F((p) => window.__game.fight().setPaused(p), p);
  const sel = () => F(() => { const c = document.querySelector('.rg-tc'); return c ? c.getAttribute('aria-label') : null; });
  const open = () => F(() => !!document.querySelector('.sk-drawer'));
  const tabOn = () => P.text('.sk-tab.is-on');
  const c2 = (i) => `.rg-c2 > button:nth-child(${i})`;

  await L.start(P);
  await L.play(P);
  await F(() => window.__game.fight().addGold(20000));
  const spots = await P.spots();
  C.log('pads by the lane:', spots.length);

  // ---------------------------------------------------------------- placing by tap: two Gunners and a Cannon
  // pads clear of the top rows (the message line lies there): one in the middle, one low on the board
  const nRows = await F(() => window.__game.fight().rows);
  const mid = spots.filter(([, r]) => r >= 4 && r <= nRows / 2);
  const low = spots.filter(([, r]) => r >= nRows - 3);
  const want = [['gunner', 0, mid[0]], ['gunner', 0, low[0]], ['cannon', 1, mid[Math.min(mid.length - 1, 4)]]];
  for (const [w, k, [c, r]] of want) {
    if (!(await P.has('.rg-wpn.is-on'))) await P.tapEl('.rg-wpn', k);
    else if ((await F(() => document.querySelector('.rg-wpn.is-on').dataset.w)) !== w) await P.tapEl('.rg-wpn', k);
    await P.tapTile(c, r);
  }
  await P.wait(200);
  if (await P.has('.rg-bar-x')) await P.tapEl('.rg-bar-x');
  const ts = await P.towers();
  C.expect(ts.map((t) => t.w).join(',') === 'gunner,gunner,cannon', `three towers placed by tap: ${ts.map((t) => `${t.w}@${t.c},${t.r}`).join(' ')}`);
  const [g1, g2, cn] = ts.map((t) => t.id);
  await P.layout('board');

  // ---------------------------------------------------------------- the marks: the board holds towerNeeds for every tower
  await P.wait(700);
  for (const t of ts) {
    const m = await marks(t.id);
    C.expect(m && m.points === t.free && m.any === (t.free > 0), `marks of ${t.w} ${t.id}: points ${m && m.points} = free ${t.free}, choice ${m && m.choice}`);
  }
  await F((id) => window.__game.fight().setLevel(id, 12), g1);
  await P.wait(800);
  let m = await marks(g1);
  C.expect(m && m.points === 12 && m.choice === 'form' && m.reason === 'Form ready' && m.tab === 'form', `level 12: the mark has the star (choice ${m && m.choice}, ${m && m.points} points, tab ${m && m.tab})`);
  C.expect(!(await P.has('.rg-chip')), 'no points button in the corner');

  // ---------------------------------------------------------------- the card
  const canvas0 = await P.box('canvas');
  const dock0 = await P.box('.rg-dock');
  await P.tapTower(g1);
  await P.wait(250);
  C.expect(/Gunner/.test((await sel()) || ''), `a tap on the tower shows its card (${await sel()})`);
  const canvas1 = await P.box('canvas');
  const dock1 = await P.box('.rg-dock');
  C.expect(Math.abs(dock1.height - dock0.height) < 0.6 && Math.abs(canvas1.y - canvas0.y) < 0.6 && Math.abs(canvas1.height - canvas0.height) < 0.6,
    `the card is as tall as the dock (${dock0.height.toFixed(1)} -> ${dock1.height.toFixed(1)}); the board does not move`);
  const row = await F(() => [...document.querySelectorAll('.rg-c2 > button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\s+/g, ' ').trim(), cls: b.className, x: r.x, w: r.width, h: r.height, right: r.right }; }));
  C.log('row 2:', row.map((b) => `${b.t} ${Math.round(b.w)}x${Math.round(b.h)}`).join(' | '));
  const names = ['Skills', 'Train', 'Max', 'Aim', 'Move', 'Sell'];
  C.expect(row.length === 6 && names.every((n, i) => row[i] && row[i].t.includes(n)), `six buttons in this order: ${names.join(', ')}`);
  C.expect(row.every((b) => b.w >= 43.5 && b.h >= 43.5 && b.right <= P.W + 0.5 && b.x >= -0.5), 'all six at least 44 x 44 and inside the screen');
  C.expect(row[0] && row[0].w > row[1].w + 30 && row.slice(1).every((b) => Math.abs(b.w - row[1].w) < 1.5), `Skills is the wide one (${Math.round(row[0]?.w)} px), the other five the same width (${Math.round(row[1]?.w)} px)`);
  C.expect(/Form ready/.test(row[0]?.t || '') && /rg-gold/.test(row[0]?.cls || ''), `Skills is gold with the reason: "${row[0]?.t}"`);
  const headBtns = await F(() => [...document.querySelectorAll('.rg-c1 button')].map((b) => { const r = b.getBoundingClientRect(); return `${b.className.split(' ').pop()} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
  C.log('row 1:', headBtns.join(' | '));
  C.expect(await P.has('.rg-c-next'), 'Next shows: other towers have something to spend');
  C.expect(!(await P.has('.rg-wv')) && !(await P.has('.rg-bar-go')), 'the wave bar and Call now are hidden while the card is up');
  await P.shot('card-form-ready');
  await P.layout('card');

  // ---------------------------------------------------------------- Skills: the drawer, the fight goes on
  const t0 = await F(() => window.__game.fight().time);
  await P.tapEl('.rg-c-skl');
  await P.wait(500);
  C.expect(await open(), 'Skills opens the drawer');
  C.expect((await tabOn()).startsWith('Form'), `the drawer opens on Form when a form is ready ("${await tabOn()}")`);
  const dr = await P.box('.sk-drawer');
  const card = await P.box('.rg-dock');
  C.expect(dr && Math.abs(dr.height - 280) < 2 && Math.abs(dr.y + dr.height - card.y) < 2, `the drawer is 280 px tall and sits on the card (${dr && Math.round(dr.height)} px, gap ${dr && Math.round(card.y - dr.y - dr.height)})`);
  C.expect(/Close/.test(await P.text('.rg-c-skl')), `Skills reads "${await P.text('.rg-c-skl')}"`);
  await P.wait(700);
  const t1 = await F(() => window.__game.fight().time);
  C.expect(!(await F(() => window.__game.fight().paused)) && t1 > t0 + 0.3, `the fight goes on with the drawer open (fight time ${t0.toFixed(1)} -> ${t1.toFixed(1)})`);
  C.expect(await P.visible('.rg-hud'), 'the top bar stays in view');
  const tabs = await F(() => [...document.querySelectorAll('.sk-tab')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\s+/g, ' '), w: r.width, h: r.height }; }));
  C.log('tabs:', tabs.map((t) => `${t.t} ${Math.round(t.w)}x${Math.round(t.h)}`).join(' | '));
  C.expect(tabs.length === 5 && /Lanes/.test(tabs[0].t) && /Form/.test(tabs[1].t) && /2nd weapon/.test(tabs[2].t) && /Element/.test(tabs[3].t) && /More/.test(tabs[4].t), 'four tabs and More');
  C.expect(tabs.every((t) => t.h >= 43.5 && t.w >= 43.5), 'every tab at least 44 x 44');
  C.expect(await F(() => { const b = document.querySelector('.sk-body'); return b && b.scrollHeight <= b.clientHeight + 1; }), 'the drawer does not scroll (Form)');
  await P.shot('drawer-form');
  await P.layout('drawer form');

  // a form, then its upgrades
  await P.tapEl('.sk-form', 1);
  await P.tapEl('.sk-take');
  let x = await tw(g1);
  C.expect(!!x.spec, `the form is taken from the drawer: ${x.spec}`);
  C.expect(/Form/.test(await tabOn()), 'the drawer stays on Form after the take');
  const ups = await page.locator('.sk-bar').count();
  C.expect(ups >= 3, `the form's upgrades are bars (${ups})`);
  for (let i = 0; i < Math.min(3, ups); i++) await P.tapEl('.sk-bar', i);
  x = await tw(g1);
  C.log('after the form and three upgrade steps: free', x.free);
  await P.shot('drawer-upgrades');

  // ---------------------------------------------------------------- Lanes: a tap is one step, a hold repeats, the gold frame
  await P.tapEl('.sk-tab', 0);
  C.expect((await tabOn()).startsWith('Lanes'), 'the Lanes tab');
  const lanes = await F(() => [...document.querySelectorAll('.sk-bar')].map((b) => { const r = b.getBoundingClientRect(); return { h: r.height, gold: b.classList.contains('is-gold'), t: b.innerText.replace(/\s+/g, ' ') }; }));
  C.expect(lanes.length === 4 && lanes.every((l) => l.h >= 43.5), `four lane rows at least 44 px tall (${lanes.map((l) => Math.round(l.h)).join(', ')})`);
  C.expect(lanes.filter((l) => l.gold).length === 1, 'one lane row has the gold frame');
  C.expect(await F(() => { const b = document.querySelector('.sk-body'); return b && b.scrollHeight <= b.clientHeight + 1; }), 'the drawer does not scroll (Lanes)');
  const sum = (r) => Object.entries(r).filter(([k]) => /lane|power|speed|reach|spread/i.test(k)).reduce((a, [, v]) => a + v, 0);
  let before = await tw(g1);
  await P.tapEl('.sk-bar', 1);
  let after = await tw(g1);
  C.expect(after.free === before.free - 1, `a tap on the second lane buys one step (free ${before.free} -> ${after.free})`);
  const goldRow = await F(() => [...document.querySelectorAll('.sk-bar')].findIndex((b) => b.classList.contains('is-gold')));
  C.expect(goldRow === 1, `the gold frame moves to the lane bought last (row ${goldRow})`);
  before = after;
  await P.holdEl('.sk-bar', 1300, 0);
  after = await tw(g1);
  const held = before.free - after.free;
  C.expect(held >= 3, `holding the first lane's plus for 1.3 s buys several steps (${held})`);
  C.log('ranks now', JSON.stringify(after.ranks), 'lanes total', sum(after.ranks));
  await P.shot('drawer-lanes');
  await P.layout('drawer lanes');

  // ---------------------------------------------------------------- the board lifts under the drawer
  // the second Gunner stands low on the board: with its drawer open the board lifts so that it shows above it
  const lowId = g2;
  await P.tapEl('.rg-c-skl'); // close
  await P.wait(300);
  const lowPt0 = await P.towerPoint(lowId);
  await P.tapTower(lowId);
  await P.wait(200);
  C.expect(/Gunner/.test((await sel()) || ''), 'the low Gunner\'s card');
  await P.tapEl('.rg-c-skl');
  await P.wait(800);
  const lifted = await F(() => window.__game.view().lifted());
  const lowNow = await P.towerPoint(lowId);
  const drTop2 = (await P.box('.sk-drawer'))?.y ?? 0;
  C.log(`lifted ${lifted.toFixed(1)} px; the tower's ground point ${Math.round(lowPt0.y)} -> ${Math.round(lowNow.y)}, the drawer's top ${Math.round(drTop2)}`);
  C.expect(lowPt0.y + 22 > drTop2, 'the low tower would be under the drawer');
  C.expect(lifted > 10 && lowNow.y < drTop2, `the board lifts: the tower shows above the drawer (lift ${lifted.toFixed(1)} px)`);
  await P.shot('lifted');
  // the cannon, if it shows between the top bar and the drawer, is selected by a tap there: the drawer follows
  const cPt = await P.towerPoint(cn);
  const stTop = (await P.box('.rg-stage')).y;
  if (cPt.y > stTop + 50 && cPt.y < drTop2 - 10) {
    await P.tapTower(cn);
    await P.wait(500);
    C.expect(await F((id) => window.__game.view().raw().selected === id, cn), 'a tap on the lifted board selects the tower under the finger');
    C.expect(await open() && /Cannon/.test(await F(() => document.querySelector('.sk-drawer').getAttribute('aria-label'))), 'the drawer follows the selection');
  }
  const curSel = await F(() => window.__game.view().raw().selected);
  // Skills (now "Close") closes the drawer; the board slides back
  await P.tapEl('.rg-c-skl');
  await P.wait(600);
  C.expect(!(await open()), 'Skills (now "Close") closes the drawer');
  C.expect((await F(() => window.__game.view().lifted())) < 0.5, `the board slides back when the drawer closes (${(await F(() => window.__game.view().lifted())).toFixed(1)} px)`);
  // a tap on the tower again closes the card
  await P.tapTower(curSel);
  await P.wait(300);
  C.expect(!(await P.has('.rg-tc')), `a tap on the selected tower closes its card (now: ${await sel()})`);
  if (await P.has('.rg-tc')) await P.shot('tap-selected');

  // ---------------------------------------------------------------- Next: the nearest other tower with something to spend; the drawer follows
  await P.tapTower(g1);
  await P.wait(200);
  await P.tapEl('.rg-c-skl');
  await P.wait(300);
  // the nearest other tower with something to spend (no elements here: points only), the older one on a tie
  const expectNext = await F((from) => {
    const f = window.__game.fight(); const h = f.tower(from); let best = null, bd = Infinity;
    for (const t of f.towers) { if (t.id === from || t.pointsFree <= 0) continue; const d = Math.hypot(t.x - h.x, t.y - h.y); if (d < bd - 1e-9) { bd = d; best = t.id; } }
    return best;
  }, g1);
  if (await P.has('.rg-c-next')) {
    await P.tapEl('.rg-c-next');
    await P.wait(400);
    const nowSel = await F(() => { const s = document.querySelector('.rg-tc'); return s ? s.getAttribute('aria-label') : null; });
    const selId = await F(() => { const v = window.__game.view().raw(); return v.selected ?? null; });
    C.expect(selId === expectNext, `Next selects the nearest other tower with points (${selId}, expected ${expectNext}; card "${nowSel}")`);
    C.expect(await open(), 'Next keeps the drawer open');
    const nd = await marks(expectNext);
    C.expect(nd && (await tabOn()).toLowerCase().startsWith({ lanes: 'lanes', form: 'form', second: '2nd', element: 'element' }[nd.tab]), `the drawer opens on that tower's tab (${nd && nd.tab}: "${await tabOn()}")`);
  } else C.fail('Next shows on a tower while others have points');
  await P.shot('next');

  // ---------------------------------------------------------------- the second weapon and a synergy (level 40)
  await P.tapTower(g1);
  await P.wait(200);
  if (!(await open())) await P.tapEl('.rg-c-skl');
  await F((id) => window.__game.fight().setLevel(id, 40), g1);
  await P.wait(500);
  await P.tapEl('.sk-tab', 2);
  C.expect(/2nd/.test(await tabOn()), 'the 2nd weapon tab');
  const chips = await page.locator('.sk-chip').count();
  C.expect(chips === 6, `six weapons offered as second weapon (${chips})`);
  await P.tapEl('.sk-chip', 2);
  await P.shot('second-pick');
  await P.tapEl('.sk-take');
  x = await tw(g1);
  C.expect(!!x.sec, `a second weapon is added: ${x.sec}`);
  const secBars = await page.locator('.sk-bar').count();
  if (secBars) { for (let i = 0; i < 5; i++) await P.tapEl('.sk-bar', 0); }
  C.log('pairing bar steps bought:', JSON.stringify((await tw(g1)).ranks).slice(0, 200));
  const synChips = await page.locator('.sk-chip').count();
  if (synChips >= 2) {
    await P.tapEl('.sk-chip', 1);
    await P.tapEl('.sk-take');
    x = await tw(g1);
    C.expect(!!x.syn, `a synergy is taken: ${x.syn}`);
    if (await P.has('.sk-bar')) for (let i = 0; i < 3; i++) await P.tapEl('.sk-bar', (await page.locator('.sk-bar').count()) - 1);
  } else C.fail(`the synergy chips show at level 40 with a second weapon (${synChips})`);
  await P.shot('second-synergy');
  await P.layout('drawer second');
  C.expect(await F(() => { const b = document.querySelector('.sk-body'); return b && b.scrollHeight <= b.clientHeight + 1; }), 'the drawer does not scroll (2nd weapon)');

  // ---------------------------------------------------------------- More: Copy build onto the second Gunner, then "Start this tower over"
  await F((id) => window.__game.fight().setLevel(id, 40), g2);
  await P.tapEl('.rg-c-x');
  await P.tapTower(g2);
  await P.wait(200);
  await P.tapEl('.rg-c-skl');
  await P.tapEl('.sk-more');
  C.expect(/More/.test(await tabOn()), 'the More tab');
  await P.shot('more');
  await P.tapEl('.sk-take.sk-wide', 0);
  await P.wait(400);
  C.expect(await P.has('.rg-screens'), 'More opens the full tower page');
  try {
    const tapIn = async (s) => { const l = page.locator(s).first(); await l.scrollIntoViewIfNeeded(); await P.tapEl(s); };
    if (await P.has('.rp-tab.is-tower')) await tapIn('.rp-tab.is-tower');
    await tapIn('.rp-copybtn');
    await tapIn('.rp-cp-row');
    await P.shot('copy-plan');
    await tapIn('.rp-cp .rp-btn-gold');
    await P.wait(300);
    const same = await F(([a, b]) => { const f = window.__game.fight(); const A = f.tower(a), B = f.tower(b); return { a: A.build.ranks, b: B.build.ranks, bs: B.build.secondary, as: A.build.secondary }; }, [g1, g2]);
    const diff = Object.keys({ ...same.a, ...same.b }).filter((k) => (same.a[k] ?? 0) !== (same.b[k] ?? 0));
    C.expect(same.bs === same.as && diff.length === 0, `Copy build gives the second Gunner the same build (second weapon ${same.bs}, differs in ${diff.length})`);
    await tapIn('.rp-head .rp-icon');
    await P.wait(300);
  } catch (e) { C.fail('Copy build: ' + e.message.split('\n')[0]); }
  C.expect(!(await P.has('.rg-screens')) && (await open()), 'closing the full page goes back to the drawer');
  if (!(/More/.test(await tabOn()))) await P.tapEl('.sk-more');
  const spentB = (await tw(g2)).free;
  await P.tapEl('.sk-take.sk-wide', 1);
  C.expect(await P.has('.sk-ask'), '"Start this tower over" asks first');
  await P.shot('reset-ask');
  await P.tapEl('.sk-ask .sk-take.is-danger');
  x = await tw(g2);
  C.expect(x.free > spentB && !x.sec, `started over: every point back (free ${spentB} -> ${x.free}), no second weapon`);

  // ---------------------------------------------------------------- Aim: the usual three, All nine, also set my other
  await P.tapEl('.rg-c-skl'); // close the drawer
  await P.wait(300);
  await P.tapEl(c2(4));
  const aimRow = await F(() => [...document.querySelectorAll('.rg-c-aim > button')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\s+/g, ' ').trim(), w: r.width, h: r.height }; }));
  C.log('aim row:', aimRow.map((b) => `${b.t || 'back'} ${Math.round(b.w)}x${Math.round(b.h)}`).join(' | '));
  C.expect(aimRow.length === 5 && /First/.test(aimRow[1].t) && /Weakest/.test(aimRow[2].t) && /Fastest/.test(aimRow[3].t) && /All/.test(aimRow[4].t), 'Gunner: back, First, Weakest, Fastest, All nine');
  C.expect(aimRow.every((b) => b.w >= 43.5 && b.h >= 43.5), 'the aim row\'s buttons are at least 44 x 44');
  await P.shot('aim-row');
  await P.tapEl('.rg-c-aim > button', 2);
  x = await tw(g2);
  C.expect(x.aim === 'weak' && !(await P.has('.rg-c-aim')), `Weakest is set and row 2 comes back (${x.aim})`);
  C.expect(/Weak/.test(await P.text('.rg-c-aimb')), `the Aim button shows the mode: "${await P.text('.rg-c-aimb')}"`);
  await P.tapEl('.rg-c-aimb');
  await P.tapEl('.rg-c-aim > button', 4);
  await P.wait(400);
  const nine = await page.locator('.rg-nine-b').count();
  C.expect(nine === 9 && (await open()), `All nine opens the grid of nine in the drawer (${nine})`);
  const also = await P.text('.rg-nine-also');
  C.expect(/Also set my other Gunner/.test(also), `the switch: "${also}"`);
  await P.shot('aim-nine');
  await P.layout('aim nine');
  await P.tapEl('.rg-nine-also');
  C.expect(await F(() => document.querySelector('.rg-nine-also')?.getAttribute('aria-checked') === 'true'), 'the switch turns on');
  const strongI = await F(() => [...document.querySelectorAll('.rg-nine-b')].findIndex((b) => /Strongest/.test(b.innerText)));
  await P.tapEl('.rg-nine-b', strongI);
  await P.wait(300);
  const aims = await F(([a, b]) => [window.__game.fight().tower(a).targeting, window.__game.fight().tower(b).targeting], [g1, g2]);
  C.expect(aims[0] === 'strong' && aims[1] === 'strong', `Strongest with "also set my other": both Gunners aim at the strongest (${aims.join(', ')})`);
  C.expect(!(await open()), 'a tap in the grid closes the drawer');
  // crowd is refused for a Gunner (the grid keeps its shape)
  // a new Gunner takes the last aim
  await P.tapEl('.rg-c-x');
  const pads = await P.spots();
  await P.tapEl('.rg-wpn', 0);
  const pad3 = pads.filter(([, r]) => r >= 4)[3];
  await P.tapTile(pad3[0], pad3[1]);
  await P.wait(400);
  if (await P.has('.rg-bar-x')) await P.tapEl('.rg-bar-x');
  const g3 = (await P.towers()).slice(-1)[0];
  await P.wait(200);
  C.expect(g3.w === 'gunner' && (await tw(g3.id)).aim === 'strong', `a new Gunner starts on the last aim chosen (${(await tw(g3.id)).aim})`);
  // the Cannon's usual three
  await P.tapTower(cn);
  await P.wait(200);
  await P.tapEl('.rg-c-aimb');
  const cAim = await F(() => [...document.querySelectorAll('.rg-c-aim > button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
  C.expect(/Crowd/.test(cAim[1]) && /First/.test(cAim[2]) && /Armoured/.test(cAim[3]), `Cannon: Crowd, First, Armoured (${cAim.slice(1, 4).join(', ')})`);
  await P.tapEl('.rg-c-back');

  // ---------------------------------------------------------------- Train +1 by tap and by hold, Max (paused with the top bar's
  // button, so that no kill pays gold in between: the sums are exact). The pause card covers the board, not the card.
  await P.tapEl('button[aria-label="Pause"]');
  await P.wait(150);
  C.expect(await F(() => window.__game.fight().paused), 'paused');
  C.expect(await P.has('.rg-tc'), 'the card stays under the pause');
  let g0 = await P.gold();
  let lv0 = (await tw(cn)).level;
  const q1 = await F((id) => window.__game.fight().trainQuote(id, 1), cn);
  C.expect((await P.text(c2(2))).includes(String(q1.cost)) || /k/.test(await P.text(c2(2))), `Train +1 shows its price ${q1.cost}: "${await P.text(c2(2))}"`);
  await P.tapEl(c2(2));
  let g1v = await P.gold();
  let lv1 = (await tw(cn)).level;
  C.expect(lv1 === lv0 + 1 && Math.abs(g0 - g1v - q1.cost) < 1e-6, `Train +1 by tap: level ${lv0} -> ${lv1}, gold ${g0 - g1v} = ${q1.cost}`);
  await P.holdEl(c2(2), 1400);
  const lv2 = (await tw(cn)).level;
  C.expect(lv2 >= lv1 + 3, `Train held 1.4 s keeps training (${lv1} -> ${lv2})`);
  const qm = await F((id) => window.__game.fight().trainQuote(id, 'max'), cn);
  const maxT = await P.text(c2(3));
  C.expect(maxT.includes(`+${qm.levels}`), `Max shows +${qm.levels}: "${maxT}"`);
  g0 = await P.gold();
  await P.tapEl(c2(3));
  const lv3 = (await tw(cn)).level;
  g1v = await P.gold();
  C.expect(lv3 === lv2 + qm.levels && Math.abs(g0 - g1v - qm.cost) < 1e-6, `Max: +${lv3 - lv2} levels for ${g0 - g1v} gold (quote ${qm.levels} for ${qm.cost})`);
  await F(() => { const f = window.__game.fight(); f.addGold(-f.gold + 5); });
  await P.wait(250);
  C.expect(/no gold/.test(await P.text(c2(3))), `Max is dimmed with "no gold" when fewer than two levels are paid: "${await P.text(c2(3))}"`);
  await P.shot('train-max');

  // ---------------------------------------------------------------- the gold button's sheet: train every tower, both ways
  await F(() => window.__game.fight().addGold(3000));
  await P.tapEl('.rg-c-x');
  await P.tapEl('.rg-goldbtn');
  C.expect(await P.has('.rg-goldsheet'), 'the gold button opens the sheet "Train every tower" (paused)');
  await P.shot('gold-sheet');
  await P.layout('gold sheet');
  const sheet = async () => F(() => [...document.querySelectorAll('.rg-gs-b')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.replace(/\s+/g, ' '), sum: +(b.querySelector('strong')?.innerText.replace(/[^\d]/g, '') || 0), h: r.height, w: r.width }; }));
  let rows = await sheet();
  C.log('sheet:', rows.map((r) => r.t).join(' || '));
  C.expect(rows.length === 2 && /one level/.test(rows[0].t) && /as far as the gold goes/.test(rows[1].t), 'both ways are offered');
  C.expect(rows.every((r) => r.h >= 43.5), 'both rows at least 44 px tall');
  const qe = await F(() => window.__game.fight().trainAllQuote('each'));
  const lvBefore = await F(() => window.__game.fight().towers.map((t) => t.level));
  g0 = await P.gold();
  C.expect(rows[0].sum === qe.cost, `"one level each" shows ${rows[0].sum} = the quote ${qe.cost}`);
  await P.tapEl('.rg-gs-b', 0);
  g1v = await P.gold();
  const lvAfter = await F(() => window.__game.fight().towers.map((t) => t.level));
  const gained = lvAfter.map((l, i) => l - lvBefore[i]);
  C.expect(Math.abs(g0 - g1v - rows[0].sum) < 1e-6, `one level each: spent ${g0 - g1v} = shown ${rows[0].sum}`);
  C.expect(gained.every((d) => d <= 1) && gained.reduce((a, b) => a + b, 0) === qe.levels, `one level each: levels ${gained.join(',')} (quote ${qe.levels})`);
  C.expect(!(await P.has('.rg-goldsheet')), 'the sheet closes after training');
  await F(() => window.__game.fight().addGold(4000));
  await P.tapEl('.rg-goldbtn');
  rows = await sheet();
  const qg = await F(() => window.__game.fight().trainAllQuote('gold'));
  g0 = await P.gold();
  C.expect(rows[1].sum === qg.cost, `"as far as the gold goes" shows ${rows[1].sum} = the quote ${qg.cost}`);
  await P.tapEl('.rg-gs-b', 1);
  g1v = await P.gold();
  C.expect(Math.abs(g0 - g1v - rows[1].sum) < 1e-6 && g1v < qg.next + 1e-6, `as far as the gold goes: spent ${g0 - g1v} = shown ${rows[1].sum}; left ${g1v} < next step ${qg.next}`);
  await P.wait(400);
  C.log('message line:', await P.text('.rg-line'));
  // the sheet closes when a tower is selected (resumed: the board takes taps again)
  await P.tapEl('button[aria-label="Resume"]');
  await P.tapEl('.rg-goldbtn');
  C.expect(await P.has('.rg-goldsheet'), 'the sheet opens while the fight goes on');
  await P.tapTower(g1);
  await P.wait(200);
  C.expect(!(await P.has('.rg-goldsheet')), 'the sheet closes when a tower is selected');

  // ---------------------------------------------------------------- Sell with its question (paused: the refund is exact)
  await P.tapTower(g3.id);
  await P.wait(200);
  await P.tapEl('button[aria-label="Pause"]');
  const sv = await F((id) => window.__game.fight().sellValue(id), g3.id);
  await P.tapEl(c2(6));
  const q = await P.text('.rg-c-confirm');
  C.expect(/Sell Gunner for/.test(q) && /levels and points are lost/.test(q), `Sell asks in place: "${q}"`);
  await P.shot('sell-ask');
  const ask = await F(() => [...document.querySelectorAll('.rg-c-confirm button')].map((b) => { const r = b.getBoundingClientRect(); return `${b.innerText} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
  C.log('sell row:', ask.join(' | '));
  await P.tapEl('.rg-c-confirm .rg-cyan');
  C.expect(!(await P.has('.rg-c-confirm')) && (await tw(g3.id)), 'Keep keeps the tower');
  await P.tapEl(c2(6));
  g0 = await P.gold();
  await P.tapEl('.rg-c-confirm .rg-danger');
  g1v = await P.gold();
  C.expect(!(await tw(g3.id)) && Math.abs(g1v - g0 - sv) < 1e-6 && !(await P.has('.rg-tc')), `Sell: the tower goes, +${g1v - g0} gold (${sv}), the card goes`);
  await P.tapEl('button[aria-label="Resume"]');

  // ---------------------------------------------------------------- nothing to spend: plain Skills, no star on the marks
  await F(() => window.__game.fight().addGold(5000));
  const free2 = (await P.spots()).filter(([, r]) => r >= 4);
  await P.tapEl('.rg-wpn', 4);
  await P.tapTile(free2[2][0], free2[2][1]);
  await P.wait(300);
  if (await P.has('.rg-bar-x')) await P.tapEl('.rg-bar-x');
  const arc = (await P.towers()).slice(-1)[0];
  await P.tapTower(arc.id);
  await P.wait(200);
  await P.tapEl('.rg-c-skl');
  await P.tapEl('.sk-tab', 0);
  // a new tower later in a run starts above level 1: spend its points on the lanes, held
  for (let i = 0; i < 4 && (await tw(arc.id)).free > 0; i++) await P.holdEl('.sk-bar', 2600, i);
  await P.tapEl('.rg-c-skl');
  // held still with the top bar's pause (no level-up by fighting while the marks are read); the card stays readable
  await P.tapEl('button[aria-label="Pause"]');
  await P.wait(900);
  m = await marks(arc.id);
  const free = (await tw(arc.id)).free;
  const sk = await P.text('.rg-c-skl');
  const goldSk = await F(() => document.querySelector('.rg-c-skl').classList.contains('rg-gold'));
  C.expect(m && m.points === free, `the marks hold the tower's free points (${m && m.points} = ${free})`);
  if (free === 0) C.expect(arc.w === 'arc' && !m.any && /Lanes, form, element/i.test(sk) && !goldSk, `a tower with nothing to spend: no tab on its marks, Skills plain ("${sk}")`);
  else C.fail(`the lanes held took every point of the Arc (${free} left; Skills "${sk}")`);
  await P.shot('card-plain');
  await P.layout('card plain');

  // ---------------------------------------------------------------- the setting "The fight waits": the drawer then holds the fight
  await P.tapEl('.rg-pause button:has-text("Settings")', 0, 300);
  const seg = await F(() => [...document.querySelectorAll('.rg-seg[aria-label="While you spend points"] button')].map((b) => `${b.innerText}:${b.getAttribute('aria-checked')}`));
  C.expect(seg.length === 2 && seg[0] === 'The fight goes on:true', `the setting's default is "the fight goes on" (${seg.join(', ')})`);
  await P.tapEl('.rg-seg[aria-label="While you spend points"] button', 1);
  await P.shot('setting-waits');
  await P.tapEl('.rg-sheet-foot .rg-btn', 0, 300);
  await P.tapEl('button[aria-label="Resume"]');
  if (!(await P.has('.rg-tc'))) await P.tapTower(arc.id);
  await P.tapEl('.rg-c-skl', 0, 400);
  C.expect(await F(() => window.__game.fight().paused) && /paused/i.test(await P.text('.rg-hud-wave')), `with "The fight waits" the open drawer holds the fight (top bar: "${await P.text('.rg-hud-wave')}")`);
  await P.tapEl('.rg-c-skl', 0, 300);
  C.expect(!(await F(() => window.__game.fight().paused)), 'closing the drawer lets it go on');

  // ---------------------------------------------------------------- a refusal keeps the line against a newer message
  // Max with no gold is refused ('bad'); an aim chosen right after says something routine ('info'). The refusal must
  // stay readable at least 1.5 s; the aim's words follow.
  if (!(await P.has('.rg-tc'))) await P.tapTower(arc.id);
  // the fight held still (no wave news in between: the store keeps only the newest plain message)
  await F(() => { const f = window.__game.fight(); f.setPaused(true); f.addGold(-f.gold); });
  await P.wait(2000);
  await P.tapEl(c2(3), 0, 0);
  const tRef = Date.now();
  const refusal = await P.text('.rg-line');
  await P.tapEl('.rg-c-aimb', 0, 0);
  await P.tapEl('.rg-c-aim > button', 2, 0);
  const tAim = Date.now();
  const seen = [];
  let shotRef = false;
  while (Date.now() - tRef < 3500) {
    seen.push([Date.now() - tRef, await P.text('.rg-line')]);
    if (!shotRef && Date.now() - tRef > 900) { shotRef = true; await page.screenshot({ path: require('path').join(L.SHOTS, `play-${P.W}x${P.H}-refusal-held-at-1s.png`) }); }
    await P.wait(100);
  }
  const firstOther = seen.find(([, t]) => t !== refusal);
  C.log(`refusal "${refusal}"; aim chosen ${tAim - tRef} ms later; the line changed at ${firstOther ? firstOther[0] : 'never'} ms to "${firstOther ? firstOther[1] : ''}"`);
  C.expect(/gold/i.test(refusal), `Max with no gold is refused on the line ("${refusal}")`);
  C.expect(firstOther && firstOther[0] >= 1500, `the refusal stays at least 1.5 s against the newer message (${firstOther ? firstOther[0] : '>3500'} ms)`);
  C.expect(firstOther && /aims/.test(firstOther[1]), `then the newer message shows ("${firstOther ? firstOther[1] : ''}")`);
  await F(() => window.__game.fight().setPaused(false));
});

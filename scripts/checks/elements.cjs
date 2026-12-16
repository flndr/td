// Elements in a fight (QA build): a Cannon at level 14 without a form (Element says "form first"), a form taken in
// the drawer, "Element ready" on its marks (the dashed gem: towerNeeds as the board's view holds it), on the card's
// Skills button and on the Element tab, the drawer opening on Element; the eight elements, Poison taken, its tree
// of three branch rows, element points on the marks in Poison's colour, a branch spent down at level 40 (a new
// mechanic and the keystone get a look before they are bought; the plus repeats while held), changing refused
// during a wave with its reason, an enemy with Toxicity and its card and details, changing and removing between
// waves (points back), and the element kept after a reload.
//   PORT=8966 node scripts/checks/elements.cjs 390 590
const L = require('./lib.cjs');
const C = L.checker('elements');

L.run(C, async () => {
  const P = await L.phone(C);
  const { page } = P;
  const F = P.F;
  const tw = (id) => F((id) => { const t = window.__game.fight().tower(id); return t && { level: t.level, free: t.pointsFree, element: t.build.element ?? null, eranks: Object.entries(t.build.ranks).filter(([k]) => k.startsWith('e:')).reduce((a, [, v]) => a + v, 0), poison: Object.entries(t.build.ranks).filter(([k]) => k.startsWith('e:poison')).reduce((a, [, v]) => a + v, 0), spec: t.sheet.spec?.keystoneName ?? null }; }, id);
  const marks = (id) => F((id) => { const v = window.__game.view().raw(); const e = v.tvs && v.tvs.get(id); return e ? e.nd : undefined; }, id);
  const tabOn = () => P.text('.sk-tab.is-on');
  const open = () => P.has('.sk-drawer');
  const noScroll = () => F(() => { const b = document.querySelector('.sk-body'); return !!b && b.scrollHeight <= b.clientHeight + 1; });

  await L.start(P);
  await L.play(P);
  await F(() => window.__game.fight().addGold(2e6));
  // a Cannon by tap on the pad next to the lane's first stretch (it poisons what comes first)
  const spot = await F(() => {
    const f = window.__game.fight();
    const near = (c, r) => { for (let i = 0; i < f.lane.px.length; i += 4) if (Math.hypot(f.lane.px[i] - c - 0.5, f.lane.py[i] - r - 0.5) < 1.3) return i; return -1; };
    let best = null;
    for (let r = 3; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) { const i = near(c, r); if (i >= 0 && (!best || i < best.i)) best = { c, r, i }; }
    return best;
  });
  await P.tapEl('.rg-wpn', 1);
  await P.tapTile(spot.c, spot.r);
  if (await P.has('.rg-bar-x')) await P.tapEl('.rg-bar-x');
  const id = await F(() => window.__game.fight().towers[0]?.id);
  C.expect(id !== undefined && (await F(() => window.__game.fight().towers[0].weapon)) === 'cannon', `a Cannon placed by tap on ${spot.c},${spot.r}`);
  await F((id) => window.__game.fight().setLevel(id, 14), id);
  await P.wait(700);
  let m = await marks(id);
  C.expect(m && !m.elementReady && m.choice === 'form', `level 14 without a form: no gem yet, a form is ready (${m && m.choice})`);

  // the form in the drawer, then the element is ready
  await P.tapTower(id);
  await P.tapEl('.rg-c-skl', 0, 400);
  C.expect((await tabOn()).startsWith('Form'), `the drawer opens on Form ("${await tabOn()}")`);
  C.expect(/form first/.test(await P.text('.sk-tab', 3)), `the Element tab says "${await P.text('.sk-tab', 3)}"`);
  await P.tapEl('.sk-form', 0);
  await P.tapEl('.sk-take');
  C.expect(!!(await tw(id)).spec, `the form is taken: ${(await tw(id)).spec}`);
  await P.wait(700);
  m = await marks(id);
  C.expect(m && m.elementReady && m.points > 0 && m.any && !!m.reason, `with points left the marks show both the points and the gem (reason "${m && m.reason}")`);
  C.expect(/ready/.test(await P.text('.sk-tab', 3)), `the Element tab: "${await P.text('.sk-tab', 3)}"`);
  await P.shot('element-ready-with-points');
  // spend the points on the lanes (held)
  await P.tapEl('.sk-tab', 0);
  for (let i = 0; i < 4 && (await tw(id)).free > 0; i++) await P.holdEl('.sk-bar', 2600, i);
  await P.wait(700);
  m = await marks(id);
  C.expect(m && m.elementReady && m.points === 0 && m.reason === 'Element ready' && m.tab === 'element', `no points left: the gem alone, reason "${m && m.reason}", tab ${m && m.tab}`);
  const skl = await P.text('.rg-c-skl');
  await P.tapEl('.rg-c-skl', 0, 300); // close
  const skl2 = await P.text('.rg-c-skl');
  C.expect(/Element ready/.test(skl2) && (await F(() => document.querySelector('.rg-c-skl').classList.contains('rg-gold'))), `the card's Skills: "${skl2}" (gold)`);
  await P.shot('card-element-ready');
  await P.tapEl('.rg-c-skl', 0, 400);
  C.expect((await tabOn()).startsWith('Element'), `the drawer opens on Element ("${await tabOn()}")`);
  const els = await F(() => [...document.querySelectorAll('.sk-elb')].map((b) => { const r = b.getBoundingClientRect(); return { t: b.innerText.trim(), w: r.width, h: r.height }; }));
  C.expect(els.length === 8 && els.every((e) => e.w >= 43.5 && e.h >= 43.5), `the eight elements, each at least 44 x 44 (${els.map((e) => e.t).join(', ')})`);
  C.expect(await noScroll(), 'the drawer does not scroll (the eight)');
  await P.shot('choose-eight');
  await P.layout('the eight');
  await P.tapEl('.sk-elb:has-text("Poison")');
  const takeT = await P.text('.sk-take');
  C.expect(/Take Poison · free/.test(takeT), `the button: "${takeT}"`);
  // every element picked in turn: its Take button is painted in the element's colour and can be read
  for (const name of ['Fire', 'Frost', 'Corrosion', 'Gravity', 'Radiation', 'Void', 'Poison']) {
    await P.tapEl(`.sk-elb:has-text("${name}")`);
    const hard = await P.readable('.sk-drawer');
    C.expect(hard.length === 0, `${name} picked: every button of the drawer can be read${hard.length ? ` (hard to read: ${hard.join('; ')})` : ''}`);
  }
  await P.shot('poison-picked');
  await P.tapEl('.sk-take');
  { const hard = await P.readable('.sk-drawer'); C.expect(hard.length === 0, `the element's tree: every button can be read${hard.length ? ` (hard to read: ${hard.join('; ')})` : ''}`); }
  let x = await tw(id);
  C.expect(x.element === 'poison', `Poison is taken (${x.element})`);
  const brs = await page.locator('.sk-br').count();
  C.expect(brs === 3, `its tree: three branch rows (${brs})`);
  C.log('tree:', await P.text('.sk-tree'));
  await P.shot('tree-poison-14');

  // level 40: element points on the marks in Poison's colour; a branch spent down
  await F((id) => window.__game.fight().setLevel(id, 40), id);
  await P.wait(800);
  m = await marks(id);
  C.expect(m && m.elementPoints > 0 && m.element === 'poison' && /^#[0-9a-f]{6}$/i.test(m.elementColour || ''), `level 40: the element tab "+${m && m.elementPoints}" in ${m && m.elementColour} on the marks`);
  const branchName = await F(() => document.querySelectorAll('.sk-br .sk-br-t b')[1]?.innerText);
  let sawLook = false, sawKey = false;
  const e0 = (await tw(id)).eranks;
  for (let i = 0; i < 24; i++) {
    const row = await F((n) => { const b = [...document.querySelectorAll('.sk-br')].find((x) => x.querySelector('.sk-br-t b')?.innerText === n); return b ? { full: b.classList.contains('is-full'), plus: b.querySelector('.sk-plus').innerText.trim() } : null; }, branchName);
    if (!row || row.full) break;
    const idx = await F((n) => [...document.querySelectorAll('.sk-br')].findIndex((x) => x.querySelector('.sk-br-t b')?.innerText === n), branchName);
    if (row.plus === 'new' || /^\+ \d/.test(row.plus)) {
      await P.tapEl('.sk-br', idx);
      C.expect(await P.has('.sk-look'), `"${row.plus}" opens a look before buying`);
      if (!sawLook) { sawLook = true; await P.shot('look-mechanic'); }
      if (/^\+ \d/.test(row.plus) && !sawKey) { sawKey = true; await P.shot('look-keystone'); }
      await P.tapEl('.sk-look .sk-take', 1);
      if (await P.has('.sk-look')) { C.fail(`the look's Take bought it (${await P.text('.sk-look')})`); await P.tapEl('.sk-look .sk-take', 0); break; }
    } else if (row.plus === '+') {
      if (i === 1) { const a = (await tw(id)).eranks; await P.holdEl('.sk-br', 900, idx); const b = (await tw(id)).eranks; C.expect(b >= a + 2, `holding a branch's plus buys several ranks (${a} -> ${b})`); }
      else await P.tapEl('.sk-br', idx);
    } else break;
  }
  x = await tw(id);
  C.log(`branch "${branchName}": element ranks ${e0} -> ${x.eranks}; a look seen ${sawLook}, the keystone ${sawKey}`);
  C.expect(x.eranks > e0 + 3, 'a branch is spent down');
  C.expect(await noScroll(), 'the drawer does not scroll (the tree)');
  await P.shot('tree-poison-branch');
  await P.layout('tree');

  // a wave on the board: changing the element is refused with its reason
  await P.tapEl('.rg-c-skl', 0, 300); // close
  await F(() => { const f = window.__game.fight(); f.callWave(); });
  for (let k = 0; k < 20 && !(await F(() => window.__game.fight().waveRunning)); k++) await P.wait(250);
  C.expect(await F(() => window.__game.fight().waveRunning), 'a wave is running');
  await P.tapEl('.rg-c-skl', 0, 400);
  await P.tapEl('.sk-more');
  const ch = await F(() => [...document.querySelectorAll('.sk-take.is-elline')].map((b) => `${b.innerText}:${b.getAttribute('aria-disabled')}`));
  C.expect(ch.length === 2 && ch.every((s) => s.endsWith(':true')), `during a wave Change and Remove are dimmed (${ch.join(', ')})`);
  await P.tapEl('.sk-take.is-elline', 0);
  const why = await P.text('.rg-line');
  C.expect(/between waves/i.test(why), `the reason on the message line: "${why}"`);
  await P.shot('change-during-wave');

  // an enemy with Toxicity: its card and details
  await P.tapEl('.rg-c-x');
  // enemies that do not die at once (a level 40 Cannon kills the usual ones before their Toxicity builds up)
  await F(() => { const f = window.__game.fight(); for (let i = 0; i < 4; i++) f.spawn('brute', { d: 2 + i * 1.5, hp: 3e5, speed: 0 }); f.setPaused(false); });
  await P.wait(2500);
  await F(() => window.__game.fight().setPaused(true));
  let target = null;
  for (let k = 0; k < 150 && !target; k++) {
    // (one that stands apart: in a clump the tap would rightly open the card of whichever enemy is nearest to it)
    target = await F(() => { const f = window.__game.fight(); const e = f.enemies.find((x) => x.alive && (((x.elements ?? 0) & 4) || (x.elementFill && x.elementFill[2] > 0)) && x.y > 0.6 && !f.enemies.some((o) => o !== x && o.alive && Math.hypot(o.x - x.x, o.y - x.y) < 0.7)); return e ? { id: e.id, x: e.x, y: e.y } : null; });
    if (!target) { await F(() => window.__game.fight().setPaused(false)); await P.wait(100); await F(() => window.__game.fight().setPaused(true)); }
  }
  C.expect(!!target, 'an enemy with Toxicity on the lane');
  if (target) {
    const p = await F(([x, y]) => window.__game.view().clientOf(x, y - 0.1), [target.x, target.y]);
    await P.tapAt(p.x, p.y, 300);
    const card = await P.text('.rg-en');
    C.log('enemy card:', card);
    C.expect(!!card, 'the enemy card shows');
    C.expect(await F((id) => window.__game.view().raw().el.tapped === id, target.id), 'the view marks the tapped enemy');
    await P.shot('enemy-card');
    await P.layout('enemy card');
    if (await P.has('.rg-en-b')) {
      await P.tapEl('.rg-en-b', 0, 300);
      C.expect(await P.has('.rg-ed-sheet'), 'the enemy details open');
      await P.shot('enemy-details');
      await P.tapEl('.rg-ed-sheet .rg-sheet-foot .rg-btn');
    }
    if (await P.has('.rg-en .rg-icon')) await P.tapEl('.rg-en .rg-icon');
  }

  // between waves: change to Frost (the points come back), then remove it, then Poison again
  await F(() => { const f = window.__game.fight(); f.setPaused(false); f.setSpeed(3); });
  // the drawer is opened while the wave runs (opening it resyncs the pause); the fight is held the moment the wave ends
  await P.tapTower(id);
  await P.tapEl('.rg-c-skl', 0, 400);
  await P.tapEl('.sk-more');
  let over = false;
  for (let k = 0; k < 600 && !over; k++) {
    over = await F(() => { const f = window.__game.fight(); if (!f.waveRunning && f.nextWaveIn > 1) { f.setPaused(true); return true; } return false; });
    if (!over) await P.wait(200);
  }
  C.expect(over, 'the wave is over (the fight held between waves)');
  await P.tapEl('.sk-take.is-elline', 0);
  C.expect(await P.has('.sk-ask'), `Change asks first: "${await P.text('.sk-ask .sk-askh')}"`);
  await P.shot('change-ask');
  await P.tapEl('.sk-ask .sk-take.is-danger');
  C.expect((await tabOn()).startsWith('Element') && (await page.locator('.sk-elb').count()) === 8, 'the picker of eight comes up');
  await P.tapEl('.sk-elb:has-text("Frost")');
  const frostT = await P.text('.sk-take');
  C.expect(/Change to Frost · free/.test(frostT), `the button: "${frostT}"`);
  await P.tapEl('.sk-take');
  x = await tw(id);
  C.expect(x.element === 'frost' && x.poison === 0, `changed to Frost, the Poison tree emptied (${x.element}, Poison ranks ${x.poison}, element ranks ${x.eranks})`);
  await P.wait(700);
  m = await marks(id);
  C.expect(m && m.elementPoints >= 10, `the points are back to spend (${m && m.elementPoints})`);
  await P.shot('tree-frost');
  await P.tapEl('.sk-more');
  await P.tapEl('.sk-take.is-elline', 1);
  await P.tapEl('.sk-ask .sk-take.is-danger');
  x = await tw(id);
  C.expect(x.element === null, `Frost removed (${x.element})`);
  await P.wait(700);
  m = await marks(id);
  C.expect(m && m.elementReady && m.elementPoints === 0, 'without an element the gem is back on the marks');
  await P.tapEl('.sk-tab', 3);
  await P.tapEl('.sk-elb:has-text("Poison")');
  await P.tapEl('.sk-take');
  for (let i = 0; i < 3; i++) await P.tapEl('.sk-br', 0);
  x = await tw(id);
  C.expect(x.element === 'poison' && x.eranks >= 1, `Poison taken again, ${x.eranks} ranks`);
  await P.tapEl('.rg-c-skl', 0, 300);
  await F(() => window.__game.fight().setPaused(false));

  // a reload: the run's save keeps the element
  await F(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.waitForSelector('.rg-title button');
  await P.wait(600);
  const cont = page.locator('.rg-title-btns > button', { hasText: 'Continue' });
  C.expect((await cont.count()) > 0, 'Continue on the title');
  if (await cont.count()) {
    const b = await cont.boundingBox(); P.note('title: Continue', b);
    await P.tapAt(b.x + b.width / 2, b.y + b.height / 2, 900);
  }
  const back = await F(() => { const t = window.__game.fight()?.towers[0]; return t ? { el: t.build.element, n: Object.entries(t.build.ranks).filter(([k]) => k.startsWith('e:')).length, id: t.id } : null; });
  C.expect(back && back.el === 'poison', `after the reload the Cannon still has Poison (${JSON.stringify(back)})`);
  if (back) {
    await P.tapTower(back.id, 300);
    C.expect(await P.has('.rg-c-elm'), 'the card shows the element mark');
    await P.shot('after-reload-card');
    await P.layout('after reload');
  }
});

// The enemy side of the fight screen (QA build), with SYNTHETIC data patched into the live fight where the fight
// does not give it on its own (marked "synthetic" in the log): the wave bar and the wave panel (a siege, a
// newcomer, a boss), the wave bar giving way to a tower's card, what towers aim at (the usual three per weapon in
// the card, all nine in the drawer, Crowd refused where the fight does not offer it), the enemy card and its
// details, the boss line in the top bar, the pause card, the win card and the title with a saved run.
//   PORT=8966 node scripts/checks/foes.cjs 390 590
const L = require('./lib.cjs');
const C = L.checker('foes');

L.run(C, async () => {
  const P = await L.phone(C);
  const { page } = P;
  const F = P.F;
  /** Replaces the fight's next-wave preview with a synthetic one (the generator's fields). */
  const preview = async (extra) => {
    await F((extra) => { const f = window.__game.fight(); if (!f.__orig) f.__orig = f.nextWave.bind(f); f.nextWave = () => ({ ...f.__orig(), ...extra }); }, extra);
    await P.wait(400);
  };

  await L.start(P);
  await L.play(P);
  await F(() => window.__game.fight().addGold(2e6));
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
  const tid = await F(() => window.__game.fight().towers[0].id);
  await F((id) => { const f = window.__game.fight(); f.setLevel(id, 20); f.setPaused(true); }, tid);
  await P.wait(300);
  C.log('real preview:', JSON.stringify(await F(() => { const p = window.__game.fight().nextWave(); return { wave: p.wave, word: p.word, lines: p.lines?.length, boss: p.boss, isNew: p.isNew, formation: p.formation }; })));

  // ---------------------------------------------------------------- the wave bar and the wave panel (synthetic previews)
  await preview({ word: 'ARMOUR', formation: 'Siege', question: 'Can you punch through armour and bulk?', boss: null, isNew: null,
    lines: [{ id: 'bulwark', count: 6, enhanced: 0, elite: 2, champion: 0, mods: ['hardened', 'energized'], word: 'ARMOUR' }, { id: 'juggernaut', count: 3, enhanced: 0, elite: 0, champion: 0, mods: [], word: 'HEALTH' }, { id: 'grunt', count: 24, enhanced: 0, elite: 0, champion: 0, mods: [], word: 'HEALTH' }] });
  C.log('synthetic: a Siege wave');
  const bar = await P.text('.rg-wv');
  C.expect(/ARMOUR/i.test(bar), `the wave bar: "${bar}"`);
  C.expect(await P.has('.rg-bar-go'), 'Call now beside the wave bar');
  await P.shot('wave-bar-siege');
  await P.layout('wave bar');
  await P.tapEl('.rg-wv', 0, 300);
  const panel = await P.text('.rg-wp');
  C.expect(/Siege/.test(panel) && /armour/i.test(panel), `the wave panel: "${panel.slice(0, 120)}"`);
  await P.shot('wave-panel-siege');
  await P.layout('wave panel');
  await P.tapEl('.rg-wp .rg-icon');
  C.expect(!(await P.has('.rg-wp')), 'the wave panel closes');
  await preview({ word: 'HIDDEN', formation: 'Ghost Wave', question: 'Can you hit what you cannot target?', boss: null, isNew: 'phantom',
    newRule: 'Hides 2 s in every 5: nothing can aim at it then; blasts still hit.',
    lines: [{ id: 'phantom', count: 12, enhanced: 0, elite: 0, champion: 0, mods: [], word: 'HIDDEN' }, { id: 'grunt', count: 16, enhanced: 0, elite: 0, champion: 0, mods: [], word: 'HEALTH' }] });
  C.log('synthetic: a newcomer');
  C.expect(await P.has('.rg-wv-g.is-new'), `a newcomer is marked in the wave bar ("${await P.text('.rg-wv')}")`);
  await P.shot('wave-bar-new');
  await preview({ word: 'SHIELD', formation: 'Energy Assault', question: 'Can you keep up pressure, without pauses?', boss: 'aegis', isNew: null,
    lines: [{ id: 'sentinel', count: 25, enhanced: 2, elite: 0, champion: 0, mods: ['reinforced'], word: 'SHIELD' }, { id: 'revenant', count: 18, enhanced: 0, elite: 0, champion: 0, mods: [], word: 'REPAIR' }] });
  C.log('synthetic: a boss wave');
  C.expect(await P.has('.rg-wv-g.is-boss'), 'a boss is marked in the wave bar');
  await P.shot('wave-bar-boss');
  await P.tapEl('.rg-wv', 0, 300);
  C.expect(await P.has('.rg-wp-g.is-boss'), 'and in the wave panel');
  await P.shot('wave-panel-boss');
  await P.layout('wave panel boss');
  await P.tapEl('.rg-wp .rg-icon');

  // ---------------------------------------------------------------- the card takes the wave bar's place; what the Cannon aims at
  await P.tapTower(tid, 250);
  C.expect(await P.has('.rg-tc') && !(await P.has('.rg-wv')), 'a tower\'s card takes the wave bar\'s place');
  const aimB = await P.text('.rg-c-aimb');
  // the game's fight starts a Cannon on Crowd (DEFAULT_TARGETING); the QA build's test fight starts every tower on First
  C.expect(/Crowd|First/.test(aimB), `the Aim button shows the mode the Cannon starts on: "${aimB}" (Crowd in the game, First in the QA test fight)`);
  await P.tapEl('.rg-c-aimb');
  const usual = await F(() => [...document.querySelectorAll('.rg-c-aim > button')].slice(1, 4).map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
  C.expect(usual.join(',') === 'Crowd,First,Armoured', `the Cannon's usual three: ${usual.join(', ')}`);
  await P.shot('aim-row-cannon');
  await P.tapEl('.rg-c-aim > button', 3);
  C.expect((await F((id) => window.__game.fight().tower(id).targeting, tid)) === 'armoured', 'Armoured is set in one tap from the row');
  await P.tapEl('.rg-c-aimb');
  await P.tapEl('.rg-c-aim > button', 4, 400);
  const nine = await F(() => [...document.querySelectorAll('.rg-nine-b')].map((b) => ({ t: b.innerText.replace(/\s+/g, ' ').trim(), off: b.getAttribute('aria-disabled') === 'true', star: !!b.querySelector('.rg-nine-fav'), on: b.classList.contains('is-on') })));
  C.log('nine:', nine.map((b) => `${b.t}${b.star ? '*' : ''}${b.on ? ' (on)' : ''}${b.off ? ' (off)' : ''}`).join(', '));
  C.expect(nine.length === 9 && nine.filter((b) => b.star).length === 3 && nine.find((b) => b.on)?.t === 'Armoured', 'all nine, three starred, Armoured lit');
  C.expect(!(await P.has('.rg-nine-also')), 'no "also set my other" with one Cannon');
  await P.shot('aim-nine-cannon');
  const lastI = nine.findIndex((b) => b.t === 'Last');
  await P.tapEl('.rg-nine-b', lastI, 300);
  C.expect((await F((id) => window.__game.fight().tower(id).targeting, tid)) === 'last' && !(await P.has('.sk-drawer')), 'Last from the nine; the drawer closes');
  C.expect(/Last/.test(await P.text('.rg-c-aimb')), `the Aim button shows it: "${await P.text('.rg-c-aimb')}"`);
  // a Plasma tower: no Crowd among its usual three; the nine refuse Crowd with a reason
  await P.tapEl('.rg-c-x');
  const pp = await F(() => { const f = window.__game.fight(); for (let r = 4; r < f.rows - 2; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) return [c, r]; return null; });
  const pid = await L.placeRaw(P, 'plasma', pp[0], pp[1]);
  await P.wait(200);
  await P.tapTower(pid, 250);
  await P.tapEl('.rg-c-aimb');
  const pu = await F(() => [...document.querySelectorAll('.rg-c-aim > button')].slice(1, 4).map((b) => b.innerText.replace(/\s+/g, ' ').trim()));
  C.expect(pu.join(',') === 'Shielded,First,Strongest', `Plasma's usual three: ${pu.join(', ')}`);
  await P.tapEl('.rg-c-aim > button', 4, 400);
  const crowdI = await F(() => [...document.querySelectorAll('.rg-nine-b')].findIndex((b) => /Crowd/.test(b.innerText)));
  const was = await F((id) => window.__game.fight().tower(id).targeting, pid);
  await P.tapEl('.rg-nine-b', crowdI);
  const msg = await P.text('.rg-line');
  C.expect((await F((id) => window.__game.fight().tower(id).targeting, pid)) === was && /crowds/i.test(msg), `Crowd is refused for Plasma: "${msg}"`);
  await P.shot('aim-nine-plasma-crowd');
  await P.tapEl('.rg-c-x');

  // ---------------------------------------------------------------- an enemy card: a real enemy, fields patched (synthetic) where the fight lacks them
  await F(() => { const f = window.__game.fight(); f.setPaused(false); f.callWave(); });
  let target = null;
  for (let k = 0; k < 80 && !target; k++) {
    await P.wait(250);
    // an enemy clear of the towers (a tap near a tower selects the tower)
    target = await F(() => { const f = window.__game.fight(); const e = f.enemies.find((x) => x.alive && x.y > 1 && f.towers.every((t) => Math.hypot(t.x - x.x, t.y - x.y) > 1.4)); return e ? { id: e.id } : null; });
  }
  await F(() => window.__game.fight().setPaused(true));
  C.expect(!!target, 'an enemy on the lane');
  if (target) {
    const synthetic = await F((id) => {
      const e = window.__game.fight().enemies.find((x) => x.id === id);
      const put = (k, v) => { if (e[k] === undefined) { Object.defineProperty(e, k, { value: v, configurable: true, writable: true }); return k; } return null; };
      return [put('arch', 'bulwark'), put('family', 'heavy'), put('tier', 'elite'), put('mods', 1 | 2 | 4), put('armourHits', 8), put('repair', 0.015),
        put('hidden', 0), put('cloakIn', Infinity), put('protectGets', 0.3), put('offspringLeft', -1)].filter(Boolean);
    }, target.id);
    C.log('synthetic enemy fields:', synthetic.join(', ') || 'none (the fight gives them all)');
    const p = await F((id) => { const e = window.__game.fight().enemy(id); return window.__game.view().clientOf(e.x, e.y - 0.1); }, target.id);
    await P.tapAt(p.x, p.y, 400);
    const card = await P.text('.rg-en');
    C.expect(!!card && !(await P.has('.rg-tc')), `the enemy card in the dock: "${card.slice(0, 100)}"`);
    await P.shot('enemy-card');
    await P.layout('enemy card');
    // every field forced (synthetic: an Elite Bulwark, Hardened and Energized, repairing, protected, about to hide)
    await F((id) => {
      const e = window.__game.fight().enemies.find((x) => x.id === id);
      const put = (k, v) => Object.defineProperty(e, k, { value: v, configurable: true, writable: true });
      put('arch', 'bulwark'); put('family', 'heavy'); put('tier', 'elite'); put('mods', 2 | 4); put('armourHits', 8); put('armor', 240);
      put('repair', 0.015); put('hidden', 0); put('cloakIn', 1.4); put('protectGets', 0.3); put('offspringLeft', -1);
      put('maxShield', 600); put('shield', 420);
    }, target.id);
    await P.wait(400);
    C.log('card (synthetic, full):', await P.text('.rg-en'));
    await P.shot('enemy-card-full');
    await P.layout('enemy card full');
    if (await P.has('.rg-en-b')) {
      await P.tapEl('.rg-en-b', 0, 300);
      C.expect(await P.has('.rg-ed-sheet'), 'the enemy details open');
      await P.shot('enemy-details');
      await P.layout('enemy details');
      await P.tapEl('.rg-ed-sheet .rg-sheet-foot .rg-btn');
    }
    if (await P.has('.rg-en .rg-icon')) await P.tapEl('.rg-en .rg-icon');
    C.expect(!(await P.has('.rg-en')), 'the enemy card closes');
  }

  // ---------------------------------------------------------------- the boss line in the top bar (synthetic boss bar)
  await F(() => {
    Object.defineProperty(window.__game.fight(), 'bossBar', { configurable: true, writable: true, value: { enemy: -1, id: 'colossus', name: 'Colossus', tier: 'normal', hp: 2.1e6, maxHp: 3.2e6, shield: 0, maxShield: 0, phase: 1, phaseName: 'Shielded', phaseLine: 'A shield of half its health; it comes back 1 s after the last hit.', thresholds: [1, 0.66, 0.33], guards: 0, staggered: false } });
  });
  await P.wait(400);
  const boss = await P.text('.rg-boss');
  C.log('synthetic: a boss bar');
  C.expect(/Colossus/i.test(boss), `the boss line: "${boss}"`);
  await P.shot('boss-line');
  await P.layout('boss line');
  await F(() => { Object.defineProperty(window.__game.fight(), 'bossBar', { configurable: true, writable: true, value: null }); });

  // ---------------------------------------------------------------- the pause card
  await P.tapEl('button[aria-label="Pause"]', 0, 300);
  const pause = await P.text('.rg-pause .rg-fine');
  C.expect(/Wave \d+ of 100/.test(pause), `the pause card: "${pause}"`);
  await P.shot('pause-card');
  await P.layout('pause card');
  await P.tapEl('.rg-pause .rg-gold');
  C.expect(!(await P.has('.rg-pause')), 'Resume');

  // ---------------------------------------------------------------- the win card (synthetic campaign)
  await F(() => {
    const f = window.__game.fight();
    const c = { last: 100, won: true, endless: false };
    Object.defineProperty(f, 'campaign', { configurable: true, writable: true, value: c });
    f.continueEndless = () => { f.campaign = { ...c, endless: true }; return { ok: true }; };
  });
  C.log('synthetic: the campaign won');
  await P.wait(1200);
  C.expect(await P.has('.rg-result.is-win'), 'the win card');
  await P.shot('win-card');
  await P.layout('win card');
  await P.tapEl('.rg-result-foot .rg-gold', 0, 400);
  C.expect(!(await P.has('.is-win')) && (await F(() => window.__game.fight().campaign.endless)), 'Go on: endless');

  // ---------------------------------------------------------------- the title with the save
  await F(() => window.dispatchEvent(new Event('pagehide')));
  await page.reload();
  await page.waitForSelector('.rg-title button');
  await P.wait(700);
  const title = await P.text('.rg-title-btns');
  C.expect(/Continue/.test(title) && /New run/.test(title), `the title: "${title}"`);
  await P.shot('title');
  await P.layout('title');
});

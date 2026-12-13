// The prototypes' small engine: one phone, one direction ('A' card and sheet, 'B' tag on the tower, 'C' tower page).
// A fake state over the game's real board picture, real tower art and real names. Nothing here is the game's code.
function makeProto(root, dir, opts) {
  opts = opts || {};
  const G = D.geo, S = G.S, RULE = D.rules;
  const LANES = ['speed', 'power', 'reach', 'spread'];
  const LANE_NAME = { speed: 'Speed', power: 'Power', reach: 'Reach', spread: 'Spread' };
  const WIDS = ['gunner', 'cannon', 'missile', 'railgun', 'arc', 'beam', 'plasma'];
  const AIMS = ['first', 'last', 'strong', 'weak', 'fast', 'support', 'shielded', 'armoured', 'thickest'];
  const AIM_TINY = { first: 'First', last: 'Last', strong: 'Strong', weak: 'Weak', fast: 'Fast', support: 'Support', shielded: 'Shield', armoured: 'Armour', thickest: 'Crowd' };
  const AIM_SHORT = { first: 'First', last: 'Last', strong: 'Strongest', weak: 'Weakest', fast: 'Fastest', support: 'Support', shielded: 'Shielded', armoured: 'Armoured', thickest: 'Crowd' };
  // the two or three modes most players need for each gun: its own pick first
  const FAV = { gunner: ['first', 'weak', 'fast'], cannon: ['thickest', 'first', 'armoured'], missile: ['thickest', 'strong', 'first'], railgun: ['strong', 'armoured', 'first'], arc: ['first', 'shielded', 'thickest'], beam: ['strong', 'first', 'shielded'], plasma: ['shielded', 'thickest', 'first'] };
  const BASE = { gunner: [300, 3], cannon: [380, 4], missile: [420, 5], railgun: [900, 5.5], arc: [341, 2.75], beam: [330, 3.6], plasma: [384, 3.5] };
  const svg = (inner, size, extra) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${inner}</svg>`;
  const IC = {
    pause: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></g></svg>',
    play: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M7 4.5L19.5 12L7 19.5Z"/></svg>',
    coin: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="#ffc940"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#9a6a00" stroke-width="2"/></svg>`,
    gate: '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5L20 6V12C20 16.5 16.6 20.3 12 21.5C7.4 20.3 4 16.5 4 12V6Z"/></svg>',
    star: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2.5L14.9 8.6L21.5 9.3L16.6 13.8L17.9 20.4L12 17.1L6.1 20.4L7.4 13.8L2.5 9.3L9.1 8.6Z"/></svg>`,
    cross: svg('<path d="M6 6L18 18M18 6L6 18"/>', 20),
    next: svg('<path d="M9 5L16 12L9 19"/>', 16),
    prev: svg('<path d="M15 5L8 12L15 19"/>', 16),
    down: svg('<path d="M5 9L12 16L19 9"/>', 16),
    up: svg('<path d="M5 15L12 8L19 15"/>', 16),
    check: svg('<path d="M5 12.5L10 17.5L19 7"/>', 14),
    gem: (s) => svg(D.marks.gem, s),
    lane: {
      speed: '<svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5l5 5-5 5M11 5l5 5-5 5"/></svg>',
      power: '<svg width="22" height="22" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10 1l2.2 5.3L18 5l-3.2 4.7L19 13l-5.6.3L12 19l-2-5-2 5-1.4-5.7L1 13l4.2-3.3L2 5l5.8 1.3z"/></svg>',
      reach: '<svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><circle cx="10" cy="10" r="3"/><path d="M10 0v4M10 16v4M0 10h4M16 10h4" stroke-linecap="round"/></svg>',
      spread: '<svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2 10h6M8 10l9-6M8 10h9M8 10l9 6"/><circle cx="8" cy="10" r="1.6" fill="currentColor"/></svg>',
    },
  };
  const elMark = (el, s) => svg(D.marks.el[el], s);
  const aimMark = (m, s) => svg(D.marks.aim[m], s);
  const fmt = (n) => Math.round(n).toLocaleString('en-GB');
  const short = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n)));
  const big = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'k' : fmt(n));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const wshort = (w) => D.W[w].short;
  const gx = (c) => G.ox + (c + 0.5) * S, gy = (r) => G.oy + (r + 0.5) * S;
  const elAt = (lv) => (lv < 14 ? 0 : Math.floor((lv - 14) / 2) + 1);
  const brSpent = (k) => (k > 10 ? 13 : k);
  const trainCost = (lv) => Math.round(60 * Math.pow(1.12, lv - 3));

  /* ------------------------------------------------------------ state */
  let st;
  const emit = (name) => { if (opts.onEvent) opts.onEvent(name, dir); };
  function reset(board) {
    const src = D[board];
    let id = 0;
    st = {
      board, gold: board === 'late' ? 48200 : 320, wave: board === 'late' ? 47 : 3, nextIn: 14, speed: board === 'late' ? 3 : 2, paused: false, price: src.price,
      towers: src.towers.map((t) => {
        const W = D.W[t.w];
        return { id: ++id, c: t.c, r: t.r, w: t.w, lv: t.lv, free: t.free, form: t.spec ? W.forms.findIndex((f) => f.path === t.spec) : -1, ups: t.ups.length === 3 ? t.ups.slice() : [0, 0, 0],
          sec: t.sec, secRank: 0, syn: -1, el: t.el, elB: t.el ? t.elB.map((p) => (p > 10 ? 11 : p)) : [0, 0, 0], lanes: Object.assign({}, t.lanes), dps: t.dps, range: t.range,
          aim: D.aimDef[t.w] || 'first', img: t.img, xp: 0.15 + Math.random() * 0.7, kills: Math.round(t.lv * t.lv * (20 + Math.random() * 30)), price: Math.max(100, t.price), last: null, firing: false };
      }),
      sel: null, open: false, tab: 'lanes', pick: null, mode: null, placing: null, moving: null, selling: false, aimOpen: false, aimAll: false, aimAlso: false, goldOpen: false, foes: [], t: 0, spawn: 0, undo: null,
    };
    st.nextId = id;
    renderAll();
  }
  const T = () => st.towers.find((t) => t.id === st.sel) || null;
  const elFree = (t) => (t.el ? elAt(t.lv) - t.elB.reduce((a, k) => a + brSpent(k), 0) : 0);
  const canForm = (t) => t.form < 0 && t.lv >= RULE.keystoneLevel && t.free >= 3;
  const canSec = (t) => !t.sec && t.lv >= RULE.gateway.level && t.free >= RULE.gateway.cost;
  const canSyn = (t) => !!t.sec && t.syn < 0 && t.lv >= RULE.hybridKeystoneLevel && t.free >= 3 && pairOf(t).syn.length > 0;
  const canEl = (t) => t.form >= 0 && !t.el && t.lv >= RULE.element.level;
  const choice = (t) => (canForm(t) ? 'form' : canSyn(t) ? 'second' : canSec(t) ? 'second' : null);
  const needs = (t) => t.free > 0 || elFree(t) > 0 || canEl(t);
  const grow = (t) => Math.round((1 + 0.3 * Math.min(1, Math.max(0, (t.lv - 1) / 29))) / 0.05) * 0.05;
  const formOf = (t) => (t.form >= 0 ? D.W[t.w].forms[t.form] : null);
  function pairOf(t, s) {
    s = s || t.sec;
    const p = D.W[t.w].pairs && D.W[t.w].pairs[s];
    if (p) return p;
    const adds = D.W[s].adds, noun = { gunner: 'Rounds', cannon: 'Shells', missile: 'Missiles', railgun: 'Slugs', arc: 'Bolts', beam: 'Beam', plasma: 'Bolts' }[t.w];
    return { title: adds + ' ' + noun, text: s === 'plasma' ? 'Hits strip shields for 2 seconds.' : 'Adds the ' + D.W[s].name + '’s ' + adds.toLowerCase() + ' effect to this weapon.', bar: null, syn: [] };
  }
  function sugLane(t) {
    if (t.free < 1) return null;
    const open = ['power', 'speed', 'reach', 'spread'].filter((l) => t.lanes[l] < 10);
    if (!open.length) return null;
    if (t.last && t.lanes[t.last] < 10) return t.last;
    return open.sort((a, b) => t.lanes[b] - t.lanes[a])[0];
  }
  function nextNeedy(from) {
    const list = st.towers.filter((t) => needs(t) && t.id !== (from ? from.id : -1));
    if (!list.length) return null;
    if (!from) return list[0];
    return list.sort((a, b) => Math.hypot(a.c - from.c, a.r - from.r) - Math.hypot(b.c - from.c, b.r - from.r))[0];
  }
  const freePad = (c, r) => G.pads.some((p) => p[0] === c && p[1] === r) && !st.towers.some((t) => t.c === c && t.r === r);
  const sellValue = (t) => Math.round(t.price * 0.7);
  const moveFee = (t) => Math.max(5, Math.round(t.price * 0.1));

  /* ------------------------------------------------------------ skeleton */
  root.innerHTML = `<div class="ph" data-dir="${dir}">
    <header class="p-hud"></header>
    <div class="p-stage"><div class="p-world"><div class="p-board"></div><svg class="p-fx" viewBox="0 0 390 436"></svg><div class="p-pads"></div><div class="p-foes"></div><div class="p-towers"></div><div class="p-marks"></div><div class="p-over"></div></div>
      ${dir === 'A' ? '<div class="p-drawer"></div>' : ''}</div>
    <div class="p-dock"></div>
    ${dir === 'B' ? '<div class="p-drawer"></div>' : ''}
    ${dir === 'C' ? '<div class="p-page"></div>' : ''}
    <div class="p-goldsheet"></div><div class="p-toast" role="status"></div><div class="p-drag" hidden></div></div>`;
  const ph = root.firstElementChild, q = (s) => ph.querySelector(s);
  const hud = q('.p-hud'), stage = q('.p-stage'), world = q('.p-world'), fx = q('.p-fx'), padsEl = q('.p-pads'), foesEl = q('.p-foes'), towersEl = q('.p-towers'), marksEl = q('.p-marks'), over = q('.p-over');
  const dock = q('.p-dock'), drawer = q('.p-drawer'), page = q('.p-page'), goldSheet = q('.p-goldsheet'), toastEl = q('.p-toast'), dragEl = q('.p-drag');
  // lane: cumulative length
  const lane = G.lane, cum = [0];
  for (let i = 1; i < lane.length; i++) cum.push(cum[i - 1] + Math.hypot(lane[i][0] - lane[i - 1][0], lane[i][1] - lane[i - 1][1]));
  const laneLen = cum[cum.length - 1];
  function laneAt(d) {
    let lo = 0, hi = cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
    const k = (d - cum[lo]) / Math.max(1e-6, cum[hi] - cum[lo]);
    return { x: lane[lo][0] + (lane[hi][0] - lane[lo][0]) * k, y: lane[lo][1] + (lane[hi][1] - lane[lo][1]) * k, a: Math.atan2(lane[hi][1] - lane[lo][1], lane[hi][0] - lane[lo][0]) };
  }
  padsEl.innerHTML = G.pads.map((p) => `<i class="p-pad" data-p="${p[0]},${p[1]}" style="left:${gx(p[0])}px;top:${gy(p[1])}px"></i>`).join('');

  /* ------------------------------------------------------------ drawing */
  function renderHud() {
    const held = dir === 'C' && st.open;
    hud.innerHTML = `<button class="p-ib" data-act="pause" aria-label="${st.paused ? 'Resume' : 'Pause'}">${st.paused ? IC.play : IC.pause}</button>
      <div class="p-hc p-wave"><b class="num">Wave ${st.wave}</b><span class="${held || st.paused ? 'is-held' : ''}" data-r="next">${held || st.paused ? 'paused' : 'next in ' + Math.ceil(st.nextIn) + 's'}</span></div>
      <div class="p-hc p-gate"><b class="num">${IC.gate}100</b><i></i></div>
      <button class="p-hc p-goldc${st.goldOpen ? ' is-on' : ''}" data-act="gold" aria-label="Gold: ways to spend it on all towers"><b class="num">${IC.coin(15)}<span data-r="gold" style="font-size:15px;color:inherit">${fmt(st.gold)}</span></b><span>gold ▾</span></button>
      <button class="p-ib" data-act="speed" aria-label="Speed"><b>${st.speed}x</b></button>`;
  }
  function tickHud() {
    const g = hud.querySelector('[data-r=gold]'); if (g) g.textContent = st.gold >= 1e5 ? short(st.gold) : fmt(st.gold);
    const n = hud.querySelector('[data-r=next]'); if (n && !n.classList.contains('is-held')) n.textContent = 'next in ' + Math.ceil(st.nextIn) + 's';
    dock.querySelectorAll('.p-wpn').forEach((b) => b.classList.toggle('is-poor', st.gold < st.price));
    const wt = dock.querySelector('[data-r=wtime]'); if (wt) wt.textContent = Math.ceil(st.nextIn) + 's';
  }
  function towerHTML(t, ghost) {
    const g = grow(t), x = gx(t.c), y = gy(t.r), W = 2.3 * S * g;
    const R = S * 0.47 * g, sel = st.sel === t.id && !ghost;
    const ring = t.form >= 0 || t.syn >= 0 ? `<i class="p-tw-ring${t.syn >= 0 ? ' is-syn' : ''}" style="left:${-R * 1.18}px;top:${S * 0.03 - R * 0.75}px;width:${R * 2.36}px;height:${R * 1.5}px"></i>` : '';
    const selRing = sel ? `<i class="p-tw-sel" style="left:${-R * 1.3}px;top:${S * 0.03 - R * 0.84}px;width:${R * 2.6}px;height:${R * 1.68}px"></i>` : '';
    return `<div class="p-tw${sel ? ' is-sel' : ''}${ghost ? ' is-ghost' : ''}" data-id="${t.id}" style="left:${x}px;top:${y}px;z-index:${t.r * 2 + (sel ? 1 : 0)}">${selRing}${ring}
      <img class="p-tw-img" src="img/t/${t.img}" alt="" style="width:${W}px;left:${-1.15 * S * g}px;top:${-1.3 * S * g}px"></div>`;
  }
  /** The level pill, the element's mark and the indicators of one tower: drawn over every tower's picture. */
  function marksHTML(t) {
    const g = grow(t), x = gx(t.c), y = gy(t.r), lx = S * 0.3 * g, ly = S * 0.3;
    let h = `<span class="p-lv${t.syn >= 0 ? ' has-syn' : t.sec ? ' has-sec' : ''}${t.upAt && st.t - t.upAt < 0.6 ? ' is-up' : ''}" style="left:${x + lx}px;top:${y + ly}px">${t.lv}</span>`;
    if (t.el) h += `<span class="p-el" style="left:${x - lx}px;top:${y + ly}px;--c:${D.E[t.el].colour}">${elMark(t.el, 10)}</span>`;
    const ch = choice(t);
    if (t.free > 0) h += `<span class="p-pt${t.newAt && st.t - t.newAt < 0.7 ? ' is-new' : ''}" style="left:${x + lx}px;top:${y + ly - 23}px">${ch ? IC.star(9) : '+'}${t.free}</span>`;
    const ef = elFree(t);
    if (ef > 0) h += `<span class="p-ep" style="left:${x - lx}px;top:${y + ly - 23}px;--c:${D.E[t.el].colour}">+${ef}</span>`;
    else if (canEl(t)) h += `<span class="p-ep is-ready" style="left:${x - lx}px;top:${y + ly - 7}px">${IC.gem(10)}</span>`;
    return h;
  }
  function renderTowers() {
    const list = st.towers.slice().sort((a, b) => a.r - b.r).filter((t) => !(st.moving && st.moving.id === t.id && st.moving.pad));
    let h = list.map((t) => towerHTML(t)).join('');
    const gh = ghostTower();
    if (gh) h += towerHTML(gh, true);
    towersEl.innerHTML = h;
    marksEl.innerHTML = list.map(marksHTML).join('');
    renderFx();
  }
  function ghostTower() {
    if (st.placing && st.placing.pad) return { id: 0, c: st.placing.pad[0], r: st.placing.pad[1], w: st.placing.w, lv: 1, form: -1, syn: -1, img: st.placing.w + '-plain-1.webp', range: BASE[st.placing.w][1] };
    if (st.moving && st.moving.pad) { const t = st.towers.find((x) => x.id === st.moving.id); return Object.assign({}, t, { c: st.moving.pad[0], r: st.moving.pad[1] }); }
    return null;
  }
  /** Lane tiles inside a circle (centre in tiles, radius in tiles), and the lit stretch as an SVG path. */
  function cover(cx, cy, R) {
    let d = '', on = false, len = 0;
    for (let i = 0; i < lane.length; i++) {
      const inside = Math.hypot(lane[i][0] - cx, lane[i][1] - cy) <= R;
      if (inside) { d += (on ? 'L' : 'M') + (G.ox + lane[i][0] * S).toFixed(1) + ' ' + (G.oy + lane[i][1] * S).toFixed(1); if (on) len += cum[i] - cum[i - 1]; on = true; } else on = false;
    }
    return { d, tiles: Math.round(len) };
  }
  function renderFx() {
    let h = '';
    const gh = ghostTower(), t = T();
    const ring = (c, r, R, col, covered) => {
      const cv = cover(c + 0.5, r + 0.5, R);
      h += `<circle cx="${gx(c)}" cy="${gy(r)}" r="${R * S}" fill="${col === 'g' ? 'rgba(111,227,154,0.10)' : 'rgba(47,224,255,0.09)'}" stroke="${col === 'g' ? '#6fe39a' : '#5ce8ff'}" stroke-width="1.4" stroke-dasharray="7 5"/>`;
      if (covered && cv.d) h += `<path d="${cv.d}" fill="none" stroke="${col === 'g' ? '#ffd45a' : '#5ce8ff'}" stroke-opacity="${col === 'g' ? 0.9 : 0.35}" stroke-width="${col === 'g' ? 6 : 5}" stroke-linecap="round" stroke-linejoin="round"/>`;
      return cv.tiles;
    };
    if (gh) st.coverTiles = ring(gh.c, gh.r, gh.range, 'g', true);
    else if (t && !(dir === 'C' && st.open)) ring(t.c, t.r, t.range, 'c', false);
    fx.innerHTML = h;
  }
  function renderPads() {
    const on = !!(st.placing || st.moving);
    ph.classList.toggle('is-pads', on);
    padsEl.querySelectorAll('.p-pad').forEach((el) => {
      const [c, r] = el.dataset.p.split(',').map(Number);
      const free = freePad(c, r);
      el.style.display = free ? '' : 'none';
      const pad = (st.placing && st.placing.pad) || (st.moving && st.moving.pad);
      el.classList.toggle('is-hot', !!pad && pad[0] === c && pad[1] === r);
    });
  }

  /* ---- pieces shared by the directions */
  const picStyle = (t) => `background-image:url(img/t/${t.w}-${t.form >= 0 ? D.W[t.w].forms[t.form].path : 'plain'}-1.webp)`;
  const subName = (t) => { const f = formOf(t); return f ? f.name : 'no form yet'; };
  const ptsLabel = (t) => { const c = choice(t); return c === 'form' ? 'Form ready' : canSyn(t) ? 'Synergy ready' : c === 'second' ? '2nd weapon ready' : canEl(t) ? 'Element ready' : t.free > 0 ? t.free + (t.free === 1 ? ' point' : ' points') + ' to spend' : elFree(t) > 0 ? elFree(t) + ' element ' + (elFree(t) === 1 ? 'point' : 'points') : 'Lanes, form, element'; };
  function trainBtns(t) {
    const top = t.lv >= RULE.levelCap, c1 = trainCost(t.lv);
    let n = 0, sum = 0; for (let lv = t.lv; lv < RULE.levelCap && sum + trainCost(lv) <= st.gold; lv++) { sum += trainCost(lv); n++; }
    return { top, c1, can1: !top && st.gold >= c1, n, sum };
  }
  const aimBtnInner = (t) => `<span class="p-2l"><em>Aim</em><b>${AIM_TINY[t.aim]}</b></span>`;
  function actionButtons(t, withMax) {
    const tr = trainBtns(t);
    return `<button class="p-btn${tr.can1 ? '' : ' is-off'}" data-act="train" data-hold="1" aria-label="Train one level for ${tr.c1} gold. Hold to keep training."><span class="p-2l"><em>${tr.top ? 'Train' : 'Train +1'}</em><b>${tr.top ? 'top' : IC.coin(11) + short(tr.c1)}</b></span></button>
      ${withMax ? `<button class="p-btn${tr.n >= 2 ? '' : ' is-off'}" data-act="trainmax" aria-label="Train as many levels as the gold buys"><span class="p-2l"><em>${tr.n >= 2 ? 'Max +' + tr.n : 'Max'}</em><b>${tr.top ? 'top' : tr.n >= 2 ? IC.coin(11) + short(tr.sum) : 'no gold'}</b></span></button>` : ''}
      <button class="p-btn" data-act="aim" aria-label="Aims at: ${AIM_SHORT[t.aim]}. Tap to change.">${aimBtnInner(t)}</button>
      <button class="p-btn" data-act="move"><span class="p-2l"><em>Move</em><b>${IC.coin(11)}${short(moveFee(t))}</b></span></button>
      <button class="p-btn is-dash" data-act="sell"><span class="p-2l"><em>Sell</em><b>+${short(sellValue(t))}</b></span></button>`;
  }
  function aimRow(t) {
    const fav = FAV[t.w];
    return `<div class="p-aimrow"><button class="p-btn" data-act="aimback" aria-label="Back">${IC.prev}</button>
      ${fav.map((m) => `<button class="p-btn${t.aim === m ? ' is-on' : ''}" data-act="setaim" data-m="${m}"><span class="p-2l">${aimMark(m, 15)}<b>${AIM_SHORT[m]}</b></span></button>`).join('')}
      <button class="p-btn" data-act="aimall"><span class="p-2l"><em>All</em><b>nine</b></span></button></div>`;
  }
  function nineHTML(t) {
    const same = st.towers.filter((x) => x.w === t.w && x.id !== t.id).length;
    return `<div class="p-nine">${AIMS.map((m) => `<button class="p-btn${t.aim === m ? ' is-on' : ''}" data-act="setaim" data-m="${m}">${FAV[t.w].includes(m) ? `<i class="p-fav">${IC.star(9)}</i>` : ''}${aimMark(m, 15)}<b>${AIM_SHORT[m]}</b></button>`).join('')}</div>
      ${same ? `<button class="p-also${st.aimAlso ? ' is-on' : ''}" data-act="aimalso"><i class="p-check">${st.aimAlso ? IC.check : ''}</i>Also set my ${same === 1 ? 'other' : 'other ' + same} ${wshort(t.w)}${same === 1 ? '' : 's'}</button>` : ''}
      <p class="p-hint">${IC.star(9).replace('<svg', '<svg style="display:inline;vertical-align:-1px;color:#ffc940"')} The three this weapon uses most. New ${wshort(t.w)} towers start with the one you chose last.</p>`;
  }
  function tabsHTML(t) {
    const ef = elFree(t), f = formOf(t);
    const tab = (id, name, sub, cls, style) => `<button class="p-tab${st.tab === id ? ' is-on' : ''}" data-act="tab" data-tab="${id}"${style || ''}><b>${name}</b><em class="${cls || ''}">${sub}</em></button>`;
    const laneOpen = LANES.some((l) => t.lanes[l] < 10);
    return `<div class="p-tabs">
      ${tab('lanes', 'Lanes', t.free > 0 && laneOpen ? IC.star(10) + t.free : LANES.reduce((a, l) => a + t.lanes[l], 0) + '/40', t.free > 0 && laneOpen ? 'is-gold' : '')}
      ${tab('form', 'Form', f ? (t.free > 0 && t.ups.some((u) => u < 3) ? IC.star(10) + ' upgrades' : IC.check.replace('14', '11').replace('14', '11') + ' ' + t.ups.reduce((a, b) => a + b, 0) + '/9') : canForm(t) ? IC.star(10) + ' ready' : t.lv < 12 ? 'level 12' : '3 points', f ? (t.free > 0 && t.ups.some((u) => u < 3) ? 'is-gold' : 'is-ok') : canForm(t) ? 'is-gold' : '')}
      ${tab('second', '2nd weapon', t.sec ? (canSyn(t) ? IC.star(10) + ' synergy' : wshort(t.sec)) : canSec(t) ? IC.star(10) + ' ready' : t.lv < 8 ? 'level 8' : '2 points', canSyn(t) || canSec(t) ? 'is-gold' : t.sec ? 'is-ok' : '')}
      ${tab('element', 'Element', t.el ? (ef > 0 ? IC.gem(10) + ef : D.E[t.el].name) : canEl(t) ? IC.gem(10) + ' ready' : 'level 14', t.el ? 'is-el' : canEl(t) ? 'is-gold' : '', t.el ? ` style="--c:${D.E[t.el].colour}"` : '')}
    </div>`;
  }
  function barRow(cls, icon, name, steps, rank, max, act, data, t, cost, sug, pool) {
    const full = rank >= max, poor = !full && (pool === undefined ? t.free : pool) < (cost || 1);
    const next = full ? steps[max - 1] || 'full' : steps[rank] || '';
    return `<button class="p-lane ${cls}${full ? ' is-full' : ''}${poor ? ' is-poor' : ''}${sug ? ' is-sug' : ''}" data-act="${act}" ${data} ${full || poor ? '' : 'data-hold="1"'} aria-label="${name}: ${rank} of ${max}. ${full ? 'Full' : 'Next step: ' + esc(next)}">
      <span class="p-l-ic">${icon}</span>
      <span class="p-l-mid"><span class="p-l-nm"><b>${name}</b><span class="p-pips">${Array.from({ length: max }, (_, i) => `<i class="${i < rank ? 'on' : ''}"></i>`).join('')}</span><i>${rank}/${max}</i></span><em>${full ? '' : 'next: '}${esc(next)}</em></span>
      <span class="p-plus">${full ? 'MAX' : poor ? 'no pts' : '+'}</span></button>`;
  }
  function contentHTML(t) {
    const W = D.W[t.w];
    if (st.aimAll) return nineHTML(t);
    if (st.tab === 'lanes') {
      const sg = sugLane(t);
      const nx = nextNeedy(t);
      return LANES.map((l) => barRow('ln-' + l, IC.lane[l], LANE_NAME[l], W.lanes[l], t.lanes[l], 10, 'lane', `data-lane="${l}"`, t, 1, sg === l)).join('') +
        `<p class="p-hint">${t.free > 0 ? '<b>Gold frame:</b> your last pick. Tap + for one step, hold + to keep going.' : nx && needs(nx) ? 'No points left on this tower. <b>Next</b> takes you to the nearest tower with something to spend.' : 'No points left. A point comes with every level: fight, or train with gold.'}</p>`;
    }
    if (st.tab === 'form') {
      const f = formOf(t);
      if (f) {
        return `<div class="p-mine"><b>${f.name}</b><em>best vs ${esc(f.best.toLowerCase())}</em></div>` +
          f.ups.map((u, i) => barRow('ln-up', IC.star(16), u.name, u.steps, t.ups[i], 3, 'up', `data-i="${i}"`, t, 1, false)).join('') +
          `<p class="p-hint">A form is for the whole run. Its three upgrades cost one point a step.</p>`;
      }
      const lock = t.lv < RULE.keystoneLevel, pick = st.pick && st.pick.kind === 'form' ? st.pick.i : -1, pf = pick >= 0 ? W.forms[pick] : null;
      return `<div class="p-forms">${W.forms.map((x, i) => `<button class="p-form${pick === i ? ' is-on' : ''}${lock ? ' is-lock' : ''}" data-act="pickform" data-i="${i}"><i style="background-image:url(img/t/${t.w}-${x.path}-1.webp)"></i><b>${x.name}</b><em>${esc(x.best)}</em></button>`).join('')}</div>
        <p class="p-say${pf ? '' : ' is-muted'}">${pf ? esc(pf.text) + (pf.trade ? `<small>${esc(pf.trade)}</small>` : '') : lock ? `A form opens at level ${RULE.keystoneLevel}. This tower is level ${t.lv}: let it fight, or train it with gold.` : 'A form changes how the tower fights, for the whole run. Tap a picture to see what it does.'}</p>
        <button class="p-btn p-take${pf && canForm(t) ? ' p-gold' : ' is-off'}" data-act="takeform">${pf ? (canForm(t) ? `Take ${pf.name} · 3 ${IC.star(13)}` : lock ? `From level ${RULE.keystoneLevel}` : 'Needs 3 points') : 'Choose one of the three'}</button>`;
    }
    if (st.tab === 'second') {
      if (t.sec) {
        const p = pairOf(t), bar = p.bar || ['+5%', '+10%', '+15%', '+20%', '+25%'].map((x) => D.W[t.sec].adds + ' effect ' + x);
        let h = `<div class="p-mine"><b>${esc(p.title)}</b><em style="color:#c27cff">from the ${wshort(t.sec)}</em></div>` + barRow('ln-sec', IC.star(16), D.W[t.sec].adds, bar, t.secRank, 5, 'secbar', '', t, 1, false);
        if (t.syn >= 0) h += `<div class="p-mine"><b>${esc(p.syn[t.syn].name)}</b><em>synergy</em></div><p class="p-say">${esc(p.syn[t.syn].text)}</p>`;
        else if (p.syn.length) {
          const lock = t.lv < RULE.hybridKeystoneLevel, pick = st.pick && st.pick.kind === 'syn' ? st.pick.i : -1, ps = pick >= 0 ? p.syn[pick] : null;
          h += `<div class="p-chips" style="grid-template-columns:1fr 1fr">${p.syn.map((x, i) => `<button class="p-chip${pick === i ? ' is-on' : ''}" data-act="picksyn" data-i="${i}" style="${lock ? 'opacity:.55' : ''}"><b>${esc(x.name)}</b><em>${lock ? 'synergy · level 20' : 'synergy · best vs ' + esc((x.best || '').toLowerCase())}</em></button>`).join('')}</div>
            <p class="p-say${ps ? '' : ' is-muted'}" style="min-height:32px">${ps ? esc(ps.text) : lock ? 'At level 20 the two weapons get a synergy: one of these two.' : 'Tap one of the two to see what it does.'}</p>
            <button class="p-btn p-take${ps && canSyn(t) ? ' p-gold' : ' is-off'}" data-act="takesyn">${ps ? (canSyn(t) ? `Take ${esc(ps.name)} · 3 ${IC.star(13)}` : lock ? 'From level 20' : 'Needs 3 points') : 'Choose one of the two'}</button>`;
        } else h += `<p class="p-hint">This pairing has no synergy in the prototype.</p>`;
        return h;
      }
      const lock = t.lv < RULE.gateway.level, others = WIDS.filter((x) => x !== t.w), pick = st.pick && st.pick.kind === 'sec' ? st.pick.w : null, pp = pick ? pairOf(t, pick) : null;
      return `<div class="p-chips">${others.map((x) => `<button class="p-chip${pick === x ? ' is-on' : ''}" data-act="picksec" data-w="${x}" style="${lock ? 'opacity:.55' : ''}"><b>${esc(D.W[x].adds)}</b><em>${wshort(x)}</em></button>`).join('')}</div>
        <p class="p-say${pp ? '' : ' is-muted'}">${pp ? `<b>${esc(pp.title)}.</b> ${esc(pp.text)}` : lock ? `A second weapon opens at level ${RULE.gateway.level}. This tower is level ${t.lv}.` : 'A second weapon adds one thing to every shot. Tap one to see what it adds.'}</p>
        <button class="p-btn p-take${pp && canSec(t) ? ' p-gold' : ' is-off'}" data-act="takesec">${pp ? (canSec(t) ? `Add ${esc(pp.title)} · 2 ${IC.star(13)}` : lock ? `From level ${RULE.gateway.level}` : 'Needs 2 points') : 'Choose one of the six'}</button>`;
    }
    // element
    if (t.el) {
      const E = D.E[t.el], ef = elFree(t);
      return `<div class="p-elhead" style="--c:${E.colour}">${elMark(t.el, 15)}${E.name} · ${ef} ${ef === 1 ? 'point' : 'points'} to spend<span>${esc(E.role)}</span></div>` +
        E.branches.map((b, bi) => {
          const k = t.elB[bi]; let acc = 0, cur = null;
          const fills = b.nodes.map((n) => { const got = Math.max(0, Math.min(n.ranks, k - acc)); if (!cur && got < n.ranks) cur = { n, got }; acc += n.ranks; return Math.round((got / n.ranks) * 100); });
          const full = k >= 11, cost = k === 10 ? 3 : 1, poor = !full && ef < cost;
          return `<button class="p-br${full ? ' is-full' : ''}${poor ? ' is-poor' : ''}" data-act="branch" data-b="${bi}" ${full || poor ? '' : 'data-hold="1"'} style="--c:${E.colour}">
            <span class="p-br-t"><b>${esc(b.name)}</b><span class="p-nodes">${fills.map((f) => `<i style="--f:${f}%"></i>`).join('')}</span><em>${full ? 'complete' : `next: ${esc(cur.n.name)} ${cur.got + 1}/${cur.n.ranks} · ${esc(cur.n.text)}`}</em></span>
            <span class="p-plus">${full ? 'MAX' : poor ? (cost === 3 ? 'needs 3' : 'no pts') : cost === 3 ? '+ 3' : '+'}</span></button>`;
        }).join('');
    }
    const ok = canEl(t), pick = st.pick && st.pick.kind === 'el' ? st.pick.el : null, pe = pick ? D.E[pick] : null;
    return `<div class="p-els">${Object.keys(D.E).map((e) => `<button class="p-elb${pick === e ? ' is-on' : ''}" data-act="pickel" data-el="${e}" style="--c:${D.E[e].colour};${ok ? '' : 'opacity:.55'}">${elMark(e, 14)}${D.E[e].name.replace('Electricity', 'Electric')}</button>`).join('')}</div>
      <p class="p-say${pe ? '' : ' is-muted'}">${pe ? `<b style="color:${pe.colour}">${pe.name}.</b> ${esc(pe.role)}. ${esc(pe.line)}` : ok ? 'An element is free and has its own points and its own tree. Tap one to see what it is good at.' : `An element opens at level ${RULE.element.level} for a tower that has a form.`}</p>
      <button class="p-btn p-take${pe && ok ? ' p-gold' : ' is-off'}" data-act="takeel">${pe ? (ok ? `Take ${pe.name} · free` : `From level ${RULE.element.level}, with a form`) : 'Choose one of the eight'}</button>`;
  }
  function statusLine(t) { return `<i class="p-dot${t.firing ? ' is-on' : ''}"></i>${t.firing ? 'firing' : 'waiting'}`; }

  /* ---- the dock: weapons, or (A) the tower's card */
  function trayHTML() {
    return `<div class="p-tray" role="toolbar" aria-label="Place a tower">${WIDS.map((w) => `<button class="p-wpn${st.placing && st.placing.w === w ? ' is-on' : ''}${st.gold < st.price ? ' is-poor' : ''}" data-w="${w}" aria-label="${D.W[w].name}, ${st.price} gold. Tap to choose it, or drag it onto the board.">
        ${w === 'plasma' ? '<i class="p-new"></i>' : ''}<span class="p-wpn-pic" style="background-image:url(img/t/${w}-plain-1.webp)"></span><span class="p-wpn-n">${wshort(w)}</span><span class="p-wpn-c num">${fmt(st.price)}</span></button>`).join('')}
      ${st.placing && st.placing.drag ? `<div class="p-back${st.placing.home ? ' is-hot' : ''}">${st.placing.home ? 'Let go to put it back' : 'Bring it back here to cancel'}</div>` : ''}</div>`;
  }
  function barHTML() {
    const p = st.placing, m = st.moving;
    if (m) {
      const t = st.towers.find((x) => x.id === m.id);
      return `<div class="p-bar"><div class="p-bar-t"><b>Move ${wshort(t.w)} · ${fmt(moveFee(t))} gold</b><span>${m.pad ? (dir === 'B' ? '' : 'Tap Move here, or another pad.') : 'Tap a lit pad. Its build and level stay.'}</span></div><button class="p-btn" data-act="cancelmove">Cancel</button></div>`;
    }
    if (p) {
      const line = p.drag ? (p.pad ? 'Let go to place it here.' : p.home ? 'Let go here to put it back.' : 'Carry it to a lit pad.') : p.pad ? 'Tap Place, or another pad.' : dir === 'B' ? 'Tap a lit pad: it stands at once. Undo follows.' : 'Tap a lit pad to see it there first.';
      return `<div class="p-bar"><div class="p-bar-t"><b>${wshort(p.w)} · ${fmt(st.price)} gold</b><span>${line}</span></div>${p.drag ? '' : '<button class="p-btn" data-act="cancelplace">Done</button>'}</div>`;
    }
    return `<div class="p-bar"><button class="p-wv" data-act="noop" aria-label="Next wave"><span class="p-wv-top"><b>Next: wave ${st.wave + 1} · <span data-r="wtime">${Math.ceil(st.nextIn)}s</span></b><em class="p-key">${st.board === 'late' ? 'ARMOUR' : 'CROWD'}</em></span><span class="p-wv-row">${st.board === 'late' ? 'Harvester · about 55 Grunts' : 'about 20 Grunts'}</span></button>
      <button class="p-btn p-go" data-act="call"><span class="p-2l"><b>Call now</b><em>+${st.board === 'late' ? 20 : 13} gold</em></span></button></div>`;
  }
  function cardHTML(t) {
    const nx = nextNeedy(t), W = D.W[t.w], has = needs(t);
    const row2 = st.selling
      ? `<div class="p-confirm"><p><b>Sell ${wshort(t.w)} for ${fmt(sellValue(t))} gold?</b><span>Its levels and points are lost.</span></p><button class="p-btn p-danger" data-act="sellyes">Sell</button><button class="p-btn p-cyan" data-act="sellno">Keep</button></div>`
      : st.aimOpen ? aimRow(t)
      : `<div class="p-c2"><button class="p-btn p-skl${st.open ? ' p-cyan' : has ? ' p-gold' : ''}" data-act="skills" aria-label="Skills: ${ptsLabel(t)}"><span class="p-2l"><b>${st.open ? IC.down + ' Close' : (t.free > 0 ? IC.star(13) + t.free + ' ' : elFree(t) > 0 ? IC.gem(13) + elFree(t) + ' ' : canEl(t) ? IC.gem(13) + ' ' : '') + 'Skills'}</b><em>${st.open ? 'the skills' : ptsLabel(t)}</em></span></button>${actionButtons(t, true)}</div>`;
    return `<div class="p-c1"><button class="p-pic" data-act="skills" style="${picStyle(t)}" aria-label="Open this tower's skills"></button>
      <button class="p-name" data-act="skills"><b>${W.short} <span>· ${esc(subName(t))}${t.sec ? ' + ' + wshort(t.sec) : ''}</span></b><em>Lv ${t.lv} · <b>${big(t.dps)}</b> dmg/s · ${statusLine(t)}</em><i class="p-xp"><i style="width:${Math.round(t.xp * 100)}%"></i></i></button>
      ${nx ? `<button class="p-btn p-next" data-act="next" aria-label="Next tower with something to spend">${IC.star(12)}Next${IC.next}</button>` : '<span></span>'}
      <button class="p-x" data-act="close" aria-label="Close">${IC.cross}</button></div>${row2}`;
  }
  function renderDock() {
    const t = T();
    if (dir === 'A' && t && !st.moving) dock.innerHTML = cardHTML(t);
    else dock.innerHTML = barHTML() + trayHTML();
  }
  function renderDrawer() {
    if (!drawer) return;
    const t = T();
    const open = !!t && st.open && !st.moving;
    drawer.classList.toggle('is-open', open);
    clearTimeout(drawer._t);
    if (!open) { world.style.transform = ''; drawer._t = setTimeout(() => { if (!drawer.classList.contains('is-open')) drawer.innerHTML = ''; }, 260); return; }
    const head = dir === 'B' ? (() => { const nx = nextNeedy(t); return `<div class="p-shead"><span class="p-pic" style="${picStyle(t)}"></span>
        <div class="p-name"><b>${D.W[t.w].short} <span>· ${esc(subName(t))}${t.sec ? ' + ' + wshort(t.sec) : ''}</span></b><em>Lv ${t.lv} · <b>${big(t.dps)}</b> dmg/s · ${ptsLabel(t)}</em></div>
        ${nx ? `<button class="p-btn p-next" data-act="next">${IC.star(12)}Next${IC.next}</button>` : '<span></span>'}<button class="p-ib" data-act="skills" aria-label="Close the skills">${IC.down}</button></div>`; })() : '';
    drawer.innerHTML = head + (st.aimAll ? `<div class="p-mine"><b>What ${wshort(t.w)} aims at</b><span>tap one</span></div>` : tabsHTML(t)) + `<div class="p-dc">${contentHTML(t)}</div>`;
    // the board slides up just enough when the selected tower would lie under the sheet
    const coverH = drawer.offsetHeight - (dir === 'B' ? 109 : 0), need = gy(t.r) + 22 - (436 - coverH);
    world.style.transform = need > 0 ? `translateY(${-Math.min(coverH, Math.ceil(need))}px)` : '';
  }
  /* ---- B: the tag on the tower */
  function renderTag() {
    over.querySelectorAll('.p-tag').forEach((n) => n.remove());
    if (dir !== 'B') return;
    const t = T();
    if (!t || st.open || st.moving) return;
    const x = gx(t.c), y = gy(t.r), g = grow(t), Wd = 262, Hh = st.selling ? 86 : 86;
    let top = y - 1.22 * S * g - Hh - 8, above = true;
    if (top < 4) { top = y + 0.62 * S + 10; above = false; }
    const left = Math.max(4, Math.min(390 - Wd - 4, x - Wd / 2));
    const tr = trainBtns(t), fav = FAV[t.w], ci = fav.indexOf(t.aim);
    const body = st.selling
      ? `<div class="p-tag-h"><b>Sell ${wshort(t.w)} for ${fmt(sellValue(t))} gold?</b></div><div class="p-tag-r" style="grid-template-columns:1fr 1fr"><button class="p-btn p-danger" data-act="sellyes">Sell</button><button class="p-btn p-cyan" data-act="sellno">Keep</button></div>`
      : `<div class="p-tag-h"><b>${wshort(t.w)}</b> Lv ${t.lv} · <i>${big(t.dps)}</i> dmg/s · ${statusLine(t)}</div>
        <div class="p-tag-r"><button class="p-btn${needs(t) ? ' p-gold' : ''}" data-act="skills" aria-label="Skills: ${ptsLabel(t)}"><span class="p-2l"><b>${t.free > 0 ? IC.star(12) + t.free : elFree(t) > 0 ? IC.gem(12) + elFree(t) : canEl(t) ? IC.gem(12) : IC.star(12)}</b><em>Skills</em></span></button>
          <button class="p-btn${tr.can1 ? '' : ' is-off'}" data-act="train" data-hold="1" aria-label="Train one level. Hold to keep training."><span class="p-2l"><em>Train</em><b>${tr.top ? 'top' : IC.coin(11) + short(tr.c1)}</b></span></button>
          <button class="p-btn" data-act="aimcycle" aria-label="Aims at ${AIM_SHORT[t.aim]}. Tap for the next of three. Hold for all nine."><span class="p-2l"><em>${AIM_TINY[t.aim]}</em><span class="p-cyc">${fav.map((_, i) => `<i class="${i === ci ? 'on' : ''}"></i>`).join('')}</span></span></button>
          <button class="p-btn" data-act="move"><span class="p-2l"><em>Move</em><b>${IC.coin(11)}${short(moveFee(t))}</b></span></button>
          <button class="p-btn is-dash" data-act="sell" style="border-style:dashed!important"><span class="p-2l"><em>Sell</em><b>+${short(sellValue(t))}</b></span></button></div>`;
    over.insertAdjacentHTML('beforeend', `<div class="p-tag ${above ? 'is-above' : 'is-below'}" style="left:${left}px;top:${top}px">${body}<i class="p-tag-arrow" style="left:${Math.max(16, Math.min(Wd - 16, x - left))}px"></i></div>`);
  }
  /* ---- C: the tower's page */
  function renderPage() {
    if (!page) return;
    const t = T(), open = !!t && st.open;
    page.classList.toggle('is-open', open);
    ph.classList.toggle('is-page', open);
    if (!open) return;
    const W = D.W[t.w], ef = elFree(t), ix = st.towers.indexOf(t) + 1, needy = st.towers.filter(needs).length;
    const act = st.selling
      ? `<div class="p-confirm"><p><b>Sell ${wshort(t.w)} for ${fmt(sellValue(t))} gold?</b><span>Its levels and points are lost.</span></p><button class="p-btn p-danger" data-act="sellyes">Sell</button><button class="p-btn p-cyan" data-act="sellno">Keep</button></div>`
      : `<div class="p-pg-act">${actionButtons(t, true)}</div>`;
    page.innerHTML = `<div class="p-pg-top"><button class="p-btn p-cyan" data-act="close">${IC.prev} Fight</button><h3>${esc(W.name)}<span>${esc(subName(t))}${t.sec ? ' + ' + wshort(t.sec) : ''}</span></h3>
        <span style="display:flex;gap:4px"><span class="p-pts${t.free ? '' : ' is-zero'}">${IC.star(13)}${t.free}</span>${t.el ? `<span class="p-pts is-el${ef ? '' : ' is-zero'}" style="--c:${D.E[t.el].colour}">${IC.gem(13)}${ef}</span>` : ''}</span></div>
      <div class="p-hero"><div class="p-hero-pic" style="${picStyle(t)}"></div><div class="p-hero-r">
        <div class="p-hero-lv"><span>Level</span><b class="num">${t.lv}</b><span>${fmt(t.kills)} kills · aims ${AIM_SHORT[t.aim]}</span></div><i class="p-xp" style="height:5px"><i style="width:${Math.round(t.xp * 100)}%"></i></i>
        <div class="p-stats"><div class="p-stat is-dps"><em>Dmg/s</em><b class="num">${big(t.dps)}</b></div><div class="p-stat"><em>Reach</em><b class="num">${t.range.toFixed(1)}</b></div><div class="p-stat"><em>Spent</em><b class="num">${t.lv - t.free}</b></div><div class="p-stat"><em>Sells</em><b class="num">${short(sellValue(t))}</b></div></div></div></div>
      ${st.aimAll ? `<div class="p-mine"><b>What ${wshort(t.w)} aims at</b><span>tap one</span></div>` : tabsHTML(t)}
      <div class="p-dc">${contentHTML(t)}</div>
      ${act}
      <div class="p-roster"><button class="p-btn" data-act="prevtower">${IC.prev} Tower</button><button class="p-btn${needy && nextNeedy(t) ? ' p-gold' : ' is-off'}" data-act="next">${IC.star(13)} Next to spend${IC.next}</button><button class="p-btn" data-act="nexttower">Tower ${ix}/${st.towers.length} ${IC.next}</button></div>`;
  }
  function renderBubbles() {
    over.querySelectorAll('.p-bub,.p-held').forEach((n) => n.remove());
    const p = st.placing, m = st.moving;
    if (p && p.pad) {
      const x = gx(p.pad[0]), y = gy(p.pad[1]) - S * 1.25;
      const cov = `reaches <b>${st.coverTiles || 0}</b> lane ${st.coverTiles === 1 ? 'tile' : 'tiles'}`;
      over.insertAdjacentHTML('beforeend', `<div class="p-bub" style="left:${Math.max(70, Math.min(320, x))}px;top:${Math.max(64, y)}px">${p.drag || dir === 'B' ? '' : `<button class="p-btn p-gold" data-act="placeyes">Place · ${fmt(st.price)}</button>`}<span class="p-bub-t">${wshort(p.w)} · ${p.drag ? '<b>' + fmt(st.price) + '</b> gold · ' : ''}${cov}</span></div>`);
    } else if (p && p.drag && p.bad) {
      over.insertAdjacentHTML('beforeend', `<div class="p-bub" style="left:${Math.max(70, Math.min(320, p.bad[0]))}px;top:${Math.max(30, p.bad[1] - 30)}px"><span class="p-bub-t is-bad">Not here: use a lit pad</span></div>`);
    }
    if (m && m.pad && dir !== 'B') {
      const t = st.towers.find((x) => x.id === m.id), x = gx(m.pad[0]), y = gy(m.pad[1]) - S * 1.3 * grow(t);
      over.insertAdjacentHTML('beforeend', `<div class="p-bub" style="left:${Math.max(70, Math.min(320, x))}px;top:${Math.max(64, y)}px"><button class="p-btn p-gold" data-act="moveyes">Move here · ${fmt(moveFee(t))}</button><span class="p-bub-t">reaches <b>${st.coverTiles || 0}</b> lane tiles</span></div>`);
    }
  }
  function renderGold() {
    goldSheet.classList.toggle('is-open', st.goldOpen);
    if (!st.goldOpen) return;
    const low = st.towers.filter((t) => t.lv < RULE.levelCap), one = low.reduce((a, t) => a + trainCost(t.lv), 0);
    const plan = planAll();
    goldSheet.innerHTML = `<div class="p-gs-h"><span>Gold for all towers: <b class="num">${fmt(st.gold)}</b></span><button class="p-x" data-act="gold" aria-label="Close">${IC.cross}</button></div>
      <button class="p-btn p-gs-b${low.length && st.gold >= one ? ' p-gold' : ' is-off'}" data-act="trainall1"><span><b>Train every tower one level</b><em>${low.length} towers · +${low.length} points</em></span><b>${IC.coin(13)} ${fmt(one)}</b></button>
      <button class="p-btn p-gs-b${plan.n ? ' p-gold' : ' is-off'}" data-act="trainallmax"><span><b>Train as far as the gold goes</b><em>lowest towers first · +${plan.n} levels</em></span><b>${IC.coin(13)} ${fmt(plan.sum)}</b></button>
      <p class="p-hint">Nothing is spent until you tap. Each level is one point on that tower.</p>`;
  }
  function planAll() {
    const lv = st.towers.map((t) => t.lv); let gold = st.gold, n = 0, sum = 0;
    for (let guard = 0; guard < 2000; guard++) {
      let bi = -1; for (let i = 0; i < lv.length; i++) if (lv[i] < RULE.levelCap && (bi < 0 || lv[i] < lv[bi])) bi = i;
      if (bi < 0) break; const c = trainCost(lv[bi]); if (c > gold) break; gold -= c; sum += c; lv[bi]++; n++;
    }
    return { lv, n, sum };
  }
  function renderAll() { renderHud(); renderTowers(); renderPads(); renderDock(); renderDrawer(); renderTag(); renderPage(); renderBubbles(); renderGold(); }
  function renderSel() { renderTowers(); renderPads(); renderDock(); renderDrawer(); renderTag(); renderPage(); renderBubbles(); }

  let toastTimer = 0;
  function toast(text, kind, undo) {
    clearTimeout(toastTimer);
    toastEl.className = 'p-toast' + (kind === 'bad' ? ' is-bad' : '');
    toastEl.innerHTML = `<div><span>${text}</span>${undo ? '<button class="p-btn" data-act="undo">Undo</button>' : ''}</div>`;
    st.undo = undo || null;
    toastTimer = setTimeout(() => { toastEl.innerHTML = ''; st.undo = null; }, undo ? 5000 : 2400);
  }
  function float(x, y, text) {
    const el = document.createElement('span'); el.className = 'p-float'; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px';
    over.appendChild(el); setTimeout(() => el.remove(), 900);
  }

  /* ------------------------------------------------------------ what the player can do */
  function select(id) {
    st.selling = false; st.aimOpen = false; st.aimAll = false; st.pick = null;
    const was = st.sel;
    st.sel = id;
    const t = T();
    if (!t) { st.open = false; }
    else {
      if (dir === 'C') st.open = true;
      // the tab that has something to do comes first
      if (was !== id) st.tab = canForm(t) ? 'form' : t.free > 0 && LANES.some((l) => t.lanes[l] < 10) ? 'lanes' : canSyn(t) || canSec(t) ? 'second' : canEl(t) || elFree(t) > 0 ? 'element' : t.free > 0 && t.form >= 0 && t.ups.some((u) => u < 3) ? 'form' : 'lanes';
      emit('select');
    }
    renderHud(); renderSel();
  }
  function levelUp(t, n) {
    for (let i = 0; i < n; i++) { if (t.lv >= RULE.levelCap) break; t.lv++; t.free++; t.dps *= 1.045; }
    t.upAt = st.t; t.newAt = st.t;
  }
  function spend(t, n) { t.free -= n; emit('spend'); }
  const ACT = {
    noop() {},
    pause() { st.paused = !st.paused; renderHud(); },
    speed() { st.speed = st.speed === 3 ? 1 : st.speed + 1; renderHud(); },
    call() { st.nextIn = 0.01; st.gold += st.board === 'late' ? 20 : 13; toast(`Wave ${st.wave + 1} called early.`); },
    gold() { st.goldOpen = !st.goldOpen; renderHud(); renderGold(); if (st.goldOpen) emit('goldopen'); },
    close() { select(null); },
    skills() { const t = T(); if (!t) return; st.open = dir === 'C' ? true : !st.open; st.aimAll = false; st.aimOpen = false; st.selling = false; if (st.open) emit('open'); renderSel(); },
    tab(el) { st.tab = el.dataset.tab; st.pick = null; renderSel(); },
    next() { const n = nextNeedy(T()); if (n) { const keep = st.open; select(n.id); st.open = dir === 'C' ? true : keep; renderSel(); emit('next'); } },
    prevtower() { const i = st.towers.indexOf(T()); select(st.towers[(i - 1 + st.towers.length) % st.towers.length].id); },
    nexttower() { const i = st.towers.indexOf(T()); select(st.towers[(i + 1) % st.towers.length].id); },
    lane(el) { const t = T(), l = el.dataset.lane; if (!t || t.free < 1 || t.lanes[l] >= 10) return false; const sg = sugLane(t) === l; t.lanes[l]++; t.last = l; t.dps *= l === 'power' ? 1.06 : l === 'speed' ? 1.07 : l === 'spread' ? 1.03 : 1; if (l === 'reach') t.range *= 1.03; spend(t, 1); if (sg) emit('suggest'); renderSel(); return true; },
    up(el) { const t = T(), i = +el.dataset.i; if (!t || t.free < 1 || t.ups[i] >= 3) return false; t.ups[i]++; t.dps *= 1.04; spend(t, 1); renderSel(); return true; },
    secbar() { const t = T(); if (!t || t.free < 1 || t.secRank >= 5) return false; t.secRank++; t.dps *= 1.03; spend(t, 1); renderSel(); return true; },
    pickform(el) { st.pick = { kind: 'form', i: +el.dataset.i }; renderSel(); },
    takeform() { const t = T(); if (!t || !st.pick || st.pick.kind !== 'form') return; if (!canForm(t)) { toast(t.lv < 12 ? 'A form opens at level 12.' : 'A form costs 3 points.', 'bad'); return; } t.form = st.pick.i; t.img = `${t.w}-${D.W[t.w].forms[t.form].path}-1.webp`; t.dps *= 1.3; st.pick = null; spend(t, 3); emit('form'); toast(`${D.W[t.w].forms[t.form].name}: taken.`); renderSel(); },
    picksec(el) { st.pick = { kind: 'sec', w: el.dataset.w }; renderSel(); },
    takesec() { const t = T(); if (!t || !st.pick || st.pick.kind !== 'sec') return; if (!canSec(t)) { toast(t.lv < 8 ? 'A second weapon opens at level 8.' : 'A second weapon costs 2 points.', 'bad'); return; } t.sec = st.pick.w; t.dps *= 1.12; st.pick = null; spend(t, 2); toast(`${pairOf(t).title}: added.`); renderSel(); },
    picksyn(el) { st.pick = { kind: 'syn', i: +el.dataset.i }; renderSel(); },
    takesyn() { const t = T(); if (!t || !st.pick || st.pick.kind !== 'syn') return; if (!canSyn(t)) { toast(t.lv < 20 ? 'A synergy opens at level 20.' : 'A synergy costs 3 points.', 'bad'); return; } t.syn = st.pick.i; t.dps *= 1.2; st.pick = null; spend(t, 3); toast(`${pairOf(t).syn[t.syn].name}: taken.`); renderSel(); },
    pickel(el) { st.pick = { kind: 'el', el: el.dataset.el }; renderSel(); },
    takeel() { const t = T(); if (!t || !st.pick || st.pick.kind !== 'el') return; if (!canEl(t)) { toast('An element needs level 14 and a form.', 'bad'); return; } t.el = st.pick.el; t.elB = [0, 0, 0]; st.pick = null; emit('element'); toast(`${D.E[t.el].name}: taken. It has its own points.`); renderSel(); },
    branch(el) { const t = T(), b = +el.dataset.b; if (!t || !t.el) return false; const k = t.elB[b], cost = k === 10 ? 3 : 1; if (k >= 11 || elFree(t) < cost) return false; t.elB[b]++; emit('spend'); renderSel(); return true; },
    train() { const t = T(); if (!t) return false; if (t.lv >= RULE.levelCap) { toast('Level 40 is the top.', 'bad'); return false; } const c = trainCost(t.lv); if (st.gold < c) { toast(`Training to level ${t.lv + 1} costs ${fmt(c)} gold.`, 'bad'); return false; } st.gold -= c; levelUp(t, 1); float(gx(t.c), gy(t.r) - 24, 'Lv ' + t.lv); emit('train'); tickHud(); renderSel(); renderGold(); return true; },
    trainmax() { const t = T(); if (!t) return; const tr = trainBtns(t); if (tr.n < 1) { toast(tr.top ? 'Level 40 is the top.' : 'Not enough gold for a level.', 'bad'); return; } st.gold -= tr.sum; levelUp(t, tr.n); float(gx(t.c), gy(t.r) - 24, '+' + tr.n + ' levels'); toast(`${wshort(t.w)} trained to level ${t.lv}: +${tr.n} ${tr.n === 1 ? 'point' : 'points'}.`); emit('train'); tickHud(); renderSel(); renderGold(); },
    trainall1() { const low = st.towers.filter((t) => t.lv < RULE.levelCap), one = low.reduce((a, t) => a + trainCost(t.lv), 0); if (!low.length || st.gold < one) { toast('Not enough gold for every tower.', 'bad'); return; } st.gold -= one; low.forEach((t) => levelUp(t, 1)); st.goldOpen = false; toast(`${low.length} towers trained: one point each.`); emit('trainall'); renderAll(); },
    trainallmax() { const plan = planAll(); if (!plan.n) { toast('Not enough gold for a level.', 'bad'); return; } st.gold -= plan.sum; st.towers.forEach((t, i) => { if (plan.lv[i] > t.lv) levelUp(t, plan.lv[i] - t.lv); }); st.goldOpen = false; toast(`+${plan.n} levels, the lowest towers first.`); emit('trainall'); renderAll(); },
    aim() { const t = T(); if (!t) return; if (dir === 'C') { st.aimAll = !st.aimAll; } else { st.aimOpen = true; st.selling = false; } renderSel(); },
    aimback() { st.aimOpen = false; st.aimAll = false; renderSel(); },
    aimall() { st.aimAll = true; st.aimOpen = false; st.open = true; renderSel(); },
    aimalso() { st.aimAlso = !st.aimAlso; renderSel(); },
    setaim(el) { const t = T(); if (!t) return; t.aim = el.dataset.m; let n = 0; if (st.aimAll && st.aimAlso) st.towers.forEach((x) => { if (x.w === t.w && x.id !== t.id) { x.aim = t.aim; n++; } }); const wasAll = st.aimAll; st.aimOpen = false; st.aimAll = false; if (wasAll && dir !== 'C') st.open = false; toast(`${wshort(t.w)} aims: ${AIM_SHORT[t.aim]}${n ? ` · and ${n} more` : ''}`); emit('aim'); renderSel(); },
    aimcycle() { const t = T(); if (!t) return; const fav = FAV[t.w]; t.aim = fav[(fav.indexOf(t.aim) + 1) % fav.length]; toast(`${wshort(t.w)} aims: ${AIM_SHORT[t.aim]}`); emit('aim'); renderSel(); },
    sell() { st.selling = true; st.aimOpen = false; renderSel(); },
    sellno() { st.selling = false; renderSel(); },
    sellyes() { const t = T(); if (!t) return; const v = sellValue(t); st.gold += v; st.towers = st.towers.filter((x) => x !== t); st.sel = null; st.open = false; st.selling = false; toast(`Sold for ${fmt(v)} gold.`); emit('sell'); renderAll(); },
    move() { const t = T(); if (!t) return; st.moving = { id: t.id, pad: null }; st.open = false; st.selling = false; st.aimOpen = false; renderHud(); renderSel(); },
    cancelmove() { st.moving = null; if (dir === 'C' && T()) st.open = true; renderHud(); renderSel(); },
    moveyes() { const m = st.moving; if (!m || !m.pad) return; doMove(m.id, m.pad); },
    cancelplace() { st.placing = null; renderSel(); },
    placeyes() { const p = st.placing; if (p && p.pad) placeAt(p.w, p.pad, true); },
    undo() { if (st.undo) { st.undo(); st.undo = null; toastEl.innerHTML = ''; renderAll(); } },
  };
  function doMove(id, pad) {
    const t = st.towers.find((x) => x.id === id), fee = moveFee(t);
    if (st.gold < fee) { toast(`Moving costs ${fmt(fee)} gold.`, 'bad'); return; }
    const from = [t.c, t.r]; st.gold -= fee; t.c = pad[0]; t.r = pad[1]; st.moving = null; st.sel = dir === 'C' ? null : t.id;
    toast(`${wshort(t.w)} moved for ${fmt(fee)} gold.`, '', dir === 'B' ? () => { t.c = from[0]; t.r = from[1]; st.gold += fee; } : null);
    emit('move'); renderAll();
  }
  function placeAt(w, pad, keepArmed) {
    if (st.gold < st.price) { toast(`A tower costs ${fmt(st.price)} gold now.`, 'bad'); st.placing = null; renderSel(); return; }
    const price = st.price;
    const t = { id: ++st.nextId, c: pad[0], r: pad[1], w, lv: 1, free: 1, form: -1, ups: [0, 0, 0], sec: null, secRank: 0, syn: -1, el: null, elB: [0, 0, 0], lanes: { speed: 0, power: 0, reach: 0, spread: 0 }, dps: BASE[w][0], range: BASE[w][1], aim: FAV[w][0], img: w + '-plain-1.webp', xp: 0, kills: 0, price, last: null, firing: false, newAt: st.t };
    st.towers.push(t); st.gold -= price; st.price = Math.round(price * 1.25);
    st.placing = keepArmed && st.gold >= st.price ? { w, pad: null } : null;
    const undo = () => { st.towers = st.towers.filter((x) => x !== t); st.gold += price; st.price = price; if (st.sel === t.id) st.sel = null; };
    toast(`${wshort(w)} placed for ${fmt(price)} gold.${st.placing ? ' Tap another pad, or Done.' : ''}`, '', dir === 'B' ? undo : null);
    emit('place' + (w === 'plasma' ? '-plasma' : '')); emit('place'); renderAll();
  }

  /* ------------------------------------------------------------ input */
  const scale = () => ph.getBoundingClientRect().width / 390;
  function stagePoint(cx, cy) { const r = world.getBoundingClientRect(), k = r.width / 390; return { x: (cx - r.left) / k, y: (cy - r.top) / k }; }
  function nearPad(x, y, maxTiles) {
    const px = (x - G.ox) / S, py = (y - G.oy) / S; let best = null, bd = maxTiles * maxTiles;
    for (const p of G.pads) { if (!freePad(p[0], p[1])) continue; const d = (p[0] + 0.5 - px) ** 2 + (p[1] + 0.5 - py) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  }
  // Buttons that repeat while held (+, Train) and the aim button of B. The press is captured by the phone itself,
  // so that its end always arrives, whatever was redrawn under the finger in between: a hold can never run on.
  let hold = null, held = false, swallow = false, skipClick = false;
  function run(el) { const f = ACT[el.dataset.act]; return f ? f(el) : undefined; }
  ph.addEventListener('click', (e) => {
    if (skipClick) { skipClick = false; return; }
    const el = e.target.closest('[data-act]');
    if (!el || !ph.contains(el)) return;
    run(el);
  });
  function stopHold() { if (hold) { clearTimeout(hold.t); clearInterval(hold.i); } }
  ph.addEventListener('pointerdown', (e) => {
    held = false; skipClick = false;
    stopHold(); hold = null;
    const el = e.target.closest('[data-hold],[data-act=aimcycle]');
    if (!el || e.button > 0) return;
    const act = el.dataset.act, data = Object.assign({}, el.dataset);
    try { ph.setPointerCapture(e.pointerId); } catch (_) { /* the window's listeners still end the hold */ }
    const h = hold = { id: e.pointerId, act, data, x: e.clientX, y: e.clientY, i: 0, t: 0 };
    h.t = setTimeout(() => {
      if (hold !== h) return;
      held = true;
      if (act === 'aimcycle') { ACT.aimall(); return; }
      const step = () => { if (hold !== h) return; const ok = ACT[act]({ dataset: data }); if (ok === false) stopHold(); else emit('hold'); };
      step(); h.i = setInterval(step, 170);
    }, 420);
  });
  ph.addEventListener('pointerup', (e) => {
    const h = hold; if (!h || h.id !== e.pointerId) return;
    stopHold(); hold = null;
    // a short press is a tap: it acts once, here (the click that may follow is not counted again)
    if (!held && Math.hypot(e.clientX - h.x, e.clientY - h.y) < 14 * scale()) ACT[h.act]({ dataset: h.data });
    skipClick = true;
  });
  ph.addEventListener('pointercancel', (e) => { if (hold && hold.id === e.pointerId) { stopHold(); hold = null; } });
  ['pointerup', 'pointercancel', 'blur'].forEach((n) => window.addEventListener(n, () => { stopHold(); }));
  ph.addEventListener('contextmenu', (e) => e.preventDefault());

  // the board: a tap on a tower, a pad or the ground
  stage.addEventListener('click', (e) => {
    if (e.target.closest('[data-act],.p-drawer,.p-tag,.p-bub')) return;
    if (skipClick) return; // the end of a press on a holding button is not a tap on the board
    if (swallow) { swallow = false; return; }
    const p = stagePoint(e.clientX, e.clientY);
    if (st.placing || st.moving) {
      const pad = nearPad(p.x, p.y, 0.75);
      if (!pad) { const hit = towerAt(p); if (hit && st.placing) { st.placing = null; select(hit.id); return; } toast('Not there: use a lit pad.', 'bad'); return; }
      if (st.placing) {
        const cur = st.placing.pad;
        if (dir === 'B' || (cur && cur[0] === pad[0] && cur[1] === pad[1])) placeAt(st.placing.w, pad, true);
        else { st.placing.pad = pad; renderSel(); }
      } else {
        const cur = st.moving.pad;
        if (dir === 'B' || (cur && cur[0] === pad[0] && cur[1] === pad[1])) doMove(st.moving.id, pad);
        else { st.moving.pad = pad; renderSel(); }
      }
      return;
    }
    const hit = towerAt(p);
    if (hit) select(hit.id === st.sel && dir !== 'C' && !st.open ? null : hit.id);
    else if (st.sel !== null) select(null);
  });
  function towerAt(p) {
    let best = null, bd = 1e9;
    for (const t of st.towers) {
      const g = grow(t), dx = (p.x - gx(t.c)) / (S * 0.62 * g), dy = (p.y - (gy(t.r) - S * 0.22 * g)) / (S * 0.8 * g), d = dx * dx + dy * dy;
      if (d < 1 && d < bd) { bd = d; best = t; }
    }
    return best;
  }
  // the dock's weapons: a tap chooses, a drag carries the tower onto the board
  let press = null;
  const LIFT = 52;
  dock.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.p-wpn'); if (!b || e.button > 0) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, w: b.dataset.w, on: false, el: b }; swallow = false;
    try { b.setPointerCapture(e.pointerId); } catch (_) { /* touch works without it */ }
  });
  dock.addEventListener('pointermove', (e) => {
    const p = press; if (!p || p.id !== e.pointerId) return;
    if (!p.on) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 9 * scale()) return;
      swallowWpn = true;
      if (st.gold < st.price) { toast(`A tower costs ${fmt(st.price)} gold now.`, 'bad'); press = null; return; }
      p.on = true; st.sel = null; st.open = false; st.moving = null;
      st.placing = { w: p.w, pad: null, drag: true, home: true };
      dragEl.hidden = false; dragEl.innerHTML = `<img src="img/t/${p.w}-plain-1.webp" alt="">`;
      renderSelKeepTray(); emit('drag');
    }
    moveDrag(e.clientX, e.clientY);
  });
  const endDrag = (e, drop) => {
    const p = press; if (!p || p.id !== e.pointerId) return; press = null;
    if (!p.on) return;
    dragEl.hidden = true;
    const pl = st.placing;
    if (drop && pl && pl.pad) placeAt(pl.w, pl.pad, false);
    else { st.placing = null; if (drop) { toast(pl && pl.home ? 'Put back. Nothing spent.' : 'Not placed. Nothing spent.'); emit('cancel'); } renderAll(); }
  };
  dock.addEventListener('pointerup', (e) => endDrag(e, true));
  dock.addEventListener('pointercancel', (e) => endDrag(e, false));
  let swallowWpn = false;
  dock.addEventListener('click', (e) => {
    const b = e.target.closest('.p-wpn'); if (!b) return;
    if (swallowWpn) { swallowWpn = false; return; }
    const w = b.dataset.w;
    if (st.placing && st.placing.w === w) { st.placing = null; renderSel(); return; }
    if (st.gold < st.price) { toast(`A tower costs ${fmt(st.price)} gold now. You have ${fmt(st.gold)}.`, 'bad'); return; }
    st.sel = null; st.open = false; st.moving = null; st.placing = { w, pad: null };
    toast(`${wshort(w)}: ${esc(D.W[w].line)}`); emit('arm'); renderHud(); renderSel();
  });
  function renderSelKeepTray() {
    // while a weapon is dragged its button keeps the pointer: only the bar and the "put it back" zone change
    renderTowers(); renderPads(); renderDrawer(); renderTag(); renderPage(); renderBubbles();
    const bar = dock.querySelector('.p-bar'); if (bar) bar.outerHTML = barHTML();
    const tray = dock.querySelector('.p-tray'); let back = tray && tray.querySelector('.p-back');
    if (tray && st.placing && st.placing.drag) {
      if (!back) { tray.insertAdjacentHTML('beforeend', '<div class="p-back"></div>'); back = tray.querySelector('.p-back'); }
      back.classList.toggle('is-hot', !!st.placing.home); back.textContent = st.placing.home ? 'Let go to put it back' : 'Bring it back here to cancel';
    }
  }
  function moveDrag(cx, cy) {
    const pl = st.placing; if (!pl) return;
    const r = ph.getBoundingClientRect(), k = r.width / 390, dr = dock.getBoundingClientRect();
    const home = cy >= dr.top;
    const sp = stagePoint(cx, cy - LIFT * k);
    let pad = null, bad = null;
    if (!home) { pad = nearPad(sp.x, sp.y, 1.3); if (!pad && sp.y > 0 && sp.y < 436) bad = [sp.x, sp.y]; }
    dragEl.style.left = (cx - r.left) / k + 'px'; dragEl.style.top = (cy - r.top) / k - (home ? 26 : LIFT) + 'px';
    dragEl.style.visibility = pad ? 'hidden' : 'visible';
    const same = (a, b) => (a === b) || (a && b && a[0] === b[0] && a[1] === b[1]);
    if (!same(pad, pl.pad) || home !== pl.home || !!bad !== !!pl.bad) { pl.pad = pad; pl.home = home; pl.bad = bad; renderSelKeepTray(); }
    else if (bad) { pl.bad = bad; renderBubbles(); }
  }

  /* ------------------------------------------------------------ the fight goes on behind */
  let last = performance.now(), acc = 0, raf = 0, visible = true;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const real = Math.min(0.1, (now - last) / 1000); last = now;
    if (!visible) return;
    const stopped = st.paused || (dir === 'C' && st.open);
    if (stopped) return;
    const dt = real * st.speed;
    st.t += real;
    st.nextIn -= dt;
    if (st.nextIn <= 0) { st.wave++; st.nextIn = 18; st.burst = st.board === 'late' ? 12 : 6; renderDock2(); }
    st.spawn -= dt;
    if (st.spawn <= 0) { st.spawn = st.burst > 0 ? 0.28 : st.board === 'late' ? 0.95 : 1.6; if (st.burst > 0) st.burst--; if (st.foes.length < 60) spawnFoe(); }
    for (let i = st.foes.length - 1; i >= 0; i--) {
      const f = st.foes[i];
      f.d += f.v * dt;
      if (f.d >= f.die) { killFoe(f); st.foes.splice(i, 1); continue; }
      const p = laneAt(f.d), row = ((Math.round(p.a / (Math.PI / 4)) % 8) + 8) % 8, fr = Math.floor(f.d * 2.4) % 4;
      f.el.style.transform = `translate(${(G.ox + p.x * S).toFixed(1)}px,${(G.oy + p.y * S).toFixed(1)}px)`;
      f.el.style.backgroundPosition = `${-fr * 46}px ${-row * 46}px`;
      if (f.d > f.hit) { f.el.style.setProperty('--bar', 1); f.el.style.setProperty('--hp', Math.max(8, Math.round(100 * (1 - (f.d - f.hit) / Math.max(0.1, f.die - f.hit)))) + '%'); }
      f.x = p.x; f.y = p.y;
    }
    acc += real;
    if (acc > 0.33) { acc = 0; tickHud(); firing(); }
  }
  function renderDock2() { if (!st.placing && !st.moving && !(dir === 'A' && T())) { const bar = dock.querySelector('.p-bar'); if (bar) bar.outerHTML = barHTML(); } }
  function spawnFoe() {
    const el = document.createElement('i'); el.className = 'p-foe'; el.innerHTML = '<i></i>'; foesEl.appendChild(el);
    const die = laneLen * (st.board === 'late' ? 0.1 + Math.random() * 0.62 : 0.25 + Math.random() * 0.55);
    st.foes.push({ el, d: 0, v: 0.85 + Math.random() * 0.25, die, hit: die * (0.3 + Math.random() * 0.4), x: 0, y: 0 });
  }
  function killFoe(f) {
    f.el.remove();
    st.gold += st.board === 'late' ? 55 + Math.round(Math.random() * 60) : 4 + Math.round(Math.random() * 5);
    const near = st.towers.filter((t) => Math.hypot(t.c + 0.5 - f.x, t.r + 0.5 - f.y) <= t.range + 0.3);
    if (!near.length) return;
    const t = near[Math.floor(Math.random() * near.length)];
    t.kills++;
    if (t.lv >= RULE.levelCap) return;
    t.xp += 1 / (st.board === 'late' ? 16 + t.lv * 0.6 : 5 + t.lv * 2);
    if (t.xp >= 1) { t.xp = 0; levelUp(t, 1); emit('levelup'); renderTowers(); if (t.id === st.sel) { renderDock(); renderDrawer(); renderTag(); renderPage(); } else if (st.sel !== null) { if (dir === 'A') softCard(); } }
  }
  function softCard() { /* the Next button may have appeared */ const t = T(); if (t && !st.selling && !st.aimOpen && !hold && !!nextNeedy(t) !== !!dock.querySelector('[data-act=next]')) renderDock(); }
  function firing() {
    let ch = false;
    for (const t of st.towers) { const on = st.foes.some((f) => Math.hypot(t.c + 0.5 - f.x, t.r + 0.5 - f.y) <= t.range); if (on !== t.firing) { t.firing = on; if (t.id === st.sel) ch = true; } }
    if (ch && !hold && !press) { const t = T(); const e1 = ph.querySelector('.p-c1 .p-name em, .p-tag-h'); if (t && e1 && dir === 'A') { e1.innerHTML = `Lv ${t.lv} · <b>${big(t.dps)}</b> dmg/s · ${statusLine(t)}`; } else if (t && dir === 'B' && !st.selling) renderTag(); }
  }
  if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visible = es[0].isIntersecting; last = performance.now(); }).observe(ph);
  reset(opts.board || 'late');
  raf = requestAnimationFrame(frame);
  return {
    reset, el: ph, state: () => st,
    // for the page's own checks
    tower: (id) => st.towers.find((t) => t.id === id), pos: (t) => ({ x: gx(t.c), y: gy(t.r) }), padPos: (p) => ({ x: gx(p[0]), y: gy(p[1]) }), freePads: () => G.pads.filter((p) => freePad(p[0], p[1])),
    needs, elFree, select,
  };
}

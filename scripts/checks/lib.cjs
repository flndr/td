// Shared helpers of the browser checks of the game (scripts/checks/README.md): a phone with touch at a given size,
// taps, holds and drags by real touch events (Chrome's DevTools protocol), board tiles on the screen, the QA
// handle (window.__game on a build made with VITE_QA=1, opened with ?qa), and one verdict at the end.
//
// Every check:
//   - takes the screen size from its arguments (node <check>.cjs 390 590) and the server from the environment
//     (PORT for the QA build, PUB_PORT for the published build, SITE for the assembled site's address);
//   - writes its screenshots to CHECK_SHOTS (default: <system temp>/bfg-checks);
//   - counts console errors, page errors and failed requests;
//   - records every touch target it used and, at the end, fails any under 44 x 44 px, and anything wider than the
//     screen at the points it looked;
//   - ends with one line: "ALL OK", or "FAILED: n" with the reasons above it, and exits non-zero on failure.
const os = require('os');
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const W = +(process.argv[2] || 390);
const H = +(process.argv[3] || 590);
const PORT = process.env.PORT || 8966;
const PUB_PORT = process.env.PUB_PORT || 8967;
const HOST = process.env.HOST || 'localhost';
const SHOTS = process.env.CHECK_SHOTS || path.join(os.tmpdir(), 'bfg-checks');
fs.mkdirSync(SHOTS, { recursive: true });
/** Pixels a dragged tower stands above a finger (board.tsx DRAG_LIFT). */
const LIFT = 52;
const MIN_TARGET = 44;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** One check: its name (for screenshots), the reasons it failed, and the verdict at the end. */
function checker(name) {
  const fails = [];
  const C = {
    name, fails, phones: [],
    /** One expectation: printed as "ok:" or "FAIL"; a failure is counted. */
    expect(ok, what) {
      if (ok) console.log('  ok:', what);
      else { fails.push(what); console.log('  FAIL', what); }
      return !!ok;
    },
    fail(what) { return C.expect(false, what); },
    log(...a) { console.log('  ->', ...a); },
    /** Prints the reasons and the one verdict line; sets the exit code. */
    verdict() {
      if (fails.length) {
        console.log(`reasons (${fails.length}):`);
        for (const f of fails) console.log('  - ' + f);
        console.log(`FAILED: ${fails.length}`);
        process.exitCode = 1;
      } else console.log('ALL OK');
    },
  };
  return C;
}

/**
 * A phone: a browser page at W x H with touch, device scale 3. `C` is the check (its expectations); `pre` names
 * the screenshots. Returns P with the helpers below.
 */
async function phone(C, opts = {}) {
  const w = opts.width || W, h = opts.height || H;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: opts.scale || 3, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('requestfailed', (r) => { const u = r.url(); if (!u.startsWith('data:')) errors.push('request failed: ' + u.slice(-90) + ' ' + (r.failure()?.errorText || '')); });
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url().slice(-90)}`); });
  const cdp = await ctx.newCDPSession(page);
  const pre = `${C.name}-${w}x${h}`;
  /** Touch targets used: label -> smallest size seen. */
  const used = new Map();
  const wide = new Set();
  let n = 0;
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const P = {
    page, browser, ctx, cdp, errors, used, W: w, H: h,
    /** A screenshot; returns its full path. */
    async shot(label) {
      n++;
      const f = path.join(SHOTS, `${pre}-${String(n).padStart(2, '0')}-${label}.png`);
      await page.waitForTimeout(120);
      await page.screenshot({ path: f });
      console.log('  shot', f);
      return f;
    },
    wait: (ms) => page.waitForTimeout(ms),
    /** Runs a function in the page. */
    F: (fn, a) => page.evaluate(fn, a),
    // ---------------------------------------------------------------- touch
    async touchDown(x, y) { await T('touchStart', [{ x, y, id: 1 }]); },
    async touchMove(x, y) { await T('touchMove', [{ x, y, id: 1 }]); },
    async touchUp() { await T('touchEnd', []); },
    /** A tap by real touch events at a client point. */
    async tapAt(x, y, after = 160) {
      await T('touchStart', [{ x, y, id: 1 }]); await sleep(30);
      await T('touchEnd', []); await page.waitForTimeout(after);
    },
    /** A press held for `ms` at a client point. */
    async holdAt(x, y, ms) {
      await T('touchStart', [{ x, y, id: 1 }]); await page.waitForTimeout(ms);
      await T('touchEnd', []); await page.waitForTimeout(160);
    },
    /** The box of the i-th match of a selector, or null. */
    async box(sel, i = 0) { const l = page.locator(sel).nth(i); if (!(await l.count())) return null; return l.boundingBox(); },
    /** Records a touch target used (its size is judged at the end). */
    note(label, b) {
      if (!b) return;
      const k = label.slice(0, 60);
      const was = used.get(k);
      if (!was || Math.min(b.width, b.height) < Math.min(was.w, was.h)) used.set(k, { w: b.width, h: b.height });
    },
    /** Taps the middle of an element (the i-th match); records it as a touch target. Throws when it is absent. */
    /** The box of an element once it stands still (a drawer or a sheet may still be sliding). */
    async stillBox(sel, i = 0) {
      let b = await P.box(sel, i);
      for (let k = 0; k < 12 && b; k++) {
        await page.waitForTimeout(45);
        const b2 = await P.box(sel, i);
        if (!b2) return null;
        if (Math.abs(b2.x - b.x) < 0.5 && Math.abs(b2.y - b.y) < 0.5) return b2;
        b = b2;
      }
      return b;
    },
    async tapEl(sel, i = 0, after) {
      const b = await P.stillBox(sel, i);
      if (!b || !b.width) throw new Error('nothing to tap: ' + sel + (i ? ` #${i}` : ''));
      P.note(sel + (i ? ` #${i}` : ''), b);
      await P.tapAt(b.x + b.width / 2, b.y + b.height / 2, after);
      return b;
    },
    async holdEl(sel, ms, i = 0) {
      const b = await P.stillBox(sel, i);
      if (!b) throw new Error('nothing to hold: ' + sel);
      P.note(sel + (i ? ` #${i}` : ''), b);
      await P.holdAt(b.x + b.width / 2, b.y + b.height / 2, ms);
      return b;
    },
    async has(sel) { return (await page.locator(sel).count()) > 0; },
    async visible(sel) { const l = page.locator(sel).first(); return (await l.count()) > 0 && (await l.isVisible()); },
    async text(sel, i = 0) { const l = page.locator(sel).nth(i); if (!(await l.count())) return ''; return ((await l.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim(); },
    async texts(sel) { return (await page.locator(sel).allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim()); },
    // ---------------------------------------------------------------- Undo: in the place bar while a weapon is in the hand, else on the line
    /** Where Undo is offered now: 'bar' (the place bar, a weapon in the hand), 'line' (the message line), or null. */
    async undoWhere() {
      if (await P.visible('.rg-bar-undo')) return 'bar';
      if ((await page.locator('.rg-line .rg-line-act', { hasText: 'Undo' }).count()) > 0) return 'line';
      return null;
    },
    /** Taps the Undo on offer; returns where it was. */
    async tapUndo() {
      const w = await P.undoWhere();
      if (!w) throw new Error('no Undo on offer');
      await P.tapEl(w === 'bar' ? '.rg-bar-undo' : '.rg-line .rg-line-act:has-text("Undo")');
      return w;
    },
    // ---------------------------------------------------------------- the board
    /** Client point of a pad's centre (zoom, pan and lift included), through the view's clientOf. */
    async tile(c, r) {
      return page.evaluate(([c, r]) => { const v = window.__game.view(); return v.clientOf(c + 0.5, r + 0.5); }, [c, r]);
    },
    async tapTile(c, r, after) { const p = await P.tile(c, r); await P.tapAt(p.x, p.y, after); },
    /** Client point of a tower's ground point. */
    async towerPoint(id) {
      return page.evaluate((id) => { const f = window.__game.fight(); const t = f.tower(id); const v = window.__game.view(); return v.clientOf(t.x, t.y); }, id);
    },
    /** Taps a tower: its picture stands a little above its ground point. */
    async tapTower(id, after) {
      const p = await page.evaluate((id) => { const f = window.__game.fight(); const t = f.tower(id); const v = window.__game.view(); return v.clientOf(t.c + 0.5, t.r + 0.5); }, id);
      await P.tapAt(p.x, p.y, after);
    },
    /** Free pads next to the lane, in the board's own order. */
    async spots() {
      return page.evaluate(() => {
        const f = window.__game.fight(); const out = [];
        const near = (c, r) => { for (let i = 0; i < f.lane.px.length; i += 4) { if (Math.hypot(f.lane.px[i] - c - 0.5, f.lane.py[i] - r - 0.5) < 1.3) return true; } return false; };
        for (let r = 1; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r) && near(c, r)) out.push([c, r]);
        return out;
      });
    },
    /** Every free pad. */
    async freePads() {
      return page.evaluate(() => { const f = window.__game.fight(); const out = []; for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r) && !f.towerAt(c, r)) out.push([c, r]); return out; });
    },
    towers() { return page.evaluate(() => window.__game.fight().towers.map((t) => ({ id: t.id, w: t.weapon, c: t.c, r: t.r, level: t.level, free: t.pointsFree }))); },
    gold() { return page.evaluate(() => window.__game.fight().gold); },
    // ---------------------------------------------------------------- the page
    /** Can the buttons under `rootSel` be read? Each visible button's words against what is painted behind them
     *  (the first painted background up the tree; a gradient counts as the mean of its colours). A button meant to
     *  look dim (aria-disabled, is-off, is-lock, is-poor, is-full) needs 1.9 to 1, any other 3 to 1. Returns the
     *  hard-to-read ones. Found the hard way: a Take button in an element's colour that never got the colour showed
     *  dark words on the dark drawer on the owner's phone. */
    async readable(rootSel) {
      return page.evaluate((rootSel) => {
        const lum = (c) => { const a = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
        const parse = (t) => { const m = t.match(/rgba?\(([^)]+)\)/); if (!m) return null; const q = m[1].split(/[ ,/]+/).map(Number); return { rgb: q.slice(0, 3), a: q.length > 3 ? q[3] : 1 }; };
        const behind = (el) => {
          let rgb = [8, 12, 22]; const stack = [];
          for (let e = el; e; e = e.parentElement) {
            const cs = getComputedStyle(e); const img = cs.backgroundImage;
            if (img && img !== 'none') { const cols = (img.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(Boolean); if (cols.length) { stack.push({ rgb: [0, 1, 2].map((i) => cols.reduce((n, c) => n + c.rgb[i], 0) / cols.length), a: 1 }); break; } }
            const bg = parse(cs.backgroundColor);
            if (bg && bg.a > 0) { stack.push(bg); if (bg.a >= 0.99) break; }
          }
          for (const t of stack.reverse()) rgb = rgb.map((v, i) => v * (1 - t.a) + t.rgb[i] * t.a);
          return rgb;
        };
        const bad = [];
        for (const root of document.querySelectorAll(rootSel)) for (const btn of root.querySelectorAll('button')) {
          const r = btn.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
          const cs = getComputedStyle(btn); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          const text = (btn.innerText || '').replace(/\s+/g, ' ').trim(); if (!text) continue;
          const fg = parse(cs.color); if (!fg) continue;
          const bg = behind(btn), op = parseFloat(cs.opacity) * fg.a;
          const seen = fg.rgb.map((v, i) => v * op + bg[i] * (1 - op));
          const l1 = lum(seen), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
          const dim = btn.getAttribute('aria-disabled') === 'true' || ['is-off', 'is-lock', 'is-poor', 'is-full'].some((c) => btn.classList.contains(c));
          if (ratio < (dim ? 1.9 : 3)) bad.push(`"${text.slice(0, 30)}" ${ratio.toFixed(2)} to 1`);
        }
        return bad;
      }, rootSel);
    },
    /** Looks at the page now: anything wider than the screen, or visible buttons under 44 px (reported, the
     *  touch targets actually used are judged at the end). Returns the list. */
    async layout(label) {
      const bad = await page.evaluate(() => {
        const out = [];
        const vis = (el) => { const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0.05; };
        if (document.documentElement.scrollWidth > window.innerWidth + 1) out.push(`the page is ${document.documentElement.scrollWidth} px wide`);
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || !vis(el) || el.closest('.rp-root')) continue;
          if (el.tagName === 'CANVAS') continue;
          if (r.right > window.innerWidth + 1.5 || r.left < -1.5) {
            // a child of something that clips it is not seen
            let clip = false;
            for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
              const s = getComputedStyle(p);
              if (s.overflowX !== 'visible' || s.overflow === 'hidden') { const pr = p.getBoundingClientRect(); if (pr.right <= window.innerWidth + 1.5 && pr.left >= -1.5) { clip = true; break; } }
            }
            if (!clip) out.push(`wider than the screen: ${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(r.left)}..${Math.round(r.right)}`);
          }
        }
        return [...new Set(out)].slice(0, 8);
      });
      for (const b of bad) wide.add(`[${label}] ${b}`);
      if (bad.length) console.log(`  layout ${label}: ${bad.join(' | ')}`);
      return bad;
    },
    /** Buttons under 44 px that are visible now (for a report line, not a failure by itself). */
    async smallButtons() {
      return page.evaluate(() => {
        const out = [];
        for (const b of document.querySelectorAll('button')) {
          const r = b.getBoundingClientRect(); const s = getComputedStyle(b);
          if (!r.width || s.visibility === 'hidden' || s.display === 'none' || r.bottom <= 0 || r.top >= innerHeight || b.closest('.rp-root')) continue;
          if (r.width < 43.5 || r.height < 43.5) out.push(`${Math.round(r.width)}x${Math.round(r.height)} "${(b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`);
        }
        return out;
      });
    },
    /** The end of a check: errors, touch targets used, widths; the browser closes. */
    async finish() {
      C.expect(errors.length === 0, `no console errors, page errors or failed requests (${errors.length}${errors.length ? ': ' + [...new Set(errors)].slice(0, 4).join(' | ') : ''})`);
      const small = [...used].filter(([, s]) => s.w < MIN_TARGET - 0.5 || s.h < MIN_TARGET - 0.5).map(([k, s]) => `${k} ${Math.round(s.w)}x${Math.round(s.h)}`);
      C.expect(small.length === 0, `every touch target used is at least 44 x 44 px (${used.size} used${small.length ? '; small: ' + small.join(', ') : ''})`);
      C.expect(wide.size === 0, `nothing wider than the screen${wide.size ? ': ' + [...wide].slice(0, 4).join(' | ') : ''}`);
      await browser.close().catch(() => {});
    },
  };
  C.phones.push(P);
  return P;
}

/** Opens the QA build fresh (no save) and waits for the title. */
async function start(P, { clear = true, port = PORT, qa = true } = {}) {
  const { page } = P;
  await page.goto(`http://${HOST}:${port}/index.html${qa ? '?qa' : ''}`);
  if (clear) { await page.evaluate(() => { try { localStorage.clear(); } catch {} }); await page.reload(); }
  await page.waitForSelector('.rg-title button', { timeout: 30000 });
  await page.waitForTimeout(600);
}

/** From the title into a fight (Play, or New run). */
async function play(P) {
  const b = P.page.locator('.rg-title-btns > button.rg-big').last();
  const bx = await b.boundingBox();
  P.note('title: Play', bx);
  await P.tapAt(bx.x + bx.width / 2, bx.y + bx.height / 2, 500);
  await P.page.waitForSelector('.rg-wpn', { timeout: 30000 });
  await P.page.waitForTimeout(300);
}

/** Places a tower through the fight (no interface): for setting a board up. Returns its id. */
async function placeRaw(P, weapon, c, r) {
  return P.F(([w, c, r]) => { const f = window.__game.fight(); const x = f.place(w, c, r); if (!x.ok) throw new Error('place: ' + x.reason); if (!f.started) f.callWave(); return x.tower.id; }, [weapon, c, r]);
}

/** The gold the top bar shows (for a build without the QA handle). */
function hudGold(P) { return P.F(() => { const b = document.querySelector('.rg-hud-gold b'); return b ? +b.innerText.replace(/[^\d]/g, '') : NaN; }); }

/** Taps points over the board with a weapon in the hand until one places (the message line offers Undo). */
async function placeByTap(P, k) {
  await P.tapEl('.rg-wpn', k);
  if (!(await P.has('.rg-bar.is-place'))) return null;
  const cv = await P.stillBox('canvas');
  const st = await P.stillBox('.rg-stage');
  for (const fy of [0.45, 0.6, 0.35, 0.7, 0.3]) {
    for (const fx of [0.2, 0.5, 0.8, 0.35, 0.65]) {
      const x = cv.x + cv.width * fx, y = Math.max(st.y + 60, Math.min(st.y + st.height - 20, cv.y + cv.height * fy));
      const before = await hudGold(P);
      await P.tapAt(x, y, 250);
      // placed: the gold drops by the price (kills only ever add) and the line offers Undo
      if ((await hudGold(P)) < before && (await P.undoWhere())) return { x, y };
      if (!(await P.has('.rg-bar.is-place'))) await P.tapEl('.rg-wpn', k);
    }
  }
  return null;
}

/** Taps round a point (where a tower was placed by tap: it stands on the pad nearest the finger) until a tower's
 *  card shows; true when it did. For a build without the QA handle. */
async function tapTowerNear(P, at) {
  const cv = await P.stillBox('canvas');
  const t = cv.width / 11;
  for (const [dx, dy] of [[0, -0.2], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.6], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) {
    await P.tapAt(at.x + dx * t, at.y + dy * t, 300);
    if (await P.has('.rg-tc')) return true;
    await P.wait(400); // no double tap on the ground
  }
  return false;
}

/** Runs a check's body with the verdict and the exit code. */
async function run(C, body) {
  try {
    await body();
  } catch (e) {
    C.fail('the check ran to its end (stopped: ' + String(e && e.message || e).split('\n')[0].slice(0, 200) + ')');
    for (const P of C.phones) await P.shot('stopped').catch(() => {});
  }
  for (const P of C.phones) await P.finish().catch((e) => C.fail('closing: ' + e.message));
  C.verdict();
}

module.exports = { W, H, PORT, PUB_PORT, HOST, SHOTS, LIFT, sleep, checker, phone, start, play, placeRaw, hudGold, placeByTap, tapTowerNear, run };

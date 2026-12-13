// PREVIEW renders of a gun or hardware before it is registered for baking (made for the Plasma gun,
// art/rpg/weapons/plasma.js, and its hardware, art/rpg/secondary/plasma.js, now baked like every weapon; the site's
// preview page uses these pictures; for a future gun, point the imports below at its modules). Everything here returns
// data: URLs for bake.ts `run` to write under --out (a scratch folder); nothing is written to public/ or the cache.
//
//   flock <lock> nice -n 10 bun art/rpg/bake.ts run /art/rpg/next/preview.js shot '{"spec":"plain","facing":1}' --out <dir>
//   ... preview.js look '{"spec":"heavy"}'                 whole tower as the portrait shows it, cropped (look-<id>.png)
//   ... preview.js board '{"spec":"containment"}'                16 facings, shadows, frames json (board/<id>.*)
//   ... preview.js look '{"weapon":"gunner","spec":"rapid","secondary":"plasma"}'   Plasma hardware on another gun
// Options everywhere: glow: 'plasma' | 'plasmaAlt' (the two candidate glows).
import * as K from '../../kit/index.js';
import { yawFor, yawForFacing, project, markOccluders } from '../../kit/engine.js';
import { trimShadow, pack, encode } from '../../kit/pack.js';
import { render, renderTower, onGround } from '../render.js';
import { overLayer, trimColor, withGround, toCanvas, blurShadow, alphaBox } from '../layers.js';
import { base, PIVOT } from '../base.js';
import { windowFor, BOARD_PPT, FACINGS } from '../board.js';
import { PORTRAIT } from '../portrait.js';
import * as PLASMA from '../weapons/plasma.js';
import * as PLASMA_HW from '../secondary/plasma.js';

const T = () => import('../tower.js');
const b64 = (s) => 'data:application/json;base64,' + btoa(unescape(encodeURIComponent(s)));
const r1 = (v) => Math.round(v * 10) / 10;
const round2 = (f) => f.map((v) => Math.round(v * 100) / 100);

/** Like tower.js assemble(), for the Plasma heads (weapon 'plasma') and the Plasma hardware (secondary 'plasma'). */
export async function assemble(weapon = 'plasma', spec = 'plain', secondary = null, glow = 'plasma') {
  PLASMA.setGlow(glow);
  const tw = await T();
  const W = weapon === 'plasma' ? PLASMA : await tw.weaponModule(weapon);
  const h = W.HEADS[spec].build();
  const turn = K.group(h.head);
  let hw = null;
  if (secondary) { const S = secondary === 'plasma' ? PLASMA_HW : await tw.secondaryModule(secondary); hw = S.build(h.hp); turn.add(hw); }
  turn.position.set(...PIVOT);
  for (const c of [...turn.children]) c.scale.setScalar(W.SCALE ?? 1);
  const b = base();
  const root = K.group(b, turn);
  return { root, base: b, turn, head: h.head, hw, muzzles: h.muzzles, hp: h.hp };
}

/** One tower at one facing on a grey ground (lab picture). */
export async function shot({ weapon = 'plasma', spec = 'plain', secondary = null, facing = 1, size = 600, ss = 2, glow = 'plasma', win = { x0: -0.8, z0: -1.35, w: 2.1, h: 1.85 }, name } = {}) {
  const t = await assemble(weapon, spec, secondary, glow);
  t.turn.rotation.y = yawForFacing(facing, 16);
  const s = renderTower(t.root, win, size / win.w, { quality: 1, ss });
  return { [(name ?? `shot-${weapon}-${spec}${secondary ? '+' + secondary : ''}-${glow}-f${facing}`) + '.png']: onGround(s).toDataURL('image/png') };
}

/** The four Plasma heads side by side at one or more facings (quick lab sheet). */
export async function sheet({ facings = [1, 4, 12], size = 360, ss = 1, glow = 'plasma', specs = ['plain', 'heavy', 'containment', 'flurry'], secondary = null, weapon = 'plasma' } = {}) {
  const win = { x0: -0.8, z0: -1.35, w: 2.1, h: 1.85 };
  const Wd = size, Hd = Math.round(size * win.h / win.w);
  const c = document.createElement('canvas'); c.width = Wd * specs.length; c.height = Hd * facings.length;
  const x = c.getContext('2d');
  for (let r = 0; r < facings.length; r++) for (let i = 0; i < specs.length; i++) {
    const t = await assemble(weapon, specs[i], secondary, glow);
    t.turn.rotation.y = yawForFacing(facings[r], 16);
    const s = renderTower(t.root, win, size / win.w, { quality: 1, ss });
    x.drawImage(onGround(s), i * Wd, r * Hd);
    x.font = '600 15px sans-serif'; x.fillStyle = '#fff'; x.fillText(`${specs[i]} f${facings[r]}`, i * Wd + 8, r * Hd + 18);
  }
  return { [`sheet-${weapon}-${secondary ?? 'none'}-${glow}.png`]: c.toDataURL('image/png') };
}

/**
 * The whole tower as the game's portrait shows it: portrait camera, light and look (TOWER_LOOK), weapon aimed as
 * PORTRAIT.aim, soft contact shadow; one render of the whole tower (the portrait's layers composited give the same
 * picture). Cropped to the drawn box (alpha above 24, shadow excluded) plus `margin` px, transparent background.
 * ppt: pixels per tile (default the portrait's 1536 / 1.76).
 */
export async function look({ weapon = 'plasma', spec = 'plain', secondary = null, glow = 'plasma', ppt = PORTRAIT.size / PORTRAIT.win.w, margin = 24, name, full = false } = {}) {
  const t = await assemble(weapon, spec, secondary, glow);
  t.turn.rotation.y = yawFor(...PORTRAIT.aim);
  const win = PORTRAIT.win;   // the portrait's own window: `full` pictures register with the game's portrait layers
  const S = blurShadow(renderTower(t.root, win, ppt, { quality: 1, ss: 2 }), 18 * ppt / (PORTRAIT.size / PORTRAIT.win.w));
  const L = withGround(S, 0.62);
  // crop to the drawn tower (glow halo counts, shadow excluded) plus the margin; the soft shadow is cut at that edge
  const bm = alphaBox(S);
  const fullUrl = full ? toCanvas(L).toDataURL('image/png') : null;
  const x0 = Math.max(0, bm.x - margin), y0 = Math.max(0, bm.y - margin);
  const x1 = Math.min(L.W, bm.x + bm.w + margin), y1 = Math.min(L.H, bm.y + bm.h + margin);
  // pure shadow pixels fade out toward the crop edge (no hard cut through the soft shadow)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * L.W + x) * 4;
    if (S.rgba[i + 3] > 24 || !L.rgba[i + 3]) continue;
    const d = Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y);
    if (d < margin) L.rgba[i + 3] = Math.round(L.rgba[i + 3] * Math.max(0, d / margin));
  }
  const cropSrc = toCanvas(L);
  const c = document.createElement('canvas'); c.width = x1 - x0; c.height = y1 - y0;
  c.getContext('2d').drawImage(cropSrc, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
  const key = name ?? `look-${weapon === 'plasma' ? '' : weapon + '-'}${spec}${secondary ? '+' + secondary : ''}${glow === 'plasma' ? '' : '-' + glow}`;
  return { [key + '.png']: c.toDataURL('image/png'), ...(fullUrl ? { [`full/${key}.png`]: fullUrl } : {}), box: `${c.width}x${c.height} (model ${bm.w}x${bm.h}) at ${ppt.toFixed(1)} px/tile; edge ${bm.x <= 2 || bm.y <= 2 || bm.x + bm.w >= L.W - 2 || bm.y + bm.h >= L.H - 2 ? 'TOUCHED' : 'clear'}` };
}

function pointsOf(objs) {
  return objs.map((o) => { o.updateWorldMatrix(true, false); const v = new K.THREE.Vector3(); o.getWorldPosition(v); const p = project(v.x, v.y, v.z), q = project(v.x, 0, v.z); return [[r1(p.x * BOARD_PPT), r1(p.y * BOARD_PPT)], [r1(q.x * BOARD_PPT), r1(q.y * BOARD_PPT)]]; });
}

/**
 * A Plasma head's board art exactly as board.js bakeHead makes it (16 facings at 312 px per tile, cut by the base,
 * its shadow on the base, the tower's shadow per facing at half size), written as board/<id>.webp,
 * board/<id>.shadow.webp and board/<id>.json ({ key, ppt, shadowScale, image, shadowImage, frames, shadows, muzzles,
 * grounds, top, tops }: the meaning of src/rpg/art/manifest.ts board.heads entries).
 */
export async function board({ spec = 'plain', glow = 'plasma' } = {}) {
  const SH = 0.8, OPT = { quality: 1, ss: 2 }, CMP = { quality: 0, ss: 1, ground: false, glow: false, detail: 1 };
  const t0 = performance.now();
  const probe = await assemble('plasma', spec, null, glow);
  const win = windowFor(probe.root, probe.turn);
  const sb = await assemble('plasma', spec, null, glow); sb.turn.visible = false;
  const S = render(sb.root, win, BOARD_PPT, CMP);
  const pieces = [], shadows = [], muzzles = [], grounds = [], errors = [];
  let top = 0;
  for (let i = 0; i < FACINGS; i++) {
    const a = await assemble('plasma', spec, null, glow);
    markOccluders(a.base, true);
    a.turn.rotation.y = yawForFacing(i, FACINGS);
    const A = renderTower(a.root, win, BOARD_PPT, OPT, S);
    const b = await assemble('plasma', spec, null, glow);
    markOccluders(b.turn, true);
    b.turn.rotation.y = yawForFacing(i, FACINGS);
    const B = render(b.root, win, BOARD_PPT, CMP);
    const col = trimColor(overLayer(A, S, B));
    const sh = trimShadow(A, SH);
    if (!(col && !col.empty && col.w > 3)) errors.push(`plasma/${spec} facing ${i}: empty colour frame`);
    if (!(sh && !sh.empty && sh.w > 3)) errors.push(`plasma/${spec} facing ${i}: empty shadow frame`);
    pieces.push(col); shadows.push(sh); top = Math.max(top, col.ay);
    a.root.updateMatrixWorld(true);
    const pts = pointsOf(a.muzzles);
    muzzles.push(pts.map((p) => p[0])); grounds.push(pts.map((p) => p[1]));
  }
  const A = pack(pieces, 4096), Bk = pack(shadows, 2048);
  const enc = encode(A.canvas, { format: 'png' }), sen = encode(Bk.canvas, { format: 'png' });
  const entry = {
    key: `plasma/${spec}`, ppt: BOARD_PPT, shadowScale: 2,
    image: `board/${spec}.webp`, shadowImage: `board/${spec}.shadow.webp`,
    frames: A.frames.map(round2), shadows: Bk.frames.map(round2), muzzles, grounds, top: Math.round(top), tops: pieces.map((p) => Math.round(p.ay)),
  };
  return {
    [`board/${spec}.webp`]: enc.url,
    [`board/${spec}.shadow.webp`]: sen.url,
    [`board/${spec}.json`]: b64(JSON.stringify(entry)),
    errors,
    result: `plasma/${spec}: window ${Math.round(win.w * BOARD_PPT)}x${Math.round(win.h * BOARD_PPT)}, atlas ${A.canvas.width}x${A.canvas.height} + shadows ${Bk.canvas.width}x${Bk.canvas.height}, top ${Math.round(top)} px, ${Math.round(performance.now() - t0)} ms`,
  };
}

/** Hard point check of the Plasma heads (the same test as lab.js hpcheck, on this unregistered module). */
export async function hpcheck() {
  const out = {};
  for (const spec of Object.keys(PLASMA.HEADS)) {
    const { head, hp } = PLASMA.HEADS[spec].build();
    head.updateMatrixWorld(true);
    const pts = [];
    const v = new K.THREE.Vector3();
    head.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; const st = Math.max(1, Math.floor(p.count / 3000)); for (let i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push([v.x, v.y, v.z]); } });
    const issues = [];
    (hp.top || []).forEach((t, i) => { const n = pts.filter((p) => Math.hypot(p[0] - t[0], p[2] - t[2]) < 0.045 && p[1] > t[1] + 0.045 && p[1] < t[1] + 0.2).length; if (n) issues.push(`top[${i}] blocked (${n})`); });
    if ((hp.top || []).length < 2) issues.push('fewer than 2 top spots');
    else { if (Math.hypot(hp.top[0][0] - hp.top[1][0], hp.top[0][2] - hp.top[1][2]) < 0.1) issues.push('top spots closer than 0.1'); if (hp.top[0][0] > hp.top[1][0] + 1e-6 || (Math.abs(hp.top[0][0] - hp.top[1][0]) < 1e-6 && hp.top[0][2] < hp.top[1][2])) issues.push('top spots not ordered'); }
    (hp.sides || []).forEach((s, i) => {
      const inBox = (p) => Math.abs(p[1] - s.p[1]) < 0.06 && Math.abs((p[2] - s.p[2]) * Math.abs(s.n[0]) + (p[0] - s.p[0]) * Math.abs(s.n[2])) < 0.09;
      const ds = pts.filter(inBox).map((p) => (p[0] - s.p[0]) * s.n[0] + (p[2] - s.p[2]) * s.n[2]).filter((d) => d > 0.015 && d < 0.4);
      const hit = ds.filter((d) => d < 0.07);
      if (hit.length) issues.push(`sides[${i}] (${s.n[0] > 0 ? '+x' : '-x'}) blocked (${hit.length}), move out ${(Math.max(...ds.filter((d) => d < 0.25)) - 0.01).toFixed(3)}`);
    });
    if ((hp.sides || []).length < 2) issues.push('fewer than 2 sides');
    if (!(hp.barrels || []).length) issues.push('no barrels');
    (hp.barrels || []).forEach((b, i) => { const L = b.z1 - b.z0; if (!(L > 0.05)) issues.push(`barrels[${i}] free length ${L.toFixed(3)}`); });
    out[`plasma/${spec}`] = issues.join('; ') || 'ok';
  }
  return { json: JSON.stringify(out, null, 1) };
}

/** Fingerprints of the Plasma heads (for the record; the 24 registered heads are covered by lab.js fingerprint). */
export async function fingerprint() {
  const F = await import('../fingerprint.js');
  const out = {};
  for (const spec of Object.keys(PLASMA.HEADS)) out[`plasma/${spec}`] = F.fingerprintOf((await assemble('plasma', spec)).root);
  return { json: JSON.stringify(out) };
}

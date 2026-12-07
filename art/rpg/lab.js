// Lab: quick renders of whole towers for iterating on the models (no layers, no atlas).
//   flock <lock> bun art/rpg/bake.ts run /art/rpg/lab.js shot '{"spec":"plain","secondary":"arc"}'
//   flock <lock> bun art/rpg/bake.ts run /art/rpg/lab.js lineup '{}'
import * as K from '../kit/index.js';
import { yawForFacing } from '../kit/engine.js';
import { render, onGround } from './render.js';

async function T() { return import('./tower.js?' + Date.now()); }

/** One tower at one facing. size: output px of the window's width. */
export async function shot({ weapon = 'gunner', spec = 'plain', secondary = null, facing = 1, size = 600, ss = 2, q = 1, win = { x0: -0.7, z0: -1.3, w: 2.0, h: 1.75 }, name } = {}) {
  const { assemble } = await T();
  const t = await assemble(weapon, spec, secondary);
  t.turn.rotation.y = yawForFacing(facing, 16);
  const t0 = performance.now();
  const s = render(t.root, win, size / win.w, { quality: q, ss });
  const c = onGround(s);
  return { [(name ?? `shot-${weapon}-${spec}${secondary ? '+' + secondary : ''}-f${facing}`) + '.png']: c.toDataURL('image/png'), ms: String(Math.round(performance.now() - t0)) };
}

/**
 * Look test (round 3, the dark board): whole towers at board resolution on a transparent background with their
 * ground shadow, once per look. looks: { name: false (render(), the old look) | {} (TOWER_LOOK) | overrides }.
 * towers: [[weapon, spec, secondary|null, facing], ...]. Writes look-<name>-<weapon>-<spec>[+sec]-f<facing>.png.
 */
export async function looks({ towers = [['gunner', 'plain', null, 1]], looks = { old: false, new: {} }, ppt = 312, ss = 2, win = { x0: -0.8, z0: -1.25, w: 2.0, h: 1.8 } } = {}) {
  const { assemble } = await T();
  const { renderTower } = await import('./render.js?' + Date.now());
  const out = {};
  for (const [w, s, sec, f] of towers) for (const [name, look] of Object.entries(looks)) {
    const t = await assemble(w, s, sec);
    t.turn.rotation.y = yawForFacing(f, 16);
    const sp = renderTower(t.root, win, ppt, { quality: 1, ss }, null, look === false ? false : look);
    out[`look-${name}-${w}-${s}${sec ? '+' + sec : ''}-f${f}.png`] = onGround(sp, null, 0.8).toDataURL('image/png');
  }
  return out;
}

/** The four heads side by side (and again with a secondary) at one facing. */
export async function lineup({ weapon = 'gunner', secondary = 'arc', facing = 1, size = 420, ss = 2, q = 1 } = {}) {
  const { assemble, weaponModule } = await T();
  const specs = Object.keys((await weaponModule(weapon)).HEADS);
  const win = { x0: -0.7, z0: -1.3, w: 2.0, h: 1.75 };
  const rows = secondary ? [null, secondary] : [null];
  const W = Math.round(size), H = Math.round(size * win.h / win.w);
  const c = document.createElement('canvas'); c.width = W * specs.length; c.height = H * rows.length;
  const x = c.getContext('2d');
  const t0 = performance.now();
  for (let r = 0; r < rows.length; r++) for (let i = 0; i < specs.length; i++) {
    const t = await assemble(weapon, specs[i], rows[r]);
    t.turn.rotation.y = yawForFacing(facing, 16);
    const s = render(t.root, win, size / win.w, { quality: q, ss });
    x.drawImage(onGround(s), i * W, r * H);
    x.font = '600 16px sans-serif'; x.fillStyle = '#fff'; x.fillText(`${specs[i]}${rows[r] ? ' + ' + rows[r] : ''}`, i * W + 8, r * H + 20);
  }
  return { [`lineup-${weapon}-f${facing}.png`]: c.toDataURL('image/png'), ms: String(Math.round(performance.now() - t0)) };
}

/** Render-time probe at board resolution: one head facing with base holdout. */
export async function probe({ ppt = 156, ss = 3, q = 1 } = {}) {
  const { assemble } = await T();
  const t = await assemble('gunner', 'plain', null);
  K.markOccluders(t.base, true);
  const win = { x0: -0.8, z0: -0.95, w: 1.6, h: 1.25 };
  const t0 = performance.now();
  const s = render(t.root, win, ppt, { quality: q, ss });
  return { W: String(s.W), H: String(s.H), ms: String(Math.round(performance.now() - t0)) };
}

/** Debug: bounding boxes and NaN check of each head. */
export async function bounds({ weapon = 'gunner' } = {}) {
  const { assemble, weaponModule } = await T();
  const out = {};
  for (const spec of Object.keys((await weaponModule(weapon)).HEADS)) {
    const t = await assemble(weapon, spec, null);
    t.root.updateMatrixWorld(true);
    let bad = [];
    t.root.traverse((o) => { if (o.isMesh) { const b = new K.THREE.Box3().setFromObject(o); if (![b.min.x, b.max.x, b.min.y, b.max.y].every(Number.isFinite) || b.max.length() > 3) bad.push(o.geometry.type + ' ' + JSON.stringify(b.min) + JSON.stringify(b.max)); } });
    out[spec] = bad.slice(0, 4).join(' | ') || 'ok';
  }
  return out;
}


/** Fingerprints of every piece (see fingerprint.js): run before and after a refactor and compare. */
export async function fingerprint({ weapons = null, secondaries = null } = {}) {
  const F = await import('./fingerprint.js?' + Date.now());
  return { json: JSON.stringify(await F.fingerprints({ weapons, secondaries })) };
}

/** All heads of all weapons with one secondary, one row per weapon (single frames, for hard point checks). */
export async function hwgrid({ secondary = 'arc', facing = 1, size = 300, ss = 1, q = 0, weapons = null } = {}) {
  const { assemble, weaponModule, WEAPON_MODULES } = await T();
  const ws = weapons ?? Object.keys(WEAPON_MODULES);
  const win = { x0: -0.75, z0: -1.35, w: 2.0, h: 1.8 };
  const W = size, H = Math.round(size * win.h / win.w);
  const c = document.createElement('canvas'); c.width = W * 4; c.height = H * ws.length; const x = c.getContext('2d');
  for (let r = 0; r < ws.length; r++) {
    const specs = Object.keys((await weaponModule(ws[r])).HEADS);
    for (let i = 0; i < specs.length; i++) {
      const t = await assemble(ws[r], specs[i], ws[r] === secondary ? null : secondary);
      t.turn.rotation.y = yawForFacing(facing, 16);
      const s = render(t.root, win, size / win.w, { quality: q, ss });
      x.drawImage(onGround(s), i * W, r * H);
      x.font = '600 14px sans-serif'; x.fillStyle = '#fff'; x.fillText(`${ws[r]}/${specs[i]}`, i * W + 6, r * H + 16);
    }
  }
  return { [`hwgrid-${secondary}-f${facing}.png`]: c.toDataURL('image/png') };
}

/**
 * Muzzle devices: for every barrel hard point of every head, the largest radius from the barrel axis of the head's own
 * geometry in front of z1 (from z1 to the end of the head, within 0.45 of the axis; head space), next to r and the
 * declared flare. Use it to set `flare` (README 8a).
 */
export async function flares({ weapons = null } = {}) {
  const { weaponModule, WEAPON_MODULES } = await T();
  const out = {};
  const v = new K.THREE.Vector3();
  for (const w of weapons ?? Object.keys(WEAPON_MODULES)) {
    const W = await weaponModule(w);
    for (const spec of Object.keys(W.HEADS)) {
      const { head, hp } = W.HEADS[spec].build();
      head.updateMatrixWorld(true);
      const pts = [];
      head.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push([v.x, v.y, v.z]); } });
      const axisDist = (b, p) => {
        const d = b.dir ?? [0, 0, 1], q = [p[0] - b.x, p[1] - b.y, p[2] - b.z0], t = q[0] * d[0] + q[1] * d[1] + q[2] * d[2];
        return [t, Math.hypot(q[0] - t * d[0], q[1] - t * d[1], q[2] - t * d[2])];
      };
      out[`${w}/${spec}`] = (hp.barrels || []).map((b, bi) => {
        const L = b.z1 - b.z0;
        let m = 0, far = 0;
        for (const p of pts) {
          const [t, rr] = axisDist(b, p);
          if (t <= L + 0.002) continue;
          if (rr > 0.45) continue;
          // geometry nearer another barrel's axis belongs to that barrel
          if (hp.barrels.some((o, oi) => oi !== bi && axisDist(o, p)[1] < rr - 1e-6)) continue;
          if (rr > m) m = rr; if (t - L > far) far = t - L;
        }
        return `r ${b.r.toFixed(3)} front ${m.toFixed(3)} (over ${far.toFixed(3)})${b.flare !== undefined ? ' flare ' + b.flare : ''}`;
      }).join(' | ');
    }
  }
  return { json: JSON.stringify(out, null, 1) };
}

/**
 * Hard point check (README "Hard points"): for every head, counts the head's own vertices inside the room each
 * point guarantees (head space, before SCALE). top: an upright cylinder r 0.045 from 0.045 to 0.2 above the spot;
 * sides: a box from 0.015 to 0.07 out along n, +-0.06 in y, +-0.09 in z (the first 0.045 / 0.015 may hold surface
 * detail: plates, bolts, strips; hardware brings its own socket).
 * barrels: a free length of at least 0.05.
 * Also checks: two top spots at least 0.1 apart and ordered (left to right, or front to back).
 */
export async function hpcheck({ weapons = null } = {}) {
  const { weaponModule, WEAPON_MODULES } = await T();
  const out = {};
  for (const w of weapons ?? Object.keys(WEAPON_MODULES)) {
    const W = await weaponModule(w);
    for (const spec of Object.keys(W.HEADS)) {
      const { head, hp } = W.HEADS[spec].build();
      head.updateMatrixWorld(true);
      const pts = [];
      const v = new K.THREE.Vector3();
      head.traverse((o) => { if (!o.isMesh) return; const p = o.geometry.attributes.position; const st = Math.max(1, Math.floor(p.count / 3000)); for (let i = 0; i < p.count; i += st) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); pts.push([v.x, v.y, v.z]); } });
      const issues = [];
      (hp.top || []).forEach((t, i) => { const n = pts.filter((p) => Math.hypot(p[0] - t[0], p[2] - t[2]) < 0.045 && p[1] > t[1] + 0.045 && p[1] < t[1] + 0.2).length; if (n) issues.push(`top[${i}] blocked (${n})`); });
      if ((hp.top || []).length < 2) issues.push('fewer than 2 top spots');
      else { if (Math.hypot(hp.top[0][0] - hp.top[1][0], hp.top[0][2] - hp.top[1][2]) < 0.1) issues.push('top spots closer than 0.1'); if (hp.top[0][0] > hp.top[1][0] + 1e-6 || (Math.abs(hp.top[0][0] - hp.top[1][0]) < 1e-6 && hp.top[0][2] < hp.top[1][2])) issues.push('top spots not ordered left to right (or front to back)'); }
      (hp.sides || []).forEach((s, i) => {
        const inBox = (p) => Math.abs(p[1] - s.p[1]) < 0.06 && Math.abs((p[2] - s.p[2]) * Math.abs(s.n[0]) + (p[0] - s.p[0]) * Math.abs(s.n[2])) < 0.09;
        const ds = pts.filter(inBox).map((p) => (p[0] - s.p[0]) * s.n[0] + (p[2] - s.p[2]) * s.n[2]).filter((d) => d > 0.015 && d < 0.4);
        const hit = ds.filter((d) => d < 0.07);
        if (hit.length) issues.push(`sides[${i}] (${s.n[0] > 0 ? '+x' : '-x'}) blocked (${hit.length}), move out ${(Math.max(...ds.filter((d) => d < 0.25)) - 0.01).toFixed(3)}`);
      });
      if ((hp.sides || []).length < 2) issues.push('fewer than 2 sides');
      if (!(hp.barrels || []).length) issues.push('no barrels');
      (hp.barrels || []).forEach((b, i) => {
        const d = b.dir ?? [0, 0, 1], L = b.z1 - b.z0;
        if (!(L > 0.05)) { issues.push(`barrels[${i}] free length ${L.toFixed(3)}`); return; }
      });
      out[`${w}/${spec}`] = issues.join('; ') || 'ok';
    }
  }
  return { json: JSON.stringify(out, null, 1) };
}

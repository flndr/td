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


/** Fingerprint of every head (and head + each secondary): a hash of world-space vertex positions (rounded to
 *  1e-5 tile), normals, mesh flags and material parameters. Same fingerprint = same model = same baked image
 *  (the renderer is deterministic). Used to prove that refactors of the kit change nothing. */
export async function fingerprint({ weapons = null, secondaries = ['arc'] } = {}) {
  const { assemble, weaponModule, WEAPON_MODULES } = await T();
  const out = {};
  const h32 = (h, v) => Math.imul(h ^ v, 16777619) >>> 0;
  const matKey = (m) => [m.type, m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.side, m.flatShading, JSON.stringify(m.userData), m.customProgramCacheKey?.()].join('|');
  for (const w of weapons ?? Object.keys(WEAPON_MODULES)) {
    for (const spec of Object.keys((await weaponModule(w)).HEADS)) for (const sec of [null, ...secondaries]) {
      const t = await assemble(w, spec, sec); t.root.updateMatrixWorld(true);
      let h = 2166136261, n = 0; const v = new K.THREE.Vector3();
      t.root.traverse((o) => {
        if (!o.isMesh) { if (o.children.length === 0 && o.parent) { o.getWorldPosition(v); for (const c of [v.x, v.y, v.z]) h = h32(h, Math.round(c * 1e5)); } return; }
        const p = o.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); h = h32(h, Math.round(v.x * 1e5)); h = h32(h, Math.round(v.y * 1e5)); h = h32(h, Math.round(v.z * 1e5)); }
        const k = matKey(o.material) + '|' + !!o.userData.noShadow + '|' + o.visible;
        for (let i = 0; i < k.length; i++) h = h32(h, k.charCodeAt(i));
        n += p.count;
      });
      out[`${w}/${spec}${sec ? '+' + sec : ''}`] = `${(h >>> 0).toString(16)}:${n}`;
    }
  }
  return { json: JSON.stringify(out) };
}

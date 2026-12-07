// Model fingerprints: what decides whether a baked piece is up to date.
//
// A fingerprint hashes everything a render depends on: every mesh's world-space vertices and normals (rounded to
// 1e-5 tile), its material (type, colours, roughness, metalness, emissive, side, edge/wear settings and the
// procedural pattern's uniforms: seed, grime, scale, size, secondary colour), its shadow flag and visibility, and
// the positions of empty markers (muzzles). The renderer is deterministic, so the same fingerprint plus the same
// pipeline version (BOARD_VERSION in board.js, PORTRAIT_VERSION in portrait.js) gives the same images.
// A refactor of the kit or of a weapon file that moves code without changing the model keeps every fingerprint;
// the bake queue (art/rpg/queue.ts) then re-bakes nothing.
import * as K from '../kit/index.js';

const h32 = (h, v) => Math.imul(h ^ v, 16777619) >>> 0;
const hashStr = (h, s) => { for (let i = 0; i < s.length; i++) h = h32(h, s.charCodeAt(i)); return h; };

const uniCache = new WeakMap();
/** The pattern uniforms a kit material injects at compile time, read by running its onBeforeCompile on a dummy shader. */
function uniformsOf(m) {
  if (uniCache.has(m)) return uniCache.get(m);
  let out = '';
  if (m.onBeforeCompile) {
    const sh = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '', defines: {} };
    try { m.onBeforeCompile(sh); } catch { /* not a kit material */ }
    out = JSON.stringify(Object.keys(sh.uniforms).sort().map((k) => { const v = sh.uniforms[k].value; return [k, v && v.isColor ? v.getHex() : v]; })) + JSON.stringify(sh.defines);
  }
  uniCache.set(m, out);
  return out;
}
function matKey(m) {
  return [m.type, m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.side, m.flatShading, m.clearcoat,
    m.colorWrite, JSON.stringify(m.userData), m.customProgramCacheKey?.(), uniformsOf(m)].join('|');
}

/** Fingerprint of an assembled model (root with its world matrices): 'hash:vertexCount'. */
export function fingerprintOf(root) {
  root.updateMatrixWorld(true);
  let h = 2166136261, n = 0;
  const v = new K.THREE.Vector3();
  root.traverse((o) => {
    if (!o.isMesh) {
      if (o.children.length === 0 && o.parent) { o.getWorldPosition(v); for (const c of [v.x, v.y, v.z]) h = h32(h, Math.round(c * 1e5)); }
      return;
    }
    const p = o.geometry.attributes.position, nr = o.geometry.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      h = h32(h, Math.round(v.x * 1e5)); h = h32(h, Math.round(v.y * 1e5)); h = h32(h, Math.round(v.z * 1e5));
      if (nr) { h = h32(h, Math.round(nr.getX(i) * 1e4)); h = h32(h, Math.round(nr.getY(i) * 1e4)); h = h32(h, Math.round(nr.getZ(i) * 1e4)); }
    }
    h = hashStr(h, matKey(o.material) + '|' + !!o.userData.noShadow + '|' + o.visible + '|' + !!o.userData.occluder);
    n += p.count;
  });
  return `${(h >>> 0).toString(16)}:${n}`;
}

/** Fingerprints of every piece the art can contain. Keys: 'base', '<weapon>/<spec>' (head on the base, facing 0),
 *  '<weapon>/<spec>+<secondary>' (with hardware). weapons / secondaries: lists (default: all registered). */
export async function fingerprints({ weapons = null, secondaries = null } = {}) {
  const T = await import('./tower.js?' + Date.now());
  const out = {};
  const b = await T.assemble('gunner', 'plain', null); b.turn.visible = false;
  out.base = fingerprintOf(b.base);
  const secs = secondaries ?? Object.keys(T.SECONDARY_MODULES);
  for (const w of weapons ?? Object.keys(T.WEAPON_MODULES)) {
    for (const spec of Object.keys((await T.weaponModule(w)).HEADS)) {
      out[`${w}/${spec}`] = fingerprintOf((await T.assemble(w, spec, null)).root);
      for (const s of secs) if (s !== w) out[`${w}/${spec}+${s}`] = fingerprintOf((await T.assemble(w, spec, s)).root);
    }
  }
  return out;
}

/** Everything the bake queue needs: registries (weapons with their heads, secondaries), pipeline versions and the
 *  fingerprints of every piece. */
export async function info() {
  const T = await import('./tower.js?' + Date.now());
  const B = await import('./board.js?' + Date.now()), P = await import('./portrait.js?' + Date.now());
  const weapons = {};
  for (const w of Object.keys(T.WEAPON_MODULES)) weapons[w] = Object.keys((await T.weaponModule(w)).HEADS);
  return { json: JSON.stringify({ weapons, secondaries: Object.keys(T.SECONDARY_MODULES), boardVersion: B.BOARD_VERSION, portraitVersion: P.PORTRAIT_VERSION, fps: await fingerprints({}) }) };
}

// Bakes one enemy kind (or the boss) of the tower RPG world at high resolution (runs in the bake page; driven
// by art/rpg/world/bake.ts). As art/kit/bake.js renderUnit, with the pixels per tile as a parameter, the soft
// light set of the towers (quality 1), supersampling, a scaled shadow map and the tower pipeline's glow
// (art/rpg/render.js) on the red lights. One colour atlas and one half-size shadow atlas per kind.
import * as K from '../../kit/index.js';
import { yawForFacing } from '../../kit/engine.js';
import { trimColor, trimShadow, pack } from '../../kit/pack.js';
import { render } from '../render.js';
import { UNITS, BOSS } from './units.js';
import { spec as armySpec } from './army.js';

/**
 * Lit for the dark board (round 3): a little more exposure, and a thin warm rim on the upper (north) edges of
 * the silhouette, as from lamps behind the units, so dark steel parts separate from the dark deck.
 */
const EXPOSURE = 0.68, RIM = { width: 0.009, k: 0.5, color: [255, 176, 150] };
export function rim(sp, ppt, o = RIM) {
  const { W, H, rgba } = sp, R = Math.max(1, Math.round(o.width * ppt));
  const a = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : rgba[(y * W + x) * 4 + 3];
  const out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const al = a(x, y); if (al < 8) continue;
    let e = 0;
    for (let k = 1; k <= R; k++) { const w = 1 - (k - 1) / R; e = Math.max(e, (1 - a(x, y - k) / 255) * w, (1 - a(x - k, y - k) / 255) * w * 0.7, (1 - a(x + k, y - k) / 255) * w * 0.7); }
    out[y * W + x] = e;
  }
  for (let i = 0; i < W * H; i++) {
    const e = out[i] * o.k; if (e <= 0) continue;
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(rgba[i * 4 + c] + (o.color[c] - rgba[i * 4 + c]) * e);
  }
  return sp;
}
const renderU = (root, win, ppt, opts) => rim(render(root, win, ppt, { exposure: EXPOSURE, ...opts }), ppt);

/** Supersampling per kind (the render is ss x ss times the output pixels). */
const SS = { boss: 2, champion: 3 };

export async function bakeKind({ kind, ppt = 234, ss }) {
  const t0 = performance.now();
  // every id of the enemy system (art/rpg/world/army.js); old kind names are aliases
  const spec = await armySpec(kind);
  const id = spec.id;
  const facings = spec.facings ?? 8;
  const frames = spec.frames ?? 4, s = spec.size;
  const win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
  const sso = ss ?? spec.ss ?? SS[id] ?? 3;
  const shadowSize = Math.min(4096, Math.round(512 * ppt / 78 * Math.max(1, s / 0.35)));
  const sprites = [], shadows = [], tops = [], errors = [];
  let top = 0, radius = 0;
  for (let f = 0; f < facings; f++) {
    let ft = 0;
    for (let k = 0; k < frames; k++) {
      const g = spec.build(k / frames);
      const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, facings);
      const sp = renderU(root, win, ppt, { quality: 1, ss: sso, shadowSize, ground: k === 0, glow: { r: 0.016, k: 1.1 } });
      { // a sprite on its window's edge is clipped: the window (size) is too small
        const { W, H, rgba } = sp, A = (x, y) => rgba[(y * W + x) * 4 + 3] > 8;
        let e = null;
        for (let x = 0; x < W && !e; x++) if (A(x, 0)) e = 'top'; else if (A(x, H - 1)) e = 'bottom';
        for (let y = 0; y < H && !e; y++) if (A(0, y)) e = 'left'; else if (A(W - 1, y)) e = 'right';
        if (e) errors.push(`${id}: facing ${f} frame ${k} touches the window edge (${e}); raise size`);
      }
      const tr = trimColor(sp);
      if (tr.empty || tr.w < 8 || tr.h < 8) errors.push(`${id}: facing ${f} frame ${k} is empty (${tr.w} x ${tr.h})`);
      sprites.push(tr);
      top = Math.max(top, tr.ay); ft = Math.max(ft, tr.ay);
      radius = Math.max(radius, tr.ax, tr.w - tr.ax);
      if (k === 0) { const sh = trimShadow(sp, spec.shadowStrength ?? 0.75); if (sh.empty) errors.push(`${id}: facing ${f} shadow is empty`); shadows.push(sh); }
    }
    tops.push(Math.round(ft));
    console.log(`  ${id} facing ${f}: ${Math.round(performance.now() - t0)} ms`);
  }
  if (sprites.length !== facings * frames) errors.push(`${id}: ${sprites.length} sprites, expected ${facings * frames}`);
  if (shadows.length !== facings) errors.push(`${id}: ${shadows.length} shadows, expected ${facings}`);
  const pc = pack(sprites, 4096), ps = pack(shadows, 4096);
  const name = (spec.boss ? 'boss-' : 'unit-') + id;
  const data = {
    kind: id, name: spec.name, facings, frames, stride: spec.stride ?? 0.5,
    sprites: pc.frames, shadow: { scale: 2, frames: ps.frames },
    top: Math.round(top), tops, radius: Math.round(radius * 0.8),
    image: `art/rpg/world/${name}.webp`, shadowImage: `art/rpg/world/${name}.shadow.webp`, ppt,
    atlas: [pc.canvas.width, pc.canvas.height], shadowAtlas: [ps.canvas.width, ps.canvas.height], ss: sso,
  };
  console.log(`${id}: ${sprites.length} frames, atlas ${pc.canvas.width} x ${pc.canvas.height} (${(pc.canvas.width * pc.canvas.height * 4 / 1048576).toFixed(1)} MB decoded), shadows ${ps.canvas.width} x ${ps.canvas.height}, ${Math.round(performance.now() - t0)} ms`);
  return {
    [`public/art/rpg/world/${name}.webp`]: pc.canvas.toDataURL('image/png'),
    [`public/art/rpg/world/${name}.shadow.webp`]: ps.canvas.toDataURL('image/png'),
    data: JSON.stringify(data),
    errors,
  };
}

/** Lab: one facing of a kind at a given scale on a grey ground, for looking at a model while working on it. */
export async function lab({ kind = 'mite', ppt = 234, facings = [1, 3], frame = 0, ss = 2 } = {}) {
  const spec = kind === 'boss' ? BOSS : UNITS[kind] ?? await armySpec(kind);
  const s = spec.size, win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
  const n = spec.facings ?? (kind === 'champion' || kind === 'boss' ? 16 : 8);
  const W = Math.round(win.w * ppt), H = Math.round(win.h * ppt);
  const c = document.createElement('canvas'); c.width = W * facings.length; c.height = H;
  const x = c.getContext('2d'); x.fillStyle = '#3e4a44'; x.fillRect(0, 0, c.width, c.height);
  facings.forEach((f, i) => {
    const g = spec.build(frame / (spec.frames ?? 4));
    const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, n);
    const sp = render(root, win, ppt, { quality: 1, ss, shadowSize: 1536, glow: { r: 0.016, k: 1.1 } });
    x.drawImage(K.shadowCanvas(sp, [10, 13, 18], 0.7), i * W, 0);
    x.drawImage(K.spriteCanvas(sp), i * W, 0);
  });
  return { [`lab-${kind}.png`]: c.toDataURL('image/png') };
}

/** Lab: every kind at two facings (frame 0) on the dark board's deck colour and on the garden turf, k = 0.5. */
export async function labAll({ ppt = 234, ss = 2, kinds = ['mite', 'shield', 'healer', 'brute', 'swarmling', 'runner', 'splitter', 'champion', 'boss'] } = {}) {
  const cells = [];
  for (const kind of kinds) {
    const spec = kind === 'boss' ? BOSS : UNITS[kind];
    const s = spec.size, win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
    const n = kind === 'champion' || kind === 'boss' ? 16 : 8;
    for (const f of n === 16 ? [2, 6] : [1, 3]) {
      const g = spec.build(0);
      const root = new K.THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, n);
      cells.push(renderU(root, win, ppt, { quality: 1, ss, shadowSize: 1536, glow: { r: 0.016, k: 1.1 } }));
    }
  }
  const out = {};
  for (const [name, bg] of [['dark', '#24282e'], ['garden', '#33473a']]) {
    const W = cells.reduce((a, c) => a + c.W, 0), H = Math.max(...cells.map((c) => c.H));
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, W, H);
    let ox = 0;
    for (const sp of cells) { x.drawImage(K.shadowCanvas(sp, [8, 10, 14], 0.7), ox, H - sp.H); x.drawImage(K.spriteCanvas(sp), ox, H - sp.H); ox += sp.W; }
    // also at phone scale (k = 0.5)
    const h = document.createElement('canvas'); h.width = Math.ceil(W / 2); h.height = Math.ceil(H / 2);
    const hx = h.getContext('2d'); hx.imageSmoothingQuality = 'high'; hx.drawImage(c, 0, 0, h.width, h.height);
    out[`v2-lab-${name}.png`] = c.toDataURL('image/png');
    out[`v2-lab-${name}-phone.png`] = h.toDataURL('image/png');
  }
  return out;
}

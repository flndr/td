// Browser-side baker: renders an age definition (art/ages/<age>/index.js) to atlases and manifest data.
// Driven by art/bake.ts through headless Chromium. Everything here is deterministic.
import { THREE, PPT } from './core.js';
import { renderSprite, yawForFacing, project, markOccluders } from './engine.js';
import { trimColor, trimShadow, pack, encode } from './pack.js';

export const TOWER_WIN = { x0: -0.9, z0: -1.9, w: 1.8, h: 2.55 };
const TURRET_FACINGS = 16;
const r2 = (v) => Math.round(v * 10) / 10;

// muzzle positions relative to the anchor at their real height, and the ground point beneath each
function groundPoints(objs) {
  return (objs || []).map((o) => { o.updateWorldMatrix(true, false); const v = new THREE.Vector3(); o.getWorldPosition(v); const p = project(v.x, 0, v.z); return [r2(p.x * PPT), r2(p.y * PPT)]; });
}
function worldPoints(objs) {
  return (objs || []).map((o) => { o.updateWorldMatrix(true, false); const v = new THREE.Vector3(); o.getWorldPosition(v); const p = project(v.x, v.y, v.z); return [r2(p.x * PPT), r2(p.y * PPT)]; });
}

/** Bake one tower form. spec: {id, name, build({aim, t}) -> {root, turn, muzzles, anim}, idle: {frames, fps}, spin}. */
export function bakeTower(family, spec, age, log = () => {}) {
  const t0 = performance.now();
  const pieces = [], warn = [];
  const q = spec.quality ?? 1;
  // base: everything but the turning / animated part
  let m = spec.build({ aim: 0, t: 0 });
  const moving = m.turn || m.anim || null;
  if (moving) moving.visible = false;
  const base = renderSprite(m.root, TOWER_WIN, PPT, { quality: q, ss: 3 });
  const baseT = trimColor(base);
  pieces.push(baseT);
  const shadowPieces = [];
  const out = { id: spec.id, name: spec.name, family, age, base: 0 };
  let top = baseT.ay;
  if (m.turn) {
    const frames = [], muzzles = [], grounds = [];
    for (let i = 0; i < TURRET_FACINGS; i++) {
      const mm = spec.build({ aim: 0, t: 0 });
      markOccluders(mm.root, true); markOccluders(mm.turn, false);
      mm.turn.rotation.y = (spec.spin ? (i / TURRET_FACINGS) * Math.PI * 2 : yawForFacing(i, TURRET_FACINGS));
      const s = renderSprite(mm.root, TOWER_WIN, PPT, { quality: q, ss: 3 });
      const tr = trimColor(s);
      frames.push(pieces.length); pieces.push(tr);
      top = Math.max(top, tr.ay);
      shadowPieces.push(trimShadow(s));
      muzzles.push(worldPoints(mm.muzzles)); grounds.push(groundPoints(mm.muzzles));
    }
    out.turret = { frames, muzzles, grounds, spin: !!spec.spin };
  } else {
    shadowPieces.push(trimShadow(base));
    out.muzzles = worldPoints(m.muzzles); out.grounds = groundPoints(m.muzzles);
    if (m.anim && spec.idle) {
      const frames = [];
      for (let k = 0; k < spec.idle.frames; k++) {
        const mm = spec.build({ aim: 0, t: k / spec.idle.frames });
        markOccluders(mm.root, true); markOccluders(mm.anim, false);
        const s = renderSprite(mm.root, TOWER_WIN, PPT, { quality: q, ss: 3, ground: false });
        const tr = trimColor(s);
        frames.push(pieces.length); pieces.push(tr);
        top = Math.max(top, tr.ay);
      }
      out.idle = { frames, fps: spec.idle.fps ?? 8 };
    }
  }
  // limits (ruling 13): body inside the tile, not much higher than ~0.9 tile above the tile centre
  for (const p of pieces) {
    if (p.empty) continue;
    if (p.ay > 0.95 * PPT && !spec.tallOk) warn.push(`${family}: sprite top ${Math.round(p.ay)} px above the anchor (limit ~74 px for solid bodies; set tallOk for thin masts)`);
  }
  if (baseT.w > PPT + 6) warn.push(`${family}: base sprite ${baseT.w} px wide; must stay inside the 78 px tile`);
  const nCol = pieces.length;
  const all = pieces.concat(shadowPieces);
  const pk = pack(all, 1024);
  const F = pk.frames;
  const res = {
    id: spec.id, name: spec.name, family, age,
    base: F[0],
    shadow: { scale: 2, frames: F.slice(nCol) },
    top: Math.round(top),
  };
  if (out.turret) res.turret = { frames: out.turret.frames.map((i) => F[i]), muzzles: out.turret.muzzles, grounds: out.turret.grounds, ...(out.turret.spin ? { spin: true } : {}) };
  if (out.idle) res.idle = { frames: out.idle.frames.map((i) => F[i]), fps: out.idle.fps };
  if (out.muzzles) { res.muzzles = out.muzzles; res.grounds = out.grounds; }
  log(`tower ${family} (${spec.name}): ${pieces.length} frames, ${Math.round(performance.now() - t0)} ms`);
  return { entry: res, canvas: pk.canvas, warn };
}

/** Render one unit kind: returns sprites (facings x frames) and shadows (per facing) as pieces. */
export function renderUnit(spec, facings) {
  const frames = spec.frames ?? 4;
  const s = spec.size ?? 0.32;
  const win = { x0: -s, z0: -1.65 * s, w: 2 * s, h: 2.3 * s };
  const sprites = [], shadows = [];
  let top = 0, radius = 0;
  const tops = [];
  for (let f = 0; f < facings; f++) {
    let ft = 0;
    for (let k = 0; k < frames; k++) {
      const g = spec.build(k / frames);
      const root = new THREE.Group(); root.add(g); g.rotation.y = yawForFacing(f, facings);
      const sp = renderSprite(root, win, PPT, { quality: spec.quality ?? 0, ss: spec.ss ?? 4, shadowSize: 512, ground: k === 0 });
      const tr = trimColor(sp);
      sprites.push(tr);
      top = Math.max(top, tr.ay); ft = Math.max(ft, tr.ay);
      radius = Math.max(radius, tr.ax, tr.w - tr.ax);
      if (k === 0) shadows.push(trimShadow(sp, spec.shadowStrength ?? 0.75));
    }
    tops.push(Math.round(ft));
  }
  return { sprites, shadows, frames, top: Math.round(top), tops, radius: Math.round(radius * 0.8) };
}

/** Bake the ordinary kinds and the champion into one atlas. */
export function bakeUnits(units, log = () => {}) {
  const kinds = Object.keys(units);
  const all = [], meta = {};
  for (const kind of kinds) {
    const t0 = performance.now();
    const spec = units[kind];
    const facings = kind === 'champion' ? 16 : 8;
    const r = renderUnit(spec, facings);
    meta[kind] = { start: all.length, n: r.sprites.length, sh: 0, r, facings, spec };
    all.push(...r.sprites);
    log(`unit ${kind} (${spec.name}): ${r.sprites.length} frames, ${Math.round(performance.now() - t0)} ms`);
  }
  for (const kind of kinds) { meta[kind].sh = all.length; all.push(...meta[kind].r.shadows); }
  const pk = pack(all, 1024);
  const out = {};
  for (const kind of kinds) {
    const M = meta[kind];
    out[kind] = {
      kind, name: M.spec.name, facings: M.facings, frames: M.r.frames, stride: M.spec.stride ?? 0.5,
      sprites: pk.frames.slice(M.start, M.start + M.n),
      shadow: { scale: 2, frames: pk.frames.slice(M.sh, M.sh + M.facings) },
      top: M.r.top, tops: M.r.tops, radius: M.r.radius,
    };
  }
  return { kinds: out, canvas: pk.canvas };
}

export function bakeBoss(spec, log = () => {}) {
  const t0 = performance.now();
  const r = renderUnit({ quality: 1, ss: 3, ...spec }, 16);
  const pk = pack(r.sprites.concat(r.shadows), 1024);
  const n = r.sprites.length;
  log(`boss (${spec.name}): ${n} frames, ${Math.round(performance.now() - t0)} ms`);
  return {
    entry: { kind: 'boss', name: spec.name, facings: 16, frames: r.frames, stride: spec.stride ?? 1, sprites: pk.frames.slice(0, n), shadow: { scale: 2, frames: pk.frames.slice(n) }, top: r.top, tops: r.tops, radius: r.radius },
    canvas: pk.canvas,
  };
}

/**
 * Bake an age. def: the default export of art/ages/<age>/index.js. opts.only: subset like
 * ['towers', 'towers:shooter', 'units', 'boss', 'board']. Returns {files: {name: {url, bytes, ext}}, manifest, log, warn}.
 */
export async function bakeAge(def, opts = {}) {
  const logs = [], warn = [];
  const log = (s) => { logs.push(s); console.log(s); };
  const only = opts.only && opts.only.length ? opts.only : null;
  const want = (k) => !only || only.some((o) => o === k || o.split(':')[0] === k.split(':')[0] && (!o.includes(':') || o === k));
  const files = {}, man = { age: def.age, name: def.name, towers: {} };
  const fmt = opts.format ?? 'webp';
  const enc = (name, canvas, q) => { const e = encode(canvas, { format: fmt, quality: q }); const fn = name + '.' + e.ext; files[fn] = e; return { image: `art/${def.age}/${fn}`, bytes: e.bytes }; };
  for (const fam of Object.keys(def.towers)) {
    if (!want('towers:' + fam)) continue;
    const r = bakeTower(fam, def.towers[fam], def.age, log);
    warn.push(...r.warn);
    const e = enc('tower-' + fam, r.canvas, 0.92);
    man.towers[fam] = { ...r.entry, image: e.image, bytes: e.bytes };
  }
  if (want('units') && def.units) {
    const r = bakeUnits(def.units, log);
    man.units = { ...enc('units', r.canvas, 0.92), kinds: r.kinds };
  }
  if (want('boss') && def.boss) {
    const r = bakeBoss(def.boss, log);
    man.boss = { ...r.entry, ...enc('boss', r.canvas, 0.92) };
  }
  if (want('board') && def.board) {
    const t0 = performance.now();
    const { buildBoard } = await import('./board.js');
    const canvas = await buildBoard(def.board, { log, warn });
    const e = enc('board', canvas, 0.86);
    man.board = { image: e.image, w: canvas.width, h: canvas.height, ppt: PPT, origin: [0, PPT / 2], bytes: e.bytes };
    // front-scenery overlay: plot scenery as sprites sorted with towers and units (see board.js frontPieces)
    if (canvas.front && canvas.front.length) {
      const pk = pack(canvas.front, 1024);
      const f = enc('board-front', pk.canvas, 0.9);
      man.board.front = { image: f.image, bytes: f.bytes, sprites: canvas.front.map((p, i) => ({ frame: pk.frames[i], at: p.at, y: p.y })) };
      log(`board front overlay: ${canvas.front.length} sprites (${canvas.front.map((p) => p.name ?? '?').join(', ')}), ${(f.bytes / 1024).toFixed(1)} KB`);
    }
    log(`board: ${Math.round(performance.now() - t0)} ms`);
  }
  return { files, manifest: man, log: logs, warn };
}

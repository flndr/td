// How a machine (mastery rework: one machine per tile, its installed masteries are modules, each a simulation
// tower of that family) is drawn on the board. Everything machine-specific the renderer does goes through the
// MachineLook interface below, so real machine sprites (a chassis plus module layers with facings) can replace
// the fallback look by adding one class, without touching the renderer.
//
// The fallback (no board sprites of the machine exist yet; the portraits in public/art/machine are for the tree
// screen only):
//  - the MAIN module's existing family form of the machine's frame, its turret turned to the main module's angle;
//  - on a ground ring in the main mastery's colour;
//  - every further module as a pip on the pad in its mastery's colour with a white glyph, the second strongest
//    larger; a pip pops and flashes when its node was just bought;
//  - a level mark on the front edge of the pad: one chevron per ten levels (gold; hot orange with overdrive),
//    the number on a small plate while selected;
//  - a machine without modules: a bare pad with a pulsing dashed ring and a plus that invites a tap.
// Legacy machines (the old API: one module) are not drawn here at all: the renderer draws their tower as before.
import type { Machine, Tower } from '../types';
import type { Family, Frame } from '../art/manifest';
import type { MachineBoardFrame, MachineFrameId } from '../art/machine';
import { ROLE, TAU, PPT } from './vtypes';

/** A machine drawn by the machine look (not legacy), or null. */
export function machineOf(t: Tower): Machine | null {
  const m = t.host;
  return m && !m.legacy ? m : null;
}
/** The module that stands for its machine in the renderer's per-tower loops (the main one, else the first). */
export function machineRep(m: Machine): Tower | null {
  return m.main ?? (m.modules.length ? m.modules[0] : null);
}
/** Strength of a module for ordering the marks: grade (core nodes) first, then ability tiers. */
export function moduleStrength(t: Tower): number {
  const p = t.paths;
  return (t.grade ?? 0) * 16 + (p ? p[0] + p[1] + p[2] : 0);
}

/** Pip slots on the pad, in tiles from the tile centre (ground), for ranks 1.. (rank 0 is the main module). */
export const SLOTS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0.28, 0.13, 0.125], // the second strongest: front right, large
  [-0.28, 0.13, 0.09],
  [0.34, -0.13, 0.09],
  [-0.34, -0.13, 0.09],
  [0.2, -0.31, 0.085],
  [-0.2, -0.31, 0.085],
  [0, -0.38, 0.085],
];

/** Ranks of a machine's modules: out[k] = the module of rank k (0 = main), allocation-free; returns the count. */
export function rankModules(m: Machine, out: Tower[]): number {
  const mods = m.modules;
  const main = machineRep(m);
  let n = 0;
  if (main) out[n++] = main;
  for (let i = 0; i < mods.length && n < SLOTS.length; i++) {
    const t = mods[i];
    if (t === main) continue;
    // insertion by strength (stable: install order breaks ties)
    const v = moduleStrength(t);
    let j = n;
    while (j > 1 && moduleStrength(out[j - 1]) < v) { out[j] = out[j - 1]; j--; }
    out[j] = t;
    n++;
  }
  return n;
}

/** What a machine look needs from the renderer for one frame. */
export interface MachineCtx {
  ctx: CanvasRenderingContext2D;
  S: number;      // device px per tile
  k: number;      // S / 78 (art scale)
  dpr: number;
  nowMs: number;
  time: number;   // game time
}

/** The drawing interface the renderer calls for every machine that is not legacy. */
export interface MachineLook {
  /** Ground shadows; false = the renderer draws the main module's form shadow instead. */
  shadow(c: MachineCtx, m: Machine, ranked: Tower[], n: number): boolean;
  /** The standing body (y-sorted pass); false = the renderer draws the main module's family form instead. */
  body(c: MachineCtx, m: Machine, ranked: Tower[], n: number): boolean;
  /** Height of the machine's top above its anchor in px at 78 px/tile (for marks above it), or 0 = unknown. */
  top(m: Machine, ranked: Tower[], n: number, nowMs: number): number;
  /** Ground mark (ring) under the machine, drawn with the rings, before anything stands. */
  ground(c: MachineCtx, m: Machine, ranked: Tower[], n: number, marks: number): void;
  /** The marks drawn on the machine after its body (pips, level chevrons), in the y-sorted pass. */
  marks(c: MachineCtx, m: Machine, ranked: Tower[], n: number, fxNode: number, fxNodeFam: string, fxLevel: number, selected: boolean): void;
  /** Ground point and height of a module's shots relative to the tile centre, or false to use the main form's
   *  muzzle (the renderer's own). out[0], out[2] = ground offset (tiles), out[1] = height (tiles). */
  muzzle(m: Machine, t: Tower, ranked: Tower[], n: number, out: Float32Array): boolean;
}

/** Light role colours need a dark glyph. */
const DARK_GLYPH: Partial<Record<Family, boolean>> = { rally: true, snare: true, treasury: true };

/** A small family glyph centred at (x, y) within radius r (white or dark strokes). */
export function glyph(ctx: CanvasRenderingContext2D, fam: Family, x: number, y: number, r: number, col: string): void {
  ctx.strokeStyle = col; ctx.fillStyle = col;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, r * 0.24);
  const a = r * 0.55;
  ctx.beginPath();
  switch (fam) {
    case 'shooter': // three short streaks
      for (let q = -1; q <= 1; q++) { ctx.moveTo(x - a * 0.7, y + q * a * 0.55); ctx.lineTo(x + a * 0.7, y + q * a * 0.55); }
      ctx.stroke(); break;
    case 'bombard': // a bomb
      ctx.arc(x, y + a * 0.15, a * 0.6, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + a * 0.3, y - a * 0.35); ctx.lineTo(x + a * 0.6, y - a * 0.75); ctx.stroke(); break;
    case 'snare': // a snowflake
      for (let q = 0; q < 3; q++) { const an = (q * Math.PI) / 3; ctx.moveTo(x - Math.cos(an) * a, y - Math.sin(an) * a); ctx.lineTo(x + Math.cos(an) * a, y + Math.sin(an) * a); }
      ctx.stroke(); break;
    case 'treasury': // a coin
      ctx.arc(x, y, a * 0.7, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - a * 0.35); ctx.lineTo(x, y + a * 0.35); ctx.stroke(); break;
    case 'marksman': // a crosshair
      ctx.arc(x, y, a * 0.6, 0, TAU);
      ctx.moveTo(x - a, y); ctx.lineTo(x - a * 0.3, y); ctx.moveTo(x + a * 0.3, y); ctx.lineTo(x + a, y);
      ctx.moveTo(x, y - a); ctx.lineTo(x, y - a * 0.3); ctx.moveTo(x, y + a * 0.3); ctx.lineTo(x, y + a);
      ctx.stroke(); break;
    case 'rally': // a chevron
      ctx.moveTo(x - a * 0.75, y + a * 0.35); ctx.lineTo(x, y - a * 0.45); ctx.lineTo(x + a * 0.75, y + a * 0.35); ctx.stroke(); break;
    case 'plague': // a drop
      ctx.moveTo(x, y - a * 0.85); ctx.quadraticCurveTo(x + a * 0.75, y + a * 0.1, x, y + a * 0.7);
      ctx.quadraticCurveTo(x - a * 0.75, y + a * 0.1, x, y - a * 0.85); ctx.fill(); break;
    case 'storm': // a bolt
      ctx.moveTo(x + a * 0.3, y - a * 0.9); ctx.lineTo(x - a * 0.35, y + a * 0.05); ctx.lineTo(x + a * 0.25, y + a * 0.05); ctx.lineTo(x - a * 0.3, y + a * 0.9);
      ctx.stroke(); break;
  }
}

/** One module pip: dark rim, role-colour disc, glyph; `pop` 0..1 swells and rings it (node just bought). */
export function modulePip(ctx: CanvasRenderingContext2D, fam: Family, x: number, y: number, r: number, d: number, pop: number): void {
  const rr = r * (1 + 0.6 * pop);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(14,10,8,0.9)';
  ctx.beginPath(); ctx.arc(x, y, rr + 1.4 * d, 0, TAU); ctx.fill();
  ctx.fillStyle = ROLE[fam];
  ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
  glyph(ctx, fam, x, y, rr, DARK_GLYPH[fam] ? '#1A1612' : '#FFFFFF');
  if (pop > 0) {
    ctx.globalAlpha = pop;
    ctx.lineWidth = 2 * d; ctx.strokeStyle = '#FFFFFF';
    ctx.beginPath(); ctx.arc(x, y, rr + (1 - pop) * r * 3, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

/** Level chevrons (one per ten levels, at most five) centred at (x, y); hot orange with overdrive. */
export function levelMark(ctx: CanvasRenderingContext2D, m: Machine, x: number, y: number, S: number, d: number, pop: number, plate: boolean, font: string): void {
  const n = Math.min(5, Math.floor(m.level / 10));
  const over = m.overdrive > 0;
  const w = 0.075 * S * (1 + 0.4 * pop), h = 0.045 * S * (1 + 0.4 * pop), gap = 0.05 * S;
  if (n > 0) {
    const x0 = x - ((n - 1) * gap) / 2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let q = 0; q < n; q++) { const cx = x0 + q * gap; ctx.moveTo(cx - w / 2, y + h / 2); ctx.lineTo(cx, y - h / 2); ctx.lineTo(cx + w / 2, y + h / 2); }
    ctx.lineWidth = 3.4 * d; ctx.strokeStyle = 'rgba(14,10,8,0.85)'; ctx.stroke();
    ctx.lineWidth = 1.7 * d; ctx.strokeStyle = over ? '#FF8A3D' : '#FFD23F'; ctx.stroke();
  }
  if (over && n === 0) {
    ctx.fillStyle = 'rgba(14,10,8,0.85)'; ctx.beginPath(); ctx.arc(x, y, 0.045 * S + d, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FF8A3D'; ctx.beginPath(); ctx.arc(x, y, 0.045 * S, 0, TAU); ctx.fill();
  }
  if (plate) {
    // the number itself only while selected or placing (WORLD.md 4): "Mk 14", "+3" overdrive levels
    const fs = Math.max(9 * d, 0.24 * S);
    const str = 'Mk ' + m.level + (over ? ' +' + m.overdrive : '');
    ctx.font = `700 ${Math.round(fs)}px ${font}`;
    const tw = ctx.measureText(str).width + fs * 0.6;
    const py = y + h / 2 + fs * 0.8;
    ctx.fillStyle = 'rgba(14,10,8,0.85)';
    ctx.fillRect(x - tw / 2, py - fs * 0.62, tw, fs * 1.24);
    ctx.fillStyle = over ? '#FF8A3D' : '#FFE9A0';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(str, x, py);
  }
}

/** Fallback look: the main module's family form (drawn by the renderer) plus pips, ring and chevrons here. */
export class FallbackMachineLook implements MachineLook {
  constructor(private ring: (fam: Family) => { c: CanvasImageSource; ax: number; ay: number; w: number; h: number }, private font: string) {}

  shadow(): boolean { return false; }
  top(): number { return 0; }
  body(_c: MachineCtx, _m: Machine, _r: Tower[], n: number): boolean { return n === 0; } // bare pad: drawn by ground + marks

  ground(c: MachineCtx, m: Machine, ranked: Tower[], n: number, _marks: number): void {
    const { ctx, S, dpr: d, nowMs } = c;
    const gx = m.x * S, gy = (m.y + 0.5) * S;
    if (n === 0) {
      // an empty machine: a bare pad that invites a tap (pulsing dashed ring)
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = 'rgba(30,32,36,0.75)';
      ctx.beginPath(); ctx.ellipse(gx, gy, 0.38 * S, 0.3 * S, 0, 0, TAU); ctx.fill();
      ctx.lineWidth = 1.4 * d; ctx.strokeStyle = 'rgba(200,205,212,0.9)'; ctx.stroke();
      const p = 0.5 + 0.5 * Math.sin(nowMs / 260);
      ctx.globalAlpha = 0.5 + 0.5 * p;
      ctx.setLineDash([4 * d, 3 * d]); ctx.lineDashOffset = -nowMs / 60;
      ctx.lineWidth = 2 * d; ctx.strokeStyle = '#FFFFFF';
      ctx.beginPath(); ctx.ellipse(gx, gy, 0.44 * S, 0.35 * S, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      ctx.globalAlpha = 1;
      return;
    }
    const r = this.ring(ranked[0].type as Family);
    ctx.drawImage(r.c, Math.round(gx - r.ax), Math.round(gy - r.ay));
  }

  marks(c: MachineCtx, m: Machine, ranked: Tower[], n: number, fxNode: number, fxNodeFam: string, fxLevel: number, selected: boolean): void {
    const { ctx, S, dpr: d, nowMs } = c;
    const gx = m.x * S, gy = (m.y + 0.5) * S;
    if (n === 0) {
      // the plus on the bare pad
      const a = 0.12 * S, t = Math.max(1.5 * d, 0.035 * S);
      ctx.fillStyle = 'rgba(14,10,8,0.8)';
      ctx.fillRect(gx - a - d, gy - t - d, a * 2 + 2 * d, t * 2 + 2 * d); ctx.fillRect(gx - t - d, gy - a - d, t * 2 + 2 * d, a * 2 + 2 * d);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(gx - a, gy - t, a * 2, t * 2); ctx.fillRect(gx - t, gy - a, t * 2, a * 2);
    }
    const nodeAge = (nowMs - fxNode) / 700;
    for (let q = 1; q < n; q++) {
      const s = SLOTS[q], t = ranked[q];
      const pop = nodeAge >= 0 && nodeAge < 1 && t.type === fxNodeFam ? 1 - nodeAge : 0;
      modulePip(ctx, t.type as Family, gx + s[0] * S, gy + s[1] * S, Math.max(3 * d, s[2] * S), d, pop);
    }
    // the main module's node bought: the ring under it flashes
    if (n > 0 && nodeAge >= 0 && nodeAge < 1 && ranked[0].type === fxNodeFam) {
      ctx.globalAlpha = 1 - nodeAge;
      ctx.lineWidth = 2.5 * d; ctx.strokeStyle = ROLE[ranked[0].type as Family];
      const rr = (0.45 + nodeAge * 0.35) * S;
      ctx.beginPath(); ctx.ellipse(gx, gy, rr, rr * 0.8, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const lp = (nowMs - fxLevel) / 400;
    levelMark(ctx, m, gx, gy + 0.36 * S, S, d, lp >= 0 && lp < 1 ? 1 - lp : 0, selected, this.font);
  }

  muzzle(_m: Machine, t: Tower, ranked: Tower[], n: number, out: Float32Array): boolean {
    for (let q = 1; q < n; q++) {
      if (ranked[q] !== t) continue;
      const s = SLOTS[q];
      out[0] = s[0]; out[2] = s[1]; out[1] = 0.1 + s[2] * 0.5;
      return true;
    }
    return false; // the main module: the drawn form's own muzzle
  }
}

// ---------- real board sprites (src/art/machine.ts) ----------

/** The machine's board art for its frame: atlas image (decoded) and data, or null (not baked / not loaded). */
export type BoardArt = (frame: MachineFrameId, nowMs: number) => { img: CanvasImageSource; data: MachineBoardFrame } | null;
export const FRAME_IDS: readonly (MachineFrameId | null)[] = [null, null, null, 'industrial', 'modern', 'future'];

function facing16(angle: number): number {
  let i = Math.round(angle / (TAU / 16)) % 16;
  if (i < 0) i += 16;
  return i;
}
function draw(ctx: CanvasRenderingContext2D, img: CanvasImageSource, f: Frame, gx: number, gy: number, k: number): void {
  if (f[2] <= 1 && f[3] <= 1) return;
  if (k === 1) ctx.drawImage(img, f[0], f[1], f[2], f[3], Math.round(gx - f[4]), Math.round(gy - f[5]), f[2], f[3]);
  else ctx.drawImage(img, f[0], f[1], f[2], f[3], gx - f[4] * k, gy - f[5] * k, f[2] * k, f[3] * k);
}

/**
 * The machine's real board sprites: chassis, then every installed module's layer in the art's `order`, each turret
 * turned to its own module's angle; shots from each module's own muzzle. Marks only where the sprite carries no
 * information: the ring in the main mastery's colour, level / overdrive chevrons, the node-bought flash.
 * Falls back (per machine, per frame) to `fallback` while a frame is not baked or its atlas not decoded.
 */
export class SpriteMachineLook implements MachineLook {
  constructor(private art: BoardArt, private fallback: FallbackMachineLook, private ring: (fam: Family) => { c: CanvasImageSource; ax: number; ay: number }) {}

  private get(m: Machine, nowMs: number): { img: CanvasImageSource; data: MachineBoardFrame } | null {
    const id = FRAME_IDS[m.frame] ?? null;
    return id ? this.art(id, nowMs) : null;
  }
  private has(ranked: Tower[], n: number, fam: string): Tower | null {
    for (let q = 0; q < n; q++) if (ranked[q].type === fam) return ranked[q];
    return null;
  }

  shadow(c: MachineCtx, m: Machine, ranked: Tower[], n: number): boolean {
    const a = this.get(m, c.nowMs);
    if (!a) return this.fallback.shadow();
    const { ctx, S, k } = c, d = a.data, s = d.shadowScale;
    const gx = m.x * S, gy = (m.y + 0.5) * S;
    draw(ctx, a.img, d.chassis.shadow, gx, gy, k * s);
    for (let q = 0; q < n; q++) { const mod = d.modules[ranked[q].type as Family]; if (mod && mod.shadow) draw(ctx, a.img, mod.shadow, gx, gy, k * s); }
    return true;
  }

  ground(c: MachineCtx, m: Machine, ranked: Tower[], n: number, marks: number): void {
    const a = this.get(m, c.nowMs);
    if (!a) { this.fallback.ground(c, m, ranked, n, marks); return; }
    if (n === 0) {
      // an empty machine: the chassis alone, with the inviting dashed ring
      const { ctx, S, dpr: d, nowMs } = c;
      const gx = m.x * S, gy = (m.y + 0.5) * S;
      ctx.globalAlpha = 0.5 + 0.4 * (0.5 + 0.5 * Math.sin(nowMs / 260));
      ctx.setLineDash([4 * d, 3 * d]); ctx.lineDashOffset = -nowMs / 60;
      ctx.lineWidth = 2 * d; ctx.strokeStyle = '#FFFFFF';
      ctx.beginPath(); ctx.ellipse(gx, gy, 0.44 * S, 0.35 * S, 0, 0, TAU); ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.globalAlpha = 1;
      return;
    }
    const r = this.ring(ranked[0].type as Family);
    c.ctx.drawImage(r.c, Math.round(m.x * c.S - r.ax), Math.round((m.y + 0.5) * c.S - r.ay));
  }

  body(c: MachineCtx, m: Machine, ranked: Tower[], n: number): boolean {
    const a = this.get(m, c.nowMs);
    if (!a) return this.fallback.body(c, m, ranked, n);
    const { ctx, S, k } = c, d = a.data;
    const gx = m.x * S, gy = (m.y + 0.5) * S;
    draw(ctx, a.img, d.chassis.base, gx, gy, k);
    // the paint band in the main mastery's colour (pre-painted frames)
    const band = n > 0 && d.chassis.bands ? d.chassis.bands[ranked[0].type as Family] : undefined;
    if (band) draw(ctx, a.img, band, gx, gy, k);
    for (const fam of d.order) {
      const t = this.has(ranked, n, fam);
      const mod = d.modules[fam];
      if (!t || !mod) continue;
      const idle = mod.idle;
      if (idle && idle.frames.length) {
        const spun = ((t.marks ?? 0) & (1 << 10)) !== 0; // TM_SPUN doubles the loop speed, as on towers
        draw(ctx, a.img, idle.frames[Math.floor((c.nowMs / 1000) * idle.fps * (spun ? 2 : 1)) % idle.frames.length], gx, gy, k);
      } else draw(ctx, a.img, mod.base, gx, gy, k);
      if (mod.turret && mod.turret.frames.length) {
        const f = mod.turret.frames[facing16(t.angle) % mod.turret.frames.length];
        let rx = 0, ry = 0;
        if (t.recoil > 0) { rx = -Math.cos(t.angle) * t.recoil * 2 * k; ry = -Math.sin(t.angle) * t.recoil * 1.6 * k; }
        draw(ctx, a.img, f, gx + rx, gy + ry, k);
      }
    }
    return true;
  }

  top(m: Machine, ranked: Tower[], n: number, nowMs: number): number {
    const a = this.get(m, nowMs);
    if (!a) return 0;
    let t = a.data.chassis.top;
    for (let q = 0; q < n; q++) { const mod = a.data.modules[ranked[q].type as Family]; if (mod && mod.top > t) t = mod.top; }
    return t;
  }

  marks(c: MachineCtx, m: Machine, ranked: Tower[], n: number, fxNode: number, fxNodeFam: string, fxLevel: number, selected: boolean): void {
    const a = this.get(m, c.nowMs);
    if (!a) { this.fallback.marks(c, m, ranked, n, fxNode, fxNodeFam, fxLevel, selected); return; }
    const { ctx, S, k, dpr: d, nowMs } = c;
    const gx = m.x * S, gy = (m.y + 0.5) * S;
    // the node just bought: a flash ring at that module's muzzle
    const age = (nowMs - fxNode) / 700;
    if (age >= 0 && age < 1) {
      const t = this.has(ranked, n, fxNodeFam);
      const mod = t ? a.data.modules[t.type as Family] : undefined;
      if (t && mod) {
        const mz = mod.turret ? mod.turret.muzzles[facing16(t.angle) % mod.turret.muzzles.length] : mod.muzzle;
        const x = gx + mz[0] * k, y = gy + mz[1] * k, r = (0.12 + age * 0.35) * S;
        ctx.globalAlpha = 1 - age;
        ctx.lineWidth = 3.5 * d; ctx.strokeStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
        ctx.lineWidth = 2 * d; ctx.strokeStyle = ROLE[t.type as Family]; ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = (1 - age) * 0.6;
        ctx.beginPath(); ctx.arc(x, y, 0.08 * S * (1 - age), 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    const lp = (nowMs - fxLevel) / 400;
    levelMark(ctx, m, gx, gy + 0.36 * S, S, d, lp >= 0 && lp < 1 ? 1 - lp : 0, selected, this.fontName);
  }
  fontName = "'Chakra Petch', system-ui, sans-serif";

  muzzle(m: Machine, t: Tower, ranked: Tower[], n: number, out: Float32Array): boolean {
    const a = this.get(m, typeof performance !== 'undefined' ? performance.now() : 0);
    if (!a) return this.fallback.muzzle(m, t, ranked, n, out);
    const mod = a.data.modules[t.type as Family];
    if (!mod) return false;
    let mz = mod.muzzle, g = mod.ground;
    if (mod.turret && mod.turret.muzzles.length) { const f = facing16(t.angle); mz = mod.turret.muzzles[f % mod.turret.muzzles.length]; g = mod.turret.grounds[f % mod.turret.grounds.length] ?? g; }
    out[0] = mz[0] / PPT; out[2] = g[1] / PPT; out[1] = Math.max(0, (g[1] - mz[1]) / PPT);
    return true;
  }
}

export { PPT };

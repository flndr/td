// Visual effects state: pooled particles, tracers, beams, bolts, rings, lights, floating texts,
// screen shake and per-tower event timers. Pure data + update; render.ts draws it.
// All pools are fixed-size ring buffers: when one is full the oldest entry is recycled.
import type { AgeIx, FxApi, Enemy, Tower, TowerEvent, TextKind, TowerId } from './types';

export const MAX_PARTICLES = 600;
export const MAX_TEXTS = 60;
export const MAX_LINES = 40; // beams + bolts + tracers each
export const MAX_RINGS = 48;
export const MAX_LIGHTS = 48;
export const MAX_SELLS = 12;
export const BOLT_PTS = 16;

// Particle kinds
export const P_SPARK = 0; // velocity-aligned streak
export const P_EMBER = 1; // soft glow dot
export const P_HOT = 2;   // white-hot glow dot
export const P_SCORCH = 3; // dark-red lingering glow on the floor

export interface TowerFx { fire: number; place: number; upgrade: number; tier: number }

export interface SellFx { alive: boolean; t: number; x: number; y: number; type: TowerId; tier: number; angle: number }

let seed = 1234567;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

export class Fx implements FxApi {
  time = 0;
  low = false; // set by the renderer from ViewState.quality; halves particle emission

  // colour registry: strings -> small ints so per-frame code can index sprite caches
  colors: string[] = [];
  private colorIx = new Map<string, number>();
  color(c: string): number {
    let i = this.colorIx.get(c);
    if (i === undefined) { i = this.colors.length; this.colors.push(c); this.colorIx.set(c, i); }
    return i;
  }

  // ---- particles (SoA) ----
  pAlive = new Uint8Array(MAX_PARTICLES);
  pKind = new Uint8Array(MAX_PARTICLES);
  pCol = new Uint16Array(MAX_PARTICLES);
  px = new Float32Array(MAX_PARTICLES);
  py = new Float32Array(MAX_PARTICLES);
  pvx = new Float32Array(MAX_PARTICLES);
  pvy = new Float32Array(MAX_PARTICLES);
  pLife = new Float32Array(MAX_PARTICLES);
  pMax = new Float32Array(MAX_PARTICLES);
  pSize = new Float32Array(MAX_PARTICLES);
  pDrag = new Float32Array(MAX_PARTICLES);
  private pCur = 0;
  pCount = 0;

  // ---- line effects: tracers, beams, bolts ----
  // tracers
  tAlive = new Uint8Array(MAX_LINES); tCol = new Uint16Array(MAX_LINES);
  tx0 = new Float32Array(MAX_LINES); ty0 = new Float32Array(MAX_LINES);
  tx1 = new Float32Array(MAX_LINES); ty1 = new Float32Array(MAX_LINES);
  tLife = new Float32Array(MAX_LINES);
  private tCur = 0;
  // beams
  bAlive = new Uint8Array(MAX_LINES); bCol = new Uint16Array(MAX_LINES);
  bx0 = new Float32Array(MAX_LINES); by0 = new Float32Array(MAX_LINES);
  bx1 = new Float32Array(MAX_LINES); by1 = new Float32Array(MAX_LINES);
  bW = new Float32Array(MAX_LINES); bLife = new Float32Array(MAX_LINES);
  private bCur = 0;
  // bolts
  lAlive = new Uint8Array(MAX_LINES); lCol = new Uint16Array(MAX_LINES);
  lN = new Uint8Array(MAX_LINES); lLife = new Float32Array(MAX_LINES);
  lPts = new Float32Array(MAX_LINES * BOLT_PTS * 2);
  private lCur = 0;

  // ---- rings ----
  rAlive = new Uint8Array(MAX_RINGS); rCol = new Uint16Array(MAX_RINGS);
  rx = new Float32Array(MAX_RINGS); ry = new Float32Array(MAX_RINGS);
  rR = new Float32Array(MAX_RINGS); rLife = new Float32Array(MAX_RINGS); rMax = new Float32Array(MAX_RINGS);
  rW = new Float32Array(MAX_RINGS); // stroke width scale
  private rCur = 0;

  // ---- lights (flashes on the floor) ----
  gAlive = new Uint8Array(MAX_LIGHTS); gCol = new Uint16Array(MAX_LIGHTS);
  gx = new Float32Array(MAX_LIGHTS); gy = new Float32Array(MAX_LIGHTS);
  gR = new Float32Array(MAX_LIGHTS); gLife = new Float32Array(MAX_LIGHTS); gMax = new Float32Array(MAX_LIGHTS);
  gI = new Float32Array(MAX_LIGHTS);
  private gCur = 0;

  // ---- floating texts ----
  xAlive = new Uint8Array(MAX_TEXTS);
  xx = new Float32Array(MAX_TEXTS); xy = new Float32Array(MAX_TEXTS);
  xLife = new Float32Array(MAX_TEXTS); xMax = new Float32Array(MAX_TEXTS);
  xStr: string[] = new Array(MAX_TEXTS).fill('');
  xKind: TextKind[] = new Array(MAX_TEXTS).fill('dmg');
  xColor: string[] = new Array(MAX_TEXTS).fill('');
  private xCur = 0;

  // ---- towers ----
  towers = new Map<number, TowerFx>();
  sells: SellFx[] = [];
  private sCur = 0;

  shakeAmt = 0;
  leakFlash = 0; // 1 on a leak, decays
  bossFlash = 0;

  constructor() {
    for (let i = 0; i < MAX_SELLS; i++) this.sells.push({ alive: false, t: 0, x: 0, y: 0, type: 'shooter', tier: 0, angle: 0 });
  }

  clear(): void {
    this.pAlive.fill(0); this.tAlive.fill(0); this.bAlive.fill(0); this.lAlive.fill(0);
    this.rAlive.fill(0); this.gAlive.fill(0); this.xAlive.fill(0);
    for (const s of this.sells) s.alive = false;
    this.towers.clear();
    this.shakeAmt = 0; this.leakFlash = 0; this.bossFlash = 0; this.pCount = 0;
  }

  // ---------- emitters ----------

  particle(kind: number, col: number, x: number, y: number, vx: number, vy: number, life: number, size: number, drag = 3) {
    const i = this.pCur;
    this.pCur = (i + 1) % MAX_PARTICLES;
    this.pAlive[i] = 1; this.pKind[i] = kind; this.pCol[i] = col;
    this.px[i] = x; this.py[i] = y; this.pvx[i] = vx; this.pvy[i] = vy;
    this.pLife[i] = life; this.pMax[i] = life; this.pSize[i] = size; this.pDrag[i] = drag;
  }

  burst(kind: number, col: number, x: number, y: number, n: number, speed: number, life: number, size: number, drag = 3) {
    if (this.low) n = Math.ceil(n / 2);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832;
      const s = speed * (0.35 + rnd() * 0.65);
      this.particle(kind, col, x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + rnd() * 0.4), size * (0.7 + rnd() * 0.6), drag);
    }
  }

  light(x: number, y: number, r: number, col: number, life: number, intensity = 1) {
    const i = this.gCur;
    this.gCur = (i + 1) % MAX_LIGHTS;
    this.gAlive[i] = 1; this.gCol[i] = col; this.gx[i] = x; this.gy[i] = y;
    this.gR[i] = r; this.gLife[i] = life; this.gMax[i] = life; this.gI[i] = intensity;
  }

  private addRing(x: number, y: number, r: number, col: number, life: number, w = 1) {
    const i = this.rCur;
    this.rCur = (i + 1) % MAX_RINGS;
    this.rAlive[i] = 1; this.rCol[i] = col; this.rx[i] = x; this.ry[i] = y;
    this.rR[i] = r; this.rLife[i] = life; this.rMax[i] = life; this.rW[i] = w;
  }

  // ---------- FxSink ----------

  tracer(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const c = this.color(color);
    const i = this.tCur;
    this.tCur = (i + 1) % MAX_LINES;
    this.tAlive[i] = 1; this.tCol[i] = c;
    this.tx0[i] = x0; this.ty0[i] = y0; this.tx1[i] = x1; this.ty1[i] = y1; this.tLife[i] = 0.09;
    // muzzle flash
    const dx = x1 - x0, dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1;
    this.particle(P_HOT, c, x0 + (dx / l) * 0.42, y0 + (dy / l) * 0.42, 0, 0, 0.06, 0.16, 0);
  }

  beam(x0: number, y0: number, x1: number, y1: number, width: number, color: string): void {
    const c = this.color(color);
    const i = this.bCur;
    this.bCur = (i + 1) % MAX_LINES;
    this.bAlive[i] = 1; this.bCol[i] = c;
    this.bx0[i] = x0; this.by0[i] = y0; this.bx1[i] = x1; this.by1[i] = y1;
    this.bW[i] = width; this.bLife[i] = 0.28;
    const dx = x1 - x0, dy = y1 - y0;
    const n = this.low ? 4 : 9;
    for (let k = 0; k < n; k++) {
      const f = rnd();
      const s = 0.6 + rnd() * 1.2;
      const a = rnd() * 6.2832;
      this.particle(P_SPARK, c, x0 + dx * f, y0 + dy * f, Math.cos(a) * s, Math.sin(a) * s, 0.35, 0.16, 4);
    }
    this.light((x0 + x1) / 2, (y0 + y1) / 2, Math.min(3, Math.hypot(dx, dy) * 0.5 + 0.6), c, 0.25, 0.7);
    this.light(x0, y0, 0.9, c, 0.2, 1);
  }

  bolt(points: number[], color: string): void {
    const c = this.color(color);
    const i = this.lCur;
    this.lCur = (i + 1) % MAX_LINES;
    const n = Math.min(BOLT_PTS, points.length >> 1);
    this.lAlive[i] = 1; this.lCol[i] = c; this.lN[i] = n; this.lLife[i] = 0.13;
    const o = i * BOLT_PTS * 2;
    for (let k = 0; k < n * 2; k++) this.lPts[o + k] = points[k];
    for (let k = 1; k < n; k++) {
      const x = points[k * 2], y = points[k * 2 + 1];
      this.particle(P_HOT, c, x, y, 0, 0, 0.1, 0.22, 0);
      if (!this.low || k % 2) this.burst(P_SPARK, c, x, y, 2, 1.5, 0.2, 0.12);
    }
    if (n > 0) this.light(points[0], points[1], 0.9, c, 0.15, 0.9);
  }

  ring(x: number, y: number, r: number, color: string): void {
    const c = this.color(color);
    this.addRing(x, y, r, c, 0.45, 1);
    this.light(x, y, r * 0.9, c, 0.3, 0.5);
  }

  blast(x: number, y: number, r: number, color: string): void {
    const c = this.color(color);
    this.particle(P_HOT, c, x, y, 0, 0, 0.16, r * 1.4, 0);
    this.addRing(x, y, r, c, 0.32, 1.4);
    this.burst(P_SPARK, c, x, y, 10, 3.2 * Math.max(0.6, r), 0.4, 0.2, 4);
    this.burst(P_EMBER, c, x, y, 5, 1.2 * r, 0.5, 0.14, 3);
    this.particle(P_SCORCH, this.color('#ff5a1a'), x, y, 0, 0, 0.7, r * 0.9, 0);
    this.light(x, y, r * 2.2, c, 0.3, 1);
  }

  hit(x: number, y: number, color: string): void {
    const c = this.color(color);
    const n = this.low ? 1 : 2 + (rnd() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, s = 1 + rnd() * 1.6;
      this.particle(P_SPARK, c, x, y, Math.cos(a) * s, Math.sin(a) * s, 0.16, 0.1, 5);
    }
  }

  death(e: Enemy): void {
    const c = this.color(e.def.color);
    const r = e.r;
    if (e.boss) {
      this.bossFlash = 1;
      this.particle(P_HOT, c, e.x, e.y, 0, 0, 0.35, 2.4, 0);
      this.particle(P_HOT, this.color('#ffffff'), e.x, e.y, 0, 0, 0.2, 1.2, 0);
      this.addRing(e.x, e.y, 2.2, c, 0.6, 2);
      this.addRing(e.x, e.y, 3.4, this.color('#ffd0a0'), 0.9, 1.2);
      this.burst(P_SPARK, c, e.x, e.y, 60, 6, 0.8, 0.3, 2.5);
      this.burst(P_EMBER, this.color('#ffcf7a'), e.x, e.y, 30, 2.5, 1.2, 0.2, 1.5);
      this.particle(P_SCORCH, this.color('#ff3a2a'), e.x, e.y, 0, 0, 1.6, 1.4, 0);
      this.light(e.x, e.y, 4.5, c, 0.8, 1.4);
      this.shake(1);
      return;
    }
    const big = r > 0.16;
    this.particle(P_HOT, c, e.x, e.y, 0, 0, big ? 0.2 : 0.12, r * (big ? 3.2 : 2.4), 0);
    this.burst(P_SPARK, c, e.x, e.y, big ? 12 : 4, big ? 3 : 2.2, big ? 0.4 : 0.25, big ? 0.16 : 0.11, 4);
    if (big) {
      this.addRing(e.x, e.y, r * 3, c, 0.3, 0.8);
      this.burst(P_EMBER, c, e.x, e.y, 6, 1, 0.6, 0.12, 2);
      this.light(e.x, e.y, 1.2, c, 0.25, 0.8);
    }
  }

  spawn(e: Enemy): void {
    const c = this.color(e.def.color);
    this.addRing(e.x, e.y, 1.6, c, 0.7, 1.6);
    this.burst(P_EMBER, c, e.x, e.y, 20, 2, 0.8, 0.18, 2);
    this.light(e.x, e.y, 3, c, 0.8, 1.2);
    this.bossFlash = Math.max(this.bossFlash, 0.6);
    this.shake(0.5);
  }

  leak(e: Enemy): void {
    const c = this.color(e.def.color);
    this.leakFlash = 1;
    this.burst(P_SPARK, c, e.x, e.y, 8, 2.5, 0.35, 0.14, 3);
    this.addRing(e.x, e.y, 1, this.color('#ff4060'), 0.4, 1);
    this.shake(e.boss ? 0.8 : 0.25);
  }

  text(x: number, y: number, str: string, kind: TextKind, color?: string): void {
    if (this.low && kind === 'dmg' && rnd() < 0.5) return;
    // de-clutter crowds: stack above recent labels nearby; drop plain damage numbers when
    // three are already piled there (crits, gold and info always show)
    let ty = y - 0.2;
    let near = 0;
    for (let pass = 0; pass < 4; pass++) {
      let hit = false;
      for (let k = 0; k < MAX_TEXTS; k++) {
        if (!this.xAlive[k] || this.xMax[k] - this.xLife[k] > 0.35) continue;
        if (Math.abs(this.xx[k] - x) < 0.45 && Math.abs(this.xy[k] - ty) < 0.24) { hit = true; break; }
      }
      if (!hit) break;
      near++;
      ty -= 0.26;
    }
    if (near >= 3 && kind === 'dmg') return;
    const i = this.xCur;
    this.xCur = (i + 1) % MAX_TEXTS;
    this.xAlive[i] = 1;
    this.xx[i] = x + (rnd() - 0.5) * 0.2; this.xy[i] = ty;
    const life = kind === 'crit' ? 0.9 : kind === 'info' ? 1.3 : kind === 'gold' ? 0.9 : 0.6;
    this.xLife[i] = life; this.xMax[i] = life;
    // bare amounts get a plus sign; sentences such as "WAVE 21 CLEAR +56" are left alone
    const c0 = str.charCodeAt(0);
    this.xStr[i] = kind === 'gold' && c0 >= 48 && c0 <= 57 ? '+' + str : str;
    this.xKind[i] = kind;
    this.xColor[i] = color ?? '';
  }

  shake(amount: number): void {
    this.shakeAmt = Math.min(1, Math.max(this.shakeAmt, amount));
  }

  towerEvent(t: Tower, kind: TowerEvent): void {
    let f = this.towers.get(t.id);
    if (!f) { f = { fire: -9, place: -9, upgrade: -9, tier: -9 }; this.towers.set(t.id, f); }
    const c = this.color(t.def?.color ?? '#29E0FF');
    switch (kind) {
      case 'fire': f.fire = this.time; break;
      case 'place':
        f.place = this.time;
        this.addRing(t.x, t.y, 0.75, c, 0.4, 1);
        this.burst(P_EMBER, c, t.x, t.y, 10, 1.6, 0.45, 0.12, 4);
        this.light(t.x, t.y, 1.6, c, 0.4, 1);
        break;
      case 'upgrade':
        f.upgrade = this.time;
        this.addRing(t.x, t.y, 0.55, c, 0.3, 0.8);
        this.burst(P_SPARK, c, t.x, t.y, 6, 1.5, 0.3, 0.12, 4);
        break;
      case 'tier':
      case 'advance': // age step: same burst as the old Mk tier-up until the sprite renderer replaces fx.ts
      case 'pick':
        f.tier = this.time;
        this.particle(P_HOT, c, t.x, t.y, 0, 0, 0.35, 1.4, 0);
        this.addRing(t.x, t.y, 1.6, c, 0.7, 1.8);
        this.addRing(t.x, t.y, 1.0, this.color('#ffffff'), 0.45, 1);
        this.burst(P_SPARK, c, t.x, t.y, 22, 3, 0.6, 0.16, 3);
        this.burst(P_EMBER, this.color('#ffe7a0'), t.x, t.y, 10, 1.2, 0.9, 0.12, 2);
        this.light(t.x, t.y, 2.6, c, 0.7, 1.4);
        break;
      case 'sell': {
        const s = this.sells[this.sCur];
        this.sCur = (this.sCur + 1) % MAX_SELLS;
        s.alive = true; s.t = 0; s.x = t.x; s.y = t.y; s.type = t.type; s.tier = t.tier; s.angle = t.angle;
        this.burst(P_SPARK, c, t.x, t.y, 12, 2, 0.4, 0.12, 4);
        this.towers.delete(t.id);
        break;
      }
    }
  }

  /** The world advanced: a full-board flash for now (the sprite renderer draws the sweep from worldAgeAt). */
  worldAge(_age: AgeIx, _wave: number): void {
    this.bossFlash = Math.max(this.bossFlash, 0.6);
  }

  /** Generic ability visual until the renderer maps tier ids: a ring in the source's colour. */
  ability(_tier: string, x: number, y: number, x1: number, y1: number, r: number, src: Tower | null): void {
    const c = this.color(src?.def?.color ?? '#ffffff');
    if (x1 !== x || y1 !== y) this.beam(x, y, x1, y1, 0.12, src?.def?.color ?? '#ffffff');
    this.addRing(x, y, Math.max(0.3, r), c, 0.35, 1);
  }

  // ---------- update ----------

  update(dt: number): void {
    if (dt <= 0) return;
    this.time += dt;
    let n = 0;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (!this.pAlive[i]) continue;
      const l = this.pLife[i] - dt;
      if (l <= 0) { this.pAlive[i] = 0; continue; }
      this.pLife[i] = l;
      const k = Math.max(0, 1 - this.pDrag[i] * dt);
      this.pvx[i] *= k; this.pvy[i] *= k;
      this.px[i] += this.pvx[i] * dt; this.py[i] += this.pvy[i] * dt;
      n++;
    }
    this.pCount = n;
    for (let i = 0; i < MAX_LINES; i++) {
      if (this.tAlive[i] && (this.tLife[i] -= dt) <= 0) this.tAlive[i] = 0;
      if (this.bAlive[i] && (this.bLife[i] -= dt) <= 0) this.bAlive[i] = 0;
      if (this.lAlive[i] && (this.lLife[i] -= dt) <= 0) this.lAlive[i] = 0;
    }
    for (let i = 0; i < MAX_RINGS; i++) if (this.rAlive[i] && (this.rLife[i] -= dt) <= 0) this.rAlive[i] = 0;
    for (let i = 0; i < MAX_LIGHTS; i++) if (this.gAlive[i] && (this.gLife[i] -= dt) <= 0) this.gAlive[i] = 0;
    for (let i = 0; i < MAX_TEXTS; i++) {
      if (!this.xAlive[i]) continue;
      if ((this.xLife[i] -= dt) <= 0) { this.xAlive[i] = 0; continue; }
      this.xy[i] -= dt * (this.xKind[i] === 'crit' ? 0.5 : 0.7);
    }
    for (const s of this.sells) if (s.alive && (s.t += dt) > 0.35) s.alive = false;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    this.leakFlash = Math.max(0, this.leakFlash - dt * 1.6);
    this.bossFlash = Math.max(0, this.bossFlash - dt * 2);
  }
}

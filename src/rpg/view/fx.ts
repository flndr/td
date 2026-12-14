// Effects and particles: pooled, no allocation per frame. Everything is drawn as vectors (lines, arcs,
// gradients) or from the baked vector sprites of ./sprites.ts. Positions are in board tiles; z is height
// above the ground in tiles (drawn as screen-up).
import { put, type Spr, type Sprites } from './sprites';
import { TINTS, TINT_LIST, type Tint } from './palette';
import { drawSoftLine } from './richpics';

export interface Cam {
  S: number; ox: number; oy: number; low: boolean;
  /** Brightness budget per area: asks to add `e` (alpha x size in tiles) of additive glow at screen (X, Y);
   *  returns the share granted (0..1), so stacked glows never burn a spot of the fight to white. */
  glowCap(X: number, Y: number, e: number): number;
  /** The richer effects this frame (the effects setting "Richer", not in low quality): ./rich.ts. Absent or false:
   *  everything here draws exactly as with "Standard". */
  rich?: boolean;
}

/** An additive glow sprite through the area's brightness budget. */
export function gput(g: CanvasRenderingContext2D, c: Cam, s: Spr, X: number, Y: number, rad: number): void {
  const a = g.globalAlpha;
  const m = c.glowCap(X, Y, a * Math.min(2.5, rad / c.S));
  if (m < 0.02) return;
  g.globalAlpha = a * m;
  put(g, s, X, Y, rad);
  g.globalAlpha = a;
}

export const FX_FLASH = 1, FX_RAIL = 2, FX_BOLT = 3, FX_BLAST = 4, FX_RING = 5, FX_DISCHARGE = 6, FX_STRIKE = 7,
  FX_SCORCH = 8, FX_LEVEL = 9, FX_PLACE = 10, FX_MARK = 11, FX_LINE = 12, FX_IMPACT = 13, FX_SELL = 14, FX_BUILD = 15,
  FX_PIERCE = 16, FX_STUN = 17, FX_SPIKE = 18,
  /** Plasma's own small looks (over the units), by `n`: PL_PUFF a Storm shot's small blast, PL_SHARDS a shield broken
   *  by a plasma shot (6 shards, 8 for the Lance: `big`), PL_HIT a shot's flash. */
  FX_PLASMA = 19,
  /** Richer effects only: light thrown on the ground (by a muzzle flash, a blast), a soft halo of radius r. */
  FX_GLOW = 20;
export const PL_PUFF = 0, PL_SHARDS = 1, PL_HIT = 2;

export class FxItem {
  type = 0; t0 = 0; life = 0;
  x = 0; y = 0; z = 0; x1 = 0; y1 = 0; z1 = 0; r = 0; w = 0;
  tint: Tint = TINTS.white; tint2: Tint = TINTS.white;
  seed = 0; n = 0; big = false;
}

const TAU = Math.PI * 2;
function hash(n: number): number { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }

const MAX_FX = 700;

export class Fx {
  items: FxItem[] = [];
  private pool: FxItem[] = [];
  private seedN = 1;
  private pts = new Float32Array(2 * 80);

  constructor() { for (let i = 0; i < MAX_FX; i++) this.pool.push(new FxItem()); }

  add(type: number, now: number, life: number, x: number, y: number, z: number, tint: Tint): FxItem {
    let it = this.pool.pop();
    if (!it) { // over budget: reuse the oldest
      it = this.items.shift()!;
      this.counts[it.type]--;
    }
    it.type = type; it.t0 = now; it.life = life; it.x = it.x1 = x; it.y = it.y1 = y; it.z = it.z1 = z;
    it.r = 0; it.w = 0; it.tint = tint; it.tint2 = tint; it.seed = (this.seedN = (this.seedN * 16807) % 2147483647) % 100000; it.n = 0; it.big = false;
    this.items.push(it);
    this.counts[type]++;
    return it;
  }

  get count(): number { return this.items.length; }
  /** Live items per type, as of the last sweep (plus those added since). */
  readonly counts = new Int16Array(32);

  /** Retire finished items. */
  sweep(now: number): void {
    const a = this.items;
    let j = 0;
    for (let i = 0; i < a.length; i++) {
      const it = a[i];
      if (now - it.t0 >= it.life) { this.pool.push(it); this.counts[it.type]--; } else a[j++] = it;
    }
    a.length = j;
  }

  /** Ground layer: decals, shockwave rings on the ground, place rings. */
  drawGround(g: CanvasRenderingContext2D, c: Cam, sp: Sprites, now: number): void {
    const S = c.S;
    for (const it of this.items) {
      const age = now - it.t0;
      if (age < 0) continue;
      const a = age / it.life;
      const X = c.ox + it.x * S, Y = c.oy + it.y * S;
      if (it.type === FX_SCORCH) {
        g.globalAlpha = Math.min(1, (1 - a) * 1.6) * 0.6;
        put(g, sp.scorch, X, Y, it.r * S);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'lighter';
    for (const it of this.items) {
      const age = now - it.t0;
      if (age < 0) continue;
      const a = age / it.life;
      const X = c.ox + it.x * S, Y = c.oy + it.y * S;
      if (it.type === FX_BLAST) {
        const q = Math.min(1, age / 0.38);
        if (q < 1) {
          const rr = it.r * S * (0.25 + 1.05 * easeOut(q));
          g.globalAlpha = (1 - q) * 0.9;
          g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1.5, S * 0.06 * (1 - q) + S * 0.015);
          g.beginPath(); g.ellipse(X, Y, rr, rr, 0, 0, TAU); g.stroke();
          if (this.counts[FX_BLAST] > 8 || c.low) continue;
          g.globalAlpha = (1 - q) * 0.5;
          g.strokeStyle = it.tint.core; g.lineWidth = Math.max(1, S * 0.015);
          g.beginPath(); g.ellipse(X, Y, rr * 0.97, rr, 0, 0, TAU); g.stroke();
        }
        if (!c.low && it.r >= 0.9) { g.globalAlpha = (1 - a) * 0.2; gput(g, c, sp.halo[it.tint.g], X, Y, it.r * S * 1.1); }
      } else if (it.type === FX_RING) {
        const q = easeOut(a);
        const rr = it.r * S * (0.15 + 0.85 * q);
        g.globalAlpha = (1 - a) * 0.95;
        if (it.big) { gput(g, c, sp.halo[it.tint.g], X, Y, rr * 1.1); }
        g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1.5, S * (it.big ? 0.14 : 0.05) * (1 - a));
        g.beginPath(); g.ellipse(X, Y, rr, rr, 0, 0, TAU); g.stroke();
        if (c.low || (this.counts[FX_RING] > 8 && !c.rich)) continue;
        g.globalAlpha = (1 - a) * 0.6; g.strokeStyle = it.tint2.core; g.lineWidth = Math.max(1, S * 0.012);
        g.beginPath(); g.ellipse(X, Y, rr * 0.75, rr * 0.75, 0, 0, TAU); g.stroke();
      } else if (it.type === FX_PLACE || it.type === FX_SELL) {
        for (let k = 0; k < 3; k++) {
          const q = Math.min(1, Math.max(0, a * 1.4 - k * 0.18));
          if (q <= 0 || q >= 1) continue;
          const rr = S * (0.25 + 0.5 * easeOut(q));
          g.globalAlpha = (1 - q) * 0.8;
          g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1, S * 0.025);
          g.beginPath(); g.ellipse(X, Y, rr, rr, 0, 0, TAU); g.stroke();
        }
      } else if (it.type === FX_STRIKE) {
        const rr = it.r * S * (0.6 + 0.4 * easeOut(Math.min(1, a * 3)));
        g.globalAlpha = (1 - a) * 0.8;
        g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1.5, S * 0.03);
        g.beginPath(); g.ellipse(X, Y, rr, rr, 0, 0, TAU); g.stroke();
        gput(g, c, sp.halo[it.tint.g], X, Y, rr * 1.3);
      } else if (it.type === FX_GLOW) {
        g.globalAlpha = (1 - a) * 0.9;
        gput(g, c, sp.halo[it.tint.g], X, Y, it.r * S);
      } else if (it.type === FX_LEVEL) {
        const big = it.r > 0 ? it.r : 1;
        for (let k = 0; k < 2; k++) {
          const q = Math.min(1, Math.max(0, a * 1.4 - k * 0.22));
          if (q <= 0 || q >= 1) continue;
          const rr = S * (0.3 + 0.6 * big * easeOut(q));
          g.globalAlpha = (1 - q) * 0.95; g.strokeStyle = k ? it.tint.core : it.tint.main; g.lineWidth = Math.max(2, S * 0.05 * (1 - q));
          g.beginPath(); g.ellipse(X, Y, rr, rr, 0, 0, TAU); g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** Air layer: flashes, lines, bolts, fireballs, columns. Additive. */
  /** layer 0: under the units (blasts, discharges, columns, celebrations); 1: over them (lines, bolts, flashes). */
  drawAir(g: CanvasRenderingContext2D, c: Cam, sp: Sprites, now: number, layer: 0 | 1): void {
    const S = c.S;
    // under load the glows go first (as in low quality): many bolts or blasts at once read as one storm anyway
    const boltLow = c.low || this.counts[FX_BOLT] > 18;
    const blastLow = c.low || this.counts[FX_BLAST] > 8;
    const dischargeLow = c.low || this.counts[FX_DISCHARGE] > 4;
    // many plasma puffs at once (a row of Storms on a swarm): no halos, they read as one crackle anyway
    const plasmaLow = c.low || this.counts[FX_PLASMA] > 24;
    // richer: flashes a third larger, soft halos on lines, every blast's first white flash
    const rich = c.rich === true && !c.low;
    const base = rich ? g.getTransform() : null;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const it of this.items) {
      const under = it.type === FX_BLAST || it.type === FX_DISCHARGE || it.type === FX_STRIKE || it.type === FX_LEVEL || it.type === FX_BUILD || it.type === FX_SPIKE;
      if (under !== (layer === 0)) continue;
      const age = now - it.t0;
      if (age < 0) continue;
      const a = age / it.life;
      const X = c.ox + it.x * S, Y = c.oy + (it.y - it.z) * S;
      switch (it.type) {
        case FX_FLASH: {
          const f = 1 - a, k = rich ? 1.35 : 1;
          g.globalAlpha = f;
          gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * (1 + 0.4 * a) * k);
          g.globalAlpha = f * f;
          g.save(); g.translate(X, Y); g.rotate(it.seed);
          put(g, sp.flash6, 0, 0, it.r * S * 0.7 * (0.8 + 0.3 * a) * k);
          g.restore();
          break;
        }
        case FX_RAIL: case FX_LINE: {
          const X1 = c.ox + it.x1 * S, Y1 = c.oy + (it.y1 - it.z1) * S;
          const w = it.w * S;
          const coreA = Math.max(0, 1 - age / (it.life * (it.n === 2 ? 0.7 : 0.35)));
          if (base) {
            // richer: a soft halo of the deep colour, 9 widths across (charged to the budget at its far end)
            const ha = 0.4 * (1 - a), hw = w * 9 * (1 - 0.4 * a);
            const m = c.glowCap(X1, Y1, ha * Math.min(2.5, hw / S));
            g.globalAlpha = ha * Math.max(0.35, m);
            drawSoftLine(g, base, it.tint, X, Y, X1, Y1, hw);
          }
          // glow
          if (!c.low) {
            g.globalAlpha = 0.45 * (1 - a);
            g.strokeStyle = it.tint.deep; g.lineWidth = w * 4.5 * (1 - 0.4 * a);
            g.beginPath(); g.moveTo(X, Y); g.lineTo(X1, Y1); g.stroke();
          }
          g.globalAlpha = 0.9 * (1 - a);
          g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1, w * 1.6 * (1 - 0.5 * a));
          g.beginPath(); g.moveTo(X, Y); g.lineTo(X1, Y1); g.stroke();
          if (coreA > 0) {
            g.globalAlpha = coreA;
            g.strokeStyle = it.tint.core; g.lineWidth = Math.max(1, w * 0.7);
            g.beginPath(); g.moveTo(X, Y); g.lineTo(X1, Y1); g.stroke();
          }
          if (it.n === 1) {
            // Mass Driver: shock rings blown out along the slug's path
            const dx = X1 - X, dy = Y1 - Y, L = Math.hypot(dx, dy);
            const m = Math.min(14, Math.floor(L / (S * 0.8)));
            g.globalAlpha = 0.8 * (1 - a); g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1.5, S * 0.03 * (1 - a));
            for (let k = 1; k <= m; k++) {
              const q = k / (m + 1), rr = S * (0.1 + 0.42 * easeOut(Math.min(1, a * 1.6))) * (1 - q * 0.3);
              g.beginPath(); g.ellipse(X + dx * q, Y + dy * q, rr, rr * 0.75, 0, 0, TAU); g.stroke();
            }
            gput(g, c, sp.glow[it.tint.g], X1, Y1, S * 0.7 * (1 - a));
          }
          if (it.type === FX_RAIL) {
            // an ion helix wound round the line, lingering after the core has gone
            const dx = X1 - X, dy = Y1 - Y, L = Math.hypot(dx, dy);
            if (L > 2 && !c.low) {
              const nx = -dy / L, ny = dx / L;
              const amp = S * 0.07 * (1 + a * 0.8), per = S * 0.32;
              const n = Math.min(78, Math.ceil(L / (S * 0.06)));
              g.globalAlpha = 0.75 * (1 - a) * (1 - a);
              g.strokeStyle = it.tint2.main; g.lineWidth = Math.max(1, S * 0.014);
              g.beginPath();
              for (let i = 0; i <= n; i++) {
                const t = i / n, s = t * L;
                const o = Math.sin((s / per) * TAU + it.seed) * amp * Math.min(1, t * 6);
                const px = X + dx * t + nx * o, py = Y + dy * t + ny * o;
                if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
              }
              g.stroke();
            }
            g.globalAlpha = coreA;
            gput(g, c, sp.glow[it.tint.g], X, Y, S * 0.45);
            gput(g, c, sp.glow[it.tint.g], X1, Y1, S * 0.3);
          }
          break;
        }
        case FX_BOLT: {
          const X1 = c.ox + it.x1 * S, Y1 = c.oy + (it.y1 - it.z1) * S;
          const step = Math.floor(age / 0.045);
          const n = this.jag(X, Y, X1, Y1, it.seed + step * 131, S * (it.big ? 0.16 : 0.11), S * 0.16);
          const f = 1 - a;
          const w = it.w * S;
          if (!boltLow) this.strokePts(g, n, it.tint.deep, w * 5, 0.35 * f);
          this.strokePts(g, n, it.tint.main, w * 2, 0.95 * f);
          this.strokePts(g, n, it.tint.core, Math.max(1, w * 0.8), f);
          // a fork or two
          if (!boltLow) {
            for (let k = 0; k < (it.big ? 2 : 1) + it.n * 2; k++) {
              const i0 = 2 + Math.floor(hash(it.seed + k * 7 + step) * Math.max(1, n - 4));
              const px = this.pts[i0 * 2], py = this.pts[i0 * 2 + 1];
              const ang = Math.atan2(Y1 - Y, X1 - X) + (hash(it.seed + k * 3 + step * 5) - 0.5) * 2.2;
              const len = S * (0.2 + 0.25 * hash(it.seed + k + step));
              const m = this.jag(px, py, px + Math.cos(ang) * len, py + Math.sin(ang) * len, it.seed + k * 977 + step * 31, S * 0.06, S * 0.08);
              this.strokePts(g, m, it.tint.main, w * 1.1, 0.7 * f);
              this.strokePts(g, m, it.tint.core, Math.max(1, w * 0.45), 0.8 * f);
            }
          }
          if (!c.low) {
            g.globalAlpha = boltLow ? f * 0.5 : f;
            gput(g, c, sp.glow[it.tint.g], X1, Y1, S * (it.big ? 0.5 : boltLow ? 0.22 : 0.32));
          }
          break;
        }
        case FX_BLAST: {
          const R = it.r * S;
          if (age < 0.09 && (!blastLow || rich) && it.r >= (rich ? 0.3 : 0.7)) { g.globalAlpha = 1 - age / 0.09; gput(g, c, sp.glow[TINTS.white.g], X, Y - R * 0.15, R * 1.1); }
          const q = Math.min(1, age / (it.life * 0.85));
          g.globalAlpha = Math.pow(1 - q, 1.4);
          gput(g, c, sp.fire[it.tint.g], X, Y - R * 0.2 * q, R * (0.45 + 0.55 * easeOut(q)) * (c.low ? 0.7 : 1));
          if (it.tint2 !== it.tint) { g.globalAlpha = Math.pow(1 - q, 2) * 0.8; gput(g, c, sp.halo[it.tint2.g], X, Y, R * 1.2); }
          break;
        }
        case FX_DISCHARGE: {
          const f = 1 - a;
          const step = Math.floor(age / 0.04);
          const rays = dischargeLow ? 3 : 6;
          for (let k = 0; k < rays; k++) {
            const ang = (k / rays) * TAU + hash(it.seed + k) * 0.8;
            const len = it.r * S * (0.55 + 0.45 * hash(it.seed + k * 13 + step));
            const n = this.jag(X, Y, X + Math.cos(ang) * len, Y + Math.sin(ang) * len * 0.85, it.seed + k * 71 + step * 17, S * 0.07, S * 0.08);
            if (!dischargeLow) this.strokePts(g, n, it.tint.deep, S * 0.08, 0.3 * f);
            this.strokePts(g, n, it.tint.main, S * 0.03, 0.9 * f);
            this.strokePts(g, n, it.tint.core, Math.max(1, S * 0.012), f);
          }
          g.globalAlpha = f * 0.85; gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * 0.5 * (1 + a * 0.3));
          break;
        }
        case FX_STRIKE: {
          const f = a < 0.12 ? a / 0.12 : 1 - (a - 0.12) / 0.88;
          const w = it.r * S * (1 - a * 0.5);
          const top = Math.max(0, Y - S * 7);
          g.globalAlpha = f;
          g.drawImage(sp.column[it.tint.g], 0, 0, 128, 96, X - w * 1.8, top, w * 3.6, Y - top);
          gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * 1.6);
          break;
        }
        case FX_LEVEL: {
          // a short flash and a burst of light up through the tower (under the units: it never hides an enemy)
          const f = a < 0.12 ? a / 0.12 : 1 - (a - 0.12) / 0.88;
          const big = it.r > 0 ? it.r : 1;
          const h = S * 1.5 * big, w = S * 0.28 * big * (1 - a * 0.4);
          const yb = c.oy + it.y * S;
          g.globalAlpha = f * 0.9;
          g.drawImage(sp.column[it.tint.g], 0, 0, 128, 96, X - w, yb - h, w * 2, h);
          gput(g, c, sp.glow[it.tint.g], X, yb - S * 0.3, S * 0.75 * big * f);
          break;
        }
        case FX_BUILD: {
          const f = 1 - a;
          const yb = c.oy + it.y * S;
          for (let k = 0; k < 3; k++) {
            const q = (a * 1.5 + k / 3) % 1;
            g.globalAlpha = f * (1 - q) * 0.9; g.strokeStyle = k === 1 ? it.tint2.main : it.tint.main; g.lineWidth = Math.max(1, S * 0.02);
            const rr = S * 0.42;
            g.beginPath(); g.ellipse(X, yb - q * S * 0.8, rr, rr * 0.55, 0, 0, TAU); g.stroke();
          }
          break;
        }
        case FX_MARK: {
          const q = easeOut(Math.min(1, a * 2.2));
          const rr = S * (0.55 - 0.3 * q);
          g.globalAlpha = (1 - a);
          g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1.5, S * 0.03);
          g.save(); g.translate(X, Y); g.rotate(q * 0.8);
          for (let k = 0; k < 4; k++) {
            g.beginPath(); g.arc(0, 0, rr, k * TAU / 4 + 0.25, k * TAU / 4 + TAU / 4 - 0.25); g.stroke();
          }
          g.restore();
          break;
        }
        case FX_IMPACT: {
          g.globalAlpha = 1 - a;
          gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * (0.7 + 0.5 * a));
          if (it.big) {
            g.save(); g.translate(X, Y); g.rotate(it.seed * 0.01);
            g.globalAlpha = (1 - a) * (1 - a);
            put(g, sp.flare, 0, 0, S * 0.55 * (0.9 + a * 0.4));
            g.restore();
          }
          break;
        }
        case FX_PLASMA: {
          const f = 1 - a;
          if (it.n === PL_PUFF) {
            // a small rose puff that flashes and is gone (0.12 s): a hot centre and a soft halo
            g.globalAlpha = f;
            gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * (0.75 + 0.45 * a));
            if (!plasmaLow) { g.globalAlpha = f * 0.55; gput(g, c, sp.halo[it.tint.g], X, Y, it.r * S * 1.25); }
          } else if (it.n === PL_HIT) {
            g.globalAlpha = f;
            gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * (1 + 0.3 * a));
            if (it.big) {
              // the Lance: a thin ring widening to 1 tile across
              const rr = S * 0.5 * easeOut(a);
              g.globalAlpha = f * 0.9; g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1.5, S * 0.035 * f + 1);
              g.beginPath(); g.ellipse(X, Y, rr, rr * 0.8, 0, 0, TAU); g.stroke();
            }
          } else if (it.n === PL_SHARDS) {
            // the shield's ring cracks and falls apart: shards thrown 0.4 tile out from the ring, turning as they fade
            const n = it.big ? 8 : 6, rx = it.r * S, ry = it.w * S, d0 = S * 0.4 * easeOut(a) * (it.big ? 1 : 0.75);
            const s0 = S * (it.big ? 0.075 : 0.06);
            if (a < 0.35) {
              const q = a / 0.35;
              g.globalAlpha = (1 - q) * 0.9; g.strokeStyle = it.tint.core; g.lineWidth = Math.max(1.5, S * 0.03 * (1 - q) + 1);
              g.beginPath(); g.ellipse(X, Y, rx * (1 + q * 0.35), ry * (1 + q * 0.2), 0, 0, TAU); g.stroke();
            }
            g.globalAlpha = f; g.fillStyle = a < 0.3 ? it.tint.core : it.tint.main;
            g.beginPath();
            for (let k = 0; k < n; k++) {
              const an = (k / n) * TAU + hash(it.seed + k) * 0.5;
              const cx = X + Math.cos(an) * (rx + d0), cy = Y + Math.sin(an) * (ry + d0 * 0.8);
              const rot = an + a * 3, cr = Math.cos(rot), sr = Math.sin(rot);
              // a sliver: three points turned by rot
              g.moveTo(cx - s0 * cr + s0 * 0.4 * sr, cy - s0 * sr - s0 * 0.4 * cr);
              g.lineTo(cx + s0 * cr, cy + s0 * sr);
              g.lineTo(cx - s0 * 0.6 * cr - s0 * 0.5 * sr, cy - s0 * 0.6 * sr + s0 * 0.5 * cr);
              g.closePath();
            }
            g.fill();
            if (!plasmaLow) {
              g.globalAlpha = f * 0.6;
              for (let k = 0; k < n; k += 2) {
                const an = (k / n) * TAU + hash(it.seed + k) * 0.5;
                gput(g, c, sp.glow[it.tint.g], X + Math.cos(an) * (rx + d0), Y + Math.sin(an) * (ry + d0 * 0.8), S * 0.07);
              }
            }
          }
          break;
        }
        case FX_STUN: {
          g.globalAlpha = 1 - a;
          g.strokeStyle = '#FFE14A'; g.lineWidth = Math.max(1, S * 0.02);
          const rr = S * (0.15 + 0.3 * easeOut(a));
          g.beginPath(); g.ellipse(X, Y, rr, rr * 0.45, 0, 0, TAU); g.stroke();
          break;
        }
        case FX_SPIKE: { // a short vertical spike of light (hybrid / secondary procs without a better look)
          const f = 1 - a, h = it.r * S * 1.6;
          g.globalAlpha = f * 0.9; g.strokeStyle = it.tint.main; g.lineWidth = Math.max(1, S * 0.05 * f);
          g.beginPath(); g.moveTo(X, Y + S * 0.1); g.lineTo(X, Y - h); g.stroke();
          g.globalAlpha = f; g.strokeStyle = it.tint.core; g.lineWidth = Math.max(1, S * 0.018);
          g.beginPath(); g.moveTo(X, Y + S * 0.1); g.lineTo(X, Y - h); g.stroke();
          gput(g, c, sp.glow[it.tint.g], X, Y, it.r * S * (0.6 + 0.4 * a));
          if (it.tint2 !== it.tint) { g.globalAlpha = f * 0.7; gput(g, c, sp.halo[it.tint2.g], X, Y, it.r * S); }
          break;
        }
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** Jagged points from (x0, y0) to (x1, y1) into this.pts; returns the point count. */
  jag(x0: number, y0: number, x1: number, y1: number, seed: number, amp: number, seg: number): number {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
    const n = Math.max(2, Math.min(39, Math.ceil(L / seg)));
    const nx = L > 0 ? -dy / L : 0, ny = L > 0 ? dx / L : 0;
    const p = this.pts;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const env = Math.sin(t * Math.PI);
      const o = i === 0 || i === n ? 0 : (hash(seed + i * 17.3) - 0.5) * 2 * amp * (0.35 + 0.65 * env);
      p[i * 2] = x0 + dx * t + nx * o;
      p[i * 2 + 1] = y0 + dy * t + ny * o;
    }
    return n + 1;
  }

  strokePts(g: CanvasRenderingContext2D, n: number, col: string, w: number, alpha: number): void {
    const p = this.pts;
    g.globalAlpha = alpha; g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (let i = 1; i < n; i++) g.lineTo(p[i * 2], p[i * 2 + 1]);
    g.stroke();
  }
}

/** Particles in struct-of-arrays. Kinds: */
export const P_SPARK = 0, P_EMBER = 1, P_SMOKE = 2, P_DEBRIS = 3, P_DUST = 4, P_SMOKE_DARK = 5, P_COIN = 6;

export class Particles {
  readonly max: number;
  n = 0;
  x: Float32Array; y: Float32Array; z: Float32Array;
  vx: Float32Array; vy: Float32Array; vz: Float32Array;
  age: Float32Array; life: Float32Array; size: Float32Array;
  kind: Uint8Array; tint: Uint8Array;
  cap = 1;
  /** Smoke and dust puffs alive (they are the costliest to fill). */
  smokes = 0;

  constructor(max: number) {
    this.max = max;
    this.x = new Float32Array(max); this.y = new Float32Array(max); this.z = new Float32Array(max);
    this.vx = new Float32Array(max); this.vy = new Float32Array(max); this.vz = new Float32Array(max);
    this.age = new Float32Array(max); this.life = new Float32Array(max); this.size = new Float32Array(max);
    this.kind = new Uint8Array(max); this.tint = new Uint8Array(max);
  }

  emit(kind: number, tint: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number): void {
    if (this.n >= this.max * this.cap) return;
    const i = this.n++;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = life; this.size[i] = size; this.kind[i] = kind; this.tint[i] = tint;
  }

  /** A burst of sparks: count, speed (tiles/s) around a direction (ang, spread) or all around (spread >= PI). */
  burst(count: number, tint: number, x: number, y: number, z: number, speed: number, ang: number, spread: number, rnd: () => number, kind = P_SPARK, life = 0.3, size = 1): void {
    for (let k = 0; k < count; k++) {
      const a = ang + (rnd() - 0.5) * 2 * spread;
      const v = speed * (0.4 + 0.6 * rnd());
      this.emit(kind, tint, x, y, z, Math.cos(a) * v, Math.sin(a) * v * 0.85, (rnd() * 0.8 + 0.2) * speed * 0.7, life * (0.6 + 0.6 * rnd()), size * (0.7 + 0.6 * rnd()));
    }
  }

  update(dt: number): void {
    let j = 0, sm = 0;
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const age = this.age[i] + dt;
      if (age >= this.life[i]) continue;
      const k = this.kind[i];
      if (k === P_SMOKE || k === P_SMOKE_DARK || k === P_DUST) sm++;
      let vx = this.vx[i], vy = this.vy[i], vz = this.vz[i];
      let z = this.z[i] + vz * dt;
      if (k === P_SPARK || k === P_DEBRIS || k === P_COIN) {
        vz -= (k === P_SPARK ? 4 : 9) * dt;
        if (z < 0) { z = 0; vz = -vz * 0.35; vx *= 0.6; vy *= 0.6; }
        const d = k === P_SPARK ? 1 - 2.5 * dt : 1 - 1.2 * dt;
        vx *= d; vy *= d;
      } else if (k === P_SMOKE || k === P_SMOKE_DARK || k === P_DUST) {
        const d = 1 - 2.2 * dt; vx *= d; vy *= d; vz *= d;
      } else { const d = 1 - 1.5 * dt; vx *= d; vy *= d; }
      this.x[j] = this.x[i] + vx * dt; this.y[j] = this.y[i] + vy * dt; this.z[j] = z;
      this.vx[j] = vx; this.vy[j] = vy; this.vz[j] = vz;
      this.age[j] = age; this.life[j] = this.life[i]; this.size[j] = this.size[i]; this.kind[j] = k; this.tint[j] = this.tint[i];
      j++;
    }
    this.n = j;
    this.smokes = sm;
  }

  /** Smoke and dust (normal blending): before the additive pass. */
  drawSmoke(g: CanvasRenderingContext2D, c: Cam, sp: Sprites): void {
    const S = c.S;
    for (let i = 0; i < this.n; i++) {
      const k = this.kind[i];
      if (k !== P_SMOKE && k !== P_SMOKE_DARK && k !== P_DUST && k !== P_DEBRIS && k !== P_COIN) continue;
      const q = this.age[i] / this.life[i];
      const X = c.ox + this.x[i] * S, Y = c.oy + (this.y[i] - this.z[i]) * S;
      if (k === P_DEBRIS) {
        g.globalAlpha = 1 - q * q;
        g.fillStyle = '#2A2320';
        const s = Math.max(1.5, this.size[i] * S * 0.035);
        g.fillRect(X - s / 2, Y - s / 2, s, s);
        continue;
      }
      if (k === P_COIN) {
        g.globalAlpha = q < 0.8 ? 1 : (1 - q) * 5;
        put(g, sp.coin, X, Y, sp.coin.r * (0.7 + 0.3 * Math.abs(Math.cos(this.age[i] * 14))));
        continue;
      }
      g.globalAlpha = (1 - q) * (k === P_DUST ? 0.8 : 0.75) * Math.min(1, q * 6 + 0.3);
      const s = k === P_DUST ? sp.dust : k === P_SMOKE ? sp.smoke : sp.smokeDark;
      put(g, s, X, Y, this.size[i] * S * (0.25 + 0.4 * q));
    }
    g.globalAlpha = 1;
  }

  /** Sparks and embers, additive, one path per colour. */
  drawGlow(g: CanvasRenderingContext2D, c: Cam, sp: Sprites): void {
    const S = c.S;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    const used = this.usedTints();
    for (let t = 0; t < TINT_LIST.length; t++) {
      if (!(used & (1 << t))) continue;
      const tint = TINT_LIST[t];
      // streaks
      g.globalAlpha = 1; g.strokeStyle = tint.core; g.lineWidth = Math.max(1, S * 0.016);
      g.beginPath();
      let any = false;
      for (let i = 0; i < this.n; i++) {
        if (this.kind[i] !== P_SPARK || this.tint[i] !== t) continue;
        const q = this.age[i] / this.life[i];
        const X = c.ox + this.x[i] * S, Y = c.oy + (this.y[i] - this.z[i]) * S;
        const L = 0.035 * (1 - q) * this.size[i];
        g.moveTo(X, Y); g.lineTo(X - this.vx[i] * L * S, Y - (this.vy[i] - this.vz[i]) * L * S);
        any = true;
      }
      if (any) {
        g.stroke();
        if (!c.low) { g.globalAlpha = 0.35; g.strokeStyle = tint.main; g.lineWidth = Math.max(2, S * 0.05); g.stroke(); }
        // richer: a soft glow round every spark (the same path once more, wide and faint: one call per colour)
        if (c.rich && !c.low) { g.globalAlpha = 0.12; g.lineWidth = Math.max(4, S * 0.11); g.stroke(); }
      }
      // embers
      for (let i = 0; i < this.n; i++) {
        if (this.kind[i] !== P_EMBER || this.tint[i] !== t) continue;
        const q = this.age[i] / this.life[i];
        g.globalAlpha = (1 - q);
        const X = c.ox + this.x[i] * S, Y = c.oy + (this.y[i] - this.z[i]) * S;
        gput(g, c, sp.glow[t], X, Y, this.size[i] * S * 0.12);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  private usedTints(): number {
    let m = 0;
    for (let i = 0; i < this.n; i++) if (this.kind[i] === P_SPARK || this.kind[i] === P_EMBER) m |= 1 << this.tint[i];
    return m;
  }
}

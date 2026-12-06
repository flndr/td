// Procedural sprite generation. Everything here runs once per (size, variant) and is cached;
// the renderer only ever drawImage()s the results. Glows are baked in with shadowBlur and
// gradients at bake time, which is fine because it never happens per frame.
import type { TowerId, EnemyId } from './types';

export const TAU = Math.PI * 2;

// Kept in sync with config.ts; sprites are keyed by type so they do not depend on runtime defs.
export const TOWER_COLOR: Record<TowerId, string> = {
  shooter: '#29E0FF', bombard: '#5B8CFF', snare: '#A8E6FF', storm: '#B38CFF',
  marksman: '#3DFFC8', plague: '#9BFF3D', rally: '#E8F0FF', treasury: '#FFD23F',
};
export const ENEMY_COLOR: Record<EnemyId, string> = {
  mite: '#FF7A1A', runner: '#FFC233', swarmling: '#FF9A5C', brute: '#FF4D4D',
  shield: '#FF8A3D', splitter: '#FF5E9E', healer: '#FFE08A', boss: '#FF2E63',
};
export const ENEMY_R: Record<EnemyId, number> = {
  mite: 0.13, runner: 0.12, swarmling: 0.085, brute: 0.24, shield: 0.18, splitter: 0.22, healer: 0.17, boss: 0.42,
};

// ---------- colour helpers ----------

const rgbCache = new Map<string, [number, number, number]>();
export function rgb(hex: string): [number, number, number] {
  let v = rgbCache.get(hex);
  if (v) return v;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h.slice(0, 6), 16);
  v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  if (!Number.isFinite(n)) v = [255, 255, 255];
  rgbCache.set(hex, v);
  return v;
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
export function mix(a: string, b: string, t: number): string {
  const A = rgb(a), B = rgb(b);
  const f = (i: number) => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0');
  return '#' + f(0) + f(1) + f(2);
}

// Canvas recycling. Released canvases are shrunk to 0x0 at once (which frees the backing store
// promptly in WebKit) and kept for reuse, so a resize re-bakes into the same canvas objects
// instead of allocating a fresh set.
const spare: HTMLCanvasElement[] = [];
const MAX_SPARE = 160;

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = spare.pop() ?? document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function releaseCanvas(c: HTMLCanvasElement | null | undefined): void {
  if (!c) return;
  c.width = 0;
  c.height = 0;
  if (spare.length < MAX_SPARE && spare.indexOf(c) < 0) spare.push(c);
}

export function releaseSprite(s: Sprite | null | undefined): void {
  if (s) releaseCanvas(s.c);
}

export function releaseEnemySprites(e: EnemySprites | undefined): void {
  if (!e) return;
  // halo/body/... are all per-type bakes (never shared), so all of them can go
  for (const s of [e.halo, e.body, e.white, e.ice, e.shell, e.shieldS, e.poison, e.extra, e.combo]) releaseSprite(s);
}

export function mulberry32(a: number): () => number {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A sprite is a square canvas centred on its origin; h is its half extent in tiles.
export interface Sprite { c: HTMLCanvasElement; h: number }

type G = CanvasRenderingContext2D;

// Bakes a sprite `size` tiles across at S device px per tile. The draw callback works in tiles,
// origin at the centre. `px` is device px per tile (for shadowBlur, which ignores transforms).
export function bake(size: number, S: number, draw: (g: G, px: number) => void): Sprite {
  const n = Math.max(2, Math.ceil(size * S));
  const c = makeCanvas(n, n);
  const g = c.getContext('2d')!;
  const k = n / size;
  g.setTransform(k, 0, 0, k, n / 2, n / 2);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g, k);
  return { c, h: size / 2 };
}

// ---------- generic glows (scale-independent, fixed pixel size) ----------

const glowCache = new Map<string, Sprite>();
// kind: 'soft' halo, 'hot' white-centred spark, 'pool' wide light pool, 'ring' glowing ring.
export function glow(color: string, kind: 'soft' | 'hot' | 'pool' | 'ring' = 'soft'): Sprite {
  const key = kind + color;
  let s = glowCache.get(key);
  if (s) return s;
  const px = kind === 'pool' ? 128 : kind === 'ring' ? 128 : 48;
  const c = makeCanvas(px, px);
  const g = c.getContext('2d')!;
  const r = px / 2;
  if (kind === 'ring') {
    // glowing ring of radius 1 (sprite half extent h > 1 leaves room for the glow)
    const rr = r - 12;
    g.translate(r, r);
    g.shadowColor = color;
    g.shadowBlur = 10;
    g.strokeStyle = rgba(color, 0.9);
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.stroke();
    s = { c, h: r / rr };
  } else {
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    if (kind === 'hot') {
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.18, rgba(mix(color, '#ffffff', 0.5), 0.95));
      gr.addColorStop(0.42, rgba(color, 0.4));
      gr.addColorStop(1, rgba(color, 0));
    } else if (kind === 'pool') {
      gr.addColorStop(0, rgba(color, 0.55));
      gr.addColorStop(0.25, rgba(color, 0.32));
      gr.addColorStop(0.55, rgba(color, 0.11));
      gr.addColorStop(1, rgba(color, 0));
    } else {
      gr.addColorStop(0, rgba(color, 0.9));
      gr.addColorStop(0.3, rgba(color, 0.45));
      gr.addColorStop(0.65, rgba(color, 0.12));
      gr.addColorStop(1, rgba(color, 0));
    }
    g.fillStyle = gr;
    g.fillRect(0, 0, px, px);
    s = { c, h: 1 };
  }
  glowCache.set(key, s);
  return s;
}

// Elongated streak used for sparks and tracers: drawn along +x, unit length 1, centred.
const streakCache = new Map<string, HTMLCanvasElement>();
export function streak(color: string): HTMLCanvasElement {
  let c = streakCache.get(color);
  if (c) return c;
  c = makeCanvas(64, 16);
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 64, 0);
  gr.addColorStop(0, rgba(color, 0));
  gr.addColorStop(0.6, rgba(color, 0.7));
  gr.addColorStop(0.9, 'rgba(255,255,255,1)');
  gr.addColorStop(1, rgba(color, 0));
  g.fillStyle = gr;
  g.beginPath();
  g.ellipse(32, 8, 32, 3.2, 0, 0, TAU);
  g.fill();
  g.globalCompositeOperation = 'lighter';
  const g2 = g.createRadialGradient(56, 8, 0, 56, 8, 8);
  g2.addColorStop(0, rgba(color, 0.5));
  g2.addColorStop(1, rgba(color, 0));
  g.fillStyle = g2;
  g.fillRect(40, 0, 24, 16);
  streakCache.set(color, c);
  return c;
}

// ---------- shape helpers ----------

function poly(g: G, n: number, r: number, rot = 0) {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i * TAU) / n;
    if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}
function polar(g: G, f: (a: number) => number, steps = 72, rot = 0) {
  g.beginPath();
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * TAU;
    const r = f(a);
    const x = Math.cos(a + rot) * r, y = Math.sin(a + rot) * r;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
  g.closePath();
}
function rrect(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function circle(g: G, x: number, y: number, r: number) {
  g.beginPath(); g.arc(x, y, r, 0, TAU);
}

// Radial glowing dot (white-hot centre).
function core(g: G, x: number, y: number, r: number, col: string, white = 1) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(255,255,255,${white})`);
  gr.addColorStop(0.35, mix(col, '#ffffff', 0.55));
  gr.addColorStop(0.7, rgba(col, 0.85));
  gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr;
  circle(g, x, y, r);
  g.fill();
}

// Dark armoured body with volume: drop shadow, lit-from-top-left gradient, inner bevel and a
// glowing coloured edge. `shape` must build a single closed path.
function armour(g: G, px: number, shape: (g: G) => void, col: string, o: { edge?: number; glow?: number; tint?: number; light?: string; dark?: string; ext?: number } = {}) {
  const ext = o.ext ?? 0.42;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.85)';
  g.shadowBlur = 0.09 * px;
  g.shadowOffsetX = 0.035 * px;
  g.shadowOffsetY = 0.06 * px;
  shape(g);
  g.fillStyle = '#05060c';
  g.fill();
  g.restore();

  const gr = g.createLinearGradient(-ext, -ext, ext, ext);
  gr.addColorStop(0, o.light ?? '#3a4670');
  gr.addColorStop(0.45, '#161c36');
  gr.addColorStop(1, o.dark ?? '#06070e');
  shape(g);
  g.fillStyle = gr;
  g.fill();

  g.save();
  shape(g);
  g.clip();
  g.globalAlpha = o.tint ?? 0.1;
  g.fillStyle = col;
  g.fillRect(-1, -1, 2, 2);
  g.globalAlpha = 1;
  g.lineWidth = 0.05;
  g.translate(0.022, 0.022);
  shape(g);
  g.strokeStyle = 'rgba(220,235,255,0.22)';
  g.stroke();
  g.translate(-0.044, -0.044);
  shape(g);
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.stroke();
  g.restore();

  g.save();
  g.shadowColor = col;
  g.shadowBlur = (o.glow ?? 0.1) * px;
  shape(g);
  g.strokeStyle = col;
  g.lineWidth = o.edge ?? 0.032;
  g.stroke();
  g.shadowBlur = 0;
  g.lineWidth = (o.edge ?? 0.032) * 0.35;
  g.strokeStyle = rgba(mix(col, '#ffffff', 0.6), 0.8);
  shape(g);
  g.stroke();
  g.restore();
}

function glowStroke(g: G, px: number, col: string, w: number, blur = 0.08) {
  g.save();
  g.shadowColor = col;
  g.shadowBlur = blur * px;
  g.strokeStyle = col;
  g.lineWidth = w;
  g.stroke();
  g.restore();
}

function rivet(g: G, x: number, y: number, r = 0.022) {
  const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
  gr.addColorStop(0, '#a8b4d8');
  gr.addColorStop(1, '#1b2038');
  g.fillStyle = gr;
  circle(g, x, y, r);
  g.fill();
}

// Tier decorations common to every base: pips at the bottom, extra rings for higher tiers.
function tierTrim(g: G, px: number, col: string, tier: number) {
  if (tier >= 1) {
    g.save();
    g.setLineDash([0.05, 0.045]);
    circle(g, 0, 0, 0.47);
    g.globalAlpha = 0.55;
    glowStroke(g, px, col, 0.014, 0.05);
    g.restore();
  }
  if (tier >= 3) {
    g.save();
    for (let i = 0; i < 4; i++) {
      const a = (i * TAU) / 4 + Math.PI / 4;
      g.beginPath();
      g.arc(0, 0, 0.475, a - 0.32, a + 0.32);
      glowStroke(g, px, col, 0.026, 0.08);
    }
    g.restore();
  }
  if (tier >= 4) {
    g.save();
    circle(g, 0, 0, 0.5);
    g.globalAlpha = 0.5;
    glowStroke(g, px, mix(col, '#ffffff', 0.4), 0.012, 0.12);
    g.restore();
  }
  if (tier >= 5) {
    const gold = '#FFE7A0';
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8;
      g.save();
      g.rotate(a);
      g.beginPath();
      g.moveTo(0.5, 0); g.lineTo(0.44, -0.03); g.lineTo(0.44, 0.03); g.closePath();
      g.fillStyle = gold;
      g.shadowColor = gold; g.shadowBlur = 0.06 * px;
      g.fill();
      g.restore();
    }
  }
  // tier pips
  const n = tier + 1;
  const sp = 0.075;
  const x0 = -((n - 1) * sp) / 2;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * sp;
    g.save();
    g.fillStyle = '#05060c';
    circle(g, x, 0.43, 0.03);
    g.fill();
    g.shadowColor = col; g.shadowBlur = 0.05 * px;
    g.fillStyle = tier >= 4 ? mix(col, '#FFE7A0', 0.6) : mix(col, '#ffffff', 0.35);
    circle(g, x, 0.43, 0.018);
    g.fill();
    g.restore();
  }
}

// ---------- towers ----------

export const PYLONS: [number, number][] = [[0.29, 0.29], [-0.29, 0.29], [-0.29, -0.29], [0.29, -0.29]];

function baseShape(type: TowerId): (g: G) => void {
  switch (type) {
    case 'shooter': return (g) => circle(g, 0, 0, 0.37);
    case 'bombard': return (g) => poly(g, 8, 0.43, Math.PI / 8);
    case 'snare': return (g) => poly(g, 6, 0.42, 0);
    case 'storm': return (g) => circle(g, 0, 0, 0.33);
    case 'marksman': return (g) => {
      g.beginPath();
      g.moveTo(0, -0.46); g.lineTo(0.33, -0.08); g.lineTo(0, 0.4); g.lineTo(-0.33, -0.08); g.closePath();
    };
    case 'plague': return (g) => polar(g, (a) => 0.33 + 0.085 * Math.cos(3 * a), 90, -Math.PI / 2);
    case 'rally': return (g) => {
      g.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * TAU) / 4 - Math.PI / 2;
        const b = a + Math.PI / 4;
        const ox = Math.cos(a) * 0.47, oy = Math.sin(a) * 0.47;
        if (i === 0) g.moveTo(ox, oy); else g.lineTo(ox, oy);
        g.quadraticCurveTo(Math.cos(b) * 0.12, Math.sin(b) * 0.12, Math.cos(a + Math.PI / 2) * 0.47, Math.sin(a + Math.PI / 2) * 0.47);
      }
      g.closePath();
    };
    case 'treasury': return (g) => {
      const s = 0.39, k = 0.1;
      g.beginPath();
      g.moveTo(-s + k, -s); g.lineTo(s - k, -s); g.lineTo(s, -s + k); g.lineTo(s, s - k);
      g.lineTo(s - k, s); g.lineTo(-s + k, s); g.lineTo(-s, s - k); g.lineTo(-s, -s + k); g.closePath();
    };
  }
}

export function towerBase(type: TowerId, tier: number, S: number): Sprite {
  const col = TOWER_COLOR[type];
  const shape = baseShape(type);
  return bake(1.12, S, (g, px) => {
    // contact shadow / soft floor glow in tower colour
    const fl = g.createRadialGradient(0, 0, 0.2, 0, 0, 0.55);
    fl.addColorStop(0, rgba(col, 0.18));
    fl.addColorStop(1, rgba(col, 0));
    g.fillStyle = fl;
    g.fillRect(-0.56, -0.56, 1.12, 1.12);

    if (type === 'storm') {
      // pylons sit under the ring
      for (const [x, y] of PYLONS) {
        g.save();
        g.translate(x, y);
        g.rotate(Math.atan2(y, x));
        armour(g, px, (h) => rrect(h, -0.08, -0.06, 0.18, 0.12, 0.03), col, { edge: 0.022, ext: 0.1 });
        g.restore();
      }
    }
    const ecol = mix(col, '#ffffff', Math.min(0.45, tier * 0.07));
    armour(g, px, shape, ecol, { edge: (type === 'bombard' ? 0.04 : 0.032) + tier * 0.004, glow: 0.1 + tier * 0.025, tint: 0.1 + tier * 0.025 });

    g.save();
    shape(g);
    g.clip();
    switch (type) {
      case 'shooter': {
        circle(g, 0, 0, 0.27);
        g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 0.03; g.stroke();
        circle(g, 0, 0, 0.29);
        g.strokeStyle = 'rgba(160,200,255,0.12)'; g.lineWidth = 0.012; g.stroke();
        for (let i = 0; i < 12; i++) {
          const a = (i * TAU) / 12;
          g.beginPath();
          g.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3);
          g.lineTo(Math.cos(a) * 0.35, Math.sin(a) * 0.35);
          g.strokeStyle = i % 3 === 0 ? rgba(col, 0.8) : 'rgba(0,0,0,0.6)';
          g.lineWidth = 0.018;
          g.stroke();
        }
        break;
      }
      case 'bombard': {
        poly(g, 8, 0.33, Math.PI / 8);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.025; g.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i * TAU) / 8 + Math.PI / 8;
          rivet(g, Math.cos(a) * 0.375, Math.sin(a) * 0.375, 0.022);
        }
        // hazard bands
        g.save();
        g.globalAlpha = 0.35;
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4;
          g.beginPath();
          g.arc(0, 0, 0.3, a - 0.18, a + 0.18);
          g.strokeStyle = col; g.lineWidth = 0.035; g.setLineDash([0.02, 0.02]); g.stroke();
        }
        g.restore();
        break;
      }
      case 'snare': {
        poly(g, 6, 0.32, 0);
        g.strokeStyle = rgba(col, 0.25); g.lineWidth = 0.012; g.stroke();
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6;
          g.beginPath();
          g.moveTo(Math.cos(a) * 0.12, Math.sin(a) * 0.12);
          g.lineTo(Math.cos(a) * 0.38, Math.sin(a) * 0.38);
          g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
        }
        // frost speckles
        const rnd = mulberry32(7);
        for (let i = 0; i < 26; i++) {
          const a = rnd() * TAU, r = 0.15 + rnd() * 0.25;
          g.fillStyle = `rgba(220,245,255,${0.15 + rnd() * 0.3})`;
          circle(g, Math.cos(a) * r, Math.sin(a) * r, 0.006 + rnd() * 0.01);
          g.fill();
        }
        break;
      }
      case 'storm': {
        circle(g, 0, 0, 0.26);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
        for (let i = 0; i < 16; i++) {
          const a = (i * TAU) / 16;
          g.beginPath();
          g.moveTo(Math.cos(a) * 0.27, Math.sin(a) * 0.27);
          g.lineTo(Math.cos(a) * 0.32, Math.sin(a) * 0.32);
          g.strokeStyle = '#c08a4a'; g.lineWidth = 0.02; g.stroke(); // copper windings
        }
        break;
      }
      case 'marksman': {
        g.beginPath();
        g.moveTo(0, -0.4); g.lineTo(0, 0.34);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
        g.beginPath();
        g.moveTo(-0.26, -0.08); g.lineTo(0.26, -0.08);
        g.strokeStyle = rgba(col, 0.35); g.lineWidth = 0.012; g.stroke();
        rivet(g, 0, -0.33); rivet(g, 0, 0.27); rivet(g, -0.2, -0.08); rivet(g, 0.2, -0.08);
        break;
      }
      case 'plague': {
        for (let i = 0; i < 3; i++) {
          const a = (i * TAU) / 3 - Math.PI / 2;
          const x = Math.cos(a) * 0.27, y = Math.sin(a) * 0.27;
          circle(g, x, y, 0.07);
          g.fillStyle = 'rgba(0,0,0,0.45)'; g.fill();
          core(g, x, y, 0.045, col, 0.5);
        }
        break;
      }
      case 'rally': {
        for (let i = 0; i < 4; i++) {
          const a = (i * TAU) / 4 - Math.PI / 2;
          g.beginPath();
          g.moveTo(Math.cos(a) * 0.14, Math.sin(a) * 0.14);
          g.lineTo(Math.cos(a) * 0.42, Math.sin(a) * 0.42);
          g.strokeStyle = rgba(col, 0.55); g.lineWidth = 0.014; g.stroke();
        }
        circle(g, 0, 0, 0.22);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.03; g.stroke();
        break;
      }
      case 'treasury': {
        rrect(g, -0.28, -0.28, 0.56, 0.56, 0.05);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
        for (const [x, y] of [[-0.31, -0.31], [0.31, -0.31], [0.31, 0.31], [-0.31, 0.31]] as const) rivet(g, x * 0.9, y * 0.9);
        // slot
        rrect(g, -0.12, 0.3, 0.24, 0.035, 0.015);
        g.fillStyle = '#000'; g.fill();
        break;
      }
    }
    g.restore();

    if (type === 'treasury') {
      // gold brackets on the corners
      g.save();
      g.strokeStyle = col;
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate((i * TAU) / 4);
        g.beginPath();
        g.moveTo(0.44, 0.24); g.lineTo(0.44, 0.44); g.lineTo(0.24, 0.44);
        glowStroke(g, px, col, 0.03, 0.08);
        g.restore();
      }
      g.restore();
    }
    if (type === 'storm') {
      for (const [x, y] of PYLONS) {
        const ex = x * 1.12, ey = y * 1.12;
        core(g, ex, ey, 0.06, col);
      }
    }
    tierTrim(g, px, col, tier);
  });
}

// Heads point along +x. Animated parts (crystal spin, coin flip, satellites, arcs) are applied
// by the renderer on top of these.
export function headSize(type: TowerId): number {
  return type === 'marksman' ? 1.8 : 1.15;
}

export function towerHead(type: TowerId, tier: number, S: number): Sprite {
  const col = TOWER_COLOR[type];
  const t = Math.min(tier, 6);
  return bake(headSize(type), S, (g, px) => {
    switch (type) {
      case 'shooter': {
        // twin (later triple/quad) gatling barrels on a round turret
        const n = t < 2 ? 2 : t < 4 ? 3 : 4;
        const len = 0.5 + t * 0.01;
        const bw = n === 2 ? 0.07 : n === 3 ? 0.06 : 0.052;
        const sp = n === 2 ? 0.15 : n === 3 ? 0.1 : 0.08;
        const y0 = -((n - 1) * sp) / 2;
        for (let i = 0; i < n; i++) {
          const y = y0 + i * sp;
          const l = n === 3 && i === 1 ? len + 0.05 : len;
          armour(g, px, (h) => rrect(h, 0.0, y - bw / 2, l, bw, 0.018), col, { edge: 0.016, glow: 0.06, ext: 0.2, light: '#56648e' });
          g.fillStyle = 'rgba(0,0,0,0.6)';
          for (const xx of [0.27, 0.33, 0.39]) g.fillRect(xx, y - bw / 2 + 0.006, 0.018, bw - 0.012);
          // muzzle brake
          armour(g, px, (h) => rrect(h, l - 0.07, y - bw / 2 - 0.012, 0.07, bw + 0.024, 0.012), col, { edge: 0.012, glow: 0.04, ext: 0.06 });
          g.save(); g.shadowColor = col; g.shadowBlur = 0.1 * px;
          g.fillStyle = mix(col, '#ffffff', 0.6);
          g.fillRect(l - 0.012, y - bw * 0.3, 0.03, bw * 0.6);
          g.restore();
        }
        armour(g, px, (h) => circle(h, 0, 0, 0.19), col, { edge: 0.026, ext: 0.2 });
        armour(g, px, (h) => rrect(h, -0.27, -0.1, 0.12, 0.2, 0.03), col, { edge: 0.016, ext: 0.12 });
        circle(g, 0, 0, 0.12);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
        core(g, 0, 0, 0.085 + t * 0.012, col);
        break;
      }
      case 'bombard': {
        // side braces
        for (const s of [-1, 1]) {
          armour(g, px, (h) => rrect(h, -0.14, s * 0.25 - 0.08, 0.2, 0.16, 0.03), col, { edge: 0.018, ext: 0.2 });
        }
        // muzzle sight towards +x
        armour(g, px, (h) => rrect(h, 0.22, -0.06, 0.15, 0.12, 0.025), col, { edge: 0.018, ext: 0.15 });
        const fins = [0, 0, 4, 4, 6, 6, 8][t];
        const FR = 0.04;
        for (let i = 0; i < fins; i++) {
          g.save();
          g.rotate((i * TAU) / fins + Math.PI / fins);
          armour(g, px, (h) => { h.beginPath(); h.moveTo(0.22 + FR, -0.05); h.lineTo(0.36 + FR, -0.03); h.lineTo(0.36 + FR, 0.03); h.lineTo(0.22 + FR, 0.05); h.closePath(); }, col, { edge: 0.014, ext: 0.1 });
          g.restore();
        }
        const R = 0.29 + t * 0.008;
        armour(g, px, (h) => { h.beginPath(); h.arc(0, 0, R, 0, TAU); h.arc(0, 0, 0.15, 0, TAU, true); }, col, { edge: 0.036, ext: 0.3, light: '#4a5a90' });
        for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; rivet(g, Math.cos(a) * (R - 0.07), Math.sin(a) * (R - 0.07), 0.016); }
        if (t >= 2) {
          circle(g, 0, 0, R - 0.055);
          glowStroke(g, px, col, 0.012, 0.05);
        }
        // bore
        const b = g.createRadialGradient(0, 0, 0.02, 0, 0, 0.15);
        b.addColorStop(0, '#000');
        b.addColorStop(1, '#0b1030');
        g.fillStyle = b;
        circle(g, 0, 0, 0.15); g.fill();
        circle(g, 0, 0, 0.15);
        g.strokeStyle = rgba(col, 0.5); g.lineWidth = 0.012; g.stroke();
        core(g, 0, 0, 0.07 + t * 0.01, col);
        break;
      }
      case 'snare': {
        const arms = t >= 4 ? 12 : 6;
        for (let i = 0; i < arms; i++) {
          const a = (i * TAU) / arms;
          const major = arms === 6 || i % 2 === 0;
          const L = major ? 0.37 + t * 0.008 : 0.24;
          const W = major ? 0.07 : 0.05;
          g.save();
          g.rotate(a);
          const shp = (h: G) => { h.beginPath(); h.moveTo(0.04, 0); h.lineTo(L * 0.45, -W); h.lineTo(L, 0); h.lineTo(L * 0.45, W); h.closePath(); };
          const gr = g.createLinearGradient(0, 0, L, 0);
          gr.addColorStop(0, 'rgba(40,80,120,0.95)');
          gr.addColorStop(0.6, rgba(col, 0.75));
          gr.addColorStop(1, 'rgba(255,255,255,0.95)');
          g.save();
          g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.05 * px; g.shadowOffsetY = 0.04 * px;
          shp(g); g.fillStyle = gr; g.fill();
          g.restore();
          shp(g);
          glowStroke(g, px, col, 0.014, 0.08);
          // facet line
          g.beginPath(); g.moveTo(0.05, 0); g.lineTo(L, 0);
          g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.008; g.stroke();
          if (major && t >= 2) {
            for (const s of [-1, 1]) {
              g.beginPath();
              g.moveTo(L * 0.55, 0); g.lineTo(L * 0.78, s * 0.09);
              glowStroke(g, px, '#E8FBFF', 0.014, 0.05);
            }
          }
          g.restore();
        }
        poly(g, 6, 0.11 + t * 0.008, Math.PI / 6);
        g.fillStyle = '#1a3550'; g.fill();
        glowStroke(g, px, col, 0.018, 0.08);
        core(g, 0, 0, 0.08 + t * 0.01, col);
        break;
      }
      case 'storm': {
        const rings = [0.24, 0.17, 0.3, 0.36].slice(0, 2 + (t >= 2 ? 1 : 0) + (t >= 4 ? 1 : 0));
        for (const R of rings) {
          g.save();
          circle(g, 0, 0, R);
          g.strokeStyle = '#05060c'; g.lineWidth = 0.055; g.stroke();
          g.strokeStyle = '#2a2140'; g.lineWidth = 0.04; g.stroke();
          g.setLineDash([0.012, 0.018]);
          g.strokeStyle = '#d29a58'; g.lineWidth = 0.03; g.stroke(); // copper coil
          g.setLineDash([]);
          circle(g, 0, 0, R + 0.022);
          glowStroke(g, px, col, 0.01, 0.06);
          g.restore();
        }
        core(g, 0, 0, 0.13 + t * 0.012, col);
        break;
      }
      case 'marksman': {
        const L = 0.78 + t * 0.012;
        // needle
        g.save();
        g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.05 * px; g.shadowOffsetY = 0.04 * px;
        g.beginPath(); g.moveTo(0.08, -0.042); g.lineTo(L, -0.014); g.lineTo(L + 0.03, 0); g.lineTo(L, 0.014); g.lineTo(0.08, 0.042); g.closePath();
        const ng = g.createLinearGradient(0, -0.03, 0, 0.03);
        ng.addColorStop(0, '#5a6890'); ng.addColorStop(1, '#0a0d1a');
        g.fillStyle = ng; g.fill();
        g.restore();
        g.beginPath(); g.moveTo(0.08, -0.042); g.lineTo(L, -0.014); g.lineTo(L + 0.03, 0); g.lineTo(L, 0.014); g.lineTo(0.08, 0.042); g.closePath();
        glowStroke(g, px, col, 0.014, 0.08);
        g.beginPath(); g.moveTo(0.1, 0); g.lineTo(L, 0);
        g.strokeStyle = mix(col, '#ffffff', 0.5); g.lineWidth = 0.014; g.stroke();
        // focusing rings along the needle
        for (let i = 0; i < 3 + (t >= 3 ? 2 : 0); i++) {
          const x = 0.24 + i * 0.11;
          g.fillStyle = '#0a0d1a';
          rrect(g, x - 0.012, -0.045, 0.024, 0.09, 0.008); g.fill();
          rrect(g, x - 0.012, -0.045, 0.024, 0.09, 0.008);
          glowStroke(g, px, col, 0.008, 0.04);
        }
        if (t >= 2) {
          for (const s of [-1, 1]) {
            armour(g, px, (h) => rrect(h, 0.08, s * 0.075 - 0.014, 0.36 + t * 0.02, 0.028, 0.01), col, { edge: 0.01, ext: 0.1 });
          }
        }
        if (t >= 4) {
          for (const s of [-1, 1]) {
            armour(g, px, (h) => { h.beginPath(); h.moveTo(-0.16, s * 0.08); h.lineTo(-0.3, s * 0.2); h.lineTo(-0.24, s * 0.08); h.closePath(); }, col, { edge: 0.012, ext: 0.1 });
          }
        }
        // housing
        armour(g, px, (h) => {
          h.beginPath();
          h.moveTo(-0.32, 0); h.lineTo(-0.2, -0.17); h.lineTo(0.14, -0.13); h.lineTo(0.23, 0); h.lineTo(0.14, 0.13); h.lineTo(-0.2, 0.17); h.closePath();
        }, col, { edge: 0.024, ext: 0.24, light: '#4a5a88' });
        g.beginPath(); g.moveTo(-0.24, 0); g.lineTo(0.16, 0); g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.02; g.stroke();
        g.beginPath(); g.moveTo(-0.16, -0.11); g.lineTo(0.1, -0.085); g.moveTo(-0.16, 0.11); g.lineTo(0.1, 0.085);
        g.strokeStyle = rgba(col, 0.55); g.lineWidth = 0.012; g.stroke();
        core(g, -0.02, 0, 0.06 + t * 0.01, col);
        break;
      }
      case 'plague': {
        const noz = t >= 4 ? 6 : 3;
        const R = 0.19 + t * 0.012;
        for (let i = 0; i < noz; i++) {
          g.save();
          g.rotate((i * TAU) / noz);
          const L = i % 2 === 1 && noz === 6 ? R + 0.08 : R + 0.13;
          armour(g, px, (h) => rrect(h, R - 0.05, -0.035, L - R + 0.05, 0.07, 0.025), col, { edge: 0.014, ext: 0.12 });
          core(g, L, 0, 0.04, col, 0.6);
          g.restore();
        }
        // swollen sac
        g.save();
        g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.07 * px; g.shadowOffsetY = 0.05 * px;
        circle(g, 0, 0, R);
        const sg = g.createRadialGradient(-R * 0.35, -R * 0.35, R * 0.05, 0, 0, R);
        sg.addColorStop(0, '#f0ffd0');
        sg.addColorStop(0.25, col);
        sg.addColorStop(0.75, '#2f6b0c');
        sg.addColorStop(1, '#10260a');
        g.fillStyle = sg; g.fill();
        g.restore();
        circle(g, 0, 0, R);
        glowStroke(g, px, col, 0.018, 0.12);
        // membrane veins
        g.save();
        circle(g, 0, 0, R); g.clip();
        g.strokeStyle = 'rgba(20,60,10,0.6)'; g.lineWidth = 0.01;
        for (let i = 0; i < 5; i++) {
          const a = (i * TAU) / 5 + 0.3;
          g.beginPath(); g.moveTo(Math.cos(a) * R * 0.3, Math.sin(a) * R * 0.3);
          g.quadraticCurveTo(Math.cos(a + 0.4) * R * 0.7, Math.sin(a + 0.4) * R * 0.7, Math.cos(a + 0.2) * R, Math.sin(a + 0.2) * R);
          g.stroke();
        }
        g.restore();
        if (t >= 2) {
          circle(g, 0, 0, R + 0.04);
          g.save(); g.setLineDash([0.03, 0.025]); glowStroke(g, px, col, 0.012, 0.05); g.restore();
        }
        // specular
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.beginPath(); g.ellipse(-R * 0.4, -R * 0.45, R * 0.22, R * 0.12, -0.6, 0, TAU); g.fill();
        break;
      }
      case 'rally': {
        const R = 0.2 + t * 0.006;
        circle(g, 0, 0, R);
        g.strokeStyle = '#05060c'; g.lineWidth = 0.06; g.stroke();
        glowStroke(g, px, col, 0.03, 0.14);
        g.strokeStyle = '#fff'; g.lineWidth = 0.01; g.stroke();
        if (t >= 2) {
          circle(g, 0, 0, R + 0.085);
          g.save(); g.setLineDash([0.02, 0.03]); glowStroke(g, px, col, 0.012, 0.06); g.restore();
        }
        if (t >= 4) {
          for (let i = 0; i < 4; i++) {
            g.save(); g.rotate((i * TAU) / 4 + Math.PI / 4);
            g.beginPath(); g.moveTo(R + 0.02, 0); g.lineTo(R + 0.12, 0);
            glowStroke(g, px, col, 0.016, 0.06);
            g.restore();
          }
        }
        core(g, 0, 0, 0.12 + t * 0.012, '#CFE0FF');
        break;
      }
      case 'treasury': {
        // drawn by coin(); head is the coin cradle
        for (const s of [-1, 1]) {
          armour(g, px, (h) => rrect(h, s * 0.24 - 0.035, -0.08, 0.07, 0.16, 0.02), col, { edge: 0.016, ext: 0.1 });
        }
        break;
      }
    }
  });
}

// The Treasury's coin, face-on. The renderer squashes it horizontally to flip it.
export function coin(tier: number, S: number): Sprite {
  const col = TOWER_COLOR.treasury;
  const t = Math.min(tier, 6);
  return bake(0.62, S, (g, px) => {
    const R = 0.19 + t * 0.01;
    g.save();
    g.shadowColor = col; g.shadowBlur = 0.1 * px;
    circle(g, 0, 0, R);
    const gr = g.createLinearGradient(-R, -R, R, R);
    gr.addColorStop(0, '#FFF4C2'); gr.addColorStop(0.45, '#FFC93A'); gr.addColorStop(1, '#8a5a06');
    g.fillStyle = gr; g.fill();
    g.restore();
    circle(g, 0, 0, R * 0.8);
    g.strokeStyle = 'rgba(120,70,0,0.8)'; g.lineWidth = 0.014; g.stroke();
    // emblem: diamond (the game's gold glyph)
    g.beginPath();
    g.moveTo(0, -R * 0.5); g.lineTo(R * 0.42, 0); g.lineTo(0, R * 0.5); g.lineTo(-R * 0.42, 0); g.closePath();
    g.fillStyle = '#FFF8DA'; g.fill();
    g.strokeStyle = '#7a4c00'; g.lineWidth = 0.012; g.stroke();
    if (t >= 2) {
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        circle(g, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 0.008);
        g.fillStyle = '#fff3b0'; g.fill();
      }
    }
    if (t >= 4) {
      circle(g, 0, 0, R + 0.03);
      glowStroke(g, px, '#FFE7A0', 0.012, 0.08);
    }
  });
}

// ---------- enemies ----------

export interface EnemySprites {
  halo: Sprite;   // additive glow
  body: Sprite;   // solid core
  white: Sprite;  // white silhouette for hit flash
  ice: Sprite;    // icy silhouette tint for slowed enemies
  r: number;      // radius the sprites were baked for
  extra?: Sprite; // boss inner layer
  // per-state overlays, all baked per type at exact size (each blits 1:1, like the body)
  shell: Sprite;  // ice shell for frozen enemies
  shieldS: Sprite; // shield bubble
  poison: Sprite; // green shimmer glow
  combo?: Sprite; // halo + body in one additive sprite (swarmling sparks: one draw instead of two)
}

function enemyShape(type: EnemyId, r: number): (g: G) => void {
  switch (type) {
    case 'mite': return (g) => circle(g, 0, 0, r);
    case 'swarmling': return (g) => {
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8;
        const rr = i % 2 ? r * 0.55 : r * 1.15;
        if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(rr, 0);
      }
      g.closePath();
    };
    case 'runner': return (g) => {
      g.beginPath();
      g.moveTo(r * 1.5, 0); g.lineTo(-r * 0.9, r * 0.85); g.lineTo(-r * 0.4, 0); g.lineTo(-r * 0.9, -r * 0.85); g.closePath();
    };
    case 'brute': return (g) => poly(g, 6, r, Math.PI / 6);
    case 'shield': return (g) => poly(g, 5, r * 0.95, -Math.PI / 2);
    case 'splitter': return (g) => polar(g, (a) => r * (0.82 + 0.2 * Math.cos(3 * a)), 60, -Math.PI / 2);
    case 'healer': return (g) => circle(g, 0, 0, r * 0.95);
    case 'boss': return (g) => {
      g.beginPath();
      for (let i = 0; i < 24; i++) {
        const a = (i * TAU) / 24;
        const rr = i % 2 ? r * 0.82 : r;
        if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(rr, 0);
      }
      g.closePath();
    };
  }
}

export function enemySprites(type: EnemyId, S: number): EnemySprites {
  const col = ENEMY_COLOR[type];
  const r = ENEMY_R[type];
  const shape = enemyShape(type, r);
  const size = r * 3 + 0.06;
  const hot = mix(col, '#ffffff', 0.55);
  const dark = mix(col, '#1a0508', 0.7);
  // halo in a deeper shade of the colour: dense clumps saturate towards orange/red, not white
  const hc = mix(col, type === 'healer' ? '#ff9a2a' : '#c0102a', 0.38);
  const HR = r * (type === 'boss' ? 3.2 : r > 0.16 ? 2.9 : 3.0);
  // baked at native pixel size so the per-frame blit is ~1:1 (cheap even on software raster)
  const halo = bake(HR * 2, S, (g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, HR);
    gr.addColorStop(0, rgba(hc, 0.9));
    gr.addColorStop(0.3, rgba(hc, 0.45));
    gr.addColorStop(0.65, rgba(hc, 0.12));
    gr.addColorStop(1, rgba(hc, 0));
    g.fillStyle = gr;
    g.fillRect(-HR, -HR, HR * 2, HR * 2);
  });
  const body = bake(size, S, (g, px) => {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 0.04 * px; g.shadowOffsetY = 0.03 * px;
    shape(g);
    g.fillStyle = '#000'; g.fill();
    g.restore();
    const gr = g.createRadialGradient(-r * 0.25, -r * 0.3, 0, 0, 0, r * 1.1);
    switch (type) {
      case 'mite':
      case 'swarmling':
      case 'runner':
        gr.addColorStop(0, '#fff6e8'); gr.addColorStop(0.35, hot); gr.addColorStop(0.8, col); gr.addColorStop(1, mix(col, '#000', 0.3));
        break;
      default:
        gr.addColorStop(0, mix(col, '#000', 0.2)); gr.addColorStop(0.7, dark); gr.addColorStop(1, '#14060a');
    }
    shape(g);
    g.fillStyle = gr; g.fill();
    switch (type) {
      case 'brute': {
        shape(g);
        g.save(); g.shadowColor = col; g.shadowBlur = 0.06 * px;
        g.strokeStyle = col; g.lineWidth = r * 0.3; g.stroke();
        g.restore();
        shape(g); g.strokeStyle = hot; g.lineWidth = r * 0.06; g.stroke();
        poly(g, 6, r * 0.5, Math.PI / 6);
        g.strokeStyle = rgba(col, 0.7); g.lineWidth = r * 0.08; g.stroke();
        core(g, 0, 0, r * 0.32, col);
        break;
      }
      case 'shield': {
        shape(g); g.strokeStyle = col; g.lineWidth = r * 0.16; g.stroke();
        core(g, 0, 0, r * 0.45, col);
        break;
      }
      case 'splitter': {
        shape(g); g.strokeStyle = col; g.lineWidth = r * 0.12; g.stroke();
        for (let i = 0; i < 3; i++) {
          const a = (i * TAU) / 3 - Math.PI / 2;
          core(g, Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45, r * 0.3, col);
        }
        break;
      }
      case 'healer': {
        const hg = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
        hg.addColorStop(0, '#FFFBEA'); hg.addColorStop(0.55, '#FFE6A8'); hg.addColorStop(1, '#D08A3A');
        shape(g); g.fillStyle = hg; g.fill();
        circle(g, 0, 0, r * 1.02); g.strokeStyle = '#FF9A3A'; g.lineWidth = r * 0.14; g.stroke();
        const k = r * 0.2, L = r * 0.62;
        g.fillStyle = '#FF5A1A';
        g.fillRect(-L, -k, L * 2, k * 2);
        g.fillRect(-k, -L, k * 2, L * 2);
        break;
      }
      case 'boss': {
        shape(g);
        g.save(); g.shadowColor = col; g.shadowBlur = 0.1 * px;
        g.strokeStyle = col; g.lineWidth = r * 0.08; g.stroke();
        g.restore();
        circle(g, 0, 0, r * 0.74);
        g.strokeStyle = rgba(col, 0.5); g.lineWidth = r * 0.03; g.setLineDash([r * 0.08, r * 0.06]); g.stroke(); g.setLineDash([]);
        break;
      }
      case 'runner': {
        shape(g); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = r * 0.08; g.stroke();
        break;
      }
      default: {
        shape(g); g.strokeStyle = mix(col, '#000', 0.35); g.lineWidth = r * 0.12; g.stroke();
      }
    }
  });
  const sil = (fill: string, a: number) => bake(size, S, (g) => {
    shape(g);
    g.globalAlpha = a;
    g.fillStyle = fill; g.fill();
  });
  const PR = r * 2;
  const poison = bake(PR * 2, S, (g) => {
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, PR);
    gr.addColorStop(0, 'rgba(155,255,61,0.9)'); gr.addColorStop(0.3, 'rgba(155,255,61,0.45)');
    gr.addColorStop(0.65, 'rgba(155,255,61,0.12)'); gr.addColorStop(1, 'rgba(155,255,61,0)');
    g.fillStyle = gr; g.fillRect(-PR, -PR, PR * 2, PR * 2);
  });
  const res: EnemySprites = {
    halo, body, white: sil('#ffffff', 1), ice: sil('#9fe6ff', 0.85), r,
    shell: iceShell(r * 1.25, S), shieldS: shieldRing(r * 1.6, S), poison,
  };
  if (type === 'swarmling') {
    res.combo = bake(HR * 2, S, (g) => {
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 0.85;
      g.drawImage(halo.c, 0, 0, g.canvas.width, g.canvas.height);
      g.restore();
      g.drawImage(body.c, -body.h, -body.h, body.h * 2, body.h * 2);
    });
  }
  if (type === 'boss') {
    res.extra = bake(r * 1.6, S, (g, px) => {
      const rr = r * 0.55;
      poly(g, 6, rr, 0);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, rr);
      gr.addColorStop(0, '#2a0812'); gr.addColorStop(1, '#5a0f24');
      g.fillStyle = gr; g.fill();
      poly(g, 6, rr, 0);
      glowStroke(g, px, col, r * 0.06, 0.08);
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6;
        g.beginPath(); g.moveTo(Math.cos(a) * rr * 0.4, Math.sin(a) * rr * 0.4); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        g.strokeStyle = rgba(col, 0.6); g.lineWidth = r * 0.025; g.stroke();
      }
      core(g, 0, 0, rr * 0.55, '#ff6a8a');
    });
  }
  return res;
}

// Ice shell for frozen enemies (unit radius 1).
// Baked at the exact on-screen size for radius rr tiles, so it blits 1:1 every frame.
export function iceShell(rr: number, S: number): Sprite {
  return bake(2.4 * rr, S, (g, px) => {
    g.scale(rr, rr);
    px *= rr;
    poly(g, 6, 1.05, 0.2);
    const gr = g.createLinearGradient(-1, -1, 1, 1);
    gr.addColorStop(0, 'rgba(235,252,255,0.75)'); gr.addColorStop(0.5, 'rgba(140,210,255,0.4)'); gr.addColorStop(1, 'rgba(80,150,220,0.55)');
    g.fillStyle = gr; g.fill();
    poly(g, 6, 1.05, 0.2);
    glowStroke(g, px, '#cff4ff', 0.08, 0.3);
    g.beginPath(); g.moveTo(-0.5, -0.6); g.lineTo(0.1, 0.1); g.lineTo(0.6, -0.2);
    g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.06; g.stroke();
  });
}

// Shield bubble for Wardens, radius rr tiles, baked at exact size.
export function shieldRing(rr: number, S: number): Sprite {
  return bake(2.6 * rr, S, (g, px) => {
    g.scale(rr, rr);
    px *= rr;
    circle(g, 0, 0, 1);
    const gr = g.createRadialGradient(0, 0, 0.6, 0, 0, 1);
    gr.addColorStop(0, 'rgba(255,200,120,0)'); gr.addColorStop(1, 'rgba(255,200,120,0.35)');
    g.fillStyle = gr; g.fill();
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.arc(0, 0, 1, (i * TAU) / 6 + 0.12, ((i + 1) * TAU) / 6 - 0.12);
      glowStroke(g, px, '#FFD6A0', 0.1, 0.35);
    }
  });
}

// Chevron that drifts along the lane, pointing +x.
export function chevron(S: number): Sprite {
  return bake(0.5, S, (g) => {
    g.beginPath();
    g.moveTo(-0.08, -0.13); g.lineTo(0.06, 0); g.lineTo(-0.08, 0.13);
    g.strokeStyle = 'rgba(90,200,255,0.9)'; g.lineWidth = 0.05; g.stroke();
  });
}

// Runner trail: soft tapered streak behind, along -x from the origin, 0.45 tiles long, exact size.
export function trail(color: string, S: number): Sprite {
  const L = 0.45;
  return bake(L * 2, S, (g) => {
    const gr = g.createLinearGradient(-L, 0, 0, 0);
    gr.addColorStop(0, rgba(color, 0));
    gr.addColorStop(1, rgba(color, 0.7));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, -0.036); g.lineTo(-L, 0); g.lineTo(0, 0.036); g.closePath(); g.fill();
  });
}

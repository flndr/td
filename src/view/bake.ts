// Small 2D sprites the renderer bakes itself (never derived from the art images): effect sprites,
// status marks, badges, role rings, projectile bodies and the role-coloured stand-in markers.
// All are baked once per canvas size at device resolution so every draw is a 1:1 blit.
import type { Family } from '../art/manifest';
import { ROLE, TAU, FAMILY_LIST } from './vtypes';

/** Puff colours [base, lit] in PUFF_* order: smoke, dark smoke, dust, white, gas, frost, tar. */
const NPUFF_COLORS: [string, string][] = [
  ['#8E9297', '#E4E6E8'], ['#3B3936', '#7A746C'], ['#A88B62', '#E6D2AC'], ['#D8DEE6', '#FFFFFF'],
  ['#5F9A2A', '#C9F27A'], ['#9FD8F0', '#FFFFFF'], ['#1E1712', '#4A3E33'],
]

export interface Spr { c: HTMLCanvasElement; ax: number; ay: number; w: number; h: number }

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Bakes a sprite of (w x h) device px with the anchor at (ax, ay); draw callback gets a context in device px with origin at the anchor. */
export function bake(w: number, h: number, ax: number, ay: number, draw: (g: CanvasRenderingContext2D) => void): Spr {
  const c = canvas(w, h);
  const g = c.getContext('2d')!;
  g.translate(ax, ay);
  draw(g);
  return { c, ax, ay, w: c.width, h: c.height };
}

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function star(g: CanvasRenderingContext2D, r0: number, r1: number, n: number, rot = 0): void {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n;
    const r = i % 2 ? r1 : r0;
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}

/** Everything baked for one tile size S (device px per tile). */
export class Baked {
  puff: Spr[] = [];
  fire: Spr;
  flash: Spr[] = [];
  coin: Spr[] = [];
  glint: Spr[] = [];
  shard: Spr;
  bubble: Spr;
  scorch: Spr[] = [];
  blob: Spr;            // soft ground shadow for projectiles, markers and coins
  ring: Spr[] = [];     // role ring per family index
  ringSel: Spr;         // white selection ring
  badge: Spr[] = [];    // age pips 1..6
  pick: Spr;            // pending ability pick
  ready: Spr;           // ability ready
  boost: Spr;           // rally boost chevron
  mark: Spr[] = [];     // status marks, see MARK_*
  proj: Spr[] = [];     // lobbed bodies by PROJ index (undefined for stroked kinds)
  towerMarker: Spr[] = []; // stand-in per family index
  turretMarker: Spr;    // stand-in barrel, drawn rotated
  unitMarker: Spr[] = []; // stand-in per size class (0 small, 1 medium, 2 big, 3 boss)
  sweep: Spr;           // the age sweep band
  sel: Spr;             // selection ring (pulsing)

  constructor(readonly S: number) {
    const u = S / 78; // 1 at 78 device px per tile
    // puffs: soft discs with a lit top-left
    for (let i = 0; i < NPUFF_COLORS.length; i++) {
      const [base, light] = NPUFF_COLORS[i];
      const R = Math.ceil(32 * u) + 2;
      this.puff.push(bake(R * 2, R * 2, R, R, (g) => {
        const gr = g.createRadialGradient(-R * 0.25, -R * 0.3, R * 0.1, 0, 0, R);
        gr.addColorStop(0, rgba(light, 0.95)); gr.addColorStop(0.45, rgba(base, 0.8)); gr.addColorStop(1, rgba(base, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      }));
    }
    { const R = Math.ceil(32 * u) + 2;
      this.fire = bake(R * 2, R * 2, R, R, (g) => {
        const gr = g.createRadialGradient(0, -R * 0.1, 0, 0, 0, R);
        gr.addColorStop(0, 'rgba(255,255,235,1)'); gr.addColorStop(0.25, 'rgba(255,226,120,1)');
        gr.addColorStop(0.55, 'rgba(255,140,30,0.95)'); gr.addColorStop(0.8, 'rgba(190,60,20,0.7)'); gr.addColorStop(1, 'rgba(90,30,10,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      }); }
    const flashCols: [string, string][] = [['#FFF6C8', '#FF9A1F'], ['#E8FFFF', '#19D9FF'], ['#FFFFFF', '#CFE6FF']];
    for (const [core, edge] of flashCols) {
      const R = Math.ceil(30 * u) + 2;
      this.flash.push(bake(R * 2, R * 2, R, R, (g) => {
        g.fillStyle = rgba(edge, 0.9); star(g, R, R * 0.38, 6, 0.3); g.fill();
        g.fillStyle = core; star(g, R * 0.62, R * 0.25, 6, 0.8); g.fill();
        g.beginPath(); g.arc(0, 0, R * 0.28, 0, TAU); g.fill();
      }));
    }
    // coin: 4 spin frames
    for (let f = 0; f < 4; f++) {
      const R = Math.ceil(8 * u) + 1.5;
      const sx = [1, 0.7, 0.25, 0.7][f];
      this.coin.push(bake(R * 2 + 2, R * 2 + 2, R + 1, R + 1, (g) => {
        g.save(); g.scale(Math.max(0.2, sx), 1);
        g.fillStyle = '#7A4A00'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
        g.fillStyle = '#F7C531'; g.beginPath(); g.arc(0, 0, R - 1.2 * u - 0.6, 0, TAU); g.fill();
        g.fillStyle = '#FFF0A0'; g.beginPath(); g.arc(-R * 0.25, -R * 0.25, R * 0.35, 0, TAU); g.fill();
        g.restore();
      }));
    }
    for (const col of ['#FFD54A', '#FFFFFF', '#7FF3FF']) {
      const R = Math.ceil(12 * u) + 1;
      this.glint.push(bake(R * 2, R * 2, R, R, (g) => {
        g.fillStyle = 'rgba(60,40,0,0.35)'; star(g, R, R * 0.28, 4); g.fill();
        g.fillStyle = col; star(g, R * 0.85, R * 0.18, 4); g.fill();
      }));
    }
    { const R = Math.ceil(7 * u) + 1;
      this.shard = bake(R * 2, R * 2, R, R, (g) => {
        g.fillStyle = '#5E9FC4'; g.beginPath(); g.moveTo(0, -R); g.lineTo(R * 0.55, 0); g.lineTo(0, R); g.lineTo(-R * 0.55, 0); g.closePath(); g.fill();
        g.fillStyle = '#EAFBFF'; g.beginPath(); g.moveTo(0, -R * 0.8); g.lineTo(R * 0.3, 0); g.lineTo(0, R * 0.5); g.lineTo(-R * 0.3, 0); g.closePath(); g.fill();
      }); }
    { const R = Math.ceil(5 * u) + 1;
      this.bubble = bake(R * 2, R * 2, R, R, (g) => {
        g.fillStyle = '#2E6B12'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
        g.fillStyle = '#A6F04A'; g.beginPath(); g.arc(0, 0, R * 0.75, 0, TAU); g.fill();
        g.fillStyle = '#F0FFD0'; g.beginPath(); g.arc(-R * 0.3, -R * 0.3, R * 0.25, 0, TAU); g.fill();
      }); }
    // scorch decals: burn mark, dark stain, green goo
    for (const [c0, c1] of [['rgba(30,22,16,0.75)', 'rgba(60,40,20,0)'], ['rgba(70,20,16,0.45)', 'rgba(70,20,16,0)'], ['rgba(60,110,20,0.6)', 'rgba(60,110,20,0)']]) {
      const R = Math.ceil(40 * u) + 2;
      this.scorch.push(bake(R * 2, R * 2, R, R, (g) => {
        g.scale(1, 0.8);
        const gr = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
        gr.addColorStop(0, c0); gr.addColorStop(0.6, c0); gr.addColorStop(1, c1);
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      }));
    }
    { const R = Math.ceil(20 * u) + 2;
      this.blob = bake(R * 2, R * 2, R, R, (g) => {
        g.scale(1, 0.62);
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
        gr.addColorStop(0, 'rgba(0,0,0,0.45)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.28)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
      }); }
    // role rings: an ellipse on the ground around the tile, dark under-stroke so it reads on grass and asphalt
    for (const fam of FAMILY_LIST) {
      const col = ROLE[fam];
      const rx = 34 * u, ry = 27 * u, pad = 4 * u + 2;
      this.ring.push(bake(rx * 2 + pad * 2, ry * 2 + pad * 2, rx + pad, ry + pad, (g) => {
        g.lineWidth = 5 * u; g.strokeStyle = 'rgba(0,0,0,0.35)';
        g.beginPath(); g.ellipse(0, 1 * u, rx, ry, 0, 0, TAU); g.stroke();
        g.lineWidth = 3 * u; g.strokeStyle = col;
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
        g.lineWidth = 1.2 * u; g.strokeStyle = rgba('#FFFFFF', 0.55);
        g.beginPath(); g.ellipse(0, -0.8 * u, rx - 1.5 * u, ry - 1.5 * u, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      }));
    }
    { const rx = 38 * u, ry = 30 * u, pad = 5 * u + 2;
      this.ringSel = bake(rx * 2 + pad * 2, ry * 2 + pad * 2, rx + pad, ry + pad, (g) => {
        g.lineWidth = 6 * u; g.strokeStyle = 'rgba(0,0,0,0.35)';
        g.beginPath(); g.ellipse(0, 1 * u, rx, ry, 0, 0, TAU); g.stroke();
        g.lineWidth = 3.5 * u; g.strokeStyle = '#FFFFFF';
        g.setLineDash([10 * u, 6 * u]);
        g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU); g.stroke();
      });
      this.sel = this.ringSel; }
    // age badges: a dark pill with 1..6 gold pips
    for (let n = 1; n <= 6; n++) {
      const pip = 3.2 * u, gap = 2.2 * u, pad = 3 * u;
      const w = n * pip * 2 + (n - 1) * gap + pad * 2, h = pip * 2 + pad * 2;
      this.badge.push(bake(w + 2, h + 2, w / 2 + 1, h / 2 + 1, (g) => {
        g.fillStyle = 'rgba(20,22,30,0.82)';
        rr(g, -w / 2, -h / 2, w, h, h / 2); g.fill();
        g.lineWidth = Math.max(1, 0.8 * u); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.stroke();
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + pad + pip + i * (pip * 2 + gap);
          g.fillStyle = '#FFD23F'; g.beginPath(); g.arc(x, 0, pip, 0, TAU); g.fill();
          g.fillStyle = '#FFF4C0'; g.beginPath(); g.arc(x - pip * 0.3, -pip * 0.3, pip * 0.4, 0, TAU); g.fill();
        }
      }));
    }
    { const R = 9 * u + 1;
      this.pick = bake(R * 2 + 4, R * 2 + 4 + 5 * u, R + 2, R + 2, (g) => {
        g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(1 * u, 1.5 * u, R, 0, TAU); g.fill();
        g.fillStyle = '#FFD23F'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
        g.beginPath(); g.moveTo(-4 * u, R - 1 * u); g.lineTo(0, R + 5 * u); g.lineTo(4 * u, R - 1 * u); g.fill();
        g.lineWidth = 1.5 * u; g.strokeStyle = '#6B4A00'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
        g.fillStyle = '#3A2600'; star(g, R * 0.72, R * 0.3, 5, -Math.PI / 2); g.fill();
      }); }
    { const R = 7 * u + 1;
      this.ready = bake(R * 2 + 4, R * 2 + 4, R + 2, R + 2, (g) => {
        g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
        g.lineWidth = 1.5 * u; g.strokeStyle = '#1C5FA8'; g.stroke();
        g.fillStyle = '#1C5FA8';
        g.beginPath(); g.moveTo(1.5 * u, -R * 0.75); g.lineTo(-R * 0.45, 1 * u); g.lineTo(0, 1 * u); g.lineTo(-1.5 * u, R * 0.75); g.lineTo(R * 0.45, -1 * u); g.lineTo(0, -1 * u); g.closePath(); g.fill();
      }); }
    { const s = 6 * u + 1;
      this.boost = bake(s * 2 + 4, s * 2 + 4, s + 2, s + 2, (g) => {
        g.lineJoin = 'round'; g.lineCap = 'round';
        g.lineWidth = 4 * u; g.strokeStyle = 'rgba(0,0,0,0.5)';
        g.beginPath(); g.moveTo(-s * 0.8, s * 0.2); g.lineTo(0, -s * 0.6); g.lineTo(s * 0.8, s * 0.2); g.stroke();
        g.lineWidth = 2.2 * u; g.strokeStyle = '#FFFFFF'; g.stroke();
      }); }
    this.mark = bakeMarks(u);
    this.proj = bakeProj(u);
    for (const fam of FAMILY_LIST) this.towerMarker.push(bakeTowerMarker(fam, u));
    { const L = 26 * u;
      this.turretMarker = bake(L + 6 * u, 10 * u, 2 * u, 5 * u, (g) => {
        g.fillStyle = '#2B2F38'; rr(g, 0, -3 * u, L, 6 * u, 2 * u); g.fill();
        g.fillStyle = '#5A606C'; rr(g, 0, -3 * u, L, 2.5 * u, 1 * u); g.fill();
      }); }
    for (let i = 0; i < 4; i++) this.unitMarker.push(bakeUnitMarker(i, u));
    { const h = 26 * u, w = 780 * u;
      this.sweep = bake(w, h * 2, 0, h, (g) => {
        const gr = g.createLinearGradient(0, -h, 0, h);
        gr.addColorStop(0, 'rgba(255,250,225,0)'); gr.addColorStop(0.5, 'rgba(255,250,225,0.85)'); gr.addColorStop(0.62, 'rgba(255,230,150,0.55)'); gr.addColorStop(1, 'rgba(255,220,120,0)');
        g.fillStyle = gr; g.fillRect(0, -h, w, h * 2);
      }); }
  }
}

export function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.arcTo(x + w, y, x + w, y + r, r); g.lineTo(x + w, y + h - r);
  g.arcTo(x + w, y + h, x + w - r, y + h, r); g.lineTo(x + r, y + h); g.arcTo(x, y + h, x, y + h - r, r);
  g.lineTo(x, y + r); g.arcTo(x, y, x + r, y, r); g.closePath();
}

// status marks: indices
export const MARK_SLOW = 0, MARK_FROZEN = 1, MARK_POISON0 = 2, MARK_POISON1 = 3, MARK_BURN0 = 4, MARK_BURN1 = 5,
  MARK_EXPOSED = 6, MARK_CRACKED = 7, MARK_GILD0 = 8, MARK_GILD1 = 9, MARK_CHARGE0 = 10, MARK_CHARGE1 = 11;

function bakeMarks(u: number): Spr[] {
  const out: Spr[] = [];
  // slowed: two cyan chevrons trailing at the feet (ground mark, anchor = ground point)
  out.push(bake(30 * u, 14 * u, 15 * u, 7 * u, (g) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.lineWidth = 3.4 * u; g.strokeStyle = 'rgba(0,40,70,0.55)';
    g.beginPath(); g.ellipse(0, 0, 11 * u, 4.5 * u, 0, 0, TAU); g.stroke();
    g.lineWidth = 2 * u; g.strokeStyle = '#6FE4FF';
    g.beginPath(); g.ellipse(0, 0, 11 * u, 4.5 * u, 0, 0, TAU); g.stroke();
  }));
  // frozen: ice block at the feet (drawn over the unit's lower half), anchor = ground point
  out.push(bake(30 * u, 26 * u, 15 * u, 20 * u, (g) => {
    g.fillStyle = 'rgba(190,240,255,0.55)';
    g.beginPath(); g.moveTo(-12 * u, 2 * u); g.lineTo(-10 * u, -14 * u); g.lineTo(-3 * u, -18 * u); g.lineTo(6 * u, -16 * u);
    g.lineTo(12 * u, -8 * u); g.lineTo(11 * u, 3 * u); g.lineTo(0, 5 * u); g.closePath(); g.fill();
    g.lineWidth = 1.4 * u; g.strokeStyle = '#2F7FB0'; g.stroke();
    g.strokeStyle = '#FFFFFF'; g.lineWidth = 1.6 * u;
    g.beginPath(); g.moveTo(-8 * u, -10 * u); g.lineTo(-4 * u, -15 * u); g.moveTo(5 * u, -12 * u); g.lineTo(9 * u, -6 * u); g.stroke();
  }));
  // poisoned: green bubbles (2 frames), anchor = head top
  for (let f = 0; f < 2; f++) out.push(bake(20 * u, 20 * u, 10 * u, 16 * u, (g) => {
    const b = (x: number, y: number, r: number) => {
      g.fillStyle = '#245A0C'; g.beginPath(); g.arc(x, y, r + 1.2 * u, 0, TAU); g.fill();
      g.fillStyle = '#9CEB3C'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.fillStyle = '#EFFFD0'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, TAU); g.fill();
    };
    if (f === 0) { b(-4 * u, -2 * u, 3 * u); b(3 * u, -8 * u, 2.2 * u); } else { b(-3 * u, -7 * u, 2.4 * u); b(4 * u, -1 * u, 3 * u); }
  }));
  // burning: cool white flame with a blue edge (never orange: the swarm is warm), 2 frames, anchor = ground point
  for (let f = 0; f < 2; f++) out.push(bake(24 * u, 34 * u, 12 * u, 30 * u, (g) => {
    const flame = (x: number, h: number, w: number) => {
      g.beginPath(); g.moveTo(x - w, 0); g.quadraticCurveTo(x - w * 1.1, -h * 0.5, x, -h); g.quadraticCurveTo(x + w * 1.1, -h * 0.5, x + w, 0); g.closePath();
    };
    g.fillStyle = 'rgba(40,90,190,0.75)'; flame(f ? 2 * u : -2 * u, 24 * u, 8 * u); g.fill();
    g.fillStyle = 'rgba(200,235,255,0.95)'; flame(f ? 1 * u : -1 * u, 18 * u, 5.5 * u); g.fill();
    g.fillStyle = '#FFFFFF'; flame(0, 10 * u, 3 * u); g.fill();
  }));
  // exposed: white target brackets around the unit (anchor = body centre)
  out.push(bake(30 * u, 30 * u, 15 * u, 15 * u, (g) => {
    const s = 11 * u, l = 4.5 * u;
    for (const [lw, col] of [[3.6 * u, 'rgba(0,0,0,0.6)'], [1.8 * u, '#FFFFFF']] as const) {
      g.lineWidth = lw; g.strokeStyle = col; g.lineCap = 'square';
      g.beginPath();
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.moveTo(sx * s, sy * s + -sy * l); g.lineTo(sx * s, sy * s); g.lineTo(sx * s - sx * l, sy * s);
      }
      g.stroke();
    }
  }));
  // cracked: grey fracture lines (anchor = body centre)
  out.push(bake(22 * u, 22 * u, 11 * u, 11 * u, (g) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [lw, col] of [[3 * u, 'rgba(20,20,20,0.7)'], [1.4 * u, '#E6E6E6']] as const) {
      g.lineWidth = lw; g.strokeStyle = col;
      g.beginPath(); g.moveTo(-7 * u, -6 * u); g.lineTo(-1 * u, -1 * u); g.lineTo(-3 * u, 4 * u); g.lineTo(2 * u, 8 * u);
      g.moveTo(-1 * u, -1 * u); g.lineTo(6 * u, -3 * u); g.lineTo(8 * u, 2 * u); g.stroke();
    }
  }));
  // gilded: gold sparkle (2 frames), anchor = head top
  for (let f = 0; f < 2; f++) out.push(bake(22 * u, 22 * u, 11 * u, 14 * u, (g) => {
    g.fillStyle = '#6B4A00'; star(g, (f ? 7 : 9) * u, 2.4 * u, 4, f ? 0.4 : 0); g.fill();
    g.fillStyle = '#FFE066'; star(g, (f ? 5.6 : 7.5) * u, 1.6 * u, 4, f ? 0.4 : 0); g.fill();
    g.fillStyle = '#FFF8D0'; g.beginPath(); g.arc(f ? 6 * u : -6 * u, f ? -5 * u : 4 * u, 1.6 * u, 0, TAU); g.fill();
  }));
  // charged: violet zigzag sparks (2 frames), anchor = body centre
  for (let f = 0; f < 2; f++) out.push(bake(28 * u, 28 * u, 14 * u, 14 * u, (g) => {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [lw, col] of [[3.2 * u, 'rgba(40,0,90,0.6)'], [1.5 * u, '#E3CCFF']] as const) {
      g.lineWidth = lw; g.strokeStyle = col; g.beginPath();
      if (f === 0) { g.moveTo(-11 * u, -4 * u); g.lineTo(-6 * u, -9 * u); g.lineTo(-5 * u, -3 * u); g.lineTo(0, -8 * u); g.moveTo(5 * u, 6 * u); g.lineTo(9 * u, 1 * u); g.lineTo(11 * u, 6 * u); }
      else { g.moveTo(11 * u, -5 * u); g.lineTo(6 * u, -9 * u); g.lineTo(5 * u, -3 * u); g.lineTo(1 * u, -7 * u); g.moveTo(-9 * u, 7 * u); g.lineTo(-10 * u, 1 * u); g.lineTo(-5 * u, 4 * u); }
      g.stroke();
    }
  }));
  return out;
}

/** Lobbed projectile bodies, by PROJ_KINDS index (direct shots are stroked and have no sprite). */
function bakeProj(u: number): Spr[] {
  const out: Spr[] = [];
  const ball = (r: number, dark: string, mid: string, light: string) => bake(r * 2 + 4, r * 2 + 4, r + 2, r + 2, (g) => {
    g.fillStyle = dark; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.fillStyle = mid; g.beginPath(); g.arc(-r * 0.12, -r * 0.12, r * 0.78, 0, TAU); g.fill();
    g.fillStyle = light; g.beginPath(); g.arc(-r * 0.35, -r * 0.35, r * 0.3, 0, TAU); g.fill();
  });
  const empty = bake(1, 1, 0, 0, () => {});
  // pebble arrow bolt bullet laser: stroked
  for (let i = 0; i < 5; i++) out.push(empty);
  out.push(ball(7.5 * u, '#3D352C', '#7D7264', '#B8AE9E')); // boulder
  out.push(ball(5.5 * u, '#45403A', '#8C857B', '#C9C2B6')); // stone
  out.push(ball(5 * u, '#0E0F12', '#2C2F36', '#80868F'));   // cannonball
  out.push(bake(18 * u, 10 * u, 9 * u, 5 * u, (g) => {      // shell (drawn rotated)
    g.fillStyle = '#2E331F'; rr(g, -8 * u, -3.5 * u, 14 * u, 7 * u, 3 * u); g.fill();
    g.fillStyle = '#6B7344'; rr(g, -7 * u, -2.8 * u, 12 * u, 4 * u, 2 * u); g.fill();
    g.fillStyle = '#C9A23A'; g.fillRect(-8 * u, -3.5 * u, 2 * u, 7 * u);
  }));
  out.push(bake(20 * u, 20 * u, 10 * u, 10 * u, (g) => {      // plasma orb
    g.fillStyle = 'rgba(0,70,110,0.55)'; g.beginPath(); g.arc(0, 0, 8 * u, 0, TAU); g.fill();
    g.fillStyle = '#5FF2FF'; g.beginPath(); g.arc(0, 0, 6 * u, 0, TAU); g.fill();
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(0, 0, 3.2 * u, 0, TAU); g.fill();
  }));
  out.push(ball(5.5 * u, '#4A3214', '#9A7A3C', '#D9C08A')); // gourd
  out.push(bake(14 * u, 16 * u, 7 * u, 8 * u, (g) => {        // flask: glass with green brew
    g.fillStyle = '#1F3A12'; g.beginPath(); g.arc(0, 2 * u, 5.5 * u, 0, TAU); g.fill(); g.fillRect(-2 * u, -6 * u, 4 * u, 6 * u);
    g.fillStyle = '#8BE33A'; g.beginPath(); g.arc(0, 2 * u, 4.2 * u, 0, TAU); g.fill();
    g.fillStyle = '#E8FFD0'; g.beginPath(); g.arc(-1.5 * u, 0.5 * u, 1.3 * u, 0, TAU); g.fill();
    g.fillStyle = '#8A5A2B'; g.fillRect(-2 * u, -7 * u, 4 * u, 2 * u);
  }));
  out.push(bake(10 * u, 16 * u, 5 * u, 8 * u, (g) => {        // vial
    g.fillStyle = '#26301C'; rr(g, -3.5 * u, -7 * u, 7 * u, 14 * u, 3 * u); g.fill();
    g.fillStyle = '#7CD83A'; rr(g, -2.3 * u, -3 * u, 4.6 * u, 9 * u, 2 * u); g.fill();
    g.fillStyle = '#B08A3A'; g.fillRect(-3.5 * u, -7 * u, 7 * u, 2.5 * u);
  }));
  out.push(bake(18 * u, 12 * u, 9 * u, 6 * u, (g) => {        // canister (hazard stripes)
    g.fillStyle = '#1E1E1E'; rr(g, -8 * u, -4.5 * u, 16 * u, 9 * u, 3 * u); g.fill();
    g.fillStyle = '#E8C21A'; rr(g, -7 * u, -3.5 * u, 14 * u, 7 * u, 2.5 * u); g.fill();
    g.fillStyle = '#1E1E1E'; for (let i = -2; i <= 2; i++) g.fillRect(i * 3 * u - 0.7 * u, -3.5 * u, 1.4 * u, 7 * u);
  }));
  out.push(bake(18 * u, 18 * u, 9 * u, 9 * u, (g) => {        // nanite swarm blob
    g.fillStyle = 'rgba(20,60,20,0.5)'; g.beginPath(); g.arc(0, 0, 7.5 * u, 0, TAU); g.fill();
    g.fillStyle = '#7DFF6A';
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (i % 3) * 2.2 * u; g.fillRect(Math.cos(a) * r - 1.2 * u, Math.sin(a) * r - 1.2 * u, 2.4 * u, 2.4 * u); }
  }));
  return out;
}

/** Role-coloured stand-in for a tower whose art is not loaded: a grey stone pad with a role-coloured drum. Anchor = tile centre. */
export function bakeTowerMarker(fam: Family, u: number): Spr {
  const col = ROLE[fam];
  return bake(70 * u, 76 * u, 35 * u, 46 * u, (g) => {
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.beginPath(); g.ellipse(4 * u, 4 * u, 28 * u, 20 * u, 0, 0, TAU); g.fill();
    g.fillStyle = '#8D8A84'; g.beginPath(); g.ellipse(0, 0, 27 * u, 19 * u, 0, 0, TAU); g.fill();
    g.fillStyle = '#B9B5AC'; g.beginPath(); g.ellipse(0, -3 * u, 25 * u, 16 * u, 0, 0, TAU); g.fill();
    // drum
    g.fillStyle = shade(col, -0.45); rr(g, -15 * u, -30 * u, 30 * u, 28 * u, 6 * u); g.fill();
    g.fillStyle = col; g.beginPath(); g.ellipse(0, -30 * u, 15 * u, 10 * u, 0, 0, TAU); g.fill();
    g.fillStyle = shade(col, 0.45); g.beginPath(); g.ellipse(-4 * u, -33 * u, 6 * u, 3.5 * u, 0, 0, TAU); g.fill();
    g.lineWidth = 1.5 * u; g.strokeStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(0, -30 * u, 15 * u, 10 * u, 0, 0, TAU); g.stroke();
  });
}

/** Red-team stand-in for a unit: size class 0 small, 1 medium, 2 big, 3 boss. Anchor = ground point. */
export function bakeUnitMarker(cls: number, u: number): Spr {
  const r = [6, 8.5, 12, 26][cls] * u;
  const h = [12, 16, 20, 34][cls] * u;
  return bake(r * 2 + 8 * u, h + r * 2 + 6 * u, r + 4 * u, h + r + 2 * u, (g) => {
    g.fillStyle = '#7A1712'; rr(g, -r, -h, r * 2, h, r * 0.7); g.fill();
    g.fillStyle = '#D9372A'; rr(g, -r + 1.2 * u, -h + 1.2 * u, r * 2 - 2.4 * u, h - 3 * u, r * 0.6); g.fill();
    g.fillStyle = '#FF8A70'; g.beginPath(); g.ellipse(-r * 0.25, -h + r * 0.5, r * 0.4, r * 0.3, 0, 0, TAU); g.fill();
  });
}

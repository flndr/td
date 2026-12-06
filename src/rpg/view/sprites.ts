// Small sprites the renderer paints itself with vector calls (gradients, paths), baked once per tile size at
// device resolution: glows per effect colour, smoke, flares, flames, status icons. They are drawn at or
// below their baked size (glows, which are smooth gradients, may be stretched for very large blasts).
import { makeCanvas } from './atlas';
import { TINT_LIST, type Tint } from './palette';

/** A baked sprite: the square (0, 0, d, d) of canvas c, radius r (= d / 2). */
export interface Spr { c: HTMLCanvasElement; r: number; d: number }

const TAU = Math.PI * 2;

function bake(r: number, draw: (g: CanvasRenderingContext2D, r: number) => void): Spr {
  const R = Math.ceil(r);
  const c = makeCanvas(R * 2 + 2, R * 2 + 2, true);
  const g = c.getContext('2d')!;
  g.translate(R + 1, R + 1);
  draw(g, R);
  return { c, r: R + 1, d: R * 2 + 2 };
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

function hex(h: string, a: number): string {
  const n = parseInt(h.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export class Sprites {
  /** Additive glow per tint (index Tint.g): white-hot centre falling off through the colour. */
  glow: Spr[] = [];
  /** Soft wide halo per tint (no hot centre). */
  halo: Spr[] = [];
  /** Fireball (orange) used by blasts; purple and gold variants by tint index. */
  fire: Spr[] = [];
  /** Vertical light column per tint: soft across, fading out upward (stretched lengthwise only). */
  column: HTMLCanvasElement[] = [];
  smoke: Spr;
  smokeDark: Spr;
  flare: Spr;      // 4-point white flare (crits, muzzle)
  flash6: Spr;     // 6-point white burst (muzzle flashes)
  flame: Spr;      // burning lick
  stunStar: Spr;
  coin: Spr;
  scorch: Spr;
  blob: Spr;       // soft ground shadow
  dust: Spr;

  constructor(readonly S: number) {
    const R = Math.max(24, S * 1.1);
    for (const t of TINT_LIST) {
      this.glow.push(bake(R, (g, r) => {
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, hex(t.core, 1)); gr.addColorStop(0.12, hex(t.core, 0.9)); gr.addColorStop(0.3, hex(t.main, 0.55));
        gr.addColorStop(0.6, hex(t.deep, 0.18)); gr.addColorStop(1, hex(t.deep, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      }));
      this.halo.push(bake(R, (g, r) => {
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, hex(t.main, 0.5)); gr.addColorStop(0.45, hex(t.deep, 0.22)); gr.addColorStop(1, hex(t.deep, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      }));
      this.fire.push(bake(R, (g, r) => fireball(g, r, t)));
      {
        const c = makeCanvas(128, 96, true), g = c.getContext('2d')!;
        const gx = g.createLinearGradient(0, 0, 128, 0);
        gx.addColorStop(0, hex(t.deep, 0)); gx.addColorStop(0.22, hex(t.deep, 0.35)); gx.addColorStop(0.38, hex(t.main, 0.8));
        gx.addColorStop(0.47, hex(t.core, 1)); gx.addColorStop(0.53, hex(t.core, 1)); gx.addColorStop(0.62, hex(t.main, 0.8));
        gx.addColorStop(0.78, hex(t.deep, 0.35)); gx.addColorStop(1, hex(t.deep, 0));
        g.fillStyle = gx; g.fillRect(0, 0, 128, 96);
        g.globalCompositeOperation = 'destination-in';
        const gy = g.createLinearGradient(0, 0, 0, 96);
        gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.45, 'rgba(0,0,0,0.85)'); gy.addColorStop(1, 'rgba(0,0,0,1)');
        g.fillStyle = gy; g.fillRect(0, 0, 128, 96);
        this.column.push(c);
      }
    }
    this.smoke = bake(S * 0.6, (g, r) => {
      const gr = g.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.05, 0, 0, r);
      gr.addColorStop(0, 'rgba(178,184,196,0.75)'); gr.addColorStop(0.5, 'rgba(110,116,128,0.45)'); gr.addColorStop(1, 'rgba(60,64,72,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    });
    this.smokeDark = bake(S * 0.6, (g, r) => {
      const gr = g.createRadialGradient(-r * 0.15, -r * 0.2, r * 0.05, 0, 0, r);
      gr.addColorStop(0, 'rgba(70,62,58,0.8)'); gr.addColorStop(0.55, 'rgba(40,36,34,0.5)'); gr.addColorStop(1, 'rgba(20,18,18,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    });
    this.dust = bake(S * 0.35, (g, r) => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, 'rgba(196,186,166,0.55)'); gr.addColorStop(1, 'rgba(150,140,120,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    });
    this.flare = bake(S * 0.5, (g, r) => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r * 0.35);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.35, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.95)';
      star(g, r, r * 0.06, 4, 0); g.fill();
      g.globalAlpha = 0.5; star(g, r * 0.55, r * 0.05, 4, Math.PI / 4); g.fill();
    });
    this.flash6 = bake(S * 0.45, (g, r) => {
      g.fillStyle = 'rgba(255,255,255,0.55)'; star(g, r, r * 0.3, 6, 0.3); g.fill();
      g.fillStyle = 'rgba(255,255,255,1)'; star(g, r * 0.6, r * 0.22, 6, 0.8); g.fill();
      g.beginPath(); g.arc(0, 0, r * 0.25, 0, TAU); g.fill();
    });
    this.flame = bake(S * 0.16, (g, r) => {
      const gr = g.createRadialGradient(0, r * 0.35, 0, 0, r * 0.2, r);
      gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.3, 'rgba(255,196,80,0.95)'); gr.addColorStop(0.65, 'rgba(255,100,20,0.75)'); gr.addColorStop(1, 'rgba(200,40,10,0)');
      g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.55, -r * 0.3, r * 0.75, r * 0.4, 0, r * 0.8);
      g.bezierCurveTo(-r * 0.75, r * 0.4, -r * 0.55, -r * 0.3, 0, -r); g.fill();
    });
    this.stunStar = bake(S * 0.075, (g, r) => {
      g.fillStyle = '#5A3A00'; star(g, r, r * 0.45, 5, -Math.PI / 2); g.fill();
      g.fillStyle = '#FFE14A'; star(g, r * 0.8, r * 0.36, 5, -Math.PI / 2); g.fill();
      g.fillStyle = '#FFFBD8'; g.beginPath(); g.arc(-r * 0.12, -r * 0.15, r * 0.2, 0, TAU); g.fill();
    });
    this.coin = bake(S * 0.075, (g, r) => {
      g.fillStyle = '#7A4A00'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.fillStyle = '#F7C531'; g.beginPath(); g.arc(0, 0, r * 0.82, 0, TAU); g.fill();
      g.fillStyle = '#FFF0A0'; g.beginPath(); g.arc(-r * 0.25, -r * 0.25, r * 0.32, 0, TAU); g.fill();
    });
    this.scorch = bake(S * 0.8, (g, r) => {
      const gr = g.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
      gr.addColorStop(0, 'rgba(18,12,10,0.7)'); gr.addColorStop(0.35, 'rgba(34,22,16,0.55)'); gr.addColorStop(0.7, 'rgba(50,34,24,0.22)'); gr.addColorStop(1, 'rgba(50,34,24,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      // cracks
      g.strokeStyle = 'rgba(10,6,4,0.45)'; g.lineWidth = Math.max(1, r * 0.025);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.4 * Math.sin(i * 7.1);
        g.beginPath(); g.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15);
        g.lineTo(Math.cos(a + 0.15) * r * 0.45, Math.sin(a + 0.15) * r * 0.45);
        g.lineTo(Math.cos(a - 0.05) * r * 0.7, Math.sin(a - 0.05) * r * 0.7); g.stroke();
      }
    });
    this.blob = bake(S * 0.3, (g, r) => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
      gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    });
  }
}

function fireball(g: CanvasRenderingContext2D, r: number, t: Tint): void {
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, hex(t.core, 1)); gr.addColorStop(0.2, hex(t.core, 0.95)); gr.addColorStop(0.42, hex(t.main, 0.85));
  gr.addColorStop(0.7, hex(t.deep, 0.45)); gr.addColorStop(1, hex(t.deep, 0));
  g.fillStyle = gr;
  // a lumpy outline so a blast is not a perfect disc
  g.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = (i / 28) * TAU;
    const k = 0.86 + 0.14 * Math.sin(a * 5 + 0.7) * Math.cos(a * 3 + 0.2);
    const x = Math.cos(a) * r * k, y = Math.sin(a) * r * k;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.fill();
}

/** Draw a baked sprite centred at (x, y) with radius `rad` (device px). */
export function put(g: CanvasRenderingContext2D, s: Spr, x: number, y: number, rad: number): void {
  const d = (rad / s.r) * s.d;
  g.drawImage(s.c, 0, 0, s.d, s.d, x - d / 2, y - d / 2, d, d);
}

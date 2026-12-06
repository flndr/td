// DEV ONLY: minimal stand-ins for `Fx` and `Renderer` so the UI can run before the real
// visuals exist. Loaded by main.ts only with `?fake=1` in dev builds.
import { COLS, ROWS, TOWERS, ENEMIES } from '../config';
import type { Enemy, EnemyId, FxApi, RenderState, RendererApi, TextKind, Tower, TowerEvent, TowerId, ViewState } from '../types';

const TCOL = TOWERS as unknown as Record<TowerId, { color: string }>;
const ECOL = ENEMIES as unknown as Record<EnemyId, { color: string }>;

interface Line { x0: number; y0: number; x1: number; y1: number; c: string; t: number }
interface Txt { x: number; y: number; s: string; k: TextKind; t: number }

export class FakeFx implements FxApi {
  lines: Line[] = [];
  texts: Txt[] = [];
  update(dt: number): void {
    for (const l of this.lines) l.t -= dt;
    for (const t of this.texts) { t.t -= dt; t.y -= dt * 0.6; }
    this.lines = this.lines.filter((l) => l.t > 0);
    this.texts = this.texts.filter((t) => t.t > 0);
  }
  clear(): void { this.lines = []; this.texts = []; }
  tracer(x0: number, y0: number, x1: number, y1: number, c: string): void {
    if (this.lines.length < 60) this.lines.push({ x0, y0, x1, y1, c, t: 0.08 });
  }
  beam(x0: number, y0: number, x1: number, y1: number, _w: number, c: string): void { this.tracer(x0, y0, x1, y1, c); }
  bolt(p: number[], c: string): void { if (p.length >= 4) this.tracer(p[0], p[1], p[2], p[3], c); }
  ring(): void {}
  blast(): void {}
  hit(): void {}
  death(): void {}
  spawn(): void {}
  leak(_e: Enemy): void {}
  text(x: number, y: number, s: string, k: TextKind): void { if (this.texts.length < 30) this.texts.push({ x, y, s, k, t: 0.8 }); }
  shake(): void {}
  towerEvent(_t: Tower, _k: TowerEvent): void {}
  worldAge(): void {}
  ability(): void {}
}

function glyph(g: CanvasRenderingContext2D, type: TowerId, s: number, color: string): void {
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(1.5, s * 0.08);
  g.beginPath();
  const k = s * 0.28;
  switch (type) {
    case 'shooter': g.moveTo(0, -k); g.lineTo(k, k); g.lineTo(-k, k); g.closePath(); g.fill(); break;
    case 'bombard': g.arc(0, 0, k, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(0, 0, k * 0.35, 0, Math.PI * 2); g.fill(); break;
    case 'snare': for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.moveTo(Math.cos(a) * k, Math.sin(a) * k); g.lineTo(-Math.cos(a) * k, -Math.sin(a) * k); } g.stroke(); break;
    case 'storm': g.moveTo(k * 0.2, -k); g.lineTo(-k * 0.5, k * 0.1); g.lineTo(0, k * 0.1); g.lineTo(-k * 0.2, k); g.lineTo(k * 0.5, -k * 0.1); g.lineTo(0, -k * 0.1); g.closePath(); g.fill(); break;
    case 'marksman': g.moveTo(0, -k * 1.1); g.lineTo(k * 0.4, 0); g.lineTo(0, k * 1.1); g.lineTo(-k * 0.4, 0); g.closePath(); g.fill(); break;
    case 'plague': g.moveTo(0, -k); g.quadraticCurveTo(k, k * 0.2, 0, k); g.quadraticCurveTo(-k, k * 0.2, 0, -k); g.fill(); break;
    case 'rally': g.arc(0, 0, k * 0.4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(0, 0, k, 0, Math.PI * 2); g.stroke(); break;
    case 'treasury': g.rect(-k * 0.7, -k * 0.7, k * 1.4, k * 1.4); g.stroke(); g.beginPath(); g.moveTo(0, -k * 0.4); g.lineTo(k * 0.4, 0); g.lineTo(0, k * 0.4); g.lineTo(-k * 0.4, 0); g.fill(); break;
  }
}

const SLOW = typeof location !== 'undefined' && new URLSearchParams(location.search).has('slow');

export class FakeRenderer implements RendererApi {
  tile = 0;
  /** Half a tile of margin above the grid, like the sprite renderer (BUILD.md ruling 13). */
  top = 0;
  /** With `&slow=1`: pretends the art of a run / a new world age takes 3 s to arrive. */
  loading = 0;
  private loadUntil = 0;
  private seenAge = -1;
  private g: CanvasRenderingContext2D;
  private st: RenderState | null = null;
  private dpr = 1;
  private w = 0;
  private h = 0;
  constructor(private canvas: HTMLCanvasElement, private fx: FxApi, private view: ViewState) {
    this.g = canvas.getContext('2d')!;
  }
  setState(s: RenderState): void {
    this.st = s;
    this.seenAge = s.worldAge;
    if (SLOW) this.loadUntil = performance.now() + 3000;
  }
  resize(w: number, h: number, dpr: number): void {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.tile = w / COLS;
    this.top = this.tile / 2;
  }
  draw(): void {
    const { g, st, tile: T } = this;
    if (!st || !T) return;
    if (st.worldAge !== this.seenAge) { this.seenAge = st.worldAge; if (SLOW) this.loadUntil = performance.now() + 3000; }
    this.loading = performance.now() < this.loadUntil ? 4 : 0;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = ['#0b1a10', '#1a160b', '#14141a', '#1a1010', '#0e1420', '#081a1e'][st.worldAge] ?? '#070a18';
    g.fillRect(0, 0, this.w, this.h);
    g.translate(0, this.top);
    g.strokeStyle = '#121735';
    g.lineWidth = 1;
    g.beginPath();
    for (let c = 1; c < COLS; c++) { g.moveTo(c * T + 0.5, 0); g.lineTo(c * T + 0.5, ROWS * T); }
    for (let r = 1; r < ROWS; r++) { g.moveTo(0, r * T + 0.5); g.lineTo(COLS * T, r * T + 0.5); }
    g.stroke();
    const p = st.path;
    g.lineJoin = 'round';
    for (const [w, c] of [[0.95, '#29E0FF'], [0.86, '#0a0d1d']] as const) {
      g.strokeStyle = c; g.lineWidth = w * T; g.beginPath();
      for (let i = 0; i < p.n; i += 4) { const x = p.px[i] * T, y = p.py[i] * T; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    const sel = this.view.selected;
    if (sel) {
      g.strokeStyle = TCOL[sel.type].color; g.globalAlpha = 0.5; g.lineWidth = 1.5;
      g.beginPath(); g.arc(sel.x * T, sel.y * T, sel.s.range * T, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    }
    for (const t of st.towers) {
      this.towerAt(t.type, t.x * T, t.y * T, T, t === sel);
      // age pips under the tower, "!" for a banked pick
      g.fillStyle = '#fff';
      for (let i = 0; i <= t.age; i++) g.fillRect(t.x * T - T * 0.3 + i * T * 0.11, t.y * T + T * 0.36, T * 0.07, T * 0.07);
      if (t.pendingPicks > 0) {
        g.font = `700 ${Math.round(T * 0.4)}px system-ui`; g.textAlign = 'center';
        g.fillText('!', t.x * T + T * 0.38, t.y * T - T * 0.2);
      }
    }
    for (const e of st.enemies) {
      if (!e.alive) continue;
      g.fillStyle = e.flash > 0.5 ? '#fff' : ECOL[e.type].color;
      g.beginPath(); g.arc(e.x * T, e.y * T, Math.max(2, e.r * T), 0, Math.PI * 2); g.fill();
    }
    const fx = this.fx as FakeFx;
    if (fx.lines) {
      for (const l of fx.lines) {
        g.strokeStyle = l.c; g.lineWidth = 1.5; g.beginPath(); g.moveTo(l.x0 * T, l.y0 * T); g.lineTo(l.x1 * T, l.y1 * T); g.stroke();
      }
      g.font = `700 ${Math.round(T * 0.32)}px 'Chakra Petch', system-ui`; g.textAlign = 'center';
      for (const t of fx.texts) { g.fillStyle = t.k === 'gold' ? '#FFD23F' : '#fff'; g.fillText(t.s, t.x * T, t.y * T); }
    }
    const gh = this.view.ghost;
    if (gh) {
      g.globalAlpha = 0.6;
      g.fillStyle = gh.ok ? 'rgba(41,224,255,0.25)' : 'rgba(255,60,90,0.35)';
      g.fillRect(gh.c * T, gh.r * T, T, T);
      this.towerAt(gh.type, (gh.c + 0.5) * T, (gh.r + 0.5) * T, T, false);
      g.globalAlpha = 1;
    }
  }
  private towerAt(type: TowerId, x: number, y: number, T: number, hi: boolean): void {
    const g = this.g;
    const col = TCOL[type].color;
    g.save(); g.translate(x, y);
    g.fillStyle = '#0D1124'; g.strokeStyle = col; g.lineWidth = hi ? 2.5 : 1.5;
    const s = T * 0.8;
    g.beginPath(); g.roundRect(-s / 2, -s / 2, s, s, s * 0.22); g.fill(); g.stroke();
    glyph(g, type, T * 0.8, col);
    g.restore();
  }
  towerIcon(type: TowerId, size: number, _age?: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = size * 2;
    const g = c.getContext('2d')!;
    g.scale(2, 2); g.translate(size / 2, size / 2);
    glyph(g, type, size * 1.2, TCOL[type].color);
    return c;
  }
  enemyIcon(type: EnemyId, size: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = size * 2;
    const g = c.getContext('2d')!;
    g.scale(2, 2);
    g.fillStyle = ECOL[type].color;
    g.beginPath(); g.arc(size / 2, size / 2, size * (type === 'boss' ? 0.45 : 0.3), 0, Math.PI * 2); g.fill();
    return c;
  }
}

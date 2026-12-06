// Battlefield renderer. Draws a RenderState + the Fx contents + the ViewState onto one canvas.
// Per frame it only drawImage()s cached sprites (sprites.ts), uses 'lighter' for light, and a
// handful of cheap strokes for beams/bolts/rings. The static board is pre-rendered per resize.
import type { RendererApi, RenderState, ViewState, TowerId, EnemyId, Tower, Path, PathPoint, FxApi } from './types';
import { COLS, ROWS, TOWERS } from './config';
import {
  TAU, TOWER_COLOR, ENEMY_COLOR, ENEMY_R, PYLONS, type Sprite, type EnemySprites,
  glow, streak, rgba, mix, makeCanvas, releaseCanvas, releaseSprite, releaseEnemySprites, mulberry32, bake,
  towerBase, towerHead, coin, enemySprites, chevron, trail,
} from './sprites';
import { Fx, P_SPARK, P_EMBER, P_HOT, P_SCORCH, MAX_PARTICLES, MAX_LINES, MAX_RINGS, MAX_LIGHTS, MAX_TEXTS, BOLT_PTS } from './fx';

const TOWER_IDS: TowerId[] = ['shooter', 'bombard', 'snare', 'storm', 'marksman', 'plague', 'rally', 'treasury'];
const ENEMY_IDS: EnemyId[] = ['mite', 'runner', 'swarmling', 'brute', 'shield', 'splitter', 'healer', 'boss'];
const TIX: Record<TowerId, number> = { shooter: 0, bombard: 1, snare: 2, storm: 3, marksman: 4, plague: 5, rally: 6, treasury: 7 };
const MAXT = 7; // tiers with distinct art (Mk I..VII)
const GATE = '#FF9F43';
const CORE_STEPS = 8;
const TOWER_POOL = 1.15;
const MAX_BARS = 10;
const DASH_SEL = [0.22, 0.14], DASH_GUIDE = [0.12, 0.1], DASH_GHOST = [0.18, 0.12], NO_DASH: number[] = [];
const FONT = "'Chakra Petch', system-ui, sans-serif";

const FALLBACK_RANGE: Record<TowerId, number> = { shooter: 2.4, bombard: 3, snare: 1.8, storm: 2.3, marksman: 5, plague: 2.6, rally: 1.8, treasury: 0 };
function baseRange(type: TowerId): number {
  const d = (TOWERS as unknown as Record<string, { base?: { range?: number } } | undefined>)[type];
  return d?.base?.range ?? FALLBACK_RANGE[type];
}

// Per-size sprite caches. Arrays indexed by type*MAXT+tier so per-frame lookups allocate nothing.
class Bank {
  base: (Sprite | undefined)[] = [];
  head: (Sprite | undefined)[] = [];
  coins: (Sprite | undefined)[] = [];
  enemies: Partial<Record<EnemyId, EnemySprites>> = {};
  trails = new Map<string, Sprite>();
  private _chev?: Sprite; private _puddle?: Sprite; private _shadow?: Sprite;
  constructor(readonly S: number) {}
  // returns every canvas this bank baked to the recycle pool
  release(): void {
    for (const s of this.base) releaseSprite(s);
    for (const s of this.head) releaseSprite(s);
    for (const s of this.coins) releaseSprite(s);
    for (const k in this.enemies) releaseEnemySprites(this.enemies[k as EnemyId]);
    for (const s of this.trails.values()) releaseSprite(s);
    releaseSprite(this._chev); releaseSprite(this._puddle); releaseSprite(this._shadow);
    this.base = []; this.head = []; this.coins = []; this.enemies = {}; this.trails.clear();
    this._chev = this._puddle = this._shadow = undefined;
  }
  towerBase(t: TowerId, tier: number): Sprite {
    const k = TIX[t] * MAXT + Math.min(tier, MAXT - 1);
    return this.base[k] ??= towerBase(t, Math.min(tier, MAXT - 1), this.S);
  }
  towerHead(t: TowerId, tier: number): Sprite {
    const k = TIX[t] * MAXT + Math.min(tier, MAXT - 1);
    return this.head[k] ??= towerHead(t, Math.min(tier, MAXT - 1), this.S);
  }
  coin(tier: number): Sprite {
    const k = Math.min(tier, MAXT - 1);
    return this.coins[k] ??= coin(k, this.S);
  }
  enemy(t: EnemyId): EnemySprites {
    return this.enemies[t] ??= enemySprites(t, this.S);
  }
  trail(color: string): Sprite {
    let s = this.trails.get(color);
    if (!s) { s = trail(color, this.S); this.trails.set(color, s); }
    return s;
  }
  get chev() { return this._chev ??= chevron(this.S); }
  get shadow() {
    return this._shadow ??= bake(1, Math.min(this.S, 64), (g) => {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 0.5);
      gr.addColorStop(0, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(-0.5, -0.5, 1, 1);
    });
  }
  // Plague puddle body, unit radius 1.
  get puddle() {
    return this._puddle ??= bake(2.4, this.S * 0.6, (g, px) => {
      const rnd = mulberry32(99);
      g.beginPath();
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * TAU;
        const r = 0.85 + 0.1 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7) + rnd() * 0.03;
        if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.closePath();
      const gr = g.createRadialGradient(-0.2, -0.2, 0, 0, 0, 1);
      gr.addColorStop(0, 'rgba(120,220,40,0.55)'); gr.addColorStop(0.7, 'rgba(40,110,10,0.6)'); gr.addColorStop(1, 'rgba(160,255,80,0.8)');
      g.fillStyle = gr; g.fill();
      g.save(); g.shadowColor = '#9BFF3D'; g.shadowBlur = 0.1 * px;
      g.strokeStyle = 'rgba(190,255,120,0.8)'; g.lineWidth = 0.05; g.stroke();
      g.restore();
    });
  }
}

// One reusable canvas per floating-text slot: a new number re-renders into its slot's canvas
// (grown, never shrunk) instead of allocating a canvas, so text creates no canvas churn.
interface TextSlot { c: HTMLCanvasElement; g: CanvasRenderingContext2D; w: number; h: number; str: string; kind: string; color: string }

export class Renderer implements RendererApi {
  tile = 36;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private S = 36; // device px per tile
  private W = 360; private H = 504;
  private state: RenderState | null = null;
  private board: HTMLCanvasElement | null = null;
  private boardKey = 0;
  private sized = false;
  private barIx = new Int32Array(MAX_BARS);
  private bank: Bank;
  private iconBanks = new Map<number, Bank>();
  private pt: PathPoint = { x: 0, y: 0, hx: 0, hy: 0 };
  // per-colour-index sprite caches
  private cSoft: Sprite[] = []; private cHot: Sprite[] = []; private cPool: Sprite[] = []; private cStreak: HTMLCanvasElement[] = []; private cTPool: Sprite[] = [];
  // text sprites
  private textSlots: TextSlot[] = [];
  private vignette: HTMLCanvasElement;
  private flash: HTMLCanvasElement;
  private coreCols: string[] = [];
  private ghostT = { type: 'shooter' as TowerId, tier: 0, angle: -Math.PI / 2, recoil: 0, id: 0 };

  private fx: Fx;

  // fx must be the Fx from fx.ts (typed as FxApi so the shell can stay implementation-agnostic).
  constructor(private canvas: HTMLCanvasElement, fx: FxApi, private view: ViewState) {
    this.fx = fx as Fx;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.bank = new Bank(this.S);
    for (let i = 0; i < CORE_STEPS; i++) {
      const t = i / (CORE_STEPS - 1);
      this.coreCols.push(t < 0.5 ? mix('#29E0FF', '#C77DFF', t * 2) : mix('#C77DFF', '#FF2E4A', (t - 0.5) * 2));
    }
    this.vignette = makeCanvas(64, 90);
    {
      const g = this.vignette.getContext('2d')!;
      const gr = g.createRadialGradient(32, 45, 20, 32, 45, 58);
      gr.addColorStop(0, 'rgba(255,30,60,0)'); gr.addColorStop(1, 'rgba(255,30,60,0.9)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 90);
    }
    // Floating-text sprites drawn before the web font arrived use the fallback font; re-bake them
    // once fonts finish loading so the board matches the DOM.
    try {
      const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
      if (fonts) {
        const drop = () => this.dropTexts();
        fonts.addEventListener?.('loadingdone', drop);
        fonts.ready?.then(drop, () => {});
      }
    } catch { /* no FontFaceSet: keep the fallback-font sprites */ }
    this.flash = makeCanvas(64, 90);
    {
      const g = this.flash.getContext('2d')!;
      const gr = g.createRadialGradient(32, 45, 0, 32, 45, 60);
      gr.addColorStop(0, 'rgba(255,220,230,0.9)'); gr.addColorStop(1, 'rgba(255,60,100,0.5)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 90);
    }
  }

  // forces every live text to re-render (new font or new size); keeps the canvases
  private dropTexts(): void {
    for (const t of this.textSlots) t.str = '\u0000';
  }

  setState(state: RenderState): void {
    this.state = state;
    this.boardKey = 0;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    // keep the board's COLS:ROWS aspect, fitting inside the given box
    const tile = Math.max(4, Math.min(cssW / COLS, cssH / ROWS));
    const d = Math.min(Math.max(dpr || 1, 1), 2);
    const w = tile * COLS, h = tile * ROWS;
    const W = Math.round(w * d), H = Math.round(h * d);
    this.tile = tile;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    // Mobile Safari fires resize whenever its toolbars move: if the pixel size is unchanged,
    // keep every cache (setting canvas.width would also needlessly clear the backing store).
    if (this.sized && W === this.W && H === this.H && d === this.dpr) return;
    this.sized = true;
    this.dpr = d;
    this.W = W;
    this.H = H;
    this.S = W / COLS;
    this.canvas.width = W;
    this.canvas.height = H;
    // size-dependent sprites go back to the recycle pool and are re-baked lazily into it
    this.bank.release();
    this.bank = new Bank(this.S);
    for (const s of this.cTPool) releaseSprite(s);
    this.cTPool = [];
    this.dropTexts();
    this.boardKey = 0;
  }

  // ---------- sprite lookups by fx colour index ----------
  private soft(ci: number): Sprite { return this.cSoft[ci] ??= glow(this.fx.colors[ci], 'soft'); }
  private hot(ci: number): Sprite { return this.cHot[ci] ??= glow(this.fx.colors[ci], 'hot'); }
  private pool(ci: number): Sprite { return this.cPool[ci] ??= glow(this.fx.colors[ci], 'pool'); }
  // tower light pool baked at native pixel size (radius TOWER_POOL tiles) so it blits 1:1
  private tpool(ci: number): Sprite {
    let s = this.cTPool[ci];
    if (!s) {
      const col = this.fx.colors[ci];
      s = bake(TOWER_POOL * 2, this.S, (g) => {
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, TOWER_POOL);
        gr.addColorStop(0, rgba(col, 0.55)); gr.addColorStop(0.25, rgba(col, 0.32)); gr.addColorStop(0.55, rgba(col, 0.11)); gr.addColorStop(1, rgba(col, 0));
        g.fillStyle = gr; g.fillRect(-TOWER_POOL, -TOWER_POOL, TOWER_POOL * 2, TOWER_POOL * 2);
      });
      this.cTPool[ci] = s;
    }
    return s;
  }
  private streakOf(ci: number): HTMLCanvasElement { return this.cStreak[ci] ??= streak(this.fx.colors[ci]); }

  // ---------- frame ----------

  draw(nowMs: number): void {
    const ctx = this.ctx;
    const st = this.state;
    const fx = this.fx;
    const low = this.view.quality === 'low';
    fx.low = low;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!st) { ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, this.W, this.H); return; }

    const key = this.W * 4 + this.H * 65536 + (low ? 1 : 2);
    if (key !== this.boardKey || !this.board) {
      this.board = buildBoard(this.board, st.path, this.W, this.H, this.S, low);
      this.boardKey = key;
    }
    const S = this.S;
    let ox = 0, oy = 0;
    if (fx.shakeAmt > 0.01) {
      const a = fx.shakeAmt * fx.shakeAmt * 0.16 * S;
      ox = (Math.random() * 2 - 1) * a;
      oy = (Math.random() * 2 - 1) * a;
      ctx.fillStyle = '#04050a';
      ctx.fillRect(0, 0, this.W, this.H);
    }
    ctx.drawImage(this.board, ox, oy);
    const now = nowMs / 1000;
    const time = st.time;

    // ---- floor light: lane chevrons, gate, reactor, tower pools, fx lights, plague pools ----
    ctx.globalCompositeOperation = 'lighter';
    ctx.setTransform(S, 0, 0, S, ox, oy);
    this.drawChevrons(st.path, time, ox, oy);
    ctx.setTransform(S, 0, 0, S, ox, oy);
    this.drawGateLight(now);
    const lifeFrac = st.maxLives > 0 ? Math.max(0, Math.min(1, st.lives / st.maxLives)) : 1;
    const coreCi = fx.color(this.coreCols[Math.round((1 - lifeFrac) * (CORE_STEPS - 1))]);
    const cx = coreX(st.path), cy = ROWS - 0.48;
    let coreI = 0.75 + 0.15 * Math.sin(now * 2.2) + fx.leakFlash * 0.9;
    if (lifeFrac < 0.4) coreI *= 0.55 + 0.45 * Math.random();
    if (st.over) coreI *= 0.3;
    this.spr(this.pool(coreCi), cx, cy, 2.0 + fx.leakFlash, coreI * 0.8);

    if (!low) {
      for (const t of st.towers) {
        const tf = fx.towers.get(t.id);
        let k = 0.38 + t.tier * 0.04;
        if (tf) {
          const ff = 1 - (fx.time - tf.fire) / 0.18;
          if (ff > 0) k += ff * 0.35;
          const tt = 1 - (fx.time - tf.tier) / 0.8;
          if (tt > 0) k += tt * 0.9;
        }
        if (t.type === 'marksman') k += t.charge * 0.2;
        this.spr(this.tpool(fx.color(t.def.color)), t.x, t.y, TOWER_POOL, Math.min(1, k));
      }
    }
    for (let i = 0; i < MAX_LIGHTS; i++) {
      if (!fx.gAlive[i]) continue;
      const f = fx.gLife[i] / fx.gMax[i];
      this.spr(this.pool(fx.gCol[i]), fx.gx[i], fx.gy[i], fx.gR[i], Math.min(1, f * fx.gI[i] * (low ? 0.7 : 1)));
    }
    // plague pools
    const plagueCi = fx.color(TOWER_COLOR.plague);
    for (let i = 0; i < st.zones.length; i++) {
      const z = st.zones[i];
      const a = zoneAlpha(z.born, z.until, time);
      if (a <= 0) continue;
      this.spr(this.pool(plagueCi), z.x, z.y, z.r * 1.5, a * 0.55);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < st.zones.length; i++) {
      const z = st.zones[i];
      const a = zoneAlpha(z.born, z.until, time);
      if (a <= 0) continue;
      const pr = z.r * (0.92 + 0.05 * Math.sin(time * 2 + i));
      this.spr(this.bank.puddle, z.x, z.y, pr, a * 0.75);
    }
    if (st.zones.length) {
      ctx.globalCompositeOperation = 'lighter';
      const hs = this.hot(plagueCi);
      for (let i = 0; i < st.zones.length; i++) {
        const z = st.zones[i];
        const a = zoneAlpha(z.born, z.until, time);
        if (a <= 0) continue;
        for (let k = 0; k < 4; k++) {
          const ph = (time * 0.9 + k * 0.27 + i * 0.13) % 1;
          const ang = k * 2.4 + i * 1.7 + Math.floor(time * 0.9 + k * 0.27 + i * 0.13) * 1.3;
          const rr = z.r * 0.55 * ((k * 0.37 + i * 0.21) % 1);
          this.spr(hs, z.x + Math.cos(ang) * rr, z.y + Math.sin(ang) * rr, 0.05 + ph * 0.07, (1 - ph) * a * 0.8);
        }
      }
    }

    // reactor core body
    ctx.globalCompositeOperation = 'lighter';
    this.drawCore(cx, cy, coreCi, coreI, now, lifeFrac);

    // selection range disc on the floor
    const sel = this.view.selected;
    if (sel && st.towers.indexOf(sel) >= 0 && sel.s.range > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.setTransform(S, 0, 0, S, ox, oy);
      ctx.beginPath();
      ctx.arc(sel.x, sel.y, sel.s.range, 0, TAU);
      ctx.fillStyle = rgba(sel.def.color, 0.08);
      ctx.fill();
    }

    // ---- enemies ----
    this.drawEnemies(st, time, now, ox, oy, low);

    // ---- towers ----
    this.drawTowers(st, time, now, ox, oy, low);

    // ---- shells in flight ----
    this.drawShells(st, time, ox, oy);

    // ---- effects ----
    this.drawFx(ox, oy, low);

    // ---- interface ----
    this.drawInterface(st, now, ox, oy);

    // ---- screen flashes ----
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    if (fx.leakFlash > 0.02) {
      ctx.globalAlpha = fx.leakFlash * 0.55;
      ctx.drawImage(this.vignette, 0, 0, this.W, this.H);
    }
    if (fx.bossFlash > 0.02) {
      ctx.globalAlpha = fx.bossFlash * 0.3;
      ctx.drawImage(this.flash, 0, 0, this.W, this.H);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (st.over) {
      ctx.fillStyle = 'rgba(4,5,12,0.45)';
      ctx.fillRect(0, 0, this.W, this.H);
    }
  }

  // Draw a centred sprite at (x, y) tiles with radius r tiles (sprite h maps to r). Base transform must be active.
  private spr(s: Sprite, x: number, y: number, r: number, a: number) {
    if (a <= 0.003) return;
    const ctx = this.ctx;
    ctx.globalAlpha = a > 1 ? 1 : a;
    ctx.drawImage(s.c, x - r, y - r, r * 2, r * 2);
  }

  // Draw a sprite rotated by `ang` around (x, y), scale k relative to its baked size.
  private rot(s: Sprite, x: number, y: number, ang: number, k: number, ox: number, oy: number) {
    const S = this.S * k;
    const c = Math.cos(ang) * S, n = Math.sin(ang) * S;
    this.ctx.setTransform(c, n, -n, c, ox + x * this.S, oy + y * this.S);
    this.ctx.drawImage(s.c, -s.h, -s.h, s.h * 2, s.h * 2);
  }

  private drawChevrons(path: Path, time: number, ox: number, oy: number) {
    const ctx = this.ctx;
    const S = this.S;
    const ch = this.bank.chev;
    const gap = 0.8;
    const off = (time * 0.9) % gap;
    ctx.globalAlpha = 0.16;
    for (let d = off; d < path.len; d += gap) {
      const p = path.at(d, 0, this.pt);
      if (p.y < -0.3 || p.y > ROWS + 0.3) continue;
      const c = p.hx * S, n = p.hy * S;
      ctx.setTransform(c, n, -n, c, ox + p.x * S, oy + p.y * S);
      ctx.drawImage(ch.c, -ch.h, -ch.h, ch.h * 2, ch.h * 2);
    }
    ctx.globalAlpha = 1;
  }

  private drawGateLight(now: number) {
    const gx = this.state ? gateX(this.state.path) : 1.5;
    const ci = this.fx.color(GATE);
    const f = 0.7 + 0.2 * Math.sin(now * 3.1) + 0.1 * Math.sin(now * 11.3);
    this.spr(this.pool(ci), gx, 0.3, 1.9, f);
    this.spr(this.pool(ci), gx, 0.2, 1.0, f);
    this.spr(this.soft(ci), gx, 0.15, 0.6, f * 0.6);
    this.spr(this.hot(ci), gx - 0.47, 0.1, 0.16, f);
    this.spr(this.hot(ci), gx + 0.47, 0.1, 0.16, f);
    // energy curtain
    const ctx = this.ctx;
    ctx.globalAlpha = 0.35 * f;
    ctx.fillStyle = GATE;
    for (let i = 0; i < 3; i++) {
      const y = 0.06 + ((now * 0.8 + i / 3) % 1) * 0.22;
      ctx.fillRect(gx - 0.42, y, 0.84, 0.012);
    }
    ctx.globalAlpha = 1;
  }

  private drawCore(cx: number, cy: number, ci: number, I: number, now: number, life: number) {
    const ctx = this.ctx;
    const col = this.fx.colors[ci];
    this.spr(this.soft(ci), cx, cy, 0.62 + this.fx.leakFlash * 0.4, Math.min(1, I));
    this.spr(this.hot(ci), cx, cy, 0.3 + 0.03 * Math.sin(now * 5) + this.fx.leakFlash * 0.25, Math.min(1, I + 0.2));
    // rotating containment arcs
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.035;
    ctx.globalAlpha = 0.75 * Math.min(1, I + 0.2);
    const spin = now * (0.8 + (1 - life) * 2.5);
    for (let k = 0; k < 3; k++) {
      const a = spin + (k * TAU) / 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.36, a, a + 1.3);
      ctx.stroke();
    }
    ctx.lineWidth = 0.018;
    for (let k = 0; k < 4; k++) {
      const a = -spin * 1.6 + (k * TAU) / 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 0.22, a, a + 0.9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawEnemies(st: RenderState, time: number, now: number, ox: number, oy: number, low: boolean) {
    const ctx = this.ctx;
    const S = this.S;
    const es = st.enemies;
    const n = es.length;
    const bank = this.bank;
    ctx.setTransform(S, 0, 0, S, ox, oy);
    // additive halos (+ runner trails, poison shimmer, healer pulses)
    ctx.globalCompositeOperation = 'lighter';
    const swarmA = n > 150 ? 0.32 : 0.4;
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const sp = bank.enemy(e.type);
      const big = e.r > 0.16;
      let hr = sp.halo.h * (e.r / sp.r);
      let a = big ? 0.5 : swarmA;
      if (e.type === 'healer') { const p = 0.5 + 0.5 * Math.sin(time * 4 + e.id); a += p * 0.45; }
      if (e.boss) a = 0.7;
      if (sp.combo) { this.spr(sp.combo, e.x, e.y, hr, 0.9); continue; }
      this.spr(sp.halo, e.x, e.y, hr, a);
    }
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive || e.type !== 'runner') continue;
      const tr = bank.trail(e.def.color);
      const c = e.hx * S, s = e.hy * S;
      ctx.setTransform(c, s, -s, c, ox + e.x * S, oy + e.y * S);
      ctx.drawImage(tr.c, -tr.h, -tr.h, tr.h * 2, tr.h * 2);
    }
    ctx.setTransform(S, 0, 0, S, ox, oy);
    // per-state overlays: per-type sprites baked at exact size, so each is one 1:1 blit
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive || e.poisonUntil <= time || e.poison <= 0) continue;
      const ps = bank.enemy(e.type).poison;
      const h = ps.h * (e.r / ENEMY_R[e.type]);
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(now * 13 + e.id * 1.7);
      ctx.drawImage(ps.c, e.x - h, e.y - h, h * 2, h * 2);
    }
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive || e.shield <= 0 || e.maxShield <= 0) continue;
      const sh = bank.enemy(e.type).shieldS;
      const f = Math.min(1, e.shield / e.maxShield);
      const h = sh.h * (e.r / ENEMY_R[e.type]);
      ctx.globalAlpha = (0.35 + 0.65 * f) * (0.85 + 0.15 * Math.sin(now * 6 + e.id));
      ctx.drawImage(sh.c, e.x - h, e.y - h, h * 2, h * 2);
    }

    // solid bodies
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const sp = bank.enemy(e.type);
      const k = e.r / sp.r;
      const b = sp.body;
      let ang = 0;
      let rotd = false;
      switch (e.type) {
        case 'runner': case 'brute': ang = Math.atan2(e.hy, e.hx); rotd = true; break;
        case 'splitter': ang = time * 0.8 + e.id; rotd = true; break;
        case 'boss': ang = time * 0.5; rotd = true; break;
        case 'shield': ang = Math.atan2(e.hy, e.hx) + Math.PI / 2; rotd = true; break;
      }
      const frozen = e.frozenUntil > time;
      const slowed = !frozen && e.slowUntil > time && e.slow > 0;
      if (sp.combo && !frozen && !slowed && e.flash <= 0.05) continue; // already drawn in the additive pass
      if (rotd) {
        const c = Math.cos(ang) * S * k, s = Math.sin(ang) * S * k;
        ctx.setTransform(c, s, -s, c, ox + e.x * S, oy + e.y * S);
        ctx.drawImage(b.c, -b.h, -b.h, b.h * 2, b.h * 2);
        if (e.boss && sp.extra) {
          const a2 = -time * 1.1;
          const c2 = Math.cos(a2) * S * k, s2 = Math.sin(a2) * S * k;
          ctx.setTransform(c2, s2, -s2, c2, ox + e.x * S, oy + e.y * S);
          ctx.drawImage(sp.extra.c, -sp.extra.h, -sp.extra.h, sp.extra.h * 2, sp.extra.h * 2);
          ctx.setTransform(c, s, -s, c, ox + e.x * S, oy + e.y * S);
        }
        if (slowed || frozen) { ctx.globalAlpha = frozen ? 0.6 : 0.42; ctx.drawImage(sp.ice.c, -b.h, -b.h, b.h * 2, b.h * 2); }
        if (e.flash > 0.05) { ctx.globalAlpha = Math.min(1, e.flash); ctx.drawImage(sp.white.c, -b.h, -b.h, b.h * 2, b.h * 2); }
        ctx.globalAlpha = 1;
        ctx.setTransform(S, 0, 0, S, ox, oy);
      } else {
        const h = b.h * k;
        ctx.drawImage(b.c, e.x - h, e.y - h, h * 2, h * 2);
        if (slowed || frozen) { ctx.globalAlpha = frozen ? 0.6 : 0.42; ctx.drawImage(sp.ice.c, e.x - h, e.y - h, h * 2, h * 2); }
        if (e.flash > 0.05) { ctx.globalAlpha = Math.min(1, e.flash); ctx.drawImage(sp.white.c, e.x - h, e.y - h, h * 2, h * 2); }
        ctx.globalAlpha = 1;
      }
      if (frozen) {
        const sh = sp.shell;
        const h = sh.h * k;
        ctx.globalAlpha = 0.85;
        ctx.drawImage(sh.c, e.x - h, e.y - h, h * 2, h * 2);
        ctx.globalAlpha = 1;
      }
    }

    // health bars: only the damaged large enemies nearest the exit (stacked bars of a whole
    // brute column read as a pile of orange lines). Top-N by distance, no allocation.
    const top = this.barIx;
    let nb = 0;
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive || e.boss || e.r < 0.16 || e.hp >= e.maxHp) continue;
      if (nb === MAX_BARS && es[top[nb - 1]].d >= e.d) continue;
      let j = nb < MAX_BARS ? nb++ : nb - 1;
      while (j > 0 && es[top[j - 1]].d < e.d) { top[j] = top[j - 1]; j--; }
      top[j] = i;
    }
    ctx.fillStyle = 'rgba(8,4,10,0.85)';
    for (let q = 0; q < nb; q++) {
      const e = es[top[q]];
      ctx.fillRect(e.x - e.r - 0.02, e.y - e.r - 0.13, e.r * 2 + 0.04, 0.07);
    }
    for (let q = 0; q < nb; q++) {
      const e = es[top[q]];
      const f = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = f > 0.5 ? '#FFB347' : f > 0.25 ? '#FF7A3D' : '#FF3D5A';
      ctx.fillRect(e.x - e.r, e.y - e.r - 0.115, e.r * 2 * f, 0.04);
    }
    // boss health arcs
    for (let i = 0; i < n; i++) {
      const e = es[i];
      if (!e.alive || !e.boss) continue;
      const f = Math.max(0, e.hp / e.maxHp);
      const R = e.r * 1.35;
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = 'rgba(20,4,10,0.85)';
      ctx.beginPath(); ctx.arc(e.x, e.y, R, -Math.PI / 2, -Math.PI / 2 + TAU); ctx.stroke();
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = '#FF3D6A';
      ctx.beginPath(); ctx.arc(e.x, e.y, R, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      if (e.shield > 0 && e.maxShield > 0) {
        ctx.strokeStyle = '#FFD6A0';
        ctx.lineWidth = 0.025;
        ctx.beginPath(); ctx.arc(e.x, e.y, R + 0.07, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, e.shield / e.maxShield)); ctx.stroke();
      }
    }
    void low;
  }

  private drawTowers(st: RenderState, time: number, now: number, ox: number, oy: number, low: boolean) {
    const ctx = this.ctx;
    const S = this.S;
    const fx = this.fx;
    const bank = this.bank;
    const ts = st.towers;
    ctx.globalCompositeOperation = 'source-over';
    // pass 1: bodies
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const k = this.towerScale(t, time);
      const base = bank.towerBase(t.type, t.tier);
      ctx.globalAlpha = 1;
      this.rot(base, t.x, t.y, 0, k, ox, oy);
      this.drawHead(t, t.x, t.y, k, time, ox, oy);
    }
    // sold towers collapse
    for (const s of fx.sells) {
      if (!s.alive) continue;
      const p = s.t / 0.35;
      const k = Math.max(0.01, 1 - p * p);
      ctx.globalAlpha = 1 - p;
      this.rot(bank.towerBase(s.type, s.tier), s.x, s.y, p * 2, k, ox, oy);
      this.rot(bank.towerHead(s.type, s.tier), s.x, s.y, s.angle + p * 3, k, ox, oy);
    }
    ctx.globalAlpha = 1;

    // pass 2: additive light on the towers
    ctx.globalCompositeOperation = 'lighter';
    ctx.setTransform(S, 0, 0, S, ox, oy);
    const storm = fx.color(TOWER_COLOR.storm);
    let anyTesla = false;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const ci = fx.color(t.def.color);
      const tf = fx.towers.get(t.id);
      const k = this.towerScale(t, time);
      const hs = this.hot(ci);
      const tierX = t.tier;
      switch (t.type) {
        case 'shooter': {
          if (t.recoil > 0.05) {
            const L = 0.47 + tierX * 0.012;
            this.spr(hs, t.x + Math.cos(t.angle) * L, t.y + Math.sin(t.angle) * L, 0.2 * t.recoil, t.recoil);
          }
          break;
        }
        case 'bombard': {
          const p = 0.6 + 0.4 * Math.sin(now * 3 + t.id);
          this.spr(hs, t.x, t.y, 0.14 + tierX * 0.012 + t.recoil * 0.12, 0.5 + 0.3 * p + t.recoil * 0.5);
          break;
        }
        case 'snare': {
          const p = 0.5 + 0.5 * Math.sin(now * 2.3 + t.id);
          this.spr(this.soft(ci), t.x, t.y, 0.42 + tierX * 0.02, 0.18 + 0.18 * p);
          // glints running along the arms
          const ang = time * 0.6 + t.id;
          for (let a = 0; a < 3; a++) {
            const aa = ang + (a * TAU) / 3 + Math.PI / 3 * Math.floor(now * 0.7 + a);
            const rr = 0.12 + ((now * 0.7 + a * 0.33) % 1) * 0.25;
            this.spr(hs, t.x + Math.cos(aa) * rr, t.y + Math.sin(aa) * rr, 0.05, 0.7);
          }
          break;
        }
        case 'storm': {
          anyTesla = true;
          const p = 0.6 + 0.4 * Math.sin(now * 9 + t.id);
          this.spr(hs, t.x, t.y, (0.22 + tierX * 0.015) * p + t.recoil * 0.12, 0.85);
          break;
        }
        case 'marksman': {
          const c = t.charge;
          const ca = Math.cos(t.angle), sa = Math.sin(t.angle);
          const L = 0.78 + tierX * 0.012;
          for (let q = 1; q <= 4; q++) {
            const f = q / 4;
            const vis = Math.max(0, Math.min(1, c * 1.25 - (1 - f) * 0.6));
            if (vis <= 0) continue;
            this.spr(hs, t.x + ca * L * f, t.y + sa * L * f, 0.06 + 0.05 * vis, vis * 0.9);
          }
          if (c > 0.85) this.spr(hs, t.x + ca * L, t.y + sa * L, 0.12 + 0.1 * Math.sin(now * 30), (c - 0.85) * 6);
          if (t.recoil > 0.05) this.spr(hs, t.x + ca * L, t.y + sa * L, 0.3 * t.recoil, t.recoil);
          break;
        }
        case 'plague': {
          const R = 0.19 + Math.min(tierX, 6) * 0.012;
          for (let b = 0; b < 3; b++) {
            const ph = (time * 0.8 + b * 0.33 + t.id * 0.1) % 1;
            const aa = b * 2.1 + t.id;
            const rr = R * 0.6 * (1 - ph);
            this.spr(hs, t.x + Math.cos(aa) * rr, t.y + Math.sin(aa) * rr - ph * 0.04, 0.025 + ph * 0.035, 0.6 * (1 - ph));
          }
          if (t.recoil > 0.05) this.spr(this.soft(ci), t.x, t.y, 0.35, t.recoil * 0.6);
          break;
        }
        case 'rally': {
          const n = 2 + Math.floor(Math.min(tierX, 6) / 2);
          const R = 0.285 + Math.min(tierX, 6) * 0.006;
          for (let s = 0; s < n; s++) {
            const a = now * 1.4 + (s * TAU) / n + t.id;
            this.spr(hs, t.x + Math.cos(a) * R, t.y + Math.sin(a) * R * 0.92, 0.075, 0.95);
          }
          const p = 0.5 + 0.5 * Math.sin(now * 2 + t.id);
          this.spr(this.soft(ci), t.x, t.y, 0.3, 0.25 + 0.2 * p);
          break;
        }
        case 'treasury': {
          if (tf) {
            const f = 1 - (fx.time - tf.fire) / 0.5;
            if (f > 0) this.spr(hs, t.x, t.y - 0.1, 0.35 * f + 0.1, f);
          }
          break;
        }
      }
      // tier orbit pips
      if (t.tier >= 2) {
        const np = Math.min(5, t.tier - 1);
        for (let q = 0; q < np; q++) {
          const a = now * 0.9 + (q * TAU) / np + t.id * 0.7;
          this.spr(hs, t.x + Math.cos(a) * 0.5 * k, t.y + Math.sin(a) * 0.5 * k, 0.06, 0.9);
        }
      }
      if (tf) {
        const tt = 1 - (fx.time - tf.tier) / 0.6;
        if (tt > 0) this.spr(hs, t.x, t.y, 0.5 + (1 - tt) * 0.4, tt);
        const up = 1 - (fx.time - tf.upgrade) / 0.25;
        if (up > 0) this.spr(this.soft(ci), t.x, t.y, 0.55, up * 0.7);
        const pl = 1 - (fx.time - tf.place) / 0.35;
        if (pl > 0) this.spr(hs, t.x, t.y, 0.45, pl * 0.8);
      }
    }
    // storm arcs between orb and pylons: one path for all storms
    if (anyTesla) {
      const tick = Math.floor(now * 14);
      ctx.beginPath();
      for (let i = 0; i < ts.length; i++) {
        const t = ts[i];
        if (t.type !== 'storm') continue;
        const h = (tick * 31 + t.id * 17) >>> 0;
        const cnt = 1 + (h % 3 === 0 ? 1 : 0) + (t.recoil > 0.3 ? 2 : 0);
        for (let q = 0; q < cnt; q++) {
          const pi = (h + q * 5) % 4;
          const px = t.x + PYLONS[pi][0] * 1.12, py = t.y + PYLONS[pi][1] * 1.12;
          ctx.moveTo(t.x, t.y);
          for (let s = 1; s < 4; s++) {
            const f = s / 4;
            const j = (((h * (s + 3) * 2654435761) >>> 0) % 1000) / 1000 - 0.5;
            ctx.lineTo(t.x + (px - t.x) * f - (py - t.y) * j * 0.35, t.y + (py - t.y) * f + (px - t.x) * j * 0.35);
          }
          ctx.lineTo(px, py);
        }
      }
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = this.fx.colors[storm];
      ctx.lineWidth = 0.045;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.014;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // rally links to the towers they boost
    let anyBeacon = false;
    for (let i = 0; i < ts.length; i++) if (ts[i].type === 'rally') { anyBeacon = true; break; }
    if (anyBeacon && !low) {
      ctx.beginPath();
      for (let i = 0; i < ts.length; i++) {
        const b = ts[i];
        if (b.type !== 'rally') continue;
        const r2 = b.s.range * b.s.range;
        for (let j = 0; j < ts.length; j++) {
          const t = ts[j];
          if (t === b || !t.buffed) continue;
          const dx = t.x - b.x, dy = t.y - b.y;
          if (dx * dx + dy * dy > r2) continue;
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(t.x, t.y);
        }
      }
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = TOWER_COLOR.rally;
      ctx.lineWidth = 0.025;
      ctx.stroke();
      ctx.globalAlpha = 1;
      const hs = this.hot(fx.color(TOWER_COLOR.rally));
      for (let i = 0; i < ts.length; i++) {
        const b = ts[i];
        if (b.type !== 'rally') continue;
        const r2 = b.s.range * b.s.range;
        for (let j = 0; j < ts.length; j++) {
          const t = ts[j];
          if (t === b || !t.buffed) continue;
          const dx = t.x - b.x, dy = t.y - b.y;
          if (dx * dx + dy * dy > r2) continue;
          const f = (now * 0.8 + j * 0.37) % 1;
          this.spr(hs, b.x + dx * f, b.y + dy * f, 0.09, Math.sin(f * Math.PI));
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private towerScale(t: Tower, time: number): number {
    let k = 1 + Math.min(t.tier, 6) * 0.022; // higher Mk towers are physically bigger
    const age = time - t.born;
    if (age >= 0 && age < 0.35) {
      const p = age / 0.35;
      const c = 2.2;
      k = 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); // ease-out-back
      k = Math.max(0.05, k);
    }
    const tf = this.fx.towers.get(t.id);
    if (tf) {
      const up = 1 - (this.fx.time - tf.upgrade) / 0.25;
      if (up > 0) k *= 1 + up * 0.1;
      const tt = 1 - (this.fx.time - tf.tier) / 0.5;
      if (tt > 0) k *= 1 + Math.sin(tt * Math.PI) * 0.15;
    }
    return k;
  }

  private drawHead(t: Tower | { type: TowerId; tier: number; angle: number; recoil: number; id: number }, x: number, y: number, k: number, time: number, ox: number, oy: number) {
    const bank = this.bank;
    const head = bank.towerHead(t.type, t.tier);
    switch (t.type) {
      case 'shooter': {
        const kick = t.recoil * 0.07;
        this.rot(head, x - Math.cos(t.angle) * kick, y - Math.sin(t.angle) * kick, t.angle, k, ox, oy);
        break;
      }
      case 'bombard': this.rot(head, x, y, t.angle, k * (1 + t.recoil * 0.12), ox, oy); break;
      case 'snare': this.rot(head, x, y, time * 0.6 + t.id, k, ox, oy); break;
      case 'storm': this.rot(head, x, y, 0, k, ox, oy); break;
      case 'marksman': {
        const kick = t.recoil * 0.05;
        this.rot(head, x - Math.cos(t.angle) * kick, y - Math.sin(t.angle) * kick, t.angle, k, ox, oy);
        break;
      }
      case 'plague': this.rot(head, x, y, t.angle, k * (1 + 0.035 * Math.sin(time * 3.2 + t.id) + t.recoil * 0.08), ox, oy); break;
      case 'rally': this.rot(head, x, y, 0, k, ox, oy); break;
      case 'treasury': {
        this.rot(head, x, y, 0, k, ox, oy);
        const cs = bank.coin(t.tier);
        const flip = Math.cos(time * 2.4 + t.id);
        const S = this.S * k;
        const sx = Math.abs(flip) < 0.08 ? 0.08 : Math.abs(flip);
        const tf = this.fx.towers.get(t.id);
        let bounce = 0;
        if (tf) { const f = 1 - (this.fx.time - tf.fire) / 0.4; if (f > 0) bounce = Math.sin(f * Math.PI) * 0.12; }
        this.ctx.setTransform(S * sx, 0, 0, S, ox + x * this.S, oy + (y - bounce) * this.S);
        this.ctx.drawImage(cs.c, -cs.h, -cs.h, cs.h * 2, cs.h * 2);
        break;
      }
    }
  }

  private drawShells(st: RenderState, time: number, ox: number, oy: number) {
    const sh = st.shells;
    if (!sh.length) return;
    const ctx = this.ctx;
    const S = this.S;
    ctx.setTransform(S, 0, 0, S, ox, oy);
    ctx.globalCompositeOperation = 'source-over';
    const shadow = this.bank.shadow;
    for (let i = 0; i < sh.length; i++) {
      const s = sh[i];
      const f = Math.max(0, Math.min(1, (time - s.t0) / s.dur));
      const x = s.x0 + (s.x1 - s.x0) * f, y = s.y0 + (s.y1 - s.y0) * f;
      const h = 4 * f * (1 - f);
      this.spr(shadow, x + h * 0.15, y + h * 0.1, 0.16 - h * 0.05, 0.7 - h * 0.3);
    }
    ctx.globalCompositeOperation = 'lighter';
    const bombard = this.fx.color(TOWER_COLOR.bombard), plague = this.fx.color(TOWER_COLOR.plague);
    for (let i = 0; i < sh.length; i++) {
      const s = sh[i];
      const ci = s.kind === 'bombard' ? bombard : plague;
      const dist = Math.hypot(s.x1 - s.x0, s.y1 - s.y0);
      const H = 0.5 + dist * 0.18;
      for (let q = 2; q >= 0; q--) {
        const f = Math.max(0, Math.min(1, (time - s.t0) / s.dur - q * 0.05));
        const x = s.x0 + (s.x1 - s.x0) * f, y = s.y0 + (s.y1 - s.y0) * f - 4 * f * (1 - f) * H;
        if (q === 0) {
          this.spr(this.soft(ci), x, y, 0.32, 0.8);
          this.spr(this.hot(ci), x, y, s.kind === 'bombard' ? 0.15 : 0.13, 1);
        } else {
          this.spr(this.hot(ci), x, y, 0.09 - q * 0.02, 0.5 - q * 0.15);
        }
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawFx(ox: number, oy: number, low: boolean) {
    const ctx = this.ctx;
    const fx = this.fx;
    const S = this.S;
    ctx.setTransform(S, 0, 0, S, ox, oy);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // rings
    for (let i = 0; i < MAX_RINGS; i++) {
      if (!fx.rAlive[i]) continue;
      const p = 1 - fx.rLife[i] / fx.rMax[i];
      const e = 1 - (1 - p) * (1 - p) * (1 - p);
      const r = fx.rR[i] * (0.15 + 0.85 * e);
      const a = (1 - p) * (1 - p);
      const col = fx.colors[fx.rCol[i]];
      ctx.strokeStyle = col;
      ctx.globalAlpha = a * 0.35;
      ctx.lineWidth = 0.14 * fx.rW[i] * (1 - p * 0.5);
      ctx.beginPath(); ctx.arc(fx.rx[i], fx.ry[i], r, 0, TAU); ctx.stroke();
      ctx.globalAlpha = a;
      ctx.lineWidth = 0.035 * fx.rW[i];
      ctx.stroke();
    }

    // beams: wide dim pass, coloured body, white-hot core
    for (let i = 0; i < MAX_LINES; i++) {
      if (!fx.bAlive[i]) continue;
      const k = fx.bLife[i] / 0.28;
      const w = Math.max(0.08, fx.bW[i]);
      ctx.beginPath(); ctx.moveTo(fx.bx0[i], fx.by0[i]); ctx.lineTo(fx.bx1[i], fx.by1[i]);
      ctx.strokeStyle = fx.colors[fx.bCol[i]];
      ctx.globalAlpha = 0.2 * k;
      ctx.lineWidth = w * 1.2 * (0.6 + 0.4 * k);
      ctx.stroke();
      ctx.globalAlpha = 0.75 * k;
      ctx.lineWidth = w * 0.32 * k;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = k;
      ctx.lineWidth = Math.max(0.018, w * 0.1 * k);
      ctx.stroke();
      ctx.globalAlpha = k;
      this.spr(this.hot(fx.bCol[i]), fx.bx0[i], fx.by0[i], 0.3 * k + 0.1, k);
    }

    // bolts: re-jittered every frame
    for (let i = 0; i < MAX_LINES; i++) {
      if (!fx.lAlive[i]) continue;
      const n = fx.lN[i];
      if (n < 2) continue;
      const o = i * BOLT_PTS * 2;
      const k = fx.lLife[i] / 0.13;
      ctx.beginPath();
      ctx.moveTo(fx.lPts[o], fx.lPts[o + 1]);
      for (let s = 1; s < n; s++) {
        const x0 = fx.lPts[o + s * 2 - 2], y0 = fx.lPts[o + s * 2 - 1];
        const x1 = fx.lPts[o + s * 2], y1 = fx.lPts[o + s * 2 + 1];
        const dx = x1 - x0, dy = y1 - y0;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const segs = len > 1.2 ? 5 : 3;
        for (let q = 1; q < segs; q++) {
          const f = q / segs;
          const j = (Math.random() - 0.5) * Math.min(0.35, len * 0.25);
          ctx.lineTo(x0 + dx * f + nx * j, y0 + dy * f + ny * j);
        }
        ctx.lineTo(x1, y1);
      }
      ctx.strokeStyle = fx.colors[fx.lCol[i]];
      ctx.globalAlpha = 0.3 * k;
      ctx.lineWidth = 0.16;
      ctx.stroke();
      ctx.globalAlpha = 0.85 * k;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = k;
      ctx.lineWidth = 0.018;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // tracers: a bright streak flying from muzzle to target
    for (let i = 0; i < MAX_LINES; i++) {
      if (!fx.tAlive[i]) continue;
      const p = 1 - fx.tLife[i] / 0.09;
      const dx = fx.tx1[i] - fx.tx0[i], dy = fx.ty1[i] - fx.ty0[i];
      const L = Math.hypot(dx, dy) || 1;
      const head = Math.min(1, 0.25 + p * 1.2);
      const len = Math.min(0.7, L * head);
      const hx = fx.tx0[i] + dx * head, hy = fx.ty0[i] + dy * head;
      const c = dx / L, s = dy / L;
      const img = this.streakOf(fx.tCol[i]);
      ctx.setTransform(c * S, s * S, -s * S, c * S, ox + hx * S, oy + hy * S);
      ctx.globalAlpha = 1 - p * 0.5;
      ctx.drawImage(img, -len, -0.06, len, 0.12);
    }
    ctx.setTransform(S, 0, 0, S, ox, oy);

    // particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (!fx.pAlive[i]) continue;
      const f = fx.pLife[i] / fx.pMax[i];
      const kind = fx.pKind[i];
      const ci = fx.pCol[i];
      if (kind === P_SPARK) {
        const vx = fx.pvx[i], vy = fx.pvy[i];
        const sp = Math.hypot(vx, vy);
        if (sp < 0.01) continue;
        const L = fx.pSize[i] + sp * 0.06;
        const c = (vx / sp) * S, s = (vy / sp) * S;
        ctx.setTransform(c, s, -s, c, ox + fx.px[i] * S, oy + fx.py[i] * S);
        ctx.globalAlpha = f;
        const w = fx.pSize[i] * 0.45;
        ctx.drawImage(this.streakOf(ci), -L, -w / 2, L, w);
        ctx.setTransform(S, 0, 0, S, ox, oy);
      } else if (kind === P_EMBER) {
        this.spr(this.soft(ci), fx.px[i], fx.py[i], fx.pSize[i] * (0.5 + 0.5 * f), f);
      } else if (kind === P_HOT) {
        this.spr(this.hot(ci), fx.px[i], fx.py[i], fx.pSize[i] * (0.6 + 0.4 * f), f);
      } else if (kind === P_SCORCH) {
        if (!low) this.spr(this.pool(ci), fx.px[i], fx.py[i], fx.pSize[i], f * 0.5);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // floating texts
    ctx.setTransform(1, 0, 0, 1, ox, oy);
    for (let i = 0; i < MAX_TEXTS; i++) {
      if (!fx.xAlive[i]) continue;
      const str = fx.xStr[i], kind = fx.xKind[i];
      const sp = this.textSlot(i, str, kind, fx.xColor[i]);
      const age = fx.xMax[i] - fx.xLife[i];
      const a = Math.min(1, fx.xLife[i] / 0.25);
      let k = 1;
      if (kind === 'crit') k = 1 + Math.max(0, 0.5 - age * 4);
      else if (age < 0.08) k = 0.7 + age * 3.75;
      ctx.globalAlpha = a;
      const w = sp.w * k, h = sp.h * k;
      // keep labels inside the board (a tier-up on an edge column was cut in half)
      let tx = fx.xx[i] * S - w / 2, ty = fx.xy[i] * S - h / 2;
      if (tx + w > this.W) tx = this.W - w;
      if (tx < 0) tx = 0;
      if (ty < 0) ty = 0;
      ctx.drawImage(sp.c, 0, 0, sp.w, sp.h, tx, ty, w, h);
    }
    ctx.globalAlpha = 1;
  }

  private textSlot(i: number, str: string, kind: string, color: string): TextSlot {
    let t = this.textSlots[i];
    if (!t) {
      const c = makeCanvas(64, 32);
      t = { c, g: c.getContext('2d')!, w: 0, h: 0, str: '\u0000', kind: '', color: '' };
      this.textSlots[i] = t;
    }
    if (t.str === str && t.kind === kind && t.color === color) return t;
    t.str = str; t.kind = kind; t.color = color;
    const g = t.g;
    const size = (kind === 'crit' ? 17 : kind === 'dmg' ? 11 : 13) * this.dpr * Math.max(0.8, Math.min(1.3, this.tile / 38));
    const font = `700 ${Math.round(size)}px ${FONT}`;
    g.font = font;
    const w = Math.ceil(g.measureText(str).width + size * 0.8);
    const h = Math.ceil(size * 1.6);
    if (w > t.c.width || h > t.c.height) {
      // grow in steps so a slot settles after a few texts; resizing resets the context state
      t.c.width = Math.max(t.c.width, Math.ceil(w / 32) * 32);
      t.c.height = Math.max(t.c.height, Math.ceil(h / 16) * 16);
    } else {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.shadowBlur = 0;
      g.clearRect(0, 0, t.c.width, t.c.height);
    }
    t.w = w; t.h = h;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    const fill = kind === 'crit' ? '#FFF3C4' : kind === 'gold' ? '#FFD23F' : kind === 'info' ? (color || '#E8ECFF') : '#FFE6CC';
    g.lineWidth = size * (kind === 'dmg' ? 0.22 : 0.26);
    g.strokeStyle = 'rgba(5,6,14,0.9)';
    g.strokeText(str, w / 2, h / 2);
    if (kind === 'crit' || kind === 'gold' || kind === 'info') {
      g.shadowColor = kind === 'crit' ? '#FFB020' : fill;
      g.shadowBlur = size * 0.5;
    }
    g.fillStyle = fill;
    g.fillText(str, w / 2, h / 2);
    if (kind === 'crit') {
      g.shadowBlur = 0;
      g.fillStyle = '#ffffff';
      g.globalAlpha = 0.5;
      g.fillText(str, w / 2, h / 2 - size * 0.04);
    }
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    return t;
  }

  private drawInterface(st: RenderState, now: number, ox: number, oy: number) {
    const ctx = this.ctx;
    const S = this.S;
    const v = this.view;
    ctx.setTransform(S, 0, 0, S, ox, oy);
    ctx.globalCompositeOperation = 'source-over';
    const sel = v.selected;
    if (sel && st.towers.indexOf(sel) >= 0) {
      const col = sel.def.color;
      if (sel.s.range > 0) {
        ctx.beginPath();
        ctx.arc(sel.x, sel.y, sel.s.range, 0, TAU);
        ctx.strokeStyle = rgba(col, 0.25);
        ctx.lineWidth = 0.09;
        ctx.stroke();
        ctx.setLineDash(DASH_SEL);
        ctx.lineDashOffset = -now * 0.4;
        ctx.strokeStyle = rgba(col, 0.85);
        ctx.lineWidth = 0.03;
        ctx.stroke();
        ctx.setLineDash(NO_DASH);
      }
      this.brackets(sel.c, sel.r, col, 0.9 + 0.1 * Math.sin(now * 5));
    }
    const gh = v.ghost;
    if (gh) {
      const col = gh.ok ? TOWER_COLOR[gh.type] : '#FF3D5A';
      const x = gh.c + 0.5, y = gh.r + 0.5;
      // guide lines along the row and column
      ctx.strokeStyle = rgba(col, 0.35);
      ctx.lineWidth = 0.02;
      ctx.setLineDash(DASH_GUIDE);
      ctx.beginPath();
      ctx.moveTo(0, y); ctx.lineTo(gh.c, y); ctx.moveTo(gh.c + 1, y); ctx.lineTo(COLS, y);
      ctx.moveTo(x, 0); ctx.lineTo(x, gh.r); ctx.moveTo(x, gh.r + 1); ctx.lineTo(x, ROWS);
      ctx.stroke();
      ctx.setLineDash(NO_DASH);
      ctx.fillStyle = rgba(col, gh.ok ? 0.12 : 0.22);
      ctx.fillRect(gh.c + 0.03, gh.r + 0.03, 0.94, 0.94);
      const range = baseRange(gh.type);
      if (range > 0) {
        ctx.beginPath();
        ctx.arc(x, y, range, 0, TAU);
        ctx.fillStyle = rgba(col, 0.07);
        ctx.fill();
        ctx.strokeStyle = rgba(col, 0.7);
        ctx.lineWidth = 0.03;
        ctx.setLineDash(DASH_GHOST);
        ctx.lineDashOffset = -now * 0.4;
        ctx.stroke();
        ctx.setLineDash(NO_DASH);
      }
      ctx.globalAlpha = gh.ok ? 0.7 : 0.4;
      const fake = this.ghostT;
      fake.type = gh.type;
      this.rot(this.bank.towerBase(gh.type, 0), x, y, 0, 1, ox, oy);
      this.drawHead(fake, x, y, 1, now, ox, oy);
      ctx.setTransform(S, 0, 0, S, ox, oy);
      if (!gh.ok) {
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#FF3D5A';
        ctx.lineWidth = 0.06;
        ctx.beginPath();
        ctx.moveTo(x - 0.22, y - 0.22); ctx.lineTo(x + 0.22, y + 0.22);
        ctx.moveTo(x + 0.22, y - 0.22); ctx.lineTo(x - 0.22, y + 0.22);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      this.brackets(gh.c, gh.r, col, 1);
    }
  }

  private brackets(c: number, r: number, col: string, a: number) {
    const ctx = this.ctx;
    const L = 0.22, m = 0.02;
    ctx.strokeStyle = col;
    ctx.globalAlpha = a;
    ctx.lineWidth = 0.04;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(c + m, r + m + L); ctx.lineTo(c + m, r + m); ctx.lineTo(c + m + L, r + m);
    ctx.moveTo(c + 1 - m - L, r + m); ctx.lineTo(c + 1 - m, r + m); ctx.lineTo(c + 1 - m, r + m + L);
    ctx.moveTo(c + 1 - m, r + 1 - m - L); ctx.lineTo(c + 1 - m, r + 1 - m); ctx.lineTo(c + 1 - m - L, r + 1 - m);
    ctx.moveTo(c + m + L, r + 1 - m); ctx.lineTo(c + m, r + 1 - m); ctx.lineTo(c + m, r + 1 - m - L);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // ---------- icons ----------

  private iconBank(S: number): Bank {
    const k = Math.round(S);
    let b = this.iconBanks.get(k);
    if (!b) { b = new Bank(k); this.iconBanks.set(k, b); }
    return b;
  }

  towerIcon(type: TowerId, cssSize: number, tier = 0): HTMLCanvasElement {
    const px = Math.round(cssSize * 2);
    const c = makeCanvas(px, px);
    c.style.width = cssSize + 'px';
    c.style.height = cssSize + 'px';
    const g = c.getContext('2d')!;
    const S = px / 1.2;
    const b = this.iconBank(S);
    const base = b.towerBase(type, tier);
    const head = b.towerHead(type, tier);
    const draw = (s: Sprite, ang: number, dx = 0, dy = 0, sx = 1) => {
      const cs = Math.cos(ang) * S, sn = Math.sin(ang) * S;
      g.setTransform(cs * sx, sn * sx, -sn, cs, px / 2 + dx * S, px / 2 + dy * S);
      g.drawImage(s.c, -s.h, -s.h, s.h * 2, s.h * 2);
    };
    // soft light pool behind
    const pool = glow(TOWER_COLOR[type], 'pool');
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5;
    g.drawImage(pool.c, 0, 0, px, px);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    draw(base, 0);
    const ang = type === 'marksman' ? -Math.PI / 4 : -Math.PI / 2;
    if (type === 'snare') draw(head, 0.3);
    else if (type === 'storm' || type === 'rally') draw(head, 0);
    else if (type === 'treasury') { draw(head, 0); draw(b.coin(tier), 0, 0, 0, 0.75); }
    else if (type === 'marksman') draw(head, ang, -0.12, 0.12);
    else draw(head, ang);
    // static versions of the animated light
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter';
    const hot = glow(TOWER_COLOR[type], 'hot');
    const dot = (x: number, y: number, r: number, a: number) => {
      g.globalAlpha = a;
      g.drawImage(hot.c, px / 2 + (x - r) * S, px / 2 + (y - r) * S, r * 2 * S, r * 2 * S);
    };
    if (type === 'storm') dot(0, 0, 0.2, 0.8);
    if (type === 'rally') { dot(0.28, 0, 0.07, 1); dot(-0.28, 0, 0.07, 1); dot(0, 0, 0.28, 0.4); }
    if (type === 'bombard') dot(0, 0, 0.14, 0.6);
    g.globalAlpha = 1;
    return c;
  }

  enemyIcon(type: EnemyId, cssSize: number): HTMLCanvasElement {
    const px = Math.round(cssSize * 2);
    const c = makeCanvas(px, px);
    c.style.width = cssSize + 'px';
    c.style.height = cssSize + 'px';
    const g = c.getContext('2d')!;
    const r = ENEMY_R[type];
    const S = px / (r * 3.3);
    const sp = enemySprites(type, S);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.6;
    const hr = r * 1.65 * S;
    g.drawImage(sp.halo.c, px / 2 - hr, px / 2 - hr, hr * 2, hr * 2);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.setTransform(S, 0, 0, S, px / 2, px / 2);
    if (type === 'runner') g.rotate(-Math.PI / 4);
    g.drawImage(sp.body.c, -sp.body.h, -sp.body.h, sp.body.h * 2, sp.body.h * 2);
    if (sp.extra) g.drawImage(sp.extra.c, -sp.extra.h, -sp.extra.h, sp.extra.h * 2, sp.extra.h * 2);
    if (type === 'shield') {
      const s = sp.shieldS;
      g.globalAlpha = 0.9;
      g.drawImage(s.c, -s.h, -s.h, s.h * 2, s.h * 2);
    }
    releaseEnemySprites(sp); // one-off bake at icon size
    return c;
  }
}

// ---------- helpers ----------

function zoneAlpha(born: number, until: number, time: number): number {
  const a = Math.min(1, (time - born) / 0.25, (until - time) / 0.8);
  return a > 0 ? a : 0;
}

function gateX(path: Path): number {
  // x where the lane crosses y = 0
  for (let i = 1; i < path.n; i++) if (path.py[i] >= 0) return path.px[i];
  return path.px[0];
}
function coreX(path: Path): number {
  for (let i = path.n - 1; i > 0; i--) if (path.py[i] <= ROWS) return path.px[i];
  return path.px[path.n - 1];
}

// Pre-renders the static battlefield: floor plates, circuit traces, the lane trench with rails,
// the gate and the reactor housing, grain and vignette.
function buildBoard(reuse: HTMLCanvasElement | null, path: Path, W: number, H: number, S: number, low: boolean): HTMLCanvasElement {
  // the board canvas is kept across rebuilds; setting its size also clears it and resets state
  const c = reuse ?? makeCanvas(W, H);
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rnd = mulberry32(0x5eed);
  // base: deep blue-black with a soft cool centre
  const bg = g.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.5, Math.hypot(W, H) * 0.6);
  bg.addColorStop(0, '#0d1330');
  bg.addColorStop(0.6, '#080b1c');
  bg.addColorStop(1, '#04050c');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.setTransform(S, 0, 0, S, 0, 0);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  // floor plates
  for (let r = 0; r < ROWS; r++) {
    for (let cc = 0; cc < COLS; cc++) {
      const lane = path.blocked[r * COLS + cc] === 1;
      const v = rnd();
      const v2 = rnd();
      const v3 = rnd();
      if (lane) continue;
      const m = 0.045;
      const x = cc + m, y = r + m, w = 1 - m * 2;
      const b = 0.85 + v * 0.3;
      const top = shade('#182042', b), bot = shade('#0e1329', b);
      const gr = g.createLinearGradient(x, y, x + w * 0.4, y + w);
      gr.addColorStop(0, top); gr.addColorStop(1, bot);
      g.fillStyle = gr;
      roundRect(g, x, y, w, w, 0.07);
      g.fill();
      // bevel: lit top-left edge, shadowed bottom-right edge
      g.lineWidth = 0.025;
      g.strokeStyle = 'rgba(150,180,255,0.16)';
      g.beginPath(); g.moveTo(x + 0.03, y + w - 0.07); g.lineTo(x + 0.012, y + 0.07); g.quadraticCurveTo(x + 0.012, y + 0.012, x + 0.07, y + 0.012); g.lineTo(x + w - 0.07, y + 0.012); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.beginPath(); g.moveTo(x + w - 0.012, y + 0.07); g.lineTo(x + w - 0.012, y + w - 0.07); g.quadraticCurveTo(x + w - 0.012, y + w - 0.012, x + w - 0.07, y + w - 0.012); g.lineTo(x + 0.07, y + w - 0.012); g.stroke();
      // details
      const d = v2;
      if (d < 0.32) {
        for (const [bx, by] of [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]]) bolt(g, cc + bx, r + by);
      } else if (d < 0.44) {
        // vent
        const vx = cc + 0.25 + v3 * 0.2, vy = r + 0.28 + v3 * 0.2;
        for (let k = 0; k < 4; k++) {
          g.fillStyle = 'rgba(0,0,0,0.55)';
          roundRect(g, vx, vy + k * 0.07, 0.32, 0.035, 0.015); g.fill();
          g.fillStyle = 'rgba(140,170,255,0.08)';
          g.fillRect(vx + 0.01, vy + k * 0.07 + 0.033, 0.3, 0.008);
        }
      } else if (d < 0.56) {
        // seam across the plate
        const horiz = v3 < 0.5;
        const p = 0.3 + v3 * 0.4;
        g.lineWidth = 0.014;
        g.strokeStyle = 'rgba(0,0,0,0.55)';
        g.beginPath();
        if (horiz) { g.moveTo(x + 0.05, r + p); g.lineTo(x + w - 0.05, r + p); } else { g.moveTo(cc + p, y + 0.05); g.lineTo(cc + p, y + w - 0.05); }
        g.stroke();
        g.strokeStyle = 'rgba(150,180,255,0.08)';
        g.beginPath();
        if (horiz) { g.moveTo(x + 0.05, r + p + 0.016); g.lineTo(x + w - 0.05, r + p + 0.016); } else { g.moveTo(cc + p + 0.016, y + 0.05); g.lineTo(cc + p + 0.016, y + w - 0.05); }
        g.stroke();
      } else if (d < 0.66) {
        // inset panel
        g.lineWidth = 0.012;
        g.strokeStyle = 'rgba(0,0,0,0.5)';
        roundRect(g, cc + 0.2, r + 0.2, 0.6, 0.6, 0.05); g.stroke();
        g.strokeStyle = 'rgba(150,180,255,0.07)';
        roundRect(g, cc + 0.212, r + 0.212, 0.6, 0.6, 0.05); g.stroke();
      } else if (d < 0.72) {
        // hazard hatch along one edge
        g.save();
        roundRect(g, x + 0.12, r + 0.76, w - 0.24, 0.1, 0.02);
        g.clip();
        g.fillStyle = 'rgba(255,170,60,0.13)';
        g.fillRect(x, r + 0.7, w, 0.2);
        g.strokeStyle = 'rgba(0,0,0,0.5)';
        g.lineWidth = 0.035;
        for (let k = -2; k < 12; k++) { g.beginPath(); g.moveTo(x + k * 0.09, r + 0.9); g.lineTo(x + k * 0.09 + 0.12, r + 0.7); g.stroke(); }
        g.restore();
      }
      if (v3 > 0.86) {
        // status LED
        const cols = ['#29E0FF', '#3DFFC8', '#FFB347', '#5B8CFF'];
        const lc = cols[Math.floor(rnd() * cols.length)];
        const lx = cc + 0.78, ly = r + 0.2;
        g.save();
        g.shadowColor = lc; g.shadowBlur = 0.12 * S;
        g.fillStyle = lc;
        g.beginPath(); g.arc(lx, ly, 0.022, 0, TAU); g.fill();
        g.restore();
      }
    }
  }

  // circuit traces in the gaps between plates
  g.lineWidth = 0.018;
  for (let k = 0; k < 34; k++) {
    let gx = 1 + Math.floor(rnd() * (COLS - 1));
    let gy = 1 + Math.floor(rnd() * (ROWS - 1));
    const steps = 2 + Math.floor(rnd() * 4);
    g.beginPath();
    g.moveTo(gx, gy);
    const nodes: number[] = [gx, gy];
    let dir = Math.floor(rnd() * 4);
    for (let s = 0; s < steps; s++) {
      if (rnd() < 0.45) dir = (dir + (rnd() < 0.5 ? 1 : 3)) % 4;
      gx += dir === 0 ? 1 : dir === 2 ? -1 : 0;
      gy += dir === 1 ? 1 : dir === 3 ? -1 : 0;
      gx = Math.max(0, Math.min(COLS, gx)); gy = Math.max(0, Math.min(ROWS, gy));
      g.lineTo(gx, gy);
    }
    nodes.push(gx, gy);
    const tc = rnd() < 0.8 ? '41,224,255' : '179,140,255';
    g.strokeStyle = `rgba(${tc},0.13)`;
    g.stroke();
    for (let q = 0; q < nodes.length; q += 2) {
      g.save();
      g.shadowColor = `rgba(${tc},0.8)`; g.shadowBlur = 0.08 * S;
      g.fillStyle = `rgba(${tc},0.45)`;
      g.beginPath(); g.arc(nodes[q], nodes[q + 1], 0.03, 0, TAU); g.fill();
      g.restore();
    }
  }

  // ---- lane trench ----
  const lanePath = () => {
    g.beginPath();
    g.moveTo(path.px[0], path.py[0]);
    for (let i = 1; i < path.n; i += 2) g.lineTo(path.px[i], path.py[i]);
    g.lineTo(path.px[path.n - 1], path.py[path.n - 1]);
  };
  const TW = 0.92;
  lanePath(); g.strokeStyle = '#020309'; g.lineWidth = TW + 0.08; g.stroke();
  g.save(); g.translate(0.03, 0.035); lanePath(); g.strokeStyle = '#1d2648'; g.lineWidth = TW; g.stroke(); g.restore();
  g.save(); g.translate(-0.03, -0.035); lanePath(); g.strokeStyle = '#010206'; g.lineWidth = TW; g.stroke(); g.restore();
  lanePath(); g.strokeStyle = '#070a17'; g.lineWidth = TW - 0.1; g.stroke();
  // floor pattern masked to the trench
  {
    const p = makeCanvas(W, H);
    const q = p.getContext('2d')!;
    q.setTransform(S, 0, 0, S, 0, 0);
    q.strokeStyle = 'rgba(90,130,220,0.10)';
    q.lineWidth = 0.012;
    q.beginPath();
    for (let x = -ROWS; x < COLS + ROWS; x += 0.25) { q.moveTo(x, 0); q.lineTo(x + ROWS, ROWS); }
    q.stroke();
    q.fillStyle = 'rgba(120,170,255,0.12)';
    for (let i = 0; i < path.n; i += 10) {
      const tx = path.tx[i], ty = path.ty[i];
      for (const o of [-0.25, 0.25]) {
        q.beginPath(); q.arc(path.px[i] - ty * o, path.py[i] + tx * o, 0.018, 0, TAU); q.fill();
      }
    }
    q.globalCompositeOperation = 'destination-in';
    q.beginPath();
    q.moveTo(path.px[0], path.py[0]);
    for (let i = 1; i < path.n; i += 2) q.lineTo(path.px[i], path.py[i]);
    q.lineTo(path.px[path.n - 1], path.py[path.n - 1]);
    q.lineCap = 'round'; q.lineJoin = 'round';
    q.lineWidth = TW - 0.14;
    q.strokeStyle = '#fff';
    q.stroke();
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(p, 0, 0);
    g.restore();
    releaseCanvas(p); // full-board scratch: free its backing store right away
  }
  // glowing cyan rails along both sides
  const rail = (off: number) => {
    g.beginPath();
    for (let i = 0; i < path.n; i += 2) {
      const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
  };
  for (const off of [-0.43, 0.43]) {
    rail(off);
    g.save();
    g.shadowColor = '#29E0FF'; g.shadowBlur = 0.22 * S;
    g.strokeStyle = 'rgba(41,224,255,0.75)'; g.lineWidth = 0.028; g.stroke();
    g.restore();
    rail(off);
    g.strokeStyle = 'rgba(200,250,255,0.6)'; g.lineWidth = 0.01; g.stroke();
    // rail beads
    g.fillStyle = 'rgba(160,240,255,0.9)';
    for (let i = 0; i < path.n; i += 12) {
      const x = path.px[i] - path.ty[i] * off, y = path.py[i] + path.tx[i] * off;
      g.beginPath(); g.arc(x, y, 0.022, 0, TAU); g.fill();
    }
  }

  // ---- gate ----
  const gx = gateX(path);
  for (const s of [-1, 1]) {
    const px = gx + s * 0.52;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 0.1 * S; g.shadowOffsetY = 0.05 * S;
    g.fillStyle = '#1a1420';
    roundRect(g, px - 0.1, -0.1, 0.2, 0.48, 0.05); g.fill();
    g.restore();
    g.save();
    g.shadowColor = GATE; g.shadowBlur = 0.15 * S;
    g.strokeStyle = GATE; g.lineWidth = 0.03;
    roundRect(g, px - 0.1, -0.1, 0.2, 0.48, 0.05); g.stroke();
    g.restore();
    for (let k = 0; k < 3; k++) {
      g.fillStyle = k === 0 ? '#FFD9A8' : 'rgba(255,159,67,0.6)';
      g.fillRect(px - 0.04, 0.04 + k * 0.1, 0.08, 0.03);
    }
  }
  g.save();
  g.shadowColor = GATE; g.shadowBlur = 0.2 * S;
  g.strokeStyle = 'rgba(255,159,67,0.9)'; g.lineWidth = 0.035;
  g.beginPath(); g.moveTo(gx - 0.42, 0.33); g.lineTo(gx + 0.42, 0.33); g.stroke();
  g.restore();

  // ---- reactor housing ----
  const cx = coreX(path), cy = ROWS - 0.48;
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.9)'; g.shadowBlur = 0.15 * S; g.shadowOffsetY = 0.05 * S;
  g.fillStyle = '#0c1024';
  g.beginPath(); g.arc(cx, cy, 0.5, 0, TAU); g.fill();
  g.restore();
  const hg = g.createLinearGradient(cx - 0.5, cy - 0.5, cx + 0.5, cy + 0.5);
  hg.addColorStop(0, '#3a4670'); hg.addColorStop(1, '#070912');
  g.strokeStyle = hg; g.lineWidth = 0.09;
  g.beginPath(); g.arc(cx, cy, 0.46, 0, TAU); g.stroke();
  g.fillStyle = '#03040a';
  g.beginPath(); g.arc(cx, cy, 0.41, 0, TAU); g.fill();
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8 + 0.2;
    bolt(g, cx + Math.cos(a) * 0.46, cy + Math.sin(a) * 0.46);
  }

  // ---- vignette ----
  g.setTransform(1, 0, 0, 1, 0, 0);
  const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.55);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,6,0.6)');
  g.fillStyle = vg;
  g.fillRect(0, 0, W, H);

  // ---- film grain ----
  if (!low) {
    const N = 128;
    const nc = makeCanvas(N, N);
    const nq = nc.getContext('2d')!;
    const img = nq.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = rnd() < 0.5 ? 0 : 255;
      img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = Math.floor(rnd() * 16);
    }
    nq.putImageData(img, 0, 0);
    const pat = g.createPattern(nc, 'repeat');
    if (pat) { g.fillStyle = pat; g.fillRect(0, 0, W, H); }
    releaseCanvas(nc);
  }
  return c;
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0');
  return '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function bolt(g: CanvasRenderingContext2D, x: number, y: number) {
  g.fillStyle = 'rgba(0,0,0,0.6)';
  g.beginPath(); g.arc(x + 0.008, y + 0.01, 0.026, 0, TAU); g.fill();
  const gr = g.createRadialGradient(x - 0.01, y - 0.01, 0, x, y, 0.024);
  gr.addColorStop(0, '#7d8ab8'); gr.addColorStop(1, '#1e2544');
  g.fillStyle = gr;
  g.beginPath(); g.arc(x, y, 0.022, 0, TAU); g.fill();
}

export { ENEMY_IDS, TOWER_IDS, ENEMY_COLOR };

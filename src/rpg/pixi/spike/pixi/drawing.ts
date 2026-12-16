// Drawing B, "Pixi": the same fight drawn by PixiJS 8 (WebGL) from the same baked pictures as the 2D view.
// Board, tower shadows and bodies (base, head at its facing, second weapon hardware), enemies by kind, facing and walk
// frame with their shadows and outlines, the shots (bullets, shells, missiles, rockets, plasma), standing lines (beams,
// tethers, links, tracers), the effects of the fight's events (muzzle flashes, impacts, blasts, rings, bolts, rails,
// discharges, sparks, smoke, debris), health and shield bars, the gate.
// Not drawn (the 2D view draws them): element zones and statuses, enemy marks and status icons, boss overlays and
// phases, damage numbers, tower marks and huds, plasma fields' swirl, beam energy dashes, rail helices, selection.
//
// Where things stand is the 2D view's arithmetic (src/rpg/view/view.ts): the same tile size, origin, anchors, sort by
// ground y, muzzle points and heights. The event effects come from the 2D view's own router (src/rpg/view/events.ts)
// run on a small stand-in of its View, so both drawings spawn the same effects for the same events.
//
// The barrels: the fight sets a tower's angle onto its target; here the head shows the facing nearest that angle at
// once (no lag), and every shot runs on the straight line from that facing's muzzle to where it flies. With
// "turned onto the target" the head is also turned by the rest of the angle in the ground plane (P R(d) P^-1, P the
// art's foreshortening, seen from 50 degrees: y squashed by sin 50), and its muzzle with it.
import { Container, Matrix, Sprite, Texture, TextureSource, WebGLRenderer } from 'pixi.js';
import type { EnemyView, EventReader, FightEvent, LinkView, ProjectileView, TowerView } from '../../../sim';
import { KIND_TO_ENEMY, ST_FROZEN } from '../../../sim';
import { RANGE_UNITS_PER_TILE } from '../../../contract';
import { Sheet } from '../../../view/atlas';
import { Fx, FX_BLAST, FX_BOLT, FX_DISCHARGE, FX_FLASH, FX_IMPACT, FX_LEVEL, FX_LINE, FX_MARK, FX_PLACE, FX_PLASMA, FX_RAIL, FX_RING, FX_SCORCH, FX_SELL, FX_SPIKE, FX_STRIKE, FX_STUN, Particles, P_COIN, P_DEBRIS, P_DUST, P_EMBER, P_SMOKE, P_SMOKE_DARK, P_SPARK, PL_HIT, PL_PUFF, PL_SHARDS } from '../../../view/fx';
import { ELEMENT_TINT, styleOf, TINTS, TINT_LIST, type Tint } from '../../../view/palette';
import { tierOf } from '../../../view/enemies';
import { route } from '../../../view/events';
import { fitTile } from '../../../view/marks';
import { WORLD } from '../../../view/world';
import type { Fight, View } from '../../../view/view';
import { ArtSet, Pics, type Look, type Unit } from './art';
import { DISC_R, hexNum, Layer, LINE_CORE, RING_R, SOFT_CORE, type PFrame } from './kit';

const TAU = Math.PI * 2;
/** The art's camera: 50 degrees above the ground (art/kit/core.js CAM.elev); the ground plane is squashed by sin 50. */
export const SIN_E = Math.sin((50 * Math.PI) / 180);
/** The 2D view's sizes of units over their art (View.UNIT_SCALE). */
const UNIT_SCALE: Record<string, number> = {
  mite: 1.6, runner: 1.6, swarmling: 1.6, brute: 1.55, shield: 1.6, splitter: 1.5, healer: 1.6, champion: 1.9, boss: 1.7,
  grunt: 1.6, swarm: 1.6, bulwark: 1.55, sentinel: 1.6, medic: 1.6,
};

export interface PixiOptions { richer: boolean; turned: boolean }

/** Per tower drawing state. */
class TV {
  id = -1; f = 0; barrel = 0; seen = 0; levelT = -9; pf = -9;
  spec = ''; pw = 1; el = -1;
  look: Look | null = null; lookS = 0;
  /** Muzzle of the barrel in use: ground offset (tiles), height (tiles); screen offset of the muzzle (device px). */
  mx = 0; my = 0; mz = 0.3;
  /** The turn (radians, in the ground plane) and its screen matrix [a, b, c, d] (x' = a x + c y, y' = b x + d y). */
  turn = 0; m = [1, 0, 0, 1];
  /** Pivot height of the head above the anchor (device px). */
  hp = 0;
  visible = true;
}

interface Dying { u: Unit; idx: number; x: number; y: number; t0: number; big: boolean }

export interface PixiInfo {
  sprites: number; drawCalls: number; textures: number; pages: number; pageMB: number; usedMB: number; packed: Record<string, number>; buildMs: number;
  W: number; H: number; S: number; renderer: string; fx: number; particles: number; routeErrors: number;
  barrelErrDeg: { mean: number; max: number; n: number };
  pending: number; failures: string[];
}

export class PixiDrawing {
  renderer!: WebGLRenderer;
  readonly stage = new Container();
  private world = new Container();
  private L: Record<string, Layer> = {};
  private boardSprite: Sprite | null = null;
  private boardSrc: TextureSource | null = null;
  private boardCanvas: HTMLCanvasElement | null = null;
  private boardKey = '';
  readonly pics = new Pics();
  private art: ArtSet | null = null;
  /** The whole-board set is kept while zoomed (back at once). */
  private artBase: ArtSet | null = null;
  fight: Fight | null = null;
  private reader: EventReader | null = null;
  opts: PixiOptions = { richer: false, turned: false };
  W = 1; H = 1; S = 40; ox = 0; oy = 0; ratio = 2; zoom = 1;
  now = 0; frame = 0;
  readonly fx = new Fx();
  readonly parts = new Particles(2400);
  readonly tvs = new Map<number, TV>();
  readonly enemyById = new Map<number, EnemyView>();
  private dying: Dying[] = [];
  private drawCalls = 0;
  private callsNow = 0;
  routeErrors = 0;
  private errSum = 0; private errMax = 0; private errN = 0;
  private rs = 12345;
  readonly rnd = (): number => { this.rs = (this.rs * 16807) % 2147483647; return (this.rs - 1) / 2147483646; };
  private shim: Record<string, unknown>;
  rendererName = '';
  /** Checks only: a tower's angle set by hand (radians), to look at a head between two facings. */
  readonly aim = new Map<number, number>();
  ready = false;

  constructor(readonly canvas: HTMLCanvasElement) {
    for (const [k, b] of [['board', 'normal'], ['decal', 'normal'], ['groundAdd', 'add'], ['shadow', 'normal'], ['smoke', 'normal'], ['airUnder', 'add'],
      ['stand', 'normal'], ['standAdd', 'add'], ['projShadow', 'normal'], ['projAdd', 'add'], ['projBody', 'normal'], ['links', 'add'], ['air', 'add'],
      ['bars', 'normal'], ['gate', 'normal'], ['gateAdd', 'add']] as const) {
      const l = new Layer(b);
      this.L[k] = l;
      this.world.addChild(l.c);
    }
    this.stage.addChild(this.world);
    this.shim = this.makeShim();
  }

  async init(): Promise<void> {
    const r = new WebGLRenderer();
    await r.init({ canvas: this.canvas, width: 4, height: 4, resolution: 1, antialias: false, background: '#060B16', autoDensity: false, preference: 'webgl', powerPreference: 'high-performance' } as never);
    this.renderer = r;
    const gl = r.gl as WebGL2RenderingContext;
    // count draw calls
    const de = gl.drawElements.bind(gl), da = gl.drawArrays.bind(gl);
    gl.drawElements = (...a: Parameters<typeof gl.drawElements>) => { this.callsNow++; de(...a); };
    gl.drawArrays = (...a: Parameters<typeof gl.drawArrays>) => { this.callsNow++; da(...a); };
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      this.rendererName = `${gl instanceof WebGL2RenderingContext ? 'WebGL 2' : 'WebGL 1'}, ${ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}, ${gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS)} texture units`;
    } catch { this.rendererName = 'WebGL'; }
    this.ready = true;
  }

  setFight(f: Fight): void {
    this.reader?.close();
    this.fight = f;
    this.reader = f.subscribe ? f.subscribe() : null;
    this.tvs.clear(); this.dying.length = 0; this.fx.sweep(Infinity); this.parts.n = 0;
  }
  /** Swaps the fight object the drawing reads (the crowd wrapper) without a new reader. */
  setView(f: Fight): void { this.fight = f; }
  /** Drops events queued while this drawing was hidden. */
  skipEvents(): void { this.reader?.drain(); }

  /** Gives its picture sets back while the other drawing is shown (layout makes them again). */
  dropArt(): void {
    this.art?.destroy(); if (this.artBase && this.artBase !== this.art) this.artBase.destroy();
    this.art = null; this.artBase = null; this.tvs.clear();
  }

  /** Size in device pixels from the canvas's CSS box and the pixel ratio; zoom 1 or 2 about the middle. */
  layout(ratio: number, zoom: number): void {
    const F = this.fight;
    if (!F || !this.ready) return;
    const cw = Math.max(1, this.canvas.clientWidth), ch = Math.max(1, this.canvas.clientHeight);
    const W = Math.round(cw * ratio), H = Math.round(ch * ratio);
    if (W !== this.W || H !== this.H) { this.renderer.resize(W, H); this.canvas.style.width = cw + 'px'; this.canvas.style.height = ch + 'px'; }
    this.W = W; this.H = H; this.ratio = ratio; this.zoom = zoom;
    const S = fitTile(W, H, F.cols, F.rows);
    const ox = Math.round((W - F.cols * S) / 2), oy = Math.round((H - (F.rows + 1) * S) / 2 + 0.5 * S);
    if (zoom <= 1) { this.S = S; this.ox = ox; this.oy = oy; }
    else {
      // the 2D view's camera: zoom about the middle of the canvas, clamped so the board fills it
      const z = zoom;
      let camX = W / 2 - (W / 2) * z, camY = H / 2 - (H / 2) * z;
      const fit = (t: number, b: number, len: number, view: number): number => {
        if (z * len <= view) return (view - z * len) / 2 - z * b;
        return Math.min(-z * b, Math.max(view - z * (b + len), t));
      };
      camX = fit(camX, ox - 0.5 * S, (F.cols + 1) * S, W);
      camY = fit(camY, oy - 0.5 * S, (F.rows + 1) * S, H);
      this.S = S * z; this.ox = ox * z + camX; this.oy = oy * z + camY;
    }
    // the picture sets: one for the whole board (kept), one for the closer view
    if (!this.artBase || this.artBase.S !== S) { this.artBase?.destroy(); this.artBase = new ArtSet(S, this.pics, 'board'); this.tvs.clear(); }
    if (zoom <= 1) { if (this.art && this.art !== this.artBase) this.art.destroy(); this.art = this.artBase; }
    else if (!this.art || this.art.S !== this.S) { if (this.art && this.art !== this.artBase) this.art.destroy(); this.art = new ArtSet(this.S, this.pics, 'zoom'); this.tvs.clear(); }
    const key = `${W}x${H}@${this.S},${this.ox},${this.oy}`;
    if (key !== this.boardKey) { this.boardKey = ''; }
  }

  /* ------------------------------------------------------------------ the board picture */

  private buildBoard(): boolean {
    const B = WORLD.board, img = this.pics.get(B.image);
    const W = this.W, H = this.H, S = this.S, F = this.fight!;
    const key = `${W}x${H}@${S},${this.ox},${this.oy}${img ? '' : '?'}`;
    if (key === this.boardKey) return true;
    const c = this.boardCanvas && this.boardCanvas.width === W && this.boardCanvas.height === H ? this.boardCanvas : document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0B1426'); bg.addColorStop(1, '#060B16');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const top = this.oy - 0.5 * S;
    if (img) {
      const k = S / B.ppt;
      const reduced = k < 0.5 ? new Sheet(img, [[0, 0, B.w, B.h, 0, 0]], k).frames[0] : null;
      if (reduced) g.drawImage(reduced.c, reduced.x, reduced.y, reduced.w, reduced.h, this.ox - reduced.ax, top - reduced.ay, reduced.w, reduced.h);
      else g.drawImage(img, 0, 0, B.w, B.h, this.ox - B.origin[0] * k, this.oy - B.origin[1] * k, B.w * k, B.h * k);
    } else {
      g.fillStyle = '#16202C'; g.fillRect(this.ox, top, F.cols * S, (F.rows + 1) * S);
    }
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,4,12,0.35)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    if (this.boardSrc && this.boardCanvas === c) this.boardSrc.update();
    else {
      this.boardSrc?.destroy();
      this.boardSrc = TextureSource.from(c);
      this.boardCanvas = c;
      const tex = new Texture({ source: this.boardSrc });
      if (!this.boardSprite) { this.boardSprite = new Sprite(tex); this.L.board.c.addChild(this.boardSprite); }
      else this.boardSprite.texture = tex;
    }
    this.boardKey = key;
    return !!img;
  }

  /* ------------------------------------------------------------------ the 2D view's router on a stand-in */

  private makeShim(): Record<string, unknown> {
    const self = this;
    const noop = (): void => {};
    let hitLog = Math.log(50), hitN = 0;
    const towerLog = new Map<number, number>();
    const shim: Record<string, unknown> = {
      get now() { return self.now; },
      get fight() { return self.fight; },
      get S() { return self.S; },
      fx: this.fx, parts: this.parts, enemyById: this.enemyById, tvs: this.tvs,
      nums: { pop: noop, damage: noop },
      en: { hit: noop, event: noop },
      el: { event: noop, accent: noop, lvl: 2 },
      impacts: 0, low: false, darkT: -9, warnT: -9, warnBoss: false, gateFlashT: -9,
      rnd: this.rnd,
      hitH: (e: EnemyView | null | undefined) => (e ? this.unitH(e) : 0.2),
      unitGrow: (e: EnemyView) => { const u = this.unitOf(e); return u ? (u.k * u.u.ppt) / this.S : 1.6; },
      muzzle: (t: TowerView, out: { x: number; y: number; z: number }) => {
        const v = this.tvs.get(t.id);
        if (!v) { out.x = t.x; out.y = t.y; out.z = 0.3; return; }
        out.x = t.x + v.mx; out.y = t.y + v.my; out.z = v.mz;
      },
      noteHit(tower: number, amount: number): number {
        const l = Math.log(Math.max(1e-3, amount));
        if (hitN < 40) { hitLog = (hitLog * hitN + l) / (hitN + 1); hitN++; } else hitLog += (l - hitLog) * 0.004;
        if (tower >= 0) { const tl = towerLog.get(tower); towerLog.set(tower, tl === undefined ? l : tl + (l - tl) * 0.2); }
        return Math.exp(l - hitLog);
      },
      relOf: (amount: number) => Math.exp(Math.log(Math.max(1e-3, amount)) - hitLog),
      towerRel: (tower: number) => { const tl = towerLog.get(tower); return tl === undefined ? 1 : Math.exp(tl - hitLog); },
      shake: (a: number) => this.shakeBy(a),
      sparks: (n: number, tint: Tint, x: number, y: number, z: number, speed: number, ang: number, spread: number, life = 0.3) => {
        this.parts.burst(n, tint.g, x, y, z, speed, ang, spread, this.rnd, P_SPARK, life, 1);
      },
      smoke: (n: number, x: number, y: number, z: number, size: number, dark = false) => {
        if (this.parts.smokes > 110) return;
        this.parts.smokes += n;
        for (let i = 0; i < n; i++) this.parts.emit(dark ? P_SMOKE_DARK : P_SMOKE, 0, x + (this.rnd() - 0.5) * size * 0.4, y + (this.rnd() - 0.5) * size * 0.4, z + this.rnd() * 0.1, (this.rnd() - 0.5) * 0.6, (this.rnd() - 0.5) * 0.6, 0.3 + this.rnd() * 0.3, 0.8 + this.rnd() * 0.6, size * (0.8 + this.rnd() * 0.5));
      },
    };
    return shim;
  }

  private shakeT = -9; private shakeA = 0;
  private shakeBy(a: number): void {
    const cur = this.now - this.shakeT < 0.22 ? this.shakeA * (1 - (this.now - this.shakeT) / 0.22) : 0;
    if (a > cur) { this.shakeA = Math.min(this.S * 0.06, a); this.shakeT = this.now; }
  }

  /* ------------------------------------------------------------------ enemies' pictures */

  private artId(e: EnemyView): string { return e.arch ?? KIND_TO_ENEMY[e.kind] ?? e.kind; }
  private tierIx(e: EnemyView): number { return e.arch ? tierOf(e) : e.kind === 'champion' ? 3 : tierOf(e); }
  private unitOf(e: EnemyView): Unit | null { return this.art ? this.art.unit(this.artId(e), this.tierIx(e), UNIT_SCALE) : null; }
  private unitH(e: EnemyView): number { const u = this.unitOf(e); return u ? u.h : 0.2; }

  /* ------------------------------------------------------------------ glow budget (as the 2D view's glowCap) */

  private glowGrid = new Float32Array(1); private glowCols = 1; private glowCell = 1;
  private glowCap(X: number, Y: number, e: number): number {
    if (e <= 0) return 1;
    const cx = Math.floor(X / this.glowCell), cy = Math.floor(Y / this.glowCell);
    if (cx < 0 || cy < 0 || cx >= this.glowCols) return 1;
    const k = cy * this.glowCols + cx;
    if (k >= this.glowGrid.length) return 1;
    const used = this.glowGrid[k], CAP = this.opts.richer ? 2 : 1.4;
    const m = used >= CAP * 2 ? 0 : used >= CAP ? 0.12 : Math.min(1, Math.max(0.12, (CAP - used) / e));
    this.glowGrid[k] = used + e * m;
    return m;
  }
  /** An additive round sprite (glow, halo, fire) through the brightness budget. */
  private gput(l: Layer, f: PFrame, X: number, Y: number, rad: number, alpha: number, r0 = this.art!.fx.r): void {
    const m = this.glowCap(X, Y, alpha * Math.min(2.5, rad / this.S));
    if (m < 0.02) return;
    l.round(f, r0, X, Y, rad, alpha * m);
  }
  private ln(l: Layer, X0: number, Y0: number, X1: number, Y1: number, w: number, col: string, alpha: number): void {
    l.line(this.art!.gen.line, LINE_CORE, X0, Y0, X1, Y1, Math.max(1, w), hexNum(col), alpha);
  }
  private ring(l: Layer, X: number, Y: number, rx: number, ry: number, lw: number, col: string, alpha: number): void {
    if (rx < 0.5 || alpha <= 0.004) return;
    const q = lw / Math.max(1, rx);
    const i = q < 0.085 ? 0 : q < 0.2 ? 1 : 2;
    l.ring(this.art!.gen.rings[i], RING_R, X, Y, rx, ry, hexNum(col), alpha);
  }
  private disc(l: Layer, X: number, Y: number, r: number, col: string, alpha = 1): void { l.round(this.art!.gen.disc, DISC_R, X, Y, r, alpha, hexNum(col)); }
  private fill(l: Layer, x: number, y: number, w: number, h: number, col: string, alpha = 1): void {
    if (w <= 0 || h <= 0) return;
    l.rect(this.art!.gen.white, x, y, w, h, hexNum(col), alpha);
  }

  /* ------------------------------------------------------------------ the frame */

  draw(realSeconds: number): void {
    const F = this.fight;
    if (!F || !this.ready || !this.art) return;
    const dt = Math.max(0, Math.min(0.1, realSeconds || 0));
    this.now += dt; this.frame++;
    const now = this.now, S = this.S, art = this.art, rich = this.opts.richer;
    this.callsNow = 0;
    this.enemyById.clear();
    let crowd = 0;
    for (const e of F.enemies) { this.enemyById.set(e.id, e); if (e.alive) crowd++; }
    // towers: facing at once, the muzzle of that facing (turned onto the target if asked)
    for (const t of F.towers) this.towerState(t, art, rich);
    for (const [id, v] of this.tvs) if (v.seen !== this.frame) this.tvs.delete(id);
    // events: the 2D view's router decides the effects
    (this.shim as { impacts: number }).impacts = 0;
    if (this.glowGrid.length !== (Math.ceil(this.W / Math.max(8, Math.round(S * 0.6))) + 1) * (Math.ceil(this.H / Math.max(8, Math.round(S * 0.6))) + 1)) {
      this.glowCell = Math.max(8, Math.round(S * 0.6)); this.glowCols = Math.ceil(this.W / this.glowCell) + 1;
      this.glowGrid = new Float32Array(this.glowCols * (Math.ceil(this.H / this.glowCell) + 1));
    }
    this.glowGrid.fill(0);
    const evs = this.reader ? this.reader.drain() : [];
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      try { route(this.shim as unknown as View, ev); } catch { this.routeErrors++; }
      this.extra(ev, rich);
    }
    this.fx.sweep(now);
    this.parts.update(dt);
    for (let i = this.dying.length - 1; i >= 0; i--) if (now - this.dying[i].t0 > 0.45) this.dying.splice(i, 1);

    for (const k in this.L) this.L[k].begin();
    this.buildBoard();
    // shake: whole pixels
    let shx = 0, shy = 0;
    const sk = now - this.shakeT;
    if (sk < 0.22 && this.shakeA > 0) { const a = this.shakeA * (1 - sk / 0.22); shx = Math.round(Math.sin(now * 91) * a); shy = Math.round(Math.cos(now * 77) * a); }
    this.world.x = shx; this.world.y = shy;

    this.drawGround(art, rich);
    this.drawTowerGround(art);
    this.drawShadows(art, rich, crowd);
    this.drawSmoke(art);
    this.drawAir(art, 0);
    this.drawStanding(art, rich, crowd);
    this.drawProjectiles(art, rich);
    this.drawLinks(art);
    this.drawAir(art, 1);
    this.drawSparks(art);
    this.drawBars(crowd);
    // checks only: for a tower aimed by hand, the line a shot would fly from its muzzle to a point 4 tiles out
    for (const [id, a] of this.aim) {
      const t = F.tower(id), v = this.tvs.get(id);
      if (!t || !v) continue;
      const X0 = this.ox + (t.x + v.mx) * S, Y0 = this.oy + (t.y + v.my - v.mz) * S;
      const X1 = this.ox + (t.x + Math.cos(a) * 4) * S, Y1 = this.oy + (t.y + Math.sin(a) * 4 - 0.22) * S;
      this.ln(this.L.bars, X0, Y0, X1, Y1, Math.max(1, S * 0.012), '#FFFFFF', 0.9);
    }
    this.drawGate(art);
    for (const k in this.L) this.L[k].end();
    art.pk.flush();
    if (this.artBase && this.artBase !== art) this.artBase.pk.flush();
    this.renderer.render(this.stage);
    this.drawCalls = this.callsNow;
  }

  private towerState(t: TowerView, art: ArtSet, rich: boolean): void {
    let v = this.tvs.get(t.id);
    if (!v) { v = new TV(); v.id = t.id; this.tvs.set(t.id, v); }
    v.seen = this.frame;
    const S = this.S;
    const X = this.ox + t.x * S, Y = this.oy + t.y * S;
    v.visible = X > -S * 1.5 && X < this.W + S * 1.5 && Y > -S * 1.5 && Y < this.H + S * 2;
    const a = this.aim.get(t.id) ?? t.angle;
    v.f = ((Math.round((a / TAU) * 16) % 16) + 16) % 16;
    const grow = 1 + 0.3 * Math.min(1, Math.max(0, (t.level - 1) / 29));
    const Se = Math.round(S * Math.round(grow / 0.05) * 0.05);
    if (v.visible && (!v.look || v.lookS !== Se || (rich && !v.look.soft))) { v.look = art.look(t.weapon, t.sheet.spec?.id ?? null, t.build.secondary, Se, rich); v.lookS = Se; }
    v.spec = t.sheet.spec?.id ?? '';
    const tr = (this.shim.towerRel as (id: number) => number)(t.id);
    v.pw = Math.max(0.85, Math.min(2.2, Math.pow(tr, 0.3)));
    // the turn in the ground plane: from the facing's direction to the fight's angle
    if (this.opts.turned) {
      const af = (v.f / 16) * TAU;
      const g = (q: number): number => Math.atan2(Math.sin(q) / SIN_E, Math.cos(q));
      let d = g(a) - g(af);
      d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
      v.turn = d;
      const c = Math.cos(d), s = Math.sin(d);
      v.m[0] = c; v.m[1] = SIN_E * s; v.m[2] = -s / SIN_E; v.m[3] = c;
    } else { v.turn = 0; v.m[0] = 1; v.m[1] = 0; v.m[2] = 0; v.m[3] = 1; }
    const L = v.look;
    if (!L) { v.mx = 0; v.my = 0; v.mz = 0.3; return; }
    const ms = L.muzzles[v.f], gs = L.grounds[v.f];
    const b = ms.length ? t.shots % ms.length : 0;
    v.barrel = b;
    let hp = 0;
    for (let i = 0; i < ms.length; i++) hp += gs[i][1] - ms[i][1];
    v.hp = ms.length ? hp / ms.length : S * 0.3;
    if (ms.length) {
      const m = v.m;
      // ground point turned about the anchor; the muzzle turned about the head's pivot (the anchor raised by hp)
      const gx = m[0] * gs[b][0] + m[2] * gs[b][1], gy = m[1] * gs[b][0] + m[3] * gs[b][1];
      const qx = ms[b][0], qy = ms[b][1] + v.hp;
      const mxs = m[0] * qx + m[2] * qy, mys = m[1] * qx + m[3] * qy - v.hp;
      v.mx = mxs / S; v.my = gy / S; v.mz = (gy - mys) / S;
      void gx;
    }
  }

  /** The richer effects' own additions to an event (as today: nothing). */
  private extra(ev: FightEvent, rich: boolean): void {
    if (ev.type === 'fire' && ev.tower >= 0) {
      const t = this.fight!.tower(ev.tower), v = t ? this.tvs.get(t.id) : undefined;
      if (t && v && v.look && Math.abs(ev.x - t.x) < 0.05 && Math.abs(ev.y - t.y) < 0.05) {
        const err = Math.abs((((this.aim.get(t.id) ?? t.angle) - this.drawnAngle(v)) % TAU + TAU + Math.PI) % TAU - Math.PI);
        this.errSum += err; this.errN++; if (err > this.errMax) this.errMax = err;
      }
    }
    if (!rich) return;
    const now = this.now;
    switch (ev.type) {
      case 'fire': {
        const t = ev.tower >= 0 ? this.fight!.tower(ev.tower) : null;
        if (!t || Math.abs(ev.x - t.x) > 0.05 || Math.abs(ev.y - t.y) > 0.05) return;
        const v = this.tvs.get(t.id);
        if (!v) return;
        if (t.weapon === 'beam' && t.shots % 20 !== 1) return;
        // a light on the ground under the muzzle
        const st = styleOf(ev.name, t.weapon, ev.source);
        const it = this.fx.add(FX_SPIKE + 10, now, 0.12, t.x + v.mx, t.y + v.my, 0, st.tint); it.r = t.weapon === 'cannon' ? 0.9 : 0.5;
        return;
      }
      case 'explosion': case 'land': {
        const t = ev.tower >= 0 ? this.fight!.tower(ev.tower) : null;
        const st = styleOf(ev.name, t ? t.weapon : ev.weapon ?? 'cannon', ev.source);
        const r = Math.max(0.3, ev.r || 0.4);
        const f = this.fx.add(FX_IMPACT, now, 0.12, ev.x, ev.y, 0.15, TINTS.white); f.r = r * 0.9; f.big = true;
        const g = this.fx.add(FX_RING, now, 0.35, ev.x, ev.y, 0, st.tint); g.r = r * 1.5; g.tint2 = TINTS.white;
        const l = this.fx.add(FX_SPIKE + 10, now, 0.4, ev.x, ev.y, 0, st.tint); l.r = r * 1.6;
        this.parts.burst(6, st.tint.g, ev.x, ev.y, 0.15, 3.2, 0, Math.PI, this.rnd, P_SPARK, 0.45, 1.2);
        return;
      }
      case 'kill': {
        const e = this.enemyById.get(ev.enemy);
        const u = e ? this.unitOf(e) : null;
        if (!e || !u) return;
        const uu = u.u;
        const f = facing(e.hx, e.hy, uu.facings);
        const fr = uu.frames > 1 ? Math.floor((e.walk / uu.stride) * uu.frames) % uu.frames : 0;
        const big = e.rank === 'boss' || e.rank === 'champion';
        if (this.dying.length < 60) this.dying.push({ u, idx: f * uu.frames + (fr < 0 ? fr + uu.frames : fr), x: e.x, y: e.y, t0: now, big });
        for (let i = 0; i < (big ? 16 : 6); i++) this.parts.emit(P_EMBER, TINTS.gold.g, e.x + (this.rnd() - 0.5) * 0.3, e.y + (this.rnd() - 0.5) * 0.15, u.h * (0.4 + this.rnd()), (this.rnd() - 0.5) * 0.3, (this.rnd() - 0.5) * 0.2, 0.6 + this.rnd() * 0.6, 0.5 + this.rnd() * 0.3, 0.7);
        return;
      }
    }
  }

  /** The angle the drawn barrel points (screen), for the read-out of how far it is off the shot. */
  private drawnAngle(v: TV): number {
    const af = (v.f / 16) * TAU;
    if (!this.opts.turned) return af;
    const x = Math.cos(af), y = Math.sin(af), m = v.m;
    return Math.atan2(m[1] * x + m[3] * y, m[0] * x + m[2] * y);
  }

  /* ------------------------------------------------------------------ passes */

  private drawGround(art: ArtSet, rich: boolean): void {
    const S = this.S, now = this.now, L = this.L, fx = art.fx;
    for (const it of this.fx.items) {
      const age = now - it.t0;
      if (age < 0) continue;
      const a = age / it.life;
      const X = this.ox + it.x * S, Y = this.oy + it.y * S;
      if (it.type === FX_SCORCH) { L.decal.round(fx.scorch, fx.rs.scorch, X, Y, it.r * S, Math.min(1, (1 - a) * 1.6) * 0.6); continue; }
      const ga = L.groundAdd;
      if (it.type === FX_BLAST) {
        const q = Math.min(1, age / 0.38);
        if (q < 1) {
          const rr = it.r * S * (0.25 + 1.05 * easeOut(q));
          this.ring(ga, X, Y, rr, rr, Math.max(1.5, S * 0.06 * (1 - q) + S * 0.015), it.tint.main, (1 - q) * 0.9);
          if (this.fx.counts[FX_BLAST] <= 8) this.ring(ga, X, Y, rr * 0.97, rr, Math.max(1, S * 0.015), it.tint.core, (1 - q) * 0.5);
        }
        if (it.r >= 0.9) this.gput(ga, fx.halo[it.tint.g], X, Y, it.r * S * 1.1, (1 - a) * 0.2);
      } else if (it.type === FX_RING) {
        const q = easeOut(a), rr = it.r * S * (0.15 + 0.85 * q);
        if (it.big) this.gput(ga, fx.halo[it.tint.g], X, Y, rr * 1.1, 1 - a);
        this.ring(ga, X, Y, rr, rr, Math.max(1.5, S * (it.big ? 0.14 : 0.05) * (1 - a)), it.tint.main, (1 - a) * 0.95);
        if (this.fx.counts[FX_RING] <= 8 || rich) this.ring(ga, X, Y, rr * 0.75, rr * 0.75, Math.max(1, S * 0.012), it.tint2.core, (1 - a) * 0.6);
      } else if (it.type === FX_PLACE || it.type === FX_SELL) {
        for (let k = 0; k < 3; k++) {
          const q = Math.min(1, Math.max(0, a * 1.4 - k * 0.18));
          if (q <= 0 || q >= 1) continue;
          const rr = S * (0.25 + 0.5 * easeOut(q));
          this.ring(ga, X, Y, rr, rr, Math.max(1, S * 0.025), it.tint.main, (1 - q) * 0.8);
        }
      } else if (it.type === FX_SPIKE + 10) {
        // richer: light thrown on the ground by a muzzle flash or a blast
        this.gput(ga, fx.halo[it.tint.g], X, Y, it.r * S, (1 - a) * 0.9);
      }
    }
  }

  private drawTowerGround(art: ArtSet): void {
    const S = this.S, now = this.now, ga = this.L.groundAdd;
    const rich = this.opts.richer || this.fight!.towers.length <= 14;
    for (const t of this.fight!.towers) {
      const v = this.tvs.get(t.id);
      if (!v || !v.visible) continue;
      const lf = Math.min(1, Math.max(0, (t.level - 1) / 29));
      const X = this.ox + t.x * S, Y = this.oy + t.y * S;
      const R = S * 0.47 * (v.lookS / S || 1);
      if (lf > 0.02) {
        this.ring(ga, X, Y + S * 0.04, R, R * 0.62, Math.max(1, S * (0.012 + 0.02 * lf)), TINTS.bullet.main, 0.12 + 0.5 * lf);
        if (rich) this.gput(ga, art.fx.halo[TINTS.bullet.g], X, Y + S * 0.04, R, 0.25 * lf);
      }
      const spec = !!t.sheet.spec, syn = !!t.sheet.synergy;
      if (spec || syn) {
        const pul = 0.75 + 0.25 * Math.sin(now * 2.6 + t.id);
        const tint = syn ? TINTS.gold : TINTS.rail;
        if (rich) this.gput(ga, art.fx.halo[tint.g], X, Y, R * 1.25, 0.5 * pul);
        this.ring(ga, X, Y + S * 0.03, R * 1.18, R * 0.75, Math.max(1.5, S * 0.03), tint.main, 0.9);
        if (syn && spec) this.ring(ga, X, Y + S * 0.03, R * 1.02, R * 0.64, Math.max(1, S * 0.016), TINTS.rail.main, 0.8);
      }
    }
  }

  private drawShadows(art: ArtSet, rich: boolean, crowd: number): void {
    const S = this.S, l = this.L.shadow;
    for (const t of this.fight!.towers) {
      const v = this.tvs.get(t.id);
      if (!v || !v.look || !v.visible) continue;
      const fr = rich && v.look.soft ? v.look.soft[v.f] : v.look.shadows[v.f];
      const sp = l.img(fr, this.ox + t.x * S, this.oy + t.y * S);
      if (v.turn) this.turnSprite(sp, fr, this.ox + t.x * S, this.oy + t.y * S, v.m, 0);
    }
    void crowd;
    for (const e of this.fight!.enemies) {
      if (!e.alive) continue;
      const X = this.ox + e.x * S, Y = this.oy + e.y * S;
      if (X < -S || X > this.W + S || Y < -S || Y > this.H + S * 2) continue;
      const u = this.unitOf(e);
      if (!u) { l.round(art.fx.blob, art.fx.rs.blob, X + S * 0.04, Y + S * 0.03, e.r * S * 1.3, 0.6); continue; }
      if (rich) l.round(art.fx.blob, art.fx.rs.blob, X + S * 0.02, Y + S * 0.02, Math.max(0.2, e.r) * S * 1.5 * (u.k * u.u.ppt / S / 1.6), 0.55);
      l.img(u.shadows[facing(e.hx, e.hy, u.u.facings)], X, Y);
    }
  }

  /** Puts a sprite drawn at (X, Y) with frame fr through the screen matrix m about the point (px, py - hp). */
  private turnSprite(sp: Sprite, fr: PFrame, px: number, py: number, m: number[], hp: number): void {
    const s = fr.s;
    const sx = Math.round(px) - fr.ax * s, sy = Math.round(py) - fr.ay * s;
    const cx = px, cy = py - hp;
    const tx = cx + m[0] * (sx - cx) + m[2] * (sy - cy), ty = cy + m[1] * (sx - cx) + m[3] * (sy - cy);
    TMP.set(m[0] * s, m[1] * s, m[2] * s, m[3] * s, tx, ty);
    sp.setFromMatrix(TMP);
    (sp as unknown as { _turned: boolean })._turned = true;
  }

  private drawSmoke(art: ArtSet): void {
    const P = this.parts, S = this.S, l = this.L.smoke, fx = art.fx;
    for (let i = 0; i < P.n; i++) {
      const k = P.kind[i];
      if (k !== P_SMOKE && k !== P_SMOKE_DARK && k !== P_DUST && k !== P_DEBRIS && k !== P_COIN) continue;
      const q = P.age[i] / P.life[i];
      const X = this.ox + P.x[i] * S, Y = this.oy + (P.y[i] - P.z[i]) * S;
      if (k === P_DEBRIS) { const s = Math.max(1.5, P.size[i] * S * 0.035); this.fill(l, X - s / 2, Y - s / 2, s, s, '#2A2320', 1 - q * q); continue; }
      if (k === P_COIN) { l.round(fx.coin, fx.rs.coin, X, Y, S * 0.075 * (0.7 + 0.3 * Math.abs(Math.cos(P.age[i] * 14))), q < 0.8 ? 1 : (1 - q) * 5); continue; }
      const f = k === P_DUST ? fx.dust : k === P_SMOKE ? fx.smoke : fx.smokeDark;
      l.round(f, k === P_DUST ? fx.rs.dust : k === P_SMOKE ? fx.rs.smoke : fx.rs.smokeDark, X, Y, P.size[i] * S * (0.25 + 0.4 * q), (1 - q) * (k === P_DUST ? 0.8 : 0.75) * Math.min(1, q * 6 + 0.3));
    }
  }

  private drawStanding(art: ArtSet, rich: boolean, crowd: number): void {
    const F = this.fight!, S = this.S, l = this.L.stand, la = this.L.standAdd;
    const front = art.frontScenery(this.ox, this.oy);
    // counting sort by ground y in 1/32 tile buckets, as the 2D view
    const NB = 32 * 20, cnt = this.bucketCnt, code = this.sortCode, bk = this.sortBk, out = this.sortOut;
    cnt.fill(0);
    let n = 0;
    const put = (y: number, c: number): void => {
      if (n >= code.length) return;
      const b = Math.max(0, Math.min(NB - 1, Math.floor((y + 1) * 32)));
      code[n] = c; bk[n] = b; cnt[b + 1]++; n++;
    };
    for (let i = 0; i < F.enemies.length; i++) { const e = F.enemies[i]; if (e.alive) put(e.y, i << 2); }
    for (let i = 0; i < F.towers.length; i++) put(F.towers[i].y + 0.02, (i << 2) | 1);
    if (front) for (let i = 0; i < front.length; i++) put(front[i].y0, (i << 2) | 2);
    for (let i = 0; i < this.dying.length; i++) put(this.dying[i].y, (i << 2) | 3);
    for (let b = 0; b < NB; b++) cnt[b + 1] += cnt[b];
    for (let k = 0; k < n; k++) out[cnt[bk[k]]++] = code[k];
    const pulse = 0.7 + 0.3 * Math.sin(this.now * 3.1);
    for (let k = 0; k < n; k++) {
      const c = out[k], type = c & 3, i = c >> 2;
      if (type === 0) {
        const e = F.enemies[i];
        const X = this.ox + e.x * S, Y = this.oy + e.y * S;
        if (X < -S * 2 || X > this.W + S * 2 || Y < -S || Y > this.H + S * 3) continue;
        const u = this.unitOf(e);
        if (!u) { this.disc(l, X, Y - Math.max(0.12, e.r) * S * 0.8, Math.max(0.12, e.r) * S, '#7A1E22'); continue; }
        const uu = u.u;
        const f = facing(e.hx, e.hy, uu.facings);
        const fr = uu.frames > 1 ? Math.floor((e.walk / uu.stride) * uu.frames) % uu.frames : 0;
        const idx = f * uu.frames + (fr < 0 ? fr + uu.frames : fr);
        const al = (e.hidden ?? 0) > 0.5 ? 0.35 : 1;
        l.img(u.frames[idx], X, Y, al);
        if (u.white && !(e.status & ST_FROZEN) && e.flash > 0.05 && (rich || crowd < 120)) {
          const big = e.rank === 'boss' || e.rank === 'champion';
          l.img(u.white[idx], X, Y, e.flash * (big ? 0.28 : 0.5) * (rich ? 1.4 : 1));
        }
      } else if (type === 1) {
        const t = F.towers[i], v = this.tvs.get(t.id);
        if (!v || !v.look || !v.visible) continue;
        const Lk = v.look, gx = this.ox + t.x * S, gy = this.oy + t.y * S;
        l.img(Lk.base, gx, gy);
        const rc = t.recoil * S * 0.045, ang = this.drawnAngle(v);
        const hx = gx - Math.cos(ang) * rc, hy = gy - Math.sin(ang) * rc;
        const h = l.img(Lk.heads[v.f], hx, hy);
        if (v.turn) this.turnSprite(h, Lk.heads[v.f], hx, hy, v.m, v.hp);
        if (Lk.hw) { const w = l.img(Lk.hw[v.f], hx, hy); if (v.turn) this.turnSprite(w, Lk.hw[v.f], hx, hy, v.m, v.hp); }
        if (rich && Lk.lights) {
          // the light strips glow: additive, after the standing pass (one batch), breathing slowly
          if (Lk.baseLight) la.img(Lk.baseLight, gx, gy, 0.55 * pulse);
          const g = la.img(Lk.lights[v.f], hx, hy, 0.75 * pulse + 0.25 * t.recoil);
          if (v.turn) this.turnSprite(g, Lk.lights[v.f], hx, hy, v.m, v.hp);
        }
        const lt = this.now - v.levelT;
        if (lt < 0.6) this.gput(la, art.fx.glow[TINTS.gold.g], gx, gy - S * 0.3, S * 0.75, (1 - lt / 0.6) * 0.8);
      } else if (type === 2) {
        const fr = front![i];
        l.img(fr.f, fr.x, fr.y);
      } else {
        // richer: a dying enemy fades through white and lifts away
        const d = this.dying[i], q = (this.now - d.t0) / 0.45;
        const X = this.ox + d.x * S, Y = this.oy + d.y * S - q * S * 0.15;
        const sp = l.img(d.u.frames[d.idx], X, Y, Math.max(0, 1 - q * 1.2));
        const k = 1 + q * 0.12;
        sp.scale.set(k, k); sp.x = Math.round(X) - d.u.frames[d.idx].ax * k; sp.y = Math.round(Y) - d.u.frames[d.idx].ay * k;
        if (d.u.white) {
          const w = l.img(d.u.white[d.idx], X, Y, q < 0.25 ? 0.9 : Math.max(0, 0.9 * (1 - (q - 0.25) / 0.75)));
          w.scale.set(k, k); w.x = sp.x; w.y = sp.y;
        }
      }
    }
  }
  private readonly bucketCnt = new Int32Array(32 * 20 + 1);
  private readonly sortCode = new Int32Array(8192);
  private readonly sortBk = new Int32Array(8192);
  private readonly sortOut = new Int32Array(8192);

  private drawProjectiles(art: ArtSet, rich: boolean): void {
    const F = this.fight!, S = this.S, fx = art.fx, sh = this.L.projShadow, la = this.L.projAdd, lb = this.L.projBody;
    if (!F.projectiles.length) { this.sweepTrails(); return; }
    for (const p of F.projectiles) {
      if (p.kind !== 'shell' && p.kind !== 'bomblet') continue;
      const X = this.ox + p.x * S, Y = this.oy + p.y * S;
      sh.round(fx.blob, fx.rs.blob, X, Y, S * (p.kind === 'shell' ? 0.13 : 0.08) * (1 - p.z * 0.12) * p.size, 0.55);
      if (p.kind === 'shell' && p.t > 0.25) {
        const tint = styleOf(p.look, p.weapon, p.source).tint;
        const rr = S * 0.25 * (1.4 - p.t * 0.6);
        this.ring(sh, this.ox + p.tx * S, this.oy + p.ty * S, rr, rr, Math.max(1, S * 0.015), tint.main, 0.35 * p.t);
      }
    }
    for (const p of F.projectiles) {
      const st = styleOf(p.look, p.weapon, p.source);
      let tint = st.tint;
      const v = p.tower >= 0 ? this.tvs.get(p.tower) : undefined;
      const spec = v && st.fam === 'p' ? v.spec : '';
      const pz = (v ? v.pw : 1) * p.size;
      let x = p.x, y = p.y, z = 0.22;
      let ca = Math.cos(p.angle), sa = Math.sin(p.angle);
      if (p.kind === 'shell' || p.kind === 'bomblet') {
        z = p.z;
        if (z === 0 && p.look === 'plasma.orb') {
          const Ld = Math.hypot(p.tx - p.x0, p.ty - p.y0), u = Ld > 0.01 ? Math.min(1, Math.hypot(p.x - p.x0, p.y - p.y0) / Ld) : 1;
          z = 2.4 * u * (1 - u) + 0.1;
        }
        if (v) { const f = Math.max(0, 1 - p.t * 3); x += v.mx * f; y += v.my * f; z += v.mz * f; }
      } else if (v) {
        // straight from the muzzle to where it flies: the muzzle offset shrinks to nothing over the whole way, so
        // the drawn shot moves on the straight line from the muzzle to its aim point
        const D0 = Math.hypot(p.tx - p.x0, p.ty - p.y0), D = D0 > 0.3 ? D0 : 1.1;
        const d = Math.hypot(p.x - p.x0, p.y - p.y0);
        const f = Math.max(0, 1 - d / D);
        x += v.mx * f; y += v.my * f; z = 0.22 + (v.mz - 0.22) * f;
        if (f > 0) {
          // the heading on the screen along that line
          const dx = p.tx - (p.x0 + v.mx), dy = (p.ty - 0.22) - (p.y0 + v.my - v.mz), dl = Math.hypot(dx, dy);
          if (dl > 1e-4) { ca = dx / dl; sa = dy / dl; }
        }
      }
      const X = this.ox + x * S, Y = this.oy + (y - z) * S;
      if (st.w === 'plasma' || (p.weapon === 'plasma' && (p.kind === 'bullet' || p.kind === 'shell'))) { this.plasmaShot(art, p, X, Y, ca, sa, st.fam === 'p' ? tint : st.tint, st.fam === 'p', pz); continue; }
      switch (p.kind) {
        case 'bullet': case 'fragment': case 'slug': {
          const travelled = Math.hypot(p.x - p.x0, p.y - p.y0);
          const lk = spec === 'rapid' ? 1.4 : spec === 'heavy' ? 0.75 : spec === 'precision' ? 1.3 : 1;
          const wk = spec === 'heavy' ? 2 : spec === 'precision' ? 1.2 : 1;
          if (spec === 'precision') tint = TINTS.gold; else if (spec === 'heavy') tint = TINTS.shell;
          const len = Math.min(travelled + 0.05, (p.kind === 'slug' ? 0.7 : p.kind === 'fragment' ? 0.22 : 0.42) * lk) * S * pz;
          const w = (p.kind === 'slug' ? 0.05 : p.kind === 'fragment' ? 0.018 : 0.028) * S * pz * wk;
          const tx = X - ca * len, ty = Y - sa * len;
          if (rich) la.line(art.gen.soft, SOFT_CORE, X + ca * w, Y + sa * w, X - ca * len * 1.6, Y - sa * len * 1.6, w * 7, hexNum(tint.deep), 0.35);
          this.ln(la, X, Y, tx, ty, w * 3.2, tint.deep, 0.4);
          this.ln(la, X, Y, X - ca * len * 0.7, Y - sa * len * 0.7, w * 1.4, tint.main, 0.95);
          this.ln(la, X, Y, X - ca * len * 0.35, Y - sa * len * 0.35, w * 0.7, tint.core, 1);
          if (p.kind === 'slug' || st.fam !== 'p' || spec === 'heavy') this.gput(la, fx.glow[tint.g], X, Y, S * (p.kind === 'slug' ? 0.22 : 0.14) * pz * wk, 0.8);
          else if (rich) this.gput(la, fx.glow[tint.g], X, Y, S * 0.09 * pz, 0.7);
          break;
        }
        case 'spark': this.gput(la, fx.glow[tint.g], X, Y, S * 0.16 * p.size, 0.7 + 0.3 * Math.sin(this.now * 40 + p.id)); break;
        case 'shell': case 'bomblet': {
          const r = Math.min(S * 0.14, S * (p.kind === 'shell' ? 0.07 : 0.045) * Math.min(1.4, pz) * (spec === 'heavy' ? 1.45 : spec === 'siege' ? 1.2 : 1));
          this.gput(la, fx.glow[tint.g], X, Y, r * 2.6, 0.7);
          this.disc(lb, X, Y, r, '#2A2422');
          this.disc(lb, X - r * 0.3, Y - r * 0.3, r * 0.45, tint.main);
          if (p.kind === 'bomblet' && Math.sin(this.now * 30 + p.id) > 0) this.disc(lb, X, Y, r * 0.3, '#FF3A2A');
          if (p.kind === 'shell' && (this.frame + p.id) % (spec === 'siege' || spec === 'heavy' ? 1 : 3) === 0) this.parts.emit(P_SMOKE, 0, x, y, z, 0, 0, 0.05, 0.5, 0.35 * pz * (spec ? 1.5 : 1));
          break;
        }
        case 'missile': case 'rocket': this.missile(art, p, x, y, z, X, Y, tint, pz * (spec === 'cruise' ? 1.7 : spec === 'swarm' ? 0.75 : 1)); break;
      }
      if (v && v.el >= 0) this.gput(la, fx.glow[ELEMENT_TINT[v.el].g], X, Y, S * 0.12 * Math.min(1.5, pz), 0.75);
    }
    this.sweepTrails();
  }

  private plasmaShot(art: ArtSet, p: ProjectileView, X: number, Y: number, ca: number, sa: number, tint: Tint, own: boolean, pz: number): void {
    const S = this.S, look = p.look, la = this.L.projAdd, fx = art.fx;
    const orb = p.kind === 'shell' || look === 'plasma.orb';
    const fade = orb || p.t <= 0.8 ? 1 : Math.max(0, (1 - p.t) / 0.2);
    if (fade <= 0.01) return;
    const flown = Math.hypot(p.x - p.x0, p.y - p.y0);
    if (orb) {
      const k = Math.min(1.25, pz), pulse = 0.8 + 0.2 * (0.5 + 0.5 * Math.sin((this.now + p.id * 0.37) * TAU * 3));
      this.gput(la, fx.halo[tint.g], X, Y, S * 0.5 * k * pulse, pulse);
      this.gput(la, fx.glow[tint.g], X, Y, S * 0.34 * k, pulse);
      this.disc(la, X, Y, S * 0.11 * k, tint.main, pulse); this.disc(la, X, Y, S * 0.065 * k, tint.core, pulse);
      return;
    }
    if (look === 'plasma.lance') {
      const k = Math.min(1.3, pz), tl = Math.min(flown, 0.8) * S;
      this.ln(la, X, Y, X - ca * tl, Y - sa * tl, S * 0.2 * k, tint.deep, 0.32 * fade);
      this.ln(la, X, Y, X - ca * tl * 0.55, Y - sa * tl * 0.55, S * 0.1 * k, tint.main, 0.55 * fade);
      this.ln(la, X, Y, X - ca * tl * 0.25, Y - sa * tl * 0.25, S * 0.035 * k, tint.core, 0.6 * fade);
      this.gput(la, fx.halo[tint.g], X, Y, S * 0.42 * k, 0.85 * fade);
      const h = S * 0.125 * k;
      this.ln(la, X - ca * h, Y - sa * h, X + ca * h, Y + sa * h, S * 0.2 * k, tint.main, 0.95 * fade);
      this.ln(la, X - ca * h * 0.8, Y - sa * h * 0.8, X + ca * h * 1.15, Y + sa * h * 1.15, S * 0.085 * k, tint.core, fade);
      return;
    }
    if (look === 'plasma.fanShot') {
      const t2 = own ? TINTS.plasmaLight : tint, tl = Math.min(flown, 0.15) * S;
      this.ln(la, X, Y, X - ca * tl, Y - sa * tl, S * 0.06, t2.main, 0.85 * fade);
      this.gput(la, fx.glow[t2.g], X, Y, S * 0.2, fade);
      this.disc(la, X, Y, S * 0.03, t2.core, 1);
      return;
    }
    const k = Math.min(1.4, pz), tl = Math.min(flown, 0.3) * S * k;
    this.ln(la, X, Y, X - ca * tl, Y - sa * tl, S * 0.15 * k, tint.deep, 0.35 * fade);
    this.ln(la, X, Y, X - ca * tl * 0.6, Y - sa * tl * 0.6, S * 0.08 * k, tint.main, 0.75 * fade);
    this.gput(la, fx.glow[tint.g], X, Y, S * 0.22 * k, fade);
    this.disc(la, X, Y, S * 0.04 * k, tint.core, 1);
  }

  private trails = new Map<number, { xs: Float32Array; ys: Float32Array; zs: Float32Array; n: number; seen: number; lx: number; ly: number; smokeD: number }>();
  private missile(art: ArtSet, p: ProjectileView, x: number, y: number, z: number, X: number, Y: number, tint: Tint, size: number): void {
    const S = this.S, la = this.L.projAdd, lb = this.L.projBody;
    let tr = this.trails.get(p.id);
    if (!tr) { tr = { xs: new Float32Array(14), ys: new Float32Array(14), zs: new Float32Array(14), n: 0, seen: 0, lx: x, ly: y, smokeD: 0 }; this.trails.set(p.id, tr); }
    tr.seen = this.frame;
    const moved = Math.hypot(x - tr.lx, y - tr.ly);
    if (tr.n === 0 || moved > 0.06) {
      const m = Math.min(tr.n, tr.xs.length - 1);
      for (let i = m; i > 0; i--) { tr.xs[i] = tr.xs[i - 1]; tr.ys[i] = tr.ys[i - 1]; tr.zs[i] = tr.zs[i - 1]; }
      tr.xs[0] = x; tr.ys[0] = y; tr.zs[0] = z; tr.n = m + 1;
      tr.smokeD += moved; tr.lx = x; tr.ly = y;
      if (tr.smokeD > 0.14) { tr.smokeD = 0; this.parts.emit(P_SMOKE, 0, x, y, z, (this.rnd() - 0.5) * 0.2, (this.rnd() - 0.5) * 0.2, 0.08, 0.9, p.kind === 'rocket' ? 0.28 : 0.4); }
    } else { tr.xs[0] = x; tr.ys[0] = y; tr.zs[0] = z; }
    const small = (p.kind === 'rocket' ? 0.7 : 1) * size;
    for (let i = 0; i < tr.n - 1; i++) {
      const q = i / (tr.n - 1);
      this.ln(la, this.ox + tr.xs[i] * S, this.oy + (tr.ys[i] - tr.zs[i]) * S, this.ox + tr.xs[i + 1] * S, this.oy + (tr.ys[i + 1] - tr.zs[i + 1]) * S, S * 0.05 * (1 - q * 0.7) * small, q < 0.3 ? tint.main : tint.deep, (1 - q) * 0.8);
    }
    let dx = Math.cos(p.angle), dy = Math.sin(p.angle);
    if (tr.n > 1) { const ex = tr.xs[0] - tr.xs[1], ey = tr.ys[0] - tr.ys[1] - (tr.zs[0] - tr.zs[1]); const l = Math.hypot(ex, ey); if (l > 1e-4) { dx = ex / l; dy = ey / l; } }
    const L = S * 0.16 * small;
    this.gput(la, art.fx.glow[tint.g], X - dx * L * 0.6, Y - dy * L * 0.6, S * 0.2 * small, 0.9);
    this.ln(lb, X - dx * L * 0.5, Y - dy * L * 0.5, X + dx * L * 0.5, Y + dy * L * 0.5, Math.max(2, S * 0.05 * small), '#D8DEE6', 1);
    this.ln(lb, X + dx * L * 0.3, Y + dy * L * 0.3, X + dx * L * 0.55, Y + dy * L * 0.55, Math.max(2, S * 0.05 * small), tint === TINTS.missile ? '#FF6A2A' : tint.main, 1);
  }
  private sweepTrails(): void { for (const [id, t] of this.trails) if (t.seen !== this.frame) this.trails.delete(id); }

  private pa = { x: 0, y: 0, z: 0 }; private pb = { x: 0, y: 0, z: 0 };
  private end(id: number, x: number, y: number, tower: number, out: { x: number; y: number; z: number }): void {
    if (id >= 0) { const e = this.enemyById.get(id); out.x = e ? e.x : x; out.y = e ? e.y : y; out.z = e ? this.unitH(e) : 0.2; return; }
    const t = tower >= 0 ? this.fight!.tower(tower) : null;
    if (t && Math.abs(t.x - x) < 0.6 && Math.abs(t.y - y) < 0.6) { (this.shim.muzzle as (t: TowerView, o: typeof out) => void)(t, out); return; }
    out.x = x; out.y = y; out.z = 0.15;
  }

  private drawLinks(art: ArtSet): void {
    const F = this.fight!, S = this.S, now = this.now, l = this.L.links, fx = art.fx;
    for (const k of F.links) {
      const t = k.tower >= 0 ? F.tower(k.tower) : null;
      const st = styleOf(k.look, t ? t.weapon : k.kind === 'beam' ? 'beam' : null, k.source);
      let tint = st.tint;
      this.end(k.a, k.x0, k.y0, k.tower, this.pa);
      this.end(k.b, k.x1, k.y1, -1, this.pb);
      const X0 = this.ox + this.pa.x * S, Y0 = this.oy + (this.pa.y - this.pa.z) * S;
      const X1 = this.ox + this.pb.x * S, Y1 = this.oy + (this.pb.y - this.pb.z) * S;
      const power = Math.max(0, Math.min(1, Math.max(k.power, t ? t.focus : 0)));
      switch (k.kind) {
        case 'beam': {
          const tv = t && st.fam === 'p' ? this.tvs.get(t.id) : undefined;
          const spec = tv ? tv.spec : '', pw = tv ? tv.pw : 1;
          const fl = 0.92 + 0.08 * Math.sin(now * 47 + k.id * 1.7);
          const fan = k.look === 'beam.sweepingLaser';
          const wk = (spec === 'focus' ? 0.85 : spec === 'sweep' ? (fan ? 0.6 : 1.35) : spec === 'pulse' ? 0.35 : 1) * Math.min(1.3, pw) / pw;
          if (spec === 'focus') tint = TINTS.focus;
          const w = S * (Math.max(0.03, k.width * 0.5) + 0.06 * power) * fl * wk * pw;
          this.ln(l, X0, Y0, X1, Y1, w * 4.2, tint.deep, (0.28 + 0.15 * power) * (spec === 'pulse' ? 0.4 : 1));
          this.ln(l, X0, Y0, X1, Y1, w * 1.7, tint.main, spec === 'pulse' ? 0.4 : 0.9);
          this.ln(l, X0, Y0, X1, Y1, w * (spec === 'focus' ? 0.95 : 0.7), tint.core, 1);
          if (spec === 'focus' && power > 0.2) for (let j = 0; j < 2; j++) { const q = (now * 1.6 + j * 0.5) % 1; this.ring(l, X1, Y1, S * (0.12 + 0.35 * q), S * (0.08 + 0.25 * q), Math.max(1, S * 0.02), tint.main, (1 - q) * power * 0.9); }
          this.gput(l, fx.glow[tint.g], X0, Y0, S * (0.18 + 0.12 * power), 0.95);
          this.gput(l, fx.glow[tint.g], X1, Y1, S * (0.26 + 0.28 * power), fl);
          if (this.rnd() < 0.5 + power * 0.5) {
            const ang = Math.atan2(Y0 - Y1, X0 - X1);
            this.parts.burst(1, tint.g, (X1 - this.ox) / S, (Y1 - this.oy) / S + this.pb.z, this.pb.z, 2.2, ang, 1.1, this.rnd, P_SPARK, 0.25, 0.8);
          }
          break;
        }
        case 'held': {
          const w = Math.max(k.width, 0.06) * S * (0.9 + 0.2 * Math.sin(now * 25 + k.id));
          this.ln(l, X0, Y0, X1, Y1, w * 4, tint.deep, 0.35); this.ln(l, X0, Y0, X1, Y1, w * 1.5, tint.main, 0.9); this.ln(l, X0, Y0, X1, Y1, w * 0.5, tint.core, 1);
          this.gput(l, fx.glow[tint.g], X1, Y1, S * 0.35, 1);
          break;
        }
        case 'tracer': {
          this.ln(l, X0, Y0, X1, Y1, S * 0.012, tint.main, 0.45);
          this.gput(l, fx.glow[tint.g], X1, Y1, S * 0.14, 0.9);
          break;
        }
        case 'link': {
          const net = st.fam === 'p' && t ? this.tvs.get(t.id)?.spec === 'network' : false;
          const kk = net ? 1.7 : 1;
          const n = this.fx.jag(X0, Y0, X1, Y1, k.id * 53 + Math.floor(now / 0.06) * 11, S * 0.07, S * 0.12);
          this.strokePts(l, n, tint.deep, S * 0.07 * kk, 0.3); this.strokePts(l, n, tint.main, S * 0.025 * kk, 0.85); this.strokePts(l, n, tint.core, S * 0.01 * kk, 0.95);
          this.gput(l, fx.glow[tint.g], X0, Y0, S * 0.15 * kk, 0.8); this.gput(l, fx.glow[tint.g], X1, Y1, S * 0.15 * kk, 0.8);
          break;
        }
        default: {
          const w = Math.max(0.03, k.width) * S;
          this.ln(l, X0, Y0, X1, Y1, w * 3, tint.deep, 0.3); this.ln(l, X0, Y0, X1, Y1, w * 0.9, tint.main, 0.85);
          this.gput(l, fx.glow[tint.g], X0, Y0, S * 0.13, 0.7); this.gput(l, fx.glow[tint.g], X1, Y1, S * 0.13, 0.7);
        }
      }
    }
    void (null as LinkView | null);
  }

  private strokePts(l: Layer, n: number, col: string, w: number, alpha: number): void {
    const p = (this.fx as unknown as { pts: Float32Array }).pts;
    for (let i = 0; i < n; i++) this.ln(l, p[i * 2], p[i * 2 + 1], p[i * 2 + 2], p[i * 2 + 3], w, col, alpha);
  }

  /** Effects in the air: layer 0 under the units (blasts, discharges, columns), 1 over them (flashes, lines, bolts). */
  private drawAir(art: ArtSet, layer: 0 | 1): void {
    const S = this.S, now = this.now, l = layer ? this.L.air : this.L.airUnder, fx = art.fx, rich = this.opts.richer;
    const boltLow = this.fx.counts[FX_BOLT] > 18, blastLow = this.fx.counts[FX_BLAST] > 8 && !rich, dischargeLow = this.fx.counts[FX_DISCHARGE] > 4;
    const plasmaLow = this.fx.counts[FX_PLASMA] > 24;
    for (const it of this.fx.items) {
      const under = it.type === FX_BLAST || it.type === FX_DISCHARGE || it.type === FX_STRIKE || it.type === FX_LEVEL || it.type === FX_SPIKE;
      if (under !== (layer === 0)) continue;
      const age = now - it.t0;
      if (age < 0) continue;
      const a = age / it.life;
      const X = this.ox + it.x * S, Y = this.oy + (it.y - it.z) * S;
      switch (it.type) {
        case FX_FLASH: {
          const f = 1 - a, k = rich ? 1.35 : 1;
          this.gput(l, fx.glow[it.tint.g], X, Y, it.r * S * (1 + 0.4 * a) * k, f);
          l.round(fx.flash6, fx.rs.flash6, X, Y, it.r * S * 0.7 * (0.8 + 0.3 * a) * k, f * f, 0xffffff, it.seed);
          break;
        }
        case FX_RAIL: case FX_LINE: {
          const X1 = this.ox + it.x1 * S, Y1 = this.oy + (it.y1 - it.z1) * S, w = it.w * S;
          const coreA = Math.max(0, 1 - age / (it.life * (it.n === 2 ? 0.7 : 0.35)));
          if (rich) l.line(art.gen.soft, SOFT_CORE, X, Y, X1, Y1, w * 9 * (1 - 0.4 * a), hexNum(it.tint.deep), 0.4 * (1 - a));
          this.ln(l, X, Y, X1, Y1, w * 4.5 * (1 - 0.4 * a), it.tint.deep, 0.45 * (1 - a));
          this.ln(l, X, Y, X1, Y1, w * 1.6 * (1 - 0.5 * a), it.tint.main, 0.9 * (1 - a));
          if (coreA > 0) this.ln(l, X, Y, X1, Y1, w * 0.7, it.tint.core, coreA);
          if (it.n === 1) {
            const dx = X1 - X, dy = Y1 - Y, Lh = Math.hypot(dx, dy), m = Math.min(14, Math.floor(Lh / (S * 0.8)));
            for (let k = 1; k <= m; k++) { const q = k / (m + 1), rr = S * (0.1 + 0.42 * easeOut(Math.min(1, a * 1.6))) * (1 - q * 0.3); this.ring(l, X + dx * q, Y + dy * q, rr, rr * 0.75, Math.max(1.5, S * 0.03 * (1 - a)), it.tint.main, 0.8 * (1 - a)); }
            this.gput(l, fx.glow[it.tint.g], X1, Y1, S * 0.7 * (1 - a), 1);
          }
          if (it.type === FX_RAIL) { this.gput(l, fx.glow[it.tint.g], X, Y, S * 0.45, coreA); this.gput(l, fx.glow[it.tint.g], X1, Y1, S * 0.3, coreA); }
          break;
        }
        case FX_BOLT: {
          const X1 = this.ox + it.x1 * S, Y1 = this.oy + (it.y1 - it.z1) * S;
          const step = Math.floor(age / 0.045);
          const n = this.fx.jag(X, Y, X1, Y1, it.seed + step * 131, S * (it.big ? 0.16 : 0.11), S * 0.16);
          const f = 1 - a, w = it.w * S;
          if (!boltLow) this.strokePts(l, n, it.tint.deep, w * 5, 0.35 * f);
          this.strokePts(l, n, it.tint.main, w * 2, 0.95 * f);
          this.strokePts(l, n, it.tint.core, Math.max(1, w * 0.8), f);
          this.gput(l, fx.glow[it.tint.g], X1, Y1, S * (it.big ? 0.5 : boltLow ? 0.22 : 0.32), boltLow ? f * 0.5 : f);
          break;
        }
        case FX_BLAST: {
          const R = it.r * S;
          if (age < 0.09 && (!blastLow || rich) && it.r >= (rich ? 0.3 : 0.7)) this.gput(l, fx.glow[TINTS.white.g], X, Y - R * 0.15, R * 1.1, 1 - age / 0.09);
          const q = Math.min(1, age / (it.life * 0.85));
          this.gput(l, fx.fire[it.tint.g], X, Y - R * 0.2 * q, R * (0.45 + 0.55 * easeOut(q)), Math.pow(1 - q, 1.4));
          if (it.tint2 !== it.tint) this.gput(l, fx.halo[it.tint2.g], X, Y, R * 1.2, Math.pow(1 - q, 2) * 0.8);
          break;
        }
        case FX_DISCHARGE: {
          const f = 1 - a, step = Math.floor(age / 0.04), rays = dischargeLow ? 3 : 6;
          for (let k = 0; k < rays; k++) {
            const ang = (k / rays) * TAU + hash(it.seed + k) * 0.8, len = it.r * S * (0.55 + 0.45 * hash(it.seed + k * 13 + step));
            const n = this.fx.jag(X, Y, X + Math.cos(ang) * len, Y + Math.sin(ang) * len * 0.85, it.seed + k * 71 + step * 17, S * 0.07, S * 0.08);
            if (!dischargeLow) this.strokePts(l, n, it.tint.deep, S * 0.08, 0.3 * f);
            this.strokePts(l, n, it.tint.main, S * 0.03, 0.9 * f);
            this.strokePts(l, n, it.tint.core, Math.max(1, S * 0.012), f);
          }
          this.gput(l, fx.glow[it.tint.g], X, Y, it.r * S * 0.5 * (1 + a * 0.3), f * 0.85);
          break;
        }
        case FX_STRIKE: case FX_LEVEL: {
          const f = a < 0.12 ? a / 0.12 : 1 - (a - 0.12) / 0.88;
          const big = it.type === FX_LEVEL ? (it.r > 0 ? it.r : 1) : 1;
          const yb = this.oy + it.y * S;
          const h = it.type === FX_LEVEL ? S * 1.5 * big : Math.min(S * 7, yb);
          const w = it.type === FX_LEVEL ? S * 0.28 * big * (1 - a * 0.4) : it.r * S * (1 - a * 0.5) * 1.8;
          const col = fx.column[it.tint.g];
          l.rect(col, X - w, yb - h, w * 2, h, 0xffffff, f * 0.9);
          this.gput(l, fx.glow[it.tint.g], X, yb - S * 0.3, S * 0.75 * big * f, 1);
          break;
        }
        case FX_MARK: {
          const q = easeOut(Math.min(1, a * 2.2)), rr = S * (0.55 - 0.3 * q);
          this.ring(l, X, Y, rr, rr, Math.max(1.5, S * 0.03), it.tint.main, 1 - a);
          break;
        }
        case FX_IMPACT: {
          this.gput(l, fx.glow[it.tint.g], X, Y, it.r * S * (0.7 + 0.5 * a), 1 - a);
          if (it.big) l.round(fx.flare, fx.rs.flare, X, Y, S * 0.55 * (0.9 + a * 0.4), (1 - a) * (1 - a), 0xffffff, it.seed * 0.01);
          break;
        }
        case FX_PLASMA: {
          const f = 1 - a;
          if (it.n === PL_PUFF) { this.gput(l, fx.glow[it.tint.g], X, Y, it.r * S * (0.75 + 0.45 * a), f); if (!plasmaLow) this.gput(l, fx.halo[it.tint.g], X, Y, it.r * S * 1.25, f * 0.55); }
          else if (it.n === PL_HIT) { this.gput(l, fx.glow[it.tint.g], X, Y, it.r * S * (1 + 0.3 * a), f); if (it.big) { const rr = S * 0.5 * easeOut(a); this.ring(l, X, Y, rr, rr * 0.8, Math.max(1.5, S * 0.035 * f + 1), it.tint.main, f * 0.9); } }
          else if (it.n === PL_SHARDS) { if (a < 0.35) { const q = a / 0.35; this.ring(l, X, Y, it.r * S * (1 + q * 0.35), it.w * S * (1 + q * 0.2), Math.max(1.5, S * 0.03 * (1 - q) + 1), it.tint.core, (1 - q) * 0.9); } }
          break;
        }
        case FX_STUN: { const rr = S * (0.15 + 0.3 * easeOut(a)); this.ring(l, X, Y, rr, rr * 0.45, Math.max(1, S * 0.02), '#FFE14A', 1 - a); break; }
        case FX_SPIKE: {
          const f = 1 - a, h = it.r * S * 1.6;
          this.ln(l, X, Y + S * 0.1, X, Y - h, S * 0.05 * f, it.tint.main, f * 0.9);
          this.ln(l, X, Y + S * 0.1, X, Y - h, S * 0.018, it.tint.core, f);
          this.gput(l, fx.glow[it.tint.g], X, Y, it.r * S * (0.6 + 0.4 * a), 1);
          break;
        }
      }
    }
  }

  private drawSparks(art: ArtSet): void {
    const P = this.parts, S = this.S, l = this.L.air, rich = this.opts.richer;
    for (let i = 0; i < P.n; i++) {
      const k = P.kind[i];
      if (k !== P_SPARK && k !== P_EMBER) continue;
      const q = P.age[i] / P.life[i];
      const X = this.ox + P.x[i] * S, Y = this.oy + (P.y[i] - P.z[i]) * S;
      const t = TINT_LIST[P.tint[i]];
      if (k === P_SPARK) {
        const L = 0.035 * (1 - q) * P.size[i];
        const X1 = X - P.vx[i] * L * S, Y1 = Y - (P.vy[i] - P.vz[i]) * L * S;
        this.ln(l, X, Y, X1, Y1, Math.max(2, S * 0.05), t.main, 0.35);
        this.ln(l, X, Y, X1, Y1, Math.max(1, S * 0.016), t.core, 1);
        if (rich) this.gput(l, art.fx.glow[t.g], X, Y, S * 0.05 * P.size[i], 0.6 * (1 - q));
      } else this.gput(l, art.fx.glow[t.g], X, Y, P.size[i] * S * 0.12, 1 - q);
    }
  }

  private hpLag = new Map<number, number>();
  private frontId = new Int32Array(6); private frontD = new Float32Array(6);
  private drawBars(crowd: number): void {
    const S = this.S, l = this.L.bars, F = this.fight!;
    const many = crowd > 40, bh = Math.max(2, Math.round(S * 0.042));
    if (many) {
      this.frontId.fill(-1); this.frontD.fill(-1);
      for (const e of F.enemies) {
        if (!e.alive || e.rank !== 'normal' || e.hp >= e.maxHp) continue;
        let k = -1, lo = Infinity;
        for (let i = 0; i < 6; i++) if (this.frontD[i] < lo) { lo = this.frontD[i]; k = i; }
        if (e.d > lo) { this.frontD[k] = e.d; this.frontId[k] = e.id; }
      }
    }
    for (const e of F.enemies) {
      if (!e.alive) continue;
      const boss = e.rank === 'boss', champ = e.rank === 'champion';
      const hurt = e.hp < e.maxHp - 1e-6 || (e.maxShield > 0 && e.shield < e.maxShield);
      if (!hurt && !boss && !champ) continue;
      if (many && e.rank === 'normal') { let f = false; for (let i = 0; i < 6; i++) if (this.frontId[i] === e.id) f = true; if (!f) continue; }
      const X = this.ox + e.x * S, Y = this.oy + e.y * S;
      if (X < -S || X > this.W + S || Y < -S || Y > this.H + S * 2) continue;
      const w = Math.round(S * (boss ? 1.3 : champ ? 0.9 : e.rank === 'elite' ? 0.6 : 0.48));
      const h = boss ? bh + 3 : champ ? bh + 1 : bh;
      const x0 = Math.round(X - w / 2), y0 = Math.round(Y - this.unitH(e) * 2 * S - S * 0.14 - h);
      const q = Math.max(0, Math.min(1, e.hp / e.maxHp));
      let lag = this.hpLag.get(e.id);
      if (lag === undefined || lag < q) lag = q;
      lag = Math.max(q, lag - 0.9 / 60);
      this.hpLag.set(e.id, lag);
      this.fill(l, x0 - 1, y0 - 1, w + 2, h + 2, boss || champ ? '#3A2A08' : '#05080E');
      this.fill(l, x0, y0, w, h, '#20262E');
      if (lag > q) this.fill(l, x0 + Math.round(w * q), y0, Math.round(w * (lag - q)), h, '#F4E6D0');
      this.fill(l, x0, y0, Math.round(w * q), h, q > 0.5 ? '#62E36C' : q > 0.25 ? '#F2C83A' : '#FF4A3A');
      if (e.maxShield > 0 && e.shield > 0) { const s = Math.min(1, e.shield / e.maxShield); this.fill(l, x0 - 1, y0 - 4, w + 2, 4, '#05080E'); this.fill(l, x0, y0 - 3, Math.round(w * s), 2, '#9FE4FF'); }
    }
    if (this.frame % 120 === 0 && this.hpLag.size > 600) for (const id of this.hpLag.keys()) if (!this.enemyById.has(id)) this.hpLag.delete(id);
  }

  private drawGate(art: ArtSet): void {
    const F = this.fight!, S = this.S, L = F.lane, l = this.L.gate;
    if (!L.px.length || !(F.gateMax > 0)) return;
    const n = L.px.length - 1;
    const gx = L.px[n], gy = Math.min(F.rows - 0.75, L.py[n] - 0.75);
    const X = this.ox + gx * S, Y = Math.round(this.oy + gy * S);
    const q = Math.max(0, Math.min(1, F.gate / F.gateMax));
    const fl = Math.max(0, 1 - (this.now - (this.shim.gateFlashT as number)) / 0.6);
    const shake = fl > 0 ? Math.round(Math.sin(this.now * 70) * S * 0.03 * fl) : 0;
    const w = Math.round(S * 1.5), h = Math.max(4, Math.round(S * 0.13)), x0 = Math.round(X - w / 2) + shake;
    if (fl > 0) this.gput(this.L.gateAdd, art.fx.glow[TINTS.red.g], X, Y + S * 0.3, S * 1.3, 0.9 * fl);
    this.fill(l, x0 - 3, Y - 3, w + 6, h + 6, '#05080F', 0.85);
    const segs = 10, gap = Math.max(1, Math.round(S * 0.015)), sw = (w - gap * (segs - 1)) / segs;
    const col = q > 0.5 ? '#5CE8FF' : q > 0.25 ? '#FFC23A' : '#FF4A3A';
    for (let i = 0; i < segs; i++) {
      const sx = Math.round(x0 + i * (sw + gap)), ex = Math.round(x0 + i * (sw + gap) + sw);
      const f = Math.max(0, Math.min(1, q * segs - i));
      this.fill(l, sx, Y, ex - sx, h, '#1B2636');
      if (f > 0) this.fill(l, sx, Y, Math.round((ex - sx) * f), h, fl > 0.5 ? '#FFFFFF' : col);
    }
    const lw = Math.max(1, Math.round(S * 0.012)), sc = fl > 0 ? '#FF6A5A' : '#3A5878';
    this.fill(l, x0 - 3, Y - 3, w + 6, lw, sc); this.fill(l, x0 - 3, Y + h + 3 - lw, w + 6, lw, sc);
    this.fill(l, x0 - 3, Y - 3, lw, h + 6, sc); this.fill(l, x0 + w + 3 - lw, Y - 3, lw, h + 6, sc);
  }

  /* ------------------------------------------------------------------ read-out */

  info(): PixiInfo {
    let sprites = 0;
    for (const k in this.L) sprites += this.L[k].n;
    const sets = [this.artBase, this.art !== this.artBase ? this.art : null].filter((a): a is ArtSet => !!a);
    const pages = sets.reduce((n, a) => n + a.pk.pages.length, 0);
    return {
      sprites: sprites + (this.boardSprite ? 1 : 0), drawCalls: this.drawCalls, textures: pages + 1, pages,
      packed: Object.fromEntries(Object.entries(this.artBase?.px ?? {}).map(([k, v]) => [k, Math.round(v * 4 / 104857.6) / 10])),
      usedMB: Math.round((sets.reduce((n, a) => n + a.pk.pixels * 4, 0) / 1048576) * 10) / 10,
      pageMB: Math.round((sets.reduce((n, a) => n + a.pk.bytes, 0) / 1048576) * 10) / 10,
      buildMs: Math.round(sets.reduce((n, a) => n + a.buildMs, 0)),
      W: this.W, H: this.H, S: this.S, renderer: this.rendererName, fx: this.fx.count, particles: this.parts.n, routeErrors: this.routeErrors,
      barrelErrDeg: { mean: this.errN ? Math.round(((this.errSum / this.errN) * 180 / Math.PI) * 10) / 10 : 0, max: Math.round((this.errMax * 180 / Math.PI) * 10) / 10, n: this.errN },
      pending: this.pics.pending, failures: this.pics.failures.slice(0, 5),
    };
  }
  /** Board point (tiles) to CSS px inside the canvas. */
  clientOf(x: number, y: number): { cx: number; cy: number } { return { cx: (this.ox + x * this.S) / this.ratio, cy: (this.oy + y * this.S) / this.ratio }; }
  resetBarrelStats(): void { this.errSum = 0; this.errMax = 0; this.errN = 0; }

  /** Every picture the board needs right now has been asked for and is in (for the warm-up before measuring). */
  warm(): boolean { return this.pics.pending === 0 && this.frame > 5; }

  destroy(): void {
    this.reader?.close(); this.reader = null;
    this.art?.destroy(); if (this.artBase !== this.art) this.artBase?.destroy();
    this.renderer?.destroy();
  }
}

const TMP = new Matrix();
function facing(dx: number, dy: number, n: number): number { const a = Math.atan2(dy, dx); return ((Math.round((a / TAU) * n) % n) + n) % n; }
function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }
function hash(n: number): number { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
void RANGE_UNITS_PER_TILE;

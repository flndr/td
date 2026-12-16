// The board view: draws a FightView every animation frame at the device's real resolution.
// Draw order: board layer; ground (fields, element zones, decals, rings, build marks, range); shadows; element colour
// at the feet; ground statuses; element blasts and implosions; standing sprites sorted by ground y (front scenery,
// towers, enemies: frozen ones iced, pulled ones leaning); overhead statuses; pull streaks; smoke; projectiles;
// standing lines; air effects (element spreads, jumps, freezes, flares, a field's lightning); sparks; bars and element
// meter lines and marks; tower hud (spin, charge, pips); the marks of TOWER_UI 2.1 (level pill, element mark, tabs,
// gem) in screen space at CSS px sizes; selection and ghost; numbers; screen warnings.
// The element layer is ./elements.ts (its own quality, 'full' or 'reduced', and automatic thinning).
import { RANGE_UNITS_PER_TILE, type WeaponId } from '../contract';
import {
  ST_BURNING, ST_CHARGED, ST_EXPOSED, ST_FROZEN, ST_LOCKED, ST_MARKED, ST_PULLED, ST_RESISTING, ST_SHIELDED, ST_SHREDDED, ST_SLOWED, ST_STAGGERED, ST_STUNNED,
  KIND_TO_ENEMY, type EnemyKind, type EnemyView, type EventReader, type FieldView, type FightEvent, type FightView, type LinkView, type ProjectileView, type TowerView,
} from '../sim';
import { blit, canvasOwner, Images, makeCanvas, newOwned, ownedPixels, releaseOwned, Sheet, type Owned, type PF } from './atlas';
import { Fx, FX_LEVEL, gput, Particles, P_EMBER, P_SMOKE, P_SMOKE_DARK, P_SPARK, type Cam } from './fx';
import { Numbers } from './numbers';
import { styleOf, TINTS, type Tint } from './palette';
import { put, Sprites } from './sprites';
import { TowerArt, type TowerLook } from './towers';
import { ahead, AHEAD, aimAt, AimStats, Launch, MAX_BARRELS, oldBarrelsAsked, SIN_E, setHead, wrapAngle, type AimReport, type Head } from './aim';
import { artOf, overlayArt, WORLD, type ArtRef, type WUnit } from './world';
import { EnemyLayer, TIER_SCALE, tierOf } from './enemies';
import { route, towerLine } from './events';
import { elIndex, ElementLayer, type EffectsQuality } from './elements';
import { RichLayer } from './rich';
import { drawTracer } from './richpics';
import { BOSS_IDS } from '../contract';
import { ELEMENT_TINT } from './palette';
import { blinkAlpha, fitTile, laneTilesIn, liftNeed, MarkArt, markPlan, popScale, stackFor, type Cell, type MarkNeeds, type MarksSource, type Rim } from './marks';

/** What the view reads: the fight's read side and its events, through its own reader when the fight offers
 *  subscribe() (so the interface can read events too), else the default drainEvents(). */
export type Fight = FightView & { drainEvents(): readonly FightEvent[]; subscribe?(): EventReader };

export interface BoardViewOptions {
  /** Prefix for image URLs (default '': relative to the page, as the art manifests give them). */
  base?: string;
  quality?: 'high' | 'low';
  /** The element effects' quality (default 'full'), apart from the simulation. */
  effects?: EffectsQuality;
  /** Thin the element effects by themselves when a frame's drawing runs over budget (default true). */
  autoThin?: boolean;
  /** Highest device pixel ratio used (default 3). */
  maxDpr?: number;
}

/** The placing preview; `lane` (default true): the lane inside the ring lit in gold (never on a bad pad). */
export interface GhostSpec { weapon: WeaponId; c: number; r: number; ok: boolean; range: number; lane?: boolean }

export interface ViewInfo { boss: string | null; bossMB: number; zones: number; elementFx: number; elementThin: number; effects: EffectsQuality; fields: number; links: number; fxByType: number[]; enemies: number; towers: number; projectiles: number; fx: number; particles: number; numbers: number; S: number; dpr: number; world: string }

const TAU = Math.PI * 2;
/** An aim point (tiles, its height) and the event it came from. */
interface AimPt { x: number; y: number; z: number; ev: FightEvent | null; link: number }
/** Shots that leave at an angle to the barrel by design: only one of a fan can run along it. */
const SIDE_LOOKS = new Set(['beam.sweepingLaser', 'railgun.side', 'plasma.fanShot']);
/** A straight shot or a line less than this far (tiles, across on the screen) off its drawn barrel's line is laid
 *  onto it; the head holds still for a change of aim under STICK radians. */
const LAY = 0.12;
const STICK = (0.5 * Math.PI) / 180;
/** Between shots the head follows in steps of at least this (radians): it keeps its picture longer. */
const EASE_STEP = (1.5 * Math.PI) / 180;
/** Seconds after a tower's change of target in which its shots are also measured apart. */
const SWITCHED = 0.3;
/** The turned shadow's step (radians): a soft shadow a degree or two off is not seen. */
const SHADOW_STEP = (3 * Math.PI) / 180;
/** The height (tiles) a flat shot is drawn at when it reaches its aim point. */
const SHOT_Z = 0.22;
/** A shot that flies on a straight line to its aim point (not lobbed, not a missile that steers). */
function isStraight(p: ProjectileView): boolean { return p.kind !== 'shell' && p.kind !== 'bomblet' && p.kind !== 'missile' && p.kind !== 'rocket'; }
/** The way a shot has flown so far (its heading before it has moved). */
function heading(p: ProjectileView): number {
  const dx = p.x - p.x0, dy = p.y - p.y0;
  return dx * dx + dy * dy > 1e-6 ? Math.atan2(dy, dx) : p.angle;
}
/** Where a straight shot is going: at its aim point's distance along the way it has flown so far (the fight may
 *  have turned it within the ticks before it is first drawn), or its aim point before it has moved. */
function aimPoint(p: ProjectileView, out: { x: number; y: number }): void {
  const dx = p.x - p.x0, dy = p.y - p.y0, d = Math.hypot(dx, dy);
  if (d < 1e-3) { out.x = p.tx; out.y = p.ty; return; }
  const D = Math.max(d, Math.hypot(p.tx - p.x0, p.ty - p.y0));
  out.x = p.x0 + (dx / d) * D; out.y = p.y0 + (dy / d) * D;
}
/** A plasma field's layers' strength: the disc, the glow inside the rim, the swirl, the rim, the rim's core line. */
const PLASMA_ALPHA = [0.3, 0.2, 0.45, 0.95, 0.5] as const;
const BOSS_SET = new Set<string>(BOSS_IDS);

/** Per tower drawing state. */
export class TV implements Head {
  /** The drawn barrel's direction on the screen and the facing drawn (./aim.ts). */
  id = -1; ang = 0; f = 0; barrel = 0; seen = 0; levelT = -9; lift = 0;
  /** The head's turn onto the shot (./aim.ts Head): matrix, pivot height, muzzles per barrel, their centre. */
  m0 = 1; m1 = 0; m2 = 0; m3 = 1; turned = false; turn = 0; hp = 0; nb = 0;
  /** The turned shadow, kept while its turn (in steps of SHADOW_STEP) and picture stay. */
  shC: HTMLCanvasElement | null = null; shP: PF | null = null; shQ = 0; shAx = 0; shAy = 0; shW = 0; shH = 0;
  /** The turned head and hardware, kept while their turn and pictures stay (headTurned). */
  hdC: HTMLCanvasElement | null = null; hdP: PF | null = null; hdW: PF | null = null; hdT = 0; hdH = 0; hdAx = 0; hdAy = 0; hdWd = 0; hdHt = 0;
  /** What the head showed last frame (it is kept only once it holds still). */
  hlP: PF | null = null; hlW: PF | null = null; hlT = 0; hlH = 0;
  mxs = new Float64Array(MAX_BARRELS); mys = new Float64Array(MAX_BARRELS); gys = new Float64Array(MAX_BARRELS);
  cx = 0; cy = 0; cz = 0.3;
  /** Held on its last shot until then (the shot is still leaving); that shot's lead from its target (tiles), the
   *  target it was for, and the height its line ends at. */
  hold = -9; lx = 0; ly = 0; ltg = -1; lz = 0.22;
  /** The projectile the head was aimed along last, and whether its aim point lay under the barrel. */
  aimP = -1; aimNear = false;
  /** The frame in which it fired a line together with a projectile (the line then follows the projectile's barrel). */
  withShot = -1;
  /** The frame in which its aim point lay under or behind its muzzles (its line then is not laid onto the barrel). */
  under = -1;
  /** The frame in which the head was aimed through this frame's line or standing line (lineAim, linkAim). */
  aimedBy = -1;
  /** Its target, and when it last changed (for the measurement of shots right after a change of target). */
  tg = -1; tgT = -9;
  /** Tile size the look was built for (grows with level), and the growth factor. */
  lookS = 0; grow = 1;
  /** Keystones seen ('spec|synergy'), null before the first frame. */
  ks: string | null = null;
  /** Its specialization keystone (a PATHS id, '' none) and its hit power against the wave (1 = ordinary). */
  spec = ''; pw = 1;
  look: TowerLook | null = null;
  /** Its element (ELEMENT_IDS index, -1 none). */
  el = -1;
  /** Muzzle of the current barrel: ground offset (tiles) and height (tiles). */
  mx = 0; my = 0; mz = 0.3;
  /** Plasma: when its last muzzle flash was drawn (a Storm's fan is one flash, not five). */
  pf = -9;
  /** The marks (2.1): what the source said and what it was asked about (asked again when any of these change),
   *  the level and tabs seen last, and when each popped. */
  nd: MarkNeeds | null = null; ndB: unknown = null; ndS: unknown = null; ndL = -1; ndP = -1; ndT = -9;
  mLv = -1; mLvT = -9; mGold = -1; mGoldT = -9; mEl = -1; mElT = -9; mGem = -1; mGemT = -9;
}

class Trail {
  xs = new Float32Array(14); ys = new Float32Array(14); zs = new Float32Array(14); n = 0; seen = 0; lx = 0; ly = 0; smokeD = 0;
}

export interface UnitGfx {
  u: WUnit; art: ArtRef; spr: Sheet | null; sh: Sheet | null; h: number; /** drawing scale, device px per source px */ k: number; tier: number;
  /** A boss's overlays (one sheet each, frames index = facing; body and overlays keep their outline apart), the
   *  index of each overlay id, and the Broodmother's egg sprite. */
  ovs: Sheet[] | null; ovIx: Record<string, number> | null; egg: Sheet | null;
}

export class View implements Cam {
  readonly g: CanvasRenderingContext2D;
  S = 40; ox = 0; oy = 0; low = false;
  W = 1; H = 1; dpr = 1;
  now = 0;
  frame = 0;
  readonly images: Images;
  readonly towerArt: TowerArt;
  sp: Sprites | null = null;
  readonly fx = new Fx();
  readonly parts = new Particles(2400);
  readonly nums = new Numbers();
  readonly tvs = new Map<number, TV>();
  private tvPool: TV[] = [];
  private trails = new Map<number, Trail>();
  private trailPool: Trail[] = [];
  private hpLag = new Map<number, number>();
  private units = new Map<string, (UnitGfx | null)[]>();
  /** Enemy kind by id for this frame's events (enemies that died this tick are still in the list). */
  readonly enemyById = new Map<number, EnemyView>();
  private boardLayer: HTMLCanvasElement | null = null;
  private boardDirty = true;
  private boardHasArt = false;
  private front: { pf: PF[]; at: [number, number][]; y: number[] } | null = null;
  private selected: number | null = null;
  private ghostSpec: GhostSpec | null = null;
  private buildPath: Path2D | null = null;
  warnT = -9; warnBoss = false;
  impacts = 0;
  private rs = 12345;
  readonly rnd = () => { this.rs = (this.rs * 16807) % 2147483647; return (this.rs - 1) / 2147483646; };
  private maxDpr: number;
  private destroyed = false;
  private reader: EventReader | null = null;
  // brightness budget: additive glow granted per cell of 0.6 tiles, reset every frame
  private glowGrid = new Float32Array(1);
  private glowCols = 1;
  private glowCell = 1;
  glowCap(X: number, Y: number, e: number): number {
    if (e <= 0) return 1;
    const cx = Math.floor(X / this.glowCell), cy = Math.floor(Y / this.glowCell);
    if (cx < 0 || cy < 0 || cx >= this.glowCols) return 1;
    const k = cy * this.glowCols + cx;
    if (k >= this.glowGrid.length) return 1;
    const used = this.glowGrid[k];
    const CAP = this.rich ? 2 : 1.4;
    // a little over budget: dimmed; far over: not drawn at all (saves the fill as well)
    const m = used >= CAP * 2 ? 0 : used >= CAP ? 0.12 : Math.min(1, Math.max(0.12, (CAP - used) / e));
    this.glowGrid[k] = used + e * m;
    return m;
  }
  /** Dev: per stage milliseconds, summed (set to a Float64Array to measure). */
  prof: Float64Array | null = null;
  /** The elements' layer: zones, statuses on enemies, element events, tower badges (./elements.ts). */
  readonly el: ElementLayer;
  /** The enemy layer: defences, spawning, tiers and modifiers, boss phases (./enemies.ts). */
  readonly en: EnemyLayer;
  /** The richer effects (the effects setting 'rich', not in low quality): ./rich.ts. `rich`: on this frame (./fx.ts
   *  reads it as Cam.rich); off, everything draws as with 'full'. */
  readonly richer: RichLayer;
  rich = false;

  constructor(readonly canvas: HTMLCanvasElement, readonly fight: Fight, opts: BoardViewOptions = {}) {
    this.g = canvas.getContext('2d', { alpha: false })!;
    this.images = Images.shared(opts.base ?? '');
    this.images.retryFailed();
    this.unlisten = this.images.listen(() => { this.boardDirty = true; });
    this.towerArt = new TowerArt(this.images);
    this.reader = typeof fight.subscribe === 'function' ? fight.subscribe() : null;
    this.low = opts.quality === 'low';
    this.maxDpr = opts.maxDpr ?? 3;
    // (the canvases made here are this view's own: ./atlas.ts)
    const was = canvasOwner(this.owned);
    try {
      this.resize();
      this.el = new ElementLayer(this);
      this.en = new EnemyLayer(this);
      this.richer = new RichLayer(this);
    } finally { canvasOwner(was); }
    if (opts.effects) this.el.setQuality(opts.effects);
    if (opts.autoThin === false) this.el.autoThin = false;
  }

  /* ------------------------------------------------------------------ layout */

  resize(): void {
    const cw = Math.max(1, this.canvas.clientWidth || this.canvas.width), ch = Math.max(1, this.canvas.clientHeight || this.canvas.height);
    const dpr = Math.min(this.maxDpr, Math.max(1, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)));
    const W = Math.round(cw * dpr), H = Math.round(ch * dpr);
    if (this.canvas.width !== W) this.canvas.width = W;
    if (this.canvas.height !== H) this.canvas.height = H;
    this.W = W; this.H = H; this.dpr = dpr;
    const F = this.fight;
    // half a tile free on every side: towers in the outer columns and their marks are never cut (F13)
    const S = fitTile(W, H, F.cols, F.rows);
    const changed = S !== this.S || !this.sp;
    this.S = S;
    this.ox = Math.round((W - F.cols * S) / 2);
    this.oy = Math.round((H - (F.rows + 1) * S) / 2 + 0.5 * S);
    if (changed) {
      this.sp = new Sprites(S);
      this.units.clear();
      this.towerArt.reset();
      this.front = null;
      for (const tv of this.tvs.values()) { tv.look = null; tv.lookS = 0; }
    }
    this.boardDirty = true;
    this.buildPath = null;
    this.lanePath = null;
    this.glowCell = Math.max(8, Math.round(S * 0.6));
    this.glowCols = Math.ceil(W / this.glowCell) + 1;
    this.glowGrid = new Float32Array(this.glowCols * (Math.ceil(H / this.glowCell) + 1));
    this.clampCam();
  }

  /* ------------------------------------------------------------------ the camera
   * The board is drawn in its own "base" device pixels (S, ox, oy: the whole board fitted, as at 1x) through one
   * transform: screen = base * zoom + (camX, camY), in the canvas's device pixels (never a CSS stretch). Everything
   * that maps the screen back to the board (toBoard: tileAt, pointAt, towerAt, enemyAt) inverts that same transform.
   * At zoom 1 the camera is the identity, so the frame costs what it did. Zoom 1 to 2; the view is clamped so the
   * board always fills the canvas (centred on an axis where the zoomed board is still smaller than the canvas). */
  zoom = 1;
  camX = 0;
  camY = 0;
  static readonly MAX_ZOOM = 2;
  private anim: { z0: number; z1: number; ax: number; ay: number; t: number; dur: number } | null = null;

  private clampCam(): void {
    const z = Math.max(1, Math.min(View.MAX_ZOOM, this.zoom));
    this.zoom = z;
    if (z <= 1.0005) { this.zoom = 1; this.camX = 0; this.camY = 0; return; }
    const S = this.S, F = this.fight;
    // the board and the half tile round it: zoomed in, the outer columns' marks can still be panned into view
    const bx = this.ox - 0.5 * S, bw = (F.cols + 1) * S, by = this.oy - 0.5 * S, bh = (F.rows + 1) * S;
    const fit = (t: number, b: number, len: number, view: number): number => {
      if (z * len <= view) return (view - z * len) / 2 - z * b;
      return Math.min(-z * b, Math.max(view - z * (b + len), t));
    };
    this.camX = fit(this.camX, bx, bw, this.W);
    this.camY = fit(this.camY, by, bh, this.H);
  }

  /** Client (CSS) pixels to the canvas's device pixels. */
  private devOf(clientX: number, clientY: number, out: number[]): void {
    const r = this.canvas.getBoundingClientRect();
    out[0] = (clientX - r.left) * (this.W / Math.max(1, r.width));
    out[1] = (clientY - r.top) * (this.H / Math.max(1, r.height));
  }
  private dv = [0, 0];

  /** Zoom to z keeping the board point under device pixel (ax, ay) where it is. */
  private zoomDev(ax: number, ay: number, z: number): void {
    const bx = (ax - this.camX) / this.zoom, by = (ay - this.camY) / this.zoom;
    this.zoom = Math.max(1, Math.min(View.MAX_ZOOM, z));
    this.camX = ax - bx * this.zoom; this.camY = ay - by * this.zoom;
    this.clampCam();
  }

  /** Zoom to z about a client point; animated (about 0.22 s) or at once. */
  zoomAt(clientX: number, clientY: number, z: number, animate = false): void {
    this.devOf(clientX, clientY, this.dv);
    this.dv[1] += this.liftNow * this.dpr;
    if (animate) { this.anim = { z0: this.zoom, z1: Math.max(1, Math.min(View.MAX_ZOOM, z)), ax: this.dv[0], ay: this.dv[1], t: 0, dur: 0.22 }; return; }
    this.anim = null;
    this.zoomDev(this.dv[0], this.dv[1], z);
  }
  /** Multiply the zoom by f about a client point (pinch, wheel). */
  zoomBy(f: number, clientX: number, clientY: number): void { this.zoomAt(clientX, clientY, this.zoom * f); }
  /** Move the picture by (dx, dy) client pixels (a drag pans the picture with the finger). */
  panBy(dx: number, dy: number): void {
    if (this.zoom <= 1) return;
    const r = this.canvas.getBoundingClientRect();
    this.camX += dx * (this.W / Math.max(1, r.width)); this.camY += dy * (this.H / Math.max(1, r.height));
    this.clampCam();
  }
  /** Back to the whole board. */
  resetZoom(animate = false): void {
    if (animate && this.zoom > 1) { this.anim = { z0: this.zoom, z1: 1, ax: this.W / 2, ay: this.H / 2, t: 0, dur: 0.22 }; return; }
    this.anim = null; this.zoom = 1; this.clampCam();
  }
  private stepAnim(dt: number): void {
    const a = this.anim;
    if (!a) return;
    a.t = Math.min(a.dur, a.t + dt);
    const q = a.t / a.dur, e = 1 - (1 - q) * (1 - q);
    this.zoomDev(a.ax, a.ay, a.z0 + (a.z1 - a.z0) * e);
    if (a.t >= a.dur) this.anim = null;
  }

  quality(level: 'high' | 'low'): void { this.low = level === 'low'; this.parts.cap = this.low ? 0.25 : 1; this.nums.max = this.low ? 10 : 18; }

  /* ------------------------------------------------------------------ input */

  private toBoard(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    const px = (clientX - r.left) * (this.W / Math.max(1, r.width));
    const py = (clientY - r.top) * (this.H / Math.max(1, r.height));
    // the camera's inverse (the lift too): device pixels to base pixels to tiles
    const bx = (px - this.camX) / this.zoom, by = (py + this.liftNow * this.dpr - this.camY) / this.zoom;
    return [(bx - this.ox) / this.S, (by - this.oy) / this.S];
  }

  /** A point on the screen in board coordinates (tiles; may lie outside the board). */
  pointAt(clientX: number, clientY: number): { x: number; y: number } {
    const [x, y] = this.toBoard(clientX, clientY);
    return { x, y };
  }

  tileAt(clientX: number, clientY: number): { c: number; r: number } | null {
    const [x, y] = this.toBoard(clientX, clientY);
    const c = Math.floor(x), r = Math.floor(y);
    if (c < 0 || r < 0 || c >= this.fight.cols || r >= this.fight.rows) return null;
    return { c, r };
  }

  towerAt(clientX: number, clientY: number): number | null {
    const [x, y] = this.toBoard(clientX, clientY);
    let best: number | null = null, bd = 0.72 * 0.72;
    for (const t of this.fight.towers) {
      // the sprite stands up from its tile: test against a point a little above the tile centre too
      const d0 = (t.x - x) ** 2 + (t.y - y) ** 2;
      const d1 = (t.x - x) ** 2 + (t.y - 0.35 - y) ** 2;
      const d = Math.min(d0, d1);
      if (d < bd) { bd = d; best = t.id; }
    }
    return best;
  }

  select(id: number | null): void { this.selected = id; }

  enemyAt(clientX: number, clientY: number): number | null {
    const [x, y] = this.toBoard(clientX, clientY);
    let best: number | null = null, bd = 0.6 * 0.6;
    for (const e of this.fight.enemies) {
      if (!e.alive) continue;
      // the body stands up from its feet: test a point half its height up as well
      const h = this.hitH(e);
      const d = Math.min((e.x - x) ** 2 + (e.y - y) ** 2, (e.x - x) ** 2 + (e.y - h - y) ** 2);
      if (d < bd) { bd = d; best = e.id; }
    }
    return best;
  }
  ghost(g: GhostSpec | null): void { this.ghostSpec = g; }

  /* ------------------------------------------------------------------ marks, lift, screen positions (TOWER_UI 2.1, 3) */

  private markSrc: MarksSource | null = null;
  private readonly markArt = new MarkArt();
  /** The marks' source (CARD's towerNeeds); null: the gold tab from pointsFree only. */
  marks(src: MarksSource | null): void {
    this.markSrc = src;
    for (const v of this.tvs.values()) { v.nd = null; v.ndB = null; }
  }

  /** The lift: the tower kept in view, the sheet's top edge (client y), the most (CSS px); the lift now (CSS px). */
  private liftTower: number | null = null;
  private liftTop = 0;
  private liftMax = 0;
  liftNow = 0;
  liftFor(tower: number | null, coverTop = 0, maxPx = 280): void {
    this.liftTower = tower; this.liftTop = coverTop; this.liftMax = maxPx;
  }
  lifted(): number { return this.liftNow; }
  private stepLift(dt: number): void {
    let want = 0;
    const t = this.liftTower !== null ? this.fight.tower(this.liftTower) : null;
    if (t) {
      const r = this.canvas.getBoundingClientRect();
      const k = r.height / Math.max(1, this.H);
      const y = r.top + ((this.oy + t.y * this.S) * this.zoom + this.camY) * k;
      want = Math.min(liftNeed(y, this.liftTop, this.liftMax), Math.max(0, r.height - 40));
    }
    const d = want - this.liftNow;
    if (Math.abs(d) < 0.3 || reducedMotion()) this.liftNow = want;
    else this.liftNow += d * (1 - Math.exp(-dt / 0.06)); // about 220 ms to settle
  }

  /** Board position (tiles) to client CSS px: the inverse of pointAt (zoom, pan, lift). */
  clientOf(x: number, y: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const kx = r.width / Math.max(1, this.W), ky = r.height / Math.max(1, this.H);
    const dx = (this.ox + x * this.S) * this.zoom + this.camX, dy = (this.oy + y * this.S) * this.zoom + this.camY - this.liftNow * this.dpr;
    return { x: r.left + dx * kx, y: r.top + dy * ky };
  }
  /** CSS px per tile now (zoom included). */
  tilePx(): number {
    const w = this.canvas.getBoundingClientRect().width;
    return (this.S * this.zoom * w) / Math.max(1, this.W);
  }
  /** Lane tiles inside a ring of `range` tiles round pad (c, r), rounded. */
  reach(c: number, r: number, range: number): number { return laneTilesIn(this.fight.lane, c + 0.5, r + 0.5, range); }
  private lanePath: Path2D | null = null;
  private marksOn = false;
  /** Light every free build pad without a ghost (choosing a weapon, moving a tower). */
  buildMarks(on: boolean): void { this.marksOn = on; }

  /** The canvases made while this view worked (./atlas.ts): emptied when it goes. */
  readonly owned: Owned = newOwned();
  /** Megabytes of pictures given back when the view went (the read-out). */
  freedMB = 0;
  /** Megabytes of pictures this view holds now (its canvases still alive, 4 bytes a pixel; the read-out). */
  heldMB(): number { return Math.round(ownedPixels(this.owned) * 4 / 1e6); }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.reader?.close(); this.reader = null;
    this.tvs.clear(); this.trails.clear(); this.hpLag.clear(); this.units.clear();
    this.boardLayer = null;
    this.towerArt.reset();
    // its pictures' memory goes now, not when the browser gets round to collecting them (the loaded art stays: the
    // next view draws from it at once)
    this.freedMB = Math.round(releaseOwned(this.owned) * 4 / 1e6);
    this.unlisten();
  }
  private unlisten: () => void = () => {};

  info(): ViewInfo {
    return {
      boss: this.bossLoaded, bossMB: this.bossLoaded ? Math.round(artOf(this.bossLoaded).bytes / 1e5) / 10 : 0,
      zones: this.fight.elementZones?.length ?? 0, elementFx: this.el.effects, elementThin: this.el.thin, effects: this.el.quality,
      fields: this.fight.fields.length, links: this.fight.links.length,
      fxByType: Array.from(this.fx.counts.slice(0, 20)),
      enemies: this.fight.enemies.length, towers: this.fight.towers.length, projectiles: this.fight.projectiles.length,
      fx: this.fx.count, particles: this.parts.n, numbers: this.nums.count, S: this.S, dpr: this.dpr, world: WORLD.id,
    };
  }

  /* ------------------------------------------------------------------ helpers used by the event router */

  tv(t: TowerView): TV {
    let v = this.tvs.get(t.id);
    if (!v) {
      v = this.tvPool.pop() ?? new TV();
      v.id = t.id; v.ang = t.angle; v.hold = -9; v.ltg = -1; v.tg = t.target; v.tgT = -9; v.aimP = -1; v.withShot = -1; v.under = -1; v.lz = 0.22; v.turned = false; v.levelT = -9; v.look = null; v.lift = 0; v.barrel = 0; v.lookS = 0; v.grow = 1; v.ks = null;
      v.nd = null; v.ndB = null; v.ndS = null; v.ndL = -1; v.ndP = -1; v.ndT = -9;
      v.mLv = -1; v.mLvT = -9; v.mGold = -1; v.mGoldT = -9; v.mEl = -1; v.mElT = -9; v.mGem = -1; v.mGemT = -9;
      this.tvs.set(t.id, v);
    }
    return v;
  }

  /** Height (tiles) at which effects strike an enemy. */
  hitH(e: EnemyView | null | undefined): number {
    if (!e) return 0.2;
    return this.unitOf(e).h;
  }

  rangeOf(t: TowerView): number { return (t.sheet.stats.range ?? 12) / RANGE_UNITS_PER_TILE; }

  /** Muzzle of a tower's current barrel in tiles (x, y on the ground, z height) into out. */
  muzzle(t: TowerView, out: { x: number; y: number; z: number }): void {
    const v = this.tvs.get(t.id);
    if (!v) { out.x = t.x; out.y = t.y; out.z = 0.3; return; }
    out.x = t.x + v.mx; out.y = t.y + v.my; out.z = v.mz;
  }

  /* ------------------------------------------------------------------ the barrels (./aim.ts) */

  /** QA (?barrels=16, or raw().oldBarrels): the barrels as before the fix, for comparison. */
  oldBarrels = oldBarrelsAsked();
  /** Angle between each drawn barrel and its shot's line: at a shot's first sight, and links every frame. */
  readonly aimStats = new AimStats();
  readonly heldStats = new AimStats();
  /** Shots at a point under or behind the muzzles (less than AHEAD ahead of them): no barrel can point along them. */
  readonly nearStats = new AimStats();
  /** Side shots that leave at an angle by design (a Sweeping Laser's fan, Multi-Rail's side rails, a Storm's fan). */
  readonly sideStats = new AimStats();
  /** The main shots fired within SWITCHED seconds of the tower's change of target, apart as well. */
  readonly switchStats = new AimStats();
  /** Earlier ticks' shots in the same frame at another aim than the newest one (at a high game speed). */
  readonly multiStats = new AimStats();
  private statsFor(look: string, near: boolean, multi = false): AimStats { return near ? this.nearStats : SIDE_LOOKS.has(look) ? this.sideStats : multi ? this.multiStats : this.aimStats; }
  /** One shot's line (screen px) against its drawn barrel; `switched`: fired right after a change of target. */
  private measure(look: string, near: boolean, switched: boolean, barrel: number, x0: number, y0: number, x1: number, y1: number, multi = false): void {
    const st = this.statsFor(look, near, multi);
    st.add(barrel, x0, y0, x1, y1, look);
    if (switched && st === this.aimStats) this.switchStats.add(barrel, x0, y0, x1, y1, look);
  }
  /** Where each projectile left (by id). */
  private launches = new Map<number, Launch>();
  private launchPool: Launch[] = [];
  /** This frame: the instant line each tower fired (its end), the projectiles seen for the first time by tower, the
   *  standing line from each tower's muzzle (its end). */
  private lineAim = new Map<number, AimPt>();
  private lineAimPool: AimPt[] = [];
  private fresh = new Map<number, ProjectileView[]>();
  private freshPool: ProjectileView[][] = [];
  private freshLoose: ProjectileView[] = [];
  private linkAim = new Map<number, AimPt>();
  private linkSeen = new Map<number, number>();
  private qa = { x: 0, y: 0, z: 0 };

  /** The most a shot or line was laid across onto its barrel's line since the last report (tiles). */
  laid = 0;

  /** The drawn barrel's direction on the screen. */
  barrelAng(v: TV): number { return this.oldBarrels ? (v.f / 16) * TAU : v.ang; }

  /** Before the towers: this tick's instant lines from towers, new projectiles, standing lines from towers. */
  private scanShots(evs: readonly FightEvent[]): void {
    const F = this.fight, frame = this.frame;
    for (const o of this.lineAim.values()) this.lineAimPool.push(o);
    this.lineAim.clear();
    for (const a of this.fresh.values()) { a.length = 0; this.freshPool.push(a); }
    this.fresh.clear();
    this.freshLoose.length = 0;
    for (const o of this.linkAim.values()) this.lineAimPool.push(o);
    this.linkAim.clear();
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      if (ev.type !== 'fire' || ev.name === 'railgun.side' || !towerLine(this, ev, this.qa)) continue;
      const o = this.lineAimPool.pop() ?? { x: 0, y: 0, z: 0, ev: null, link: -1 };
      o.x = this.qa.x; o.y = this.qa.y; o.z = this.qa.z; o.ev = ev; o.link = -1;
      const prev = this.lineAim.get(ev.tower);
      if (prev) this.lineAimPool.push(prev);
      this.lineAim.set(ev.tower, o);
    }
    for (const p of F.projectiles) {
      const r = this.launches.get(p.id);
      if (r) { r.seen = frame; continue; }
      if (p.tower < 0) { this.freshLoose.push(p); continue; }
      let a = this.fresh.get(p.tower);
      if (!a) { a = this.freshPool.pop() ?? []; this.fresh.set(p.tower, a); }
      a.push(p);
    }
    for (const [id, r] of this.launches) if (r.seen !== frame) { this.launches.delete(id); this.launchPool.push(r); }
    for (const l of F.links) {
      if (l.tower < 0 || l.a >= 0) continue;
      const t = F.tower(l.tower);
      if (!t || Math.abs(t.x - l.x0) >= 0.6 || Math.abs(t.y - l.y0) >= 0.6) continue;
      const prev = this.linkAim.get(t.id);
      if (prev && l.look === 'beam.sweepingLaser') continue; // a Sweeping Laser's side beam: the main one leads
      this.end(l.b, l.x1, l.y1, -1, this.qa);
      const o = prev ?? this.lineAimPool.pop() ?? { x: 0, y: 0, z: 0, ev: null, link: -1 };
      o.x = this.qa.x; o.y = this.qa.y; o.z = this.qa.z; o.ev = null; o.link = l.id;
      this.linkAim.set(t.id, o);
    }
  }

  /** The head: on a shot exactly along it (and held there while it leaves), on a standing line exactly at its end,
   *  else following its target quickly (the shot's lead kept). Always the nearest facing turned onto the angle. */
  private aimHead(t: TowerView, v: TV, L: TowerLook, dt: number): void {
    const S = this.S, now = this.now, prev = v.ang, pf = v.f;
    // a change of aim under STICK on the same facing: the head stays (its picture is kept, and the shot is laid onto
    // its line, a few hundredths of a tile across at most)
    const aim = (x: number, y: number, z: number): boolean => {
      if (!aimAt(v, L, S, t.x, t.y, x, y, z)) { v.under = this.frame; return false; }
      if (v.f === pf && Math.abs(wrapAngle(v.ang - prev)) < STICK) setHead(v, L, S, prev, true, pf);
      return true;
    };
    const la = this.lineAim.get(t.id);
    const fr = this.fresh.get(t.id);
    let p: ProjectileView | null = null;
    if (fr) {
      // what it launched from the tower itself: its newest shot (at a high game speed a frame can hold two ticks'
      // shots), else the middle of a fan
      for (let k = fr.length - 1; k >= 0 && !p; k--) {
        const q = fr[k];
        if (!SIDE_LOOKS.has(q.look) && Math.abs(q.x0 - t.x) < 0.05 && Math.abs(q.y0 - t.y) < 0.05) p = q;
      }
      for (let k = 0; k < fr.length && !p; k++) {
        const q = fr[(k + (fr.length >> 1)) % fr.length];
        if (Math.abs(q.x0 - t.x) < 0.05 && Math.abs(q.y0 - t.y) < 0.05) p = q;
      }
    }
    if (p) {
      v.hold = now + 0.1;
      v.aimP = p.id; v.aimNear = false; v.ltg = -1; v.lz = SHOT_Z;
      if (isStraight(p)) {
        aimPoint(p, this.qa);
        v.aimNear = !aim(this.qa.x, this.qa.y, SHOT_Z);
        const e = t.target >= 0 ? this.enemyById.get(t.target) : undefined;
        if (e && !v.aimNear) { v.lx = this.qa.x - e.x; v.ly = this.qa.y - e.y; v.ltg = t.target; }
      }
      // lobbed and steered shots, and a shot at a point under the barrel: along the way it flies
      if (!isStraight(p) || v.aimNear) setHead(v, L, S, heading(p), true);
      // a line fired with it (the Sniper's crack) is laid along this barrel by lineShot
      if (la) { v.hold = now + 0.25; v.withShot = this.frame; }
      return;
    }
    if (la) {
      if (!aim(la.x, la.y, la.z)) setHead(v, L, S, Math.atan2(la.y - t.y, la.x - t.x), true);
      v.hold = now + 0.25; v.lz = la.z; v.ltg = -1; v.aimedBy = this.frame;
      return;
    }
    const lk = this.linkAim.get(t.id);
    if (lk) {
      if (!aim(lk.x, lk.y, lk.z)) setHead(v, L, S, Math.atan2(lk.y - t.y, lk.x - t.x), true);
      v.ltg = -1; v.lz = lk.z; v.aimedBy = this.frame;
      return;
    }
    if (now < v.hold) { setHead(v, L, S, prev, true, pf); return; }
    // between shots: quickly onto where the next shot will go
    const e = t.target >= 0 ? this.enemyById.get(t.target) : undefined;
    let goal = t.angle;
    if (e && e.alive) {
      const lead = v.ltg === t.target;
      if (aimAt(v, L, S, t.x, t.y, e.x + (lead ? v.lx : 0), e.y + (lead ? v.ly : 0), v.lz)) goal = v.ang;
    }
    const d = wrapAngle(goal - prev);
    if (Math.abs(d) < EASE_STEP) setHead(v, L, S, prev, true, pf);
    else setHead(v, L, S, Math.abs(d) < 1e-3 ? goal : prev + d * Math.min(1, dt * 22), true);
  }

  /** After the towers: where each new projectile left (its barrel, alternating as the shots count) and its line. */
  private launchShots(): void {
    const S = this.S, frame = this.frame;
    for (const [tid, list] of this.fresh) {
      const t = this.fight.tower(tid), v = t ? this.tvs.get(tid) : undefined;
      for (let i = 0; i < list.length; i++) this.launch(list[i], t, v, list.length - 1 - i, S, frame);
    }
    for (const p of this.freshLoose) this.launch(p, null, undefined, 0, S, frame);
  }

  private launch(p: ProjectileView, t: TowerView | null | undefined, v: TV | undefined, later: number, S: number, frame: number): void {
    const r = this.launchPool.pop() ?? new Launch();
    r.seen = frame; r.measured = false; r.sw = !!v && this.now - v.tgT < SWITCHED;
    r.tx = p.tx; r.ty = p.ty;
    // (the view's first frame finds shots already in flight: drawn as the fight has them)
    r.tower = frame > 1 && !!t && !!v && v.nb > 0 && Math.abs(p.x0 - t.x) < 0.05 && Math.abs(p.y0 - t.y) < 0.05;
    if (r.tower) {
      const b = this.oldBarrels ? v!.barrel : (((t!.shots - later) % v!.nb) + v!.nb) % v!.nb;
      r.barrel = b;
      r.bx = v!.mxs[b] / S; r.by = v!.gys[b] / S; r.bz = (v!.gys[b] - v!.mys[b]) / S;
      r.cx = v!.cx; r.cy = v!.cy; r.cz = v!.cz;
      r.ang = this.barrelAng(v!);
    } else { r.bx = r.by = r.cx = r.cy = 0; r.bz = r.cz = SHOT_Z; r.ang = p.angle; }
    r.par = false; r.multi = false; r.f0 = Math.hypot(p.x - p.x0, p.y - p.y0);
    if (isStraight(p) && r.tower && (p.id === v!.aimP ? v!.aimNear : ahead(v!, p.x0, p.y0, p.tx, p.ty, SHOT_Z) < AHEAD)) {
      // its aim point under the barrel: parallel to the fight's path, from the muzzle (the head on that direction)
      r.par = true; r.za = r.bz; r.D = 1;
      const a = heading(p);
      r.multi = !this.oldBarrels && p.id !== v!.aimP && Math.abs(wrapAngle(a - r.ang)) > STICK;
      r.ux = Math.cos(a); r.uy = Math.sin(a); r.uz = 0; r.sx = r.ux; r.sy = r.uy;
    } else if (isStraight(p)) {
      r.za = SHOT_Z;
      aimPoint(p, this.qa);
      r.D = Math.max(0.3, Math.hypot(this.qa.x - p.x0, this.qa.y - p.y0));
      // the fight's line (from the tower's centre) and the drawn one (from the muzzles' centre to the aim point)
      r.ex = this.qa.x - p.x0; r.ey = this.qa.y - p.y0;
      r.ux = this.qa.x - (p.x0 + r.cx); r.uy = this.qa.y - (p.y0 + r.cy); r.uz = r.za - r.cz;
      if (r.tower && !this.oldBarrels) {
        // laid onto the drawn barrel's line when a little off it (the head holds still for small changes of aim, and
        // a second shot in one frame leaves along the first one's barrel): the drawn end moves across by `off`
        const ca = Math.cos(r.ang), sa = Math.sin(r.ang);
        const off = r.ux * -sa + (r.uy - r.uz) * ca;
        if (Math.abs(off) < LAY) { r.ux += sa * off; r.uy -= ca * off; if (Math.abs(off) > this.laid) this.laid = Math.abs(off); }
        // an earlier tick's shot in this frame at another aim (the head can show only one): measured apart
        else r.multi = p.id !== v!.aimP;
      }
      const sx = r.ux, sy = r.uy - r.uz, sl = Math.hypot(sx, sy);
      if (sl > 1e-6) { r.sx = sx / sl; r.sy = sy / sl; } else { r.sx = Math.cos(p.angle); r.sy = Math.sin(p.angle); }
    } else {
      r.za = r.cz; r.D = 1;
      const a = heading(p);
      r.ux = Math.cos(a); r.uy = Math.sin(a); r.uz = 0; r.sx = r.ux; r.sy = r.uy;
    }
    this.launches.set(p.id, r);
  }

  /** A tower's own instant line (events.ts fire): parallel to the barrel it leaves (its end moved by that barrel's
   *  offset from the muzzles' centre, which the head aimed through the end), and measured. */
  lineShot(t: TowerView, it: { x: number; y: number; z: number; x1: number; y1: number; z1: number }, look: string, ev?: FightEvent): void {
    const v = this.tvs.get(t.id);
    if (!v || !v.look) return;
    const near = v.under === this.frame || ahead(v, t.x, t.y, it.x1, it.y1, it.z1) < AHEAD;
    let multi = false;
    if (!this.oldBarrels && !near) {
      // onto the barrel's line from this muzzle: its end's screen point moved across to that line (by the barrel's
      // offset from the muzzles' centre, which the head aimed through the end, or by a projectile's lead when the
      // head was aimed along a projectile fired with it); a line far off the barrel (a side rail) stays as fired
      const ca = Math.cos(v.ang), sa = Math.sin(v.ang);
      const ex = it.x1 - it.x, ey = (it.y1 - it.z1) - (it.y - it.z);
      const off = ex * -sa + ey * ca;
      // (a line fired with a projectile, the Sniper's crack, goes along that projectile's barrel to its lead point:
      // not counted in `laid`)
      // the line the head was aimed through (the offset is its barrel's from the muzzles' centre), or one fired with
      // the projectile the head was aimed along (its lead), always; another only when a little off
      const aimed = !!ev && v.aimedBy === this.frame && this.lineAim.get(t.id)?.ev === ev && v.under !== this.frame;
      const withShot = v.withShot === this.frame && look !== 'railgun.side';
      if (Math.abs(off) < LAY || aimed || withShot) { it.x1 += sa * off; it.y1 -= ca * off; if (!withShot && !aimed && Math.abs(off) > this.laid) this.laid = Math.abs(off); }
      // an earlier tick's line in the frame of a newer one at another aim (the head can show only one)
      else multi = !!ev;
    }
    const S = this.S;
    this.measure(look || t.weapon, near, this.now - v.tgT < SWITCHED, this.barrelAng(v), it.x * S, (it.y - it.z) * S, it.x1 * S, (it.y1 - it.z1) * S, multi);
  }

  /** QA: worst and mean angle (degrees) between a drawn barrel and its shot's line since the last call: every shot at
   *  its first sight (projectiles, instant lines, standing lines), and standing lines every frame apart (held). */
  aimReport(): AimReport & { laid: number; held: AimReport; switched: AimReport; near: AimReport; side: AimReport; multi: AimReport; old: boolean } {
    const laid = Math.round(this.laid * 1000) / 1000;
    this.laid = 0;
    return { laid, ...this.aimStats.take(), held: this.heldStats.take(), switched: this.switchStats.take(), near: this.nearStats.take(), side: this.sideStats.take(), multi: this.multiStats.take(), old: this.oldBarrels };
  }

  /** A tower's shadow turned about its ground anchor. A turned picture is a filtered draw (in software rendering
   *  several times a plain one): the soft shadow is turned in steps of SHADOW_STEP into the tower's own small
   *  canvas, made again only when its step or picture changes, and blitted from there. */
  private shadowTurned(g: CanvasRenderingContext2D, p: PF, gx: number, gy: number, v: TV): void {
    const q = v.turned ? Math.round(v.turn / SHADOW_STEP) : 0;
    if (q === 0) { blit(g, p, gx, gy); return; }
    if (!v.shC || v.shP !== p || v.shQ !== q) {
      const d = q * SHADOW_STEP, c = Math.cos(d), s = Math.sin(d);
      const m0 = c, m1 = SIN_E * s, m2 = -s / SIN_E, m3 = c;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let k = 0; k < 4; k++) {
        const px = (k & 1 ? p.w : 0) - p.ax, py = (k & 2 ? p.h : 0) - p.ay;
        const X = m0 * px + m2 * py, Y = m1 * px + m3 * py;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
      const ax = Math.ceil(-x0) + 1, ay = Math.ceil(-y0) + 1, w = ax + Math.ceil(x1) + 1, h = ay + Math.ceil(y1) + 1;
      if (!v.shC || v.shC.width < w || v.shC.height < h) v.shC = makeCanvas(Math.max(w, v.shC?.width ?? 0), Math.max(h, v.shC?.height ?? 0));
      const cg = v.shC.getContext('2d')!;
      cg.setTransform(1, 0, 0, 1, 0, 0);
      cg.clearRect(0, 0, v.shC.width, v.shC.height);
      cg.setTransform(m0, m1, m2, m3, ax, ay);
      cg.drawImage(p.c, p.x, p.y, p.w, p.h, -p.ax, -p.ay, p.w, p.h);
      cg.setTransform(1, 0, 0, 1, 0, 0);
      v.shP = p; v.shQ = q; v.shAx = ax; v.shAy = ay; v.shW = w; v.shH = h;
    }
    g.drawImage(v.shC, 0, 0, v.shW, v.shH, Math.round(gx) - v.shAx, Math.round(gy) - v.shAy, v.shW, v.shH);
  }

  /** A tower's head and its hardware through its turn about the pivot (hp above the anchor). While it turns, drawn
   *  turned onto the board; once it holds still for a frame, turned into the tower's own small canvas and blitted
   *  from there while the turn and pictures stay (most frames: a head holds still between shots and while waiting).
   *  A turned picture is a filtered draw, in software rendering several times a plain one. */
  private headTurned(g: CanvasRenderingContext2D, p: PF, w: PF | null, gx: number, gy: number, v: TV): void {
    if (!v.turned) { blit(g, p, gx, gy); if (w) blit(g, w, gx, gy); return; }
    if (!v.hdC || v.hdP !== p || v.hdW !== w || v.hdT !== v.turn || v.hdH !== v.hp) {
      // turning now (not as last frame): drawn turned straight onto the board; kept once it holds still a frame
      const still = v.hlP === p && v.hlW === w && v.hlT === v.turn && v.hlH === v.hp;
      v.hlP = p; v.hlW = w; v.hlT = v.turn; v.hlH = v.hp;
      if (!still) {
        const X = Math.round(gx), Y = Math.round(gy), cy = Y - v.hp;
        g.transform(v.m0, v.m1, v.m2, v.m3, X - v.m0 * X - v.m2 * cy, cy - v.m1 * X - v.m3 * cy);
        g.drawImage(p.c, p.x, p.y, p.w, p.h, X - p.ax, Y - p.ay, p.w, p.h);
        if (w) g.drawImage(w.c, w.x, w.y, w.w, w.h, X - w.ax, Y - w.ay, w.w, w.h);
        const z = this.zoom;
        g.setTransform(z, 0, 0, z, this.camX + this.shx, this.camY + this.shy);
        return;
      }
      const m0 = v.m0, m1 = v.m1, m2 = v.m2, m3 = v.m3, hp = v.hp;
      // about the pivot (0, -hp): x' = m x + (c - m c)
      const tx = m2 * hp, ty = -hp + m3 * hp;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 8; i++) {
        const q = i < 4 ? p : w ?? p;
        const px = (i & 1 ? q.w : 0) - q.ax, py = (i & 2 ? q.h : 0) - q.ay;
        const X = m0 * px + m2 * py + tx, Y = m1 * px + m3 * py + ty;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
      const ax = Math.ceil(-x0) + 1, ay = Math.ceil(-y0) + 1, cw = ax + Math.ceil(x1) + 1, ch = ay + Math.ceil(y1) + 1;
      if (!v.hdC || v.hdC.width < cw || v.hdC.height < ch) v.hdC = makeCanvas(Math.max(cw, v.hdC?.width ?? 0), Math.max(ch, v.hdC?.height ?? 0));
      const cg = v.hdC.getContext('2d')!;
      cg.setTransform(1, 0, 0, 1, 0, 0);
      cg.clearRect(0, 0, v.hdC.width, v.hdC.height);
      cg.setTransform(m0, m1, m2, m3, ax + tx, ay + ty);
      cg.drawImage(p.c, p.x, p.y, p.w, p.h, -p.ax, -p.ay, p.w, p.h);
      if (w) cg.drawImage(w.c, w.x, w.y, w.w, w.h, -w.ax, -w.ay, w.w, w.h);
      cg.setTransform(1, 0, 0, 1, 0, 0);
      v.hdP = p; v.hdW = w; v.hdT = v.turn; v.hdH = hp; v.hdAx = ax; v.hdAy = ay; v.hdWd = cw; v.hdHt = ch;
    }
    g.drawImage(v.hdC, 0, 0, v.hdWd, v.hdHt, Math.round(gx) - v.hdAx, Math.round(gy) - v.hdAy, v.hdWd, v.hdHt);
  }

  /** How much larger than the art's own scale units are drawn, so an ordinary enemy reads at a glance even at a
   *  28 CSS px tile (the sources are 234 px per tile: still drawn downward up to tile sizes of about 146 px). Ids not
   *  listed: 1.6 (bosses 1.7). */
  static readonly UNIT_SCALE: Record<string, number> = {
    mite: 1.6, runner: 1.6, swarmling: 1.6, brute: 1.55, shield: 1.6, splitter: 1.5, healer: 1.6, champion: 1.9, boss: 1.7,
    grunt: 1.6, swarm: 1.6, bulwark: 1.55, sentinel: 1.6, medic: 1.6,
  };

  /** The art id of an enemy: its archetype, offspring or boss id; its old kind name while the fight gives none. */
  artId(e: EnemyView): string { return e.arch ?? KIND_TO_ENEMY[e.kind] ?? e.kind; }
  /** Its tier index (0 normal .. 3 champion). The old 'champion' kind is a Bulwark of the Champion tier (the old Walker
   *  art, units.champion, is no longer drawn). */
  private tierIx(e: EnemyView): number { return e.arch ? tierOf(e) : e.kind === 'champion' ? 3 : tierOf(e); }

  /** How much larger an enemy is drawn than its art's own scale (for rings and marks sized by the body). */
  unitGrow(e: EnemyView): number { const u = this.unitOf(e); return (u.k * u.u.ppt) / this.S; }
  /** A named point of an enemy's current sprite ('hold', 'halo', 'cradle0' ...) as an offset in tiles from its feet,
   *  null when its art has none. */
  point(e: EnemyView, name: string): [number, number] | null {
    const u = this.unitOf(e), pts = u.u.points;
    if (!pts) return null;
    const f = facing(e.hx, e.hy, u.u.facings), p = pts[f * u.u.frames]?.[name];
    return p ? [(p[0] * u.k) / this.S, (p[1] * u.k) / this.S] : null;
  }

  /** True while the enemy's own art is missing and a stand-in is drawn (the layer then draws its phase looks). */
  artStand(e: EnemyView): boolean { return this.unitOf(e).art.stand; }

  unitOf(e: EnemyView): UnitGfx { return this.unitGfx(this.artId(e), this.tierIx(e)); }

  private unitGfx(id: string, tier: number): UnitGfx {
    let list = this.units.get(id);
    if (!list) { list = [null, null, null, null]; this.units.set(id, list); }
    let u = list[tier];
    if (!u) {
      const art = artOf(id), w = art.u;
      let top = 0;
      for (const t of w.tops) top += t;
      top /= Math.max(1, w.tops.length);
      const ts = TIER_SCALE[tier];
      // never drawn larger than the source (a tier's extra size may go over it: that softness is accepted)
      const k = this.S / w.ppt, ke = Math.min(ts, k * (View.UNIT_SCALE[id] ?? (art.boss ? 1.7 : 1.6)) * art.scale * ts);
      u = { u: w, art, spr: null, sh: null, h: Math.max(0.12, (top / w.ppt) * 0.5 * (ke / k)), k: ke, tier, ovs: null, ovIx: null, egg: null };
      list[tier] = u;
    }
    if (!u.spr) {
      const img = this.images.get(u.u.image), simg = this.images.get(u.u.shadowImage);
      if (img && simg) {
        const o = Math.max(1.2, this.S * 0.016), dark = 'rgba(3,5,9,0.92)', light = '#EAF2FF', gold = '#FFD45A';
        // tiers by outline: enhanced a thin light line, elite two light lines, champion two gold lines
        const rings = tier === 1 ? [{ w: o + 1.6, color: light }, { w: o, color: dark }]
          : tier === 2 ? [{ w: o + 3.6, color: light }, { w: o + 2.4, color: dark }, { w: o + 1.4, color: light }, { w: o, color: dark }]
          : tier === 3 ? [{ w: o + 4, color: gold }, { w: o + 2.6, color: dark }, { w: o + 1.5, color: gold }, { w: o, color: dark }]
          : [{ w: o, color: dark }];
        const ov = u.u.overlays;
        // a boss with overlays: every piece keeps its outline apart (drawn for the whole stack first, then the colour)
        u.spr = new Sheet(img, u.u.sprites, u.k, { white: true, rings, split: !!ov, tint: u.art.tint ? { color: u.art.tint, a: u.art.tintA } : undefined });
        u.sh = new Sheet(simg, u.u.shadows, u.k * u.u.shadowScale);
        if (ov && !u.art.stand) {
          u.ovs = ov.map((o) => new Sheet(img, o.frames, u!.k, { rings, split: true }));
          u.ovIx = {}; ov.forEach((o, i) => { u!.ovIx![o.id] = i; });
        }
      }
    }
    if (u.u.points && !u.egg && id === 'broodmother') {
      const eg = overlayArt('brood-egg'), im = eg ? this.images.get(eg.image) : null;
      if (eg && im) u.egg = new Sheet(im, eg.sprites, u.k, { outline: { w: Math.max(1, this.S * 0.01), color: 'rgba(3,5,9,0.85)' } });
    }
    return u;
  }

  /** One boss atlas decoded at a time (about 35 MB each): the boss of the wave being previewed or on the board is
   *  loaded; any other boss's sheets and images are released (checked twice a second). */
  private bossCheck(): void {
    const F = this.fight;
    let want: string | null = null;
    for (const e of F.enemies) if (e.alive && e.arch && BOSS_SET.has(e.arch)) { want = e.arch; break; }
    if (!want) { const p = F.nextWave?.(); want = p?.boss ?? null; }
    const wantImg = want ? artOf(want).u.image : null;
    for (const [id, list] of this.units) {
      const art = artOf(id);
      if (!art.boss || art.u.image === wantImg) continue;
      if (list.some((x) => x !== null)) { this.units.delete(id); this.images.release(art.u.image); this.images.release(art.u.shadowImage); }
    }
    this.bossLoaded = want;
    if (want) { const a = artOf(want); this.images.get(a.u.image); this.images.get(a.u.shadowImage); }
  }
  /** The boss whose atlas is kept decoded now (null none), and its decoded bytes (colour and shadow atlas). */
  bossLoaded: string | null = null;

  /* ------------------------------------------------------------------ the board layer */

  private buildBoard(): void {
    this.boardDirty = false;
    const S = this.S, F = this.fight;
    const c = this.boardLayer && this.boardLayer.width === this.W && this.boardLayer.height === this.H ? this.boardLayer : makeCanvas(this.W, this.H);
    this.boardLayer = c;
    const g = c.getContext('2d')!;
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    const bg = g.createLinearGradient(0, 0, 0, this.H);
    bg.addColorStop(0, '#0B1426'); bg.addColorStop(1, '#060B16');
    g.fillStyle = bg; g.fillRect(0, 0, this.W, this.H);
    const B = WORLD.board;
    const img = this.images.get(B.image);
    const top = this.oy - 0.5 * S;
    if (img) {
      const k = S / B.ppt;
      // draw down (or, for the old stand-in board, as little up as possible) with the high-quality filter
      const reduced = k < 0.5 ? new Sheet(img, [[0, 0, B.w, B.h, 0, 0]], k).frames[0] : null;
      if (reduced) g.drawImage(reduced.c, reduced.x, reduced.y, reduced.w, reduced.h, this.ox - reduced.ax + 0, top - reduced.ay + 0, reduced.w, reduced.h);
      else g.drawImage(img, 0, 0, B.w, B.h, this.ox - B.origin[0] * k, this.oy - B.origin[1] * k, B.w * k, B.h * k);
      this.boardHasArt = true;
    } else {
      this.boardHasArt = false;
      // a drawn stand-in until the image is in: ground, grid and the lane
      g.fillStyle = '#16202C'; g.fillRect(this.ox, top, F.cols * S, (F.rows + 1) * S);
      g.strokeStyle = 'rgba(120,160,200,0.08)'; g.lineWidth = 1;
      for (let i = 0; i <= F.cols; i++) { g.beginPath(); g.moveTo(this.ox + i * S + 0.5, top); g.lineTo(this.ox + i * S + 0.5, top + (F.rows + 1) * S); g.stroke(); }
      for (let j = 0; j <= F.rows; j++) { g.beginPath(); g.moveTo(this.ox, this.oy + j * S + 0.5); g.lineTo(this.ox + F.cols * S, this.oy + j * S + 0.5); g.stroke(); }
      const L = F.lane;
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = '#2A3442'; g.lineWidth = S * 0.9;
      g.beginPath();
      for (let i = 0; i < L.px.length; i += 4) { const x = this.ox + L.px[i] * S, y = this.oy + L.py[i] * S; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      g.strokeStyle = '#3A4658'; g.lineWidth = S * 0.04; g.setLineDash([S * 0.2, S * 0.2]); g.stroke(); g.setLineDash([]);
    }
    // the board's frame: soft dark vignette around the edges
    const vg = g.createRadialGradient(this.W / 2, this.H / 2, Math.min(this.W, this.H) * 0.45, this.W / 2, this.H / 2, Math.max(this.W, this.H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,4,12,0.35)');
    g.fillStyle = vg; g.fillRect(0, 0, this.W, this.H);
    // front scenery
    if (B.front && !this.front) {
      const fimg = this.images.get(B.front.image);
      if (fimg) {
        const k = S / B.ppt;
        const sh = new Sheet(fimg, B.front.sprites.map((s) => s.frame), k);
        this.front = {
          pf: sh.frames,
          at: B.front.sprites.map((s) => [this.ox + (s.at[0] - B.origin[0]) * k, this.oy + (s.at[1] - B.origin[1]) * k]),
          y: B.front.sprites.map((s) => s.y),
        };
      }
    }
  }

  /* ------------------------------------------------------------------ the frame */

  draw(realSeconds: number): void {
    if (this.destroyed) return;
    const tStart = performance.now();
    const dt = Math.max(0, Math.min(0.1, realSeconds || 0));
    this.now += dt;
    this.frame++;
    const now = this.now;
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    if (cw > 0 && ch > 0 && (Math.round(cw * this.dpr) !== this.W || Math.round(ch * this.dpr) !== this.H)) this.resize();
    const F = this.fight, g = this.g, S = this.S, sp = this.sp!;

    // enemies by id (for events of this tick)
    this.enemyById.clear();
    let alive = 0;
    for (const e of F.enemies) { this.enemyById.set(e.id, e); if (e.alive) alive++; }
    this.crowd = alive;
    this.nums.max = this.low ? 10 : alive > 150 ? 12 : 18;
    // this tick's events, drained before the towers: a head is aimed along the shot it fires in them
    const evs = this.reader ? this.reader.drain() : F.drainEvents();
    this.scanShots(evs);
    const old = this.oldBarrels;
    // towers: facing and muzzle
    for (const t of F.towers) {
      const v = this.tv(t);
      v.seen = this.frame;
      // a tower grows with its level: 1.0 at level 1 to 1.3 from level 30 (sprites stay drawn downward)
      const grow = 1 + 0.3 * Math.min(1, Math.max(0, (t.level - 1) / 29));
      const Se = Math.round(S * Math.round(grow / 0.05) * 0.05);
      if (!v.look || !v.look.art || v.lookS !== Se) { v.look = this.towerArt.get(t.weapon, t.sheet.spec?.id ?? null, t.build.secondary, Se); v.lookS = Se; }
      v.grow = Se / S;
      v.spec = t.sheet.spec?.id ?? '';
      v.el = elIndex(t.element ?? null);
      v.pw = Math.max(0.85, Math.min(2.2, Math.pow(this.towerRel(t.id), 0.3)));
      // a keystone bought: its own celebration (the first sight of a tower only records what it has)
      const ks = (t.sheet.spec?.id ?? '') + '|' + (t.sheet.synergy?.id ?? '');
      if (v.ks !== ks) {
        if (v.ks !== null && ks !== '|') {
          const it = this.fx.add(FX_LEVEL, now, 0.55, t.x, t.y, 0, t.sheet.synergy && !v.ks.endsWith('|' + t.sheet.synergy.id) ? TINTS.gold : TINTS.rail);
          it.r = 1.4;
          v.levelT = now;
        }
        v.ks = ks;
      }
      const L = v.look;
      if (t.target !== v.tg) { v.tg = t.target; v.tgT = now; }
      if (old) {
        // as before the fix (?barrels=16): the head lags behind the fight's angle, rounded to 16 facings
        v.ang += wrapAngle(t.angle - v.ang) * Math.min(1, dt * 22);
        setHead(v, L, S, v.ang, false);
      } else this.aimHead(t, v, L, dt);
      const b = v.nb ? t.shots % v.nb : 0;
      v.barrel = b;
      if (v.nb) { v.mx = v.mxs[b] / S; v.my = v.gys[b] / S; v.mz = (v.gys[b] - v.mys[b]) / S; }
      const sel = this.selected === t.id ? 1 : 0;
      v.lift += (sel - v.lift) * Math.min(1, dt * 14);
    }
    for (const [id, v] of this.tvs) if (v.seen !== this.frame) { this.tvs.delete(id); v.look = null; this.tvPool.push(v); this.towerLog.delete(id); }
    // the looks no tower draws any more go, with their sheets (kept per size: a growing tower leaves one behind at
    // each size it outgrows)
    // (the stand-ins sooner: a whole picture set each, drawn only for the frames a look's art takes to load)
    const all = this.frame % 120 === 60;
    if (all || (this.towerArt.standIns > 0 && this.frame % 20 === 10)) {
      const used = new Set<TowerLook>();
      for (const v of this.tvs.values()) if (v.look) used.add(v.look);
      this.towerArt.prune(used, !all);
    }

    // events
    this.impacts = 0;
    this.glowGrid.fill(0);
    this.el.begin();
    this.en.begin();
    this.rich = this.richer.begin();
    if (this.frame % 30 === 1) this.bossCheck();
    this.launchShots();
    for (let i = 0; i < evs.length; i++) { route(this, evs[i]); if (this.rich) this.richer.event(evs[i]); }

    this.fx.sweep(now);
    this.nums.sweep(now);
    this.parts.update(dt);

    if (this.boardDirty || !this.boardLayer) this.buildBoard();
    if (this.boardDirty === false && !this.boardHasArt && this.images.get(WORLD.board.image)) this.boardDirty = true;

    // a heavy hit shakes the board a few whole pixels (never in low quality)
    let shx = 0, shy = 0;
    const sk = this.now - this.shakeT;
    if (sk < 0.22 && !this.low && this.shakeA > 0) {
      const a = this.shakeA * (1 - sk / 0.22);
      shx = Math.round(Math.sin(this.now * 91) * a); shy = Math.round(Math.cos(this.now * 77) * a);
    }
    if (this.anim) this.stepAnim(dt);
    this.stepLift(dt);
    const lift = Math.round(this.liftNow * this.dpr);
    if (shx || shy) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#060B16'; g.fillRect(0, 0, this.W, this.H); }
    else if (lift > 0) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#060B16'; g.fillRect(0, this.H - lift - 2, this.W, lift + 2); }
    const z = this.zoom;
    this.shx = shx; this.shy = shy - lift;
    g.setTransform(z, 0, 0, z, this.camX + shx, this.camY + shy - lift);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // every sprite is a 1:1 blit at whole pixels from a pre-reduced sheet, and glows are smooth gradients:
    // the cheap filter is exact here ('high' would rebuild mipmaps of canvas sources on every draw)
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low';
    this.pStart();
    g.drawImage(this.boardLayer!, 0, 0); this.pMark(0);
    this.drawFieldsGround(g, sp);
    this.el.drawZones(g);
    this.en.drawGround(g); this.pMark(1);
    this.fx.drawGround(g, this, sp, now); this.pMark(2);
    if (this.ghostSpec || this.marksOn) this.drawBuildMarks(g);
    this.drawRanges(g);
    this.drawTowerGround(g, sp); this.pMark(3);
    this.drawShadows(g); this.pMark(4);
    this.el.drawFeet(g);
    this.drawGroundStatus(g, sp); this.pMark(5);
    // big glows (blasts, discharges, columns) and smoke go UNDER the units: an enemy never vanishes in a blast
    this.parts.drawSmoke(g, this, sp); this.pMark(6);
    this.drawFieldsAir(g, sp);
    this.fx.drawAir(g, this, sp, now, 0);
    this.el.drawFx(g, 0); this.pMark(7);
    this.drawDarken(g);
    this.drawStanding(g); this.pMark(8);
    this.drawOverhead(g, sp);
    this.en.drawOver(g);
    this.el.drawPulled(g); this.pMark(9);
    this.drawProjectiles(g, sp); this.pMark(10);
    this.drawLinks(g, sp); this.pMark(11);
    this.fx.drawAir(g, this, sp, now, 1);
    this.el.drawZonesAir(g);
    this.el.drawFx(g, 1); this.pMark(12);
    this.parts.drawGlow(g, this, sp); this.pMark(13);
    this.drawBars(g);
    this.en.drawMarks(g);
    this.el.drawMeters(g); this.pMark(14);
    this.drawGate(g); this.pMark(15);
    this.drawTowerHud(g, sp);
    this.drawMarks(g); this.pMark(16);
    this.drawSelection(g);
    this.drawGhost(g); this.pMark(17);
    this.nums.draw(g, this, now); this.pMark(18);
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.drawWarn(g); this.pMark(19);
    this.el.end(performance.now() - tStart);
    // the richer pictures not needed yet, made ahead under a small time budget (after the frame's own drawing)
    if (this.rich) this.richer.end();
  }

  private pT = 0;
  private pStart(): void { if (this.prof) { this.g.getImageData(0, 0, 1, 1); this.pT = performance.now(); } }
  private pMark(i: number): void {
    const P = this.prof;
    if (!P) return;
    this.g.getImageData(0, 0, 1, 1);
    const q = performance.now(); P[i] += q - this.pT; this.pT = q;
  }
  shakeT = -9; shakeA = 0;
  /** A short shake of the board, amplitude in device px (the strongest asked for wins). */
  shake(a: number): void {
    const cur = this.now - this.shakeT < 0.22 ? this.shakeA * (1 - (this.now - this.shakeT) / 0.22) : 0;
    if (a > cur) { this.shakeA = Math.min(this.S * 0.06, a); this.shakeT = this.now; }
  }
  darkT = -9;

  // what a hit usually deals at this wave (running mean of log damage), and per tower
  private hitLog = Math.log(50);
  private hitN = 0;
  private towerLog = new Map<number, number>();
  /** Records a hit; returns its damage relative to what is usual at this wave (1 = usual). */
  noteHit(tower: number, amount: number): number {
    const l = Math.log(Math.max(1e-3, amount));
    if (this.hitN < 40) { this.hitLog = (this.hitLog * this.hitN + l) / (this.hitN + 1); this.hitN++; }
    else this.hitLog += (l - this.hitLog) * 0.004;
    if (tower >= 0) { const tl = this.towerLog.get(tower); this.towerLog.set(tower, tl === undefined ? l : tl + (l - tl) * 0.2); }
    return Math.exp(l - this.hitLog);
  }
  relOf(amount: number): number { return Math.exp(Math.log(Math.max(1e-3, amount)) - this.hitLog); }
  /** A tower's usual hit relative to the wave's usual hit (1 = an ordinary tower). */
  towerRel(tower: number): number { const tl = this.towerLog.get(tower); return tl === undefined ? 1 : Math.exp(tl - this.hitLog); }

  /* ------------------------------------------------------------------ ground */

  private fieldFade(f: FieldView): number {
    const t = this.fight.time;
    const a = Math.min(1, Math.max(0, (t - f.born) / 0.2));
    const b = f.until === Infinity ? 1 : Math.min(1, Math.max(0, (f.until - t) / 0.3));
    return a * b;
  }

  /** Plasma fields on the board this frame (circles), for the glow at the feet of the enemies standing in them. */
  private plasmaF: FieldView[] = [];
  /** Enemies standing in a plasma field: the frame they were seen in one (its ticks would keep them flashed white). */
  private plasmaLit = new Map<number, number>();
  private plasmaT: Tint[] = [];

  private drawFieldsGround(g: CanvasRenderingContext2D, sp: Sprites): void {
    const S = this.S, now = this.now;
    const pf = this.plasmaF, pt = this.plasmaT;
    let np = 0;
    for (const f of this.fight.fields) {
      const st = styleOf(f.look, this.weaponOf(f.tower), f.source);
      const fade = this.fieldFade(f);
      if (fade <= 0) continue;
      const tint = st.tint;
      const X = this.ox + f.x * S, Y = this.oy + f.y * S;
      if (!f.line && f.kind === 'field' && (st.w === 'plasma' || f.look.startsWith('plasma'))) {
        if (np < 64) { pf[np] = f; pt[np] = tint; np++; }
        continue; // drawn below, all plasma fields together
      }
      if (f.line) {
        const X1 = this.ox + f.x1 * S, Y1 = this.oy + f.y1 * S;
        g.globalCompositeOperation = 'lighter';
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(X, Y); g.lineTo(X1, Y1);
        if (!this.low && this.fight.fields.length < 16) { g.globalAlpha = 0.22 * fade; g.strokeStyle = tint.deep; g.lineWidth = f.r * 2 * S; g.stroke(); }
        g.globalAlpha = 0.35 * fade; g.strokeStyle = tint.main; g.lineWidth = Math.max(1, f.r * 0.5 * S);
        g.stroke();
        g.globalCompositeOperation = 'source-over';
        continue;
      }
      const R = f.r * S;
      if (f.kind === 'scorch') {
        g.globalAlpha = 0.8 * fade; put(g, sp.scorch, X, Y, R * 1.15);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = (0.35 + 0.15 * Math.sin(now * 9 + f.id)) * fade;
        gput(g, this, sp.halo[(f.look ? tint : TINTS.shell).g], X, Y, R);
        g.globalCompositeOperation = 'source-over';
        if (!this.low && this.rnd() < 0.5) {
          const a = this.rnd() * TAU, d = Math.sqrt(this.rnd()) * f.r;
          this.parts.emit(P_EMBER, (f.look ? tint : TINTS.shell).g, f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, 0.02, 0, -0.05, 0.6, 0.7, 0.8);
        }
        continue;
      }
      // field / strike footprint: a disc with a turning rim
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.28 * fade * (0.85 + 0.15 * Math.sin(now * 4 + f.id));
      gput(g, this, sp.halo[tint.g], X, Y, R * 1.05);
      g.globalAlpha = 0.75 * fade;
      g.strokeStyle = tint.main; g.lineWidth = Math.max(1, S * 0.025);
      g.setLineDash([S * 0.16, S * 0.1]); g.lineDashOffset = -now * S * 0.4;
      g.beginPath(); g.arc(X, Y, R, 0, TAU); g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 0.4 * fade; g.lineWidth = Math.max(1, S * 0.01);
      g.beginPath(); g.arc(X, Y, R * 0.92, 0, TAU); g.stroke();
      g.globalCompositeOperation = 'source-over';
    }
    if (np) this.drawPlasmaFields(g, sp, np);
    g.globalAlpha = 1;
  }

  /** Plasma fields lying on the lane: a deep rose disc with a soft glow inside a bright rim, a slow swirl (once every
   *  2 s), sparks bubbling up; a quick splash ring out to the edge when it lands; the rim flickers in its last half
   *  second. Under the units, so an enemy standing in one stays readable; overlapping fields keep each its own rim. Then
   *  a glow at the feet of every enemy standing in one. Drawn in batches (one path per layer and colour for every
   *  steady field; a field fading in or out, or flickering, on its own): circles are the costly part of a frame. */
  private drawPlasmaFields(g: CanvasRenderingContext2D, sp: Sprites, np: number): void {
    const S = this.S, t = this.fight.time, lvl = this.el.lvl;
    const pf = this.plasmaF, pt = this.plasmaT, st = this.plasmaSt;
    const blinkOff = (Math.floor(t * 8) & 1) === 1;
    for (let i = 0; i < np; i++) { const f = pf[i]; st[i] = this.fieldFade(f) >= 0.999 && f.until - t >= 0.5 ? 1 : 0; }
    // layers: 0 the disc (normal blend), then additive: 1 the glow inside the rim, 2 the swirl, 3 the rim, 4 its core line
    // in reduced effects, or with many fields, the glow inside the rim and the rim's core line go (each is a full circle)
    const lean = lvl === 0 || np > 10;
    for (let L = 0; L < 5; L++) {
      if (lean && (L === 1 || L === 4)) continue;
      g.globalCompositeOperation = L === 0 ? 'source-over' : 'lighter';
      g.lineWidth = L === 1 ? S * 0.16 : L === 2 ? Math.max(1.2, S * 0.026) : L === 3 ? Math.max(1.5, S * 0.032) : Math.max(1, S * 0.012);
      for (let i = 0; i < np; i++) {
        const T = pt[i];
        let seen = false;
        for (let j = 0; j < i; j++) if (pt[j] === T) { seen = true; break; }
        if (seen) continue;
        // the steady fields of this colour: one path
        g.beginPath();
        let any = false;
        for (let j = i; j < np; j++) if (pt[j] === T && st[j]) { this.plasmaLayer(g, L, pf[j], t); any = true; }
        if (any) this.plasmaInk(g, L, T, PLASMA_ALPHA[L]);
      }
      // the others one by one, with their own fade (and the rim's warning flicker)
      for (let i = 0; i < np; i++) {
        if (st[i]) continue;
        const f = pf[i], warn = L >= 3 && f.until - t < 0.5 && blinkOff ? 0.3 : 1;
        g.beginPath(); this.plasmaLayer(g, L, f, t);
        this.plasmaInk(g, L, pt[i], PLASMA_ALPHA[L] * this.fieldFade(f) * warn);
      }
    }
    // the splash where one landed (0.15 s) and small sparks bubbling up (full effects, not too many fields)
    const sparks = lvl === 2 && np <= 16 ? (np <= 6 ? 5 : 3) : 0;
    for (let i = 0; i < np; i++) {
      const f = pf[i], tint = pt[i], fade = this.fieldFade(f);
      const X = this.ox + f.x * S, Y = this.oy + f.y * S, R = f.r * S, age = t - f.born;
      if (age >= 0 && age < 0.15) {
        const q = age / 0.15;
        g.globalAlpha = 1 - q; g.strokeStyle = tint.core; g.lineWidth = Math.max(2, S * 0.04);
        g.beginPath(); g.arc(X, Y, R * (0.2 + 0.8 * q), 0, TAU); g.stroke();
        gput(g, this, sp.glow[tint.g], X, Y, R * 0.8 * (1 - q));
      }
      for (let k = 0; k < sparks; k++) {
        const ph = (age * 1.3 + k * 0.37 + f.id * 0.13) % 1, an = f.id * 3.1 + k * 1.7, rr = R * (0.2 + 0.7 * ((k * 0.61) % 1));
        g.globalAlpha = fade * (1 - ph);
        gput(g, this, sp.glow[tint.g], X + Math.cos(an) * rr, Y + Math.sin(an) * rr * 0.9 - ph * S * 0.35, S * 0.06 * (1 - ph));
      }
    }
    // the enemies standing in a field glow at their feet (one path)
    let lit = 0;
    g.beginPath();
    for (const e of this.fight.enemies) {
      if (!e.alive || lit >= 60) continue;
      for (let i = 0; i < np; i++) {
        const f = pf[i], dx = e.x - f.x, dy = e.y - f.y;
        if (dx * dx + dy * dy > f.r * f.r) continue;
        const X = this.ox + e.x * S, Y = this.oy + e.y * S;
        g.moveTo(X + S * 0.26, Y); g.ellipse(X, Y, S * 0.26, S * 0.11, 0, 0, TAU);
        this.plasmaLit.set(e.id, this.frame);
        lit++;
        break;
      }
    }
    if (lit) { g.globalAlpha = 0.38; g.fillStyle = pt[0].main; g.fill(); }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
  }
  private plasmaSt = new Uint8Array(64);

  /** Appends one layer of one plasma field to the current path (see drawPlasmaFields). */
  private plasmaLayer(g: CanvasRenderingContext2D, L: number, f: FieldView, t: number): void {
    const S = this.S, X = this.ox + f.x * S, Y = this.oy + f.y * S, R = f.r * S;
    if (L === 2) {
      // the swirl: arcs turning once every 2 s (three on a big field, one on a small one)
      const big = f.r >= 0.6, a0 = f.id * 2.39 + (t - f.born) * Math.PI, arcs = big ? (this.el.lvl === 0 ? 2 : 3) : 1;
      for (let k = 0; k < arcs; k++) {
        const rr = R * (big ? 0.35 + k * 0.2 : 0.55), b0 = a0 + k * 2.1;
        g.moveTo(X + Math.cos(b0) * rr, Y + Math.sin(b0) * rr); g.arc(X, Y, rr, b0, b0 + 1.6);
      }
      return;
    }
    const r = L === 1 ? Math.max(1, R - S * 0.1) : L === 4 ? Math.max(1, R - S * 0.02) : R;
    g.moveTo(X + r, Y); g.arc(X, Y, r, 0, TAU);
  }
  private plasmaInk(g: CanvasRenderingContext2D, L: number, T: Tint, a: number): void {
    g.globalAlpha = a;
    if (L === 0) { g.fillStyle = T.deep; g.fill(); return; }
    g.strokeStyle = L === 4 ? T.core : T.main; g.stroke();
  }

  private drawFieldsAir(g: CanvasRenderingContext2D, sp: Sprites): void {
    const S = this.S, now = this.now;
    if (!this.fight.fields.length) return;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const f of this.fight.fields) {
      const fade = this.fieldFade(f);
      if (fade <= 0) continue;
      const st = styleOf(f.look, this.weaponOf(f.tower), f.source);
      const tint = st.tint;
      const X = this.ox + f.x * S, Y = this.oy + f.y * S;
      const step = Math.floor(now / 0.05);
      if (f.line) {
        // a live line: arcs crawl along it
        const X1 = this.ox + f.x1 * S, Y1 = this.oy + f.y1 * S;
        const n = this.fx.jag(X, Y - S * 0.05, X1, Y1 - S * 0.05, f.id * 31 + step * 7, S * 0.09, S * 0.14);
        if (!this.low && this.fight.fields.length < 16) this.fx.strokePts(g, n, tint.main, S * 0.03, 0.85 * fade);
        this.fx.strokePts(g, n, tint.core, Math.max(1, S * (this.low ? 0.016 : 0.012)), fade);
        continue;
      }
      if (f.kind === 'strike') {
        const w = f.r * S * (0.85 + 0.15 * Math.sin(now * 30 + f.id));
        const top = Math.max(0, Y - S * 7);
        g.globalAlpha = 0.9 * fade;
        g.drawImage(sp.column[tint.g], 0, 0, 128, 96, X - w * 1.6, top, w * 3.2, Y - top);
        g.globalAlpha = fade; gput(g, this, sp.glow[tint.g], X, Y, f.r * S * 1.3);
      } else if (f.kind === 'field' && st.w === 'arc' && !this.low) {
        // a conductive field: small arcs inside
        for (let k = 0; k < 2; k++) {
          const a0 = ((f.id * 13 + step * 7 + k * 101) % 360) / 360 * TAU;
          const r0 = f.r * S * 0.9;
          const n = this.fx.jag(X + Math.cos(a0) * r0, Y + Math.sin(a0) * r0, X + Math.cos(a0 + 2.2) * r0 * 0.4, Y + Math.sin(a0 + 2.2) * r0 * 0.4, step * 17 + k, S * 0.06, S * 0.1);
          this.fx.strokePts(g, n, tint.main, Math.max(1, S * 0.02), 0.7 * fade);
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  private drawBuildMarks(g: CanvasRenderingContext2D): void {
    const F = this.fight, S = this.S;
    if (!this.buildPath) {
      const p = new Path2D();
      const m = S * 0.12, k = S * 0.22;
      for (let r = 0; r < F.rows; r++) for (let c = 0; c < F.cols; c++) {
        if (!F.buildable(c, r)) continue;
        const x0 = this.ox + c * S + m, y0 = this.oy + r * S + m, x1 = this.ox + (c + 1) * S - m, y1 = this.oy + (r + 1) * S - m;
        p.moveTo(x0, y0 + k); p.lineTo(x0, y0); p.lineTo(x0 + k, y0);
        p.moveTo(x1 - k, y0); p.lineTo(x1, y0); p.lineTo(x1, y0 + k);
        p.moveTo(x1, y1 - k); p.lineTo(x1, y1); p.lineTo(x1 - k, y1);
        p.moveTo(x0 + k, y1); p.lineTo(x0, y1); p.lineTo(x0, y1 - k);
      }
      this.buildPath = p;
    }
    g.globalAlpha = 0.45 + 0.1 * Math.sin(this.now * 3);
    g.strokeStyle = '#7FE6FF'; g.lineWidth = Math.max(1, Math.round(S * 0.022));
    g.lineCap = 'round';
    g.stroke(this.buildPath);
    // occupied tiles are not free: a dark wash on tiles with a tower
    g.globalAlpha = 0.35; g.fillStyle = '#04080F';
    for (const t of F.towers) g.fillRect(this.ox + t.c * S + 2, this.oy + t.r * S + 2, S - 4, S - 4);
    g.globalAlpha = 1;
  }

  private drawRanges(g: CanvasRenderingContext2D): void {
    const S = this.S;
    const t = this.selected != null ? this.fight.tower(this.selected) : null;
    if (t) this.rangeRing(g, t.x, t.y, this.rangeOf(t), '#5CE8FF', 1);
    const gh = this.ghostSpec;
    if (gh) {
      const x = gh.c + 0.5, y = gh.r + 0.5;
      this.rangeRing(g, x, y, gh.range, gh.ok ? '#6FE39A' : '#FF4A4A', 1);
      // the lane inside the ring lit in gold (what "reaches N lane tiles" counts)
      if (gh.ok && gh.lane !== false) this.litLane(g, x, y, gh.range);
      // the tile
      g.globalAlpha = 0.3; g.fillStyle = gh.ok ? '#6FE39A' : '#FF3A3A';
      g.fillRect(this.ox + gh.c * S + 1, this.oy + gh.r * S + 1, S - 2, S - 2);
      g.globalAlpha = 0.9; g.strokeStyle = gh.ok ? '#9FF2FF' : '#FF6A6A'; g.lineWidth = Math.max(1.5, S * 0.025);
      g.strokeRect(this.ox + gh.c * S + 1.5, this.oy + gh.r * S + 1.5, S - 3, S - 3);
      g.globalAlpha = 1;
    }
  }

  /** The lane's stretch inside a circle (tiles) stroked in gold: the whole lane, clipped to the circle. */
  private litLane(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    const S = this.S, L = this.fight.lane;
    if (!this.lanePath) {
      const p = new Path2D();
      for (let i = 0; i < L.px.length; i += 2) { const X = this.ox + L.px[i] * S, Y = this.oy + L.py[i] * S; if (i === 0) p.moveTo(X, Y); else p.lineTo(X, Y); }
      const n = L.px.length - 1;
      if (n > 0) p.lineTo(this.ox + L.px[n] * S, this.oy + L.py[n] * S);
      this.lanePath = p;
    }
    g.save();
    g.beginPath(); g.arc(this.ox + x * S, this.oy + y * S, r * S, 0, TAU); g.clip();
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.globalAlpha = 0.35; g.strokeStyle = '#FFB13A'; g.lineWidth = S * 0.3; g.stroke(this.lanePath);
    g.globalAlpha = 0.9; g.strokeStyle = '#FFD45A'; g.lineWidth = Math.max(3, S * 0.16); g.stroke(this.lanePath);
    g.restore();
    g.globalAlpha = 1;
  }

  private rangeRing(g: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a: number): void {
    const S = this.S, X = this.ox + x * S, Y = this.oy + y * S, R = r * S;
    g.globalAlpha = 0.1 * a; g.fillStyle = col;
    g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
    g.globalAlpha = 0.85 * a; g.strokeStyle = col; g.lineWidth = Math.max(1.5, S * 0.025);
    g.setLineDash([S * 0.22, S * 0.12]); g.lineDashOffset = -this.now * S * 0.25;
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }

  /** Under each tower: its base lights brighter with level, and a standing ring and light column for a keystone
   *  (cyan for a specialization, gold for a hybrid keystone). */
  private drawTowerGround(g: CanvasRenderingContext2D, sp: Sprites): void {
    const S = this.S, now = this.now;
    // glows are fill: with many towers (or in low quality) only the rings are drawn, no halos or columns
    const rich = !this.low && this.fight.towers.length <= 14;
    g.globalCompositeOperation = 'lighter';
    for (const t of this.fight.towers) {
      const v = this.tvs.get(t.id);
      if (!v) continue;
      const lf = Math.min(1, Math.max(0, (t.level - 1) / 29));
      const X = this.ox + t.x * S, Y = this.oy + t.y * S;
      const R = S * 0.47 * v.grow;
      if (lf > 0.02) {
        g.globalAlpha = 0.12 + 0.5 * lf;
        g.strokeStyle = TINTS.bullet.main; g.lineWidth = Math.max(1, S * (0.012 + 0.02 * lf));
        g.beginPath(); g.ellipse(X, Y + S * 0.04, R, R * 0.62, 0, 0, TAU); g.stroke();
        if (rich) { g.globalAlpha = 0.25 * lf; gput(g, this, sp.halo[TINTS.bullet.g], X, Y + S * 0.04, R * 1.0); }
      }
      const spec = !!t.sheet.spec, syn = !!t.sheet.synergy;
      if (spec || syn) {
        const pul = 0.75 + 0.25 * Math.sin(now * 2.6 + t.id);
        const tint = syn ? TINTS.gold : TINTS.rail;
        if (rich) { g.globalAlpha = 0.5 * pul; gput(g, this, sp.halo[tint.g], X, Y, R * 1.25); }
        g.globalAlpha = 0.9; g.strokeStyle = tint.main; g.lineWidth = Math.max(1.5, S * 0.03);
        g.beginPath(); g.ellipse(X, Y + S * 0.03, R * 1.18, R * 0.75, 0, 0, TAU); g.stroke();
        if (syn && spec) { g.globalAlpha = 0.8; g.strokeStyle = TINTS.rail.main; g.lineWidth = Math.max(1, S * 0.016); g.beginPath(); g.ellipse(X, Y + S * 0.03, R * 1.02, R * 0.64, 0, 0, TAU); g.stroke(); }
        if (rich) {
          // a soft column of light behind the tower
          const w = R * 0.7, h = S * 1.1 * v.grow;
          g.globalAlpha = 0.2 * pul;
          g.drawImage(sp.column[tint.g], 0, 0, 128, 96, X - w, Y - h, w * 2, h);
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  /** The board darkens for a beat when a champion or the boss arrives (drawn under the units). */
  private drawDarken(g: CanvasRenderingContext2D): void {
    const a = this.now - this.darkT;
    if (a < 0 || a > 1.1) return;
    const f = a < 0.12 ? a / 0.12 : 1 - (a - 0.12) / 0.98;
    g.globalAlpha = 0.55 * f; g.fillStyle = '#02040A';
    g.fillRect(0, 0, this.W, this.H);
    g.globalAlpha = 1;
  }

  gateFlashT = -9;
  /** The gate's strength ON the gate set piece at the lane's end: ten segments, red flash on a leak. */
  private drawGate(g: CanvasRenderingContext2D): void {
    const F = this.fight, S = this.S, L = F.lane;
    if (!L.px.length || !(F.gateMax > 0)) return;
    const n = L.px.length - 1;
    const gx = L.px[n], gy = Math.min(F.rows - 0.75, L.py[n] - 0.75);
    const X = this.ox + gx * S, Y = Math.round(this.oy + gy * S);
    const q = Math.max(0, Math.min(1, F.gate / F.gateMax));
    const fl = Math.max(0, 1 - (this.now - this.gateFlashT) / 0.6);
    const shake = fl > 0 ? Math.round(Math.sin(this.now * 70) * S * 0.03 * fl) : 0;
    const w = Math.round(S * 1.5), h = Math.max(4, Math.round(S * 0.13)), x0 = Math.round(X - w / 2) + shake;
    if (fl > 0) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.9 * fl;
      gput(g, this, this.sp!.glow[TINTS.red.g], X, Y + S * 0.3, S * 1.3);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 0.85; g.fillStyle = '#05080F';
    g.fillRect(x0 - 3, Y - 3, w + 6, h + 6);
    g.globalAlpha = 1;
    const segs = 10, gap = Math.max(1, Math.round(S * 0.015)), sw = (w - gap * (segs - 1)) / segs;
    const col = q > 0.5 ? '#5CE8FF' : q > 0.25 ? '#FFC23A' : '#FF4A3A';
    for (let i = 0; i < segs; i++) {
      const sx = Math.round(x0 + i * (sw + gap)), ex = Math.round(x0 + i * (sw + gap) + sw);
      const fill = Math.max(0, Math.min(1, q * segs - i));
      g.fillStyle = '#1B2636'; g.fillRect(sx, Y, ex - sx, h);
      if (fill > 0) { g.fillStyle = fl > 0.5 ? '#FFFFFF' : col; g.fillRect(sx, Y, Math.round((ex - sx) * fill), h); }
    }
    g.strokeStyle = fl > 0 ? '#FF6A5A' : '#3A5878'; g.lineWidth = Math.max(1, Math.round(S * 0.012));
    g.strokeRect(x0 - 2.5, Y - 2.5, w + 5, h + 5);
  }

  /** The boss on the board (or the strongest champion) for the shell's bar at the top; null when none. */
  boss(): { id: number; kind: EnemyKind; rank: 'boss' | 'champion'; name: string; health: number; max: number; shield: number; maxShield: number } | null {
    let best: EnemyView | null = null;
    for (const e of this.fight.enemies) {
      if (!e.alive || (e.rank !== 'boss' && e.rank !== 'champion')) continue;
      if (!best || (e.rank === 'boss' && best.rank !== 'boss') || (e.rank === best.rank && e.hp > best.hp)) best = e;
    }
    if (!best) return null;
    return { id: best.id, kind: best.kind, rank: best.rank as 'boss' | 'champion', name: artOf(this.artId(best)).u.name || (best.rank === 'boss' ? 'Boss' : 'Champion'), health: best.hp, max: best.maxHp, shield: best.shield, maxShield: best.maxShield };
  }

  private drawShadows(g: CanvasRenderingContext2D): void {
    const S = this.S;
    g.globalAlpha = 1;
    for (const t of this.fight.towers) {
      const v = this.tvs.get(t.id);
      if (!v || !v.look) continue;
      const sh = v.look.shadows[v.f];
      // (the soft shadow not made yet, its first frame or two: the plain one)
      if (!(this.rich && sh && this.richer.towerShadow(g, sh, this.ox + t.x * S, this.oy + t.y * S, v))) this.shadowTurned(g, sh, this.ox + t.x * S, this.oy + t.y * S, v);
    }
    if (this.low && this.crowd > 60) return; // low quality in a crowd: towers keep their shadows, enemies go without
    for (const e of this.fight.enemies) {
      if (!e.alive) continue;
      const u = this.unitOf(e);
      const X = this.ox + e.x * S, Y = this.oy + e.y * S;
      if (!u.sh) { g.globalAlpha = 0.6; put(g, this.sp!.blob, X + S * 0.04, Y + S * 0.03, e.r * S * 1.3); g.globalAlpha = 1; continue; }
      const f = facing(e.hx, e.hy, u.u.facings);
      blit(g, this.rich ? this.richer.enemyShadow(u.sh.frames[f], e, (u.k * u.u.ppt) / S) : u.sh.frames[f], X, Y);
    }
  }

  private drawGroundStatus(g: CanvasRenderingContext2D, sp: Sprites): void {
    const S = this.S, now = this.now;
    for (const e of this.fight.enemies) {
      if (!e.alive) continue;
      const st = e.status;
      const special = e.rank === 'champion' || e.rank === 'boss';
      if (!st && !special) continue;
      const X = this.ox + e.x * S, Y = this.oy + e.y * S;
      const R = Math.max(0.22, e.r * 1.25) * S * this.unitGrow(e);
      if (special) {
        // a marker that follows it: a solid glowing ring, three turning brackets, and (boss) a second ring
        const boss = e.rank === 'boss';
        const tint = boss ? TINTS.red : TINTS.gold;
        const pulse = 0.5 + 0.5 * Math.sin(now * (boss ? 3 : 4) + e.id);
        const RR = R * (boss ? 1.25 : 1.2);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.45 + 0.25 * pulse;
        gput(g, this, sp.halo[tint.g], X, Y, RR * 1.6);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 0.9; g.strokeStyle = '#05070C'; g.lineWidth = Math.max(3, S * 0.07);
        g.beginPath(); g.ellipse(X, Y, RR, RR * 0.7, 0, 0, TAU); g.stroke();
        g.globalAlpha = 1; g.strokeStyle = tint.main; g.lineWidth = Math.max(2, S * 0.04);
        g.beginPath(); g.ellipse(X, Y, RR, RR * 0.7, 0, 0, TAU); g.stroke();
        g.strokeStyle = boss ? '#FFD45A' : '#FFF6C8'; g.lineWidth = Math.max(2, S * 0.035);
        const a0 = now * (boss ? 0.9 : 1.4);
        for (let k = 0; k < 3; k++) {
          const a = a0 + (k * TAU) / 3;
          g.beginPath(); g.ellipse(X, Y, RR * 1.22, RR * 0.85, 0, a, a + 0.75); g.stroke();
        }
        g.globalAlpha = 1;
      }
      if (st & ST_SLOWED) {
        g.globalAlpha = 0.85; g.strokeStyle = '#8FD8FF'; g.lineWidth = Math.max(1.5, S * 0.028);
        g.beginPath(); g.arc(X, Y, R, 0, TAU); g.stroke();
        // ice shards: small diamonds on the ring (a shape, not only a colour)
        g.fillStyle = '#E8F8FF';
        for (let k = 0; k < 3; k++) {
          const a = now * 0.6 + (k * TAU) / 3;
          const x = X + Math.cos(a) * R, y = Y + Math.sin(a) * R, s = S * 0.045;
          g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.55, y); g.lineTo(x, y + s); g.lineTo(x - s * 0.55, y); g.closePath(); g.fill();
        }
        g.globalAlpha = 1;
      }
      if (st & ST_RESISTING) {
        g.globalAlpha = 0.45; g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(1, S * 0.012);
        g.beginPath(); g.arc(X, Y, R * 1.12, 0, TAU); g.stroke(); g.globalAlpha = 1;
      }
      if ((st & ST_CHARGED) && e.charge > (this.crowd > 90 ? 0.85 : 0)) {
        const c = Math.min(1, e.charge);
        if (this.crowd <= 90) {
          g.globalAlpha = 0.35; g.strokeStyle = '#3D8BFF'; g.lineWidth = Math.max(2, S * 0.04);
          g.beginPath(); g.arc(X, Y, R * 0.9, 0, TAU); g.stroke();
        }
        const many = this.crowd > 90;
        g.globalAlpha = many ? 0.3 + 0.4 * c : 1; g.strokeStyle = c > 0.8 && !many ? '#F6FFFF' : '#8CEBFF'; g.lineWidth = Math.max(2, S * (many ? 0.022 : 0.04));
        g.beginPath(); g.arc(X, Y, R * 0.9, -Math.PI / 2, -Math.PI / 2 + c * TAU); g.stroke();
      }
    }
  }

  /* ------------------------------------------------------------------ standing sprites */

  private drawStanding(g: CanvasRenderingContext2D): void {
    // counting sort by ground y in 1/32 tile buckets: linear, no comparator, no allocation
    const F = this.fight, NB = this.bucketN;
    const cnt = this.bucketCnt, code = this.sortCode, bk = this.sortBk, out = this.sortOut;
    cnt.fill(0);
    let n = 0;
    const put = (y: number, c: number) => {
      if (n >= code.length) return;
      const b = Math.max(0, Math.min(NB - 1, Math.floor((y + 1) * 32)));
      code[n] = c; bk[n] = b; cnt[b + 1]++; n++;
    };
    for (let i = 0; i < F.enemies.length; i++) { const e = F.enemies[i]; if (e.alive) put(e.y, i << 2); }
    for (let i = 0; i < F.towers.length; i++) put(F.towers[i].y + 0.02, (i << 2) | 1);
    if (this.front) for (let i = 0; i < this.front.pf.length; i++) put(this.front.y[i], (i << 2) | 2);
    if (this.rich) this.richer.sortDying(put);
    for (let b = 0; b < NB; b++) cnt[b + 1] += cnt[b];
    for (let k = 0; k < n; k++) out[cnt[bk[k]]++] = code[k];
    for (let k = 0; k < n; k++) {
      const c = out[k], type = c & 3, i = c >> 2;
      if (type === 0) this.drawEnemy(g, F.enemies[i]);
      else if (type === 1) this.drawTower(g, F.towers[i]);
      else if (type === 2) { const fr = this.front!; blit(g, fr.pf[i], fr.at[i][0], fr.at[i][1]); }
      else this.richer.drawDying(g, i);
    }
  }
  private readonly bucketN = 32 * 20;
  private readonly bucketCnt = new Int32Array(32 * 20 + 1);
  private readonly sortCode = new Int32Array(4096);
  private readonly sortBk = new Int32Array(4096);
  private readonly sortOut = new Int32Array(4096);

  private drawTower(g: CanvasRenderingContext2D, t: TowerView): void {
    const v = this.tvs.get(t.id);
    if (!v || !v.look) return;
    const S = this.S, L = v.look;
    const gx = this.ox + t.x * S, gy = this.oy + t.y * S - v.lift * S * 0.08;
    if (v.lift > 0.02) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 * v.lift;
      gput(g, this, this.sp!.halo[TINTS.rail.g], gx, this.oy + t.y * S, S * 0.6);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    if (L.base) blit(g, L.base, gx, gy);
    const rc = t.recoil * S * 0.045;
    const hx = gx - Math.cos(v.ang) * rc, hy = gy - Math.sin(v.ang) * rc;
    this.headTurned(g, L.heads[v.f], L.hw ? L.hw[v.f] : null, hx, hy, v);
    if (this.rich) this.richer.towerGlow(g, t, L, v, gx, gy, hx, hy);
    // the level-up moment: the tower lit gold for a beat
    const lt = this.now - v.levelT;
    if (lt < 0.6) {
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = (1 - lt / 0.6) * 0.8;
      gput(g, this, this.sp!.glow[TINTS.gold.g], gx, gy - S * 0.3, S * 0.75);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
  }

  private drawEnemy(g: CanvasRenderingContext2D, e: EnemyView): void {
    const S = this.S;
    const u = this.unitOf(e);
    const X = this.ox + e.x * S, Y = this.oy + e.y * S;
    if (!u.spr) {
      // stand-in body while the atlas loads
      const r = Math.max(0.12, e.r) * S;
      g.fillStyle = '#7A1E22'; g.beginPath(); g.arc(X, Y - r * 0.8, r, 0, TAU); g.fill();
      g.strokeStyle = '#FF6A5A'; g.lineWidth = Math.max(1, S * 0.02); g.stroke();
      return;
    }
    const uu = u.u;
    const f = facing(e.hx, e.hy, uu.facings);
    const fr = uu.frames > 1 ? Math.floor((e.walk / uu.stride) * uu.frames) % uu.frames : 0;
    const idx = f * uu.frames + (fr < 0 ? fr + uu.frames : fr);
    // pulled by an element: it leans toward the anchor of the pull (a skew about its feet)
    // pulled by an element: it leans toward the anchor of the pull (a skew about its feet); a staggered boss sways
    const lean = (e.status & ST_PULLED ? this.el.lean(e) : 0) + (e.status & ST_STAGGERED ? this.en.sway(e) : 0);
    if (lean) g.transform(1, 0, lean, 1, -lean * Y, 0); // x' = x + lean * (y - Y): a skew about its feet
    // hidden (cloak), about to hide, or an offspring fading in: a fainter body
    const al = this.en.need ? this.en.alpha(e) : 1;
    if (al < 1) g.globalAlpha = al;
    // a boss with overlays, a Broodmother's eggs, a Guardian's halo: the enemy layer draws the body with them
    if (u.ovs || u.egg || u.art.id === 'guardian') this.en.drawBody(g, e, u, X, Y, idx, f);
    else blit(g, u.spr.frames[idx], X, Y);
    if (al < 1) { g.globalAlpha = 1; this.en.afterBody(g, e, X, Y, u.spr.white ? u.spr.white[idx] : null); }
    if (e.status & ST_FROZEN) this.el.frozen(g, e, X, Y, u.spr.white ? u.spr.white[idx] : null);
    else if (e.flash > 0.05 && u.spr.white && !this.low && (this.crowd < 120 || this.rich)) {
      // a beam hits every tick: keep big targets readable under a constant flash
      g.globalAlpha = e.flash * (e.rank === 'boss' || e.rank === 'champion' ? 0.28 : 0.5) * (this.plasmaLit.get(e.id) === this.frame ? 0.45 : 1) * (this.rich ? 1.4 : 1);
      blit(g, u.spr.white[idx], X, Y);
      g.globalAlpha = 1;
    }
    if (lean) g.transform(1, 0, -lean, 1, lean * Y, 0); // the exact inverse
  }

  /* ------------------------------------------------------------------ overhead statuses */

  private drawOverhead(g: CanvasRenderingContext2D, sp: Sprites): void {
    const S = this.S, now = this.now;
    for (const e of this.fight.enemies) {
      if (!e.alive) continue;
      const st = e.status;
      if (!(st & (ST_STUNNED | ST_BURNING | ST_MARKED | ST_LOCKED | ST_SHIELDED))) continue;
      const u = this.unitOf(e);
      const X = this.ox + e.x * S, Y = this.oy + e.y * S;
      const h = u.h * 2 * S; // top of the sprite
      const R = Math.max(0.2, e.r * 1.2) * S * this.unitGrow(e);
      if ((st & ST_SHIELDED) && e.maxShield > 0 && !e.arch) { // the enemy layer's dome replaces this for the new enemies
        const q = Math.max(0.15, e.shield / e.maxShield);
        const cx = X + e.hx * R * 0.5, cy = Y - h * 0.5 + e.hy * R * 0.4;
        const a0 = Math.atan2(e.hy, e.hx);
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.25 * q; g.fillStyle = '#5CB8FF';
        g.beginPath(); g.ellipse(cx, cy, R * 0.9, h * 0.6, 0, 0, TAU); g.fill();
        g.globalAlpha = 0.9 * q; g.strokeStyle = '#BDEBFF'; g.lineWidth = Math.max(1.5, S * 0.025);
        g.beginPath(); g.ellipse(cx, cy, R * 0.9, h * 0.6, 0, a0 - 1.3, a0 + 1.3); g.stroke();
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      if ((st & ST_BURNING) && !this.low) {
        g.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 2; k++) {
          const fl = 0.75 + 0.25 * Math.sin(now * 17 + e.id * 3 + k * 2.1);
          g.globalAlpha = 0.9 * fl;
          const ox = (k ? 0.35 : -0.3) * R, oy = -h * (0.35 + 0.2 * k);
          g.drawImage(sp.flame.c, 0, 0, sp.flame.d, sp.flame.d, X + ox - sp.flame.r * fl * 0.8, Y + oy - sp.flame.r * fl, sp.flame.r * 1.6 * fl, sp.flame.r * 2 * fl);
        }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        if (!this.low && this.rnd() < 0.15) this.parts.emit(P_EMBER, TINTS.shell.g, e.x + (this.rnd() - 0.5) * e.r, e.y, u.h * 1.4, 0, 0, 0.7, 0.6, 0.7);
      }
      if (st & ST_STUNNED) {
        const cy = Y - h - S * 0.32;
        for (let k = 0; k < 3; k++) {
          const a = now * 5 + (k * TAU) / 3;
          const x = X + Math.cos(a) * S * 0.16, y = cy + Math.sin(a) * S * 0.06;
          g.drawImage(sp.stunStar.c, 0, 0, sp.stunStar.d, sp.stunStar.d, Math.round(x - sp.stunStar.r), Math.round(y - sp.stunStar.r), sp.stunStar.d, sp.stunStar.d);
        }
      }
      if (st & ST_MARKED) {
        const cy = Y - h * 0.5;
        const rr = R * 1.05;
        g.save(); g.translate(X, cy); g.rotate(now * 1.2);
        g.strokeStyle = '#FF6A3A'; g.lineWidth = Math.max(1.5, S * 0.022); g.globalAlpha = 0.95;
        for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(0, 0, rr, k * TAU / 4 + 0.3, k * TAU / 4 + TAU / 4 - 0.3); g.stroke(); }
        g.beginPath();
        for (let k = 0; k < 4; k++) { const a = k * TAU / 4; g.moveTo(Math.cos(a) * rr * 0.75, Math.sin(a) * rr * 0.75); g.lineTo(Math.cos(a) * rr * 1.2, Math.sin(a) * rr * 1.2); }
        g.stroke();
        g.restore(); g.globalAlpha = 1;
      }
      if ((st & ST_LOCKED) && e.lock > 0) {
        const cy = Y - h * 0.5;
        const q = Math.min(1, e.lock);
        const d = R * (1.5 - 0.55 * q), k = S * 0.1;
        g.strokeStyle = q >= 1 ? '#FFF1C8' : '#FF9A3A'; g.lineWidth = Math.max(1.5, S * (q >= 1 ? 0.035 : 0.025));
        g.globalAlpha = 0.5 + 0.5 * q;
        g.beginPath();
        g.moveTo(X - d, cy - d + k); g.lineTo(X - d, cy - d); g.lineTo(X - d + k, cy - d);
        g.moveTo(X + d - k, cy - d); g.lineTo(X + d, cy - d); g.lineTo(X + d, cy - d + k);
        g.moveTo(X + d, cy + d - k); g.lineTo(X + d, cy + d); g.lineTo(X + d - k, cy + d);
        g.moveTo(X - d + k, cy + d); g.lineTo(X - d, cy + d); g.lineTo(X - d, cy + d - k);
        g.stroke();
        if (q >= 1) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5 + 0.3 * Math.sin(now * 12); gput(g, this, sp.halo[TINTS.beam.g], X, cy, R * 1.2); g.globalCompositeOperation = 'source-over'; }
        g.globalAlpha = 1;
      }
    }
  }

  /* ------------------------------------------------------------------ projectiles */

  private drawProjectiles(g: CanvasRenderingContext2D, sp: Sprites): void {
    const F = this.fight, S = this.S;
    if (!F.projectiles.length) { this.sweepTrails(); return; }
    // pass 1: lobbed bodies' shadows and landing markers (normal blend)
    for (const p of F.projectiles) {
      if (p.kind !== 'shell' && p.kind !== 'bomblet') continue;
      const X = this.ox + p.x * S, Y = this.oy + p.y * S;
      g.globalAlpha = 0.55;
      put(g, sp.blob, X, Y, S * (p.kind === 'shell' ? 0.13 : 0.08) * (1 - p.z * 0.12) * p.size);
      if (p.kind === 'shell' && p.t > 0.25) {
        const TX = this.ox + p.tx * S, TY = this.oy + p.ty * S;
        const tint = styleOf(p.look, p.weapon, p.source).tint;
        g.globalAlpha = 0.35 * p.t; g.strokeStyle = tint.main; g.lineWidth = Math.max(1, S * 0.015);
        g.beginPath(); g.arc(TX, TY, S * 0.25 * (1.4 - p.t * 0.6), 0, TAU); g.stroke();
      }
    }
    g.globalAlpha = 1;
    // pass 2: additive bodies and trails
    const base = this.rich ? g.getTransform() : null;
    const old = this.oldBarrels;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (const p of F.projectiles) {
      const st = styleOf(p.look, p.weapon, p.source);
      let tint = st.tint;
      const v = p.tower >= 0 ? this.tvs.get(p.tower) : undefined;
      // the tower's specialization keystone shapes its own rounds; size grows with its hit power
      const spec = v && st.fam === 'p' ? v.spec : '';
      const pz = (v ? v.pw : 1) * p.size;
      let x = p.x, y = p.y, z = SHOT_Z;
      let ca = Math.cos(p.angle), sa = Math.sin(p.angle);
      const lob = p.kind === 'shell' || p.kind === 'bomblet';
      if (lob) {
        z = p.z;
        if (z === 0 && p.look === 'plasma.orb') {
          // the orb flies as an aimed shot on the ground: its lob (peak 0.6 tile) is drawn here, its shadow below it
          const L = Math.hypot(p.tx - p.x0, p.ty - p.y0), u = L > 0.01 ? Math.min(1, Math.hypot(p.x - p.x0, p.y - p.y0) / L) : 1;
          z = 2.4 * u * (1 - u) + 0.1;
        }
      }
      const r = this.launches.get(p.id);
      if (old) {
        // as before the fix: the muzzle offset of the tower's barrel now, blended out over the first tile
        if (lob) { if (v) { const f = Math.max(0, 1 - p.t * 3); x += v.mx * f; y += v.my * f; z += v.mz * f; } }
        else if (v) {
          const d = Math.hypot(p.x - p.x0, p.y - p.y0);
          const f = Math.max(0, 1 - d / 1.1);
          x += v.mx * f; y += v.my * f; z = SHOT_Z + (v.mz - SHOT_Z) * f;
        }
      } else if (r && r.tower) {
        const flown = Math.hypot(p.x - p.x0, p.y - p.y0);
        if (r.par) { x = p.x + r.bx; y = p.y + r.by; z = r.bz; if (p.tx === r.tx && p.ty === r.ty) { ca = r.sx; sa = r.sy; } }
        else if (isStraight(p)) {
          // on the straight line from its barrel's muzzle, parallel to the barrel: through the aim point from the
          // muzzles' centre (the fight's own flight from the tower's centre, moved by that line's offset)
          // (plus how far the fight's own flight has left its line since: a shot turned to a new target)
          const u = flown / r.D;
          x = p.x0 + r.bx + u * r.ux + (p.x - (p.x0 + u * r.ex)); y = p.y0 + r.by + u * r.uy + (p.y - (p.y0 + u * r.ey));
          z = Math.max(0.04, r.bz + u * r.uz);
          if (p.tx === r.tx && p.ty === r.ty) { ca = r.sx; sa = r.sy; }
        } else {
          // lobbed and steered shots leave along the barrel, then follow the fight's path
          // (straight for 0.4 tile from where it is first seen, then into the fight's own path over the next tile)
          const q = Math.min(1, Math.max(0, (flown - r.f0 - 0.4) / 1.1)), w = q * q * (3 - 2 * q);
          const lx = p.x0 + r.bx + r.ux * flown, ly = p.y0 + r.by + r.uy * flown;
          x = lx + (x - lx) * w; y = ly + (y - ly) * w; z = r.bz + (z - r.bz) * w;
        }
      }
      const X = this.ox + x * S, Y = this.oy + (y - z) * S;
      if (r && !r.measured && r.tower) {
        // the first sight of a shot: its line from its barrel's muzzle against the drawn barrel
        const MX = this.ox + (p.x0 + r.bx) * S, MY = this.oy + (p.y0 + r.by - r.bz) * S;
        if ((X - MX) * (X - MX) + (Y - MY) * (Y - MY) >= 4) { r.measured = true; this.measure(p.look || p.kind, false, r.sw, r.ang, MX, MY, X, Y, r.multi); }
      }
      // Plasma: its own round shots, the Lance's heavy shot, the lobbed orb, the Storm's small shots (a second
      // weapon's plasma round in purple, its shape kept)
      if (st.w === 'plasma' || (p.weapon === 'plasma' && (p.kind === 'bullet' || p.kind === 'shell'))) this.drawPlasmaShot(g, sp, p, X, Y, ca, sa, st.fam === 'p' ? tint : st.tint, st.fam === 'p', pz);
      else switch (p.kind) {
        case 'bullet': case 'fragment': case 'slug': {
          // Gatling: long hot streams; Autocannon: fat glowing rounds; Sniper: a white-gold dart
          const travelled = Math.hypot(p.x - p.x0, p.y - p.y0);
          const lk = spec === 'rapid' ? 1.4 : spec === 'heavy' ? 0.75 : spec === 'precision' ? 1.3 : 1;
          const wk = spec === 'heavy' ? 2 : spec === 'precision' ? 1.2 : 1;
          if (spec === 'precision') tint = TINTS.gold; else if (spec === 'heavy') tint = TINTS.shell;
          const len = Math.min(travelled + 0.05, (p.kind === 'slug' ? 0.7 : p.kind === 'fragment' ? 0.22 : 0.42) * lk) * S * pz;
          const w = (p.kind === 'slug' ? 0.05 : p.kind === 'fragment' ? 0.018 : 0.028) * S * pz * wk;
          const tx = X - ca * len, ty = Y - sa * len;
          if (base) { g.globalAlpha = 1; drawTracer(g, base, tint, X, Y, ca, sa, len, w); }
          else {
            if (!this.low) { g.globalAlpha = 0.4; g.strokeStyle = tint.deep; g.lineWidth = w * 3.2; g.beginPath(); g.moveTo(X, Y); g.lineTo(tx, ty); g.stroke(); }
            g.globalAlpha = 0.95; g.strokeStyle = tint.main; g.lineWidth = w * 1.4; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * len * 0.7, Y - sa * len * 0.7); g.stroke();
            g.globalAlpha = 1; g.strokeStyle = tint.core; g.lineWidth = Math.max(1, w * 0.7); g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * len * 0.35, Y - sa * len * 0.35); g.stroke();
          }
          if (p.kind === 'slug' || st.fam !== 'p' || spec === 'heavy') { g.globalAlpha = 0.8; gput(g, this, sp.glow[tint.g], X, Y, S * (p.kind === 'slug' ? 0.22 : 0.14) * pz * wk); }
          break;
        }
        case 'spark': {
          const fl = 0.7 + 0.3 * Math.sin(this.now * 40 + p.id);
          g.globalAlpha = fl; gput(g, this, sp.glow[tint.g], X, Y, S * 0.16 * p.size);
          break;
        }
        case 'shell': case 'bomblet': {
          // Heavy Artillery: one huge shell; Siege: a long heavy round trailing thick smoke
          const r = Math.min(S * 0.14, S * (p.kind === 'shell' ? 0.07 : 0.045) * Math.min(1.4, pz) * (spec === 'heavy' ? 1.45 : spec === 'siege' ? 1.2 : 1));
          g.globalAlpha = 0.7; gput(g, this, sp.glow[tint.g], X, Y, r * 2.6);
          g.globalCompositeOperation = 'source-over';
          g.globalAlpha = 1; g.fillStyle = '#2A2422'; g.beginPath(); g.arc(X, Y, r, 0, TAU); g.fill();
          g.fillStyle = tint.main; g.beginPath(); g.arc(X - r * 0.3, Y - r * 0.3, r * 0.45, 0, TAU); g.fill();
          if (p.kind === 'bomblet' && Math.sin(this.now * 30 + p.id) > 0) { g.fillStyle = '#FF3A2A'; g.beginPath(); g.arc(X, Y, r * 0.3, 0, TAU); g.fill(); }
          g.globalCompositeOperation = 'lighter';
          if (!this.low && p.kind === 'shell' && (this.frame + p.id) % (spec === 'siege' || spec === 'heavy' ? 1 : 3) === 0) this.parts.emit(P_SMOKE, 0, x, y, z, 0, 0, 0.05, 0.5, 0.35 * pz * (spec ? 1.5 : 1));
          break;
        }
        case 'missile': case 'rocket': {
          // Cruise: one big missile with a thick trail; Swarm: darting small rockets; Seeker: a lock line to its prey
          this.drawMissile(g, sp, p, x, y, z, X, Y, tint, pz * (spec === 'cruise' ? 1.7 : spec === 'swarm' ? 0.75 : 1));
          if (spec === 'seeker' && !this.low) {
            const TX = this.ox + p.tx * S, TY = this.oy + (p.ty - 0.2) * S;
            g.globalAlpha = 0.5; g.strokeStyle = TINTS.red.main; g.lineWidth = Math.max(1, S * 0.01);
            g.setLineDash([S * 0.05, S * 0.07]); g.beginPath(); g.moveTo(X, Y); g.lineTo(TX, TY); g.stroke(); g.setLineDash([]);
          }
          break;
        }
      }
      // a tower with an element: a small glow of its colour on every shot (not in reduced effects)
      if (v && v.el >= 0 && this.el.lvl === 2) { g.globalAlpha = 0.75; gput(g, this, sp.glow[ELEMENT_TINT[v.el].g], X, Y, S * 0.12 * Math.min(1.5, pz)); }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    this.sweepTrails();
  }

  /** A plasma shot (additive pass). Flat shots that met nobody fade over the last fifth of their reach. */
  private drawPlasmaShot(g: CanvasRenderingContext2D, sp: Sprites, p: ProjectileView, X: number, Y: number, ca: number, sa: number, tint: Tint, own: boolean, pz: number): void {
    const S = this.S, look = p.look;
    const orb = p.kind === 'shell' || look === 'plasma.orb';
    const fade = orb || p.t <= 0.8 ? 1 : Math.max(0, (1 - p.t) / 0.2);
    if (fade <= 0.01) return;
    const flown = Math.hypot(p.x - p.x0, p.y - p.y0);
    if (orb) {
      // a ball 0.3 tile across, white core in a rose glow, pulsing between 80% and 100% three times a second
      const k = Math.min(1.25, pz);
      const pulse = 0.8 + 0.2 * (0.5 + 0.5 * Math.sin((this.now + p.id * 0.37) * TAU * 3));
      g.globalAlpha = pulse; gput(g, this, sp.halo[tint.g], X, Y, S * 0.5 * k * pulse);
      gput(g, this, sp.glow[tint.g], X, Y, S * 0.34 * k);
      g.fillStyle = tint.main; g.beginPath(); g.arc(X, Y, S * 0.11 * k, 0, TAU); g.fill();
      g.fillStyle = tint.core; g.beginPath(); g.arc(X, Y, S * 0.065 * k, 0, TAU); g.fill();
      return;
    }
    if (look === 'plasma.lance') {
      // the heavy shot: an elongated bolt 0.45 x 0.22 tile (white-hot core, rose edge, deep halo) and a trail of
      // 0.8 tile that thins out behind it (0.3 tile in reduced effects)
      const k = Math.min(1.3, pz);
      const tl = Math.min(flown, this.el.lvl === 0 ? 0.3 : 0.8) * S;
      const tx = X - ca * tl, ty = Y - sa * tl;
      g.globalAlpha = 0.32 * fade; g.strokeStyle = tint.deep; g.lineWidth = S * 0.2 * k;
      g.beginPath(); g.moveTo(X, Y); g.lineTo(tx, ty); g.stroke();
      g.globalAlpha = 0.55 * fade; g.strokeStyle = tint.main; g.lineWidth = S * 0.1 * k;
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * tl * 0.55, Y - sa * tl * 0.55); g.stroke();
      g.globalAlpha = 0.6 * fade; g.strokeStyle = tint.core; g.lineWidth = Math.max(1, S * 0.035 * k);
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * tl * 0.25, Y - sa * tl * 0.25); g.stroke();
      g.globalAlpha = 0.85 * fade; gput(g, this, sp.halo[tint.g], X, Y, S * 0.42 * k);
      const h = S * 0.125 * k;
      g.globalAlpha = 0.95 * fade; g.strokeStyle = tint.main; g.lineWidth = S * 0.2 * k;
      g.beginPath(); g.moveTo(X - ca * h, Y - sa * h); g.lineTo(X + ca * h, Y + sa * h); g.stroke();
      g.globalAlpha = fade; g.strokeStyle = tint.core; g.lineWidth = S * 0.085 * k;
      g.beginPath(); g.moveTo(X - ca * h * 0.8, Y - sa * h * 0.8); g.lineTo(X + ca * h * 1.15, Y + sa * h * 1.15); g.stroke();
      return;
    }
    if (look === 'plasma.fanShot') {
      // the Storm's small shots: 0.1 tile, a lighter pink with a white core and a short tail 0.15 tile
      const t2 = own ? TINTS.plasmaLight : tint;
      const tl = Math.min(flown, 0.15) * S;
      g.globalAlpha = 0.85 * fade; g.strokeStyle = t2.main; g.lineWidth = S * 0.06;
      g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * tl, Y - sa * tl); g.stroke();
      g.globalAlpha = fade; gput(g, this, sp.glow[t2.g], X, Y, S * 0.2);
      g.fillStyle = t2.core; g.beginPath(); g.arc(X, Y, S * 0.03, 0, TAU); g.fill();
      return;
    }
    // the plain shot: round, 0.18 tile across (a white core 0.08 tile across), a short tail 0.3 tile
    const k = Math.min(1.4, pz);
    const tl = Math.min(flown, 0.3) * S * k;
    g.globalAlpha = 0.35 * fade; g.strokeStyle = tint.deep; g.lineWidth = S * 0.15 * k;
    g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * tl, Y - sa * tl); g.stroke();
    g.globalAlpha = 0.75 * fade; g.strokeStyle = tint.main; g.lineWidth = S * 0.08 * k;
    g.beginPath(); g.moveTo(X, Y); g.lineTo(X - ca * tl * 0.6, Y - sa * tl * 0.6); g.stroke();
    g.globalAlpha = fade; gput(g, this, sp.glow[tint.g], X, Y, S * 0.22 * k);
    g.fillStyle = tint.core; g.beginPath(); g.arc(X, Y, S * 0.04 * k, 0, TAU); g.fill();
  }

  private drawMissile(g: CanvasRenderingContext2D, sp: Sprites, p: ProjectileView, x: number, y: number, z: number, X: number, Y: number, tint: Tint, size: number): void {
    const S = this.S;
    let tr = this.trails.get(p.id);
    if (!tr) { tr = this.trailPool.pop() ?? new Trail(); tr.n = 0; tr.lx = x; tr.ly = y; tr.smokeD = 0; this.trails.set(p.id, tr); }
    tr.seen = this.frame;
    const moved = Math.hypot(x - tr.lx, y - tr.ly);
    if (tr.n === 0 || moved > 0.06) {
      // shift
      const m = Math.min(tr.n, tr.xs.length - 1);
      for (let i = m; i > 0; i--) { tr.xs[i] = tr.xs[i - 1]; tr.ys[i] = tr.ys[i - 1]; tr.zs[i] = tr.zs[i - 1]; }
      tr.xs[0] = x; tr.ys[0] = y; tr.zs[0] = z; tr.n = m + 1;
      tr.smokeD += moved;
      tr.lx = x; tr.ly = y;
      if (tr.smokeD > 0.14 && !this.low) { tr.smokeD = 0; this.parts.emit(P_SMOKE, 0, x, y, z, (this.rnd() - 0.5) * 0.2, (this.rnd() - 0.5) * 0.2, 0.08, 0.9, p.kind === 'rocket' ? 0.28 : 0.4); }
    } else { tr.xs[0] = x; tr.ys[0] = y; tr.zs[0] = z; }
    const small = (p.kind === 'rocket' ? 0.7 : 1) * size;
    // exhaust ribbon: hot near the nozzle, fading back
    if (tr.n > 1) {
      for (let i = 0; i < tr.n - 1; i++) {
        const q = i / (tr.n - 1);
        const ax = this.ox + tr.xs[i] * S, ay = this.oy + (tr.ys[i] - tr.zs[i]) * S;
        const bx = this.ox + tr.xs[i + 1] * S, by = this.oy + (tr.ys[i + 1] - tr.zs[i + 1]) * S;
        g.globalAlpha = (1 - q) * 0.8;
        g.strokeStyle = q < 0.3 ? tint.main : tint.deep;
        g.lineWidth = Math.max(1, S * 0.05 * (1 - q * 0.7) * small);
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
      }
    }
    // body along the flight direction
    let dx = Math.cos(p.angle), dy = Math.sin(p.angle);
    if (tr.n > 1) { const ex = tr.xs[0] - tr.xs[1], ey = tr.ys[0] - tr.ys[1] - (tr.zs[0] - tr.zs[1]); const l = Math.hypot(ex, ey); if (l > 1e-4) { dx = ex / l; dy = ey / l; } }
    const L = S * 0.16 * small;
    g.globalAlpha = 0.9; gput(g, this, sp.glow[tint.g], X - dx * L * 0.6, Y - dy * L * 0.6, S * 0.2 * small);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.strokeStyle = '#D8DEE6'; g.lineWidth = Math.max(2, S * 0.05 * small);
    g.beginPath(); g.moveTo(X - dx * L * 0.5, Y - dy * L * 0.5); g.lineTo(X + dx * L * 0.5, Y + dy * L * 0.5); g.stroke();
    g.strokeStyle = tint === TINTS.missile ? '#FF6A2A' : tint.main; g.lineWidth = Math.max(2, S * 0.05 * small);
    g.beginPath(); g.moveTo(X + dx * L * 0.3, Y + dy * L * 0.3); g.lineTo(X + dx * L * 0.55, Y + dy * L * 0.55); g.stroke();
    g.globalCompositeOperation = 'lighter';
  }

  private sweepTrails(): void {
    for (const [id, t] of this.trails) if (t.seen !== this.frame) { this.trails.delete(id); this.trailPool.push(t); }
  }

  /* ------------------------------------------------------------------ standing lines */

  private end(id: number, x: number, y: number, tower: number, out: { x: number; y: number; z: number }): void {
    if (id >= 0) {
      const e = this.enemyById.get(id);
      out.x = e ? e.x : x; out.y = e ? e.y : y; out.z = this.hitH(e);
      return;
    }
    const t = tower >= 0 ? this.fight.tower(tower) : null;
    if (t && Math.abs(t.x - x) < 0.6 && Math.abs(t.y - y) < 0.6) { this.muzzle(t, out); return; }
    out.x = x; out.y = y; out.z = 0.15;
  }
  private pa = { x: 0, y: 0, z: 0 };
  private pb = { x: 0, y: 0, z: 0 };

  private drawLinks(g: CanvasRenderingContext2D, sp: Sprites): void {
    const F = this.fight, S = this.S, now = this.now;
    if (this.frame % 60 === 0) for (const [id, f] of this.linkSeen) if (f < this.frame - 2) this.linkSeen.delete(id);
    if (!F.links.length) return;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const l of F.links) {
      const t = l.tower >= 0 ? F.tower(l.tower) : null;
      const st = styleOf(l.look, t ? t.weapon : l.kind === 'beam' ? 'beam' : null, l.source);
      const tint = st.tint;
      this.end(l.a, l.x0, l.y0, l.tower, this.pa);
      this.end(l.b, l.x1, l.y1, -1, this.pb);
      const lv = t ? this.tvs.get(t.id) : undefined;
      // from the tower's muzzle: parallel to its barrel (the head aimed the muzzles' centre at the end)
      const fromTower = !!t && !!lv && l.a < 0 && Math.abs(t.x - l.x0) < 0.6 && Math.abs(t.y - l.y0) < 0.6;
      const near = fromTower && (lv!.under === this.frame || ahead(lv!, t!.x, t!.y, this.pb.x, this.pb.y, this.pb.z) < AHEAD);
      if (fromTower && !near && !this.oldBarrels) {
        // onto the barrel's line from the muzzle (as lineShot); a side beam far off it stays where it is
        const ca = Math.cos(lv!.ang), sa = Math.sin(lv!.ang), pa = this.pa, pb = this.pb;
        const off = (pb.x - pa.x) * -sa + ((pb.y - pb.z) - (pa.y - pa.z)) * ca;
        const aimed = lv!.aimedBy === this.frame && this.linkAim.get(t!.id)?.link === l.id;
        if (Math.abs(off) < LAY || aimed) { pb.x += sa * off; pb.y -= ca * off; if (!aimed && Math.abs(off) > this.laid) this.laid = Math.abs(off); }
      }
      const X0 = this.ox + this.pa.x * S, Y0 = this.oy + (this.pa.y - this.pa.z) * S;
      const X1 = this.ox + this.pb.x * S, Y1 = this.oy + (this.pb.y - this.pb.z) * S;
      if (fromTower) {
        const ba = this.barrelAng(lv!);
        if (!this.linkSeen.has(l.id)) this.measure(l.look || l.kind, near, now - lv!.tgT < SWITCHED, ba, X0, Y0, X1, Y1);
        (near || SIDE_LOOKS.has(l.look) ? this.statsFor(l.look, near) : this.heldStats).add(ba, X0, Y0, X1, Y1, 'held ' + (l.look || l.kind));
      }
      this.linkSeen.set(l.id, this.frame);
      const power = Math.max(0, Math.min(1, Math.max(l.power, t ? t.focus : 0)));
      if (lv && lv.el >= 0 && this.el.lvl === 2 && l.kind !== 'tracer') { g.globalAlpha = 0.6 + 0.2 * Math.sin(now * 23 + l.id); gput(g, this, sp.glow[ELEMENT_TINT[lv.el].g], X1, Y1, S * 0.2); }
      switch (l.kind) {
        case 'beam': {
          const tv = t && st.fam === 'p' ? this.tvs.get(t.id) : undefined;
          this.drawBeam(g, sp, l, X0, Y0, X1, Y1, power, tint, st.tint2, tv ? tv.spec : '', tv ? tv.pw : 1);
          break;
        }
        case 'held': {
          const w = Math.max(l.width, 0.06) * S * (0.9 + 0.2 * Math.sin(now * 25 + l.id));
          if (!this.low) { g.globalAlpha = 0.35; g.strokeStyle = tint.deep; g.lineWidth = w * 4; line(g, X0, Y0, X1, Y1); }
          g.globalAlpha = 0.9; g.strokeStyle = tint.main; g.lineWidth = w * 1.5; line(g, X0, Y0, X1, Y1);
          g.globalAlpha = 1; g.strokeStyle = tint.core; g.lineWidth = Math.max(1, w * 0.5); line(g, X0, Y0, X1, Y1);
          gput(g, this, sp.glow[tint.g], X1, Y1, S * 0.35);
          break;
        }
        case 'tracer': {
          g.globalAlpha = 0.7; g.strokeStyle = tint.main; g.lineWidth = Math.max(1, S * 0.012);
          g.setLineDash([S * 0.06, S * 0.05]); g.lineDashOffset = -now * S * 1.5; line(g, X0, Y0, X1, Y1); g.setLineDash([]);
          g.globalAlpha = 0.9; gput(g, this, sp.glow[tint.g], X1, Y1, S * 0.14);
          break;
        }
        case 'link': {
          // the Arc's Network keystone: its links are the weapon: heavier, with a node glow at each end
          const net = st.fam === 'p' && t ? this.tvs.get(t.id)?.spec === 'network' : false;
          const k = net ? 1.7 : 1;
          const step = Math.floor(now / 0.06);
          const n = this.fx.jag(X0, Y0, X1, Y1, l.id * 53 + step * 11, S * 0.07, S * 0.12);
          if (!this.low) this.fx.strokePts(g, n, tint.deep, S * 0.07 * k, 0.3);
          this.fx.strokePts(g, n, tint.main, Math.max(1, S * 0.025 * k), 0.85);
          this.fx.strokePts(g, n, tint.core, Math.max(1, S * 0.01 * k), 0.95);
          g.globalAlpha = 0.8; gput(g, this, sp.glow[tint.g], X0, Y0, S * 0.15 * k); gput(g, this, sp.glow[tint.g], X1, Y1, S * 0.15 * k);
          break;
        }
        default: { // tether: a taut energy cord with pulses running along it
          const w = Math.max(0.03, l.width) * S;
          if (!this.low) { g.globalAlpha = 0.3; g.strokeStyle = tint.deep; g.lineWidth = w * 3; line(g, X0, Y0, X1, Y1); }
          g.globalAlpha = 0.85; g.strokeStyle = tint.main; g.lineWidth = Math.max(1, w * 0.9); line(g, X0, Y0, X1, Y1);
          g.globalAlpha = 0.9; g.strokeStyle = tint.core; g.lineWidth = Math.max(1, w * 0.9);
          g.setLineDash([S * 0.05, S * 0.22]); g.lineDashOffset = -now * S * 1.2; line(g, X0, Y0, X1, Y1); g.setLineDash([]);
          g.globalAlpha = 0.7; gput(g, this, sp.glow[tint.g], X0, Y0, S * 0.13); gput(g, this, sp.glow[tint.g], X1, Y1, S * 0.13);
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  private drawBeam(g: CanvasRenderingContext2D, sp: Sprites, l: LinkView, X0: number, Y0: number, X1: number, Y1: number, power: number, tint: Tint, tint2: Tint, spec: string, pw: number): void {
    const S = this.S, now = this.now;
    const fl = 0.92 + 0.08 * Math.sin(now * 47 + l.id * 1.7);
    // Focused Laser: white-hot and tight, heat rings blooming at the target as focus climbs; Sweeping Laser: a
    // broad beam, its fan of side beams thinner; Pulsed Laser: only a faint guide line (its pulses are bolts)
    const fan = l.look === 'beam.sweepingLaser';
    const wk = (spec === 'focus' ? 0.85 : spec === 'sweep' ? (fan ? 0.6 : 1.35) : spec === 'pulse' ? 0.35 : 1) * Math.min(1.3, pw) / pw;
    if (spec === 'focus') tint = TINTS.focus;
    const w = S * (Math.max(0.03, l.width * 0.5) + 0.06 * power) * fl * wk * pw;
    if (!this.low) { g.globalAlpha = (0.28 + 0.15 * power) * (spec === 'pulse' ? 0.4 : 1); g.strokeStyle = tint.deep; g.lineWidth = w * 4.2; line(g, X0, Y0, X1, Y1); }
    g.globalAlpha = spec === 'pulse' ? 0.4 : 0.9; g.strokeStyle = tint.main; g.lineWidth = w * 1.7; line(g, X0, Y0, X1, Y1);
    g.globalAlpha = 1; g.strokeStyle = tint.core; g.lineWidth = Math.max(1, w * (spec === 'focus' ? 0.95 : 0.7)); line(g, X0, Y0, X1, Y1);
    if (spec === 'focus' && power > 0.2) {
      for (let k = 0; k < 2; k++) {
        const q = (now * 1.6 + k * 0.5) % 1;
        g.globalAlpha = (1 - q) * power * 0.9; g.strokeStyle = tint.main; g.lineWidth = Math.max(1, S * 0.02);
        g.beginPath(); g.ellipse(X1, Y1, S * (0.12 + 0.35 * q), S * (0.08 + 0.25 * q), 0, 0, TAU); g.stroke();
      }
    }
    // energy running down the beam
    if (!this.low) {
      g.globalAlpha = 0.55; g.strokeStyle = tint2 !== tint ? tint2.main : tint.core; g.lineWidth = Math.max(1, w * 1.1);
      g.setLineDash([S * 0.08, S * 0.2]); g.lineDashOffset = -now * S * 6; line(g, X0, Y0, X1, Y1); g.setLineDash([]);
    }
    g.globalAlpha = 0.95; gput(g, this, sp.glow[tint.g], X0, Y0, S * (0.18 + 0.12 * power));
    g.globalAlpha = fl; gput(g, this, sp.glow[tint.g], X1, Y1, S * (0.26 + 0.28 * power));
    if (!this.low && this.rnd() < 0.5 + power * 0.5) {
      const dx = X1 - X0, dy = Y1 - Y0, L = Math.hypot(dx, dy) || 1;
      const ang = Math.atan2(-dy / L, -dx / L);
      this.parts.burst(1, tint.g, (X1 - this.ox) / S, (Y1 - this.oy) / S + this.pb.z, this.pb.z, 2.2, ang, 1.1, this.rnd, P_SPARK, 0.25, 0.8);
    }
  }

  /* ------------------------------------------------------------------ bars and badges */

  private drawBars(g: CanvasRenderingContext2D): void {
    const S = this.S;
    // bars only on damaged enemies, thin. In a crowd (more than 40 alive): elites, champions and the boss, and of
    // the ordinary ones only the 6 most advanced (the ones about to reach the gate), never a striped block.
    const crowd = this.crowd > 40;
    const bh = Math.max(2, Math.round(S * 0.042));
    if (crowd) this.markFront();
    for (const e of this.fight.enemies) {
      if (!e.alive) continue;
      const boss = e.rank === 'boss', champ = e.rank === 'champion';
      const hurt = e.hp < e.maxHp - 1e-6 || (e.maxShield > 0 && e.shield < e.maxShield);
      const icons = e.status & (ST_EXPOSED | ST_SHREDDED);
      if (!hurt && !boss && !champ) continue;
      if (crowd && e.rank === 'normal' && !this.isFront(e.id)) continue;
      if (!hurt && !icons && !boss && !champ) continue;
      const u = this.unitOf(e);
      const X = this.ox + e.x * S, Y = this.oy + e.y * S;
      const w = Math.round(S * (boss ? 1.3 : champ ? 0.9 : e.rank === 'elite' ? 0.6 : 0.48));
      const h = boss ? bh + 3 : champ ? bh + 1 : bh;
      const x0 = Math.round(X - w / 2), y0 = Math.round(Y - u.h * 2 * S - S * 0.14 - h);
      const q = Math.max(0, Math.min(1, e.hp / e.maxHp));
      // the lag chunk: white, catching up
      let lag = this.hpLag.get(e.id);
      if (lag === undefined || lag < q) lag = q;
      lag = Math.max(q, lag - 0.9 * (1 / 60));
      this.hpLag.set(e.id, lag);
      if (hurt || boss || champ) {
        g.fillStyle = boss || champ ? '#3A2A08' : '#05080E';
        g.fillRect(x0 - 1, y0 - 1, w + 2, h + 2);
        g.fillStyle = '#20262E'; g.fillRect(x0, y0, w, h);
        if (lag > q) { g.fillStyle = '#F4E6D0'; g.fillRect(x0 + Math.round(w * q), y0, Math.round(w * (lag - q)), h); }
        g.fillStyle = q > 0.5 ? '#62E36C' : q > 0.25 ? '#F2C83A' : '#FF4A3A';
        g.fillRect(x0, y0, Math.round(w * q), h);
        if (boss || champ) {
          g.strokeStyle = boss ? '#FFB13A' : '#FFD45A'; g.lineWidth = Math.max(1, Math.round(S * 0.012));
          g.strokeRect(x0 - 1.5, y0 - 1.5, w + 3, h + 3);
          // a crown of chevrons: rank as a shape
          g.fillStyle = g.strokeStyle;
          const cx = x0 + w / 2, cy = y0 - S * 0.06, k = S * 0.05;
          for (let i = boss ? -1 : 0; i <= (boss ? 1 : 0); i++) {
            const ox = cx + i * k * 1.6;
            g.beginPath(); g.moveTo(ox - k * 0.7, cy); g.lineTo(ox, cy - k); g.lineTo(ox + k * 0.7, cy); g.closePath(); g.fill();
          }
        }
      }
      if (e.maxShield > 0 && e.shield > 0) {
        const s = Math.min(1, e.shield / e.maxShield);
        g.fillStyle = '#05080E'; g.fillRect(x0 - 1, y0 - 4, w + 2, 4);
        g.fillStyle = '#9FE4FF'; g.fillRect(x0, y0 - 3, Math.round(w * s), 2);
      }
      if (icons) {
        let ix = x0 - Math.round(S * 0.1);
        const iy = y0 + h / 2;
        const k = S * 0.055;
        if (e.status & ST_EXPOSED) {
          // two down chevrons: takes more damage
          g.strokeStyle = '#FFB13A'; g.lineWidth = Math.max(1.5, S * 0.02);
          g.beginPath(); g.moveTo(ix - k, iy - k); g.lineTo(ix, iy); g.lineTo(ix + k, iy - k);
          g.moveTo(ix - k, iy); g.lineTo(ix, iy + k); g.lineTo(ix + k, iy); g.stroke();
          ix -= Math.round(S * 0.13);
        }
        if (e.status & ST_SHREDDED) {
          // a cracked plate: armour reduced
          g.fillStyle = '#C8D2DE';
          g.beginPath(); g.moveTo(ix - k, iy - k); g.lineTo(ix + k, iy - k); g.lineTo(ix + k * 0.8, iy + k * 0.4); g.lineTo(ix, iy + k); g.lineTo(ix - k * 0.8, iy + k * 0.4); g.closePath(); g.fill();
          g.strokeStyle = '#1A2230'; g.lineWidth = Math.max(1, S * 0.012);
          g.beginPath(); g.moveTo(ix - k * 0.2, iy - k); g.lineTo(ix + k * 0.15, iy - k * 0.2); g.lineTo(ix - k * 0.15, iy + k * 0.3); g.lineTo(ix + k * 0.1, iy + k * 0.8); g.stroke();
        }
      }
    }
    if (this.frame % 120 === 0 && this.plasmaLit.size > 300) this.plasmaLit.clear();
    if (this.frame % 120 === 0 && this.hpLag.size > 600) {
      for (const id of this.hpLag.keys()) if (!this.enemyById.has(id)) this.hpLag.delete(id);
    }
  }

  /** Alive enemies this frame. */
  crowd = 0;
  private frontId = new Int32Array(6);
  private frontD = new Float32Array(6);
  /** The 6 most advanced damaged ordinary enemies (partial selection, no sort, no allocation). */
  private markFront(): void {
    this.frontId.fill(-1); this.frontD.fill(-1);
    for (const e of this.fight.enemies) {
      if (!e.alive || e.rank !== 'normal' || e.hp >= e.maxHp) continue;
      let k = -1, lo = Infinity;
      for (let i = 0; i < 6; i++) if (this.frontD[i] < lo) { lo = this.frontD[i]; k = i; }
      if (e.d > lo) { this.frontD[k] = e.d; this.frontId[k] = e.id; }
    }
  }
  private isFront(id: number): boolean { for (let i = 0; i < 6; i++) if (this.frontId[i] === id) return true; return false; }

  private drawTowerHud(g: CanvasRenderingContext2D, sp: Sprites): void {
    const S = this.S, now = this.now;
    for (const t of this.fight.towers) {
      const v = this.tvs.get(t.id);
      if (!v || !v.look) continue;
      const gx = this.ox + t.x * S, gy = this.oy + t.y * S - v.lift * S * 0.08;
      // spin-up: heat at the muzzles and a turning blur ring
      if (t.spin > 0.02 || t.activity === 'charging') {
        const tint = styleOf('', t.weapon).tint;
        g.globalCompositeOperation = 'lighter';
        for (let b = 0; b < v.nb; b++) {
          const mx = gx + v.mxs[b], my = gy + v.mys[b];
          if (t.spin > 0.02) {
            g.globalAlpha = 0.25 + 0.5 * t.spin; gput(g, this, sp.halo[TINTS.bullet.g], mx, my, S * (0.08 + 0.12 * t.spin));
            g.globalAlpha = 0.7 * t.spin; g.strokeStyle = TINTS.bullet.core; g.lineWidth = Math.max(1, S * 0.012);
            const a0 = now * (6 + 30 * t.spin);
            for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(mx, my, S * 0.06, a0 + k * TAU / 3, a0 + k * TAU / 3 + 0.9); g.stroke(); }
          } else {
            g.globalAlpha = 0.4 + 0.3 * Math.sin(now * 10); gput(g, this, sp.glow[tint.g], mx, my, S * 0.16);
          }
        }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      }
      // Plasma: its muzzle glows rose; the Lance gathers its heavy shot there (its charge is the progress to the next)
      if (t.weapon === 'plasma') this.plasmaMuzzle(g, sp, t, v, gx, gy);
      // a stored charge: a ring round the base filling up
      else if (t.charge > 0.01) {
        const R = S * 0.5;
        g.globalAlpha = 0.5; g.strokeStyle = '#10202C'; g.lineWidth = Math.max(2, S * 0.04);
        g.beginPath(); g.arc(gx, gy, R, 0, TAU); g.stroke();
        g.globalAlpha = 1; g.strokeStyle = t.charge >= 0.999 ? '#F2FFFF' : '#5CE8FF'; g.lineWidth = Math.max(2, S * 0.03);
        g.beginPath(); g.arc(gx, gy, R, -Math.PI / 2, -Math.PI / 2 + Math.min(1, t.charge) * TAU); g.stroke();
      }
      // counter pips
      if (t.pipsMax > 0) {
        const n = Math.min(12, t.pipsMax), r = Math.max(2, S * 0.03);
        const span = Math.min(Math.PI * 0.8, n * 0.16);
        for (let i = 0; i < n; i++) {
          const a = Math.PI / 2 - span / 2 + (n === 1 ? span / 2 : (i * span) / (n - 1));
          const x = gx - Math.cos(a) * S * 0.44, y = gy + Math.sin(a) * S * 0.36;
          g.fillStyle = '#05080E'; g.beginPath(); g.arc(x, y, r + 1, 0, TAU); g.fill();
          g.fillStyle = i < t.pips ? '#FFD45A' : '#3A4452'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
        }
      }
    }
  }

  /** This frame's tabs (device px): the cell, its centre x and bottom y, the pointer's x and tip y, colour, pop. */
  private tabs: { cell: Cell; x: number; y: number; px: number; tip: number; el: number; s: number }[] = [];
  private tabN = 0;
  private tabAdd(cell: Cell, x: number, y: number, tip: number, el: number, s: number): void {
    let q = this.tabs[this.tabN];
    if (!q) { q = { cell, x, y, px: x, tip, el, s }; this.tabs.push(q); }
    else { q.cell = cell; q.x = x; q.y = y; q.px = x; q.tip = tip; q.el = el; q.s = s; }
    this.tabN++;
  }
  /** Push apart tabs that share a row and overlap (sorted by x; a few passes of halving each overlap). */
  private tabSpread(k: number): void {
    const n = this.tabN, L = this.tabs;
    if (n < 2) return;
    const live = L.slice(0, n).sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 0; i < n; i++) L[i] = live[i];
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (let i = 1; i < n; i++) {
        const a = L[i - 1], b = L[i];
        if (Math.abs(a.y - b.y) > 4 * k) continue;
        const over = a.x + a.cell.bw / 2 + k - (b.x - b.cell.bw / 2);
        if (over > 0.5) { a.x -= over / 2; b.x += over / 2; moved = true; }
      }
      if (!moved) break;
      for (let i = 1; i < n; i++) if (Math.abs(L[i - 1].y - L[i].y) <= 4 * k && L[i].x < L[i - 1].x) { const t = L[i - 1]; L[i - 1] = L[i]; L[i] = t; }
    }
  }

  /** The screen offset of this frame's transform (shake, and the lift as a negative y), device px. */
  private shx = 0;
  private shy = 0;

  /** The marks of 2.1, in one pass after every tower, in screen space at CSS px sizes (the same at every zoom):
   *  the level pill (front right), the element mark (front left), the gold tab for weapon points (a star when a
   *  choice can be paid), the element tab, the dashed "element ready" gem; a new tab and a level-up pop once. */
  private drawMarks(g: CanvasRenderingContext2D): void {
    const S = this.S, z = this.zoom, k = this.dpr, now = this.now, art = this.markArt, src = this.markSrc;
    const calm = reducedMotion();
    art.begin(k);
    // the stack of pill, pointer and tab fits one row pitch (small tiles: a shorter stack, the text stays 11 px)
    const st = stackFor((S * z) / k);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const cx = this.camX + this.shx, cy = this.camY + this.shy;
    const W = this.W, H = this.H, pad = 40 * k;
    const towers = this.fight.towers;
    this.tabN = 0;
    // pass 1: what each tower shows, its pops, and its tabs (all tabs first: a tab never covers any pill)
    for (const t of towers) {
      const v = this.tvs.get(t.id);
      if (!v || !v.look) continue;
      // the source is asked again only when the tower changed (or every half second)
      if (src && (v.ndB !== t.build || v.ndS !== t.sheet || v.ndL !== t.level || v.ndP !== t.pointsFree || now - v.ndT > 0.5 || !v.nd)) {
        try { v.nd = src(t); } catch { v.nd = null; }
        v.ndB = t.build; v.ndS = t.sheet; v.ndL = t.level; v.ndP = t.pointsFree; v.ndT = now;
      }
      const plan = markPlan(src ? v.nd : null, t.pointsFree, v.el >= 0);
      // pops: the first sight of a tower only records what it shows
      if (v.mLv >= 0 && t.level > v.mLv) v.mLvT = now;
      if (v.mGold === 0 && plan.gold > 0) v.mGoldT = now;
      if (v.mEl === 0 && plan.el > 0) v.mElT = now;
      if (v.mGem === 0 && plan.gem) v.mGemT = now;
      v.mLv = t.level; v.mGold = plan.gold; v.mEl = plan.el; v.mGem = plan.gem ? 1 : 0;
      if (!plan.gold && !plan.el) continue;
      const gx = this.ox + t.x * S, gy = this.oy + t.y * S - v.lift * S * 0.08;
      let px = (gx + S * 0.3 * v.grow) * z + cx, ex = (gx - S * 0.3 * v.grow) * z + cx;
      const my = (gy + S * 0.3) * z + cy;
      if (px < -pad || ex > W + pad || my < -pad || my > H + pad) continue;
      const tip = my - (st.pillH / 2) * k, base = tip - st.pointer * k;
      if (plan.el > 0) this.tabAdd(art.tab(plan.el, false, v.el, st), ex, base, tip, v.el, calm ? 1 : popScale(now - v.mElT));
      if (plan.gold > 0) this.tabAdd(art.tab(plan.gold, plan.star, -1, st), px, base, tip, -1, calm ? 1 : popScale(now - v.mGoldT));
    }
    // tabs on one row never cover each other: pushed apart sideways (their pointers stay on their pills)
    this.tabSpread(k);
    const L = this.tabs;
    for (let i = 0; i < this.tabN; i++) {
      const q = L[i];
      if (st.pointer > 0) art.put(g, art.pointer(q.el, st.pointer), q.px, q.tip, q.s);
      art.put(g, q.cell, q.x, q.y, q.s);
    }
    // pass 2: the element marks and the gems; pass 3: the pills over everything (a level is never covered)
    for (let pass = 2; pass <= 3; pass++) {
      for (const t of towers) {
        const v = this.tvs.get(t.id);
        if (!v || !v.look) continue;
        if (pass === 2 && v.el < 0 && v.mGem !== 1) continue;
        const gx = this.ox + t.x * S, gy = this.oy + t.y * S - v.lift * S * 0.08;
        const px = (gx + S * 0.3 * v.grow) * z + cx, ex = (gx - S * 0.3 * v.grow) * z + cx, my = (gy + S * 0.3) * z + cy;
        if (px < -pad || ex > W + pad || my < -pad || my > H + pad) continue;
        if (pass === 3) {
          const rim: Rim = t.sheet.synergy ? 2 : t.build.secondary ? 1 : 0;
          art.put(g, art.pill(LEVEL_TEXT[t.level] ?? String(t.level), rim, !!(t.sheet.spec || t.sheet.synergy), st.pillH), px, my, calm ? 1 : popScale(now - v.mLvT));
        } else if (v.el >= 0) art.put(g, art.element(v.el, st.pillH), ex, my);
        else {
          g.globalAlpha = calm ? 1 : blinkAlpha(now + t.id * 0.17);
          art.put(g, art.gem(st.pillH), ex, my, calm ? 1 : popScale(now - v.mGemT));
          g.globalAlpha = 1;
        }
      }
    }
    g.setTransform(z, 0, 0, z, cx, cy);
  }

  /** A Plasma tower's muzzle: a faint rose glow breathing (not in reduced effects nor on a crowded board), and the
   *  Lance's gathering glow that swells over the last quarter second before each heavy shot. */
  private plasmaMuzzle(g: CanvasRenderingContext2D, sp: Sprites, t: TowerView, v: TV, gx: number, gy: number): void {
    const L = v.look;
    if (!L) return;
    if (!v.nb) return;
    const S = this.S, b = v.barrel % v.nb, mx = gx + v.mxs[b], my = gy + v.mys[b];
    const tint = TINTS.plasma;
    g.globalCompositeOperation = 'lighter';
    if (v.spec === 'heavy' && t.charge > 0) {
      const rate = Math.max(0.2, t.sheet.stats.rate ?? 0.9);
      const win = Math.min(0.6, 0.25 * rate); // a quarter second, as a share of the time between shots
      const q = Math.min(1, Math.max(0, (t.charge - (1 - win)) / win));
      if (q > 0) {
        g.globalAlpha = 0.6 + 0.4 * q; gput(g, this, sp.halo[tint.g], mx, my, S * (0.15 + 0.35 * q) * v.grow);
        g.globalAlpha = 0.95; gput(g, this, sp.glow[tint.g], mx, my, S * (0.08 + 0.26 * q) * v.grow);
      }
    }
    if (this.el.lvl > 0 && this.fight.towers.length <= 20) {
      g.globalAlpha = 0.3 + 0.12 * Math.sin(this.now * 3 + t.id);
      gput(g, this, sp.glow[tint.g], mx, my, S * 0.1 * v.grow);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  private drawSelection(g: CanvasRenderingContext2D): void {
    if (this.selected == null) return;
    const t = this.fight.tower(this.selected);
    if (!t || t.target < 0) return;
    const e = this.enemyById.get(t.target);
    if (!e || !e.alive) return;
    const S = this.S;
    this.muzzle(t, this.pa);
    const v = this.tvs.get(t.id);
    const X0 = this.ox + this.pa.x * S, Y0 = this.oy + (this.pa.y - this.pa.z) * S - (v ? v.lift * S * 0.08 : 0);
    const h = this.hitH(e);
    const X1 = this.ox + e.x * S, Y1 = this.oy + (e.y - h) * S;
    g.globalAlpha = 0.75; g.strokeStyle = '#9FF2FF'; g.lineWidth = Math.max(1, S * 0.014);
    g.setLineDash([S * 0.08, S * 0.08]); g.lineDashOffset = -this.now * S * 0.6;
    line(g, X0, Y0, X1, Y1); g.setLineDash([]);
    const r = S * 0.26;
    g.globalAlpha = 0.95; g.lineWidth = Math.max(1.5, S * 0.022);
    g.beginPath();
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + this.now; g.moveTo(X1 + Math.cos(a) * r, Y1 + Math.sin(a) * r); g.lineTo(X1 + Math.cos(a) * r * 0.55, Y1 + Math.sin(a) * r * 0.55); }
    g.stroke();
    g.globalAlpha = 1;
  }

  private drawGhost(g: CanvasRenderingContext2D): void {
    const gh = this.ghostSpec;
    if (!gh) return;
    const S = this.S;
    const L = this.towerArt.get(gh.weapon, null, null, S);
    const gx = this.ox + (gh.c + 0.5) * S, gy = this.oy + (gh.r + 0.5) * S;
    const f = 3;
    g.globalAlpha = gh.ok ? 0.75 : 0.4;
    blit(g, L.shadows[f], gx, gy);
    if (L.base) blit(g, L.base, gx, gy);
    blit(g, L.heads[f], gx, gy);
    g.globalAlpha = 1;
    if (!gh.ok) {
      const k = S * 0.18;
      g.strokeStyle = '#FF4A4A'; g.lineWidth = Math.max(2, S * 0.05); g.lineCap = 'round';
      g.beginPath(); g.moveTo(gx - k, gy - k); g.lineTo(gx + k, gy + k); g.moveTo(gx + k, gy - k); g.lineTo(gx - k, gy + k); g.stroke();
    }
  }

  private drawWarn(g: CanvasRenderingContext2D): void {
    const a = this.now - this.warnT;
    if (a > 1.2 || a < 0) return;
    const f = (1 - a / 1.2) * (this.warnBoss ? 0.55 : 0.35);
    // four edge bands stretched from one small baked gradient (a full-screen gradient costs too much fill)
    const W = this.W, H = this.H, e = Math.round(Math.min(W, H) * 0.14);
    if (!this.warnBand) {
      const c = makeCanvas(256, 256, true), q = c.getContext('2d')!;
      const band = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
        const gr = q.createLinearGradient(x0, y0, x1, y1);
        gr.addColorStop(0, 'rgba(255,30,20,0.9)'); gr.addColorStop(0.35, 'rgba(255,30,20,0.35)'); gr.addColorStop(1, 'rgba(255,30,20,0)');
        q.fillStyle = gr; q.fillRect(rx, ry, rw, rh);
      };
      band(0, 0, 0, 64, 0, 0, 256, 64);        // top: strong at the top edge
      band(0, 128, 0, 64, 0, 64, 256, 64);     // bottom: strong at the bottom edge
      band(0, 0, 64, 0, 0, 128, 64, 128);      // left: strong at the left edge
      band(128, 0, 64, 0, 64, 128, 64, 128);   // right: strong at the right edge
      this.warnBand = c;
    }
    const b = this.warnBand;
    g.globalAlpha = f;
    // top and bottom: the band as baked (opaque edge at y = 0); left and right: from the band's side copy
    g.drawImage(b, 0, 0, 256, 64, 0, 0, W, e);
    g.drawImage(b, 0, 64, 256, 64, 0, H - e, W, e);
    g.drawImage(b, 0, 128, 64, 128, 0, 0, e, H);
    g.drawImage(b, 64, 128, 64, 128, W - e, 0, e, H);
    g.globalAlpha = 1;
  }
  private warnBand: HTMLCanvasElement | null = null;

  weaponOf(tower: number): WeaponId | null {
    if (tower < 0) return null;
    const t = this.fight.tower(tower);
    return t ? t.weapon : null;
  }

  /** Particle helpers for the router. */
  sparks(n: number, tint: Tint, x: number, y: number, z: number, speed: number, ang: number, spread: number, life = 0.3): void {
    if (this.low) n = Math.ceil(n / 3);
    this.parts.burst(n, tint.g, x, y, z, speed, ang, spread, this.rnd, P_SPARK, life, 1);
  }
  smoke(n: number, x: number, y: number, z: number, size: number, dark = false): void {
    if (this.low || this.parts.smokes > 110) return;
    this.parts.smokes += n;
    for (let i = 0; i < n; i++) this.parts.emit(dark ? P_SMOKE_DARK : P_SMOKE, 0, x + (this.rnd() - 0.5) * size * 0.4, y + (this.rnd() - 0.5) * size * 0.4, z + this.rnd() * 0.1, (this.rnd() - 0.5) * 0.6, (this.rnd() - 0.5) * 0.6, 0.3 + this.rnd() * 0.3, 0.8 + this.rnd() * 0.6, size * (0.8 + this.rnd() * 0.5));
  }
}

let rmq: MediaQueryList | null | undefined;
/** The player asked for less motion (no pops, no blink, the lift at once). */
function reducedMotion(): boolean {
  if (rmq === undefined) rmq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  return !!rmq && rmq.matches;
}

const LEVEL_TEXT: string[] = Array.from({ length: 101 }, (_, i) => String(i));

function facing(dx: number, dy: number, n: number): number {
  const a = Math.atan2(dy, dx);
  return ((Math.round((a / TAU) * n) % n) + n) % n;
}

function line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
}


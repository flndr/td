// Daylight effects state: pooled, capped, allocation-free after construction. Pure data + update;
// SpriteRenderer draws it (fxdraw.ts). Everything is a small physical thing (pebbles, arrows, shells,
// smoke, dust, debris, coins) or a short bright mark with a dark edge, so it reads on bright ground.
// The old additive neon glows are gone.
//
// Ground positions are in tiles; z is height above the ground in tiles (screen y = y - z).
import type { AgeIx, Enemy, FxApi, Machine, MachineEvent, ShotLook, TextKind, Tower, TowerEvent, TowerId } from '../types';
import type { Family } from '../art/manifest';
import { fmt } from '../config';
import { ABILITY_LOOK, FAMILY_DEFAULT, V_RING, V_CONTRACT, V_BURST, V_FAN, V_STRIKE, V_CLOUD, V_SHOVE, V_LINE, V_CHAIN, V_RIPPLE,
  V_COINS, V_RETICLE, V_FREEZE, V_WAVE, V_STAR, V_FLARE, V_DART, V_GOLD, V_JOLT, V_THUNDERHEAD,
  V_CRACK, V_CARPET, V_CRATER, V_IMPACT, V_BIGRING, V_TOXFLASH, V_GLOW, V_THROW, V_SPLIT, V_THICK, V_SWEEP, V_DUSTRING, V_COINFLY,
  V_SIGHT, V_KILLSHOT, V_POP, V_THREADS } from './abilityfx';
import {
  shotProj, towerAge, towerFamily, enemyAge, enemyUnit, clampAge, ROLE, FAMILY_IX, type ProjKind,
} from './vtypes';

export const MAX_P = 900;
export const MAX_PROJ = 200;
export const MAX_BEAMS = 96; // Call to Arms threads one line per tower
export const MAX_BOLTS = 128; // a Storm Tree shot sends ~25 polylines; the renderer batches them by style
export const BOLT_PTS = 16;
export const MAX_RINGS = 64;
export const MAX_TEXTS = 60;
export const MAX_SELLS = 12;
export const MAX_LATER = 32;

// particle kinds
export const K_PUFF = 0;   // soft smoke / dust / mist / gas ball, grows and fades (colour = PUFF_*)
export const K_FIRE = 1;   // fireball core, grows fast, fades through orange
export const K_FLASH = 2;  // muzzle flash star, very short (colour = FLASH_*)
export const K_SPARK = 3;  // short velocity-aligned streak (colour = SPARK_*)
export const K_CHUNK = 4;  // debris chunk with gravity and a bounce (colour = CHUNK_*)
export const K_COIN = 5;   // gold coin with gravity, spins
export const K_SHARD = 6;  // ice crystal shard with gravity
export const K_BUBBLE = 7; // poison bubble rising
export const K_SCORCH = 8; // ground decal (colour = SCORCH_*), drawn on the ground layer
export const K_GLINT = 9;  // twinkle star (colour = GLINT_*)
export const K_RETICLE = 10; // target reticle closing in (colour 0 white, 1 role-less mint)
export const K_CROSS = 11;   // small green healing cross rising (Mender heals)

export const PUFF_SMOKE = 0, PUFF_DARK = 1, PUFF_DUST = 2, PUFF_WHITE = 3, PUFF_GAS = 4, PUFF_FROST = 5, PUFF_TAR = 6;
export const NPUFF = 7;
export const FLASH_FIRE = 0, FLASH_CYAN = 1, FLASH_WHITE = 2;
export const SPARK_HOT = 0, SPARK_ICE = 1, SPARK_VIOLET = 2, SPARK_GOLD = 3, SPARK_GREEN = 4, SPARK_WHITE = 5;
export const CHUNK_DIRT = 0, CHUNK_STONE = 1, CHUNK_RED = 2, CHUNK_METAL = 3, CHUNK_WOOD = 4, CHUNK_DARKRED = 5;
export const SCORCH_BURN = 0, SCORCH_STAIN = 1, SCORCH_GOO = 2;
export const GLINT_GOLD = 0, GLINT_WHITE = 1, GLINT_CYAN = 2;

// projectile kinds (index into PROJ_KINDS)
export const PROJ_KINDS: readonly ProjKind[] = [
  'pebble', 'arrow', 'bolt', 'bullet', 'laser', 'boulder', 'stone', 'cannonball', 'shell', 'plasma',
  'gourd', 'flask', 'vial', 'canister', 'nanite',
];
const PROJ_IX: Record<ProjKind, number> = {} as Record<ProjKind, number>;
PROJ_KINDS.forEach((k, i) => { PROJ_IX[k] = i; });
export { PROJ_IX };

// beam styles
export const BEAM_CONTRAIL = 0; // supersonic round: white smoke line that lingers
export const BEAM_LASER = 1;    // bright line with a white core and a dark edge
export const BEAM_RAIL = 2;     // future rail lance: wide mint beam
export const BEAM_COLOR = 3;    // ability line in a ring colour (bCol indexes ringCols)

// ring styles
export const RING_SHOCK = 0;   // dust shock ring on the ground (blasts, boss steps)
export const RING_PULSE = 1;   // coloured pulse ring (snare, heal), colour index into ringCols
export const RING_SELECT = 2;  // bright white ring (tower placed / upgraded)
export const RING_IN = 3;      // ring closing inward, colour index into ringCols

/** Lookups the renderer provides (bound in its constructor). */
export interface FxHost {
  /** Tower whose centre is at (x, y) (shots start there), or null. On a machine's tile with several modules:
   *  the module of family `fam` (else `fam2`) when it has one, else its main module. */
  towerAt(x: number, y: number, fam?: string, fam2?: string): Tower | null;
  /** Muzzle of a tower's current facing: out[0], out[2] = the ground point under it relative to the tower
   *  centre (tiles), out[1] = its height above that ground point (tiles, up positive). */
  muzzle(t: Tower, out: Float32Array): void;
  /** The world's age right now. */
  worldAge(): AgeIx;
  /** Towers on the board (for effects that reach every tower). */
  towers(): readonly Tower[];
}

export interface TowerFxState {
  fire: number; place: number; upgrade: number; age: number; barrel: number;
  /** Direct shots: time of the last one, smoothed gap between shots (s), and where the last one went. */
  shot: number; gap: number; ex: number; ey: number; kind: number;
  /** 1 while the tower fires faster than STREAM_RATE: the renderer draws a continuous stream. */
  stream: number;
}
/** A tower shooting faster than this many shots a second is drawn as a continuous stream. */
export const STREAM_RATE = 12;
export interface SellFx { alive: boolean; t: number; x: number; y: number; type: TowerId; age: number; angle: number }

let seed = 987654321;
function rnd(): number {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

const GRAV = 9; // tiles / s^2 for falling bits (the board is seen from high above; this looks right)

export class DayFx implements FxApi {
  time = 0;
  low = false;
  host: FxHost | null = null;

  // ---- particles (SoA) ----
  pAlive = new Uint8Array(MAX_P); pKind = new Uint8Array(MAX_P); pCol = new Uint8Array(MAX_P);
  px = new Float32Array(MAX_P); py = new Float32Array(MAX_P); pz = new Float32Array(MAX_P);
  pvx = new Float32Array(MAX_P); pvy = new Float32Array(MAX_P); pvz = new Float32Array(MAX_P);
  pLife = new Float32Array(MAX_P); pMax = new Float32Array(MAX_P);
  pSize = new Float32Array(MAX_P); pGrow = new Float32Array(MAX_P); pDrag = new Float32Array(MAX_P);
  private pCur = 0;
  pCount = 0;

  // ---- projectiles: ground start/end, heights, flight ----
  jAlive = new Uint8Array(MAX_PROJ); jKind = new Uint8Array(MAX_PROJ);
  jx0 = new Float32Array(MAX_PROJ); jy0 = new Float32Array(MAX_PROJ); jz0 = new Float32Array(MAX_PROJ);
  jx1 = new Float32Array(MAX_PROJ); jy1 = new Float32Array(MAX_PROJ); jz1 = new Float32Array(MAX_PROJ);
  jT = new Float32Array(MAX_PROJ); jDur = new Float32Array(MAX_PROJ); jArc = new Float32Array(MAX_PROJ);
  private jCur = 0;

  // ---- beams ----
  bAlive = new Uint8Array(MAX_BEAMS); bStyle = new Uint8Array(MAX_BEAMS); bCol = new Uint8Array(MAX_BEAMS);
  bx0 = new Float32Array(MAX_BEAMS); by0 = new Float32Array(MAX_BEAMS); bz0 = new Float32Array(MAX_BEAMS);
  bx1 = new Float32Array(MAX_BEAMS); by1 = new Float32Array(MAX_BEAMS);
  bW = new Float32Array(MAX_BEAMS); bLife = new Float32Array(MAX_BEAMS); bMax = new Float32Array(MAX_BEAMS);
  private bCur = 0;

  // ---- lightning ----
  lAlive = new Uint8Array(MAX_BOLTS); lN = new Uint8Array(MAX_BOLTS); lStyle = new Uint8Array(MAX_BOLTS);
  lLife = new Float32Array(MAX_BOLTS); lMax = new Float32Array(MAX_BOLTS); lSeed = new Uint16Array(MAX_BOLTS);
  lPts = new Float32Array(MAX_BOLTS * BOLT_PTS * 2);
  lZ0 = new Float32Array(MAX_BOLTS);
  private lCur = 0;

  // ---- rings ----
  rAlive = new Uint8Array(MAX_RINGS); rStyle = new Uint8Array(MAX_RINGS); rCol = new Uint8Array(MAX_RINGS);
  rx = new Float32Array(MAX_RINGS); ry = new Float32Array(MAX_RINGS);
  rR = new Float32Array(MAX_RINGS); rLife = new Float32Array(MAX_RINGS); rMax = new Float32Array(MAX_RINGS);
  private rCur = 0;
  /** Colour strings of RING_PULSE rings, registered on first use (few distinct values). */
  ringCols: string[] = [];
  private ringIx = new Map<string, number>();

  // ---- floating texts ----
  xAlive = new Uint8Array(MAX_TEXTS);
  xx = new Float32Array(MAX_TEXTS); xy = new Float32Array(MAX_TEXTS);
  xLife = new Float32Array(MAX_TEXTS); xMax = new Float32Array(MAX_TEXTS);
  xStr: string[] = new Array(MAX_TEXTS).fill('');
  xKind: TextKind[] = new Array(MAX_TEXTS).fill('dmg');
  xColor: string[] = new Array(MAX_TEXTS).fill('');
  /** Damage numbers: where the first hit landed, the summed value (NaN if the text was not a number), how many
   *  hits were merged into it, and its drawing scale. */
  xAx = new Float32Array(MAX_TEXTS); xAy = new Float32Array(MAX_TEXTS);
  xVal = new Float64Array(MAX_TEXTS); xN = new Uint16Array(MAX_TEXTS); xScale = new Float32Array(MAX_TEXTS).fill(1);
  private xCur = 0;

  // ---- towers ----
  towers = new Map<number, TowerFxState>();
  sells: SellFx[] = [];
  private sCur = 0;

  /** How busy the effects are, 0..1 (live particles over the pool); the renderer fades smoke and beams with it. */
  load = 0;
  /** Particle-count factor for new bursts: 1 when calm, down to 0.35 when the pool is crowded. */
  thin = 1;

  shakeAmt = 0;
  leakFlash = 0;
  bossFlash = 0;

  /** World-age change announced by the simulation (consumed by the renderer, which starts the sweep). */
  ageEvent = -1;

  private mz = new Float32Array(3);

  constructor() {
    for (let i = 0; i < MAX_SELLS; i++) this.sells.push({ alive: false, t: 0, x: 0, y: 0, type: 'shooter', age: 0, angle: 0 });
  }

  clear(): void {
    this.pAlive.fill(0); this.jAlive.fill(0); this.bAlive.fill(0); this.lAlive.fill(0);
    this.rAlive.fill(0); this.xAlive.fill(0); this.dAlive.fill(0);
    for (const s of this.sells) s.alive = false;
    this.towers.clear();
    this.shakeAmt = 0; this.leakFlash = 0; this.bossFlash = 0; this.pCount = 0;
    this.ageEvent = -1;
  }

  // ---------- emitters ----------

  p(kind: number, col: number, x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, size: number, grow = 0, drag = 2): void {
    const i = this.pCur;
    this.pCur = i + 1 === MAX_P ? 0 : i + 1;
    this.pAlive[i] = 1; this.pKind[i] = kind; this.pCol[i] = col;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z;
    this.pvx[i] = vx; this.pvy[i] = vy; this.pvz[i] = vz;
    this.pLife[i] = life; this.pMax[i] = life; this.pSize[i] = size; this.pGrow[i] = grow; this.pDrag[i] = drag;
  }

  /** n particles flung out radially (vz up by `up`). */
  burst(kind: number, col: number, x: number, y: number, z: number, n: number, speed: number, up: number,
    life: number, size: number, grow = 0, drag = 2): void {
    if (this.low) n = Math.ceil(n / 2);
    n = Math.ceil(n * this.thin);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, s = speed * (0.35 + rnd() * 0.65);
      this.p(kind, col, x, y, z, Math.cos(a) * s, Math.sin(a) * s * 0.8, up * (0.5 + rnd() * 0.7),
        life * (0.6 + rnd() * 0.4), size * (0.7 + rnd() * 0.6), grow, drag);
    }
  }

  puffs(col: number, x: number, y: number, z: number, n: number, spread: number, life: number, size: number, rise = 0.25): void {
    if (this.low) n = Math.ceil(n / 2);
    n = Math.ceil(n * this.thin);
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, r = spread * Math.sqrt(rnd());
      this.p(K_PUFF, col, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, z, Math.cos(a) * spread * 0.8, Math.sin(a) * spread * 0.6,
        rise * (0.6 + rnd() * 0.8), life * (0.7 + rnd() * 0.5), size * (0.7 + rnd() * 0.5), size * 1.2, 2.5);
    }
  }

  proj(kind: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, dur: number, arc: number): void {
    const i = this.jCur;
    this.jCur = i + 1 === MAX_PROJ ? 0 : i + 1;
    this.jAlive[i] = 1; this.jKind[i] = kind;
    this.jx0[i] = x0; this.jy0[i] = y0; this.jz0[i] = z0; this.jx1[i] = x1; this.jy1[i] = y1; this.jz1[i] = z1;
    this.jT[i] = 0; this.jDur[i] = dur; this.jArc[i] = arc;
  }

  addRing(style: number, col: number, x: number, y: number, r: number, life: number): void {
    const i = this.rCur;
    this.rCur = i + 1 === MAX_RINGS ? 0 : i + 1;
    this.rAlive[i] = 1; this.rStyle[i] = style; this.rCol[i] = col;
    this.rx[i] = x; this.ry[i] = y; this.rR[i] = r; this.rLife[i] = life; this.rMax[i] = life;
  }

  ringColor(c: string): number {
    let i = this.ringIx.get(c);
    if (i === undefined) { i = this.ringCols.length; if (i > 250) return 0; this.ringCols.push(c); this.ringIx.set(c, i); }
    return i;
  }

  private addBeam(style: number, x0: number, y0: number, z0: number, x1: number, y1: number, w: number, life: number, col = 0): void {
    const i = this.bCur;
    this.bCur = i + 1 === MAX_BEAMS ? 0 : i + 1;
    this.bAlive[i] = 1; this.bStyle[i] = style; this.bCol[i] = col;
    this.bx0[i] = x0; this.by0[i] = y0; this.bz0[i] = z0; this.bx1[i] = x1; this.by1[i] = y1;
    this.bW[i] = w; this.bLife[i] = life; this.bMax[i] = life;
  }

  /** Muzzle of the tower at (x, y) into mz (ground x, ground y, height), or the tile centre. */
  private muzzleAt(x: number, y: number, fam?: string, fam2?: string): Tower | null {
    const t = this.host?.towerAt(x, y, fam, fam2) ?? null;
    if (t && this.host) {
      this.host.muzzle(t, this.mz);
    } else { this.mz[0] = 0; this.mz[1] = 0.35; this.mz[2] = 0; }
    return t;
  }

  private flash(t: Tower | null, x: number, y: number, z: number, age: number): void {
    if (age >= 5) {
      this.p(K_FLASH, FLASH_CYAN, x, y, z, 0, 0, 0, 0.07, 0.22);
    } else if (age >= 3) {
      this.p(K_FLASH, FLASH_FIRE, x, y, z, 0, 0, 0, 0.06, 0.24);
      if (!this.low && rnd() < 0.5) this.p(K_PUFF, PUFF_SMOKE, x, y, z, 0, 0, 0.3, 0.45, 0.07, 0.25, 2);
    }
    if (t) { const f = this.towers.get(t.id); if (f) f.barrel++; }
  }

  // ---------- FxSink ----------

  tracer(x0: number, y0: number, x1: number, y1: number, _color: string, look?: ShotLook, age?: AgeIx): void {
    const t = this.muzzleAt(x0, y0, 'shooter', 'treasury');
    const a = age !== undefined ? clampAge(age) : t ? towerAge(t) : 3;
    const fam: Family = t ? towerFamily(t) : 'shooter';
    this.fire(shotProj(look, a, fam), t, x0, y0, x1, y1, a);
  }

  private fire(kind: ProjKind, t: Tower | null, x0: number, y0: number, x1: number, y1: number, age: number): void {
    const sx = x0 + this.mz[0], sz = this.mz[1], sy = y0 + this.mz[2];
    const d = Math.hypot(x1 - sx, y1 - sy);
    const k = PROJ_IX[kind];
    // a fast gun becomes a stream (drawn by the renderer from the tower state); only every third round flies.
    // Fast: the tower's own fire rate says so (the simulation thins the tracers of fast guns to about 12 a second,
    // so the observed gap alone sits right on the line), or the tracers really arrive that often.
    const f = t ? this.towerState(t) : undefined;
    if (f && t) {
      const g = this.time - f.shot;
      if (g > 0.0005) f.gap = f.gap * 0.7 + Math.min(1, g) * 0.3;
      f.shot = this.time; f.ex = x1; f.ey = y1; f.kind = k;
      f.stream = fireRate(t) > STREAM_RATE || f.gap < 0.9 / STREAM_RATE ? 1 : 0;
      if (f.stream && (f.barrel % 3) !== 0) { f.barrel++; return; }
    }
    switch (kind) {
      case 'pebble': this.proj(k, sx, sy, sz, x1, y1, 0.12, Math.max(0.08, d / 11), 0.12 + d * 0.08); break;
      case 'arrow': this.proj(k, sx, sy, sz, x1, y1, 0.12, Math.max(0.07, d / 15), 0.08 + d * 0.06); break;
      case 'bolt': this.proj(k, sx, sy, sz, x1, y1, 0.12, Math.max(0.06, d / 24), 0.04 + d * 0.02); break;
      case 'laser': this.proj(k, sx, sy, sz, x1, y1, 0.12, Math.max(0.04, d / 30), 0); break;
      default: this.proj(k, sx, sy, sz, x1, y1, 0.12, Math.max(0.035, d / 45), 0); break;
    }
    this.flash(t, sx, sy, sz, age);
  }

  beam(x0: number, y0: number, x1: number, y1: number, width: number, _color: string, look?: ShotLook, ageIn?: AgeIx): void {
    const t = this.muzzleAt(x0, y0, 'marksman');
    const age = ageIn !== undefined ? clampAge(ageIn) : t ? towerAge(t) : 4;
    const kind = look === 'beam' ? 2 : look === 'tracer' ? 1 : look === 'bolt' || look === 'arrow' ? 0 : age <= 2 ? 0 : age <= 4 ? 1 : 2;
    const sx = x0 + this.mz[0], sz = this.mz[1], sy = y0 + this.mz[2];
    if (kind === 0) {
      // ballista / arbalest bolt: a heavy bolt crossing the whole range, dust where it lands
      const d = Math.hypot(x1 - sx, y1 - sy);
      this.proj(PROJ_IX.bolt, sx, sy, sz, x1, y1, 0.05, Math.max(0.08, d / 26), 0.06 + d * 0.015);
      this.puffs(PUFF_DUST, x1, y1, 0, 2, 0.1, 0.5, 0.12, 0.1);
    } else if (kind === 1) {
      this.addBeam(BEAM_CONTRAIL, sx, sy, sz, x1, y1, Math.max(0.05, width * 0.25), 0.55);
      this.flash(t, sx, sy, sz, 3);
      this.p(K_FLASH, FLASH_FIRE, sx, sy, sz, 0, 0, 0, 0.08, 0.36);
      this.puffs(PUFF_SMOKE, sx, sy, sz, 2, 0.08, 0.6, 0.1, 0.2);
    } else {
      this.addBeam(BEAM_RAIL, sx, sy, sz, x1, y1, Math.min(0.16, Math.max(0.08, width * 0.4)), 0.18);
      this.p(K_FLASH, FLASH_CYAN, sx, sy, sz, 0, 0, 0, 0.1, 0.4);
    }
    // sparks along the line where it crosses the lane
    const n = this.low ? 2 : 5;
    for (let k = 0; k < n; k++) {
      const f = 0.25 + rnd() * 0.75;
      const a = rnd() * 6.2832, s = 0.6 + rnd() * 1.4;
      this.p(K_SPARK, age >= 5 ? SPARK_WHITE : SPARK_HOT, sx + (x1 - sx) * f, sy + (y1 - sy) * f, 0.1,
        Math.cos(a) * s, Math.sin(a) * s, 0.5, 0.22, 0.06, 0, 4);
    }
  }

  bolt(points: number[], _color: string): void {
    const t = this.muzzleAt(points[0], points[1], 'storm');
    const age = t ? towerAge(t) : 3;
    const i = this.lCur;
    this.lCur = i + 1 === MAX_BOLTS ? 0 : i + 1;
    const n = Math.min(BOLT_PTS, points.length >> 1);
    this.lAlive[i] = 1; this.lN[i] = n; this.lLife[i] = 0.16; this.lMax[i] = 0.16;
    this.lStyle[i] = age >= 5 ? 2 : age === 4 ? 1 : 0;
    this.lSeed[i] = (rnd() * 65535) | 0;
    const o = i * BOLT_PTS * 2;
    for (let k = 0; k < n * 2; k++) this.lPts[o + k] = points[k];
    if (t) { this.lPts[o] += this.mz[0]; this.lPts[o + 1] += this.mz[2]; }
    this.lZ0[i] = t ? this.mz[1] : 0.3;
    const sc = age >= 5 ? SPARK_WHITE : SPARK_VIOLET;
    for (let k = 1; k < n; k++) {
      const x = points[k * 2], y = points[k * 2 + 1];
      if (!this.low || k % 2) this.burst(K_SPARK, sc, x, y, 0.15, 2, 2, 0.8, 0.2, 0.06, 0, 4);
    }
    this.p(K_FLASH, FLASH_WHITE, this.lPts[o], this.lPts[o + 1], this.lZ0[i], 0, 0, 0, 0.1, 0.32);
  }

  ring(x: number, y: number, r: number, color: string): void {
    const t = this.host?.towerAt(x, y, 'snare') ?? null;
    if (t && towerFamily(t) === 'snare') {
      const age = towerAge(t);
      // per form: tar ripple, net cast, caltrop scatter, wire whip, nitrogen mist, stasis bubble
      const col = this.ringColor(SNARE_RING[age]);
      this.addRing(RING_PULSE, col, x, y, r, 0.55);
      // few small bits, scattered inside the field (a wide field must not fill half the board with bubbles)
      const n = Math.ceil((this.low ? 2 : 4) * this.thin);
      for (let k = 0; k < n; k++) {
        const a = rnd() * 6.2832, rr = Math.min(r, 1.5) * (0.3 + rnd() * 0.7);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (age === 0) this.p(K_PUFF, PUFF_TAR, px, py, 0, 0, 0, 0, 0.6, 0.1, 0.08, 2);
        else if (age <= 3) this.p(K_CHUNK, age === 1 ? CHUNK_WOOD : CHUNK_METAL, x, y, 0.3, Math.cos(a) * rr * 2.2, Math.sin(a) * rr * 2.2, 1.6, 0.5, 0.05, 0, 0.5);
        else if (age === 4) this.p(K_PUFF, PUFF_FROST, px, py, 0.05, 0, 0, 0.1, 0.5, 0.09, 0.08, 2);
        else this.p(K_GLINT, GLINT_CYAN, px, py, 0.1, 0, 0, 0.2, 0.5, 0.08, 0, 2);
      }
      return;
    }
    // not at a tower: a Mender's heal (the only ring the simulation sends from an enemy): a green pulse and
    // small green crosses rising over the healed area
    void color;
    this.addRing(RING_PULSE, this.ringColor('#5BE36A'), x, y, r, 0.55);
    const n = this.low ? 2 : 4;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, rr = r * 0.6 * Math.sqrt(rnd());
      this.p(K_CROSS, 0, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, 0.15, 0, 0, 0.5, 0.7, 0.07, 0, 1);
    }
  }

  blast(x: number, y: number, r: number, _color: string): void {
    // brief and mostly see-through after the first frames: a fireball that is gone in a quarter second, the
    // flash and the shock ring, and thin smoke that does not grow into a wall over the lane (sizes capped)
    const big = r > 1.2;
    const v = Math.min(r, 1.3);
    this.p(K_FIRE, 0, x, y, 0.1, 0, 0, 0.2, big ? 0.28 : 0.22, v * 0.5, v * 0.6, 0);
    if (!this.low && this.thin > 0.6) this.p(K_FIRE, 0, x + (rnd() - 0.5) * v * 0.4, y + (rnd() - 0.5) * v * 0.3, 0.15, 0, 0, 0.3, 0.18, v * 0.3, v * 0.4, 0);
    this.p(K_FLASH, FLASH_FIRE, x, y, 0.15, 0, 0, 0, 0.07, v * 0.9);
    this.puffs(PUFF_SMOKE, x, y, 0.15, big ? 3 : 2, v * 0.4, 0.7, v * 0.22, 0.35);
    this.puffs(PUFF_DUST, x, y, 0, big ? 3 : 2, v * 0.5, 0.6, v * 0.2, 0.1);
    this.burst(K_CHUNK, CHUNK_DIRT, x, y, 0.1, big ? 8 : 5, 2.2 * Math.max(0.6, v), 3.2, 0.9, 0.05, 0, 0.6);
    this.burst(K_SPARK, SPARK_HOT, x, y, 0.15, big ? 7 : 4, 3 * Math.max(0.6, v), 1.2, 0.3, 0.07, 0, 3);
    this.addRing(RING_SHOCK, 0, x, y, r * 1.1, 0.35);
    this.p(K_SCORCH, SCORCH_BURN, x, y, 0, 0, 0, 0, big ? 3 : 1.8, r * 0.55, 0, 0);
    this.shake(big ? 0.5 : 0.08);
  }

  hit(x: number, y: number, _color: string): void {
    const n = this.low ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, s = 1 + rnd() * 1.5;
      this.p(K_SPARK, SPARK_HOT, x, y, 0.12, Math.cos(a) * s, Math.sin(a) * s * 0.8, 0.8, 0.14, 0.05, 0, 5);
    }
    if (!this.low && rnd() < 0.4) this.p(K_PUFF, PUFF_DUST, x, y, 0.05, 0, 0, 0.15, 0.35, 0.06, 0.12, 2);
  }

  death(e: Enemy): void {
    const world = this.host?.worldAge() ?? 0;
    const age = enemyAge(e, world);
    const u = enemyUnit(e);
    const r = e.r;
    if (u === 'boss' || e.boss) {
      // series of chunky explosions and a big dust cloud
      for (let k = 0; k < 4; k++) {
        const ox = (rnd() - 0.5) * 0.8, oy = (rnd() - 0.5) * 0.6;
        this.p(K_FIRE, 0, e.x + ox, e.y + oy, 0.2, 0, 0, 0.3, 0.45 + k * 0.08, 0.45, 0.9, 0);
      }
      this.p(K_FLASH, FLASH_WHITE, e.x, e.y, 0.3, 0, 0, 0, 0.12, 1.6);
      this.puffs(PUFF_DARK, e.x, e.y, 0.2, 12, 0.7, 2.0, 0.45, 0.4);
      this.puffs(PUFF_DUST, e.x, e.y, 0, 10, 1.0, 1.4, 0.4, 0.1);
      this.burst(K_CHUNK, age >= 3 ? CHUNK_METAL : CHUNK_DARKRED, e.x, e.y, 0.2, 24, 4, 4.5, 1.4, 0.08, 0, 0.4);
      this.burst(K_CHUNK, CHUNK_RED, e.x, e.y, 0.2, 14, 3, 4, 1.2, 0.07, 0, 0.4);
      this.burst(K_SPARK, SPARK_HOT, e.x, e.y, 0.2, 20, 5, 2, 0.6, 0.1, 0, 2.5);
      this.addRing(RING_SHOCK, 0, e.x, e.y, 2.4, 0.7);
      this.p(K_SCORCH, SCORCH_BURN, e.x, e.y, 0, 0, 0, 0, 4, 1.1, 0, 0);
      this.bossFlash = 1;
      this.shake(1);
      return;
    }
    const vehicle = age >= 3 && (u === 'runner' || u === 'splitter' || u === 'champion' || (age >= 4 && u === 'brute'));
    if (vehicle) {
      this.p(K_FIRE, 0, e.x, e.y, 0.1, 0, 0, 0.3, 0.3, r * 1.4, r * 2, 0);
      this.puffs(PUFF_DARK, e.x, e.y, 0.1, 3, r, 1.1, r * 1.1, 0.35);
      this.burst(K_CHUNK, CHUNK_METAL, e.x, e.y, 0.1, 6, 2.2, 3, 0.8, 0.05, 0, 0.5);
      this.burst(K_CHUNK, CHUNK_RED, e.x, e.y, 0.1, 4, 2, 3, 0.8, 0.05, 0, 0.5);
      this.p(K_SCORCH, SCORCH_BURN, e.x, e.y, 0, 0, 0, 0, 1.6, r * 1.6, 0, 0);
      if (u === 'champion') this.shake(0.4);
      return;
    }
    // a walker falls: dust, a few red bits, a dark stain that fades
    const big = r > 0.16;
    this.p(K_PUFF, PUFF_DUST, e.x, e.y, 0.05, 0, 0, 0.15, big ? 0.7 : 0.5, r * 1.1, r * 1.6, 2);
    this.burst(K_CHUNK, CHUNK_RED, e.x, e.y, 0.12, big ? 6 : 3, 1.6, 2.2, 0.6, big ? 0.05 : 0.04, 0, 0.6);
    if (!this.low) this.p(K_SCORCH, SCORCH_STAIN, e.x, e.y, 0, 0, 0, 0, big ? 1.4 : 0.9, r * 1.1, 0, 0);
  }

  spawn(e: Enemy): void {
    // a boss or champion rolls in: a dust cloud and a ground thump
    this.puffs(PUFF_DUST, e.x, e.y, 0, 10, 0.8, 1.4, 0.4, 0.15);
    this.addRing(RING_SHOCK, 0, e.x, e.y, 1.8, 0.7);
    this.bossFlash = Math.max(this.bossFlash, 0.6);
    this.shake(0.5);
  }

  leak(e: Enemy): void {
    this.leakFlash = 1;
    this.puffs(PUFF_DUST, e.x, e.y, 0, 3, 0.3, 0.6, 0.18, 0.1);
    this.burst(K_SPARK, SPARK_HOT, e.x, e.y, 0.2, 5, 2, 1, 0.3, 0.06, 0, 3);
    this.shake(e.boss ? 0.8 : 0.25);
  }

  text(x: number, y: number, str: string, kind: TextKind, color?: string): void {
    // coins for payouts (bare amounts only; sentences such as "WAVE 21 CLEAR +56" are banners)
    const c0 = str.charCodeAt(0);
    const bare = (c0 >= 48 && c0 <= 57) || (c0 === 43 && str.indexOf(' ') < 0);
    if (kind === 'dmg' || kind === 'crit') { this.damage(x, y, str, kind); return; }
    if (kind === 'gold' && bare) {
      const merged = this.goldMerge(x, y, str);
      if (!merged || rnd() < 0.3) this.coins(x, y, str); // a merged payout still sometimes throws a coin or two
      if (merged) return;
    }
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
    const i = this.xCur;
    this.xCur = (i + 1) % MAX_TEXTS;
    this.xAlive[i] = 1;
    this.xx[i] = x + (rnd() - 0.5) * 0.2; this.xy[i] = ty;
    const life = kind === 'info' ? 1.3 : 1.0;
    this.xLife[i] = life; this.xMax[i] = life;
    this.xStr[i] = kind === 'gold' && c0 >= 48 && c0 <= 57 ? '+' + str : str;
    this.xKind[i] = kind;
    this.xColor[i] = color ?? '';
    this.xScale[i] = 1;
    this.xVal[i] = NaN; this.xN[i] = 1;
    if (kind === 'gold' && bare && this.goldNext === this.goldNext) {
      this.xVal[i] = this.goldNext; this.xAx[i] = this.goldAx; this.xAy[i] = this.goldAy; this.goldNext = NaN;
    }
  }

  /**
   * Damage numbers, merged so a crowd stays readable: a hit landing on a patch of board that already shows a
   * young number adds to it (one number per patch per moment; a crit makes the sum a crit); at most a few
   * numbers live at once, crits push out plain ones, and no two overlap. The faster numbers arrive, the
   * bigger the patches and the longer the merge window, so heavy fire shows fewer, bigger, rounded sums.
   */
  private damage(x: number, y: number, str: string, kind: TextKind): void {
    const crit = kind === 'crit';
    // arrival rate (numbers a second, smoothed) decides how coarse the merging is
    const dt = this.time - this.dmgLast;
    this.dmgLast = this.time;
    this.dmgRate = this.dmgRate * Math.exp(-Math.max(0, dt) * 2) + 1; // decays at 2/s: numbers a second = 2 x this
    const busy = Math.min(1, Math.max(0, (this.dmgRate * 2 - 8) / 40)); // 0 calm .. 1 very heavy fire
    const px = 0.5 + busy * 0.6, py = 0.32 + busy * 0.35, win = 0.3 + busy * 0.4;
    const v = parseAmount(str);
    let live = 0, oldest = -1, oldestAge = -1;
    for (let k = 0; k < MAX_TEXTS; k++) {
      if (!this.xAlive[k]) continue;
      const kk = this.xKind[k];
      if (kk !== 'dmg' && kk !== 'crit') continue;
      live++;
      const age = this.xMax[k] - this.xLife[k];
      if (kk === 'dmg' && age > oldestAge) { oldestAge = age; oldest = k; }
      if (age > win || Math.abs(this.xAx[k] - x) > px || Math.abs(this.xAy[k] - y) > py) continue;
      // merge into this one
      if (v === v && this.xVal[k] === this.xVal[k]) {
        this.xVal[k] += v; this.xN[k]++;
        if (crit && kk !== 'crit') { this.xKind[k] = 'crit'; this.xLife[k] = this.xMax[k] = 0.9; }
        this.xStr[k] = fmt(this.xVal[k]) + (this.xKind[k] === 'crit' ? '!' : '');
        this.xScale[k] = Math.min(this.xKind[k] === 'crit' ? 1.25 : 1.4, 1 + 0.1 * Math.log2(this.xN[k]));
      } else if (crit && kk !== 'crit') { this.xStr[k] = str; this.xKind[k] = 'crit'; this.xLife[k] = this.xMax[k] = 0.9; }
      return;
    }
    const cap = this.low ? 8 : 16;
    let slot = -1;
    if (live >= cap) {
      if (!crit || oldest < 0) return;
      slot = oldest; // a crit pushes out the oldest plain number
    }
    // never two overlapping: an older number in the way is dropped if plain and this is a crit, else this one is
    const ty = y - 0.2;
    const w = 0.07 * str.length + 0.12;
    for (let k = 0; k < MAX_TEXTS; k++) {
      if (!this.xAlive[k] || k === slot || this.xKind[k] === 'gold' || this.xKind[k] === 'info') continue;
      const ow = 0.07 * this.xStr[k].length + 0.12;
      if (Math.abs(this.xx[k] - x) * 2 > w + ow || Math.abs(this.xy[k] - ty) > 0.24) continue;
      if (crit && this.xKind[k] === 'dmg') { this.xAlive[k] = 0; continue; }
      return;
    }
    let i = slot;
    if (i < 0) { i = this.xCur; this.xCur = (i + 1) % MAX_TEXTS; }
    this.xAlive[i] = 1;
    this.xx[i] = x; this.xy[i] = ty; this.xAx[i] = x; this.xAy[i] = y;
    const life = crit ? 0.9 : 0.6;
    this.xLife[i] = life; this.xMax[i] = life;
    this.xStr[i] = v === v ? fmt(v) + (crit ? '!' : '') : str;
    this.xKind[i] = kind; this.xColor[i] = '';
    this.xVal[i] = v; this.xN[i] = 1; this.xScale[i] = 1;
  }
  /**
   * Bare gold pop-ups ("+4") merge like damage numbers: one sum per patch of board per moment, at most a few
   * alive. Returns true when the amount was merged or dropped; false lets text() place a new pop-up.
   */
  private goldMerge(x: number, y: number, str: string): boolean {
    const v = parseAmount(str.charCodeAt(0) === 43 ? str.slice(1) : str);
    if (v !== v) return false;
    let live = 0;
    for (let k = 0; k < MAX_TEXTS; k++) {
      if (!this.xAlive[k] || this.xKind[k] !== 'gold') continue;
      live++;
      const age = this.xMax[k] - this.xLife[k];
      if (age > 0.6 || Math.abs(this.xAx[k] - x) > 1.1 || Math.abs(this.xAy[k] - y) > 0.7 || this.xVal[k] !== this.xVal[k]) continue;
      this.xVal[k] += v; this.xN[k]++;
      this.xStr[k] = '+' + fmt(this.xVal[k]);
      this.xScale[k] = Math.min(1.3, 1 + 0.08 * Math.log2(this.xN[k]));
      return true;
    }
    if (live >= (this.low ? 4 : 6)) {
      // over the cap: add it to the nearest live pop-up instead of dropping the amount
      let best = -1, bd = Infinity;
      for (let k = 0; k < MAX_TEXTS; k++) {
        if (!this.xAlive[k] || this.xKind[k] !== 'gold' || this.xVal[k] !== this.xVal[k]) continue;
        const d2 = (this.xAx[k] - x) ** 2 + (this.xAy[k] - y) ** 2;
        if (d2 < bd) { bd = d2; best = k; }
      }
      if (best >= 0) { this.xVal[best] += v; this.xN[best]++; this.xStr[best] = '+' + fmt(this.xVal[best]); this.xScale[best] = Math.min(1.3, 1 + 0.08 * Math.log2(this.xN[best])); }
      return true;
    }
    // placed by text(); remember where it landed and its value for later merges
    this.goldNext = v; this.goldAx = x; this.goldAy = y;
    return false;
  }
  private goldNext = NaN; private goldAx = 0; private goldAy = 0;

  private dmgLast = 0;
  private dmgRate = 0;

  private coins(x: number, y: number, str: string): void {
    let v = 0;
    for (let k = 0; k < str.length; k++) { const c = str.charCodeAt(k); if (c >= 48 && c <= 57) v = v * 10 + c - 48; else if (c === 46) break; }
    const n = Math.min(this.low ? 3 : 7, 1 + Math.floor(Math.log2(1 + v)));
    for (let k = 0; k < n; k++) {
      const a = rnd() * 6.2832, s = 0.5 + rnd() * 0.9;
      this.p(K_COIN, 0, x, y, 0.25, Math.cos(a) * s, Math.sin(a) * s * 0.7, 2.4 + rnd() * 1.4, 0.9 + rnd() * 0.3, 0.075, 0, 0.8);
    }
    if (!this.low) this.p(K_GLINT, GLINT_GOLD, x, y, 0.4, 0, 0, 0.4, 0.4, 0.14, 0, 1);
  }

  shake(amount: number): void { this.shakeAmt = Math.min(1, Math.max(this.shakeAmt, amount)); }

  /** The world advanced: the renderer starts the board sweep. */
  worldAge(age: AgeIx, _wave: number): void { this.ageEvent = age; }

  /**
   * One-shot ability visual: the tier id is looked up in ABILITY_LOOK (abilityfx.ts) for one of a small set
   * of verbs; ids not in the table use their family's default verb, so nothing is ever invisible.
   */
  ability(tier: string, x: number, y: number, x1: number, y1: number, r: number, _src: Tower | null): void {
    let fam = this.abilityFam.get(tier);
    if (fam === undefined) {
      const f = tier.slice(0, tier.indexOf('.')) as Family;
      fam = FAMILY_IX[f] === undefined ? 'shooter' : f;
      this.abilityFam.set(tier, fam);
    }
    const look = ABILITY_LOOK[tier];
    const verb = look ? look[0] : FAMILY_DEFAULT[fam] ?? V_BURST;
    const col = this.ringColor(look && look[1] ? '#FFFFFF' : ROLE[fam]);
    const rr = r > 0 ? r : 0.8;
    const line = x1 !== x || y1 !== y;
    const n = this.low ? 4 : 9;
    switch (verb) {
      case V_RING: this.addRing(RING_PULSE, col, x, y, rr, 0.5); break;
      case V_CONTRACT: this.addRing(RING_IN, col, x, y, rr, 0.5); this.puffs(PUFF_DUST, x, y, 0, 3, rr * 0.5, 0.6, 0.16, 0.1); break;
      case V_FAN: {
        this.addRing(RING_SELECT, 0, x, y, 0.6, 0.3);
        this.p(K_FLASH, FLASH_FIRE, x, y, 0.4, 0, 0, 0, 0.1, 0.5);
        const m = this.low ? 6 : 12, L = Math.max(1.5, rr);
        for (let k = 0; k < m; k++) { const a = (k / m) * 6.2832; this.proj(PROJ_IX.bullet, x, y, 0.4, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.1, 0.12, 0); }
        break;
      }
      case V_STRIKE: {
        if (fam === 'storm') this.addBolt(x, y, 10, x, y, 1);
        else this.addBeam(BEAM_COLOR, x, y, 9, x, y, 0.25, 0.35, this.ringColor('#FFF6D0'));
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.2, 0, 0, 0, 0.15, rr * 0.9);
        this.addRing(RING_SHOCK, 0, x, y, rr, 0.45);
        this.puffs(PUFF_DUST, x, y, 0, 5, rr * 0.5, 0.9, 0.22, 0.12);
        this.shake(0.3);
        break;
      }
      case V_CLOUD: {
        const pc = fam === 'plague' ? PUFF_GAS : fam === 'snare' ? PUFF_FROST : PUFF_DUST;
        this.puffs(pc, x, y, 0.05, this.low ? 4 : 8, rr * 0.6, 1.3, Math.max(0.2, rr * 0.35), 0.12);
        if (fam === 'plague') this.burst(K_BUBBLE, 0, x, y, 0.1, n, 0.6, 0.8, 0.8, 0.05, 0, 1.5);
        break;
      }
      case V_SHOVE: {
        const ex = line ? x1 : x, ey = line ? y1 : y;
        for (let k = 0; k <= 4; k++) { const f = k / 4; this.p(K_PUFF, PUFF_DUST, x + (ex - x) * f, y + (ey - y) * f, 0.03, 0, 0, 0.1, 0.5 + f * 0.3, 0.1, 0.15, 2); }
        this.addRing(RING_SHOCK, 0, x, y, rr * 0.8, 0.35);
        break;
      }
      case V_LINE:
        if (line) this.addBeam(BEAM_COLOR, x, y, 0.3, x1, y1, 0.07, 0.45, col);
        else this.addRing(RING_PULSE, col, x, y, rr, 0.45);
        break;
      case V_CHAIN:
        if (line) this.addBolt(x, y, 0.3, x1, y1, fam === 'storm' ? 0 : 2);
        else this.burst(K_SPARK, SPARK_VIOLET, x, y, 0.2, n * 2, 3 * rr, 1.5, 0.35, 0.07, 0, 3);
        break;
      case V_RIPPLE: {
        const ex = line ? x1 : x, ey = line ? y1 : y;
        const m = line ? 5 : 3;
        for (let k = 0; k < m; k++) {
          const f = m > 1 ? k / (m - 1) : 0;
          const jx = line ? 0 : (rnd() - 0.5) * rr, jy = line ? 0 : (rnd() - 0.5) * rr;
          this.later(x + (ex - x) * f + jx, y + (ey - y) * f + jy, Math.max(0.35, rr * 0.5), k * 0.09);
        }
        break;
      }
      case V_COINS: this.burst(K_COIN, 0, x, y, 0.3, n, 1.2, 3, 0.9, 0.075, 0, 0.8); this.p(K_GLINT, GLINT_GOLD, x, y, 0.4, 0, 0, 0.3, 0.5, 0.18, 0, 1); break;
      case V_RETICLE: this.p(K_RETICLE, look && look[1] ? 0 : 1, x, y, 0, 0, 0, 0, 0.8, 1, 0, 0); break;
      case V_FREEZE:
        this.addRing(RING_SELECT, 0, x, y, rr, 0.5);
        this.burst(K_SHARD, 0, x, y, 0.2, n, 1.6 * rr, 2, 0.7, 0.07, 0, 1);
        this.puffs(PUFF_FROST, x, y, 0.05, 5, rr * 0.5, 0.9, 0.22, 0.12);
        break;
      case V_WAVE: {
        const ex = line ? x1 : x, ey = line ? y1 : y;
        for (let k = 0; k <= 6; k++) { const f = k / 6; this.p(K_PUFF, fam === 'snare' ? PUFF_FROST : PUFF_WHITE, x + (ex - x) * f, y + (ey - y) * f, 0.05, 0, 0, 0.1, 0.8, 0.2, 0.2, 2); }
        break;
      }
      case V_STAR: {
        const m = this.low ? 4 : 8, L = Math.max(0.35, rr * 0.6);
        for (let k = 0; k < m; k++) { const a = (k / m) * 6.2832 + 0.2; this.addBeam(BEAM_COLOR, x, y, 0.15, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.05, 0.3, col); }
        break;
      }
      case V_DART:
        if (line) this.addBeam(BEAM_COLOR, x, y, 0.3, x1, y1, 0.05, 0.35, this.ringColor('#9BD62A'));
        this.puffs(fam === 'plague' ? PUFF_GAS : PUFF_DUST, line ? x1 : x, line ? y1 : y, 0.1, this.low ? 3 : 6, Math.max(0.2, rr * 0.5), 1.0, 0.2, 0.15);
        break;
      case V_GOLD:
        if (line) {
          this.addBeam(BEAM_COLOR, x, y, 0.35, x1, y1, Math.max(0.12, Math.min(0.4, r)), 0.4, this.ringColor('#FFE680'));
          this.addBeam(BEAM_COLOR, x, y, 0.35, x1, y1, Math.max(0.04, Math.min(0.15, r * 0.35)), 0.3, this.ringColor('#FFFFFF'));
        }
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.4, 0, 0, 0, 0.12, 0.6);
        this.shake(0.12);
        break;
      case V_JOLT:
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.5, 0, 0, 0, 0.12, 0.5);
        this.shake(0.25);
        break;
      case V_THUNDERHEAD:
        if (line) {
          this.addBolt(x1, y1, y1 + 1, x1, y1, 0);
          this.addBolt(x1, y1, y1 + 1, x1, y1, 2);
          this.addRing(RING_SHOCK, 0, x1, y1, 1, 0.4);
          this.burst(K_SPARK, SPARK_VIOLET, x1, y1, 0.2, n * 2, 3, 1.5, 0.35, 0.07, 0, 3);
          this.shake(0.3);
        } else {
          this.p(K_PUFF, PUFF_DARK, x, y, 0, 0, 0, 0, 0.9, 0.5, 0.2, 0);
          this.p(K_RETICLE, 0, x, y, 0, 0, 0, 0, 0.6, 1, 0, 0);
        }
        break;
      case V_CRACK:
        this.p(K_SCORCH, SCORCH_BURN, x, y, 0, 0, 0, 0, 1.4, rr * 0.5, 0, 0);
        for (let k = 0; k < (this.low ? 3 : 6); k++) { const a = rnd() * 6.2832, d = rr * 0.4 * rnd(); this.p(K_FIRE, 0, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 0.02, 0, 0, 0.05, 0.5 + rnd() * 0.4, 0.06, 0.02, 0); }
        break;
      case V_CARPET: {
        const ex = line ? x1 : x, ey = line ? y1 : y;
        for (let k = 0; k <= 5; k++) { const f = k / 5; this.p(K_SCORCH, SCORCH_BURN, x + (ex - x) * f, y + (ey - y) * f, 0, 0, 0, 0, 2, 0.35, 0, 0); }
        this.shake(0.2);
        break;
      }
      case V_CRATER:
        this.p(K_SCORCH, SCORCH_BURN, x, y, 0, 0, 0, 0, 1.2, Math.max(0.4, rr * 0.7), 0, 0);
        this.addRing(RING_SHOCK, 0, x, y, Math.max(0.8, rr), 0.45);
        this.puffs(PUFF_DUST, x, y, 0, 6, rr * 0.5, 0.9, 0.25, 0.15);
        this.shake(0.25);
        break;
      case V_IMPACT:
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.2, 0, 0, 0, 0.12, 0.55);
        this.burst(K_SPARK, SPARK_WHITE, x, y, 0.2, n, 3, 1.5, 0.3, 0.07, 0, 3);
        break;
      case V_BIGRING:
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.3, 0, 0, 0, 0.18, 1.2);
        this.addRing(RING_SELECT, 0, x, y, Math.max(1.5, rr * 1.5), 0.6);
        this.addRing(RING_SHOCK, 0, x, y, Math.max(2, rr * 2), 0.7);
        this.shake(0.5);
        break;
      case V_TOXFLASH:
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.2, 0, 0, 0, 0.1, 0.4);
        this.puffs(PUFF_GAS, x, y, 0.1, 3, 0.2, 0.6, 0.15, 0.2);
        this.burst(K_SPARK, SPARK_GREEN, x, y, 0.2, n, 2, 1.2, 0.3, 0.06, 0, 3);
        break;
      case V_GLOW:
        this.p(K_PUFF, PUFF_WHITE, x, y, 0.05, 0, 0, 0, 1.4, Math.max(0.3, rr * 0.8), 0.1, 0);
        this.burst(K_GLINT, look && look[1] ? GLINT_WHITE : GLINT_CYAN, x, y, 0.3, this.low ? 2 : 5, rr, 0.6, 0.8, 0.07, 0, 1.5);
        break;
      case V_THROW:
        if (line) this.proj(PROJ_IX.pebble, x, y, 0.4, x1, y1, 0.05, Math.max(0.25, Math.hypot(x1 - x, y1 - y) / 8), 0.6 + Math.hypot(x1 - x, y1 - y) * 0.15);
        break;
      case V_SPLIT:
        this.p(K_FLASH, fam === 'marksman' ? FLASH_CYAN : FLASH_WHITE, x, y, 0.2, 0, 0, 0, 0.12, 0.45);
        this.burst(K_GLINT, GLINT_CYAN, x, y, 0.2, this.low ? 3 : 6, 1.5, 0.8, 0.4, 0.08, 0, 2);
        break;
      case V_THICK:
        if (line) {
          const w = Math.min(0.14, 0.05 + Math.max(0, r) * 0.03);
          this.addBeam(BEAM_COLOR, x, y, 0.3, x1, y1, w, 0.3, col);
          this.addBeam(BEAM_COLOR, x, y, 0.3, x1, y1, w * 0.35, 0.25, this.ringColor('#FFFFFF'));
        }
        break;
      case V_SWEEP: {
        const dx = x1 - x, dy = y1 - y;
        const m = this.low ? 3 : 6;
        for (let k = 0; k <= m; k++) {
          const a = (r * k) / m, c = Math.cos(a), sn = Math.sin(a);
          this.addBeam(BEAM_COLOR, x, y, 0.3, x + dx * c - dy * sn, y + dx * sn + dy * c, 0.05, 0.15 + 0.35 * (k / m), col);
        }
        break;
      }
      case V_DUSTRING: {
        const m = this.low ? 6 : 12;
        for (let k = 0; k < m; k++) { const a = (k / m) * 6.2832; this.p(K_PUFF, PUFF_DUST, x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8, 0.02, Math.cos(a) * 0.8, Math.sin(a) * 0.6, 0.1, 0.7, 0.16, 0.2, 2); }
        this.addRing(RING_SHOCK, 0, x, y, rr, 0.45);
        break;
      }
      case V_COINFLY: {
        const ex = line ? x1 : x, ey = line ? y1 : y - 0.5;
        const m = this.low ? 2 : 4;
        for (let k = 0; k < m; k++) {
          const T = 0.45 + rnd() * 0.25;
          this.p(K_COIN, 0, x + (rnd() - 0.5) * 0.2, y + (rnd() - 0.5) * 0.2, 0.2, (ex - x) / T, (ey - y) / T, GRAV * T / 2, T, 0.075, 0, 0);
        }
        break;
      }
      case V_SIGHT:
        if (line) this.addBeam(BEAM_COLOR, x, y, 0.45, x1, y1, 0.035, 0.6, col);
        this.p(K_RETICLE, 0, line ? x1 : x, line ? y1 : y, 0, 0, 0, 0, 0.7, 1, 0, 0);
        break;
      case V_KILLSHOT: {
        // from the tower through the target on to the edge of the board
        const dx = x1 - x, dy = y1 - y, l = Math.hypot(dx, dy) || 1;
        const ex = x + (dx / l) * 18, ey = y + (dy / l) * 18;
        this.addBeam(BEAM_COLOR, x, y, 0.35, ex, ey, 0.16, 0.5, this.ringColor('#3DFFC8'));
        this.addBeam(BEAM_COLOR, x, y, 0.35, ex, ey, 0.05, 0.4, this.ringColor('#FFFFFF'));
        this.p(K_FLASH, FLASH_WHITE, x1, y1, 0.3, 0, 0, 0, 0.18, 1.3);
        this.addRing(RING_SELECT, 0, x1, y1, Math.max(0.8, rr * 2.5), 0.5);
        this.burst(K_SPARK, SPARK_WHITE, x1, y1, 0.3, n * 2, 4, 2, 0.4, 0.08, 0, 2.5);
        break;
      }
      case V_POP:
        this.p(K_FLASH, FLASH_FIRE, x, y, 0.15, 0, 0, 0, 0.07, Math.max(0.2, rr * 0.5));
        this.burst(K_SPARK, SPARK_GOLD, x, y, 0.15, this.low ? 3 : 6, 2 * Math.max(0.5, rr), 1, 0.25, 0.06, 0, 3);
        this.p(K_GLINT, GLINT_GOLD, x, y, 0.25, 0, 0, 0.3, 0.35, 0.12, 0, 1);
        break;
      case V_THREADS: {
        const ts = this.host?.towers() ?? [];
        const m = Math.min(ts.length, 40);
        for (let k = 0; k < m; k++) {
          const o = ts[k];
          if (Math.abs(o.x - x) < 0.01 && Math.abs(o.y - y) < 0.01) continue;
          this.addBeam(BEAM_COLOR, o.x, o.y, 0.35, x, y, 0.025, 0.25 + rnd() * 0.2, col);
        }
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.5, 0, 0, 0, 0.15, 0.5);
        break;
      }
      case V_FLARE:
        if (line) this.addBeam(BEAM_COLOR, x, y, 0.4, x1, y1, 0.05, 0.4, col);
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.5, 0, 0, 0, 0.2, 0.8);
        this.addRing(RING_SELECT, 0, x, y, 0.7, 0.4);
        this.burst(K_GLINT, fam === 'treasury' ? GLINT_GOLD : GLINT_WHITE, x, y, 0.5, n, 1, 1.6, 0.7, 0.09, 0, 1.2);
        break;
      default: {
        this.addRing(RING_PULSE, col, x, y, rr, 0.45);
        switch (fam) {
          case 'snare': this.burst(K_SHARD, 0, x, y, 0.2, n, 1.6 * rr, 2, 0.7, 0.07, 0, 1); break;
          case 'plague': this.burst(K_BUBBLE, 0, x, y, 0.1, n, 0.6, 0.8, 0.8, 0.05, 0, 1.5); break;
          case 'storm': this.burst(K_SPARK, SPARK_VIOLET, x, y, 0.2, n * 2, 3 * rr, 1.5, 0.35, 0.07, 0, 3); break;
          case 'treasury': this.burst(K_COIN, 0, x, y, 0.3, n, 1.2, 3, 0.9, 0.075, 0, 0.8); break;
          case 'bombard': this.puffs(PUFF_DUST, x, y, 0, 5, rr * 0.5, 0.8, 0.2, 0.1); this.burst(K_CHUNK, CHUNK_DIRT, x, y, 0.1, n, 2, 2.5, 0.8, 0.05, 0, 0.6); break;
          case 'rally': case 'marksman': this.burst(K_GLINT, fam === 'rally' ? GLINT_WHITE : GLINT_CYAN, x, y, 0.3, n, 1.2 * rr, 1.5, 0.7, 0.09, 0, 1.2); break;
          default: this.burst(K_SPARK, SPARK_HOT, x, y, 0.2, n, 2.5 * rr, 1.2, 0.3, 0.07, 0, 3); break;
        }
      }
    }
  }

  // delayed small blasts (ripples of explosions)
  dAlive = new Uint8Array(MAX_LATER); dx = new Float32Array(MAX_LATER); dy = new Float32Array(MAX_LATER);
  dR = new Float32Array(MAX_LATER); dT = new Float32Array(MAX_LATER);
  private dCur = 0;
  private later(x: number, y: number, r: number, delay: number): void {
    const i = this.dCur;
    this.dCur = i + 1 === MAX_LATER ? 0 : i + 1;
    this.dAlive[i] = 1; this.dx[i] = x; this.dy[i] = y; this.dR[i] = r; this.dT[i] = delay;
  }

  /** A lightning arc from (x0, y0) at height z0 to (x1, y1); style 0 violet, 1 blue, 2 teal-white. */
  private addBolt(x0: number, y0: number, z0: number, x1: number, y1: number, style: number): void {
    const i = this.lCur;
    this.lCur = i + 1 === MAX_BOLTS ? 0 : i + 1;
    this.lAlive[i] = 1; this.lN[i] = 2; this.lLife[i] = 0.2; this.lMax[i] = 0.2; this.lStyle[i] = style;
    this.lSeed[i] = (rnd() * 65535) | 0; this.lZ0[i] = z0;
    const o = i * BOLT_PTS * 2;
    this.lPts[o] = x0; this.lPts[o + 1] = y0; this.lPts[o + 2] = x1; this.lPts[o + 3] = y1;
    this.p(K_FLASH, FLASH_WHITE, x1, y1, 0.15, 0, 0, 0, 0.1, 0.4);
  }
  private abilityFam = new Map<string, Family>();

  private towerState(t: Tower): TowerFxState {
    let f = this.towers.get(t.id);
    if (!f) { f = { fire: -9, place: -9, upgrade: -9, age: -9, barrel: 0, shot: -9, gap: 1, ex: 0, ey: 0, kind: 0, stream: 0 }; this.towers.set(t.id, f); }
    return f;
  }

  towerEvent(t: Tower, kind: TowerEvent): void {
    const f = this.towerState(t);
    const fam = towerFamily(t);
    const age = towerAge(t);
    switch (kind) {
      case 'fire': {
        f.fire = this.time;
        if (fam === 'bombard' || fam === 'plague') {
          // launch: cannons flash and smoke, throwing arms kick up dust
          if (this.host) this.host.muzzle(t, this.mz); else { this.mz[0] = 0; this.mz[1] = 0.4; this.mz[2] = 0; }
          const mx = t.x + this.mz[0], mz = this.mz[1], my = t.y + this.mz[2];
          if (fam === 'bombard' && age >= 3 && age <= 4) {
            this.p(K_FLASH, FLASH_FIRE, mx, my, mz, 0, 0, 0, 0.08, 0.45);
            this.puffs(PUFF_SMOKE, mx, my, mz, 4, 0.15, 0.9, 0.16, 0.3);
            this.shake(0.05);
          } else if (age >= 5) {
            this.p(K_FLASH, FLASH_CYAN, mx, my, mz, 0, 0, 0, 0.1, 0.4);
          } else {
            this.puffs(PUFF_DUST, t.x, t.y + 0.2, 0, 2, 0.2, 0.5, 0.12, 0.08);
          }
        }
        break;
      }
      case 'place':
        f.place = this.time;
        if (t.host && !t.host.legacy) break; // a module installed: the machine's node pop shows it
        this.puffs(PUFF_DUST, t.x, t.y + 0.1, 0, 8, 0.45, 0.7, 0.18, 0.1);
        this.burst(K_CHUNK, CHUNK_DIRT, t.x, t.y, 0.05, 5, 1.4, 1.8, 0.5, 0.04, 0, 0.8);
        this.addRing(RING_SHOCK, 0, t.x, t.y, 0.7, 0.35);
        break;
      case 'pick':
        this.burst(K_GLINT, GLINT_GOLD, t.x, t.y, 0.5, this.low ? 4 : 8, 1.1, 1.8, 0.8, 0.09, 0, 1.2);
        this.addRing(RING_PULSE, this.ringColor('#FFD23F'), t.x, t.y, 0.8, 0.45);
        break;
      case 'tier':
      case 'upgrade':
        f.upgrade = this.time;
        this.addRing(RING_SELECT, 0, t.x, t.y, 0.55, 0.3);
        for (let k = 0; k < (this.low ? 3 : 6); k++) {
          const a = rnd() * 6.2832;
          this.p(K_GLINT, GLINT_WHITE, t.x + Math.cos(a) * 0.3, t.y + Math.sin(a) * 0.2, 0.2 + rnd() * 0.3, 0, 0, 0.9, 0.5, 0.08, 0, 1);
        }
        break;
      case 'advance':
        // the Advance: the form morphs inside a burst of light, dust and gold
        f.age = this.time;
        this.p(K_FLASH, FLASH_WHITE, t.x, t.y, 0.4, 0, 0, 0, 0.25, 1.1);
        this.addRing(RING_SELECT, 0, t.x, t.y, 1.2, 0.6);
        this.addRing(RING_SHOCK, 0, t.x, t.y, 1.4, 0.6);
        this.puffs(PUFF_WHITE, t.x, t.y, 0.1, 10, 0.5, 0.9, 0.22, 0.4);
        this.burst(K_GLINT, GLINT_GOLD, t.x, t.y, 0.4, 14, 1.6, 2.2, 0.9, 0.1, 0, 1.2);
        this.burst(K_CHUNK, CHUNK_STONE, t.x, t.y, 0.2, 6, 1.6, 2.5, 0.6, 0.05, 0, 0.6);
        this.shake(0.2);
        break;
      case 'sell': {
        const host = t.host;
        if (host && !host.legacy && (host.main ?? host.modules[0]) !== t) { this.towers.delete(t.id); break; } // not drawn: nothing sinks
        const s = this.sells[this.sCur];
        this.sCur = (this.sCur + 1) % MAX_SELLS;
        s.alive = true; s.t = 0; s.x = t.x; s.y = t.y; s.type = t.type; s.age = age; s.angle = t.angle;
        this.puffs(PUFF_DUST, t.x, t.y, 0, 9, 0.45, 0.9, 0.2, 0.15);
        this.burst(K_CHUNK, CHUNK_STONE, t.x, t.y, 0.2, 6, 1.6, 2.4, 0.6, 0.05, 0, 0.6);
        this.towers.delete(t.id);
        break;
      }
    }
  }

  // ---------- machines ----------

  /** Per machine: when it last levelled and when a node arrived (renderer clock, ms) and that node's family. */
  private mfx = new Map<number, MachineFxState>();
  machineFx(id: number): MachineFxState | undefined { return this.mfx.get(id); }

  /** A machine was placed, levelled, bought or refunded a node, sold or moved (FxSink.machineEvent). */
  machineEvent(m: Machine, kind: MachineEvent, node?: string): void {
    let f = this.mfx.get(m.id);
    if (!f) { f = { level: -1e9, node: -1e9, nodeFam: '' }; this.mfx.set(m.id, f); }
    const now = typeof performance !== 'undefined' ? performance.now() : this.time * 1000;
    const x = m.x, y = m.y;
    switch (kind) {
      case 'place':
        this.puffs(PUFF_DUST, x, y + 0.1, 0, 8, 0.45, 0.7, 0.18, 0.1);
        this.burst(K_CHUNK, CHUNK_DIRT, x, y, 0.05, 5, 1.4, 1.8, 0.5, 0.04, 0, 0.8);
        this.addRing(RING_SHOCK, 0, x, y, 0.7, 0.35);
        this.addRing(RING_SELECT, 0, x, y, 0.5, 0.3);
        break;
      case 'level':
        // a small pulse: a white ring and a few gold glints rising
        f.level = now;
        this.addRing(RING_SELECT, 0, x, y, 0.5, 0.3);
        for (let k = 0; k < (this.low ? 2 : 4); k++) { const a = rnd() * 6.2832; this.p(K_GLINT, GLINT_GOLD, x + Math.cos(a) * 0.25, y + Math.sin(a) * 0.18, 0.2, 0, 0, 0.8, 0.45, 0.07, 0, 1); }
        break;
      case 'node': {
        // the tree purchase arriving on the board: the module's mark pops (renderer) inside a burst of its colour
        const fam = nodeFamily(node);
        f.node = now; f.nodeFam = fam;
        const col = this.ringColor(fam && ROLE[fam as Family] ? ROLE[fam as Family] : '#FFFFFF');
        this.addRing(RING_PULSE, col, x, y, 0.75, 0.5);
        this.burst(K_GLINT, fam === 'treasury' ? GLINT_GOLD : GLINT_WHITE, x, y, 0.4, this.low ? 4 : 8, 1.1, 1.8, 0.7, 0.08, 0, 1.2);
        break;
      }
      case 'refund': {
        const fam = nodeFamily(node);
        this.addRing(RING_IN, this.ringColor(fam && ROLE[fam as Family] ? ROLE[fam as Family] : '#FFFFFF'), x, y, 0.8, 0.45);
        this.puffs(PUFF_WHITE, x, y, 0.1, 4, 0.3, 0.6, 0.12, 0.3);
        break;
      }
      case 'sell':
        this.puffs(PUFF_DUST, x, y, 0, 9, 0.45, 0.9, 0.2, 0.15);
        this.burst(K_CHUNK, CHUNK_STONE, x, y, 0.2, 6, 1.6, 2.4, 0.6, 0.05, 0, 0.6);
        this.mfx.delete(m.id);
        break;
      default: // 'item': an item fitted or taken off: a small violet flash
        this.p(K_FLASH, FLASH_WHITE, x, y, 0.4, 0, 0, 0, 0.15, 0.5);
        this.addRing(RING_PULSE, this.ringColor('#B98BFF'), x, y, 0.6, 0.4);
        break;
      case 'move':
        this.puffs(PUFF_DUST, x, y + 0.1, 0, 6, 0.4, 0.6, 0.16, 0.1);
        this.addRing(RING_SELECT, 0, x, y, 0.55, 0.3);
        break;
    }
  }

  // ---------- update ----------

  update(dt: number): void {
    if (dt <= 0) return;
    this.time += dt;
    let n = 0;
    for (let i = 0; i < MAX_P; i++) {
      if (!this.pAlive[i]) continue;
      const l = this.pLife[i] - dt;
      if (l <= 0) { this.pAlive[i] = 0; continue; }
      this.pLife[i] = l;
      const kind = this.pKind[i];
      const k = Math.max(0, 1 - this.pDrag[i] * dt);
      this.pvx[i] *= k; this.pvy[i] *= k;
      this.px[i] += this.pvx[i] * dt; this.py[i] += this.pvy[i] * dt;
      if (kind === K_CHUNK || kind === K_COIN || kind === K_SHARD || kind === K_SPARK) {
        let vz = this.pvz[i] - GRAV * dt;
        let z = this.pz[i] + vz * dt;
        if (z < 0) {
          z = 0;
          if (vz < -0.8 && kind !== K_SPARK) { vz = -vz * 0.35; this.pvx[i] *= 0.5; this.pvy[i] *= 0.5; }
          else { vz = 0; this.pvx[i] *= 0.6; this.pvy[i] *= 0.6; }
        }
        this.pvz[i] = vz; this.pz[i] = z;
      } else {
        this.pz[i] += this.pvz[i] * dt;
        this.pvz[i] *= k;
        this.pSize[i] += this.pGrow[i] * dt;
      }
      n++;
    }
    this.pCount = n;
    this.load = Math.min(1, n / (MAX_P * 0.6));
    this.thin = 1 - 0.65 * this.load;
    for (let i = 0; i < MAX_PROJ; i++) {
      if (!this.jAlive[i]) continue;
      const t = (this.jT[i] += dt);
      if (t >= this.jDur[i]) {
        this.jAlive[i] = 0;
        this.land(i);
      }
    }
    for (let i = 0; i < MAX_LATER; i++) {
      if (this.dAlive[i] && (this.dT[i] -= dt) <= 0) {
        this.dAlive[i] = 0;
        const x = this.dx[i], y = this.dy[i], r = this.dR[i];
        this.p(K_FIRE, 0, x, y, 0.1, 0, 0, 0.2, 0.2, r * 0.45, r * 0.5, 0);
        this.puffs(PUFF_SMOKE, x, y, 0.1, 1, r * 0.4, 0.6, r * 0.25, 0.3);
        this.burst(K_CHUNK, CHUNK_DIRT, x, y, 0.1, 4, 2 * r, 2.5, 0.7, 0.045, 0, 0.6);
        this.p(K_SCORCH, SCORCH_BURN, x, y, 0, 0, 0, 0, 1.2, r * 0.5, 0, 0);
      }
    }
    for (let i = 0; i < MAX_BEAMS; i++) if (this.bAlive[i] && (this.bLife[i] -= dt) <= 0) this.bAlive[i] = 0;
    for (let i = 0; i < MAX_BOLTS; i++) if (this.lAlive[i] && (this.lLife[i] -= dt) <= 0) this.lAlive[i] = 0;
    for (let i = 0; i < MAX_RINGS; i++) if (this.rAlive[i] && (this.rLife[i] -= dt) <= 0) this.rAlive[i] = 0;
    for (let i = 0; i < MAX_TEXTS; i++) {
      if (!this.xAlive[i]) continue;
      if ((this.xLife[i] -= dt) <= 0) { this.xAlive[i] = 0; continue; }
      this.xy[i] -= dt * (this.xKind[i] === 'crit' ? 0.5 : 0.7);
    }
    for (const s of this.sells) if (s.alive && (s.t += dt) > 0.45) s.alive = false;
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    this.leakFlash = Math.max(0, this.leakFlash - dt * 1.6);
    this.bossFlash = Math.max(0, this.bossFlash - dt * 2);
  }

  /** A direct shot arrives: a small puff or spark where it lands. */
  private land(i: number): void {
    if (this.low) return;
    const k = PROJ_KINDS[this.jKind[i]];
    const x = this.jx1[i], y = this.jy1[i];
    if (k === 'pebble' || k === 'arrow' || k === 'bolt') { if (rnd() < 0.35) this.p(K_PUFF, PUFF_DUST, x, y, 0.03, 0, 0, 0.1, 0.35, 0.05, 0.1, 2); }
    else if (k === 'laser') { if (rnd() < 0.5) this.p(K_GLINT, GLINT_CYAN, x, y, 0.12, 0, 0, 0, 0.15, 0.08, 0, 0); }
  }
}

const SUFFIX: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9, T: 1e12, Qa: 1e15, Qi: 1e18 };
/** The simulation's damage text ("8,808", "19.8K!", "5.77e29") back to a number; NaN if it is not one. */
function parseAmount(str: string): number {
  let s = str;
  if (s.endsWith('!')) s = s.slice(0, -1);
  s = s.replace(/,/g, '');
  const m = /^(-?[0-9.]+(?:e[+-]?[0-9]+)?)([A-Za-z]*)$/.exec(s);
  if (!m) return NaN;
  const mul = m[2] ? SUFFIX[m[2]] : 1;
  return mul === undefined ? NaN : parseFloat(m[1]) * mul;
}

/** Per-machine effect clock (see DayFx.machineFx). */
export interface MachineFxState { level: number; node: number; nodeFam: string }

/** The mastery a node belongs to: 'spine:storm:2' -> storm, 'tier:bombard.heavy.4' -> bombard, 'syn:a+b:1' -> a. */
function nodeFamily(node: string | undefined): string {
  if (!node) return '';
  const c = node.indexOf(':');
  if (c < 0) return '';
  const rest = node.slice(c + 1);
  const kind = node.slice(0, c);
  if (kind === 'tier') { const d = rest.indexOf('.'); return d < 0 ? rest : rest.slice(0, d); }
  const e = rest.search(/[:+]/);
  return e < 0 ? rest : rest.slice(0, e);
}

/** Shots a second of a tower, boosts included (dynamic multipliers read defensively). */
function fireRate(t: Tower): number {
  const x = t as Tower & { dynRate?: number; dynRateIn?: number };
  return (t.s?.rate ?? 0) * (x.dynRate ?? 1) * (x.dynRateIn ?? 1);
}

/** Snare pulse colours per age: tar, net hemp, caltrop iron, barbed wire, nitrogen frost, stasis cyan. */
const SNARE_RING = ['#3A2A1E', '#C9A25E', '#6E7480', '#8A8F98', '#BFEFFF', '#5FF2FF'];

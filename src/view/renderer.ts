// SpriteRenderer: draws the battlefield from the pre-rendered art atlases (src/art/manifest.ts) plus a
// daylight 2D effects layer (DayFx). Implements RendererApi; pair it with DayFx:
//   const fx = new DayFx(); const r = new SpriteRenderer(canvas, fx, view);
//
// Frame order (manifest header): board; ground decals and zones; every ground shadow; role rings, range
// and selection; everything standing sorted by ground y (tower base + turning part, units, champions,
// bosses); overhead marks (bars, badges, statuses above heads); lobbed shells; effects; floating text;
// the age sweep band; the placement ghost with its guides.
//
// Board space: x, y in tiles; device pixel = (x * S, (y + 0.5) * S) with S = device px per tile; the
// canvas is 10 x 15 tiles (half a tile of margin above and below the 10 x 14 grid).
import type { EnemyId, FxApi, Machine, RenderState, RendererApi, Shell, Tower, TowerId, ViewState, Enemy, Zone } from '../types';
import { MANIFEST, facingIndex, type BoardFrontSprite, type Frame, type Manifest } from '../art/manifest';
import * as CONFIG from '../config';
import { SM_CARRIER, SM_MARKED, SM_WITHERED } from '../data/marks';
import { TM_SHOWPIECE, TM_PICK, TM_ASCENDED, TM_COOLED, TM_PATRON, TM_CHILLED, TM_PAID, TM_LOOKOUT, TM_SPUN } from '../data/marks';
import { TIERS } from '../data/abilities';
import { ArtBank, type TowerPick } from './art';
import type { Img } from './loader';
import { Baked, bakeTowerMarker, bakeUnitMarker, canvas, rgba, MARK_SLOW, MARK_FROZEN, MARK_POISON0, MARK_BURN0, MARK_EXPOSED, MARK_CRACKED, MARK_GILD0, MARK_CHARGE0, type Spr } from './bake';
import { buildFallbackBoard } from './fallback';
import { FallbackMachineLook, SpriteMachineLook, FRAME_IDS, machineOf, machineRep, rankModules, type MachineCtx, type MachineLook } from './machine';
import {
  DayFx, MAX_P, MAX_PROJ, MAX_BEAMS, MAX_BOLTS, BOLT_PTS, MAX_RINGS, MAX_TEXTS, PROJ_IX,
  K_PUFF, K_FIRE, K_FLASH, K_SPARK, K_CHUNK, K_COIN, K_SHARD, K_BUBBLE, K_SCORCH, K_GLINT, K_RETICLE, K_CROSS,
  BEAM_CONTRAIL, BEAM_LASER, BEAM_RAIL, BEAM_COLOR, RING_SHOCK, RING_SELECT, RING_IN, PUFF_DUST, PUFF_WHITE, PUFF_DARK, PUFF_SMOKE,
  type FxHost,
} from './dayfx';
import {
  COLS, ROWS, VIEW_ROWS, PPT, TAU, NAGES, FAMILY_IX, UNIT_IX, ROLE, BIG_UNIT, UNIT_CLASS, FIRST_AGE, WAVES_PER_AGE,
  towerAge, towerFamily, towerAdvancedAt, worldAgeOf, enemyAge, enemyWalk, enemyUnit, enemyStatus, shellProj, clampAge,
  familyOfTowerId, unitOfEnemyId,
  SM_SLOWED, SM_FROZEN, SM_POISONED, SM_BURNING, SM_EXPOSED, SM_CRACKED, SM_GILDED, SM_CHARGED,
  type AgeIx,
} from './vtypes';

const MAX_ITEMS = 2048;
const NBUCKET = 512;      // sort buckets: 1/24 tile each over y -2 .. 19
const BUCKET_PER_TILE = 24;
const BAR_COLS = 14, BAR_ROWS = 45; // health-bar thinning grid: 0.75 x 0.4 tiles over y -1.5 .. 16.5
const MAX_BARS = 512;
const PIP_COLS = 20, PIP_ROWS = 50; // kind-pip thinning grid: 0.5 x 0.36 tiles over y -1.5 .. 16.5
const FLASH_SLOTS = 4096; // per-enemy hit-flash state, by id (collisions only shorten a flash)
const FLASH_GAP = 0.3;    // s between two flash pulses of one enemy
const MAX_MACH = 160;      // machines per frame (one per tile at most)
const MACH_ITEM = 1 << 21; // sort items at or above this (and below FRONT_ITEM + ...) are empty machines
const FRONT_ITEM = 1 << 20; // sort items at or above this are front-scenery sprites: FRONT_ITEM + slot * 4096 + index
const FRONT_ALL = 1, FRONT_ABOVE = 2, FRONT_BELOW = 3;
const SWEEP_MS = 1500;
const SWEEP_WAIT_MS = 2500; // longest wait for the new board before sweeping to a stand-in
const FONT = "'Chakra Petch', system-ui, -apple-system, sans-serif";

const SPARK_COLS = ['#FFE680', '#E8FBFF', '#D9B8FF', '#FFD23F', '#C6FF7A', '#FFFFFF'];
const CHUNK_COLS = ['#6B5236', '#8C8880', '#C8281E', '#4A4E56', '#8A6234', '#6E1410'];
const BOLT_COLS: [string, string][] = [['rgba(70,20,140,0.55)', '#B98BFF'], ['rgba(20,50,140,0.55)', '#8FB8FF'], ['rgba(0,80,90,0.55)', '#7FF6FF']];

interface TextSlot { c: HTMLCanvasElement; g: CanvasRenderingContext2D; w: number; h: number; str: string; kind: string; color: string }
interface Icon { c: HTMLCanvasElement; kind: 0 | 1; id: string; age: number; exact: boolean; px: number }

export class SpriteRenderer implements RendererApi {
  tile = 36;
  top = 18;
  /** Images the current view still waits for (board, units, towers on the board; icons not counted). */
  loading = 0;
  /** Things drawn with substitute art last frame (board, unit sheets by age, tower forms): 0 once all is loaded and baked. */
  standins = 0;
  private formSeen = new Uint8Array(8 * NAGES);
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private S = 36;
  private W = 360; private H = 540;
  private sized = false;
  private st: RenderState | null = null;
  private fx: DayFx;
  readonly art: ArtBank;
  private bk: Baked | null = null;
  private fallback: HTMLCanvasElement | null = null;
  private fallbackKey = '';

  // world age and the sweep
  private shownAge: AgeIx = 0;
  private sweepFrom: AgeIx = 0;
  private sweepTo: AgeIx = 0;
  private sweepT0 = -1;      // ms when the sweep line started moving
  private sweepAsk = -1;     // ms when the change was seen (waiting for the new board)
  private sweepY = -1;       // board y of the line (tiles), meaningful while sweepT0 >= 0
  private lastTick = 0;

  // per-frame buffers (no allocation in draw)
  private keys = new Float32Array(MAX_ITEMS);
  private items = new Int32Array(MAX_ITEMS);
  private sorted = new Int32Array(MAX_ITEMS);
  private counts = new Int32Array(NBUCKET + 1);
  private uFace = new Int16Array(MAX_ITEMS);  // per enemy: facing index
  private uSprite = new Int16Array(MAX_ITEMS); // per enemy: sprite index (-1 marker)
  private uSheet = new Int8Array(MAX_ITEMS);  // per enemy: sheet age drawn (-1 marker)
  private uStat = new Int32Array(MAX_ITEMS);
  private uElite = new Uint8Array(MAX_ITEMS);
  private markTop = new Int32Array(3);
  /** Screen rects (x, y, w, h) of boss and champion name, bar and crest blocks this frame. */
  private res = new Float32Array(32);
  private nRes = 0;
  private markVal = new Float64Array(3);
  private pipOcc = new Uint8Array(PIP_COLS * PIP_ROWS);
  private eliteBase = new Map<number, number>();
  private sheetFor = new Int8Array(NAGES);
  private bossFor = new Int8Array(NAGES);
  private grid = new Int16Array(COLS * ROWS);
  private bucketA = new Int16Array(MAX_P);
  private bucketN = new Int16Array(8);
  private bucketOff = new Int16Array(8);
  private mz = new Float32Array(3);
  private mz2 = new Float32Array(3);
  /** Where each lobbed shell left (ground x, ground y, height, launch time t0), fixed at the first frame that
   *  sees it so a turret turning to its next target does not drag shells already in flight. The simulation
   *  pools its shell objects, so an entry is valid only while its t0 matches. */
  private shStart = new WeakMap<Shell, Float64Array>();

  private textSlots: TextSlot[] = [];
  private labels = new Map<string, HTMLCanvasElement>();
  private icons: Icon[] = [];
  private iconVersion = -1;
  private ox = 0; private oy = 0;

  constructor(private canvas: HTMLCanvasElement, fx: FxApi, private view: ViewState, manifest: Manifest = MANIFEST) {
    this.fx = fx instanceof DayFx ? fx : new DayFx();
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.art = new ArtBank(manifest);
    const host: FxHost = {
      towerAt: (x, y, fam, fam2) => this.towerAt(x, y, fam, fam2),
      muzzle: (t, out) => this.muzzle(t, out),
      worldAge: () => this.shownAge,
      towers: () => this.st?.towers ?? [],
    };
    this.fx.host = host;
    try {
      const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
      if (fonts) fonts.ready?.then(() => { for (const t of this.textSlots) t.str = '\u0000'; this.labels.clear(); }, () => {});
    } catch { /* fallback font */ }
  }

  setState(state: RenderState): void {
    this.st = state;
    this.shownAge = worldAgeOf(state);
    this.sweepY = -1; this.sweepT0 = -1; this.sweepAsk = -1;
    this.fx.ageEvent = -1;
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    const tile = Math.max(4, Math.min(cssW / COLS, cssH / VIEW_ROWS));
    const d = Math.min(Math.max(dpr || 1, 1), 2);
    const w = tile * COLS, h = tile * VIEW_ROWS;
    const W = Math.round(w * d), H = Math.round(h * d);
    this.tile = tile;
    this.top = tile / 2;
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    if (this.sized && W === this.W && H === this.H && d === this.dpr) return;
    this.sized = true;
    this.dpr = d; this.W = W; this.H = H;
    this.S = W / COLS;
    this.canvas.width = W; this.canvas.height = H;
    this.bk = new Baked(this.S);
    for (const t of this.textSlots) t.str = '\u0000';
    this.labels.clear();
    this.fallbackKey = '';
  }

  // ---------- FxHost ----------

  // ---------- machines (mastery rework) ----------

  /** Machines drawn by the machine look this frame (not legacy), their modules ranked (main first), the union
   *  of their modules' marks and whether any module is boosted. */
  private collectMachines(st: RenderState): void {
    let n = 0;
    const add = (m: Machine): void => {
      if (m.legacy || n >= MAX_MACH || this.machIx(m) >= 0) return;
      this.machList[n] = m;
      this.machIndex.set(m, n);
      if (!this.machRanked[n]) this.machRanked[n] = [];
      const rn = rankModules(m, this.machRanked[n]);
      this.machRankN[n] = rn;
      let mk = 0, bf = 0;
      for (let q = 0; q < m.modules.length; q++) { const t = m.modules[q]; mk |= t.marks ?? 0; if (t.buffed) bf = 1; }
      this.machMarks[n] = mk; this.machBuffed[n] = bf;
      n++;
      this.machN = n;
    };
    this.machN = 0;
    const ms = st.machines;
    if (ms) for (let i = 0; i < ms.length; i++) add(ms[i]);
    const ts = st.towers;
    for (let i = 0; i < ts.length; i++) { const m = machineOf(ts[i]); if (m) add(m); }
    this.machN = n;
  }
  /** Index of a machine in this frame's list, or -1. */
  private machIx(m: Machine): number {
    const i = this.machIndex.get(m);
    return i !== undefined && i < this.machN && this.machList[i] === m ? i : -1;
  }
  /** False for the modules of a machine other than the one that stands for it (they are drawn by the machine). */
  private standsAlone(t: Tower): boolean {
    const m = machineOf(t);
    return !m || machineRep(m) === t;
  }
  private machN = 0;
  private machList: Machine[] = [];
  private machRanked: Tower[][] = [];
  private machRankN = new Int32Array(MAX_MACH);
  private machMarks = new Int32Array(MAX_MACH);
  private machBuffed = new Uint8Array(MAX_MACH);
  private machIndex = new WeakMap<Machine, number>();
  private mlook: MachineLook = new SpriteMachineLook(
    (frame, nowMs) => this.art.machineBoard(frame, nowMs),
    new FallbackMachineLook((fam) => this.bk!.ring[FAMILY_IX[fam]], FONT),
    (fam) => this.bk!.ring[FAMILY_IX[fam]]);
  /** A stand-in machine for the placement preview of a new machine (level 1, no modules). */
  private ghostM = { id: -1, c: 0, r: 0, x: 0.5, y: 0.5, legacy: false, level: 1, worldAge: 0, points: 1, pointsLeft: 1, overdrive: 0, spent: 0, nodes: [], modules: [], main: null, frame: 3, mode: 'first' } as unknown as Machine;
  private mc: MachineCtx = { ctx: null as unknown as CanvasRenderingContext2D, S: 1, k: 1, dpr: 1, nowMs: 0, time: 0 };

  private rebuildGrid(st: RenderState): void {
    this.grid.fill(-1);
    const ts = st.towers;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (t.c >= 0 && t.c < COLS && t.r >= 0 && t.r < ROWS) this.grid[t.r * COLS + t.c] = i;
    }
  }

  /** Tower whose centre is at (x, y). On a machine's tile: its module of family `fam` (else `fam2`), else the
   *  main module; the effects layer passes the family a shot belongs to, since shots carry only coordinates. */
  private towerAt(x: number, y: number, fam?: string, fam2?: string): Tower | null {
    const t = this.towerAtTile(x, y);
    const m = t ? machineOf(t) : null;
    if (!m) return t;
    if (fam) {
      const mods = m.modules;
      for (let q = 0; q < mods.length; q++) if (mods[q].type === fam) return mods[q];
      if (fam2) for (let q = 0; q < mods.length; q++) if (mods[q].type === fam2) return mods[q];
    }
    return machineRep(m) ?? t;
  }

  private towerAtTile(x: number, y: number): Tower | null {
    const st = this.st;
    if (!st) return null;
    const c = Math.floor(x), r = Math.floor(y);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return null;
    let i = this.grid[r * COLS + c];
    const ts = st.towers;
    if (i < 0 || i >= ts.length || ts[i].c !== c || ts[i].r !== r) {
      // grid is from the last frame: a tower built this tick; search
      i = -1;
      for (let k = 0; k < ts.length; k++) if (ts[k].c === c && ts[k].r === r) { i = k; break; }
      if (i < 0) return null;
    }
    return ts[i];
  }

  /** Muzzle of the tower's current facing: out[0], out[2] = ground point under it (tiles from the tower centre),
   *  out[1] = height above that point (tiles). Uses the manifest's `grounds` when present; without them the
   *  whole vertical offset counts as height (the ground point is the tile centre row). */
  private muzzle(t: Tower, out: Float32Array): void {
    const mach = machineOf(t);
    if (mach) {
      // a module that is not the drawn main form: its shots leave from its mark on the pad
      const mi = this.machIx(mach);
      if (mi >= 0 && this.mlook.muzzle(mach, t, this.machRanked[mi], this.machRankN[mi], out)) return;
      const rep = machineRep(mach);
      if (rep && rep !== t) { this.muzzle(rep, out); return; }
    }
    const p = this.art.tower(towerFamily(t), towerAge(t), performance.now());
    const tf = this.fx.towers.get(t.id);
    const barrel = tf ? tf.barrel : 0;
    out[2] = 0;
    if (p) {
      const tu = p.form.turret;
      if (tu && tu.muzzles.length) {
        const f = tu.spin ? 4 : facing16(t.angle);
        const list = tu.muzzles[f] ?? tu.muzzles[0];
        if (list && list.length) {
          const bi = barrel % list.length;
          const g = tu.grounds?.[f]?.[bi];
          setMuzzle(out, list[bi], g);
          return;
        }
      }
      const ms = p.form.muzzles;
      if (ms && ms.length) { const bi = barrel % ms.length; setMuzzle(out, ms[bi], p.form.grounds?.[bi]); return; }
      out[0] = Math.cos(t.angle) * 0.2; out[1] = (p.form.top * 0.75) / PPT;
      return;
    }
    out[0] = Math.cos(t.angle) * 0.3; out[1] = 0.4;
  }

  // ---------- frame ----------

  draw(nowMs: number): void {
    const ctx = this.ctx;
    const st = this.st;
    const fx = this.fx;
    const bk = this.bk;
    const low = this.view.quality === 'low';
    fx.low = low;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (!st || !bk) { ctx.fillStyle = '#4C6630'; ctx.fillRect(0, 0, this.W, this.H); return; }
    const S = this.S, k = S / PPT;
    const time = st.time;

    // ---- housekeeping: icons, memory, world age ----
    if (this.art.version !== this.iconVersion) this.refreshIcons(nowMs);
    else if (this.icons.length && nowMs - this.lastTick > 500) this.keepIcons(nowMs);
    this.rebuildGrid(st);
    this.collectMachines(st);
    this.ageStep(st, nowMs);
    if (nowMs - this.lastTick > 1000) {
      this.lastTick = nowMs;
      const keepB = this.art.keepBoard, keepU = this.art.keepUnits, keepS = this.art.keepBoss;
      keepB.fill(0); keepU.fill(0); keepS.fill(0);
      keepB[this.shownAge] = 1; keepU[this.shownAge] = 1;
      if (this.sweepT0 >= 0 || this.sweepAsk >= 0) { keepB[this.sweepFrom] = 1; keepB[this.sweepTo] = 1; keepU[this.sweepTo] = 1; keepS[this.sweepTo] = 1; }
      // the boss atlas only around the age-boss wave (it is drawn, and so kept, while a boss is on the board)
      const wa = this.shownAge, wm = st.wave % WAVES_PER_AGE;
      const nearBoss = wm >= WAVES_PER_AGE - 3 || (wm === 0 && st.wave > 0);
      if (nearBoss) keepS[wa] = 1;
      // shortly before the world advances (the age-boss wave), fetch the next board and units
      if (wa < 5 && (wm >= WAVES_PER_AGE - 2 || (wm === 0 && st.wave > 0))) {
        keepB[wa + 1] = 1; keepU[wa + 1] = 1; keepS[wa + 1] = 1;
        this.art.prefetch(wa + 1, nowMs);
      }
      this.art.tick(nowMs);
    }

    // ---- shake ----
    let ox = 0, oy = 0;
    if (fx.shakeAmt > 0.01) {
      const a = fx.shakeAmt * fx.shakeAmt * 0.12 * S;
      ox = Math.round((Math.random() * 2 - 1) * a);
      oy = Math.round((Math.random() * 2 - 1) * a);
      ctx.fillStyle = '#3B4A2A';
      ctx.fillRect(0, 0, this.W, this.H);
    }
    this.ox = ox; this.oy = oy;
    ctx.setTransform(1, 0, 0, 1, ox, oy);

    // ---- board ----
    this.drawBoard(st, nowMs);

    // ---- ground: zones, decals ----
    this.drawZones(st.zones, time, nowMs);
    this.drawDecals();
    this.drawGhostGround(st);

    // ---- resolve units (age, sheet, facing, frame) ----
    const ens = st.enemies;
    const ne = Math.min(ens.length, MAX_ITEMS - 64);
    this.sheetFor.fill(-2); this.bossFor.fill(-2);
    this.markTop.fill(-1); this.markVal.fill(-1);
    const sweeping = this.sweepT0 >= 0, sweepY = this.sweepY;
    for (let i = 0; i < ne; i++) {
      const e = ens[i];
      if (!e.alive) { this.uSheet[i] = -2; continue; }
      let age = enemyAge(e, this.shownAge);
      if (sweeping) { const sa = e.y < sweepY ? this.sweepTo : this.sweepFrom; if (sa > age) age = sa; }
      else if (this.shownAge > age) age = this.shownAge;
      const u = enemyUnit(e);
      const boss = u === 'boss';
      const tab = boss ? this.bossFor : this.sheetFor;
      let sa = tab[age];
      if (sa === -2) { sa = boss ? this.art.bossSheetAge(age, nowMs) : this.art.unitSheetAge(age, nowMs); tab[age] = sa; }
      this.uStat[i] = enemyStatus(e, time);
      if (this.uStat[i] & (SM_EXPOSED | SM_MARKED)) {
        // keep the three toughest marked enemies (they get the full brackets)
        const v = e.maxHp, mt = this.markTop, mv = this.markVal;
        if (v > mv[2]) {
          if (v > mv[0]) { mt[2] = mt[1]; mv[2] = mv[1]; mt[1] = mt[0]; mv[1] = mv[0]; mt[0] = i; mv[0] = v; }
          else if (v > mv[1]) { mt[2] = mt[1]; mv[2] = mv[1]; mt[1] = i; mv[1] = v; }
          else { mt[2] = i; mv[2] = v; }
        }
      }
      this.uElite[i] = u === 'boss' || u === 'champion' ? 0 : this.isElite(e) ? 1 : 0;
      if (sa < 0) { this.uSheet[i] = -1; this.uSprite[i] = UNIT_CLASS[u]; this.uFace[i] = 0; continue; }
      const p = this.art.unit(sa, u, age);
      if (!p) { this.uSheet[i] = -1; this.uSprite[i] = UNIT_CLASS[u]; this.uFace[i] = 0; continue; }
      const kd = p.kind;
      const f = facingIndex(e.hx, e.hy, kd.facings);
      let fr = 0;
      if (kd.frames > 1) fr = Math.floor((enemyWalk(e) / kd.stride) * kd.frames) % kd.frames;
      if (fr < 0) fr += kd.frames;
      let si = f * kd.frames + fr;
      if (si >= kd.sprites.length) si = si % kd.sprites.length;
      this.uSheet[i] = sa; this.uFace[i] = f; this.uSprite[i] = si;
    }

    // ---- what the view still waits for ----
    {
      let w = this.art.boardWaiting(this.shownAge) || this.art.frontWaiting(this.shownAge) ? 1 : 0;
      let sub = this.art.boardAge(this.shownAge, nowMs) === this.shownAge ? 0 : 1;
      for (let a = 0; a < NAGES; a++) {
        if (this.sheetFor[a] !== -2 && this.sheetFor[a] !== a) { sub++; if (this.art.unitWaiting(a)) w++; }
        if (this.bossFor[a] !== -2 && this.bossFor[a] !== a) { sub++; if (this.art.bossWaiting(a)) w++; }
      }
      const seen = this.formSeen;
      seen.fill(0);
      const ts = st.towers;
      for (let i = 0; i < ts.length; i++) {
        if (!this.standsAlone(ts[i])) continue;
        const mach = machineOf(ts[i]);
        const fid = mach ? FRAME_IDS[mach.frame] ?? null : null;
        if (fid && this.art.hasMachineBoard(fid)) {
          // drawn from the machine atlas (the fallback form stands in until it is decoded)
          if (this.art.machineBoard(fid, nowMs) === null) { w++; sub++; }
          continue;
        }
        const fam = towerFamily(ts[i]), age = towerAge(ts[i]);
        const slot = FAMILY_IX[fam] * NAGES + age;
        if (seen[slot]) continue;
        seen[slot] = 1;
        if (this.art.towerWaiting(fam, age)) w++;
        const p = this.art.tower(fam, age, nowMs);
        if (!p || !p.exact) sub++;
        // a tower that can take its age step: have its next form ready so the Advance never shows a stand-in
        if (age < 5 && (ts[i].ageUps ?? 0) >= 5) this.art.prefetchForm(fam, age + 1, nowMs);
      }
      this.loading = w;
      this.standins = sub;
    }

    // ---- shadows ----
    this.drawShadows(st, ne, nowMs);
    this.drawBossRings(st, ne, nowMs, k);

    // ---- rings, range, selection ----
    this.drawRings(st, nowMs);

    // ---- everything standing, sorted by ground y ----
    const n = this.sortItems(st, ne);
    const sorted = this.sorted;
    for (let q = 0; q < n; q++) {
      const it = sorted[q];
      if (it < 0) this.drawTower(st.towers[-it - 1], nowMs, time, k);
      else if (it >= MACH_ITEM) {
        const q = it - MACH_ITEM, m = this.machList[q];
        this.mlook.body(this.machCtx(nowMs), m, this.machRanked[q], 0);
        this.drawMachineMarks(m, nowMs);
      }
      else if (it >= FRONT_ITEM) this.drawFront((it - FRONT_ITEM) >> 12, (it - FRONT_ITEM) & 4095, k);
      else this.drawUnit(ens[it], it, time, k);
    }
    this.drawSells(k);
    this.drawRelay(st, nowMs);

    // ---- overhead marks ----
    this.drawOverhead(st, ne, nowMs, time, k);

    // ---- lobbed shells, effects, texts ----
    this.drawShells(st, time, k, nowMs);
    this.drawFx(k, nowMs);
    this.drawTexts();

    // ---- sweep band, flashes ----
    if (this.sweepT0 >= 0) {
      const y = (this.sweepY + 0.5) * S;
      ctx.drawImage(bk.sweep.c, 0, y - bk.sweep.ay, this.W, bk.sweep.h);
    }
    if (fx.leakFlash > 0.02) {
      ctx.globalAlpha = fx.leakFlash * 0.5;
      ctx.fillStyle = '#E0281E';
      ctx.fillRect(0, this.H - S * 0.35, this.W, S * 0.35);
      ctx.globalAlpha = 1;
    }
    if (fx.bossFlash > 0.02) {
      ctx.globalAlpha = fx.bossFlash * 0.18;
      ctx.fillStyle = '#FFF6E0';
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.globalAlpha = 1;
    }

    // ---- placement ghost ----
    this.drawGhost(st, nowMs, k);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- world age and the sweep ----------

  private ageStep(st: RenderState, nowMs: number): void {
    const fx = this.fx;
    let want = worldAgeOf(st);
    if (fx.ageEvent >= 0) { want = Math.max(want, fx.ageEvent) as AgeIx; fx.ageEvent = -1; }
    if (this.sweepT0 < 0 && this.sweepAsk < 0) {
      if (want < this.shownAge) { this.shownAge = want; return; } // a new run
      if (want > this.shownAge) {
        this.sweepFrom = this.shownAge; this.sweepTo = want;
        this.sweepAsk = nowMs;
        this.art.boardAge(want, nowMs);
        this.art.unitSheetAge(want, nowMs);
      }
    }
    if (this.sweepAsk >= 0) {
      // wait (a little) for the new board so the sweep reveals real art, never blocking a frame
      const to = this.sweepTo;
      const ready = !this.art.baked(to) || (this.art.boardAge(to, nowMs) === to && this.art.unitSheetAge(to, nowMs) === to);
      if (ready || nowMs - this.sweepAsk > SWEEP_WAIT_MS) { this.sweepAsk = -1; this.sweepT0 = nowMs; this.sweepY = -0.5; }
    }
    if (this.sweepT0 >= 0) {
      const p = (nowMs - this.sweepT0) / SWEEP_MS;
      if (p >= 1) {
        this.shownAge = this.sweepTo; this.sweepY = -1; this.sweepT0 = -1;
        return;
      }
      const e = p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
      this.sweepY = -0.6 + e * (VIEW_ROWS + 0.2);
      // dust and sparkle along the line
      if (!this.fx.low && Math.random() < 0.35) {
        const x = Math.random() * COLS;
        this.fx.p(K_PUFF, Math.random() < 0.5 ? PUFF_DUST : PUFF_WHITE, x, this.sweepY, 0.05, 0, 0.2, 0.15, 0.5, 0.14, 0.2, 1.5);
      }
    }
  }

  private boardFor(age: number, nowMs: number): Img | HTMLCanvasElement {
    const a = this.art.boardAge(age, nowMs);
    this.boardDrawn = -1;
    if (a >= 0) { const img = this.art.boardImage(a); if (img) { this.boardDrawn = a; return img; } }
    const st = this.st!;
    const key = `${this.W}x${this.H}:${age}`;
    if (key !== this.fallbackKey || !this.fallback) {
      this.fallback = buildFallbackBoard(this.fallback, st.path, this.W, this.H, this.S, age);
      this.fallbackKey = key;
    }
    return this.fallback;
  }

  private drawBoard(_st: RenderState, nowMs: number): void {
    const ctx = this.ctx;
    this.frontCut[0] = 0; this.frontCut[1] = 0;
    if (this.sweepT0 < 0) {
      const b = this.boardFor(this.shownAge, nowMs);
      ctx.drawImage(b, 0, 0, b.width, b.height, 0, 0, this.W, this.H);
      this.setFront(0, this.boardDrawn, FRONT_ALL, nowMs);
      return;
    }
    // below the line: the old age; above it: the new one (each with its own front scenery, cut at the line)
    const old = this.boardFor(this.sweepFrom, nowMs);
    ctx.drawImage(old, 0, 0, old.width, old.height, 0, 0, this.W, this.H);
    this.setFront(1, this.boardDrawn, FRONT_BELOW, nowMs);
    const nb = this.boardFor(this.sweepTo, nowMs);
    const fy = Math.max(0, Math.min(1, (this.sweepY + 0.5) / VIEW_ROWS));
    this.frontLine = this.H * fy;
    if (fy > 0) {
      const sh = nb.height * fy;
      ctx.drawImage(nb, 0, 0, nb.width, sh, 0, 0, this.W, this.H * fy);
      this.setFront(0, this.boardDrawn, FRONT_ABOVE, nowMs);
    }
  }

  /** Front-scenery overlay slot: the sprites of the board image actually drawn (exact age only; none over
   *  the fallback board or before the overlay atlas is decoded), and which side of the sweep line they keep. */
  private setFront(slot: number, age: number, cut: number, nowMs: number): void {
    const f = age >= 0 ? this.art.boardFront(age, nowMs) : null;
    if (!f || !f.sprites.length) return;
    this.frontImg[slot] = f.img; this.frontList[slot] = f.sprites; this.frontCut[slot] = cut;
  }

  /** One front-scenery sprite (in the y-sorted pass), cut at the sweep line when the board is changing. */
  private drawFront(slot: number, si: number, k: number): void {
    const img = this.frontImg[slot]!, sp = this.frontList[slot][si], f = sp.frame;
    const w = f[2], h = f[3];
    let x0 = sp.at[0] * k - f[4] * k, y0 = sp.at[1] * k - f[5] * k;
    if (k === 1) { x0 = Math.round(x0); y0 = Math.round(y0); }
    let sy = 0, sh = h;
    const cut = this.frontCut[slot];
    if (cut !== FRONT_ALL) {
      const c = (this.frontLine - y0) / k; // source rows above the line
      if (cut === FRONT_ABOVE) { if (c <= 0) return; if (c < h) sh = c; }
      else { if (c >= h) return; if (c > 0) { sy = c; sh = h - c; } }
    }
    this.ctx.drawImage(img, f[0], f[1] + sy, w, sh, x0, y0 + sy * k, w * k, sh * k);
  }

  // ---------- ground ----------

  private drawZones(zs: readonly Zone[], time: number, nowMs: number): void {
    if (!zs.length) return;
    const ctx = this.ctx, S = this.S, bk = this.bk!;
    let plague = 0;
    this.plagueDirty = false;
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      const kind = z.kind ?? 'pool';
      let a = 1;
      const age = time - z.born;
      if (age < 0.25) a = age / 0.25;
      if (z.until !== Infinity) { const left = z.until - time; if (left < 0.6) a = Math.min(a, left / 0.6); }
      if (a <= 0) continue;
      const gx = z.x * S, gy = (z.y + 0.5) * S, r = z.r * S;
      switch (kind) {
        case 'pool': {
          // Plague pool: drawn into the shared plague layer (a darker rim ellipse under a lighter body, so where
          // pools overlap they merge into one shape with one outer rim), composited once at low opacity below;
          // only the bubbles go straight onto the board
          const g = this.plagueLayer();
          if (!g) break;
          plague++; this.growBox(gx, gy, r * 1.05);
          g.globalAlpha = a;
          g.fillStyle = '#2F6A12';
          g.beginPath(); g.ellipse(gx, gy, r * 0.95, r * 0.77, 0, 0, TAU); g.fill();
          g.fillStyle = '#8ED83A';
          g.beginPath(); g.ellipse(gx, gy, r * 0.86, r * 0.68, 0, 0, TAU); g.fill();
          a *= 0.6;
          const b = bk.bubble;
          for (let q = 0; q < 3; q++) {
            const ph = (time * 0.8 + q * 0.33 + i * 0.17) % 1;
            const an = q * 2.1 + i * 1.3;
            ctx.globalAlpha = a * (1 - ph);
            ctx.drawImage(b.c, gx + Math.cos(an) * r * 0.45 - b.ax, gy + Math.sin(an) * r * 0.3 - b.ay - ph * 4);
          }
          break;
        }
        case 'miasma': case 'cloud': {
          // into the plague layer too, so overlapping clouds and pools never add up past its one opacity
          const g = this.plagueLayer();
          if (!g) break;
          plague++; this.growBox(gx, gy, r * 1.4);
          const p = bk.puff[4];
          g.globalAlpha = a * 0.8;
          for (let q = 0; q < 3; q++) {
            const an = time * 0.4 + q * 2.1 + i;
            g.drawImage(p.c, gx + Math.cos(an) * r * 0.3 - r, gy + Math.sin(an) * r * 0.2 - r * 0.8, r * 2, r * 1.6);
          }
          break;
        }
        case 'scar': {
          const x1 = z.x1 * S, y1 = (z.y1 + 0.5) * S;
          ctx.globalAlpha = a;
          ctx.lineCap = 'round';
          ctx.lineWidth = Math.max(3, 0.16 * S);
          ctx.strokeStyle = 'rgba(10,60,50,0.5)';
          ctx.beginPath(); ctx.moveTo(gx, gy + 1); ctx.lineTo(x1, y1 + 1); ctx.stroke();
          ctx.lineWidth *= 0.7;
          ctx.strokeStyle = ROLE.marksman;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(x1, y1); ctx.stroke();
          break;
        }
        case 'road': {
          // Golden Road: a thin gilded sheen on the road surface along the lane's own path (the samples the
          // units walk) between the zone's two ends: a translucent gold wash, two fine gold edges and a slow
          // glint travelling along it. The road, units and gate stay readable.
          const path = this.st?.path;
          if (!path || !path.n) break;
          const span = this.roadSpan(z, path);
          const i0 = span[0], i1 = span[1];
          if (i1 <= i0) break;
          const w = Math.max(4, Math.min(z.r * 2, 0.7) * S), hw = w / (2 * S);
          const step = 3; // every 0.15 tiles
          const px = path.px, py = path.py, tx = path.tx, ty = path.ty;
          ctx.lineJoin = 'round';
          ctx.beginPath();
          for (let q = i0; ; q = Math.min(i1, q + step)) {
            const X = px[q] * S, Y = (py[q] + 0.5) * S;
            if (q === i0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
            if (q === i1) break;
          }
          ctx.lineCap = 'butt';
          ctx.globalAlpha = a * 0.2; ctx.lineWidth = w; ctx.strokeStyle = '#F6CF4A'; ctx.stroke();
          ctx.globalAlpha = a * 0.55; ctx.lineCap = 'round';
          ctx.setLineDash([0.35 * S, 3 * S]); ctx.lineDashOffset = -(nowMs / 1000) * S * 0.9 - i * S;
          ctx.lineWidth = w * 0.35; ctx.strokeStyle = '#FFF6D8'; ctx.stroke();
          ctx.setLineDash([]); ctx.lineDashOffset = 0;
          ctx.globalAlpha = a * 0.5; ctx.lineWidth = Math.max(1, 1.2 * this.dpr); ctx.strokeStyle = '#FFE08A';
          ctx.beginPath();
          for (let side = -1; side <= 1; side += 2) {
            for (let q = i0; ; q = Math.min(i1, q + step)) {
              const X = (px[q] - ty[q] * hw * side) * S, Y = (py[q] + tx[q] * hw * side + 0.5) * S;
              if (q === i0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
              if (q === i1) break;
            }
          }
          ctx.stroke();
          ctx.lineJoin = 'miter';
          break;
        }
        case 'dust': {
          ctx.globalAlpha = a * 0.5;
          ctx.fillStyle = '#F2C431';
          ctx.beginPath(); ctx.ellipse(gx, gy, r, r * 0.8, 0, 0, TAU); ctx.fill();
          const gl = bk.glint[0];
          for (let q = 0; q < 4; q++) {
            const ph = (nowMs / 900 + q * 0.25 + i * 0.1) % 1;
            ctx.globalAlpha = a * Math.sin(ph * Math.PI);
            ctx.drawImage(gl.c, gx + Math.cos(q * 1.9 + i) * r * 0.6 - gl.ax, gy + Math.sin(q * 2.7 + i) * r * 0.5 - gl.ay);
          }
          break;
        }
        case 'field': {
          ctx.globalAlpha = a * 0.8;
          ctx.setLineDash([S * 0.15, S * 0.1]);
          ctx.lineWidth = 2 * this.dpr;
          ctx.strokeStyle = ROLE[z.fam as keyof typeof ROLE] ?? '#FFFFFF';
          ctx.beginPath(); ctx.ellipse(gx, gy, r, r, 0, 0, TAU); ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        case 'wave': {
          ctx.globalAlpha = a * 0.85;
          ctx.lineWidth = 0.18 * S; ctx.strokeStyle = 'rgba(220,245,255,0.9)';
          ctx.beginPath(); ctx.ellipse(gx, gy, Math.max(2, r), Math.max(2, r * 0.8), 0, 0, TAU); ctx.stroke();
          break;
        }
        case 'strike': {
          const left = Math.max(0, z.until - time);
          const rr = r * (0.6 + Math.min(1, left) * 0.6);
          ctx.globalAlpha = a;
          ctx.lineWidth = 3 * this.dpr; ctx.strokeStyle = 'rgba(0,0,0,0.5)';
          ctx.beginPath(); ctx.ellipse(gx, gy, rr, rr * 0.8, 0, 0, TAU); ctx.stroke();
          ctx.lineWidth = 1.6 * this.dpr; ctx.strokeStyle = '#FF4A3A';
          ctx.beginPath(); ctx.ellipse(gx, gy, rr, rr * 0.8, 0, 0, TAU);
          ctx.moveTo(gx - rr * 1.2, gy); ctx.lineTo(gx + rr * 1.2, gy); ctx.moveTo(gx, gy - rr); ctx.lineTo(gx, gy + rr); ctx.stroke();
          break;
        }
      }
    }
    if (plague && this.plagueC) {
      // one composite of the touched area: soft, low opacity, lower still when the board is busy
      const b = this.pBox;
      const x0 = Math.max(0, Math.floor(b[0])), y0 = Math.max(0, Math.floor(b[1]));
      const x1 = Math.min(this.W, Math.ceil(b[2])), y1 = Math.min(this.H, Math.ceil(b[3]));
      if (x1 > x0 && y1 > y0) {
        ctx.globalAlpha = 0.34 * (1 - 0.35 * this.fx.load);
        ctx.drawImage(this.plagueC, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** The offscreen layer plague pools and clouds are drawn into (board size, cleared once per frame on first
   *  use). Drawn onto the board, never read back. */
  private plagueLayer(): CanvasRenderingContext2D | null {
    if (!this.plagueC || this.plagueC.width !== this.W || this.plagueC.height !== this.H) {
      this.plagueC = canvas(this.W, this.H);
      this.plagueG = this.plagueC.getContext('2d');
      this.plagueDirty = false;
      this.pBox.fill(0);
    }
    const g = this.plagueG;
    if (!g) return null;
    if (!this.plagueDirty) {
      // clear only what was drawn last time
      const b = this.pBox;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
      if (b[2] > b[0]) g.clearRect(b[0] - 2, b[1] - 2, b[2] - b[0] + 4, b[3] - b[1] + 4);
      b[0] = Infinity; b[1] = Infinity; b[2] = -Infinity; b[3] = -Infinity;
      this.plagueDirty = true;
    }
    return g;
  }
  private growBox(x: number, y: number, r: number): void {
    const b = this.pBox;
    if (x - r < b[0]) b[0] = x - r; if (y - r < b[1]) b[1] = y - r;
    if (x + r > b[2]) b[2] = x + r; if (y + r > b[3]) b[3] = y + r;
  }
  private pBox = new Float64Array([0, 0, 0, 0]);
  private plagueC: HTMLCanvasElement | null = null;
  private plagueG: CanvasRenderingContext2D | null = null;
  private plagueDirty = false;

  private drawDecals(): void {
    const fx = this.fx, ctx = this.ctx, S = this.S, bk = this.bk!;
    for (let i = 0; i < MAX_P; i++) {
      if (!fx.pAlive[i] || fx.pKind[i] !== K_SCORCH) continue;
      const f = fx.pLife[i] / fx.pMax[i];
      const s = bk.scorch[fx.pCol[i]];
      const r = fx.pSize[i] * S;
      ctx.globalAlpha = Math.min(1, f * 2);
      ctx.drawImage(s.c, fx.px[i] * S - r, (fx.py[i] + 0.5) * S - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- shadows ----------

  private drawShadows(st: RenderState, ne: number, nowMs: number): void {
    const ctx = this.ctx, S = this.S, k = S / PPT;
    ctx.globalAlpha = 1;
    const ts = st.towers;
    const mc = this.machCtx(nowMs);
    for (let q = 0; q < this.machN; q++) if (this.machRankN[q] === 0) this.mlook.shadow(mc, this.machList[q], this.machRanked[q], 0);
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (!this.standsAlone(t)) continue;
      const mach = machineOf(t), mi = mach ? this.machIx(mach) : -1;
      if (mi >= 0 && this.mlook.shadow(mc, mach!, this.machRanked[mi], this.machRankN[mi])) continue;
      const p = this.art.tower(towerFamily(t), towerAge(t), nowMs);
      if (!p) continue;
      const sh = p.form.shadow;
      const fr = sh.frames.length > 1 ? sh.frames[(p.form.turret?.spin ? spinFacing(st.time) : facing16(t.angle)) % sh.frames.length] : sh.frames[0];
      if (fr) frame(ctx, p.img, fr, t.x * S, (t.y + 0.5) * S + dropY(t, st.time, S), k * sh.scale);
    }
    const ens = st.enemies;
    for (let i = 0; i < ne; i++) {
      const sa = this.uSheet[i];
      if (sa < 0) continue;
      const e = ens[i];
      const p = this.art.unit(sa, enemyUnit(e), sa);
      if (!p) continue;
      const sh = p.kind.shadow;
      const fr = sh.frames.length > 1 ? sh.frames[this.uFace[i] % sh.frames.length] : sh.frames[0];
      if (fr) frame(ctx, p.img, fr, e.x * S, (e.y + 0.5) * S, k * sh.scale);
    }
    // lobbed shells: shadows on the ground
    const bk = this.bk!;
    const shs = st.shells;
    for (let i = 0; i < shs.length; i++) {
      const s = shs[i];
      const u = clamp01((st.time - s.t0) / s.dur);
      const o = this.shellStart(s);
      const sx0 = o[0], sy0 = o[1];
      const gx = (sx0 + (s.x1 - sx0) * u) * S, gy = (sy0 + (s.y1 - sy0) * u + 0.5) * S;
      const h = o[2] * (1 - u) + arcH(s.x0, s.y0, s.x1, s.y1, s.high ?? 1) * 4 * u * (1 - u);
      const sz = (s.size ?? 1) * (0.3 + 0.15 / (1 + h)) * S;
      ctx.globalAlpha = 0.5 / (1 + h * 1.5);
      ctx.drawImage(bk.blob.c, gx - sz, gy - sz * 0.62, sz * 2, sz * 1.24);
    }
    // direct shots in an arc (pebbles, arrows, bolts)
    const fx = this.fx;
    const blob = bk.blob;
    for (let i = 0; i < MAX_PROJ; i++) {
      if (!fx.jAlive[i] || fx.jArc[i] <= 0) continue;
      const u = fx.jT[i] / fx.jDur[i];
      const gx = (fx.jx0[i] + (fx.jx1[i] - fx.jx0[i]) * u) * S, gy = (fx.jy0[i] + (fx.jy1[i] - fx.jy0[i]) * u + 0.5) * S;
      const sz = 0.07 * S;
      ctx.globalAlpha = 0.35;
      ctx.drawImage(blob.c, gx - sz, gy - sz * 0.62, sz * 2, sz * 1.24);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- rings ----------

  private drawRings(st: RenderState, nowMs: number): void {
    const ctx = this.ctx, S = this.S, bk = this.bk!;
    const ts = st.towers;
    const sel = this.view.selected;
    // range of the selected tower, on the ground; a machine's other weapon modules get thin rings in their colours
    const selM = sel ? machineOf(sel) : null;
    if (sel && selM) {
      const mods = selM.modules;
      for (let q = 0; q < mods.length; q++) {
        const o = mods[q];
        if (o === sel || !(o.s.range > 0)) continue;
        ctx.beginPath(); ctx.arc(o.x * S, (o.y + 0.5) * S, o.s.range * S, 0, TAU);
        ctx.lineWidth = 2.4 * this.dpr; ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.stroke();
        ctx.lineWidth = 1.1 * this.dpr; ctx.strokeStyle = rgba(ROLE[towerFamily(o)], 0.85); ctx.stroke();
      }
    }
    if (sel && ts.indexOf(sel) >= 0 && sel.s.range > 0) {
      const gx = sel.x * S, gy = (sel.y + 0.5) * S, r = sel.s.range * S;
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath(); ctx.arc(gx, gy, r, 0, TAU); ctx.fill();
      ctx.lineWidth = 3.5 * this.dpr; ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.stroke();
      ctx.lineWidth = 1.8 * this.dpr; ctx.strokeStyle = rgba(ROLE[towerFamily(sel)], 0.95); ctx.stroke();
      if ((sel.marks ?? 0) & TM_LOOKOUT) {
        ctx.lineWidth = 1 * this.dpr; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath(); ctx.arc(gx, gy, r + 0.08 * S, 0, TAU); ctx.stroke();
      }
    }
    const mc = this.machCtx(nowMs);
    for (let q = 0; q < this.machN; q++) if (this.machRankN[q] === 0) this.mlook.ground(mc, this.machList[q], this.machRanked[q], 0, 0);
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      if (!this.standsAlone(t)) continue;
      const gx = t.x * S, gy = (t.y + 0.5) * S;
      const ring = bk.ring[FAMILY_IX[towerFamily(t)]];
      const mach = machineOf(t), mi = mach ? this.machIx(mach) : -1;
      if (mi >= 0) this.mlook.ground(mc, mach!, this.machRanked[mi], this.machRankN[mi], this.machMarks[mi]);
      else ctx.drawImage(ring.c, Math.round(gx - ring.ax), Math.round(gy - ring.ay));
      const m = mi >= 0 ? this.machMarks[mi] : t.marks ?? 0;
      if (m & TM_SHOWPIECE) {
        ctx.globalAlpha = 0.7;
        ctx.drawImage(ring.c, gx - ring.ax * 1.18, gy - ring.ay * 1.18, ring.w * 1.18, ring.h * 1.18);
        ctx.globalAlpha = 1;
      }
      if (m & TM_ASCENDED) {
        ctx.globalAlpha = 0.5 + 0.3 * Math.sin(nowMs / 300);
        ctx.drawImage(bk.ringSel.c, gx - bk.ringSel.ax * 1.1, gy - bk.ringSel.ay * 1.1, bk.ringSel.w * 1.1, bk.ringSel.h * 1.1);
        ctx.globalAlpha = 1;
      }
    }
    const sm = this.selMachine();
    if (sm && !(sel && sel.host === sm)) {
      const gx = sm.x * S, gy = (sm.y + 0.5) * S;
      const p = 1 + 0.06 * Math.sin(nowMs / 160);
      const r = bk.ringSel;
      ctx.drawImage(r.c, gx - r.ax * p, gy - r.ay * p, r.w * p, r.h * p);
    }
    if (sel && ts.indexOf(sel) >= 0) {
      const gx = sel.x * S, gy = (sel.y + 0.5) * S;
      const p = 1 + 0.06 * Math.sin(nowMs / 160);
      const r = bk.ringSel;
      ctx.drawImage(r.c, gx - r.ax * p, gy - r.ay * p, r.w * p, r.h * p);
    }
    // rally tethers
    let any = false;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const l = t.link ?? -1;
      if (l < 0) continue;
      let o: Tower | null = null;
      for (let q = 0; q < ts.length; q++) if (ts[q].id === l) { o = ts[q]; break; }
      if (!o) continue;
      if (!any) { ctx.beginPath(); any = true; }
      ctx.moveTo(t.x * S, (t.y + 0.5) * S); ctx.lineTo(o.x * S, (o.y + 0.5) * S);
    }
    if (any) {
      ctx.lineWidth = 3 * this.dpr; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
      ctx.setLineDash([6 * this.dpr, 5 * this.dpr]); ctx.lineDashOffset = -nowMs / 40;
      ctx.lineWidth = 1.5 * this.dpr; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
  }

  /** Relay (Rally Signal path tier 3): thin white light lines between Rallies within the link distance when
   *  either owns it (the simulation's own rule; it has no field for the network, so it is derived here).
   *  Drawn after the standing sprites, between the emitters (the forms' muzzles), so neighbours do not hide them. */
  private drawRelay(st: RenderState, nowMs: number): void {
    const ctx = this.ctx, S = this.S, ts = st.towers;
    let relay = false;
    const L2 = RELAY_LINK * RELAY_LINK + 1e-6;
    for (let i = 0; i < ts.length; i++) {
      const a = ts[i];
      if (a.type !== 'rally') continue;
      const ra = (a.paths?.[2] ?? 0) >= 3;
      for (let q = i + 1; q < ts.length; q++) {
        const o = ts[q];
        if (o.type !== 'rally' || !(ra || (o.paths?.[2] ?? 0) >= 3)) continue;
        const dx = o.x - a.x, dy = o.y - a.y;
        if (dx * dx + dy * dy > L2) continue;
        if (!relay) { ctx.beginPath(); relay = true; }
        this.muzzle(a, this.mz2);
        ctx.moveTo((a.x + this.mz2[0]) * S, (a.y + this.mz2[2] + 0.5 - this.mz2[1]) * S);
        this.muzzle(o, this.mz2);
        ctx.lineTo((o.x + this.mz2[0]) * S, (o.y + this.mz2[2] + 0.5 - this.mz2[1]) * S);
      }
    }
    if (!relay) return;
    const d = this.dpr;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 3 * d; ctx.strokeStyle = 'rgba(0,30,60,0.3)'; ctx.stroke();
    ctx.lineWidth = 1.3 * d; ctx.strokeStyle = 'rgba(235,248,255,0.9)'; ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.setLineDash([2 * d, 14 * d]); ctx.lineDashOffset = -nowMs / 25;
    ctx.lineWidth = 3 * d; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.setLineDash([]); ctx.lineDashOffset = 0;
  }

  // ---------- sorting ----------

  /** Towers and live units sorted by ground y: counting sort into 1/24-tile buckets (stable, O(n)), then an
   *  insertion pass on the exact keys, which is nearly free because the buckets leave almost nothing out of order. */
  private sortItems(st: RenderState, ne: number): number {
    const keys = this.keys, items = this.items, counts = this.counts, sorted = this.sorted;
    let n = 0;
    const ts = st.towers;
    for (let i = 0; i < ts.length && n < MAX_ITEMS; i++) { if (!this.standsAlone(ts[i])) continue; keys[n] = ts[i].y; items[n++] = -i - 1; }
    // machines without modules (bare pads) stand in the sort too
    for (let q = 0; q < this.machN && n < MAX_ITEMS; q++) if (this.machRankN[q] === 0) { keys[n] = this.machList[q].y; items[n++] = MACH_ITEM + q; }
    const ens = st.enemies;
    for (let i = 0; i < ne && n < MAX_ITEMS; i++) { if (this.uSheet[i] === -2) continue; keys[n] = ens[i].y; items[n++] = i; }
    // front scenery sprites (static per age, ~13): merged into the same sort by their ground y
    for (let slot = 0; slot < 2; slot++) {
      if (!this.frontCut[slot]) continue;
      const l = this.frontList[slot];
      for (let q = 0; q < l.length && n < MAX_ITEMS; q++) { keys[n] = l[q].y; items[n++] = FRONT_ITEM + slot * 4096 + q; }
    }
    counts.fill(0);
    for (let i = 0; i < n; i++) {
      let b = ((keys[i] + 2) * BUCKET_PER_TILE) | 0;
      if (b < 0) b = 0; else if (b >= NBUCKET) b = NBUCKET - 1;
      counts[b + 1]++;
    }
    for (let b = 0; b < NBUCKET; b++) counts[b + 1] += counts[b];
    const tmpK = this.uKeyTmp;
    for (let i = 0; i < n; i++) {
      let b = ((keys[i] + 2) * BUCKET_PER_TILE) | 0;
      if (b < 0) b = 0; else if (b >= NBUCKET) b = NBUCKET - 1;
      const o = counts[b]++;
      sorted[o] = items[i]; tmpK[o] = keys[i];
    }
    for (let i = 1; i < n; i++) {
      const kk = tmpK[i];
      if (kk >= tmpK[i - 1]) continue;
      const it = sorted[i];
      let j = i - 1;
      while (j >= 0 && tmpK[j] > kk) { tmpK[j + 1] = tmpK[j]; sorted[j + 1] = sorted[j]; j--; }
      tmpK[j + 1] = kk; sorted[j + 1] = it;
    }
    return n;
  }
  private uKeyTmp = new Float32Array(MAX_ITEMS);
  // front scenery: two slots (the board, or during the sweep the new board above the line and the old below)
  private boardDrawn = -1;
  private frontImg: (Img | null)[] = [null, null];
  private frontList: (readonly BoardFrontSprite[])[] = [[], []];
  private frontCut = new Int8Array(2);
  private frontLine = 0;
  private barOcc = new Uint8Array(BAR_COLS * BAR_ROWS);
  private barIx = new Int32Array(MAX_BARS);

  // ---------- standing things ----------

  /** Marks of a machine (pips, level) drawn right after its body, in the sort order. */
  private drawMachineMarks(m: Machine, nowMs: number): void {
    const mi = this.machIx(m);
    if (mi < 0) return;
    const f = this.fx.machineFx(m.id);
    const sel = this.view.selected;
    const selected = (!!sel && sel.host === m) || this.selMachine() === m;
    this.mlook.marks(this.machCtx(nowMs), m, this.machRanked[mi], this.machRankN[mi], f ? f.node : -1e9, f ? f.nodeFam : '', f ? f.level : -1e9, selected);
    // things to do on this machine: points to spend (a bobbing gold plus), a free item slot while the stash holds
    // an item (a violet socket)
    const ctx = this.ctx, S = this.S, d = this.dpr;
    // above the machine, clear of its modules (the look's top; the main form's top for the fallback)
    const r = Math.max(3.5 * d, 0.075 * S);
    let top = this.mlook.top(m, this.machRanked[mi], this.machRankN[mi], nowMs);
    if (top <= 0) { const rep = machineRep(m); const p = rep ? this.art.tower(towerFamily(rep), towerAge(rep), nowMs) : null; top = p ? p.form.top : 30; }
    let x = m.x * S + 0.22 * S;
    const y = (m.y + 0.5) * S - top * (S / PPT) - r - 2 * d + Math.sin(nowMs / 220 + m.id) * 0.02 * S;
    if ((m.pointsLeft ?? 0) > 0) {
      ctx.fillStyle = 'rgba(14,10,8,0.85)'; dot(ctx, x, y, r + 1.4 * d);
      ctx.fillStyle = '#FFD23F'; dot(ctx, x, y, r);
      const a = r * 0.6, t = Math.max(1, r * 0.2);
      ctx.fillStyle = '#3A2600';
      ctx.fillRect(x - a, y - t, a * 2, t * 2); ctx.fillRect(x - t, y - a, t * 2, a * 2);
      x -= r * 2.4;
    }
    const mm = m as Machine & { items?: readonly (string | null)[] };
    // items: one entry per slot, null = free
    if ((this.view as ViewState & { stashHasItem?: boolean }).stashHasItem && mm.items && mm.items.indexOf(null) >= 0) {
      ctx.fillStyle = 'rgba(14,10,8,0.85)'; ctx.fillRect(x - r - 1.4 * d, y - r - 1.4 * d, (r + 1.4 * d) * 2, (r + 1.4 * d) * 2);
      ctx.fillStyle = '#B98BFF'; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.fillStyle = '#2A1650'; ctx.fillRect(x - r * 0.45, y - r * 0.45, r * 0.9, r * 0.9);
    }
  }
  /** The machine the shell selected (ViewState.selectedMachine, read defensively: may be a machine without modules). */
  private selMachine(): Machine | null {
    return (this.view as ViewState & { selectedMachine?: Machine | null }).selectedMachine ?? null;
  }
  private machCtx(nowMs: number): MachineCtx {
    const c = this.mc;
    c.ctx = this.ctx; c.S = this.S; c.k = this.S / PPT; c.dpr = this.dpr; c.nowMs = nowMs; c.time = this.st?.time ?? 0;
    return c;
  }

  private drawTower(t: Tower, nowMs: number, time: number, k: number): void {
    const m = machineOf(t);
    const mi = m ? this.machIx(m) : -1;
    if (mi < 0 || !this.mlook.body(this.machCtx(nowMs), m!, this.machRanked[mi], this.machRankN[mi])) this.drawTowerBody(t, nowMs, time, k);
    if (m) this.drawMachineMarks(m, nowMs);
  }

  private drawTowerBody(t: Tower, nowMs: number, time: number, k: number): void {
    const ctx = this.ctx, S = this.S, bk = this.bk!;
    const fam = towerFamily(t);
    const gx = t.x * S;
    let gy = (t.y + 0.5) * S + dropY(t, time, S);
    // the Advance: a short pop while the new form appears
    let sc = 1;
    const adv = towerAdvancedAt(t);
    if (adv >= 0 && time - adv < 0.5 && time >= adv) { const p = (time - adv) / 0.5; sc = 1 + 0.22 * Math.sin(p * Math.PI) * (1 - p * 0.5); }
    const p = this.art.tower(fam, towerAge(t), nowMs);
    if (!p) {
      const m = bk.towerMarker[FAMILY_IX[fam]];
      ctx.drawImage(m.c, Math.round(gx - m.ax), Math.round(gy - m.ay));
      if (fam !== 'treasury' && fam !== 'rally' && fam !== 'snare') {
        const tm = bk.turretMarker;
        const c = Math.cos(t.angle), s = Math.sin(t.angle);
        ctx.setTransform(c, s * 0.8, -s, c * 0.8 + 0.2, gx + this.ox, gy - 30 * k + this.oy);
        ctx.drawImage(tm.c, -tm.ax - t.recoil * 3 * k, -tm.ay);
        ctx.setTransform(1, 0, 0, 1, this.ox, this.oy);
      }
      return;
    }
    const kk = k * sc;
    frame(ctx, p.img, p.form.base, gx, gy, kk);
    const tu = p.form.turret;
    if (tu && tu.frames.length) {
      const spin = tu.spin === true;
      const f = spin ? spinFacing(time) : facing16(t.angle);
      const fr = tu.frames[f % tu.frames.length];
      let rx = 0, ry = 0;
      if (!spin && t.recoil > 0) { rx = -Math.cos(t.angle) * t.recoil * 3 * k; ry = -Math.sin(t.angle) * t.recoil * 2.4 * k; }
      frame(ctx, p.img, fr, gx + rx, gy + ry, kk);
    } else if (p.form.idle && p.form.idle.frames.length) {
      const id = p.form.idle;
      const spun = ((t.marks ?? 0) & TM_SPUN) !== 0;
      const fr = id.frames[Math.floor(nowMs / 1000 * id.fps * (spun ? 2 : 1)) % id.frames.length];
      frame(ctx, p.img, fr, gx, gy, kk);
    }
  }

  private drawUnit(e: Enemy, i: number, time: number, k: number): void {
    const ctx = this.ctx, S = this.S, bk = this.bk!;
    const gx = e.x * S, gy = (e.y + 0.5) * S;
    const sa = this.uSheet[i];
    const st = this.uStat[i];
    if (sa < 0) {
      const m = bk.unitMarker[this.uSprite[i]];
      ctx.drawImage(m.c, Math.round(gx - m.ax), Math.round(gy - m.ay));
      const fa = this.flashAlpha(e, time);
      if (fa > 0.05) { ctx.globalAlpha = fa * 0.5; ctx.drawImage(m.c, Math.round(gx - m.ax), Math.round(gy - m.ay - 1)); ctx.globalAlpha = 1; }
      this.bodyMarks(st, gx, gy, 16 * k, time, i);
      return;
    }
    const u = enemyUnit(e);
    const p = this.art.unit(sa, u, sa)!;
    const fr = p.kind.sprites[this.uSprite[i]];
    let kk = st & SM_WITHERED ? k * 0.85 : k;
    if (this.uElite[i]) kk *= 1.15; // elites (three times the health) stand a little larger
    if (st & SM_CARRIER) {
      const h = this.bk!.puff[4];
      const r = (p.kind.radius * 2.2 + 6) * k;
      ctx.globalAlpha = 0.45;
      ctx.drawImage(h.c, gx - r - e.hx * r * 0.5, gy - r * 0.9 - e.hy * r * 0.4, r * 2, r * 1.6);
      ctx.globalAlpha = 1;
    }
    frame(ctx, p.img, fr, gx, gy, kk);
    if (st & SM_WITHERED && p.sil) { ctx.globalAlpha = 0.3; frame(ctx, p.sil, fr, gx, gy, kk); ctx.globalAlpha = 1; }
    // hit flash and the frozen look: the unit's own ice-white silhouette over it. The flash is a short pulse
    // started by a fresh hit, at most once per FLASH_GAP per enemy (under sustained fire the simulation's flash
    // stays near 1, which used to paint the sprite white), weaker on champions and bosses.
    const frozen = (st & SM_FROZEN) !== 0;
    const big = u === 'boss' ? 2 : u === 'champion' ? 1 : 0;
    let a = this.flashAlpha(e, time) * (big === 2 ? 0.3 : big === 1 ? 0.45 : 0.6);
    if (frozen) a = Math.max(a, big ? 0.25 : 0.4);
    if (a > 0.02 && p.sil) { ctx.globalAlpha = a; frame(ctx, p.sil, fr, gx, gy, kk); ctx.globalAlpha = 1; }
    if (st) { const tp = p.kind.tops; this.bodyMarks(st, gx, gy, (tp && tp.length ? tp[this.uFace[i] % tp.length] : p.kind.top) * k * 0.55, time, i); }
  }

  /** Strength 0..1 of an enemy's hit flash now: a 0.12 s pulse from the last fresh hit, refractory FLASH_GAP. */
  private flashAlpha(e: Enemy, time: number): number {
    const h = e.id & (FLASH_SLOTS - 1);
    const prev = this.flPrev[h], f = e.flash;
    this.flPrev[h] = f;
    if (this.flId[h] !== e.id) { this.flId[h] = e.id; this.flT0[h] = -99; }
    if (f > prev + 0.05 && time - this.flT0[h] > FLASH_GAP) this.flT0[h] = time;
    const dt = time - this.flT0[h];
    return dt >= 0 && dt < 0.12 ? 1 - dt / 0.12 : 0;
  }
  private flT0 = new Float64Array(FLASH_SLOTS);
  private flPrev = new Float32Array(FLASH_SLOTS);
  private flId = new Int32Array(FLASH_SLOTS).fill(-1);

  /** Status marks drawn with the unit (in sort order): slowed at the feet, frozen ice, flames, cracks, brackets, sparks. */
  private bodyMarks(st: number, gx: number, gy: number, mid: number, time: number, i: number): void {
    if (!st) return;
    const ctx = this.ctx, m = this.bk!.mark;
    const blink = ((time * 6 + i * 0.37) | 0) & 1;
    if (st & SM_SLOWED) { ctx.globalAlpha = 0.55; spr(ctx, m[MARK_SLOW], gx, gy); ctx.globalAlpha = 1; }
    if (st & SM_FROZEN) spr(ctx, m[MARK_FROZEN], gx, gy);
    if (st & SM_BURNING) spr(ctx, m[MARK_BURN0 + blink], gx, gy);
    if (st & SM_CRACKED) spr(ctx, m[MARK_CRACKED], gx, gy - mid);
    if (st & SM_CHARGED) spr(ctx, m[MARK_CHARGE0 + blink], gx, gy - mid);
    if (st & (SM_EXPOSED | SM_MARKED)) {
      // brackets only on the few highest-value marked enemies; the rest carry a small white dot
      if (i === this.markTop[0] || i === this.markTop[1] || i === this.markTop[2]) spr(ctx, m[MARK_EXPOSED], gx, gy - mid);
      else {
        const r = Math.max(1.6 * this.dpr, 0.035 * this.S);
        ctx.fillStyle = 'rgba(20,14,10,0.8)'; dot(ctx, gx, gy - mid * 1.6, r + this.dpr);
        ctx.fillStyle = '#FFFFFF'; dot(ctx, gx, gy - mid * 1.6, r);
      }
    }
  }

  private drawSells(k: number): void {
    const fx = this.fx, ctx = this.ctx, S = this.S;
    for (const s of fx.sells) {
      if (!s.alive) continue;
      const p = this.art.tower(familyOfTowerId(s.type), s.age, performance.now());
      const f = s.t / 0.45;
      ctx.globalAlpha = 1 - f;
      const gx = s.x * S, gy = (s.y + 0.5) * S + f * 0.25 * S;
      if (p) frame(ctx, p.img, p.form.base, gx, gy, k * (1 - f * 0.3));
      else { const m = this.bk!.towerMarker[FAMILY_IX[familyOfTowerId(s.type)]]; ctx.drawImage(m.c, gx - m.ax, gy - m.ay); }
    }
    ctx.globalAlpha = 1;
  }

  // ---------- overhead ----------

  private drawOverhead(st: RenderState, ne: number, nowMs: number, time: number, k: number): void {
    const ctx = this.ctx, S = this.S, bk = this.bk!, d = this.dpr;
    const ens = st.enemies;
    const u1 = S / PPT;
    // statuses above heads: poisoned bubbles, gilded sparkle
    const m = bk.mark;
    const blink = ((nowMs / 250) | 0) & 1;
    for (let i = 0; i < ne; i++) {
      const s = this.uStat[i];
      if (!(s & (SM_POISONED | SM_GILDED)) || this.uSheet[i] === -2) continue;
      const e = ens[i];
      const top = this.unitTop(e, i) * k;
      const gx = e.x * S, gy = (e.y + 0.5) * S - top;
      if (s & SM_POISONED) spr(ctx, m[MARK_POISON0 + ((blink + i) & 1)], gx - 4 * u1, gy);
      if (s & SM_GILDED) spr(ctx, m[MARK_GILD0 + ((blink + i + 1) & 1)], gx + 5 * u1, gy);
    }
    // health bars: large units only; bosses get a wide labelled bar. In a crowd the bars of ordinary units are
    // thinned to one per patch of board (0.75 x 0.4 tiles), so a packed column of brutes shows a readable
    // scatter of bars instead of a solid green slab. Bosses and champions always get theirs.
    const occ = this.barOcc;
    occ.fill(0);
    let bars = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < ne; i++) {
        if (this.uSheet[i] === -2) continue;
        const e = ens[i];
        const u = enemyUnit(e);
        const head = u === 'boss' || u === 'champion';
        if (head !== (pass === 0)) continue;
        if (!BIG_UNIT[u] || (e.hp >= e.maxHp && e.shield >= e.maxShield && u !== 'boss')) continue;
        const top = this.unitTop(e, i) / PPT;
        const cx = (e.x / 0.75) | 0, cy = ((e.y - top + 1.5) / 0.4) | 0;
        const ci = (cy < 0 ? 0 : cy >= BAR_ROWS ? BAR_ROWS - 1 : cy) * BAR_COLS + (cx < 0 ? 0 : cx >= BAR_COLS ? BAR_COLS - 1 : cx);
        if (!head && occ[ci]) continue;
        occ[ci] = 1;
        if (bars < MAX_BARS) this.barIx[bars++] = i;
      }
    }
    // thinner bars on small boards (a 320 px wide phone has tiles of about 20 CSS px)
    const barK = Math.max(0.6, Math.min(1, this.tile / 38));
    if (bars) {
      ctx.fillStyle = 'rgba(20,16,14,0.8)';
      ctx.beginPath();
      for (let b = 0; b < bars; b++) {
        const i = this.barIx[b], e = ens[i], u = enemyUnit(e);
        const w = (u === 'boss' ? 1.5 : u === 'champion' ? 0.7 : 0.42) * S;
        const h = (u === 'boss' ? 5 : 3.2) * d * barK;
        const x = e.x * S - w / 2, y = (e.y + 0.5) * S - this.unitTop(e, i) * k - h - 4 * d;
        ctx.rect(x - d, y - d, w + 2 * d, h + 2 * d);
      }
      ctx.fill();
      for (let b = 0; b < bars; b++) {
        const i = this.barIx[b], e = ens[i], u = enemyUnit(e);
        const w = (u === 'boss' ? 1.5 : u === 'champion' ? 0.7 : 0.42) * S;
        const h = (u === 'boss' ? 5 : 3.2) * d * barK;
        const x = e.x * S - w / 2, y = (e.y + 0.5) * S - this.unitTop(e, i) * k - h - 4 * d;
        const f = clamp01(e.hp / e.maxHp);
        ctx.fillStyle = f > 0.5 ? '#7BDB3A' : f > 0.25 ? '#F2C12E' : '#F0502E';
        ctx.fillRect(x, y, w * f, h);
        if (e.maxShield > 0 && e.shield > 0) { ctx.fillStyle = '#9FE4FF'; ctx.fillRect(x, y, w * clamp01(e.shield / e.maxShield), h * 0.45); }
        if (e.armor > 0 && u !== 'boss') { ctx.lineWidth = d; ctx.strokeStyle = '#AEB8C6'; ctx.strokeRect(x - d * 0.5, y - d * 0.5, w + d, h + d); } // armoured: a steel rim
        if (u === 'boss') {
          const name = this.bossName(e, this.uSheet[i]);
          const lab = this.label(name);
          ctx.drawImage(lab, Math.round(Math.max(2, Math.min(this.W - lab.width - 2, e.x * S - lab.width / 2))), Math.round(y - lab.height - d));
        }
      }
    }
    // kind pips left of the health bar's place, so a warned player can find them: armour (steel shield),
    // Warden shield state (cyan: full, filling arc while recharging, grey with a red slash when broken),
    // Mender (green cross), elite (gold diamond). Thinned to one unit's pips per small patch of board.
    {
      const occ = this.pipOcc;
      occ.fill(0);
      const barK3 = Math.max(0.6, Math.min(1, this.tile / 38));
      const pr = Math.max(3.2 * d, 0.075 * S);
      for (let i = 0; i < ne; i++) {
        if (this.uSheet[i] === -2) continue;
        const e = ens[i];
        const u = enemyUnit(e);
        if (u === 'boss' || u === 'champion') continue;
        const armoured = e.armor > 0, warden = e.maxShield > 0, mender = (e.def?.heal ?? 0) > 0, elite = this.uElite[i] === 1;
        if (!armoured && !warden && !mender && !elite) continue;
        const top = this.unitTop(e, i);
        const cx = (e.x / 0.5) | 0, cy = ((e.y - top / PPT + 1.5) / 0.36) | 0;
        const ci = (cy < 0 ? 0 : cy >= PIP_ROWS ? PIP_ROWS - 1 : cy) * PIP_COLS + (cx < 0 ? 0 : cx >= PIP_COLS ? PIP_COLS - 1 : cx);
        if (occ[ci]) continue;
        occ[ci] = 1;
        const h = 3.2 * d * barK3;
        let x = e.x * S - 0.21 * S - pr - 1.5 * d;
        const y = (e.y + 0.5) * S - top * k - h / 2 - 4 * d;
        if (armoured) { pipArmour(ctx, x, y, pr); x -= pr * 2.1; }
        if (warden) {
          const f = e.maxShield > 0 ? clamp01(e.shield / e.maxShield) : 0;
          const at = (e as Enemy & { shieldAt?: number }).shieldAt ?? -99;
          const recharging = f > 0 && f < 0.999 && time - at > 3;
          pipShield(ctx, x, y, pr, f, recharging ? 0.6 + 0.4 * Math.sin(nowMs / 120) : 1);
          x -= pr * 2.1;
        }
        if (mender) { pipCross(ctx, x, y, pr); x -= pr * 2.1; }
        if (elite) pipElite(ctx, x, y, pr);
      }
      ctx.globalAlpha = 1;
    }
    this.nRes = 0;
    // crests over age bosses (gold on red, above the name) and champions (smaller, red on white), always shown
    const barK2 = Math.max(0.6, Math.min(1, this.tile / 38));
    for (let i = 0; i < ne; i++) {
      if (this.uSheet[i] === -2) continue;
      const e = ens[i];
      const u = enemyUnit(e);
      if (u !== 'boss' && u !== 'champion') continue;
      const boss = u === 'boss';
      const h = (boss ? 5 : 3.2) * d * barK2;
      let y = (e.y + 0.5) * S - this.unitTop(e, i) * k - h - 4 * d;
      if (boss) y -= this.label(this.bossName(e, this.uSheet[i])).height + d;
      const r = Math.max(4 * d, (boss ? 0.13 : 0.09) * S);
      crest(ctx, e.x * S, y - r - 2 * d, r, boss);
      // keep floating numbers off this name / bar / crest block (drawTexts nudges them aside)
      if (this.nRes < 8) {
        const o = this.nRes++ * 4;
        const lw = boss ? this.label(this.bossName(e, this.uSheet[i])).width : 0;
        const bw = Math.max(lw, (boss ? 1.5 : 0.7) * S);
        this.res[o] = e.x * S - bw / 2; this.res[o + 1] = y - 2 * r - 2 * d;
        this.res[o + 2] = bw; this.res[o + 3] = (e.y + 0.5) * S - this.unitTop(e, i) * k - (y - 2 * r - 2 * d);
      }
    }
    // towers: age pips, pending pick, ability meter and pips, received boosts
    const ts = st.towers;
    for (let i = 0; i < ts.length; i++) {
      let t = ts[i];
      if (!this.standsAlone(t)) continue;
      const mach = machineOf(t), mi = mach ? this.machIx(mach) : -1;
      const gx = t.x * S, gy = (t.y + 0.5) * S;
      const b = bk.badge[towerAge(t)];
      if (mi < 0) spr(ctx, b, gx, gy + 0.36 * S); // a machine shows level chevrons instead (drawn with its body)
      const marks = mi >= 0 ? this.machMarks[mi] : t.marks ?? 0;
      if (mi >= 0 ? this.machBuffed[mi] : t.buffed) spr(ctx, bk.boost, gx + b.w / 2 + 6 * u1, gy + 0.36 * S);
      if (mach) {
        // meter and pips: the main module's, else the first module that has them
        const mods = mach.modules;
        if ((t.meter ?? -1) < 0 && (t.pipsMax ?? 0) <= 0) for (let q = 0; q < mods.length; q++) if ((mods[q].meter ?? -1) >= 0 || (mods[q].pipsMax ?? 0) > 0) { t = mods[q]; break; }
      }
      // received boosts: tiny dots left of the badge
      let dx = gx - b.w / 2 - 5 * u1;
      if (marks & (TM_COOLED | TM_CHILLED)) { ctx.fillStyle = '#9FE4FF'; dot(ctx, dx, gy + 0.36 * S, 2.6 * u1); dx -= 6 * u1; }
      if (marks & (TM_PATRON | TM_PAID)) { ctx.fillStyle = '#FFD23F'; dot(ctx, dx, gy + 0.36 * S, 2.6 * u1); }
      if ((t.pendingPicks ?? 0) > 0 || (marks & TM_PICK)) {
        const p = this.art.tower(towerFamily(t), towerAge(t), nowMs);
        const top = (p ? p.form.top : 44) * k;
        spr(ctx, bk.pick, gx, gy - top - 8 * u1 + Math.sin(nowMs / 180 + i) * 2.5 * u1);
      }
      const meter = t.meter ?? -1;
      if (meter >= 0) {
        const rx = 0.42 * S, ry = 0.34 * S;
        ctx.lineCap = 'round';
        ctx.lineWidth = 5 * u1; ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.ellipse(gx, gy, rx, ry, 0, Math.PI * 0.6, Math.PI * 2.4); ctx.stroke();
        ctx.lineWidth = 3 * u1; ctx.strokeStyle = meter >= 1 ? '#FFFFFF' : ROLE[towerFamily(t)];
        ctx.beginPath(); ctx.ellipse(gx, gy, rx, ry, 0, Math.PI * 0.6, Math.PI * (0.6 + 1.8 * clamp01(meter))); ctx.stroke();
        if (meter >= 1) spr(ctx, bk.ready, gx + rx * 0.95, gy - ry * 0.2);
      }
      const pm = t.pipsMax ?? 0;
      if (pm > 0) {
        const n = Math.min(pm, 16);
        for (let q = 0; q < n; q++) {
          const a = Math.PI * 0.62 + (Math.PI * 1.76 * (q + 0.5)) / n;
          ctx.fillStyle = q < (t.pips ?? 0) ? '#FFFFFF' : 'rgba(0,0,0,0.4)';
          dot(ctx, gx + Math.cos(a) * 0.46 * S, gy + Math.sin(a) * 0.37 * S, 2.2 * u1);
        }
      }
    }
  }

  /** Ground mark under age bosses (a slow, strong red ring with a faint red wash) and champions (a lighter,
   *  thinner ring), drawn with the shadows so it never covers a sprite; reads at 39 px tiles. */
  private drawBossRings(st: RenderState, ne: number, nowMs: number, k: number): void {
    const ctx = this.ctx, S = this.S, d = this.dpr, ens = st.enemies;
    for (let i = 0; i < ne; i++) {
      if (this.uSheet[i] === -2) continue;
      const e = ens[i];
      const u = enemyUnit(e);
      if (u !== 'boss' && u !== 'champion') continue;
      const boss = u === 'boss';
      let rad = boss ? 0.62 * S : 0.4 * S;
      if (this.uSheet[i] >= 0) { const p = this.art.unit(this.uSheet[i], u, this.uSheet[i]); if (p) rad = Math.max(rad, p.kind.radius * k * 1.15); }
      const ph = (nowMs / (boss ? 1400 : 1800) + i * 0.13) % 1;
      const gx = e.x * S, gy = (e.y + 0.5) * S;
      if (boss) {
        ctx.globalAlpha = 0.16; ctx.fillStyle = '#E0281E';
        ctx.beginPath(); ctx.ellipse(gx, gy, rad, rad * 0.72, 0, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = boss ? 0.85 : 0.6;
      ctx.lineWidth = (boss ? 4.5 : 3) * d; ctx.strokeStyle = 'rgba(40,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(gx, gy, rad, rad * 0.72, 0, 0, TAU); ctx.stroke();
      ctx.lineWidth = (boss ? 2.6 : 1.6) * d; ctx.strokeStyle = '#FF3B2A'; ctx.stroke();
      // a second ring rolling outward and fading, slowly
      ctx.globalAlpha = (boss ? 0.7 : 0.45) * (1 - ph);
      const r2 = rad * (1 + ph * 0.45);
      ctx.lineWidth = (boss ? 2.2 : 1.4) * d;
      ctx.beginPath(); ctx.ellipse(gx, gy, r2, r2 * 0.72, 0, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Elite: the simulation's `elite` flag; without it, inferred: spawned with about three times the health of
   *  its kind in that wave (its spread is +-30% and elites x3, so anything above 1.6x the wave's base health for the kind is one). */
  private isElite(e: Enemy): boolean {
    const flag = (e as Enemy & { elite?: boolean }).elite;
    if (flag !== undefined) return flag; // the simulation's own flag; the inference below is only a fallback
    const run = (e as Enemy & { run?: { def?: { hpMul?: number } } }).run;
    const hs = (CONFIG as { hpScale?: (w: number) => number }).hpScale;
    if (!run || !hs || e.boss || !e.def) return false;
    const key = e.wave * 16 + UNIT_IX[enemyUnit(e)];
    let base = this.eliteBase.get(key);
    if (base === undefined) {
      if (this.eliteBase.size > 512) this.eliteBase.clear();
      base = e.def.hp * hs(e.wave) * (run.def?.hpMul ?? 1);
      this.eliteBase.set(key, base);
    }
    const h0 = (e as Enemy & { maxHp0?: number }).maxHp0 ?? e.maxHp;
    return base > 0 && h0 > base * 1.6;
  }

  private unitTop(e: Enemy, i: number): number {
    const sa = this.uSheet[i];
    if (sa >= 0) { const p = this.art.unit(sa, enemyUnit(e), sa); if (p) { const tp = p.kind.tops; return tp && tp.length ? tp[this.uFace[i] % tp.length] : p.kind.top; } }
    return [16, 20, 26, 46][UNIT_CLASS[enemyUnit(e)]];
  }

  private bossName(e: Enemy, drawnAge: number): string {
    const age = drawnAge >= 0 ? drawnAge : enemyAge(e, this.shownAge);
    const a = this.art.ageArt(age);
    if (a) return a.boss.name.toUpperCase();
    return ['MAMMOTH', 'WAR ELEPHANT', 'SIEGE TOWER', 'IRONCLAD LOCOMOTIVE', 'TANK', 'HARVESTER'][age];
  }

  private label(str: string): HTMLCanvasElement {
    let c = this.labels.get(str);
    if (c) return c;
    const d = this.dpr;
    const fs = Math.round(Math.max(9, this.tile * 0.28) * d);
    c = canvas(1, 1);
    let g = c.getContext('2d')!;
    g.font = `700 ${fs}px ${FONT}`;
    const w = Math.ceil(g.measureText(str).width) + 6 * d;
    c.width = w; c.height = fs + 6 * d;
    g = c.getContext('2d')!;
    g.font = `700 ${fs}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 3 * d; g.strokeStyle = 'rgba(20,14,10,0.9)';
    g.strokeText(str, w / 2, c.height / 2);
    g.fillStyle = '#FFFFFF'; g.fillText(str, w / 2, c.height / 2);
    this.labels.set(str, c);
    return c;
  }

  // ---------- lobbed shells ----------

  private drawShells(st: RenderState, time: number, k: number, nowMs: number): void {
    const shs = st.shells;
    if (!shs.length) return;
    const ctx = this.ctx, S = this.S, bk = this.bk!;
    for (let i = 0; i < shs.length; i++) {
      const s = shs[i];
      const u = clamp01((time - s.t0) / s.dur);
      if (s.kind === 'bombard' && u < 1) this.directHitPin(st, s, nowMs);
      const H = arcH(s.x0, s.y0, s.x1, s.y1, s.high ?? 1);
      const kind = shellProj(s);
      const pi = PROJ_IX[kind];
      const sz = s.size ?? 1;
      // smoke trail behind gunpowder shells and the glow trail of plasma
      if (kind === 'cannonball' || kind === 'shell' || kind === 'plasma') {
        const pf = kind === 'plasma' ? bk.glint[2] : bk.puff[0];
        for (let q = 3; q >= 1; q--) {
          const uu = u - q * 0.045;
          if (uu <= 0) continue;
          this.shellPos(s, uu, H, this.mz);
          ctx.globalAlpha = 0.45 * (1 - q / 4);
          const r = (kind === 'plasma' ? 0.08 : 0.06 + q * 0.025) * S;
          ctx.drawImage(pf.c, this.mz[0] - r, this.mz[1] - r, r * 2, r * 2);
        }
        ctx.globalAlpha = 1;
      }
      this.shellPos(s, u, H, this.mz);
      const body = bk.proj[pi];
      if (kind === 'shell') {
        // nose along the flight direction on screen
        const du = 0.01;
        const x0 = this.mz[0], y0 = this.mz[1];
        this.shellPos(s, Math.min(1, u + du), H, this.mz);
        const a = Math.atan2(this.mz[1] - y0, this.mz[0] - x0);
        const c = Math.cos(a) * sz, sn = Math.sin(a) * sz;
        ctx.setTransform(c, sn, -sn, c, x0 + this.ox, y0 + this.oy);
        ctx.drawImage(body.c, -body.ax, -body.ay);
        ctx.setTransform(1, 0, 0, 1, this.ox, this.oy);
      } else if (sz !== 1) {
        ctx.drawImage(body.c, this.mz[0] - body.ax * sz, this.mz[1] - body.ay * sz, body.w * sz, body.h * sz);
      } else {
        ctx.drawImage(body.c, Math.round(this.mz[0] - body.ax), Math.round(this.mz[1] - body.ay));
      }
    }
    void k;
  }

  /** Direct Hit (Bombard Heavy path tier 4): while the shell flies, a white pin stands on the enemy it homes
   *  on (the simulation's `aim`, read defensively), or on the landing point when the shell carries no aim. */
  private directHitPin(st: RenderState, s: Shell, nowMs: number): void {
    const aim = (s as Shell & { aim?: Enemy | null }).aim;
    let x = s.x1, y = s.y1, top = 0.12;
    if (aim !== undefined) {
      if (!aim || !aim.alive) return;
      x = aim.x; y = aim.y;
      const i = st.enemies.indexOf(aim);
      top = (i >= 0 && i < MAX_ITEMS ? this.unitTop(aim, i) : 20) / PPT;
    } else {
      const src = this.towerAt(s.x0, s.y0, 'bombard');
      if (!src || (src.paths?.[1] ?? 0) < 4 || Math.abs(src.x - s.x0) > 0.01 || Math.abs(src.y - s.y0) > 0.01) return;
    }
    const ctx = this.ctx, S = this.S, d = this.dpr;
    const gx = x * S, gy = (y + 0.5) * S;
    // a ring on the ground under the target, and a map pin above its head pointing down at it
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2.6 * d; ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(gx, gy, 0.26 * S, 0.2 * S, 0, 0, TAU); ctx.stroke();
    ctx.lineWidth = 1.4 * d; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.globalAlpha = 1;
    const bob = Math.sin(nowMs / 140) * 0.02 * S;
    const tip = gy - top * S - 0.02 * S + bob, head = tip - 0.2 * S, r = 0.065 * S;
    ctx.lineCap = 'round';
    ctx.lineWidth = 3 * d; ctx.strokeStyle = 'rgba(20,16,14,0.85)';
    ctx.beginPath(); ctx.moveTo(gx, tip); ctx.lineTo(gx, head); ctx.stroke();
    ctx.lineWidth = 1.4 * d; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    ctx.fillStyle = 'rgba(20,16,14,0.85)'; dot(ctx, gx, head, r + 1.2 * d);
    ctx.fillStyle = '#FFFFFF'; dot(ctx, gx, head, r);
  }

  /** Path sample range [i0, i1] a line zone covers: the samples nearest its two ends (cached per zone object;
   *  zones are pooled, so the cache is checked against the ends). */
  private roadSpan(z: Zone, path: { n: number; px: Float32Array; py: Float32Array }): Float64Array {
    let c = this.roadCache.get(z);
    if (c && c[2] === z.x && c[3] === z.y && c[4] === z.x1 && c[5] === z.y1 && c[6] === path.n) return c;
    if (!c) { c = new Float64Array(7); this.roadCache.set(z, c); }
    const near = (x: number, y: number): number => {
      let best = 0, bd = Infinity;
      for (let q = 0; q < path.n; q++) { const dx = path.px[q] - x, dy = path.py[q] - y, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = q; } }
      return best;
    };
    const a = near(z.x, z.y), b = near(z.x1, z.y1);
    c[0] = Math.min(a, b); c[1] = Math.max(a, b); c[2] = z.x; c[3] = z.y; c[4] = z.x1; c[5] = z.y1; c[6] = path.n;
    return c;
  }
  private roadCache = new WeakMap<Zone, Float64Array>();

  /** Launch point of a lobbed shell: the ground under the launching tower's muzzle (from the manifest's
   *  `grounds` when present) and the muzzle's height; bomblets and skips start on the ground where they are. */
  private shellStart(s: Shell): Float64Array {
    let o = this.shStart.get(s);
    if (o && o[3] === s.t0) return o;
    if (!o) { o = new Float64Array(4); this.shStart.set(s, o); }
    o[3] = s.t0;
    const src = this.towerAt(s.x0, s.y0, s.kind);
    if (src && Math.abs(src.x - s.x0) < 0.01 && Math.abs(src.y - s.y0) < 0.01) {
      this.muzzle(src, this.mz2);
      o[0] = s.x0 + this.mz2[0]; o[1] = s.y0 + this.mz2[2]; o[2] = Math.max(0, this.mz2[1]);
    } else { o[0] = s.x0; o[1] = s.y0; o[2] = 0; }
    return o;
  }

  /** Screen position of lobbed shell s at flight fraction uu. */
  private shellPos(s: Shell, uu: number, H: number, out: Float32Array): void {
    const o = this.shellStart(s), S = this.S;
    const sx0 = o[0], sy0 = o[1], h0 = o[2];
    out[0] = (sx0 + (s.x1 - sx0) * uu) * S;
    out[1] = (sy0 + (s.y1 - sy0) * uu + 0.5 - (h0 * (1 - uu) + H * 4 * uu * (1 - uu))) * S;
  }

  // ---------- effects ----------

  private drawFx(k: number, _nowMs: number): void {
    const fx = this.fx, ctx = this.ctx, S = this.S, bk = this.bk!, d = this.dpr;
    const u1 = S / PPT;
    // rings on the ground
    for (let i = 0; i < MAX_RINGS; i++) {
      if (!fx.rAlive[i]) continue;
      const p = 1 - fx.rLife[i] / fx.rMax[i];
      const style = fx.rStyle[i];
      const r = fx.rR[i] * S * (style === RING_SHOCK ? 0.3 + 0.7 * Math.sqrt(p) : style === RING_IN ? 1 - 0.85 * p : 0.25 + 0.75 * p);
      const gx = fx.rx[i] * S, gy = (fx.ry[i] + 0.5) * S;
      const a = 1 - p;
      ctx.beginPath(); ctx.ellipse(gx, gy, r, r * 0.82, 0, 0, TAU);
      if (style === RING_SHOCK) {
        ctx.globalAlpha = a * 0.7;
        ctx.lineWidth = (2 + 5 * a) * u1; ctx.strokeStyle = '#D8C49A'; ctx.stroke();
      } else {
        const col = style === RING_SELECT ? '#FFFFFF' : fx.ringCols[fx.rCol[i]] ?? '#FFFFFF';
        ctx.globalAlpha = a;
        ctx.lineWidth = (4 + 3 * a) * u1; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
        ctx.lineWidth = (2 + 2.5 * a) * u1; ctx.strokeStyle = col; ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // projectiles (direct shots) and the streams of fast guns
    this.drawProj(u1);
    this.drawStreams(u1);

    // beams
    for (let i = 0; i < MAX_BEAMS; i++) {
      if (!fx.bAlive[i]) continue;
      const f = fx.bLife[i] / fx.bMax[i];
      const x0 = fx.bx0[i] * S, y0 = (fx.by0[i] + 0.5 - fx.bz0[i]) * S;
      const x1 = fx.bx1[i] * S, y1 = (fx.by1[i] + 0.5 - 0.1) * S;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      const w = fx.bW[i] * S;
      switch (fx.bStyle[i]) {
        case BEAM_CONTRAIL: {
          // a hot streak at first, then a white smoke line that widens and fades
          const age = 1 - f;
          ctx.globalAlpha = f * 0.35; ctx.lineWidth = (2.5 + age * 6) * u1; ctx.strokeStyle = '#5A5A5A'; ctx.stroke();
          ctx.globalAlpha = f * 0.85; ctx.lineWidth = (1.5 + age * 5) * u1; ctx.strokeStyle = '#F4F4F0'; ctx.stroke();
          if (age < 0.18) { ctx.globalAlpha = 1; ctx.lineWidth = 2 * u1; ctx.strokeStyle = '#FFE680'; ctx.stroke(); }
          break;
        }
        case BEAM_LASER: case BEAM_RAIL: {
          ctx.globalAlpha = f * f; ctx.lineWidth = w + 2 * u1; ctx.strokeStyle = 'rgba(0,70,60,0.4)'; ctx.stroke();
          ctx.lineWidth = w * (0.5 + f * 0.5); ctx.strokeStyle = '#3DFFC8'; ctx.stroke();
          ctx.lineWidth = Math.max(1.5 * u1, w * 0.3 * f); ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
          break;
        }
        case BEAM_COLOR: {
          ctx.globalAlpha = f * f * (1 - 0.3 * fx.load); ctx.lineWidth = w + 2 * u1; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
          ctx.lineWidth = w; ctx.strokeStyle = fx.ringCols[fx.bCol[i]] ?? '#FFFFFF'; ctx.stroke();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;

    // lightning: dark edge, coloured body, white core; jagged midpoints re-rolled 30 times a second.
    // Batched: one path per (style, fade step), three strokes each, however many polylines arrive.
    const tick = (fx.time * 30) | 0;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let group = 0; group < 6; group++) {
      const style = group >> 1, fresh = (group & 1) === 0;
      let any = false;
      for (let i = 0; i < MAX_BOLTS; i++) {
        if (!fx.lAlive[i] || fx.lStyle[i] !== style) continue;
        const f = fx.lLife[i] / fx.lMax[i];
        if ((f > 0.5) !== fresh) continue;
        if (!any) { ctx.beginPath(); any = true; }
        const n = fx.lN[i];
        const o = i * BOLT_PTS * 2;
        let h = (fx.lSeed[i] * 2654435761 + tick * 40503) >>> 0;
        let px = fx.lPts[o] * S, py = (fx.lPts[o + 1] + 0.5 - fx.lZ0[i]) * S;
        ctx.moveTo(px, py);
        for (let q = 1; q < n; q++) {
          const x = fx.lPts[o + q * 2] * S, y = (fx.lPts[o + q * 2 + 1] + 0.5 - 0.15) * S;
          const dx = x - px, dy = y - py;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const segs = len > 2 * S ? 6 : 3;
          for (let s2 = 1; s2 <= segs; s2++) {
            h = (h * 1664525 + 1013904223) >>> 0;
            const j = ((h / 4294967296) - 0.5) * Math.min(len * 0.35, 0.3 * S);
            ctx.lineTo(px + dx * s2 / (segs + 1) + nx * j, py + dy * s2 / (segs + 1) + ny * j);
          }
          ctx.lineTo(x, y);
          px = x; py = y;
        }
      }
      if (!any) continue;
      const [edge, body] = BOLT_COLS[style];
      ctx.globalAlpha = fresh ? 1 : 0.55;
      ctx.lineWidth = 6 * u1; ctx.strokeStyle = edge; ctx.stroke();
      ctx.lineWidth = 3.4 * u1; ctx.strokeStyle = body; ctx.stroke();
      ctx.lineWidth = 1.4 * u1; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const puffK = 1 - 0.45 * fx.load;
    // particles: sprites first, then batched sparks and chunks
    const bucketA = this.bucketA, bucketN = this.bucketN, bucketOff = this.bucketOff;
    bucketN.fill(0);
    // count sparks/chunks per colour (sparks use buckets 0..5 by colour, chunks share the same arrays later)
    let nAlive = 0;
    for (let i = 0; i < MAX_P; i++) {
      if (!fx.pAlive[i]) continue;
      nAlive++;
      const kind = fx.pKind[i];
      if (kind === K_SPARK || kind === K_SCORCH || kind === K_CHUNK) continue;
      const f = fx.pLife[i] / fx.pMax[i];
      const gx = fx.px[i] * S, gy = (fx.py[i] + 0.5 - fx.pz[i]) * S;
      switch (kind) {
        case K_PUFF: {
          const s = bk.puff[fx.pCol[i]];
          const r = fx.pSize[i] * S;
          // smoke stays see-through so units and bars read through it; thinner still when effects pile up
          const pc = fx.pCol[i];
          ctx.globalAlpha = Math.min(1, f * 1.8) * (pc === PUFF_DARK || pc === PUFF_SMOKE ? 0.5 : 0.75) * puffK;
          ctx.drawImage(s.c, gx - r, gy - r, r * 2, r * 2);
          break;
        }
        case K_FIRE: {
          const r = fx.pSize[i] * S;
          ctx.globalAlpha = Math.min(1, f * 2.2);
          ctx.drawImage(bk.fire.c, gx - r, gy - r, r * 2, r * 2);
          break;
        }
        case K_FLASH: {
          const s = bk.flash[fx.pCol[i]];
          const r = fx.pSize[i] * S * (0.7 + 0.3 * f);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(1, f * 1.5);
          ctx.drawImage(s.c, gx - r, gy - r, r * 2, r * 2);
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case K_COIN: {
          const s = bk.coin[((fx.time * 14 + i) | 0) & 3];
          ctx.globalAlpha = Math.min(1, f * 3);
          if (fx.pz[i] > 0.02) { const b = bk.blob; ctx.globalAlpha *= 0.6; ctx.drawImage(b.c, gx - b.ax * 0.3, (fx.py[i] + 0.5) * S - b.ay * 0.3, b.w * 0.3, b.h * 0.3); ctx.globalAlpha = Math.min(1, f * 3); }
          ctx.drawImage(s.c, Math.round(gx - s.ax), Math.round(gy - s.ay));
          break;
        }
        case K_SHARD: { const s = bk.shard; ctx.globalAlpha = Math.min(1, f * 2); ctx.drawImage(s.c, Math.round(gx - s.ax), Math.round(gy - s.ay)); break; }
        case K_BUBBLE: { const s = bk.bubble; ctx.globalAlpha = Math.min(1, f * 2); ctx.drawImage(s.c, Math.round(gx - s.ax), Math.round(gy - s.ay)); break; }
        case K_RETICLE: {
          // brackets closing on the target
          const s = bk.mark[MARK_EXPOSED];
          const sc = 1 + 1.6 * f * f;
          ctx.globalAlpha = Math.min(1, f * 4);
          ctx.drawImage(s.c, gx - s.ax * sc, gy - 0.12 * S - s.ay * sc, s.w * sc, s.h * sc);
          break;
        }
        case K_CROSS: {
          const r = fx.pSize[i] * S, t = r * 0.38;
          ctx.globalAlpha = Math.min(1, f * 2.5);
          ctx.fillStyle = 'rgba(10,50,16,0.8)';
          ctx.fillRect(gx - r - 1, gy - t - 1, r * 2 + 2, t * 2 + 2); ctx.fillRect(gx - t - 1, gy - r - 1, t * 2 + 2, r * 2 + 2);
          ctx.fillStyle = '#7CFF86';
          ctx.fillRect(gx - r, gy - t, r * 2, t * 2); ctx.fillRect(gx - t, gy - r, t * 2, r * 2);
          break;
        }
        case K_GLINT: {
          const s = bk.glint[fx.pCol[i]];
          const r = fx.pSize[i] * S * (0.6 + 0.4 * Math.sin(f * Math.PI));
          ctx.globalAlpha = Math.min(1, f * 2);
          ctx.drawImage(s.c, gx - r, gy - r, r * 2, r * 2);
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
    if (nAlive) {
      // sparks: one stroke per colour
      for (let pass = 0; pass < 2; pass++) {
        const wantKind = pass === 0 ? K_CHUNK : K_SPARK;
        bucketN.fill(0);
        for (let i = 0; i < MAX_P; i++) if (fx.pAlive[i] && fx.pKind[i] === wantKind) bucketN[fx.pCol[i] & 7]++;
        let off = 0;
        for (let b = 0; b < 8; b++) { bucketOff[b] = off; off += bucketN[b]; bucketN[b] = 0; }
        for (let i = 0; i < MAX_P; i++) if (fx.pAlive[i] && fx.pKind[i] === wantKind) { const b = fx.pCol[i] & 7; bucketA[bucketOff[b] + bucketN[b]++] = i; }
        for (let b = 0; b < 8; b++) {
          const cnt = bucketN[b];
          if (!cnt) continue;
          ctx.beginPath();
          for (let q = 0; q < cnt; q++) {
            const i = bucketA[bucketOff[b] + q];
            const gx = fx.px[i] * S, gy = (fx.py[i] + 0.5 - fx.pz[i]) * S;
            if (wantKind === K_CHUNK) {
              const s = Math.max(1.5 * d, fx.pSize[i] * S);
              ctx.rect(gx - s / 2, gy - s / 2, s, s);
            } else {
              const sc = 0.035 * S;
              ctx.moveTo(gx, gy);
              ctx.lineTo(gx - fx.pvx[i] * sc, gy - (fx.pvy[i] - fx.pvz[i]) * sc);
            }
          }
          if (wantKind === K_CHUNK) {
            ctx.fillStyle = CHUNK_COLS[b] ?? '#555';
            ctx.fill();
            ctx.lineWidth = 0.8 * d; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.stroke();
          } else {
            ctx.lineCap = 'round';
            ctx.lineWidth = 3 * u1; ctx.strokeStyle = 'rgba(60,30,0,0.35)'; ctx.stroke();
            ctx.lineWidth = 1.6 * u1; ctx.strokeStyle = SPARK_COLS[b] ?? '#FFF'; ctx.stroke();
          }
        }
      }
    }
    void k;
  }

  /** Guns firing faster than the eye can count: a dashed stream from the muzzle to the last target,
   *  white-hot at full Wind-Up (TM_SPUN). Derived from DayFx's per-tower shot cadence. */
  private drawStreams(u1: number): void {
    const st = this.st!, fx = this.fx, ctx = this.ctx, S = this.S;
    const ts = st.towers;
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const tf = fx.towers.get(t.id);
      if (!tf || !tf.stream || fx.time - tf.shot > 0.15) continue;
      this.muzzle(t, this.mz2);
      const x0 = (t.x + this.mz2[0]) * S, y0 = (t.y + this.mz2[2] + 0.5 - this.mz2[1]) * S;
      const x1 = tf.ex * S, y1 = (tf.ey + 0.5 - 0.12) * S;
      const spun = ((t.marks ?? 0) & TM_SPUN) !== 0;
      const col = spun ? '#FFFFFF' : tf.kind <= 2 ? '#D8B070' : tf.kind === 4 ? '#8FF6FF' : '#FFE680';
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = (spun ? 5 : 3.6) * u1; ctx.strokeStyle = spun ? 'rgba(40,80,160,0.6)' : 'rgba(60,35,0,0.55)'; ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.setLineDash([7 * u1, 6 * u1]);
      ctx.lineDashOffset = -fx.time * S * 9;
      ctx.lineWidth = (spun ? 3 : 2) * u1; ctx.strokeStyle = col; ctx.stroke();
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
    }
  }

  private drawProj(u1: number): void {
    const fx = this.fx, ctx = this.ctx, S = this.S;
    // pass 0: pebbles (dark squares); 1: arrow/bolt shafts; 2: arrow heads/fletching; 3: bullets; 4: lasers
    for (let pass = 0; pass < 5; pass++) {
      let any = false;
      ctx.beginPath();
      for (let i = 0; i < MAX_PROJ; i++) {
        if (!fx.jAlive[i]) continue;
        const kind = fx.jKind[i];
        const kp = kind === 0 ? 0 : kind === 1 || kind === 2 ? 1 : kind === 3 ? 3 : kind === 4 ? 4 : -1;
        if (kp < 0 || (pass === 2 ? kp !== 1 : kp !== pass)) continue;
        const u = fx.jT[i] / fx.jDur[i];
        const arc = fx.jArc[i];
        const z = fx.jz0[i] + (fx.jz1[i] - fx.jz0[i]) * u + arc * 4 * u * (1 - u);
        const gx = (fx.jx0[i] + (fx.jx1[i] - fx.jx0[i]) * u) * S;
        const gy = (fx.jy0[i] + (fx.jy1[i] - fx.jy0[i]) * u + 0.5 - z) * S;
        // screen-space direction
        const dzdu = (fx.jz1[i] - fx.jz0[i]) + arc * 4 * (1 - 2 * u);
        let dx = fx.jx1[i] - fx.jx0[i], dy = (fx.jy1[i] - fx.jy0[i]) - dzdu;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l; dy /= l;
        any = true;
        if (pass === 0) { const s = 3.2 * u1; ctx.rect(gx - s / 2, gy - s / 2, s, s); }
        else if (pass === 1) { const L = (kind === 2 ? 0.26 : 0.2) * S; ctx.moveTo(gx, gy); ctx.lineTo(gx - dx * L, gy - dy * L); }
        else if (pass === 2) { const L = (kind === 2 ? 0.26 : 0.2) * S; const f = 0.05 * S; ctx.moveTo(gx - dx * L, gy - dy * L); ctx.lineTo(gx - dx * (L - f), gy - dy * (L - f)); }
        else { const L = (kind === 4 ? 0.3 : 0.34) * S; ctx.moveTo(gx, gy); ctx.lineTo(gx - dx * L, gy - dy * L); }
      }
      if (!any) continue;
      ctx.lineCap = 'round';
      switch (pass) {
        case 0: ctx.fillStyle = '#4A443C'; ctx.fill(); break;
        case 1: ctx.lineWidth = 2.6 * u1; ctx.strokeStyle = '#3B2A18'; ctx.stroke(); ctx.lineWidth = 1.4 * u1; ctx.strokeStyle = '#B08850'; ctx.stroke(); break;
        case 2: ctx.lineWidth = 3 * u1; ctx.strokeStyle = '#F2F2EA'; ctx.stroke(); break;
        case 3: ctx.lineWidth = 3.4 * u1; ctx.strokeStyle = 'rgba(70,40,0,0.45)'; ctx.stroke(); ctx.lineWidth = 1.8 * u1; ctx.strokeStyle = '#FFE680'; ctx.stroke(); break;
        case 4: ctx.lineWidth = 4 * u1; ctx.strokeStyle = 'rgba(0,70,90,0.5)'; ctx.stroke(); ctx.lineWidth = 2.2 * u1; ctx.strokeStyle = '#8FF6FF'; ctx.stroke(); break;
      }
    }
  }

  // ---------- floating text ----------

  private textSlot(i: number, str: string, kind: string, color: string): TextSlot {
    let s = this.textSlots[i];
    if (!s) { const c = canvas(8, 8); s = { c, g: c.getContext('2d')!, w: 0, h: 0, str: '\u0000', kind: '', color: '' }; this.textSlots[i] = s; }
    if (s.str === str && s.kind === kind && s.color === color) return s;
    const d = this.dpr;
    const size = (kind === 'crit' ? 17 : kind === 'dmg' ? 11.5 : 13) * d * Math.max(0.8, Math.min(1.3, this.tile / 38));
    const g = s.g;
    g.font = `700 ${Math.round(size)}px ${FONT}`;
    const w = Math.ceil(g.measureText(str).width + size * 0.6) + 4;
    const h = Math.ceil(size * 1.45) + 4;
    if (s.c.width < w || s.c.height < h) { s.c.width = Math.max(s.c.width, w); s.c.height = Math.max(s.c.height, h); }
    else g.clearRect(0, 0, s.c.width, s.c.height);
    g.font = `700 ${Math.round(size)}px ${FONT}`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const fill = kind === 'crit' ? '#FFE14D' : kind === 'gold' ? '#FFD23F' : kind === 'info' ? (color || '#FFFFFF') : '#FFFFFF';
    const edge = kind === 'gold' ? '#5A3A00' : kind === 'crit' ? '#5A1A00' : 'rgba(18,16,22,0.92)';
    g.lineWidth = Math.max(2.5, size * 0.24); g.strokeStyle = edge;
    g.strokeText(str, w / 2, h / 2);
    g.fillStyle = fill; g.fillText(str, w / 2, h / 2);
    s.w = w; s.h = h; s.str = str; s.kind = kind; s.color = color;
    return s;
  }

  private drawTexts(): void {
    const fx = this.fx, ctx = this.ctx, S = this.S;
    for (let i = 0; i < MAX_TEXTS; i++) {
      if (!fx.xAlive[i]) continue;
      const s = this.textSlot(i, fx.xStr[i], fx.xKind[i], fx.xColor[i]);
      const f = fx.xLife[i] / fx.xMax[i];
      const age = fx.xMax[i] - fx.xLife[i];
      const pop = (fx.xKind[i] === 'crit' && age < 0.12 ? 1 + (0.12 - age) * 4 : 1) * (fx.xScale[i] || 1);
      ctx.globalAlpha = Math.min(1, f * 3);
      let x = Math.max(s.w / 2, Math.min(this.W - s.w / 2, fx.xx[i] * S));
      const y = (fx.xy[i] + 0.5) * S;
      // never over a boss's or champion's name and bar: slide sideways out of the block
      if (fx.xKind[i] !== 'info') {
        const hw = (s.w * pop) / 2, hh = (s.h * pop) / 2;
        for (let q = 0; q < this.nRes; q++) {
          const o = q * 4, rx = this.res[o], ry = this.res[o + 1], rw = this.res[o + 2], rh = this.res[o + 3];
          if (x + hw < rx || x - hw > rx + rw || y + hh < ry || y - hh > ry + rh) continue;
          const left = rx - hw - 2, right = rx + rw + hw + 2;
          x = (x - left < right - x && left >= hw) || right > this.W - hw ? left : right;
        }
      }
      if (pop !== 1) ctx.drawImage(s.c, 0, 0, s.w, s.h, x - (s.w * pop) / 2, y - (s.h * pop) / 2, s.w * pop, s.h * pop);
      else ctx.drawImage(s.c, 0, 0, s.w, s.h, Math.round(x - s.w / 2), Math.round(y - s.h / 2), s.w, s.h);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- placement ghost ----------

  /** Placement hints on the ground (under the front scenery): a faint outline on every free buildable tile,
   *  a red wash on the scenery plots. Only while a tower is being placed. */
  private drawGhostGround(st: RenderState): void {
    if (!this.view.ghost) return;
    const ctx = this.ctx, S = this.S, d = this.dpr;
    // tile hints: a faint outline on every free buildable tile; scenery plots get a red wash instead
    const blocked = st.path?.blocked;
    ctx.beginPath();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (SCENERY[i] || (blocked && blocked[i]) || this.grid[i] >= 0) continue;
      ctx.rect(c * S + 2 * d, (r + 0.5) * S + 2 * d, S - 4 * d, S - 4 * d);
    }
    ctx.lineWidth = 1 * d; ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.stroke();
    ctx.fillStyle = 'rgba(150,20,10,0.22)';
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (SCENERY[r * COLS + c]) ctx.fillRect(c * S + 1, (r + 0.5) * S + 1, S - 2, S - 2);
  }

  private drawGhost(st: RenderState, nowMs: number, k: number): void {
    const gh = this.view.ghost;
    if (!gh) return;
    const ctx = this.ctx, S = this.S, d = this.dpr;
    const fam = familyOfTowerId(gh.type);
    const gx = (gh.c + 0.5) * S, gy = (gh.r + 1) * S;
    // scenery plots are never buildable, whatever the shell says
    const ok = gh.ok && !isScenery(gh.c, gh.r);
    // guides along the row and the column
    ctx.lineWidth = 1 * d;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([4 * d, 4 * d]);
    ctx.beginPath();
    ctx.moveTo(0, gy); ctx.lineTo(this.W, gy);
    ctx.moveTo(gx, 0.5 * S); ctx.lineTo(gx, (ROWS + 0.5) * S);
    ctx.stroke();
    ctx.setLineDash([]);
    // tile
    ctx.fillStyle = ok ? 'rgba(120,255,140,0.28)' : 'rgba(255,70,50,0.32)';
    ctx.fillRect(gh.c * S + 1, (gh.r + 0.5) * S + 1, S - 2, S - 2);
    ctx.lineWidth = 2 * d; ctx.strokeStyle = ok ? '#B8FFC0' : '#FF6A50';
    ctx.strokeRect(gh.c * S + 1, (gh.r + 0.5) * S + 1, S - 2, S - 2);
    // a new machine being placed (the shell sets ghost.machine): a bare pad, no range yet
    if ((gh as { machine?: boolean }).machine) {
      const g = this.ghostM;
      g.c = gh.c; g.r = gh.r; g.x = gh.c + 0.5; g.y = gh.r + 0.5;
      const mc = this.machCtx(nowMs);
      ctx.globalAlpha = ok ? 0.85 : 0.45;
      (g as { frame: number }).frame = this.shownAge;
      this.mlook.ground(mc, g, [], 0, 0);
      ctx.globalAlpha = ok ? 0.85 : 0.45;
      this.mlook.body(mc, g, [], 0);
      this.mlook.marks(mc, g, [], 0, -1e9, '', -1e9, true);
      ctx.globalAlpha = 1;
      if (!ok) {
        ctx.lineWidth = 3 * d; ctx.strokeStyle = '#FF3B2A'; ctx.lineCap = 'round';
        const r = S * 0.22;
        ctx.beginPath(); ctx.moveTo(gx - r, gy - r); ctx.lineTo(gx + r, gy + r); ctx.moveTo(gx + r, gy - r); ctx.lineTo(gx - r, gy + r); ctx.stroke();
      }
      return;
    }
    // range
    const range = ghostRange(gh.type);
    if (range > 0) {
      ctx.beginPath(); ctx.arc(gx, gy, range * S, 0, TAU);
      ctx.fillStyle = ok ? 'rgba(255,255,255,0.1)' : 'rgba(255,80,60,0.1)'; ctx.fill();
      ctx.setLineDash([8 * d, 6 * d]);
      ctx.lineWidth = 1.8 * d; ctx.strokeStyle = ok ? 'rgba(255,255,255,0.85)' : 'rgba(255,110,90,0.85)'; ctx.stroke();
      ctx.setLineDash([]);
    }
    // the form (always the family's first form) at half strength
    const age = FIRST_AGE[fam];
    const p = this.art.tower(fam, age, nowMs);
    ctx.globalAlpha = ok ? 0.7 : 0.4;
    const ring = this.bk!.ring[FAMILY_IX[fam]];
    ctx.drawImage(ring.c, gx - ring.ax, gy - ring.ay);
    if (p) {
      frame(ctx, p.img, p.form.base, gx, gy, k);
      const tu = p.form.turret;
      if (tu && tu.frames.length) frame(ctx, p.img, tu.frames[4 % tu.frames.length], gx, gy, k);
    } else {
      const m = this.bk!.towerMarker[FAMILY_IX[fam]];
      ctx.drawImage(m.c, gx - m.ax, gy - m.ay);
    }
    ctx.globalAlpha = 1;
    if (!ok) {
      ctx.lineWidth = 3 * d; ctx.strokeStyle = '#FF3B2A'; ctx.lineCap = 'round';
      const r = S * 0.22;
      ctx.beginPath(); ctx.moveTo(gx - r, gy - r); ctx.lineTo(gx + r, gy + r); ctx.moveTo(gx + r, gy - r); ctx.lineTo(gx - r, gy + r); ctx.stroke();
    }
  }

  // ---------- icons ----------

  towerIcon(type: TowerId, cssSize: number, tier?: number): HTMLCanvasElement {
    const fam = familyOfTowerId(type);
    const age = Math.max(FIRST_AGE[fam], clampAge(tier ?? FIRST_AGE[fam]));
    return this.icon(0, type, age, cssSize);
  }

  enemyIcon(type: EnemyId, cssSize: number): HTMLCanvasElement {
    return this.icon(1, type, this.shownAge, cssSize);
  }

  private icon(kind: 0 | 1, id: string, age: number, cssSize: number): HTMLCanvasElement {
    const ratio = Math.min(2, Math.max(1, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
    const px = Math.max(8, Math.round(cssSize * ratio));
    for (const ic of this.icons) if (ic.kind === kind && ic.id === id && ic.age === age && ic.px === px) return ic.c;
    const c = canvas(px, px);
    c.style.width = cssSize + 'px'; c.style.height = cssSize + 'px';
    const ic: Icon = { c, kind, id, age, exact: false, px };
    this.icons.push(ic);
    if (this.icons.length > 96) this.icons.shift();
    this.paintIcon(ic, typeof performance !== 'undefined' ? performance.now() : 0);
    return c;
  }

  private refreshIcons(nowMs: number): void {
    this.iconVersion = this.art.version;
    for (const ic of this.icons) if (!ic.exact) this.paintIcon(ic, nowMs);
  }

  /** Icons still drawn from a stand-in keep their atlas wanted so it loads. */
  private keepIcons(nowMs: number): void {
    for (const ic of this.icons) {
      if (ic.exact) continue;
      if (ic.kind === 0) this.art.towerForIcon(familyOfTowerId(ic.id as TowerId), ic.age, nowMs);
      else this.art.unitSheetAge(ic.age, nowMs);
    }
  }

  private paintIcon(ic: Icon, nowMs: number): void {
    const g = ic.c.getContext('2d')!;
    const px = ic.px;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    if (ic.kind === 0) {
      const fam = familyOfTowerId(ic.id as TowerId);
      const p: TowerPick | null = this.art.towerForIcon(fam, ic.age, nowMs);
      if (p) {
        const fr = p.form.turret?.frames[4 % (p.form.turret.frames.length || 1)];
        fitFrames(g, p.img, p.form.base, fr ?? null, px);
        ic.exact = p.exact;
        return;
      }
      const m = bakeTowerMarker(fam, px / 0.95 / PPT);
      drawFit(g, m, px);
      return;
    }
    const u = unitOfEnemyId(ic.id as EnemyId, ic.id === 'boss' ? 30 : 1);
    const sa = u === 'boss' ? this.art.bossSheetAge(ic.age, nowMs) : this.art.unitSheetAge(ic.age, nowMs);
    const p = sa >= 0 ? this.art.unit(sa, u, ic.age) : null;
    if (p) {
      const kd = p.kind;
      const f = facingIndex(0.35, 1, kd.facings);
      fitFrames(g, p.img, kd.sprites[(f * kd.frames) % kd.sprites.length], null, px);
      ic.exact = p.exact;
      return;
    }
    const m = bakeUnitMarker(UNIT_CLASS[u], px / 0.7 / PPT);
    drawFit(g, m, px);
  }

  /**
   * Keep a tower form's atlas wanted (loaded at low priority, then kept) while this is called; it is freed
   * about 6 s after the last call, like any form no longer drawn. For the shell: call about once a second
   * while a tower is one upgrade from its age step or its pick sheet is open, with the age it will reach.
   */
  prefetchTower(type: TowerId, age: AgeIx): void {
    const fam = familyOfTowerId(type);
    const a = clampAge(age);
    if (a < FIRST_AGE[fam]) return;
    this.art.prefetchForm(fam, a, typeof performance !== 'undefined' ? performance.now() : 0);
  }

  /**
   * Keep a machine's art wanted while this is called (about once a second, like prefetchTower): today the family
   * forms of its modules in its frame (the main one is drawn; the others become main when the tree shifts).
   * Real machine sprites will be requested here too, so callers need not change.
   */
  prefetchMachine(m: Machine): void {
    const t = typeof performance !== 'undefined' ? performance.now() : 0;
    const a = clampAge(m.frame);
    for (let q = 0; q < m.modules.length; q++) {
      const fam = familyOfTowerId(m.modules[q].type);
      this.art.prefetchForm(fam, Math.max(FIRST_AGE[fam], a), t);
    }
  }

  /** Decoded art in memory (for the dev page and reports). */
  memory(): { images: number; bytes: number; list: string[] } { return this.art.memory(); }
}

// ---------- helpers ----------

const FALLBACK_RANGE: Record<TowerId, number> = { shooter: 2.4, bombard: 3, snare: 1.8, storm: 2.3, marksman: 5, plague: 2.6, rally: 1.8, treasury: 0 };
function ghostRange(type: TowerId): number {
  const d = (CONFIG.TOWERS as Partial<Record<TowerId, { base?: { range?: number } }>>)[type];
  return d?.base?.range ?? FALLBACK_RANGE[type];
}

function setMuzzle(out: Float32Array, m: readonly [number, number], g: readonly [number, number] | undefined): void {
  out[0] = m[0] / PPT;
  if (g) { out[2] = g[1] / PPT; out[1] = (g[1] - m[1]) / PPT; }
  else { out[2] = 0; out[1] = -m[1] / PPT; }
}
/** Rally Relay link distance in tiles (data: rally.signal.3 numbers.link). */
const RELAY_LINK = (() => {
  const v = (TIERS as Record<string, { numbers?: Record<string, unknown> } | undefined>)['rally.signal.3']?.numbers?.link;
  return typeof v === 'number' && v > 0 ? v : 3;
})();
/** Tiles of the fixed scenery plots (never buildable; config.SCENERY_TILES, read defensively). */
const SCENERY = (() => {
  const m = new Uint8Array(COLS * ROWS);
  const list = (CONFIG as { SCENERY_TILES?: readonly (readonly [number, number])[] }).SCENERY_TILES ?? [];
  for (const [c, r] of list) if (c >= 0 && c < COLS && r >= 0 && r < ROWS) m[r * COLS + c] = 1;
  return m;
})();
function isScenery(c: number, r: number): boolean { return c >= 0 && c < COLS && r >= 0 && r < ROWS && SCENERY[r * COLS + c] === 1; }
function clamp01(v: number): number { return v < 0 ? 0 : v > 1 ? 1 : v; }
function facing16(angle: number): number {
  let i = Math.round(angle / (TAU / 16)) % 16;
  if (i < 0) i += 16;
  return i;
}
function spinFacing(time: number): number { return ((time * 6) | 0) % 16; }
/** Height of a lob's arc in tiles. */
function arcH(x0: number, y0: number, x1: number, y1: number, high: number): number {
  return (0.45 + Math.hypot(x1 - x0, y1 - y0) * 0.22) * high;
}
/** A freshly placed tower drops onto its tile. */
function dropY(t: Tower, time: number, S: number): number {
  const a = time - t.born;
  if (a < 0 || a >= 0.22) return 0;
  const p = 1 - a / 0.22;
  return -p * p * 0.5 * S;
}

function frame(ctx: CanvasRenderingContext2D, img: CanvasImageSource, f: Frame, gx: number, gy: number, k: number): void {
  const w = f[2], h = f[3];
  if (k === 1) ctx.drawImage(img, f[0], f[1], w, h, Math.round(gx - f[4]), Math.round(gy - f[5]), w, h);
  else ctx.drawImage(img, f[0], f[1], w, h, gx - f[4] * k, gy - f[5] * k, w * k, h * k);
}
function spr(ctx: CanvasRenderingContext2D, s: Spr, x: number, y: number): void {
  ctx.drawImage(s.c, Math.round(x - s.ax), Math.round(y - s.ay));
}
function pipBack(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = 'rgba(16,12,10,0.85)'; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r * 0.78, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
}
/** Armour pip: a steel shield on a dark disc. */
function pipArmour(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pipBack(ctx, x, y, r, '#3A3F48');
  const w = r * 0.5;
  ctx.beginPath();
  ctx.moveTo(x - w, y - r * 0.45); ctx.lineTo(x + w, y - r * 0.45); ctx.lineTo(x + w, y + r * 0.05);
  ctx.quadraticCurveTo(x + w * 0.8, y + r * 0.45, x, y + r * 0.6); ctx.quadraticCurveTo(x - w * 0.8, y + r * 0.45, x - w, y + r * 0.05);
  ctx.closePath(); ctx.fillStyle = '#C9D1DC'; ctx.fill();
}
/** Warden shield pip: cyan arc filled to the shield's fraction; grey with a red slash when broken. */
function pipShield(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, f: number, alpha: number): void {
  pipBack(ctx, x, y, r, f > 0 ? '#14404E' : '#4A4A4A');
  if (f > 0) {
    ctx.globalAlpha = alpha;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, r * 0.78, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.closePath();
    ctx.fillStyle = '#7FE6FF'; ctx.fill();
    ctx.globalAlpha = 1;
  } else {
    ctx.lineCap = 'round'; ctx.lineWidth = r * 0.3; ctx.strokeStyle = '#FF4A3A';
    ctx.beginPath(); ctx.moveTo(x - r * 0.45, y + r * 0.45); ctx.lineTo(x + r * 0.45, y - r * 0.45); ctx.stroke();
  }
}
/** Mender pip: a white cross on green. */
function pipCross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pipBack(ctx, x, y, r, '#2FA544');
  const a = r * 0.5, t = r * 0.17;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x - a, y - t, a * 2, t * 2); ctx.fillRect(x - t, y - a, t * 2, a * 2);
}
/** Elite pip: a gold diamond. */
function pipElite(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  pipBack(ctx, x, y, r, '#5A3A00');
  const a = r * 0.55;
  ctx.beginPath(); ctx.moveTo(x, y - a); ctx.lineTo(x + a * 0.75, y); ctx.lineTo(x, y + a); ctx.lineTo(x - a * 0.75, y); ctx.closePath();
  ctx.fillStyle = '#FFD23F'; ctx.fill();
}
/** A small heraldic crest (shield shape) centred at (x, y), half-height r: gold on red for the age boss,
 *  red on white for a champion. */
function crest(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, boss: boolean): void {
  const w = r * 0.85;
  ctx.beginPath();
  ctx.moveTo(x - w, y - r * 0.8); ctx.lineTo(x + w, y - r * 0.8); ctx.lineTo(x + w, y);
  ctx.quadraticCurveTo(x + w * 0.9, y + r * 0.7, x, y + r); ctx.quadraticCurveTo(x - w * 0.9, y + r * 0.7, x - w, y);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = r * 0.45; ctx.strokeStyle = 'rgba(20,10,8,0.85)'; ctx.stroke();
  ctx.fillStyle = boss ? '#C8241B' : '#F4F0E8'; ctx.fill();
  ctx.lineWidth = r * 0.18; ctx.strokeStyle = boss ? '#FFD23F' : '#C8241B'; ctx.stroke();
  // a chevron inside
  ctx.beginPath(); ctx.moveTo(x - w * 0.5, y - r * 0.3); ctx.lineTo(x, y + r * 0.2); ctx.lineTo(x + w * 0.5, y - r * 0.3);
  ctx.lineWidth = r * 0.22; ctx.strokeStyle = boss ? '#FFD23F' : '#C8241B'; ctx.stroke();
}
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

/** Draws base (+ turret) frames fitted into a px x px icon, anchor-aligned. */
function fitFrames(g: CanvasRenderingContext2D, img: CanvasImageSource, base: Frame, top: Frame | null, px: number): void {
  let x0 = -base[4], y0 = -base[5], x1 = base[2] - base[4], y1 = base[3] - base[5];
  if (top) { x0 = Math.min(x0, -top[4]); y0 = Math.min(y0, -top[5]); x1 = Math.max(x1, top[2] - top[4]); y1 = Math.max(y1, top[3] - top[5]); }
  const w = x1 - x0, h = y1 - y0;
  const s = (px * 0.92) / Math.max(w, h);
  const ox = (px - w * s) / 2 - x0 * s, oy = (px - h * s) / 2 - y0 * s;
  g.drawImage(img, base[0], base[1], base[2], base[3], ox - base[4] * s, oy - base[5] * s, base[2] * s, base[3] * s);
  if (top) g.drawImage(img, top[0], top[1], top[2], top[3], ox - top[4] * s, oy - top[5] * s, top[2] * s, top[3] * s);
}
function drawFit(g: CanvasRenderingContext2D, m: Spr, px: number): void {
  const s = (px * 0.92) / Math.max(m.w, m.h);
  g.drawImage(m.c, (px - m.w * s) / 2, (px - m.h * s) / 2, m.w * s, m.h * s);
}

export { NAGES };

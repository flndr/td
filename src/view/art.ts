// Art resolution: which image and frames to draw for a tower form, a unit, a boss or the board, with
// the stand-in rules: the wanted art when it is decoded; else the nearest baked age's art for the same
// family or kind that is already decoded; else null (the caller draws a role-coloured marker).
// Also decides what stays in memory (tick()): the world's board (plus the previous one during the
// age sweep and the next one shortly before the world advances), unit sheets of ages on the board,
// tower atlases of forms on the board or asked for as icons in the last few seconds.
import type { AgeArt, BoardFrontSprite, BossSheet, Family, Manifest, TowerForm, UnitKind, UnitKindId } from '../art/manifest';
import { MACHINE_BOARD, type MachineBoardFrame, type MachineFrameId } from '../art/machine';
import { ImageCache, READY, FAILED, LOADING, type Entry, type Img } from './loader';
import { AGES, FAMILY_IX, FAMILY_LIST, NAGES, type AgeIx } from './vtypes';

const PRI_BOARD = 40, PRI_UNITS = 30, PRI_BOSS = 25, PRI_TOWER = 20, PRI_ICON = 10, PRI_PREFETCH = 5;
/** Keep an image this long after it was last drawn or asked for. */
const KEEP_MS = 6000;

/** Ages ordered by distance from `a` (ties: the older age first, so a stand-in never looks ahead of its time). */
function nearOrder(a: number): number[] {
  const out = [a];
  for (let d = 1; d < NAGES; d++) {
    if (a - d >= 0) out.push(a - d);
    if (a + d < NAGES) out.push(a + d);
  }
  return out;
}

export interface TowerPick { form: TowerForm; img: Img; exact: boolean }
export interface UnitPick { kind: UnitKind; img: Img; sil: HTMLCanvasElement | null; exact: boolean }

/** Ice-white silhouette of an atlas (for hit flashes and the frozen look). Drawn, never read back. */
function silhouette(img: Img, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#E8F7FF';
  g.fillRect(0, 0, w, h);
  return c;
}

export class ArtBank {
  readonly cache = new ImageCache();
  /** Tower form per slot family * 6 + age (null when not baked). */
  private forms: (TowerForm | null)[] = [];
  private formEntry: (Entry | null)[] = [];
  /** Candidate slots per slot, nearest age first, only baked ones. */
  private formCand: number[][] = [];
  private unitEntry: (Entry | null)[] = [];
  private bossEntry: (Entry | null)[] = [];
  private boardEntry: (Entry | null)[] = [];
  /** Front-scenery overlay atlas per age (Board.front; null when the age's board has none). */
  private frontEntry: (Entry | null)[] = [];
  private ages: (AgeArt | null)[] = [];
  private sils = new Map<Entry, HTMLCanvasElement | null>();
  private picks: TowerPick[] = [];
  private uPicks: UnitPick[] = [];
  /** Bumps whenever an image becomes ready or is released (icons and board caches watch it). */
  version = 0;
  private listeners: (() => void)[] = [];
  /** Ages whose board must stay (world, previous during the sweep, prefetch). */
  keepBoard = new Uint8Array(NAGES);
  keepUnits = new Uint8Array(NAGES);
  keepBoss = new Uint8Array(NAGES);

  constructor(public manifest: Manifest) {
    this.cache.onChange((e) => {
      if (e.state !== READY) { const s = this.sils.get(e); if (s) { s.width = 0; s.height = 0; } this.sils.delete(e); }
      this.version++;
      for (const fn of this.listeners) fn();
    });
    for (let a = 0; a < NAGES; a++) {
      const art = manifest[AGES[a]];
      this.ages[a] = art;
      this.unitEntry[a] = art ? this.cache.entry(art.units.image) : null;
      this.bossEntry[a] = art ? this.cache.entry(art.boss.image) : null;
      this.boardEntry[a] = art ? this.cache.entry(art.board.image) : null;
      this.frontEntry[a] = art?.board.front ? this.cache.entry(art.board.front.image) : null;
    }
    for (const fam of FAMILY_LIST) {
      for (let a = 0; a < NAGES; a++) {
        const f = this.ages[a]?.towers[fam] ?? null;
        const i = FAMILY_IX[fam] * NAGES + a;
        this.forms[i] = f;
        this.formEntry[i] = f ? this.cache.entry(f.image) : null;
      }
    }
    for (const fam of FAMILY_LIST) {
      for (let a = 0; a < NAGES; a++) {
        const base = FAMILY_IX[fam] * NAGES;
        this.formCand[base + a] = nearOrder(a).map((b) => base + b).filter((s) => this.forms[s] !== null);
        const i = base + a;
        this.picks[i] = { form: null as unknown as TowerForm, img: null as unknown as Img, exact: false };
      }
    }
    for (let a = 0; a < NAGES * 10; a++) this.uPicks.push({ kind: null as unknown as UnitKind, img: null as unknown as Img, sil: null, exact: false });
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }

  ageArt(a: number): AgeArt | null { return this.ages[a] ?? null; }

  /** Any age has art at all. */
  baked(a: number): boolean { return this.ages[a] !== null; }

  // ---------- towers ----------

  /**
   * The art to draw for a tower of `fam` in age `age`, or null for the marker. Requests what is missing.
   * The returned object is reused per slot: read it before the next call for the same slot.
   */
  tower(fam: Family, age: number, t: number, pri = PRI_TOWER): TowerPick | null {
    const slot = FAMILY_IX[fam] * NAGES + age;
    const cand = this.formCand[slot];
    let requested = false;
    for (let k = 0; k < cand.length; k++) {
      const s = cand[k];
      const e = this.formEntry[s]!;
      if (e.state === READY) {
        e.lastUse = t;
        const p = this.picks[slot];
        p.form = this.forms[s]!; p.img = e.img!; p.exact = s === slot;
        return p;
      }
      if (!requested && (e.state !== FAILED || e.tries < 3)) {
        this.cache.want(e, pri, t);
        if (e.state === LOADING) requested = true;
      }
    }
    return null;
  }

  // ---------- units ----------

  /** Sheet age to draw units of `age` with, or -1. Requests the sheet (or the nearest baked one). */
  unitSheetAge(age: number, t: number): number {
    return this.sheetAge(this.unitEntry, age, t, PRI_UNITS);
  }
  bossSheetAge(age: number, t: number): number {
    return this.sheetAge(this.bossEntry, age, t, PRI_BOSS);
  }
  boardAge(age: number, t: number): number {
    return this.sheetAge(this.boardEntry, age, t, PRI_BOARD);
  }

  private sheetAge(entries: (Entry | null)[], age: number, t: number, pri: number): number {
    const order = NEAR[age];
    let requested = false;
    for (let k = 0; k < order.length; k++) {
      const a = order[k];
      const e = entries[a];
      if (!e) continue;
      if (e.state === READY) {
        e.lastUse = t;
        if (!requested && a !== age) this.requestNearest(entries, order, k, t, pri);
        return a;
      }
      if (!requested && (e.state !== FAILED || e.tries < 3)) {
        this.cache.want(e, pri, t);
        if (e.state === LOADING) requested = true;
      }
    }
    return -1;
  }
  private requestNearest(entries: (Entry | null)[], order: number[], upto: number, t: number, pri: number): void {
    for (let k = 0; k < upto; k++) {
      const e = entries[order[k]];
      if (!e || e.state === FAILED) continue;
      this.cache.want(e, pri, t);
      return;
    }
  }

  /** Unit art from the sheet of age `sa` (from unitSheetAge / bossSheetAge). */
  unit(sa: number, kind: UnitKindId | 'boss', exactAge: number): UnitPick | null {
    const art = this.ages[sa];
    if (!art) return null;
    const isBoss = kind === 'boss';
    const e = isBoss ? this.bossEntry[sa]! : this.unitEntry[sa]!;
    if (e.state !== READY) return null;
    const p = this.uPicks[sa * 10 + (isBoss ? 9 : UK[kind])];
    p.kind = isBoss ? (art.boss as BossSheet) : art.units.kinds[kind as UnitKindId];
    p.img = e.img!;
    p.exact = sa === exactAge;
    let s = this.sils.get(e);
    if (s === undefined) { s = silhouette(e.img!, e.w, e.h); this.sils.set(e, s); }
    p.sil = s;
    return p;
  }

  /** The machine's board atlas of a frame and its data, or null (frame not baked, or not decoded yet: requested). */
  machineBoard(frame: MachineFrameId, t: number): { img: Img; data: MachineBoardFrame } | null {
    const data = MACHINE_BOARD[frame];
    if (!data) return null;
    let e = this.machEntry.get(frame);
    if (!e) { e = this.cache.entry(data.image); this.machEntry.set(frame, e); }
    if (e.state === READY) { e.lastUse = t; const p = this.machPick; p.img = e.img!; p.data = data; return p; }
    if (e.state !== FAILED || e.tries < 3) this.cache.want(e, PRI_TOWER, t);
    return null;
  }
  private machEntry = new Map<MachineFrameId, Entry>();
  private machPick = { img: null as unknown as Img, data: null as unknown as MachineBoardFrame };
  hasMachineBoard(frame: MachineFrameId): boolean { return !!MACHINE_BOARD[frame]; }

  /** Front-scenery sprites of age `a`'s board and their atlas, or null (no field, or not decoded yet).
   * Only ever the exact age: an overlay must match the board image it is drawn over. Requests the atlas.
   */
  boardFront(a: number, t: number): { img: Img; sprites: readonly BoardFrontSprite[] } | null {
    const e = this.frontEntry[a];
    const f = this.ages[a]?.board.front;
    if (!e || !f) return null;
    if (e.state === READY) { e.lastUse = t; const p = this.frontPick[a]; p.img = e.img!; p.sprites = f.sprites; return p; }
    if (e.state !== FAILED || e.tries < 3) this.cache.want(e, PRI_BOARD - 1, t);
    return null;
  }
  private frontPick = [0, 1, 2, 3, 4, 5].map(() => ({ img: null as unknown as Img, sprites: [] as readonly BoardFrontSprite[] }));
  frontWaiting(age: number): boolean { return waiting(this.frontEntry[age]); }

  boardImage(a: number): Img | null {
    const e = this.boardEntry[a];
    return e && e.state === READY ? e.img : null;
  }

  /** True while the wanted (exact) image is queued or decoding; unbaked art and given-up loads are not waited for. */
  towerWaiting(fam: Family, age: number): boolean { return waiting(this.formEntry[FAMILY_IX[fam] * NAGES + age]); }
  unitWaiting(age: number): boolean { return waiting(this.unitEntry[age]); }
  bossWaiting(age: number): boolean { return waiting(this.bossEntry[age]); }
  boardWaiting(age: number): boolean { return waiting(this.boardEntry[age]); }

  /** Start loading an age's board and units ahead of time (shortly before the world advances). */
  prefetch(age: number, t: number): void {
    if (age < 0 || age >= NAGES) return;
    const b = this.boardEntry[age], u = this.unitEntry[age], bo = this.bossEntry[age];
    if (b) this.cache.want(b, PRI_PREFETCH, t);
    const fr = this.frontEntry[age];
    if (fr) this.cache.want(fr, PRI_PREFETCH, t);
    if (u) this.cache.want(u, PRI_PREFETCH, t);
    if (bo) this.cache.want(bo, PRI_PREFETCH - 1, t);
  }

  /** Load a form's own atlas ahead of time (low priority) and keep it while asked for; no stand-in search. */
  prefetchForm(fam: Family, age: number, t: number): void {
    const e = this.formEntry[FAMILY_IX[fam] * NAGES + age];
    if (e) this.cache.want(e, PRI_PREFETCH, t);
  }

  /** Icon request: loads the form's atlas (low priority). */
  towerForIcon(fam: Family, age: number, t: number): TowerPick | null { return this.tower(fam, age, t, PRI_ICON); }

  /**
   * Release what is no longer needed. Boards: only the ages flagged in keepBoard. Units and bosses: ages
   * flagged in keepUnits / keepBoss or drawn in the last KEEP_MS. Towers: forms drawn (board or icon) in the last KEEP_MS.
   */
  tick(t: number): void {
    for (let a = 0; a < NAGES; a++) {
      const b = this.boardEntry[a];
      if (b && b.state === READY && !this.keepBoard[a] && t - b.lastUse > 1000) this.cache.release(b);
      const fr = this.frontEntry[a]; // the overlay goes with its board
      if (fr && fr.state === READY && !this.keepBoard[a] && t - fr.lastUse > 1000) this.cache.release(fr);
      const u = this.unitEntry[a], bo = this.bossEntry[a];
      if (u && u.state === READY && !this.keepUnits[a] && t - u.lastUse > KEEP_MS) this.cache.release(u);
      if (bo && bo.state === READY && !this.keepBoss[a] && t - bo.lastUse > KEEP_MS) this.cache.release(bo);
    }
    for (const e of this.machEntry.values()) if (e.state === READY && t - e.lastUse > KEEP_MS) this.cache.release(e);
    for (let i = 0; i < this.formEntry.length; i++) {
      const e = this.formEntry[i];
      if (e && e.state === READY && t - e.lastUse > KEEP_MS) this.cache.release(e);
    }
  }

  /** Decoded images in memory: count and bytes (w * h * 4), silhouettes included. */
  memory(): { images: number; bytes: number; list: string[] } {
    let n = 0, bytes = 0;
    const list: string[] = [];
    for (const e of this.cache.entries()) if (e.state === READY) { n++; bytes += e.w * e.h * 4; list.push(`${e.url} ${e.w}x${e.h}`); }
    for (const s of this.sils.values()) if (s) { n++; bytes += s.width * s.height * 4; list.push(`silhouette ${s.width}x${s.height}`); }
    return { images: n, bytes, list };
  }
}

function waiting(e: Entry | null | undefined): boolean {
  return !!e && (e.state === LOADING || (e.state === FAILED && e.tries < 3));
}
const NEAR: number[][] = [0, 1, 2, 3, 4, 5].map(nearOrder);
const UK: Record<UnitKindId, number> = { mite: 0, runner: 1, swarmling: 2, brute: 3, shield: 4, splitter: 5, healer: 6, champion: 7 };

export type { AgeIx };

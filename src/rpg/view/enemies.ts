// The enemy layer of the board (ENEMIES_BUILD.md): what an enemy carries and does, drawn from the fight's views and
// events only (EnemyView.arch / tier / mods / child / repair / hidden / cloakIn / offspringLeft / protectGives /
// protectRadius / protectGets / phase, the ST_HIDDEN / ST_WARN / ST_PROTECTED / ST_REPAIRING / ST_STAGGERED bits and
// the events offspring, heal, shieldDown, shieldUp, cloakIn, cloakOut, phase), so every enemy shows correctly the
// moment its owner finishes it.
//   - defences: a shield dome that breaks and returns with its recharge arc; repair as green rings and plus marks
//     (a Revenant's own climbing ring, a Medic's beams to the ones it heals); the cloak (a warning shimmer, then a
//     faint body with a dashed pale outline, and a timer arc at the feet); protection (the giver's dashed ring at its
//     real radius, a bracket under each protected enemy, the Overlord's lines to its guard);
//   - spawning: each offspring leaves its parent visibly (a split, a hatch, an egg, a spark), with a line from the
//     parent's place and a short fade-in; a Broodmother's and the Hive's eggs left as pips;
//   - tiers and modifiers: outline, size (the sprite sheets, view.ts) and marks above the health bar;
//   - bosses: phase changes (a burst and a shake), the stagger between phases, the Aegis' warning ring that empties,
//     the Leviathan's casings and the Colossus' looks while their art stands in.
// Never colour alone: every state has a shape (dome, dashes, brackets, rings, pips, marks). Nothing allocates per
// frame; a frame without any of these enemies runs one cheap scan and draws nothing.
import { BOSS_IDS, MODIFIER_IDS } from '../contract';
import {
  ST_DISRUPTED, ST_HIDDEN, ST_PROTECTED, ST_REPAIRING, ST_STAGGERED, ST_WARN,
  type EnemyView, type FightEvent,
} from '../sim';
import { ARCHETYPE_MARKS, MODIFIER_MARKS, TIER_MARKS, markSvg } from '../art/enemy-marks';
import { blit, makeCanvas, type PF } from './atlas';
import { FX_BLAST, FX_RING, gput, P_DEBRIS, P_EMBER } from './fx';
import { TINTS } from './palette';
import { put } from './sprites';
import type { UnitGfx, View } from './view';

const TAU = Math.PI * 2;
/** Disrupted (Plasma): a shield that cannot regrow for a while is drawn as a broken rose ring (TINTS.plasma). */
const DISRUPT = TINTS.plasma.main;
const SHIELD_FILL = '#5CB8FF', SHIELD_RIM = '#BDEBFF', REPAIR = '#5CF08A', REPAIR_CORE = '#E8FFEE', PROTECT = '#FF5A4A', CLOAK = '#DCE8F4';
const BOSS = new Set<string>(BOSS_IDS);

function hash(n: number): number { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }
function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }

/** Tier index of an enemy: 0 normal, 1 enhanced, 2 elite, 3 champion (old views: rank 'elite' is an elite). */
export function tierOf(e: EnemyView): number {
  const t = e.tier;
  if (t) return t === 'enhanced' ? 1 : t === 'elite' ? 2 : t === 'champion' ? 3 : 0;
  return e.rank === 'elite' ? 2 : 0;
}
/** Size of a tier on the board: elite 20% larger, champion 35%. */
export const TIER_SCALE = [1, 1, 1.2, 1.35];

/* ------------------------------------------------------------------ marks (rasterised once per colour) */

interface MarkSrc { img: HTMLImageElement | null }
const marks = new Map<string, MarkSrc>();
let marksLoaded = 0;
function markImage(key: string, svg: string): HTMLImageElement | null {
  let m = marks.get(key);
  if (!m) {
    m = { img: null };
    marks.set(key, m);
    if (typeof Image !== 'undefined') {
      const img = new Image(), mm = m;
      img.onload = () => { mm.img = img; marksLoaded++; };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  }
  return m.img;
}

/* ------------------------------------------------------------------ pooled event effects */

const X_SPAWN = 1, X_HEAL = 2, X_BREAK = 3, X_RETURN = 4, X_CLOAK = 5, X_PHASE = 6, X_PULSE = 7, X_BAY = 8;
const LIVE = [0, 24, 24, 10, 10, 12, 4, 8, 6];

class XFx { type = 0; t0 = 0; life = 0; x = 0; y = 0; x1 = 0; y1 = 0; r = 0; enemy = -1; kind = 0; seed = 0; }

/** What kinds of things are on the board this frame (one scan), so that empty passes cost nothing. */
const N_SHIELD = 1, N_CLOAK = 2, N_PROTECT = 4, N_REPAIR = 8, N_TIER = 16, N_BOSS = 32, N_EGGS = 64, N_BORN = 128, N_WARN = 256;

export class EnemyLayer {
  private act: XFx[] = [];
  private free: XFx[] = [];
  private live = new Int16Array(9);
  private seedN = 11;
  /** Per enemy, bounded by the enemies alive (swept): when its shield broke (or was last hit while down), when it was
   *  born as offspring, when its warning began, the length of its cloak's current state. */
  private downAt = new Map<number, number>();
  private bornAt = new Map<number, number>();
  private warnAt = new Map<number, number>();
  private cloakLen = new Map<number, number>();
  /** Disrupted: the longest time left seen in the current disruption (the drain arc's full length). */
  private disLen = new Map<number, number>();
  /** A Broodmother's last laying (the egg's slide down the chute), a Guardian's last reduced hit (its halo flashes),
   *  a Leviathan's casings: how many it had and when the last one fell. */
  private layAt = new Map<number, number>();
  private haloAt = new Map<number, number>();
  private casings = new Map<number, { left: number; at: number; lost: number }>();
  private ovI = new Int8Array(8);
  private ovA = new Float32Array(8);
  private ovDy = new Float32Array(8);
  need = 0;
  private chipS = 0;
  private chipN = -1;
  private modChips: (PF | null)[] = [];
  private tierChips: (PF | null)[] = [];
  private dash: number[] = [0, 0];

  constructor(private readonly v: View) {
    for (let i = 0; i < 120; i++) this.free.push(new XFx());
    MODIFIER_IDS.forEach((m) => markImage('m:' + m, markSvg(MODIFIER_MARKS[m] ?? '', '#F4ECE0', 96)));
    for (const t of ['enhanced', 'elite', 'champion']) markImage('t:' + t, markSvg(TIER_MARKS[t] ?? '', t === 'champion' ? '#FFD45A' : '#EAF2FF', 96));
    void ARCHETYPE_MARKS;
  }

  /* ---------------------------------------------------------------- frame */

  /** Once a frame before drawing: one scan of what is on the board, the effects pool swept. */
  begin(): void {
    const v = this.v, es = v.fight.enemies;
    let n = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const st = e.status;
      if (e.maxShield > 0) n |= N_SHIELD;
      if (st & (ST_HIDDEN | ST_WARN) || (e.cloakIn ?? Infinity) < 1e6 || (e.changeIn ?? Infinity) < 1e6) n |= N_CLOAK;
      if (st & ST_PROTECTED || (e.protectGives ?? 0) > 0) n |= N_PROTECT;
      if (st & ST_REPAIRING || e.arch === 'revenant') n |= N_REPAIR;
      if (e.tier && e.tier !== 'normal') n |= N_TIER;
      if (e.arch && BOSS.has(e.arch)) n |= N_BOSS;
      if ((e.offspringLeft ?? -1) > 0) n |= N_EGGS;
      if (st & (ST_WARN | ST_STAGGERED)) n |= N_WARN;
    }
    if (this.bornAt.size) n |= N_BORN;
    this.need = n;
    const now = v.now, a = this.act;
    let j = 0;
    for (let i = 0; i < a.length; i++) { const it = a[i]; if (now - it.t0 >= it.life) { this.free.push(it); this.live[it.type]--; } else a[j++] = it; }
    a.length = j;
    if (v.frame % 90 === 0) this.sweepMaps();
    if (this.chipS !== v.S || this.chipN !== marksLoaded) this.bakeChips();
  }

  private sweepMaps(): void {
    const by = this.v.enemyById, now = this.v.now;
    for (const m of [this.downAt, this.warnAt, this.cloakLen, this.layAt, this.haloAt, this.casings, this.disLen]) for (const id of m.keys()) if (!by.has(id)) m.delete(id);
    for (const [id, t] of this.bornAt) if (!by.has(id) || now - t > 1) this.bornAt.delete(id);
  }

  private bakeChips(): void {
    const S = this.v.S;
    this.chipS = S; this.chipN = marksLoaded;
    const d = Math.max(11, Math.round(S * 0.24));
    this.modChips = MODIFIER_IDS.map((m) => this.chip(marks.get('m:' + m)?.img ?? null, d, '#2A1A14'));
    this.tierChips = ['enhanced', 'elite', 'champion'].map((t) => this.chip(marks.get('t:' + t)?.img ?? null, d, t === 'champion' ? '#3A2A08' : '#142034'));
  }

  private chip(img: HTMLImageElement | null, d: number, bg: string): PF | null {
    if (typeof document === 'undefined') return null;
    const c = makeCanvas(d + 2, d + 2, true), g = c.getContext('2d')!;
    const r = d / 2;
    g.fillStyle = '#04070D'; g.beginPath(); g.arc(r + 1, r + 1, r, 0, TAU); g.fill();
    g.fillStyle = bg; g.beginPath(); g.arc(r + 1, r + 1, r - 1.2, 0, TAU); g.fill();
    if (img) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const m = d * 0.66; g.drawImage(img, r + 1 - m / 2, r + 1 - m / 2, m, m); }
    return { c, x: 0, y: 0, w: d + 2, h: d + 2, ax: r + 1, ay: r + 1 };
  }

  /* ---------------------------------------------------------------- events */

  event(ev: FightEvent): void {
    const v = this.v, now = v.now;
    switch (ev.type) {
      case 'offspring': {
        // released: from the parent's place (x1, y1) to the offspring; its kind of birth by what it is
        this.bornAt.set(ev.enemy, now);
        const e = v.enemyById.get(ev.enemy);
        const it = this.add(X_SPAWN, 0.6, ev.x1, ev.y1);
        if (!it) return;
        it.x1 = e ? e.x : ev.x; it.y1 = e ? e.y : ev.y; it.enemy = ev.enemy;
        const k = e?.arch ?? ev.name;
        it.kind = k === 'splitling' ? 1 : k === 'drone' ? 2 : k === 'hatchling' ? 3 : k === 'spark' ? 4 : 0;
        // from the parent's own place on its body: the Carrier's hold; a Broodmother's egg slides down her chute; the
        // Hive's stern bay flashes red
        const pa = v.enemyById.get(ev.amount);
        if (pa) {
          if (pa.arch === 'carrier') { const p = v.point(pa, 'hold'); if (p) { it.x = pa.x + p[0]; it.y = pa.y + p[1]; } }
          else if (pa.arch === 'broodmother') this.layAt.set(pa.id, now);
          else if (pa.arch === 'hive') { const b = this.add(X_BAY, 0.3, pa.x - pa.hx * 0.45, pa.y - pa.hy * 0.45); if (b) b.enemy = pa.id; }
        }
        if (!v.low && it.kind === 2) for (let i = 0; i < 3; i++) v.parts.emit(P_DEBRIS, 0, ev.x1, ev.y1, 0.15, (v.rnd() - 0.5) * 2, (v.rnd() - 0.5) * 2, 1 + v.rnd(), 0.6, 0.9);
        if (!v.low && it.kind === 4) v.sparks(5, TINTS.gold, ev.x1, ev.y1, 0.2, 2.5, 0, Math.PI, 0.3);
        return;
      }
      case 'heal': {
        const it = this.add(X_HEAL, 0.38, ev.x1, ev.y1);
        if (it) { it.enemy = ev.enemy; const e = v.enemyById.get(ev.enemy); it.x1 = e ? e.x : ev.x; it.y1 = e ? e.y : ev.y; }
        // the healer's pulse on the ground, once per heal tick (several heals from one place at once: one pulse)
        for (let i = 0; i < this.act.length; i++) { const p = this.act[i]; if (p.type === X_PULSE && now - p.t0 < 0.3 && Math.abs(p.x - ev.x1) < 0.05 && Math.abs(p.y - ev.y1) < 0.05) return; }
        const p = this.add(X_PULSE, 0.5, ev.x1, ev.y1);
        if (p) p.r = 1.5;
        return;
      }
      case 'shieldDown': {
        this.downAt.set(ev.enemy, now);
        const e = v.enemyById.get(ev.enemy);
        const it = this.add(X_BREAK, 0.3, e ? e.x : ev.x, e ? e.y : ev.y);
        if (it) { it.enemy = ev.enemy; it.seed = this.seedN = (this.seedN * 16807) % 2147483647; }
        return;
      }
      case 'shieldUp': {
        this.downAt.delete(ev.enemy);
        const e = v.enemyById.get(ev.enemy);
        const it = this.add(X_RETURN, 0.35, e ? e.x : ev.x, e ? e.y : ev.y);
        if (it) it.enemy = ev.enemy;
        return;
      }
      case 'cloakIn': case 'cloakOut': {
        if (ev.amount > 0 && ev.amount < 1e6) this.cloakLen.set(ev.enemy, ev.amount);
        const e = v.enemyById.get(ev.enemy);
        const it = this.add(X_CLOAK, 0.35, e ? e.x : ev.x, e ? e.y : ev.y);
        if (it) { it.enemy = ev.enemy; it.kind = ev.type === 'cloakIn' ? 1 : 0; }
        return;
      }
      case 'phase': {
        // a boss changes: a burst, debris and a shake (the Leviathan's casing coming off, the Colossus changing look)
        const e = v.enemyById.get(ev.enemy);
        const x = e ? e.x : ev.x, y = e ? e.y : ev.y;
        const it = this.add(X_PHASE, 0.9, x, y);
        if (it) { it.enemy = ev.enemy; it.r = 1.6; }
        const b = v.fx.add(FX_BLAST, now, 0.7, x, y, 0, TINTS.gold); b.r = 1.4; b.tint2 = TINTS.red;
        const r = v.fx.add(FX_RING, now, 0.8, x, y, 0, TINTS.white); r.r = 2.2; r.big = true;
        if (!v.low) for (let i = 0; i < 10; i++) v.parts.emit(P_DEBRIS, 0, x, y, 0.3, (v.rnd() - 0.5) * 4, (v.rnd() - 0.5) * 4, 1.5 + v.rnd() * 2, 0.9, 1.4);
        v.shake(v.S * 0.035);
        return;
      }
      default: return;
    }
  }

  /** Seconds to an enemy's next change by time (its cloak, a boss's cycle), Infinity for none. */
  private changeIn(e: EnemyView): number { const c = e.changeIn ?? e.cloakIn ?? Infinity; return c >= 0 ? c : Infinity; }
  /** The length of the state it is counting down (learned from the countdown itself: it jumps up at each change). */
  private stateLen(e: EnemyView, c: number, fallback: number): number {
    let L = this.cloakLen.get(e.id);
    if (L === undefined || c > L + 0.05) { L = Math.max(c, fallback * 0.5); this.cloakLen.set(e.id, L); }
    return L;
  }

  /** A hit on an enemy whose shield is down restarts its recharge clock (the shield returns 1 s after the last hit). */
  hit(enemy: number): void {
    if (this.downAt.has(enemy)) this.downAt.set(enemy, this.v.now);
    // a hit reduced by protection: the giver's halo flashes (a Guardian's projector)
    if (this.need & N_PROTECT) { const e = this.v.enemyById.get(enemy); const from = e?.protectFrom ?? -1; if (from >= 0) this.haloAt.set(from, this.v.now); }
  }

  private add(type: number, life: number, x: number, y: number): XFx | null {
    let it: XFx | undefined;
    if (this.live[type] >= (this.v.crowd > 150 ? LIVE[type] >> 1 : LIVE[type])) {
      const a = this.act;
      for (let i = 0; i < a.length; i++) if (a[i].type === type) { it = a[i]; a.copyWithin(i, i + 1); a.length--; break; }
    } else this.live[type]++;
    if (!it) it = this.free.pop();
    if (!it) return null;
    it.type = type; it.t0 = this.v.now; it.life = life; it.x = it.x1 = x; it.y = it.y1 = y; it.r = 0; it.enemy = -1; it.kind = 0;
    this.act.push(it);
    return it;
  }

  /* ---------------------------------------------------------------- the sprite (called by view.drawEnemy) */

  /** Opacity of the enemy's body: a hidden enemy is faint (about 15 %); the warning before it hides flickers; an
   *  offspring fades in over its first 0.3 s. 1 for everything else. */
  alpha(e: EnemyView): number {
    let a = 1;
    if (e.status & ST_HIDDEN || e.hidden === 1) a = 0.15;
    else if (e.status & ST_WARN && !(e.arch && BOSS.has(e.arch))) a = 0.55 + 0.45 * Math.abs(Math.sin(this.v.now * 18 + e.id));
    if (this.need & N_BORN) { const b = this.bornAt.get(e.id); if (b !== undefined) a *= clamp01((this.v.now - b) / 0.3) * 0.8 + 0.2; }
    return a;
  }

  /** Sway of a staggered boss (a skew about its feet), 0 otherwise. */
  sway(e: EnemyView): number {
    if (!(e.status & ST_STAGGERED)) return 0;
    return Math.sin(this.v.now * 9 + e.id) * 0.12;
  }

  /** After the body: the cloak's outline over a hidden enemy (never invisible: a dashed pale outline shows where it is;
   *  in a big crowd a plain one). */
  afterBody(g: CanvasRenderingContext2D, e: EnemyView, X: number, Y: number, white: PF | null): void {
    if (!(e.status & ST_HIDDEN || e.hidden === 1)) return;
    const v = this.v, S = v.S, many = v.crowd > 120;
    if (white && !many) { g.globalAlpha = 0.16; blit(g, white, X, Y); }
    const H = v.hitH(e) * 2 * S, R = Math.max(0.2, e.r * 1.1) * S * v.unitGrow(e);
    g.globalAlpha = 0.85; g.strokeStyle = CLOAK; g.lineWidth = Math.max(1.2, S * 0.018);
    if (!many) { this.dash[0] = S * 0.07; this.dash[1] = S * 0.06; g.setLineDash(this.dash); g.lineDashOffset = -v.now * S * 0.2; }
    g.beginPath();
    if (many) poly(g, X, Y - H * 0.45, R * 0.9, H * 0.58, 10); else g.ellipse(X, Y - H * 0.45, R * 0.9, H * 0.58, 0, 0, TAU);
    g.stroke();
    if (!many) g.setLineDash(EMPTY);
    g.globalAlpha = 1;
  }

  /** The body of an enemy with pieces of its own (view.drawEnemy): a boss and its overlays by the modellers' rules,
   *  in two passes (every outline of the stack first, then all the colour); a Broodmother's eggs in her cradles and
   *  the egg sliding down her chute; a Guardian's halo flashing when a protected hit is reduced. */
  drawBody(g: CanvasRenderingContext2D, e: EnemyView, u: UnitGfx, X: number, Y: number, idx: number, f: number): void {
    const v = this.v, S = v.S, now = v.now, spr = u.spr!;
    const a0 = g.globalAlpha;
    let dy = 0;
    if (e.arch === 'overlord') dy = Math.sin(now * 2) * 0.012 * S; // it floats: the whole stack
    const n = u.ovs ? this.pickOverlays(e, u) : 0;
    const Yb = Y + dy;
    if (spr.outline) {
      blit(g, spr.outline[idx], X, Yb);
      for (let k = 0; k < n; k++) { const sh = u.ovs![this.ovI[k]]; if (sh.outline) { g.globalAlpha = a0 * this.ovA[k]; blit(g, sh.outline[f], X, Yb + this.ovDy[k]); } }
      g.globalAlpha = a0;
    }
    blit(g, spr.frames[idx], X, Yb);
    for (let k = 0; k < n; k++) { g.globalAlpha = a0 * this.ovA[k]; blit(g, u.ovs![this.ovI[k]].frames[f], X, Yb + this.ovDy[k]); }
    g.globalAlpha = a0;
    const pts = u.u.points?.[idx];
    if (e.arch === 'broodmother' && u.egg && pts) {
      // eggs: each cradle holds 2 Hatchlings, cradle 0 empties first; cradle c shows while c >= 6 - ceil(held / 2)
      const held = Math.max(0, e.offspringLeft ?? 0), from = 6 - Math.ceil(held / 2), egg = u.egg.frames[0];
      for (let c = Math.max(0, from); c < 6; c++) { const p = pts['cradle' + c]; if (p) blit(g, egg, X + p[0] * u.k, Y + p[1] * u.k); }
      const la = this.layAt.get(e.id);
      if (la !== undefined && now - la < 0.5 && pts.chuteTop && pts.chuteEnd) {
        const q = (now - la) / 0.5, t = pts.chuteTop, b = pts.chuteEnd;
        blit(g, egg, X + (t[0] + (b[0] - t[0]) * q) * u.k, Y + (t[1] + (b[1] - t[1]) * q) * u.k);
      }
    }
    if (e.arch === 'guardian' && pts?.halo) {
      const h = this.haloAt.get(e.id);
      if (h !== undefined && now - h < 0.12) {
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - (now - h) / 0.12;
        gput(g, v, v.sp!.glow[TINTS.red.g], X + pts.halo[0] * u.k, Y + pts.halo[1] * u.k, S * 0.3);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = a0;
      }
    }
  }

  /** Which of a boss's overlays to draw (into ovI, with alpha ovA and drop ovDy), by the modellers' rules. */
  private pickOverlays(e: EnemyView, u: UnitGfx): number {
    const ix = u.ovIx!, S = this.v.S, now = this.v.now;
    let n = 0;
    const push = (id: string, a = 1, dy = 0) => { const i = ix[id]; if (i === undefined || n >= 8) return; this.ovI[n] = i; this.ovA[n] = a; this.ovDy[n] = dy; n++; };
    switch (e.arch) {
      case 'leviathan': {
        // casing 1 .. N, N = plates left; a plate that falls slides 0.08 tile down and fades over 0.4 s
        const left = Math.max(0, Math.min(3, 3 - (e.phase ?? 0)));
        let c = this.casings.get(e.id);
        if (!c) { c = { left, at: -9, lost: 0 }; this.casings.set(e.id, c); }
        if (left < c.left) { c.lost = c.left; c.at = now; }
        c.left = left;
        for (let k = 1; k <= left; k++) push('casing' + k);
        const t = now - c.at;
        if (t < 0.4 && c.lost > left) push('casing' + c.lost, 1 - t / 0.4, 0.08 * S * (t / 0.4));
        break;
      }
      case 'aegis': {
        // one pose: warn during the warning, else up while shielded (cycle step 0), down while exposed
        const warn = !!(e.status & ST_WARN);
        const up = e.cycle !== undefined && e.cycle >= 0 ? e.cycle === 0 : e.shield > 0;
        push(warn ? 'warn' : up ? 'up' : 'down');
        break;
      }
      case 'hive': {
        // full cells = ceil(7 x left / 80), the last `full` entries of cellOrder
        const order = u.u.cellOrder ?? [4, 3, 5, 2, 6, 1, 0];
        const left = Math.max(0, e.offspringLeft ?? 0), full = Math.min(order.length, Math.ceil((7 * left) / 80));
        for (let k = order.length - full; k < order.length; k++) push('cell' + order[k]);
        break;
      }
      case 'overlord': {
        // the lit halo while 3 or more of its guard live
        let gd = 0;
        const es = this.v.fight.enemies;
        for (let i = 0; i < es.length && gd < 3; i++) { const x = es[i]; if (x.alive && x.guardOf === e.id) gd++; }
        if (gd >= 3) push('halo');
        break;
      }
      case 'colossus': {
        // one upper body by phase, bobbing with the stride
        const ph = Math.max(0, Math.min(2, e.phase ?? 0));
        const w = (e.walk / Math.max(0.01, u.u.stride)) % 1;
        push(ph === 0 ? 'plated' : ph === 1 ? 'shielded' : 'regenerating', 1, -Math.abs(Math.sin(Math.PI * w)) * 0.012 * S);
        break;
      }
    }
    return n;
  }

  /* ---------------------------------------------------------------- ground (under the units) */

  drawGround(g: CanvasRenderingContext2D): void {
    const n = this.need;
    if (!(n & (N_PROTECT | N_CLOAK | N_WARN)) && !this.act.length) return;
    const v = this.v, S = v.S, now = v.now, es = v.fight.enemies;
    g.lineCap = 'round';
    if (n & N_PROTECT) {
      // protection given: every giver's ring at its real radius, all in one fill and one stroke (dashed and turning
      // while there are few; the Overlord's with turning brackets as well)
      let givers = 0;
      g.beginPath();
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e.alive || !((e.protectGives ?? 0) > 0) || !((e.protectRadius ?? 0) > 0)) continue;
        const X = v.ox + e.x * S, Y = v.oy + e.y * S, R = (e.protectRadius ?? 1.5) * S;
        // an ellipse on the ground: the radius times sin 50 degrees from top to bottom (the board camera's elevation)
        if (givers < 6) { g.moveTo(X + R, Y); g.ellipse(X, Y, R, R * 0.766, 0, 0, TAU); } else poly(g, X, Y, R, R * 0.766, 24);
        givers++;
      }
      if (givers) {
        g.globalAlpha = givers > 6 ? 0.05 : 0.08; g.fillStyle = PROTECT; g.fill();
        g.globalAlpha = 0.75; g.strokeStyle = PROTECT; g.lineWidth = Math.max(1.2, S * 0.02);
        if (givers <= 6) { this.dash[0] = S * 0.16; this.dash[1] = S * 0.1; g.setLineDash(this.dash); g.lineDashOffset = -now * S * 0.25; }
        g.stroke(); g.setLineDash(EMPTY);
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          if (!e.alive || e.arch !== 'overlord') continue;
          const X = v.ox + e.x * S, Y = v.oy + e.y * S, R = (e.protectRadius ?? 2.5) * S;
          g.globalAlpha = 0.9; g.lineWidth = Math.max(2, S * 0.04);
          for (let k = 0; k < 4; k++) { const a = now * 0.5 + (k * TAU) / 4; g.beginPath(); g.ellipse(X, Y, R * 1.04, R * 0.8, 0, a, a + 0.35); g.stroke(); }
        }
      }
      // protected enemies: a short red bracket under the feet (one path)
      g.globalAlpha = 0.9; g.strokeStyle = PROTECT; g.lineWidth = Math.max(1.5, S * 0.026);
      g.beginPath();
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e.alive || !(e.status & ST_PROTECTED)) continue;
        const X = v.ox + e.x * S, Y = v.oy + e.y * S, R = Math.max(0.18, e.r * 1.05) * S * v.unitGrow(e);
        g.moveTo(X - R, Y - R * 0.12); g.lineTo(X - R * 0.8, Y + R * 0.42); g.lineTo(X + R * 0.8, Y + R * 0.42); g.lineTo(X + R, Y - R * 0.12);
      }
      g.stroke();
    }
    if (n & N_CLOAK) {
      // the cloak's timer at the feet: the arc runs out until it hides (bright) or shows again (dim); two paths
      for (let pass = 0; pass < 2; pass++) {
        g.beginPath();
        let any = 0;
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          if (!e.alive || (e.arch && BOSS.has(e.arch))) continue;
          const ci = this.changeIn(e);
          if (!(ci < 1e6)) continue;
          const hid = e.status & ST_HIDDEN || e.hidden === 1 ? 1 : 0;
          if (hid !== pass) continue;
          const len = this.stateLen(e, ci, hid ? 2 : 3);
          const q = clamp01(ci / Math.max(0.1, len));
          const X = v.ox + e.x * S, Y = v.oy + e.y * S, R = Math.max(0.2, e.r * 1.2) * S * v.unitGrow(e);
          const a0 = -Math.PI / 2;
          g.moveTo(X + Math.cos(a0) * R, Y + Math.sin(a0) * R * 0.6); g.ellipse(X, Y, R, R * 0.6, 0, a0, a0 + q * TAU);
          any++;
        }
        if (!any) continue;
        g.globalAlpha = pass ? 0.5 : 0.8; g.strokeStyle = CLOAK; g.lineWidth = Math.max(1.5, S * 0.024); g.stroke();
      }
    }
    if (n & (N_WARN | N_BOSS)) for (let i = 0; i < es.length; i++) {
      // a boss's clock (the Aegis' shield cycle, any change by time): a ring on the ground that empties until the next
      // change, bright through the warning; a boss without a clock gets the ring only while it warns (1.5 s)
      const e = es[i];
      if (!e.alive || !e.arch || !BOSS.has(e.arch)) continue;
      const warn = !!(e.status & ST_WARN);
      const ci = this.changeIn(e);
      let q: number;
      if (ci < 1e6) q = clamp01(ci / this.stateLen(e, ci, 3));
      else if (warn) {
        let w0 = this.warnAt.get(e.id);
        if (w0 === undefined) { w0 = now; this.warnAt.set(e.id, now); }
        q = clamp01(1 - (now - w0) / 1.5);
      } else { if (this.warnAt.has(e.id)) this.warnAt.delete(e.id); continue; }
      const X = v.ox + e.x * S, Y = v.oy + e.y * S, R = Math.max(0.6, e.r * 1.6) * S * v.unitGrow(e);
      g.globalAlpha = warn ? 0.35 : 0.18; g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(2, S * (warn ? 0.05 : 0.03));
      g.beginPath(); g.ellipse(X, Y, R, R * 0.62, 0, 0, TAU); g.stroke();
      g.globalAlpha = warn ? 0.95 : 0.5; g.lineWidth = Math.max(2, S * (warn ? 0.04 : 0.025));
      g.beginPath(); g.ellipse(X, Y, R, R * 0.62, 0, -Math.PI / 2, -Math.PI / 2 + q * TAU); g.stroke();
    }
    g.globalAlpha = 1;
    // effects on the ground: heal pulses, births' rings, phase bursts
    this.drawFx(g, 0);
  }

  /* ---------------------------------------------------------------- over the units */

  drawOver(g: CanvasRenderingContext2D): void {
    const n = this.need;
    if (!(n & (N_SHIELD | N_REPAIR | N_PROTECT | N_EGGS | N_BOSS)) && !this.act.length) return;
    const v = this.v, S = v.S, es = v.fight.enemies, many = v.crowd > 120;
    if (n & N_SHIELD) {
      let ns = 0;
      for (let i = 0; i < es.length; i++) { const e = es[i]; if (e.alive && e.maxShield > 0 && !(e.status & ST_HIDDEN)) ns++; }
      if (ns <= 16 && !many) { for (let i = 0; i < es.length; i++) { const e = es[i]; if (e.alive && e.maxShield > 0 && !(e.status & ST_HIDDEN)) this.shield(g, e, v.ox + e.x * S, v.oy + e.y * S); } }
      else this.shields(g);
    }
    if (n & N_REPAIR) { if (many) this.repairs(g); else { let k = 0; for (let i = 0; i < es.length && k < 60; i++) { const e = es[i]; if (e.alive && (e.status & ST_REPAIRING || e.arch === 'revenant') && e.hp < e.maxHp && !(e.status & ST_HIDDEN)) { k++; this.repair(g, e, v.ox + e.x * S, v.oy + e.y * S); } } } }
    if (n & N_EGGS) this.pips(g);
    if (n & N_BOSS) for (let i = 0; i < es.length; i++) { const e = es[i]; if (e.alive && e.arch && BOSS.has(e.arch)) this.boss(g, e, v.ox + e.x * S, v.oy + e.y * S); }
    // the Overlord's lines to its guard; guarded (3 or more in its ring): a red bracket ring round its body
    if (n & N_PROTECT) for (let i = 0; i < es.length; i++) {
      const o = es[i];
      if (!o.alive || o.arch !== 'overlord') continue;
      const R = o.protectRadius ?? 2.5, X = v.ox + o.x * S, Y = v.oy + (o.y - v.hitH(o)) * S;
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55; g.strokeStyle = PROTECT; g.lineWidth = Math.max(1, S * 0.014);
      g.beginPath();
      let k = 0;
      for (let j = 0; j < es.length && k < 16; j++) {
        const e = es[j];
        // its guard (guardOf), else anything it protects within its ring
        const guard = e.guardOf !== undefined && e.guardOf >= 0 ? e.guardOf === o.id : !!(e.status & ST_PROTECTED) && (e.x - o.x) ** 2 + (e.y - o.y) ** 2 <= R * R;
        if (!e.alive || e === o || !guard) continue;
        // from the arm emitter on its side
        const side = (e.x - o.x) * -o.hy + (e.y - o.y) * o.hx >= 0 ? 1 : -1, arm = Math.max(0.3, o.r * 0.9) * S;
        g.moveTo(X - o.hy * arm * side, Y + o.hx * arm * side * 0.6); g.lineTo(v.ox + e.x * S, v.oy + (e.y - v.hitH(e)) * S); k++;
      }
      g.stroke();
      g.globalCompositeOperation = 'source-over';
      if (k >= 3) {
        const Rb = Math.max(0.5, o.r * 1.3) * S * v.unitGrow(o);
        g.globalAlpha = 0.9; g.strokeStyle = PROTECT; g.lineWidth = Math.max(2, S * 0.04);
        for (let q = 0; q < 6; q++) { const a = -v.now * 0.8 + (q * TAU) / 6; g.beginPath(); g.arc(X, Y, Rb, a, a + 0.5); g.stroke(); }
      }
    }
    g.globalAlpha = 1;
    this.drawFx(g, 1);
  }

  /** Many shields at once: every dome in one fill and one rim, every recharge arc in one stroke, every broken dome in
   *  one faint stroke (no dashes, no lattice). */
  private shields(g: CanvasRenderingContext2D): void {
    const v = this.v, S = v.S, es = v.fight.enemies, now = v.now;
    const flick = (Math.floor(now * 8) & 1) === 0;
    for (let pass = 0; pass < 5; pass++) {
      g.beginPath();
      let any = 0;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e.alive || !(e.maxShield > 0) || e.status & ST_HIDDEN) continue;
        const q = e.shield / e.maxShield;
        const X = v.ox + e.x * S, Y = v.oy + e.y * S;
        const H = v.hitH(e) * 2 * S, R = Math.max(0.22, e.r * 1.2) * S * v.unitGrow(e);
        const big = !!e.arch && BOSS.has(e.arch);
        const rx = big ? Math.max(R * 2, S * 0.95) : R * 1.05, ry = big ? rx * 0.8 : H * 0.62, cy = big ? Y - ry * 0.55 : Y - H * 0.48;
        const dis = q <= 0 && this.isDisrupted(e);
        // a hexagonal dome (the shield's own mark is a hexagon): far cheaper than a curve for dozens of them
        if (pass === 0 && q > 0) { poly(g, X, cy, rx, ry, 6, Math.PI / 6); any++; }
        else if (pass === 1 && q <= 0 && !big && !dis) { poly(g, X, cy, rx, ry, 6, Math.PI / 6); any++; }
        else if (pass === 3 && dis) { this.brokenRing(g, e, X, cy, rx, ry, now); any++; }
        else if (pass === 4 && dis) {
          const a0 = -Math.PI / 2;
          g.moveTo(X, Y - R * 0.6); g.ellipse(X, Y, R * 1.05, R * 0.6, 0, a0, a0 + this.disLeft(e) * TAU); any++;
        }
        else if (pass === 2 && q < 0.999 && !big && !dis) {
          const d = this.downAt.get(e.id);
          const fr = q > 0 ? q : d !== undefined ? clamp01((now - d) / 1) : 0;
          if (fr <= 0) continue;
          const a0 = -Math.PI / 2;
          g.moveTo(X, Y - R * 0.6); g.ellipse(X, Y, R * 1.05, R * 0.6, 0, a0, a0 + fr * TAU); any++;
        }
      }
      if (!any) continue;
      if (pass === 0) {
        g.globalAlpha = 0.14; g.fillStyle = SHIELD_FILL; g.fill();
        g.globalAlpha = 0.6; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1.2, S * 0.018); g.stroke();
      } else if (pass === 1) { g.globalAlpha = 0.3; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1, S * 0.012); g.stroke(); }
      else if (pass === 2) { g.globalAlpha = 0.85; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1.4, S * 0.022); g.stroke(); }
      else if (pass === 3) { g.globalAlpha = flick ? 0.9 : 0.45; g.strokeStyle = DISRUPT; g.lineWidth = Math.max(1.5, S * 0.024); g.stroke(); }
      else {
        g.globalAlpha = 0.85; g.strokeStyle = DISRUPT; g.lineWidth = Math.max(1.4, S * 0.022);
        this.dash[0] = S * 0.04; this.dash[1] = S * 0.03; g.setLineDash(this.dash); g.stroke(); g.setLineDash(EMPTY);
      }
    }
    g.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- Disrupted (Plasma) */

  /** Its shield is Disrupted: down, and kept from regrowing (EnemyView.disrupted seconds left, ST_DISRUPTED). */
  private isDisrupted(e: EnemyView): boolean {
    if (!(e.status & ST_DISRUPTED) || !((e.disrupted ?? 0) > 0)) {
      if (this.disLen.size && this.disLen.has(e.id)) this.disLen.delete(e.id);
      return false;
    }
    return true;
  }
  /** 0..1 of the disruption left (its full length learned from the countdown: it jumps up when renewed). */
  private disLeft(e: EnemyView): number {
    const left = e.disrupted ?? 0;
    let L = this.disLen.get(e.id);
    if (L === undefined || left > L + 0.05) { L = left; this.disLen.set(e.id, L); }
    return L > 0 ? clamp01(left / L) : 0;
  }
  /** The broken ring where the shield was: seven short arcs, slowly turning (appended to the current path). */
  private brokenRing(g: CanvasRenderingContext2D, e: EnemyView, X: number, cy: number, rx: number, ry: number, now: number): void {
    const n = 7, a00 = 0.15 + now * 0.4 + hash(e.id) * TAU, span = (TAU / n) * 0.55;
    for (let k = 0; k < n; k++) {
      const a0 = a00 + (k / n) * TAU;
      g.moveTo(X + Math.cos(a0) * rx, cy + Math.sin(a0) * ry);
      g.ellipse(X, cy, rx, ry, 0, a0, a0 + span);
    }
  }
  /** One Disrupted mark: the broken rose ring flickering four times a second, and at the feet the time it stays down
   *  as a draining dashed arc (no text on the board: the enemy card shows the seconds). */
  private disrupted(g: CanvasRenderingContext2D, e: EnemyView, X: number, Y: number, cy: number, rx: number, ry: number, R: number): void {
    const S = this.v.S, now = this.v.now;
    const on = (Math.floor(now * 8) & 1) === 0;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = on ? 0.95 : 0.45; g.strokeStyle = DISRUPT; g.lineWidth = Math.max(1.6, S * 0.028);
    g.beginPath(); this.brokenRing(g, e, X, cy, rx, ry, now); g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.9; g.lineWidth = Math.max(1.5, S * 0.026);
    this.dash[0] = S * 0.04; this.dash[1] = S * 0.03; g.setLineDash(this.dash);
    g.beginPath(); g.ellipse(X, Y, R * 1.05, R * 0.6, 0, -Math.PI / 2, -Math.PI / 2 + this.disLeft(e) * TAU); g.stroke();
    g.setLineDash(EMPTY);
  }

  /** Many repaired enemies at once: their climbing rings in one stroke and their plus marks in another. */
  private repairs(g: CanvasRenderingContext2D): void {
    const v = this.v, S = v.S, es = v.fight.enemies, now = v.now;
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      let any = 0;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e.alive || !(e.status & ST_REPAIRING || e.arch === 'revenant') || e.hp >= e.maxHp || e.status & ST_HIDDEN) continue;
        const X = v.ox + e.x * S, Y = v.oy + e.y * S, H = v.hitH(e) * 2 * S, R = Math.max(0.18, e.r) * S * v.unitGrow(e);
        if (pass === 0) {
          const q = ((now + hash(e.id) * 3) % 1) / 0.6;
          if (q >= 1) continue;
          const cy = Y - H * 0.6 * q, rx = R * (0.9 - 0.2 * q), ry = R * 0.35;
          poly(g, X, cy, rx, ry, 8); any++;
        } else {
          const s = S * 0.05, px = X + R * 0.5, py = Y - H * 0.95;
          g.moveTo(px - s, py); g.lineTo(px + s, py); g.moveTo(px, py - s); g.lineTo(px, py + s); any++;
        }
      }
      if (!any) continue;
      g.globalAlpha = pass ? 0.8 : 0.55; g.strokeStyle = pass ? REPAIR_CORE : REPAIR; g.lineWidth = Math.max(1.2, S * (pass ? 0.02 : 0.016)); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /** A shield: a dome round the body while it holds (stronger at the front, lattice when few), a flash and shards
   *  when it breaks; while down, a faint dashed dome and the recharge arc at the feet (the wait, then the refill). */
  private shield(g: CanvasRenderingContext2D, e: EnemyView, X: number, Y: number): void {
    const v = this.v, S = v.S, now = v.now;
    const H = v.hitH(e) * 2 * S, R = Math.max(0.22, e.r * 1.2) * S * v.unitGrow(e);
    const big = !!e.arch && BOSS.has(e.arch);
    const rx = big ? Math.max(R * 2, S * 0.95) : R * 1.05, ry = big ? rx * 0.8 : H * 0.62, cy = big ? Y - ry * 0.55 : Y - H * 0.48;
    const q = e.shield / e.maxShield;
    const many = v.crowd > 120;
    if (q <= 0 && this.isDisrupted(e)) { this.disrupted(g, e, X, Y, cy, rx, ry, R); g.globalAlpha = 1; return; }
    if (q > 0) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = (many ? 0.12 : 0.18) * (0.4 + 0.6 * q); g.fillStyle = SHIELD_FILL;
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, 0, TAU); g.fill();
      const a0 = Math.atan2(e.hy, e.hx);
      g.globalAlpha = 0.9 * (0.35 + 0.65 * q); g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1.4, S * 0.024);
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, a0 - 1.4, a0 + 1.4); g.stroke();
      g.globalAlpha = 0.35 * q; g.lineWidth = Math.max(1, S * 0.012);
      g.beginPath(); g.ellipse(X, cy, rx, ry, 0, 0, TAU); g.stroke();
      if (!many) {
        // a few lattice lines: an energy field, not a ring
        g.globalAlpha = 0.25 * q; g.beginPath();
        g.moveTo(X - rx * 0.7, cy - ry * 0.2); g.lineTo(X, cy - ry * 0.55); g.lineTo(X + rx * 0.7, cy - ry * 0.2);
        g.moveTo(X - rx * 0.75, cy + ry * 0.25); g.lineTo(X, cy - ry * 0.05); g.lineTo(X + rx * 0.75, cy + ry * 0.25);
        g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    }
    if (q < 0.999 && !big) {
      // the recharge arc at the feet (not for a boss: its shield comes by its cycle or phase, the timer ring says when): the 1 s wait after the last hit (dashed), then the refill (solid)
      const d = this.downAt.get(e.id);
      const wait = q <= 0 && d !== undefined ? clamp01((now - d) / 1) : -1;
      if (q <= 0) {
        g.globalAlpha = 0.35; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1, S * 0.012);
        this.dash[0] = S * 0.05; this.dash[1] = S * 0.06; g.setLineDash(this.dash);
        g.beginPath(); g.ellipse(X, cy, rx, ry, 0, 0, TAU); g.stroke(); g.setLineDash(EMPTY);
      }
      if (many && q > 0) return;
      const fr = q > 0 ? q : wait > 0 ? wait : 0;
      if (fr > 0) {
        g.globalAlpha = 0.9; g.strokeStyle = q > 0 ? SHIELD_RIM : SHIELD_FILL; g.lineWidth = Math.max(1.5, S * 0.026);
        if (q <= 0) { this.dash[0] = S * 0.04; this.dash[1] = S * 0.03; g.setLineDash(this.dash); }
        g.beginPath(); g.ellipse(X, Y, R * 1.05, R * 0.6, 0, -Math.PI / 2, -Math.PI / 2 + fr * TAU); g.stroke();
        g.setLineDash(EMPTY);
      }
    }
    g.globalAlpha = 1;
  }

  /** Repair: a ring that climbs the body each second (a Revenant's own weld pulse, any regeneration), a core glow,
   *  and a green plus rising now and then. */
  private repair(g: CanvasRenderingContext2D, e: EnemyView, X: number, Y: number): void {
    const v = this.v, S = v.S, now = v.now;
    const H = v.hitH(e) * 2 * S, R = Math.max(0.18, e.r) * S * v.unitGrow(e);
    const ph = (now + hash(e.id) * 3) % 1;
    g.globalCompositeOperation = 'lighter';
    if (ph < 0.6) {
      const q = ph / 0.6;
      g.globalAlpha = (1 - q) * 0.9; g.strokeStyle = REPAIR; g.lineWidth = Math.max(1.2, S * 0.02);
      g.beginPath(); g.ellipse(X, Y - H * 0.6 * q, R * (0.9 - 0.2 * q), R * 0.35, 0, 0, TAU); g.stroke();
    }
    if (e.arch === 'revenant' && v.crowd < 150) { g.globalAlpha = 0.6 + 0.3 * Math.sin(now * 6 + e.id); gput(g, v, v.sp!.glow[TINTS.elPoison.g], X, Y - H * 0.5, S * 0.14); }
    const p2 = (now * 0.8 + hash(e.id + 7)) % 1;
    if (p2 < 0.5) {
      const q = p2 / 0.5, s = S * 0.05, px = X + R * 0.5, py = Y - H * (0.8 + 0.5 * q);
      g.globalAlpha = 1 - q; g.strokeStyle = REPAIR_CORE; g.lineWidth = Math.max(1.2, S * 0.022);
      g.beginPath(); g.moveTo(px - s, py); g.lineTo(px + s, py); g.moveTo(px, py - s); g.lineTo(px, py + s); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /** Offspring left: lit pips in up to two rows of six over the body (a Broodmother's eggs, the Hive's drones, a
   *  Carrier's load; more than 12: a bar after the pips). All of them in one backing fill and one pip fill. */
  private pips(g: CanvasRenderingContext2D): void {
    const v = this.v, S = v.S, es = v.fight.enemies;
    const r = Math.max(1.5, S * 0.03), sp = r * 2.6;
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        const left = e.offspringLeft ?? -1;
        // only while a stand-in is drawn: the real art counts them itself (the Broodmother's eggs, the Hive's cells)
        if (!e.alive || left <= 0 || !(e.arch === 'broodmother' || e.arch === 'hive' || e.arch === 'carrier') || !v.artStand(e)) continue;
        const X = v.ox + e.x * S, Y = v.oy + e.y * S, y0 = Y - v.hitH(e) * 2 * S * 0.55;
        const k = Math.min(12, left), cols = Math.min(6, k), x0 = X - (cols * sp) / 2;
        if (pass === 0) g.rect(x0 - r, y0 - r * 1.6, cols * sp + r * 2 + (left > 12 ? r * 2 : 0), (k > 6 ? 2 : 1) * sp + r * 1.2);
        else {
          for (let j = 0; j < k; j++) { const cx = x0 + sp / 2 + (j % 6) * sp, cy = y0 + Math.floor(j / 6) * sp; g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, TAU); }
          if (left > 12) g.rect(x0 + cols * sp + r * 0.3, y0 - r, r * 1.2, sp + r * 2);
        }
      }
      g.globalAlpha = pass ? 1 : 0.85; g.fillStyle = pass ? '#FFB040' : '#05080E'; g.fill();
    }
    g.globalAlpha = 1;
  }

  /** A boss: while its art stands in, its phase look drawn over it (the Leviathan's casings as rims, the Colossus'
   *  plates); the stagger between phases (sway is in drawEnemy) as a dizzy ring of stars. */
  private boss(g: CanvasRenderingContext2D, e: EnemyView, X: number, Y: number): void {
    const v = this.v, S = v.S, now = v.now;
    const H = v.hitH(e) * 2 * S, R = Math.max(0.4, e.r * 1.15) * S * v.unitGrow(e);
    const ph = e.phase ?? 0;
    if (v.artStand(e)) {
      if (e.arch === 'leviathan') {
        // count the rims = casings left (3, 2, 1, none)
        const left = Math.max(0, 3 - ph);
        g.strokeStyle = '#FF4A3A'; g.lineWidth = Math.max(2, S * 0.035);
        for (let k = 0; k < left; k++) { g.globalAlpha = 0.9; g.beginPath(); g.ellipse(X, Y - H * (0.15 + 0.14 * k), R * (1.05 - 0.17 * k), R * (0.45 - 0.07 * k), 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); }
      } else if (e.arch === 'colossus' && ph === 0) {
        // armoured: steel slabs across the chest
        g.globalAlpha = 0.85; g.fillStyle = '#9AA6B2'; g.strokeStyle = '#2A3038'; g.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.rect(X - R * 0.55, Y - H * (0.75 - 0.13 * k), R * 1.1, H * 0.1); g.fill(); g.stroke(); }
      }
    }
    if (e.status & ST_STAGGERED) {
      const cy = Y - H - S * 0.2;
      g.globalAlpha = 1;
      for (let k = 0; k < 4; k++) {
        const a = now * 4 + (k * TAU) / 4, x = X + Math.cos(a) * R * 0.6, y = cy + Math.sin(a) * R * 0.2;
        put(g, v.sp!.stunStar, x, y, v.sp!.stunStar.r * 1.3);
      }
    }
    g.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- marks over the bar */

  /** Height in device px of the marks drawn over an enemy's bar (the element marks go above them). */
  marksH(e: EnemyView): number { return tierOf(e) > 0 && this.modChips.length ? (this.modChips[0]?.h ?? 0) + 1 : 0; }

  /** Tier and modifier marks over the health bar: Enhanced and above only; in a big crowd only elites and champions. */
  drawMarks(g: CanvasRenderingContext2D): void {
    if (!(this.need & N_TIER) || !this.modChips.length) return;
    const v = this.v, S = v.S, es = v.fight.enemies, crowd = v.crowd > 120;
    const bh = Math.max(2, Math.round(S * 0.042));
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const t = tierOf(e);
      if (t === 0 || (crowd && t === 1)) continue;
      const mods = e.mods ?? 0;
      let n = 1;
      for (let k = 0; k < 8; k++) if (mods & (1 << k)) n++;
      const boss = e.rank === 'boss', champ = e.rank === 'champion' || t === 3;
      const h = boss ? bh + 3 : champ ? bh + 1 : bh;
      const X = v.ox + e.x * S, Y = v.oy + e.y * S;
      const y0 = Math.round(Y - v.hitH(e) * 2 * S - S * 0.14 - h);
      const c0 = this.tierChips[0];
      if (!c0) continue;
      const d = c0.w - 1, cy = Math.round(y0 - d / 2 - (e.maxShield > 0 && e.shield > 0 ? 4 : 1));
      let x = X - ((n - 1) * d) / 2;
      const tc = this.tierChips[t - 1];
      if (tc) blit(g, tc, Math.round(x), cy);
      x += d;
      for (let k = 0; k < 8; k++) if (mods & (1 << k)) { const c = this.modChips[k]; if (c) blit(g, c, Math.round(x), cy); x += d; }
    }
  }

  /* ---------------------------------------------------------------- effects */

  private drawFx(g: CanvasRenderingContext2D, layer: 0 | 1): void {
    const a = this.act;
    if (!a.length) return;
    const v = this.v, S = v.S, now = v.now;
    g.lineCap = 'round';
    for (let i = 0; i < a.length; i++) {
      const it = a[i];
      const age = now - it.t0;
      if (age < 0 || age >= it.life) continue;
      const q = age / it.life, f = 1 - q;
      const ground = it.type === X_PULSE || it.type === X_SPAWN || it.type === X_PHASE || it.type === X_BAY;
      if (ground !== (layer === 0)) continue;
      const X = v.ox + it.x * S, Y = v.oy + it.y * S;
      switch (it.type) {
        case X_PULSE: {
          g.globalAlpha = 0.7 * f; g.strokeStyle = REPAIR; g.lineWidth = Math.max(1.5, S * 0.03 * f + 1);
          g.beginPath(); g.ellipse(X, Y, it.r * S * easeOut(q), it.r * S * 0.62 * easeOut(q), 0, 0, TAU); g.stroke();
          break;
        }
        case X_SPAWN: {
          // the birth at the parent: by kind (split halves, hatch panels, an egg's crack, a spark's flash) and a line to
          // where the offspring stands
          const X1 = v.ox + it.x1 * S, Y1 = v.oy + it.y1 * S;
          g.globalAlpha = 0.8 * f; g.strokeStyle = it.kind === 4 ? '#FFE14A' : '#FFB040'; g.lineWidth = Math.max(1.2, S * 0.02);
          this.dash[0] = S * 0.05; this.dash[1] = S * 0.05; g.setLineDash(this.dash); g.lineDashOffset = -now * S;
          g.beginPath(); g.moveTo(X, Y); g.lineTo(X1, Y1); g.stroke(); g.setLineDash(EMPTY);
          const rr = S * (0.25 + 0.45 * easeOut(q));
          g.globalAlpha = f; g.lineWidth = Math.max(2, S * 0.045);
          if (it.kind === 1) { // split: two half-rings flying apart
            g.beginPath(); g.arc(X - rr * 0.4, Y, rr, Math.PI * 0.5, Math.PI * 1.5); g.stroke();
            g.beginPath(); g.arc(X + rr * 0.4, Y, rr, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
          } else if (it.kind === 2) { // a hatch opening: four panels thrown out
            g.beginPath();
            for (let k = 0; k < 4; k++) { const an = k * TAU / 4 + 0.4, px = X + Math.cos(an) * rr, py = Y + Math.sin(an) * rr * 0.7; g.moveTo(px - S * 0.04, py); g.lineTo(px + S * 0.04, py); }
            g.stroke();
            g.beginPath(); g.ellipse(X, Y, rr * 0.8, rr * 0.5, 0, 0, TAU); g.stroke();
          } else if (it.kind === 3) { // an egg cracking: a pale shell ring with a zigzag
            g.strokeStyle = '#FFE8C8'; g.beginPath(); g.ellipse(X, Y, rr * 0.7, rr * 0.5, 0, 0, TAU); g.stroke();
            g.beginPath(); g.moveTo(X - rr * 0.5, Y); g.lineTo(X - rr * 0.2, Y - rr * 0.2); g.lineTo(X, Y); g.lineTo(X + rr * 0.2, Y - rr * 0.2); g.lineTo(X + rr * 0.5, Y); g.stroke();
          } else { // a spark: a little starburst
            g.globalCompositeOperation = 'lighter'; gput(g, v, v.sp!.glow[TINTS.gold.g], X, Y - S * 0.1, rr); g.globalCompositeOperation = 'source-over';
          }
          if (it.enemy >= 0 && q < 0.6) { const e = v.enemyById.get(it.enemy); if (e && e.alive) { g.globalAlpha = (1 - q / 0.6) * 0.9; g.strokeStyle = '#FFE0B0'; g.lineWidth = Math.max(1, S * 0.018); g.beginPath(); g.ellipse(v.ox + e.x * S, v.oy + e.y * S, S * 0.2, S * 0.12, 0, 0, TAU); g.stroke(); } }
          break;
        }
        case X_BAY: {
          g.globalCompositeOperation = 'lighter'; g.globalAlpha = f;
          gput(g, v, v.sp!.glow[TINTS.red.g], X, Y - S * 0.25, S * 0.45 * (0.7 + 0.5 * q));
          g.globalCompositeOperation = 'source-over';
          break;
        }
        case X_PHASE: {
          g.globalAlpha = f; g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(2, S * 0.06 * f);
          g.beginPath(); g.ellipse(X, Y, it.r * S * easeOut(q), it.r * S * 0.6 * easeOut(q), 0, 0, TAU); g.stroke();
          break;
        }
        case X_HEAL: {
          // a green beam from the healer's place to the one healed (following it), a plus over the healed
          const e = it.enemy >= 0 ? v.enemyById.get(it.enemy) : undefined;
          const ex = e ? e.x : it.x1, ey = e ? e.y : it.y1, h = e ? v.hitH(e) : 0.2;
          const X1 = v.ox + ex * S, Y1 = v.oy + (ey - h) * S, Y0 = Y - S * 0.35;
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = 0.45 * f; g.strokeStyle = REPAIR; g.lineWidth = Math.max(2, S * 0.05);
          g.beginPath(); g.moveTo(X, Y0); g.lineTo(X1, Y1); g.stroke();
          g.globalAlpha = 0.9 * f; g.strokeStyle = REPAIR_CORE; g.lineWidth = Math.max(1, S * 0.014); g.stroke();
          const s = S * 0.06, py = Y1 - S * (0.25 + 0.25 * q);
          g.globalAlpha = f; g.strokeStyle = REPAIR; g.lineWidth = Math.max(1.5, S * 0.025);
          g.beginPath(); g.moveTo(X1 - s, py); g.lineTo(X1 + s, py); g.moveTo(X1, py - s); g.lineTo(X1, py + s); g.stroke();
          g.globalCompositeOperation = 'source-over';
          break;
        }
        case X_BREAK: {
          // the dome shatters: a flash and shards flying out
          const e = it.enemy >= 0 ? v.enemyById.get(it.enemy) : undefined;
          const ex = e ? e.x : it.x, ey = e ? e.y : it.y, h = e ? v.hitH(e) : 0.25;
          const bk = e && e.arch && BOSS.has(e.arch) ? 2 : 1;
          const cx = v.ox + ex * S, cy = v.oy + (ey - h) * S, R = S * (0.3 + 0.35 * q) * bk;
          g.globalCompositeOperation = 'lighter';
          g.globalAlpha = 0.5 * f; g.fillStyle = SHIELD_FILL; g.beginPath(); g.ellipse(cx, cy, R, R * 1.1, 0, 0, TAU); g.fill();
          g.globalAlpha = f; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1.2, S * 0.02);
          g.beginPath();
          for (let k = 0; k < 7; k++) { const an = hash(it.seed + k) * TAU, r0 = R * 0.8, r1 = R * 1.25; g.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0); g.lineTo(cx + Math.cos(an + 0.15) * r1, cy + Math.sin(an + 0.15) * r1); }
          g.stroke();
          g.globalCompositeOperation = 'source-over';
          break;
        }
        case X_RETURN: {
          const e = it.enemy >= 0 ? v.enemyById.get(it.enemy) : undefined;
          if (!e) break;
          const cx = v.ox + e.x * S, cy = v.oy + (e.y - v.hitH(e)) * S, R = S * (0.6 - 0.3 * q) * (e.arch && BOSS.has(e.arch) ? 2 : 1);
          g.globalAlpha = 0.8 * f; g.strokeStyle = SHIELD_RIM; g.lineWidth = Math.max(1.5, S * 0.03);
          g.beginPath(); g.ellipse(cx, cy, R, R * 1.1, 0, 0, TAU); g.stroke();
          break;
        }
        case X_CLOAK: {
          // hiding: a pale ring closing; showing: a ring opening
          const e = it.enemy >= 0 ? v.enemyById.get(it.enemy) : undefined;
          const ex = e ? e.x : it.x, ey = e ? e.y : it.y, h = e ? v.hitH(e) : 0.25;
          const cx = v.ox + ex * S, cy = v.oy + (ey - h) * S, R = S * (it.kind ? 0.55 - 0.3 * q : 0.25 + 0.3 * q);
          g.globalAlpha = 0.8 * f; g.strokeStyle = CLOAK; g.lineWidth = Math.max(1.2, S * 0.02);
          g.beginPath(); g.ellipse(cx, cy, R, R * 1.2, 0, 0, TAU); g.stroke();
          if (!v.low && q < 0.05 && it.kind === 0) v.parts.emit(P_EMBER, TINTS.white.g, ex, ey, h, 0, 0, 0.4, 0.4, 0.7);
          break;
        }
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
}

const EMPTY: number[] = [];

/** Appends a closed polygon of n sides round (X, Y) with radii rx, ry (cheap stand-ins for ellipses in big crowds). */
function poly(g: CanvasRenderingContext2D, X: number, Y: number, rx: number, ry: number, n: number, rot = 0): void {
  for (let i = 0; i <= n; i++) {
    const a = rot + (i / n) * TAU, x = X + Math.cos(a) * rx, y = Y + Math.sin(a) * ry;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
}

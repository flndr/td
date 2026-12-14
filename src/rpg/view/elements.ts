// The element layer of the board: everything the eight elements put on the screen, drawn from the fight's
// element-generic views and events only (EnemyView.elementTop / elementTopFill / elements / elementFill / pullX / pullY,
// ST_FROZEN, ST_PULLED, FightView.elementZones, the element* events), so an element shows the moment it works.
//   - every affected enemy: a soft colour at its feet and a thin meter line under its health bar (also in swarms);
//   - elites, champions, bosses and the tapped enemy: up to three element marks over the bar, the fullest first;
//   - frozen enemies iced over (whitened, a faceted ice shell), pulled enemies leaning and streaking to the anchor;
//   - ground zones, one look per element, bounded by a crisp rim, fading in and blinking out in their last second;
//   - events: blasts, ruptures, implosions, travelling spreads, jumps, pulls, freezes, zone births, threshold flares;
//   - a tower's element badge at its lower left and a small accent on its shots.
// Never colour alone: every element has its own shape (marks, zone motif, explosion), as the screens' marks do.
// Effects quality ('rich' and 'full' alike here, or 'reduced') is the view's own, apart from the simulation, and thins itself when the
// frame's drawing runs over budget. Nothing here allocates per frame: pooled items, typed buffers, baked sprites.
import { ELEMENT_IDS, type ElementId } from '../contract';
import { ELEMENTS } from '../data/elements';
import { ELEMENT_MARKS, elementMarkSvg } from '../art/element-marks';
import { ST_PULLED, type ElementZoneView, type EnemyView, type FightEvent, type TowerView } from '../sim';
import { blit, makeCanvas, type PF } from './atlas';
import { FX_BLAST, FX_BOLT, FX_DISCHARGE, FX_IMPACT, FX_RING, FX_SCORCH, gput, P_EMBER } from './fx';
import { put } from './sprites';
import { ELEMENT_TINT, type Tint } from './palette';
import type { View } from './view';

const TAU = Math.PI * 2;
const N_EL = 8;
export const EL_FIRE = 0, EL_FROST = 1, EL_POISON = 2, EL_CORROSION = 3, EL_ELECTRICITY = 4, EL_GRAVITY = 5, EL_RADIATION = 6, EL_VOID = 7;

const EL_INDEX: Record<string, number> = {};
ELEMENT_IDS.forEach((id, i) => { EL_INDEX[id] = i; });

// The element's own colour from its data when the data gives one as #rrggbb (ElementDef.colour is words today:
// "green", "orange and red"; the hex values in palette.ts are the screens' colours for those words).
ELEMENT_IDS.forEach((id, i) => {
  const c = ELEMENTS[id]?.colour;
  if (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) (ELEMENT_TINT[i] as Tint).main = c;
});

/** ELEMENT_IDS index of an element id (-1 for none). */
export function elIndex(id: ElementId | null | undefined): number {
  if (!id) return -1;
  const k = EL_INDEX[id];
  return k === undefined ? -1 : k;
}
/** The element of an event: its `element`, else the head of its mechanic name ('poison.rupture'). */
function eventEl(ev: FightEvent): number {
  const k = elIndex(ev.element ?? null);
  if (k >= 0) return k;
  const n = ev.name, d = n.indexOf('.');
  if (d <= 0) return -1;
  for (let i = 0; i < N_EL; i++) if (n.startsWith(ELEMENT_IDS[i]) && d === ELEMENT_IDS[i].length) return i;
  return -1;
}

/** Dark ground colour of each element's zone (fills under the rim), and the light one (frost's ice, etc.). */
const DARK = ['#2A0A04', '#0C2A3C', '#0B2A0E', '#262E04', '#2A2604', '#14082E', '#2E1804', '#04020C'];
/** A zone's single fill when many zones are drawn (no additive second fill): readable on the dark board. */
const MID = ['#7A2410', '#3E7C98', '#22802E', '#66780E', '#6A6020', '#43307A', '#7A4810', '#0A0620'];
const ICE = '#F2FCFF', ICE_FILL = '#BFEFFF';

function hash(n: number): number { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); }
function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }
function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }

/* ------------------------------------------------------------------ marks (rasterised once per colour) */

const markImg: (HTMLImageElement | null)[] = [null, null, null, null, null, null, null, null];
let markLoaded = 0;
let marksAsked = false;
function loadMarks(): void {
  if (marksAsked || typeof Image === 'undefined') return;
  marksAsked = true;
  ELEMENT_IDS.forEach((id, i) => {
    const img = new Image();
    img.onload = () => { markImg[i] = img; markLoaded++; };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(elementMarkSvg(ELEMENT_MARKS[id], ELEMENT_TINT[i].main, 96));
  });
}

/* ------------------------------------------------------------------ pooled event effects */

const E_EXPL = 1, E_SPREAD = 2, E_CHAIN = 3, E_PULL = 4, E_FREEZE = 5, E_ZONE = 6, E_TRIG = 7;
/** New effects accepted per frame, by type (the fight sends up to 96 element events a tick; the rest is dropped
 *  quietly), and how many of each type may be alive at once (over it, the oldest of that type gives way). */
const INTAKE = [0, 3, 5, 4, 2, 3, 2, 3];
const LIVE = [0, 10, 26, 18, 6, 12, 8, 12];
const MAX_EFX = 160;

class EFx {
  type = 0; k = 0; t0 = 0; life = 0;
  x = 0; y = 0; z = 0; x1 = 0; y1 = 0; z1 = 0; r = 0; seed = 0;
}

/** The effects setting: 'rich' ("Richer": the elements as 'full', and the view's richer effects, ./rich.ts), 'full'
 *  ("Standard") or 'reduced' ("Reduced"). */
export type EffectsQuality = 'rich' | 'full' | 'reduced';

export class ElementLayer {
  /** 'rich', 'full' or 'reduced' (fewer particles, simpler zones, no accents on shots); set by the game. The element
   *  effects draw 'rich' as 'full'. */
  quality: EffectsQuality = 'full';
  /** Thin automatically when the frame's drawing runs over budget (dev: off to measure the full cost). */
  autoThin = true;
  /** Automatic thinning: 0 none, 1, 2 (most). */
  thin = 0;
  /** Detail this frame: 2 full, 1 thinned, 0 reduced. */
  lvl = 2;
  /** The tapped enemy (its marks are shown whatever its rank), -1 none. */
  tapped = -1;
  private ema = 0;
  private thinT = -9;

  private act: EFx[] = [];
  private free: EFx[] = [];
  private intake = new Int16Array(8);
  private live = new Int16Array(8);
  private seedN = 7;
  // meter lines, bucketed by element: x, y, width, fill
  private static readonly CAP = 512;
  private lx = new Float32Array(N_EL * ElementLayer.CAP);
  private ly = new Float32Array(N_EL * ElementLayer.CAP);
  private lw = new Float32Array(N_EL * ElementLayer.CAP);
  private lf = new Float32Array(N_EL * ElementLayer.CAP);
  private ln = new Int32Array(N_EL);
  // baked: mark chips (per tile size)
  private chipS = 0;
  private chipLoaded = -1;
  private chips: PF[] = [];
  private badges: PF[] = [];
  private dash: number[] = [0, 0];
  private top3 = new Int8Array(3);
  /** Counters for the dev page. */
  drawn = 0;
  frozenN = 0;

  constructor(private readonly v: View) {
    for (let i = 0; i < MAX_EFX; i++) this.free.push(new EFx());
    loadMarks();
  }

  /** Detail of per-enemy effects this frame: lvl, one lower in a big crowd (more than 150 alive). */
  elvl = 2;

  setQuality(q: EffectsQuality): void { this.quality = q; }

  /** Once a frame before drawing: detail level, per-frame intake and counters. */
  begin(): void {
    const base = this.quality === 'reduced' || this.v.low ? 0 : 2;
    this.lvl = Math.max(0, base - this.thin);
    this.elvl = this.v.crowd > 150 ? Math.min(1, this.lvl) : this.lvl;
    this.intake.fill(0);
    this.frozenN = 0;
    this.sweep();
    if (this.chipS !== this.v.S || this.chipLoaded !== markLoaded) this.bakeChips();
  }

  /** Once a frame after drawing: the frame's drawing milliseconds, for automatic thinning. */
  end(ms: number): void {
    if (!(ms >= 0)) return;
    this.ema = this.ema * 0.9 + ms * 0.1;
    if (!this.autoThin) { this.thin = 0; return; }
    const now = this.v.now;
    if (this.ema > 10 && this.thin < 2 && now - this.thinT > 0.6) { this.thin++; this.thinT = now; }
    else if (this.ema < 5 && this.thin > 0 && now - this.thinT > 3) { this.thin--; this.thinT = now; }
  }

  /* ------------------------------------------------------------------ chips */

  private bakeChips(): void {
    const S = this.v.S;
    this.chipS = S; this.chipLoaded = markLoaded;
    const cs = Math.max(12, Math.round(S * 0.3));
    const bs = Math.max(14, Math.round(S * 0.27)) + 2;
    this.chips.length = 0; this.badges.length = 0;
    for (let k = 0; k < N_EL; k++) { this.chips.push(this.chip(k, cs, false)); this.badges.push(this.chip(k, bs, true)); }
  }

  private chip(k: number, d: number, badge: boolean): PF {
    const c = makeCanvas(d + 2, d + 2, true), g = c.getContext('2d')!;
    const t = ELEMENT_TINT[k], r = d / 2, cx = r + 1, cy = r + 1;
    g.fillStyle = '#04070D'; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill();
    g.fillStyle = badge ? '#132136' : '#0A111C'; g.beginPath(); g.arc(cx, cy, r - 1.5, 0, TAU); g.fill();
    g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, d * 0.08); g.beginPath(); g.arc(cx, cy, r - 1.5 - g.lineWidth / 2 + 0.5, 0, TAU); g.stroke();
    const img = markImg[k];
    const m = d * 0.6;
    if (img) {
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
      g.drawImage(img, cx - m / 2, cy - m / 2, m, m);
    } else { g.fillStyle = t.main; g.beginPath(); g.arc(cx, cy, d * 0.18, 0, TAU); g.fill(); }
    return { c, x: 0, y: 0, w: d + 2, h: d + 2, ax: cx, ay: cy };
  }

  /* ------------------------------------------------------------------ events */

  event(ev: FightEvent): void {
    const k = eventEl(ev);
    if (k < 0) return;
    const v = this.v, now = v.now, lvl = this.lvl;
    const tint = ELEMENT_TINT[k];
    switch (ev.type) {
      case 'elementExplosion': {
        if (!this.take(E_EXPL)) return;
        const r = Math.max(0.35, ev.r || 0.8);
        if ((k === EL_FIRE && v.fx.counts[FX_BLAST] > 10) || (k === EL_ELECTRICITY && v.fx.counts[FX_DISCHARGE] > 6)) return;
        if (lvl === 0) { const rg = v.fx.add(FX_RING, now, 0.4, ev.x, ev.y, 0, tint); rg.r = r; return; } // reduced: a ring
        if (k === EL_FIRE) {
          // a fire blast: the fireball, a scorch, embers thrown up
          const it = v.fx.add(FX_BLAST, now, 0.6, ev.x, ev.y, 0, tint); it.r = r;
          const rg = v.fx.add(FX_RING, now, 0.4, ev.x, ev.y, 0, tint); rg.r = r * 1.1;
          if (lvl > 0 && v.fx.counts[FX_SCORCH] < 6) { const s = v.fx.add(FX_SCORCH, now, 2, ev.x, ev.y, 0, tint); s.r = r * 0.55; }
          v.sparks(lvl === 2 ? 10 : 4, tint, ev.x, ev.y, 0.15, 2.5 + r * 2, 0, Math.PI, 0.45);
          if (lvl === 2) for (let i = 0; i < 5; i++) v.parts.emit(P_EMBER, tint.g, ev.x + (v.rnd() - 0.5) * r, ev.y + (v.rnd() - 0.5) * r * 0.6, 0.1, (v.rnd() - 0.5) * 0.6, (v.rnd() - 0.5) * 0.4, 0.8 + v.rnd(), 0.9, 1);
          v.smoke(lvl === 2 ? 3 : 1, ev.x, ev.y, 0.2, r * 0.8, true);
          return;
        }
        if (k === EL_ELECTRICITY) {
          // an electrical burst: rays of lightning, a ring, sparks
          const it = v.fx.add(FX_DISCHARGE, now, 0.32, ev.x, ev.y, 0.2, tint); it.r = r;
          const rg = v.fx.add(FX_RING, now, 0.35, ev.x, ev.y, 0, tint); rg.r = r; rg.tint2 = tint;
          v.sparks(lvl === 2 ? 10 : 4, tint, ev.x, ev.y, 0.2, 3.2, 0, Math.PI, 0.25);
          return;
        }
        const it = this.add(E_EXPL, k, k === EL_VOID || k === EL_GRAVITY ? 0.65 : 0.55, ev.x, ev.y, 0.1);
        it.r = r;
        return;
      }
      case 'elementSpread': {
        if (!this.take(E_SPREAD)) return;
        const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : undefined;
        const it = this.add(E_SPREAD, k, 0.4, ev.x, ev.y, 0.25);
        it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = e ? v.hitH(e) : 0.25;
        return;
      }
      case 'elementChain': {
        if (!this.take(E_CHAIN)) return;
        const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : undefined;
        if (k === EL_ELECTRICITY) {
          if (v.fx.counts[FX_BOLT] > 40) return;
          const it = v.fx.add(FX_BOLT, now, 0.22, ev.x, ev.y, 0.2, tint);
          it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = v.hitH(e); it.z = 0.2; it.w = 0.03;
          return;
        }
        const it = this.add(E_CHAIN, k, 0.32, ev.x, ev.y, 0.25);
        it.x1 = ev.x1; it.y1 = ev.y1; it.z1 = e ? v.hitH(e) : 0.25;
        return;
      }
      case 'elementPull': {
        if (!this.take(E_PULL)) return;
        const it = this.add(E_PULL, k, 0.5, ev.x, ev.y, 0);
        it.r = Math.max(0.5, ev.r || 1.2);
        return;
      }
      case 'elementFreeze': {
        if (!this.take(E_FREEZE)) return;
        const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : undefined;
        const h = e ? v.hitH(e) : 0.25;
        this.add(E_FREEZE, k, 0.5, e ? e.x : ev.x, e ? e.y : ev.y, h);
        if (this.elvl > 1) v.sparks(lvl === 2 ? 6 : 3, ELEMENT_TINT[EL_FROST], ev.x, ev.y, h, 2.2, 0, Math.PI, 0.3);
        return;
      }
      case 'elementZone': {
        if (!this.take(E_ZONE)) return;
        const it = this.add(E_ZONE, k, 0.5, ev.x, ev.y, 0);
        it.r = Math.max(0.3, ev.r || 1);
        return;
      }
      case 'elementTrigger': {
        if (!this.take(E_TRIG)) return;
        const e = ev.enemy >= 0 ? v.enemyById.get(ev.enemy) : undefined;
        this.add(E_TRIG, k, 0.32, e ? e.x : ev.x, e ? e.y : ev.y, e ? v.hitH(e) * 1.3 : 0.3);
        return;
      }
      default: return;
    }
  }

  /** A shot of a tower with an element: a small accent of its colour where an instant line or bolt ends. */
  accent(t: TowerView | null, x: number, y: number, z: number): void {
    if (!t || this.lvl < 2) return;
    const k = elIndex(t.element ?? null);
    if (k < 0 || this.v.fx.counts[FX_IMPACT] > 30) return;
    const it = this.v.fx.add(FX_IMPACT, this.v.now, 0.2, x, y, z, ELEMENT_TINT[k]); it.r = 0.2;
  }

  private take(type: number): boolean {
    // reduced: no travelling or passing effects (spreads, jumps, pulls, zone births, flares): the statuses, zones and
    // blasts carry the picture
    if (this.lvl === 0 && type !== E_EXPL && type !== E_FREEZE) return false;
    const cap = this.elvl === 2 ? INTAKE[type] : Math.max(1, INTAKE[type] >> 1);
    if (this.intake[type] >= cap) return false;
    this.intake[type]++;
    return true;
  }

  private add(type: number, k: number, life: number, x: number, y: number, z: number): EFx {
    const cap = this.elvl === 2 ? LIVE[type] : Math.max(2, LIVE[type] >> 1);
    let it: EFx | undefined;
    if (this.live[type] >= cap) {
      // the oldest of this type gives way (no reordering: it is taken out and pushed again as the newest)
      const a = this.act;
      for (let i = 0; i < a.length; i++) if (a[i].type === type) { it = a[i]; a.copyWithin(i, i + 1); a.length--; break; }
    } else this.live[type]++;
    if (!it) it = this.free.pop();
    if (!it) { it = this.act.shift()!; this.live[it.type]--; this.live[type]++; } // the pool is out: the oldest goes
    it.type = type; it.k = k; it.t0 = this.v.now; it.life = life;
    it.x = it.x1 = x; it.y = it.y1 = y; it.z = it.z1 = z; it.r = 0;
    it.seed = (this.seedN = (this.seedN * 16807) % 2147483647) % 100000;
    this.act.push(it);
    return it;
  }

  private sweep(): void {
    const a = this.act, now = this.v.now;
    let j = 0;
    for (let i = 0; i < a.length; i++) {
      const it = a[i];
      if (now - it.t0 >= it.life) { this.free.push(it); this.live[it.type]--; } else a[j++] = it;
    }
    a.length = j;
  }

  get effects(): number { return this.act.length; }

  /* ------------------------------------------------------------------ enemies: feet, meter lines, marks */

  /** The colour at the feet of every affected enemy (ground layer, before the ground statuses): a soft disc of its
   *  fullest element, wider the fuller. Batched: per element one path of ellipses and one fill, so 450 enemies cost
   *  at most 8 fills and no image draws. */
  drawFeet(g: CanvasRenderingContext2D): void {
    const v = this.v, S = v.S, es = v.fight.enemies;
    const CAP = ElementLayer.CAP, ln = this.ln;
    ln.fill(0);
    let any = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive || !e.elements) continue;
      const k = e.elementTop ?? -1;
      if (k < 0 || ln[k] >= CAP) continue;
      const j = k * CAP + ln[k]++;
      this.lx[j] = v.ox + e.x * S; this.ly[j] = v.oy + e.y * S;
      this.lw[j] = Math.max(0.22, e.r * 1.25) * S * v.unitGrow(e);
      this.lf[j] = e.elementTopFill ?? 0;
      any++;
    }
    if (!any) return;
    for (let k = 0; k < N_EL; k++) {
      const n = ln[k];
      if (!n) continue;
      g.fillStyle = ELEMENT_TINT[k].main;
      // the fuller, the wider (from 75 % to 100 % of the body's ring)
      g.beginPath();
      for (let q = 0; q < n; q++) {
        const j = k * CAP + q;
        const R = this.lw[j] * (0.75 + 0.25 * this.lf[j]), x = this.lx[j], y = this.ly[j], ry = R * 0.56;
        // an octagon close to the ellipse (far cheaper to fill than a curve, the same to the eye at this size)
        g.moveTo(x + R, y); g.lineTo(x + R * 0.71, y + ry * 0.71); g.lineTo(x, y + ry); g.lineTo(x - R * 0.71, y + ry * 0.71);
        g.lineTo(x - R, y); g.lineTo(x - R * 0.71, y - ry * 0.71); g.lineTo(x, y - ry); g.lineTo(x + R * 0.71, y - ry * 0.71); g.closePath();
      }
      g.globalAlpha = 0.4;
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** The thin meter line under every affected enemy's health bar, and the marks over elites, champions, bosses
   *  and the tapped enemy (after the bars). Lines are batched: one backing path, one path per colour. */
  drawMeters(g: CanvasRenderingContext2D): void {
    const v = this.v, S = v.S, F = v.fight, CAP = ElementLayer.CAP;
    const ln = this.ln; ln.fill(0);
    const bh = Math.max(2, Math.round(S * 0.042));
    // in a crowd the lines are thinner and shorter and lose their dark slot, so hundreds never read as a block
    const crowd = v.crowd > 40;
    const lh = crowd ? Math.max(2, Math.round(S * 0.024)) : Math.max(2, Math.round(S * 0.03));
    const wk = crowd ? 0.75 : 1;
    const es = F.enemies;
    let any = 0;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive || !e.elements) continue;
      const k = e.elementTop ?? -1;
      if (k < 0) continue;
      const n = ln[k];
      if (n >= CAP) continue;
      const boss = e.rank === 'boss', champ = e.rank === 'champion';
      const w = Math.round(S * (boss ? 1.3 : champ ? 0.9 : e.rank === 'elite' ? 0.6 : 0.48 * wk));
      const h = boss ? bh + 3 : champ ? bh + 1 : bh;
      const X = v.ox + e.x * S, Y = v.oy + e.y * S;
      const y0 = Math.round(Y - v.hitH(e) * 2 * S - S * 0.14 - h);
      const j = k * CAP + n;
      this.lx[j] = Math.round(X - w / 2); this.ly[j] = y0 + h + 2; this.lw[j] = w; this.lf[j] = clamp01(e.elementTopFill ?? 0);
      ln[k] = n + 1; any++;
    }
    if (any) {
      // backing: a dark slot the length of the bar, so a short line still reads as "part full"
      g.globalAlpha = 0.85; g.fillStyle = '#05080E';
      g.beginPath();
      if (crowd) { for (let k = 0; k < N_EL; k++) for (let n = 0; n < ln[k]; n++) { const j = k * CAP + n; g.rect(this.lx[j] - 1, this.ly[j] - 1, Math.max(1, Math.round(this.lw[j] * this.lf[j])) + 2, lh + 2); } }
      else for (let k = 0; k < N_EL; k++) for (let n = 0; n < ln[k]; n++) { const j = k * CAP + n; g.rect(this.lx[j] - 1, this.ly[j] - 1, this.lw[j] + 2, lh + 2); }
      g.fill();
      g.globalAlpha = 1;
      for (let k = 0; k < N_EL; k++) {
        if (!ln[k]) continue;
        g.fillStyle = ELEMENT_TINT[k].main;
        g.beginPath();
        for (let n = 0; n < ln[k]; n++) { const j = k * CAP + n; g.rect(this.lx[j], this.ly[j], Math.max(1, Math.round(this.lw[j] * this.lf[j])), lh); }
        g.fill();
      }
      // a full meter: a white tick blinking at the line's end
      const blink = 0.55 + 0.45 * Math.sin(v.now * 14);
      g.globalAlpha = blink; g.fillStyle = '#FFFFFF';
      g.beginPath();
      let full = 0;
      for (let k = 0; k < N_EL; k++) for (let n = 0; n < ln[k]; n++) {
        const j = k * CAP + n;
        if (this.lf[j] < 0.985) continue;
        g.rect(this.lx[j] + this.lw[j] - 2, this.ly[j] - 1, 2, lh + 2); full++;
      }
      if (full) g.fill();
      g.globalAlpha = 1;
    }
    this.drawMarks(g, bh);
  }

  private drawMarks(g: CanvasRenderingContext2D, bh: number): void {
    const v = this.v, S = v.S, es = v.fight.enemies;
    if (!this.chips.length) return;
    const t3 = this.top3;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (!e.alive) continue;
      const special = e.rank !== 'normal' || e.id === this.tapped;
      if (!special) continue;
      const mask = e.elements ?? 0, fill = e.elementFill;
      if (!mask || !fill) continue;
      // the three fullest, fullest first (a partial selection over eight numbers)
      t3[0] = t3[1] = t3[2] = -1;
      for (let k = 0; k < N_EL; k++) {
        if (!(mask & (1 << k))) continue;
        const f = fill[k];
        if (t3[0] < 0 || f > fill[t3[0]]) { t3[2] = t3[1]; t3[1] = t3[0]; t3[0] = k; }
        else if (t3[1] < 0 || f > fill[t3[1]]) { t3[2] = t3[1]; t3[1] = k; }
        else if (t3[2] < 0 || f > fill[t3[2]]) t3[2] = k;
      }
      const n = t3[2] >= 0 ? 3 : t3[1] >= 0 ? 2 : t3[0] >= 0 ? 1 : 0;
      if (!n) continue;
      const boss = e.rank === 'boss', champ = e.rank === 'champion';
      const h = boss ? bh + 3 : champ ? bh + 1 : bh;
      const X = v.ox + e.x * S, Y = v.oy + e.y * S;
      const y0 = Math.round(Y - v.hitH(e) * 2 * S - S * 0.14 - h);
      const c0 = this.chips[0], d = c0.w - 1;
      const cy = y0 - (boss || champ ? S * 0.17 : S * 0.05) - d / 2 - (e.maxShield > 0 && e.shield > 0 ? 4 : 0) - v.en.marksH(e);
      for (let m = 0; m < n; m++) {
        const k = t3[m];
        const cx = Math.round(X + (m - (n - 1) / 2) * d);
        blit(g, this.chips[k], cx, Math.round(cy));
        if (fill[k] >= 0.985) {
          // a full meter: its chip's rim lit
          g.globalAlpha = 0.5 + 0.5 * Math.sin(v.now * 12); g.strokeStyle = '#FFFFFF'; g.lineWidth = Math.max(1, S * 0.015);
          g.beginPath(); g.arc(cx, Math.round(cy), d / 2, 0, TAU); g.stroke(); g.globalAlpha = 1;
        }
      }
    }
  }

  /** A tower's element badge at its lower left (the level badge is at its lower right). */
  drawTowerBadge(g: CanvasRenderingContext2D, t: TowerView, gx: number, gy: number, grow: number): void {
    const k = elIndex(t.element ?? null);
    if (k < 0 || !this.badges.length) return;
    const S = this.v.S;
    blit(g, this.badges[k], Math.round(gx - S * 0.3 * grow), Math.round(gy + S * 0.3));
  }

  /* ------------------------------------------------------------------ states drawn with the enemy */

  /** Lean (skew factor) of a pulled enemy toward the anchor of its pull, 0 if not pulled. */
  lean(e: EnemyView): number {
    if (!(e.status & ST_PULLED) || e.pullX === undefined || e.pullY === undefined) return 0;
    const dx = e.pullX - e.x, dy = e.pullY - e.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.03) return 0;
    const k = 0.34 * Math.min(1, 0.4 + d / 0.8) * (0.85 + 0.15 * Math.sin(this.v.now * 21 + e.id));
    return -(dx / d) * k;
  }

  /** A frozen enemy: whitened (its silhouette over it) and in a faceted ice shell with crystals at its feet. */
  frozen(g: CanvasRenderingContext2D, e: EnemyView, X: number, Y: number, white: PF | null): void {
    const v = this.v, S = v.S;
    if (white) { g.globalAlpha = 0.55; blit(g, white, X, Y); g.globalAlpha = 1; }
    if (this.lvl === 0) return; // reduced: whitened only
    if (this.frozenN++ >= (this.elvl === 2 ? 90 : this.elvl === 1 ? 40 : 16)) return;
    const rich = this.elvl === 2;
    const H = v.hitH(e) * 2 * S;
    const R = Math.max(0.2, e.r * 1.15) * S * v.unitGrow(e);
    const s = e.id * 7.3;
    const p1 = 0.9 + 0.18 * hash(s + 1), p2 = 0.9 + 0.18 * hash(s + 2), p3 = 0.9 + 0.18 * hash(s + 3);
    const p4 = 0.9 + 0.18 * hash(s + 4), p5 = 0.9 + 0.18 * hash(s + 5), p6 = 0.9 + 0.18 * hash(s + 6);
    // the shell: a faceted block of ice
    g.beginPath();
    g.moveTo(X - R * 0.95 * p1, Y + R * 0.15);
    g.lineTo(X - R * 1.05 * p2, Y - H * 0.5);
    g.lineTo(X - R * 0.5 * p3, Y - H * 1.06);
    g.lineTo(X + R * 0.35 * p4, Y - H * 1.12);
    g.lineTo(X + R * 1.0 * p5, Y - H * 0.6);
    g.lineTo(X + R * 0.9 * p6, Y + R * 0.18);
    g.closePath();
    if (rich) { g.globalAlpha = 0.28; g.fillStyle = ICE_FILL; g.fill(); }
    g.globalAlpha = rich ? 0.95 : 0.8; g.strokeStyle = ICE; g.lineWidth = Math.max(1.2, S * (rich ? 0.022 : 0.016)); g.stroke();
    if (!rich) { g.globalAlpha = 1; return; }
    // facets
    g.globalAlpha = 0.6; g.lineWidth = Math.max(1, S * 0.012);
    g.beginPath();
    g.moveTo(X - R * 0.5 * p3, Y - H * 1.06); g.lineTo(X - R * 0.1, Y - H * 0.55); g.lineTo(X + R * 1.0 * p5, Y - H * 0.6);
    g.moveTo(X - R * 0.1, Y - H * 0.55); g.lineTo(X - R * 0.3, Y + R * 0.1);
    g.stroke();
    // crystals at the feet
    g.globalAlpha = 0.95; g.fillStyle = ICE;
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const x = X + (i - 1) * R * 0.8, w = S * 0.035, h = S * (0.09 + 0.05 * hash(s + i * 3));
      g.moveTo(x - w, Y + R * 0.2); g.lineTo(x + (i - 1) * w * 0.6, Y + R * 0.2 - h); g.lineTo(x + w, Y + R * 0.2);
    }
    g.fill();
    // a glint that wanders over the ice
    const gl = (v.now * 0.7 + hash(s)) % 1;
    if (gl < 0.25) {
      const gx = X - R * 0.6 + gl * 4 * R * 1.2, gy = Y - H * (0.9 - gl * 2);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - gl * 4;
      put(g, v.sp!.flare, gx, gy, S * 0.12);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
  }

  /** Streaks from pulled enemies toward the anchor of their pull (over the units). */
  drawPulled(g: CanvasRenderingContext2D): void {
    if (this.lvl === 0) return; // reduced: the lean alone
    const v = this.v, S = v.S, es = v.fight.enemies;
    const cap = this.lvl === 2 ? (v.crowd > 120 ? 40 : 90) : this.lvl === 1 ? 30 : 16;
    let col = -1;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round';
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      let n = 0;
      for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e.alive || !(e.status & ST_PULLED) || e.pullX === undefined || e.pullY === undefined) continue;
        if (n >= cap) break;
        const dx = e.pullX - e.x, dy = e.pullY - e.y, d = Math.hypot(dx, dy);
        if (d < 0.03) continue;
        n++;
        if (col < 0) { const m = e.elements ?? 0; col = m & (1 << EL_GRAVITY) ? EL_GRAVITY : m & (1 << EL_VOID) ? EL_VOID : EL_GRAVITY; }
        const ux = dx / d, uy = dy / d;
        const H = v.hitH(e) * S, R = Math.max(0.18, e.r) * S;
        const X = v.ox + e.x * S, Y = v.oy + e.y * S - H;
        // three streaks trailing behind it, running toward the anchor
        for (let k = -1; k <= 1; k++) {
          const ph = (v.now * 3 + hash(e.id + k * 5)) % 1;
          const ox = -uy * k * R * 0.6, oy = ux * k * R * 0.6;
          const back = R * (1.0 + 0.8 * (1 - ph)), len = S * 0.22 * (0.6 + 0.4 * ph);
          const x0 = X - ux * back + ox, y0 = Y - uy * back + oy;
          g.moveTo(x0, y0); g.lineTo(x0 + ux * len, y0 + uy * len);
        }
      }
      if (!n) break;
      const t = ELEMENT_TINT[col < 0 ? EL_GRAVITY : col];
      if (pass === 0) { g.globalAlpha = 0.6; g.strokeStyle = t.main; g.lineWidth = Math.max(2, S * 0.03); }
      else { g.globalAlpha = 0.8; g.strokeStyle = t.core; g.lineWidth = Math.max(1, S * 0.01); }
      g.stroke();
      if (this.elvl < 2) break;
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  /* ------------------------------------------------------------------ ground zones */

  /** The zones' ground: fill, rim and each element's motif (under the units). Steady zones of one element are drawn
   *  together (one path per layer: their fills, their rims, their motifs), so 36 zones cost about as many draw calls
   *  as 8; a zone fading in or out (its first 0.35 s, its last second) is drawn on its own with its own alpha. */
  drawZones(g: CanvasRenderingContext2D): void {
    const zs = this.v.fight.elementZones;
    if (!zs || !zs.length) return;
    const T = this.v.fight.time;
    // few zones: soft glows and second fills too; many (or a crowd): fill, rim and motif only (fill rate)
    this.zrich = this.lvl === 2 && zs.length <= 12 && this.v.crowd <= 150;
    this.flames = this.lvl === 2 ? 60 : this.lvl === 1 ? 30 : 16;
    const zn = this.zn, ZC = ElementLayer.ZC;
    zn.fill(0);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      const k = elIndex(z.element);
      if (k < 0) continue;
      const a = this.zoneAlpha(z, T);
      if (a <= 0) continue;
      if (a >= 0.999 && T - z.born >= 0.35 && zn[k] < ZC) this.zsel[k * ZC + zn[k]++] = i;
      else { this.zone1[0] = i; this.zoneSet(g, zs, k, this.zone1, 0, 1, a); }
    }
    for (let k = 0; k < N_EL; k++) if (zn[k]) this.zoneSet(g, zs, k, this.zsel, k * ZC, zn[k], 1);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.setLineDash(EMPTY);
  }

  private static readonly ZC = 64;
  private zsel = new Int32Array(N_EL * ElementLayer.ZC);
  private zn = new Int32Array(N_EL);
  private zone1 = new Int32Array(1);
  private zrich = true;
  private flames = 80;
  // the zone being drawn (set by at())
  private zX = 0; private zY = 0; private zR = 0; private zP = 0; private zI = 0;

  private at(zs: readonly ElementZoneView[], idx: Int32Array, i: number): ElementZoneView {
    const v = this.v, S = v.S, z = zs[idx[i]];
    const fin = clamp01((v.fight.time - z.born) / 0.35);
    this.zX = v.ox + z.x * S; this.zY = v.oy + z.y * S;
    this.zR = Math.max(2, z.r * S * (0.7 + 0.3 * easeOut(fin)));
    this.zP = clamp01(z.power); this.zI = z.id;
    return z;
  }

  /** Appends the zone's outline (its element's shape) to the current path. */
  private outline(g: CanvasRenderingContext2D, k: number): void {
    const X = this.zX, Y = this.zY, R = this.zR, id = this.zI, now = this.v.now;
    switch (k) {
      case EL_FIRE: this.ragged(g, X, Y, R, id, 26, 0.09, now * 7); return;
      case EL_FROST: this.facets(g, X, Y, R, id, 9); return;
      case EL_POISON: this.blob(g, X, Y, R, id, 14, 0.1, now * 0.8); return;
      case EL_CORROSION: this.ragged(g, X, Y, R, id, 18, 0.12, 0); return;
      case EL_VOID: this.blob(g, X, Y, R, id, 16, 0.05, now * 0.3); return;
      default: g.moveTo(X + R, Y); g.arc(X, Y, R, 0, TAU);
    }
  }

  /** A new path of the outlines of zones idx[off .. off+n). */
  private outlines(g: CanvasRenderingContext2D, zs: readonly ElementZoneView[], k: number, idx: Int32Array, off: number, n: number): void {
    g.beginPath();
    for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); this.outline(g, k); }
  }

  private zoneSet(g: CanvasRenderingContext2D, zs: readonly ElementZoneView[], k: number, idx: Int32Array, off: number, n: number, a: number): void {
    const v = this.v, S = v.S, now = v.now, t = ELEMENT_TINT[k], sp = v.sp!, lvl = this.lvl, rich = this.zrich;
    const rimW = Math.max(1.5, S * 0.036);
    if (lvl === 0) {
      // reduced: flat discs, one fill and one rim for all zones of an element (colour and rim only: no motif)
      g.beginPath();
      for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); g.moveTo(this.zX + this.zR, this.zY); g.arc(this.zX, this.zY, this.zR, 0, TAU); }
      g.globalAlpha = 0.5 * a; g.fillStyle = k === EL_FROST ? ICE_FILL : MID[k]; g.fill();
      g.globalAlpha = 0.9 * a; g.strokeStyle = k === EL_FROST ? ICE : t.main; g.lineWidth = rimW; g.stroke();
      return;
    }
    // additive light only when few zones: over many, normal blending (it costs far less, and looks nearly the same)
    const add: GlobalCompositeOperation = rich ? 'lighter' : 'source-over';
    g.globalCompositeOperation = 'source-over';
    switch (k) {
      case EL_FIRE: {
        // ground fire: a scorched patch glowing from below, tongues of flame standing up, a ragged flickering edge
        if (rich) for (let j = 0; j < n; j++) {
          this.at(zs, idx, off + j);
          g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.85 * a; put(g, sp.scorch, this.zX, this.zY, this.zR * 1.15);
          g.globalCompositeOperation = add; g.globalAlpha = (0.5 + 0.12 * Math.sin(now * 9 + this.zI)) * a * (0.65 + 0.35 * this.zP); gput(g, v, sp.halo[t.g], this.zX, this.zY, this.zR * 1.05);
        }
        g.globalCompositeOperation = add;
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = (rich ? 0.25 : 0.42) * a; g.fillStyle = t.deep; g.fill();
        g.globalAlpha = 0.9 * a; g.strokeStyle = t.main; g.lineWidth = rimW; g.stroke();
        if (rich) { g.globalAlpha = 0.6 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1, rimW * 0.4); g.stroke(); }
        const fl = sp.flame;
        for (let j = 0; j < n; j++) {
          const z = this.at(zs, idx, off + j);
          const X = this.zX, Y = this.zY, R = this.zR, id = this.zI, pw = this.zP;
          const m = rich ? Math.min(14, Math.max(3, Math.round((z.r * 5 + 2) * (0.65 + 0.35 * pw)))) : lvl > 0 ? 3 : 2;
          for (let i = 0; i < m && this.flames > 0; i++, this.flames--) {
            const ang = hash(id + i * 1.7) * TAU, d = Math.sqrt(hash(id + i * 2.9)) * R * 0.8;
            const fx = X + Math.cos(ang) * d, fy = Y + Math.sin(ang) * d * 0.9;
            const f = 0.6 + 0.4 * Math.sin(now * (9 + (i % 5)) + i * 2.3 + id);
            const h = S * (0.38 + 0.14 * pw) * f * (0.8 + 0.4 * hash(id + i)), w = h * 0.6;
            g.globalAlpha = 0.95 * a;
            g.drawImage(fl.c, 0, 0, fl.d, fl.d, fx - w / 2, fy - h * 0.9, w, h);
          }
          if (lvl === 2 && v.rnd() < 0.3 * z.r) {
            const an = v.rnd() * TAU, d = Math.sqrt(v.rnd()) * z.r * 0.8;
            v.parts.emit(P_EMBER, t.g, z.x + Math.cos(an) * d, z.y + Math.sin(an) * d, 0.05, 0, 0, 0.5 + v.rnd() * 0.5, 0.8, 0.8);
          }
        }
        break;
      }
      case EL_FROST: {
        // frozen ground: a faceted sheet of ice, white crystal arms in it, glints: ice by its shape, not its blue
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = 0.32 * a; g.fillStyle = ICE_FILL; g.fill();
        g.globalAlpha = 0.95 * a; g.strokeStyle = ICE; g.lineWidth = rimW; g.stroke();
        if (rich) {
          g.beginPath();
          for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); this.facets(g, this.zX, this.zY, this.zR * 0.9, this.zI + 5, 9); }
          g.globalAlpha = 0.55 * a; g.strokeStyle = t.main; g.lineWidth = Math.max(1, rimW * 0.5); g.stroke();
        }
        g.beginPath();
        const arms = lvl === 0 ? 3 : 6;
        for (let j = 0; j < n; j++) {
          this.at(zs, idx, off + j);
          const X = this.zX, Y = this.zY, R = this.zR, rot = hash(this.zI) * TAU;
          for (let i = 0; i < arms; i++) {
            const an = rot + (i / arms) * TAU, c = Math.cos(an), s = Math.sin(an), L = R * 0.72;
            g.moveTo(X, Y); g.lineTo(X + c * L, Y + s * L);
            if (lvl > 0 && (rich || n < 6)) for (let q = 1; q <= 2; q++) {
              const mm = L * (0.35 + 0.3 * q), tk = (R * 0.16) / q, px = X + c * mm, py = Y + s * mm;
              g.moveTo(px, py); g.lineTo(px + Math.cos(an + 0.7) * tk, py + Math.sin(an + 0.7) * tk);
              g.moveTo(px, py); g.lineTo(px + Math.cos(an - 0.7) * tk, py + Math.sin(an - 0.7) * tk);
            }
          }
        }
        g.globalAlpha = 0.75 * a; g.strokeStyle = ICE; g.lineWidth = Math.max(1, S * 0.016); g.stroke();
        if (rich) {
          g.globalCompositeOperation = add;
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            for (let i = 0; i < 3; i++) {
              const ph = (now * 0.5 + hash(this.zI + i * 4.1)) % 1;
              if (ph > 0.3) continue;
              const an = hash(this.zI + i * 9.7) * TAU, d = hash(this.zI + i * 3.3) * this.zR * 0.8;
              g.globalAlpha = a * Math.sin((ph / 0.3) * Math.PI);
              put(g, sp.flare, this.zX + Math.cos(an) * d, this.zY + Math.sin(an) * d, S * 0.13);
            }
          }
        }
        break;
      }
      case EL_POISON: {
        // a toxic pool: a liquid blob that slowly breathes, a bright meniscus, bubbles rising and bursting
        this.outlines(g, zs, k, idx, off, n);
        if (rich) { g.globalAlpha = 0.6 * a; g.fillStyle = DARK[k]; g.fill(); } else { g.globalAlpha = 0.55 * a; g.fillStyle = MID[k]; g.fill(); }
        g.globalCompositeOperation = add;
        if (rich) { g.globalAlpha = 0.32 * a; g.fillStyle = t.deep; g.fill(); }
        g.globalAlpha = 0.9 * a; g.strokeStyle = t.main; g.lineWidth = rimW; g.stroke();
        if (lvl > 0) {
          if (rich) {
            g.beginPath();
            for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); this.blob(g, this.zX, this.zY, this.zR * 0.8, this.zI + 3, 12, 0.12, -now * 0.6); }
            g.globalAlpha = 0.35 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1, S * 0.012); g.stroke();
          }
          // bubbles: growing ones (one fill), bursting ones (one stroke, when few zones)
          for (let pass = 0; pass < (rich ? 2 : 1); pass++) {
            g.beginPath();
            for (let j = 0; j < n; j++) {
              const z = this.at(zs, idx, off + j);
              const m = lvl === 2 ? Math.min(9, 3 + Math.round(z.r * 3)) : 3;
              for (let i = 0; i < m; i++) {
                const id = this.zI, per = 0.9 + hash(id + i) * 0.8, ph = ((now + hash(id + i * 5.3) * per) % per) / per;
                const an = hash(id + i * 7.1) * TAU, d = Math.sqrt(hash(id + i * 2.2)) * this.zR * 0.75;
                const bx = this.zX + Math.cos(an) * d, by = this.zY + Math.sin(an) * d;
                if (pass === 0 && ph < 0.82) { const r = S * (0.015 + 0.05 * (ph / 0.82)); g.moveTo(bx + r, by); g.arc(bx, by, r, 0, TAU); }
                else if (pass === 1 && ph >= 0.82) { const r = S * (0.065 + 0.06 * ((ph - 0.82) / 0.18)); g.moveTo(bx + r, by); g.arc(bx, by, r, 0, TAU); }
              }
            }
            if (pass === 0) { g.globalAlpha = 0.85 * a; g.fillStyle = t.main; g.fill(); }
            else { g.globalAlpha = 0.6 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1, S * 0.012); g.stroke(); }
          }
        }
        break;
      }
      case EL_CORROSION: {
        // acid: an etched, bitten patch: dark pitted ground, broken etch rings eating outward, drips at the edge
        this.outlines(g, zs, k, idx, off, n);
        if (rich) { g.globalAlpha = 0.65 * a; g.fillStyle = DARK[k]; g.fill(); } else { g.globalAlpha = 0.55 * a; g.fillStyle = MID[k]; g.fill(); }
        g.globalCompositeOperation = add;
        if (rich) { g.globalAlpha = 0.22 * a; g.fillStyle = t.main; g.fill(); }
        if (rich) { this.dash[0] = S * 0.1; this.dash[1] = S * 0.05; g.setLineDash(this.dash); g.lineDashOffset = 0; }
        g.globalAlpha = 0.9 * a; g.strokeStyle = t.main; g.lineWidth = rimW; g.stroke();
        g.setLineDash(EMPTY);
        const rings = rich ? 2 : lvl === 2 ? 1 : 0;
        g.strokeStyle = t.main; g.lineWidth = Math.max(1, S * 0.018);
        for (let i = 0; i < rings; i++) {
          const q = (now * 0.35 + i / rings) % 1;
          g.beginPath();
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            const rr = this.zR * (0.2 + 0.7 * q);
            for (let s = 0; s < 4; s++) { const a0 = (s * TAU) / 4 + hash(this.zI + s) + i; g.moveTo(this.zX + Math.cos(a0) * rr, this.zY + Math.sin(a0) * rr); g.arc(this.zX, this.zY, rr, a0, a0 + 0.9); }
          }
          g.globalAlpha = 0.6 * a * (1 - q); g.stroke();
        }
        g.globalCompositeOperation = 'source-over';
        if (lvl > 0) {
          // pits: dark holes (one fill) with a bright lip (one stroke)
          const m = lvl === 2 ? 6 : 3;
          for (let pass = 0; pass < (rich ? 2 : 1); pass++) {
            g.beginPath();
            for (let j = 0; j < n; j++) {
              this.at(zs, idx, off + j);
              for (let i = 0; i < m; i++) {
                const id = this.zI, an = hash(id + i * 3.7) * TAU, d = Math.sqrt(hash(id + i * 1.9)) * this.zR * 0.7, pr = S * (0.025 + 0.03 * hash(id + i));
                const px = this.zX + Math.cos(an) * d, py = this.zY + Math.sin(an) * d;
                if (pass === 0) { g.moveTo(px + pr, py); g.arc(px, py, pr, 0, TAU); }
                else { g.moveTo(px + Math.cos(Math.PI * 1.1) * pr, py - pr * 0.2 + Math.sin(Math.PI * 1.1) * pr); g.arc(px, py - pr * 0.2, pr, Math.PI * 1.1, Math.PI * 1.9); }
              }
            }
            if (pass === 0) { g.globalAlpha = 0.85 * a; g.fillStyle = '#0C1000'; g.fill(); }
            else { g.globalAlpha = 0.85 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1, S * 0.01); g.stroke(); }
          }
          // drips hanging from the rim and falling
          g.beginPath();
          const dn = rich ? 4 : 2;
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            for (let i = 0; i < dn; i++) {
              const ph = (now * 0.8 + hash(this.zI + i * 6.1)) % 1;
              if (ph > 0.8) continue;
              const an = Math.PI * (0.15 + 0.7 * hash(this.zI + i * 2.7));
              this.drop(g, this.zX + Math.cos(an) * this.zR * 0.98, this.zY + Math.sin(an) * this.zR * 0.98 + ph * S * 0.18, S * 0.035);
            }
          }
          g.globalAlpha = 0.85 * a; g.fillStyle = t.main; g.fill();
        }
        break;
      }
      case EL_ELECTRICITY: {
        // an electrical field: a dark charged floor, a rim of posts with a running dashed current and a hexagon of
        // current inside (the periodic lightning is drawn over the units, drawZonesAir)
        if (rich) {
          g.globalCompositeOperation = add;
          for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); g.globalAlpha = 0.2 * a; gput(g, v, sp.halo[t.g], this.zX, this.zY, this.zR); }
          g.globalCompositeOperation = 'source-over';
        }
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = 0.4 * a; g.fillStyle = rich ? DARK[k] : MID[k]; g.fill();
        g.globalCompositeOperation = add;
        this.dash[0] = S * 0.22; this.dash[1] = S * 0.1; g.setLineDash(this.dash); g.lineDashOffset = -now * S * 2.2;
        g.globalAlpha = 0.9 * a; g.strokeStyle = t.main; g.lineWidth = rimW; g.stroke();
        g.setLineDash(EMPTY);
        if (rich) {
          g.beginPath();
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            for (let i = 0; i <= 6; i++) { const an = (i / 6) * TAU + now * 0.2; const px = this.zX + Math.cos(an) * this.zR * 0.55, py = this.zY + Math.sin(an) * this.zR * 0.55; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
          }
          g.globalAlpha = 0.4 * a; g.lineWidth = Math.max(1, S * 0.012); g.strokeStyle = t.core; g.stroke();
        }
        g.beginPath();
        for (let j = 0; j < n; j++) {
          this.at(zs, idx, off + j);
          for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU + now * 0.4, px = this.zX + Math.cos(an) * this.zR, py = this.zY + Math.sin(an) * this.zR; g.moveTo(px + S * 0.03, py); g.arc(px, py, S * 0.03, 0, TAU); }
        }
        g.globalAlpha = a; g.fillStyle = t.core; g.fill();
        break;
      }
      case EL_GRAVITY: {
        // a gravity well: a dark centre, rings closing in, particles spiralling INWARD, chevrons on the rim pointing in
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = 0.5 * a; g.fillStyle = rich ? DARK[k] : MID[k]; g.fill();
        g.globalCompositeOperation = add;
        if (rich) for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); g.globalAlpha = 0.25 * a * (0.65 + 0.35 * this.zP); gput(g, v, sp.halo[t.g], this.zX, this.zY, this.zR); }
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = 0.9 * a; g.strokeStyle = t.main; g.lineWidth = rimW; g.stroke();
        const rings = rich ? 3 : 1;
        g.lineWidth = Math.max(1, S * 0.02);
        for (let i = 0; i < rings; i++) {
          const q = (now * 0.7 + i / rings) % 1;
          g.beginPath();
          for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); const rr = this.zR * (1 - easeOut(q) * 0.9); g.moveTo(this.zX + rr, this.zY); g.arc(this.zX, this.zY, rr, 0, TAU); }
          g.globalAlpha = 0.65 * a * Math.sin(q * Math.PI); g.stroke();
        }
        if (rich) g.beginPath();
        if (rich) for (let j = 0; j < n; j++) {
          this.at(zs, idx, off + j);
          const cr = Math.min(S * 0.1, this.zR * 0.2);
          for (let i = 0; i < 4; i++) {
            const an = (i / 4) * TAU + now * 0.25 + hash(this.zI), c = Math.cos(an), s = Math.sin(an);
            const px = this.zX + c * this.zR * 0.88, py = this.zY + s * this.zR * 0.88;
            g.moveTo(px + c * cr - s * cr, py + s * cr + c * cr); g.lineTo(px, py); g.lineTo(px + c * cr + s * cr, py + s * cr - c * cr);
          }
        }
        if (rich) { g.globalAlpha = 0.9 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1.2, S * 0.02); g.stroke(); }
        this.inward(g, zs, k, idx, off, n, a, false, add);
        // the dark heart
        g.globalCompositeOperation = 'source-over';
        g.beginPath();
        for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); const r = Math.min(this.zR * 0.22, S * 0.28); g.moveTo(this.zX + r, this.zY); g.arc(this.zX, this.zY, r, 0, TAU); }
        g.globalAlpha = 0.85 * a; g.fillStyle = '#05020E'; g.fill();
        if (rich) { g.globalCompositeOperation = add; g.globalAlpha = 0.9 * a; g.strokeStyle = t.main; g.lineWidth = Math.max(1, S * 0.015); g.stroke(); }
        break;
      }
      case EL_RADIATION: {
        // radiation: a contaminated patch with a dotted edge, pulses running out from its centre, a slow trefoil
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = 0.45 * a; g.fillStyle = rich ? DARK[k] : MID[k]; g.fill();
        g.globalCompositeOperation = add;
        if (rich) for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); g.globalAlpha = 0.22 * a; gput(g, v, sp.halo[t.g], this.zX, this.zY, this.zR * 1.05); }
        // the dotted edge: small squares around the rim, creeping round (one fill; a dash would cost far more)
        g.beginPath();
        {
          const ds = Math.max(1.5, rimW * 0.75);
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            const m = Math.max(12, Math.round((TAU * this.zR) / (S * 0.13)));
            const rot = (now * 0.15) % (TAU / m);
            for (let i = 0; i < m; i++) { const an = rot + (i / m) * TAU; g.rect(this.zX + Math.cos(an) * this.zR - ds, this.zY + Math.sin(an) * this.zR - ds, ds * 2, ds * 2); }
          }
        }
        g.globalAlpha = 0.95 * a; g.fillStyle = t.main; g.fill();
        if (rich) { this.outlines(g, zs, k, idx, off, n); g.globalAlpha = 0.45 * a; g.strokeStyle = t.main; g.lineWidth = Math.max(1, S * 0.012); g.stroke(); }
        const pulses = rich ? 2 : lvl === 2 ? 1 : 0;
        g.lineWidth = Math.max(1.5, S * 0.03);
        for (let i = 0; i < pulses; i++) {
          const q = (now / 1.3 + i / pulses) % 1;
          g.beginPath();
          for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); const rr = this.zR * (0.12 + 0.86 * easeOut(q)); g.moveTo(this.zX + rr, this.zY); g.arc(this.zX, this.zY, rr, 0, TAU); }
          g.globalAlpha = 0.6 * a * (1 - q); g.stroke();
        }
        // the trefoil
        g.beginPath();
        for (let j = 0; j < n; j++) {
          this.at(zs, idx, off + j);
          const X = this.zX, Y = this.zY, rot = now * 0.5 + hash(this.zI) * TAU, ri = Math.min(this.zR * 0.12, S * 0.12), ro = Math.min(this.zR * 0.42, S * 0.5);
          for (let i = 0; i < 3; i++) { const a0 = rot + (i / 3) * TAU; g.moveTo(X + Math.cos(a0) * ri, Y + Math.sin(a0) * ri); g.arc(X, Y, ro, a0, a0 + 1.05); g.arc(X, Y, ri, a0 + 1.05, a0, true); }
          g.moveTo(X + ri * 0.6, Y); g.arc(X, Y, ri * 0.6, 0, TAU);
        }
        g.globalAlpha = 0.45 * a; g.fillStyle = t.main; g.fill();
        if (rich) {
          g.beginPath();
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            for (let i = 0; i < 8; i++) {
              if (Math.sin(now * (5 + i) + i * 3 + this.zI) < 0.4) continue;
              const an = hash(this.zI + i * 2.3) * TAU, d = Math.sqrt(hash(this.zI + i * 4.9)) * this.zR * 0.9;
              const s = Math.max(1, S * 0.016);
              g.rect(this.zX + Math.cos(an) * d - s, this.zY + Math.sin(an) * d - s, s * 2, s * 2);
            }
          }
          g.globalAlpha = 0.9 * a; g.fillStyle = t.core; g.fill();
        }
        break;
      }
      case EL_VOID: {
        // a void rift: a hole of darkness with an indigo edge, a torn lens of nothing across it, motes decaying away
        this.outlines(g, zs, k, idx, off, n);
        g.globalAlpha = 0.72 * a; g.fillStyle = DARK[k]; g.fill();
        g.globalCompositeOperation = add;
        g.globalAlpha = 0.95 * a; g.strokeStyle = t.main; g.lineWidth = rimW; g.stroke();
        if (rich) for (let j = 0; j < n; j++) { this.at(zs, idx, off + j); g.globalAlpha = 0.25 * a; gput(g, v, sp.halo[t.g], this.zX, this.zY, this.zR * 1.15); }
        // the lens: an almond of black (one fill), its rim lit (two strokes)
        g.globalCompositeOperation = 'source-over';
        g.beginPath();
        for (let j = 0; j < n; j++) {
          this.at(zs, idx, off + j);
          const X = this.zX, Y = this.zY, R = this.zR;
          const rot = hash(this.zI) * Math.PI + Math.sin(now * 0.4 + this.zI) * 0.25;
          const c = Math.cos(rot), s = Math.sin(rot), L = R * 0.62, Wd = R * (0.14 + 0.06 * Math.sin(now * 2.2 + this.zI)) * (0.65 + 0.35 * this.zP);
          g.moveTo(X - c * L, Y - s * L);
          g.quadraticCurveTo(X - s * Wd * 2, Y + c * Wd * 2, X + c * L, Y + s * L);
          g.quadraticCurveTo(X + s * Wd * 2, Y - c * Wd * 2, X - c * L, Y - s * L);
          g.closePath();
        }
        g.globalAlpha = a; g.fillStyle = '#000000'; g.fill();
        g.globalCompositeOperation = add;
        g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.025); g.stroke();
        if (rich) { g.globalAlpha = 0.8 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1, S * 0.01); g.stroke(); }
        if (lvl > 0) {
          const m = rich ? 8 : 4;
          g.beginPath();
          for (let j = 0; j < n; j++) {
            this.at(zs, idx, off + j);
            for (let i = 0; i < m; i++) {
              const q = (now * 0.35 + hash(this.zI + i * 3.9)) % 1;
              const an = hash(this.zI + i * 1.3) * TAU, d = this.zR * (0.2 + 0.75 * q);
              const px = this.zX + Math.cos(an) * d, py = this.zY + Math.sin(an) * d - q * S * 0.2, sz = Math.max(1, S * 0.03 * (1 - q));
              g.moveTo(px + sz, py); g.arc(px, py, sz, 0, TAU);
            }
          }
          g.globalAlpha = 0.9 * a; g.fillStyle = t.main; g.fill();
        }
        break;
      }
    }
    // any other element's zone that pulls (a well of its own colour): particles spiralling in
    if (k !== EL_GRAVITY) this.inward(g, zs, k, idx, off, n, a, true, add);
    g.globalCompositeOperation = 'source-over';
  }

  /** Particles spiralling into the centres of pulling zones (no state: positions are a function of time); with
   *  `onlyPulling`, only the zones whose `pulls` is set. One stroke (two at full detail) for all of them. */
  private inward(g: CanvasRenderingContext2D, zs: readonly ElementZoneView[], k: number, idx: Int32Array, off: number, n: number, a: number, onlyPulling: boolean, add: GlobalCompositeOperation): void {
    const v = this.v, S = v.S, now = v.now, t = ELEMENT_TINT[k];
    g.beginPath();
    let any = 0;
    for (let j = 0; j < n; j++) {
      const z = this.at(zs, idx, off + j);
      if (onlyPulling && !z.pulls) continue;
      any++;
      const X = this.zX, Y = this.zY, R = this.zR, id = this.zI;
      const m = this.zrich ? Math.min(22, 10 + Math.round(z.r * 4)) : this.lvl === 2 ? 10 : 6;
      for (let i = 0; i < m; i++) {
        const q = (now * 0.55 + hash(id + i * 2.71)) % 1;
        const a0 = hash(id + i * 5.3) * TAU + q * 1.8;
        const rr = R * (1 - q) * 0.98 + S * 0.03;
        const a1 = a0 - 0.22, r1 = Math.min(R, rr + S * 0.16 * (1 - q * 0.5));
        g.moveTo(X + Math.cos(a1) * r1, Y + Math.sin(a1) * r1); g.lineTo(X + Math.cos(a0) * rr, Y + Math.sin(a0) * rr);
      }
    }
    if (!any) return;
    g.globalCompositeOperation = add;
    g.globalAlpha = 0.95 * a; g.strokeStyle = t.core; g.lineWidth = Math.max(1.2, S * 0.018); g.stroke();
    if (this.zrich) { g.globalAlpha = 0.35 * a; g.strokeStyle = t.main; g.lineWidth = Math.max(2, S * 0.045); g.stroke(); }
  }

  /** The zones' air: an electrical field's periodic lightning, flames licking up (over the units). */
  drawZonesAir(g: CanvasRenderingContext2D): void {
    const zs = this.v.fight.elementZones;
    if (!zs || !zs.length || this.lvl === 0) return;
    const v = this.v, S = v.S, T = v.fight.time, now = v.now;
    g.globalCompositeOperation = 'lighter';
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < zs.length; i++) {
      const z = zs[i];
      const k = elIndex(z.element);
      if (k !== EL_ELECTRICITY) continue;
      const a = this.zoneAlpha(z, T);
      if (a <= 0) continue;
      const X = v.ox + z.x * S, Y = v.oy + z.y * S, R = z.r * S;
      const P = 0.85 - 0.3 * z.power, h0 = hash(z.id * 3.1) * P;
      const cyc = Math.floor((now + h0) / P), ph = (now + h0) - cyc * P;
      const t = ELEMENT_TINT[k];
      if (ph < 0.16) {
        // the field's periodic lightning: a bolt across it, rim to rim
        const sd = z.id * 31 + cyc * 977;
        const a0 = hash(sd) * TAU, a1 = a0 + Math.PI * (0.65 + 0.7 * hash(sd + 1));
        const f = (1 - ph / 0.16) * a;
        const n = v.fx.jag(X + Math.cos(a0) * R * 0.95, Y + Math.sin(a0) * R * 0.95, X + Math.cos(a1) * R * 0.95, Y + Math.sin(a1) * R * 0.95, sd + Math.floor(ph / 0.05) * 7, S * 0.12, S * 0.14);
        if (this.lvl > 0) v.fx.strokePts(g, n, t.deep, S * 0.09, 0.35 * f);
        v.fx.strokePts(g, n, t.main, Math.max(1.5, S * 0.035), 0.95 * f);
        v.fx.strokePts(g, n, t.core, Math.max(1, S * 0.013), f);
        g.globalAlpha = 0.5 * f; gput(g, v, v.sp!.glow[t.g], X, Y, R * 0.6);
      } else if (this.lvl === 2) {
        // between strikes: small crackles at the rim's posts
        const st = Math.floor(now / 0.06);
        const m = (st + z.id) % 6;
        const ang = (m / 6) * TAU + now * 0.4;
        const px = X + Math.cos(ang) * R, py = Y + Math.sin(ang) * R;
        const n = v.fx.jag(px, py, px - Math.cos(ang + 0.5) * R * 0.3, py - Math.sin(ang + 0.5) * R * 0.3, st * 13 + z.id, S * 0.05, S * 0.07);
        v.fx.strokePts(g, n, t.main, Math.max(1, S * 0.016), 0.7 * a);
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  /** 0..1: fade in at birth (0.35 s), down to 0.35 and blinking through the last second before `until`. */
  private zoneAlpha(z: ElementZoneView, T: number): number {
    const left = z.until - T;
    if (left <= 0) return 0;
    const fin = clamp01((T - z.born) / 0.35);
    if (left >= 1) return fin;
    return fin * (0.35 + 0.4 * left + 0.25 * (0.5 + 0.5 * Math.cos(left * TAU * 3)));
  }

  /** Path (appended): a smooth wobbling blob (a liquid edge): midpoints joined by curves through the points. */
  private blob(g: CanvasRenderingContext2D, X: number, Y: number, R: number, id: number, n: number, amp: number, ph: number): void {
    this.bpt(X, Y, R, id, n, amp, ph, n - 1);
    let px = this.bx, py = this.by;
    this.bpt(X, Y, R, id, n, amp, ph, 0);
    g.moveTo((px + this.bx) / 2, (py + this.by) / 2);
    for (let i = 0; i < n; i++) {
      this.bpt(X, Y, R, id, n, amp, ph, i);
      px = this.bx; py = this.by;
      this.bpt(X, Y, R, id, n, amp, ph, (i + 1) % n);
      g.quadraticCurveTo(px, py, (px + this.bx) / 2, (py + this.by) / 2);
    }
    g.closePath();
  }
  private bx = 0; private by = 0;
  private bpt(X: number, Y: number, R: number, id: number, n: number, amp: number, ph: number, i: number): void {
    const an = (i / n) * TAU;
    const w = 0.5 + 0.5 * Math.sin(an * 3 + hash(id) * 6 + ph) * (0.6 + 0.4 * Math.cos(an * 2 + id));
    const rr = R * (1 - amp + amp * w);
    this.bx = X + Math.cos(an) * rr; this.by = Y + Math.sin(an) * rr;
  }

  /** Path: a ragged, bitten edge (fire's, acid's). */
  private ragged(g: CanvasRenderingContext2D, X: number, Y: number, R: number, id: number, n: number, amp: number, ph: number): void {
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU;
      const rr = R * (1 - amp * ((i & 1) ? 1 : 0.2) * (0.5 + 0.5 * hash(id + i * 1.7 + Math.floor(ph))));
      const x = X + Math.cos(an) * rr, y = Y + Math.sin(an) * rr;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  /** Path: a faceted, straight-edged outline (ice). */
  private facets(g: CanvasRenderingContext2D, X: number, Y: number, R: number, id: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + hash(id) * 0.6 + (hash(id + i * 3.1) - 0.5) * 0.3;
      const rr = R * (0.9 + 0.1 * hash(id + i * 1.3));
      const x = X + Math.cos(an) * rr, y = Y + Math.sin(an) * rr;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  }

  /** Path: a falling drop (a teardrop, point up). */
  private drop(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    g.moveTo(x, y - r * 2.2);
    g.quadraticCurveTo(x + r * 1.1, y - r * 0.4, x + r, y);
    g.arc(x, y, r, 0, Math.PI);
    g.quadraticCurveTo(x - r * 1.1, y - r * 0.4, x, y - r * 2.2);
    g.closePath();
  }

  /* ------------------------------------------------------------------ event effects */

  /** layer 0: on the ground, under the units (blasts, implosions, pulls, zone births); 1: over them (spreads,
   *  jumps, freezes, flares). */
  drawFx(g: CanvasRenderingContext2D, layer: 0 | 1): void {
    const a = this.act;
    if (!a.length) return;
    const cap = this.elvl === 2 ? 150 : this.elvl === 1 ? 70 : 40;
    const start = Math.max(0, a.length - cap);
    if (layer === 0) this.drawn = 0;
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = start; i < a.length; i++) {
      const it = a[i];
      const ground = it.type === E_EXPL || it.type === E_PULL || it.type === E_ZONE;
      if (ground !== (layer === 0)) continue;
      const age = this.v.now - it.t0;
      if (age < 0 || age >= it.life) continue;
      this.drawn++;
      const q = age / it.life;
      switch (it.type) {
        case E_EXPL: this.explosion(g, it, q, age); break;
        case E_SPREAD: this.spread(g, it, q); break;
        case E_CHAIN: this.jump(g, it, q); break;
        case E_PULL: this.pull(g, it, q); break;
        case E_FREEZE: this.freeze(g, it, q); break;
        case E_ZONE: this.birth(g, it, q); break;
        case E_TRIG: this.flare(g, it, q); break;
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  private explosion(g: CanvasRenderingContext2D, it: EFx, q: number, age: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[it.k], sp = v.sp!, lvl = this.elvl, rich = lvl === 2;
    const X = v.ox + it.x * S, Y = v.oy + it.y * S, R = it.r * S;
    const f = 1 - q;
    switch (this.lvl === 0 ? -1 : it.k) {
      case EL_FROST: {
        // a shatter: ice shards flung out, a white ring
        g.globalCompositeOperation = 'lighter';
        if (age < 0.12) { g.globalAlpha = 1 - age / 0.12; gput(g, v, sp.glow[t.g], X, Y - S * 0.1, R * 0.7); }
        g.globalAlpha = 0.9 * f; g.strokeStyle = ICE; g.lineWidth = Math.max(1.5, S * 0.05 * f);
        const rr = R * (0.25 + 0.8 * easeOut(q));
        g.beginPath(); g.arc(X, Y, rr, 0, TAU); g.stroke();
        g.globalCompositeOperation = 'source-over';
        const n = lvl === 2 ? 12 : 6;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const an = (i / n) * TAU + hash(it.seed + i) * 0.5, c = Math.cos(an), s = Math.sin(an);
          const d = R * (0.15 + 0.9 * easeOut(q)) * (0.6 + 0.4 * hash(it.seed + i * 3)), z = Math.sin(q * Math.PI) * S * 0.3 * hash(it.seed + i * 7);
          const px = X + c * d, py = Y + s * d * 0.85 - z, L = S * 0.14 * (1 - q * 0.4), W = S * 0.04;
          g.moveTo(px + c * L, py + s * L); g.lineTo(px - s * W, py + c * W); g.lineTo(px - c * L * 0.4, py - s * L * 0.4); g.lineTo(px + s * W, py - c * W); g.closePath();
        }
        g.globalAlpha = f; g.fillStyle = ICE; g.fill();
        g.strokeStyle = t.main; g.lineWidth = Math.max(1, S * 0.01); g.stroke();
        return;
      }
      case EL_POISON: {
        // a toxic rupture: a green burst, droplets thrown in arcs, a ring
        g.globalCompositeOperation = 'lighter';
        if (rich) { g.globalAlpha = 0.7 * f; gput(g, v, sp.halo[t.g], X, Y, R * (0.6 + 0.5 * q)); }
        g.globalAlpha = 0.85 * f; g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.045 * f);
        g.beginPath(); g.arc(X, Y, R * (0.3 + 0.75 * easeOut(q)), 0, TAU); g.stroke();
        const n = lvl === 2 ? 12 : 6;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const an = hash(it.seed + i) * TAU, d = R * easeOut(q) * (0.4 + 0.6 * hash(it.seed + i * 3)), z = Math.sin(q * Math.PI) * S * 0.45 * (0.4 + 0.6 * hash(it.seed + i * 5));
          const px = X + Math.cos(an) * d, py = Y + Math.sin(an) * d * 0.85 - z, r = S * 0.05 * (1 - q * 0.5);
          g.moveTo(px + r, py); g.arc(px, py, r, 0, TAU);
        }
        g.globalAlpha = f; g.fillStyle = t.main; g.fill();
        g.globalCompositeOperation = 'source-over';
        return;
      }
      case EL_CORROSION: {
        // an acid rupture: a bitten ring of acid, drips spat out and falling
        g.globalCompositeOperation = 'lighter';
        if (rich) { g.globalAlpha = 0.45 * f; gput(g, v, sp.halo[t.g], X, Y, R * 0.8); }
        g.globalAlpha = 0.9 * f; g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.04 * f);
        g.beginPath(); this.ragged(g, X, Y, R * (0.3 + 0.75 * easeOut(q)), it.seed, 16, 0.25, 0); g.stroke();
        g.globalCompositeOperation = 'source-over';
        const n = lvl === 2 ? 9 : 5;
        g.fillStyle = t.main; g.globalAlpha = f;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const an = hash(it.seed + i * 1.1) * TAU, d = R * (0.2 + 0.7 * easeOut(q)) * (0.5 + 0.5 * hash(it.seed + i * 3)), z = S * 0.45 * (1 - q) * q * 4 * (0.4 + 0.6 * hash(it.seed + i));
          this.drop(g, X + Math.cos(an) * d, Y + Math.sin(an) * d * 0.85 - z, S * 0.04);
        }
        g.fill();
        return;
      }
      case EL_RADIATION: {
        // a contamination blast: an amber flash, a dotted ring and a solid one, the trefoil flung wide
        g.globalCompositeOperation = 'lighter';
        if (age < 0.15) { g.globalAlpha = 1 - age / 0.15; gput(g, v, sp.glow[t.g], X, Y - S * 0.1, R * 0.8); }
        if (rich) { g.globalAlpha = 0.6 * f; gput(g, v, sp.halo[t.g], X, Y, R); }
        const rr = R * (0.2 + 0.85 * easeOut(q));
        g.globalAlpha = 0.9 * f; g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.04 * f);
        g.beginPath(); g.arc(X, Y, rr, 0, TAU); g.stroke();
        this.dash[0] = 0.01; this.dash[1] = S * 0.1; g.setLineDash(this.dash); g.lineWidth = Math.max(2, S * 0.04);
        g.beginPath(); g.arc(X, Y, rr * 0.7, 0, TAU); g.stroke(); g.setLineDash(EMPTY);
        g.globalAlpha = 0.6 * f; g.fillStyle = t.main;
        const rot = q * 1.6 + it.seed, ri = rr * 0.15, ro = rr * 0.6;
        g.beginPath();
        for (let i = 0; i < 3; i++) { const a0 = rot + (i / 3) * TAU; g.moveTo(X + Math.cos(a0) * ri, Y + Math.sin(a0) * ri); g.arc(X, Y, ro, a0, a0 + 1.05); g.arc(X, Y, ri, a0 + 1.05, a0, true); }
        g.fill();
        g.globalCompositeOperation = 'source-over';
        return;
      }
      case EL_GRAVITY: case EL_VOID: {
        // an implosion: everything goes INWARD: rings closing, streaks running to the centre, a dark collapse
        // (void) or a violet crush (gravity), and a pinpoint flash at the end
        const voidK = it.k === EL_VOID;
        if (voidK) {
          g.globalAlpha = 0.8 * (q < 0.8 ? 1 : (1 - q) / 0.2); g.fillStyle = '#020108';
          g.beginPath(); g.arc(X, Y, Math.max(1, R * (1 - q * q) * 0.95), 0, TAU); g.fill();
        }
        g.globalCompositeOperation = 'lighter';
        if (rich && !voidK) { g.globalAlpha = 0.5 * (1 - q * 0.5); gput(g, v, sp.halo[t.g], X, Y, R * (1.1 - 0.7 * q)); }
        for (let j = 0; j < 3; j++) {
          const p = clamp01(q * 1.5 - j * 0.18);
          if (p <= 0 || p >= 1) continue;
          g.globalAlpha = 0.95 * Math.sin(p * Math.PI); g.strokeStyle = j === 1 ? t.core : t.main; g.lineWidth = Math.max(1.5, S * 0.04 * (1 - p * 0.6));
          g.beginPath(); g.arc(X, Y, Math.max(1, R * (1 - p * p)), 0, TAU); g.stroke();
        }
        const n = lvl === 2 ? 14 : 7;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const an = (i / n) * TAU + hash(it.seed + i) * 0.4 + q * (voidK ? 1.2 : 0.6);
          const p = clamp01(q * 1.3 - hash(it.seed + i * 3) * 0.3);
          const r0 = R * (1 - p) * 1.05, r1 = r0 + S * 0.25 * (1 - p);
          g.moveTo(X + Math.cos(an) * r1, Y + Math.sin(an) * r1); g.lineTo(X + Math.cos(an) * r0, Y + Math.sin(an) * r0);
        }
        g.globalAlpha = 0.9 * f; g.strokeStyle = t.main; g.lineWidth = Math.max(1, S * 0.022); g.stroke();
        if (q > 0.65) { g.globalAlpha = (1 - q) / 0.35; gput(g, v, sp.glow[t.g], X, Y - S * 0.05, S * (0.25 + 0.4 * (q - 0.65))); }
        g.globalCompositeOperation = 'source-over';
        return;
      }
      default: {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = 0.9 * f; g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.04);
        g.beginPath(); g.arc(X, Y, R * easeOut(q), 0, TAU); g.stroke();
        g.globalCompositeOperation = 'source-over';
      }
    }
  }

  /** A status travelling from one enemy to another: a bead of the element with a short trail, on a low arc. */
  private spread(g: CanvasRenderingContext2D, it: EFx, q: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[it.k];
    const p = easeOut(Math.min(1, q / 0.8));
    g.globalCompositeOperation = 'lighter';
    const trail = this.elvl === 2 ? 4 : 1;
    for (let j = trail; j >= 0; j--) {
      const pj = Math.max(0, p - j * 0.07);
      const x = it.x + (it.x1 - it.x) * pj, y = it.y + (it.y1 - it.y) * pj;
      const z = it.z + (it.z1 - it.z) * pj + Math.sin(pj * Math.PI) * 0.35;
      const X = v.ox + x * S, Y = v.oy + (y - z) * S;
      const fa = (q < 0.8 ? 1 : (1 - q) / 0.2) * (1 - j / (trail + 1));
      g.globalAlpha = fa;
      if (j === 0) { if (this.elvl === 2) gput(g, v, v.sp!.glow[t.g], X, Y, S * 0.2); this.glyph(g, it.k, X, Y, S * 0.06, fa); }
      else { g.fillStyle = t.main; g.beginPath(); g.arc(X, Y, S * 0.035 * (1 - j / (trail + 1)), 0, TAU); g.fill(); }
    }
    if (q > 0.75 && this.elvl === 2) {
      // arrival: a small ring at the one it reached
      const r = (q - 0.75) / 0.25;
      const X = v.ox + it.x1 * S, Y = v.oy + (it.y1 - it.z1) * S;
      g.globalAlpha = 1 - r; g.strokeStyle = t.main; g.lineWidth = Math.max(1, S * 0.02);
      g.beginPath(); g.arc(X, Y, S * (0.1 + 0.2 * r), 0, TAU); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
  }

  /** The element's tiny head shape on a travelling bead (never colour alone). */
  private glyph(g: CanvasRenderingContext2D, k: number, X: number, Y: number, r: number, a: number): void {
    const t = ELEMENT_TINT[k];
    g.globalAlpha = a; g.fillStyle = t.core; g.strokeStyle = t.core; g.lineWidth = Math.max(1, r * 0.35);
    g.beginPath();
    switch (k) {
      case EL_FROST: g.moveTo(X, Y - r * 1.4); g.lineTo(X + r * 0.7, Y); g.lineTo(X, Y + r * 1.4); g.lineTo(X - r * 0.7, Y); g.closePath(); g.fill(); return;
      case EL_POISON: case EL_CORROSION: this.drop(g, X, Y + r * 0.4, r * 0.8); g.fill(); return;
      case EL_ELECTRICITY: g.moveTo(X + r * 0.5, Y - r * 1.3); g.lineTo(X - r * 0.5, Y); g.lineTo(X + r * 0.5, Y); g.lineTo(X - r * 0.5, Y + r * 1.3); g.stroke(); return;
      case EL_GRAVITY: g.arc(X, Y, r, 0, TAU); g.stroke(); return;
      case EL_VOID: g.arc(X, Y, r, 0, TAU); g.fillStyle = '#000000'; g.globalCompositeOperation = 'source-over'; g.fill(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = t.main; g.stroke(); return;
      case EL_RADIATION: g.arc(X, Y, r * 0.5, 0, TAU); g.fill(); g.beginPath(); g.arc(X, Y, r * 1.2, 0, TAU); g.stroke(); return;
      default: g.arc(X, Y, r, 0, TAU); g.fill(); return;
    }
  }

  /** One jump of an elemental chain that is not electricity: a bright arc leaping from one to the next. */
  private jump(g: CanvasRenderingContext2D, it: EFx, q: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[it.k];
    const X0 = v.ox + it.x * S, Y0 = v.oy + (it.y - it.z) * S, X1 = v.ox + it.x1 * S, Y1 = v.oy + (it.y1 - it.z1) * S;
    const mx = (X0 + X1) / 2, my = (Y0 + Y1) / 2 - Math.hypot(X1 - X0, Y1 - Y0) * 0.35;
    const p = Math.min(1, q * 2.5);
    g.globalCompositeOperation = 'lighter';
    g.beginPath(); g.moveTo(X0, Y0);
    // the part of the curve drawn so far (de Casteljau at p)
    const ax = X0 + (mx - X0) * p, ay = Y0 + (my - Y0) * p, bx = mx + (X1 - mx) * p, by = my + (Y1 - my) * p;
    g.quadraticCurveTo(ax, ay, ax + (bx - ax) * p, ay + (by - ay) * p);
    if (this.elvl === 2) { g.globalAlpha = 0.5 * (1 - q); g.strokeStyle = t.main; g.lineWidth = Math.max(2, S * 0.06); g.stroke(); }
    g.globalAlpha = 1 - q; g.strokeStyle = this.elvl === 2 ? t.core : t.main; g.lineWidth = Math.max(1.5, S * (this.elvl === 2 ? 0.018 : 0.025)); g.stroke();
    if (p >= 1 && this.elvl === 2) { g.globalAlpha = 1 - q; gput(g, v, v.sp!.glow[t.g], X1, Y1, S * 0.25); }
    g.globalCompositeOperation = 'source-over';
  }

  /** A pull: the anchor's ring closing in and streaks running to it. */
  private pull(g: CanvasRenderingContext2D, it: EFx, q: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[it.k];
    const X = v.ox + it.x * S, Y = v.oy + it.y * S, R = it.r * S;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.9 * (1 - q); g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.035);
    g.beginPath(); g.arc(X, Y, Math.max(1, R * (1 - easeOut(q) * 0.85)), 0, TAU); g.stroke();
    const n = this.lvl === 2 ? 10 : 5;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const an = (i / n) * TAU + hash(it.seed + i) * 0.5;
      const p = clamp01(q * 1.2 - hash(it.seed + i * 2) * 0.2);
      const r0 = R * (1 - p) * 0.9 + S * 0.05, r1 = r0 + S * 0.3 * (1 - p);
      g.moveTo(X + Math.cos(an) * r1, Y + Math.sin(an) * r1); g.lineTo(X + Math.cos(an) * r0, Y + Math.sin(an) * r0);
    }
    g.globalAlpha = 0.85 * (1 - q * 0.6); g.strokeStyle = t.core; g.lineWidth = Math.max(1, S * 0.018); g.stroke();
    if (this.elvl === 2) { g.globalAlpha = 0.6 * (1 - q); gput(g, v, v.sp!.glow[t.g], X, Y, S * 0.3); }
    g.globalCompositeOperation = 'source-over';
  }

  /** An enemy freezing: a six-armed ice star opening over it, a frost ring at its feet. */
  private freeze(g: CanvasRenderingContext2D, it: EFx, q: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[EL_FROST];
    const X = v.ox + it.x * S, Yg = v.oy + it.y * S, Y = Yg - it.z * S;
    const f = 1 - q, rr = S * (0.15 + 0.35 * easeOut(q)) * (this.elvl === 2 ? 1 : 0.7);
    g.globalCompositeOperation = 'lighter';
    if (this.elvl === 2) { g.globalAlpha = 0.8 * f; gput(g, v, v.sp!.glow[t.g], X, Y, S * 0.35 * (1 - q * 0.5)); }
    g.globalAlpha = f; g.strokeStyle = ICE; g.lineWidth = Math.max(1.2, S * 0.025);
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const an = (i / 6) * TAU + 0.26, c = Math.cos(an), s = Math.sin(an);
      g.moveTo(X, Y); g.lineTo(X + c * rr, Y + s * rr);
      const m = rr * 0.6, tk = rr * 0.25;
      g.moveTo(X + c * m, Y + s * m); g.lineTo(X + c * m + Math.cos(an + 0.8) * tk, Y + s * m + Math.sin(an + 0.8) * tk);
      g.moveTo(X + c * m, Y + s * m); g.lineTo(X + c * m + Math.cos(an - 0.8) * tk, Y + s * m + Math.sin(an - 0.8) * tk);
    }
    g.stroke();
    g.globalAlpha = 0.9 * f; g.strokeStyle = t.main; g.lineWidth = Math.max(1.5, S * 0.03);
    g.beginPath(); g.ellipse(X, Yg, S * (0.2 + 0.35 * easeOut(q)), S * (0.12 + 0.2 * easeOut(q)), 0, 0, TAU); g.stroke();
    g.globalCompositeOperation = 'source-over';
  }

  /** A zone born or grown: its rim sweeping out to the real radius, flashing. */
  private birth(g: CanvasRenderingContext2D, it: EFx, q: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[it.k];
    const X = v.ox + it.x * S, Y = v.oy + it.y * S, R = it.r * S;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.95 * (1 - q); g.strokeStyle = t.core; g.lineWidth = Math.max(1.5, S * 0.05 * (1 - q));
    g.beginPath(); g.arc(X, Y, Math.max(1, R * (0.3 + 0.75 * easeOut(Math.min(1, q * 1.6)))), 0, TAU); g.stroke();
    if (this.lvl > 0) { g.globalAlpha = 0.4 * (1 - q); gput(g, v, v.sp!.halo[t.g], X, Y, R); }
    g.globalCompositeOperation = 'source-over';
  }

  /** A mechanic fired on an enemy (a full meter, a death effect): a short flare of the element, no words. */
  private flare(g: CanvasRenderingContext2D, it: EFx, q: number): void {
    const v = this.v, S = v.S, t = ELEMENT_TINT[it.k];
    const X = v.ox + it.x * S, Y = v.oy + (it.y - it.z) * S;
    const sz = this.elvl === 2 ? 1 : 0.6;
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 1 - q; gput(g, v, v.sp!.glow[t.g], X, Y, S * 0.45 * sz * (0.6 + 0.6 * q));
    if (this.elvl === 2) {
      g.globalAlpha = (1 - q) * (1 - q);
      g.save(); g.translate(X, Y); g.rotate(it.seed * 0.01 + q);
      put(g, v.sp!.flare, 0, 0, S * 0.5 * (0.8 + 0.5 * q));
      g.restore();
    }
    this.glyph(g, it.k, X, Y - S * 0.45 * easeOut(q), S * 0.07, 1 - q);
    g.globalCompositeOperation = 'source-over';
  }
}

const EMPTY: number[] = [];

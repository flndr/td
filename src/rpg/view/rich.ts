// The richer effects (the effects setting "Richer", the default), drawn by the 2D view as close as a 2D canvas allows
// to the test page's PixiJS "Richer" (src/rpg/pixi/spike/pixi/drawing.ts):
//   - the towers' light strips glow: taken from the art's own bright coloured pixels, blurred, added, breathing
//     slowly, turned exactly with the head (drawn straight onto the board while the head turns; made into one
//     picture per tower once it holds still, as the view does for the head itself);
//   - soft tower shadows (the shadow kept at a fifth of its size and stretched back as it is drawn);
//   - a soft contact shadow under every enemy (baked into its shadow picture: still one draw);
//   - muzzle flashes a third larger, with light thrown on the ground (./fx.ts, and a ground light per shot here);
//   - tracers with a soft halo (one picture per colour: the halo and the bands together, one draw per shot);
//   - explosions and landings with a white flash, a shock ring, extra sparks and a light on the ground;
//   - enemies flash white on every hit, even in a crowd;
//   - dying enemies fade through white, lift away and leave drifting motes.
// "Standard" and "Reduced" draw exactly as before: nothing here runs, and ./fx.ts reads Cam.rich.
// All new light goes through the view's brightness budget (glowCap) or is charged to it.
import type { EnemyView, FightEvent, FightView, TowerView } from '../sim';
import type { Head } from './aim';
import type { PF } from './atlas';
import { Fx, FX_GLOW, FX_IMPACT, FX_RING, Particles, P_EMBER, P_SPARK, type Cam } from './fx';
import { styleOf, TINTS } from './palette';
import { contactShadowOf, drawMapped, LIGHT_K, Maker, Pages, SOFT_K } from './richpics';
import type { Sprites } from './sprites';
import type { TowerLook } from './towers';
import type { WUnit, ArtRef } from './world';

const TAU = Math.PI * 2;
/** How long a dying enemy fades (s), and the most fading at once. */
export const DYING_LIFE = 0.45;
export const MAX_DYING = 60;
/** At most this many ground lights of shots alive at once. */
const MAX_SHOT_LIGHTS = 40;

/** The part of the view the richer effects read (the View itself). */
export interface RichHost extends Cam {
  readonly fight: FightView;
  readonly now: number;
  readonly frame: number;
  readonly crowd: number;
  readonly fx: Fx;
  readonly parts: Particles;
  readonly sp: Sprites | null;
  readonly tvs: Map<number, { mx: number; my: number; look: TowerLook | null }>;
  readonly enemyById: Map<number, EnemyView>;
  readonly el: { quality: string };
  rnd(): number;
  unitOf(e: EnemyView): { u: WUnit; art: ArtRef; spr: { frames: PF[]; white: PF[] | null } | null; k: number; h: number; ovs: unknown; egg: unknown };
}

/** A rectangle of a page kept for one tower's picture (given back when the tower goes). */
interface Slot { c: HTMLCanvasElement; x: number; y: number; w: number; h: number }

/** A tower's own richer picture: its glow (made from the head's facing, turn and pivot), in a slot of its own. */
class TowerRich {
  seen = 0;
  glow: Slot | null = null; glowPf: PF | null = null; head: PF | null = null; base: PF | null = null; turn = 0; hp = 0; done = false;
  /** The head's facing, turn and pivot last frame: while they change the glow is drawn straight onto the board. */
  lastHead: PF | null = null; lastTurn = 0; lastHp = 0;
}

interface Dying { pf: PF; white: PF | null; x: number; y: number; t0: number }

/** What a kill needs of an enemy as it was last drawn (the fight's list no longer holds it when its kill is read):
 *  the fields its pictures are chosen by. */
class Snap {
  id = 0; seen = 0; x = 0; y = 0; hx = 1; hy = 0; walk = 0;
  kind: EnemyView['kind'] = 'mite'; arch: EnemyView['arch'] = undefined; tier: EnemyView['tier'] = undefined; rank: EnemyView['rank'] = 'normal';
  set(e: EnemyView, frame: number): void {
    this.id = e.id; this.seen = frame; this.x = e.x; this.y = e.y; this.hx = e.hx; this.hy = e.hy; this.walk = e.walk;
    this.kind = e.kind; this.arch = e.arch; this.tier = e.tier; this.rank = e.rank;
  }
}

/** The breathing of the towers' lights (the test page's): 0.4 to 1 and back, every 2 seconds (smooth: it never flickers). */
export function breath(now: number): number { return 0.7 + 0.3 * Math.sin(now * 3.1); }

/** A dying enemy's look at age q (0..1 of DYING_LIFE): body alpha, white alpha, scale, lift (tiles). */
export function dyingLook(q: number): { body: number; white: number; scale: number; lift: number } {
  return {
    body: Math.max(0, 1 - q * 1.2),
    white: q < 0.25 ? 0.9 : Math.max(0, 0.9 * (1 - (q - 0.25) / 0.75)),
    scale: 1 + q * 0.12,
    lift: q * 0.15,
  };
}

function facing(dx: number, dy: number, n: number): number {
  const a = Math.atan2(dy, dx);
  return ((Math.round((a / TAU) * n) % n) + n) % n;
}

export class RichLayer {
  private pages = new Pages(1024);
  private S = 0;
  /** The towers' light strips and small shadows, made art by art (./richpics.ts Maker). */
  private mk: Maker;
  private contacts = new WeakMap<PF, Map<number, PF>>();
  private towers = new Map<number, TowerRich>();
  private lastLook = new WeakMap<object, TowerLook>();
  /** The looks whose arts were made known, while they are drawn. */
  private looks = new Set<TowerLook>();
  /** Looks that went since the pages were last emptied (their pictures are dead room in the pages), and how often
   *  the pages were emptied for it. */
  private gone = 0;
  remade = 0;
  /** The pages are emptied only from this many pages on, and only for at least this many looks gone. */
  static REMAKE_PAGES = 6;
  static GONE_MIN = 4;
  private free: Slot[] = [];
  private dying: Dying[] = [];
  private snaps = new Map<number, Snap>();
  private snapPool: Snap[] = [];
  private frame = 0;
  /** Counters for the read-out: glow pictures made, enemy shadows made, pixels packed by kind. */
  made = 0;
  contactsMade = 0;
  private px: Record<string, number> = {};
  private note<T>(k: string, f: () => T): T { const p0 = this.pages.pixels; const r = f(); this.px[k] = (this.px[k] ?? 0) + this.pages.pixels - p0; return r; }

  /** The light strips and small shadows live on pages of their own: the glow pictures are drawn from them into
   *  `pages`, never from a page into itself (which makes the browser copy the whole page first). */
  private mkPages = new Pages(1024);

  constructor(private readonly v: RichHost) {
    this.mk = new Maker(this.mkPages, 0, (k, n) => { this.px[k] = (this.px[k] ?? 0) + n; });
  }

  /** Richer this frame: the setting asks for it and the graphics are not low. */
  get on(): boolean { return this.v.el.quality === 'rich' && !this.v.low; }

  /** Once a frame, before the events: the tile size's pictures, the dying enemies' ages. */
  begin(): boolean {
    const v = this.v;
    this.frame++;
    // the pictures are kept for the tile size: only a new tile size (the view's own pictures are all made anew
    // then) drops them; zooming, pausing, a tower's card, a new wave or the setting switched off and on keep them
    if (v.S !== this.S) {
      this.S = v.S;
      this.pages.clear(); this.mkPages.clear();
      this.mk.clear(v.S); this.contacts = new WeakMap(); this.looks.clear(); this.lastLook = new WeakMap(); this.gone = 0;
      this.towers.clear(); this.free.length = 0;
      this.dying.length = 0;
      this.px = {};
    }
    const now = v.now;
    let j = 0;
    for (let i = 0; i < this.dying.length; i++) if (now - this.dying[i].t0 < DYING_LIFE) this.dying[j++] = this.dying[i];
    this.dying.length = j;
    if (this.frame % 60 === 0) for (const [id, r] of this.towers) if (this.frame - r.seen > 120) { this.give(r.glow); this.towers.delete(id); }
    const on = this.on;
    if (!on) {
      this.dying.length = 0;
      if (this.snaps.size) { for (const sn of this.snaps.values()) this.snapPool.push(sn); this.snaps.clear(); }
      return false;
    }
    // the looks no longer drawn (their tower grew, changed or went): not made ahead any more. Their pictures stay in
    // the pages, which give no room back: once they are as many as the living looks' and fill several pages, the
    // pages are emptied and the living looks' pictures made anew (a few a frame, as at the start of a fight; until
    // then a tower keeps its glow picture while it stands still, and its shadow is the plain one)
    if (this.frame % 60 === 30 && this.looks.size) {
      const used = new Set<TowerLook>();
      for (const tv of v.tvs.values()) if (tv.look) used.add(tv.look);
      for (const L of this.looks) if (!used.has(L)) { this.mk.drop(L.heads, L.shadows); this.looks.delete(L); this.gone++; }
      if (this.gone >= Math.max(RichLayer.GONE_MIN, this.looks.size) && this.mkPages.pages.length >= RichLayer.REMAKE_PAGES) {
        this.mkPages.clear(); this.mk.clear(this.S);
        this.looks.clear(); this.lastLook = new WeakMap(); this.gone = 0;
        this.remade++;
      }
    }
    // the towers' arts: every tower look seen starts the making of its pictures (a few a frame, ahead of need; not
    // the stand-ins drawn while the art loads: theirs are made only once asked for)
    for (const tv of v.tvs.values()) {
      const L = tv.look;
      if (L && L !== this.lastLook.get(tv)) { this.lastLook.set(tv, L); this.mk.look(L.heads, L.hw, L.base, L.shadows, !L.art); this.looks.add(L); }
    }
    this.mk.frameStart(this.frame);
    // the living enemies as drawn this frame, for the kills of the next tick (theirs are kept a frame longer)
    const fr = this.frame;
    for (const e of v.fight.enemies) {
      if (!e.alive) continue;
      let sn = this.snaps.get(e.id);
      if (!sn) { sn = this.snapPool.pop() ?? new Snap(); this.snaps.set(e.id, sn); }
      sn.set(e, fr);
    }
    if (fr % 30 === 0) for (const [id, sn] of this.snaps) if (fr - sn.seen > 2) { this.snaps.delete(id); this.snapPool.push(sn); }
    return true;
  }

  /** Once a frame, after the drawing: pictures made ahead of need, under a small time budget. */
  end(): void { this.mk.step(); }

  /* ------------------------------------------------------------------ events */

  /** The richer additions to an event (after the view's own router). */
  event(ev: FightEvent): void {
    const v = this.v, now = v.now, F = v.fight;
    switch (ev.type) {
      case 'fire': {
        // light thrown on the ground under the muzzle (a Beam's steady fire: once in twenty)
        const t = ev.tower >= 0 ? F.tower(ev.tower) : null;
        if (!t || Math.abs(ev.x - t.x) > 0.05 || Math.abs(ev.y - t.y) > 0.05) return;
        const tv = v.tvs.get(t.id);
        if (!tv || (t.weapon === 'beam' && t.shots % 20 !== 1) || v.fx.counts[FX_GLOW] >= MAX_SHOT_LIGHTS) return;
        const st = styleOf(ev.name, t.weapon, ev.source);
        const it = v.fx.add(FX_GLOW, now, 0.12, t.x + tv.mx, t.y + tv.my, 0, st.tint);
        it.r = t.weapon === 'cannon' ? 0.9 : 0.5;
        return;
      }
      case 'explosion': case 'land': {
        // a white flash, a shock ring, extra sparks and a light on the ground
        const t = ev.tower >= 0 ? F.tower(ev.tower) : null;
        const st = styleOf(ev.name, t ? t.weapon : ev.weapon ?? 'cannon', ev.source);
        const r = Math.max(0.3, ev.r || 0.4);
        const f = v.fx.add(FX_IMPACT, now, 0.12, ev.x, ev.y, 0.15, TINTS.white); f.r = r * 0.9; f.big = true;
        const g = v.fx.add(FX_RING, now, 0.35, ev.x, ev.y, 0, st.tint); g.r = r * 1.5; g.tint2 = TINTS.white;
        const l = v.fx.add(FX_GLOW, now, 0.4, ev.x, ev.y, 0, st.tint); l.r = r * 1.6;
        v.parts.burst(6, st.tint.g, ev.x, ev.y, 0.15, 3.2, 0, Math.PI, () => v.rnd(), P_SPARK, 0.45, 1.2);
        return;
      }
      case 'kill': {
        // the enemy as drawn last (the fight has already taken it off its list)
        const e = (v.enemyById.get(ev.enemy) ?? this.snaps.get(ev.enemy)) as EnemyView | undefined;
        if (!e) return;
        const u = v.unitOf(e);
        const big = e.rank === 'boss' || e.rank === 'champion';
        // the body fades through white and lifts away (not a boss drawn with its overlays: its own blast says it)
        if (u.spr && !u.ovs && !u.egg && u.art.id !== 'guardian' && this.dying.length < MAX_DYING) {
          const uu = u.u, f = facing(e.hx, e.hy, uu.facings);
          const fr = uu.frames > 1 ? Math.floor((e.walk / uu.stride) * uu.frames) % uu.frames : 0;
          const idx = f * uu.frames + (fr < 0 ? fr + uu.frames : fr);
          const pf = u.spr.frames[idx];
          if (pf) this.dying.push({ pf, white: u.spr.white ? u.spr.white[idx] ?? null : null, x: e.x, y: e.y, t0: now });
        }
        // drifting motes (fewer each when many die at once: they run together into one drift anyway)
        const n = big ? 16 : this.dying.length > 12 ? 3 : 6, rnd = (): number => v.rnd();
        for (let i = 0; i < n; i++) v.parts.emit(P_EMBER, TINTS.gold.g, e.x + (rnd() - 0.5) * 0.3, e.y + (rnd() - 0.5) * 0.15, u.h * (0.4 + rnd()), (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.2, 0.6 + rnd() * 0.6, 0.5 + rnd() * 0.3, 0.7);
        return;
      }
    }
  }

  /* ------------------------------------------------------------------ towers */

  /** A slot of at least w x h: a free one that fits (and is not far too large), else a new one. */
  private take(w: number, h: number, kind: string): Slot {
    for (let i = 0; i < this.free.length; i++) {
      const f = this.free[i];
      if (f.w >= w && f.h >= h && f.w * f.h <= w * h * 2.5) { this.free.splice(i, 1); return f; }
    }
    const o = this.note(kind, () => this.pages.alloc(w, h));
    return { c: o.c, x: o.x, y: o.y, w, h };
  }
  private give(s: Slot | null): void { if (s) this.free.push(s); }

  private tower(id: number): TowerRich {
    let r = this.towers.get(id);
    if (!r) { r = new TowerRich(); this.towers.set(id, r); }
    r.seen = this.frame;
    return r;
  }

  /** A tower's soft shadow (for its shadow picture `sh` now), at its ground anchor (gx, gy), turned with its head as
   *  the view turns the shadow: the shadow kept at a fifth of its size and stretched back as it is drawn (one draw,
   *  as the test page does; no full-size copy is kept). */
  towerShadow(g: CanvasRenderingContext2D, sh: PF, gx: number, gy: number, h: Head): boolean {
    const small = this.mk.shadowOf(sh);
    // not made yet (its first frame or two): false, the view draws its plain shadow this frame
    if (!small) return false;
    if (this.baseF !== this.frame) { this.base = g.getTransform(); this.baseF = this.frame; }
    const K = SOFT_K, X = Math.round(gx), Y = Math.round(gy);
    const a = h.turned ? h.m0 * K : K, b = h.turned ? h.m1 * K : 0, c = h.turned ? h.m2 * K : 0, d = h.turned ? h.m3 * K : K;
    drawMapped(g, this.base!, small, a, b, c, d, X - (a * small.ax + c * small.ay), Y - (b * small.ax + d * small.ay));
    return true;
  }
  private base: DOMMatrix | null = null;
  private baseF = -1;


  /** A tower's light strips, added over it (after its head): the base's at the anchor (gx, gy), the head's (with its
   *  hardware) at the head's place (hx, hy) through the head's own turn (./aim.ts Head: the exact matrix about the
   *  pivot), breathing, a little brighter as it fires. As the view does for the head: while the head turns, the two
   *  are drawn straight onto the board; once it holds still for a frame they are made into one picture for the
   *  tower and that picture is blitted (one draw) until the head moves again. Charged to the brightness budget. */
  towerGlow(g: CanvasRenderingContext2D, t: TowerView, L: TowerLook, h: Head, gx: number, gy: number, hx: number, hy: number): void {
    const head = L.heads[h.f];
    if (!head) return;
    const r = this.tower(t.id);
    const turn = h.turned ? h.turn : 0;
    const moving = r.lastHead !== head || r.lastTurn !== turn || r.lastHp !== h.hp;
    r.lastHead = head; r.lastTurn = turn; r.lastHp = h.hp;
    const hl = this.mk.lightOf(head, L.hw ? L.hw[h.f] ?? null : null);
    const bl = L.base ? this.mk.lightOf(L.base, null) : null;
    const still = !moving && Math.abs(hx - gx) < 0.5 && Math.abs(hy - gy) < 0.5;
    const fits = r.done && r.head === head && r.base === L.base && r.turn === turn && r.hp === h.hp;
    if (hl === undefined || bl === undefined) {
      // a light not made yet (its first frame or two, or the pages being made anew): the tower's own glow picture
      // if it stands as that was made, else no glow this frame
      if (!(still && fits && r.glowPf)) return;
    } else if (!hl && !bl) return;
    const a = Math.min(1, 0.75 * breath(this.v.now) + 0.25 * t.recoil);
    const X = Math.round(gx), Y = Math.round(gy);
    // charged, not dimmed: a tower's light stays steady whatever burns near it
    this.v.glowCap(X, Y - this.S * 0.3, a * 0.6);
    g.globalCompositeOperation = 'lighter';
    if (still && !fits) this.makeGlow(r, L, h, head, turn);
    const p = r.glowPf;
    if (still && p) {
      g.globalAlpha = a;
      g.drawImage(p.c, p.x, p.y, p.w, p.h, X - p.ax, Y - p.ay, p.w, p.h);
    } else {
      // turning (or recoiling): the base's strips and the head's, the head's through its exact matrix
      const K = LIGHT_K;
      if (bl) { g.globalAlpha = a * (0.55 / 0.75); g.drawImage(bl.c, bl.x, bl.y, bl.w, bl.h, X - bl.ax * K, Y - bl.ay * K, bl.w * K, bl.h * K); }
      if (hl) {
        g.globalAlpha = a;
        const HX = Math.round(hx), HY = Math.round(hy);
        if (h.turned) {
          if (this.baseF !== this.frame) { this.base = g.getTransform(); this.baseF = this.frame; }
          const m0 = h.m0 * K, m1 = h.m1 * K, m2 = h.m2 * K, m3 = h.m3 * K, hp = h.hp;
          const ex = HX + h.m2 * hp - (m0 * hl.ax + m2 * hl.ay), ey = HY - hp + h.m3 * hp - (m1 * hl.ax + m3 * hl.ay);
          drawMapped(g, this.base!, hl, m0, m1, m2, m3, ex, ey);
        } else g.drawImage(hl.c, hl.x, hl.y, hl.w, hl.h, HX - hl.ax * K, HY - hl.ay * K, hl.w * K, hl.h * K);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** The tower's glow picture: the base's strips and the head's (with its hardware), the head turned by `turn` (its
   *  exact matrix) about its pivot, in the tower's slot (with a little room, so it is seldom taken again). */
  private makeGlow(r: TowerRich, L: TowerLook, h: Head, head: PF, turn: number): void {
    r.done = true; r.head = head; r.base = L.base; r.turn = turn; r.hp = h.hp;
    // (both made: towerGlow asked for them first)
    const hl = this.mk.lightOf(head, L.hw ? L.hw[h.f] ?? null : null) ?? null;
    const bl = L.base ? this.mk.lightOf(L.base, null) ?? null : null;
    if (!hl && !bl) { r.glowPf = null; return; }
    const q = turn !== 0;
    // the turn as the view draws it (./aim.ts): x' = m x + (pivot - m pivot), pivot (0, -hp)
    const m0 = q ? h.m0 : 1, m1 = q ? h.m1 : 0, m2 = q ? h.m2 : 0, m3 = q ? h.m3 : 1, hp = h.hp;
    const tx = q ? m2 * hp : 0, ty = q ? -hp + m3 * hp : 0;
    const K = LIGHT_K;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    if (bl) { x0 = -bl.ax * K; y0 = -bl.ay * K; x1 = (bl.w - bl.ax) * K; y1 = (bl.h - bl.ay) * K; }
    if (hl) for (let k = 0; k < 4; k++) {
      const px = ((k & 1 ? hl.w : 0) - hl.ax) * K, py = ((k & 2 ? hl.h : 0) - hl.ay) * K;
      const X = m0 * px + m2 * py + tx, Y = m1 * px + m3 * py + ty;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    const ax = Math.ceil(-x0) + 1, ay = Math.ceil(-y0) + 1, w = ax + Math.ceil(x1) + 1, hh = ay + Math.ceil(y1) + 1;
    if (!r.glow || w > r.glow.w || hh > r.glow.h) {
      // a slot with a little room to spare, for the other facings and turns of the head
      this.give(r.glow);
      r.glow = this.take(Math.ceil(w * 1.12), Math.ceil(hh * 1.12), 'glow slots');
    }
    const sl = r.glow, g = sl.c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(sl.x, sl.y, sl.w, sl.h);
    g.globalCompositeOperation = 'lighter';
    if (bl) { g.globalAlpha = 0.55 / 0.75; g.drawImage(bl.c, bl.x, bl.y, bl.w, bl.h, sl.x + ax - bl.ax * K, sl.y + ay - bl.ay * K, bl.w * K, bl.h * K); }
    if (hl) {
      g.globalAlpha = 1;
      g.setTransform(m0, m1, m2, m3, sl.x + ax + tx, sl.y + ay + ty);
      g.drawImage(hl.c, hl.x, hl.y, hl.w, hl.h, -hl.ax * K, -hl.ay * K, hl.w * K, hl.h * K);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    r.glowPf = { c: sl.c, x: sl.x, y: sl.y, w, h: hh, ax, ay };
    this.made++;
  }

  /* ------------------------------------------------------------------ enemies */

  /** An enemy's shadow with its soft contact shadow baked in. */
  enemyShadow(sh: PF, e: EnemyView, grow: number): PF {
    const S = this.S, R = Math.round(Math.max(0.2, e.r) * S * 1.5 * (grow / 1.6));
    let m = this.contacts.get(sh);
    if (!m) { m = new Map(); this.contacts.set(sh, m); }
    let p = m.get(R);
    if (!p) { p = this.note('enemy shadows', () => contactShadowOf(this.pages, sh, this.v.sp!.blob, R, S * 0.02, S * 0.02)); m.set(R, p); this.contactsMade++; }
    return p;
  }

  /** Puts the dying enemies into the view's sort by ground y (type 3). */
  sortDying(put: (y: number, code: number) => void): void {
    for (let i = 0; i < this.dying.length; i++) put(this.dying[i].y, (i << 2) | 3);
  }

  /** A dying enemy (sorted among the standing sprites): its body fading, a little larger, lifting, through white. */
  drawDying(g: CanvasRenderingContext2D, i: number): void {
    const d = this.dying[i];
    if (!d) return;
    const S = this.S, q = Math.min(1, (this.v.now - d.t0) / DYING_LIFE), k = dyingLook(q);
    const X = Math.round(this.v.ox + d.x * S), Y = Math.round(this.v.oy + d.y * S - k.lift * S);
    const p = d.pf, s = k.scale;
    if (k.body > 0.01) {
      g.globalAlpha = k.body;
      g.drawImage(p.c, p.x, p.y, p.w, p.h, X - p.ax * s, Y - p.ay * s, p.w * s, p.h * s);
    }
    const w = d.white;
    if (w && k.white > 0.01) {
      g.globalAlpha = k.white;
      g.drawImage(w.c, w.x, w.y, w.w, w.h, X - w.ax * s, Y - w.ay * s, w.w * s, w.h * s);
    }
    g.globalAlpha = 1;
  }

  /** Read-out: pictures made, pixels packed, enemies fading now; and since the layer began, the pictures made from
   *  the art (light strips, small shadows), the pixel reads, the art pages copied from the graphics chip, the
   *  scratch canvases made, the pictures made at once, ahead and left for a later frame, the arts still waiting. */
  info(): { glows: number; made: number; packedPx: number; byKind: Record<string, number>; pages: number; dying: number; pictures: number; reads: number; copies: number; scratch: number; enemyShadows: number; atOnce: number; ahead: number; late: number; waiting: number; makeMs: number; msBy: string; started: { arts: number; px: number }; worstFrameMs: number; busyFrames: number; doneAtFrame: number; frame: number; looks: number; gone: number; remade: number } {
    const n = this.mk.n;
    return {
      glows: this.towers.size, made: this.made, packedPx: this.pages.pixels + this.mkPages.pixels, byKind: { ...this.px }, pages: this.pages.pages.length + this.mkPages.pages.length, dying: this.dying.length,
      pictures: n.made, reads: n.reads, copies: n.copies, scratch: n.canvases, enemyShadows: this.contactsMade, atOnce: n.now, ahead: n.ahead, late: n.late, waiting: this.mk.waiting,
      makeMs: Math.round(n.msReady + n.msMake + n.msCut), msBy: `${Math.round(n.msReady)}/${Math.round(n.msMake)}/${Math.round(n.msCut)}`, started: this.mk.started,
      worstFrameMs: Math.round(n.worstMs * 10) / 10, busyFrames: n.busyFrames, doneAtFrame: n.doneAt, frame: this.frame,
      looks: this.looks.size, gone: this.gone, remade: this.remade,
    };
  }
}

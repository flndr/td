// The richer effects (the effects setting "Richer", the default), drawn by the 2D view as close as a 2D canvas allows
// to the test page's PixiJS "Richer" (src/rpg/pixi/spike/pixi/drawing.ts):
//   - the towers' light strips glow: taken from the art's own bright coloured pixels, blurred, added, breathing
//     slowly (one picture per tower: the base's strips and the head's, turned with the head, made again only when
//     the head's facing, its turn in steps of 1.5 degrees or the pictures change);
//   - soft tower shadows (the shadow reduced to a fifth and stretched back);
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
import { contactShadowOf, lightsOf, Pages, softShadowOf } from './richpics';
import type { Sprites } from './sprites';
import type { TowerLook } from './towers';
import type { WUnit, ArtRef } from './world';

const TAU = Math.PI * 2;
/** The glow's turn is made again in steps of this (radians): a blurred light a degree off is not seen. */
const GLOW_STEP = (1.5 * Math.PI) / 180;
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

/** A tower's glow picture: where it lies and what it was made from. */
class Glow {
  pf: PF | null = null;
  /** Its slot (reused while the new picture fits). */
  sw = 0; sh = 0;
  head: PF | null = null; base: PF | null = null; q = 0; hp = 0;
  seen = 0;
}

interface Dying { pf: PF; white: PF | null; x: number; y: number; t0: number }

/** The breathing of the towers' lights: 0.7 to 1 and back, every 2 seconds (smooth: it never flickers). */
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
  private lights = new WeakMap<PF, PF | null>();
  private softs = new WeakMap<PF, PF>();
  private contacts = new WeakMap<PF, Map<number, PF>>();
  private glows = new Map<number, Glow>();
  private dying: Dying[] = [];
  private frame = 0;
  /** Counters for the read-out: glow pictures made, and this frame's draws by kind. */
  made = 0;

  constructor(private readonly v: RichHost) {}

  /** Richer this frame: the setting asks for it and the graphics are not low. */
  get on(): boolean { return this.v.el.quality === 'rich' && !this.v.low; }

  /** Once a frame, before the events: the tile size's pictures, the dying enemies' ages. */
  begin(): boolean {
    const v = this.v;
    this.frame++;
    if (v.S !== this.S) {
      this.S = v.S;
      this.pages.clear();
      this.lights = new WeakMap(); this.softs = new WeakMap(); this.contacts = new WeakMap();
      this.glows.clear();
      this.dying.length = 0;
    }
    const now = v.now;
    let j = 0;
    for (let i = 0; i < this.dying.length; i++) if (now - this.dying[i].t0 < DYING_LIFE) this.dying[j++] = this.dying[i];
    this.dying.length = j;
    if (this.frame % 60 === 0) for (const [id, g] of this.glows) if (this.frame - g.seen > 120) this.glows.delete(id);
    const on = this.on;
    if (!on) this.dying.length = 0;
    return on;
  }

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
        const e = v.enemyById.get(ev.enemy);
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
        // drifting motes
        const n = big ? 16 : 6, rnd = (): number => v.rnd();
        for (let i = 0; i < n; i++) v.parts.emit(P_EMBER, TINTS.gold.g, e.x + (rnd() - 0.5) * 0.3, e.y + (rnd() - 0.5) * 0.15, u.h * (0.4 + rnd()), (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.2, 0.6 + rnd() * 0.6, 0.5 + rnd() * 0.3, 0.7);
        return;
      }
    }
  }

  /* ------------------------------------------------------------------ towers */

  /** The soft copy of a tower's shadow picture. */
  softShadow(p: PF): PF {
    let s = this.softs.get(p);
    if (!s) { s = softShadowOf(this.pages, p); this.softs.set(p, s); }
    return s;
  }

  private lightOf(p: PF, hw: PF | null): PF | null {
    let l = this.lights.get(p);
    if (l === undefined) { l = lightsOf(this.pages, p, hw, this.S); this.lights.set(p, l); }
    return l;
  }

  /** A tower's light strips, added over it (after its head): its glow picture at the anchor (gx, gy), breathing,
   *  a little brighter as it fires. `h`: its head's facing and turn. Charged to the brightness budget. */
  towerGlow(g: CanvasRenderingContext2D, t: TowerView, L: TowerLook, h: Head, gx: number, gy: number): void {
    const head = L.heads[h.f];
    if (!head) return;
    let gl = this.glows.get(t.id);
    if (!gl) { gl = new Glow(); this.glows.set(t.id, gl); }
    gl.seen = this.frame;
    const q = h.turned ? Math.round(h.turn / GLOW_STEP) : 0;
    if (gl.head !== head || gl.base !== L.base || gl.q !== q || (q !== 0 && gl.hp !== h.hp) || (!gl.pf && gl.head === null)) this.makeGlow(gl, L, h, head, q);
    const p = gl.pf;
    if (!p) return;
    const a = Math.min(1, 0.75 * breath(this.v.now) + 0.25 * t.recoil);
    const X = Math.round(gx), Y = Math.round(gy);
    // charged, not dimmed: a tower's light stays steady whatever burns near it
    this.v.glowCap(X, Y - this.S * 0.3, a * 0.6);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a;
    g.drawImage(p.c, p.x, p.y, p.w, p.h, X - p.ax, Y - p.ay, p.w, p.h);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /** The tower's glow picture: the base's strips and the head's (with its hardware), the head turned by q steps
   *  about its pivot, in one slot. */
  private makeGlow(gl: Glow, L: TowerLook, h: Head, head: PF, q: number): void {
    gl.head = head; gl.base = L.base; gl.q = q; gl.hp = h.hp;
    const hl = this.lightOf(head, L.hw ? L.hw[h.f] ?? null : null);
    const bl = L.base ? this.lightOf(L.base, null) : null;
    if (!hl && !bl) { gl.pf = null; return; }
    const d = q * GLOW_STEP, c = Math.cos(d), s = Math.sin(d);
    // the turn as the view draws it (./aim.ts): x' = m x + (pivot - m pivot), pivot (0, -hp)
    const SIN_E = Math.sin((50 * Math.PI) / 180);
    const m0 = c, m1 = SIN_E * s, m2 = -s / SIN_E, m3 = c, hp = h.hp;
    const tx = q ? m2 * hp : 0, ty = q ? -hp + m3 * hp : 0;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    if (bl) { x0 = -bl.ax; y0 = -bl.ay; x1 = bl.w - bl.ax; y1 = bl.h - bl.ay; }
    if (hl) for (let k = 0; k < 4; k++) {
      const px = (k & 1 ? hl.w : 0) - hl.ax, py = (k & 2 ? hl.h : 0) - hl.ay;
      const X = q ? m0 * px + m2 * py + tx : px, Y = q ? m1 * px + m3 * py + ty : py;
      if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
    }
    const ax = Math.ceil(-x0) + 1, ay = Math.ceil(-y0) + 1, w = ax + Math.ceil(x1) + 1, hh = ay + Math.ceil(y1) + 1;
    let p = gl.pf;
    if (!p || w > gl.sw || hh > gl.sh) {
      // a slot with room to turn (a quarter more each way), kept for the tower
      const sw = Math.ceil(w * 1.25), sh = Math.ceil(hh * 1.25);
      const o = this.pages.alloc(sw, sh);
      p = { c: o.c, x: o.x, y: o.y, w, h: hh, ax, ay };
      gl.sw = sw; gl.sh = sh;
    }
    const g = (p.c.getContext('2d'))!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(p.x, p.y, gl.sw, gl.sh);
    p.w = w; p.h = hh; p.ax = ax; p.ay = ay;
    g.globalCompositeOperation = 'lighter';
    if (bl) { g.globalAlpha = 0.55 / 0.75; g.drawImage(bl.c, bl.x, bl.y, bl.w, bl.h, p.x + ax - bl.ax, p.y + ay - bl.ay, bl.w, bl.h); }
    if (hl) {
      g.globalAlpha = 1;
      if (q) g.setTransform(m0, m1, m2, m3, p.x + ax + tx, p.y + ay + ty);
      else g.setTransform(1, 0, 0, 1, p.x + ax, p.y + ay);
      g.drawImage(hl.c, hl.x, hl.y, hl.w, hl.h, -hl.ax, -hl.ay, hl.w, hl.h);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    gl.pf = p;
    this.made++;
  }

  /* ------------------------------------------------------------------ enemies */

  /** An enemy's shadow with its soft contact shadow baked in. */
  enemyShadow(sh: PF, e: EnemyView, grow: number): PF {
    const S = this.S, R = Math.round(Math.max(0.2, e.r) * S * 1.5 * (grow / 1.6));
    let m = this.contacts.get(sh);
    if (!m) { m = new Map(); this.contacts.set(sh, m); }
    let p = m.get(R);
    if (!p) { p = contactShadowOf(this.pages, sh, this.v.sp!.blob, R, S * 0.02, S * 0.02); m.set(R, p); }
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

  /** Read-out: pictures made, pixels packed, enemies fading now. */
  info(): { glows: number; made: number; packedPx: number; dying: number } {
    return { glows: this.glows.size, made: this.made, packedPx: this.pages.pixels, dying: this.dying.length };
  }
}

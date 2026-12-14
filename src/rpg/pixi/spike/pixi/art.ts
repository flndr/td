// Drawing B's pictures: the same baked atlases the 2D view draws (src/rpg/art.ts, src/rpg/art/world.ts), reduced
// once to the tile size by the game's own Sheet (src/rpg/view/atlas.ts: the same high-quality reduction, the same
// outline rings and white silhouettes) and copied into shared 2048 pages, one GPU texture each. So drawing B shows
// the very pixels drawing A shows, from a handful of textures instead of dozens of canvases.
// Zoomed in, a set at the closer tile size is built only for the towers in view.
import { Sheet, type PF, type Src } from '../../../view/atlas';
import { Sprites } from '../../../view/sprites';
import { TINT_LIST } from '../../../view/palette';
import { artOf, overlayArt, WORLD, type ArtRef, type WUnit } from '../../../view/world';
import { TIER_SCALE } from '../../../view/enemies';
import { towerBoardArt, type TowerBoardArt } from '../../../art';
import type { WeaponId } from '../../../contract';
import { makeGen, Packer, type Gen, type PFrame } from './kit';

/** Pictures by URL (relative to the page), decoded once. */
export class Pics {
  private map = new Map<string, { img: HTMLImageElement; ok: boolean; failed: boolean }>();
  pending = 0;
  failures: string[] = [];
  get(url: string): HTMLImageElement | null {
    let e = this.map.get(url);
    if (!e) {
      const img = new Image();
      img.decoding = 'async';
      const entry = { img, ok: false, failed: false };
      e = entry;
      this.map.set(url, entry);
      this.pending++;
      img.onload = () => { const done = () => { entry.ok = true; this.pending--; }; img.decode ? img.decode().then(done, done) : done(); };
      img.onerror = () => { entry.failed = true; this.pending--; this.failures.push(url); };
      img.src = url;
    }
    return e.ok ? e.img : null;
  }
  failed(url: string): boolean { return this.map.get(url)?.failed ?? false; }
}

/** A tower look at one tile size. */
export interface Look {
  base: PFrame;
  heads: PFrame[];
  hw: PFrame[] | null;
  shadows: PFrame[];
  /** Soft shadows (richer effects): the same shadows reduced to a fifth and drawn five times larger. */
  soft: PFrame[] | null;
  /** Light strips (richer effects): the bright coloured pixels of base and head, blurred, drawn additively. */
  lights: PFrame[] | null;
  baseLight: PFrame | null;
  muzzles: (readonly [number, number])[][];
  grounds: (readonly [number, number])[][];
}

export interface Unit {
  u: WUnit; art: ArtRef; k: number; h: number; tier: number;
  frames: PFrame[]; white: PFrame[] | null; shadows: PFrame[];
}

/** Every picture drawing B uses at one tile size S (device px). */
export class ArtSet {
  readonly pk: Packer;
  readonly fx: { glow: PFrame[]; halo: PFrame[]; fire: PFrame[]; column: PFrame[]; smoke: PFrame; smokeDark: PFrame; dust: PFrame; flare: PFrame; flash6: PFrame; coin: PFrame; scorch: PFrame; blob: PFrame; r: number; rs: Record<string, number> };
  readonly gen: Gen;
  private looks = new Map<string, Look | null>();
  private units = new Map<string, Unit | null>();
  front: { f: PFrame; x: number; y: number; y0: number }[] | null = null;
  /** Milliseconds spent reducing and packing (for the read-out). */
  buildMs = 0;
  /** Pixels packed by kind (for the read-out). */
  readonly px: Record<string, number> = {};
  private note(k: string, p0: number): void { this.px[k] = (this.px[k] ?? 0) + this.pk.pixels - p0; }

  constructor(readonly S: number, readonly pics: Pics, name: string) {
    const t0 = performance.now();
    this.pk = new Packer(name);
    this.gen = makeGen(this.pk);
    // the 2D view's own effect sprites (glows per colour, fireballs, smoke ...) baked at a fixed radius of 64 px and
    // stretched: they are smooth gradients
    const sp = new Sprites(58);
    const put = (s: { c: HTMLCanvasElement; r: number; d: number }): PFrame => { const r = this.pk.addRegion(s.c, 0, 0, s.d, s.d); return { tex: r.tex, ax: 0, ay: 0, w: s.d, h: s.d, s: 1 }; };
    const rs: Record<string, number> = {};
    const one = (k: string, s: { c: HTMLCanvasElement; r: number; d: number }): PFrame => { rs[k] = s.r; return put(s); };
    this.fx = {
      glow: sp.glow.map(put), halo: sp.halo.map(put), fire: sp.fire.map(put),
      column: sp.column.map((c) => { const r = this.pk.addRegion(c, 0, 0, 128, 96); return { tex: r.tex, ax: 0, ay: 0, w: 128, h: 96, s: 1 }; }),
      smoke: one('smoke', sp.smoke), smokeDark: one('smokeDark', sp.smokeDark), dust: one('dust', sp.dust), flare: one('flare', sp.flare),
      flash6: one('flash6', sp.flash6), coin: one('coin', sp.coin), scorch: one('scorch', sp.scorch), blob: one('blob', sp.blob),
      r: sp.glow[0].r, rs,
    };
    void TINT_LIST;
    this.note('effects', 0);
    this.buildMs += performance.now() - t0;
  }

  /** The look of a tower at tile size Se (null while its pictures load). `rich`: also the soft shadows and lights. */
  look(weapon: WeaponId, spec: string | null, secondary: WeaponId | null, Se: number, rich: boolean): Look | null {
    const key = weapon + '/' + (spec ?? 'plain') + '+' + (secondary ?? '') + '@' + Se;
    let l = this.looks.get(key);
    if (l === undefined) {
      const art = towerBoardArt(weapon, spec, secondary) ?? towerBoardArt(weapon, 'plain', secondary);
      l = art ? this.build(art, Se) : null;
      if (l || !art || art.images.some((u) => this.pics.failed(u))) this.looks.set(key, l);
      if (!l) return null;
    }
    if (l && rich && !l.soft) this.enrich(l, weapon, spec, secondary, Se);
    return l;
  }

  private build(art: TowerBoardArt, S: number): Look | null {
    const imgs = art.images.map((u) => this.pics.get(u));
    if (imgs.some((i) => !i)) return null;
    const t0 = performance.now(), p0 = this.pk.pixels;
    const get = (u: string): Src => this.pics.get(u)!;
    const k = S / art.ppt;
    const base = this.pk.add(new Sheet(get(art.base.image), [art.base.frame], k).frames[0]);
    const heads = new Sheet(get(art.head.image), art.head.frames, k).frames.map((f) => this.pk.add(f));
    const hw = art.hardware ? new Sheet(get(art.hardware.image), art.hardware.frames, k).frames.map((f) => this.pk.add(f)) : null;
    const shSrc = art.hardware ?? art.head;
    // shadows are soft: kept at half the size they are drawn at, the GPU stretches them (a quarter of the pixels)
    const ks = k * art.shadowScale, kc = Math.min(1, ks) / 2;
    const p1 = this.pk.pixels;
    const shadows = new Sheet(get(shSrc.shadowImage), shSrc.shadows, kc).frames.map((f) => this.pk.add(f, ks / kc));
    this.note('tower shadows', p1); this.note('towers', p0); this.px.towers -= this.pk.pixels - p1;
    const sc = (o: readonly (readonly [number, number])[]) => o.map(([x, y]) => [x * k, y * k] as const);
    this.buildMs += performance.now() - t0;
    return { base, heads, hw, shadows, soft: null, lights: null, baseLight: null, muzzles: art.head.muzzles.map(sc), grounds: art.head.grounds.map(sc) };
  }

  /** The richer effects' extra pictures of a look: soft shadows and the light strips. */
  private enrich(l: Look, weapon: WeaponId, spec: string | null, secondary: WeaponId | null, S: number): void {
    const art = towerBoardArt(weapon, spec, secondary) ?? towerBoardArt(weapon, 'plain', secondary);
    if (!art) return;
    const t0 = performance.now(), p0 = this.pk.pixels;
    const get = (u: string): Src => this.pics.get(u)!;
    const k = S / art.ppt;
    const shSrc = art.hardware ?? art.head;
    const ks = k * art.shadowScale, kc = Math.min(1, ks) / 5;
    l.soft = new Sheet(get(shSrc.shadowImage), shSrc.shadows, kc).frames.map((f) => this.pk.add(f, ks / kc));
    const heads = new Sheet(get(art.head.image), art.head.frames, k).frames;
    const hws = art.hardware ? new Sheet(get(art.hardware.image), art.hardware.frames, k).frames : null;
    l.lights = heads.map((f, i) => this.pk.add(lights(f, hws ? hws[i] : null, S)));
    l.baseLight = this.pk.add(lights(new Sheet(get(art.base.image), [art.base.frame], k).frames[0], null, S));
    this.note('richer extras', p0);
    this.buildMs += performance.now() - t0;
  }

  /** An enemy's pictures (id: archetype or boss id; tier 0..3), as the 2D view builds them. null while loading. */
  unit(id: string, tier: number, UNIT_SCALE: Record<string, number>): Unit | null {
    const key = id + '#' + tier;
    let u = this.units.get(key);
    if (u !== undefined) return u;
    const art = artOf(id), w = art.u;
    const img = this.pics.get(w.image), simg = this.pics.get(w.shadowImage);
    if (!img || !simg) { if (this.pics.failed(w.image)) this.units.set(key, null); return null; }
    const t0 = performance.now(), p0 = this.pk.pixels;
    let top = 0;
    for (const t of w.tops) top += t;
    top /= Math.max(1, w.tops.length);
    const ts = TIER_SCALE[tier];
    const k = this.S / w.ppt, ke = Math.min(ts, k * (UNIT_SCALE[id] ?? (art.boss ? 1.7 : 1.6)) * art.scale * ts);
    const o = Math.max(1.2, this.S * 0.016), dark = 'rgba(3,5,9,0.92)', light = '#EAF2FF', gold = '#FFD45A';
    const rings = tier === 1 ? [{ w: o + 1.6, color: light }, { w: o, color: dark }]
      : tier === 2 ? [{ w: o + 3.6, color: light }, { w: o + 2.4, color: dark }, { w: o + 1.4, color: light }, { w: o, color: dark }]
      : tier === 3 ? [{ w: o + 4, color: gold }, { w: o + 2.6, color: dark }, { w: o + 1.5, color: gold }, { w: o, color: dark }]
      : [{ w: o, color: dark }];
    const sh = new Sheet(img, w.sprites, ke, { white: true, rings, tint: art.tint ? { color: art.tint, a: art.tintA } : undefined });
    const ks = ke * w.shadowScale, kc = Math.min(1, ks);
    const shs = new Sheet(simg, w.shadows, kc);
    u = {
      u: w, art, k: ke, tier, h: Math.max(0.12, (top / w.ppt) * 0.5 * (ke / k)),
      frames: sh.frames.map((f) => this.pk.add(f)), white: sh.white ? sh.white.map((f) => this.pk.add(f)) : null,
      shadows: shs.frames.map((f) => this.pk.add(f, ks / kc)),
    };
    void overlayArt;
    this.note('enemies', p0);
    this.units.set(key, u);
    this.buildMs += performance.now() - t0;
    return u;
  }

  /** The board's front scenery (drawn among the standing sprites by its ground y). */
  frontScenery(ox: number, oy: number): typeof this.front {
    const B = WORLD.board;
    if (this.front || !B.front) return this.front;
    const img = this.pics.get(B.front.image);
    if (!img) return null;
    const k = this.S / B.ppt;
    const sh = new Sheet(img, B.front.sprites.map((s) => s.frame), k);
    this.front = sh.frames.map((f, i) => ({
      f: this.pk.add(f), x: ox + (B.front!.sprites[i].at[0] - B.origin[0]) * k, y: oy + (B.front!.sprites[i].at[1] - B.origin[1]) * k, y0: B.front!.sprites[i].y,
    }));
    return this.front;
  }

  destroy(): void { this.pk.destroy(); this.looks.clear(); this.units.clear(); this.front = null; }
}

/** The light strips of a head (and its hardware): its bright, strongly coloured pixels (the orange, cyan and purple
 *  lights of the art), kept with a soft blur round them, on a cell with room for the blur. */
function lights(f: PF, hw: PF | null, S: number): PF {
  const pad = Math.max(2, Math.round(S * 0.05));
  const w = f.w + pad * 2, h = f.h + pad * 2;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(f.c, f.x, f.y, f.w, f.h, pad, pad, f.w, f.h);
  if (hw) g.drawImage(hw.c, hw.x, hw.y, hw.w, hw.h, pad + f.ax - hw.ax, pad + f.ay - hw.ay, hw.w, hw.h);
  const id = g.getImageData(0, 0, w, h), d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], gg = d[i + 1], b = d[i + 2], a = d[i + 3];
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    const keep = a > 80 && mx > 170 && sat > 0.45 ? Math.min(1, ((mx - 170) / 60) * ((sat - 0.45) / 0.3)) : 0;
    d[i + 3] = Math.round(a * Math.min(1, keep));
  }
  g.putImageData(id, 0, 0);
  // blur: the mask shrunk to a quarter and stretched back under the sharp mask
  const q = document.createElement('canvas');
  q.width = Math.max(1, Math.round(w / 4)); q.height = Math.max(1, Math.round(h / 4));
  const qg = q.getContext('2d')!;
  qg.imageSmoothingQuality = 'high';
  qg.drawImage(c, 0, 0, q.width, q.height);
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const og = out.getContext('2d', { willReadFrequently: true })!;
  og.imageSmoothingQuality = 'high';
  og.globalAlpha = 1; og.drawImage(q, 0, 0, w, h); og.drawImage(q, 0, 0, w, h);
  og.globalAlpha = 0.9; og.drawImage(c, 0, 0);
  // only the part that glows
  const od = og.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (od[(y * w + x) * 4 + 3] > 3) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { c: out, x: 0, y: 0, w: 1, h: 1, ax: 0, ay: 0 };
  return { c: out, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, ax: f.ax + pad - x0, ay: f.ay + pad - y0 };
}

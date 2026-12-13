// Tower graphics: the baked layers of src/rpg/art.ts reduced once per tile size, or, while a combination has no
// art (or its images are still loading), a clean stand-in drawn with vectors in the same scheme (gunmetal base,
// the weapon's silhouette turning in 16 facings, orange and cyan lights, purple for a secondary).
import { headSpec, towerBoardArt, towerBoardArtBaked, type TowerBoardArt } from '../art';
import type { WeaponId } from '../contract';
import { askBoard, onLiveChange } from '../live';
import { pptServes } from '../live/game';
import { makeCanvas, Sheet, type Images, type PF, type Src } from './atlas';
import type { Stage, TowerKind } from '../live3d';

const TAU = Math.PI * 2;

/* ---------------------------------------------------------------- the live 3D stage (setting "Towers: Live 3D")
 * The game (src/rpg/game/stage3.ts) loads the stage of src/rpg/live3d/ and hands it here; every board view draws
 * its towers from it while it is set. null: the baked pictures, exactly as without the setting. A view that meets
 * an error while drawing from it calls `failed` once (the game then drops the stage and says so). Only types are
 * imported from src/rpg/live3d: nothing of three.js comes into the main bundle through here. */
export const Live3D: { stage: Stage | null; failed: ((e: unknown) => void) | null } = { stage: null, failed: null };
/** Hands the board the stage (null: back to the pictures). */
export function setLiveStage(stage: Stage | null, failed: ((e: unknown) => void) | null = null): void {
  Live3D.stage = stage; Live3D.failed = failed;
}
/** The stage's combination of a tower: its head as the baked art names it ('plain' when the form has no model of
 *  its own), its second weapon (none when it is the gun itself). */
export function towerKind(weapon: WeaponId, spec: string | null, secondary: WeaponId | null): TowerKind {
  let s: string | null = null;
  try { s = headSpec(weapon, spec); } catch { s = null; }
  return { weapon, spec: s ?? 'plain', secondary: secondary && secondary !== weapon ? secondary : null };
}

/** What the board draws for one tower look, at one tile size. */
export interface TowerLook {
  /** True when real art is drawn (false: stand-in). */
  art: boolean;
  base: PF | null;
  heads: PF[];
  hw: PF[] | null;
  shadows: PF[];
  /** Muzzle points per facing per barrel, device px from the anchor (height included), and the ground beneath. */
  muzzles: (readonly [number, number])[][];
  grounds: (readonly [number, number])[][];
  /** Height of the top above the anchor, device px, per facing. */
  tops: number[];
}

interface Entry { look: TowerLook | null; art: TowerBoardArt | null; S: number; weapon: WeaponId; spec: string | null; secondary: WeaponId | null }

/** Resolves art for (weapon, spec, secondary) with the fallbacks: the head without hardware, the plain head,
 *  then the stand-in. Builds reduced sheets when the images are in.
 *  The trial of pictures made on the device (src/rpg/live/, the Gunner only): a look is kept per combination AND
 *  tile size, and when a device-made set becomes ready (or the trial ends and the baked one is back) the look
 *  object the board holds is filled anew in place, in one go between two frames: same anchor (every frame is
 *  anchored at the tile centre), same size on the screen (both are reduced to the same tile), the muzzles of the
 *  set in use. */
export class TowerArt {
  private looks = new Map<string, Entry>();
  private stand = new Map<string, TowerLook>();
  private retry: ReturnType<typeof setTimeout> | null = null;
  constructor(private images: Images) {
    onLiveChange(this, () => this.refresh());
  }

  reset(): void { this.looks.clear(); this.stand.clear(); }

  get(weapon: WeaponId, spec: string | null, secondary: WeaponId | null, S: number): TowerLook {
    const key = weapon + '/' + (spec ?? 'plain') + '+' + (secondary ?? '') + '@' + S;
    let e = this.looks.get(key);
    if (!e) {
      // the trial asks for its set here (the tower placed, or first seen at this size); nothing when it is off
      const s = headSpec(weapon, spec);
      if (s) askBoard(weapon, s, secondary, S);
      e = { look: null, art: this.resolve(weapon, spec, secondary, S), S, weapon, spec, secondary };
      this.looks.set(key, e);
    }
    if (!e.look && e.art) e.look = this.build(e.art, S);
    return e.look ?? this.standIn(weapon, secondary, S);
  }

  /** The art for a combination at a tile size: the device-made set while it is ready and serves this size, else
   *  the baked one (src/rpg/art.ts decides between them). */
  private resolve(weapon: WeaponId, spec: string | null, secondary: WeaponId | null, S: number): TowerBoardArt | null {
    try {
      const a = towerBoardArt(weapon, spec, secondary);
      if (a && a.sources && !pptServes(a.ppt, S)) {
        // a device-made set that does not fit this tile (made before a resize): the baked one until a fitting one is in
        return towerBoardArtBaked(weapon, spec, secondary) ?? towerBoardArtBaked(weapon, 'plain', secondary);
      }
      return a ?? towerBoardArt(weapon, 'plain', secondary) ?? null;
    } catch { return null; }
  }

  /** The trial's sets changed (one became ready, or the trial ended): every look whose art changed is built
   *  again and filled into the same object. A look whose new pictures are not loaded yet keeps what it shows
   *  and is tried again shortly (never blank). */
  private refresh(): void {
    if (this.retry) { clearTimeout(this.retry); this.retry = null; }
    let waiting = false;
    for (const e of this.looks.values()) {
      // the trial just turned on: the towers already drawn ask for their sets (nothing when it is off)
      const s = headSpec(e.weapon, e.spec);
      if (s) askBoard(e.weapon, s, e.secondary, e.S);
      const art = this.resolve(e.weapon, e.spec, e.secondary, e.S);
      if (art === e.art) continue;
      if (!art) { e.art = null; continue; }
      const look = this.build(art, e.S);
      if (!look) {
        // baked images still loading: ask for them and come back
        if (art.images.some((u) => !art.sources?.[u] && !this.images.failed(u))) waiting = true;
        else e.art = art;
        continue;
      }
      e.art = art;
      if (e.look) Object.assign(e.look, look); else e.look = look;
    }
    if (waiting) this.retry = setTimeout(() => { this.retry = null; this.refresh(); }, 150);
  }

  private build(art: TowerBoardArt, S: number): TowerLook | null {
    const pic = (u: string): Src | null => (art.sources?.[u] as Src | undefined) ?? this.images.get(u);
    const imgs = art.images.map(pic);
    if (imgs.some((i) => !i)) {
      // a failed image: stay on the stand-in for good
      return null;
    }
    const k = S / art.ppt;
    const get = (u: string) => pic(u)!;
    const base = new Sheet(get(art.base.image), [art.base.frame], k).frames[0];
    const heads = new Sheet(get(art.head.image), art.head.frames, k).frames;
    const hw = art.hardware ? new Sheet(get(art.hardware.image), art.hardware.frames, k).frames : null;
    const shSrc = art.hardware ?? art.head;
    const shadows = new Sheet(get(shSrc.shadowImage), shSrc.shadows, k * art.shadowScale).frames;
    const sc = (o: readonly (readonly [number, number])[]) => o.map(([x, y]) => [x * k, y * k] as const);
    return {
      art: true, base, heads, hw, shadows,
      muzzles: art.head.muzzles.map(sc), grounds: art.head.grounds.map(sc),
      tops: art.head.tops.map((t) => t * k),
    };
  }

  standIn(weapon: WeaponId, secondary: WeaponId | null, S: number): TowerLook {
    const key = weapon + '+' + (secondary ?? '') + '@' + S;
    let l = this.stand.get(key);
    if (!l) { l = bakeStandIn(weapon, secondary, S); this.stand.set(key, l); }
    return l;
  }
}

/* ---------------- the stand-in, drawn with vectors ---------------- */

const GEOM: Record<WeaponId, { len: number; barrels: number; spread: number; body: number }> = {
  gunner: { len: 0.62, barrels: 2, spread: 0.09, body: 0.24 },
  cannon: { len: 0.5, barrels: 1, spread: 0, body: 0.28 },
  missile: { len: 0.3, barrels: 3, spread: 0.1, body: 0.3 },
  railgun: { len: 0.8, barrels: 2, spread: 0.07, body: 0.22 },
  arc: { len: 0.42, barrels: 3, spread: 0.12, body: 0.22 },
  beam: { len: 0.6, barrels: 1, spread: 0, body: 0.24 },
  plasma: { len: 0.48, barrels: 1, spread: 0, body: 0.26 },
};
/** Every gun (the stage builds their plain models when the board first draws from it). */
export const WEAPON_IDS = Object.keys(GEOM) as WeaponId[];
const PIVOT_H = 0.3; // head height above the ground, tiles

function bakeStandIn(weapon: WeaponId, secondary: WeaponId | null, S: number): TowerLook {
  const cell = Math.ceil(S * 2.2);
  const A = Math.round(cell / 2), B = Math.round(cell * 0.62);
  // base
  const bc = makeCanvas(cell, cell, true);
  {
    const g = bc.getContext('2d')!;
    g.translate(A, B);
    drawBase(g, S);
  }
  const base: PF = { c: bc, x: 0, y: 0, w: cell, h: cell, ax: A, ay: B };
  const hc = makeCanvas(cell * 4, cell * 4, true);
  const sc = makeCanvas(cell * 4, cell * 4, true);
  const heads: PF[] = [], shadows: PF[] = [];
  const muzzles: (readonly [number, number])[][] = [], grounds: (readonly [number, number])[][] = [];
  const geo = GEOM[weapon];
  const hg = hc.getContext('2d')!, sg = sc.getContext('2d')!;
  for (let f = 0; f < 16; f++) {
    const a = (f / 16) * TAU;
    const cx = (f % 4) * cell, cy = Math.floor(f / 4) * cell;
    hg.save(); hg.translate(cx + A, cy + B); drawHead(hg, S, weapon, a, secondary); hg.restore();
    sg.save(); sg.translate(cx + A, cy + B); drawShadow(sg, S, weapon, a); sg.restore();
    heads.push({ c: hc, x: cx, y: cy, w: cell, h: cell, ax: A, ay: B });
    shadows.push({ c: sc, x: cx, y: cy, w: cell, h: cell, ax: A, ay: B });
    const ms: (readonly [number, number])[] = [], gs: (readonly [number, number])[] = [];
    for (let b = 0; b < geo.barrels; b++) {
      const off = (b - (geo.barrels - 1) / 2) * geo.spread;
      const x = (Math.cos(a) * geo.len - Math.sin(a) * off) * S, y = (Math.sin(a) * geo.len + Math.cos(a) * off) * S;
      ms.push([x, y - PIVOT_H * S]); gs.push([x, y]);
    }
    muzzles.push(ms); grounds.push(gs);
  }
  return { art: false, base, heads, hw: null, shadows, muzzles, grounds, tops: new Array(16).fill(S * 0.7) };
}

function plate(g: CanvasRenderingContext2D, r: number, sides: number, rot: number): void {
  g.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    if (i === 0) g.moveTo(Math.cos(a) * r, Math.sin(a) * r); else g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}

function metal(g: CanvasRenderingContext2D, r: number, light: string, dark: string): CanvasGradient {
  const gr = g.createLinearGradient(-r, -r, r, r);
  gr.addColorStop(0, light); gr.addColorStop(1, dark);
  return gr;
}

function drawBase(g: CanvasRenderingContext2D, S: number): void {
  const r = S * 0.44;
  // skirt (side face)
  g.save(); g.translate(0, S * 0.06);
  plate(g, r, 8, Math.PI / 8); g.fillStyle = '#1A2130'; g.fill();
  g.restore();
  plate(g, r, 8, Math.PI / 8); g.fillStyle = metal(g, r, '#5D6878', '#2A3240'); g.fill();
  g.lineWidth = Math.max(1, S * 0.012); g.strokeStyle = '#8A96A8'; g.stroke();
  plate(g, r * 0.78, 8, Math.PI / 8); g.strokeStyle = 'rgba(10,14,22,0.6)'; g.stroke();
  // orange lights on the skirt corners
  g.fillStyle = '#FF9A2E';
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    g.beginPath(); g.arc(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, S * 0.025, 0, TAU); g.fill();
  }
  // collar
  g.beginPath(); g.ellipse(0, -S * 0.05, S * 0.24, S * 0.22, 0, 0, TAU);
  g.fillStyle = '#1C2330'; g.fill(); g.strokeStyle = '#4A5568'; g.stroke();
}

function drawShadow(g: CanvasRenderingContext2D, S: number, weapon: WeaponId, a: number): void {
  const geo = GEOM[weapon];
  g.fillStyle = 'rgba(0,0,0,0.32)';
  g.beginPath(); g.ellipse(S * 0.08, S * 0.06, S * 0.48, S * 0.42, 0, 0, TAU); g.fill();
  g.save(); g.translate(S * 0.16, S * 0.12); g.rotate(a);
  g.fillRect(0, -S * 0.1, geo.len * S, S * 0.2);
  g.restore();
}

function drawHead(g: CanvasRenderingContext2D, S: number, weapon: WeaponId, a: number, secondary: WeaponId | null): void {
  const geo = GEOM[weapon];
  g.translate(0, -PIVOT_H * S);
  g.rotate(a);
  g.lineWidth = Math.max(1, S * 0.012);
  const steel = metal(g, S * 0.4, '#6C7888', '#262E3A');
  // barrels / launch tubes / rails
  if (weapon === 'gunner' || weapon === 'railgun') {
    for (let b = 0; b < geo.barrels; b++) {
      const off = (b - (geo.barrels - 1) / 2) * geo.spread * S;
      g.fillStyle = steel; g.strokeStyle = '#0E131B';
      g.beginPath(); g.rect(0, off - S * 0.035, geo.len * S, S * 0.07); g.fill(); g.stroke();
    }
    if (weapon === 'railgun') {
      g.fillStyle = '#5CE8FF'; g.globalAlpha = 0.85;
      g.fillRect(S * 0.2, -S * 0.02, (geo.len - 0.25) * S, S * 0.04); g.globalAlpha = 1;
    } else {
      g.fillStyle = '#20262F'; g.fillRect(geo.len * S - S * 0.08, -geo.spread * S - S * 0.05, S * 0.08, geo.spread * S * 2 + S * 0.1);
    }
  } else if (weapon === 'cannon') {
    g.fillStyle = steel; g.strokeStyle = '#0E131B';
    g.beginPath(); g.rect(0, -S * 0.09, geo.len * S, S * 0.18); g.fill(); g.stroke();
    g.beginPath(); g.rect(geo.len * S - S * 0.1, -S * 0.12, S * 0.12, S * 0.24); g.fillStyle = '#3A4452'; g.fill(); g.stroke();
  } else if (weapon === 'beam') {
    g.fillStyle = steel; g.strokeStyle = '#0E131B';
    g.beginPath(); g.moveTo(0, -S * 0.1); g.lineTo(geo.len * S, -S * 0.05); g.lineTo(geo.len * S, S * 0.05); g.lineTo(0, S * 0.1); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(geo.len * S, 0, S * 0.03, S * 0.08, 0, 0, TAU); g.fillStyle = '#FFB253'; g.fill();
  } else if (weapon === 'arc') {
    for (let b = 0; b < 3; b++) {
      const off = (b - 1) * geo.spread * S;
      g.fillStyle = steel; g.strokeStyle = '#0E131B';
      g.beginPath(); g.rect(0, off - S * 0.025, geo.len * S, S * 0.05); g.fill(); g.stroke();
      g.fillStyle = '#8CEBFF';
      g.beginPath(); g.arc(geo.len * S, off, S * 0.035, 0, TAU); g.fill();
    }
  } else if (weapon === 'plasma') {
    // a short thick projector: three rose containment coils on the barrel and a glowing emitter at its mouth
    const L = geo.len * S;
    g.fillStyle = steel; g.strokeStyle = '#0E131B';
    g.beginPath(); g.rect(0, -S * 0.075, L, S * 0.15); g.fill(); g.stroke();
    for (let k = 0; k < 3; k++) {
      const x = L * (0.38 + k * 0.17);
      g.fillStyle = '#1A1F2A'; g.fillRect(x - S * 0.03, -S * 0.1, S * 0.06, S * 0.2);
      g.fillStyle = '#FF3A8C'; g.fillRect(x - S * 0.014, -S * 0.095, S * 0.028, S * 0.19);
    }
    g.beginPath(); g.ellipse(L, 0, S * 0.035, S * 0.1, 0, 0, TAU); g.fillStyle = '#2A1420'; g.fill(); g.stroke();
    g.beginPath(); g.arc(L, 0, S * 0.06, 0, TAU); g.fillStyle = '#FF3A8C'; g.fill();
    g.beginPath(); g.arc(L, 0, S * 0.028, 0, TAU); g.fillStyle = '#FFF1F7'; g.fill();
  }
  // body
  const bw = geo.body * S;
  g.fillStyle = metal(g, bw, '#7A8698', '#2C3442'); g.strokeStyle = '#0E131B';
  g.beginPath(); plateRect(g, -bw * 0.8, -bw, bw * 1.8, bw * 2, bw * 0.3); g.fill(); g.stroke();
  if (weapon === 'missile') {
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const x = bw * 0.35 + i * bw * 0.4 - bw * 0.2, y = (j - 1) * bw * 0.55;
      g.fillStyle = '#10151D'; g.beginPath(); g.arc(x + bw * 0.4, y, bw * 0.2, 0, TAU); g.fill();
      g.fillStyle = '#FF8A3A'; g.beginPath(); g.arc(x + bw * 0.4, y, bw * 0.09, 0, TAU); g.fill();
    }
  }
  // light strips
  g.fillStyle = '#5CE8FF'; g.fillRect(-bw * 0.5, -bw * 0.75, bw * 0.9, S * 0.018);
  g.fillStyle = '#FF9A2E'; g.fillRect(-bw * 0.5, bw * 0.7, bw * 0.9, S * 0.018);
  if (secondary && secondary !== weapon) {
    g.fillStyle = '#B054FF';
    g.beginPath(); g.arc(-bw * 0.35, 0, S * 0.05, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(194,124,255,0.8)'; g.lineWidth = Math.max(1, S * 0.02);
    g.beginPath(); g.arc(-bw * 0.35, 0, S * 0.09, 0, TAU); g.stroke();
  }
}

function plateRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: number): void {
  g.moveTo(x + c, y); g.lineTo(x + w - c, y); g.lineTo(x + w, y + c); g.lineTo(x + w, y + h - c);
  g.lineTo(x + w - c, y + h); g.lineTo(x + c, y + h); g.lineTo(x, y + h - c); g.lineTo(x, y + c); g.closePath();
}

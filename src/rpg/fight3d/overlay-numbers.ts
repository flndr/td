// Damage numbers over the 3D board. The merging and the caps are those of the 2D view's numbers
// (src/rpg/view/numbers.ts, kept line for line): one tower's hits into one area join one number for half a second;
// when the list is full a plain hit joins the nearest open number and only a crit or a big hit takes a new place;
// at most 18 numbers (10 in low quality), 36 in the pool. What differs is where a number stands: a fight point and a
// height, projected through the camera each frame, and its rise and size in screen pixels (the size it has in the
// 2D view at 1x, whatever the camera does). Behind the camera, or farther than the set distance, it is not drawn.
import { short } from '../view/numbers';
import { shown } from './overlay-rules';

export { short };
export const N_DMG = 0, N_CRIT = 1, N_GOLD = 2, N_XP = 3, N_LEVEL = 4, N_INFO = 5;

/** Fight point (x, y) at height h (tiles) to CSS px (out[0], out[1]) and depth (out[2], 0 or less: behind). */
export type Project = (x: number, y: number, h: number, out: Float32Array) => void;

class Num {
  kind = 0; enemy = -1; amount = 0; t0 = 0; last = 0; x = 0; y = 0; h = 0; pop = 0; text = ''; textAmt = -1; big = false; live = false; lift = 0; tw = 0; twFor = ''; twFont = '';
}

const MAX = 36;
const MERGE = 0.5;
const LIFE = 0.8;
const FONT = "'Chakra Petch', ui-rounded, system-ui, sans-serif";

export class Numbers3 {
  private list: Num[] = [];
  private pool: Num[] = [];
  private font = '';
  private fontBig = '';
  private fontSmall = '';
  private S = 0;
  private box = new Float32Array(64 * 4);
  private nb = 0;
  private open = new Map<number, Num>();
  private readonly p = new Float32Array(3);
  /** Most numbers alive at once (10 in low quality). */
  max = 18;
  /** Numbers drawn in the last draw (the rest wait, behind the camera, too far, or with no room). */
  drawn = 0;
  constructor() { for (let i = 0; i < MAX + 8; i++) this.pool.push(new Num()); }

  private retire(n: Num): void {
    n.live = false;
    if (n.enemy >= 0 && this.open.get(n.enemy) === n) this.open.delete(n.enemy);
  }

  private take(now: number): Num {
    let n = this.pool.pop();
    if (!n) {
      let k = 0;
      for (let i = 0; i < this.list.length; i++) if (this.list[i].kind !== N_CRIT && this.list[i].kind !== N_LEVEL) { k = i; break; }
      n = this.list.splice(k, 1)[0];
      this.retire(n);
    }
    n.live = true; n.t0 = now; n.last = now; n.pop = now; n.textAmt = -1; n.big = false;
    if (this.list.length >= MAX) { const o = this.list.shift()!; this.retire(o); this.pool.push(o); } n.lift = 0; n.twFor = '';
    this.list.push(n);
    return n;
  }

  /** Damage from one tower into one area (`key`) at fight point (x, y), height h: as numbers.ts damage. */
  damage(key: number, amount: number, crit: boolean, big: boolean, x: number, y: number, h: number, now: number): void {
    if (amount <= 0) return;
    {
      const n = this.open.get(key);
      if (n && n.live && n.enemy === key && (n.kind === N_DMG || n.kind === N_CRIT) && now - n.t0 < MERGE) {
        n.amount += amount; n.last = now;
        if (crit && n.kind !== N_CRIT) n.kind = N_CRIT;
        if (crit || big) { n.pop = now; n.big = n.big || big; }
        return;
      }
    }
    if (this.list.length >= this.max) {
      let best: Num | null = null, bd = 1.2 * 1.2;
      for (const n of this.list) {
        if ((n.kind !== N_DMG && n.kind !== N_CRIT) || now - n.t0 > MERGE) continue;
        const d = (n.x - x) * (n.x - x) + (n.y - y) * (n.y - y);
        if (d < bd) { bd = d; best = n; }
      }
      if (best) { best.amount += amount; best.last = now; if (crit) best.kind = N_CRIT; best.big = best.big || big; return; }
      if (!crit && !big) return;
    }
    const n = this.take(now);
    n.kind = crit ? N_CRIT : N_DMG; n.enemy = key; n.amount = amount; n.x = x; n.y = y; n.h = h; n.big = big;
    this.open.set(key, n);
  }

  pop(kind: number, amount: number, x: number, y: number, h: number, now: number, text = ''): void {
    const n = this.take(now);
    n.kind = kind; n.enemy = -1; n.amount = amount; n.x = x; n.y = y; n.h = h; n.text = text; n.textAmt = text ? amount : -1;
  }

  sweep(now: number): void {
    let j = 0;
    for (let i = 0; i < this.list.length; i++) {
      const n = this.list[i];
      const life = n.kind === N_LEVEL ? 1.6 : n.kind === N_GOLD || n.kind === N_XP ? 1.0 : LIFE + (n.last - n.t0);
      if (now - n.t0 >= life) { this.retire(n); this.pool.push(n); } else this.list[j++] = n;
    }
    this.list.length = j;
  }

  /** Draw in device px: S the 2D view's tile at 1x in device px (the numbers' size unit), k device px per CSS px,
   *  maxDist the far limit (tiles; 0 none). */
  draw(g: CanvasRenderingContext2D, project: Project, S: number, k: number, now: number, maxDist = 0): void {
    if (S !== this.S) {
      this.S = S;
      this.font = `700 ${Math.round(S * 0.3)}px ${FONT}`;
      this.fontBig = `700 ${Math.round(S * 0.42)}px ${FONT}`;
      this.fontSmall = `600 ${Math.round(S * 0.24)}px ${FONT}`;
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    this.nb = 0; this.drawn = 0;
    const p = this.p;
    for (const n of this.list) {
      project(n.x, n.y, n.h, p);
      if (!shown(p[2], maxDist, false)) continue;
      const age = now - n.t0;
      const hold = n.last - n.t0;
      let life: number, rise: number;
      if (n.kind === N_LEVEL) { life = 1.6; rise = 0.55; }
      else if (n.kind === N_GOLD || n.kind === N_XP) { life = 1.0; rise = 0.45; }
      else { life = LIFE + hold; rise = 0.42; }
      const q = Math.max(0, (age - hold) / (life - hold));
      const fade = q > 0.6 ? 1 - (q - 0.6) / 0.4 : 1;
      const popT = Math.max(0, 1 - (now - n.pop) / 0.14);
      let font = this.font, fill = '#FFFFFF', stroke = '#1A0E08', scale = 1;
      let text: string;
      if (n.kind === N_CRIT) { font = this.fontBig; fill = '#FFD34A'; stroke = '#3A1400'; scale = 1 + 0.35 * popT; }
      else if (n.kind === N_DMG) { if (n.big) { font = this.fontBig; fill = '#FFF4E0'; } scale = 1 + (n.big ? 0.3 : 0.18) * popT; }
      else if (n.kind === N_GOLD) { font = this.fontSmall; fill = '#FFD86A'; stroke = '#2A1800'; }
      else if (n.kind === N_XP) { font = this.fontSmall; fill = '#8FF0FF'; stroke = '#05202A'; }
      else if (n.kind === N_LEVEL) { font = this.fontBig; fill = '#FFE58A'; stroke = '#3A2000'; scale = 1 + 0.4 * Math.max(0, 1 - age / 0.2); }
      else { font = this.fontSmall; fill = '#E8F0FF'; stroke = '#081020'; }
      if (n.kind === N_DMG || n.kind === N_CRIT) {
        if (n.textAmt !== n.amount) { n.text = short(n.amount); n.textAmt = n.amount; }
        text = n.text;
      } else if (n.kind === N_GOLD) { if (n.textAmt !== n.amount) { n.text = '+' + short(n.amount); n.textAmt = n.amount; } text = n.text; }
      else if (n.kind === N_XP) { if (n.textAmt !== n.amount) { n.text = '+' + short(n.amount) + ' xp'; n.textAmt = n.amount; } text = n.text; }
      else text = n.text;
      // the 2D view: 0.45 tiles over the point, rising 0.42 tiles; here the same in screen px of its 1x tile
      const X = Math.round(p[0] * k);
      const Y0 = p[1] * k - (0.45 + rise * easeOut(q)) * S;
      g.font = font;
      if (n.twFor !== text || n.twFont !== font) { n.tw = g.measureText(text).width; n.twFor = text; n.twFont = font; }
      const hw = n.tw * scale * 0.5 + 2, hh = (font === this.font ? S * 0.17 : font === this.fontBig ? S * 0.23 : S * 0.14) * scale;
      let want = 0;
      for (let pass = 0; pass < 8; pass++) {
        let moved = false;
        for (let b4 = 0; b4 < this.nb; b4++) {
          const b = b4 * 4, y = Y0 - want;
          if (X + hw > this.box[b] && X - hw < this.box[b + 1] && y + hh > this.box[b + 2] && y - hh < this.box[b + 3]) {
            want = Y0 - (this.box[b + 2] - hh - 1); moved = true;
          }
        }
        if (!moved) break;
      }
      if (want > S * 0.5 && n.kind !== N_LEVEL && n.kind !== N_CRIT) { n.lift = Math.min(n.lift, S * 0.5); continue; }
      n.lift += (want - n.lift) * (n.lift === 0 && age < 0.05 ? 1 : 0.35);
      const Y = Math.round(Y0 - n.lift);
      if (this.nb < 64) { const b = this.nb * 4; this.box[b] = X - hw; this.box[b + 1] = X + hw; this.box[b + 2] = Y - hh; this.box[b + 3] = Y + hh; this.nb++; }
      g.globalAlpha = fade * (n.kind === N_XP ? 0.85 : 1);
      if (scale !== 1) { g.save(); g.translate(X, Y); g.scale(scale, scale); }
      const x = scale !== 1 ? 0 : X, y = scale !== 1 ? 0 : Y;
      g.strokeStyle = stroke; g.lineWidth = Math.max(2, S * (n.kind === N_CRIT || n.kind === N_LEVEL ? 0.075 : 0.06));
      g.strokeText(text, x, y);
      g.fillStyle = fill; g.fillText(text, x, y);
      if (scale !== 1) g.restore();
      this.drawn++;
    }
    g.globalAlpha = 1;
  }

  get count(): number { return this.list.length; }
}

function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }

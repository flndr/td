// Damage numbers. Damage from one tower into one area is merged over half a second, so a crowd shows a few
// growing numbers, not a pile; crits are bigger and gold, hits far above the usual for the wave bigger too; big
// numbers are abbreviated (51.2K). A hard cap (18, 10 in low quality) keeps them from ever hiding the fight.
import type { Cam } from './fx';

export const N_DMG = 0, N_CRIT = 1, N_GOLD = 2, N_XP = 3, N_LEVEL = 4, N_INFO = 5;

class Num {
  kind = 0; enemy = -1; amount = 0; t0 = 0; last = 0; x = 0; y = 0; pop = 0; text = ''; textAmt = -1; big = false; live = false; lift = 0; tw = 0; twFor = ''; twFont = '';
}

const MAX = 36;
const MERGE = 0.5;      // seconds: one tower's hits in one area within this join one number
const LIFE = 0.8;

/** A number for the board: whole numbers only, never a decimal (1234, 51K, 3M). */
export function short(v: number): string {
  const a = Math.abs(v);
  if (a < 10000) return String(Math.max(1, Math.round(a)) * Math.sign(v || 1));
  if (a < 1e6) return Math.round(v / 1e3) + 'K';
  if (a < 1e9) return Math.round(v / 1e6) + 'M';
  if (a < 1e12) return Math.round(v / 1e9) + 'B';
  return Math.round(v / 1e12) + 'T';
}

export class Numbers {
  private list: Num[] = [];
  private pool: Num[] = [];
  private font = '';
  private fontBig = '';
  private fontSmall = '';
  private S = 0;
  private box = new Float32Array(64 * 4);
  private nb = 0;
  constructor() { for (let i = 0; i < MAX + 8; i++) this.pool.push(new Num()); }

  /** The open damage number of each enemy (O(1) merging in a crowd). */
  private open = new Map<number, Num>();
  private retire(n: Num): void {
    n.live = false;
    if (n.enemy >= 0 && this.open.get(n.enemy) === n) this.open.delete(n.enemy);
  }

  private take(now: number): Num {
    let n = this.pool.pop();
    if (!n) {
      // full: drop the oldest non-crit number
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

  /** Most numbers alive at once (the view lowers it in low quality). */
  max = 18;

  /** Damage from one tower into one area (key = tower and a tile-sized cell) joins one number for half a
   *  second; `big` marks a hit far above what is usual at this wave (drawn larger, like a crit). */
  damage(key: number, amount: number, crit: boolean, big: boolean, x: number, y: number, now: number): void {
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
    // full: plain hits join the nearest open number; only a crit or a big hit takes a new place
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
    n.kind = crit ? N_CRIT : N_DMG; n.enemy = key; n.amount = amount; n.x = x; n.y = y; n.big = big;
    this.open.set(key, n);
  }

  pop(kind: number, amount: number, x: number, y: number, now: number, text = ''): void {
    const n = this.take(now);
    n.kind = kind; n.enemy = -1; n.amount = amount; n.x = x; n.y = y; n.text = text; n.textAmt = text ? amount : -1;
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

  draw(g: CanvasRenderingContext2D, c: Cam, now: number): void {
    const S = c.S;
    if (S !== this.S) {
      this.S = S;
      const f = "'Chakra Petch', ui-rounded, system-ui, sans-serif";
      this.font = `700 ${Math.round(S * 0.3)}px ${f}`;
      this.fontBig = `700 ${Math.round(S * 0.42)}px ${f}`;
      this.fontSmall = `600 ${Math.round(S * 0.24)}px ${f}`;
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round';
    this.nb = 0;
    for (const n of this.list) {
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
      const X = Math.round(c.ox + n.x * S);
      const Y0 = c.oy + (n.y - 0.45 - rise * easeOut(q)) * S;
      g.font = font;
      // keep clear of the numbers already placed: stack upward instead of piling
      if (n.twFor !== text || n.twFont !== font) { n.tw = g.measureText(text).width; n.twFor = text; n.twFont = font; }
      const hw = n.tw * scale * 0.5 + 2, hh = (font === this.font ? S * 0.17 : font === this.fontBig ? S * 0.23 : S * 0.14) * scale;
      let want = 0;
      for (let pass = 0; pass < 8; pass++) {
        let moved = false;
        for (let k = 0; k < this.nb; k++) {
          const b = k * 4, y = Y0 - want;
          if (X + hw > this.box[b] && X - hw < this.box[b + 1] && y + hh > this.box[b + 2] && y - hh < this.box[b + 3]) {
            want = Y0 - (this.box[b + 2] - hh - 1); moved = true;
          }
        }
        if (!moved) break;
      }
      // no room near its enemy: this number waits (merges on) rather than pile up a ladder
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
    }
    g.globalAlpha = 1;
  }

  get count(): number { return this.list.length; }
}

function easeOut(t: number): number { return 1 - (1 - t) * (1 - t); }

// The overlay's rules that need no canvas (tested under bun): which enemies carry a bar in a crowd, what is left out
// behind the camera or too far from it, and the running "usual hit" that makes a number big. They are the 2D view's
// rules (src/rpg/view/view.ts drawBars, markFront, noteHit, relOf), kept as they are.
import type { EnemyView } from '../sim';

/** Alive enemies above which the board counts as a crowd for the bars and the element lines (view.ts: 40). */
export const CROWD_BARS = 40;
/** Alive enemies above which the enhanced tier's chips are left out (enemies.ts drawMarks: 120). */
export const CROWD_TIER = 120;
/** Ordinary enemies that keep a bar in a crowd: the most advanced ones (view.ts markFront: 6). */
export const FRONT_N = 6;

/** The FRONT_N most advanced damaged ordinary enemies (a partial selection, no sort, no allocation): view.ts
 *  markFront and isFront, unchanged. */
export class Front {
  readonly ids = new Int32Array(FRONT_N);
  private readonly d = new Float32Array(FRONT_N);
  mark(es: readonly EnemyView[]): void {
    this.ids.fill(-1); this.d.fill(-1);
    for (const e of es) {
      if (!e.alive || e.rank !== 'normal' || e.hp >= e.maxHp) continue;
      let k = -1, lo = Infinity;
      for (let i = 0; i < FRONT_N; i++) if (this.d[i] < lo) { lo = this.d[i]; k = i; }
      if (e.d > lo) { this.d[k] = e.d; this.ids[k] = e.id; }
    }
  }
  has(id: number): boolean { for (let i = 0; i < FRONT_N; i++) if (this.ids[i] === id) return true; return false; }
}

/** Living enemies. */
export function aliveCount(es: readonly EnemyView[]): number { let n = 0; for (const e of es) if (e.alive) n++; return n; }

/** Whether an enemy gets its bar this frame (view.ts drawBars): only damaged ones, and the boss and champions
 *  always; in a crowd, of the ordinary ones only the front ones. */
export function barWanted(e: EnemyView, crowd: boolean, front: Front): boolean {
  if (!e.alive) return false;
  const boss = e.rank === 'boss', champ = e.rank === 'champion';
  const hurt = e.hp < e.maxHp - 1e-6 || (e.maxShield > 0 && e.shield < e.maxShield);
  if (!hurt && !boss && !champ) return false;
  if (crowd && e.rank === 'normal' && !front.has(e.id)) return false;
  return true;
}

/** Whether a point at view depth `depth` (tiles along the camera's view; 0 or less: behind it) is drawn. `maxDist`
 *  (tiles, 0 or Infinity: no limit) leaves out what is farther, except what is `keep` (the boss). */
export function shown(depth: number, maxDist: number, keep: boolean): boolean {
  if (!(depth > 0)) return false;
  if (keep || !(maxDist > 0) || maxDist === Infinity) return true;
  return depth <= maxDist;
}

/** What a hit usually deals at this wave (running mean of log damage), as view.ts noteHit and relOf. */
export class HitScale {
  private log = Math.log(50);
  private n = 0;
  /** Records a hit; its damage relative to what is usual at this wave (1 = usual). */
  note(amount: number): number {
    const l = Math.log(Math.max(1e-3, amount));
    if (this.n < 40) { this.log = (this.log * this.n + l) / (this.n + 1); this.n++; }
    else this.log += (l - this.log) * 0.004;
    return Math.exp(l - this.log);
  }
  /** A hit's damage relative to what is usual, not recorded (damage over time, zones, links, elements). */
  rel(amount: number): number { return Math.exp(Math.log(Math.max(1e-3, amount)) - this.log); }
}

/** The merge key of a damage number: one tower into one tile-sized cell (events.ts). */
export function numberKey(tower: number, x: number, y: number): number {
  return (tower + 1) * 4096 + (Math.floor(x) & 63) * 64 + (Math.floor(y + 1) & 63);
}

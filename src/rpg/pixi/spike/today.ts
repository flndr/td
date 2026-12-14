// Drawing A, "Today": the game's own board view (src/rpg/view, createBoardView, as the game uses it) on a 2D canvas,
// unchanged. Its effects setting is the page's Effects switch: "As today" the game's "Standard", "Richer" the
// game's "Richer" (src/rpg/view/rich.ts). The page only sets its highest pixel ratio (its own maxDpr option), zooms it with its own camera and
// counts the canvas calls it makes (drawImage, fill, stroke, fillRect, strokeRect, fillText: one counter each,
// wrapped on this canvas's context; the counting itself costs well under a microsecond a call).
import { createBoardView, type BoardView } from '../../view/index';
import type { Fight } from '../../view/view';

const COUNTED = ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'fillText'] as const;
const TAU = Math.PI * 2;

export class TodayDrawing {
  view: BoardView | null = null;
  calls = 0;
  pictures = 0;
  /** Pictures drawn additively ('lighter'): the light. */
  additive = 0;
  private callsNow = 0;
  private picsNow = 0;
  private addsNow = 0;
  private wrapped = false;
  ratio = 2;
  zoom = 1;
  /** The game's effects setting drawn: 'rich' ("Richer") or 'full' ("Standard"). */
  effects: 'rich' | 'full' = 'full';
  private errSum = 0; private errMax = 0; private errN = 0;
  constructor(readonly canvas: HTMLCanvasElement) {}

  /** A new view of the fight at this highest pixel ratio. */
  make(fight: Fight, ratio: number, zoom: number): void {
    this.view?.destroy();
    this.ratio = ratio;
    this.view = createBoardView(this.canvas, fight, { maxDpr: ratio, effects: this.effects });
    this.wrap();
    this.view.resize();
    this.setZoom(zoom);
  }
  /** The game's effects setting: richer or as the game draws by default. */
  setEffects(richer: boolean): void { this.effects = richer ? 'rich' : 'full'; this.view?.effects(this.effects); }
  /** Swaps the fight object it reads (the crowd wrapper); its event reader stays. */
  setView(fight: Fight): void { if (this.view) (this.view.raw() as { fight: Fight }).fight = fight; }
  /** Drops events queued while this drawing was hidden. */
  skipEvents(): void { (this.view?.raw() as { reader?: { drain(): unknown } } | undefined)?.reader?.drain(); }

  setZoom(z: number): void {
    this.zoom = z;
    const v = this.view;
    if (!v) return;
    if (z <= 1) { v.resetZoom(false); return; }
    const r = this.canvas.getBoundingClientRect();
    v.zoomAt(r.left + r.width / 2, r.top + r.height / 2, z, false);
  }

  private wrap(): void {
    if (this.wrapped) return;
    const g = this.canvas.getContext('2d') as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const k of COUNTED) {
      const orig = g[k];
      if (k === 'drawImage') g[k] = (...a: unknown[]) => { this.callsNow++; this.picsNow++; if ((g as unknown as CanvasRenderingContext2D).globalCompositeOperation === 'lighter') this.addsNow++; return orig.apply(g, a); };
      else g[k] = (...a: unknown[]) => { this.callsNow++; return orig.apply(g, a); };
    }
    this.wrapped = true;
  }

  draw(dt: number): void {
    if (!this.view) return;
    this.callsNow = 0; this.picsNow = 0; this.addsNow = 0;
    this.view.draw(dt);
    this.calls = this.callsNow; this.pictures = this.picsNow; this.additive = this.addsNow;
  }

  /** After a step: how far each drawn barrel (its facing, after the lag) is off the tower's angle when it fires. */
  noteBarrels(fight: Fight): void {
    const v = this.view?.raw() as { tvs?: Map<number, { f: number }> } | undefined;
    if (!v?.tvs) return;
    for (const t of fight.towers) {
      if (t.recoil < 0.93) continue;
      const tv = v.tvs.get(t.id);
      if (!tv) continue;
      const err = Math.abs(((t.angle - (tv.f / 16) * TAU) % TAU + TAU + Math.PI) % TAU - Math.PI);
      this.errSum += err; this.errN++; if (err > this.errMax) this.errMax = err;
    }
  }
  barrels(): { mean: number; max: number; n: number } {
    return { mean: this.errN ? Math.round(((this.errSum / this.errN) * 180) / Math.PI * 10) / 10 : 0, max: Math.round((this.errMax * 180) / Math.PI * 10) / 10, n: this.errN };
  }
  resetBarrelStats(): void { this.errSum = 0; this.errMax = 0; this.errN = 0; }

  /** Pictures still loading (the view's own loader). */
  pending(): number { return (this.view?.raw() as { images?: { pending?: number } } | undefined)?.images?.pending ?? 0; }
  info(): { dpr: number; S: number; W: number; H: number; enemies: number; particles: number; fx: number; rich: unknown } | null {
    if (!this.view) return null;
    const i = this.view.info();
    const r = (this.view.raw() as { richer?: { info(): unknown } }).richer;
    return { dpr: i.dpr, S: i.S, W: this.canvas.width, H: this.canvas.height, enemies: i.enemies, particles: i.particles, fx: i.fx, rich: r ? r.info() : null };
  }
  destroy(): void { this.view?.destroy(); this.view = null; }
}

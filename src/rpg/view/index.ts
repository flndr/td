// The tower RPG's board renderer. The game's interface uses exactly this.
//   const view = createBoardView(canvas, fight);
//   each animation frame: fight.frame(dt); view.draw(dt);   (draw drains the fight's events itself, once)
import type { WeaponId } from '../contract';
import { View, type BoardViewOptions, type Fight, type GhostSpec, type ViewInfo } from './view';
import type { MarkNeeds, MarksSource } from './marks';
import type { AimReport } from './aim';
import { canvasOwner } from './atlas';

export type { AimReport, BoardViewOptions, Fight, GhostSpec, MarkNeeds, MarksSource, ViewInfo };

export interface BoardView {
  /** Once per animation frame, AFTER the fight has stepped. Drains the fight's events (exactly once). */
  draw(realSeconds: number): void;
  /** Fit the board into the canvas's CSS box at the device pixel ratio (up to 3), whole board visible, centred. */
  resize(): void;
  tileAt(clientX: number, clientY: number): { c: number; r: number } | null;
  /** A point on the screen in board coordinates (tiles; may lie outside the board): for dragging a tower. */
  pointAt(clientX: number, clientY: number): { x: number; y: number };
  /** A tower's id under the point (generous touch area), or null. */
  towerAt(clientX: number, clientY: number): number | null;
  /** Range ring, targeting line, the tower lifted out a little. */
  select(towerId: number | null): void;
  /** The placement preview; `lane` (default true): the lane inside the ring lit in gold. */
  ghost(g: { weapon: WeaponId; c: number; r: number; ok: boolean; range: number; lane?: boolean } | null): void;
  /** The marks' source (CARD's towerNeeds); null: the gold tab from pointsFree only. */
  marks(source: MarksSource | null): void;
  /** Lift the picture so that `tower` shows above a sheet whose top edge is at client y coverTop (at most maxPx);
   *  null: back to 0. Slides in about 220 ms; worked out again every frame. */
  liftFor(tower: number | null, coverTop?: number, maxPx?: number): void;
  /** The lift now in CSS px. */
  lifted(): number;
  /** Board position (tiles) to client CSS px: the inverse of pointAt (zoom, pan, lift). */
  clientOf(x: number, y: number): { x: number; y: number };
  /** CSS px per tile now (zoom included). */
  tilePx(): number;
  /** Lane tiles inside a ring of `range` tiles round pad (c, r), rounded. */
  reach(c: number, r: number, range: number): number;
  /** Light every free build pad without a ghost (choosing a weapon, moving a tower); a ghost lights them too. */
  buildMarks(on: boolean): void;
  quality(level: 'high' | 'low'): void;
  /** The effects setting, apart from the simulation: 'rich' (the richer effects: glowing tower lights, soft shadows,
   *  halos, flashes, fading deaths; ./rich.ts), 'full' (default here; "Standard" to the player) or 'reduced' (fewer
   *  particles, simpler zones, no accents on shots). Switchable at any time; the view also thins itself under load. */
  effects(level: 'rich' | 'full' | 'reduced'): void;
  /** The enemy the player tapped (its element marks are shown whatever its rank), null for none. */
  tapEnemy(enemyId: number | null): void;
  /** The living enemy under the point (a generous touch area, the nearest wins), or null: for the enemy card. */
  enemyAt(clientX: number, clientY: number): number | null;
  destroy(): void;
  /** The camera's zoom: 1 the whole board (as always), up to 2. */
  zoom(): number;
  /** Zoom to z (clamped to 1..2) about a client point, at once or animated (double-tap). */
  zoomAt(clientX: number, clientY: number, z: number, animate?: boolean): void;
  /** Multiply the zoom about a client point (pinch, mouse wheel). */
  zoomBy(factor: number, clientX: number, clientY: number): void;
  /** Move the board's picture by client pixels (a one-finger or mouse drag while zoomed, edge scrolling). */
  panBy(dx: number, dy: number): void;
  /** Back to the whole board. */
  resetZoom(animate?: boolean): void;
  /** The boss on the board, or else the strongest champion, for the shell's bar at the top; null when none. */
  boss(): { id: number; kind: string; rank: 'boss' | 'champion'; name: string; health: number; max: number; shield: number; maxShield: number } | null;
  /** Counts for diagnostics (dev page). */
  info(): ViewInfo;
  /** Dev: the view object itself (dev page and measuring tools only). */
  raw(): unknown;
  /** Dev: start (true) or stop measuring milliseconds per drawing stage; returns the running sums. */
  profile(on: boolean): Float64Array | null;
  /** QA: the angle in degrees between each drawn barrel and its shot's line since the last call (every shot at its
   *  first sight; `held`: the standing lines from towers every frame; `switched`: the shots of the first 0.3 s after
   *  a tower changed target; apart: `near`, shots at a point under the barrel, `side`, the side shots of a fan, and
   *  `multi`, an earlier tick's shot in the frame of a newer one at another aim, at a high game speed),
   *  worst and mean, also by look; `laid`: the most a shot's end was moved across onto its barrel's line, tiles. */
  aim(): AimReport & { laid: number; held: AimReport; switched: AimReport; near: AimReport; side: AimReport; multi: AimReport; old: boolean };
  /** QA: draw the barrels as before the fix ('old': lagging, 16 facings, shots bent in; also ?barrels=16 in a QA
   *  build) or as now ('new'); returns the mode now. */
  barrels(mode?: 'old' | 'new'): 'old' | 'new';
}

export function createBoardView(canvas: HTMLCanvasElement, fight: Fight, opts?: BoardViewOptions): BoardView {
  const v = new View(canvas, fight, opts);
  // the canvases made while the view is made, sized or drawn are its own: it empties them when it goes (./atlas.ts)
  const own = <T>(f: () => T): T => { const was = canvasOwner(v.owned); try { return f(); } finally { canvasOwner(was); } };
  if (opts?.quality) own(() => v.quality(opts.quality!));
  return {
    draw: (s) => own(() => v.draw(s)),
    resize: () => own(() => v.resize()),
    tileAt: (x, y) => v.tileAt(x, y),
    pointAt: (x, y) => v.pointAt(x, y),
    towerAt: (x, y) => v.towerAt(x, y),
    select: (id) => v.select(id),
    ghost: (g) => v.ghost(g),
    buildMarks: (on) => v.buildMarks(on),
    marks: (src) => v.marks(src),
    liftFor: (t, top, max) => v.liftFor(t, top, max),
    lifted: () => v.lifted(),
    clientOf: (x, y) => v.clientOf(x, y),
    tilePx: () => v.tilePx(),
    reach: (c, r, range) => v.reach(c, r, range),
    quality: (q) => v.quality(q),
    effects: (q) => v.el.setQuality(q),
    tapEnemy: (id) => { v.el.tapped = id ?? -1; },
    enemyAt: (x, y) => v.enemyAt(x, y),
    destroy: () => v.destroy(),
    zoom: () => v.zoom,
    zoomAt: (x, y, z, a) => v.zoomAt(x, y, z, a),
    zoomBy: (f, x, y) => v.zoomBy(f, x, y),
    panBy: (dx, dy) => v.panBy(dx, dy),
    resetZoom: (a) => v.resetZoom(a),
    info: () => v.info(),
    boss: () => v.boss(),
    raw: () => v,
    aim: () => v.aimReport(),
    barrels: (mode) => { if (mode) v.oldBarrels = mode === 'old'; return v.oldBarrels ? 'old' : 'new'; },
    profile: (on) => { if (on && !v.prof) v.prof = new Float64Array(24); if (!on) v.prof = null; return v.prof; },
  };
}

// The page's controller: one late fight, two drawings of it (A "Today": the game's 2D board view; B "Pixi"), the
// frame loop, the switches, the read-out and the measured runs. The page (./main.tsx) only shows it.
import { signal } from '@preact/signals';
import type { Fight } from '../../view/view';
import { createLateFight, Crowd, LATE_SPEED, LATE_WAVE, type LateFight } from './fight';
import { Frames, ms, summarise, type FrameRec, type RunStats } from './measure';
import { PixiDrawing } from './pixi/drawing';
import { TodayDrawing } from './today';

export type DrawingId = 'today' | 'pixi';
export type Sharp = 'auto' | 1 | 2 | 3;

export interface Settings { drawing: DrawingId; richer: boolean; turned: boolean; mult: 1 | 2 | 3; sharp: Sharp; zoom: 1 | 2; paused: boolean }

export interface RunRow { label: string; drawing: DrawingId; richer: boolean; ratio: number; mult: number; enemies: number; stats: RunStats; pics?: string | null }

const dpr = (): number => Math.max(1, Math.min(3, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1));

export class Spike {
  readonly settings = signal<Settings>({ drawing: 'today', richer: true, turned: false, mult: 1, sharp: 'auto', zoom: 1, paused: false });
  readonly readout = signal<string[]>(['Setting up the fight…']);
  readonly status = signal<string>('');
  readonly runs = signal<RunRow[]>([]);
  readonly busy = signal<string>('');
  lf!: LateFight;
  crowd!: Crowd;
  today!: TodayDrawing;
  pixi!: PixiDrawing;
  private frames = new Frames();
  private last = 0;
  private fixedDt = false;
  /** While a measured run is set up: set() makes no view (newFight makes the one the run needs, once). */
  private holdViews = false;
  private recording: FrameRec[] | null = null;
  private lastSprites = 0; private lastCalls = 0; private lastAdds = 0;
  error = '';

  constructor(readonly canvasA: HTMLCanvasElement, readonly canvasB: HTMLCanvasElement) {}

  /** The pixel ratio a setting gives on this device: auto is 2 for the whole board and the device's own zoomed in. */
  ratioOf(s: Settings): number {
    const d = dpr();
    if (s.sharp === 'auto') return s.zoom > 1 ? d : Math.min(2, d);
    return Math.min(s.sharp, d);
  }

  async start(): Promise<void> {
    this.pixi = new PixiDrawing(this.canvasB);
    await this.pixi.init();
    this.today = new TodayDrawing(this.canvasA);
    this.today.effects = this.settings.value.richer ? 'rich' : 'full';
    this.newFight();
    this.apply();
    this.last = performance.now();
    const loop = (t: number): void => { requestAnimationFrame(loop); this.tick(t); };
    requestAnimationFrame(loop);
    setInterval(() => this.updateReadout(), 250);
  }

  /** The same fight from the start: same seed, same towers, same moment of wave 92. */
  newFight(): void {
    this.lf = createLateFight();
    this.crowd = new Crowd(this.lf.fight);
    const s = this.settings.value;
    this.crowd.extra = s.mult - 1;
    this.crowd.refresh();
    const view = this.fightView();
    // only the drawing on the screen holds its pictures (each is a few hundred megabytes at 3 device pixels: both
    // at once, and a new set for every measured run, is more than a phone gives a page)
    if (s.drawing === 'today') this.today.make(view, this.ratioOf(s), s.zoom); else this.today.destroy();
    this.pixi.setFight(view);
    if (s.drawing === 'pixi') this.pixi.layout(this.ratioOf(s), s.zoom); else this.pixi.dropArt();
  }

  private fightView(): Fight { return (this.settings.value.mult > 1 ? this.crowd.view : this.lf.fight) as unknown as Fight; }

  set(p: Partial<Settings>): void {
    const old = this.settings.value;
    const s = { ...old, ...p };
    this.settings.value = s;
    if (s.mult !== old.mult) { this.crowd.extra = s.mult - 1; this.crowd.refresh(); const v = this.fightView(); this.today.setView(v); this.pixi.setView(v); }
    if (s.drawing !== 'today') this.today.destroy();
    else if (!this.holdViews) {
      if (!this.today.made || this.ratioOf(s) !== this.ratioOf(old)) this.today.make(this.fightView(), this.ratioOf(s), s.zoom);
      else if (s.zoom !== old.zoom) this.today.setZoom(s.zoom);
    }
    if (s.drawing !== old.drawing) { if (s.drawing === 'today') { this.today.skipEvents(); this.pixi.dropArt(); } else this.pixi.skipEvents(); this.frames.clear(); }
    if (s.turned !== old.turned || s.richer !== old.richer) this.pixi.resetBarrelStats();
    this.apply();
  }

  private apply(): void {
    const s = this.settings.value;
    this.canvasA.style.visibility = s.drawing === 'today' ? 'visible' : 'hidden';
    this.canvasB.style.visibility = s.drawing === 'pixi' ? 'visible' : 'hidden';
    this.pixi.opts = { richer: s.richer, turned: s.turned };
    // the Effects switch acts on both drawings: Today draws the game's own "Richer" setting
    this.today.setEffects(s.richer);
    if (s.drawing === 'pixi') this.pixi.layout(this.ratioOf(s), s.zoom);
    // a paused frame is drawn again at once so the switch shows the same moment
    this.drawOnce(0);
  }

  private drawOnce(dt: number): number {
    const s = this.settings.value;
    const t0 = performance.now();
    if (s.drawing === 'today') { this.today.draw(dt); this.today.noteBarrels(); this.lastSprites = this.today.pictures; this.lastCalls = this.today.calls; this.lastAdds = this.today.additive; }
    else { this.pixi.draw(dt); const i = this.pixi.info(); this.lastSprites = i.sprites; this.lastCalls = i.drawCalls; this.lastAdds = 0; }
    return performance.now() - t0;
  }

  private tick(t: number): void {
    const gap = t - this.last;
    this.last = t;
    const s = this.settings.value;
    let fightMs = 0;
    const dt = this.fixedDt ? 1 / 60 : Math.min(0.1, gap / 1000);
    if (!s.paused) {
      const t0 = performance.now();
      try { this.lf.step(dt); if (s.mult > 1) this.crowd.refresh(); } catch (e) { this.error = String(e); }
      fightMs = performance.now() - t0;
    }
    let drawMs = 0;
    try { drawMs = this.drawOnce(s.paused ? 0 : dt); } catch (e) { this.error = String(e && (e as Error).stack || e); }
    const rec = { t, gap, fight: fightMs, draw: drawMs, sprites: this.lastSprites, calls: this.lastCalls, adds: this.lastAdds };
    this.frames.push(rec);
    this.recording?.push(rec);
  }

  /** What each drawing really uses now. */
  sizes(): { today: string; pixi: string } {
    const a = this.today.info(), b = this.pixi;
    return {
      today: a ? `pixel ratio ${a.dpr}, canvas ${a.W} x ${a.H}, tile ${a.S} px` : 'not made',
      pixi: `pixel ratio ${b.ratio}, canvas ${b.W} x ${b.H}, tile ${Math.round(b.S)} px`,
    };
  }

  private updateReadout(): void {
    const s = this.settings.value, f = this.frames.now(performance.now());
    const fight = this.lf.fight;
    const drawn = this.fightView().enemies.reduce((n, e) => n + (e.alive ? 1 : 0), 0);
    const pi = this.pixi.info(), sz = this.sizes();
    const name = s.drawing === 'today' ? 'Today, 2D canvas' : `Pixi, ${pi.renderer.split(',')[0] || 'WebGL'}`;
    void sz;
    const ta = this.today.info();
    const lines = [
      `${name}, effects ${s.richer ? 'richer' : 'as today'}${s.drawing === 'pixi' ? `, barrels ${s.turned ? 'turned' : '16 pictures'}` : ''}${s.paused ? ', paused' : ''}`,
      `Frames a second ${f.fps}, slowest frame ${ms(f.slowest)} ms`,
      `JavaScript a frame: fight ${ms(f.fight)} ms, drawing ${ms(f.draw)} ms`,
      s.drawing === 'today' ? `${Math.round(f.sprites)} pictures (${Math.round(f.adds)} added as light), ${Math.round(f.calls)} canvas calls` :  `${Math.round(f.sprites)} sprites, ${Math.round(f.calls)} draw calls, ${pi.textures} textures`,
      `Pixel ratio: ${s.drawing === 'today' ? `Today ${ta ? ta.dpr : '?'}x` : `Pixi ${this.pixi.ratio}x`} (device ${dpr()}x)`,
      `Enemies ${this.lf.alive}${s.mult > 1 ? ` (drawn ${drawn})` : ''}, wave ${fight.wave}`,
    ];
    if (ta && s.drawing === 'today') lines.push(`Pictures held by this drawing: ${ta.heldMB} MB`);
    const rp = this.richPics();
    if (rp) lines.push(rp);
    if (this.error) lines.push(`Error: ${this.error.split('\n')[0]}`);
    this.readout.value = lines;
  }

  /** Today's richer pictures since its view began: made, pixel reads, art pages copied from the graphics chip. */
  richPics(): string | null {
    const r = this.today.info()?.rich as { pictures?: number; reads?: number; copies?: number; glows?: number; made?: number; enemyShadows?: number; late?: number; makeMs?: number; msBy?: string; worstFrameMs?: number; busyFrames?: number; doneAtFrame?: number; remade?: number } | null | undefined;
    if (!r || r.pictures === undefined) return null;
    return `Richer pictures made ${r.pictures + (r.made ?? 0) + (r.enemyShadows ?? 0)} (lights and soft shadows ${r.pictures}, tower glows ${r.made ?? 0}, enemy shadows ${r.enemyShadows ?? 0}), pixel reads ${r.reads}, read back from the graphics chip ${r.copies} times, asked for before it was ready ${r.late ?? 0} times, making took ${r.makeMs ?? 0} ms in all (${r.msBy ?? '?'} ms: drawing the art and reading it / the facings / cutting and packing) over ${r.busyFrames ?? 0} frames, at most ${r.worstFrameMs ?? 0} ms in one frame, all made by frame ${r.doneAtFrame ?? 0}, pages emptied ${r.remade ?? 0} times`;
  }

  /** The numbers to copy: the read-out, the device, the measured runs. */
  text(): string {
    const nav = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const sc = typeof screen !== 'undefined' ? `${screen.width} x ${screen.height} at ${dpr()}` : '';
    const pi = this.pixi.info(), tb = this.today.barrels();
    const out = [
      `BFG: the late fight drawn two ways (${__SPIKE_BUILT__})`,
      `Device: ${nav}`,
      `Screen: ${sc}; renderer: ${pi.renderer}`,
      `Fight: ${this.lf.placed} towers, wave ${LATE_WAVE} at speed ${LATE_SPEED}, same seed every run`,
      '',
      'Now:',
      ...this.readout.value,
      `Today: ${this.sizes().today}; Pixi: ${this.sizes().pixi}`,
      `Barrel off the shot when firing: Today mean ${tb.mean} deg, most ${tb.max} deg (${tb.n} shots); Pixi mean ${pi.barrelErrDeg.mean} deg, most ${pi.barrelErrDeg.max} deg (${pi.barrelErrDeg.n} shots)`,
      `Pixi pictures: ${pi.pages} pages (${pi.pageMB} MB on the graphics chip), made in ${pi.buildMs} ms`,
    ];
    const runs = this.runs.value;
    if (runs.length) {
      out.push('', `Measured runs (each from the same start, the same ${Math.round(5 * 60)} frames of fight at 1/60 s a frame; enemies: mean drawn):`);
      out.push('drawing | ratio | enemies | frames a second | frame p50/p95/slowest ms | JS fight ms | JS drawing ms (p95) | sprites | calls | pictures added as light (Today)');
      for (const r of runs) {
        const x = r.stats;
        out.push(`${r.label} | ${r.ratio}x | ${r.enemies} | ${x.fps.toFixed(1)} | ${ms(x.p50)}/${ms(x.p95)}/${ms(x.slowest)} | ${ms(x.fight)} | ${ms(x.draw)} (${ms(x.draw95)}) | ${Math.round(x.sprites)} | ${Math.round(x.calls)} | ${r.drawing === 'today' ? Math.round(x.adds) : '-'}`);
      }
      for (const r of runs) if (r.pics) out.push(`${r.label}, at the end of its run: ${r.pics}`);
    }
    return out.join('\n');
  }

  /** The measured runs: each from the same start of the fight, warmed up, then `secs` of frames recorded. */
  /** Measured runs, one after the other from the same start of the fight. 'game' (the button): the game's drawing
   *  with standard and with richer effects, as fought and with three times the enemies (four runs). 'all': those
   *  and Today at 2x and the three Pixi rows (twelve runs). 'quick': 'all' as fought only. */
  async measure(secs = 5, which: 'game' | 'all' | 'quick' = 'game'): Promise<void> {
    if (this.busy.value) return;
    const keep = this.settings.value;
    const d = dpr();
    const plan: { label: string; s: Partial<Settings> }[] = [];
    for (const mult of which === 'quick' ? [1] as const : [1, 3] as const) {
      plan.push({ label: `Today at ${d}x, standard effects`, s: { drawing: 'today', sharp: d as Sharp, richer: false, mult } });
      plan.push({ label: `Today at ${d}x, richer (the game's new default)`, s: { drawing: 'today', sharp: d as Sharp, richer: true, mult } });
      if (which === 'game') continue;
      if (d > 2) plan.push({ label: 'Today at 2x', s: { drawing: 'today', sharp: 2, richer: false, mult } });
      plan.push({ label: 'Pixi at 2x, effects as today', s: { drawing: 'pixi', sharp: 2, richer: false, mult } });
      plan.push({ label: 'Pixi at 2x, richer effects', s: { drawing: 'pixi', sharp: 2, richer: true, mult } });
      if (d > 2 && which === 'all') plan.push({ label: `Pixi at ${d}x, effects as today`, s: { drawing: 'pixi', sharp: d as Sharp, richer: false, mult } });
    }
    const rows: RunRow[] = [];
    let aliveMean = 0;
    this.runs.value = [];
    try {
      for (let i = 0; i < plan.length; i++) {
        const p = plan[i];
        this.busy.value = `Run ${i + 1} of ${plan.length}: ${p.label}${p.s.mult === 3 ? ', three times the enemies' : ''}`;
        this.holdViews = true;
        try { this.set({ ...p.s, zoom: 1, paused: true, turned: false }); } finally { this.holdViews = false; }
        this.newFight();
        this.apply();
        // warm up: every picture in, the drawing settled (the fight held still)
        const t0 = performance.now();
        for (let k = 0; ; k++) {
          await frame();
          const pending = this.settings.value.drawing === 'today' ? this.today.pending() : this.pixi.pics.pending;
          if ((pending === 0 && k > 30) || performance.now() - t0 > 20000) break;
        }
        this.fixedDt = true;
        this.recording = [];
        this.set({ paused: false });
        // the same number of frames for every drawing: each draws exactly the same states of the fight
        const n = Math.round(secs * 60), cap = performance.now() + 90000;
        let alive = 0;
        for (let k = 0; k < n && performance.now() < cap; k++) { await frame(); alive += this.fightView().enemies.reduce((m, e) => m + (e.alive ? 1 : 0), 0); }
        aliveMean = alive / n;
        const recs = this.recording;
        this.recording = null;
        this.fixedDt = false;
        this.set({ paused: true });
        rows.push({ label: p.label, drawing: p.s.drawing!, richer: !!p.s.richer, ratio: this.ratioOf(this.settings.value), mult: p.s.mult ?? 1, enemies: Math.round(aliveMean), stats: summarise(recs.slice(1)), pics: p.s.drawing === 'today' ? [`pictures held ${this.today.info()?.heldMB ?? 0} MB`, p.s.richer ? this.richPics() : null].filter(Boolean).join('; ') : null });
        this.runs.value = rows.slice();
      }
    } finally {
      this.fixedDt = false; this.recording = null;
      this.busy.value = '';
      this.holdViews = true;
      try { this.set({ ...keep, paused: false }); } finally { this.holdViews = false; }
      this.newFight();
      this.apply();
    }
  }

  /** For checks: the read-out and the state as plain data. */
  info(): Record<string, unknown> {
    const f = this.frames.now(performance.now());
    return {
      settings: this.settings.value, readout: this.readout.value, frame: f, sizes: this.sizes(),
      today: { ...this.today.info(), calls: this.today.calls, pictures: this.today.pictures, additive: this.today.additive, effects: this.today.effects, pending: this.today.pending(), barrels: this.today.barrels() },
      pixi: this.pixi.info(), alive: this.lf.alive, wave: this.lf.fight.wave, problems: this.lf.problems, runs: this.runs.value, error: this.error,
    };
  }
}

declare const __SPIKE_BUILT__: string;
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));

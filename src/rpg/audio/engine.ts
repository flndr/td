// The Web Audio side: the mixing graph (buses, stereo positions, held beds, the master chain that keeps a full
// board from clipping) and the realtime engine around one AudioContext (made in a touch, resumed when it is
// suspended or interrupted, suspended while the page is hidden). The graph also runs in an OfflineAudioContext
// for measuring (the dev page).
import { BED_FIELD, BED_GATLING, BED_HUM, type Backend } from './director';
import { ID, renderRate, renderSound, SOUNDS } from './recipes';

/** Stereo positions are snapped to five fixed panners per bus (no panner node per voice). */
const PANS = [-0.7, -0.35, 0, 0.35, 0.7];
/** Master gain at full volume (before the compressor's own make-up). */
const MASTER = 0.9;
/** Level stages kept per lane (a voice takes a free one: no node made per voice but its source). */
const POOL = 6;

type AC = typeof AudioContext;

export function audioContextClass(): AC | null {
  const w = (typeof window !== 'undefined' ? window : globalThis) as unknown as { AudioContext?: AC; webkitAudioContext?: AC };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ended(this: AudioScheduledSourceNode): void { this.disconnect(); }

/** The mixing graph on any context. */
export class Graph implements Backend {
  readonly ctx: BaseAudioContext;
  private readonly master: GainNode;
  private readonly weapon: GainNode;
  private readonly event: GainNode;
  private readonly ui: GainNode;
  private readonly wPans: AudioNode[];
  private readonly ePans: AudioNode[];
  /** Per lane (weapon pans 0-4, event pans 5-9, interface 10): level stages reused by the voices. */
  private readonly pool: GainNode[][];
  private readonly poolEnd: Float64Array[];
  private readonly buffers: (AudioBuffer | undefined)[][] = SOUNDS.map(() => []);
  private readonly beds: { src: AudioBufferSourceNode | null; gain: GainNode; pan: AudioNode & { pan?: AudioParam }; level: number; rate: number; p: number }[];
  private vol = 1;
  /** The time base of scheduling: the context's clock (an offline render drives its own). */
  clock: () => number = () => this.ctx.currentTime;

  /** raw: no compressor, limiter or clipper (measuring a sound as rendered). */
  constructor(ctx: BaseAudioContext, opts: { raw?: boolean } = {}) {
    this.ctx = ctx;
    // master chain: volume -> compressor (glue: a single sound passes about untouched, a full board is held
    // together) -> limiter -> soft clipper (never past -0.2 dBFS) -> out. The compressors add their own make-up gain.
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 6; comp.ratio.value = 3.5; comp.attack.value = 0.006; comp.release.value = 0.25;
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.06;
    const clip = ctx.createWaveShaper();
    const curve = new Float32Array(1025);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / 512) - 1, a = Math.abs(x);
      // linear to 0.8, then a tanh knee that never passes 0.98
      curve[i] = Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
    }
    clip.curve = curve;
    if (opts.raw) this.master.connect(ctx.destination);
    else { this.master.connect(comp); comp.connect(lim); lim.connect(clip); clip.connect(ctx.destination); }
    this.weapon = ctx.createGain(); this.weapon.connect(this.master);
    this.event = ctx.createGain(); this.event.connect(this.master);
    // the panners at the centre give each side -3 dB: the interface (not panned) is brought to the same footing
    this.ui = ctx.createGain(); this.ui.gain.value = Math.SQRT1_2; this.ui.connect(this.master);
    this.wPans = PANS.map((p) => this.panner(p, this.weapon));
    this.ePans = PANS.map((p) => this.panner(p, this.event));
    const outs = [...this.wPans, ...this.ePans, this.ui];
    this.pool = outs.map((o) => Array.from({ length: POOL }, () => { const g = ctx.createGain(); g.connect(o); return g; }));
    this.poolEnd = outs.map(() => new Float64Array(POOL));
    this.beds = [BED_HUM, BED_GATLING, BED_FIELD].map(() => {
      const gain = ctx.createGain(); gain.gain.value = 0;
      const pan = this.panner(0, this.weapon);
      gain.connect(pan);
      return { src: null, gain, pan, level: 0, rate: 1, p: 0 };
    });
  }

  private panner(p: number, to: AudioNode): AudioNode & { pan?: AudioParam } {
    const c = this.ctx as BaseAudioContext & { createStereoPanner?: () => StereoPannerNode };
    if (typeof c.createStereoPanner === 'function') {
      const n = c.createStereoPanner(); n.pan.value = p; n.connect(to); return n;
    }
    const g = this.ctx.createGain(); g.connect(to); return g; // no stereo on old browsers
  }

  setBuffer(id: number, variant: number, data: Float32Array, sr: number): void {
    const b = this.ctx.createBuffer(1, data.length, sr);
    b.getChannelData(0).set(data);
    this.buffers[id][variant] = b;
  }

  /** Renders every sound now (offline measuring). */
  renderAll(): void {
    for (let id = 0; id < SOUNDS.length; id++) for (let v = 0; v < SOUNDS[id].variants; v++) {
      const sr = renderRate(id, this.ctx.sampleRate);
      this.setBuffer(id, v, renderSound(id, v, sr), sr);
    }
  }

  /** 0..1 as the player sets it; heard as its square (a gentler slider). */
  setVolume(v: number): void {
    this.vol = v;
    const g = v * v * MASTER;
    const t = this.clock();
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(g, t, 0.03);
  }
  volume(): number { return this.vol; }

  /* ---------------------------------------------------------------- Backend */

  now(): number { return this.clock(); }
  ready(id: number): boolean { return this.buffers[id][0] !== undefined; }

  play(id: number, variant: number, when: number, gain: number, rate: number, pan: number, offset: number): number {
    const list = this.buffers[id];
    const buf = list[variant] ?? list[0];
    if (!buf) return 0;
    if (offset >= buf.duration) return 0;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const bus = SOUNDS[id].bus;
    const lane = bus === 'ui' ? 10 : (bus === 'weapon' ? 0 : 5) + (pan < -0.52 ? 0 : pan < -0.17 ? 1 : pan <= 0.17 ? 2 : pan <= 0.52 ? 3 : 4);
    const len = (buf.duration - offset) / rate;
    const start = Math.max(when, this.clock());
    // a level stage from the pool of this lane whose last voice is over; a new one only when all are busy
    const pool = this.pool[lane], ends = this.poolEnd[lane];
    let g: GainNode | null = null;
    for (let i = 0; i < POOL; i++) if (ends[i] <= this.clock()) { g = pool[i]; ends[i] = start + len + 0.05; break; }
    if (!g) {
      g = ctx.createGain();
      g.connect(lane === 10 ? this.ui : lane < 5 ? this.wPans[lane] : this.ePans[lane - 5]);
      src.onended = ended;
    }
    g.gain.value = gain;
    src.connect(g);
    src.start(start, offset);
    return len;
  }

  bed(which: number, level: number, rate: number, pan: number): void {
    const b = this.beds[which];
    if (!b) return;
    const id = which === BED_HUM ? ID.beamHum : which === BED_FIELD ? ID.plasmaHum : ID.gatling;
    const t = this.clock();
    if (level > 0.001 && !b.src) {
      const buf = this.buffers[id][0];
      if (!buf) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.connect(b.gain);
      src.start(t, Math.random() * buf.duration * 0.9);
      b.src = src;
    }
    if (!b.src) return;
    // automation only on a real change (no pile-up of events on the params)
    if (Math.abs(level - b.level) > 0.02 || (level === 0 && b.level !== 0)) {
      b.level = level;
      b.gain.gain.setTargetAtTime(level, t, which === BED_GATLING ? 0.06 : 0.09);
    }
    if (Math.abs(rate - b.rate) > 0.01) { b.rate = rate; b.src.playbackRate.setTargetAtTime(rate, t, 0.1); }
    if (b.pan.pan && Math.abs(pan - b.p) > 0.05) { b.p = pan; b.pan.pan.setTargetAtTime(pan, t, 0.1); }
  }

  /** Stops the beds (a fight detached, or muted). */
  stopBeds(): void {
    for (const b of this.beds) {
      if (b.src) { try { b.src.stop(); } catch { /* already stopped */ } b.src.disconnect(); b.src = null; }
      b.level = 0; b.gain.gain.cancelScheduledValues(0); b.gain.gain.value = 0;
    }
  }

  duck(depth: number, hold: number): void {
    const t = this.clock();
    for (const bus of [this.weapon, this.event]) {
      const p = bus.gain;
      p.cancelScheduledValues(t);
      p.setValueAtTime(p.value, t);
      p.linearRampToValueAtTime(1 - depth, t + 0.02);
      p.setTargetAtTime(1, t + hold, 0.25);
    }
  }
}

/** Order of rendering: interface and weapons first, the first variant of everything before the others. */
function renderOrder(): [number, number][] {
  const out: [number, number][] = [];
  const rank = (id: number) => (SOUNDS[id].bus === 'ui' ? 0 : SOUNDS[id].bus === 'weapon' ? 1 : 2);
  const ids = SOUNDS.map((_, i) => i).sort((a, b) => rank(a) - rank(b));
  for (const id of ids) out.push([id, 0]);
  for (const id of ids) for (let v = 1; v < SOUNDS[id].variants; v++) out.push([id, v]);
  return out;
}

/** The realtime side: one AudioContext and its life on a phone. */
export class Engine {
  ctx: AudioContext | null = null;
  graph: Graph | null = null;
  private queue: [number, number][] = [];
  private total = 0;
  private worker: Worker | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unlocked = false;
  private vol: number;
  private wantRunning = true;
  private readonly onVis = () => this.visibility();
  private readonly listening: boolean;
  /** Called when running() may have changed. */
  onChange: () => void = () => {};
  /** Longest single render slice so far, ms (dev page). */
  longestSlice = 0;

  constructor(volume: number) {
    this.vol = volume;
    this.listening = typeof document !== 'undefined' && typeof document.addEventListener === 'function';
    if (this.listening) {
      document.addEventListener('visibilitychange', this.onVis);
      window.addEventListener('pagehide', this.onVis);
      window.addEventListener('pageshow', this.onVis);
    }
  }

  private visible(): boolean { return typeof document === 'undefined' || document.visibilityState !== 'hidden'; }

  /** True when sounds can be heard: a context, running, the page visible. */
  running(): boolean { return !!this.ctx && this.ctx.state === 'running' && this.visible(); }
  isUnlocked(): boolean { return this.unlocked; }

  /** From a touch: make the context (iOS lets audio start only here) or resume it. */
  unlock(): void {
    const C = audioContextClass();
    if (!C) return;
    if (!this.ctx) {
      // a game's sound mixes with the player's own music and follows the silent switch (Safari 16.4+)
      const nav = (typeof navigator !== 'undefined' ? navigator : null) as (Navigator & { audioSession?: { type: string } }) | null;
      if (nav && nav.audioSession) { try { nav.audioSession.type = 'ambient'; } catch { /* older */ } }
      try { this.ctx = new C({ latencyHint: 'interactive' }); } catch { try { this.ctx = new C(); } catch { return; } }
      const ctx = this.ctx;
      this.graph = new Graph(ctx);
      this.graph.setVolume(this.vol);
      ctx.onstatechange = () => this.onChange();
      this.startRendering(ctx);
    }
    this.wantRunning = true;
    const ctx = this.ctx;
    if ((ctx.state as string) !== 'running' && ctx.state !== 'closed' && this.visible()) {
      try { void ctx.resume().then(() => this.onChange(), () => {}); } catch { /* not in a gesture: the next touch */ }
    }
    if (!this.unlocked) {
      // older iOS: a silent buffer played inside the touch opens the output
      try {
        const b = ctx.createBuffer(1, 1, ctx.sampleRate);
        const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch { /* nothing */ }
      this.unlocked = true;
    }
    this.onChange();
  }

  /** Muted: stop all audio work (the context is suspended, the beds stopped). */
  sleep(): void {
    this.wantRunning = false;
    if (this.graph) this.graph.stopBeds();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().then(() => this.onChange(), () => {});
    this.onChange();
  }
  /** Unmuted: back on if the context was made (else at the next touch). */
  wake(): void {
    this.wantRunning = true;
    if (this.ctx && this.visible() && this.ctx.state !== 'closed') void this.ctx.resume().then(() => this.onChange(), () => {});
    this.onChange();
  }

  private visibility(): void {
    if (!this.ctx) return;
    if (!this.visible()) {
      if (this.graph) this.graph.stopBeds();
      if (this.ctx.state === 'running') void this.ctx.suspend().then(() => this.onChange(), () => {});
    } else if (this.wantRunning && this.ctx.state !== 'closed') {
      void this.ctx.resume().then(() => this.onChange(), () => {});
    }
    this.onChange();
  }

  setVolume(v: number): void { this.vol = v; if (this.graph) this.graph.setVolume(v); }

  /** Renders the buffers in a worker; where there is none, in short slices between frames. */
  private startRendering(ctx: AudioContext): void {
    this.queue = renderOrder();
    this.total = this.queue.length;
    const jobs = this.queue.map(([id, v]) => ({ id, v, sr: renderRate(id, ctx.sampleRate) }));
    const fallback = () => { if (this.worker) { this.worker.terminate(); this.worker = null; } this.pump(); };
    if (typeof Worker === 'undefined') { this.pump(); return; }
    import('./render-worker?worker&inline').then((m) => {
      if (!this.ctx) return;
      let w: Worker;
      try { w = new m.default(); } catch { fallback(); return; }
      this.worker = w;
      w.onmessage = (e: MessageEvent<{ id: number; v: number; sr: number; data: Float32Array }>) => {
        const { id, v, sr, data } = e.data;
        const i = this.queue.findIndex((q) => q[0] === id && q[1] === v);
        if (i >= 0) this.queue.splice(i, 1);
        if (this.graph) this.graph.setBuffer(id, v, data, sr);
        if (!this.queue.length) { w.terminate(); this.worker = null; }
      };
      w.onerror = (ev) => { ev.preventDefault(); fallback(); };
      w.postMessage(jobs);
    }, fallback);
  }

  /** Main-thread rendering, a few milliseconds at a time. */
  private pump(): void {
    if (this.timer !== null || !this.queue.length) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const g = this.graph;
      if (!g || !this.ctx || this.ctx.state === 'closed') return;
      const t0 = performance.now();
      while (this.queue.length && performance.now() - t0 < 4) {
        const t1 = performance.now();
        const [id, v] = this.queue.shift()!;
        const sr = renderRate(id, this.ctx.sampleRate);
        g.setBuffer(id, v, renderSound(id, v, sr), sr);
        this.longestSlice = Math.max(this.longestSlice, performance.now() - t1);
      }
      this.pump();
    }, 0);
  }

  /** Whether the buffers are made in a worker (dev page). */
  usesWorker(): boolean { return this.worker !== null || (this.total > 0 && this.longestSlice === 0); }

  pending(): number { return this.queue.length; }

  destroy(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null; this.queue = [];
    if (this.worker) { this.worker.terminate(); this.worker = null; }
    if (this.listening) {
      document.removeEventListener('visibilitychange', this.onVis);
      window.removeEventListener('pagehide', this.onVis);
      window.removeEventListener('pageshow', this.onVis);
    }
    if (this.graph) this.graph.stopBeds();
    if (this.ctx) { this.ctx.onstatechange = null; void this.ctx.close().catch(() => {}); }
    this.ctx = null; this.graph = null;
  }
}

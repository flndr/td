// Dev page for the sound: a button per sound, a full-load fight (30 towers at level 40 against a dense late
// wave), and offline measuring (OfflineAudioContext: length, peak, loudness and spectral centre of every sound,
// and of ten seconds of full load through the master chain). Open /src/rpg/audio/dev.html with `bunx vite`.
// window.__sound exposes the same for scripts.
import { WEAPON_IDS } from '../contract';
import { createTestFight, type EnemyKind, type FightEvent, type FightTest } from '../sim';
import { examples } from '../ui/examples';
import { BED_FIELD, BED_GATLING, BED_HUM, Director, type Backend } from './director';
import { Graph } from './engine';
import { createSound, type UiSound } from './index';
import { dB, loudness, measure, peakOf } from './measure';
import { SOUNDS, type SoundName } from './recipes';

const sound = createSound();
const $ = (id: string) => document.getElementById(id)!;
const stat = $('stat'), out = $('out');

function button(parent: HTMLElement, label: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.textContent = label;
  b.addEventListener('pointerdown', () => sound.unlock());
  b.addEventListener('click', fn);
  parent.appendChild(b);
  return b;
}

/* ---------------------------------------------------------------- buttons */

$('unlock').addEventListener('click', () => { sound.unlock(); refresh(); });
const muteB = $('mute');
muteB.addEventListener('click', () => { sound.setMuted(!sound.isMuted()); refresh(); });
const vol = $('vol') as HTMLInputElement;
vol.value = String(sound.volume());
vol.addEventListener('input', () => sound.setVolume(+vol.value));
document.addEventListener('pointerdown', () => sound.unlock(), { capture: true });

for (const s of SOUNDS) {
  if (s.loop) continue;
  const name = s.name as SoundName;
  if (s.bus === 'ui') button($('ui'), name, () => sound.ui(name as UiSound));
  else button($(s.bus === 'weapon' ? 'weapons' : 'run'), name, () => sound.play(name, Math.random() * 10));
}

/** Synthetic events through the real director (the same path as the fight). */
function ev(type: FightEvent['type'], o: Partial<FightEvent> = {}): FightEvent {
  return { type, time: 0, tower: 1, enemy: -1, weapon: null, x: 5, y: 5, x1: 5, y1: 5, r: 0, amount: 0, cause: null, name: '', source: null, ...o };
}
const later = (ms: number, fn: () => void) => setTimeout(fn, ms);
function feed(evs: FightEvent[]): void { sound.director.frame(evs, null); }

button($('weapons'), 'chain x6', () => feed([0, 1, 2, 3, 4, 5].map((i) => ev('chain', { tower: 7, x: 2 + i, weapon: 'arc', name: 'arc.chain' }))));
button($('weapons'), 'rail x4 (whine)', () => {
  for (let i = 0; i < 4; i++) later(i * 1200, () => feed([ev('fire', { weapon: 'railgun', cause: 'attack', tower: 9, x: 3 })]));
  // the director's frame loop times the whine: drive it for five seconds
  const t0 = performance.now();
  const loop = () => { feed([]); if (performance.now() - t0 < 5000) requestAnimationFrame(loop); };
  loop();
});
button($('weapons'), 'gunner spin-up (3 s)', () => {
  const t0 = performance.now();
  const loop = () => {
    const s = (performance.now() - t0) / 1000;
    const perFrame = Math.min(1.4, 0.1 + s * 0.5); // 6 to 80 shots a second
    const n = Math.floor(perFrame + Math.random());
    feed(Array.from({ length: n }, () => ev('fire', { weapon: 'gunner', cause: 'attack', x: 4 + Math.random() * 2 })));
    if (s < 3.5) requestAnimationFrame(loop); else loopQuiet(1500);
  };
  loop();
});
button($('weapons'), 'beam hum (3 s)', () => {
  const t0 = performance.now();
  const links = [{ kind: 'beam', power: 0, x0: 5 }];
  const loop = () => {
    const s = (performance.now() - t0) / 1000;
    links[0].power = Math.min(1, s / 2);
    sound.director.frame([], { cols: 10, links: s < 3 ? links : [] } as never);
    if (s < 4) requestAnimationFrame(loop);
  };
  loop();
});
function loopQuiet(ms: number): void {
  const t0 = performance.now();
  const loop = () => { feed([]); if (performance.now() - t0 < ms) requestAnimationFrame(loop); };
  loop();
}

/* ---------------------------------------------------------------- the full-load fight */

const KINDS: EnemyKind[] = ['mite', 'brute', 'runner', 'shield', 'swarmling', 'splitter', 'healer'];

function fullBoard(seed = 3): FightTest {
  const f = createTestFight({ seed, startGold: 1e12 });
  const EX = examples();
  let n = 0;
  for (let c = 0; c < f.cols && n < 30; c++) for (let r = 0; r < f.rows && n < 30; r++) {
    if (!f.buildable(c, r)) continue;
    const w = WEAPON_IDS[n % 6];
    const res = f.place(w, c, r);
    if (!res.ok) continue;
    const list = EX.filter((e) => e.build.weapon === w);
    const ex = list[Math.floor(n / 6) % Math.max(1, list.length)];
    f.setLevel(res.tower.id, 40);
    if (ex) f.setBuild(res.tower.id, { ...ex.build, level: 40, xp: 0 });
    n++;
  }
  return f;
}

/** Keeps the board full (a dense late wave) and calls waves so that the run's events come too. */
function keepBusy(f: FightTest, want = 80): void {
  let alive = 0;
  for (const e of f.enemies) if (e.alive) alive++;
  for (let i = alive; i < Math.min(want, alive + 8); i++) f.spawn(KINDS[i % KINDS.length], { d: 1 + Math.random() * 20, hp: 20000 + Math.random() * 30000 });
  if (f.canCall && Math.random() < 0.01) f.callWave();
}

let running: { f: FightTest; raf: number; last: number; times: number[] } | null = null;
const fullB = $('full');
fullB.addEventListener('click', () => (running ? stopFull() : startFull()));

function startFull(): void {
  sound.unlock();
  const f = fullBoard();
  f.callWave();
  sound.attach(f);
  const st = { f, raf: 0, last: performance.now(), times: [] as number[] };
  running = st;
  const loop = (t: number) => {
    const dt = Math.min(0.1, (t - st.last) / 1000);
    st.last = t;
    keepBusy(f);
    f.frame(dt);
    f.drainEvents(); // the default reader (the game's): it must be drained or it holds every event back
    const t0 = performance.now();
    sound.frame();
    st.times.push(performance.now() - t0);
    if (st.times.length > 600) st.times.shift();
    st.raf = requestAnimationFrame(loop);
  };
  st.raf = requestAnimationFrame(loop);
  fullB.classList.add('on');
}
function stopFull(): void {
  if (!running) return;
  cancelAnimationFrame(running.raf);
  sound.attach(null);
  running = null;
  fullB.classList.remove('on');
}

function refresh(): void {
  muteB.textContent = sound.isMuted() ? 'Unmute' : 'Mute';
  const t = sound.timing;
  const e = sound.engine;
  const lines = [
    `context: ${e && e.ctx ? e.ctx.state + ' @' + e.ctx.sampleRate + ' Hz' : 'none (tap Start audio)'}   buffers pending: ${e ? e.pending() : 0}   longest render: ${e ? e.longestSlice.toFixed(1) : 0} ms`,
    `reader open: ${sound.reading()}   voices now: ${sound.director.voices()}`,
  ];
  if (running) {
    const s = running.times.slice().sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length);
    lines.push(`frame(): avg ${avg.toFixed(3)} ms   p99 ${(s[Math.floor(s.length * 0.99)] ?? 0).toFixed(3)} ms   worst(all) ${t.worst.toFixed(3)} ms   events/frame ${(t.events / Math.max(1, t.frames)).toFixed(1)}`);
    lines.push(`fight: wave ${running.f.wave}, ${running.f.enemies.filter((x) => x.alive).length} enemies, ${running.f.towers.length} towers`);
    const st = sound.director.stats;
    const top = SOUNDS.map((d, i) => [d.name, st.played[i], st.requested[i]] as const).filter((r) => r[2] > 0);
    lines.push('played / asked: ' + top.map((r) => `${r[0]} ${r[1]}/${r[2]}`).join('  '));
  }
  stat.textContent = lines.join('\n');
}
setInterval(refresh, 250);
refresh();

/* ---------------------------------------------------------------- offline measuring */

interface Row { name: string; bus: string; target: number; length: number; peak: number; loudness: number; centroid: number }

/** Every sound once at gain 1, centre, through the whole master chain at the default volume. */
async function measureAll(volume = 0.7, raw = false): Promise<Row[]> {
  const sr = 48000;
  const rows: Row[] = [];
  for (let id = 0; id < SOUNDS.length; id++) {
    const d = SOUNDS[id];
    const secs = d.loop ? 2.5 : 4.5;
    const ctx = new OfflineAudioContext(2, sr * secs, sr);
    const g = new Graph(ctx, { raw });
    g.setVolume(volume);
    g.renderAll();
    if (d.loop) g.bed(d.name === 'beamHum' ? BED_HUM : d.name === 'plasmaHum' ? BED_FIELD : BED_GATLING, 1, 1, 0);
    else g.play(id, 0, 0.5, 1, 1, 0, 0); // after 0.5 s: the compressors settle their make-up gain at the start of a render
    const buf = await ctx.startRendering();
    const x = buf.getChannelData(0).subarray(sr * 0.5);
    const m = measure(x, sr);
    rows.push({ name: d.name, bus: d.bus, target: d.target, length: d.loop ? 0 : m.length, peak: m.peak, loudness: d.loop ? loudness(x.subarray(sr * 0.5), sr, 1) : m.loudness, centroid: m.centroid });
  }
  out.textContent = 'sound          bus     target  length  peak   loud   centre\n' + rows.map((r) =>
    `${r.name.padEnd(14)} ${r.bus.padEnd(7)} ${String(r.target).padStart(5)}  ${r.length.toFixed(2).padStart(6)}  ${r.peak.toFixed(1).padStart(5)}  ${r.loudness.toFixed(1).padStart(5)}  ${Math.round(r.centroid).toString().padStart(5)}`).join('\n');
  return rows;
}

/** Records `seconds` of a full-load fight's events (frame by frame), then plays them through the director and the
 *  graph into an OfflineAudioContext: the master's loudness and peak at full load. */
async function fullLoadOffline(seconds = 10, volume = 1): Promise<{ loudness: number; momentaryMax: number; peak: number; clipped: number; voices: number; played: number; asked: number }> {
  const f = fullBoard(5);
  f.callWave();
  const reader = f.subscribe();
  const frames: { evs: FightEvent[]; links: { kind: string; power: number; x0: number }[] }[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    keepBusy(f);
    f.step();
    f.drainEvents();
    frames.push({ evs: reader.drain().map((e) => ({ ...e })), links: f.links.map((l) => ({ kind: l.kind, power: l.power, x0: l.x0 })) });
  }
  reader.close();
  const sr = 48000;
  const ctx = new OfflineAudioContext(2, sr * (seconds + 1.5), sr);
  const g = new Graph(ctx);
  g.setVolume(volume);
  g.renderAll();
  let t = 0.5;
  g.clock = () => t;
  const be: Backend = g;
  const dir = new Director(be);
  for (const fr of frames) { dir.frame(fr.evs, { cols: f.cols, links: fr.links, enemy: () => null } as never); t += 1 / 60; }
  const buf = await ctx.startRendering();
  const L = buf.getChannelData(0).subarray(sr * 0.5), R = buf.getChannelData(1).subarray(sr * 0.5);
  let clipped = 0;
  for (let i = 0; i < L.length; i++) if (Math.abs(L[i]) >= 0.999 || Math.abs(R[i]) >= 0.999) clipped++;
  const mono = new Float32Array(L.length);
  for (let i = 0; i < L.length; i++) mono[i] = (L[i] + R[i]) * 0.5;
  let played = 0, asked = 0;
  for (let i = 0; i < SOUNDS.length; i++) { played += dir.stats.played[i]; asked += dir.stats.requested[i]; }
  const res = {
    loudness: loudness(mono, sr, seconds), momentaryMax: loudness(mono, sr, 0.4),
    peak: dB(Math.max(peakOf(L), peakOf(R))), clipped, voices: played / seconds, played, asked,
  };
  out.textContent = `full load offline, ${seconds} s at volume ${volume}:\n` + JSON.stringify(res, null, 1);
  return res;
}

$('measure').addEventListener('click', () => void measureAll());
$('loadOffline').addEventListener('click', () => void fullLoadOffline());

declare global { interface Window { __sound: unknown } }
window.__sound = { sound, measureAll, fullLoadOffline, startFull, stopFull, fullBoard, keepBusy, timing: () => sound.timing, running: () => running };

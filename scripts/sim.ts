// Headless balance runner: bun run sim [bot ...] [--seeds N] [--waves N] [--meta]
import { Game } from '../src/game';
import { META, TOWER_ORDER } from '../src/config';
import type { MetaLevels, TowerId } from '../src/types';
import { idleBot, mixedBot, pulseOnlyBot, rusherBot, type Bot } from './bots';

export interface RunResult {
  bot: string; seed: number; wave: number; kills: number; perks: number; peak: number; level: number;
  firstLevelWave: number; perksBy30: number; minutes: number; msPerStep: number;
  incomeBands: number[]; share: Record<TowerId, number>; avgLive25: number; over150From25: number;
  waveSecs: number;
}

const BANDS = [10, 25, 50, 75, 100, 150, 200];

export function runOne(bot: Bot, seed: number, maxWave: number, meta: MetaLevels = {}): RunResult {
  const g = new Game({ seed, meta });
  const dt = 1 / 60;
  let peak = 0;
  let firstLevelWave = 0;
  let perksBy30 = -1;
  const income = new Array(BANDS.length).fill(0);
  let lastEarned = 0;
  let steps = 0;
  let liveSum25 = 0, liveN25 = 0, over150 = 0;
  const t0 = performance.now();
  let stepMs = 0;
  let nextAct = 0;
  const maxTime = maxWave * 40 + 120;
  bot.act(g);
  while (!g.over && g.wave < maxWave && g.time < maxTime) {
    if (g.pendingPerks > 0 || g.time >= nextAct) { bot.act(g); nextAct = g.time + 0.5; }
    if (g.pendingPerks > 0) bot.act(g);
    const s0 = performance.now();
    g.step(dt);
    stepMs += performance.now() - s0;
    steps++;
    if (g.enemies.length > peak) peak = g.enemies.length;
    if (!firstLevelWave && g.level > 1) firstLevelWave = g.wave;
    if (perksBy30 < 0 && g.wave > 30) perksBy30 = g.level - 1;
    if (g.wave >= 25 && (steps % 30) === 0) { liveSum25 += g.enemies.length; liveN25++; if (g.enemies.length >= 150) over150++; }
    const earned = g.stats.goldEarned;
    const band = BANDS.findIndex((b) => g.wave <= b);
    if (band >= 0) income[band] += earned - lastEarned;
    lastEarned = earned;
  }
  void t0;
  const total = TOWER_ORDER.reduce((a, k) => a + g.stats.byTower[k].dealt, 0) || 1;
  const share = {} as Record<TowerId, number>;
  for (const k of TOWER_ORDER) share[k] = g.stats.byTower[k].dealt / total;
  const bandsPerWave = income.map((v, i) => {
    const lo = i === 0 ? 1 : BANDS[i - 1] + 1;
    const hi = Math.min(BANDS[i], g.wave);
    const n = hi - lo + 1;
    return n > 0 ? v / n : 0;
  });
  return {
    bot: bot.name, seed, wave: g.wave, kills: g.stats.kills, perks: g.level - 1, peak, level: g.level,
    firstLevelWave, perksBy30, minutes: g.time / 60, msPerStep: stepMs / steps, incomeBands: bandsPerWave,
    share, avgLive25: liveN25 ? liveSum25 / liveN25 : 0, over150From25: liveN25 ? over150 / liveN25 : 0,
    waveSecs: g.time / Math.max(1, g.wave),
  };
}

function pad(s: string | number, n: number): string { return String(s).padStart(n); }
function k(v: number): string { return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0); }

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (name: string, d: number) => { const i = args.indexOf(name); return i >= 0 ? Number(args[i + 1]) : d; };
  const seeds = opt('--seeds', 4);
  const maxWave = opt('--waves', 200);
  const metaMax = args.includes('--meta');
  const names = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--meta'));
  const meta: MetaLevels = {};
  if (metaMax) for (const m of META) meta[m.id] = m.max;
  const makers: Record<string, (s: number) => Bot> = {
    mixed: () => mixedBot(true), pulseOnly: (s) => pulseOnlyBot(s), rusher: () => rusherBot(), idle: (s) => idleBot(s),
  };
  const which = names.length ? names : Object.keys(makers);
  console.log(`seeds=${seeds} maxWave=${maxWave} meta=${metaMax ? 'all max' : 'none'}`);
  console.log('bot        seed wave  kills perks 1stLv p@30  peak avgLive25 >=150  min  s/wave ms/step | gold/wave by band ' + BANDS.join(','));
  for (const name of which) {
    const res: RunResult[] = [];
    for (let s = 1; s <= seeds; s++) {
      const r = runOne(makers[name](s), s * 1000 + 7, maxWave, meta);
      res.push(r);
      console.log(
        `${name.padEnd(10)} ${pad(r.seed, 4)} ${pad(r.wave, 4)} ${pad(r.kills, 6)} ${pad(r.perks, 5)} ${pad(r.firstLevelWave, 5)} ${pad(r.perksBy30, 4)} ${pad(r.peak, 5)} ${pad(r.avgLive25.toFixed(0), 9)} ${pad((r.over150From25 * 100).toFixed(0) + '%', 5)} ${pad(r.minutes.toFixed(1), 4)} ${pad(r.waveSecs.toFixed(1), 7)} ${pad(r.msPerStep.toFixed(3), 7)} | ` +
        r.incomeBands.map(k).join(' '),
      );
    }
    const share = {} as Record<string, number>;
    for (const r of res) for (const t of TOWER_ORDER) share[t] = (share[t] ?? 0) + r.share[t] / res.length;
    const waves = res.map((r) => r.wave).sort((a, b) => a - b);
    console.log(`  -> ${name}: waves ${waves.join(' ')} (median ${waves[waves.length >> 1]}); damage share ` +
      TOWER_ORDER.filter((t) => share[t] > 0.001).map((t) => `${t} ${(share[t] * 100).toFixed(0)}%`).join(', '));
  }
}

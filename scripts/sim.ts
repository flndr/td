// Headless balance runner: bun run sim [bot ...] [--seeds N] [--waves N] [--meta]
import { Game } from '../src/game';
import { META, TOWER_ORDER } from '../src/config';
import type { MetaLevels, TowerId } from '../src/types';
import { idleBot, mixedBot, shooterOnlyBot, rusherBot, focusBot, familyBot, type Bot } from './bots';
import { FAMILY_IDS } from '../src/data/ages';

export interface RunResult {
  bot: string; seed: number; wave: number; kills: number; perks: number; peak: number; level: number;
  firstLevelWave: number; perksBy30: number; minutes: number; msPerStep: number;
  incomeBands: number[]; share: Record<TowerId, number>; avgLive12: number; over200From12: number; over150From20: number;
  spentShare: Record<TowerId, number>;
  waveSecs: number; worldAge: number; techLevel: number; advances: number; tiers: number;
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
  let liveSum12 = 0, liveN12 = 0, over200 = 0, liveN20 = 0, over150 = 0;
  const t0 = performance.now();
  let stepMs = 0;
  let nextAct = 0;
  const maxTime = maxWave * 40 + 120;
  bot.act(g);
  let advances = 0;
  while (!g.over && g.wave < maxWave && g.time < maxTime) {
    if (g.pendingPerks > 0 || g.time >= nextAct) { bot.act(g); nextAct = g.time + 0.5; }
    if (g.pendingPerks > 0) bot.act(g);
    for (const e of g.takeEvents()) if (e.kind === 'tech') advances++;
    const s0 = performance.now();
    g.step(dt);
    stepMs += performance.now() - s0;
    steps++;
    if (g.enemies.length > peak) peak = g.enemies.length;
    if (!firstLevelWave && g.level > 1) firstLevelWave = g.wave;
    if (perksBy30 < 0 && g.wave > 30) perksBy30 = g.level - 1;
    if (g.wave >= 12 && (steps % 30) === 0) {
      liveSum12 += g.enemies.length; liveN12++; if (g.enemies.length >= 200) over200++;
      if (g.wave >= 20) { liveN20++; if (g.enemies.length >= 150) over150++; }
    }
    const earned = g.stats.goldEarned;
    const band = BANDS.findIndex((b) => g.wave <= b);
    if (band >= 0) income[band] += earned - lastEarned;
    lastEarned = earned;
  }
  void t0;
  const total = TOWER_ORDER.reduce((a, k) => a + g.stats.byTower[k].dealt, 0) || 1;
  const share = {} as Record<TowerId, number>;
  for (const k of TOWER_ORDER) share[k] = g.stats.byTower[k].dealt / total;
  const spentShare = {} as Record<TowerId, number>;
  for (const k of TOWER_ORDER) spentShare[k] = 0;
  let spentTot = 0;
  for (const t of g.towers) if (t.type !== 'rally') { spentShare[t.type] += t.spent; spentTot += t.spent; }
  for (const k of TOWER_ORDER) spentShare[k] /= spentTot || 1;
  const bandsPerWave = income.map((v, i) => {
    const lo = i === 0 ? 1 : BANDS[i - 1] + 1;
    const hi = Math.min(BANDS[i], g.wave);
    const n = hi - lo + 1;
    return n > 0 ? v / n : 0;
  });
  return {
    bot: bot.name, seed, wave: g.wave, kills: g.stats.kills, perks: g.level - 1, peak, level: g.level,
    firstLevelWave, perksBy30, minutes: g.time / 60, msPerStep: stepMs / steps, incomeBands: bandsPerWave,
    share, spentShare, avgLive12: liveN12 ? liveSum12 / liveN12 : 0, over200From12: liveN12 ? over200 / liveN12 : 0, over150From20: liveN20 ? over150 / liveN20 : 0,
    waveSecs: g.time / Math.max(1, g.wave), worldAge: g.worldAge, techLevel: g.techLevel, advances,
    tiers: g.towers.reduce((a, t) => a + t.paths[0] + t.paths[1] + t.paths[2], 0),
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
  const metaDecent = args.includes('--decent');
  const names = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--') && args[i - 1] !== '--meta'));
  const meta: MetaLevels = {};
  if (metaMax) for (const m of META) meta[m.id] = m.max;
  // "a few permanent upgrades": about 150 shards' worth, spread like a player would
  if (metaDecent) Object.assign(meta, { dmg: 6, gold: 5, start: 4, xp: 3, lives: 3, crit: 2 });
  const makers: Record<string, (s: number) => Bot> = {
    mixed: () => mixedBot(true), noAdvance: () => mixedBot(true, false), shooterOnly: (s) => shooterOnlyBot(s), rusher: () => rusherBot(), idle: (s) => idleBot(s),
    focus: () => focusBot('bombard'), focusShooter: () => focusBot('shooter'),
  };
  for (const f of FAMILY_IDS) makers['fam_' + f] = () => familyBot(f);
  const which = names.length ? names : ['mixed', 'noAdvance', 'focus', 'shooterOnly', 'rusher', 'idle'];
  console.log(`seeds=${seeds} maxWave=${maxWave} meta=${metaMax ? 'all max' : metaDecent ? 'decent' : 'none'}`);
  console.log('bot        seed wave  kills perks 1stLv p@30  peak live@12+ >=200@12+ >=150@20+  min  s/wave ms/step | gold/wave by band ' + BANDS.join(','));
  for (const name of which) {
    const res: RunResult[] = [];
    for (let s = 1; s <= seeds; s++) {
      const r = runOne(makers[name](s), s * 1000 + 7, maxWave, meta);
      res.push(r);
      console.log(
        `${name.padEnd(10)} ${pad(r.seed, 4)} ${pad(r.wave, 4)} ${pad(r.kills, 6)} ${pad(r.perks, 5)} ${pad(r.firstLevelWave, 5)} ${pad(r.perksBy30, 4)} ${pad(r.peak, 5)} ${pad(r.avgLive12.toFixed(0), 8)} ${pad((r.over200From12 * 100).toFixed(0) + '%', 9)} ${pad((r.over150From20 * 100).toFixed(0) + '%', 9)} ${pad(r.minutes.toFixed(1), 4)} ${pad(r.waveSecs.toFixed(1), 7)} ${pad(r.msPerStep.toFixed(3), 7)} | ` +
        r.incomeBands.map(k).join(' '),
      );
    }
    const share = {} as Record<string, number>, sp = {} as Record<string, number>;
    for (const r of res) for (const t of TOWER_ORDER) { share[t] = (share[t] ?? 0) + r.share[t] / res.length; sp[t] = (sp[t] ?? 0) + r.spentShare[t] / res.length; }
    const waves = res.map((r) => r.wave).sort((a, b) => a - b);
    const avg = (f: (r: RunResult) => number) => res.reduce((a, r) => a + f(r), 0) / res.length;
    console.log(`  -> ${name}: mean kills ${avg((r) => r.kills).toFixed(0)}, mean live@12+ ${avg((r) => r.avgLive12).toFixed(0)}, >=200@12+ ${(avg((r) => r.over200From12) * 100).toFixed(0)}%, >=150@20+ ${(avg((r) => r.over150From20) * 100).toFixed(0)}%`);
    console.log(`  -> ${name}: world age ${res.map((r) => r.worldAge).join(' ')}, tech ${res.map((r) => r.techLevel).join(' ')}, tiers ${res.map((r) => r.tiers).join(' ')}, ms/step ${avg((r) => r.msPerStep).toFixed(3)}`);
    console.log(`  -> ${name}: waves ${waves.join(' ')} (median ${waves[waves.length >> 1]}); damage share ` +
      TOWER_ORDER.filter((t) => share[t] > 0.001).map((t) => `${t} ${(share[t] * 100).toFixed(0)}%`).join(', '));
    console.log(`  -> ${name}: damage per gold vs par (share of damage / share of gold in towers at the end): ` +
      TOWER_ORDER.filter((t) => sp[t] > 0.001 && t !== 'rally').map((t) => `${t} ${(share[t] / sp[t]).toFixed(2)}`).join(', '));
  }
}

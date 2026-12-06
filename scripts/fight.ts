// Where the fight is (third pass, the first real player's feedback): waves 1 to N without permanent upgrades,
// for the tall, mixed and wide bots. Reports where regular enemies die, how every champion and age boss fares,
// who takes the lives, and how far ahead of the world the best tower is.
// bun run scripts/fight.ts [--seeds N] [--waves N] [bot ...]
import { Game } from '../src/game';
import { AGE_BOSS } from '../src/data/ages';
import type { Enemy, FxSink, MetaLevels } from '../src/types';
import { idleBuildBot, mixedBot, tallBot, wideBot, type Bot } from './bots';

export interface BossRow { wave: number; age: boolean; killed: boolean; progress: number; hpLeft: number; lives: number }
export interface FightResult {
  wave: number; over: boolean;
  regDeaths: number; regProgress: number; regFirstQuarter: number; regLeaks: number;
  livesRegular: number; livesBoss: number;
  bosses: BossRow[];
  ahead: Record<number, number>;
  /** Per band of ten waves (index 0 = waves 1-10): mean lane progress at death of regular enemies, mean live enemies. */
  bandProgress: number[]; bandLive: number[];
  /** Gate strength lost per band of ten waves; wave of the first leak (0 = none). */
  bandLoss: number[]; firstLeak: number;
  /** Gate strength lost per wave (index = wave - 1). */
  waveLoss: number[];
}

const CHECK = [10, 20, 30, 45, 60];

export function fight(bot: Bot, seed: number, maxWave = 60, meta: MetaLevels = {}): FightResult {
  let g: Game;
  let regDeaths = 0, regProg = 0, regFirst = 0, regLeaks = 0, livesReg = 0, livesBoss = 0;
  const bp: number[] = [], bn: number[] = [], bl: number[] = [], bls: number[] = [], loss: number[] = [];
  let firstLeak = 0;
  const wl: number[] = [];
  const bosses: BossRow[] = [];
  const noop = () => {};
  const fx: FxSink = {
    tracer: noop, beam: noop, bolt: noop, ring: noop, blast: noop, hit: noop, spawn: noop, text: noop, shake: noop,
    towerEvent: noop, worldAge: noop, ability: noop,
    death(e: Enemy) {
      const p = Math.max(0, Math.min(1, e.d / g.path.len));
      if (e.boss) bosses.push({ wave: e.wave, age: !!e.ageBoss, killed: true, progress: p, hpLeft: 0, lives: 0 });
      else {
        regDeaths++; regProg += p; if (p < 0.25) regFirst++;
        const b = Math.floor((e.wave - 1) / 10);
        bp[b] = (bp[b] ?? 0) + p; bn[b] = (bn[b] ?? 0) + 1;
      }
    },
    leak(e: Enemy) {
      const lives = e.def.lives * (e.ageBoss ? AGE_BOSS.lives : 1);
      const b = Math.floor((e.wave - 1) / 10);
      loss[b] = (loss[b] ?? 0) + lives;
      wl[e.wave - 1] = (wl[e.wave - 1] ?? 0) + lives;
      if (!firstLeak) firstLeak = e.wave;
      if (e.boss) { livesBoss += lives; bosses.push({ wave: e.wave, age: !!e.ageBoss, killed: false, progress: 1, hpLeft: Math.max(0, e.hp) / e.maxHp, lives }); }
      else { livesReg += lives; regLeaks++; }
    },
  };
  g = new Game({ seed, meta, fx });
  const ahead: Record<number, number> = {};
  let next = 0;
  bot.act(g);
  while (!g.over && g.wave < maxWave + 1 && g.time < maxWave * 60) {
    if (g.pendingPerks > 0 || g.time >= next) { bot.act(g); next = g.time + 0.5; }
    g.step(1 / 60);
    if (g.started && g.wave > 0) { const b = Math.floor((g.wave - 1) / 10); bl[b] = (bl[b] ?? 0) + g.enemies.length; bls[b] = (bls[b] ?? 0) + 1; }
    for (const w of CHECK) if (ahead[w] === undefined && g.wave >= w) ahead[w] = g.towers.reduce((m, t) => Math.max(m, t.age), 0) - g.worldAge;
  }
  return {
    wave: g.wave, over: g.over, regDeaths, regProgress: regDeaths ? regProg / regDeaths : 0, regFirstQuarter: regDeaths ? regFirst / regDeaths : 0,
    regLeaks, livesRegular: livesReg, livesBoss, bosses: bosses.filter((b) => b.wave <= maxWave), ahead,
    bandProgress: bn.map((n, i) => (n ? bp[i] / n : NaN)), bandLive: bls.map((n, i) => (n ? bl[i] / n : NaN)),
    bandLoss: Array.from({ length: Math.ceil(g.wave / 10) }, (_, i) => loss[i] ?? 0), firstLeak,
    waveLoss: Array.from({ length: g.wave }, (_, i) => wl[i] ?? 0),
  };
}

export function fightTable(makers: Record<string, () => Bot>, seeds: number, maxWave: number): string[] {
  const out: string[] = [];
  out.push('bot     reached  regular: mean progress at death, died in first quarter, leaks | bosses killed (champions, age bosses), mean progress at kill, mean health left at the gate | lives: share to bosses | best tower ages ahead of the world at ' + CHECK.join('/'));
  for (const [name, mk] of Object.entries(makers)) {
    const rs: FightResult[] = [];
    for (let s = 1; s <= seeds; s++) rs.push(fight(mk(), s * 1000 + 7, maxWave));
    const avg = (f: (r: FightResult) => number) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
    const all = rs.flatMap((r) => r.bosses);
    const ch = all.filter((b) => !b.age), ag = all.filter((b) => b.age);
    const killed = all.filter((b) => b.killed), leaked = all.filter((b) => !b.killed);
    const lb = avg((r) => r.livesBoss), lr = avg((r) => r.livesRegular);
    const aheadCells = CHECK.map((w) => { const v = rs.map((r) => r.ahead[w]).filter((x) => x !== undefined); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '-'; }).join('/');
    out.push(`${name.padEnd(7)} ${rs.map((r) => r.wave).join(' ').padEnd(16)} ${(avg((r) => r.regProgress) * 100).toFixed(0)}%, ${(avg((r) => r.regFirstQuarter) * 100).toFixed(0)}%, ${avg((r) => r.regLeaks).toFixed(1)} | ` +
      `${ch.filter((b) => b.killed).length}/${ch.length}, ${ag.filter((b) => b.killed).length}/${ag.length}, ` +
      `${killed.length ? (killed.reduce((a, b) => a + b.progress, 0) / killed.length * 100).toFixed(0) + '%' : '-'}, ${leaked.length ? (leaked.reduce((a, b) => a + b.hpLeft, 0) / leaked.length * 100).toFixed(0) + '%' : '-'} | ` +
      `${lb + lr > 0 ? (lb / (lb + lr) * 100).toFixed(0) : '-'}% of ${(lb + lr).toFixed(1)} | ${aheadCells}`);
    const nb = Math.max(...rs.map((r) => r.bandProgress.length));
    const band = (f: (r: FightResult) => number[], k: number) => { const v = rs.map((r) => f(r)[k]).filter((x) => x === x && x !== undefined); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
    out.push(`        progress at death by 10-wave band: ${Array.from({ length: nb }, (_, k) => (band((r) => r.bandProgress, k) * 100).toFixed(0)).join(' ')}`);
    out.push(`        live enemies by band:              ${Array.from({ length: nb }, (_, k) => band((r) => r.bandLive, k).toFixed(0)).join(' ')}`);
    const nl = Math.max(...rs.map((r) => r.bandLoss.length));
    // T6: cliffs. Largest single-wave loss before the run's last ten waves; waves losing 1-10; waves from first leak to the end
    const cl = rs.map((r) => { const n = r.waveLoss.length; const early = r.waveLoss.slice(0, Math.max(0, n - 10)); return early.length ? Math.max(...early) : 0; });
    const small = rs.map((r) => r.waveLoss.filter((x) => x >= 1 && x <= 10).length);
    const fall = rs.map((r) => (r.over && r.firstLeak ? r.wave - r.firstLeak + 1 : 0));
    out.push(`        T6: largest single-wave loss before the last ten waves ${cl.map((x) => x.toFixed(0)).join(' ')}; waves losing 1-10: ${small.join(' ')}; waves from the first leak to the fall: ${fall.join(' ')}`);
    out.push(`        gate lost by band (mean of runs alive then): ${Array.from({ length: nl }, (_, k) => band((r) => r.bandLoss, k).toFixed(0)).join(' ')}; first leak at wave ${rs.map((r) => r.firstLeak).join(' ')}`);
  }
  return out;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string, d: number) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
  const seeds = opt('--seeds', 6), waves = opt('--waves', 60);
  const all: Record<string, () => Bot> = {
    tall: () => tallBot(), mixed: () => mixedBot(true), wide: () => wideBot(), idle4: () => idleBuildBot(), noAdvance: () => mixedBot(true, false),
  };
  const names = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
  const makers: Record<string, () => Bot> = {};
  for (const n of names.length ? names : Object.keys(all)) makers[n] = all[n];
  console.log(`waves 1-${waves}, no permanent upgrades, ${seeds} seeds`);
  for (const l of fightTable(makers, seeds, waves)) console.log(l);
}

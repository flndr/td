// Permanent-upgrade pacing: consecutive runs of the mixed bot, each spending the shards of the last on
// permanent upgrades (cheapest next level, ties in a sensible order). bun run scripts/meta.ts [--runs N] [--seed S]
import { META, metaCost, shardsFor } from '../src/config';
import type { MetaId, MetaLevels } from '../src/types';
import { mixedBot } from './bots';
import { runOne } from './sim';

const ORDER: MetaId[] = ['dmg', 'heirloom', 'gold', 'xp', 'crit', 'lives', 'start'];

export function buy(meta: MetaLevels, shards: number): { left: number; bought: string[] } {
  const bought: Record<string, number> = {};
  for (;;) {
    let best: MetaId | null = null, bc = Infinity;
    for (const id of ORDER) {
      const def = META.find((m) => m.id === id)!;
      const lv = meta[id] ?? 0;
      if (lv >= def.max) continue;
      const c = metaCost(lv);
      if (c < bc) { bc = c; best = id; }
    }
    if (!best || bc > shards) break;
    shards -= bc;
    meta[best] = (meta[best] ?? 0) + 1;
    bought[best] = (bought[best] ?? 0) + 1;
  }
  return { left: shards, bought: Object.entries(bought).map(([k, v]) => `${k}+${v}`) };
}

/** One player's first `runs` runs from nothing: each run spends what the last earned. */
export function pacing(runs: number, seed: number): { wave: number; world: number; bought: string[]; levels: string; marksman: number }[] {
  const meta: MetaLevels = {};
  let bank = 0;
  const out: { wave: number; world: number; bought: string[]; levels: string; marksman: number }[] = [];
  for (let r = 1; r <= runs; r++) {
    const res = runOne(mixedBot(true), seed * 1000 + r * 17, 260, { ...meta });
    bank += shardsFor(res.wave);
    const b = buy(meta, bank);
    bank = b.left;
    out.push({ wave: res.wave, world: res.worldAge, bought: b.bought, levels: ORDER.map((id) => meta[id] ?? 0).join(' '), marksman: res.share.marksman });
  }
  return out;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string, d: number) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
  const runs = opt('--runs', 12), seeds = opt('--seeds', 1), seed0 = opt('--seed', 1);
  const all: ReturnType<typeof pacing>[] = [];
  for (let s = 0; s < seeds; s++) {
    const p = pacing(runs, seed0 + s);
    all.push(p);
    console.log(`player ${seed0 + s}: waves ${p.map((x) => x.wave).join(' ')}`);
  }
  console.log('run  median wave (each player)   world ages   Marksman share   levels after (' + ORDER.join(' ') + ', player 1)');
  for (let r = 0; r < runs; r++) {
    const w = all.map((p) => p[r].wave).sort((a, b) => a - b);
    const ms = all.map((p) => p[r].marksman).sort((a, b) => a - b);
    console.log(`${String(r + 1).padStart(3)} ${String(w[w.length >> 1]).padStart(5)}  (${all.map((p) => p[r].wave).join(' ')})  ${all.map((p) => p[r].world).join(' ')}  ${(ms[ms.length >> 1] * 100).toFixed(0)}%  [${all[0][r].levels}]`);
  }
}

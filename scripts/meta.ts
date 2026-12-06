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

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string, d: number) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
  const runs = opt('--runs', 12), seed = opt('--seed', 1);
  const meta: MetaLevels = {};
  let bank = 0;
  console.log('run  wave world  shards  bought (levels after: ' + ORDER.join(' ') + ')');
  for (let r = 1; r <= runs; r++) {
    const res = runOne(mixedBot(true), seed * 1000 + r * 17, 260, { ...meta });
    const s = shardsFor(res.wave);
    bank += s;
    const b = buy(meta, bank);
    bank = b.left;
    console.log(`${String(r).padStart(3)} ${String(res.wave).padStart(5)} ${String(res.worldAge).padStart(5)} ${String(s).padStart(7)}  ${b.bought.join(' ').padEnd(40)} [${ORDER.map((id) => meta[id] ?? 0).join(' ')}] left ${bank}`);
  }
}

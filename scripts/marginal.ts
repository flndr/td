// Marginal waves: how many waves the mixed bot loses when one family is left out (never built).
// bun run scripts/marginal.ts [--seeds N] [--meta none|decent] [family ...]   (no family = all, plus the baseline)
import { FAMILY_IDS } from '../src/data/ages';
import type { MetaLevels, TowerId } from '../src/types';
import { mixedBot } from './bots';
import { runOne } from './sim';

export const DECENT: MetaLevels = { dmg: 6, gold: 5, start: 4, xp: 3, lives: 3, crit: 2, heirloom: 3 };

export function marginal(exclude: TowerId[], seeds: number, meta: MetaLevels = {}): number[] {
  const waves: number[] = [];
  for (let s = 1; s <= seeds; s++) waves.push(runOne(mixedBot(true, true, 'mixed', exclude), s * 1000 + 7, 260, meta).wave);
  return waves.sort((a, b) => a - b);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const seeds = Number(opt('--seeds', '6'));
  const meta = opt('--meta', 'none') === 'decent' ? DECENT : {};
  const fams = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))) as TowerId[];
  const list: (TowerId | 'baseline')[] = fams.length ? fams : ['baseline', ...FAMILY_IDS];
  for (const f of list) {
    const w = marginal(f === 'baseline' ? [] : [f], seeds, meta);
    const mean = w.reduce((a, b) => a + b, 0) / w.length;
    console.log(`${(f === 'baseline' ? 'all families' : 'without ' + f).padEnd(18)} waves ${w.join(' ')}  median ${w[w.length >> 1]}  mean ${mean.toFixed(1)}`);
  }
}

// Selling and late families (lead's question, second balance pass): the mixed bot with and without its
// sell-and-rebuild rule (a new Storm, Plague or Snare takes a better tile from a cheaper early tower), at the
// sell refund in src/config.ts. Compare runs of this script with SELL_REFUND changed.
// bun run scripts/refund.ts [--seeds N] [--decent]
import { SELL_REFUND } from '../src/config';
import { BOT_OPTS, mixedBot } from './bots';
import { DECENT, runOne, type RunResult } from './sim';

function row(name: string, res: RunResult[]): string {
  const w = res.map((r) => r.wave).sort((a, b) => a - b);
  const mean = w.reduce((a, b) => a + b, 0) / w.length;
  const life = (f: 'storm' | 'plague' | 'snare') => {
    let a = 0, b = 0;
    for (const r of res) { const [d, D, gs, G] = r.lifeRaw[f]; if (D > 0 && G > 0) { a += d / D; b += gs / G; } }
    return b > 0 ? (a / b).toFixed(2) : '-';
  };
  return `${name.padEnd(26)} waves ${w.join(' ')}  median ${w[w.length >> 1]}  mean ${mean.toFixed(1)}  lifetime par: storm ${life('storm')} plague ${life('plague')} snare ${life('snare')}`;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--seeds');
  const seeds = i >= 0 ? Number(args[i + 1]) : 8;
  const meta = args.includes('--decent') ? DECENT : {};
  const keep = BOT_OPTS.rebuild;
  for (const rebuild of [false, true]) {
    BOT_OPTS.rebuild = rebuild;
    const res: RunResult[] = [];
    for (let s = 1; s <= seeds; s++) res.push(runOne(mixedBot(true), s * 1000 + 7, 260, meta));
    console.log(row(`refund ${SELL_REFUND} ${rebuild ? 'sell-and-rebuild' : 'never sells'}`, res));
  }
  BOT_OPTS.rebuild = keep;
}

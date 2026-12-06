// Tier worth: a tower built up to a tier against the same tower (same age, same gold, same levels) whose last
// pick is left banked, on a busy lane with a plain partner Shooter beside it (so team effects such as Acid Bath
// or Shatter show). bun run scripts/tiers.ts [--seeds N] [--secs S] tierId ... | --paths family:a,b,c
// Reports: own ratio (the tower's damage with / without) and board ratio (tower + partner).
import { Game } from '../src/game';
import { TIERS, type TierId } from '../src/data/abilities';
import { FAMILIES } from '../src/data/ages';
import type { PathIx, Tower, TowerId } from '../src/types';
import { spots } from './bots';

function setup(family: TowerId, paths: [number, number, number], bank: 'none' | 'last' | 'all', seed: number) {
  const g = new Game({ seed: 500 + seed });
  const w = g as unknown as { gold: number; lives: number; wave: number; techLevel: number };
  w.gold = 1e300; w.lives = 1e12; w.techLevel = 5;
  const order: PathIx[] = [];
  for (let p = 0; p < 3; p++) for (let k = 0; k < paths[p]; k++) order.push(p as PathIx);
  const picks = order.length;
  const fam = FAMILIES[family];
  const age = Math.max(fam.firstAge, fam.firstAge + picks - (fam.buildPick ? 1 : 0));
  const sp = spots(g, 2.4);
  const t = g.build(family, sp[0].c, sp[0].r)!;
  const partner = g.build('shooter', sp[1].c, sp[1].r)!;
  let i = 0;
  const next = (): PathIx | null => (i < order.length && bank !== 'all' && !(bank === 'last' && i === order.length - 1) ? order[i++] : (i++, null));
  const take = () => { while (t.pendingPicks > 0 && i < order.length) { const p = next(); if (p === null) break; g.pick(t, p); } };
  take();
  const lv = (x: Tower) => { g.upgrade(x, 0, 3); g.upgrade(x, 1, 1); g.upgrade(x, 2, 1); while (x.ageUps < 5 && g.upgrade(x, 0, 1) > 0) { /* capped */ } };
  for (;;) { lv(t); if (t.age >= age) break; g.advance(t, i < order.length ? next() : null); take(); }
  while (partner.age < Math.min(5, age)) { lv(partner); g.advance(partner, null); }
  w.wave = Math.max(0, (age - 1) * 30 + 12);
  return { g, t, partner, age };
}

export function tierWorth(family: TowerId, paths: [number, number, number], secs = 40, seeds = 3, against: 'last' | 'all' = 'last'): { own: number; board: number; age: number } {
  let ow = 0, oo = 0, bw = 0, bo = 0, age = 0;
  for (let s = 0; s < seeds; s++) {
    for (const bank of [false, true]) {
      const { g, t, partner, age: a } = setup(family, paths, bank ? against : 'none', s);
      age = a;
      g.start();
      for (let k = 0; k < 60 * 10; k++) { if (g.canCall && g.enemies.length < 120) g.callWave(); g.step(1 / 60); }
      const d0 = t.dealt, p0 = partner.dealt;
      for (let k = 0; k < 60 * secs; k++) { if (g.canCall && g.enemies.length < 120) g.callWave(); g.step(1 / 60); }
      const own = t.dealt - d0, board = own + partner.dealt - p0;
      if (bank) { oo += own; bo += board; } else { ow += own; bw += board; }
    }
  }
  return { own: ow / Math.max(1e-9, oo), board: bw / Math.max(1e-9, bo), age };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (n: string, d: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
  const seeds = Number(opt('--seeds', '3')), secs = Number(opt('--secs', '40'));
  const ids = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
  for (const id of ids) {
    if (id.startsWith('full:')) { // full:family:p  = the whole path p against no tiers
      const [, fam, p] = id.split(':');
      const paths: [number, number, number] = [0, 0, 0];
      paths[Number(p)] = FAMILIES[fam as TowerId].picks;
      const r = tierWorth(fam as TowerId, paths, secs, seeds, 'all');
      console.log(`${id.padEnd(24)} ${'full path'.padEnd(16)} age ${r.age}  own x${r.own.toFixed(2)}  board x${r.board.toFixed(2)}`);
      continue;
    }
    const d = TIERS[id as TierId];
    if (!d) { console.log(id, '?'); continue; }
    const paths: [number, number, number] = [0, 0, 0];
    paths[d.path] = d.tier;
    const r = tierWorth(d.family, paths, secs, seeds);
    console.log(`${id.padEnd(24)} ${d.name.padEnd(16)} age ${r.age}  own x${r.own.toFixed(2)}  board x${r.board.toFixed(2)}`);
  }
}

// Power bands: per family, a fully upgraded tower (five upgrades per age: 3 damage, 1 rate, 1 third track) at
// each age, without tiers: dps() and total gold spent. bun run scripts/bands.ts
import { Game } from '../src/game';
import { FAMILY_IDS, FAMILIES } from '../src/data/ages';
import type { TowerId } from '../src/types';

export function band(f: TowerId, age: number): { dps: number; spent: number; dmg: number; income: number; boost: number } | null {
  if (FAMILIES[f].firstAge > age) return null;
  const g = new Game({ seed: 1 });
  const w = g as unknown as { gold: number; techLevel: number };
  w.gold = 1e300; w.techLevel = 5;
  const t = g.build(f, 0, 0) ?? g.build(f, 2, 3)!;
  for (;;) {
    g.upgrade(t, 0, 3 - Math.min(3, t.ageUps)); g.upgrade(t, 1, 1); g.upgrade(t, 2, 1);
    while (t.ageUps < 5 && g.upgrade(t, 0, 1) > 0) { /* capped: rest into damage */ }
    if (t.age >= age) break;
    g.advance(t, null);
  }
  return { dps: g.dps(t), spent: t.spent, dmg: t.s.dmg, income: t.s.income * t.s.rate, boost: t.s.buffDmg };
}

if (import.meta.main) {
  console.log('family    ' + [0, 1, 2, 3, 4, 5].map((a) => ('age ' + a).padStart(24)).join(''));
  for (const f of FAMILY_IDS) {
    const cells = [0, 1, 2, 3, 4, 5].map((a) => {
      const b = band(f, a);
      if (!b) return '-'.padStart(24);
      const v = f === 'treasury' ? `inc/s ${b.income.toExponential(1)}` : f === 'rally' ? `boost ${(b.boost * 100).toFixed(0)}%` : `dps ${b.dps.toExponential(1)}`;
      return `${v} / ${b.spent.toExponential(1)}g`.padStart(24);
    });
    console.log(f.padEnd(10) + cells.join(''));
  }
}

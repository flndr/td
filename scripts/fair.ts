// Fair family comparison: bun run scripts/fair.ts [--seeds N] [--ages 0,2,5] [--secs S]
// Every family on one board (two towers each, sixteen of the best tiles, the family-to-tile assignment rotated
// per seed so no family keeps the best spots), every tower with the same upgrade pattern per age (3 damage,
// 1 rate, 1 third track) and the same build (all picks on path A, B or C, or the bots' plan). The swarm is the
// world age matching the towers' age; the board is kept busy. Reports per family: share of damage, damage per
// gold spent (relative to the board average: 1.00 = par), and gold spent per tower.
import { Game } from '../src/game';
import { FAMILY_IDS, FAMILIES } from '../src/data/ages';
import type { PathIx, Tower, TowerId } from '../src/types';
import { PLANS, spots } from './bots';

export type Build = 'A' | 'B' | 'C' | 'plan' | 'none';

export interface FairResult { dealt: Record<TowerId, number>; spent: Record<TowerId, number>; kills: number; msPerStep: number }

export function fairRun(age: number, build: Build, seed: number, secs = 60, lead = 1, live = 120): FairResult {
  const g = new Game({ seed: 1000 + seed });
  const w = g as unknown as { gold: number; lives: number; wave: number; techLevel: number };
  w.gold = 1e300; w.lives = 1e12; w.techLevel = 5;
  const sp = spots(g, 2.5).slice(0, 16);
  const fams = FAMILY_IDS.filter((f) => FAMILIES[f].firstAge <= age);
  const n = fams.length;
  const mine: Tower[] = [];
  for (let i = 0; i < sp.length && i < n * 2; i++) {
    const f = fams[(i + seed) % n];
    const t = g.build(f, sp[i].c, sp[i].r);
    if (!t) continue;
    mine.push(t);
    let k = 0;
    const path = (): PathIx | null => build === 'none' ? null : build === 'plan' ? PLANS[f][k++] ?? 0 : (('ABC'.indexOf(build)) as PathIx);
    const take = () => { while (t.pendingPicks > 0) { const p = path(); if (p === null || !g.pick(t, p)) break; } };
    take();
    for (;;) {
      g.upgrade(t, 0, 3 - Math.min(3, t.ageUps)); g.upgrade(t, 1, 1); g.upgrade(t, 2, 1);
      while (t.ageUps < 5 && g.upgrade(t, 0, 1) > 0) { /* a capped track: rest into damage */ }
      if (t.age >= age) break;
      if (!g.advance(t, path())) break;
      take();
    }
  }
  w.wave = Math.max(0, (age - lead) * 30 + 12);
  g.start();
  const dealt0 = {} as Record<TowerId, number>;
  // warm-up: let the board fill
  for (let i = 0; i < 60 * 15; i++) { if (g.canCall && g.enemies.length < live) g.callWave(); g.step(1 / 60); }
  for (const f of FAMILY_IDS) dealt0[f] = g.stats.byTower[f].dealt;
  const k0 = g.stats.kills;
  const t0 = performance.now();
  const steps = Math.round(secs * 60);
  for (let i = 0; i < steps; i++) { if (g.canCall && g.enemies.length < live) g.callWave(); g.step(1 / 60); }
  const ms = (performance.now() - t0) / steps;
  const dealt = {} as Record<TowerId, number>, spent = {} as Record<TowerId, number>;
  for (const f of FAMILY_IDS) { dealt[f] = g.stats.byTower[f].dealt - dealt0[f]; spent[f] = 0; }
  for (const t of g.towers) spent[t.type] += t.spent;
  return { dealt, spent, kills: g.stats.kills - k0, msPerStep: ms };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const opt = (name: string, d: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : d; };
  const seeds = Number(opt('--seeds', '4'));
  const secs = Number(opt('--secs', '45'));
  const ages = opt('--ages', '0,1,2,3,4,5').split(',').map(Number);
  const builds = opt('--builds', 'none,A,B,C,plan').split(',') as Build[];
  const lead = Number(opt('--lead', '1')), live = Number(opt('--live', '120'));
  for (const age of ages) {
    console.log(`\n=== towers at age ${age}, swarm of wave ${Math.max(1, (age - lead) * 30 + 12)}+, calls while < ${live} alive (${seeds} seeds, ${secs} s) ===`);
    console.log('build  ' + FAMILY_IDS.map((f) => f.padStart(10)).join('') + '   kills  ms/step');
    for (const b of builds) {
      const D = {} as Record<TowerId, number>, Sp = {} as Record<TowerId, number>;
      for (const f of FAMILY_IDS) { D[f] = 0; Sp[f] = 0; }
      let kills = 0, ms = 0;
      for (let s = 0; s < seeds; s++) {
        const r = fairRun(age, b, s, secs, lead, live);
        for (const f of FAMILY_IDS) { D[f] += r.dealt[f]; Sp[f] += r.spent[f]; }
        kills += r.kills; ms += r.msPerStep;
      }
      const totD = FAMILY_IDS.reduce((a, f) => a + (f === 'rally' ? 0 : D[f]), 0) || 1;
      const totS = FAMILY_IDS.reduce((a, f) => a + (f === 'rally' || !Sp[f] ? 0 : Sp[f]), 0) || 1;
      const par = totD / totS;
      const cell = (f: TowerId) => {
        if (!Sp[f]) return '         -';
        if (f === 'rally') return '    (buff)';
        const share = D[f] / totD, eff = D[f] / Sp[f] / par;
        return `${(share * 100).toFixed(0).padStart(3)}% ${eff.toFixed(2).padStart(5)}`;
      };
      console.log(b.padEnd(6) + ' ' + FAMILY_IDS.map(cell).join('') + `  ${String(Math.round(kills / seeds)).padStart(6)}  ${(ms / seeds).toFixed(3)}`);
      if (b === builds[0]) console.log('spent  ' + FAMILY_IDS.map((f) => (Sp[f] ? (Sp[f] / seeds / 2).toExponential(1) : '-').padStart(10)).join(''));
    }
  }
  console.log('\ncells: share of all damage, then damage per gold relative to the board (1.00 = par). Rally boosts others.');
}

// Is a second weapon worth its points? For every pairing and each of its two synergies, on each of the weapon's
// three forms: one tower with the second weapon against the same form without one (both built in the bots' order,
// scripts/rpg-bots.ts buildWish), as a ratio per column of the profile (crowd / armour / boss) at levels 24 and 40.
// Per synergy it prints its purpose (from its `best`), its purpose column against the weapon's BEST plain form
// (L24, L40; "<<<" under 95, ">>>" over 180), and the three forms' ratios "L24 crowd/armour/boss | L40 ...".
// The whole table takes about 20 seconds. The crowd column tops out near what the test offers, so read crowd at
// level 24 where level 40 says about 100.
//
//   bun scripts/rpg-ratio.ts [weapon ...] [--only=<second,second>]
import { PATHS, WEAPON_IDS, type WeaponId } from '../src/rpg/contract';
import { PAIRS } from '../src/rpg/data';
import { profileOne } from './rpg-balance';
const cols = ['crowd', 'armour', 'boss'] as const;
const LV = [24, 40];
const ws = (process.argv.slice(2).filter((a) => !a.startsWith('-')) as WeaponId[]);
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const prof = (b: string) => { const o: Record<string, number> = {}; for (const L of LV) for (const c of cols) o[c + L] = profileOne(b, L, c).dealt; return o; };
for (const w of ws.length ? ws : WEAPON_IDS) {
  const spec: Record<string, Record<string, number>> = {};
  for (const p of PATHS[w]) spec[p.id] = prof(`${w}/spec/${p.id}`);
  console.log(`== ${w}   forms: ${PATHS[w].map((p) => p.id + ' ' + cols.map((c) => Math.round(spec[p.id][c + 40] / 1000)).join('/')).join('   ')}`);
  for (const s of WEAPON_IDS) {
    const pair = (PAIRS as any)[`${w}+${s}`];
    if (!pair || (only && !only.includes(s))) continue;
    const syns = pair.nodes.filter((n: any) => n.kind === 'hybridKeystone');
    syns.forEach((syn: any, i: number) => {
      const best = (syn.best ?? '').toLowerCase();
      const purpose = /crowd|swarm/.test(best) ? 'crowd' : /one big|boss/.test(best) ? 'boss' : 'armour';
      const cells: string[] = [];
      let top = 0, topAbs = 0;
      for (const p of PATHS[w]) {
        const h = prof(`${w}/hyb/${s}/${i}/${p.id}`);
        const r = (c: string, L: number) => Math.round(100 * h[c + L] / Math.max(1, spec[p.id][c + L]));
        cells.push(`${p.id.slice(0, 5)} ${cols.map((c) => r(c, 24)).join('/')} | ${cols.map((c) => r(c, 40)).join('/')}`);
        // the synergy's worth: its purpose column against the weapon's BEST form in that column
        const bestForm = Math.max(...PATHS[w].map((q) => spec[q.id][purpose + 40]));
        const bestForm24 = Math.max(...PATHS[w].map((q) => spec[q.id][purpose + 24]));
        top = Math.max(top, Math.round(100 * h[purpose + 40] / bestForm));
        topAbs = Math.max(topAbs, Math.round(100 * h[purpose + 24] / bestForm24));
      }
      const flag = (purpose === 'crowd' ? Math.max(top, 0) < 95 || topAbs < 80 : top < 95) ? ' <<<' : top > 180 ? ' >>>' : '';
      console.log(`  ${(s + '/' + i).padEnd(10)} ${syn.name.padEnd(20)} ${purpose.padEnd(6)} vs best form: L24 ${String(topAbs).padStart(3)}  L40 ${String(top).padStart(3)}${flag.padEnd(4)}  ${cells.join('   ')}`);
    });
  }
}

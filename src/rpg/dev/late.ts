// A late board for the stutter test and the late-board measurement: the game's real fight (createTestFight of
// src/rpg/sim, its own commands to place, level, specialise and pair the towers) with 24 towers of mixed guns, a
// late wave running at speed 2. Pure data plus one builder; the build config reads LATE_TOWERS to ship exactly the
// pictures these towers use. Owner: PAGE.
import { createTestFight, type FightTest } from '../sim';
import { PATHS, type WeaponId } from '../contract';
import { WEAPONS } from '../data';
import { LATE_TOWERS } from './late-towers';

export { LATE_TOWERS };

/** A Gunner head and its second weapon (moved here from the removed src/rpg/live/page/combos.ts). */
export type Spec = 'plain' | 'rapid' | 'heavy' | 'precision';
export type Secondary = 'cannon' | 'missile' | 'railgun' | 'arc' | 'beam' | 'plasma';
export interface Combo { spec: Spec; secondary: Secondary | null }

/** The Gunner combinations on the late board (for "from the kept pictures": the 24 towers' sets, Gunners only are
 *  made on the device; the trial's other 12 towers are the other guns and stay baked). */
export function lateGunnerCombos(): Combo[] {
  return LATE_TOWERS.filter((t) => t.weapon === 'gunner').map((t) => ({ spec: t.spec as Spec, secondary: t.secondary }));
}

/** The 24 combinations for "a full late board" made on the device: 24 Gunner combinations, every head with every
 *  second weapon (the trial renders only the Gunner). */
export function lateBoardCombos(all: Combo[]): Combo[] {
  return all.filter((c) => c.secondary !== null).slice(0, 24);
}

/** The late wave: a normal wave of the endgame (not a boss wave), sent with all 24 towers in place. */
export const LATE_WAVE = 92;
export const LATE_SPEED = 2 as const;
export const LATE_SEED = 20261213;
/** Fight seconds run before measuring, so that the wave is on the board. */
export const LATE_WARMUP = 9;

/** Buys a tower its form through the fight's own commands (the path's nodes first, then the keystone). */
function specialise(f: FightTest, id: number, w: WeaponId, path: string, nodes: readonly { id: string; kind: string; path?: string; row: number }[]): void {
  const p = PATHS[w].find((q) => q.id === path);
  if (!p) return;
  const ks = `p:${w}/${p.keystone}`;
  for (let i = 0; i < 90; i++) {
    if (f.buy(id, ks as never).ok) return;
    let bought = false;
    for (const n of [...nodes].sort((a, b) => a.row - b.row)) {
      if (n.kind === 'keystone' || (n.path && n.path !== path)) continue;
      if (f.buy(id, n.id as never).ok) { bought = true; break; }
    }
    if (!bought) return;
  }
}

export interface LateBoard { fight: FightTest; placed: number; formed: number; paired: number; problems: string[] }

/** The late board, built the same way every time (same seed, same towers, same pads), with the wave already
 *  `LATE_WARMUP` fight seconds in. */
export function buildLateBoard(): LateBoard {
  const f = createTestFight({ seed: LATE_SEED, defaultTargeting: true, noDefeat: true });
  f.addGold(1e9);
  const pads: [number, number][] = [];
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) if (f.buildable(c, r)) pads.push([c, r]);
  // spread over the board: every pad in turn from a stride, so the towers stand along the whole lane
  const order: [number, number][] = [];
  const stride = Math.max(1, Math.floor(pads.length / LATE_TOWERS.length));
  for (let k = 0; k < stride && order.length < pads.length; k++) for (let i = k; i < pads.length; i += stride) order.push(pads[i]);
  const problems: string[] = [];
  let placed = 0, formed = 0, paired = 0, at = 0;
  for (const t of LATE_TOWERS) {
    let res = null as ReturnType<FightTest['place']> | null;
    while (at < order.length) {
      const [c, r] = order[at++];
      res = f.place(t.weapon, c, r);
      if (res.ok) break;
    }
    if (!res || !res.ok) { problems.push(`No pad left for ${t.weapon}.`); continue; }
    placed++;
    const id = res.tower.id;
    f.setLevel(id, 40);
    specialise(f, id, t.weapon, t.spec, WEAPONS[t.weapon].primary);
    if (f.tower(id)?.sheet.spec?.id === t.spec) formed++; else problems.push(`${t.weapon} did not reach the form ${t.spec}.`);
    if (t.secondary) {
      const s = f.pickSecondary(id, t.secondary);
      if (s.ok) paired++; else problems.push(`${t.weapon} could not pair with ${t.secondary}.`);
    }
  }
  const sw = f.setWave?.(LATE_WAVE);
  if (sw && !sw.ok) problems.push(`The wave could not be set to ${LATE_WAVE}.`);
  f.callWave();
  f.setSpeed(LATE_SPEED);
  const ticks = Math.round(LATE_WARMUP * 60);
  for (let i = 0; i < ticks && !f.over; i++) f.step();
  return { fight: f, placed, formed, paired, problems };
}

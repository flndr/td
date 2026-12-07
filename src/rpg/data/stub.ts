// Placeholder weapon data until a designer's file replaces it. Owner: the lead.
import { PATHS, type WeaponDef, type WeaponId, type PairDef } from '../contract';

export function stubWeapon(id: WeaponId, name: string): WeaponDef {
  return {
    id, name, line: 'Not designed yet.', noun: 'Shots', delivery: 'projectile', stub: true,
    base: { damage: 48, rate: 10, range: 12, crit: 5, critMult: 2 },
    stats: [], mechanics: [],
    primary: [{ id: `p:${id}/root`, kind: 'attribute', name, glyph: id, col: 2.5, row: 0, ranks: [{ text: `${name} mastery.` }], cost: [1] }],
    secondary: { adds: 'Extra', signature: PATHS[id][0].name, paths: [], stats: [], mechanics: [], nodes: [{ id: `s:${id}/gateway`, kind: 'gateway', name: `${name} mastery`, glyph: 'gateway', col: 2.5, row: 0, ranks: [{ text: 'Not designed yet.' }], cost: [2] }] },
  };
}
export const NO_PAIRS: PairDef[] = [];

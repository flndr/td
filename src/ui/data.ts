// Typed views of the static config for the UI.
import { ENEMIES, META, RARITY, TIER_NAMES, TOWERS, TOWER_ORDER, fmt as cfgFmt, metaCost as cfgMetaCost, shardsFor as cfgShardsFor } from '../config';
import type { EnemyId, MetaDef, TowerDef, TowerId } from '../types';

type TowerInfo = Pick<TowerDef, 'name' | 'role' | 'color' | 'cost' | 'blurb' | 'tracks'>;

export const towerOrder = TOWER_ORDER as readonly TowerId[];
export function tdef(id: TowerId): TowerInfo {
  return (TOWERS as unknown as Record<TowerId, TowerInfo>)[id];
}
export function enemyColor(id: EnemyId): string {
  return (ENEMIES as unknown as Record<EnemyId, { color: string }>)[id].color;
}
export function enemyName(id: EnemyId): string {
  return (ENEMIES as unknown as Record<EnemyId, { name: string }>)[id].name;
}
export const metaDefs = META as readonly MetaDef[];
export const rarity = RARITY as readonly { name: string; color: string }[];
export const tierName = (t: number): string => (TIER_NAMES as readonly string[])[t] ?? String(t + 1);
// config.fmt stops at Qi and then grows without bound ("577057852480Qi"); past that the UI switches
// to a short exponent form ("5.77e26") so prices and gold still fit their boxes.
export const fmt = (n: number): string => {
  if (n !== n) return '0'; // NaN never reaches the screen
  if (isFinite(n) && Math.abs(n) >= 1e21) return n.toExponential(2).replace('e+', 'e');
  return (cfgFmt as (n: number) => string)(n);
};
export const metaCost = (lv: number): number => (cfgMetaCost as (n: number) => number)(lv);
export const shardsFor = (w: number): number => (cfgShardsFor as (n: number) => number)(w);

// "+8% tower damage" at level 3 -> "+24% tower damage"
export function metaEffect(desc: string, lv: number): string {
  return desc.replace(/([+-]?)(\d+(?:\.\d+)?)/, (_m, s: string, v: string) => {
    const total = Math.round(parseFloat(v) * lv * 10) / 10;
    return `${s}${total}`;
  });
}

// Targeting is meaningless for area / support towers.
export const hasTargeting = (t: TowerId): boolean => t !== 'snare' && t !== 'rally' && t !== 'treasury';

export function clock(sec: number): string {
  const s = Math.floor(sec);
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m % 60).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

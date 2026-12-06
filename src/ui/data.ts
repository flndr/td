// Typed views of the static config for the UI.
import { ENEMIES, LIVES_PER_META, META, applyMeta, baseMods, heirloomMul, RARITY, TIER_NAMES, TOWERS, TOWER_ORDER, metaCost as cfgMetaCost, shardsFor as cfgShardsFor } from '../config';
import type { EnemyId, MetaDef, MetaId, MetaLevels, TowerDef, TowerId } from '../types';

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
export { fmt } from './num';
export const metaCost = (lv: number): number => (cfgMetaCost as (n: number) => number)(lv);
export const shardsFor = (w: number): number => (cfgShardsFor as (n: number) => number)(w);

// What a permanent upgrade does at a level, computed with the game's own functions (levels compound).
// Head Start and Hull Plating have no exported function in config.ts: they add START_GOLD-side +60 gold and
// LIVES_PER_META gate strength per level (game.ts constructor), mirrored here.
export function metaEffect(id: MetaId, lv: number): string {
  const base = baseMods();
  const m = applyMeta(baseMods(), { [id]: lv } as MetaLevels);
  const x = (v: number) => `x${(Math.round(v * 100) / 100).toFixed(2)}`;
  switch (id) {
    case 'dmg': return `${x(m.dmg / base.dmg)} tower damage`;
    case 'gold': return `${x(m.gold / base.gold)} gold from kills`;
    case 'xp': return `${x(m.xp / base.xp)} XP`;
    case 'crit': return `+${Math.round((m.crit - base.crit) * 100)}% crit chance`;
    case 'heirloom': return `age steps ${Math.round((1 - heirloomMul({ heirloom: lv })) * 100)}% cheaper`;
    case 'start': return `+${60 * lv} starting gold`;
    case 'lives': return `+${LIVES_PER_META * lv} gate strength`;
  }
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

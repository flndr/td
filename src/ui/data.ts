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
/** What the preview needs of a kind: health, shield fraction, split count, armour, healing. */
export function enemyStats(id: EnemyId): { hp: number; shield: number; split: number; armor: number; heal: number } {
  return (ENEMIES as unknown as Record<EnemyId, { hp: number; shield: number; split: number; armor: number; heal: number }>)[id];
}
/** The next wave's make-up from its kinds and counts (all kinds of a wave share its health scaling): armoured when
 *  Brutes and Wardens carry at least half of its health (shields count as health), healers when Menders come. */
export function waveTraits(groups: readonly { type: EnemyId; count: number }[]): { armoured: boolean; healers: boolean } {
  let total = 0, armour = 0, healers = false;
  const mite = enemyStats('mite').hp;
  for (const g of groups) {
    const d = enemyStats(g.type);
    const hp = g.count * (d.hp * (1 + d.shield) + d.split * mite);
    total += hp;
    if (g.type === 'brute' || g.type === 'shield') armour += hp;
    if (g.type === 'healer' && g.count > 0) healers = true;
  }
  return { armoured: total > 0 && armour / total >= 0.5, healers };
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
/** `machines`: the machine game's words (there are no towers and no age steps there). */
export function metaEffect(id: MetaId, lv: number, machines = false): string {
  const base = baseMods();
  const m = applyMeta(baseMods(), { [id]: lv } as MetaLevels);
  const x = (v: number) => `x${(Math.round(v * 100) / 100).toFixed(2)}`;
  switch (id) {
    case 'dmg': return `${x(m.dmg / base.dmg)} ${machines ? 'machine' : 'tower'} damage`;
    case 'gold': return `${x(m.gold / base.gold)} gold from kills`;
    // the machine game: XP raises YOUR level, and every level is an item pick
    case 'xp': return machines ? `${x(m.xp / base.xp)} XP: your levels come sooner, each an item pick` : `${x(m.xp / base.xp)} XP`;
    case 'crit': return `+${Math.round((m.crit - base.crit) * 100)}% crit chance`;
    case 'heirloom': return `${machines ? 'machine levels' : 'age steps'} ${Math.round((1 - heirloomMul({ heirloom: lv })) * 100)}% cheaper`;
    case 'start': return `+${60 * lv} starting gold`;
    case 'lives': return `+${LIVES_PER_META * lv} gate strength`;
  }
}

/** A permanent upgrade's name as the player reads it. The machine game renames the two whose names mean something
 *  else there now (the Salvage mastery, a machine's overdrive levels); ids and save keys stay as they are. */
export function metaName(def: Pick<MetaDef, 'id' | 'name'>, machines = false): string {
  if (machines && def.id === 'dmg') return 'Tuning';
  if (machines && def.id === 'gold') return 'Scrap Value';
  return def.name;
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

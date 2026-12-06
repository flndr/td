// The tower RPG's rules engine. SKELETON: being filled in now; signatures are final.
import type { MechanicDef, NodeDef, NodeId, NodeState, Offer, PairDef, Sheet, StatDef, StatId, TowerBuild, TreeId, WeaponId } from './contract';
import { RULES } from './data';

const todo = (): never => { throw new Error('rpg model: not implemented yet'); };

export function newBuild(weapon: WeaponId, level = 1): TowerBuild {
  return { weapon, level, xp: 0, ranks: { [`p:${weapon}/root`]: 1 }, secondary: null };
}
export function setLevel(build: TowerBuild, level: number): TowerBuild { return { ...build, level: Math.max(1, Math.min(RULES.levelCap, level)) }; }
export function addXp(build: TowerBuild, xp: number): TowerBuild { return { ...build, xp: build.xp + xp }; }
export function treesOf(build: TowerBuild): TreeId[] {
  return build.secondary ? [`p:${build.weapon}`, `s:${build.secondary}`, `x:${build.weapon}+${build.secondary}`] : [`p:${build.weapon}`];
}
export function treeNodes(_tree: TreeId): NodeDef[] { return todo(); }
export function node(_id: NodeId): NodeDef | undefined { return todo(); }
export function treeOf(id: NodeId): TreeId { return id.split('/')[0] as TreeId; }
export function links(_tree: TreeId): { from: NodeId; to: NodeId }[] { return todo(); }
export function pointsIn(_build: TowerBuild, _tree: TreeId, _path?: string): number { return todo(); }
export function nodeState(_build: TowerBuild, _id: NodeId): NodeState { return todo(); }
export function offer(_build: TowerBuild, _id: NodeId): Offer { return todo(); }
export function buy(_build: TowerBuild, _id: NodeId): TowerBuild | null { return todo(); }
export function secondaryOptions(_build: TowerBuild): { weapon: WeaponId; pair: PairDef | null; can: boolean; blockers: string[] }[] { return todo(); }
export function pickSecondary(_build: TowerBuild, _s: WeaponId): TowerBuild | null { return todo(); }
export function reset(build: TowerBuild): TowerBuild { return { ...build, ranks: { [`p:${build.weapon}/root`]: 1 }, secondary: null }; }
export function sheet(_build: TowerBuild): Sheet { return todo(); }
export function formatStat(_def: StatDef, _value: number): string { return todo(); }
export function statDef(_id: StatId, _build?: TowerBuild): StatDef | undefined { return todo(); }
export type { MechanicDef };

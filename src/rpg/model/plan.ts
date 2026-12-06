// Finds a legal order of purchases that reaches a node: used by the data lint's reachability check, and usable
// by screens ("what would it take?"). Greedy, not optimal: points requirements are filled with the cheapest
// ordinary nodes of that tree or path (never with nodes of an exclusive group).
import type { NodeId, TowerBuild, TreeId, WeaponId } from '../contract';
import type { Model } from './engine';

export interface Plan { build: TowerBuild; steps: NodeId[]; spent: number }

export function planTo(M: Model, start: TowerBuild, target: NodeId, rank = 1): Plan | null {
  let b = start;
  let steps: NodeId[] = [];
  const save = () => ({ b, steps: [...steps] });
  const restore = (s: { b: TowerBuild; steps: NodeId[] }) => { b = s.b; steps = s.steps; };

  const openTree = (tree: TreeId, depth: number): boolean => {
    const [kind, rest] = tree.split(':');
    if (kind === 'p') return rest === b.weapon;
    const s = (kind === 's' ? rest : rest.split('+')[1]) as WeaponId;
    if (kind === 'x' && rest.split('+')[0] !== b.weapon) return false;
    if (b.secondary === s) return true;
    if (b.secondary) return false;
    return acquire(`s:${s}/gateway`, 1, depth + 1);
  };

  const fill = (tree: TreeId, path: string | undefined, points: number, avoid: NodeId, depth: number): boolean => {
    for (let guard = 0; M.pointsIn(b, tree, path) < points; guard++) {
      if (guard > 200) return false;
      const need = points - M.pointsIn(b, tree, path);
      const pool = M.treeNodes(tree).filter((n) => n.id !== avoid && !n.exclusive && n.kind !== 'gateway'
        && (path === undefined || n.path === path) && (b.ranks[n.id] ?? 0) < n.ranks.length);
      const nextCost = (id: NodeId) => M.offer(b, id).cost;
      const byCost = pool.map((n) => ({ id: n.id, cost: nextCost(n.id) }))
        .sort((x, y) => (Number(x.cost > need) - Number(y.cost > need)) || x.cost - y.cost);
      const direct = byCost.find((c) => M.buy(b, c.id));
      if (direct) { b = M.buy(b, direct.id)!; steps.push(direct.id); continue; }
      let done = false;
      for (const c of byCost) {
        const snap = save();
        if (acquire(c.id, (b.ranks[c.id] ?? 0) + 1, depth + 1)) { done = true; break; }
        restore(snap);
      }
      if (!done) return false;
    }
    return true;
  };

  const acquire = (id: NodeId, want: number, depth: number): boolean => {
    if (depth > 40) return false;
    const n = M.node(id);
    if (!n) return false;
    for (let guard = 0; (b.ranks[id] ?? 0) < want; guard++) {
      if (guard > 50) return false;
      if (n.kind === 'gateway') {
        const s = M.treeOf(id).slice(2) as WeaponId;
        const next = M.pickSecondary(b, s);
        if (!next) return false;
        b = next; steps.push(id);
        continue;
      }
      const next = M.buy(b, id);
      if (next) { b = next; steps.push(id); continue; }
      const before = b;
      if (!openTree(M.treeOf(id), depth)) return false;
      if ((b.ranks[id] ?? 0) === 0) {
        for (const r of n.requires ?? []) {
          if ('node' in r) { if (!acquire(r.node, r.rank ?? 1, depth + 1)) return false; }
          else if ('tree' in r) { if (!fill(r.tree, r.path, r.points, id, depth)) return false; }
        }
      }
      if (b === before) return false; // nothing more to do: excluded, too few points or too low a level
    }
    return true;
  };

  if (!acquire(target, rank, 0)) return null;
  return { build: b, steps, spent: M.pointsSpent(b) };
}

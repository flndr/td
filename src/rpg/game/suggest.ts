// The next node to suggest for a tower with points to spend, so that spending is one tap from the board (and
// never blind: the quick sheet shows the model's offer before anything is bought). Only ordinary nodes are
// suggested: never a gateway (a secondary mastery is a choice) nor a node of an exclusive group (keystones).
// Order: the last node bought again if it has a next rank; else the cheapest buyable node in the path of the
// last node; else in the path with the most points; else the cheapest buyable node of the primary tree.
import type { NodeDef, NodeId, TowerBuild, TreeId } from '../contract';
import { node, offer, pointsIn, treeNodes, treeOf, treesOf } from '../model';

export interface Suggestion { node: NodeDef; why: 'repeat' | 'path' | 'cheapest'; pathName: string | null }

const plain = (n: NodeDef) => n.kind !== 'gateway' && !n.exclusive;

function cheapest(b: TowerBuild, nodes: NodeDef[]): NodeDef | null {
  let best: NodeDef | null = null, bestCost = Infinity, bestRow = Infinity;
  for (const n of nodes) {
    if (!plain(n)) continue;
    const o = offer(b, n.id);
    if (!o.can) continue;
    if (o.cost < bestCost || (o.cost === bestCost && n.row < bestRow)) { best = n; bestCost = o.cost; bestRow = n.row; }
  }
  return best;
}

export function suggest(b: TowerBuild, last: NodeId | undefined, names: (tree: TreeId, path: string) => string | null): Suggestion | null {
  const trees = treesOf(b);
  if (last) {
    const n = node(last);
    if (n && plain(n) && trees.includes(treeOf(last))) {
      if (offer(b, last).can) return { node: n, why: 'repeat', pathName: n.path ? names(treeOf(last), n.path) : null };
      if (n.path) {
        const tree = treeOf(last);
        const c = cheapest(b, treeNodes(tree).filter((m) => m.path === n.path));
        if (c) return { node: c, why: 'path', pathName: names(tree, n.path) };
      }
    }
  }
  // the dominant path over every open tree
  let bestTree: TreeId | null = null, bestPath: string | null = null, bestPts = 0;
  for (const tree of trees) {
    const paths = new Set(treeNodes(tree).map((n) => n.path).filter((p): p is string => !!p));
    for (const p of paths) {
      const pts = pointsIn(b, tree, p);
      if (pts > bestPts) { bestPts = pts; bestTree = tree; bestPath = p; }
    }
  }
  if (bestTree && bestPath) {
    const c = cheapest(b, treeNodes(bestTree).filter((n) => n.path === bestPath));
    if (c) return { node: c, why: 'path', pathName: names(bestTree, bestPath) };
  }
  const c = cheapest(b, trees.flatMap((t) => treeNodes(t)));
  return c ? { node: c, why: 'cheapest', pathName: c.path ? names(treeOf(c.id), c.path) : null } : null;
}

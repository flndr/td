// The next node to suggest for a tower with points to spend, so that spending is one tap from the board (and
// never blind: the quick sheet shows the model's offer before anything is bought). A gateway is never suggested
// (a secondary mastery is a choice), nor a hybrid keystone (three to compare). The SPECIALIZATION keystone of the
// path the tower is on IS suggested: a tower that follows the suggestions must end up specialized, not spread
// over three branches (playtest 2). A keystone costs several points, so once its path has the points it asks
// for, the suggestion is to SAVE for it ('save': nothing to buy yet) until it can be bought ('keystone').
// Order: the keystone of the tower's path (buy, or save); else the last node bought again if it has a next rank;
// else the cheapest buyable node in the path of the last node; else in the path with the most points; else the
// cheapest buyable node of the primary tree, then of any open tree.
import { PATHS, type NodeDef, type NodeId, type TowerBuild, type TreeId } from '../contract';
import { node, offer, pointsIn, treeNodes, treeOf, treesOf } from '../model';

export interface Suggestion {
  node: NodeDef;
  /** 'save': `node` is the keystone the tower is saving for (it cannot be bought yet; `need` points in all). */
  why: 'repeat' | 'path' | 'cheapest' | 'keystone' | 'save';
  pathName: string | null;
  /** With 'save': the keystone's cost in points, and the points the tower has. */
  need?: number;
  have?: number;
}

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

/** The specialization keystone of the tower's path: none while the tower owns one; else the keystone of the
 *  primary path with the most points (the last node's path breaks a tie). `can`: the model says it can be bought
 *  now. `saving`: its path has the points it asks for and only the keystone's own cost (or the level) is in the
 *  way, and the tower holds no more points than it costs. */
function keystoneOf(b: TowerBuild, last: NodeId | undefined): { n: NodeDef; path: string; can: boolean; saving: boolean; need: number; have: number } | null {
  const tree = `p:${b.weapon}` as TreeId;
  const paths = PATHS[b.weapon] ?? [];
  if (paths.some((p) => (b.ranks[`${tree}/${p.keystone}` as NodeId] ?? 0) > 0)) return null;
  const lastPath = last && treeOf(last) === tree ? node(last)?.path ?? null : null;
  let best: (typeof paths)[number] | null = null, bestPts = 0;
  for (const p of paths) {
    const pts = pointsIn(b, tree, p.id);
    if (pts > bestPts || (pts === bestPts && pts > 0 && p.id === lastPath)) { best = p; bestPts = pts; }
  }
  if (!best) return null;
  const id = `${tree}/${best.keystone}` as NodeId;
  const n = node(id);
  if (!n) return null;
  const o = offer(b, id);
  // everything it asks for except the level: points in its path or tree, other nodes
  const ready = (n.requires ?? []).every((q) => ('level' in q) || ('node' in q ? (b.ranks[q.node] ?? 0) >= (q.rank ?? 1) : pointsIn(b, q.tree, q.path) >= q.points));
  return { n, path: best.id, can: o.can, saving: !o.can && ready && o.pointsFree <= o.cost, need: o.cost, have: o.pointsFree };
}

export function suggest(b: TowerBuild, last: NodeId | undefined, names: (tree: TreeId, path: string) => string | null): Suggestion | null {
  const trees = treesOf(b);
  const key = keystoneOf(b, last);
  if (key?.can) return { node: key.n, why: 'keystone', pathName: names(`p:${b.weapon}` as TreeId, key.path) };
  if (key?.saving) return { node: key.n, why: 'save', pathName: names(`p:${b.weapon}` as TreeId, key.path), need: key.need, have: key.have };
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
  const c = cheapest(b, treeNodes(`p:${b.weapon}` as TreeId)) ?? cheapest(b, trees.flatMap((t) => treeNodes(t)));
  return c ? { node: c, why: 'cheapest', pathName: c.path ? names(treeOf(c.id), c.path) : null } : null;
}

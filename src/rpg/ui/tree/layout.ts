// Where everything of one tree sits, in world units, from the nodes' col/row grid. Pure: no DOM.
import { PATHS, type NodeDef, type NodeId, type Req, type TreeId, type WeaponId } from '../../contract';
import { WEAPONS } from '../../data';

export type Shape = 'round' | 'hex' | 'gate';

export interface LNode {
  def: NodeDef;
  x: number;
  y: number;
  /** Drawn radius in world units. */
  r: number;
  shape: Shape;
  /** Name printed under the node (keystones always; every node in small trees). */
  label: boolean;
  /** Room the label takes under the node, in world units, without (base) and with all requirement hints. */
  base: number;
  below: number;
}

export interface LTag { path: string; name: string; x: number; y: number; w: number }
export interface LOr { x: number; y: number }
export interface Layout {
  nodes: LNode[];
  byId: Map<NodeId, LNode>;
  tags: LTag[];
  ors: LOr[];
  /** Bounds of everything, labels included. */
  minX: number; minY: number; maxX: number; maxY: number;
  /** Small trees print names and requirement hints under every node. */
  small: boolean;
  colW: number;
  /** Smallest zoom at which no two nodes' 44 px touch areas overlap. */
  noOverlap: number;
  /** Radius of the smallest node (world units). */
  minR: number;
}

export const COL_W = 62;
const ROW_H = 68;
const ROW_H_SMALL = 118;
const TAG_GAP = 34;

export function treeKind(tree: TreeId): 'p' | 's' | 'x' { return tree[0] as 'p' | 's' | 'x'; }

/** The weapon a tree belongs to ('x:' trees: the primary). */
export function treeWeapon(tree: TreeId): WeaponId {
  return tree.slice(2).split('+')[0] as WeaponId;
}

/** Path ids and names of a tree (none for hybrid trees). */
export function treePaths(tree: TreeId): { id: string; name: string }[] {
  const k = treeKind(tree);
  const w = treeWeapon(tree);
  if (k === 'p') return PATHS[w].map((p) => ({ id: p.id, name: p.name }));
  if (k === 's') return WEAPONS[w]?.secondary.paths ?? [];
  return [];
}

export function shapeOf(def: NodeDef): Shape {
  if (def.kind === 'keystone' || def.kind === 'hybridKeystone') return 'hex';
  if (def.kind === 'gateway') return 'gate';
  return 'round';
}

export function layoutTree(tree: TreeId, defs: NodeDef[]): Layout {
  const small = defs.length <= 12;
  const rowH = small ? ROW_H_SMALL : ROW_H;
  const paths = treePaths(tree);
  const pathIds = new Set(paths.map((p) => p.id));
  const pathRows = defs.filter((d) => d.path && pathIds.has(d.path)).map((d) => d.row);
  const tagRow = pathRows.length ? Math.min(...pathRows) : Infinity;
  const gap = Number.isFinite(tagRow) ? TAG_GAP : 0;
  const yOf = (row: number): number => row * rowH + (row >= tagRow ? gap : 0);

  const nodes: LNode[] = defs.map((def) => {
    const shape = shapeOf(def);
    const r = shape === 'hex' ? 31 : shape === 'gate' ? 25 : 21;
    const label = small || shape === 'hex';
    const nameLines = def.name.length > 13 ? 2 : 1;
    const hints = small ? (def.requires ?? []).filter((q) => !('node' in q)).length : 0;
    const base = label ? 10 + (def.ranks.length > 1 ? 8 : 0) + nameLines * 14 : 0;
    return { def, x: def.col * COL_W, y: yOf(def.row), r, shape, label, base, below: base + hints * 12 };
  });
  const byId = new Map(nodes.map((n) => [n.def.id, n]));

  // Path tags: centred over the path's nodes, between the root row and the path's first row.
  const tags: LTag[] = [];
  for (const p of paths) {
    const pn = nodes.filter((n) => n.def.path === p.id);
    if (!pn.length) continue;
    const xs = pn.map((n) => n.x);
    const top = Math.min(...pn.filter((n) => n.def.row === Math.min(...pn.map((m) => m.def.row))).map((n) => n.y - n.r));
    tags.push({ path: p.id, name: p.name, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: top - 20, w: COL_W * 1.6 });
  }

  // "or" chips between neighbouring alternatives of one exclusive group on the same row.
  const ors: LOr[] = [];
  const groups = new Map<string, LNode[]>();
  for (const n of nodes) if (n.def.exclusive) groups.set(n.def.exclusive, [...(groups.get(n.def.exclusive) ?? []), n]);
  for (const g of groups.values()) {
    const sorted = [...g].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1], b = sorted[i];
      if (Math.abs(a.y - b.y) < 8 && b.x - a.x > a.r + b.r + 20) ors.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    const below = n.label ? n.below + 4 : 12;
    minX = Math.min(minX, n.x - Math.max(n.r, n.label ? COL_W * 0.7 : 0));
    maxX = Math.max(maxX, n.x + Math.max(n.r, n.label ? COL_W * 0.7 : 0));
    minY = Math.min(minY, n.y - n.r - 6);
    maxY = Math.max(maxY, n.y + n.r + below);
  }
  for (const t of tags) {
    minX = Math.min(minX, t.x - t.w / 2); maxX = Math.max(maxX, t.x + t.w / 2);
    minY = Math.min(minY, t.y - 14);
  }
  if (!nodes.length) { minX = 0; minY = 0; maxX = 1; maxY = 1; }
  let noOverlap = 0;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const d = Math.max(Math.abs(nodes[i].x - nodes[j].x), Math.abs(nodes[i].y - nodes[j].y));
      if (d > 0) noOverlap = Math.max(noOverlap, 44.5 / d);
    }
  }
  const minR = nodes.length ? Math.min(...nodes.map((n) => n.r)) : 21;
  return { nodes, byId, tags, ors, minX: minX - 4, minY: minY - 6, maxX: maxX + 4, maxY: maxY + 6, small, colW: COL_W, noOverlap, minR };
}

/** A short hint of a node's tree-point and level requirements ("Rapid Fire 2/4"), for small trees. */
export function reqHints(reqs: Req[] | undefined, have: (tree: TreeId, path?: string) => number, level: number): { text: string; met: boolean }[] {
  const out: { text: string; met: boolean }[] = [];
  for (const q of reqs ?? []) {
    if ('points' in q) {
      const name = q.path ? (treePaths(q.tree).find((p) => p.id === q.path)?.name ?? q.path) : treeKind(q.tree) === 'x' ? 'Synergy' : treeName(q.tree, true);
      const h = have(q.tree, q.path);
      out.push({ text: `${name} ${Math.min(h, q.points)}/${q.points}`, met: h >= q.points });
    } else if ('level' in q) {
      out.push({ text: `Lv ${q.level}`, met: level >= q.level });
    }
  }
  return out;
}

export function treeName(tree: TreeId, short = false): string {
  const k = treeKind(tree);
  if (k === 'x') {
    const [a, b] = tree.slice(2).split('+') as WeaponId[];
    return `${WEAPONS[a]?.name ?? a} + ${WEAPONS[b]?.name ?? b}${short ? '' : ' Synergy'}`;
  }
  const w = treeWeapon(tree);
  return `${WEAPONS[w]?.name ?? w}${short ? '' : ' Mastery'}`;
}

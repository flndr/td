// Where everything of one tree sits, in world units, from the nodes' col/row grid. Pure: no DOM.
import { PATHS, type NodeDef, type NodeId, type Req, type TreeId, type WeaponId } from '../../contract';
import { WEAPONS } from '../../data';

export type Shape = 'round' | 'hex' | 'gate';

export interface LNode {
  def: NodeDef;
  x: number;
  y: number;
  /** Drawn radius in world units (at zoom 1 a world unit is a CSS pixel). */
  r: number;
  shape: Shape;
  /** Every node prints its name under it. */
  label: boolean;
  /** Width the name may take (world units) and its lines (1 or 2; longer names end in an ellipsis). */
  lw: number;
  lines: 1 | 2;
  /** Room the label takes under the node, without (base) and with all requirement hints. */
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
  /** Requirement hints ("Charge 2/4") are printed under nodes (only where there is room for them). */
  small: boolean;
  colW: number;
  /** Smallest zoom at which no two nodes' 44 px touch areas overlap. */
  noOverlap: number;
  /** Radius of the smallest node (world units). */
  minR: number;
}

/** Line height of node names (px at zoom 1; the font is 12 px). */
export const NAME_LH = 14;
const TAG_GAP = 26;
const HINT_LH = 13;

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

/**
 * Lays a tree out FOR A BOX (w x h CSS px), so that at zoom 1 the whole tree, keystones and names included, fills
 * it: the columns share the width, the rows share the height. Node size and name lines follow the room a row has
 * (two lines of name where they fit, else one); a node's touch area stays 44 px whatever it draws (TreeView).
 * Without a box (or a tiny one) a phone-sized default is used.
 */
export function layoutTree(tree: TreeId, defs: NodeDef[], box?: { w: number; h: number }): Layout {
  const W = Math.max(300, box?.w ?? 390), H = Math.max(300, box?.h ?? 440);
  const paths = treePaths(tree);
  const pathIds = new Set(paths.map((p) => p.id));
  const pathRows = defs.filter((d) => d.path && pathIds.has(d.path)).map((d) => d.row);
  const tagRow = pathRows.length ? Math.min(...pathRows) : Infinity;
  const gap = Number.isFinite(tagRow) ? TAG_GAP : 0;
  const cols = defs.map((d) => d.col), rowsAll = defs.map((d) => d.row);
  const c0 = cols.length ? Math.min(...cols) : 0, c1 = cols.length ? Math.max(...cols) : 0;
  const r1 = rowsAll.length ? Math.max(...rowsAll) : 0;
  // columns: the span of columns plus one cell for the outer half-labels, capped so that wide screens stay compact
  const colW = Math.min(96, Math.max(50, (W - 8) / (c1 - c0 + 1)));
  // rows: what is left of the height after the path tags, shared by the rows; capped for short trees
  const rowH = Math.min(124, Math.max(46, (H - 8 - gap) / (r1 + 1)));
  const lines: 1 | 2 = rowH >= 30 + 4 + 2 * NAME_LH ? 2 : 1;
  const d = Math.max(26, Math.min(44, rowH - 4 - lines * NAME_LH));
  const roomHints = rowH - d - 4 - lines * NAME_LH;
  const small = roomHints >= HINT_LH;
  const x0 = (W - (c1 - c0) * colW) / 2 - c0 * colW - 8; // a little left: rank and cost chips sit right of nodes
  const yOf = (row: number): number => 4 + d / 2 + row * rowH + (row >= tagRow ? gap : 0);

  const nodes: LNode[] = defs.map((def) => {
    const shape = shapeOf(def);
    const r = (shape === 'hex' ? d * 1.18 : shape === 'gate' ? d * 1.1 : d) / 2;
    // the name may use the room to its nearest neighbour on the same row
    const near = defs.filter((o) => o !== def && o.row === def.row).map((o) => Math.abs(o.col - def.col));
    const span = near.length ? Math.min(...near) : 2;
    const x = x0 + def.col * colW;
    // ... and stays inside the box
    const lw = Math.max(48, Math.min(colW * 1.9, span * colW - 6, 2 * (x - 2), 2 * (W - x - 2)));
    const hints = small ? Math.min(2, (def.requires ?? []).filter((q) => !('node' in q)).length) : 0;
    const base = 2 + lines * NAME_LH;
    return { def, x, y: yOf(def.row), r, shape, label: true, lw, lines, base, below: base + hints * HINT_LH };
  });
  const byId = new Map(nodes.map((n) => [n.def.id, n]));

  // Path tags: centred over the path's nodes, between the root row and the path's first row.
  const tags: LTag[] = [];
  for (const p of paths) {
    const pn = nodes.filter((n) => n.def.path === p.id);
    if (!pn.length) continue;
    const xs = pn.map((n) => n.x);
    const top = Math.min(...pn.filter((n) => n.def.row === Math.min(...pn.map((m) => m.def.row))).map((n) => n.y - n.r));
    tags.push({ path: p.id, name: p.name, x: (Math.min(...xs) + Math.max(...xs)) / 2, y: top - gap / 2 - 2, w: colW * 1.6 });
  }

  // "or" chips between neighbouring alternatives of one exclusive group on the same row.
  const ors: LOr[] = [];
  const groups = new Map<string, LNode[]>();
  for (const n of nodes) if (n.def.exclusive) groups.set(n.def.exclusive, [...(groups.get(n.def.exclusive) ?? []), n]);
  for (const g of groups.values()) {
    const sorted = [...g].sort((a, b) => a.x - b.x);
    for (let i = 1; i < sorted.length; i++) {
      const a = sorted[i - 1], b = sorted[i];
      if (Math.abs(a.y - b.y) < 8 && b.x - a.x > a.r + b.r + 30) ors.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x - Math.max(n.r + 2, n.lw / 2));
    maxX = Math.max(maxX, n.x + Math.max(n.r + 26, n.lw / 2)); // the rank and cost chips sit right of the node
    minY = Math.min(minY, n.y - n.r - 4);
    maxY = Math.max(maxY, n.y + n.r + n.below);
  }
  for (const t of tags) {
    minX = Math.min(minX, t.x - t.w / 2); maxX = Math.max(maxX, t.x + t.w / 2);
    minY = Math.min(minY, t.y - 12);
  }
  if (!nodes.length) { minX = 0; minY = 0; maxX = 1; maxY = 1; }
  let noOverlap = 0;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dd = Math.max(Math.abs(nodes[i].x - nodes[j].x), Math.abs(nodes[i].y - nodes[j].y));
      if (dd > 0) noOverlap = Math.max(noOverlap, 44.5 / dd);
    }
  }
  const minR = nodes.length ? Math.min(...nodes.map((n) => n.r)) : 14;
  return { nodes, byId, tags, ors, minX: minX - 2, minY: minY - 2, maxX: maxX + 2, maxY: maxY + 2, small, colW, noOverlap, minR };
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

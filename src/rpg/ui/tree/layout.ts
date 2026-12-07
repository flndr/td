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
  /** Width the name takes (world units), its shift from the node's centre (a name at the edge of the box or
   *  beside a free cell moves sideways instead of being cut), its lines (1 to 3, broken between words) and
   *  whether it uses the smaller type (only where that saves a line). `name` is the name as drawn (a word too
   *  long for its room carries a soft hyphen). */
  name: string;
  lw: number;
  dx: number;
  lines: 1 | 2 | 3;
  smallType: boolean;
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
/** Width of a name at the label's type size (px): the tree view measures with the real font; without one (tests)
 *  an estimate. */
export type Measure = (text: string, small: boolean) => number;
const estimate: Measure = (t, small) => t.length * (small ? 6.2 : 7.0);
/** Type sizes the measure is for: names at zoom 1 (the fit view on a phone), and the smaller type. */
export const NAME_PX = 11.5, NAME_PX_SMALL = 10.5;

const SHY = '\u00ad';
/** A piece of a line as drawn: a soft hyphen at its end shows as "-". */
const drawn = (t: string): string => (t.endsWith(SHY) ? t.slice(0, -1).trimEnd() + '-' : t.replace(new RegExp(SHY, 'g'), '').trimEnd());

/** Lines a name needs in `w` px, broken after spaces, hyphens and soft hyphens (never elsewhere inside a word);
 *  Infinity when a piece is wider than `w`. */
export function nameLines(text: string, w: number, m: (t: string) => number): number {
  const parts = text.split(/(?<=[\s\u00ad-])/);
  let lines = 1, cur = '';
  for (const p of parts) {
    const next = cur + p;
    if (m(drawn(next)) <= w) { cur = next; continue; }
    if (m(drawn(p)) > w) return Infinity;
    if (cur) lines++;
    cur = p;
  }
  return lines;
}

/** A word wider than `w` gets a soft hyphen where its first part (with the hyphen) still fits, preferably after a
 *  vowel and before a consonant ("Overpene-tration"); every other word is left whole. */
export function hyphenate(text: string, w: number, m: (t: string) => number): string {
  return text.split(' ').map((word) => {
    if (m(word) <= w || word.length < 7) return word;
    let best = -1, nice = -1;
    for (let i = 3; i <= word.length - 3; i++) {
      if (m(word.slice(0, i) + '-') > w) break;
      best = i;
      if (/[aeiouy]/i.test(word[i - 1]) && !/[aeiouy]/i.test(word[i])) nice = i;
    }
    const at = nice > 0 && nice >= best - 3 ? nice : best;
    return at > 0 ? word.slice(0, at) + SHY + word.slice(at) : word;
  }).join(' ');
}

export function layoutTree(tree: TreeId, defs: NodeDef[], box?: { w: number; h: number }, measure: Measure = estimate): Layout {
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
  const x0 = (W - (c1 - c0) * colW) / 2 - c0 * colW - 8; // a little left: rank and cost chips sit right of nodes

  // Names: each may use the room to the middle between it and its neighbours on the same row (to the box's edge
  // where it has none), up to two cells wide; it is centred under its node and moves sideways only as far as
  // that room asks. It takes as few lines as it can (1 to 3, broken between words), in the smaller type only
  // where that saves a line.
  const names = defs.map((def) => {
    const x = x0 + def.col * colW;
    const row = defs.filter((o) => o !== def && o.row === def.row);
    const left = row.filter((o) => o.col < def.col).map((o) => (def.col - o.col) * colW / 2 - 3);
    const right = row.filter((o) => o.col > def.col).map((o) => (o.col - def.col) * colW / 2 - 3);
    const cap = colW * 1.9;
    const roomL = Math.min(cap, left.length ? Math.min(...left) : x - 2);
    const roomR = Math.min(cap, right.length ? Math.min(...right) : W - x - 2);
    const room = Math.max(40, Math.min(cap, roomL + roomR));
    const fit = (small: boolean) => {
      const m = (t: string) => measure(t, small);
      const text = hyphenate(def.name, room - 2, m);
      const n = nameLines(text, room - 2, m);
      // the width the name really takes on that many lines (shortest box that keeps the line count)
      let w = room - 2;
      if (Number.isFinite(n)) { let lo = 20, hi = room - 2; while (hi - lo > 1) { const mid = (lo + hi) / 2; if (nameLines(text, mid, m) <= n) hi = mid; else lo = mid; } w = hi; }
      return { n, w: Math.ceil(w) + 2, text };
    };
    const big = fit(false), sm = fit(true);
    const useSmall = sm.n < big.n;
    const f = useSmall ? sm : big;
    const lines = Math.max(1, Math.min(3, Number.isFinite(f.n) ? f.n : 3)) as 1 | 2 | 3;
    const lw = Math.max(40, Math.min(room, f.w));
    // centred under the node, moved into its room where needed
    const dx = Math.max(-roomL + lw / 2, Math.min(roomR - lw / 2, 0));
    return { x, lw, dx, lines, smallType: useSmall, name: f.text };
  });
  const rowsN = r1 + 1;
  const rowLines = Array.from({ length: rowsN }, (_, r) => Math.max(1, ...defs.map((d, i) => (d.row === r ? names[i].lines : 1))));
  // rows: what is left of the height after the path tags and the names, shared by the rows; a row whose names
  // need more lines gets that much more room (the nodes shrink to make the whole tree fit, never under 24 px)
  const nameRoom = rowLines.reduce((a, l) => a + 4 + l * NAME_LH, 0);
  const uniform = Math.min(124, Math.max(46, (H - 8 - gap) / rowsN));
  const two = uniform >= 30 + 4 + 2 * NAME_LH && rowLines.every((l) => l <= 2);
  const lines: 1 | 2 = two ? 2 : 1;
  const d = two ? Math.max(26, Math.min(44, uniform - 4 - 2 * NAME_LH)) : Math.max(24, Math.min(44, (H - 8 - gap - nameRoom) / rowsN));
  const rowH = (r: number): number => (two ? uniform : d + 4 + rowLines[r] * NAME_LH);
  const roomHints = two ? uniform - d - 4 - 2 * NAME_LH : 0;
  const small = roomHints >= HINT_LH;
  const rowY: number[] = [];
  for (let r = 0, y = 4 + d / 2; r < rowsN; y += rowH(r), r++) rowY.push(y);
  const yOf = (row: number): number => {
    const r = Math.max(0, Math.min(rowsN - 1, Math.floor(row)));
    return rowY[r] + (row - r) * rowH(r) + (row >= tagRow ? gap : 0);
  };

  const nodes: LNode[] = defs.map((def, i) => {
    const shape = shapeOf(def);
    const r = (shape === 'hex' ? d * 1.18 : shape === 'gate' ? d * 1.1 : d) / 2;
    const nm = names[i];
    const ln = two ? Math.max(lines, nm.lines) as 1 | 2 | 3 : nm.lines;
    const hints = small ? Math.min(2, (def.requires ?? []).filter((q) => !('node' in q)).length) : 0;
    const base = 2 + ln * NAME_LH;
    return { def, name: nm.name, x: nm.x, y: yOf(def.row), r, shape, label: true, lw: nm.lw, dx: nm.dx, lines: ln, smallType: nm.smallType, base, below: base + hints * HINT_LH };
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
    minX = Math.min(minX, n.x - Math.max(n.r + 2, n.lw / 2 - n.dx));
    maxX = Math.max(maxX, n.x + Math.max(n.r + 26, n.lw / 2 + n.dx)); // the rank and cost chips sit right of the node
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

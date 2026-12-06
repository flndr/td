// Geometry of the mastery tree. Pure: positions and link paths in the tree's own units, for two arrangements of the
// same graph. 'bands' (phone): lanes are horizontal bands stacked down the page, grades run left to right.
// 'columns' (wide screens): the transpose, lanes side by side, grades top to bottom.
// Everything is laid out on two axes, u (the grade axis) and v (the lane axis), and mapped to x and y at the end.
import type { PathId } from '../data/abilities';
import type { Grade, MasteryId, NodeId } from './contract';
import { GRADES, type Tree, type TreeNode } from './model';

export type Mode = 'bands' | 'columns';
export type LinkKind = 'spine' | 'branch' | 'rail' | 'coupling' | 'rank';

export interface NodeGeo { id: NodeId; x: number; y: number; r: number }
export interface LinkGeo { key: string; from: NodeId; to: NodeId; kind: LinkKind; lane: MasteryId; d: string }
export interface PathLabelGeo { id: PathId; x: number; y: number; max: number; rotate: boolean }
export interface LaneGeo {
  id: MasteryId;
  /** The lane's plate. */
  x: number; y: number; w: number; h: number;
  /** Where its name starts, and where its right-aligned (bands) or second-line (columns) note goes. */
  title: { x: number; y: number };
  note: { x: number; y: number; end: boolean };
  /** Start and end of its spine conduit. */
  spine: { x1: number; y1: number; x2: number; y2: number };
  paths: PathLabelGeo[];
}
export interface GradeGeo { grade: Grade; /** Extent along the grade axis. */ a: number; b: number; /** Centre. */ c: number }
export interface TreeLayout {
  mode: Mode;
  w: number; h: number;
  /** Side of the square every node can be tapped in. */
  hit: number;
  nodes: Record<string, NodeGeo>;
  links: LinkGeo[];
  lanes: LaneGeo[];
  grades: GradeGeo[];
  /** Where the grade area starts and ends across the lanes (for shading locked columns). */
  across: { a: number; b: number };
}

interface Spec {
  uc: (g: number) => number; uPitch: number; uEnd: number; uStart: number;
  vStart: number;
  /** Offsets inside a lane along v. */
  head: number; spine: number; branch: readonly [number, number, number]; laneSize: number;
  seam: number; seamEmpty: number;
  rCore: number; rTier: number; rSyn: number; hit: number;
  /** How far before its column a coupling rod runs. */
  rod: number;
}
const BANDS: Spec = {
  uc: (g) => 41 + 57 * g, uPitch: 57, uStart: 0, uEnd: 360,
  vStart: 2,
  head: 26, spine: 52, branch: [101, 148, 195], laneSize: 221,
  seam: 48, seamEmpty: 10,
  rCore: 21, rTier: 17, rSyn: 15, hit: 46,
  rod: 25,
};
const COLUMNS: Spec = {
  uc: (g) => 112 + 86 * g, uPitch: 86, uStart: 66, uEnd: 590,
  vStart: 44,
  head: 0, spine: 26, branch: [66, 102, 138], laneSize: 156,
  seam: 20, seamEmpty: 20,
  rCore: 18, rTier: 14, rSyn: 13, hit: 30,
  rod: 27,
};

/** A polyline with rounded corners as an SVG path. */
function route(pts: readonly (readonly [number, number])[]): string {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const [x, y] = pts[i];
    const next = pts[i + 1];
    if (!next) { d += `L${f(x)} ${f(y)}`; break; }
    const [px, py] = pts[i - 1];
    const l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(next[0] - x, next[1] - y);
    const r = Math.min(6, l1 / 2, l2 / 2);
    const ax = x - ((x - px) / l1) * r, ay = y - ((y - py) / l1) * r;
    const bx = x + ((next[0] - x) / l2) * r, by = y + ((next[1] - y) / l2) * r;
    d += `L${f(ax)} ${f(ay)}Q${f(x)} ${f(y)} ${f(bx)} ${f(by)}`;
  }
  return d;
}
const f = (n: number): string => String(Math.round(n * 10) / 10);

export function layoutTree(tree: Tree, mode: Mode): TreeLayout {
  const S = mode === 'bands' ? BANDS : COLUMNS;
  const bands = mode === 'bands';
  /** (u, v) -> [x, y] */
  const P = (u: number, v: number): [number, number] => (bands ? [u, v] : [v, u]);
  const nodes: Record<string, NodeGeo> = {};
  const links: LinkGeo[] = [];
  const lanes: LaneGeo[] = [];
  const radius = (n: TreeNode): number => (n.kind === 'core' ? S.rCore : n.kind === 'tier' ? S.rTier : S.rSyn);
  const put = (n: TreeNode, u: number, v: number): void => { const [x, y] = P(u, v); nodes[n.id] = { id: n.id, x, y, r: radius(n) }; };

  // lanes along v, with a seam after each (taller where synergies sit)
  const laneV: number[] = [];
  const seamV: number[] = [];
  let v = S.vStart;
  tree.lanes.forEach((l, i) => {
    laneV.push(v);
    v += S.laneSize;
    const next = tree.lanes[i + 1];
    if (!next) return;
    const has = tree.synergies.some((s) => s.lane === l.id && s.laneB === next.id);
    const size = has ? S.seam : S.seamEmpty;
    seamV.push(v + size / 2);
    v += size;
  });
  const vEnd = v + (bands ? 2 : 4);

  /** Columns in which a coupling rod runs through a lane's branch rows (the lane is the upper one of the pair). */
  const rodsIn = (m: MasteryId): number[] => tree.synergies.filter((s) => s.lane === m).map((s) => s.column);

  tree.lanes.forEach((l, i) => {
    const v0 = laneV[i];
    for (const c of l.core) put(c, S.uc(c.column), v0 + S.spine);
    for (const p of l.paths) for (const t of p.tiers) put(t, S.uc(t.column), v0 + S.branch[p.ix]);

    // links: the spine conduit, each branch, and the rail from a core node to the tiers of its column
    const seg = (a: TreeNode, b: TreeNode, kind: LinkKind): void => {
      const A = nodes[a.id], B = nodes[b.id];
      const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
      const ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
      links.push({
        key: `${a.id}>${b.id}`, from: a.id, to: b.id, kind, lane: l.id,
        d: `M${f(A.x + ux * A.r)} ${f(A.y + uy * A.r)}L${f(B.x - ux * B.r)} ${f(B.y - uy * B.r)}`,
      });
    };
    for (let g = 1; g < l.core.length; g++) seg(l.core[g - 1], l.core[g], 'spine');
    for (const p of l.paths) {
      p.tiers.forEach((t, k) => {
        seg(l.core[t.column], t, 'rail');
        if (k > 0) seg(p.tiers[k - 1], t, 'branch');
      });
    }

    // the lane's plate, its name and its path labels
    const rods = rodsIn(l.id);
    const [x, y] = P(S.uStart, v0);
    const [w, h] = bands ? [S.uEnd - S.uStart, S.laneSize] : [S.laneSize, S.uEnd - S.uStart];
    const first = S.uc(0), last = S.uc(5);
    const [sx1, sy1] = P(first, v0 + S.spine), [sx2, sy2] = P(last, v0 + S.spine);
    const paths: PathLabelGeo[] = l.paths.map((p) => {
      const firstU = S.uc(p.tiers[0]?.column ?? 5);
      if (bands) {
        const start = rods.includes(0) ? 22 : 8;
        return { id: p.id, x: start, y: v0 + S.branch[p.ix], max: Math.max(24, firstU - 30 - start), rotate: false };
      }
      const bottom = firstU - S.rTier - 20;
      return { id: p.id, x: v0 + S.branch[p.ix], y: bottom, max: Math.max(24, bottom - (S.uStart + 6)), rotate: true };
    });
    lanes.push({
      id: l.id, x, y, w, h,
      title: bands ? { x: 30, y: v0 + 18 } : { x: v0 + 30, y: 27 },
      note: bands ? { x: S.uEnd - 8, y: v0 + 18, end: true } : { x: v0 + 8, y: 48, end: false },
      spine: { x1: sx1, y1: sy1, x2: sx2, y2: sy2 },
      paths,
    });
  });

  // synergies on the seams, coupled to both spines
  tree.lanes.forEach((l, i) => {
    const next = tree.lanes[i + 1];
    if (!next) return;
    const here = tree.synergies.filter((s) => s.lane === l.id && s.laneB === next.id);
    const sv = seamV[i];
    const perColumn = new Map<number, number>();
    for (const s of here) {
      const k = perColumn.get(s.column) ?? 0;
      perColumn.set(s.column, k + 1);
      const u = S.uc(s.column) + k * (S.rSyn * 2 + 4); // several ranks in one column sit side by side
      put(s, u, sv);
      const coreA = l.core[s.column], coreB = next.core[s.column];
      const av = laneV[i] + S.spine, bv = laneV[i + 1] + S.spine;
      const cu = S.uc(s.column);
      // to the lane before: out of the node against the grade axis, along the gutter beside the column, into the socket
      links.push({
        key: `${coreA.id}>${s.id}`, from: coreA.id, to: s.id, kind: 'coupling', lane: l.id,
        d: route([P(u - S.rSyn, sv), P(cu - S.rod, sv), P(cu - S.rod, av), P(cu - S.rCore, av)]),
      });
      // to the lane after: straight across the seam into the socket
      links.push({
        key: `${coreB.id}>${s.id}`, from: coreB.id, to: s.id, kind: 'coupling', lane: next.id,
        d: route([P(u, sv + S.rSyn), P(cu, bv - S.rCore)]),
      });
      if (s.rank > 1) {
        const below = here.find((o) => o.rank === s.rank - 1);
        const B = below && nodes[below.id];
        if (below && B) {
          const [bu] = bands ? [B.x] : [B.y];
          const off = sv + (bands ? 7 : 6);
          links.push({ key: `${below.id}>${s.id}`, from: below.id, to: s.id, kind: 'rank', lane: l.id, d: route([P(bu + S.rSyn - 3, off), P(u - S.rSyn + 3, off)]) });
        }
      }
    }
  });

  const grades: GradeGeo[] = GRADES.map((g) => ({
    grade: g,
    a: g === 0 ? S.uStart : S.uc(g) - S.uPitch / 2,
    b: g === 5 ? S.uEnd : S.uc(g) + S.uPitch / 2,
    c: S.uc(g),
  }));
  const [w, h] = bands ? [S.uEnd, vEnd] : [vEnd, S.uEnd + 4];
  return { mode, w, h, hit: S.hit, nodes, links, lanes, grades, across: { a: S.vStart - 2, b: vEnd } };
}

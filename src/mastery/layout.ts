// Geometry of the mastery tree. Pure: positions and link paths in the tree's own units.
// Two arrangements of the same graph:
//  'bands'   lanes are horizontal bands stacked down the page, grades run left to right (phone, and a machine's
//            own tree everywhere). A machine's tree is its two lanes with the pair's combination lane between
//            their spines: the first lane is drawn mirrored (branches above its spine), so both spines face the
//            combination lane and every combination node is coupled straight to the two sockets of its column.
//  'columns' the transpose, lanes side by side, grades top to bottom: the wall chart of all eight lanes.
// Everything is laid out on two axes, u (the grade axis) and v (the lane axis), and mapped to x and y at the end.
import type { PathId } from '../data/abilities';
import type { Grade, MasteryId, NodeId } from './contract';
import { GRADES, pairOf, type PairInfo, type Tree, type TreeNode } from './model';

export type Mode = 'bands' | 'columns';
export type LinkKind = 'spine' | 'branch' | 'rail' | 'coupling' | 'rank';

/** Where a node's name is written, relative to its centre. */
export interface NameGeo { dx: number; dy: number; anchor: 'start' | 'middle' | 'end'; /** Lines stack upwards (the last line is nearest the node). */ up: boolean; max: number }
export interface NodeGeo { id: NodeId; x: number; y: number; r: number; name: NameGeo | null }
export interface LinkGeo {
  key: string; from: NodeId; to: NodeId; kind: LinkKind; lane: MasteryId; d: string;
  /** Rails only: the other tier nodes of the column the straight line passes behind, nearest the core first. */
  via?: readonly NodeId[];
}
export interface PathLabelGeo { id: PathId; x: number; y: number; max: number; rotate: boolean }
export interface LaneGeo {
  id: MasteryId;
  /** Drawn mirrored: its spine on the far side, its branches before it (the first lane of a machine's tree). */
  flipped: boolean;
  /** The lane's plate. */
  x: number; y: number; w: number; h: number;
  /** Its name: along the band's edge on the phone (rotated), above the column on the wall chart. */
  title: { x: number; y: number; rotate: boolean };
  /** Wall chart only: where the line under its name goes. */
  note: { x: number; y: number } | null;
  /** Start and end of its spine conduit. */
  spine: { x1: number; y1: number; x2: number; y2: number };
  paths: PathLabelGeo[];
}
/** The combination lane of a machine's two masteries. */
export interface FusionGeo {
  pair: PairInfo;
  /** The lane above it and the lane below it. */
  first: MasteryId; second: MasteryId;
  x: number; y: number; w: number; h: number;
  /** Its conduit, from the band's edge to its last node. */
  conduit: { x1: number; y1: number; x2: number; y2: number };
  /** Where the pair's name is written (null when a node sits where it would go). */
  name: { x: number; y: number; max: number } | null;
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
  fusion: FusionGeo | null;
  grades: GradeGeo[];
  /** Where the grade area starts and ends across the lanes (for shading locked columns). */
  across: { a: number; b: number };
}
export interface LayoutOptions {
  /** The lanes to draw, in order. Default: every lane of the tree. */
  lanes?: readonly MasteryId[];
  /** A machine's own tree ('bands' only): the first lane mirrored and, with two lanes, the pair's combination
   *  lane between the two spines. Without it lanes are simply stacked and no combination node is placed. */
  machine?: boolean;
  /** Write every node's name beside its socket ('bands' only). */
  names?: boolean;
}

interface Rows { spine: number; branch: readonly [number, number, number]; size: number }
interface Spec {
  uc: (g: number) => number; uPitch: number; uEnd: number; uStart: number;
  vStart: number; gap: number;
  plain: Rows; named: Rows;
  /** The combination lane: its size along v, and how far its nodes sit from a spine's centre line. */
  fuse: number; fuseOff: number;
  rCore: number; rTier: number; rSyn: number; hit: number;
}
const BANDS: Spec = {
  uc: (g) => 47 + 55 * g, uPitch: 55, uStart: 0, uEnd: 360,
  vStart: 2, gap: 10,
  plain: { spine: 27, branch: [76, 123, 170], size: 196 },
  named: { spine: 27, branch: [100, 170, 240], size: 286 },
  fuse: 64, fuseOff: 59,
  rCore: 21, rTier: 17, rSyn: 17, hit: 46,
};
const COLUMNS: Spec = {
  uc: (g) => 112 + 86 * g, uPitch: 86, uStart: 66, uEnd: 590,
  vStart: 44, gap: 20,
  plain: { spine: 26, branch: [66, 102, 138], size: 156 },
  named: { spine: 26, branch: [66, 102, 138], size: 156 },
  fuse: 0, fuseOff: 0,
  rCore: 18, rTier: 14, rSyn: 13, hit: 30,
};
/** Width a name beside a socket may take, and its line height. */
export const NAME_WIDTH = 52;
export const NAME_LINE = 12;
/** Font size of those names (viewBox units, about CSS px at phone width: the tree is drawn 360 wide). */
export const NAME_SIZE = 11;
/** Width of the tab along a band's edge that carries the lane's name (phone arrangement). */
export const TAB = 15;

const f = (n: number): string => String(Math.round(n * 10) / 10);

/** A rail's path when the straight line would pass behind sockets the machine does not own: it swings round each
 *  of those (towards the later grades), so a lit rail never reads as running through an unlit socket. */
export function railPath(L: TreeLayout, k: LinkGeo, owned: (id: string) => boolean): string {
  const skip = (k.via ?? []).filter((id) => !owned(id) && L.nodes[id]);
  if (!skip.length) return k.d;
  const A = L.nodes[k.from], B = L.nodes[k.to];
  const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
  const dx = (B.x - A.x) / len, dy = (B.y - A.y) / len;
  // bulge along the grade axis: x on the phone, y on the wall chart
  const bx = L.mode === 'bands' ? 1 : 0, by = L.mode === 'bands' ? 0 : 1;
  let d = `M${f(A.x + dx * A.r)} ${f(A.y + dy * A.r)}`;
  for (const id of skip) {
    const V = L.nodes[id];
    const R = V.r + 5, c = R * 1.33;
    const ex = V.x - dx * R, ey = V.y - dy * R, ox = V.x + dx * R, oy = V.y + dy * R;
    d += `L${f(ex)} ${f(ey)}C${f(ex + bx * c)} ${f(ey + by * c)} ${f(ox + bx * c)} ${f(oy + by * c)} ${f(ox)} ${f(oy)}`;
  }
  return d + `L${f(B.x - dx * B.r)} ${f(B.y - dy * B.r)}`;
}

export function layoutTree(tree: Tree, mode: Mode, opts: LayoutOptions = {}): TreeLayout {
  const S = mode === 'bands' ? BANDS : COLUMNS;
  const bands = mode === 'bands';
  const machine = bands && !!opts.machine;
  const named = bands && !!opts.names;
  const R = named ? S.named : S.plain;
  const ids = (opts.lanes ?? tree.lanes.map((l) => l.id)).filter((m) => tree.lane[m]);
  const drawn = machine ? ids.slice(0, 2) : ids;
  /** (u, v) -> [x, y] */
  const P = (u: number, v: number): [number, number] => (bands ? [u, v] : [v, u]);
  const nodes: Record<string, NodeGeo> = {};
  const links: LinkGeo[] = [];
  const lanes: LaneGeo[] = [];
  const radius = (n: TreeNode): number => (n.kind === 'core' ? S.rCore : n.kind === 'tier' ? S.rTier : S.rSyn);
  const put = (n: TreeNode, u: number, v: number, name: NameGeo | null): void => { const [x, y] = P(u, v); nodes[n.id] = { id: n.id, x, y, r: radius(n), name }; };
  const seg = (a: TreeNode, b: TreeNode, kind: LinkKind, lane: MasteryId, via?: readonly NodeId[]): void => {
    const A = nodes[a.id], B = nodes[b.id];
    if (!A || !B) return;
    const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
    const ux = (B.x - A.x) / len, uy = (B.y - A.y) / len;
    links.push({
      key: `${a.id}>${b.id}`, from: a.id, to: b.id, kind, lane, via,
      d: `M${f(A.x + ux * A.r)} ${f(A.y + uy * A.r)}L${f(B.x - ux * B.r)} ${f(B.y - uy * B.r)}`,
    });
  };

  // where each lane starts along v; a machine's two lanes leave room for the combination lane between them
  const pair = machine && drawn.length === 2 ? pairOf(drawn[0], drawn[1], tree) : null;
  const laneV: number[] = [];
  let v = S.vStart;
  drawn.forEach((_, i) => {
    laneV.push(v);
    v += R.size + (i < drawn.length - 1 ? (pair ? S.fuse : S.gap) : 0);
  });
  const vEnd = v + (bands ? 2 : 4);

  drawn.forEach((m, i) => {
    const l = tree.lane[m];
    const v0 = laneV[i];
    const flipped = machine && i === 0;
    /** Offset of a row inside the lane, mirrored for the first lane of a machine. */
    const at = (off: number): number => v0 + (flipped ? R.size - off : off);
    const nameOf = (r: number): NameGeo | null => (named ? { dx: 0, dy: flipped ? -(r + 4) : r + NAME_LINE, anchor: 'middle', up: flipped, max: NAME_WIDTH } : null);
    for (const c of l.core) put(c, S.uc(c.column), at(R.spine), nameOf(S.rCore));
    for (const p of l.paths) for (const t of p.tiers) put(t, S.uc(t.column), at(R.branch[p.ix]), nameOf(S.rTier));

    // links: the spine conduit, each branch, and the rail from a core node to the tiers of its column
    for (let g = 1; g < l.core.length; g++) seg(l.core[g - 1], l.core[g], 'spine', m);
    for (const p of l.paths) {
      p.tiers.forEach((t, k) => {
        // the tiers of the same column on the branches nearer the spine: the rail's straight line passes behind them
        const via = l.paths.filter((q) => q.ix < p.ix).map((q) => q.tiers.find((o) => o.column === t.column)?.id).filter((id): id is NodeId => !!id);
        seg(l.core[t.column], t, 'rail', m, via);
        if (k > 0) seg(p.tiers[k - 1], t, 'branch', m);
      });
    }

    const [x, y] = P(S.uStart, v0);
    const [w, h] = bands ? [S.uEnd - S.uStart, R.size] : [R.size, S.uEnd - S.uStart];
    const [sx1, sy1] = P(S.uc(0), at(R.spine)), [sx2, sy2] = P(S.uc(5), at(R.spine));
    const paths: PathLabelGeo[] = l.paths.map((p) => {
      const firstU = S.uc(p.tiers[0]?.column ?? 5);
      if (bands) return { id: p.id, x: TAB + 6, y: at(R.branch[p.ix]), max: Math.max(24, firstU - S.rTier - (named ? 12 : 6) - (TAB + 6)), rotate: false };
      const bottom = firstU - S.rTier - 20;
      return { id: p.id, x: v0 + R.branch[p.ix], y: bottom, max: Math.max(24, bottom - (S.uStart + 6)), rotate: true };
    });
    lanes.push({
      id: m, flipped, x, y, w, h,
      title: bands ? { x: TAB / 2 + 0.5, y: v0 + R.size / 2, rotate: true } : { x: v0 + 30, y: 27, rotate: false },
      note: bands ? null : { x: v0 + 8, y: 48 },
      spine: { x1: sx1, y1: sy1, x2: sx2, y2: sy2 },
      paths,
    });
  });

  // the combination lane: its nodes between the two spines, each coupled straight to both sockets of its column
  let fusion: FusionGeo | null = null;
  if (pair && drawn.length === 2) {
    const [first, second] = [tree.lane[drawn[0]], tree.lane[drawn[1]]];
    const av = laneV[0] + R.size - R.spine;        // the first lane is mirrored: its spine is at its far side
    const bv = laneV[1] + R.spine;
    const hv = av + S.fuseOff;
    const taken = new Set<number>();
    let lastU = S.uc(0);
    pair.nodes.forEach((s) => {
      let u = S.uc(s.column);
      while (taken.has(u)) u += S.rSyn * 2 + 4;      // two ranks in one column sit side by side
      taken.add(u);
      lastU = Math.max(lastU, u);
    });
    const us = [...taken].sort((p, q) => p - q);
    pair.nodes.forEach((s, i) => {
      const u = us[i];
      // its name stands on the conduit before it when the column before is free, after it when that one is, else nowhere
      const before = us.filter((o) => o < u).pop();
      const after = us.find((o) => o > u);
      const roomLeft = u - S.rSyn - 6 - Math.max(TAB + 4, before === undefined ? 0 : before + S.rSyn + 6);
      const roomRight = Math.min(S.uEnd - 4, after === undefined ? Infinity : after - S.rSyn - 6) - (u + S.rSyn + 6);
      const name: NameGeo | null = !named ? null
        : roomLeft >= 34 ? { dx: -(S.rSyn + 6), dy: -5, anchor: 'end', up: true, max: Math.min(72, roomLeft) }
          : roomRight >= 34 ? { dx: S.rSyn + 6, dy: -5, anchor: 'start', up: true, max: Math.min(72, roomRight) }
            : null;
      put(s, u, hv, name);
      const cu = S.uc(s.column);
      links.push({ key: `${first.core[s.column].id}>${s.id}`, from: first.core[s.column].id, to: s.id, kind: 'coupling', lane: first.id,
        d: `M${f(cu)} ${f(av + S.rCore)}L${f(u)} ${f(hv - S.rSyn * 0.866)}` });
      links.push({ key: `${second.core[s.column].id}>${s.id}`, from: second.core[s.column].id, to: s.id, kind: 'coupling', lane: second.id,
        d: `M${f(cu)} ${f(bv - S.rCore)}L${f(u)} ${f(hv + S.rSyn * 0.866)}` });
      if (s.rank > 1) {
        const below = pair.nodes.find((o) => o.rank === s.rank - 1);
        const B = below && nodes[below.id];
        if (below && B) links.push({ key: `${below.id}>${s.id}`, from: below.id, to: s.id, kind: 'rank', lane: first.id, d: `M${f(B.x + S.rSyn)} ${f(hv)}L${f(u - S.rSyn)} ${f(hv)}` });
      }
    });
    const firstU = us[0] ?? S.uc(0);
    fusion = {
      pair, first: first.id, second: second.id,
      x: S.uStart, y: av + S.rCore + 6, w: S.uEnd - S.uStart, h: bv - av - 2 * (S.rCore + 6),
      conduit: { x1: TAB, y1: hv, x2: lastU, y2: hv },
      name: firstU - S.rSyn - 6 - (TAB + 5) >= 40 ? { x: TAB + 5, y: hv + 14, max: firstU - S.rSyn - 6 - (TAB + 5) } : null,
    };
  }

  const grades: GradeGeo[] = GRADES.map((g) => ({
    grade: g,
    a: g === 0 ? S.uStart : S.uc(g) - S.uPitch / 2,
    b: g === 5 ? S.uEnd : S.uc(g) + S.uPitch / 2,
    c: S.uc(g),
  }));
  const [w, h] = bands ? [S.uEnd, vEnd] : [vEnd, S.uEnd + 4];
  return { mode, w, h, hit: S.hit, nodes, links, lanes, fusion, grades, across: { a: S.vStart - 2, b: vEnd } };
}

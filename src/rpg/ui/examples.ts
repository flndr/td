// Example towers for the roster: built by code through the model's buy() from a short list of wishes, so they
// follow the data as it changes and tolerate anything missing. No ranks, names or numbers are written here: a
// wish names a weapon, one of its forms (PATHS, the contract's fixed ids), optionally a second weapon and which
// of the pairing's synergies to take (by position). Everything else is chosen by the planner below: the form's
// upgrades, the pairing's bars, then the lanes in the order the form wants them.
import { PATHS, type NodeDef, type NodeState, type NodeId, type Req, type TowerBuild, type TreeId, type WeaponId } from '../contract';
import { RULES, WEAPONS } from '../data';
import { buy, newBuild, node, nodeState, pickSecondary, pointsIn, sheet, treeNodes } from '../model';

interface Wish { weapon: WeaponId; path: number; secondary?: WeaponId; keystone?: number }

/** One per weapon: four hybrids from pairings the owner's document names, two pure specialists. */
const WISHES: Wish[] = [
  { weapon: 'gunner', path: 0, secondary: 'arc', keystone: 0 },
  { weapon: 'missile', path: 2, secondary: 'beam', keystone: 0 },
  { weapon: 'beam', path: 0, secondary: 'cannon', keystone: 0 },
  { weapon: 'railgun', path: 1, secondary: 'arc', keystone: 0 },
  { weapon: 'cannon', path: 0 },
  { weapon: 'arc', path: 0 },
];

export interface Example { id: string; title: string; sub: string; build: TowerBuild; dps: string }

const free = (b: TowerBuild): number => sheet(b).pointsFree;
/** 'owned' means owned with more ranks to buy. */
const open = (st: NodeState): boolean => st === 'available' || st === 'owned';
const big = (n: NodeDef): boolean => n.kind === 'keystone' || n.kind === 'hybridKeystone' || n.kind === 'gateway';

/** Buys the cheapest available ordinary node of a tree (or one path of it), nearest the root first. */
function buyOne(b: TowerBuild, tree: TreeId, path?: string): TowerBuild | null {
  const cands = treeNodes(tree)
    .filter((n) => !big(n) && (!path || n.path === path) && open(nodeState(b, n.id)))
    .sort((x, y) => x.row - y.row || x.cost[(b.ranks[x.id] ?? 0)]! - y.cost[(b.ranks[y.id] ?? 0)]!);
  for (const n of cands) {
    const next = buy(b, n.id);
    if (next) return next;
  }
  return null;
}

function meet(b: TowerBuild, req: Req, depth: number): TowerBuild {
  if ('node' in req) {
    let guard = 6;
    while ((b.ranks[req.node] ?? 0) < (req.rank ?? 1) && guard-- > 0) {
      const next = aim(b, req.node, depth + 1);
      if (next === b) break;
      b = next;
    }
  } else if ('tree' in req) {
    let guard = 40;
    while (pointsIn(b, req.tree, req.path) < req.points && guard-- > 0) {
      let next = buyOne(b, req.tree, req.path);
      if (!next) {
        // nothing open there yet: work towards the nearest locked node of that tree, meeting its requirements
        for (const n of treeNodes(req.tree).filter((n) => !big(n) && (!req.path || n.path === req.path) && nodeState(b, n.id) === 'locked').sort((x, y) => x.row - y.row)) {
          const t = aim(b, n.id, depth + 1);
          if (t !== b) { next = t; break; }
        }
      }
      if (!next) break;
      b = next;
    }
  }
  return b;
}

/** Tries to own one rank more of `id`, meeting its requirements first. Returns the build unchanged if it cannot. */
function aim(b: TowerBuild, id: NodeId, depth = 0): TowerBuild {
  const n = node(id);
  if (!n || depth > 8) return b;
  for (let pass = 0; pass < 3; pass++) {
    // requirements can depend on each other (hybrid points need secondary points first): a few passes
    for (const r of n.requires ?? []) b = meet(b, r, depth);
    const done = buy(b, id);
    if (done) return done;
  }
  return b;
}

/** The lanes in the order a form wants them: by what the form is best against. */
function laneOrder(b: TowerBuild, key: NodeId): NodeId[] {
  const best = (node(key)?.best ?? '').toLowerCase();
  const order = /crowd|swarm|pack/.test(best) ? ['speed', 'spread', 'power', 'reach']
    : /boss|champion/.test(best) ? ['power', 'spread', 'speed', 'reach'] : ['power', 'speed', 'reach', 'spread'];
  return order.map((l) => `p:${b.weapon}/${l}` as NodeId);
}

/** Spends what is left: the form's upgrades, then the pairing (its bar and the synergy's bar), then the lanes. */
function fill(b: TowerBuild, path: string, key: NodeId): TowerBuild {
  const trees: [TreeId, string | undefined][] = [[`p:${b.weapon}`, path]];
  if (b.secondary) trees.push([`x:${b.weapon}+${b.secondary}`, undefined]);
  let guard = 120;
  for (const [tree, p] of trees) {
    while (free(b) > 0 && guard-- > 0) {
      const next = buyOne(b, tree, p);
      if (!next) break;
      b = next;
    }
  }
  for (const id of laneOrder(b, key)) {
    while (free(b) > 0 && guard-- > 0) {
      const next = buy(b, id);
      if (!next) break;
      b = next;
    }
  }
  return b;
}

function make(w: Wish): Example | null {
  const path = PATHS[w.weapon][w.path];
  if (!path || WEAPONS[w.weapon].stub) return null; // a placeholder weapon has nothing to show yet
  let b = newBuild(w.weapon, RULES.levelCap);
  b = aim(b, `p:${w.weapon}/${path.keystone}`);
  if (w.secondary) {
    // the gateway's own requirements (level) are met at the cap; pickSecondary spends its points
    const withS = pickSecondary(b, w.secondary);
    if (withS) {
      b = withS;
      const keys = treeNodes(`x:${w.weapon}+${w.secondary}`).filter((n) => n.kind === 'hybridKeystone');
      const k = keys[w.keystone ?? 0] ?? keys[0];
      if (k) b = aim(b, k.id);
    }
  }
  b = fill(b, path.id, `p:${w.weapon}/${path.keystone}`);
  const s = sheet(b);
  const parts = [s.spec?.keystoneName ?? path.name];
  if (s.pair) parts.push(s.synergy?.name ?? s.pair.name);
  const dps = s.lines.find((l) => l.id === 'dps');
  return {
    id: `${w.weapon}-${w.path}-${w.secondary ?? ''}`,
    title: s.weapon.name,
    sub: parts.join(' + '),
    build: b,
    dps: dps ? dps.text : '',
  };
}

let cache: Example[] | null = null;
/** The examples, built once; any that the data cannot build yet are left out. */
export function examples(): Example[] {
  if (cache) return cache;
  const out: Example[] = [];
  for (const w of WISHES) {
    try { const e = make(w); if (e) out.push(e); } catch { /* model or data not ready for this one */ }
  }
  // only worth showing when the model got somewhere (stub weapons have a one-node tree)
  cache = out;
  return out;
}

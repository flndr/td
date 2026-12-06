// Example builds: bought point by point through the rules model (src/rpg/model.ts), level 1 to the cap, from a
// priority order made the same way for every weapon. Nothing is computed here that the model should compute:
// if the model cannot yet do something, the build is reported as pending with the reason.
import * as M from '../model';
import type { NodeDef, NodeId, PairDef, Sheet, TowerBuild, TreeId, WeaponId } from '../contract';
import { PATHS, RULES, W, isStub, nodeCost, ordered, pairsOf, primaryTree, secondaryTree, wname } from './derive';

export type Try<T> = { ok: true; v: T } | { ok: false; err: string };
export function attempt<T>(f: () => T): Try<T> {
  try {
    const v = f();
    if (v === undefined) return { ok: false, err: 'returned nothing' };
    return { ok: true, v };
  } catch (e) {
    return { ok: false, err: e instanceof Error ? e.message : String(e) };
  }
}

/** Which model functions work right now (probed on the Gunner). */
export function modelStatus(): { name: string; ok: boolean; err: string }[] {
  const b = attempt(() => M.newBuild('gunner'));
  const base = b.ok ? b.v : null;
  const probe = (name: string, f: () => unknown): { name: string; ok: boolean; err: string } => {
    const r = attempt(f);
    return { name, ok: r.ok, err: r.ok ? '' : r.err };
  };
  return [
    probe('newBuild', () => M.newBuild('gunner')),
    probe('sheet', () => base && M.sheet(base)),
    probe('nodeState', () => base && M.nodeState(base, 'p:gunner/root')),
    probe('buy', () => base && (M.buy(base, 'p:gunner/root') ?? null)),
    probe('pointsIn', () => base && M.pointsIn(base, 'p:gunner')),
    probe('pickSecondary', () => base && (M.pickSecondary({ ...base, level: RULES.gateway.level + 2 }, 'arc') ?? null)),
    probe('offer', () => base && M.offer(base, 'p:gunner/root')),
    probe('formatStat', () => M.formatStat({ id: 'rate', label: 'Fire rate', unit: '/s', digits: 1 }, 10)),
  ];
}

/* ---------- plans ---------- */

/** One step of a priority order: a node to buy to its last rank, or a fill: buy from `ids` in order while the
 *  points in `tree` (or one of its paths) are below `upTo`. */
type Step = { node: NodeId } | { fill: NodeId[]; tree: TreeId; path?: string; upTo: number };

export interface Plan {
  key: string;
  weapon: WeaponId;
  kind: 'specialist' | 'hybrid';
  title: string;
  /** In plain words how the points were chosen. */
  how: string;
  path: string;
  pair?: PairDef;
  keystone?: NodeDef;
  steps: Step[];
}

const isKey = (n: NodeDef): boolean => n.kind === 'keystone' || n.kind === 'hybridKeystone';

export function plansFor(w: WeaponId): Plan[] {
  if (isStub(w)) return [];
  const prim = primaryTree(w).nodes;
  const plans: Plan[] = [];
  const pathNodes = (path: string): NodeId[] => ordered(prim.filter((n) => n.path === path && !isKey(n))).map((n) => n.id);
  const restPrimary = (path: string): NodeId[] => ordered(prim.filter((n) => n.path !== path && !isKey(n) && !n.id.endsWith('/root'))).map((n) => n.id);
  const keyOf = (path: string): NodeId => `p:${w}/${PATHS[w].find((p) => p.id === path)?.keystone ?? ''}`;

  for (const p of PATHS[w]) {
    plans.push({
      key: `${w}/spec/${p.id}`, weapon: w, kind: 'specialist', path: p.id,
      title: `${p.keystoneName} specialist`,
      how: `All points in the ${wname(w)} tree: the ${p.name} path up to 8 points, the ${p.keystoneName} keystone as soon as it opens, the rest of ${p.name}, then the other paths row by row.`,
      steps: [
        { fill: pathNodes(p.id), tree: `p:${w}`, path: p.id, upTo: 8 },
        { node: keyOf(p.id) },
        ...pathNodes(p.id).map((id) => ({ node: id })),
        ...restPrimary(p.id).map((id) => ({ node: id })),
      ],
    });
  }

  // hybrids: the first two designed pairings of this primary, each with another of its alternative keystones
  const pairs = pairsOf(w).filter((p) => !isStub(p.secondary));
  pairs.slice(0, 2).forEach((pair, i) => {
    const xn = Array.isArray(pair.nodes) ? pair.nodes : [];
    const keys = xn.filter((n) => n.kind === 'hybridKeystone');
    const key = keys[i % Math.max(1, keys.length)];
    const hybrids = ordered(xn.filter((n) => n.kind === 'hybrid'));
    const wanted = [...hybrids, ...(key ? [key] : [])];
    // the primary path the pairing asks for most (the keystone's own requirement counts double)
    const score = new Map<string, number>();
    for (const n of wanted) for (const r of n.requires ?? []) if ('tree' in r && r.tree === `p:${w}` && r.path) score.set(r.path, (score.get(r.path) ?? 0) + (n === key ? 2 : 1));
    const path = [...score.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? PATHS[w][i % 3].id;
    const pathInfo = PATHS[w].find((p) => p.id === path) ?? PATHS[w][0];
    const sec = secondaryTree(pair.secondary).nodes;
    const gate = `s:${pair.secondary}/gateway`;
    const secNodes = ordered(sec.filter((n) => n.kind !== 'gateway' && !isKey(n))).map((n) => n.id);
    const fills: Step[] = [];
    for (const n of wanted) for (const r of n.requires ?? []) {
      if (!('tree' in r)) continue;
      if (r.tree === `p:${w}`) fills.push({ fill: r.path ? pathNodes(r.path) : [...pathNodes(path), ...restPrimary(path)], tree: r.tree, path: r.path, upTo: r.points });
      else if (r.tree === `s:${pair.secondary}`) fills.push({ fill: secNodes.filter((id) => !r.path || sec.find((x) => x.id === id)?.path === r.path), tree: r.tree, path: r.path, upTo: r.points });
      else if (r.tree === `x:${pair.id}`) fills.push({ fill: hybrids.map((h) => h.id), tree: r.tree, upTo: r.points });
    }
    plans.push({
      key: `${w}/hybrid/${pair.id}`, weapon: w, kind: 'hybrid', path, pair, keystone: key,
      title: `${pair.name}${key ? ` · ${key.name}` : ''}`,
      how: `${pathInfo.name} path to 8 points, the ${pathInfo.keystoneName} keystone when it opens, the ${wname(pair.secondary)} gateway from level ${RULES.gateway.level}, then what the pairing's nodes ask for in all three trees${key ? `, the ${key.name} keystone when it opens` : ''}, the hybrid nodes, then the rest of ${pathInfo.name}, the ${wname(pair.secondary)} mastery and the ${wname(w)} tree.`,
      steps: [
        { fill: pathNodes(path), tree: `p:${w}`, path, upTo: 8 },
        { node: keyOf(path) },
        { node: gate },
        ...fills,
        ...(key ? [{ node: key.id }] : []),
        ...hybrids.map((n) => ({ node: n.id })),
        ...pathNodes(path).map((id) => ({ node: id })),
        ...secNodes.map((id) => ({ node: id })),
        ...restPrimary(path).map((id) => ({ node: id })),
      ],
    });
  });
  return plans;
}

/* ---------- running a plan through the model ---------- */

export interface Purchase { level: number; id: NodeId; rank: number; cost: number }
export interface BuildResult {
  plan: Plan;
  ok: boolean;
  err?: string;
  build?: TowerBuild;
  sheet?: Sheet;
  buys: Purchase[];
  points: { p: number; s: number; x: number };
  /** Steps that never got bought, with the reason the model gave at the end. */
  missed: string[];
}

const costOf = (n: NodeDef | undefined, rank: number): number => (n && Array.isArray(n.cost) ? n.cost[rank] ?? 0 : 0);

export function runPlan(plan: Plan, nodeDef: (id: NodeId) => NodeDef | undefined): BuildResult {
  const res: BuildResult = { plan, ok: false, buys: [], points: { p: 0, s: 0, x: 0 }, missed: [] };
  try {
    let b = M.newBuild(plan.weapon, 1);
    if (!b) throw new Error('newBuild returned nothing');
    const rankOf = (bb: TowerBuild, id: NodeId): number => bb.ranks?.[id] ?? 0;
    const free = (bb: TowerBuild): number => {
      const s = M.sheet(bb);
      if (!s || typeof s.pointsFree !== 'number') throw new Error('sheet() has no pointsFree yet');
      return s.pointsFree;
    };
    const sec = plan.pair?.secondary ?? null;

    // try to buy one rank of `id`; 'bought', 'save' (it is next and only points are missing) or 'skip'
    const tryNode = (id: NodeId): 'bought' | 'save' | 'skip' => {
      const n = nodeDef(id);
      if (!n) return 'skip';
      const r = rankOf(b, id);
      if (r >= (n.ranks?.length ?? 1)) return 'skip';
      if (id.startsWith('s:') && id.endsWith('/gateway') && sec && b.secondary == null) {
        if (b.level < RULES.gateway.level) return 'skip';
        const picked = M.pickSecondary(b, sec);
        if (!picked) return free(b) < RULES.gateway.cost ? 'save' : 'skip';
        let nb = picked;
        if (rankOf(nb, id) === 0) { const bb = M.buy(nb, id); if (bb) nb = bb; }
        if (rankOf(nb, id) === 0) return 'skip';
        b = nb;
        res.buys.push({ level: b.level, id, rank: 1, cost: costOf(n, 0) });
        return 'bought';
      }
      if ((id.startsWith('s:') || id.startsWith('x:')) && b.secondary == null) return 'skip';
      const st = M.nodeState(b, id);
      if (st === 'maxed' || st === 'excluded' || st === 'locked') return 'skip';
      if (st === 'unaffordable') return 'save';
      const nb = M.buy(b, id);
      if (!nb) return free(b) < costOf(n, r) ? 'save' : 'skip';
      b = nb;
      res.buys.push({ level: b.level, id, rank: r + 1, cost: costOf(n, r) });
      return 'bought';
    };

    const filled = (s: Extract<Step, { fill: NodeId[] }>): boolean => M.pointsIn(b, s.tree, s.path) >= s.upTo;

    for (let L = 1; L <= RULES.levelCap; L++) {
      b = { ...b, level: L };
      for (let guard = 0; guard < 400; guard++) {
        let outcome: 'bought' | 'save' | 'none' = 'none';
        for (const step of plan.steps) {
          if ('node' in step) {
            const o = tryNode(step.node);
            if (o !== 'skip') { outcome = o; break; }
          } else {
            if (filled(step)) continue;
            let o: 'bought' | 'save' | 'skip' = 'skip';
            for (const id of step.fill) { o = tryNode(id); if (o !== 'skip') break; }
            if (o !== 'skip') { outcome = o; break; }
          }
        }
        if (outcome !== 'bought') break;
      }
    }
    res.build = b;
    res.sheet = M.sheet(b);
    if (!res.sheet || !Array.isArray(res.sheet.lines)) throw new Error('sheet() returned no lines yet');
    res.points = {
      p: M.pointsIn(b, `p:${plan.weapon}`),
      s: sec ? M.pointsIn(b, `s:${sec}`) : 0,
      x: plan.pair ? M.pointsIn(b, `x:${plan.pair.id}`) : 0,
    };
    for (const step of plan.steps) if ('node' in step) {
      const n = nodeDef(step.node);
      if (n && (isKey(n) || n.kind === 'gateway') && rankOf(b, step.node) === 0) res.missed.push(n.name);
    }
    res.ok = true;
  } catch (e) {
    res.err = e instanceof Error ? e.message : String(e);
  }
  return res;
}

export const totalCost = (n: NodeDef): number => nodeCost(n);
export { W };

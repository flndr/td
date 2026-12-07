// Copy a build from one tower to another of the same weapon: plan it on the model (pure, nothing changes), then
// carry it out through the host's own commands (pickSecondary, buyMany or buy), the same a tap on a node uses.
// The plan picks the source's second weapon first (if this tower has none), then buys the source's nodes: the
// path of its specialization keystone first, then the rest, row by row, pass after pass, so every gate (points
// in a tree or path, a node before it, a level) is met on the way;
// what the level or the points do not allow yet is listed with the reason.
import type { NodeId, TowerBuild, WeaponId } from '../contract';
import { RULES, WEAPONS } from '../data';
import { buy, node, offer, pickSecondary, pointsFree, treeOf, treesOf } from '../model';

export interface CopyStep { id: NodeId; ranks: number }
export interface CopyMiss { id: NodeId; name: string; ranks: number; why: string }
export interface CopyPlan {
  /** The second weapon this tower gets (it had none and the source has one), with its price in points. */
  secondary: WeaponId | null;
  secondaryCost: number;
  /** Why the source's second weapon cannot be taken (level, points, or this tower already has another). */
  secondaryWhy: string | null;
  steps: CopyStep[];
  /** Ranks bought and points they cost (the second weapon's price not included). */
  ranks: number;
  points: number;
  missing: CopyMiss[];
  /** The build after the copy, as the model computes it. */
  after: TowerBuild;
}

export function planCopy(target: TowerBuild, source: TowerBuild): CopyPlan {
  let b = target;
  let secondary: WeaponId | null = null, secondaryWhy: string | null = null;
  const gw = RULES.gateway;
  if (source.secondary && !b.secondary) {
    const nb = pickSecondary(b, source.secondary);
    if (nb) { b = nb; secondary = source.secondary; }
    else secondaryWhy = b.level < gw.level ? `needs level ${gw.level}` : `needs ${gw.cost} free points`;
  } else if (source.secondary && b.secondary !== source.secondary) secondaryWhy = 'this tower has another second weapon';

  const trees = new Set(treesOf(b));
  const wanted = Object.entries(source.ranks)
    .map(([id, r]) => ({ id: id as NodeId, want: r ?? 0, def: node(id as NodeId) }))
    .filter((w) => w.def && w.want > 0 && w.def.kind !== 'gateway');
  // the source's specialization first: the path of its keystone (and the keystone) before the other nodes, so a
  // tower short of points gets the build's heart, not a bit of everything; then row by row
  const keyPaths = new Set(wanted.filter((w) => w.def!.kind === 'keystone' && w.def!.path).map((w) => w.def!.path!));
  const prio = (w: (typeof wanted)[number]) => (w.def!.path && keyPaths.has(w.def!.path) && treeOf(w.id).startsWith('p:') ? 0 : 1);
  // (the keystone itself is tried before every rank, so it is taken the moment its gates are met)
  const isKey = (w: (typeof wanted)[number]) => (w.def!.kind === 'keystone' || w.def!.kind === 'hybridKeystone' ? 0 : 1);
  wanted.sort((a, c) => prio(a) - prio(c) || isKey(a) - isKey(c) || a.def!.row - c.def!.row || a.def!.col - c.def!.col);
  const steps: CopyStep[] = [];
  let ranks = 0;
  const before = pointsFree(b);
  // one rank at a time, always the first wanted node that can be bought
  for (let guard = 0; guard < 400; guard++) {
    let bought: NodeId | null = null;
    for (const w of wanted) {
      if (!trees.has(treeOf(w.id)) || (b.ranks[w.id] ?? 0) >= w.want) continue;
      const nb = buy(b, w.id);
      if (!nb || nb === b) continue;
      b = nb; bought = w.id; break;
    }
    if (!bought) break;
    ranks++;
    const last = steps[steps.length - 1];
    if (last && last.id === bought) last.ranks++; else steps.push({ id: bought, ranks: 1 });
  }
  const missing: CopyMiss[] = [];
  for (const w of wanted) {
    const have = b.ranks[w.id] ?? 0;
    if (have >= w.want) continue;
    let why: string;
    if (!trees.has(treeOf(w.id))) why = secondaryWhy ?? 'another second weapon';
    else {
      const o = offer(b, w.id);
      why = o.blockers[0] ?? (pointsFree(b) < (o.cost || 1) ? 'no points left' : 'not possible now');
    }
    missing.push({ id: w.id, name: w.def!.name, ranks: w.want - have, why });
  }
  return { secondary, secondaryCost: secondary ? gw.cost : 0, secondaryWhy, steps, ranks, points: before - pointsFree(b), missing, after: b };
}

/** The missing part in a few words, grouped by reason: "needs level 20 (2), no points left (5 ranks)". */
export function missingLine(p: CopyPlan): string {
  if (!p.missing.length) return '';
  const groups = new Map<string, number>();
  const missed = new Set(p.missing.map((m) => m.name));
  for (const m of p.missing) {
    // a node that waits for another node of the copy, itself short of points, waits for points too
    const after = /^Needs (.+?)\.?$/.exec(m.why);
    if (after && missed.has(after[1])) { groups.set('needs more points', (groups.get('needs more points') ?? 0) + m.ranks); continue; }
    const lv = /level (\d+)/i.exec(m.why);
    const exclusive = /already chose/i.test(m.why);
    const key = lv ? `needs level ${lv[1]}` : /point/i.test(m.why) ? 'needs more points' : exclusive ? 'excluded by a keystone it owns' : /second weapon/i.test(m.why) ? m.why : 'blocked';
    groups.set(key, (groups.get(key) ?? 0) + m.ranks);
  }
  return [...groups].map(([k, n]) => `${k} (${n} ${n === 1 ? 'rank' : 'ranks'})`).join(', ');
}

/** One line for after the copy: what was bought and what is still missing. */
export function copySummary(p: CopyPlan, done: { ranks: number; secondary: boolean }, secondary: WeaponId | null = p.secondary): string {
  const sec = done.secondary && secondary ? ` and ${WEAPONS[secondary].name}` : '';
  const head = done.ranks > 0 || sec ? `Copied ${done.ranks} ${done.ranks === 1 ? 'rank' : 'ranks'}${sec}.` : 'Nothing to copy now.';
  const miss = missingLine(p);
  return miss ? `${head} Missing: ${miss}.` : `${head} The build is complete.`;
}

/** The host commands a copy uses: the ones a tap uses. */
export interface CopyOps {
  buy(id: NodeId): string | null;
  buyMany?(id: NodeId, ranks: number): string | null;
  pickSecondary(s: WeaponId): string | null;
  build(): TowerBuild;
}

/** Carries out a plan through the host. Returns what was done and, if a command refused, why. */
export function runCopy(p: CopyPlan, ops: CopyOps): { ranks: number; secondary: boolean; error: string | null } {
  let secondary = false;
  if (p.secondary) {
    const why = ops.pickSecondary(p.secondary);
    if (why) return { ranks: 0, secondary: false, error: why };
    secondary = true;
  }
  let ranks = 0;
  for (const s of p.steps) {
    const r0 = ops.build().ranks[s.id] ?? 0;
    let why: string | null = null;
    if (ops.buyMany) why = ops.buyMany(s.id, s.ranks);
    else for (let i = 0; i < s.ranks; i++) { why = ops.buy(s.id); if (why) break; }
    const got = (ops.build().ranks[s.id] ?? 0) - r0;
    ranks += got;
    if (got < s.ranks) return { ranks, secondary, error: why ?? 'A purchase was refused.' };
  }
  return { ranks, secondary, error: null };
}

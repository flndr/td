// The data lint for one weapon's file (its WEAPON and the PAIRS where it is the primary), as the designers' README
// asks. Used by tests/rpg_data.test.ts; a designer can run it too. Errors break a rule; warnings are budgets and
// soft guidance, and checks that depend on a weapon that is still a placeholder.
import {
  CORE_STATS, PATHS, WEAPON_IDS,
  type Mod, type NodeDef, type PairDef, type Req, type StatDef, type TreeId, type WeaponId,
} from '../contract';
import type { Catalog, Model } from './engine';
import { planTo } from './plan';

export const LINT_CHECKS = [
  'ids', 'ranks', 'requirements', 'primary', 'keystones', 'secondary', 'pairings', 'stats', 'words', 'reachability',
  // Added by the design edit (concept/docs/TOWER_RPG_EDIT.md): the six files must read as one game.
  'visibility', 'names', 'secondaryUse', 'texts', 'vocabulary', 'layout',
] as const;
export type LintCheck = (typeof LINT_CHECKS)[number];
export interface LintResult { errors: Record<LintCheck, string[]>; warnings: string[]; budgets: string[] }

const CORE_IDS = new Set(CORE_STATS.map((s) => s.id));
const BANNED = /\b(ages?|perks?|items?|machines?|stone|bronze|medieval|industrial)\b/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The points budget the README sets, per tree. */
export const BUDGETS = { primary: [55, 65], secondary: [16, 20], pairing: [10, 14] } as const;
/** Points a reachability plan may spend: a tower at the level cap. */
export const REACH_POINTS = 40;
/** The data fix (concept/docs/TOWER_RPG_DATAFIX.md): requirements that make the stated levels true. A
 *  specialization keystone (5 points) needs 7 points in its path, so a level 12 tower can own it; a hybrid keystone
 *  (5 points) needs 8 in the primary tree, 4 in the secondary tree (the gateway's 2 count) and 3 in the pairing
 *  tree, so a level 20 tower that took the gateway at level 8 can own it. No hybrid node asks more than its
 *  keystone does. */
export const KEYSTONE_PATH_POINTS = 7;
export const HYBRID_KEYSTONE_POINTS = { primary: 8, secondary: 4, pairing: 3 } as const;

export function lintWeapon(cat: Catalog, M: Model, w: WeaponId): LintResult {
  const errors = Object.fromEntries(LINT_CHECKS.map((c) => [c, [] as string[]])) as Record<LintCheck, string[]>;
  const warnings: string[] = [];
  const budgets: string[] = [];
  const W = cat.weapons[w];
  if (!W) { errors.ids.push(`no weapon '${w}'`); return { errors, warnings, budgets }; }
  const isStub = (x: string) => !!cat.weapons[x as WeaponId]?.stub;
  const pairs = Object.values(cat.pairs).filter((p): p is PairDef => !!p && p.primary === w);
  const trees: [TreeId, NodeDef[]][] = [[`p:${w}`, W.primary], [`s:${w}`, W.secondary.nodes], ...pairs.map((p) => [`x:${p.id}`, p.nodes] as [TreeId, NodeDef[]])];
  const all = trees.flatMap(([, ns]) => ns);
  const own = new Map(all.map((n) => [n.id, n]));

  /* ids */
  const otherIds = new Set<string>();
  for (const o of WEAPON_IDS) if (o !== w) for (const t of [`p:${o}`, `s:${o}`] as TreeId[]) for (const n of M.treeNodes(t)) otherIds.add(n.id);
  for (const p of Object.values(cat.pairs)) if (p && p.primary !== w) for (const n of p.nodes) otherIds.add(n.id);
  const seen = new Set<string>();
  for (const [tree, ns] of trees) for (const n of ns) {
    const slash = n.id.indexOf('/');
    if (n.id.slice(0, slash) !== tree || !SLUG.test(n.id.slice(slash + 1))) errors.ids.push(`${n.id}: id must be '${tree}/<slug>' (lowercase words joined by '-')`);
    if (seen.has(n.id)) errors.ids.push(`${n.id}: used twice`);
    if (otherIds.has(n.id)) errors.ids.push(`${n.id}: also used by another file`);
    seen.add(n.id);
  }

  /* ranks */
  for (const n of all) {
    if (n.ranks.length < 1 || n.ranks.length > 5) errors.ranks.push(`${n.id}: ${n.ranks.length} ranks (1 to 5)`);
    if (n.cost.length !== n.ranks.length) errors.ranks.push(`${n.id}: ${n.ranks.length} ranks but ${n.cost.length} costs`);
    if (n.cost.some((c) => !Number.isInteger(c) || c < 1)) errors.ranks.push(`${n.id}: costs must be whole numbers from 1`);
    n.ranks.forEach((r, i) => { if (!r.text.trim()) errors.ranks.push(`${n.id}: rank ${i + 1} has no text`); });
  }

  /* requirements */
  const reqOk = (n: NodeDef, r: Req) => {
    const where = `${n.id}: requirement ${JSON.stringify(r)}`;
    if ('node' in r) {
      const target = M.node(r.node);
      if (!target) { errors.requirements.push(`${where}: no such node`); return; }
      if ((r.rank ?? 1) < 1 || (r.rank ?? 1) > target.ranks.length) errors.requirements.push(`${where}: that node has ${target.ranks.length} ranks`);
      if (!own.has(r.node)) errors.requirements.push(`${where}: refers to another designer's node; use { tree, points }`);
      if (r.node === n.id) errors.requirements.push(`${where}: requires itself`);
    } else if ('tree' in r) {
      const [kind, rest] = r.tree.split(':');
      const ok = (kind === 'p' || kind === 's') ? (WEAPON_IDS as readonly string[]).includes(rest)
        : kind === 'x' && rest.split('+').length === 2 && rest.split('+').every((x) => (WEAPON_IDS as readonly string[]).includes(x)) && rest.split('+')[0] !== rest.split('+')[1];
      if (!ok) { errors.requirements.push(`${where}: no such tree`); return; }
      if (!(r.points > 0)) errors.requirements.push(`${where}: points must be above 0`);
      if (r.path !== undefined) {
        if (kind === 'p' && !PATHS[rest as WeaponId].some((p) => p.id === r.path)) errors.requirements.push(`${where}: no path '${r.path}' in ${r.tree}`);
        if (kind === 's') {
          const sp = cat.weapons[rest as WeaponId]?.secondary.paths ?? [];
          if (!sp.some((p) => p.id === r.path)) (isStub(rest) ? warnings : errors.requirements).push(`${where}: no path '${r.path}' in ${r.tree}${isStub(rest) ? ' (that weapon is still a placeholder)' : ''}`);
        }
        if (kind === 'x') errors.requirements.push(`${where}: pairing trees have no paths`);
      }
    } else if (!(r.level >= 1 && r.level <= cat.rules.levelCap)) errors.requirements.push(`${where}: level must be 1..${cat.rules.levelCap}`);
  };
  for (const n of all) for (const r of n.requires ?? []) reqOk(n, r);
  for (const n of W.primary) for (const r of n.requires ?? []) if ('tree' in r && !r.tree.startsWith(`p:${w}`)) errors.requirements.push(`${n.id}: a primary node may only require points in p:${w}`);
  for (const n of W.secondary.nodes) for (const r of n.requires ?? []) if ('tree' in r && r.tree !== `s:${w}`) errors.requirements.push(`${n.id}: a secondary node may only require points in s:${w} (it must work on every primary)`);

  /* primary shape */
  const roots = W.primary.filter((n) => n.row === 0);
  if (roots.length !== 1) errors.primary.push(`p:${w} needs exactly one root node in row 0 (has ${roots.length})`);
  else if (roots[0].ranks.length !== 1 || roots[0].requires?.length) errors.primary.push(`${roots[0].id}: the root has 1 rank and no requirements`);
  for (const p of PATHS[w]) {
    const ns = W.primary.filter((n) => n.path === p.id && n.kind !== 'keystone');
    if (ns.length < 5 || ns.length > 6) warnings.push(`p:${w} path ${p.id}: ${ns.length} nodes besides the keystone (README: 5 or 6)`);
    if (ns.filter((n) => n.kind === 'mechanic').length < 2) warnings.push(`p:${w} path ${p.id}: fewer than two mechanic nodes`);
  }
  for (const n of W.primary) {
    if (n.row !== 0 && n.kind !== 'keystone' && !n.path) warnings.push(`${n.id}: no path`);
    if (n.path && !PATHS[w].some((p) => p.id === n.path)) errors.primary.push(`${n.id}: path '${n.path}' is not one of PATHS.${w}`);
    if (!['attribute', 'mechanic', 'keystone'].includes(n.kind)) errors.primary.push(`${n.id}: kind '${n.kind}' does not belong in a primary tree`);
  }

  /* keystones */
  for (const p of PATHS[w]) {
    const id = `p:${w}/${p.keystone}`;
    const k = W.primary.find((n) => n.id === id);
    if (!k) { errors.keystones.push(`${id}: missing`); continue; }
    if (k.kind !== 'keystone') errors.keystones.push(`${id}: kind must be 'keystone'`);
    if (k.exclusive !== `p:${w}/spec`) errors.keystones.push(`${id}: exclusive group must be 'p:${w}/spec'`);
    if (k.path !== p.id) errors.keystones.push(`${id}: path must be '${p.id}'`);
    const pr = k.requires?.find((r): r is Extract<Req, { tree: TreeId }> => 'tree' in r && r.tree === `p:${w}` && r.path === p.id);
    if (!pr) errors.keystones.push(`${id}: needs { tree: 'p:${w}', path: '${p.id}', points: ${KEYSTONE_PATH_POINTS} }`);
    else if (pr.points !== KEYSTONE_PATH_POINTS) errors.keystones.push(`${id}: needs ${pr.points} points in its path (README: ${KEYSTONE_PATH_POINTS}, so that a level ${cat.rules.keystoneLevel} tower can own it)`);
    if (!k.tradeoff) warnings.push(`${id}: no tradeoff text`);
  }
  const specs = W.primary.filter((n) => n.exclusive === `p:${w}/spec`);
  if (specs.length !== 3) errors.keystones.push(`p:${w}/spec has ${specs.length} nodes (3: the keystones of PATHS.${w})`);
  for (const n of W.primary) if (n.kind === 'keystone' && !PATHS[w].some((p) => n.id === `p:${w}/${p.keystone}`)) errors.keystones.push(`${n.id}: a keystone that is not in PATHS.${w}`);

  /* secondary */
  const S = W.secondary;
  const g = S.nodes[0];
  if (!g || g.id !== `s:${w}/gateway` || g.kind !== 'gateway') errors.secondary.push(`s:${w}: the first node must be 's:${w}/gateway' of kind 'gateway'`);
  else if (g.cost.length !== 1 || g.cost[0] !== cat.rules.gateway.cost) warnings.push(`${g.id}: cost ${JSON.stringify(g.cost)} (the rules make it ${cat.rules.gateway.cost} anyway)`);
  if (S.nodes.filter((n) => n.kind === 'gateway').length > 1) errors.secondary.push(`s:${w}: more than one gateway`);
  if (!S.signature.trim()) errors.secondary.push(`s:${w}: no signature`);
  if (S.paths.length !== 2) warnings.push(`s:${w}: ${S.paths.length} paths (README: 2)`);
  for (const n of S.nodes.slice(1)) {
    if (!['attribute', 'mechanic', 'keystone'].includes(n.kind)) errors.secondary.push(`${n.id}: kind '${n.kind}' does not belong in a secondary tree`);
    if (n.kind === 'keystone' && n.exclusive !== `s:${w}/spec`) errors.secondary.push(`${n.id}: secondary keystones share the group 's:${w}/spec'`);
    if (n.kind !== 'keystone' && n.path && !S.paths.some((p) => p.id === n.path)) errors.secondary.push(`${n.id}: path '${n.path}' is not in secondary.paths`);
    if (n.kind !== 'keystone' && !n.path) warnings.push(`${n.id}: no path`);
  }
  for (const p of S.paths) {
    const c = S.nodes.filter((n) => n.path === p.id && n.kind !== 'keystone').length;
    if (c < 3 || c > 4) warnings.push(`s:${w} path ${p.id}: ${c} nodes (README: 3 or 4)`);
  }
  if (S.nodes.filter((n) => n.kind === 'keystone').length > 2) errors.secondary.push(`s:${w}: more than two keystones`);

  /* pairings */
  for (const o of WEAPON_IDS) if (o !== w && !pairs.some((p) => p.id === `${w}+${o}`)) errors.pairings.push(`${w}+${o}: missing`);
  for (const p of pairs) {
    const [pw, sw] = p.id.split('+');
    if (pw !== p.primary || sw !== p.secondary || sw === w) errors.pairings.push(`${p.id}: id, primary and secondary disagree`);
    for (const k of ['name', 'text', 'role'] as const) if (!p[k]?.trim()) errors.pairings.push(`${p.id}: no ${k}`);
    if (p.bullets.length < 2 || p.bullets.length > 3) warnings.push(`${p.id}: ${p.bullets.length} bullets (README: 2 or 3)`);
    if (!p.gateway.text?.trim()) errors.pairings.push(`${p.id}: no gateway text`);
    const hy = p.nodes.filter((n) => n.kind === 'hybrid');
    const hk = p.nodes.filter((n) => n.kind === 'hybridKeystone');
    if (hy.length < 2 || hy.length > 4) errors.pairings.push(`${p.id}: ${hy.length} hybrid nodes (2 to 4)`);
    if (hk.length < 1 || hk.length > 3) errors.pairings.push(`${p.id}: ${hk.length} hybrid keystones (1 to 3)`);
    const groups = new Set(hk.map((n) => n.exclusive));
    if (hk.length && (groups.size !== 1 || !hk[0].exclusive)) errors.pairings.push(`${p.id}: the hybrid keystones must share one exclusive group`);
    else if (hk.length && hk[0].exclusive !== `x:${p.id}/keystone`) warnings.push(`${p.id}: keystone group '${hk[0].exclusive}' (README: 'x:${p.id}/keystone')`);
    for (const n of p.nodes) {
      if (n.kind !== 'hybrid' && n.kind !== 'hybridKeystone') errors.pairings.push(`${n.id}: kind '${n.kind}' does not belong in a pairing tree`);
      if (n.exclusive && n.kind !== 'hybridKeystone') warnings.push(`${n.id}: exclusive group on a hybrid node`);
    }
    for (const n of hy) {
      const trees = new Set((n.requires ?? []).flatMap((r) => ('tree' in r ? [r.tree.split(':')[0]] : [])));
      if (!trees.has('p') || !trees.has('s')) warnings.push(`${n.id}: should require points in both p:${w} and s:${sw}`);
    }
  }

  /* stats and mechanics */
  const declared = new Map<string, StatDef>();
  for (const x of Object.values(cat.weapons)) if (x) for (const s of [...x.stats, ...x.secondary.stats]) declared.set(s.id, s);
  for (const x of Object.values(cat.pairs)) if (x) for (const s of x.stats) declared.set(s.id, s);
  const mechs = new Set<string>();
  for (const x of Object.values(cat.weapons)) if (x) for (const m of [...x.mechanics, ...x.secondary.mechanics]) mechs.add(m.id);
  for (const x of Object.values(cat.pairs)) if (x) for (const m of x.mechanics) mechs.add(m.id);
  const ownerStub = (id: string) => id.split('.')[0].split('+').some(isStub);
  const statOk = (where: string, id: string) => {
    if (CORE_IDS.has(id) || declared.has(id)) return;
    if (ownerStub(id)) warnings.push(`${where}: stat '${id}' cannot be checked yet (its weapon is a placeholder)`);
    else errors.stats.push(`${where}: stat '${id}' is neither core nor declared`);
  };
  const mechOk = (where: string, id: string) => {
    if (mechs.has(id)) return;
    if (ownerStub(id)) warnings.push(`${where}: mechanic '${id}' cannot be checked yet (its weapon is a placeholder)`);
    else errors.stats.push(`${where}: mechanic '${id}' is not declared`);
  };
  const modsOk = (where: string, mods: Mod[] | undefined) => {
    for (const m of mods ?? []) {
      statOk(where, m.stat);
      if (!['add', 'pct', 'mul'].includes(m.op) || !Number.isFinite(m.value)) errors.stats.push(`${where}: bad mod ${JSON.stringify(m)}`);
    }
  };
  for (const n of all) {
    n.ranks.forEach((r, i) => modsOk(`${n.id} rank ${i + 1}`, r.mods));
    for (const gm of n.grants ?? []) mechOk(n.id, gm);
    for (const gm of n.revokes ?? []) mechOk(`${n.id} revokes`, gm);
    for (const gm of n.revokes ?? []) if (n.grants?.includes(gm)) errors.stats.push(`${n.id}: grants and revokes '${gm}'`);
  }
  for (const p of pairs) { modsOk(`${p.id} gateway`, p.gateway.mods); for (const gm of p.gateway.grants ?? []) mechOk(`${p.id} gateway`, gm); }
  for (const c of CORE_IDS) if (!(c in W.base)) errors.stats.push(`${w}: base has no '${c}'`);
  for (const id of Object.keys(W.base)) if (!CORE_IDS.has(id)) statOk(`${w} base`, id);
  const prefixed = (owner: string, defs: { id: string }[], what: string) => {
    for (const d of defs) {
      if (CORE_IDS.has(d.id) || d.id === 'dps') errors.stats.push(`${owner}: ${what} '${d.id}' redeclares a core stat`);
      else if (!d.id.startsWith(`${owner}.`)) errors.stats.push(`${owner}: ${what} '${d.id}' must start with '${owner}.'`);
    }
  };
  prefixed(w, [...W.stats, ...S.stats], 'stat');
  prefixed(w, [...W.mechanics, ...S.mechanics], 'mechanic');
  for (const p of pairs) { prefixed(p.id, p.stats, 'stat'); prefixed(p.id, p.mechanics, 'mechanic'); }
  for (const m of [...W.mechanics, ...S.mechanics, ...pairs.flatMap((p) => p.mechanics)]) {
    for (const s of m.stats) statOk(`mechanic ${m.id}`, s);
    for (const [, s] of m.text.matchAll(/\{([^{}]+)\}/g)) statOk(`mechanic ${m.id} text`, s);
  }
  const ownDefs = [...W.stats, ...S.stats, ...pairs.flatMap((p) => p.stats)];
  for (const d of ownDefs) {
    // Damage shares in '%' may pass 100; chances, armour ignored and slows may not.
    if (d.unit === '%' && d.max === undefined && /chance|ignore|armou?r ?pen|armou?rpen|slow/i.test(`${d.id} ${d.label}`)) warnings.push(`${d.id} (${d.label}): looks like a chance or a share that cannot pass 100%, but has no max`);
    if (d.min !== undefined && d.max !== undefined && d.min > d.max) errors.stats.push(`${d.id}: min above max`);
  }
  if (W.directDps && !['shots', 'continuous'].includes(W.directDps.formula)) errors.stats.push(`${w}: unknown directDps formula '${W.directDps.formula}'`);
  for (const id of W.directDps?.times ?? []) if (!W.stats.some((d) => d.id === id)) errors.stats.push(`${w}: directDps.times names '${id}', which is not one of the weapon's own stats`);
  const range = W.base.range;
  if (range !== undefined && (range < 8 || range > 24)) warnings.push(`${w}: base range ${range} (README: 8 to 24)`);

  /* words */
  const walk = (v: unknown, where: string) => {
    if (typeof v === 'string') { const m = BANNED.exec(v); if (m) errors.words.push(`${where}: '${m[0]}' in "${v}"`); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
  };
  walk(W, w);
  for (const p of pairs) walk(p, p.id);

  /* budgets (warnings only) */
  const sum = (ns: NodeDef[]) => ns.reduce((s, n) => s + n.cost.reduce((a, c) => a + c, 0), 0);
  const inBudget = (label: string, v: number, [lo, hi]: readonly [number, number]) =>
    budgets.push(`${label}: ${v} points${v < lo || v > hi ? ` (OUT OF ${lo} to ${hi})` : ''}`);
  inBudget(`p:${w} in all`, sum(W.primary), BUDGETS.primary);
  inBudget(`s:${w} besides the gateway`, sum(S.nodes.filter((n) => n.kind !== 'gateway')), BUDGETS.secondary);
  for (const p of pairs) inBudget(`x:${p.id} besides its keystones`, sum(p.nodes.filter((n) => n.kind !== 'hybridKeystone')), BUDGETS.pairing);

  /* reachability: a legal order of purchases within REACH_POINTS points, at the level cap */
  const level = Math.min(cat.rules.levelCap, Math.ceil(REACH_POINTS / cat.rules.pointsPerLevel));
  const reach = (start: () => ReturnType<Model['newBuild']>, n: NodeDef) => {
    const plan = planTo(M, start(), n.id);
    if (!plan) errors.reachability.push(`${n.id}: no legal order of purchases reaches it within ${REACH_POINTS} points`);
    else if (plan.spent > REACH_POINTS) errors.reachability.push(`${n.id}: needs ${plan.spent} points (${REACH_POINTS} at most)`);
  };
  for (const n of W.primary) reach(() => M.newBuild(w, level), n);
  const host = WEAPON_IDS.find((o) => o !== w && !isStub(o)) ?? WEAPON_IDS.find((o) => o !== w)!;
  for (const n of S.nodes) reach(() => M.newBuild(host, level), n);
  for (const p of pairs) {
    if (isStub(p.secondary)) { if (p.nodes.length) warnings.push(`x:${p.id}: reachability not checked (${p.secondary} is a placeholder)`); continue; }
    for (const n of p.nodes) reach(() => M.newBuild(w, level), n);
  }

  /* reachability at the stated level (the data fix, concept/docs/TOWER_RPG_DATAFIX.md): the cheapest legal route to
   * a keystone fits in the points of the level it needs. A specialization keystone (level 12) has 12 points; a
   * hybrid keystone (level 20) has 20, the gateway (bought at level 8) included. */
  const routes = cheapestRoutes(cat, w);
  const ppl = cat.rules.pointsPerLevel;
  for (const p of PATHS[w]) {
    const id = `p:${w}/${p.keystone}`;
    const pts = routes.get(id);
    if (pts === undefined) errors.reachability.push(`${id}: no route found`);
    else if (pts > cat.rules.keystoneLevel * ppl) errors.reachability.push(`${id}: its cheapest route costs ${pts} points, more than a level ${cat.rules.keystoneLevel} tower has (${cat.rules.keystoneLevel * ppl})`);
  }
  for (const p of pairs) {
    if (isStub(p.secondary)) continue;
    for (const n of p.nodes.filter((x) => x.kind === 'hybridKeystone')) {
      const pts = routes.get(n.id);
      if (pts === undefined) errors.reachability.push(`${n.id}: no route found`);
      else if (pts > cat.rules.hybridKeystoneLevel * ppl) errors.reachability.push(`${n.id}: its cheapest route costs ${pts} points, more than a level ${cat.rules.hybridKeystoneLevel} tower has (${cat.rules.hybridKeystoneLevel * ppl})`);
    }
  }

  lintGameRules(cat, w, errors, warnings);
  return { errors, warnings, budgets };
}

/* ================================================================================================================
 * Cheapest routes (exact). For every node of a weapon's file: the fewest points a tower must spend to own its first
 * rank, counting the gateway (2 points) for secondary and pairing nodes and never the free root. Requirements are
 * checked when a node's first rank is bought, as the model does. Primary and secondary trees are searched over
 * every legal set of purchases (breadth first by points spent); a pairing node is priced from the cheapest primary
 * and secondary spending that meets its points requirements, plus the cheapest hybrid purchases that meet a
 * keystone's pairing requirement.
 * ================================================================================================================ */

interface TreeState { spent: number; ranks: Int8Array; path: Record<string, number>; total: number }

/** Every legal state of one tree up to `limit` points (breadth first), and the cheapest cost of each node. */
function searchTree(nodes: NodeDef[], tree: TreeId, start: { owned: NodeDef[]; spent: number }, limit: number, cost0: (n: NodeDef) => number[]) {
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const free = new Set(start.owned.map((n) => n.id));
  const best = new Map<string, number>();
  const states: TreeState[] = [];
  const seen = new Set<string>();
  const init = new Int8Array(nodes.length);
  for (const n of start.owned) init[idx.get(n.id)!] = 1;
  const pathOf = (r: Int8Array, freeAll: boolean) => {
    const path: Record<string, number> = {};
    let total = 0;
    nodes.forEach((n, i) => {
      if (!r[i] || (free.has(n.id) && !freeAll)) return;
      const c = cost0(n).slice(0, r[i]).reduce((a, b) => a + b, 0);
      total += c;
      if (n.path) path[n.path] = (path[n.path] ?? 0) + c;
    });
    return { path, total };
  };
  // The gateway counts as points in its tree; the free root does not.
  const countFree = tree.startsWith('s:');
  const buckets: Int8Array[][] = Array.from({ length: limit + 1 }, () => []);
  buckets[start.spent].push(init);
  seen.add(init.join(''));
  for (const n of start.owned) best.set(n.id, start.spent);
  for (let spent = start.spent; spent <= limit; spent++) {
    for (const r of buckets[spent]) {
      const { path, total } = pathOf(r, countFree);
      states.push({ spent, ranks: r, path, total });
      nodes.forEach((n, i) => {
        if (r[i] >= n.ranks.length || free.has(n.id)) return;
        const c = cost0(n)[r[i]];
        if (r[i] > 0 && spent + c > limit) return;
        if (r[i] === 0) {
          if (n.exclusive && nodes.some((o, j) => j !== i && r[j] > 0 && o.exclusive === n.exclusive)) return;
          for (const q of n.requires ?? []) {
            if ('node' in q) { const j = idx.get(q.node); if (j === undefined || r[j] < (q.rank ?? 1)) return; }
            else if ('tree' in q) {
              if (q.tree !== tree) return; // a primary or secondary node only requires its own tree (the lint says so)
              if ((q.path ? path[q.path] ?? 0 : total) < q.points) return;
            }
          }
        }
        // The first rank is priced even past the search limit (its requirements are met here); a keystone (an
        // exclusive node) ends a route: nothing cheaper is ever bought through it.
        if (r[i] === 0 && !(best.get(n.id)! <= spent + c)) best.set(n.id, spent + c);
        if (n.exclusive || spent + c > limit) return;
        const next = r.slice();
        next[i]++;
        const key = next.join('');
        if (seen.has(key)) return;
        seen.add(key);
        buckets[spent + c].push(next);
      });
    }
    buckets[spent] = [];
  }
  return { best, states };
}

/** The cheapest route, in points, to every node of weapon `w`'s file (its p and s trees and its pairings). */
export function cheapestRoutes(cat: Catalog, w: WeaponId): Map<string, number> {
  const out = new Map<string, number>();
  const W = cat.weapons[w];
  if (!W) return out;
  const gw = cat.rules.gateway.cost;
  // How far to search a tree: the largest points requirement on it anywhere in the catalogue, plus one.
  const allNodes = [...Object.values(cat.weapons).flatMap((x) => (x ? [...x.primary, ...x.secondary.nodes] : [])), ...Object.values(cat.pairs).flatMap((p) => p?.nodes ?? [])];
  const deepest = (tree: TreeId) => allNodes.reduce((m, n) => Math.max(m, ...(n.requires ?? []).map((q) => ('tree' in q && q.tree === tree ? q.points : 0))), 0);
  const primaryOf = (x: WeaponId) => {
    const P = cat.weapons[x]!;
    const root = P.primary.filter((n) => n.row === 0);
    return searchTree(P.primary, `p:${x}`, { owned: root, spent: 0 }, Math.max(9, deepest(`p:${x}`) + 1), (n) => n.cost);
  };
  const secondaryOf = (x: WeaponId) => {
    const S = cat.weapons[x]!;
    const g = S.secondary.nodes[0];
    return searchTree(S.secondary.nodes, `s:${x}`, { owned: [g], spent: gw }, Math.max(gw + 7, deepest(`s:${x}`) + 1), (n) => (n === g ? [gw] : n.cost));
  };
  const P = primaryOf(w);
  for (const [id, pts] of P.best) out.set(id, pts);
  const S = secondaryOf(w);
  for (const [id, pts] of S.best) out.set(id, pts);
  // Cheapest spending in a tree that meets a set of points requirements ({ path?, points }).
  const minIn = (states: TreeState[], reqs: { path?: string; points: number }[]) => {
    let m = Infinity;
    for (const s of states) if (s.spent < m && reqs.every((q) => (q.path ? s.path[q.path] ?? 0 : s.total) >= q.points)) m = s.spent;
    return m;
  };
  for (const p of Object.values(cat.pairs)) {
    if (!p || p.primary !== w || !cat.weapons[p.secondary] || cat.weapons[p.secondary]!.stub) continue;
    const Ss = secondaryOf(p.secondary).states;
    const reqsOf = (n: NodeDef) => {
      const pr: { path?: string; points: number }[] = [];
      const sr: { path?: string; points: number }[] = [];
      let xr = 0;
      let ok = true;
      for (const q of n.requires ?? []) {
        if ('tree' in q) {
          if (q.tree === `p:${w}`) pr.push({ path: q.path, points: q.points });
          else if (q.tree === `s:${p.secondary}`) sr.push({ path: q.path, points: q.points });
          else if (q.tree === `x:${p.id}`) xr = Math.max(xr, q.points);
          else ok = false;
        } else if ('node' in q) ok = false; // the layout check forbids node requirements in pairing trees
      }
      if (!sr.length) sr.push({ points: gw }); // the pairing tree opens with the gateway
      return { pr, sr, xr, ok };
    };
    const hybrids = p.nodes.filter((n) => n.kind === 'hybrid');
    for (const n of hybrids) {
      const { pr, sr, ok } = reqsOf(n);
      if (ok) out.set(n.id, n.cost[0] + minIn(P.states, pr) + minIn(Ss, sr));
    }
    // Every way to buy ranks of the hybrid nodes (each up to its last rank), with its cost and requirements.
    type Combo = { x: number; pr: { path?: string; points: number }[]; sr: { path?: string; points: number }[] };
    let combos: Combo[] = [{ x: 0, pr: [], sr: [] }];
    for (const h of hybrids) {
      const { pr, sr, ok } = reqsOf(h);
      if (!ok) continue;
      const next: Combo[] = [];
      for (const c of combos) for (let k = 0; k <= h.ranks.length; k++) {
        if (k === 0) { next.push(c); continue; }
        next.push({ x: c.x + h.cost.slice(0, k).reduce((a, b) => a + b, 0), pr: [...c.pr, ...pr], sr: [...c.sr, ...sr] });
      }
      combos = next.filter((c) => c.x <= 12);
    }
    for (const n of p.nodes.filter((x) => x.kind === 'hybridKeystone')) {
      const { pr, sr, xr, ok } = reqsOf(n);
      if (!ok) continue;
      let m = Infinity;
      for (const c of combos) {
        if (c.x < xr) continue;
        const v = c.x + minIn(P.states, [...pr, ...c.pr]) + minIn(Ss, [...sr, ...c.sr]);
        if (v < m) m = v;
      }
      if (m < Infinity) out.set(n.id, m + n.cost[0]);
    }
  }
  return out;
}

/* ================================================================================================================
 * Game-wide rules (the design edit). One weapon's file is checked against the whole catalogue.
 * ================================================================================================================ */

/** Words the glossary retired from texts and labels (concept/docs/TOWER_RPG_EDIT.md), with the word to use. */
export const RETIRED_WORDS: [RegExp, string][] = [
  [/\bstagger(s|ed|ing)?\b/i, 'stun'],
  [/\bstop(s|ped|ping)?\b/i, 'stun (or rephrase)'],
  [/\b(pass(es|ed|ing)?|go(es)?|punch(es)?|fl(y|ies)) through\b/i, 'pierce'],
  [/\barmou?r penetration\b/i, 'armour ignored'],
  [/\barmor\b/i, 'armour (British spelling)'],
  [/\btag(s|ged|ging)?\b/i, 'mark'],
  [/\btiles?\b/i, 'range units (4 to a tile), written as a plain number'],
  [/\bburst(s|ing)? (for|in|on|above|into|where)\b|\b(ground|relay) burst\b/i, 'explodes / explosion (a burst is a burst of fire)'],
  [/−/, "'-' (ASCII minus)"],
  [/\bfocus marks?\b/i, 'Lock'],
];

const SMALL_WORDS = new Set(['a', 'an', 'the', 'of', 'in', 'on', 'to', 'and', 'or', 'per', 'at', 'by', 'for']);
const nameKey = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
const round = (v: number) => Math.round(v * 1000) / 1000;

interface Scope { stats: Set<string>; mechs: Set<string>; defs: Map<string, StatDef> }

function lintGameRules(cat: Catalog, w: WeaponId, errors: Record<LintCheck, string[]>, warnings: string[]) {
  const W = cat.weapons[w]!;
  const pairs = Object.values(cat.pairs).filter((p): p is PairDef => !!p && p.primary === w);
  const core = CORE_STATS.map((s) => s.id);
  const coreDefs = CORE_STATS.map((s) => [s.id, s] as [string, StatDef]);
  const scopeOf = (statDefs: StatDef[], mechIds: string[]): Scope => ({
    stats: new Set([...core, ...statDefs.map((s) => s.id)]),
    mechs: new Set(mechIds),
    defs: new Map([...coreDefs, ...statDefs.map((s) => [s.id, s] as [string, StatDef])]),
  });
  const pScope = scopeOf(W.stats, W.mechanics.map((m) => m.id));
  const sScope = scopeOf(W.secondary.stats, W.secondary.mechanics.map((m) => m.id));
  const xScope = (p: PairDef) => {
    const S = cat.weapons[p.secondary];
    return scopeOf([...W.stats, ...(S?.secondary.stats ?? []), ...p.stats],
      [...W.mechanics, ...(S?.secondary.mechanics ?? []), ...p.mechanics].map((m) => m.id));
  };
  const placeholders = (text: string) => [...text.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]);
  const baseOf = (sc: Scope, id: string) => W.base[id] ?? sc.defs.get(id)?.base ?? 0;

  /* visibility: every stat a node, a gateway or a mechanic touches is on the tower that can own it */
  const visNode = (n: NodeDef, sc: Scope, where: string) => {
    n.ranks.forEach((r, i) => {
      for (const m of r.mods ?? []) if (!sc.stats.has(m.stat)) errors.visibility.push(`${n.id} rank ${i + 1}: stat '${m.stat}' is not on a tower that can own this node`);
      if (placeholders(r.text).length) errors.visibility.push(`${n.id} rank ${i + 1}: {stat} placeholders belong in mechanic texts, not in rank texts`);
    });
    for (const g of [...(n.grants ?? []), ...(n.revokes ?? [])]) if (!sc.mechs.has(g)) errors.visibility.push(`${n.id}: mechanic '${g}' is not on a tower that can own this node (${where})`);
  };
  const visMech = (m: { id: string; text: string; stats: string[] }, sc: Scope) => {
    for (const s of [...m.stats, ...placeholders(m.text)]) if (!sc.stats.has(s)) errors.visibility.push(`mechanic ${m.id}: stat '${s}' is not on a tower that has this mechanic`);
  };
  for (const n of W.primary) visNode(n, pScope, `p:${w}`);
  for (const n of W.secondary.nodes) visNode(n, sScope, `s:${w}`);
  for (const m of W.mechanics) visMech(m, pScope);
  for (const m of W.secondary.mechanics) visMech(m, sScope);
  for (const id of Object.keys(W.base)) if (!pScope.stats.has(id)) errors.visibility.push(`${w} base: stat '${id}' is not the weapon's`);
  for (const p of pairs) {
    const sc = xScope(p);
    for (const n of p.nodes) visNode(n, sc, `x:${p.id}`);
    for (const m of p.mechanics) visMech(m, sc);
    for (const m of p.gateway.mods ?? []) if (!sc.stats.has(m.stat)) errors.visibility.push(`${p.id} gateway: stat '${m.stat}' is not on this tower`);
    for (const g of p.gateway.grants ?? []) if (!sc.mechs.has(g)) errors.visibility.push(`${p.id} gateway: mechanic '${g}' is not on this tower`);
    if (placeholders(p.gateway.text).length) errors.visibility.push(`${p.id} gateway: {stat} placeholders belong in mechanic texts`);
  }

  /* names: every name in the game is unique. A node and a mechanic it grants, a pairing and a mechanic its gateway
   * grants, and a weapon and the root of its tree are one thing and may share a name. */
  type Named = { name: string; where: string; links: string[] };
  const named: Named[] = [];
  for (const x of Object.values(cat.weapons)) {
    if (!x || x.stub) continue;
    const root = x.primary.find((n) => n.row === 0);
    named.push({ name: x.name, where: `weapon ${x.id}`, links: root ? [`node ${root.id}`] : [] });
    for (const n of [...x.primary, ...x.secondary.nodes]) named.push({ name: n.name, where: `node ${n.id}`, links: (n.grants ?? []).map((g) => `mech ${g}`) });
    for (const m of [...x.mechanics, ...x.secondary.mechanics]) named.push({ name: m.name, where: `mech ${m.id}`, links: [] });
  }
  for (const p of Object.values(cat.pairs)) {
    if (!p || cat.weapons[p.primary]?.stub) continue;
    named.push({ name: p.name, where: `pairing ${p.id}`, links: (p.gateway.grants ?? []).map((g) => `mech ${g}`) });
    for (const n of p.nodes) named.push({ name: n.name, where: `node ${n.id}`, links: (n.grants ?? []).map((g) => `mech ${g}`) });
    for (const m of p.mechanics) named.push({ name: m.name, where: `mech ${m.id}`, links: [] });
  }
  const mine = (where: string) => where === `weapon ${w}` || new RegExp(`^(node|mech|pairing) (p:|s:|x:)?${w}[./+]`).test(where) || where === `pairing ${w}`;
  const byKey = new Map<string, Named[]>();
  for (const x of named) byKey.set(nameKey(x.name), [...(byKey.get(nameKey(x.name)) ?? []), x]);
  for (const [, group] of byKey) {
    if (group.length < 2) continue;
    // Linked entries form one thing; more than one thing under a name is a clash.
    const parent = new Map(group.map((g) => [g.where, g.where]));
    const find = (a: string): string => (parent.get(a) === a ? a : find(parent.get(a)!));
    for (const g of group) for (const l of g.links) if (parent.has(l)) parent.set(find(l), find(g.where));
    const things = new Set(group.map((g) => find(g.where)));
    if (things.size > 1 && group.some((g) => mine(g.where))) errors.names.push(`'${group[0].name}' names ${things.size} different things: ${group.map((g) => g.where).join(', ')}`);
  }
  const titleCase = (n: string) => n.split(/\s+/).every((word, i) => word.split('-').every((part) =>
    !/^[a-z]/.test(part) || (i > 0 && SMALL_WORDS.has(part))));
  for (const x of named) if (mine(x.where) && !titleCase(x.name)) errors.names.push(`${x.where}: '${x.name}' is not in Title Case`);

  /* secondaryUse: a pairing builds on its secondary's tree (s:<S>): its gateway and at least one hybrid node read
   * or modify a stat of that tree or switch on one of its mechanics, so points spent there make the pairing stronger. */
  for (const p of pairs) {
    const S = cat.weapons[p.secondary];
    if (!S || S.stub) continue;
    const sStats = new Set(S.secondary.stats.map((s) => s.id));
    const sMechs = new Set(S.secondary.mechanics.map((m) => m.id));
    const pm = new Map(p.mechanics.map((m) => [m.id, m]));
    const readsS = (mechId: string) => sMechs.has(mechId)
      || (!!pm.get(mechId) && [...pm.get(mechId)!.stats, ...placeholders(pm.get(mechId)!.text)].some((s) => sStats.has(s)));
    const touches = (mods: Mod[] = [], grants: string[] = []) => mods.some((m) => sStats.has(m.stat)) || grants.some(readsS);
    if (!touches(p.gateway.mods, p.gateway.grants)) errors.secondaryUse.push(`${p.id}: the gateway effect neither reads nor modifies anything of s:${p.secondary} (its stats: ${[...sStats].join(', ')})`);
    const hy = p.nodes.filter((n) => n.kind === 'hybrid');
    const using = p.nodes.filter((n) => touches(n.ranks.flatMap((r) => r.mods ?? []), [...(n.grants ?? []), ...(n.revokes ?? [])]));
    if (!hy.some((n) => using.includes(n))) errors.secondaryUse.push(`${p.id}: no hybrid node reads or modifies a stat or mechanic of s:${p.secondary}`);
    if (using.length * 2 < p.nodes.length) warnings.push(`${p.id}: only ${using.length} of ${p.nodes.length} nodes build on s:${p.secondary}`);
  }

  /* texts: a rank text (and a pairing's gateway text) states every number its mods carry */
  const numbersIn = (t: string) => [...t.replace(/−/g, '-').matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => round(Number(m[1])));
  const WORD_NUMBERS: [RegExp, number][] = [[/\b(once|one)\b/i, 1], [/\b(twice|double[sd]?|two)\b/i, 2], [/\b(three|triple[sd]?)\b/i, 3],
    [/\bhal(f|ves|ved)\b/i, 0.5], [/\ball\b/i, 100], [/\b(a quarter|quartered)\b/i, 0.25], [/\b(a third)\b/i, 1 / 3]];
  const NONE = /\b(no|not|never|none|nothing|empty|lose|loses|zero|all|every)\b/i;
  const stated = (text: string, m: Mod, sc: Scope): boolean => {
    const nums = numbersIn(text);
    const words = WORD_NUMBERS.filter(([re]) => re.test(text)).map(([, v]) => round(v));
    const has = (x: number) => nums.includes(round(Math.abs(x))) || words.includes(round(Math.abs(x)));
    const base = baseOf(sc, m.stat);
    if (m.op === 'add') return has(m.value) || has(base + m.value);
    if (m.op === 'pct') return has(m.value) || has(base * (1 + m.value / 100));
    if (m.value === 0) return NONE.test(text);
    return has(m.value) || has((1 - m.value) * 100) || has((m.value - 1) * 100) || has(m.value * 100) || has(1 / m.value) || has(base * m.value);
  };
  const textCheck = (where: string, text: string, mods: Mod[] | undefined, sc: Scope) => {
    for (const m of mods ?? []) if (!stated(text, m, sc)) errors.texts.push(`${where}: the text does not state ${m.stat} ${m.op} ${m.value}: "${text}"`);
  };
  const scopeOfNode = (n: NodeDef, p?: PairDef) => (p ? xScope(p) : n.id.startsWith('s:') ? sScope : pScope);
  for (const n of [...W.primary, ...W.secondary.nodes]) n.ranks.forEach((r, i) => textCheck(`${n.id} rank ${i + 1}`, r.text, r.mods, scopeOfNode(n)));
  for (const p of pairs) {
    for (const n of p.nodes) n.ranks.forEach((r, i) => textCheck(`${n.id} rank ${i + 1}`, r.text, r.mods, xScope(p)));
    textCheck(`${p.id} gateway`, p.gateway.text, p.gateway.mods, xScope(p));
  }
  // A mechanic text prints every number it states from a stat ({stat.id}): a number written into the sentence is a
  // number no node can change and no screen can show (the data fix).
  for (const m of [...W.mechanics, ...W.secondary.mechanics, ...pairs.flatMap((p) => p.mechanics)]) {
    const bare = m.text.replace(/\{[^{}]+\}/g, '').match(/\d+(?:\.\d+)?/g);
    if (bare) errors.texts.push(`mechanic ${m.id}: the number(s) ${bare.join(', ')} must be stats printed as {stat.id}: "${m.text}"`);
  }

  /* vocabulary: one word per concept, British spelling, one style for rank texts, labels unique on a tower */
  const texts: [string, string][] = [];
  for (const n of [...W.primary, ...W.secondary.nodes, ...pairs.flatMap((p) => p.nodes)]) {
    n.ranks.forEach((r, i) => texts.push([`${n.id} rank ${i + 1}`, r.text]));
    if (n.tradeoff) texts.push([`${n.id} tradeoff`, n.tradeoff]);
  }
  for (const m of [...W.mechanics, ...W.secondary.mechanics, ...pairs.flatMap((p) => p.mechanics)]) texts.push([`mechanic ${m.id}`, m.text]);
  for (const s of [...W.stats, ...W.secondary.stats, ...pairs.flatMap((p) => p.stats)]) texts.push([`stat ${s.id} label`, s.label]);
  for (const p of pairs) {
    texts.push([`${p.id} gateway`, p.gateway.text], [`${p.id} text`, p.text], [`${p.id} role`, p.role]);
    p.bullets.forEach((b, i) => texts.push([`${p.id} bullet ${i + 1}`, b]));
  }
  texts.push([`${w} line`, W.line], [`${w} signature`, W.secondary.signature]);
  for (const [where, t] of texts) for (const [re, use] of RETIRED_WORDS) {
    const m = re.exec(t.replace(/\{[^{}]+\}/g, '{}'));
    if (m) errors.vocabulary.push(`${where}: '${m[0]}' (use ${use}): "${t}"`);
  }
  // Rank texts and gateway texts read like a stat line ("Fire rate +15%"): no closing full stop.
  const rankTexts = [...W.primary, ...W.secondary.nodes, ...pairs.flatMap((p) => p.nodes)].flatMap((n) => n.ranks.map((r, i) => [`${n.id} rank ${i + 1}`, r.text]));
  for (const [where, t] of [...rankTexts, ...pairs.map((p) => [`${p.id} gateway`, p.gateway.text])]) if (/\.\s*$/.test(t) && !/\b(s|etc)\.$/.test(t)) errors.vocabulary.push(`${where}: rank texts end without a full stop: "${t}"`);
  const labelClash = (scope: string, defs: StatDef[]) => {
    const seen = new Map<string, string>();
    for (const d of [...CORE_STATS, ...defs]) {
      const k = d.label.toLowerCase();
      if (seen.has(k) && seen.get(k) !== d.id) errors.vocabulary.push(`${scope}: label '${d.label}' is used by both ${seen.get(k)} and ${d.id}`);
      seen.set(k, d.id);
    }
  };
  for (const p of pairs) labelClash(`tower ${p.id}`, [...W.stats, ...(cat.weapons[p.secondary]?.secondary.stats ?? []), ...p.stats]);
  // Counts are whole numbers.
  for (const d of [...W.stats, ...W.secondary.stats, ...pairs.flatMap((p) => p.stats)]) {
    if (!d.unit && (d.digits ?? 0) === 0 && /\b(jumps|bounces|count|hits|enemies|stacks|links|arcs|fragments|bomblets|pods|shells|sparks|turns|strokes|missiles|lines|every|re-targets|fly-ons|charges|emitters|slugs|marks|locks|bullets|times|loops|restarts)\b/i.test(d.label) && !d.integer)
      warnings.push(`${d.id} (${d.label}): a count, but not integer`);
  }

  /* layout: every pairing tree has the same shape and the same kind of requirements */
  for (const p of pairs) {
    const hy = p.nodes.filter((n) => n.kind === 'hybrid');
    const hk = p.nodes.filter((n) => n.kind === 'hybridKeystone');
    for (const n of hy) {
      if (n.row !== 0) errors.layout.push(`${n.id}: hybrid nodes sit in the top row (row 0)`);
      if (n.cost.some((c) => c < 2 || c > 3) || n.ranks.length > 3) errors.layout.push(`${n.id}: a hybrid node has 1 to 3 ranks of 2 or 3 points`);
      if ((n.requires ?? []).some((r) => 'node' in r)) errors.layout.push(`${n.id}: hybrid nodes require points, not other nodes`);
      const kinds = (n.requires ?? []).flatMap((r) => ('tree' in r ? [r.tree] : []));
      if (!kinds.includes(`p:${w}`) || !kinds.includes(`s:${p.secondary}`)) errors.layout.push(`${n.id}: a hybrid node requires points in p:${w} and in s:${p.secondary}`);
      // A hybrid node never asks more than the pairing's keystones: a level 20 tower on the keystone's route can buy it.
      for (const r of n.requires ?? []) {
        if (!('tree' in r)) continue;
        if (r.tree === `p:${w}` && r.points > HYBRID_KEYSTONE_POINTS.primary) errors.layout.push(`${n.id}: needs ${r.points} points in p:${w}${r.path ? ` (${r.path})` : ''}; a hybrid node asks at most ${HYBRID_KEYSTONE_POINTS.primary}, as the keystones do`);
        if (r.tree === `s:${p.secondary}` && r.points > HYBRID_KEYSTONE_POINTS.secondary) errors.layout.push(`${n.id}: needs ${r.points} points in s:${p.secondary}; a hybrid node asks at most ${HYBRID_KEYSTONE_POINTS.secondary}, as the keystones do`);
      }
    }
    for (const n of hk) {
      if (n.row !== 2) errors.layout.push(`${n.id}: hybrid keystones sit side by side in row 2`);
      if (n.cost.length !== 1 || n.cost[0] !== 5) errors.layout.push(`${n.id}: a hybrid keystone costs [5]`);
      const r = n.requires ?? [];
      const has = (t: string, pts: number) => r.some((q) => 'tree' in q && q.tree === t && !q.path && q.points === pts);
      const K = HYBRID_KEYSTONE_POINTS;
      if (!r.some((q) => 'level' in q && q.level === cat.rules.hybridKeystoneLevel) || !has(`p:${w}`, K.primary) || !has(`s:${p.secondary}`, K.secondary) || !has(`x:${p.id}`, K.pairing) || r.length !== 4)
        errors.layout.push(`${n.id}: a hybrid keystone requires exactly level ${cat.rules.hybridKeystoneLevel}, ${K.primary} points in p:${w}, ${K.secondary} in s:${p.secondary} and ${K.pairing} in x:${p.id}`);
      if (!n.tradeoff) errors.layout.push(`${n.id}: a hybrid keystone has a tradeoff`);
    }
    const cols = hk.map((n) => n.col).sort((a, b) => a - b).join(',');
    if (hk.length === 2 && cols !== '1.5,3.5') errors.layout.push(`x:${p.id}: two keystones sit at columns 1.5 and 3.5 (has ${cols})`);
    if (hk.length === 3 && cols !== '0.5,2.5,4.5') errors.layout.push(`x:${p.id}: three keystones sit at columns 0.5, 2.5 and 4.5 (has ${cols})`);
  }
  for (const n of W.primary) {
    if (n.kind === 'attribute' && n.row !== 0 && n.cost.some((c) => c !== 1)) errors.layout.push(`${n.id}: attribute ranks cost 1 point`);
    if (n.kind === 'mechanic' && n.row !== 0 && n.cost.some((c) => c < 1 || c > 3)) errors.layout.push(`${n.id}: mechanic ranks cost 1 to 3 points`);
    if (n.kind === 'keystone' && (n.cost.length !== 1 || n.cost[0] !== 5)) errors.layout.push(`${n.id}: a primary keystone costs [5]`);
  }
  for (const n of W.secondary.nodes.slice(1)) {
    if (n.kind === 'attribute' && n.cost.some((c) => c !== 1)) errors.layout.push(`${n.id}: attribute ranks cost 1 point`);
    if (n.kind === 'mechanic' && n.cost.some((c) => c < 1 || c > 3)) errors.layout.push(`${n.id}: mechanic ranks cost 1 to 3 points`);
    if (n.kind === 'keystone') {
      if (n.cost.length !== 1 || n.cost[0] !== 4) errors.layout.push(`${n.id}: a secondary keystone costs [4]`);
      if (!(n.requires ?? []).some((q) => 'level' in q && q.level === cat.rules.keystoneLevel)) errors.layout.push(`${n.id}: a secondary keystone requires level ${cat.rules.keystoneLevel}`);
    }
  }
}

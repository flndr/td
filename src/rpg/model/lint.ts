// The data lint for one weapon's file (its WEAPON and the PAIRS where it is the primary), as the designers' README
// asks. Used by tests/rpg_data.test.ts; a designer can run it too. Errors break a rule; warnings are budgets and
// soft guidance, and checks that depend on a weapon that is still a placeholder.
import {
  CORE_STATS, PATHS, WEAPON_IDS,
  type Mod, type NodeDef, type PairDef, type Req, type StatDef, type TreeId, type WeaponId,
} from '../contract';
import type { Catalog, Model } from './engine';
import { planTo } from './plan';

export const LINT_CHECKS = ['ids', 'ranks', 'requirements', 'primary', 'keystones', 'secondary', 'pairings', 'stats', 'words', 'reachability'] as const;
export type LintCheck = (typeof LINT_CHECKS)[number];
export interface LintResult { errors: Record<LintCheck, string[]>; warnings: string[]; budgets: string[] }

const CORE_IDS = new Set(CORE_STATS.map((s) => s.id));
const BANNED = /\b(ages?|perks?|items?|machines?|stone|bronze|medieval|industrial)\b/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The points budget the README sets, per tree. */
export const BUDGETS = { primary: [55, 65], secondary: [16, 20], pairing: [10, 14] } as const;
/** Points a reachability plan may spend: a tower at the level cap. */
export const REACH_POINTS = 40;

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
    if (!pr) errors.keystones.push(`${id}: needs { tree: 'p:${w}', path: '${p.id}', points: 8 }`);
    else if (pr.points !== 8) warnings.push(`${id}: needs ${pr.points} points in its path (README: 8)`);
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

  return { errors, warnings, budgets };
}

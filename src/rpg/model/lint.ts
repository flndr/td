// The data lint for one weapon's file (its WEAPON and the PAIRS where it is the primary). Used by
// tests/rpg_data.test.ts, weapon by weapon; a designer can run it too. Errors break a rule; warnings are soft
// guidance (wording lengths) and checks that depend on a weapon that is still a placeholder.
//
// The shape is the lanes redesign's (concept/docs/TOWER_RPG_LANES.md, "The shape in the data"), driven by SHAPE,
// LANES and PATHS of src/rpg/contract.ts:
// - p:<w>: the root, four lanes (role 'lane', SHAPE.laneSteps ranks of 1 point), the three forms (the PATHS
//   keystones: level only, SHAPE.formCost points, best, tradeoff) and SHAPE.upgrades upgrades per form (role
//   'upgrade', the form's path, requires only the form, SHAPE.upgradeRanks ranks of 1 point). Nothing else.
// - s:<w>: the gateway only; secondary.adds is one word; no paths.
// - x:<w>+<s>: a lane (SHAPE.secondLaneSteps), SHAPE.synergies hybrid keystones in one group (level only,
//   SHAPE.synergyCost points, best, tradeoff) and one bar per synergy (role 'bar', requires only it,
//   SHAPE.barSteps ranks of 1 point); its name is '<secondary adds> <primary noun>'.
import {
  CORE_STATS, ELEMENT_IDS, ELEMENT_RULES, LANES, PATHS, PIPELINE_STATS, SHAPE, WEAPON_IDS,
  type ElementId, type Mod, type NodeDef, type PairDef, type Req, type StatDef, type TreeId, type WeaponId,
} from '../contract';
import type { Catalog, Model } from './engine';
import { COUNTERS, ROLE_MAX, TEMPLATED, TEXT_NUMBER_EXCEPTIONS } from '../data/elements/kit';

export const LINT_CHECKS = [
  'ids', 'ranks', 'requirements', 'primary', 'forms', 'secondary', 'pairings', 'stats', 'words',
  'visibility', 'names', 'secondaryUse', 'texts', 'vocabulary', 'rhythm',
] as const;
export type LintCheck = (typeof LINT_CHECKS)[number];
export interface LintResult { errors: Record<LintCheck, string[]>; warnings: string[]; budgets: string[] }

const CORE_IDS = new Set(CORE_STATS.map((s) => s.id));
/** The damage pipeline's weapon-side stats (armourPen, shieldMult, windUp): every weapon has them at their default
 *  (the model puts them on every sheet), so a weapon's base and its nodes may set them without declaring them, and
 *  no weapon may redeclare them. Unlike the core stats, a base need not list them. */
const PIPE_IDS = new Set(PIPELINE_STATS.map((s) => s.id));
/** The slow guns (ENEMIES_BUILD.md "The six guns"): half of each Speed step is fire rate, half damage per shot. */
export const SLOW_GUNS: readonly WeaponId[] = ['cannon', 'railgun', 'missile', 'arc', 'plasma'];
const BANNED = /\b(ages?|perks?|items?|machines?|stone|bronze|medieval|industrial)\b/i;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The name every weapon gives its lanes (the fourth says in its rank text what spreads on this weapon). */
export const LANE_NAMES: Record<(typeof LANES)[number], string> = { speed: 'Speed', power: 'Power', reach: 'Reach', spread: 'Spread' };
/** Wording limits (TOWER_RPG_LANES.md "Wording"): "about" 90 and 45 characters; past these, a warning. */
export const WORDS = { sentence: 100, upgradeLine: 50, tradeoff: 60 } as const;

const same = (a: Req[] | undefined, b: Req[]) => JSON.stringify(a ?? []) === JSON.stringify(b);
const allOnes = (n: NodeDef) => n.cost.every((c) => c === 1);

export function lintWeapon(cat: Catalog, M: Model, w: WeaponId): LintResult {
  const errors = Object.fromEntries(LINT_CHECKS.map((c) => [c, [] as string[]])) as Record<LintCheck, string[]>;
  const warnings: string[] = [];
  const budgets: string[] = [];
  const W = cat.weapons[w];
  if (!W) { errors.ids.push(`no weapon '${w}'`); return { errors, warnings, budgets }; }
  const R = cat.rules;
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
    if (n.ranks.length < 1 || n.ranks.length > 10) errors.ranks.push(`${n.id}: ${n.ranks.length} ranks (1 to 10)`);
    if (n.cost.length !== n.ranks.length) errors.ranks.push(`${n.id}: ${n.ranks.length} ranks but ${n.cost.length} costs`);
    if (n.cost.some((c) => !Number.isInteger(c) || c < 1)) errors.ranks.push(`${n.id}: costs must be whole numbers from 1`);
    n.ranks.forEach((r, i) => { if (!r.text.trim()) errors.ranks.push(`${n.id}: rank ${i + 1} has no text`); });
  }

  /* requirements: well formed (the shape checks below say which ones each kind of node has) */
  for (const n of all) for (const r of n.requires ?? []) {
    const where = `${n.id}: requirement ${JSON.stringify(r)}`;
    if ('node' in r) {
      const target = M.node(r.node);
      if (!target) { errors.requirements.push(`${where}: no such node`); continue; }
      if ((r.rank ?? 1) < 1 || (r.rank ?? 1) > target.ranks.length) errors.requirements.push(`${where}: that node has ${target.ranks.length} ranks`);
      if (!own.has(r.node)) errors.requirements.push(`${where}: refers to another file's node`);
      if (r.node === n.id) errors.requirements.push(`${where}: requires itself`);
    } else if ('tree' in r) {
      errors.requirements.push(`${where}: points in a tree are no longer a requirement (lanes, forms and synergies need a level, upgrades and bars their node)`);
    } else if (!(r.level >= 1 && r.level <= R.levelCap)) errors.requirements.push(`${where}: level must be 1..${R.levelCap}`);
  }

  /* primary: exactly the root, four lanes, three forms and their upgrades */
  const root = `p:${w}/root`;
  const shaped = new Set<string>();
  const rootNode = W.primary.find((n) => n.id === root);
  if (!rootNode) errors.primary.push(`${root}: missing (the free root, row 0)`);
  else {
    shaped.add(root);
    if (rootNode.ranks.length !== 1 || rootNode.requires?.length || rootNode.row !== 0) errors.primary.push(`${root}: the root has 1 rank, no requirements and sits in row 0`);
  }
  if (W.primary.filter((n) => n.row === 0).length !== 1) errors.primary.push(`p:${w}: only the root sits in row 0`);
  for (const l of LANES) {
    const id = `p:${w}/${l}`;
    const n = W.primary.find((x) => x.id === id);
    if (!n) { errors.primary.push(`${id}: missing (lane '${l}')`); continue; }
    shaped.add(id);
    if (n.role !== 'lane' || n.lane !== l) errors.primary.push(`${id}: needs role 'lane' and lane '${l}'`);
    if (n.kind !== 'attribute') errors.primary.push(`${id}: a lane is kind 'attribute'`);
    if (n.ranks.length !== SHAPE.laneSteps || !allOnes(n)) errors.primary.push(`${id}: a lane has ${SHAPE.laneSteps} ranks of 1 point`);
    if (!(same(n.requires, []) || same(n.requires, [{ node: root }]))) errors.primary.push(`${id}: a lane requires nothing beyond the root`);
    if (n.name !== LANE_NAMES[l]) errors.primary.push(`${id}: a lane is named '${LANE_NAMES[l]}' on every weapon (has '${n.name}')`);
    if (n.exclusive || n.path) errors.primary.push(`${id}: a lane has no path and no exclusive group`);
  }
  for (const n of W.primary) if (n.role === 'lane' && !(LANES as readonly string[]).includes(n.id.slice(`p:${w}/`.length))) errors.primary.push(`${n.id}: a lane must be one of ${LANES.map((l) => `p:${w}/${l}`).join(', ')}`);

  /* forms and their upgrades */
  for (const p of PATHS[w]) {
    const id = `p:${w}/${p.keystone}`;
    const k = W.primary.find((n) => n.id === id);
    if (!k) { errors.forms.push(`${id}: missing (form ${p.keystoneName})`); continue; }
    shaped.add(id);
    if (k.kind !== 'keystone') errors.forms.push(`${id}: kind must be 'keystone'`);
    if (k.exclusive !== `p:${w}/spec`) errors.forms.push(`${id}: exclusive group must be 'p:${w}/spec'`);
    if (k.path !== p.id) errors.forms.push(`${id}: path must be '${p.id}'`);
    if (!same(k.requires, [{ level: R.keystoneLevel }])) errors.forms.push(`${id}: a form requires [{ level: ${R.keystoneLevel} }] and nothing else`);
    if (k.cost.length !== 1 || k.cost[0] !== SHAPE.formCost || k.ranks.length !== 1) errors.forms.push(`${id}: a form has 1 rank and costs [${SHAPE.formCost}]`);
    if (!k.best?.trim()) errors.forms.push(`${id}: no 'best' (what the form is best against)`);
    if (!k.tradeoff?.trim()) errors.forms.push(`${id}: no tradeoff`);
    const ups = W.primary.filter((n) => n.role === 'upgrade' && n.path === p.id);
    if (ups.length !== SHAPE.upgrades) errors.forms.push(`${id}: ${ups.length} upgrades with path '${p.id}' (${SHAPE.upgrades})`);
    for (const u of ups) {
      shaped.add(u.id);
      if (!same(u.requires, [{ node: id }])) errors.forms.push(`${u.id}: an upgrade requires [{ node: '${id}' }] and nothing else`);
      if (u.ranks.length !== SHAPE.upgradeRanks || !allOnes(u)) errors.forms.push(`${u.id}: an upgrade has ${SHAPE.upgradeRanks} ranks of 1 point`);
      if (u.kind !== 'attribute' && u.kind !== 'mechanic') errors.forms.push(`${u.id}: an upgrade is kind 'attribute' or 'mechanic'`);
      if (u.exclusive) errors.forms.push(`${u.id}: an upgrade has no exclusive group`);
    }
  }
  for (const n of W.primary) {
    if (n.role === 'upgrade' && !PATHS[w].some((p) => p.id === n.path)) errors.forms.push(`${n.id}: an upgrade's path is one of PATHS.${w}`);
    if (!shaped.has(n.id) && n.role !== 'lane' && n.role !== 'upgrade') errors.primary.push(`${n.id}: not part of the shape (root, lanes, forms, upgrades): remove it, or make it an upgrade of a form`);
    if (n.role === 'bar') errors.primary.push(`${n.id}: bars belong in pairing trees`);
  }

  /* secondary: the gateway only */
  const S = W.secondary;
  const g = S.nodes[0];
  if (!g || g.id !== `s:${w}/gateway` || g.kind !== 'gateway') errors.secondary.push(`s:${w}: the first node must be 's:${w}/gateway' of kind 'gateway'`);
  else if (g.cost.length !== 1 || g.cost[0] !== R.gateway.cost) warnings.push(`${g.id}: cost ${JSON.stringify(g.cost)} (the rules make it ${R.gateway.cost} anyway)`);
  if (S.nodes.length !== 1) errors.secondary.push(`s:${w}: ${S.nodes.length} nodes; the secondary tree has only its gateway (${S.nodes.slice(1).map((n) => n.id).join(', ')})`);
  if (S.paths.length) errors.secondary.push(`s:${w}: secondary.paths must be empty`);
  if (!/^[A-Z][a-z]+(-[a-z]+)?$/.test(S.adds ?? '')) errors.secondary.push(`s:${w}: secondary.adds must be one capitalised word ('Rapid', 'Lock-on'), has '${S.adds}'`);
  if (!S.signature.trim()) errors.secondary.push(`s:${w}: no signature`);
  else if (S.signature.length > WORDS.sentence) warnings.push(`s:${w} signature: ${S.signature.length} characters (one sentence of about 90)`);

  /* pairings: lane, two synergies, a bar each */
  for (const o of WEAPON_IDS) if (o !== w && !pairs.some((p) => p.id === `${w}+${o}`)) errors.pairings.push(`${w}+${o}: missing`);
  for (const p of pairs) {
    const [pw, sw] = p.id.split('+');
    if (pw !== p.primary || sw !== p.secondary || sw === w) errors.pairings.push(`${p.id}: id, primary and secondary disagree`);
    for (const k of ['name', 'text', 'role'] as const) if (!p[k]?.trim()) errors.pairings.push(`${p.id}: no ${k}`);
    if (!p.gateway.text?.trim()) errors.pairings.push(`${p.id}: no gateway text`);
    const SW = cat.weapons[p.secondary];
    const want = `${SW?.secondary.adds} ${W.noun}`;
    if (SW && p.name !== want) (isStub(p.secondary) ? warnings : errors.pairings).push(`${p.id}: name must be '${want}' (secondary.adds + noun), has '${p.name}'`);
    for (const [k, t] of [['text', p.text], ['role', p.role], ['gateway text', p.gateway.text]] as const) if (t && t.length > WORDS.sentence) warnings.push(`${p.id} ${k}: ${t.length} characters (one short sentence)`);
    const x = `x:${p.id}`;
    const ln = p.nodes.find((n) => n.id === `${x}/lane`);
    if (!ln) errors.pairings.push(`${x}/lane: missing`);
    else {
      if (ln.role !== 'lane' || ln.kind !== 'hybrid') errors.pairings.push(`${ln.id}: role 'lane', kind 'hybrid'`);
      if (ln.ranks.length !== SHAPE.secondLaneSteps || !allOnes(ln)) errors.pairings.push(`${ln.id}: ${SHAPE.secondLaneSteps} ranks of 1 point`);
      if (ln.requires?.length || ln.exclusive) errors.pairings.push(`${ln.id}: no requirements and no exclusive group (the gateway opens it)`);
    }
    const syn = p.nodes.filter((n) => n.kind === 'hybridKeystone');
    if (syn.length !== SHAPE.synergies) errors.pairings.push(`${x}: ${syn.length} synergies (hybrid keystones; ${SHAPE.synergies})`);
    for (const k of syn) {
      if (k.exclusive !== `${x}/keystone`) errors.pairings.push(`${k.id}: exclusive group must be '${x}/keystone'`);
      if (!same(k.requires, [{ level: R.hybridKeystoneLevel }])) errors.pairings.push(`${k.id}: a synergy requires [{ level: ${R.hybridKeystoneLevel} }] and nothing else`);
      if (k.cost.length !== 1 || k.cost[0] !== SHAPE.synergyCost || k.ranks.length !== 1) errors.pairings.push(`${k.id}: a synergy has 1 rank and costs [${SHAPE.synergyCost}]`);
      if (!k.best?.trim()) errors.pairings.push(`${k.id}: no 'best'`);
      if (!k.tradeoff?.trim()) errors.pairings.push(`${k.id}: no tradeoff`);
      const bars = p.nodes.filter((n) => n.role === 'bar' && same(n.requires, [{ node: k.id }]));
      if (bars.length !== 1) errors.pairings.push(`${k.id}: ${bars.length} bars (one node with role 'bar' and requires [{ node: '${k.id}' }])`);
    }
    for (const n of p.nodes) {
      if (n.role === 'bar') {
        if (n.kind !== 'hybrid') errors.pairings.push(`${n.id}: a bar is kind 'hybrid'`);
        if (n.ranks.length !== SHAPE.barSteps || !allOnes(n)) errors.pairings.push(`${n.id}: a bar has ${SHAPE.barSteps} ranks of 1 point`);
        if (!syn.some((k) => same(n.requires, [{ node: k.id }]))) errors.pairings.push(`${n.id}: a bar requires [{ node: <one of the synergies> }] and nothing else`);
      } else if (n.kind !== 'hybridKeystone' && n.id !== `${x}/lane`) errors.pairings.push(`${n.id}: not part of the shape (lane, synergies, bars): remove it`);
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
    if (CORE_IDS.has(id) || PIPE_IDS.has(id) || declared.has(id)) return;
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
      if (CORE_IDS.has(d.id) || PIPE_IDS.has(d.id) || d.id === 'dps') errors.stats.push(`${owner}: ${what} '${d.id}' redeclares a core stat`);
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
  // A mechanic this file declares that nothing in the catalogue switches on is left over from a node that went.
  const granted = new Set<string>();
  for (const x of Object.values(cat.weapons)) if (x) for (const n of [...x.primary, ...x.secondary.nodes]) for (const gm of n.grants ?? []) granted.add(gm);
  for (const x of Object.values(cat.pairs)) if (x) { for (const n of x.nodes) for (const gm of n.grants ?? []) granted.add(gm); for (const gm of x.gateway.grants ?? []) granted.add(gm); }
  for (const m of [...W.mechanics, ...S.mechanics, ...pairs.flatMap((p) => p.mechanics)]) if (!granted.has(m.id)) warnings.push(`mechanic ${m.id}: nothing in the catalogue grants it (left over from a node that went?)`);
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

  /* wording lengths (warnings) */
  const sentences = [...W.primary.filter((n) => n.kind === 'keystone'), ...pairs.flatMap((p) => p.nodes.filter((n) => n.kind === 'hybridKeystone'))];
  for (const n of sentences) {
    const t = n.ranks[0]?.text ?? '';
    if (t.length > WORDS.sentence) warnings.push(`${n.id}: its sentence has ${t.length} characters (about 90): "${t}"`);
    if (n.tradeoff && (n.tradeoff.length > WORDS.tradeoff || /\.\s*$/.test(n.tradeoff))) warnings.push(`${n.id}: tradeoff should be one short clause with its number, no full stop: "${n.tradeoff}"`);
  }
  for (const n of [...W.primary, ...pairs.flatMap((p) => p.nodes)].filter((x) => x.role)) n.ranks.forEach((r, i) => {
    if (r.text.length > WORDS.upgradeLine) warnings.push(`${n.id} rank ${i + 1}: ${r.text.length} characters (one line of about 45): "${r.text}"`);
  });

  /* points (for the record) */
  const sum = (ns: NodeDef[]) => ns.reduce((s, n) => s + n.cost.reduce((a, c) => a + c, 0), 0);
  budgets.push(`p:${w}: lanes ${sum(W.primary.filter((n) => n.role === 'lane'))}, forms ${sum(W.primary.filter((n) => n.kind === 'keystone'))}, upgrades ${sum(W.primary.filter((n) => n.role === 'upgrade'))}`);
  for (const p of pairs) budgets.push(`x:${p.id}: ${sum(p.nodes)} points (lane, synergies, bars)`);

  lintGameRules(cat, w, errors, warnings);
  lintRhythm(cat, w, errors, warnings);
  return { errors, warnings, budgets };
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
  const core = [...CORE_STATS, ...PIPELINE_STATS].map((s) => s.id);
  const coreDefs = [...CORE_STATS, ...PIPELINE_STATS].map((s) => [s.id, s] as [string, StatDef]);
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
   * grants, and a weapon and the root of its tree are one thing and may share a name. Lanes are exempt: every
   * weapon has a Speed, Power, Reach and Spread, and a pairing's lane may carry the pairing's name. */
  type Named = { name: string; where: string; links: string[] };
  const named: Named[] = [];
  for (const x of Object.values(cat.weapons)) {
    if (!x || x.stub) continue;
    const root = x.primary.find((n) => n.row === 0);
    named.push({ name: x.name, where: `weapon ${x.id}`, links: root ? [`node ${root.id}`] : [] });
    for (const n of [...x.primary, ...x.secondary.nodes]) if (n.role !== 'lane') named.push({ name: n.name, where: `node ${n.id}`, links: (n.grants ?? []).map((g) => `mech ${g}`) });
    for (const m of [...x.mechanics, ...x.secondary.mechanics]) named.push({ name: m.name, where: `mech ${m.id}`, links: [] });
  }
  for (const p of Object.values(cat.pairs)) {
    if (!p || cat.weapons[p.primary]?.stub) continue;
    named.push({ name: p.name, where: `pairing ${p.id}`, links: (p.gateway.grants ?? []).map((g) => `mech ${g}`) });
    for (const n of p.nodes) if (n.role !== 'lane') named.push({ name: n.name, where: `node ${n.id}`, links: (n.grants ?? []).map((g) => `mech ${g}`) });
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
  // Title Case; a small word may follow a hyphen ("Lock-on Rounds").
  const titleCase = (n: string) => n.split(/\s+/).every((word, i) => word.split('-').every((part, j) =>
    !/^[a-z]/.test(part) || ((i > 0 || j > 0) && SMALL_WORDS.has(part))));
  for (const x of named) if (mine(x.where) && !titleCase(x.name)) errors.names.push(`${x.where}: '${x.name}' is not in Title Case`);
  for (const p of pairs) for (const n of p.nodes) if (n.role === 'lane' && !titleCase(n.name)) errors.names.push(`node ${n.id}: '${n.name}' is not in Title Case`);

  /* secondaryUse: a pairing's gateway reads or modifies a stat of its secondary's tree (s:<S>) or switches on one of
   * its mechanics: the second weapon adds ITS thing. */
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
  }

  /* texts: a rank text (and a pairing's gateway text) states every number its mods carry. A form's or a synergy's
   * numbers may be in its sentence or its tradeoff ("Fire rate -45%"). */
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
  const withTradeoff = (n: NodeDef, t: string) => (n.kind === 'keystone' || n.kind === 'hybridKeystone') && n.tradeoff ? `${t} ${n.tradeoff}` : t;
  const scopeOfNode = (n: NodeDef) => (n.id.startsWith('s:') ? sScope : pScope);
  for (const n of [...W.primary, ...W.secondary.nodes]) n.ranks.forEach((r, i) => textCheck(`${n.id} rank ${i + 1}`, withTradeoff(n, r.text), r.mods, scopeOfNode(n)));
  for (const p of pairs) {
    for (const n of p.nodes) n.ranks.forEach((r, i) => textCheck(`${n.id} rank ${i + 1}`, withTradeoff(n, r.text), r.mods, xScope(p)));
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
    if (n.best) texts.push([`${n.id} best`, n.best]);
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
}

/* ================================================================================================================
 * Element trees (concept/docs/next/ELEMENTS_BUILD.md; ELEMENT_RULES in src/rpg/contract.ts). One element's file:
 * - ids: `e:<el>/root` and `e:<el>/<slug>`, unique in the game; stats and mechanics prefixed '<el>.'.
 * - shape: the root (kind 'root', 1 rank, row 0, no requirement, granting the first mechanic) and three branches
 *   (ElementDef.branches) of exactly five nodes each, every node carrying its branch id.
 * - kinds: node 1 an attribute, nodes 2 to 4 mechanics or enhancements, node 5 the keystone; ranks and costs as
 *   ELEMENT_RULES says; node 1 requires the root, node n requires node n - 1, nothing else.
 * - status: the meter's stats are the element's own; at most 31 mechanics; a mechanic's `upgrades` is its own.
 * - stats: nodes modify only the element's own stats (elements add mechanics, not plain damage) and grant only its
 *   own mechanics; every {stat} and parameter declared.
 * - texts, vocabulary, names: as for the weapons (numbers of mods stated in the rank text, no bare numbers in
 *   mechanic texts, British spelling, Title Case names unique within the tree). Names shared with another element or
 *   a weapon are WARNINGS (the lead decides renames: decision 10).
 * A stub (ElementDef.stub) is checked for ids, shape, kinds and requirements only.
 * ================================================================================================================ */

export const ELEMENT_LINT_CHECKS = ['ids', 'shape', 'kinds', 'requirements', 'status', 'stats', 'texts', 'vocabulary', 'names'] as const;
export type ElementLintCheck = (typeof ELEMENT_LINT_CHECKS)[number];
export interface ElementLintResult { errors: Record<ElementLintCheck, string[]>; warnings: string[] }

const numbersOf = (t: string) => [...t.replace(/−/g, '-').matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => round(Number(m[1])));
const WORD_NUMS: [RegExp, number][] = [[/\b(once|one)\b/i, 1], [/\b(twice|double[sd]?|two)\b/i, 2], [/\b(three|triple[sd]?)\b/i, 3],
  [/\bhal(f|ves|ved)\b/i, 0.5], [/\ball\b/i, 100], [/\b(a quarter|quartered)\b/i, 0.25], [/\b(a third)\b/i, 1 / 3]];
/** Whether `text` states the number of mod m (the value, or base + value for an add, or the factor / percent of a
 *  mul), as the weapons' texts check does. */
export function statesMod(text: string, m: Mod, base: number): boolean {
  const nums = numbersOf(text);
  const words = WORD_NUMS.filter(([re]) => re.test(text)).map(([, v]) => round(v));
  const has = (x: number) => nums.includes(round(Math.abs(x))) || words.includes(round(Math.abs(x)));
  if (m.op === 'add') return has(m.value) || has(base + m.value);
  if (m.op === 'pct') return has(m.value) || has(base * (1 + m.value / 100));
  if (m.value === 0) return /\b(no|not|never|none|nothing|zero)\b/i.test(text);
  return has(m.value) || has((1 - m.value) * 100) || has((m.value - 1) * 100) || has(m.value * 100) || has(1 / m.value) || has(base * m.value);
}

export function lintElement(cat: Catalog, el: ElementId): ElementLintResult {
  const errors = Object.fromEntries(ELEMENT_LINT_CHECKS.map((c) => [c, [] as string[]])) as Record<ElementLintCheck, string[]>;
  const warnings: string[] = [];
  const E = cat.elements?.[el];
  if (!E) { errors.ids.push(`no element '${el}'`); return { errors, warnings }; }
  const stub = !!E.stub;
  const tree = `e:${el}`;
  const rootId = `${tree}/root`;

  /* ids */
  if (E.id !== el) errors.ids.push(`${el}: ElementDef.id is '${E.id}'`);
  const others = new Set<string>();
  for (const w of Object.values(cat.weapons)) if (w) for (const n of [...w.primary, ...w.secondary.nodes]) others.add(n.id);
  for (const p of Object.values(cat.pairs)) if (p) for (const n of p.nodes) others.add(n.id);
  for (const o of ELEMENT_IDS) if (o !== el) for (const n of cat.elements?.[o]?.nodes ?? []) others.add(n.id);
  const seen = new Set<string>();
  for (const n of E.nodes) {
    const slash = n.id.indexOf('/');
    if (n.id.slice(0, slash) !== tree || !SLUG.test(n.id.slice(slash + 1))) errors.ids.push(`${n.id}: id must be '${tree}/<slug>'`);
    if (seen.has(n.id)) errors.ids.push(`${n.id}: used twice`);
    if (others.has(n.id)) errors.ids.push(`${n.id}: also used by another file`);
    seen.add(n.id);
  }
  for (const d of [...E.stats, ...E.mechanics]) if (!d.id.startsWith(`${el}.`)) errors.ids.push(`${d.id}: must start with '${el}.'`);
  for (const [k, v] of [['name', E.name], ['meter', E.meter], ['line', E.line], ['role', E.role], ['colour', E.colour]] as const) if (!v?.trim()) errors.ids.push(`${el}: no ${k}`);
  // counters: two or three words of the one vocabulary; role: one line of the picker; colour: '#rrggbb'
  if (E.counters.length < 2 || E.counters.length > 3) errors.ids.push(`${el}: ${E.counters.length} counters (two or three)`);
  for (const c of E.counters) if (!(COUNTERS as readonly string[]).includes(c)) errors.ids.push(`${el}: counter '${c}' is not one of ${COUNTERS.join(', ')}`);
  if (E.role.length > ROLE_MAX) errors.ids.push(`${el}: role has ${E.role.length} characters (at most ${ROLE_MAX}): "${E.role}"`);
  if (!/^#[0-9a-f]{6}$/i.test(E.colour)) errors.ids.push(`${el}: colour must be '#rrggbb' (has '${E.colour}')`);

  /* shape */
  const root = E.nodes[0];
  if (!root || root.id !== rootId) errors.shape.push(`${tree}: the first node must be '${rootId}'`);
  else {
    if (root.kind !== 'root' || root.ranks.length !== 1 || root.requires?.length || root.row !== 0 || root.branch !== 'root') errors.shape.push(`${rootId}: kind 'root', 1 rank, row 0, branch 'root', no requirement`);
    if (!E.mechanics.length || !root.grants?.includes(E.mechanics[0].id)) errors.shape.push(`${rootId}: must grant the first mechanic (the base effect)`);
  }
  if (E.branches.length !== ELEMENT_RULES.branches) errors.shape.push(`${tree}: ${E.branches.length} branches (${ELEMENT_RULES.branches})`);
  if (new Set(E.branches.map((b) => b.id)).size !== E.branches.length) errors.shape.push(`${tree}: branch ids must be unique`);
  for (const b of E.branches) if (!b.name.trim() || !b.focus.trim() || !SLUG.test(b.id)) errors.shape.push(`${tree}: branch '${b.id}' needs a slug id, a name and a focus`);
  for (const n of E.nodes.slice(1)) if (!E.branches.some((b) => b.id === n.branch)) errors.shape.push(`${n.id}: branch '${n.branch}' is not one of the element's branches`);
  if (E.nodes.length !== 1 + ELEMENT_RULES.branches * ELEMENT_RULES.branchNodes) errors.shape.push(`${tree}: ${E.nodes.length} nodes (${1 + ELEMENT_RULES.branches * ELEMENT_RULES.branchNodes})`);
  for (const n of E.nodes) if (n.exclusive || n.role || n.lane || n.path) errors.shape.push(`${n.id}: element nodes have no exclusive group, role, lane or path`);

  /* kinds and requirements, branch by branch */
  const same = (a: Req[] | undefined, b: Req[]) => JSON.stringify(a ?? []) === JSON.stringify(b);
  for (const b of E.branches) {
    const ns = E.nodes.filter((n) => n.branch === b.id);
    if (ns.length !== ELEMENT_RULES.branchNodes) { errors.shape.push(`${tree} branch ${b.id}: ${ns.length} nodes (${ELEMENT_RULES.branchNodes})`); continue; }
    // the cost rule: node 1 three ranks, nodes 2 to 4 exactly one of 1 rank and two of 3, the keystone 1 rank of 3
    // points, every other rank 1 point: a full branch costs ELEMENT_RULES.branchCost, its keystone keystonePath away
    const full = ns.reduce((a, n) => a + n.cost.reduce((x, c) => x + c, 0), 0);
    const shortest = ns.reduce((a, n) => a + (n.cost[0] ?? 0), 0);
    if (full !== ELEMENT_RULES.branchCost) errors.kinds.push(`${tree} branch ${b.id}: costs ${full} in full (${ELEMENT_RULES.branchCost}: one step of nodes 2 to 4 has 1 rank, the other two 3)`);
    if (shortest !== ELEMENT_RULES.keystonePath) errors.kinds.push(`${tree} branch ${b.id}: its keystone is ${shortest} points away (${ELEMENT_RULES.keystonePath})`);
    const singles = ns.slice(1, 4).filter((n) => n.ranks.length === 1).length;
    if (singles !== 1) errors.kinds.push(`${tree} branch ${b.id}: ${singles} one-rank steps among nodes 2 to 4 (exactly 1)`);
    ns.forEach((n, i) => {
      const want = i === 0 ? ['attribute'] : i === ns.length - 1 ? ['keystone'] : ['mechanic', 'enhancement'];
      if (!want.includes(n.kind)) errors.kinds.push(`${n.id}: node ${i + 1} of a branch is ${want.join(' or ')} (has '${n.kind}')`);
      const k = n.kind as keyof typeof ELEMENT_RULES.cost;
      const okRanks = i === 0 ? [3] : i === ns.length - 1 ? [1] : [1, 3];
      if (!okRanks.includes(n.ranks.length) || n.cost.length !== n.ranks.length || (k in ELEMENT_RULES.cost && n.cost.some((c) => c !== ELEMENT_RULES.cost[k]))) errors.kinds.push(`${n.id}: node ${i + 1} has ${okRanks.join(' or ')} rank(s) of ${ELEMENT_RULES.cost[k] ?? 1} point(s)`);
      if (n.kind === 'mechanic' && !n.grants?.length && !stub) errors.kinds.push(`${n.id}: a mechanic node grants a mechanic`);
      if (n.kind === 'keystone' && !n.grants?.length && !stub) errors.kinds.push(`${n.id}: a keystone grants a mechanic`);
      if ((n.kind === 'attribute' || n.kind === 'enhancement') && n.grants?.length) errors.kinds.push(`${n.id}: an ${n.kind} changes numbers only (no grants)`);
      const prev = i === 0 ? rootId : ns[i - 1].id;
      if (!same(n.requires, [{ node: prev }])) errors.requirements.push(`${n.id}: requires [{ node: '${prev}' }] and nothing else`);
      if (n.row !== i + 1) errors.shape.push(`${n.id}: row ${i + 1}`);
    });
  }

  /* status */
  const own = new Map(E.stats.map((d) => [d.id, d]));
  for (const [k, id] of Object.entries(E.status)) if (id && !own.has(id)) errors.status.push(`${el}: status.${k} '${id}' is not one of its stats`);
  if (E.mechanics.length > 31) errors.status.push(`${el}: ${E.mechanics.length} mechanics (at most 31)`);
  if (stub) return { errors, warnings };

  /* stats */
  const mechs = new Map(E.mechanics.map((m) => [m.id, m]));
  for (const m of E.mechanics) {
    if (m.upgrades && !mechs.has(m.upgrades)) errors.stats.push(`mechanic ${m.id}: upgrades '${m.upgrades}', not one of the element's`);
    for (const sid of [...m.stats, ...[...m.text.matchAll(/\{([^{}]+)\}/g)].map((x) => x[1])]) if (!own.has(sid)) errors.stats.push(`mechanic ${m.id}: stat '${sid}' is not the element's`);
  }
  const granted = new Set<string>();
  for (const n of E.nodes) {
    n.ranks.forEach((r, i) => {
      for (const m of r.mods ?? []) {
        if (!own.has(m.stat)) errors.stats.push(`${n.id} rank ${i + 1}: stat '${m.stat}' is not the element's (element nodes change the element's numbers only)`);
        if (!['add', 'pct', 'mul'].includes(m.op) || !Number.isFinite(m.value)) errors.stats.push(`${n.id}: bad mod ${JSON.stringify(m)}`);
      }
      if (/\{[^{}]+\}/.test(r.text)) errors.stats.push(`${n.id} rank ${i + 1}: {stat} placeholders belong in mechanic texts`);
    });
    for (const g of n.grants ?? []) { granted.add(g); if (!mechs.has(g)) errors.stats.push(`${n.id}: grants '${g}', not one of the element's mechanics`); }
  }
  for (const m of E.mechanics) if (!granted.has(m.id)) warnings.push(`mechanic ${m.id}: no node grants it`);
  for (const d of E.stats) if (d.min !== undefined && d.max !== undefined && d.min > d.max) errors.stats.push(`${d.id}: min above max`);

  /* texts: every mod's number in its rank text; and every number of a rank text is a mod's or printed from a stat
   * ({stat.id} templates of data/elements/kit.ts), never typed in (TEXT_NUMBER_EXCEPTIONS lists what may be) */
  const modNums = (m: Mod, base: number): number[] => {
    const v = m.value;
    if (m.op === 'add') return [Math.abs(v), base, base + v];       // "-25 (from 100 to 75)"
    if (m.op === 'pct') return [Math.abs(v), base, base * (1 + v / 100)];
    return [v, Math.abs((1 - v) * 100), Math.abs((v - 1) * 100), v * 100, v ? 1 / v : 0, base * v];
  };
  for (const n of E.nodes) n.ranks.forEach((r, i) => {
    for (const m of r.mods ?? []) if (!statesMod(r.text, m, own.get(m.stat)?.base ?? 0)) errors.texts.push(`${n.id} rank ${i + 1}: the text does not state ${m.stat} ${m.op} ${m.value}: "${r.text}"`);
    const allowed = new Set([...(TEMPLATED.get(r.text) ?? []), ...TEXT_NUMBER_EXCEPTIONS, ...(r.mods ?? []).flatMap((m) => modNums(m, own.get(m.stat)?.base ?? 0))].map((x) => round(x)));
    const typed = (r.text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number).filter((x) => !allowed.has(round(x)));
    if (typed.length) errors.texts.push(`${n.id} rank ${i + 1}: the number(s) ${typed.join(', ')} are typed in: print them from a stat (templates() in data/elements/kit.ts) or a mod: "${r.text}"`);
    if (r.text.length > WORDS.upgradeLine + 25) warnings.push(`${n.id} rank ${i + 1}: ${r.text.length} characters (one line): "${r.text}"`);
  });
  for (const m of E.mechanics) {
    const bare = m.text.replace(/\{[^{}]+\}/g, '').match(/\d+(?:\.\d+)?/g);
    if (bare) errors.texts.push(`mechanic ${m.id}: the number(s) ${bare.join(', ')} must be stats printed as {stat.id}: "${m.text}"`);
  }

  /* vocabulary */
  const texts: [string, string][] = [[`${el} line`, E.line], [`${el} role`, E.role]];
  for (const n of E.nodes) n.ranks.forEach((r, i) => texts.push([`${n.id} rank ${i + 1}`, r.text]));
  for (const m of E.mechanics) texts.push([`mechanic ${m.id}`, m.text]);
  for (const d of E.stats) texts.push([`stat ${d.id} label`, d.label]);
  for (const b of E.branches) texts.push([`branch ${b.id}`, `${b.name}: ${b.focus}`]);
  for (const [where, t] of texts) {
    for (const [re, use] of RETIRED_WORDS) { const m = re.exec(t.replace(/\{[^{}]+\}/g, '{}')); if (m) errors.vocabulary.push(`${where}: '${m[0]}' (use ${use}): "${t}"`); }
    const b = BANNED.exec(t); if (b) errors.vocabulary.push(`${where}: '${b[0]}' in "${t}"`);
  }
  for (const n of E.nodes) n.ranks.forEach((r, i) => { if (/\.\s*$/.test(r.text)) errors.vocabulary.push(`${n.id} rank ${i + 1}: rank texts end without a full stop: "${r.text}"`); });
  const labels = new Map<string, string>();
  for (const d of E.stats) { const k = d.label.toLowerCase(); if (labels.has(k)) errors.vocabulary.push(`${el}: label '${d.label}' is used by both ${labels.get(k)} and ${d.id}`); labels.set(k, d.id); }

  /* names: Title Case, unique within the tree (a node and the mechanic it grants are one thing) */
  const titleCase = (n: string) => n.split(/\s+/).every((word, i) => word.split('-').every((part, j) => !/^[a-z]/.test(part) || ((i > 0 || j > 0) && SMALL_WORDS.has(part))));
  const names = new Map<string, string[]>();
  const add = (name: string, what: string) => names.set(nameKey(name), [...(names.get(nameKey(name)) ?? []), what]);
  for (const n of E.nodes) if (n.kind !== 'root') add(n.name, `node ${n.id}`);
  for (const m of E.mechanics) if (!E.nodes.some((n) => n.name === m.name && n.grants?.includes(m.id)) && m.id !== E.mechanics[0].id) add(m.name, `mech ${m.id}`);
  for (const x of [...E.nodes.filter((n) => n.kind !== 'root'), ...E.mechanics]) if (!titleCase(x.name)) errors.names.push(`${x.id}: '${x.name}' is not in Title Case`);
  for (const [, list] of names) if (list.length > 1) errors.names.push(`'${list.join("', '")}' share one name`);
  for (const c of elementNameCollisions(cat).filter((c) => c.where.some((w) => w.includes(`${tree}/`) || w.startsWith(`mech ${el}.`)))) warnings.push(`name '${c.name}' is also used by ${c.where.filter((w) => !w.includes(`${tree}/`)).join(', ')} (the lead decides: decision 10)`);
  return { errors, warnings };
}

/** Every name an element tree shares with another element, a weapon, a pairing or their nodes and mechanics (and
 *  with branch names of other elements): the list the lead decides renames from. */
export function elementNameCollisions(cat: Catalog): { name: string; where: string[] }[] {
  const all = new Map<string, { name: string; where: Set<string> }>();
  const add = (name: string, where: string) => { const k = nameKey(name); const e = all.get(k) ?? { name, where: new Set<string>() }; e.where.add(where); all.set(k, e); };
  for (const w of Object.values(cat.weapons)) if (w && !w.stub) {
    add(w.name, `weapon ${w.id}`);
    for (const n of [...w.primary, ...w.secondary.nodes]) if (n.role !== 'lane') add(n.name, `node ${n.id}`);
    for (const m of [...w.mechanics, ...w.secondary.mechanics]) add(m.name, `mech ${m.id}`);
    for (const p of PATHS[w.id]) add(p.name, `path ${w.id}/${p.id}`);
  }
  for (const p of Object.values(cat.pairs)) if (p) {
    add(p.name, `pairing ${p.id}`);
    for (const n of p.nodes) if (n.role !== 'lane') add(n.name, `node ${n.id}`);
    for (const m of p.mechanics) add(m.name, `mech ${m.id}`);
  }
  for (const el of ELEMENT_IDS) {
    const E = cat.elements?.[el];
    if (!E) continue;
    add(E.name, `element ${el}`);
    add(E.meter, `meter ${el}`);
    for (const b of E.branches) add(b.name, `branch ${el}/${b.id}`);
    for (const n of E.nodes) if (n.kind !== 'root') add(n.name, `node ${n.id}`);
    for (const m of E.mechanics) if (!E.nodes.some((n) => n.name === m.name && n.grants?.includes(m.id))) add(m.name, `mech ${m.id}`);
  }
  const out: { name: string; where: string[] }[] = [];
  for (const { name, where } of all.values()) {
    const w = [...where];
    if (w.length < 2 || !w.some((x) => /^(node e:|mech [a-z]+\.|branch |meter |element )/.test(x) && ELEMENT_IDS.some((el) => x.includes(`e:${el}/`) || x.startsWith(`mech ${el}.`) || x.startsWith(`branch ${el}/`) || x.startsWith(`meter ${el}`) || x === `element ${el}`))) continue;
    // an element, its meter and its base effect may share a name ("Toxicity", "Corrosion": decision 4)
    const elOf = (x: string) => ELEMENT_IDS.find((el) => x.includes(`e:${el}/`) || x.startsWith(`branch ${el}/`) || x.startsWith(`mech ${el}.`) || x.startsWith(`meter ${el}`) || x === `element ${el}`);
    const one = elOf(w[0]);
    if (one && w.every((x) => elOf(x) === one && (x.startsWith('meter ') || x.startsWith('element ') || x === `mech ${cat.elements?.[one]?.mechanics[0]?.id}`))) continue;
    // a branch and its own keystone of the same name are one thing (decision 3)
    const els = new Set(w.map((x) => ELEMENT_IDS.find((el) => x.includes(`e:${el}/`) || x.startsWith(`branch ${el}/`) || x.startsWith(`mech ${el}.`) || x.startsWith(`meter ${el}`) || x === `element ${el}`) ?? x));
    if (els.size < 2 && w.every((x) => /^(node e:|branch )/.test(x)) && w.length === 2 && w.some((x) => x.startsWith('branch ')) && w.some((x) => x.startsWith('node e:'))) {
      const node = cat.elements?.[[...els][0] as ElementId]?.nodes.find((n) => `node ${n.id}` === w.find((x) => x.startsWith('node ')));
      if (node?.kind === 'keystone') continue;
    }
    out.push({ name, where: w });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- rhythm: the gun's band and what may touch fire rate (ENEMIES_BUILD.md, "The six guns") ----------
 * - The Beam has no band; every other gun has one (a warning until its owner converts it); a band is 0 < min < max,
 *   and so is a form's own band.
 * - On a gun with a band, fire rate ('rate') is changed only by its Speed lane and its forms. Upgrades, gateways,
 *   pairing lanes, synergies and bars change rhythm by salvos, bigger shells or damage, never by fire rate (the band
 *   would turn it into damage anyway; the data says what happens).
 * - The Speed lane of a slow gun (SLOW_GUNS) with a band: each step is fire rate and damage per shot, both 'pct', the
 *   same amount, and the text names both ("Fire rate +5%, damage +5%"). The Gunner's Speed stays fire rate alone.
 */
function lintRhythm(cat: Catalog, w: WeaponId, errors: Record<LintCheck, string[]>, warnings: string[]) {
  const W = cat.weapons[w]!;
  const bad = (b: { min: number; max: number }) => !(b.min > 0 && b.max > b.min && Number.isFinite(b.max));
  if (w === 'beam') { if (W.band) errors.rhythm.push('beam: the Beam has no rhythm band (it fires continuously)'); return; }
  if (!W.band) { warnings.push(`${w}: no rhythm band yet (WeaponDef.band; ENEMIES_BUILD.md "How to convert a gun")`); return; }
  if (bad(W.band)) errors.rhythm.push(`${w}: band ${JSON.stringify(W.band)} must have 0 < min < max`);
  for (const n of W.primary) {
    if (n.band && n.kind !== 'keystone') errors.rhythm.push(`${n.id}: only a form may have its own band`);
    if (n.band && bad(n.band)) errors.rhythm.push(`${n.id}: band ${JSON.stringify(n.band)} must have 0 < min < max`);
  }
  const pairs = Object.values(cat.pairs).filter((p): p is PairDef => !!p && p.primary === w);
  const rateMods = (mods: Mod[] | undefined) => (mods ?? []).filter((m) => m.stat === 'rate');
  for (const n of [...W.primary, ...W.secondary.nodes, ...pairs.flatMap((p) => p.nodes)]) {
    if (n.lane === 'speed' || n.kind === 'keystone') continue;
    n.ranks.forEach((r, i) => { if (rateMods(r.mods).length) errors.rhythm.push(`${n.id} rank ${i + 1}: changes fire rate; on a gun with a band only the Speed lane and the forms do (use salvos, shells or damage)`); });
  }
  for (const p of pairs) if (rateMods(p.gateway.mods).length) errors.rhythm.push(`${p.id} gateway: changes fire rate; on a gun with a band use salvos or damage`);
  const speed = W.primary.find((n) => n.role === 'lane' && n.lane === 'speed');
  if (!speed) return;
  speed.ranks.forEach((r, i) => {
    const where = `${speed.id} rank ${i + 1}`;
    const rate = rateMods(r.mods), dmg = (r.mods ?? []).filter((m) => m.stat === 'damage');
    if (!(SLOW_GUNS as readonly string[]).includes(w)) {
      if (dmg.length) errors.rhythm.push(`${where}: the ${W.name}'s Speed lane stays fire rate (no damage)`);
      return;
    }
    const ok = rate.length === 1 && dmg.length === 1 && rate[0].op === 'pct' && dmg[0].op === 'pct' && rate[0].value > 0 && rate[0].value === dmg[0].value;
    if (!ok) errors.rhythm.push(`${where}: on a slow gun each Speed step is fire rate and damage, both 'pct', the same amount`);
    if (!/fire rate/i.test(r.text) || !/damage/i.test(r.text)) errors.rhythm.push(`${where}: the text names both fire rate and damage ("Fire rate +5%, damage +5%"): "${r.text}"`);
  });
}

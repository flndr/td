// The consistency page: what the lead and the owner should look at. Every finding is a plain sentence. The
// budgets are those of src/rpg/data/README.md; the sentences name where each number comes from.
import { CORE_STATS, type Mod, type NodeDef, type PairDef, type TreeId, type WeaponId } from '../contract';
import { OWNER_SYNERGIES } from './owner';
import { DUPLICATE_IDS, MECHS, NODES, PATHS, RULES, STATS, WEAPON_IDS, W, isStub, nodeCost, pairOf, pairTree, primaryTree, secondaryTree, totals, wname } from './derive';

export interface Finding { level: 'problem' | 'note'; where: string; text: string; anchor?: string }

/** README budgets. */
export const BUDGET = {
  primary: [55, 65] as const,
  secondary: [16, 20] as const,
  pairing: [10, 14] as const,
  pathNodes: [5, 6] as const,
  pathMechanics: 2,
  keystoneCost: 5,
  keystonePathPoints: 8,
  hybridCost: [2, 3] as const,
  hybridKeys: [2, 3] as const,
  yardstickDps: 480,
  range: [8, 24] as const,
};

const numbersIn = (s: string): number[] => [...String(s).matchAll(/(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
const close = (a: number, b: number): boolean => Math.abs(a - b) < 0.051 || (b !== 0 && Math.abs(a - b) / Math.abs(b) < 0.01);

/** The numbers a modifier would print as ("+12" for pct 12; "0.8" or "20" for mul 0.8; "3" for add 3). */
function modCandidates(m: Mod): number[] {
  const v = Math.abs(m.value);
  const base = STATS.get(m.stat)?.base;
  const out = [v];
  if (m.op === 'mul') out.push(Math.round(Math.abs(m.value - 1) * 1000) / 10, Math.round(v * 100), Math.round(1 / Math.max(0.0001, v) * 100) / 100);
  if (base != null) {
    if (m.op === 'add') out.push(base + m.value, Math.abs(base + m.value), base !== 0 ? Math.round((m.value / base) * 1000) / 10 : v);
    if (m.op === 'mul') out.push(Math.round(base * m.value * 100) / 100);
    if (m.op === 'pct') out.push(Math.round(base * (1 + m.value / 100) * 100) / 100);
  }
  return out;
}

function checkText(n: NodeDef, where: string, out: Finding[]): void {
  (n.ranks ?? []).forEach((r, i) => {
    const nums = numbersIn(r?.text ?? '');
    for (const m of r?.mods ?? []) {
      if (!STATS.has(m.stat)) out.push({ level: 'problem', where, text: `${n.name}, rank ${i + 1}: modifies the stat "${m.stat}", which no weapon, mastery or pairing declares.`, anchor: n.id });
      if (m.value === 0 || (m.op === 'mul' && m.value === 1)) continue;
      if (!modCandidates(m).some((c) => nums.some((x) => close(x, c)))) {
        out.push({ level: 'note', where, text: `${n.name}, rank ${i + 1}: the text "${r.text}" does not show the number of its modifier (${STATS.get(m.stat)?.label ?? m.stat}: ${m.op} ${m.value}). Often only the wording; worth a look.`, anchor: n.id });
      }
    }
    if (i > 0) {
      const prev = n.ranks[i - 1]?.mods ?? [];
      for (const m of r?.mods ?? []) {
        const p = prev.find((x) => x.stat === m.stat && x.op === m.op);
        if (p && m.op !== 'mul' && !STATS.get(m.stat)?.lowerIsBetter && Math.abs(m.value) < Math.abs(p.value) && Math.sign(m.value) === Math.sign(p.value)) {
          out.push({ level: 'note', where, text: `${n.name}: rank ${i + 1} gives less ${STATS.get(m.stat)?.label ?? m.stat} (${m.value}) than rank ${i} (${p.value}). Ranks hold the whole effect, so a rank is expected to include the one before.`, anchor: n.id });
        }
      }
    }
  });
  if ((n.ranks?.length ?? 0) !== (n.cost?.length ?? 0)) out.push({ level: 'problem', where, text: `${n.name} has ${n.ranks?.length ?? 0} ranks but ${n.cost?.length ?? 0} costs.`, anchor: n.id });
  for (const g of n.grants ?? []) if (!MECHS.has(g)) out.push({ level: 'problem', where, text: `${n.name} switches on the mechanic "${g}", which is not declared.`, anchor: n.id });
  for (const r of n.requires ?? []) if ('node' in r && !NODES.has(r.node)) out.push({ level: 'problem', where, text: `${n.name} requires the node "${r.node}", which does not exist.`, anchor: n.id });
  const hasEffect = (n.ranks ?? []).some((r) => (r?.mods?.length ?? 0) > 0) || (n.grants?.length ?? 0) > 0;
  if (!hasEffect && n.kind !== 'gateway' && !n.id.endsWith('/root')) out.push({ level: 'note', where, text: `${n.name} has no modifier and switches on no mechanic: on the sheet it changes nothing.`, anchor: n.id });
}

function checkTree(nodes: NodeDef[], tree: TreeId, where: string, out: Finding[]): void {
  for (const n of nodes) checkText(n, where, out);
  const own = new Set(nodes.map((n) => n.id));
  for (const n of nodes) if (!n.id.startsWith(tree + '/')) out.push({ level: 'problem', where, text: `The id "${n.id}" does not start with "${tree}/".`, anchor: own.has(n.id) ? n.id : undefined });
}

export function weaponFindings(w: WeaponId): Finding[] {
  const out: Finding[] = [];
  const name = wname(w);
  if (isStub(w)) { out.push({ level: 'note', where: name, text: `${name} is still a placeholder: its designer has not delivered.` }); return out; }
  const d = W(w);
  const pt = primaryTree(w);
  const t = totals(pt);
  checkTree(pt.nodes, pt.id, `${name} tree`, out);
  if (t.all < BUDGET.primary[0] || t.all > BUDGET.primary[1]) out.push({ level: 'problem', where: `${name} tree`, text: `The ${name} tree holds ${t.all} points; the rule is ${BUDGET.primary[0]} to ${BUDGET.primary[1]}.` });
  for (const p of PATHS[w]) {
    const inPath = pt.nodes.filter((n) => n.path === p.id && n.kind !== 'keystone');
    const mech = inPath.filter((n) => n.kind === 'mechanic').length;
    if (inPath.length < BUDGET.pathNodes[0] || inPath.length > BUDGET.pathNodes[1]) out.push({ level: 'note', where: `${name} tree`, text: `${p.name} has ${inPath.length} nodes besides its keystone; the rule is ${BUDGET.pathNodes[0]} or ${BUDGET.pathNodes[1]}.` });
    if (mech < BUDGET.pathMechanics) out.push({ level: 'problem', where: `${name} tree`, text: `${p.name} has ${mech} mechanic node${mech === 1 ? '' : 's'}; every path needs at least ${BUDGET.pathMechanics} that change how the weapon behaves.` });
    const key = pt.nodes.find((n) => n.id === `p:${w}/${p.keystone}`);
    if (!key) { out.push({ level: 'problem', where: `${name} tree`, text: `The keystone ${p.keystoneName} (p:${w}/${p.keystone}) is missing.` }); continue; }
    if (nodeCost(key) !== BUDGET.keystoneCost) out.push({ level: 'note', where: `${name} tree`, text: `${key.name} costs ${nodeCost(key)} points; keystones cost ${BUDGET.keystoneCost}.`, anchor: key.id });
    if (!key.tradeoff) out.push({ level: 'problem', where: `${name} tree`, text: `${key.name} has no trade-off written.`, anchor: key.id });
    if (key.exclusive !== `p:${w}/spec`) out.push({ level: 'problem', where: `${name} tree`, text: `${key.name} is not in the exclusive group p:${w}/spec, so it would not exclude the other keystones.`, anchor: key.id });
    const req = (key.requires ?? []).find((r) => 'tree' in r && r.path === p.id);
    if (!req || !('points' in req) || req.points !== BUDGET.keystonePathPoints) out.push({ level: 'note', where: `${name} tree`, text: `${key.name} does not require ${BUDGET.keystonePathPoints} points in ${p.name}.`, anchor: key.id });
    if (!(key.requires ?? []).some((r) => 'level' in r && r.level === RULES.keystoneLevel)) out.push({ level: 'note', where: `${name} tree`, text: `${key.name} does not require level ${RULES.keystoneLevel}.`, anchor: key.id });
  }
  for (const [stat, v] of Object.entries(d.base ?? {})) if (!STATS.has(stat)) out.push({ level: 'problem', where: name, text: `The base number "${stat}" = ${v} has no stat definition.` });
  const range = d.base?.range;
  if (range != null && (range < BUDGET.range[0] || range > BUDGET.range[1])) out.push({ level: 'problem', where: name, text: `Base range ${range} is outside ${BUDGET.range[0]} to ${BUDGET.range[1]}.` });
  for (const c of CORE_STATS) if (d.base?.[c.id] == null) out.push({ level: 'problem', where: name, text: `The base numbers lack ${c.label}.` });
  for (const m of [...(d.mechanics ?? []), ...(d.secondary?.mechanics ?? [])]) for (const s of m.stats ?? []) if (!STATS.has(s)) out.push({ level: 'problem', where: name, text: `The mechanic ${m.name} lists the stat "${s}", which is not declared.` });

  const st = secondaryTree(w);
  checkTree(st.nodes, st.id, `${name} mastery`, out);
  const gate = st.nodes[0];
  if (!gate || gate.id !== `s:${w}/gateway` || gate.kind !== 'gateway') out.push({ level: 'problem', where: `${name} mastery`, text: `The first node of the secondary tree is not the gateway s:${w}/gateway.` });
  const sNodes = st.nodes.filter((n) => n.kind !== 'gateway');
  const sKeys = sNodes.filter((n) => n.kind === 'keystone');
  const sPlain = Math.round(sNodes.filter((n) => n.kind !== 'keystone').reduce((a, n) => a + nodeCost(n), 0));
  const sWithKey = sPlain + (sKeys.length ? Math.max(...sKeys.map(nodeCost)) : 0);
  if (sWithKey < BUDGET.secondary[0] || sWithKey > BUDGET.secondary[1]) {
    if (sPlain < BUDGET.secondary[0] || sPlain > BUDGET.secondary[1]) out.push({ level: 'problem', where: `${name} mastery`, text: `The secondary tree holds ${sPlain} points besides the gateway${sKeys.length ? ` (${sWithKey} with one keystone)` : ''}; the rule is ${BUDGET.secondary[0]} to ${BUDGET.secondary[1]}.` });
  }
  if ((d.secondary?.paths?.length ?? 0) !== 2) out.push({ level: 'note', where: `${name} mastery`, text: `The secondary tree declares ${d.secondary?.paths?.length ?? 0} paths; the rule is two.` });
  for (const k of sKeys) if (k.exclusive !== `s:${w}/spec`) out.push({ level: 'problem', where: `${name} mastery`, text: `${k.name} is not in the exclusive group s:${w}/spec.`, anchor: k.id });

  for (const s of WEAPON_IDS) {
    if (s === w) continue;
    const p = pairOf(w, s);
    if (!p) { out.push({ level: 'problem', where: `${name} + ${wname(s)}`, text: `The pairing ${name} + ${wname(s)} is not designed yet.` }); continue; }
    out.push(...pairFindings(p));
  }
  return out;
}

export function pairFindings(p: PairDef): Finding[] {
  const out: Finding[] = [];
  const where = `${wname(p.primary)} + ${wname(p.secondary)}`;
  const t = pairTree(p);
  checkTree(t.nodes, t.id, where, out);
  const keys = t.nodes.filter((n) => n.kind === 'hybridKeystone');
  const hyb = t.nodes.filter((n) => n.kind === 'hybrid');
  if (!keys.length) out.push({ level: 'problem', where, text: `${p.name} has no hybrid keystone.` });
  else if (keys.length < BUDGET.hybridKeys[0] || keys.length > BUDGET.hybridKeys[1]) out.push({ level: 'note', where, text: `${p.name} has ${keys.length} hybrid keystone${keys.length === 1 ? '' : 's'}; the rule is ${BUDGET.hybridKeys[0]} or ${BUDGET.hybridKeys[1]}.` });
  const groups = new Set(keys.map((k) => k.exclusive));
  if (keys.length > 1 && (groups.size !== 1 || !groups.has(`x:${p.id}/keystone`))) out.push({ level: 'problem', where, text: `The hybrid keystones of ${p.name} do not share the exclusive group x:${p.id}/keystone.` });
  for (const k of keys) {
    if (!k.tradeoff) out.push({ level: 'problem', where, text: `${k.name} (hybrid keystone) has no trade-off written.`, anchor: k.id });
    if (!(k.requires ?? []).some((r) => 'level' in r && r.level === RULES.hybridKeystoneLevel)) out.push({ level: 'note', where, text: `${k.name} does not require level ${RULES.hybridKeystoneLevel}.`, anchor: k.id });
  }
  const hPts = hyb.reduce((a, n) => a + nodeCost(n), 0);
  if (hPts < BUDGET.pairing[0] || hPts > BUDGET.pairing[1]) out.push({ level: 'note', where, text: `The hybrid nodes of ${p.name} hold ${hPts} points; the rule is ${BUDGET.pairing[0]} to ${BUDGET.pairing[1]} besides one keystone.` });
  for (const h of hyb) {
    const trees = new Set((h.requires ?? []).map((r) => ('tree' in r ? r.tree.slice(0, 1) : 'node' in r ? r.node.slice(0, 1) : '')));
    if (!(trees.has('p') && trees.has('s')) && !(h.requires ?? []).some((r) => 'node' in r && r.node.startsWith('x:'))) out.push({ level: 'note', where, text: `${h.name} does not require investment in both trees.`, anchor: h.id });
    for (const c of h.cost ?? []) if (c < BUDGET.hybridCost[0] || c > BUDGET.hybridCost[1]) { out.push({ level: 'note', where, text: `${h.name} costs ${c} points for a rank; hybrid nodes cost ${BUDGET.hybridCost[0]} to ${BUDGET.hybridCost[1]}.`, anchor: h.id }); break; }
  }
  for (const n of t.nodes) for (const r of n.requires ?? []) if ('node' in r && !r.node.startsWith(`x:${p.id}/`)) out.push({ level: 'note', where, text: `${n.name} refers to the node ${r.node} of another tree; pairings should refer to other trees by points only.`, anchor: n.id });
  if (!p.gateway?.text) out.push({ level: 'problem', where, text: `${p.name} does not say what the gateway gives at once.` });
  if (!(p.gateway?.mods?.length) && !(p.gateway?.grants?.length)) out.push({ level: 'note', where, text: `The gateway of ${p.name} has no modifier and no mechanic: what it gives at once is only words.` });
  return out;
}

export function globalFindings(): Finding[] {
  const out: Finding[] = [];
  for (const id of new Set(DUPLICATE_IDS)) out.push({ level: 'problem', where: 'All data', text: `The node id "${id}" is used more than once.` });
  // mechanic texts that print a stat nobody declares; mechanics nothing switches on
  const granted = new Set<string>();
  for (const { def } of NODES.values()) for (const g of def.grants ?? []) granted.add(g);
  for (const w of WEAPON_IDS) for (const s of WEAPON_IDS) for (const g of pairOf(w, s)?.gateway?.grants ?? []) granted.add(g);
  for (const [id, m] of MECHS) {
    for (const ref of String(m.text ?? '').matchAll(/\{([^}]+)\}/g)) if (!STATS.has(ref[1])) out.push({ level: 'problem', where: m.from, text: `The mechanic ${m.name} prints {${ref[1]}}, a stat nobody declares.` });
    if (!granted.has(id)) out.push({ level: 'note', where: m.from, text: `The mechanic ${m.name} (${m.from}) is declared, but no node and no gateway switches it on.` });
  }
  // requirements that ask for more points than the tree holds
  for (const { def, tree } of NODES.values()) for (const r of def.requires ?? []) {
    if (!('tree' in r)) continue;
    const holds = [...NODES.values()].filter((x) => x.tree === r.tree && (!r.path || x.def.path === r.path) && !x.def.exclusive).reduce((a, x) => a + nodeCost(x.def), 0)
      + Math.max(0, ...[...NODES.values()].filter((x) => x.tree === r.tree && (!r.path || x.def.path === r.path) && x.def.exclusive).map((x) => nodeCost(x.def)));
    if (r.points > holds) out.push({ level: 'problem', where: tree, text: `${def.name} needs ${r.points} points in ${r.tree}${r.path ? ` (${r.path})` : ''}, which holds only ${holds}.`, anchor: def.id });
  }
  // the owner's names for these six weapons that the design does not use
  for (const o of OWNER_SYNERGIES) {
    if (!o.pair || !o.name) continue;
    const [a, b] = o.pair.split('+') as [WeaponId, WeaponId];
    const p = pairOf(a, b);
    if (!p) continue;
    const names = [p.name, ...(p.nodes ?? []).map((n) => n.name)].map((x) => x.toLowerCase());
    if (!names.includes(o.name.toLowerCase())) {
      const elsewhere = [...NODES.values()].find((x) => x.def.name.toLowerCase() === o.name!.toLowerCase());
      out.push({ level: 'note', where: `${wname(a)} + ${wname(b)}`, text: `The owner's name “${o.name}” (${o.source}) for ${wname(a)} + ${wname(b)} is not used in that pairing${elsewhere ? `; it appears in ${elsewhere.tree}` : ''}.` });
    }
  }
  return out;
}

/** Specializations of one weapon far apart in direct DPS at the cap. */
export function spreadFindings(rows: { w: WeaponId; specs: { title: string; dps: number }[] }[]): Finding[] {
  const out: Finding[] = [];
  for (const r of rows) {
    if (r.specs.length < 2) continue;
    const best = r.specs.reduce((a, b) => (b.dps > a.dps ? b : a));
    for (const s of r.specs) if (s !== best && s.dps < best.dps * 0.6) out.push({ level: 'note', where: wname(r.w), text: `${wname(r.w)}: the ${s.title} has ${Math.round((s.dps / best.dps) * 100)}% of the ${best.title}'s direct DPS at level ${RULES.levelCap}. Fine if its area, chains or control make up for it; check that it does.` });
  }
  return out;
}

/** What the example builds show: stats past the README's caps, points left, keystones not reached. */
export function buildFindings(list: { w: WeaponId; title: string; stats: Record<string, number>; free: number; missed: string[] }[]): Finding[] {
  const out: Finding[] = [];
  for (const b of list) {
    const where = `${wname(b.w)}: ${b.title}`;
    if ((b.stats.rate ?? 0) > 40) out.push({ level: 'problem', where, text: `${where} reaches a fire rate of ${b.stats.rate.toFixed(1)}/s at level ${RULES.levelCap}; the README caps it at 40.` });
    if ((b.stats.range ?? 0) > 30) out.push({ level: 'problem', where, text: `${where} reaches a range of ${b.stats.range.toFixed(1)}; the README caps it at 30.` });
    if ((b.stats.crit ?? 0) > 100) out.push({ level: 'problem', where, text: `${where} reaches ${Math.round(b.stats.crit)}% crit chance; above 100% is wasted.` });
    if (b.missed.length) out.push({ level: 'note', where, text: `${where} does not reach ${b.missed.join(' and ')} by level ${RULES.levelCap} with the book's priority order.` });
    if (b.free > 1) out.push({ level: 'note', where, text: `${where} ends with ${b.free} points it cannot spend usefully: the next node in its order costs more.` });
  }
  return out;
}

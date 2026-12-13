// Build keys: how a tower's build is written everywhere in the balancing framework, and placing a tower of a key
// at a level on a test fight by the game's own rules (owner: RUNNER). Moved here from scripts/rpg-balance.ts (which
// imports it from here); every key that worked there works here, with the same meaning.
//
// A key is parts joined by '/':
//   <weapon>/base                                         no points spent: the plain tower (the reference Gunner)
//   <weapon>/spec/<form>[/<lanes>]                        a form, no second weapon
//   <weapon>/hyb/<second>/<synergy>[/<form>][/<lanes>]    a second weapon and one of its pairing's synergies
//   <weapon>/ranks/<item>+<item>+...                      explicit ranks, bought in this order
// and, anywhere after the kind, optionally:
//   el:<element>[:<branch>+<branch>]   the element at level 14 with the form, its branches in this order;
//                                      el:<element>:root takes the element with its root only
//   t:<mode>                           the targeting mode (first, last, strong, weak, fast, support, shielded,
//                                      armoured, thickest)
// <form> is a PATHS id or its keystone's slug (gunner/spec/rapid = gunner/spec/gatling); <synergy> a hybrid
// keystone's slug (thunderstorm) or index (0, 1); <lanes> the lanes to push first, joined by '+' (speed+spread).
// An explicit item is a node's short name with an optional rank (`power@5`; no rank: all its ranks), looked up in
// the weapon's tree (p:<weapon>/<name>), then the pairing's (x:<weapon>+<second>/<name>), then the element's
// (e:<element>/<name>); `2nd:<weapon>` takes the second weapon. Example: railgun/ranks/power@9+velocity+power.
import { ELEMENT_IDS, LANES, PATHS, WEAPON_IDS, type ElementId, type LaneId, type NodeId, type WeaponId } from '../../contract';
import { PAIRS, WEAPONS } from '../../data';
import { TARGET_MODES, type FightTest, type TargetMode, type TowerView } from '../../sim/contract';
import { trainRate, xpBetween } from '../../sim/rules';
import { RULES } from '../../data/rules';
import { NODE_BY_ID, buildWish, elementOrder, spendElement, spendWish, type BuildSpec, type Wish } from './wish';

export type { BuildSpec, Wish } from './wish';

/** One explicit item of a `ranks` key: a node to a rank, or the second weapon. */
export type RankItem = { node: NodeId; rank: number } | { secondary: WeaponId };

/** A build key, read. */
export interface BuildKey {
  key: string;
  weapon: WeaponId;
  kind: 'base' | 'spec' | 'hyb' | 'ranks';
  /** The form, lanes, second weapon and synergy (spec and hyb), else null. */
  spec: BuildSpec | null;
  /** The explicit items (ranks), else null. */
  ranks: RankItem[] | null;
  element: { id: ElementId; branches?: string[] } | null;
  targeting: TargetMode | null;
}

const isLanes = (x: string) => x.split('+').every((l) => (LANES as readonly string[]).includes(l));

/** Reads a key; throws an Error that names the key and what is wrong. */
export function parseBuildKey(key: string): BuildKey {
  const parts = key.split('/');
  const elPart = parts.find((x) => x.startsWith('el:'));
  const tPart = parts.find((x) => x.startsWith('t:'));
  if (parts.filter((x) => x.startsWith('el:')).length > 1) throw new Error(`two elements in ${key}`);
  if (parts.filter((x) => x.startsWith('t:')).length > 1) throw new Error(`two targeting modes in ${key}`);
  const [weapon, kind, ...rest] = parts.filter((x) => x !== elPart && x !== tPart) as [WeaponId, string, ...string[]];
  if (!(WEAPON_IDS as readonly string[]).includes(weapon)) throw new Error(`no weapon '${weapon}' in ${key} (${WEAPON_IDS.join(', ')})`);
  const [, elId, br] = elPart ? elPart.split(':') : [];
  if (elPart && !(ELEMENT_IDS as readonly string[]).includes(elId)) throw new Error(`no element '${elId}' in ${key} (${ELEMENT_IDS.join(', ')})`);
  const element = elId ? { id: elId as ElementId, ...(br ? { branches: br.split('+') } : {}) } : null;
  let targeting: TargetMode | null = null;
  if (tPart) {
    const m = tPart.slice(2);
    if (!(TARGET_MODES as readonly string[]).includes(m)) throw new Error(`no targeting mode '${m}' in ${key} (${TARGET_MODES.join(', ')})`);
    targeting = m as TargetMode;
  }
  const base = { key, weapon, element, targeting };
  if (kind === 'base') {
    if (rest.length) throw new Error(`a base key has nothing after 'base': ${key}`);
    return { ...base, kind: 'base', spec: null, ranks: null };
  }
  if (kind === 'ranks') {
    if (rest.length !== 1 || !rest[0]) throw new Error(`a ranks key is <weapon>/ranks/<item>+<item>: ${key}`);
    return { ...base, kind: 'ranks', spec: null, ranks: parseRanks(weapon, rest[0], element?.id ?? null, key) };
  }
  if (kind !== 'spec' && kind !== 'hyb') throw new Error(`bad build key ${key}: the second part is base, spec, hyb or ranks`);
  const lanesPart = rest.length && isLanes(rest[rest.length - 1]) ? rest.pop()! : '';
  const lanes = lanesPart ? lanesPart.split('+') as LaneId[] : undefined;
  const el = element ? { element: element.id, branches: element.branches } : {};
  if (kind === 'spec') {
    if (!rest[0]) throw new Error(`no form in ${key}`);
    if (!PATHS[weapon].some((p) => p.id === rest[0] || p.keystone === rest[0])) throw new Error(`no form '${rest[0]}' in ${key} (${PATHS[weapon].map((p) => `${p.id}/${p.keystone}`).join(', ')})`);
    if (rest.length > 1) throw new Error(`unknown part '${rest[1]}' in ${key}`);
    return { ...base, kind: 'spec', ranks: null, spec: { weapon, form: rest[0], lanes, ...el } };
  }
  const [second, syn, form] = rest as [WeaponId, string, string?];
  const pair = PAIRS[`${weapon}+${second}`];
  if (!pair) throw new Error(`no pairing ${weapon}+${second} in ${key}`);
  const synergy = /^\d+$/.test(syn ?? '') ? Number(syn) : syn;
  let f = form;
  if (!f) {
    const node = pair.nodes.find((n) => n.kind === 'hybridKeystone' && (typeof synergy === 'number' ? false : n.id.endsWith(`/${synergy}`)))
      ?? pair.nodes.filter((n) => n.kind === 'hybridKeystone')[typeof synergy === 'number' ? synergy : 0];
    const best = (node?.best ?? '').toLowerCase();
    const forms = PATHS[weapon].map((p) => ({ p, best: (WEAPONS[weapon].primary.find((n) => n.id === `p:${weapon}/${p.keystone}`)?.best ?? '').toLowerCase() }));
    const crowd = /crowd|swarm|group/.test(best);
    f = (forms.find((x) => crowd === /crowd|swarm|group/.test(x.best)) ?? forms[0]).p.id;
  }
  return { ...base, kind: 'hyb', ranks: null, spec: { weapon, form: f, lanes, secondary: second, synergy, ...el } };
}

function parseRanks(weapon: WeaponId, text: string, element: ElementId | null, key: string): RankItem[] {
  const out: RankItem[] = [];
  let second: WeaponId | null = null;
  for (const item of text.split('+')) {
    if (item.startsWith('2nd:')) {
      const w = item.slice(4) as WeaponId;
      if (!PAIRS[`${weapon}+${w}`]) throw new Error(`no pairing ${weapon}+${w} in ${key}`);
      second = w;
      out.push({ secondary: w });
      continue;
    }
    const [name, rk] = item.split('@');
    const ids = [`p:${weapon}/${name}`, ...(second ? [`x:${weapon}+${second}/${name}`] : []), ...(element ? [`e:${element}/${name}`] : [])];
    const id = ids.find((x) => NODE_BY_ID.has(x));
    if (!id) throw new Error(`no node '${name}' for ${weapon}${second ? `+${second}` : ''}${element ? ` with ${element}` : ''} in ${key} (looked for ${ids.join(', ')})`);
    const max = NODE_BY_ID.get(id)!.ranks.length;
    const rank = rk === undefined ? max : Number(rk);
    if (!Number.isInteger(rank) || rank < 1 || rank > max) throw new Error(`rank ${rk} of ${id} in ${key}: 1 to ${max}`);
    out.push({ node: id, rank });
  }
  return out;
}

/** A build key as a BuildSpec (the old API of scripts/rpg-balance.ts: spec and hyb keys; `t:` is ignored here). */
export function parseBuild(key: string): BuildSpec {
  const k = parseBuildKey(key);
  if (!k.spec) throw new Error(`bad build key ${key}: parseBuild reads spec and hyb keys (use parseBuildKey)`);
  return k.spec;
}

/** The wish list of a spec or hyb key (the bots' order). */
export function wishFor(key: string): Wish {
  return buildWish(parseBuild(key));
}

/** Every spec and hyb key of the game (one per form, one per synergy). */
export function allBuilds(): string[] {
  const out: string[] = [];
  for (const w of WEAPON_IDS) {
    for (const p of PATHS[w]) out.push(`${w}/spec/${p.id}`);
    for (const s of WEAPON_IDS) {
      const pair = PAIRS[`${w}+${s}`];
      if (!pair) continue;
      for (const n of pair.nodes) if (n.kind === 'hybridKeystone') out.push(`${w}/hyb/${s}/${n.id.split('/')[1]}`);
    }
  }
  return out;
}

/* ---------------------------------------------------------------- placing */

/** Lane samples within reach of each tile for a range in tiles (where a tower does the most work), as the bots. */
export function laneCoverage(f: Pick<FightTest, 'cols' | 'rows' | 'lane' | 'buildable'>, rangeTiles: number): Float64Array {
  const out = new Float64Array(f.cols * f.rows);
  const n = f.lane.px.length;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r)) continue;
    let k = 0;
    for (let i = 0; i < n; i += 10) {
      const dx = f.lane.px[i] - (c + 0.5), dy = f.lane.py[i] - (r + 0.5);
      if (dx * dx + dy * dy <= rangeTiles * rangeTiles) k++;
    }
    out[r * f.cols + c] = k;
  }
  return out;
}

/** The free tile that covers the most lane for the weapon's base range (ties: the first in reading order). */
export function bestTile(f: Pick<FightTest, 'cols' | 'rows' | 'lane' | 'buildable' | 'towerAt'>, weapon: WeaponId): [number, number] | null {
  const cov = laneCoverage(f, WEAPONS[weapon].base.range / 4);
  let best: [number, number] | null = null, score = -1;
  for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
    if (!f.buildable(c, r) || f.towerAt(c, r)) continue;
    const s = cov[r * f.cols + c];
    if (s > score) { score = s; best = [c, r]; }
  }
  return best;
}

/** What placeBuild needs: a key, a level, where, and whether gold pays. */
export interface PlaceSpec {
  build: string;
  level?: number;
  at?: [number, number];
  targeting?: TargetMode;
  /** Pay from the fight's gold (default false: the gold is added first). */
  pay?: boolean;
  /** Reach the level by training bought with gold (default false: the test control setLevel). */
  train?: boolean;
  /** The wave whose training price is quoted for the investment (default: max(1, the fight's wave)). */
  wave?: number;
}

/** A placed tower and what it cost. */
export interface Placed {
  tower: TowerView;
  key: BuildKey;
  investment: {
    gold: number; price: number; training: number; trainingPaid: boolean;
    weaponPoints: number; elementPoints: number; level: number; pads: number;
  };
}

/** Points a build has spent, as the game charges them (the model's own rule): every owned node's costs, a tree's
 *  free root nothing, the second weapon's gateway the rule's price; weapon trees (primary, mastery, pairing) and
 *  element nodes apart. Equal to the sheet's pointsSpent and element.pointsSpent (tests/balance_run.test.ts). */
export function pointsSpent(ranks: Readonly<Record<string, number>>): { weapon: number; element: number } {
  let weapon = 0, element = 0;
  for (const [id, r] of Object.entries(ranks)) {
    const n = NODE_BY_ID.get(id);
    if (!n || !(r > 0) || n.kind === 'root' || id.endsWith('/root')) continue;
    let c = 0;
    for (let k = 1; k <= r; k++) c += n.kind === 'gateway' ? RULES.gateway.cost : n.cost[k - 1] ?? n.cost[n.cost.length - 1] ?? 0;
    if (id.startsWith('e:')) element += c; else weapon += c;
  }
  return { weapon, element };
}

/** Puts a tower of `spec.build` at `spec.level` on a test fight by the game's rules: placed with the place command
 *  (its price), its level set (setLevel) or trained (train), its points spent with buy / pickSecondary / respec /
 *  pickElement, which refuse what the level does not allow (a second weapon from 8, a form from 12, an element from
 *  14). Spec and hyb keys follow the bots' wish order (scripts/rpg-bots.ts); ranks keys are bought in order and any
 *  refusal is an error; the element of a base key is an error (an element needs a form). Throws an Error with the
 *  game's reason when something is refused. */
export function placeBuild(f: FightTest, spec: PlaceSpec): Placed {
  const key = parseBuildKey(spec.build);
  const level = spec.level ?? 1;
  if (!Number.isInteger(level) || level < 1 || level > 40) throw new Error(`level ${level} of ${spec.build}: 1 to 40`);
  const tile = spec.at ?? bestTile(f, key.weapon);
  if (!tile) throw new Error(`no free tile for ${spec.build}`);
  const q = f.placeQuote();
  if (!spec.pay && q.ok) f.addGold(q.cost);
  const p = f.place(key.weapon, tile[0], tile[1]);
  if (!p.ok) throw new Error(`${spec.build} at [${tile[0]}, ${tile[1]}]: ${p.reason}`);
  const t = p.tower;
  const wave = spec.wave ?? Math.max(1, f.wave);
  let training = 0, trainingPaid = false;
  if (level > 1) {
    if (spec.train) {
      const tq = f.trainQuote(t.id, level - 1);
      // the quote with too little gold prices one level only: the full price is the game's own formula
      const full = Math.ceil(xpBetween(1, 0, level) * trainRate(f.wave));
      if (!spec.pay) f.addGold(full);
      const r = f.train(t.id, level - 1);
      if (!r.ok) throw new Error(`${spec.build}: training to level ${level}: ${r.reason}`);
      if (t.level !== level) throw new Error(`${spec.build}: training reached level ${t.level}, not ${level} (${tq.reason || 'the gold bought fewer levels'})`);
      training = r.cost; trainingPaid = true;
    } else {
      const r = f.setLevel(t.id, level);
      if (!r.ok) throw new Error(`${spec.build}: level ${level}: ${r.reason}`);
      training = Math.ceil(xpBetween(1, 0, level) * trainRate(wave));
    }
  }
  spendKey(f, t, key);
  const mode = spec.targeting ?? key.targeting;
  if (mode) {
    const r = f.setTargeting(t.id, mode);
    if (!r.ok) throw new Error(`${spec.build}: targeting ${mode}: ${r.reason}`);
  }
  const pts = pointsSpent(t.build.ranks);
  return {
    tower: t, key,
    investment: { gold: p.cost + training, price: p.cost, training, trainingPaid, weaponPoints: pts.weapon, elementPoints: pts.element, level: t.level, pads: 1 },
  };
}

/** Spends a placed tower's points along its key (see placeBuild). */
export function spendKey(f: FightTest, t: TowerView, key: BuildKey): void {
  const buy = (id: NodeId) => f.buy(t.id, id).ok;
  const pickEl = (e: ElementId) => f.pickElement!(t.id, e).ok;
  if (key.kind === 'base') {
    if (key.element) throw new Error(`${key.key}: an element needs a form (a base tower has none)`);
    return;
  }
  if (key.spec) {
    spendWish(t, buildWish(key.spec), buy, (w) => f.pickSecondary(t.id, w).ok, () => f.respec(t.id).ok, pickEl);
    return;
  }
  for (const it of key.ranks ?? []) {
    if ('secondary' in it) {
      const r = f.pickSecondary(t.id, it.secondary);
      if (!r.ok) throw new Error(`${key.key}: second weapon ${it.secondary}: ${r.reason}`);
      continue;
    }
    if (it.node.startsWith('e:') && key.element && t.build.element !== key.element.id) {
      const r = f.pickElement!(t.id, key.element.id);
      if (!r.ok) throw new Error(`${key.key}: element ${key.element.id}: ${r.reason}`);
    }
    while ((t.build.ranks[it.node] ?? 0) < it.rank) {
      const r = f.buy(t.id, it.node);
      if (!r.ok) throw new Error(`${key.key}: ${it.node} rank ${(t.build.ranks[it.node] ?? 0) + 1}: ${r.reason}`);
    }
  }
  if (key.element) {
    if (t.level < 14) throw new Error(`${key.key}: an element needs level 14 (the tower is ${t.level})`);
    if (t.build.element !== key.element.id) {
      const r = f.pickElement!(t.id, key.element.id);
      if (!r.ok) throw new Error(`${key.key}: element ${key.element.id}: ${r.reason}`);
    }
    // the named branches (if any) with the rest of the element's points, as the bots spend them
    if (!key.ranks?.some((x) => 'node' in x && x.node.startsWith('e:'))) spendElement(t, { id: key.element.id, nodes: elementOrder(key.element.id, key.element.branches) }, buy, pickEl);
  }
}

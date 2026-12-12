// The balance instrument for the tower RPG (concept/docs/TOWER_RPG_BALANCE.md). Builds compared with each other:
// boards of ONE weapon and ONE build, single towers against standard crowds, mixed boards' damage shares, and an
// ablation that finds nodes doing nothing. Uses the bots (scripts/rpg-bots.ts) and the fight (src/rpg/sim).
//
//   bun scripts/rpg-balance.ts builds                                  every build key
//   bun scripts/rpg-balance.ts board --build=cannon/spec/heavy --seed=1 [--max=200] [--json=f]
//   bun scripts/rpg-balance.ts matrix --builds=all|<k1,k2,..>|<weapon> --seeds=1,2 --jobs=3 --out=<dir>
//   bun scripts/rpg-balance.ts table --out=<dir>                       the board table from a matrix's files
//   bun scripts/rpg-balance.ts profile [--builds=..] [--levels=12,20,40] [--json=f]
//   bun scripts/rpg-balance.ts ablate --builds=.. [--level=40]         nodes under 1% of their build
//   bun scripts/rpg-balance.ts mixed --policy=specialist|hybrid|fixed --seeds=1,2 [--json=f]
//
// Build keys (the lanes shape, concept/docs/TOWER_RPG_LANES.md; scripts/rpg-bots.ts buildWish says the order):
//   <weapon>/spec/<form>[/<lanes>]                       a form, no second weapon
//   <weapon>/hyb/<second>/<synergy>[/<form>][/<lanes>]   with a second weapon and one of its pairing's synergies
// <form> is a PATHS id or its keystone's slug (gunner/spec/rapid = gunner/spec/gatling); <synergy> a hybrid
// keystone's slug (thunderstorm) or index (0, 1); <lanes> the lanes to push first, joined by '+' (speed+spread;
// the rest follow by the form's `best`). Without <form>, a hybrid takes the form whose `best` matches the synergy's.
// Forms and synergies are skipped until the level allows them; then the tower resets (free) and rebuilds.
// An element: one more part anywhere after the kind, `el:<element>[:<branch>+<branch>]` (gunner/spec/gatling/el:poison,
// cannon/spec/heavy/el:poison:wasteland+rupture): taken at level 14 with the form, its branches bought in that order.
//   bun scripts/rpg-balance.ts profile --builds=gunner/spec/gatling,gunner/spec/gatling/el:poison --levels=20,40 [--scenarios=dense,tank8]
// `el:<element>:root` takes the element with its root only (the base effect, no element point spent).
//   bun scripts/rpg-balance.ts elements --element=poison|all [--jobs=4] [--out=dir]   the element report (all carriers,
//        root and each branch, every element scenario; and Gatling / Heavy Cannon carriers beside a partner)
//        --impl=<file.ts>: run a draft implementation (its `export const ELEMENT`) instead of the game's for its element
//   bun scripts/rpg-balance.ts pair --build=<build with el:> --partner=<build> [--scenarios=..]   one carrier + partner
import { ARCHETYPE_IDS, ELEMENT_IDS, LANES, PATHS, WEAPON_IDS, type ElementId, type EnemyId, type LaneId, type WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { ALL_ELEMENTS, createTestFight, FIGHT_RULES, type FightTest, type TowerView } from '../src/rpg/sim';
import { ELEMENTS } from '../src/rpg/data';
import { POLICIES, buildWish, elementsArg, registry, runBot, spendWish, type BotPolicy, type BotResult, type BuildSpec, type Wish } from './rpg-bots';

/* ---------------------------------------------------------------- builds */

const isLanes = (x: string) => x.split('+').every((l) => (LANES as readonly string[]).includes(l));

/** A build key as a BuildSpec (see the key syntax above). */
export function parseBuild(key: string): BuildSpec {
  const parts = key.split('/');
  const elPart = parts.find((x) => x.startsWith('el:'));
  const [weapon, kind, ...rest] = parts.filter((x) => x !== elPart) as [WeaponId, string, ...string[]];
  if (!WEAPONS[weapon]) throw new Error(`no weapon in ${key}`);
  const [, elId, br] = elPart ? elPart.split(':') : [];
  if (elId && !(ELEMENT_IDS as readonly string[]).includes(elId)) throw new Error(`no element '${elId}' in ${key}`);
  const el = elId ? { element: elId as ElementId, branches: br ? br.split('+') : undefined } : {};
  const lanesPart = rest.length && isLanes(rest[rest.length - 1]) ? rest.pop()! : '';
  const lanes = lanesPart ? lanesPart.split('+') as LaneId[] : undefined;
  if (kind === 'spec') {
    if (!rest[0]) throw new Error(`no form in ${key}`);
    return { weapon, form: rest[0], lanes, ...el };
  }
  if (kind === 'hyb') {
    const [second, syn, form] = rest as [WeaponId, string, string?];
    const pair = PAIRS[`${weapon}+${second}`];
    if (!pair) throw new Error(`no pairing ${weapon}+${second}`);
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
    return { weapon, form: f, lanes, secondary: second, synergy, ...el };
  }
  throw new Error(`bad build key ${key}`);
}

export function wishFor(key: string): Wish {
  return buildWish(parseBuild(key));
}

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

function pickBuilds(spec: string): string[] {
  if (spec.includes(',') && spec.split(',').every((x) => !x.includes('/'))) return spec.split(',').flatMap(pickBuilds);
  if (spec === 'all') return allBuilds();
  if (spec === 'specs') return allBuilds().filter((k) => k.includes('/spec/'));
  if ((WEAPON_IDS as readonly string[]).includes(spec)) return allBuilds().filter((k) => k.startsWith(`${spec}/`));
  return spec.split(',');
}

/* ---------------------------------------------------------------- one-build boards */

export interface BoardResult {
  build: string; seed: number; wave: number;
  /** At each checkpoint wave: gate when sent, gate lost so far, the mean front over the 10 waves before. */
  checks: Record<number, { gate: number; lost: number; front: number }>;
  bySource: Record<string, number>;
  levels: number[]; towers: number; seconds: number;
}
export const CHECKS = [20, 40, 60, 80, 100, 120];

export function summarize(build: string, r: BotResult): BoardResult {
  const checks: BoardResult['checks'] = {};
  let lost = 0;
  for (let i = 1; i < r.samples.length; i++) {
    const s = r.samples[i], p = r.samples[i - 1];
    lost += Math.max(0, p.gate - s.gate);
    if (CHECKS.includes(s.wave)) {
      const win = r.samples.filter((x) => x.wave > s.wave - 10 && x.wave <= s.wave);
      checks[s.wave] = { gate: s.gate, lost: Math.round(lost * 10) / 10, front: Math.round((win.reduce((a, x) => a + x.front, 0) / win.length) * 100) / 100 };
    }
  }
  return { build, seed: r.seed, wave: r.wave, checks, bySource: r.bySource, levels: r.levels, towers: r.towers, seconds: r.seconds };
}

export function runBoard(build: string, seed: number, maxWave = 200): BoardResult {
  const weapon = build.split('/')[0] as WeaponId;
  const policy: BotPolicy = { ...POLICIES.specialist, name: build, weapons: [weapon], wish: wishFor(build) };
  return summarize(build, runBot(policy, seed, { maxWave }));
}

/* ---------------------------------------------------------------- single towers against standard crowds */

const TILE: [number, number] = [4, 3];   // between the lane's first two legs: both in reach of a 3-tile range
/** Wave a tower of this level meets on the pace (PACE in rules.ts). */
const WAVE_AT: Record<number, number> = { 12: 11, 20: 25, 30: 45, 40: 70 };

/** The standing scenarios (30 s each, enemies of the wave a tower of this level meets on the pace; ref = the
 *  reference tower's direct DPS at that wave, hit = the wave's reference hit, rules.ts):
 *  - crowd   a pack of 8 mites a second (5 ref each): every level-40 tower clears it (kept for the old tables)
 *  - armour  a brute every 0.7 s (30 ref, armour 0.35 hit)
 *  - boss    one boss standing in range (endless health, armour 0.3 hit)
 *  The element scenarios (from the element owners' tools; they discriminate at level 40):
 *  - dense   a pack of 8 tougher mites a second (11 ref each): a crowd that piles up
 *  - stream  a loose stream, one mite every 1/3 s (15 ref): enemies a tile or so apart
 *  - runners a runner every 0.25 s (14 ref): fast enemies
 *  - healed  a brute every 1.4 s (30 ref, armour 0.35 hit) and a healer every 2.8 s (11 ref)
 *  - shield  a shield bearer every 0.7 s (20 ref of health, half that again as shield)
 *  - tank    one enemy standing in range with endless health and armour 0.35 hit (today's scale)
 *  - tank8   the same with armour 8 hits (the planned armour scale: eight standard bullets off every hit) */
export const SCENARIOS = ['crowd', 'armour', 'boss', 'dense', 'stream', 'runners', 'healed', 'shield', 'tank', 'tank8'] as const;
/** The archetype scenarios (ENEMIES_BUILD.md, for the enemy owners): 'arch:<id>' is one enemy of `id` every second
 *  for 25 s, each with its own data (health = its share of a Grunt of the wave, armour, shield, abilities). Run
 *  `bun scripts/rpg-balance.ts archetypes --builds=<keys> --level=40 [--ids=bulwark,sentinel]`. */
export type Crowd = (typeof SCENARIOS)[number] | `arch:${EnemyId}`;
export const ARCH_SCENARIOS: readonly Crowd[] = ARCHETYPE_IDS.map((id) => `arch:${id}` as Crowd);
/** The scenarios of the element report (crowd left out: everything clears it). */
export const ELEMENT_SCENARIOS: readonly Crowd[] = ['dense', 'stream', 'runners', 'armour', 'healed', 'shield', 'tank', 'tank8', 'boss'];

/** Spawns tick k of scenario `crowd` (T ticks in all); returns the health offered. */
function scenarioStep(f: FightTest, crowd: Crowd, k: number, T: number, wave: number): number {
  const ref = FIGHT_RULES.refTowerDps(wave), hit = FIGHT_RULES.refHit(wave);
  let offered = 0;
  const pack = (hp: number) => { for (let i = 0; i < 8; i++) offered += f.spawn('mite', { d: 0.1 + i * 0.12, off: ((i % 4) - 1.5) * 0.12, wave, hp, armor: 0 }).maxHp; };
  switch (crowd) {
    case 'crowd': if (k % 60 === 0 && k < T - 240) pack(5 * ref); break;
    case 'dense': if (k % 60 === 0 && k < T - 240) pack(11 * ref); break;
    case 'armour': if (k % 42 === 0 && k < T - 300) offered += f.spawn('brute', { d: 0.1, wave, hp: 30 * ref, armor: 0.35 * hit }).maxHp; break;
    case 'boss': if (k === 0) f.spawn('boss', { d: 8.5, speed: 0, wave, hp: 1e13, armor: 0.3 * hit }); break;
    case 'stream': if (k % 20 === 0 && k < T - 240) offered += f.spawn('mite', { d: 0.1, off: (((k / 20) % 3) - 1) * 0.15, wave, hp: 15 * ref, armor: 0 }).maxHp; break;
    case 'runners': if (k % 15 === 0 && k < T - 120) offered += f.spawn('runner', { d: 0.1, off: (((k / 15) % 3) - 1) * 0.12, wave, hp: 14 * ref, armor: 0 }).maxHp; break;
    case 'healed':
      if (k < T - 300 && k % 84 === 0) offered += f.spawn('brute', { d: 0.1, wave, hp: 30 * ref, armor: 0.35 * hit }).maxHp;
      if (k < T - 300 && k % 168 === 42) offered += f.spawn('healer', { d: 0.1, wave, hp: 11 * ref, armor: 0 }).maxHp;
      break;
    case 'shield': if (k % 42 === 0 && k < T - 300) { const e = f.spawn('shield', { d: 0.1, wave, hp: 20 * ref, shield: 10 * ref, armor: 0 }); offered += e.maxHp + e.maxShield; } break;
    case 'tank': if (k === 0) f.spawn('brute', { d: 8.5, speed: 0, wave, hp: 1e13, armor: 0.35 * hit }); break;
    case 'tank8': if (k === 0) f.spawn('brute', { d: 8.5, speed: 0, wave, hp: 1e13, armor: 8 * hit }); break;
    default:
      if (crowd.startsWith('arch:') && k % 60 === 0 && k < T - 300) {
        const e = f.spawn(crowd.slice(5) as EnemyId, { d: 0.1, wave });
        offered += e.maxHp + e.maxShield;
      }
  }
  return offered;
}

/** A tower of `build` at `level` on a tile (the first free of `tiles`), its build spent (element included). */
function placeBuild(f: FightTest, build: string, level: number, tiles: readonly [number, number][]): TowerView {
  const weapon = build.split('/')[0] as WeaponId;
  for (const [c, r] of tiles) {
    const p = f.place(weapon, c, r);
    if (!p.ok) continue;
    const t = p.tower;
    f.setLevel(t.id, level);
    spendWish(t, wishFor(build), (id) => f.buy(t.id, id).ok, (w) => f.pickSecondary(t.id, w).ok, () => f.respec(t.id).ok, (e) => f.pickElement!(t.id, e).ok);
    return t;
  }
  throw new Error(`no tile for ${build}`);
}
const PARTNER_TILES: [number, number][] = [[5, 3], [3, 3], [4, 4], [4, 2], [5, 4], [3, 4], [5, 2], [3, 2]];

/** One scenario of 30 s: the carrier on TILE, an optional partner beside it; damage each dealt. */
/** Element implementations to run instead of the game's (`--impl=<file>`: a draft's `ELEMENT` replaces its element). */
let IMPLS: readonly unknown[] | undefined;
export function useElementImpl(impl: { id: string } | null): void {
  IMPLS = impl ? [...ALL_ELEMENTS.filter((x) => x.id !== impl.id), impl] : undefined;
}
export function measure(build: string, level: number, crowd: Crowd, partner: string | null = null, seed = 3, extra?: (f: FightTest, t: TowerView) => void): { dealt: number; partner: number; offered: number; by: Record<string, number> } {
  const f = createTestFight({ seed, mechanics: registry(), elements: IMPLS });
  f.addGold(1e9);
  const t = placeBuild(f, build, level, [TILE]);
  const p = partner ? placeBuild(f, partner, level, PARTNER_TILES) : null;
  extra?.(f, t);
  const wave = WAVE_AT[level] ?? Math.round(level * 1.75);
  let offered = 0;
  const T = 30 * 60;
  for (let k = 0; k < T; k++) {
    offered += scenarioStep(f, crowd, k, T, wave);
    f.step();
    (f as any).gate = 100;
    if (k % 30 === 0) f.drainEvents();
  }
  return { dealt: t.dealt, partner: p ? p.dealt : 0, offered, by: { ...(t.dealtBy ?? {}) } };
}

/** Damage one tower deals in 30 s in a scenario (see SCENARIOS). */
export function profileOne(build: string, level: number, crowd: Crowd, extra?: (f: FightTest, t: TowerView) => void): { dealt: number; offered: number; by: Record<string, number> } {
  const r = measure(build, level, crowd, null, 3, extra);
  return { dealt: r.dealt, offered: r.offered, by: r.by };
}

/* ---------------------------------------------------------------- the element report */

/** The carriers of the element report: one form of each weapon. */
export const ELEMENT_CARRIERS: Record<string, string> = {
  Gatling: 'gunner/spec/gatling', 'Heavy Cannon': 'cannon/spec/heavy', Railgun: 'railgun/spec/velocity',
  Beam: 'beam/spec/focus', 'Cruise Missile': 'missile/spec/cruise', Arc: 'arc/spec/chain',
};
export const ELEMENT_PARTNERS: Record<string, string> = { Gatling: 'gunner/spec/gatling', 'Heavy Cannon': 'cannon/spec/heavy' };
/** The variants of an element: the root only and each branch bought in full (14 points: the branch, then one more). */
export const elementVariants = (el: ElementId): string[] => ['root', ...ELEMENTS[el].branches.map((b) => b.id)];

/** One carrier's rows: for each variant, the own gain in every scenario against the carrier without an element. */
export function elementRows(el: ElementId, carrier: string, level = 40): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  const base: Record<string, number> = {};
  for (const c of ELEMENT_SCENARIOS) base[c] = measure(carrier, level, c).dealt;
  for (const v of elementVariants(el)) {
    out[v] = {};
    for (const c of ELEMENT_SCENARIOS) out[v][c] = base[c] > 0 ? measure(`${carrier}/el:${el}:${v}`, level, c).dealt / base[c] - 1 : 0;
  }
  return out;
}
/** A carrier with each variant beside a partner: the partner's gain and the pair's gain against the same pair without
 *  the element. */
export function elementPairRows(el: ElementId, carrier: string, partner: string, level = 40): Record<string, Record<string, [number, number]>> {
  const out: Record<string, Record<string, [number, number]>> = {};
  const base: Record<string, { a: number; b: number }> = {};
  for (const c of ELEMENT_SCENARIOS) { const r = measure(carrier, level, c, partner); base[c] = { a: r.dealt, b: r.partner }; }
  for (const v of elementVariants(el)) {
    out[v] = {};
    for (const c of ELEMENT_SCENARIOS) {
      const r = measure(`${carrier}/el:${el}:${v}`, level, c, partner), B = base[c];
      out[v][c] = [B.b > 0 ? r.partner / B.b - 1 : 0, B.a + B.b > 0 ? (r.dealt + r.partner) / (B.a + B.b) - 1 : 0];
    }
  }
  return out;
}
const pc = (x: number) => `${x >= 0 ? '+' : ''}${Math.round(x * 100)}%`;
function elementTables(el: ElementId, rows: Record<string, Record<string, Record<string, number>>>, pairs: Record<string, Record<string, Record<string, [number, number]>>>): string {
  const head = ['carrier', 'variant', ...ELEMENT_SCENARIOS];
  const lines: string[][] = [];
  for (const [w, r] of Object.entries(rows)) for (const [v, cells] of Object.entries(r)) lines.push([w, v, ...ELEMENT_SCENARIOS.map((c) => pc(cells[c]))]);
  const plines: string[][] = [];
  for (const [k, r] of Object.entries(pairs)) for (const [v, cells] of Object.entries(r)) plines.push([k, v, ...ELEMENT_SCENARIOS.map((c) => `${pc(cells[c][0])} / ${pc(cells[c][1])}`)]);
  return `${ELEMENTS[el].name} at level 40: the carrier's own damage against the same tower without an element\n${grid(head, lines)}\n\n` +
    `${ELEMENTS[el].name}: a Gatling or Heavy Cannon carrier beside a partner (partner's gain / the pair's gain)\n${grid(['carrier + partner', 'variant', ...ELEMENT_SCENARIOS], plines)}`;
}

/* ---------------------------------------------------------------- ablation: what each node of a build is worth */

/** For a build at a level: damage in each crowd with the build, then with each owned node taken out (its points
 *  left unspent). A node whose removal costs under 1% everywhere is dead weight for that build. */
export function ablate(build: string, level: number): { node: string; ranks: number; loss: Record<Crowd, number> }[] {
  const crowds: Crowd[] = ['crowd', 'armour', 'boss'];
  const base: Record<string, number> = {};
  let ranks: Record<string, number> = {};
  let secondary: WeaponId | null = null;
  for (const c of crowds) base[c] = profileOne(build, level, c, (_f, t) => { ranks = { ...t.build.ranks }; secondary = t.build.secondary; }).dealt;
  const out: { node: string; ranks: number; loss: Record<Crowd, number> }[] = [];
  for (const id of Object.keys(ranks)) {
    if (id.endsWith('/root')) continue;
    const loss = {} as Record<Crowd, number>;
    for (const c of crowds) {
      const d = profileOne(build, level, c, (f, t) => {
        // drop the node and everything that needs it: rebuild from the ranks without it, in the order owned
        const keep = { ...ranks }; delete keep[id];
        f.respec(t.id);
        if (secondary) f.pickSecondary(t.id, secondary);
        for (let pass = 0; pass < 6; pass++) for (const [n, r] of Object.entries(keep)) {
          while ((t.build.ranks[n] ?? 0) < r) if (!f.buy(t.id, n).ok) break;
        }
      }).dealt;
      loss[c] = base[c] > 0 ? Math.round((1 - d / base[c]) * 1000) / 10 : 0;
    }
    out.push({ node: id, ranks: ranks[id], loss });
  }
  return out;
}

/* ---------------------------------------------------------------- mixed boards */

export function mixedShares(r: BotResult): Record<string, number> {
  const total = Object.values(r.byWeapon).reduce((a, b) => a + b, 0) || 1;
  const out: Record<string, number> = {};
  for (const [w, v] of Object.entries(r.byWeapon)) out[w] = Math.round((1000 * v) / total) / 10;
  return out;
}

/* ---------------------------------------------------------------- tables */

function grid(head: string[], lines: string[][]): string {
  const widths = head.map((h, i) => Math.max(h.length, ...lines.map((l) => (l[i] ?? '').length)));
  const fmt = (cells: string[]) => '| ' + cells.map((c, i) => (c ?? '').padEnd(widths[i])).join(' | ') + ' |';
  return [fmt(head), '|' + widths.map((w) => '-'.repeat(w + 2)).join('|') + '|', ...lines.map(fmt)].join('\n');
}

export function boardTable(rows: BoardResult[]): string {
  const keys = [...new Set(rows.map((r) => r.build))];
  const lines = keys.map((k) => {
    const rs = rows.filter((r) => r.build === k).sort((a, b) => a.seed - b.seed);
    const mean = rs.reduce((a, r) => a + r.wave, 0) / rs.length;
    const chk = (w: number) => rs.map((r) => r.checks[w] ? `${r.checks[w].front.toFixed(2)}/${r.checks[w].lost}` : '-').join(' ');
    const total = rs.reduce((a, r) => a + Object.values(r.bySource).reduce((x, y) => x + y, 0), 0) || 1;
    const src: Record<string, number> = {};
    for (const r of rs) for (const [s, v] of Object.entries(r.bySource)) src[s] = (src[s] ?? 0) + v;
    const top = Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s, v]) => `${s.replace(/^[a-z]+[.+]/, '')} ${Math.round((100 * v) / total)}%`).join(', ');
    return [k, rs.map((r) => r.wave).join(' '), mean.toFixed(1), chk(40), chk(60), chk(80), chk(100), top];
  });
  return grid(['build', 'waves', 'mean', 'w40 front/lost', 'w60', 'w80', 'w100', 'top sources'], lines);
}

/** A probe, never data: `gunner:4,beam:2` multiplies those weapons' base damage for this process only. */
function applyScales(spec: string): void {
  for (const part of spec.split(',').filter(Boolean)) {
    const [w, k] = part.split(':');
    (WEAPONS[w as WeaponId].base as Record<string, number>).damage *= Number(k);
  }
}

/* ---------------------------------------------------------------- command line */

if (import.meta.main) {
  const mode = process.argv[2] ?? 'builds';
  const arg = (k: string, d: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
  const json = arg('json', '');
  if (mode === 'builds') console.log(allBuilds().join('\n'));
  else if (mode === 'board') {
    // --scale=<k>: a probe, never data: the weapon's base damage x k for this run only (how much power a board needs)
    const k = Number(arg('scale', '1'));
    if (k !== 1) (WEAPONS[arg('build', 'gunner').split('/')[0] as WeaponId].base as Record<string, number>).damage *= k;
    applyScales(arg('scales', ''));
    const r = runBoard(arg('build', 'gunner/spec/rapid'), Number(arg('seed', '1')), Number(arg('max', '200')));
    if (json) await Bun.write(json, JSON.stringify(r)); else console.log(JSON.stringify(r));
  } else if (mode === 'matrix') {
    const builds = pickBuilds(arg('builds', 'specs'));
    const seeds = arg('seeds', '1,2').split(',').map(Number);
    const jobs = Number(arg('jobs', '3'));
    const out = arg('out', '/tmp/rpg-balance');
    const max = arg('max', '200');
    const scale = arg('scale', '1');
    const todo: [string, number][] = [];
    for (const b of builds) for (const s of seeds) todo.push([b, s]);
    let i = 0;
    const worker = async () => {
      while (i < todo.length) {
        const [b, s] = todo[i++];
        const file = `${out}/board-${b.split('/').join('_')}${scale !== '1' ? `-x${scale}` : ''}-s${s}.json`;
        if (process.argv.includes('--skip') && await Bun.file(file).exists()) continue;
        const t0 = performance.now();
        const p = Bun.spawn(['bun', import.meta.path, 'board', `--build=${b}`, `--seed=${s}`, `--max=${max}`, `--scale=${scale}`, `--json=${file}`], { stdout: 'inherit', stderr: 'inherit' });
        await p.exited;
        console.log(`${b} s${s} done in ${Math.round((performance.now() - t0) / 1000)} s`);
      }
    };
    await Promise.all(Array.from({ length: jobs }, worker));
  } else if (mode === 'table') {
    const out = arg('out', '/tmp/rpg-balance');
    const filter = arg('builds', '');
    const rows: BoardResult[] = [];
    for (const f of new Bun.Glob('board-*.json').scanSync(out)) {
      const r: BoardResult = await Bun.file(`${out}/${f}`).json();
      const x = /-x([\d.]+)-s\d+\.json$/.exec(f);
      if (x) r.build += ` x${x[1]}`;
      rows.push(r);
    }
    const want = filter ? new Set(pickBuilds(filter)) : null;
    const order = allBuilds();
    const base = (k: string) => k.split(' ')[0];
    rows.sort((a, b) => order.indexOf(base(a.build)) - order.indexOf(base(b.build)) || a.build.localeCompare(b.build));
    console.log(boardTable(want ? rows.filter((r) => want.has(base(r.build))) : rows));
  } else if (mode === 'elrow') {
    // one job of the element report (run by `elements`): a carrier's rows, or a carrier + partner's
    const el = arg('element', 'poison') as ElementId;
    const carrier = arg('carrier', 'gunner/spec/gatling');
    const partner = arg('partner', '');
    const impl = arg('impl', '');
    if (impl) useElementImpl((await import(impl)).ELEMENT);
    const res = partner ? elementPairRows(el, carrier, partner) : elementRows(el, carrier);
    await Bun.write(json, JSON.stringify(res));
  } else if (mode === 'elements') {
    // the whole table of one element (or all eight) in one run, in parallel workers
    const els = (arg('element', 'poison') === 'all' ? [...ELEMENT_IDS] : arg('element', 'poison').split(',')) as ElementId[];
    const jobs = Number(arg('jobs', '4'));
    const out = arg('out', '/tmp/rpg-elements');
    const todo: { el: ElementId; key: string; carrier: string; partner: string; file: string }[] = [];
    for (const el of els) {
      for (const [w, c] of Object.entries(ELEMENT_CARRIERS)) todo.push({ el, key: w, carrier: c, partner: '', file: `${out}/${el}-${w.replace(/ /g, '_')}.json` });
      for (const [w, c] of Object.entries(ELEMENT_PARTNERS)) for (const [pw, p] of Object.entries(ELEMENT_PARTNERS)) {
        todo.push({ el, key: `${w} + ${pw}`, carrier: c, partner: p, file: `${out}/${el}-pair-${w.replace(/ /g, '_')}-${pw.replace(/ /g, '_')}.json` });
      }
    }
    let i = 0;
    const t0 = performance.now();
    const worker = async () => {
      while (i < todo.length) {
        const j = todo[i++];
        const args = ['bun', import.meta.path, 'elrow', `--element=${j.el}`, `--carrier=${j.carrier}`, `--json=${j.file}`];
        if (arg('impl', '')) args.push(`--impl=${arg('impl', '')}`);
        if (j.partner) args.push(`--partner=${j.partner}`);
        await Bun.spawn(args, { stdout: 'inherit', stderr: 'inherit' }).exited;
      }
    };
    await Promise.all(Array.from({ length: jobs }, worker));
    for (const el of els) {
      const rows: Record<string, Record<string, Record<string, number>>> = {};
      const pairs: Record<string, Record<string, Record<string, [number, number]>>> = {};
      for (const j of todo.filter((x) => x.el === el)) (j.partner ? pairs : rows)[j.key] = await Bun.file(j.file).json();
      console.log(`\n${elementTables(el, rows, pairs)}`);
    }
    console.log(`\n${todo.length} jobs in ${Math.round((performance.now() - t0) / 1000)} s`);
  } else if (mode === 'pair') {
    // a carrier with and without its element beside a partner (--partner=<build>): own, partner and pair gains
    const build = arg('build', 'gunner/spec/gatling/el:poison:root');
    const partner = arg('partner', 'cannon/spec/heavy');
    const plain = build.split('/').filter((x) => !x.startsWith('el:')).join('/');
    const level = Number(arg('level', '40'));
    for (const c of (arg('scenarios', ELEMENT_SCENARIOS.join(',')).split(',') as Crowd[])) {
      const a = measure(plain, level, c, partner), b = measure(build, level, c, partner);
      console.log(`${c.padEnd(8)} own ${pc(b.dealt / a.dealt - 1)}  partner ${pc(b.partner / a.partner - 1)}  pair ${pc((b.dealt + b.partner) / (a.dealt + a.partner) - 1)}`);
    }
  } else if (mode === 'profile') {
    const builds = pickBuilds(arg('builds', 'all'));
    const levels = arg('levels', '12,20,40').split(',').map(Number);
    const scen = arg('scenarios', 'crowd,armour,boss').split(',') as Crowd[];
    const res: Record<string, Record<string, number>> = {};
    for (const b of builds) {
      res[b] = {};
      for (const L of levels) for (const c of scen) {
        if (L < 20 && b.includes('/hyb/')) { /* a hybrid keystone needs level 20: the build is then partial */ }
        res[b][`${c}${L}`] = Math.round(profileOne(b, L, c).dealt / 1000);
      }
      console.log(b, JSON.stringify(res[b]));
    }
    if (json) await Bun.write(json, JSON.stringify(res));
  } else if (mode === 'archetypes') {
    // one tower per build against a stream of each archetype (its own data): damage dealt and the share of the
    // health offered (no tuning: an instrument for the enemy owners)
    const builds = pickBuilds(arg('builds', 'specs'));
    const level = Number(arg('level', '40'));
    const ids = arg('ids', ARCHETYPE_IDS.join(',')).split(',') as EnemyId[];
    for (const b of builds) {
      const row = ids.map((id) => { const r = profileOne(b, level, `arch:${id}` as Crowd); return `${id} ${r.offered > 0 ? Math.round((100 * r.dealt) / r.offered) : 0}%`; });
      console.log(`${b} L${level}: ${row.join(', ')}`);
    }
  } else if (mode === 'ablate') {
    const builds = pickBuilds(arg('builds', 'specs'));
    const level = Number(arg('level', '40'));
    const all: Record<string, ReturnType<typeof ablate>> = {};
    for (const b of builds) {
      all[b] = ablate(b, level);
      const dead = all[b].filter((x) => Math.max(x.loss.crowd, x.loss.armour, x.loss.boss) < 1);
      console.log(`${b}: ${all[b].map((x) => `${x.node.split('/')[1]} ${x.loss.crowd}/${x.loss.armour}/${x.loss.boss}`).join('; ')}`);
      console.log(`  under 1%: ${dead.map((x) => x.node).join(', ') || 'none'}`);
    }
    if (json) await Bun.write(json, JSON.stringify(all));
  } else if (mode === 'policy') {
    // a named policy (rpg-bots POLICIES) on several seeds: wave, game minutes, first gate loss, the cliff (waves
    // from the first lost gate strength to the end), towers, top level at waves 10/20/30
    const pol = arg('policy', 'human');
    const seeds = arg('seeds', '1,2,3,4,5').split(',').map(Number);
    const wpn = arg('weapon', 'mix');
    const weapons: WeaponId[] = wpn === 'mix' ? ['gunner', 'cannon', 'railgun', 'missile', 'arc', 'beam'] : wpn.split(',') as WeaponId[];
    const build = arg('build', '');
    const out: unknown[] = [];
    for (const seed of seeds) {
      const policy: BotPolicy = { ...POLICIES[pol], weapons, elements: elementsArg(arg('elements', 'on')), ...(build ? { wish: wishFor(build) } : {}) };
      const r = runBot(policy, seed, { maxWave: Number(arg('max', '200')) });
      const top = (w: number) => { const x = r.samples.find((q) => q.wave === w); return x ? Math.max(...Object.values(x.levels)) : 0; };
      // the cliff: from the last wave the gate stood at 100 (or the first loss) to the end
      let lastFull = 0;
      for (const q of r.samples) if (q.gate >= 99.95) lastFull = q.wave;
      const row = { policy: pol, seed, wave: r.wave, minutes: Math.round(r.seconds / 6) / 10, firstLeak: r.firstLeak, cliff: r.wave - r.firstLeak,
        lastFull, slope: r.wave - lastFull, towers: r.towers, levels: r.levels.join('/'), top10: top(10), top20: top(20), top30: top(30),
        // power felt: the best tower's direct DPS at wave 30 against the whole board's at wave 10; one trained level
        dps10: r.samples.find((q) => q.wave === 10)?.dpsSum ?? 0, top30dps: r.samples.find((q) => q.wave === 30)?.dpsMax ?? 0,
        train: [10, 20, 30, 40].map((w) => r.samples.find((q) => q.wave === w)?.trainLevel ?? 0).join('/'),
        shares: mixedShares(r),
        below75: (() => { const q = r.samples.find((x) => x.gate < 75); return q ? r.wave - q.wave : 0; })(),
        gate: r.samples.filter((q) => q.wave % 2 === 0).map((q) => `${q.wave}:${Math.round(q.gate)}`).join(' ') };
      out.push(row);
      console.log(JSON.stringify(row));
    }
    if (json) await Bun.write(json, JSON.stringify(out));
  } else if (mode === 'mixed') {
    applyScales(arg('scales', ''));
    const pol = arg('policy', 'specialist');
    const seeds = arg('seeds', '1,2').split(',').map(Number);
    const mix: WeaponId[] = ['gunner', 'cannon', 'railgun', 'missile', 'arc', 'beam'];
    const rows: { seed: number; wave: number; shares: Record<string, number>; top: Record<string, string> }[] = [];
    for (const s of seeds) {
      const r = runBot({ ...POLICIES[pol], weapons: mix }, s, { maxWave: Number(arg('max', '200')) });
      const top: Record<string, string> = {};
      for (const [w, src] of Object.entries(r.byWeaponSource)) {
        const tot = Object.values(src).reduce((a, b) => a + b, 0) || 1;
        top[w] = Object.entries(src).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${Math.round((100 * v) / tot)}%`).join(', ');
      }
      rows.push({ seed: s, wave: r.wave, shares: mixedShares(r), top });
      console.log(JSON.stringify(rows[rows.length - 1]));
    }
    if (json) await Bun.write(json, JSON.stringify(rows));
  }
}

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
// Build keys: `<weapon>/spec/<path>` (the path's keystone at level 12: 7 points of the path in row order, then
// the keystone, then the rest of the path, then the other paths row by row) and
// `<weapon>/hyb/<secondary>/<hybrid keystone slug>[/<path>]` (7 points of the path of the pairing's 3-point
// hybrid node and its keystone at 12, the gateway, 2 points of the secondary tree, that hybrid node, the hybrid
// keystone at 24, then the rest of its path, the pairing's nodes on that path, the secondary tree, the secondary
// keystone, the pairing's other nodes, the other paths).
// Keystones are skipped until the level and the points allow them; then the tower resets (free) and rebuilds.
import { PATHS, WEAPON_IDS, type NodeDef, type WeaponId } from '../src/rpg/contract';
import { PAIRS, WEAPONS } from '../src/rpg/data';
import { createTestFight, FIGHT_RULES, type FightTest, type TowerView } from '../src/rpg/sim';
import { POLICIES, registry, runBot, spendWish, type BotPolicy, type BotResult } from './rpg-bots';

type Wish = NonNullable<BotPolicy['wish']>;
const byRow = (a: NodeDef, b: NodeDef) => a.row - b.row || a.col - b.col;

/* ---------------------------------------------------------------- builds */

/** Ranks of `nodes` (in order, rank by rank) until `points` are spent: items `<id>@<rank>`. */
function ranksTo(nodes: NodeDef[], points: number): { items: string[]; spent: number } {
  const items: string[] = [];
  let spent = 0;
  for (const n of nodes) {
    let r = 0;
    while (r < n.cost.length && spent < points) { spent += n.cost[r]; r++; }
    if (r > 0) items.push(`${n.id}@${r}`);
    if (spent >= points) break;
  }
  return { items, spent };
}

/** Where row order is not what a sensible player buys first: the path's nodes in this order (slugs; the rest of the
 *  path follows in row order). Requirements still hold (a node is bought once what it needs is owned). */
const ORDER: Record<string, string[]> = {
  'beam/pulse': ['capacitor', 'focusing-optics@1', 'hard-light@1', 'charge-coils', 'overcharge', 'hard-light', 'focusing-optics', 'shock-pulse'],
  'beam/focus': ['lens-power', 'deep-focus', 'fast-focus', 'hot-spot', 'exposed', 'lock-on'],
  'cannon/siege': ['armour-crack', 'long-barrel@1', 'plunging-fire', 'giant-killer', 'breaching-round', 'long-barrel', 'spotter'],
  'gunner/precision': ['extended-barrel@1', 'optics', 'weak-point@1', 'expanding-rounds', 'weak-point', 'kill-order', 'extended-barrel'],
};
/** Ordinary nodes of other paths a sensible player of this path buys before its keystone (strict, `<id>@<rank>`). */
const PRE: Record<string, string[]> = {
  'beam/pulse': ['p:beam/spill@2'],
  // hybrids (key + '/hyb'): the Beam's crowd tool is Spill; it comes before the gateway
  'beam/focus/hyb': ['p:beam/spill@2'],
  'beam/sweep/hyb': ['p:beam/spill@2'],
  'beam/pulse/hyb': ['p:beam/spill@2'],
};
/** Ordinary nodes of other paths a sensible player of this path buys right after its keystone (full ids). */
const EXTRA: Record<string, string[]> = {
  'beam/focus': ['p:beam/spill', 'p:beam/broad-lens'],
  'gunner/heavy': ['p:gunner/fire-rate@2', 'p:gunner/twin-feed', 'p:gunner/ricochet'],
  // hybrids only (key + '/hyb'): fewer points in the path, so the crowd tool comes first
  'gunner/precision/hyb': ['p:gunner/fire-rate@2', 'p:gunner/twin-feed', 'p:gunner/ricochet'],
  'railgun/multi': ['p:railgun/coil-cycling', 'p:railgun/long-rails', 'p:railgun/lead-solution', 'p:railgun/overpenetration'],
  'beam/pulse': ['p:beam/overcharge', 'p:beam/spill', 'p:beam/broad-lens'],
};

/** Nodes a sensible player of this path never buys (they cost it damage), as slugs of the path. */
const SKIP: Record<string, string[]> = {};

function ordered(weapon: WeaponId, path: string, nodes: NodeDef[]): NodeDef[] {
  const o = ORDER[`${weapon}/${path}`];
  if (!o) return nodes;
  const out: NodeDef[] = [];
  for (const slug of o) {
    const [id, rk] = slug.split('@');
    const n = nodes.find((x) => x.id.endsWith(`/${id}`));
    if (n) out.push(rk ? { ...n, cost: n.cost.slice(0, Number(rk)), id: n.id } : n);
  }
  for (const n of nodes) if (!out.some((x) => x.id === n.id)) out.push(n);
  return out.filter((n) => !(SKIP[`${weapon}/${path}`] ?? []).some((slug) => n.id.endsWith(`/${slug}`)));
}
/** Ids for a greedy list: each once, where it last appears (a node listed early at a capped rank comes later in full). */
function lastOnce(nodes: NodeDef[]): string[] {
  const ids = nodes.map((n) => n.id);
  return ids.filter((id, i) => ids.lastIndexOf(id) === i);
}

const pathOfReq = (n: NodeDef): string | undefined => n.requires?.map((r) => ('path' in r ? r.path : undefined)).find(Boolean);

export function wishFor(key: string): Wish {
  const [weapon, kind, a, b, c] = key.split('/') as [WeaponId, string, string, string?, string?];
  const W = WEAPONS[weapon];
  if (!W) throw new Error(`no weapon in ${key}`);
  const prim = W.primary.filter((n) => n.row > 0 && n.kind !== 'keystone');
  const onPath = (p: string) => ordered(weapon, p, prim.filter((n) => n.path === p).sort(byRow));
  const others = (p: string) => prim.filter((n) => n.path !== p).sort(byRow).map((n) => n.id);
  const ksOf = (p: string) => `p:${weapon}/${PATHS[weapon].find((x) => x.id === p)!.keystone}`;
  if (kind === 'spec') {
    const p = a;
    if (!PATHS[weapon].some((x) => x.id === p)) throw new Error(`no path ${p} in ${weapon}`);
    const pre = ranksTo(onPath(p), 7);
    return { secondary: null, strict: [...pre.items, ...(PRE[`${weapon}/${p}`] ?? []), ksOf(p)], greedy: [...(EXTRA[`${weapon}/${p}`] ?? []), ...lastOnce(onPath(p)), ...others(p)] };
  }
  if (kind === 'hyb') {
    const sec = a as WeaponId;
    const pair = PAIRS[`${weapon}+${sec}`];
    if (!pair) throw new Error(`no pairing ${weapon}+${sec}`);
    const hk = pair.nodes.find((n) => n.kind === 'hybridKeystone' && n.id.endsWith(`/${b}`));
    if (!hk) throw new Error(`no hybrid keystone ${b} in ${pair.id}: ${pair.nodes.filter((n) => n.kind === 'hybridKeystone').map((n) => n.id).join(', ')}`);
    const hybrids = pair.nodes.filter((n) => n.kind === 'hybrid').sort(byRow);
    // the 3-point hybrid node opens the keystone; its path is the build's path unless one is given
    const three = c ? hybrids.find((n) => n.cost[0] >= 3 && pathOfReq(n) === c) ?? hybrids.find((n) => pathOfReq(n) === c)
      : hybrids.find((n) => n.cost[0] >= 3);
    const p = c ?? (three && pathOfReq(three)) ?? PATHS[weapon][0].id;
    // 7 points of the path and its keystone at 12 (12 points in p:<w>, the hybrid keystone needs 8), the gateway,
    // 2 points of the secondary tree, 3 of the pairing tree, the hybrid keystone (at 24 by points)
    const pre = ranksTo(onPath(p), 7);
    const secNodes = WEAPONS[sec].secondary.nodes.filter((n) => n.kind !== 'gateway' && n.kind !== 'keystone').sort(byRow);
    const secKs = WEAPONS[sec].secondary.nodes.filter((n) => n.kind === 'keystone');
    const sec2 = ranksTo(secNodes, 2);
    const strict = [...pre.items, ksOf(p), ...(PRE[`${weapon}/${p}/hyb`] ?? []), `secondary:${sec}`, ...sec2.items];
    // x-tree points to 3: the 3-point node if it is on our path, else 2-point ranks of nodes on our path
    const onP = hybrids.filter((n) => pathOfReq(n) === p || !pathOfReq(n));
    const x3 = onP.find((n) => n.cost[0] >= 3);
    if (x3) strict.push(`${x3.id}@1`); else strict.push(...ranksTo(onP, 3).items);
    strict.push(hk.id);
    return {
      secondary: sec, strict,
      greedy: [...(EXTRA[`${weapon}/${p}/hyb`] ?? EXTRA[`${weapon}/${p}`] ?? []), ...lastOnce(onPath(p)), ...onP.map((n) => n.id), ...secNodes.map((n) => n.id),
        ...(secKs[0] ? [secKs[0].id] : []), ...hybrids.map((n) => n.id), ...others(p)],
    };
  }
  throw new Error(`bad build key ${key}`);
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

export type Crowd = 'crowd' | 'armour' | 'boss';
/** Damage one tower deals in 30 s against enemies of the wave a tower of this level meets on the pace (ref = the
 *  reference tower's direct DPS at that wave, rules.ts): `crowd` a pack of 8 mites a second (5 ref each, no
 *  armour), `armour` a brute every 0.7 s (30 ref each, armour 0.35 of the wave's reference hit), `boss` one boss
 *  standing in range (endless health, armour 0.3 of the reference hit). */
export function profileOne(build: string, level: number, crowd: Crowd, extra?: (f: FightTest, t: TowerView) => void): { dealt: number; offered: number; by: Record<string, number> } {
  const weapon = build.split('/')[0] as WeaponId;
  const f = createTestFight({ seed: 3, mechanics: registry() });
  f.addGold(1e9);
  const p = f.place(weapon, TILE[0], TILE[1]);
  if (!p.ok) throw new Error(p.reason);
  const t = p.tower;
  f.setLevel(t.id, level);
  spendWish(t, wishFor(build), (id) => f.buy(t.id, id).ok, (w) => f.pickSecondary(t.id, w).ok, () => f.respec(t.id).ok);
  extra?.(f, t);
  const wave = WAVE_AT[level] ?? Math.round(level * 1.75);
  const ref = FIGHT_RULES.refTowerDps(wave);
  let offered = 0;
  const T = 30 * 60;
  for (let k = 0; k < T; k++) {
    if (crowd === 'crowd' && k % 60 === 0 && k < T - 240) {
      for (let i = 0; i < 8; i++) offered += f.spawn('mite', { d: 0.1 + i * 0.12, off: ((i % 4) - 1.5) * 0.12, wave, hp: 5 * ref, armor: 0 }).maxHp;
    } else if (crowd === 'armour' && k % 42 === 0 && k < T - 300) {
      offered += f.spawn('brute', { d: 0.1, wave, hp: 30 * ref, armor: 0.35 * FIGHT_RULES.refHit(wave) }).maxHp;
    } else if (crowd === 'boss' && k === 0) {
      f.spawn('boss', { d: 8.5, speed: 0, wave, hp: 1e13, armor: 0.3 * FIGHT_RULES.refHit(wave) });
    }
    f.step();
    (f as any).gate = 100;
    if (k % 30 === 0) f.drainEvents();
  }
  return { dealt: t.dealt, offered, by: { ...(t.dealtBy ?? {}) } };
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
  } else if (mode === 'profile') {
    const builds = pickBuilds(arg('builds', 'all'));
    const levels = arg('levels', '12,20,40').split(',').map(Number);
    const res: Record<string, Record<string, number>> = {};
    for (const b of builds) {
      res[b] = {};
      for (const L of levels) for (const c of ['crowd', 'armour', 'boss'] as Crowd[]) {
        if (L < 20 && b.includes('/hyb/')) { /* a hybrid keystone needs level 20: the build is then partial */ }
        res[b][`${c}${L}`] = Math.round(profileOne(b, L, c).dealt / 1000);
      }
      console.log(b, JSON.stringify(res[b]));
    }
    if (json) await Bun.write(json, JSON.stringify(res));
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
      const policy: BotPolicy = { ...POLICIES[pol], weapons, ...(build ? { wish: wishFor(build) } : {}) };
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

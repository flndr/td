// progress.threat (owner: PROGRESS): threat calibration (the owner's brief 12, 12.2, 12.3, 12.4). For each enemy
// kind (the 13 archetypes, a Grunt with each modifier, a Grunt of each tier) and each formation with fixed parts,
// what it really costs a defence, in units of the standard Grunt, against a portfolio of eight defences (12.2):
//
//   capacity   the largest number of bodies (a formation: units of its game threat) that a defence stops with no
//              enemy reaching the gate, when they spawn evenly over a fixed window on the game's lane (found by
//              doubling and halving, then bisection, on the game's fight);
//   measured   threat of one body = the Grunt's capacity / the kind's capacity, on the same defence and seed.
//
// Three columns side by side, never merged and never applied: the game's own threat cost (target: what the wave
// generator spends, unitThreat), the brief's table (hypothesis: 12.1) and the measured figure, with its spread over
// the portfolio. Formations against the sum of their parts (12.3), offspring inside their parent's threat (12.4).
//
// Browser-safe. Runs through the injected JobRunner only.
import type { BenchRow, BenchTable, BenchValue, BenchmarkResult } from '../bench/types';
import type { BatchJob } from '../run/batch';
import type { RunResult } from '../run/types';
import type { BalanceScenario, EnemyGroupSpec, TowerSpec } from '../scenario/types';
import { summarise } from '../stats';
import { threatComparison } from '../targets';
import { MODIFIER_IDS, type ArchetypeId, type ModifierId, type TierId } from '../../contract';
import { ARCHETYPES, ARCHETYPE_IDS, FORMATIONS, OFFSPRING } from '../../data/waves';
import type { FormationId } from '../../sim/waves/spec';
import { unitThreat } from '../../sim/waves/generate';
import { campaignWave } from '../../sim/waves/index';
import { col, finish, r2, r6, ReproList, sampleCell, simulateCommand, type ScenarioMap } from './bench';
import type { JobRunner, ProgressCommon } from './types';

/** One defence of the portfolio (12.2): three towers at one level on the game's lane (best tiles, in order). */
export interface Defence { id: string; label: string; towers: string[] }

export const PORTFOLIO: readonly Defence[] = [
  { id: 'general', label: 'general purpose (Gatling, Heavy Artillery, Hypervelocity)', towers: ['gunner/spec/rapid', 'cannon/spec/heavy', 'railgun/spec/velocity'] },
  { id: 'rapid', label: 'high frequency (three Gatlings)', towers: ['gunner/spec/rapid', 'gunner/spec/rapid', 'gunner/spec/rapid'] },
  { id: 'area', label: 'area damage (two Cluster Cannons, a Swarm Launcher, on Crowd)', towers: ['cannon/spec/cluster/t:thickest', 'cannon/spec/cluster/t:thickest', 'missile/spec/swarm/t:thickest'] },
  { id: 'single', label: 'heavy single target (two Mass Drivers, a Focused Beam)', towers: ['railgun/spec/mass', 'railgun/spec/mass', 'beam/spec/focus'] },
  { id: 'armour', label: 'anti-armour (Corrosion Mass Driver, Autocannon, Corrosion Cruise Missile, on Armoured)', towers: ['railgun/spec/mass/el:corrosion:armour-dissolution/t:armoured', 'gunner/spec/heavy/t:armoured', 'missile/spec/cruise/el:corrosion:structural-failure/t:armoured'] },
  { id: 'shield', label: 'anti-shield (two Chain Lightning Arcs, a Focused Beam, on Shielded)', towers: ['arc/spec/chain/t:shielded', 'arc/spec/chain/t:shielded', 'beam/spec/focus/t:shielded'] },
  { id: 'control', label: 'crowd control (Frost Gatling, Gravity Chain Lightning, Cluster Cannon)', towers: ['gunner/spec/rapid/el:frost:deep-freeze/t:fast', 'arc/spec/chain/el:gravity:attraction/t:thickest', 'cannon/spec/cluster'] },
  { id: 'elements', label: 'mixed elements (Fire Cluster Cannon, Poison Swarm Launcher, Electricity Chain Lightning)', towers: ['cannon/spec/cluster/el:fire:combustion', 'missile/spec/swarm/el:poison:infection', 'arc/spec/chain/el:electricity:chain-reaction'] },
];

export type KindGroup = 'archetype' | 'modifier' | 'tier' | 'formation';
/** One thing whose threat is measured. A single kind is counted in bodies; a formation in units of game threat. */
export interface ThreatKind {
  id: string;
  label: string;
  group: KindGroup;
  /** The parts: one for a single kind; a formation's archetypes with their threat shares. */
  parts: { enemy: ArchetypeId; tier?: TierId; modifiers?: ModifierId[]; share: number; unit: number }[];
  /** The game's own figure (target): unitThreat for a single kind, the formation's synergy factor for a formation. */
  game: number;
  /** The brief's figure (hypothesis), or null where the brief gives none. */
  brief: number | null;
}

/** Formations of the game whose parts are all named archetypes (no wildcard) and more than one. */
export const FIXED_FORMATIONS: readonly FormationId[] = (Object.keys(FORMATIONS) as FormationId[])
  .filter((f) => FORMATIONS[f].parts.length > 1 && FORMATIONS[f].parts.every((p) => p.archetype !== '*'));

export function threatKinds(groups: readonly KindGroup[] = ['archetype', 'modifier', 'tier', 'formation']): ThreatKind[] {
  const brief = new Map(threatComparison().map((r) => [r.enemy, r.brief.threat]));
  const out: ThreatKind[] = [];
  if (groups.includes('archetype')) for (const a of ARCHETYPE_IDS) out.push({ id: a, label: ARCHETYPES[a].name, group: 'archetype', parts: [{ enemy: a, share: 1, unit: unitThreat(a, [], 'normal') }], game: unitThreat(a, [], 'normal'), brief: brief.get(a) ?? null });
  if (groups.includes('modifier')) for (const m of MODIFIER_IDS) out.push({ id: `grunt+${m}`, label: `Grunt, ${m}`, group: 'modifier', parts: [{ enemy: 'grunt', modifiers: [m], share: 1, unit: unitThreat('grunt', [m], 'normal') }], game: unitThreat('grunt', [m], 'normal'), brief: null });
  if (groups.includes('tier')) for (const t of ['enhanced', 'elite', 'champion'] as TierId[]) out.push({ id: `grunt.${t}`, label: `Grunt, ${t} (no modifier)`, group: 'tier', parts: [{ enemy: 'grunt', tier: t, share: 1, unit: unitThreat('grunt', [], t) }], game: unitThreat('grunt', [], t), brief: null });
  if (groups.includes('formation')) for (const f of FIXED_FORMATIONS) {
    const F = FORMATIONS[f];
    out.push({ id: `formation.${f}`, label: F.name, group: 'formation', parts: F.parts.map((p) => ({ enemy: p.archetype as ArchetypeId, share: p.share, unit: unitThreat(p.archetype as ArchetypeId, [], 'normal') })), game: F.synergy, brief: null });
  }
  return out;
}

export interface ThreatSetting {
  /** The wave whose health, armour and speed the enemies take, and the towers' level. */
  wave: number;
  level: number;
  /** Seconds over which the bodies spawn, evenly. */
  window: number;
  /** The first size tried, the largest size (bodies; a formation: threat units), and the bisection's relative
   *  tolerance (stop when the bracket is within this share of the lower end, or one). */
  start: number;
  cap: number;
  tolerance: number;
}
export const THREAT_QUICK: ThreatSetting = { wave: 100, level: 14, window: 20, start: 32, cap: 400, tolerance: 0.15 };
export const THREAT_FULL: ThreatSetting = { wave: 100, level: 14, window: 20, start: 32, cap: 400, tolerance: 0.05 };

export interface ThreatOptions extends ProgressCommon {
  kinds: ThreatKind[];
  defences: Defence[];
  setting: ThreatSetting;
  /** Also check offspring and gold on the spawners' first campaign waves (12.4). Default true. */
  offspring?: boolean;
}

/** The enemy groups of a kind at a size. */
export function kindGroups(k: ThreatKind, size: number, s: ThreatSetting): EnemyGroupSpec[] {
  if (k.group !== 'formation') {
    const p = k.parts[0];
    return [{ enemy: p.enemy, count: size, every: s.window / size, ...(p.tier ? { tier: p.tier } : {}), ...(p.modifiers ? { modifiers: p.modifiers } : {}) }];
  }
  return k.parts.map((p, i) => {
    const count = Math.max(1, Math.round((size * p.share) / p.unit));
    return { enemy: p.enemy, count, every: s.window / count, at: (i * s.window) / (count * k.parts.length) };
  });
}

export const threatScenarioId = (k: ThreatKind, d: Defence, size: number) => `pt-${k.id.replace(/[^a-z0-9]+/g, '-')}-${d.id}-n${size}`;

export function threatScenario(k: ThreatKind, d: Defence, size: number, s: ThreatSetting): BalanceScenario {
  const towers: TowerSpec[] = d.towers.map((b) => ({ build: b, level: s.level }));
  return {
    id: threatScenarioId(k, d, size),
    description: `Threat calibration: ${size} ${k.group === 'formation' ? `threat units of a ${k.label} formation` : `x ${k.label}`} of wave ${s.wave}, spawned evenly over ${s.window} s, against the ${d.label} defence at level ${s.level}.`,
    mode: 'formation',
    tags: ['progress', 'progress-threat'],
    wave: s.wave,
    towers,
    enemies: kindGroups(k, size, s),
    stop: { defeat: false, time: 900 },
  };
}

/** Held: no enemy reached the gate. */
export const held = (r: RunResult) => r.outcome.enemies.escaped === 0 && r.outcome.gate.lost === 0;

interface Search { kind: ThreatKind; defence: Defence; seed: number; lo: number; hi: number | null; next: number | null; runs: { size: number; result: RunResult }[] }

function nextSize(c: Search, s: ThreatSetting): number | null {
  if (c.hi === null) return c.lo >= s.cap ? null : Math.min(s.cap, Math.max(1, c.lo * 2));
  if (c.lo === 0) return c.hi <= 1 ? null : Math.max(1, Math.floor(c.hi / 2));
  if (c.hi - c.lo <= Math.max(1, Math.floor(c.lo * s.tolerance))) return null;
  return Math.floor((c.lo + c.hi) / 2);
}

/** The capacity search for every kind, defence and seed at once, round by round (each round one batch). */
export async function capacities(kinds: ThreatKind[], defences: readonly Defence[], seeds: readonly number[], s: ThreatSetting, o: { config: ProgressCommon['config'] }, run: JobRunner): Promise<Search[]> {
  const cells: Search[] = [];
  for (const kind of kinds) for (const defence of defences) for (const seed of seeds) cells.push({ kind, defence, seed, lo: 0, hi: null, next: s.start, runs: [] });
  for (let round = 0; round < 40; round++) {
    const open = cells.filter((c) => c.next !== null);
    if (!open.length) break;
    const jobs: BatchJob[] = open.map((c) => ({ scenario: threatScenario(c.kind, c.defence, c.next!, s), seed: c.seed, config: o.config }));
    const res = await run(jobs);
    open.forEach((c, i) => {
      const size = c.next!;
      c.runs.push({ size, result: res[i] });
      if (held(res[i])) c.lo = Math.max(c.lo, size); else c.hi = c.hi === null ? size : Math.min(c.hi, size);
      if (c.hi !== null && c.lo >= c.hi) c.lo = c.hi - 1; // a non-monotone answer: keep the bracket sane
      c.next = nextSize(c, s);
    });
  }
  return cells;
}

/** The spawners' first campaign waves (12.4): a Splitter's, a Carrier's, a Broodmother's and Volatile's debut. */
export const SPAWN_DEBUTS: readonly { wave: number; what: string }[] = [
  { wave: 22, what: 'Splitter' }, { wave: 28, what: 'Carrier' }, { wave: 39, what: 'Broodmother' }, { wave: 66, what: 'Volatile' },
];
const debutScenario = (wave: number, what: string, _s: ThreatSetting): BalanceScenario => ({
  id: `pt-debut-w${wave}`, description: `Offspring check: campaign wave ${wave} (the ${what}'s first) against the general defence at level 40.`,
  mode: 'wave', tags: ['progress', 'progress-threat'], towers: PORTFOLIO[0].towers.map((b) => ({ build: b, level: 40 })), waves: { from: wave, to: wave }, stop: { defeat: false },
});

export async function progressThreat(o: ThreatOptions, run: JobRunner): Promise<BenchmarkResult> {
  const s = o.setting;
  const grunt = o.kinds.find((k) => k.id === 'grunt') ?? threatKinds(['archetype'])[0];
  const kinds = o.kinds.some((k) => k.id === 'grunt') ? o.kinds : [grunt, ...o.kinds];
  // formations need their parts measured on the same defences
  const partIds = new Set(kinds.filter((k) => k.group === 'formation').flatMap((k) => k.parts.map((p) => p.enemy)));
  const all = [...kinds, ...threatKinds(['archetype']).filter((k) => partIds.has(k.id as ArchetypeId) && !kinds.some((x) => x.id === k.id))];
  const cells = await capacities(all, o.defences, o.seeds, s, o, run);
  const debuts = o.offspring === false ? [] : await run(SPAWN_DEBUTS.flatMap((d) => o.seeds.map((seed) => ({ scenario: debutScenario(d.wave, d.what, s), seed, config: o.config }))));
  return assembleThreat(o, all, cells, debuts);
}

function assembleThreat(o: ThreatOptions, kinds: ThreatKind[], cells: Search[], debuts: RunResult[]): BenchmarkResult {
  const s = o.setting;
  const scenarios: ScenarioMap = {};
  const benchFile = `balance/out/bench/progress.threat/${threatId(o)}.json`;
  const repro = new ReproList(o.configRef.id, (k, seed) => simulateCommand(benchFile, k, seed, o.configRef.id));
  const addRun = (r: RunResult, sc: BalanceScenario) => { scenarios[sc.id] = sc; return repro.add(sc.id, r); };
  const cell = (k: ThreatKind, d: Defence, seed: number) => cells.find((c) => c.kind === k && c.defence === d && c.seed === seed)!;
  const gruntK = kinds.find((k) => k.id === 'grunt')!;

  /** Measured threat of kind k on defence d and seed (Grunt capacity / kind capacity), with how sure. */
  const measured = (k: ThreatKind, d: Defence, seed: number): { value: number | null; bound: 'exact' | 'at-least' | 'at-most' | 'none'; repro: number[] } => {
    const c = cell(k, d, seed), g = cell(gruntK, d, seed);
    const edge = (z: Search, kk: ThreatKind) => z.runs.filter((x) => x.size === z.lo || x.size === z.hi).map((x) => addRun(x.result, threatScenario(kk, d, x.size, s)));
    const repro = [...edge(c, k), ...(k === gruntK ? [] : edge(g, gruntK))];
    if (g.lo === 0) return { value: null, bound: 'none', repro };
    if (c.lo === 0) return { value: g.lo, bound: 'at-least', repro };
    const v = g.lo / c.lo;
    const censoredKind = c.hi === null, censoredGrunt = g.hi === null;
    return { value: v, bound: censoredKind && !censoredGrunt ? 'at-most' : !censoredKind && censoredGrunt ? 'at-least' : censoredKind && censoredGrunt ? 'none' : 'exact', repro };
  };
  /** Per defence: the median over seeds. */
  const perDefence = (k: ThreatKind, d: Defence) => {
    const xs = o.seeds.map((seed) => measured(k, d, seed));
    const vals = xs.map((x) => x.value).filter((v): v is number => v !== null);
    const bounds = [...new Set(xs.map((x) => x.bound))];
    return { vals, med: vals.length ? summarise(vals).median! : null, bound: bounds.length === 1 ? bounds[0] : 'mixed', repro: xs.flatMap((x) => x.repro) };
  };
  const boundNote = (b: string) => (b === 'at-least' ? 'at least this much: the kind was not held even at its smallest size, or the Grunt at its largest' : b === 'at-most' ? `at most this much: the defence held ${s.cap}, the largest size tried` : b === 'none' ? 'no figure: neither capacity was bracketed' : b === 'mixed' ? 'some seeds give only a bound' : undefined);
  const defCell = (k: ThreatKind, d: Defence): BenchValue => {
    const p = perDefence(k, d);
    if (p.med === null) return { value: null, n: p.vals.length, note: boundNote(p.bound) ?? 'no runs' };
    return { ...sampleCell(p.vals, { stat: 'median', repro: p.repro.slice(0, 8) }), ...(boundNote(p.bound) ? { note: boundNote(p.bound) } : {}) };
  };
  /** Over the portfolio: the per-defence medians. */
  const across = (k: ThreatKind) => o.defences.map((d) => perDefence(k, d).med).filter((v): v is number => v !== null);

  // the three columns, singles
  const mainCols = [
    col('game', 'game', 'game', 'Grunts', "The game's own threat cost: what the wave generator spends on one (unitThreat; ARCHETYPES[..].threat, modifiers' and tiers' threat included)."),
    col('brief', 'brief', 'hypothesis', 'Grunts', "The owner's brief's table (12.1); modifiers and tiers have none there."),
    col('measured', 'measured', 'measured', 'Grunts', 'The median over the portfolio of what one costs a defence: the Grunt\'s capacity over its capacity on the same defence and seed (each defence: the median over seeds); low and high are the lowest and highest defence.'),
    col('low', 'lowest', 'measured', 'Grunts', 'The lowest of the defences\' figures.'),
    col('high', 'highest', 'measured', 'Grunts', 'The highest of the defences\' figures.'),
    col('spread', 'spread', 'derived', 'x', 'Highest over lowest: how much its cost depends on the defence.'),
    col('vsGame', 'measured / game', 'derived', 'x', 'Measured over the game\'s figure.'),
    col('vsBrief', 'measured / brief', 'derived', 'x', 'Measured over the brief\'s figure.'),
  ];
  const singleRow = (k: ThreatKind): BenchRow => {
    const xs = across(k);
    const sm = xs.length ? summarise(xs) : null;
    const reproAll = o.defences.flatMap((d) => perDefence(k, d).repro).slice(0, 16);
    const med = sm?.median ?? null;
    const bounded = o.defences.filter((d) => perDefence(k, d).bound !== 'exact').map((d) => d.id);
    return {
      key: k.id, label: k.label, group: k.group,
      cells: {
        game: r6(k.game), brief: k.brief === null ? { value: null, note: 'the brief gives no figure' } : k.brief,
        measured: med === null ? { value: null, note: 'no defence bracketed both capacities' } : { value: r6(med), n: xs.length, low: r6(sm!.min!), high: r6(sm!.max!), sd: sm!.sd === null ? null : r6(sm!.sd), repro: reproAll, ...(bounded.length ? { note: `a bound only on: ${bounded.join(', ')} (see the portfolio table)` } : {}) },
        low: sm ? r6(sm.min!) : null, high: sm ? r6(sm.max!) : null,
        spread: sm && sm.min! > 0 ? r6(sm.max! / sm.min!) : null,
        vsGame: med !== null && k.game > 0 ? r6(med / k.game) : null,
        vsBrief: med !== null && k.brief ? r6(med / k.brief) : null,
      },
    };
  };
  const tables: BenchTable[] = [];
  const singles = kinds.filter((k) => k.group !== 'formation');
  for (const [group, title] of [['archetype', 'Threat of the 13 archetypes: the game, the brief and the measurement'], ['modifier', 'Threat of a Grunt with each modifier'], ['tier', 'Threat of a Grunt of each tier']] as const) {
    const ks = singles.filter((k) => k.group === group);
    if (!ks.length) continue;
    tables.push({ id: group === 'archetype' ? 'threat' : `threat-${group}`, title, rowLabel: group === 'archetype' ? 'enemy' : group, view: 'table', columns: mainCols, rows: ks.map(singleRow),
      description: `What one costs a defence in Grunts: on each defence of the portfolio the largest count held with nothing reaching the gate, spawned evenly over ${s.window} s at wave ${s.wave}'s scale against three towers at level ${s.level}, set against the Grunt's own on the same defence and seed. The game's figure is a target (what the generator spends), the brief's a hypothesis; nothing here is applied to the game.` });
  }
  // per defence
  const defCols = o.defences.map((d) => col(d.id, d.id, 'measured', 'Grunts', `Against the ${d.label} defence (median over seeds).`));
  tables.push({ id: 'portfolio', title: 'Measured threat on each defence of the portfolio (12.2)', rowLabel: 'enemy', view: 'heatmap', columns: [col('game', 'game', 'game', 'Grunts'), ...defCols],
    rows: singles.map((k) => ({ key: k.id, label: k.label, group: k.group, cells: { game: r6(k.game), ...Object.fromEntries(o.defences.map((d) => [d.id, defCell(k, d)])) } })),
    description: 'The same measurement, one column per defence. An enemy whose cost changes much from one defence to another is shown by a wide row.' });
  // capacities
  tables.push({ id: 'capacity', title: 'Capacities behind the figures', rowLabel: 'enemy', view: 'table', columns: o.defences.map((d) => col(d.id, d.id, 'measured', 'bodies', `Largest size the ${d.label} defence held (median over seeds; a formation in threat units).`)),
    rows: kinds.map((k) => ({ key: k.id, label: k.label, group: k.group, cells: Object.fromEntries(o.defences.map((d) => {
      const xs = o.seeds.map((seed) => cell(k, d, seed));
      return [d.id, { ...sampleCell(xs.map((c) => c.lo), { stat: 'median' }), ...(xs.some((c) => c.hi === null) ? { note: `held at the largest size tried (${s.cap})` } : xs.some((c) => c.lo === 0) ? { note: 'not held even at size 1' } : {}) }];
    })) })),
    description: `The largest number of bodies (formations: units of game threat) each defence stopped with nothing reaching the gate, found by doubling from ${s.start} and bisection to within ${Math.round(s.tolerance * 100)}%, capped at ${s.cap}.` });

  // formations (12.3)
  const forms = kinds.filter((k) => k.group === 'formation');
  if (forms.length) {
    const fCols = [
      col('parts', 'parts', 'game', '', "The formation's archetypes and threat shares in the game's data."),
      col('game', 'game synergy', 'game', 'x', "The game's budget premium for the formation (FORMATIONS[..].synergy): its bodies cost this much more threat."),
      col('sum', 'sum of parts', 'derived', 'Grunts', "Per unit of game threat: the parts' measured threat over their game threat, weighted by the shares (same defence and seed)."),
      col('measured', 'measured', 'measured', 'Grunts', 'Per unit of game threat: the Grunt\'s capacity over the formation\'s (median over the portfolio).'),
      col('factor', 'measured / parts', 'derived', 'x', 'How much more (above 1) or less the formation costs than its parts apart (median over the portfolio).'),
      col('low', 'lowest', 'derived', 'x', 'The lowest factor of a defence.'),
      col('high', 'highest', 'derived', 'x', 'The highest factor of a defence.'),
    ];
    const partOf = (id: string) => kinds.find((k) => k.id === id)!;
    const fRows: BenchRow[] = forms.map((k) => {
      const facs: number[] = [], meas: number[] = [], sums: number[] = [];
      for (const d of o.defences) {
        const m = perDefence(k, d).med;
        const parts = k.parts.map((p) => ({ p, m: perDefence(partOf(p.enemy), d).med }));
        if (m === null || parts.some((x) => x.m === null)) continue;
        const sum = parts.reduce((a, x) => a + (x.p.share * x.m!) / x.p.unit, 0);
        meas.push(m); sums.push(sum); if (sum > 0) facs.push(m / sum);
      }
      const fs = facs.length ? summarise(facs) : null;
      return {
        key: k.id, label: k.label, group: 'formation',
        cells: {
          parts: k.parts.map((p) => `${p.enemy} ${Math.round(p.share * 100)}%`).join(', '), game: r6(k.game),
          sum: sampleCell(sums, { stat: 'median' }), measured: sampleCell(meas, { stat: 'median', repro: o.defences.flatMap((d) => perDefence(k, d).repro).slice(0, 8) }),
          factor: fs ? r6(fs.median!) : null, low: fs ? r6(fs.min!) : null, high: fs ? r6(fs.max!) : null,
        },
      };
    });
    tables.push({ id: 'formations', title: 'Formations against the sum of their parts (12.3)', rowLabel: 'formation', view: 'table', columns: fCols, rows: fRows,
      description: "Each formation with named parts, its archetypes spawned together in the game's threat shares (interleaved evenly over the window; the game's lead and escort orders are not reproduced), measured like a single kind per unit of game threat, against the same parts measured apart on the same defence. The game's synergy factor is shown beside it as the game's own statement." });
  }

  // offspring (12.4)
  const spawners = singles.filter((k) => k.parts[0].enemy === 'splitter' || k.parts[0].enemy === 'carrier' || k.parts[0].enemy === 'broodmother' || (k.parts[0].modifiers ?? []).includes('volatile'));
  if (spawners.length || debuts.length) {
    const oCols = [
      col('perParent', 'offspring most', 'game', 'bodies', "Offspring one parent may release in the game's data (worst case)."),
      col('released', 'released', 'measured', 'bodies', 'Offspring released per parent in the calibration runs held (mean over the runs).'),
      col('speed', 'offspring speed', 'game', 'x Grunt', "The offspring's speed in the game's data (a Grunt is 1)."),
      col('parentSpeed', 'parent speed', 'game', 'x Grunt', "The parent's speed in the game's data."),
      col('threatIn', 'threat in', 'measured', 'threat', 'Threat introduced in those runs (telemetry; offspring carry their parent\'s share).'),
      col('threatBought', 'threat bought', 'derived', 'threat', 'Parents x their unitThreat: what was spawned, before any offspring.'),
      col('imbalance', 'imbalance', 'measured', 'threat', 'Introduced minus eliminated, escaped and remaining (ENGINE; 0 when nothing is counted twice).'),
    ];
    const OFF: Record<string, keyof typeof OFFSPRING> = { splitter: 'splitling', carrier: 'drone', broodmother: 'hatchling' };
    const oRows: BenchRow[] = spawners.map((k) => {
      const p = k.parts[0];
      const isVol = (p.modifiers ?? []).includes('volatile');
      const kid = isVol ? 'spark' : OFF[p.enemy];
      const runs = cells.filter((c) => c.kind === k).flatMap((c) => c.runs.filter((x) => held(x.result)));
      const rel = runs.map((x) => { const e = x.result.telemetry?.enemies[p.enemy]; return e && e.spawned - e.offspring > 0 ? e.released / (e.spawned - e.offspring) : 0; });
      const tin = runs.reduce((a, x) => a + x.result.outcome.threat.introduced, 0);
      const bought = runs.reduce((a, x) => a + x.size * p.unit, 0);
      const imb = runs.reduce((a, x) => a + Math.abs(x.result.telemetry?.threat.imbalance ?? 0), 0);
      return {
        key: k.id, label: k.label,
        cells: {
          perParent: isVol ? 3 : ARCHETYPES[p.enemy].offspring?.max ?? 0, released: sampleCell(rel),
          speed: OFFSPRING[kid].speed, parentSpeed: ARCHETYPES[p.enemy].speed,
          threatIn: r6(tin), threatBought: r6(bought), imbalance: r6(imb),
        },
      };
    });
    if (oRows.length) tables.push({ id: 'offspring', title: 'Spawned enemies inside their parent\'s threat (12.4)', rowLabel: 'parent', view: 'table', columns: oCols, rows: oRows,
      description: 'From the calibration runs a defence held: offspring released per parent against the most the data allows, their speed beside the parent\'s, and the threat the telemetry counted against what the parents were bought for (offspring bring no threat of their own; summed over the runs).' });
    if (debuts.length) {
      const dCols = [
        col('specGold', 'wave gold', 'game', 'gold', "The wave's kill gold in the game's data (parents pay for their young)."),
        col('gold', 'gold earned', 'measured', 'gold', 'Gold the wave paid (mean over seeds).'),
        col('specThreat', 'wave threat', 'game', 'threat', 'The threat the wave spent in the game\'s data.'),
        col('threatIn', 'threat in', 'measured', 'threat', 'Threat introduced (telemetry, offspring inside their parents).'),
        col('offspring', 'offspring', 'measured', 'bodies', 'Offspring that came out (mean).'),
        col('cleared', 'all killed', 'measured', '', 'Runs in which every enemy was killed.'),
      ];
      const dRows: BenchRow[] = SPAWN_DEBUTS.map((d, i) => {
        const rs = debuts.slice(i * o.seeds.length, (i + 1) * o.seeds.length);
        const sc = debutScenario(d.wave, d.what, s);
        const spec = campaignWave(d.wave);
        return {
          key: `w${d.wave}`, label: `wave ${d.wave} (${d.what})`,
          cells: {
            specGold: r6(spec.gold), gold: sampleCell(rs.map((r) => r.outcome.gold.earned), { repro: rs.map((r) => addRun(r, sc)) }),
            specThreat: r6(spec.threat), threatIn: sampleCell(rs.map((r) => r.outcome.threat.introduced)), offspring: sampleCell(rs.map((r) => r.outcome.enemies.offspring)),
            cleared: `${rs.filter((r) => r.outcome.enemies.escaped === 0).length} of ${rs.length}`,
          },
        };
      });
      tables.push({ id: 'offspring-gold', title: 'Gold and threat of the spawners\' first waves (12.4)', rowLabel: 'wave', view: 'table', columns: dCols, rows: dRows,
        description: 'Each spawner\'s first campaign wave against the general defence at level 40: the gold it paid and the threat counted, beside the wave\'s own gold and threat in the game\'s data. Gold above the wave\'s own would be inflation through offspring.' });
    }
  }

  // summary
  const archRows = singles.filter((k) => k.group === 'archetype').map((k) => ({ k, xs: across(k) })).filter((x) => x.xs.length);
  const ratio = archRows.map((x) => ({ k: x.k, r: summarise(x.xs).median! / x.k.game, spread: Math.max(...x.xs) / Math.max(1e-9, Math.min(...x.xs)) }));
  const hi = ratio.slice().sort((a, b) => b.r - a.r)[0], lo = ratio.slice().sort((a, b) => a.r - b.r)[0], wide = ratio.slice().sort((a, b) => b.spread - a.spread)[0];
  const summary = [
    `Threat measured for ${singles.length} kind(s) and ${forms.length} formation(s) against ${o.defences.length} defence(s) on seed(s) ${o.seeds.join(', ')}: ${cells.reduce((a, c) => a + c.runs.length, 0)} calibration runs.`,
    hi && lo ? `Against the game's own figure, the measured cost is highest for the ${hi.k.label} (${r2(hi.r)} times) and lowest for the ${lo.k.label} (${r2(lo.r)} times).` : '',
    wide && o.defences.length > 1 ? `The cost depends most on the defence for the ${wide.k.label} (${r2(wide.spread)} times between its cheapest and dearest defence).` : '',
  ].filter(Boolean).join(' ');
  return finish({
    kind: 'progress.threat', id: threatId(o), title: 'Threat calibration against a portfolio of defences', summary, command: o.command, engine: o.engine, config: o.configRef, seeds: o.seeds,
    runs: cells.reduce((a, c) => a + c.runs.length, 0) + debuts.length, tables,
    notes: [
      `One measuring setting: enemies at wave ${s.wave}'s scale, three towers at level ${s.level}, bodies spawned evenly over ${s.window} s on the game's lane; a cost can differ at other densities, waves and levels.`,
      'Hand-made enemies carry no modifiers or tiers unless the row says so; the Grunt with a tier carries no modifier, though in the campaign a tier always comes with its modifiers.',
      'Measured figures are ratios of capacities found by bisection: their resolution is the bracket\'s (the tolerance), and a figure marked "at least" or "at most" is a bound.',
      'The game\'s threat costs are never changed by this benchmark; the three columns stand side by side.',
    ],
    scenarios, repro: repro.list,
  });
}

export const threatId = (o: Pick<ThreatOptions, 'quick' | 'configRef' | 'kinds' | 'defences' | 'seeds'>) =>
  `${o.quick ? 'quick' : 'full'}-${o.configRef.id}-k${o.kinds.length}-d${o.defences.map((d) => d.id).join('.')}-s${o.seeds.length}`;

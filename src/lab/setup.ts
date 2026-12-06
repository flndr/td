// Machine Lab setups: one versioned, compact description of everything that defines a run (lanes and towers, the
// enemy source, repeat, seed, modifiers, the build it was made on, optionally the results the player saw), its
// code ("AODLAB3." + URL-safe base64 of a small JSON array), and the readable text "Copy setup" puts on the
// clipboard. Shared by the page (src/lab/ui.tsx) and the lead's replay script (scripts/lab-replay.ts). No DOM.
//
// Code layout, version 3 (machines with items; JSON array, then base64url). Version 2 codes (machines without
// items, same layout) still load; version 1 codes (the family towers) are refused.
//   [3, commit, simHash, source, meta, lanes, results?]
//   source  = [mode 0 wave | 1 custom, wave, ageOverride (-1 = the wave's own; else 3 Industrial, 4 Modern, 5 Future),
//              kinds (string of STREAM_KINDS indices), count, spacing in 1/100 s, even 0|1, repeat 0|1, seed, lane shape?]
//              lane shape (optional): absent or 0 = straight, 1 = U-turn; an unknown shape is refused plainly
//   meta    = levels in META_ORDER (trailing zeros dropped)
//   lanes   = [[machine, ...], ...] (1 to 4 lanes); machine = [c, r, level, build code (AOM1, the tree preview's
//              code: which nodes, and from version 3 the item slots as "~id" or "~-" for an empty one), buy order (base-36 pairs: positions in the tree's node list; used when they name
//              exactly the nodes of the build code, else the tree's own order), modes ("<family index><f|s|l|t>",
//              e.g. "2s4t"), preset id?]
//   results = per lane [damage, dps, kills, leaked, leaked health, clear time in 1/100 s (-1 = not cleared), gold,
//              finished 0|1] (only in "Copy setup", not in links)
import { fmt, TOWER_ORDER } from '../config';
import { AGES, CLOCK_MASTERY } from '../data/ages';
import type { MetaId, MetaLevels, TargetMode, TowerId } from '../types';
import type { NodeId } from '../mastery/contract';
import { TREE, decode as decodeBuild, encode as encodeBuild, canonicalOrder, pointsSpent, pointsAt, overdriveAt, coreCount, numeral } from '../mastery/model';
import { PRESET_BUILDS } from '../mastery/data/rules';
import { ITEMS } from '../mastery/data/items';
import {
  LANES, SHAPE, SHAPES, STREAM_KINDS, MAX_LEVEL, DEFAULT_SLOT, shapeOf, defaultSource, defaultMachine, configLanes, fitMachine, streamKindName, treeAge,
  type LaneStats, type MachineConfig, type SourceConfig,
} from './sim';

export const CODE_PREFIX = 'AODLAB';
export const CODE_VERSION = 3;
/** Versions this lab reads (2: machines without items). */
const READS = [2, 3];
export const MAX_LANES = LANES;
const META_ORDER: readonly MetaId[] = ['dmg', 'crit', 'heirloom', 'gold', 'start', 'xp', 'lives'];

export interface BuildId { commit: string; sim: string }
/** What the player saw on one lane (rounded the way the code stores it). */
export interface LaneResult { dealt: number; dps: number; kills: number; leaked: number; leakedHp: number; clearAt: number; spent: number; finished: boolean }

export interface Setup {
  source: SourceConfig;
  lanes: MachineConfig[][];
  meta: MetaLevels;
  build?: BuildId;
  results?: LaneResult[];
}

export function defaultSetup(): Setup {
  return { source: defaultSource(), lanes: [[defaultMachine()], [defaultMachine()]], meta: {} };
}

/** What a first visit opens: two lanes in the last age with a question worth asking (a one-mastery specialist
 *  against a pair, both presets of the design), a wave two thirds into that age. Data-driven: other presets are
 *  taken when these two are gone. */
export function firstVisitSetup(): Setup {
  const top = Math.max(...PRESET_BUILDS.map((p) => p.worldAge), 0);
  const inTop = PRESET_BUILDS.filter((p) => p.worldAge === top);
  const installs = (p: (typeof PRESET_BUILDS)[number]) => p.nodes.filter((n) => /^spine:[a-z]+:0$/.test(n)).length;
  const a = inTop.find((p) => p.id === 'thousand-rounds') ?? inTop.find((p) => installs(p) === 1) ?? inTop[0];
  const b = inTop.find((p) => p.id === 'whiteout') ?? inTop.find((p) => installs(p) === 2 && p !== a) ?? inTop.find((p) => p !== a) ?? a;
  if (!a || !b) return defaultSetup();
  const wave = top * CLOCK_MASTERY.ageWaves + Math.round(CLOCK_MASTERY.ageWaves * 0.66);
  const m = (id: string): MachineConfig => ({ c: DEFAULT_SLOT[0], r: DEFAULT_SLOT[1], level: PRESET_BUILDS.find((p) => p.id === id)!.level, nodes: [...PRESET_BUILDS.find((p) => p.id === id)!.nodes], modes: {}, preset: id });
  return { source: { ...defaultSource(), wave }, lanes: [[m(a.id)], [m(b.id)]], meta: {} };
}

// ---------- encode ----------

function b64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s: string): string {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

const r3 = (v: number): number => (Math.abs(v) >= 1000 ? Math.round(v) : Math.round(v * 1000) / 1000);

export function resultOf(s: LaneStats): LaneResult {
  return {
    dealt: r3(s.dealt), dps: r3(s.dps), kills: s.kills, leaked: s.leaked, leakedHp: r3(s.leakedHp),
    clearAt: s.clearAt < 0 ? -1 : Math.round(s.clearAt * 100) / 100, spent: Math.round(s.spent), finished: s.done,
  };
}

const NODE_IX = new Map<string, number>(TREE.list.map((n, i) => [n.id, i]));
function orderCode(nodes: readonly NodeId[]): string {
  return nodes.map((id) => (NODE_IX.get(id) ?? 0).toString(36).padStart(2, '0')).join('');
}
function modesCode(modes: Partial<Record<TowerId, TargetMode>>): string {
  return Object.entries(modes).filter(([k, v]) => v && TOWER_ORDER.includes(k as TowerId)).map(([k, v]) => TOWER_ORDER.indexOf(k as TowerId) + (v as string)[0]).join('');
}
const MODE_OF: Record<string, TargetMode> = { f: 'first', s: 'strong', l: 'last', t: 'thickest' };

export function encodeSetup(s: Setup, withResults = false): string {
  const src = s.source;
  const meta = META_ORDER.map((id) => s.meta[id] ?? 0);
  while (meta.length && meta[meta.length - 1] === 0) meta.pop();
  const lanes = s.lanes.map((l) => l.map((m) => {
    const tup: unknown[] = [m.c, m.r, m.level, encodeBuild({ level: m.level, worldAge: 2, nodes: m.nodes, ...(m.items ? { items: m.items } : {}) }), orderCode(m.nodes), modesCode(m.modes)];
    if (m.preset) tup.push(m.preset);
    return tup;
  }));
  const arr: unknown[] = [
    CODE_VERSION, s.build?.commit ?? '', s.build?.sim ?? '',
    [src.mode === 'custom' ? 1 : 0, src.wave, src.ageOverride, src.kinds.map((k) => STREAM_KINDS.indexOf(k)).join(''),
      src.count, Math.round(src.spacing * 100), src.even ? 1 : 0, src.repeat ? 1 : 0, src.seed,
      ...(src.shape && src.shape !== 'straight' ? [SHAPES.indexOf(src.shape)] : [])],
    meta, lanes,
  ];
  if (withResults && s.results) {
    arr.push(s.results.map((r) => [r.dealt, r.dps, r.kills, r.leaked, r.leakedHp, r.clearAt < 0 ? -1 : Math.round(r.clearAt * 100), r.spent, r.finished ? 1 : 0]));
  }
  return CODE_PREFIX + CODE_VERSION + '.' + b64url(JSON.stringify(arr));
}

// ---------- decode ----------

export type DecodeResult = { ok: true; setup: Setup; notes: string[] } | { ok: false; error: string };

/** Finds a code anywhere in pasted text (the whole copied text, a link with the code in its hash or query, or the code). */
export function findCode(text: string): { version: number; body: string } | null {
  const m = /AODLAB(\d+)\.([A-Za-z0-9_-]+)/.exec(text);
  return m ? { version: Number(m[1]), body: m[2] } : null;
}

const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Reads a code (or text containing one). Never throws; says plainly what it could not understand. */
export function decodeSetup(text: string): DecodeResult {
  try {
    return decodeInner(text);
  } catch (err) {
    return { ok: false, error: 'The code is damaged (' + (err instanceof Error ? err.message : String(err)) + ').' };
  }
}

function decodeInner(text: string): DecodeResult {
  const found = findCode(text);
  if (!found) return { ok: false, error: `No lab code found. A code starts with ${CODE_PREFIX}${CODE_VERSION}. (copy it with "Copy setup" or "Copy link").` };
  if (found.version === 1) return { ok: false, error: 'This is a code of the old tower lab (from before the machines); the machine lab cannot load it.' };
  if (!READS.includes(found.version)) {
    return { ok: false, error: `This code is version ${found.version}; this lab reads versions ${READS.join(' and ')}. ${found.version > CODE_VERSION ? 'It was made by a newer lab: open the newer page.' : 'It is too old to load.'}` };
  }
  let arr: unknown;
  try { arr = JSON.parse(unb64url(found.body)); } catch { return { ok: false, error: 'The code is damaged (cut off or changed while copying?).' }; }
  if (!Array.isArray(arr) || arr[0] !== found.version || arr.length < 6) return { ok: false, error: 'The code is damaged (wrong layout).' };
  const notes: string[] = [];
  const [, commit, sim, srcA, metaA, lanesA, resA] = arr as unknown[];
  const build: BuildId | undefined = typeof commit === 'string' && typeof sim === 'string' && (commit || sim) ? { commit, sim } : undefined;

  // source
  if (!Array.isArray(srcA) || srcA.length < 9) return { ok: false, error: 'The enemy settings in the code are damaged.' };
  const [mode, wave, age, kinds, count, spacing, even, repeat, seed, shape] = srcA as unknown[];
  if (shape !== undefined && !isInt(shape, 0, SHAPES.length - 1)) return { ok: false, error: `This code uses lane shape ${String(shape)}, which this lab does not have yet: open a newer lab page.` };
  if (!isInt(mode, 0, 1)) return { ok: false, error: 'Unknown enemy source in the code.' };
  if (!isInt(wave, 1, 200)) return { ok: false, error: 'The wave number in the code is not 1 to 200.' };
  if (!isInt(age, -1, 5) || (age >= 0 && age < CLOCK_MASTERY.firstAge)) return { ok: false, error: 'The world age in the code is not understood.' };
  if (typeof kinds !== 'string' || !/^[0-9]*$/.test(kinds) || [...kinds].some((c) => Number(c) >= STREAM_KINDS.length)) return { ok: false, error: 'The enemy kinds in the code are not understood.' };
  if (!isInt(count, 1, 2000) || !isInt(spacing, 1, 10000) || !isInt(even, 0, 1) || !isInt(repeat, 0, 1) || !isInt(seed, 0, 1e9)) {
    return { ok: false, error: 'The custom stream settings in the code are not understood.' };
  }
  const source: SourceConfig = {
    mode: mode === 1 ? 'custom' : 'wave', wave, ageOverride: age,
    kinds: kinds.length ? [...kinds].map((c) => STREAM_KINDS[Number(c)]) : ['mite'],
    count, spacing: spacing / 100, even: even === 1, repeat: repeat === 1, seed,
  };
  if (shape) source.shape = SHAPES[shape as number];
  const rows = shapeOf(source).slotRows;

  // modifiers
  const meta: MetaLevels = {};
  if (!Array.isArray(metaA) || metaA.length > META_ORDER.length || !metaA.every((v) => isInt(v, 0, 100))) return { ok: false, error: 'The modifiers in the code are not understood.' };
  metaA.forEach((v, i) => { if (v) meta[META_ORDER[i]] = v as number; });

  // lanes
  if (!Array.isArray(lanesA) || lanesA.length < 1 || lanesA.length > MAX_LANES) return { ok: false, error: `The code must have 1 to ${MAX_LANES} lanes.` };
  const lanes: MachineConfig[][] = [];
  for (let li = 0; li < lanesA.length; li++) {
    const la = lanesA[li];
    if (!Array.isArray(la) || la.length > 20) return { ok: false, error: `Lane ${li + 1} in the code is damaged.` };
    const lane: MachineConfig[] = [];
    for (const ma of la) {
      if (!Array.isArray(ma) || ma.length < 6) return { ok: false, error: `A machine on lane ${li + 1} is damaged.` };
      const [c, r, level, bcode, ord, mcode, preset] = ma as unknown[];
      if (!isInt(c, 0, 9) || !isInt(r, 0, 13) || !rows.includes(r)) return { ok: false, error: `A machine on lane ${li + 1} stands on a tile the lab does not have.` };
      if (lane.some((o) => o.c === c && o.r === r)) return { ok: false, error: `Two machines on the same tile on lane ${li + 1}.` };
      if (!isInt(level, 1, MAX_LEVEL)) return { ok: false, error: `A machine on lane ${li + 1} has a level the lab does not understand.` };
      if (typeof bcode !== 'string' || typeof ord !== 'string' || !/^[0-9a-z]*$/.test(ord) || ord.length % 2 || typeof mcode !== 'string' || !/^([0-7][fslt])*$/.test(mcode)) {
        return { ok: false, error: `A machine on lane ${li + 1} has settings the lab does not understand.` };
      }
      const bd = bcode === '' ? null : decodeBuild(bcode);
      if (bd && !bd.ok) return { ok: false, error: `The build of a machine on lane ${li + 1} cannot be read: ${bd.error}` };
      // the nodes of the build code at the top world age (the run's world age trims them below)
      const set = bd && bd.ok ? decodeBuild(bcode.replace(/^(AOM1\.\d+\.)[a-z]+/i, '$1f')) : null;
      const ids: NodeId[] = set && set.ok ? [...set.build.nodes] : [];
      if (bd && bd.ok && bd.dropped.length) notes.push(`Lane ${li + 1}: ${bd.dropped.length} node(s) of a machine do not fit the current tree rules (for example a third mastery: a machine runs at most two) and were left out.`);
      // buy order: positions in the tree's list, used when they name exactly the build's nodes
      const byOrder: NodeId[] = [];
      for (let i = 0; i < ord.length; i += 2) { const n = TREE.list[parseInt(ord.slice(i, i + 2), 36)]; if (n) byOrder.push(n.id); }
      const sameSet = byOrder.length === ids.length && byOrder.every((id) => ids.includes(id));
      const nodes = sameSet ? byOrder : canonicalOrder(ids);
      if (!sameSet && ids.length) notes.push(`Lane ${li + 1}: the buy order of a machine could not be restored; it was rebuilt in the tree's own order.`);
      const modes: Partial<Record<TowerId, TargetMode>> = {};
      for (let i = 0; i < mcode.length; i += 2) modes[TOWER_ORDER[Number(mcode[i])]] = MODE_OF[mcode[i + 1]];
      const cfg: MachineConfig = { c, r, level, nodes, modes };
      if (bd && bd.ok && bd.build.items && bd.build.items.some((x) => x)) cfg.items = [...bd.build.items];
      if (typeof preset === 'string' && PRESET_BUILDS.some((p) => p.id === preset)) cfg.preset = preset;
      const tAge = treeAge(sourceAge(source));
      const f = fitMachine(cfg, tAge);
      if (f.dropped.length) notes.push(`Lane ${li + 1}: ${f.dropped.length} node(s) of a machine do not fit level ${f.cfg.level} in the ${AGES[CLOCK_MASTERY.firstAge + tAge].name} and were dropped.`);
      lane.push(f.cfg);
    }
    lanes.push(lane);
  }

  // results the player saw (optional)
  let results: LaneResult[] | undefined;
  if (Array.isArray(resA) && resA.length === lanes.length && resA.every((x) => Array.isArray(x) && x.length >= 8 && x.slice(0, 7).every(isNum))) {
    results = (resA as number[][]).map((x) => ({
      dealt: x[0], dps: x[1], kills: x[2], leaked: x[3], leakedHp: x[4], clearAt: x[5] < 0 ? -1 : x[5] / 100, spent: x[6], finished: x[7] === 1,
    }));
  } else if (resA !== undefined) notes.push('The results stored in the code were not understood and are ignored.');

  return { ok: true, setup: { source, lanes, meta, build, results }, notes };
}

/** Note when a setup was made on another build of the simulation (empty when the same or unknown). */
export function buildNote(made: BuildId | undefined, now: BuildId): string {
  if (!made || !made.sim) return '';
  if (made.sim === now.sim) return '';
  return `Made on build ${made.commit || '?'} (simulation ${made.sim}); this is ${now.commit} (simulation ${now.sim}). The rules or numbers have changed since, so results may differ.`;
}

// ---------- readable text ----------

const fmtS = (s: number): string => (s < 0 ? 'not cleared' : s.toFixed(1) + ' s');
const pg = (v: number): string => (v >= 100 ? fmt(v) : v.toFixed(2));

/** World age (absolute, 3..5) a source puts the lanes in: the override, else the wave's age on the mastery clock. */
export function sourceAge(src: SourceConfig): number {
  return src.ageOverride >= CLOCK_MASTERY.firstAge ? src.ageOverride : Math.min(5, CLOCK_MASTERY.firstAge + Math.floor((Math.max(1, src.wave) - 1) / CLOCK_MASTERY.ageWaves));
}

export function sourceLine(src: SourceConfig): string {
  const age = `, ${AGES[sourceAge(src)].name}${src.ageOverride >= 0 ? ' (set by hand)' : ''}`;
  const rep = (src.repeat ? ', repeating' : '') + (src.shape && src.shape !== 'straight' ? `, ${SHAPE[src.shape].name} lane` : '');
  if (src.mode === 'wave') return `Enemies: wave ${src.wave}${age}${rep}, seed ${src.seed}`;
  return `Enemies: ${src.count} x ${src.kinds.map(streamKindName).join(' + ')}, ${src.spacing} s apart, as tough as wave ${src.wave}${src.even ? ', even health' : ''}${age}${rep}, seed ${src.seed}`;
}

/** The preset a config still is (same level and nodes in the same order, no items), else undefined. */
export function samePreset(m: MachineConfig): (typeof PRESET_BUILDS)[number] | undefined {
  const p = PRESET_BUILDS.find((x) => x.id === m.preset);
  return p && p.level === m.level && p.nodes.length === m.nodes.length && p.nodes.every((n, i) => n === m.nodes[i]) && !(m.items ?? []).some((x) => x) ? p : undefined;
}

/** One machine in words: level, points, overdrive, each module with its core grade and tiers, synergies, tile. */
export function machineLine(m: MachineConfig, tAge: number): string {
  const b = { level: m.level, worldAge: tAge, nodes: m.nodes };
  const own = new Set<string>(m.nodes);
  const sp = pointsSpent(b);
  const od = overdriveAt(m.level, tAge);
  const preset = samePreset(m);
  const mods = configLanes(m).map((id) => {
    const l = TREE.lane[id];
    const tiers = l.paths.map((p) => ({ n: p.name, k: p.tiers.filter((t) => own.has(t.id)).length })).filter((p) => p.k);
    const mode = m.modes[id] ? ` ${m.modes[id]}` : '';
    return `${l.title} ${numeral(coreCount(b, id) - 1)}${tiers.length ? ` (${tiers.map((p) => `${p.n} ${p.k}`).join(', ')})` : ''}${mode}`;
  });
  const syn = TREE.synergies.filter((s) => own.has(s.id)).length;
  const items = (m.items ?? []).filter((x): x is string => !!x).map((id) => ITEMS.find((it) => it.id === id)?.name ?? id);
  return `${preset ? `"${preset.name}" ` : ''}level ${m.level}${od ? ` (${od} overdrive)` : ''}, ${sp.total}/${pointsAt(m.level, tAge)} points: ${mods.join(' + ') || 'no module'}${syn ? `, ${syn} combination node${syn > 1 ? 's' : ''}` : ''}${items.length ? `, items ${items.join(', ')}` : ''}, tile ${m.c + 1} row ${m.r}`;
}

export function resultLine(r: LaneResult): string {
  return `dmg ${fmt(r.dealt)} · dps ${fmt(r.dps)} · kills ${r.kills} · leaked ${r.leaked} (${fmt(r.leakedHp)} hp) · clear ${r.leaked > 0 ? 'not cleared' : fmtS(r.clearAt)} · gold ${fmt(r.spent)} · ${pg(r.spent > 0 ? r.dealt / r.spent : 0)}/gold`;
}

/** The text "Copy setup" puts on the clipboard: a few readable lines, then the code (with the results in it). */
export function setupText(s: Setup, at: number): string {
  const tAge = treeAge(sourceAge(s.source));
  const lines = [`Age of Defense Machine Lab · build ${s.build?.commit ?? '?'} · sim ${s.build?.sim ?? '?'}`, sourceLine(s.source)];
  const meta = Object.entries(s.meta).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ');
  if (meta) lines.push('Modifiers: ' + meta);
  const done = s.results?.every((r) => r.finished);
  s.lanes.forEach((l, i) => {
    lines.push(`Lane ${i + 1}: ${l.length ? l.map((m) => machineLine(m, tAge)).join(' + ') : 'no machine'}`);
    const r = s.results?.[i];
    if (r) lines.push('  ' + resultLine(r));
  });
  if (s.results && !done) lines.push(`(results at ${at.toFixed(1)} s, run not finished)`);
  lines.push(encodeSetup(s, true));
  return lines.join('\n');
}

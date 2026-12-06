// Tower Lab setups: one versioned, compact description of everything that defines a run (lanes and towers, the
// enemy source, repeat, seed, modifiers, the build it was made on, optionally the results the player saw), its
// code ("AODLAB1." + URL-safe base64 of a small JSON array), and the readable text "Copy setup" puts on the
// clipboard. Shared by the page (src/lab/ui.tsx) and the lead's replay script (scripts/lab-replay.ts). No DOM.
//
// Code layout, version 1 (JSON array, then base64url):
//   [1, commit, simHash, source, meta, lanes, results?]
//   source  = [mode 0 wave | 1 custom, wave, ageOverride (-1 = the wave's own), kinds (string of STREAM_KINDS
//              indices, e.g. "38"), count, spacing in 1/100 s, even 0|1, repeat 0|1, seed, lane shape?]
//              lane shape (optional): absent or 0 = straight, 1 = U-turn; a shape this lab does not know is refused
//              with a plain reason (new shapes need no version bump)
//   meta    = levels in META_ORDER (trailing zeros dropped)
//   lanes   = [[tower, ...], ...] (1 to 4 lanes); tower = [family index (TOWER_ORDER), c, r, age, buy0, buy1, buy2,
//              picks in the order taken (string of 0/1/2), mode index (MODES), champion c, champion r (-1 = auto),
//              overtime? (optional, added without a version bump: "age:tracks,...", e.g. "1:00,2:1" = two Damage
//              levels in the Bronze overtime and one Speed level in the Medieval one; absent = none)]
//   results = per lane [damage, dps, kills, leaked, leaked health, clear time in 1/100 s (-1 = not cleared), gold,
//              finished 0|1] (only in "Copy setup", not in links)
import { fmt, TOWERS, TOWER_ORDER } from '../config';
import { AGES, FAMILIES, formName } from '../data/ages';
import type { MetaId, MetaLevels, PathIx, TargetMode } from '../types';
import {
  LANES, SHAPE, SHAPES, STREAM_KINDS, shapeOf, defaultSource, defaultTower, normalize, streamKindName,
  type LaneStats, type SourceConfig, type TowerConfig,
} from './sim';

export const CODE_PREFIX = 'AODLAB';
export const CODE_VERSION = 1;
export const MAX_LANES = LANES;
const MODES: readonly TargetMode[] = ['first', 'strong', 'last', 'thickest'];
const META_ORDER: readonly MetaId[] = ['dmg', 'crit', 'heirloom', 'gold', 'start', 'xp', 'lives'];

export interface BuildId { commit: string; sim: string }
/** What the player saw on one lane (rounded the way the code stores it). */
export interface LaneResult { dealt: number; dps: number; kills: number; leaked: number; leakedHp: number; clearAt: number; spent: number; finished: boolean }

export interface Setup {
  source: SourceConfig;
  lanes: TowerConfig[][];
  meta: MetaLevels;
  build?: BuildId;
  results?: LaneResult[];
}

export function defaultSetup(): Setup {
  return { source: defaultSource(), lanes: [[defaultTower()], [defaultTower()]], meta: {} };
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

export function encodeSetup(s: Setup, withResults = false): string {
  const src = s.source;
  const meta = META_ORDER.map((id) => s.meta[id] ?? 0);
  while (meta.length && meta[meta.length - 1] === 0) meta.pop();
  const lanes = s.lanes.map((l) => l.map((t) => [
    TOWER_ORDER.indexOf(t.family), t.c, t.r, t.age, t.buy[0], t.buy[1], t.buy[2],
    (t.order ?? []).join(''), Math.max(0, MODES.indexOf(t.mode)), t.champion ? t.champion[0] : -1, t.champion ? t.champion[1] : -1,
    ...(t.ot && t.ot.some((a) => a.length) ? [t.ot.map((a, i) => (a.length ? `${i}:${a.join('')}` : '')).filter(Boolean).join(',')] : []),
  ]));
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
  if (!found) return { ok: false, error: 'No lab code found. A code starts with AODLAB1. (copy it with "Copy setup" or "Copy link").' };
  if (found.version !== CODE_VERSION) {
    return { ok: false, error: `This code is version ${found.version}; this lab reads version ${CODE_VERSION}. ${found.version > CODE_VERSION ? 'It was made by a newer lab: open the newer page.' : 'It is too old to load.'}` };
  }
  let arr: unknown;
  try { arr = JSON.parse(unb64url(found.body)); } catch { return { ok: false, error: 'The code is damaged (cut off or changed while copying?).' }; }
  if (!Array.isArray(arr) || arr[0] !== 1 || arr.length < 6) return { ok: false, error: 'The code is damaged (wrong layout).' };
  const notes: string[] = [];
  const [, commit, sim, srcA, metaA, lanesA, resA] = arr as unknown[];
  const build: BuildId | undefined = typeof commit === 'string' && typeof sim === 'string' && (commit || sim) ? { commit, sim } : undefined;

  // source
  if (!Array.isArray(srcA) || srcA.length < 9) return { ok: false, error: 'The enemy settings in the code are damaged.' };
  const [mode, wave, age, kinds, count, spacing, even, repeat, seed, shape] = srcA as unknown[];
  if (shape !== undefined && !isInt(shape, 0, SHAPES.length - 1)) return { ok: false, error: `This code uses lane shape ${String(shape)}, which this lab does not have yet: open a newer lab page.` };
  if (!isInt(mode, 0, 1)) return { ok: false, error: 'Unknown enemy source in the code.' };
  if (!isInt(wave, 1, 200)) return { ok: false, error: 'The wave number in the code is not 1 to 200.' };
  if (!isInt(age, -1, 5)) return { ok: false, error: 'The world age in the code is not understood.' };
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
  const lanes: TowerConfig[][] = [];
  for (let li = 0; li < lanesA.length; li++) {
    const la = lanesA[li];
    if (!Array.isArray(la) || la.length > 20) return { ok: false, error: `Lane ${li + 1} in the code is damaged.` };
    const lane: TowerConfig[] = [];
    for (const ta of la) {
      if (!Array.isArray(ta) || ta.length < 9) return { ok: false, error: `A tower on lane ${li + 1} is damaged.` };
      const [fi, c, r, ag, b0, b1, b2, ord, mi, chc, chr, otS] = ta as unknown[];
      if (!isInt(fi, 0, TOWER_ORDER.length - 1)) return { ok: false, error: `Unknown tower family on lane ${li + 1}.` };
      if (!isInt(c, 0, 9) || !isInt(r, 0, 13) || !rows.includes(r)) return { ok: false, error: `A tower on lane ${li + 1} stands on a tile the lab does not have.` };
      if (lane.some((o) => o.c === c && o.r === r)) return { ok: false, error: `Two towers on the same tile on lane ${li + 1}.` };
      if (!isInt(ag, 0, 5) || ![b0, b1, b2].every((v) => isInt(v, 0, 999)) || typeof ord !== 'string' || !/^[012]*$/.test(ord) || !isInt(mi, 0, MODES.length - 1)) {
        return { ok: false, error: `A tower on lane ${li + 1} has settings the lab does not understand.` };
      }
      if (otS !== undefined && (typeof otS !== 'string' || !/^([0-4]:[012]+)?(,[0-4]:[012]+)*$/.test(otS))) return { ok: false, error: `The overtime levels of a tower on lane ${li + 1} are not understood.` };
      const ot: (0 | 1 | 2)[][] = [];
      if (typeof otS === 'string' && otS) for (const part of otS.split(',')) {
        const [a, ks] = part.split(':');
        while (ot.length <= Number(a)) ot.push([]);
        ot[Number(a)].push(...([...ks].map(Number) as (0 | 1 | 2)[]));
      }
      const family = TOWER_ORDER[fi];
      const order = [...ord].map(Number) as PathIx[];
      const paths: [number, number, number] = [0, 0, 0];
      for (const p of order) paths[p]++;
      const cfg: TowerConfig = {
        family, c, r, age: ag as TowerConfig['age'], buy: [b0 as number, b1 as number, b2 as number], paths, order,
        mode: MODES[mi], champion: isInt(chc, 0, 9) && isInt(chr, 0, 13) ? [chc, chr] : null,
      };
      if (ot.length) cfg.ot = ot;
      const n = normalize(cfg);
      if (n.age !== cfg.age || n.buy.join() !== cfg.buy.join() || n.paths.join() !== paths.join() || JSON.stringify(n.ot ?? []) !== JSON.stringify(cfg.ot ?? [])) {
        notes.push(`Lane ${li + 1}: ${formName(family, n.age)} was adjusted to the game's rules (upgrades or picks out of range).`);
      }
      lane.push(n);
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

export function sourceLine(src: SourceConfig): string {
  const age = src.ageOverride >= 0 ? `, world ${AGES[src.ageOverride].name}` : '';
  const rep = (src.repeat ? ', repeating' : '') + (src.shape && src.shape !== 'straight' ? `, ${SHAPE[src.shape].name} lane` : '');
  if (src.mode === 'wave') return `Enemies: wave ${src.wave}${age}${rep}, seed ${src.seed}`;
  return `Enemies: ${src.count} x ${src.kinds.map(streamKindName).join(' + ')}, ${src.spacing} s apart, as tough as wave ${src.wave}${src.even ? ', even health' : ''}${age}${rep}, seed ${src.seed}`;
}

export function towerLine(t: TowerConfig): string {
  const order = (t.order ?? []).map((p) => 'ABC'[p]).join('');
  const champ = (t.champion ? ` champion@${t.champion[0] + 1}` : '') + otText(t);
  const row = `row ${t.r}`;
  return `${formName(t.family, t.age)} (${TOWERS[t.family].name} ${AGES[t.age].name.split(' ')[0]}) ${t.buy.join('/')}${order ? ' picks ' + order : ''}` +
    `${FAMILIES[t.family].id === 'rally' || FAMILIES[t.family].id === 'treasury' ? '' : ' ' + t.mode} tile ${t.c + 1} ${row}${champ}`;
}

/** " overtime Bronze DD, Medieval S" (track initials) or ''. */
export function otText(t: TowerConfig): string {
  if (!t.ot || !t.ot.some((a) => a.length)) return '';
  const ini = TOWERS[t.family].tracks.map((x) => x.name[0]);
  return ' overtime ' + t.ot.map((a, i) => (a.length ? `${AGES[i].name.split(' ')[0]} ${a.map((k) => ini[k]).join('')}` : '')).filter(Boolean).join(', ');
}

export function resultLine(r: LaneResult): string {
  return `dmg ${fmt(r.dealt)} · dps ${fmt(r.dps)} · kills ${r.kills} · leaked ${r.leaked} (${fmt(r.leakedHp)} hp) · clear ${r.leaked > 0 ? 'not cleared' : fmtS(r.clearAt)} · gold ${fmt(r.spent)} · ${pg(r.spent > 0 ? r.dealt / r.spent : 0)}/gold`;
}

/** The text "Copy setup" puts on the clipboard: a few readable lines, then the code (with the results in it). */
export function setupText(s: Setup, at: number): string {
  const lines = [`Age of Defense Tower Lab · build ${s.build?.commit ?? '?'} · sim ${s.build?.sim ?? '?'}`, sourceLine(s.source)];
  const meta = Object.entries(s.meta).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`).join(', ');
  if (meta) lines.push('Modifiers: ' + meta);
  const done = s.results?.every((r) => r.finished);
  s.lanes.forEach((l, i) => {
    lines.push(`Lane ${i + 1}: ${l.length ? l.map(towerLine).join(' + ') : 'no tower'}`);
    const r = s.results?.[i];
    if (r) lines.push('  ' + resultLine(r));
  });
  if (s.results && !done) lines.push(`(results at ${at.toFixed(1)} s, run not finished)`);
  lines.push(encodeSetup(s, true));
  return lines.join('\n');
}

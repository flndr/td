// The SUMMARY report (owner: REPORTS; concept/docs/balance/REPORTS.md): the owner's page, read top to bottom on a
// phone. It leads with what was found: headline facts computed from the bundle by the small pure functions below
// (each leaves itself out when its input is missing), then the matrices as compact heat maps, the wave curve, the
// short tables, the serious and look findings, the notes as counts. No full cell tables, no per-seed data, no
// scenario definitions: those are "in the full report". Browser-safe.
import type { BenchCell, BenchColumn, BenchmarkResult, BenchTable, Provenance } from '../bench/types';
import { findingCounts, severityRank } from './bundle';
import { cellOf, fmtNumber, gradeStanding, intervalText, numberOf, valueText } from './cells';
import {
  cmdBlock, curveView, esc, findingBlock, GLYPH, GRADE_CLASS, gridTable, nextId, page, pvChip, resetIds, section, sevBadge, SEV_TEXT, tile,
} from './html';
import type { ReportBundle, ReportFinding } from './types';

/* ---------------- choosing the result of a kind ---------------- */

/** The result a summary reads for a kind: on the report's configuration if there is one, then the most runs (a
 *  full setting before a quick one), then the first id. null when the bundle has none. */
export function primary(b: ReportBundle, kind: string): BenchmarkResult | null {
  const rs = b.results.filter((r) => r.kind === kind);
  if (!rs.length) return null;
  const onCfg = b.config ? rs.filter((r) => r.config.id === b.config!.id) : rs;
  const pool = onCfg.length ? onCfg : rs;
  return [...pool].sort((x, y) => y.runs - x.runs || (x.id < y.id ? -1 : 1))[0];
}

const tableOf = (r: BenchmarkResult | null, id: string): BenchTable | null => r?.tables.find((t) => t.id === id) ?? null;
const hasCols = (t: BenchTable | null, keys: string[]): t is BenchTable => !!t && keys.every((k) => t.columns.some((c) => c.key === k));
const col = (t: BenchTable, k: string): BenchColumn | undefined => t.columns.find((c) => c.key === k);
const n = (v: number, unit = '') => fmtNumber(v, unit);
const src = (r: BenchmarkResult, t: BenchTable) => `${r.kind} · ${r.id} · table ${t.id}`;
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/* ---------------- headlines ---------------- */

export interface Headline {
  id: string;
  /** One or two plain sentences with the number in them. Facts only. */
  text: string;
  /** Where the number comes from: kind, result id, table. */
  source: string;
  provenance: Provenance;
}

/** Games won of games played by the player policies (progress.game, table policies). */
export function headlineGames(b: ReportBundle): Headline | null {
  const r = primary(b, 'progress.game');
  const t = tableOf(r, 'policies');
  if (!r || !hasCols(t, ['games', 'won'])) return null;
  let games = 0, won = 0;
  const lost: string[] = [];
  for (const row of t.rows) {
    const g = numberOf(row.cells.games), w = numberOf(row.cells.won);
    if (g === null || w === null) continue;
    games += g; won += w;
    if (w < g) lost.push(`${row.label} ${n(w)} of ${n(g)}`);
  }
  if (!games) return null;
  const waves = hasCols(t, ['reached']) ? Math.max(...t.rows.map((row) => numberOf(row.cells.reached) ?? 0)) : 0;
  return {
    id: 'games', provenance: 'measured', source: src(r, t),
    text: `The ${t.rows.length} player policies won ${n(won)} of ${n(games)} full games${waves ? ` (the furthest reached wave ${n(waves)})` : ''}${lost.length ? `; not every game was won by ${list(lost)}` : ''}.`,
  };
}

/** The wave where the campaign comes closest to being lost (progress.game closest, else progress.waves curve). */
export function headlineClosest(b: ReportBundle): Headline | null {
  const g = primary(b, 'progress.game');
  const t = tableOf(g, 'closest');
  if (g && hasCols(t, ['lost']) && t.rows.length) {
    const row = [...t.rows].sort((x, y) => (numberOf(y.cells.lost) ?? -1) - (numberOf(x.cells.lost) ?? -1))[0];
    const c = cellOf(row.cells.lost);
    if (typeof c.value === 'number') {
      const kind = cellOf(row.cells.kind).value, form = cellOf(row.cells.formation).value, worst = cellOf(row.cells.worst).value, games = cellOf(row.cells.games).value;
      const what = [kind, form].filter((x) => typeof x === 'string' && x).join(', ');
      return {
        id: 'closest', provenance: 'measured', source: src(g, t),
        text: `The campaign comes closest to being lost at ${row.label}${what ? ` (${what})` : ''}: ${n(c.value)} gate lost on average${typeof c.n === 'number' ? ` over ${c.n} games` : ''}${intervalText(c) ? ` (interval ${intervalText(c)})` : ''}${typeof games === 'string' ? `, gate lost in ${games}` : ''}${typeof worst === 'string' && worst ? `; the worst policy there: ${worst}` : ''}.`,
      };
    }
  }
  const w = primary(b, 'progress.waves');
  const wt = tableOf(w, 'curve');
  if (!w || !hasCols(wt, ['gateLost']) || !wt.rows.length) return null;
  const row = [...wt.rows].sort((x, y) => (numberOf(y.cells.gateLost) ?? -1) - (numberOf(x.cells.gateLost) ?? -1))[0];
  const v = numberOf(row.cells.gateLost);
  if (v === null) return null;
  return { id: 'closest', provenance: 'measured', source: src(w, wt), text: `The wave that costs the most gate is ${row.label}: ${n(v)} gate lost on average over its defences.` };
}

/** The blocks of the owner-table in reading order: level 20 before 40, plain before best form. */
export function ownerBlocks(t: BenchTable): { name: string; rows: BenchTable['rows'] }[] {
  const names: string[] = [];
  for (const row of t.rows) { const g = row.group ?? ''; if (!names.includes(g)) names.push(g); }
  const level = (g: string) => Number(/(\d+)/.exec(g)?.[1] ?? 0);
  names.sort((x, y) => level(x) - level(y) || (/plain/.test(y) ? 1 : 0) - (/plain/.test(x) ? 1 : 0) || (x < y ? -1 : 1));
  return names.map((name) => ({ name, rows: t.rows.filter((row) => (row.group ?? '') === name) }));
}

/** The owner's table of guns against enemies: meet, miss by one grade, by two or more and no verdict, per block
 *  and in all (matrix.tower-enemy, table verdicts), and the misses by direction (table owner-table). */
export function headlineCounters(b: ReportBundle): Headline | null {
  const r = primary(b, 'matrix.tower-enemy');
  const v = tableOf(r, 'verdicts');
  if (!r || !hasCols(v, ['cells', 'meets'])) return null;
  const sum = (k: string) => v.rows.reduce((a, row) => a + (numberOf(row.cells[k]) ?? 0), 0);
  const cells = sum('cells'), meets = sum('meets');
  if (!cells) return null;
  const one = hasCols(v, ['missByOne']) ? sum('missByOne') : null, two = hasCols(v, ['missByTwo']) ? sum('missByTwo') : null;
  const none = hasCols(v, ['noVerdict']) ? sum('noVerdict') : null;
  const misses = hasCols(v, ['misses']) ? sum('misses') : (one ?? 0) + (two ?? 0);
  const ranked = v.rows.filter((row) => numberOf(row.cells.cells)).map((row) => ({ label: row.label, m: numberOf(row.cells.meets) ?? 0, c: numberOf(row.cells.cells)! }))
    .sort((x, y) => y.m / y.c - x.m / x.c);
  const most = ranked[0], least = ranked[ranked.length - 1];
  let dir = '';
  const ot = tableOf(r, 'owner-table');
  if (ot) {
    let above = 0, below = 0, via = 0;
    for (const row of ot.rows) for (const c of ot.columns) {
      const st = gradeStanding(cellOf(row.cells[c.key]));
      if (st === 'above') above++; else if (st === 'below') below++; else if (st === 'via') via++;
    }
    if (above + below) dir = ` Of the misses, ${above} are measured above the owner's grade and ${below} below it${via ? `; ${via} of the cells that meet do so through the other gun of the shared Arc / Beam column` : ''}.`;
  }
  return {
    id: 'counters', provenance: 'derived', source: src(r, v),
    text: `Against the owner's table of guns against enemies, ${n(meets)} of ${n(cells)} cells meet the owner's grade, ${one !== null && two !== null ? `${n(one)} miss by one grade, ${n(two)} by two or more` : `${n(misses)} miss`}${none ? ` and ${n(none)} have no verdict` : ''}; ${most && least && most !== least ? `the block that meets most is ${most.label} (${most.m} of ${most.c}), least ${least.label} (${least.m} of ${least.c})` : 'in one block'}.${dir} The measured grade is a rate relative to the seven guns in the same block, so a miss above means the gun removes that enemy better than hoped compared with the other guns, a miss below worse.`,
  };
}

/** A form that does clearly better with lanes other than the game's default order (invest.forms, lane-orders). */
export function headlineLanes(b: ReportBundle): Headline | null {
  const r = primary(b, 'invest.forms');
  const t = tableOf(r, 'lane-orders');
  if (!r || !t) return null;
  const clear = t.rows.filter((row) => ['vsGameOrder', 'vsGameOrderAll'].some((k) => cellOf(row.cells[k]).verdict === 'clearly-higher'));
  if (!clear.length) {
    const judged = t.rows.filter((row) => cellOf(row.cells.vsGameOrderAll).verdict || cellOf(row.cells.vsGameOrder).verdict);
    return judged.length ? { id: 'lanes', provenance: 'derived', source: src(r, t), text: `No form does clearly better with other lanes than the game's default order (${judged.length} other orders compared).` } : null;
  }
  const name = (row: typeof t.rows[number]) => row.label.replace(/\s*\([^)]*\)\s*$/, '');
  const one = (row: typeof t.rows[number]) => {
    const def = t.rows.find((x) => x !== row && name(x) === name(row) && /default/.test(String(cellOf(x.cells.laneOrder).value ?? '')));
    const all = cellOf(row.cells.vsGameOrderAll), own = cellOf(row.cells.vsGameOrder);
    const part = (c: BenchCell, where: string) => (c.verdict === 'clearly-higher' ? `a clearly larger share of threat ${where} (${typeof c.value === 'number' ? `+${n(c.value)}` : ''}${intervalText(c) ? `, interval ${intervalText(c)}` : ''})` : c.verdict ? `${c.verdict.replace(/-/g, ' ')} ${where}` : '');
    const parts = [part(all, 'over all situations'), part(own, 'in its intended situations')].filter(Boolean);
    return `the ${name(row)} with the lanes ${String(cellOf(row.cells.lanes).value ?? '')}${def ? ` instead of the game's ${String(cellOf(def.cells.lanes).value ?? '')}` : ''}: ${parts.join('; ')}`;
  };
  return { id: 'lanes', provenance: 'derived', source: src(r, t), text: `${clear.length === 1 ? 'One form does' : `${clear.length} forms do`} clearly better with other lanes than the game's default order: ${clear.slice(0, 2).map(one).join('; and ')}.` };
}

/** Forms with no clear gain over their gun without a form, and the strongest one outside its intended use. */
export function headlineForms(b: ReportBundle): Headline | null {
  const r = primary(b, 'invest.forms');
  const t = tableOf(r, 'forms');
  if (!r || !hasCols(t, ['vsPlainIntended'])) return null;
  const forms = t.rows.filter((row) => numberOf(row.cells.vsPlainIntended) !== null);
  if (!forms.length) return null;
  const none = forms.filter((row) => cellOf(row.cells.vsPlainIntended).verdict === 'no-clear-difference').map((row) => row.label);
  let strong = '';
  if (hasCols(t, ['relUnrelated'])) {
    const top = [...forms].sort((x, y) => (numberOf(y.cells.relUnrelated) ?? -1) - (numberOf(x.cells.relUnrelated) ?? -1))[0];
    const v = numberOf(top.cells.relUnrelated);
    if (v !== null) strong = `; the strongest outside its intended situations is ${top.label} at ${n(v, 'x')} the median form`;
  }
  return {
    id: 'forms', provenance: 'derived', source: src(r, t),
    text: `Of ${forms.length} forms, ${none.length} show${none.length === 1 ? 's' : ''} no clear gain over its gun with no form in its intended situation${none.length ? ` (${list(none.slice(0, 4))}${none.length > 4 ? ' and others' : ''})` : ''}${strong}.`,
  };
}

/** Element keystones against their element's root in their intended situation (invest.keystones). */
export function headlineKeystones(b: ReportBundle): Headline | null {
  const r = primary(b, 'invest.keystones');
  const t = tableOf(r, 'keystones');
  if (!r || !hasCols(t, ['gainIntended'])) return null;
  const v = t.rows.map((row) => cellOf(row.cells.gainIntended).verdict).filter((x): x is string => !!x);
  if (!v.length) return null;
  const hi = v.filter((x) => x === 'clearly-higher').length, lo = v.filter((x) => x === 'clearly-lower').length;
  const nothing = t.rows.filter((row) => cellOf(row.cells.gainIntended).verdict === 'no-clear-difference').map((row) => row.label);
  return {
    id: 'keystones', provenance: 'derived', source: src(r, t),
    text: `${hi} of ${v.length} element keystones eliminate clearly more threat than their element's root alone in their intended situation, ${lo} clearly less, and ${v.length - hi - lo} show no clear difference${nothing.length ? ` (among them ${list(nothing.slice(0, 3))})` : ''}.`,
  };
}

/** The largest synergy and the strongest interference among pairs (support.synergy, interaction). */
export function headlineSynergy(b: ReportBundle): Headline | null {
  const r = primary(b, 'support.synergy');
  const t = tableOf(r, 'interaction');
  if (!r || !hasCols(t, ['interaction'])) return null;
  const rows = t.rows.filter((row) => numberOf(row.cells.interaction) !== null);
  if (!rows.length) return null;
  const u = col(t, 'interaction')?.unit === '%' ? ' points' : '';
  const syn = rows.filter((row) => cellOf(row.cells.interaction).verdict === 'synergy').sort((x, y) => numberOf(y.cells.interaction)! - numberOf(x.cells.interaction)!);
  const intf = rows.filter((row) => cellOf(row.cells.interaction).verdict === 'interference').sort((x, y) => numberOf(x.cells.interaction)! - numberOf(y.cells.interaction)!);
  const one = (row: typeof rows[number]) => { const c = cellOf(row.cells.interaction); return `${row.label}, ${(c.value as number) > 0 ? '+' : ''}${n(c.value as number)}${u}${intervalText(c) ? ` (interval ${intervalText(c)})` : ''}`; };
  return {
    id: 'synergy', provenance: 'derived', source: src(r, t),
    text: `Of ${rows.length} pairs, ${syn.length} show clear synergy and ${intf.length} clear interference. ${syn.length ? `The biggest synergy: ${one(syn[0])}` : 'No pair shows clear synergy'}${intf.length ? `; the strongest interference: ${one(intf[0])}` : ''}.`,
  };
}

/** The threat costs furthest from what the runs suggest (progress.threat, threat). */
export function headlineThreat(b: ReportBundle): Headline | null {
  const r = primary(b, 'progress.threat');
  const t = tableOf(r, 'threat');
  if (!r || !hasCols(t, ['game', 'measured'])) return null;
  const rows = t.rows.map((row) => ({ row, g: numberOf(row.cells.game), m: cellOf(row.cells.measured) }))
    .filter((x): x is { row: typeof t.rows[number]; g: number; m: BenchCell } => x.g !== null && x.g > 0 && typeof x.m.value === 'number' && x.m.value > 0)
    .sort((a, b) => Math.abs(Math.log((b.m.value as number) / b.g)) - Math.abs(Math.log((a.m.value as number) / a.g)));
  if (!rows.length) return null;
  const u = col(t, 'measured')?.unit ?? '';
  const one = (x: typeof rows[number]) => `${x.row.label} (the game charges ${n(x.g)}${u ? ` ${u}` : ''}, the runs suggest ${n(x.m.value as number)}${intervalText(x.m) ? `, range ${intervalText(x.m)}` : ''})`;
  return {
    id: 'threat', provenance: 'measured', source: src(r, t),
    text: `The threat costs furthest from their measurement: ${list(rows.slice(0, 2).map(one))}.`,
  };
}

/** Gold left unspent at the end of the games (progress.economy, surplus). */
export function headlineGold(b: ReportBundle): Headline | null {
  const r = primary(b, 'progress.economy');
  const t = tableOf(r, 'surplus');
  if (!r || !hasCols(t, ['end'])) return null;
  const rows = t.rows.filter((row) => numberOf(row.cells.end) !== null).sort((x, y) => numberOf(y.cells.end)! - numberOf(x.cells.end)!);
  if (!rows.length) return null;
  const top = cellOf(rows[0].cells.end), low = rows[rows.length - 1];
  return {
    id: 'gold', provenance: 'measured', source: src(r, t),
    text: `Gold never spent: the ${rows[0].label} policy ended its games with ${n(top.value as number)} gold unspent on average${typeof top.n === 'number' ? ` (${top.n} games)` : ''}${rows.length > 1 ? `; the least was the ${low.label} policy with ${n(numberOf(low.cells.end)!)}` : ''}.`,
  };
}

/** Every headline the bundle can give, in reading order; missing inputs leave theirs out. */
export function headlines(b: ReportBundle): Headline[] {
  return [headlineGames, headlineClosest, headlineCounters, headlineForms, headlineLanes, headlineKeystones, headlineSynergy, headlineThreat, headlineGold]
    .map((f) => { try { return f(b); } catch { return null; } })
    .filter((h): h is Headline => !!h);
}

/* ---------------- compact heat map ---------------- */

const gradeOf = (band: string) => GRADE_CLASS[band.replace(/^[<>]/, '').trim()] ?? (band.startsWith('<') ? 'dm3' : band.startsWith('>') ? 'dp3' : null);

/** A matrix as one compact heat map: the measured band in each cell (its colour from the band), the target as a
 *  small mark under it, a cross and a dashed frame where they disagree. The value is in the cell's name. */
const STANDING: Record<string, [string, string]> = {
  meets: ['✓', 'meets'], via: ['✓*', 'meets through the other gun'], above: ['✕▲', 'misses, measured above'], below: ['✕▼', 'misses, measured below'], none: ['?', 'no verdict'],
};

/** A matrix as one compact heat map: the measured band in each cell (its colour from the band), the target as a
 *  small mark under it with the cell's standing (meets, through the other gun, misses above or below, no verdict),
 *  and a dashed frame on a miss. The value is in the cell's name. */
export function compactHeat(r: BenchmarkResult, t: BenchTable, caption = ''): string {
  const id = nextId('c');
  const graded = t.rows.some((row) => Object.values(row.cells).some((v) => typeof cellOf(v).meets === 'boolean'));
  const head = `<thead><tr><th scope="col" class="t"><button type="button" class="sort">${esc(caption || t.rowLabel)}<span class="arrow" aria-hidden="true"></span></button></th>${t.columns.map((c) => `<th scope="col" title="${esc(c.label)}"><button type="button" class="sort"><span class="vl">${esc(c.label)}</span><span class="arrow" aria-hidden="true"></span></button></th>`).join('')}</tr></thead>`;
  const body = t.rows.map((row) => `<tr data-row="${esc(`${row.label} ${row.group ?? ''}`)}"><td class="t">${esc(row.label)}</td>${t.columns.map((c) => {
    const cell = cellOf(row.cells[c.key]);
    const band = cell.band ?? (typeof cell.value === 'string' ? cell.value : '');
    const k = band ? gradeOf(band) : null;
    const tg = cell.target !== undefined && cell.target !== null ? String(cell.target) : '';
    const st = graded ? gradeStanding(cell) : cell.meets === true ? 'meets' : cell.meets === false ? 'below' : null;
    const sm = st ? STANDING[st] : null;
    const mark = tg ? `<span class="tg">${GLYPH.target}${tg.length <= 3 ? esc(tg) : ''}</span>${sm ? `<span class="st">${sm[0]}</span>` : ''}` : '';
    const label = `${row.label}, ${c.label}: ${cell.value === null ? 'no value' : valueText(cell, c.unit ?? '')}${band ? `, measured grade ${band}` : ''}${tg ? `, owner's grade ${tg}` : ''}${sm ? `, ${sm[1]}` : ''}`;
    const miss = st === 'above' || st === 'below';
    return `<td class="hc ${k ?? 'none'}${miss ? ' miss' : ''}"${typeof cell.value === 'number' ? ` data-v="${cell.value}"` : ''} tabindex="0" aria-label="${esc(label)}"><b>${esc(band || (cell.value === null ? '—' : valueText(cell, c.unit ?? '')))}</b>${mark}</td>`;
  }).join('')}</tr>`).join('');
  void r;
  return `<div class="scroll"><table class="g heat compact" id="${id}">${head}<tbody>${body}</tbody></table></div>`;
}

/** The key under the compact heat maps. */
export function compactLegend(graded: boolean): string {
  return `<div class="scale"><span>Cell: the measured grade in bold (colour follows it), under it ${GLYPH.target} the target grade${graded ? ', then ✓ meets, ✓* meets through the other gun of the shared Arc / Beam column, ✕▲ misses with the measurement above the target, ✕▼ misses below (with a dashed frame), ? no verdict' : ''}.</span>${[['dm3', '-- or below'], ['dm2', '-'], ['d0', '~'], ['dp2', '+'], ['dp3', '++ or above']].map(([k, l]) => `<span class="sw ${k}"><i></i>${esc(l)}</span>`).join('')}</div>`;
}

/* ---------------- short tables ---------------- */

/** A table with only the named columns (in that order; missing ones left out). */
export function project(t: BenchTable, keys: string[]): BenchTable {
  return { ...t, columns: keys.map((k) => t.columns.find((c) => c.key === k)).filter((c): c is BenchColumn => !!c) };
}

function shortTable(r: BenchmarkResult, t: BenchTable, keys: string[], note = ''): string {
  const p = project(t, keys);
  if (!p.columns.length) return `<p class="missingline">The table ${esc(t.id)} has none of the columns this summary shows; it is in the full report.</p>`;
  return `<h3>${esc(t.title)}</h3><p class="meta">${esc(src(r, t))}${note ? ` · ${esc(note)}` : ''}</p><div class="sumtab">${gridTable(r, p, nextId('s'), null)}</div>`;
}

const missing = (kinds: string[]) => `<p class="missingline">Not in this summary: no result of kind ${kinds.map((k) => `<code>${esc(k)}</code>`).join(' or ')} was given.</p>`;

/** A part that is open on a desktop and folded on a phone (the page's script folds it under 700 px); a section
 *  link opens the folds of its section. Without the script it stays open. */
const fold = (label: string, inner: string) => `<details class="fold" data-fold open><summary>${esc(label)}</summary>${inner}</details>`;

/* ---------------- the page ---------------- */

export interface SummaryOptions { title?: string; fullReport?: string }

/** The summary page from a bundle. Pure: the same bundle gives the same text. */
export function renderSummary(b: ReportBundle, o: SummaryOptions = {}): string {
  resetIds();
  const title = o.title ?? 'Balance summary';
  const full = o.fullReport ?? 'balance/out/report/report.html';
  const hs = headlines(b);
  const parts: string[] = [];
  const nav: [string, string, boolean][] = [];
  const add = (id: string, t: string, inner: string, ok = true) => { nav.push([id, t, ok]); parts.push(section(id, t, inner)); };

  // (a) what was found
  const f = b.findings ? findingCounts(b.findings.list) : [];
  const lead = `<div class="tiles">${tile('Benchmarks', String(b.results.length), `${b.runs.toLocaleString('en-GB')} runs of the game's fight`)}${tile('Findings', b.findings ? String(b.findings.list.length) : 'none given', f.map(([s, k]) => sevBadge(s, k)).join(' '))}${tile('Configuration', esc(b.config?.id ?? 'none'), b.config ? `hash ${esc(b.config.hash)}` : '')}</div>`;
  const hl = hs.length ? `<ol class="heads">${hs.map((h) => `<li><p>${esc(h.text)}</p><p class="meta">${pvChip(h.provenance)} ${esc(h.source)}</p></li>`).join('')}</ol>` : '<p class="missingline">No headline: none of the results these headlines read was given.</p>';
  const allKinds = ['matrix.tower-enemy', 'matrix.element-enemy', 'invest.forms', 'invest.keystones', 'progress.waves', 'progress.game', 'progress.threat', 'progress.economy', 'support.counterfactual', 'support.synergy'];
  const absent = allKinds.filter((k) => !primary(b, k));
  add('found', 'What was found', `${lead}${hl}${absent.length ? `<p class="missingline">Not in this summary (no result given): ${absent.map((k) => `<code>${esc(k)}</code>`).join(', ')}.</p>` : ''}<p class="notes">Each sentence is computed from the results, never typed by hand, and names where its number comes from. Nothing here says which number to change.</p>`);

  // (b) matrices, forms, keystones
  const te = primary(b, 'matrix.tower-enemy');
  const ot = tableOf(te, 'owner-table');
  let guns = missing(['matrix.tower-enemy']);
  if (te && ot) {
    guns = `<p class="meta">${esc(src(te, ot))} \u00B7 ${te.runs.toLocaleString('en-GB')} runs</p><p class="desc notes">${esc(ot.description)}</p>${ownerBlocks(ot).map((blk) => `<h3>${esc(blk.name)}</h3>${compactHeat(te, { ...ot, rows: blk.rows.map((row) => ({ ...row, label: row.label.replace(/\s+(plain|best form)\s+L\d+$/i, '') })) }, 'gun')}`).join('')}${compactLegend(true)}<p class="notes">How every form shifts its gun's profile (targets for reference only) is the table "grades" in the full report.</p>`;
  } else if (te) {
    const g = tableOf(te, 'grades') ?? te.tables.find((t) => t.view === 'heatmap') ?? null;
    if (g) guns = `<p class="meta">${esc(src(te, g))}</p><p class="missingline">This result has no owner-table; its every-build grades follow (targets for reference only).</p>${compactHeat(te, g)}${compactLegend(false)}`;
  }
  add('guns', 'Guns against enemies', guns, !!te);
  const ee = primary(b, 'matrix.element-enemy'), eeT = tableOf(ee, 'grades') ?? ee?.tables.find((t) => t.view === 'heatmap') ?? null;
  add('elements', 'Elements against enemies', ee && eeT ? `<p class="meta">${esc(src(ee, eeT))} · ${ee.runs.toLocaleString('en-GB')} runs</p>${fold(`Show the heat map (${eeT.rows.length} rows by ${eeT.columns.length} enemies)`, `<p class="desc notes">${esc(eeT.description)}</p>${compactHeat(ee, eeT)}${compactLegend(eeT.rows.some((row) => Object.values(row.cells).some((v) => typeof cellOf(v).meets === 'boolean')))}`)}` : missing(['matrix.element-enemy']), !!ee);
  const fo = primary(b, 'invest.forms'), foT = tableOf(fo, 'forms');
  const ks = primary(b, 'invest.keystones'), ksT = tableOf(ks, 'keystones');
  add('forms', 'Forms and keystones', `${fo && foT ? fold(`Show the forms (${foT.rows.length} rows)`, shortTable(fo, foT, ['intended', 'lanes', 'vsPlainIntended', 'relIntended', 'relUnrelated'])) : missing(['invest.forms'])}${ks && ksT ? fold(`Show the keystones (${ksT.rows.length} rows)`, shortTable(ks, ksT, ['intended', 'gainIntended', 'relIntended', 'relUnrelated'])) : missing(['invest.keystones'])}`, !!(fo || ks));

  // (c) waves, games, threat, economy
  const wv = primary(b, 'progress.waves'), wvT = tableOf(wv, 'curve');
  let waves = missing(['progress.waves']);
  if (wv && wvT) {
    const marks = wvT.rows.map((row, i) => (/boss/i.test(String(cellOf(row.cells.kind).value ?? '')) ? i : -1)).filter((i) => i >= 0);
    const cols = wvT.chart?.columns ?? ['gateLost', 'gateLostMax'].filter((k) => wvT.columns.some((c) => c.key === k));
    waves = `<h3>${esc(wvT.title)}</h3><p class="meta">${esc(src(wv, wvT))}</p>${curveView(wvT, nextId('w'), { columns: cols.length ? cols : undefined, marks, markLabel: 'boss wave', rest: 'in the full report' })}`;
  }
  const gm = primary(b, 'progress.game'), gmT = tableOf(gm, 'policies');
  const games = gm && gmT ? shortTable(gm, gmT, ['games', 'won', 'reached', 'firstLeak', 'lowestGate', 'lowestAt', 'unspent']) : missing(['progress.game']);
  add('waves', 'Waves and full games', waves + games, !!(wv || gm));
  const th = primary(b, 'progress.threat'), thT = tableOf(th, 'threat');
  add('threat', 'Threat', th && thT ? shortTable(th, thT, ['game', 'brief', 'measured', 'vsGame']) : missing(['progress.threat']), !!th);
  const ec = primary(b, 'progress.economy'), gold = tableOf(ec, 'gold'), un = tableOf(ec, 'unlocks');
  let econ = missing(['progress.economy']);
  if (ec) {
    econ = '';
    if (gold) {
      const hand = gold.columns.filter((c) => /\.hand$/.test(c.key)).slice(0, 4).map((c) => c.key);
      econ += `<h3>${esc(gold.title)}</h3><p class="meta">${esc(src(ec, gold))}</p>${curveView(gold, nextId('e'), { columns: gold.chart?.columns ?? (hand.length ? hand : undefined), rest: 'in the full report' })}`;
    }
    if (un) econ += shortTable(ec, un, un.columns.filter((c) => /\.reached$/.test(c.key)).map((c) => c.key));
  }
  add('economy', 'Economy and unlock waves', econ, !!ec);

  // (d) support and synergy
  const cf = primary(b, 'support.counterfactual'), cfT = tableOf(cf, 'contribution');
  const sy = primary(b, 'support.synergy'), syT = tableOf(sy, 'interaction');
  add('support', 'Support and synergy', `${cf && cfT ? shortTable(cf, cfT, ['d_threat', 'd_escaped', 'd_gate']) : missing(['support.counterfactual'])}${sy && syT ? shortTable(sy, syT, ['marginalA', 'marginalC', 'interaction', 'relative']) : missing(['support.synergy'])}`, !!(cf || sy));

  // (e) findings
  add('findings', 'Findings', findingsShort(b, full), !!b.findings);

  // (f) limits and the full report
  add('limits', 'What this cannot tell', `<ul class="tight">${[
    'It does not say which number to change: findings are things to look at, and the decision is the owner\'s.',
    'Targets and hypotheses are not measurements: meeting or missing one says how the game behaves against a hope written down, not whether the hope is right.',
    'It only knows the scenarios that were run; each benchmark lists its limits in the full report.',
    'Verdicts come from the seeds that were run: with few seeds small differences show as no clear difference, and with many comparisons at once some clear verdicts are luck.',
    'This page shows one result per kind (the one with the most runs on the report\'s configuration); the others, every cell, the per-seed figures and the scenario definitions are in the full report.',
  ].map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p>The full report, with every table, chart and finding:</p>${cmdBlock('bun scripts/balance.ts report')}<p class="notes">It writes ${esc(full)} (one page, built as you scroll), report.json and one CSV per table.</p>`);

  const used = allKinds.map((k) => primary(b, k)).filter((r): r is BenchmarkResult => !!r);
  const search = `Balance summary of the BFG tower defence: ${b.results.length} benchmarks and ${b.runs.toLocaleString('en-GB')} runs of the game's own fight on the configuration ${b.config?.id ?? 'none'}. ${hs[0] ? hs[0].text : ''}`.slice(0, 590);
  const sub = `${b.meta.date ? `${esc(b.meta.date)} · ` : ''}configuration ${esc(b.config?.id ?? 'none')} · engine ${esc(b.engines.join(', ') || 'not given')} · ${used.length} results shown of ${b.results.length}`;
  return page(title, sub, nav, parts.join('\n'), search);
}

/** Serious and look findings in full, a few per check (the rest named); the notes as counts per check. */
function findingsShort(b: ReportBundle, full: string): string {
  if (!b.findings) return '<p class="missingline">Not in this summary: no findings file was given.</p>';
  const F = b.findings;
  const title = new Map(F.rules.map((r) => [r.rule, r.title]));
  const list = [...F.list].sort((x, y) => severityRank(x.severity) - severityRank(y.severity) || (x.id < y.id ? -1 : 1));
  const out: string[] = [`<p class="notes">Severity words are FINDINGS': ${['serious', 'look', 'note'].map((s) => `${sevBadge(s)} ${esc(SEV_TEXT[s])}`).join('; ')}.</p>`];
  const PER = 3;
  for (const sev of ['serious', 'look']) {
    const fs = list.filter((f) => f.severity === sev);
    if (!fs.length) continue;
    const by = new Map<string, ReportFinding[]>();
    for (const f of fs) by.set(f.rule ?? 'other', [...(by.get(f.rule ?? 'other') ?? []), f]);
    const head = `<h3>${sevBadge(sev)} ${fs.length} finding${fs.length === 1 ? '' : 's'}</h3>`;
    const body = [...by].sort((x, y) => y[1].length - x[1].length).map(([rule, xs]) => `<h4 class="rule"><b>${xs.length}</b> ${esc(title.get(rule) ?? rule)} <code class="meta">${esc(rule)}</code></h4>${findingBlock(xs[0], 3, 1)}${xs.length > 1 ? fold(`Show ${Math.min(PER, xs.length) - 1} more of this check`, xs.slice(1, PER).map((x) => findingBlock(x, 3, 1)).join('')) : ''}${xs.length > PER ? `<p class="notes">${xs.length - PER} more of this check are in the full report.</p>` : ''}`).join('');
    // The serious findings are read first; the look findings fold away on a phone.
    out.push(sev === 'serious' ? head + body : head + fold(`Show the ${fs.length} look finding${fs.length === 1 ? '' : 's'} (${by.size} check${by.size === 1 ? '' : 's'})`, body));
  }
  const notes = list.filter((f) => f.severity === 'note');
  if (notes.length) {
    const by = new Map<string, number>();
    for (const f of notes) by.set(f.rule ?? 'other', (by.get(f.rule ?? 'other') ?? 0) + 1);
    out.push(`<h3>${sevBadge('note')} ${notes.length} notes, by check</h3>${fold(`Show the counts per check (${by.size})`, `<ul class="tight">${[...by].sort((x, y) => y[1] - x[1]).map(([r, k]) => `<li><b>${k}</b> ${esc(title.get(r) ?? r)} <code class="meta">${esc(r)}</code></li>`).join('')}</ul>`)}<p class="notes">Every note is in the full report (${esc(full)}).</p>`);
  }
  if (!list.length) out.push('<p class="missingline">The findings file lists no finding.</p>');
  return out.join('');
}

// The Masteries page: every mastery a machine can run, shown from the game's data. The overview (a card per lane
// in lane order), a lane's own view (#<lane id>: its module on the machine in each frame, its core grades with the
// real figures of a one-mastery machine at each grade, its ability paths with what each tier changes, its pairs),
// a compare view (#compare=a,b&grade=3) and a search. Texts are static and show at once; the figures come from the
// game's sandbox (numbers.ts), which is loaded after the first paint.
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { MACHINE_ART } from '../../mastery/art';
import type { MasteryId } from '../../mastery/contract';
import { LaneGlyph, PathGlyph } from '../../mastery/glyphs';
import { SiteNav } from '../shared/nav';
import { MACHINE_BASE, SITE_ROOT, buildInfo } from './config';
import {
  KIND_LABEL, anchorOf, hashOf, pageData, parseHash, search,
  type GradeRow, type LaneData, type PageData, type PathRow, type Route, type TierRow,
} from './data';
import type * as Numbers from './numbers';

// ---------------------------------------------------------------------------------------------------------
// state

const DATA: PageData = pageData();
const route = signal<Route>(readRoute());
/** The sandbox module once it has loaded (after the first paint). */
const nums = signal<typeof Numbers | null>(null);
/** Bumped whenever a lane's figures have been computed, so the views that wait for them render again. */
const tick = signal(0);
const failed = signal(false);

function readRoute(): Route {
  try { return parseHash(location.hash, DATA); } catch { return { kind: 'overview' }; }
}

/** Loads the sandbox after the page has painted. */
export function loadNumbers(): void {
  const go = (): void => {
    import('./numbers').then((m) => { nums.value = m; }).catch(() => { failed.value = true; });
  };
  requestAnimationFrame(() => setTimeout(go, 0));
}

const pending = new Set<string>();
/** Runs `work` (which fills a cache in numbers.ts) after this frame, once per key, then renders again. */
function later(key: string, work: () => void): void {
  if (pending.has(key)) return;
  pending.add(key);
  setTimeout(() => {
    try { work(); } catch (e) { console.error(e); failed.value = true; }
    tick.value++;
  }, 16);
}
const done = new Set<string>();
/** A lane's ladder (sheets of a one-mastery machine at every grade), or null while it is being computed. */
function useLadder(lane: MasteryId): Numbers.Rung[] | null {
  void tick.value;
  const n = nums.value;
  if (!n) return null;
  if (done.has('L' + lane)) return n.ladder(DATA, lane);
  later('L' + lane, () => { n.ladder(DATA, lane); done.add('L' + lane); });
  return null;
}
/** A lane's tier offers, path by path, or null while they are computed. */
function useOffers(lane: MasteryId): (Numbers.Diff | null)[][] | null {
  void tick.value;
  const n = nums.value;
  if (!n) return null;
  const all = (): (Numbers.Diff | null)[][] => DATA.lane[lane].paths.map((p, pi) => p.tiers.map((_, ti) => {
    const o = n.tierOffer(DATA, lane, pi, ti);
    return o ? n.diff(o) : null;
  }));
  if (done.has('O' + lane)) return all();
  if (!done.has('L' + lane)) return null; // the ladder first: it is on screen first
  later('O' + lane, () => { all(); done.add('O' + lane); });
  return null;
}

function go(r: Route): void {
  const h = hashOf(r);
  if (location.hash !== h && !(h === '#' && !location.hash)) location.hash = h;
  else route.value = r;
}

// ---------------------------------------------------------------------------------------------------------
// small parts

const frames = MACHINE_ART.frames;
const lastFrame = Math.max(0, frames.length - 1);

/** The machine in one frame with this lane's module on it (the game's layered pictures). */
function MachinePic({ lane, frame, size, eager }: { lane: MasteryId; frame: number; size: number; eager?: boolean }): JSX.Element {
  const [bad, setBad] = useState(false);
  const f = frames[Math.max(0, Math.min(frames.length - 1, frame))];
  const l = DATA.lane[lane];
  if (!MACHINE_ART.available || bad || !f) {
    return <span class="ms-pic ms-pic-glyph" style={{ width: size + 'px', height: size + 'px', '--rc': l.colour }}><LaneGlyph id={lane} size={Math.round(size * 0.5)} /></span>;
  }
  const dir = `${MACHINE_BASE}/${f}`;
  return (
    <span class="ms-pic" style={{ width: size + 'px', height: size + 'px', '--rc': l.colour }} role="img" aria-label={`${l.title} on the ${DATA.ages[frame]?.frame ?? f}`}>
      <span class="ms-pic-in">
        <img src={`${dir}/chassis.webp`} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} onError={() => setBad(true)} />
        <img src={`${dir}/${lane}.webp`} alt="" width={size} height={size} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false}
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
      </span>
    </span>
  );
}

const pts = (n: number): string => (n === 1 ? '1 point' : `${n} points`);
const kindClass = (k: string): string => 'ms-kind ms-kind-' + k;

function Shaping(): JSX.Element {
  return <p class="ms-shaping">Masteries are still being shaped: their types and combinations are being rethought, so names, grades and numbers here will change with the game.</p>;
}

// ---------------------------------------------------------------------------------------------------------
// search

function Search({ autofocus }: { autofocus?: boolean }): JSX.Element {
  const [q, setQ] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (autofocus) ref.current?.focus(); }, [autofocus]);
  const hits = useMemo(() => search(DATA, q, 30), [q]);
  const what: Record<string, string> = { lane: 'Mastery', grade: 'Grade', path: 'Path', tier: 'Tier', pair: 'Pair' };
  return (
    <div class="ms-search">
      <label class="s-sr" for="ms-q">Search the masteries</label>
      <input id="ms-q" ref={ref} type="search" placeholder="Search names, lines and rules" value={q} autocomplete="off" enterkeyhint="search"
        onInput={(e) => setQ((e.currentTarget as HTMLInputElement).value)} />
      {q.trim().length >= 2 && (
        <ul class="ms-hits" aria-live="polite">
          {hits.length === 0 && <li class="ms-hit-none">Nothing found.</li>}
          {hits.map((h) => {
            const l = DATA.lane[h.lane];
            return (
              <li key={h.lane + h.anchor + h.title}>
                <a href={'#' + h.lane} style={{ '--rc': l.colour }} onClick={(e) => { e.preventDefault(); setQ(''); goAnchor(h.lane, h.anchor); }}>
                  <LaneGlyph id={h.lane} size={18} />
                  <span class="ms-hit-t"><b>{h.title}</b><small>{what[h.what]} · {h.text}</small></span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
function goAnchor(lane: MasteryId, anchor: string): void {
  go({ kind: 'lane', lane });
  const find = (n: number): void => {
    const el = anchor === 'top' ? document.getElementById('ms-top') : document.getElementById(anchor);
    if (el) {
      el.scrollIntoView({ block: 'start' });
      if (el.tagName === 'DETAILS') (el as HTMLDetailsElement).open = true;
      el.classList.add('ms-flash');
      setTimeout(() => el.classList.remove('ms-flash'), 1600);
    } else if (n > 0) setTimeout(() => find(n - 1), 50);
  };
  setTimeout(() => find(10), 30);
}

// ---------------------------------------------------------------------------------------------------------
// overview

function Overview(): JSX.Element {
  const n = DATA.lanes.length;
  return (
    <>
      <header class="ms-hero">
        <div class="s-wrap">
          <span class="s-kick">The machine's augments</span>
          <h1 class="ms-h1">Masteries</h1>
          <p class="ms-lead">
            One machine, {n} masteries. Each one bolts a module onto the machine and grows through {DATA.gradeCount} core grades and its ability paths.
            A machine runs at most {DATA.maxLanes} of them, and every pair has its own combination.
          </p>
          <Shaping />
          <Search />
        </div>
      </header>
      <section class="s-wrap ms-ov-sec" aria-label="All masteries">
        <ul class="ms-ov">
          {DATA.lanes.map((l) => (
            <li key={l.id}>
              <a class="ms-card" href={'#' + l.id} style={{ '--rc': l.colour }}>
                <MachinePic lane={l.id} frame={lastFrame} size={132} eager={l.index < 4} />
                <span class="ms-card-txt">
                  <span class="ms-card-top"><LaneGlyph id={l.id} size={20} /><b class="ms-card-name">{l.title}</b><span class={kindClass(l.kind)}>{KIND_LABEL[l.kind]}</span></span>
                  <span class="ms-card-line">{l.installs}</span>
                  <span class="ms-card-meta">{l.grades.length} grades · {l.paths.length} paths · {l.tierCount} tiers · {pts(l.cost)} in all</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <div class="ms-ov-foot">
          {DATA.lanes.length > 1 && <a class="s-btn" href={hashOf({ kind: 'compare', a: DATA.lanes[0].id, b: DATA.lanes[1].id, grade: Math.min(2, DATA.gradeCount - 1) })}>Compare two masteries</a>}
          <a class="s-btn" href={SITE_ROOT + 'tree/'}>Open the tree</a>
        </div>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// the lane bar (sticky): all masteries, one tap each

function LaneBar({ current }: { current: MasteryId | null }): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector('.on') as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [current]);
  return (
    <nav class="ms-bar" aria-label="Masteries">
      <div class="ms-bar-in" ref={ref}>
        <a class="ms-bar-a" href="#">All</a>
        {DATA.lanes.map((l) => (
          <a key={l.id} class={'ms-bar-a' + (l.id === current ? ' on' : '')} href={'#' + l.id} style={{ '--rc': l.colour }} aria-current={l.id === current ? 'page' : undefined}>
            <LaneGlyph id={l.id} size={18} /><span>{l.title}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

// ---------------------------------------------------------------------------------------------------------
// a mastery's own view

function LaneView({ lane }: { lane: MasteryId }): JSX.Element {
  const l = DATA.lane[lane];
  const i = l.index;
  const prev = DATA.lanes[(i - 1 + DATA.lanes.length) % DATA.lanes.length];
  const next = DATA.lanes[(i + 1) % DATA.lanes.length];
  const other = DATA.lanes.find((x) => x.id !== lane) ?? l;
  return (
    <article class="ms-lane" style={{ '--rc': l.colour }}>
      <header class="ms-lhead" id="ms-top">
        <div class="s-wrap">
          <div class="ms-lhead-row">
            <span class="ms-lglyph"><LaneGlyph id={lane} size={30} /></span>
            <div class="ms-lhead-t">
              <span class="ms-lnum">Mastery {i + 1} of {DATA.lanes.length} <span class={kindClass(l.kind)}>{KIND_LABEL[l.kind]}</span></span>
              <h1 class="ms-h1">{l.title}</h1>
            </div>
          </div>
          <p class="ms-installs">{l.installs}</p>
          <div class="ms-frames">
            {DATA.ages.map((a, f) => (
              <figure key={a.id} class="ms-frame">
                <MachinePic lane={lane} frame={f} size={150} eager />
                <figcaption>{a.frame}<small>{a.name}</small></figcaption>
              </figure>
            ))}
          </div>
          <p class="ms-facts">
            {l.grades.length} core grades · {l.paths.length} ability paths, {l.tierCount} tiers · the whole lane costs {pts(l.cost)}; a machine has at most {DATA.pointCap}.
          </p>
          <PrevNext prev={prev} next={next} />
        </div>
      </header>
      <Ladder l={l} />
      <Paths l={l} />
      <Partners l={l} />
      <section class="ms-sec">
        <div class="s-wrap ms-end">
          <a class="s-btn" href={hashOf({ kind: 'compare', a: lane, b: other.id, grade: Math.min(2, DATA.gradeCount - 1) })}>Compare {l.title} with…</a>
          <a class="s-btn" href={`${SITE_ROOT}tree/#${l.code}`}>{l.title} in the tree</a>
          <PrevNext prev={prev} next={next} />
        </div>
      </section>
    </article>
  );
}

function PrevNext({ prev, next }: { prev: LaneData; next: LaneData }): JSX.Element | null {
  if (prev.id === next.id && prev.id === DATA.lanes[0]?.id && DATA.lanes.length < 2) return null;
  return (
    <div class="ms-pn">
      <a class="ms-pn-a" href={'#' + prev.id} style={{ '--rc': prev.colour }}><span aria-hidden="true">‹</span><LaneGlyph id={prev.id} size={16} /><span>{prev.title}</span></a>
      <a class="ms-pn-a ms-pn-next" href={'#' + next.id} style={{ '--rc': next.colour }}><span>{next.title}</span><LaneGlyph id={next.id} size={16} /><span aria-hidden="true">›</span></a>
    </div>
  );
}

// ---------- the core grades

function Ladder({ l }: { l: LaneData }): JSX.Element {
  const rungs = useLadder(l.id);
  const n = nums.value;
  const figs = rungs && n ? n.figures(rungs, l.id) : null;
  const moving = figs?.filter((f) => new Set(f.texts).size > 1) ?? [];
  const steady = figs?.filter((f) => new Set(f.texts).size === 1) ?? [];
  const main = moving[0] ?? null;
  const max = main ? Math.max(...main.values.map((v) => (v !== null && Number.isFinite(v) ? v : 0)), 0) : 0;
  return (
    <section class="ms-sec" aria-labelledby={`h-core-${l.id}`}>
      <div class="s-wrap">
        <span class="s-kick">Grade by grade</span>
        <h2 class="ms-h2" id={`h-core-${l.id}`}>Core grades</h2>
        <p class="ms-note">
          Each grade is a core node of the lane. The figures are a real machine running {l.title} alone, built by the game's own simulation:
          the cheapest one that has the grade (its level equals the points spent), on an empty board.
        </p>
        <ol class="ms-ladder">
          {l.grades.map((g, i) => (
            <GradeItem key={g.node} l={l} g={g} rung={rungs?.[i] ?? null} figs={moving} i={i} main={main} max={max} />
          ))}
        </ol>
        {steady.length > 0 && (
          <p class="ms-steady">At every grade: {steady.map((f, k) => <span key={f.label}>{k > 0 && ' · '}{f.label} <b>{f.texts[0]}</b></span>)}</p>
        )}
        {!rungs && <Wait what="the figures" />}
        {rungs && moving.length > 1 && <FigureTable l={l} figs={moving} rungs={rungs} />}
      </div>
    </section>
  );
}

function GradeItem({ l, g, rung, figs, i, main, max }: { l: LaneData; g: GradeRow; rung: Numbers.Rung | null; figs: Numbers.Figure[]; i: number; main: Numbers.Figure | null; max: number }): JSX.Element {
  const v = main?.values[i] ?? null;
  const w = v !== null && max > 0 && Number.isFinite(v) ? Math.max(3, (v / max) * 100) : 0;
  return (
    <li class="ms-grade" id={anchorOf.grade(l.id, g.grade)}>
      <span class="ms-gnum">{g.numeral}</span>
      <div class="ms-gbody">
        <div class="ms-gtop">
          <b class="ms-gname">{g.name}</b>
          <span class="ms-age" data-age={g.age}>{g.ageName}</span>
          <span class="ms-cost">{g.costSecond !== null ? `${pts(g.cost)} (${g.costSecond} as a second mastery)` : `+${pts(g.cost)}`}</span>
        </div>
        <p class="ms-gline">{g.line}</p>
        {rung && main && (
          <div class="ms-gfig">
            <span class="ms-barl"><b class="s-num">{main.texts[i]}</b> {main.label.toLowerCase()}</span>
            <div class="ms-bar-row" aria-hidden="true"><span class="ms-barv" style={{ width: w + '%' }} /></div>
            <span class="ms-chips">
              <span class="ms-chip">Level {rung.level}</span>
              {figs.slice(1, 4).map((f) => f.texts[i] !== null && <span key={f.label} class="ms-chip">{f.label} <b>{f.texts[i]}</b></span>)}
            </span>
          </div>
        )}
      </div>
    </li>
  );
}

function FigureTable({ l, figs, rungs }: { l: LaneData; figs: Numbers.Figure[]; rungs: Numbers.Rung[] }): JSX.Element {
  return (
    <details class="ms-table-d">
      <summary>Every figure at every grade</summary>
      <div class="ms-table-w">
        <table class="ms-table">
          <thead><tr><th scope="col">Grade</th><th scope="col">Level</th>{figs.map((f) => <th key={f.label} scope="col" title={f.note}>{f.label}</th>)}</tr></thead>
          <tbody>
            {rungs.map((r, i) => (
              <tr key={r.grade}>
                <th scope="row">{l.grades[i]?.numeral}</th>
                <td>{r.level}</td>
                {figs.map((f) => <td key={f.label}>{f.texts[i] ?? '–'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function Wait({ what }: { what: string }): JSX.Element {
  return <p class="ms-wait">{failed.value ? `The simulation could not run here, so ${what} are missing.` : `The simulation is building the machines for ${what}…`}</p>;
}

// ---------- the ability paths

function Paths({ l }: { l: LaneData }): JSX.Element {
  const offers = useOffers(l.id);
  // grade columns the paths use, first to last
  const cols = l.paths.flatMap((p) => p.tiers.map((t) => t.column));
  const first = cols.length ? Math.min(...cols) : 0;
  const last = cols.length ? Math.max(...cols) : 0;
  return (
    <section class="ms-sec" aria-labelledby={`h-paths-${l.id}`}>
      <div class="s-wrap">
        <span class="s-kick">Abilities</span>
        <h2 class="ms-h2" id={`h-paths-${l.id}`}>{l.paths.length === 1 ? 'Its ability path' : `Its ${l.paths.length} ability paths`}</h2>
        <p class="ms-note">
          Each path is a branch of the lane; a tier needs the tier before it and the core grade of its column. "What it changes" is the game's own
          before and after for the machine at that grade.
        </p>
        {l.paths.map((p, pi) => <PathBlock key={p.id} l={l} p={p} diffs={offers?.[pi] ?? null} first={first} last={last} />)}
      </div>
    </section>
  );
}

function PathBlock({ l, p, diffs, first, last }: { l: LaneData; p: PathRow; diffs: (Numbers.Diff | null)[] | null; first: number; last: number }): JSX.Element {
  return (
    <div class="ms-path" id={anchorOf.path(p.id)} style={{ '--pt': p.tint }}>
      <div class="ms-path-head">
        <span class="ms-path-g"><PathGlyph id={p.id} size={22} /></span>
        <div><h3 class="ms-h3">{p.name}</h3><p class="ms-path-id">{p.identity}</p></div>
      </div>
      <ol class="ms-tiers" style={{ '--cols': String(last - first + 1) }}>
        {p.tiers.map((t, ti) => <TierCard key={t.node} l={l} t={t} diff={diffs ? diffs[ti] ?? null : undefined} col={t.column - first + 1} />)}
      </ol>
    </div>
  );
}

function TierCard({ l, t, diff, col }: { l: LaneData; t: TierRow; diff: Numbers.Diff | null | undefined; col: number }): JSX.Element {
  const g = l.grades[t.column];
  return (
    <li class={'ms-tier' + (t.showpiece ? ' is-show' : '')} id={anchorOf.tier(t.tierId)} style={{ gridColumn: String(col) }}>
      <div class="ms-ttop">
        <span class="ms-tcol" title={`Needs ${l.title} ${g?.numeral ?? ''}`}>{g?.numeral ?? t.column + 1}</span>
        <b class="ms-tname">{t.name}</b>
        <span class="ms-cost">{pts(t.cost)}</span>
      </div>
      <p class="ms-tline">{t.line}</p>
      {t.tradeoff && <p class="ms-trade"><span>Trade-off</span> {t.tradeoff}</p>}
      <Changes diff={diff} level={l} t={t} />
      {t.rule && (
        <details class="ms-rule"><summary>Full rule</summary><p>{t.rule}</p></details>
      )}
    </li>
  );
}

function Changes({ diff, level: l, t }: { diff: Numbers.Diff | null | undefined; level: LaneData; t: TierRow }): JSX.Element {
  if (diff === undefined) return <p class="ms-chg-wait">{failed.value ? 'No figures: the simulation could not run.' : 'What it changes: being worked out…'}</p>;
  if (diff === null) return <p class="ms-chg-wait">The game has no figures for it.</p>;
  const names = new Set(diff.effects.map((e) => e.name));
  const lines = diff.changes.filter((c) => !(c.before === null && names.has(c.label)));
  // the tier's own effect repeats its card line: show only what the sheet adds (its numbers)
  const effects = diff.effects.map((e) => {
    const own = e.name === t.name && e.text.startsWith(t.line);
    const rest = own ? e.text.slice(t.line.length).trim().replace(/^\((.*)\)$/, '$1') : e.text;
    return { key: e.name, name: own ? 'On the sheet' : e.name, text: rest };
  }).filter((e) => e.text);
  const g = l.grades[t.column];
  return (
    <div class="ms-chg">
      <span class="ms-chg-h">What it changes <small>on {l.title} {g?.numeral}</small></span>
      {lines.length === 0 && effects.length === 0 && <span class="ms-chg-none">Nothing the sheet shows for a machine alone on the board.</span>}
      {lines.length > 0 && (
        <ul>
          {lines.map((c) => (
            <li key={c.section + c.key} class={'is-' + c.dir}>
              <span>{c.label}</span>
              <span class="s-num">{c.before !== null && <s>{c.before}</s>}{c.before !== null && ' → '}<b>{c.after ?? 'gone'}</b></span>
            </li>
          ))}
        </ul>
      )}
      {effects.map((e) => <p key={e.key} class="ms-eff"><b>{e.name}</b> {e.text}</p>)}
    </div>
  );
}

// ---------- the pairs

function Partners({ l }: { l: LaneData }): JSX.Element {
  const anyDraft = l.partners.some((p) => p.named);
  return (
    <section class="ms-sec" aria-labelledby={`h-pairs-${l.id}`}>
      <div class="s-wrap">
        <span class="s-kick">Pairs with</span>
        <h2 class="ms-h2" id={`h-pairs-${l.id}`}>{l.partners.length === 1 ? 'Its partner' : `Its ${l.partners.length} partners`}</h2>
        <p class="ms-note">
          A machine runs at most {DATA.maxLanes} masteries; every pair of two has its own combination nodes.
          {anyDraft && <> <span class="ms-draft">First draft</span> The pairs' names and lines are a first draft.</>}
        </p>
        <ul class="ms-pairs">
          {l.partners.map((p) => (
            <li key={p.key} id={anchorOf.pair(p.key)} class="ms-pair" style={{ '--oc': p.colour }}>
              <div class="ms-pair-top">
                <LaneGlyph id={l.id} size={16} /><span class="ms-plus">+</span><LaneGlyph id={p.lane} size={16} />
                <a class="ms-pair-with" href={'#' + p.lane}>{p.title}</a>
              </div>
              <b class="ms-pair-name">{p.name}</b>
              {p.line && <p class="ms-pair-line">{p.line}</p>}
              {p.nodes.length > 0 && (
                <p class="ms-pair-nodes">{p.nodes.map((n, k) => <span key={n.name}>{k > 0 && ' · '}<span class="ms-tcol sm">{l.grades[n.column]?.numeral ?? n.column + 1}</span> {n.name}</span>)}</p>
              )}
              <a class="ms-pair-link" href={`${SITE_ROOT}combinations/#${encodeURIComponent(p.key)}`}>Combinations of {p.name} ›</a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// compare

interface CmpRow { label: string; a: string | null; b: string | null; va: number | null; vb: number | null; better: string; win: 0 | 1 | 2 }
/** The two sheets as rows by label: the headline, then each lane's own lines; the better figure is marked. */
function compareRows(n: typeof Numbers, x: Numbers.Rung | undefined, y: Numbers.Rung | undefined, a: MasteryId, b: MasteryId): CmpRow[] | null {
  if (!x || !y) return null;
  const out: CmpRow[] = [];
  const idx = new Map<string, CmpRow>();
  const put = (r: Numbers.Rung, m: MasteryId, side: 'a' | 'b'): void => {
    for (const s of [...r.sheet.headline, ...(n.laneSection(r.sheet, m)?.lines ?? [])]) {
      if (s.key === 'pointsLeft') continue;
      let row = idx.get(s.label);
      if (!row) { row = { label: s.label, a: null, b: null, va: null, vb: null, better: s.better, win: 0 }; idx.set(s.label, row); out.push(row); }
      if (side === 'a' && row.a === null) { row.a = s.text; row.va = s.value; }
      if (side === 'b' && row.b === null) { row.b = s.text; row.vb = s.value; }
    }
  };
  put(x, a, 'a');
  put(y, b, 'b');
  for (const r of out) {
    if (r.va === null || r.vb === null || r.va === r.vb || r.better === 'none' || r.label === 'Level') continue;
    r.win = (r.better === 'lower' ? r.va < r.vb : r.va > r.vb) ? 1 : 2;
  }
  return out;
}

function Compare({ a, b, grade }: { a: MasteryId; b: MasteryId; grade: number }): JSX.Element {
  const ra = useLadder(a);
  const rb = useLadder(b);
  const n = nums.value;
  const set = (p: Partial<{ a: MasteryId; b: MasteryId; grade: number }>): void => go({ kind: 'compare', a, b, grade, ...p });
  const la = DATA.lane[a], lb = DATA.lane[b];
  const rows = useMemo(() => (n && ra && rb ? compareRows(n, ra[grade], rb[grade], a, b) : null), [n, ra, rb, a, b, grade]);
  const g = la.grades[grade] ?? lb.grades[grade];
  return (
    <section class="ms-sec ms-cmp">
      <div class="s-wrap">
        <span class="s-kick">Side by side</span>
        <h1 class="ms-h1">Compare</h1>
        <p class="ms-note">Two one-mastery machines at the same grade, each the cheapest that has it, with the game's own sheets.</p>
        <div class="ms-cmp-pick">
          <label><span class="s-lbl">First</span>
            <select value={a} onChange={(e) => set({ a: (e.currentTarget as HTMLSelectElement).value as MasteryId })}>
              {DATA.lanes.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
          </label>
          <label><span class="s-lbl">Second</span>
            <select value={b} onChange={(e) => set({ b: (e.currentTarget as HTMLSelectElement).value as MasteryId })}>
              {DATA.lanes.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
            </select>
          </label>
        </div>
        <div class="ms-seg" role="group" aria-label="Grade">
          {Array.from({ length: DATA.gradeCount }, (_, k) => (
            <button key={k} type="button" class={'ms-seg-b' + (k === grade ? ' on' : '')} aria-pressed={k === grade} onClick={() => set({ grade: k })}>
              {la.grades[k]?.numeral ?? lb.grades[k]?.numeral ?? k + 1}
            </button>
          ))}
        </div>
        {g && <p class="ms-cmp-age">Grade {g.numeral}: {g.ageName}</p>}
        <div class="ms-cmp-heads">
          {[la, lb].map((l) => (
            <a key={l.id} class="ms-cmp-head" href={'#' + l.id} style={{ '--rc': l.colour }}>
              <MachinePic lane={l.id} frame={Math.min(lastFrame, l.grades[grade]?.age ?? 0)} size={104} eager />
              <span><span class="ms-card-top"><LaneGlyph id={l.id} size={16} /><b>{l.title} {l.grades[grade]?.numeral}</b></span><small>{l.grades[grade]?.name}</small></span>
            </a>
          ))}
        </div>
        {!rows && <Wait what="both sheets" />}
        {rows && (
          <table class="ms-table ms-cmp-t">
            <thead><tr><th scope="col"><span class="s-sr">Line</span></th><th scope="col" style={{ color: la.colour }}>{la.title}</th><th scope="col" style={{ color: lb.colour }}>{lb.title}</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td class={r.win === 1 ? 'win' : ''}>{r.a ?? '–'}</td>
                  <td class={r.win === 2 ? 'win' : ''}>{r.b ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// the page

export function MasteriesPage(): JSX.Element {
  useEffect(() => {
    const on = (): void => {
      const r = readRoute();
      const before = route.value;
      route.value = r;
      if (r.kind !== before.kind || (r.kind === 'lane' && before.kind === 'lane' && r.lane !== before.lane)) window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const r = route.value;
  const current = r.kind === 'lane' ? r.lane : null;
  useEffect(() => {
    const l = current ? DATA.lane[current] : null;
    document.title = (l ? `${l.title} · Masteries` : r.kind === 'compare' ? 'Compare · Masteries' : 'Masteries') + ' · Age of Defense';
  }, [current, r.kind]);
  const info = buildInfo();
  return (
    <>
      <SiteNav page="masteries" root={SITE_ROOT} />
      <main class="s-main ms">
        {r.kind !== 'overview' && <LaneBar current={current} />}
        {r.kind === 'overview' && <Overview />}
        {r.kind === 'lane' && <LaneView key={r.lane} lane={r.lane} />}
        {r.kind === 'compare' && <Compare a={r.a} b={r.b} grade={r.grade} />}
      </main>
      <footer class="s-foot">
        <div class="s-wrap">
          Every name, line, price and figure on this page is read from the game's data and its simulation{info ? <> (build {info.commit}, {info.date})</> : null}.
          Masteries are still being shaped.
        </div>
      </footer>
    </>
  );
}

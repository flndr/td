// Combination catalogue: the screens. One page: the head (title, count, the designers' favourites), a bar with the
// search and "Copy my picks", the eight masteries against the eight masteries as a triangle of 28 cells, the list
// below it (all pairs by mastery, one mastery's seven partners, or the search results), and a pair's card: a
// sheet on the phone, a side panel on wide screens. All texts about the game come from the design data.
import type { CSSProperties, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { MACHINE_ART } from '../mastery/art';
import { DEFAULT_MAX_LANES } from '../mastery/contract';
import { MASTERY_RULES } from '../mastery/data/rules';
import { ChevI, CloseI, CopyI, LaneGlyph, NextI } from '../mastery/glyphs';
import { TREE, encode, pairTrial } from '../mastery/model';
import {
  groupByMastery, ideaStar, markParts, pairStar, partnerIn, partnersOf, roman, tint,
  type Hit, type LaneView, type NodeView, type PairView,
} from './model';
import {
  CAT, FRAMES, copyPicks, frame, hitKeys, hits, lane, manualCopy, openKey, openPair, pickCount, query, stars, toast,
  toggleStar, wide, words,
} from './store';

type Css = CSSProperties;
/** Built for the website (VITE_SITE=1, at <site>/combinations/): links into the tree and the site's other pages. */
const SITE = !!import.meta.env.VITE_SITE;
/** Words that differ between the owner's review build (stars, picks to copy) and the public site, where a visitor
 *  reads the page: the combinations themselves are the same in both. */
const W = SITE
  ? { favs: 'Our favourites', fav: 'Our favourite', written: 'Named', draft: 'No name yet', ideas: 'Ideas for later' }
  : { favs: "Designers' favourites", fav: "Designers' favourite", written: 'Written', draft: 'First draft, no name yet', ideas: 'More ideas, not built yet' };
/** The tree page with a machine that runs this pair (the same machine as the tree's own "Try it"), or null. */
export function treeLinkFor(key: string): string | null {
  const p = TREE.pair[key];
  return p ? `../tree/#${encode(pairTrial(p))}` : null;
}
const pairCss = (p: PairView): Css => ({
  '--a': p.a.colour, '--b': p.b.colour,
  '--at': tint(p.a.colour, 0.15), '--bt': tint(p.b.colour, 0.15),
  '--as': tint(p.a.colour, 0.5), '--bs': tint(p.b.colour, 0.5),
  '--ah': tint(p.a.colour, 0.24), '--bh': tint(p.b.colour, 0.24),
});
const laneCss = (l: LaneView): Css => ({ '--c': l.colour, '--ct': tint(l.colour, 0.13), '--cs': tint(l.colour, 0.45) });

/** What stands where a hybrid's name would: the name, or how far the pair is. */
const nameOf = (p: PairView): string => (p.named ? p.title : p.status === 'empty' ? 'Being designed' : 'No name yet');
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/* ---------- small parts ---------- */
function StarI({ on, size = 20 }: { on: boolean; size?: number }): JSX.Element {
  return (
    <svg class="cb-ic" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M10 2.4L12.2 7.3L17.6 7.8L13.5 11.3L14.8 16.6L10 13.8L5.2 16.6L6.5 11.3L2.4 7.8L7.8 7.3Z"
        fill={on ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" />
    </svg>
  );
}
function SearchI(): JSX.Element {
  return (
    <svg class="cb-ic" width="18" height="18" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <circle cx="8.6" cy="8.6" r="5.4" fill="none" stroke="currentColor" stroke-width="2" />
      <path d="M12.8 12.8L17.2 17.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
    </svg>
  );
}

/** A pair's mark, a coupling in its two lanes' colours: filled when written, hollow for a first draft, a dashed
 *  socket while the pair is being designed. */
function Mark({ pair, size = 22 }: { pair: PairView; size?: number }): JSX.Element {
  const L = 'M12 2.2L3.5 7.1V16.9L12 21.8Z', R = 'M12 2.2L20.5 7.1V16.9L12 21.8Z';
  return (
    <svg class={`cb-mark is-${pair.status}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" style={{ '--a': pair.a.colour, '--b': pair.b.colour }}>
      {pair.status === 'empty'
        ? <path d="M12 4.6L18.4 8.3V15.7L12 19.4L5.6 15.7V8.3Z" class="cb-mark-socket" />
        : <g><path d={L} class="cb-mark-a" /><path d={R} class="cb-mark-b" />{pair.status === 'written' && <path d="M12 2.2V21.8" class="cb-mark-seam" />}</g>}
    </svg>
  );
}

function StarBtn({ id, what, class: cls }: { id: string; what: string; class?: string }): JSX.Element {
  const on = stars.value.has(id);
  return (
    <button type="button" class={'cb-star' + (on ? ' is-on' : '') + (cls ? ' ' + cls : '')} aria-pressed={on}
      aria-label={(on ? 'Remove the star from ' : 'Star ') + what} onClick={(e) => { e.stopPropagation(); toggleStar(id); }}>
      <StarI on={on} />
    </button>
  );
}

/** A text with the search words marked. */
function Marked({ text }: { text: string }): JSX.Element {
  const w = words.value;
  if (!w.length) return <>{text}</>;
  return <>{markParts(text, w).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))}</>;
}

function show(key: string): void { openKey.value = key; }
function close(): void { openKey.value = null; }

/** Phone: brings the list up under the bar. */
function listToTop(smooth: boolean): void {
  if (wide.value) return;
  requestAnimationFrame(() => {
    const list = document.getElementById('cb-list');
    const top = document.querySelector('.cb-top');
    if (!list) return;
    const bar = document.getElementById('site-nav'); // the site's menu bar stands above the page's own (site build)
    const y = Math.max(0, list.getBoundingClientRect().top + window.scrollY - (top instanceof HTMLElement && getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0) - (bar ? bar.offsetHeight : 0) + 4);
    try { window.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' }); } catch { window.scrollTo(0, y); }
  });
}
/** Picks a mastery (again: all). On the phone the list below then comes up under the bar, so one tap answers
 *  "what can I do with this one?". */
function pickLane(id: string): void {
  const next = lane.value === id ? null : id;
  lane.value = next;
  if (next) listToTop(true);
}
/** The search word. On the phone the results stand right under the bar (the keyboard takes the rest). */
function search(text: string): void {
  query.value = text;
  if (text.trim()) listToTop(false);
}

/* ---------- head ---------- */
function Intro(): JSX.Element {
  const most = MASTERY_RULES.maxLanes ?? DEFAULT_MAX_LANES;
  const notes = [
    CAT.drafts ? `${plural(CAT.drafts, 'first draft', 'first drafts')} without a name` : '',
    CAT.empty ? `${CAT.empty} being designed` : '',
  ].filter(Boolean);
  return (
    <header class="cb-intro">
      <span class="cb-kick">Age of Defense · {MASTERY_RULES.machine.name} mastery</span>
      <h1>Combinations</h1>
      <p class="cb-intro-line">A machine runs {most === 1 ? 'one mastery' : `at most ${most === 2 ? 'two' : most} masteries`}; every pair fuses into something of its own.</p>
      <p class="cb-draft" role="note"><b>First draft</b> The masteries and their combinations are being reworked right now: names, numbers and whole pairs will still change.</p>
      {SITE && (
        <nav class="cb-site-links" aria-label="More about the machine">
          <a href="../tree/">Try the tree</a>
          <a href="../masteries/">Masteries</a>
          <a href="../machine/">The machine</a>
        </nav>
      )}
      <div class="cb-count">
        {SITE
          ? <p class="cb-count-text"><b class="cb-num">{CAT.total}</b> pairs of {CAT.lanes.length} masteries, each with its own combination nodes{notes.length > 0 && <span>{notes.join(' · ')}</span>}</p>
          : <p class="cb-count-text"><b class="cb-num">{CAT.written}</b> of {CAT.total} pairs written{notes.length > 0 && <span>{notes.join(' · ')}</span>}</p>}
        {!SITE && <div class="cb-meter" aria-hidden="true">
          {CAT.pairs.slice().sort((p, q) => rankOf(p) - rankOf(q)).map((p) => <i key={p.key} class={`is-${p.status}`} />)}
        </div>}
      </div>
    </header>
  );
}
/** The designers' favourites as a short strip: under the head on the phone (under the triangle on a short one, so
 *  that the triangle is seen at once), in the triangle's free corner on wide screens. */
function Favourites(): JSX.Element | null {
  if (!CAT.favourites.length) return null;
  return (
    <div class="cb-favs">
      <span class="cb-lbl">{W.favs}</span>
      <div class="cb-favs-row">
        {CAT.favourites.map((p) => (
          <button type="button" key={p.key} class={'cb-fav' + (openKey.value === p.key ? ' is-sel' : '')} style={pairCss(p)} onClick={() => show(p.key)}>
            <Mark pair={p} size={20} />
            <span><b>{p.title}</b><small>{p.lanes}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}
const rankOf = (p: PairView): number => (p.status === 'written' ? 0 : p.status === 'draft' ? 1 : 2);

function Bar(): JSX.Element {
  const n = pickCount.value;
  return (
    <div class="cb-top">
      <div class="cb-bar">
        <label class="cb-search">
          <SearchI />
          <input type="search" value={query.value} placeholder={wide.value ? 'Search a word: freeze, gold, chain' : 'Search a word'} aria-label="Search names, lines, rules and ideas"
            autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck={false} enterkeyhint="search"
            onInput={(e) => search((e.currentTarget as HTMLInputElement).value)}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }} />
          {query.value !== '' && <button type="button" class="cb-search-x" aria-label="Clear the search" onClick={() => { query.value = ''; }}><CloseI size={16} /></button>}
        </label>
        {!SITE && (
          <button type="button" class={'cb-picks' + (n ? ' has-picks' : '')} onClick={() => { void copyPicks(); }} aria-label={`Copy my picks (${n})`}>
            <CopyI size={18} /><span>Copy my picks</span><b class="cb-num">{n}</b>
          </button>
        )}
      </div>
      <nav class="cb-rail" aria-label="Pick a mastery">
        {CAT.lanes.map((l) => (
          <button type="button" key={l.id} class={'cb-rl' + (lane.value === l.id ? ' is-on' : '')} style={laneCss(l)} aria-pressed={lane.value === l.id} onClick={() => pickLane(l.id)}>
            <LaneGlyph id={l.id} size={20} /><span>{l.title}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ---------- the triangle ---------- */
function Matrix(): JSX.Element {
  const L = CAT.lanes, n = L.length;
  const sel = lane.value, open = openKey.value, searching = words.value.length > 0, keys = hitKeys.value, st = stars.value;
  const selLane = sel ? L.find((l) => l.id === sel) : undefined;
  const any = (s: PairView['status']): boolean => CAT.pairs.some((p) => p.status === s);
  const sample = (s: PairView['status']): PairView => CAT.pairs.find((p) => p.status === s) ?? (CAT.pairs[0] as PairView);
  return (
    <section class={'cb-mx' + (sel ? ' has-lane' : '') + (searching ? ' is-searching' : '')} aria-label="All pairs">
      <div class="cb-mx-grid" style={{ '--n': n }}>
        {n >= 6 && (
          <div class="cb-mx-note" style={{ gridRow: '1 / span 3', gridColumn: `4 / span ${n - 3}` }}>
            {selLane && (
              <div class="cb-mx-lane" style={laneCss(selLane)}>
                <b><LaneGlyph id={selLane.id} size={18} />{selLane.title}</b>
                <span>{selLane.installs}</span>
              </div>
            )}
            <ul class="cb-legend">
              {any('written') && <li><Mark pair={sample('written')} size={16} />{W.written}</li>}
              {any('draft') && <li><Mark pair={sample('draft')} size={16} />{W.draft}</li>}
              {any('empty') && <li><Mark pair={sample('empty')} size={16} />Being designed</li>}
              {CAT.favourites.length > 0 && <li><i class="cb-legend-fav" />{W.fav}</li>}
              {!SITE && <li class="cb-legend-star"><StarI on size={14} />Your pick</li>}
            </ul>
            <p class="cb-mx-hint">{selLane ? `Its ${n - 1} pairs are lit. Tap it again for all.` : `Tap a cell for the pair, a mastery for its ${n - 1}.`}</p>
            {wide.value && <Favourites />}
          </div>
        )}
        {L.map((row, i) => L.map((col, j) => {
          if (j > i) return null;
          if (j === i) {
            return (
              <button type="button" key={row.id} class={'cb-ax' + (sel === row.id ? ' is-on' : '')} style={{ ...laneCss(row), gridRow: i + 1, gridColumn: j + 1 }}
                aria-pressed={sel === row.id} aria-label={`${row.title}: show its pairs`} onClick={() => pickLane(row.id)}>
                <LaneGlyph id={row.id} size={22} /><span>{row.title}</span>
              </button>
            );
          }
          const p = CAT.byKey.get(`${col.id}+${row.id}`);
          if (!p) return null;
          const dim = (sel != null && p.a.id !== sel && p.b.id !== sel) || (searching && !keys.has(p.key));
          return (
            <button type="button" key={p.key} data-pair={p.key}
              class={`cb-cell is-${p.status}` + (dim ? ' is-dim' : '') + (open === p.key ? ' is-sel' : '') + (p.favourite ? ' is-fav' : '')}
              style={{ ...pairCss(p), gridRow: i + 1, gridColumn: j + 1 }}
              aria-label={`${p.lanes}: ${nameOf(p)}`} onClick={() => show(p.key)}>
              <Mark pair={p} />
              <span class="cb-cell-name">{p.named ? p.title : p.status === 'empty' ? 'being designed' : p.lanes}</span>
              {p.status === 'draft' && <span class="cb-cell-tag">first draft</span>}
              {!SITE && st.has(pairStar(p.key)) && <span class="cb-cell-star"><StarI on size={11} /></span>}
            </button>
          );
        }))}
      </div>
    </section>
  );
}

/* ---------- the list ---------- */
function Tile({ pair, from, hit, compact }: { pair: PairView; from?: LaneView; hit?: Hit; compact?: boolean }): JSX.Element {
  const other = from ? partnerIn(pair, from.id) : null;
  const sub = pair.line || pair.nodes.map((n) => n.name).join(' · ');
  return (
    <li class={`cb-tile is-${pair.status}` + (compact ? ' is-compact' : '') + (openKey.value === pair.key ? ' is-sel' : '')} style={pairCss(pair)}>
      <button type="button" class="cb-tile-main" onClick={() => show(pair.key)}>
        <span class="cb-tile-ic">
          {other
            ? <span style={{ color: other.colour }}><LaneGlyph id={other.id} size={24} /></span>
            : <><span style={{ color: pair.a.colour }}><LaneGlyph id={pair.a.id} size={18} /></span><span style={{ color: pair.b.colour }}><LaneGlyph id={pair.b.id} size={18} /></span></>}
        </span>
        <span class="cb-tile-txt">
          <span class="cb-tile-kick">{other ? <>+ <i style={{ color: other.colour }}>{other.title}</i></> : <><i style={{ color: pair.a.colour }}>{pair.a.title}</i> + <i style={{ color: pair.b.colour }}>{pair.b.title}</i></>}{pair.favourite && <em>favourite</em>}{!compact && pair.ideas.length > 0 && <u>+ {plural(pair.ideas.length, 'idea', 'ideas')}</u>}</span>
          <b class="cb-tile-name"><Marked text={nameOf(pair)} /></b>
          {sub && <span class="cb-tile-line"><Marked text={sub} /></span>}
          {hit && hit.text && <span class="cb-tile-hit">{hit.where && <i>{hit.where}: </i>}<Marked text={hit.text} /></span>}
        </span>
      </button>
      {!SITE && <StarBtn id={pairStar(pair.key)} what={pair.title} />}
    </li>
  );
}

function LaneHead({ l, on }: { l: LaneView; on: boolean }): JSX.Element {
  return (
    <button type="button" class={'cb-lh' + (on ? ' is-on' : '')} style={laneCss(l)} onClick={() => pickLane(l.id)} aria-pressed={on}>
      <span class="cb-lh-ic"><LaneGlyph id={l.id} size={24} /></span>
      <span class="cb-lh-txt"><b>{l.title}</b><span>{l.installs}</span></span>
      <span class="cb-lh-act">{on ? 'Show all' : 'Only this'}</span>
    </button>
  );
}

function List(): JSX.Element {
  const searching = words.value.length > 0;
  const sel = lane.value ? CAT.lanes.find((l) => l.id === lane.value) : undefined;
  if (searching) {
    const found = hits.value.filter((h) => !sel || h.pair.a.id === sel.id || h.pair.b.id === sel.id);
    return (
      <section class="cb-list is-results" id="cb-list">
        <h2 class="cb-list-h">
          {found.length ? plural(found.length, 'pair mentions', 'pairs mention') : 'No pair mentions'} “{query.value.trim()}”{sel ? ` with ${sel.title}` : ''}
          {sel && <button type="button" class="cb-link" onClick={() => { lane.value = null; }}>All masteries</button>}
        </h2>
        {found.length === 0 && <p class="cb-none">Names, lines, rules and ideas are searched. Try a shorter word.</p>}
        <ul class="cb-tiles">{found.map((h) => <Tile key={h.pair.key} pair={h.pair} from={sel} hit={h} />)}</ul>
      </section>
    );
  }
  if (sel) {
    return (
      <section class="cb-list is-lane" id="cb-list">
        <LaneHead l={sel} on />
        <ul class="cb-tiles">{partnersOf(CAT, sel.id).map((p) => <Tile key={p.key} pair={p} from={sel} />)}</ul>
      </section>
    );
  }
  return (
    <section class="cb-list is-all" id="cb-list">
      <h2 class="cb-list-h">All pairs, by mastery</h2>
      {groupByMastery(CAT).map((g) => (
        <div class="cb-grp" key={g.lane.id}>
          <LaneHead l={g.lane} on={false} />
          <ul class="cb-tiles">{g.pairs.map((p) => <Tile key={p.key} pair={p} from={g.lane} compact />)}</ul>
        </div>
      ))}
    </section>
  );
}

/* ---------- a pair's card ---------- */
/** The opaque box of a layer in fractions of its canvas (soft shadows left out), or null where the viewer does
 *  not let the page read its own pictures. Read once per picture, at 320 px. */
const BOXES = new Map<string, readonly [number, number, number, number] | null>();
function boxOf(img: HTMLImageElement): readonly [number, number, number, number] | null {
  const key = img.currentSrc || img.src;
  const known = BOXES.get(key);
  if (known !== undefined) return known;
  let box: readonly [number, number, number, number] | null = null;
  try {
    const n = 320;
    const c = document.createElement('canvas');
    c.width = n; c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (g) {
      g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data;
      let x0 = n, y0 = n, x1 = -1, y1 = -1;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if ((d[(y * n + x) * 4 + 3] as number) > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      if (x1 >= 0) box = [x0 / n, y0 / n, (x1 + 1) / n, (y1 + 1) / n];
    }
  } catch { box = null; }
  BOXES.set(key, box);
  return box;
}

/** The machine with exactly the pair's two modules: the layered pictures (chassis, then the modules back to
 *  front), or the two lanes' glyphs coupled when the pictures are missing. The layers share one large canvas with
 *  the machine somewhere in it, and a tall module (a mast) changes what there is to show, so once the pictures
 *  are loaded the canvas is sized and placed by what they really show; where that cannot be read, the fixed
 *  framing of catalogue.css stays. */
function Portrait({ pair }: { pair: PairView }): JSX.Element {
  const [broken, setBroken] = useState(false);
  const layers = useRef<HTMLDivElement>(null);
  const f = MACHINE_ART.frames[Math.max(0, Math.min(MACHINE_ART.frames.length - 1, frame.value))];
  const mods = MACHINE_ART.order.filter((m) => m === pair.a.id || m === pair.b.id);
  const fit = (): void => {
    const el = layers.current, hero = el?.parentElement;
    if (!el || !hero) return;
    const imgs = [...el.querySelectorAll('img')].filter((im) => im.style.display !== 'none');
    if (!imgs.length || imgs.some((im) => !im.complete || !im.naturalWidth)) return;
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0, read = true;
    for (const im of imgs) {
      const b = boxOf(im);
      if (!b) { read = false; break; }
      x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
    }
    const W = hero.clientWidth, H = hero.clientHeight;
    if (read && x1 > x0 && y1 > y0 && W > 0 && H > 0) {
      const size = Math.min((W * 0.8) / (x1 - x0), (H * 0.84) / (y1 - y0), H * 1.7);
      el.style.width = el.style.height = `${size.toFixed(1)}px`;
      el.style.left = `${(W / 2 - ((x0 + x1) / 2) * size).toFixed(1)}px`;
      el.style.top = `${(H * 0.51 - ((y0 + y1) / 2) * size).toFixed(1)}px`;
    }
    el.classList.add('is-ready');
  };
  useEffect(() => {
    fit();
    const on = (): void => fit();
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [pair.key, f, wide.value, broken]);
  // the other frames of this pair, fetched ahead so the switch does not blink
  useEffect(() => {
    if (!MACHINE_ART.available || broken) return;
    for (const other of MACHINE_ART.frames) {
      if (other === f) continue;
      for (const layer of ['chassis', ...mods]) { const im = new Image(); im.decoding = 'async'; im.src = `${MACHINE_ART.base}/${other}/${layer}.webp`; }
    }
  }, [pair.key, broken]);
  const label = `${MASTERY_RULES.machine.name} with ${pair.a.title} and ${pair.b.title}`;
  if (!MACHINE_ART.available || broken || !f) {
    return (
      <div class="cb-pt-emblem" role="img" aria-label={label}>
        <span style={{ color: pair.a.colour }}><LaneGlyph id={pair.a.id} size={64} /></span>
        <i>+</i>
        <span style={{ color: pair.b.colour }}><LaneGlyph id={pair.b.id} size={64} /></span>
      </div>
    );
  }
  const dir = `${MACHINE_ART.base}/${f}`;
  return (
    <div class="cb-pt-layers" ref={layers} role="img" aria-label={label}>
      <img src={`${dir}/chassis.webp`} alt="" draggable={false} onLoad={fit} onError={() => setBroken(true)} />
      {mods.map((m) => (
        <img key={f + m} src={`${dir}/${m}.webp`} alt="" draggable={false} onLoad={fit}
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; fit(); }} />
      ))}
    </div>
  );
}

function NodeStep({ n }: { n: NodeView }): JSX.Element {
  const w = words.value;
  const inRule = w.length > 0 && w.some((x) => n.rule.toLowerCase().includes(x) && !`${n.name}\n${n.line}`.toLowerCase().includes(x));
  const [open, setOpen] = useState(inRule);
  return (
    <li class="cb-node">
      <span class="cb-node-rank" aria-hidden="true"><b>{roman(n.rank)}</b></span>
      <div class="cb-node-body">
        <div class="cb-node-top">
          <span class="cb-node-where">Rank {roman(n.rank)} · Grade {n.grade}{n.age ? ` · ${n.age}` : ''}</span>
          <span class="cb-node-cost cb-num">{plural(n.cost, 'point', 'points')}</span>
        </div>
        <b class="cb-node-name"><Marked text={n.name} /></b>
        <p class="cb-node-line"><Marked text={n.line} /></p>
        {n.rule && (
          <button type="button" class="cb-node-more" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Hide the rule' : 'Full rule'}<ChevI open={open} size={16} />
          </button>
        )}
        {open && n.rule && <p class="cb-node-rule"><Marked text={n.rule} /></p>}
      </div>
    </li>
  );
}

function Neighbours({ pair, of }: { pair: PairView; of: LaneView }): JSX.Element {
  const others = partnersOf(CAT, of.id).filter((p) => p.key !== pair.key);
  return (
    <section class="cb-sec">
      <h3 class="cb-sec-h"><span>Other pairs with <i style={{ color: of.colour }}>{of.title}</i></span></h3>
      <div class="cb-nbs">
        {others.map((p) => {
          const o = partnerIn(p, of.id);
          return (
            <button type="button" key={p.key} class={`cb-nb is-${p.status}`} style={pairCss(p)} onClick={() => show(p.key)}>
              <span class="cb-nb-ic" style={{ color: o.colour }}><LaneGlyph id={o.id} size={20} /></span>
              <span class="cb-nb-txt"><small>+ {o.title}</small><b>{nameOf(p)}</b></span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CardHead({ pair, onClose }: { pair: PairView; onClose?: () => void }): JSX.Element {
  return (
    <div class="cb-card-head" style={pairCss(pair)}>
      <div class="cb-card-lanes">
        <span class="cb-chip" style={laneCss(pair.a)}><LaneGlyph id={pair.a.id} size={18} />{pair.a.title}</span>
        <i>+</i>
        <span class="cb-chip" style={laneCss(pair.b)}><LaneGlyph id={pair.b.id} size={18} />{pair.b.title}</span>
      </div>
      {!SITE && <StarBtn id={pairStar(pair.key)} what={pair.title} class="cb-star-lg" />}
      {onClose && <button type="button" class="cb-sq" aria-label="Close" onClick={onClose}><CloseI /></button>}
    </div>
  );
}

function CardBody({ pair }: { pair: PairView }): JSX.Element {
  const fr = FRAMES[Math.max(0, Math.min(FRAMES.length - 1, frame.value))];
  const missing = pair.nodes.length ? [1, 2, 3].filter((r) => !pair.nodes.some((n) => n.rank === r)) : [];
  return (
    <div class="cb-card" style={pairCss(pair)}>
      <div class="cb-hero">
        <Portrait pair={pair} />
        {fr?.frame && <span class="cb-hero-frame">{fr.frame}</span>}
      </div>
      {FRAMES.length > 1 && (
        <div class="cb-frames" role="group" aria-label="The machine's frame">
          {FRAMES.map((f, i) => (
            <button type="button" key={f.id} class={i === frame.value ? 'is-on' : ''} aria-pressed={i === frame.value} onClick={() => { frame.value = i; }}>{f.label}</button>
          ))}
        </div>
      )}

      <h2 class="cb-card-name"><Marked text={pair.named ? pair.title : pair.lanes} /></h2>
      {pair.favourite && <span class="cb-tag is-fav">{W.fav}</span>}
      {pair.status === 'draft' && <span class="cb-tag">First draft: nodes, no name yet</span>}
      {pair.status === 'empty' && <span class="cb-tag">Being designed</span>}
      {pair.line && <p class="cb-card-line"><Marked text={pair.line} /></p>}
      {pair.fantasy && <p class="cb-card-fantasy"><Marked text={pair.fantasy} /></p>}
      {pair.status === 'empty' && <p class="cb-card-fantasy">Nothing is written for this pair yet. This is what its two masteries bring:</p>}
      <ul class="cb-parts">
        {[pair.a, pair.b].map((l) => (
          <li key={l.id} style={laneCss(l)}><LaneGlyph id={l.id} size={18} /><span><b>{l.title}</b> {l.installs}</span></li>
        ))}
      </ul>
      {SITE && (() => {
        const href = treeLinkFor(pair.key);
        return href ? <a class="cb-btn is-main cb-try" href={href}>Try this pair in the tree <NextI size={16} /></a> : null;
      })()}

      <section class="cb-sec">
        <h3 class="cb-sec-h"><span>Combination nodes</span>{pair.nodes.length > 0 && <small class="cb-num">{plural(pair.points, 'point', 'points')} for all three</small>}</h3>
        {pair.nodes.length === 0
          ? <p class="cb-none">{pair.status === 'empty' ? 'Not written yet.' : 'The nodes of this pair are still being written.'}</p>
          : (
            <ol class="cb-nodes">
              {pair.nodes.map((n) => <NodeStep key={n.id + words.value.join(' ')} n={n} />)}
              {missing.map((r) => (
                <li class="cb-node is-missing" key={'m' + r}>
                  <span class="cb-node-rank" aria-hidden="true"><b>{roman(r)}</b></span>
                  <div class="cb-node-body"><span class="cb-node-where">Rank {roman(r)}</span><p class="cb-node-line">Being designed.</p></div>
                </li>
              ))}
            </ol>
          )}
      </section>

      {pair.ideas.length > 0 && (
        <section class="cb-sec">
          <h3 class="cb-sec-h"><span>{W.ideas}</span>{!SITE && <small>star what you like</small>}</h3>
          <ul class="cb-ideas">
            {pair.ideas.map((t) => {
              if (SITE) return <li key={t}><p class="cb-idea is-plain"><Marked text={t} /></p></li>;
              const id = ideaStar(pair.key, t), on = stars.value.has(id);
              return (
                <li key={t}>
                  <button type="button" class={'cb-idea' + (on ? ' is-on' : '')} aria-pressed={on} onClick={() => toggleStar(id)}>
                    <span class="cb-idea-star"><StarI on={on} /></span><span><Marked text={t} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Neighbours pair={pair} of={pair.a} />
      <Neighbours pair={pair} of={pair.b} />
    </div>
  );
}

/** The card as a bottom sheet (phone): the head stays put and can be dragged down to close, the body scrolls. */
function Sheet({ pair }: { pair: PairView }): JSX.Element {
  const body = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; id: number } | null>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [pair.key]);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('cb-lock');
    return () => { root.classList.remove('cb-lock'); };
  }, []);
  const move = (dy: number): void => { if (sheet.current) sheet.current.style.transform = dy > 0 ? `translateY(${dy}px)` : ''; };
  return (
    <div class="cb-scrim">
      <div class="cb-scrim-bg" onClick={close} />
      <div class="cb-sheet" ref={sheet} role="dialog" aria-modal="true" aria-label={`${pair.lanes}: ${nameOf(pair)}`}>
        <div class="cb-sheet-head"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest('button')) return;
            drag.current = { y: e.clientY, id: e.pointerId };
            try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* the drag still works while the finger stays on the head */ }
          }}
          onPointerMove={(e) => { const d = drag.current; if (d && d.id === e.pointerId) move(e.clientY - d.y); }}
          onPointerUp={(e) => { const d = drag.current; drag.current = null; if (d && e.clientY - d.y > 80) close(); else move(0); }}
          onPointerCancel={() => { drag.current = null; move(0); }}>
          <div class="cb-grab"><i /></div>
          <CardHead pair={pair} onClose={close} />
        </div>
        <div class="cb-sheet-body" ref={body}>
          <CardBody pair={pair} />
        </div>
        {/* the way back stays under the thumb, however long the card is (it used to be the last thing in it) */}
        <div class="cb-sheet-foot">
          <button type="button" class="cb-btn cb-sheet-close" onClick={close}>Back to the grid</button>
        </div>
      </div>
    </div>
  );
}

function Side({ pair }: { pair: PairView | null }): JSX.Element {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [pair?.key]);
  return (
    <aside class="cb-side" aria-label="The picked pair">
      {pair
        ? <><CardHead pair={pair} /><div class="cb-side-body" ref={body}><CardBody pair={pair} /></div></>
        : <p class="cb-none">Pick a cell of the grid to see the pair.</p>}
    </aside>
  );
}

/** Shown when the viewer does not let the page write to the clipboard: the text, ready to select. */
function ManualCopy({ text }: { text: string }): JSX.Element {
  const ta = useRef<HTMLTextAreaElement>(null);
  const pickAll = (): void => { const el = ta.current; if (!el) return; el.focus(); el.select(); try { el.setSelectionRange(0, el.value.length); } catch { /* not a text field here */ } };
  useEffect(pickAll, []);
  return (
    <div class="cb-scrim is-center">
      <div class="cb-scrim-bg" onClick={() => { manualCopy.value = null; }} />
      <div class="cb-modal" role="dialog" aria-modal="true" aria-label="Your picks">
        <h2>Your picks</h2>
        <p>This viewer does not let the page use the clipboard. Hold the text, choose Select All, then Copy.</p>
        <textarea ref={ta} readOnly value={text} rows={Math.min(12, text.split('\n').length + 1)} onFocus={pickAll} />
        <div class="cb-modal-acts">
          <button type="button" class="cb-btn" onClick={pickAll}>Select all</button>
          <button type="button" class="cb-btn is-main" onClick={() => { manualCopy.value = null; }}>Done</button>
        </div>
      </div>
    </div>
  );
}

export function App(): JSX.Element {
  const isWide = wide.value;
  const pair = openPair.value;
  const t = toast.value;
  return (
    <div class={'cb-root ' + (isWide ? 'cb-wide' : 'cb-phone') + (words.value.length ? ' is-searching' : '')}>
      <div class="cb-cols">
        <main class="cb-main">
          <Intro />
          {!isWide && <Favourites />}
          <Bar />
          <Matrix />
          <List />
          <p class="cb-foot">{plural(CAT.total, 'pair', 'pairs')} of {plural(CAT.lanes.length, 'mastery', 'masteries')} {SITE ? ' · a first draft' : ' · stars stay on this device'}</p>
        </main>
        {isWide && <Side pair={pair} />}
      </div>
      {!isWide && pair && <Sheet pair={pair} />}
      {manualCopy.value != null && <ManualCopy text={manualCopy.value} />}
      {t && <div class="cb-toast" key={t.n} role="status">{t.text}</div>}
    </div>
  );
}

// Landing page (./): the machine game as a showcase. Everything about the machine, its masteries, pairs, tree
// and items comes from the game's data at build time (virtual:site-machine, vite.site.config.ts); the masteries
// and combinations are being rethought, so this file holds no names, numbers or lines of its own about them.
//   hero       the machine itself (layered portrait), changing its frame and two modules, or under the thumb
//   machine    the three frames side by side, the sheet and the panel in the game
//   masteries  the eight lanes as cards
//   pairs      a few named pairs (a first draft)
//   gallery    gameplay pictures of the machine game (shots.json, "machines-*"), each opens large on a tap
//   tree       a live miniature of the tree with the example builds lighting up; the tree and a node window
//   items      what the picks of a run became; picking and fitting one in the game
//   lab        the Machine Lab with its two screenshots
//   status     early preview, and the classic game as a footnote
import { render } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import '../shared/site.css';
import './home.css';
import { SiteNav } from '../shared/nav';
import { MachinePic, laneOf } from '../shared/machine-pic';
import { shot, shotsMatching, type Shot } from '../shared/shots';
import { MACHINE, type SitePair } from 'virtual:site-machine';
import { LaneGlyph } from '../../mastery/glyphs';

const ROOT = './';
const L = MACHINE.lanes;
const FRAMES = MACHINE.art.frames;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** "Steam frame" -> "Steam": the short label of a frame for small buttons. */
const short = (frame: string): string => frame.split(' ')[0];
const words = (n: number): string => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? String(n);
const roman = (cols: number[]): string => (cols.length > 1 ? `${ROMAN[cols[0]]} to ${ROMAN[cols[cols.length - 1]]}` : ROMAN[cols[0]] ?? '');
const pairTitle = (p: { a: string; b: string }): string => `${laneOf(p.a)?.title ?? p.a} + ${laneOf(p.b)?.title ?? p.b}`;
const findPair = (a: string, b: string): SitePair | undefined => MACHINE.pairs.find((p) => (p.a === a && p.b === b) || (p.a === b && p.b === a));

/** The pairs the hero walks through: the designers' favourites first, then the other named ones. */
const SHOWCASE: SitePair[] = (() => {
  const named = MACHINE.pairs.filter((p) => p.named);
  const list = [...named.filter((p) => p.favourite), ...named.filter((p) => !p.favourite)];
  return list.length ? list : MACHINE.pairs.slice(0, 6);
})();

function Arrow() {
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8h9M8.5 4l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>;
}

function Dot({ id }: { id: string }) {
  return <i class="dot" style={{ background: laneOf(id)?.colour }} aria-hidden="true" />;
}

/** Two lane names in their colours. */
function PairName({ a, b }: { a: string; b: string }) {
  return <span class="pn"><span style={{ color: laneOf(a)?.colour }}>{laneOf(a)?.title}</span> + <span style={{ color: laneOf(b)?.colour }}>{laneOf(b)?.title}</span></span>;
}

// ---------------------------------------------------------------- screenshots (shots.json, set "machines")

/** The screenshot open large, if any (one viewer for the page). */
let openShot: (s: Shot | null) => void = () => {};

/** A screenshot that opens large on a tap. Its box has the picture's size before it loads (no jump). */
function Pic({ s, class: cls }: { s: Shot; class?: string }) {
  return (
    <button type="button" class={'pic' + (cls ? ' ' + cls : '')} onClick={() => openShot(s)} aria-label={'Show larger: ' + s.alt}>
      <img src={s.url} alt={s.alt} width={s.w || 780} height={s.h || 1688} loading="lazy" decoding="async" />
    </button>
  );
}

/** Game screens beside each other, with their descriptions. Files missing from shots.json are left out. */
function Screens({ files, label }: { files: string[]; label: string }) {
  const list = files.map((f) => shot(f)).filter((x): x is Shot => !!x);
  if (!list.length) return null;
  return (
    <ul class="screens" aria-label={label}>
      {list.map((x) => <li key={x.file}><figure><Pic s={x} /><figcaption>{x.alt}</figcaption></figure></li>)}
    </ul>
  );
}

function Viewer() {
  const [s, set] = useState<Shot | null>(null);
  openShot = set;
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!s) return;
    const prev = document.activeElement as HTMLElement | null;
    const ov = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    close.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') set(null); };
    window.addEventListener('keydown', onKey);
    return () => { document.documentElement.style.overflow = ov; window.removeEventListener('keydown', onKey); prev?.focus(); };
  }, [s]);
  if (!s) return null;
  return (
    <div class="viewer" role="dialog" aria-modal="true" aria-label="Picture" onClick={() => set(null)}>
      <img src={s.url} alt={s.alt} width={s.w || 780} height={s.h || 1688} />
      <p>{s.alt}</p>
      <button ref={close} type="button" class="viewer-x" aria-label="Close picture" onClick={() => set(null)}>
        <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M4 4l10 10M14 4 4 14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" /></svg>
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- hero

function Hero() {
  const [frame, setFrame] = useState(0);
  const [mods, setMods] = useState<string[]>(() => (SHOWCASE[0] ? [SHOWCASE[0].a, SHOWCASE[0].b] : []));
  const [auto, setAuto] = useState(!reduced);
  const step = useRef(0);

  useEffect(() => {
    if (!auto) return;
    const t = setInterval(() => {
      step.current++;
      const p = SHOWCASE[step.current % SHOWCASE.length];
      if (p) setMods([p.a, p.b]);
      if (step.current % 3 === 0) setFrame((f) => (f + 1) % FRAMES.length);
    }, 2600);
    return () => clearInterval(t);
  }, [auto]);

  // warm the next pictures so the cross-fade has them
  useEffect(() => {
    if (!auto || typeof Image === 'undefined') return;
    const n = step.current + 1;
    const p = SHOWCASE[n % SHOWCASE.length];
    const f = n % 3 === 0 ? (frame + 1) % FRAMES.length : frame;
    for (const layer of ['chassis', ...(p ? [p.a, p.b] : [])]) new Image().src = `${ROOT}play/${MACHINE.art.base}/${FRAMES[f]}/${layer}.webp`;
  }, [mods, frame, auto]);

  const toggle = (id: string): void => {
    setAuto(false);
    setMods((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id].slice(-MACHINE.maxLanes)));
  };
  const age = MACHINE.ages[frame];
  const pair = mods.length === 2 ? findPair(mods[0], mods[1]) : undefined;
  const lane = mods.length === 1 ? laneOf(mods[0]) : undefined;
  const capName = pair ? (pair.named ? pair.name : pairTitle(pair)) : lane ? lane.title : MACHINE.name;
  const capLine = pair ? (pair.line || `${laneOf(pair.a)?.installs} ${laneOf(pair.b)?.installs}`) : lane ? lane.installs : 'Tap a mastery below to bolt it on.';
  const glow = mods.map((m) => laneOf(m)?.colour ?? '#29e0ff');

  return (
    <header class="hero" style={{ '--g1': glow[0] ?? '#29e0ff', '--g2': glow[1] ?? glow[0] ?? '#d9c38a' }}>
      <div class="hero-glow g1" aria-hidden="true" /><div class="hero-glow g2" aria-hidden="true" />
      <div class="hero-in s-wrap">
        <div class="hero-copy">
          <p class="hero-kick">Start with steam. End with a monster.</p>
          <h1 class="hero-h">Age of Defense</h1>
          <p class="hero-pitch">A tower defense for your phone with one tower: the {MACHINE.name.toLowerCase()}. {MACHINE.line}</p>
        </div>
        <div class="hero-cta">
          <div class="hero-act">
            <a class="s-btn primary" href={ROOT + 'tree/'}>Explore the tree</a>
            <a class="s-btn lab" href={ROOT + 'lab/'}>Open the lab</a>
          </div>
          <a class="hero-prev" href={ROOT + 'play/'}>Play the early preview <Arrow /></a>
        </div>
        <div class="hero-stage">
          <div class="hero-pic">
            <MachinePic root={ROOT} frame={frame} mods={mods} zoom={1.4} label={`The ${MACHINE.name.toLowerCase()} in its ${age?.frame ?? ''}${mods.length ? ' with ' + mods.map((m) => laneOf(m)?.title).join(' and ') : ''}`} />
            <div class="hero-frames" role="group" aria-label="Frame">
              {MACHINE.ages.map((a, i) => (
                <button key={a.id} type="button" aria-pressed={i === frame} onClick={() => { setAuto(false); setFrame(i); }}>{short(a.frame)}</button>
              ))}
            </div>
          </div>
          <p class="hero-cap" aria-live="polite">
            <b>{capName}</b>
            {pair && pair.named && <PairName a={pair.a} b={pair.b} />}
            <span class="hero-cl">{capLine}</span>
          </p>
          <div class="hero-lanes" role="group" aria-label={`Masteries: pick up to ${words(MACHINE.maxLanes)}`}>
            {L.map((l) => (
              <button key={l.id} type="button" aria-pressed={mods.includes(l.id)}
                style={{ '--c': l.colour }} onClick={() => toggle(l.id)}>
                <LaneGlyph id={l.id} size={20} /><span>{l.title}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

// ---------------------------------------------------------------- the machine: three frames

function Machine() {
  return (
    <section class="s-sec sec-machine" id="machine" aria-labelledby="mach-h">
      <div class="s-wrap">
        <span class="s-kick">One tower</span>
        <h2 class="s-h2" id="mach-h">The {MACHINE.name.toLowerCase()}, in {words(MACHINE.ages.length)} frames</h2>
        <p class="s-lead">Every {MACHINE.name.toLowerCase()} you place starts the same. Gold buys levels, levels buy points in its own tree, and the age of the world sets its frame.</p>
        <ol class="frames">
          {MACHINE.ages.map((a, i) => (
            <li key={a.id} class="frame">
              <MachinePic root={ROOT} frame={i} mods={[]} lazy zoom={1.3} label={`${a.frame}, ${a.name}`} />
              <h3>{a.frame}</h3>
              <p class="frame-age">{a.name}</p>
              <p class="frame-n">Up to level <b class="s-num">{a.cap}</b>{a.grades.length ? <>, grades <b>{roman(a.grades)}</b></> : null}</p>
            </li>
          ))}
        </ol>
        <Screens files={['machines-screen-sheet.webp', 'machines-screen-panel.webp']} label="The machine in the game" />
        <a class="s-btn sec-btn" href={ROOT + 'machine/'}>The machine: frames, levels, points <Arrow /></a>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- masteries

function Masteries() {
  return (
    <section class="s-sec sec-mast" id="masteries" aria-labelledby="mast-h">
      <div class="s-wrap">
        <span class="s-kick">{L.length} masteries</span>
        <h2 class="s-h2" id="mast-h">Bolt on what it becomes</h2>
        <p class="s-lead">The tree has a lane for every mastery. Its first node bolts that weapon or system onto the {MACHINE.name.toLowerCase()}; a machine runs {words(MACHINE.maxLanes)} at most.</p>
        <ul class="mast-grid">
          {L.map((l, i) => (
            <li key={l.id}>
              <a class="mast-card" href={`${ROOT}masteries/#${l.id}`} style={{ '--c': l.colour }}>
                <MachinePic root={ROOT} frame={i % FRAMES.length} mods={[l.id]} lazy zoom={1.3} class="mast-pic" />
                <span class="mast-h"><LaneGlyph id={l.id} size={20} /><b>{l.title}</b></span>
                <span class="mast-line">{l.installs}</span>
                <span class="mast-paths">{l.paths.map((p) => <i key={p.name}>{p.name}</i>)}</span>
              </a>
            </li>
          ))}
        </ul>
        <a class="s-btn sec-btn" href={ROOT + 'masteries/'}>Every mastery in depth <Arrow /></a>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- pairs

function Pairs() {
  const shown = SHOWCASE.slice(0, 6);
  if (!shown.length) return null;
  return (
    <section class="s-sec sec-pairs" id="pairs" aria-labelledby="pairs-h">
      <div class="s-wrap">
        <span class="s-kick">Combinations</span>
        <h2 class="s-h2" id="pairs-h">Two masteries make a pair</h2>
        <p class="s-lead">Every pair of masteries has its own combination nodes, things neither can do alone. <span class="draft">First draft: {MACHINE.pairs.length} combinations, being reworked.</span></p>
      </div>
      <ul class="pair-strip s-wrap">
        {shown.map((p, i) => (
          <li key={p.a + p.b} class="pair-card">
            <MachinePic root={ROOT} frame={i % FRAMES.length} mods={[p.a, p.b]} lazy zoom={1.25} />
            <h3>{p.name}</h3>
            <PairName a={p.a} b={p.b} />
            {p.line && <p>{p.line}</p>}
          </li>
        ))}
      </ul>
      <div class="s-wrap"><a class="s-btn sec-btn" href={ROOT + 'combinations/'}>All combinations (first draft) <Arrow /></a></div>
    </section>
  );
}

// ---------------------------------------------------------------- tree: a live miniature

const U = 10;                // one sub-column
const LANE_W = 4 * U;        // spine and three paths
const GAP = 8;
const ROW = 32;
const TOP = 30;
const W = L.length * LANE_W + (L.length - 1) * GAP;
const H = TOP + 6 * ROW + 6;
const nx = (lane: number, sub: number): number => lane * (LANE_W + GAP) + sub * U + U / 2;
const ny = (col: number): number => TOP + col * ROW + ROW / 2;

function TreeMini() {
  const presets = MACHINE.presets.filter((p) => p.at.length);
  const [ix, setIx] = useState(0);
  const [auto, setAuto] = useState(!reduced);
  const box = useRef<HTMLDivElement>(null);
  const [vis, setVis] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setVis(true); return; }
    const io = new IntersectionObserver((es) => setVis(es.some((e) => e.isIntersecting)), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!auto || !vis || presets.length < 2) return;
    const t = setInterval(() => setIx((i) => (i + 1) % presets.length), 6500);
    return () => clearInterval(t);
  }, [auto, vis, presets.length]);
  const pre = presets[ix];
  const lit = useMemo(() => {
    const m = new Map<string, number>();
    pre?.at.forEach((a, n) => { if (a[3] !== -1) m.set(`${a[0]}:${a[1]}:${a[2]}`, n); });
    return m;
  }, [pre]);
  const combos = pre?.at.map((a, n) => ({ a, n })).filter((x) => x.a[3] === -1) ?? [];
  const delay = (n: number): string => `${Math.min(n, 60) * 45}ms`;
  // age bands (grade columns by world age)
  const bands = MACHINE.ages.map((a) => a.grades).filter((g) => g.length);

  return (
    <div class="tm" ref={box}>
      <svg key={pre?.id} class="tm-svg" viewBox={`-4 0 ${W + 8} ${H}`} role="img" aria-label={pre ? `The mastery tree with the example build ${pre.name} lit` : 'The mastery tree'}>
        {bands.map((g, i) => (
          <rect key={i} class={'tm-band b' + i} x={-4} y={ny(g[0]) - ROW / 2} width={W + 8} height={g.length * ROW} />
        ))}
        {L.map((l, li) => (
          <g key={l.id} style={{ '--c': l.colour }}>
            <g transform={`translate(${nx(li, 0) - 9} 4)`} class="tm-glyph"><LaneGlyph id={l.id} size={18} /></g>
            <line class="tm-spine" x1={nx(li, 0)} x2={nx(li, 0)} y1={ny(0)} y2={ny(5)} />
            {l.paths.map((p, pi) => p.columns.length > 1 && (
              <line key={pi} class="tm-path" x1={nx(li, pi + 1)} x2={nx(li, pi + 1)} y1={ny(p.columns[0])} y2={ny(p.columns[p.columns.length - 1])} />
            ))}
            {[0, 1, 2, 3, 4, 5].map((c) => {
              const n = lit.get(`${li}:0:${c}`);
              return <rect key={'c' + c} class={'tm-core' + (n !== undefined ? ' on' : '')} style={n !== undefined ? { animationDelay: delay(n) } : undefined}
                x={nx(li, 0) - 4} y={ny(c) - 4} width={8} height={8} rx={2} />;
            })}
            {l.paths.map((p, pi) => p.columns.map((c) => {
              const n = lit.get(`${li}:${pi + 1}:${c}`);
              return <circle key={`${pi}:${c}`} class={'tm-tier' + (n !== undefined ? ' on' : '')} style={n !== undefined ? { animationDelay: delay(n) } : undefined}
                cx={nx(li, pi + 1)} cy={ny(c)} r={3} />;
            }))}
          </g>
        ))}
        {combos.map(({ a, n }) => {
          const x1 = nx(a[0], 0), x2 = nx(a[1], 0), y = ny(a[2]);
          const lift = Math.min(ROW * 0.9, 8 + Math.abs(x2 - x1) / 10);
          return (
            <g key={a.join(':')} class="tm-combo" style={{ animationDelay: delay(n) }}>
              <path d={`M${x1} ${y}Q${(x1 + x2) / 2} ${y - lift * 2} ${x2} ${y}`} />
              <rect x={(x1 + x2) / 2 - 3.5} y={y - lift - 3.5} width={7} height={7} transform={`rotate(45 ${(x1 + x2) / 2} ${y - lift})`} />
            </g>
          );
        })}
      </svg>
      <div class="tm-legend" aria-hidden="true">
        {MACHINE.ages.map((a, i) => a.grades.length ? <span key={a.id} class={'b' + i}>{a.name}: grades {roman(a.grades)}</span> : null)}
      </div>
      {pre && (
        <div class="tm-pre">
          <div class="tm-chips" role="group" aria-label="Example builds">
            {presets.map((p, i) => (
              <button key={p.id} type="button" aria-pressed={i === ix} onClick={() => { setAuto(false); setIx(i); }}>{p.name}</button>
            ))}
          </div>
          <p class="tm-story" key={pre.id}><b>{pre.name}</b>, level {pre.level}: {pre.story}</p>
        </div>
      )}
    </div>
  );
}

function Tree() {
  return (
    <section class="s-sec sec-tree" id="tree" aria-labelledby="tree-h">
      <div class="s-wrap tree-in">
        <div class="tree-copy">
          <span class="s-kick">The mastery tree</span>
          <h2 class="s-h2" id="tree-h">You can never have it all</h2>
          <p class="s-lead">{MACHINE.nodeCount} nodes in {words(L.length)} lanes, and a {MACHINE.name.toLowerCase()} never holds more than {MACHINE.pointCap} points. Which lanes you fill is the game's main decision. Here the example builds light up, node by node.</p>
          <a class="s-btn primary sec-btn" href={ROOT + 'tree/'}>Explore the tree <Arrow /></a>
        </div>
        <TreeMini />
      </div>
      <div class="s-wrap"><Screens files={['machines-screen-tree.webp', 'machines-screen-node.webp']} label="The tree in the game" /></div>
    </section>
  );
}

// ---------------------------------------------------------------- items

const RARITY_ORDER = ['common', 'rare', 'epic'];

function Items() {
  const its = MACHINE.items;
  if (!its.length) return null;
  const rarities = [...new Set(its.map((i) => i.rarity))].sort((a, b) => RARITY_ORDER.indexOf(a) - RARITY_ORDER.indexOf(b));
  const pick = rarities.flatMap((r) => its.filter((i) => i.rarity === r && i.kind === 'fit').slice(0, 2));
  const slots = MACHINE.itemSlots;
  return (
    <section class="s-sec sec-items" id="items" aria-labelledby="items-h">
      <div class="s-wrap">
        <span class="s-kick">Items</span>
        <h2 class="s-h2" id="items-h">Picks that fit one machine</h2>
        <p class="s-lead">During a run you pick items and fit them to a {MACHINE.name.toLowerCase()}: {words(slots.length)} slots at most, opening with its level{slots.length > 1 ? ` (${slots.join(', ')})` : ''}. There are {its.length} so far, in {words(rarities.length)} rarities.</p>
        <ul class="item-grid">
          {pick.map((it) => (
            <li key={it.id} class={'item r-' + it.rarity} style={it.mastery ? { '--c': laneOf(it.mastery)?.colour } : undefined}>
              <span class="item-r">{it.rarity}{it.mastery ? <> · <Dot id={it.mastery} />{laneOf(it.mastery)?.title}</> : null}</span>
              <b>{it.name}</b>
              <span>{it.line}</span>
            </li>
          ))}
        </ul>
        <Screens files={['machines-screen-item-pick.webp', 'machines-screen-fit-target.webp']} label="Items in the game" />
        <a class="s-btn sec-btn" href={ROOT + 'machine/#items'}>Every item <Arrow /></a>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- lab

function Lab() {
  return (
    <section class="s-sec sec-lab" id="lab" aria-labelledby="lab-h">
      <div class="s-wrap lab-in">
        <div class="lab-copy">
          <span class="s-kick">Machine Lab</span>
          <h2 class="s-h2" id="lab-h">Test a build before you spend</h2>
          <p class="s-lead">Put machines side by side on test lanes, give each a build, send any wave of the game at them and compare damage, damage per gold and kills. It runs the game's own simulation, and a setup can be copied as a link.</p>
          <a class="s-btn lab sec-btn" href={ROOT + 'lab/'}>Open the lab <Arrow /></a>
        </div>
        <Screens files={['machines-lab-lanes.webp', 'machines-lab-results.webp']} label="The Machine Lab" />
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- gameplay pictures (once they exist)

/** The gameplay pictures not shown elsewhere on the page, in this order: the tall hero, then each age's phone
 *  view next to a close-up. Pictures shots.json does not list are skipped; new "machines-" files that are not
 *  named here go to the end. */
const GALLERY_ORDER = [
  'machines-hero-tall', 'machines-combo-avalanche', 'machines-industrial-phone', 'machines-combo-acid-storm',
  'machines-modern-phone', 'machines-combo-aurora', 'machines-future-phone', 'machines-combo-spark-repeater',
];
/** Shown in other sections, or a second view of a picture the gallery already has. */
const NOT_IN_GALLERY = /^machines-(screen-|lab-|hero-wide|[a-z]+-board)/;

function Gallery() {
  const rank = (f: string): number => { const i = GALLERY_ORDER.indexOf(f.replace(/\.webp$/, '')); return i < 0 ? 99 : i; };
  const shots: Shot[] = shotsMatching(/^machines-/).filter((x) => !NOT_IN_GALLERY.test(x.file)).sort((a, b) => rank(a.file) - rank(b.file));
  if (!shots.length) return null;
  return (
    <section class="s-sec gallery" id="gallery" aria-labelledby="gal-h">
      <div class="s-wrap">
        <span class="s-kick">From the game</span>
        <h2 class="s-h2" id="gal-h">On the board</h2>
      </div>
      <ul class="gal-strip s-wrap">
        {shots.map((x) => (
          <li key={x.file} style={{ '--ar': String((x.w || 780) / (x.h || 1688)) }}><figure><Pic s={x} /><figcaption>{x.alt}</figcaption></figure></li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- status and the classic game

function Status() {
  return (
    <section class="s-sec sec-status" id="status" aria-labelledby="st-h">
      <div class="s-wrap">
        <div class="st-plate s-plate brass">
          <span class="s-kick">Status</span>
          <h2 class="st-h" id="st-h">Early preview: the game is playable, its balance is not done.</h2>
          <p>The masteries and their combinations are being reworked, so names and numbers on these pages change with the game's data. The tree and the lab show the current state.</p>
          <div class="st-btns">
            <a class="s-btn primary" href={ROOT + 'play/'}>Play the early preview</a>
            <a class="s-btn" href={ROOT + 'leaderboard/'}>Leaderboard</a>
          </div>
        </div>
        <aside class="classic" aria-label="The classic game">
          <p><b>The classic game.</b> Before the {MACHINE.name.toLowerCase()} there were eight tower types and six ages, from the Stone Age on. That version stays playable.</p>
          <a class="s-btn classic-btn" href={ROOT + 'classic/'}>Play the classic game</a>
        </aside>
      </div>
    </section>
  );
}

function Footer() {
  const b = __SITE_BUILD__;
  return (
    <footer class="s-foot">
      <div class="s-wrap foot-in">
        <p><b>Age of Defense</b>. A tower defense game for the browser.</p>
        <p class="foot-links">
          <a href={ROOT + 'machine/'}>Machine</a><a href={ROOT + 'masteries/'}>Masteries</a><a href={ROOT + 'tree/'}>Tree</a><a href={ROOT + 'combinations/'}>Combinations</a>
          <a href={ROOT + 'lab/'}>Lab</a><a href={ROOT + 'play/'}>Play</a><a href={ROOT + 'enemies/'}>Enemies</a><a href={ROOT + 'leaderboard/'}>Leaderboard</a><a href={ROOT + 'classic/'}>Classic</a>
        </p>
        <p class="foot-build">This page reflects build <code>{b.commit}</code> of {b.date}.</p>
      </div>
    </footer>
  );
}

function App() {
  return (
    <>
      <SiteNav page="home" root={ROOT} />
      <main class="s-main">
        <Hero />
        <Machine />
        <Masteries />
        <Pairs />
        <Gallery />
        <Tree />
        <Items />
        <Lab />
        <Status />
      </main>
      <Footer />
      <Viewer />
    </>
  );
}

const el = document.getElementById('app');
if (el) render(<App />, el);

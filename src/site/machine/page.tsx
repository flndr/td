// The Machine: the page of the website that shows what the one tower is and how it grows. Phone first.
// Static parts (the pictures, the rules in figures, the items) render at once from the mastery data and the tree
// model; the real numbers of the character sheet and of the item offers come from the simulation, which is
// imported after the first paint (live.ts).
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { ItemDef, MachineSheet, MasteryId, SheetSection } from '../../mastery/contract';
import { ITEMS, ITEM_RULES } from '../../mastery/data/items';
import { MASTERY_RULES, PRESET_BUILDS } from '../../mastery/data/rules';
import { LaneGlyph } from '../../mastery/glyphs';
import { TREE, itemSlots, lanesOf, levelCap, maxLanes, machineName, pointsAt, pointsSpent, overdriveAt } from '../../mastery/model';
import { changedOnly, diffSheets, type Tone } from '../../mastery/sheet';
import { SiteNav } from '../shared/nav';
import { BoardMachine, Layers, preloadFrames } from './art';
import { Phones } from './phones';
import {
  FRAMES, LANE_IDS, SITE_ROOT, ageCaps, defaultState, focusOf, gold, groupOf, itemGroups, laneOrdered, makeHash, mountPair, overdriveExample,
  parseHash, pointFacts, presetBuild, priceCurve, range, shownPresets, slotSteps, toggleMount, type PageState,
} from './data';
import type { Live } from './live';

const R = MASTERY_RULES;
const root = SITE_ROOT;
const lane = (m: MasteryId) => TREE.lane[m];
const RARITY_WORD: Record<string, string> = { common: 'Common', rare: 'Rare', epic: 'Epic' };

function useLive(): Live | null {
  const [live, setLive] = useState<Live | null>(null);
  useEffect(() => {
    let gone = false;
    const go = (): void => { void import('./live').then((m) => { if (!gone) setLive(m.live); }); preloadFrames(root); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    // after the first paint: two frames, then when the phone is idle
    requestAnimationFrame(() => requestAnimationFrame(() => (w.requestIdleCallback ? w.requestIdleCallback(go, { timeout: 1200 }) : setTimeout(go, 120))));
    return () => { gone = true; };
  }, []);
  return live;
}

export function MachinePage(): JSX.Element {
  const presets = useMemo(() => shownPresets(), []);
  const base = useMemo(() => defaultState(presets), [presets]);
  const [st, setSt] = useState<PageState>(() => parseHash(typeof location !== 'undefined' ? location.hash : '', base, presets));
  const live = useLive();
  const set = (p: Partial<PageState>): void => {
    const next = { ...st, ...p };
    setSt(next);
    try { history.replaceState(null, '', makeHash(next)); } catch { /* file:// or sandboxed */ }
  };
  useEffect(() => {
    const on = (): void => setSt(parseHash(location.hash, base, presets));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, [base, presets]);
  const preset = presets.find((p) => p.id === st.build) ?? PRESET_BUILDS.find((p) => p.id === st.build) ?? presets[0];
  const choices = preset && !presets.includes(preset) ? [...presets, preset] : presets;

  return (
    <>
      <SiteNav page="machine" root={root} />
      <main class="s-main mc">
        <Hero st={st} set={set} />
        <Grows mount={st.mount} />
        {preset && <SheetSec presets={choices} id={preset.id} live={live} onPick={(id) => set({ build: id })} />}
        {preset && <Items live={live} preset={preset} />}
        <Next />
      </main>
      <footer class="s-foot">
        <div class="s-wrap">Every figure on this page is read from the game's mastery data and its simulation; they change as the design does.</div>
      </footer>
    </>
  );
}

// ---------------------------------------------------------------- 1. the machine itself

function Hero({ st, set }: { st: PageState; set: (p: Partial<PageState>) => void }): JSX.Element {
  const mount = st.mount;
  const pair = mountPair(laneOrdered(mount));
  const fr = FRAMES[st.frame];
  const caption = pair
    ? <><b>{pair.name}</b>{pair.line ? <> · {pair.line}</> : <> · two masteries, one machine</>}</>
    : mount.length === 1 ? <><b style={{ color: lane(mount[0]).colour }}>{lane(mount[0]).title}</b> · {lane(mount[0]).installs}</>
      : <>The bare chassis. Mount a mastery.</>;
  return (
    <section class="mc-hero" id="machine" aria-labelledby="mc-h1">
      <div class="s-wrap mc-hero-in">
        <div class="mc-hero-copy">
          <span class="s-kick">The one tower</span>
          <h1 id="mc-h1" class="mc-h1">The {R.machine.name}</h1>
          <p class="mc-line">{R.machine.line}</p>
        </div>
        <div class="mc-stage" style={{ '--c1': mount[0] ? lane(mount[0]).colour : 'var(--s-brass)', '--c2': mount[1] ? lane(mount[1]).colour : mount[0] ? lane(mount[0]).colour : 'var(--s-brass)' }}>
          <Layers mount={mount} frame={st.frame} root={root} />
          <figure class="mc-board">
            <BoardMachine mount={mount} frame={st.frame} root={root} size={typeof innerWidth === 'number' && innerWidth >= 900 ? 150 : 96} />
            <figcaption>On the board</figcaption>
          </figure>
        </div>
        <div class="mc-ctl">
            <div class="mc-frames" role="radiogroup" aria-label="Frame">
            {FRAMES.map((f) => (
              <button key={f.id} type="button" role="radio" aria-checked={f.ix === st.frame} class={'mc-fr' + (f.ix === st.frame ? ' on' : '')} onClick={() => set({ frame: f.ix })}>
                <b>{f.frame}</b><span>{f.age}</span>
              </button>
            ))}
          </div>
          <div class="mc-mounts" role="group" aria-label={`Mount up to ${maxLanes()} masteries`}>
            {LANE_IDS.map((m) => {
              const on = mount.includes(m);
              return (
                <button key={m} type="button" aria-pressed={on} class={'mc-mt' + (on ? ' on' : '')} style={{ '--c': lane(m).colour }}
                  onClick={() => set({ mount: toggleMount(mount, m) })}>
                  <LaneGlyph id={m} size={16} /><span>{lane(m).title}</span>
                </button>
              );
            })}
          </div>
          <p class="mc-cap" aria-live="polite">{caption}</p>
          <p class="mc-hint">{fr ? `${fr.frame}: the ${fr.age}.` : ''} Tap up to {maxLanes()} masteries; a third replaces the first.</p>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- 2. how it grows

function Block({ n, title, big, children, id }: { n: number; title: string; big: ComponentChildren; children: ComponentChildren; id: string }): JSX.Element {
  return (
    <article class="mc-blk" id={id}>
      <header><span class="mc-blk-n">{n}</span><h3>{title}</h3></header>
      <div class="mc-big">{big}</div>
      {children}
    </article>
  );
}

function Grows({ mount }: { mount: readonly MasteryId[] }): JSX.Element {
  const caps = ageCaps();
  const pf = pointFacts();
  const solo = PRESET_BUILDS.find((p) => lanesOf(presetBuild(p)).length === 1);
  const fo = solo ? focusOf(presetBuild(solo)) : null;
  const od = overdriveExample();
  const pair = mountPair(laneOrdered(mount));
  return (
    <section class="mc-sec" id="grows" aria-labelledby="mc-grows">
      <div class="s-wrap">
        <span class="s-kick">How it grows</span>
        <h2 id="mc-grows" class="s-h2">Gold in, power out</h2>
        <div class="mc-blks">
          <Block n={1} id="levels" title="Levels" big={<><b>+{R.perLevel.damagePct}%</b> a level</>}>
            <p>Gold buys levels. Each one is a mastery point and makes everything the machine fires {R.perLevel.damagePct}% stronger, compounding. The price climbs, and levels never end: past the age's cap they go on as <b>overdrive levels</b>, power without a point (block 5).</p>
            <PriceChart />
          </Block>
          <Block n={2} id="points" title="Points and the cap" big={<>holds <b>{pf.cap}</b> of <b>{pf.tree}</b> points</>}>
            <p>A machine holds at most {pf.cap} of the tree's {pf.tree} points. Each age raises how many it can have: {caps.map((c) => `${c.cap} in the ${c.age}`).join(', ')}.</p>
            <PointBars />
          </Block>
          <Block n={3} id="pairs" title={`${pf.maxLanes} masteries at most`} big={<><b>{pf.pairs}</b> pairs</>}>
            <p>Any {pf.maxLanes} of the {pf.lanes} masteries go together, and every pair has {pf.pairNodes} combination nodes of its own: things neither mastery does alone.
              {pair ? <> Your mounted pair is <b>{pair.name}</b>.</> : null}</p>
            <div class="mc-dots" aria-hidden="true">{TREE.lanes.map((l) => <span key={l.id} style={{ color: l.colour }}><LaneGlyph id={l.id} size={20} /></span>)}</div>
            <p class="mc-links"><a href={root + 'masteries/'}>The {pf.lanes} masteries</a><a href={root + 'combinations/'}>The combinations</a></p>
          </Block>
          <Block n={4} id="focus" title="Focus" big={<><b>+{R.focus?.pctPerPoint ?? 0}%</b> a spare point</>}>
            <p>A machine that runs one mastery gives it its undivided attention: every point it has not spent makes its weapon {R.focus?.pctPerPoint ?? 0}% stronger. A second mastery ends it.</p>
            {solo && fo && fo.pct > 0 && <p class="mc-eg"><b>{solo.name}</b> runs {lane(lanesOf(presetBuild(solo))[0]).title} alone with {fo.spare} spare points: <b class="mc-up">Focus +{fo.pct}%</b>.</p>}
          </Block>
          <Block n={5} id="overdrive" title="Overdrive" big={<>gold <b>never</b> dead-ends</>}>
            <p>Overdrive levels are the levels a machine buys past its age's cap: the same {R.perLevel.damagePct}% power each, but no point yet. {od.next ? <>When the {od.next} begins, they turn into points.</> : null} Above level {pf.cap} they stay overdrive for ever.</p>
            <p class="mc-eg">Level <b>{od.level}</b> in the {od.age}: <b>{od.cap}</b> points + <b class="mc-od">{od.over} overdrive</b>.</p>
          </Block>
        </div>
      </div>
    </section>
  );
}

/** The level price on a log scale, with each age's cap marked. */
function PriceChart(): JSX.Element {
  const caps = ageCaps();
  const last = caps[caps.length - 1]?.cap ?? 60;
  const pts = priceCurve(last + 10);
  const W = 340, H = 168, L = 34, Rm = 8, T = 30, B = 22;
  const maxL = pts.length, lo = Math.log10(pts[0].gold), hi = Math.log10(pts[pts.length - 1].gold);
  const x = (lv: number): number => L + ((lv - 1) / Math.max(1, maxL - 1)) * (W - L - Rm);
  const y = (g: number): number => T + (1 - (Math.log10(g) - lo) / Math.max(1e-9, hi - lo)) * (H - T - B);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.level).toFixed(1)} ${y(p.gold).toFixed(1)}`).join('');
  const ticks: number[] = [];
  for (let e = Math.ceil(lo); e <= Math.floor(hi); e++) ticks.push(10 ** e);
  return (
    <figure class="mc-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Price of a level: ${gold(pts[0].gold)} gold for level 1, ${caps.map((c) => `${gold(c.gold)} for level ${c.cap}`).join(', ')}.`}>
        {caps.map((c, i) => {
          const x0 = x(i ? caps[i - 1].cap : 1), x1 = x(c.cap);
          return <rect key={c.ix} x={x0} y={T} width={x1 - x0} height={H - T - B} class={`mc-age a${i % 3}`} />;
        })}
        <rect x={x(last)} y={T} width={x(maxL) - x(last)} height={H - T - B} class="mc-odz" />
        {ticks.map((t) => (
          <g key={t}>
            <path d={`M${L} ${y(t)}H${W - Rm}`} class="mc-grid" />
            <text x={L - 4} y={y(t) + 3.5} class="mc-ax" text-anchor="end">{gold(t)}</text>
          </g>
        ))}
        <path d={`${line}L${x(maxL)} ${H - B}L${x(1)} ${H - B}Z`} class="mc-area" />
        <path d={line} class="mc-curve" />
        {caps.map((c) => (
          <g key={c.ix}>
            <path d={`M${x(c.cap)} ${T - 4}V${H - B}`} class="mc-capl" />
            <circle cx={x(c.cap)} cy={y(c.gold)} r="3.2" class="mc-capd" />
            <text x={x(c.cap) - 3} y={T - 15} class="mc-capt" text-anchor="end">{c.age.replace(/ Age$/, '')}</text>
            <text x={x(c.cap) - 3} y={T - 5} class="mc-capv" text-anchor="end">cap {c.cap}</text>
          </g>
        ))}
        <text x={x(1)} y={H - 6} class="mc-ax">level 1</text>
        <text x={W - Rm} y={H - 6} class="mc-ax" text-anchor="end">past the cap</text>
      </svg>
      <figcaption>
        {caps.map((c) => <span key={c.ix}>Level {c.cap}: <b>{gold(c.gold)}</b> gold</span>)}
      </figcaption>
    </figure>
  );
}

/** The cap against what a finished mastery and a finished pair would cost. */
function PointBars(): JSX.Element {
  const pf = pointFacts();
  const max = Math.max(pf.cap, pf.pair[1]);
  const row = (label: string, v: [number, number], cls: string): JSX.Element => (
    <div class={'mc-bar ' + cls}>
      <span class="mc-bar-l">{label}</span>
      <span class="mc-bar-t"><i style={{ width: `${(Math.min(v[1], pf.cap) / max) * 100}%` }} />{v[1] > pf.cap && <i class="over" style={{ left: `${(pf.cap / max) * 100}%`, width: `${((v[1] - pf.cap) / max) * 100}%` }} />}</span>
      <b class="mc-bar-v">{range(v)}</b>
    </div>
  );
  return (
    <div class="mc-bars" style={{ '--cap': `${(pf.cap / max) * 100}%` }}>
      {row('The cap', [pf.cap, pf.cap], 'cap')}
      {row('One mastery, finished', pf.solo, 'solo')}
      {row('A pair, finished, with its combination', pf.pair, 'pair')}
      <p class="mc-note">A pair must choose what it leaves out; one mastery has points to spare.</p>
    </div>
  );
}

// ---------------------------------------------------------------- 3. a character sheet

function SheetSec({ presets, id, live, onPick }: { presets: typeof PRESET_BUILDS[number][]; id: string; live: Live | null; onPick: (id: string) => void }): JSX.Element {
  const p = presets.find((x) => x.id === id) ?? presets[0];
  const b = presetBuild(p);
  const run = laneOrdered(lanesOf(b));
  const sheet = useMemo(() => (live ? safe(() => live.sheet(b)) : null), [live, p.id]);
  const sp = pointsSpent(b);
  const fo = focusOf(b);
  const od = overdriveAt(b.level, b.worldAge);
  return (
    <section class="mc-sec mc-sheet" id="sheet" aria-labelledby="mc-sheet">
      <div class="s-wrap">
        <span class="s-kick">A real machine</span>
        <h2 id="mc-sheet" class="s-h2">Its character sheet</h2>
        <p class="s-lead">Every machine has one: what it does, in the game's own numbers. In the game, every node of the tree also shows what it would change on the sheet before you buy it.</p>
        <Phones label="The character sheet and a node window in the game" shots={[
          { file: 'machines-screen-sheet.webp', caption: 'The sheet in the game' },
          { file: 'machines-screen-node.webp', caption: 'A node: its change before you buy it' },
        ]} />
        <p class="mc-sub">Here, pick one of the design's example machines:</p>
        <div class="mc-tabs" role="tablist" aria-label="Example machines">
          {presets.map((x) => {
            const r = laneOrdered(lanesOf(presetBuild(x)));
            return (
              <button key={x.id} type="button" role="tab" aria-selected={x.id === p.id} class={'mc-tab' + (x.id === p.id ? ' on' : '')} onClick={() => onPick(x.id)}>
                <span class="mc-tab-g">{r.map((m) => <span key={m} style={{ color: lane(m).colour }}><LaneGlyph id={m} size={16} /></span>)}</span>
                <b>{x.name}</b><span>Level {x.level} · {R.worldAges[x.worldAge]?.name.replace(/ Age$/, '')}</span>
              </button>
            );
          })}
        </div>
        <div class="mc-sh">
          <div class="mc-sh-id">
            <div class="mc-sh-pic"><Layers mount={run} frame={b.worldAge} root={root} /></div>
            <div>
              <span class="mc-sh-kind">{run.map((m) => lane(m).title).join(' + ')}{run.length === 1 ? ' alone' : ''}{machineName(b) !== p.name && run.length > 1 ? ` · ${machineName(b)}` : ''}</span>
              <h3 class="mc-sh-name">{p.name}</h3>
              <p class="mc-sh-story">{p.story}</p>
              <p class="mc-sh-pts">Level <b>{b.level}</b> · <b>{sp.total}</b> of {pointsAt(b.level, b.worldAge)} points spent (cap {levelCap(b.worldAge)} in the {R.worldAges[b.worldAge]?.name})
                {fo.pct > 0 && <> · <b class="mc-up">Focus +{fo.pct}%</b></>}{od > 0 && <> · <b class="mc-od">{od} overdrive</b></>}</p>
            </div>
          </div>
          {sheet ? <SheetView sheet={sheet} /> : <div class="mc-wait" aria-busy="true"><span class="mc-spin" />Building {p.name} in a hidden game for its real numbers…</div>}
        </div>
      </div>
    </section>
  );
}

function safe<T>(f: () => T): T | null { try { return f(); } catch (e) { console.error(e); return null; } }

function SheetView({ sheet }: { sheet: MachineSheet }): JSX.Element {
  // the combination section wears the colours of the sheet's two mastery sections
  const lanes = sheet.sections.flatMap((s) => (s.mastery ? [s.mastery] : []));
  const pair = lanes.length >= 2 ? [lanes[0], lanes[1]] as const : null;
  return (
    <div class="mc-sv">
      <div class="mc-head">
        {sheet.headline.map((l) => (
          <div key={l.key} class="mc-fig" title={l.note}><b class="s-num">{l.text}</b><span>{l.label}</span></div>
        ))}
      </div>
      <div class="mc-secs">
        {sheet.sections.filter((s) => s.id !== 'machine' && (s.lines.length || s.effects.length)).map((s) => <SecView key={s.id} s={s} pair={s.id === 'synergies' ? pair : null} />)}
        {sheet.sections.filter((s) => s.id === 'machine' && s.lines.length).map((s) => <SecView key={s.id} s={s} fold />)}
      </div>
    </div>
  );
}

/** Figures a section shows before "more". */
const SHOW = 6;
function Lines({ lines }: { lines: SheetSection['lines'] }): JSX.Element {
  return <dl class="mc-lines">{lines.map((x) => <div key={x.key} title={x.note}><dt>{x.label}</dt><dd class="s-num">{x.text}</dd></div>)}</dl>;
}

function SecView({ s, fold, pair }: { s: SheetSection; fold?: boolean; pair?: readonly [MasteryId, MasteryId] | null }): JSX.Element {
  const l = s.mastery ? lane(s.mastery) : null;
  const pr = l ? null : pair ?? null;
  if (fold) {
    return (
      <details class="mc-card mc-fold">
        <summary><h4>{s.title}</h4><span>{s.lines.slice(0, 3).map((x) => `${x.label} ${x.text}`).join(' · ')}</span></summary>
        <dl class="mc-lines">{s.lines.map((x) => <div key={x.key} title={x.note}><dt>{x.label}</dt><dd class="s-num">{x.text}</dd></div>)}</dl>
      </details>
    );
  }
  return (
    <div class={'mc-card' + (l ? ' is-lane' : '') + (pr ? ' is-pair' : '')} style={l ? { '--c': l.colour } : pr ? { '--c': lane(pr[0]).colour, '--c2': lane(pr[1]).colour } : undefined}>
      <h4>{l && <LaneGlyph id={l.id} size={18} />}{s.title}</h4>
      {s.lines.length > 0 && <Lines lines={s.lines.slice(0, SHOW)} />}
      {s.lines.length > SHOW && (
        <details class="mc-fx">
          <summary>{s.lines.length - SHOW} more figures</summary>
          <Lines lines={s.lines.slice(SHOW)} />
        </details>
      )}
      {s.effects.length > 0 && (
        <details class="mc-fx">
          <summary>{s.effects.length} {s.effects.length === 1 ? 'ability' : 'abilities'}: {s.effects.slice(0, 3).map((e) => e.name).join(', ')}{s.effects.length > 3 ? '…' : ''}</summary>
          <ul>{s.effects.map((e) => <li key={e.id}><b>{e.name}</b> {e.text}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 4. items

function Items({ live, preset }: { live: Live | null; preset: typeof PRESET_BUILDS[number] }): JSX.Element {
  const [pick, setPick] = useState<string | null>(null);
  const groups = itemGroups();
  const steps = slotSteps();
  const b = presetBuild(preset);
  const it = ITEMS.find((x) => x.id === pick) ?? null;
  return (
    <section class="mc-sec" id="items" aria-labelledby="mc-items">
      <div class="s-wrap">
        <span class="s-kick">Items</span>
        <h2 id="mc-items" class="s-h2">Fitted to one machine</h2>
        <p class="s-lead">Items picked up during a run go into the stash. Most are fitted to one machine and work for it alone, in slots that open with its level; a few are used once from the stash. Tap an item to see what it would change on <b>{preset.name}</b>.</p>
        <Phones row label="Picking and fitting an item in the game" shots={[
          { file: 'machines-screen-item-pick.webp', caption: 'A level-up: pick one of three' },
          { file: 'machines-screen-fit-now.webp', caption: 'Fit it now, or keep it in the stash' },
          { file: 'machines-screen-fit-target.webp', caption: 'Each machine shows its before and after' },
        ]} />
        <p class="mc-sub">Fitting is free. Taking an item off stops the machine's weapons for {ITEM_RULES.unfitPause} seconds{ITEM_RULES.stackOnOneMachine ? '' : '; a machine carries one of each'}.</p>
        <ol class="mc-slots" aria-label={`Item slots by level; ${preset.name} at level ${b.level} has ${itemSlots(b.level)}`}>
          {steps.map((s) => <li key={s.level} class={b.level >= s.level ? 'on' : ''}><b>{s.slots}</b><span>from level {s.level}</span></li>)}
        </ol>
        {groups.map((g) => (
          <div key={g.key} class={'mc-rar is-' + (g.rarity ?? 'use')}>
            <h3 class="mc-rar-h">{g.rarity ? `${RARITY_WORD[g.rarity] ?? g.rarity}, fitted` : 'Used once from the stash'} <span>{g.items.length}</span></h3>
            {!g.rarity && <p class="mc-note mc-rar-note">These go on no machine: using one spends it at once.</p>}
            <div class="mc-items">
              {g.items.map((x) => (
                <button key={x.id} type="button" class={'mc-it is-' + x.rarity + (pick === x.id ? ' on' : '')} aria-expanded={pick === x.id}
                  style={x.mastery ? { '--c': lane(x.mastery).colour } : undefined} onClick={() => setPick(pick === x.id ? null : x.id)}>
                  <b>{x.name}</b>
                  {x.kind !== 'fit' && <span class="mc-it-kind">{RARITY_WORD[x.rarity] ?? x.rarity} · used once</span>}
                  {x.mastery && <span class="mc-it-lane"><LaneGlyph id={x.mastery} size={14} />{lane(x.mastery).title}</span>}
                  <span class="mc-it-line">{x.line}</span>
                </button>
              ))}
            </div>
            {it && groupOf(it) === g.key && <Offer item={it} live={live} preset={preset} b={b} onClose={() => setPick(null)} />}
          </div>
        ))}
      </div>
    </section>
  );
}

const TONE: Record<Tone, string> = { better: 'up', worse: 'down', changed: 'chg', new: 'new', gone: 'gone', same: '' };

function Offer({ item, live, preset, b, onClose }: { item: ItemDef; live: Live | null; preset: typeof PRESET_BUILDS[number]; b: ReturnType<typeof presetBuild>; onClose: () => void }): JSX.Element {
  const diff = useMemo(() => {
    if (!live || item.kind !== 'fit') return null;
    const o = safe(() => live.itemOffer(b, item.id));
    return o ? changedOnly(diffSheets(o.before, o.after)) : undefined;
  }, [live, item.id, preset.id]);
  const runs = item.mastery ? lanesOf(b).includes(item.mastery) : true;
  let body: ComponentChildren;
  if (item.kind !== 'fit') body = <p class="mc-note">Used at once from the stash: it goes on no machine.</p>;
  else if (!live) body = <div class="mc-wait" aria-busy="true"><span class="mc-spin" />Loading the simulation…</div>;
  else if (diff === undefined || diff === null) body = <p class="mc-note">It cannot be fitted to {preset.name}.</p>;
  else {
    const lines = [
      ...diff.headline.map((l) => ({ k: 'h/' + l.key, ...l })),
      ...diff.sections.flatMap((s) => s.lines.map((l) => ({ k: s.id + '/' + l.key, ...l, label: s.id === 'machine' || s.id === 'items' ? l.label : `${s.title}: ${l.label}` }))),
    ].filter((l) => l.key !== 'slotsFree');
    const fx = diff.sections.flatMap((s) => s.effects.filter((e) => e.tone === 'new' || e.tone === 'changed').map((e) => e.effect)).filter((e) => e.source !== 'item');
    body = lines.length || fx.length ? (
      <>
        <ul class="mc-diff">
          {lines.map((l) => (
            <li key={l.k} class={'is-' + TONE[l.tone]}><span>{l.label}</span><span class="s-num">{l.before ? l.before.text : '–'} <i>→</i> <b>{l.after ? l.after.text : '–'}</b></span></li>
          ))}
        </ul>
        {fx.length > 0 && <ul class="mc-diff-fx">{fx.map((e) => <li key={e.id}><b>{e.name}</b> {e.text}</li>)}</ul>}
      </>
    ) : <p class="mc-note">{runs ? `It changes nothing on ${preset.name}.` : `It does nothing on ${preset.name}: it works for ${lane(item.mastery!).title}, which ${preset.name} does not run.`}</p>;
  }
  return (
    <div class={'mc-offer is-' + item.rarity} role="region" aria-label={`${item.name} on ${preset.name}`}>
      <div class="mc-offer-h">
        <div><span class="s-lbl">{RARITY_WORD[item.rarity] ?? item.rarity} item · {item.kind === 'fit' ? `fitted to one machine: here ${preset.name}` : 'used once from the stash'}</span><h4>{item.name}</h4></div>
        <button type="button" class="mc-x" onClick={onClose} aria-label="Close">×</button>
      </div>
      <p class="mc-offer-rule">{item.rule}</p>
      {body}
    </div>
  );
}

// ---------------------------------------------------------------- 5. where next

function Next(): JSX.Element {
  const pf = pointFacts();
  const cards: { href: string; title: string; text: string; cls?: string }[] = [
    { href: root + 'tree/', title: 'The tree', text: `All ${pf.tree} points of it: build a machine node by node.` },
    { href: root + 'masteries/', title: 'The masteries', text: `The ${pf.lanes} lanes, what each one bolts on and how it grows.` },
    { href: root + 'lab/', title: 'The lab', text: 'Put a build against a wave and watch it fight.', cls: 'lab' },
    { href: root + 'play/', title: 'Play', text: 'Place your first machine.', cls: 'play' },
  ];
  return (
    <section class="mc-sec" id="next" aria-labelledby="mc-next">
      <div class="s-wrap">
        <span class="s-kick">Where next</span>
        <h2 id="mc-next" class="s-h2">Build your own</h2>
        <div class="mc-next">
          {cards.map((c) => <a key={c.href} class={'mc-go' + (c.cls ? ' ' + c.cls : '')} href={c.href}><b>{c.title}</b><span>{c.text}</span><i aria-hidden="true">→</i></a>)}
        </div>
      </div>
    </section>
  );
}

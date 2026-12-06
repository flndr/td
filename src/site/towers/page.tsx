// The Towers page: overview of the eight families, then per family every form through the ages with its real
// stats and prices, the upgrade tracks, the three ability paths with every tier's card, a pick tester, and a
// compare view. Numbers come from src/site/towers/data.ts (the game's own rules, run in the browser).
import { signal, computed } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { SiteNav } from '../shared/nav';
import { FamilyGlyph, PathGlyph, StarI, TriDown } from '../../ui/ages/glyphs';
import { readable } from '../../ui/ages/helpers';
import type { CardNumberSeg } from '../../ui/ages/types';
import { AGES, AGE_IDS } from '../../data/ages';
import { MOVE_PAUSE, MOVE_PRICE, OVERTIME_MUL } from '../../config';
import type { AgeIx, PathIx, StatView, TowerId } from '../../types';
import {
  FAMILIES, FAMILY_ABILITIES, FAMILY_ORDER, FUTURE, PLANS, TIERS, TOWERS, UPGRADES_PER_AGE,
  familyCards, familyForms, type FamilyForms, type FormRow, type TierCard, type UpgradePlan,
} from './data';
import { cardSegs, fieldsFor, fmt, headline, type Field } from './fields';
import { Sprite } from './sprite';
import { SITE_ROOT, buildInfo } from './config';

// ---------------------------------------------------------------------------------------------------------
// state

type Picks = (PathIx | null)[];
const plans = signal<Record<string, UpgradePlan>>({});
const picksOf = signal<Record<string, Picks>>({});
const ageOf = signal<Record<string, AgeIx>>({});
const compare = signal<string[]>([]); // form ids "storm.future"
/** Families whose sections have computed their numbers (visible, deep-linked or warmed in idle time). */
const ready = signal<Record<string, boolean>>({});

const planOf = (f: TowerId): UpgradePlan => plans.value[f] ?? 0;
const pickList = (f: TowerId): Picks => picksOf.value[f] ?? [];
const selAge = (f: TowerId): AgeIx => ageOf.value[f] ?? FAMILIES[f].firstAge;
const ageName = (a: number): string => AGES[a].name.replace(/ Age$/, '');
const rc = (f: TowerId): string => TOWERS[f].color;
const SLOT = ['A', 'B', 'C'] as const;
const NUMERAL = ['I', 'II', 'III', 'IV', 'V'];

function markReady(f: TowerId): void { if (!ready.value[f]) ready.value = { ...ready.value, [f]: true }; }

/** Warms one family per idle slot so that scrolling down finds its numbers done. */
function warmInIdle(): void {
  const ric: (cb: () => void) => void = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: object) => void }).requestIdleCallback
    ? (cb) => (window as unknown as { requestIdleCallback: (cb: () => void, o?: object) => void }).requestIdleCallback(cb, { timeout: 2000 })
    : (cb) => setTimeout(cb, 60);
  let i = 0;
  const next = (): void => {
    while (i < FAMILY_ORDER.length && ready.value[FAMILY_ORDER[i]]) i++;
    if (i >= FAMILY_ORDER.length) return;
    const f = FAMILY_ORDER[i];
    familyForms(f, planOf(f), pickList(f));
    familyCards(f, planOf(f));
    markReady(f);
    ric(next);
  };
  ric(next);
}

// ---------------------------------------------------------------------------------------------------------
// links: #storm, #storm/future, #storm/abilities, #storm/storm.fork.2, #compare=shooter.stone,storm.future

function isAge(s: string): s is (typeof AGE_IDS)[number] { return (AGE_IDS as readonly string[]).includes(s); }

function applyHash(scroll: boolean): void {
  const h = decodeURIComponent(location.hash.replace(/^#/, ''));
  if (!h) return;
  if (h.startsWith('compare')) {
    const ids = h.replace(/^compare=?/, '').split(',').filter(validForm).slice(0, 3);
    if (ids.length) compare.value = ids;
    if (scroll) scrollToId('compare');
    return;
  }
  const [fam, part] = h.split('/');
  if (!(FAMILY_ORDER as readonly string[]).includes(fam)) { if (scroll) scrollToId(h); return; }
  const f = fam as TowerId;
  // compute this family and every one above it now, so the target does not move as sections fill in
  for (const g of FAMILY_ORDER) { markReady(g); if (g === f) break; }
  let target = 'f-' + f;
  if (part && isAge(part)) {
    const a = AGE_IDS.indexOf(part) as AgeIx;
    if (a >= FAMILIES[f].firstAge) { ageOf.value = { ...ageOf.value, [f]: a }; target = 'form-' + f; }
  } else if (part === 'abilities') target = 'ab-' + f;
  else if (part && part in TIERS) target = 'tier-' + part.replace(/\./g, '-');
  else if (part === 'tracks') target = 'tr-' + f;
  if (scroll) scrollToId(target);
}

function scrollToId(id: string): void {
  // two frames: the sections render their numbers first
  // instant (the site's smooth scrolling would still be travelling when sections below fill in), then once
  // more after layout has settled
  const go = () => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
  };
  requestAnimationFrame(() => requestAnimationFrame(() => { go(); setTimeout(go, 250); }));
}

function setHash(h: string): void {
  history.replaceState(null, '', h ? '#' + h : location.pathname + location.search);
}

function validForm(id: string): boolean {
  const [f, a] = id.split('.');
  return (FAMILY_ORDER as readonly string[]).includes(f) && isAge(a) && AGE_IDS.indexOf(a) >= FAMILIES[f as TowerId].firstAge;
}

function toggleCompare(id: string): void {
  const cur = compare.value;
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-3);
  compare.value = next;
}

// ---------------------------------------------------------------------------------------------------------
// small pieces

function unlockLine(f: TowerId): string {
  const a = FAMILIES[f].unlockTech;
  return a === 0 ? 'Ready from the first wave' : `Unlocks when one of your towers reaches the ${AGES[a].name}`;
}

function Segs({ segs, tint }: { segs: CardNumberSeg[]; tint: string }) {
  if (!segs.length) return null;
  return (
    <span class="tw-nums" style={{ '--pt': tint }}>
      {segs.map((s, i) => (
        <span key={i} class="tw-nums-seg">
          {i > 0 && <span class="tw-nums-sep"> · </span>}
          {s.kind === 'text' ? <b class="gain">{s.text}</b> : (
            <span class={s.dir}>
              {s.dir === 'loss' && <TriDown />}
              {s.label && <>{s.label} </>}{s.before} → <b>{s.after}{s.unit ?? ''}</b>
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

function Seg<T extends string | number>({ label, value, options, onPick }: {
  label: string; value: T; options: { id: T; text: string; hint?: string }[]; onPick: (v: T) => void;
}) {
  return (
    <div class="tw-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.id)} type="button" class={'tw-seg-b' + (o.id === value ? ' on' : '')} aria-pressed={o.id === value}
          title={o.hint} onClick={() => onPick(o.id)}>{o.text}</button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// overview

function Overview() {
  return (
    <section class="tw-sec" id="overview" aria-labelledby="ov-h">
      <div class="s-wrap">
        <span class="s-kick">The eight families</span>
        <h2 class="tw-h2" id="ov-h">Who does what</h2>
        <p class="tw-lead">Each family keeps its job in every age and changes its form at every Advance. Tap one for its forms, numbers and abilities.</p>
        <ul class="tw-ov">
          {FAMILY_ORDER.map((f) => {
            const fam = FAMILIES[f];
            const last = fam.forms[fam.forms.length - 1];
            return (
              <li key={f}>
                <a class="tw-ov-card" href={'#' + f} style={{ '--rc': rc(f) }} onClick={(e) => { e.preventDefault(); location.hash = f; }}>
                  <Sprite family={f} age={fam.firstAge} size={64} />
                  <span class="tw-ov-txt">
                    <span class="tw-ov-name">{TOWERS[f].name}<span class="tw-role">{TOWERS[f].role}</span></span>
                    <span class="tw-ov-blurb">{TOWERS[f].blurb}</span>
                    <span class="tw-ov-meta">{fam.forms[0].name} → {last.name} · {fam.forms.length} forms</span>
                    <span class="tw-ov-meta">{unlockLine(f)}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// one family

function FamilySection({ f }: { f: TowerId }) {
  const ref = useRef<HTMLElement>(null);
  const isReady = !!ready.value[f];
  useEffect(() => {
    if (isReady || !ref.current || typeof IntersectionObserver === 'undefined') { if (!isReady) markReady(f); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { markReady(f); io.disconnect(); } }, { rootMargin: '600px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [isReady]);
  const fam = FAMILIES[f];
  const fa = FAMILY_ABILITIES[f];
  return (
    <section class="tw-sec tw-fam" id={'f-' + f} ref={ref} style={{ '--rc': rc(f), '--rct': readable(rc(f), '#0e1420') }} aria-labelledby={'h-' + f}>
      <div class="s-wrap">
        <header class="tw-fam-head">
          <Sprite family={f} age={FUTURE} size={84} />
          <div>
            <span class="tw-kick"><FamilyGlyph id={f} size={14} />{TOWERS[f].role}</span>
            <h2 class="tw-h2" id={'h-' + f}>{TOWERS[f].name}</h2>
            <p class="tw-fam-blurb">{TOWERS[f].blurb}</p>
            <p class="tw-fam-meta">{unlockLine(f)} · {fam.forms.length} forms, {fam.forms[0].name} to {fam.forms[fam.forms.length - 1].name} · {fa.picks} ability picks</p>
          </div>
        </header>
        {isReady ? <FamilyBody f={f} /> : <div class="tw-wait" aria-busy="true">Working out the numbers…</div>}
      </div>
    </section>
  );
}

function FamilyBody({ f }: { f: TowerId }) {
  const plan = planOf(f);
  const picks = pickList(f);
  const data = familyForms(f, plan, picks);
  const plain = picks.some((p) => p !== null && p !== undefined) ? familyForms(f, plan) : data;
  const age = selAge(f);
  const row = data.rows.find((r) => r.age === age) ?? data.rows[0];
  const tracks = TOWERS[f].tracks;
  const planOpts = PLANS.map((p) => ({
    id: p, text: p === 'mix' ? `${tracks[0].name} 3 · ${tracks[1].name} 1 · ${tracks[2].name} 1` : `All ${tracks[p].name}`,
  }));
  return (
    <>
      <div class="tw-ctl">
        <span class="s-lbl">The five upgrades of every age go to</span>
        <Seg label="Upgrades per age" value={plan} options={planOpts} onPick={(v) => { plans.value = { ...plans.value, [f]: v }; }} />
      </div>

      <div class="tw-tabs" role="tablist" aria-label={`${TOWERS[f].name} forms by age`}>
        {data.rows.map((r) => (
          <button key={r.age} role="tab" type="button" aria-selected={r.age === age} class={'tw-tab' + (r.age === age ? ' on' : '')}
            onClick={() => { ageOf.value = { ...ageOf.value, [f]: r.age }; setHash(`${f}/${AGE_IDS[r.age]}`); }}>
            <Sprite family={f} age={r.age} size={44} label={r.name} />
            <span class="tw-tab-age">{ageName(r.age)}</span>
          </button>
        ))}
      </div>

      <FormCard f={f} row={row} data={data} plan={plan} />
      <PickTester f={f} data={data} />
      <Glance f={f} data={data} plain={plain} />
      <Tracks f={f} row={row} />
      <Abilities f={f} plan={plan} />
    </>
  );
}

function priceNote(r: FormRow, prev: FormRow | undefined, build: number): { label: string; v: number } {
  return prev ? { label: `Advance from ${ageName(prev.age)}`, v: prev.advance ?? 0 } : { label: 'Build price', v: build };
}

function FormCard({ f, row, data, plan }: { f: TowerId; row: FormRow; data: FamilyForms; plan: UpgradePlan }) {
  const fam = FAMILIES[f];
  const i = data.rows.indexOf(row);
  const prev = i > 0 ? data.rows[i - 1] : undefined;
  const fields = fieldsFor(f, [row.start.stats, row.full.stats]);
  const unknown = (row.start.stats.dpsKnown === false || row.full.stats.dpsKnown === false) && f !== 'rally' && f !== 'treasury';
  const id = `${f}.${AGE_IDS[row.age]}`;
  const inCmp = compare.value.includes(id);
  const pn = priceNote(row, prev, data.build);
  const tracks = TOWERS[f].tracks;
  const planText = plan === 'mix' ? `3 ${tracks[0].name}, 1 ${tracks[1].name}, 1 ${tracks[2].name}` : `5 ${tracks[plan].name}`;
  const picked = row.paths.map((n, p) => (n > 0 ? `${FAMILY_ABILITIES[f].paths[p].name} ${NUMERAL[n - 1]}` : '')).filter(Boolean);
  return (
    <article class="tw-form" id={'form-' + f} aria-label={`${row.name}, ${AGES[row.age].name}`}>
      <div class="tw-form-head">
        <Sprite family={f} age={row.age} size={112} label={row.name} />
        <div class="tw-form-id">
          <span class="tw-age">{AGES[row.age].name}{row.age === fam.firstAge ? ' · first form' : ''}</span>
          <h3 class="tw-form-name">{row.name}</h3>
          <span class="tw-form-pick">{picked.length ? 'With ' + picked.join(', ') : 'No ability picks'}</span>
          <button type="button" class={'tw-btn-s' + (inCmp ? ' on' : '')} aria-pressed={inCmp} onClick={() => toggleCompare(id)}>
            {inCmp ? 'In compare ✓' : '+ Compare'}
          </button>
        </div>
      </div>
      <div class="tw-form-body">
      <div class="tw-tbl-wrap">
        <table class="tw-tbl">
          <thead>
            <tr><th scope="col"><span class="s-sr">Figure</span></th><th scope="col">Start of age</th><th scope="col">After {UPGRADES_PER_AGE} upgrades</th></tr>
          </thead>
          <tbody>
            {fields.map((x) => <StatTr key={x.key} x={x} a={row.start.stats} b={row.full.stats} />)}
            <tr class="tw-tr-gold"><th scope="row">Track levels</th><td>{row.start.lv.join(' · ')}</td><td>{row.full.lv.join(' · ')}</td></tr>
            <tr class="tw-tr-gold"><th scope="row">Gold spent in total</th><td class="g">{fmt(row.start.spent)}</td><td class="g">{fmt(row.full.spent)}</td></tr>
          </tbody>
        </table>
      </div>
      <dl class="tw-prices">
        <div><dt>{pn.label}</dt><dd class="g">{fmt(pn.v)}</dd></div>
        <div><dt>{UPGRADES_PER_AGE} upgrades ({planText})</dt><dd class="g">{fmt(row.upgrades)}</dd></div>
        {row.age < FUTURE && !Number.isNaN(row.full.next[0]) && <div><dt>Or 1 overtime level of {tracks[0].name} (x{row.full.surcharge})</dt><dd class="g">{fmt(row.full.next[0])}</dd></div>}
        <div><dt>{row.advance !== null ? `Advance to ${ageName(row.age + 1)}` : 'Advance'}</dt><dd class={row.advance !== null ? 'g' : ''}>{row.advance !== null ? fmt(row.advance) : 'last age'}</dd></div>
      </dl>
      {row.spill > 0 && <p class="tw-note">{row.spill} of these upgrades went to {tracks[0].name}: the planned track has reached its cap.</p>}
      {unknown && <p class="tw-note">No damage per second here: these picks change shots in ways the game does not add up into one figure.</p>}
      {row.age === FUTURE && <p class="tw-note">In the Future Age there is no limit of five; the figures show the first five.</p>}
      </div>
    </article>
  );
}

function StatTr({ x, a, b }: { x: Field; a: StatView; b: StatView }) {
  const va = x.value(a), vb = x.value(b);
  return (
    <tr>
      <th scope="row">{x.label}</th>
      <td>{va === null ? '–' : x.show(va)}<Extra x={x} s={a} on={va !== null} /></td>
      <td class={va !== null && vb !== null && Math.abs(vb - va) > 1e-9 ? ((vb > va) === x.up ? 'up' : 'down') : ''}>{vb === null ? '–' : x.show(vb)}<Extra x={x} s={b} on={vb !== null} /></td>
    </tr>
  );
}

/** The note beside a value ("up to 8 targets"), shown under it. */
function Extra({ x, s, on }: { x: Field; s: StatView; on: boolean }) {
  const t = on && x.extra ? x.extra(s) : null;
  return t ? <small class="tw-extra">{t}</small> : null;
}

/** Pick slots: one per pick the family gets; each takes path A, B, C or nothing. */
function PickTester({ f, data }: { f: TowerId; data: FamilyForms }) {
  const fam = FAMILIES[f];
  const fa = FAMILY_ABILITIES[f];
  const picks = pickList(f);
  const [open, setOpen] = useState(picks.some((p) => p !== null && p !== undefined));
  const slots = Array.from({ length: fa.picks }, (_, i) => i);
  const when = (i: number): string => {
    if (fam.buildPick && i === 0) return `When built (${ageName(fam.firstAge)})`;
    const age = fam.firstAge + (fam.buildPick ? i : i + 1);
    return `${ageName(age)} Advance`;
  };
  const set = (i: number, p: PathIx | null) => {
    const next = [...picks];
    while (next.length <= i) next.push(null);
    next[i] = p;
    while (next.length && next[next.length - 1] === null) next.pop();
    picksOf.value = { ...picksOf.value, [f]: next };
  };
  const any = picks.some((p) => p !== null && p !== undefined);
  return (
    <div class="tw-try">
      <button type="button" class="tw-try-h" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>Try ability picks</span>
        <span class="tw-try-s">{any ? 'picks on: numbers above include them' : 'see what picks do to the numbers'}</span>
        <span class="tw-chev" aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <div class="tw-try-b">
          <p class="tw-note">Choose a path for each pick. The form above and the table below then show the tower with those picks, as the game computes it.</p>
          {slots.map((i) => (
            <div class="tw-try-row" key={i}>
              <span class="tw-try-when">Pick {i + 1}<small>{when(i)}</small></span>
              <Seg label={`Pick ${i + 1}`} value={(picks[i] ?? -1) as number}
                options={[{ id: -1, text: '—', hint: 'No pick' }, ...fa.paths.map((p, k) => ({ id: k, text: SLOT[k], hint: p.name }))]}
                onPick={(v) => set(i, v < 0 ? null : (v as PathIx))} />
            </div>
          ))}
          <p class="tw-try-legend">{fa.paths.map((p, k) => <span key={p.id}><b>{SLOT[k]}</b> {p.name}</span>)}</p>
          {any && <button type="button" class="tw-btn-s" onClick={() => { picksOf.value = { ...picksOf.value, [f]: [] }; }}>Clear picks</button>}
          <p class="tw-note">Tower in Future with these picks: {data.rows[data.rows.length - 1].paths.map((n, k) => `${SLOT[k]} ${n}`).join(' · ')}.</p>
        </div>
      )}
    </div>
  );
}

/** Every age in one table: the headline figure and gold, at the end of each age (five upgrades). */
function Glance({ f, data, plain }: { f: TowerId; data: FamilyForms; plain: FamilyForms }) {
  const h = headline(f);
  const withPicks = data !== plain;
  return (
    <div class="tw-glance">
      <h3 class="tw-h3">All ages at a glance</h3>
      <p class="tw-note">Each form with its age's five upgrades{withPicks ? ', with your picks (and without, in grey)' : ''}.</p>
      <div class="tw-tbl-wrap">
        <table class="tw-tbl tw-tbl-g">
          <thead><tr><th scope="col">Form</th><th scope="col">{h.label}</th><th scope="col">Gold spent</th><th scope="col">Next Advance</th></tr></thead>
          <tbody>
            {data.rows.map((r, i) => {
              const v = h.value(r.full.stats);
              const pv = withPicks ? h.value(plain.rows[i].full.stats) : null;
              return (
                <tr key={r.age}>
                  <th scope="row"><a href={`#${f}/${AGE_IDS[r.age]}`} onClick={(e) => { e.preventDefault(); location.hash = `${f}/${AGE_IDS[r.age]}`; }}>{r.name}</a><small>{ageName(r.age)}</small></th>
                  <td>{v === null ? 'not counted' : h.show(v)}<Extra x={h} s={r.full.stats} on={v !== null} />{pv !== null && <small class="tw-was">{h.show(pv)}</small>}</td>
                  <td class="g">{fmt(r.full.spent)}</td>
                  <td class="g">{r.advance !== null ? fmt(r.advance) : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Tracks({ f, row }: { f: TowerId; row: FormRow }) {
  const tracks = TOWERS[f].tracks;
  return (
    <div class="tw-tracks" id={'tr-' + f}>
      <h3 class="tw-h3">Upgrade tracks</h3>
      <p class="tw-note">A tower takes {UPGRADES_PER_AGE} upgrades in each age at the normal price, on any of its three tracks. Then the Advance to the next age is offered: a power step, a new form and one ability pick. Before advancing it may also buy overtime levels, one at a time, each costing x{OVERTIME_MUL} more than the one before relative to the normal price (x{OVERTIME_MUL}, x{OVERTIME_MUL ** 2}, x{OVERTIME_MUL ** 3} …); they are ordinary levels and stay, and the surcharge starts again after the Advance. In the Future Age the upgrades have no limit. Prices below are at the {AGES[row.age].name}.</p>
      <ul class="tw-tr">
        {tracks.map((t, k) => (
          <li key={t.name} class="tw-tr-c">
            <span class="tw-tr-name">{t.name}</span>
            <span class="tw-tr-tip">{t.tip} per level</span>
            <span class="tw-tr-row"><span>Level now</span><b>{row.start.lv[k]}</b></span>
            <span class="tw-tr-row"><span>Next level</span><b class="g">{Number.isNaN(row.start.next[k]) ? 'at cap' : fmt(row.start.next[k])}</b></span>
            {row.age < FUTURE && <span class="tw-tr-row"><span>First overtime level{row.full.surcharge > 1 ? ` (x${row.full.surcharge})` : ''}</span><b class="g">{Number.isNaN(row.full.next[k]) ? 'at cap' : fmt(row.full.next[k])}</b></span>}
            <span class="tw-tr-row"><span>Each level after</span><b>x{t.growth} price</b></span>
            <span class="tw-tr-row"><span>Cap</span><b>{t.max >= 999 ? 'none' : `${t.max} levels`}</b></span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Abilities({ f, plan }: { f: TowerId; plan: UpgradePlan }) {
  const fa = FAMILY_ABILITIES[f];
  const cards = familyCards(f, plan);
  const fam = FAMILIES[f];
  return (
    <div class="tw-ab" id={'ab-' + f}>
      <h3 class="tw-h3">Abilities</h3>
      <p class="tw-note">
        {fa.picks} picks: {fam.buildPick ? `one when built, then one at every Advance to the Future Age` : 'one at every Advance, Bronze to Future'}. A pick takes the next tier of one path, so tier {NUMERAL[1]} of a path needs two picks on it. The number lines are the game's own pick cards for a tower that takes only that path, with its five upgrades of every age; lines that count neighbours count none (the tower stands alone).
      </p>
      <div class="tw-paths">
        {fa.paths.map((p, k) => {
          const tint = readable(p.tint, '#161e2c');
          return (
            <section key={p.id} class="tw-path" style={{ '--pt': tint }} aria-label={`Path ${SLOT[k]}: ${p.name}`}>
              <header class="tw-path-h">
                <PathGlyph id={p.id} size={26} color={tint} />
                <span><b>{p.name}</b><small>Path {SLOT[k]}</small></span>
              </header>
              <p class="tw-path-id">{p.identity}</p>
              <ol class="tw-tiers">
                {cards[k].map((c) => <Tier key={c.id} c={c} f={f} tint={tint} />)}
              </ol>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Tier({ c, f, tint }: { c: TierCard; f: TowerId; tint: string }) {
  const d = TIERS[c.id];
  const segs = cardSegs(c);
  const when = c.atBuild ? `Pick ${c.tier}: when built (${ageName(c.age)})` : `Pick ${c.tier} or later: from the ${ageName(c.age)} Advance`;
  return (
    <li class={'tw-tier' + (d.showpiece ? ' show' : '')} id={'tier-' + c.id.replace(/\./g, '-')}>
      <div class="tw-tier-h">
        <span class="tw-numeral" style={{ color: tint }}>{NUMERAL[c.tier - 1]}</span>
        <b class="tw-tier-name">{d.name}</b>
        {d.showpiece && <span class="tw-star"><StarI size={10} />Showpiece</span>}
      </div>
      <p class="tw-tier-line">{d.line}</p>
      <Segs segs={segs} tint={tint} />
      {d.tradeoff && <p class="tw-trade"><TriDown />{d.tradeoff}</p>}
      <p class="tw-tier-when">{when} · {FAMILIES[f].forms[c.age - FAMILIES[f].firstAge].name}</p>
      <details class="tw-more"><summary>How it works</summary><p>{d.rule}</p></details>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------
// compare

function Compare() {
  const ids = compare.value;
  const items = ids.map((id) => {
    const [f, a] = id.split('.') as [TowerId, string];
    const age = AGE_IDS.indexOf(a as (typeof AGE_IDS)[number]) as AgeIx;
    const d = familyForms(f, planOf(f), pickList(f));
    const r = d.rows.find((x) => x.age === age)!;
    return { id, f, r };
  });
  // union of fields, in first-seen order; values from each form's own family fields
  const keys: { key: string; label: string }[] = [];
  const per = items.map((it) => fieldsFor(it.f, [it.r.full.stats]));
  for (const fs of per) for (const x of fs) if (!keys.some((k) => k.key === x.key)) keys.push({ key: x.key, label: x.label });
  return (
    <section class="tw-sec" id="compare" aria-labelledby="cmp-h">
      <div class="s-wrap">
        <span class="s-kick">Side by side</span>
        <h2 class="tw-h2" id="cmp-h">Compare</h2>
        {!items.length ? (
          <p class="tw-lead">Add up to three forms with “+ Compare” on any form above. Each shows its age's five upgrades and the upgrade plan and picks chosen for its family.</p>
        ) : (
          <>
            <p class="tw-note">Each form after its age's five upgrades, with the plan and picks chosen for its family.</p>
            <div class="tw-tbl-wrap">
              <table class="tw-tbl tw-cmp">
                <thead>
                  <tr>
                    <th scope="col"><span class="s-sr">Figure</span></th>
                    {items.map((it) => (
                      <th scope="col" key={it.id} style={{ '--rc': rc(it.f) }}>
                        <Sprite family={it.f} age={it.r.age} size={56} label={it.r.name} />
                        <span class="tw-cmp-n">{it.r.name}</span>
                        <small>{TOWERS[it.f].name} · {ageName(it.r.age)}</small>
                        <button type="button" class="tw-x" aria-label={`Remove ${it.r.name}`} onClick={() => toggleCompare(it.id)}>×</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k.key}>
                      <th scope="row">{k.label}</th>
                      {items.map((it, i) => {
                        const x = per[i].find((y) => y.key === k.key);
                        const v = x ? x.value(it.r.full.stats) : null;
                        return <td key={it.id}>{v === null || !x ? '–' : x.show(v)}{x && <Extra x={x} s={it.r.full.stats} on={v !== null} />}</td>;
                      })}
                    </tr>
                  ))}
                  <tr><th scope="row">Gold spent in total</th>{items.map((it) => <td key={it.id} class="g">{fmt(it.r.full.spent)}</td>)}</tr>
                  <tr><th scope="row">Next Advance</th>{items.map((it) => <td key={it.id} class="g">{it.r.advance !== null ? fmt(it.r.advance) : '–'}</td>)}</tr>
                </tbody>
              </table>
            </div>
            <button type="button" class="tw-btn-s" onClick={() => { compare.value = []; }}>Clear compare</button>
          </>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// search and jump bar

interface Hit { text: string; sub: string; hash: string; f: TowerId; age: AgeIx }
const INDEX: Hit[] = (() => {
  const out: Hit[] = [];
  for (const f of FAMILY_ORDER) {
    const fam = FAMILIES[f];
    out.push({ text: TOWERS[f].name, sub: `${TOWERS[f].role} family`, hash: f, f, age: fam.firstAge });
    for (const form of fam.forms) out.push({ text: form.name, sub: `${TOWERS[f].name} · ${AGES[form.age].name}`, hash: `${f}/${AGE_IDS[form.age]}`, f, age: form.age });
    for (const p of FAMILY_ABILITIES[f].paths) for (const id of p.tiers) out.push({ text: TIERS[id].name, sub: `${TOWERS[f].name} ability · ${p.name}`, hash: `${f}/${id}`, f, age: fam.firstAge });
  }
  return out;
})();

function Search() {
  const [q, setQ] = useState('');
  const s = q.trim().toLowerCase();
  const hits = s.length < 2 ? [] : INDEX.filter((h) => h.text.toLowerCase().includes(s) || h.sub.toLowerCase().includes(s)).slice(0, 8);
  return (
    <div class="tw-search">
      <label class="s-sr" for="tw-q">Find a tower, form or ability</label>
      <input id="tw-q" type="search" placeholder="Find a tower, form or ability" value={q} autocomplete="off"
        onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      {hits.length > 0 && (
        <ul class="tw-hits">
          {hits.map((h) => (
            <li key={h.hash + h.text}>
              <a href={'#' + h.hash} onClick={() => setQ('')}>
                <Sprite family={h.f} age={h.age} size={36} />
                <span><b>{h.text}</b><small>{h.sub}</small></span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {s.length >= 2 && !hits.length && <p class="tw-note">Nothing called “{q}”.</p>}
    </div>
  );
}

function JumpBar() {
  return (
    <nav class="tw-jump" aria-label="Jump to a family">
      <div class="tw-jump-in">
        {FAMILY_ORDER.map((f) => (
          <a key={f} href={'#' + f} class="tw-jump-a" style={{ '--rc': rc(f) }}>
            <FamilyGlyph id={f} size={16} color={rc(f)} /><span>{TOWERS[f].name}</span>
          </a>
        ))}
        <a href="#compare" class="tw-jump-a">Compare{compareCount.value ? ` (${compareCount.value})` : ''}</a>
      </div>
    </nav>
  );
}
const compareCount = computed(() => compare.value.length);

// ---------------------------------------------------------------------------------------------------------

function Section({ id, kick, title, children }: { id: string; kick: string; title: string; children: ComponentChildren }) {
  return (
    <section class="tw-sec" id={id} aria-labelledby={id + '-h'}>
      <div class="s-wrap">
        <span class="s-kick">{kick}</span>
        <h2 class="tw-h2" id={id + '-h'}>{title}</h2>
        {children}
      </div>
    </section>
  );
}

function BuildLine() {
  const b = buildInfo();
  return (
    <p class="tw-build">
      {b ? <>Numbers from build <b>{b.commit}</b> ({b.date}), </> : <>Numbers from this development copy, </>}
      worked out in your browser from the live game rules: each tower is built, upgraded and advanced by the game itself, then its stats are read back.
    </p>
  );
}

export function TowersPage() {
  useEffect(() => {
    applyHash(true);
    const on = () => applyHash(true);
    window.addEventListener('hashchange', on);
    warmInIdle();
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // keep the compare list in the link while it is open on the compare section
  return (
    <>
      <SiteNav page="towers" root={SITE_ROOT} />
      <main class="s-main tw">
        <section class="tw-hero">
          <div class="s-wrap">
            <span class="s-kick">Towers</span>
            <h1 class="tw-h1">Every tower, every age</h1>
            <p class="tw-lead">Eight families, {FAMILY_ORDER.reduce((n, f) => n + FAMILIES[f].forms.length, 0)} forms. Their real numbers at the start of each age and with its five upgrades, what everything costs, and every ability tier.</p>
            <Search />
            <BuildLine />
          </div>
        </section>
        <JumpBar />
        <Overview />
        {FAMILY_ORDER.map((f) => <FamilySection key={f} f={f} />)}
        <Compare />
        <Section id="how" kick="About these numbers" title="Where the numbers come from">
          <ul class="tw-how">
            <li>Every figure on this page is computed when you open it, by the same code that runs the game. Nothing is typed in by hand, so the page always matches the current build.</li>
            <li>Each tower stands alone, with no perks, no permanent upgrades and no Rally nearby. In a run those multiply the numbers further.</li>
            <li>Advance prices are the normal ones. A tower more than one age ahead of the world pays more for its Advance; the game shows that price on the button.</li>
            <li>Families that start after the Stone Age are built with the levels of the ages they skipped, and their build price includes those levels.</li>
            <li>Damage per second is the game's figure against one target. Beside it, “up to N targets” says how many enemies one shot can hurt; the two are never multiplied together, since a crowd is not always there. A Snare's pulse and a Plague's pools hurt everything in their field. Where an ability changes shots in ways the game does not count, the figure is left out, as in the game.</li>
            <li>Moving a tower, or swapping two, costs {Math.round(MOVE_PRICE * 100)}% of the gold spent on it (for a swap, on the cheaper of the two); a moved tower holds fire for {MOVE_PAUSE} s.</li>
            <li>What each kind of enemy can take is on the <a href={SITE_ROOT + 'enemies/'}>Enemies</a> page.</li>
          </ul>
        </Section>
      </main>
      <footer class="s-foot"><div class="s-wrap"><BuildLine /></div></footer>
    </>
  );
}

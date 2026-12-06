// The windows of the machine screen: what opens when a node, an item or the level is tapped. Each explains its
// subject in plain words and shows what it changes on the machine's sheet: the lines that differ, before and
// after, better in green, worse in red (trade-offs are shown as they are), new lines and effects marked "new".
// Props only: the host hands in the SheetOffer (the sheet before and after); sheet.ts compares the two.
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { ItemDef, NodeId, SheetOffer } from './contract';
import { ITEM_RULES } from './data/items';
import { MASTERY_RULES } from './data/rules';
import { CheckI, ChevI, CloseI, GoldI, LaneGlyph, LockI, NextI, PathGlyph, PlusI } from './glyphs';
import { TREE, ageName, canRefund, cost, lanesOf, lanesRun, levelCap, machinePair, maxLanes, nodeLabel, numeral, overdriveAt, pairOf, reasonText, type MachineBuild, type PairInfo, type Route } from './model';
import { changedOnly, diffOffer, type LineChange, type SectionChange, type SheetDiff, type Tone } from './sheet';
import { nodeWhere, pts, type NodeStatus } from './tree';

const RULES = MASTERY_RULES;
export const ordinal = (n: number): string => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th');

/** Gold as the game writes it ("9,999", "12.4K", "1.24M" ... then "5.77e29"); kept here so the screens do not pull
 *  in the game's whole configuration for one formatter. */
export function fmt(value: number): string {
  const n = Math.floor(value);
  if (n !== n || !isFinite(n)) return n > 0 ? '∞' : '0';
  if (n < 1000) return String(n);
  if (n < 10000) return `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}`;
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi'];
  let u = -1, v = n;
  while (v >= 1000 && u < units.length - 1) { v /= 1000; u++; }
  if (v >= 1000) return n.toExponential(2).replace('+', '');
  return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + units[u];
}

/** A synergy's mark outside the tree: the same two-coloured hexagon, with its rank. */
export function Hex({ a, b, rank, state, size }: { a: string; b: string; rank?: number; state: 'owned' | 'buy' | 'locked'; size: number }): JSX.Element {
  return (
    <svg class={`mt-hex is-${state}`} width={size} height={size} viewBox="-18 -18 36 36" aria-hidden="true" style={{ '--c': a, '--c2': b }}>
      <path class="mt-hex-a" d="M-15 0L-7.5 -13L7.5 -13L15 0Z" />
      <path class="mt-hex-b" d="M15 0L7.5 13L-7.5 13L-15 0Z" />
      {rank !== undefined && <text y="4.2" text-anchor="middle" font-size="11.5" font-weight="700">{numeral(rank - 1)}</text>}
    </svg>
  );
}
export function NodeIcon({ id, state }: { id: NodeId; state: 'owned' | 'buy' | 'locked' }): JSX.Element {
  const n = TREE.nodes[id];
  const lane = TREE.lane[n.lane];
  if (n.kind === 'synergy') return <Hex a={lane.colour} b={TREE.lane[n.laneB].colour} rank={n.rank} state={state} size={48} />;
  return (
    <span class={`mt-ni mt-ni-${n.kind} is-${state}`} style={{ '--c': lane.colour }} aria-hidden="true">
      {n.kind === 'core' ? <b>{numeral(n.grade)}</b> : <PathGlyph id={n.pathId} size={24} />}
    </span>
  );
}

// ---------- what changes on the sheet ----------
const TONE_WORD: Record<Tone, string> = { better: '', worse: 'worse', changed: '', new: 'new', gone: 'gone', same: '' };

function Arrow({ tone, up }: { tone: Tone; up: boolean }): JSX.Element | null {
  if (tone !== 'better' && tone !== 'worse' && tone !== 'changed') return null;
  return <svg class="mt-ch-arrow" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d={up ? 'M5 1L9.2 8.5H0.8Z' : 'M5 9L0.8 1.5H9.2Z'} /></svg>;
}

/** One changed line: label, the value before, the value after, and whether that is better, worse or new. */
export function LineRow({ l, big }: { l: LineChange; big?: boolean }): JSX.Element {
  const up = !!l.before && !!l.after && l.after.value >= l.before.value;
  return (
    <div class={`mt-ch-line is-${l.tone}` + (big ? ' is-big' : '')}>
      <span class="mt-ch-label">{l.label}</span>
      <span class="mt-ch-vals">
        {l.before && l.tone !== 'same' && <span class="mt-ch-before">{l.before.text}</span>}
        {l.before && l.after && l.tone !== 'same' && <span class="mt-ch-to" aria-label="becomes">→</span>}
        {l.after && <b class="mt-ch-after">{l.after.text}</b>}
        <Arrow tone={l.tone} up={up} />
        {TONE_WORD[l.tone] && <i class="mt-ch-tag">{TONE_WORD[l.tone]}</i>}
      </span>
    </div>
  );
}

function SectionBlock({ s }: { s: SectionChange }): JSX.Element {
  const lane = s.mastery ? TREE.lane[s.mastery] : null;
  return (
    <div class={`mt-ch-sec is-${s.tone}`} style={lane ? { '--c': lane.colour } : undefined}>
      <div class="mt-ch-sechead">
        {lane && <span class="mt-ch-glyph"><LaneGlyph id={lane.id} size={14} /></span>}
        <b>{s.title}</b>
        {s.was && s.id !== 'synergies' && <span class="mt-ch-was">was {s.was}</span>}
        {s.tone === 'new' && <i class="mt-ch-tag">new</i>}
        {s.tone === 'gone' && <i class="mt-ch-tag">gone</i>}
      </div>
      {s.lines.map((l) => <LineRow key={l.key} l={s.tone === 'new' ? { ...l, tone: 'same' } : l} />)}
      {s.effects.map((e) => (
        <p key={e.effect.id} class={`mt-ch-effect is-${s.tone === 'new' ? 'same' : e.tone}`}>
          <b>{e.effect.name}</b>{e.tone === 'new' && s.tone !== 'new' && <i class="mt-ch-tag">new</i>}{e.tone === 'gone' && <i class="mt-ch-tag">gone</i>}
          <span>{e.effect.text}</span>
        </p>
      ))}
    </div>
  );
}

/** What an offer changes: the headline figures first, then every section with what differs in it. */
/** A node's or an item's window reads the diff without its bookkeeping: the "Points free" line is left out (the
 *  window names the price and the points at hand; a way of several nodes made it negative), a figure the headline
 *  already shows is not repeated in its section ("Reach" and "Range", damage per second), a Focus of nothing is
 *  not listed, and Focus going down with a spent point is a change, not a loss. */
/** Each thing is said once: a node or item that the sheet lists both as a figure line and as an effect of the
 *  same name keeps the effect (its text carries the figure), and the window's own subject is not repeated as an
 *  effect when that effect only says the window's first line again. */
function tidied(d: SheetDiff, own?: { name: string; line: string }): SheetDiff {
  const skip = (l: LineChange): boolean => l.key === 'pointsLeft' || (l.key === 'focus' && (l.before?.value ?? 0) === 0 && (l.after?.value ?? 0) === 0);
  const calm = (l: LineChange): LineChange => (l.key === 'focus' && l.tone === 'worse' ? { ...l, tone: 'changed' } : l);
  const same = (a: LineChange, b: LineChange): boolean => a.key === b.key && (a.before?.text ?? '') === (b.before?.text ?? '') && (a.after?.text ?? '') === (b.after?.text ?? '');
  const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim();
  const repeatsOwn = (name: string, text: string): boolean => !!own && norm(name) === norm(own.name) && norm(text) === norm(own.line);
  const headline = d.headline.filter((l) => !skip(l)).map(calm);
  const sections = d.sections
    .map((s) => {
      const named = new Set(s.effects.map((e) => norm(e.effect.name)));
      const effects = s.effects.filter((e) => !repeatsOwn(e.effect.name, e.effect.text));
      return {
        ...s,
        lines: s.lines.filter((l) => !skip(l) && !(s.tone === 'changed' && headline.some((h) => same(h, l))) && !named.has(norm(l.label))).map(calm),
        effects,
        emptied: effects.length < s.effects.length,
      };
    })
    .filter((s) => s.lines.length > 0 || s.effects.length > 0 || ((s.tone === 'new' || s.tone === 'gone') && !s.emptied))
    .map(({ emptied: _e, ...s }) => s);
  return { ...d, headline, sections };
}

/** Numbers written into a sentence stand out: the rule's own words, its figures in bold. */
export function Figures({ text }: { text: string }): JSX.Element {
  const parts = text.split(/((?:[+\-−]|\bx)?\d+(?:[.,]\d+)?(?:\s?%)?)/g);
  return <>{parts.map((p, i) => (i % 2 ? <b key={i} class="mt-figure">{p}</b> : p))}</>;
}

/** One number of a combination node's data with the unit its rule gives it ("15%", "3 s", "x2", "1 tile"). */
export function comboFigure(key: string, v: number, rule: string): string {
  const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const n = String(v), p = String(Math.round(v * 1000) / 10);
  const has = (re: string): boolean => new RegExp(re, 'i').test(rule);
  const tiles = `${n} ${v === 1 ? 'tile' : 'tiles'}`;
  const k = key.toLowerCase();
  const secs = has(`(^|[^\\d.])${esc(n)}\\s?(s|seconds?)\\b`);
  // "every 20th shot" is a count, "every 20 s" a time: the rule's own words decide
  if (/^every/.test(k)) {
    if (has(`(^|[^\\d.])${esc(n)}(st|nd|rd|th)\\b`)) return `every ${ordinal(v)}`;
    return secs ? `${n} s` : `every ${ordinal(v)}`;
  }
  if (/mul$|_mul_|^mul/.test(k)) return `x${n}`;
  if (/_from_/.test(k)) return `x${n}`;                                   // reach of another weapon, as a factor
  if (/per_s$|_per_s_|strikes_per_s/.test(k) && v >= 1) return `${n} a second`;
  if (/share|bonus|toll|gilded|exposed|cracked|dose|damage(?!_mul)|^max$|health|hp/.test(k) && v > 0 && v <= 5) return `${p}%`;
  if (/reach|radius|range|tiles?|width|length/.test(k)) return tiles;
  if (/duration|window|seconds|cooldown|delay|gap|pause|time|lasts|interval|life|linger|memory|spotted|charged|loaded/.test(k)) return `${n} s`;
  if (/^max_|kept|machines|enemies|links|carriers|shells|shots|jumps|turns|remembered|counts|pools|steps|restart|^at$|arcs|hits/.test(k)) return n;
  if (v > 0 && v < 1) return !has(`${esc(p)}\\s?%`) && secs ? `${n} s` : `${p}%`;
  if (has(`(^|[^\\d.])x\\s?${esc(n)}(?![\\d.])`)) return `x${n}`;
  if (v > 0 && v <= 3 && has(`(^|[^\\d.])${esc(p)}\\s?%`)) return `${p}%`;
  if (secs) return `${n} s`;
  if (has(`(^|[^\\d.])${esc(n)}\\s?tiles?\\b`)) return tiles;
  return n;
}
/** The words under a combination number: its key in words ("every_payouts": "Payouts", "every": "Interval"). */
export const comboWords = (key: string): string => {
  const w = (key === 'every' ? 'interval' : key.replace(/^every_/, '')).replace(/_/g, ' ').replace(/\bper s\b/, 'a second').trim();
  return w.charAt(0).toUpperCase() + w.slice(1);
};

/** A combination node's own numbers, from its data, with the units of its rule: what the sheet has no line for. */
function ComboNumbers({ numbers, rule }: { numbers: Readonly<Record<string, number>>; rule: string }): JSX.Element | null {
  const list = Object.entries(numbers).filter(([, v]) => typeof v === 'number' && isFinite(v));
  if (!list.length) return null;
  return (
    <div class="mt-nums">
      <span class="mt-lbl">Its numbers</span>
      <div class="mt-nums-grid">
        {list.map(([k, v]) => <span class="mt-nums-fig" key={k}><b>{comboFigure(k, v, rule)}</b><span>{comboWords(k)}</span></span>)}
      </div>
    </div>
  );
}

export function Changes({ offer, title, catalogue, note, tidy, plain, own }: {
  offer: SheetOffer | null; title: string; catalogue?: readonly ItemDef[];
  /** What the two sheets assume, when that is not the machine as it stands. */ note?: string;
  /** Leave the bookkeeping out (see `tidied`): node and item windows. */ tidy?: boolean;
  /** Said when no figure of the sheet moves (a combination node changes how the pair fights, not a stat line). */ plain?: string;
  /** The window's own subject (its name and first line), not repeated as an effect (with `tidy`). */ own?: { name: string; line: string };
}): JSX.Element | null {
  if (!offer) return null;
  const d: SheetDiff = tidy ? tidied(changedOnly(diffOffer(offer)), own) : changedOnly(diffOffer(offer));
  const itemName = (id: string | null): string => (id ? catalogue?.find((it) => it.id === id)?.name ?? id : 'empty');
  // the headline is a summary whose figures come and go with what the machine runs: one that leaves is not a loss
  const head = d.headline.filter((l) => l.tone !== 'gone');
  const figures = head.length + d.sections.reduce((n, s) => n + s.lines.length, 0) + d.slots.length;
  const effects = d.sections.reduce((n, s) => n + s.effects.length, 0);
  return (
    <div class="mt-ch">
      <span class="mt-lbl">{title}</span>
      {note && <p class="mt-ch-none mt-ch-note">{note}</p>}
      {figures === 0 && (effects === 0 || !!plain) && <p class={'mt-ch-none' + (plain ? ' mt-ch-plain' : '')}>{plain ?? 'Nothing on the sheet changes.'}</p>}
      {head.length > 0 && <div class="mt-ch-head">{head.map((l) => <LineRow key={l.key} l={l} big />)}</div>}
      {d.sections.map((s) => <SectionBlock key={s.id} s={s} />)}
      {d.slots.map((sl) => (
        <div key={sl.slot} class="mt-ch-line is-changed">
          <span class="mt-ch-label">Item slot {sl.slot + 1}</span>
          <span class="mt-ch-vals"><span class="mt-ch-before">{itemName(sl.before)}</span><span class="mt-ch-to">→</span><b class="mt-ch-after">{itemName(sl.after)}</b></span>
        </div>
      ))}
    </div>
  );
}

// ---------- the frame every window shares ----------
export function Win({ icon, title, where, colour, onClose, children, actions, cls }: {
  icon: ComponentChildren; title: string; where: ComponentChildren; colour?: string; onClose: () => void; children: ComponentChildren; actions: ComponentChildren; cls?: string;
}): JSX.Element {
  return (
    <div class={'mt-dt' + (cls ? ' ' + cls : '')} style={colour ? { '--c': colour } : undefined}>
      <div class="mt-dt-head">
        {icon}
        <div class="mt-dt-title">
          <h2>{title}</h2>
          <span class="mt-dt-where">{where}</span>
        </div>
        <button class="mt-sq mt-dt-x" aria-label="Close" onClick={onClose}><CloseI size={18} /></button>
      </div>
      {children}
      <div class="mt-dt-act">{actions}</div>
    </div>
  );
}

function Rule({ text, extra, resetOn }: { text: string; extra?: ComponentChildren; resetOn: string }): JSX.Element | null {
  const [more, setMore] = useState(false);
  useEffect(() => { setMore(false); }, [resetOn]);
  if (!text) return null;
  return (
    <div class="mt-dt-rule">
      <button class="mt-dt-more" aria-expanded={more} onClick={() => setMore(!more)}>Full rule <ChevI open={more} size={14} /></button>
      {more && <div class="mt-dt-ruletext"><p><Figures text={text} /></p>{extra}</div>}
    </div>
  );
}

// ---------- a node ----------
export interface NodeWindowProps {
  id: NodeId;
  build: MachineBuild;
  status: NodeStatus;
  /** Unspent points. */
  left: number;
  /** What still has to be bought for it (null when it is owned). */
  route: Route | null;
  /** Every step of that way can be bought now, one after the other. */
  routeOk: boolean;
  /** The sheet before and after buying it, from the host. */
  offer: SheetOffer | null;
  /** Seconds the machine's weapons would stand still after refunding it. */
  refundPause: number;
  onClose: () => void;
  onBuy: () => void;
  onRefund: () => void;
  onBuyRoute: () => void;
  /** Follow the way there as a plan (absent: the host does not follow builds). */
  onFollowRoute?: () => void;
}

export function NodeWindow({ id, build: b, status: st, left, route, routeOk, offer, refundPause, onClose, onBuy, onRefund, onBuyRoute, onFollowRoute }: NodeWindowProps): JSX.Element {
  const n = TREE.nodes[id];
  const lane = TREE.lane[n.lane];
  const price = cost(b, id);
  const install = n.kind === 'core' && n.install;
  const lanes = lanesRun(b);
  const cap = levelCap(b.worldAge);
  const refund = st.state === 'owned' ? canRefund(b, id) : null;
  const blockers = refund && !refund.ok ? refund.blockedBy.map((d) => nodeLabel(d)) : [];
  const block = blockers.length
    ? `${blockers.slice(0, 3).join(', ')}${blockers.length > 3 ? ` and ${blockers.length - 3} more` : ''} ${blockers.length === 1 ? 'depends' : 'depend'} on it. Refund ${blockers.length === 1 ? 'that' : 'those'} first.`
    : '';
  // a second mastery: the combination it makes with the first, and the Focus it ends
  const run = lanesOf(b);
  const second = install && st.state !== 'owned' && run.length === 1 && maxLanes() >= 2;
  const fuse = second ? pairOf(run[0], n.lane) : null;
  const focusEnds = second ? Math.max(0, left) * (RULES.focus?.pctPerPoint ?? 0) : 0;
  return (
    <Win cls={`is-${st.state}`} colour={lane.colour} icon={<NodeIcon id={id} state={st.state} />} title={n.name} where={nodeWhere(n)} onClose={onClose}
      actions={
        <>
          {st.state === 'owned' && (
            <button class="mt-big mt-big-refund" disabled={!!block} onClick={onRefund}>
              Refund<small>{pts(price)} back{refundPause > 0 ? ` · weapons pause ${refundPause} s` : ''}</small>
            </button>
          )}
          {st.state === 'buy' && <button class="mt-big mt-big-buy" onClick={onBuy}>Buy<small>{pts(price)}</small></button>}
          {st.state === 'locked' && routeOk && (
            <button class="mt-big mt-big-buy" onClick={onBuyRoute}>Buy the way there<small>{route!.nodes.length} nodes · {pts(route!.cost)}</small></button>
          )}
          {st.state === 'locked' && !routeOk && <button class="mt-big" disabled>Locked<small>{reasonText(st.check.reasons[0])}</small></button>}
          {st.state === 'locked' && !routeOk && onFollowRoute && route && route.nodes.length > 0 && !st.check.reasons.some((x) => x.kind === 'lanes') && (
            <button class="mt-big mt-big-alt" onClick={onFollowRoute}><span><NextI size={15} /> Follow</span><small>buy it step by step</small></button>
          )}
        </>
      }>
      <div class="mt-dt-chips">
        <span class={`mt-chip mt-chip-${st.state}`}>
          {st.state === 'owned' ? <><CheckI size={13} /> Installed</> : st.state === 'buy' ? <><PlusI size={13} /> Can buy now</> : <><LockI size={13} /> Locked</>}
        </span>
        <span class="mt-chip mt-chip-cost">{st.state === 'owned' ? `Refund: ${pts(price)}` : `Cost: ${pts(price)}`}</span>
        {install && st.state !== 'owned' && <span class="mt-chip mt-chip-note">{ordinal(lanes + 1)} lane</span>}
        {st.state === 'locked' && route && route.cost > 0 && (
          <span class="mt-chip mt-chip-note">{route.nodes.length > 1 ? `The way there: ${pts(route.cost)}` : `Needs ${pts(route.cost)}`} · you have {Math.max(0, left)}</span>
        )}
      </div>

      <p class="mt-dt-line"><Figures text={n.line} /></p>
      {n.kind === 'synergy' && <ComboNumbers numbers={n.def.numbers} rule={n.rule} />}
      {install && (
        <p class="mt-dt-sub">
          {st.state === 'owned'
            ? `Installing is priced by how many lanes the machine runs, so a refund gives back the price of its ${ordinal(lanes)} lane.`
            : `Each lane a machine adds costs more to install (${RULES.cost.install.slice(0, 4).join(', ')}, ...). This would be its ${ordinal(lanes + 1)}: ${pts(price)}.`}
        </p>
      )}
      {n.kind === 'tier' && <p class="mt-dt-sub"><b>{lane.paths[n.path].name}:</b> {lane.paths[n.path].identity}{n.last ? ' This is the end of the branch.' : ''}</p>}
      {n.kind === 'tier' && n.tradeoff && <p class="mt-dt-trade"><b>Trade-off:</b> {n.tradeoff}</p>}

      {fuse && <p class="mt-dt-fuse"><Hex a={TREE.lane[fuse.a].colour} b={TREE.lane[fuse.b].colour} state="buy" size={22} /><span>With {TREE.lane[run[0]].title} it makes <b>{fuse.name}</b>{fuse.line ? `: ${fuse.line}` : '.'}</span></p>}
      {focusEnds > 0 && <p class="mt-dt-trade"><b>Focus ends:</b> a one-mastery machine has +{focusEnds}% for its {left} spare {left === 1 ? 'point' : 'points'}. A second mastery takes that away.</p>}

      <Changes offer={offer} tidy own={{ name: n.name, line: n.line }} title={st.state === 'owned' ? 'What it gives this machine' : 'What it changes on this machine'}
        plain={n.kind === 'synergy' ? 'Changes how the pair fights. Its numbers are above, the full rule below.' : undefined}
        note={st.state === 'locked' && route && route.nodes.length > 1 ? `Counted with the ${route.nodes.length - 1} ${route.nodes.length === 2 ? 'node' : 'nodes'} before it already bought.` : undefined} />

      {st.state === 'locked' && (
        <ul class="mt-dt-why">
          {st.check.reasons.map((r, i) => (
            // the Locked button already says the first reason (points excepted: the line adds what a level gives)
            i === 0 && !routeOk && r.kind !== 'points' ? null
              : <li key={i}><LockI size={14} /> <span>{reasonText(r)}{r.kind === 'points' && b.level < cap ? '. A level gives one more.' : ''}</span></li>
          ))}
        </ul>
      )}
      {st.state !== 'owned' && route && route.nodes.length > 1 && (
        <div class="mt-dt-route">
          <span class="mt-lbl">The way there: {route.nodes.length} nodes, {pts(route.cost)} in all (you have {left})</span>
          <ol>
            {route.nodes.map((rid) => (
              <li key={rid} class={rid === id ? 'is-goal' : ''} style={{ '--c': TREE.lane[TREE.nodes[rid].lane].colour }}><span>{nodeLabel(rid)}</span></li>
            ))}
          </ol>
        </div>
      )}
      {block && <p class="mt-dt-block"><LockI size={14} /> <span>{block}</span></p>}
      <Rule text={n.rule} resetOn={id} />
    </Win>
  );
}

// ---------- the level ----------
export interface LevelQuoteLike { levels: number; cost: number; fullCost?: number; toLevel?: number; points?: number; overdrive?: number }
export interface LevelWindowProps {
  build: MachineBuild;
  /** Level steps offered, as the host's quote takes them: 1, 5, 10, Infinity ("max"). */
  counts: readonly number[];
  quote?: (count: number) => LevelQuoteLike | null;
  /** The sheet before and after one more level. */
  offer: SheetOffer | null;
  gold?: number;
  onClose: () => void;
  onBuyLevel?: (count: number) => void;
}

export function LevelWindow({ build: b, counts, quote, offer, gold, onClose, onBuyLevel }: LevelWindowProps): JSX.Element {
  const cap = levelCap(b.worldAge);
  const od = overdriveAt(b.level, b.worldAge);
  const nextIsOver = b.level >= cap;
  const last = RULES.worldAges.length - 1;
  return (
    <Win cls="mt-win-level" icon={<span class="mt-ni mt-ni-level" aria-hidden="true"><b>{b.level}</b></span>} title={`Level ${b.level}`}
      where={od > 0 ? `${cap} with points + ${od} overdrive` : `cap ${cap} in the ${ageName(b.worldAge)}`} onClose={onClose}
      actions={onBuyLevel ? counts.map((c) => {
        const q = quote?.(c) ?? null;
        const n = q ? q.levels : c === Infinity ? 0 : c;
        const off = !!q && q.levels === 0;
        return (
          <button key={String(c)} class={'mt-big' + (c === counts[0] ? ' mt-big-buy' : ' mt-big-alt')} disabled={off} onClick={() => onBuyLevel(c)}>
            {c === Infinity ? 'Max' : `+${c}`}{c === Infinity && n > 0 ? ` (+${n})` : ''}
            {q && <small><GoldI size={10} /> {fmt(q.cost)}{off ? ' needed' : ''}</small>}
          </button>
        );
      }) : null}>
      <p class="mt-dt-line">
        {nextIsOver
          ? 'The next level is an overdrive level: the same power, no point.'
          : `Every level gives one mastery point and +${RULES.perLevel.damagePct}% damage.`}
      </p>
      <p class="mt-dt-sub">
        {nextIsOver
          ? (b.worldAge < last
            ? `The ${ageName(b.worldAge)} gives points up to level ${cap}. Overdrive levels bought now become points when the ${ageName(b.worldAge + 1)} raises the cap to ${levelCap(b.worldAge + 1)}.`
            : `A machine never holds more than ${RULES.pointCap} points. Levels past that still make it stronger.`)
          : `Points come up to level ${cap} in the ${ageName(b.worldAge)}; past that a level is overdrive: power only.`}
        {gold !== undefined ? ` You have ${fmt(gold)} gold.` : ''}
      </p>
      <Changes offer={offer} title="What one more level changes" />
    </Win>
  );
}

// ---------- an item ----------
export const RARITY_WORD: Record<string, string> = { common: 'Common', rare: 'Rare', epic: 'Epic' };

export function ItemIcon({ item, size = 46 }: { item: ItemDef; size?: number }): JSX.Element {
  const lane = item.mastery ? TREE.lane[item.mastery] : null;
  return (
    <span class={`mt-it-icon is-${item.rarity}`} style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true">
      {lane ? <LaneGlyph id={lane.id} size={Math.round(size * 0.48)} /> : (
        <svg width={Math.round(size * 0.5)} height={Math.round(size * 0.5)} viewBox="0 0 20 20">
          <path d="M10 2.5L16.5 6.2V13.8L10 17.5L3.5 13.8V6.2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" />
          <path d="M10 6.5V13.5M6.5 10H13.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </svg>
      )}
    </span>
  );
}

/** May an item be fitted, as the host or the screen worked it out (the game's fitQuote). */
export interface FitCheck { ok: boolean; reason?: string | null; slot?: number; idle?: boolean }
const FIT_WHY: Record<string, string> = {
  unknown: 'This item is not known here.',
  use: 'It is used from the stash at once: it is not fitted to a machine.',
  stash: 'You do not hold this item.',
  machine: 'This machine cannot take items.',
  slot: 'That slot does not exist on this machine.',
  full: 'Every slot is taken: take an item off first.',
  duplicate: 'This machine already carries one: a machine fits one of each.',
};

export interface ItemWindowProps {
  item: ItemDef;
  build: MachineBuild;
  /** The slot it sits in, or null when it is not fitted. */
  slot: number | null;
  /** Whether it can be fitted, into which slot, and whether it would do nothing here. */
  check: FitCheck;
  /** Fitting it (not fitted) or taking it off (fitted): the sheet before and after. */
  offer: SheetOffer | null;
  catalogue: readonly ItemDef[];
  /** Seconds the machine's weapons pause when it is taken off. Default: ITEM_RULES.unfitPause. */
  pause?: number;
  onClose: () => void;
  onFit?: () => void;
  onTakeOff?: () => void;
}

export function ItemWindow({ item, build: b, slot, check, offer, catalogue, pause = ITEM_RULES.unfitPause, onClose, onFit, onTakeOff }: ItemWindowProps): JSX.Element {
  const lane = item.mastery ? TREE.lane[item.mastery] : null;
  const runsLane = !lane || b.nodes.includes(lane.core[0].id);
  const fitted = slot !== null;
  const why = fitted || check.ok ? '' : FIT_WHY[check.reason ?? ''] ?? 'It cannot be fitted to this machine now.';
  const idle = !fitted && check.ok && (check.idle ?? !runsLane);
  return (
    <Win cls={`mt-win-item is-${item.rarity}`} colour={lane?.colour} icon={<ItemIcon item={item} />} title={item.name}
      where={<>{RARITY_WORD[item.rarity] ?? item.rarity} item{lane ? ` · ${lane.title}` : ''}</>} onClose={onClose}
      actions={
        fitted
          ? (onTakeOff
            ? <button class="mt-big mt-big-refund" onClick={onTakeOff}>Take off<small>slot {slot + 1} is free again{pause > 0 ? ` · weapons pause ${pause} s` : ''}</small></button>
            : <button class="mt-big" disabled>Fitted<small>in slot {slot + 1}</small></button>)
          : why || !onFit
            ? <button class="mt-big" disabled>Cannot be fitted<small>{why || 'Fitting is not offered here.'}</small></button>
            : <button class="mt-big mt-big-buy" onClick={onFit}>Fit<small>into slot {(check.slot ?? 0) + 1} · free</small></button>
      }>
      <div class="mt-dt-chips">
        <span class={`mt-chip mt-chip-rarity is-${item.rarity}`}>{RARITY_WORD[item.rarity] ?? item.rarity}</span>
        {fitted ? <span class="mt-chip mt-chip-owned"><CheckI size={13} /> Fitted in slot {slot + 1}</span> : <span class="mt-chip">{item.kind === 'fit' ? 'Takes one slot' : 'Used at once'}</span>}
        {lane && <span class="mt-chip mt-chip-note">{lane.title} only</span>}
      </div>
      <p class="mt-dt-line">{item.line}</p>
      {idle && (lanesOf(b).length >= maxLanes()
        ? <p class="mt-dt-trade"><b>Does nothing here, ever:</b> this machine already runs {maxLanes() === 2 ? 'its two masteries' : 'all its masteries'} and {lane?.title ?? 'that mastery'} is not one of them. Fit it to a machine that runs {lane?.title ?? 'it'}.</p>
        : <p class="mt-dt-trade"><b>Does nothing here yet:</b> this machine does not run {lane?.title ?? 'that mastery'}. It can still be fitted, and starts to work once it does.</p>)}
      <Changes offer={offer} tidy own={{ name: item.name, line: item.line }} title={fitted ? 'Taking it off changes' : 'What it changes on this machine'} catalogue={catalogue} />
      {!fitted && why && <ul class="mt-dt-why"><li><LockI size={14} /> <span>{why}</span></li></ul>}
      <Rule text={item.rule} resetOn={item.id} />
    </Win>
  );
}

// ---------- a pair of masteries ----------
export interface PairWindowProps {
  pair: PairInfo;
  build: MachineBuild;
  onClose: () => void;
  /** Load a machine with these two masteries (the preview). */
  onTry?: () => void;
  /** One of its nodes was tapped and this machine runs the pair: open that node. */
  onNode?: (node: NodeId) => void;
}

export function PairWindow({ pair, build: b, onClose, onTry, onNode }: PairWindowProps): JSX.Element {
  const a = TREE.lane[pair.a], z = TREE.lane[pair.b];
  const mine = machinePair(b) === pair;
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { setOpen(null); }, [pair.key]);
  return (
    <Win cls="mt-win-pair" colour={a.colour} icon={<Hex a={a.colour} b={z.colour} state="owned" size={48} />} title={pair.name}
      where={<>{a.title} + {z.title}{mine ? ' · this machine' : ''}</>} onClose={onClose}
      actions={
        <>
          {onTry && <button class="mt-big mt-big-buy" onClick={onTry}>Try it<small>a machine with {a.title} and {z.title}</small></button>}
          {!onTry && <button class="mt-big" disabled>{mine ? 'This machine runs it' : 'A combination'}<small>{mine ? 'its nodes are in the tree' : `install ${a.title} and ${z.title} on one machine`}</small></button>}
        </>
      }>
      <div class="mt-dt-chips">
        <span class="mt-chip" style={{ '--c': a.colour }}><LaneGlyph id={a.id} size={13} /> {a.title}</span>
        <span class="mt-chip" style={{ '--c': z.colour }}><LaneGlyph id={z.id} size={13} /> {z.title}</span>
        {mine && <span class="mt-chip mt-chip-owned"><CheckI size={13} /> This machine</span>}
      </div>
      {pair.line && <p class="mt-dt-line">{pair.line}</p>}
      {pair.fantasy && <p class="mt-dt-sub">{pair.fantasy}</p>}
      {pair.nodes.length === 0 && <p class="mt-dt-sub">The nodes of this combination are not written yet.</p>}
      <ol class="mt-pair-nodes" style={{ '--c': a.colour, '--c2': z.colour }}>
        {pair.nodes.map((n) => (
          <li key={n.id}>
            <Hex a={a.colour} b={z.colour} rank={n.rank} state={b.nodes.includes(n.id) ? 'owned' : 'buy'} size={34} />
            <div>
              <b>{n.name}</b>
              <span class="mt-pair-where">Needs Core {numeral(n.column)} of both · {pts(n.baseCost)}</span>
              <p>{n.line}</p>
              <button class="mt-dt-more" aria-expanded={open === n.id} onClick={() => setOpen(open === n.id ? null : n.id)}>Full rule <ChevI open={open === n.id} size={14} /></button>
              {open === n.id && <div class="mt-dt-ruletext"><p>{n.rule}</p></div>}
              {mine && onNode && <button class="mt-btn mt-pair-open" onClick={() => onNode(n.id)}>Open in the tree</button>}
            </div>
          </li>
        ))}
      </ol>
    </Win>
  );
}

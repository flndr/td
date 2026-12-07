// The node details as a bottom sheet: what the node does, its next rank, the tower's numbers before and after
// (from the model's offer, the same calculation the fight uses), mechanics, trade-off, all ranks, what is
// missing, points now and after, and the Upgrade button. Inspection is always possible; buying only by the button.
import type { JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { CORE_STATS, type NodeDef, type NodeId, type Offer, type OfferLine, type TowerBuild } from '../../contract';
import { buy as modelBuy, formatStat, offer as getOffer, sheet as getSheet, statDef, treeOf } from '../../model';
import { Glyph } from './glyph';
import { shapeOf, treeKind, treeName, treePaths } from './layout';
import { NodeGfx, StarIcon } from './nodegfx';
import { KIND_LABEL, safe, STATE_LABEL } from './util';
import './tree.css';

export interface NodeSheetProps {
  build: TowerBuild;
  nodeId: NodeId;
  onBuy: (id: NodeId) => void;
  onClose: () => void;
  /** Optional (added by the app's author): buy `ranks` ranks at once. With it the sheet offers "Buy 1" and
   *  "Buy all k" with the before and after of the whole purchase whenever two or more ranks can be bought now. */
  onBuyMany?: (id: NodeId, ranks: number) => void;
  /** Optional: a short message from the host (a purchase made, a refusal), shown as a line above the buttons. */
  note?: { text: string; bad: boolean } | null;
}

const CORE = new Set(['dps', ...CORE_STATS.map((s) => s.id)]);
const STAT_GLYPH: Record<string, Parameters<typeof Glyph>[0]['id']> = {
  dps: 'blast', damage: 'damage', rate: 'rate', range: 'range', crit: 'crit', critMult: 'critDamage',
};

export function NodeSheet(props: NodeSheetProps): JSX.Element | null {
  const { build, nodeId, onBuy, onBuyMany, onClose, note } = props;
  const o = safe<Offer | null>(() => getOffer(build, nodeId), null);
  const sheetRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const downOnBackdrop = useRef(false);
  const backdrop = {
    onPointerDown: (e: PointerEvent) => { downOnBackdrop.current = e.target === e.currentTarget; },
    onClick: (e: MouseEvent) => { if (e.target === e.currentTarget && downOnBackdrop.current) closeRef.current(); },
  };
  const prevRank = useRef<{ id: NodeId; rank: number } | null>(null);
  const bumped = !!o && prevRank.current?.id === nodeId && o.rankNow > prevRank.current.rank;
  prevRank.current = o ? { id: nodeId, rank: o.rankNow } : null;

  useLayoutEffect(() => {
    const key = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); } };
    document.addEventListener('keydown', key);
    sheetRef.current?.focus({ preventScroll: true });
    return () => document.removeEventListener('keydown', key);
  }, []);

  // Drag the handle down to close; a tap on it closes too.
  const handleDown = (e: PointerEvent): void => {
    const el = e.currentTarget as HTMLElement;
    const sh = sheetRef.current;
    const y0 = e.clientY;
    el.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent): void => { if (sh) sh.style.transform = `translateY(${Math.max(0, m.clientY - y0)}px)`; };
    const up = (u: PointerEvent): void => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      const dy = u.clientY - y0;
      if (sh) sh.style.transform = '';
      if (u.type === 'pointerup' && (dy > 60 || Math.abs(dy) < 8)) closeRef.current();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  if (!o) {
    return (
      <div class="rt-sheet-wrap" {...backdrop}>
        <section class="rt-sheet" role="dialog" aria-modal="true" aria-label="Node details" tabIndex={-1} ref={sheetRef}>
          <Head title="Node details" onClose={onClose} onHandle={handleDown} />
          <div class="rt-sh-body"><p class="rt-muted">This node cannot be shown yet ({nodeId}).</p></div>
        </section>
      </div>
    );
  }

  const def = o.node;
  const tree = treeOf(def.id);
  const kind = treeKind(tree);
  const pathName = def.path ? treePaths(tree).find((p) => p.id === def.path)?.name : undefined;
  const maxed = o.state === 'maxed';
  const nextRank = Math.min(o.rankNow + 1, o.rankMax);
  const core = o.lines.filter((l) => CORE.has(l.id));
  const other = o.lines.filter((l) => !CORE.has(l.id) && !l.conditional);
  const cond = o.lines.filter((l) => !CORE.has(l.id) && l.conditional);
  const valueOf = (id: string): string => {
    const line = o.lines.find((l) => l.id === id);
    if (line) return line.after;
    return safe(() => {
      const v = getSheet(build).stats[id];
      const d = statDef(id, build);
      return v === undefined ? '?' : d ? formatStat(d, v) : String(v);
    }, '?');
  };
  const fill = (t: string): string => t.replace(/\{([^}]+)\}/g, (_, id: string) => valueOf(id));
  const titleId = `rt-sh-t-${def.id.replace(/[^a-z0-9]/gi, '-')}`;
  const verb = o.rankNow === 0 && o.rankMax === 1 ? 'Unlock' : 'Upgrade';

  // where the rank's text says "+12%" and the tower gains less (percentages add up with what it already has)
  const pctNotes = maxed ? [] : percentNotes(def, o);
  // a rank that changes no number row: show the mechanics its numbers belong to, with their numbers
  const changes = o.lines.some((l) => l.dir !== 'same');
  const related = !maxed && !changes && o.gains.length === 0 ? relatedMechanics(build, def, o.rankNow) : null;

  // every rank that can be bought now, chained rank by rank through the model on a copy of the build
  const all = onBuyMany && o.can ? safe(() => chain(build, def.id), null) : null;
  const many = all && all.n >= 2 ? all : null;

  let reason = '';
  if (!o.can) {
    if (maxed) reason = o.rankMax > 1 ? `All ${o.rankMax} ranks owned` : 'Owned';
    else if (o.state === 'unaffordable') reason = `Need ${o.cost - o.pointsFree} more point${o.cost - o.pointsFree === 1 ? '' : 's'}`;
    else reason = o.blockers[0] ?? STATE_LABEL[o.state];
  }

  return (
    <div class="rt-sheet-wrap" {...backdrop}>
      <section class={`rt-sheet rt-t-${kind}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        ref={sheetRef} data-node={def.id} data-state={o.state}>
        <Head title={maxed ? 'Node details' : 'Upgrade node'} onClose={onClose} onHandle={handleDown} />
        <div class="rt-sh-body">
          <div class={`rt-hero${bumped ? ' rt-bumped' : ''}`}>
            <span class={`rt-hero-node rt-s-${o.state} rt-sh-${shapeOf(def)}`}>
              <NodeGfx def={def} shape={shapeOf(def)} state={o.state} rank={o.rankNow} cost={o.cost} showCost={false} />
            </span>
            <div class="rt-hero-text">
              <h2 id={titleId}>{def.name}</h2>
              <div class="rt-tags">
                <span class={`rt-chip rt-c-${kind}`}>{treeName(tree)}</span>
                {pathName && <span class="rt-chip rt-c-path">{pathName}</span>}
                <span class="rt-kind">{KIND_LABEL[def.kind]}</span>
              </div>
              <div class="rt-rankline">
                <span class="rt-rk" aria-label={maxed ? `Rank ${o.rankNow} of ${o.rankMax}` : `Rank ${o.rankNow} of ${o.rankMax}, next ${nextRank}`}>
                  {maxed ? <>{o.rankNow}/{o.rankMax}</> : <>{o.rankNow}/{o.rankMax}<span class="rt-rk-arrow" aria-hidden="true">&raquo;</span><b>{nextRank}/{o.rankMax}</b></>}
                </span>
                <span class="rt-pips" aria-hidden="true">
                  {Array.from({ length: o.rankMax }, (_, i) => (
                    <span key={i} class={`rt-pip${i < o.rankNow ? ' rt-pip-on' : i === o.rankNow && !maxed ? ' rt-pip-next' : ''}`} />
                  ))}
                </span>
                <span class={`rt-chip rt-c-state rt-cs-${o.state}`}><StateMark state={o.state} />{STATE_LABEL[o.state]}</span>
              </div>
            </div>
          </div>

          <section class="rt-sec">
            <h4 class="rt-h-eff">{maxed || o.rankNow === 0 ? 'Effect' : `Next rank (${nextRank}/${o.rankMax})`}</h4>
            <p class="rt-effect">{fill(o.text)}</p>
          </section>

          {o.state === 'locked' && o.blockers.length > 0 && <Missing blockers={o.blockers} />}


          <section class="rt-sec">
            <h4 class="rt-h-tab">{maxed ? 'Stats' : 'Stat changes (if upgraded)'}</h4>
            <StatTable lines={core} maxed={maxed} />
            {other.length > 0 && <><h4>Other stats</h4><StatTable lines={other} maxed={maxed} /></>}
            {pctNotes.map((t) => <p key={t} class="rt-note rt-pct">{t}</p>)}
            {related && (related.length ? related.map((m) => (
              <div key={m.name} class="rt-mech rt-related">
                <strong>{m.name}</strong><span>{m.text}</span>
                {m.lines.map((l) => <span key={l.label} class="rt-rel-line">{l.label}: <b>{l.text}</b></span>)}
              </div>
            )) : <p class="rt-note">No number of this tower changes with this rank yet.</p>)}
            {cond.length > 0 && (
              <div class="rt-cond">
                <h4><Glyph id="chain" size={15} /> Conditional: not guaranteed</h4>
                <p class="rt-note">Chains, areas, stacks and procs. Not part of direct DPS.</p>
                <StatTable lines={cond} maxed={maxed} />
              </div>
            )}
          </section>

          {many && (
            <section class="rt-sec rt-chain">
              <h4 class="rt-h-tab">All {many.n} ranks <span class="rt-note">to rank {o.rankNow + many.n}/{o.rankMax} · {many.cost} points</span></h4>
              <StatTable lines={many.lines} maxed={false} />
              {many.gains.length > 0 && <p class="rt-note">Switches on: {many.gains.join(', ')}</p>}
            </section>
          )}

          {o.state !== 'locked' && !o.can && !maxed && o.blockers.length > 0 && <Missing blockers={o.blockers} />}

          {o.gains.length > 0 && (
            <section class="rt-sec">
              <h3>{maxed ? 'Mechanics' : 'Switches on'}</h3>
              {o.gains.map((m) => (
                <div key={m.id} class="rt-mech"><strong>{m.name}</strong><span>{fill(m.text)}</span></div>
              ))}
            </section>
          )}

          {o.tradeoff && (
            <section class="rt-sec rt-trade" role="note">
              <h3><WarnIcon /> Trade-off</h3>
              <p>{o.tradeoff}</p>
            </section>
          )}

          {o.ranks.length > 1 && (
            <section class="rt-sec">
              <h3>All ranks</h3>
              <ol class="rt-ranks">
                {o.ranks.map((r) => {
                  const isNext = !r.owned && r.rank === o.rankNow + 1;
                  const tag = r.owned ? 'Owned' : isNext ? 'Next level' : r.rank === o.rankMax ? 'Max level' : 'Later';
                  return (
                    <li key={r.rank} class={r.owned ? 'rt-r-owned' : isNext ? 'rt-r-next' : 'rt-r-later'}>
                      <span class="rt-r-mark" aria-hidden="true">{r.owned ? '✓' : isNext ? '▶' : '○'}</span>
                      <span class="rt-r-head">{tag} ({r.rank}/{o.rankMax})</span>
                      <span class="rt-r-cost"><StarIcon />{r.cost}</span>
                      <span class="rt-r-text">{fill(r.text)}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}
        </div>

        <footer class="rt-sh-foot">
          {note && <p class={`rt-note-line${note.bad ? ' rt-note-bad' : ''}`} role={note.bad ? 'alert' : 'status'}>{note.text}</p>}
          <div class="rt-points">
            <StarIcon />
            <span>Skill points <b>{o.pointsFree}</b></span>
            {!maxed && o.can && <span class="rt-after">&rarr; <b>{o.pointsAfter}</b> after</span>}
          </div>
          {many ? (
            <div class="rt-buy2">
              <button type="button" class="rt-buy rt-buy-one" onClick={() => onBuy(def.id)}>
                <span class="rt-buy-main">Buy 1 rank · {o.cost}<StarIcon /></span>
              </button>
              <button type="button" class="rt-buy rt-buy-all" onClick={() => onBuyMany!(def.id, many.n)}>
                <span class="rt-buy-main">Buy {many.n} ranks · {many.cost}<StarIcon /></span>
              </button>
            </div>
          ) : (
          <button type="button" class="rt-buy" disabled={!o.can} aria-disabled={!o.can}
            onClick={() => { if (o.can) onBuy(def.id); }}>
            <span class="rt-buy-main">
              {maxed ? 'Maxed' : o.can ? verb : o.state === 'excluded' ? 'Excluded' : o.state === 'unaffordable' ? 'Not enough points' : 'Locked'}
              {!maxed && <span class="rt-buy-cost"><StarIcon />{o.cost}</span>}
            </span>
            {reason && <span class="rt-buy-why">{reason}</span>}
          </button>
          )}
        </footer>
      </section>
    </div>
  );
}

/** "+12% of the base value: +9.7% on this tower now", for each percent step of the next rank that the tower
 *  feels differently (by more than half a point) because percentages add up with what it already has. */
function percentNotes(def: NodeDef, o: Offer): string[] {
  const now = o.rankNow > 0 ? def.ranks[o.rankNow - 1]?.mods ?? [] : [];
  const next = def.ranks[o.rankNow]?.mods ?? [];
  const out: string[] = [];
  for (const m of next) {
    if (m.op !== 'pct') continue;
    const was = now.filter((x) => x.stat === m.stat && x.op === 'pct').reduce((a, x) => a + x.value, 0);
    const step = m.value - was;
    const line = o.lines.find((l) => l.id === m.stat);
    const got = line ? parseFloat((line.delta.match(/[+-]?\d+(?:\.\d+)?(?=%)/) ?? [''])[0]) : NaN;
    if (!line || !Number.isFinite(got) || Math.abs(step - got) <= 0.5) continue;
    const sign = (v: number): string => (v > 0 ? '+' : '');
    out.push(`${line.label} ${sign(step)}${+step.toFixed(1)}% of the base value: ${line.delta} on this tower now.`);
  }
  return out;
}

/** The tower's active mechanics whose parameters the node's next rank changes, with their current numbers. */
function relatedMechanics(b: TowerBuild, def: NodeDef, rankNow: number): { name: string; text: string; lines: { label: string; text: string }[] }[] {
  const stats = new Set((def.ranks[rankNow]?.mods ?? []).map((m) => m.stat));
  return safe(() => getSheet(b).mechanics
    .filter((m) => m.def.stats.some((x) => stats.has(x)) || (def.grants ?? []).includes(m.def.id))
    .map((m) => ({ name: m.def.name, text: m.text, lines: m.lines.map((l) => ({ label: l.label, text: l.text })) })), []);
}

/** Buys `id` rank by rank on a copy of the build while the model allows it; the before and after of the whole
 *  purchase as offer lines (dps and every number that changes), from the model's own sheets. */
function chain(b: TowerBuild, id: NodeId): { n: number; cost: number; lines: OfferLine[]; gains: string[] } {
  let x = b, n = 0, cost = 0;
  for (let guard = 0; guard < 10; guard++) {
    const o = getOffer(x, id);
    if (!o.can) break;
    const y = modelBuy(x, id);
    if (!y) break;
    cost += o.cost; x = y; n++;
  }
  const a = getSheet(b), z = getSheet(x);
  const flat = (s: typeof a) => [...s.lines, ...s.mechanics.flatMap((m) => m.lines)];
  const was = new Map(flat(a).map((l) => [l.id, l]));
  const seen = new Set<string>();
  const lines: OfferLine[] = [];
  for (const l of flat(z)) {
    if (seen.has(l.id)) continue;
    seen.add(l.id);
    const p = was.get(l.id);
    if (l.id !== 'dps' && p?.text === l.text) continue;
    const low = !!statDef(l.id, x)?.lowerIsBetter;
    const dir: OfferLine['dir'] = !p ? (low ? 'down' : 'up') : p.value === l.value ? 'same' : (l.value > p.value) !== low ? 'up' : 'down';
    const pct = p && p.value !== 0 && p.value !== l.value ? ((l.value - p.value) / Math.abs(p.value)) * 100 : null;
    const delta = pct === null ? (p ? '' : 'new') : `${pct > 0 ? '+' : ''}${Math.abs(pct) < 10 ? pct.toFixed(1) : Math.round(pct)}%`;
    lines.push({ id: l.id, label: l.label, before: p?.text ?? '—', after: l.text, delta, dir, conditional: l.conditional });
  }
  const gains = z.mechanics.filter((m) => !a.mechanics.some((k) => k.def.id === m.def.id)).map((m) => m.def.name);
  return { n, cost, lines, gains };
}

function Head(p: { title: string; onClose: () => void; onHandle: (e: PointerEvent) => void }): JSX.Element {
  return (
    <header class="rt-sh-head">
      <button type="button" class="rt-handle" aria-label="Close details (or drag down)" onPointerDown={p.onHandle}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); p.onClose(); } }}>
        <span class="rt-handle-bar" />
      </button>
      <span class="rt-sh-title">{p.title}</span>
      <button type="button" class="rt-x" aria-label="Close" onClick={p.onClose}>
        <span class="rt-x-c"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></span>
      </button>
    </header>
  );
}

function Missing(p: { blockers: string[] }): JSX.Element {
  return (
    <section class="rt-sec rt-missing">
      <h3><Glyph id="lock" size={16} /> What is missing</h3>
      <ul>{p.blockers.map((b, i) => <li key={i}>{b}</li>)}</ul>
    </section>
  );
}

function StatTable(p: { lines: OfferLine[]; maxed: boolean }): JSX.Element {
  return (
    <div class={`rt-stats${p.maxed ? ' rt-stats-now' : ''}`} role="table">
      {p.lines.map((l) => (
        <div key={l.id} class={`rt-st rt-st-${l.dir}`} role="row">
          <span class="rt-st-l" role="cell">
            {STAT_GLYPH[l.id] ? <Glyph id={STAT_GLYPH[l.id]} size={15} /> : <span class="rt-st-dot" />}
            {l.id === 'dps' ? 'DPS' : l.label}
          </span>
          {p.maxed ? (
            <span class="rt-st-a" role="cell">{l.before}</span>
          ) : (
            <>
              <span class="rt-st-b" role="cell">{l.before}</span>
              <span class="rt-st-arrow" aria-hidden="true">&raquo;</span>
              <span class="rt-st-a" role="cell">{l.after}</span>
              <span class="rt-st-d" role="cell" aria-label={l.dir === 'same' ? 'unchanged' : `${l.dir === 'up' ? 'better' : 'worse'} ${l.delta}`}>
                {l.dir === 'same' ? '—' : <>{l.dir === 'up' ? '▲' : '▼'} {l.delta}</>}
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

function StateMark(p: { state: Offer['state'] }): JSX.Element {
  const d: Record<Offer['state'], string> = {
    maxed: 'M5 12.5l4.5 4.5L19 7.5',
    owned: 'M5 12.5l4.5 4.5L19 7.5',
    available: 'M12 5v14M5 12h14',
    unaffordable: 'M5 12h14',
    locked: 'M7 11h10v8H7zM9 11V8a3 3 0 0 1 6 0v3',
    excluded: 'M7 7l10 10M17 7L7 17',
  };
  return <svg class="rt-cs-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={d[p.state]} /></svg>;
}

function WarnIcon(): JSX.Element {
  return <svg class="rt-warn" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 3.5 21.5 20h-19z" /><path d="M12 10v4.5M12 17.2v.1" /></svg>;
}

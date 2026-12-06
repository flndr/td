// Reference page "Abilities" (FINAL.md 5.3): family tabs, plan row, three path columns with every
// tier, tier detail sheet, status list, and a marker for what the tower you came from owns.
import { useEffect, useRef, useState } from 'preact/hooks';
import { MOVE_PAUSE, MOVE_PRICE } from '../../config';
import { Numeral } from './common';
import { BackI, CloseI, FamilyGlyph, LockI, PathGlyph, StarI, StatusIcon, STATUS_COLOURS } from './glyphs';
import { NumbersLine } from './PickSheet';
import {
  ageName, firstAge, formName, numeral, picksLine, readable, roleColour, SLOTS, slotIndex, statusesOf, tierById, worksWithChips,
} from './helpers';
import type { AbilityData, AgeIndex, CardNumberSeg, FamilyDef, FamilyId, PathSlot, Split, TierDef } from './types';

export interface ReferenceProps {
  data: AbilityData;
  /** Family tab to open on (the family you came from). */
  family: FamilyId;
  /** Player's tech level: families above it show "from <age>". */
  tech: AgeIndex;
  /** The tower the page was opened from: its owned tiles are filled, its next tiles outlined. */
  tower?: { family: FamilyId; split: Split; age: AgeIndex } | null;
  /** Plans per family: one path per pick number. */
  plans: Partial<Record<FamilyId, PathSlot[]>>;
  onPlanChange?: (family: FamilyId, plan: PathSlot[]) => void;
  /** Open straight on a tier's detail ("?" on a card, long-press on a socket). */
  tierId?: string | null;
  /** Open straight on the status list. */
  statuses?: boolean;
  /** Numbers for the detail sheet at the tower's real values; without it the template is shown. */
  numbersFor?: (tier: TierDef, family: FamilyDef) => CardNumberSeg[];
  onClose: () => void;
}

function templateText(t: TierDef): string {
  return (t.card_numbers ?? '').replace(/\{([^}]*)\}/g, (_m, e: string) => e.replace(/\*/g, ' x ')).replace(/->/g, '→');
}

function TierDetail({ data, tier, family, numbers, fromTower, editing, onAdd, onClose, onTier, onFamily, onStatus }: {
  data: AbilityData; tier: TierDef; family: FamilyDef; numbers: CardNumberSeg[] | null; fromTower: string | null;
  editing: boolean; onAdd: () => void; onClose: () => void;
  onTier: (id: string) => void; onFamily: (id: FamilyId) => void; onStatus: (id: string) => void;
}) {
  const path = family.paths.find((p) => p.tiers.includes(tier))!;
  const tint = readable(path.colour_hint, '#0E1420');
  const chips = worksWithChips(data, tier.works_with);
  const sts = statusesOf(data, tier.id);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [tier.id]);
  return (
    <div class="ag-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section class="ag-detail" role="dialog" aria-modal="true" aria-label={`${tier.name} details`} style={{ '--pt': tint, '--ptraw': path.colour_hint }}>
        <div class="ag-prev" aria-hidden="true">
          <div class="ag-prev-lane" />
          {[0, 1, 2, 3, 4, 5].map((i) => <i key={i} class="ag-prev-dot" style={{ animationDelay: `${-i * 0.5}s` }} />)}
          <span class="ag-prev-tower"><PathGlyph id={path.id} size={30} color={tint} /></span>
          <span class="ag-prev-ring" />
        </div>
        <div class="ag-detail-body" ref={body}>
          <div class="ag-detail-h">
            <span class="ag-detail-name">{tier.name}</span>
            {tier.showpiece && <span class="ag-star-chip"><StarI size={10} />Showpiece</span>}
          </div>
          <span class="ag-detail-path"><PathGlyph id={path.id} size={14} />{family.name} · {path.name} · {numeral(tier.tier)}</span>
          <p class="ag-detail-line">{tier.line}</p>
          <h4 class="ag-lbl">HOW IT WORKS</h4>
          <p class="ag-detail-rule">{tier.rule}</p>
          {tier.card_numbers && (
            <>
              <h4 class="ag-lbl">NUMBERS {fromTower ? `· YOUR ${fromTower.toUpperCase()}` : '· BASE VALUES'}</h4>
              <p class="ag-detail-nums">{numbers ? <NumbersLine segs={numbers} tint={tint} /> : templateText(tier)}</p>
            </>
          )}
          {tier.tradeoff && (<><h4 class="ag-lbl">TRADE-OFF</h4><p class="ag-detail-trade">{tier.tradeoff}</p></>)}
          {chips.length > 0 && (
            <>
              <h4 class="ag-lbl">WORKS WITH</h4>
              <div class="ag-chips">
                {chips.map((c, i) => c.kind === 'text'
                  ? <span key={i} class="ag-chip static">{c.label}</span>
                  : (
                    <button key={i} class="ag-chip" onClick={() => (c.kind === 'tier' ? onTier(c.tierId) : onFamily(c.family))}>
                      {c.kind === 'tier' && <PathGlyph id={c.tierId.split('.').slice(0, 2).join('.')} size={14} />}
                      {c.kind === 'family' && <FamilyGlyph id={c.family} size={14} />}
                      {c.label}
                    </button>
                  ))}
              </div>
            </>
          )}
          {sts.length > 0 && (
            <>
              <h4 class="ag-lbl">STATUSES</h4>
              <div class="ag-chips">
                {sts.map((s) => (
                  <button key={s.id} class="ag-chip" style={{ '--sc': STATUS_COLOURS[s.id] }} onClick={() => onStatus(s.id)}>
                    <StatusIcon id={s.id} size={16} />{s.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <div class="ag-detail-btns">
          <button class="ag-btn ag-later" onClick={onClose}>Close</button>
          {editing && <button class="ag-btn ag-primary" onClick={onAdd}>Add {path.name} to plan</button>}
        </div>
      </section>
    </div>
  );
}

/** What makes a wave hard, one line each (the HUD's next-wave preview marks the same kinds). */
const ENEMY_TRAITS = [
  { id: 'armour', name: 'Armour (Brutes)', glyph: '⛉', colour: '#B9C3D6',
    line: 'Every hit loses a fixed amount (part of it always gets through): many weak hits do little; big hits, Bombards and cracking beat it.' },
  { id: 'shield', name: 'Shields (Wardens)', glyph: '◈', colour: '#8FC7FF',
    line: 'Extra health on top, which refills when the Warden goes unhit for a moment: keep hitting it.' },
  { id: 'menders', name: 'Menders', glyph: '+', colour: '#7FE08A',
    line: 'Heal the enemies around them twice a second: focus them first or burst the whole crowd.' },
] as const;

function StatusList({ data, focus, onBack }: { data: AbilityData; focus: string | null; onBack: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus) list.current?.querySelector(`[data-st="${focus}"]`)?.scrollIntoView({ block: 'center' });
  }, [focus]);
  return (
    <div class="ag-ref ag-statuses" role="dialog" aria-modal="true" aria-label="Statuses">
      <header class="ag-ref-head">
        <button class="ag-btn ag-sq ag-plain" aria-label="Back to abilities" onClick={onBack}><BackI size={20} /></button>
        <h2 class="ag-ref-title">Statuses</h2>
        <span class="ag-sq" />
      </header>
      <div class="ag-ref-body" ref={list}>
        <h3 class="ag-ref-sub">Enemy traits</h3>
        {ENEMY_TRAITS.map((t) => (
          <div key={t.id} data-st={t.id} class="ag-st-row" style={{ '--sc': t.colour }}>
            <span class="ag-trait-ico" aria-hidden="true">{t.glyph}</span>
            <div class="ag-st-txt">
              <span class="ag-st-name">{t.name}</span>
              <span class="ag-st-line">{t.line}</span>
            </div>
          </div>
        ))}
        <h3 class="ag-ref-sub">Board</h3>
        <div class="ag-st-row" data-st="move" style={{ '--sc': '#8FC7FF' }}>
          <span class="ag-trait-ico" aria-hidden="true">⇄</span>
          <div class="ag-st-txt">
            <span class="ag-st-name">Moving towers</span>
            <span class="ag-st-line">Open a tower and tap Move: tap a free tile to move it, or another tower to swap places. A move costs {Math.round(MOVE_PRICE * 100)}% of the gold spent on the tower (a swap: of the cheaper one), and a moved tower does not fire for {MOVE_PAUSE} s.</span>
          </div>
        </div>
        <h3 class="ag-ref-sub">Statuses</h3>
        <p class="ag-ref-intro">Shared by every family. Each enemy carries at most one value of each.</p>
        {data.statuses.map((s) => (
          <div key={s.id} data-st={s.id} class={'ag-st-row' + (focus === s.id ? ' focus' : '')} style={{ '--sc': STATUS_COLOURS[s.id] }}>
            <StatusIcon id={s.id} size={24} />
            <div class="ag-st-txt">
              <span class="ag-st-name">{s.name}</span>
              <span class="ag-st-line">{s.line}</span>
              <span class="ag-st-rule">Stacking: {s.stacking}. Bosses: {s.bosses}.</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Reference(p: ReferenceProps) {
  const { data } = p;
  const [fid, setFid] = useState<FamilyId>(p.family);
  const [detail, setDetail] = useState<string | null>(p.tierId ?? null);
  const [stOpen, setStOpen] = useState<boolean>(!!p.statuses);
  const [stFocus, setStFocus] = useState<string | null>(null);
  const [draft, setDraft] = useState<PathSlot[] | null>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  const f = data.families.find((x) => x.id === fid) ?? data.families[0];
  const rc = roleColour(f);
  const tower = p.tower && p.tower.family === f.id ? p.tower : null;
  const plan = draft ?? p.plans[f.id] ?? [];
  const editing = draft !== null;

  useEffect(() => {
    tabs.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    body.current?.scrollTo(0, 0);
  }, [fid]);

  const goFamily = (id: FamilyId) => { setDraft(null); setFid(id); };
  const goTier = (id: string) => {
    const hit = tierById(data, id);
    if (!hit) return;
    if (hit.family.id !== fid) goFamily(hit.family.id);
    setDetail(id);
  };
  const append = (s: PathSlot) => {
    if (!draft || draft.length >= f.picks) return;
    const used = draft.filter((x) => x === s).length;
    if (used >= f.paths[slotIndex(s)].tiers.length) return;
    setDraft([...draft, s]);
  };
  const detailHit = detail ? tierById(data, detail) : null;

  if (stOpen) return <StatusList data={data} focus={stFocus} onBack={() => { setStOpen(false); setStFocus(null); }} />;

  // Owned / next marker from the tower; in plan edit mode the draft plan is marked instead.
  const mark = (slot: number, tierIdx: number): 'own' | 'next' | 'plan' | '' => {
    if (editing) return tierIdx < plan.filter((x) => x === SLOTS[slot]).length ? 'plan' : '';
    if (!tower) return '';
    if (tierIdx < tower.split[slot]) return 'own';
    if (tierIdx === tower.split[slot]) return 'next';
    return '';
  };

  return (
    <div class="ag-ref" role="dialog" aria-modal="true" aria-label="Abilities" style={{ '--rc': rc, '--rct': readable(rc, '#0E1420') }}>
      <header class="ag-ref-head">
        <button class="ag-btn ag-sq ag-plain" aria-label="Close abilities" onClick={p.onClose}><CloseI size={20} /></button>
        <h2 class="ag-ref-title">Abilities</h2>
        <button class="ag-btn ag-textbtn" onClick={() => setStOpen(true)}>Statuses</button>
      </header>

      <div class="ag-tabs" role="tablist" aria-label="Families" ref={tabs}>
        {data.families.map((x) => {
          const on = x.id === fid;
          const locked = firstAge(x) > p.tech;
          const c = readable(roleColour(x), '#0E1420');
          return (
            <button key={x.id} role="tab" aria-selected={on} class={'ag-tab-chip' + (on ? ' on' : '')} style={{ '--fc': c, '--fraw': roleColour(x) }}
              onClick={() => goFamily(x.id)}>
              <span class="ag-tab-top"><FamilyGlyph id={x.id} size={16} />{x.name}</span>
              {locked && <span class="ag-tab-sub"><LockI size={10} />from {x.starts}</span>}
            </button>
          );
        })}
      </div>

      <div class="ag-ref-body" ref={body}>
        <div class="ag-fam-line">
          <p>{f.summary}</p>
          <span class="ag-fam-picks">{picksLine(f)} · {f.forms.join(' → ')}</span>
        </div>

        <div class="ag-plan-row">
          <span class="ag-lbl">PLAN</span>
          <span class="ag-plan-slots">
            {Array.from({ length: f.picks }, (_, i) => {
              const s = plan[i];
              const path = s ? f.paths[slotIndex(s)] : null;
              return (
                <span key={i} class={'ag-plan-slot' + (path ? ' on' : '')} style={path ? { '--pt': readable(path.colour_hint, '#0E1420') } : undefined}
                  aria-label={`Pick ${i + 1}: ${path ? path.name : 'none'}`}>
                  {path ? <><PathGlyph id={path.id} size={12} />{s}</> : '–'}
                </span>
              );
            })}
          </span>
          {editing ? (
            <>
              <button class="ag-btn ag-textbtn" disabled={!plan.length} onClick={() => setDraft(plan.slice(0, -1))}>Undo</button>
              <button class="ag-btn ag-textbtn on" onClick={() => { p.onPlanChange?.(f.id, draft!); setDraft(null); }}>Done</button>
            </>
          ) : (
            <>
              <button class="ag-btn ag-textbtn" disabled={!p.onPlanChange} onClick={() => setDraft([...(p.plans[f.id] ?? [])])}>Edit</button>
              <button class="ag-btn ag-textbtn" disabled={!p.onPlanChange || !(p.plans[f.id]?.length)} onClick={() => p.onPlanChange?.(f.id, [])}>Clear</button>
            </>
          )}
        </div>
        {editing && <p class="ag-plan-hint">Tap a path heading to add it as the next pick ({plan.length} of {f.picks}).</p>}
        {tower && !editing && (
          <p class="ag-tower-mark"><i class="own" /> owned by your {formName(f, tower.age)} <i class="next" /> its next tiers</p>
        )}

        <div class="ag-cols-head">
          {f.paths.map((x) => {
            const t = readable(x.colour_hint, '#0E1420');
            const inner = (
              <>
                <PathGlyph id={x.id} size={20} color={t} />
                <span class="ag-col-name" style={{ color: t }}>{x.slot} · {x.name}</span>
                <span class="ag-col-id">{x.identity}</span>
              </>
            );
            return editing
              ? <button key={x.id} class="ag-col-h edit" style={{ '--pt': t }} onClick={() => append(x.slot)} aria-label={`Add ${x.name} to the plan`}>{inner}</button>
              : <div key={x.id} class="ag-col-h">{inner}</div>;
          })}
        </div>

        <div class="ag-grid">
          {Array.from({ length: f.picks }, (_, row) => f.paths.map((x, col) => {
            const t = x.tiers[row];
            const m = mark(col, row);
            return (
              <button key={t.id} class={'ag-tile ' + m + (t.showpiece ? ' show' : '')}
                style={{ '--pt': readable(x.colour_hint), '--ptraw': x.colour_hint }}
                aria-label={`${x.name} ${numeral(t.tier)}, ${t.name}${t.showpiece ? ', showpiece' : ''}${m === 'own' ? ', owned' : m === 'next' ? ', next' : ''}`}
                onClick={() => setDetail(t.id)}>
                <span class="ag-tile-h">
                  <Numeral n={numeral(t.tier)} tint={x.colour_hint} />
                  {t.showpiece && <StarI size={11} color="#FFD23F" />}
                </span>
                <span class="ag-tile-name">{t.name}</span>
                <span class="ag-tile-line">{t.line}</span>
              </button>
            );
          }))}
        </div>
        <p class="ag-ref-foot">{f.name} starts in the {ageName(firstAge(f))} Age. <StarI size={11} color="#FFD23F" /> marks each path's showpiece: only reached by putting every pick into that path.</p>
      </div>

      {detailHit && (
        <TierDetail data={data} tier={detailHit.tier} family={detailHit.family}
          numbers={p.numbersFor && tower && detailHit.family.id === tower.family ? p.numbersFor(detailHit.tier, detailHit.family) : null}
          fromTower={tower && detailHit.family.id === tower.family ? formName(detailHit.family, tower.age) : null}
          editing={editing} onAdd={() => { append(detailHit.path.slot); setDetail(null); }}
          onClose={() => setDetail(null)} onTier={goTier} onFamily={(id) => { setDetail(null); goFamily(id); }}
          onStatus={(id) => { setDetail(null); setStFocus(id); setStOpen(true); }} />
      )}
    </div>
  );
}

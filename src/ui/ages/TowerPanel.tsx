// Tower panel, ages version (FINAL.md 5.2): header, stats, waiting pick, the three ability paths as
// tier sockets, the age progress / Advance row, targeting, and the three upgrade tracks.
import type { ComponentChild } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { AgeBadge, Portrait, Price, useLongPress } from './common';
import { ChevronI, CloseI, HelpI, PathGlyph, PickI, StarI, UpI } from './glyphs';
import { ageName, fmt, formName, nextTier, numeral, readable, roleColour, SLOTS } from './helpers';
import type { BuyMul, PathDef, PathSlot, TargetMode, TowerView, TrackView } from './types';

export interface TowerPanelProps {
  tower: TowerView;
  buyMul: BuyMul;
  onBuyMul: (m: BuyMul) => void;
  onUpgrade: (track: 0 | 1 | 2) => void;
  /** Advance tapped: with a plan, pay + advance + take the planned tier; without, open the pick sheet. */
  onAdvance: () => void;
  /** The plan chip on the Advance button: open the pick sheet anyway. */
  onAdvanceChoose: () => void;
  /** "1 pick waiting · Choose". */
  onOpenPick: () => void;
  onMode: (m: TargetMode) => void;
  onSell: () => void;
  onClose: () => void;
  /** Tier detail (reference page, 5.3) for a tier id. Long-press on a socket or "Details". */
  onTierInfo: (tierId: string) => void;
  /** Re-pick the most recent tier (only offered while tower.canChangeLast). */
  onChangeLast?: () => void;
  /** Path row expanded when the panel opens. */
  initialOpen?: PathSlot | null;
  /** MOVE: start choosing a new tile (or a tower to swap with) on the board. */
  onMove?: () => void;
  /** Family-specific block under the stats (Rally champion, Treasury payout); omitted when empty. */
  details?: ComponentChild;
}

/** A two-step button's second state ignores taps this long after it appears (Sell CONFIRM). */
export const CONFIRM_GUARD_MS = 350;
const MODE_LABEL: Record<TargetMode, string> = { first: 'First', strong: 'Strong', last: 'Last', thickest: 'Thickest' };
const MULS: { id: BuyMul; label: string }[] = [{ id: 1, label: 'x1' }, { id: 10, label: 'x10' }, { id: 0, label: 'Max' }];

function Sockets({ path, owned, onLong }: { path: PathDef; owned: number; onLong?: (tierId: string) => void }) {
  return (
    <span class="ag-sockets" aria-hidden="true">
      {path.tiers.map((t, i) => {
        const st = i < owned ? 'own' : i === owned ? 'next' : 'later';
        return <Socket key={t.id} st={st} n={numeral(t.tier)} star={t.showpiece} onLong={onLong ? () => onLong(t.id) : undefined} />;
      })}
    </span>
  );
}
function Socket({ st, n, star, onLong }: { st: string; n: string; star: boolean; onLong?: () => void }) {
  const lp = useLongPress(onLong);
  return (
    <i class={'ag-sock ' + st} {...lp}>
      {st === 'own' ? n : ''}
      {star && <span class="ag-sock-star"><StarI size={8} /></span>}
    </i>
  );
}

function PathRow({ path, owned, open, last, canChange, onToggle, onInfo, onChange }: {
  path: PathDef; owned: number; open: boolean; last: boolean; canChange: boolean;
  onToggle: () => void; onInfo: (id: string) => void; onChange?: () => void;
}) {
  const tint = path.colour_hint;
  const t = readable(tint);
  const nx = nextTier(path, owned);
  const ownedTiers = path.tiers.slice(0, owned);
  return (
    <div class={'ag-path' + (open ? ' open' : '')} style={{ '--pt': t, '--ptraw': tint }}>
      <button class="ag-path-row" aria-expanded={open}
        aria-label={`${path.name}: ${owned} of ${path.tiers.length} tiers${nx ? `, next ${nx.name}` : ', complete'}`}
        onClick={onToggle}>
        <PathGlyph id={path.id} color={t} />
        <span class="ag-path-name">{path.name}</span>
        <Sockets path={path} owned={owned} onLong={onInfo} />
        <span class="ag-path-next">{nx ? nx.name : 'complete'}</span>
        <ChevronI size={14} open={open} />
      </button>
      {open && (
        <div class="ag-path-more">
          <p class="ag-path-owned">
            {ownedTiers.length ? ownedTiers.map((x, i) => (
              <span key={x.id}>{i > 0 && ' · '}<b>{numeral(x.tier)}</b> {x.name}</span>
            )) : <span class="mut">Nothing yet on this path</span>}
          </p>
          {nx && <p class="ag-path-nextline"><span class="mut">Next, </span><b>{nx.name}</b>{nx.showpiece && <span class="ag-star-chip"><StarI size={9} />Showpiece</span>}: {nx.line}</p>}
          <div class="ag-path-acts">
            {last && canChange && onChange && (
              <button class="ag-btn ag-btn-ghost" onClick={onChange}>Change last pick</button>
            )}
            {nx && (
              <button class="ag-btn ag-btn-ghost" onClick={() => onInfo(nx.id)}>
                <HelpI size={16} />{nx.name} details
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function TrackBtn({ tr, i, locked: atStep, mul, onUp }: { tr: TrackView; i: 0 | 1 | 2; locked: boolean; mul: BuyMul; onUp: (t: 0 | 1 | 2) => void }) {
  // At the age limit a track stays buyable one overtime level at a time (tinted, with its surcharge); without an
  // overtime quote (older game, dev fake) it stays locked as before.
  const ot = atStep && tr.overtime !== undefined && !tr.maxed;
  const locked = atStep && !ot;
  // The five-per-age rule is the main limit (the age row says it); a track's lifetime cap shows only when
  // it is close (two levels or fewer left), so nobody plans twelve SPEED upgrades in one age.
  const near = tr.cap !== undefined && tr.cap - tr.level <= 2;
  const lvl = near ? `${tr.level}/${tr.cap}` : `Lv ${tr.level}`;
  const cls = 'ag-up' + (locked ? ' locked' : tr.maxed ? ' maxed' : tr.afford ? '' : ' poor') + (ot ? ' overtime' : '');
  return (
    <button class={cls} disabled={locked || tr.maxed}
      aria-label={`Upgrade ${tr.name}, level ${tr.level}${tr.cap !== undefined ? ` of at most ${tr.cap}` : ''}. ${tr.tip}. ${locked ? 'Advance first' : tr.maxed ? 'Maxed' : ot ? `Overtime level at ${tr.overtime} times the price: ${fmt(tr.cost)} gold` : `Costs ${fmt(tr.cost)} gold`}`}
      onClick={() => onUp(i)}>
      <span class="ag-up-head"><span class="ag-up-name">{tr.name}</span><span class="ag-up-lv">{lvl}</span></span>
      <span class="ag-up-tip">{tr.tip}</span>
      {locked ? <span class="ag-up-lock">Advance first</span>
        : tr.maxed ? <span class="ag-up-max">MAX</span>
          : <span class="ag-up-price"><Price v={tr.cost} poor={!tr.afford} />
            {ot ? <span class="ag-up-ot">x{tr.overtime}</span> : mul !== 1 && (tr.levels ?? 0) > 0 && <span class="ag-up-n">+{tr.levels}</span>}</span>}
    </button>
  );
}

/** Sell, at the far end of the panel (away from a thumb resting on the board). A tower with anything bought
 *  beyond its build price asks once: the first tap turns the button into CONFIRM for a few seconds. */
function SellRow({ sell, confirm, onSell }: { sell: number; confirm: boolean; onSell: () => void }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const id = setTimeout(() => setAsking(false), 3000);
    return () => clearTimeout(id);
  }, [asking]);
  // The CONFIRM state appears under the finger: it ignores taps (and looks not yet live) for 350 ms, so a quick
  // double tap cannot sell.
  const askAt = useRef(0);
  const [live, setLive] = useState(true);
  useEffect(() => {
    if (!asking) { setLive(true); return; }
    setLive(false);
    const id = setTimeout(() => setLive(true), CONFIRM_GUARD_MS);
    return () => clearTimeout(id);
  }, [asking]);
  const tap = () => {
    if (!confirm) { onSell(); return; }
    if (!asking) { askAt.current = performance.now(); setAsking(true); return; }
    if (performance.now() - askAt.current >= CONFIRM_GUARD_MS) onSell();
  };
  return (
    <div class="ag-sell-row">
      <button class={'ag-btn ag-sell' + (asking ? ' asking' : '') + (live ? '' : ' arming')}
        aria-label={asking ? `Confirm: sell for ${fmt(sell)} gold` : `Sell for ${fmt(sell)} gold`} onClick={tap}>
        <span class="ag-sell-l">{asking ? 'CONFIRM' : 'SELL'}</span><Price v={sell} />
      </button>
    </div>
  );
}

export function TowerPanel(p: TowerPanelProps) {
  const t = p.tower;
  const f = t.family;
  const rc = roleColour(f);
  const name = formName(f, t.age);
  const adv = t.advance;
  const atStep = adv.state === 'ready' || adv.state === 'poor';
  const nextForm = t.age < 5 ? formName(f, t.age + 1) : '';
  const [open, setOpen] = useState<PathSlot | null>(p.initialOpen ?? null);
  const planTier = adv.plan ? f.paths.find((x) => x.slot === adv.plan!.slot)?.tiers.find((x) => x.id === adv.plan!.tierId) : null;
  const planPath = adv.plan ? f.paths.find((x) => x.slot === adv.plan!.slot) : null;
  // "More below": the body scrolls (small screens) and its end is not in view.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = () => { const b = bodyRef.current; const m = !!b && b.scrollTop + b.clientHeight < b.scrollHeight - 6; if (m !== more) setMore(m); };
  useLayoutEffect(check);

  return (
    <section class="ag-panel" style={{ '--rc': rc, '--rct': readable(rc, '#0E1420') }} aria-label={`${name} panel`}>
      <header class="ag-pn-head">
        <span class="ag-pn-por">
          <Portrait src={t.portrait} colour={rc} size={44} alt={`${name}, ${ageName(t.age)} Age ${f.name}`} />
          <AgeBadge age={t.age} size="xs" />
        </span>
        <span class="ag-pn-id">
          <span class="ag-pn-name">{name}</span>
          <span class="ag-pn-fam">
            <AgeBadge age={t.age} size="sm" colour={rc} label pips={false} />
            <span class="ag-pn-famname">{f.name}</span>
          </span>
        </span>
        <button class="ag-btn ag-sq" aria-label="Close tower panel" onClick={p.onClose}><CloseI size={18} /></button>
      </header>

      {/* The "More below" chip floats over the body's end (absolute), so showing it never changes the layout. */}
      <div class="ag-pn-bodywrap">
      <div class="ag-pn-body" ref={bodyRef} onScroll={check}>
        {/* Sell sits beside the stats: always in view without scrolling (never half-cut at the fold), and a
            header's height away from the board edge where a thumb rests. */}
        <div class="ag-pn-top">
          <div class="ag-pn-stats">
            <span class="ag-tab">{t.stats}</span>
            {t.boost && <span class="ag-pn-boost">{t.boost}</span>}
          </div>
          <div class="ag-pn-acts">
            {p.onMove && t.moveCost !== undefined && (
              <button class="ag-btn ag-move" aria-label={`Move or swap this tower, from ${fmt(t.moveCost)} gold`} onClick={p.onMove}>
                <span class="ag-sell-l">MOVE</span><Price v={t.moveCost} />
              </button>
            )}
            <SellRow sell={t.sell} confirm={!!t.sellConfirm} onSell={p.onSell} />
          </div>
        </div>
        {p.details}

        {t.pending > 0 && (
          <button class="ag-pn-wait" onClick={p.onOpenPick}>
            <PickI size={18} />
            <span><b>{t.pending} {t.pending === 1 ? 'pick' : 'picks'} waiting</b></span>
            <span class="ag-pn-wait-go">Choose</span>
          </button>
        )}

        <div class="ag-paths" role="group" aria-label="Ability paths"
          style={{ '--nameW': `${Math.max(...f.paths.map((x) => x.name.length)) * 7.8 + 4}px` }}>
          {f.paths.map((path, i) => (
            <PathRow key={path.id} path={path} owned={t.split[i]} open={open === SLOTS[i]}
              last={t.lastSlot === SLOTS[i]} canChange={!!t.canChangeLast}
              onToggle={() => setOpen(open === SLOTS[i] ? null : SLOTS[i])}
              onInfo={p.onTierInfo} onChange={p.onChangeLast} />
          ))}
        </div>

      </div>
      {more && <span class="ag-pn-more" aria-hidden="true">More below ↓</span>}
      </div>
      {/* Targeting, buy amount and the three upgrades never scroll away (375 x 667 shows them all). */}
      <div class="ag-pn-foot">
        {adv.state === 'progress' && (
          <div class="ag-age-row" aria-label={`${ageName(t.age)} upgrades ${adv.bought} of ${adv.per}`}>
            <span class="ag-lbl">{ageName(t.age).toUpperCase()} UPGRADES</span>
            <span class="ag-age-pips" aria-hidden="true">
              {Array.from({ length: adv.per }, (_, i) => <i key={i} class={i < adv.bought ? 'on' : ''} />)}
            </span>
            <span class="ag-age-txt"><b class="ag-tab">{adv.bought} of {adv.per}</b> this age · then Advance to {nextForm}</span>
          </div>
        )}
        {adv.state === 'future' && (
          <div class="ag-age-row future">
            <AgeBadge age={5} size="sm" colour={rc} />
            <span class="ag-age-txt"><b>Future form</b> · upgrades unlimited</span>
          </div>
        )}
        {atStep && (adv.overtime !== undefined) && (
          <div class="ag-age-limit">
            <span><b class="ag-tab">{adv.bought} of {adv.per}</b> this age{(adv.overtime ?? 0) > 0 && <span class="ag-ot-n"> · +{adv.overtime} overtime</span>}</span>
            {adv.hint && <span class="ag-ot-hint">{adv.hint}</span>}
          </div>
        )}
        {atStep && (
          <div class="ag-adv-row">
            <button class={'ag-adv' + (adv.state === 'poor' ? ' poor' : '')} disabled={adv.state === 'poor'}
              aria-label={adv.state === 'poor'
                ? `Advance to ${nextForm} costs ${fmt(adv.cost)} gold, need ${fmt(adv.shortBy ?? 0)} more`
                : `Advance to ${nextForm} for ${fmt(adv.cost)} gold${planTier ? `, takes planned ${planTier.name}` : ''}`}
              onClick={p.onAdvance}>
              <span class="ag-adv-top">
                <UpI size={14} /><span>ADVANCE TO</span>
                <span class="ag-adv-price">{adv.state === 'poor' ? <>Need <Price v={adv.shortBy ?? 0} poor /> more</> : <Price v={adv.cost} />}</span>
              </span>
              <span class="ag-adv-name">{nextForm}</span>
            </button>
            {planTier && planPath && (
              <button class="ag-plan-chip" style={{ '--pt': readable(planPath.colour_hint) }}
                aria-label={`Plan: ${planPath.name} ${numeral(planTier.tier)}, ${planTier.name}. Tap to choose differently`}
                onClick={p.onAdvanceChoose} disabled={adv.state === 'poor'}>
                <span class="ag-lbl">PLAN</span>
                <span class="ag-plan-v"><PathGlyph id={planPath.id} size={14} />{planPath.name} {numeral(planTier.tier)}</span>
              </button>
            )}
          </div>
        )}

          <div class="ag-ctl-row">
            {t.modes.length > 0 || t.modeLocked ? (
              <div class={'ag-seg' + (t.modeLocked ? ' locked' : '') + (t.modes.length > 3 ? ' m4' : '')} role="group" aria-label="Targeting">
                {t.modeLocked
                  ? <button class="ag-seg-b on" disabled>{t.modeLocked}</button>
                  : t.modes.map((m) => (
                    <button key={m} class={'ag-seg-b' + (t.mode === m ? ' on' : '')} aria-pressed={t.mode === m} onClick={() => p.onMode(m)}>
                      {MODE_LABEL[m]}
                    </button>
                  ))}
              </div>
            ) : <div class="ag-mode-note">{t.modeNote ?? ''}</div>}
            <div class="ag-seg ag-seg-mul" role="group" aria-label={atStep ? 'Buy amount (stops at the age step)' : 'Buy amount'}>
              {MULS.map((m) => (
                <button key={m.id} class={'ag-seg-b' + (p.buyMul === m.id ? ' on' : '')} aria-pressed={p.buyMul === m.id}
                  disabled={atStep} onClick={() => p.onBuyMul(m.id)}>{m.label}</button>
              ))}
            </div>
          </div>
          <div class="ag-ups">
            {t.tracks.map((tr, i) => <TrackBtn key={i} tr={tr} i={i as 0 | 1 | 2} locked={atStep} mul={p.buyMul} onUp={p.onUpgrade} />)}
          </div>
      </div>
    </section>
  );
}


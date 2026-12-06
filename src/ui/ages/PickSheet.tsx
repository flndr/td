// Pick sheet (FINAL.md 5.1): the three path cards, first tap selects, then "Take <name>".
import { useRef, useState } from 'preact/hooks';
import { Numeral, Portrait, Price, useLongPress } from './common';
import { CheckI, CloseI, HelpI, InfoI, PathGlyph, StarI, TriDown } from './glyphs';
import { ageName, fmt, formName, nextTier, numeral, picksAtBuild, plural, readable, roleColour, SLOTS, slotIndex } from './helpers';
import type { CardNumberSeg, PathDef, PathSlot, PickOffer, TierDef } from './types';

export interface PickSheetProps {
  offer: PickOffer;
  /** Take the selected tier. `remember`: store this path in the family plan for this pick number. */
  onTake: (slot: PathSlot, remember: boolean) => void;
  /** 'advance': pay, advance and bank the pick. 'build' / 'banked': keep it waiting. 'change': keep the current tier. */
  onLater: () => void;
  /** Close / drag down: spends nothing. */
  onClose: () => void;
  /** (i): the reference page on this family. */
  onFamilyInfo: () => void;
  /** "?" on a card or long-press: that tier's detail. */
  onTierInfo: (tierId: string) => void;
  /** Card selected when the sheet opens (e.g. the plan's path when opened from the plan chip). */
  preselect?: PathSlot | null;
}

export function NumbersLine({ segs, tint }: { segs: CardNumberSeg[]; tint: string }) {
  return (
    <span class="ag-nums" style={{ '--pt': tint }}>
      {segs.map((s, i) => (
        <span key={i} class="ag-nums-seg">
          {i > 0 && <span class="ag-nums-sep"> · </span>}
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

function Card({ path, owned, tier, segs, selected, tag, onSelect, onHelp }: {
  path: PathDef; owned: number; tier: TierDef | null; segs: CardNumberSeg[]; selected: boolean;
  tag: 'PLAN' | 'LAST' | 'NOW' | null; onSelect: () => void; onHelp: (id: string) => void;
}) {
  const t = readable(path.colour_hint);
  const lp = useLongPress(tier ? () => onHelp(tier.id) : undefined);
  if (!tier) {
    return (
      <div class="ag-card done" style={{ '--pt': t }}>
        <PathGlyph id={path.id} color={t} /><span class="ag-card-path">{path.name}</span><span class="mut">complete</span>
      </div>
    );
  }
  return (
    <div class={'ag-card' + (selected ? ' sel' : '') + (tier.showpiece ? ' show' : '')} style={{ '--pt': t, '--ptraw': path.colour_hint }}>
      <button class="ag-card-hit" aria-pressed={selected} {...lp}
        aria-label={`${path.name} ${numeral(tier.tier)}, ${tier.name}${tier.showpiece ? ', showpiece' : ''}. ${tier.line}`}
        onClick={onSelect} />
      <div class="ag-card-r1">
        <PathGlyph id={path.id} color={t} />
        <span class="ag-card-path">{path.name}</span>
        {tag && <span class={'ag-tag ag-tag-' + tag.toLowerCase()}>{tag}</span>}
        <span class="ag-pips" aria-hidden="true">
          {path.tiers.map((x, i) => <i key={x.id} class={i < owned ? 'own' : i === owned ? 'offer' : ''} />)}
        </span>
      </div>
      <button class="ag-card-help" aria-label={`${tier.name} details`} onClick={() => onHelp(tier.id)}><HelpI size={18} /></button>
      <div class="ag-card-r2">
        <Numeral n={numeral(tier.tier)} tint={path.colour_hint} />
        <span class="ag-card-name">{tier.name}</span>
        {tier.showpiece && <span class="ag-star-chip"><StarI size={10} />Showpiece</span>}
      </div>
      <p class="ag-card-line">{tier.line}</p>
      <div class="ag-card-r4">
        <NumbersLine segs={segs} tint={t} />
        {tier.tradeoff && <span class="ag-card-trade"><TriDown />{tier.tradeoff}</span>}
        {tier.works_with && <span class="ag-card-works">Works with: {tier.works_with}</span>}
      </div>
    </div>
  );
}

export function PickSheet(p: PickSheetProps) {
  const o = p.offer;
  const f = o.family;
  const rc = roleColour(f);
  const [sel, setSel] = useState<PathSlot | null>(p.preselect ?? null);
  const [remember, setRemember] = useState(p.preselect ? o.plan == null || o.plan === p.preselect : false);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);

  const pickNo = o.pickIndex + 1;
  const price = o.reason === 'advance' ? o.price ?? 0 : 0;
  const short = Math.max(0, price - o.gold);
  const poor = short > 0;
  const selPath = sel ? f.paths[slotIndex(sel)] : null;
  const selTier = selPath ? nextTier(selPath, o.split[slotIndex(sel!)]) : null;

  const select = (s: PathSlot) => {
    if (s === sel) return; // a second tap does nothing
    setSel(s);
    setRemember(o.plan == null || o.plan === s);
  };

  let sub = `${f.name} · ${ageName(o.age)} Age · pick ${pickNo} of ${f.picks}`;
  if (o.reason === 'build') sub += ' · chosen when built';
  const notes: string[] = [];
  // moreAfter counts the epic perks that follow this sheet (a new tech level), never more ability picks.
  if (o.moreAfter) notes.push(`Then: ${o.moreAfter === 1 ? 'an epic perk' : `${o.moreAfter} epic perks`}.`);
  if (o.reason === 'build' && picksAtBuild(f)) notes.push(`${plural(f)} start in the ${f.starts} Age, so they pick when built.`);
  if (o.reason === 'banked') notes.push('A waiting pick: free, take it now or later.');
  if (o.reason === 'change') notes.push('Change your last pick for free until the next wave starts.');

  let primary: string;
  let primaryOk = !!sel;
  if (!sel || !selTier) { primary = 'Choose a path'; primaryOk = false; }
  else if (o.reason === 'change' && sel === o.current) { primary = `${selTier.name} is taken`; primaryOk = false; }
  else if (poor) { primary = ''; primaryOk = false; }
  else primary = `Take ${selTier.name}`;
  const laterLabel = o.reason === 'change' ? 'Keep' : 'Later';

  const onDown = (e: PointerEvent) => { dragStart.current = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); };
  const onMove = (e: PointerEvent) => { if (dragStart.current !== null) setDrag(Math.max(0, e.clientY - dragStart.current)); };
  const onUp = () => {
    if (dragStart.current === null) return;
    dragStart.current = null;
    if (drag > 80) p.onClose();
    setDrag(0);
  };

  const title = formName(f, o.age);
  return (
    <section class="ag-sheet" role="dialog" aria-modal="true" aria-label={`Choose an ability for ${title}`}
      style={{ '--rc': rc, '--rct': readable(rc, '#0E1420'), transform: drag ? `translateY(${drag}px)` : undefined }}>
      <div class="ag-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <i />
      </div>
      <header class="ag-sh-head" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <Portrait src={o.portrait} colour={rc} size={44} alt={title} />
        <span class="ag-sh-id">
          <span class="ag-sh-title">{title}</span>
          <span class="ag-sh-sub">{sub}</span>
        </span>
        <button class="ag-btn ag-sq ag-plain" aria-label={`${f.name} abilities`} onClick={p.onFamilyInfo}><InfoI size={22} /></button>
        <button class="ag-btn ag-sq ag-plain" aria-label="Close" onClick={p.onClose}><CloseI size={20} /></button>
      </header>
      {notes.length > 0 && <p class="ag-sh-note">{notes.join(' ')}</p>}
      {o.numbersNote && <p class="ag-sh-note ag-sh-basis">{o.numbersNote}</p>}

      <div class="ag-strip" aria-label={`Build so far: ${f.paths.map((x, i) => `${x.name} ${o.split[i]}`).join(', ')}`}>
        <span class="ag-lbl">BUILD</span>
        {f.paths.map((x, i) => (
          <span key={x.id} class="ag-strip-p" style={{ '--pt': readable(x.colour_hint) }} aria-hidden="true">
            <PathGlyph id={x.id} size={13} />
            {x.tiers.map((_, k) => <i key={k} class={k < o.split[i] ? 'own' : ''} />)}
          </span>
        ))}
      </div>

      <div class="ag-cards">
        {f.paths.map((x, i) => {
          const owned = o.split[i];
          const s = SLOTS[i];
          const tag = o.reason === 'change' && o.current === s ? 'NOW' : o.plan === s ? 'PLAN' : o.plan == null && o.last === s ? 'LAST' : null;
          return (
            <Card key={x.id} path={x} owned={owned} tier={nextTier(x, owned)} segs={o.numbers[i]} selected={sel === s}
              tag={tag} onSelect={() => select(s)} onHelp={p.onTierInfo} />
          );
        })}
      </div>

      <div class={'ag-remember' + (sel && selPath ? '' : ' hidden')}>
        {sel && selPath && (
          <button class="ag-check" role="checkbox" aria-checked={remember} onClick={() => setRemember(!remember)}>
            <span class={'ag-box' + (remember ? ' on' : '')}>{remember && <CheckI size={16} />}</span>
            <span>Remember for {plural(f)}: pick {pickNo} → <b style={{ color: readable(selPath.colour_hint, '#0E1420') }}>{selPath.name}</b></span>
          </button>
        )}
      </div>

      <div class="ag-sh-btns">
        <button class="ag-btn ag-later" disabled={o.reason === 'advance' && poor} onClick={p.onLater}>{laterLabel}</button>
        <button class="ag-btn ag-primary" disabled={!primaryOk}
          aria-label={poor ? `Need ${fmt(short)} more gold` : undefined}
          onClick={() => sel && primaryOk && p.onTake(sel, remember)}>
          {poor ? <>Need <Price v={short} poor /> more</> : (
            <>
              <span class="ag-primary-t">{primary}</span>
              {primaryOk && price > 0 && <span class="ag-primary-p"> · <Price v={price} /></span>}
            </>
          )}
        </button>
      </div>
    </section>
  );
}

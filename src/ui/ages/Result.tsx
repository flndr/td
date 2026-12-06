// What a pick or an advance produced: the 48 pt toast above the tower panel (FINAL.md 5.1, "Taps"),
// and the fuller result card (new form, tier gained, Change, what unlocked, epic perk waiting).
import { AgeBadge, Numeral, Portrait } from './common';
import { CloseI, FamilyGlyph, PathGlyph, PerkI, PickI, StarI } from './glyphs';
import { ageName, findTier, formName, numeral, readable, roleColour } from './helpers';
import type { AgeIndex, FamilyDef, Portrait as PortraitT, UnlockInfo } from './types';

export interface ResultToastProps {
  family: FamilyDef;
  age: AgeIndex;
  /** Tier just taken; omit for "Later" (pick banked). */
  tierId?: string | null;
  canChange: boolean;
  onChange: () => void;
  /** Banked: open the waiting pick. */
  onChoose?: () => void;
  onDismiss?: () => void;
}

export function ResultToast(p: ResultToastProps) {
  const name = formName(p.family, p.age);
  const hit = p.tierId ? findTier(p.family, p.tierId) : null;
  const rc = roleColour(p.family);
  const tint = hit ? readable(hit.path.colour_hint, '#0E1420') : readable(rc, '#0E1420');
  return (
    <div class="ag-toast" role="status" style={{ '--pt': tint }}>
      <span class="ag-toast-ico">{hit ? <PathGlyph id={hit.path.id} size={22} /> : <PickI size={22} />}</span>
      <span class="ag-toast-txt">
        <span class="ag-toast-l1"><b>{name}</b> · {hit ? hit.tier.name : 'pick waiting'}</span>
        <span class="ag-toast-l2">{hit ? `${hit.path.name} ${numeral(hit.tier.tier)}` : 'Taken any time from the tower'}</span>
      </span>
      {hit && p.canChange && <button class="ag-btn ag-toast-b" onClick={p.onChange}>Change</button>}
      {!hit && p.onChoose && <button class="ag-btn ag-toast-b" onClick={p.onChoose}>Choose</button>}
      {p.onDismiss && <button class="ag-btn ag-sq ag-plain" aria-label="Dismiss" onClick={p.onDismiss}><CloseI size={16} /></button>}
    </div>
  );
}

export interface ResultCardProps {
  family: FamilyDef;
  /** The tower's age now. */
  age: AgeIndex;
  portrait?: PortraitT;
  /** True when this result came from an advance (shows "was <old form>"); false for a build pick. */
  advanced: boolean;
  tierId?: string | null;
  canChange: boolean;
  /** New tech level, families and epic perk, when this advance raised the tech level. */
  unlock?: UnlockInfo | null;
  /** Level-up perks waiting besides the epic one. */
  onChange: () => void;
  onChoose?: () => void;
  onOpenPerk?: () => void;
  onClose: () => void;
}

export function ResultCard(p: ResultCardProps) {
  const f = p.family;
  const rc = roleColour(f);
  const name = formName(f, p.age);
  const hit = p.tierId ? findTier(f, p.tierId) : null;
  const tint = hit ? readable(hit.path.colour_hint) : rc;
  const u = p.unlock;
  return (
    <section class="ag-result" role="dialog" aria-label={`${name}: result`} style={{ '--rc': rc, '--rct': readable(rc, '#0E1420') }}>
      <header class="ag-res-head">
        <Portrait src={p.portrait} colour={rc} size={64} alt={name} />
        <span class="ag-res-id">
          <span class="ag-lbl ag-rc">{p.advanced ? 'ADVANCED' : 'BUILT'}</span>
          <span class="ag-res-name">{name}</span>
          <span class="ag-res-sub">
            <AgeBadge age={p.age} size="sm" colour={rc} label />
            {p.advanced && p.age > 0 && <span class="mut">was {formName(f, p.age - 1)}</span>}
          </span>
        </span>
        <button class="ag-btn ag-sq ag-plain" aria-label="Close" onClick={p.onClose}><CloseI size={20} /></button>
      </header>

      {hit ? (
        <div class="ag-res-tier" style={{ '--pt': tint }}>
          <PathGlyph id={hit.path.id} size={22} color={tint} />
          <span class="ag-res-tier-t">
            <span class="ag-res-tier-n">
              <Numeral n={numeral(hit.tier.tier)} tint={hit.path.colour_hint} />
              <b>{hit.tier.name}</b>
              {hit.tier.showpiece && <span class="ag-star-chip"><StarI size={10} />Showpiece</span>}
            </span>
            <span class="ag-res-tier-l">{hit.path.name} · {hit.tier.line}</span>
          </span>
          {p.canChange && <button class="ag-btn ag-res-change" onClick={p.onChange}>Change</button>}
        </div>
      ) : (
        <div class="ag-res-tier waiting">
          <PickI size={22} />
          <span class="ag-res-tier-t"><b>1 pick waiting</b><span class="ag-res-tier-l">Choose it from the tower any time; it never expires.</span></span>
          {p.onChoose && <button class="ag-btn ag-res-change" onClick={p.onChoose}>Choose</button>}
        </div>
      )}

      {u && (
        <div class="ag-res-unlock">
          <span class="ag-lbl">TECH LEVEL · {ageName(u.tech).toUpperCase()}</span>
          <p>Your first {ageName(u.tech)} tower{u.families.length ? <>: <b>{u.families.map((x) => x.name).join(' and ')}</b> unlocked.</> : '.'}</p>
          {u.families.length > 0 && (
            <div class="ag-res-fams">
              {u.families.map((x) => (
                <span key={x.id} class="ag-fam-chip" style={{ '--fc': readable(roleColour(x), '#0E1420') }}>
                  <FamilyGlyph id={x.id} size={16} />{x.name}<span class="mut">· {x.forms[0]}</span>
                </span>
              ))}
            </div>
          )}
          {u.epicPerk && (
            <button class="ag-btn ag-perk-btn" onClick={p.onOpenPerk}>
              <PerkI size={18} /><span>Epic perk waiting</span><span class="ag-perk-go">Choose</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

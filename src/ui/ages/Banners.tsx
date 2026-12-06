// World age change banner and tech level banner.
import { AgeBadge, Portrait } from './common';
import { CloseI, FamilyGlyph, PerkI, UpI } from './glyphs';
import { ageName, clampAge, formName, readable, roleColour } from './helpers';
import type { AgeIndex, FamilyDef, Portrait as PortraitT } from './types';

export interface WorldAgeBannerProps {
  /** The age the world has just entered. */
  age: AgeIndex;
  /** What changes, one short line each (board, swarm, next age). Supplied by the game. */
  changes: string[];
  /** The boss that ended the previous age, for the line above the title. */
  defeated?: string;
  /** The age boss got through the gate instead of being killed: say so ("MAMMOTH BROKE THROUGH"). */
  broke?: boolean;
  onClose: () => void;
}

/** "The world has entered the Bronze Age" and what changes. */
export function WorldAgeBanner(p: WorldAgeBannerProps) {
  const a = clampAge(p.age);
  return (
    <section class="ag-banner world" role="alertdialog" aria-label={`The world has entered the ${ageName(a)} Age`}>
      <div class="ag-banner-top">
        <span class="ag-lbl">{p.defeated ? `${p.defeated.toUpperCase()} ${p.broke ? 'BROKE THROUGH' : 'DEFEATED'} · ` : ''}THE WORLD HAS ENTERED</span>
        <button class="ag-btn ag-sq ag-plain" aria-label="Close" onClick={p.onClose}><CloseI size={18} /></button>
      </div>
      <h2 class="ag-banner-h">the {ageName(a)} Age</h2>
      <AgeBadge age={a} size="lg" label={false} />
      <ul class="ag-banner-list">
        {p.changes.map((c, i) => <li key={i}>{c}</li>)}
      </ul>
      <button class="ag-btn ag-primary ag-banner-go" onClick={p.onClose}>Continue</button>
    </section>
  );
}

export interface TechBannerProps {
  /** New tech level. */
  tech: AgeIndex;
  /** The tower that reached it. */
  family: FamilyDef;
  portrait?: PortraitT;
  /** Families unlocked by this tech level (may be empty: Modern and Future unlock none). */
  unlocked: FamilyDef[];
  epicPerk: boolean;
  onOpenPerk: () => void;
  onClose: () => void;
}

/** "Your first Bronze tower": what unlocked, and the epic perk pick. */
export function TechBanner(p: TechBannerProps) {
  const a = clampAge(p.tech);
  const rc = roleColour(p.family);
  return (
    <section class="ag-banner tech" role="alertdialog" aria-label={`Tech level ${ageName(a)}`} style={{ '--rc': rc }}>
      <div class="ag-banner-top">
        <span class="ag-lbl"><UpI size={11} /> TECH LEVEL · {ageName(a).toUpperCase()}</span>
        <button class="ag-btn ag-sq ag-plain" aria-label="Close" onClick={p.onClose}><CloseI size={18} /></button>
      </div>
      <div class="ag-banner-who">
        <Portrait src={p.portrait} colour={rc} size={56} alt={formName(p.family, a)} />
        <span>
          <h2 class="ag-banner-h sm">Your first {ageName(a)} tower</h2>
          <span class="mut">{formName(p.family, a)} reached the {ageName(a)} Age.</span>
        </span>
      </div>
      <AgeBadge age={a} size="md" />
      {p.unlocked.length > 0 ? (
        <div class="ag-banner-fams">
          <span class="ag-lbl">UNLOCKED IN THE BUILD TRAY</span>
          {p.unlocked.map((f) => (
            <span key={f.id} class="ag-fam-row" style={{ '--fc': readable(roleColour(f), '#0E1420') }}>
              <FamilyGlyph id={f.id} size={20} />
              <span><b>{f.name}</b> <span class="mut">· built as {f.forms[0]}</span><br /><span class="ag-fam-sum">{f.summary.split('.')[0]}.</span></span>
            </span>
          ))}
        </div>
      ) : <p class="mut ag-banner-none">No new families this time; your towers can now reach {ageName(a)} forms.</p>}
      {p.epicPerk ? (
        <button class="ag-btn ag-perk-btn" onClick={p.onOpenPerk}>
          <PerkI size={18} /><span>Epic perk to choose</span><span class="ag-perk-go">Choose</span>
        </button>
      ) : <button class="ag-btn ag-primary ag-banner-go" onClick={p.onClose}>Continue</button>}
    </section>
  );
}

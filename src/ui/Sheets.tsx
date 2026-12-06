// Choice sheets and moments over the board: the ability pick sheet, the perk sheet (level-up and epic),
// the world-age banner, the tech-level result card and the reference page. One at a time (store.sheet,
// store.banner), the reference page on top of them.
import { CanvasIcon } from './CanvasIcon';
import { ABILITY_DATA, familyOf } from './abilityData';
import { fmt, rarity } from './data';
import { PickSheet, Reference, ResultCard, WorldAgeBanner } from './ages';
import { act, banner, move, ref, refHelpers, refusal, saveData, sheet, spot, techLevel, type SheetView } from './store';
import type { FamilyId, PathSlot } from './ages/types';

function PickSheetView({ sh }: { sh: Extract<SheetView, { kind: 'pick' }> }) {
  const offer = { ...sh.offer, portrait: <CanvasIcon kind="tower" type={sh.offer.family.id} size={44} tier={sh.offer.age} /> };
  return (
    <div class="sheet-layer">
      <PickSheet key={sh.key} offer={offer}
        preselect={sh.preselect}
        onTake={(slot, remember) => act().takePick(slot, remember)}
        onLater={() => act().laterPick()}
        onClose={() => act().closeSheet()}
        onFamilyInfo={() => act().openRef({ family: sh.offer.family.id })}
        onTierInfo={(id) => act().openRef({ family: sh.offer.family.id, tierId: id })} />
    </div>
  );
}

function PerkSheetView({ sh }: { sh: Extract<SheetView, { kind: 'perk' }> }) {
  const title = sh.epic ? 'EPIC PERK' : `LEVEL ${sh.level}`;
  const sub = sh.epic ? 'New tech level: choose one run-wide perk' : 'Choose one upgrade';
  return (
    <div class="ov ov-perk" role="dialog" aria-label={`${title}: choose a perk`}>
      <div class="perk-head">
        <span class={'perk-lv' + (sh.epic ? ' epic' : '')}>{title}</span>
        <span class="perk-sub">{sub}{sh.more > 0 ? ` · ${sh.more} more after this` : ''}</span>
        {sh.intro && <span class="perk-intro">Level-ups wait under the ✦ badge at the top and never expire. Tap it any time; this first one opened by itself.</span>}
      </div>
      <div class="perk-cards" key={sh.key}>
        {sh.cards.map(({ def, owned }, i) => {
          const r = rarity[def.rarity] ?? rarity[0];
          const cap = def.max != null ? `${owned}/${def.max}` : owned > 0 ? `x${owned}` : '';
          return (
            <button key={def.id} class="perk-card" style={`--rc:${r.color};animation-delay:${i * 60}ms`}
              aria-label={`${def.name}, ${r.name}. ${def.desc}.${owned ? ` Owned ${owned}.` : ''}`}
              onClick={() => act().pickPerk(def.id)}>
              <span class="pc-top">
                <span class="pc-rar">{r.name.toUpperCase()}</span>
                {cap && <span class="pc-own">OWNED {cap}</span>}
              </span>
              <span class="pc-name">{def.name}</span>
              <span class="pc-desc">{def.desc}</span>
            </button>
          );
        })}
      </div>
      <button class="btn mid perk-later" onClick={() => act().laterPerk()}>
        {sh.epic ? 'LATER · KEEP IT WAITING' : 'LATER · AFTER THE NEXT WAVE'}
      </button>
    </div>
  );
}

export function SheetLayer() {
  const sh = sheet.value;
  if (!sh) return null;
  return sh.kind === 'pick' ? <PickSheetView sh={sh} /> : <PerkSheetView sh={sh} />;
}

/** Dims the board and spotlights the picking tower; shifts the board up when it would sit under the sheet. */
/** Red flash on a tile where a build was refused. */
export function RefusedTile() {
  const r = refusal.value;
  if (!r) return null;
  return <div class="refused-tile" key={r.key} aria-hidden="true" style={{ left: `${r.x}px`, top: `${r.y}px`, width: `${r.s}px`, height: `${r.s}px` }} />;
}

/** MOVE on the board: a dot on every free tile, and the confirm chip at the chosen spot. */
export function MoveMarks() {
  const m = move.value;
  if (!m) return null;
  const t = m.target;
  const d = Math.max(6, m.tile * 0.22);
  return (
    <>
      {m.free.map(([c, r]) => (
        <i key={c + ',' + r} class="move-dot" aria-hidden="true"
          style={{ left: `${(c + 0.5) * m.tile - d / 2}px`, top: `${m.top + (r + 0.5) * m.tile - d / 2}px`, width: `${d}px`, height: `${d}px` }} />
      ))}
      {t && (
        <button key={t.c + ',' + t.r} class={'move-chip' + (t.afford ? '' : ' poor') + (t.r < 2 ? ' below' : '')}
          style={{ left: `${t.x + m.tile / 2}px`, top: `${t.r < 2 ? t.y + m.tile : t.y}px` }}
          onClick={() => act().moveConfirm()}>
          {!t.afford ? `Need ${fmt(t.cost)} gold` : t.kind === 'swap' ? `Swap with ${t.other}: ${fmt(t.cost)}` : `Move here: ${fmt(t.cost)}`}
        </button>
      )}
    </>
  );
}

export function Spot() {
  const s = spot.value;
  if (!s || !s.dim) return null;
  return (
    <div class="spot" aria-hidden="true"
      style={{ background: `radial-gradient(circle at ${s.x}px ${s.y}px, rgba(3,5,10,0) ${s.r}px, rgba(3,5,10,0.6) ${s.r + 3}px)` }} />
  );
}

export function BannerLayer() {
  const b = banner.value;
  if (!b) return null;
  if (b.kind === 'world') {
    return (
      <div class="ov ov-banner" key={b.key}>
        <WorldAgeBanner age={b.age} changes={b.changes} defeated={b.defeated ?? undefined} broke={!!b.broke} onClose={() => act().closeBanner()} />
      </div>
    );
  }
  const fam = familyOf(b.type);
  return (
    <div class="ov ov-banner" key={b.key}>
      <ResultCard family={fam} age={b.age} advanced={b.advanced} tierId={b.tierId} canChange={!!b.tierId}
        portrait={<CanvasIcon kind="tower" type={b.type} size={64} tier={b.age} />}
        unlock={{ tech: b.tech, families: b.unlocked.map(familyOf), epicPerk: b.epic }}
        onChange={() => act().closeBanner('change')}
        onChoose={b.tierId ? undefined : () => act().closeBanner('pick')}
        onOpenPerk={() => act().closeBanner()}
        onClose={() => act().closeBanner()} />
    </div>
  );
}

export function RefLayer() {
  const r = ref.value;
  if (!r) return null;
  const tower = r.towerId && refHelpers.tower ? refHelpers.tower(r.towerId) : null;
  const plans = saveData.value.plans as Partial<Record<FamilyId, PathSlot[]>>;
  return (
    <div class="ref-layer">
      <Reference key={r.key} data={ABILITY_DATA} family={r.family} tech={techLevel.value}
        tower={tower} plans={plans} tierId={r.tierId} statuses={r.statuses}
        onPlanChange={(f, plan) => act().setPlan(f, plan)}
        numbersFor={tower && refHelpers.numbers ? (tier) => refHelpers.numbers!(r.towerId, tier.id) : undefined}
        onClose={() => act().closeRef()} />
    </div>
  );
}

// The ability content in the shape the ages components expect (src/ui/ages/types.ts AbilityData, the
// abilities.json shape), built once from the generated data (src/data/abilities.ts) and the age data
// (src/data/ages.ts), so the page does not ship the JSON a second time.
import { FAMILY_ABILITIES, STATUSES, TIERS, type TierId } from '../data/abilities';
import { AGES, FAMILIES, FAMILY_IDS } from '../data/ages';
import type { AbilityData, FamilyDef, PathDef, PathSlot, StatusDef, TierDef } from './ages/types';
import type { PathIx, TowerId } from '../types';

const AGE_SHORT = AGES.map((a) => a.name.replace(/ Age$/, ''));

function tierDef(id: TierId): TierDef {
  const t = TIERS[id];
  return {
    id: t.id, tier: t.tier, name: t.name, line: t.line, rule: t.rule, tradeoff: t.tradeoff,
    works_with: t.worksWith, card_numbers: t.cardNumbers, showpiece: t.showpiece, visual: t.visual,
  };
}

function familyDef(id: TowerId): FamilyDef {
  const f = FAMILY_ABILITIES[id];
  const ages = FAMILIES[id];
  const paths = f.paths.map((p): PathDef => ({
    id: p.id, slot: p.slot, name: p.name, identity: p.identity, icon_hint: p.glyph, colour_hint: p.tint,
    tiers: p.tiers.map(tierDef),
  }));
  return {
    id, name: f.name, role_colour: f.roleColour, starts: AGE_SHORT[ages.firstAge],
    forms: ages.forms.map((x) => x.name), picks: f.picks, pick_points: [...f.pickPoints], summary: f.summary, paths,
  };
}

function statusDef(s: (typeof STATUSES)[number]): StatusDef {
  return {
    id: s.id, name: s.name, line: s.line, rule: s.rule, stacking: s.stacking, cap: s.cap, bosses: s.bosses,
    live_cap: s.liveCap, sources: [...s.sources],
  };
}

export const ABILITY_DATA: AbilityData = {
  families: FAMILY_IDS.map(familyDef),
  statuses: STATUSES.map(statusDef),
};

const BY_ID = new Map(ABILITY_DATA.families.map((f) => [f.id, f]));
export function familyOf(id: TowerId): FamilyDef { return BY_ID.get(id)!; }

export const SLOT_OF: readonly PathSlot[] = ['A', 'B', 'C'];
export const slotIx = (s: PathSlot): PathIx => (s === 'A' ? 0 : s === 'B' ? 1 : 2);

// Types for the ages / abilities interface components.
//
// Two kinds of types live here:
//  1. Content types (AbilityData, FamilyDef, PathDef, TierDef, StatusDef) with the same shape as
//     concept/docs/abilities/abilities.json, so generated data can be passed in unchanged. Only the
//     fields the components read are required; the rest of the JSON is allowed and ignored.
//  2. View types: what the game tells a component about one tower, one pick, the HUD. These are
//     plain values plus callbacks; the components never read game state themselves.

import type { ComponentChild } from 'preact';

/* ---------------- content (shape of abilities.json) ---------------- */

export type FamilyId = 'shooter' | 'bombard' | 'snare' | 'treasury' | 'marksman' | 'rally' | 'plague' | 'storm';
export type PathSlot = 'A' | 'B' | 'C';
/** Age index: 0 stone, 1 bronze, 2 medieval, 3 industrial, 4 modern, 5 future. */
export type AgeIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type AgeId = 'stone' | 'bronze' | 'medieval' | 'industrial' | 'modern' | 'future';

export interface TierDef {
  /** "shooter.volley.2" */
  id: string;
  /** 1-based tier number within the path. */
  tier: number;
  name: string;
  /** The card line, at most 80 characters. */
  line: string;
  /** Full rule ("How it works"). */
  rule: string;
  tradeoff: string | null;
  works_with: string | null;
  /** Template for the before-and-after line, e.g. "Targets {1+multi} -> {2+multi}". See cardNumbers.ts. */
  card_numbers: string | null;
  showpiece: boolean;
  visual?: string;
}

export interface PathDef {
  /** "shooter.volley" */
  id: string;
  slot: PathSlot;
  name: string;
  identity: string;
  icon_hint?: string;
  /** Path tint: A = role colour, B lighter, C deeper. */
  colour_hint: string;
  tiers: TierDef[];
}

export interface FamilyDef {
  id: FamilyId;
  name: string;
  role_colour: string;
  /** Age name the family starts in: "Stone", "Bronze", "Medieval", "Industrial". */
  starts: string;
  /** One form name per age from the family's first age on. */
  forms: string[];
  picks: number;
  /** "Bronze", "Medieval" ... or "Build (Ballista)" for a pick at build time. */
  pick_points: string[];
  summary: string;
  /** Always three, in slot order A, B, C. */
  paths: PathDef[];
}

export interface StatusDef {
  id: string;
  name: string;
  line: string;
  rule?: string;
  stacking: string;
  cap?: string;
  bosses: string;
  live_cap?: string;
  /** Tier ids (and a few free-text sources such as "snare (all pulses)"). */
  sources: string[];
}

export interface AbilityData {
  families: FamilyDef[];
  statuses: StatusDef[];
}

/* ---------------- view types ---------------- */

/** Owned tiers per path [A, B, C], e.g. [2, 1, 0]. */
export type Split = readonly [number, number, number];

export type TargetMode = 'first' | 'strong' | 'last' | 'thickest';
/** 1 = x1, 10 = x10, 0 = Max (same encoding as the existing store). */
export type BuyMul = 1 | 10 | 0;

/** Portrait slot: an image URL, or any element (e.g. the game's own sprite canvas). */
export type Portrait = string | ComponentChild;

/** One segment of a pick card's numbers line, e.g. "Range 2.4 -> 1.4" (a loss). */
export type CardNumberSeg =
  | { kind: 'change'; label: string; before: string; after: string; unit?: string; dir: 'gain' | 'loss' }
  | { kind: 'text'; text: string };

export interface TrackView {
  name: string;
  tip: string;
  level: number;
  /** Cap for limited tracks; omit for unlimited. */
  cap?: number;
  /** Price of the next purchase at the current x1/x10/Max setting. */
  cost: number;
  /** How many levels that price buys (shown as "+10" with x10 / Max). */
  levels?: number;
  afford: boolean;
  maxed: boolean;
  /** Overtime at 5 of 5: the surcharge factor over the normal price (2, 4, 8 ...); absent = a normal level. */
  overtime?: number;
}

/**
 * The age step row of the panel.
 *  - 'progress': fewer than five upgrades bought in this age; the row shows pips.
 *  - 'ready':    five of five, affordable.
 *  - 'poor':     five of five, not affordable yet (`cost` still shown, `shortBy` is the gap).
 *  - 'future':   Future form, upgrades unlimited; there is no Advance any more.
 */
export type AdvanceState = 'progress' | 'ready' | 'poor' | 'future';

export interface AdvanceView {
  state: AdvanceState;
  /** Upgrades bought in this age, 0 to `per`. */
  bought: number;
  /** Upgrades per age (5). */
  per: number;
  cost: number;
  shortBy?: number;
  /** Planned tier for the pick this advance grants, if the family plan has one. */
  plan?: { slot: PathSlot; tierId: string } | null;
  /** Overtime levels bought past the fifth in this age (shown as "+N overtime"). */
  overtime?: number;
  /** One short line the first time a tower stands at the age limit. */
  hint?: string;
}

export interface TowerView {
  family: FamilyDef;
  age: AgeIndex;
  portrait?: Portrait;
  /** "Dmg 42 · 4.0/s · 2.4 tiles · DPS 168" */
  stats: string;
  /** "Boosted by Bell Tower +34% (Mentor x2) · Cool Heads x1.2" */
  boost?: string;
  split: Split;
  /** Banked picks waiting on this tower. */
  pending: number;
  advance: AdvanceView;
  tracks: [TrackView, TrackView, TrackView];
  /** Modes offered (First/Strong/Last, plus Thickest where it applies). Empty: no targeting. */
  modes: TargetMode[];
  mode: TargetMode;
  /** Heartseeker: targeting fixed, show this label ("Boss first") on a disabled control. */
  modeLocked?: string;
  /** Shown instead of the targeting control when `modes` is empty ("Boosts towers in range"). */
  modeNote?: string;
  sell: number;
  /** Something was bought beyond the build price: selling asks once (second tap on CONFIRM). */
  sellConfirm?: boolean;
  /** Gold a move to a free tile costs (absent: moving is not offered). */
  moveCost?: number;
  /** The most recent pick can still be changed for free (until the next wave starts). */
  canChangeLast?: boolean;
  /** Path of the most recent pick, so the panel can label it. */
  lastSlot?: PathSlot | null;
}

export interface PickOffer {
  family: FamilyDef;
  /** Age of the form the tower will have after this pick (the new form for an advance). */
  age: AgeIndex;
  portrait?: Portrait;
  /** 0-based number of this pick on the tower (0 = first pick). */
  pickIndex: number;
  /**
   *  - 'advance': opened from the Advance button; Take pays `price`; Later pays and banks.
   *  - 'build':   a late family's pick when built; no price.
   *  - 'banked':  a waiting pick; no price, Later keeps it waiting.
   *  - 'change':  re-picking the most recent tier for free; `current` is what was taken.
   */
  reason: 'advance' | 'build' | 'banked' | 'change';
  /** Tiers already owned, not counting this pick (for 'change': without the pick being changed). */
  split: Split;
  /** Before-and-after numbers for each path's offered tier, in tower values. [A, B, C]. */
  numbers: [CardNumberSeg[], CardNumberSeg[], CardNumberSeg[]];
  /** Family plan for this pick number, if any. */
  plan?: PathSlot | null;
  /** Path chosen last time for this family and pick number (shown as LAST when there is no plan). */
  last?: PathSlot | null;
  /** For 'change': the path currently taken. */
  current?: PathSlot | null;
  /** Age step price, for 'advance'. */
  price?: number;
  gold: number;
  /** Sheets queued behind this one ("1 more pick after this"). */
  moreAfter?: number;
  /** What the card numbers are based on, when that is not obvious (shown under the header). */
  numbersNote?: string;
}

export interface UnlockInfo {
  /** New tech level reached. */
  tech: AgeIndex;
  /** Families that became buildable. */
  families: FamilyDef[];
  /** An epic perk pick is waiting because of this tech level. */
  epicPerk: boolean;
}

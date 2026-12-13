// The thresholds of every rule, in one place (FINDINGS). They are data: a caller passes its own (`runFindings(...,
// { thresholds })`, the command's options), and the report repeats the ones it used with their hash.
// Each value says where it comes from in THRESHOLD_NOTES: 'hypothesis' (a number of the owner's brief, a starting
// guess nobody confirmed) or 'framework' (a choice of this framework, to be questioned like any other).
// Nothing here is a target of the game and nothing is applied to it. Browser-safe.

export interface Thresholds {
  /** Confidence level of the cells' own intervals (what the benchmarks give; STATS' default). */
  level: number;
  /** The stricter level used when a rule makes many comparisons at once (at least `manyChecks`). */
  strictLevel: number;
  manyChecks: number;
  /** Fewest runs behind a figure for a statistical judgement (STATS' minSamples). */
  minSamples: number;
  /** Section 13 bands, ratio to the median of comparable builds (1.3 = 130%). */
  bands: { strong: number; effective: number; situational: number; weak: number; concern: number };
  /** strong.unrelated: unrelated archetypes (target ~ or -) on which a row is clearly a strong counter. */
  unrelatedMin: number;
  /** strong.across / weak.equal: share of a row's comparisons clearly above (below) its comparables, the fewest
   *  comparisons, and the share for 'serious'. */
  acrossShare: number;
  acrossMin: number;
  acrossSerious: number;
  /** strong.synergy: the interaction as a share of the two separate gains added, and the growth over a scale. */
  synergyShare: number;
  synergyGrowth: number;
  /** strong.immobile: share of an enemy's time held in place (frozen, stopped, pulled back). */
  immobileShare: number;
  /** strong.gold: share of the gold earned that sits unspent, and for how many waves in a row. */
  goldBankShare: number;
  goldRun: number;
  /** strong.gold: gold in hand as a multiple of the next tower's price. */
  goldHandPrices: number;
  /** strong.boss: how many ordinary waves before a boss wave make its comparison. */
  bossWindow: number;
  /** strong.persistent: share of a build's damage from damage over time and zones, with strength, and alone. */
  lastingShare: number;
  lastingAlone: number;
  /** strong.cheap: a step's gain per cost against the median step of its tower, and for 'serious'. */
  cheapRatio: number;
  cheapSerious: number;
  /** weak.negligible: a gain whose whole interval lies below this share of the baseline. */
  negligibleShare: number;
  /** weak.rare: share of attacks (or of time) with the mechanic working. */
  rareShare: number;
  /** weak.fading: relative effectiveness early (at least) and late (at most). */
  fadeFrom: number;
  fadeTo: number;
  /** weak.dominated: differences up to this share count as equal (on top of the cells' noise). */
  dominatedTolerance: number;
  /** wave.step: a jump in difficulty between neighbouring waves: absolute (on a share from 0 to 1) or a ratio; and
   *  how many waves apart two measured waves may be and still count as neighbours. */
  stepAbs: number;
  stepRatio: number;
  stepGap: number;
  /** threat.cost: the game's threat cost against the measured one, as a ratio either way, and for 'serious'. */
  threatRatio: number;
  threatSerious: number;
  /** More findings than this from one rule in one table become one grouped finding (the count and the worst
   *  cases; every member listed with its own id). */
  groupAbove: number;
  /** How many worst cases a grouped finding names in its sentence. */
  groupShown: number;
  /** wave.kind: a kind of wave whose mean difficulty (0 to 1) lies this far above the median of the other kinds. */
  kindGap: number;
  /** The column keys each rule reads, by meaning. Compared without case, '-', '_' or spaces. */
  columns: ColumnAliases;
}

export interface ColumnAliases {
  /** Relative effectiveness against the median of comparable builds (ratio or %). */
  relative: string[];
  /** The same, in the build's intended scenario. */
  intended: string[];
  /** The same, in a neutral or unrelated scenario (the brief's "above 200% in neutral scenarios"). */
  neutral: string[];
  /** Wave difficulty, higher is harder (escaped share, gate lost ...). A column `difficulty` is read first, then
   *  `easier`, then these. 'gate' units are read as a share of the game's full gate. */
  harder: string[];
  /** Wave difficulty, higher is easier (eliminated share ...): read as 1 minus the share. */
  easier: string[];
  /** The game's threat cost, and the threat cost the measurements suggest. */
  gameThreat: string[];
  measuredThreat: string[];
  /** Gold unspent (banked) at a wave, gold earned, or the unspent share directly. */
  bank: string[];
  earned: string[];
  bankShare: string[];
  /** Gold in hand and the next tower's price (per series: `<policy>.hand`, `<policy>.price`). */
  hand: string[];
  price: string[];
  /** Share of a build's damage from damage over time and zones. */
  lastingShare: string[];
  /** Share of attacks (or time) with a mechanic working; triggers counted. */
  triggerShare: string[];
  triggers: string[];
  /** Share of an enemy's time held in place, and enemies stuck at the end of a run. */
  controlShare: string[];
  stuck: string[];
  /** Interaction value as a share of the separate gains (section 11.5). */
  interactionShare: string[];
  /** The interaction value itself (any unit), read for growth over a scale. */
  interaction: string[];
  /** Marginal step: gain per cost, cost, and the gain as a share of the baseline. */
  efficiency: string[];
  cost: string[];
  gainShare: string[];
  /** What an effect adds as a difference of a share (percentage points of threat eliminated, support.counterfactual
   *  d_threat), and the arm without it (to see a ceiling: nothing left to add). */
  gainPoints: string[];
  without: string[];
  /** Support given the same pads as another damage tower: the support's result relative to the damage tower. */
  opportunity: string[];
  /** weak.zero: a share of the threat eliminated per situation (`<family>:<situation>`), the build's intended
   *  situations (a text cell, comma-separated), gains that may be exactly zero, the result before the gain (room to
   *  add), and element damage with the row's element. */
  zeroShareFamilies: string[];
  intendedText: string[];
  exactGain: string[];
  room: string[];
  elementDamage: string[];
  /** Formation columns: unrealistic (dense, stacked) and realistic (campaign spacing). */
  dense: string[];
  realistic: string[];
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  level: 0.95,
  strictLevel: 0.99,
  manyChecks: 20,
  minSamples: 3,
  bands: { strong: 1.3, effective: 0.9, situational: 0.65, weak: 0.3, concern: 2 },
  unrelatedMin: 3,
  acrossShare: 0.75,
  acrossMin: 3,
  acrossSerious: 0.9,
  synergyShare: 1,
  synergyGrowth: 2,
  immobileShare: 0.9,
  goldBankShare: 0.5,
  goldRun: 3,
  goldHandPrices: 3,
  bossWindow: 5,
  lastingShare: 0.6,
  lastingAlone: 0.85,
  cheapRatio: 3,
  cheapSerious: 5,
  negligibleShare: 0.05,
  rareShare: 0.02,
  fadeFrom: 0.9,
  fadeTo: 0.65,
  dominatedTolerance: 0.02,
  stepAbs: 0.15,
  stepRatio: 2,
  stepGap: 1,
  threatRatio: 1.5,
  threatSerious: 2,
  groupAbove: 8,
  groupShown: 5,
  kindGap: 0.15,
  columns: {
    relative: ['relative', 'rel', 'relativeEffectiveness', 'vsMedian', 'effectiveness', 'ratio'],
    intended: ['intended', 'relIntended', 'relativeIntended', 'own', 'intendedRelative'],
    neutral: ['neutral', 'unrelated', 'relNeutral', 'relativeNeutral', 'neutralRelative', 'relUnrelated', 'grunt'],
    harder: ['difficulty', 'escapedShare', 'threatEscapedShare', 'leakShare', 'gateLostShare', 'lostAll', 'gateLost'],
    easier: ['eliminatedShare', 'threatEliminatedShare', 'clearedShare', 'share'],
    gameThreat: ['gameThreat', 'game', 'threat', 'cost', 'threatCost'],
    measuredThreat: ['measuredThreat', 'measured', 'suggested', 'suggestedThreat', 'calibrated'],
    bank: ['bank', 'unspent', 'goldBanked', 'goldUnspent', 'surplus'],
    earned: ['earned', 'goldEarned', 'income'],
    bankShare: ['bankShare', 'unspentShare', 'surplusShare', 'endShare'],
    hand: ['hand', 'inHand'],
    price: ['price', 'nextPrice', 'nextTower'],
    lastingShare: ['lastingShare', 'persistentShare', 'dotZoneShare', 'lastingDamageShare'],
    triggerShare: ['triggerShare', 'procShare', 'uptime', 'triggerRate', 'activeShare', 'statusUptime'],
    triggers: ['triggers', 'procs', 'triggered'],
    controlShare: ['controlShare', 'immobileShare', 'heldShare', 'stopShare', 'frozenShare'],
    stuck: ['stuckAtEnd', 'stuck'],
    interactionShare: ['interactionShare', 'synergyShare', 'interactionRatio', 'interactionRel'],
    interaction: ['interaction', 'interactionValue', 'synergy', 'synergyValue'],
    efficiency: ['efficiency', 'marginal', 'gainPerCost', 'perPoint', 'perGold', 'marginalEfficiency'],
    cost: ['cost', 'points', 'stepCost', 'gold'],
    gainShare: ['gainShare', 'relativeGain', 'addedShare', 'contributionShare', 'gainRel', 'contributionRel'],
    gainPoints: ['d_threat', 'dThreat', 'contributionThreat'],
    without: ['threatMuted', 'without', 'muted'],
    opportunity: ['opportunity', 'vsDamageTower', 'vsOther', 'againstDamageTower'],
    zeroShareFamilies: ['threatShare', 'share'],
    intendedText: ['intended'],
    exactGain: ['damagePerPoint', 'gainIntended', 'gain'],
    room: ['rootIntended', 'shareWithout'],
    elementDamage: ['elementDamage'],
    dense: ['dense', 'stacked', 'packed', 'clumped'],
    realistic: ['realistic', 'campaign', 'spread', 'spaced', 'normal'],
  },
};

/** Where each threshold comes from. */
export const THRESHOLD_NOTES: Readonly<Record<Exclude<keyof Thresholds, 'columns'>, { source: 'hypothesis' | 'framework'; text: string }>> = {
  level: { source: 'framework', text: 'STATS\' default confidence level.' },
  strictLevel: { source: 'framework', text: 'STATS.md: for big matrices use 0.99 (no multiple-comparison correction).' },
  manyChecks: { source: 'framework', text: 'From this many comparisons in one rule, the stricter level is used.' },
  minSamples: { source: 'framework', text: 'STATS\' minSamples.' },
  bands: { source: 'hypothesis', text: 'The brief section 13 bands (130, 90, 65, 30%) and the concern line (200% in neutral scenarios).' },
  unrelatedMin: { source: 'framework', text: 'Section 18.1 "dominate unrelated enemy archetypes" gives no count.' },
  acrossShare: { source: 'framework', text: 'Section 18.1 "across most scenarios": three quarters.' },
  acrossMin: { source: 'framework', text: 'Fewer comparisons say nothing about "most scenarios".' },
  acrossSerious: { source: 'framework', text: 'Nine in ten scenarios.' },
  synergyShare: { source: 'framework', text: 'Section 11.5 gives no number: the pair adds at least as much again as both alone.' },
  synergyGrowth: { source: 'framework', text: 'Section 18.1 "uncontrolled multiplicative synergy": doubling over a scale.' },
  immobileShare: { source: 'hypothesis', text: 'Section 14.3 "enemies must always retain the ability to progress"; the share is a framework choice.' },
  goldBankShare: { source: 'framework', text: 'Section 16.3 "resource surplus" gives no number.' },
  goldRun: { source: 'framework', text: 'A surplus that lasts, not one wave\'s saving.' },
  goldHandPrices: { source: 'framework', text: 'Gold for three further towers held for several waves: nothing left to buy.' },
  bossWindow: { source: 'framework', text: 'The ordinary waves a boss wave is set against.' },
  lastingShare: { source: 'framework', text: 'Section 18.1 "excessive persistent damage" gives no number.' },
  lastingAlone: { source: 'framework', text: 'Without a strength figure, only an extreme share is noted.' },
  cheapRatio: { source: 'framework', text: 'Section 18.1 "disproportionate power from inexpensive skill nodes" gives no number.' },
  cheapSerious: { source: 'framework', text: 'As above.' },
  negligibleShare: { source: 'framework', text: 'Section 18.2 "negligible benefits" gives no number.' },
  rareShare: { source: 'framework', text: 'Section 18.2 "mechanics that rarely trigger" gives no number.' },
  fadeFrom: { source: 'hypothesis', text: 'The lower limit of "generally effective", section 13.' },
  fadeTo: { source: 'hypothesis', text: 'The lower limit of "situational", section 13.' },
  dominatedTolerance: { source: 'framework', text: 'STATS.md: set the tolerance to about the size of the noise.' },
  stepAbs: { source: 'framework', text: 'Section 15.3 gives no number for a step between waves.' },
  stepRatio: { source: 'framework', text: 'As above.' },
  stepGap: { source: 'framework', text: 'Neighbouring waves: one apart. A benchmark that samples every fifth wave gives no neighbours.' },
  threatRatio: { source: 'framework', text: 'Section 12.2 gives no tolerance for threat calibration.' },
  threatSerious: { source: 'framework', text: 'As above.' },
  groupAbove: { source: 'framework', text: 'Hundreds of lines tell a person less than one line with the count and the worst cases.' },
  groupShown: { source: 'framework', text: 'The worst cases named in a grouped finding.' },
  kindGap: { source: 'framework', text: 'Section 15.2 lets difficulty vary by kind; 15 points of the threat set one kind apart.' },
};

/** Defaults with the caller's changes on top (columns merged per meaning). */
export function thresholdsWith(over: Partial<Thresholds> = {}): Thresholds {
  return {
    ...DEFAULT_THRESHOLDS,
    ...over,
    bands: { ...DEFAULT_THRESHOLDS.bands, ...(over.bands ?? {}) },
    columns: { ...DEFAULT_THRESHOLDS.columns, ...(over.columns ?? {}) },
  };
}

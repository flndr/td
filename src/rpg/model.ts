// The tower RPG's rules engine ("model"), bound to the real weapon data. Owner: the model agent.
// Pure: no DOM, no storage, no randomness. Builds are immutable values: every function returns a new build, the
// same build unchanged, or null. The screens and the fight both read numbers from here only.
//
// Rules decided here (see src/rpg/model/engine.ts for the code):
// - Stat value = (base + sum add) x (1 + sum pct / 100) x product mul, over RULES.perLevel x (level - 1), every
//   owned node's mods at its owned rank (RankDef.mods is the whole effect at that rank) and the pairing's gateway.
// - The primary root (the p:<w> node in row 0) is owned for free and costs nothing; points = level x pointsPerLevel.
// - The gateway always costs RULES.gateway.cost and needs RULES.gateway.level, whatever its node data says; it is
//   bought only through pickSecondary (buy() returns null for it). Its offer's `can` says whether pickSecondary
//   would succeed and its "after" shows the pairing's gateway effect.
// - Keystones need RULES.keystoneLevel and hybrid keystones RULES.hybridKeystoneLevel even if the data forgets it.
// - pointsIn counts every point spent in the tree (gateway included, free root 0); with a path, only that path.
// - Requirements are checked for a node's first rank; later ranks need only points.
// - setLevel refuses (same build back) when spent points exceed the new total or an owned node needs a higher level.
// - NodeDef.revokes wins over grants in any order: a revoked mechanic leaves has, mechanics, and its own stats
//   leave the lines and the offers; Offer.loses lists what a purchase switches off.
// - Direct DPS: see directDps in engine.ts ('continuous': damage is per second, rate does not change DPS).
// - The lanes shape (concept/docs/TOWER_RPG_LANES.md) needs no special case: lanes are 10-rank nodes, forms and
//   synergies need only their level, upgrades and bars require their node; tests/rpg_model.test.ts 'the lanes shape'.
// - The element (ELEMENTS_BUILD.md): TowerBuild.element (optional), chosen with pickElement once the tower owns a
//   form and is level 14 (free; changing or clearElement gives its points back; reset removes it with the form).
//   Its nodes `e:<element>/...` sit in `ranks` but are paid from the element points (one at every even level from
//   14 to 40), never from the build points; the root is owned with the element. Sheet.element holds the element's
//   numbers and unlocked mechanics; offer() on an element node gives pool 'element' and `changes` (before / after
//   text of each mechanic it switches on). A build without an element is exactly what it was before.
//   Changing, removing or emptying an element is allowed between waves only (the owner): the game passes
//   { waveRunning } to elementOptions / pickElement / offer and asks elementChangeBlocked; the fight enforces it.
import { ELEMENTS, PAIRS, RULES, WEAPONS } from './data';
import { createModel } from './model/engine';

export { createModel, DPS_STAT, type Catalog, type ElementOption, type Model, type SecondaryOption } from './model/engine';
export { formatNumber } from './model/format';

const M = createModel({ weapons: WEAPONS, pairs: PAIRS, rules: RULES, elements: ELEMENTS });

export const {
  newBuild, setLevel, addXp, treesOf, treeNodes, node, treeOf, links, pointsIn, nodeState, offer, buy,
  secondaryOptions, pickSecondary, reset, sheet, formatStat, statDef,
  pointsFree, pointsSpent,
  elementOptions, pickElement, clearElement, resetElement, elementPoints, elementChangeBlocked,
} = M;

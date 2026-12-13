// SUPPORT: what a tower adds beyond its own damage (concept/docs/balance/SUPPORT.md). Browser-safe.
export * from './types';
export { COMPOSITIONS, composition, compId, SUPPORT_CASES, supportCase, WATCHED_PAIRS, watchedPair, SYNERGY_BASE, PARTNERS, LEVEL, LIMIT_CASES } from './cases';
export { PADS, padsOf, defenceScenario, slug, LANES_WITH_PADS, type Placement } from './scenario';
export { METRICS, METRIC_IDS, isMetric, metricOf, FIGURES, ELEMENT_FIGURES, GENERIC_FIGURES, othersOf, towerOf } from './metrics';
export { COUNTERFACTUAL_KIND, HEADLINE, planCounterfactual, counterfactualPair, threatContribution, type CounterfactualOptions } from './counterfactual';
export { OPPORTUNITY_KIND, planOpportunity, defaultAlternatives, withoutElement, type OpportunityOptions } from './opportunity';
export { SYNERGY_KIND, planSynergy, oriented, parseAddition, describeAddition, armPlacements, type SynergyOptions } from './synergy';
export { LIMITS_KIND, planLimits, createStallObserver, copiesPlacements, MAX_COPIES, OBSERVE_TICKS, type LimitsOptions, type LimitsPlan, type StallSummary } from './limits';
export { scenariosFile, verdictWords } from './result';

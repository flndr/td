/** FINDINGS: candidates for a person to review, read from benchmark results. See concept/docs/balance/FINDINGS.md. */
export * from './types';
export { DEFAULT_THRESHOLDS, THRESHOLD_NOTES, thresholdsWith, type Thresholds, type ColumnAliases } from './thresholds';
export { RULES } from './rules';
export { findingId, type Rule, type RuleContext, type RuleOutput, type Facts } from './rule';
export { runFindings, compareFindings, filterSeverity, dedupe, groupFindings, preferFull, asBenchmark, luck, type FindingsOptions } from './run';
export { formatReport, formatFinding } from './format';

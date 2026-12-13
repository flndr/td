// REPORTS (concept/docs/balance/REPORTS.md): report bundles (JSON with a schema version), CSV of every table and of
// one run's telemetry, the self-contained HTML report, comparisons of two configurations or two report runs, and the
// small history summaries. Everything here is a pure function with no `node:` or `Bun` import; the commands
// (src/rpg/balance/commands/report.ts, compare-configs.ts) read and write the files.
export * from './types';
export { makeBundle, readBundle, bundleHash, checkBenchmark, normaliseFindings, normaliseFinding, readFindings, findingCounts, severityRank, SEVERITY_ORDER, type BundleInput } from './bundle';
export { cellOf, numberOf, valueText, intervalText, fmtNumber, gradeRank, gradeStanding, PROVENANCES, PROVENANCE_TEXT, isMeasuredColumn } from './cells';
export { bundleCsv, tableCsv, findingsCsv, telemetryFiles, csvField, csvLine, flatten, fileSafe, type TextFile } from './csv';
export { compareBundles, compareResults, judgeCells, matchKey, sampleOf, type CompareOptions } from './compare';
export { historyEntry, historyText, historyFileName, historyLines, compareHistory } from './history';
export { renderReport, renderComparison, esc, GLYPH, SECTIONS, type RenderOptions, type SectionSpec } from './html';
export { renderSummary, headlines, primary, project, compactHeat, headlineGames, headlineClosest, headlineCounters, headlineForms, headlineLanes, ownerBlocks, compactLegend, headlineKeystones, headlineSynergy, headlineThreat, headlineGold, type Headline, type SummaryOptions } from './summary';

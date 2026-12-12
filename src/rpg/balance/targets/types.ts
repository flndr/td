// Design targets as data (CONFIG; concept/docs/balance/CONFIG.md). A target is what the design hopes a measurement
// will show; it is NEVER applied to the game. Plain TypeScript: no `node:` or `Bun` imports.

/** 'target': the owner decided it is the goal (the owner's table of guns against enemies). 'hypothesis': a starting
 *  estimate to check by measurement (the balancing brief's tables, bands, threat values and limits). */
export type TargetKind = 'target' | 'hypothesis';

/** A grade of a gun against an enemy, the owner's legend: ++ strong natural counter, + effective, ~ situational or
 *  mastery-dependent, - naturally weak. The balancing brief's words map onto it: Strong ++, Effective +,
 *  Situational ~, Weak -. */
export type Grade = '++' | '+' | '~' | '-';

/** One set of targets with where it comes from. */
export interface TargetSet {
  id: string;
  title: string;
  kind: TargetKind;
  /** The document and section it is copied from. */
  source: string;
  /** How to read it (footnotes, columns that cover two guns). */
  note: string;
  data: unknown;
}

/** A place where two sources (two documents, or a document and the game) say different things. */
export interface SourceDifference {
  topic: string;
  a: { source: string; says: string };
  b: { source: string; says: string };
  note?: string;
}

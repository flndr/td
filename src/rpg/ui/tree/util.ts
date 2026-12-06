// Small helpers shared by the tree view and the node sheet.
import type { NodeKind, NodeState } from '../../contract';

/** Run a model call; while the model is still a skeleton (it throws), fall back instead of breaking the page. */
export function safe<T>(f: () => T, fallback: T): T {
  try { return f(); } catch (e) { warnOnce(e); return fallback; }
}

let warned = false;
function warnOnce(e: unknown): void {
  if (warned) return;
  warned = true;
  console.warn('[tree] model call failed, showing fallbacks:', e instanceof Error ? e.message : e);
}

export const STATE_LABEL: Record<NodeState, string> = {
  maxed: 'Maxed',
  owned: 'Owned',
  available: 'Available',
  unaffordable: 'Not enough points',
  locked: 'Locked',
  excluded: 'Excluded',
};

export const KIND_LABEL: Record<NodeKind, string> = {
  attribute: 'Attribute',
  mechanic: 'Mechanic',
  gateway: 'Mastery gateway',
  keystone: 'Specialization keystone',
  hybrid: 'Hybrid synergy',
  hybridKeystone: 'Hybrid keystone',
};

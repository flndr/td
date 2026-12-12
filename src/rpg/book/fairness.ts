// The owner's fairness rules, quoted as written in the owner's specification (concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md:
// section 1, "Fundamental design principles", the ones about fairness; section 8, "Spawning rules"). Kept here as a
// small list so the book does not carry the whole specification; tests/rpg_book.test.ts checks that every line is
// still in the specification word for word.
export const FAIRNESS_SOURCE = "the owner's enemy specification";

export const FAIRNESS: string[] = [
  'Enemies must never directly disable, damage, weaken or otherwise disrupt towers.',
  'Avoid complete damage immunities.',
  'Avoid mechanics that unexpectedly release fast-moving enemies near the end of the path.',
  'Players must always retain control over their weapons.',
  'Enemy abilities must be predictable and visually recognizable.',
];

export const SPAWNING_RULES: string[] = [
  'Spawned enemies must never be fast runners.',
  'Offspring must have normal or reduced movement speed.',
  'Offspring must not accelerate immediately after spawning.',
  'Offspring must spawn at or behind the parent’s path position.',
  'Offspring must not receive temporary invulnerability.',
  'Offspring must not spawn further enemies.',
  'Maximum offspring counts must be configurable.',
  'Potential offspring must be included in the parent’s threat budget.',
  'Offspring must be immediately targetable.',
  'Spawning must have recognizable visual feedback.',
];

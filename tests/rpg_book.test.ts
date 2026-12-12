// The design book (src/rpg/book): what it reads must exist, and what it promises must hold. The list of renames is
// complete against RENAMES.md and true against the game's data; the examples of combinations name real keystones;
// every element shows a whole tree with its numbers; the plan's pictures are beside the book; the plan's texts no
// longer speak to the owner; the book never says "Tesla".
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CORE_STATS, ELEMENT_IDS, ELEMENT_RULES, PATHS, WEAPON_IDS } from '../src/rpg/contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../src/rpg/data';
import { COMBOS, KEYSTONES_REACHABLE, POINTS_TOTAL, baseOf, branchesOf, elMechText, elStub, keystoneId, rootOf } from '../src/rpg/book/elements';
import { BOSSES, ENEMIES, FAMILIES, FORMATIONS, GUNS, MODIFIERS, PHASES, PICTURES, PLAN, TARGET, WAVES, voice } from '../src/rpg/book/plan';
import { RENAMES, RENAME_MAP, REMOVED } from '../src/rpg/book/renames';

const ROOT = join(import.meta.dir, '..');

/** Every name and label a player can read in the weapons' and pairings' data. */
function weaponNames(): Set<string> {
  const out = new Set<string>();
  const add = (s: string | undefined): void => { if (s) out.add(s.toLowerCase()); };
  for (const s of CORE_STATS) add(s.label);
  for (const w of WEAPON_IDS) {
    const d = WEAPONS[w];
    for (const p of PATHS[w]) { add(p.name); add(p.keystoneName); }
    for (const n of [...d.primary, ...d.secondary.nodes]) add(n.name);
    for (const m of [...d.mechanics, ...(d.secondary.mechanics ?? [])]) add(m.name);
    for (const s of [...(d.stats ?? []), ...(d.secondary.stats ?? [])]) add(s.label);
  }
  for (const p of Object.values(PAIRS)) {
    if (!p) continue;
    add(p.name);
    for (const n of p.nodes) add(n.name);
    for (const m of p.mechanics ?? []) add(m.name);
    for (const s of p.stats ?? []) add(s.label);
  }
  return out;
}

describe('renames', () => {
  const md = readFileSync(join(ROOT, 'concept/docs/next/RENAMES.md'), 'utf8');
  const section = md.slice(md.indexOf('## The renames'), md.indexOf('## Removed'));
  const rows = section.split('\n').filter((l) => /^\|/.test(l)).map((l) => l.split('|').map((c) => c.trim())).filter((c) => c.length > 4 && c[2] && c[2] !== 'Old name' && !/^-+$/.test(c[2]));

  test('every rename of RENAMES.md is in the book\'s list, with the same new name', () => {
    expect(rows.length).toBeGreaterThan(10);
    for (const r of rows) {
      const olds = r[2].split(';').map((s) => s.trim()).filter(Boolean);
      const nows = r[3].split(';').map((s) => s.trim()).filter(Boolean);
      olds.forEach((o, i) => expect([o, RENAME_MAP.get(o)]).toEqual([o, nows[i] ?? nows[0]]));
    }
    expect(RENAMES.length).toBe(rows.length);
  });

  test('every new name is in the game, no old name is left', () => {
    const names = weaponNames();
    for (const [old, now] of RENAME_MAP) {
      expect([now, names.has(now.toLowerCase())]).toEqual([now, true]);
      if (!RENAME_MAP.has(now) && ![...RENAME_MAP.values()].some((v) => v.toLowerCase() === old.toLowerCase())) expect([old, names.has(old.toLowerCase())]).toEqual([old, false]);
    }
    for (const r of REMOVED) expect(names.has(r.name.toLowerCase())).toBe(false);
  });
});

describe('elements', () => {
  test('the rules add up', () => {
    expect(POINTS_TOTAL).toBeGreaterThan(0);
    expect(KEYSTONES_REACHABLE).toBeLessThan(ELEMENT_RULES.branches);
    expect(POINTS_TOTAL).toBeGreaterThanOrEqual(ELEMENT_RULES.branchCost);
  });

  test('every element in the data shows a whole tree, its numbers printed', () => {
    for (const id of ELEMENT_IDS) {
      const d = ELEMENTS[id];
      expect(d).toBeDefined();
      if (elStub(id)) continue;
      expect(rootOf(d)).toBeDefined();
      const base = baseOf(d)!;
      expect(base).toBeDefined();
      expect(elMechText(d, base)).not.toContain('{');
      const bs = branchesOf(d);
      expect(bs.length).toBe(ELEMENT_RULES.branches);
      for (const b of bs) {
        expect([id, b.id, b.nodes.length]).toEqual([id, b.id, ELEMENT_RULES.branchNodes]);
        expect(b.nodes[b.nodes.length - 1].kind).toBe('keystone');
        expect(b.full).toBe(ELEMENT_RULES.branchCost);
        expect(b.toKeystone).toBe(ELEMENT_RULES.keystonePath);
        for (const n of b.nodes) for (const g of n.grants ?? []) {
          const m = d.mechanics.find((x) => x.id === g);
          expect([n.id, g, !!m]).toEqual([n.id, g, true]);
          expect(elMechText(d, m!)).not.toContain('{');
        }
      }
    }
  });

  test('the examples of combinations name keystones that exist', () => {
    for (const c of COMBOS) for (const t of c.towers) expect([c.name, t.keystone, keystoneId(t.el, t.keystone) != null]).toEqual([c.name, t.keystone, true]);
  });
});

describe('the next update', () => {
  test('enemies, guns, waves and bosses are read', () => {
    expect(ENEMIES.length).toBeGreaterThanOrEqual(13);
    for (const e of ENEMIES) {
      expect(FAMILIES.some((f) => f.id === e.family)).toBe(true);
      expect(TARGET[e.id]?.length).toBeGreaterThanOrEqual(5);
    }
    expect(GUNS.map((g) => g.id).sort()).toEqual([...WEAPON_IDS].sort());
    expect(WAVES.length).toBe(100);
    expect(WAVES.every((w) => w.lines.length > 0)).toBe(true);
    expect(PHASES.filter((p) => p.to != null).length).toBe(7);
    expect(FORMATIONS.length).toBeGreaterThan(0);
    expect(MODIFIERS.length).toBe(8);
    expect(BOSSES.some((b) => b.id === 'harvester')).toBe(true);
    expect(PLAN.decisions.every((d) => d.options.some((o) => o.chosen))).toBe(true);
  });

  test('settled texts replace the report values', () => {
    const over = JSON.parse(readFileSync(join(ROOT, 'concept/docs/next/data/plan-overrides.json'), 'utf8'));
    for (const [id, o] of Object.entries<{ special?: string }>(over.archetypes ?? {})) if (o.special) expect(ENEMIES.find((e) => e.id === id)?.special).toBe(o.special);
    for (const [id, t] of Object.entries<string>(over.modifiers ?? {})) expect(MODIFIERS.find((m) => m.id === id)?.effect).toBe(t);
  });

  test('every picture is beside the book', () => {
    const dir = join(ROOT, 'src/rpg/book/public');
    expect(PICTURES.length).toBeGreaterThan(13);
    for (const p of PICTURES) expect([p, existsSync(join(dir, p))]).toEqual([p, true]);
  });

  test('the texts speak about the owner, not to the owner', () => {
    const all = JSON.stringify(PLAN);
    expect(all).not.toMatch(/\b(you decided|You answered|Your table|your table|Your choice|I recommended|I come back)\b/);
    expect(all).not.toMatch(/\bI\b(?!\w)/);
    expect(voice('as you decided')).toBe('as the owner decided');
  });
});

test('the book never says Tesla', () => {
  const files: string[] = [];
  const walk = (d: string): void => { for (const f of readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) walk(join(d, f.name)); else if (/\.(ts|tsx|css)$/.test(f.name)) files.push(join(d, f.name)); } };
  walk(join(ROOT, 'src/rpg/book'));
  for (const f of files) expect([f, /tesla/i.test(readFileSync(f, 'utf8'))]).toEqual([f, false]);
  expect(/tesla/i.test(JSON.stringify([PLAN, ENEMIES, BOSSES, FORMATIONS, MODIFIERS, GUNS, WAVES]))).toBe(false);
});

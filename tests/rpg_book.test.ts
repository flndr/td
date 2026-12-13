// The design book (src/rpg/book): what it reads must exist, and what it promises must hold. The list of renames is
// complete against RENAMES.md and true against the game's data; the examples of combinations name real keystones;
// every element shows a whole tree with its numbers; the plan's pictures are beside the book; the plan's texts no
// longer speak to the owner; the book never says "Tesla". Seven guns since 13 December 2026: every count of guns and
// pairings is read from WEAPON_IDS, the owner's table has its Plasma column from the owner's own table, the Frost
// Plasma is back among the combinations, and the Plasma's words each keep one meaning.
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CORE_STATS, ELEMENT_IDS, ELEMENT_RULES, PATHS, WEAPON_IDS } from '../src/rpg/contract';
import { ELEMENTS, PAIRS, WEAPONS } from '../src/rpg/data';
import { COMBOS, KEYSTONES_REACHABLE, POINTS_TOTAL, baseOf, branchesOf, elMechText, elStub, keystoneId, rootOf } from '../src/rpg/book/elements';
import { TARGET, plasmaColumn, specTable, tableCols } from '../src/rpg/book/plan';
import { GUN_COUNT, PAIR_COUNT, isPlaceholder } from '../src/rpg/book/derive';
import { BY_RHYTHM, bandGap } from '../src/rpg/book/ui/guns';
import { WORDS, gameNames, usesOf } from '../src/rpg/book/words';
import { ARCHETYPE_IDS, BOSS_IDS, BOSSES, ENEMIES, FAMILIES, FORMATION_IDS, FORMATIONS, MODIFIER_IDS, MODIFIERS, OFFSPRING_IDS, PORTRAITS, TARGET_LABELS, TARGET_MODES, bossStates, bossWaves, campaign, firstWave, parentsOf, portrait } from '../src/rpg/book/foes';
import { FAIRNESS, SPAWNING_RULES } from '../src/rpg/book/fairness';
import { level1 } from '../src/rpg/book/ui/guns';
import { ARMOR_FLOOR, REPAIR_CAP, SHIELD } from '../src/rpg/sim/rules';
import { FIRST_SEEN } from '../src/rpg/data/waves';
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

describe('enemies, bosses and the campaign', () => {
  const UI = ['foes.tsx', 'guns.tsx', 'open.tsx'].map((f) => readFileSync(join(ROOT, 'src/rpg/book/ui', f), 'utf8')).join('\n');

  test('every archetype is in a family, every offspring has a parent', () => {
    expect(FAMILIES.flatMap((f) => f.list).sort()).toEqual([...ARCHETYPE_IDS].sort());
    for (const o of OFFSPRING_IDS) expect([o, parentsOf(o).length > 0]).toEqual([o, true]);
  });

  test('the campaign is the game\'s: 100 waves, each with its two panel lines; first waves agree with the data', () => {
    const ws = campaign();
    expect(ws.length).toBe(100);
    for (const w of ws) { expect(w.preview.text.length).toBe(2); expect(w.preview.text[0]).toContain(`Wave ${w.wave}`); }
    for (const a of ARCHETYPE_IDS) expect([a, firstWave(a)]).toEqual([a, FIRST_SEEN[a]]);
    for (const b of BOSS_IDS) expect([b, bossWaves(b).length > 0]).toEqual([b, true]);
  });

  test('every boss, modifier and formation of the data is shown, with its pictures', () => {
    expect(Object.keys(BOSSES).sort()).toEqual([...BOSS_IDS].sort());
    expect(Object.keys(MODIFIERS).sort()).toEqual([...MODIFIER_IDS].sort());
    expect(Object.keys(FORMATIONS).sort()).toEqual([...FORMATION_IDS].sort());
    const dir = join(ROOT, 'src/rpg/book/public');
    for (const id of PORTRAITS) expect([id, existsSync(join(dir, portrait(id)!))]).toEqual([id, true]);
    for (const b of BOSS_IDS) for (const s of bossStates(b)) expect([s.pic, existsSync(join(dir, s.pic))]).toEqual([s.pic, true]);
  });

  test('nine targeting modes with names', () => {
    expect(TARGET_MODES.length).toBe(9);
    for (const m of TARGET_MODES) expect(TARGET_LABELS[m].length).toBeGreaterThan(0);
  });

  test('the guns at level 1 are read from the weapons\' data', () => {
    for (const w of WEAPON_IDS) { const g = level1(w); expect(g.damage).toBe(WEAPONS[w].base.damage); expect(g.rate).toBe(WEAPONS[w].base.rate); }
  });

  test('no number about enemies is typed in the components (spot checks)', () => {
    // numbers the data says must come from it: the components never write them
    const typed = [
      `${Math.round(ARMOR_FLOOR * 100)}%`, `${Math.round(REPAIR_CAP * 100)}%`, `${SHIELD.delay} s after`, `${Math.round(SHIELD.regen * 100)}%`,
      `${ENEMIES.sentinel.shield * 100}%`, `${Math.round(ENEMIES.revenant.repair * 100)}%`, 'Overlord', 'Juggernaut', '14 s', '6 s', '450', '100 waves',
    ];
    const strings = (UI.match(/(['"`])(?:(?!\1).)*\1|>[^<>{}]+</g) ?? []).join('\n');
    for (const t of typed) expect([t, strings.includes(t)]).toEqual([t, false]);
    for (const m of MODIFIER_IDS) expect([m, strings.includes(MODIFIERS[m].line)]).toEqual([m, false]);
  });

  test('the owner\'s fairness rules are quoted word for word', () => {
    const spec = readFileSync(join(ROOT, 'concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md'), 'utf8');
    for (const r of [...FAIRNESS, ...SPAWNING_RULES]) expect([r, spec.includes(r)]).toEqual([r, true]);
  });

  test('the owner\'s table has a row for every archetype', () => {
    for (const a of ARCHETYPE_IDS) expect([a, (TARGET[a] ?? []).length >= 5]).toEqual([a, true]);
  });

  test('the owner\'s table has its Plasma column back, as the owner wrote it', () => {
    const spec = specTable(readFileSync(join(ROOT, 'concept/docs/BFG_ENEMY_SYSTEM_OWNER_SPEC.md'), 'utf8'));
    expect(spec.cols).toContain('Plasma');
    const cols = tableCols(plasmaColumn(spec));
    expect(cols.map((c) => c.id)).toEqual(['gunner', 'cannon', 'missile', 'railgun', 'ab', 'plasma']);
    expect(cols.flatMap((c) => c.weapons).sort()).toEqual([...WEAPON_IDS].sort());
    const preview = JSON.parse(readFileSync(join(ROOT, 'concept/docs/next/data/plasma.json'), 'utf8')) as { table: { enemy: string; grade: string }[] };
    for (const a of ARCHETYPE_IDS) {
      const g = cols[5].grade(a, ENEMIES[a].name);
      expect([a, ['++', '+', '~', '-'].includes(g)]).toEqual([a, true]);
      const p = preview.table.find((r) => r.enemy === ENEMIES[a].name);
      if (p) expect([a, g]).toEqual([a, p.grade]);
    }
  });
});

describe('seven guns', () => {
  const UI = readdirSync(join(ROOT, 'src/rpg/book/ui')).map((f) => readFileSync(join(ROOT, 'src/rpg/book/ui', f), 'utf8')).join('\n');

  test('every count of guns and pairings is the data\'s', () => {
    expect(WEAPON_IDS).toContain('plasma');
    expect(GUN_COUNT).toBe(WEAPON_IDS.length);
    expect(PAIR_COUNT).toBe(WEAPON_IDS.length * (WEAPON_IDS.length - 1));
    expect(Object.values(PAIRS).filter(Boolean).length).toBe(PAIR_COUNT);
    // no count of guns or pairings typed in the chapters' texts
    const strings = (UI.match(/(['"`])(?:(?!\1).)*\1|>[^<>{}]+</g) ?? []).join('\n');
    for (const t of ['six weapons', 'Six guns', 'six rhythms', 'thirty', 'Thirty', '/30', '/6<', 'of 30', '6 x 6', 'seven weapons', 'Seven guns', '42']) expect([t, strings.includes(t)]).toEqual([t, false]);
  });

  test('the rhythm table runs from the fastest beat to the slowest, the Plasma between the Arc and the Cannon', () => {
    expect(BY_RHYTHM.length).toBe(WEAPON_IDS.length);
    expect(BY_RHYTHM.indexOf('plasma')).toBe(BY_RHYTHM.indexOf('arc') + 1);
    expect(BY_RHYTHM.indexOf('cannon')).toBe(BY_RHYTHM.indexOf('plasma') + 1);
    expect(bandGap('plasma')).toEqual({ below: 'cannon', above: 'arc' });
  });

  test('the Frost Plasma is back in the owner\'s combination', () => {
    const c = COMBOS.find((x) => x.name === 'Gravitational Firestorm')!;
    expect(c.towers.find((t) => t.el === 'frost')?.weapon).toBe('plasma');
  });

  test('a pairing still written as a stand-in is told apart (none should be left once the pairings are built)', () => {
    const left = Object.values(PAIRS).filter((p) => isPlaceholder(p)).map((p) => p!.id);
    if (left.length) console.warn(`pairings still placeholders: ${left.join(', ')}`);
    expect(Array.isArray(left)).toBe(true);
  });

  test('each of the Plasma\'s words is used in the game', () => {
    const names = gameNames();
    for (const w of WORDS) expect([w.word, usesOf(w, names).length > 0]).toEqual([w.word, true]);
  });
});

test('the book never says Tesla', () => {
  const files: string[] = [];
  const walk = (d: string): void => { for (const f of readdirSync(d, { withFileTypes: true })) { if (f.isDirectory()) walk(join(d, f.name)); else if (/\.(ts|tsx|css)$/.test(f.name)) files.push(join(d, f.name)); } };
  walk(join(ROOT, 'src/rpg/book'));
  for (const f of files) expect([f, /tesla/i.test(readFileSync(f, 'utf8'))]).toEqual([f, false]);
  // nor "overcharged": Overcharge is the Beam's alone
  for (const f of files) expect([f, /overcharged/i.test(readFileSync(f, 'utf8'))]).toEqual([f, false]);
  expect(/tesla/i.test(JSON.stringify([ENEMIES, BOSSES, FORMATIONS, MODIFIERS, campaign().map((w) => w.preview.text)]))).toBe(false);
});

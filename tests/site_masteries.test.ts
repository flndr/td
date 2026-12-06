// Data of the website's Masteries page (src/site/masteries/data.ts, numbers.ts): every lane, grade, path and tier
// of the rules is on the page, nothing is written by hand (a rules object with the lanes re-ordered and one
// removed gives page data that follows it), links and search work, and the sandbox gives a sheet for every grade
// and an offer for every tier. No particular values are assumed (the masteries are being reshaped).
import { describe, expect, test } from 'bun:test';
import { FAMILY_ABILITIES } from '../src/data/abilities';
import type { MasteryRules } from '../src/mastery/contract';
import { MASTERY_RULES } from '../src/mastery/data/rules';
import { TIERS, type TierId } from '../src/data/abilities';
import { TREE, decode } from '../src/mastery/model';
import { hashOf, ladderBuild, pageData, parseHash, search, tierBuild } from '../src/site/masteries/data';
import { diff, figures, ladder, tierOffer } from '../src/site/masteries/numbers';

describe('masteries page data', () => {
  const d = pageData();

  test('every lane of the rules, in lane order, with every grade, path and tier', () => {
    expect(d.lanes.map((l) => l.id)).toEqual([...MASTERY_RULES.laneOrder]);
    for (const l of d.lanes) {
      const r = MASTERY_RULES.lanes[l.id];
      expect(l.title).toBe(r.title);
      expect(l.installs).toBe(r.installs);
      expect(l.grades.map((g) => g.name)).toEqual(r.core.map((c) => c.name));
      expect(l.grades.map((g) => g.line)).toEqual(r.core.map((c) => c.line));
      l.grades.forEach((g, i) => {
        expect(g.age).toBe(MASTERY_RULES.gradeAge[i]);
        expect(g.ageName).toBe(MASTERY_RULES.worldAges[g.age].name);
        expect(g.cost).toBeGreaterThan(0);
      });
      const fam = FAMILY_ABILITIES[l.id];
      expect(l.paths.map((p) => p.id)).toEqual(fam.paths.map((p) => p.id));
      l.paths.forEach((p, i) => {
        const over = MASTERY_RULES.text[p.id];
        expect(p.name).toBe(over?.name ?? fam.paths[i].name);
        expect(p.tiers.map((t) => t.tierId)).toEqual([...fam.paths[i].tiers]);
        for (const t of p.tiers) {
          expect(t.name).toBe(MASTERY_RULES.text[t.tierId]?.name ?? t.name);
          expect(t.name.length).toBeGreaterThan(0);
          expect(t.rule.length).toBeGreaterThan(0);
          expect(t.cost).toBeGreaterThan(0);
        }
      });
      // one partner per other lane, each with a pair name
      expect(l.partners.map((p) => p.lane).sort()).toEqual(d.lanes.filter((o) => o.id !== l.id).map((o) => o.id).sort());
      for (const p of l.partners) expect(p.name.length).toBeGreaterThan(0);
      // the tree link holds a build that runs this lane
      const back = decode(l.code);
      expect(back.ok).toBe(true);
      if (back.ok) expect(back.build.nodes).toContain(l.grades[0].node);
    }
    const tiers = d.lanes.reduce((n, l) => n + l.tierCount, 0);
    expect(tiers).toBe(Object.values(FAMILY_ABILITIES).filter((f) => MASTERY_RULES.laneOrder.includes(f.id)).reduce((n, f) => n + f.paths.reduce((m, p) => m + p.tiers.length, 0), 0));
  });

  test('kinds come from what the grades give', () => {
    for (const l of d.lanes) {
      const g = MASTERY_RULES.grades?.[l.id];
      if (g?.income !== undefined) expect(l.kind).toBe('earner');
      else if (g?.buffDmg !== undefined || g?.slow !== undefined) expect(l.kind).toBe('support');
      else expect(l.kind).toBe('weapon');
    }
  });

  test('the page follows the rules: lanes re-ordered, one removed, one renamed', () => {
    const order = [...MASTERY_RULES.laneOrder].reverse();
    const gone = order.splice(2, 1)[0];
    const keep = order[0];
    const rules: MasteryRules = {
      ...MASTERY_RULES,
      laneOrder: order,
      lanes: { ...MASTERY_RULES.lanes, [keep]: { ...MASTERY_RULES.lanes[keep], title: 'Renamed Lane' } },
    };
    const e = pageData(rules);
    expect(e.lanes.map((l) => l.id)).toEqual(order);
    expect(e.lane[gone]).toBeUndefined();
    expect(e.lanes[0].title).toBe('Renamed Lane');
    for (const l of e.lanes) {
      expect(l.index).toBe(order.indexOf(l.id));
      expect(l.partners.length).toBe(order.length - 1);
      expect(l.partners.some((p) => p.lane === gone)).toBe(false);
      // partners in the new lane order
      const ix = l.partners.map((p) => order.indexOf(p.lane));
      expect(ix).toEqual([...ix].sort((a, b) => a - b));
    }
    expect(search(e, 'Renamed Lane').some((h) => h.lane === keep && h.what === 'lane')).toBe(true);
    expect(search(e, MASTERY_RULES.lanes[gone].title).some((h) => h.lane === gone)).toBe(false);
    expect(parseHash('#' + gone, e)).toEqual({ kind: 'overview' });
  });

  test('grades follow a changed grade-to-age table and prices', () => {
    const rules: MasteryRules = { ...MASTERY_RULES, gradeAge: [0, 0, 1, 1, 2, 2], cost: { ...MASTERY_RULES.cost, core: [1, 5, 5, 5, 5, 5] } };
    const e = pageData(rules);
    for (const l of e.lanes) {
      expect(l.grades.map((g) => g.age)).toEqual([0, 0, 1, 1, 2, 2]);
      expect(l.grades.slice(1).map((g) => g.cost)).toEqual([5, 5, 5, 5, 5]);
    }
  });

  test('links: lane, compare, unknown', () => {
    const [a, b] = d.lanes;
    expect(parseHash('#' + a.id, d)).toEqual({ kind: 'lane', lane: a.id });
    expect(parseHash(`#compare=${a.id},${b.id}&grade=3`, d)).toEqual({ kind: 'compare', a: a.id, b: b.id, grade: 2 });
    expect(parseHash('#compare=nope', d).kind).toBe('compare');
    expect(parseHash('#nothing', d)).toEqual({ kind: 'overview' });
    const r = { kind: 'compare', a: a.id, b: b.id, grade: 4 } as const;
    expect(parseHash(hashOf(r), d)).toEqual(r);
  });

  test('search finds grades, tiers by their rules, and pairs', () => {
    const l = d.lanes[0];
    expect(search(d, l.grades[3].name).some((h) => h.lane === l.id && h.what === 'grade')).toBe(true);
    const t = d.lanes[1].paths[0].tiers[0];
    expect(search(d, t.name).some((h) => h.what === 'tier' && h.lane === d.lanes[1].id)).toBe(true);
    const p = l.partners[0];
    expect(search(d, p.name).some((h) => h.what === 'pair')).toBe(true);
    expect(search(d, 'x')).toEqual([]);
  });

  test('the machines shown are legal builds', () => {
    for (const l of d.lanes) {
      l.grades.forEach((g) => {
        const b = ladderBuild(d, l.id, g.grade)!;
        expect(b.nodes.length).toBe(g.grade + 1);
        expect(b.level).toBe(g.total);
      });
      l.paths.forEach((p, pi) => p.tiers.forEach((_, ti) => expect(tierBuild(d, l.id, pi, ti)).not.toBeNull()));
    }
  });
});

describe('masteries page numbers (the sandbox)', () => {
  const d = pageData();
  test('a sheet for every grade of every lane; the main figure grows', () => {
    for (const l of d.lanes) {
      const rungs = ladder(d, l.id);
      expect(rungs.length).toBe(l.grades.length);
      rungs.forEach((r, i) => {
        expect(r.level).toBe(l.grades[i].total);
        expect(r.sheet.sections.some((s) => s.mastery === l.id || s.id === l.id)).toBe(true);
      });
      const f = figures(rungs, l.id);
      expect(f.length).toBeGreaterThan(0);
      const main = f.find((x) => new Set(x.texts).size > 1);
      expect(main).toBeDefined();
      const v = main!.values;
      if (main!.better === 'higher') expect(v[v.length - 1]!).toBeGreaterThan(v[0]!);
    }
  });
  test('an offer for every tier', () => {
    for (const l of d.lanes) {
      l.paths.forEach((p, pi) => p.tiers.forEach((t, ti) => {
        const o = tierOffer(d, l.id, pi, ti);
        expect(o, t.tierId).not.toBeNull();
        diff(o!); // must not throw
      }));
    }
  });
});

// ---------------------------------------------------------------------------------------------------------------
// The machine game's words. Every text the masteries page and the tree show for a lane, its grades, paths and
// tiers (name, card line, full rule, trade-off, the number line on the sheet) and every line of the sheets the page
// shows must use them: machine (not tower), the mastery names, items (not perks), the three ages.
const OLD_WORDS: readonly RegExp[] = [
  /\btowers?\b/i, /\bfamil(y|ies)\b/i, /\bperks?\b/i, /\bage steps?\b/i, /\bwonders?\b/i, /\badvance\b/i,
  /\b(Stone|Bronze|Medieval)\b/i,
  /\b(Shooter|Bombard|Snare|Storm|Marksman|Plague|Rally|Rallies|Treasury)\b/,
];
/** Phrases where a listed word is right. Prototype is not listed above: it is the current name of the Salvage
 *  showpiece (rules.text). "Storm" is plain English inside two-word names (Storm Lattice, Storm Tree, Acid Storm,
 *  Storm Rail); alone it is the old name of the Arc. */
const ALLOWED: readonly RegExp[] = [/\bStorm (?=[A-Z][a-z])/g, /(?<=[A-Z][a-z]+ )Storm\b/g];
function oldWords(text: string): string[] {
  let t = text;
  for (const a of ALLOWED) t = t.replace(a, '');
  return OLD_WORDS.map((re) => re.exec(t)?.[0]).filter((m): m is string => !!m);
}
function expectMachineWords(where: string, text: string | null | undefined): void {
  if (!text) return;
  const hits = oldWords(text);
  if (hits.length) throw new Error(`${where} uses the old game's words (${hits.join(', ')}): ${text}`);
}

describe('masteries in the machine game\'s words', () => {
  const d = pageData();
  test('the test catches the old words', () => {
    expect(oldWords('Stone tower next to Future Rally')).toEqual(['tower', 'Stone', 'Rally']);
    expect(oldWords('Storm Lattice: 32% more damage. A free epic item pick.')).toEqual([]);
  });

  test('lanes, grades, paths and tiers as the tree and the page show them', () => {
    for (const l of TREE.lanes) {
      expectMachineWords(l.id, l.title);
      expectMachineWords(l.id, l.installs);
      for (const c of l.core) { expectMachineWords(c.id, c.name); expectMachineWords(c.id, c.line); }
      for (const p of l.paths) {
        expectMachineWords(p.id, p.name);
        expectMachineWords(p.id, p.identity);
        for (const t of p.tiers) {
          expectMachineWords(t.id, t.name);
          expectMachineWords(t.id, t.line);
          expectMachineWords(t.id + ' rule', t.rule);
          expectMachineWords(t.id + ' trade-off', t.tradeoff);
          // the template of its number line on the machine's sheet
          const over = MASTERY_RULES.text[t.tierId];
          expectMachineWords(t.id + ' card', over?.card !== undefined ? over.card : TIERS[t.tierId as TierId].cardNumbers);
        }
      }
    }
    for (const l of d.lanes) for (const p of l.partners) { expectMachineWords(p.key, p.name); expectMachineWords(p.key, p.line); }
  });

  test('every sheet and offer the page shows', () => {
    const sheetWords = (where: string, s: import('../src/mastery/contract').MachineSheet): void => {
      for (const l of s.headline) expectMachineWords(where, `${l.label}: ${l.text} ${l.note ?? ''}`);
      for (const sec of s.sections) {
        expectMachineWords(where, sec.title);
        for (const l of sec.lines) expectMachineWords(`${where} ${sec.title}`, `${l.label}: ${l.text} ${l.note ?? ''}`);
        for (const e of sec.effects) expectMachineWords(`${where} ${e.id}`, `${e.name}: ${e.text}`);
      }
    };
    for (const l of d.lanes) {
      for (const r of ladder(d, l.id)) sheetWords(`${l.id} grade ${r.grade}`, r.sheet);
      l.paths.forEach((p, pi) => p.tiers.forEach((t, ti) => {
        const o = tierOffer(d, l.id, pi, ti);
        if (o) { sheetWords(t.tierId + ' before', o.before); sheetWords(t.tierId + ' after', o.after); }
      }));
    }
  });

  test('no number line prints a placeholder of a board the machine is not on', () => {
    // card lines that counted towers or families on the board read 0 on a machine alone ("Tricks: 0")
    for (const l of d.lanes) l.paths.forEach((p, pi) => p.tiers.forEach((t, ti) => {
      const o = tierOffer(d, l.id, pi, ti);
      for (const s of o?.after.sections ?? []) for (const e of s.effects) {
        if (e.id !== t.node) continue;
        expect(/\(\D*\b0 (weapons|machines|uplinks)\b|: 0\)$/.test(e.text), `${t.tierId}: ${e.text}`).toBe(false);
      }
    }));
  });
});

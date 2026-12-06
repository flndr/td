// Data layer of the website's Towers page (src/site/towers/data.ts): every family and age yields stats, gold
// spent grows with age, nothing is NaN, and the numbers equal what the game reports for the same tower built
// the way tests/helpers.ts builds it. No particular values are assumed (balance changes daily).
import { describe, expect, test } from 'bun:test';
import { advanceTo, rich } from './helpers';
import { familyCards, familyForms, FAMILY_ORDER, PLANS } from '../src/site/towers/data';
import { FAMILIES, FUTURE } from '../src/data/ages';
import { FAMILY_ABILITIES } from '../src/data/abilities';
import type { PathIx, StatView } from '../src/types';

function finite(s: StatView, where: string): void {
  for (const [k, v] of Object.entries(s)) {
    if (typeof v !== 'number') continue;
    if (k === 'hits' && v === Infinity) continue; // a field (Snare pulse, Plague pools) hurts everything in it
    if (!Number.isFinite(v)) throw new Error(`${where}: ${k} = ${v}`);
  }
}

describe('towers page data', () => {
  test('every family and age yields finite stats and prices', () => {
    for (const f of FAMILY_ORDER) {
      for (const plan of PLANS) {
        const d = familyForms(f, plan);
        expect(d.build).toBeGreaterThan(0);
        expect(d.rows.map((r) => r.age)).toEqual(FAMILIES[f].forms.map((x) => x.age));
        for (const r of d.rows) {
          finite(r.start.stats, `${f} ${r.age} start`);
          finite(r.full.stats, `${f} ${r.age} full`);
          expect(r.name.length).toBeGreaterThan(0);
          expect(r.upgrades).toBeGreaterThan(0);
          expect(Number.isFinite(r.full.spent)).toBe(true);
          if (r.age < FUTURE) expect(r.advance).toBeGreaterThan(0); else expect(r.advance).toBeNull();
          for (const n of r.start.next) expect(Number.isNaN(n) || n > 0).toBe(true);
          // overtime: after the five upgrades of an age before Future, a level still has a (surcharged) price
          if (r.age < FUTURE) { expect(r.full.surcharge).toBeGreaterThanOrEqual(1); for (const n of r.full.next) expect(Number.isNaN(n) || n > 0).toBe(true); }
          // combat families deal damage, Rally boosts, Treasury pays
          if (f === 'rally') expect(r.full.stats.buffDmg).toBeGreaterThan(0);
          else if (f === 'treasury') expect(r.full.stats.income).toBeGreaterThan(0);
          else expect(r.full.stats.dmg).toBeGreaterThan(0);
        }
      }
    }
  });

  test('gold spent grows with age and within an age', () => {
    for (const f of FAMILY_ORDER) {
      const rows = familyForms(f).rows;
      expect(rows[0].start.spent).toBe(familyForms(f).build);
      for (let i = 0; i < rows.length; i++) {
        expect(rows[i].full.spent).toBeGreaterThan(rows[i].start.spent);
        if (i > 0) {
          expect(rows[i].start.spent).toBeGreaterThan(rows[i - 1].full.spent);
          expect(rows[i].start.spent - rows[i - 1].full.spent).toBe(rows[i - 1].advance!);
        }
      }
    }
  });

  test('matches a tower built and advanced with the test helpers', () => {
    for (const f of FAMILY_ORDER) {
      const g = rich();
      const t = g.build(f, 0, 0)!;
      advanceTo(g, t, FUTURE, () => null); // five upgrades on track 0 per age, picks banked
      while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
      const last = familyForms(f, 0).rows[familyForms(f, 0).rows.length - 1];
      for (const k of ['dmg', 'rate', 'range', 'radius', 'slow', 'chain', 'width', 'buffDmg', 'buffRate', 'income', 'bounty'] as const) {
        expect(last.full.stats[k]).toBeCloseTo(t.s[k], 6);
      }
      expect(last.full.stats.dps).toBeCloseTo(g.dps(t), 4);
      const api = g as unknown as { hitsPerShot?(t: unknown): number };
      if (api.hitsPerShot) expect(last.full.stats.hits).toBe(api.hitsPerShot(t));
      expect(last.full.lv).toEqual([t.lv[0], t.lv[1], t.lv[2]]);
    }
  });

  test('pick tester: picks change the tower as the game does', () => {
    for (const f of FAMILY_ORDER) {
      const picks: PathIx[] = Array.from({ length: FAMILIES[f].picks }, (_, i) => (i % 3) as PathIx);
      const d = familyForms(f, 0, picks);
      const g = rich();
      const t = g.build(f, 0, 0)!;
      let n = 0;
      if (FAMILIES[f].buildPick) g.pick(t, picks[n++]);
      advanceTo(g, t, FUTURE, () => picks[n++] ?? null);
      while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
      const last = d.rows[d.rows.length - 1];
      expect(last.paths).toEqual([t.paths[0], t.paths[1], t.paths[2]]);
      expect(last.full.stats.dmg).toBeCloseTo(t.s.dmg, 6);
      expect(last.full.stats.rate).toBeCloseTo(t.s.rate, 6);
    }
  });

  test('every tier has a card, offered in order, equal to the game pick card', () => {
    for (const f of FAMILY_ORDER) {
      const cards = familyCards(f);
      const fa = FAMILY_ABILITIES[f];
      for (let p = 0; p < 3; p++) {
        expect(cards[p].map((c) => c.id as string)).toEqual(fa.paths[p].tiers.slice(0, FAMILIES[f].picks) as string[]);
        for (const c of cards[p]) { finite(c.before, c.id); finite(c.after, c.id); expect(c.numbers).not.toContain('NaN'); }
        // ages strictly increase along a path
        for (let i = 1; i < cards[p].length; i++) expect(cards[p][i].age).toBeGreaterThan(cards[p][i - 1].age);
      }
      // independent check of path A's last offered card: helpers tower that took path A at every pick before it
      const g = rich();
      const t = g.build(f, 0, 0)!;
      const want = cards[0][cards[0].length - 1];
      if (FAMILIES[f].buildPick) g.pick(t, 0);
      advanceTo(g, t, want.age - 1, () => 0);
      while (t.ageUps < 5) g.upgrade(t, 0, 5 - t.ageUps);
      if (want.atBuild) continue;
      const offer = g.pickOffer(t, true)[0];
      expect(offer.tierId).toBe(want.id);
      expect(offer.numbers).toBe(want.numbers);
    }
  });
});

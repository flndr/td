// The Machine page (src/site/machine): its pure logic against the mastery data, the model and the sandbox.
// No figure of the design is written here: every expectation is read from the data or the model.
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { MACHINE_ART } from '../src/mastery/art';
import { ITEMS, ITEM_RULES } from '../src/mastery/data/items';
import { MASTERY_RULES, PRESET_BUILDS } from '../src/mastery/data/rules';
import { TREE, itemSlots, lanesOf, levelCap, levelGold, maxLanes, presetProblems } from '../src/mastery/model';
import { MACHINE_BOARD } from '../src/art/machine';
import {
  FRAMES, LANE_IDS, ageCaps, groupOf, itemGroups, defaultState, focusOf, gameArt, gold, itemsByRarity, laneOrdered, machineArtBase, makeHash, mountBuild,
  overdriveExample, parseHash, pointFacts, presetBuild, priceCurve, shownPresets, slotSteps, toggleMount,
} from '../src/site/machine/data';
import { live } from '../src/site/machine/live';

const PUBLIC = join(import.meta.dir, '..', 'public');

describe('machine page: frames and pictures', () => {
  test('one frame per world age, named by the data', () => {
    expect(FRAMES.length).toBe(MASTERY_RULES.worldAges.length);
    FRAMES.forEach((f, i) => { expect(f.frame).toBe(MASTERY_RULES.worldAges[i].frame); expect(f.age).toBe(MASTERY_RULES.worldAges[i].name); });
  });
  test('the layered pictures and board atlases exist where the page asks for them', () => {
    const base = machineArtBase('../');
    expect(base.startsWith('../play/')).toBe(true);
    const disk = (url: string): string => join(PUBLIC, url.replace(/^\.\.\/play\//, ''));
    for (const f of FRAMES) {
      expect(existsSync(disk(`${base}/${f.id}/chassis.webp`))).toBe(true);
      for (const m of MACHINE_ART.order) expect(existsSync(disk(`${base}/${f.id}/${m}.webp`))).toBe(true);
      const board = MACHINE_BOARD[f.id as keyof typeof MACHINE_BOARD];
      expect(board).toBeTruthy();
      expect(existsSync(disk(gameArt(board!.image, '../')))).toBe(true);
    }
  });
});

describe('machine page: mounting and the hash', () => {
  test('never more masteries than the rules allow; a further one replaces the first', () => {
    let mount = [] as ReturnType<typeof toggleMount>;
    for (const m of LANE_IDS) { mount = toggleMount(mount, m); expect(mount.length).toBeLessThanOrEqual(maxLanes()); }
    expect(mount[mount.length - 1]).toBe(LANE_IDS[LANE_IDS.length - 1]);
    expect(toggleMount(mount, mount[0])).not.toContain(mount[0]);
    expect(mountBuild(mount, 0).nodes.length).toBe(mount.length);
  });
  test('the hash round-trips and ignores what it does not know', () => {
    const st = { frame: FRAMES.length - 1, mount: laneOrdered(LANE_IDS.slice(0, maxLanes())), build: PRESET_BUILDS[PRESET_BUILDS.length - 1].id };
    expect(parseHash(makeHash(st))).toEqual(st);
    const base = defaultState();
    expect(parseHash('#frame=nowhere&build=nothing')).toEqual(base);
    expect(parseHash('#mount=a,b,c').mount).toEqual([]);
    expect(parseHash(`#frame=${MASTERY_RULES.worldAges[1].id}`).frame).toBe(1);
  });
});

describe('machine page: example machines', () => {
  test('three or four legal, different builds, among them a pair and a one-mastery machine', () => {
    const shown = shownPresets();
    expect(shown.length).toBeGreaterThanOrEqual(3);
    expect(shown.length).toBeLessThanOrEqual(4);
    expect(new Set(shown.map((p) => p.id)).size).toBe(shown.length);
    for (const p of shown) expect(presetProblems(p)).toEqual([]);
    expect(shown.some((p) => lanesOf(presetBuild(p)).length === 1)).toBe(true);
    expect(shown.some((p) => lanesOf(presetBuild(p)).length === 2)).toBe(true);
  });
  test('every shown machine has a real sheet; a fitted item changes it', () => {
    const fit = ITEMS.find((i) => i.kind === 'fit' && !i.mastery)!;
    for (const p of shownPresets()) {
      const b = presetBuild(p);
      const s = live.sheet(b);
      expect(s.headline.length).toBeGreaterThan(0);
      for (const l of s.headline) expect(Number.isNaN(l.value)).toBe(false);
      expect(s.sections.filter((x) => x.mastery).map((x) => x.mastery).sort()).toEqual([...lanesOf(b)].sort());
      const o = live.itemOffer(b, fit.id);
      expect(o).not.toBeNull();
      expect(JSON.stringify(o!.after)).not.toBe(JSON.stringify(o!.before));
    }
  });
});

describe('machine page: how it grows', () => {
  test('price curve and caps follow the model', () => {
    const c = priceCurve(30);
    expect(c.length).toBe(30);
    c.forEach((p) => expect(p.gold).toBe(levelGold(p.level)));
    const caps = ageCaps();
    expect(caps.map((x) => x.cap)).toEqual(MASTERY_RULES.worldAges.map((_, i) => levelCap(i)));
    for (let i = 1; i < caps.length; i++) expect(caps[i].total).toBeGreaterThan(caps[i - 1].total);
  });
  test('points: the cap against the tree, a lane and a pair', () => {
    const pf = pointFacts();
    expect(pf.cap).toBe(MASTERY_RULES.pointCap);
    expect(pf.tree).toBe(TREE.totalCost);
    expect(pf.pairs).toBe(TREE.pairs.length);
    expect(pf.solo[0]).toBeLessThanOrEqual(pf.solo[1]);
    expect(pf.pair[0]).toBeGreaterThan(pf.solo[1]);
  });
  test('focus only for one mastery; overdrive past the first cap', () => {
    for (const p of PRESET_BUILDS) {
      const f = focusOf(presetBuild(p));
      if (lanesOf(presetBuild(p)).length !== 1) expect(f.pct).toBe(0);
      else expect(f.pct).toBe(f.spare * (MASTERY_RULES.focus?.pctPerPoint ?? 0));
    }
    const od = overdriveExample(5);
    expect(od.level - od.cap).toBe(5);
    expect(od.cap).toBe(levelCap(0));
  });
});

describe('machine page: items', () => {
  test('slots by level and every item once, by rarity', () => {
    expect(slotSteps().map((s) => s.slots)).toEqual(ITEM_RULES.slotsAtLevel.map((l) => itemSlots(l)));
    const g = itemsByRarity();
    expect(g.flatMap((x) => x.items).length).toBe(ITEMS.length);
    for (const x of g) for (const it of x.items) expect(it.rarity).toBe(x.rarity);
  });
  test('items are filed by their real kind: fitted by rarity, used once apart', () => {
    const g = itemGroups();
    expect(g.flatMap((x) => x.items).length).toBe(ITEMS.length);
    for (const x of g) for (const it of x.items) { expect(it.kind).toBe(x.kind); expect(groupOf(it)).toBe(x.key); if (x.rarity) expect(it.rarity).toBe(x.rarity); }
    expect(g.filter((x) => x.kind !== 'fit').flatMap((x) => x.items).map((i) => i.id).sort()).toEqual(ITEMS.filter((i) => i.kind !== 'fit').map((i) => i.id).sort());
  });
  test('gold reads short', () => {
    expect(gold(100)).toBe('100');
    expect(gold(1423)).toBe('1,423');
    expect(gold(23_300)).toBe('23.3k');
    expect(gold(2_920_000)).toBe('2.92M');
  });
});

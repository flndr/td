// Lint over the real weapon data in src/rpg/data, per weapon (one describe per weapon, one test per check), so that
// a converted weapon is green on its own while the others are still being converted to the lanes shape
// (concept/docs/TOWER_RPG_LANES.md). A weapon whose WeaponDef still has `stub: true` is skipped. Points and soft
// guidance are printed as warnings and never fail.
import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { ELEMENT_IDS, WEAPON_IDS } from '../src/rpg/contract';
import { ELEMENTS, PAIRS, RULES, WEAPONS } from '../src/rpg/data';
import * as M from '../src/rpg/model';
import { ELEMENT_LINT_CHECKS, LINT_CHECKS, elementNameCollisions, lintElement, lintWeapon } from '../src/rpg/model/lint';

// The lint walks every node of six weapons; on a loaded machine it needs more than bun's 5 s.
setDefaultTimeout(60_000);

const model = M.createModel({ weapons: WEAPONS, pairs: PAIRS, rules: RULES });
const skipped = WEAPON_IDS.filter((w) => WEAPONS[w].stub);
if (skipped.length) console.log(`rpg data lint: skipped while still placeholders: ${skipped.join(', ')}`);

test('every weapon id has a WeaponDef with that id', () => {
  for (const w of WEAPON_IDS) expect(WEAPONS[w].id).toBe(w);
});

for (const w of WEAPON_IDS) {
  const stub = !!WEAPONS[w].stub;
  describe(`${w}${stub ? ' (placeholder, skipped)' : ''}`, () => {
    // Lint once per weapon, lazily, so skipped weapons cost nothing.
    let cached: ReturnType<typeof lintWeapon> | null = null;
    const result = () => (cached ??= lintWeapon({ weapons: WEAPONS, pairs: PAIRS, rules: RULES }, model, w));

    for (const check of LINT_CHECKS) {
      test.skipIf(stub)(check, () => {
        expect(result().errors[check]).toEqual([]);
      });
    }

    test.skipIf(stub)('points and guidance (warnings only)', () => {
      const r = result();
      console.log([`rpg data lint, ${w}:`, ...r.budgets.map((b) => `  points  ${b}`), ...r.warnings.map((x) => `  warning ${x}`)].join('\n'));
      expect(true).toBe(true);
    });
  });
}

/* ---------- the element trees (ELEMENTS_BUILD.md; a stub is checked for its shape only) ---------- */

test('every element id has an ElementDef with that id', () => {
  for (const el of ELEMENT_IDS) expect(ELEMENTS[el].id).toBe(el);
});

for (const el of ELEMENT_IDS) {
  const stub = !!ELEMENTS[el].stub;
  describe(`element ${el}${stub ? ' (stub: shape only)' : ''}`, () => {
    let cached: ReturnType<typeof lintElement> | null = null;
    const result = () => (cached ??= lintElement({ weapons: WEAPONS, pairs: PAIRS, rules: RULES, elements: ELEMENTS }, el));
    for (const check of ELEMENT_LINT_CHECKS) test(check, () => { expect(result().errors[check]).toEqual([]); });
    test('guidance (warnings only)', () => {
      const r = result();
      if (r.warnings.length) console.log([`rpg element lint, ${el}:`, ...r.warnings.map((x) => `  warning ${x}`)].join('\n'));
      expect(true).toBe(true);
    });
  });
}

describe('element lint catches broken data', () => {
  const broken = (plant: (els: typeof ELEMENTS) => void) => {
    const elements = structuredClone(ELEMENTS);
    plant(elements);
    return lintElement({ weapons: WEAPONS, pairs: PAIRS, rules: RULES, elements }, 'poison').errors;
  };
  test('a keystone that costs 1, an out-of-order requirement, a node on a core stat, an unstated number', () => {
    const e = broken((els) => {
      const n = els.poison.nodes;
      const pandemic = n.find((x) => x.id === 'e:poison/pandemic')!;
      pandemic.cost = [1];
      const potent = n.find((x) => x.id === 'e:poison/potent-infection')!;
      potent.requires = [{ node: 'e:poison/root' }];
      const tp = n.find((x) => x.id === 'e:poison/toxic-potency')!;
      tp.ranks[0].mods = [{ stat: 'damage', op: 'pct', value: 20 }];
      const tc = n.find((x) => x.id === 'e:poison/toxic-capacity')!;
      tc.ranks[1].text = 'More Toxicity';
    });
    expect(e.kinds.some((x) => x.includes('pandemic'))).toBe(true);
    expect(e.requirements.some((x) => x.includes('potent-infection'))).toBe(true);
    expect(e.stats.some((x) => x.includes("'damage'"))).toBe(true);
    expect(e.texts.some((x) => x.includes('toxic-capacity'))).toBe(true);
  });
  test('a branch that costs more than 13 or puts its keystone more than 7 away', () => {
    const e = broken((els) => {
      const n = els.poison.nodes.find((x) => x.id === 'e:poison/death-transmission')!;
      n.ranks = [n.ranks[0], n.ranks[0], n.ranks[0]]; n.cost = [1, 1, 1];          // no one-rank step left: 15
      const k = els.poison.nodes.find((x) => x.id === 'e:poison/toxic-rupture')!;
      k.cost = [4];
    });
    expect(e.kinds.some((x) => x.includes('infection') && x.includes('costs 15'))).toBe(true);
    expect(e.kinds.some((x) => x.includes('toxic-rupture') && x.includes('8 points away'))).toBe(true);
    expect(e.kinds.some((x) => x.includes('one-rank steps'))).toBe(true);
  });
  test('every branch of every element, stubs included, costs 13 and puts its keystone 7 away', () => {
    for (const el of ELEMENT_IDS) for (const b of ELEMENTS[el].branches) {
      const ns = ELEMENTS[el].nodes.filter((n) => n.branch === b.id);
      expect([el, b.id, ns.reduce((a, n) => a + n.cost.reduce((x, c) => x + c, 0), 0), ns.reduce((a, n) => a + n.cost[0], 0)]).toEqual([el, b.id, 13, 7]);
    }
  });
  test('a branch with four nodes and a node without a branch', () => {
    const e = broken((els) => { els.poison.nodes = els.poison.nodes.filter((x) => x.id !== 'e:poison/wider-pools'); els.poison.nodes[2].branch = undefined; });
    expect(e.shape.length).toBeGreaterThan(0);
  });
});

test('name collisions of the element trees are listed (the lead decides renames)', () => {
  const list = elementNameCollisions({ weapons: WEAPONS, pairs: PAIRS, rules: RULES, elements: ELEMENTS });
  console.log(`element name collisions:\n${list.map((c) => `  ${c.name}: ${c.where.join(', ')}`).join('\n')}`);
  // The old upgrades renamed on 12 December 2026 (concept/docs/next/RENAMES.md) no longer share a name with an
  // element: whatever the element trees list, no weapon, path, pairing or weapon node or mechanic is in these.
  const weaponSide = /^(weapon |path |pairing |node [psx]:|mech (gunner|cannon|missile|railgun|arc|beam)[.+])/;
  for (const name of ['Overload', 'Voltage', 'High Voltage', 'Chain Reaction', 'Volatile', 'Pressure', 'Heat', 'Singularity', 'Static Field']) {
    expect([name, list.find((c) => c.name === name)?.where.filter((w) => weaponSide.test(w)) ?? []]).toEqual([name, []]);
  }
});

/* ---------- the checks catch what they guard against (defects planted in the Gunner's file) ---------- */

describe('lint checks catch broken data', () => {
  // Each test lints a copy of the real catalogue with one defect planted in the Gunner's file.
  const broken = (plant: (weapons: typeof WEAPONS, pairs: typeof PAIRS) => void) => {
    const weapons = structuredClone(WEAPONS);
    const pairs = structuredClone(PAIRS);
    plant(weapons, pairs);
    const cat = { weapons, pairs, rules: RULES };
    return lintWeapon(cat, M.createModel(cat), 'gunner').errors;
  };
  const node = (weapons: typeof WEAPONS, id: string) => weapons.gunner.primary.find((n) => n.id === id)!;

  test('primary: a node that is not a lane, a form or an upgrade is an error', () => {
    const e = broken((weapons) => { weapons.gunner.primary.push({ ...node(weapons, 'p:gunner/speed'), id: 'p:gunner/extra', role: undefined, lane: undefined, name: 'Extra Node' }); });
    expect(e.primary.some((x) => x.includes('p:gunner/extra') && x.includes('not part of the shape'))).toBe(true);
  });

  test('primary: a lane with 3 ranks or another name is an error', () => {
    const e = broken((weapons) => {
      const n = node(weapons, 'p:gunner/power');
      n.ranks = n.ranks.slice(0, 3); n.cost = n.cost.slice(0, 3); n.name = 'Damage';
    });
    expect(e.primary.some((x) => x.includes('p:gunner/power') && x.includes('ranks of 1 point'))).toBe(true);
    expect(e.primary.some((x) => x.includes("named 'Power'"))).toBe(true);
  });

  test('forms: a form that needs path points or costs 5 is an error', () => {
    const e = broken((weapons) => {
      const k = node(weapons, 'p:gunner/sniper');
      k.requires = [{ tree: 'p:gunner', path: 'precision', points: 7 }, { level: 12 }];
      k.cost = [5];
    });
    expect(e.forms.some((x) => x.includes('sniper') && x.includes('nothing else'))).toBe(true);
    expect(e.forms.some((x) => x.includes('sniper') && x.includes('costs [3]'))).toBe(true);
    expect(e.requirements.some((x) => x.includes('no longer a requirement'))).toBe(true);
  });

  test('forms: an upgrade that requires another node than its form is an error', () => {
    const e = broken((weapons) => { node(weapons, 'p:gunner/coolant').requires = [{ node: 'p:gunner/spin-up' }]; });
    expect(e.forms.some((x) => x.includes('p:gunner/coolant'))).toBe(true);
  });

  test('secondary: a node besides the gateway is an error', () => {
    const e = broken((weapons) => { weapons.gunner.secondary.nodes.push({ ...weapons.gunner.secondary.nodes[0], id: 's:gunner/extra', kind: 'attribute', name: 'Extra Node' }); });
    expect(e.secondary.some((x) => x.includes('only its gateway'))).toBe(true);
  });

  test('pairings: a wrong name, a synergy with a points requirement and a missing bar are errors', () => {
    const e = broken((_, pairs) => {
      const p = pairs['gunner+arc']!;
      p.name = 'Conductive Ammunition';
      p.nodes.find((n) => n.id === 'x:gunner+arc/thunderstorm')!.requires = [{ level: 20 }, { tree: 'p:gunner', points: 8 }];
      p.nodes = p.nodes.filter((n) => n.id !== 'x:gunner+arc/overload-power');
    });
    expect(e.pairings.some((x) => x.includes("'Charged Rounds'"))).toBe(true);
    expect(e.pairings.some((x) => x.includes('thunderstorm') && x.includes('nothing else'))).toBe(true);
    expect(e.pairings.some((x) => x.includes('overload-rounds') && x.includes('0 bars'))).toBe(true);
  });

  test('secondaryUse: a pairing whose gateway ignores its secondary tree is an error', () => {
    const e = broken((_, pairs) => { pairs['gunner+arc']!.gateway = { text: 'Nothing of the Arc tree', grants: [] }; });
    expect(e.secondaryUse.some((x) => x.includes('gateway'))).toBe(true);
  });

  test('names: a name used for two different things is an error; lanes share theirs', () => {
    const e = broken((weapons) => { node(weapons, 'p:gunner/ricochet').name = 'Thunderstorm'; });
    expect(e.names.some((x) => x.includes("'Thunderstorm'"))).toBe(true);
    expect(broken(() => {}).names).toEqual([]);
  });

  test('visibility: a stat or placeholder the tower does not have is an error', () => {
    const e = broken((weapons) => {
      node(weapons, 'p:gunner/speed').ranks[0].mods = [{ stat: 'arc.jumps', op: 'add', value: 1 }];
      weapons.gunner.mechanics[0].text += ' {cannon.payload}';
    });
    expect(e.visibility.some((x) => x.includes("'arc.jumps'"))).toBe(true);
    expect(e.visibility.some((x) => x.includes("'cannon.payload'"))).toBe(true);
  });

  test('texts: a rank text whose number disagrees with its mods is an error; a form may state it in its tradeoff', () => {
    expect(broken((weapons) => { node(weapons, 'p:gunner/speed').ranks[0].text = 'Fire rate +99%'; }).texts.length).toBeGreaterThan(0);
    expect(broken((weapons) => { node(weapons, 'p:gunner/autocannon').tradeoff = 'Fewer shots'; }).texts.some((x) => x.includes('autocannon'))).toBe(true);
  });

  test('texts: a number written into a mechanic text (not a stat) is an error', () => {
    const e = broken((weapons) => { weapons.gunner.mechanics[0].text += ' Stuns for 0.5 s.'; });
    expect(e.texts.some((x) => x.includes('must be stats'))).toBe(true);
  });

  test('vocabulary: a retired word is an error', () => {
    const e = broken((weapons) => { node(weapons, 'p:gunner/speed').ranks[0].text += ', staggers enemies'; });
    expect(e.vocabulary.some((x) => x.includes('staggers'))).toBe(true);
  });
});

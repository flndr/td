// Lint over the real weapon data in src/rpg/data, per weapon. A weapon whose WeaponDef still has `stub: true` is
// skipped (its designer is not done). Budgets and soft guidance are printed as warnings and never fail.
import { describe, expect, setDefaultTimeout, test } from 'bun:test';
import { WEAPON_IDS } from '../src/rpg/contract';
import { PAIRS, RULES, WEAPONS } from '../src/rpg/data';
import * as M from '../src/rpg/model';
import { LINT_CHECKS, cheapestRoutes, lintWeapon } from '../src/rpg/model/lint';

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

    test.skipIf(stub)('budgets and guidance (warnings only)', () => {
      const r = result();
      console.log([`rpg data lint, ${w}:`, ...r.budgets.map((b) => `  budget  ${b}`), ...r.warnings.map((x) => `  warning ${x}`)].join('\n'));
      expect(true).toBe(true);
    });
  });
}

/* ---------- the game-wide checks catch what they guard against (the design edit) ---------- */

describe('game-wide lint checks catch broken data', () => {
  // Each test lints a copy of the real catalogue with one defect planted in the Railgun's file.
  const broken = (plant: (weapons: typeof WEAPONS, pairs: typeof PAIRS) => void) => {
    const weapons = structuredClone(WEAPONS);
    const pairs = structuredClone(PAIRS);
    plant(weapons, pairs);
    const cat = { weapons, pairs, rules: RULES };
    return lintWeapon(cat, M.createModel(cat), 'railgun').errors;
  };

  test('the real data is clean on every new check', () => {
    for (const w of WEAPON_IDS) {
      const r = lintWeapon({ weapons: WEAPONS, pairs: PAIRS, rules: RULES }, model, w);
      for (const c of ['visibility', 'names', 'secondaryUse', 'texts', 'vocabulary', 'layout'] as const) expect(r.errors[c]).toEqual([]);
    }
  });

  test('secondaryUse: a pairing that ignores its secondary tree is an error', () => {
    const e = broken((_, pairs) => {
      const p = pairs['railgun+arc']!;
      p.gateway = { text: 'Nothing of the Arc tree', grants: [] };
      for (const n of p.nodes) { n.grants = []; n.revokes = []; for (const r of n.ranks) r.mods = []; }
    });
    expect(e.secondaryUse.some((x) => x.includes('gateway'))).toBe(true);
    expect(e.secondaryUse.some((x) => x.includes('no hybrid node'))).toBe(true);
  });

  test('names: a name used for two different things is an error', () => {
    const e = broken((weapons) => { weapons.railgun.primary[1].name = 'Chain Reaction'; });
    expect(e.names.some((x) => x.includes("'Chain Reaction'"))).toBe(true);
  });

  test('visibility: a stat or placeholder the tower does not have is an error', () => {
    const e = broken((weapons) => {
      weapons.railgun.primary[1].ranks[0].mods = [{ stat: 'arc.jumps', op: 'add', value: 1 }];
      weapons.railgun.mechanics[0].text += ' {gunner.windUp}';
    });
    expect(e.visibility.some((x) => x.includes("'arc.jumps'"))).toBe(true);
    expect(e.visibility.some((x) => x.includes("'gunner.windUp'"))).toBe(true);
  });

  test('texts: a rank text whose number disagrees with its mods is an error', () => {
    const e = broken((weapons) => { weapons.railgun.primary[1].ranks[0].text = 'Fire rate +99%'; });
    expect(e.texts.length).toBeGreaterThan(0);
  });

  test('vocabulary: a retired word is an error', () => {
    const e = broken((weapons) => { weapons.railgun.primary[1].ranks[0].text += ', staggers enemies'; });
    expect(e.vocabulary.some((x) => x.includes('staggers'))).toBe(true);
  });

  test('layout: a hybrid node outside the top row is an error', () => {
    const e = broken((_, pairs) => { pairs['railgun+arc']!.nodes[0].row = 1; });
    expect(e.layout.length).toBeGreaterThan(0);
  });

  /* ---------- the data fix (concept/docs/TOWER_RPG_DATAFIX.md) ---------- */

  test('keystones: a specialization keystone that needs 8 path points (level 13) is an error', () => {
    const e = broken((weapons) => {
      const k = weapons.railgun.primary.find((n) => n.id === 'p:railgun/mass-driver')!;
      k.requires = k.requires!.map((r) => ('tree' in r ? { ...r, points: 8 } : r));
    });
    expect(e.keystones.some((x) => x.includes('mass-driver'))).toBe(true);
    expect(e.reachability.some((x) => x.includes('mass-driver') && x.includes('13 points'))).toBe(true);
  });

  test('layout and reachability: the old hybrid keystone gate (10, 6, 4: level 25) is an error', () => {
    const e = broken((_, pairs) => {
      const k = pairs['railgun+arc']!.nodes.find((n) => n.kind === 'hybridKeystone')!;
      k.requires = [{ level: 20 }, { tree: 'p:railgun', points: 10 }, { tree: 's:arc', points: 6 }, { tree: 'x:railgun+arc', points: 4 }];
    });
    expect(e.layout.some((x) => x.includes('a hybrid keystone requires exactly'))).toBe(true);
    expect(e.reachability.some((x) => x.includes('x:railgun+arc') && x.includes('25 points'))).toBe(true);
  });

  test('reachability: a pairing whose hybrid nodes all start at 2 points cannot reach its keystone at 20', () => {
    const e = broken((_, pairs) => { for (const n of pairs['railgun+arc']!.nodes) if (n.kind === 'hybrid') n.cost = n.cost.map(() => 2); });
    expect(e.reachability.some((x) => x.includes('x:railgun+arc') && x.includes('21 points'))).toBe(true);
  });

  test('layout: a hybrid node that asks more of the secondary tree than its keystone is an error', () => {
    const e = broken((_, pairs) => {
      const n = pairs['railgun+arc']!.nodes[0];
      n.requires = n.requires!.map((r) => ('tree' in r && r.tree === 's:arc' ? { ...r, points: 5 } : r));
    });
    expect(e.layout.some((x) => x.includes('asks at most 4'))).toBe(true);
  });

  test('texts: a number written into a mechanic text (not a stat) is an error', () => {
    const e = broken((weapons) => { weapons.railgun.mechanics[0].text += ' Stuns for 0.5 s.'; });
    expect(e.texts.some((x) => x.includes('must be stats'))).toBe(true);
  });

  test('every keystone is reachable at its stated level (cheapest route, exact)', () => {
    const cat = { weapons: WEAPONS, pairs: PAIRS, rules: RULES };
    for (const w of WEAPON_IDS) {
      const routes = cheapestRoutes(cat, w);
      for (const n of WEAPONS[w].primary.filter((x) => x.kind === 'keystone')) expect(routes.get(n.id)).toBe(RULES.keystoneLevel * RULES.pointsPerLevel);
      for (const p of Object.values(PAIRS)) if (p && p.primary === w) for (const n of p.nodes.filter((x) => x.kind === 'hybridKeystone')) expect(routes.get(n.id)).toBe(RULES.hybridKeystoneLevel * RULES.pointsPerLevel);
    }
  });
});

// Lint over the real weapon data in src/rpg/data, per weapon. A weapon whose WeaponDef still has `stub: true` is
// skipped (its designer is not done). Budgets and soft guidance are printed as warnings and never fail.
import { describe, expect, test } from 'bun:test';
import { WEAPON_IDS } from '../src/rpg/contract';
import { PAIRS, RULES, WEAPONS } from '../src/rpg/data';
import * as M from '../src/rpg/model';
import { LINT_CHECKS, lintWeapon } from '../src/rpg/model/lint';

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

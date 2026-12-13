// The stored scenarios, bundled into the page at build time (owner: LAB): every JSON file of
// balance/scenarios/{examples,regress,stress}, read by Vite. A file may hold one scenario or a list.
import type { BalanceScenario } from '../scenario/types';

const FILES = import.meta.glob('../../../../balance/scenarios/{examples,regress,stress}/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;

export interface StoredExample {
  scenario: BalanceScenario;
  /** The folder it came from (examples, regress, stress) and the file, relative to the repository. */
  group: string;
  file: string;
}

export const STORED: readonly StoredExample[] = Object.keys(FILES).sort().flatMap((path) => {
  const file = path.replace(/^(\.\.\/)+/, '');
  const group = file.split('/')[2] ?? '';
  const v = FILES[path];
  const list = Array.isArray(v) ? v : [v];
  return list.filter((x): x is BalanceScenario => !!x && typeof x === 'object' && typeof (x as BalanceScenario).id === 'string').map((scenario) => ({ scenario, group, file }));
});

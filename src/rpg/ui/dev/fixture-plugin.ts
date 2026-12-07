// A Vite plugin for development builds only: with RPG_FIXTURE=1 every import of the RPG data
// (src/rpg/data/index.ts) gets src/rpg/ui/dev/fixture-data.ts instead: the Gunner in the new shape before the
// pilot's data lands. Once the real Gunner has lanes the fixture passes the real data through unchanged.
import { resolve } from 'node:path';

export function rpgFixture(root: string, on: boolean) {
  const data = resolve(root, 'src/rpg/data/index.ts');
  const fixture = resolve(root, 'src/rpg/ui/dev/fixture-data.ts');
  return {
    name: 'rpg-fixture',
    enforce: 'pre' as const,
    async resolveId(this: { resolve: (s: string, i?: string, o?: { skipSelf: boolean }) => Promise<{ id: string } | null> }, source: string, importer?: string) {
      if (!on || !importer || importer === fixture || !/data(\/index(\.ts)?)?$/.test(source)) return null;
      const r = await this.resolve(source, importer, { skipSelf: true });
      return r && r.id === data ? fixture : null;
    },
  };
}

// A small fixture of the NEW tree shape (concept/docs/TOWER_RPG_LANES.md) for developing the Build screen before
// the pilot's data lands: the real data, with the Gunner's primary tree rebuilt as four lanes, three forms and
// nine upgrades, and ONE pairing (gunner+missile, "Homing Rounds") rebuilt as lane, two synergies and two bars.
// The other Gunner pairings are left out (a second weapon without a pairing). Every other weapon keeps its
// old shape, so both shapes are on screen at once.
// Not shipped: a build swaps it in for src/rpg/data/index.ts only with RPG_FIXTURE=1 (see vite.rpggame.config.ts
// and vite.rpg.config.ts). It imports the weapon files directly, never ../../data/index.ts.
import { WEAPON_IDS, type NodeDef, type PairDef, type PairId, type RankDef, type WeaponDef, type WeaponId } from '../../contract';
import * as gunner from '../../data/weapons/gunner';
import * as cannon from '../../data/weapons/cannon';
import * as missile from '../../data/weapons/missile';
import * as railgun from '../../data/weapons/railgun';
import * as arc from '../../data/weapons/arc';
import * as beam from '../../data/weapons/beam';
import * as plasma from '../../data/weapons/plasma';   // provisional (Plasma skeleton): SCREENS replaces this
export { RULES } from '../../data/rules';

const files = { gunner, cannon, missile, railgun, arc, beam, plasma };
const REAL: Record<WeaponId, WeaponDef> = Object.fromEntries(WEAPON_IDS.map((id) => [id, files[id].WEAPON])) as Record<WeaponId, WeaponDef>;
const REAL_PAIRS: PairDef[] = WEAPON_IDS.flatMap((id) => files[id].PAIRS as PairDef[]);

const isNew = (w: WeaponDef): boolean => w.primary.some((n) => n.role === 'lane');
const old = (id: string): NodeDef | undefined => REAL.gunner.primary.find((n) => n.id === id);
const steps = (n: number, f: (r: number) => RankDef): RankDef[] => Array.from({ length: n }, (_, i) => f(i + 1));
const ones = (n: number): number[] => Array.from({ length: n }, () => 1);

function fixtureGunner(): WeaponDef {
  const g = REAL.gunner;
  const root = g.primary.find((n) => n.row === 0 && !n.requires?.length) ?? g.primary[0];
  const lane = (lane: 'speed' | 'power' | 'reach' | 'spread', name: string, glyph: NodeDef['glyph'], f: (r: number) => RankDef, grants?: string[]): NodeDef => ({
    id: `p:gunner/${lane}`, kind: 'attribute', role: 'lane', lane, name, glyph, col: LANE_COL[lane], row: 1,
    ranks: steps(10, f), cost: ones(10), requires: [{ node: root.id }], ...(grants ? { grants } : {}),
  });
  const forms: [string, string, string, string][] = [
    // keystone id, path, best, upgrades (old ids, or new ones)
    ['gatling', 'rapid', 'Crowds', 'spin-up,ricochet,coolant'],
    ['autocannon', 'heavy', 'Armour', 'ap-rounds,stagger,shredder'],
    ['sniper', 'precision', 'Bosses', 'weak-point,expanding-rounds,kill-order'],
  ];
  const nodes: NodeDef[] = [
    { ...root, row: 0 },
    lane('speed', 'Speed', 'rate', (r) => ({ text: `Fire rate +${6 * r}%`, mods: [{ stat: 'rate', op: 'pct', value: 6 * r }] })),
    lane('power', 'Power', 'damage', (r) => ({ text: `Damage +${8 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 8 * r }] })),
    lane('reach', 'Reach', 'range', (r) => ({ text: `Range +${4 * r}%`, mods: [{ stat: 'range', op: 'pct', value: 4 * r }] })),
    lane('spread', 'Spread', 'split', (r) => ({ text: `A bullet that kills flies on, up to ${Math.ceil(r / 2)} times`, mods: [{ stat: 'gunner.ricochets', op: 'add', value: Math.ceil(r / 2) }] }), ['gunner.ricochet']),
  ];
  forms.forEach(([key, path, best, ups], i) => {
    const k = old(`p:gunner/${key}`);
    const formId = `p:gunner/${key}`;
    nodes.push({
      id: formId, kind: 'keystone', name: k?.name ?? key, glyph: k?.glyph ?? 'star', path, col: i * 2, row: 2,
      ranks: k ? [k.ranks[0]] : [{ text: `${key}: the tower fights differently.` }], cost: [3], requires: [{ level: 12 }],
      exclusive: 'p:gunner/spec', best, tradeoff: (k?.tradeoff ?? 'Fire rate -30%').split(':')[0],
      ...(k?.grants ? { grants: k.grants } : {}), ...(k?.revokes ? { revokes: k.revokes } : {}),
    });
    ups.split(',').forEach((u, j) => {
      const o = old(`p:gunner/${u}`);
      const last = o?.ranks[o.ranks.length - 1];
      nodes.push({
        id: `p:gunner/${u}`, kind: o?.kind === 'attribute' ? 'attribute' : 'mechanic', role: 'upgrade', path, name: o?.name ?? u, glyph: o?.glyph ?? 'star',
        col: i * 2 + j * 0.5, row: 3,
        ranks: steps(3, (r) => o ? (o.ranks[Math.min(r, o.ranks.length) - 1] ?? last!) : { text: `${u} rank ${r}` }),
        cost: ones(3), requires: [{ node: formId }], ...(o?.grants ? { grants: o.grants } : {}),
      });
    });
  });
  return { ...g, primary: nodes };
}
const LANE_COL = { speed: 0, power: 1.5, reach: 3, spread: 4.5 } as const;

function fixturePair(): PairDef | null {
  const p = REAL_PAIRS.find((x) => x.id === 'gunner+missile');
  if (!p) return null;
  const syn = (id: string, best: string): NodeDef | null => {
    const o = p.nodes.find((n) => n.id === id);
    return o ? { ...o, cost: [3], requires: [{ level: 20 }], best, tradeoff: (o.tradeoff ?? '').split(';')[0].split(':')[0], row: 2 } : null;
  };
  const a = syn('x:gunner+missile/swarm-fire', 'Crowds');
  const b = syn('x:gunner+missile/rocket-battery', 'One big enemy');
  if (!a || !b) return null;
  const bar = (s: NodeDef, col: number): NodeDef => ({
    id: `${s.id}-bar`, kind: 'hybrid', role: 'bar', name: `${s.name} power`, glyph: s.glyph, col, row: 3,
    ranks: steps(5, (r) => ({ text: `Damage +${3 * r}%`, mods: [{ stat: 'damage', op: 'pct', value: 3 * r }] })),
    cost: ones(5), requires: [{ node: s.id }],
  });
  const lane: NodeDef = {
    id: 'x:gunner+missile/lane', kind: 'hybrid', role: 'lane', name: 'Homing Rounds', glyph: 'homing', col: 2.5, row: 1,
    ranks: steps(5, (r) => ({ text: `Crit chance +${2 * r}%`, mods: [{ stat: 'crit', op: 'add', value: 2 * r }] })),
    cost: ones(5),
  };
  return {
    ...p, name: `${REAL.missile.secondary.adds} ${REAL.gunner.noun}`,
    text: 'Bullets steer onto their target and pick a new one when it dies.', role: 'Never misses', bullets: [],
    gateway: { ...p.gateway, text: 'Bullets curve onto their target and turn to another enemy when it dies.' },
    nodes: [lane, a, b, bar(a, 1.5), bar(b, 3.5)],
  };
}

const realNew = isNew(REAL.gunner);
export const WEAPONS: Record<WeaponId, WeaponDef> = realNew ? REAL : { ...REAL, gunner: fixtureGunner() };
const fp = realNew ? null : fixturePair();
export const PAIRS: Partial<Record<PairId, PairDef>> = Object.fromEntries(
  REAL_PAIRS.filter((p) => realNew || !p.id.startsWith('gunner+')).map((p) => [p.id, p]).concat(fp ? [[fp.id, fp]] : []),
);
